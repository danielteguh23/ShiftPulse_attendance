import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppButton } from '@/components/AppPrimitives';
import { useBiometric } from '@/hooks/useBiometric';
import { useAuthStore } from '@/stores/authStore';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';

const LOGO_IMAGE = require('../../assets/images/shiftpulse-logo.jpeg');

export function BiometricLockView() {
  const palette = useThemeStore((state) => state.palette);
  const isEn = useLanguageStore((state) => state.language) === 'en';
  const user = useAuthStore((state) => state.user);
  const setBiometricUnlocked = useAuthStore((state) => state.setBiometricUnlocked);
  const logout = useAuthStore((state) => state.logout);
  const { isSupported, biometricLabel, isAuthenticating, authenticateWithBiometric } =
    useBiometric();
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const handleUnlock = async () => {
    setUnlockError(null);
    if (!isSupported) {
      setBiometricUnlocked(true);
      return;
    }

    const ok = await authenticateWithBiometric(
      isEn
        ? `Unlock ShiftPulse session for ${user?.fullName ?? 'your account'}`
        : `Buka kunci sesi ShiftPulse untuk ${user?.fullName ?? 'akun Anda'}`,
    );
    if (ok) {
      setBiometricUnlocked(true);
    } else {
      setUnlockError(
        isEn
          ? `${biometricLabel} verification canceled or failed. Try again or sign in with password.`
          : `Verifikasi ${biometricLabel} dibatalkan atau gagal. Coba lagi atau masuk ulang dengan password.`,
      );
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: palette.bg }]}>
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Image
          source={LOGO_IMAGE}
          accessibilityLabel="Logo ShiftPulse"
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          {isEn ? 'Session Locked' : 'Sesi Terkunci'}
        </Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          {user
            ? isEn
              ? `Sign back in as ${user.fullName} (${user.tenant.name}).`
              : `Masuk kembali sebagai ${user.fullName} (${user.tenant.name}).`
            : isEn
              ? 'Verify your device identity to unlock the session.'
              : 'Verifikasi identitas perangkat Anda untuk membuka sesi.'}
        </Text>

        {unlockError ? (
          <Text style={[styles.errorText, { color: palette.dangerText }]}>
            {unlockError}
          </Text>
        ) : null}

        <View style={styles.actions}>
          <AppButton
            label={isEn ? `Unlock with ${biometricLabel}` : `Buka dengan ${biometricLabel}`}
            variant="primary"
            loading={isAuthenticating}
            loadingLabel={isEn ? 'Verifying...' : 'Memverifikasi...'}
            onPress={() => {
              void handleUnlock();
            }}
          />
          <AppButton
            label={isEn ? 'Use Email & Password' : 'Gunakan Email & Password'}
            variant="secondary"
            onPress={() => {
              void logout();
            }}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    padding: 24,
    borderRadius: RADII.card,
    borderWidth: 1,
    alignItems: 'center',
    gap: 14,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  logo: {
    width: 80,
    height: 80,
    borderRadius: RADII.card,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  actions: {
    width: '100%',
    gap: 10,
    marginTop: 6,
  },
});
