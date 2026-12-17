import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'ShiftPulse Admin Console',
  description:
    'Web Admin Dashboard untuk mengelola kehadiran tim, persetujuan izin, geofence cabang, shift, dan karyawan ShiftPulse.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" data-theme="dark">
      <body>{children}</body>
    </html>
  );
}
