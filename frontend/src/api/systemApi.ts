import { apiClient } from './client';
import type { SystemStatusResponse } from '../types/system';

export async function getSystemStatus(signal?: AbortSignal): Promise<SystemStatusResponse> {
  const response = await apiClient.get<SystemStatusResponse>('/api/system/status', {
    signal,
  });
  return response.data;
}
