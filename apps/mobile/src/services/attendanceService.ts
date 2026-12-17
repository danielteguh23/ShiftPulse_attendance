import { apiDownloadText, apiRequest } from '@/services/apiClient';
import type {
  AttendanceRecord,
  ClockInRequestPayload,
  ClockOutRequestPayload,
  MonthlyTeamRecapEntry,
  OfflineAttendanceQueueItem,
  OfflineSyncItemResult,
  TeamMonitorEntry,
} from '@/types/attendance';

export async function submitClockIn(
  payload: ClockInRequestPayload,
): Promise<{ attendance: AttendanceRecord; deduplicated: boolean }> {
  return apiRequest<{ attendance: AttendanceRecord; deduplicated: boolean }>(
    '/api/attendance/clock-in',
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function submitClockOut(
  payload: ClockOutRequestPayload,
): Promise<{ attendance: AttendanceRecord; distanceMeters: number }> {
  return apiRequest<{ attendance: AttendanceRecord; distanceMeters: number }>(
    '/api/attendance/clock-out',
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function syncOfflineAttendanceBatch(
  items: OfflineAttendanceQueueItem[],
): Promise<{ results: OfflineSyncItemResult[] }> {
  const payloadItems = items.map((item) => {
    if (item.action === 'CLOCK_IN') {
      return {
        action: 'CLOCK_IN' as const,
        idempotencyKey: item.idempotencyKey,
        ...(item.branchId ? { branchId: item.branchId } : {}),
        latitude: item.latitude,
        longitude: item.longitude,
        photoUrl: item.photoUri,
        isMockedLocation: item.isMockedLocation,
        clientCapturedAt: item.clientCapturedAt,
        timezoneOffsetMinutes: item.timezoneOffsetMinutes,
      };
    }

    return {
      action: 'CLOCK_OUT' as const,
      idempotencyKey: item.idempotencyKey,
      latitude: item.latitude,
      longitude: item.longitude,
      photoUrl: item.photoUri,
      isMockedLocation: item.isMockedLocation,
      clientCapturedAt: item.clientCapturedAt,
      timezoneOffsetMinutes: item.timezoneOffsetMinutes,
    };
  });

  return apiRequest<{ results: OfflineSyncItemResult[] }>('/api/attendance/sync', {
    method: 'POST',
    body: { items: payloadItems },
  });
}

export async function fetchAttendanceHistory(
  month?: string,
): Promise<{ logs: AttendanceRecord[] }> {
  const query = month ? `?month=${encodeURIComponent(month)}` : '';
  return apiRequest<{ logs: AttendanceRecord[] }>(`/api/attendance${query}`);
}

export async function fetchTeamMonitor(): Promise<{
  date: string;
  team: TeamMonitorEntry[];
}> {
  return apiRequest<{ date: string; team: TeamMonitorEntry[] }>('/api/attendance/team');
}

export async function fetchMonthlyTeamRecap(month?: string): Promise<{
  month: string;
  summary: MonthlyTeamRecapEntry[];
}> {
  const query = month ? `?month=${encodeURIComponent(month)}` : '';
  return apiRequest<{ month: string; summary: MonthlyTeamRecapEntry[] }>(
    `/api/attendance/team/monthly${query}`,
  );
}

export async function submitBreakAction(
  action: 'START' | 'END',
): Promise<{ attendance: AttendanceRecord }> {
  return apiRequest<{ attendance: AttendanceRecord }>('/api/attendance/break', {
    method: 'POST',
    body: { action },
  });
}

export async function downloadMonthlyAttendanceCsv(month?: string): Promise<string> {
  const query = month ? `?month=${encodeURIComponent(month)}` : '';
  return apiDownloadText(`/api/attendance/export${query}`);
}

export interface MonthlySummary {
  presentDays: number;
  lateCount: number;
  overtimeHours: number;
  remainingLeaveDays: number;
  payslip?: {
    baseSalary: number;
    attendanceAllowance: number;
    overtimePay: number;
    lateDeduction: number;
    netSalary: number;
  };
}

export async function fetchMonthlySummary(): Promise<MonthlySummary> {
  return apiRequest<MonthlySummary>('/api/attendance/summary', {
    method: 'GET',
  });
}
