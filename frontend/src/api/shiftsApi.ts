import { apiClient } from './client';
import type {
  CopyShiftPayload,
  CreateShiftDutyPayload,
  CreateShiftPayload,
  EligibleEngineer,
  MyShiftResponse,
  ShiftDuty,
  ShiftStatus,
  ShiftSummary,
  TransferDutyPayload,
  TransferDutyResult,
  UpdateShiftDutyPayload,
  UpdateShiftPayload,
} from '../types/shifts';

export async function getShifts(params?: {
  siteId?: string;
  status?: ShiftStatus | '';
}): Promise<ShiftSummary[]> {
  const response = await apiClient.get<ShiftSummary[]>('/api/v1/shifts', {
    params: {
      siteId: params?.siteId || undefined,
      status: params?.status || undefined,
    },
  });
  return response.data;
}

export async function createShift(payload: CreateShiftPayload): Promise<ShiftSummary> {
  const response = await apiClient.post<ShiftSummary>('/api/v1/shifts', payload);
  return response.data;
}

export async function updateShift(
  shiftId: string,
  payload: UpdateShiftPayload
): Promise<ShiftSummary> {
  const response = await apiClient.patch<ShiftSummary>(`/api/v1/shifts/${shiftId}`, payload);
  return response.data;
}

export async function copyShift(
  sourceShiftId: string,
  payload: CopyShiftPayload
): Promise<ShiftSummary> {
  const response = await apiClient.post<ShiftSummary>(
    `/api/v1/shifts/${sourceShiftId}/copy`,
    payload
  );
  return response.data;
}

export async function getShiftDuties(shiftId: string): Promise<ShiftDuty[]> {
  const response = await apiClient.get<ShiftDuty[]>(`/api/v1/shifts/${shiftId}/duties`);
  return response.data;
}

export async function addShiftDuty(
  shiftId: string,
  payload: CreateShiftDutyPayload
): Promise<ShiftDuty> {
  const response = await apiClient.post<ShiftDuty>(`/api/v1/shifts/${shiftId}/duties`, payload);
  return response.data;
}

export async function updateShiftDuty(
  dutyId: string,
  payload: UpdateShiftDutyPayload
): Promise<ShiftDuty> {
  const response = await apiClient.patch<ShiftDuty>(`/api/v1/duties/${dutyId}`, payload);
  return response.data;
}

export async function transferDuty(
  dutyId: string,
  payload: TransferDutyPayload
): Promise<TransferDutyResult> {
  const response = await apiClient.post<TransferDutyResult>(
    `/api/v1/duties/${dutyId}/transfer`,
    payload
  );
  return response.data;
}

export async function getEligibleEngineers(siteId?: string): Promise<EligibleEngineer[]> {
  const response = await apiClient.get<EligibleEngineer[]>(
    '/api/v1/shifts/eligible-engineers',
    {
      params: { siteId: siteId || undefined },
    }
  );
  return response.data;
}

export async function getMyShift(): Promise<MyShiftResponse> {
  const response = await apiClient.get<MyShiftResponse>('/api/v1/me/shift');
  return response.data;
}

export async function previewShiftForUser(
  shiftId: string,
  userId: string
): Promise<MyShiftResponse> {
  const response = await apiClient.get<MyShiftResponse>(
    `/api/v1/shifts/${shiftId}/preview/${userId}`
  );
  return response.data;
}
