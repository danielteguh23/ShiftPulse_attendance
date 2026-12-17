import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { issueTokenPair } from '@/lib/jwt';

const mockAttendanceFindUnique = vi.fn();
const mockAttendanceCreate = vi.fn();
const mockUserFindFirst = vi.fn();
const mockBranchFindUnique = vi.fn();
const mockBranchUpdate = vi.fn();

vi.mock('@/lib/prisma', () => ({
  prisma: {
    attendance: {
      findUnique: (...args: unknown[]) => mockAttendanceFindUnique(...args),
      create: (...args: unknown[]) => mockAttendanceCreate(...args),
    },
    user: {
      findFirst: (...args: unknown[]) => mockUserFindFirst(...args),
    },
    branch: {
      findUnique: (...args: unknown[]) => mockBranchFindUnique(...args),
      update: (...args: unknown[]) => mockBranchUpdate(...args),
    },
  },
}));

import { POST as clockInHandler } from '@/app/api/attendance/clock-in/route';
import { PATCH as patchBranchHandler } from '@/app/api/branches/[id]/route';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '99999999-9999-4999-8999-999999999999';
const USER_ID = '44444444-4444-4444-8444-444444444444';
const BRANCH_ID = '22222222-2222-4222-8222-222222222201';
const IDEMPOTENCY_KEY = '55555555-5555-4555-8555-555555555555';

let employeeToken = '';
let adminToken = '';

beforeAll(async () => {
  process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-with-at-least-32-chars';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-with-at-least-32-chars';

  const emp = await issueTokenPair({
    userId: USER_ID,
    tenantId: TENANT_A,
    role: 'EMPLOYEE',
    email: 'nadia@nusantararitel.co.id',
  });
  employeeToken = emp.accessToken;

  const adm = await issueTokenPair({
    userId: USER_ID,
    tenantId: TENANT_A,
    role: 'ADMIN',
    email: 'admin@nusantararitel.co.id',
  });
  adminToken = adm.accessToken;
});

beforeEach(() => {
  mockAttendanceFindUnique.mockReset();
  mockAttendanceCreate.mockReset();
  mockUserFindFirst.mockReset();
  mockBranchFindUnique.mockReset();
  mockBranchUpdate.mockReset();
});

describe('POST /api/attendance/clock-in', () => {
  it('blocks mocked GPS location with 403 MOCK_LOCATION_DETECTED', async () => {
    const req = new Request('http://localhost:3000/api/attendance/clock-in', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${employeeToken}`,
      },
      body: JSON.stringify({
        idempotencyKey: IDEMPOTENCY_KEY,
        latitude: -6.225014,
        longitude: 106.809723,
        photoUrl: 'https://cdn.example.com/selfie.jpg',
        isMockedLocation: true,
      }),
    });

    const res = await clockInHandler(req);
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error.code).toBe('MOCK_LOCATION_DETECTED');
  });

  it('deduplicates offline/retried clock-in using idempotencyKey', async () => {
    mockAttendanceFindUnique.mockResolvedValueOnce({
      id: 'att-1',
      idempotencyKey: IDEMPOTENCY_KEY,
      tenantId: TENANT_A,
      userId: USER_ID,
      status: 'ON_TIME',
    });

    const req = new Request('http://localhost:3000/api/attendance/clock-in', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${employeeToken}`,
      },
      body: JSON.stringify({
        idempotencyKey: IDEMPOTENCY_KEY,
        latitude: -6.225014,
        longitude: 106.809723,
        photoUrl: 'https://cdn.example.com/selfie.jpg',
      }),
    });

    const res = await clockInHandler(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data.deduplicated).toBe(true);
    expect(mockAttendanceCreate).not.toHaveBeenCalled();
  });

  it('rejects clock-in outside branch geofence radius for non-remote worker', async () => {
    mockAttendanceFindUnique.mockResolvedValueOnce(null);
    mockUserFindFirst.mockResolvedValueOnce({
      id: USER_ID,
      tenantId: TENANT_A,
      isRemoteWorker: false,
      branch: {
        id: BRANCH_ID,
        tenantId: TENANT_A,
        name: 'Cabang Pusat Sudirman',
        latitude: -6.225014,
        longitude: 106.809723,
        radiusMeters: 100,
      },
      shift: {
        startTime: '09:00',
        gracePeriodMins: 15,
      },
    });

    const req = new Request('http://localhost:3000/api/attendance/clock-in', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${employeeToken}`,
      },
      body: JSON.stringify({
        idempotencyKey: IDEMPOTENCY_KEY,
        latitude: -6.235014, // ~1.1 km away
        longitude: 106.809723,
        photoUrl: 'https://cdn.example.com/selfie.jpg',
      }),
    });

    const res = await clockInHandler(req);
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error.code).toBe('GEOFENCE_VIOLATION');
    expect(json.error.details.distanceMeters).toBeGreaterThan(100);
  });
});

describe('PATCH /api/branches/[id]', () => {
  it('forbids EMPLOYEE role from updating branch geofence', async () => {
    const req = new Request(`http://localhost:3000/api/branches/${BRANCH_ID}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${employeeToken}`,
      },
      body: JSON.stringify({ radiusMeters: 150 }),
    });

    const res = await patchBranchHandler(req, { params: Promise.resolve({ id: BRANCH_ID }) });
    expect(res.status).toBe(403);
  });

  it('blocks cross-tenant branch update with TENANT_ACCESS_DENIED', async () => {
    mockBranchFindUnique.mockResolvedValueOnce({
      id: BRANCH_ID,
      tenantId: TENANT_B,
    });

    const req = new Request(`http://localhost:3000/api/branches/${BRANCH_ID}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ radiusMeters: 150 }),
    });

    const res = await patchBranchHandler(req, { params: Promise.resolve({ id: BRANCH_ID }) });
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error.code).toBe('TENANT_ACCESS_DENIED');
    expect(mockBranchUpdate).not.toHaveBeenCalled();
  });
});
