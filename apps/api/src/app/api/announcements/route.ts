import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';

const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(5).max(1000),
});

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req);
    const announcements = await prisma.announcement.findMany({
      where: { tenantId: auth.tenantId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        title: true,
        body: true,
        createdAt: true,
        createdBy: {
          select: { id: true, fullName: true, role: true },
        },
      },
    });
    return ok({ announcements });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth(req, {
      roles: ['ADMIN', 'HR', 'MANAGER', 'SUPERVISOR'],
    });
    const input = await parseJsonBody(req, createAnnouncementSchema);

    const announcement = await prisma.announcement.create({
      data: {
        tenantId: auth.tenantId,
        createdById: auth.userId,
        title: input.title,
        body: input.body,
      },
      select: {
        id: true,
        title: true,
        body: true,
        createdAt: true,
        createdBy: {
          select: { id: true, fullName: true, role: true },
        },
      },
    });

    return ok({ announcement }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
