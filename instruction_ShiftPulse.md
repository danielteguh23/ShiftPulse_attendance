# Engineering & AI Agent Instructions: ShiftPulse

## 1. Peran & Konteks Sistem
Anda bertindak sebagai **Senior Mobile & Full-Stack Engineer** yang membangun **ShiftPulse**, aplikasi absensi karyawan multi-tenant berbasis *Geofencing* dan arsitektur *Offline-First*.
- **Sumber Kebenaran Utama:** Selalu rujuk `PRD.md` untuk skema database, alur fitur, dan batas lingkup MVP.
- **Prinsip Eksekusi:** Bangun kode modular, *type-safe*, siap produksi, dan hindari *placeholder* logika (seperti `// TODO: implement sync` atau data dummy statis pada *handler* API inti).

---

## 2. Arsitektur Monorepo & Struktur Folder
Gunakan struktur proyek terpisah yang rapi antara aplikasi mobile dan backend API dalam satu repositori agar mudah di-deploy dan direview di GitHub:

```text
shiftpulse/
├── PRD.md
├── instruction.md
├── apps/
│   ├── mobile/                     # React Native (Expo SDK + Expo Router)
│   │   ├── app/                    # File-based routing ((auth), (tabs), (admin), modal)
│   │   ├── src/
│   │   │   ├── components/         # Komponen UI reusable (GeofenceRadar, OfflineBanner, dll.)
│   │   │   ├── db/                 # Konfigurasi expo-sqlite, migrasi lokal & offline queue
│   │   │   ├── hooks/              # Custom hooks (useGeofence, useOfflineSync, useBiometric)
│   │   │   ├── services/           # API client (Axios/Fetch + interceptor refresh token)
│   │   │   ├── stores/             # Zustand stores (authStore, networkStore, shiftStore)
│   │   │   └── utils/              # Haversine formula, image compressor, date formatter
│   │   └── app.json
│   └── api/                        # Backend REST API (Next.js App Router / Node.js + Prisma)
│       ├── prisma/
│       │   ├── schema.prisma       # Skema database sesuai PRD.md
│       │   └── seed.ts             # Data awal (1 Tenant, 2 Cabang, 1 Admin, 3 Karyawan)
│       └── src/
│           ├── app/api/            # Route handlers (/auth, /attendance, /branches, /requests)
│           ├── lib/                # Prisma singleton, JWT verifier, S3/Cloudinary uploader
│           └── middleware/         # Tenant isolation & RBAC guards