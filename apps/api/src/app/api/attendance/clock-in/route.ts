import { NextResponse } from 'next/server';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { performClockIn } from '@/lib/services/attendance-service';
import { clockInSchema } from '@/lib/validations/attendance';
import { requireAuth } from '@/middleware/auth';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth(req);
    const input = await parseJsonBody(req, clockInSchema);
    const result = await performClockIn(auth, input);

    return ok(result, result.deduplicated ? 200 : 201);
  } catch (error) {
    return handleApiError(error);
  }
}
