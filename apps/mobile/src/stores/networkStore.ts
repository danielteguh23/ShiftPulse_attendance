import { create } from 'zustand';

interface NetworkState {
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  setConnectivity: (isOnline: boolean) => void;
  setSyncing: (isSyncing: boolean) => void;
  setPendingSyncCount: (count: number) => void;
  recordSyncSuccess: (remainingCount: number) => void;
  recordSyncError: (message: string) => void;
}

export const useNetworkStore = create<NetworkState>((set) => ({
  isOnline: true,
  isSyncing: false,
  pendingSyncCount: 0,
  lastSyncedAt: null,
  lastSyncError: null,

  setConnectivity: (isOnline) => set({ isOnline }),
  setSyncing: (isSyncing) => set({ isSyncing }),
  setPendingSyncCount: (pendingSyncCount) => set({ pendingSyncCount }),
  recordSyncSuccess: (remainingCount) =>
    set({
      isSyncing: false,
      pendingSyncCount: remainingCount,
      lastSyncedAt: new Date().toISOString(),
      lastSyncError: null,
    }),
  recordSyncError: (message) =>
    set({
      isSyncing: false,
      lastSyncError: message,
    }),
}));
