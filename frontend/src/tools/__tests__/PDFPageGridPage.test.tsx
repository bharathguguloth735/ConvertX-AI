import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PDFPageGridPage } from '../PDFPageGridPage';
import { savePdfGridHandoff } from '@/utils/pdfPageGrid';

vi.mock('@/api/client', () => ({
  default: {
    post: vi.fn().mockResolvedValue({
      data: {
        page_count: 3,
        pages: [
          { page_number: 1, image_data: 'data:image/png;base64,iVBORw0KGgo=' },
          { page_number: 2, image_data: 'data:image/png;base64,iVBORw0KGgo=' },
          { page_number: 3, image_data: 'data:image/png;base64,iVBORw0KGgo=' },
        ],
      },
    }),
    get: vi.fn(),
  },
}));

describe('PDFPageGridPage (New Tab Page Grid View)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('renders full-page PDF Page Grid from handoff entry with density & zoom interactions', async () => {
    const id = 'grid_test_1';
    await savePdfGridHandoff({
      id,
      title: 'merged_statement.pdf',
      badgeText: 'Merged Output',
      sizeBytes: 204800,
      pageCount: 3,
      createdAt: Date.now(),
    });

    render(
      <MemoryRouter initialEntries={[`/tools/pdf/page-grid?id=${id}`]}>
        <PDFPageGridPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('merged_statement.pdf')).toBeInTheDocument();
    expect(screen.getByText('Merged Output')).toBeInTheDocument();
    expect(screen.getByTestId('pdf-page-grid')).toBeInTheDocument();
    // Mobile/tablet toolbar wraps cleanly without shrink-0 horizontal clipping
    const toolbarControls = screen.getByTestId('page-grid-toolbar-controls');
    expect(toolbarControls.className).toContain('flex-wrap');
    expect(toolbarControls.className).not.toContain('shrink-0');
    expect(screen.getByRole('button', { name: /Inspect Page 1/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Inspect Page 3/i })).toBeInTheDocument();

    // Open single-page zoom lightbox
    fireEvent.click(screen.getByRole('button', { name: /Inspect Page 2/i }));
    expect(await screen.findByRole('dialog', { name: /Page 2 Zoom Preview/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Close page zoom/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Switch grid density
    fireEvent.click(screen.getByRole('button', { name: /Large/i }));
    expect(screen.getByTestId('pdf-page-grid').firstElementChild?.className).toContain('md:grid-cols-3');
  });

  it('shows friendly recovery state when handoff session is missing', async () => {
    render(
      <MemoryRouter initialEntries={['/tools/pdf/page-grid?id=missing_id']}>
        <PDFPageGridPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/PDF Page Grid Session Expired/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to Merge PDF/i })).toHaveAttribute('href', '/tools/pdf/merge');
  });

  it('resolves relative backend download URLs against VITE_API_URL for cross-origin downloads', async () => {
    vi.stubEnv('VITE_API_URL', 'https://convertx-ai-production.up.railway.app/api');
    const id = 'grid_test_cross_origin';
    await savePdfGridHandoff({
      id,
      title: 'merged_statement.pdf',
      badgeText: 'Merged Output',
      downloadUrl: '/api/files/download/abc-123/merged_statement.pdf?token=hmac_sig',
      sizeBytes: 204800,
      pageCount: 3,
      createdAt: Date.now(),
    });

    const { container } = render(
      <MemoryRouter initialEntries={[`/tools/pdf/page-grid?id=${id}`]}>
        <PDFPageGridPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('merged_statement.pdf')).toBeInTheDocument();
    const downloadAnchor = container.querySelector('a[download="merged_statement.pdf"]');
    expect(downloadAnchor).toHaveAttribute(
      'href',
      'https://convertx-ai-production.up.railway.app/api/files/download/abc-123/merged_statement.pdf?token=hmac_sig'
    );
  });
});
