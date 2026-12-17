import { NextResponse } from 'next/server';
import { handleApiError, ok, parseJsonBody } from '@/lib/api-response';
import { recordAuditLog } from '@/lib/audit';
import { ApiError } from '@/lib/errors';
import { prisma } from '@/lib/prisma';
import { reviewLeaveRequestSchema } from '@/lib/validations/request';
import { assertTenantIsolation, requireAuth } from '@/middleware/auth';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function combineDateAndWibTime(dateUtc: Date, hhmm: string): Date {
  const [hStr, mStr] = hhmm.split(':');
  const y = dateUtc.getUTCFullYear();
  const m = dateUtc.getUTCMonth();
  const d = dateUtc.getUTCDate();
  const utcMs = Date.UTC(y, m, d, Number(hStr), Number(mStr), 0, 0) - WIB_OFFSET_MS;
  return new Date(utcMs);
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(req, {
      roles: ['ADMIN', 'HR', 'MANAGER', 'SUPERVISOR'],
    });
    const { id } = await context.params;
    const input = await parseJsonBody(req, reviewLeaveRequestSchema);

    const existing = await prisma.leaveRequest.findUnique({
      where: { id },
      select: {
        id: true,
        tenantId: true,
        userId: true,
        type: true,
        startDate: true,
        status: true,
        reason: true,
        correctedClockIn: true,
        correctedClockOut: true,
      },
    });

    if (!existing) {
      throw new ApiError(404, 'NOT_FOUND', 'Pengajuan tidak ditemukan.');
    }

    assertTenantIsolation(existing.tenantId, auth.tenantId);

    if (existing.status !== 'PENDING') {
      throw new ApiError(409, 'CONFLICT', 'Pengajuan ini sudah ditinjau sebelumnya.');
    }

    const nextReason =
      input.reviewNote && input.reviewNote.length > 0
        ? `${existing.reason}\n[Catatan Supervisor: ${input.reviewNote}]`
        : existing.reason;

    const updated = await prisma.leaveRequest.update({
      where: { id: existing.id },
      data: {
        status: input.status,
        reviewedBy: auth.userId,
        reason: nextReason,
      },
    });

    // Automatically apply approved CLOCK_CORRECTION timestamps to the employee's attendance record.
    let attendanceCorrected = false;
    if (
      input.status === 'APPROVED' &&
      existing.type === 'CLOCK_CORRECTION' &&
      (existing.correctedClockIn || existing.correctedClockOut)
    ) {
      const targetAttendance = await prisma.attendance.findUnique({
        where: {
          userId_date: {
            userId: existing.userId,
            date: existing.startDate,
          },
        },
        select: { id: true, clockInTime: true },
      });

      const nextClockIn = existing.correctedClockIn
        ? combineDateAndWibTime(existing.startDate, existing.correctedClockIn)
        : undefined;
      const nextClockOut = existing.correctedClockOut
        ? combineDateAndWibTime(existing.startDate, existing.correctedClockOut)
        : undefined;

      if (targetAttendance) {
        await prisma.attendance.update({
          where: { id: targetAttendance.id },
          data: {
            ...(nextClockIn ? { clockInTime: nextClockIn } : {}),
            ...(nextClockOut ? { clockOutTime: nextClockOut } : {}),
          },
        });
        attendanceCorrected = true;
      } else if (nextClockIn) {
        const employee = await prisma.user.findUnique({
          where: { id: existing.userId },
          select: { branchId: true, isRemoteWorker: true },
        });
        let branchId = employee?.branchId ?? null;
        if (!branchId) {
          const fallbackBranch = await prisma.branch.findFirst({
            where: { tenantId: existing.tenantId },
            select: { id: true },
          });
          branchId = fallbackBranch?.id ?? null;
        }
        if (branchId) {
          const branch = await prisma.branch.findUnique({
            where: { id: branchId },
            select: { latitude: true, longitude: true },
          });
          await prisma.attendance.create({
            data: {
              idempotencyKey: `correction-${existing.id}`,
              tenantId: existing.tenantId,
              userId: existing.userId,
              branchId,
              date: existing.startDate,
              clockInTime: nextClockIn,
              clockInLat: branch?.latitude ?? 0,
              clockInLng: branch?.longitude ?? 0,
              clockInDistanceM: 0,
              clockInPhotoUrl: '',
              ...(nextClockOut ? { clockOutTime: nextClockOut } : {}),
              status: employee?.isRemoteWorker ? 'REMOTE' : 'ON_TIME',
              lateMinutes: 0,
            },
          });
          attendanceCorrected = true;
        }
      }
    }

    await recordAuditLog({
      tenantId: auth.tenantId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: input.status === 'APPROVED' ? 'APPROVE_REQUEST' : 'REJECT_REQUEST',
      targetLabel: `${existing.type} (${existing.startDate.toISOString().slice(0, 10)})`,
      details: input.reviewNote
        ? `Note: ${input.reviewNote}`
        : attendanceCorrected
          ? 'Attendance record auto-corrected'
          : undefined,
    });

    return ok({ request: updated, attendanceCorrected });
  } catch (error) {
    return handleApiError(error);
  }
}
