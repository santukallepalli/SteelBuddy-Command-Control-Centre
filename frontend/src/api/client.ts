import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import {
  clearStoredTokens,
  getAuthGeneration,
  getStoredTokens,
  notifyUserSynced,
  setStoredTokens,
} from './authStorage';
import type { AuthResponse } from '../types/auth';

const baseURL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

export const apiClient = axios.create({
  baseURL: baseURL || undefined,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshPromise: Promise<string | null> | null = null;

function isAuthBypassUrl(url?: string): boolean {
  if (!url) {
    return false;
  }
  return (
    url.includes('/api/v1/auth/login') ||
    url.includes('/api/v1/auth/refresh') ||
    url.includes('/api/v1/auth/logout')
  );
}

async function performSingleFlightRefresh(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    const startGeneration = getAuthGeneration();
    const tokens = getStoredTokens();
    if (!tokens?.refreshToken) {
      if (getAuthGeneration() === startGeneration) {
        clearStoredTokens(true);
      }
      return null;
    }

    try {
      const response = await axios.post<AuthResponse>(
        `${baseURL}/api/v1/auth/refresh`,
        {
          refreshToken: tokens.refreshToken,
          deviceLabel: 'Buddy Command Web Client',
        },
        {
          timeout: 10000,
          headers: { 'Content-Type': 'application/json' },
        }
      );

      if (
        getAuthGeneration() !== startGeneration ||
        getStoredTokens()?.refreshToken !== tokens.refreshToken
      ) {
        return null;
      }

      setStoredTokens({
        accessToken: response.data.accessToken,
        refreshToken: response.data.refreshToken,
      });
      notifyUserSynced(response.data.user);
      return response.data.accessToken;
    } catch {
      if (getAuthGeneration() === startGeneration) {
        clearStoredTokens(true);
      }
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

apiClient.interceptors.request.use((config) => {
  if (isAuthBypassUrl(config.url)) {
    return config;
  }

  const tokens = getStoredTokens();
  if (tokens?.accessToken) {
    config.headers.Authorization = `Bearer ${tokens.accessToken}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalConfig = error.config as RetryableRequestConfig | undefined;

    if (
      error.response?.status === 401 &&
      originalConfig &&
      !originalConfig._retry &&
      !isAuthBypassUrl(originalConfig.url)
    ) {
      if (!getStoredTokens()?.refreshToken) {
        clearStoredTokens(true);
        return Promise.reject(error);
      }

      originalConfig._retry = true;
      const newAccessToken = await performSingleFlightRefresh();
      if (newAccessToken) {
        originalConfig.headers.Authorization = `Bearer ${newAccessToken}`;
        return apiClient(originalConfig);
      }
    }

    return Promise.reject(error);
  }
);

export function extractApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | {
          error?: string;
          message?: string;
          title?: string;
          errors?: Record<string, unknown>;
        }
      | undefined;
    if (data?.error) {
      return data.error;
    }
    if (data?.message) {
      return data.message;
    }
    if (data?.errors && typeof data.errors === 'object') {
      const validationMessages = Object.values(data.errors)
        .flatMap((entry) => (Array.isArray(entry) ? entry : [entry]))
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
      if (validationMessages.length > 0) {
        return validationMessages.join(' ');
      }
    }
    if (data?.title) {
      return data.title;
    }
    if (!error.response) {
      return 'Unable to reach the backend API service.';
    }
    return `${fallback} (HTTP ${error.response.status})`;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
