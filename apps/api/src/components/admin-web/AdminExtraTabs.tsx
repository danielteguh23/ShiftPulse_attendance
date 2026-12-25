'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { adminFetch, type AuthUserProfile } from '@/components/admin-web/adminApi';
import { csvSafeCell, escapeHtml } from '@/components/admin-web/adminFormat';
import { IconDownload } from '@/components/admin-web/WebAdminIcons';

export interface PayrollItem {
  user: {
    id: string;
    fullName: string;
    email: string;
    role: string;
    branch: { id: string; name: string } | null;
  };
  presentDays: number;
  lateCount: number;
  overtimeHours: number;
  baseSalary: number;
  attendanceAllowance: number;
  overtimePay: number;
  lateDeduction: number;
  netSalary: number;
}

export interface PayrollResponse {
  month: string;
  totals: {
    baseSalary: number;
    attendanceAllowance: number;
    overtimePay: number;
    lateDeduction: number;
    netSalary: number;
  };
  items: PayrollItem[];
}

export interface AnalyticsResponse {
  days: number;
  totalEmployees: number;
  dailyTrend: Array<{
    date: string;
    label: string;
    onTime: number;
    late: number;
    total: number;
  }>;
  topPunctual: Array<{
    userId: string;
    fullName: string;
    role: string;
    branchName: string;
    presentDays: number;
    onTimeCount: number;
    lateCount: number;
    totalLateMinutes: number;
    onTimeRate: number;
  }>;
  lateAlerts: Array<{
    userId: string;
    fullName: string;
    role: string;
    branchName: string;
    presentDays: number;
    lateCount: number;
    totalLateMinutes: number;
    onTimeRate: number;
  }>;
}

export interface RosterResponse {
  shifts: Array<{ id: string; name: string; startTime: string; endTime: string }>;
  rows: Array<{
    user: {
      id: string;
      fullName: string;
      role: string;
      branch: { id: string; name: string } | null;
    };
    days: Array<{
      dayOfWeek: number;
      isExplicit: boolean;
      shift: { id: string; name: string; startTime: string; endTime: string } | null;
    }>;
  }>;
}

