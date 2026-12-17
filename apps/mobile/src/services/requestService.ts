import { apiRequest } from '@/services/apiClient';
import type {
  CreateLeaveRequestPayload,
  LeaveRequestRecord,
} from '@/types/request';

export async function fetchLeaveRequests(): Promise<{ requests: LeaveRequestRecord[] }> {
  return apiRequest<{ requests: LeaveRequestRecord[] }>('/api/requests');
}

export async function createLeaveRequest(
  payload: CreateLeaveRequestPayload,
): Promise<{ request: LeaveRequestRecord }> {
  return apiRequest<{ request: LeaveRequestRecord }>('/api/requests', {
    method: 'POST',
    body: payload,
  });
}

export async function reviewLeaveRequest(
  requestId: string,
  status: 'APPROVED' | 'REJECTED',
  reviewNote?: string,
): Promise<{ request: LeaveRequestRecord }> {
  return apiRequest<{ request: LeaveRequestRecord }>(`/api/requests/${requestId}`, {
    method: 'PATCH',
    body: reviewNote?.trim()
      ? { status, reviewNote: reviewNote.trim() }
      : { status },
  });
}
