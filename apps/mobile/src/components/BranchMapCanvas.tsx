import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';

export interface BranchMapCanvasProps {
  branchName: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  onSelectCoordinate: (lat: number, lng: number) => void;
}

export function BranchMapCanvas({
  branchName,
  latitude,
  longitude,
  radiusMeters,
}: BranchMapCanvasProps) {
  const palette = useThemeStore((state) => state.palette);
  const isEn = useLanguageStore((state) => state.language) === 'en';
  // Scale circle diameter between 72px (30m) and 180px (500m) to preview relative geofence coverage on Web.
  const clampedRatio = Math.min(Math.max((radiusMeters - 30) / (500 - 30), 0), 1);
  const circleDiameter = Math.round(72 + clampedRatio * 108);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: palette.surfaceElevated,
          borderColor: palette.border,
        },
      ]}
    >
      <View style={styles.canvasArea}>
        <View
          style={[
            styles.radiusRing,
            {
              width: circleDiameter,
              height: circleDiameter,
              borderRadius: circleDiameter / 2,
              borderColor: palette.accent,
              backgroundColor:
                palette.mode === 'dark'
                  ? 'rgba(245, 158, 11, 0.16)'
                  : 'rgba(180, 83, 9, 0.14)',
            },
          ]}
        >
          <View style={[styles.centerPin, { backgroundColor: palette.accent }]} />
        </View>
      </View>

      <View
        style={[
          styles.metaStrip,
          { backgroundColor: palette.surface, borderTopColor: palette.border },
        ]}
      >
        <Text style={[styles.branchLabel, { color: palette.textPrimary }]}>
          {branchName} ({radiusMeters}m)
        </Text>
        <Text style={[styles.coordsText, { color: palette.textSecondary }]}>
          {isEn
            ? `Center: ${latitude.toFixed(6)}, ${longitude.toFixed(6)} (native interactive map available on iOS/Android)`
            : `Pusat: ${latitude.toFixed(6)}, ${longitude.toFixed(6)} (peta interaktif native aktif di iOS/Android)`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: RADII.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  canvasArea: {
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radiusRing: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerPin: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  metaStrip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 2,
  },
  branchLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  coordsText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
