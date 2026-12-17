import { useCallback, useEffect, useRef } from 'react';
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

function resolveIsInternetOnline(state: NetInfoState): boolean {
  if (state.isConnected === false) {
    return false;
  }
  if (state.isInternetReachable === false) {
    return false;
  }
  return Boolean(state.isConnected);
}

export function useOfflineSync() {
  const user = useAuthStore((state) => state.user);
  const isOnline = useNetworkStore((state) => state.isOnline);
  const isSyncing = useNetworkStore((state) => state.isSyncing);
  const pendingSyncCount = useNetworkStore((state) => state.pendingSyncCount);

  const workerLockRef = useRef(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attemptRef = useRef(0);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const flushOfflineQueue = useCallback(async () => {
    const currentUser = useAuthStore.getState().user;
    const online = useNetworkStore.getState().isOnline;

    if (!currentUser || !online || workerLockRef.current) {
      return;
    }

    const items = await listSyncableQueueItems(
      currentUser.tenantId,
      currentUser.id,
    );
    if (items.length === 0) {
      useNetworkStore.getState().setPendingSyncCount(0);
      attemptRef.current = 0;
      return;
    }

    workerLockRef.current = true;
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
      attemptRef.current = 0;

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

      attemptRef.current += 1;
      if (
        attemptRef.current <= MAX_AUTO_RETRIES &&
        useNetworkStore.getState().isOnline
      ) {
        const exponentialDelay = Math.min(
          BASE_BACKOFF_MS * 2 ** (attemptRef.current - 1),
          MAX_BACKOFF_MS,
        );
        const jitterMs = Math.floor(Math.random() * 400);
        clearRetryTimer();
        retryTimerRef.current = setTimeout(() => {
          void flushOfflineQueue();
        }, exponentialDelay + jitterMs);
      }
    } finally {
      workerLockRef.current = false;
    }
  }, [clearRetryTimer]);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((netState) => {
      const nextOnline = resolveIsInternetOnline(netState);
      const prevOnline = useNetworkStore.getState().isOnline;
      useNetworkStore.getState().setConnectivity(nextOnline);

      if (!nextOnline) {
        clearRetryTimer();
        return;
      }

      if (!prevOnline && nextOnline) {
        attemptRef.current = 0;
        void flushOfflineQueue();
      }
    });

    return () => {
      clearRetryTimer();
      unsubscribe();
    };
  }, [clearRetryTimer, flushOfflineQueue]);

  useEffect(() => {
    if (user && isOnline) {
      void flushOfflineQueue();
    }
  }, [user, isOnline, flushOfflineQueue]);

  return {
    isOnline,
    isSyncing,
    pendingSyncCount,
    triggerManualSync: flushOfflineQueue,
  };
}
