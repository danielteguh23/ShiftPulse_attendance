import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { recordAuditLog } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

const manualAttendanceSchema = z
  .object({
    userId: z.string().uuid(),
    date: z.string().regex(DATE_REGEX, 'Format tanggal harus YYYY-MM-DD.'),
    clockInTime: z.string().regex(HHMM_REGEX, 'Format jam masuk harus HH:mm.'),
    clockOutTime: z
      .string()
      .regex(HHMM_REGEX, 'Format jam pulang harus HH:mm.')
      .optional(),
    status: z.enum(['ON_TIME', 'LATE', 'REMOTE']).default('ON_TIME'),
    lateMinutes: z.number().int().min(0).max(600).default(0),
  })
  .strict();

function combineWibDateTime(dateStr: string, hhmm: string): Date {
  const [y = 0, m = 1, d = 1] = dateStr.split('-').map(Number);
  const [h = 0, min = 0] = hhmm.split(':').map(Number);
  const utcMs = Date.UTC(y, m - 1, d, h, min, 0, 0) - WIB_OFFSET_MS;
  return new Date(utcMs);
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth(req, {
      roles: ['ADMIN', 'HR', 'MANAGER', 'SUPERVISOR'],
    });
    const input = await parseJsonBody(req, manualAttendanceSchema);

    const employee = await prisma.user.findFirst({
      where: { id: input.userId, tenantId: auth.tenantId },
      select: { id: true, fullName: true, branchId: true },
    });
    if (!employee) {
      throw new ApiError(404, 'NOT_FOUND', 'Karyawan tidak ditemukan.');
    }

    let branchId = employee.branchId;
    if (!branchId) {
      const fallbackBranch = await prisma.branch.findFirst({
        where: { tenantId: auth.tenantId },
        select: { id: true },
      });
      branchId = fallbackBranch?.id ?? null;
    }
    if (!branchId) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'Organisasi belum memiliki cabang terdaftar.',
      );
    }

    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { latitude: true, longitude: true },
    });

    const dateUtc = new Date(`${input.date}T00:00:00.000Z`);
    const clockInDate = combineWibDateTime(input.date, input.clockInTime);
    const clockOutDate = input.clockOutTime
      ? combineWibDateTime(input.date, input.clockOutTime)
      : null;

    if (clockOutDate && clockOutDate <= clockInDate) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'Jam pulang harus lebih besar dari jam masuk.',
      );
    }

    const attendance = await prisma.attendance.upsert({
      where: {
        userId_date: {
          userId: employee.id,
          date: dateUtc,
        },
      },
      update: {
        clockInTime: clockInDate,
        ...(clockOutDate ? { clockOutTime: clockOutDate } : {}),
        status: input.status,
        lateMinutes: input.status === 'LATE' ? input.lateMinutes : 0,
      },
      create: {
        idempotencyKey: `manual-${employee.id}-${input.date}-${Date.now()}`,
        tenantId: auth.tenantId,
        userId: employee.id,
        branchId,
        date: dateUtc,
        clockInTime: clockInDate,
        clockInLat: branch?.latitude ?? 0,
        clockInLng: branch?.longitude ?? 0,
        clockInDistanceM: 0,
        clockInPhotoUrl: '',
        ...(clockOutDate ? { clockOutTime: clockOutDate } : {}),
        status: input.status,
        lateMinutes: input.status === 'LATE' ? input.lateMinutes : 0,
      },
    });

    await recordAuditLog({
      tenantId: auth.tenantId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'MANUAL_ATTENDANCE',
      targetLabel: `${employee.fullName} (${input.date})`,
      details: `In ${input.clockInTime}${input.clockOutTime ? `, Out ${input.clockOutTime}` : ''}, Status ${input.status}`,
    });

    return ok({ attendance }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
