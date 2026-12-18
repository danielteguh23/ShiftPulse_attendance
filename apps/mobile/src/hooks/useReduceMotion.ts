import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

export function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;

    if (Platform.OS === 'web' && typeof globalThis.matchMedia === 'function') {
      const mql = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
      setReduceMotion(mql.matches);
      const onChange = (event: MediaQueryListEvent) => {
        if (mounted) setReduceMotion(event.matches);
      };
      mql.addEventListener?.('change', onChange);
      return () => {
        mounted = false;
        mql.removeEventListener?.('change', onChange);
      };
    }

    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(Boolean(enabled));
      })
      .catch(() => {});

    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (enabled) => {
        if (mounted) setReduceMotion(Boolean(enabled));
      },
    );

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}
