import { apiClient } from './client';
import type { AssetStatus } from '../types/admin';
import type {
  CctvChannel,
  CctvChannelsResponse,
  CctvHealthCheckPayload,
  CctvStreamSession,
  CreateFleetTripPayload,
  DashboardRefreshCheckPayload,
  DashboardReport,
  DashboardsCatalogueResponse,
  FleetTrip,
  FleetTripsResponse,
  GpsFixResult,
  LiveFleetResponse,
  LoadStatus,
  RecordGpsFixPayload,
  UpdateFleetTripPayload,
} from '../types/operations';

export async function getCctvChannels(params?: {
  siteId?: string;
  status?: AssetStatus | '';
  search?: string;
}): Promise<CctvChannelsResponse> {
  const response = await apiClient.get<CctvChannelsResponse>('/api/v1/cctv/channels', {
    params: {
      siteId: params?.siteId || undefined,
      status: params?.status || undefined,
      search: params?.search?.trim() || undefined,
    },
  });
  return response.data;
}

export async function requestCctvStreamSession(channelId: string): Promise<CctvStreamSession> {
  const response = await apiClient.post<CctvStreamSession>(
    `/api/v1/cctv/channels/${channelId}/stream-session`
  );
  return response.data;
}

export async function runCctvHealthCheck(
  channelId: string,
  payload?: CctvHealthCheckPayload
): Promise<CctvChannel> {
  const response = await apiClient.post<CctvChannel>(
    `/api/v1/cctv/channels/${channelId}/health-check`,
    payload ?? {}
  );
  return response.data;
}

export async function getFleetTrips(params?: {
  siteId?: string;
  loadStatus?: LoadStatus | '';
  staleOnly?: boolean;
  search?: string;
}): Promise<FleetTripsResponse> {
  const response = await apiClient.get<FleetTripsResponse>('/api/v1/fleet/trips', {
    params: {
      siteId: params?.siteId || undefined,
      loadStatus: params?.loadStatus || undefined,
      staleOnly: params?.staleOnly ? true : undefined,
      search: params?.search?.trim() || undefined,
    },
  });
  return response.data;
}

export async function createFleetTrip(payload: CreateFleetTripPayload): Promise<FleetTrip> {
  const response = await apiClient.post<FleetTrip>('/api/v1/fleet/trips', payload);
  return response.data;
}

export async function updateFleetTrip(
  tripId: string,
  payload: UpdateFleetTripPayload
): Promise<FleetTrip> {
  const response = await apiClient.patch<FleetTrip>(`/api/v1/fleet/trips/${tripId}`, payload);
  return response.data;
}

export async function recordGpsFix(
  tripId: string,
  payload: RecordGpsFixPayload
): Promise<GpsFixResult> {
  const response = await apiClient.post<GpsFixResult>(
    `/api/v1/fleet/trips/${tripId}/gps-fix`,
    payload
  );
  return response.data;
}

export async function getLiveFleet(params?: {
  status?: string;
  staleOnly?: boolean;
  search?: string;
}): Promise<LiveFleetResponse> {
  const response = await apiClient.get<LiveFleetResponse>('/api/v1/fleet/live', {
    params: {
      status: params?.status || undefined,
      staleOnly: params?.staleOnly ? true : undefined,
      search: params?.search?.trim() || undefined,
    },
  });
  return response.data;
}

export async function refreshLiveFleet(): Promise<LiveFleetResponse> {
  const response = await apiClient.post<LiveFleetResponse>('/api/v1/fleet/live/refresh');
  return response.data;
}

export async function getDashboards(params?: {
  siteId?: string;
  search?: string;
}): Promise<DashboardsCatalogueResponse> {
  const response = await apiClient.get<DashboardsCatalogueResponse>('/api/v1/dashboards', {
    params: {
      siteId: params?.siteId || undefined,
      search: params?.search?.trim() || undefined,
    },
  });
  return response.data;
}

export async function runDashboardRefreshCheck(
  assetId: string,
  payload?: DashboardRefreshCheckPayload
): Promise<DashboardReport> {
  const response = await apiClient.post<DashboardReport>(
    `/api/v1/dashboards/${assetId}/refresh-check`,
    payload ?? {}
  );
  return response.data;
}
