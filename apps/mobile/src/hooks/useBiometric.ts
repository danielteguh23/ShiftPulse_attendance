import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';

export type BiometricLabel = 'Face ID' | 'Sidik Jari' | 'Biometrik';

export interface UseBiometricResult {
  isSupported: boolean;
  biometricLabel: BiometricLabel;
  isAuthenticating: boolean;
  authenticateWithBiometric: (promptMessage?: string) => Promise<boolean>;
}

export function useBiometric(): UseBiometricResult {
  const [isSupported, setIsSupported] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState<BiometricLabel>('Biometrik');
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') {
      setIsSupported(false);
      return;
    }

    let mounted = true;

    const inspectHardware = async () => {
      try {
        const [hasHardware, isEnrolled, types] = await Promise.all([
          LocalAuthentication.hasHardwareAsync(),
          LocalAuthentication.isEnrolledAsync(),
          LocalAuthentication.supportedAuthenticationTypesAsync(),
        ]);

        if (!mounted) {
          return;
        }

        setIsSupported(hasHardware && isEnrolled);

        if (
          types.includes(
            LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
          )
        ) {
          setBiometricLabel('Face ID');
        } else if (
          types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)
        ) {
          setBiometricLabel('Sidik Jari');
        } else {
          setBiometricLabel('Biometrik');
        }
      } catch {
        if (mounted) {
          setIsSupported(false);
        }
      }
    };

    void inspectHardware();

    return () => {
      mounted = false;
    };
  }, []);

  const authenticateWithBiometric = useCallback(
    async (promptMessage = 'Verifikasi identitas untuk masuk ke ShiftPulse') => {
      if (!isSupported) {
        return false;
      }

      setIsAuthenticating(true);
      try {
        const result = await LocalAuthentication.authenticateAsync({
          promptMessage,
          cancelLabel: 'Gunakan Password',
          disableDeviceFallback: false,
        });
        return result.success;
      } catch {
        return false;
      } finally {
        setIsAuthenticating(false);
      }
    },
    [isSupported],
  );

  return {
    isSupported,
    biometricLabel,
    isAuthenticating,
    authenticateWithBiometric,
  };
}
