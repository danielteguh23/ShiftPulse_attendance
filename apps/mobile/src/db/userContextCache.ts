import { getSqliteDatabase, isNativeSqliteSupported } from '@/db/database';
import type { AuthUserProfile } from '@/types/auth';

let webCachedProfile: AuthUserProfile | null = null;

export async function saveCachedUserProfile(profile: AuthUserProfile): Promise<void> {
  if (!isNativeSqliteSupported()) {
    webCachedProfile = profile;
    return;
  }

  const db = await getSqliteDatabase();
  const nowIso = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO cached_user_context (user_id, tenant_id, profile_json, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       tenant_id = excluded.tenant_id,
       profile_json = excluded.profile_json,
       updated_at = excluded.updated_at`,
    profile.id,
    profile.tenantId,
    JSON.stringify(profile),
    nowIso,
  );
}

export async function loadCachedUserProfile(userId?: string): Promise<AuthUserProfile | null> {
  if (!isNativeSqliteSupported()) {
    if (!webCachedProfile) {
      return null;
    }
    return !userId || webCachedProfile.id === userId ? webCachedProfile : null;
  }

  const db = await getSqliteDatabase();
  const row = userId
    ? await db.getFirstAsync<{ profile_json: string }>(
        `SELECT profile_json FROM cached_user_context WHERE user_id = ?`,
        userId,
      )
    : await db.getFirstAsync<{ profile_json: string }>(
        `SELECT profile_json FROM cached_user_context ORDER BY updated_at DESC LIMIT 1`,
      );

  if (!row?.profile_json) {
    return null;
  }

  try {
    return JSON.parse(row.profile_json) as AuthUserProfile;
  } catch {
    return null;
  }
}

export async function clearCachedUserProfiles(): Promise<void> {
  if (!isNativeSqliteSupported()) {
    webCachedProfile = null;
    return;
  }

  const db = await getSqliteDatabase();
  await db.runAsync(`DELETE FROM cached_user_context`);
}
