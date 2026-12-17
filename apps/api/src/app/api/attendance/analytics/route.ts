import { NextResponse } from 'next/server';
import { handleApiError, ok } from '@/lib/api-response';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req, {
      roles: ['ADMIN', 'HR', 'MANAGER', 'SUPERVISOR'],
    });
    const url = new URL(req.url);
    const rawDays = Number(url.searchParams.get('days') ?? '14');
    const days = Number.isFinite(rawDays)
      ? Math.min(Math.max(Math.round(rawDays), 7), 30)
      : 14;

    const wibNow = new Date(Date.now() + WIB_OFFSET_MS);
    wibNow.setUTCHours(0, 0, 0, 0);

    const trendStart = new Date(wibNow);
    trendStart.setUTCDate(trendStart.getUTCDate() - (days - 1));
    const trendEnd = new Date(wibNow);
    trendEnd.setUTCDate(trendEnd.getUTCDate() + 1);

    const monthStart = new Date(
      Date.UTC(wibNow.getUTCFullYear(), wibNow.getUTCMonth(), 1),
    );
    const monthEnd = new Date(
      Date.UTC(wibNow.getUTCFullYear(), wibNow.getUTCMonth() + 1, 1),
    );

    const [users, trendLogs, monthLogs] = await Promise.all([
      prisma.user.findMany({
        where: { tenantId: auth.tenantId },
        select: {
          id: true,
          fullName: true,
          role: true,
          branch: { select: { name: true } },
        },
      }),
      prisma.attendance.findMany({
        where: {
          tenantId: auth.tenantId,
          date: { gte: trendStart, lt: trendEnd },
        },
        select: { date: true, status: true },
      }),
      prisma.attendance.findMany({
        where: {
          tenantId: auth.tenantId,
          date: { gte: monthStart, lt: monthEnd },
        },
        select: { userId: true, status: true, lateMinutes: true },
      }),
    ]);

    const dailyTrend: Array<{
      date: string;
      label: string;
      onTime: number;
      late: number;
      total: number;
    }> = [];

    for (let i = 0; i < days; i += 1) {
      const d = new Date(trendStart);
      d.setUTCDate(trendStart.getUTCDate() + i);
      const key = d.toISOString().slice(0, 10);
      const dayLogs = trendLogs.filter(
        (l) => l.date.toISOString().slice(0, 10) === key,
      );
      const late = dayLogs.filter((l) => l.status === 'LATE').length;
      const onTime = dayLogs.length - late;
      dailyTrend.push({
        date: key,
        label: key.slice(5),
        onTime,
        late,
        total: dayLogs.length,
      });
    }

    const employeeMetrics = users.map((u) => {
      const logs = monthLogs.filter((l) => l.userId === u.id);
      const lateCount = logs.filter((l) => l.status === 'LATE').length;
      const onTimeCount = logs.length - lateCount;
      const totalLateMinutes = logs.reduce((acc, l) => acc + l.lateMinutes, 0);
      const onTimeRate =
        logs.length > 0 ? Math.round((onTimeCount / logs.length) * 100) : 0;

      return {
        userId: u.id,
        fullName: u.fullName,
        role: u.role,
        branchName: u.branch?.name ?? '-',
        presentDays: logs.length,
        onTimeCount,
        lateCount,
        totalLateMinutes,
        onTimeRate,
      };
    });

    const topPunctual = employeeMetrics
      .filter((e) => e.presentDays > 0)
      .sort((a, b) => b.onTimeRate - a.onTimeRate || b.onTimeCount - a.onTimeCount)
      .slice(0, 5);

    const lateAlerts = employeeMetrics
      .filter((e) => e.lateCount >= 1)
      .sort((a, b) => b.lateCount - a.lateCount || b.totalLateMinutes - a.totalLateMinutes);

    return ok({
      days,
      totalEmployees: users.length,
      dailyTrend,
      topPunctual,
      lateAlerts,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
