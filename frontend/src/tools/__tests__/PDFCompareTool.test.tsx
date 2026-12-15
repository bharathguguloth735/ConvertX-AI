import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import PDFCompareTool from '../PDFCompareTool';
import apiClient from '@/api/client';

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

describe('PDFCompareTool Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderComponent = () =>
    render(
      <BrowserRouter>
        <PDFCompareTool />
      </BrowserRouter>
    );

  it('renders dual drop zones for original and modified documents', () => {
    renderComponent();
    expect(screen.getByText(/Compare PDF/i)).toBeDefined();
    expect(screen.getByText(/Original Document/i)).toBeDefined();
  });

  it('performs diff comparison and displays summary cards when files are selected', async () => {
    (apiClient.post as any).mockResolvedValue({
      data: {
        total_changes: 2,
        added: 1,
        removed: 1,
        changed: 0,
        pages_a: [{ page_number: 1, width: 612, height: 792, image_data: '', text: 'Page 1 original content' }],
        pages_b: [{ page_number: 1, width: 612, height: 792, image_data: '', text: 'Page 1 revised content' }],
        changes: [
          { page: 1, type: 'added', original: '', revised: 'New legal clause added' },
          { page: 1, type: 'removed', original: 'Old term removed', revised: '' },
        ],
      },
    });

    renderComponent();
    const fileA = new File(['%PDF-1.4 file A'], 'v1.pdf', { type: 'application/pdf' });
    const fileB = new File(['%PDF-1.4 file B'], 'v2.pdf', { type: 'application/pdf' });

    const origInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(origInput).toBeDefined();
    fireEvent.change(origInput, { target: { files: [fileA] } });

    await waitFor(() => {
      expect(screen.getByText('v1.pdf')).toBeDefined();
    });

    const revInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(revInput).toBeDefined();
    fireEvent.change(revInput, { target: { files: [fileB] } });

    await waitFor(() => {
      expect(screen.getByText('v2.pdf')).toBeDefined();
    });

    const compareBtn = screen.getByRole('button', { name: /Compare Documents/i });
    fireEvent.click(compareBtn);

    await waitFor(() => {
      expect(screen.getByText(/2 changes/i)).toBeDefined();
    });
  });
});