export interface ShiftSwapItem {
  id: string;
  date: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requester: { id: string; fullName: string };
  targetUser: { id: string; fullName: string };
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-');
  const dt = new Date(Number(y), Number(m) - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function PayrollTab({
  user,
  isEn,
  month,
  onChangeMonth,
  onToast,
  refreshSignal = 0,
}: {
  user: AuthUserProfile;
  isEn: boolean;
  month: string;
  onChangeMonth: (next: string) => void;
  onToast: (tone: 'success' | 'danger', msg: string) => void;
  refreshSignal?: number;
}) {
  const [data, setData] = useState<PayrollResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch<PayrollResponse>(
        `/api/payroll?month=${encodeURIComponent(month)}`,
      );
      setData(res);
    } catch (err) {
      onToast('danger', err instanceof Error ? err.message : 'Gagal memuat payroll.');
    } finally {
      setLoading(false);
    }
  }, [month, onToast]);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  const handleExportPayrollCsv = () => {
    if (!data) return;
    const header = [
      'No',
      'Nama Karyawan',
      'Role',
      'Cabang',
      'Hadir (Hari)',
      'Telat (Kali)',
      'Lembur (Jam)',
      'Gaji Pokok',
      'Tunjangan',
      'Uang Lembur',
      'Potongan Telat',
      'Total Bersih',
    ].join(',');
    const rows = data.items.map((item, idx) =>
      [
        idx + 1,
        csvSafeCell(item.user.fullName),
        csvSafeCell(item.user.role),
        csvSafeCell(item.user.branch?.name ?? '-'),
        item.presentDays,
        item.lateCount,
        item.overtimeHours,
        item.baseSalary,
        item.attendanceAllowance,
        item.overtimePay,
        item.lateDeduction,
        item.netSalary,
      ].join(','),
    );
    const csv = `\uFEFF${[header, ...rows].join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shiftpulse-payroll-${data.month}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast(
      'success',
      isEn
        ? `Payroll CSV for ${data.month} downloaded.`
        : `CSV Payroll ${data.month} berhasil diunduh.`,
    );
  };

  const handlePrintPayroll = () => {
    if (!data) return;
    const win = window.open('', '_blank');
    if (!win) return;
    const rowsHtml = data.items
      .map(
        (it) => `<tr>
        <td><strong>${escapeHtml(it.user.fullName)}</strong><br/><span class="m">${escapeHtml(it.user.role)} | ${escapeHtml(it.user.branch?.name ?? '-')}</span></td>
        <td class="n">Rp ${it.baseSalary.toLocaleString('id-ID')}</td>
        <td class="n">+Rp ${it.attendanceAllowance.toLocaleString('id-ID')}</td>
        <td class="n">+Rp ${it.overtimePay.toLocaleString('id-ID')}</td>
        <td class="n">-Rp ${it.lateDeduction.toLocaleString('id-ID')}</td>
        <td class="n"><strong>Rp ${it.netSalary.toLocaleString('id-ID')}</strong></td>
      </tr>`,
      )
      .join('');
    win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Payroll ${escapeHtml(data.month)}</title><style>
      body{font-family:system-ui,sans-serif;color:#1C1917;max-width:960px;margin:28px auto;padding:20px}
      .h{display:flex;justify-content:space-between;border-bottom:2px solid #1C1917;padding-bottom:12px;margin-bottom:20px}
      table{width:100%;border-collapse:collapse;font-size:13px}
      th,td{padding:10px 8px;border-bottom:1px solid #E7E5E4;text-align:left}
      th.n,td.n{text-align:right;font-variant-numeric:tabular-nums}
      .m{font-size:12px;color:#57534E}
    </style></head><body>
      <div class="h"><div><strong>ShiftPulse Payroll: ${escapeHtml(user.tenant.name)}</strong></div><div>Periode: <strong>${escapeHtml(data.month)}</strong></div></div>
      <table><thead><tr><th>Karyawan</th><th class="n">Gaji Pokok</th><th class="n">Tunjangan</th><th class="n">Lembur</th><th class="n">Potongan</th><th class="n">Total Diterima</th></tr></thead>
      <tbody>${rowsHtml}</tbody></table>
    </body></html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button type="button" className="sp-btn sp-btn-secondary" onClick={() => onChangeMonth(shiftMonth(month, -1))}>
            {'<'}
          </button>
          <span className="tabular" style={{ fontWeight: 800, fontSize: 15 }}>{month}</span>
          <button type="button" className="sp-btn sp-btn-secondary" onClick={() => onChangeMonth(shiftMonth(month, 1))}>
            {'>'}
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="sp-btn sp-btn-secondary" disabled={!data} onClick={handlePrintPayroll}>
            {isEn ? 'Print / PDF' : 'Cetak / PDF'}
          </button>
          <button type="button" className="sp-btn sp-btn-primary" disabled={!data} onClick={handleExportPayrollCsv}>
            <IconDownload />
            <span>{isEn ? 'Export Payroll CSV' : 'Ekspor CSV Payroll'}</span>
          </button>
        </div>
      </div>

      {data ? (
        <div className="sp-kpi-grid">
          <div className="sp-kpi-card">
            <span className="sp-kpi-label">{isEn ? 'Total Base + Allowance' : 'Total Pokok & Tunjangan'}</span>
            <span className="sp-kpi-value tabular" style={{ fontSize: 20 }}>
              Rp {(data.totals.baseSalary + data.totals.attendanceAllowance).toLocaleString('id-ID')}
            </span>
          </div>
          <div className="sp-kpi-card">
            <span className="sp-kpi-label">{isEn ? 'Total Overtime Pay' : 'Total Uang Lembur'}</span>
            <span className="sp-kpi-value tabular" style={{ fontSize: 20, color: 'var(--success-text)' }}>
              +Rp {data.totals.overtimePay.toLocaleString('id-ID')}
            </span>
          </div>
          <div className="sp-kpi-card">
            <span className="sp-kpi-label">{isEn ? 'Total Late Deductions' : 'Total Potongan Telat'}</span>
            <span className="sp-kpi-value tabular" style={{ fontSize: 20, color: 'var(--danger-text)' }}>
              -Rp {data.totals.lateDeduction.toLocaleString('id-ID')}
            </span>
          </div>
          <div className="sp-kpi-card">
            <span className="sp-kpi-label">{isEn ? 'Net Monthly Payroll' : 'Total Penggajian Bersih'}</span>
            <span className="sp-kpi-value tabular" style={{ fontSize: 20, color: 'var(--accent-subtle)' }}>
              Rp {data.totals.netSalary.toLocaleString('id-ID')}
            </span>
          </div>
        </div>
      ) : null}

      <div className="sp-card">
        {loading ? (
          <div className="sp-skeleton-stack">
            <div className="sp-skeleton-row" />
            <div className="sp-skeleton-row" />
            <div className="sp-skeleton-row" />
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="sp-empty">
            <div className="sp-empty-title">{isEn ? 'No Payroll Data' : 'Belum Ada Data Penggajian'}</div>
          </div>
        ) : (
          <div className="sp-table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>{isEn ? 'Employee' : 'Karyawan'}</th>
                  <th>{isEn ? 'Attendance' : 'Kehadiran'}</th>
                  <th>{isEn ? 'Base + Allow' : 'Pokok + Tunj.'}</th>
                  <th>{isEn ? 'Overtime' : 'Lembur'}</th>
                  <th>{isEn ? 'Late Deduct' : 'Potongan'}</th>
                  <th>{isEn ? 'Net Pay' : 'Total Bersih'}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((it) => (
                  <tr key={it.user.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{it.user.fullName}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {it.user.role} | {it.user.branch?.name ?? '-'}
                      </div>
                    </td>
                    <td className="tabular">
                      {it.presentDays}d | {it.lateCount}x {isEn ? 'late' : 'telat'}
                    </td>
                    <td className="tabular">
                      Rp {(it.baseSalary + it.attendanceAllowance).toLocaleString('id-ID')}
                    </td>
                    <td className="tabular" style={{ color: 'var(--success-text)', fontWeight: 600 }}>
                      +Rp {it.overtimePay.toLocaleString('id-ID')} ({it.overtimeHours}h)
                    </td>
                    <td className="tabular" style={{ color: 'var(--danger-text)', fontWeight: 600 }}>
                      -Rp {it.lateDeduction.toLocaleString('id-ID')}
                    </td>
                    <td className="tabular" style={{ fontWeight: 800, color: 'var(--accent-subtle)' }}>
                      Rp {it.netSalary.toLocaleString('id-ID')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function AnalyticsTab({
  isEn,
  onToast,
  refreshSignal = 0,
}: {
  isEn: boolean;
  onToast: (tone: 'success' | 'danger', msg: string) => void;
  refreshSignal?: number;
}) {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    adminFetch<AnalyticsResponse>('/api/attendance/analytics?days=14')
      .then(setData)
      .catch((err) =>
        onToast('danger', err instanceof Error ? err.message : 'Gagal memuat analitik.'),
      )
      .finally(() => setLoading(false));
  }, [onToast, refreshSignal]);

  if (loading) {
    return (
      <div className="sp-card">
        <div className="sp-skeleton-stack">
          <div className="sp-skeleton-row" style={{ height: 180 }} />
          <div className="sp-skeleton-row" />
        </div>
      </div>
    );
  }

  if (!data) return null;

  const maxDayTotal = Math.max(1, ...data.dailyTrend.map((d) => d.total));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sp-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
              {isEn
                ? 'Daily Attendance & Late Trend (Last 14 Days)'
                : 'Tren Kehadiran & Keterlambatan Harian (14 Hari Terakhir)'}
            </h2>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {isEn
                ? 'Emerald = On Time / Remote, Amber = Late'
                : 'Hijau = Tepat Waktu / Remote, Amber = Terlambat'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <span className="sp-badge sp-badge-success">{isEn ? 'On Time' : 'Tepat Waktu'}</span>
            <span className="sp-badge sp-badge-warning">{isEn ? 'Late' : 'Terlambat'}</span>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${data.dailyTrend.length}, minmax(0, 1fr))`,
            gap: 8,
            alignItems: 'end',
            height: 180,
            paddingTop: 16,
          }}
        >
          {data.dailyTrend.map((day) => {
            const onTimeH = Math.round((day.onTime / maxDayTotal) * 130);
            const lateH = Math.round((day.late / maxDayTotal) * 130);
            return (
              <div
                key={day.date}
                title={`${day.date}: ${day.onTime} On Time, ${day.late} Late`}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span className="tabular" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {day.total > 0 ? day.total : ''}
                </span>
                <div
                  style={{
                    width: '100%',
                    maxWidth: 28,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    minHeight: 4,
                    borderRadius: 6,
                    overflow: 'hidden',
                    background: day.total === 0 ? 'var(--surface-elevated)' : 'transparent',
                  }}
                >
                  {lateH > 0 ? (
                    <div style={{ height: lateH, background: 'var(--accent)' }} />
                  ) : null}
                  {onTimeH > 0 ? (
                    <div style={{ height: onTimeH, background: 'var(--success-border)' }} />
                  ) : null}
                </div>
                <span className="tabular" style={{ fontSize: 11.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                  {day.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="sp-grid-2">
        <div className="sp-card">
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
            {isEn ? 'Most Punctual Employees (This Month)' : 'Karyawan Paling Disiplin (Bulan Ini)'}
          </h2>
          {data.topPunctual.length === 0 ? (
            <div className="sp-empty">
              <div className="sp-empty-title">{isEn ? 'No attendance records yet' : 'Belum ada catatan bulan ini'}</div>
            </div>
          ) : (
            data.topPunctual.map((emp, idx) => (
              <div
                key={emp.userId}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700 }}>
                    #{idx + 1} {emp.fullName}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {emp.branchName} | {emp.onTimeCount}/{emp.presentDays}{' '}
                    {isEn ? 'days on time' : 'hari tepat waktu'}
                  </div>
                </div>
                <span className="sp-badge sp-badge-success tabular">{emp.onTimeRate}%</span>
              </div>
            ))
          )}
        </div>

        <div className="sp-card">
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
            {isEn ? 'Late Attendance Watchlist' : 'Peringatan Keterlambatan'}
          </h2>
          {data.lateAlerts.length === 0 ? (
            <div className="sp-empty">
              <div className="sp-empty-title">
                {isEn ? 'Zero Late Arrivals This Month' : 'Tidak Ada Keterlambatan Bulan Ini'}
              </div>
            </div>
          ) : (
            data.lateAlerts.map((emp) => (
              <div
                key={emp.userId}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'var(--bg)',
                  border: `1px solid ${emp.lateCount >= 3 ? 'var(--danger-border)' : 'var(--warning-border)'}`,
                }}
              >
                <div>
                  <div style={{ fontWeight: 700 }}>{emp.fullName}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {emp.branchName} | {emp.totalLateMinutes}{' '}
                    {isEn ? 'total late mins' : 'menit total telat'}
                  </div>
                </div>
                <span
                  className={`sp-badge tabular ${emp.lateCount >= 3 ? 'sp-badge-danger' : 'sp-badge-warning'}`}
                >
                  {emp.lateCount}x {isEn ? 'Late' : 'Telat'}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

const DAY_LABELS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const DAY_LABELS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function RosterAndSwapTab({
  isEn,
  canEditRoster,
  onToast,
  refreshSignal = 0,
}: {
  isEn: boolean;
  canEditRoster: boolean;
  onToast: (tone: 'success' | 'danger', msg: string) => void;
  refreshSignal?: number;
}) {
  const [roster, setRoster] = useState<RosterResponse | null>(null);
  const [swaps, setSwaps] = useState<ShiftSwapItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingCell, setSavingCell] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, sRes] = await Promise.all([
        adminFetch<RosterResponse>('/api/roster'),
        adminFetch<{ swaps: ShiftSwapItem[] }>('/api/shift-swaps'),
      ]);
      setRoster(rRes);
      setSwaps(sRes.swaps);
    } catch (err) {
      onToast('danger', err instanceof Error ? err.message : 'Gagal memuat roster.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  const handleAssignDay = async (
    userId: string,
    dayOfWeek: number,
    shiftId: string | null,
  ) => {
    const cellKey = `${userId}-${dayOfWeek}`;
    setSavingCell(cellKey);
    try {
      await adminFetch('/api/roster', {
        method: 'PUT',
        body: { userId, dayOfWeek, shiftId },
      });
      await load();
      onToast(
        'success',
        isEn ? 'Weekly roster updated.' : 'Jadwal roster mingguan diperbarui.',
      );
    } catch (err) {
      onToast('danger', err instanceof Error ? err.message : 'Gagal menyimpan roster.');
    } finally {
      setSavingCell(null);
    }
  };

  const handleReviewSwap = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    try {
      const res = await adminFetch<{ swap: ShiftSwapItem }>(`/api/shift-swaps/${id}`, {
        method: 'PATCH',
        body: { status },
      });
      setSwaps((prev) => prev.map((s) => (s.id === id ? res.swap : s)));
      onToast(
        'success',
        status === 'APPROVED'
          ? isEn
            ? 'Shift swap approved.'
            : 'Tukar shift disetujui.'
          : isEn
            ? 'Shift swap rejected.'
            : 'Tukar shift ditolak.',
      );
    } catch (err) {
      onToast('danger', err instanceof Error ? err.message : 'Gagal memproses tukar shift.');
    }
  };

  const dayLabels = isEn ? DAY_LABELS_EN : DAY_LABELS_ID;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sp-card">
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
          {isEn ? 'Weekly Shift Roster Matrix' : 'Matriks Roster Shift Mingguan'}
        </h2>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          {isEn
            ? 'Assign specific shifts or Day Off per weekday for each employee.'
            : 'Atur shift atau hari libur per hari (Senin sampai Minggu) untuk masing-masing karyawan.'}
        </span>

        {loading ? (
          <div className="sp-skeleton-stack">
            <div className="sp-skeleton-row" />
            <div className="sp-skeleton-row" />
          </div>
        ) : !roster ? null : (
          <div className="sp-table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>{isEn ? 'Employee' : 'Karyawan'}</th>
                  {dayLabels.map((d) => (
                    <th key={d}>{d}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {roster.rows.map((row) => (
                  <tr key={row.user.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div style={{ fontWeight: 700 }}>{row.user.fullName}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {row.user.branch?.name ?? '-'}
                      </div>
                    </td>
                    {row.days.map((day) => {
                      const cellKey = `${row.user.id}-${day.dayOfWeek}`;
                      return (
                        <td key={day.dayOfWeek} style={{ minWidth: 112 }}>
                          <select
                            className="sp-select"
                            style={{ minHeight: 40, fontSize: 12, padding: '6px 8px' }}
                            disabled={!canEditRoster || savingCell === cellKey}
                            value={day.shift?.id ?? ''}
                            onChange={(e) =>
                              void handleAssignDay(
                                row.user.id,
                                day.dayOfWeek,
                                e.target.value || null,
                              )
                            }
                          >
                            <option value="">{isEn ? 'Day Off' : 'Libur'}</option>
                            {roster.shifts.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.startTime})
                              </option>
                            ))}
                          </select>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="sp-card">
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>
          {isEn ? 'Shift Swap Requests' : 'Pengajuan Tukar Shift'} ({swaps.length})
        </h2>
        {swaps.length === 0 ? (
          <div className="sp-empty">
            <div className="sp-empty-title">
              {isEn ? 'No Shift Swap Requests Yet' : 'Belum Ada Pengajuan Tukar Shift'}
            </div>
            <div className="sp-empty-desc">
              {isEn
                ? 'Employees can request a shift swap with a colleague from the Schedule modal in the mobile app.'
                : 'Karyawan dapat mengajukan tukar shift dengan rekan kerja melalui menu Jadwal di aplikasi mobile.'}
            </div>
          </div>
        ) : (
          <div className="sp-table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>{isEn ? 'Requester' : 'Pengaju'}</th>
                  <th>{isEn ? 'Swap With' : 'Tukar Dengan'}</th>
                  <th>{isEn ? 'Date' : 'Tanggal'}</th>
                  <th>{isEn ? 'Reason' : 'Alasan'}</th>
                  <th>Status / {isEn ? 'Action' : 'Aksi'}</th>
                </tr>
              </thead>
              <tbody>
                {swaps.map((sw) => (
                  <tr key={sw.id}>
                    <td style={{ fontWeight: 700 }}>{sw.requester.fullName}</td>
                    <td>{sw.targetUser.fullName}</td>
                    <td className="tabular">{sw.date.slice(0, 10)}</td>
                    <td style={{ fontSize: 13 }}>{sw.reason}</td>
                    <td>
                      {sw.status === 'PENDING' ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="sp-btn sp-btn-danger"
                            style={{ minHeight: 40, padding: '0 12px', fontSize: 12 }}
                            onClick={() => void handleReviewSwap(sw.id, 'REJECTED')}
                          >
                            {isEn ? 'Reject' : 'Tolak'}
                          </button>
                          <button
                            type="button"
                            className="sp-btn sp-btn-primary"
                            style={{ minHeight: 40, padding: '0 12px', fontSize: 12 }}
                            onClick={() => void handleReviewSwap(sw.id, 'APPROVED')}
                          >
                            {isEn ? 'Approve' : 'Setujui'}
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`sp-badge ${sw.status === 'APPROVED' ? 'sp-badge-success' : 'sp-badge-danger'}`}
                        >
                          {sw.status === 'APPROVED'
                            ? isEn
                              ? 'Approved'
                              : 'Disetujui'
                            : isEn
                              ? 'Rejected'
                              : 'Ditolak'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
