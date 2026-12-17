import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import {
  AppButton,
  AppTextInput,
  InitialAvatar,
  StateNotice,
  StatusBadge,
} from '@/components/AppPrimitives';
import { BranchMapCanvas } from '@/components/BranchMapCanvas';
import { AnnouncementsSection } from '@/components/admin/AnnouncementsSection';
import { ApprovalsSection } from '@/components/admin/ApprovalsSection';
import {
  TeamMonitorSection,
  type TeamStatusFilter,
  type TeamViewMode,
} from '@/components/admin/TeamMonitorSection';
import {
  createEmployee,
  createShift,
  deleteEmployee,
  deleteShift,
  fetchEmployees,
  fetchShifts,
  updateEmployeeAssignment,
  updateShift,
  type EmployeeRecord,
  type ShiftRecord,
} from '@/services/adminService';
import {
  createAnnouncement,
  deleteAnnouncement,
  fetchAnnouncements,
  type AnnouncementRecord,
} from '@/services/announcementService';
import {
  downloadMonthlyAttendanceCsv,
  fetchMonthlyTeamRecap,
  fetchTeamMonitor,
} from '@/services/attendanceService';
import {
  createBranch,
  deleteBranch,
  fetchBranches,
  updateBranchGeofence,
  type BranchRecord,
} from '@/services/branchService';
import {
  fetchLeaveRequests,
  reviewLeaveRequest,
} from '@/services/requestService';
import { useAuthStore } from '@/stores/authStore';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';
import type { UserRole } from '@/types/auth';
import type {
  MonthlyTeamRecapEntry,
  TeamMonitorEntry,
} from '@/types/attendance';
import type { LeaveRequestRecord } from '@/types/request';
import { formatTimeHHmm, toYearMonthKey } from '@/utils/date';

type AdminSection =
  | 'TEAM'
  | 'APPROVALS'
  | 'ANNOUNCEMENTS'
  | 'BRANCHES'
  | 'SHIFTS'
  | 'EMPLOYEES';

