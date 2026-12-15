import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { PDFConvertTool } from '../pdf/PdfTools';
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

describe('PDFConvertTool Multi-Page Preview & Text/Markdown Outputs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => 'blob:mock-pdf');
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-pdf');
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    }
    vi.spyOn(clientPdfEngine, 'inspectPDFLocally').mockResolvedValue({
      pageCount: 3,
      title: 'Research Paper',
    });
    (apiClient.default.post as any).mockResolvedValue({
      data: {
        file_id: 'preview-123',
        page_count: 3,
        pages: [
          { page_number: 1, image_data: 'data:image/png;base64,PAGE1' },
          { page_number: 2, image_data: 'data:image/png;base64,PAGE2' },
          { page_number: 3, image_data: 'data:image/png;base64,PAGE3' },
        ],
      },
    });
  });

  it('lets users navigate all PDF pages for verification and outputs .txt for PDF to Text', async () => {
    (apiClient.uploadWithProgress as any).mockResolvedValue({
      data: {
        status: 'completed',
        filename: 'multi_paper.txt',
        download_url: '/api/files/download/multi_paper.txt',
        size: 4096,
        processing_time_sec: 0.35,
        text_preview: '--- Page 1 ---\nFirst page text\n\n--- Page 2 ---\nSecond page text\n\n--- Page 3 ---\nThird page text',
      },
    });

    render(
      <BrowserRouter>
        <PDFConvertTool operation="to_txt" />
      </BrowserRouter>
    );

    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const pdfFile = new File(['%PDF-1.4 multi'], 'multi_paper.pdf', { type: 'application/pdf' });
    fireEvent.change(dropInput, { target: { files: [pdfFile] } });

    expect(await screen.findByText('PAGE 1 / 3')).toBeInTheDocument();
    expect(screen.getByDisplayValue('multi_paper.txt')).toBeInTheDocument();

    // Verify user can flip through Page 2 and Page 3 for visual verification
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('PAGE 2 / 3')).toBeInTheDocument();
    expect(screen.getByAltText('PDF Page 2 Preview')).toHaveAttribute('src', 'data:image/png;base64,PAGE2');

    // Toggle All Pages verification grid
    fireEvent.click(screen.getByRole('button', { name: /all pages \(3\)/i }));
    expect(screen.getByAltText('PDF Page 3 Preview')).toBeInTheDocument();

    // Run conversion and verify .txt output extension + TXT download badge (never .pdf)
    fireEvent.click(screen.getByRole('button', { name: /Convert PDF to Text/i }));

    await waitFor(() => {
      expect(screen.getByText('Processing Complete!')).toBeInTheDocument();
    });
    expect(screen.getByText('multi_paper.txt')).toBeInTheDocument();
    expect(screen.getByText('txt')).toBeInTheDocument();
    expect(screen.getByText('Extracted Text Preview')).toBeInTheDocument();

    // Filter extracted preview down to Page 2
    fireEvent.change(screen.getByLabelText('Verify extracted page'), { target: { value: '2' } });
    expect(screen.getByText('Second page text')).toBeInTheDocument();
  });

  it('outputs .md with MD download badge and Formatted/Raw Markdown verification for PDF to Markdown', async () => {
    (apiClient.uploadWithProgress as any).mockResolvedValue({
      data: {
        status: 'completed',
        filename: 'multi_paper.md',
        download_url: '/api/files/download/multi_paper.md',
        size: 5120,
        processing_time_sec: 0.42,
        text_preview: '## Page 1\n\n# Abstract\n\nMarkdown intro\n\n## Page 2\n\n### Methods\n\n- Step 1',
      },
    });

    render(
      <BrowserRouter>
        <PDFConvertTool operation="to_md" />
      </BrowserRouter>
    );

    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const pdfFile = new File(['%PDF-1.4 multi'], 'multi_paper.pdf', { type: 'application/pdf' });
    fireEvent.change(dropInput, { target: { files: [pdfFile] } });

    expect(await screen.findByText('PAGE 1 / 3')).toBeInTheDocument();
    expect(screen.getByDisplayValue('multi_paper.md')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Convert PDF to Markdown/i }));

    await waitFor(() => {
      expect(screen.getByText('Processing Complete!')).toBeInTheDocument();
    });
    expect(screen.getByText('multi_paper.md')).toBeInTheDocument();
    expect(screen.getByText('md')).toBeInTheDocument();
    expect(screen.getByText('Extracted Markdown Preview')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /formatted/i }));
    expect(screen.getByRole('heading', { name: 'Abstract' })).toBeInTheDocument();
  });
});
