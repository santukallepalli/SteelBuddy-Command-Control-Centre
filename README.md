# Buddy Command Control Centre

**SteelBuddy PlantConnect v1.1** (**Buddy Command Control Centre**, *Vizag Profiles Group — Visakhapatnam Pilot*) is a full-stack operations command platform for shift coordination, real-time exception & SLA management, CCTV recorder monitoring, stockyard fleet GPS tracking, BI dashboard freshness oversight, shared touchscreen walls, and immutable audit governance.

---

## 1. Architecture Overview

| Layer | Technology Stack | Purpose |
| :--- | :--- | :--- |
| **Frontend (`frontend/`)** | React 19, TypeScript 5.7, Vite 6.2, Tailwind CSS v4 (`@tailwindcss/vite`), Framer Motion 14, Leaflet 1.9 + OpenStreetMap, Axios, Lucide Icons | Multi-role command UI, animated shared wall & idle screen, interactive daylight fleet GPS map, SCIM/RBAC management, and SLA audit views |
| **Backend (`backend/`)** | ASP.NET Core `.NET 10` Web API, Entity Framework Core 10, `Npgsql.EntityFrameworkCore.PostgreSQL` 10, `JwtBearer`, ASP.NET Core Identity `PasswordHasher<User>`, Swashbuckle Swagger | REST API (`/api/v1/*` & `/api/system/status`), JWT authentication + hashed rotating refresh tokens, server-side site/duty scoping, SLA calculation, and PostgreSQL persistence |
| **Database (`database/`)** | PostgreSQL 18 (13 domain tables + EF migrations, `uuid` keys, `timestamptz`, `jsonb`) | Source of truth for users, effective-dated RBAC roles, sites, assets, shifts/duties, fleet trips, incident timelines, wall layouts, and audit logs |

### Visual Brand Identity
- **Canvas & Surfaces:** Crisp Porcelain White (`#F8FAFC`) canvas, elevated White (`#FFFFFF`) cards with ice-blue borders (`#D8E4F0`), and Deep Navy Ink (`#0D243C`) typography.
- **Brand Accents:** Corporate Steel Blue (`#005B9F`) and Metallic Champagne Gold gradients (`#B88635` / `#C59648` / `#DFB86E`), anchored by the **SteelBuddy** corporate blue mark (`SteelBuddyLogo`), **Vizag Profiles Group** circular seal (`VizagProfilesEmblem`), metallic-gold italic **Buddy** wordmark, and translucent silk-wave canvas backdrop (`BuddySilkWaveBackdrop`).
- **Focused Video Viewports & Daylight Map:** Deep Navy (`#0D243C`) is reserved for CCTV stream viewport containers while outer card headers/footers match the light UI; the Leaflet Fleet Map uses un-inverted daylight OpenStreetMap tiles.

---

## 2. Project Structure

