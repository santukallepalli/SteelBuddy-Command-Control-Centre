import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import axios from 'axios';
import { getSystemStatus } from '../api/systemApi';
import type { DatabaseUnreachableResponse, SystemStatusResponse } from '../types/system';
import type { StatusState } from '../components/ui/StatusBadge';

interface SystemStatusContextValue {
  statusData: SystemStatusResponse | null;
  loading: boolean;
  errorMessage: string | null;
  apiReachable: boolean;
  apiBadgeState: StatusState;
  dbBadgeState: StatusState;
  dbStateLabel: string;
  refresh: () => Promise<void>;
}

const SystemStatusContext = createContext<SystemStatusContextValue | undefined>(undefined);

function isRequestCanceled(error: unknown): boolean {
  if (axios.isCancel(error)) {
    return true;
  }
  if (axios.isAxiosError(error) && error.code === 'ERR_CANCELED') {
    return true;
  }
  return error instanceof DOMException && error.name === 'AbortError';
}

export function SystemStatusProvider({ children }: { children: ReactNode }) {
  const [statusData, setStatusData] = useState<SystemStatusResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [apiReachable, setApiReachable] = useState<boolean>(false);
  const [dbStateLabel, setDbStateLabel] = useState<string>('Checking...');

  const abortControllerRef = useRef<AbortController | null>(null);
  const activeRequestIdRef = useRef<number>(0);

  const executeFetch = useCallback(async (externalSignal?: AbortSignal) => {
    abortControllerRef.current?.abort();

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
        return;
      }
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    const requestId = ++activeRequestIdRef.current;
    setLoading(true);
    setErrorMessage(null);

    try {
      const data = await getSystemStatus(controller.signal);
      if (requestId !== activeRequestIdRef.current) {
        return;
      }

      setStatusData(data);
      setApiReachable(true);
      setDbStateLabel(data.databaseStatus);
    } catch (error) {
      if (isRequestCanceled(error)) {
        return;
      }

      if (requestId !== activeRequestIdRef.current) {
        return;
      }

      setStatusData(null);

      if (axios.isAxiosError(error)) {
        if (error.response?.status === 503) {
          const payload = error.response.data as Partial<DatabaseUnreachableResponse> | undefined;
          setApiReachable(true);
          setDbStateLabel(payload?.status ?? 'Database Unreachable');
          setErrorMessage(payload?.error ?? 'PostgreSQL database is unreachable.');
        } else if (error.response) {
          setApiReachable(true);
          setDbStateLabel('Unavailable');
          setErrorMessage(`API returned HTTP ${error.response.status}: ${error.message}`);
        } else {
          setApiReachable(false);
          setDbStateLabel('Offline');
          setErrorMessage(
            'Unable to reach the .NET 10 Web API. Verify the backend service is running.'
          );
        }
      } else {
        setApiReachable(false);
        setDbStateLabel('Offline');
        setErrorMessage('An unexpected error occurred while checking system status.');
      }
    } finally {
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
      if (requestId === activeRequestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const refresh = useCallback(async () => {
    await executeFetch();
  }, [executeFetch]);

  useEffect(() => {
    const mountController = new AbortController();
    void executeFetch(mountController.signal);
    return () => {
      mountController.abort();
    };
  }, [executeFetch]);

  const apiBadgeState: StatusState = loading
    ? 'Checking'
    : apiReachable
      ? 'Connected'
      : 'Offline';

  const dbBadgeState: StatusState = loading
    ? 'Checking'
    : statusData?.databaseStatus === 'Connected'
      ? 'Connected'
      : apiReachable
        ? 'Degraded'
        : 'Offline';

  return (
    <SystemStatusContext.Provider
      value={{
        statusData,
        loading,
        errorMessage,
        apiReachable,
        apiBadgeState,
        dbBadgeState,
        dbStateLabel,
        refresh,
      }}
    >
      {children}
    </SystemStatusContext.Provider>
  );
}

export function useSystemStatus(): SystemStatusContextValue {
  const ctx = useContext(SystemStatusContext);
  if (!ctx) {
    throw new Error('useSystemStatus must be used within a SystemStatusProvider');
  }
  return ctx;
}
