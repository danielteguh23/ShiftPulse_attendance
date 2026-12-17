import type { Role } from '@prisma/client';
import { ApiError } from '@/lib/errors';
import { verifyAccessToken } from '@/lib/jwt';
import { authorizationHeaderSchema } from '@/lib/validations/auth';

export interface TenantAuthContext {
  userId: string;
  tenantId: string;
  role: Role;
  email: string;
}

export interface RequireAuthOptions {
  roles?: readonly Role[];
}

export function extractBearerToken(req: Request): string {
  const rawHeader = req.headers.get('authorization');
  if (!rawHeader) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Header Authorization Bearer token wajib disertakan.');
  }

  const parsed = authorizationHeaderSchema.safeParse(rawHeader);
  if (!parsed.success) {
    throw new ApiError(
      401,
      'UNAUTHORIZED',
      parsed.error.issues[0]?.message ?? 'Format header Authorization tidak valid.',
    );
  }

  const token = parsed.data.replace(/^Bearer\s+/i, '').trim();
  return token;
}

export async function requireAuth(
  req: Request,
  options?: RequireAuthOptions,
): Promise<TenantAuthContext> {
  const token = extractBearerToken(req);
  const claims = await verifyAccessToken(token);

  const context: TenantAuthContext = {
    userId: claims.sub,
    tenantId: claims.tenantId,
    role: claims.role,
    email: claims.email,
  };

  if (options?.roles && options.roles.length > 0 && !options.roles.includes(context.role)) {
    throw new ApiError(403, 'FORBIDDEN', 'Peran akun Anda tidak memiliki izin untuk aksi ini.');
  }

  return context;
}

export function assertTenantIsolation(resourceTenantId: string, actorTenantId: string): void {
  if (resourceTenantId !== actorTenantId) {
    throw new ApiError(
      403,
      'TENANT_ACCESS_DENIED',
      'Akses lintas organisasi tidak diizinkan.',
    );
  }
}
