import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';

export type ButtonVariant = 'primary' | 'secondary' | 'danger';

export interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  loadingLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  loadingLabel,
  accessibilityHint,
  style,
  testID,
}: AppButtonProps) {
  const palette = useThemeStore((state) => state.palette);
  const reduceMotion = useReduceMotion();
  const [isFocused, setIsFocused] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;
  const isDisabled = disabled || loading;

  const animateScale = (toValue: number) => {
    if (reduceMotion) {
      scale.setValue(1);
      return;
    }
    Animated.spring(scale, {
      toValue,
      damping: 16,
      stiffness: 320,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  const getColors = (pressed: boolean) => {
    if (isDisabled) {
      return {
        bg: palette.disabledBg,
        border: palette.border,
        text: palette.disabledText,
      };
    }
    if (variant === 'primary') {
      return {
        bg: pressed ? palette.accentPressed : palette.accent,
        border: palette.borderFocus,
        text: palette.accentText,
      };
    }
    if (variant === 'danger') {
      return {
        bg: pressed
          ? palette.mode === 'dark'
            ? '#B91C1C'
            : '#991B1B'
          : palette.dangerBg,
        border: palette.dangerBorder,
        text: pressed ? '#FFFFFF' : palette.dangerText,
      };
    }
    return {
      bg: pressed ? palette.surfaceElevated : palette.surface,
      border: palette.border,
      text: palette.textPrimary,
    };
  };

  const webCursorStyle =
    Platform.OS === 'web'
      ? ({ cursor: isDisabled ? 'not-allowed' : 'pointer' } as unknown as ViewStyle)
      : undefined;

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={loading && loadingLabel ? loadingLabel : label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        disabled={isDisabled}
        onPress={onPress}
        onPressIn={() => {
          if (!isDisabled) {
            animateScale(0.97);
          }
        }}
        onPressOut={() => {
          animateScale(1);
        }}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        style={({ pressed }) => {
          const colors = getColors(pressed);
          return [
            styles.buttonBase,
            {
              backgroundColor: colors.bg,
              borderColor: isFocused ? palette.borderFocus : colors.border,
              borderWidth: isFocused ? 2 : 1,
            },
            webCursorStyle,
            style,
          ];
        }}
      >
        {({ pressed }) => {
          const colors = getColors(pressed);
          return (
            <View style={styles.buttonInner}>
              {loading ? (
                <ActivityIndicator size="small" color={colors.text} />
              ) : null}
              <Text style={[styles.buttonText, { color: colors.text }]}>
                {loading && loadingLabel ? loadingLabel : label}
              </Text>
            </View>
          );
        }}
      </Pressable>
    </Animated.View>
  );
}

export interface AppTextInputProps {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  errorMessage?: string | null;
  helperText?: string;
  secureTextEntry?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  multiline?: boolean;
  editable?: boolean;
  testID?: string;
}

export function AppTextInput({
  label,
  value,
  onChangeText,
  placeholder,
  errorMessage,
  helperText,
  secureTextEntry = false,
  keyboardType = 'default',
  autoCapitalize = 'none',
  multiline = false,
  editable = true,
  testID,
}: AppTextInputProps) {
  const palette = useThemeStore((state) => state.palette);
  const [isFocused, setIsFocused] = useState(false);

  const borderColor = errorMessage
    ? palette.dangerBorder
    : isFocused
      ? palette.borderFocus
      : palette.border;

  return (
    <View style={styles.fieldContainer}>
      <Text style={[styles.fieldLabel, { color: palette.textPrimary }]}>
        {label}
      </Text>
      <TextInput
        testID={testID}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={palette.textSecondary}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        multiline={multiline}
        editable={editable}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        style={[
          styles.inputBase,
          multiline ? styles.inputMultiline : null,
          {
            backgroundColor: editable ? palette.surface : palette.disabledBg,
            color: palette.textPrimary,
            borderColor,
            borderWidth: isFocused || Boolean(errorMessage) ? 2 : 1,
          },
        ]}
      />
      {errorMessage ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.errorText, { color: palette.dangerText }]}
        >
          {errorMessage}
        </Text>
      ) : helperText ? (
        <Text style={[styles.helperText, { color: palette.textSecondary }]}>
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}

export type BadgeTone = 'success' | 'warning' | 'danger' | 'neutral';

export function StatusBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: BadgeTone;
}) {
  const palette = useThemeStore((state) => state.palette);

  const toneColors = {
    success: {
      bg: palette.successBg,
      border: palette.successBorder,
      text: palette.successText,
    },
    warning: {
      bg: palette.warningBg,
      border: palette.warningBorder,
      text: palette.warningText,
    },
    danger: {
      bg: palette.dangerBg,
      border: palette.dangerBorder,
      text: palette.dangerText,
    },
    neutral: {
      bg: palette.surfaceElevated,
      border: palette.border,
      text: palette.textPrimary,
    },
  }[tone];

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: toneColors.bg,
          borderColor: toneColors.border,
        },
      ]}
    >
      <Text style={[styles.badgeText, { color: toneColors.text }]}>
        {label}
      </Text>
    </View>
  );
}

export interface StateNoticeProps {
  kind: 'loading' | 'empty' | 'error';
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function StateNotice({
  kind,
  title,
  description,
  actionLabel,
  onAction,
}: StateNoticeProps) {
  const palette = useThemeStore((state) => state.palette);

  const borderColor =
    kind === 'error' ? palette.dangerBorder : palette.border;
  const bgColor =
    kind === 'error' ? palette.dangerBg : palette.surface;
  const titleColor =
    kind === 'error' ? palette.dangerText : palette.textPrimary;
  const descColor =
    kind === 'error' ? palette.dangerText : palette.textSecondary;

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.noticeCard,
        {
          backgroundColor: bgColor,
          borderColor,
        },
      ]}
    >
      <View style={styles.noticeHeader}>
        {kind === 'loading' ? (
          <ActivityIndicator size="small" color={palette.accentSubtleText} />
        ) : null}
        <Text style={[styles.noticeTitle, { color: titleColor }]}>{title}</Text>
      </View>
      <Text style={[styles.noticeDesc, { color: descColor }]}>
        {description}
      </Text>
      {actionLabel && onAction ? (
        <View style={styles.noticeActionWrap}>
          <AppButton
            label={actionLabel}
            onPress={onAction}
            variant={kind === 'error' ? 'danger' : 'secondary'}
          />
        </View>
      ) : null}
    </View>
  );
}

export function InitialAvatar({
  fullName,
  size = 40,
}: {
  fullName: string;
  size?: number;
}) {
  const palette = useThemeStore((state) => state.palette);
  const initials = fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={`Inisial profil ${fullName}`}
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          backgroundColor: palette.surfaceElevated,
          borderColor: palette.border,
        },
      ]}
    >
      <Text style={[styles.avatarText, { color: palette.accentSubtleText }]}>
        {initials || 'SP'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  buttonBase: {
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: RADII.button,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  fieldContainer: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  inputBase: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: RADII.input,
    fontSize: 15,
  },
  inputMultiline: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  helperText: {
    fontSize: 13,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.badge,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  noticeCard: {
    padding: 16,
    borderRadius: RADII.card,
    borderWidth: 1,
    gap: 8,
  },
  noticeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noticeTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  noticeDesc: {
    fontSize: 14,
    lineHeight: 20,
  },
  noticeActionWrap: {
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  avatar: {
    borderRadius: RADII.avatar,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
