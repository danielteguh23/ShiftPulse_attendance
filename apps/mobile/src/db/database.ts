import { Platform } from 'react-native';
import type { SQLiteDatabase } from 'expo-sqlite';

const DATABASE_NAME = 'shiftpulse.db';

let dbInitPromise: Promise<SQLiteDatabase> | null = null;

const MIGRATION_SQL = `
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS offline_attendance_queue (
  idempotency_key TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  branch_id TEXT,
  action TEXT NOT NULL CHECK (action IN ('CLOCK_IN', 'CLOCK_OUT')),
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  distance_meters REAL NOT NULL DEFAULT 0,
  photo_uri TEXT NOT NULL,
  is_mocked_location INTEGER NOT NULL DEFAULT 0,
  client_captured_at TEXT NOT NULL,
  timezone_offset_minutes INTEGER NOT NULL DEFAULT 420,
  sync_status TEXT NOT NULL DEFAULT 'PENDING_SYNC' CHECK (sync_status IN ('PENDING_SYNC', 'SYNCING', 'FAILED')),
  retry_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_offline_queue_tenant_user_fifo
  ON offline_attendance_queue (tenant_id, user_id, client_captured_at ASC);

CREATE TABLE IF NOT EXISTS cached_user_context (
  user_id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  profile_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

export function isNativeSqliteSupported(): boolean {
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

export async function getSqliteDatabase(): Promise<SQLiteDatabase> {
  if (!isNativeSqliteSupported()) {
    throw new Error('expo-sqlite hanya tersedia di iOS dan Android.');
  }

  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      // Loaded lazily: the native module does not exist on Expo Web and would crash at import time.
      const SQLite = require('expo-sqlite') as typeof import('expo-sqlite');
      const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
      await db.execAsync(MIGRATION_SQL);
      return db;
    })().catch((error) => {
      dbInitPromise = null;
      throw error;
    });
  }

  return dbInitPromise;
}
