const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function calculateHaversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c * 100) / 100;
}

export interface ShiftEvaluationResult {
  status: 'ON_TIME' | 'LATE' | 'REMOTE';
  lateMinutes: number;
}

/**
 * Evaluates attendance status and lateness against a shift start time ("HH:mm")
 * in UTC+7 (WIB) by default, or an explicit timezone offset in minutes.
 */
export function evaluateShiftAttendance(params: {
  clockInTime: Date;
  isRemoteWorker: boolean;
  shiftStartTime?: string | null;
  gracePeriodMins?: number | null;
  timezoneOffsetMinutes?: number;
}): ShiftEvaluationResult {
  if (params.isRemoteWorker) {
    return { status: 'REMOTE', lateMinutes: 0 };
  }

  if (!params.shiftStartTime) {
    return { status: 'ON_TIME', lateMinutes: 0 };
  }

  const parts = /^(\d{2}):(\d{2})$/.exec(params.shiftStartTime.trim());
  if (!parts) {
    return { status: 'ON_TIME', lateMinutes: 0 };
  }

  const shiftHour = Number(parts[1]);
  const shiftMinute = Number(parts[2]);
  const graceMins = params.gracePeriodMins ?? 15;
  const tzOffsetMins = params.timezoneOffsetMinutes ?? 420; // Default Asia/Jakarta (UTC+7)

  // Shift local clock-in timestamp into target timezone to compare wall-clock HH:mm accurately
  const localMs = params.clockInTime.getTime() + tzOffsetMins * 60_000;
  const localDate = new Date(localMs);

  const actualMinutesOfDay =
    localDate.getUTCHours() * 60 + localDate.getUTCMinutes();
  const shiftStartMinutesOfDay = shiftHour * 60 + shiftMinute;
  const diffMins = actualMinutesOfDay - shiftStartMinutesOfDay;

  if (diffMins > graceMins) {
    return {
      status: 'LATE',
      lateMinutes: diffMins,
    };
  }

  return {
    status: 'ON_TIME',
    lateMinutes: 0,
  };
}

/**
 * Returns a UTC midnight Date representing the calendar date in the target timezone,
 * suitable for Prisma `@db.Date` columns.
 */
export function toAttendanceDate(timestamp: Date, timezoneOffsetMinutes = 420): Date {
  const localMs = timestamp.getTime() + timezoneOffsetMinutes * 60_000;
  const localDate = new Date(localMs);
  return new Date(
    Date.UTC(localDate.getUTCFullYear(), localDate.getUTCMonth(), localDate.getUTCDate()),
  );
}
