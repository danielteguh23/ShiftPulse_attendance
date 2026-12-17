import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  AppButton,
  AppTextInput,
  StateNotice,
  StatusBadge,
} from '@/components/AppPrimitives';
import { PulseCalendarIcon } from '@/components/BrandIcons';
import { DatePickerModal } from '@/components/DatePickerModal';
import { SkeletonCardList } from '@/components/SkeletonCard';
import {
  createLeaveRequest,
  fetchLeaveRequests,
} from '@/services/requestService';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';
import type { LeaveRequestRecord, LeaveRequestType } from '@/types/request';
import { toLocalDateKey } from '@/utils/date';

type RequestFilter = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

const REQUEST_TYPES: {
  value: LeaveRequestType;
  idLabel: string;
  enLabel: string;
}[] = [
  { value: 'SICK', idLabel: 'Izin Sakit', enLabel: 'Sick Leave' },
  { value: 'ANNUAL_LEAVE', idLabel: 'Cuti Tahunan', enLabel: 'Annual Leave' },
  { value: 'OVERTIME', idLabel: 'Lembur', enLabel: 'Overtime' },
  {
    value: 'CLOCK_CORRECTION',
    idLabel: 'Koreksi Jam Absen',
    enLabel: 'Clock Correction',
  },
];

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function getRequestTypeLabel(type: LeaveRequestType, isEn: boolean): string {
  const found = REQUEST_TYPES.find((item) => item.value === type);
  if (!found) return type;
  return isEn ? found.enLabel : found.idLabel;
}

