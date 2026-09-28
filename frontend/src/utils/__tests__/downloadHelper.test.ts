import { describe, it, expect, vi } from 'vitest';
import { sanitizeDownloadFilename, getDownloadUrlWithToken } from '../downloadHelper';

describe('downloadHelper utility', () => {
  it('sanitizes filenames correctly', () => {
    expect(sanitizeDownloadFilename('my-report.pdf')).toBe('my-report.pdf');
    expect(sanitizeDownloadFilename('   document.docx   ')).toBe('document.docx');
    expect(sanitizeDownloadFilename('../../../secret.pdf')).toBe('secret.pdf');
    expect(sanitizeDownloadFilename('..\\..\\windows\\cmd.exe')).toBe('cmd.exe');
  });

  it('applies fallback extension when missing', () => {
    expect(sanitizeDownloadFilename('report', 'pdf')).toBe('report.pdf');
    expect(sanitizeDownloadFilename('image', '.png')).toBe('image.png');
    expect(sanitizeDownloadFilename('', 'pdf')).toBe('docuflow_download.pdf');
  });

  it('generates download URL with safe filename and token query parameter', () => {
    const url = '/api/files/download/12345678901234567890123456789012';
    const result = getDownloadUrlWithToken(url, 'my report.pdf');
    expect(result).toContain('/api/files/download/12345678901234567890123456789012/my%20report.pdf');
  });

  it('downloads file via in-memory Blob and creates object URL', async () => {
    const { downloadFile } = await import('../downloadHelper');
    const mockBlob = new Blob(['sample-zip-data'], { type: 'application/zip' });

    // Mock fetch
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      blob: vi.fn().mockResolvedValue(mockBlob),
    }) as unknown as typeof fetch;

    // Mock createObjectURL
    window.URL.createObjectURL = vi.fn().mockReturnValue('blob:http://localhost:5175/mock-guid');
    window.URL.revokeObjectURL = vi.fn();

    const appendChildSpy = vi.spyOn(document.body, 'appendChild');
    let clickedDownloadAttr = '';
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clickedDownloadAttr = this.getAttribute('download') || this.download;
    });

    await downloadFile('/api/files/download/abc-uuid', 'ConvertX_Batch_123.zip');

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/files/download/abc-uuid'),
      expect.objectContaining({ method: 'GET' })
    );
    expect(window.URL.createObjectURL).toHaveBeenCalledWith(mockBlob);
    expect(clickedDownloadAttr).toBe('ConvertX_Batch_123.zip');

    appendChildSpy.mockRestore();
    clickSpy.mockRestore();
  });
});
