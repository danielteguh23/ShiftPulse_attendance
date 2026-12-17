import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { AppButton, StatusBadge } from '@/components/AppPrimitives';
import type { GeofenceState } from '@/hooks/useGeofence';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';
import type { BranchSummary } from '@/types/auth';

export interface GeofenceTelemetryCardProps {
  branch: BranchSummary | null;
  isRemoteWorker: boolean;
  geofence: GeofenceState;
}

export function GeofenceTelemetryCard({
  branch,
  isRemoteWorker,
  geofence,
}: GeofenceTelemetryCardProps) {
  const palette = useThemeStore((state) => state.palette);
  const isEn = useLanguageStore((state) => state.language) === 'en';

  const radiusMeters = branch?.radiusMeters ?? 100;
  const distanceMeters = geofence.distanceMeters;
  const fillRatio =
    distanceMeters !== null && radiusMeters > 0
      ? Math.min(distanceMeters / radiusMeters, 1)
      : 0;

  let badgeLabel = isEn ? 'Checking GPS' : 'Memeriksa GPS';
  let badgeTone: 'neutral' | 'success' | 'warning' | 'danger' = 'neutral';

  if (geofence.isMockedLocation) {
    badgeLabel = isEn ? 'Mock Location Detected' : 'Lokasi Palsu Terdeteksi';
    badgeTone = 'danger';
  } else if (geofence.permissionStatus === 'DENIED') {
    badgeLabel = isEn ? 'Location Permission Denied' : 'Izin Lokasi Ditolak';
    badgeTone = 'danger';
  } else if (geofence.isLocating) {
    badgeLabel = isEn ? 'Locking GPS Signal' : 'Mengunci Sinyal GPS';
    badgeTone = 'neutral';
  } else if (isRemoteWorker) {
    badgeLabel = isEn ? 'Remote / Field Mode' : 'Mode Remote / Lapangan';
    badgeTone = 'success';
  } else if (geofence.isWithinRadius) {
    badgeLabel = isEn ? 'Within Branch Radius' : 'Di Dalam Radius Cabang';
    badgeTone = 'success';
  } else {
    badgeLabel = isEn ? 'Outside Branch Radius' : 'Di Luar Radius Cabang';
    badgeTone = 'warning';
  }

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.surface,
          borderColor: palette.border,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.branchInfo}>
          <Text style={[styles.sectionEyebrow, { color: palette.textSecondary }]}>
            {isEn ? 'Assignment Point' : 'Titik Penugasan'}
          </Text>
          <Text style={[styles.branchName, { color: palette.textPrimary }]}>
            {branch
              ? branch.name
              : isRemoteWorker
                ? isEn
                  ? 'Field Assignment'
                  : 'Penugasan Lapangan'
                : isEn
                  ? 'No Branch Assigned'
                  : 'Belum Ada Cabang'}
          </Text>
          {branch ? (
            <Text style={[styles.branchAddress, { color: palette.textSecondary }]}>
              {branch.address}
            </Text>
          ) : null}
        </View>
        <StatusBadge label={badgeLabel} tone={badgeTone} />
      </View>

      <View
        style={[
          styles.telemetryBox,
          {
            backgroundColor: palette.surfaceElevated,
            borderColor: palette.border,
          },
        ]}
      >
        <View style={styles.distanceRow}>
          <Text style={[styles.distanceLabel, { color: palette.textSecondary }]}>
            {isEn ? 'Actual Distance to Branch' : 'Jarak Aktual ke Titik Kantor'}
          </Text>
          <Text style={[styles.distanceValue, { color: palette.textPrimary }]}>
            {distanceMeters !== null
              ? `${Math.round(distanceMeters)}m / ${radiusMeters}m`
              : isRemoteWorker
                ? isEn
                  ? 'No Radius Limit'
                  : 'Bebas Radius'
                : `-- / ${radiusMeters}m`}
          </Text>
        </View>

        {!isRemoteWorker && branch ? (
          <View
            accessibilityRole="progressbar"
            accessibilityValue={{
              min: 0,
              max: radiusMeters,
              now: distanceMeters !== null ? Math.round(distanceMeters) : 0,
            }}
            style={[
              styles.gaugeTrack,
              { backgroundColor: palette.bg, borderColor: palette.border },
            ]}
          >
            <View
              style={[
                styles.gaugeFill,
                {
                  width: `${Math.max(fillRatio * 100, distanceMeters !== null ? 6 : 0)}%`,
                  backgroundColor: geofence.isWithinRadius
                    ? palette.accent
                    : palette.warningBorder,
                },
              ]}
            />
          </View>
        ) : null}

        <View style={styles.coordsRow}>
          <Text style={[styles.coordItem, { color: palette.textSecondary }]}>
            {geofence.latitude !== null && geofence.longitude !== null
              ? `GPS: ${geofence.latitude.toFixed(5)}, ${geofence.longitude.toFixed(5)}`
              : isEn
                ? 'GPS: Waiting for device coordinates'
                : 'GPS: Menunggu koordinat perangkat'}
          </Text>
          {geofence.accuracyMeters !== null ? (
            <Text style={[styles.coordItem, { color: palette.textSecondary }]}>
              {isEn ? 'Accuracy' : 'Akurasi'}: ±{Math.round(geofence.accuracyMeters)}m
            </Text>
          ) : null}
        </View>
      </View>

      {geofence.securityWarning ? (
        <View
          accessibilityLiveRegion="assertive"
          style={[
            styles.alertBox,
            {
              backgroundColor: palette.dangerBg,
              borderColor: palette.dangerBorder,
            },
          ]}
        >
          <Text style={[styles.alertText, { color: palette.dangerText }]}>
            {geofence.securityWarning}
          </Text>
        </View>
      ) : null}

      {geofence.error ? (
        <View
          style={[
            styles.alertBox,
            {
              backgroundColor: palette.warningBg,
              borderColor: palette.warningBorder,
            },
          ]}
        >
          <Text style={[styles.alertText, { color: palette.warningText }]}>
            {geofence.error}
          </Text>
        </View>
      ) : null}

      <View style={styles.actionsStack}>
        <AppButton
          label={isEn ? 'Refresh GPS Location' : 'Perbarui Titik GPS'}
          variant="secondary"
          loading={geofence.isLocating}
          loadingLabel={isEn ? 'Refreshing GPS Signal...' : 'Memperbarui Sinyal GPS...'}
          onPress={() => {
            void geofence.refreshLocation();
          }}
        />
        {!isRemoteWorker && branch ? (
          <AppButton
            label={isEn ? 'Open Branch in Maps' : 'Buka Lokasi Cabang di Maps'}
            variant="secondary"
            onPress={() => {
              const url = `https://www.google.com/maps/search/?api=1&query=${branch.latitude},${branch.longitude}`;
              void Linking.openURL(url);
            }}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: RADII.card,
    borderWidth: 1,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    flexWrap: 'wrap',
  },
  branchInfo: {
    flex: 1,
    minWidth: 180,
    gap: 2,
  },
  sectionEyebrow: {
    fontSize: 12,
    fontWeight: '600',
  },
  branchName: {
    fontSize: 17,
    fontWeight: '700',
  },
  branchAddress: {
    fontSize: 13,
    lineHeight: 18,
  },
  telemetryBox: {
    padding: 12,
    borderRadius: RADII.input,
    borderWidth: 1,
    gap: 10,
  },
  distanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
    flexWrap: 'wrap',
  },
  distanceLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  distanceValue: {
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  gaugeTrack: {
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    overflow: 'hidden',
  },
  gaugeFill: {
    height: '100%',
  },
  coordsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  coordItem: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  alertBox: {
    padding: 12,
    borderRadius: RADII.input,
    borderWidth: 1,
  },
  alertText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  actionsStack: {
    gap: 8,
  },
});
