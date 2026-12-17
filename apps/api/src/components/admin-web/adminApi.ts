export type UserRole =
  | 'ADMIN'
  | 'HR'
  | 'MANAGER'
  | 'SUPERVISOR'
  | 'STAFF'
  | 'INTERN'
  | 'EMPLOYEE';

export const ALL_ROLES: UserRole[] = [
  'EMPLOYEE',
  'STAFF',
  'INTERN',
  'SUPERVISOR',
  'MANAGER',
  'HR',
  'ADMIN',
];

export interface AuthUserProfile {
  id: string;
  tenantId: string;
  fullName: string;
  email: string;
  role: UserRole;
  isRemoteWorker: boolean;
  tenant: { id: string; name: string };
  branch: {
    id: string;
    name: string;
    address: string;
    latitude: number;
    longitude: number;
    radiusMeters: number;
  } | null;
  shift: {
    id: string;
    name: string;
    startTime: string;
    endTime: string;
    gracePeriodMins: number;
  } | null;
}

export interface TeamMonitorEntry {
  user: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
    isRemoteWorker: boolean;
    branch: { id: string; name: string } | null;
    shift: { id: string; name: string; startTime: string; endTime: string } | null;
  };
  monitorStatus: 'PRESENT' | 'LATE' | 'REMOTE' | 'ON_LEAVE' | 'ABSENT';
  attendance: {
    userId: string;
    status: 'ON_TIME' | 'LATE' | 'REMOTE';
    lateMinutes: number;
    clockInTime: string;
    clockOutTime: string | null;
    clockInDistanceM: number;
    clockInPhotoUrl?: string | null;
    clockOutPhotoUrl?: string | null;
  } | null;
  leaveType: string | null;
}

export interface MonthlyTeamRecapEntry {
  user: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
    isRemoteWorker: boolean;
    branch: { id: string; name: string } | null;
    shift: { id: string; name: string; startTime: string; endTime: string } | null;
  };
  presentDays: number;
  onTimeDays: number;
  lateDays: number;
  totalLateMinutes: number;
  approvedLeaveDays: number;
  totalWorkMinutes: number;
  totalBreakMinutes: number;
}

export interface LeaveRequestRecord {
  id: string;
  type: 'SICK' | 'ANNUAL_LEAVE' | 'CLOCK_CORRECTION' | 'OVERTIME';
  startDate: string;
  endDate: string;
  reason: string;
  correctedClockIn?: string | null;
  correctedClockOut?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  user?: {
    id: string;
    fullName: string;
    email: string;
    branch: { id: string; name: string } | null;
  };
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  createdBy: { id: string; fullName: string };
}

export interface BranchRecord {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

export interface ShiftRecord {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  gracePeriodMins: number;
}

export interface EmployeeRecord {
  id: string;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE';
  isRemoteWorker: boolean;
  baseSalary?: number;
  attendanceAllowance?: number;
  branchId: string | null;
  shiftId: string | null;
  branch: { id: string; name: string } | null;
  shift: { id: string; name: string; startTime: string; endTime: string } | null;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetLabel: string;
  details: string | null;
  createdAt: string;
}

const ACCESS_KEY = 'shiftpulse.web_admin.access_token';
const REFRESH_KEY = 'shiftpulse.web_admin.refresh_token';

export function getStoredTokens(): {
  accessToken: string | null;
  refreshToken: string | null;
} {
  if (typeof window === 'undefined') {
    return { accessToken: null, refreshToken: null };
  }
  return {
    accessToken: window.localStorage.getItem(ACCESS_KEY),
    refreshToken: window.localStorage.getItem(REFRESH_KEY),
  };
}

export function saveStoredTokens(accessToken: string, refreshToken: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ACCESS_KEY, accessToken);
  window.localStorage.setItem(REFRESH_KEY, refreshToken);
}

export function clearStoredTokens(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(ACCESS_KEY);
  window.localStorage.removeItem(REFRESH_KEY);
}

async function refreshTokenFlow(): Promise<string | null> {
  const { refreshToken } = getStoredTokens();
  if (!refreshToken) return null;

  const res = await fetch('/api/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });

  if (!res.ok) {
    clearStoredTokens();
    return null;
  }

  const json = (await res.json()) as {
    success: boolean;
    data?: { accessToken: string; refreshToken: string };
  };
  if (!json.success || !json.data) {
    clearStoredTokens();
    return null;
  }

  saveStoredTokens(json.data.accessToken, json.data.refreshToken);
  return json.data.accessToken;
}

export async function adminFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    requiresAuth?: boolean;
  } = {},
  isRetry = false,
): Promise<T> {
  const { method = 'GET', body, requiresAuth = true } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (requiresAuth) {
    const { accessToken } = getStoredTokens();
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
  }

  const res = await fetch(path, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  if (res.status === 401 && requiresAuth && !isRetry) {
    const nextToken = await refreshTokenFlow();
    if (nextToken) {
      return adminFetch<T>(path, options, true);
    }
  }

  const json = (await res.json()) as {
    success?: boolean;
    data?: T;
    error?: { message?: string };
  };

  if (!res.ok || !json.success || json.data === undefined) {
    throw new Error(json.error?.message ?? `Permintaan gagal (HTTP ${res.status}).`);
  }

  return json.data;
}

export async function downloadCsvReport(month: string): Promise<void> {
  const { accessToken } = getStoredTokens();
  const res = await fetch(`/api/attendance/export?month=${encodeURIComponent(month)}`, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  });
  if (!res.ok) {
    throw new Error('Gagal mengunduh laporan CSV.');
  }
  const csvText = await res.text();
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `shiftpulse-rekap-${month}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
