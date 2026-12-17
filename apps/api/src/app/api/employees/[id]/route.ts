import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { recordAuditLog } from '@/lib/audit';
import { hashPassword } from '@/lib/password';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';

const updateEmployeeSchema = z.object({
  branchId: z.string().uuid().nullable().optional(),
  shiftId: z.string().uuid().nullable().optional(),
  isRemoteWorker: z.boolean().optional(),
  role: z
    .enum(['ADMIN', 'HR', 'MANAGER', 'SUPERVISOR', 'STAFF', 'INTERN', 'EMPLOYEE'])
    .optional(),
  baseSalary: z.number().int().min(0).max(500_000_000).optional(),
  attendanceAllowance: z.number().int().min(0).max(100_000_000).optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(req, { roles: ['ADMIN', 'HR'] });
    const { id } = await context.params;
    const input = await parseJsonBody(req, updateEmployeeSchema);

    const existing = await prisma.user.findFirst({
      where: { id, tenantId: auth.tenantId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: { code: 'USER_NOT_FOUND', message: 'Karyawan tidak ditemukan.' } },
        { status: 404 },
      );
    }

    if (input.branchId) {
      const branch = await prisma.branch.findFirst({
        where: { id: input.branchId, tenantId: auth.tenantId },
        select: { id: true },
      });
      if (!branch) {
        return NextResponse.json(
          { error: { code: 'BRANCH_NOT_FOUND', message: 'Cabang tidak ditemukan.' } },
          { status: 404 },
        );
      }
    }

    if (input.shiftId) {
      const shift = await prisma.shift.findFirst({
        where: { id: input.shiftId, tenantId: auth.tenantId },
        select: { id: true },
      });
      if (!shift) {
        return NextResponse.json(
          { error: { code: 'SHIFT_NOT_FOUND', message: 'Shift tidak ditemukan.' } },
          { status: 404 },
        );
      }
    }

    const passwordHash = input.newPassword
      ? await hashPassword(input.newPassword)
      : undefined;

    const employee = await prisma.user.update({
      where: { id },
      data: {
        ...(input.branchId !== undefined ? { branchId: input.branchId } : {}),
        ...(input.shiftId !== undefined ? { shiftId: input.shiftId } : {}),
        ...(input.isRemoteWorker !== undefined
          ? { isRemoteWorker: input.isRemoteWorker }
          : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.baseSalary !== undefined ? { baseSalary: input.baseSalary } : {}),
        ...(input.attendanceAllowance !== undefined
          ? { attendanceAllowance: input.attendanceAllowance }
          : {}),
        ...(passwordHash ? { passwordHash } : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isRemoteWorker: true,
        baseSalary: true,
        attendanceAllowance: true,
        branchId: true,
        shiftId: true,
        branch: {
          select: { id: true, name: true },
        },
        shift: {
          select: { id: true, name: true, startTime: true, endTime: true },
        },
      },
    });

    await recordAuditLog({
      tenantId: auth.tenantId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: passwordHash ? 'RESET_PASSWORD' : 'UPDATE_EMPLOYEE',
      targetLabel: employee.fullName,
      details: passwordHash
        ? 'Temporary password set by Admin'
        : `Role: ${employee.role}, Mode: ${employee.isRemoteWorker ? 'Remote' : 'On-Site'}`,
    });

    return ok({ employee });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(req, { roles: ['ADMIN', 'HR'] });
    const { id } = await context.params;

    if (id === auth.userId) {
      return NextResponse.json(
        {
          error: {
            code: 'CANNOT_DELETE_SELF',
            message: 'Tidak dapat menghapus akun Anda sendiri.',
          },
        },
        { status: 400 },
      );
    }

    const existing = await prisma.user.findFirst({
      where: { id, tenantId: auth.tenantId },
      select: { id: true, fullName: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: { code: 'USER_NOT_FOUND', message: 'Karyawan tidak ditemukan.' } },
        { status: 404 },
      );
    }

    await prisma.user.delete({ where: { id } });
    await recordAuditLog({
      tenantId: auth.tenantId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'DELETE_EMPLOYEE',
      targetLabel: existing.fullName,
    });
    return ok({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
