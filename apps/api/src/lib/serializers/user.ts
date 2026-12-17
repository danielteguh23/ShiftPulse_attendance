import type { Prisma } from '@prisma/client';
import { authUserResponseSchema, type AuthUserResponse } from '@/lib/validations/auth';

export const USER_PROFILE_SELECT = {
  id: true,
  tenantId: true,
  fullName: true,
  email: true,
  role: true,
  isRemoteWorker: true,
  createdAt: true,
  tenant: {
    select: {
      id: true,
      name: true,
    },
  },
  branch: {
    select: {
      id: true,
      name: true,
      address: true,
      latitude: true,
      longitude: true,
      radiusMeters: true,
    },
  },
  shift: {
    select: {
      id: true,
      name: true,
      startTime: true,
      endTime: true,
      gracePeriodMins: true,
    },
  },
} satisfies Prisma.UserSelect;

export type SelectedUserProfile = Prisma.UserGetPayload<{
  select: typeof USER_PROFILE_SELECT;
}>;

export function serializeAuthUser(user: SelectedUserProfile): AuthUserResponse {
  return authUserResponseSchema.parse({
    id: user.id,
    tenantId: user.tenantId,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    isRemoteWorker: user.isRemoteWorker,
    createdAt: user.createdAt.toISOString(),
    tenant: user.tenant,
    branch: user.branch,
    shift: user.shift,
  });
}
