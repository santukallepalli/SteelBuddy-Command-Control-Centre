# Buddy Command Control Centre

**Buddy Command Control Centre (CCC)** (*SteelBuddy / Vizag Profiles Group edition*) is a full-stack operations command and live CCTV control platform for shift coordination, real-time exception & SLA governance, dynamic RTSP-to-WebRTC CCTV monitoring, stockyard fleet GPS tracking, BI dashboard freshness oversight, shared touchscreen walls, and immutable audit logging.

> **Operational User Manual:** For day-to-day control-room, supervisor, engineer, auditor, wall display, and administrator guides, see [`docs/USER_MANUAL.md`](docs/USER_MANUAL.md).

---

## 1. Key Capabilities

- **Shift & Duty Governance (`/my-shift`, `/shifts`, `/supervisor`):** Strict server-side scoping for engineers, primary/backup duty handover acceptance, one-click cover transfers with automatic incident reassignment, roster copying, and supervisor coverage overview.
- **Incident & SLA Management (`/incidents`):** Severity-based SLA acknowledgement windows (**Critical** `15m`, **High** `30m`, **Medium** `60m`, **Low** `240m`), append-only `incident_events` timelines, and mandatory supervisor/admin closure review for `Critical` incidents.
- **Live CCTV & Dynamic MediaMTX Sync (`/cctv`, `/admin/sites-assets`):** Responsive `1 / 4 / 9 / 16` live WebRTC (WHEP) grids, full-wall single-camera zoom overlay, recorder/channel health checks, and real-time MediaMTX Control API (v3) path synchronization from PostgreSQL camera assets (`RtspUrl` + startup sync).
- **Stockyard Fleet GPS & BI Freshness (`/fleet`, `/dashboards`):** Interactive daylight Leaflet + OpenStreetMap vehicle map with status-coded SVG truck markers, out-of-order late-GPS protection (`ignoredAsLateFix`), and BI dataset staleness alerting (`Operations:StaleSourceThresholdMinutes`).
- **Touchscreen Command Wall (`/wall`):** `Mixed`, `CCTV`, `Fleet`, and `Dispatch` presets with `10s` polling, `1 / 4 / 9 / 16` CCTV grid, `Full Wall` toggles for both CCTV and Fleet panes, layout versioning/publish/rollback, and an inactivity brand idle screen (`/media/buddy-idle.mp4`) that wakes automatically on unacknowledged `Critical` incidents.
- **RBAC, Health & Immutable Audit (`/admin/users`, `/health`, `/audit`, `/`, `/status`):** 8 RBAC roles, effective-dated site/asset grants, JWT + hashed rotating refresh tokens with reuse detection, source health retries, operational KPIs (`AnimatedNumber`), and filterable JSON audit trails.

### Brand Assets
- Porcelain White (`#F8FAFC`) canvas, `#FFFFFF` cards (`#D8E4F0` borders), Deep Navy Ink (`#0D243C`), Corporate Steel Blue (`#005B9F`), and Champagne Gold accents (`#B88635` / `#C59648` / `#DFB86E`).
- Official static brand marks live in [`frontend/public/brand/steel-buddy-logo.png`](frontend/public/brand/steel-buddy-logo.png) and [`frontend/public/brand/vizag-profiles-logo.png`](frontend/public/brand/vizag-profiles-logo.png), paired with [`BuddySilkWaveBackdrop.tsx`](frontend/src/components/brand/BuddySilkWaveBackdrop.tsx) and the idle screen video [`frontend/public/media/buddy-idle.mp4`](frontend/public/media/buddy-idle.mp4).

---

## 2. System Architecture & Tech Stack

