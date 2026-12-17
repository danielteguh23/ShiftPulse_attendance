import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { ApiError } from '@/lib/errors';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';

const breakActionSchema = z
  .object({
    action: z.enum(['START', 'END']),
  })
  .strict();

function getWibTodayDate(): Date {
  const wibNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
  wibNow.setUTCHours(0, 0, 0, 0);
  return wibNow;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth(req);
    const input = await parseJsonBody(req, breakActionSchema);
    const today = getWibTodayDate();

    const attendance = await prisma.attendance.findUnique({
      where: {
        userId_date: {
          userId: auth.userId,
          date: today,
        },
      },
    });

    if (!attendance || attendance.tenantId !== auth.tenantId) {
      throw new ApiError(
        404,
        'NOT_FOUND',
        'Anda belum melakukan Clock-In hari ini.',
      );
    }

    if (attendance.clockOutTime) {
      throw new ApiError(
        409,
        'CONFLICT',
        'Presensi hari ini sudah selesai (Clock-Out).',
      );
    }

    const now = new Date();

    if (input.action === 'START') {
      if (attendance.breakStartTime && !attendance.breakEndTime) {
        throw new ApiError(
          409,
          'CONFLICT',
          'Anda sedang dalam status istirahat.',
        );
      }

      const updated = await prisma.attendance.update({
        where: { id: attendance.id },
        data: {
          breakStartTime: now,
          breakEndTime: null,
        },
        include: {
          branch: { select: { id: true, name: true } },
        },
      });

      return ok({ attendance: updated });
    }

    // END break
    if (!attendance.breakStartTime || attendance.breakEndTime) {
      throw new ApiError(
        409,
        'CONFLICT',
        'Tidak ada sesi istirahat aktif untuk diakhiri.',
      );
    }

    const elapsedMins = Math.max(
      1,
      Math.round((now.getTime() - attendance.breakStartTime.getTime()) / 60_000),
    );

    const updated = await prisma.attendance.update({
      where: { id: attendance.id },
      data: {
        breakEndTime: now,
        breakDurationMins: attendance.breakDurationMins + elapsedMins,
      },
      include: {
        branch: { select: { id: true, name: true } },
      },
    });

    return ok({ attendance: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
