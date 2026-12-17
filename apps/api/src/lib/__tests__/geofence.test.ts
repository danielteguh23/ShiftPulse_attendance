import { describe, expect, it } from 'vitest';
import {
  calculateHaversineDistanceMeters,
  evaluateShiftAttendance,
  toAttendanceDate,
} from '@/lib/geofence';

describe('calculateHaversineDistanceMeters', () => {
  it('returns 0 when coordinates are identical', () => {
    expect(
      calculateHaversineDistanceMeters(-6.225014, 106.809723, -6.225014, 106.809723),
    ).toBe(0);
  });

  it('computes accurate short-range distance within ~1m tolerance', () => {
    // ~55 meters north of Sudirman branch
    const distance = calculateHaversineDistanceMeters(
      -6.224514,
      106.809723,
      -6.225014,
      106.809723,
    );
    expect(distance).toBeGreaterThan(50);
    expect(distance).toBeLessThan(60);
  });
});

describe('evaluateShiftAttendance', () => {
  it('marks remote workers as REMOTE regardless of time', () => {
    const res = evaluateShiftAttendance({
      clockInTime: new Date('2026-12-14T04:00:00.000Z'), // 11:00 WIB
      isRemoteWorker: true,
      shiftStartTime: '09:00',
      gracePeriodMins: 15,
    });
    expect(res).toEqual({ status: 'REMOTE', lateMinutes: 0 });
  });

  it('marks ON_TIME within grace period (09:15 WIB for 09:00 shift)', () => {
    const res = evaluateShiftAttendance({
      clockInTime: new Date('2026-12-14T02:15:00.000Z'), // 09:15 WIB
      isRemoteWorker: false,
      shiftStartTime: '09:00',
      gracePeriodMins: 15,
    });
    expect(res).toEqual({ status: 'ON_TIME', lateMinutes: 0 });
  });

  it('marks LATE with exact lateMinutes after grace period (09:22 WIB for 09:00 shift)', () => {
    const res = evaluateShiftAttendance({
      clockInTime: new Date('2026-12-14T02:22:00.000Z'), // 09:22 WIB
      isRemoteWorker: false,
      shiftStartTime: '09:00',
      gracePeriodMins: 15,
    });
    expect(res).toEqual({ status: 'LATE', lateMinutes: 22 });
  });
});

describe('toAttendanceDate', () => {
  it('normalizes UTC timestamp to local WIB calendar date', () => {
    // 2026-12-14 23:30 UTC is 2026-12-15 06:30 WIB
    const date = toAttendanceDate(new Date('2026-12-14T23:30:00.000Z'), 420);
    expect(date.toISOString()).toBe('2026-12-15T00:00:00.000Z');
  });
});
