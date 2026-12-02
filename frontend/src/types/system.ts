export interface SystemCounts {
  sites: number;
  users: number;
  roles: number;
  shifts: number;
  assets: number;
  vehiclesTrips: number;
  activeAlerts: number;
  totalIncidents: number;
  wallLayouts: number;
  auditLogs: number;
}

export interface SystemStatusResponse {
  apiStatus: string;
  databaseStatus: string;
  databaseVersion: string | null;
  checkedAt: string;
  counts: SystemCounts;
}

export interface DatabaseUnreachableResponse {
  status: string;
  error: string;
  checkedAt?: string;
}
