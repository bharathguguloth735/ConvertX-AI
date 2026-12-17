import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import apiClient, {
  getSessionExpiredRedirectPath,
  getUserFriendlyErrorMessage,
  isDefinitiveAuthRejection,
  refreshAccessToken,
  uploadWithProgress,
  streamSSE,
} from '../client';
import { useAuthStore } from '@/store/authStore';
import {
  broadcastSessionSync,
  getRecentlySyncedToken,
  isJwtExpiringSoon,
  parseJwtExpiryMs,
  resetAuthSyncCache,
} from '@/utils/authSync';

describe('getUserFriendlyErrorMessage API error utility', () => {
  it('returns connection error when response is missing', () => {
    const networkErr = new Error('Network Error');
    const msg = getUserFriendlyErrorMessage(networkErr);
    expect(msg).toBe('Unable to connect to the server. Please check your connection.');
  });

  it('translates common backend error strings to friendly text', () => {
    expect(
      getUserFriendlyErrorMessage({ response: { data: { detail: 'File not found in storage' } } })
    ).toBe('Requested file could not be found.');

    expect(
      getUserFriendlyErrorMessage({ response: { data: { detail: 'Empty file uploaded' } } })
    ).toBe('Please select a valid, non-empty file.');

    expect(
      getUserFriendlyErrorMessage({ response: { data: { detail: 'File size exceeded limit' } } })
    ).toBe('This file exceeds the maximum size limit.');

    expect(
      getUserFriendlyErrorMessage({ response: { data: { detail: 'Unsupported file format .xyz' } } })
    ).toBe('This file type is not supported.');
  });

  it('handles FastAPI validation error lists (422 Unprocessable Entity)', () => {
    const pydanticErr = {
      response: {
        status: 422,
        data: {
          detail: [{ loc: ['body', 'email'], msg: 'value is not a valid email address' }],
        },
      },
    };
    expect(getUserFriendlyErrorMessage(pydanticErr)).toBe('value is not a valid email address');
  });

  it('handles HTTP 413 Payload Too Large and 500 Server Error status codes', () => {
    expect(
      getUserFriendlyErrorMessage({ response: { status: 413, data: {} } })
    ).toBe('The file size is too large. Please upload a smaller file.');

    expect(
      getUserFriendlyErrorMessage({ response: { status: 500, data: {} } })
    ).toBe('Something went wrong while processing your file. Please try again.');

    expect(
      getUserFriendlyErrorMessage({ response: { status: 502, data: {} } })
    ).toBe('Something went wrong while processing your file. Please try again.');
  });

  it('falls back to generic message for unknown errors', () => {
    expect(
      getUserFriendlyErrorMessage({ response: { status: 400, data: {} } })
    ).toBe('Processing failed. Please check your file and try again.');
  });
});

describe('refreshAccessToken single-flight concurrency guard', () => {
  beforeEach(() => {
    useAuthStore.getState().logout();
    vi.restoreAllMocks();
  });

  it('deduplicates concurrent refresh requests into a single network call', async () => {
    let resolvePost!: (val: unknown) => void;
    const pendingPost = new Promise((resolve) => {
      resolvePost = resolve;
    });
    const postSpy = vi.spyOn(axios, 'post').mockReturnValueOnce(pendingPost as any);

    const p1 = refreshAccessToken();
    const p2 = refreshAccessToken();
    const p3 = refreshAccessToken();

    resolvePost({
      data: {
        access_token: 'fresh_access_tok',
        refresh_token: 'fresh_refresh_tok',
      },
    });

    const [t1, t2, t3] = await Promise.all([p1, p2, p3]);
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(t1).toBe('fresh_access_tok');
    expect(t2).toBe('fresh_access_tok');
    expect(t3).toBe('fresh_access_tok');
    expect(useAuthStore.getState().accessToken).toBe('fresh_access_tok');
  });

  it('injects Authorization header and strips Content-Type on FormData requests', async () => {
    useAuthStore.getState().setTokens('tok_abc', 'ref_abc');
    const reqHandler = (apiClient.interceptors.request as any).handlers[0].fulfilled;

    const jsonConfig = reqHandler({ headers: { 'Content-Type': 'application/json' }, data: { a: 1 } });
    expect(jsonConfig.headers.Authorization).toBe('Bearer tok_abc');

    const fd = new FormData();
    const fdConfig = reqHandler({ headers: { 'Content-Type': 'application/json' }, data: fd });
    expect(fdConfig.headers['Content-Type']).toBeUndefined();
  });

  it('uploads via apiClient with progress calculation', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: { ok: true } });
    const onProgress = vi.fn();
    const fd = new FormData();

    const res = await uploadWithProgress('/pdf/compress', fd, onProgress);
    expect(res.data.ok).toBe(true);
    const callConfig = postSpy.mock.calls[0][2] as any;
    callConfig.onUploadProgress({ loaded: 50, total: 100 });
    expect(onProgress).toHaveBeenCalledWith(50);
  });

  it('streams SSE tokens and invokes onDone callback', async () => {
    const encoder = new TextEncoder();
    const chunks = [
      encoder.encode('data: {"token":"Hello "}\n'),
      encoder.encode('data: {"token":"World","done":true}\n'),
    ];
    let idx = 0;
    const mockReader = {
      read: vi.fn().mockImplementation(async () => {
        if (idx < chunks.length) {
          return { done: false, value: chunks[idx++] };
        }
        return { done: true, value: undefined };
      }),
    };
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      body: { getReader: () => mockReader },
    } as any);

    const tokens: string[] = [];
    const onDone = vi.fn();
    await streamSSE('/ai/chat', { question: 'hi' }, (t) => tokens.push(t), onDone);

    expect(tokens.join('')).toBe('Hello World');
    expect(onDone).toHaveBeenCalledWith({ token: 'World', done: true });
  });
});