| Layer / Service | Stack & Base Image | Role | Ports (Docker) |
| :--- | :--- | :--- | :--- |
| **`frontend`** | React `19.0`, TypeScript `~5.7.2`, Vite `^6.2.0`, Tailwind CSS v4 (`@tailwindcss/vite`), Framer Motion `^14.14.0`, Leaflet `^1.9.4`, Axios `^1.7.9`, Lucide React `^1.81.0` (`node:22-alpine` → `nginx:1.27-alpine`) | Serves production SPA bundle and reverse-proxies `/api/` and `/webrtc/` traffic | **`80:80`** (public) |
| **`backend`** | ASP.NET Core `.NET 10` Web API (`net10.0`), EF Core `10`, `Npgsql.EntityFrameworkCore.PostgreSQL` `10.0.1`, `JwtBearer` `10.0.14`, Identity `PasswordHasher<User>`, Swashbuckle `10.3.1` (`sdk:10.0` → `aspnet:10.0`) | REST API (`/api/v1/*`, `/api/system/status`, `/health`), RBAC/SLA logic, EF Core persistence, MediaMTX v3 sync client & startup host service | `8080` (internal `ccc_internal` only) |
| **`postgres`** | PostgreSQL (`postgres:16-alpine` in Docker; compatible with PostgreSQL 16–18 locally) | Persistent storage across 13 domain tables (`pgdata` named volume) | `5432` (internal `ccc_internal` only) |
| **`mediamtx`** | MediaMTX (`bluenviron/mediamtx:1.21.4`) | Bridges camera `rtsp://` / `rtsps://` streams to WebRTC (WHEP); managed over Control API v3 by `backend` | **`8889:8889`** (WebRTC HTTP, optional direct), **`8189:8189/udp`** (ICE media), `9997` (Control API internal only) |

### Reverse Proxy Traffic Flow (`deploy/nginx.conf`)
- `GET /nginx-health` → lightweight Nginx container health probe (`200 ok`).
- `/api/*` → proxied to `http://backend:8080` (`Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`).
- `/webrtc/*` → proxied to `http://mediamtx:8889/` (strips `/webrtc/` prefix and rewrites MediaMTX `Location` headers back to `/webrtc/...` for WHEP session teardown).
- `/*` → serves `/usr/share/nginx/html` with `try_files $uri $uri/ /index.html;` (`index.html` with `Cache-Control: no-cache`, `/assets/` cached `7d immutable`).

---

## 3. Repository Structure

```text
CCC/
├── .env.example                            # Docker Compose production environment template
├── .gitignore                              # Excludes .env, frontend/.env, appsettings.Development.json, build artifacts
├── docker-compose.yml                      # Production orchestration (postgres, mediamtx, backend, frontend)
├── README.md
│
├── backend/
│   ├── BuddyCommand.Api.csproj             # .NET 10 project & package references
│   ├── Dockerfile                          # Multi-stage sdk:10.0 build -> non-root aspnet:10.0 runtime (:8080)
│   ├── .dockerignore
│   ├── Program.cs                          # DI, JWT/CORS setup, optional AutoMigrateOnStartup, /health
│   ├── appsettings.json                    # Base defaults (Database:AutoMigrateOnStartup = false)
│   ├── appsettings.Development.example.json
│   ├── Properties/
│   │   └── launchSettings.json             # Local HTTP profile on http://localhost:5000
│   ├── Options/
│   │   ├── JwtOptions.cs
│   │   ├── MediaGatewayOptions.cs          # Builds WHEP playback URLs ({BaseUrl}/{SourceIdentifier}/whep)
│   │   ├── MediaMtxOptions.cs              # Control API config, fallback RTSP template & URL credential masking
│   │   └── OperationsOptions.cs            # Stale source threshold (default 15 minutes)
│   ├── Data/
│   │   └── AppDbContext.cs                 # 13-table EF Core PostgreSQL mapping
│   ├── Migrations/                         # InitialCreate, AddRefreshTokens, AddIncidentEvents, AddAssetRtspUrl
│   ├── Models/                             # Domain entities (Asset w/ RtspUrl, User, Shift, Incident, WallLayout, etc.)
│   ├── DTOs/                               # Auth, Admin, Sites/Assets, Shifts, Incidents, Operations, Wall, Health, Audit
│   ├── Services/                           # Business services, MediaMtxControlClient, MediaMtxStartupSyncService
│   ├── Controllers/                        # 14 API controllers under /api/v1/* and /api/system/*
│   ├── Exceptions/
│   └── Middleware/                         # GlobalExceptionMiddleware
│
├── database/
│   ├── README.md                           # Local PostgreSQL setup & standalone seed notes
│   └── seed.sql                            # Idempotent Vizag pilot dataset (ON CONFLICT DO NOTHING)
│
├── deploy/
│   ├── mediamtx.yml                        # MediaMTX v1.21.4 config (API :9997 internal, WebRTC :8889 / :8189 UDP)
│   └── nginx.conf                          # SPA routing + /api/ and /webrtc/ reverse proxy
│
└── frontend/
    ├── Dockerfile                          # Multi-stage node:22-alpine build -> nginx:1.27-alpine (:80)
    ├── .dockerignore                       # Excludes node_modules, dist, .env*
    ├── .env.example                        # Local dev default: VITE_API_BASE_URL=http://localhost:5000
    ├── index.html
    ├── package.json
    ├── vite.config.ts                      # Dev server on strict port 5173 + rollup manual chunks
    ├── public/
    │   ├── brand/                          # steel-buddy-logo.png, vizag-profiles-logo.png
    │   └── media/buddy-idle.mp4            # Wall idle screen video
    └── src/
        ├── App.tsx                         # React Router routes & RBAC ProtectedRoute guards
        ├── index.css                       # Porcelain/Navy/Gold palette & Leaflet overrides
        ├── api/                            # Axios client + single-flight refresh + typed API modules
        ├── context/                        # AuthContext, SystemStatusContext
        ├── layouts/MainLayout.tsx          # Collapsible sidebar, IST command bar & live heartbeat indicators
        ├── components/
        │   ├── auth/                       # ProtectedRoute, ChangePasswordModal
        │   ├── brand/                      # BrandLogos, BuddySilkWaveBackdrop
        │   ├── cctv/                       # LiveCameraStream (WHEP WebRTC), CameraFullWallOverlay
        │   ├── common/                     # AnimatedNumber
        │   ├── fleet/LiveFleetMap.tsx      # Leaflet map w/ status-coded SVG truck markers
        │   ├── incidents/                  # IncidentDetailModal
        │   ├── motion/                     # PageTransition, StaggerContainer, AnimatedCounter, PulseIndicator
        │   ├── shifts/                     # MyShiftContent
        │   ├── ui/                         # GlassCard, MetricCard, StatusBadge, CommandButton, ModalDialog, etc.
        │   └── wall/BuddyIdleScreen.tsx
        ├── pages/                          # Login, SystemStatus, SupervisorOverview, MyShift, ShiftsRoster,
        │                                   # Incidents, Cctv, Fleet, Dashboards, TouchscreenWall, IntegrationsHealth,
        │                                   # ReportsAudit, UsersRoles, SitesAssets
        ├── types/
        └── utils/dateTime.ts               # IST (Asia/Kolkata) helpers
```

