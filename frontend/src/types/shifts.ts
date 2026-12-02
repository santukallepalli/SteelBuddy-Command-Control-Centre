import type { AssetStatus, AssetType } from './admin';

export type ShiftStatus = 'Scheduled' | 'Active' | 'Completed' | 'Cancelled';
export type DutyType = 'CCTV' | 'Fleet' | 'Dashboard';
export type HandoverStatus = 'Pending' | 'Accepted' | 'Rejected' | 'Escalated';
export type LoadStatus = 'Loaded' | 'Empty' | 'Unknown';
export type IncidentSeverity = 'Critical' | 'High' | 'Medium' | 'Low';
export type IncidentStatus = 'Open' | 'Acknowledged' | 'Investigating' | 'Resolved' | 'Closed';

export interface ShiftSummary {
  id: string;
  siteId: string;
  siteName: string;
  name: string;
  startTime: string;
  endTime: string;
  status: ShiftStatus;
  createdAt: string;
  dutyCount: number;
  uncoveredDutyCount: number;
  conflictingPrimaryCount: number;
}

export interface CreateShiftPayload {
  siteId: string;
  name: string;
  startTime: string;
  endTime: string;
  status: ShiftStatus;
}

export interface UpdateShiftPayload {
  name?: string;
  startTime?: string;
  endTime?: string;
  status?: ShiftStatus;
}

export interface CopyShiftPayload {
  name: string;
  startTime: string;
  endTime: string;
  targetSiteId?: string | null;
  status: ShiftStatus;
}

export interface ShiftDuty {
  id: string;
  shiftId: string;
  dutyType: DutyType;
  assetGroupName: string;
  primaryUserId: string;
  primaryUserName: string;
  primaryUserEmail: string;
  primaryUserActive: boolean;
  backupUserId: string | null;
  backupUserName: string | null;
  backupUserEmail: string | null;
  handoverStatus: HandoverStatus;
  acceptedAt: string | null;
  isUncovered: boolean;
  uncoveredReason: string | null;
  hasPrimaryConflict: boolean;
  conflictDetails: string | null;
}

export interface CreateShiftDutyPayload {
  dutyType: DutyType;
  assetGroupName: string;
  primaryUserId: string;
  backupUserId: string | null;
  handoverStatus: HandoverStatus;
}

export interface UpdateShiftDutyPayload {
  dutyType?: DutyType;
  assetGroupName?: string;
  primaryUserId?: string;
  backupUserId?: string | null;
  clearBackupUser?: boolean;
  handoverStatus?: HandoverStatus;
}

export interface TransferDutyPayload {
  targetUserId: string;
  reason?: string;
}

export interface TransferDutyResult {
  duty: ShiftDuty;
  previousPrimaryUserId: string;
  newPrimaryUserId: string;
  reassignedIncidentCount: number;
}

export interface EligibleEngineer {
  id: string;
  fullName: string;
  email: string;
  roles: string[];
  siteNames: string[];
  hasGlobalSiteAccess: boolean;
}

export interface ScopedAsset {
  id: string;
  siteId: string;
  siteName: string;
  assetType: AssetType;
  name: string;
  sourceIdentifier: string;
  status: AssetStatus;
  ownerName: string;
  supportContact: string;
  lastHeartbeat: string | null;
  lastValidDataAt: string | null;
}

export interface ScopedTrip {
  id: string;
  assetId: string | null;
  vehicleNumber: string;
  trackerId: string;
  tripReference: string;
  siteId: string;
  siteName: string;
  lastLat: number | null;
  lastLng: number | null;
  lastGpsAt: string | null;
  loadStatus: LoadStatus;
  eta: string | null;
  dwellMinutes: number;
}

export interface UrgentIncident {
  id: string;
  siteId: string;
  siteName: string;
  assetId: string | null;
  assetName: string | null;
  title: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  assignedUserId: string | null;
  assignedUserName: string | null;
  ackDueAt: string | null;
  acknowledgedAt: string | null;
  nextAction: string | null;
  createdAt: string;
}

export interface MyShiftDutyGroup {
  dutyId: string;
  dutyType: DutyType;
  assetGroupName: string;
  handoverStatus: HandoverStatus;
  acceptedAt: string | null;
  backupUserName: string | null;
  assetCount: number;
  healthyAssetCount: number;
  attentionAssetCount: number;
  assets: ScopedAsset[];
  trips: ScopedTrip[];
}

export interface MyShiftResponse {
  hasActiveShift: boolean;
  targetUserId: string;
  targetUserName: string;
  targetUserEmail: string;
  shift: ShiftSummary | null;
  urgentIncidents: UrgentIncident[];
  dutyGroups: MyShiftDutyGroup[];
}
