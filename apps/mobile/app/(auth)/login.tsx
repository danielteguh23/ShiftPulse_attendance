import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton, AppTextInput } from '@/components/AppPrimitives';
import { useAuthStore } from '@/stores/authStore';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';

const LOGO_IMAGE = require('../../assets/images/shiftpulse-logo.jpeg');
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function LoginScreen() {
  const router = useRouter();
  const mode = useThemeStore((state) => state.mode);
  const palette = useThemeStore((state) => state.palette);
  const toggleTheme = useThemeStore((state) => state.toggleTheme);
  const isEn = useLanguageStore((state) => state.language) === 'en';

  const login = useAuthStore((state) => state.login);
  const isLoading = useAuthStore((state) => state.isLoading);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tenantId, setTenantId] = useState('');
  const [showTenantField, setShowTenantField] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [tenantError, setTenantError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async () => {
    setEmailError(null);
    setPasswordError(null);
    setTenantError(null);
    setSubmitError(null);

    const normalizedEmail = email.trim().toLowerCase();
    const trimmedTenant = tenantId.trim();
    let hasValidationError = false;

    if (!normalizedEmail) {
      setEmailError(isEn ? 'Work email is required.' : 'Email kerja wajib diisi.');
      hasValidationError = true;
    } else if (!EMAIL_REGEX.test(normalizedEmail)) {
      setEmailError(
        isEn
          ? 'Enter a valid email address (e.g., name@company.com).'
          : 'Masukkan format email yang benar (contoh: nama@perusahaan.co.id).',
      );
      hasValidationError = true;
    }

    if (!password) {
      setPasswordError(isEn ? 'Password is required.' : 'Password wajib diisi.');
      hasValidationError = true;
    } else if (password.length < 8) {
      setPasswordError(
        isEn
          ? 'Password must be at least 8 characters.'
          : 'Password minimal terdiri dari 8 karakter.',
      );
      hasValidationError = true;
    }

    if (showTenantField && trimmedTenant && !UUID_REGEX.test(trimmedTenant)) {
      setTenantError(
        isEn
          ? 'Tenant ID must be a valid UUID.'
          : 'ID Tenant harus berformat UUID yang valid.',
      );
      hasValidationError = true;
    }

    if (hasValidationError) {
      return;
    }

    try {
      await login({
        email: normalizedEmail,
        password,
        ...(showTenantField && trimmedTenant ? { tenantId: trimmedTenant } : {}),
      });
      router.replace('/');
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Unable to reach ShiftPulse authentication server.'
            : 'Tidak dapat menghubungi server autentikasi ShiftPulse.',
      );
    }
  };

  const webCursor =
    Platform.OS === 'web'
      ? ({ cursor: 'pointer' } as unknown as ViewStyle)
      : undefined;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.container}>
            <View style={styles.topUtilityRow}>
              <Text style={[styles.productTag, { color: palette.textSecondary }]}>
                ShiftPulse Workforce
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  mode === 'dark'
                    ? isEn
                      ? 'Switch to Light Mode'
                      : 'Aktifkan Mode Terang'
                    : isEn
                      ? 'Switch to Dark Mode'
                      : 'Aktifkan Mode Gelap'
                }
                onPress={toggleTheme}
                style={[
                  styles.themeToggle,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                  },
                  webCursor,
                ]}
              >
                <Text style={[styles.themeToggleText, { color: palette.textPrimary }]}>
                  {mode === 'dark'
                    ? isEn
                      ? 'Light Mode'
                      : 'Mode Terang'
                    : isEn
                      ? 'Dark Mode'
                      : 'Mode Gelap'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.brandBlock}>
              <Image
                source={LOGO_IMAGE}
                accessibilityLabel="Logo ShiftPulse"
                style={styles.logo}
                resizeMode="contain"
              />
              <View style={styles.headlineWrap}>
                <Text
                  accessibilityRole="header"
                  style={[styles.heading, { color: palette.textPrimary }]}
                >
                  {isEn ? 'Sign in to ShiftPulse' : 'Masuk ke ShiftPulse'}
                </Text>
                <Text style={[styles.subheading, { color: palette.textSecondary }]}>
                  {isEn
                    ? 'Record shift attendance at branches or in the field, safely queued even when offline.'
                    : 'Catat kehadiran shift di lokasi cabang maupun lapangan, tetap tersimpan meskipun perangkat sedang tanpa sinyal.'}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.formCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              {submitError ? (
                <View
                  accessibilityLiveRegion="assertive"
                  style={[
                    styles.errorBanner,
                    {
                      backgroundColor: palette.dangerBg,
                      borderColor: palette.dangerBorder,
                    },
                  ]}
                >
                  <Text style={[styles.errorBannerText, { color: palette.dangerText }]}>
                    {submitError}
                  </Text>
                </View>
              ) : null}

              <AppTextInput
                testID="login-email-input"
                label={isEn ? 'Work Email' : 'Email Kerja'}
                value={email}
                onChangeText={(val) => {
                  setEmail(val);
                  if (emailError) setEmailError(null);
                }}
                placeholder={isEn ? 'name@company.com' : 'nama@perusahaan.co.id'}
                keyboardType="email-address"
                autoCapitalize="none"
                errorMessage={emailError}
              />

              <View style={styles.passwordSection}>
                <AppTextInput
                  testID="login-password-input"
                  label="Password"
                  value={password}
                  onChangeText={(val) => {
                    setPassword(val);
                    if (passwordError) setPasswordError(null);
                  }}
                  placeholder={
                    isEn ? 'Enter at least 8 characters' : 'Masukkan minimal 8 karakter'
                  }
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  errorMessage={passwordError}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    showPassword
                      ? isEn
                        ? 'Hide password'
                        : 'Sembunyikan password'
                      : isEn
                        ? 'Show password'
                        : 'Tampilkan password'
                  }
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={[
                    styles.toggleInlineBtn,
                    { borderColor: palette.border, backgroundColor: palette.surfaceElevated },
                    webCursor,
                  ]}
                >
                  <Text style={[styles.toggleInlineText, { color: palette.textPrimary }]}>
                    {showPassword
                      ? isEn
                        ? 'Hide Password'
                        : 'Sembunyikan Password'
                      : isEn
                        ? 'Show Password'
                        : 'Tampilkan Password'}
                  </Text>
                </Pressable>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: showTenantField }}
                onPress={() => {
                  setShowTenantField((prev) => !prev);
                  setTenantError(null);
                }}
                style={[styles.tenantDisclosure, webCursor]}
              >
                <Text
                  style={[
                    styles.tenantDisclosureText,
                    { color: palette.accentSubtleText },
                  ]}
                >
                  {showTenantField
                    ? isEn
                      ? 'Hide Organization ID (Tenant) Filter'
                      : 'Sembunyikan Filter ID Organisasi (Tenant)'
                    : isEn
                      ? 'Restrict to Specific Organization ID (Tenant)'
                      : 'Batasi ke ID Organisasi (Tenant) Tertentu'}
                </Text>
              </Pressable>

              {showTenantField ? (
                <AppTextInput
                  testID="login-tenant-input"
                  label={
                    isEn
                      ? 'Organization ID (Optional UUID)'
                      : 'ID Organisasi (UUID Opsional)'
                  }
                  value={tenantId}
                  onChangeText={(val) => {
                    setTenantId(val);
                    if (tenantError) setTenantError(null);
                  }}
                  placeholder={
                    isEn
                      ? 'e.g., 11111111-1111-4111-8111-111111111111'
                      : 'Contoh: 11111111-1111-4111-8111-111111111111'
                  }
                  autoCapitalize="none"
                  errorMessage={tenantError}
                />
              ) : null}

              <AppButton
                testID="login-submit-button"
                label={isEn ? 'Sign in to ShiftPulse' : 'Masuk ke Akun ShiftPulse'}
                variant="primary"
                loading={isLoading}
                loadingLabel={
                  isEn ? 'Verifying Credentials...' : 'Memverifikasi Kredensial...'
                }
                onPress={() => {
                  void handleSubmit();
                }}
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 24,
  },
  container: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    gap: 20,
  },
  topUtilityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  productTag: {
    fontSize: 13,
    fontWeight: '600',
  },
  themeToggle: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.button,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  themeToggleText: {
    fontSize: 13,
    fontWeight: '700',
  },
  brandBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  logo: {
    width: 76,
    height: 76,
    borderRadius: RADII.card,
  },
  headlineWrap: {
    flex: 1,
    gap: 4,
  },
  heading: {
    fontSize: 24,
    fontWeight: '800',
  },
  subheading: {
    fontSize: 14,
    lineHeight: 20,
  },
  formCard: {
    padding: 18,
    borderRadius: RADII.card,
    borderWidth: 1,
    gap: 14,
  },
  errorBanner: {
    padding: 12,
    borderRadius: RADII.input,
    borderWidth: 1,
  },
  errorBannerText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  passwordSection: {
    gap: 8,
  },
  toggleInlineBtn: {
    alignSelf: 'flex-start',
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADII.input,
    borderWidth: 1,
    justifyContent: 'center',
  },
  toggleInlineText: {
    fontSize: 13,
    fontWeight: '600',
  },
  tenantDisclosure: {
    minHeight: 44,
    justifyContent: 'center',
  },
  tenantDisclosureText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
