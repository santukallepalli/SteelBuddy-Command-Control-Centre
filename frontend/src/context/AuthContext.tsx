import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  changePassword as changePasswordApi,
  getMe,
  login as loginApi,
  logoutSession,
} from '../api/authApi';
import {
  clearStoredTokens,
  getStoredTokens,
  setStoredTokens,
  subscribeAuthCleared,
  subscribeUserSynced,
} from '../api/authStorage';
import type { AuthenticatedUser } from '../types/auth';

interface AuthContextValue {
  user: AuthenticatedUser | null;
  initializing: boolean;
  isAuthenticated: boolean;
  hasRole: (role: string) => boolean;
  login: (email: string, password: string) => Promise<AuthenticatedUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [initializing, setInitializing] = useState<boolean>(() => getStoredTokens() !== null);

  useEffect(() => {
    const unsubClear = subscribeAuthCleared(() => {
      setUser(null);
    });
    const unsubSync = subscribeUserSynced((syncedUser) => {
      setUser(syncedUser);
    });
    return () => {
      unsubClear();
      unsubSync();
    };
  }, []);

  useEffect(() => {
    const tokens = getStoredTokens();
    if (!tokens) {
      setInitializing(false);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const profile = await getMe();
        if (!cancelled) {
          setUser(profile);
        }
      } catch {
        if (!cancelled) {
          clearStoredTokens(false);
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setInitializing(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<AuthenticatedUser> => {
    const response = await loginApi({
      email,
      password,
      deviceLabel: 'Buddy Command Web Client',
    });
    setStoredTokens({
      accessToken: response.accessToken,
      refreshToken: response.refreshToken,
    });
    setUser(response.user);
    return response.user;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    const tokens = getStoredTokens();
    try {
      await logoutSession(tokens?.refreshToken);
    } catch {
      // Clear local session even if backend logout fails or is unreachable.
    } finally {
      clearStoredTokens(false);
      setUser(null);
    }
  }, []);

  const refreshUser = useCallback(async (): Promise<void> => {
    const profile = await getMe();
    setUser(profile);
  }, []);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<void> => {
      const tokens = getStoredTokens();
      await changePasswordApi({
        currentPassword,
        newPassword,
        currentRefreshToken: tokens?.refreshToken ?? null,
      });
    },
    []
  );

  const hasRole = useCallback(
    (role: string): boolean => {
      return user?.roles.includes(role) ?? false;
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        initializing,
        isAuthenticated: user !== null,
        hasRole,
        login,
        logout,
        refreshUser,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
