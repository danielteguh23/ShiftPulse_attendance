import { NextResponse } from 'next/server';
import { handleApiError, ok } from '@/lib/api-response';
import { ApiError } from '@/lib/errors';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

function resolveMonthRange(monthParam: string | null): {
  month: string;
  start: Date;
  end: Date;
} {
  const now = new Date();
  const month =
    monthParam && MONTH_REGEX.test(monthParam)
      ? monthParam
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  if (monthParam && !MONTH_REGEX.test(monthParam)) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Format parameter month harus YYYY-MM.',
    );
  }

  const [yStr, mStr] = month.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const start = new Date(Date.UTC(year, monthIdx, 1));
  const end = new Date(Date.UTC(year, monthIdx + 1, 1));
  return { month, start, end };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req, {
      roles: ['ADMIN', 'HR', 'MANAGER', 'SUPERVISOR'],
    });
    const url = new URL(req.url);
    const { month, start, end } = resolveMonthRange(url.searchParams.get('month'));

    const [users, attendances, approvedLeaves] = await Promise.all([
      prisma.user.findMany({
        where: { tenantId: auth.tenantId },
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          isRemoteWorker: true,
          branch: { select: { id: true, name: true } },
          shift: { select: { id: true, name: true, startTime: true, endTime: true } },
        },
      }),
      prisma.attendance.findMany({
        where: {
          tenantId: auth.tenantId,
          date: { gte: start, lt: end },
        },
        select: {
          userId: true,
          clockInTime: true,
          clockOutTime: true,
          breakDurationMins: true,
          status: true,
          lateMinutes: true,
        },
      }),
      prisma.leaveRequest.findMany({
        where: {
          tenantId: auth.tenantId,
          status: 'APPROVED',
          type: { in: ['SICK', 'ANNUAL_LEAVE'] },
          startDate: { lt: end },
          endDate: { gte: start },
        },
        select: {
          userId: true,
          startDate: true,
          endDate: true,
        },
      }),
    ]);

    const summary = users.map((user) => {
      const logs = attendances.filter((a) => a.userId === user.id);
      const leaves = approvedLeaves.filter((l) => l.userId === user.id);

      let onTimeDays = 0;
      let lateDays = 0;
      let totalLateMinutes = 0;
      let totalWorkMinutes = 0;
      let totalBreakMinutes = 0;

      for (const log of logs) {
        if (log.status === 'LATE') {
          lateDays += 1;
          totalLateMinutes += log.lateMinutes;
        } else {
          onTimeDays += 1;
        }
        totalBreakMinutes += log.breakDurationMins;
        if (log.clockOutTime) {
          const grossMins = Math.max(
            0,
            Math.round(
              (log.clockOutTime.getTime() - log.clockInTime.getTime()) / 60_000,
            ),
          );
          totalWorkMinutes += Math.max(0, grossMins - log.breakDurationMins);
        }
      }

      let approvedLeaveDays = 0;
      for (const lv of leaves) {
        const clampedStart = lv.startDate < start ? start : lv.startDate;
        const clampedEnd =
          lv.endDate >= end ? new Date(end.getTime() - 86_400_000) : lv.endDate;
        const days =
          Math.floor(
            (clampedEnd.getTime() - clampedStart.getTime()) / 86_400_000,
          ) + 1;
        approvedLeaveDays += Math.max(0, days);
      }

      return {
        user,
        presentDays: logs.length,
        onTimeDays,
        lateDays,
        totalLateMinutes,
        approvedLeaveDays,
        totalWorkMinutes,
        totalBreakMinutes,
      };
    });

    return ok({ month, summary });
  } catch (error) {
    return handleApiError(error);
  }
}
