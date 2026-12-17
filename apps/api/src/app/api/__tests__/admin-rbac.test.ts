import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { issueTokenPair } from '@/lib/jwt';

const mockShiftCreate = vi.fn();
const mockBranchFindUnique = vi.fn();
const mockBranchDelete = vi.fn();
const mockAttendanceCount = vi.fn();
const mockUserFindMany = vi.fn();
const mockAnnouncementCreate = vi.fn();

vi.mock('@/lib/prisma', () => ({
  prisma: {
    shift: {
      create: (...args: unknown[]) => mockShiftCreate(...args),
    },
    branch: {
      findUnique: (...args: unknown[]) => mockBranchFindUnique(...args),
      delete: (...args: unknown[]) => mockBranchDelete(...args),
    },
    attendance: {
      count: (...args: unknown[]) => mockAttendanceCount(...args),
    },
    user: {
      findMany: (...args: unknown[]) => mockUserFindMany(...args),
    },
    announcement: {
      create: (...args: unknown[]) => mockAnnouncementCreate(...args),
    },
  },
}));

import { POST as createShiftHandler } from '@/app/api/shifts/route';
import { GET as listEmployeesHandler } from '@/app/api/employees/route';
import { DELETE as deleteBranchHandler } from '@/app/api/branches/[id]/route';
import { POST as createAnnouncementHandler } from '@/app/api/announcements/route';

const TENANT_ID = '11111111-1111-4111-8111-111111111111';
const BRANCH_ID = '22222222-2222-4222-8222-222222222201';
const USER_ID = '44444444-4444-4444-8444-444444444444';

async function authHeaderFor(role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE') {
  const tokens = await issueTokenPair({
    userId: USER_ID,
    tenantId: TENANT_ID,
    role,
    email: `${role.toLowerCase()}@test.co.id`,
  });
  return { Authorization: `Bearer ${tokens.accessToken}` };
}

describe('Admin RBAC & Safe Delete routes', () => {
  beforeAll(() => {
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-at-least-32-chars-long';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-at-least-32-chars-long';
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects EMPLOYEE and MANAGER on POST /api/shifts', async () => {
    for (const role of ['EMPLOYEE', 'MANAGER'] as const) {
      const req = new Request('http://localhost:3000/api/shifts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(await authHeaderFor(role)),
        },
        body: JSON.stringify({
          name: 'Night Shift',
          startTime: '22:00',
          endTime: '06:00',
          gracePeriodMins: 10,
        }),
      });
      const res = await createShiftHandler(req);
      expect(res.status).toBe(403);
    }
    expect(mockShiftCreate).not.toHaveBeenCalled();
  });

  it('rejects MANAGER on GET /api/employees', async () => {
    const req = new Request('http://localhost:3000/api/employees', {
      method: 'GET',
      headers: await authHeaderFor('MANAGER'),
    });
    const res = await listEmployeesHandler(req);
    expect(res.status).toBe(403);
    expect(mockUserFindMany).not.toHaveBeenCalled();
  });

  it('blocks DELETE /api/branches/[id] when branch has attendance logs (409)', async () => {
    mockBranchFindUnique.mockResolvedValue({ id: BRANCH_ID, tenantId: TENANT_ID });
    mockAttendanceCount.mockResolvedValue(5);

    const req = new Request(`http://localhost:3000/api/branches/${BRANCH_ID}`, {
      method: 'DELETE',
      headers: await authHeaderFor('ADMIN'),
    });
    const res = await deleteBranchHandler(req, {
      params: Promise.resolve({ id: BRANCH_ID }),
    });
    expect(res.status).toBe(409);
    expect(mockBranchDelete).not.toHaveBeenCalled();
  });

  it('allows ADMIN to delete unused branch (200)', async () => {
    mockBranchFindUnique.mockResolvedValue({ id: BRANCH_ID, tenantId: TENANT_ID });
    mockAttendanceCount.mockResolvedValue(0);
    mockBranchDelete.mockResolvedValue({ id: BRANCH_ID });

    const req = new Request(`http://localhost:3000/api/branches/${BRANCH_ID}`, {
      method: 'DELETE',
      headers: await authHeaderFor('ADMIN'),
    });
    const res = await deleteBranchHandler(req, {
      params: Promise.resolve({ id: BRANCH_ID }),
    });
    expect(res.status).toBe(200);
    expect(mockBranchDelete).toHaveBeenCalledWith({ where: { id: BRANCH_ID } });
  });

  it('rejects EMPLOYEE on POST /api/announcements but allows MANAGER', async () => {
    const empReq = new Request('http://localhost:3000/api/announcements', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(await authHeaderFor('EMPLOYEE')),
      },
      body: JSON.stringify({ title: 'Info', body: 'Schedule update tomorrow.' }),
    });
    expect((await createAnnouncementHandler(empReq)).status).toBe(403);

    mockAnnouncementCreate.mockResolvedValue({
      id: 'ann-1',
      title: 'Info',
      body: 'Schedule update tomorrow.',
      createdAt: new Date().toISOString(),
      createdBy: { id: USER_ID, fullName: 'Manager', role: 'MANAGER' },
    });
    const mgrReq = new Request('http://localhost:3000/api/announcements', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(await authHeaderFor('MANAGER')),
      },
      body: JSON.stringify({ title: 'Info', body: 'Schedule update tomorrow.' }),
    });
    expect((await createAnnouncementHandler(mgrReq)).status).toBe(201);
  });
});
