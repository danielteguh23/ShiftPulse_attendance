import crypto from 'node:crypto';
import { ApiError } from '@/lib/errors';

const MAX_SELFIE_BYTES = 1_500_000; // 1.5 MB ceiling after client compression
const DATA_URI_REGEX = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i;

let bucketEnsuredForRun = false;

interface SupabaseStorageConfig {
  supabaseUrl: string;
  serviceRoleKey: string;
  bucket: string;
}

export function getSupabaseStorageConfig(): SupabaseStorageConfig | null {
  const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'attendance-selfies';

  if (!supabaseUrl || !serviceRoleKey) {
    return null;
  }

  return { supabaseUrl, serviceRoleKey, bucket };
}

async function ensureBucketExists(config: SupabaseStorageConfig): Promise<void> {
  if (bucketEnsuredForRun) {
    return;
  }

  const getRes = await fetch(
    `${config.supabaseUrl}/storage/v1/bucket/${encodeURIComponent(config.bucket)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${config.serviceRoleKey}`,
        apikey: config.serviceRoleKey,
      },
    },
  );

  if (getRes.ok) {
    bucketEnsuredForRun = true;
    return;
  }

  const createRes = await fetch(`${config.supabaseUrl}/storage/v1/bucket`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.serviceRoleKey}`,
      apikey: config.serviceRoleKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      id: config.bucket,
      name: config.bucket,
      public: true,
      file_size_limit: MAX_SELFIE_BYTES,
      allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp'],
    }),
  });

  if (createRes.ok || createRes.status === 409) {
    bucketEnsuredForRun = true;
  }
}

export interface UploadSelfieParams {
  photoInput: string;
  tenantId: string;
  userId: string;
  action: 'CLOCK_IN' | 'CLOCK_OUT';
}

export async function resolveAttendancePhotoUrl(
  params: UploadSelfieParams,
): Promise<string> {
  const trimmed = params.photoInput.trim();

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  const match = DATA_URI_REGEX.exec(trimmed);
  if (!match) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Bukti foto selfie harus berupa URL HTTPS atau data URI gambar base64 yang valid.',
    );
  }

  const rawMime = (match[1] ?? 'image/jpeg').toLowerCase();
  const contentType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const base64Payload = (match[2] ?? '').replace(/\s+/g, '');
  const buffer = Buffer.from(base64Payload, 'base64');

  if (buffer.byteLength === 0 || buffer.byteLength > MAX_SELFIE_BYTES) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Ukuran foto selfie melebihi batas maksimum 1.5 MB.',
    );
  }

  const config = getSupabaseStorageConfig();
  if (!config) {
    // Store data URI directly when Supabase Storage credentials are not yet configured.
    return trimmed;
  }

  await ensureBucketExists(config);

  const ext =
    contentType === 'image/png'
      ? 'png'
      : contentType === 'image/webp'
        ? 'webp'
        : 'jpg';
  const datePrefix = new Date().toISOString().slice(0, 10);
  const uniqueId = crypto.randomUUID();
  const objectPath = `${params.tenantId}/${params.userId}/${datePrefix}-${params.action.toLowerCase()}-${uniqueId}.${ext}`;

  const uploadRes = await fetch(
    `${config.supabaseUrl}/storage/v1/object/${config.bucket}/${objectPath}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.serviceRoleKey}`,
        apikey: config.serviceRoleKey,
        'Content-Type': contentType,
        'x-upsert': 'false',
      },
      body: buffer,
    },
  );

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => 'Unknown storage error');
    console.error('Supabase Storage upload error:', uploadRes.status, errText);
    throw new ApiError(
      502,
      'INTERNAL_SERVER_ERROR',
      'Gagal mengunggah foto selfie ke Supabase Storage.',
    );
  }

  return `${config.supabaseUrl}/storage/v1/object/public/${config.bucket}/${objectPath}`;
}

export function resetSupabaseBucketCacheForTests(): void {
  bucketEnsuredForRun = false;
}
