import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';

export interface OfflineBannerProps {
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  onManualSync: () => void;
}

export function OfflineBanner({
  isOnline,
  isSyncing,
  pendingSyncCount,
  onManualSync,
}: OfflineBannerProps) {
  const palette = useThemeStore((state) => state.palette);
  const isEn = useLanguageStore((state) => state.language) === 'en';

  if (isOnline && pendingSyncCount === 0 && !isSyncing) {
    return null;
  }

  const isOfflineState = !isOnline;
  const bg = isOfflineState ? palette.warningBg : palette.surfaceElevated;
  const border = isOfflineState ? palette.warningBorder : palette.borderFocus;
  const textColor = isOfflineState ? palette.warningText : palette.textPrimary;

  let message = '';
  if (isOfflineState) {
    message =
      pendingSyncCount > 0
        ? isEn
          ? `Offline Mode: connection lost. ${pendingSyncCount} attendance record(s) saved locally and will sync automatically when online.`
          : `Mode Offline: koneksi terputus. ${pendingSyncCount} presensi tersimpan aman di perangkat dan akan dikirim otomatis saat online.`
        : isEn
          ? 'Offline Mode: you can still Clock-In or Clock-Out using local GPS validation.'
          : 'Mode Offline: Anda tetap dapat melakukan Clock-In atau Clock-Out menggunakan validasi GPS lokal.';
  } else if (isSyncing) {
    message = isEn
      ? `Syncing ${pendingSyncCount} local attendance record(s) to server...`
      : `Menyinkronkan ${pendingSyncCount} data presensi lokal ke server...`;
  } else {
    message = isEn
      ? `${pendingSyncCount} local attendance record(s) waiting to sync.`
      : `${pendingSyncCount} data presensi lokal menunggu sinkronisasi.`;
  }

  const webCursor =
    Platform.OS === 'web'
      ? ({ cursor: 'pointer' } as unknown as ViewStyle)
      : undefined;

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.banner,
        {
          backgroundColor: bg,
          borderColor: border,
        },
      ]}
    >
      <Text style={[styles.bannerText, { color: textColor }]}>{message}</Text>
      {isOnline && !isSyncing && pendingSyncCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            isEn ? 'Sync attendance queue now' : 'Sinkronkan antrean presensi sekarang'
          }
          onPress={onManualSync}
          style={[
            styles.syncButton,
            {
              backgroundColor: palette.accent,
              borderColor: palette.borderFocus,
            },
            webCursor,
          ]}
        >
          <Text style={[styles.syncButtonText, { color: palette.accentText }]}>
            {isEn ? 'Sync Now' : 'Sinkronkan'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  bannerText: {
    flex: 1,
    minWidth: 200,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  syncButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.button,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  syncButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
