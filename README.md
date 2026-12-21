# School Mobility Ecosystem

> **Every route monitored. Every student accounted for. Every journey recorded.**

A full-stack EdTech & Student Safety SaaS platform connecting **Parents/Guardians**, **School Vehicle Drivers**, **School Administrators**, **Transport Vendors**, and **Platform Super Administrators** around a shared PostgreSQL database (hosted on **Supabase Cloud** for standalone Android APKs and connected to the NestJS web dashboard backend).

---

## Download Android APK (v1.5.0 · Unified Login Panel · All 5 Roles · Supabase Cloud)

- **[Latest Release (`v1.5.0`)](https://github.com/pnpstudio2008/school-mobility-ecosystem/releases/tag/v1.5.0)** — **one single APK** with a **unified login panel for every user role** (**Parent**, **Driver**, **Vendor**, **School Admin**, **Super Admin**) and 1-tap quick login for all 9 demo accounts, connected live to Supabase Cloud (`ap-south-1`, Mumbai).
  - `SchoolMobility-v1.5.0.apk`

---

## Project Structure

```
School Mobility Ecosystem/
├── backend/              # NestJS REST API (/api/v1/*), Socket.IO gateway, PostgreSQL 17 18-entity schema & seed
├── web/                  # React + TypeScript + Tailwind + OpenStreetMap Leaflet Dashboards
│                         # (School Administration Dashboard, Transport Vendor Dashboard, Super Admin Console)
├── app/                  # Single unified Android APK (4-Role Selector -> Parent, Driver, Vendor, School Admin, v1.3)
├── core-network/         # Shared Android Kotlin library (Retrofit, Supabase RPC adapter, JWT, Socket.IO, Offline Queue, GeofenceEngine)
├── driver-app/           # Reusable Android Driver UI/ViewModel/Foreground GPS library module
├── parent-app/           # Reusable Android Parent UI/ViewModel/Privacy-Gated Tracking library module
├── docker-compose.yml    # PostGIS 17-3.5 + Redis 7 production container stack
└── README.md
```

---

## Implemented Capabilities

1. **Centralized Backend (`backend/`)**
   - **18-Entity Relational & Spatial Schema** ([schema.sql](backend/src/database/schema.sql)): `schools`, `vendors`, `users`, `students`, `guardians`, `student_guardians`, `vehicles`, `drivers`, `routes`, `route_stops`, `student_assignments`, `trips`, `trip_students`, `student_events` (append-only immutable ledger with correction linking), `gps_logs`, `notifications`, `emergency_logs`, `audit_logs`.
   - **Authentication & Security**: Bcrypt password hashing, JWT Bearer auth, role-based access control (`PARENT`, `DRIVER`, `SCHOOL_ADMIN`, `VENDOR`, `SUPER_ADMIN`), tenant isolation, strict driver route/student scoping, and server-side session identity resolution.
   - **Privacy-Gated Parent Tracking**: Parents can only access live GPS coordinates while their child has an active onboard status (`PICKED_UP` in morning, `PICKED_FROM_SCHOOL` in afternoon). Access ends immediately on `DROPPED_AT_SCHOOL`, `DROPPED_AT_HOME`, `NOT_COMING`, or `SELF`.
   - **Independent Morning & Afternoon Workflows**: Separate route definitions, student allocations, trips, and confirmation statuses.
   - **Geofencing & GPS Telemetry**: Configurable 50–100m stop geofence arrival detection, route deviation alerts, stale GPS & low-accuracy warnings.
   - **Notifications & Emergencies**: Push/In-App + SMS fallback logging, WebSocket real-time updates, and emergency logging (`VEHICLE_BREAKDOWN`, `GPS_FAILURE`, `INTERNET_FAILURE`, `STUDENT_NOT_AT_STOP`, `INCORRECT_CONFIRMATION`, `UNRESOLVED_STUDENT`, `SOS`).

2. **Web Portal (`web/`)**
   - **School Administration Dashboard**: KPIs, live vehicle OpenStreetMap monitor, student-wise live monitoring + authorized immutable event correction, student & guardian management, all 9 operational reports with CSV export, and emergency alert handling.
   - **Transport Vendor Dashboard**: Fleet KPIs, vehicle management (`SCHOOL_BUS` / `PRIVATE_VAN`, `SCHOOL_OWNED` / `VENDOR_OWNED`), driver roster, independent morning/afternoon route & geofence builder, and student morning/afternoon route allocation.
   - **Platform Super Admin Console**: Multi-tenant school/vendor onboarding and immutable system audit log viewer.

3. **Android Applications (`:driver-app`, `:parent-app`, `:core-network`)**
   - **Driver App**: Minimal-tap Material 3 UI, assigned vehicle & morning/afternoon routes, `START ROUTE`, OSMDroid live route & geofence circles, automatic geofence popup + manual fallback, 3-option morning confirmation (`PICKED UP`, `NOT COMING TODAY`, `COMING WITH PARENT (SELF)`), school/home drop confirmation, offline event queue & auto-sync, unresolved-student exception workflow, foreground GPS service, and built-in demo route simulator (`Approach Stop` / `Auto-Drive`).
   - **Parent App**: Linked children overview, real-time Socket.IO + local Android notifications, privacy-gated live OSMDroid tracking per child, daily journey history, and notification center.

---

## Local Setup & Running

### 1. Start Centralized Backend + Local PostgreSQL 17
```powershell
cd backend
npm install
npm run start:with-pg
```
- Starts local PostgreSQL 17 (if port 5432 is not already running), applies `schema.sql`, seeds **Sunrise Public School** & **SafeWheels Fleet Services**, and listens on `http://localhost:3000/api/v1`.
- For Docker with PostGIS & Redis: `docker compose up -d`.

### 2. Start Web Dashboards (School, Vendor, Super Admin)
```powershell
cd web
npm install
npm run dev
```
- Opens on `http://localhost:5173`.

### 3. Build & Run Android Apps in Android Studio
1. Open the root folder in Android Studio.
2. Select run configuration **`app`** and click **Run** (choose **Parent / Guardian** or **Driver** inside the app).
3. To run against a local backend instead of Supabase Cloud on an emulator behind a strict host firewall:
   ```powershell
   adb reverse tcp:3000 tcp:3000
   ```
   (Local mode automatically checks `10.0.2.2:3000` and `127.0.0.1:3000`.)

---

## Demo Accounts (Password: `Password@123`)

| Role | Email | Details |
|---|---|---|
| **School Admin** | `school@sunrise.edu.in` | Dr. Kavita Joshi · Sunrise Public School |
| **Transport Vendor** | `vendor@safewheels.in` | Suresh Parmar · SafeWheels Fleet Services |
| **Super Admin** | `superadmin@schoolmobility.in` | Parth Desai · Platform Administrator |
| **Driver 1 (Bus)** | `driver1@safewheels.in` | Rameshbhai Patel · `GJ-01-BX-4410` |
| **Driver 2 (Van)** | `driver2@safewheels.in` | Mahesh Solanki · `GJ-01-SV-8821` |
| **Parent 1 (2 Children)** | `parent1@schoolmobility.in` | Ananya Desai (Aarav & Diya) |
| **Parent 2** | `parent2@schoolmobility.in` | Vikram Mistry (Kabir) |
| **Parent 3** | `parent3@schoolmobility.in` | Neha Shah (Meera) |
| **Parent 4** | `parent4@schoolmobility.in` | Rajesh Mehta (Rohan) |

---

## Automated Verification

```powershell
# Backend build + E2E integration tests (real PostgreSQL 17)
cd backend; npm run build; npm test

# Web TypeScript check + production build
cd web; npm run build

# Android unit tests + single unified Debug APK build
.\gradlew.bat :core-network:testDebugUnitTest :app:assembleDebug
```
