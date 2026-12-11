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

export type Way4TrackStatus = 'MOVING' | 'IDLE' | 'STOP' | 'OFFLINE' | 'UNKNOWN';
export type Way4TrackProviderStatus = 'ok' | 'degraded' | 'unconfigured';

export interface Way4TrackFuelSensor {
  portName: string;
  value: number | null;
}

export interface Way4TrackVehicle {
  vehicleNo: string;
  vehicleName: string | null;
  vehicleType: string | null;
  deviceModel: string | null;
  imei: string;
  company: string | null;
  branch: string | null;
  latitude: number | null;
  longitude: number | null;
  speedKmh: number | null;
  headingDegrees: number | null;
  altitudeMeters: number | null;
  rawStatus: string | null;
  normalizedStatus: Way4TrackStatus;
  ignitionOn: boolean | null;
  ignitionState: string | null;
  powerOn: boolean | null;
  powerState: string | null;
  gpsFixOn: boolean | null;
  gpsState: string | null;
  satelliteCount: number | null;
  gpsHdop: string | null;
  course: string | null;
  heartbeat: string | null;
  odometerKm: number | null;
  canOdometerMeters: number | null;
  externalVoltage: number | null;
  batteryPercentage: number | null;
  fuelLevel: number | null;
  fuelSensors: Way4TrackFuelSensor[];
  location: string | null;
  poi: string | null;
  acState: string | null;
  temperature: string | null;
  humidity: string | null;
  driverName: string | null;
  immobilizeState: string | null;
  sosState: string | null;
  elock: string | null;
  vin: string | null;
  ibuttonRfid: string | null;
  gpsActualTimeUtc: string | null;
  deviceDatetimeUtc: string | null;
  signalAgeMinutes: number | null;
  isStale: boolean;
  matchedTripId: string | null;
  matchedAssetId: string | null;
  matchedSiteId: string | null;
  matchedSiteName: string | null;
  tripReference: string | null;
  loadStatus: LoadStatus | null;
}

export interface Way4TrackLiveSummary {
  totalVehicles: number;
  movingCount: number;
  idleCount: number;
  stoppedCount: number;
  offlineCount: number;
  staleCount: number;
  ignitionOnCount: number;
}

export interface LiveFleetResponse {
  evaluatedAtUtc: string;
  lastSyncedAtUtc: string | null;
  staleThresholdMinutes: number;
  pollIntervalSeconds: number;
  providerStatus: Way4TrackProviderStatus;
  lastError: string | null;
  vehicleCount: number;
  summary: Way4TrackLiveSummary;
  vehicles: Way4TrackVehicle[];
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
