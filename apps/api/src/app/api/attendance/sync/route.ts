import { NextResponse } from 'next/server';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { ApiError } from '@/lib/errors';
import { performClockIn, performClockOut } from '@/lib/services/attendance-service';
import { offlineSyncBatchSchema } from '@/lib/validations/attendance';
import { requireAuth } from '@/middleware/auth';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

interface SyncItemOutcome {
  idempotencyKey: string;
  action: 'CLOCK_IN' | 'CLOCK_OUT';
  status: 'SYNCED' | 'DEDUPLICATED' | 'FAILED';
  errorCode?: string;
  message?: string;
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth(req);
    const input = await parseJsonBody(req, offlineSyncBatchSchema);

    const results: SyncItemOutcome[] = [];

    // Process FIFO in sequence so a CLOCK_IN precedes its paired CLOCK_OUT on the same day.
    for (const item of input.items) {
      try {
        if (item.action === 'CLOCK_IN') {
          const res = await performClockIn(auth, {
            idempotencyKey: item.idempotencyKey,
            branchId: item.branchId,
            latitude: item.latitude,
            longitude: item.longitude,
            photoUrl: item.photoUrl,
            isMockedLocation: item.isMockedLocation ?? false,
            clientCapturedAt: item.clientCapturedAt,
            isSyncedFromOffline: true,
            timezoneOffsetMinutes: item.timezoneOffsetMinutes ?? 420,
          });
          results.push({
            idempotencyKey: item.idempotencyKey,
            action: item.action,
            status: res.deduplicated ? 'DEDUPLICATED' : 'SYNCED',
          });
        } else {
          await performClockOut(auth, {
            latitude: item.latitude,
            longitude: item.longitude,
            photoUrl: item.photoUrl,
            isMockedLocation: item.isMockedLocation ?? false,
            clientCapturedAt: item.clientCapturedAt,
            timezoneOffsetMinutes: item.timezoneOffsetMinutes ?? 420,
          });
          results.push({
            idempotencyKey: item.idempotencyKey,
            action: item.action,
            status: 'SYNCED',
          });
        }
      } catch (error) {
        if (error instanceof ApiError) {
          results.push({
            idempotencyKey: item.idempotencyKey,
            action: item.action,
            status: 'FAILED',
            errorCode: error.code,
            message: error.message,
          });
        } else {
          results.push({
            idempotencyKey: item.idempotencyKey,
            action: item.action,
            status: 'FAILED',
            errorCode: 'INTERNAL_SERVER_ERROR',
            message: 'Gagal menyinkronkan item antrean.',
          });
        }
      }
    }

    return ok({ results });
  } catch (error) {
    return handleApiError(error);
  }
}
