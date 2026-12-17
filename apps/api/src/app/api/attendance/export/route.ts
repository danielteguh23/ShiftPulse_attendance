import { NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-response';
import { prisma } from '@/lib/prisma';
import { attendanceHistoryQuerySchema } from '@/lib/validations/attendance';
import { requireAuth } from '@/middleware/auth';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

function escapeCsvCell(
  value: string | number | boolean | null | undefined,
): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (
    str.includes(',') ||
    str.includes('"') ||
    str.includes('\n') ||
    str.includes('\r')
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(cells: Array<string | number | boolean | null | undefined>): string {
  return cells.map(escapeCsvCell).join(',');
}

function formatWibTime(dt: Date | null | undefined): string {
  if (!dt) return '-';
  const wib = new Date(dt.getTime() + WIB_OFFSET_MS);
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mm = String(wib.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatWibDateTime(dt: Date): string {
  const wib = new Date(dt.getTime() + WIB_OFFSET_MS);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const d = String(wib.getUTCDate()).padStart(2, '0');
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mm = String(wib.getUTCMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm} WIB`;
}

function formatMinutesAsHours(totalMinutes: number): string {
  if (totalMinutes <= 0) return '0j 00m';
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}j ${String(m).padStart(2, '0')}m`;
}

function formatAttendanceStatus(status: string): string {
  if (status === 'LATE') return 'Terlambat';
  if (status === 'REMOTE') return 'Hadir Remote';
  return 'Tepat Waktu';
}

function formatRequestType(type: string): string {
  if (type === 'SICK') return 'Izin Sakit';
  if (type === 'ANNUAL_LEAVE') return 'Cuti Tahunan';
  if (type === 'OVERTIME') return 'Lembur';
  if (type === 'CLOCK_CORRECTION') return 'Koreksi Jam Absen';
  return type;
}

function formatRequestStatus(status: string): string {
  if (status === 'APPROVED') return 'Disetujui';
  if (status === 'REJECTED') return 'Ditolak';
  return 'Menunggu';
}

export async function GET(req: Request) {
  try {
    const auth = await requireAuth(req, {
      roles: ['ADMIN', 'HR', 'MANAGER', 'SUPERVISOR'],
    });
    const { searchParams } = new URL(req.url);
    const parsed = attendanceHistoryQuerySchema.parse({
      month: searchParams.get('month') ?? undefined,
    });

    const now = new Date();
    const [yearStr, monthStr] = parsed.month ? parsed.month.split('-') : [];
    const year = yearStr ? Number(yearStr) : now.getUTCFullYear();
    const monthIndex = monthStr ? Number(monthStr) - 1 : now.getUTCMonth();

    const start = new Date(Date.UTC(year, monthIndex, 1));
    const end = new Date(Date.UTC(year, monthIndex + 1, 1));
    const monthLabel = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

    const [tenant, users, rows, requests] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: auth.tenantId },
        select: { name: true },
      }),
      prisma.user.findMany({
        where: { tenantId: auth.tenantId },
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          isRemoteWorker: true,
          branch: { select: { name: true } },
          shift: { select: { name: true, startTime: true, endTime: true } },
        },
      }),
      prisma.attendance.findMany({
        where: {
          tenantId: auth.tenantId,
          date: { gte: start, lt: end },
        },
        orderBy: [
          { user: { fullName: 'asc' } },
          { date: 'asc' },
          { clockInTime: 'asc' },
        ],
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              shift: { select: { name: true, startTime: true, endTime: true } },
            },
          },
          branch: { select: { name: true } },
        },
      }),
      prisma.leaveRequest.findMany({
        where: {
          tenantId: auth.tenantId,
          startDate: { lt: end },
          endDate: { gte: start },
        },
        orderBy: [{ user: { fullName: 'asc' } }, { startDate: 'asc' }],
        include: {
          user: { select: { id: true, fullName: true } },
        },
      }),
    ]);

    const lines: string[] = [];

    // Report Header
    lines.push(csvRow(['LAPORAN REKAP KEHADIRAN KARYAWAN - SHIFTPULSE']));
    lines.push(csvRow(['Perusahaan', tenant?.name ?? '-']));
    lines.push(csvRow(['Periode', monthLabel]));
    lines.push(csvRow(['Tanggal Ekspor', formatWibDateTime(now)]));
    lines.push('');

    // SECTION 1: Per-Employee Summary
    lines.push(csvRow(['RINGKASAN KEHADIRAN PER KARYAWAN']));
    lines.push(
      csvRow([
        'No',
        'Nama Karyawan',
        'Email',
        'Role',
        'Cabang',
        'Shift',
        'Total Hadir (Hari)',
        'Tepat Waktu (Hari)',
        'Terlambat (Kali)',
        'Total Menit Telat',
        'Izin/Cuti Disetujui (Hari)',
        'Total Istirahat (Menit)',
        'Total Jam Kerja Bersih',
      ]),
    );

    let sumPresent = 0;
    let sumOnTime = 0;
    let sumLate = 0;
    let sumLateMins = 0;
    let sumLeaveDays = 0;
    let sumBreakMins = 0;
    let sumWorkMins = 0;

    users.forEach((emp, idx) => {
      const empRows = rows.filter((r) => r.userId === emp.id);
      const empApprovedLeaves = requests.filter(
        (rq) =>
          rq.userId === emp.id &&
          rq.status === 'APPROVED' &&
          (rq.type === 'SICK' || rq.type === 'ANNUAL_LEAVE'),
      );

      let onTimeDays = 0;
      let lateCount = 0;
      let lateMins = 0;
      let breakMins = 0;
      let workMins = 0;

      for (const r of empRows) {
        if (r.status === 'LATE') {
          lateCount += 1;
          lateMins += r.lateMinutes;
        } else {
          onTimeDays += 1;
        }
        breakMins += r.breakDurationMins;
        if (r.clockOutTime) {
          const gross = Math.max(
            0,
            Math.round(
              (r.clockOutTime.getTime() - r.clockInTime.getTime()) / 60_000,
            ),
          );
          workMins += Math.max(0, gross - r.breakDurationMins);
        }
      }

      let leaveDays = 0;
      for (const lv of empApprovedLeaves) {
        const clampedStart = lv.startDate < start ? start : lv.startDate;
        const clampedEnd =
          lv.endDate >= end
            ? new Date(end.getTime() - 86_400_000)
            : lv.endDate;
        const days =
          Math.floor(
            (clampedEnd.getTime() - clampedStart.getTime()) / 86_400_000,
          ) + 1;
        leaveDays += Math.max(0, days);
      }

      sumPresent += empRows.length;
      sumOnTime += onTimeDays;
      sumLate += lateCount;
      sumLateMins += lateMins;
      sumLeaveDays += leaveDays;
      sumBreakMins += breakMins;
      sumWorkMins += workMins;

      const shiftLabel = emp.shift
        ? `${emp.shift.name} (${emp.shift.startTime}-${emp.shift.endTime})`
        : 'Fleksibel';

      lines.push(
        csvRow([
          idx + 1,
          emp.fullName,
          emp.email,
          emp.role,
          emp.isRemoteWorker
            ? `${emp.branch?.name ?? 'Lapangan'} (Remote)`
            : (emp.branch?.name ?? '-'),
          shiftLabel,
          empRows.length,
          onTimeDays,
          lateCount,
          lateMins,
          leaveDays,
          breakMins,
          formatMinutesAsHours(workMins),
        ]),
      );
    });

    lines.push(
      csvRow([
        '',
        'TOTAL KESELURUHAN',
        '',
        '',
        '',
        '',
        sumPresent,
        sumOnTime,
        sumLate,
        sumLateMins,
        sumLeaveDays,
        sumBreakMins,
        formatMinutesAsHours(sumWorkMins),
      ]),
    );
    lines.push('');

    // SECTION 2: Detailed Daily History Grouped by Employee
    lines.push(csvRow(['RINCIAN RIWAYAT ABSENSI HARIAN PER KARYAWAN']));
    lines.push(
      csvRow([
        'No',
        'Nama Karyawan',
        'Tanggal',
        'Cabang',
        'Shift',
        'Jam Masuk (WIB)',
        'Jam Pulang (WIB)',
        'Istirahat (Menit)',
        'Jam Kerja Bersih',
        'Status',
        'Keterlambatan (Menit)',
        'Jarak GPS (m)',
        'Sumber Data',
      ]),
    );

    rows.forEach((row, idx) => {
      const netWorkMins = row.clockOutTime
        ? Math.max(
            0,
            Math.round(
              (row.clockOutTime.getTime() - row.clockInTime.getTime()) / 60_000,
            ) - row.breakDurationMins,
          )
        : 0;

      const shiftLabel = row.user.shift
        ? `${row.user.shift.startTime}-${row.user.shift.endTime}`
        : 'Fleksibel';

      lines.push(
        csvRow([
          idx + 1,
          row.user.fullName,
          row.date.toISOString().slice(0, 10),
          row.branch.name,
          shiftLabel,
          formatWibTime(row.clockInTime),
          formatWibTime(row.clockOutTime),
          row.breakDurationMins,
          row.clockOutTime ? formatMinutesAsHours(netWorkMins) : 'Belum Pulang',
          formatAttendanceStatus(row.status),
          row.lateMinutes,
          Math.round(row.clockInDistanceM),
          row.isSyncedFromOffline ? 'Offline Sync' : 'Online',
        ]),
      );
    });

    lines.push('');

    // SECTION 3: Leave, Overtime & Clock Correction Requests
    lines.push(csvRow(['RIWAYAT IZIN, CUTI, LEMBUR, DAN KOREKSI ABSEN']));
    lines.push(
      csvRow([
        'No',
        'Nama Karyawan',
        'Jenis Pengajuan',
        'Tanggal Mulai',
        'Tanggal Selesai',
        'Status',
        'Alasan & Catatan',
      ]),
    );

    requests.forEach((rq, idx) => {
      lines.push(
        csvRow([
          idx + 1,
          rq.user.fullName,
          formatRequestType(rq.type),
          rq.startDate.toISOString().slice(0, 10),
          rq.endDate.toISOString().slice(0, 10),
          formatRequestStatus(rq.status),
          rq.reason.replace(/\r?\n/g, ' | '),
        ]),
      );
    });

    // Prefix UTF-8 BOM so Microsoft Excel opens Indonesian characters & columns cleanly.
    const csvContent = `\uFEFF${lines.join('\r\n')}`;

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="shiftpulse-rekap-${monthLabel}.csv"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
