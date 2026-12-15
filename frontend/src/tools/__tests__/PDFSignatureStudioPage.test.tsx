import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { PDFSignatureStudioPage } from '../PDFSignatureStudioPage';
import apiClient from '@/api/client';

vi.mock('@/api/client', () => ({
  default: {
    post: vi.fn(),
  },
}));

vi.mock('@/utils/downloadHelper', () => ({
  downloadFile: vi.fn(),
}));

vi.mock('@/hooks/useToolSubscriptionGate', () => ({
  useToolSubscriptionGate: () => ({
    isSubscriptionLocked: false,
    requiredPlan: 'free',
    currentPlan: 'free',
    isLoggedIn: false,
  }),
}));

vi.mock('react-hot-toast', () => {
  const fn: any = vi.fn();
  fn.success = vi.fn();
  fn.error = vi.fn();
  return { default: fn };
});

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => (typeof fallback === 'string' ? fallback : key),
  }),
}));

const MOCK_PAGES = [
  {
    page_number: 1,
    width: 595.3,
    height: 841.9,
    image_data: 'data:image/png;base64,mock1',
    text_spans: [
      {
        id: 'span_1_0',
        text: 'Decision-Support Models',
        x: 72,
        y: 120,
        width: 160,
        height: 16,
        origin_x: 72,
        origin_y: 132,
        font_size: 12,
        font_name: 'Times',
        font_family: 'serif' as const,
        color: '#000000',
      },
    ],
    text_words: [
      {
        id: 'word_1_0',
        text: 'Decision-Support',
        x: 72,
        y: 120,
        width: 95,
        height: 16,
        origin_x: 72,
        origin_y: 132,
        font_size: 12,
        font_name: 'Times',
        font_family: 'serif' as const,
        color: '#000000',
      },
      {
        id: 'word_1_1',
        text: 'Models',
        x: 172,
        y: 120,
        width: 45,
        height: 16,
        origin_x: 172,
        origin_y: 132,
        font_size: 12,
        font_name: 'Times',
        font_family: 'serif' as const,
        color: '#000000',
      },
    ],
  },
  {
    page_number: 2,
    width: 595.3,
    height: 841.9,
    image_data: 'data:image/png;base64,mock2',
    text_spans: [],
    text_words: [],
  },
];

describe('PDFSignatureStudioPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1280 });
  });

  const renderStudio = () =>
    render(
      <BrowserRouter>
        <PDFSignatureStudioPage />
      </BrowserRouter>
    );

  const uploadSamplePdf = async () => {
    (apiClient.post as any).mockResolvedValueOnce({
      data: {
        file_id: 'file-123',
        filename: 'ICU_Research_paper (1).pdf',
        page_count: 2,
        pages: MOCK_PAGES,
      },
    });

    renderStudio();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const samplePdf = new File(['%PDF-1.4 mock'], 'ICU_Research_paper (1).pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(dropInput, { target: { files: [samplePdf] } });

    await waitFor(() => {
      expect(screen.getByText(/Page 1 of 2/i)).toBeInTheDocument();
    });
  };

  it('renders all studio action tools, pagination, and clean zoom controls on PC', async () => {
    await uploadSamplePdf();

    expect(screen.getByText('ICU_Research_paper (1).pdf')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Edit Text/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Word$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Line$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Text/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Find & Replace/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Signature/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Whiteout/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Highlight/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Undo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Save & Download PDF/i })).toBeInTheDocument();

    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByText('Fit')).toBeInTheDocument();
    expect(screen.getByText(/Click or tap any word to edit text/i)).toBeInTheDocument();

    // Switching tool updates readable tooltip (no raw enum string like add_text)
    fireEvent.click(screen.getByRole('button', { name: /Add Text/i }));
    expect(screen.getByText(/Click or tap on the PDF to add a text box/i)).toBeInTheDocument();
  });

  it('auto-fits PDF zoom on mobile viewports (< 768px)', async () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 390 });
    await uploadSamplePdf();

    // (390 - 28) / 595.3 ≈ 0.61 -> 61%
    expect(screen.getByText('61%')).toBeInTheDocument();
  });

  it('supports clicking a word to edit, undoing, find & replace, and saving PDF', async () => {
    await uploadSamplePdf();

    const wordHitbox = screen.getByTitle('Click to edit: "Models"');
    fireEvent.click(wordHitbox);

    const input = screen.getByDisplayValue('Models') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Systems' } });
    expect(screen.getByDisplayValue('Systems')).toBeInTheDocument();

    // Undo reverts the added edit element
    fireEvent.click(screen.getByRole('button', { name: /Undo last edit/i }));
    expect(screen.queryByDisplayValue('Systems')).not.toBeInTheDocument();

    // Find & Replace replaces across document
    fireEvent.click(screen.getByRole('button', { name: /Find & Replace/i }));
    fireEvent.change(screen.getByPlaceholderText(/Word to find/i), { target: { value: 'Models' } });
    fireEvent.change(screen.getByPlaceholderText(/Replacement text/i), { target: { value: 'Frameworks' } });
    fireEvent.click(screen.getByRole('button', { name: /Replace All/i }));

    expect(screen.getAllByDisplayValue('Frameworks').length).toBeGreaterThanOrEqual(2);

    // Save & Download submits elements_json to /pdf/sign-and-fill
    (apiClient.post as any).mockResolvedValueOnce({
      data: {
        status: 'completed',
        filename: 'ICU_Research_paper (1)_signed.pdf',
        download_url: '/api/files/download/out-1',
        size: 12345,
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save & Download PDF/i }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(
        '/pdf/sign-and-fill',
        expect.any(FormData),
        expect.anything()
      );
    });
  });
});
