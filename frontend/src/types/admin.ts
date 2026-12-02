export type SiteType = 'Office' | 'Stockyard' | 'Plant';
export type AssetType = 'CCTV_Channel' | 'Vehicle' | 'Dashboard_Report' | 'Recorder';
export type AssetStatus = 'Online' | 'Degraded' | 'Offline' | 'Maintenance';

export interface RoleItem {
  id: string;
  name: string;
}

export interface UserRoleGrant {
  id: string;
  roleId: string;
  roleName: string;
  siteId: string | null;
  siteName: string | null;
  assetScope: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  isCurrentlyActive: boolean;
}

export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  activeSessionCount: number;
  effectiveRoles: string[];
  roleGrants: UserRoleGrant[];
}

export interface CreateUserPayload {
  fullName: string;
  email: string;
  password: string;
  isActive: boolean;
}

export interface UpdateUserPayload {
  fullName?: string;
  email?: string;
  isActive?: boolean;
  newPassword?: string;
}

export interface GrantUserRolePayload {
  roleId: string;
  siteId: string | null;
  assetScope: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface AccessibleSite {
  id: string;
  name: string;
  siteType: string;
  location: string;
}

export interface EffectiveAccessPreview {
  userId: string;
  fullName: string;
  email: string;
  isActive: boolean;
  evaluatedAtUtc: string;
  effectiveRoles: string[];
  hasGlobalSiteAccess: boolean;
  accessibleSites: AccessibleSite[];
  assetScopes: string[];
  canAccessAdminPanel: boolean;
  canSuperviseShifts: boolean;
  canExportCctvFootage: boolean;
  activeGrants: UserRoleGrant[];
  inactiveOrScheduledGrants: UserRoleGrant[];
}

export interface SessionRevokeResult {
  userId: string;
  revokedCount: number;
}

export interface SiteRecord {
  id: string;
  name: string;
  siteType: SiteType;
  location: string;
  isActive: boolean;
  createdAt: string;
  totalAssets: number;
  onlineAssets: number;
  degradedAssets: number;
  offlineAssets: number;
}

export interface CreateSitePayload {
  name: string;
  siteType: SiteType;
  location: string;
  isActive: boolean;
}

export interface UpdateSitePayload {
  name?: string;
  siteType?: SiteType;
  location?: string;
  isActive?: boolean;
}

export interface AssetRecord {
  id: string;
  siteId: string;
  siteName: string;
  assetType: AssetType;
  name: string;
  sourceIdentifier: string;
  rtspUrl: string | null;
  ownerName: string;
  supportContact: string;
  status: AssetStatus;
  lastHeartbeat: string | null;
  lastValidDataAt: string | null;
}

export interface CreateAssetPayload {
  siteId: string;
  assetType: AssetType;
  name: string;
  sourceIdentifier: string;
  rtspUrl?: string | null;
  ownerName: string;
  supportContact: string;
  status: AssetStatus;
}

export interface UpdateAssetPayload {
  siteId?: string;
  assetType?: AssetType;
  name?: string;
  sourceIdentifier?: string;
  rtspUrl?: string | null;
  ownerName?: string;
  supportContact?: string;
  status?: AssetStatus;
}
