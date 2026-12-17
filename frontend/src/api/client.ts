// ConvertXAI — Axios API Client
import axios, { AxiosInstance, AxiosError } from 'axios';
import { useAuthStore } from '@/store/authStore';
import { useNetworkStore } from '@/store/networkStore';
import { getApiBaseUrl, getAuthApiBaseUrl, isAuthCredentialPath } from '@/utils/apiUrls';
import {
  broadcastSessionSync,
  getRecentlySyncedToken,
  isJwtExpiringSoon,
  runWithCrossTabRefreshLock,
} from '@/utils/authSync';

const API_BASE = getApiBaseUrl();

const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE,
  timeout: 120000, // 2 minutes for large file operations
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

// Request interceptor: inject auth token, guest AI session token, same-origin auth base & handle FormData
apiClient.interceptors.request.use((config) => {
  (config as typeof config & { _networkStartAt?: number })._networkStartAt = Date.now();
  const requestUrl = typeof config.url === 'string' ? config.url : '';
  if (isAuthCredentialPath(requestUrl)) {
    config.baseURL = getAuthApiBaseUrl();
  }
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (typeof window !== 'undefined') {
    try {
      const rawCreditStore = localStorage.getItem('convertxai_ai_credits_v1');
      if (rawCreditStore) {
        const parsed = JSON.parse(rawCreditStore);
        const guestTok = parsed?.state?.guestSessionToken;
        if (guestTok) {
          config.headers['X-Guest-AI-Session'] = guestTok;
        }
      }
    } catch {
      // Ignore storage read errors
    }
  }
  if (config.data instanceof FormData && config.headers) {
    if (typeof config.headers.delete === 'function') {
      config.headers.delete('Content-Type');
    }
    delete config.headers['Content-Type'];
  }
  return config;
});

// Single-flight refresh mutex to prevent concurrent 401 calls from racing on rotated refresh tokens
let refreshTokenPromise: Promise<string> | null = null;

/**
 * Returns true only when the server explicitly rejected the credentials/session (401/403),
 * so transient network drops or 5xx deployment restarts do not wipe valid user logins.
 */
export function isDefinitiveAuthRejection(err: unknown): boolean {
  const status = (err as { response?: { status?: number } } | undefined)?.response?.status;
  return status === 401 || status === 403;
}

export function getSessionExpiredRedirectPath(pathname?: string): string {
  const current =
    pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '');
  return current.startsWith('/admin') ? '/admin/login?expired=true' : '/login?expired=true';
}

function redirectToExpiredLogin(): void {
  if (typeof window === 'undefined') return;
  const path = window.location.pathname;
  if (path.startsWith('/login') || path.startsWith('/admin/login')) return;
  window.location.href = getSessionExpiredRedirectPath(path);
}

const TRANSIENT_REFRESH_DELAYS_MS = [500, 1200];

function isTransientRefreshFailure(err: unknown): boolean {
  if (isDefinitiveAuthRejection(err)) return false;
  const status = (err as { response?: { status?: number } } | undefined)?.response?.status;
  return !status || status >= 500 || status === 429;
}

