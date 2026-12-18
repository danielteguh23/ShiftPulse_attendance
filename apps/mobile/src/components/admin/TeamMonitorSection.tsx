import React, { useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import {
  AppButton,
  AppTextInput,
  InitialAvatar,
  StateNotice,
  StatusBadge,
} from '@/components/AppPrimitives';
import { SkeletonCardList } from '@/components/SkeletonCard';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';
import type {
  MonthlyTeamRecapEntry,
  TeamMonitorEntry,
} from '@/types/attendance';
import { formatTimeHHmm } from '@/utils/date';

export type TeamStatusFilter = 'ALL' | 'PRESENT' | 'LATE' | 'ON_LEAVE' | 'ABSENT';
export type TeamViewMode = 'TODAY' | 'MONTHLY';

export interface TeamMonitorSectionProps {
  teamViewMode: TeamViewMode;
  onChangeViewMode: (mode: TeamViewMode) => void;
  teamDate: string;
  teamEntries: TeamMonitorEntry[];
  filteredTeamEntries: TeamMonitorEntry[];
  teamStatusFilter: TeamStatusFilter;
  onChangeStatusFilter: (filter: TeamStatusFilter) => void;
  teamSearch: string;
  onChangeSearch: (value: string) => void;
  exportMonth: string;
  onStepExportMonth: (delta: number) => void;
  isExportingCsv: boolean;
  onExportCsv: () => void;
  exportFeedback: string | null;
  isLoadingTeam: boolean;
  teamError: string | null;
  onReloadTeam: () => void;
  onPreviewPhoto: (entry: TeamMonitorEntry) => void;
  monthlyRecap: MonthlyTeamRecapEntry[];
  isLoadingMonthlyRecap: boolean;
  monthlyRecapError: string | null;
  onReloadMonthlyRecap: () => void;
}

const TEAM_PAGE_SIZE = 25;

export function TeamMonitorSection({
  teamViewMode,
  onChangeViewMode,
  teamDate,
  teamEntries,
  filteredTeamEntries,
  teamStatusFilter,
  onChangeStatusFilter,
  teamSearch,
  onChangeSearch,
  exportMonth,
  onStepExportMonth,
  isExportingCsv,
  onExportCsv,
  exportFeedback,
  isLoadingTeam,
  teamError,
  onReloadTeam,
  onPreviewPhoto,
  monthlyRecap,
  isLoadingMonthlyRecap,
  monthlyRecapError,
  onReloadMonthlyRecap,
}: TeamMonitorSectionProps) {
  const palette = useThemeStore((state) => state.palette);
  const isEn = useLanguageStore((state) => state.language) === 'en';
  const [visibleLimit, setVisibleLimit] = useState(TEAM_PAGE_SIZE);

  useEffect(() => {
    setVisibleLimit(TEAM_PAGE_SIZE);
  }, [teamViewMode, teamStatusFilter, teamSearch]);

  const visibleMonthlyRecap = useMemo(
    () => monthlyRecap.slice(0, visibleLimit),
    [monthlyRecap, visibleLimit],
  );
  const visibleTeamEntries = useMemo(
    () => filteredTeamEntries.slice(0, visibleLimit),
    [filteredTeamEntries, visibleLimit],
  );

  const presentCount = teamEntries.filter(
    (e) => e.monitorStatus === 'PRESENT' || e.monitorStatus === 'REMOTE',
  ).length;
  const lateCount = teamEntries.filter((e) => e.monitorStatus === 'LATE').length;
  const leaveCount = teamEntries.filter((e) => e.monitorStatus === 'ON_LEAVE').length;
  const absentCount = teamEntries.filter((e) => e.monitorStatus === 'ABSENT').length;

  // Compact per-branch attendance breakdown for quick operational scanning.
  const branchBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; total: number; present: number }>();
    for (const entry of teamEntries) {
      const name =
        entry.user.branch?.name ?? (isEn ? 'No Branch' : 'Tanpa Cabang');
      const cur = map.get(name) ?? { name, total: 0, present: 0 };
      cur.total += 1;
      if (
        entry.monitorStatus === 'PRESENT' ||
        entry.monitorStatus === 'REMOTE' ||
        entry.monitorStatus === 'LATE'
      ) {
        cur.present += 1;
      }
      map.set(name, cur);
    }
    return Array.from(map.values());
  }, [teamEntries, isEn]);

  const webCursor =
    Platform.OS === 'web'
      ? ({ cursor: 'pointer' } as unknown as ViewStyle)
      : undefined;

  return (
    <View style={styles.sectionWrap}>
      <View style={styles.sectionHeaderRow}>
        <View style={styles.headerTextCol}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
            {isEn ? "Today's Team Attendance" : 'Kehadiran Tim Hari Ini'}
          </Text>
          <Text style={[styles.sectionSub, { color: palette.textSecondary }]}>
            {teamDate
              ? isEn
                ? `Operational date: ${teamDate}`
                : `Tanggal operasional: ${teamDate}`
              : isEn
                ? 'Real-time status of all organization members'
                : 'Status real-time seluruh anggota organisasi'}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <View style={styles.monthPickerInline}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isEn ? 'Previous export month' : 'Bulan ekspor sebelumnya'
              }
              onPress={() => onStepExportMonth(-1)}
              style={[
                styles.monthStepBtn,
                { backgroundColor: palette.surface, borderColor: palette.border },
                webCursor,
              ]}
            >
              <Text style={[styles.summaryItem, { color: palette.textPrimary }]}>
                {'<'}
              </Text>
            </Pressable>
            <Text style={[styles.summaryItem, { color: palette.textPrimary }]}>
              {exportMonth}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isEn ? 'Next export month' : 'Bulan ekspor berikutnya'
              }
              onPress={() => onStepExportMonth(1)}
              style={[
                styles.monthStepBtn,
                { backgroundColor: palette.surface, borderColor: palette.border },
                webCursor,
              ]}
            >
              <Text style={[styles.summaryItem, { color: palette.textPrimary }]}>
                {'>'}
              </Text>
            </Pressable>
          </View>
          <AppButton
            label={isEn ? 'Export CSV' : 'Ekspor CSV'}
            variant="primary"
            loading={isExportingCsv}
            loadingLabel={isEn ? 'Preparing CSV...' : 'Menyiapkan CSV...'}
            onPress={onExportCsv}
          />
        </View>
      </View>

      <View style={styles.viewModeRow}>
        {(
          [
            { id: 'TODAY' as const, label: isEn ? 'Today Live' : 'Hari Ini' },
            {
              id: 'MONTHLY' as const,
              label: isEn
                ? `Monthly Recap (${exportMonth})`
                : `Rekap Bulanan (${exportMonth})`,
            },
          ]
        ).map((tab) => {
          const active = teamViewMode === tab.id;
          return (
            <Pressable
              key={tab.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onChangeViewMode(tab.id)}
              style={[
                styles.viewModeChip,
                {
                  backgroundColor: active ? palette.accent : palette.surface,
                  borderColor: active ? palette.borderFocus : palette.border,
                },
                webCursor,
              ]}
            >
              <Text
                style={[
                  styles.summaryItem,
                  { color: active ? palette.accentText : palette.textPrimary },
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {exportFeedback ? (
        <View
          style={[
            styles.infoBox,
            {
              backgroundColor: palette.successBg,
              borderColor: palette.successBorder,
            },
          ]}
        >
          <Text style={[styles.infoText, { color: palette.successText }]}>
            {exportFeedback}
          </Text>
        </View>
      ) : null}

      {teamViewMode === 'MONTHLY' ? (
        isLoadingMonthlyRecap ? (
          <SkeletonCardList
            count={3}
            accessibilityLabel={
              isEn ? 'Loading monthly team recap' : 'Memuat rekap bulanan tim'
            }
          />
        ) : monthlyRecapError ? (
          <StateNotice
            kind="error"
            title={
              isEn ? 'Failed to Load Monthly Recap' : 'Gagal Memuat Rekap Bulanan'
            }
            description={monthlyRecapError}
            actionLabel={isEn ? 'Try Again' : 'Coba Lagi'}
            onAction={onReloadMonthlyRecap}
          />
        ) : monthlyRecap.length === 0 ? (
          <StateNotice
            kind="empty"
            title={isEn ? 'No Recap Data Yet' : 'Belum Ada Data Rekap'}
            description={
              isEn
                ? `No employee attendance summary available for ${exportMonth}.`
                : `Belum ada ringkasan kehadiran karyawan pada periode ${exportMonth}.`
            }
          />
        ) : (
          <>
            {visibleMonthlyRecap.map((row) => {
            const workHours = Math.floor(row.totalWorkMinutes / 60);
            const workMins = row.totalWorkMinutes % 60;
            return (
              <View
                key={row.user.id}
                style={[
                  styles.memberCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <View style={styles.memberHeader}>
                  <View style={styles.memberIdentity}>
                    <InitialAvatar fullName={row.user.fullName} size={38} />
                    <View style={styles.memberTextCol}>
                      <Text
                        style={[
                          styles.memberName,
                          { color: palette.textPrimary },
                        ]}
                      >
                        {row.user.fullName}
                      </Text>
                      <Text
                        style={[
                          styles.memberMeta,
                          { color: palette.textSecondary },
                        ]}
                      >
                        {row.user.branch?.name ??
                          (isEn ? 'No Branch' : 'Tanpa Cabang')}{' '}
                        | {row.user.role}
                      </Text>
                    </View>
                  </View>
                  <StatusBadge
                    label={
                      isEn
                        ? `${row.presentDays} Present`
                        : `${row.presentDays} Hari Hadir`
                    }
                    tone={row.presentDays > 0 ? 'success' : 'neutral'}
                  />
                </View>

                <View style={styles.branchSummaryRow}>
                  <View
                    style={[
                      styles.branchSummaryChip,
                      {
                        backgroundColor: palette.surfaceElevated,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text style={[styles.memberMeta, { color: palette.textPrimary }]}>
                      {isEn ? 'On Time' : 'Tepat'}:{' '}
                      <Text style={{ fontWeight: '800' }}>{row.onTimeDays}</Text>
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.branchSummaryChip,
                      {
                        backgroundColor: palette.surfaceElevated,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text style={[styles.memberMeta, { color: palette.textPrimary }]}>
                      {isEn ? 'Late' : 'Telat'}:{' '}
                      <Text style={{ fontWeight: '800' }}>
                        {row.lateDays}x ({row.totalLateMinutes}m)
                      </Text>
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.branchSummaryChip,
                      {
                        backgroundColor: palette.surfaceElevated,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text style={[styles.memberMeta, { color: palette.textPrimary }]}>
                      {isEn ? 'Leave' : 'Izin'}:{' '}
                      <Text style={{ fontWeight: '800' }}>
                        {row.approvedLeaveDays}d
                      </Text>
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.branchSummaryChip,
                      {
                        backgroundColor: palette.surfaceElevated,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text style={[styles.memberMeta, { color: palette.textPrimary }]}>
                      {isEn ? 'Net Hours' : 'Jam Bersih'}:{' '}
                      <Text style={{ fontWeight: '800' }}>
                        {workHours}
                        {isEn ? 'h' : 'j'} {workMins}m
                      </Text>
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}
          {monthlyRecap.length > visibleLimit ? (
            <AppButton
              label={
                isEn
                  ? `Show More (${monthlyRecap.length - visibleLimit} remaining)`
                  : `Tampilkan Lebih Banyak (${monthlyRecap.length - visibleLimit} tersisa)`
              }
              variant="secondary"
              onPress={() => setVisibleLimit((prev) => prev + TEAM_PAGE_SIZE)}
            />
          ) : null}
        </>
        )
      ) : isLoadingTeam ? (
        <SkeletonCardList
          count={3}
          accessibilityLabel={
            isEn ? 'Loading team attendance' : 'Memuat kehadiran tim'
          }
        />
      ) : teamError ? (
        <StateNotice
          kind="error"
          title={isEn ? 'Failed to Load Team Monitor' : 'Gagal Memuat Monitor Tim'}
          description={teamError}
          actionLabel={isEn ? 'Try Again' : 'Coba Lagi'}
          onAction={onReloadTeam}
        />
      ) : teamEntries.length === 0 ? (
        <StateNotice
          kind="empty"
          title={isEn ? 'No Registered Members' : 'Belum Ada Anggota Terdaftar'}
          description={
            isEn
              ? 'This organization has no active employee records yet.'
              : 'Organisasi ini belum memiliki data karyawan aktif.'
          }
        />
      ) : (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.statusFilterRow}
          >
            {(
              [
                {
                  id: 'ALL' as const,
                  label: `${isEn ? 'All' : 'Semua'} (${teamEntries.length})`,
                },
                {
                  id: 'PRESENT' as const,
                  label: `${isEn ? 'Present' : 'Hadir'} (${presentCount})`,
                },
                {
                  id: 'LATE' as const,
                  label: `${isEn ? 'Late' : 'Terlambat'} (${lateCount})`,
                },
                {
                  id: 'ON_LEAVE' as const,
                  label: `${isEn ? 'On Leave' : 'Izin'} (${leaveCount})`,
                },
                {
                  id: 'ABSENT' as const,
                  label: `${isEn ? 'Absent' : 'Belum Absen'} (${absentCount})`,
                },
              ]
            ).map((chip) => {
              const active = teamStatusFilter === chip.id;
              return (
                <Pressable
                  key={chip.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => onChangeStatusFilter(chip.id)}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: active ? palette.accent : palette.surface,
                      borderColor: active ? palette.borderFocus : palette.border,
                    },
                    webCursor,
                  ]}
                >
                  <Text
                    style={[
                      styles.summaryItem,
                      {
                        color: active ? palette.accentText : palette.textPrimary,
                      },
                    ]}
                  >
                    {chip.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <AppTextInput
            label={
              isEn
                ? 'Search Team Member or Branch'
                : 'Cari Karyawan atau Cabang'
            }
            value={teamSearch}
            onChangeText={onChangeSearch}
            placeholder={
              isEn
                ? 'Type name or branch...'
                : 'Ketik nama karyawan atau cabang...'
            }
          />

          <View
            style={[
              styles.sectionCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.punctualityHeader}>
              <Text style={[styles.memberName, { color: palette.textPrimary }]}>
                {isEn
                  ? 'Team Punctuality Rate'
                  : 'Tingkat Ketepatan Waktu Tim'}
              </Text>
              <Text style={[styles.infoText, { color: palette.accentSubtleText }]}>
                {Math.round((presentCount / teamEntries.length) * 100)}%{' '}
                {isEn ? 'On Time' : 'Tepat Waktu'}
              </Text>
            </View>
            <View
              style={[
                styles.punctualityTrack,
                { backgroundColor: palette.surfaceElevated },
              ]}
            >
              {presentCount > 0 ? (
                <View
                  style={{
                    flex: presentCount,
                    backgroundColor: palette.successBorder,
                  }}
                />
              ) : null}
              {lateCount > 0 ? (
                <View
                  style={{
                    flex: lateCount,
                    backgroundColor: palette.warningBorder,
                  }}
                />
              ) : null}
              {leaveCount > 0 ? (
                <View
                  style={{
                    flex: leaveCount,
                    backgroundColor: palette.textSecondary,
                  }}
                />
              ) : null}
              {absentCount > 0 ? (
                <View
                  style={{
                    flex: absentCount,
                    backgroundColor: palette.dangerBorder,
                  }}
                />
              ) : null}
            </View>

            {branchBreakdown.length > 0 ? (
              <View style={styles.branchSummaryRow}>
                {branchBreakdown.map((item) => (
                  <View
                    key={item.name}
                    style={[
                      styles.branchSummaryChip,
                      {
                        backgroundColor: palette.surfaceElevated,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.memberMeta, { color: palette.textPrimary }]}
                    >
                      {item.name}:{' '}
                      <Text style={{ fontWeight: '800' }}>
                        {item.present}/{item.total}
                      </Text>
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          {filteredTeamEntries.length === 0 ? (
            <StateNotice
              kind="empty"
              title={
                isEn
                  ? 'No Matching Team Members'
                  : 'Tidak Ada Anggota Sesuai Filter'
              }
              description={
                isEn
                  ? 'Try clearing the search query or switching the status filter to All.'
                  : 'Coba hapus kata kunci pencarian atau pilih filter status Semua.'
              }
            />
          ) : (
            <>
              {visibleTeamEntries.map((entry) => {
              const statusConfig = {
                PRESENT: {
                  label: isEn ? 'On Time' : 'Hadir Tepat Waktu',
                  tone: 'success' as const,
                },
                REMOTE: {
                  label: isEn ? 'Remote Present' : 'Hadir Remote',
                  tone: 'success' as const,
                },
                LATE: {
                  label: isEn
                    ? `Late ${entry.attendance?.lateMinutes ?? 0}m`
                    : `Terlambat ${entry.attendance?.lateMinutes ?? 0}m`,
                  tone: 'warning' as const,
                },
                ON_LEAVE: {
                  label: isEn
                    ? `On Leave (${entry.leaveType ?? 'Approved'})`
                    : `Izin (${entry.leaveType ?? 'Disetujui'})`,
                  tone: 'neutral' as const,
                },
                ABSENT: {
                  label: isEn ? 'Not Clocked In' : 'Belum Absen',
                  tone: 'danger' as const,
                },
              }[entry.monitorStatus];

              return (
                <View
                  key={entry.user.id}
                  style={[
                    styles.memberCard,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <View style={styles.memberHeader}>
                    <View style={styles.memberIdentity}>
                      <InitialAvatar fullName={entry.user.fullName} size={38} />
                      <View style={styles.memberTextCol}>
                        <Text
                          style={[
                            styles.memberName,
                            { color: palette.textPrimary },
                          ]}
                        >
                          {entry.user.fullName}
                        </Text>
                        <Text
                          style={[
                            styles.memberMeta,
                            { color: palette.textSecondary },
                          ]}
                        >
                          {entry.user.branch?.name ??
                            (isEn ? 'No Branch' : 'Tanpa Cabang')}{' '}
                          |{' '}
                          {entry.user.shift
                            ? `${entry.user.shift.startTime}-${entry.user.shift.endTime}`
                            : 'Non-Shift'}
                        </Text>
                      </View>
                    </View>
                    <StatusBadge
                      label={statusConfig.label}
                      tone={statusConfig.tone}
                    />
                  </View>

                  {entry.attendance ? (
                    <View style={{ gap: 8 }}>
                      <Text
                        style={[
                          styles.attendanceLine,
                          { color: palette.textSecondary },
                        ]}
                      >
                        {isEn ? 'In' : 'Masuk'}:{' '}
                        {formatTimeHHmm(entry.attendance.clockInTime)} |{' '}
                        {isEn ? 'Out' : 'Pulang'}:{' '}
                        {formatTimeHHmm(entry.attendance.clockOutTime)} |{' '}
                        {isEn ? 'Distance' : 'Jarak'}:{' '}
                        {Math.round(entry.attendance.clockInDistanceM)}m
                      </Text>
                      {entry.attendance.clockInPhotoUrl ||
                      entry.attendance.clockOutPhotoUrl ? (
                        <AppButton
                          label={
                            isEn ? 'View Attendance Photo' : 'Lihat Foto Presensi'
                          }
                          variant="secondary"
                          onPress={() => onPreviewPhoto(entry)}
                        />
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
            {filteredTeamEntries.length > visibleLimit ? (
              <AppButton
                label={
                  isEn
                    ? `Show More (${filteredTeamEntries.length - visibleLimit} remaining)`
                    : `Tampilkan Lebih Banyak (${filteredTeamEntries.length - visibleLimit} tersisa)`
                }
                variant="secondary"
                onPress={() => setVisibleLimit((prev) => prev + TEAM_PAGE_SIZE)}
              />
            ) : null}
          </>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionWrap: {
    gap: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    flexWrap: 'wrap',
  },
  headerTextCol: {
    flex: 1,
    minWidth: 200,
    gap: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  sectionSub: {
    fontSize: 13,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  monthPickerInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  monthStepBtn: {
    width: 44,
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
  presetChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.button,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  summaryItem: {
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
  sectionCard: {
    padding: 16,
    borderRadius: RADII.card,
    borderWidth: 1,
    gap: 10,
  },
  punctualityHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  punctualityTrack: {
    height: 10,
    borderRadius: 999,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  branchSummaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  branchSummaryChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  memberCard: {
    padding: 16,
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
  },
  attendanceLine: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  viewModeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  viewModeChip: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADII.button,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
});
