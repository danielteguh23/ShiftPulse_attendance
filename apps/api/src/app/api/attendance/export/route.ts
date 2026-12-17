import { NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-response';
import { prisma } from '@/lib/prisma';
import { attendanceHistoryQuerySchema } from '@/lib/validations/attendance';
import { requireAuth } from '@/middleware/auth';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req, { roles: ['ADMIN', 'MANAGER'] });
    const { searchParams } = new URL(req.url);
    const parsed = attendanceHistoryQuerySchema.parse({
      month: searchParams.get('month') ?? undefined,
    });

    const now = new Date();
    const [yearStr, monthStr] = parsed.month ? parsed.month.split('-') : [];
    const year = yearStr ? Number(yearStr) : now.getUTCFullYear();
    const monthIndex = monthStr ? Number(monthStr) - 1 : now.getUTCMonth();

    const start = new Date(Date.UTC(year, monthIndex, 1));
    const end = new Date(Date.UTC(year, monthIndex + 1, 1));
    const monthLabel = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

    const rows = await prisma.attendance.findMany({
      where: {
        tenantId: auth.tenantId,
        date: { gte: start, lt: end },
      },
      orderBy: [{ date: 'asc' }, { clockInTime: 'asc' }],
      include: {
        user: { select: { fullName: true, email: true } },
        branch: { select: { name: true } },
      },
    });

    const header = [
      'Date',
      'Employee Name',
      'Email',
      'Branch',
      'Status',
      'Late Minutes',
      'Clock In',
      'Clock Out',
      'Distance (m)',
      'Synced From Offline',
    ].join(',');

    const lines = rows.map((row) =>
      [
        row.date.toISOString().slice(0, 10),
        row.user.fullName,
        row.user.email,
        row.branch.name,
        row.status,
        row.lateMinutes,
        row.clockInTime.toISOString(),
        row.clockOutTime ? row.clockOutTime.toISOString() : '',
        row.clockInDistanceM,
        row.isSyncedFromOffline,
      ]
        .map(escapeCsvCell)
        .join(','),
    );

    const csvContent = [header, ...lines].join('\n');

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="shiftpulse-attendance-${monthLabel}.csv"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
