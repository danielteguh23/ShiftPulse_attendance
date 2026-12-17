# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Users

- **Karyawan lapangan & shift**: Melakukan presensi harian (Clock-In / Clock-Out) di lokasi cabang atau mode remote, memantau jam kerja berjalan, melihat riwayat absensi, serta mengajukan izin/cuti.
- **Admin & Manager cabang**: Memantau kehadiran tim harian, menyetujui/menolak pengajuan izin/cuti, mengatur geofence cabang, serta (khusus Admin) mengelola jam kerja/shift dan penugasan cabang karyawan.

## Product Purpose

Menyediakan sistem presensi shift dan manajemen kehadiran multi-cabang yang andal di lapangan—termasuk saat koneksi tidak stabil melalui antrean offline—serta memudahkan Admin/Manager mengawasi dan mengelola operasional cabang.

## Positioning

Presensi berbasis geofence dan verifikasi biometrik/selfie dengan dukungan sinkronisasi offline (offline-first queue) serta kontrol penuh Admin atas jam kerja, shift, dan penugasan cabang karyawan.

## Operating Context

- Digunakan oleh karyawan di lapangan/cabang (indoor maupun outdoor) melalui perangkat mobile atau browser web.
- Mendukung mode gelap (untuk shift malam/indoor) dan mode terang (untuk visibilitas di luar ruangan).

## Capabilities and Constraints

- **Stack**: Expo React Native (`apps/mobile`) + Next.js & Prisma (`apps/api`).
- **Role-based access**: Hanya `ADMIN` yang dapat mengubah jam kerja/shift dan penugasan cabang karyawan; `MANAGER` dapat memantau tim, menyetujui pengajuan, dan mengelola geofence.
- **Bahasa**: Antarmuka utama menggunakan Bahasa Indonesia.

## Brand Commitments

- Nama produk: **ShiftPulse**
- Aset logo: `shiftpulse.jpeg` (`apps/mobile/assets/images/shiftpulse-logo.jpeg`)
- Bahasa antarmuka: Bahasa Indonesia

## Product Principles

1. **Cepat di lapangan**: Aksi utama (Clock-In / Clock-Out) harus langsung terlihat dan responsif.
2. **Tahan kondisi offline**: Presensi tetap tercatat di antrean lokal saat jaringan terputus dan tersinkronisasi otomatis.
3. **Kontrol terpusat untuk Admin**: Pengaturan cabang, shift, dan jam kerja terkunci aman hanya untuk role `ADMIN`.
4. **Keterbacaan di segala kondisi**: Kontras tinggi dan dukungan mode terang/gelap untuk penggunaan indoor maupun outdoor.

## Accessibility & Inclusion

- Target sentuh minimum yang nyaman di layar sentuh dan dukungan kontras WCAG AA pada mode terang maupun gelap.