---

## 4. Prerequisites

### Production Server (Docker Deployment)
- Linux host (e.g., Ubuntu LTS VPS) with **Docker Engine** and **Docker Compose v2** (`docker compose`)
- Firewall allowing inbound **TCP `80`** (Web UI / API / proxied WHEP), **TCP `8889`** (optional direct WebRTC HTTP), and **UDP `8189`** (WebRTC ICE media)
- Network reachability from the server to target RTSP cameras/NVRs (LAN, Site-to-Site VPN, or port-forwarded stream endpoints)

### Local Development
- **`.NET 10` SDK** (`dotnet`) and EF Core CLI (`dotnet tool install --global dotnet-ef`)
- **Node.js 22 LTS** & `npm`
- **PostgreSQL** (`16`–`18`) listening on `localhost:5432` and `psql` CLI
- *(Optional for live video locally)* **MediaMTX v1.21.4** running locally with `apiAddress: 127.0.0.1:9997` and WebRTC on `:8889`

---

## 5. Environment Variables Reference (`.env.example`)

Copy `.env.example` to `.env` for Docker Compose deployments. **Never commit `.env` or production secrets to Git.**

| Variable | Default / Placeholder | Required | Purpose |
| :--- | :--- | :---: | :--- |
| `POSTGRES_DB` | `buddy_command` | No | PostgreSQL database name created in container and used in `DefaultConnection` |
| `POSTGRES_USER` | `postgres` | No | PostgreSQL username |
| `POSTGRES_PASSWORD` | `CHANGE_ME_STRONG_POSTGRES_PASSWORD` | **Yes** | PostgreSQL password (Compose fails fast if unset) |
| `JWT_SECRET` | `CHANGE_ME_AT_LEAST_32_BYTE_RANDOM_JWT_SIGNING_SECRET` | **Yes** | HMAC-SHA256 signing key (minimum **32 bytes**, e.g. `openssl rand -hex 32`) |
| `JWT_ISSUER` | `BuddyCommand.Api` | No | Expected JWT `iss` claim |
| `JWT_AUDIENCE` | `BuddyCommand.Client` | No | Expected JWT `aud` claim |
| `JWT_ACCESS_TOKEN_MINUTES` | `15` | No | Access token lifetime in minutes |
| `JWT_REFRESH_TOKEN_DAYS` | `7` | No | Rotating refresh token lifetime in days |
| `VPS_PUBLIC_IP` | `YOUR_VPS_PUBLIC_IP` | **Yes** *(VPS)* | Passed to MediaMTX `MTX_WEBRTCADDITIONALHOSTS` for external WebRTC ICE candidates |
| `ALLOWED_CORS_ORIGINS` | `http://YOUR_VPS_PUBLIC_IP` | No | Comma/semicolon-separated CORS origins allowed by backend (Compose falls back to `http://localhost`) |
| `VITE_API_BASE_URL` | *(empty)* | No | Vite build arg baked into frontend bundle; leave empty behind Nginx for relative `/api` calls |
| `MEDIA_GATEWAY_BASE_URL` | `/webrtc` | No | Base URL for `MediaGatewayOptions` WHEP links (`/webrtc` via Nginx proxy, or `http://YOUR_VPS_PUBLIC_IP:8889`) |
| `MEDIAMTX_TIMEOUT_SECONDS` | `5` | No | HTTP timeout for backend MediaMTX Control API v3 requests |
| `MEDIAMTX_ENABLED` | `true` | No | Enables real-time camera sync + startup sync to `http://mediamtx:9997` |
| `MEDIAMTX_SOURCE_ON_DEMAND` | `true` | No | Sets `sourceOnDemand` when creating/patching MediaMTX paths |
| `MEDIAMTX_RTSP_TRANSPORT` | `tcp` | No | Sets `rtspTransport` (`tcp` / `udp`) in MediaMTX path config |
| `MEDIAMTX_FALLBACK_RTSP_TEMPLATE` | *(empty)* | No | Optional fallback RTSP template for channels missing DB `rtsp_url` (supports `{sourceIdentifier}`, `{channelNumber}`, `{channelNumberPadded}`) |
| `STALE_SOURCE_THRESHOLD_MINUTES` | `15` | No | Age threshold before offline/delayed telemetry is marked stale |
| `DATABASE_AUTO_MIGRATE_ON_STARTUP` | `true` | No | Applies pending EF Core migrations automatically on backend boot (`false` in `backend/appsettings.json` for local dev) |

