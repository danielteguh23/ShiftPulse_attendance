# ShiftPulse Design System

Sumber acuan tunggal token visual, tipografi, radius, dan standar aksesibilitas untuk **ShiftPulse Mobile** (`apps/mobile/src/theme/palette.ts`) dan **ShiftPulse Web Admin** (`apps/api/src/app/globals.css`).

## 1. Visual World: Warm Stone & Burnished Amber

ShiftPulse digunakan oleh karyawan lapangan/shift di kondisi indoor maupun outdoor serta oleh Admin/Manager cabang di desktop. Palet menghindari warna AI generik (biru/ungu/neon-teal) dan memprioritaskan kontras tinggi (>= 4.5:1 WCAG AA).

| Token | Dark Mode (default) | Light Mode | Peran |
|---|---|---|---|
| `bg` | `#121110` | `#F5F2EB` | Kanvas utama aplikasi |
| `surface` | `#1C1B19` | `#FFFFFF` | Kartu, sidebar, modal |
| `surfaceElevated` | `#262421` | `#EDE9E0` | Panel sekunder, hover, input aktif |
| `headerBg` | `#1C1B19` (mobile) / `#171614` (web) | `#1C1917` (mobile) / `#FAF8F4` (web) | Header atas |
| `textPrimary` | `#F5F5F4` | `#1C1917` | Teks utama, angka jam |
| `textSecondary` | `#A8A29E` | `#57534E` | Label, metadata, subjudul |
| `accent` | `#F59E0B` | `#B45309` | CTA utama, tab aktif, focus focus ring |
| `accentPressed` / `accent-hover` | `#D97706` | `#92400E` | State tekan / hover CTA |
| `accentText` | `#1C1917` | `#FFFFFF` | Teks di atas `accent` |
| `accentSubtleText` | `#FBBF24` | `#B45309` | Tautan, aksen teks |
| `successBg` / `Text` | `rgba(22,163,74,0.14)` / `#86EFAC` | `#ECFDF5` / `#166534` | Status tepat waktu / tersinkron |
| `warningBg` / `Text` | `rgba(217,119,6,0.14)` / `#FDE68A` | `#FFFBEB` / `#92400E` | Status terlambat / pending sync |
| `dangerBg` / `Text` | `rgba(220,38,38,0.14)` / `#FCA5A5` | `#FEF2F2` / `#991B1B` | Error / tolak / hapus |
| `disabledBg` / `Text` | `#292524` / `#78716C` | `#E7E5E4` / `#78716C` | Kontrol tidak aktif |

## 2. Radius Scale

- **Card / Modal**: `18px`
- **Button**: `14px` (mobile) / `11px` (web dense controls)
- **Input / Select**: `12px` (mobile) / `11px` (web)
- **Badge / Status Tag**: `8px` (mobile) / `7px` (web)
- **Avatar**: `999px`

## 3. Tipografi & Angka

- **Font stack**: System native sans (tanpa layout shift font-loading).
- **Tabular numerals**: Wajib aktif (`fontVariant: ['tabular-nums']` / `.tabular`) untuk jam live, durasi kerja, jarak GPS, persentase, dan nominal payroll.
- **Ukuran minimum**: Body & label utama `>= 12px` (micro-badge penghitung notifikasi boleh `10px`).

## 4. Interaksi, Aksesibilitas & Motion

- **Target sentuh**: Minimum `44×44px` di mobile dan `>= 40px` di kontrol padat desktop (naik ke `44px` pada `@media (pointer: coarse)`).
- **Focus & Keyboard**: Focus ring eksplisit menggunakan `borderFocus`; semua modal web mendukung penutupan dengan `Escape`.
- **Reduced Motion**: Wajib menghormati `prefers-reduced-motion` (`useReduceMotion` di mobile, `@media (prefers-reduced-motion: reduce)` di `globals.css`).
- **Tindakan destruktif & massal**: Hapus data dan persetujuan massal (*Bulk Approve*) wajib melewati dialog konfirmasi eksplisit.

## 5. Keamanan Output UI

- Semua output cetak HTML (`window.open` + `document.write`) wajib melewati `escapeHtml()`.
- Semua sel string pada ekspor CSV wajib melewati `csvSafeCell()` untuk mencegah *CSV formula injection*.

## 6. Persistensi Preferensi

- Tema (`dark` / `light` / `system`) dan bahasa (`id` / `en`) disimpan lokal (`SecureStore`/`localStorage` di mobile, `localStorage` di web admin).
