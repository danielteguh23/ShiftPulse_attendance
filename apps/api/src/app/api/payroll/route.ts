import { NextResponse } from 'next/server';
import { handleApiError, ok } from '@/lib/api-response';
import { ApiError } from '@/lib/errors';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req, { roles: ['ADMIN', 'HR'] });
    const url = new URL(req.url);
    const monthParam = url.searchParams.get('month');

    if (monthParam && !MONTH_REGEX.test(monthParam)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Format month harus YYYY-MM.');
    }

    const now = new Date();
    const month =
      monthParam ??
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const [yStr, mStr] = month.split('-');
    const start = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, 1));
    const end = new Date(Date.UTC(Number(yStr), Number(mStr), 1));

    const [users, attendances, approvedOvertime] = await Promise.all([
      prisma.user.findMany({
        where: { tenantId: auth.tenantId },
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          baseSalary: true,
          attendanceAllowance: true,
          branch: { select: { id: true, name: true } },
        },
      }),
      prisma.attendance.findMany({
        where: {
          tenantId: auth.tenantId,
          date: { gte: start, lt: end },
        },
        select: {
          userId: true,
          status: true,
          clockInTime: true,
          clockOutTime: true,
          breakDurationMins: true,
        },
      }),
      prisma.leaveRequest.findMany({
        where: {
          tenantId: auth.tenantId,
          status: 'APPROVED',
          type: 'OVERTIME',
          startDate: { gte: start, lt: end },
        },
        select: { userId: true },
      }),
    ]);

    let totalBase = 0;
    let totalAllowance = 0;
    let totalOvertimePay = 0;
    let totalLateDeduction = 0;
    let totalNet = 0;

    const items = users.map((emp) => {
      const empLogs = attendances.filter((a) => a.userId === emp.id);
      const presentDays = empLogs.length;
      const lateCount = empLogs.filter((a) => a.status === 'LATE').length;

      let overtimeHours = 0;
      for (const a of empLogs) {
        if (a.clockInTime && a.clockOutTime) {
          const netHrs =
            Math.max(
              0,
              (a.clockOutTime.getTime() - a.clockInTime.getTime()) / 60_000 -
                a.breakDurationMins,
            ) / 60;
          if (netHrs > 8) overtimeHours += netHrs - 8;
        }
      }
      const otRequests = approvedOvertime.filter((o) => o.userId === emp.id).length;
      overtimeHours += otRequests * 2;
      const roundedOvertime = Number(overtimeHours.toFixed(1));

      const overtimePay = Math.round(roundedOvertime * 50_000);
      const lateDeduction = lateCount * 50_000;
      const netSalary = Math.max(
        0,
        emp.baseSalary + emp.attendanceAllowance + overtimePay - lateDeduction,
      );

      totalBase += emp.baseSalary;
      totalAllowance += emp.attendanceAllowance;
      totalOvertimePay += overtimePay;
      totalLateDeduction += lateDeduction;
      totalNet += netSalary;

      return {
        user: {
          id: emp.id,
          fullName: emp.fullName,
          email: emp.email,
          role: emp.role,
          branch: emp.branch,
        },
        presentDays,
        lateCount,
        overtimeHours: roundedOvertime,
        baseSalary: emp.baseSalary,
        attendanceAllowance: emp.attendanceAllowance,
        overtimePay,
        lateDeduction,
        netSalary,
      };
    });

    return ok({
      month,
      totals: {
        baseSalary: totalBase,
        attendanceAllowance: totalAllowance,
        overtimePay: totalOvertimePay,
        lateDeduction: totalLateDeduction,
        netSalary: totalNet,
      },
      items,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