---

## 6. Local Development Setup

> **Architecture Rule:** `Program.cs` does **not** execute `database/seed.sql` automatically. A freshly migrated database returns `0` counts in `GET /api/system/status` until you seed it manually or add records through the Admin UI.

1. **Configure local backend settings** (`backend/appsettings.Development.json` is gitignored):
   ```powershell
   Copy-Item backend\appsettings.Development.example.json backend\appsettings.Development.json
   ```
   Set `ConnectionStrings:DefaultConnection`, `Jwt:SecretKey` (32+ bytes), `Cors:AllowedOrigins` (`["http://localhost:5173"]`), `MediaGateway:BaseUrl` (`http://localhost:8889`), and `MediaMtx` (`ApiBaseUrl: "http://127.0.0.1:9997"`).

2. **Create database and apply EF Core migrations:**
   ```powershell
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h localhost -p 5432 -U postgres -d postgres -c "CREATE DATABASE buddy_command;"
   cd c:\Users\naray\CCC\backend
   dotnet ef database update
   ```

3. *(Optional)* **Load standalone pilot seed data:**
   ```powershell
   cd c:\Users\naray\CCC
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h localhost -p 5432 -U postgres -d buddy_command -f database/seed.sql
   ```

4. **Start Backend API (`http://localhost:5000`, Swagger at `/swagger`):**
   ```powershell
   cd c:\Users\naray\CCC\backend
   dotnet run --launch-profile http
   ```

5. **Start Vite Frontend (`http://localhost:5173`):**
   ```powershell
   cd c:\Users\naray\CCC\frontend
   Copy-Item .env.example .env
   npm install
   npm run dev
   ```

6. *(Optional)* **Verify builds locally:**
   ```powershell
   dotnet build c:\Users\naray\CCC\backend -c Release
   npm --prefix c:\Users\naray\CCC\frontend run build
   ```

