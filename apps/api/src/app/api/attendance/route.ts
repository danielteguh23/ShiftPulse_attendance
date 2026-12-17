import { NextResponse } from 'next/server';
import { handleApiError, ok } from '@/lib/api-response';
import { prisma } from '@/lib/prisma';
import { attendanceHistoryQuerySchema } from '@/lib/validations/attendance';
import { requireAuth } from '@/middleware/auth';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

function getMonthDateRange(month?: string): { start: Date; end: Date } {
  const now = new Date();
  const [yearStr, monthStr] = month ? month.split('-') : [];
  const year = yearStr ? Number(yearStr) : now.getUTCFullYear();
  const monthIndex = monthStr ? Number(monthStr) - 1 : now.getUTCMonth();

  const start = new Date(Date.UTC(year, monthIndex, 1));
  const end = new Date(Date.UTC(year, monthIndex + 1, 1));
  return { start, end };
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req);
    const { searchParams } = new URL(req.url);
    const parsed = attendanceHistoryQuerySchema.parse({
      month: searchParams.get('month') ?? undefined,
    });

    const { start, end } = getMonthDateRange(parsed.month);

    const logs = await prisma.attendance.findMany({
      where: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        date: {
          gte: start,
          lt: end,
        },
      },
      orderBy: { date: 'desc' },
      include: {
        branch: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return ok({ logs });
  } catch (error) {
    return handleApiError(error);
  }
}
