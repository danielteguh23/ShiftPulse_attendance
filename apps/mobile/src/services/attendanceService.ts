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
  month?: string;
  presentDays: number;
  lateCount: number;
  overtimeHours: number;
  remainingLeaveDays: number;
  punctualityStreak?: number;
  payslip?: {
    baseSalary: number;
    attendanceAllowance: number;
    overtimePay: number;
    lateDeduction: number;
    netSalary: number;
  };
}

export async function fetchMonthlySummary(month?: string): Promise<MonthlySummary> {
  const query = month ? `?month=${encodeURIComponent(month)}` : '';
  return apiRequest<MonthlySummary>(`/api/attendance/summary${query}`, {
    method: 'GET',
  });
}

export interface EmployeeRosterDay {
  dayOfWeek: number;
  isExplicit: boolean;
  shift: { id: string; name: string; startTime: string; endTime: string } | null;
}

export interface EmployeeRosterData {
  days: EmployeeRosterDay[];
  colleagues: Array<{ id: string; fullName: string; branchName: string | null }>;
}

export async function fetchEmployeeRoster(
  userId: string,
): Promise<EmployeeRosterData> {
  const res = await apiRequest<{
    rows: Array<{ user: { id: string }; days: EmployeeRosterDay[] }>;
    colleagues: Array<{ id: string; fullName: string; branchName: string | null }>;
  }>('/api/roster', { method: 'GET' });
  const myRow = res.rows.find((r) => r.user.id === userId) ?? res.rows[0];
  return {
    days: myRow?.days ?? [],
    colleagues: res.colleagues ?? [],
  };
}

export interface MobileShiftSwapRecord {
  id: string;
  date: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requester: { id: string; fullName: string };
  targetUser: { id: string; fullName: string };
}

export async function fetchShiftSwaps(): Promise<MobileShiftSwapRecord[]> {
  const res = await apiRequest<{ swaps: MobileShiftSwapRecord[] }>(
    '/api/shift-swaps',
    { method: 'GET' },
  );
  return res.swaps;
}

export async function createShiftSwap(input: {
  targetUserId: string;
  date: string;
  reason: string;
}): Promise<MobileShiftSwapRecord> {
  const res = await apiRequest<{ swap: MobileShiftSwapRecord }>(
    '/api/shift-swaps',
    {
      method: 'POST',
      body: input,
    },
  );
  return res.swap;
}
