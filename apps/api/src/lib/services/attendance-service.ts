import { ApiError } from '@/lib/errors';
import {
  calculateHaversineDistanceMeters,
  evaluateShiftAttendance,
  toAttendanceDate,
} from '@/lib/geofence';
import { prisma } from '@/lib/prisma';
import { resolveAttendancePhotoUrl } from '@/lib/supabase-storage';
import type { ClockInInput, ClockOutInput } from '@/lib/validations/attendance';
import { assertTenantIsolation, type TenantAuthContext } from '@/middleware/auth';

export async function performClockIn(auth: TenantAuthContext, input: ClockInInput) {
  if (input.isMockedLocation) {
    throw new ApiError(
      403,
      'MOCK_LOCATION_DETECTED',
      'Lokasi palsu (Mock GPS) terdeteksi. Matikan aplikasi Fake GPS untuk melanjutkan.',
    );
  }

  const existingByKey = await prisma.attendance.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  });

  if (existingByKey) {
    assertTenantIsolation(existingByKey.tenantId, auth.tenantId);
    return { attendance: existingByKey, deduplicated: true };
  }

  const user = await prisma.user.findFirst({
    where: { id: auth.userId, tenantId: auth.tenantId },
    select: {
      id: true,
      tenantId: true,
      isRemoteWorker: true,
      branch: {
        select: {
          id: true,
          tenantId: true,
          name: true,
          latitude: true,
          longitude: true,
          radiusMeters: true,
        },
      },
      shift: {
        select: {
          startTime: true,
          gracePeriodMins: true,
        },
      },
    },
  });

  if (!user) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Akun pengguna tidak ditemukan pada tenant ini.');
  }

  let targetBranch = user.branch;
  if (input.branchId && input.branchId !== user.branch?.id) {
    const requestedBranch = await prisma.branch.findUnique({
      where: { id: input.branchId },
      select: {
        id: true,
        tenantId: true,
        name: true,
        latitude: true,
        longitude: true,
        radiusMeters: true,
      },
    });
    if (!requestedBranch) {
      throw new ApiError(404, 'NOT_FOUND', 'Cabang tidak ditemukan.');
    }
    assertTenantIsolation(requestedBranch.tenantId, auth.tenantId);
    targetBranch = requestedBranch;
  }

  if (!targetBranch) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Akun Anda belum ditetapkan ke cabang mana pun.');
  }

  const distanceMeters = calculateHaversineDistanceMeters(
    input.latitude,
    input.longitude,
    targetBranch.latitude,
    targetBranch.longitude,
  );

  if (!user.isRemoteWorker && distanceMeters > targetBranch.radiusMeters) {
    throw new ApiError(
      403,
      'GEOFENCE_VIOLATION',
      `Lokasi Anda berada ${distanceMeters}m dari ${targetBranch.name} (maksimal ${targetBranch.radiusMeters}m).`,
      {
        distanceMeters,
        radiusMeters: targetBranch.radiusMeters,
        branchName: targetBranch.name,
      },
    );
  }

  const clockInTime = input.clientCapturedAt ? new Date(input.clientCapturedAt) : new Date();
  const attendanceDate = toAttendanceDate(clockInTime, input.timezoneOffsetMinutes);

  const existingToday = await prisma.attendance.findUnique({
    where: {
      userId_date: {
        userId: auth.userId,
        date: attendanceDate,
      },
    },
  });

  if (existingToday) {
    throw new ApiError(409, 'CONFLICT', 'Anda sudah melakukan Clock-In untuk tanggal ini.');
  }

  const shiftEvaluation = evaluateShiftAttendance({
    clockInTime,
    isRemoteWorker: user.isRemoteWorker,
    shiftStartTime: user.shift?.startTime,
    gracePeriodMins: user.shift?.gracePeriodMins,
    timezoneOffsetMinutes: input.timezoneOffsetMinutes,
  });

  const storedClockInPhotoUrl = await resolveAttendancePhotoUrl({
    photoInput: input.photoUrl,
    tenantId: auth.tenantId,
    userId: auth.userId,
    action: 'CLOCK_IN',
  });

  const attendance = await prisma.attendance.create({
    data: {
      idempotencyKey: input.idempotencyKey,
      tenantId: auth.tenantId,
      userId: auth.userId,
      branchId: targetBranch.id,
      date: attendanceDate,
      clockInTime,
      clockInLat: input.latitude,
      clockInLng: input.longitude,
      clockInDistanceM: distanceMeters,
      clockInPhotoUrl: storedClockInPhotoUrl,
      status: shiftEvaluation.status,
      lateMinutes: shiftEvaluation.lateMinutes,
      isSyncedFromOffline: input.isSyncedFromOffline,
    },
  });

  return { attendance, deduplicated: false };
}

export async function performClockOut(auth: TenantAuthContext, input: ClockOutInput) {
  if (input.isMockedLocation) {
    throw new ApiError(
      403,
      'MOCK_LOCATION_DETECTED',
      'Lokasi palsu (Mock GPS) terdeteksi. Matikan aplikasi Fake GPS untuk melanjutkan.',
    );
  }

  const user = await prisma.user.findFirst({
    where: { id: auth.userId, tenantId: auth.tenantId },
    select: {
      id: true,
      isRemoteWorker: true,
    },
  });

  if (!user) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Akun pengguna tidak ditemukan pada tenant ini.');
  }

  const clockOutTime = input.clientCapturedAt ? new Date(input.clientCapturedAt) : new Date();
  const attendanceDate = toAttendanceDate(clockOutTime, input.timezoneOffsetMinutes);

  const existingAttendance = await prisma.attendance.findUnique({
    where: {
      userId_date: {
        userId: auth.userId,
        date: attendanceDate,
      },
    },
    include: {
      branch: {
        select: {
          name: true,
          latitude: true,
          longitude: true,
          radiusMeters: true,
        },
      },
    },
  });

  if (!existingAttendance) {
    throw new ApiError(404, 'NOT_FOUND', 'Catatan Clock-In untuk tanggal ini belum ditemukan.');
  }

  assertTenantIsolation(existingAttendance.tenantId, auth.tenantId);

  if (existingAttendance.clockOutTime !== null) {
    throw new ApiError(409, 'CONFLICT', 'Anda sudah melakukan Clock-Out untuk tanggal ini.');
  }

  const distanceMeters = calculateHaversineDistanceMeters(
    input.latitude,
    input.longitude,
    existingAttendance.branch.latitude,
    existingAttendance.branch.longitude,
  );

  if (!user.isRemoteWorker && distanceMeters > existingAttendance.branch.radiusMeters) {
    throw new ApiError(
      403,
      'GEOFENCE_VIOLATION',
      `Lokasi Clock-Out Anda berada ${distanceMeters}m dari ${existingAttendance.branch.name} (maksimal ${existingAttendance.branch.radiusMeters}m).`,
      {
        distanceMeters,
        radiusMeters: existingAttendance.branch.radiusMeters,
        branchName: existingAttendance.branch.name,
      },
    );
  }

  const storedClockOutPhotoUrl = await resolveAttendancePhotoUrl({
    photoInput: input.photoUrl,
    tenantId: auth.tenantId,
    userId: auth.userId,
    action: 'CLOCK_OUT',
  });

  const updated = await prisma.attendance.update({
    where: { id: existingAttendance.id },
    data: {
      clockOutTime,
      clockOutLat: input.latitude,
      clockOutLng: input.longitude,
      clockOutPhotoUrl: storedClockOutPhotoUrl,
    },
  });

  return { attendance: updated, distanceMeters };
}
