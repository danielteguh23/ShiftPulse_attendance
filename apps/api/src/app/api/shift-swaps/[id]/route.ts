import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { recordAuditLog } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { prisma } from '@/lib/prisma';
import { assertTenantIsolation, requireAuth } from '@/middleware/auth';

const reviewSwapSchema = z
  .object({
    status: z.enum(['APPROVED', 'REJECTED']),
  })
  .strict();

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(req, {
      roles: ['ADMIN', 'HR', 'MANAGER', 'SUPERVISOR'],
    });
    const { id } = await context.params;
    const input = await parseJsonBody(req, reviewSwapSchema);

    const existing = await prisma.shiftSwapRequest.findUnique({
      where: { id },
      include: {
        requester: { select: { fullName: true } },
        targetUser: { select: { fullName: true } },
      },
    });

    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'Pengajuan tukar shift tidak ditemukan.');
    }

    assertTenantIsolation(existing.tenantId, auth.tenantId);

    if (existing.status !== 'PENDING') {
      throw new ApiError(409, 'CONFLICT', 'Pengajuan tukar shift sudah ditinjau.');
    }

    const updated = await prisma.shiftSwapRequest.update({
      where: { id: existing.id },
      data: {
        status: input.status,
        reviewedBy: auth.userId,
      },
      include: {
        requester: { select: { id: true, fullName: true } },
        targetUser: { select: { id: true, fullName: true } },
      },
    });

    await recordAuditLog({
      tenantId: auth.tenantId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: input.status === 'APPROVED' ? 'APPROVE_SHIFT_SWAP' : 'REJECT_SHIFT_SWAP',
      targetLabel: `${existing.requester.fullName} <-> ${existing.targetUser.fullName}`,
      details: `Date: ${existing.date.toISOString().slice(0, 10)}`,
    });

    return ok({ swap: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
