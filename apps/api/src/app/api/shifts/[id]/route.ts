import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const updateShiftSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  startTime: z.string().regex(TIME_REGEX, 'Format jam harus HH:mm').optional(),
  endTime: z.string().regex(TIME_REGEX, 'Format jam harus HH:mm').optional(),
  gracePeriodMins: z.number().int().min(0).max(120).optional(),
});

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(req, { roles: ['ADMIN', 'HR'] });
    const { id } = await context.params;
    const input = await parseJsonBody(req, updateShiftSchema);

    const existing = await prisma.shift.findFirst({
      where: { id, tenantId: auth.tenantId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: { code: 'SHIFT_NOT_FOUND', message: 'Shift tidak ditemukan.' } },
        { status: 404 },
      );
    }

    const shift = await prisma.shift.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
        ...(input.endTime !== undefined ? { endTime: input.endTime } : {}),
        ...(input.gracePeriodMins !== undefined
          ? { gracePeriodMins: input.gracePeriodMins }
          : {}),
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

    return ok({ shift });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(req, { roles: ['ADMIN', 'HR'] });
    const { id } = await context.params;

    const existing = await prisma.shift.findFirst({
      where: { id, tenantId: auth.tenantId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: { code: 'SHIFT_NOT_FOUND', message: 'Shift tidak ditemukan.' } },
        { status: 404 },
      );
    }

    await prisma.shift.delete({ where: { id } });
    return ok({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
