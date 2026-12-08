import type { AuthenticatedUser } from '../types/auth';

export const LOGIN_PATH = '/login';
export const SYSTEM_DIAGNOSTICS_PATH = '/status';

const ENGINEER_LANDING_ROLES = [
  'CctvEngineer',
  'FleetEngineer',
  'DashboardEngineer',
  'IntegrationSupport',
];

const NON_LANDING_RETURN_PATHS = new Set(['/', LOGIN_PATH]);

/**
 * Resolves the authenticated operator's landing route based on an optional prior
 * protected destination (`explicitFrom`) or the operator's primary RBAC role.
 */
export function resolvePostLoginPath(
  user: AuthenticatedUser | null,
  explicitFrom?: string
): string {
  if (explicitFrom && !NON_LANDING_RETURN_PATHS.has(explicitFrom)) {
    return explicitFrom;
  }
  if (!user) {
    return LOGIN_PATH;
  }
  if (user.roles.includes('WallDisplay')) {
    return '/wall';
  }
  if (user.roles.includes('PlatformAdmin')) {
    return SYSTEM_DIAGNOSTICS_PATH;
  }
  if (user.roles.includes('ShiftSupervisor')) {
    return '/supervisor';
  }
  if (user.roles.some((role) => ENGINEER_LANDING_ROLES.includes(role))) {
    return '/my-shift';
  }
  if (user.roles.includes('Auditor')) {
    return '/audit';
  }
  return SYSTEM_DIAGNOSTICS_PATH;
}
