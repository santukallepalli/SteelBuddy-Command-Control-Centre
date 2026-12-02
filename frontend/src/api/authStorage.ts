import type { AuthenticatedUser } from '../types/auth';

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

const STORAGE_KEY = 'buddy_ccc_auth_tokens';

let memoryTokens: StoredTokens | null = null;
let authGeneration = 0;
const authClearedListeners = new Set<() => void>();
const userSyncedListeners = new Set<(user: AuthenticatedUser) => void>();

export function getAuthGeneration(): number {
  return authGeneration;
}

function readFromSessionStorage(): StoredTokens | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<StoredTokens>;
    if (typeof parsed.accessToken === 'string' && typeof parsed.refreshToken === 'string') {
      return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken };
    }
    return null;
  } catch {
    return null;
  }
}

export function getStoredTokens(): StoredTokens | null {
  if (memoryTokens) {
    return memoryTokens;
  }
  const fromStorage = readFromSessionStorage();
  if (fromStorage) {
    memoryTokens = fromStorage;
  }
  return memoryTokens;
}

export function setStoredTokens(tokens: StoredTokens): void {
  authGeneration += 1;
  memoryTokens = tokens;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(tokens));
  } catch {
    // Keep memoryTokens as fallback if sessionStorage is unavailable.
  }
}

export function clearStoredTokens(notify = false): void {
  authGeneration += 1;
  memoryTokens = null;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage removal errors.
  }
  if (notify) {
    authClearedListeners.forEach((cb) => cb());
  }
}

export function notifyUserSynced(user: AuthenticatedUser): void {
  userSyncedListeners.forEach((cb) => cb(user));
}

export function subscribeAuthCleared(cb: () => void): () => void {
  authClearedListeners.add(cb);
  return () => {
    authClearedListeners.delete(cb);
  };
}

export function subscribeUserSynced(cb: (user: AuthenticatedUser) => void): () => void {
  userSyncedListeners.add(cb);
  return () => {
    userSyncedListeners.delete(cb);
  };
}