describe('Session resilience, JWT expiry parsing, and cross-tab sync helpers', () => {
  beforeEach(() => {
    useAuthStore.getState().logout({ broadcast: false });
    resetAuthSyncCache();
    vi.restoreAllMocks();
  });

  const makeJwt = (payload: Record<string, unknown>) => {
    const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const body = btoa(JSON.stringify(payload))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    return `${header}.${body}.sig`;
  };

  it('treats only 401 and 403 as definitive auth rejections and preserves session on 502/network failures', async () => {
    expect(isDefinitiveAuthRejection({ response: { status: 401 } })).toBe(true);
    expect(isDefinitiveAuthRejection({ response: { status: 403 } })).toBe(true);
    expect(isDefinitiveAuthRejection({ response: { status: 502 } })).toBe(false);
    expect(isDefinitiveAuthRejection(new Error('Network Error'))).toBe(false);

    expect(getSessionExpiredRedirectPath('/admin')).toBe('/admin/login?expired=true');
    expect(getSessionExpiredRedirectPath('/dashboard/subscription')).toBe('/login?expired=true');

    const user = {
      id: 'u1',
      email: 'u1@example.com',
      username: 'u1',
      role: 'user' as const,
      plan: 'free' as const,
      is_active: true,
      is_email_verified: true,
      storage_used_bytes: 0,
      ai_requests_used: 0,
      conversions_used: 0,
    };
    useAuthStore.getState().setAuth(user, '', 'ref_1');
    vi.spyOn(axios, 'post').mockRejectedValueOnce({ response: { status: 502 } });

    await expect(refreshAccessToken({ retryTransient: false })).rejects.toEqual({
      response: { status: 502 },
    });
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it('parses JWT expiry cleanly, treats unlimited admin JWTs as non-expiring, and short-circuits recently synced tab tokens', async () => {
    const adminJwt = makeJwt({ sub: 'adm_1', role: 'admin', unlimited_session: true });
    expect(parseJwtExpiryMs(adminJwt)).toBeNull();
    expect(isJwtExpiringSoon(adminJwt, 120_000)).toBe(false);

    const expSec = Math.floor(Date.now() / 1000) + 600;
    const futureJwt = makeJwt({ sub: 'usr_1', exp: expSec });
    expect(parseJwtExpiryMs(futureJwt)).toBe(expSec * 1000);
    expect(isJwtExpiringSoon(futureJwt, 120_000)).toBe(false);
    expect(isJwtExpiringSoon(futureJwt, 700_000)).toBe(true);

    broadcastSessionSync({ accessToken: futureJwt });
    expect(getRecentlySyncedToken()).toBe(futureJwt);

    const postSpy = vi.spyOn(axios, 'post');
    const resolved = await refreshAccessToken({ retryTransient: false });
    expect(resolved).toBe(futureJwt);
    expect(postSpy).not.toHaveBeenCalled();
  });
});