```text
c:\Users\naray\CCC\
├── backend/
│   ├── BuddyCommand.Api.csproj
│   ├── Program.cs
│   ├── appsettings.json
│   ├── appsettings.Development.example.json
│   ├── Properties/
│   │   └── launchSettings.json             # Default profile `http` on http://localhost:5000
│   ├── Options/                            # JwtOptions, OperationsOptions (stale threshold = 15m)
│   ├── Data/
│   │   └── AppDbContext.cs                 # EF Core 13-table PostgreSQL mapping
│   ├── Migrations/                         # InitialCreate, AddRefreshTokens, AddIncidentEvents
│   ├── Models/                             # Domain entities & enums (RoleName, AssetType, etc.)
│   ├── DTOs/                               # Auth, Admin, Sites/Assets, Shifts, Incidents, Operations, Wall, Health, Audit
│   ├── Services/                           # AuthService, ShiftsService, IncidentsService, OperationsService, WallService, etc.
│   ├── Controllers/                        # 14 API controllers under /api/system/* and /api/v1/*
│   ├── Exceptions/                         # Domain HTTP exception types
│   └── Middleware/                         # GlobalExceptionMiddleware (standardized JSON errors)
│
├── database/
│   ├── README.md                           # Database setup notes & demo credentials
│   └── seed.sql                            # Standalone idempotent Vizag pilot SQL seed
│
├── frontend/
│   ├── index.html                          # Light HTML shell + Plus Jakarta Sans / Inter / JetBrains Mono fonts
│   ├── package.json
│   ├── vite.config.ts                      # Dev server strict port 5173 + vendor chunks
│   ├── .env.example                        # Default VITE_API_BASE_URL=http://localhost:5000
│   ├── public/
│   │   └── media/buddy-idle.mp4            # Full-screen Buddy Command Control Centre brand idle video
│   └── src/
│       ├── index.css                       # Light corporate CSS variables, gold gradients & Leaflet overrides
│       ├── App.tsx                         # React Router routes + RBAC ProtectedRoute guards
│       ├── api/                            # Axios client, single-flight token refresh interceptor, typed API modules
│       ├── context/                        # AuthContext, SystemStatusContext
│       ├── layouts/MainLayout.tsx          # Collapsible corporate sidebar, top IST command bar & health pills
│       ├── components/
│       │   ├── auth/                       # ProtectedRoute, ChangePasswordModal
│       │   ├── brand/                      # BrandLogos (SteelBuddy, VizagProfiles, Wordmark), BuddySilkWaveBackdrop
│       │   ├── fleet/LiveFleetMap.tsx      # Interactive Leaflet daylight OpenStreetMap fleet map
│       │   ├── incidents/                  # IncidentDetailModal (SLA, actions, immutable timeline)
│       │   ├── motion/                     # PageTransition, StaggerContainer, AnimatedCounter, PulseIndicator
│       │   ├── shifts/                     # MyShiftContent
│       │   ├── ui/                         # GlassCard, MetricCard, StatusBadge, CommandButton, ModalDialog, etc.
│       │   └── wall/BuddyIdleScreen.tsx    # Full-screen HTML5 video (/media/buddy-idle.mp4) idle screen + IST pill
│       ├── pages/                          # Login, SystemStatus, SupervisorOverview, MyShift, ShiftsRoster,
│       │                                   # Incidents, Cctv, Fleet, Dashboards, TouchscreenWall, IntegrationsHealth,
│       │                                   # ReportsAudit, UsersRoles, SitesAssets
│       ├── types/                          # Shared TypeScript interfaces matching API DTOs
│       └── utils/dateTime.ts               # IST (Asia/Kolkata) formatting helpers
│
└── README.md
```

---

## 3. Database Setup (PostgreSQL 18)

> **Architecture Rule:** `Program.cs` does **not** run `seed.sql` automatically at startup. Starting the backend on a fresh migrated database shows `0` rows in `GET /api/system/status` until you seed it manually.

### Prerequisites
- **PostgreSQL 18** listening on `localhost:5432`
- **`.NET 10` SDK** (`dotnet`) and EF CLI (`dotnet tool install --global dotnet-ef`)
- **`psql` CLI** (e.g., `C:\Program Files\PostgreSQL\18\bin\psql.exe` on Windows)
- **Node.js & npm** (for the Vite React frontend)

### 1. Configure Backend Settings
Copy the example configuration and set your PostgreSQL password and a 32+ character JWT secret:

```powershell
Copy-Item backend\appsettings.Development.example.json backend\appsettings.Development.json
```

Key sections in `backend\appsettings.Development.json` (excluded from Git):
- `ConnectionStrings:DefaultConnection`: PostgreSQL connection string (`Host=localhost;Port=5432;Database=buddy_command;Username=postgres;Password=...`).
- `Jwt:SecretKey`: Signing secret with at least **32 characters** (`Jwt:Issuer = BuddyCommand.Api`, `Jwt:Audience = BuddyCommand.Client`, `AccessTokenMinutes = 15`, `RefreshTokenDays = 7`).
- `Cors:AllowedOrigins`: Array of allowed frontend origins (e.g., `["http://localhost:5173"]`).
- `Operations:StaleSourceThresholdMinutes`: Default `15` minutes before offline/delayed telemetry is flagged stale.

### 2. Create Database & Apply EF Core Migrations

```powershell
# Optional if database does not yet exist:
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h localhost -p 5432 -U postgres -d postgres -c "CREATE DATABASE buddy_command;"

cd backend
dotnet ef database update
```

This creates all **13 application tables** (with UUID primary keys, `timestamptz` timestamps, and `jsonb` metadata columns) plus `__EFMigrationsHistory`:
- **Identity & Access:** `sites`, `users`, `roles`, `user_roles`, `refresh_tokens`
- **Operations & Monitoring:** `assets`, `shifts`, `shift_duties`, `vehicles_trips`
- **Exceptions, Wall & Audit:** `incidents`, `incident_events`, `wall_layouts`, `audit_logs`

