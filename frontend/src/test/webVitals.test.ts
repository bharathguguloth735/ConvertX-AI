import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  rateWebVital,
  defaultBeaconReporter,
  initWebVitals,
  WebVitalMetric,
} from '@/utils/webVitals';

describe('Web Vitals Telemetry (CLS, LCP, FID, INP, FCP, TTFB)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Rating Classification Logic', () => {
    it('accurately rates CLS (Cumulative Layout Shift)', () => {
      expect(rateWebVital('CLS', 0.05)).toBe('good');
      expect(rateWebVital('CLS', 0.10)).toBe('good');
      expect(rateWebVital('CLS', 0.15)).toBe('needs-improvement');
      expect(rateWebVital('CLS', 0.35)).toBe('poor');
    });

    it('accurately rates LCP (Largest Contentful Paint)', () => {
      expect(rateWebVital('LCP', 1800)).toBe('good');
      expect(rateWebVital('LCP', 2500)).toBe('good');
      expect(rateWebVital('LCP', 3200)).toBe('needs-improvement');
      expect(rateWebVital('LCP', 4500)).toBe('poor');
    });

    it('accurately rates FID (First Input Delay)', () => {
      expect(rateWebVital('FID', 45)).toBe('good');
      expect(rateWebVital('FID', 100)).toBe('good');
      expect(rateWebVital('FID', 220)).toBe('needs-improvement');
      expect(rateWebVital('FID', 400)).toBe('poor');
    });

    it('accurately rates FCP and TTFB', () => {
      expect(rateWebVital('FCP', 1200)).toBe('good');
      expect(rateWebVital('FCP', 2500)).toBe('needs-improvement');
      expect(rateWebVital('FCP', 3500)).toBe('poor');

      expect(rateWebVital('TTFB', 400)).toBe('good');
      expect(rateWebVital('TTFB', 1200)).toBe('needs-improvement');
      expect(rateWebVital('TTFB', 2200)).toBe('poor');

      expect(rateWebVital('INP', 150)).toBe('good');
      expect(rateWebVital('INP', 350)).toBe('needs-improvement');
      expect(rateWebVital('INP', 650)).toBe('poor');
    });
  });

  describe('Beacon & Telemetry Dispatch', () => {
    it('dispatches metrics using navigator.sendBeacon when available', () => {
      const sendBeaconSpy = vi.fn().mockReturnValue(true);
      (navigator as any).sendBeacon = sendBeaconSpy;

      const sampleMetric: WebVitalMetric = {
        name: 'LCP',
        value: 1850,
        rating: 'good',
        path: '/tools/pdf/merge',
        timestamp: Date.now(),
      };

      defaultBeaconReporter(sampleMetric, '/api/telemetry/vitals');

      expect(sendBeaconSpy).toHaveBeenCalledTimes(1);
      expect(sendBeaconSpy.mock.calls[0][0]).toBe('/api/telemetry/vitals');
      expect(sendBeaconSpy.mock.calls[0][1]).toBeInstanceOf(Blob);
    });

    it('falls back to fetch with keepalive when sendBeacon is unavailable', () => {
      (navigator as any).sendBeacon = undefined;
      const fetchSpy = vi.fn().mockResolvedValue(new Response('ok'));
      global.fetch = fetchSpy;

      const sampleMetric: WebVitalMetric = {
        name: 'CLS',
        value: 0.04,
        rating: 'good',
        path: '/',
        timestamp: Date.now(),
      };

      defaultBeaconReporter(sampleMetric, '/api/telemetry/vitals');

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy.mock.calls[0][0]).toBe('/api/telemetry/vitals');
      expect(fetchSpy.mock.calls[0][1].keepalive).toBe(true);
    });
  });

  describe('Observer Initialization & Teardown', () => {
    it('returns a cleanup function without throwing in test environment', () => {
      const customReporter = vi.fn();
      const cleanup = initWebVitals(customReporter);

      expect(typeof cleanup).toBe('function');
      expect(() => cleanup()).not.toThrow();
    });

    it('captures FCP, LCP, CLS, and TTFB metrics when PerformanceObserver fires', () => {
      const callbacks: Record<string, (list: any) => void> = {};
      const disconnectSpy = vi.fn();
      const MockPO = vi.fn().mockImplementation((cb: (list: any) => void) => ({
        observe: vi.fn(({ type }: { type: string }) => {
          callbacks[type] = cb;
        }),
        disconnect: disconnectSpy,
      }));
      (globalThis as any).PerformanceObserver = MockPO;
      vi.spyOn(performance, 'getEntriesByType').mockReturnValueOnce([
        { requestStart: 100, responseStart: 280 } as PerformanceNavigationTiming,
      ]);

      const reporter = vi.fn();
      const cleanup = initWebVitals(reporter);

      // Trigger paint (FCP)
      callbacks['paint']?.({ getEntriesByName: () => [{ startTime: 650 }] });
      // Trigger LCP, CLS, and INP and simulate tab hidden
      callbacks['largest-contentful-paint']?.({ getEntries: () => [{ startTime: 1420 }] });
      callbacks['layout-shift']?.({ getEntries: () => [{ hadRecentInput: false, value: 0.03 }] });
      callbacks['event']?.({ getEntries: () => [{ interactionId: 7, duration: 132 }] });
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      window.dispatchEvent(new Event('visibilitychange'));

      const reportedNames = reporter.mock.calls.map((c) => c[0].name);
      expect(reportedNames).toContain('TTFB');
      expect(reportedNames).toContain('FCP');
      expect(reportedNames).toContain('LCP');
      expect(reportedNames).toContain('CLS');
      expect(reportedNames).toContain('INP');

      cleanup();
      expect(disconnectSpy).toHaveBeenCalled();
    });
  });
});
