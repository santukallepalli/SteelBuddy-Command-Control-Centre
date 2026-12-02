-- =============================================================================
-- Buddy Command Control Centre — Visakhapatnam Pilot Seed Data
-- =============================================================================
-- Standalone & idempotent seed script (ON CONFLICT DO NOTHING).
-- Run manually AFTER applying EF Core migrations (`dotnet ef database update`).
-- Password hashes are generated with ASP.NET Core Identity PasswordHasher<User>
-- (PBKDF2) for local pilot testing (see database/README.md).
-- =============================================================================

BEGIN;

-- 1. Sites (2 Vizag Pilot Sites)
INSERT INTO sites (id, name, site_type, location, is_active, created_at)
VALUES
    ('11111111-1111-1111-1111-111111111001', 'Vizag Corporate Office', 'Office', 'Visakhapatnam, Andhra Pradesh, India', TRUE, '2026-11-27T00:00:00Z'),
    ('11111111-1111-1111-1111-111111111002', 'Vizag Stockyard', 'Stockyard', 'Visakhapatnam Port Logistics Yard, Andhra Pradesh, India', TRUE, '2026-11-27T00:00:00Z')
ON CONFLICT DO NOTHING;

-- 2. Roles (All 8 RBAC Roles)
INSERT INTO roles (id, name)
VALUES
    ('22222222-2222-2222-2222-222222222001', 'PlatformAdmin'),
    ('22222222-2222-2222-2222-222222222002', 'ShiftSupervisor'),
    ('22222222-2222-2222-2222-222222222003', 'CctvEngineer'),
    ('22222222-2222-2222-2222-222222222004', 'FleetEngineer'),
    ('22222222-2222-2222-2222-222222222005', 'DashboardEngineer'),
    ('22222222-2222-2222-2222-222222222006', 'IntegrationSupport'),
    ('22222222-2222-2222-2222-222222222007', 'Auditor'),
    ('22222222-2222-2222-2222-222222222008', 'WallDisplay')
ON CONFLICT DO NOTHING;

-- 3. Users (Sample Pilot Users with PBKDF2 PasswordHasher hashes)
INSERT INTO users (id, full_name, email, password_hash, is_active, created_at)
VALUES
    ('33333333-3333-3333-3333-333333333001', 'Platform Admin', 'admin.vizag@steelbuddy.local', 'AQAAAAIAAYagAAAAENc74zPazOK9W/MsImuNefnR13CFDQp0AX3P7uybLNfCE+Cz18atgPtXvfpRFCwYaw==', TRUE, '2026-11-27T00:00:00Z'),
    ('33333333-3333-3333-3333-333333333002', 'Shift Supervisor', 'supervisor.vizag@steelbuddy.local', 'AQAAAAIAAYagAAAAEEXSwK3EJUyI/B9NYpZ/FhUArgyBiu9JZd7eH1ag1VPGMGBU/As1NRPQRfnmRcyWiA==', TRUE, '2026-11-27T00:00:00Z'),
    ('33333333-3333-3333-3333-333333333003', 'Meera Nair', 'meera.nair@steelbuddy.local', 'AQAAAAIAAYagAAAAEFsOYPs+pkvThqa37waccCJuw0OUf7tfiA9FdY14X854i2p7nlgNkDUDj6RkP6U1rQ==', TRUE, '2026-11-27T00:00:00Z'),
    ('33333333-3333-3333-3333-333333333004', 'Kavya Reddy', 'kavya.reddy@steelbuddy.local', 'AQAAAAIAAYagAAAAEGi3rNmVyUnhp36QlpSK0ZYoFBa5mJTwFooGv9tM794nEjpOdY0cD7auZiLpeaewcQ==', TRUE, '2026-11-27T00:00:00Z'),
    ('33333333-3333-3333-3333-333333333005', 'Arjun Verma', 'arjun.verma@steelbuddy.local', 'AQAAAAIAAYagAAAAEG/Y2EAxgdo9DFIyLNEjRatfLzXyhfcwGC44yBJfV1+Ot99vX7P3N13VkR/edHZIUw==', TRUE, '2026-11-27T00:00:00Z'),
    ('33333333-3333-3333-3333-333333333006', 'Wall Display', 'wall.vizag@steelbuddy.local', 'AQAAAAIAAYagAAAAEHDeUF8jBWCmcZT7K+6isNtFU0OtjsJQo2GaE33G3u9ksFwb95L412n828CgrEkMVg==', TRUE, '2026-11-27T00:00:00Z')
ON CONFLICT DO NOTHING;

