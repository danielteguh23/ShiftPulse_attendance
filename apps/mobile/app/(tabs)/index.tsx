import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  PulseBellIcon,
  PulseCalendarIcon,
  PulseChevronIcon,
  PulseLeaveIcon,
  PulseMegaphoneIcon,
  PulseOvertimeIcon,
  PulsePayslipIcon,
  PulseScanIcon,
  PulseUserIcon,
} from '@/components/BrandIcons';
import {
  AppButton,
  AppTextInput,
  StateNotice,
  StatusBadge,
} from '@/components/AppPrimitives';
import { GeofenceTelemetryCard } from '@/components/GeofenceTelemetryCard';
import { LiveClockBadge } from '@/components/LiveClockBadge';
import { SelfieCaptureModal } from '@/components/SelfieCaptureModal';
import { useGeofence } from '@/hooks/useGeofence';
import {
  fetchAnnouncements,
  type AnnouncementRecord,
} from '@/services/announcementService';
import {
  createShiftSwap,
  fetchEmployeeRoster,
  fetchMonthlySummary,
  fetchShiftSwaps,
  submitBreakAction,
  type EmployeeRosterData,
  type MobileShiftSwapRecord,
  type MonthlySummary,
} from '@/services/attendanceService';
import { useAuthStore } from '@/stores/authStore';
import { useLanguageStore } from '@/stores/languageStore';
import { useShiftStore } from '@/stores/shiftStore';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';
import type { OfflineQueueAction } from '@/types/attendance';
import { formatTimeHHmm, toLocalDateKey, toYearMonthKey } from '@/utils/date';

