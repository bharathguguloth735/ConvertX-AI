import { create } from 'zustand';

export type NetworkQualityStatus = 'online' | 'low' | 'offline';

export interface NetworkInformationLike extends EventTarget {
  effectiveType?: 'slow-2g' | '2g' | '3g' | '4g' | string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
  addEventListener: (type: 'change', listener: () => void) => void;
  removeEventListener: (type: 'change', listener: () => void) => void;
}

export const LOW_NETWORK_LATENCY_MS = 2500;
export const PROBE_TIMEOUT_MS = 6000;
export const NORMAL_PROBE_INTERVAL_MS = 15000;
export const OFFLINE_PROBE_INTERVAL_MS = 6000;
export const SLOW_CONFIRM_INTERVAL_MS = 2000;
export const SLOW_PROBES_REQUIRED = 2;

const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
const HEALTH_PROBE_URL = `${API_BASE_URL}/health`;

export function getNavigatorConnection(): NetworkInformationLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    connection?: NetworkInformationLike;
    mozConnection?: NetworkInformationLike;
    webkitConnection?: NetworkInformationLike;
  };
  return nav.connection || nav.mozConnection || nav.webkitConnection || null;
}

export function isLowConnectionInfo(conn: NetworkInformationLike | null): boolean {
  if (!conn) return false;
  const effectiveType = conn.effectiveType?.toLowerCase();
  if (effectiveType === 'slow-2g' || effectiveType === '2g') {
    return true;
  }
  if (effectiveType === '3g') {
    const hasFastMetrics =
      typeof conn.downlink === 'number' &&
      conn.downlink >= 2.0 &&
      typeof conn.rtt === 'number' &&
      conn.rtt > 0 &&
      conn.rtt < 300;
    if (hasFastMetrics) return false;
    const hasSlowDownlink = typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 1.0;
    const hasHighRtt = typeof conn.rtt === 'number' && conn.rtt >= 600;
    return hasSlowDownlink || hasHighRtt || (typeof conn.downlink !== 'number' && typeof conn.rtt !== 'number');
  }
  // Ignore noisy Chromium NQE 4g bucket estimates unless BOTH severe RTT and sub-Mbps downlink appear together.
  if (
    typeof conn.downlink === 'number' &&
    conn.downlink > 0 &&
    conn.downlink < 0.75 &&
    typeof conn.rtt === 'number' &&
    conn.rtt >= 900
  ) {
    return true;
  }
  return false;
}

function isSevereCellularConnection(conn: NetworkInformationLike | null): boolean {
  const effectiveType = conn?.effectiveType?.toLowerCase();
  return effectiveType === 'slow-2g' || effectiveType === '2g';
}

export interface NetworkState {
  status: NetworkQualityStatus;
  showReconnected: boolean;
  isChecking: boolean;
  isMonitoring: boolean;
  latencyMs: number | null;
  effectiveType: string | null;
  lastCheckedAt: number | null;
  dismissedStatus: Exclude<NetworkQualityStatus, 'online'> | null;
  consecutiveFailures: number;
  consecutiveSlowProbes: number;
  bannerHeight: number;

  syncBrowserState: (source?: 'mount' | 'online' | 'offline' | 'connection') => void;
  checkNetworkStatus: () => Promise<NetworkQualityStatus>;
  recordRequestOutcome: (outcome: { ok: boolean; durationMs?: number; isTimeout?: boolean }) => void;
  startMonitoring: () => () => void;
  dismissBanner: () => void;
  hideReconnected: () => void;
  setBannerHeight: (height: number) => void;
}

let reconnectedTimer: ReturnType<typeof setTimeout> | null = null;
let probeTimer: ReturnType<typeof setTimeout> | null = null;
let inFlightProbe: Promise<NetworkQualityStatus> | null = null;
let activeListeners = 0;
let teardownListeners: (() => void) | null = null;

function clearReconnectedTimer() {
  if (reconnectedTimer) {
    clearTimeout(reconnectedTimer);
    reconnectedTimer = null;
  }
}

