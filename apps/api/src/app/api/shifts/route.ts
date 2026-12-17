import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const createShiftSchema = z.object({
  name: z.string().trim().min(2).max(80),
  startTime: z.string().regex(TIME_REGEX, 'Format jam harus HH:mm'),
  endTime: z.string().regex(TIME_REGEX, 'Format jam harus HH:mm'),
  gracePeriodMins: z.number().int().min(0).max(120).default(15),
});

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req);
    const shifts = await prisma.shift.findMany({
      where: { tenantId: auth.tenantId },
      orderBy: { startTime: 'asc' },
      select: {
        id: true,
        tenantId: true,
        name: true,
        startTime: true,
        endTime: true,
        gracePeriodMins: true,
      },
    });
    return ok({ shifts });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth(req, { roles: ['ADMIN', 'HR'] });
    const input = await parseJsonBody(req, createShiftSchema);

    const shift = await prisma.shift.create({
      data: {
        tenantId: auth.tenantId,
        name: input.name,
        startTime: input.startTime,
        endTime: input.endTime,
        gracePeriodMins: input.gracePeriodMins,
      },
      select: {
        id: true,
        tenantId: true,
        name: true,
        startTime: true,
        endTime: true,
        gracePeriodMins: true,
      },
    });

    return ok({ shift }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
