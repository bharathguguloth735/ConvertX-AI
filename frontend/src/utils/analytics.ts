// ConvertXAI — Analytics Module (#14 from 19 essentials)
// Privacy-first, cookie-less analytics using the Beacon API.
// Fires structured events to the backend for product analytics.
// Does NOT rely on third-party trackers; all data stays in your own DB.

const ANALYTICS_ENDPOINT = '/api/stats/event';
const COOKIE_CONSENT_KEY = 'convertxai_cookie_consent';

// Check Data Protection Act consent before firing any telemetry/tracking beacon
export const hasAnalyticsConsent = (): boolean => {
  try {
    if (typeof window === 'undefined') return false;
    const cookieConsent = localStorage.getItem(COOKIE_CONSENT_KEY);
    if (cookieConsent !== 'all') return false;

    const rawAuth = localStorage.getItem('convertxai-auth') || sessionStorage.getItem('convertxai-auth');
    if (rawAuth) {
      const parsed = JSON.parse(rawAuth);
      const user = parsed?.state?.user;
      if (user?.is_minor_account) return false;
      if (user && user.analytics_consent === false) return false;
    }
    return true;
  } catch {
    return false;
  }
};

export const setAnalyticsConsentLevel = (level: 'all' | 'essential'): void => {
  try {
    localStorage.setItem(COOKIE_CONSENT_KEY, level);
    if (level === 'essential') {
      sessionStorage.removeItem('df_sid');
      _sessionId = null;
    }
    window.dispatchEvent(new CustomEvent('convertxai_cookie_consent_changed', { detail: { level } }));
  } catch {
    // Ignore storage errors
  }
};

export const withdrawAnalyticsConsent = (): void => {
  setAnalyticsConsentLevel('essential');
};

// ─── Event Types ──────────────────────────────────────────────────────────────
export type AnalyticsEvent =
  | 'page_view'
  | 'tool_start'
  | 'tool_complete'
  | 'tool_error'
  | 'file_upload'
  | 'file_download'
  | 'auth_login'
  | 'auth_register'
  | 'auth_logout'
  | 'subscription_view'
  | 'subscription_upgrade'
  | 'onboarding_start'
  | 'onboarding_complete'
  | 'onboarding_skip'
  | 'feature_click'
  | 'search'
  | 'error_boundary_triggered'
  | string;

export interface AnalyticsPayload {
  event: AnalyticsEvent;
  properties?: Record<string, string | number | boolean | null>;
  timestamp?: string;
  session_id?: string;
  page?: string;
}

// ─── Session ID (tab-scoped, anonymous) ──────────────────────────────────────
let _sessionId: string | null = null;

const getSessionId = (): string => {
  if (_sessionId) return _sessionId;
  const stored = sessionStorage.getItem('df_sid');
  if (stored) {
    _sessionId = stored;
    return _sessionId;
  }
  _sessionId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  sessionStorage.setItem('df_sid', _sessionId);
  return _sessionId;
};

// ─── Core tracker ─────────────────────────────────────────────────────────────
export const track = (event: AnalyticsEvent, properties?: AnalyticsPayload['properties']): void => {
  try {
    // Data Protection Act compliance: never track or allocate session ID without explicit analytics consent
    if (!hasAnalyticsConsent()) return;

    const payload: AnalyticsPayload = {
      event,
      properties: {
        ...properties,
        url: window.location.pathname,
        referrer: document.referrer || '',
      },
      timestamp: new Date().toISOString(),
      session_id: getSessionId(),
      page: window.location.pathname,
    };

    // Use sendBeacon for fire-and-forget analytics that survives page unload.
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    if (navigator.sendBeacon) {
      navigator.sendBeacon(ANALYTICS_ENDPOINT, blob);
    } else {
      // Fallback for environments without Beacon API (e.g., Cypress in tests)
      fetch(ANALYTICS_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => void 0); // silent — analytics must never break the app
    }
  } catch {
    // Analytics must NEVER throw errors that could break the app
  }
};

// ─── Convenience helpers ──────────────────────────────────────────────────────
export const trackPageView = (path?: string): void =>
  track('page_view', { path: path ?? window.location.pathname });

export const trackToolStart = (toolName: string, toolType?: string): void =>
  track('tool_start', { tool_name: toolName, tool_type: toolType ?? '' });

export const trackToolComplete = (toolName: string, durationMs?: number, fileSize?: number): void =>
  track('tool_complete', {
    tool_name: toolName,
    duration_ms: durationMs ?? 0,
    file_size_bytes: fileSize ?? 0,
  });

export const trackToolError = (toolName: string, errorMessage?: string): void =>
  track('tool_error', { tool_name: toolName, error_message: errorMessage ?? 'unknown' });

export const trackAuth = (action: 'login' | 'register' | 'logout', method?: string): void =>
  track(`auth_${action}`, { method: method ?? 'email' });

export const trackOnboarding = (step: 'start' | 'complete' | 'skip', stepIndex?: number): void =>
  track(`onboarding_${step}`, { step_index: stepIndex ?? 0 });

export const trackSearch = (query: string, resultCount?: number): void =>
  track('search', { query, result_count: resultCount ?? 0 });

export const trackFeatureClick = (feature: string, context?: string): void =>
  track('feature_click', { feature, context: context ?? '' });

// ─── React hook for page-level tracking ──────────────────────────────────────
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * `usePageTracking` custom hook
 *
 * Automatically records page view telemetry on React Router route transitions
 * by listening to changes in `useLocation().pathname`.
 *
 * @example
 * ```tsx
 * const AppLayout: React.FC = () => {
 *   usePageTracking();
 *   return <Outlet />;
 * };
 * ```
 */
export const usePageTracking = (): void => {
  const { pathname } = useLocation();
  useEffect(() => {
    trackPageView(pathname);
  }, [pathname]);
};

export default track;
