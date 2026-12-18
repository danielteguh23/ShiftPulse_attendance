import React, { useEffect } from 'react';
import { Appearance, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Slot, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StateNotice } from '@/components/AppPrimitives';
import { BiometricLockView } from '@/components/BiometricLockView';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { useAuthStore } from '@/stores/authStore';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';

export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();

  const mode = useThemeStore((state) => state.mode);
  const palette = useThemeStore((state) => state.palette);
  const hydrateTheme = useThemeStore((state) => state.hydrateTheme);
  const syncSystemTheme = useThemeStore((state) => state.syncSystemTheme);
  const isEn = useLanguageStore((state) => state.language) === 'en';
  const hydrateLanguage = useLanguageStore((state) => state.hydrateLanguage);

  const isHydrated = useAuthStore((state) => state.isHydrated);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isBiometricEnabled = useAuthStore((state) => state.isBiometricEnabled);
  const isBiometricUnlocked = useAuthStore((state) => state.isBiometricUnlocked);
  const hydrateSession = useAuthStore((state) => state.hydrateSession);

  useOfflineSync();

  useEffect(() => {
    void hydrateTheme();
    void hydrateLanguage();
    void hydrateSession();
  }, [hydrateTheme, hydrateLanguage, hydrateSession]);

  useEffect(() => {
    const subscription = Appearance.addChangeListener(() => {
      syncSystemTheme();
    });
    return () => subscription.remove();
  }, [syncSystemTheme]);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }

    const inAuthGroup = segments[0] === '(auth)';

    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (isAuthenticated && inAuthGroup) {
      router.replace('/');
    }
  }, [isHydrated, isAuthenticated, segments, router]);

  if (!isHydrated) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={[styles.loadingRoot, { backgroundColor: palette.bg }]}>
          <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
          <View style={styles.loadingWrap}>
            <StateNotice
              kind="loading"
              title={isEn ? 'Loading ShiftPulse Session' : 'Memuat Sesi ShiftPulse'}
              description={
                isEn
                  ? 'Checking saved credentials and local branch configuration...'
                  : 'Memeriksa kredensial tersimpan dan konfigurasi cabang lokal...'
              }
            />
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  if (isAuthenticated && isBiometricEnabled && !isBiometricUnlocked) {
    return (
      <SafeAreaProvider>
        <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
        <BiometricLockView />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <View style={[styles.appRoot, { backgroundColor: palette.bg }]}>
        <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
        <Slot />
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  appRoot: {
    flex: 1,
  },
  loadingRoot: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  loadingWrap: {
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
});
