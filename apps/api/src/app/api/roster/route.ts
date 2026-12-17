import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { recordAuditLog } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';

const DAY_NAMES = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const upsertRosterSchema = z
  .object({
    userId: z.string().uuid(),
    dayOfWeek: z.number().int().min(1).max(7),
    shiftId: z.string().uuid().nullable(),
  })
  .strict();

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req);
    const isManagerial =
      auth.role === 'ADMIN' ||
      auth.role === 'HR' ||
      auth.role === 'MANAGER' ||
      auth.role === 'SUPERVISOR';

    const [shifts, users, rosters] = await Promise.all([
      prisma.shift.findMany({
        where: { tenantId: auth.tenantId },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, startTime: true, endTime: true },
      }),
      prisma.user.findMany({
        where: { tenantId: auth.tenantId },
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          fullName: true,
          role: true,
          branchId: true,
          branch: { select: { id: true, name: true } },
          shift: { select: { id: true, name: true, startTime: true, endTime: true } },
        },
      }),
      prisma.shiftRoster.findMany({
        where: {
          tenantId: auth.tenantId,
          ...(isManagerial ? {} : { userId: auth.userId }),
        },
        include: {
          shift: { select: { id: true, name: true, startTime: true, endTime: true } },
        },
      }),
    ]);

    const visibleUsers = isManagerial
      ? users
      : users.filter((u) => u.id === auth.userId);
    const colleagues = users
      .filter((u) => u.id !== auth.userId)
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        branchName: u.branch?.name ?? null,
      }));

    const rows = visibleUsers.map((u) => {
      const userRosters = rosters.filter((r) => r.userId === u.id);
      const days = [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => {
        const override = userRosters.find((r) => r.dayOfWeek === dayOfWeek);
        if (override) {
          return {
            dayOfWeek,
            isExplicit: true,
            shift: override.shift,
          };
        }
        // Default Mon-Fri to assigned shift, Sat-Sun Day Off unless configured.
        return {
          dayOfWeek,
          isExplicit: false,
          shift: dayOfWeek <= 5 ? u.shift : null,
        };
      });

      return {
        user: {
          id: u.id,
          fullName: u.fullName,
          role: u.role,
          branch: u.branch,
        },
        days,
      };
    });

    return ok({ shifts, rows, colleagues });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: Request) {
  try {
    const auth = await requireAuth(req, { roles: ['ADMIN', 'HR', 'MANAGER'] });
    const input = await parseJsonBody(req, upsertRosterSchema);

    const employee = await prisma.user.findFirst({
      where: { id: input.userId, tenantId: auth.tenantId },
      select: { id: true, fullName: true },
    });
    if (!employee) {
      throw new ApiError(404, 'NOT_FOUND', 'Karyawan tidak ditemukan.');
    }

    let shiftName = 'Day Off';
    if (input.shiftId) {
      const shift = await prisma.shift.findFirst({
        where: { id: input.shiftId, tenantId: auth.tenantId },
        select: { id: true, name: true },
      });
      if (!shift) {
        throw new ApiError(404, 'NOT_FOUND', 'Shift tidak ditemukan.');
      }
      shiftName = shift.name;
    }

    const saved = await prisma.shiftRoster.upsert({
      where: {
        userId_dayOfWeek: {
          userId: employee.id,
          dayOfWeek: input.dayOfWeek,
        },
      },
      update: { shiftId: input.shiftId },
      create: {
        tenantId: auth.tenantId,
        userId: employee.id,
        dayOfWeek: input.dayOfWeek,
        shiftId: input.shiftId,
      },
      include: {
        shift: { select: { id: true, name: true, startTime: true, endTime: true } },
      },
    });

    await recordAuditLog({
      tenantId: auth.tenantId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'UPDATE_ROSTER',
      targetLabel: `${employee.fullName} (${DAY_NAMES[input.dayOfWeek]})`,
      details: `Assigned: ${shiftName}`,
    });

    return ok({ roster: saved });
  } catch (error) {
    return handleApiError(error);
  }
}
