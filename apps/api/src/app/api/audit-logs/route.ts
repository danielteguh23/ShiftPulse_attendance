import { NextResponse } from 'next/server';
import { handleApiError, ok } from '@/lib/api-response';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req, {
      roles: ['ADMIN', 'HR', 'MANAGER', 'SUPERVISOR'],
    });
    const url = new URL(req.url);
    const actionFilter = url.searchParams.get('action')?.trim() || undefined;
    const rawLimit = Number(url.searchParams.get('limit') ?? '80');
    const take = Number.isFinite(rawLimit)
      ? Math.min(Math.max(Math.round(rawLimit), 1), 200)
      : 80;

    const logs = await prisma.auditLog.findMany({
      where: {
        tenantId: auth.tenantId,
        ...(actionFilter ? { action: actionFilter } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
    });

    return ok({ logs });
  } catch (error) {
    return handleApiError(error);
  }
}
