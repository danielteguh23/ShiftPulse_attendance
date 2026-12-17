import { NextResponse } from 'next/server';
import { handleApiError, ok } from '@/lib/api-response';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req);
    const url = new URL(req.url);
    const monthParam = url.searchParams.get('month');

    const now = new Date();
    const targetMonth =
      monthParam && MONTH_REGEX.test(monthParam)
        ? monthParam
        : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const [yStr, mStr] = targetMonth.split('-');
    const year = Number(yStr);
    const monthIdx = Number(mStr) - 1;

    const monthStart = new Date(Date.UTC(year, monthIdx, 1));
    const monthEnd = new Date(Date.UTC(year, monthIdx + 1, 1));

    const [user, attendances, recentLogs, approvedLeaves] = await Promise.all([
      prisma.user.findFirst({
        where: { id: auth.userId, tenantId: auth.tenantId },
        select: { baseSalary: true, attendanceAllowance: true },
      }),
      prisma.attendance.findMany({
        where: {
          tenantId: auth.tenantId,
          userId: auth.userId,
          date: { gte: monthStart, lt: monthEnd },
        },
        select: {
          status: true,
          clockInTime: true,
          clockOutTime: true,
          breakDurationMins: true,
        },
      }),
      prisma.attendance.findMany({
        where: {
          tenantId: auth.tenantId,
          userId: auth.userId,
        },
        orderBy: { date: 'desc' },
        take: 30,
        select: { status: true },
      }),
      prisma.leaveRequest.findMany({
        where: {
          tenantId: auth.tenantId,
          userId: auth.userId,
          status: 'APPROVED',
          startDate: { gte: monthStart, lt: monthEnd },
        },
        select: {
          type: true,
          startDate: true,
          endDate: true,
        },
      }),
    ]);

    const presentDays = attendances.length;
    const lateCount = attendances.filter((a) => a.status === 'LATE').length;

    let punctualityStreak = 0;
    for (const log of recentLogs) {
      if (log.status === 'ON_TIME' || log.status === 'REMOTE') {
        punctualityStreak += 1;
      } else {
        break;
      }
    }

    let overtimeHours = 0;
    for (const a of attendances) {
      if (a.clockInTime && a.clockOutTime) {
        const netMins = Math.max(
          0,
          (a.clockOutTime.getTime() - a.clockInTime.getTime()) / 60_000 -
            a.breakDurationMins,
        );
        const hrs = netMins / 60;
        if (hrs > 8) {
          overtimeHours += hrs - 8;
        }
      }
    }

    let usedLeaveDays = 0;
    for (const l of approvedLeaves) {
      if (l.type === 'ANNUAL_LEAVE' || l.type === 'SICK') {
        const days = Math.max(
          1,
          Math.round(
            (l.endDate.getTime() - l.startDate.getTime()) / 86_400_000,
          ) + 1,
        );
        usedLeaveDays += days;
      } else if (l.type === 'OVERTIME') {
        overtimeHours += 2;
      }
    }

    const roundedOvertime = Number(overtimeHours.toFixed(1));
    const baseSalary = user?.baseSalary ?? 6_500_000;
    const attendanceAllowance = user?.attendanceAllowance ?? 500_000;
    const lateDeduction = lateCount * 50_000;
    const overtimePay = Math.round(roundedOvertime * 50_000);
    const netSalary = Math.max(
      0,
      baseSalary + attendanceAllowance + overtimePay - lateDeduction,
    );

    return ok({
      month: targetMonth,
      presentDays,
      lateCount,
      overtimeHours: roundedOvertime,
      remainingLeaveDays: Math.max(0, 12 - usedLeaveDays),
      punctualityStreak,
      payslip: {
        baseSalary,
        attendanceAllowance,
        overtimePay,
        lateDeduction,
        netSalary,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
