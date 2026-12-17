import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';

function formatLiveClock(isEn: boolean): string {
  return new Date().toLocaleTimeString(isEn ? 'en-US' : 'id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function LiveClockBadge() {
  const palette = useThemeStore((state) => state.palette);
  const isEn = useLanguageStore((state) => state.language) === 'en';
  const [timeText, setTimeText] = useState(() => formatLiveClock(isEn));

  useEffect(() => {
    setTimeText(formatLiveClock(isEn));
    const timer = setInterval(() => {
      setTimeText(formatLiveClock(isEn));
    }, 1000);
    return () => clearInterval(timer);
  }, [isEn]);

  return (
    <View
      accessibilityLabel={isEn ? `Current time ${timeText}` : `Waktu sekarang ${timeText}`}
      style={[
        styles.pill,
        {
          backgroundColor: palette.surfaceElevated,
          borderColor: palette.border,
        },
      ]}
    >
      <Text style={[styles.timeText, { color: palette.textPrimary }]}>
        {timeText}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  timeText: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
