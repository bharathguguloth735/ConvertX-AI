import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { PDFMergerTool } from '../PDFMergerTool';
import * as clientPdfEngine from '@/utils/clientPdfEngine';

vi.mock('@/api/client', () => ({
  uploadWithProgress: vi.fn(),
  getUserFriendlyErrorMessage: vi.fn((err) => err?.message || 'Error occurred'),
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

describe('PDFMergerTool Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderComponent = () =>
    render(
      <BrowserRouter>
        <PDFMergerTool />
      </BrowserRouter>
    );

  it('renders initial drop zone state with merger title and compact mobile/tablet sizing', () => {
    renderComponent();
    expect(screen.getAllByText(/Merge PDF Files/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Combine multiple PDF documents/i).length).toBeGreaterThan(0);

    const dropzone = document.getElementById('file-drop-zone');
    expect(dropzone?.className).toContain('rounded-lg');
    expect(dropzone?.className).toContain('sm:rounded-xl');
    expect(dropzone?.className).toContain('lg:rounded-3xl');
    expect(dropzone?.className).toContain('min-h-[170px]');
    expect(dropzone?.className).toContain('sm:min-h-[210px]');
    expect(dropzone?.className).toContain('lg:min-h-[440px]');
  });

  it('accepts dropped PDF files and switches to sequence organizer view', async () => {
    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;

    const file1 = new File(['%PDF-1.4 file 1'], 'doc1.pdf', { type: 'application/pdf' });
    const file2 = new File(['%PDF-1.4 file 2'], 'doc2.pdf', { type: 'application/pdf' });

    fireEvent.change(dropInput, { target: { files: [file1, file2] } });

    await waitFor(() => {
      expect(screen.getByText('doc1.pdf')).toBeDefined();
      expect(screen.getByText('doc2.pdf')).toBeDefined();
      expect(screen.getByText(/Document Sequence \(2 PDFs\)/i)).toBeDefined();
    });
  });

  it('allows changing merge preset and custom output name', async () => {
    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file1 = new File(['%PDF-1.4 file 1'], 'doc1.pdf', { type: 'application/pdf' });
    const file2 = new File(['%PDF-1.4 file 2'], 'doc2.pdf', { type: 'application/pdf' });
    fireEvent.change(dropInput, { target: { files: [file1, file2] } });

    await waitFor(() => {
      expect(screen.getAllByText(/Standard/i).length).toBeGreaterThan(0);
    });

    // Select Print Ready preset
    const printPresetBtn = screen.getByRole('button', { name: /Print Ready/i });
    fireEvent.click(printPresetBtn);

    // Edit filename input
    const filenameInput = screen.getByPlaceholderText(/merged_document/i) as HTMLInputElement;
    fireEvent.change(filenameInput, { target: { value: 'annual_report' } });
    expect(filenameInput.value).toBe('annual_report');
  });

  it('executes merge, automatically saves PDF, and presents download/open success card', async () => {
    vi.spyOn(clientPdfEngine, 'mergePDFsLocally').mockResolvedValue({
      bytes: new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52]),
      sizeBytes: 1024,
      pageCount: 4,
    } as any);
    const downloadSpy = vi.spyOn(clientPdfEngine, 'downloadLocalPDF').mockImplementation(() => { });

    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file1 = new File(['%PDF-1.4 file 1'], 'doc1.pdf', { type: 'application/pdf' });
    const file2 = new File(['%PDF-1.4 file 2'], 'doc2.pdf', { type: 'application/pdf' });
    fireEvent.change(dropInput, { target: { files: [file1, file2] } });

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Merge PDF Now/i }).length).toBeGreaterThan(0);
    });

    // Redundant right-panel toggle & preview button should not be present
    expect(screen.queryByText(/In-Device Merge/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Open & Preview PDFs Before Merge/i })).toBeNull();

    const mergeBtn = screen.getAllByRole('button', { name: /Merge PDF Now/i })[0];
    fireEvent.click(mergeBtn);

    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledWith(
        expect.objectContaining({ filename: 'merged_document.pdf' })
      );
      expect(screen.getByText(/Merge Successful!/i)).toBeDefined();
      expect(screen.getByRole('button', { name: /Open Merged PDF/i })).toBeDefined();
      expect(screen.getByRole('button', { name: /Download Merged PDF/i })).toBeDefined();
      // Right-hand Parameters/Merge control deck must be hidden after merge completes
      expect(screen.queryByText(/Parameters & Options/i)).toBeNull();
      expect(screen.queryByRole('button', { name: /Merge PDF Now/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Reset & Start Over/i })).toBeNull();
    });
  });

  it('allows opening and navigating PDFs in a body-portaled preview modal before merging without clearing queue on Escape', async () => {
    vi.spyOn(clientPdfEngine, 'inspectPDFLocally').mockResolvedValue({
      pageCount: 3,
      title: 'Test Document',
    });

    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file1 = new File(['%PDF-1.4 file 1'], 'doc1.pdf', { type: 'application/pdf' });
    const file2 = new File(['%PDF-1.4 file 2'], 'doc2.pdf', { type: 'application/pdf' });
    fireEvent.change(dropInput, { target: { files: [file1, file2] } });

    const openDoc1Btn = await screen.findByRole('button', { name: 'Open doc1.pdf' });
    fireEvent.click(openDoc1Btn);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeDefined();
    expect(dialog.parentElement).toBe(document.body);
    const region = screen.getByRole('region', { name: 'PDF Viewer - doc1.pdf' });
    expect(region).toBeDefined();
    expect(region).not.toHaveAttribute('title');
    expect(screen.getByText(/PDF 1 of 2/i)).toBeDefined();
    expect(await screen.findByTestId('pdf-page-grid')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Inspect Page 1/i })).toBeInTheDocument();
    expect(document.querySelector('iframe')).toBeNull();

    // Can switch to Document View when desired
    fireEvent.click(screen.getByRole('button', { name: /^Document$/i }));
    expect(document.querySelector('iframe')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Page Grid/i }));
    expect(screen.getByTestId('pdf-page-grid')).toBeInTheDocument();

    // Navigate to next PDF in merge order
    fireEvent.click(screen.getByRole('button', { name: /Next PDF/i }));
    expect(await screen.findByRole('region', { name: 'PDF Viewer - doc2.pdf' })).toBeDefined();
    expect(screen.getByText(/PDF 2 of 2/i)).toBeDefined();

    // Pressing Escape should close the preview modal while preserving queued files
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.getByText('doc1.pdf')).toBeDefined();
    expect(screen.getByText('doc2.pdf')).toBeDefined();
  });

  it('opens a queued PDF as a full Page Grid in a new browser tab when clicking Open in New Tab', async () => {
    const mockPopup = { focus: vi.fn(), opener: window };
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(mockPopup as unknown as Window);

    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file1 = new File(['%PDF-1.4 file 1'], 'doc1.pdf', { type: 'application/pdf' });
    fireEvent.change(dropInput, { target: { files: [file1] } });

    const openTabBtn = await screen.findByRole('button', { name: 'Open doc1.pdf in new tab' });
    fireEvent.click(openTabBtn);

    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(String(openSpy.mock.calls[0][0])).toContain('/tools/pdf/page-grid?id=');
    expect(openSpy.mock.calls[0][1]).toBe('_blank');
    expect(mockPopup.focus).toHaveBeenCalled();

    openSpy.mockRestore();
  });

  it('allows upload & merge then gates download without auto-saving when pdf-merge requires Pro', async () => {
    const { useMaintenanceStore } = await import('@/store/maintenanceStore');
    const { useAuthStore } = await import('@/store/authStore');

    useMaintenanceStore.setState({
      tools: {
        'pdf-merge': {
          id: 'pdf-merge',
          name: 'PDF Merge',
          category: 'pdf',
          enabled: true,
          min_plan: 'pro',
          maintenance_mode: false,
        },
      },
    });
    useAuthStore.setState({ user: null, isAuthenticated: false });

    vi.spyOn(clientPdfEngine, 'mergePDFsLocally').mockResolvedValue({
      bytes: new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52]),
      sizeBytes: 1024,
      pageCount: 2,
    } as any);
    const downloadSpy = vi.spyOn(clientPdfEngine, 'downloadLocalPDF').mockImplementation(() => { });

    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file1 = new File(['%PDF-1.4 file 1'], 'doc1.pdf', { type: 'application/pdf' });
    const file2 = new File(['%PDF-1.4 file 2'], 'doc2.pdf', { type: 'application/pdf' });
    fireEvent.change(dropInput, { target: { files: [file1, file2] } });

    const mergeBtn = await screen.findByRole('button', { name: /Merge PDF Now/i });
    fireEvent.click(mergeBtn);

    await waitFor(() => {
      expect(screen.getByText(/Merge Successful!/i)).toBeInTheDocument();
      expect(screen.getByTestId('subscription-download-gate')).toBeInTheDocument();
      expect(screen.getByText('Upgrade Required')).toBeInTheDocument();
    });
    expect(downloadSpy).not.toHaveBeenCalled();

    useMaintenanceStore.setState({ tools: {} });
  });

  it('keeps Add More, Clear All, file size, preset headers, and preset pills nowrap/non-crushed in Document Sequence & Parameters UI', async () => {
    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file1 = new File(['%PDF-1.4 single'], 'annual_financial_statement_2026.pdf', { type: 'application/pdf' });
    fireEvent.change(dropInput, { target: { files: [file1] } });

    expect(await screen.findByText(/Document Sequence \(1 PDF\)/i)).toBeInTheDocument();

    const addMoreBtn = screen.getByRole('button', { name: /Add More/i });
    const clearAllBtn = screen.getByRole('button', { name: /Clear All/i });
    expect(addMoreBtn.className).toContain('whitespace-nowrap');
    expect(addMoreBtn.className).toContain('shrink-0');
    expect(clearAllBtn.className).toContain('whitespace-nowrap');
    expect(clearAllBtn.className).toContain('shrink-0');

    const sizeEl = screen.getAllByText(/0\.00 MB/i)[0];
    expect(sizeEl.className).toContain('whitespace-nowrap');

    const paramsLabel = screen.getByText(/Parameters & Options/i).closest('span.whitespace-nowrap');
    const presetBadge = screen.getByText(/Preset:/i).closest('span');
    expect(paramsLabel).not.toBeNull();
    expect(presetBadge?.className).toContain('whitespace-nowrap');

    const webEmailLabel = screen.getByText('Web & Email');
    expect(webEmailLabel.className).toContain('whitespace-nowrap');
  });
});
