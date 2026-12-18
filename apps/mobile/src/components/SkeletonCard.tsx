import React, { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';

export interface SkeletonCardListProps {
  count?: number;
  accessibilityLabel?: string;
}

export function SkeletonCardList({
  count = 3,
  accessibilityLabel = 'Memuat data...',
}: SkeletonCardListProps) {
  const palette = useThemeStore((state) => state.palette);
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(0.65)).current;

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(0.65);
      return;
    }
    opacity.setValue(0.45);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.9,
          duration: 750,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reduceMotion]);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      style={styles.stack}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <View
          key={idx}
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.topRow}>
            <Animated.View
              style={[
                styles.titleBar,
                { backgroundColor: palette.surfaceElevated, opacity },
              ]}
            />
            <Animated.View
              style={[
                styles.badgeBar,
                { backgroundColor: palette.surfaceElevated, opacity },
              ]}
            />
          </View>
          <Animated.View
            style={[
              styles.subBar,
              { backgroundColor: palette.surfaceElevated, opacity },
            ]}
          />
          <Animated.View
            style={[
              styles.bodyBar,
              { backgroundColor: palette.surfaceElevated, opacity },
            ]}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 10,
  },
  card: {
    padding: 16,
    borderRadius: RADII.card,
    borderWidth: 1,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  titleBar: {
    height: 16,
    width: '54%',
    borderRadius: 6,
  },
  badgeBar: {
    height: 22,
    width: 78,
    borderRadius: RADII.badge,
  },
  subBar: {
    height: 12,
    width: '38%',
    borderRadius: 6,
  },
  bodyBar: {
    height: 44,
    width: '100%',
    borderRadius: RADII.input,
  },
});
