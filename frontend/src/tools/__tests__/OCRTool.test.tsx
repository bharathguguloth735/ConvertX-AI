import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import OCRTool from '../OCRTool';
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

describe('OCRTool Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderComponent = () =>
    render(
      <BrowserRouter>
        <OCRTool />
      </BrowserRouter>
    );

  it('renders initial drop zone with OCR tool specifications and workflow (Image 1)', () => {
    renderComponent();
    expect(screen.getAllByText(/OCR PDF &/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Drag and drop your file here/i)).toBeDefined();
    expect(screen.getByText(/Accepted Formats/i)).toBeDefined();
    expect(screen.getByText(/Processing Workflow/i)).toBeDefined();
  });

  it('displays OCR parameters and target formats after file upload (Image 3)', async () => {
    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const testFile = new File(['mock content'], 'test.png', { type: 'image/png' });
    fireEvent.change(dropInput, { target: { files: [testFile] } });

    await waitFor(() => {
      expect(screen.getByText(/OCR PARAMETERS & TARGET FORMAT/i)).toBeDefined();
      expect(screen.getByText(/Recognition Language/i)).toBeDefined();
      expect(screen.getByText(/Output Format/i)).toBeDefined();
    });

    const langSelect = screen.getByRole('combobox') as HTMLSelectElement;
    fireEvent.change(langSelect, { target: { value: 'hin' } });
    expect(langSelect.value).toBe('hin');

    const mdBtn = screen.getByRole('button', { name: /Markdown/i });
    fireEvent.click(mdBtn);
    expect(mdBtn.className).toContain('border-red-600');
  });

  it('processes text extraction and displays OCR results and stats', async () => {
    const mockResult = {
      data: {
        success: true,
        filename: 'scanned_receipt.pdf',
        text: 'INVOICE TOTAL: $450.00\nPAID IN FULL',
        markdown: '## Page 1\n\nINVOICE TOTAL: $450.00\nPAID IN FULL',
        page_count: 1,
        word_count: 7,
        char_count: 36,
        confidence: 0.98,
        elapsed_ms: 85,
        language: 'auto',
      },
    };
    (api.post as any).mockResolvedValue(mockResult);

    renderComponent();

    // Simulate file drop
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const testFile = new File(['mock content'], 'scanned_receipt.pdf', { type: 'application/pdf' });
    fireEvent.change(dropInput, { target: { files: [testFile] } });

    await waitFor(() => {
      expect(screen.getByText('scanned_receipt.pdf')).toBeDefined();
    });

    // Click process button
    const processBtn = screen.getByRole('button', { name: /Extract Text with OCR/i });
    fireEvent.click(processBtn);

    await waitFor(() => {
      expect(screen.getByText(/OCR Extracted/i)).toBeDefined();
      expect(screen.getByText(/1 page\(s\) • 7 words • 98% accuracy/i)).toBeDefined();
      expect(screen.getByText(/INVOICE TOTAL: \$450\.00/i)).toBeDefined();
    });
  });
});
