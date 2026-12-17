import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  buildApiUrl,
  buildApiWsUrl,
  getApiBaseUrl,
  getAuthApiBaseUrl,
  isAuthCredentialPath,
  resolveApiAssetUrl,
} from '../apiUrls';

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

  it('resolves backend asset and download URLs across relative and cross-origin deployments', () => {
    expect(resolveApiAssetUrl('/api/files/download/123/out.pdf?token=sig', undefined)).toBe(
      '/api/files/download/123/out.pdf?token=sig'
    );
    expect(
      resolveApiAssetUrl(
        '/api/files/download/123/out.pdf?token=sig',
        'https://convertx-ai-production.up.railway.app/api/'
      )
    ).toBe('https://convertx-ai-production.up.railway.app/api/files/download/123/out.pdf?token=sig');
    expect(
      resolveApiAssetUrl(
        '/api/social/file/video.mp4',
        'https://convertx-ai-production.up.railway.app'
      )
    ).toBe('https://convertx-ai-production.up.railway.app/api/social/file/video.mp4');
    expect(
      resolveApiAssetUrl('/files/f_1/download', 'https://convertx-ai-production.up.railway.app/api')
    ).toBe('https://convertx-ai-production.up.railway.app/api/files/f_1/download');
    expect(
      resolveApiAssetUrl(
        'https://convertx-ai-production.up.railway.app/api/files/download/123/out.pdf',
        'https://convertx-ai-production.up.railway.app/api'
      )
    ).toBe('https://convertx-ai-production.up.railway.app/api/files/download/123/out.pdf');
    expect(
      resolveApiAssetUrl(
        'blob:https://convertx-ai.vercel.app/uuid-1',
        'https://convertx-ai-production.up.railway.app/api'
      )
    ).toBe('blob:https://convertx-ai.vercel.app/uuid-1');
    expect(
      resolveApiAssetUrl(
        'data:image/png;base64,AAAA',
        'https://convertx-ai-production.up.railway.app/api'
      )
    ).toBe('data:image/png;base64,AAAA');

    vi.stubEnv('VITE_API_URL', 'https://convertx-ai-production.up.railway.app/api');
    expect(resolveApiAssetUrl('/api/files/download/123/cert.pdf?token=hmac')).toBe(
      'https://convertx-ai-production.up.railway.app/api/files/download/123/cert.pdf?token=hmac'
    );
  });

  it('routes cookie-bearing /auth/* paths same-origin on cross-origin HTTPS deployments without changing upload API base', () => {
    expect(
      getAuthApiBaseUrl('https://convertx-ai-production.up.railway.app/api', {
        protocol: 'https:',
        origin: 'https://convertx-ai.vercel.app',
      })
    ).toBe('/api');

    expect(
      getAuthApiBaseUrl('https://convertx-ai-production.up.railway.app/api', {
        protocol: 'https:',
        origin: 'https://convertx-ai-production.up.railway.app',
      })
    ).toBe('https://convertx-ai-production.up.railway.app/api');

    expect(getAuthApiBaseUrl('/api', { protocol: 'https:', origin: 'https://convertx-ai.vercel.app' })).toBe('/api');

    expect(isAuthCredentialPath('/auth/login')).toBe(true);
    expect(isAuthCredentialPath('/auth/refresh')).toBe(true);
    expect(isAuthCredentialPath('/auth/logout')).toBe(true);
    expect(isAuthCredentialPath('/auth/session-cookie')).toBe(true);
    expect(isAuthCredentialPath('/auth/oauth/google/login')).toBe(false);
    expect(isAuthCredentialPath('/pdf/compress')).toBe(false);
  });
});
