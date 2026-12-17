import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { useLanguageStore } from '@/stores/languageStore';
import type { BranchSummary } from '@/types/auth';
import { calculateHaversineDistanceMeters } from '@/utils/haversine';

// Reject GPS fixes coarser than 150m so tower-level triangulation cannot falsely satisfy a 50-100m geofence.
const MAX_ACCEPTABLE_ACCURACY_METERS = 150;

export type GeofencePermissionStatus = 'UNDETERMINED' | 'GRANTED' | 'DENIED';

export interface GeofenceState {
  permissionStatus: GeofencePermissionStatus;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  distanceMeters: number | null;
  isWithinRadius: boolean;
  isMockedLocation: boolean;
  isAccuracyAnomalous: boolean;
  canClockAttendance: boolean;
  securityWarning: string | null;
  isLocating: boolean;
  error: string | null;
  refreshLocation: () => Promise<void>;
}

export function useGeofence(
  branch: BranchSummary | null,
  isRemoteWorker: boolean,
): GeofenceState {
  const isEn = useLanguageStore((state) => state.language) === 'en';
  const [permissionStatus, setPermissionStatus] =
    useState<GeofencePermissionStatus>('UNDETERMINED');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [isMockedLocation, setIsMockedLocation] = useState(false);
  const [isLocating, setIsLocating] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const subscriptionRef = useRef<Location.LocationSubscription | null>(null);

  const applyPosition = useCallback((position: Location.LocationObject) => {
    setLatitude(position.coords.latitude);
    setLongitude(position.coords.longitude);
    setAccuracyMeters(position.coords.accuracy ?? null);
    setIsMockedLocation(Boolean(position.mocked));
    setIsLocating(false);
    setError(null);
  }, []);

  const isInsecureWebOrigin =
    Platform.OS === 'web' &&
    typeof globalThis.isSecureContext === 'boolean' &&
    !globalThis.isSecureContext;

  const insecureOriginMessage = isEn
    ? 'Mobile browser blocks GPS on HTTP IP addresses. Open via HTTPS or enable Chrome flag unsafely-treat-insecure-origin-as-secure for this URL.'
    : 'Browser HP memblokir GPS pada alamat HTTP (non-HTTPS). Gunakan HTTPS atau aktifkan flag Chrome unsafely-treat-insecure-origin-as-secure untuk URL ini.';

  const refreshLocation = useCallback(async () => {
    setIsLocating(true);
    setError(null);

    if (isInsecureWebOrigin) {
      setPermissionStatus('DENIED');
      setIsLocating(false);
      setError(insecureOriginMessage);
      return;
    }

    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== Location.PermissionStatus.GRANTED) {
        setPermissionStatus('DENIED');
        setIsLocating(false);
        setError(
          isEn
            ? 'Location permission is required to verify attendance.'
            : 'Izin lokasi diperlukan untuk memvalidasi kehadiran.',
        );
        return;
      }

      setPermissionStatus('GRANTED');
      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      applyPosition(current);
    } catch (err) {
      setIsLocating(false);
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to acquire device GPS signal.'
            : 'Gagal memperoleh sinyal GPS perangkat.',
      );
    }
  }, [applyPosition, isEn, isInsecureWebOrigin, insecureOriginMessage]);

  useEffect(() => {
    let isActive = true;

    const startWatching = async () => {
      if (isInsecureWebOrigin) {
        if (isActive) {
          setPermissionStatus('DENIED');
          setIsLocating(false);
          setError(insecureOriginMessage);
        }
        return;
      }

      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!isActive) {
          return;
        }

        if (permission.status !== Location.PermissionStatus.GRANTED) {
          setPermissionStatus('DENIED');
          setIsLocating(false);
          setError(
            isEn
              ? 'Location permission denied. Enable location access in device settings.'
              : 'Izin lokasi ditolak. Aktifkan izin lokasi di pengaturan perangkat.',
          );
          return;
        }

        setPermissionStatus('GRANTED');
        const sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 5000,
            distanceInterval: 5,
          },
          (pos) => {
            if (isActive) {
              applyPosition(pos);
            }
          },
        );

        if (!isActive) {
          sub.remove();
          return;
        }
        subscriptionRef.current = sub;
      } catch (err) {
        if (isActive) {
          setIsLocating(false);
          setError(
            err instanceof Error
              ? err.message
              : isEn
                ? 'Device location services are disabled.'
                : 'Layanan lokasi perangkat tidak aktif.',
          );
        }
      }
    };

    void startWatching();

    return () => {
      isActive = false;
      subscriptionRef.current?.remove();
      subscriptionRef.current = null;
    };
  }, [applyPosition, isEn, isInsecureWebOrigin, insecureOriginMessage]);

  const distanceMeters =
    latitude !== null && longitude !== null && branch !== null
      ? calculateHaversineDistanceMeters(
          latitude,
          longitude,
          branch.latitude,
          branch.longitude,
        )
      : null;

  const isAccuracyAnomalous =
    accuracyMeters !== null &&
    (accuracyMeters <= 0 || accuracyMeters > MAX_ACCEPTABLE_ACCURACY_METERS);

  const isWithinRadius =
    isRemoteWorker ||
    (branch !== null &&
      distanceMeters !== null &&
      distanceMeters <= branch.radiusMeters);

  let securityWarning: string | null = null;
  if (isMockedLocation) {
    securityWarning = isEn
      ? 'Fake GPS / Mock Location detected. Attendance is locked for security.'
      : 'Terdeteksi penggunaan Fake GPS / Mock Location. Absensi dikunci demi keamanan.';
  } else if (isAccuracyAnomalous) {
    securityWarning = isEn
      ? `GPS accuracy is insufficient (${Math.round(accuracyMeters ?? 0)}m). Move to an open area.`
      : `Akurasi sinyal GPS tidak memadai (${Math.round(accuracyMeters ?? 0)}m). Pindah ke area terbuka.`;
  }

  const canClockAttendance =
    permissionStatus === 'GRANTED' &&
    latitude !== null &&
    longitude !== null &&
    !isMockedLocation &&
    !isAccuracyAnomalous &&
    isWithinRadius;

  return {
    permissionStatus,
    latitude,
    longitude,
    accuracyMeters,
    distanceMeters,
    isWithinRadius,
    isMockedLocation,
    isAccuracyAnomalous,
    canClockAttendance,
    securityWarning,
    isLocating,
    error,
    refreshLocation,
  };
}
