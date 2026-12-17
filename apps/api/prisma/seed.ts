import { AttendanceStatus, PrismaClient, RequestStatus, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const SEED_IDS = {
  tenant: '11111111-1111-4111-8111-111111111111',
  branchJakarta: '22222222-2222-4222-8222-222222222201',
  branchBandung: '22222222-2222-4222-8222-222222222202',
  shiftRegular: '33333333-3333-4333-8333-333333333301',
  shiftMorning: '33333333-3333-4333-8333-333333333302',
} as const;

const DEFAULT_SEED_PASSWORD = 'Password123!';
const BCRYPT_ROUNDS = 12;

async function main() {
  const passwordHash = await bcrypt.hash(DEFAULT_SEED_PASSWORD, BCRYPT_ROUNDS);

  const tenant = await prisma.tenant.upsert({
    where: { id: SEED_IDS.tenant },
    update: { name: 'PT Nusantara Ritel Terpadu' },
    create: {
      id: SEED_IDS.tenant,
      name: 'PT Nusantara Ritel Terpadu',
    },
  });

  const [branchJakarta, branchBandung] = await Promise.all([
    prisma.branch.upsert({
      where: { id: SEED_IDS.branchJakarta },
      update: {
        tenantId: tenant.id,
        name: 'Cabang Pusat Sudirman',
        address: 'Jl. Jend. Sudirman Kav. 52-53, Jakarta Selatan',
        latitude: -6.225014,
        longitude: 106.809723,
        radiusMeters: 100,
      },
      create: {
        id: SEED_IDS.branchJakarta,
        tenantId: tenant.id,
        name: 'Cabang Pusat Sudirman',
        address: 'Jl. Jend. Sudirman Kav. 52-53, Jakarta Selatan',
        latitude: -6.225014,
        longitude: 106.809723,
        radiusMeters: 100,
      },
    }),
    prisma.branch.upsert({
      where: { id: SEED_IDS.branchBandung },
      update: {
        tenantId: tenant.id,
        name: 'Cabang Operasional Dago',
        address: 'Jl. Ir. H. Juanda No. 112, Bandung',
        latitude: -6.889836,
        longitude: 107.613144,
        radiusMeters: 80,
      },
      create: {
        id: SEED_IDS.branchBandung,
        tenantId: tenant.id,
        name: 'Cabang Operasional Dago',
        address: 'Jl. Ir. H. Juanda No. 112, Bandung',
        latitude: -6.889836,
        longitude: 107.613144,
        radiusMeters: 80,
      },
    }),
  ]);

  const [shiftRegular, shiftMorning] = await Promise.all([
    prisma.shift.upsert({
      where: { id: SEED_IDS.shiftRegular },
      update: {
        tenantId: tenant.id,
        name: 'Regular Office',
        startTime: '09:00',
        endTime: '17:00',
        gracePeriodMins: 15,
      },
      create: {
        id: SEED_IDS.shiftRegular,
        tenantId: tenant.id,
        name: 'Regular Office',
        startTime: '09:00',
        endTime: '17:00',
        gracePeriodMins: 15,
      },
    }),
    prisma.shift.upsert({
      where: { id: SEED_IDS.shiftMorning },
      update: {
        tenantId: tenant.id,
        name: 'Shift Pagi Operasional',
        startTime: '08:00',
        endTime: '16:00',
        gracePeriodMins: 10,
      },
      create: {
        id: SEED_IDS.shiftMorning,
        tenantId: tenant.id,
        name: 'Shift Pagi Operasional',
        startTime: '08:00',
        endTime: '16:00',
        gracePeriodMins: 10,
      },
    }),
  ]);

  const usersToSeed = [
    {
      email: 'admin@nusantararitel.co.id',
      fullName: 'Raka Pratama',
      role: Role.ADMIN,
      branchId: branchJakarta.id,
      shiftId: shiftRegular.id,
      isRemoteWorker: false,
    },
    {
      email: 'nadia.kusuma@nusantararitel.co.id',
      fullName: 'Nadia Kusuma',
      role: Role.EMPLOYEE,
      branchId: branchJakarta.id,
      shiftId: shiftRegular.id,
      isRemoteWorker: false,
    },
    {
      email: 'dimas.saputra@nusantararitel.co.id',
      fullName: 'Dimas Saputra',
      role: Role.EMPLOYEE,
      branchId: branchBandung.id,
      shiftId: shiftMorning.id,
      isRemoteWorker: false,
    },
    {
      email: 'hr@nusantararitel.co.id',
      fullName: 'Maya Lestari',
      role: Role.HR,
      branchId: branchJakarta.id,
      shiftId: shiftRegular.id,
      isRemoteWorker: false,
    },
    {
      email: 'manager@nusantararitel.co.id',
      fullName: 'Hendra Wijaya',
      role: Role.MANAGER,
      branchId: branchJakarta.id,
      shiftId: shiftRegular.id,
      isRemoteWorker: false,
    },
    {
      email: 'supervisor@nusantararitel.co.id',
      fullName: 'Fajar Nugroho',
      role: Role.SUPERVISOR,
      branchId: branchBandung.id,
      shiftId: shiftMorning.id,
      isRemoteWorker: false,
    },
    {
      email: 'intern@nusantararitel.co.id',
      fullName: 'Bagas Pratama',
      role: Role.INTERN,
      branchId: branchJakarta.id,
      shiftId: shiftRegular.id,
      isRemoteWorker: false,
    },
    {
      email: 'siti.rahmawati@nusantararitel.co.id',
      fullName: 'Siti Rahmawati',
      role: Role.EMPLOYEE,
      branchId: branchJakarta.id,
      shiftId: shiftRegular.id,
      isRemoteWorker: true,
    },
  ];

  const seededUsers = new Map<string, { id: string; branchId: string | null }>();

  for (const user of usersToSeed) {
    const saved = await prisma.user.upsert({
      where: { email: user.email },
      update: {
        tenantId: tenant.id,
        fullName: user.fullName,
        passwordHash,
        role: user.role,
        branchId: user.branchId,
        shiftId: user.shiftId,
        isRemoteWorker: user.isRemoteWorker,
      },
      create: {
        tenantId: tenant.id,
        fullName: user.fullName,
        email: user.email,
        passwordHash,
        role: user.role,
        branchId: user.branchId,
        shiftId: user.shiftId,
        isRemoteWorker: user.isRemoteWorker,
      },
      select: { id: true, branchId: true },
    });
    seededUsers.set(user.email, saved);
  }

  const adminUser = seededUsers.get('admin@nusantararitel.co.id');
  const nadiaUser = seededUsers.get('nadia.kusuma@nusantararitel.co.id');
  const dimasUser = seededUsers.get('dimas.saputra@nusantararitel.co.id');
  const sitiUser = seededUsers.get('siti.rahmawati@nusantararitel.co.id');

  // 1. Seed Demo Announcements (idempotent via deterministic IDs)
  if (adminUser) {
    const demoAnnouncements = [
      {
        id: '55555555-5555-4555-8555-555555555501',
        title: 'Penyesuaian Jadwal Operasional Akhir Tahun',
        body: 'Seluruh cabang beroperasi pukul 09:00–16:00 pada 24 dan 31 Desember. Pastikan Clock-In dilakukan sesuai shift masing-masing.',
      },
      {
        id: '55555555-5555-4555-8555-555555555502',
        title: 'Pengingat Verifikasi Foto & Geofence',
        body: 'Pastikan GPS perangkat aktif sebelum melakukan Clock-In. Jika berada di area tanpa sinyal, data presensi tetap tersimpan di antrean offline.',
      },
    ];

    for (const ann of demoAnnouncements) {
      await prisma.announcement.upsert({
        where: { id: ann.id },
        update: { title: ann.title, body: ann.body },
        create: {
          id: ann.id,
          tenantId: tenant.id,
          createdById: adminUser.id,
          title: ann.title,
          body: ann.body,
        },
      });
    }
  }

  // 2. Seed Demo Attendance History (past 3 days + today in WIB UTC+7 matching team monitor)
  const dayOffsetDate = (daysAgo: number) => {
    const wibNow = new Date(Date.now() + 420 * 60_000);
    wibNow.setUTCHours(0, 0, 0, 0);
    wibNow.setUTCDate(wibNow.getUTCDate() - daysAgo);
    return wibNow;
  };

  const makeTimeOnDay = (baseDate: Date, utcHour: number, utcMin: number) => {
    const dt = new Date(baseDate);
    dt.setUTCHours(utcHour, utcMin, 0, 0);
    return dt;
  };

  const demoPhoto =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220" viewBox="0 0 320 220"><rect width="320" height="220" fill="#1C1917"/><circle cx="160" cy="86" r="34" fill="#F59E0B" opacity="0.85"/><path d="M96 184c14-36 40-52 64-52s50 16 64 52" fill="#F59E0B" opacity="0.45"/><text x="160" y="206" text-anchor="middle" fill="#FAFAF9" font-family="sans-serif" font-size="12">ShiftPulse Verified Selfie (Demo)</text></svg>',
    );

  const demoAttendances: Array<{
    key: string;
    userId: string;
    branchId: string;
    daysAgo: number;
    inH: number;
    inM: number;
    outH: number | null;
    outM: number | null;
    status: AttendanceStatus;
    lateMinutes: number;
    distanceM: number;
  }> = [];

  if (nadiaUser) {
    demoAttendances.push(
      {
        key: '66666666-6666-4666-8666-666666666601',
        userId: nadiaUser.id,
        branchId: branchJakarta.id,
        daysAgo: 3,
        inH: 1,
        inM: 52, // 08:52 WIB
        outH: 10,
        outM: 15, // 17:15 WIB
        status: AttendanceStatus.ON_TIME,
        lateMinutes: 0,
        distanceM: 18,
      },
      {
        key: '66666666-6666-4666-8666-666666666602',
        userId: nadiaUser.id,
        branchId: branchJakarta.id,
        daysAgo: 2,
        inH: 2,
        inM: 22, // 09:22 WIB (late 7m past grace)
        outH: 10,
        outM: 30,
        status: AttendanceStatus.LATE,
        lateMinutes: 7,
        distanceM: 31,
      },
      {
        key: '66666666-6666-4666-8666-666666666603',
        userId: nadiaUser.id,
        branchId: branchJakarta.id,
        daysAgo: 1,
        inH: 1,
        inM: 55,
        outH: 11,
        outM: 10, // +1h overtime
        status: AttendanceStatus.ON_TIME,
        lateMinutes: 0,
        distanceM: 24,
      },
      {
        key: '66666666-6666-4666-8666-666666666604',
        userId: nadiaUser.id,
        branchId: branchJakarta.id,
        daysAgo: 0,
        inH: 1,
        inM: 54,
        outH: null,
        outM: null,
        status: AttendanceStatus.ON_TIME,
        lateMinutes: 0,
        distanceM: 16,
      },
    );
  }

  if (dimasUser) {
    demoAttendances.push({
      key: '66666666-6666-4666-8666-666666666605',
      userId: dimasUser.id,
      branchId: branchBandung.id,
      daysAgo: 0,
      inH: 1,
      inM: 18, // 08:18 WIB (late)
      outH: null,
      outM: null,
      status: AttendanceStatus.LATE,
      lateMinutes: 8,
      distanceM: 42,
    });
  }

  if (sitiUser) {
    demoAttendances.push({
      key: '66666666-6666-4666-8666-666666666606',
      userId: sitiUser.id,
      branchId: branchJakarta.id,
      daysAgo: 0,
      inH: 1,
      inM: 58,
      outH: null,
      outM: null,
      status: AttendanceStatus.REMOTE,
      lateMinutes: 0,
      distanceM: 0,
    });
  }

  await prisma.attendance.deleteMany({
    where: {
      idempotencyKey: { in: demoAttendances.map((a) => a.key) },
    },
  });

  for (const log of demoAttendances) {
    const date = dayOffsetDate(log.daysAgo);
    await prisma.attendance.upsert({
      where: { userId_date: { userId: log.userId, date } },
      update: {
        status: log.status,
        lateMinutes: log.lateMinutes,
        clockInPhotoUrl: demoPhoto,
      },
      create: {
        idempotencyKey: log.key,
        tenantId: tenant.id,
        userId: log.userId,
        branchId: log.branchId,
        date,
        clockInTime: makeTimeOnDay(date, log.inH, log.inM),
        clockInLat: branchJakarta.latitude,
        clockInLng: branchJakarta.longitude,
        clockInDistanceM: log.distanceM,
        clockInPhotoUrl: demoPhoto,
        clockOutTime:
          log.outH !== null && log.outM !== null
            ? makeTimeOnDay(date, log.outH, log.outM)
            : null,
        clockOutPhotoUrl: log.outH !== null ? demoPhoto : null,
        status: log.status,
        lateMinutes: log.lateMinutes,
      },
    });
  }

  // 3. Seed Demo Leave & Overtime Requests
  if (nadiaUser && dimasUser) {
    const demoRequests = [
      {
        id: '77777777-7777-4777-8777-777777777701',
        userId: nadiaUser.id,
        type: 'OVERTIME',
        startDate: dayOffsetDate(-1),
        endDate: dayOffsetDate(-1),
        reason: 'Persiapan stock opname akhir bulan di Cabang Pusat Sudirman.',
        status: RequestStatus.PENDING,
      },
      {
        id: '77777777-7777-4777-8777-777777777702',
        userId: dimasUser.id,
        type: 'ANNUAL_LEAVE',
        startDate: dayOffsetDate(-5),
        endDate: dayOffsetDate(-6),
        reason: 'Cuti keluarga ke luar kota selama 2 hari.',
        status: RequestStatus.PENDING,
      },
      {
        id: '77777777-7777-4777-8777-777777777703',
        userId: nadiaUser.id,
        type: 'SICK',
        startDate: dayOffsetDate(6),
        endDate: dayOffsetDate(6),
        reason: 'Kontrol kesehatan rutin dengan surat dokter.',
        status: RequestStatus.APPROVED,
      },
    ];

    for (const reqItem of demoRequests) {
      await prisma.leaveRequest.upsert({
        where: { id: reqItem.id },
        update: {
          type: reqItem.type,
          reason: reqItem.reason,
          status: reqItem.status,
        },
        create: {
          id: reqItem.id,
          tenantId: tenant.id,
          userId: reqItem.userId,
          type: reqItem.type,
          startDate: reqItem.startDate,
          endDate: reqItem.endDate,
          reason: reqItem.reason,
          status: reqItem.status,
          reviewedBy:
            reqItem.status === RequestStatus.APPROVED ? adminUser?.id ?? null : null,
        },
      });
    }
  }

  console.info(
    `Seed completed: 1 tenant (${tenant.name}), 2 branches, 2 shifts, 4 users, 2 announcements, ${demoAttendances.length} attendance logs, 3 requests.`,
  );
}

main()
  .catch((error) => {
    console.error('Failed to seed database:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
