import { NextResponse } from 'next/server';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { ApiError } from '@/lib/errors';
import { issueTokenPair, verifyRefreshToken } from '@/lib/jwt';
import { prisma } from '@/lib/prisma';
import { USER_PROFILE_SELECT, serializeAuthUser } from '@/lib/serializers/user';
import { refreshTokenSchema } from '@/lib/validations/auth';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: Request) {
  try {
    const input = await parseJsonBody(req, refreshTokenSchema);
    const claims = await verifyRefreshToken(input.refreshToken);

    const user = await prisma.user.findFirst({
      where: {
        id: claims.sub,
        tenantId: claims.tenantId,
      },
      select: USER_PROFILE_SELECT,
    });

    if (!user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Sesi pengguna sudah tidak berlaku.');
    }

    const tokens = await issueTokenPair({
      userId: user.id,
      tenantId: user.tenantId,
      role: user.role,
      email: user.email,
    });

    return ok({
      ...tokens,
      user: serializeAuthUser(user),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
