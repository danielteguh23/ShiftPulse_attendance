import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';

const createEmployeeSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(100),
  role: z
    .enum(['ADMIN', 'HR', 'MANAGER', 'SUPERVISOR', 'STAFF', 'INTERN', 'EMPLOYEE'])
    .default('EMPLOYEE'),
  isRemoteWorker: z.boolean().default(false),
  baseSalary: z.number().int().min(0).max(500_000_000).optional(),
  attendanceAllowance: z.number().int().min(0).max(100_000_000).optional(),
  branchId: z.string().uuid().nullable().optional(),
  shiftId: z.string().uuid().nullable().optional(),
});

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req, { roles: ['ADMIN', 'HR'] });
    const employees = await prisma.user.findMany({
      where: { tenantId: auth.tenantId },
      orderBy: { fullName: 'asc' },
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
          select: {
            id: true,
            name: true,
          },
        },
        shift: {
          select: {
            id: true,
            name: true,
            startTime: true,
            endTime: true,
          },
        },
      },
    });

    return ok({ employees });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireAuth(req, { roles: ['ADMIN', 'HR'] });
    const input = await parseJsonBody(req, createEmployeeSchema);

    const existing = await prisma.user.findFirst({
      where: {
        tenantId: auth.tenantId,
        email: input.email,
      },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        {
          error: {
            code: 'EMAIL_EXISTS',
            message: 'Email karyawan sudah terdaftar di perusahaan ini.',
          },
        },
        { status: 409 },
      );
    }

    const passwordHash = await bcrypt.hash(input.password, 12);

    const employee = await prisma.user.create({
      data: {
        tenantId: auth.tenantId,
        fullName: input.fullName,
        email: input.email,
        passwordHash,
        role: input.role as Role,
        isRemoteWorker: input.isRemoteWorker,
        ...(input.baseSalary !== undefined ? { baseSalary: input.baseSalary } : {}),
        ...(input.attendanceAllowance !== undefined
          ? { attendanceAllowance: input.attendanceAllowance }
          : {}),
        branchId: input.branchId ?? null,
        shiftId: input.shiftId ?? null,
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
        branch: { select: { id: true, name: true } },
        shift: {
          select: { id: true, name: true, startTime: true, endTime: true },
        },
      },
    });

    return ok({ employee }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