export async function refreshAccessToken(options?: { retryTransient?: boolean; force?: boolean }): Promise<string> {
  if (refreshTokenPromise) {
    return refreshTokenPromise;
  }

  const retryTransient = options?.retryTransient !== false;
  const forceRefresh = options?.force === true;

  refreshTokenPromise = runWithCrossTabRefreshLock(async () => {
    const store = useAuthStore.getState();
    const recentlySynced = !forceRefresh ? getRecentlySyncedToken() : null;
    if (recentlySynced) {
      store.setTokens(recentlySynced, store.refreshToken || '');
      store.setHydratingSession(false);
      return recentlySynced;
    }
    if (!forceRefresh && store.accessToken && !isJwtExpiringSoon(store.accessToken, 30_000)) {
      store.setHydratingSession(false);
      return store.accessToken;
    }

    const storedRefreshToken = store.refreshToken;
    const payload = storedRefreshToken ? { refresh_token: storedRefreshToken } : {};
    const authBase = getAuthApiBaseUrl();

    let lastError: unknown;
    const maxAttempts = retryTransient ? TRANSIENT_REFRESH_DELAYS_MS.length + 1 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        const { data } = await axios.post(`${authBase}/auth/refresh`, payload, {
          withCredentials: true,
          timeout: 15000,
        });
        const nextRefreshToken = data.refresh_token || storedRefreshToken || '';
        const latestStore = useAuthStore.getState();
        latestStore.setTokens(data.access_token, nextRefreshToken);
        if (data.user) {
          latestStore.setUser(data.user);
        }
        const resolvedExpiresAt =
          data.user?.role === 'admin' || data.session_unlimited
            ? null
            : (data.session_expires_at ?? data.user?.session_expires_at ?? null);
        latestStore.setSessionExpiresAt(resolvedExpiresAt);
        latestStore.setHydratingSession(false);

        broadcastSessionSync({
          accessToken: data.access_token,
          user: data.user ?? latestStore.user,
          sessionExpiresAt: resolvedExpiresAt,
        });

        return data.access_token as string;
      } catch (err) {
        lastError = err;
        const canRetry =
          attempt < maxAttempts - 1 &&
          isTransientRefreshFailure(err) &&
          (typeof navigator === 'undefined' || navigator.onLine !== false);
        if (!canRetry) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, TRANSIENT_REFRESH_DELAYS_MS[attempt]));
      }
    }

    throw lastError;
  }).finally(() => {
    refreshTokenPromise = null;
    useAuthStore.getState().setHydratingSession(false);
  });

  return refreshTokenPromise;
}

/**
 * Best-effort server session & HttpOnly cookie revocation so user logouts clean up DB rows
 * and clear the first-party cookie across all portals.
 */
export async function revokeServerSession(
  accessToken?: string | null,
  refreshToken?: string | null
): Promise<void> {
  const headers: Record<string, string> = {};
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  await axios
    .post(
      `${getAuthApiBaseUrl()}/auth/logout`,
      refreshToken ? { refresh_token: refreshToken } : {},
      {
        withCredentials: true,
        headers,
        timeout: 8000,
      }
    )
    .catch(() => {});
}

// Response interceptor: sync AI credit headers, update network monitor, and handle 401 token refresh
apiClient.interceptors.response.use(
  (response) => {
    const startedAt = (response.config as (typeof response.config & { _networkStartAt?: number }) | undefined)
      ?._networkStartAt;
    useNetworkStore.getState().recordRequestOutcome({
      ok: true,
      ...(typeof startedAt === 'number' ? { durationMs: Math.max(0, Date.now() - startedAt) } : {}),
    });

    if (typeof window !== 'undefined' && response?.headers) {
      const guestTok = response.headers['x-guest-ai-session'] || response.headers['X-Guest-AI-Session'];
      if (guestTok) {
        try {
          const raw = localStorage.getItem('convertxai_ai_credits_v1');
          const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 };
          parsed.state = { ...(parsed.state || {}), guestSessionToken: guestTok };
          localStorage.setItem('convertxai_ai_credits_v1', JSON.stringify(parsed));
        } catch {
          // Ignore storage write errors
        }
      }
    }
    return response;
  },
  async (error: AxiosError) => {
    if (
      !error.response &&
      (error.code === 'ERR_NETWORK' ||
        error.code === 'ECONNABORTED' ||
        error.message?.includes('Network Error'))
    ) {
      useNetworkStore.getState().recordRequestOutcome({
        ok: false,
        isTimeout: error.code === 'ECONNABORTED',
      });
    }

    const originalRequest = error.config as (typeof error.config & { _retry?: boolean }) | undefined;
    const requestUrl = originalRequest?.url || '';
    const isAuthEndpoint =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/refresh') ||
      requestUrl.includes('/auth/logout');
    const authState = useAuthStore.getState();
    const hasSessionCredentials = Boolean(authState.isAuthenticated || authState.accessToken || authState.refreshToken);

    if (
      error.response?.status === 401 &&
      hasSessionCredentials &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthEndpoint
    ) {
      originalRequest._retry = true;
      try {
        const newAccessToken = await refreshAccessToken();
        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        }
        return apiClient(originalRequest);
      } catch (refreshErr) {
        if (isDefinitiveAuthRejection(refreshErr)) {
          useAuthStore.getState().logout();
          redirectToExpiredLogin();
        }
      }
    }
    return Promise.reject(error);
  }
);

