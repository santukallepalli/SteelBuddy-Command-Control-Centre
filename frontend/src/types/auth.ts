export interface ActiveRoleGrant {
  id: string;
  role: string;
  siteId: string | null;
  siteName: string | null;
  assetScope: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface AuthenticatedUser {
  id: string;
  fullName: string;
  email: string;
  isActive: boolean;
  roles: string[];
  activeRoleGrants: ActiveRoleGrant[];
  hasGlobalSiteAccess: boolean;
  permittedSiteIds: string[];
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  user: AuthenticatedUser;
}

export interface LoginPayload {
  email: string;
  password: string;
  deviceLabel?: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  currentRefreshToken?: string | null;
}
