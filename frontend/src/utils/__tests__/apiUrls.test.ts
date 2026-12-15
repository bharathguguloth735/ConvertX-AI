import { describe, it, expect, afterEach, vi } from 'vitest';
import { buildApiUrl, buildApiWsUrl, getApiBaseUrl } from '../apiUrls';

describe('apiUrls utility', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('defaults to /api when VITE_API_URL is unset or blank', () => {
    expect(getApiBaseUrl(undefined)).toBe('/api');
    expect(getApiBaseUrl('')).toBe('/api');
    expect(getApiBaseUrl('   ')).toBe('/api');
  });

  it('strips trailing slashes from configured VITE_API_URL', () => {
    expect(getApiBaseUrl('https://convertx-ai-production.up.railway.app/api/')).toBe(
      'https://convertx-ai-production.up.railway.app/api'
    );
    expect(getApiBaseUrl('  https://convertx-ai-production.up.railway.app/api///  ')).toBe(
      'https://convertx-ai-production.up.railway.app/api'
    );
  });

  it('builds HTTP URLs for both relative and absolute VITE_API_URL bases', () => {
    expect(buildApiUrl('/jobs/123/stream-progress', '/api')).toBe('/api/jobs/123/stream-progress');
    expect(
      buildApiUrl('jobs/123/stream-progress?token=abc', 'https://convertx-ai-production.up.railway.app/api/')
    ).toBe('https://convertx-ai-production.up.railway.app/api/jobs/123/stream-progress?token=abc');
  });

  it('builds wss:// and ws:// URLs when VITE_API_URL is an absolute backend URL', () => {
    expect(
      buildApiWsUrl('/ws/notifications?token=tok', 'https://convertx-ai-production.up.railway.app/api')
    ).toBe('wss://convertx-ai-production.up.railway.app/api/ws/notifications?token=tok');

    expect(
      buildApiWsUrl('/stats/ws?client_id=usr_1', 'http://localhost:8000/api/')
    ).toBe('ws://localhost:8000/api/stats/ws?client_id=usr_1');
  });

  it('falls back to window.location protocol and host when VITE_API_URL is relative', () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...originalLocation,
        protocol: 'https:',
        host: 'convertxai.vercel.app',
      },
    });

    try {
      expect(buildApiWsUrl('/jobs/ws/job_1', '/api')).toBe(
        'wss://convertxai.vercel.app/api/jobs/ws/job_1'
      );
      expect(buildApiWsUrl('/stats/ws', '//backend.example.com/api')).toBe(
        'wss://backend.example.com/api/stats/ws'
      );
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
    }
  });

  it('reads import.meta.env.VITE_API_URL when no override argument is passed', () => {
    vi.stubEnv('VITE_API_URL', 'https://convertx-ai-production.up.railway.app/api');
    expect(buildApiUrl('/stats/viewers?client_id=abc')).toBe(
      'https://convertx-ai-production.up.railway.app/api/stats/viewers?client_id=abc'
    );
    expect(buildApiWsUrl('/workspaces/ws_1/ws?client_name=Alex')).toBe(
      'wss://convertx-ai-production.up.railway.app/api/workspaces/ws_1/ws?client_name=Alex'
    );
  });
});