-- 4. User Role Mappings
INSERT INTO user_roles (id, user_id, role_id, site_id, asset_scope, effective_from, effective_to)
VALUES
    ('34444444-4444-4444-4444-444444444001', '33333333-3333-3333-3333-333333333001', '22222222-2222-2222-2222-222222222001', NULL, 'Global-All', '2026-11-27T00:00:00Z', NULL),
    ('34444444-4444-4444-4444-444444444002', '33333333-3333-3333-3333-333333333002', '22222222-2222-2222-2222-222222222002', '11111111-1111-1111-1111-111111111001', 'All-Site-Operations', '2026-11-27T00:00:00Z', NULL),
    ('34444444-4444-4444-4444-444444444003', '33333333-3333-3333-3333-333333333002', '22222222-2222-2222-2222-222222222002', '11111111-1111-1111-1111-111111111002', 'All-Site-Operations', '2026-11-27T00:00:00Z', NULL),
    ('34444444-4444-4444-4444-444444444004', '33333333-3333-3333-3333-333333333003', '22222222-2222-2222-2222-222222222003', '11111111-1111-1111-1111-111111111001', 'Dahua-CCTV-16CH', '2026-11-27T00:00:00Z', NULL),
    ('34444444-4444-4444-4444-444444444005', '33333333-3333-3333-3333-333333333004', '22222222-2222-2222-2222-222222222004', '11111111-1111-1111-1111-111111111002', 'Vizag-Fleet-GPS', '2026-11-27T00:00:00Z', NULL),
    ('34444444-4444-4444-4444-444444444006', '33333333-3333-3333-3333-333333333005', '22222222-2222-2222-2222-222222222005', '11111111-1111-1111-1111-111111111001', 'Dispatch-Weighbridge-BI', '2026-11-27T00:00:00Z', NULL),
    ('34444444-4444-4444-4444-444444444007', '33333333-3333-3333-3333-333333333006', '22222222-2222-2222-2222-222222222008', '11111111-1111-1111-1111-111111111001', 'Operations-Touchscreen-Wall', '2026-11-27T00:00:00Z', NULL)
ON CONFLICT DO NOTHING;

