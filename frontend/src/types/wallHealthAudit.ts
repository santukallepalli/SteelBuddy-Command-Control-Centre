import type { AssetStatus, AssetType, SiteType } from './admin';
import type { LoadStatus, OperationsSiteOption, Way4TrackProviderStatus } from './operations';
import type { IncidentSeverity, IncidentStatus } from './shifts';

export type WallLayoutType = 'CCTV' | 'Fleet' | 'Dispatch' | 'Mixed';

// =============================================================================
// Shared Touchscreen Wall & Versioning
// =============================================================================

export interface WallSiteOption {
  id: string;
  name: string;
  siteType: SiteType;
}

export interface WallLayoutRecord {
  id: string;
  siteId: string;
  siteName: string;
  name: string;
  layoutType: WallLayoutType;
  configJson: string;
  version: number;
  isPublished: boolean;
  idleTimeoutSeconds: number;
  updatedBy: string | null;
  updatedByName: string | null;
  updatedAt: string;
}

export interface WallCctvTile {
  id: string;
  name: string;
  sourceIdentifier: string;
  status: AssetStatus;
  lastHeartbeat: string | null;
  heartbeatAgeMinutes: number | null;
  isStale: boolean;
  gatewayStatus: string;
  whepUrl: string | null;
}

export interface WallFleetTile {
  id: string;
  vehicleNumber: string;
  trackerId: string;
  tripReference: string;
  lastLat: number | null;
  lastLng: number | null;
  lastGpsAt: string | null;
  signalAgeMinutes: number | null;
  isStale: boolean;
  loadStatus: LoadStatus;
  eta: string | null;
  dwellMinutes: number;
  telemetryStatus?: string | null;
  speedKmh?: number | null;
  headingDegrees?: number | null;
  ignitionOn?: boolean | null;
  powerOn?: boolean | null;
  fuelLevel?: number | null;
  odometerKm?: number | null;
  externalVoltage?: number | null;
  location?: string | null;
  vehicleType?: string | null;
  deviceModel?: string | null;
  satelliteCount?: number | null;
  gpsFixOn?: boolean | null;
}

export interface WallDashboardTile {
  id: string;
  name: string;
  sourceIdentifier: string;
  status: AssetStatus;
  lastValidDataAt: string | null;
  dataAgeMinutes: number | null;
  isStale: boolean;
}

export interface WallCriticalAlert {
  id: string;
  siteId: string;
  siteName: string;
  assetId: string | null;
  assetName: string | null;
  assetSourceIdentifier: string | null;
  title: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  ackDueAt: string | null;
  createdAt: string;
  isOverdueAck: boolean;
}

export interface WallState {
  evaluatedAtUtc: string;
  staleThresholdMinutes: number;
  selectedSiteId: string | null;
  selectedSiteName: string | null;
  sites: WallSiteOption[];
  hasPublishedLayout: boolean;
  publishedLayout: WallLayoutRecord | null;
  cctvTiles: WallCctvTile[];
  fleetTiles: WallFleetTile[];
  dashboardTiles: WallDashboardTile[];
  criticalAlerts: WallCriticalAlert[];
  fleetProviderStatus?: Way4TrackProviderStatus;
  fleetLastSyncedAtUtc?: string | null;
}

export interface CreateWallLayoutPayload {
  siteId: string;
  name: string;
  layoutType: WallLayoutType;
  configJson?: string | null;
  idleTimeoutSeconds: number;
  publishImmediately: boolean;
}

export interface WallRollbackResult {
  publishedLayout: WallLayoutRecord;
  replacedLayout: WallLayoutRecord | null;
  message: string;
}

// =============================================================================
// Integrations & Source Health
// =============================================================================

export interface IntegrationSourceHealth {
  id: string;
  siteId: string;
  siteName: string;
  assetType: AssetType;
  name: string;
  sourceIdentifier: string;
  status: AssetStatus;
  lastHeartbeat: string | null;
  lastValidDataAt: string | null;
  heartbeatAgeMinutes: number | null;
  dataAgeMinutes: number | null;
  isStale: boolean;
  ownerName: string;
  supportContact: string;
}

export interface HealthSummary {
  totalSources: number;
  onlineSources: number;
  degradedOrOfflineSources: number;
  staleSources: number;
}

export interface HealthSourcesResponse {
  evaluatedAtUtc: string;
  staleThresholdMinutes: number;
  sites: OperationsSiteOption[];
  summary: HealthSummary;
  sources: IntegrationSourceHealth[];
}

export interface RetrySourceHealthResult {
  source: IntegrationSourceHealth;
  retriedByName: string;
  retriedByEmail: string;
  retriedAtUtc: string;
}

// =============================================================================
// Reports & Audit Log Viewer
// =============================================================================

export interface OperationsReportKpis {
  activeShifts: number;
  totalDutiesInScope: number;
  coveredDuties: number;
  shiftCoveragePercent: number;
  acceptedHandovers: number;
  handoverAcceptancePercent: number;
  avgAckMinutes: number | null;
  avgResolutionMinutes: number | null;
  totalIncidents: number;
  openIncidents: number;
  overdueIncidents: number;
  totalSources: number;
  onlineSources: number;
  sourceUptimePercent: number;
  staleSources: number;
}

export interface OperationsReportResponse {
  evaluatedAtUtc: string;
  staleThresholdMinutes: number;
  siteId: string | null;
  siteScopeLabel: string;
  sites: OperationsSiteOption[];
  kpis: OperationsReportKpis;
}

export interface AuditLogItem {
  id: string;
  userId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  detailsJson: string;
  createdAt: string;
}

export interface PagedAuditLogsResponse {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  filters: {
    actions: string[];
    resourceTypes: string[];
  };
  items: AuditLogItem[];
}