*(Same-Wi-Fi LAN testing note: update `Cors:AllowedOrigins` in `backend/appsettings.Development.json` and `VITE_API_BASE_URL` in `frontend/.env` with your PC's LAN IPv4, open Windows Firewall TCP `5000` & `5173`, and launch backend with `--urls "http://0.0.0.0:5000"` and frontend with `npx vite --host 0.0.0.0 --port 5173`.)*

---

## 7. Production Deployment (Docker Compose)

1. **Clone repository and create `.env`:**
   ```bash
   git clone <YOUR_REPOSITORY_URL> CCC
   cd CCC
   cp .env.example .env
   ```
   Edit `.env` and set strong values for `POSTGRES_PASSWORD`, `JWT_SECRET` (`openssl rand -hex 32`), `VPS_PUBLIC_IP`, and `ALLOWED_CORS_ORIGINS` (e.g., `http://YOUR_VPS_PUBLIC_IP`).

2. **Open required firewall ports on the VPS** (e.g. UFW / host firewall):
   ```bash
   sudo ufw allow 80/tcp
   sudo ufw allow 8889/tcp
   sudo ufw allow 8189/udp
   ```
   *(Do **not** open `5432` or `9997` publicly—they remain isolated on `ccc_internal`.)*

3. **Build and start the stack:**
   ```bash
   docker compose up -d --build
   docker compose ps
   ```
   When `Database__AutoMigrateOnStartup=true`, `backend` waits for `postgres` health and applies all EF Core migrations automatically before serving traffic on `:8080`.

4. *(Optional)* **Apply initial pilot seed dataset (`database/seed.sql`):**
   ```bash
   set -a && source .env && set +a
   docker compose exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" < database/seed.sql
   ```
   > **Security Warning:** `database/seed.sql` creates local pilot accounts sharing the default dev password `BuddyPilot@2026!` (see [`database/README.md`](database/README.md)). **Rotate all seeded passwords or deactivate demo accounts immediately before exposing a production VPS.**

5. **Operational Note — HTTPS / Domain Setup:** `deploy/nginx.conf` listens on HTTP port `80` by default. For production TLS over a custom domain, place an SSL-terminating reverse proxy (Caddy, Hostinger/Cloudflare proxy, or host Nginx + Certbot) in front of the stack and update `ALLOWED_CORS_ORIGINS` (and `MEDIA_GATEWAY_BASE_URL` if direct WebRTC URLs are used) to `https://`.

---

## 8. API, Database & MediaMTX Integration Overview

### Roles & Permissions (`App.tsx` & Controllers)
All 8 roles are seeded in `roles` and enforced server-side (`[Authorize(Roles = ...)]`) and in [`frontend/src/App.tsx`](frontend/src/App.tsx):
- `PlatformAdmin` (landing `/`), `ShiftSupervisor` (`/supervisor`), `CctvEngineer` (`/my-shift`), `FleetEngineer` (`/my-shift`), `DashboardEngineer` (`/my-shift`), `IntegrationSupport` (`/my-shift`), `Auditor` (`/audit`), and `WallDisplay` (`/wall`).
- Seeded demo accounts in `database/seed.sql`: `admin.vizag@steelbuddy.local`, `supervisor.vizag@steelbuddy.local`, `meera.nair@steelbuddy.local`, `kavya.reddy@steelbuddy.local`, `arjun.verma@steelbuddy.local`, and `wall.vizag@steelbuddy.local`. (`IntegrationSupport` and `Auditor` roles have no pre-seeded user rows and can be granted via `/admin/users`.)

### Endpoint Groups (`/health`, `/api/system/*`, `/api/v1/*`)
- **System & Health:** `GET /health` (lightweight Docker health probe), `GET /api/system/status` (public DB connectivity + live table counts).
- **Auth (`/api/v1/auth`):** `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`, `POST /change-password` (PBKDF2 `PasswordHasher<User>` + SHA-hashed refresh token families).
- **Admin (`/api/v1/admin`, `/api/v1/sites`, `/api/v1/assets`):** User CRUD (preserving existing `password_hash` when `newPassword` is empty/null/whitespace), role grants/revocations, `effective-access` preview, session revocation, site CRUD, and asset CRUD including `DELETE /api/v1/assets/{id}`.
- **Shifts & Duties (`/api/v1/me/shift`, `/api/v1/shifts/*`, `/api/v1/duties/*`):** Active shift scoping, shift copy, cover transfer, handover acceptance, engineer preview.
- **Incidents & Supervisor (`/api/v1/incidents/*`, `/api/v1/supervisor/overview`):** Filterable incidents, ACK/notes/reassign/escalate/resolve/close workflow, immutable `incident_events`.
- **Operations (`/api/v1/cctv/*`, `/api/v1/fleet/*`, `/api/v1/dashboards/*`):** CCTV channels/stream sessions/health checks, fleet trips + late-GPS guard (`gps-fix`), BI dashboard checks.
- **Wall, Health & Audit (`/api/v1/wall/*`, `/api/v1/health/*`, `/api/v1/reports/operations`, `/api/v1/audit-logs`):** Wall state/layout versioning/publish/rollback, source health retries, operations metrics, audit logs.

### Dynamic MediaMTX & RTSP Camera Sync
- Camera assets (`AssetType = CCTV_Channel`) use `SourceIdentifier` (e.g., `DAHUA-CH-01`) as the MediaMTX path name and store an optional `RtspUrl` (`rtsp_url` column added in migration `20261202071111_AddAssetRtspUrl`).
- [`MediaMtxControlClient.cs`](backend/Services/MediaMtxControlClient.cs) uses an `IHttpClientFactory` typed client targeting `MediaMtx:ApiBaseUrl` (`http://mediamtx:9997` in Docker) and synchronizes paths via MediaMTX Control API v3 (`PATCH /v3/config/paths/patch/{name}` with `POST /v3/config/paths/add/{name}` fallback, and `DELETE /v3/config/paths/delete/{name}`).
- [`SitesAssetsService.cs`](backend/Services/SitesAssetsService.cs) syncs cameras in real time on Create, Update (including `SourceIdentifier` renames and `Offline`/`Maintenance` removals), and Delete. [`MediaMtxStartupSyncService.cs`](backend/Services/MediaMtxStartupSyncService.cs) syncs all `CCTV_Channel` records on backend startup without blocking HTTP startup if MediaMTX is temporarily unreachable.
- **RTSP Network Requirement:** The host running `mediamtx` must have IP reachability to your camera/DVR/NVR RTSP ports (for example TCP `554`). Use sub-streams (`subtype=1` on Dahua, `/Streaming/Channels/102` on Hikvision) to keep 9- and 16-tile mosaics responsive.
- **Live Fleet GPS Providers:** External telematics webhooks or polling services can feed coordinates into `IOperationsService.RecordGpsFixAsync` (`POST /api/v1/fleet/trips/{id}/gps-fix`) keyed by `TrackerId`.

---

## 9. Day-2 Operations & Troubleshooting

```bash
# View container status and follow logs
docker compose ps
docker compose logs -f --tail=100 backend mediamtx frontend postgres

# Deploy code updates without touching PostgreSQL data
git pull
docker compose up -d --build

# Rebuild/restart a single service (e.g. backend or frontend)
docker compose up -d --build --no-deps backend

# Validate compose config against .env
docker compose config --quiet

# Open psql inside the running postgres container
set -a && source .env && set +a
docker compose exec postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"

# Backup PostgreSQL database to a timestamped SQL dump
docker compose exec -T postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" > "backup_$(date +%Y%m%d_%H%M%S).sql"

# Restore PostgreSQL dump
docker compose exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" < backup_YYYYMMDD_HHMMSS.sql
```

> **Destructive Command Warning:** Never run `docker compose down -v` in production—the `-v` flag permanently deletes the `pgdata` volume and all PostgreSQL data. Use `docker compose down` (without `-v`) to stop containers while preserving database storage.

### Common Checks
- **WebRTC tiles stay on "Connecting…":** Confirm `VPS_PUBLIC_IP` in `.env` matches the server's public IPv4 (check `docker compose logs mediamtx` for `webrtcAdditionalHosts`), UDP `8189` is open in the host/VPS firewall, and the camera `rtsp_url` is reachable from the `mediamtx` container.
- **CORS errors in browser:** Ensure `ALLOWED_CORS_ORIGINS` in `.env` includes the exact scheme + host + port shown in the browser address bar (no mismatch between `http://` and `https://`).
- **MediaMTX sync skipped on startup:** Confirm `MEDIAMTX_ENABLED=true`, `Asset.Status` is `Online` or `Degraded`, and either `RtspUrl` is saved on the camera asset or `MEDIAMTX_FALLBACK_RTSP_TEMPLATE` is configured.
