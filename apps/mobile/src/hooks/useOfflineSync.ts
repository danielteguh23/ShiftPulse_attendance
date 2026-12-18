import { useEffect } from 'react';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import {
  countPendingOfflineItems,
  listSyncableQueueItems,
  markQueueItemFailed,
  markQueueItemSyncing,
  removeSyncedQueueItem,
} from '@/db/offlineQueueRepository';
import { syncOfflineAttendanceBatch } from '@/services/attendanceService';
import { useAuthStore } from '@/stores/authStore';
import { useNetworkStore } from '@/stores/networkStore';
import { useShiftStore } from '@/stores/shiftStore';

const BASE_BACKOFF_MS = 1_500;
const MAX_BACKOFF_MS = 30_000;
const MAX_AUTO_RETRIES = 5;

// Module-level singleton lock & timer prevent duplicate concurrent sync batches.
let workerLocked = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let attemptCount = 0;
let activeNetInfoUnsubscribe: (() => void) | null = null;
let subscriberCount = 0;

function clearRetryTimer(): void {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function resolveIsInternetOnline(state: NetInfoState): boolean {
  if (state.isConnected === false) {
    return false;
  }
  if (state.isInternetReachable === false) {
    return false;
  }
  return Boolean(state.isConnected);
}

export async function flushOfflineQueue(): Promise<void> {
  const currentUser = useAuthStore.getState().user;
  const online = useNetworkStore.getState().isOnline;

  if (!currentUser || !online || workerLocked) {
    return;
  }

  const items = await listSyncableQueueItems(
    currentUser.tenantId,
    currentUser.id,
  );
  if (items.length === 0) {
    useNetworkStore.getState().setPendingSyncCount(0);
    attemptCount = 0;
    return;
  }

  workerLocked = true;
  useNetworkStore.getState().setSyncing(true);

  try {
    for (const item of items) {
      await markQueueItemSyncing(item.idempotencyKey);
    }

    const { results } = await syncOfflineAttendanceBatch(items);

    for (const outcome of results) {
      if (outcome.status === 'SYNCED' || outcome.status === 'DEDUPLICATED') {
        await removeSyncedQueueItem(outcome.idempotencyKey);
      } else {
        await markQueueItemFailed(
          outcome.idempotencyKey,
          outcome.message ?? 'Ditolak oleh server saat sinkronisasi.',
        );
      }
    }

    const remaining = await countPendingOfflineItems(
      currentUser.tenantId,
      currentUser.id,
    );
    useNetworkStore.getState().recordSyncSuccess(remaining);
    attemptCount = 0;

    await useShiftStore
      .getState()
      .refreshAttendanceData(currentUser.tenantId, currentUser.id);
  } catch (err) {
    const errorMessage =
      err instanceof Error
        ? err.message
        : 'Koneksi terputus saat menyinkronkan antrean absensi.';

    for (const item of items) {
      await markQueueItemFailed(item.idempotencyKey, errorMessage);
    }

    useNetworkStore.getState().recordSyncError(errorMessage);

    attemptCount += 1;
    if (
      attemptCount <= MAX_AUTO_RETRIES &&
      useNetworkStore.getState().isOnline
    ) {
      const exponentialDelay = Math.min(
        BASE_BACKOFF_MS * 2 ** (attemptCount - 1),
        MAX_BACKOFF_MS,
      );
      const jitterMs = Math.floor(Math.random() * 400);
      clearRetryTimer();
      retryTimer = setTimeout(() => {
        void flushOfflineQueue();
      }, exponentialDelay + jitterMs);
    }
  } finally {
    workerLocked = false;
  }
}

/**
 * Mounts the single NetInfo connectivity listener and triggers auto-sync.
 * Safe even if called from multiple components because listener & lock are singleton-managed.
 */
export function useOfflineSync() {
  const user = useAuthStore((state) => state.user);
  const isOnline = useNetworkStore((state) => state.isOnline);
  const isSyncing = useNetworkStore((state) => state.isSyncing);
  const pendingSyncCount = useNetworkStore((state) => state.pendingSyncCount);

  useEffect(() => {
    subscriberCount += 1;
    if (!activeNetInfoUnsubscribe) {
      activeNetInfoUnsubscribe = NetInfo.addEventListener((netState) => {
        const nextOnline = resolveIsInternetOnline(netState);
        const prevOnline = useNetworkStore.getState().isOnline;
        useNetworkStore.getState().setConnectivity(nextOnline);

        if (!nextOnline) {
          clearRetryTimer();
          return;
        }

        if (!prevOnline && nextOnline) {
          attemptCount = 0;
          void flushOfflineQueue();
        }
      });
    }

    return () => {
      subscriberCount = Math.max(0, subscriberCount - 1);
      if (subscriberCount === 0 && activeNetInfoUnsubscribe) {
        clearRetryTimer();
        activeNetInfoUnsubscribe();
        activeNetInfoUnsubscribe = null;
      }
    };
  }, []);

  useEffect(() => {
    if (user && isOnline) {
      void flushOfflineQueue();
    }
  }, [user, isOnline]);

  return {
    isOnline,
    isSyncing,
    pendingSyncCount,
    triggerManualSync: flushOfflineQueue,
  };
}

/** Read-only offline sync state + manual sync trigger without mounting extra listeners. */
export function useOfflineSyncStatus() {
  const isOnline = useNetworkStore((state) => state.isOnline);
  const isSyncing = useNetworkStore((state) => state.isSyncing);
  const pendingSyncCount = useNetworkStore((state) => state.pendingSyncCount);

  return {
    isOnline,
    isSyncing,
    pendingSyncCount,
    triggerManualSync: flushOfflineQueue,
  };
}
