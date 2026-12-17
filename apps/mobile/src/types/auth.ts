export type UserRole =
  | 'ADMIN'
  | 'HR'
  | 'MANAGER'
  | 'SUPERVISOR'
  | 'STAFF'
  | 'INTERN'
  | 'EMPLOYEE';

export interface TenantSummary {
  id: string;
  name: string;
}

export interface BranchSummary {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

export interface ShiftSummary {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  gracePeriodMins: number;
}

export interface AuthUserProfile {
  id: string;
  tenantId: string;
  fullName: string;
  email: string;
  role: UserRole;
  isRemoteWorker: boolean;
  createdAt: string;
  tenant: TenantSummary;
  branch: BranchSummary | null;
  shift: ShiftSummary | null;
}

export interface LoginResponseData {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: AuthUserProfile;
}
