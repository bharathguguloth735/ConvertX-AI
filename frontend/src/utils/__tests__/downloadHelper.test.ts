import { describe, it, expect, afterEach, vi } from 'vitest';
import toast from 'react-hot-toast';
import {
  sanitizeDownloadFilename,
  getDownloadUrlWithToken,
  getOpenUrlWithToken,
  openFile,
} from '../downloadHelper';

describe('downloadHelper utility', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  it('sanitizes filenames correctly', () => {
    expect(sanitizeDownloadFilename('my-report.pdf')).toBe('my-report.pdf');
    expect(sanitizeDownloadFilename('   document.docx   ')).toBe('document.docx');
    expect(sanitizeDownloadFilename('../../../secret.pdf')).toBe('secret.pdf');
    expect(sanitizeDownloadFilename('..\\..\\windows\\cmd.exe')).toBe('cmd.exe');
  });

  it('applies fallback extension when missing', () => {
    expect(sanitizeDownloadFilename('report', 'pdf')).toBe('report.pdf');
    expect(sanitizeDownloadFilename('image', '.png')).toBe('image.png');
    expect(sanitizeDownloadFilename('', 'pdf')).toBe('convertxai_download.pdf');
  });

  it('generates download URL with safe filename and token query parameter', () => {
    const url = '/api/files/download/12345678901234567890123456789012';
    const result = getDownloadUrlWithToken(url, 'my report.pdf');
    expect(result).toContain('/api/files/download/12345678901234567890123456789012/my%20report.pdf');
  });

  it('triggers direct native browser download for server URLs', async () => {
    const { downloadFile } = await import('../downloadHelper');
    const appendChildSpy = vi.spyOn(document.body, 'appendChild');
    let clickedHref = '';
    let clickedDownloadAttr = '';
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clickedHref = this.href;
      clickedDownloadAttr = this.getAttribute('download') || this.download;
    });

    downloadFile('/api/files/download/abc-uuid', 'ConvertX_Batch_123.zip');

    expect(appendChildSpy).toHaveBeenCalled();
    expect(clickedDownloadAttr).toBe('ConvertX_Batch_123.zip');
    expect(clickedHref).toContain('/api/files/download/abc-uuid');

    appendChildSpy.mockRestore();
    clickSpy.mockRestore();
  });

  it('triggers local blob/data download and attaches access token when authenticated', async () => {
    const { downloadFile } = await import('../downloadHelper');
    const { useAuthStore } = await import('@/store/authStore');
    useAuthStore.getState().setTokens('jwt_tok_123', 'ref_123');

    const tokenized = getDownloadUrlWithToken('/api/files/download/abc-123', 'report.pdf');
    expect(tokenized).toContain('token=jwt_tok_123');

    const tokenizedWithQuery = getDownloadUrlWithToken('/api/files/download/abc-123?token=hmac_sig', 'report.pdf');
    expect(tokenizedWithQuery).toContain('auth_token=jwt_tok_123');

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    downloadFile('blob:https://convertxai.com/1234', 'local_out.pdf');
    expect(clickSpy).toHaveBeenCalled();
    clickSpy.mockRestore();
    useAuthStore.getState().logout();
  });

  it('opens file inline via window.open without noopener returning null, and falls back to anchor click when window.open returns null', () => {
    const fakeWin = { opener: window } as unknown as Window;
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(fakeWin);
    const toastErrSpy = vi.spyOn(toast, 'error').mockImplementation(() => '');

    openFile('/api/files/download/abc-123/doc.pdf', 'doc.pdf');

    expect(openSpy).toHaveBeenCalledWith('/api/files/download/abc-123/doc.pdf?inline=1', '_blank');
    expect(fakeWin.opener).toBeNull();
    expect(toastErrSpy).not.toHaveBeenCalled();

    // Simulate spec/webview case where window.open returns null -> fallback anchor opens target=_blank without false popup error
    openSpy.mockReturnValueOnce(null);
    let anchorTarget = '';
    let anchorRel = '';
    let anchorHref = '';
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      anchorTarget = this.target;
      anchorRel = this.rel;
      anchorHref = this.href;
    });

    openFile('/api/files/download/abc-123/doc.pdf', 'doc.pdf');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(anchorTarget).toBe('_blank');
    expect(anchorRel).toBe('noopener noreferrer');
    expect(anchorHref).toContain('inline=1');
    expect(toastErrSpy).not.toHaveBeenCalled();

    clickSpy.mockRestore();
    openSpy.mockRestore();
    toastErrSpy.mockRestore();
  });

  it('resolves cross-origin Railway backend URLs when VITE_API_URL is configured and preserves blob/absolute URLs', async () => {
    const { downloadFile } = await import('../downloadHelper');
    const { useAuthStore } = await import('@/store/authStore');
    vi.stubEnv('VITE_API_URL', 'https://convertx-ai-production.up.railway.app/api');

    expect(
      getDownloadUrlWithToken(
        '/api/files/download/12345678901234567890123456789012?token=hmac_sig',
        'DA WCP 2025.pdf'
      )
    ).toBe(
      'https://convertx-ai-production.up.railway.app/api/files/download/12345678901234567890123456789012/DA%20WCP%202025.pdf?token=hmac_sig'
    );

    expect(getOpenUrlWithToken('/api/social/file/clip.mp4', 'clip.mp4')).toBe(
      'https://convertx-ai-production.up.railway.app/api/social/file/clip.mp4?inline=1'
    );

    expect(getDownloadUrlWithToken('/files/f_1/download')).toBe(
      'https://convertx-ai-production.up.railway.app/api/files/f_1/download'
    );

    useAuthStore.getState().setTokens('jwt_tok_123', 'ref_123');
    try {
      expect(getDownloadUrlWithToken('blob:https://convertx-ai.vercel.app/1234', 'scan.jpg')).toBe(
        'blob:https://convertx-ai.vercel.app/1234'
      );
      expect(
        getDownloadUrlWithToken(
          'https://convertx-ai-production.up.railway.app/api/files/download/abc-123/out.pdf',
          'out.pdf'
        )
      ).toBe(
        'https://convertx-ai-production.up.railway.app/api/files/download/abc-123/out.pdf?token=jwt_tok_123'
      );
    } finally {
      useAuthStore.getState().logout();
    }

    let clickedHref = '';
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        clickedHref = this.href;
      });
    const fakeWin = { opener: window } as unknown as Window;
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(fakeWin);

    downloadFile('/api/files/download/abc-123/out.pdf?token=hmac_sig', 'out.pdf');
    expect(clickedHref).toBe(
      'https://convertx-ai-production.up.railway.app/api/files/download/abc-123/out.pdf?token=hmac_sig'
    );

    openFile('/api/files/download/abc-123/out.pdf?token=hmac_sig', 'out.pdf');
    expect(openSpy).toHaveBeenCalledWith(
      'https://convertx-ai-production.up.railway.app/api/files/download/abc-123/out.pdf?token=hmac_sig&inline=1',
      '_blank'
    );

    clickSpy.mockRestore();
    openSpy.mockRestore();
  });
});
