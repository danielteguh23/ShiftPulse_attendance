import { apiRequest } from '@/services/apiClient';
import type { AuthUserProfile, LoginResponseData } from '@/types/auth';

export interface LoginCredentials {
  email: string;
  password: string;
  tenantId?: string;
}

export async function loginWithCredentials(
  credentials: LoginCredentials,
): Promise<LoginResponseData> {
  return apiRequest<LoginResponseData>('/api/auth/login', {
    method: 'POST',
    body: credentials,
    requiresAuth: false,
  });
}

export async function fetchCurrentUserProfile(): Promise<{ user: AuthUserProfile }> {
  return apiRequest<{ user: AuthUserProfile }>('/api/auth/me', {
    method: 'GET',
  });
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  await apiRequest<{ updated: boolean }>('/api/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
  });
}
