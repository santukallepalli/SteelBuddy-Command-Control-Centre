import type { AssetStatus, AssetType, SiteType } from './admin';
import type {
  DutyType,
  HandoverStatus,
  IncidentSeverity,
  IncidentStatus,
} from './shifts';

export type IncidentEventType =
  | 'Created'
  | 'Acknowledged'
  | 'NoteAdded'
  | 'Reassigned'
  | 'Escalated'
  | 'Resolved'
  | 'ClosureReviewed'
  | 'Closed';

export interface IncidentItem {
  id: string;
  siteId: string;
  siteName: string;
  assetId: string | null;
  assetName: string | null;
  assetSourceIdentifier: string | null;
  title: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  assignedUserId: string | null;
  assignedUserName: string | null;
  ackDueAt: string | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  nextAction: string | null;
  createdAt: string;
  isOverdueAck: boolean;
  ackDurationMinutes: number | null;
  resolutionDurationMinutes: number | null;
}

export interface IncidentEventItem {
  id: string;
  incidentId: string;
  actorUserId: string | null;
  actorUserName: string | null;
  eventType: IncidentEventType;
  message: string;
  evidenceRef: string | null;
  createdAt: string;
}

export interface IncidentDetail {
  incident: IncidentItem;
  events: IncidentEventItem[];
}

export interface CreateIncidentPayload {
  siteId: string;
  assetId: string | null;
  title: string;
  severity: IncidentSeverity;
  nextAction: string | null;
  ackDueAt: string | null;
}

export interface AddIncidentNotePayload {
  message: string;
  evidenceRef?: string | null;
  nextAction?: string | null;
  startInvestigation?: boolean;
}

export interface ReassignIncidentPayload {
  targetUserId: string;
  reason?: string | null;
}

export interface ResolveIncidentPayload {
  resolutionSummary: string;
  evidenceRef?: string | null;
}

export interface IncidentContextSite {
  id: string;
  name: string;
  siteType: SiteType;
}

export interface IncidentContextAsset {
  id: string;
  siteId: string;
  name: string;
  sourceIdentifier: string;
  assetType: AssetType;
  status: AssetStatus;
}

export interface IncidentFormContext {
  sites: IncidentContextSite[];
  assets: IncidentContextAsset[];
}

export interface SupervisorKpis {
  activeDuties: number;
  uncoveredDuties: number;
  criticalAwaitingAck: number;
  overdueCases: number;
  unhealthyOrStaleSources: number;
}

export interface SupervisorCoverageItem {
  dutyId: string;
  shiftId: string;
  shiftName: string;
  siteName: string;
  dutyType: DutyType;
  assetGroupName: string;
  primaryUserId: string;
  primaryUserName: string;
  primaryUserActive: boolean;
  backupUserId: string | null;
  backupUserName: string | null;
  handoverStatus: HandoverStatus;
  acceptedAt: string | null;
  isUncovered: boolean;
  uncoveredReason: string | null;
  hasPrimaryConflict: boolean;
  conflictDetails: string | null;
}

export interface UnhealthyAsset {
  assetId: string;
  siteId: string;
  siteName: string;
  assetType: AssetType;
  name: string;
  sourceIdentifier: string;
  status: AssetStatus;
  lastHeartbeat: string | null;
  lastValidDataAt: string | null;
  isStale: boolean;
  minutesSinceValidData: number | null;
  ownerName: string;
  supportContact: string;
}

export interface SupervisorOverview {
  evaluatedAtUtc: string;
  staleThresholdMinutes: number;
  kpis: SupervisorKpis;
  criticalAndOverdueAlerts: IncidentItem[];
  coverageSummary: SupervisorCoverageItem[];
  unhealthySources: UnhealthyAsset[];
}
