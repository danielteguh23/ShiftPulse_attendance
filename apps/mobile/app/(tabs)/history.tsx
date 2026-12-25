import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  AppButton,
  StateNotice,
  StatusBadge,
} from '@/components/AppPrimitives';
import { SkeletonCardList } from '@/components/SkeletonCard';
import { useAuthStore } from '@/stores/authStore';
import { useLanguageStore } from '@/stores/languageStore';
import { useShiftStore } from '@/stores/shiftStore';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';
import type { AttendanceRecord } from '@/types/attendance';
import { formatTimeHHmm, formatWorkDuration, toLocalDateKey } from '@/utils/date';

type HistoryFilter = 'ALL' | 'ON_TIME' | 'LATE' | 'PENDING';

const DAYS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const DAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function shiftMonthString(yearMonth: string, deltaMonths: number): string {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const target = new Date(year, monthIdx + deltaMonths, 1);
  const nextYear = target.getFullYear();
  const nextMonth = String(target.getMonth() + 1).padStart(2, '0');
  return `${nextYear}-${nextMonth}`;
}

function formatMonthHeading(yearMonth: string, isEn: boolean): string {
  const [yStr, mStr] = yearMonth.split('-');
  const date = new Date(Number(yStr), Number(mStr) - 1, 1);
  return date.toLocaleDateString(isEn ? 'en-US' : 'id-ID', {
    month: 'long',
    year: 'numeric',
  });
}

