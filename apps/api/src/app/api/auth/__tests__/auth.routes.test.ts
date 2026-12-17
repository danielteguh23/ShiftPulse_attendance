import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashPassword } from '@/lib/password';
import { issueTokenPair } from '@/lib/jwt';

const mockUserFindUnique = vi.fn();
const mockUserFindFirst = vi.fn();

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: (...args: unknown[]) => mockUserFindUnique(...args),
      findFirst: (...args: unknown[]) => mockUserFindFirst(...args),
    },
  },
}));

import { POST as loginHandler } from '@/app/api/auth/login/route';
import { GET as meHandler } from '@/app/api/auth/me/route';
import { POST as refreshHandler } from '@/app/api/auth/refresh/route';

const TENANT_A_ID = '11111111-1111-4111-8111-111111111111';
const TENANT_B_ID = '99999999-9999-4999-8999-999999999999';
const USER_ID = '44444444-4444-4444-8444-444444444444';
const BRANCH_ID = '22222222-2222-4222-8222-222222222201';
const SHIFT_ID = '33333333-3333-4333-8333-333333333301';

let samplePasswordHash = '';

function buildSampleDbUser(includePasswordHash = true) {
  return {
    id: USER_ID,
    tenantId: TENANT_A_ID,
    fullName: 'Nadia Kusuma',
    email: 'nadia.kusuma@nusantararitel.co.id',
    role: 'EMPLOYEE' as const,
    isRemoteWorker: false,
    createdAt: new Date('2026-12-14T08:00:00.000Z'),
    ...(includePasswordHash ? { passwordHash: samplePasswordHash } : {}),
    tenant: {
      id: TENANT_A_ID,
      name: 'PT Nusantara Ritel Terpadu',
    },
    branch: {
      id: BRANCH_ID,
      name: 'Cabang Pusat Sudirman',
      address: 'Jl. Jend. Sudirman Kav. 52-53, Jakarta Selatan',
      latitude: -6.225014,
      longitude: 106.809723,
      radiusMeters: 100,
    },
    shift: {
      id: SHIFT_ID,
      name: 'Regular Office',
      startTime: '09:00',
      endTime: '17:00',
      gracePeriodMins: 15,
    },
  };
}

beforeAll(async () => {
  process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-with-at-least-32-chars';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-with-at-least-32-chars';
  process.env.JWT_ACCESS_EXPIRES_IN = '15m';
  process.env.JWT_REFRESH_EXPIRES_IN = '7d';
  samplePasswordHash = await hashPassword('Password123!');
});

beforeEach(() => {
  mockUserFindUnique.mockReset();
  mockUserFindFirst.mockReset();
});

describe('POST /api/auth/login', () => {
  it('returns 400 VALIDATION_ERROR when email or password fails Zod rules', async () => {
    const req = new Request('http://localhost:3000/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'bukan-email', password: '123' }),
    });

    const res = await loginHandler(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.success).toBe(false);
    expect(json.error.code).toBe('VALIDATION_ERROR');
    expect(json.error.details).toHaveLength(2);
  });

  it('rejects unexpected extra fields due to strict Zod schema', async () => {
    const req = new Request('http://localhost:3000/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'nadia.kusuma@nusantararitel.co.id',
        password: 'Password123!',
        role: 'ADMIN',
      }),
    });

    const res = await loginHandler(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error.code).toBe('VALIDATION_ERROR');
  });

  it('authenticates valid user, strips passwordHash, and issues tenant-bound JWT pair', async () => {
    mockUserFindUnique.mockResolvedValueOnce(buildSampleDbUser(true));

    const req = new Request('http://localhost:3000/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: '  NADIA.KUSUMA@nusantararitel.co.id ',
        password: 'Password123!',
        tenantId: TENANT_A_ID,
      }),
    });

    const res = await loginHandler(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.accessToken).toEqual(expect.any(String));
    expect(json.data.refreshToken).toEqual(expect.any(String));
    expect(json.data.expiresIn).toBe(900);
    expect(json.data.user.tenantId).toBe(TENANT_A_ID);
    expect(json.data.user.passwordHash).toBeUndefined();
    expect(mockUserFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: 'nadia.kusuma@nusantararitel.co.id' },
      }),
    );
  });

  it('rejects login when user belongs to a different tenantId', async () => {
    mockUserFindUnique.mockResolvedValueOnce(buildSampleDbUser(true));

    const req = new Request('http://localhost:3000/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'nadia.kusuma@nusantararitel.co.id',
        password: 'Password123!',
        tenantId: TENANT_B_ID,
      }),
    });

    const res = await loginHandler(req);
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error.code).toBe('INVALID_CREDENTIALS');
  });
});

describe('GET /api/auth/me', () => {
  it('returns 401 when Authorization header is missing', async () => {
    const req = new Request('http://localhost:3000/api/auth/me', { method: 'GET' });
    const res = await meHandler(req);
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects a refresh token used on /api/auth/me', async () => {
    const { refreshToken } = await issueTokenPair({
      userId: USER_ID,
      tenantId: TENANT_A_ID,
      role: 'EMPLOYEE',
      email: 'nadia.kusuma@nusantararitel.co.id',
    });

    const req = new Request('http://localhost:3000/api/auth/me', {
      method: 'GET',
      headers: { authorization: `Bearer ${refreshToken}` },
    });

    const res = await meHandler(req);
    expect(res.status).toBe(401);
  });

  it('queries user strictly scoped by userId and tenantId and returns profile', async () => {
    mockUserFindFirst.mockResolvedValueOnce(buildSampleDbUser(false));

    const { accessToken } = await issueTokenPair({
      userId: USER_ID,
      tenantId: TENANT_A_ID,
      role: 'EMPLOYEE',
      email: 'nadia.kusuma@nusantararitel.co.id',
    });

    const req = new Request('http://localhost:3000/api/auth/me', {
      method: 'GET',
      headers: { authorization: `Bearer ${accessToken}` },
    });

    const res = await meHandler(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.user.id).toBe(USER_ID);
    expect(json.data.user.tenantId).toBe(TENANT_A_ID);
    expect(mockUserFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: USER_ID,
          tenantId: TENANT_A_ID,
        },
      }),
    );
  });
});

describe('POST /api/auth/refresh', () => {
  it('rotates tokens when given a valid refresh token for an active tenant user', async () => {
    mockUserFindFirst.mockResolvedValueOnce(buildSampleDbUser(false));

    const { refreshToken } = await issueTokenPair({
      userId: USER_ID,
      tenantId: TENANT_A_ID,
      role: 'EMPLOYEE',
      email: 'nadia.kusuma@nusantararitel.co.id',
    });

    const req = new Request('http://localhost:3000/api/auth/refresh', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    const res = await refreshHandler(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.accessToken).toEqual(expect.any(String));
    expect(json.data.refreshToken).toEqual(expect.any(String));
  });
});
