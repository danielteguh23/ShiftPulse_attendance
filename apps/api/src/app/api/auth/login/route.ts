import { NextResponse } from 'next/server';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { ApiError } from '@/lib/errors';
import { issueTokenPair } from '@/lib/jwt';
import { consumeDummyPasswordVerify, verifyPassword } from '@/lib/password';
import { prisma } from '@/lib/prisma';
import { USER_PROFILE_SELECT, serializeAuthUser } from '@/lib/serializers/user';
import { loginSchema } from '@/lib/validations/auth';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: Request) {
  try {
    const input = await parseJsonBody(req, loginSchema);

    const userRecord = await prisma.user.findUnique({
      where: { email: input.email },
      select: {
        ...USER_PROFILE_SELECT,
        passwordHash: true,
      },
    });

    if (!userRecord) {
      await consumeDummyPasswordVerify(input.password);
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email atau password tidak sesuai.');
    }

    const isPasswordValid = await verifyPassword(input.password, userRecord.passwordHash);
    if (!isPasswordValid) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email atau password tidak sesuai.');
    }

    // Reject tenant mismatch with identical 401 message to prevent cross-tenant account probing.
    if (input.tenantId && userRecord.tenantId !== input.tenantId) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email atau password tidak sesuai.');
    }

    const tokens = await issueTokenPair({
      userId: userRecord.id,
      tenantId: userRecord.tenantId,
      role: userRecord.role,
      email: userRecord.email,
    });

    const user = serializeAuthUser(userRecord);

    return ok({
      ...tokens,
      user,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
