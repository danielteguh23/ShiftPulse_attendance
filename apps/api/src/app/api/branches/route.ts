import { NextResponse } from 'next/server';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { prisma } from '@/lib/prisma';
import { createBranchSchema } from '@/lib/validations/branch';
import { requireAuth } from '@/middleware/auth';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req);

    const branches = await prisma.branch.findMany({
      where: { tenantId: auth.tenantId },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        tenantId: true,
        name: true,
        address: true,
        latitude: true,
        longitude: true,
        radiusMeters: true,
      },
    });

    return ok({ branches });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth(req, { roles: ['ADMIN', 'HR', 'MANAGER'] });
    const input = await parseJsonBody(req, createBranchSchema);

    const branch = await prisma.branch.create({
      data: {
        tenantId: auth.tenantId,
        name: input.name,
        address: input.address,
        latitude: input.latitude,
        longitude: input.longitude,
        radiusMeters: input.radiusMeters,
      },
      select: {
        id: true,
        tenantId: true,
        name: true,
        address: true,
        latitude: true,
        longitude: true,
        radiusMeters: true,
      },
    });

    return ok({ branch }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