-- 5. Assets: 1 Office DVR Recorder + 16 Dahua CCTV Channels + 3 Fleet Vehicles + 1 Dispatch Report
INSERT INTO assets (id, site_id, asset_type, name, source_identifier, owner_name, support_contact, status, last_heartbeat, last_valid_data_at)
VALUES
    -- Office DVR Recorder
    ('44444444-4444-4444-4444-444444444000', '11111111-1111-1111-1111-111111111001', 'Recorder', 'Vizag Office Dahua DVR-01', 'DVR-VIZAG-OFFICE-01', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),

    -- 16 Dahua CCTV Channels (Vizag Corporate Office)
    ('44444444-4444-4444-4444-444444444001', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-01 Main Gate Entry', 'DAHUA-CH-01', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),
    ('44444444-4444-4444-4444-444444444002', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-02 Main Gate Exit', 'DAHUA-CH-02', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),
    ('44444444-4444-4444-4444-444444444003', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-03 Reception Lobby', 'DAHUA-CH-03', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),
    ('44444444-4444-4444-4444-444444444004', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-04 Dispatch Desk North', 'DAHUA-CH-04', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),
    ('44444444-4444-4444-4444-444444444005', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-05 Dispatch Desk South', 'DAHUA-CH-05', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),
    ('44444444-4444-4444-4444-444444444006', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-06 Server Room Door', 'DAHUA-CH-06', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),
    ('44444444-4444-4444-4444-444444444007', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-07 Parking Bay East', 'DAHUA-CH-07', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),
    ('44444444-4444-4444-4444-444444444008', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-08 Parking Bay West', 'DAHUA-CH-08', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),
    ('44444444-4444-4444-4444-444444444009', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-09 Accounts Corridor', 'DAHUA-CH-09', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),
    ('44444444-4444-4444-4444-444444444010', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-10 Operations Control Room', 'DAHUA-CH-10', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),
    ('44444444-4444-4444-4444-444444444011', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-11 Logistics Annex', 'DAHUA-CH-11', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),
    ('44444444-4444-4444-4444-444444444012', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-12 Weighbridge Link Cam', 'DAHUA-CH-12', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Offline', '2026-11-27T03:40:00Z', '2026-11-27T03:40:00Z'),
    ('44444444-4444-4444-4444-444444444013', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-13 Perimeter North', 'DAHUA-CH-13', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),
    ('44444444-4444-4444-4444-444444444014', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-14 Perimeter South', 'DAHUA-CH-14', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),
    ('44444444-4444-4444-4444-444444444015', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-15 Conference Floor', 'DAHUA-CH-15', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),
    ('44444444-4444-4444-4444-444444444016', '11111111-1111-1111-1111-111111111001', 'CCTV_Channel', 'CH-16 Basement Backup UPS', 'DAHUA-CH-16', 'Meera Nair', 'cctv-support@steelbuddy.local', 'Online', '2026-11-27T04:15:00Z', '2026-11-27T04:15:00Z'),

    -- Fleet Vehicles (Vizag Stockyard)
    ('44444444-4444-4444-4444-444444444101', '11111111-1111-1111-1111-111111111002', 'Vehicle', 'Trailer AP39TK4412 (TMT Coils)', 'GPS-VIZ-001', 'Kavya Reddy', 'fleet-ops@steelbuddy.local', 'Online', '2026-11-27T04:14:30Z', '2026-11-27T04:14:30Z'),
    ('44444444-4444-4444-4444-444444444102', '11111111-1111-1111-1111-111111111002', 'Vehicle', 'Tipper AP39TK7821 (Billets)', 'GPS-VIZ-002', 'Kavya Reddy', 'fleet-ops@steelbuddy.local', 'Online', '2026-11-27T04:14:00Z', '2026-11-27T04:14:00Z'),
    ('44444444-4444-4444-4444-444444444103', '11111111-1111-1111-1111-111111111002', 'Vehicle', 'Flatbed AP39TK9054 (HR Plates)', 'GPS-VIZ-003', 'Kavya Reddy', 'fleet-ops@steelbuddy.local', 'Degraded', '2026-11-27T04:01:00Z', '2026-11-27T04:01:00Z'),

    -- Dispatch Dashboard Report
    ('44444444-4444-4444-4444-444444444201', '11111111-1111-1111-1111-111111111001', 'Dashboard_Report', 'Vizag Daily Dispatch & Weighbridge Summary', 'RPT-VIZAG-DISPATCH-01', 'Arjun Verma', 'bi-support@steelbuddy.local', 'Degraded', '2026-11-27T04:10:00Z', '2026-11-27T03:52:00Z')
ON CONFLICT DO NOTHING;

-- 6. Vehicles & Active Trips
INSERT INTO vehicles_trips (id, asset_id, vehicle_number, tracker_id, trip_reference, site_id, last_lat, last_lng, last_gps_at, load_status, eta, dwell_minutes)
VALUES
    ('55555555-5555-5555-5555-555555555001', '44444444-4444-4444-4444-444444444101', 'AP39TK4412', 'GPS-VIZ-001', 'TRIP-VIZ-20261127-01', '11111111-1111-1111-1111-111111111002', 17.686815, 83.218482, '2026-11-27T04:14:30Z', 'Loaded', '2026-11-27T06:00:00Z', 18),
    ('55555555-5555-5555-5555-555555555002', '44444444-4444-4444-4444-444444444102', 'AP39TK7821', 'GPS-VIZ-002', 'TRIP-VIZ-20261127-02', '11111111-1111-1111-1111-111111111002', 17.691240, 83.214910, '2026-11-27T04:14:00Z', 'Empty', '2026-11-27T05:15:00Z', 42),
    ('55555555-5555-5555-5555-555555555003', '44444444-4444-4444-4444-444444444103', 'AP39TK9054', 'GPS-VIZ-003', 'TRIP-VIZ-20261127-03', '11111111-1111-1111-1111-111111111002', 17.682950, 83.222110, '2026-11-27T04:01:00Z', 'Loaded', '2026-11-27T07:30:00Z', 7)
ON CONFLICT DO NOTHING;

-- 7. Shifts (1 Day Shift: 06:00-14:00 IST = 00:30-08:30 UTC)
INSERT INTO shifts (id, site_id, name, start_time, end_time, status, created_at)
VALUES
    ('66666666-6666-6666-6666-666666666001', '11111111-1111-1111-1111-111111111001', 'Day Shift (06:00-14:00 IST)', '2026-11-27T00:30:00Z', '2026-11-27T08:30:00Z', 'Active', '2026-11-27T00:00:00Z')
ON CONFLICT DO NOTHING;

-- 8. Shift Duties (Primary & Backup Engineers)
INSERT INTO shift_duties (id, shift_id, duty_type, asset_group_name, primary_user_id, backup_user_id, handover_status, accepted_at)
VALUES
    ('77777777-7777-7777-7777-777777777001', '66666666-6666-6666-6666-666666666001', 'CCTV', 'Vizag Office Dahua 16-Channel Grid', '33333333-3333-3333-3333-333333333003', '33333333-3333-3333-3333-333333333002', 'Accepted', '2026-11-27T00:32:00Z'),
    ('77777777-7777-7777-7777-777777777002', '66666666-6666-6666-6666-666666666001', 'Fleet', 'Vizag Stockyard Steel Haulage Fleet', '33333333-3333-3333-3333-333333333004', '33333333-3333-3333-3333-333333333005', 'Accepted', '2026-11-27T00:34:00Z'),
    ('77777777-7777-7777-7777-777777777003', '66666666-6666-6666-6666-666666666001', 'Dashboard', 'Weighbridge & Dispatch BI Reports', '33333333-3333-3333-3333-333333333005', '33333333-3333-3333-3333-333333333003', 'Pending', NULL)
ON CONFLICT DO NOTHING;

-- 9. Incidents (1 Critical Unacknowledged, 1 Medium Investigating)
INSERT INTO incidents (id, site_id, asset_id, title, severity, status, assigned_user_id, ack_due_at, acknowledged_at, resolved_at, next_action, created_at)
VALUES
    ('88888888-8888-8888-8888-888888888001', '11111111-1111-1111-1111-111111111001', '44444444-4444-4444-4444-444444444012', 'Dahua CH-12 Weighbridge Link Camera Offline', 'Critical', 'Open', '33333333-3333-3333-3333-333333333003', '2026-11-27T04:20:00Z', NULL, NULL, 'Verify PoE switch port 12 and Dahua DVR-01 channel binding', '2026-11-27T04:05:00Z'),
    ('88888888-8888-8888-8888-888888888002', '11111111-1111-1111-1111-111111111001', '44444444-4444-4444-4444-444444444201', 'Dispatch Weighbridge Sync Lag Exceeding 15 Minutes', 'Medium', 'Investigating', '33333333-3333-3333-3333-333333333005', '2026-11-27T04:15:00Z', '2026-11-27T04:02:00Z', NULL, 'Inspect ERP weighbridge batch connector queue', '2026-11-27T03:55:00Z')
ON CONFLICT DO NOTHING;

-- 9b. Incident Events (Append-only initial timelines for seeded incidents)
INSERT INTO incident_events (id, incident_id, actor_user_id, event_type, message, evidence_ref, created_at)
VALUES
    ('89999999-9999-9999-9999-999999999001', '88888888-8888-8888-8888-888888888001', '33333333-3333-3333-3333-333333333002', 'Created', 'Camera stream heartbeat lost on Dahua CH-12 Weighbridge Link. Routed to on-duty CCTV Engineer.', 'DVR-VIZAG-OFFICE-01/CH-12', '2026-11-27T04:05:00Z'),
    ('89999999-9999-9999-9999-999999999002', '88888888-8888-8888-8888-888888888002', '33333333-3333-3333-3333-333333333005', 'Created', 'Weighbridge batch sync lag exceeded 15-minute threshold for Vizag Daily Dispatch Summary.', 'RPT-VIZAG-DISPATCH-01', '2026-11-27T03:55:00Z'),
    ('89999999-9999-9999-9999-999999999003', '88888888-8888-8888-8888-888888888002', '33333333-3333-3333-3333-333333333005', 'Acknowledged', 'Acknowledged dispatch lag alert and started inspecting ERP batch connector queue.', NULL, '2026-11-27T04:02:00Z')
ON CONFLICT DO NOTHING;

-- 10. Wall Layouts (1 Published Mixed Operations Layout)
INSERT INTO wall_layouts (id, site_id, name, layout_type, config_json, version, is_published, idle_timeout_seconds, updated_by, updated_at)
VALUES
    (
        '99999999-9999-9999-9999-999999999001',
        '11111111-1111-1111-1111-111111111001',
        'Vizag Pilot Mixed Operations Wall',
        'Mixed',
        '{"gridColumns":12,"idleCycleSeconds":60,"panels":[{"id":"cctv-wall","type":"CCTV","title":"Vizag Office 16-CH Dahua Wall","span":6,"source":"DVR-VIZAG-OFFICE-01"},{"id":"fleet-map","type":"Fleet","title":"Vizag Stockyard Truck Telemetry","span":3},{"id":"dispatch-kpi","type":"Dispatch","title":"Weighbridge & Dispatch Live Summary","span":3,"assetCode":"RPT-VIZAG-DISPATCH-01"}]}'::jsonb,
        1,
        TRUE,
        60,
        '33333333-3333-3333-3333-333333333001',
        '2026-11-27T00:00:00Z'
    )
ON CONFLICT DO NOTHING;

-- 11. Audit Logs (Initial Seed Audit Record)
INSERT INTO audit_logs (id, user_id, action, resource_type, resource_id, details_json, created_at)
VALUES
    (
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaa001',
        '33333333-3333-3333-3333-333333333001',
        'PILOT_SEED_APPLIED',
        'System',
        'vizag-pilot',
        '{"siteCount":2,"roleCount":8,"userCount":6,"cctvChannelCount":16,"vehicleCount":3,"incidentCount":2}'::jsonb,
        '2026-11-27T00:00:00Z'
    )
ON CONFLICT DO NOTHING;

COMMIT;