### 3. Apply Standalone Pilot Seed (`database/seed.sql`)

```powershell
cd c:\Users\naray\CCC
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h localhost -p 5432 -U postgres -d buddy_command -f database/seed.sql
```

`seed.sql` uses deterministic UUIDs and `ON CONFLICT DO NOTHING`, making it safe to re-run without creating duplicates. It populates 2 Visakhapatnam sites (`Vizag Corporate Office`, `Vizag Stockyard`), all 8 roles, 6 pilot accounts, 21 assets (1 Dahua DVR recorder + 16 CCTV channels `DAHUA-CH-01`–`DAHUA-CH-16` + 3 fleet vehicles + 1 BI report `RPT-VIZAG-DISPATCH-01`), 3 active vehicle trips (`AP39TK4412`, `AP39TK7821`, `AP39TK9054`), 1 active shift with 3 duties, 2 seeded incidents with initial timelines, 1 published Mixed wall layout, and 1 seed audit record.

---

## 4. Running Locally & Over Same-Wi-Fi / LAN

### Option A: Localhost Development (Single Machine)

1. **Start the `.NET 10` Backend API** (port `5000`, Swagger UI at `http://localhost:5000/swagger`):
   ```powershell
   cd c:\Users\naray\CCC\backend
   dotnet run --launch-profile http
   ```

2. **Start the Vite Frontend** (strict port `5173`):
   ```powershell
   cd c:\Users\naray\CCC\frontend
   Copy-Item .env.example .env   # Already defaults to VITE_API_BASE_URL=http://localhost:5000
   npm install
   npm run dev
   ```
   Open **http://localhost:5173** in your browser.

---

### Option B: Same-Wi-Fi / LAN Demo (Phones, Tablets & Control Room Wall Displays)

> **Important:** By default, `frontend/vite.config.ts` does not configure a `server.proxy` block; Axios in `frontend/src/api/client.ts` calls `VITE_API_BASE_URL` directly in the browser, and `Program.cs` enforces explicit origins from `Cors:AllowedOrigins`. Both must reference your machine's LAN IPv4 address (for example `192.168.1.50`) unless you add a Vite proxy.

1. Find your PC's Wi-Fi/LAN IPv4 address (`ipconfig`), e.g. `192.168.1.50`.
2. **Allow both origins in `backend/appsettings.Development.json`:**
   ```json
   "Cors": {
     "AllowedOrigins": [
       "http://localhost:5173",
       "http://192.168.1.50:5173"
     ]
   }
   ```
3. **Update `frontend/.env`** so LAN devices call your host API instead of their own `localhost`:
   ```env
   VITE_API_BASE_URL=http://192.168.1.50:5000
   ```
4. **Open TCP ports `5000` and `5173` in Windows Firewall** (run PowerShell as Administrator):
   ```powershell
   New-NetFirewallRule -DisplayName "Buddy Command API (5000)" -Direction Inbound -Protocol TCP -LocalPort 5000 -Action Allow -Profile Private
   New-NetFirewallRule -DisplayName "Buddy Command UI (5173)" -Direction Inbound -Protocol TCP -LocalPort 5173 -Action Allow -Profile Private
   ```
5. **Launch Backend & Frontend bound to `0.0.0.0`:**
   ```powershell
   # Terminal 1 — Backend bound to all interfaces on port 5000
   cd c:\Users\naray\CCC\backend
   dotnet run --launch-profile http --urls "http://0.0.0.0:5000"

   # Terminal 2 — Frontend bound to all interfaces on port 5173
   cd c:\Users\naray\CCC\frontend
   npx vite --host 0.0.0.0 --port 5173
   ```
   Browse from any device on the same Wi-Fi at **`http://192.168.1.50:5173`**.

*(Optional Alternative: If you prefer single-port LAN serving without CORS changes, add a `server.proxy: { '/api': 'http://127.0.0.1:5000' }` rule inside `frontend/vite.config.ts` and set `VITE_API_BASE_URL=` empty.)*

---

## 5. Roles, Permissions & Seeded Accounts

All 8 RBAC roles exist in the `roles` table and are enforced both in ASP.NET Core `[Authorize(Roles = ...)]` attributes and React `<ProtectedRoute>` guards.

**Local Dev Pilot Password (for all seeded accounts below):** `BuddyPilot@2026!` *(stored using PBKDF2 ASP.NET Core Identity `PasswordHasher<User>`, never plaintext)*.