const WEEKDAY_LABELS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const WEEKDAY_LABELS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shiftMonthKey(ym: string, delta: number): string {
  const [y, m] = ym.split('-');
  const dt = new Date(Number(y), Number(m) - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export default function AttendanceHomeScreen() {
  const router = useRouter();
  const { quickCapture } = useLocalSearchParams<{ quickCapture?: string }>();
  const palette = useThemeStore((state) => state.palette);
  const insets = useSafeAreaInsets();
  const language = useLanguageStore((state) => state.language);
  const isEn = language === 'en';
  const user = useAuthStore((state) => state.user);

  const todayAttendance = useShiftStore((state) => state.todayAttendance);
  const monthlyLogs = useShiftStore((state) => state.monthlyLogs);
  const offlineQueueItems = useShiftStore((state) => state.offlineQueueItems);
  const isSubmitting = useShiftStore((state) => state.isSubmitting);
  const refreshAttendanceData = useShiftStore(
    (state) => state.refreshAttendanceData,
  );
  const performAttendance = useShiftStore((state) => state.performAttendance);

  const geofence = useGeofence(
    user?.branch ?? null,
    user?.isRemoteWorker ?? false,
  );

  const [cameraModalVisible, setCameraModalVisible] = useState(false);
  const [slipGajiVisible, setSlipGajiVisible] = useState(false);
  const [jadwalModalVisible, setJadwalModalVisible] = useState(false);
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const [notificationsSeen, setNotificationsSeen] = useState(false);
  const [monthlySummary, setMonthlySummary] = useState<MonthlySummary | null>(
    null,
  );
  const [slipMonth, setSlipMonth] = useState(() => toYearMonthKey());
  const [slipSummary, setSlipSummary] = useState<MonthlySummary | null>(null);
  const [isLoadingSlip, setIsLoadingSlip] = useState(false);
  const [rosterData, setRosterData] = useState<EmployeeRosterData | null>(null);
  const [shiftSwaps, setShiftSwaps] = useState<MobileShiftSwapRecord[]>([]);
  const [swapTargetId, setSwapTargetId] = useState('');
  const [swapDate, setSwapDate] = useState(() => toLocalDateKey());
  const [swapReason, setSwapReason] = useState('');
  const [swapFeedback, setSwapFeedback] = useState<string | null>(null);
  const [isSubmittingSwap, setIsSubmittingSwap] = useState(false);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [activeAction, setActiveAction] =
    useState<OfflineQueueAction>('CLOCK_IN');
  const [receiptData, setReceiptData] = useState<{
    action: OfflineQueueAction;
    mode: 'SYNCED' | 'QUEUED_OFFLINE';
    timeLabel: string;
    branchName: string;
    distanceMeters: number;
    isRemote: boolean;
  } | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: 'success' | 'warning' | 'danger';
    message: string;
  } | null>(null);
  const [isUpdatingBreak, setIsUpdatingBreak] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showGpsDetails, setShowGpsDetails] = useState(false);

  useEffect(() => {
    if (user) {
      void refreshAttendanceData(user.tenantId, user.id);
      void fetchMonthlySummary()
        .then((res) => {
          setMonthlySummary(res);
          setSlipSummary(res);
        })
        .catch(() => {});
      void fetchAnnouncements()
        .then(setAnnouncements)
        .catch(() => {});
    }
  }, [user, refreshAttendanceData]);

  useEffect(() => {
    if (!slipGajiVisible) return;
    setIsLoadingSlip(true);
    void fetchMonthlySummary(slipMonth)
      .then(setSlipSummary)
      .catch(() => {})
      .finally(() => setIsLoadingSlip(false));
  }, [slipGajiVisible, slipMonth]);

  useEffect(() => {
    if (!jadwalModalVisible || !user) return;
    void fetchEmployeeRoster(user.id)
      .then((res) => {
        setRosterData(res);
        if (!swapTargetId && res.colleagues[0]) {
          setSwapTargetId(res.colleagues[0].id);
        }
      })
      .catch(() => {});
    void fetchShiftSwaps()
      .then(setShiftSwaps)
      .catch(() => {});
  }, [jadwalModalVisible, user, swapTargetId]);

  // Allow keyboard Escape dismissal for bottom sheet modals on Web (R-32).
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    if (!slipGajiVisible && !jadwalModalVisible && !notifModalVisible && !receiptData) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSlipGajiVisible(false);
        setJadwalModalVisible(false);
        setNotifModalVisible(false);
        setReceiptData(null);
      }
    };
    globalThis.addEventListener?.('keydown', onKeyDown as EventListener);
    return () => {
      globalThis.removeEventListener?.('keydown', onKeyDown as EventListener);
    };
  }, [slipGajiVisible, jadwalModalVisible, notifModalVisible, receiptData]);

  const todayKey = toLocalDateKey();
  const queuedClockInToday = offlineQueueItems.find(
    (item) =>
      item.action === 'CLOCK_IN' &&
      item.clientCapturedAt.slice(0, 10) === todayKey,
  );
  const queuedClockOutToday = offlineQueueItems.find(
    (item) =>
      item.action === 'CLOCK_OUT' &&
      item.clientCapturedAt.slice(0, 10) === todayKey,
  );

  const hasClockedIn = Boolean(todayAttendance?.clockInTime || queuedClockInToday);
  const hasClockedOut = Boolean(
    todayAttendance?.clockOutTime || queuedClockOutToday,
  );
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    if (!hasClockedIn || hasClockedOut) return;
    setNowTick(Date.now());
    const timer = setInterval(() => {
      setNowTick(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, [hasClockedIn, hasClockedOut]);

  const nextAction: OfflineQueueAction | null = !hasClockedIn
    ? 'CLOCK_IN'
    : !hasClockedOut
      ? 'CLOCK_OUT'
      : null;

  useEffect(() => {
    if (quickCapture && nextAction && geofence.canClockAttendance && !isSubmitting) {
      setActiveAction(nextAction);
      setCameraModalVisible(true);
    }
  }, [quickCapture, nextAction, geofence.canClockAttendance, isSubmitting]);

  const onRefresh = useCallback(async () => {
    if (!user) return;
    setRefreshing(true);
    try {
      await Promise.all([
        refreshAttendanceData(user.tenantId, user.id),
        fetchMonthlySummary().then(setMonthlySummary).catch(() => {}),
        fetchAnnouncements().then(setAnnouncements).catch(() => {}),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [user, refreshAttendanceData]);

  // Build current Monday-Sunday 7-day attendance strip from real records.
  const weekStrip = useMemo(() => {
    const now = new Date();
    const dayOfWeek = (now.getDay() + 6) % 7; // Mon=0 .. Sun=6
    const monday = new Date(now);
    monday.setDate(now.getDate() - dayOfWeek);

    const logByDate = new Map<string, 'ON_TIME' | 'LATE' | 'REMOTE'>();
    for (const log of monthlyLogs) {
      logByDate.set(log.date.slice(0, 10), log.status);
    }
    if (todayAttendance) {
      logByDate.set(todayAttendance.date.slice(0, 10), todayAttendance.status);
    }

    const queuedDates = new Set(
      offlineQueueItems.map((item) => item.clientCapturedAt.slice(0, 10)),
    );

    const labels = isEn ? WEEKDAY_LABELS_EN : WEEKDAY_LABELS_ID;
    return labels.map((label, idx) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + idx);
      const key = toLocalDateKey(date);
      const status = logByDate.get(key) ?? null;
      const hasPending = queuedDates.has(key);
      return {
        key,
        label,
        dayNum: date.getDate(),
        isToday: key === todayKey,
        status,
        hasPending,
      };
    });
  }, [monthlyLogs, todayAttendance, offlineQueueItems, isEn, todayKey]);

  if (!user) {
    return (
      <View style={[styles.emptyWrap, { backgroundColor: palette.bg }]}>
        <StateNotice
          kind="loading"
          title={isEn ? 'Preparing Employee Profile' : 'Menyiapkan Profil Karyawan'}
          description={
            isEn
              ? 'Loading your shift schedule and branch coordinates...'
              : 'Memuat jadwal shift dan titik koordinat cabang Anda...'
          }
        />
      </View>
    );
  }

  let blockReason: string | null = null;
  if (!nextAction) {
    blockReason = isEn
      ? "Clock-In and Clock-Out for today's shift are already recorded."
      : 'Presensi masuk dan pulang untuk shift hari ini sudah tercatat.';
  } else if (geofence.securityWarning) {
    blockReason = geofence.securityWarning;
  } else if (geofence.permissionStatus === 'DENIED') {
    blockReason = isEn
      ? 'Enable device location permission to unlock attendance.'
      : 'Aktifkan izin lokasi perangkat agar tombol presensi terbuka.';
  } else if (geofence.latitude === null || geofence.longitude === null) {
    blockReason = isEn
      ? 'Waiting for device GPS coordinate lock...'
      : 'Menunggu penguncian koordinat GPS perangkat...';
  } else if (!geofence.isWithinRadius) {
    blockReason = isEn
      ? `You are outside the branch radius (${Math.round(geofence.distanceMeters ?? 0)}m of ${user.branch?.radiusMeters ?? 100}m limit).`
      : `Anda masih berada di luar radius cabang (${Math.round(geofence.distanceMeters ?? 0)}m dari batas ${user.branch?.radiusMeters ?? 100}m).`;
  }

  const handleOpenSelfieCapture = () => {
    if (!nextAction || !geofence.canClockAttendance) {
      if (blockReason) {
        setFeedbackBanner({ tone: 'warning', message: blockReason });
      }
      return;
    }
    setFeedbackBanner(null);
    setActiveAction(nextAction);
    setCameraModalVisible(true);
  };

  const handleConfirmSelfie = async (photoDataUri: string) => {
    if (geofence.latitude === null || geofence.longitude === null) {
      return;
    }

    try {
      const outcome = await performAttendance({
        action: activeAction,
        tenantId: user.tenantId,
        userId: user.id,
        branchId: user.branch?.id ?? null,
        latitude: geofence.latitude,
        longitude: geofence.longitude,
        distanceMeters: geofence.distanceMeters ?? 0,
        photoUri: photoDataUri,
        isMockedLocation: geofence.isMockedLocation,
        gpsAccuracyMeters: geofence.accuracyMeters ?? undefined,
      });

      setCameraModalVisible(false);

      setReceiptData({
        action: activeAction,
        mode: outcome.mode === 'QUEUED_OFFLINE' ? 'QUEUED_OFFLINE' : 'SYNCED',
        timeLabel: formatTimeHHmm(new Date().toISOString()),
        branchName: user.isRemoteWorker
          ? isEn
            ? 'Remote / Field'
            : 'Remote / Lapangan'
          : (user.branch?.name ?? (isEn ? 'Branch' : 'Cabang')),
        distanceMeters: Math.round(geofence.distanceMeters ?? 0),
        isRemote: user.isRemoteWorker,
      });

      if (outcome.mode === 'QUEUED_OFFLINE') {
        setFeedbackBanner({
          tone: 'warning',
          message: isEn
            ? `${activeAction === 'CLOCK_IN' ? 'Clock-In' : 'Clock-Out'} saved to offline queue and will sync automatically once online.`
            : `${activeAction === 'CLOCK_IN' ? 'Clock-In' : 'Clock-Out'} disimpan ke antrean offline perangkat dan akan disinkronkan otomatis saat internet aktif.`,
        });
      } else {
        setFeedbackBanner({
          tone: 'success',
          message: isEn
            ? `${activeAction === 'CLOCK_IN' ? 'Clock-In' : 'Clock-Out'} successfully recorded on server.`
            : `${activeAction === 'CLOCK_IN' ? 'Clock-In' : 'Clock-Out'} berhasil tercatat di server.`,
        });
      }
    } catch (err) {
      setCameraModalVisible(false);
      setFeedbackBanner({
        tone: 'danger',
        message:
          err instanceof Error
            ? err.message
            : isEn
              ? 'Failed to record attendance.'
              : 'Gagal merekam presensi kehadiran.',
      });
    }
  };

  const handleBreakToggle = async (action: 'START' | 'END') => {
    if (!user || isUpdatingBreak) return;
    setIsUpdatingBreak(true);
    setFeedbackBanner(null);
    try {
      await submitBreakAction(action);
      await refreshAttendanceData(user.tenantId, user.id);
      setFeedbackBanner({
        tone: 'success',
        message:
          action === 'START'
            ? isEn
              ? 'Break started. Tap End Break when you resume work.'
              : 'Istirahat dimulai. Tekan Selesai Istirahat saat kembali bekerja.'
            : isEn
              ? 'Break ended. Net work hours updated.'
              : 'Istirahat selesai. Jam kerja bersih telah diperbarui.',
      });
    } catch (err) {
      setFeedbackBanner({
        tone: 'danger',
        message:
          err instanceof Error
            ? err.message
            : isEn
              ? 'Failed to update break status.'
              : 'Gagal memperbarui status istirahat.',
      });
    } finally {
      setIsUpdatingBreak(false);
    }
  };

  const handlePrintPayslip = async () => {
    const activePayslip = (slipSummary ?? monthlySummary)?.payslip;
    if (!activePayslip) return;
    const [sy, sm] = slipMonth.split('-');
    const periodLabel = new Date(Number(sy), Number(sm) - 1, 1).toLocaleDateString(
      isEn ? 'en-US' : 'id-ID',
      {
        month: 'long',
        year: 'numeric',
      },
    );
    const {
      baseSalary,
      attendanceAllowance: allowance,
      overtimePay,
      lateDeduction,
      netSalary,
    } = activePayslip;
    const safeFullName = escapeHtml(user.fullName);
    const safeTenantName = escapeHtml(user.tenant.name);
    const safeRole = escapeHtml(user.role);
    const safeEmail = escapeHtml(user.email);
    const safeBranch = escapeHtml(
      user.branch?.name ?? (isEn ? 'Field / Remote' : 'Lapangan / Remote'),
    );
    const safePeriod = escapeHtml(periodLabel);

    if (Platform.OS === 'web') {
      const win = (globalThis as unknown as { open?: (u?: string, t?: string) => Window | null }).open?.('', '_blank');
      if (win) {
        win.document.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Slip Gaji - ${safeFullName} (${safePeriod})</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #1C1917; max-width: 600px; margin: 32px auto; padding: 24px; }
  .header { border-bottom: 2px solid #1C1917; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: baseline; }
  .title { font-size: 20px; font-weight: 800; }
  .sub { font-size: 13px; color: #57534E; }
  .meta { margin-bottom: 20px; font-size: 14px; line-height: 1.6; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
  td { padding: 10px 0; border-bottom: 1px solid #E7E5E4; font-size: 14px; }
  td.val { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
  .total td { border-top: 2px solid #1C1917; border-bottom: none; font-size: 16px; font-weight: 800; padding-top: 14px; }
  .plus { color: #166534; }
  .minus { color: #991B1B; }
</style>
</head>
<body>
  <div class="header">
    <div><div class="title">ShiftPulse</div><div class="sub">${safeTenantName}</div></div>
    <div class="sub">${isEn ? 'Payslip' : 'Slip Gaji'}: ${safePeriod}</div>
  </div>
  <div class="meta">
    <strong>${safeFullName}</strong> (${safeRole})<br/>
    ${safeEmail} | ${safeBranch}
  </div>
  <table>
    <tr><td>${isEn ? 'Base Salary' : 'Gaji Pokok'}</td><td class="val">Rp ${baseSalary.toLocaleString('id-ID')}</td></tr>
    <tr><td>${isEn ? 'Attendance Allowance' : 'Tunjangan Kehadiran'}</td><td class="val plus">+ Rp ${allowance.toLocaleString('id-ID')}</td></tr>
    <tr><td>${isEn ? 'Overtime Pay' : 'Uang Lembur'}</td><td class="val plus">+ Rp ${overtimePay.toLocaleString('id-ID')}</td></tr>
    <tr><td>${isEn ? 'Late Deduction' : 'Potongan Terlambat'}</td><td class="val minus">- Rp ${lateDeduction.toLocaleString('id-ID')}</td></tr>
    <tr class="total"><td>${isEn ? 'Net Take-Home Pay' : 'Total Diterima'}</td><td class="val">Rp ${netSalary.toLocaleString('id-ID')}</td></tr>
  </table>
  <p class="sub">${isEn ? 'Generated by ShiftPulse Workforce Attendance' : 'Dicetak dari ShiftPulse Workforce Attendance'}</p>
</body>
</html>`);
        win.document.close();
        win.focus();
        win.print();
      }
      return;
    }

    await Share.share({
      title: `${isEn ? 'Payslip' : 'Slip Gaji'} ${periodLabel}`,
      message: [
        `ShiftPulse - ${user.tenant.name}`,
        `${isEn ? 'Payslip' : 'Slip Gaji'}: ${periodLabel}`,
        `${user.fullName} (${user.role})`,
        `${isEn ? 'Base Salary' : 'Gaji Pokok'}: Rp ${baseSalary.toLocaleString('id-ID')}`,
        `${isEn ? 'Attendance Allowance' : 'Tunjangan Kehadiran'}: +Rp ${allowance.toLocaleString('id-ID')}`,
        `${isEn ? 'Overtime Pay' : 'Uang Lembur'}: +Rp ${overtimePay.toLocaleString('id-ID')}`,
        `${isEn ? 'Late Deduction' : 'Potongan Terlambat'}: -Rp ${lateDeduction.toLocaleString('id-ID')}`,
        `${isEn ? 'Net Take-Home Pay' : 'Total Diterima'}: Rp ${netSalary.toLocaleString('id-ID')}`,
      ].join('\n'),
    });
  };

  const hour = new Date().getHours();
  const greeting = isEn
    ? hour < 11
      ? 'Good Morning'
      : hour < 15
        ? 'Good Afternoon'
        : hour < 18
          ? 'Good Evening'
          : 'Good Night'
    : hour < 11
      ? 'Selamat Pagi'
      : hour < 15
        ? 'Selamat Siang'
        : hour < 18
          ? 'Selamat Sore'
          : 'Selamat Malam';

  const clockInIso =
    todayAttendance?.clockInTime ?? queuedClockInToday?.clientCapturedAt;
  const clockOutIso =
    todayAttendance?.clockOutTime ?? queuedClockOutToday?.clientCapturedAt;
  const isOnBreak = Boolean(
    todayAttendance?.breakStartTime && !todayAttendance?.breakEndTime,
  );
  const completedBreakMins = todayAttendance?.breakDurationMins ?? 0;
  const activeBreakMs =
    isOnBreak && todayAttendance?.breakStartTime
      ? Math.max(0, nowTick - new Date(todayAttendance.breakStartTime).getTime())
      : 0;
  const totalBreakMs = completedBreakMins * 60_000 + activeBreakMs;

  const grossElapsedMs =
    hasClockedIn && clockInIso
      ? Math.max(
          0,
          (hasClockedOut && clockOutIso
            ? new Date(clockOutIso).getTime()
            : nowTick) - new Date(clockInIso).getTime(),
        )
      : 0;
  const elapsedMs = Math.max(0, grossElapsedMs - totalBreakMs);
  const elapsedHours = Math.floor(elapsedMs / 3_600_000);
  const elapsedMinutes = Math.floor((elapsedMs % 3_600_000) / 60_000);
  const shiftProgressPct = Math.min(
    100,
    Math.round((elapsedMs / (8 * 3_600_000)) * 100),
  );

  const notificationCount = announcements.length + offlineQueueItems.length;
  const canClockNow = Boolean(nextAction && geofence.canClockAttendance && !isSubmitting);
  const primaryCtaLabel = !nextAction
    ? isEn
      ? 'Today Shift Completed'
      : 'Presensi Hari Ini Selesai'
    : nextAction === 'CLOCK_OUT'
      ? isEn
        ? 'Clock Out with Selfie'
        : 'Clock Out dengan Selfie'
      : isEn
        ? 'Clock In with Selfie'
        : 'Clock In dengan Selfie';

  const webCursor =
    Platform.OS === 'web'
      ? ({ cursor: 'pointer' } as unknown as ViewStyle)
      : undefined;

  return (
    <ScrollView
      style={{ backgroundColor: palette.bg }}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={palette.accent}
          colors={[palette.accent]}
        />
      }
    >
      {/* Top Matte Obsidian Header + Hari Ini Card */}
      <View style={[styles.topHeader, { backgroundColor: palette.headerBg }]}>
        <View style={styles.greetingRow}>
          <View style={[styles.avatarBox, { backgroundColor: palette.headerSurface }]}>
            <PulseUserIcon size={22} color={palette.headerText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.greetingSub, { color: palette.headerTextMuted }]}>
              {greeting}
            </Text>
            <Text
              style={[styles.greetingName, { color: palette.headerText }]}
              numberOfLines={1}
            >
              {user.fullName}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setNotificationsSeen(true);
              setNotifModalVisible(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={
              isEn
                ? `Notifications (${notificationCount})`
                : `Notifikasi (${notificationCount})`
            }
            style={[
              styles.headerIconBtn,
              { backgroundColor: palette.headerSurface },
              webCursor,
            ]}
          >
            <PulseBellIcon size={20} color={palette.headerText} />
            {notificationCount > 0 && !notificationsSeen ? (
              <View
                style={[styles.bellCountBadge, { backgroundColor: palette.accent }]}
              >
                <Text
                  style={[styles.bellCountText, { color: palette.accentText }]}
                >
                  {notificationCount > 9 ? '9+' : notificationCount}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        {/* Hari Ini Card */}
        <View
          style={[
            styles.hariIniCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.hariIniTop}>
            <View style={styles.hariIniTitleCol}>
              <View style={styles.hariIniTitleRow}>
                <View
                  style={[
                    styles.statusDot,
                    {
                      backgroundColor: hasClockedOut
                        ? palette.successBorder
                        : hasClockedIn
                          ? palette.accent
                          : palette.textSecondary,
                    },
                  ]}
                />
                <Text style={[styles.hariIniTitle, { color: palette.textPrimary }]}>
                  {isEn ? 'Today' : 'Hari Ini'}
                </Text>
              </View>
              <Text style={[styles.hariIniDate, { color: palette.textSecondary }]}>
                {new Date().toLocaleDateString(isEn ? 'en-US' : 'id-ID', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </Text>
              <Pressable
                onPress={() => setJadwalModalVisible(true)}
                accessibilityRole="button"
                accessibilityLabel={isEn ? 'Open shift schedule' : 'Buka jadwal shift'}
                style={[styles.shiftInlineBtn, webCursor]}
              >
                <Text
                  style={[styles.shiftInlineText, { color: palette.accentSubtleText }]}
                  numberOfLines={1}
                >
                  {user.shift
                    ? `${user.shift.name} · ${user.shift.startTime}–${user.shift.endTime}`
                    : isEn
                      ? 'Flexible Shift'
                      : 'Shift Fleksibel'}
                </Text>
              </Pressable>
            </View>
            <LiveClockBadge />
          </View>

          <View style={styles.clockRow}>
            <View style={styles.clockCol}>
              <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                Clock In
              </Text>
              <Text style={[styles.clockTime, { color: palette.textPrimary }]}>
                {hasClockedIn ? formatTimeHHmm(clockInIso) : '--:--'}
              </Text>
              <StatusBadge
                label={
                  hasClockedIn
                    ? queuedClockInToday && !todayAttendance?.clockInTime
                      ? 'Pending Sync'
                      : isEn
                        ? 'Recorded'
                        : 'Tercatat'
                    : isEn
                      ? 'Not Yet'
                      : 'Belum Absen'
                }
                tone={
                  hasClockedIn
                    ? queuedClockInToday && !todayAttendance?.clockInTime
                      ? 'warning'
                      : 'success'
                    : 'neutral'
                }
              />
            </View>

            <View
              style={[styles.clockDivider, { backgroundColor: palette.border }]}
            />

            <View style={styles.clockCol}>
              <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                Clock Out
              </Text>
              <Text style={[styles.clockTime, { color: palette.textPrimary }]}>
                {hasClockedOut ? formatTimeHHmm(clockOutIso) : '--:--'}
              </Text>
              <StatusBadge
                label={
                  hasClockedOut
                    ? queuedClockOutToday && !todayAttendance?.clockOutTime
                      ? 'Pending Sync'
                      : isEn
                        ? 'Recorded'
                        : 'Tercatat'
                    : isEn
                      ? 'Not Yet'
                      : 'Belum Absen'
                }
                tone={
                  hasClockedOut
                    ? queuedClockOutToday && !todayAttendance?.clockOutTime
                      ? 'warning'
                      : 'success'
                    : 'neutral'
                }
              />
            </View>
          </View>

          {/* Primary Attendance Action CTA */}
          <Pressable
            onPress={handleOpenSelfieCapture}
            disabled={!canClockNow}
            accessibilityRole="button"
            accessibilityLabel={primaryCtaLabel}
            accessibilityState={{ disabled: !canClockNow }}
            style={({ pressed }) => [
              styles.primaryClockBtn,
              {
                backgroundColor: !canClockNow
                  ? palette.disabledBg
                  : pressed
                    ? palette.accentPressed
                    : palette.accent,
                borderColor: !canClockNow ? palette.border : palette.borderFocus,
              },
              Platform.OS === 'web'
                ? ({
                    cursor: canClockNow ? 'pointer' : 'not-allowed',
                  } as unknown as ViewStyle)
                : undefined,
            ]}
          >
            <PulseScanIcon
              size={22}
              color={!canClockNow ? palette.disabledText : palette.accentText}
            />
            <Text
              style={[
                styles.primaryClockBtnText,
                {
                  color: !canClockNow ? palette.disabledText : palette.accentText,
                },
              ]}
            >
              {primaryCtaLabel}
            </Text>
          </Pressable>

          {/* Break Tracking Row (flat divider inside Today card — no nested card) */}
          <View
            style={[
              styles.breakRow,
              {
                borderTopColor: palette.border,
              },
            ]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.scheduleTitle, { color: palette.textPrimary }]}>
                {isOnBreak
                  ? isEn
                    ? 'Currently on Break'
                    : 'Sedang Istirahat'
                  : isEn
                    ? 'Work Break'
                    : 'Waktu Istirahat'}
              </Text>
              <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                {!hasClockedIn
                  ? isEn
                    ? 'Clock in first to track break duration'
                    : 'Lakukan Clock-In terlebih dahulu untuk mencatat istirahat'
                  : hasClockedOut
                    ? completedBreakMins > 0
                      ? isEn
                        ? `Total break today: ${completedBreakMins}m`
                        : `Total istirahat hari ini: ${completedBreakMins} menit`
                      : isEn
                        ? 'Shift completed without recorded break'
                        : 'Shift selesai tanpa catatan istirahat'
                    : !todayAttendance
                      ? isEn
                        ? 'Available once offline Clock-In is synced'
                        : 'Tersedia setelah Clock-In offline tersinkronisasi'
                      : isOnBreak && todayAttendance.breakStartTime
                        ? isEn
                          ? `Started at ${formatTimeHHmm(todayAttendance.breakStartTime)}`
                          : `Dimulai pukul ${formatTimeHHmm(todayAttendance.breakStartTime)}`
                        : completedBreakMins > 0
                          ? isEn
                            ? `Recorded break: ${completedBreakMins}m`
                            : `Istirahat tercatat: ${completedBreakMins} menit`
                          : isEn
                            ? 'Track break duration for accurate net work hours'
                            : 'Catat istirahat untuk hitung jam kerja bersih'}
              </Text>
            </View>
            <AppButton
              label={
                isOnBreak
                  ? isEn
                    ? 'End Break'
                    : 'Selesai Istirahat'
                  : isEn
                    ? 'Start Break'
                    : 'Mulai Istirahat'
              }
              variant={isOnBreak ? 'primary' : 'secondary'}
              disabled={!hasClockedIn || hasClockedOut || !todayAttendance}
              loading={isUpdatingBreak}
              loadingLabel={isEn ? 'Saving...' : 'Menyimpan...'}
              onPress={() => {
                void handleBreakToggle(isOnBreak ? 'END' : 'START');
              }}
            />
          </View>

          <View style={styles.jamKerjaWrap}>
            <View style={styles.jamKerjaHeader}>
              <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                {isEn ? 'Work Hours' : 'Jam Kerja'}
              </Text>
              <Text style={[styles.jamKerjaValue, { color: palette.textPrimary }]}>
                {hasClockedIn
                  ? isEn
                    ? `${elapsedHours}h ${String(elapsedMinutes).padStart(2, '0')}m / 8h`
                    : `${elapsedHours}j ${String(elapsedMinutes).padStart(2, '0')}m / 8j`
                  : isEn
                    ? '-- / 8h'
                    : '-- / 8j'}
              </Text>
            </View>
            <View
              style={[
                styles.progressTrack,
                { backgroundColor: palette.surfaceElevated },
              ]}
            >
              <View
                style={[
                  styles.progressFill,
                  {
                    backgroundColor: palette.accent,
                    width: `${hasClockedIn ? shiftProgressPct : 0}%`,
                  },
                ]}
              />
            </View>
          </View>

          {blockReason ? (
            <View style={styles.blockReasonWrap}>
              <Text style={[styles.blockReasonText, { color: palette.textSecondary }]}>
                {blockReason}
              </Text>
              {nextAction && (geofence.latitude === null || !geofence.isWithinRadius) ? (
                <AppButton
                  label={isEn ? 'Refresh Location' : 'Perbarui Lokasi'}
                  variant="secondary"
                  onPress={() => {
                    void geofence.refreshLocation();
                  }}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.bodyContent}>
        {feedbackBanner ? (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.feedbackBox,
              {
                backgroundColor:
                  feedbackBanner.tone === 'success'
                    ? palette.successBg
                    : feedbackBanner.tone === 'warning'
                      ? palette.warningBg
                      : palette.dangerBg,
                borderColor:
                  feedbackBanner.tone === 'success'
                    ? palette.successBorder
                    : feedbackBanner.tone === 'warning'
                      ? palette.warningBorder
                      : palette.dangerBorder,
              },
            ]}
          >
            <Text
              style={[
                styles.feedbackText,
                {
                  color:
                    feedbackBanner.tone === 'success'
                      ? palette.successText
                      : feedbackBanner.tone === 'warning'
                        ? palette.warningText
                        : palette.dangerText,
                },
              ]}
            >
              {feedbackBanner.message}
            </Text>
          </View>
        ) : null}

        {/* Menu Cepat (4 non-redundant utility actions; Clock-In CTA is primary above) */}
        <Text style={[styles.sectionHeading, { color: palette.textPrimary }]}>
          {isEn ? 'Quick Actions' : 'Menu Cepat'}
        </Text>
        <View style={styles.quickMenuRow}>
          {[
            {
              label: isEn ? 'Leave' : 'Cuti',
              bg: palette.surfaceElevated,
              icon: (
                <PulseLeaveIcon
                  size={20}
                  color={palette.textPrimary}
                  accent={palette.accent}
                />
              ),
              onPress: () => router.push('/(tabs)/requests'),
            },
            {
              label: isEn ? 'Payslip' : 'Slip Gaji',
              bg: palette.surfaceElevated,
              icon: (
                <PulsePayslipIcon
                  size={20}
                  color={palette.textPrimary}
                  accent={palette.accent}
                />
              ),
              onPress: () => setSlipGajiVisible(true),
            },
            {
              label: isEn ? 'Overtime' : 'Lembur',
              bg: palette.surfaceElevated,
              icon: (
                <PulseOvertimeIcon
                  size={20}
                  color={palette.textPrimary}
                  accent={palette.accent}
                />
              ),
              onPress: () =>
                router.push({
                  pathname: '/(tabs)/requests',
                  params: { type: 'OVERTIME' },
                }),
            },
            {
              label: isEn ? 'Schedule' : 'Jadwal',
              bg: palette.surfaceElevated,
              icon: (
                <PulseCalendarIcon
                  size={20}
                  color={palette.textPrimary}
                  accent={palette.accent}
                />
              ),
              onPress: () => setJadwalModalVisible(true),
            },
          ].map((item) => (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              onPress={item.onPress}
              style={[
                styles.quickMenuTile,
                { backgroundColor: palette.surface, borderColor: palette.border },
                webCursor,
              ]}
            >
              <View style={[styles.quickMenuIcon, { backgroundColor: item.bg }]}>
                {item.icon}
              </View>
              <Text
                style={[styles.quickMenuLabel, { color: palette.textPrimary }]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Strip Kehadiran 7 Hari (Sen-Min) */}
        <Pressable
          onPress={() => router.push('/(tabs)/history')}
          accessibilityRole="button"
          accessibilityLabel={
            isEn ? 'Weekly attendance overview, open history' : 'Ringkasan kehadiran minggu ini, buka riwayat'
          }
          style={[
            styles.weekStripCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
            webCursor,
          ]}
        >
          <View style={styles.weekHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={[styles.scheduleTitle, { color: palette.textPrimary }]}>
                {isEn ? 'This Week Attendance' : 'Kehadiran Minggu Ini'}
              </Text>
              {(monthlySummary?.punctualityStreak ?? 0) > 0 ? (
                <StatusBadge
                  label={
                    isEn
                      ? `${monthlySummary?.punctualityStreak}d On-Time Streak`
                      : `Streak ${monthlySummary?.punctualityStreak} Hari Tepat`
                  }
                  tone="success"
                />
              ) : null}
            </View>
            <Text style={[styles.clockLabel, { color: palette.accentSubtleText }]}>
              {isEn ? 'See History' : 'Lihat Riwayat'}
            </Text>
          </View>
          <View style={styles.weekDaysRow}>
            {weekStrip.map((day) => {
              const dotColor = day.hasPending
                ? palette.warningBorder
                : day.status === 'LATE'
                  ? palette.warningBorder
                  : day.status === 'ON_TIME' || day.status === 'REMOTE'
                    ? palette.successBorder
                    : palette.disabledBg;
              return (
                <View
                  key={day.key}
                  style={[
                    styles.weekDayItem,
                    day.isToday
                      ? {
                          backgroundColor: palette.surfaceElevated,
                          borderColor: palette.borderFocus,
                          borderWidth: 1,
                        }
                      : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.weekDayLabel,
                      {
                        color: day.isToday
                          ? palette.textPrimary
                          : palette.textSecondary,
                        fontWeight: day.isToday ? '700' : '600',
                      },
                    ]}
                  >
                    {day.label}
                  </Text>
                  <Text
                    style={[
                      styles.weekDayNum,
                      { color: palette.textPrimary },
                    ]}
                  >
                    {day.dayNum}
                  </Text>
                  <View
                    style={[styles.weekDayDot, { backgroundColor: dotColor }]}
                  />
                </View>
              );
            })}
          </View>
        </Pressable>

        {/* Pengumuman Ringkas (1 baris, ketuk untuk lihat semua di Notifikasi) */}
        {(() => {
          const latestAnnouncement = announcements[0];
          if (!latestAnnouncement) return null;
          return (
            <Pressable
              onPress={() => {
                setNotificationsSeen(true);
                setNotifModalVisible(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={
                isEn
                  ? `View ${announcements.length} announcement(s)`
                  : `Lihat ${announcements.length} pengumuman`
              }
              style={[
                styles.scheduleCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
                webCursor,
              ]}
            >
              <View
                style={[
                  styles.summaryIcon,
                  { backgroundColor: palette.warningBg },
                ]}
              >
                <PulseMegaphoneIcon
                  size={18}
                  color={palette.accentSubtleText}
                  accent={palette.accent}
                />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  style={[styles.scheduleTitle, { color: palette.textPrimary }]}
                  numberOfLines={1}
                >
                  {latestAnnouncement.title}
                </Text>
                <Text
                  style={[styles.clockLabel, { color: palette.textSecondary }]}
                  numberOfLines={1}
                >
                  {announcements.length > 1
                    ? isEn
                      ? `+${announcements.length - 1} more · Tap to read`
                      : `+${announcements.length - 1} lainnya · Ketuk untuk baca`
                    : isEn
                      ? `${latestAnnouncement.createdBy.fullName} · Tap to read`
                      : `${latestAnnouncement.createdBy.fullName} · Ketuk untuk baca`}
                </Text>
              </View>
              <PulseChevronIcon size={18} color={palette.textSecondary} />
            </Pressable>
          );
        })()}

        {/* Ringkasan Bulan Ini (Unified Editorial Metric Ledger) */}
        <Text style={[styles.sectionHeading, { color: palette.textPrimary }]}>
          {isEn ? 'Monthly Summary' : 'Ringkasan Bulan Ini'}
        </Text>
        <View
          style={[
            styles.summaryLedger,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.summaryLedgerRow}>
            <View style={styles.summaryLedgerCell}>
              <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                {isEn ? 'Attendance' : 'Kehadiran'}
              </Text>
              <Text style={[styles.summaryValue, { color: palette.textPrimary }]}>
                {monthlySummary ? monthlySummary.presentDays : hasClockedIn ? 1 : 0}{' '}
                <Text style={[styles.summaryUnit, { color: palette.textSecondary }]}>
                  / 22 {isEn ? 'Days' : 'Hari'}
                </Text>
              </Text>
            </View>
            <View
              style={[styles.ledgerVertDivider, { backgroundColor: palette.border }]}
            />
            <View style={styles.summaryLedgerCell}>
              <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                {isEn ? 'Leave Left' : 'Sisa Cuti'}
              </Text>
              <Text style={[styles.summaryValue, { color: palette.textPrimary }]}>
                {monthlySummary ? monthlySummary.remainingLeaveDays : 12}{' '}
                <Text style={[styles.summaryUnit, { color: palette.textSecondary }]}>
                  {isEn ? 'Days' : 'Hari'}
                </Text>
              </Text>
            </View>
          </View>

          <View style={[styles.ledgerHorizDivider, { backgroundColor: palette.border }]} />

          <View style={styles.summaryLedgerRow}>
            <View style={styles.summaryLedgerCell}>
              <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                {isEn ? 'Overtime' : 'Lembur'}
              </Text>
              <Text style={[styles.summaryValue, { color: palette.textPrimary }]}>
                {monthlySummary ? monthlySummary.overtimeHours.toFixed(1) : '0.0'}{' '}
                <Text style={[styles.summaryUnit, { color: palette.textSecondary }]}>
                  {isEn ? 'Hrs' : 'Jam'}
                </Text>
              </Text>
            </View>
            <View
              style={[styles.ledgerVertDivider, { backgroundColor: palette.border }]}
            />
            <View style={styles.summaryLedgerCell}>
              <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                {isEn ? 'Late' : 'Terlambat'}
              </Text>
              <Text
                style={[
                  styles.summaryValue,
                  {
                    color:
                      (monthlySummary?.lateCount ??
                        (todayAttendance?.status === 'LATE' ? 1 : 0)) > 0
                        ? palette.dangerText
                        : palette.textPrimary,
                  },
                ]}
              >
                {monthlySummary
                  ? monthlySummary.lateCount
                  : todayAttendance?.status === 'LATE'
                    ? 1
                    : 0}{' '}
                <Text style={[styles.summaryUnit, { color: palette.textSecondary }]}>
                  {isEn ? 'Times' : 'Kali'}
                </Text>
              </Text>
            </View>
          </View>
        </View>

        {/* GPS & Geofence ringkas (otomatis terbuka bila ada kendala lokasi/radius) */}
        {(() => {
          const hasGpsIssue =
            geofence.isMockedLocation ||
            geofence.permissionStatus === 'DENIED' ||
            Boolean(geofence.error) ||
            (!user.isRemoteWorker &&
              geofence.latitude !== null &&
              !geofence.isWithinRadius);
          const expanded = showGpsDetails || hasGpsIssue;

          return (
            <View style={{ gap: 10 }}>
              <Pressable
                onPress={() => setShowGpsDetails((prev) => !prev)}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={
                  isEn
                    ? 'Toggle branch GPS details'
                    : 'Tampilkan atau sembunyikan detail GPS cabang'
                }
                style={[
                  styles.gpsCompactBar,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                  webCursor,
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={[styles.scheduleTitle, { color: palette.textPrimary }]}
                    numberOfLines={1}
                  >
                    {user.branch?.name ??
                      (user.isRemoteWorker
                        ? isEn
                          ? 'Remote / Field'
                          : 'Mode Remote / Lapangan'
                        : isEn
                          ? 'Branch'
                          : 'Cabang')}
                  </Text>
                  <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                    {geofence.distanceMeters !== null
                      ? `${Math.round(geofence.distanceMeters)}m / ${user.branch?.radiusMeters ?? 100}m`
                      : user.isRemoteWorker
                        ? isEn
                          ? 'No radius limit'
                          : 'Bebas radius'
                        : isEn
                          ? 'Checking GPS...'
                          : 'Memeriksa GPS...'}
                  </Text>
                </View>
                <StatusBadge
                  label={
                    geofence.isMockedLocation
                      ? isEn
                        ? 'Mock GPS'
                        : 'Lokasi Palsu'
                      : geofence.permissionStatus === 'DENIED'
                        ? isEn
                          ? 'Denied'
                          : 'Izin Ditolak'
                        : user.isRemoteWorker
                          ? 'Remote'
                          : geofence.isWithinRadius
                            ? isEn
                              ? 'In Radius'
                              : 'Dalam Radius'
                            : isEn
                              ? 'Out of Radius'
                              : 'Luar Radius'
                  }
                  tone={
                    geofence.isMockedLocation ||
                    geofence.permissionStatus === 'DENIED'
                      ? 'danger'
                      : user.isRemoteWorker || geofence.isWithinRadius
                        ? 'success'
                        : 'warning'
                  }
                />
                <Text style={[styles.gpsToggleText, { color: palette.accentSubtleText }]}>
                  {expanded
                    ? isEn
                      ? 'Hide'
                      : 'Tutup'
                    : isEn
                      ? 'Detail'
                      : 'Detail'}
                </Text>
              </Pressable>

              {expanded ? (
                <GeofenceTelemetryCard
                  branch={user.branch}
                  isRemoteWorker={user.isRemoteWorker}
                  geofence={geofence}
                />
              ) : null}
            </View>
          );
        })()}
      </View>

      <SelfieCaptureModal
        visible={cameraModalVisible}
        action={activeAction}
        employeeName={user.fullName}
        branchName={user.branch?.name ?? (isEn ? 'Field' : 'Lapangan')}
        latitude={geofence.latitude}
        longitude={geofence.longitude}
        distanceMeters={geofence.distanceMeters}
        radiusMeters={user.branch?.radiusMeters ?? 100}
        isRemoteWorker={user.isRemoteWorker}
        isSubmitting={isSubmitting}
        onClose={() => setCameraModalVisible(false)}
        onConfirmPhoto={handleConfirmSelfie}
      />

      {/* Modal Konfirmasi / Receipt Presensi */}
      <Modal
        visible={Boolean(receiptData)}
        transparent
        animationType="slide"
        onRequestClose={() => setReceiptData(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isEn ? 'Close receipt' : 'Tutup bukti presensi'}
            onPress={() => setReceiptData(null)}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: palette.surface,
                paddingBottom: Math.max(20, insets.bottom + 12),
              },
            ]}
          >
            <View style={[styles.sheetHandle, { backgroundColor: palette.border }]} />
            {receiptData ? (
              <>
                <View style={styles.weekHeaderRow}>
                  <Text style={[styles.sectionHeading, { color: palette.textPrimary }]}>
                    {receiptData.action === 'CLOCK_IN'
                      ? isEn
                        ? 'Clock-In Recorded'
                        : 'Clock-In Tercatat'
                      : isEn
                        ? 'Clock-Out Recorded'
                        : 'Clock-Out Tercatat'}
                  </Text>
                  <StatusBadge
                    label={
                      receiptData.mode === 'QUEUED_OFFLINE'
                        ? isEn
                          ? 'Saved Offline'
                          : 'Antrean Offline'
                        : isEn
                          ? 'Synced'
                          : 'Tersinkron'
                    }
                    tone={
                      receiptData.mode === 'QUEUED_OFFLINE' ? 'warning' : 'success'
                    }
                  />
                </View>

                <View style={styles.slipRow}>
                  <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                    {isEn ? 'Recorded Time' : 'Waktu Tercatat'}
                  </Text>
                  <Text style={[styles.scheduleTitle, { color: palette.textPrimary }]}>
                    {receiptData.timeLabel}
                  </Text>
                </View>
                <View style={styles.slipRow}>
                  <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                    {isEn ? 'Location' : 'Lokasi Tugas'}
                  </Text>
                  <Text style={[styles.scheduleTitle, { color: palette.textPrimary }]}>
                    {receiptData.branchName}
                  </Text>
                </View>
                <View style={styles.slipRow}>
                  <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                    {isEn ? 'GPS Verification' : 'Validasi GPS'}
                  </Text>
                  <Text style={[styles.scheduleTitle, { color: palette.textPrimary }]}>
                    {receiptData.isRemote
                      ? isEn
                        ? 'Remote Worker'
                        : 'Mode Remote'
                      : `${receiptData.distanceMeters}m`}
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                  <View style={{ flex: 1 }}>
                    <AppButton
                      label={isEn ? 'View History' : 'Lihat Riwayat'}
                      variant="secondary"
                      onPress={() => {
                        setReceiptData(null);
                        router.push('/(tabs)/history');
                      }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppButton
                      label={isEn ? 'Done' : 'Selesai'}
                      variant="primary"
                      onPress={() => setReceiptData(null)}
                    />
                  </View>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Modal Pusat Notifikasi */}
      <Modal
        visible={notifModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setNotifModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isEn ? 'Close notifications' : 'Tutup notifikasi'}
            onPress={() => setNotifModalVisible(false)}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: palette.surface,
                paddingBottom: Math.max(20, insets.bottom + 12),
              },
            ]}
          >
            <View style={[styles.sheetHandle, { backgroundColor: palette.border }]} />
            <View style={styles.weekHeaderRow}>
              <Text style={[styles.sectionHeading, { color: palette.textPrimary }]}>
                {isEn ? 'Notifications & Updates' : 'Notifikasi & Pembaruan'}
              </Text>
              <StatusBadge
                label={`${notificationCount}`}
                tone={notificationCount > 0 ? 'warning' : 'neutral'}
              />
            </View>

            {offlineQueueItems.length > 0 ? (
              <View
                style={[
                  styles.feedbackBox,
                  {
                    backgroundColor: palette.warningBg,
                    borderColor: palette.warningBorder,
                  },
                ]}
              >
                <Text style={[styles.feedbackText, { color: palette.warningText }]}>
                  {isEn
                    ? `${offlineQueueItems.length} offline attendance record(s) waiting to sync.`
                    : `${offlineQueueItems.length} data presensi offline menunggu sinkronisasi.`}
                </Text>
              </View>
            ) : null}

            {announcements.length === 0 && offlineQueueItems.length === 0 ? (
              <StateNotice
                kind="empty"
                title={isEn ? 'All Caught Up' : 'Belum Ada Notifikasi Baru'}
                description={
                  isEn
                    ? 'Branch announcements and offline sync alerts will appear here.'
                    : 'Pengumuman cabang dan status sinkronisasi offline akan tampil di sini.'
                }
              />
            ) : (
              <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 10 }}>
                {announcements.map((ann) => (
                  <View
                    key={ann.id}
                    style={[
                      styles.announcementCard,
                      {
                        backgroundColor: palette.surfaceElevated,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text style={[styles.scheduleTitle, { color: palette.textPrimary }]}>
                      {ann.title}
                    </Text>
                    <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                      {ann.createdBy.fullName} |{' '}
                      {new Date(ann.createdAt).toLocaleDateString(
                        isEn ? 'en-US' : 'id-ID',
                        { day: 'numeric', month: 'short' },
                      )}
                    </Text>
                    <Text style={[styles.blockReasonText, { color: palette.textPrimary }]}>
                      {ann.body}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            )}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <AppButton
                  label={isEn ? 'View Requests' : 'Lihat Izin'}
                  variant="secondary"
                  onPress={() => {
                    setNotifModalVisible(false);
                    router.push('/(tabs)/requests');
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <AppButton
                  label={isEn ? 'Close' : 'Tutup'}
                  variant="primary"
                  onPress={() => setNotifModalVisible(false)}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Slip Gaji (Multi-Month) */}
      <Modal
        visible={slipGajiVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSlipGajiVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isEn ? 'Close payslip' : 'Tutup slip gaji'}
            onPress={() => setSlipGajiVisible(false)}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: palette.surface,
                paddingBottom: Math.max(20, insets.bottom + 12),
              },
            ]}
          >
            <View style={[styles.sheetHandle, { backgroundColor: palette.border }]} />
            <View style={styles.weekHeaderRow}>
              <Text style={[styles.sectionHeading, { color: palette.textPrimary }]}>
                {isEn ? 'Payslip' : 'Slip Gaji'}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={isEn ? 'Previous month' : 'Bulan sebelumnya'}
                  onPress={() => setSlipMonth((m) => shiftMonthKey(m, -1))}
                  style={[
                    styles.miniStepBtn,
                    {
                      backgroundColor: palette.surfaceElevated,
                      borderColor: palette.border,
                    },
                    webCursor,
                  ]}
                >
                  <Text style={[styles.scheduleTitle, { color: palette.textPrimary }]}>
                    {'<'}
                  </Text>
                </Pressable>
                <Text style={[styles.scheduleTitle, { color: palette.textPrimary }]}>
                  {slipMonth}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={isEn ? 'Next month' : 'Bulan berikutnya'}
                  onPress={() => setSlipMonth((m) => shiftMonthKey(m, 1))}
                  style={[
                    styles.miniStepBtn,
                    {
                      backgroundColor: palette.surfaceElevated,
                      borderColor: palette.border,
                    },
                    webCursor,
                  ]}
                >
                  <Text style={[styles.scheduleTitle, { color: palette.textPrimary }]}>
                    {'>'}
                  </Text>
                </Pressable>
              </View>
            </View>
            <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
              {user.fullName} | {user.role}
              {isLoadingSlip ? (isEn ? ' | Loading...' : ' | Memuat...') : ''}
            </Text>
            {isLoadingSlip ? (
              <StateNotice
                kind="loading"
                title={isEn ? 'Loading Payslip' : 'Memuat Slip Gaji'}
                description={
                  isEn
                    ? `Fetching payroll summary for ${slipMonth}...`
                    : `Mengambil ringkasan gaji untuk periode ${slipMonth}...`
                }
              />
            ) : !(slipSummary ?? monthlySummary)?.payslip ? (
              <StateNotice
                kind="empty"
                title={isEn ? 'Payslip Unavailable' : 'Slip Gaji Belum Tersedia'}
                description={
                  isEn
                    ? `No payroll data was returned for ${slipMonth}. Check your connection or try another month.`
                    : `Data gaji untuk periode ${slipMonth} belum tersedia. Periksa koneksi Anda atau pilih bulan lain.`
                }
              />
            ) : (
              <>
                <View style={styles.slipRow}>
                  <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                    {isEn ? 'Base Salary' : 'Gaji Pokok'}
                  </Text>
                  <Text style={[styles.scheduleTitle, { color: palette.textPrimary }]}>
                    Rp {(slipSummary ?? monthlySummary)!.payslip!.baseSalary.toLocaleString('id-ID')}
                  </Text>
                </View>
                <View style={styles.slipRow}>
                  <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                    {isEn ? 'Attendance Allowance' : 'Tunjangan Kehadiran'}
                  </Text>
                  <Text style={[styles.scheduleTitle, { color: palette.successText }]}>
                    + Rp {(slipSummary ?? monthlySummary)!.payslip!.attendanceAllowance.toLocaleString('id-ID')}
                  </Text>
                </View>
                <View style={styles.slipRow}>
                  <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                    {isEn ? 'Overtime Pay' : 'Uang Lembur'}
                  </Text>
                  <Text style={[styles.scheduleTitle, { color: palette.successText }]}>
                    + Rp {(slipSummary ?? monthlySummary)!.payslip!.overtimePay.toLocaleString('id-ID')}
                  </Text>
                </View>
                <View style={styles.slipRow}>
                  <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                    {isEn ? 'Late Deduction' : 'Potongan Terlambat'}
                  </Text>
                  <Text style={[styles.scheduleTitle, { color: palette.dangerText }]}>
                    - Rp {(slipSummary ?? monthlySummary)!.payslip!.lateDeduction.toLocaleString('id-ID')}
                  </Text>
                </View>
                <View
                  style={[
                    styles.slipRow,
                    { borderTopWidth: 1, borderTopColor: palette.border, paddingTop: 10 },
                  ]}
                >
                  <Text style={[styles.hariIniTitle, { color: palette.textPrimary }]}>
                    {isEn ? 'Net Take-Home Pay' : 'Total Diterima'}
                  </Text>
                  <Text style={[styles.hariIniTitle, { color: palette.accentSubtleText }]}>
                    Rp {(slipSummary ?? monthlySummary)!.payslip!.netSalary.toLocaleString('id-ID')}
                  </Text>
                </View>
              </>
            )}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <AppButton
                  label={isEn ? 'Print / Save PDF' : 'Cetak / Simpan PDF'}
                  variant="secondary"
                  disabled={isLoadingSlip || !(slipSummary ?? monthlySummary)?.payslip}
                  onPress={() => {
                    void handlePrintPayslip();
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <AppButton
                  label={isEn ? 'Close' : 'Tutup'}
                  variant="primary"
                  onPress={() => setSlipGajiVisible(false)}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Jadwal Shift Mingguan & Tukar Shift */}
      <Modal
        visible={jadwalModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setJadwalModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isEn ? 'Close shift schedule' : 'Tutup jadwal shift'}
            onPress={() => setJadwalModalVisible(false)}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: palette.surface,
                maxHeight: '88%',
                paddingBottom: Math.max(20, insets.bottom + 12),
              },
            ]}
          >
            <View style={[styles.sheetHandle, { backgroundColor: palette.border }]} />
            <Text style={[styles.sectionHeading, { color: palette.textPrimary }]}>
              {isEn ? 'Weekly Shift Roster & Swap' : 'Roster Shift Mingguan & Tukar Shift'}
            </Text>

            <ScrollView
              style={{ flexShrink: 1 }}
              contentContainerStyle={{ gap: 12, paddingBottom: 8 }}
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
              showsVerticalScrollIndicator
            >
              {(rosterData?.days ?? []).map((day) => {
                const dayLabel = (isEn ? WEEKDAY_LABELS_EN : WEEKDAY_LABELS_ID)[
                  day.dayOfWeek - 1
                ];
                return (
                  <View key={day.dayOfWeek} style={styles.slipRow}>
                    <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                      {dayLabel}
                    </Text>
                    <Text style={[styles.scheduleTitle, { color: palette.textPrimary }]}>
                      {day.shift
                        ? `${day.shift.name} (${day.shift.startTime}-${day.shift.endTime})`
                        : isEn
                          ? 'Day Off'
                          : 'Libur'}
                    </Text>
                  </View>
                );
              })}

              {rosterData && rosterData.colleagues.length > 0 ? (
                <View
                  style={{
                    borderTopWidth: 1,
                    borderTopColor: palette.border,
                    paddingTop: 12,
                    gap: 10,
                  }}
                >
                  <Text style={[styles.scheduleTitle, { color: palette.textPrimary }]}>
                    {isEn ? 'Request Shift Swap' : 'Ajukan Tukar Shift'}
                  </Text>
                  <View style={styles.swapChipGrid}>
                    {rosterData.colleagues.map((col) => {
                      const active = swapTargetId === col.id;
                      return (
                        <Pressable
                          key={col.id}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: active }}
                          onPress={() => setSwapTargetId(col.id)}
                          style={[
                            styles.swapChip,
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
                              fontWeight: '700',
                            }}
                          >
                            {col.fullName}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <AppTextInput
                    label={isEn ? 'Swap Date (YYYY-MM-DD)' : 'Tanggal Tukar (YYYY-MM-DD)'}
                    value={swapDate}
                    onChangeText={setSwapDate}
                    placeholder="2026-12-20"
                  />
                  <AppTextInput
                    label={isEn ? 'Reason' : 'Alasan Tukar Shift'}
                    value={swapReason}
                    onChangeText={setSwapReason}
                    placeholder={
                      isEn ? 'Explain why you need to swap...' : 'Tuliskan alasan tukar shift...'
                    }
                  />
                  {swapFeedback ? (
                    <Text style={[styles.clockLabel, { color: palette.accentSubtleText }]}>
                      {swapFeedback}
                    </Text>
                  ) : null}
                  <AppButton
                    label={isEn ? 'Submit Swap Request' : 'Kirim Pengajuan Tukar Shift'}
                    variant="secondary"
                    loading={isSubmittingSwap}
                    loadingLabel={isEn ? 'Submitting...' : 'Mengirim...'}
                    onPress={async () => {
                      setSwapFeedback(null);
                      if (!swapTargetId || swapReason.trim().length < 5) {
                        setSwapFeedback(
                          isEn
                            ? 'Select a colleague and enter a reason (min 5 chars).'
                            : 'Pilih rekan kerja dan isi alasan minimal 5 karakter.',
                        );
                        return;
                      }
                      setIsSubmittingSwap(true);
                      try {
                        const created = await createShiftSwap({
                          targetUserId: swapTargetId,
                          date: swapDate.trim(),
                          reason: swapReason.trim(),
                        });
                        setShiftSwaps((prev) => [created, ...prev]);
                        setSwapReason('');
                        setSwapFeedback(
                          isEn
                            ? 'Shift swap request sent to supervisor.'
                            : 'Pengajuan tukar shift terkirim ke supervisor.',
                        );
                      } catch (err) {
                        setSwapFeedback(
                          err instanceof Error
                            ? err.message
                            : isEn
                              ? 'Failed to submit shift swap.'
                              : 'Gagal mengirim tukar shift.',
                        );
                      } finally {
                        setIsSubmittingSwap(false);
                      }
                    }}
                  />
                </View>
              ) : null}

              {shiftSwaps.length > 0 ? (
                <View style={{ gap: 6 }}>
                  <Text style={[styles.clockLabel, { color: palette.textSecondary }]}>
                    {isEn ? 'Recent Swap Requests' : 'Riwayat Tukar Shift'}
                  </Text>
                  {shiftSwaps.slice(0, 3).map((sw) => (
                    <View key={sw.id} style={styles.slipRow}>
                      <Text style={[styles.clockLabel, { color: palette.textPrimary }]}>
                        {sw.date.slice(0, 10)} | {sw.targetUser.fullName}
                      </Text>
                      <StatusBadge
                        label={sw.status}
                        tone={
                          sw.status === 'APPROVED'
                            ? 'success'
                            : sw.status === 'REJECTED'
                              ? 'danger'
                              : 'warning'
                        }
                      />
                    </View>
                  ))}
                </View>
              ) : null}
            </ScrollView>

            <AppButton
              label={isEn ? 'Close' : 'Tutup'}
              variant="primary"
              onPress={() => setJadwalModalVisible(false)}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  emptyWrap: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
  },
  scrollContent: {
    paddingBottom: 32,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  topHeader: {
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 22,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    gap: 16,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  avatarBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greetingSub: {
    fontSize: 13,
    fontWeight: '500',
  },
  greetingName: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  headerIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellCountBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 18,
    height: 18,
    borderRadius: 999,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellCountText: {
    fontSize: 10,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  hariIniCard: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 18,
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 4,
  },
  hariIniTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  hariIniTitleCol: {
    gap: 2,
    flex: 1,
  },
  hariIniTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  hariIniTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  hariIniDate: {
    fontSize: 12,
    fontWeight: '500',
  },
  shiftInlineBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 2,
  },
  shiftInlineText: {
    fontSize: 12,
    fontWeight: '600',
  },
  gpsCompactBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  gpsToggleText: {
    fontSize: 12,
    fontWeight: '700',
  },
  clockRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
    gap: 12,
  },
  clockCol: {
    flex: 1,
    gap: 6,
  },
  clockDivider: {
    width: 1,
    marginVertical: 4,
  },
  clockLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  clockTime: {
    fontSize: 24,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  primaryClockBtn: {
    minHeight: 50,
    borderRadius: RADII.button,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  primaryClockBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  breakRow: {
    paddingTop: 12,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  jamKerjaWrap: {
    gap: 6,
  },
  jamKerjaHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  jamKerjaValue: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  blockReasonWrap: {
    gap: 8,
  },
  blockReasonText: {
    fontSize: 13,
    lineHeight: 18,
  },
  bodyContent: {
    padding: 16,
    gap: 16,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '700',
  },
  quickMenuRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  quickMenuTile: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
  },
  quickMenuIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickMenuLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  weekStripCard: {
    padding: 14,
    borderRadius: RADII.card,
    borderWidth: 1,
    gap: 10,
  },
  weekHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  weekDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
  },
  weekDayItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    gap: 4,
  },
  weekDayLabel: {
    fontSize: 12,
  },
  weekDayNum: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  weekDayDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  scheduleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  scheduleIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scheduleTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  summaryLedger: {
    borderRadius: RADII.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  summaryLedgerRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  summaryLedgerCell: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 4,
  },
  ledgerVertDivider: {
    width: 1,
  },
  ledgerHorizDivider: {
    height: 1,
  },
  summaryIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  summaryUnit: {
    fontSize: 12,
    fontWeight: '500',
  },
  feedbackBox: {
    padding: 14,
    borderRadius: RADII.card,
    borderWidth: 1,
  },
  feedbackText: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    padding: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    gap: 12,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 999,
    alignSelf: 'center',
  },
  slipRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  announcementCard: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
  },
  announcementHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  miniStepBtn: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swapChipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  swapChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
  },
});
