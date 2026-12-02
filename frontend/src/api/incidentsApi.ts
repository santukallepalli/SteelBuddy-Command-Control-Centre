import { apiClient } from './client';
import type {
  AddIncidentNotePayload,
  CreateIncidentPayload,
  IncidentDetail,
  IncidentFormContext,
  IncidentItem,
  ReassignIncidentPayload,
  ResolveIncidentPayload,
  SupervisorOverview,
} from '../types/incidents';
import type { IncidentSeverity, IncidentStatus, ShiftDuty } from '../types/shifts';

export async function getIncidentContext(): Promise<IncidentFormContext> {
  const response = await apiClient.get<IncidentFormContext>('/api/v1/incidents/context');
  return response.data;
}

export async function getIncidents(params?: {
  siteId?: string;
  severity?: IncidentSeverity | '';
  status?: IncidentStatus | '';
  overdueOnly?: boolean;
}): Promise<IncidentItem[]> {
  const response = await apiClient.get<IncidentItem[]>('/api/v1/incidents', {
    params: {
      siteId: params?.siteId || undefined,
      severity: params?.severity || undefined,
      status: params?.status || undefined,
      overdueOnly: params?.overdueOnly ? true : undefined,
    },
  });
  return response.data;
}

export async function getIncidentDetail(id: string): Promise<IncidentDetail> {
  const response = await apiClient.get<IncidentDetail>(`/api/v1/incidents/${id}`);
  return response.data;
}

export async function createIncident(payload: CreateIncidentPayload): Promise<IncidentDetail> {
  const response = await apiClient.post<IncidentDetail>('/api/v1/incidents', payload);
  return response.data;
}

export async function acknowledgeIncident(id: string, note?: string): Promise<IncidentDetail> {
  const response = await apiClient.post<IncidentDetail>(`/api/v1/incidents/${id}/acknowledge`, {
    note: note || null,
  });
  return response.data;
}

export async function addIncidentNote(
  id: string,
  payload: AddIncidentNotePayload
): Promise<IncidentDetail> {
  const response = await apiClient.post<IncidentDetail>(`/api/v1/incidents/${id}/notes`, payload);
  return response.data;
}

export async function reassignIncident(
  id: string,
  payload: ReassignIncidentPayload
): Promise<IncidentDetail> {
  const response = await apiClient.post<IncidentDetail>(
    `/api/v1/incidents/${id}/reassign`,
    payload
  );
  return response.data;
}

export async function escalateIncident(id: string, reason?: string): Promise<IncidentDetail> {
  const response = await apiClient.post<IncidentDetail>(`/api/v1/incidents/${id}/escalate`, {
    reason: reason || null,
  });
  return response.data;
}

export async function resolveIncident(
  id: string,
  payload: ResolveIncidentPayload
): Promise<IncidentDetail> {
  const response = await apiClient.post<IncidentDetail>(`/api/v1/incidents/${id}/resolve`, payload);
  return response.data;
}

export async function closeIncident(id: string, closureNotes?: string): Promise<IncidentDetail> {
  const response = await apiClient.post<IncidentDetail>(`/api/v1/incidents/${id}/close`, {
    closureNotes: closureNotes || null,
  });
  return response.data;
}

export async function acceptShiftHandover(dutyId: string, note?: string): Promise<ShiftDuty> {
  const response = await apiClient.post<ShiftDuty>(`/api/v1/duties/${dutyId}/handover/accept`, {
    note: note || null,
  });
  return response.data;
}

export async function getSupervisorOverview(params?: {
  siteId?: string;
  shiftId?: string;
}): Promise<SupervisorOverview> {
  const response = await apiClient.get<SupervisorOverview>('/api/v1/supervisor/overview', {
    params: {
      siteId: params?.siteId || undefined,
      shiftId: params?.shiftId || undefined,
    },
  });
  return response.data;
}
