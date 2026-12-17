import { NextResponse } from 'next/server';
import { handleApiError, ok } from '@/lib/api-response';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req);
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    const [user, attendances, approvedLeaves] = await Promise.all([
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
        },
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

    let overtimeHours = 0;
    for (const a of attendances) {
      if (a.clockInTime && a.clockOutTime) {
        const hrs =
          (a.clockOutTime.getTime() - a.clockInTime.getTime()) / 3_600_000;
        if (hrs > 8) {
          overtimeHours += hrs - 8;
        }
      }
    }

    let usedLeaveDays = 0;
    for (const l of approvedLeaves) {
      if (l.type === 'ANNUAL_LEAVE' || l.type === 'SICK') {
        const days =
          Math.max(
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
      presentDays,
      lateCount,
      overtimeHours: roundedOvertime,
      remainingLeaveDays: Math.max(0, 12 - usedLeaveDays),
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
