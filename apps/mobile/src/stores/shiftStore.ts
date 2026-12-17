import { create } from 'zustand';
import {
  countPendingOfflineItems,
  enqueueOfflineAttendance,
  listUserOfflineQueueItems,
} from '@/db/offlineQueueRepository';
import {
  fetchAttendanceHistory,
  submitClockIn,
  submitClockOut,
} from '@/services/attendanceService';
import { useNetworkStore } from '@/stores/networkStore';
import { MobileApiError } from '@/types/api';
import type {
  AttendanceRecord,
  OfflineAttendanceQueueItem,
  OfflineQueueAction,
} from '@/types/attendance';
import {
  getDeviceTimezoneOffsetMinutes,
  toLocalDateKey,
  toYearMonthKey,
} from '@/utils/date';
import { generateIdempotencyKey } from '@/utils/idempotency';

export interface PerformAttendanceParams {
  action: OfflineQueueAction;
  tenantId: string;
  userId: string;
  branchId: string | null;
  latitude: number;
  longitude: number;
  distanceMeters: number;
  photoUri: string;
  isMockedLocation: boolean;
  gpsAccuracyMeters?: number;
}

export interface PerformAttendanceOutcome {
  mode: 'ONLINE' | 'QUEUED_OFFLINE';
  attendance?: AttendanceRecord;
  queuedItem?: OfflineAttendanceQueueItem;
}

interface ShiftState {
  todayAttendance: AttendanceRecord | null;
  offlineQueueItems: OfflineAttendanceQueueItem[];
  monthlyLogs: AttendanceRecord[];
  selectedMonth: string;
  isLoadingLogs: boolean;
  isSubmitting: boolean;
  error: string | null;
  refreshAttendanceData: (
    tenantId: string,
    userId: string,
    month?: string,
  ) => Promise<void>;
  performAttendance: (
    params: PerformAttendanceParams,
  ) => Promise<PerformAttendanceOutcome>;
}

function isTransportFailure(error: unknown): boolean {
  // Business/domain HTTP rejections (4xx such as GEOFENCE_VIOLATION or MOCK_LOCATION_DETECTED) must not be queued offline.
  if (error instanceof MobileApiError) {
    return error.statusCode >= 500;
  }
  return true;
}

export const useShiftStore = create<ShiftState>((set, get) => ({
  todayAttendance: null,
  offlineQueueItems: [],
  monthlyLogs: [],
  selectedMonth: toYearMonthKey(),
  isLoadingLogs: false,
  isSubmitting: false,
  error: null,

  refreshAttendanceData: async (tenantId, userId, month) => {
    const targetMonth = month ?? get().selectedMonth;
    set({ isLoadingLogs: true, selectedMonth: targetMonth, error: null });

    const [queueItems, pendingCount] = await Promise.all([
      listUserOfflineQueueItems(tenantId, userId),
      countPendingOfflineItems(tenantId, userId),
    ]);
    useNetworkStore.getState().setPendingSyncCount(pendingCount);

    const isOnline = useNetworkStore.getState().isOnline;
    if (!isOnline) {
      set({
        offlineQueueItems: queueItems,
        isLoadingLogs: false,
      });
      return;
    }

    try {
      const { logs } = await fetchAttendanceHistory(targetMonth);
      const todayKey = toLocalDateKey();
      const todayMatch =
        logs.find((record) => record.date.slice(0, 10) === todayKey) ??
        (targetMonth === toYearMonthKey() ? null : get().todayAttendance);

      set({
        monthlyLogs: logs,
        todayAttendance: todayMatch,
        offlineQueueItems: queueItems,
        isLoadingLogs: false,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal memuat riwayat kehadiran.';
      set({
        offlineQueueItems: queueItems,
        isLoadingLogs: false,
        error: message,
      });
    }
  },

  performAttendance: async (params) => {
    set({ isSubmitting: true, error: null });
    const clientCapturedAt = new Date().toISOString();
    const timezoneOffsetMinutes = getDeviceTimezoneOffsetMinutes();
    const idempotencyKey = generateIdempotencyKey();
    const isOnline = useNetworkStore.getState().isOnline;

    const enqueueLocally = async (): Promise<PerformAttendanceOutcome> => {
      const queuedItem = await enqueueOfflineAttendance({
        idempotencyKey,
        tenantId: params.tenantId,
        userId: params.userId,
        branchId: params.branchId,
        action: params.action,
        latitude: params.latitude,
        longitude: params.longitude,
        distanceMeters: params.distanceMeters,
        photoUri: params.photoUri,
        isMockedLocation: params.isMockedLocation,
        clientCapturedAt,
        timezoneOffsetMinutes,
      });

      const [queueItems, pendingCount] = await Promise.all([
        listUserOfflineQueueItems(params.tenantId, params.userId),
        countPendingOfflineItems(params.tenantId, params.userId),
      ]);
      useNetworkStore.getState().setPendingSyncCount(pendingCount);

      set({
        offlineQueueItems: queueItems,
        isSubmitting: false,
      });

      return { mode: 'QUEUED_OFFLINE', queuedItem };
    };

    if (!isOnline) {
      return enqueueLocally();
    }

    try {
      if (params.action === 'CLOCK_IN') {
        const { attendance } = await submitClockIn({
          idempotencyKey,
          ...(params.branchId ? { branchId: params.branchId } : {}),
          latitude: params.latitude,
          longitude: params.longitude,
          photoUrl: params.photoUri,
          isMockedLocation: params.isMockedLocation,
          gpsAccuracyMeters: params.gpsAccuracyMeters,
          clientCapturedAt,
          isSyncedFromOffline: false,
          timezoneOffsetMinutes,
        });

        set((state) => ({
          todayAttendance: attendance,
          monthlyLogs: [
            attendance,
            ...state.monthlyLogs.filter((item) => item.id !== attendance.id),
          ],
          isSubmitting: false,
        }));

        return { mode: 'ONLINE', attendance };
      }

      const { attendance } = await submitClockOut({
        latitude: params.latitude,
        longitude: params.longitude,
        photoUrl: params.photoUri,
        isMockedLocation: params.isMockedLocation,
        gpsAccuracyMeters: params.gpsAccuracyMeters,
        clientCapturedAt,
        timezoneOffsetMinutes,
      });

      set((state) => ({
        todayAttendance: attendance,
        monthlyLogs: state.monthlyLogs.map((item) =>
          item.id === attendance.id ? attendance : item,
        ),
        isSubmitting: false,
      }));

      return { mode: 'ONLINE', attendance };
    } catch (err) {
      if (isTransportFailure(err)) {
        return enqueueLocally();
      }

      const message =
        err instanceof Error ? err.message : 'Gagal mencatat kehadiran.';
      set({ isSubmitting: false, error: message });
      throw err;
    }
  },
}));
