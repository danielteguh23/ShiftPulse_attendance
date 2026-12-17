import { apiRequest } from '@/services/apiClient';
import type { BranchSummary } from '@/types/auth';

export interface BranchRecord extends BranchSummary {
  tenantId: string;
}

export interface UpdateBranchGeofencePayload {
  name?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  radiusMeters?: number;
}

export async function fetchBranches(): Promise<{ branches: BranchRecord[] }> {
  return apiRequest<{ branches: BranchRecord[] }>('/api/branches');
}

export async function createBranch(payload: {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}): Promise<{ branch: BranchRecord }> {
  return apiRequest<{ branch: BranchRecord }>('/api/branches', {
    method: 'POST',
    body: payload,
  });
}

export async function updateBranchGeofence(
  branchId: string,
  payload: UpdateBranchGeofencePayload,
): Promise<{ branch: BranchRecord }> {
  return apiRequest<{ branch: BranchRecord }>(`/api/branches/${branchId}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function deleteBranch(branchId: string): Promise<void> {
  await apiRequest<{ deleted: boolean }>(
    `/api/branches/${encodeURIComponent(branchId)}`,
    { method: 'DELETE' },
  );
}
