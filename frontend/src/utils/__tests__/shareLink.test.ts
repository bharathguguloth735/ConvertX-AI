import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import apiClient from '@/api/client';
import { copyTextToClipboard } from '../clipboard';
import { getShareableDownloadUrl } from '../downloadHelper';
import {
  clearShareLinkCacheForTests,
  normalizeInviteShareUrl,
  resolveShareableDownloadUrl,
} from '../shareLink';

describe('clipboard & shareLink utilities', () => {
  beforeEach(() => {
    clearShareLinkCacheForTests();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('copyTextToClipboard writes with navigator.clipboard and falls back to execCommand when clipboard API rejects', async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    expect(await copyTextToClipboard('https://convertx-ai.vercel.app/share')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('https://convertx-ai.vercel.app/share');

    // Simulate iOS Safari / restricted context rejecting navigator.clipboard.writeText
    writeText.mockRejectedValueOnce(new DOMException('NotAllowedError'));
    const execMock = vi.fn().mockReturnValue(true);
    (document as unknown as { execCommand: (cmd: string) => boolean }).execCommand = execMock;

    expect(await copyTextToClipboard('https://fallback.example/doc.pdf')).toBe(true);
    expect(execMock).toHaveBeenCalledWith('copy');
  });

  it('getShareableDownloadUrl returns absolute URL without leaking auth_token JWT', async () => {
    const { useAuthStore } = await import('@/store/authStore');
    useAuthStore.getState().setTokens('secret_jwt_123', 'refresh_123');
    try {
      const fileId = '11111111-2222-3333-4444-555555555555';
      const sameOrigin = getShareableDownloadUrl(`/api/files/download/${fileId}?token=hmac_sig&auth_token=old_jwt`, 'out.pdf');
      expect(sameOrigin).toMatch(/^https?:\/\//);
      expect(sameOrigin).toContain(`/api/files/download/${fileId}/out.pdf?token=hmac_sig`);
      expect(sameOrigin).not.toContain('secret_jwt_123');
      expect(sameOrigin).not.toContain('auth_token=');

      vi.stubEnv('VITE_API_URL', 'https://convertx-ai-production.up.railway.app/api');
      const crossOrigin = getShareableDownloadUrl('/api/files/download/abc-123/out.pdf?token=hmac_sig');
      expect(crossOrigin).toBe(
        'https://convertx-ai-production.up.railway.app/api/files/download/abc-123/out.pdf?token=hmac_sig'
      );
    } finally {
      useAuthStore.getState().logout();
    }
  });

  it('resolveShareableDownloadUrl uploads local blob outputs via /files/share and never returns a blob: link', async () => {
    vi.stubEnv('VITE_API_URL', 'https://convertx-ai-production.up.railway.app/api');
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        file_id: 'f_shared_1',
        download_url: '/api/files/download/f_shared_1/merged.pdf?token=share_hmac',
        share_url: '/api/files/download/f_shared_1/merged.pdf?token=share_hmac',
      },
    } as any);

    const url = await resolveShareableDownloadUrl({
      downloadUrl: 'blob:https://convertx-ai.vercel.app/mock-id',
      filename: 'merged.pdf',
      localBytes: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
    });

    expect(postSpy).toHaveBeenCalledWith(
      '/files/share',
      expect.any(FormData),
      expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } })
    );
    expect(url).toBe('https://convertx-ai-production.up.railway.app/api/files/download/f_shared_1/merged.pdf?token=share_hmac');
    expect(url.startsWith('blob:')).toBe(false);
  });

  it('resolveShareableDownloadUrl requests a share-scoped token for backend files', async () => {
    vi.stubEnv('VITE_API_URL', 'https://convertx-ai-production.up.railway.app/api');
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        file_id: 'file-uuid-99',
        download_url: '/api/files/download/file-uuid-99/report.docx?token=share_sig_2h',
        share_url: '/api/files/download/file-uuid-99/report.docx?token=share_sig_2h',
      },
    } as any);

    const url = await resolveShareableDownloadUrl({
      downloadUrl: '/api/files/download/file-uuid-99/report.docx?token=orig_sig',
      filename: 'report.docx',
    });

    expect(postSpy).toHaveBeenCalledWith('/files/file-uuid-99/share-link', {
      token: 'orig_sig',
      filename: 'report.docx',
    });
    expect(url).toBe(
      'https://convertx-ai-production.up.railway.app/api/files/download/file-uuid-99/report.docx?token=share_sig_2h'
    );
  });

  it('normalizeInviteShareUrl replaces localhost backend fallback origin when running on deployed host', () => {
    const originalLocation = window.location;
    try {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: {
          ...originalLocation,
          origin: 'https://convertx-ai.vercel.app',
          hostname: 'convertx-ai.vercel.app',
        },
      });
      expect(
        normalizeInviteShareUrl('http://localhost:5175/workspace/invite?token=abc&action=accept', 'abc')
      ).toBe('https://convertx-ai.vercel.app/workspace/invite?token=abc&action=accept');
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
    }
  });
});
