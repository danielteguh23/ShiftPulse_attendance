import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton } from '@/components/AppPrimitives';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';
import { toLocalDateKey } from '@/utils/date';

const DAYS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const DAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export interface DatePickerModalProps {
  visible: boolean;
  title: string;
  selectedDate: string; // YYYY-MM-DD
  onSelectDate: (dateKey: string) => void;
  onClose: () => void;
}

function parseYearMonth(dateKey: string): { year: number; month: number } {
  const parts = dateKey.split('-');
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isFinite(y) && Number.isFinite(m) && m >= 1 && m <= 12) {
    return { year: y, month: m - 1 };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
}

export function DatePickerModal({
  visible,
  title,
  selectedDate,
  onSelectDate,
  onClose,
}: DatePickerModalProps) {
  const palette = useThemeStore((state) => state.palette);
  const isEn = useLanguageStore((state) => state.language) === 'en';
  const insets = useSafeAreaInsets();

  const [viewMonth, setViewMonth] = useState(() => parseYearMonth(selectedDate));

  useEffect(() => {
    if (visible) {
      setViewMonth(parseYearMonth(selectedDate));
    }
  }, [visible, selectedDate]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    globalThis.addEventListener?.('keydown', onKeyDown as EventListener);
    return () => {
      globalThis.removeEventListener?.('keydown', onKeyDown as EventListener);
    };
  }, [visible, onClose]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewMonth.year, viewMonth.month, 1);
    const totalDays = new Date(viewMonth.year, viewMonth.month + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7; // Mon=0 .. Sun=6
    const cells: ({ key: string; day: number } | null)[] = [];

    for (let i = 0; i < startOffset; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= totalDays; day += 1) {
      const date = new Date(viewMonth.year, viewMonth.month, day);
      cells.push({ key: toLocalDateKey(date), day });
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }, [viewMonth]);

  const monthHeading = new Date(viewMonth.year, viewMonth.month, 1).toLocaleDateString(
    isEn ? 'en-US' : 'id-ID',
    { month: 'long', year: 'numeric' },
  );

  const todayKey = toLocalDateKey();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowKey = toLocalDateKey(tomorrow);

  const shiftMonth = (delta: number) => {
    const target = new Date(viewMonth.year, viewMonth.month + delta, 1);
    setViewMonth({ year: target.getFullYear(), month: target.getMonth() });
  };

  const webCursor =
    Platform.OS === 'web'
      ? ({ cursor: 'pointer' } as unknown as ViewStyle)
      : undefined;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isEn ? 'Close date picker' : 'Tutup pemilih tanggal'}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              paddingBottom: Math.max(20, insets.bottom + 12),
            },
          ]}
        >
          <View style={[styles.sheetHandle, { backgroundColor: palette.border }]} />
          <Text style={[styles.title, { color: palette.textPrimary }]}>{title}</Text>

          <View style={styles.quickRow}>
            {[
              { label: isEn ? 'Today' : 'Hari Ini', key: todayKey },
              { label: isEn ? 'Tomorrow' : 'Besok', key: tomorrowKey },
            ].map((item) => (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                onPress={() => {
                  onSelectDate(item.key);
                  onClose();
                }}
                style={[
                  styles.quickChip,
                  {
                    backgroundColor:
                      selectedDate === item.key
                        ? palette.accent
                        : palette.surfaceElevated,
                    borderColor:
                      selectedDate === item.key
                        ? palette.borderFocus
                        : palette.border,
                  },
                  webCursor,
                ]}
              >
                <Text
                  style={{
                    color:
                      selectedDate === item.key
                        ? palette.accentText
                        : palette.textPrimary,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  {item.label} ({item.key.slice(5)})
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.monthNav}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isEn ? 'Previous month' : 'Bulan sebelumnya'}
              onPress={() => shiftMonth(-1)}
              style={[
                styles.navBtn,
                {
                  backgroundColor: palette.surfaceElevated,
                  borderColor: palette.border,
                },
                webCursor,
              ]}
            >
              <Text style={[styles.navBtnText, { color: palette.textPrimary }]}>
                {'<'}
              </Text>
            </Pressable>
            <Text style={[styles.monthText, { color: palette.textPrimary }]}>
              {monthHeading}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isEn ? 'Next month' : 'Bulan berikutnya'}
              onPress={() => shiftMonth(1)}
              style={[
                styles.navBtn,
                {
                  backgroundColor: palette.surfaceElevated,
                  borderColor: palette.border,
                },
                webCursor,
              ]}
            >
              <Text style={[styles.navBtnText, { color: palette.textPrimary }]}>
                {'>'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.weekdayRow}>
            {(isEn ? DAYS_EN : DAYS_ID).map((d) => (
              <Text
                key={d}
                style={[styles.weekdayText, { color: palette.textSecondary }]}
              >
                {d}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <View key={`empty-${idx}`} style={styles.dayCell} />;
              }
              const isSelected = cell.key === selectedDate;
              const isToday = cell.key === todayKey;
              return (
                <Pressable
                  key={cell.key}
                  accessibilityRole="button"
                  accessibilityLabel={cell.key}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    onSelectDate(cell.key);
                    onClose();
                  }}
                  style={[
                    styles.dayCell,
                    {
                      backgroundColor: isSelected
                        ? palette.accent
                        : isToday
                          ? palette.surfaceElevated
                          : 'transparent',
                      borderColor: isSelected
                        ? palette.borderFocus
                        : isToday
                          ? palette.borderFocus
                          : 'transparent',
                      borderWidth: isSelected || isToday ? 1 : 0,
                    },
                    webCursor,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      {
                        color: isSelected
                          ? palette.accentText
                          : palette.textPrimary,
                        fontWeight: isSelected || isToday ? '800' : '600',
                      },
                    ]}
                  >
                    {cell.day}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <AppButton
            label={isEn ? 'Close' : 'Tutup'}
            variant="secondary"
            onPress={onClose}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.52)',
    justifyContent: 'flex-end',
  },
  sheet: {
    padding: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    gap: 14,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 999,
    alignSelf: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  quickChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADII.input,
    borderWidth: 1,
    justifyContent: 'center',
  },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  navBtn: {
    width: 44,
    height: 44,
    borderRadius: RADII.input,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtnText: {
    fontSize: 16,
    fontWeight: '800',
  },
  monthText: {
    fontSize: 15,
    fontWeight: '700',
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  weekdayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
});
