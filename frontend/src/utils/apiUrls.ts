/**
 * ConvertXAI — API & WebSocket URL Resolution Helpers
 *
 * Ensures REST, SSE, and WebSocket endpoints all honor `VITE_API_URL`
 * (e.g., when the frontend is hosted on Vercel and the backend on Railway),
 * while preserving same-origin `/api` defaults for local dev and Docker Nginx.
 */

/**
 * Returns the normalized HTTP(S) API base URL without trailing slashes.
 * Defaults to `'/api'` when `VITE_API_URL` is unset or blank.
 */
export function getApiBaseUrl(configuredBase: unknown = import.meta.env.VITE_API_URL): string {
  const raw = typeof configuredBase === 'string' ? configuredBase.trim() : '';
  if (!raw) return '/api';
  const normalized = raw.replace(/\/+$/, '');
  return normalized || '/';
}

/**
 * Returns the base URL for cookie-bearing authentication calls (/auth/login, /auth/refresh, /auth/logout, /auth/me).
 * When the frontend runs over HTTPS on a different origin from `VITE_API_URL` (e.g., Vercel -> Railway),
 * uses same-origin `'/api'` so Vercel's `/api/auth/*` rewrite sets and forwards first-party `HttpOnly` cookies
 * even when browsers block third-party cookies. Heavy file uploads stay on `getApiBaseUrl()`.
 */
export function getAuthApiBaseUrl(
  configuredBase: unknown = import.meta.env.VITE_API_URL,
  currentLocation: { protocol?: string; origin?: string } | undefined = typeof window !== 'undefined'
    ? window.location
    : undefined
): string {
  const apiBase = getApiBaseUrl(configuredBase);
  if (!apiBase || apiBase.startsWith('/')) {
    return apiBase;
  }

  if (currentLocation?.protocol === 'https:' && currentLocation.origin) {
    try {
      const apiOrigin = new URL(apiBase).origin;
      if (apiOrigin !== currentLocation.origin) {
        return '/api';
      }
    } catch {
      // Ignore malformed configured URLs and keep apiBase fallback
    }
  }

  return apiBase;
}

/**
 * Returns true if the request path targets credentialed `/auth/*` routes (excluding OAuth browser redirects).
 */
export function isAuthCredentialPath(path?: string | null): boolean {
  if (!path || typeof path !== 'string') return false;
  return /^\/?auth\/(?!oauth\/)/i.test(path.trim());
}

/**
 * Builds an HTTP(S) API URL (for fetch/axios/EventSource) under the configured API base.
 */
export function buildApiUrl(path: string, configuredBase: unknown = import.meta.env.VITE_API_URL): string {
  const base = getApiBaseUrl(configuredBase);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return base === '/' ? normalizedPath : `${base}${normalizedPath}`;
}

/**
 * Resolves a backend asset/download URL (e.g. `/api/files/download/...` or `/files/...`)
 * against the configured API base so cross-origin frontends (like Vercel -> Railway)
 * never treat backend download links as frontend SPA routes, while leaving
 * `http(s)://`, `//`, `blob:`, and `data:` URLs untouched.
 */
export function resolveApiAssetUrl(
  url: string,
  configuredBase: unknown = import.meta.env.VITE_API_URL
): string {
  if (!url || typeof url !== 'string') {
    return url || '';
  }

  const trimmed = url.trim();
  if (!trimmed) {
    return '';
  }

  if (/^(?:https?:)?\/\/|^(?:blob|data):/i.test(trimmed)) {
    return trimmed;
  }

  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const base = getApiBaseUrl(configuredBase);

  if (normalizedPath === '/api' || normalizedPath.startsWith('/api/') || normalizedPath.startsWith('/api?')) {
    if (base === '/') {
      return normalizedPath;
    }
    if (base === '/api' || /\/api$/i.test(base)) {
      const suffix = normalizedPath.slice(4);
      return `${base}${suffix}`;
    }
    return `${base}${normalizedPath}`;
  }

  return buildApiUrl(normalizedPath, configuredBase);
}

/**
 * Builds a WebSocket (`ws:` / `wss:`) URL under the configured API base.
 * Converts `http://` -> `ws://` and `https://` -> `wss://`, or uses `window.location`
 * when `VITE_API_URL` is a relative path such as `'/api'`.
 */
export function buildApiWsUrl(path: string, configuredBase: unknown = import.meta.env.VITE_API_URL): string {
  const resolved = buildApiUrl(path, configuredBase);

  if (/^wss?:\/\//i.test(resolved)) {
    return resolved;
  }

  if (/^https?:\/\//i.test(resolved)) {
    return resolved.replace(/^http/i, 'ws');
  }

  const protocol = typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss:' : 'ws:';

  if (resolved.startsWith('//')) {
    return `${protocol}${resolved}`;
  }

  const host = typeof window !== 'undefined' && window.location.host ? window.location.host : 'localhost';
  return `${protocol}//${host}${resolved}`;
}
