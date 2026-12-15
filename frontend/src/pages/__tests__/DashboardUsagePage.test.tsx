import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DashboardUsagePage } from '../DashboardUsagePage';
import { MyFilesPage, formatCompactFileType } from '../dashboard/MyFilesPage';

const mockGet = vi.fn();

vi.mock('@/api/client', () => ({
  default: {
    get: (...args: unknown[]) => mockGet(...args),
    delete: vi.fn(),
  },
}));

vi.mock('@/store/authStore', () => {
  const state = {
    accessToken: 'test-token',
    user: {
      plan: 'enterprise',
      role: 'admin',
      storage_used_bytes: 15 * 1024 * 1024,
      ai_requests_used: 8,
      conversions_used: 24,
    },
  };
  const useAuthStore = Object.assign(() => state, {
    getState: () => state,
  });
  return { useAuthStore };
});

describe('DashboardUsagePage Files by Category & MyFilesPage Filter Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockImplementation((url: string) => {
      if (url === '/auth/usage') {
        return Promise.resolve({
          data: {
            plan: 'enterprise',
            role: 'admin',
            storage_used_bytes: 15 * 1024 * 1024,
            storage_limit_bytes: 10 * 1024 * 1024 * 1024,
            ai_requests_used: 8,
            ai_requests_limit: -1,
            ai_credits_used: 8,
            ai_credits_limit: -1,
            ai_credits_remaining: -1,
            ai_credits_unlimited: true,
            conversions_used: 24,
            conversions_limit: -1,
            total_files: 29,
            files_by_type: {
              pdf: 18,
              ai: 7,
              ocr: 3,
              video: 1,
            },
            files_by_type_bytes: {
              pdf: 9 * 1024 * 1024,
              ai: 3 * 1024 * 1024,
              ocr: 1 * 1024 * 1024,
              video: 2 * 1024 * 1024,
            },
          },
        });
      }
      if (url === '/ai/credits') {
        return Promise.resolve({
          data: {
            credits_used: 8,
            credits_limit: -1,
            credits_remaining: -1,
            unlimited: true,
            recent_activity: [],
          },
        });
      }
      if (url.startsWith('/files')) {
        return Promise.resolve({
          data: {
            total: 3,
            page: 1,
            per_page: 20,
            items: [
              {
                id: 'f-ocr-1',
                filename: 'invoice-scan-ocr.pdf',
                mime_type: 'application/pdf',
                size: 512000,
                status: 'completed',
                category: 'ocr',
                is_output: true,
                created_at: '2026-11-30T01:00:00Z',
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });
  });

  it('renders readable, descriptive category cards with shares, byte sizes, and deep-links to My Files', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/dashboard/usage']}>
          <Routes>
            <Route path="/dashboard/usage" element={<DashboardUsagePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('category-card-pdf')).toBeInTheDocument();
    });

    expect(screen.getByText('Files by Category')).toBeInTheDocument();
    expect(screen.getAllByText('PDF Documents').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('AI Tools & Q&A')).toBeInTheDocument();
    expect(screen.getByText('OCR Scans')).toBeInTheDocument();
    expect(screen.getByText('Video Tools')).toBeInTheDocument();
    expect(screen.getByText(/Converted, merged, split & edited PDFs/i)).toBeInTheDocument();
    expect(screen.getByText('18 files')).toBeInTheDocument();
    expect(screen.getByText('62% • 9.0 MB')).toBeInTheDocument();
    expect(screen.getByText(/Manage All Files/i)).toBeInTheDocument();

    expect(screen.getByTestId('category-card-ocr')).toHaveAttribute(
      'href',
      '/dashboard/files?category=ocr'
    );

    const planCard = screen.getByTestId('current-plan-tier-card');
    expect(planCard).toHaveTextContent('Current Plan');
    expect(planCard).toHaveTextContent(/enterprise Tier/i);
    expect(planCard).toHaveTextContent('Enterprise Final Tier Active');
    expect(planCard.querySelector('.badge-info')).toBeNull();
  });

  it('pre-selects the category filter in MyFilesPage from ?category=ocr and fetches filtered files', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/dashboard/files?category=ocr']}>
          <Routes>
            <Route path="/dashboard/files" element={<MyFilesPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('invoice-scan-ocr.pdf')).toBeInTheDocument();
    });

    const selectEl = screen.getByLabelText('Filter files by category') as HTMLSelectElement;
    expect(selectEl.value).toBe('ocr');
    expect(mockGet).toHaveBeenCalledWith('/files?page=1&per_page=20&category=ocr');
  });

  it('formats long DOCX/Office MIME types compactly and keeps Size/Date/Actions aligned on PC', async () => {
    mockGet.mockImplementation((url: string) => {
      if (url.startsWith('/files')) {
        return Promise.resolve({
          data: {
            total: 1,
            items: [
              {
                id: 'f_docx',
                filename: 'long_contract_review_draft.docx',
                mime_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                size: 3774873,
                status: 'completed',
                is_output: false,
                created_at: new Date().toISOString(),
                download_url: '/api/files/download/f_docx/long_contract_review_draft.docx',
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    expect(
      formatCompactFileType('application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'report.docx')
    ).toBe('DOCX');

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/dashboard/files']}>
          <Routes>
            <Route path="/dashboard/files" element={<MyFilesPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const typeCellText = await screen.findByText('DOCX');
    expect(typeCellText.className).toContain('whitespace-nowrap');
    expect(screen.queryByText(/OPENXMLFORMATS/i)).not.toBeInTheDocument();

    const sizeEl = screen.getByText('3.6 MB');
    expect(sizeEl.className).toContain('whitespace-nowrap');
    expect(sizeEl.closest('td')?.className).toContain('whitespace-nowrap');

    const actionsTh = screen.getByRole('columnheader', { name: /Actions/i });
    expect(actionsTh.className).toContain('text-right');
  });
});
