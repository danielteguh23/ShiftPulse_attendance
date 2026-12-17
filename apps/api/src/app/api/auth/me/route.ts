import { NextResponse } from 'next/server';
import { handleApiError, ok } from '@/lib/api-response';
import { ApiError } from '@/lib/errors';
import { prisma } from '@/lib/prisma';
import { USER_PROFILE_SELECT, serializeAuthUser } from '@/lib/serializers/user';
import { requireAuth } from '@/middleware/auth';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req);

    const user = await prisma.user.findFirst({
      where: {
        id: auth.userId,
        tenantId: auth.tenantId,
      },
      select: USER_PROFILE_SELECT,
    });

    if (!user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Akun pengguna tidak ditemukan pada tenant ini.');
    }

    return ok({
      user: serializeAuthUser(user),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