export default function LeaveAndCorrectionScreen() {
  const { type: initialType, date: initialDate } = useLocalSearchParams<{
    type?: string;
    date?: string;
  }>();
  const palette = useThemeStore((state) => state.palette);
  const isEn = useLanguageStore((state) => state.language) === 'en';

  const [requests, setRequests] = useState<LeaveRequestRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<RequestFilter>('ALL');

  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [selectedType, setSelectedType] = useState<LeaveRequestType>('SICK');
  const [startDate, setStartDate] = useState(() => toLocalDateKey());
  const [endDate, setEndDate] = useState(() => toLocalDateKey());
  const [correctedClockIn, setCorrectedClockIn] = useState('');
  const [correctedClockOut, setCorrectedClockOut] = useState('');
  const [timeCorrectionError, setTimeCorrectionError] = useState<string | null>(
    null,
  );
  const [reason, setReason] = useState('');
  const [pickerTarget, setPickerTarget] = useState<'START' | 'END' | null>(null);

  const [startDateError, setStartDateError] = useState<string | null>(null);
  const [endDateError, setEndDateError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (
      initialType === 'OVERTIME' ||
      initialType === 'SICK' ||
      initialType === 'ANNUAL_LEAVE' ||
      initialType === 'CLOCK_CORRECTION'
    ) {
      setSelectedType(initialType);
      setIsComposerOpen(true);
    }
    if (initialDate && DATE_REGEX.test(initialDate)) {
      setStartDate(initialDate);
      setEndDate(initialDate);
    }
  }, [initialType, initialDate]);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetchLeaveRequests();
      setRequests(res.requests);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to load leave requests.'
            : 'Gagal memuat daftar pengajuan izin.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [isEn]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetchLeaveRequests();
      setRequests(res.requests);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to load leave requests.'
            : 'Gagal memuat daftar pengajuan izin.',
      );
    } finally {
      setRefreshing(false);
    }
  }, [isEn]);

  const counts = useMemo(
    () => ({
      ALL: requests.length,
      PENDING: requests.filter((r) => r.status === 'PENDING').length,
      APPROVED: requests.filter((r) => r.status === 'APPROVED').length,
      REJECTED: requests.filter((r) => r.status === 'REJECTED').length,
    }),
    [requests],
  );

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'ALL') return requests;
    return requests.filter((item) => item.status === statusFilter);
  }, [requests, statusFilter]);

  const handleSubmit = async () => {
    setStartDateError(null);
    setEndDateError(null);
    setTimeCorrectionError(null);
    setReasonError(null);
    setSubmitError(null);
    setSubmitSuccess(null);

    const trimmedStart = startDate.trim();
    const trimmedEnd = endDate.trim();
    const trimmedReason = reason.trim();
    const trimmedIn = correctedClockIn.trim();
    const trimmedOut = correctedClockOut.trim();
    let hasError = false;

    if (!DATE_REGEX.test(trimmedStart)) {
      setStartDateError(
        isEn
          ? 'Select a valid start date (YYYY-MM-DD).'
          : 'Pilih tanggal mulai yang valid (YYYY-MM-DD).',
      );
      hasError = true;
    }
    if (!DATE_REGEX.test(trimmedEnd)) {
      setEndDateError(
        isEn
          ? 'Select a valid end date (YYYY-MM-DD).'
          : 'Pilih tanggal selesai yang valid (YYYY-MM-DD).',
      );
      hasError = true;
    } else if (DATE_REGEX.test(trimmedStart) && trimmedEnd < trimmedStart) {
      setEndDateError(
        isEn
          ? 'End date cannot be earlier than start date.'
          : 'Tanggal selesai tidak boleh mendahului tanggal mulai.',
      );
      hasError = true;
    }

    if (selectedType === 'CLOCK_CORRECTION') {
      if (trimmedIn && !HHMM_REGEX.test(trimmedIn)) {
        setTimeCorrectionError(
          isEn
            ? 'Clock-In correction must use 24h HH:mm format (e.g. 08:55).'
            : 'Jam masuk koreksi harus berformat 24 jam HH:mm (contoh: 08:55).',
        );
        hasError = true;
      } else if (trimmedOut && !HHMM_REGEX.test(trimmedOut)) {
        setTimeCorrectionError(
          isEn
            ? 'Clock-Out correction must use 24h HH:mm format (e.g. 17:05).'
            : 'Jam pulang koreksi harus berformat 24 jam HH:mm (contoh: 17:05).',
        );
        hasError = true;
      }
    }

    if (trimmedReason.length < 5) {
      setReasonError(
        isEn
          ? 'Please enter a reason of at least 5 characters.'
          : 'Tuliskan alasan pengajuan minimal 5 karakter.',
      );
      hasError = true;
    }

    if (hasError) {
      return;
    }

    setIsSubmitting(true);
    try {
      const { request } = await createLeaveRequest({
        type: selectedType,
        startDate: trimmedStart,
        endDate: trimmedEnd,
        reason: trimmedReason,
        ...(selectedType === 'CLOCK_CORRECTION' && trimmedIn
          ? { correctedClockIn: trimmedIn }
          : {}),
        ...(selectedType === 'CLOCK_CORRECTION' && trimmedOut
          ? { correctedClockOut: trimmedOut }
          : {}),
      });

      setRequests((prev) => [request, ...prev]);
      setReason('');
      setCorrectedClockIn('');
      setCorrectedClockOut('');
      setIsComposerOpen(false);
      setSubmitSuccess(
        isEn
          ? 'Request submitted and awaiting supervisor approval.'
          : 'Pengajuan berhasil dikirim dan menunggu persetujuan supervisor.',
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to submit request.'
            : 'Gagal mengirim pengajuan.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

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
            onRefresh={onRefresh}
            tintColor={palette.accent}
            colors={[palette.accent]}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={[styles.screenTitle, { color: palette.textPrimary }]}>
              {isEn ? 'Leave & Clock Correction' : 'Izin, Cuti, & Koreksi Absen'}
            </Text>
            <Text style={[styles.screenSub, { color: palette.textSecondary }]}>
              {isEn
                ? 'Submit sick leave, annual leave, overtime, or missed Clock-Out corrections.'
                : 'Ajukan izin sakit, cuti tahunan, lembur, atau koreksi jam Clock-Out yang terlewat.'}
            </Text>
          </View>
          <AppButton
            label={
              isComposerOpen
                ? isEn
                  ? 'Close Form'
                  : 'Tutup Formulir'
                : isEn
                  ? 'New Request'
                  : 'Ajukan Izin Baru'
            }
            variant={isComposerOpen ? 'secondary' : 'primary'}
            onPress={() => {
              setIsComposerOpen((prev) => !prev);
              setSubmitError(null);
            }}
          />
        </View>

        {submitSuccess ? (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.bannerBox,
              {
                backgroundColor: palette.successBg,
                borderColor: palette.successBorder,
              },
            ]}
          >
            <Text style={[styles.bannerText, { color: palette.successText }]}>
              {submitSuccess}
            </Text>
          </View>
        ) : null}

        {isComposerOpen ? (
          <View
            style={[
              styles.composerCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={[styles.fieldGroupLabel, { color: palette.textPrimary }]}>
              {isEn ? 'Request Category' : 'Kategori Pengajuan'}
            </Text>
            <View style={styles.typeSelectorRow}>
              {REQUEST_TYPES.map((option) => {
                const isSelected = selectedType === option.value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isSelected }}
                    onPress={() => setSelectedType(option.value)}
                    style={[
                      styles.typeOption,
                      {
                        backgroundColor: isSelected
                          ? palette.accent
                          : palette.surfaceElevated,
                        borderColor: isSelected
                          ? palette.borderFocus
                          : palette.border,
                      },
                      webCursor,
                    ]}
                  >
                    <Text
                      style={[
                        styles.typeOptionText,
                        {
                          color: isSelected
                            ? palette.accentText
                            : palette.textPrimary,
                        },
                      ]}
                    >
                      {isEn ? option.enLabel : option.idLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Visual Date Picker Triggers */}
            <View style={styles.dateRow}>
              <View style={styles.dateField}>
                <Text style={[styles.fieldGroupLabel, { color: palette.textPrimary }]}>
                  {isEn ? 'Start Date' : 'Tanggal Mulai'}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    isEn ? `Select start date, current ${startDate}` : `Pilih tanggal mulai, saat ini ${startDate}`
                  }
                  onPress={() => setPickerTarget('START')}
                  style={[
                    styles.datePickerBtn,
                    {
                      backgroundColor: palette.surfaceElevated,
                      borderColor: startDateError
                        ? palette.dangerBorder
                        : palette.border,
                    },
                    webCursor,
                  ]}
                >
                  <PulseCalendarIcon
                    size={18}
                    color={palette.textPrimary}
                    accent={palette.accent}
                  />
                  <Text style={[styles.datePickerValue, { color: palette.textPrimary }]}>
                    {startDate}
                  </Text>
                </Pressable>
                {startDateError ? (
                  <Text style={[styles.errorText, { color: palette.dangerBorder }]}>
                    {startDateError}
                  </Text>
                ) : null}
              </View>

              <View style={styles.dateField}>
                <Text style={[styles.fieldGroupLabel, { color: palette.textPrimary }]}>
                  {isEn ? 'End Date' : 'Tanggal Selesai'}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    isEn ? `Select end date, current ${endDate}` : `Pilih tanggal selesai, saat ini ${endDate}`
                  }
                  onPress={() => setPickerTarget('END')}
                  style={[
                    styles.datePickerBtn,
                    {
                      backgroundColor: palette.surfaceElevated,
                      borderColor: endDateError
                        ? palette.dangerBorder
                        : palette.border,
                    },
                    webCursor,
                  ]}
                >
                  <PulseCalendarIcon
                    size={18}
                    color={palette.textPrimary}
                    accent={palette.accent}
                  />
                  <Text style={[styles.datePickerValue, { color: palette.textPrimary }]}>
                    {endDate}
                  </Text>
                </Pressable>
                {endDateError ? (
                  <Text style={[styles.errorText, { color: palette.dangerBorder }]}>
                    {endDateError}
                  </Text>
                ) : null}
              </View>
            </View>

            {selectedType === 'CLOCK_CORRECTION' ? (
              <View style={{ gap: 8 }}>
                <View style={styles.dateRow}>
                  <View style={styles.dateField}>
                    <AppTextInput
                      label={
                        isEn
                          ? 'Corrected Clock-In (HH:mm)'
                          : 'Koreksi Jam Masuk (HH:mm)'
                      }
                      value={correctedClockIn}
                      onChangeText={(val) => {
                        setCorrectedClockIn(val);
                        if (timeCorrectionError) setTimeCorrectionError(null);
                      }}
                      placeholder="08:55"
                    />
                  </View>
                  <View style={styles.dateField}>
                    <AppTextInput
                      label={
                        isEn
                          ? 'Corrected Clock-Out (HH:mm)'
                          : 'Koreksi Jam Pulang (HH:mm)'
                      }
                      value={correctedClockOut}
                      onChangeText={(val) => {
                        setCorrectedClockOut(val);
                        if (timeCorrectionError) setTimeCorrectionError(null);
                      }}
                      placeholder="17:05"
                    />
                  </View>
                </View>
                {timeCorrectionError ? (
                  <Text style={[styles.errorText, { color: palette.dangerBorder }]}>
                    {timeCorrectionError}
                  </Text>
                ) : (
                  <Text style={[styles.dateRange, { color: palette.textSecondary }]}>
                    {isEn
                      ? 'Optional: approved correction times will automatically update your attendance record.'
                      : 'Opsional: jam koreksi yang disetujui otomatis memperbarui catatan absensi Anda.'}
                  </Text>
                )}
              </View>
            ) : null}

            <AppTextInput
              label={isEn ? 'Reason & Notes' : 'Alasan & Keterangan'}
              value={reason}
              onChangeText={(val) => {
                setReason(val);
                if (reasonError) setReasonError(null);
              }}
              placeholder={
                selectedType === 'CLOCK_CORRECTION'
                  ? isEn
                    ? 'State the actual clock-in/out time and reason...'
                    : 'Tuliskan jam masuk/pulang sebenarnya dan alasannya...'
                  : selectedType === 'OVERTIME'
                    ? isEn
                      ? 'State overtime hours and task details...'
                      : 'Tuliskan durasi jam lembur dan pekerjaan yang diselesaikan...'
                    : isEn
                      ? 'Describe the reason for your request...'
                      : 'Tuliskan alasan dan keterangan pengajuan Anda...'
              }
              autoCapitalize="sentences"
              multiline
              errorMessage={reasonError}
            />

            {submitError ? (
              <Text style={[styles.errorText, { color: palette.dangerBorder }]}>
                {submitError}
              </Text>
            ) : null}

            <AppButton
              label={isEn ? 'Submit Request' : 'Kirim Pengajuan'}
              variant="primary"
              loading={isSubmitting}
              loadingLabel={isEn ? 'Submitting...' : 'Mengirim Pengajuan...'}
              onPress={() => {
                void handleSubmit();
              }}
            />
          </View>
        ) : null}

        {/* Status Filter Bar */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterChipsRow}
        >
          {(
            [
              { id: 'ALL' as const, label: `${isEn ? 'All' : 'Semua'} (${counts.ALL})` },
              {
                id: 'PENDING' as const,
                label: `${isEn ? 'Pending' : 'Menunggu'} (${counts.PENDING})`,
              },
              {
                id: 'APPROVED' as const,
                label: `${isEn ? 'Approved' : 'Disetujui'} (${counts.APPROVED})`,
              },
              {
                id: 'REJECTED' as const,
                label: `${isEn ? 'Rejected' : 'Ditolak'} (${counts.REJECTED})`,
              },
            ]
          ).map((chip) => {
            const active = statusFilter === chip.id;
            return (
              <Pressable
                key={chip.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setStatusFilter(chip.id)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? palette.accent : palette.surface,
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

        <View style={styles.listSection}>
          <Text style={[styles.sectionHeading, { color: palette.textPrimary }]}>
            {isEn ? 'Request History' : 'Riwayat Pengajuan'}
          </Text>

          {isLoading ? (
            <SkeletonCardList
              count={3}
              accessibilityLabel={
                isEn ? 'Loading requests' : 'Memuat daftar pengajuan'
              }
            />
          ) : loadError ? (
            <StateNotice
              kind="error"
              title={isEn ? 'Failed to Load Requests' : 'Gagal Memuat Pengajuan'}
              description={loadError}
              actionLabel={isEn ? 'Reload' : 'Muat Ulang'}
              onAction={() => {
                void loadData();
              }}
            />
          ) : filteredRequests.length === 0 ? (
            <StateNotice
              kind="empty"
              title={
                statusFilter === 'ALL'
                  ? isEn
                    ? 'No Requests Yet'
                    : 'Belum Ada Pengajuan'
                  : isEn
                    ? 'No Matching Requests'
                    : 'Tidak Ada Pengajuan Sesuai Filter'
              }
              description={
                statusFilter === 'ALL'
                  ? isEn
                    ? 'You have not submitted any leave or clock correction requests. Tap New Request above if needed.'
                    : 'Anda belum pernah mengajukan izin, cuti, atau koreksi jam absensi. Tekan tombol Ajukan Izin Baru di atas bila diperlukan.'
                  : isEn
                    ? 'Switch the status filter to All to view your other requests.'
                    : 'Ubah filter status ke Semua untuk melihat pengajuan lainnya.'
              }
            />
          ) : (
            filteredRequests.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.requestCard,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                  },
                ]}
              >
                <View style={styles.requestTopRow}>
                  <Text style={[styles.requestType, { color: palette.textPrimary }]}>
                    {getRequestTypeLabel(item.type, isEn)}
                  </Text>
                  <StatusBadge
                    label={
                      item.status === 'APPROVED'
                        ? isEn
                          ? 'Approved'
                          : 'Disetujui'
                        : item.status === 'REJECTED'
                          ? isEn
                            ? 'Rejected'
                            : 'Ditolak'
                          : isEn
                            ? 'Pending'
                            : 'Menunggu'
                    }
                    tone={
                      item.status === 'APPROVED'
                        ? 'success'
                        : item.status === 'REJECTED'
                          ? 'danger'
                          : 'warning'
                    }
                  />
                </View>

                <Text style={[styles.dateRange, { color: palette.textSecondary }]}>
                  {isEn ? 'Period' : 'Periode'}: {item.startDate.slice(0, 10)}{' '}
                  {isEn ? 'to' : 's.d.'} {item.endDate.slice(0, 10)}
                </Text>
                {item.correctedClockIn || item.correctedClockOut ? (
                  <Text style={[styles.dateRange, { color: palette.accentSubtleText }]}>
                    {isEn ? 'Correction' : 'Koreksi Jam'}:{' '}
                    {item.correctedClockIn
                      ? `${isEn ? 'In' : 'Masuk'} ${item.correctedClockIn}`
                      : ''}
                    {item.correctedClockIn && item.correctedClockOut ? ' | ' : ''}
                    {item.correctedClockOut
                      ? `${isEn ? 'Out' : 'Pulang'} ${item.correctedClockOut}`
                      : ''}
                  </Text>
                ) : null}
                <Text style={[styles.reasonBody, { color: palette.textPrimary }]}>
                  {item.reason}
                </Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <DatePickerModal
        visible={pickerTarget !== null}
        title={
          pickerTarget === 'START'
            ? isEn
              ? 'Select Start Date'
              : 'Pilih Tanggal Mulai'
            : isEn
              ? 'Select End Date'
              : 'Pilih Tanggal Selesai'
        }
        selectedDate={pickerTarget === 'START' ? startDate : endDate}
        onSelectDate={(dateKey) => {
          if (pickerTarget === 'START') {
            setStartDate(dateKey);
            setStartDateError(null);
            if (endDate < dateKey) {
              setEndDate(dateKey);
              setEndDateError(null);
            }
          } else if (pickerTarget === 'END') {
            setEndDate(dateKey);
            setEndDateError(null);
          }
        }}
        onClose={() => setPickerTarget(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 16,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    flexWrap: 'wrap',
  },
  headerText: {
    flex: 1,
    minWidth: 200,
    gap: 4,
  },
  screenTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  screenSub: {
    fontSize: 13,
    lineHeight: 19,
  },
  bannerBox: {
    padding: 12,
    borderRadius: RADII.input,
    borderWidth: 1,
  },
  bannerText: {
    fontSize: 13,
    fontWeight: '700',
  },
  composerCard: {
    padding: 16,
    borderRadius: RADII.card,
    borderWidth: 1,
    gap: 14,
  },
  fieldGroupLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  typeSelectorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typeOption: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.button,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  typeOptionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  dateRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  dateField: {
    flex: 1,
    minWidth: 150,
    gap: 6,
  },
  datePickerBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: RADII.input,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  datePickerValue: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  filterChipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterChip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: RADII.button,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  listSection: {
    gap: 10,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '700',
  },
  requestCard: {
    padding: 16,
    borderRadius: RADII.card,
    borderWidth: 1,
    gap: 8,
  },
  requestTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  requestType: {
    fontSize: 15,
    fontWeight: '700',
  },
  dateRange: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  reasonBody: {
    fontSize: 14,
    lineHeight: 20,
  },
});
