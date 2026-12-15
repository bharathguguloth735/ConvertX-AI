import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { PDFRemovePagesTool } from '../pdf/PdfTools';
import * as apiClient from '@/api/client';
import * as clientPdfEngine from '@/utils/clientPdfEngine';

vi.mock('@/api/client', () => ({
  default: {
    post: vi.fn(),
  },
  uploadWithProgress: vi.fn(),
  getUserFriendlyErrorMessage: vi.fn((err) => err?.response?.data?.detail || err?.message || 'Error'),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, fallback?: string) => (typeof fallback === 'string' ? fallback : _key),
  }),
}));

describe('PDFRemovePagesTool Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (apiClient.default.post as any).mockResolvedValue({ data: { pages: [] } });
  });

  const renderTool = () =>
    render(
      <BrowserRouter>
        <PDFRemovePagesTool />
      </BrowserRouter>
    );

  it('prevents removing pages from a 1-page PDF with clear inline guidance instead of zero-page crash', async () => {
    vi.spyOn(clientPdfEngine, 'inspectPDFLocally').mockResolvedValue({
      pageCount: 1,
      title: 'Single Page PDF',
    });

    renderTool();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const onePagePdf = new File(['%PDF-1.4 single'], 'one_page.pdf', { type: 'application/pdf' });
    fireEvent.change(dropInput, { target: { files: [onePagePdf] } });

    expect(await screen.findByTestId('single-page-warning')).toBeDefined();
    expect(screen.getByText(/This PDF only has 1 page\./i)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Remove Selected Pages/i }));

    await waitFor(() => {
      expect(screen.getByText(/At least 1 page must remain in a PDF/i)).toBeDefined();
    });
    expect(apiClient.uploadWithProgress).not.toHaveBeenCalled();
  });

  it('renders interactive page cards for multi-page PDF, guards against removing all pages, and removes selected pages', async () => {
    vi.spyOn(clientPdfEngine, 'inspectPDFLocally').mockResolvedValue({
      pageCount: 3,
      title: 'Three Pages PDF',
    });
    (apiClient.uploadWithProgress as any).mockResolvedValue({
      data: {
        status: 'completed',
        filename: 'three_pages_removed.pdf',
        download_url: '/api/files/download/out.pdf',
        size: 2048,
        original_pages: 3,
        removed_count: 1,
        remaining_pages: 2,
      },
    });

    renderTool();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const multiPdf = new File(['%PDF-1.4 multi'], 'three_pages.pdf', { type: 'application/pdf' });
    fireEvent.change(dropInput, { target: { files: [multiPdf] } });

    const page2Btn = await screen.findByRole('button', { name: /Page 2/i });
    expect(screen.getByTestId('remove-pages-stats-bar')).toHaveTextContent('3');

    // Attempt removing all 3 pages manually
    const pagesInput = screen.getByPlaceholderText(/e\.g\. 2, 4-6/i) as HTMLInputElement;
    fireEvent.change(pagesInput, { target: { value: '1-3' } });
    expect(await screen.findByTestId('all-pages-warning')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Remove Selected Pages/i }));
    await waitFor(() => {
      expect(screen.getByText(/Cannot remove all 3 pages/i)).toBeDefined();
    });
    expect(apiClient.uploadWithProgress).not.toHaveBeenCalled();

    // Clear selection and click Page 2 visually
    fireEvent.click(screen.getByRole('button', { name: /^Clear Selection$/i }));
    fireEvent.click(page2Btn);
    expect(pagesInput.value).toBe('2');

    // Submit valid removal
    fireEvent.click(screen.getByRole('button', { name: /Remove Selected Pages/i }));
    await waitFor(() => {
      expect(apiClient.uploadWithProgress).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Processing Complete!/i)).toBeDefined();
      expect(screen.getByText('2 Pages')).toBeDefined();
    });
  });
});
