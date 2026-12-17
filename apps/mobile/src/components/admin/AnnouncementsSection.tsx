import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  AppButton,
  AppTextInput,
  StateNotice,
} from '@/components/AppPrimitives';
import { SkeletonCardList } from '@/components/SkeletonCard';
import type { AnnouncementRecord } from '@/services/announcementService';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';

export interface AnnouncementsSectionProps {
  announcements: AnnouncementRecord[];
  isLoadingAnnouncements: boolean;
  annTitle: string;
  onChangeTitle: (value: string) => void;
  annBody: string;
  onChangeBody: (value: string) => void;
  isPostingAnn: boolean;
  annFeedback: string | null;
  onPublish: () => Promise<void>;
  onRequestDelete: (ann: AnnouncementRecord) => void;
}

export function AnnouncementsSection({
  announcements,
  isLoadingAnnouncements,
  annTitle,
  onChangeTitle,
  annBody,
  onChangeBody,
  isPostingAnn,
  annFeedback,
  onPublish,
  onRequestDelete,
}: AnnouncementsSectionProps) {
  const palette = useThemeStore((state) => state.palette);
  const isEn = useLanguageStore((state) => state.language) === 'en';

  return (
    <View style={styles.sectionWrap}>
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          {isEn ? 'Post Branch Announcement' : 'Buat Pengumuman Cabang'}
        </Text>
        <AppTextInput
          label={isEn ? 'Title' : 'Judul Pengumuman'}
          value={annTitle}
          onChangeText={onChangeTitle}
          placeholder={
            isEn
              ? 'e.g., Holiday Schedule Update'
              : 'Contoh: Perubahan Jadwal Libur'
          }
        />
        <AppTextInput
          label={isEn ? 'Message' : 'Isi Pengumuman'}
          value={annBody}
          onChangeText={onChangeBody}
          multiline
          placeholder={
            isEn
              ? 'Write announcement details for all employees...'
              : 'Tuliskan informasi untuk seluruh karyawan...'
          }
        />
        {annFeedback ? (
          <Text style={[styles.infoText, { color: palette.accentSubtleText }]}>
            {annFeedback}
          </Text>
        ) : null}
        <AppButton
          label={isEn ? 'Publish Announcement' : 'Publikasikan Pengumuman'}
          variant="primary"
          loading={isPostingAnn}
          loadingLabel={isEn ? 'Publishing...' : 'Mempublikasikan...'}
          onPress={() => {
            void onPublish();
          }}
        />
      </View>

      {isLoadingAnnouncements ? (
        <SkeletonCardList
          count={2}
          accessibilityLabel={
            isEn ? 'Loading announcements' : 'Memuat pengumuman'
          }
        />
      ) : announcements.length === 0 ? (
        <StateNotice
          kind="empty"
          title={isEn ? 'No Announcements Yet' : 'Belum Ada Pengumuman'}
          description={
            isEn
              ? "Published announcements will appear on every employee's Home screen."
              : 'Pengumuman yang dipublikasikan akan tampil di Beranda seluruh karyawan.'
          }
        />
      ) : (
        announcements.map((ann) => (
          <View
            key={ann.id}
            style={[
              styles.sectionCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.memberName, { color: palette.textPrimary }]}>
              {ann.title}
            </Text>
            <Text style={[styles.memberMeta, { color: palette.textSecondary }]}>
              {ann.createdBy.fullName} | {ann.createdAt.slice(0, 10)}
            </Text>
            <Text style={[styles.reasonParagraph, { color: palette.textPrimary }]}>
              {ann.body}
            </Text>
            <AppButton
              label={isEn ? 'Delete' : 'Hapus'}
              variant="danger"
              onPress={() => onRequestDelete(ann)}
            />
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionWrap: {
    gap: 12,
  },
  sectionCard: {
    padding: 16,
    borderRadius: RADII.card,
    borderWidth: 1,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  infoText: {
    fontSize: 13,
    fontWeight: '700',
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
});
