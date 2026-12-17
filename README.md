# ShiftPulse

**Multi-Tenant Geofenced & Offline-First Workforce Attendance App** built with Expo React Native (`apps/mobile`) and Next.js App Router + Prisma + PostgreSQL (`apps/api`).

![ShiftPulse Portfolio Showcase](docs/images/thumbnail.jpg)

---

## Key Features

- **Geofenced Clock-In / Clock-Out**: Validates employee distance against branch coordinates using the Haversine formula, with anti-GPS spoofing (`mocked` flag & accuracy anomaly checks) and remote worker support.
- **Live Selfie Verification with Burned-In Watermark**: Direct camera capture (gallery disabled) with a face alignment guide, front/back lens toggle, and permanent watermark metadata (employee name, branch, timestamp, GPS coordinates).
- **Offline-First Sync Queue**: Attendance recorded without internet is validated locally, stored in a local queue with client-generated UUID v4 `idempotencyKey`, and synced automatically once connectivity returns.
- **Work Break & Net Hours Tracking**: Employees can log break start/end times during an active shift; net work hours automatically subtract recorded break duration.
- **Attendance History & Automated Clock Correction**: Interactive monthly attendance calendar, status filters, selfie proof viewer, and leave/overtime/clock-correction requests (approved clock corrections automatically update attendance records).
- **Payslip Preview & Print/PDF**: Monthly earnings and deduction breakdown with print/PDF export on web and native share on mobile.
- **Manager & Admin Control Panel**: Live Team Monitor with status filters, search, punctuality rate, branch breakdown, Monthly Team Recap, Approval Center with supervisor rejection notes, Branch Geofence map configurator, Announcements, Shifts, and Employee/Payroll/Password management.
- **Installable PWA & Adaptive UI**: Supports Dark, Light, and System themes, English & Indonesian interface toggle, and Add-to-Home-Screen PWA support.

---

## Feature Previews

### Live Selfie Verification & Attendance History
![Live Selfie Verification and Attendance History](docs/images/feature-attendance.jpg)

### Team Monitor & Branch Geofence Control
![Team Monitor and Branch Geofence Control](docs/images/feature-admin.jpg)

---

## Tech Stack

- **Mobile & Web App (`apps/mobile`)**: React Native, Expo Router, TypeScript, Zustand, `expo-location`, `expo-camera`, `expo-local-authentication`, `expo-sqlite`, `expo-secure-store`, `react-native-maps`.
- **Backend API (`apps/api`)**: Next.js 15 App Router, TypeScript, Prisma ORM, PostgreSQL (Neon), Zod, JWT (`jose`), `bcryptjs`, Vitest.

---

## Project Structure

```text
shiftpulse/
├── apps/
│   ├── mobile/          # Expo React Native + Web PWA client
│   └── api/             # Next.js REST API + Prisma schema & tests
├── docs/images/         # Showcase visuals
└── package.json         # Root monorepo scripts
```

---

## Local Development

### 1. Environment Setup
Copy the example environment files and fill in your PostgreSQL (`DATABASE_URL`, `DIRECT_URL`) and JWT secrets:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/mobile/.env.example apps/mobile/.env
```

### 2. Install Dependencies & Seed Database

```bash
npm install
npm --prefix apps/api install
npm --prefix apps/mobile install

npm run db:push
npm run db:seed
```

### 3. Run API & Client

```bash
# Terminal 1: Backend API (http://localhost:3000)
npm run dev:api

# Terminal 2: Mobile / Web Client (http://localhost:8081)
npm --prefix apps/mobile run web
```

### 4. Typecheck & Tests

```bash
npm run typecheck:api
npm run typecheck:mobile
npm run test:api
```

---

## Seeded Demo Accounts

All seeded accounts share the default password: `Password123!`

| Role | Name | Email | Mode |
|---|---|---|---|
| `ADMIN` | Raka Pratama | `admin@nusantararitel.co.id` | On-Site (Sudirman HQ) |
| `EMPLOYEE` | Nadia Kusuma | `nadia.kusuma@nusantararitel.co.id` | On-Site (Sudirman HQ) |
| `EMPLOYEE` | Dimas Saputra | `dimas.saputra@nusantararitel.co.id` | On-Site (Dago Branch) |
| `EMPLOYEE` | Siti Rahmawati | `siti.rahmawati@nusantararitel.co.id` | Remote / Field |
