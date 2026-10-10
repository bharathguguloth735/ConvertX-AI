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
});
