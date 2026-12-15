import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FileText, Sliders } from 'lucide-react';
import { BatchOperationSelector } from '../BatchOperationSelector';
import { BatchFileQueue } from '../BatchFileQueue';
import { BatchResultCard } from '../BatchResultCard';
import BatchConverterPage from '../../BatchConverterPage';
import { BatchResultSummary } from '../types';

describe('BatchOperationSelector Component', () => {
  const mockOperations = [
    {
      id: 'pdf_to_docx',
      title: 'PDF to Word (.docx)',
      description: 'Extract formatted layout into editable documents',
      icon: FileText,
      accept: '.pdf',
      badge: 'Popular',
      targetExt: '.docx',
    },
    {
      id: 'image_compress',
      title: 'Bulk Image Compression',
      description: 'Compress JPG, PNG, and WebP images',
      icon: Sliders,
      accept: '.jpg,.png',
      badge: 'Smart Lossy',
      targetExt: 'Compressed',
    },
  ];

  it('renders all operations properly without the redundant active model banner', () => {
    render(
      <BatchOperationSelector
        operations={mockOperations}
        selectedOp="pdf_to_docx"
        isProcessing={false}
        quality={80}
        onSelectOp={vi.fn()}
        onSetQuality={vi.fn()}
      />
    );

    expect(screen.getByText('PDF to Word (.docx)')).toBeInTheDocument();
    expect(screen.getByText('Bulk Image Compression')).toBeInTheDocument();
    expect(screen.queryByText(/Neural Layout.*Active/i)).not.toBeInTheDocument();
  });

  it('calls onSelectOp when an operation is clicked', () => {
    const handleSelectOp = vi.fn();

    render(
      <BatchOperationSelector
        operations={mockOperations}
        selectedOp="pdf_to_docx"
        isProcessing={false}
        quality={80}
        onSelectOp={handleSelectOp}
        onSetQuality={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText('Bulk Image Compression'));
    expect(handleSelectOp).toHaveBeenCalledWith('image_compress');
  });

  it('shows quality slider presets when image_compress is selected', () => {
    const handleSetQuality = vi.fn();

    render(
      <BatchOperationSelector
        operations={mockOperations}
        selectedOp="image_compress"
        isProcessing={false}
        quality={75}
        onSelectOp={vi.fn()}
        onSetQuality={handleSetQuality}
      />
    );

    expect(screen.getByText('Compression Level')).toBeInTheDocument();
    expect(screen.getByText('75% Quality')).toBeInTheDocument();

    const balancedBtn = screen.getByRole('button', { name: /Balanced/i });
    fireEvent.click(balancedBtn);
    expect(handleSetQuality).toHaveBeenCalledWith(75);
  });
});

describe('BatchResultCard Component', () => {
  const mockResult: BatchResultSummary = {
    batchId: 'batch_test_123',
    operation: 'pdf_to_docx',
    totalFiles: 5,
    successfulCount: 5,
    failedCount: 0,
    zipFilename: 'ConvertX_Batch_Test.zip',
    zipSizeBytes: 1024 * 1024 * 2, // 2MB
    zipDownloadUrl: '/api/files/raw/outputs/test.zip',
    items: [],
  };

  it('renders summary statistics and download CTA', () => {
    const handleExport = vi.fn();
    const handleClear = vi.fn();

    render(
      <BatchResultCard
        result={mockResult}
        formatBytes={(bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`}
        onExportManifest={handleExport}
        onClearQueue={handleClear}
      />
    );

    expect(screen.getByText('Batch Conversion Completed!')).toBeInTheDocument();
    expect(screen.getByText(/Packaged into a compressed ZIP archive/i)).toBeInTheDocument();
    expect(screen.getByText(/Download \.ZIP/i)).toBeInTheDocument();

    const manifestBtn = screen.getByTitle('Download Audit Manifest (.JSON)');
    fireEvent.click(manifestBtn);
    expect(handleExport).toHaveBeenCalledTimes(1);

    const clearBtn = screen.getByTitle('Convert Another Batch');
    fireEvent.click(clearBtn);
    expect(handleClear).toHaveBeenCalledTimes(1);
  });

  it('gates .ZIP download behind subscription prompt when batch-converter requires Pro', async () => {
    const { useMaintenanceStore } = await import('@/store/maintenanceStore');
    const { useAuthStore } = await import('@/store/authStore');

    useMaintenanceStore.setState({
      tools: {
        'batch-converter': {
          id: 'batch-converter',
          name: 'Batch File Converter',
          category: 'pdf',
          enabled: true,
          min_plan: 'pro',
          maintenance_mode: false,
        },
      },
    });
    useAuthStore.setState({ user: null, isAuthenticated: false });

    render(
      <BatchResultCard
        result={mockResult}
        formatBytes={(bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`}
        onExportManifest={vi.fn()}
        onClearQueue={vi.fn()}
      />
    );

    expect(screen.getByText('Batch Conversion Completed!')).toBeInTheDocument();
    expect(screen.getByTestId('subscription-download-gate')).toBeInTheDocument();
    expect(screen.getByText('Upgrade Required')).toBeInTheDocument();
    expect(screen.getByText('Upgrade to Download Your Files')).toBeInTheDocument();
    expect(screen.queryByText(/Download \.ZIP/i)).not.toBeInTheDocument();
  });
});

describe('Batch Converter Mobile Layout Integrity', () => {
  it('prevents hero icon squishing, telemetry overflow, and target mode pill clipping on mobile viewports', () => {
    render(
      <MemoryRouter>
        <BatchConverterPage />
      </MemoryRouter>
    );

    const heading = screen.getByRole('heading', { level: 1, name: /Batch File Converter/i });
    const heroIcon = heading.previousElementSibling as HTMLElement;
    expect(heroIcon.className).toContain('shrink-0');
    expect(heroIcon.className).toContain('w-11');
    expect(
      screen.getByText('Convert up to 50 files in parallel and download one ZIP archive.')
    ).toBeInTheDocument();
    expect(screen.queryByText(/Neural Layout AI v4\.2 Active/i)).not.toBeInTheDocument();

    const concurrencyLabel = screen.getByText('Concurrency');
    expect(concurrencyLabel.className).toContain('truncate');
    expect(screen.getByText('RAM Sandbox').className).toContain('whitespace-nowrap');

    const targetModePill = screen.getByTestId('batch-target-mode-pill');
    expect(targetModePill.className).toContain('flex-wrap');
    const indicatorDot = targetModePill.querySelector('.rounded-full') as HTMLElement;
    expect(indicatorDot.className).toContain('shrink-0');

    const popularBadge = screen.getByText('Popular');
    expect(popularBadge.className).toContain('whitespace-nowrap');
    expect(popularBadge.className).toContain('shrink-0');
  });

  it('keeps queue filter select dropdowns compact without full-width override', () => {
    render(
      <BatchFileQueue
        items={[
          {
            id: 'item-1',
            file: new File(['hello'], 'doc.pdf', { type: 'application/pdf' }),
            name: 'doc.pdf',
            size: 5,
            status: 'queued',
          },
        ]}
        displayItems={[
          {
            id: 'item-1',
            file: new File(['hello'], 'doc.pdf', { type: 'application/pdf' }),
            name: 'doc.pdf',
            size: 5,
            status: 'queued',
          },
        ]}
        isProcessing={false}
        uploadProgress={0}
        elapsedSeconds={0}
        estimatedSeconds={1}
        searchQuery=""
        sortBy="default"
        statusFilter="all"
        isDragOverQueue={false}
        activeOpTitle="PDF to Word (.docx)"
        activeOpAccept=".pdf"
        formatBytes={(b) => `${b} B`}
        formatTime={(s) => `${s}s`}
        getFileExtension={() => 'PDF'}
        onSearchChange={vi.fn()}
        onSortChange={vi.fn()}
        onStatusFilterChange={vi.fn()}
        onDragOver={vi.fn()}
        onDragLeave={vi.fn()}
        onDrop={vi.fn()}
        onRemoveItem={vi.fn()}
      />
    );

    const selects = screen.getAllByRole('combobox');
    expect(selects.length).toBe(2);
    for (const sel of selects) {
      expect(sel.className).toContain('!w-auto');
      expect(sel.className).toContain('pr-8');
    }
  });
});
