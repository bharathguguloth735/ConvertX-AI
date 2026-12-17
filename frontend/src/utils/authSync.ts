import type { User } from '@/types';

const AUTH_BROADCAST_CHANNEL = 'convertxai-auth-sync';
const TAB_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab_${Math.random().toString(36).slice(2)}_${Date.now()}`;

interface SessionSyncPayload {
  accessToken: string;
  user?: User | null;
  sessionExpiresAt?: string | null;
  updatedAt?: number;
}

type AuthBroadcastMessage =
  | ({ type: 'TOKEN_REFRESHED'; senderId: string; updatedAt: number } & SessionSyncPayload)
  | { type: 'LOGOUT'; senderId: string; updatedAt: number };

let sharedChannel: BroadcastChannel | null = null;
let lastSyncedRefreshAt = 0;
let lastSyncedAccessToken: string | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!sharedChannel) {
    try {
      sharedChannel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
    } catch {
      return null;
    }
  }
  return sharedChannel;
}

/**
 * Decode a JWT `exp` timestamp in milliseconds without external dependencies.
 * Returns `null` for non-expiring tokens (e.g., Admin unlimited tokens) or malformed strings.
 */
export function parseJwtExpiryMs(token?: string | null): number | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const json = atob(padded);
    const payload = JSON.parse(json) as { exp?: unknown };
    if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
      return payload.exp * 1000;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Return true when an access token is missing or will expire within `bufferMs`.
 * Returns false for non-expiring Admin tokens (`exp === null`).
 */
export function isJwtExpiringSoon(token?: string | null, bufferMs = 120_000): boolean {
  if (!token) return true;
  const expMs = parseJwtExpiryMs(token);
  if (expMs === null) return false;
  return Date.now() + bufferMs >= expMs;
}

export function broadcastSessionSync(payload: SessionSyncPayload): void {
  const now = payload.updatedAt ?? Date.now();
  lastSyncedRefreshAt = now;
  lastSyncedAccessToken = payload.accessToken;

  const ch = getChannel();
  if (!ch) return;
  try {
    const msg: AuthBroadcastMessage = {
      type: 'TOKEN_REFRESHED',
      senderId: TAB_ID,
      accessToken: payload.accessToken,
      user: payload.user,
      sessionExpiresAt: payload.sessionExpiresAt,
      updatedAt: now,
    };
    ch.postMessage(msg);
  } catch {
    // Ignore channel post errors in restricted contexts
  }
}

export function broadcastLogoutSync(): void {
  lastSyncedRefreshAt = 0;
  lastSyncedAccessToken = null;
  const ch = getChannel();
  if (!ch) return;
  try {
    const msg: AuthBroadcastMessage = {
      type: 'LOGOUT',
      senderId: TAB_ID,
      updatedAt: Date.now(),
    };
    ch.postMessage(msg);
  } catch {
    // Ignore channel post errors
  }
}

/**
 * Return a recently rotated in-memory token from a sibling tab so concurrent tabs
 * avoid firing a duplicate refresh request with a stale rotated cookie.
 */
export function getRecentlySyncedToken(maxAgeMs = 10_000): string | null {
  if (!lastSyncedAccessToken || lastSyncedRefreshAt <= 0) return null;
  if (Date.now() - lastSyncedRefreshAt > maxAgeMs) return null;
  if (isJwtExpiringSoon(lastSyncedAccessToken, 30_000)) return null;
  return lastSyncedAccessToken;
}

export function resetAuthSyncCache(): void {
  lastSyncedRefreshAt = 0;
  lastSyncedAccessToken = null;
}

export function subscribeAuthSync(
  onSessionSync: (payload: SessionSyncPayload) => void,
  onRemoteLogout: () => void
): () => void {
  const ch = getChannel();

  const onMessage = (event: MessageEvent<AuthBroadcastMessage>) => {
    const data = event?.data;
    if (!data || data.senderId === TAB_ID) return;
    if (data.type === 'TOKEN_REFRESHED' && data.accessToken) {
      lastSyncedRefreshAt = data.updatedAt || Date.now();
      lastSyncedAccessToken = data.accessToken;
      onSessionSync({
        accessToken: data.accessToken,
        user: data.user,
        sessionExpiresAt: data.sessionExpiresAt,
        updatedAt: data.updatedAt,
      });
    } else if (data.type === 'LOGOUT') {
      lastSyncedRefreshAt = 0;
      lastSyncedAccessToken = null;
      onRemoteLogout();
    }
  };

  ch?.addEventListener('message', onMessage);

  const onStorage = (event: StorageEvent) => {
    if (event.key !== 'convertxai-auth' || !event.newValue) return;
    try {
      const parsed = JSON.parse(event.newValue) as { state?: { isAuthenticated?: boolean } };
      if (parsed?.state && parsed.state.isAuthenticated === false) {
        lastSyncedRefreshAt = 0;
        lastSyncedAccessToken = null;
        onRemoteLogout();
      }
    } catch {
      // Ignore malformed storage payload
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }

  return () => {
    ch?.removeEventListener('message', onMessage);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

/**
 * Serialize token refresh calls across tabs via Web Locks API when supported.
 */
export async function runWithCrossTabRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && typeof navigator.locks?.request === 'function') {
    return navigator.locks.request('convertxai-auth-refresh', async () => task());
  }
  return task();
}
