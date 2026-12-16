import { describe, it, expect, vi, beforeEach } from 'vitest';

const { callableClient } = vi.hoisted(() => ({
  callableClient: Object.assign(vi.fn(), {
    post: vi.fn().mockResolvedValue({
      data: {
        page_count: 1,
        pages: [{ page_number: 1, image_data: 'data:image/png;base64,iVBORw0KGgo=' }],
      },
    }),
    get: vi.fn(),
  }),
}));

vi.mock('@/api/client', () => ({
  default: callableClient,
}));

import { fetchPdfPageGridThumbnails } from '../pdfPageGrid';

describe('fetchPdfPageGridThumbnails', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls /pdf/render-preview even when apiClient default export is a callable Axios function', async () => {
    expect(typeof callableClient).toBe('function');

    const pdfFile = new File(['%PDF-1.4\n%%EOF'], 'sample.pdf', { type: 'application/pdf' });
    const result = await fetchPdfPageGridThumbnails({
      file: pdfFile,
      filename: 'sample.pdf',
      initialPageCount: 1,
    });

    expect(callableClient.post).toHaveBeenCalledTimes(1);
    expect(callableClient.post.mock.calls[0][0]).toBe('/pdf/render-preview');
    expect(result.totalPages).toBe(1);
    expect(result.pages[0]?.image_data).toBe('data:image/png;base64,iVBORw0KGgo=');
  });
});
