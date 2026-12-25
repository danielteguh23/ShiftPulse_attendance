'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ALL_ROLES,
  adminFetch,
  clearStoredTokens,
  downloadCsvReport,
  getStoredTokens,
  type AnnouncementRecord,
  type AuditLogRecord,
  type AuthUserProfile,
  type BranchRecord,
  type EmployeeRecord,
  type LeaveRequestRecord,
  type MonthlyTeamRecapEntry,
  type ShiftRecord,
  type TeamMonitorEntry,
  type UserRole,
} from '@/components/admin-web/adminApi';
import { AdminLoginView } from '@/components/admin-web/AdminLoginView';
import { escapeHtml } from '@/components/admin-web/adminFormat';
import {
  AnalyticsTab,
  PayrollTab,
  RosterAndSwapTab,
} from '@/components/admin-web/AdminExtraTabs';
import {
  IconApprovals,
  IconCalendarGrid,
  IconChart,
  IconClock,
  IconDownload,
  IconEmployees,
  IconMapPin,
  IconMegaphone,
  IconRefresh,
  IconShield,
  IconSunMoon,
  IconTeam,
  IconWallet,
} from '@/components/admin-web/WebAdminIcons';

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'SP'
  );
}

function WebLiveClock() {
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }),
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockText(
        new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }),
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <span
      className="sp-badge sp-badge-neutral tabular"
      style={{ minHeight: 38, padding: '0 12px', fontSize: 13 }}
      aria-live="off"
    >
      {clockText} WIB
    </span>
  );
}

function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <div className="sp-skeleton-stack" role="progressbar" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="sp-skeleton-row" />
      ))}
    </div>
  );
}

type AdminTab =
  | 'TEAM'
  | 'ANALYTICS'
  | 'APPROVALS'
  | 'ROSTER'
  | 'ANNOUNCEMENTS'
  | 'BRANCHES'
  | 'SHIFTS'
  | 'EMPLOYEES'
  | 'PAYROLL'
  | 'AUDIT';

type TeamFilter = 'ALL' | 'PRESENT' | 'LATE' | 'ON_LEAVE' | 'ABSENT';
const RADIUS_PRESETS = [50, 80, 100, 150, 250, 500] as const;

function currentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function shiftYearMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-');
  const dt = new Date(Number(y), Number(m) - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

function formatTime(iso: string | null | undefined): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function AdminDashboardShell() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [lang, setLang] = useState<'id' | 'en'>('id');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [extraTabRefreshSignal, setExtraTabRefreshSignal] = useState(0);
  const isEn = lang === 'en';

  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [isHydrating, setIsHydrating] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('TEAM');
  const [toast, setToast] = useState<{ tone: 'success' | 'danger'; msg: string } | null>(
    null,
  );

  // Team & Monthly Recap
  const [teamMode, setTeamMode] = useState<'TODAY' | 'MONTHLY'>('TODAY');
  const [teamDate, setTeamDate] = useState('');
  const [teamEntries, setTeamEntries] = useState<TeamMonitorEntry[]>([]);
  const [teamFilter, setTeamFilter] = useState<TeamFilter>('ALL');
  const [teamBranchFilter, setTeamBranchFilter] = useState<string>('ALL');
  const [teamSearch, setTeamSearch] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [isLoadingTeam, setIsLoadingTeam] = useState(false);
  const [exportMonth, setExportMonth] = useState(currentYearMonth);
  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const [monthlyRecap, setMonthlyRecap] = useState<MonthlyTeamRecapEntry[]>([]);
  const [isLoadingRecap, setIsLoadingRecap] = useState(false);
  const [photoEntry, setPhotoEntry] = useState<TeamMonitorEntry | null>(null);
  const [showManualModal, setShowManualModal] = useState(false);
  const [isSavingManual, setIsSavingManual] = useState(false);
  const [manualForm, setManualForm] = useState({
    userId: '',
    date: new Date().toISOString().slice(0, 10),
    clockInTime: '08:55',
    clockOutTime: '',
    status: 'ON_TIME' as 'ON_TIME' | 'LATE' | 'REMOTE',
    lateMinutes: '0',
  });
  const [isBulkApproving, setIsBulkApproving] = useState(false);

  // Approvals
  const [requests, setRequests] = useState<LeaveRequestRecord[]>([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<LeaveRequestRecord | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  // Announcements
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [isLoadingAnn, setIsLoadingAnn] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [isPostingAnn, setIsPostingAnn] = useState(false);

  // Branches
  const [branches, setBranches] = useState<BranchRecord[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [radiusInput, setRadiusInput] = useState(100);
  const [isSavingBranch, setIsSavingBranch] = useState(false);
  const [showCreateBranch, setShowCreateBranch] = useState(false);
  const [newBranch, setNewBranch] = useState({
    name: '',
    address: '',
    latitude: '-6.200000',
    longitude: '106.816666',
    radiusMeters: '100',
  });

  // Shifts
  const [shifts, setShifts] = useState<ShiftRecord[]>([]);
  const [selectedShiftId, setSelectedShiftId] = useState<string | null>(null);
  const [shiftForm, setShiftForm] = useState({
    name: '',
    startTime: '09:00',
    endTime: '17:00',
    gracePeriodMins: '15',
  });
  const [isSavingShift, setIsSavingShift] = useState(false);

  // Employees
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [empSearch, setEmpSearch] = useState('');
  const [editingEmp, setEditingEmp] = useState<EmployeeRecord | null>(null);
  const [empPayroll, setEmpPayroll] = useState({ baseSalary: '', allowance: '' });
  const [resetPw, setResetPw] = useState('');
  const [showCreateEmp, setShowCreateEmp] = useState(false);
  const [newEmp, setNewEmp] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'EMPLOYEE' as UserRole,
    isRemoteWorker: false,
    branchId: '',
    shiftId: '',
  });
  const [isSavingEmp, setIsSavingEmp] = useState(false);

  // Audit Log, Live Clock & Confirm Delete Modal
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [auditActionFilter, setAuditActionFilter] = useState('ALL');
  const [auditSearch, setAuditSearch] = useState('');
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    tone?: 'danger' | 'primary';
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  const showToast = useCallback((tone: 'success' | 'danger', msg: string) => {
    setToast({ tone, msg });
  }, []);

  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem('shiftpulse.admin.theme');
      const savedLang = window.localStorage.getItem('shiftpulse.admin.lang');
      const savedCollapsed = window.localStorage.getItem(
        'shiftpulse.admin.sidebarCollapsed',
      );
      if (savedTheme === 'light' || savedTheme === 'dark') {
        setTheme(savedTheme);
      }
      if (savedLang === 'id' || savedLang === 'en') {
        setLang(savedLang);
      }
      if (savedCollapsed === 'true') {
        setSidebarCollapsed(true);
      }
    } catch {
      // Ignore storage errors in restricted contexts.
    } finally {
      setPrefsLoaded(true);
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (!prefsLoaded) return;
    try {
      window.localStorage.setItem('shiftpulse.admin.theme', theme);
    } catch {
      // Ignore storage errors.
    }
  }, [theme, prefsLoaded]);

  useEffect(() => {
    if (!prefsLoaded) return;
    try {
      window.localStorage.setItem('shiftpulse.admin.lang', lang);
    } catch {
      // Ignore storage errors.
    }
  }, [lang, prefsLoaded]);

  useEffect(() => {
    if (!prefsLoaded) return;
    try {
      window.localStorage.setItem(
        'shiftpulse.admin.sidebarCollapsed',
        String(sidebarCollapsed),
      );
    } catch {
      // Ignore storage errors.
    }
  }, [sidebarCollapsed, prefsLoaded]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPhotoEntry(null);
        setRejectTarget(null);
        setShowCreateBranch(false);
        setEditingEmp(null);
        setShowCreateEmp(false);
        setShowManualModal(false);
        if (!isConfirmingDelete) setConfirmDelete(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isConfirmingDelete]);

  useEffect(() => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setIsHydrating(false);
      return;
    }
    adminFetch<{ user: AuthUserProfile }>('/api/auth/me')
      .then((res) => {
        if (
          res.user.role === 'ADMIN' ||
          res.user.role === 'HR' ||
          res.user.role === 'MANAGER' ||
          res.user.role === 'SUPERVISOR'
        ) {
          setUser(res.user);
        } else {
          clearStoredTokens();
        }
      })
      .catch(() => {
        clearStoredTokens();
      })
      .finally(() => setIsHydrating(false));
  }, []);

  const isAdmin = user?.role === 'ADMIN' || user?.role === 'HR';
  const canManageBranches =
    user?.role === 'ADMIN' || user?.role === 'HR' || user?.role === 'MANAGER';

  const loadTeam = useCallback(async () => {
    setIsLoadingTeam(true);
    try {
      const res = await adminFetch<{ date: string; team: TeamMonitorEntry[] }>(
        '/api/attendance/team',
      );
      setTeamDate(res.date);
      setTeamEntries(res.team);
    } catch (err) {
      showToast('danger', err instanceof Error ? err.message : 'Gagal memuat tim.');
    } finally {
      setIsLoadingTeam(false);
    }
  }, [showToast]);

  const loadMonthlyRecap = useCallback(
    async (month: string) => {
      setIsLoadingRecap(true);
      try {
        const res = await adminFetch<{
          month: string;
          summary: MonthlyTeamRecapEntry[];
        }>(`/api/attendance/team/monthly?month=${encodeURIComponent(month)}`);
        setMonthlyRecap(res.summary);
      } catch (err) {
        showToast(
          'danger',
          err instanceof Error ? err.message : 'Gagal memuat rekap bulanan.',
        );
      } finally {
        setIsLoadingRecap(false);
      }
    },
    [showToast],
  );

  const loadRequests = useCallback(async () => {
    setIsLoadingRequests(true);
    try {
      const res = await adminFetch<{ requests: LeaveRequestRecord[] }>(
        '/api/requests',
      );
      setRequests(res.requests);
    } catch (err) {
      showToast(
        'danger',
        err instanceof Error ? err.message : 'Gagal memuat pengajuan.',
      );
    } finally {
      setIsLoadingRequests(false);
    }
  }, [showToast]);

  const loadAnnouncements = useCallback(async () => {
    setIsLoadingAnn(true);
    try {
      const res = await adminFetch<{ announcements: AnnouncementRecord[] }>(
        '/api/announcements',
      );
      setAnnouncements(res.announcements);
    } catch (err) {
      showToast(
        'danger',
        err instanceof Error ? err.message : 'Gagal memuat pengumuman.',
      );
    } finally {
      setIsLoadingAnn(false);
    }
  }, [showToast]);

  const applyBranchForm = useCallback((b: BranchRecord) => {
    setSelectedBranchId(b.id);
    setLatInput(String(b.latitude));
    setLngInput(String(b.longitude));
    setRadiusInput(b.radiusMeters);
  }, []);

  const loadBranches = useCallback(async () => {
    try {
      const res = await adminFetch<{ branches: BranchRecord[] }>('/api/branches');
      setBranches(res.branches);
      if (res.branches[0] && !selectedBranchId) {
        applyBranchForm(res.branches[0]);
      }
    } catch (err) {
      showToast('danger', err instanceof Error ? err.message : 'Gagal memuat cabang.');
    }
  }, [applyBranchForm, selectedBranchId, showToast]);

  const loadShifts = useCallback(async () => {
    try {
      const res = await adminFetch<{ shifts: ShiftRecord[] }>('/api/shifts');
      setShifts(res.shifts);
      if (res.shifts[0] && !selectedShiftId) {
        setSelectedShiftId(res.shifts[0].id);
        setShiftForm({
          name: res.shifts[0].name,
          startTime: res.shifts[0].startTime,
          endTime: res.shifts[0].endTime,
          gracePeriodMins: String(res.shifts[0].gracePeriodMins),
        });
      }
    } catch (err) {
      showToast('danger', err instanceof Error ? err.message : 'Gagal memuat shift.');
    }
  }, [selectedShiftId, showToast]);

  const loadAuditLogs = useCallback(async () => {
    setIsLoadingAudit(true);
    try {
      const res = await adminFetch<{ logs: AuditLogRecord[] }>(
        '/api/audit-logs?limit=100',
      );
      setAuditLogs(res.logs);
    } catch (err) {
      showToast(
        'danger',
        err instanceof Error ? err.message : 'Gagal memuat audit log.',
      );
    } finally {
      setIsLoadingAudit(false);
    }
  }, [showToast]);

  const loadEmployees = useCallback(async () => {
    try {
      const [empRes, branchRes, shiftRes] = await Promise.all([
        adminFetch<{ employees: EmployeeRecord[] }>('/api/employees'),
        adminFetch<{ branches: BranchRecord[] }>('/api/branches'),
        adminFetch<{ shifts: ShiftRecord[] }>('/api/shifts'),
      ]);
      setEmployees(empRes.employees);
      setBranches(branchRes.branches);
      setShifts(shiftRes.shifts);
    } catch (err) {
      showToast(
        'danger',
        err instanceof Error ? err.message : 'Gagal memuat karyawan.',
      );
    }
  }, [showToast]);

  useEffect(() => {
    if (!user) return;
    void loadRequests();
    void loadBranches();
  }, [user, loadRequests, loadBranches]);

  useEffect(() => {
    if (!user || !autoRefresh || activeTab !== 'TEAM') return;
    const timer = window.setInterval(() => {
      void loadTeam();
      void loadRequests();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [user, autoRefresh, activeTab, loadTeam, loadRequests]);

  useEffect(() => {
    if (!user) return;
    if (activeTab === 'TEAM') {
      void loadTeam();
      if (teamMode === 'MONTHLY') void loadMonthlyRecap(exportMonth);
    } else if (activeTab === 'APPROVALS') {
      void loadRequests();
    } else if (activeTab === 'ANNOUNCEMENTS') {
      void loadAnnouncements();
    } else if (activeTab === 'BRANCHES') {
      void loadBranches();
    } else if (activeTab === 'SHIFTS' && isAdmin) {
      void loadShifts();
    } else if (activeTab === 'EMPLOYEES' && isAdmin) {
      void loadEmployees();
    } else if (activeTab === 'AUDIT') {
      void loadAuditLogs();
    }
  }, [
    user,
    isAdmin,
    activeTab,
    teamMode,
    exportMonth,
    loadTeam,
    loadMonthlyRecap,
    loadRequests,
    loadAnnouncements,
    loadBranches,
    loadShifts,
    loadEmployees,
    loadAuditLogs,
  ]);

  const pendingRequests = useMemo(
    () => requests.filter((r) => r.status === 'PENDING'),
    [requests],
  );
  const reviewedRequests = useMemo(
    () => requests.filter((r) => r.status !== 'PENDING'),
    [requests],
  );

  const teamStats = useMemo(() => {
    const present = teamEntries.filter(
      (e) => e.monitorStatus === 'PRESENT' || e.monitorStatus === 'REMOTE',
    ).length;
    const late = teamEntries.filter((e) => e.monitorStatus === 'LATE').length;
    const leave = teamEntries.filter((e) => e.monitorStatus === 'ON_LEAVE').length;
    const absent = teamEntries.filter((e) => e.monitorStatus === 'ABSENT').length;
    return { present, late, leave, absent };
  }, [teamEntries]);

  const filteredTeam = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    return teamEntries.filter((entry) => {
      if (teamBranchFilter !== 'ALL') {
        if ((entry.user.branch?.id ?? '') !== teamBranchFilter) {
          return false;
        }
      }
      if (teamFilter === 'PRESENT') {
        if (entry.monitorStatus !== 'PRESENT' && entry.monitorStatus !== 'REMOTE') {
          return false;
        }
      } else if (teamFilter !== 'ALL' && entry.monitorStatus !== teamFilter) {
        return false;
      }
      if (!q) return true;
      return (
        entry.user.fullName.toLowerCase().includes(q) ||
        (entry.user.branch?.name ?? '').toLowerCase().includes(q)
      );
    });
  }, [teamEntries, teamBranchFilter, teamFilter, teamSearch]);

  const filteredMonthlyRecap = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    return monthlyRecap.filter((row) => {
      if (teamBranchFilter !== 'ALL') {
        if ((row.user.branch?.id ?? '') !== teamBranchFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        row.user.fullName.toLowerCase().includes(q) ||
        (row.user.branch?.name ?? '').toLowerCase().includes(q)
      );
    });
  }, [monthlyRecap, teamBranchFilter, teamSearch]);

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.fullName.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        (e.branch?.name ?? '').toLowerCase().includes(q),
    );
  }, [employees, empSearch]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((item) => {
      if (auditActionFilter !== 'ALL' && item.action !== auditActionFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.actorName.toLowerCase().includes(q) ||
        item.targetLabel.toLowerCase().includes(q) ||
        (item.details ?? '').toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditActionFilter, auditSearch]);

  if (isHydrating) {
    return (
      <main
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-secondary)',
          fontWeight: 600,
        }}
      >
        {isEn ? 'Loading ShiftPulse Admin Console...' : 'Memuat ShiftPulse Admin Console...'}
      </main>
    );
  }

  if (!user) {
    return (
      <AdminLoginView
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'id' ? 'en' : 'id'))}
        onSuccess={(u) => setUser(u)}
      />
    );
  }

  const navItems: {
    id: AdminTab;
    group: 'OPS' | 'MGMT';
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: 'TEAM',
      group: 'OPS',
      label: isEn ? 'Team Monitor' : 'Monitor Tim',
      icon: <IconTeam />,
    },
    {
      id: 'ANALYTICS',
      group: 'OPS',
      label: isEn ? 'Analytics' : 'Analitik',
      icon: <IconChart />,
    },
    {
      id: 'APPROVALS',
      group: 'OPS',
      label: isEn ? 'Approvals' : 'Persetujuan',
      icon: <IconApprovals />,
      badge: pendingRequests.length,
    },
    {
      id: 'ROSTER',
      group: 'OPS',
      label: isEn ? 'Roster & Swaps' : 'Roster & Tukar Shift',
      icon: <IconCalendarGrid />,
    },
    {
      id: 'ANNOUNCEMENTS',
      group: 'OPS',
      label: isEn ? 'Announcements' : 'Pengumuman',
      icon: <IconMegaphone />,
    },
    ...(canManageBranches
      ? [
          {
            id: 'BRANCHES' as const,
            group: 'MGMT' as const,
            label: isEn ? 'Branch Geofence' : 'Geofence Cabang',
            icon: <IconMapPin />,
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            id: 'SHIFTS' as const,
            group: 'MGMT' as const,
            label: isEn ? 'Shifts & Hours' : 'Jam & Shift',
            icon: <IconClock />,
          },
          {
            id: 'EMPLOYEES' as const,
            group: 'MGMT' as const,
            label: isEn ? 'Employees' : 'Karyawan',
            icon: <IconEmployees />,
          },
          {
            id: 'PAYROLL' as const,
            group: 'MGMT' as const,
            label: 'Payroll',
            icon: <IconWallet />,
          },
        ]
      : []),
    {
      id: 'AUDIT',
      group: 'MGMT',
      label: 'Audit Log',
      icon: <IconShield />,
    },
  ];

  const selectedBranch = branches.find((b) => b.id === selectedBranchId) ?? null;

  const handlePrintMonthlyRecap = () => {
    const win = window.open('', '_blank');
    if (!win) return;
    const rowsHtml = filteredMonthlyRecap
      .map(
        (row) => `
      <tr>
        <td><strong>${escapeHtml(row.user.fullName)}</strong><br/><span class="muted">${escapeHtml(row.user.role)}</span></td>
        <td>${escapeHtml(row.user.branch?.name ?? '-')}</td>
        <td class="num">${row.presentDays}</td>
        <td class="num">${row.onTimeDays}</td>
        <td class="num">${row.lateDays}x (${row.totalLateMinutes}m)</td>
        <td class="num">${row.approvedLeaveDays}</td>
        <td class="num"><strong>${Math.floor(row.totalWorkMinutes / 60)}h ${row.totalWorkMinutes % 60}m</strong></td>
      </tr>`,
      )
      .join('');

    win.document.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>ShiftPulse Monthly Attendance Report (${escapeHtml(exportMonth)})</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #1C1917; max-width: 960px; margin: 28px auto; padding: 20px; }
  .head { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #1C1917; padding-bottom: 12px; margin-bottom: 20px; }
  h1 { margin: 0; font-size: 20px; }
  .muted { font-size: 12px; color: #57534E; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { text-align: left; padding: 10px 8px; border-bottom: 2px solid #1C1917; font-size: 12px; color: #57534E; }
  td { padding: 10px 8px; border-bottom: 1px solid #E7E5E4; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .footer { margin-top: 28px; display: flex; justify-content: space-between; font-size: 12px; color: #57534E; }
</style>
</head>
<body>
  <div class="head">
    <div><h1>ShiftPulse: ${escapeHtml(user.tenant.name)}</h1><div class="muted">${isEn ? 'Monthly Team Attendance Report' : 'Laporan Rekap Kehadiran Bulanan Tim'}</div></div>
    <div class="muted">${isEn ? 'Period' : 'Periode'}: <strong>${escapeHtml(exportMonth)}</strong></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>${isEn ? 'Employee' : 'Karyawan'}</th>
        <th>${isEn ? 'Branch' : 'Cabang'}</th>
        <th class="num">${isEn ? 'Present' : 'Hadir'}</th>
        <th class="num">${isEn ? 'On Time' : 'Tepat'}</th>
        <th class="num">${isEn ? 'Late' : 'Terlambat'}</th>
        <th class="num">${isEn ? 'Leave' : 'Izin'}</th>
        <th class="num">${isEn ? 'Net Work Hours' : 'Jam Kerja Bersih'}</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="footer">
    <span>${isEn ? 'Printed by' : 'Dicetak oleh'}: ${escapeHtml(user.fullName)} (${escapeHtml(user.role)})</span>
    <span>${escapeHtml(new Date().toLocaleString(isEn ? 'en-US' : 'id-ID'))}</span>
  </div>
</body>
</html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  const handleBulkApproveAll = async () => {
    if (pendingRequests.length === 0 || isBulkApproving) return;
    setIsBulkApproving(true);
    let approvedCount = 0;
    let firstError: string | null = null;
    try {
      for (const req of pendingRequests) {
        try {
          await adminFetch(`/api/requests/${req.id}`, {
            method: 'PATCH',
            body: { status: 'APPROVED' },
          });
          approvedCount += 1;
        } catch (err) {
          if (!firstError) {
            firstError =
              err instanceof Error ? err.message : 'Gagal menyetujui pengajuan.';
          }
        }
      }
      await loadRequests();
      if (firstError) {
        showToast(
          'danger',
          isEn
            ? `${approvedCount}/${pendingRequests.length} approved. Some failed: ${firstError}`
            : `${approvedCount}/${pendingRequests.length} disetujui. Sebagian gagal: ${firstError}`,
        );
      } else {
        showToast(
          'success',
          isEn
            ? `${approvedCount} pending requests approved.`
            : `${approvedCount} pengajuan berhasil disetujui sekaligus.`,
        );
      }
    } finally {
      setIsBulkApproving(false);
    }
  };

  const handleReview = async (
    id: string,
    status: 'APPROVED' | 'REJECTED',
    reviewNote?: string,
  ) => {
    setReviewingId(id);
    try {
      const res = await adminFetch<{ request: LeaveRequestRecord }>(
        `/api/requests/${id}`,
        {
          method: 'PATCH',
          body: reviewNote?.trim()
            ? { status, reviewNote: reviewNote.trim() }
            : { status },
        },
      );
      setRequests((prev) =>
        prev.map((r) =>
          r.id === id
            ? { ...r, status: res.request.status, reason: res.request.reason }
            : r,
        ),
      );
      setRejectTarget(null);
      setRejectNote('');
      showToast(
        'success',
        status === 'APPROVED'
          ? isEn
            ? 'Request approved.'
            : 'Pengajuan berhasil disetujui.'
          : isEn
            ? 'Request rejected.'
            : 'Pengajuan ditolak.',
      );
    } catch (err) {
      showToast('danger', err instanceof Error ? err.message : 'Gagal memproses.');
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div className={`sp-shell${sidebarCollapsed ? ' is-collapsed' : ''}`}>
      <aside className="sp-sidebar">
        <div className="sp-brand">
          <img src="/shiftpulse-logo.jpeg" alt="Logo ShiftPulse" />
          <div className="sp-brand-text">
            <div className="sp-brand-title">ShiftPulse</div>
            <div className="sp-brand-sub">{user.tenant.name}</div>
          </div>
          <button
            type="button"
            className="sp-sidebar-toggle"
            aria-label={
              sidebarCollapsed
                ? isEn
                  ? 'Expand sidebar'
                  : 'Perlebar sidebar'
                : isEn
                  ? 'Collapse sidebar'
                  : 'Rampingkan sidebar'
            }
            title={
              sidebarCollapsed
                ? isEn
                  ? 'Expand sidebar'
                  : 'Perlebar sidebar'
                : isEn
                  ? 'Collapse sidebar'
                  : 'Rampingkan sidebar'
            }
            onClick={() => setSidebarCollapsed((c) => !c)}
          >
            <svg width={16} height={16} viewBox="0 0 24 24" fill="none" aria-hidden="true">
              {sidebarCollapsed ? (
                <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <path d="M15 6l-6 6 6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              )}
            </svg>
          </button>
        </div>

        <nav className="sp-nav" aria-label="Admin Navigation">
          <div className="sp-nav-group-label">
            {isEn ? 'Operations' : 'Operasional'}
          </div>
          {navItems
            .filter((item) => item.group === 'OPS')
            .map((item) => (
              <button
                key={item.id}
                type="button"
                className="sp-nav-btn"
                title={item.label}
                aria-label={item.label}
                aria-current={activeTab === item.id ? 'page' : undefined}
                onClick={() => {
                  setActiveTab(item.id);
                  setToast(null);
                }}
              >
                <span className="sp-nav-btn-left">
                  {item.icon}
                  <span className="sp-nav-label">{item.label}</span>
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="sp-badge sp-badge-warning tabular sp-nav-badge">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            ))}

          <div className="sp-nav-group-label">
            {isEn ? 'Management' : 'Manajemen'}
          </div>
          {navItems
            .filter((item) => item.group === 'MGMT')
            .map((item) => (
              <button
                key={item.id}
                type="button"
                className="sp-nav-btn"
                title={item.label}
                aria-label={item.label}
                aria-current={activeTab === item.id ? 'page' : undefined}
                onClick={() => {
                  setActiveTab(item.id);
                  setToast(null);
                }}
              >
                <span className="sp-nav-btn-left">
                  {item.icon}
                  <span className="sp-nav-label">{item.label}</span>
                </span>
              </button>
            ))}
        </nav>

        <div className="sp-profile-box">
          <div className="sp-profile-row">
            <span className="sp-avatar" title={user.fullName}>
              {getInitials(user.fullName)}
            </span>
            <div className="sp-profile-meta" style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontSize: 13.5,
                  fontWeight: 700,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {user.fullName}
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {user.role} | {user.email}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="sp-btn sp-btn-danger sp-signout-btn"
            title={isEn ? 'Sign Out' : 'Keluar Akun'}
            aria-label={isEn ? 'Sign Out' : 'Keluar Akun'}
            onClick={() => {
              clearStoredTokens();
              setUser(null);
            }}
          >
            <svg width={16} height={16} viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M16 17l5-5-5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M21 12H9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="sp-nav-label">{isEn ? 'Sign Out' : 'Keluar Akun'}</span>
          </button>
        </div>
      </aside>

      <div
        className="sp-main"
        onClick={() => {
          if (!sidebarCollapsed) {
            setSidebarCollapsed(true);
          }
        }}
      >
        <header className="sp-topbar">
          <div>
            <h1 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
              {navItems.find((n) => n.id === activeTab)?.label}
            </h1>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {isEn
                ? 'Live synchronization with ShiftPulse Mobile & PostgreSQL'
                : 'Tersinkronisasi langsung dengan aplikasi mobile ShiftPulse'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <WebLiveClock />
            <button
              type="button"
              className="sp-btn sp-btn-secondary"
              style={{ minHeight: 40, padding: '0 12px', fontSize: 12 }}
              onClick={() => {
                if (activeTab === 'TEAM') {
                  void loadTeam();
                  if (teamMode === 'MONTHLY') void loadMonthlyRecap(exportMonth);
                } else if (
                  activeTab === 'ANALYTICS' ||
                  activeTab === 'ROSTER' ||
                  activeTab === 'PAYROLL'
                ) {
                  setExtraTabRefreshSignal((n) => n + 1);
                } else if (activeTab === 'APPROVALS') {
                  void loadRequests();
                } else if (activeTab === 'ANNOUNCEMENTS') {
                  void loadAnnouncements();
                } else if (activeTab === 'BRANCHES') {
                  void loadBranches();
                } else if (activeTab === 'SHIFTS') {
                  void loadShifts();
                } else if (activeTab === 'EMPLOYEES') {
                  void loadEmployees();
                } else if (activeTab === 'AUDIT') {
                  void loadAuditLogs();
                }
              }}
            >
              <IconRefresh />
              <span>{isEn ? 'Refresh' : 'Segarkan'}</span>
            </button>
            <button
              type="button"
              className="sp-btn sp-btn-secondary"
              style={{ minHeight: 40, padding: '0 12px', fontSize: 12 }}
              onClick={() => setLang((l) => (l === 'id' ? 'en' : 'id'))}
            >
              {isEn ? 'EN' : 'ID'}
            </button>
            <button
              type="button"
              className="sp-btn sp-btn-secondary"
              style={{ minHeight: 40, padding: '0 12px', fontSize: 12 }}
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            >
              <IconSunMoon isDark={theme === 'dark'} />
              <span>
                {theme === 'dark'
                  ? isEn
                    ? 'Light'
                    : 'Terang'
                  : isEn
                    ? 'Dark'
                    : 'Gelap'}
              </span>
            </button>
          </div>
        </header>

        <main className="sp-content">
          {toast ? (
            <div
              role="status"
              style={{
                padding: '12px 16px',
                borderRadius: 12,
                border: `1px solid ${toast.tone === 'success' ? 'var(--success-border)' : 'var(--danger-border)'}`,
                background:
                  toast.tone === 'success' ? 'var(--success-bg)' : 'var(--danger-bg)',
                color:
                  toast.tone === 'success' ? 'var(--success-text)' : 'var(--danger-text)',
                fontSize: 13,
                fontWeight: 700,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <span>{toast.msg}</span>
              <button
                type="button"
                className="sp-btn sp-btn-secondary"
                style={{ minHeight: 40, padding: '0 12px', fontSize: 12 }}
                onClick={() => setToast(null)}
              >
                {isEn ? 'Dismiss' : 'Tutup'}
              </button>
            </div>
          ) : null}

          {/* TAB 1: TEAM MONITOR & MONTHLY RECAP */}
          {activeTab === 'TEAM' ? (
            <>
              {/* Actionable Live Operational Strip */}
              <div className="sp-kpi-grid">
                <button
                  type="button"
                  className="sp-kpi-card"
                  onClick={() => {
                    setTeamMode('TODAY');
                    setTeamFilter('PRESENT');
                  }}
                >
                  <div className="sp-kpi-top">
                    <span className="sp-kpi-label">
                      {isEn ? 'Present Today' : 'Hadir Hari Ini'}
                    </span>
                    <span
                      className="sp-kpi-icon"
                      style={{ background: 'var(--success-bg)', color: 'var(--success-text)' }}
                    >
                      <IconTeam size={17} />
                    </span>
                  </div>
                  <span className="sp-kpi-value tabular" style={{ color: 'var(--success-text)' }}>
                    {teamStats.present + teamStats.late} / {teamEntries.length}
                  </span>
                  <span className="sp-kpi-sub tabular">
                    {teamEntries.length > 0
                      ? `${Math.round(((teamStats.present + teamStats.late) / teamEntries.length) * 100)}% ${isEn ? 'attendance rate' : 'tingkat hadir'}`
                      : '-'}
                  </span>
                </button>

                <button
                  type="button"
                  className="sp-kpi-card"
                  onClick={() => {
                    setTeamMode('TODAY');
                    setTeamFilter('LATE');
                  }}
                >
                  <div className="sp-kpi-top">
                    <span className="sp-kpi-label">
                      {isEn ? 'Late Arrivals' : 'Terlambat Hari Ini'}
                    </span>
                    <span
                      className="sp-kpi-icon"
                      style={{ background: 'var(--warning-bg)', color: 'var(--warning-text)' }}
                    >
                      <IconClock size={17} />
                    </span>
                  </div>
                  <span className="sp-kpi-value tabular" style={{ color: 'var(--warning-text)' }}>
                    {teamStats.late}
                  </span>
                  <span className="sp-kpi-sub">
                    {isEn ? 'Click to filter late staff' : 'Klik untuk filter terlambat'}
                  </span>
                </button>

                <button
                  type="button"
                  className="sp-kpi-card"
                  onClick={() => setActiveTab('APPROVALS')}
                >
                  <div className="sp-kpi-top">
                    <span className="sp-kpi-label">
                      {isEn ? 'Pending Approvals' : 'Menunggu Persetujuan'}
                    </span>
                    <span
                      className="sp-kpi-icon"
                      style={{ background: 'var(--accent-soft-bg)', color: 'var(--accent-subtle)' }}
                    >
                      <IconApprovals size={17} />
                    </span>
                  </div>
                  <span className="sp-kpi-value tabular" style={{ color: 'var(--accent-subtle)' }}>
                    {pendingRequests.length}
                  </span>
                  <span className="sp-kpi-sub">
                    {isEn ? 'Open Approval Center' : 'Buka Pusat Persetujuan'}
                  </span>
                </button>

                <button
                  type="button"
                  className="sp-kpi-card"
                  onClick={() => {
                    setTeamMode('TODAY');
                    setTeamFilter('ABSENT');
                  }}
                >
                  <div className="sp-kpi-top">
                    <span className="sp-kpi-label">
                      {isEn ? 'Not Clocked In' : 'Belum Absen'}
                    </span>
                    <span
                      className="sp-kpi-icon"
                      style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)' }}
                    >
                      <IconShield size={17} />
                    </span>
                  </div>
                  <span className="sp-kpi-value tabular" style={{ color: 'var(--danger-text)' }}>
                    {teamStats.absent}
                  </span>
                  <span className="sp-kpi-sub">
                    {isEn ? 'Click to inspect absent staff' : 'Klik untuk cek belum absen'}
                  </span>
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`sp-btn ${teamMode === 'TODAY' ? 'sp-btn-primary' : 'sp-btn-secondary'}`}
                    onClick={() => setTeamMode('TODAY')}
                  >
                    {isEn ? 'Today Live' : 'Hari Ini'} ({teamDate || '...'})
                  </button>
                  <button
                    type="button"
                    className={`sp-btn ${teamMode === 'MONTHLY' ? 'sp-btn-primary' : 'sp-btn-secondary'}`}
                    onClick={() => setTeamMode('MONTHLY')}
                  >
                    {isEn ? 'Monthly Recap' : 'Rekap Bulanan'} ({exportMonth})
                  </button>
                  <button
                    type="button"
                    className={`sp-btn ${autoRefresh ? 'sp-btn-primary' : 'sp-btn-secondary'}`}
                    onClick={() => setAutoRefresh((v) => !v)}
                  >
                    {autoRefresh
                      ? isEn
                        ? 'Auto-Refresh: 30s'
                        : 'Auto-Refresh: 30d'
                      : isEn
                        ? 'Auto-Refresh: Off'
                        : 'Auto-Refresh: Off'}
                  </button>
                  <button
                    type="button"
                    className="sp-btn sp-btn-secondary"
                    onClick={() => {
                      setManualForm((prev) => ({
                        ...prev,
                        userId: prev.userId || teamEntries[0]?.user.id || '',
                        date: teamDate || new Date().toISOString().slice(0, 10),
                      }));
                      setShowManualModal(true);
                    }}
                  >
                    {isEn ? '+ Manual Attendance' : '+ Input / Koreksi Absen'}
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="sp-btn sp-btn-secondary"
                    aria-label={isEn ? 'Previous month' : 'Bulan sebelumnya'}
                    onClick={() => setExportMonth((m) => shiftYearMonth(m, -1))}
                  >
                    {'<'}
                  </button>
                  <span className="tabular" style={{ fontWeight: 700, fontSize: 14 }}>
                    {exportMonth}
                  </span>
                  <button
                    type="button"
                    className="sp-btn sp-btn-secondary"
                    aria-label={isEn ? 'Next month' : 'Bulan berikutnya'}
                    onClick={() => setExportMonth((m) => shiftYearMonth(m, 1))}
                  >
                    {'>'}
                  </button>
                  {teamMode === 'MONTHLY' ? (
                    <button
                      type="button"
                      className="sp-btn sp-btn-secondary"
                      disabled={filteredMonthlyRecap.length === 0}
                      onClick={handlePrintMonthlyRecap}
                    >
                      {isEn ? 'Print / PDF' : 'Cetak / PDF'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="sp-btn sp-btn-primary"
                    disabled={isExportingCsv}
                    onClick={async () => {
                      setIsExportingCsv(true);
                      try {
                        await downloadCsvReport(exportMonth);
                        showToast(
                          'success',
                          isEn
                            ? `CSV shiftpulse-rekap-${exportMonth}.csv downloaded.`
                            : `File shiftpulse-rekap-${exportMonth}.csv berhasil diunduh.`,
                        );
                      } catch (err) {
                        showToast(
                          'danger',
                          err instanceof Error ? err.message : 'Gagal ekspor CSV.',
                        );
                      } finally {
                        setIsExportingCsv(false);
                      }
                    }}
                  >
                    {isExportingCsv ? (
                      <span>{isEn ? 'Exporting...' : 'Menyiapkan...'}</span>
                    ) : (
                      <>
                        <IconDownload />
                        <span>{isEn ? 'Export CSV' : 'Ekspor CSV'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {teamMode === 'TODAY' ? (
                <>
                  <div className="sp-card">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {(
                          [
                            ['ALL', `${isEn ? 'All' : 'Semua'} (${teamEntries.length})`],
                            ['PRESENT', `${isEn ? 'Present' : 'Hadir'} (${teamStats.present})`],
                            ['LATE', `${isEn ? 'Late' : 'Terlambat'} (${teamStats.late})`],
                            ['ON_LEAVE', `${isEn ? 'On Leave' : 'Izin'} (${teamStats.leave})`],
                            ['ABSENT', `${isEn ? 'Absent' : 'Belum Absen'} (${teamStats.absent})`],
                          ] as [TeamFilter, string][]
                        ).map(([key, label]) => (
                          <button
                            key={key}
                            type="button"
                            className={`sp-btn ${teamFilter === key ? 'sp-btn-primary' : 'sp-btn-secondary'}`}
                            style={{ minHeight: 38, padding: '0 12px', fontSize: 13 }}
                            onClick={() => setTeamFilter(key)}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <select
                          className="sp-select"
                          style={{ width: 'auto', minWidth: 180 }}
                          aria-label={isEn ? 'Filter by branch' : 'Filter cabang'}
                          value={teamBranchFilter}
                          onChange={(e) => setTeamBranchFilter(e.target.value)}
                        >
                          <option value="ALL">
                            {isEn ? 'All Branches' : 'Semua Cabang'}
                          </option>
                          {branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                        <input
                          className="sp-input"
                          style={{ maxWidth: 240 }}
                          value={teamSearch}
                          onChange={(e) => setTeamSearch(e.target.value)}
                          placeholder={
                            isEn ? 'Search employee or branch...' : 'Cari nama atau cabang...'
                          }
                        />
                      </div>
                    </div>

                    {teamEntries.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: 13,
                            fontWeight: 700,
                          }}
                        >
                          <span>
                            {isEn
                              ? 'Team Punctuality Rate'
                              : 'Tingkat Ketepatan Waktu Tim'}
                          </span>
                          <span style={{ color: 'var(--accent-subtle)' }} className="tabular">
                            {Math.round((teamStats.present / teamEntries.length) * 100)}%{' '}
                            {isEn ? 'On Time' : 'Tepat Waktu'}
                          </span>
                        </div>
                        <div
                          style={{
                            height: 10,
                            borderRadius: 999,
                            overflow: 'hidden',
                            display: 'flex',
                            background: 'var(--surface-elevated)',
                          }}
                        >
                          {teamStats.present > 0 ? (
                            <div style={{ flex: teamStats.present, background: 'var(--success-border)' }} />
                          ) : null}
                          {teamStats.late > 0 ? (
                            <div style={{ flex: teamStats.late, background: 'var(--warning-border)' }} />
                          ) : null}
                          {teamStats.leave > 0 ? (
                            <div style={{ flex: teamStats.leave, background: 'var(--text-secondary)' }} />
                          ) : null}
                          {teamStats.absent > 0 ? (
                            <div style={{ flex: teamStats.absent, background: 'var(--danger-border)' }} />
                          ) : null}
                        </div>
                      </div>
                    ) : null}

                    {isLoadingTeam ? (
                      <SkeletonRows count={4} />
                    ) : filteredTeam.length === 0 ? (
                      <div className="sp-empty">
                        <div className="sp-empty-title">
                          {isEn ? 'No Matching Team Records' : 'Tidak Ada Anggota Sesuai Filter'}
                        </div>
                        <div className="sp-empty-desc">
                          {isEn
                            ? 'Try resetting the branch filter, status chip, or search keyword.'
                            : 'Coba ubah filter cabang, status kehadiran, atau hapus kata kunci pencarian.'}
                        </div>
                      </div>
                    ) : (
                      <div className="sp-table-wrap">
                        <table className="sp-table">
                          <thead>
                            <tr>
                              <th>{isEn ? 'Employee' : 'Karyawan'}</th>
                              <th>{isEn ? 'Branch & Shift' : 'Cabang & Shift'}</th>
                              <th>Status</th>
                              <th>{isEn ? 'Clock In / Out' : 'Masuk / Pulang'}</th>
                              <th>{isEn ? 'Distance' : 'Jarak'}</th>
                              <th>{isEn ? 'Selfie' : 'Foto'}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredTeam.map((entry) => {
                              const badge =
                                entry.monitorStatus === 'PRESENT' ||
                                entry.monitorStatus === 'REMOTE'
                                  ? {
                                      cls: 'sp-badge-success',
                                      text:
                                        entry.monitorStatus === 'REMOTE'
                                          ? 'Remote'
                                          : isEn
                                            ? 'On Time'
                                            : 'Tepat Waktu',
                                    }
                                  : entry.monitorStatus === 'LATE'
                                    ? {
                                        cls: 'sp-badge-warning',
                                        text: isEn
                                          ? `Late ${entry.attendance?.lateMinutes ?? 0}m`
                                          : `Telat ${entry.attendance?.lateMinutes ?? 0}m`,
                                      }
                                    : entry.monitorStatus === 'ON_LEAVE'
                                      ? {
                                          cls: 'sp-badge-neutral',
                                          text: isEn ? 'On Leave' : 'Izin',
                                        }
                                      : {
                                          cls: 'sp-badge-danger',
                                          text: isEn ? 'Absent' : 'Belum Absen',
                                        };
                              return (
                                <tr key={entry.user.id}>
                                  <td>
                                    <div className="sp-cell-user">
                                      <span className="sp-avatar">
                                        {getInitials(entry.user.fullName)}
                                      </span>
                                      <div>
                                        <div style={{ fontWeight: 700 }}>{entry.user.fullName}</div>
                                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                          {entry.user.role} | {entry.user.email}
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                  <td>
                                    <div>{entry.user.branch?.name ?? '-'}</div>
                                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                      {entry.user.shift
                                        ? `${entry.user.shift.startTime}-${entry.user.shift.endTime}`
                                        : 'Flexible'}
                                    </div>
                                  </td>
                                  <td>
                                    <span className={`sp-badge ${badge.cls}`}>{badge.text}</span>
                                  </td>
                                  <td className="tabular">
                                    {entry.attendance
                                      ? `${formatTime(entry.attendance.clockInTime)} / ${formatTime(entry.attendance.clockOutTime)}`
                                      : '--:-- / --:--'}
                                  </td>
                                  <td className="tabular">
                                    {entry.attendance
                                      ? `${Math.round(entry.attendance.clockInDistanceM)}m`
                                      : '-'}
                                  </td>
                                  <td>
                                    {entry.attendance?.clockInPhotoUrl ||
                                    entry.attendance?.clockOutPhotoUrl ? (
                                      <button
                                        type="button"
                                        className="sp-btn sp-btn-secondary"
                                        style={{ minHeight: 34, padding: '0 10px', fontSize: 12 }}
                                        onClick={() => setPhotoEntry(entry)}
                                      >
                                        {isEn ? 'View Photo' : 'Lihat Foto'}
                                      </button>
                                    ) : (
                                      <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                                        -
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="sp-card">
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'space-between' }}>
                    <select
                      className="sp-select"
                      style={{ width: 'auto', minWidth: 200 }}
                      aria-label={isEn ? 'Filter by branch' : 'Filter cabang'}
                      value={teamBranchFilter}
                      onChange={(e) => setTeamBranchFilter(e.target.value)}
                    >
                      <option value="ALL">
                        {isEn ? 'All Branches' : 'Semua Cabang'}
                      </option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                    <input
                      className="sp-input"
                      style={{ maxWidth: 260 }}
                      value={teamSearch}
                      onChange={(e) => setTeamSearch(e.target.value)}
                      placeholder={
                        isEn ? 'Search employee or branch...' : 'Cari nama atau cabang...'
                      }
                    />
                  </div>
                  {isLoadingRecap ? (
                    <SkeletonRows count={4} />
                  ) : filteredMonthlyRecap.length === 0 ? (
                    <div className="sp-empty">
                      <div className="sp-empty-title">
                        {isEn ? 'No Monthly Recap Data' : 'Belum Ada Data Rekap Bulan Ini'}
                      </div>
                      <div className="sp-empty-desc">
                        {isEn
                          ? 'Select another month or reset your branch filter.'
                          : 'Pilih periode bulan lain atau ubah filter cabang Anda.'}
                      </div>
                    </div>
                  ) : (
                    <div className="sp-table-wrap">
                      <table className="sp-table">
                        <thead>
                          <tr>
                            <th>{isEn ? 'Employee' : 'Karyawan'}</th>
                            <th>{isEn ? 'Branch' : 'Cabang'}</th>
                            <th>{isEn ? 'Present' : 'Hadir'}</th>
                            <th>{isEn ? 'On Time' : 'Tepat'}</th>
                            <th>{isEn ? 'Late' : 'Terlambat'}</th>
                            <th>{isEn ? 'Leave' : 'Izin'}</th>
                            <th>{isEn ? 'Net Work Hours' : 'Jam Kerja Bersih'}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredMonthlyRecap.map((row) => (
                            <tr key={row.user.id}>
                              <td>
                                <div style={{ fontWeight: 700 }}>{row.user.fullName}</div>
                                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                  {row.user.role}
                                </div>
                              </td>
                              <td>{row.user.branch?.name ?? '-'}</td>
                              <td className="tabular" style={{ fontWeight: 700 }}>
                                {row.presentDays} {isEn ? 'd' : 'hari'}
                              </td>
                              <td className="tabular">{row.onTimeDays}</td>
                              <td className="tabular">
                                {row.lateDays}x ({row.totalLateMinutes}m)
                              </td>
                              <td className="tabular">{row.approvedLeaveDays}</td>
                              <td className="tabular" style={{ fontWeight: 700 }}>
                                {Math.floor(row.totalWorkMinutes / 60)}
                                {isEn ? 'h' : 'j'} {row.totalWorkMinutes % 60}m
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : null}

          {/* TAB: ANALYTICS */}
          {activeTab === 'ANALYTICS' ? (
            <AnalyticsTab
              isEn={isEn}
              onToast={showToast}
              refreshSignal={extraTabRefreshSignal}
            />
          ) : null}

          {/* TAB: ROSTER & SHIFT SWAPS */}
          {activeTab === 'ROSTER' ? (
            <RosterAndSwapTab
              isEn={isEn}
              canEditRoster={canManageBranches}
              onToast={showToast}
              refreshSignal={extraTabRefreshSignal}
            />
          ) : null}

          {/* TAB: PAYROLL (ADMIN & HR) */}
          {activeTab === 'PAYROLL' && isAdmin ? (
            <PayrollTab
              user={user}
              isEn={isEn}
              month={exportMonth}
              onChangeMonth={setExportMonth}
              onToast={showToast}
              refreshSignal={extraTabRefreshSignal}
            />
          ) : null}

          {/* TAB 2: APPROVALS */}
          {activeTab === 'APPROVALS' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="sp-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                    {isEn
                      ? `Pending Requests (${pendingRequests.length})`
                      : `Pengajuan Menunggu Persetujuan (${pendingRequests.length})`}
                  </h2>
                  {pendingRequests.length > 1 ? (
                    <button
                      type="button"
                      className="sp-btn sp-btn-primary"
                      disabled={isBulkApproving}
                      onClick={() =>
                        setConfirmDelete({
                          title: isEn
                            ? `Approve ${pendingRequests.length} Requests?`
                            : `Setujui ${pendingRequests.length} Pengajuan?`,
                          message: isEn
                            ? 'All pending leave, overtime, and clock correction requests will be marked as APPROVED.'
                            : 'Semua pengajuan izin, lembur, dan koreksi jam yang masih menunggu akan langsung diubah menjadi DISETUJUI.',
                          confirmLabel: isEn ? 'Yes, Approve All' : 'Ya, Setujui Semua',
                          tone: 'primary',
                          onConfirm: handleBulkApproveAll,
                        })
                      }
                    >
                      {isBulkApproving
                        ? isEn
                          ? 'Approving All...'
                          : 'Menyetujui Semua...'
                        : isEn
                          ? `Approve All (${pendingRequests.length})`
                          : `Setujui Semua (${pendingRequests.length})`}
                    </button>
                  ) : null}
                </div>
                {isLoadingRequests ? (
                  <p style={{ color: 'var(--text-secondary)' }}>
                    {isEn ? 'Loading requests...' : 'Memuat pengajuan...'}
                  </p>
                ) : pendingRequests.length === 0 ? (
                  <p style={{ color: 'var(--text-secondary)' }}>
                    {isEn
                      ? 'All team requests have been reviewed.'
                      : 'Seluruh pengajuan tim telah selesai ditinjau.'}
                  </p>
                ) : (
                  pendingRequests.map((req) => (
                    <div
                      key={req.id}
                      style={{
                        padding: 16,
                        borderRadius: 14,
                        border: '1px solid var(--warning-border)',
                        background: 'var(--bg)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ fontWeight: 700 }}>
                            {req.user?.fullName ?? 'Employee'} ({req.type})
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }} className="tabular">
                            {req.startDate.slice(0, 10)} s.d. {req.endDate.slice(0, 10)}
                          </div>
                        </div>
                        <span className="sp-badge sp-badge-warning">
                          {isEn ? 'Pending' : 'Menunggu'}
                        </span>
                      </div>
                      {req.correctedClockIn || req.correctedClockOut ? (
                        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-subtle)' }}>
                          {isEn ? 'Auto-Apply Time Correction' : 'Koreksi Jam Otomatis'}:{' '}
                          {req.correctedClockIn ? `In ${req.correctedClockIn}` : ''}{' '}
                          {req.correctedClockOut ? `Out ${req.correctedClockOut}` : ''}
                        </div>
                      ) : null}
                      <div style={{ fontSize: 14 }}>{req.reason}</div>
                      <div style={{ display: 'flex', gap: 10 }}>
                        <button
                          type="button"
                          className="sp-btn sp-btn-danger"
                          disabled={reviewingId === req.id}
                          onClick={() => {
                            setRejectNote('');
                            setRejectTarget(req);
                          }}
                        >
                          {isEn ? 'Reject' : 'Tolak'}
                        </button>
                        <button
                          type="button"
                          className="sp-btn sp-btn-primary"
                          disabled={reviewingId === req.id}
                          onClick={() => void handleReview(req.id, 'APPROVED')}
                        >
                          {reviewingId === req.id
                            ? isEn
                              ? 'Saving...'
                              : 'Menyimpan...'
                            : isEn
                              ? 'Approve'
                              : 'Setujui'}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {reviewedRequests.length > 0 ? (
                <div className="sp-card">
                  <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                    {isEn
                      ? `Decision History (${reviewedRequests.length})`
                      : `Riwayat Keputusan (${reviewedRequests.length})`}
                  </h2>
                  <div className="sp-table-wrap">
                    <table className="sp-table">
                      <thead>
                        <tr>
                          <th>{isEn ? 'Employee' : 'Karyawan'}</th>
                          <th>{isEn ? 'Type & Period' : 'Jenis & Periode'}</th>
                          <th>{isEn ? 'Reason & Notes' : 'Alasan & Catatan'}</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reviewedRequests.map((req) => (
                          <tr key={req.id}>
                            <td style={{ fontWeight: 700 }}>{req.user?.fullName ?? '-'}</td>
                            <td className="tabular">
                              <div>{req.type}</div>
                              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                {req.startDate.slice(0, 10)} s.d. {req.endDate.slice(0, 10)}
                              </div>
                            </td>
                            <td style={{ whiteSpace: 'pre-line', fontSize: 13 }}>{req.reason}</td>
                            <td>
                              <span
                                className={`sp-badge ${
                                  req.status === 'APPROVED'
                                    ? 'sp-badge-success'
                                    : 'sp-badge-danger'
                                }`}
                              >
                                {req.status === 'APPROVED'
                                  ? isEn
                                    ? 'Approved'
                                    : 'Disetujui'
                                  : isEn
                                    ? 'Rejected'
                                    : 'Ditolak'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* TAB 3: ANNOUNCEMENTS */}
          {activeTab === 'ANNOUNCEMENTS' ? (
            <div className="sp-grid-2">
              <form
                className="sp-card"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (annTitle.trim().length < 3 || annBody.trim().length < 5) {
                    showToast(
                      'danger',
                      isEn
                        ? 'Title (min 3 chars) and message (min 5 chars) are required.'
                        : 'Judul (min 3 huruf) dan isi (min 5 huruf) wajib diisi.',
                    );
                    return;
                  }
                  setIsPostingAnn(true);
                  try {
                    const res = await adminFetch<{ announcement: AnnouncementRecord }>(
                      '/api/announcements',
                      {
                        method: 'POST',
                        body: { title: annTitle.trim(), body: annBody.trim() },
                      },
                    );
                    setAnnouncements((prev) => [res.announcement, ...prev]);
                    setAnnTitle('');
                    setAnnBody('');
                    showToast(
                      'success',
                      isEn ? 'Announcement published.' : 'Pengumuman dipublikasikan.',
                    );
                  } catch (err) {
                    showToast(
                      'danger',
                      err instanceof Error ? err.message : 'Gagal mempublikasikan.',
                    );
                  } finally {
                    setIsPostingAnn(false);
                  }
                }}
              >
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                  {isEn ? 'Publish Announcement' : 'Buat Pengumuman Cabang'}
                </h2>
                <label className="sp-label">
                  <span>{isEn ? 'Title' : 'Judul Pengumuman'}</span>
                  <input
                    className="sp-input"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder={
                      isEn ? 'Enter announcement title' : 'Masukkan judul pengumuman'
                    }
                  />
                </label>
                <label className="sp-label">
                  <span>{isEn ? 'Message' : 'Isi Pengumuman'}</span>
                  <textarea
                    className="sp-textarea"
                    value={annBody}
                    onChange={(e) => setAnnBody(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Write details visible on all employee home screens...'
                        : 'Tuliskan informasi untuk tampil di Beranda karyawan...'
                    }
                  />
                </label>
                <button
                  type="submit"
                  className="sp-btn sp-btn-primary"
                  disabled={isPostingAnn}
                >
                  {isPostingAnn
                    ? isEn
                      ? 'Publishing...'
                      : 'Mempublikasikan...'
                    : isEn
                      ? 'Publish Announcement'
                      : 'Publikasikan'}
                </button>
              </form>

              <div className="sp-card">
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                  {isEn ? 'Published Announcements' : 'Daftar Pengumuman'}
                </h2>
                {isLoadingAnn ? (
                  <p style={{ color: 'var(--text-secondary)' }}>
                    {isEn ? 'Loading...' : 'Memuat...'}
                  </p>
                ) : announcements.length === 0 ? (
                  <p style={{ color: 'var(--text-secondary)' }}>
                    {isEn ? 'No announcements yet.' : 'Belum ada pengumuman.'}
                  </p>
                ) : (
                  announcements.map((ann) => (
                    <div
                      key={ann.id}
                      style={{
                        padding: 14,
                        borderRadius: 12,
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <strong>{ann.title}</strong>
                        <button
                          type="button"
                          className="sp-btn sp-btn-danger"
                          style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
                          onClick={() =>
                            setConfirmDelete({
                              title: isEn ? 'Delete Announcement' : 'Hapus Pengumuman',
                              message: isEn
                                ? `Delete "${ann.title}"? Employees will no longer see it.`
                                : `Yakin ingin menghapus pengumuman "${ann.title}"?`,
                              onConfirm: async () => {
                                await adminFetch(`/api/announcements/${ann.id}`, {
                                  method: 'DELETE',
                                });
                                setAnnouncements((prev) =>
                                  prev.filter((a) => a.id !== ann.id),
                                );
                                showToast(
                                  'success',
                                  isEn ? 'Announcement deleted.' : 'Pengumuman dihapus.',
                                );
                              },
                            })
                          }
                        >
                          {isEn ? 'Delete' : 'Hapus'}
                        </button>
                      </div>
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {ann.createdBy.fullName} | {ann.createdAt.slice(0, 10)}
                      </span>
                      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>{ann.body}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}

          {/* TAB 4: BRANCH GEOFENCE */}
          {activeTab === 'BRANCHES' ? (
            <div className="sp-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {branches.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      className={`sp-btn ${selectedBranchId === b.id ? 'sp-btn-primary' : 'sp-btn-secondary'}`}
                      onClick={() => applyBranchForm(b)}
                    >
                      {b.name} ({b.radiusMeters}m)
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="sp-btn sp-btn-primary"
                  onClick={() => setShowCreateBranch(true)}
                >
                  {isEn ? '+ Add Branch' : '+ Tambah Cabang'}
                </button>
              </div>

              {selectedBranch ? (
                <div className="sp-grid-2" style={{ marginTop: 8 }}>
                  <div
                    style={{
                      borderRadius: 16,
                      border: '1px solid var(--border)',
                      background: 'var(--surface-elevated)',
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    {Number.isFinite(Number(latInput)) &&
                    Number.isFinite(Number(lngInput)) ? (
                      <iframe
                        title={`Map ${selectedBranch.name}`}
                        width="100%"
                        height="220"
                        style={{ border: 0, display: 'block' }}
                        loading="lazy"
                        src={`https://www.openstreetmap.org/export/embed.html?bbox=${(Number(lngInput) - 0.004).toFixed(6)}%2C${(Number(latInput) - 0.003).toFixed(6)}%2C${(Number(lngInput) + 0.004).toFixed(6)}%2C${(Number(latInput) + 0.003).toFixed(6)}&layer=mapnik&marker=${Number(latInput).toFixed(6)}%2C${Number(lngInput).toFixed(6)}`}
                      />
                    ) : null}
                    <div
                      style={{
                        padding: 14,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        flexWrap: 'wrap',
                        borderTop: '1px solid var(--border)',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>
                          {selectedBranch.name} ({radiusInput}m)
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }} className="tabular">
                          {latInput}, {lngInput}
                        </div>
                      </div>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${latInput},${lngInput}`}
                        target="_blank"
                        rel="noreferrer"
                        className="sp-btn sp-btn-secondary"
                        style={{ textDecoration: 'none', minHeight: 36, fontSize: 12 }}
                      >
                        {isEn ? 'Open in Google Maps' : 'Buka di Google Maps'}
                      </a>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div className="sp-grid-2">
                      <label className="sp-label">
                        <span>Latitude</span>
                        <input
                          className="sp-input tabular"
                          value={latInput}
                          onChange={(e) => setLatInput(e.target.value)}
                        />
                      </label>
                      <label className="sp-label">
                        <span>Longitude</span>
                        <input
                          className="sp-input tabular"
                          value={lngInput}
                          onChange={(e) => setLngInput(e.target.value)}
                        />
                      </label>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700 }}>
                        <span>{isEn ? 'Geofence Radius (30m - 500m)' : 'Radius Geofence (30m - 500m)'}</span>
                        <span style={{ color: 'var(--accent-subtle)' }} className="tabular">
                          {radiusInput}m
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {RADIUS_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            className={`sp-btn ${radiusInput === preset ? 'sp-btn-primary' : 'sp-btn-secondary'}`}
                            style={{ minHeight: 36, padding: '0 12px', fontSize: 12 }}
                            onClick={() => setRadiusInput(preset)}
                          >
                            {preset}m
                          </button>
                        ))}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
                      <button
                        type="button"
                        className="sp-btn sp-btn-primary"
                        disabled={isSavingBranch}
                        onClick={async () => {
                          setIsSavingBranch(true);
                          try {
                            const res = await adminFetch<{ branch: BranchRecord }>(
                              `/api/branches/${selectedBranch.id}`,
                              {
                                method: 'PATCH',
                                body: {
                                  latitude: Number(latInput),
                                  longitude: Number(lngInput),
                                  radiusMeters: radiusInput,
                                },
                              },
                            );
                            setBranches((prev) =>
                              prev.map((b) => (b.id === res.branch.id ? res.branch : b)),
                            );
                            showToast(
                              'success',
                              isEn
                                ? `Geofence ${res.branch.name} updated.`
                                : `Geofence ${res.branch.name} berhasil diperbarui.`,
                            );
                          } catch (err) {
                            showToast(
                              'danger',
                              err instanceof Error ? err.message : 'Gagal menyimpan cabang.',
                            );
                          } finally {
                            setIsSavingBranch(false);
                          }
                        }}
                      >
                        {isSavingBranch
                          ? isEn
                            ? 'Saving...'
                            : 'Menyimpan...'
                          : isEn
                            ? 'Save Geofence'
                            : 'Simpan Geofence'}
                      </button>
                      {isAdmin ? (
                        <button
                          type="button"
                          className="sp-btn sp-btn-danger"
                          onClick={() =>
                            setConfirmDelete({
                              title: isEn ? 'Delete Branch' : 'Hapus Cabang',
                              message: isEn
                                ? `Are you sure you want to delete "${selectedBranch.name}"?`
                                : `Yakin ingin menghapus cabang "${selectedBranch.name}"?`,
                              onConfirm: async () => {
                                await adminFetch(`/api/branches/${selectedBranch.id}`, {
                                  method: 'DELETE',
                                });
                                const next = branches.filter(
                                  (b) => b.id !== selectedBranch.id,
                                );
                                setBranches(next);
                                if (next[0]) applyBranchForm(next[0]);
                                else setSelectedBranchId(null);
                                showToast(
                                  'success',
                                  isEn ? 'Branch deleted.' : 'Cabang dihapus.',
                                );
                              },
                            })
                          }
                        >
                          {isEn ? 'Delete Branch' : 'Hapus Cabang'}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* TAB 5: SHIFTS (ADMIN ONLY) */}
          {activeTab === 'SHIFTS' && isAdmin ? (
            <div className="sp-grid-2">
              <div className="sp-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                    {isEn ? 'Shift Directory' : 'Daftar Shift'}
                  </h2>
                  <button
                    type="button"
                    className="sp-btn sp-btn-secondary"
                    style={{ minHeight: 36, fontSize: 12 }}
                    onClick={() => {
                      setSelectedShiftId(null);
                      setShiftForm({
                        name: '',
                        startTime: '09:00',
                        endTime: '17:00',
                        gracePeriodMins: '15',
                      });
                    }}
                  >
                    {isEn ? '+ New Shift' : '+ Shift Baru'}
                  </button>
                </div>
                {shifts.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`sp-btn ${selectedShiftId === s.id ? 'sp-btn-primary' : 'sp-btn-secondary'}`}
                    style={{ justifyContent: 'space-between' }}
                    onClick={() => {
                      setSelectedShiftId(s.id);
                      setShiftForm({
                        name: s.name,
                        startTime: s.startTime,
                        endTime: s.endTime,
                        gracePeriodMins: String(s.gracePeriodMins),
                      });
                    }}
                  >
                    <span>{s.name}</span>
                    <span className="tabular">
                      {s.startTime}-{s.endTime} (+{s.gracePeriodMins}m)
                    </span>
                  </button>
                ))}
              </div>

              <form
                className="sp-card"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setIsSavingShift(true);
                  try {
                    const payload = {
                      name: shiftForm.name.trim(),
                      startTime: shiftForm.startTime.trim(),
                      endTime: shiftForm.endTime.trim(),
                      gracePeriodMins: Number(shiftForm.gracePeriodMins),
                    };
                    if (selectedShiftId) {
                      const res = await adminFetch<{ shift: ShiftRecord }>(
                        `/api/shifts/${selectedShiftId}`,
                        { method: 'PATCH', body: payload },
                      );
                      setShifts((prev) =>
                        prev.map((s) => (s.id === res.shift.id ? res.shift : s)),
                      );
                      showToast('success', isEn ? 'Shift updated.' : 'Shift diperbarui.');
                    } else {
                      const res = await adminFetch<{ shift: ShiftRecord }>('/api/shifts', {
                        method: 'POST',
                        body: payload,
                      });
                      setShifts((prev) => [...prev, res.shift]);
                      setSelectedShiftId(res.shift.id);
                      showToast('success', isEn ? 'Shift created.' : 'Shift baru ditambahkan.');
                    }
                  } catch (err) {
                    showToast(
                      'danger',
                      err instanceof Error ? err.message : 'Gagal menyimpan shift.',
                    );
                  } finally {
                    setIsSavingShift(false);
                  }
                }}
              >
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                  {selectedShiftId
                    ? isEn
                      ? 'Edit Shift'
                      : 'Ubah Shift'
                    : isEn
                      ? 'Create Shift'
                      : 'Buat Shift Baru'}
                </h2>
                <label className="sp-label">
                  <span>{isEn ? 'Shift Name' : 'Nama Shift'}</span>
                  <input
                    className="sp-input"
                    required
                    value={shiftForm.name}
                    onChange={(e) => setShiftForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder={isEn ? 'Regular Office' : 'Shift Pagi'}
                  />
                </label>
                <div className="sp-grid-2">
                  <label className="sp-label">
                    <span>{isEn ? 'Start (HH:mm)' : 'Masuk (HH:mm)'}</span>
                    <input
                      className="sp-input tabular"
                      required
                      value={shiftForm.startTime}
                      onChange={(e) =>
                        setShiftForm((f) => ({ ...f, startTime: e.target.value }))
                      }
                    />
                  </label>
                  <label className="sp-label">
                    <span>{isEn ? 'End (HH:mm)' : 'Pulang (HH:mm)'}</span>
                    <input
                      className="sp-input tabular"
                      required
                      value={shiftForm.endTime}
                      onChange={(e) =>
                        setShiftForm((f) => ({ ...f, endTime: e.target.value }))
                      }
                    />
                  </label>
                </div>
                <label className="sp-label">
                  <span>{isEn ? 'Grace Period (minutes)' : 'Toleransi Telat (menit)'}</span>
                  <input
                    className="sp-input tabular"
                    type="number"
                    min={0}
                    max={120}
                    value={shiftForm.gracePeriodMins}
                    onChange={(e) =>
                      setShiftForm((f) => ({ ...f, gracePeriodMins: e.target.value }))
                    }
                  />
                </label>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="submit" className="sp-btn sp-btn-primary" disabled={isSavingShift}>
                    {isSavingShift
                      ? isEn
                        ? 'Saving...'
                        : 'Menyimpan...'
                      : isEn
                        ? 'Save Shift'
                        : 'Simpan Shift'}
                  </button>
                  {selectedShiftId ? (
                    <button
                      type="button"
                      className="sp-btn sp-btn-danger"
                      onClick={() =>
                        setConfirmDelete({
                          title: isEn ? 'Delete Shift' : 'Hapus Shift',
                          message: isEn
                            ? `Delete shift "${shiftForm.name}"?`
                            : `Yakin ingin menghapus shift "${shiftForm.name}"?`,
                          onConfirm: async () => {
                            await adminFetch(`/api/shifts/${selectedShiftId}`, {
                              method: 'DELETE',
                            });
                            const next = shifts.filter((s) => s.id !== selectedShiftId);
                            setShifts(next);
                            setSelectedShiftId(next[0]?.id ?? null);
                            showToast('success', isEn ? 'Shift deleted.' : 'Shift dihapus.');
                          },
                        })
                      }
                    >
                      {isEn ? 'Delete' : 'Hapus'}
                    </button>
                  ) : null}
                </div>
              </form>
            </div>
          ) : null}

          {/* TAB 6: EMPLOYEES (ADMIN ONLY) */}
          {activeTab === 'EMPLOYEES' && isAdmin ? (
            <div className="sp-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <input
                  className="sp-input"
                  style={{ maxWidth: 320 }}
                  value={empSearch}
                  onChange={(e) => setEmpSearch(e.target.value)}
                  placeholder={
                    isEn ? 'Search name, email, or branch...' : 'Cari nama, email, atau cabang...'
                  }
                />
                <button
                  type="button"
                  className="sp-btn sp-btn-primary"
                  onClick={() => setShowCreateEmp(true)}
                >
                  {isEn ? '+ Add Employee' : '+ Tambah Karyawan'}
                </button>
              </div>

              <div className="sp-table-wrap">
                <table className="sp-table">
                  <thead>
                    <tr>
                      <th>{isEn ? 'Employee' : 'Karyawan'}</th>
                      <th>Role / Mode</th>
                      <th>{isEn ? 'Branch & Shift' : 'Cabang & Shift'}</th>
                      <th>{isEn ? 'Base Salary' : 'Gaji Pokok'}</th>
                      <th>{isEn ? 'Action' : 'Aksi'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEmployees.map((emp) => (
                      <tr key={emp.id}>
                        <td>
                          <div className="sp-cell-user">
                            <span className="sp-avatar">{getInitials(emp.fullName)}</span>
                            <div>
                              <div style={{ fontWeight: 700 }}>{emp.fullName}</div>
                              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                {emp.email}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="sp-badge sp-badge-neutral">{emp.role}</span>{' '}
                          <span
                            className={`sp-badge ${emp.isRemoteWorker ? 'sp-badge-warning' : 'sp-badge-success'}`}
                          >
                            {emp.isRemoteWorker ? 'Remote' : 'On-Site'}
                          </span>
                        </td>
                        <td>
                          <div>{emp.branch?.name ?? '-'}</div>
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                            {emp.shift
                              ? `${emp.shift.name} (${emp.shift.startTime}-${emp.shift.endTime})`
                              : 'Flexible'}
                          </div>
                        </td>
                        <td className="tabular" style={{ fontWeight: 700 }}>
                          Rp {(emp.baseSalary ?? 6500000).toLocaleString('id-ID')}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="sp-btn sp-btn-secondary"
                            style={{ minHeight: 36, padding: '0 12px', fontSize: 12 }}
                            onClick={() => {
                              setEditingEmp(emp);
                              setEmpPayroll({
                                baseSalary: String(emp.baseSalary ?? 6500000),
                                allowance: String(emp.attendanceAllowance ?? 500000),
                              });
                              setResetPw('');
                            }}
                          >
                            {isEn ? 'Manage' : 'Kelola'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
          {/* TAB 7: AUDIT LOG */}
          {activeTab === 'AUDIT' ? (
            <div className="sp-card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {(
                    [
                      ['ALL', isEn ? 'All Actions' : 'Semua Aktivitas'],
                      ['MANUAL_ATTENDANCE', isEn ? 'Manual Attendance' : 'Absen Manual'],
                      ['APPROVE_REQUEST', isEn ? 'Approved' : 'Setujui Izin'],
                      ['REJECT_REQUEST', isEn ? 'Rejected' : 'Tolak Izin'],
                      ['UPDATE_GEOFENCE', 'Geofence'],
                      ['RESET_PASSWORD', 'Reset Password'],
                      ['UPDATE_EMPLOYEE', isEn ? 'Employee Edit' : 'Edit Karyawan'],
                    ] as [string, string][]
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`sp-btn ${auditActionFilter === key ? 'sp-btn-primary' : 'sp-btn-secondary'}`}
                      style={{ minHeight: 36, padding: '0 12px', fontSize: 12 }}
                      onClick={() => setAuditActionFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <input
                  className="sp-input"
                  style={{ maxWidth: 260 }}
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder={
                    isEn ? 'Search actor or target...' : 'Cari pelaku atau target...'
                  }
                />
              </div>

              {isLoadingAudit ? (
                <SkeletonRows count={4} />
              ) : filteredAuditLogs.length === 0 ? (
                <div className="sp-empty">
                  <div className="sp-empty-title">
                    {isEn ? 'No Audit Activity Recorded Yet' : 'Belum Ada Aktivitas Audit Tercatat'}
                  </div>
                  <div className="sp-empty-desc">
                    {isEn
                      ? 'Sensitive admin actions such as geofence edits, approvals, password resets, and manual attendance will appear here automatically.'
                      : 'Tindakan penting seperti ubah geofence, persetujuan izin, reset password, dan absen manual akan tercatat otomatis di sini.'}
                  </div>
                </div>
              ) : (
                <div className="sp-table-wrap">
                  <table className="sp-table">
                    <thead>
                      <tr>
                        <th>{isEn ? 'Time' : 'Waktu'}</th>
                        <th>{isEn ? 'Actor' : 'Pelaku'}</th>
                        <th>{isEn ? 'Action' : 'Aksi'}</th>
                        <th>{isEn ? 'Target & Details' : 'Target & Detail'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAuditLogs.map((log) => {
                        const badgeCls = log.action.includes('DELETE') || log.action.includes('REJECT')
                          ? 'sp-badge-danger'
                          : log.action.includes('APPROVE')
                            ? 'sp-badge-success'
                            : 'sp-badge-warning';
                        return (
                          <tr key={log.id}>
                            <td className="tabular" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                              {new Date(log.createdAt).toLocaleString(
                                isEn ? 'en-US' : 'id-ID',
                              )}
                            </td>
                            <td>
                              <div style={{ fontWeight: 700 }}>{log.actorName}</div>
                              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                {log.actorRole}
                              </div>
                            </td>
                            <td>
                              <span className={`sp-badge ${badgeCls}`}>{log.action}</span>
                            </td>
                            <td>
                              <div style={{ fontWeight: 600 }}>{log.targetLabel}</div>
                              {log.details ? (
                                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                  {log.details}
                                </div>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}
        </main>
      </div>

      {/* MANUAL ATTENDANCE OVERRIDE MODAL */}
      {showManualModal ? (
        <div className="sp-modal-backdrop" onClick={() => setShowManualModal(false)}>
          <form
            role="dialog"
            aria-modal="true"
            className="sp-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!manualForm.userId) {
                showToast('danger', isEn ? 'Select an employee.' : 'Pilih karyawan.');
                return;
              }
              setIsSavingManual(true);
              try {
                await adminFetch('/api/attendance/manual', {
                  method: 'POST',
                  body: {
                    userId: manualForm.userId,
                    date: manualForm.date,
                    clockInTime: manualForm.clockInTime,
                    ...(manualForm.clockOutTime.trim()
                      ? { clockOutTime: manualForm.clockOutTime.trim() }
                      : {}),
                    status: manualForm.status,
                    lateMinutes:
                      manualForm.status === 'LATE'
                        ? Number(manualForm.lateMinutes) || 0
                        : 0,
                  },
                });
                setShowManualModal(false);
                await loadTeam();
                if (teamMode === 'MONTHLY') {
                  await loadMonthlyRecap(exportMonth);
                }
                showToast(
                  'success',
                  isEn
                    ? 'Manual attendance record saved.'
                    : 'Catatan presensi manual berhasil disimpan.',
                );
              } catch (err) {
                showToast(
                  'danger',
                  err instanceof Error
                    ? err.message
                    : 'Gagal menyimpan absensi manual.',
                );
              } finally {
                setIsSavingManual(false);
              }
            }}
          >
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
              {isEn ? 'Manual Attendance Entry / Override' : 'Input / Koreksi Absen Manual'}
            </h2>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
              {isEn
                ? 'Record or correct attendance for employees unable to clock in via phone.'
                : 'Catat atau koreksi absensi bagi karyawan yang mengalami kendala perangkat.'}
            </p>
            <label className="sp-label">
              <span>{isEn ? 'Employee' : 'Karyawan'}</span>
              <select
                className="sp-select"
                required
                value={manualForm.userId}
                onChange={(e) =>
                  setManualForm((f) => ({ ...f, userId: e.target.value }))
                }
              >
                <option value="">{isEn ? 'Select employee...' : 'Pilih karyawan...'}</option>
                {teamEntries.map((entry) => (
                  <option key={entry.user.id} value={entry.user.id}>
                    {entry.user.fullName} ({entry.user.branch?.name ?? 'Remote'})
                  </option>
                ))}
              </select>
            </label>
            <label className="sp-label">
              <span>{isEn ? 'Date' : 'Tanggal'}</span>
              <input
                className="sp-input tabular"
                type="date"
                required
                value={manualForm.date}
                onChange={(e) =>
                  setManualForm((f) => ({ ...f, date: e.target.value }))
                }
              />
            </label>
            <div className="sp-grid-2">
              <label className="sp-label">
                <span>{isEn ? 'Clock In (HH:mm)' : 'Jam Masuk (HH:mm)'}</span>
                <input
                  className="sp-input tabular"
                  required
                  value={manualForm.clockInTime}
                  onChange={(e) =>
                    setManualForm((f) => ({ ...f, clockInTime: e.target.value }))
                  }
                  placeholder="08:55"
                />
              </label>
              <label className="sp-label">
                <span>{isEn ? 'Clock Out (Optional)' : 'Jam Pulang (Opsional)'}</span>
                <input
                  className="sp-input tabular"
                  value={manualForm.clockOutTime}
                  onChange={(e) =>
                    setManualForm((f) => ({ ...f, clockOutTime: e.target.value }))
                  }
                  placeholder="17:05"
                />
              </label>
            </div>
            <div className="sp-grid-2">
              <label className="sp-label">
                <span>Status</span>
                <select
                  className="sp-select"
                  value={manualForm.status}
                  onChange={(e) =>
                    setManualForm((f) => ({
                      ...f,
                      status: e.target.value as 'ON_TIME' | 'LATE' | 'REMOTE',
                    }))
                  }
                >
                  <option value="ON_TIME">{isEn ? 'On Time' : 'Tepat Waktu'}</option>
                  <option value="LATE">{isEn ? 'Late' : 'Terlambat'}</option>
                  <option value="REMOTE">Remote</option>
                </select>
              </label>
              {manualForm.status === 'LATE' ? (
                <label className="sp-label">
                  <span>{isEn ? 'Late Minutes' : 'Menit Terlambat'}</span>
                  <input
                    className="sp-input tabular"
                    type="number"
                    min={0}
                    max={600}
                    value={manualForm.lateMinutes}
                    onChange={(e) =>
                      setManualForm((f) => ({ ...f, lateMinutes: e.target.value }))
                    }
                  />
                </label>
              ) : null}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="sp-btn sp-btn-secondary"
                style={{ flex: 1 }}
                onClick={() => setShowManualModal(false)}
              >
                {isEn ? 'Cancel' : 'Batal'}
              </button>
              <button
                type="submit"
                className="sp-btn sp-btn-primary"
                style={{ flex: 1 }}
                disabled={isSavingManual}
              >
                {isSavingManual
                  ? isEn
                    ? 'Saving...'
                    : 'Menyimpan...'
                  : isEn
                    ? 'Save Attendance'
                    : 'Simpan Absensi'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* PHOTO PREVIEW MODAL */}
      {photoEntry ? (
        <div className="sp-modal-backdrop" onClick={() => setPhotoEntry(null)}>
          <div
            role="dialog"
            aria-modal="true"
            className="sp-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
              {isEn ? 'Attendance Selfie' : 'Foto Presensi'}: {photoEntry.user.fullName}
            </h2>
            {photoEntry.attendance?.clockInPhotoUrl ? (
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Clock-In ({formatTime(photoEntry.attendance.clockInTime)})
                </div>
                <img
                  src={photoEntry.attendance.clockInPhotoUrl}
                  alt={`Clock-In ${photoEntry.user.fullName}`}
                  style={{ width: '100%', borderRadius: 12, maxHeight: 300, objectFit: 'cover' }}
                />
              </div>
            ) : null}
            {photoEntry.attendance?.clockOutPhotoUrl ? (
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Clock-Out ({formatTime(photoEntry.attendance.clockOutTime)})
                </div>
                <img
                  src={photoEntry.attendance.clockOutPhotoUrl}
                  alt={`Clock-Out ${photoEntry.user.fullName}`}
                  style={{ width: '100%', borderRadius: 12, maxHeight: 300, objectFit: 'cover' }}
                />
              </div>
            ) : null}
            <button
              type="button"
              className="sp-btn sp-btn-primary"
              onClick={() => setPhotoEntry(null)}
            >
              {isEn ? 'Close' : 'Tutup'}
            </button>
          </div>
        </div>
      ) : null}

      {/* REJECT REASON MODAL */}
      {rejectTarget ? (
        <div className="sp-modal-backdrop" onClick={() => setRejectTarget(null)}>
          <div
            role="dialog"
            aria-modal="true"
            className="sp-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
              {isEn ? 'Reject Request' : 'Tolak Pengajuan'}
            </h2>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
              {rejectTarget.user?.fullName} | {rejectTarget.type} (
              {rejectTarget.startDate.slice(0, 10)})
            </p>
            <label className="sp-label">
              <span>
                {isEn
                  ? 'Supervisor Note (Optional)'
                  : 'Catatan Supervisor / Alasan Penolakan (Opsional)'}
              </span>
              <textarea
                className="sp-textarea"
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder={
                  isEn
                    ? 'Explain the reason for rejection...'
                    : 'Jelaskan alasan penolakan...'
                }
              />
            </label>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="sp-btn sp-btn-secondary"
                style={{ flex: 1 }}
                onClick={() => setRejectTarget(null)}
              >
                {isEn ? 'Cancel' : 'Batal'}
              </button>
              <button
                type="button"
                className="sp-btn sp-btn-danger"
                style={{ flex: 1 }}
                disabled={reviewingId === rejectTarget.id}
                onClick={() => void handleReview(rejectTarget.id, 'REJECTED', rejectNote)}
              >
                {isEn ? 'Confirm Reject' : 'Konfirmasi Tolak'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* CREATE BRANCH MODAL */}
      {showCreateBranch ? (
        <div className="sp-modal-backdrop" onClick={() => setShowCreateBranch(false)}>
          <form
            role="dialog"
            aria-modal="true"
            className="sp-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await adminFetch<{ branch: BranchRecord }>('/api/branches', {
                  method: 'POST',
                  body: {
                    name: newBranch.name.trim(),
                    address: newBranch.address.trim(),
                    latitude: Number(newBranch.latitude),
                    longitude: Number(newBranch.longitude),
                    radiusMeters: Number(newBranch.radiusMeters),
                  },
                });
                setBranches((prev) => [...prev, res.branch]);
                applyBranchForm(res.branch);
                setShowCreateBranch(false);
                showToast('success', isEn ? 'Branch created.' : 'Cabang baru dibuat.');
              } catch (err) {
                showToast(
                  'danger',
                  err instanceof Error ? err.message : 'Gagal membuat cabang.',
                );
              }
            }}
          >
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
              {isEn ? 'Add New Branch' : 'Tambah Cabang Baru'}
            </h2>
            <label className="sp-label">
              <span>{isEn ? 'Branch Name' : 'Nama Cabang'}</span>
              <input
                className="sp-input"
                required
                value={newBranch.name}
                onChange={(e) => setNewBranch((b) => ({ ...b, name: e.target.value }))}
              />
            </label>
            <label className="sp-label">
              <span>{isEn ? 'Address' : 'Alamat'}</span>
              <input
                className="sp-input"
                required
                value={newBranch.address}
                onChange={(e) => setNewBranch((b) => ({ ...b, address: e.target.value }))}
              />
            </label>
            <div className="sp-grid-2">
              <label className="sp-label">
                <span>Latitude</span>
                <input
                  className="sp-input tabular"
                  required
                  value={newBranch.latitude}
                  onChange={(e) => setNewBranch((b) => ({ ...b, latitude: e.target.value }))}
                />
              </label>
              <label className="sp-label">
                <span>Longitude</span>
                <input
                  className="sp-input tabular"
                  required
                  value={newBranch.longitude}
                  onChange={(e) => setNewBranch((b) => ({ ...b, longitude: e.target.value }))}
                />
              </label>
            </div>
            <label className="sp-label">
              <span>{isEn ? 'Radius (30m - 500m)' : 'Radius (30m - 500m)'}</span>
              <input
                className="sp-input tabular"
                type="number"
                min={30}
                max={500}
                value={newBranch.radiusMeters}
                onChange={(e) =>
                  setNewBranch((b) => ({ ...b, radiusMeters: e.target.value }))
                }
              />
            </label>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="sp-btn sp-btn-secondary"
                style={{ flex: 1 }}
                onClick={() => setShowCreateBranch(false)}
              >
                {isEn ? 'Cancel' : 'Batal'}
              </button>
              <button type="submit" className="sp-btn sp-btn-primary" style={{ flex: 1 }}>
                {isEn ? 'Create Branch' : 'Simpan Cabang'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* CREATE EMPLOYEE MODAL */}
      {showCreateEmp ? (
        <div className="sp-modal-backdrop" onClick={() => setShowCreateEmp(false)}>
          <form
            role="dialog"
            aria-modal="true"
            className="sp-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              setIsSavingEmp(true);
              try {
                const res = await adminFetch<{ employee: EmployeeRecord }>(
                  '/api/employees',
                  {
                    method: 'POST',
                    body: {
                      fullName: newEmp.fullName.trim(),
                      email: newEmp.email.trim().toLowerCase(),
                      password: newEmp.password,
                      role: newEmp.role,
                      isRemoteWorker: newEmp.isRemoteWorker,
                      branchId: newEmp.branchId || null,
                      shiftId: newEmp.shiftId || null,
                    },
                  },
                );
                setEmployees((prev) => [...prev, res.employee]);
                setShowCreateEmp(false);
                setNewEmp({
                  fullName: '',
                  email: '',
                  password: '',
                  role: 'EMPLOYEE',
                  isRemoteWorker: false,
                  branchId: '',
                  shiftId: '',
                });
                showToast('success', isEn ? 'Employee added.' : 'Karyawan ditambahkan.');
              } catch (err) {
                showToast(
                  'danger',
                  err instanceof Error ? err.message : 'Gagal menambah karyawan.',
                );
              } finally {
                setIsSavingEmp(false);
              }
            }}
          >
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
              {isEn ? 'Add New Employee' : 'Tambah Karyawan Baru'}
            </h2>
            <label className="sp-label">
              <span>{isEn ? 'Full Name' : 'Nama Lengkap'}</span>
              <input
                className="sp-input"
                required
                value={newEmp.fullName}
                onChange={(e) => setNewEmp((v) => ({ ...v, fullName: e.target.value }))}
              />
            </label>
            <label className="sp-label">
              <span>{isEn ? 'Work Email' : 'Email Kerja'}</span>
              <input
                className="sp-input"
                type="email"
                required
                value={newEmp.email}
                onChange={(e) => setNewEmp((v) => ({ ...v, email: e.target.value }))}
              />
            </label>
            <label className="sp-label">
              <span>{isEn ? 'Initial Password (min 8)' : 'Password Awal (min 8)'}</span>
              <input
                className="sp-input"
                type="password"
                required
                minLength={8}
                value={newEmp.password}
                onChange={(e) => setNewEmp((v) => ({ ...v, password: e.target.value }))}
              />
            </label>
            <div className="sp-grid-2">
              <label className="sp-label">
                <span>Role</span>
                <select
                  className="sp-select"
                  value={newEmp.role}
                  onChange={(e) =>
                    setNewEmp((v) => ({
                      ...v,
                      role: e.target.value as UserRole,
                    }))
                  }
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sp-label">
                <span>{isEn ? 'Work Mode' : 'Mode Tugas'}</span>
                <select
                  className="sp-select"
                  value={newEmp.isRemoteWorker ? 'REMOTE' : 'ONSITE'}
                  onChange={(e) =>
                    setNewEmp((v) => ({
                      ...v,
                      isRemoteWorker: e.target.value === 'REMOTE',
                    }))
                  }
                >
                  <option value="ONSITE">On-Site</option>
                  <option value="REMOTE">Remote</option>
                </select>
              </label>
            </div>
            <div className="sp-grid-2">
              <label className="sp-label">
                <span>{isEn ? 'Branch' : 'Cabang'}</span>
                <select
                  className="sp-select"
                  value={newEmp.branchId}
                  onChange={(e) => setNewEmp((v) => ({ ...v, branchId: e.target.value }))}
                >
                  <option value="">{isEn ? 'Unassigned' : 'Belum diatur'}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sp-label">
                <span>Shift</span>
                <select
                  className="sp-select"
                  value={newEmp.shiftId}
                  onChange={(e) => setNewEmp((v) => ({ ...v, shiftId: e.target.value }))}
                >
                  <option value="">{isEn ? 'Flexible' : 'Fleksibel'}</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.startTime}-{s.endTime})
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="sp-btn sp-btn-secondary"
                style={{ flex: 1 }}
                onClick={() => setShowCreateEmp(false)}
              >
                {isEn ? 'Cancel' : 'Batal'}
              </button>
              <button
                type="submit"
                className="sp-btn sp-btn-primary"
                style={{ flex: 1 }}
                disabled={isSavingEmp}
              >
                {isEn ? 'Create Employee' : 'Simpan Karyawan'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* EDIT EMPLOYEE MODAL */}
      {editingEmp ? (
        <div className="sp-modal-backdrop" onClick={() => setEditingEmp(null)}>
          <div
            role="dialog"
            aria-modal="true"
            className="sp-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
              {editingEmp.fullName}
            </h2>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {editingEmp.email}
            </div>

            <div className="sp-grid-2">
              <label className="sp-label">
                <span>{isEn ? 'Branch' : 'Cabang'}</span>
                <select
                  className="sp-select"
                  value={editingEmp.branchId ?? ''}
                  onChange={async (e) => {
                    const branchId = e.target.value || null;
                    const res = await adminFetch<{ employee: EmployeeRecord }>(
                      `/api/employees/${editingEmp.id}`,
                      { method: 'PATCH', body: { branchId } },
                    );
                    setEmployees((prev) =>
                      prev.map((x) => (x.id === res.employee.id ? res.employee : x)),
                    );
                    setEditingEmp(res.employee);
                    showToast('success', isEn ? 'Branch updated.' : 'Cabang diperbarui.');
                  }}
                >
                  <option value="">{isEn ? 'Unassigned' : 'Belum diatur'}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="sp-label">
                <span>Shift</span>
                <select
                  className="sp-select"
                  value={editingEmp.shiftId ?? ''}
                  onChange={async (e) => {
                    const shiftId = e.target.value || null;
                    const res = await adminFetch<{ employee: EmployeeRecord }>(
                      `/api/employees/${editingEmp.id}`,
                      { method: 'PATCH', body: { shiftId } },
                    );
                    setEmployees((prev) =>
                      prev.map((x) => (x.id === res.employee.id ? res.employee : x)),
                    );
                    setEditingEmp(res.employee);
                    showToast('success', isEn ? 'Shift updated.' : 'Shift diperbarui.');
                  }}
                >
                  <option value="">{isEn ? 'Flexible' : 'Fleksibel'}</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.startTime}-{s.endTime})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="sp-grid-2">
              <label className="sp-label">
                <span>Role</span>
                <select
                  className="sp-select"
                  value={editingEmp.role}
                  onChange={async (e) => {
                    const role = e.target.value as UserRole;
                    const res = await adminFetch<{ employee: EmployeeRecord }>(
                      `/api/employees/${editingEmp.id}`,
                      { method: 'PATCH', body: { role } },
                    );
                    setEmployees((prev) =>
                      prev.map((x) => (x.id === res.employee.id ? res.employee : x)),
                    );
                    setEditingEmp(res.employee);
                    showToast('success', isEn ? 'Role updated.' : 'Role diperbarui.');
                  }}
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sp-label">
                <span>{isEn ? 'Work Mode' : 'Mode Tugas'}</span>
                <select
                  className="sp-select"
                  value={editingEmp.isRemoteWorker ? 'REMOTE' : 'ONSITE'}
                  onChange={async (e) => {
                    const isRemoteWorker = e.target.value === 'REMOTE';
                    const res = await adminFetch<{ employee: EmployeeRecord }>(
                      `/api/employees/${editingEmp.id}`,
                      { method: 'PATCH', body: { isRemoteWorker } },
                    );
                    setEmployees((prev) =>
                      prev.map((x) => (x.id === res.employee.id ? res.employee : x)),
                    );
                    setEditingEmp(res.employee);
                    showToast('success', isEn ? 'Work mode updated.' : 'Mode tugas diperbarui.');
                  }}
                >
                  <option value="ONSITE">On-Site</option>
                  <option value="REMOTE">Remote</option>
                </select>
              </label>
            </div>

            <div className="sp-grid-2">
              <label className="sp-label">
                <span>{isEn ? 'Base Salary (IDR)' : 'Gaji Pokok (IDR)'}</span>
                <input
                  className="sp-input tabular"
                  type="number"
                  value={empPayroll.baseSalary}
                  onChange={(e) =>
                    setEmpPayroll((p) => ({ ...p, baseSalary: e.target.value }))
                  }
                />
              </label>
              <label className="sp-label">
                <span>{isEn ? 'Allowance (IDR)' : 'Tunjangan (IDR)'}</span>
                <input
                  className="sp-input tabular"
                  type="number"
                  value={empPayroll.allowance}
                  onChange={(e) =>
                    setEmpPayroll((p) => ({ ...p, allowance: e.target.value }))
                  }
                />
              </label>
            </div>
            <button
              type="button"
              className="sp-btn sp-btn-secondary"
              onClick={async () => {
                const res = await adminFetch<{ employee: EmployeeRecord }>(
                  `/api/employees/${editingEmp.id}`,
                  {
                    method: 'PATCH',
                    body: {
                      baseSalary: Number(empPayroll.baseSalary),
                      attendanceAllowance: Number(empPayroll.allowance),
                    },
                  },
                );
                setEmployees((prev) =>
                  prev.map((x) => (x.id === res.employee.id ? res.employee : x)),
                );
                setEditingEmp(res.employee);
                showToast('success', isEn ? 'Payroll saved.' : 'Gaji berhasil diperbarui.');
              }}
            >
              {isEn ? 'Save Payroll' : 'Simpan Pengaturan Gaji'}
            </button>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label className="sp-label">
                <span>{isEn ? 'Reset Password (min 8 chars)' : 'Reset Password (min 8 karakter)'}</span>
                <input
                  className="sp-input"
                  type="password"
                  value={resetPw}
                  onChange={(e) => setResetPw(e.target.value)}
                  placeholder={isEn ? 'Temporary password' : 'Password sementara'}
                />
              </label>
              <button
                type="button"
                className="sp-btn sp-btn-secondary"
                onClick={async () => {
                  if (resetPw.trim().length < 8) {
                    showToast(
                      'danger',
                      isEn ? 'Password min 8 characters.' : 'Password minimal 8 karakter.',
                    );
                    return;
                  }
                  await adminFetch(`/api/employees/${editingEmp.id}`, {
                    method: 'PATCH',
                    body: { newPassword: resetPw.trim() },
                  });
                  setResetPw('');
                  showToast('success', isEn ? 'Password reset.' : 'Password berhasil direset.');
                }}
              >
                {isEn ? 'Reset Password' : 'Reset Password Karyawan'}
              </button>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              {editingEmp.id !== user.id ? (
                <button
                  type="button"
                  className="sp-btn sp-btn-danger"
                  style={{ flex: 1 }}
                  onClick={() =>
                    setConfirmDelete({
                      title: isEn ? 'Delete Employee' : 'Hapus Karyawan',
                      message: isEn
                        ? `Permanently delete employee "${editingEmp.fullName}"?`
                        : `Hapus permanen karyawan "${editingEmp.fullName}"?`,
                      onConfirm: async () => {
                        await adminFetch(`/api/employees/${editingEmp.id}`, {
                          method: 'DELETE',
                        });
                        setEmployees((prev) =>
                          prev.filter((x) => x.id !== editingEmp.id),
                        );
                        setEditingEmp(null);
                        showToast(
                          'success',
                          isEn ? 'Employee deleted.' : 'Karyawan dihapus.',
                        );
                      },
                    })
                  }
                >
                  {isEn ? 'Delete Employee' : 'Hapus Karyawan'}
                </button>
              ) : null}
              <button
                type="button"
                className="sp-btn sp-btn-primary"
                style={{ flex: 1 }}
                onClick={() => setEditingEmp(null)}
              >
                {isEn ? 'Done' : 'Selesai'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* CUSTOM CONFIRM DELETE MODAL */}
      {confirmDelete ? (
        <div
          className="sp-modal-backdrop"
          onClick={() => {
            if (!isConfirmingDelete) setConfirmDelete(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="sp-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
              {confirmDelete.title}
            </h2>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {confirmDelete.message}
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="sp-btn sp-btn-secondary"
                style={{ flex: 1 }}
                disabled={isConfirmingDelete}
                onClick={() => setConfirmDelete(null)}
              >
                {isEn ? 'Cancel' : 'Batal'}
              </button>
              <button
                type="button"
                className={`sp-btn ${confirmDelete.tone === 'primary' ? 'sp-btn-primary' : 'sp-btn-danger'}`}
                style={{ flex: 1 }}
                disabled={isConfirmingDelete}
                onClick={async () => {
                  setIsConfirmingDelete(true);
                  try {
                    await confirmDelete.onConfirm();
                    setConfirmDelete(null);
                  } catch (err) {
                    showToast(
                      'danger',
                      err instanceof Error ? err.message : 'Gagal memproses tindakan.',
                    );
                    setConfirmDelete(null);
                  } finally {
                    setIsConfirmingDelete(false);
                  }
                }}
              >
                {isConfirmingDelete
                  ? isEn
                    ? 'Processing...'
                    : 'Memproses...'
                  : confirmDelete.confirmLabel ?? (isEn ? 'Yes, Delete' : 'Ya, Hapus')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
