import { NextResponse } from 'next/server';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { resolveAttendancePhotoUrl } from '@/lib/supabase-storage';
import { selfieUploadSchema } from '@/lib/validations/attendance';
import { requireAuth } from '@/middleware/auth';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth(req);
    const input = await parseJsonBody(req, selfieUploadSchema);

    const photoUrl = await resolveAttendancePhotoUrl({
      photoInput: input.photoDataUri,
      tenantId: auth.tenantId,
      userId: auth.userId,
      action: input.action,
    });

    return ok({ photoUrl }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
