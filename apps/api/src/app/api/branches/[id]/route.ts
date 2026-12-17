import { NextResponse } from 'next/server';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { recordAuditLog } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { prisma } from '@/lib/prisma';
import { updateBranchSchema } from '@/lib/validations/branch';
import { assertTenantIsolation, requireAuth } from '@/middleware/auth';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(req, { roles: ['ADMIN', 'HR', 'MANAGER'] });
    const { id } = await context.params;
    const input = await parseJsonBody(req, updateBranchSchema);

    const existing = await prisma.branch.findUnique({
      where: { id },
      select: { id: true, tenantId: true, name: true },
    });

    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'Cabang tidak ditemukan.');
    }

    assertTenantIsolation(existing.tenantId, auth.tenantId);

    const branch = await prisma.branch.update({
      where: { id: existing.id },
      data: input,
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

    await recordAuditLog({
      tenantId: auth.tenantId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'UPDATE_GEOFENCE',
      targetLabel: branch.name,
      details: `Lat ${branch.latitude.toFixed(5)}, Lng ${branch.longitude.toFixed(5)}, Radius ${branch.radiusMeters}m`,
    });

    return ok({ branch });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(req, { roles: ['ADMIN'] });
    const { id } = await context.params;

    const existing = await prisma.branch.findUnique({
      where: { id },
      select: { id: true, tenantId: true, name: true },
    });

    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'Cabang tidak ditemukan.');
    }

    assertTenantIsolation(existing.tenantId, auth.tenantId);

    const attendanceCount = await prisma.attendance.count({
      where: { branchId: existing.id },
    });
    if (attendanceCount > 0) {
      throw new ApiError(
        409,
        'CONFLICT',
        'Cabang tidak dapat dihapus karena masih memiliki riwayat presensi.',
      );
    }

    await prisma.branch.delete({ where: { id: existing.id } });
    await recordAuditLog({
      tenantId: auth.tenantId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'DELETE_BRANCH',
      targetLabel: existing.name,
    });
    return ok({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
