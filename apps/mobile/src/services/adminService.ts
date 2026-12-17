import { apiRequest } from '@/services/apiClient';

export interface ShiftRecord {
  id: string;
  tenantId: string;
  name: string;
  startTime: string;
  endTime: string;
  gracePeriodMins: number;
}

export interface EmployeeRecord {
  id: string;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE';
  isRemoteWorker: boolean;
  baseSalary?: number;
  attendanceAllowance?: number;
  branchId: string | null;
  shiftId: string | null;
  branch: { id: string; name: string } | null;
  shift: { id: string; name: string; startTime: string; endTime: string } | null;
}

export async function fetchShifts(): Promise<ShiftRecord[]> {
  const res = await apiRequest<{ shifts: ShiftRecord[] }>('/api/shifts', {
    method: 'GET',
  });
  return res.shifts;
}

export async function createShift(input: {
  name: string;
  startTime: string;
  endTime: string;
  gracePeriodMins: number;
}): Promise<ShiftRecord> {
  const res = await apiRequest<{ shift: ShiftRecord }>('/api/shifts', {
    method: 'POST',
    body: input,
  });
  return res.shift;
}

export async function updateShift(
  shiftId: string,
  input: {
    name?: string;
    startTime?: string;
    endTime?: string;
    gracePeriodMins?: number;
  },
): Promise<ShiftRecord> {
  const res = await apiRequest<{ shift: ShiftRecord }>(
    `/api/shifts/${encodeURIComponent(shiftId)}`,
    {
      method: 'PATCH',
      body: input,
    },
  );
  return res.shift;
}

export async function fetchEmployees(): Promise<EmployeeRecord[]> {
  const res = await apiRequest<{ employees: EmployeeRecord[] }>(
    '/api/employees',
    {
      method: 'GET',
    },
  );
  return res.employees;
}

export async function createEmployee(input: {
  fullName: string;
  email: string;
  password: string;
  role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE';
  isRemoteWorker: boolean;
  baseSalary?: number;
  attendanceAllowance?: number;
  branchId?: string | null;
  shiftId?: string | null;
}): Promise<EmployeeRecord> {
  const res = await apiRequest<{ employee: EmployeeRecord }>('/api/employees', {
    method: 'POST',
    body: input,
  });
  return res.employee;
}

export async function updateEmployeeAssignment(
  employeeId: string,
  input: {
    branchId?: string | null;
    shiftId?: string | null;
    isRemoteWorker?: boolean;
    role?: 'ADMIN' | 'MANAGER' | 'EMPLOYEE';
    baseSalary?: number;
    attendanceAllowance?: number;
    newPassword?: string;
  },
): Promise<EmployeeRecord> {
  const res = await apiRequest<{ employee: EmployeeRecord }>(
    `/api/employees/${encodeURIComponent(employeeId)}`,
    {
      method: 'PATCH',
      body: input,
    },
  );
  return res.employee;
}

export async function deleteEmployee(employeeId: string): Promise<void> {
  await apiRequest<{ deleted: boolean }>(
    `/api/employees/${encodeURIComponent(employeeId)}`,
    { method: 'DELETE' },
  );
}

export async function deleteShift(shiftId: string): Promise<void> {
  await apiRequest<{ deleted: boolean }>(
    `/api/shifts/${encodeURIComponent(shiftId)}`,
    { method: 'DELETE' },
  );
}
