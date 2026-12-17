# Product Requirements Document (PRD): ShiftPulse Mobile

## 1. Informasi Proyek & Ringkasan Produk
- **Nama Produk:** ShiftPulse — Multi-Tenant Geofenced & Offline-First Workforce Attendance App
- **Target Platform:** iOS & Android (dibangun menggunakan React Native + Expo)
- **Tujuan Portofolio:** Mendemonstrasikan kapabilitas pengembangan aplikasi mobile tingkat produksi: arsitektur *offline-first*, pemrosesan sensor perangkat keras (*GPS geofencing*, *mock location detection*, kamera langsung), keamanan multi-tenant, serta sinkronisasi data real-time.
- **Konteks Ekosistem:** Dirancang sebagai aplikasi absensi karyawan dan manajemen shift yang dapat berdiri sendiri maupun terintegrasi dengan ekosistem ritel/studio (seperti NexaPOS / StudioSync).

---

## 2. Target Pengguna & Role (RBAC)
Aplikasi menggunakan arsitektur **Multi-Tenant** (berbasis `tenantId` / `organizationId`) dengan dua peran utama:
1. **Employee (Karyawan / Staf Lapangan):**
   - Melakukan *Clock-In* dan *Clock-Out* berbasis lokasi (Geofencing) & foto *selfie* langsung.
   - Melihat jadwal shift harian/mingguan dan riwayat kehadiran pribadi.
   - Mengajukan koreksi absensi, izin, atau cuti.
   - Melakukan absensi meskipun sedang dalam kondisi tanpa koneksi internet (*Offline Mode*).
2. **Manager / Admin (Supervisor / Pemilik Toko):**
   - Mengatur titik koordinat lokasi kantor/cabang dan radius toleransi (*Geofence*).
   - Memantau status kehadiran tim secara *real-time* (Hadir, Terlambat, Izin, Belum Absen).
   - Menyetujui atau menolak pengajuan koreksi absensi dan cuti melalui *push notification*.
   - Mengekspor rekap laporan kehadiran bulanan ke format CSV/PDF.

---

## 3. Tech Stack & Arsitektur Teknis
- **Framework Mobile:** React Native (Expo SDK terbaru, Managed Workflow dengan Expo Router)
- **Bahasa:** TypeScript (Strict Mode)
- **Styling & UI:** NativeWind (Tailwind CSS untuk React Native) + Lucide React Native Icons + React Native Reanimated (animasi halus)
- **State Management & Data Fetching:** Zustand (client/UI state) + TanStack Query (server state)
- **Local Storage (Offline-First):** `expo-sqlite` (penyimpanan antrean absensi offline & cache jadwal) + `react-native-mmkv` (penyimpanan token sesi & preferensi cepat)
- **Native Modules:**
  - `expo-location` (pengambilan koordinat GPS presisi tinggi & pengecekan status *mocked*)
  - `expo-camera` (pengambilan foto *selfie* langsung tanpa akses galeri)
  - `expo-local-authentication` (autentikasi biometrik / FaceID / Fingerprint opsional saat masuk aplikasi)
  - `expo-notifications` (notifikasi pengingat shift & status persetujuan izin)
  - `@react-native-community/netinfo` (deteksi status koneksi internet secara real-time)
- **Backend & Database:** Next.js API Routes (atau Node.js/Express) + PostgreSQL + Prisma ORM
- **File Storage:** Cloudinary atau AWS S3 / Supabase Storage (untuk menyimpan bukti foto selfie dengan kompresi otomatis)

---

## 4. Fitur Utama & Spesifikasi Fungsional (MVP)

### 4.1. Autentikasi & Keamanan Multi-Tenant
- Login menggunakan Email & Password (JWT Access + Refresh Token disimpan aman di `expo-secure-store`).
- Dukungan login cepat menggunakan Biometrik perangkat (*Fingerprint / FaceID*) untuk sesi berikutnya.
- Isolasi data ketat berdasarkan `tenantId` pada setiap *request* API (mencegah IDOR lintas perusahaan/cabang).

### 4.2. Geofenced & Anti-Fraud Clock-In / Clock-Out
- **Validasi Radius (Haversine Formula):**
  - Aplikasi menghitung jarak aktual pengguna terhadap koordinat cabang (`branch.latitude`, `branch.longitude`).
  - Tombol *Clock-In* / *Clock-Out* hanya aktif jika jarak $\le$ `branch.radiusMeters` (misal: 50–100 meter), kecuali karyawan memiliki status kerja *Remote/Field*.
- **Anti-GPS Spoofing:**
  - Memeriksa flag `location.mocked === true` (Android) dan anomali akurasi GPS. Jika terdeteksi menggunakan *Fake GPS*, tombol absensi dikunci dan muncul peringatan keamanan.
- **Live Camera Selfie Verification:**
  - Membuka kamera depan secara langsung (opsi pemilihan foto dari galeri dinonaktifkan).
  - Foto otomatis dikompresi (maks. ~200–300 KB) dan diberi *watermark* metadata waktu & koordinat sebelum diunggah.
- **Kalkulasi Status Otomatis:**
  - Sistem membandingkan waktu absensi dengan jadwal shift karyawan (`shift.startTime` + toleransi keterlambatan) untuk menandai status: `ON_TIME` atau `LATE` beserta durasi keterlambatan dalam menit.

