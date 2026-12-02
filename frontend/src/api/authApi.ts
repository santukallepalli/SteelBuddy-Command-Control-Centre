import { apiClient } from './client';
import type {
  AuthResponse,
  AuthenticatedUser,
  ChangePasswordPayload,
  LoginPayload,
} from '../types/auth';

export async function login(payload: LoginPayload): Promise<AuthResponse> {
  const response = await apiClient.post<AuthResponse>('/api/v1/auth/login', payload);
  return response.data;
}

export async function logoutSession(refreshToken?: string | null): Promise<void> {
  await apiClient.post('/api/v1/auth/logout', {
    refreshToken: refreshToken ?? null,
  });
}

export async function getMe(): Promise<AuthenticatedUser> {
  const response = await apiClient.get<AuthenticatedUser>('/api/v1/auth/me');
  return response.data;
}

export async function changePassword(payload: ChangePasswordPayload): Promise<void> {
  await apiClient.post('/api/v1/auth/change-password', payload);
}
