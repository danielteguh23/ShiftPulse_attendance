'use client';

import React, { useState } from 'react';
import {
  adminFetch,
  saveStoredTokens,
  type AuthUserProfile,
} from '@/components/admin-web/adminApi';
import { IconSunMoon } from '@/components/admin-web/WebAdminIcons';

interface AdminLoginViewProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  lang: 'id' | 'en';
  onToggleLang: () => void;
  onSuccess: (user: AuthUserProfile) => void;
}

export function AdminLoginView({
  theme,
  onToggleTheme,
  lang,
  onToggleLang,
  onSuccess,
}: AdminLoginViewProps) {
  const isEn = lang === 'en';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || password.length < 8) {
      setError(
        isEn
          ? 'Enter a valid work email and password (min. 8 characters).'
          : 'Masukkan email kerja dan password minimal 8 karakter.',
      );
      return;
    }

    setIsLoading(true);
    try {
      const data = await adminFetch<{
        accessToken: string;
        refreshToken: string;
        user: AuthUserProfile;
      }>('/api/auth/login', {
        method: 'POST',
        body: { email: trimmedEmail, password },
        requiresAuth: false,
      });

      const allowedRoles = ['ADMIN', 'HR', 'MANAGER', 'SUPERVISOR'];
      if (!allowedRoles.includes(data.user.role)) {
        setError(
          isEn
            ? 'Access denied. Web Admin Console is only available for Admin, HR, Manager, or Supervisor roles.'
            : 'Akses ditolak. Web Admin Console hanya tersedia untuk role Admin, HR, Manager, atau Supervisor.',
        );
        return;
      }

      saveStoredTokens(data.accessToken, data.refreshToken);
      onSuccess(data.user);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to sign in.'
            : 'Gagal masuk ke Admin Console.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div style={{ width: '100%', maxWidth: 440, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>
            ShiftPulse Admin Console
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="sp-btn sp-btn-secondary"
              style={{ minHeight: 44, padding: '0 12px', fontSize: 12 }}
              onClick={onToggleLang}
            >
              {isEn ? 'ID' : 'EN'}
            </button>
            <button
              type="button"
              className="sp-btn sp-btn-secondary"
              style={{ minHeight: 44, padding: '0 12px', fontSize: 12 }}
              onClick={onToggleTheme}
            >
              <IconSunMoon isDark={theme === 'dark'} />
              <span>
                {theme === 'dark'
                  ? isEn
                    ? 'Light'
                    : 'Terang'
                  : isEn
                    ? 'Dark'
                    : 'Gelap'}
              </span>
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <img
            src="/shiftpulse-logo.jpeg"
            alt="Logo ShiftPulse"
            width={68}
            height={68}
            style={{ borderRadius: 16, objectFit: 'cover' }}
          />
          <div>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>
              {isEn ? 'Admin Console Sign In' : 'Masuk Admin Console'}
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {isEn
                ? 'Manage live team attendance, approvals, branch geofences, shifts, and employees.'
                : 'Kelola kehadiran tim, persetujuan izin, geofence cabang, shift, dan data karyawan.'}
            </p>
          </div>
        </div>

        <form className="sp-card" onSubmit={handleSubmit}>
          {error ? (
            <div
              role="alert"
              style={{
                padding: 12,
                borderRadius: 12,
                background: 'var(--danger-bg)',
                border: '1px solid var(--danger-border)',
                color: 'var(--danger-text)',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {error}
            </div>
          ) : null}

          <label className="sp-label">
            <span>{isEn ? 'Work Email' : 'Email Kerja'}</span>
            <input
              className="sp-input"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={isEn ? 'name@company.com' : 'nama@perusahaan.co.id'}
            />
          </label>

          <label className="sp-label">
            <span>Password</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="sp-input"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isEn ? 'Minimum 8 characters' : 'Minimal 8 karakter'}
              />
              <button
                type="button"
                className="sp-btn sp-btn-secondary"
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword
                  ? isEn
                    ? 'Hide'
                    : 'Tutup'
                  : isEn
                    ? 'Show'
                    : 'Lihat'}
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={isLoading}
            className="sp-btn sp-btn-primary"
            style={{ width: '100%' }}
          >
            {isLoading
              ? isEn
                ? 'Verifying...'
                : 'Memverifikasi...'
              : isEn
                ? 'Sign In to Admin Console'
                : 'Masuk ke Admin Console'}
          </button>

          <p
            style={{
              margin: '2px 0 0',
              fontSize: 12,
              color: 'var(--text-secondary)',
              textAlign: 'center',
            }}
          >
            {isEn
              ? 'Authorized roles: ADMIN, HR, MANAGER, SUPERVISOR'
              : 'Role yang diizinkan: ADMIN, HR, MANAGER, SUPERVISOR'}
          </p>
        </form>
      </div>
    </main>
  );
}
