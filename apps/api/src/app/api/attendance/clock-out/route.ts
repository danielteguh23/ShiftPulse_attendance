import { NextResponse } from 'next/server';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { performClockOut } from '@/lib/services/attendance-service';
import { clockOutSchema } from '@/lib/validations/attendance';
import { requireAuth } from '@/middleware/auth';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth(req);
    const input = await parseJsonBody(req, clockOutSchema);
    const result = await performClockOut(auth, input);

    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