export default function AttendanceHistoryScreen() {
  const router = useRouter();
  const palette = useThemeStore((state) => state.palette);
  const isEn = useLanguageStore((state) => state.language) === 'en';
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);

  const monthlyLogs = useShiftStore((state) => state.monthlyLogs);
  const offlineQueueItems = useShiftStore((state) => state.offlineQueueItems);
  const selectedMonth = useShiftStore((state) => state.selectedMonth);
  const isLoadingLogs = useShiftStore((state) => state.isLoadingLogs);
  const error = useShiftStore((state) => state.error);
  const refreshAttendanceData = useShiftStore(
    (state) => state.refreshAttendanceData,
  );

  const [activeFilter, setActiveFilter] = useState<HistoryFilter>('ALL');
  const [selectedRecord, setSelectedRecord] = useState<AttendanceRecord | null>(
    null,
  );
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (user) {
      void refreshAttendanceData(user.tenantId, user.id, selectedMonth);
    }
  }, [user, selectedMonth, refreshAttendanceData]);

  useEffect(() => {
    if (!selectedRecord || Platform.OS !== 'web') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedRecord(null);
      }
    };
    globalThis.addEventListener?.('keydown', onKeyDown as EventListener);
    return () => {
      globalThis.removeEventListener?.('keydown', onKeyDown as EventListener);
    };
  }, [selectedRecord]);

  const handleChangeMonth = (delta: number) => {
    if (!user) return;
    const nextMonth = shiftMonthString(selectedMonth, delta);
    void refreshAttendanceData(user.tenantId, user.id, nextMonth);
  };

  const onRefresh = useCallback(async () => {
    if (!user) return;
    setRefreshing(true);
    try {
      await refreshAttendanceData(user.tenantId, user.id, selectedMonth);
    } finally {
      setRefreshing(false);
    }
  }, [user, selectedMonth, refreshAttendanceData]);

  const logByDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const log of monthlyLogs) {
      map.set(log.date.slice(0, 10), log);
    }
    return map;
  }, [monthlyLogs]);

  const queuedDates = useMemo(
    () =>
      new Set(offlineQueueItems.map((item) => item.clientCapturedAt.slice(0, 10))),
    [offlineQueueItems],
  );

  const calendarCells = useMemo(() => {
    const [yStr, mStr] = selectedMonth.split('-');
    const year = Number(yStr);
    const month = Number(mStr) - 1;
    const firstDay = new Date(year, month, 1);
    const totalDays = new Date(year, month + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: ({ key: string; day: number } | null)[] = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= totalDays; day += 1) {
      cells.push({ key: toLocalDateKey(new Date(year, month, day)), day });
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }, [selectedMonth]);

  const onTimeLogs = useMemo(
    () =>
      monthlyLogs.filter(
        (r) => r.status === 'ON_TIME' || r.status === 'REMOTE',
      ),
    [monthlyLogs],
  );
  const lateLogs = useMemo(
    () => monthlyLogs.filter((r) => r.status === 'LATE'),
    [monthlyLogs],
  );

  const filteredLogs = useMemo(() => {
    if (activeFilter === 'ON_TIME') return onTimeLogs;
    if (activeFilter === 'LATE') return lateLogs;
    if (activeFilter === 'PENDING') return [];
    return monthlyLogs;
  }, [activeFilter, monthlyLogs, onTimeLogs, lateLogs]);

  const todayKey = toLocalDateKey();
  const webCursor =
    Platform.OS === 'web'
      ? ({ cursor: 'pointer' } as unknown as ViewStyle)
      : undefined;

  const listData =
    activeFilter === 'PENDING' || isLoadingLogs || Boolean(error)
      ? []
      : filteredLogs;

  const listHeader = (
    <View style={styles.headerStack}>
      {/* Month Navigator */}
      <View
        style={[
          styles.filterBar,
          {
            backgroundColor: palette.surface,
            borderColor: palette.border,
          },
        ]}
      >
        <AppButton
          label={isEn ? 'Previous' : 'Sebelumnya'}
          variant="secondary"
          onPress={() => handleChangeMonth(-1)}
        />
        <View style={styles.monthLabelWrap}>
          <Text style={[styles.monthCaption, { color: palette.textSecondary }]}>
            {isEn ? 'Summary Period' : 'Periode Rekap'}
          </Text>
          <Text style={[styles.monthTitle, { color: palette.textPrimary }]}>
            {formatMonthHeading(selectedMonth, isEn)}
          </Text>
        </View>
        <AppButton
          label={isEn ? 'Next' : 'Berikutnya'}
          variant="secondary"
          onPress={() => handleChangeMonth(1)}
        />
      </View>

      {/* Mini Monthly Attendance Calendar */}
      <View
        style={[
          styles.calendarCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.calendarHeader}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
            {isEn ? 'Attendance Calendar' : 'Kalender Kehadiran'}
          </Text>
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View
                style={[styles.legendDot, { backgroundColor: palette.successBorder }]}
              />
              <Text style={[styles.legendLabel, { color: palette.textSecondary }]}>
                {isEn ? 'On Time' : 'Tepat'}
              </Text>
            </View>
            <View style={styles.legendItem}>
              <View
                style={[styles.legendDot, { backgroundColor: palette.warningBorder }]}
              />
              <Text style={[styles.legendLabel, { color: palette.textSecondary }]}>
                {isEn ? 'Late' : 'Telat'}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.weekdayRow}>
          {(isEn ? DAYS_EN : DAYS_ID).map((dayLabel) => (
            <Text
              key={dayLabel}
              style={[styles.weekdayCell, { color: palette.textSecondary }]}
            >
              {dayLabel}
            </Text>
          ))}
        </View>

        <View style={styles.calendarGrid}>
          {calendarCells.map((cell, idx) => {
            if (!cell) {
              return <View key={`blank-${idx}`} style={styles.dayCell} />;
            }
            const record = logByDate.get(cell.key);
            const hasQueued = queuedDates.has(cell.key);
            const isToday = cell.key === todayKey;
            const dotColor = record
              ? record.status === 'LATE'
                ? palette.warningBorder
                : palette.successBorder
              : hasQueued
                ? palette.accent
                : null;

            return (
              <Pressable
                key={cell.key}
                disabled={!record}
                accessibilityRole={record ? 'button' : 'text'}
                accessibilityLabel={`${cell.key}${record ? ` (${record.status})` : ''}`}
                onPress={() => {
                  if (record) setSelectedRecord(record);
                }}
                style={[
                  styles.dayCell,
                  isToday
                    ? {
                        backgroundColor: palette.surfaceElevated,
                        borderColor: palette.borderFocus,
                        borderWidth: 1,
                      }
                    : null,
                  record ? webCursor : undefined,
                ]}
              >
                <Text
                  style={[
                    styles.dayNumText,
                    {
                      color: record
                        ? palette.textPrimary
                        : palette.textSecondary,
                      fontWeight: record || isToday ? '700' : '500',
                    },
                  ]}
                >
                  {cell.day}
                </Text>
                <View
                  style={[
                    styles.calDot,
                    {
                      backgroundColor: dotColor ?? 'transparent',
                    },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterChipsRow}
      >
        {(
          [
            {
              id: 'ALL' as const,
              label: `${isEn ? 'All' : 'Semua'} (${monthlyLogs.length})`,
            },
            {
              id: 'ON_TIME' as const,
              label: `${isEn ? 'On Time' : 'Tepat Waktu'} (${onTimeLogs.length})`,
            },
            {
              id: 'LATE' as const,
              label: `${isEn ? 'Late' : 'Terlambat'} (${lateLogs.length})`,
            },
            {
              id: 'PENDING' as const,
              label: `Pending Sync (${offlineQueueItems.length})`,
            },
          ]
        ).map((chip) => {
          const active = activeFilter === chip.id;
          return (
            <Pressable
              key={chip.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setActiveFilter(chip.id)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active
                    ? palette.accent
                    : palette.surface,
                  borderColor: active ? palette.borderFocus : palette.border,
                },
                webCursor,
              ]}
            >
              <Text
                style={{
                  color: active ? palette.accentText : palette.textPrimary,
                  fontSize: 13,
                  fontWeight: '700',
                }}
              >
                {chip.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Offline Queue Section */}
      {offlineQueueItems.length > 0 &&
      (activeFilter === 'ALL' || activeFilter === 'PENDING') ? (
        <View style={styles.sectionBlock}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
            {isEn
              ? `Device Offline Queue (${offlineQueueItems.length})`
              : `Antrean Offline di Perangkat (${offlineQueueItems.length})`}
          </Text>
          {offlineQueueItems.map((item) => (
            <View
              key={item.idempotencyKey}
              style={[
                styles.logCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.warningBorder,
                },
              ]}
            >
              <View style={styles.cardHeader}>
                <Text style={[styles.logDate, { color: palette.textPrimary }]}>
                  {item.action === 'CLOCK_IN'
                    ? isEn
                      ? 'Local Clock-In'
                      : 'Clock-In Lokal'
                    : isEn
                      ? 'Local Clock-Out'
                      : 'Clock-Out Lokal'}
                </Text>
                <StatusBadge
                  label={
                    item.syncStatus === 'FAILED'
                      ? isEn
                        ? `Sync Failed (Attempt ${item.retryCount}x)`
                        : `Gagal Sync (Coba ${item.retryCount}x)`
                      : 'Pending Sync'
                  }
                  tone={item.syncStatus === 'FAILED' ? 'danger' : 'warning'}
                />
              </View>
              <Text style={[styles.logDetail, { color: palette.textSecondary }]}>
                {isEn ? 'Recorded at' : 'Waktu rekam'}:{' '}
                {new Date(item.clientCapturedAt).toLocaleString(
                  isEn ? 'en-US' : 'id-ID',
                )}{' '}
                | {isEn ? 'Distance' : 'Jarak'}: {Math.round(item.distanceMeters)}m
              </Text>
              {item.lastError ? (
                <Text style={[styles.errorNote, { color: palette.dangerText }]}>
                  {isEn ? 'Note' : 'Catatan'}: {item.lastError}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {activeFilter === 'PENDING' && offlineQueueItems.length === 0 ? (
        <StateNotice
          kind="empty"
          title={isEn ? 'No Pending Sync Items' : 'Semua Data Sudah Tersinkronisasi'}
          description={
            isEn
              ? 'All local attendance records have been synced with the server.'
              : 'Seluruh catatan presensi lokal sudah berhasil dikirim ke server.'
          }
        />
      ) : null}

      {activeFilter !== 'PENDING' ? (
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          {isEn ? 'Synced Records' : 'Catatan Tersinkronisasi'}
        </Text>
      ) : null}
    </View>
  );

  const listEmpty =
    activeFilter === 'PENDING' ? undefined : isLoadingLogs ? (
      <SkeletonCardList
        count={3}
        accessibilityLabel={
          isEn ? 'Loading attendance history' : 'Memuat riwayat kehadiran'
        }
      />
    ) : error ? (
      <StateNotice
        kind="error"
        title={isEn ? 'Failed to Load History' : 'Gagal Memuat Riwayat'}
        description={error}
        actionLabel={isEn ? 'Reload History' : 'Muat Ulang Riwayat'}
        onAction={() => {
          if (user) {
            void refreshAttendanceData(user.tenantId, user.id, selectedMonth);
          }
        }}
      />
    ) : (
      <StateNotice
        kind="empty"
        title={
          activeFilter === 'ALL'
            ? isEn
              ? 'No Attendance Records Yet'
              : 'Belum Ada Catatan Presensi'
            : isEn
              ? 'No Matching Records'
              : 'Tidak Ada Catatan Sesuai Filter'
        }
        description={
          activeFilter === 'ALL'
            ? isEn
              ? `No attendance records found for ${formatMonthHeading(selectedMonth, isEn)}. Open the Home tab to clock in.`
              : `Tidak ada data kehadiran pada ${formatMonthHeading(selectedMonth, isEn)}. Buka tab Presensi untuk mencatat jam kerja Anda.`
            : isEn
              ? 'Try switching to All to see other attendance entries this month.'
              : 'Coba pilih filter Semua untuk melihat seluruh catatan kehadiran bulan ini.'
        }
      />
    );

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <FlatList
        data={listData}
        keyExtractor={(record) => record.id}
        style={{ backgroundColor: palette.bg }}
        contentContainerStyle={styles.scrollContent}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={palette.accent}
            colors={[palette.accent]}
          />
        }
        renderItem={({ item: record }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => setSelectedRecord(record)}
            style={[
              styles.logCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
              webCursor,
            ]}
          >
            <View style={styles.cardHeader}>
              <View>
                <Text style={[styles.logDate, { color: palette.textPrimary }]}>
                  {new Date(record.date).toLocaleDateString(
                    isEn ? 'en-US' : 'id-ID',
                    {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    },
                  )}
                </Text>
                <Text style={[styles.branchText, { color: palette.textSecondary }]}>
                  {record.branch?.name ??
                    (isEn ? 'Registered Branch' : 'Cabang Terdaftar')}
                </Text>
              </View>

              <View style={styles.badgeGroup}>
                <StatusBadge
                  label={
                    record.status === 'LATE'
                      ? isEn
                        ? `Late ${record.lateMinutes}m`
                        : `Terlambat ${record.lateMinutes}m`
                      : record.status === 'REMOTE'
                        ? 'Remote'
                        : isEn
                          ? 'On Time'
                          : 'Tepat Waktu'
                  }
                  tone={record.status === 'LATE' ? 'warning' : 'success'}
                />
                <StatusBadge
                  label={record.isSyncedFromOffline ? 'Synced (Offline)' : 'Synced'}
                  tone="neutral"
                />
              </View>
            </View>

            <View
              style={[
                styles.metricsGrid,
                {
                  backgroundColor: palette.surfaceElevated,
                  borderColor: palette.border,
                },
              ]}
            >
              <View style={styles.metricCell}>
                <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>
                  {isEn ? 'Clock In' : 'Jam Masuk'}
                </Text>
                <Text style={[styles.metricVal, { color: palette.textPrimary }]}>
                  {formatTimeHHmm(record.clockInTime)}
                </Text>
              </View>
              <View style={styles.metricCell}>
                <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>
                  {isEn ? 'Clock Out' : 'Jam Pulang'}
                </Text>
                <Text style={[styles.metricVal, { color: palette.textPrimary }]}>
                  {formatTimeHHmm(record.clockOutTime)}
                </Text>
              </View>
              <View style={styles.metricCell}>
                <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>
                  {isEn ? 'Total Hours' : 'Total Kerja'}
                </Text>
                <Text style={[styles.metricVal, { color: palette.textPrimary }]}>
                  {formatWorkDuration(record.clockInTime, record.clockOutTime, isEn)}
                </Text>
              </View>
              <View style={styles.metricCell}>
                <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>
                  {isEn ? 'Branch Distance' : 'Jarak Kantor'}
                </Text>
                <Text style={[styles.metricVal, { color: palette.textPrimary }]}>
                  {Math.round(record.clockInDistanceM)}m
                </Text>
              </View>
            </View>

            <Text style={[styles.tapHint, { color: palette.accentSubtleText }]}>
              {isEn
                ? 'Tap for selfie proof & clock correction'
                : 'Ketuk untuk lihat bukti foto & koreksi jam'}
            </Text>
          </Pressable>
        )}
      />

      {/* Attendance Detail Bottom Sheet */}
      <Modal
        visible={Boolean(selectedRecord)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedRecord(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isEn ? 'Close attendance detail' : 'Tutup detail kehadiran'}
            onPress={() => setSelectedRecord(null)}
            style={StyleSheet.absoluteFill}
          />
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end' }}
            pointerEvents="box-none"
          >
            <View
              style={[
                styles.modalSheet,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  paddingBottom: Math.max(20, insets.bottom + 12),
                },
              ]}
            >
              <View style={[styles.sheetHandle, { backgroundColor: palette.border }]} />
              {selectedRecord ? (
                <>
                  <View style={styles.cardHeader}>
                    <View>
                      <Text style={[styles.monthTitle, { color: palette.textPrimary }]}>
                        {new Date(selectedRecord.date).toLocaleDateString(
                          isEn ? 'en-US' : 'id-ID',
                          {
                            weekday: 'long',
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                          },
                        )}
                      </Text>
                      <Text
                        style={[styles.branchText, { color: palette.textSecondary }]}
                      >
                        {selectedRecord.branch?.name ??
                          (isEn ? 'Registered Branch' : 'Cabang Terdaftar')}
                      </Text>
                    </View>
                    <StatusBadge
                      label={
                        selectedRecord.status === 'LATE'
                          ? isEn
                            ? `Late ${selectedRecord.lateMinutes}m`
                            : `Terlambat ${selectedRecord.lateMinutes}m`
                          : selectedRecord.status === 'REMOTE'
                            ? 'Remote'
                            : isEn
                              ? 'On Time'
                              : 'Tepat Waktu'
                      }
                      tone={selectedRecord.status === 'LATE' ? 'warning' : 'success'}
                    />
                  </View>

                  <View
                    style={[
                      styles.metricsGrid,
                      {
                        backgroundColor: palette.surfaceElevated,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <View style={styles.metricCell}>
                      <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>
                        {isEn ? 'Clock In' : 'Jam Masuk'}
                      </Text>
                      <Text style={[styles.metricVal, { color: palette.textPrimary }]}>
                        {formatTimeHHmm(selectedRecord.clockInTime)}
                      </Text>
                    </View>
                    <View style={styles.metricCell}>
                      <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>
                        {isEn ? 'Clock Out' : 'Jam Pulang'}
                      </Text>
                      <Text style={[styles.metricVal, { color: palette.textPrimary }]}>
                        {formatTimeHHmm(selectedRecord.clockOutTime)}
                      </Text>
                    </View>
                    <View style={styles.metricCell}>
                      <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>
                        {isEn ? 'Duration' : 'Durasi Kerja'}
                      </Text>
                      <Text style={[styles.metricVal, { color: palette.textPrimary }]}>
                        {formatWorkDuration(
                          selectedRecord.clockInTime,
                          selectedRecord.clockOutTime,
                          isEn,
                        )}
                      </Text>
                    </View>
                    <View style={styles.metricCell}>
                      <Text style={[styles.metricLabel, { color: palette.textSecondary }]}>
                        {isEn ? 'GPS Distance' : 'Jarak GPS'}
                      </Text>
                      <Text style={[styles.metricVal, { color: palette.textPrimary }]}>
                        {Math.round(selectedRecord.clockInDistanceM)}m
                      </Text>
                    </View>
                  </View>

                  {selectedRecord.clockInPhotoUrl ? (
                    <View style={{ gap: 6 }}>
                      <Text
                        style={[styles.metricLabel, { color: palette.textSecondary }]}
                      >
                        {isEn ? 'Clock-In Selfie' : 'Foto Selfie Masuk'}
                      </Text>
                      <Image
                        source={{ uri: selectedRecord.clockInPhotoUrl }}
                        accessibilityLabel={
                          isEn
                            ? `Clock-in selfie on ${selectedRecord.date.slice(0, 10)}`
                            : `Foto selfie masuk tanggal ${selectedRecord.date.slice(0, 10)}`
                        }
                        style={styles.detailPhoto}
                        resizeMode="cover"
                      />
                    </View>
                  ) : null}

                  {selectedRecord.clockOutPhotoUrl ? (
                    <View style={{ gap: 6 }}>
                      <Text
                        style={[styles.metricLabel, { color: palette.textSecondary }]}
                      >
                        {isEn ? 'Clock-Out Selfie' : 'Foto Selfie Pulang'}
                      </Text>
                      <Image
                        source={{ uri: selectedRecord.clockOutPhotoUrl }}
                        accessibilityLabel={
                          isEn
                            ? `Clock-out selfie on ${selectedRecord.date.slice(0, 10)}`
                            : `Foto selfie pulang tanggal ${selectedRecord.date.slice(0, 10)}`
                        }
                        style={styles.detailPhoto}
                        resizeMode="cover"
                      />
                    </View>
                  ) : null}

                  <View style={styles.modalActionRow}>
                    <View style={{ flex: 1 }}>
                      <AppButton
                        label={
                          isEn ? 'Request Correction' : 'Ajukan Koreksi Jam'
                        }
                        variant={selectedRecord.clockOutTime ? 'secondary' : 'primary'}
                        onPress={() => {
                          const dateKey = selectedRecord.date.slice(0, 10);
                          setSelectedRecord(null);
                          router.push({
                            pathname: '/(tabs)/requests',
                            params: { type: 'CLOCK_CORRECTION', date: dateKey },
                          });
                        }}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppButton
                        label={isEn ? 'Close' : 'Tutup'}
                        variant={selectedRecord.clockOutTime ? 'primary' : 'secondary'}
                        onPress={() => setSelectedRecord(null)}
                      />
                    </View>
                  </View>
                </>
              ) : null}
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  headerStack: {
    gap: 16,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 999,
    alignSelf: 'center',
    marginBottom: 4,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 16,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  filterBar: {
    padding: 12,
    borderRadius: RADII.card,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  monthLabelWrap: {
    alignItems: 'center',
    flex: 1,
    minWidth: 120,
  },
  monthCaption: {
    fontSize: 12,
    fontWeight: '600',
  },
  monthTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  calendarCard: {
    padding: 14,
    borderRadius: RADII.card,
    borderWidth: 1,
    gap: 10,
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  legendRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  legendLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  weekdayCell: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    height: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dayNumText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  calDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  filterChipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.button,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sectionBlock: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  logCard: {
    padding: 16,
    borderRadius: RADII.card,
    borderWidth: 1,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    flexWrap: 'wrap',
  },
  logDate: {
    fontSize: 15,
    fontWeight: '700',
  },
  branchText: {
    fontSize: 13,
    marginTop: 2,
  },
  badgeGroup: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  logDetail: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  errorNote: {
    fontSize: 12,
    fontWeight: '600',
  },
  metricsGrid: {
    padding: 12,
    borderRadius: RADII.input,
    borderWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  metricCell: {
    minWidth: 110,
    gap: 2,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  metricVal: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  tapHint: {
    fontSize: 12,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.52)',
  },
  modalSheet: {
    padding: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    gap: 14,
  },
  detailPhoto: {
    width: '100%',
    height: 200,
    borderRadius: 12,
  },
  modalActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