function clearProbeTimer() {
  if (probeTimer) {
    clearTimeout(probeTimer);
    probeTimer = null;
  }
}

function getInitialStatus(): NetworkQualityStatus {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'offline';
  }
  return isLowConnectionInfo(getNavigatorConnection()) ? 'low' : 'online';
}

export const useNetworkStore = create<NetworkState>((set, get) => {
  const triggerReconnectedBanner = () => {
    clearReconnectedTimer();
    set({ showReconnected: true });
    reconnectedTimer = setTimeout(() => {
      set({ showReconnected: false });
      reconnectedTimer = null;
    }, 4000);
  };

  const scheduleNextProbe = () => {
    clearProbeTimer();
    if (activeListeners <= 0 || typeof window === 'undefined') return;
    const { status, consecutiveSlowProbes } = get();
    const delay =
      status === 'offline'
        ? OFFLINE_PROBE_INTERVAL_MS
        : status === 'online' && consecutiveSlowProbes > 0
          ? SLOW_CONFIRM_INTERVAL_MS
          : NORMAL_PROBE_INTERVAL_MS;
    probeTimer = setTimeout(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        void get().checkNetworkStatus().finally(() => {
          scheduleNextProbe();
        });
      } else {
        scheduleNextProbe();
      }
    }, delay);
  };

  return {
    status: getInitialStatus(),
    showReconnected: false,
    isChecking: false,
    isMonitoring: false,
    latencyMs: null,
    effectiveType: getNavigatorConnection()?.effectiveType ?? null,
    lastCheckedAt: null,
    dismissedStatus: null,
    consecutiveFailures: 0,
    consecutiveSlowProbes: 0,
    bannerHeight: 0,

    syncBrowserState: (source = 'mount') => {
      const conn = getNavigatorConnection();
      const effectiveType = conn?.effectiveType ?? null;
      const lowByConn = isLowConnectionInfo(conn);
      const prevStatus = get().status;

      if (source === 'offline' || (source !== 'online' && typeof navigator !== 'undefined' && navigator.onLine === false)) {
        clearReconnectedTimer();
        set({
          status: 'offline',
          showReconnected: false,
          effectiveType,
          consecutiveSlowProbes: 0,
          dismissedStatus: prevStatus === 'offline' ? get().dismissedStatus : null,
        });
        return;
      }

      if (source === 'online') {
        const nextStatus: NetworkQualityStatus = lowByConn ? 'low' : 'online';
        set({
          status: nextStatus,
          effectiveType,
          consecutiveFailures: 0,
          consecutiveSlowProbes: 0,
          dismissedStatus: null,
        });
        if (prevStatus === 'offline' && nextStatus === 'online') {
          triggerReconnectedBanner();
        }
        return;
      }

      const slowByConfirmedProbe =
        prevStatus === 'low' && get().consecutiveSlowProbes >= SLOW_PROBES_REQUIRED;
      const nextStatus: NetworkQualityStatus = lowByConn
        ? 'low'
        : source === 'mount'
          ? 'online'
          : slowByConfirmedProbe
            ? 'low'
            : 'online';

      set({
        status: nextStatus,
        effectiveType,
        ...(source === 'mount'
          ? { showReconnected: false, dismissedStatus: null, consecutiveFailures: 0, consecutiveSlowProbes: 0 }
          : {}),
        ...(prevStatus !== nextStatus ? { dismissedStatus: null } : {}),
      });
    },

    checkNetworkStatus: async () => {
      if (inFlightProbe) return inFlightProbe;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        clearReconnectedTimer();
        set({
          status: 'offline',
          showReconnected: false,
          isChecking: false,
          lastCheckedAt: Date.now(),
        });
        return 'offline';
      }

      if (typeof fetch !== 'function') {
        return get().status;
      }

      inFlightProbe = (async () => {
        const conn = getNavigatorConnection();
        const effectiveType = conn?.effectiveType ?? null;
        const lowByConn = isLowConnectionInfo(conn);
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timeoutId = controller
          ? setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS)
          : null;
        const startedAt = Date.now();

        set({ isChecking: true, effectiveType });

        try {
          const response = await fetch(HEALTH_PROBE_URL, {
            method: 'GET',
            cache: 'no-store',
            credentials: 'same-origin',
            ...(controller ? { signal: controller.signal } : {}),
          });

          const durationMs = Math.max(0, Math.round(Date.now() - startedAt));
          const prevStatus = get().status;

          // Gateway timeouts/errors can occur when upstream connectivity stalls
          if (response.status === 502 || response.status === 503 || response.status === 504) {
            const failures = get().consecutiveFailures + 1;
            const nextStatus: NetworkQualityStatus = failures >= 2 ? 'offline' : 'low';
            set({
              status: nextStatus,
              isChecking: false,
              latencyMs: durationMs,
              lastCheckedAt: Date.now(),
              consecutiveFailures: failures,
              ...(prevStatus !== nextStatus ? { dismissedStatus: null, showReconnected: false } : {}),
            });
            return nextStatus;
          }

          const isSlowResponse = durationMs >= LOW_NETWORK_LATENCY_MS;
          const nextSlowProbes = isSlowResponse ? get().consecutiveSlowProbes + 1 : 0;
          // Only trust NetworkInformation over a fast <2.5s health probe if the link is explicitly 2G/slow-2G.
          const overrideSlowConn =
            isSevereCellularConnection(conn) || (lowByConn && isSlowResponse);
          const nextStatus: NetworkQualityStatus =
            overrideSlowConn || nextSlowProbes >= SLOW_PROBES_REQUIRED ? 'low' : 'online';

          set({
            status: nextStatus,
            isChecking: false,
            latencyMs: durationMs,
            effectiveType,
            lastCheckedAt: Date.now(),
            consecutiveFailures: 0,
            consecutiveSlowProbes: nextSlowProbes,
            ...(prevStatus !== nextStatus ? { dismissedStatus: null } : {}),
          });

          if (prevStatus === 'offline' && nextStatus === 'online') {
            triggerReconnectedBanner();
          } else if (nextStatus === 'low') {
            clearReconnectedTimer();
            set({ showReconnected: false });
          }

          return nextStatus;
        } catch (err) {
          // Ignore unmocked relative URL resolution errors in JSDOM/Node unit test environments
          if (err instanceof TypeError && /Failed to parse URL|Invalid URL/i.test(err.message)) {
            set({ isChecking: false, lastCheckedAt: Date.now() });
            return get().status;
          }

          const isTimeout = err instanceof Error && err.name === 'AbortError';
          const failures = get().consecutiveFailures + 1;
          const prevStatus = get().status;
          const nextStatus: NetworkQualityStatus =
            (typeof navigator !== 'undefined' && navigator.onLine === false) ||
            !isTimeout ||
            failures >= 2
              ? 'offline'
              : 'low';

          clearReconnectedTimer();
          set({
            status: nextStatus,
            showReconnected: false,
            isChecking: false,
            lastCheckedAt: Date.now(),
            consecutiveFailures: failures,
            ...(prevStatus !== nextStatus ? { dismissedStatus: null } : {}),
          });
          return nextStatus;
        } finally {
          if (timeoutId) clearTimeout(timeoutId);
          inFlightProbe = null;
        }
      })();

      return inFlightProbe;
    },

    recordRequestOutcome: ({ ok, durationMs, isTimeout }) => {
      const prevStatus = get().status;
      const conn = getNavigatorConnection();
      const lowByConn = isLowConnectionInfo(conn);

      if (!ok) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          clearReconnectedTimer();
          set({
            status: 'offline',
            showReconnected: false,
            dismissedStatus: prevStatus === 'offline' ? get().dismissedStatus : null,
          });
          return;
        }
        if (isTimeout) {
          const failures = get().consecutiveFailures + 1;
          const nextStatus: NetworkQualityStatus = failures >= 2 ? 'offline' : 'low';
          clearReconnectedTimer();
          set({
            status: nextStatus,
            showReconnected: false,
            consecutiveFailures: failures,
            ...(prevStatus !== nextStatus ? { dismissedStatus: null } : {}),
          });
          return;
        }
        if (get().isMonitoring) {
          void get().checkNetworkStatus();
        }
        return;
      }

      // Do not treat heavy backend compute durations (AI/PDF/uploads) on ok responses as slow internet;
      // only recover cleanly to 'online' when a request completes quickly or trust confirmed slow probes.
      const isFastApiResponse = typeof durationMs !== 'number' || durationMs < LOW_NETWORK_LATENCY_MS;
      const shouldRecoverOnline = isFastApiResponse && !lowByConn;
      const nextStatus: NetworkQualityStatus =
        prevStatus === 'offline'
          ? shouldRecoverOnline
            ? 'online'
            : 'low'
          : prevStatus === 'low' && shouldRecoverOnline
            ? 'online'
            : prevStatus;

      set({
        status: nextStatus,
        consecutiveFailures: 0,
        ...(isFastApiResponse ? { consecutiveSlowProbes: 0 } : {}),
        lastCheckedAt: Date.now(),
        ...(prevStatus !== nextStatus ? { dismissedStatus: null } : {}),
      });

      if (prevStatus === 'offline' && nextStatus === 'online') {
        triggerReconnectedBanner();
      }
    },

    startMonitoring: () => {
      activeListeners += 1;
      get().syncBrowserState('mount');

      if (activeListeners === 1 && typeof window !== 'undefined') {
        set({ isMonitoring: true });

        const handleOnline = () => {
          get().syncBrowserState('online');
          scheduleNextProbe();
          if (typeof navigator === 'undefined' || navigator.onLine !== false) {
            void get().checkNetworkStatus();
          }
        };

        const handleOffline = () => {
          get().syncBrowserState('offline');
          scheduleNextProbe();
        };

        const handleConnectionChange = () => {
          get().syncBrowserState('connection');
          scheduleNextProbe();
        };

        const handleFocusOrVisible = () => {
          if (typeof document === 'undefined' || !document.hidden) {
            void get().checkNetworkStatus();
          }
        };

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        window.addEventListener('focus', handleFocusOrVisible);
        document.addEventListener('visibilitychange', handleFocusOrVisible);

        const conn = getNavigatorConnection();
        conn?.addEventListener('change', handleConnectionChange);

        const initialProbeTimer = setTimeout(() => {
          if (typeof document === 'undefined' || !document.hidden) {
            void get().checkNetworkStatus().finally(() => {
              scheduleNextProbe();
            });
          }
        }, 1200);
        scheduleNextProbe();

        teardownListeners = () => {
          clearTimeout(initialProbeTimer);
          clearProbeTimer();
          clearReconnectedTimer();
          window.removeEventListener('online', handleOnline);
          window.removeEventListener('offline', handleOffline);
          window.removeEventListener('focus', handleFocusOrVisible);
          document.removeEventListener('visibilitychange', handleFocusOrVisible);
          conn?.removeEventListener('change', handleConnectionChange);
          set({ isMonitoring: false });
          teardownListeners = null;
        };
      }

      return () => {
        activeListeners = Math.max(0, activeListeners - 1);
        if (activeListeners === 0 && teardownListeners) {
          teardownListeners();
        }
      };
    },

    dismissBanner: () => {
      const current = get().status;
      if (current === 'offline' || current === 'low') {
        set({ dismissedStatus: current });
      }
    },

    hideReconnected: () => {
      clearReconnectedTimer();
      set({ showReconnected: false });
    },

    setBannerHeight: (height: number) => {
      const normalized = Number.isFinite(height) && height > 0 ? Math.ceil(height) : 0;
      if (get().bannerHeight !== normalized) {
        set({ bannerHeight: normalized });
      }
    },
  };
});
