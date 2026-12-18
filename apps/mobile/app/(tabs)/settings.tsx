import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AppButton,
  AppTextInput,
  InitialAvatar,
  StatusBadge,
} from '@/components/AppPrimitives';
import { useOfflineSyncStatus } from '@/hooks/useOfflineSync';
import { changePassword } from '@/services/authService';
import { useAuthStore } from '@/stores/authStore';
import { useLanguageStore } from '@/stores/languageStore';
import { useShiftStore } from '@/stores/shiftStore';
import {
  useThemeStore,
  type ThemePreference,
} from '@/stores/themeStore';
import { RADII } from '@/theme/palette';
import { syncShiftReminderNotification } from '@/utils/shiftReminder';

const REMINDER_KEY = 'shiftpulse.shift_reminder_enabled';

export default function SettingsScreen() {
  const palette = useThemeStore((state) => state.palette);
  const preference = useThemeStore((state) => state.preference);
  const setThemePreference = useThemeStore((state) => state.setThemePreference);
  const insets = useSafeAreaInsets();
  const appVersion = Constants.expoConfig?.version ?? '0.1.0';

  const user = useAuthStore((state) => state.user);
  const isBiometricEnabled = useAuthStore((state) => state.isBiometricEnabled);
  const setBiometricEnabled = useAuthStore((state) => state.setBiometricEnabled);
  const logout = useAuthStore((state) => state.logout);
  const offlineQueueCount = useShiftStore((state) => state.offlineQueueItems.length);
  const { isOnline, isSyncing, triggerManualSync } = useOfflineSyncStatus();

  const language = useLanguageStore((state) => state.language);
  const isEn = language === 'en';
  const setLanguage = useLanguageStore((state) => state.setLanguage);
  const [shiftReminder, setShiftReminder] = useState(false);
  const [reminderStatus, setReminderStatus] = useState<string | null>(null);
  const [changePwVisible, setChangePwVisible] = useState(false);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [isSavingPw, setIsSavingPw] = useState(false);

  useEffect(() => {
    let mounted = true;
    const loadReminder = async () => {
      try {
        const saved =
          Platform.OS === 'web'
            ? globalThis.localStorage?.getItem(REMINDER_KEY)
            : await SecureStore.getItemAsync(REMINDER_KEY);
        if (mounted && saved === 'true') {
          setShiftReminder(true);
        }
      } catch {
        // Ignore storage errors
      }
    };
    void loadReminder();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!changePwVisible || Platform.OS !== 'web') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSavingPw) {
        setChangePwVisible(false);
      }
    };
    globalThis.addEventListener?.('keydown', onKeyDown as EventListener);
    return () => {
      globalThis.removeEventListener?.('keydown', onKeyDown as EventListener);
    };
  }, [changePwVisible, isSavingPw]);

  const webCursor =
    Platform.OS === 'web'
      ? ({ cursor: 'pointer' } as unknown as ViewStyle)
      : undefined;

  const themeOptions: { key: ThemePreference; label: string }[] = [
    { key: 'system', label: isEn ? 'System Default' : 'Default HP' },
    { key: 'light', label: isEn ? 'Light' : 'Terang' },
    { key: 'dark', label: isEn ? 'Dark' : 'Gelap' },
  ];

  const handleToggleShiftReminder = async (next: boolean) => {
    setShiftReminder(next);
    try {
      if (Platform.OS === 'web') {
        globalThis.localStorage?.setItem(REMINDER_KEY, String(next));
      } else {
        await SecureStore.setItemAsync(REMINDER_KEY, String(next));
      }
    } catch {
      // Ignore persistence failures
    }
    const res = await syncShiftReminderNotification({
      enabled: next,
      shiftName: user?.shift?.name,
      startTime: user?.shift?.startTime,
      isEn,
    });
    setReminderStatus(res.message);
  };

  return (
    <ScrollView
      style={{ backgroundColor: palette.bg }}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.pageTitle, { color: palette.textPrimary }]}>
        {isEn ? 'Settings' : 'Pengaturan'}
      </Text>

      {/* Akun */}
      {user ? (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.profileRow}>
            <InitialAvatar fullName={user.fullName} size={46} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
                {user.fullName}
              </Text>
              <Text style={[styles.cardSub, { color: palette.textSecondary }]}>
                {user.email} | {user.role}
              </Text>
            </View>
            <StatusBadge
              label={user.isRemoteWorker ? 'Remote' : 'On-Site'}
              tone={user.isRemoteWorker ? 'warning' : 'neutral'}
            />
          </View>
          <Text style={[styles.cardSub, { color: palette.textSecondary }]}>
            {isEn ? 'Branch' : 'Cabang'}:{' '}
            {user.branch?.name ?? (isEn ? 'Not set' : 'Belum diatur')} | Shift:{' '}
            {user.shift
              ? `${user.shift.name} (${user.shift.startTime}-${user.shift.endTime})`
              : isEn
                ? 'Flexible'
                : 'Fleksibel'}
          </Text>
        </View>
      ) : null}

      {/* Tema Tampilan */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
          {isEn ? 'Appearance' : 'Tema Tampilan'}
        </Text>
        <Text style={[styles.cardSub, { color: palette.textSecondary }]}>
          {isEn
            ? 'Choose light mode, dark mode, or follow your device default.'
            : 'Pilih mode terang, gelap, atau ikuti pengaturan default perangkat Anda.'}
        </Text>
        <View style={styles.optionRow} accessibilityRole="radiogroup">
          {themeOptions.map((opt) => {
            const active = preference === opt.key;
            return (
              <Pressable
                key={opt.key}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                onPress={() => setThemePreference(opt.key)}
                style={[
                  styles.optionChip,
                  {
                    backgroundColor: active
                      ? palette.accent
                      : palette.surfaceElevated,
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
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Bahasa */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
          {isEn ? 'Language / Bahasa' : 'Bahasa / Language'}
        </Text>
        <Text style={[styles.cardSub, { color: palette.textSecondary }]}>
          {isEn
            ? 'Choose your preferred app interface language.'
            : 'Pilih bahasa utama antarmuka aplikasi.'}
        </Text>
        <View style={styles.optionRow} accessibilityRole="radiogroup">
          {[
            { id: 'id' as const, label: 'Indonesia' },
            { id: 'en' as const, label: 'English' },
          ].map((lang) => {
            const active = language === lang.id;
            return (
              <Pressable
                key={lang.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                onPress={() => setLanguage(lang.id)}
                style={[
                  styles.optionChip,
                  {
                    backgroundColor: active
                      ? palette.accent
                      : palette.surfaceElevated,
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
                  {lang.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Keamanan & Pengingat */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
          {isEn ? 'Security & Reminders' : 'Keamanan & Pengingat'}
        </Text>
        {pwSuccess ? (
          <Text style={[styles.cardSub, { color: palette.successText, fontWeight: '700' }]}>
            {pwSuccess}
          </Text>
        ) : null}

        <View
          style={[
            styles.toggleRow,
            { borderBottomColor: palette.border },
          ]}
        >
          <View style={styles.toggleTextCol}>
            <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
              {isEn ? 'App Biometric Lock' : 'Kunci Biometrik Aplikasi'}
            </Text>
            <Text style={[styles.cardSub, { color: palette.textSecondary }]}>
              {isEn
                ? 'Require Fingerprint or Face ID when opening ShiftPulse.'
                : 'Minta Sidik Jari atau Face ID saat membuka ShiftPulse.'}
            </Text>
          </View>
          <Switch
            value={isBiometricEnabled}
            onValueChange={(next) => {
              void setBiometricEnabled(next);
            }}
            accessibilityLabel={
              isEn ? 'Toggle App Biometric Lock' : 'Aktifkan Kunci Biometrik'
            }
            trackColor={{ false: palette.disabledBg, true: palette.accent }}
            thumbColor={isBiometricEnabled ? palette.accentText : palette.surface}
          />
        </View>

        <View
          style={[
            styles.toggleRow,
            { borderBottomColor: palette.border },
          ]}
        >
          <View style={styles.toggleTextCol}>
            <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
              {isEn ? 'Shift Reminder' : 'Pengingat Shift'}
            </Text>
            <Text style={[styles.cardSub, { color: palette.textSecondary }]}>
              {isEn
                ? 'Notify 15 minutes before your scheduled shift starts.'
                : 'Kirim notifikasi 15 menit sebelum jadwal shift dimulai.'}
            </Text>
          </View>
          <Switch
            value={shiftReminder}
            onValueChange={(next) => {
              void handleToggleShiftReminder(next);
            }}
            accessibilityLabel={
              isEn ? 'Toggle Shift Reminder' : 'Aktifkan Pengingat Shift'
            }
            trackColor={{ false: palette.disabledBg, true: palette.accent }}
            thumbColor={shiftReminder ? palette.accentText : palette.surface}
          />
        </View>

        {reminderStatus ? (
          <Text style={[styles.cardSub, { color: palette.accentSubtleText }]}>
            {reminderStatus}
          </Text>
        ) : null}

        <AppButton
          label={isEn ? 'Change Password' : 'Ganti Password'}
          variant="secondary"
          onPress={() => {
            setCurPw('');
            setNewPw('');
            setPwError(null);
            setPwSuccess(null);
            setChangePwVisible(true);
          }}
        />
      </View>

      {/* Info Aplikasi & Antrean Offline */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.aboutHeader}>
          <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
            {isEn ? 'Offline Sync & App Info' : 'Sinkronisasi & Info Aplikasi'}
          </Text>
          <StatusBadge
            label={isOnline ? 'Online' : 'Offline'}
            tone={isOnline ? 'success' : 'warning'}
          />
        </View>
        <Text style={[styles.cardSub, { color: palette.textSecondary }]}>
          {isEn
            ? `Version ${appVersion} | Offline Queue: ${offlineQueueCount} item(s) pending sync`
            : `Versi ${appVersion} | Antrean Offline: ${offlineQueueCount} item menunggu sinkronisasi`}
        </Text>
        {offlineQueueCount > 0 ? (
          <AppButton
            label={isEn ? 'Sync Queue Now' : 'Sinkronkan Antrean Sekarang'}
            variant="secondary"
            disabled={!isOnline}
            loading={isSyncing}
            loadingLabel={isEn ? 'Syncing...' : 'Menyinkronkan...'}
            onPress={() => {
              void triggerManualSync();
            }}
          />
        ) : null}
      </View>

      <AppButton
        label={isEn ? 'Sign Out' : 'Keluar Akun'}
        variant="danger"
        onPress={() => {
          void logout();
        }}
      />

      <Modal
        visible={changePwVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setChangePwVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isEn ? 'Close password dialog' : 'Tutup dialog ganti password'}
            onPress={() => {
              if (!isSavingPw) setChangePwVisible(false);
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
                  paddingBottom: Math.max(20, insets.bottom + 12),
                },
              ]}
            >
              <View style={[styles.sheetHandle, { backgroundColor: palette.border }]} />
            <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
              {isEn ? 'Change Password' : 'Ganti Password'}
            </Text>
            <AppTextInput
              label={isEn ? 'Current Password' : 'Password Saat Ini'}
              value={curPw}
              onChangeText={setCurPw}
              secureTextEntry
              placeholder={
                isEn ? 'Enter current password' : 'Masukkan password saat ini'
              }
            />
            <AppTextInput
              label={
                isEn
                  ? 'New Password (min. 8 characters)'
                  : 'Password Baru (min. 8 karakter)'
              }
              value={newPw}
              onChangeText={setNewPw}
              secureTextEntry
              placeholder={isEn ? 'At least 8 characters' : 'Minimal 8 karakter'}
            />
            {pwError ? (
              <Text style={[styles.cardSub, { color: palette.dangerText }]}>
                {pwError}
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <AppButton
                  label={isEn ? 'Cancel' : 'Batal'}
                  variant="secondary"
                  onPress={() => setChangePwVisible(false)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <AppButton
                  label={isEn ? 'Save' : 'Simpan'}
                  variant="primary"
                  loading={isSavingPw}
                  loadingLabel={isEn ? 'Saving...' : 'Menyimpan...'}
                  onPress={async () => {
                    setPwError(null);
                    if (!curPw || newPw.length < 8) {
                      setPwError(
                        isEn
                          ? 'New password must be at least 8 characters.'
                          : 'Password baru minimal 8 karakter.',
                      );
                      return;
                    }
                    setIsSavingPw(true);
                    try {
                      await changePassword(curPw, newPw);
                      setChangePwVisible(false);
                      setPwSuccess(
                        isEn
                          ? 'Password updated successfully.'
                          : 'Password berhasil diperbarui.',
                      );
                    } catch (err) {
                      setPwError(
                        err instanceof Error
                          ? err.message
                          : isEn
                            ? 'Failed to change password.'
                            : 'Gagal mengganti password.',
                      );
                    } finally {
                      setIsSavingPw(false);
                    }
                  }}
                />
              </View>
            </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 16,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  card: {
    padding: 16,
    borderRadius: RADII.card,
    borderWidth: 1,
    gap: 12,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  cardSub: {
    fontSize: 13,
    lineHeight: 18,
  },
  optionRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  optionChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.input,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  toggleTextCol: {
    flex: 1,
    gap: 2,
  },
  aboutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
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
});
