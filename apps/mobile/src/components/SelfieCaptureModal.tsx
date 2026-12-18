import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { AppButton, StateNotice } from '@/components/AppPrimitives';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';
import type { OfflineQueueAction } from '@/types/attendance';

export interface SelfieCaptureModalProps {
  visible: boolean;
  action: OfflineQueueAction;
  employeeName: string;
  branchName: string;
  latitude: number | null;
  longitude: number | null;
  distanceMeters?: number | null;
  radiusMeters?: number;
  isRemoteWorker?: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirmPhoto: (photoDataUri: string) => Promise<void>;
}

export function SelfieCaptureModal({
  visible,
  action,
  employeeName,
  branchName,
  latitude,
  longitude,
  distanceMeters = null,
  radiusMeters = 100,
  isRemoteWorker = false,
  isSubmitting,
  onClose,
  onConfirmPhoto,
}: SelfieCaptureModalProps) {
  const palette = useThemeStore((state) => state.palette);
  const isEn = useLanguageStore((state) => state.language) === 'en';
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);
  const webVideoRef = useRef<HTMLVideoElement | null>(null);
  const webStreamRef = useRef<MediaStream | null>(null);

  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [isSwitchingCamera, setIsSwitchingCamera] = useState(false);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [webPermissionDenied, setWebPermissionDenied] = useState(false);
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [capturedTimestamp, setCapturedTimestamp] = useState<string>('');
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [isTakingPhoto, setIsTakingPhoto] = useState(false);

  const stopWebStream = () => {
    if (webStreamRef.current) {
      webStreamRef.current.getTracks().forEach((track) => track.stop());
      webStreamRef.current = null;
    }
    if (webVideoRef.current) {
      webVideoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    if (!visible) {
      stopWebStream();
      setCapturedUri(null);
      setCaptureError(null);
      setIsTakingPhoto(false);
      setIsCameraReady(false);
      setIsSwitchingCamera(false);
      setWebPermissionDenied(false);
      setFacing('front');
    }
  }, [visible]);

  // Manage native browser MediaStream on Web so switching front/back releases the old Android camera cleanly.
  useEffect(() => {
    if (Platform.OS !== 'web' || !visible || capturedUri) {
      stopWebStream();
      return;
    }

    let cancelled = false;
    setIsCameraReady(false);
    setCaptureError(null);
    setWebPermissionDenied(false);

    const startWebCamera = async () => {
      stopWebStream();

      const nav = globalThis.navigator;
      if (!nav?.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setCaptureError(
            isEn
              ? 'Camera is unavailable on this browser (HTTPS or Chrome insecure-origin flag required).'
              : 'Kamera tidak tersedia di browser ini (perlu HTTPS atau flag Chrome insecure-origin).',
          );
        }
        return;
      }

      const desiredMode = facing === 'front' ? 'user' : 'environment';

      try {
        let stream: MediaStream;
        try {
          stream = await nav.mediaDevices.getUserMedia({
            video: {
              facingMode: { exact: desiredMode },
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          });
        } catch {
          // Fallback to ideal facingMode if exact lens constraint is rejected by the device.
          stream = await nav.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: desiredMode },
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          });
        }

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        webStreamRef.current = stream;
        const videoEl = webVideoRef.current;
        if (videoEl) {
          videoEl.srcObject = stream;
          videoEl.muted = true;
          videoEl.playsInline = true;
          await videoEl.play().catch(() => {});
          if (!cancelled) {
            setIsCameraReady(true);
            setIsSwitchingCamera(false);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setIsSwitchingCamera(false);
          const name = err instanceof Error ? err.name : '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            setWebPermissionDenied(true);
          } else {
            setCaptureError(
              err instanceof Error
                ? err.message
                : isEn
                  ? 'Unable to start camera stream.'
                  : 'Tidak dapat memulai aliran kamera.',
            );
          }
        }
      }
    };

    void startWebCamera();

    return () => {
      cancelled = true;
      stopWebStream();
    };
  }, [visible, facing, capturedUri, isEn]);

  // Allow keyboard users on Web to dismiss the modal with Escape (R-32).
  useEffect(() => {
    if (!visible || Platform.OS !== 'web') {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    globalThis.addEventListener?.('keydown', handleKeyDown as EventListener);
    return () => {
      globalThis.removeEventListener?.('keydown', handleKeyDown as EventListener);
    };
  }, [visible, isSubmitting, onClose]);

  const handleFlipCamera = () => {
    if (isTakingPhoto || isSwitchingCamera) return;
    setCaptureError(null);
    setIsCameraReady(false);
    setIsSwitchingCamera(true);
    if (Platform.OS === 'web') {
      stopWebStream();
      setFacing((prev) => (prev === 'front' ? 'back' : 'front'));
    } else {
      // Unmount native CameraView briefly so Android releases the hardware handle cleanly.
      setTimeout(() => {
        setFacing((prev) => (prev === 'front' ? 'back' : 'front'));
        setIsSwitchingCamera(false);
      }, 160);
    }
  };

  const handleCapture = async () => {
    if (isTakingPhoto || !isCameraReady) {
      return;
    }
    setIsTakingPhoto(true);
    setCaptureError(null);

    try {
      if (Platform.OS === 'web') {
        const videoEl = webVideoRef.current;
        const doc = (globalThis as unknown as { document?: Document }).document;
        if (!videoEl || !doc || videoEl.readyState < 2 || videoEl.videoWidth === 0) {
          setCaptureError(
            isEn
              ? 'Camera is still warming up. Wait a moment and try again.'
              : 'Kamera masih menyiapkan gambar. Tunggu sebentar lalu coba lagi.',
          );
          return;
        }

        const canvas = doc.createElement('canvas');
        const targetWidth = Math.min(videoEl.videoWidth, 960);
        const scale = targetWidth / videoEl.videoWidth;
        canvas.width = targetWidth;
        canvas.height = Math.round(videoEl.videoHeight * scale);

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error(
            isEn ? 'Failed to initialize image canvas.' : 'Gagal menyiapkan kanvas gambar.',
          );
        }

        if (facing === 'front') {
          ctx.save();
          ctx.translate(canvas.width, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
          ctx.restore();
        } else {
          ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        }

        // Burn anti-fraud watermark (employee, branch, action, timestamp, GPS) directly into the JPEG.
        const capturedAtLabel = new Date().toLocaleString(
          isEn ? 'en-US' : 'id-ID',
        );
        const stripHeight = Math.max(64, Math.round(canvas.height * 0.13));
        const padX = Math.max(14, Math.round(canvas.width * 0.025));
        ctx.fillStyle = 'rgba(18, 17, 16, 0.90)';
        ctx.fillRect(0, canvas.height - stripHeight, canvas.width, stripHeight);

        const titleSize = Math.max(14, Math.round(stripHeight * 0.27));
        const metaSize = Math.max(12, Math.round(stripHeight * 0.22));
        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 ${titleSize}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(
          `${employeeName} | ${branchName}`,
          padX,
          canvas.height - stripHeight + Math.round(stripHeight * 0.42),
        );

        const actionTag = action === 'CLOCK_IN' ? 'CLOCK-IN' : 'CLOCK-OUT';
        ctx.fillStyle = '#CBD5E1';
        ctx.font = `600 ${metaSize}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(
          `${actionTag} | ${capturedAtLabel} | GPS ${watermarkCoords}`,
          padX,
          canvas.height - stripHeight + Math.round(stripHeight * 0.78),
        );

        const dataUri = canvas.toDataURL('image/jpeg', 0.76);
        stopWebStream();
        setCapturedTimestamp(capturedAtLabel);
        setCapturedUri(dataUri);
        return;
      }

      if (!cameraRef.current) {
        return;
      }
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.35,
        base64: true,
        skipProcessing: false,
      });

      if (!photo) {
        setCaptureError(
          isEn
            ? 'Camera did not return an image. Please try again.'
            : 'Kamera tidak mengembalikan gambar. Silakan coba lagi.',
        );
        return;
      }

      const dataUri = photo.base64
        ? `data:image/jpeg;base64,${photo.base64}`
        : photo.uri;

      setCapturedTimestamp(new Date().toLocaleString(isEn ? 'en-US' : 'id-ID'));
      setCapturedUri(dataUri);
    } catch (err) {
      setCaptureError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to capture selfie from camera.'
            : 'Gagal mengambil foto selfie dari kamera.',
      );
    } finally {
      setIsTakingPhoto(false);
    }
  };

  const actionTitle =
    action === 'CLOCK_IN'
      ? isEn
        ? 'Clock-In Selfie Verification'
        : 'Verifikasi Selfie Clock-In'
      : isEn
        ? 'Clock-Out Selfie Verification'
        : 'Verifikasi Selfie Clock-Out';

  const watermarkCoords =
    latitude !== null && longitude !== null
      ? `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
      : isEn
        ? 'GPS not locked'
        : 'GPS belum terkunci';

  const telemetryBadgeText = isRemoteWorker
    ? isEn
      ? 'Remote / Field Mode'
      : 'Mode Remote / Lapangan'
    : distanceMeters !== null
      ? `${Math.round(distanceMeters)}m / ${radiusMeters}m`
      : isEn
        ? 'GPS Active'
        : 'GPS Aktif';

  const webCursor =
    Platform.OS === 'web'
      ? ({ cursor: 'pointer' } as unknown as ViewStyle)
      : undefined;

  const isWeb = Platform.OS === 'web';
  const showPermissionLoading = !isWeb && !permission;
  const showPermissionDenied = isWeb
    ? webPermissionDenied
    : Boolean(permission && !permission.granted);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={() => {
        if (!isSubmitting) {
          onClose();
        }
      }}
    >
      <SafeAreaView style={[styles.root, { backgroundColor: palette.bg }]}>
        <View
          style={[
            styles.topBar,
            {
              backgroundColor: palette.surface,
              borderBottomColor: palette.border,
            },
          ]}
        >
          <View style={styles.titleBlock}>
            <Text style={[styles.modalTitle, { color: palette.textPrimary }]}>
              {actionTitle}
            </Text>
            <Text style={[styles.modalSub, { color: palette.textSecondary }]}>
              {isEn
                ? 'Live camera verification (gallery upload disabled)'
                : 'Verifikasi kamera langsung (akses galeri dinonaktifkan)'}
            </Text>
          </View>
          <AppButton
            label={isEn ? 'Cancel' : 'Batal'}
            variant="secondary"
            disabled={isSubmitting}
            onPress={onClose}
          />
        </View>

        <View style={styles.content}>
          {showPermissionLoading ? (
            <StateNotice
              kind="loading"
              title={isEn ? 'Checking Camera Permission' : 'Memeriksa Izin Kamera'}
              description={
                isEn
                  ? 'Preparing your device camera module...'
                  : 'Menyiapkan modul kamera perangkat Anda...'
              }
            />
          ) : showPermissionDenied ? (
            <StateNotice
              kind="error"
              title={isEn ? 'Camera Access Required' : 'Akses Kamera Diperlukan'}
              description={
                isEn
                  ? 'ShiftPulse requires a live selfie to prevent proxy attendance. Allow camera access in your browser/device settings to continue.'
                  : 'ShiftPulse mewajibkan foto selfie langsung untuk mencegah titip absen. Izinkan akses kamera di pengaturan browser/perangkat untuk melanjutkan.'
              }
              actionLabel={isEn ? 'Retry Camera Access' : 'Coba Akses Kamera Lagi'}
              onAction={() => {
                if (isWeb) {
                  setWebPermissionDenied(false);
                  setFacing((prev) => (prev === 'front' ? 'front' : 'back'));
                } else {
                  void requestPermission();
                }
              }}
            />
          ) : capturedUri ? (
            <View style={styles.previewContainer}>
              <View
                style={[
                  styles.viewportFrame,
                  { borderColor: palette.border, backgroundColor: '#000000' },
                ]}
              >
                <Image
                  source={{ uri: capturedUri }}
                  accessibilityLabel={
                    isEn
                      ? `Selfie preview for ${employeeName}`
                      : `Pratinjau foto selfie ${employeeName}`
                  }
                  style={styles.cameraFill}
                  resizeMode="cover"
                />
                <View style={styles.watermarkScrim}>
                  <Text style={styles.watermarkName}>
                    {employeeName} | {branchName}
                  </Text>
                  <Text style={styles.watermarkMeta}>
                    {capturedTimestamp} | GPS {watermarkCoords}
                  </Text>
                </View>
              </View>

              {captureError ? (
                <Text style={[styles.errorText, { color: palette.dangerText }]}>
                  {captureError}
                </Text>
              ) : null}

              <View style={styles.actionRow}>
                <AppButton
                  label={isEn ? 'Retake Photo' : 'Ulangi Foto'}
                  variant="secondary"
                  disabled={isSubmitting}
                  onPress={() => setCapturedUri(null)}
                  style={styles.flexBtn}
                />
                <AppButton
                  label={
                    action === 'CLOCK_IN'
                      ? isEn
                        ? 'Submit Clock-In'
                        : 'Kirim Clock-In'
                      : isEn
                        ? 'Submit Clock-Out'
                        : 'Kirim Clock-Out'
                  }
                  variant="primary"
                  loading={isSubmitting}
                  loadingLabel={
                    isEn ? 'Saving Attendance...' : 'Menyimpan Presensi...'
                  }
                  onPress={() => {
                    void onConfirmPhoto(capturedUri);
                  }}
                  style={styles.flexBtn}
                />
              </View>
            </View>
          ) : (
            <View style={styles.previewContainer}>
              <View
                style={[
                  styles.viewportFrame,
                  { borderColor: palette.border, backgroundColor: '#000000' },
                ]}
              >
                {isWeb ? (
                  React.createElement('video', {
                    ref: webVideoRef,
                    autoPlay: true,
                    playsInline: true,
                    muted: true,
                    style: {
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      transform: facing === 'front' ? 'scaleX(-1)' : 'none',
                    },
                  })
                ) : !isSwitchingCamera ? (
                  <CameraView
                    key={facing}
                    ref={cameraRef}
                    facing={facing}
                    onCameraReady={() => setIsCameraReady(true)}
                    style={styles.cameraFill}
                  />
                ) : null}

                {!isCameraReady ? (
                  <View style={styles.cameraLoadingOverlay}>
                    <ActivityIndicator size="large" color={palette.accent} />
                    <Text style={styles.cameraLoadingText}>
                      {isEn ? 'Starting camera...' : 'Menyiapkan kamera...'}
                    </Text>
                  </View>
                ) : null}

                {/* Top GPS & Camera Facing Overlay */}
                <View style={styles.topOverlayRow}>
                  <View style={styles.telemetryPill}>
                    <Text style={styles.telemetryPillText}>
                      {telemetryBadgeText}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      isEn ? 'Switch camera' : 'Balik kamera'
                    }
                    disabled={isSwitchingCamera || isTakingPhoto}
                    onPress={handleFlipCamera}
                    style={[styles.flipBtn, webCursor]}
                  >
                    <Text style={styles.telemetryPillText}>
                      {facing === 'front'
                        ? isEn
                          ? 'Back Cam'
                          : 'Kamera Belakang'
                        : isEn
                          ? 'Front Cam'
                          : 'Kamera Depan'}
                    </Text>
                  </Pressable>
                </View>

                {/* Face Frame Guide Overlay */}
                <View pointerEvents="none" style={styles.faceGuideWrap}>
                  <View
                    style={[
                      styles.faceOval,
                      { borderColor: palette.accent },
                    ]}
                  />
                  <View style={styles.guideHintPill}>
                    <Text style={styles.guideHintText}>
                      {isEn
                        ? 'Position your face inside the frame'
                        : 'Posisikan wajah di dalam bingkai'}
                    </Text>
                  </View>
                </View>

                <View style={styles.watermarkScrim}>
                  <Text style={styles.watermarkName}>
                    {employeeName} | {branchName}
                  </Text>
                  <Text style={styles.watermarkMeta}>
                    {isEn ? 'Live Camera' : 'Kamera Langsung'} | GPS {watermarkCoords}
                  </Text>
                </View>
              </View>

              {captureError ? (
                <Text style={[styles.errorText, { color: palette.dangerText }]}>
                  {captureError}
                </Text>
              ) : null}

              {/* One-Hand Ergonomic Shutter Bar */}
              <View style={styles.shutterBar}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    isEn ? 'Take Selfie Photo' : 'Ambil Foto Selfie'
                  }
                  disabled={isTakingPhoto || !isCameraReady}
                  onPress={() => {
                    void handleCapture();
                  }}
                  style={({ pressed }) => [
                    styles.shutterOuter,
                    {
                      borderColor: palette.accent,
                      opacity:
                        isTakingPhoto || !isCameraReady
                          ? 0.45
                          : pressed
                            ? 0.85
                            : 1,
                    },
                    webCursor,
                  ]}
                >
                  <View
                    style={[
                      styles.shutterInner,
                      { backgroundColor: palette.accent },
                    ]}
                  >
                    {isTakingPhoto ? (
                      <ActivityIndicator size="small" color={palette.accentText} />
                    ) : null}
                  </View>
                </Pressable>
                <Text style={[styles.shutterHint, { color: palette.textSecondary }]}>
                  {isTakingPhoto
                    ? isEn
                      ? 'Processing image...'
                      : 'Memproses gambar...'
                    : !isCameraReady
                      ? isEn
                        ? 'Waiting for camera preview...'
                        : 'Menunggu pratinjau kamera...'
                      : isEn
                        ? 'Tap shutter to capture selfie'
                        : 'Ketuk tombol untuk mengambil foto selfie'}
                </Text>
              </View>
            </View>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  modalSub: {
    fontSize: 12,
  },
  content: {
    flex: 1,
    padding: 16,
    justifyContent: 'center',
  },
  previewContainer: {
    flex: 1,
    gap: 16,
    justifyContent: 'space-between',
  },
  viewportFrame: {
    flex: 1,
    minHeight: 320,
    borderRadius: RADII.card,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  cameraFill: {
    width: '100%',
    height: '100%',
  },
  cameraLoadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(18, 17, 16, 0.76)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  cameraLoadingText: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '600',
  },
  topOverlayRow: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  telemetryPill: {
    backgroundColor: 'rgba(18, 17, 16, 0.86)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  flipBtn: {
    backgroundColor: 'rgba(18, 17, 16, 0.86)',
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 8,
    justifyContent: 'center',
  },
  telemetryPillText: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  faceGuideWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  faceOval: {
    width: 196,
    height: 248,
    borderRadius: 120,
    borderWidth: 2.5,
    borderStyle: 'dashed',
  },
  guideHintPill: {
    backgroundColor: 'rgba(18, 17, 16, 0.84)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  guideHintText: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '600',
  },
  // Solid high-contrast Warm Stone scrim (#121110 @ 92% opacity) guarantees >= 12:1 contrast over bright camera backgrounds.
  watermarkScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(18, 17, 16, 0.92)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 2,
  },
  watermarkName: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
  watermarkMeta: {
    color: '#CBD5E1',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  shutterBar: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  shutterOuter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterHint: {
    fontSize: 12,
    fontWeight: '600',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  flexBtn: {
    flex: 1,
  },
});
