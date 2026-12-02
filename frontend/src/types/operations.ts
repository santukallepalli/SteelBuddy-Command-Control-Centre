import type { AssetStatus, SiteType } from './admin';

export type LoadStatus = 'Loaded' | 'Empty' | 'Unknown';

export interface OperationsSiteOption {
  id: string;
  name: string;
  siteType: SiteType;
}

// =============================================================================
// CCTV Management
// =============================================================================

export interface CctvRecorder {
  id: string;
  siteId: string;
  siteName: string;
  name: string;
  sourceIdentifier: string;
  status: AssetStatus;
  lastHeartbeat: string | null;
  lastValidDataAt: string | null;
  heartbeatAgeMinutes: number | null;
  isStale: boolean;
  ownerName: string;
  supportContact: string;
}

export interface CctvChannel {
  id: string;
  siteId: string;
  siteName: string;
  name: string;
  sourceIdentifier: string;
  linkedRecorderName: string | null;
  linkedRecorderIdentifier: string | null;
  status: AssetStatus;
  lastHeartbeat: string | null;
  lastValidDataAt: string | null;
  heartbeatAgeMinutes: number | null;
  isStale: boolean;
  ownerName: string;
  supportContact: string;
  gatewayStatus: string;
  whepUrl: string | null;
}

export interface CctvSummary {
  totalChannels: number;
  onlineChannels: number;
  degradedOrOfflineChannels: number;
  staleChannels: number;
  recorderCount: number;
}

export interface CctvChannelsResponse {
  evaluatedAtUtc: string;
  staleThresholdMinutes: number;
  sites: OperationsSiteOption[];
  summary: CctvSummary;
  recorders: CctvRecorder[];
  channels: CctvChannel[];
}

export interface CctvStreamSession {
  sessionId: string;
  channelId: string;
  siteId: string;
  siteName: string;
  channelName: string;
  sourceIdentifier: string;
  channelStatus: AssetStatus;
  gatewayStatus: string;
  whepUrl: string | null;
  message: string;
  issuedAt: string;
  expiresAt: string;
}

export interface CctvHealthCheckPayload {
  status?: AssetStatus | null;
  note?: string | null;
}

// =============================================================================
// Fleet GPS Monitoring
// =============================================================================

export interface FleetVehicleAssetOption {
  id: string;
  siteId: string;
  name: string;
  sourceIdentifier: string;
  status: AssetStatus;
}

export interface FleetTrip {
  id: string;
  assetId: string | null;
  assetName: string | null;
  assetStatus: AssetStatus | null;
  siteId: string;
  siteName: string;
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
}

export interface FleetSummary {
  totalTrips: number;
  loadedCount: number;
  emptyCount: number;
  unknownLoadCount: number;
  staleTrackersCount: number;
}

export interface FleetTripsResponse {
  evaluatedAtUtc: string;
  staleThresholdMinutes: number;
  sites: OperationsSiteOption[];
  vehicleAssets: FleetVehicleAssetOption[];
  summary: FleetSummary;
  trips: FleetTrip[];
}

export interface CreateFleetTripPayload {
  siteId: string;
  assetId: string | null;
  vehicleNumber: string;
  trackerId: string;
  tripReference: string;
  loadStatus: LoadStatus;
  eta: string | null;
  dwellMinutes: number;
  lastLat?: number | null;
  lastLng?: number | null;
  lastGpsAt?: string | null;
}

export interface UpdateFleetTripPayload {
  siteId?: string;
  assetId?: string | null;
  clearAssetLink?: boolean;
  vehicleNumber?: string;
  trackerId?: string;
  tripReference?: string;
  loadStatus?: LoadStatus;
  eta?: string | null;
  clearEta?: boolean;
  dwellMinutes?: number;
}

export interface RecordGpsFixPayload {
  lat: number;
  lng: number;
  observedAt?: string | null;
  loadStatus?: LoadStatus | null;
  dwellMinutes?: number | null;
}

export interface GpsFixResult {
  trip: FleetTrip;
  ignoredAsLateFix: boolean;
  reason: string | null;
}

// =============================================================================
// Application Dashboards Catalogue
// =============================================================================

export interface DashboardReport {
  id: string;
  siteId: string;
  siteName: string;
  name: string;
  sourceIdentifier: string;
  ownerName: string;
  supportContact: string;
  status: AssetStatus;
  lastHeartbeat: string | null;
  lastValidDataAt: string | null;
  dataAgeMinutes: number | null;
  isStale: boolean;
}

export interface DashboardsSummary {
  totalReports: number;
  onlineReports: number;
  degradedOrOfflineReports: number;
  staleReports: number;
}

export interface DashboardsCatalogueResponse {
  evaluatedAtUtc: string;
  staleThresholdMinutes: number;
  sites: OperationsSiteOption[];
  summary: DashboardsSummary;
  reports: DashboardReport[];
}

export interface DashboardRefreshCheckPayload {
  status?: AssetStatus | null;
  note?: string | null;
}
