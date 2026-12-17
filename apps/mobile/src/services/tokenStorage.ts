import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const KEYS = {
  accessToken: 'shiftpulse.access_token',
  refreshToken: 'shiftpulse.refresh_token',
  biometricEnabled: 'shiftpulse.biometric_enabled',
} as const;

const webFallbackMemory = new Map<string, string>();

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      webFallbackMemory.set(key, value);
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return globalThis.localStorage?.getItem(key) ?? webFallbackMemory.get(key) ?? null;
    } catch {
      return webFallbackMemory.get(key) ?? null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function deleteItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      // Ignore storage errors in restricted web contexts.
    }
    webFallbackMemory.delete(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export interface StoredTokenPair {
  accessToken: string;
  refreshToken: string;
}

export async function saveTokenPair(tokens: StoredTokenPair): Promise<void> {
  await Promise.all([
    setItem(KEYS.accessToken, tokens.accessToken),
    setItem(KEYS.refreshToken, tokens.refreshToken),
  ]);
}

export async function getAccessToken(): Promise<string | null> {
  return getItem(KEYS.accessToken);
}

export async function getRefreshToken(): Promise<string | null> {
  return getItem(KEYS.refreshToken);
}

export async function clearTokenPair(): Promise<void> {
  await Promise.all([deleteItem(KEYS.accessToken), deleteItem(KEYS.refreshToken)]);
}

export async function setBiometricPreference(enabled: boolean): Promise<void> {
  await setItem(KEYS.biometricEnabled, enabled ? '1' : '0');
}

export async function getBiometricPreference(): Promise<boolean> {
  const val = await getItem(KEYS.biometricEnabled);
  return val === '1';
}
