import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  resetSupabaseBucketCacheForTests,
  resolveAttendancePhotoUrl,
} from '@/lib/supabase-storage';

const SAMPLE_JPEG_DATA_URI =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

const TENANT_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '44444444-4444-4444-8444-444444444444';

afterEach(() => {
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_STORAGE_BUCKET;
  resetSupabaseBucketCacheForTests();
  vi.restoreAllMocks();
});

describe('resolveAttendancePhotoUrl', () => {
  it('returns existing HTTPS URL unchanged', async () => {
    const url = 'https://xyz.supabase.co/storage/v1/object/public/attendance-selfies/sample.jpg';
    const resolved = await resolveAttendancePhotoUrl({
      photoInput: url,
      tenantId: TENANT_ID,
      userId: USER_ID,
      action: 'CLOCK_IN',
    });

    expect(resolved).toBe(url);
  });

  it('rejects malformed non-URL and non-data-URI strings', async () => {
    await expect(
      resolveAttendancePhotoUrl({
        photoInput: 'bukan-url-atau-base64',
        tenantId: TENANT_ID,
        userId: USER_ID,
        action: 'CLOCK_IN',
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  });

  it('keeps base64 data URI as fallback when SUPABASE_URL is not set', async () => {
    const resolved = await resolveAttendancePhotoUrl({
      photoInput: SAMPLE_JPEG_DATA_URI,
      tenantId: TENANT_ID,
      userId: USER_ID,
      action: 'CLOCK_IN',
    });

    expect(resolved).toBe(SAMPLE_JPEG_DATA_URI);
  });

  it('uploads decoded binary to tenant-isolated Supabase Storage path when configured', async () => {
    process.env.SUPABASE_URL = 'https://demo-ref.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test-token';
    process.env.SUPABASE_STORAGE_BUCKET = 'attendance-selfies';

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('{}', { status: 200 }))
      .mockResolvedValueOnce(new Response('{"Key":"ok"}', { status: 200 }));

    const resolved = await resolveAttendancePhotoUrl({
      photoInput: SAMPLE_JPEG_DATA_URI,
      tenantId: TENANT_ID,
      userId: USER_ID,
      action: 'CLOCK_IN',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(resolved).toMatch(
      new RegExp(
        `^https://demo-ref\\.supabase\\.co/storage/v1/object/public/attendance-selfies/${TENANT_ID}/${USER_ID}/\\d{4}-\\d{2}-\\d{2}-clock_in-[0-9a-f-]+\\.jpg$`,
      ),
    );
  });
});
