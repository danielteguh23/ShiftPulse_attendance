import { Appearance, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { getPalette, type ThemeMode, type ThemePalette } from '@/theme/palette';

const THEME_KEY = 'shiftpulse.theme_mode';

export type ThemePreference = 'system' | ThemeMode;

function resolveSystemTheme(): ThemeMode {
  return Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
}

function resolveMode(preference: ThemePreference): ThemeMode {
  return preference === 'system' ? resolveSystemTheme() : preference;
}

async function loadSavedPreference(): Promise<ThemePreference> {
  try {
    const saved =
      Platform.OS === 'web'
        ? globalThis.localStorage?.getItem(THEME_KEY)
        : await SecureStore.getItemAsync(THEME_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
    return 'system';
  } catch {
    return 'system';
  }
}

async function persistPreference(preference: ThemePreference): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.setItem(THEME_KEY, preference);
      return;
    }
    await SecureStore.setItemAsync(THEME_KEY, preference);
  } catch {
    // Ignore persistence failures on restricted storage environments.
  }
}

interface ThemeState {
  preference: ThemePreference;
  mode: ThemeMode;
  palette: ThemePalette;
  hydrateTheme: () => Promise<void>;
  syncSystemTheme: () => void;
  toggleTheme: () => void;
  setThemeMode: (mode: ThemeMode) => void;
  setThemePreference: (preference: ThemePreference) => void;
}

const initialSystemMode = resolveSystemTheme();

export const useThemeStore = create<ThemeState>((set, get) => ({
  preference: 'system',
  mode: initialSystemMode,
  palette: getPalette(initialSystemMode),

  hydrateTheme: async () => {
    const saved = await loadSavedPreference();
    const resolved = resolveMode(saved);
    set({
      preference: saved,
      mode: resolved,
      palette: getPalette(resolved),
    });
  },

  syncSystemTheme: () => {
    if (get().preference !== 'system') {
      return;
    }
    const resolved = resolveSystemTheme();
    if (resolved !== get().mode) {
      set({
        mode: resolved,
        palette: getPalette(resolved),
      });
    }
  },

  toggleTheme: () => {
    const nextMode: ThemeMode = get().mode === 'dark' ? 'light' : 'dark';
    set({
      preference: nextMode,
      mode: nextMode,
      palette: getPalette(nextMode),
    });
    void persistPreference(nextMode);
  },

  setThemeMode: (mode) => {
    set({
      preference: mode,
      mode,
      palette: getPalette(mode),
    });
    void persistPreference(mode);
  },

  setThemePreference: (preference) => {
    const resolved = resolveMode(preference);
    set({
      preference,
      mode: resolved,
      palette: getPalette(resolved),
    });
    void persistPreference(preference);
  },
}));
