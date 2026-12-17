import { NextResponse } from 'next/server';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { prisma } from '@/lib/prisma';
import { createLeaveRequestSchema } from '@/lib/validations/request';
import { requireAuth } from '@/middleware/auth';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req);
    const isManagerOrAdmin =
      auth.role === 'ADMIN' ||
      auth.role === 'HR' ||
      auth.role === 'MANAGER' ||
      auth.role === 'SUPERVISOR';

    const requests = await prisma.leaveRequest.findMany({
      where: {
        tenantId: auth.tenantId,
        ...(isManagerOrAdmin ? {} : { userId: auth.userId }),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            branch: { select: { id: true, name: true } },
          },
        },
      },
    });

    return ok({ requests });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth(req);
    const input = await parseJsonBody(req, createLeaveRequestSchema);

    const requestRecord = await prisma.leaveRequest.create({
      data: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        type: input.type,
        startDate: new Date(`${input.startDate}T00:00:00.000Z`),
        endDate: new Date(`${input.endDate}T00:00:00.000Z`),
        reason: input.reason,
        ...(input.correctedClockIn
          ? { correctedClockIn: input.correctedClockIn }
          : {}),
        ...(input.correctedClockOut
          ? { correctedClockOut: input.correctedClockOut }
          : {}),
      },
    });

    return ok({ request: requestRecord }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
