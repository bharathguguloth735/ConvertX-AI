import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act, fireEvent, cleanup } from '@testing-library/react';
import { OfflineBanner } from '../OfflineBanner';
import { useNetworkStore } from '@/store/networkStore';

describe('OfflineBanner Component & Background Network Monitor', () => {
  const originalOnLine = navigator.onLine;
  const originalConnection = (navigator as any).connection;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.useFakeTimers();
    useNetworkStore.setState({
      status: 'online',
      showReconnected: false,
      isChecking: false,
      isMonitoring: false,
      latencyMs: null,
      effectiveType: null,
      lastCheckedAt: null,
      dismissedStatus: null,
      consecutiveFailures: 0,
      consecutiveSlowProbes: 0,
      bannerHeight: 0,
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    globalThis.fetch = originalFetch;
    Object.defineProperty(navigator, 'onLine', {
      value: originalOnLine,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'connection', {
      value: originalConnection,
      configurable: true,
      writable: true,
    });
  });

  it('renders nothing initially when online', () => {
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    render(<OfflineBanner />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('renders offline banner when offline event fires', () => {
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    render(<OfflineBanner />);

    act(() => {
      window.dispatchEvent(new Event('offline'));
    });

    const statusBanner = screen.getByRole('status');
    expect(statusBanner).toBeDefined();
    expect(screen.getByText(/You are currently offline/i)).toBeDefined();
  });

  it('shows reconnected message when online event fires', () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    render(<OfflineBanner />);

    act(() => {
      window.dispatchEvent(new Event('online'));
    });

    expect(screen.getByText(/Connected back online!/i)).toBeDefined();

    // Auto-hides after timeout
    act(() => {
      vi.advanceTimersByTime(4500);
    });

    expect(screen.queryByText(/Connected back online!/i)).toBeNull();
  });

  it('displays install prompt button when beforeinstallprompt event is caught', async () => {
    render(<OfflineBanner />);

    const fakePrompt = vi.fn().mockResolvedValue(undefined);
    const event = new Event('beforeinstallprompt') as any;
    event.prompt = fakePrompt;
    event.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });

    act(() => {
      window.dispatchEvent(event);
    });

    const installButton = screen.getByRole('button', { name: /^install$/i });
    expect(installButton).toBeDefined();

    await act(async () => {
      fireEvent.click(installButton);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fakePrompt).toHaveBeenCalled();
  });

  it('displays "Your network is low" banner when NetworkInformation drops to slow connection', () => {
    const conn = new EventTarget() as EventTarget & {
      effectiveType: string;
      downlink: number;
      rtt: number;
    };
    conn.effectiveType = '4g';
    conn.downlink = 10;
    conn.rtt = 40;

    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    Object.defineProperty(navigator, 'connection', { value: conn, configurable: true });

    render(<OfflineBanner />);
    expect(screen.queryByRole('status')).toBeNull();

    act(() => {
      conn.effectiveType = '2g';
      conn.downlink = 0.35;
      conn.rtt = 1400;
      conn.dispatchEvent(new Event('change'));
    });

    expect(screen.getByText(/Your network is low\./i)).toBeInTheDocument();
    expect(screen.getByText(/\(2G\)/i)).toBeInTheDocument();
    const messageEl = screen.getByTestId('network-banner-message');
    expect(messageEl.className).toContain('whitespace-normal');
    expect(messageEl.className).not.toContain('truncate');

    act(() => {
      conn.effectiveType = '4g';
      conn.downlink = 12;
      conn.rtt = 30;
      conn.dispatchEvent(new Event('change'));
    });

    expect(screen.queryByText(/Your network is low\./i)).toBeNull();
  });

  it('detects no network access via background health probe and recovers on retry', async () => {
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(new Response(JSON.stringify({ maintenance_mode: false }), { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(<OfflineBanner />);

    // Trigger initial background probe at 1200ms
    await act(async () => {
      vi.advanceTimersByTime(1300);
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/health', expect.any(Object));
    expect(screen.getByText(/No network connection\. You are currently offline\./i)).toBeInTheDocument();

    // User clicks Retry once network recovers
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /check network connection/i }));
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/Connected back online!/i)).toBeInTheDocument();
  });

  it('requires sustained slow health probe latency (2 probes >= 2500ms) before warning "Your network is low" and clears on fast retry', async () => {
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    let resolveSlowFetch1!: (res: Response) => void;
    let resolveSlowFetch2!: (res: Response) => void;
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveSlowFetch1 = resolve;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveSlowFetch2 = resolve;
          })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok' }), { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(<OfflineBanner />);

    // Start initial background /api/health probe
    await act(async () => {
      vi.advanceTimersByTime(1250);
    });

    // Single transient spike (2600ms) does not false-alarm
    await act(async () => {
      vi.advanceTimersByTime(2600);
      resolveSlowFetch1(new Response(JSON.stringify({ status: 'ok' }), { status: 200 }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.queryByText(/Your network is low\./i)).toBeNull();

    // Confirmation probe fires after 2000ms and is also slow (2700ms)
    await act(async () => {
      vi.advanceTimersByTime(2100);
    });
    await act(async () => {
      vi.advanceTimersByTime(2700);
      resolveSlowFetch2(new Response(JSON.stringify({ status: 'ok' }), { status: 200 }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText(/Your network is low\./i)).toBeInTheDocument();

    // Fast retry clears low-network banner cleanly
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /check network connection/i }));
      await Promise.resolve();
    });

    expect(screen.queryByText(/Your network is low\./i)).toBeNull();
  });

  it('does not false-trigger low banner on fast 4g broadband with noisy browser NQE metrics or slow AI/server API responses', async () => {
    const conn = new EventTarget() as EventTarget & {
      effectiveType: string;
      downlink: number;
      rtt: number;
    };
    conn.effectiveType = '4g';
    conn.downlink = 1.2;
    conn.rtt = 500;
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    Object.defineProperty(navigator, 'connection', { value: conn, configurable: true });

    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ status: 'ok' }), { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(<OfflineBanner />);
    expect(screen.queryByText(/Your network is low\./i)).toBeNull();

    // Fast /api/health probe stays online
    await act(async () => {
      vi.advanceTimersByTime(1300);
      await Promise.resolve();
    });
    expect(screen.queryByText(/Your network is low\./i)).toBeNull();

    // Slow server-side AI/conversion response (4200ms) does not flag fast broadband as slow internet
    act(() => {
      useNetworkStore.getState().recordRequestOutcome({ ok: true, durationMs: 4200 });
    });
    expect(screen.queryByText(/Your network is low\./i)).toBeNull();
  });

  it('allows dismissing low banner without suppressing future offline alerts', () => {
    const conn = new EventTarget() as EventTarget & { effectiveType: string };
    conn.effectiveType = '2g';
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    Object.defineProperty(navigator, 'connection', { value: conn, configurable: true });

    render(<OfflineBanner />);
    expect(screen.getByText(/Your network is low\./i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /dismiss low network banner/i }));
    expect(screen.queryByRole('status')).toBeNull();

    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByText(/You are currently offline\./i)).toBeInTheDocument();
  });

  it('keeps actions inline on one row and reserves spacer height without clipping layout', () => {
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const h = this.tagName === 'ASIDE' ? 46 : 0;
      return {
        width: 390,
        height: h,
        top: 0,
        left: 0,
        bottom: h,
        right: 390,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    });

    try {
      const conn = new EventTarget() as EventTarget & { effectiveType: string };
      conn.effectiveType = '2g';
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
      Object.defineProperty(navigator, 'connection', { value: conn, configurable: true });

      render(<OfflineBanner />);

      const banner = screen.getByRole('status');
      const innerRow = banner.firstElementChild as HTMLElement;
      expect(innerRow.className).toContain('flex');
      expect(innerRow.className).toContain('items-center');
      expect(innerRow.className).toContain('justify-between');
      expect(innerRow.className).not.toContain('flex-col');

      const message = screen.getByTestId('network-banner-message');
      expect(message.className).toContain('whitespace-normal');
      expect(message.className).not.toContain('truncate');

      const spacer = screen.getByTestId('network-banner-spacer');
      expect(spacer).toHaveStyle({ height: '46px' });
      expect(document.documentElement.style.getPropertyValue('--network-banner-height')).toBe('46px');

      fireEvent.click(screen.getByRole('button', { name: /dismiss low network banner/i }));
      expect(screen.queryByTestId('network-banner-spacer')).toBeNull();
      expect(document.documentElement.style.getPropertyValue('--network-banner-height')).toBe('0px');
    } finally {
      rectSpy.mockRestore();
    }
  });
});