| Role Name | Seeded User Email | Post-Login Landing | Accessible UI Routes & Key Responsibilities |
| :--- | :--- | :--- | :--- |
| **`PlatformAdmin`** | `admin.vizag@steelbuddy.local` | `/` | Full platform access (`/`, `/supervisor`, `/my-shift`, `/shifts`, `/incidents`, `/cctv`, `/fleet`, `/dashboards`, `/wall`, `/health`, `/audit`, `/admin/users`, `/admin/sites-assets`). Separation of duties enforced on effective access preview (no automatic CCTV footage export flag). |
| **`ShiftSupervisor`** | `supervisor.vizag@steelbuddy.local` | `/supervisor` | Supervisor Control Panel (`/supervisor`), Shifts & Roster (`/shifts` incl. transfer cover & copy roster), Alerts & Incidents (`/incidents` incl. **Critical** closure approval), operational consoles (`/cctv`, `/fleet`, `/dashboards`), Wall + Layout Manager (`/wall`), Integrations Health (`/health`), Reports & Audit (`/audit`). |
| **`CctvEngineer`** | `meera.nair@steelbuddy.local` | `/my-shift` | Scoped `My Shift` (`/my-shift`), Alerts & Incidents (`/incidents` — cannot close `Critical` cases without Supervisor), CCTV Management (`/cctv` — stream session requests & health checks). |
| **`FleetEngineer`** | `kavya.reddy@steelbuddy.local` | `/my-shift` | Scoped `My Shift` (`/my-shift`), Alerts & Incidents (`/incidents`), Fleet GPS Monitoring (`/fleet` — register/edit trips & submit GPS fixes). |
| **`DashboardEngineer`** | `arjun.verma@steelbuddy.local` | `/my-shift` | Scoped `My Shift` (`/my-shift`), Alerts & Incidents (`/incidents`), Application Dashboards (`/dashboards` — verify refreshes & flag stale sources). |
| **`IntegrationSupport`** | *(No account pre-seeded; assign via Admin)* | `/my-shift` | Scoped `My Shift` (`/my-shift`), Alerts & Incidents (`/incidents`), CCTV/Fleet/Dashboards operational inspection + GPS fixes & health checks, Integrations & Source Health (`/health` — test/retry sync). |
| **`Auditor`** | *(No account pre-seeded; assign via Admin)* | `/audit` | Read-only governance view across Incidents (`/incidents`), CCTV (`/cctv`), Fleet (`/fleet`), Dashboards (`/dashboards`), and Reports & Audit Trail (`/audit`). Zero mutating permissions. |
| **`WallDisplay`** | `wall.vizag@steelbuddy.local` | `/wall` | Strictly locked to System Diagnostics (`/`, `/status`) and Shared Touchscreen Wall (`/wall`). Sanitized read-only wall telemetry; cannot edit layouts, acknowledge incidents, or view internal operator case notes. |

> **System Status Page (`/`, `/status`):** Publicly probes `GET /api/system/status` without authentication to display real-time API/PostgreSQL health and live row counts (or `503 Database Unreachable` diagnostics).

---

## 6. Core Workflows & API Surface

### Authentication & Governance (`/api/v1/auth/*`, `/api/v1/admin/*`, `/api/v1/sites`, `/api/v1/assets`)
- **JWT + Rotating Refresh Tokens:** `POST /api/v1/auth/login`, `/refresh`, `/logout`, `/change-password`, and `GET /me`. Refresh tokens are stored as SHA hashes (`token_hash`) grouped by `family_id`; reuse of a revoked refresh token invalidates the entire token family immediately (`auth.refresh_reuse_detected`).
- **Admin RBAC:** Effective-dated grants (`effective_from`, `effective_to`, `site_id`, `asset_scope`), live `effective-access` preview, manual session revocation, and soft deactivation of users/sites.

### Shifts, Roster & `My Shift` (`/api/v1/me/shift`, `/api/v1/shifts/*`, `/api/v1/duties/*`)
- **Strict Server-Side Scoping:** `GET /api/v1/me/shift` returns only the signed-in engineer's active shift duties, matching site assets, fleet trips, and open assigned exceptions.
- **Cover Transfer & Conflict Detection:** `POST /api/v1/duties/{dutyId}/transfer` transfers ownership to a backup/cover engineer, immediately revokes outgoing `My Shift` scope, and reassigns open incidents. Overlapping primary duties are flagged automatically.
- **Handover Acceptance & Copy Roster:** Engineers accept duty handovers via `POST /api/v1/duties/{dutyId}/handover/accept`; Supervisors can clone shifts cleanly (`POST /api/v1/shifts/{id}/copy`) and preview any engineer's `My Shift` view (`GET /api/v1/shifts/{id}/preview/{userId}`).

