export type LeaveRequestType =
  | 'SICK'
  | 'ANNUAL_LEAVE'
  | 'CLOCK_CORRECTION'
  | 'OVERTIME';
export type LeaveRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface LeaveRequestRecord {
  id: string;
  tenantId: string;
  userId: string;
  type: LeaveRequestType;
  startDate: string;
  endDate: string;
  reason: string;
  correctedClockIn?: string | null;
  correctedClockOut?: string | null;
  status: LeaveRequestStatus;
  reviewedBy: string | null;
  createdAt: string;
  user?: {
    id: string;
    fullName: string;
    email: string;
    branch: { id: string; name: string } | null;
  };
}

export interface CreateLeaveRequestPayload {
  type: LeaveRequestType;
  startDate: string;
  endDate: string;
  reason: string;
  correctedClockIn?: string;
  correctedClockOut?: string;
}
