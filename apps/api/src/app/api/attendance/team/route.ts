import { NextResponse } from 'next/server';
import { handleApiError, ok } from '@/lib/api-response';
import { toAttendanceDate } from '@/lib/geofence';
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
    const today = toAttendanceDate(new Date(), 420);

    const [users, attendances, approvedLeaves] = await Promise.all([
      prisma.user.findMany({
        where: { tenantId: auth.tenantId },
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          isRemoteWorker: true,
          branch: { select: { id: true, name: true } },
          shift: { select: { id: true, name: true, startTime: true, endTime: true } },
        },
      }),
      prisma.attendance.findMany({
        where: {
          tenantId: auth.tenantId,
          date: today,
        },
        select: {
          userId: true,
          status: true,
          lateMinutes: true,
          clockInTime: true,
          clockOutTime: true,
          clockInDistanceM: true,
          clockInPhotoUrl: true,
          clockOutPhotoUrl: true,
        },
      }),
      prisma.leaveRequest.findMany({
        where: {
          tenantId: auth.tenantId,
          status: 'APPROVED',
          startDate: { lte: today },
          endDate: { gte: today },
        },
        select: {
          userId: true,
          type: true,
        },
      }),
    ]);

    const attendanceByUser = new Map(attendances.map((a) => [a.userId, a]));
    const leaveByUser = new Map(approvedLeaves.map((l) => [l.userId, l]));

    const team = users.map((user) => {
      const attendance = attendanceByUser.get(user.id) ?? null;
      const leave = leaveByUser.get(user.id) ?? null;

      let monitorStatus: 'PRESENT' | 'LATE' | 'REMOTE' | 'ON_LEAVE' | 'ABSENT' = 'ABSENT';
      if (attendance) {
        if (attendance.status === 'LATE') {
          monitorStatus = 'LATE';
        } else if (attendance.status === 'REMOTE') {
          monitorStatus = 'REMOTE';
        } else {
          monitorStatus = 'PRESENT';
        }
      } else if (leave) {
        monitorStatus = 'ON_LEAVE';
      }

      return {
        user,
        monitorStatus,
        attendance,
        leaveType: leave?.type ?? null,
      };
    });

    return ok({
      date: today.toISOString().slice(0, 10),
      team,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
