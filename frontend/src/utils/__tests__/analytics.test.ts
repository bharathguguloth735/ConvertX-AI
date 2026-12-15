import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('react-router-dom', () => ({
  useLocation: vi.fn(() => ({ pathname: '/tools/pdf/merge' })),
}));

describe('analytics', () => {
  let sendBeaconSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    sendBeaconSpy = vi.fn(() => true);
    Object.defineProperty(navigator, 'sendBeacon', {
      value: sendBeaconSpy,
      writable: true,
      configurable: true,
    });
    sessionStorage.clear();
    localStorage.clear();
    localStorage.setItem('convertxai_cookie_consent', 'all');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.resetModules();
  });

  it('track() sends a beacon with correct event structure', async () => {
    const { track } = await import('../analytics');
    track('page_view', { path: '/home' });
    expect(sendBeaconSpy).toHaveBeenCalledOnce();
    const [url, blob] = sendBeaconSpy.mock.calls[0];
    expect(url).toBe('/api/stats/event');
    expect(blob).toBeInstanceOf(Blob);
  });

  it('track() creates and persists a session ID in sessionStorage', async () => {
    const { track } = await import('../analytics');
    track('page_view');
    const sid = sessionStorage.getItem('df_sid');
    expect(sid).toBeTruthy();
    expect(sid!.length).toBeGreaterThan(5);
  });

  it('trackToolStart() sends tool_start event with tool_name', async () => {
    const { trackToolStart } = await import('../analytics');
    trackToolStart('PDF Merge', 'pdf');
    expect(sendBeaconSpy).toHaveBeenCalledOnce();
    const [, blob] = sendBeaconSpy.mock.calls[0];
    const text = await (blob as Blob).text();
    const payload = JSON.parse(text);
    expect(payload.event).toBe('tool_start');
    expect(payload.properties.tool_name).toBe('PDF Merge');
  });

  it('trackToolComplete() includes duration and file size', async () => {
    const { trackToolComplete } = await import('../analytics');
    trackToolComplete('OCR', 1500, 2048);
    const [, blob] = sendBeaconSpy.mock.calls[0];
    const text = await (blob as Blob).text();
    const payload = JSON.parse(text);
    expect(payload.event).toBe('tool_complete');
    expect(payload.properties.duration_ms).toBe(1500);
    expect(payload.properties.file_size_bytes).toBe(2048);
  });

  it('trackAuth() formats event name correctly', async () => {
    const { trackAuth } = await import('../analytics');
    trackAuth('login', 'google');
    const [, blob] = sendBeaconSpy.mock.calls[0];
    const text = await (blob as Blob).text();
    expect(JSON.parse(text).event).toBe('auth_login');
  });

  it('trackSearch() sends search event with query and resultCount', async () => {
    const { trackSearch } = await import('../analytics');
    trackSearch('pdf merge', 5);
    const [, blob] = sendBeaconSpy.mock.calls[0];
    const text = await (blob as Blob).text();
    const payload = JSON.parse(text);
    expect(payload.event).toBe('search');
    expect(payload.properties.query).toBe('pdf merge');
    expect(payload.properties.result_count).toBe(5);
  });

  it('track() never throws even if sendBeacon fails', async () => {
    sendBeaconSpy.mockImplementation(() => { throw new Error('Beacon failed'); });
    const { track } = await import('../analytics');
    expect(() => track('page_view')).not.toThrow();
  });

  it('blocks analytics beacons and session ID creation when DPDP cookie consent is essential/unset or user is minor', async () => {
    localStorage.removeItem('convertxai_cookie_consent');
    const { track, withdrawAnalyticsConsent } = await import('../analytics');
    track('page_view', { path: '/' });
    expect(sendBeaconSpy).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('df_sid')).toBeNull();

    localStorage.setItem('convertxai_cookie_consent', 'essential');
    track('tool_start', { tool_name: 'Merge' });
    expect(sendBeaconSpy).not.toHaveBeenCalled();

    // Minor account (<18) stays strictly non-tracked even if local cookieconsent was set 'all'
    localStorage.setItem('convertxai_cookie_consent', 'all');
    localStorage.setItem(
      'convertxai-auth',
      JSON.stringify({ state: { user: { id: 'm1', is_minor_account: true, analytics_consent: false } } })
    );
    track('page_view', { path: '/tools' });
    expect(sendBeaconSpy).not.toHaveBeenCalled();

    // Withdrawal clears session id & reverts to essential
    localStorage.removeItem('convertxai-auth');
    sessionStorage.setItem('df_sid', 'temp_sid_123');
    withdrawAnalyticsConsent();
    expect(localStorage.getItem('convertxai_cookie_consent')).toBe('essential');
    expect(sessionStorage.getItem('df_sid')).toBeNull();
  });
});
