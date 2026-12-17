import { getSqliteDatabase, isNativeSqliteSupported } from '@/db/database';
import type {
  OfflineAttendanceQueueItem,
  OfflineQueueAction,
  OfflineQueueStatus,
} from '@/types/attendance';

interface SqliteQueueRow {
  idempotency_key: string;
  tenant_id: string;
  user_id: string;
  branch_id: string | null;
  action: OfflineQueueAction;
  latitude: number;
  longitude: number;
  distance_meters: number;
  photo_uri: string;
  is_mocked_location: number;
  client_captured_at: string;
  timezone_offset_minutes: number;
  sync_status: OfflineQueueStatus;
  retry_count: number;
  last_error: string | null;
  created_at: string;
}

export interface EnqueueOfflineAttendanceInput {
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
}

// Fallback store used on Expo Web where native SQLite WASM headers may not be enabled.
const webMemoryQueue = new Map<string, OfflineAttendanceQueueItem>();

function mapRowToItem(row: SqliteQueueRow): OfflineAttendanceQueueItem {
  return {
    idempotencyKey: row.idempotency_key,
    tenantId: row.tenant_id,
    userId: row.user_id,
    branchId: row.branch_id,
    action: row.action,
    latitude: row.latitude,
    longitude: row.longitude,
    distanceMeters: row.distance_meters,
    photoUri: row.photo_uri,
    isMockedLocation: row.is_mocked_location === 1,
    clientCapturedAt: row.client_captured_at,
    timezoneOffsetMinutes: row.timezone_offset_minutes,
    syncStatus: row.sync_status,
    retryCount: row.retry_count,
    lastError: row.last_error,
    createdAt: row.created_at,
  };
}

export async function enqueueOfflineAttendance(
  input: EnqueueOfflineAttendanceInput,
): Promise<OfflineAttendanceQueueItem> {
  const createdAt = new Date().toISOString();
  const item: OfflineAttendanceQueueItem = {
    ...input,
    syncStatus: 'PENDING_SYNC',
    retryCount: 0,
    lastError: null,
    createdAt,
  };

  if (!isNativeSqliteSupported()) {
    webMemoryQueue.set(item.idempotencyKey, item);
    return item;
  }

  const db = await getSqliteDatabase();
  await db.runAsync(
    `INSERT OR IGNORE INTO offline_attendance_queue (
      idempotency_key, tenant_id, user_id, branch_id, action,
      latitude, longitude, distance_meters, photo_uri, is_mocked_location,
      client_captured_at, timezone_offset_minutes, sync_status, retry_count, last_error, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_SYNC', 0, NULL, ?)`,
    item.idempotencyKey,
    item.tenantId,
    item.userId,
    item.branchId,
    item.action,
    item.latitude,
    item.longitude,
    item.distanceMeters,
    item.photoUri,
    item.isMockedLocation ? 1 : 0,
    item.clientCapturedAt,
    item.timezoneOffsetMinutes,
    item.createdAt,
  );

  return item;
}

export async function listSyncableQueueItems(
  tenantId: string,
  userId: string,
): Promise<OfflineAttendanceQueueItem[]> {
  if (!isNativeSqliteSupported()) {
    return Array.from(webMemoryQueue.values())
      .filter(
        (item) =>
          item.tenantId === tenantId &&
          item.userId === userId &&
          item.syncStatus !== 'SYNCING',
      )
      .sort((a, b) => a.clientCapturedAt.localeCompare(b.clientCapturedAt));
  }

  const db = await getSqliteDatabase();
  const rows = await db.getAllAsync<SqliteQueueRow>(
    `SELECT * FROM offline_attendance_queue
     WHERE tenant_id = ? AND user_id = ? AND sync_status IN ('PENDING_SYNC', 'FAILED')
     ORDER BY client_captured_at ASC, created_at ASC`,
    tenantId,
    userId,
  );

  return rows.map(mapRowToItem);
}

export async function listUserOfflineQueueItems(
  tenantId: string,
  userId: string,
): Promise<OfflineAttendanceQueueItem[]> {
  if (!isNativeSqliteSupported()) {
    return Array.from(webMemoryQueue.values())
      .filter((item) => item.tenantId === tenantId && item.userId === userId)
      .sort((a, b) => b.clientCapturedAt.localeCompare(a.clientCapturedAt));
  }

  const db = await getSqliteDatabase();
  const rows = await db.getAllAsync<SqliteQueueRow>(
    `SELECT * FROM offline_attendance_queue
     WHERE tenant_id = ? AND user_id = ?
     ORDER BY client_captured_at DESC`,
    tenantId,
    userId,
  );

  return rows.map(mapRowToItem);
}

export async function countPendingOfflineItems(
  tenantId: string,
  userId: string,
): Promise<number> {
  if (!isNativeSqliteSupported()) {
    let count = 0;
    for (const item of webMemoryQueue.values()) {
      if (item.tenantId === tenantId && item.userId === userId) {
        count += 1;
      }
    }
    return count;
  }

  const db = await getSqliteDatabase();
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT COUNT(*) AS total FROM offline_attendance_queue WHERE tenant_id = ? AND user_id = ?`,
    tenantId,
    userId,
  );

  return row?.total ?? 0;
}

export async function markQueueItemSyncing(idempotencyKey: string): Promise<void> {
  if (!isNativeSqliteSupported()) {
    const existing = webMemoryQueue.get(idempotencyKey);
    if (existing) {
      webMemoryQueue.set(idempotencyKey, { ...existing, syncStatus: 'SYNCING' });
    }
    return;
  }

  const db = await getSqliteDatabase();
  await db.runAsync(
    `UPDATE offline_attendance_queue SET sync_status = 'SYNCING' WHERE idempotency_key = ?`,
    idempotencyKey,
  );
}

export async function markQueueItemFailed(
  idempotencyKey: string,
  errorMessage: string,
): Promise<void> {
  if (!isNativeSqliteSupported()) {
    const existing = webMemoryQueue.get(idempotencyKey);
    if (existing) {
      webMemoryQueue.set(idempotencyKey, {
        ...existing,
        syncStatus: 'FAILED',
        retryCount: existing.retryCount + 1,
        lastError: errorMessage,
      });
    }
    return;
  }

  const db = await getSqliteDatabase();
  await db.runAsync(
    `UPDATE offline_attendance_queue
     SET sync_status = 'FAILED', retry_count = retry_count + 1, last_error = ?
     WHERE idempotency_key = ?`,
    errorMessage,
    idempotencyKey,
  );
}

export async function removeSyncedQueueItem(idempotencyKey: string): Promise<void> {
  if (!isNativeSqliteSupported()) {
    webMemoryQueue.delete(idempotencyKey);
    return;
  }

  const db = await getSqliteDatabase();
  await db.runAsync(
    `DELETE FROM offline_attendance_queue WHERE idempotency_key = ?`,
    idempotencyKey,
  );
}