function shiftYearMonth(yearMonth: string, delta: number): string {
  const [yStr, mStr] = yearMonth.split('-');
  const target = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}`;
}

const ALL_ROLES: UserRole[] = [
  'EMPLOYEE',
  'STAFF',
  'INTERN',
  'SUPERVISOR',
  'MANAGER',
  'HR',
  'ADMIN',
];

const RADIUS_PRESETS = [50, 80, 100, 150, 250, 500] as const;

export default function ManagerControlScreen() {
  const router = useRouter();
  const palette = useThemeStore((state) => state.palette);
  const isEn = useLanguageStore((state) => state.language) === 'en';
  const user = useAuthStore((state) => state.user);
  const updateCachedBranch = useAuthStore((state) => state.updateCachedBranch);

  const [activeSection, setActiveSection] = useState<AdminSection>('TEAM');

  // Team Monitor & CSV state
  const [teamViewMode, setTeamViewMode] = useState<TeamViewMode>('TODAY');
  const [teamDate, setTeamDate] = useState<string>('');
  const [teamEntries, setTeamEntries] = useState<TeamMonitorEntry[]>([]);
  const [monthlyRecap, setMonthlyRecap] = useState<MonthlyTeamRecapEntry[]>([]);
  const [isLoadingMonthlyRecap, setIsLoadingMonthlyRecap] = useState(false);
  const [monthlyRecapError, setMonthlyRecapError] = useState<string | null>(null);
  const [teamStatusFilter, setTeamStatusFilter] =
    useState<TeamStatusFilter>('ALL');
  const [teamSearch, setTeamSearch] = useState('');
  const [exportMonth, setExportMonth] = useState(() => toYearMonthKey());
  const [refreshing, setRefreshing] = useState(false);
  const [isLoadingTeam, setIsLoadingTeam] = useState(true);
  const [teamError, setTeamError] = useState<string | null>(null);
  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  const [photoPreviewEntry, setPhotoPreviewEntry] =
    useState<TeamMonitorEntry | null>(null);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    kind: 'EMPLOYEE' | 'SHIFT' | 'BRANCH' | 'ANNOUNCEMENT';
    id: string;
    label: string;
  } | null>(null);
  const [isDeletingTarget, setIsDeletingTarget] = useState(false);

  // Announcements state
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [isLoadingAnnouncements, setIsLoadingAnnouncements] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [isPostingAnn, setIsPostingAnn] = useState(false);
  const [annFeedback, setAnnFeedback] = useState<string | null>(null);

  // Approvals state
  const [requests, setRequests] = useState<LeaveRequestRecord[]>([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(false);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  // Branch Geofence state
  const [branches, setBranches] = useState<BranchRecord[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [radiusInput, setRadiusInput] = useState(100);
  const [isLoadingBranches, setIsLoadingBranches] = useState(false);
  const [branchError, setBranchError] = useState<string | null>(null);
  const [branchSavedMessage, setBranchSavedMessage] = useState<string | null>(
    null,
  );
  const [isSavingBranch, setIsSavingBranch] = useState(false);
  const [isSnappingGps, setIsSnappingGps] = useState(false);
  const [showCreateBranchModal, setShowCreateBranchModal] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchAddress, setNewBranchAddress] = useState('');
  const [newBranchLat, setNewBranchLat] = useState('-6.200000');
  const [newBranchLng, setNewBranchLng] = useState('106.816666');
  const [newBranchRadius, setNewBranchRadius] = useState('100');
  const [isCreatingBranch, setIsCreatingBranch] = useState(false);
  const [createBranchError, setCreateBranchError] = useState<string | null>(null);

  // Shifts & Working Hours state (ADMIN only)
  const [shifts, setShifts] = useState<ShiftRecord[]>([]);
  const [selectedShiftId, setSelectedShiftId] = useState<string | null>(null);
  const [shiftNameInput, setShiftNameInput] = useState('');
  const [shiftStartInput, setShiftStartInput] = useState('09:00');
  const [shiftEndInput, setShiftEndInput] = useState('17:00');
  const [shiftGraceInput, setShiftGraceInput] = useState('15');
  const [isLoadingShifts, setIsLoadingShifts] = useState(false);
  const [shiftFeedback, setShiftFeedback] = useState<string | null>(null);
  const [isSavingShift, setIsSavingShift] = useState(false);

  // Employees Assignment state (ADMIN only)
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [isLoadingEmployees, setIsLoadingEmployees] = useState(false);
  const [savingEmployeeId, setSavingEmployeeId] = useState<string | null>(null);
  const [employeeFeedback, setEmployeeFeedback] = useState<string | null>(null);
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [editingEmployee, setEditingEmployee] = useState<EmployeeRecord | null>(
    null,
  );
  const [editBaseSalary, setEditBaseSalary] = useState('');
  const [editAllowance, setEditAllowance] = useState('');
  const [resetEmpPassword, setResetEmpPassword] = useState('');
  const [resetPwFeedback, setResetPwFeedback] = useState<string | null>(null);
  const [showCreateEmployeeModal, setShowCreateEmployeeModal] = useState(false);
  const [newEmpName, setNewEmpName] = useState('');
  const [newEmpEmail, setNewEmpEmail] = useState('');
  const [newEmpPassword, setNewEmpPassword] = useState('');
  const [newEmpRole, setNewEmpRole] = useState<UserRole>('EMPLOYEE');
  const [newEmpRemote, setNewEmpRemote] = useState(false);
  const [newEmpBranchId, setNewEmpBranchId] = useState<string | null>(null);
  const [newEmpShiftId, setNewEmpShiftId] = useState<string | null>(null);
  const [isCreatingEmployee, setIsCreatingEmployee] = useState(false);
  const [createEmpError, setCreateEmpError] = useState<string | null>(null);

  const isAdmin = user?.role === 'ADMIN' || user?.role === 'HR';
  const isAuthorized =
    isAdmin || user?.role === 'MANAGER' || user?.role === 'SUPERVISOR';

  const loadTeamMonitor = useCallback(async () => {
    setIsLoadingTeam(true);
    setTeamError(null);
    try {
      const res = await fetchTeamMonitor();
      setTeamDate(res.date);
      setTeamEntries(res.team);
    } catch (err) {
      setTeamError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to load today's team attendance."
            : 'Gagal memuat status kehadiran tim hari ini.',
      );
    } finally {
      setIsLoadingTeam(false);
    }
  }, [isEn]);

  const loadMonthlyTeamRecap = useCallback(
    async (monthKey: string) => {
      setIsLoadingMonthlyRecap(true);
      setMonthlyRecapError(null);
      try {
        const res = await fetchMonthlyTeamRecap(monthKey);
        setMonthlyRecap(res.summary);
      } catch (err) {
        setMonthlyRecapError(
          err instanceof Error
            ? err.message
            : isEn
              ? 'Failed to load monthly team recap.'
              : 'Gagal memuat rekap kehadiran bulanan tim.',
        );
      } finally {
        setIsLoadingMonthlyRecap(false);
      }
    },
    [isEn],
  );

  const loadApprovalRequests = useCallback(async () => {
    setIsLoadingRequests(true);
    setRequestsError(null);
    try {
      const res = await fetchLeaveRequests();
      setRequests(res.requests);
    } catch (err) {
      setRequestsError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to load employee requests.'
            : 'Gagal memuat daftar pengajuan karyawan.',
      );
    } finally {
      setIsLoadingRequests(false);
    }
  }, [isEn]);

  const applySelectedBranchForm = useCallback((branch: BranchRecord) => {
    setSelectedBranchId(branch.id);
    setLatInput(String(branch.latitude));
    setLngInput(String(branch.longitude));
    setRadiusInput(branch.radiusMeters);
    setBranchSavedMessage(null);
    setBranchError(null);
  }, []);

  const loadBranchesData = useCallback(async () => {
    setIsLoadingBranches(true);
    setBranchError(null);
    try {
      const res = await fetchBranches();
      setBranches(res.branches);
      const first = res.branches[0];
      if (first) {
        applySelectedBranchForm(first);
      }
    } catch (err) {
      setBranchError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to load branch configuration.'
            : 'Gagal memuat konfigurasi cabang.',
      );
    } finally {
      setIsLoadingBranches(false);
    }
  }, [applySelectedBranchForm, isEn]);

  const loadShiftsData = useCallback(async () => {
    setIsLoadingShifts(true);
    setShiftFeedback(null);
    try {
      const list = await fetchShifts();
      setShifts(list);
      if (list[0]) {
        setSelectedShiftId(list[0].id);
        setShiftNameInput(list[0].name);
        setShiftStartInput(list[0].startTime);
        setShiftEndInput(list[0].endTime);
        setShiftGraceInput(String(list[0].gracePeriodMins));
      }
    } catch (err) {
      setShiftFeedback(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to load shifts.'
            : 'Gagal memuat daftar shift.',
      );
    } finally {
      setIsLoadingShifts(false);
    }
  }, [isEn]);

  const loadEmployeesData = useCallback(async () => {
    setIsLoadingEmployees(true);
    setEmployeeFeedback(null);
    try {
      const [empList, branchRes, shiftList] = await Promise.all([
        fetchEmployees(),
        fetchBranches(),
        fetchShifts(),
      ]);
      setEmployees(empList);
      setBranches(branchRes.branches);
      setShifts(shiftList);
    } catch (err) {
      setEmployeeFeedback(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to load employee data.'
            : 'Gagal memuat data karyawan.',
      );
    } finally {
      setIsLoadingEmployees(false);
    }
  }, [isEn]);

  const loadAnnouncementsData = useCallback(async () => {
    setIsLoadingAnnouncements(true);
    setAnnFeedback(null);
    try {
      const list = await fetchAnnouncements();
      setAnnouncements(list);
    } catch (err) {
      setAnnFeedback(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to load announcements.'
            : 'Gagal memuat pengumuman.',
      );
    } finally {
      setIsLoadingAnnouncements(false);
    }
  }, [isEn]);

  // Preload approval queue once on mount so the Approvals tab shows the live pending count badge.
  useEffect(() => {
    if (isAuthorized) {
      void loadApprovalRequests();
    }
  }, [isAuthorized, loadApprovalRequests]);

  useEffect(() => {
    if (!isAuthorized) {
      return;
    }
    if (activeSection === 'TEAM') {
      void loadTeamMonitor();
    } else if (activeSection === 'APPROVALS') {
      void loadApprovalRequests();
    } else if (activeSection === 'ANNOUNCEMENTS') {
      void loadAnnouncementsData();
    } else if (activeSection === 'BRANCHES') {
      void loadBranchesData();
    } else if (activeSection === 'SHIFTS' && isAdmin) {
      void loadShiftsData();
    } else if (activeSection === 'EMPLOYEES' && isAdmin) {
      void loadEmployeesData();
    }
  }, [
    isAuthorized,
    isAdmin,
    activeSection,
    loadTeamMonitor,
    loadApprovalRequests,
    loadAnnouncementsData,
    loadBranchesData,
    loadShiftsData,
    loadEmployeesData,
  ]);

  // Fetch monthly team recap whenever Monthly view is active or exportMonth changes.
  useEffect(() => {
    if (isAuthorized && activeSection === 'TEAM' && teamViewMode === 'MONTHLY') {
      void loadMonthlyTeamRecap(exportMonth);
    }
  }, [isAuthorized, activeSection, teamViewMode, exportMonth, loadMonthlyTeamRecap]);

  const onRefreshActiveTab = useCallback(async () => {
    if (!isAuthorized) return;
    setRefreshing(true);
    try {
      if (activeSection === 'TEAM') {
        await Promise.all([loadTeamMonitor(), loadApprovalRequests()]);
      } else if (activeSection === 'APPROVALS') {
        await loadApprovalRequests();
      } else if (activeSection === 'ANNOUNCEMENTS') {
        await loadAnnouncementsData();
      } else if (activeSection === 'BRANCHES') {
        await loadBranchesData();
      } else if (activeSection === 'SHIFTS' && isAdmin) {
        await loadShiftsData();
      } else if (activeSection === 'EMPLOYEES' && isAdmin) {
        await loadEmployeesData();
      }
    } finally {
      setRefreshing(false);
    }
  }, [
    isAuthorized,
    isAdmin,
    activeSection,
    loadTeamMonitor,
    loadApprovalRequests,
    loadAnnouncementsData,
    loadBranchesData,
    loadShiftsData,
    loadEmployeesData,
  ]);

  const filteredTeamEntries = useMemo(() => {
    const query = teamSearch.trim().toLowerCase();
    return teamEntries.filter((entry) => {
      if (teamStatusFilter === 'PRESENT') {
        if (entry.monitorStatus !== 'PRESENT' && entry.monitorStatus !== 'REMOTE') {
          return false;
        }
      } else if (teamStatusFilter !== 'ALL') {
        if (entry.monitorStatus !== teamStatusFilter) {
          return false;
        }
      }
      if (!query) return true;
      const nameMatch = entry.user.fullName.toLowerCase().includes(query);
      const branchMatch = (entry.user.branch?.name ?? '')
        .toLowerCase()
        .includes(query);
      return nameMatch || branchMatch;
    });
  }, [teamEntries, teamStatusFilter, teamSearch]);

  if (!isAuthorized) {
    return (
      <View style={[styles.guardWrap, { backgroundColor: palette.bg }]}>
        <StateNotice
          kind="error"
          title={
            isEn ? 'Supervisor Access Only' : 'Akses Terbatas untuk Supervisor'
          }
          description={
            isEn
              ? 'Team Management is only available for Manager or Admin roles.'
              : 'Halaman Kelola Tim hanya tersedia untuk pengguna dengan peran Manager atau Admin.'
          }
          actionLabel={isEn ? 'Back to Home' : 'Kembali ke Presensi'}
          onAction={() => router.replace('/')}
        />
      </View>
    );
  }

  const handleExportCsv = async () => {
    setIsExportingCsv(true);
    setExportFeedback(null);
    const monthKey = exportMonth;

    try {
      const csvText = await downloadMonthlyAttendanceCsv(monthKey);

      if (Platform.OS === 'web') {
        const doc = (globalThis as unknown as { document?: Document }).document;
        if (doc) {
          const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const link = doc.createElement('a');
          link.href = url;
          link.setAttribute('download', `shiftpulse-rekap-${monthKey}.csv`);
          doc.body.appendChild(link);
          link.click();
          doc.body.removeChild(link);
          URL.revokeObjectURL(url);
        }
        setExportFeedback(
          isEn
            ? `File shiftpulse-rekap-${monthKey}.csv downloaded successfully.`
            : `File shiftpulse-rekap-${monthKey}.csv berhasil diunduh.`,
        );
      } else {
        await Share.share({
          title: isEn
            ? `ShiftPulse Attendance Summary ${monthKey}`
            : `Rekap Kehadiran ShiftPulse ${monthKey}`,
          message: csvText,
        });
        setExportFeedback(
          isEn
            ? `CSV report for ${monthKey} is ready to share.`
            : `Rekap CSV periode ${monthKey} siap dibagikan.`,
        );
      }
    } catch (err) {
      setTeamError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to export CSV report.'
            : 'Gagal mengekspor laporan CSV.',
      );
    } finally {
      setIsExportingCsv(false);
    }
  };

  const handleReviewDecision = async (
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
    reviewNote?: string,
  ) => {
    setReviewingId(requestId);
    setRequestsError(null);
    try {
      const { request } = await reviewLeaveRequest(
        requestId,
        decision,
        reviewNote,
      );
      setRequests((prev) =>
        prev.map((item) =>
          item.id === request.id
            ? { ...item, status: request.status, reason: request.reason }
            : item,
        ),
      );
    } catch (err) {
      setRequestsError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to save approval decision.'
            : 'Gagal menyimpan keputusan persetujuan.',
      );
    } finally {
      setReviewingId(null);
    }
  };

  const handlePublishAnnouncement = async () => {
    setAnnFeedback(null);
    if (annTitle.trim().length < 3 || annBody.trim().length < 5) {
      setAnnFeedback(
        isEn
          ? 'Title (min. 3 chars) and message (min. 5 chars) are required.'
          : 'Judul (min. 3 huruf) dan isi (min. 5 huruf) wajib diisi.',
      );
      return;
    }
    setIsPostingAnn(true);
    try {
      const created = await createAnnouncement({
        title: annTitle.trim(),
        body: annBody.trim(),
      });
      setAnnouncements((prev) => [created, ...prev]);
      setAnnTitle('');
      setAnnBody('');
      setAnnFeedback(
        isEn ? 'Announcement published.' : 'Pengumuman berhasil dipublikasikan.',
      );
    } catch (err) {
      setAnnFeedback(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to publish announcement.'
            : 'Gagal mempublikasikan pengumuman.',
      );
    } finally {
      setIsPostingAnn(false);
    }
  };

  const handleSnapToCurrentGps = async () => {
    setIsSnappingGps(true);
    setBranchError(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== Location.PermissionStatus.GRANTED) {
        setBranchError(
          isEn
            ? 'Location permission denied by device.'
            : 'Izin lokasi ditolak oleh perangkat.',
        );
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setLatInput(pos.coords.latitude.toFixed(6));
      setLngInput(pos.coords.longitude.toFixed(6));
    } catch (err) {
      setBranchError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to capture current GPS location.'
            : 'Gagal mengambil titik GPS saat ini.',
      );
    } finally {
      setIsSnappingGps(false);
    }
  };

  const handleSaveBranchGeofence = async () => {
    if (!selectedBranchId) {
      return;
    }
    setBranchError(null);
    setBranchSavedMessage(null);

    const parsedLat = Number(latInput);
    const parsedLng = Number(lngInput);
    if (
      Number.isNaN(parsedLat) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      Number.isNaN(parsedLng) ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      setBranchError(
        isEn
          ? 'Enter valid Latitude (-90 to 90) and Longitude (-180 to 180) values.'
          : 'Masukkan nilai Latitude (-90 s.d. 90) dan Longitude (-180 s.d. 180) yang valid.',
      );
      return;
    }

    const clampedRadius = Math.min(Math.max(Math.round(radiusInput), 30), 500);

    setIsSavingBranch(true);
    try {
      const { branch } = await updateBranchGeofence(selectedBranchId, {
        latitude: parsedLat,
        longitude: parsedLng,
        radiusMeters: clampedRadius,
      });

      setBranches((prev) =>
        prev.map((b) => (b.id === branch.id ? branch : b)),
      );
      await updateCachedBranch(branch);
      setRadiusInput(branch.radiusMeters);
      setBranchSavedMessage(
        isEn
          ? `${branch.name} geofence updated to ${branch.radiusMeters}m radius.`
          : `Geofence ${branch.name} diperbarui ke radius ${branch.radiusMeters}m.`,
      );
    } catch (err) {
      setBranchError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to update branch geofence.'
            : 'Gagal memperbarui geofence cabang.',
      );
    } finally {
      setIsSavingBranch(false);
    }
  };

  const selectedBranch =
    branches.find((b) => b.id === selectedBranchId) ?? null;
  const pendingRequests = requests.filter((r) => r.status === 'PENDING');
  const reviewedRequests = requests.filter((r) => r.status !== 'PENDING');

  const presentCount = teamEntries.filter(
    (e) => e.monitorStatus === 'PRESENT' || e.monitorStatus === 'REMOTE',
  ).length;
  const lateCount = teamEntries.filter(
    (e) => e.monitorStatus === 'LATE',
  ).length;
  const leaveCount = teamEntries.filter(
    (e) => e.monitorStatus === 'ON_LEAVE',
  ).length;
  const absentCount = teamEntries.filter(
    (e) => e.monitorStatus === 'ABSENT',
  ).length;

  const webCursor =
    Platform.OS === 'web'
      ? ({ cursor: 'pointer' } as unknown as ViewStyle)
      : undefined;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.flex, { backgroundColor: palette.bg }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefreshActiveTab}
            tintColor={palette.accent}
            colors={[palette.accent]}
          />
        }
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="tablist"
          contentContainerStyle={styles.tabSwitcherContent}
          style={[
            styles.tabSwitcher,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          {(
            [
              { id: 'TEAM', label: isEn ? 'Team Monitor' : 'Monitor Tim' },
              {
                id: 'APPROVALS',
                label:
                  pendingRequests.length > 0
                    ? `${isEn ? 'Approvals' : 'Persetujuan'} (${pendingRequests.length})`
                    : isEn
                      ? 'Approvals'
                      : 'Persetujuan',
              },
              { id: 'ANNOUNCEMENTS', label: isEn ? 'Info' : 'Pengumuman' },
              { id: 'BRANCHES', label: isEn ? 'Branches' : 'Geofence Cabang' },
              ...(isAdmin
                ? ([
                    { id: 'SHIFTS', label: isEn ? 'Shifts & Hours' : 'Jam & Shift' },
                    { id: 'EMPLOYEES', label: isEn ? 'Employees' : 'Karyawan' },
                  ] as const)
                : []),
            ] as const
          ).map((tab) => {
            const selected = activeSection === tab.id;
            return (
              <Pressable
                key={tab.id}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setActiveSection(tab.id)}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: selected
                      ? palette.accent
                      : palette.surfaceElevated,
                    borderColor: selected
                      ? palette.borderFocus
                      : palette.border,
                  },
                  webCursor,
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    {
                      color: selected
                        ? palette.accentText
                        : palette.textPrimary,
                    },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {activeSection === 'TEAM' ? (
          <TeamMonitorSection
            teamViewMode={teamViewMode}
            onChangeViewMode={setTeamViewMode}
            teamDate={teamDate}
            teamEntries={teamEntries}
            filteredTeamEntries={filteredTeamEntries}
            teamStatusFilter={teamStatusFilter}
            onChangeStatusFilter={setTeamStatusFilter}
            teamSearch={teamSearch}
            onChangeSearch={setTeamSearch}
            exportMonth={exportMonth}
            onStepExportMonth={(delta) =>
              setExportMonth((m) => shiftYearMonth(m, delta))
            }
            isExportingCsv={isExportingCsv}
            onExportCsv={() => {
              void handleExportCsv();
            }}
            exportFeedback={exportFeedback}
            isLoadingTeam={isLoadingTeam}
            teamError={teamError}
            onReloadTeam={() => {
              void loadTeamMonitor();
            }}
            onPreviewPhoto={setPhotoPreviewEntry}
            monthlyRecap={monthlyRecap}
            isLoadingMonthlyRecap={isLoadingMonthlyRecap}
            monthlyRecapError={monthlyRecapError}
            onReloadMonthlyRecap={() => {
              void loadMonthlyTeamRecap(exportMonth);
            }}
          />
        ) : null}

        {activeSection === 'APPROVALS' ? (
          <ApprovalsSection
            pendingRequests={pendingRequests}
            reviewedRequests={reviewedRequests}
            isLoadingRequests={isLoadingRequests}
            requestsError={requestsError}
            reviewingId={reviewingId}
            onReloadRequests={() => {
              void loadApprovalRequests();
            }}
            onReviewDecision={handleReviewDecision}
          />
        ) : null}

        {activeSection === 'ANNOUNCEMENTS' ? (
          <AnnouncementsSection
            announcements={announcements}
            isLoadingAnnouncements={isLoadingAnnouncements}
            annTitle={annTitle}
            onChangeTitle={setAnnTitle}
            annBody={annBody}
            onChangeBody={setAnnBody}
            isPostingAnn={isPostingAnn}
            annFeedback={annFeedback}
            onPublish={handlePublishAnnouncement}
            onRequestDelete={(ann) =>
              setConfirmDeleteTarget({
                kind: 'ANNOUNCEMENT',
                id: ann.id,
                label: ann.title,
              })
            }
          />
        ) : null}

        {activeSection === 'BRANCHES' ? (
          <View style={styles.sectionWrap}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: palette.textPrimary, flex: 1 }]}>
                {isEn
                  ? 'Branch Geofence Coordinates & Radius'
                  : 'Konfigurasi Titik & Radius Geofence Cabang'}
              </Text>
              <AppButton
                label={isEn ? '+ Add Branch' : '+ Tambah Cabang'}
                variant="primary"
                onPress={() => {
                  setNewBranchName('');
                  setNewBranchAddress('');
                  setNewBranchLat('-6.200000');
                  setNewBranchLng('106.816666');
                  setNewBranchRadius('100');
                  setCreateBranchError(null);
                  setShowCreateBranchModal(true);
                }}
              />
            </View>

            {isLoadingBranches ? (
              <StateNotice
                kind="loading"
                title={isEn ? 'Loading Branches' : 'Memuat Daftar Cabang'}
                description={
                  isEn
                    ? 'Fetching branch coordinates and active geofence radii...'
                    : 'Mengambil titik koordinat kantor dan radius geofence aktif...'
                }
              />
            ) : branches.length === 0 ? (
              <StateNotice
                kind="empty"
                title={isEn ? 'No Branches Yet' : 'Belum Ada Cabang'}
                description={
                  isEn
                    ? 'No branches are registered for this organization yet.'
                    : 'Belum ada cabang yang terdaftar pada organisasi ini.'
                }
              />
            ) : (
              <>
                <View style={styles.branchPickerRow}>
                  {branches.map((branch) => {
                    const isSelected = branch.id === selectedBranchId;
                    return (
                      <Pressable
                        key={branch.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => applySelectedBranchForm(branch)}
                        style={[
                          styles.branchChip,
                          {
                            backgroundColor: isSelected
                              ? palette.accent
                              : palette.surface,
                            borderColor: isSelected
                              ? palette.borderFocus
                              : palette.border,
                          },
                          webCursor,
                        ]}
                      >
                        <Text
                          style={[
                            styles.branchChipText,
                            {
                              color: isSelected
                                ? palette.accentText
                                : palette.textPrimary,
                            },
                          ]}
                        >
                          {branch.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {selectedBranch ? (
                  <View
                    style={[
                      styles.editorCard,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <BranchMapCanvas
                      branchName={selectedBranch.name}
                      latitude={
                        Number.isFinite(Number(latInput))
                          ? Number(latInput)
                          : selectedBranch.latitude
                      }
                      longitude={
                        Number.isFinite(Number(lngInput))
                          ? Number(lngInput)
                          : selectedBranch.longitude
                      }
                      radiusMeters={radiusInput}
                      onSelectCoordinate={(lat, lng) => {
                        setLatInput(lat.toFixed(6));
                        setLngInput(lng.toFixed(6));
                      }}
                    />

                    <View style={styles.coordInputsRow}>
                      <View style={styles.coordField}>
                        <AppTextInput
                          label={isEn ? 'Branch Latitude' : 'Latitude Kantor'}
                          value={latInput}
                          onChangeText={setLatInput}
                          keyboardType="numbers-and-punctuation"
                          placeholder="-6.225014"
                        />
                      </View>
                      <View style={styles.coordField}>
                        <AppTextInput
                          label={isEn ? 'Branch Longitude' : 'Longitude Kantor'}
                          value={lngInput}
                          onChangeText={setLngInput}
                          keyboardType="numbers-and-punctuation"
                          placeholder="106.809723"
                        />
                      </View>
                    </View>

                    <AppButton
                      label={
                        isEn
                          ? 'Use My Current GPS Location'
                          : 'Gunakan Titik GPS Saya Saat Ini'
                      }
                      variant="secondary"
                      loading={isSnappingGps}
                      loadingLabel={
                        isEn
                          ? 'Fetching GPS Coordinates...'
                          : 'Mengambil Koordinat GPS...'
                      }
                      onPress={() => {
                        void handleSnapToCurrentGps();
                      }}
                    />

                    <View style={styles.radiusSection}>
                      <View style={styles.radiusHeader}>
                        <Text
                          style={[
                            styles.radiusLabel,
                            { color: palette.textPrimary },
                          ]}
                        >
                          {isEn
                            ? 'Geofence Radius Tolerance (30m - 500m)'
                            : 'Radius Toleransi Geofence (30m - 500m)'}
                        </Text>
                        <Text
                          style={[
                            styles.radiusValue,
                            { color: palette.accentSubtleText },
                          ]}
                        >
                          {radiusInput} {isEn ? 'meters' : 'meter'}
                        </Text>
                      </View>

                      <View style={styles.radiusControlRow}>
                        <AppButton
                          label="- 10m"
                          variant="secondary"
                          disabled={radiusInput <= 30}
                          onPress={() =>
                            setRadiusInput((r) => Math.max(30, r - 10))
                          }
                        />
                        <AppButton
                          label="+ 10m"
                          variant="secondary"
                          disabled={radiusInput >= 500}
                          onPress={() =>
                            setRadiusInput((r) => Math.min(500, r + 10))
                          }
                        />
                      </View>

                      <View style={styles.presetRow}>
                        {RADIUS_PRESETS.map((preset) => {
                          const active = radiusInput === preset;
                          return (
                            <Pressable
                              key={preset}
                              accessibilityRole="button"
                              accessibilityLabel={`Atur radius ${preset} meter`}
                              onPress={() => setRadiusInput(preset)}
                              style={[
                                styles.presetChip,
                                {
                                  backgroundColor: active
                                    ? palette.accent
                                    : palette.surfaceElevated,
                                  borderColor: active
                                    ? palette.borderFocus
                                    : palette.border,
                                },
                                webCursor,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.presetChipText,
                                  {
                                    color: active
                                      ? palette.accentText
                                      : palette.textPrimary,
                                  },
                                ]}
                              >
                                {preset}m
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    {branchError ? (
                      <Text
                        style={[
                          styles.errorMsg,
                          { color: palette.dangerBorder },
                        ]}
                      >
                        {branchError}
                      </Text>
                    ) : null}

                    {branchSavedMessage ? (
                      <View
                        style={[
                          styles.infoBox,
                          {
                            backgroundColor: palette.successBg,
                            borderColor: palette.successBorder,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.infoText,
                            { color: palette.successText },
                          ]}
                        >
                          {branchSavedMessage}
                        </Text>
                      </View>
                    ) : null}

                    <AppButton
                      label={isEn ? 'Save Branch Geofence' : 'Simpan Geofence Cabang'}
                      variant="primary"
                      loading={isSavingBranch}
                      loadingLabel={isEn ? 'Saving Changes...' : 'Menyimpan Perubahan...'}
                      onPress={() => {
                        void handleSaveBranchGeofence();
                      }}
                    />

                    {isAdmin ? (
                      <AppButton
                        label={isEn ? 'Delete Branch' : 'Hapus Cabang'}
                        variant="danger"
                        onPress={() =>
                          setConfirmDeleteTarget({
                            kind: 'BRANCH',
                            id: selectedBranch.id,
                            label: selectedBranch.name,
                          })
                        }
                      />
                    ) : null}
                  </View>
                ) : null}
              </>
            )}
          </View>
        ) : null}

        {activeSection === 'SHIFTS' && isAdmin ? (
          <View
            style={[
              styles.sectionCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              {isEn
                ? 'Manage Working Hours & Shifts (Admin)'
                : 'Kelola Jam Kerja & Shift (Admin)'}
            </Text>
            <Text style={[styles.sectionSubtitle, { color: palette.textSecondary }]}>
              {isEn
                ? 'Select a shift to edit start/end hours and grace period, or create a new shift.'
                : 'Pilih shift untuk mengubah jam masuk, jam pulang, dan toleransi keterlambatan, atau buat shift baru.'}
            </Text>

            {isLoadingShifts ? (
              <StateNotice
                kind="loading"
                title={isEn ? 'Loading Shifts' : 'Memuat Shift'}
                description={
                  isEn
                    ? 'Fetching shift list from server...'
                    : 'Mengambil daftar shift dari server...'
                }
              />
            ) : (
              <>
                <View style={styles.presetRow}>
                  {shifts.map((s) => {
                    const active = selectedShiftId === s.id;
                    return (
                      <Pressable
                        key={s.id}
                        onPress={() => {
                          setSelectedShiftId(s.id);
                          setShiftNameInput(s.name);
                          setShiftStartInput(s.startTime);
                          setShiftEndInput(s.endTime);
                          setShiftGraceInput(String(s.gracePeriodMins));
                          setShiftFeedback(null);
                        }}
                        style={[
                          styles.presetChip,
                          {
                            backgroundColor: active
                              ? palette.accent
                              : palette.surfaceElevated,
                            borderColor: active
                              ? palette.borderFocus
                              : palette.border,
                          },
                          webCursor,
                        ]}
                      >
                        <Text
                          style={{
                            color: active
                              ? palette.accentText
                              : palette.textPrimary,
                            fontWeight: '600',
                            fontSize: 13,
                          }}
                        >
                          {s.name} ({s.startTime}-{s.endTime})
                        </Text>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    onPress={() => {
                      setSelectedShiftId(null);
                      setShiftNameInput('');
                      setShiftStartInput('09:00');
                      setShiftEndInput('17:00');
                      setShiftGraceInput('15');
                      setShiftFeedback(null);
                    }}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor:
                          selectedShiftId === null
                            ? palette.accent
                            : palette.surfaceElevated,
                        borderColor: palette.border,
                      },
                      webCursor,
                    ]}
                  >
                    <Text
                      style={{
                        color:
                          selectedShiftId === null
                            ? palette.accentText
                            : palette.textPrimary,
                        fontWeight: '600',
                        fontSize: 13,
                      }}
                    >
                      {isEn ? '+ New Shift' : '+ Shift Baru'}
                    </Text>
                  </Pressable>
                </View>

                <AppTextInput
                  label={isEn ? 'Shift Name' : 'Nama Shift'}
                  value={shiftNameInput}
                  onChangeText={setShiftNameInput}
                  placeholder={isEn ? 'e.g., Night Shift' : 'Contoh: Shift Malam'}
                />
                <AppTextInput
                  label={isEn ? 'Start Time (HH:mm)' : 'Jam Masuk (HH:mm)'}
                  value={shiftStartInput}
                  onChangeText={setShiftStartInput}
                  placeholder="09:00"
                />
                <AppTextInput
                  label={isEn ? 'End Time (HH:mm)' : 'Jam Pulang (HH:mm)'}
                  value={shiftEndInput}
                  onChangeText={setShiftEndInput}
                  placeholder="17:00"
                />
                <AppTextInput
                  label={
                    isEn
                      ? 'Late Grace Period (minutes)'
                      : 'Toleransi Terlambat (menit)'
                  }
                  value={shiftGraceInput}
                  onChangeText={setShiftGraceInput}
                  keyboardType="numeric"
                  placeholder="15"
                />

                {shiftFeedback ? (
                  <Text
                    style={[styles.infoText, { color: palette.accentSubtleText }]}
                  >
                    {shiftFeedback}
                  </Text>
                ) : null}

                <AppButton
                  label={
                    selectedShiftId
                      ? isEn
                        ? 'Save Shift Changes'
                        : 'Simpan Perubahan Shift'
                      : isEn
                        ? 'Create New Shift'
                        : 'Buat Shift Baru'
                  }
                  variant="primary"
                  loading={isSavingShift}
                  loadingLabel={isEn ? 'Saving...' : 'Menyimpan...'}
                  onPress={async () => {
                    setIsSavingShift(true);
                    setShiftFeedback(null);
                    try {
                      const grace = Number.parseInt(shiftGraceInput, 10) || 0;
                      if (selectedShiftId) {
                        const updated = await updateShift(selectedShiftId, {
                          name: shiftNameInput.trim(),
                          startTime: shiftStartInput.trim(),
                          endTime: shiftEndInput.trim(),
                          gracePeriodMins: grace,
                        });
                        setShifts((prev) =>
                          prev.map((item) =>
                            item.id === updated.id ? updated : item,
                          ),
                        );
                        setShiftFeedback(
                          isEn
                            ? 'Shift updated successfully.'
                            : 'Shift berhasil diperbarui.',
                        );
                      } else {
                        const created = await createShift({
                          name: shiftNameInput.trim(),
                          startTime: shiftStartInput.trim(),
                          endTime: shiftEndInput.trim(),
                          gracePeriodMins: grace,
                        });
                        setShifts((prev) => [...prev, created]);
                        setSelectedShiftId(created.id);
                        setShiftFeedback(
                          isEn
                            ? 'New shift added successfully.'
                            : 'Shift baru berhasil ditambahkan.',
                        );
                      }
                    } catch (err) {
                      setShiftFeedback(
                        err instanceof Error
                          ? err.message
                          : isEn
                            ? 'Failed to save shift.'
                            : 'Gagal menyimpan shift.',
                      );
                    } finally {
                      setIsSavingShift(false);
                    }
                  }}
                />

                {selectedShiftId ? (
                  <AppButton
                    label={isEn ? 'Delete Shift' : 'Hapus Shift'}
                    variant="danger"
                    onPress={() =>
                      setConfirmDeleteTarget({
                        kind: 'SHIFT',
                        id: selectedShiftId,
                        label: shiftNameInput || 'Shift',
                      })
                    }
                  />
                ) : null}
              </>
            )}
          </View>
        ) : null}

        {activeSection === 'EMPLOYEES' && isAdmin ? (
          <View style={{ gap: 12 }}>
            <AppButton
              label={isEn ? '+ Add Employee' : '+ Tambah Karyawan'}
              variant="primary"
              onPress={() => {
                setNewEmpName('');
                setNewEmpEmail('');
                setNewEmpPassword('');
                setNewEmpRole('EMPLOYEE');
                setNewEmpRemote(false);
                setNewEmpBranchId(branches[0]?.id ?? null);
                setNewEmpShiftId(shifts[0]?.id ?? null);
                setCreateEmpError(null);
                setShowCreateEmployeeModal(true);
              }}
            />

            <AppTextInput
              label={isEn ? 'Search Employee' : 'Cari Karyawan'}
              value={employeeSearch}
              onChangeText={setEmployeeSearch}
              placeholder={isEn ? 'Type name or email...' : 'Ketik nama atau email...'}
            />

            {employeeFeedback ? (
              <Text
                style={[styles.infoText, { color: palette.accentSubtleText }]}
              >
                {employeeFeedback}
              </Text>
            ) : null}

            {isLoadingEmployees ? (
              <StateNotice
                kind="loading"
                title={isEn ? 'Loading Employees' : 'Memuat Data Karyawan'}
                description={
                  isEn
                    ? 'Fetching employees, branches, and shifts...'
                    : 'Mengambil daftar karyawan, cabang, dan shift...'
                }
              />
            ) : (
              employees
                .filter((emp) => {
                  const q = employeeSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    emp.fullName.toLowerCase().includes(q) ||
                    emp.email.toLowerCase().includes(q)
                  );
                })
                .map((emp) => (
                <View
                  key={emp.id}
                  style={[
                    styles.sectionCard,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                    },
                  ]}
                >
                  <View style={styles.sectionCardHeader}>
                    <InitialAvatar fullName={emp.fullName} size={36} />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.sectionTitle,
                          { color: palette.textPrimary, fontSize: 15 },
                        ]}
                      >
                        {emp.fullName}
                      </Text>
                      <Text
                        style={[styles.sectionSubtitle, { color: palette.textSecondary }]}
                      >
                        {emp.email} • {emp.role}
                      </Text>
                    </View>
                    <StatusBadge
                      label={emp.isRemoteWorker ? 'Remote' : 'On-Site'}
                      tone={emp.isRemoteWorker ? 'warning' : 'neutral'}
                    />
                  </View>

                  <Text
                    style={[styles.sectionSubtitle, { color: palette.textSecondary }]}
                  >
                    {isEn ? 'Branch' : 'Cabang'}:{' '}
                    {emp.branch?.name ?? (isEn ? 'Not set' : 'Belum diatur')} • Shift:{' '}
                    {emp.shift
                      ? `${emp.shift.name} (${emp.shift.startTime}-${emp.shift.endTime})`
                      : isEn
                        ? 'Flexible'
                        : 'Fleksibel'}
                  </Text>

                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <AppButton
                        label={isEn ? 'Edit Assignment' : 'Ubah Penugasan'}
                        variant="secondary"
                        onPress={() => {
                          setEditingEmployee(emp);
                          setEditBaseSalary(String(emp.baseSalary ?? 6500000));
                          setEditAllowance(String(emp.attendanceAllowance ?? 500000));
                        }}
                      />
                    </View>
                    {emp.id !== user?.id ? (
                      <View style={{ flex: 1 }}>
                        <AppButton
                          label={isEn ? 'Delete' : 'Hapus'}
                          variant="danger"
                          onPress={() =>
                            setConfirmDeleteTarget({
                              kind: 'EMPLOYEE',
                              id: emp.id,
                              label: emp.fullName,
                            })
                          }
                        />
                      </View>
                    ) : null}
                  </View>
                </View>
              ))
            )}
          </View>
        ) : null}
      </ScrollView>

      <Modal
        visible={Boolean(editingEmployee)}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingEmployee(null)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end' }}
            keyboardShouldPersistTaps="handled"
          >
            <View
              style={[
                styles.modalSheet,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              {isEn ? 'Assignment' : 'Penugasan'}: {editingEmployee?.fullName}
            </Text>

            <Text style={[styles.sectionSubtitle, { color: palette.textSecondary }]}>
              {isEn ? 'Select Branch' : 'Pilih Cabang'}
            </Text>
            <View style={styles.presetRow}>
              {branches.map((b) => {
                const active = editingEmployee?.branchId === b.id;
                return (
                  <Pressable
                    key={b.id}
                    disabled={savingEmployeeId === editingEmployee?.id}
                    onPress={async () => {
                      if (!editingEmployee) return;
                      setSavingEmployeeId(editingEmployee.id);
                      try {
                        const updated = await updateEmployeeAssignment(
                          editingEmployee.id,
                          { branchId: b.id },
                        );
                        setEmployees((prev) =>
                          prev.map((item) =>
                            item.id === updated.id ? updated : item,
                          ),
                        );
                        setEditingEmployee(updated);
                        setEmployeeFeedback(
                          isEn
                            ? `${updated.fullName}'s branch updated to ${b.name}.`
                            : `Cabang ${updated.fullName} diubah ke ${b.name}.`,
                        );
                      } finally {
                        setSavingEmployeeId(null);
                      }
                    }}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: active
                          ? palette.accent
                          : palette.surfaceElevated,
                        borderColor: active
                          ? palette.borderFocus
                          : palette.border,
                      },
                      webCursor,
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? palette.accentText : palette.textPrimary,
                        fontSize: 12,
                        fontWeight: '600',
                      }}
                    >
                      {b.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.sectionSubtitle, { color: palette.textSecondary }]}>
              {isEn ? 'Select Shift & Working Hours' : 'Pilih Shift & Jam Kerja'}
            </Text>
            <View style={styles.presetRow}>
              {shifts.map((s) => {
                const active = editingEmployee?.shiftId === s.id;
                return (
                  <Pressable
                    key={s.id}
                    disabled={savingEmployeeId === editingEmployee?.id}
                    onPress={async () => {
                      if (!editingEmployee) return;
                      setSavingEmployeeId(editingEmployee.id);
                      try {
                        const updated = await updateEmployeeAssignment(
                          editingEmployee.id,
                          { shiftId: s.id },
                        );
                        setEmployees((prev) =>
                          prev.map((item) =>
                            item.id === updated.id ? updated : item,
                          ),
                        );
                        setEditingEmployee(updated);
                        setEmployeeFeedback(
                          isEn
                            ? `${updated.fullName}'s shift updated to ${s.name}.`
                            : `Shift ${updated.fullName} diubah ke ${s.name}.`,
                        );
                      } finally {
                        setSavingEmployeeId(null);
                      }
                    }}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: active
                          ? palette.accent
                          : palette.surfaceElevated,
                        borderColor: active
                          ? palette.borderFocus
                          : palette.border,
                      },
                      webCursor,
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? palette.accentText : palette.textPrimary,
                        fontSize: 12,
                        fontWeight: '600',
                      }}
                    >
                      {s.name} ({s.startTime}-{s.endTime})
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.sectionSubtitle, { color: palette.textSecondary }]}>
              {isEn ? 'Role & Work Mode' : 'Role & Mode Tugas'}
            </Text>
            <View style={styles.presetRow}>
              {ALL_ROLES.map((r) => {
                const active = editingEmployee?.role === r;
                return (
                  <Pressable
                    key={r}
                    disabled={savingEmployeeId === editingEmployee?.id}
                    onPress={async () => {
                      if (!editingEmployee) return;
                      setSavingEmployeeId(editingEmployee.id);
                      try {
                        const updated = await updateEmployeeAssignment(
                          editingEmployee.id,
                          { role: r },
                        );
                        setEmployees((prev) =>
                          prev.map((item) =>
                            item.id === updated.id ? updated : item,
                          ),
                        );
                        setEditingEmployee(updated);
                        setEmployeeFeedback(
                          isEn
                            ? `${updated.fullName}'s role updated to ${r}.`
                            : `Role ${updated.fullName} diubah ke ${r}.`,
                        );
                      } finally {
                        setSavingEmployeeId(null);
                      }
                    }}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: active
                          ? palette.accent
                          : palette.surfaceElevated,
                        borderColor: active
                          ? palette.borderFocus
                          : palette.border,
                      },
                      webCursor,
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? palette.accentText : palette.textPrimary,
                        fontSize: 12,
                        fontWeight: '600',
                      }}
                    >
                      {r}
                    </Text>
                  </Pressable>
                );
              })}

              {([
                { label: 'On-Site', remote: false },
                { label: 'Remote', remote: true },
              ] as const).map((opt) => {
                const active = editingEmployee?.isRemoteWorker === opt.remote;
                return (
                  <Pressable
                    key={opt.label}
                    disabled={savingEmployeeId === editingEmployee?.id}
                    onPress={async () => {
                      if (!editingEmployee) return;
                      setSavingEmployeeId(editingEmployee.id);
                      try {
                        const updated = await updateEmployeeAssignment(
                          editingEmployee.id,
                          { isRemoteWorker: opt.remote },
                        );
                        setEmployees((prev) =>
                          prev.map((item) =>
                            item.id === updated.id ? updated : item,
                          ),
                        );
                        setEditingEmployee(updated);
                        setEmployeeFeedback(
                          isEn
                            ? `${updated.fullName}'s work mode updated to ${opt.label}.`
                            : `Mode tugas ${updated.fullName} diubah ke ${opt.label}.`,
                        );
                      } finally {
                        setSavingEmployeeId(null);
                      }
                    }}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: active
                          ? palette.accent
                          : palette.surfaceElevated,
                        borderColor: active
                          ? palette.borderFocus
                          : palette.border,
                      },
                      webCursor,
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? palette.accentText : palette.textPrimary,
                        fontSize: 12,
                        fontWeight: '600',
                      }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.sectionSubtitle, { color: palette.textSecondary }]}>
              {isEn ? 'Payroll Settings (IDR)' : 'Pengaturan Gaji (IDR)'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <AppTextInput
                  label={isEn ? 'Base Salary' : 'Gaji Pokok'}
                  value={editBaseSalary}
                  onChangeText={setEditBaseSalary}
                  keyboardType="numeric"
                  placeholder="6500000"
                />
              </View>
              <View style={{ flex: 1 }}>
                <AppTextInput
                  label={isEn ? 'Allowance' : 'Tunjangan'}
                  value={editAllowance}
                  onChangeText={setEditAllowance}
                  keyboardType="numeric"
                  placeholder="500000"
                />
              </View>
            </View>
            <AppButton
              label={isEn ? 'Save Payroll' : 'Simpan Gaji'}
              variant="secondary"
              disabled={savingEmployeeId === editingEmployee?.id}
              onPress={async () => {
                if (!editingEmployee) return;
                const base = Number.parseInt(editBaseSalary, 10);
                const allow = Number.parseInt(editAllowance, 10);
                if (Number.isNaN(base) || Number.isNaN(allow)) return;
                setSavingEmployeeId(editingEmployee.id);
                try {
                  const updated = await updateEmployeeAssignment(
                    editingEmployee.id,
                    { baseSalary: base, attendanceAllowance: allow },
                  );
                  setEmployees((prev) =>
                    prev.map((item) => (item.id === updated.id ? updated : item)),
                  );
                  setEditingEmployee(updated);
                  setEmployeeFeedback(
                    isEn
                      ? `${updated.fullName}'s payroll updated.`
                      : `Gaji ${updated.fullName} berhasil diperbarui.`,
                  );
                } finally {
                  setSavingEmployeeId(null);
                }
              }}
            />

            <Text style={[styles.sectionSubtitle, { color: palette.textSecondary }]}>
              {isEn ? 'Reset Employee Password (Admin)' : 'Reset Password Karyawan (Admin)'}
            </Text>
            <AppTextInput
              label={
                isEn
                  ? 'Temporary Password (min. 8 characters)'
                  : 'Password Sementara (min. 8 karakter)'
              }
              value={resetEmpPassword}
              onChangeText={(val) => {
                setResetEmpPassword(val);
                if (resetPwFeedback) setResetPwFeedback(null);
              }}
              secureTextEntry
              placeholder={isEn ? 'Enter new password' : 'Masukkan password baru'}
            />
            {resetPwFeedback ? (
              <Text style={[styles.infoText, { color: palette.accentSubtleText }]}>
                {resetPwFeedback}
              </Text>
            ) : null}
            <AppButton
              label={isEn ? 'Reset Password' : 'Reset Password'}
              variant="secondary"
              disabled={savingEmployeeId === editingEmployee?.id}
              onPress={async () => {
                if (!editingEmployee) return;
                if (resetEmpPassword.trim().length < 8) {
                  setResetPwFeedback(
                    isEn
                      ? 'Temporary password must be at least 8 characters.'
                      : 'Password sementara minimal 8 karakter.',
                  );
                  return;
                }
                setSavingEmployeeId(editingEmployee.id);
                setResetPwFeedback(null);
                try {
                  await updateEmployeeAssignment(editingEmployee.id, {
                    newPassword: resetEmpPassword.trim(),
                  });
                  setResetEmpPassword('');
                  setResetPwFeedback(
                    isEn
                      ? `Password for ${editingEmployee.fullName} has been reset.`
                      : `Password ${editingEmployee.fullName} berhasil direset.`,
                  );
                } catch (err) {
                  setResetPwFeedback(
                    err instanceof Error
                      ? err.message
                      : isEn
                        ? 'Failed to reset password.'
                        : 'Gagal mereset password.',
                  );
                } finally {
                  setSavingEmployeeId(null);
                }
              }}
            />

            <AppButton
              label={isEn ? 'Close' : 'Tutup'}
              variant="primary"
              onPress={() => {
                setResetEmpPassword('');
                setResetPwFeedback(null);
                setEditingEmployee(null);
              }}
            />
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Confirm Delete Modal */}
      <Modal
        visible={Boolean(confirmDeleteTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isDeletingTarget) setConfirmDeleteTarget(null);
        }}
      >
        <View style={[styles.modalBackdrop, { justifyContent: 'center', padding: 20 }]}>
          <View
            style={[
              styles.sectionCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              {isEn ? 'Confirm Deletion' : 'Konfirmasi Hapus'}
            </Text>
            <Text style={[styles.sectionSubtitle, { color: palette.textSecondary }]}>
              {isEn
                ? `Are you sure you want to delete "${confirmDeleteTarget?.label}"? This action cannot be undone.`
                : `Yakin ingin menghapus "${confirmDeleteTarget?.label}"? Tindakan ini tidak dapat dibatalkan.`}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <AppButton
                  label={isEn ? 'Cancel' : 'Batal'}
                  variant="secondary"
                  disabled={isDeletingTarget}
                  onPress={() => setConfirmDeleteTarget(null)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <AppButton
                  label={isEn ? 'Yes, Delete' : 'Ya, Hapus'}
                  variant="danger"
                  loading={isDeletingTarget}
                  loadingLabel={isEn ? 'Deleting...' : 'Menghapus...'}
                  onPress={async () => {
                    if (!confirmDeleteTarget) return;
                    setIsDeletingTarget(true);
                    try {
                      const target = confirmDeleteTarget;
                      if (target.kind === 'EMPLOYEE') {
                        await deleteEmployee(target.id);
                        setEmployees((prev) =>
                          prev.filter((item) => item.id !== target.id),
                        );
                        setEmployeeFeedback(
                          isEn
                            ? `Employee ${target.label} deleted.`
                            : `Karyawan ${target.label} berhasil dihapus.`,
                        );
                      } else if (target.kind === 'SHIFT') {
                        await deleteShift(target.id);
                        setShifts((prev) => {
                          const next = prev.filter((item) => item.id !== target.id);
                          if (next[0]) {
                            setSelectedShiftId(next[0].id);
                            setShiftNameInput(next[0].name);
                            setShiftStartInput(next[0].startTime);
                            setShiftEndInput(next[0].endTime);
                            setShiftGraceInput(String(next[0].gracePeriodMins));
                          } else {
                            setSelectedShiftId(null);
                            setShiftNameInput('');
                          }
                          return next;
                        });
                        setShiftFeedback(
                          isEn
                            ? `Shift ${target.label} deleted.`
                            : `Shift ${target.label} berhasil dihapus.`,
                        );
                      } else if (target.kind === 'BRANCH') {
                        await deleteBranch(target.id);
                        setBranches((prev) => {
                          const next = prev.filter((item) => item.id !== target.id);
                          if (next[0]) {
                            applySelectedBranchForm(next[0]);
                          } else {
                            setSelectedBranchId(null);
                          }
                          return next;
                        });
                        setBranchSavedMessage(
                          isEn
                            ? `Branch ${target.label} deleted.`
                            : `Cabang ${target.label} berhasil dihapus.`,
                        );
                      } else if (target.kind === 'ANNOUNCEMENT') {
                        await deleteAnnouncement(target.id);
                        setAnnouncements((prev) =>
                          prev.filter((item) => item.id !== target.id),
                        );
                        setAnnFeedback(
                          isEn
                            ? 'Announcement deleted.'
                            : 'Pengumuman berhasil dihapus.',
                        );
                      }
                      setConfirmDeleteTarget(null);
                    } catch (err) {
                      const msg =
                        err instanceof Error
                          ? err.message
                          : isEn
                            ? 'Failed to delete item.'
                            : 'Gagal menghapus data.';
                      if (confirmDeleteTarget.kind === 'BRANCH') {
                        setBranchError(msg);
                      } else if (confirmDeleteTarget.kind === 'SHIFT') {
                        setShiftFeedback(msg);
                      } else if (confirmDeleteTarget.kind === 'ANNOUNCEMENT') {
                        setAnnFeedback(msg);
                      } else {
                        setEmployeeFeedback(msg);
                      }
                      setConfirmDeleteTarget(null);
                    } finally {
                      setIsDeletingTarget(false);
                    }
                  }}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Selfie Photo Preview Modal (Team Monitor) */}
      <Modal
        visible={Boolean(photoPreviewEntry)}
        transparent
        animationType="slide"
        onRequestClose={() => setPhotoPreviewEntry(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              {isEn ? 'Attendance Selfie' : 'Foto Presensi'}:{' '}
              {photoPreviewEntry?.user.fullName}
            </Text>
            {photoPreviewEntry?.attendance?.clockInPhotoUrl ? (
              <View style={{ gap: 6 }}>
                <Text style={[styles.sectionSubtitle, { color: palette.textSecondary }]}>
                  Clock-In ({formatTimeHHmm(photoPreviewEntry.attendance.clockInTime)})
                </Text>
                <Image
                  source={{ uri: photoPreviewEntry.attendance.clockInPhotoUrl }}
                  style={{ width: '100%', height: 220, borderRadius: 12 }}
                  resizeMode="cover"
                />
              </View>
            ) : null}
            {photoPreviewEntry?.attendance?.clockOutPhotoUrl ? (
              <View style={{ gap: 6 }}>
                <Text style={[styles.sectionSubtitle, { color: palette.textSecondary }]}>
                  Clock-Out ({formatTimeHHmm(photoPreviewEntry.attendance.clockOutTime)})
                </Text>
                <Image
                  source={{ uri: photoPreviewEntry.attendance.clockOutPhotoUrl }}
                  style={{ width: '100%', height: 220, borderRadius: 12 }}
                  resizeMode="cover"
                />
              </View>
            ) : null}
            <AppButton
              label={isEn ? 'Close' : 'Tutup'}
              variant="primary"
              onPress={() => setPhotoPreviewEntry(null)}
            />
          </View>
        </View>
      </Modal>

      <Modal
        visible={showCreateEmployeeModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCreateEmployeeModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end' }}
            keyboardShouldPersistTaps="handled"
          >
            <View
              style={[
                styles.modalSheet,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
                {isEn ? 'Add New Employee' : 'Tambah Karyawan Baru'}
              </Text>

              <AppTextInput
                label={isEn ? 'Full Name' : 'Nama Lengkap'}
                value={newEmpName}
                onChangeText={setNewEmpName}
                placeholder={isEn ? 'Enter employee full name' : 'Masukkan nama lengkap karyawan'}
              />
              <AppTextInput
                label={isEn ? 'Work Email' : 'Email Kerja'}
                value={newEmpEmail}
                onChangeText={setNewEmpEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder={isEn ? 'name@company.com' : 'nama@perusahaan.co.id'}
              />
              <AppTextInput
                label={
                  isEn
                    ? 'Initial Password (min. 8 characters)'
                    : 'Password Awal (min. 8 karakter)'
                }
                value={newEmpPassword}
                onChangeText={setNewEmpPassword}
                secureTextEntry
                placeholder={
                  isEn ? 'At least 8 characters' : 'Minimal 8 karakter'
                }
              />

              <Text style={[styles.sectionSubtitle, { color: palette.textSecondary }]}>
                {isEn ? 'Role & Work Mode' : 'Role & Mode Tugas'}
              </Text>
              <View style={styles.presetRow}>
                {ALL_ROLES.map((r) => {
                  const active = newEmpRole === r;
                  return (
                    <Pressable
                      key={r}
                      onPress={() => setNewEmpRole(r)}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: active
                            ? palette.accent
                            : palette.surfaceElevated,
                          borderColor: active
                            ? palette.borderFocus
                            : palette.border,
                        },
                        webCursor,
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? palette.accentText : palette.textPrimary,
                          fontSize: 12,
                          fontWeight: '600',
                        }}
                      >
                        {r}
                      </Text>
                    </Pressable>
                  );
                })}
                {([
                  { label: 'On-Site', remote: false },
                  { label: 'Remote', remote: true },
                ] as const).map((opt) => {
                  const active = newEmpRemote === opt.remote;
                  return (
                    <Pressable
                      key={opt.label}
                      onPress={() => setNewEmpRemote(opt.remote)}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: active
                            ? palette.accent
                            : palette.surfaceElevated,
                          borderColor: active
                            ? palette.borderFocus
                            : palette.border,
                        },
                        webCursor,
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? palette.accentText : palette.textPrimary,
                          fontSize: 12,
                          fontWeight: '600',
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.sectionSubtitle, { color: palette.textSecondary }]}>
                {isEn ? 'Branch' : 'Cabang'}
              </Text>
              <View style={styles.presetRow}>
                {branches.map((b) => {
                  const active = newEmpBranchId === b.id;
                  return (
                    <Pressable
                      key={b.id}
                      onPress={() => setNewEmpBranchId(b.id)}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: active
                            ? palette.accent
                            : palette.surfaceElevated,
                          borderColor: active
                            ? palette.borderFocus
                            : palette.border,
                        },
                        webCursor,
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? palette.accentText : palette.textPrimary,
                          fontSize: 12,
                          fontWeight: '600',
                        }}
                      >
                        {b.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.sectionSubtitle, { color: palette.textSecondary }]}>
                Shift
              </Text>
              <View style={styles.presetRow}>
                {shifts.map((s) => {
                  const active = newEmpShiftId === s.id;
                  return (
                    <Pressable
                      key={s.id}
                      onPress={() => setNewEmpShiftId(s.id)}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: active
                            ? palette.accent
                            : palette.surfaceElevated,
                          borderColor: active
                            ? palette.borderFocus
                            : palette.border,
                        },
                        webCursor,
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? palette.accentText : palette.textPrimary,
                          fontSize: 12,
                          fontWeight: '600',
                        }}
                      >
                        {s.name} ({s.startTime}-{s.endTime})
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {createEmpError ? (
                <Text style={[styles.errorMsg, { color: palette.dangerText }]}>
                  {createEmpError}
                </Text>
              ) : null}

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <AppButton
                    label={isEn ? 'Cancel' : 'Batal'}
                    variant="secondary"
                    onPress={() => setShowCreateEmployeeModal(false)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <AppButton
                    label={isEn ? 'Save Employee' : 'Simpan Karyawan'}
                    variant="primary"
                    loading={isCreatingEmployee}
                    loadingLabel={isEn ? 'Saving...' : 'Menyimpan...'}
                    onPress={async () => {
                      setCreateEmpError(null);
                      if (!newEmpName.trim() || !newEmpEmail.trim() || newEmpPassword.length < 8) {
                        setCreateEmpError(
                          isEn
                            ? 'Name, email, and password (min. 8 characters) are required.'
                            : 'Nama, email, dan password (min. 8 karakter) wajib diisi.',
                        );
                        return;
                      }
                      setIsCreatingEmployee(true);
                      try {
                        const created = await createEmployee({
                          fullName: newEmpName.trim(),
                          email: newEmpEmail.trim().toLowerCase(),
                          password: newEmpPassword,
                          role: newEmpRole,
                          isRemoteWorker: newEmpRemote,
                          branchId: newEmpBranchId,
                          shiftId: newEmpShiftId,
                        });
                        setEmployees((prev) => [...prev, created]);
                        setEmployeeFeedback(
                          isEn
                            ? `Employee ${created.fullName} added successfully.`
                            : `Karyawan ${created.fullName} berhasil ditambahkan.`,
                        );
                        setShowCreateEmployeeModal(false);
                      } catch (err) {
                        setCreateEmpError(
                          err instanceof Error
                            ? err.message
                            : isEn
                              ? 'Failed to add employee.'
                              : 'Gagal menambah karyawan.',
                        );
                      } finally {
                        setIsCreatingEmployee(false);
                      }
                    }}
                  />
                </View>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal
        visible={showCreateBranchModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCreateBranchModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end' }}
            keyboardShouldPersistTaps="handled"
          >
            <View
              style={[
                styles.modalSheet,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
                {isEn ? 'Add New Branch' : 'Tambah Cabang Baru'}
              </Text>

              <AppTextInput
                label={isEn ? 'Branch Name' : 'Nama Cabang'}
                value={newBranchName}
                onChangeText={setNewBranchName}
                placeholder={isEn ? 'e.g., Surabaya Branch' : 'Contoh: Cabang Surabaya'}
              />
              <AppTextInput
                label={isEn ? 'Address' : 'Alamat'}
                value={newBranchAddress}
                onChangeText={setNewBranchAddress}
                placeholder="Jl. Basuki Rahmat No. 10, Surabaya"
              />
              <AppTextInput
                label="Latitude"
                value={newBranchLat}
                onChangeText={setNewBranchLat}
                keyboardType="numeric"
                placeholder="-6.200000"
              />
              <AppTextInput
                label="Longitude"
                value={newBranchLng}
                onChangeText={setNewBranchLng}
                keyboardType="numeric"
                placeholder="106.816666"
              />
              <AppTextInput
                label={isEn ? 'Geofence Radius (meters)' : 'Radius Geofence (meter)'}
                value={newBranchRadius}
                onChangeText={setNewBranchRadius}
                keyboardType="numeric"
                placeholder="100"
              />

              {createBranchError ? (
                <Text style={[styles.errorMsg, { color: palette.dangerText }]}>
                  {createBranchError}
                </Text>
              ) : null}

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <AppButton
                    label={isEn ? 'Cancel' : 'Batal'}
                    variant="secondary"
                    onPress={() => setShowCreateBranchModal(false)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <AppButton
                    label={isEn ? 'Save Branch' : 'Simpan Cabang'}
                    variant="primary"
                    loading={isCreatingBranch}
                    loadingLabel={isEn ? 'Saving...' : 'Menyimpan...'}
                    onPress={async () => {
                      setCreateBranchError(null);
                      const lat = Number.parseFloat(newBranchLat);
                      const lng = Number.parseFloat(newBranchLng);
                      const radius = Number.parseInt(newBranchRadius, 10);
                      if (
                        !newBranchName.trim() ||
                        !newBranchAddress.trim() ||
                        Number.isNaN(lat) ||
                        Number.isNaN(lng) ||
                        Number.isNaN(radius)
                      ) {
                        setCreateBranchError(
                          isEn
                            ? 'All branch fields are required in valid format.'
                            : 'Semua field cabang wajib diisi dengan format yang valid.',
                        );
                        return;
                      }
                      setIsCreatingBranch(true);
                      try {
                        const res = await createBranch({
                          name: newBranchName.trim(),
                          address: newBranchAddress.trim(),
                          latitude: lat,
                          longitude: lng,
                          radiusMeters: radius,
                        });
                        setBranches((prev) => [...prev, res.branch]);
                        applySelectedBranchForm(res.branch);
                        setBranchSavedMessage(
                          isEn
                            ? `Branch ${res.branch.name} added successfully.`
                            : `Cabang ${res.branch.name} berhasil ditambahkan.`,
                        );
                        setShowCreateBranchModal(false);
                      } catch (err) {
                        setCreateBranchError(
                          err instanceof Error
                            ? err.message
                            : isEn
                              ? 'Failed to add branch.'
                              : 'Gagal menambah cabang.',
                        );
                      } finally {
                        setIsCreatingBranch(false);
                      }
                    }}
                  />
                </View>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  guardWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 16,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  tabSwitcher: {
    padding: 8,
    borderRadius: RADII.card,
    borderWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    minWidth: 100,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: RADII.button,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
  },
  sectionWrap: {
    gap: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 12,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 180,
    gap: 2,
  },
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  sectionSub: {
    fontSize: 13,
  },
  summaryBar: {
    padding: 12,
    borderRadius: RADII.card,
    borderWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  summaryItem: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  memberCard: {
    padding: 14,
    borderRadius: RADII.card,
    borderWidth: 1,
    gap: 10,
  },
  memberHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    flexWrap: 'wrap',
  },
  memberIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 180,
  },
  memberTextCol: {
    flex: 1,
    gap: 2,
  },
  memberName: {
    fontSize: 15,
    fontWeight: '700',
  },
  memberMeta: {
    fontSize: 12,
    lineHeight: 17,
  },
  attendanceLine: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  reasonParagraph: {
    fontSize: 14,
    lineHeight: 20,
  },
  decisionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  flexBtn: {
    flex: 1,
  },
  reviewedBlock: {
    marginTop: 8,
    gap: 10,
  },
  subSectionTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  branchPickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  branchChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.button,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  branchChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  editorCard: {
    padding: 16,
    borderRadius: RADII.card,
    borderWidth: 1,
    gap: 14,
  },
  coordInputsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  coordField: {
    flex: 1,
    minWidth: 160,
  },
  radiusSection: {
    gap: 10,
  },
  radiusHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  radiusLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  radiusValue: {
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  radiusControlRow: {
    flexDirection: 'row',
    gap: 10,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    minHeight: 44,
    minWidth: 58,
    paddingHorizontal: 12,
    borderRadius: RADII.input,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  presetChipText: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  infoBox: {
    padding: 12,
    borderRadius: RADII.input,
    borderWidth: 1,
  },
  infoText: {
    fontSize: 13,
    fontWeight: '700',
  },
  errorMsg: {
    fontSize: 13,
    fontWeight: '600',
  },
  sectionCard: {
    padding: 16,
    borderRadius: RADII.card,
    borderWidth: 1,
    gap: 12,
  },
  sectionCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sectionSubtitle: {
    fontSize: 12,
    lineHeight: 17,
  },
  tabSwitcherContent: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    padding: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    gap: 14,
  },
  monthPickerInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  monthStepBtn: {
    width: 40,
    height: 44,
    borderRadius: RADII.input,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusFilterRow: {
    flexDirection: 'row',
    gap: 8,
  },
});