Object.assign(apiClient, {
  refreshSession: (options?: { retryTransient?: boolean; force?: boolean }) => refreshAccessToken(options),
});

export default apiClient;

// ─── Upload with progress ─────────────────────────────────────────────────────
export const uploadWithProgress = (
  url: string,
  formData: FormData,
  onProgress?: (percent: number) => void
) => {
  return apiClient.post(url, formData, {
    onUploadProgress: (e) => {
      if (e.total && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    },
    timeout: 300000, // 5 minutes for uploads
  });
};

// ─── Server-Sent Events (SSE) Stream Reader ──────────────────────────────────
export async function streamSSE(
  endpoint: string,
  body: any,
  onToken: (token: string) => void,
  onDone?: (data: any) => void
): Promise<void> {
  const executeFetch = async (authToken: string | null) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('convertxai_ai_credits_v1');
        const parsed = raw ? JSON.parse(raw) : null;
        const guestTok = parsed?.state?.guestSessionToken;
        if (guestTok) {
          headers['X-Guest-AI-Session'] = guestTok;
        }
      } catch {
        // Ignore storage errors
      }
    }
    return fetch(`${API_BASE}${endpoint}`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(body),
    });
  };

  let response = await executeFetch(useAuthStore.getState().accessToken);
  const authState = useAuthStore.getState();
  const hasSessionCredentials = Boolean(authState.isAuthenticated || authState.accessToken || authState.refreshToken);

  if (response.status === 401 && hasSessionCredentials) {
    try {
      const refreshedToken = await refreshAccessToken();
      response = await executeFetch(refreshedToken);
    } catch (refreshErr) {
      if (isDefinitiveAuthRejection(refreshErr)) {
        useAuthStore.getState().logout();
        redirectToExpiredLogin();
      }
    }
  }

  if (typeof window !== 'undefined') {
    const guestTok = response.headers?.get?.('X-Guest-AI-Session');
    if (guestTok) {
      try {
        const raw = localStorage.getItem('convertxai_ai_credits_v1');
        const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 };
        parsed.state = { ...(parsed.state || {}), guestSessionToken: guestTok };
        localStorage.setItem('convertxai_ai_credits_v1', JSON.stringify(parsed));
      } catch {
        // Ignore storage write errors
      }
    }
  }

  if (!response.ok) {
    let errorData: any = {};
    try {
      errorData = await response.json();
    } catch {
      errorData = { detail: `SSE streaming failed with status ${response.status}` };
    }
    const err = new Error(errorData?.message || errorData?.detail || `SSE streaming failed with status ${response.status}`) as Error & {
      response?: { status: number; data: any };
    };
    err.response = { status: response.status, data: errorData };
    throw err;
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('Response stream is not readable');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('data: ')) {
        try {
          const parsed = JSON.parse(trimmed.slice(6));
          if (parsed.token) {
            onToken(parsed.token);
          }
          if (parsed.done && onDone) {
            onDone(parsed);
          }
        } catch {
          // Ignore partial or unparseable SSE line
        }
      }
    }
  }
}

// ─── User-Friendly Error Formatter ────────────────────────────────────────────
export function getUserFriendlyErrorMessage(err: unknown): string {
  const response = (err as AxiosError<{ detail?: string | Array<{ msg: string }>; message?: string }>)?.response;
  if (!response) {
    return 'Unable to connect to the server. Please check your connection.';
  }
  const detail = response.data?.detail ?? response.data?.message;
  if (typeof detail === 'string') {
    if (detail.includes('File not found')) return 'Requested file could not be found.';
    if (detail.includes('Empty file')) return 'Please select a valid, non-empty file.';
    if (detail.includes('too large') || detail.includes('exceeded')) return 'This file exceeds the maximum size limit.';
    if (detail.includes('Unsupported') || detail.includes('format')) return 'This file type is not supported.';
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0 && detail[0].msg) {
    return detail[0].msg;
  }
  if (response.status === 413) {
    return 'The file size is too large. Please upload a smaller file.';
  }
  if (response.status >= 500) {
    return 'Something went wrong while processing your file. Please try again.';
  }
  return 'Processing failed. Please check your file and try again.';
}
