import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import PDFOrganizeStudioPage from '../PDFOrganizeStudioPage';
import api from '@/api/client';

vi.mock('@/api/client', () => ({
  default: {
    post: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => (typeof fallback === 'string' ? fallback : key),
  }),
}));

describe('PDFOrganizeStudioPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderComponent = () =>
    render(
      <BrowserRouter>
        <PDFOrganizeStudioPage />
      </BrowserRouter>
    );

  it('renders initial state with Organize PDF title', () => {
    renderComponent();
    expect(screen.getAllByText(/Organize PDF/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Interactive Studio/i)).toBeDefined();
  });

  it('handles dropped PDF file and generates organize canvas with page manipulation controls', async () => {
    (api.post as any).mockResolvedValue({
      data: {
        page_count: 2,
        pages: [
          { page_number: 1, image_data: 'data:image/png;base64,mock1', width: 600, height: 800 },
          { page_number: 2, image_data: 'data:image/png;base64,mock2', width: 600, height: 800 },
        ],
      },
    });

    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const samplePdf = new File(['%PDF-1.4 mock content'], 'contract.pdf', { type: 'application/pdf' });

    fireEvent.change(dropInput, { target: { files: [samplePdf] } });

    await waitFor(() => {
      expect(screen.getByText('contract.pdf')).toBeDefined();
      expect(screen.getByText(/Rotate All/i)).toBeDefined();
      expect(screen.getByText(/Reverse Order/i)).toBeDefined();
    });
  });
});