### 4.3. Arsitektur Offline-First & Background Sync Queue
- **Deteksi Koneksi:** Banner indikator halus muncul di bagian atas layar saat perangkat berada dalam mode *Offline*.
- **Local Queue Storage:**
  - Saat pengguna menekan *Clock-In* dalam keadaan offline, aplikasi tetap melakukan validasi radius GPS lokal (menggunakan data koordinat cabang yang sudah di-cache di SQLite) dan mengambil foto selfie.
  - Record absensi disimpan ke tabel lokal `offline_attendance_queue` di `expo-sqlite` dengan status `PENDING_SYNC` dan `clientCapturedAt` (timestamp perangkat).
- **Auto-Sync Engine:**
  - Ketika `@react-native-community/netinfo` mendeteksi koneksi internet kembali pulih, *sync worker* otomatis mengunggah foto dan mengirim payload ke server secara berurutan (FIFO) dengan mekanisme *exponential backoff* jika gagal.
  - Menggunakan `idempotencyKey` (UUID v4 yang dibuat di client) agar tidak terjadi duplikasi data absensi saat jaringan tidak stabil.

### 4.4. Riwayat Kehadiran & Pengajuan Koreksi / Izin
- **Attendance Log:** Daftar riwayat harian dengan filter per bulan, menampilkan jam masuk, jam pulang, total jam kerja, jarak dari titik kantor, dan status sinkronisasi (`Synced` vs `Pending Sync`).
- **Leave & Correction Request:** Formulir pengajuan izin/sakit atau koreksi jam absen (misal lupa *Clock-Out*) dengan lampiran bukti opsional.

### 4.5. Dashboard & Kontrol Manager (In-App Admin View)
- **Live Team Monitor:** Daftar karyawan pada shift hari ini beserta statusnya (`Present`, `Late`, `Absent`, `On Leave`).
- **Branch Geofence Configurator:** Tampilan peta interaktif (`react-native-maps`) bagi Admin untuk menggeser pin lokasi kantor dan mengatur slider radius geofence (30m – 500m).
- **Approval Center:** Daftar pengajuan izin/koreksi yang menunggu persetujuan dengan tombol cepat *Approve* / *Reject*.
- **Export Report:** Fitur ekspor rekap kehadiran bulanan ke format CSV yang dapat langsung dibagikan via *Native Share Sheet* (WhatsApp, Email, Google Drive).

---

## 5. Skema Database (PostgreSQL / Prisma)

```prisma
enum Role {
  ADMIN
  MANAGER
  EMPLOYEE
}

enum AttendanceStatus {
  ON_TIME
  LATE
  REMOTE
}

enum RequestStatus {
  PENDING
  APPROVED
  REJECTED
}

model Tenant {
  id        String       @id @default(uuid())
  name      String
  createdAt DateTime     @default(now())
  branches  Branch[]
  users     User[]
  shifts    Shift[]
  logs      Attendance[]
}

model Branch {
  id           String       @id @default(uuid())
  tenantId     String
  tenant       Tenant       @relation(fields: [tenantId], references: [id])
  name         String
  address      String
  latitude     Float
  longitude    Float
  radiusMeters Int          @default(100)
  users        User[]
  logs         Attendance[]
}

model User {
  id             String         @id @default(uuid())
  tenantId       String
  tenant         Tenant         @relation(fields: [tenantId], references: [id])
  branchId       String?
  branch         Branch?        @relation(fields: [branchId], references: [id])
  shiftId        String?
  shift          Shift?         @relation(fields: [shiftId], references: [id])
  fullName       String
  email          String         @unique
  passwordHash   String
  role           Role           @default(EMPLOYEE)
  isRemoteWorker Boolean        @default(false)
  attendances    Attendance[]
  requests       LeaveRequest[]
  createdAt      DateTime       @default(now())
}

model Shift {
  id               String   @id @default(uuid())
  tenantId         String
  tenant           Tenant   @relation(fields: [tenantId], references: [id])
  name             String   // Contoh: "Shift Pagi", "Regular Office"
  startTime        String   // Format "09:00"
  endTime          String   // Format "17:00"
  gracePeriodMins  Int      @default(15)
  users            User[]
}

model Attendance {
  id                String           @id @default(uuid())
  idempotencyKey    String           @unique // Mencegah duplikasi saat offline sync
  tenantId          String
  tenant            Tenant           @relation(fields: [tenantId], references: [id])
  userId            String
  user              User             @relation(fields: [userId], references: [id])
  branchId          String
  branch            Branch           @relation(fields: [branchId], references: [id])
  date              DateTime         @db.Date
  clockInTime       DateTime
  clockInLat        Float
  clockInLng        Float
  clockInDistanceM  Float
  clockInPhotoUrl   String
  clockOutTime      DateTime?
  clockOutLat       Float?
  clockOutLng       Float?
  clockOutPhotoUrl  String?
  status            AttendanceStatus @default(ON_TIME)
  lateMinutes       Int              @default(0)
  isSyncedFromOffline Boolean        @default(false)
  createdAt         DateTime         @default(now())

  @@unique([userId, date])
}

model LeaveRequest {
  id          String        @id @default(uuid())
  tenantId    String
  userId      String
  user        User          @relation(fields: [userId], references: [id])
  type        String        // SICK, ANNUAL_LEAVE, CLOCK_CORRECTION
  startDate   DateTime      @db.Date
  endDate     DateTime      @db.Date
  reason      String
  status      RequestStatus @default(PENDING)
  reviewedBy  String?
  createdAt   DateTime      @default(now())
}