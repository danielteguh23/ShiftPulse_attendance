import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { ApiError } from '@/lib/errors';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';

const createSwapSchema = z
  .object({
    targetUserId: z.string().uuid(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD.'),
    reason: z.string().trim().min(5, 'Alasan tukar shift minimal 5 karakter.').max(300),
  })
  .strict();

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req);
    const isManagerial =
      auth.role === 'ADMIN' ||
      auth.role === 'HR' ||
      auth.role === 'MANAGER' ||
      auth.role === 'SUPERVISOR';

    const swaps = await prisma.shiftSwapRequest.findMany({
      where: {
        tenantId: auth.tenantId,
        ...(isManagerial
          ? {}
          : {
              OR: [{ requesterId: auth.userId }, { targetUserId: auth.userId }],
            }),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        requester: { select: { id: true, fullName: true } },
        targetUser: { select: { id: true, fullName: true } },
      },
    });

    return ok({ swaps });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth(req);
    const input = await parseJsonBody(req, createSwapSchema);

    if (input.targetUserId === auth.userId) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'Tidak dapat mengajukan tukar shift dengan diri sendiri.',
      );
    }

    const target = await prisma.user.findFirst({
      where: { id: input.targetUserId, tenantId: auth.tenantId },
      select: { id: true },
    });
    if (!target) {
      throw new ApiError(404, 'NOT_FOUND', 'Rekan kerja tujuan tidak ditemukan.');
    }

    const swap = await prisma.shiftSwapRequest.create({
      data: {
        tenantId: auth.tenantId,
        requesterId: auth.userId,
        targetUserId: input.targetUserId,
        date: new Date(`${input.date}T00:00:00.000Z`),
        reason: input.reason,
      },
      include: {
        requester: { select: { id: true, fullName: true } },
        targetUser: { select: { id: true, fullName: true } },
      },
    });

    return ok({ swap }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
