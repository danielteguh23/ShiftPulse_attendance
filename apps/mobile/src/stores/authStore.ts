import { create } from 'zustand';
import {
  clearCachedUserProfiles,
  loadCachedUserProfile,
  saveCachedUserProfile,
} from '@/db/userContextCache';
import { setSessionExpiredListener } from '@/services/apiClient';
import {
  fetchCurrentUserProfile,
  loginWithCredentials,
  type LoginCredentials,
} from '@/services/authService';
import {
  clearTokenPair,
  getAccessToken,
  getBiometricPreference,
  saveTokenPair,
  setBiometricPreference,
} from '@/services/tokenStorage';
import { MobileApiError } from '@/types/api';
import type { AuthUserProfile, BranchSummary } from '@/types/auth';

interface AuthState {
  user: AuthUserProfile | null;
  isHydrated: boolean;
  isAuthenticated: boolean;
  isBiometricEnabled: boolean;
  isBiometricUnlocked: boolean;
  isLoading: boolean;
  error: string | null;
  hydrateSession: () => Promise<void>;
  login: (credentials: LoginCredentials) => Promise<AuthUserProfile>;
  logout: () => Promise<void>;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
  setBiometricUnlocked: (unlocked: boolean) => void;
  updateCachedBranch: (branch: BranchSummary) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => {
  setSessionExpiredListener(() => {
    set({
      user: null,
      isAuthenticated: false,
      isBiometricUnlocked: false,
    });
  });

  return {
    user: null,
    isHydrated: false,
    isAuthenticated: false,
    isBiometricEnabled: false,
    isBiometricUnlocked: false,
    isLoading: false,
    error: null,

    hydrateSession: async () => {
      try {
        const [accessToken, biometricEnabled] = await Promise.all([
          getAccessToken(),
          getBiometricPreference(),
        ]);

        if (!accessToken) {
          set({
            user: null,
            isAuthenticated: false,
            isBiometricEnabled: biometricEnabled,
            isBiometricUnlocked: false,
            isHydrated: true,
          });
          return;
        }

        // Hydrate from local SQLite first so cold-start works without internet access.
        const cachedProfile = await loadCachedUserProfile();
        if (cachedProfile) {
          set({
            user: cachedProfile,
            isAuthenticated: true,
            isBiometricEnabled: biometricEnabled,
            isBiometricUnlocked: !biometricEnabled,
          });
        }

        try {
          const { user } = await fetchCurrentUserProfile();
          await saveCachedUserProfile(user);
          set({
            user,
            isAuthenticated: true,
            isBiometricEnabled: biometricEnabled,
            isBiometricUnlocked: cachedProfile
              ? get().isBiometricUnlocked
              : !biometricEnabled,
            isHydrated: true,
          });
        } catch (err) {
          if (err instanceof MobileApiError && err.statusCode === 401) {
            await clearTokenPair();
            await clearCachedUserProfiles();
            set({
              user: null,
              isAuthenticated: false,
              isBiometricUnlocked: false,
              isHydrated: true,
            });
            return;
          }
          // Network unreachable: retain cached offline session if available.
          set({ isHydrated: true });
        }
      } catch {
        set({ isHydrated: true });
      }
    },

    login: async (credentials) => {
      set({ isLoading: true, error: null });
      try {
        const result = await loginWithCredentials(credentials);
        await saveTokenPair({
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
        });
        await saveCachedUserProfile(result.user);

        set({
          user: result.user,
          isAuthenticated: true,
          isBiometricUnlocked: true,
          isLoading: false,
          error: null,
        });

        return result.user;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Gagal masuk ke akun ShiftPulse.';
        set({ isLoading: false, error: message });
        throw err;
      }
    },

    logout: async () => {
      await Promise.allSettled([clearTokenPair(), clearCachedUserProfiles()]);
      set({
        user: null,
        isAuthenticated: false,
        isBiometricUnlocked: false,
        error: null,
      });
    },

    setBiometricEnabled: async (enabled) => {
      await setBiometricPreference(enabled);
      set({
        isBiometricEnabled: enabled,
        isBiometricUnlocked: true,
      });
    },

    setBiometricUnlocked: (unlocked) => {
      set({ isBiometricUnlocked: unlocked });
    },

    updateCachedBranch: async (branch) => {
      const current = get().user;
      if (!current || current.branch?.id !== branch.id) {
        return;
      }
      const updatedUser: AuthUserProfile = {
        ...current,
        branch,
      };
      await saveCachedUserProfile(updatedUser);
      set({ user: updatedUser });
    },
  };
});
