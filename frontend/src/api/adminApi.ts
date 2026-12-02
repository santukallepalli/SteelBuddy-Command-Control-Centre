import { apiClient } from './client';
import type {
  AdminUser,
  AssetRecord,
  AssetStatus,
  AssetType,
  CreateAssetPayload,
  CreateSitePayload,
  CreateUserPayload,
  EffectiveAccessPreview,
  GrantUserRolePayload,
  RoleItem,
  SessionRevokeResult,
  SiteRecord,
  SiteType,
  UpdateAssetPayload,
  UpdateSitePayload,
  UpdateUserPayload,
  UserRoleGrant,
} from '../types/admin';

export async function getAdminUsers(params?: {
  search?: string;
  isActive?: boolean;
}): Promise<AdminUser[]> {
  const response = await apiClient.get<AdminUser[]>('/api/v1/admin/users', { params });
  return response.data;
}

export async function createAdminUser(payload: CreateUserPayload): Promise<AdminUser> {
  const response = await apiClient.post<AdminUser>('/api/v1/admin/users', payload);
  return response.data;
}

export async function updateAdminUser(
  userId: string,
  payload: UpdateUserPayload
): Promise<AdminUser> {
  const response = await apiClient.patch<AdminUser>(`/api/v1/admin/users/${userId}`, payload);
  return response.data;
}

export async function getAdminRoles(): Promise<RoleItem[]> {
  const response = await apiClient.get<RoleItem[]>('/api/v1/admin/roles');
  return response.data;
}

export async function grantUserRole(
  userId: string,
  payload: GrantUserRolePayload
): Promise<UserRoleGrant> {
  const response = await apiClient.post<UserRoleGrant>(
    `/api/v1/admin/users/${userId}/roles`,
    payload
  );
  return response.data;
}

export async function revokeUserRole(userId: string, userRoleId: string): Promise<void> {
  await apiClient.delete(`/api/v1/admin/users/${userId}/roles/${userRoleId}`);
}

export async function getEffectiveAccess(userId: string): Promise<EffectiveAccessPreview> {
  const response = await apiClient.get<EffectiveAccessPreview>(
    `/api/v1/admin/users/${userId}/effective-access`
  );
  return response.data;
}

export async function revokeUserSessions(userId: string): Promise<SessionRevokeResult> {
  const response = await apiClient.post<SessionRevokeResult>(
    `/api/v1/admin/users/${userId}/sessions/revoke`
  );
  return response.data;
}

export async function getSites(params?: {
  search?: string;
  siteType?: SiteType | '';
  isActive?: boolean;
}): Promise<SiteRecord[]> {
  const cleanParams = {
    search: params?.search || undefined,
    siteType: params?.siteType || undefined,
    isActive: params?.isActive,
  };
  const response = await apiClient.get<SiteRecord[]>('/api/v1/sites', { params: cleanParams });
  return response.data;
}

export async function createSite(payload: CreateSitePayload): Promise<SiteRecord> {
  const response = await apiClient.post<SiteRecord>('/api/v1/sites', payload);
  return response.data;
}

export async function updateSite(
  siteId: string,
  payload: UpdateSitePayload
): Promise<SiteRecord> {
  const response = await apiClient.patch<SiteRecord>(`/api/v1/sites/${siteId}`, payload);
  return response.data;
}

export async function getAssets(params?: {
  siteId?: string;
  assetType?: AssetType | '';
  status?: AssetStatus | '';
  search?: string;
}): Promise<AssetRecord[]> {
  const cleanParams = {
    siteId: params?.siteId || undefined,
    assetType: params?.assetType || undefined,
    status: params?.status || undefined,
    search: params?.search || undefined,
  };
  const response = await apiClient.get<AssetRecord[]>('/api/v1/assets', { params: cleanParams });
  return response.data;
}

export async function createAsset(payload: CreateAssetPayload): Promise<AssetRecord> {
  const response = await apiClient.post<AssetRecord>('/api/v1/assets', payload);
  return response.data;
}

export async function updateAsset(
  assetId: string,
  payload: UpdateAssetPayload
): Promise<AssetRecord> {
  const response = await apiClient.patch<AssetRecord>(`/api/v1/assets/${assetId}`, payload);
  return response.data;
}

export async function deleteAsset(assetId: string): Promise<void> {
  await apiClient.delete(`/api/v1/assets/${assetId}`);
}
