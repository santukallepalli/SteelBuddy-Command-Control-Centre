# Buddy Command Control Centre — Database Setup & Seeding

This directory contains manual PostgreSQL scripts for the **Steel Buddy Command Control Centre (Visakhapatnam Pilot)**.

> **Important Architecture Rule:**  
> `seed.sql` is intentionally **not** executed automatically inside `Program.cs`. The .NET 10 API starts cleanly against an empty migrated database (`0` rows across all tables) and only displays pilot data after you manually run `seed.sql`.

---

## Prerequisites

- PostgreSQL 18 (`localhost:5432`)
- `.NET 10` SDK (`dotnet`) and `dotnet-ef` CLI (`dotnet tool install --global dotnet-ef`)
- `psql` CLI (on Windows, located at `C:\Program Files\PostgreSQL\18\bin\psql.exe` if not added to `PATH`)

---

## 1. Configure Local Database Connection

Copy the example config inside `/backend` and fill in your PostgreSQL password:

```powershell
Copy-Item backend/appsettings.Development.example.json backend/appsettings.Development.json
```

Ensure `ConnectionStrings:DefaultConnection` in `backend/appsettings.Development.json` points to your PostgreSQL instance:

```json
"ConnectionStrings": {
  "DefaultConnection": "Host=localhost;Port=5432;Database=buddy_command;Username=postgres;Password=YOUR_POSTGRES_PASSWORD"
}
```

---

## 2. Create Database & Apply EF Core Migrations

Option A — Let EF Core create the database (if it does not exist) and apply all 11 tables:

```powershell
cd backend
dotnet ef database update
```

Option B — Create the database manually first via `psql`:

```powershell
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h localhost -p 5432 -U postgres -d postgres -c "CREATE DATABASE buddy_command;"
cd backend
dotnet ef database update
```

Verify the 11 tables exist:

```powershell
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h localhost -p 5432 -U postgres -d buddy_command -c "\dt"
```

Expected tables:
`sites`, `users`, `roles`, `user_roles`, `assets`, `shifts`, `shift_duties`, `vehicles_trips`, `incidents`, `wall_layouts`, `audit_logs` (plus `__EFMigrationsHistory`).

---

## 3. Run Standalone Seed Data (`seed.sql`)

Before seeding, `GET /api/system/status` returns `0` for all table counts.  
To load the idempotent Visakhapatnam pilot dataset:

```powershell
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h localhost -p 5432 -U postgres -d buddy_command -f database/seed.sql
```

*(If `psql` is on your `PATH`, simply run `psql -h localhost -p 5432 -U postgres -d buddy_command -f database/seed.sql`.)*

`seed.sql` uses deterministic UUIDs and `ON CONFLICT DO NOTHING`, so it is safe to run multiple times without creating duplicate records.

---

## 4. Seeded Pilot Credentials (Local Dev Only)

All seeded pilot users in `database/seed.sql` store real **ASP.NET Core Identity `PasswordHasher<User>` (PBKDF2-HMAC-SHA256 / SHA512)** password hashes—never plaintext passwords.

- **Demo Pilot Password (local dev only):** `BuddyPilot@2026!`
- **Seeded Accounts:**
  - `admin.vizag@steelbuddy.local` (`PlatformAdmin`)
  - `supervisor.vizag@steelbuddy.local` (`ShiftSupervisor`)
  - `meera.nair@steelbuddy.local` (`CctvEngineer`)
  - `kavya.reddy@steelbuddy.local` (`FleetEngineer`)
  - `arjun.verma@steelbuddy.local` (`DashboardEngineer`)
  - `wall.vizag@steelbuddy.local` (`WallDisplay`)
