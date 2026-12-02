import { apiClient } from './client';
import type { AssetStatus } from '../types/admin';
import type {
  CreateWallLayoutPayload,
  HealthSourcesResponse,
  OperationsReportResponse,
  PagedAuditLogsResponse,
  RetrySourceHealthResult,
  WallLayoutRecord,
  WallRollbackResult,
  WallState,
} from '../types/wallHealthAudit';

export async function getWallState(siteId?: string, signal?: AbortSignal): Promise<WallState> {
  const response = await apiClient.get<WallState>('/api/v1/wall/state', {
    params: { siteId: siteId || undefined },
    signal,
  });
  return response.data;
}

export async function getWallLayouts(siteId?: string): Promise<WallLayoutRecord[]> {
  const response = await apiClient.get<WallLayoutRecord[]>('/api/v1/wall/layouts', {
    params: { siteId: siteId || undefined },
  });
  return response.data;
}

export async function createWallLayout(
  payload: CreateWallLayoutPayload
): Promise<WallLayoutRecord> {
  const response = await apiClient.post<WallLayoutRecord>('/api/v1/wall/layouts', payload);
  return response.data;
}

export async function publishWallLayout(layoutId: string): Promise<WallLayoutRecord> {
  const response = await apiClient.post<WallLayoutRecord>(
    `/api/v1/wall/layouts/${layoutId}/publish`
  );
  return response.data;
}

export async function rollbackWallLayout(siteId: string): Promise<WallRollbackResult> {
  const response = await apiClient.post<WallRollbackResult>(
    `/api/v1/wall/layouts/${siteId}/rollback`
  );
  return response.data;
}

export async function getHealthSources(params?: {
  siteId?: string;
  status?: AssetStatus | '';
  staleOnly?: boolean;
  search?: string;
}): Promise<HealthSourcesResponse> {
  const response = await apiClient.get<HealthSourcesResponse>('/api/v1/health/sources', {
    params: {
      siteId: params?.siteId || undefined,
      status: params?.status || undefined,
      staleOnly: params?.staleOnly ? true : undefined,
      search: params?.search?.trim() || undefined,
    },
  });
  return response.data;
}

export async function retryHealthSource(
  assetId: string,
  note?: string
): Promise<RetrySourceHealthResult> {
  const response = await apiClient.post<RetrySourceHealthResult>(
    `/api/v1/health/sources/${assetId}/retry`,
    { note: note || null }
  );
  return response.data;
}

export async function getOperationsReport(siteId?: string): Promise<OperationsReportResponse> {
  const response = await apiClient.get<OperationsReportResponse>('/api/v1/reports/operations', {
    params: { siteId: siteId || undefined },
  });
  return response.data;
}

export async function getAuditLogs(params?: {
  action?: string;
  resourceType?: string;
  search?: string;
  fromUtc?: string;
  toUtc?: string;
  page?: number;
  pageSize?: number;
}): Promise<PagedAuditLogsResponse> {
  const response = await apiClient.get<PagedAuditLogsResponse>('/api/v1/audit-logs', {
    params: {
      action: params?.action || undefined,
      resourceType: params?.resourceType || undefined,
      search: params?.search?.trim() || undefined,
      fromUtc: params?.fromUtc || undefined,
      toUtc: params?.toUtc || undefined,
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 25,
    },
  });
  return response.data;
}
