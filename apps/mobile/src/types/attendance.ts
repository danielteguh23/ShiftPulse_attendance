import type { AuthUserProfile } from '@/types/auth';

export type AttendanceStatus = 'ON_TIME' | 'LATE' | 'REMOTE';
export type OfflineQueueAction = 'CLOCK_IN' | 'CLOCK_OUT';
export type OfflineQueueStatus = 'PENDING_SYNC' | 'SYNCING' | 'FAILED';

export interface AttendanceRecord {
  id: string;
  idempotencyKey: string;
  tenantId: string;
  userId: string;
  branchId: string;
  date: string;
  clockInTime: string;
  clockInLat: number;
  clockInLng: number;
  clockInDistanceM: number;
  clockInPhotoUrl: string;
  clockOutTime: string | null;
  clockOutLat: number | null;
  clockOutLng: number | null;
  clockOutPhotoUrl: string | null;
  breakStartTime?: string | null;
  breakEndTime?: string | null;
  breakDurationMins?: number;
  status: AttendanceStatus;
  lateMinutes: number;
  isSyncedFromOffline: boolean;
  createdAt: string;
  branch?: {
    id: string;
    name: string;
  };
}

export interface ClockInRequestPayload {
  idempotencyKey: string;
  branchId?: string;
  latitude: number;
  longitude: number;
  photoUrl: string;
  isMockedLocation: boolean;
  gpsAccuracyMeters?: number;
  clientCapturedAt?: string;
  isSyncedFromOffline?: boolean;
  timezoneOffsetMinutes: number;
}

export interface ClockOutRequestPayload {
  latitude: number;
  longitude: number;
  photoUrl: string;
  isMockedLocation: boolean;
  gpsAccuracyMeters?: number;
  clientCapturedAt?: string;
  timezoneOffsetMinutes: number;
}

export interface OfflineAttendanceQueueItem {
  idempotencyKey: string;
  tenantId: string;
  userId: string;
  branchId: string | null;
  action: OfflineQueueAction;
  latitude: number;
  longitude: number;
  distanceMeters: number;
  photoUri: string;
  isMockedLocation: boolean;
  clientCapturedAt: string;
  timezoneOffsetMinutes: number;
  syncStatus: OfflineQueueStatus;
  retryCount: number;
  lastError: string | null;
  createdAt: string;
}

export interface OfflineSyncItemResult {
  idempotencyKey: string;
  action: OfflineQueueAction;
  status: 'SYNCED' | 'DEDUPLICATED' | 'FAILED';
  errorCode?: string;
  message?: string;
}

export type TeamMonitorStatus = 'PRESENT' | 'LATE' | 'REMOTE' | 'ON_LEAVE' | 'ABSENT';

export interface TeamMonitorEntry {
  user: Pick<
    AuthUserProfile,
    'id' | 'fullName' | 'email' | 'role' | 'isRemoteWorker'
  > & {
    branch: { id: string; name: string } | null;
    shift: { id: string; name: string; startTime: string; endTime: string } | null;
  };
  monitorStatus: TeamMonitorStatus;
  attendance: {
    userId: string;
    status: AttendanceStatus;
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
  user: Pick<
    AuthUserProfile,
    'id' | 'fullName' | 'email' | 'role' | 'isRemoteWorker'
  > & {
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