### Alerts, Incidents & Supervisor Overview (`/api/v1/incidents/*`, `/api/v1/supervisor/overview`)
- **Default Ack SLA Windows:** Computed server-side unless overridden: **Critical** (`15 min`), **High** (`30 min`), **Medium** (`60 min`), **Low** (`240 min`).
- **Append-Only Case Timeline:** Every event (`Created`, `Acknowledged`, `NoteAdded`, `Reassigned`, `Escalated`, `Resolved`, `ClosureReviewed`, `Closed`) is appended to `incident_events` with optional evidence references and `nextAction` tracking.
- **Critical Closure Safeguard:** Resolved `Critical` incidents can only be closed after explicit `ShiftSupervisor` or `PlatformAdmin` review (`CloseIncidentAsync`).

### CCTV Management & Fleet GPS (`/api/v1/cctv/*`, `/api/v1/fleet/*`, `/api/v1/dashboards/*`)
- **CCTV Mosaic & Audited Stream Tokens:** Configurable `1 / 4 / 9 / 16` channel grid with recorder health strip, staleness detection (`> 15m` default), `POST /api/v1/cctv/channels/{id}/stream-session` (logs `cctv.stream_session_requested` and issues a 15-minute `AwaitingMediaGateway` token), and `POST /health-check`.
- **Daylight Fleet Map & Late-GPS Protection:** Interactive Leaflet OpenStreetMap visualization (`LiveFleetMap.tsx`) synchronized with trip cards (`Loaded`, `Empty`, `Unknown`, `Stale Tracker`). `POST /api/v1/fleet/trips/{id}/gps-fix` rejects out-of-order timestamps (`observedAt < lastGpsAt`), returning `ignoredAsLateFix: true` and recording `fleet.gps_fix_ignored_late` in `audit_logs` so live truck markers never jump backwards.
- **Application Dashboards Catalogue:** Tracks BI report freshness (`dataAgeMinutes`) and provides one-click incident creation from stale sources.

### Shared Touchscreen Wall, Idle Screen, Health & Audit (`/api/v1/wall/*`, `/api/v1/health/*`, `/api/v1/reports/operations`, `/api/v1/audit-logs`)
- **Touchscreen Wall (`/wall`):** Displays `Mixed`, `CCTV`, `Fleet`, or `Dispatch` presets with **10-second background polling**, tap-to-enlarge sanitized zoom modals, kiosk fullscreen mode, versioned layouts, atomic **publish**, and **rollback to previous version**.
- **Brand Video Idle Screen & Critical Interrupt:** Enters `BuddyIdleScreen` after inactivity (`publishedLayout.idleTimeoutSeconds`, default `60s` in `seed.sql`, configurable `5–3600s`), playing `/media/buddy-idle.mp4` full-screen on a matching `#FFFFFF` canvas with a compact translucent bottom IST clock & resume prompt pill (plus a graceful fallback if the video fails to load); immediately suppressed and woken whenever an unacknowledged `Critical` incident exists.
- **Integrations Health & Reports/Audit:** `GET /api/v1/health/sources` + `POST /api/v1/health/sources/{id}/retry` test/verify connector heartbeats; `GET /api/v1/reports/operations` computes coverage %, handover acceptance %, mean ACK/resolution SLA mins, and uptime %; `GET /api/v1/audit-logs` provides filterable pagination with JSON diff inspection.

---

## 7. Future Hardware & External API Integration Guide

The codebase intentionally avoids fake video streams or simulated truck movement. When onboarding real site hardware in production, wire physical cameras and GPS feeds cleanly into the existing boundaries:

### A. Connecting Live CCTV Streams (Brand-Independent: Dahua, Hikvision, CP Plus, ONVIF/RTSP)

Most browser engines cannot play raw `rtsp://` streams directly, so use a lightweight local media relay such as **MediaMTX** (`mediamtx`) or **go2rtc** on the control-room LAN to bridge camera RTSP sub-streams into **WebRTC (WHEP)** or **Low-Latency HLS**.

