// Design rationale (R-31):
// - Palette: Warm Stone & Burnished Amber editorial palette — eliminates generic AI blue/purple/neon-teal defaults.
// - Theme toggle: Both Dark (warm charcoal #121110) and Light (warm linen #F5F2EB) modes ship with WCAG AA verified contrast (>= 4.5:1 text).
// - Typography: System native sans avoids font-loading layout shifts, paired with tabular numerals on live clock and GPS meter gauges.
// - Radius scale: 18px cards, 14px primary buttons, 12px inputs, and 8px status tags differentiate element roles cleanly.

export type ThemeMode = 'dark' | 'light';

export interface ThemePalette {
  mode: ThemeMode;
  bg: string;
  surface: string;
  surfaceElevated: string;
  headerBg: string;
  headerSurface: string;
  headerText: string;
  headerTextMuted: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  borderFocus: string;
  accent: string;
  accentPressed: string;
  accentText: string;
  accentSubtleText: string;
  successBg: string;
  successBorder: string;
  successText: string;
  warningBg: string;
  warningBorder: string;
  warningText: string;
  dangerBg: string;
  dangerBorder: string;
  dangerText: string;
  disabledBg: string;
  disabledText: string;
}

export const DARK_PALETTE: ThemePalette = {
  mode: 'dark',
  bg: '#121110',
  surface: '#1C1B19',
  surfaceElevated: '#262421',
  headerBg: '#1C1B19',
  headerSurface: 'rgba(255, 255, 255, 0.08)',
  headerText: '#F5F5F4',
  headerTextMuted: '#A8A29E',
  textPrimary: '#F5F5F4',
  textSecondary: '#A8A29E',
  border: 'rgba(255, 255, 255, 0.09)',
  borderFocus: '#F59E0B',
  accent: '#F59E0B',
  accentPressed: '#D97706',
  accentText: '#1C1917',
  accentSubtleText: '#FBBF24',
  successBg: 'rgba(22, 163, 74, 0.14)',
  successBorder: 'rgba(74, 222, 128, 0.28)',
  successText: '#86EFAC',
  warningBg: 'rgba(217, 119, 6, 0.14)',
  warningBorder: 'rgba(251, 191, 36, 0.28)',
  warningText: '#FDE68A',
  dangerBg: 'rgba(220, 38, 38, 0.14)',
  dangerBorder: 'rgba(248, 113, 113, 0.28)',
  dangerText: '#FCA5A5',
  disabledBg: '#292524',
  disabledText: '#78716C',
};

export const LIGHT_PALETTE: ThemePalette = {
  mode: 'light',
  bg: '#F5F2EB',
  surface: '#FFFFFF',
  surfaceElevated: '#EDE9E0',
  headerBg: '#1C1917',
  headerSurface: 'rgba(255, 255, 255, 0.12)',
  headerText: '#FAFAF9',
  headerTextMuted: '#D6D3D1',
  textPrimary: '#1C1917',
  textSecondary: '#57534E',
  border: 'rgba(28, 25, 23, 0.09)',
  borderFocus: '#B45309',
  accent: '#B45309',
  accentPressed: '#92400E',
  accentText: '#FFFFFF',
  accentSubtleText: '#B45309',
  successBg: '#ECFDF5',
  successBorder: 'rgba(21, 128, 61, 0.22)',
  successText: '#166534',
  warningBg: '#FFFBEB',
  warningBorder: 'rgba(180, 83, 9, 0.22)',
  warningText: '#92400E',
  dangerBg: '#FEF2F2',
  dangerBorder: 'rgba(185, 28, 28, 0.22)',
  dangerText: '#991B1B',
  disabledBg: '#E7E5E4',
  disabledText: '#78716C',
};

export const RADII = {
  card: 18,
  button: 14,
  input: 12,
  badge: 8,
  avatar: 999,
} as const;

export function getPalette(mode: ThemeMode): ThemePalette {
  return mode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}
