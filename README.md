# School Mobility Ecosystem

> **Every route monitored. Every student accounted for. Every journey recorded.**

A full-stack EdTech & Student Safety SaaS platform connecting **Parents/Guardians**, **School Vehicle Drivers**, **School Administrators**, **Transport Vendors**, and **Platform Super Administrators** around one centralized backend and PostgreSQL database.

## Architecture

- **`backend/`** — Centralized NestJS REST API (`/api/v1/*`), Socket.IO real-time telemetry & notification gateway, PostgreSQL 17 (PostGIS-ready) 18-entity schema, RBAC + tenant isolation, immutable event & audit ledger.
- **`web/`** — React + TypeScript + Tailwind + Leaflet Web Dashboards (School Administration Dashboard, Transport Vendor Dashboard, Platform Super Admin Console).
- **`core-network/`** — Shared Android Kotlin module (Retrofit API client, JWT auth interceptor, Socket.IO client, Haversine geofence engine, offline event queue).
- **`driver-app/`** — Native Android Driver Mobile App (Jetpack Compose Material 3 + OpenStreetMap `osmdroid`, 50–100m stop geofence popups, manual fallback, morning & afternoon workflows, emergency reporting, built-in demo route simulator).
- **`parent-app/`** — Native Android Parent Mobile App (Jetpack Compose Material 3 + OpenStreetMap `osmdroid`, privacy-gated live child tracking, real-time notifications, daily journey history).

## Quick Start (Local Demo)

Detailed setup instructions, demo credentials, API reference, and testing commands will be updated as each module is built.