1. **Map Camera Sub-Streams in MediaMTX / go2rtc by `sourceIdentifier`:**
   Use each asset's `source_identifier` (e.g., `DAHUA-CH-01`, `HIK-GATE-01`) as the stream path name in your relay config, pulling the **H.264 sub-stream** (`subtype=1` on Dahua/CP Plus, `/Streaming/Channels/102` on Hikvision) to keep 16-tile mosaics responsive:
   ```yaml
   # Example mediamtx.yml excerpt
   paths:
     DAHUA-CH-01:
       source: rtsp://<CAMERA_USER>:<CAMERA_PASS>@<DVR_OR_CAMERA_IP>:554/cam/realmonitor?channel=1&subtype=1
     HIKVISION-CH-01:
       source: rtsp://<CAMERA_USER>:<CAMERA_PASS>@<NVR_IP>:554/Streaming/Channels/102
   ```
   *(Store camera credentials in relay environment/config outside Git—never expose raw RTSP URLs with credentials to the React client.)*

2. **Return Relay Playback URLs from `OperationsService.RequestCctvStreamSessionAsync`:**
   - Configure a `MediaGateway:BaseUrl` option in `backend/Options/` (e.g., `http://<LAN_IP>:8889` for MediaMTX WebRTC/WHEP or `:8888` for HLS).
   - Extend `CctvStreamSessionDto` (and optionally a sanitized playback URL on `WallCctvTileDto` if `WallDisplay` is authorized for internal WebRTC playback) to return the proxied WebRTC/HLS endpoint alongside `GatewayStatus = "Ready"`.

3. **Bind the `<video>` Player in Frontend Viewports:**
   - Inside `frontend/src/pages/operations/CctvPage.tsx` (mosaic tiles & Focus Modal) and `frontend/src/pages/wall/TouchscreenWallPage.tsx` (Zoom Modal), keep the `bg-[#0D243C]` inner viewport frame and render an HTML5 `<video autoPlay muted playsInline />` connected via WebRTC (`RTCPeerConnection` against WHEP) or `hls.js` when `streamSession` indicates an active gateway stream.

---

### B. Connecting Live Fleet GPS Providers (Webhook or Polling Adapter)

Vehicle tracking telemetry already routes through `IOperationsService.RecordGpsFixAsync` in `backend/Services/OperationsService.cs`, which validates coordinates, enforces `TRIP-04` late-fix timestamp protection (`observedAt < lastGpsAt`), updates linked `assets` heartbeats, and records audit logs.

1. **Webhook Push Pattern (Vendor -> Buddy API):**
   - Add a dedicated ingest controller (e.g., `backend/Controllers/GpsWebhookController.cs` under `/api/v1/integrations/gps/webhook`) secured via a shared HMAC signature or bearer header validated against an environment variable (e.g. `Integrations__GpsWebhookSecret` — never hardcoded).
   - Map the vendor's device identifier (`imei` / `deviceId`) -> `VehiclesTrips.TrackerId` (`t.TrackerId`) to resolve active `tripId`.
   - Call `RecordGpsFixAsync(trip.Id, new RecordGpsFixRequest(lat, lng, observedAt, loadStatus, dwellMinutes), systemIntegrationUserId)` so late fixes and audit entries are handled uniformly.

2. **Polling Adapter Pattern (Buddy `BackgroundService` -> Vendor REST API):**
   - When the GPS provider does not push webhooks, register an ASP.NET Core `BackgroundService` inside `backend/Services/` using `IHttpClientFactory` and `IServiceScopeFactory`.
   - Read `GpsProvider:BaseUrl`, `GpsProvider:ApiKey`, and `GpsProvider:PollIntervalSeconds` from environment variables / User Secrets.
   - On each tick, fetch latest vehicle telemetry from the vendor API, match `TrackerId` against active rows in `vehicles_trips`, and invoke `RecordGpsFixAsync(...)` (plus update `Asset.LastHeartbeat` / status if vendor devices report offline).

---

## 8. Build & Verification Commands

### Backend (`.NET 10`)

```powershell
cd c:\Users\naray\CCC\backend
dotnet build
```

Verify EF Core migrations are synced:
```powershell
cd c:\Users\naray\CCC\backend
dotnet ef migrations list
```

### Frontend (`TypeScript` + `Vite`)

```powershell
cd c:\Users\naray\CCC\frontend
npm run build   # Runs `tsc -b && vite build` -> emits production bundle to frontend/dist/
```
