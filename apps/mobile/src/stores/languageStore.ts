import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

export type AppLanguage = 'id' | 'en';

const LANG_KEY = 'shiftpulse.language';

async function loadSavedLanguage(): Promise<AppLanguage> {
  try {
    if (Platform.OS === 'web') {
      const saved = globalThis.localStorage?.getItem(LANG_KEY);
      return saved === 'en' ? 'en' : 'id';
    }
    const saved = await SecureStore.getItemAsync(LANG_KEY);
    return saved === 'en' ? 'en' : 'id';
  } catch {
    return 'id';
  }
}

async function persistLanguage(lang: AppLanguage): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.setItem(LANG_KEY, lang);
      return;
    }
    await SecureStore.setItemAsync(LANG_KEY, lang);
  } catch {
    // Ignore persistence errors
  }
}

interface LanguageState {
  language: AppLanguage;
  hydrateLanguage: () => Promise<void>;
  setLanguage: (lang: AppLanguage) => void;
}

export const useLanguageStore = create<LanguageState>((set) => ({
  language:
    Platform.OS === 'web' && globalThis.localStorage?.getItem(LANG_KEY) === 'en'
      ? 'en'
      : 'id',
  hydrateLanguage: async () => {
    const saved = await loadSavedLanguage();
    set({ language: saved });
  },
  setLanguage: (language) => {
    void persistLanguage(language);
    set({ language });
  },
}));
