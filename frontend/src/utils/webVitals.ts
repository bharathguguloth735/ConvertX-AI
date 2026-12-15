/**
 * ConvertXAI — Core Web Vitals Performance Telemetry (CLS, LCP, FID, INP, FCP, TTFB)
 * Captures real user performance metrics using standard browser PerformanceObserver APIs
 * and dispatches telemetry via non-blocking navigator.sendBeacon.
 */

export type WebVitalName = 'CLS' | 'LCP' | 'FID' | 'INP' | 'FCP' | 'TTFB';
export type WebVitalRating = 'good' | 'needs-improvement' | 'poor';

export interface WebVitalMetric {
  name: WebVitalName;
  value: number;
  rating: WebVitalRating;
  delta?: number;
  id?: string;
  path?: string;
  navigationType?: string;
  timestamp: number;
}

export type WebVitalReporter = (metric: WebVitalMetric) => void;

/**
 * Standard Google Web Vitals Rating Thresholds
 */
export function rateWebVital(name: WebVitalName, value: number): WebVitalRating {
  switch (name) {
    case 'CLS':
      return value <= 0.1 ? 'good' : value <= 0.25 ? 'needs-improvement' : 'poor';
    case 'LCP':
      return value <= 2500 ? 'good' : value <= 4000 ? 'needs-improvement' : 'poor';
    case 'FID':
      return value <= 100 ? 'good' : value <= 300 ? 'needs-improvement' : 'poor';
    case 'INP':
      return value <= 200 ? 'good' : value <= 500 ? 'needs-improvement' : 'poor';
    case 'FCP':
      return value <= 1800 ? 'good' : value <= 3000 ? 'needs-improvement' : 'poor';
    case 'TTFB':
      return value <= 800 ? 'good' : value <= 1800 ? 'needs-improvement' : 'poor';
    default:
      return 'good';
  }
}

/**
 * Dispatches metric payload via navigator.sendBeacon or non-blocking fetch with keepalive.
 */
export function defaultBeaconReporter(metric: WebVitalMetric, endpoint = '/api/telemetry/vitals'): void {
  const payload = JSON.stringify(metric);

  if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    const blob = new Blob([payload], { type: 'application/json' });
    navigator.sendBeacon(endpoint, blob);
  } else if (typeof fetch === 'function') {
    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {
      // Non-blocking telemetry failure is silently ignored
    });
  }
}

/**
 * Initialize Web Vitals Performance Observers in the browser environment.
 */
export function initWebVitals(onReport: WebVitalReporter = (m) => defaultBeaconReporter(m)): () => void {
  if (typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') {
    return () => {};
  }

  const cleanups: Array<() => void> = [];

  const createMetric = (name: WebVitalName, rawValue: number, id?: string): WebVitalMetric => {
    const value = name === 'CLS' ? Number(rawValue.toFixed(4)) : Math.round(rawValue);
    const path = typeof window !== 'undefined' ? window.location.pathname : '/';
    return {
      name,
      value,
      rating: rateWebVital(name, value),
      id: id || `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      path,
      timestamp: Date.now(),
    };
  };

  // 1. First Contentful Paint (FCP)
  try {
    const fcpObserver = new PerformanceObserver((entryList) => {
      const entry = entryList.getEntriesByName('first-contentful-paint')[0];
      if (entry) {
        onReport(createMetric('FCP', entry.startTime));
        fcpObserver.disconnect();
      }
    });
    fcpObserver.observe({ type: 'paint', buffered: true });
    cleanups.push(() => fcpObserver.disconnect());
  } catch {}

  // 2. Largest Contentful Paint (LCP)
  try {
    let latestLcp = 0;
    const lcpObserver = new PerformanceObserver((entryList) => {
      const entries = entryList.getEntries();
      const lastEntry = entries[entries.length - 1];
      if (lastEntry) {
        latestLcp = lastEntry.startTime;
      }
    });
    lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });

    const reportLcp = () => {
      if (latestLcp > 0) {
        onReport(createMetric('LCP', latestLcp));
        latestLcp = 0;
      }
    };
    const onLcpVisibility = () => {
      if (document.visibilityState === 'hidden') reportLcp();
    };
    window.addEventListener('visibilitychange', onLcpVisibility);
    cleanups.push(() => {
      window.removeEventListener('visibilitychange', onLcpVisibility);
      lcpObserver.disconnect();
    });
  } catch {}

  // 3. Cumulative Layout Shift (CLS)
  try {
    let clsValue = 0;
    let clsReported = false;
    const clsObserver = new PerformanceObserver((entryList) => {
      for (const entry of entryList.getEntries() as any[]) {
        if (!entry.hadRecentInput) {
          clsValue += entry.value;
        }
      }
    });
    clsObserver.observe({ type: 'layout-shift', buffered: true });

    const reportCls = () => {
      if (!clsReported && clsValue >= 0) {
        clsReported = true;
        onReport(createMetric('CLS', clsValue));
      }
    };
    const onClsVisibility = () => {
      if (document.visibilityState === 'hidden') reportCls();
    };
    window.addEventListener('visibilitychange', onClsVisibility);
    cleanups.push(() => {
      window.removeEventListener('visibilitychange', onClsVisibility);
      clsObserver.disconnect();
    });
  } catch {}

  // 4. Interaction to Next Paint (INP) — tracks worst interactive event latency
  try {
    let maxInp = 0;
    let inpReported = false;
    const inpObserver = new PerformanceObserver((entryList) => {
      for (const entry of entryList.getEntries() as any[]) {
        if (typeof entry.interactionId === 'number' && entry.interactionId === 0) {
          continue;
        }
        const duration = Number(entry.duration ?? 0);
        if (duration > maxInp) {
          maxInp = duration;
        }
      }
    });
    (inpObserver.observe as any)({ type: 'event', buffered: true, durationThreshold: 40 });

    const reportInp = () => {
      if (!inpReported && maxInp > 0) {
        inpReported = true;
        onReport(createMetric('INP', maxInp));
      }
    };
    const onInpVisibility = () => {
      if (document.visibilityState === 'hidden') reportInp();
    };
    window.addEventListener('visibilitychange', onInpVisibility);
    window.addEventListener('pagehide', reportInp);
    cleanups.push(() => {
      window.removeEventListener('visibilitychange', onInpVisibility);
      window.removeEventListener('pagehide', reportInp);
      inpObserver.disconnect();
    });
  } catch {}

  // 5. Time to First Byte (TTFB)
  try {
    const navEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (navEntries.length > 0) {
      const nav = navEntries[0];
      const ttfb = nav.responseStart - nav.requestStart;
      if (ttfb > 0) {
        onReport(createMetric('TTFB', ttfb));
      }
    }
  } catch {}

  return () => {
    cleanups.forEach((c) => c());
  };
}
