import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AppButton,
  AppTextInput,
  StateNotice,
  StatusBadge,
} from '@/components/AppPrimitives';
import { SkeletonCardList } from '@/components/SkeletonCard';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';
import type { LeaveRequestRecord } from '@/types/request';

export interface ApprovalsSectionProps {
  pendingRequests: LeaveRequestRecord[];
  reviewedRequests: LeaveRequestRecord[];
  isLoadingRequests: boolean;
  requestsError: string | null;
  reviewingId: string | null;
  onReloadRequests: () => void;
  onReviewDecision: (
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
    reviewNote?: string,
  ) => Promise<void>;
}

export function ApprovalsSection({
  pendingRequests,
  reviewedRequests,
  isLoadingRequests,
  requestsError,
  reviewingId,
  onReloadRequests,
  onReviewDecision,
}: ApprovalsSectionProps) {
  const palette = useThemeStore((state) => state.palette);
  const isEn = useLanguageStore((state) => state.language) === 'en';
  const insets = useSafeAreaInsets();

  const [rejectTarget, setRejectTarget] = useState<LeaveRequestRecord | null>(
    null,
  );
  const [rejectionNote, setRejectionNote] = useState('');

  useEffect(() => {
    if (!rejectTarget || Platform.OS !== 'web') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && reviewingId !== rejectTarget.id) {
        setRejectTarget(null);
      }
    };
    globalThis.addEventListener?.('keydown', onKeyDown as EventListener);
    return () => {
      globalThis.removeEventListener?.('keydown', onKeyDown as EventListener);
    };
  }, [rejectTarget, reviewingId]);

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    await onReviewDecision(rejectTarget.id, 'REJECTED', rejectionNote);
    setRejectTarget(null);
    setRejectionNote('');
  };

  return (
    <View style={styles.sectionWrap}>
      <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
        {isEn
          ? 'Leave & Correction Approvals'
          : 'Pusat Persetujuan Izin & Koreksi'}
      </Text>

      {isLoadingRequests ? (
        <SkeletonCardList
          count={3}
          accessibilityLabel={
            isEn ? 'Loading approval queue' : 'Memuat antrean persetujuan'
          }
        />
      ) : requestsError ? (
        <StateNotice
          kind="error"
          title={isEn ? 'Failed to Load Requests' : 'Gagal Memuat Pengajuan'}
          description={requestsError}
          actionLabel={isEn ? 'Reload' : 'Muat Ulang'}
          onAction={onReloadRequests}
        />
      ) : (
        <>
          {pendingRequests.length === 0 ? (
            <StateNotice
              kind="empty"
              title={
                isEn ? 'No Pending Requests' : 'Tidak Ada Pengajuan Menunggu'
              }
              description={
                isEn
                  ? 'All team leave and clock correction requests have been reviewed.'
                  : 'Seluruh pengajuan izin dan koreksi absensi tim telah selesai ditinjau.'
              }
            />
          ) : (
            pendingRequests.map((reqItem) => (
              <View
                key={reqItem.id}
                style={[
                  styles.memberCard,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.warningBorder,
                  },
                ]}
              >
                <View style={styles.memberHeader}>
                  <View style={styles.memberTextCol}>
                    <Text
                      style={[styles.memberName, { color: palette.textPrimary }]}
                    >
                      {reqItem.user?.fullName ?? (isEn ? 'Employee' : 'Karyawan')}
                    </Text>
                    <Text
                      style={[
                        styles.memberMeta,
                        { color: palette.textSecondary },
                      ]}
                    >
                      {reqItem.type} | {reqItem.startDate.slice(0, 10)}{' '}
                      {isEn ? 'to' : 's.d.'} {reqItem.endDate.slice(0, 10)}
                    </Text>
                  </View>
                  <StatusBadge
                    label={isEn ? 'Pending' : 'Menunggu'}
                    tone="warning"
                  />
                </View>

                {reqItem.correctedClockIn || reqItem.correctedClockOut ? (
                  <Text
                    style={[
                      styles.memberMeta,
                      { color: palette.accentSubtleText, fontWeight: '700' },
                    ]}
                  >
                    {isEn ? 'Auto-Apply Time Correction' : 'Koreksi Jam Otomatis'}:{' '}
                    {reqItem.correctedClockIn
                      ? `${isEn ? 'In' : 'Masuk'} ${reqItem.correctedClockIn}`
                      : ''}
                    {reqItem.correctedClockIn && reqItem.correctedClockOut
                      ? ' | '
                      : ''}
                    {reqItem.correctedClockOut
                      ? `${isEn ? 'Out' : 'Pulang'} ${reqItem.correctedClockOut}`
                      : ''}
                  </Text>
                ) : null}

                <Text
                  style={[styles.reasonParagraph, { color: palette.textPrimary }]}
                >
                  {reqItem.reason}
                </Text>

                <View style={styles.decisionRow}>
                  <AppButton
                    label={isEn ? 'Reject' : 'Tolak'}
                    variant="danger"
                    disabled={reviewingId === reqItem.id}
                    onPress={() => {
                      setRejectionNote('');
                      setRejectTarget(reqItem);
                    }}
                    style={styles.flexBtn}
                  />
                  <AppButton
                    label={isEn ? 'Approve' : 'Setujui'}
                    variant="primary"
                    loading={reviewingId === reqItem.id}
                    loadingLabel={isEn ? 'Saving...' : 'Menyimpan...'}
                    onPress={() => {
                      void onReviewDecision(reqItem.id, 'APPROVED');
                    }}
                    style={styles.flexBtn}
                  />
                </View>
              </View>
            ))
          )}

          {reviewedRequests.length > 0 ? (
            <View style={styles.reviewedBlock}>
              <Text
                style={[styles.subSectionTitle, { color: palette.textSecondary }]}
              >
                {isEn
                  ? `Decision History (${reviewedRequests.length})`
                  : `Riwayat Keputusan (${reviewedRequests.length})`}
              </Text>
              {reviewedRequests.map((reqItem) => (
                <View
                  key={reqItem.id}
                  style={[
                    styles.memberCard,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                    },
                  ]}
                >
                  <View style={styles.memberHeader}>
                    <Text
                      style={[styles.memberName, { color: palette.textPrimary }]}
                    >
                      {reqItem.user?.fullName ?? (isEn ? 'Employee' : 'Karyawan')}{' '}
                      ({reqItem.type})
                    </Text>
                    <StatusBadge
                      label={
                        reqItem.status === 'APPROVED'
                          ? isEn
                            ? 'Approved'
                            : 'Disetujui'
                          : isEn
                            ? 'Rejected'
                            : 'Ditolak'
                      }
                      tone={reqItem.status === 'APPROVED' ? 'success' : 'danger'}
                    />
                  </View>
                  <Text
                    style={[styles.memberMeta, { color: palette.textSecondary }]}
                  >
                    {reqItem.startDate.slice(0, 10)} {isEn ? 'to' : 's.d.'}{' '}
                    {reqItem.endDate.slice(0, 10)}
                  </Text>
                  <Text
                    style={[styles.reasonParagraph, { color: palette.textPrimary }]}
                  >
                    {reqItem.reason}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </>
      )}

      {/* Rejection Reason Modal */}
      <Modal
        visible={Boolean(rejectTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!reviewingId) setRejectTarget(null);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isEn ? 'Close reject dialog' : 'Tutup dialog penolakan'}
            onPress={() => {
              if (!reviewingId) setRejectTarget(null);
            }}
            style={StyleSheet.absoluteFill}
          />
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end' }}
            keyboardShouldPersistTaps="handled"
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
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              {isEn ? 'Reject Request' : 'Tolak Pengajuan'}
            </Text>
            <Text style={[styles.memberMeta, { color: palette.textSecondary }]}>
              {rejectTarget?.user?.fullName ?? (isEn ? 'Employee' : 'Karyawan')} |{' '}
              {rejectTarget?.type} ({rejectTarget?.startDate.slice(0, 10)})
            </Text>
            <AppTextInput
              label={
                isEn
                  ? 'Supervisor Note / Rejection Reason (Optional)'
                  : 'Catatan Supervisor / Alasan Penolakan (Opsional)'
              }
              value={rejectionNote}
              onChangeText={setRejectionNote}
              multiline
              placeholder={
                isEn
                  ? 'Explain why this request is rejected so the employee knows what to do next...'
                  : 'Jelaskan alasan penolakan agar karyawan tahu tindak lanjutnya...'
              }
            />
            <View style={styles.decisionRow}>
              <AppButton
                label={isEn ? 'Cancel' : 'Batal'}
                variant="secondary"
                disabled={Boolean(reviewingId)}
                onPress={() => setRejectTarget(null)}
                style={styles.flexBtn}
              />
              <AppButton
                label={isEn ? 'Confirm Reject' : 'Konfirmasi Tolak'}
                variant="danger"
                loading={Boolean(rejectTarget && reviewingId === rejectTarget.id)}
                loadingLabel={isEn ? 'Rejecting...' : 'Menolak...'}
                onPress={() => {
                  void handleConfirmReject();
                }}
                style={styles.flexBtn}
              />
            </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionWrap: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  subSectionTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  reviewedBlock: {
    gap: 10,
    marginTop: 6,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    padding: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    gap: 12,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 999,
    alignSelf: 'center',
  },
});
