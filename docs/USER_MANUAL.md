# Buddy Command Control Centre — Operational User Manual

**Edition:** SteelBuddy / Vizag Profiles Group  
**Time Zone Standard:** Indian Standard Time (`IST` / `Asia/Kolkata`)  
**Audience:** Control-Room Operators, Shift Supervisors, CCTV/Fleet/Dashboard Engineers, Integration Support, Auditors, Wall Operators, and Platform Administrators

---

## Table of Contents

1. [Introduction & Quick Overview](#1-introduction--quick-overview)
2. [Sign-In, Account Security & Navigation](#2-sign-in-account-security--navigation)
3. [Roles & Access Matrix](#3-roles--access-matrix)
4. [Shift Operations & Duty Handover (`/my-shift`, `/shifts`, `/supervisor`)](#4-shift-operations--duty-handover-my-shift-shifts-supervisor)
5. [Incident & SLA Management (`/incidents`)](#5-incident--sla-management-incidents)
6. [Live CCTV Monitoring (`/cctv`)](#6-live-cctv-monitoring-cctv)
7. [Stockyard Fleet GPS Tracking (`/fleet`)](#7-stockyard-fleet-gps-tracking-fleet)
8. [BI Dashboards & Integrations Health (`/dashboards`, `/health`, `/status`)](#8-bi-dashboards--integrations-health-dashboards-health-status)
9. [Touchscreen Command Wall (`/wall`)](#9-touchscreen-command-wall-wall)
10. [Reports & Immutable Audit Trail (`/audit`)](#10-reports--immutable-audit-trail-audit)
11. [Administrator Guide (`/admin/users`, `/admin/sites-assets`)](#11-administrator-guide-adminusers-adminsites-assets)
12. [Troubleshooting & Quick FAQ for Operators](#12-troubleshooting--quick-faq-for-operators)

---

## 1. Introduction & Quick Overview

**Buddy Command Control Centre (CCC)** (*SteelBuddy / Vizag Profiles Group edition*) is the unified operations console for monitoring and coordinating SteelBuddy facilities, surveillance cameras, haulage fleet movements, business intelligence (BI) reports, shift handovers, and operational alerts.

### Core Capabilities at a Glance
- **Shift & Handover Control:** Engineers view only their assigned duties and assets in **My Shift**, while Supervisors oversee coverage, overlaps, and temporary cover transfers across all sites.
- **Incident & SLA Tracking:** Standardized acknowledgement timers, guided investigation notes, escalations, and mandatory Supervisor/Admin review before closing `Critical` alerts.
- **Live CCTV Wall:** Multi-camera `1 / 4 / 9 / 16` live video grids with full-wall camera zoom and stream diagnostics.
- **Stockyard Fleet GPS Map:** Daylight interactive map showing Loaded, Empty, Unknown, and Stale vehicle trackers, plus live trip details.
- **BI & Source Health Oversight:** Freshness monitoring against the configured staleness threshold (default **15 minutes**) with one-click stale incident logging.
- **24/7 Shared Touchscreen Wall:** Zero-scroll command room display with `Mixed`, `CCTV`, `Fleet`, and `Dispatch` presets, layout versioning/rollback, automatic Critical alert interruption, and an animated brand Idle Screen.
- **Compliance & Administration:** Role-based, effective-dated access control and a filterable, immutable operator audit trail.

### Browser, Screen & Time-Zone Notes
- **Recommended Browsers:** Modern desktop or kiosk versions of Google Chrome or Microsoft Edge (required for live WebRTC camera playback, interactive maps, and fullscreen wall display).
- **IST Command Clock:** Every timestamp across the console (incident creation, camera heartbeats, GPS fixes, shift windows, and audit logs) is displayed in **IST (`Asia/Kolkata`)** 24-hour format.
- **Live Connectivity Indicators:** The top bar continuously displays **API** and **DB** health badges (`Connected`, `Checking`, `Degraded`, or `Offline`) so operators immediately know if the control-room server or database needs attention.

---

## 2. Sign-In, Account Security & Navigation

### Signing In (`/login`)
1. Open the Buddy Command Control Centre URL in your browser and navigate to `/login` (or click **Operator Sign In** in the sidebar / **Sign In** in the top bar).
2. Enter your named **Operator Email** (for example, `meera.nair@steelbuddy.local`) and **Password**.
   - Click the **eye icon** inside the password field if you need to show/hide what you typed.
3. Click **Sign In to Command Ops**.
4. You will automatically land on the primary workspace assigned to your role (see [Section 3: Roles & Access Matrix](#3-roles--access-matrix)), or return to the restricted page you originally requested.
   - To check system connectivity before signing in, click **View Live System Diagnostics** beneath the sign-in card to open `/`.

> **Security Reminder for Administrators:** If your deployment was initialized with pilot/demo accounts (such as `admin.vizag@steelbuddy.local`), rotate all default passwords or disable unused demo accounts before opening the system for live operations.

### Session Behavior & Sign Out
- **Active Tab Sessions:** Your sign-in session is scoped to your browser tab and refreshes automatically while you work. Closing the browser tab clears the local session.
- **Manual Sign Out:** Click **Sign Out** in the sidebar operator card (bottom-left) or in the top command bar (wide screens) whenever leaving an unattended workstation.
- **Access Denied Screen (`HTTP 403`):** If you open a URL restricted to another role, the console displays **Insufficient Clearance for This Module** with a **Return to System Diagnostics** button.

### Changing Your Password
1. In the left sidebar footer (ensure the sidebar is expanded), click **Password** inside your operator session card.
2. In the **Change Operator Password** modal, enter:
   - **Current Password**
   - **New Password (min 8 chars)** — must be at least 8 characters and different from your current password
   - **Confirm New Password**
3. Click **Update Password**.
4. **Automatic Session Revocation:** Updating your password immediately revokes all of your *other* active sessions across other browsers or workstations while keeping your current session signed in.

### Reading the Top Command Bar & Sidebar
- **Left Sidebar (`Operations Console` & `Admin Control Panel`):**
  - Displays only the modules permitted by your active roles.
  - Click the collapse/expand icon next to the **Steel Buddy** logo to toggle between the full sidebar and compact icon-only mode (`SB`).
- **Top Command Bar:**
  - **Left:** **Buddy Command Control Centre** title and current screen name (e.g., `/ Supervisor Control Panel`).
  - **Right (left to right):**
    - Live **IST Clock** (`DD MMM YYYY • HH:MM:SS IST`).
    - **API** and **DB** status pills (`Connected`, `Checking`, `Offline`, `Degraded`).
    - Current operator badge (`Full Name • Role`) and **Sign Out** button (or **Sign In** when signed out).
    - **Refresh** button (`Syncing...` while running) to re-check API and database connectivity.
    - **Vizag Profiles Group** emblem.

---

## 3. Roles & Access Matrix

Every operator account holds one or more of the **8 system roles**, optionally scoped to specific sites and effective dates.

| Role | Default Landing Screen | Accessible Modules | Operational Responsibilities |
| :--- | :--- | :--- | :--- |
| **`PlatformAdmin`** | `/` (`System Status`) | All modules, including **Users & Roles** (`/admin/users`) and **Sites & Assets** (`/admin/sites-assets`) | Manages named operator accounts, effective-dated role grants, session revocation, facilities (`Sites`), operational `Assets`, and all operational oversight. *(Note: By separation-of-duties design, `PlatformAdmin` does not automatically inherit CCTV footage export clearance in access previews.)* |
| **`ShiftSupervisor`** | `/supervisor` (`Supervisor Panel`) | `/`, `/supervisor`, `/my-shift`, `/shifts`, `/incidents`, `/cctv`, `/fleet`, `/dashboards`, `/wall`, `/health`, `/audit` | Monitors live shift coverage & conflicts, manages rosters and cover transfers, escalates/reassigns incidents, performs mandatory closure reviews on `Critical` alerts, and publishes/rolls back Touchscreen Wall layouts. |
| **`CctvEngineer`** | `/my-shift` (`My Shift`) | `/`, `/my-shift`, `/incidents`, `/cctv` | Accepts CCTV shift handovers, monitors live `1/4/9/16` camera grids, runs channel stream-session requests and health checks, and works assigned CCTV incidents. |
| **`FleetEngineer`** | `/my-shift` (`My Shift`) | `/`, `/my-shift`, `/incidents`, `/fleet` | Accepts Fleet shift handovers, monitors the live GPS vehicle map, creates/edits haulage trips, logs GPS fixes, and resolves fleet-related incidents. |
| **`DashboardEngineer`** | `/my-shift` (`My Shift`) | `/`, `/my-shift`, `/incidents`, `/dashboards` | Accepts Dashboard shift handovers, verifies BI/weighbridge report freshness, flags stale datasets as incidents, and resolves BI sync issues. |
| **`IntegrationSupport`** | `/my-shift` (`My Shift`) | `/`, `/my-shift`, `/incidents`, `/cctv`, `/fleet`, `/dashboards`, `/health` | Investigates connector health across all source types, logs GPS fixes, runs CCTV/Dashboard health checks, retries integration syncs, and resolves incidents. *(Cannot create/edit Fleet trip definitions.)* |
| **`Auditor`** | `/audit` (`Reports & Audit`) | `/`, `/incidents` *(read-only)*, `/cctv` *(read-only)*, `/fleet` *(read-only)*, `/dashboards` *(read-only)*, `/audit` | Reviews live operational KPIs, inspects immutable audit log records, and views operational screens/incidents in **read-only mode** without making changes. |
| **`WallDisplay`** | `/wall` (`Touchscreen Wall`) | `/`, `/wall` *(read-only)* | Dedicated kiosk account for large control-room touchscreen displays. Views published wall presets, full-wall camera zoom, and live vehicle tracking without layout-edit or incident-mutation controls. |

---

## 4. Shift Operations & Duty Handover (`/my-shift`, `/shifts`, `/supervisor`)

### 4.1 My Shift Workspace (`/my-shift`)
**Available to:** `PlatformAdmin`, `ShiftSupervisor`, `CctvEngineer`, `FleetEngineer`, `DashboardEngineer`, `IntegrationSupport`

1. Open **My Shift** from the sidebar to see your currently `Active` shift (or your next upcoming `Scheduled` shift if none is currently active).
   - If you are not listed as Primary Engineer on any active or upcoming shift, the screen displays: *"No active shift duties assigned right now."*
2. **Active Shift Banner:** Displays the shift status (`Active` or `Scheduled`), site name, shift name, IST time window, **Handover Status** (`All Duties Accepted` or `X/Y Accepted`), and **Assigned Duties** count.
3. **Accepting a Shift Handover:**
   - Locate any duty card showing **`Handover: Pending`**.
   - Review the scoped assets, online/attention counts, and active fleet trips listed inside the card.
   - Click **Accept Shift Handover**. The badge updates to **`Handover: Accepted`** with an audited timestamp.
4. **Urgent Open Exceptions:**
   - Any open or unacknowledged incidents assigned to you or affecting assets in your shift scope appear pinned above your duty cards, sorted by severity and acknowledgement status.
   - Click any incident card (**Inspect & Act →**) to open the incident case modal and acknowledge, add notes, or resolve it directly.
5. Click **Refresh Workspace** at any time to pull the latest handover, asset, and incident updates.

### 4.2 Shifts & Duty Roster (`/shifts`)
**Available to:** `PlatformAdmin`, `ShiftSupervisor`

1. **Filtering & Selecting a Shift:**
   - Use **Site** and **Shift Status** (`Scheduled`, `Active`, `Completed`, `Cancelled`) to narrow the list, then pick the target shift in **Active / Selected Shift Window** (or click **Sync** to reload).
2. **Creating or Editing a Shift:**
   - Click **Create Shift**, choose **Site**, enter **Shift Name** (e.g., `Afternoon Shift (14:00-22:00 IST)`), set **Start Time** and **End Time** (entered in local browser time and displayed in IST), choose **Status**, and click **Create Shift**.
   - Click **Edit Shift** on the selected shift banner to rename, adjust times, or change status (`Scheduled` → `Active` → `Completed` / `Cancelled`).
3. **Copying an Existing Roster:**
   - With a shift selected, click **Copy Roster**.
   - Enter a **New Shift Name**, select **Target Site**, adjust **Start Time** / **End Time** (defaults to +24 hours), choose **Initial Status**, and click **Clone Roster**.
   - All primary and backup duty assignments clone into the new shift with handover status reset to `Pending`.
4. **Assigning or Editing Duties:**
   - Click **Add Duty** (or **Edit** on a duty row).
   - Select **Duty Type** (`CCTV`, `Fleet`, `Dashboard`), **Handover Status**, **Asset Group Name**, **Primary Engineer**, and optional **Backup Engineer**.
   - *Rule:* The Backup Engineer must be a different active operator from the Primary Engineer.
5. **Coverage & Conflict Alerts:**
   - If a duty shows **`Uncovered`** (primary engineer is deactivated or lacks an active role grant) or **`Conflict`** (primary engineer is assigned to overlapping `Active`/`Scheduled` shifts), a red **Roster Coverage & Conflict Alerts Detected** banner lists the exact cause.
6. **Transferring Temporary Cover (One-Click Cover Transfer):**
   - Click **Transfer Cover** on any duty row.
   - Select the replacement engineer under **Transfer Ownership To** (defaults to the designated Backup Engineer if assigned) and enter a **Handover / Cover Reason (audited)**.
   - Click **Confirm Cover Transfer**.
   - *What happens automatically:*
     - The replacement engineer becomes Primary Engineer (`Handover: Accepted`). If the Backup Engineer took over, the backup slot clears.
     - The outgoing engineer immediately loses `My Shift` access to that duty.
     - Any open (non-Resolved/non-Closed) incidents assigned to the outgoing engineer at that shift's site for matching asset types (`CCTV` → cameras/recorders, `Fleet` → vehicles, `Dashboard` → reports) are automatically reassigned to the replacement engineer.
7. **Previewing an Engineer's Workspace:**
   - Click **Preview** on any duty row to open **Engineer My Shift Preview**, showing the exact scoped assets, trips, and urgent incidents that engineer sees in `/my-shift`.

### 4.3 Supervisor Control Panel (`/supervisor`)
**Available to:** `PlatformAdmin`, `ShiftSupervisor`

1. Use **Filter by Site** and **Filter by Shift** (`All Active / Upcoming Shifts`) to focus on a facility or shift, and click **Refresh Overview** to update.
2. **Top KPI Strip (5 Cards):**
   - **Active Duties** — duties in the selected shift scope.
   - **Uncovered Duties** — turns red (`Attention`) when a primary engineer is inactive or has no active role grants.
   - **Critical Awaiting Ack** — open `Critical` incidents not yet acknowledged.
   - **Overdue Cases** — open incidents whose acknowledgement deadline (`Ack Due`) has passed.
   - **Unhealthy / Stale** — active assets whose status is not `Online` or whose last valid data exceeds the staleness threshold (default `15` min).
3. **Critical & Overdue Alerts Queue:** Lists high-priority open cases with quick **Escalate** (routes immediately to duty backup or Shift Supervisor) and **Open Case** buttons, plus a shortcut link (**Open Full Incidents Feed →**) to `/incidents`.
4. **Shift Coverage & Handover Panel:** Summarizes every duty's handover badge and `Uncovered` flag with a **Manage Roster** link to `/shifts`.
5. **Unhealthy / Stale Sources Panel:** Lists degraded, offline, maintenance, or stale assets along with owner name, support contact, and `Last Valid` IST timestamp.

---

## 5. Incident & SLA Management (`/incidents`)

### Severity Acknowledgement SLA Windows
When a new incident is logged (unless an operator sets an **Ack Due Override**), the system automatically assigns an acknowledgement deadline from the creation time:

| Severity | Default Ack SLA Window | Closure Requirement |
| :--- | :--- | :--- |
| **`Critical`** | **15 minutes** | Mandatory review & closure by `ShiftSupervisor` or `PlatformAdmin` |
| **`High`** | **30 minutes** | Can be closed by assigned/site-permitted operational roles |
| **`Medium`** | **60 minutes** | Can be closed by assigned/site-permitted operational roles |
| **`Low`** | **240 minutes (4 hours)** | Can be closed by assigned/site-permitted operational roles |

### Filtering & Raising Incidents
- **View Access:** Operational roles + `Auditor` (read-only).
- **Filters:** Narrow the list by **Site**, **Severity**, **Status** (`Open`, `Acknowledged`, `Investigating`, `Resolved`, `Closed`), and **Overdue Acks Only**.
- **Raising a New Incident** *(all operational roles except `Auditor`)*:
  1. Click **Raise Incident**.
  2. Choose **Site**, **Severity**, optional **Linked Asset** (or `Site-wide / No specific asset`), **Incident Title**, optional **Initial Next Action**, and optional **Ack Due Override**.
  3. Click **Log Incident**.
  4. *Auto-Routing:* The incident starts as `Open` and automatically routes to the active on-duty Primary Engineer matching that asset type at the site (or to an active `ShiftSupervisor` if no matching duty is active).

### Step-by-Step Incident Lifecycle
Click any row or click **Inspect Case** to open the **Incident Case Detail** modal:

1. **Acknowledge (`Open` → `Acknowledged`):**
   - Click **Acknowledge Alert** to claim ownership (if unassigned) and stop the acknowledgement SLA clock (`Ack SLA`).
2. **Add Investigation Notes (`Acknowledged` → `Investigating`):**
   - Click **Add Note / Next Action**, enter field findings, optional **Evidence Ref** (e.g., `DVR-LOG-44`), and optional **Updated Next Action**, then click **Append Note**.
   - Adding a note while in `Acknowledged` state automatically moves the incident to `Investigating`.
3. **Reassign Ownership *(only `PlatformAdmin` and `ShiftSupervisor`)*:**
   - Available on any non-Closed case. Click **Reassign**, choose an eligible engineer and optional reason, then click **Confirm Reassign**.
4. **Escalate (`Open` / `Acknowledged` / `Investigating`):**
   - Click **Escalate** to route the case to the active duty's Backup Engineer (if active and not already the owner) or to the site/global `ShiftSupervisor`.
5. **Resolve (`Resolved`):**
   - Click **Mark Resolved**, enter a mandatory **Resolution summary** and optional **Verification Evidence Ref**, then click **Confirm Resolution**.
   - Records `ResolvedAt` and locks in the **Resolution SLA** duration (if the case was never acknowledged first, `AcknowledgedAt` is stamped simultaneously).
6. **Close (`Resolved` → `Closed`):**
   - For **High**, **Medium**, or **Low** incidents: click **Close Case**, optionally add notes, and confirm.
   - For **`Critical`** incidents:
     - Engineers see a locked notice: **`Supervisor Closure Review Required (Critical)`** and cannot close the case.
     - Only a **`ShiftSupervisor`** or **`PlatformAdmin`** sees **Review & Close (Supervisor)** and can click **Approve & Close Critical Case**, which logs both a supervisor `ClosureReviewed` event and a `Closed` event.
   - Once `Closed`, the incident becomes **permanently immutable** (no further notes, reassignments, or status changes are allowed).

### Reading the Append-Only Case Timeline
At the bottom of the modal, the **Append-Only Case Timeline** lists every action chronologically in IST (`Created`, `Acknowledged`, `NoteAdded`, `Reassigned`, `Escalated`, `Resolved`, `ClosureReviewed`, `Closed`) together with the operator name, message, and any linked `EvidenceRef`.

---

## 6. Live CCTV Monitoring (`/cctv`)

**View Access:** `PlatformAdmin`, `ShiftSupervisor`, `CctvEngineer`, `IntegrationSupport`, `Auditor` *(read-only)*  
**Session & Health Check Access:** `PlatformAdmin`, `ShiftSupervisor`, `CctvEngineer`, `IntegrationSupport`

### Navigating the CCTV Console
1. **KPI Strip:** Displays **Total Channels**, **Online Feeds**, **Offline / Degraded**, and **Stale Heartbeats** (`Threshold > 15m` by default).
2. **Edge Recorders (DVR / NVR):** Displays each site's recorder name, source ID (e.g., `DVR-VIZAG-OFFICE-01`), owner, `Last HB` (IST), `Stale Heartbeat` warning (if overdue), and health status.
3. **Filtering & Switching Grid Sizes:**
   - Filter channels by **Site**, **Status** (`Online`, `Degraded`, `Offline`, `Maintenance`), or **Search Channel / ID** (e.g., `DAHUA-CH-01`, `Gate`, `Weighbridge`).
   - Use **Mosaic Tiles** to switch between **`1`**, **`4`**, **`9`**, or **`16`** cameras per screen (default `16`). Use the **Page** arrows (`<` / `>`) when total channels exceed the selected grid size.
   - Click **Fullscreen** (or press **`F`** on your keyboard) to expand the console to browser fullscreen. Click **Refresh Telemetry** to reload statuses.

### Understanding Camera Badges & Connection States
- **Tile Header:** Shows a pulsing status dot, channel name, and asset status badge (`Online`, `Degraded`, `Offline`, `Maintenance`).
- **Video Viewport Overlays:**
  - **`LIVE` (green pulse):** Live WebRTC video is actively playing in the tile.
  - **`Connecting…`:** The browser is negotiating the live video stream from the media gateway.
  - **`Reconnecting…`:** A stream dropped or was unreachable; the browser automatically retries every 3s → 6s → 10s.
  - **`Media Gateway Awaiting Stream`:** Shown when no live video feed is currently active on that channel (for example, the camera is offline, no RTSP URL is configured yet, or the gateway cannot reach the camera).
  - **`TELEMETRY OK` / `STALE`:** Indicates whether the channel's last heartbeat in the system is within the staleness threshold.
- **Tile Footer:** Shows `HB: <Last Heartbeat IST>` and heartbeat age in minutes (`Xm ago`).

### Using Full-Wall Camera Zoom & Diagnostics
1. Click any camera tile to launch the **Full-Wall Camera Overlay**.
   - **Keyboard Shortcuts:** Press **`←`** / **`→`** (or click the top arrows) to cycle cameras, **`F`** to toggle fullscreen, and **`Esc`** (or **Back to grid**) to return to the mosaic.
2. Click **Session & Diagnostics** in the top-right bar to open the side drawer:
   - View **Last Heartbeat**, **Support Contact**, and (for non-Auditor roles) the **Audited Stream Session** card (`Session` ID, gateway status pill such as `Ready` or `AwaitingMediaGateway`, `Issued` / `Expires` IST timestamps, `WHEP` URL, and **Re-request Session** button).
   - **Run Health Check** *(for `PlatformAdmin`, `ShiftSupervisor`, `CctvEngineer`, `IntegrationSupport`)*: Optionally choose an **Update Channel Status** (`Online`, `Degraded`, `Offline`, `Maintenance`), enter a **Diagnostic Note** (e.g., `PoE link verified / RTSP handshake OK`), and click **Run Health Check** to update the channel's heartbeat timestamp and record an audit entry.

> **Important Note on `Offline` Cameras:** Changing a camera between `Online` and `Offline` inside the Admin **Sites & Assets** module automatically adds or removes its live stream path on the media gateway. Updating status via **Run Health Check** updates the database status/heartbeat and audit log, so if a camera was previously set to `Offline` by an Admin and then restored, confirm its status is `Online` in **Sites & Assets** if the stream does not resume.

---

## 7. Stockyard Fleet GPS Tracking (`/fleet`)

**View Access:** `PlatformAdmin`, `ShiftSupervisor`, `FleetEngineer`, `IntegrationSupport`, `Auditor` *(read-only)*  
**Create/Edit Trips:** `PlatformAdmin`, `ShiftSupervisor`, `FleetEngineer`  
**Log GPS Fix:** `PlatformAdmin`, `ShiftSupervisor`, `FleetEngineer`, `IntegrationSupport`

### Reading the Live Fleet Map & KPIs
1. **KPI Strip (5 Cards):** **Active Trips**, **Loaded**, **Empty**, **Unknown Load**, and **Stale Trackers** (`GPS age > 15m` by default).
2. **Filters:** Narrow trips by **Site**, **Load Status** (`Loaded`, `Empty`, `Unknown`), **Search Vehicle / Tracker / Trip** (e.g., `AP39TK4412`, `GPS-VIZ-001`), or **Stale Trackers Only**.
3. **Map Truck Marker Legend:**
   - **Green Truck:** `Loaded` with fresh GPS signal.
   - **Corporate Blue Truck:** `Empty` with fresh GPS signal.
   - **Slate Gray Truck:** `Unknown` load state with fresh GPS signal.
   - **Amber Truck + Warning Dot:** **`Stale Tracker`** (last GPS fix older than threshold or missing).
   - **Gold Ring + Radar Pulse:** Currently focused vehicle.
4. **Synchronized Tracking:**
   - Click any truck pin on the map **or** click any trip card below the map to select it (**`Focused on Map`**). The map smoothly flies to the vehicle and opens its telemetry popup (`Trip Ref`, `Tracker`, `Site`, `Load State`, `Signal Age`, `Dwell`, `ETA`, `Coords`).
   - Click **Reset View** (top-right of the map) to re-center and fit all active vehicles.

### Registering/Editing Trips & Logging GPS Fixes
1. **Register Trip / Edit Trip** *(`PlatformAdmin`, `ShiftSupervisor`, `FleetEngineer`)*:
   - Click **Register Trip** (or **Edit** on a trip card).
   - Fill in **Site**, optional **Linked Vehicle Asset**, **Vehicle Number**, **Tracker ID**, **Trip Reference**, **Load Status**, **ETA (Local / IST)**, **Dwell Minutes**, and optional initial Latitude/Longitude (on create).
   - Click **Create Trip** or **Save Changes**.
2. **Log GPS Fix & Late-GPS Protection:**
   - Click **GPS Fix** on any trip card.
   - Enter **Latitude** (`-90` to `90`), **Longitude** (`-180` to `180`), **Observed At (Local / IST)**, optional **Load Status Update**, and **Dwell Minutes**, then click **Submit GPS Fix**.
   - **Late-GPS Protection:** If you submit an **Observed At** timestamp that is *earlier* than the trip's already-stored **Last GPS Fix**, the system rejects the backward coordinate (`Late Fix Ignored`), preserves the newer live map position, and writes an audit record so out-of-order tracker packets never make trucks jump backward.

---

## 8. BI Dashboards & Integrations Health (`/dashboards`, `/health`, `/status`)

### 8.1 Application Dashboards Catalogue (`/dashboards`)
**View Access:** `PlatformAdmin`, `ShiftSupervisor`, `DashboardEngineer`, `IntegrationSupport`, `Auditor`  
**Verify Refresh:** `PlatformAdmin`, `ShiftSupervisor`, `DashboardEngineer`, `IntegrationSupport`  
**Flag Stale Source:** Operational roles (hidden from `Auditor`)

1. Review the 4 KPIs: **Catalogued Reports**, **Online Feeds**, **Degraded / Offline**, and **Stale Sources**.
2. Filter by **Site** or **Search Report / Source ID / Owner**.
3. Each report card shows its Source ID (e.g., `RPT-VIZAG-DISPATCH-01`), `Stale Data` badge (if `Last Valid Data` exceeds the staleness threshold, default `15m`), **Report Owner**, **Support Contact**, **Last Valid Data (IST)**, and **Connector Heartbeat (IST)**.
4. **Verify / Mark Refreshed:** Click **Verify / Mark Refreshed**, select **Updated Asset Status** (defaults to `Set Online`, or keep current), optionally add a **Verification Note**, and click **Confirm Refresh Check**. This updates both heartbeat and valid-data timestamps in IST and records an audit entry.
5. **Flag Stale Source:** Click **Flag Stale Source** to open **Flag Stale Report & Raise Incident**. Confirm or edit the pre-filled **Incident Title**, **Severity** (`Critical` 15m, `High` 30m, `Medium` 60m, `Low` 240m), and **Next Recommended Action**, then click **Raise Incident** to create a live incident auto-routed to the on-duty owner.

### 8.2 Integrations & Source Health (`/health`)
**Available to:** `PlatformAdmin`, `ShiftSupervisor`, `IntegrationSupport`

1. Displays unified connector health across **all active asset types** (`Recorder`, `CCTV_Channel`, `Vehicle`, `Dashboard_Report`).
2. Filter by **Site**, **Status**, **Search Source / ID / Owner**, or **Stale Sources Only**.
3. Click **Test / Retry Sync** on any row to record a manual connection verification: this stamps `Last Heartbeat` and `Last Valid Data` to the current time, sets the source status to **`Online`**, and logs who verified it in the audit trail.

### 8.3 System Diagnostics (`/`, `/status`)
**Available to:** Everyone (including before sign-in)

1. Displays live connection tiles for **Backend API (.NET 10)** and **PostgreSQL Database**.
2. Shows **Live Database Row Counts** (`Sites`, `Users`, `Shifts`, `Assets`, `Active Alerts`) and **Schema Telemetry Breakdown** (`Roles`, `Vehicles / Trips`, `Total Incidents`, `Wall Layouts`, `Audit Logs`), plus Database Engine version and `Last Checked` timestamp.
3. Click **Refresh Status** (or **Retry Connection** on an error banner) to re-query live counts.

---

## 9. Touchscreen Command Wall (`/wall`)

**Available to:** `PlatformAdmin`, `ShiftSupervisor`, `WallDisplay` *(read-only)*

The Shared Touchscreen Wall is designed for 24/7 zero-scroll control-room monitors and automatically refreshes live telemetry every **10 seconds**.

### Top Wall Bar Controls
- **Live Indicator & Title:** Shows a pulsing green dot normally (or pulsing red dot during a Critical alert), the active layout title, live **IST clock**, and live counts (`Cameras online X/Y · showing N`, `Vehicles N`).
- **Site Selector:** Switch between active sites permitted for your account.
- **Manage Layouts** *(`PlatformAdmin` / `ShiftSupervisor` only)*: Opens the Wall Layout Version Manager.
- **Idle Screen** *(`PlatformAdmin` / `ShiftSupervisor` only)*: Immediately puts the wall into Idle Screen mode (disabled whenever an unacknowledged `Critical` alert is active).
- **Sync Wall:** Triggers an immediate manual refresh.
- **Fullscreen** (or press **`F`**): Toggles browser fullscreen mode.
- **Exit Wall Mode / Enter Wall Mode:** Exits or re-enters edge-to-edge kiosk display over the standard sidebar navigation.

### Wall Presets & Interactive Panes
1. **`Mixed` (Default 50/50 Split):**
   - **Left (`Live CCTV`):** Switch between **`1`**, **`4`**, **`9`**, or **`16`** cameras per screen, page through cameras, click **Full Wall** to expand CCTV across the entire wall (`Esc` to return), or tap any camera tile to open Full-Wall single-camera zoom (`←` / `→` to switch cameras, `Esc` to return).
   - **Right (`Vehicle Tracking`):** Live full-height Leaflet map with a floating **Fleet** list in the top-right (`Tap to track`) and a floating vehicle card in the bottom-left (`Tracker ID`, `Load State`, `Dwell Time`, `ETA`). Click **Full Wall** (or press **`M`**) to expand the map across the entire wall (`M` or `Esc` to return).
2. **`CCTV`:** Full-width multi-camera grid.
3. **`Fleet`:** Full-width live vehicle tracking map with floating fleet list and detail card.
4. **`Dispatch`:** Grid of BI / Weighbridge report tiles; tap any tile to open **Sanitized Read-Only Wall Zoom View**.

### Managing, Publishing & Rolling Back Layouts (`PlatformAdmin` / `ShiftSupervisor`)
1. Click **Manage Layouts** to open **Wall Layout Version Manager**.
2. **Publish an Existing Version:** Under **Layout History**, click **Publish** on any unpublished layout version to push it live to all screens viewing that site.
3. **Create a New Version:** Fill in **Layout Name**, **Preset Type** (`Mixed`, `CCTV`, `Fleet`, `Dispatch`), **Idle Screen Timeout (seconds)** (`5` to `3600`, default `60`), optional **Publish immediately**, and optional **Custom Config JSON** (auto-generated if left blank), then click **Save Layout Version**.
4. **Rollback:** Click **Rollback to Previous Version** to atomically restore the previous layout version for the active site.

### Critical Alert Interruption & Brand Idle Screen
- **Automatic Idle Mode:** After the configured **Idle Screen Timeout** (default `60` seconds) with no touch, mouse, or keyboard activity—and provided no modal or camera zoom overlay is open—the wall transitions to the full-screen brand **Idle Screen** playing the Buddy video loop with a compact IST clock pill.
- **Waking from Idle:** Touch the screen, click anywhere, or press any key to immediately resume the live wall.
- **Critical Alert Interruption & Lock:**
  - Whenever an **unacknowledged `Critical` incident** exists for the site (or any active site for global supervisors/admins), the wall **immediately wakes from the Idle Screen**, displays a bright red **`Critical Alert Interruption`** banner at the top (`Acknowledge from signed-in workstation`), and **locks out Idle Mode** until the Critical incident is acknowledged, resolved, or closed from an operator console (`/incidents`, `/my-shift`, or `/supervisor`).
  - *Privacy Rule:* The shared wall never displays case investigation notes, evidence references, or assigned operator names.

---

## 10. Reports & Immutable Audit Trail (`/audit`)

**Available to:** `PlatformAdmin`, `ShiftSupervisor`, `Auditor`

### Operational KPI Summary (6 Cards)
Select a site filter (**All Permitted Sites** or a specific site) and click **Refresh Reports**:
1. **Shift Coverage %:** Percentage of duties on `Active` shifts whose primary engineer is active and holds active role grants.
2. **Handover Accept %:** Percentage of duties on `Active` shifts marked `Accepted`.
3. **Avg Ack (min):** Mean acknowledgement time across acknowledged incidents in scope (`No acks yet` if none).
4. **Avg Resolve (min):** Mean resolution time across resolved incidents in scope (`No resolved cases yet` if none).
5. **Source Uptime %:** Percentage of assets currently in `Online` status.
6. **Overdue Incidents:** Count of open unacknowledged incidents past `AckDueAt` (subtitle also shows total open incidents and stale sources).

### Filtering & Inspecting the Audit Log Viewer
- Audit records are **immutable** and written atomically alongside every login, password change, role grant/revocation, shift/duty mutation, incident transition, CCTV session/health check, GPS fix, wall layout publish/rollback, and admin change.
- **Filters:** Narrow logs by **Action** (e.g., `auth.login`, `incident.resolved`), **Resource Type** (`User`, `Incident`, `Asset`, `ShiftDuty`, `VehicleTrip`, `WallLayout`, etc.), **Search Actor / Resource / JSON**, and **From / To (Local / IST)** date range.
- **Inspect Details:** Click **Inspect JSON** on any row to expand the structured event payload (**Hide JSON** to collapse).
- **Pagination:** Choose **Rows per page** (`10`, `25`, `50`) and navigate with **Previous** / **Next**. *(Note: All reports and audit logs are viewed directly on screen; file exports are not currently provided in the UI.)*

---

## 11. Administrator Guide (`/admin/users`, `/admin/sites-assets`)

Both admin modules are strictly restricted to **`PlatformAdmin`**.

### 11.1 Users & Role Grants (`/admin/users`)
1. **Searching & Filtering Operators:** Search by name or email and filter by **`all`**, **`active`**, or **`inactive`**.
2. **Creating or Editing an Operator:**
   - Click **Create User** (or **Edit** on an operator row).
   - Enter **Full Name**, **Email**, **Initial Password (min 8 chars)** (or **New Password (optional, min 8 chars)** when editing—leaving it blank preserves the existing password; entering a new password revokes all active refresh sessions), and **Account Active**.
   - Click **Create Operator** / **Save Changes**.
3. **Deactivating / Enabling Accounts & Revoking Sessions:**
   - Click **Disable** / **Enable** to toggle account status (you cannot deactivate your own active admin account). Disabling immediately revokes all active refresh sessions.
   - Click **Revoke** (enabled when active sessions > `0`) to invalidate all active refresh tokens for that operator immediately.
4. **Assigning & Removing Effective-Dated Role Grants:**
   - Click **Roles (N)** on a user row.
   - Review **Existing Role Assignments** (`Active` vs `Inactive / Scheduled`) and click **Remove** to revoke a grant.
   - Under **Add New Effective-Dated Role Grant**, select **Role**, **Site Scope** (`Global (All Active Sites)` or a specific site), optional **Asset Scope** label, **Effective From**, and optional **Effective To** (`> Effective From`), then click **Assign Role Grant**.
5. **Previewing Effective Access:**
   - Click **Access** on any user row to view **Effective Access Preview** (`Admin Panel`, `Shift Supervision`, `CCTV Footage Export` separation-of-duties notice, `Accessible Active Sites`, and `Asset Scopes`).

### 11.2 Sites & Operational Assets (`/admin/sites-assets`)

#### Managing Sites (`Sites` Tab)
1. Click **Add Site** (or **Edit** on a site card).
2. Enter **Site Name**, **Site Type** (`Office`, `Stockyard`, `Plant`), **Location**, and **Site Active** checkbox.
3. Click **Create Site** / **Save Site**, or click **Deactivate** / **Activate** on a site card. *(Sites are deactivated rather than hard-deleted to preserve historical incidents, shifts, and logs.)*

#### Managing Assets & Live Camera RTSP Sync (`Assets` Tab)
1. Filter assets by **Search name, source ID, owner...**, **Site**, **Asset Type** (`Recorder`, `CCTV_Channel`, `Vehicle`, `Dashboard_Report`), and **Status** (`Online`, `Degraded`, `Offline`, `Maintenance`).
   - *Tip:* The Site dropdown in the Assets tab uses the currently loaded sites list; clear any search/type filter on the **Sites** tab if you expect a site that is not appearing.
2. **Registering or Editing an Asset:**
   - Click **Register Asset** (or **Edit** on an asset row).
   - Select **Site**, **Asset Type**, **Asset Name**, **Source Identifier** (must be unique per site, e.g., `DAHUA-CH-17` or `GPS-VIZ-004`), **Business Owner**, **Support Contact**, and **Status**.
   - **Camera RTSP Configuration (`CCTV_Channel` only):**
     - Enter **Camera RTSP Source URL** starting with `rtsp://` or `rtsps://` (sub-streams are recommended for smooth `9`- and `16`-tile grids).
     - Credentials inside RTSP URLs are masked in the asset table display.
     - Saving a `CCTV_Channel` with status **`Online`** or **`Degraded`** automatically registers/updates its stream path on the MediaMTX gateway; setting it to **`Offline`** or **`Maintenance`** automatically removes its active stream path.
3. **Toggling Status or Deleting an Asset:**
   - Click **Mark Offline** / **Mark Online** for quick status updates (triggers camera stream sync automatically).
   - Click **Delete** and confirm in **Delete Operational Asset** to permanently remove an asset. Linked historical vehicle trips and incidents retain their records with the asset link cleared, and any `CCTV_Channel` stream path is removed from the media gateway.

---

## 12. Troubleshooting & Quick FAQ for Operators

| Issue / Symptom | Cause | Exact Resolution Steps |
| :--- | :--- | :--- |
| **Cannot click `Idle Screen` on `/wall`, or Idle Screen keeps waking up immediately** | An unacknowledged **`Critical`** incident is active in scope. By safety rule, Critical alerts interrupt and lock out Idle Mode. | Open `/incidents`, `/my-shift`, or `/supervisor` from a signed-in workstation, inspect the `Critical` alert shown in the red banner, and click **Acknowledge Alert** (or resolve/close it). |
| **CCTV tile stays on `Connecting…`, `Reconnecting…`, or `Media Gateway Awaiting Stream`** | Camera asset has no RTSP URL (and no server fallback template), is marked `Offline`/`Maintenance`, or the media gateway cannot reach the camera network/stream. | 1. Ask a `PlatformAdmin` to check `/admin/sites-assets` (`Assets` tab) and confirm the `CCTV_Channel` is `Online` and has a valid `rtsp://` or `rtsps://` URL.<br>2. Check `/cctv` or `/health` for stale recorder/channel heartbeats.<br>3. If an engineer changed status from `Offline` back to `Online` via `/cctv` Health Check or `/health` Retry, have `PlatformAdmin` toggle/save the asset in `/admin/sites-assets` to force a gateway path sync. |
| **`My Shift` shows *"No active shift duties assigned right now."* even though I am on duty** | You are not assigned as **Primary Engineer** on an `Active` (or upcoming `Scheduled`) shift, you are only listed as Backup, or your duty was transferred via Cover Transfer. | Ask a `ShiftSupervisor` to check `/shifts`, confirm the shift status is `Active` (not `Completed`/`Cancelled`), and verify you are assigned as **Primary Engineer** on the duty row. |
| **A site, camera, truck, or report is missing from my screen** | Your account is site-scoped (not global), your role grant's `Effective From` / `Effective To` window is not currently active, or the site is inactive. | Ask a `PlatformAdmin` to open `/admin/users` → **Roles** / **Access** (**Effective Access Preview**) to verify your active site grants and effective dates. |
| **Cannot click `Close Case` on a `Critical` incident (`Supervisor Closure Review Required`)** | Policy requires two-person/supervisor oversight before closing `Critical` cases. | After marking the case **Resolved** with a resolution summary, notify your **`ShiftSupervisor`** or **`PlatformAdmin`** to click **Review & Close (Supervisor)** → **Approve & Close Critical Case**. |
| **GPS fix submission shows `Late Fix Ignored`** | The **Observed At** timestamp entered is older than the trip's already-recorded `Last GPS Fix` (`TRIP-04` late-GPS protection). | Check the **Stored Last Fix** timestamp shown in the `Log GPS Fix` subtitle and submit only coordinates observed at or after that time. |
| **Signed out unexpectedly or `HTTP 401` / session expired** | Your browser tab closed, a `PlatformAdmin` revoked your sessions or deactivated your account, you changed your password on another workstation, or your 7-day refresh session expired. | Sign back in at `/login`. If your account shows deactivated, contact your `PlatformAdmin`. |
| **API or DB badge shows `Offline` or `Database Unreachable`** | Backend API or PostgreSQL service is temporarily unreachable or restarting. | Click **Refresh** in the top bar (or **Retry Connection** on `/status`). If it remains offline, escalate to IT / `PlatformAdmin`. |
