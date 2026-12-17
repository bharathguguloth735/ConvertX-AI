import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import ScanToPDFToolPage from '../ScanToPDFToolPage';
import * as documentScanner from '@/utils/documentScanner';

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

describe('ScanToPDFToolPage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderComponent = () =>
    render(
      <BrowserRouter>
        <ScanToPDFToolPage />
      </BrowserRouter>
    );

  it('renders initial scanning interface with upload button', () => {
    renderComponent();
    expect(screen.getByText(/Upload Photos/i)).toBeDefined();
  });

  it('activates camera stream with live scanner overlay and clean controls without toggle clutter', async () => {
    const stopMock = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: stopMock }],
        }),
      },
    });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);

    renderComponent();

    expect(await screen.findByTestId('scanner-top-guidance')).toHaveTextContent(
      'Show item or document inside border'
    );
    expect(screen.getByRole('button', { name: /Capture Page 1/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /^Switch Camera$/i })).toBeDefined();
    expect(screen.getByText(/Upload Photos/i)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Auto-Capture/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Auto-Align/i })).toBeNull();
  });

  it('accepts uploaded image photos and renders scanned page queue', async () => {
    renderComponent();
    const fileInputs = document.querySelectorAll('input[type="file"]');
    const dropInput = fileInputs[fileInputs.length - 1] as HTMLInputElement;

    const sampleScan = new File(['mock scan image'], 'page1.png', { type: 'image/png' });
    fireEvent.change(dropInput, { target: { files: [sampleScan] } });

    await waitFor(() => {
      expect(screen.getByText(/Scanned Pages \(1\)/i)).toBeDefined();
      expect(screen.getByText(/Reorder, rotate or apply filters below/i)).toBeDefined();
      const heroHeading = screen.getByTestId('scan-hero-heading');
      expect(heroHeading.className).toContain('whitespace-nowrap');
      expect(heroHeading.className).toContain('inline-flex');
      const scannedHeader = screen.getByTestId('scanned-pages-header');
      expect(scannedHeader.className).toContain('flex-col');
      expect(scannedHeader.className).toContain('lg:flex-row');
      const actions = screen.getByTestId('scanned-pages-actions');
      expect(actions.className).toContain('grid-cols-2');
      expect(actions.className).toContain('sm:flex');
      expect(screen.getByRole('button', { name: /Add with Camera/i }).className).toContain('whitespace-nowrap');
      expect(screen.getByRole('button', { name: /^Clear$/i }).className).toContain('col-span-2');
      expect(screen.getByText('PDF Document')).toBeDefined();
      expect(screen.getByText('Clean Image')).toBeDefined();
      expect(screen.queryByText('Word Document')).toBeNull();
      expect(screen.queryByText('Excel Sheet')).toBeNull();
      expect(screen.queryByText('Plain Text')).toBeNull();
      const actionBar = screen.getByTestId('scan-action-bar');
      expect(actionBar.className).not.toContain('sticky');
      expect(actionBar.className).not.toContain('fixed');
    });
  });

  it('opens in-app Discard confirmation dialog instead of browser window.confirm when navigating back with unsaved pages', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    renderComponent();

    const fileInputs = document.querySelectorAll('input[type="file"]');
    const dropInput = fileInputs[fileInputs.length - 1] as HTMLInputElement;
    const sampleScan = new File(['mock scan image'], 'page1.png', { type: 'image/png' });
    fireEvent.change(dropInput, { target: { files: [sampleScan] } });

    await waitFor(() => {
      expect(screen.getByText(/Scanned Pages \(1\)/i)).toBeDefined();
    });

    const backLink = screen.getByRole('link', { name: /Back to Tools/i });
    fireEvent.click(backLink);

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeDefined();
    expect(screen.getByText('Discard Scanned Pages?')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Keep Scanning' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(backLink);
    fireEvent.click(screen.getByRole('button', { name: 'Discard & Go Back' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    confirmSpy.mockRestore();
  });

  it('automatically closes camera after capturing a page, directs to scanned view, and allows reopening with Add with Camera', async () => {
    const stopMock = vi.fn();
    const getUserMediaMock = vi.fn().mockResolvedValue({
      getTracks: () => [{ stop: stopMock }],
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: getUserMediaMock,
      },
    });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const captureSpy = vi.spyOn(documentScanner, 'captureAlignedFromVideo').mockResolvedValue({
      blob: new Blob(['mock-jpg'], { type: 'image/jpeg' }),
      dataUrl: 'data:image/jpeg;base64,ZmFrZQ==',
      width: 400,
      height: 500,
      wasAligned: true,
      cornersUsed: null,
    });

    renderComponent();

    const captureBtn = await screen.findByRole('button', { name: /Capture Page 1/i });
    fireEvent.click(captureBtn);

    // Camera should automatically stop tracks & close viewfinder, leaving scanned page & download options
    await waitFor(() => {
      expect(stopMock).toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: /Capture Page 1/i })).toBeNull();
      expect(screen.getByText(/Scanned Pages \(1\)/i)).toBeDefined();
      expect(screen.getByRole('button', { name: /Convert to PDF/i })).toBeDefined();
      expect(screen.getByTestId('scanner-capture-toast')).toHaveTextContent(/Aligned & captured!/i);
    });

    // User can re-open the camera anytime using "Add with Camera"
    const addWithCameraBtn = screen.getByRole('button', { name: /Add with Camera/i });
    fireEvent.click(addWithCameraBtn);

    expect(await screen.findByRole('button', { name: /Capture Page 2/i })).toBeDefined();
    expect(getUserMediaMock).toHaveBeenCalledTimes(2);

    captureSpy.mockRestore();
  });

  it('stops stale React StrictMode camera streams and releases all hardware tracks on unmount', async () => {
    const trackStops: Array<ReturnType<typeof vi.fn>> = [];
    const deferredResolvers: Array<(stream: MediaStream) => void> = [];

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockImplementation(
          () =>
            new Promise<MediaStream>((resolve) => {
              deferredResolvers.push(resolve);
            })
        ),
      },
    });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);

    const { unmount } = render(
      <React.StrictMode>
        <BrowserRouter>
          <ScanToPDFToolPage />
        </BrowserRouter>
      </React.StrictMode>
    );

    await waitFor(() => {
      expect(deferredResolvers.length).toBeGreaterThanOrEqual(2);
    });

    // Simulate both StrictMode mount streams resolving asynchronously
    for (const resolveFn of deferredResolvers) {
      const stopMock = vi.fn();
      trackStops.push(stopMock);
      resolveFn({ getTracks: () => [{ stop: stopMock }] } as unknown as MediaStream);
    }

    // Stale mount #1 stream must be stopped immediately while active mount #2 remains open
    await waitFor(() => {
      expect(trackStops[0]).toHaveBeenCalledTimes(1);
      expect(trackStops[trackStops.length - 1]).not.toHaveBeenCalled();
    });

    // Leaving the page (unmount) must stop every remaining stream
    unmount();
    await waitFor(() => {
      for (const stopFn of trackStops) {
        expect(stopFn).toHaveBeenCalled();
      }
    });
  });

  it('immediately stops newly granted camera tracks if user closes camera before getUserMedia resolves', async () => {
    const stopMock = vi.fn();
    let resolveStream!: (stream: MediaStream) => void;

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockImplementation(
          () =>
            new Promise<MediaStream>((resolve) => {
              resolveStream = resolve;
            })
        ),
      },
    });

    renderComponent();

    // Close camera while getUserMedia is still pending
    const closeBtn = await screen.findByTitle('Back');
    fireEvent.click(closeBtn);

    // Resolve the late getUserMedia promise; tracks must immediately stop and camera must stay closed
    resolveStream({ getTracks: () => [{ stop: stopMock }] } as unknown as MediaStream);

    await waitFor(() => {
      expect(stopMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByRole('button', { name: /Capture Page/i })).toBeNull();
  });

  it('renders unclipped pulsing live indicator dot and centered viewfinder container', async () => {
    const stopMock = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: stopMock }],
        }),
      },
    });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);

    renderComponent();

    const dot = await screen.findByTestId('live-scanner-dot');
    expect(dot.className).toContain('relative');
    expect(dot.parentElement?.className).not.toContain('truncate');
    expect(screen.getByTestId('camera-scanner-card')).toHaveClass('max-w-3xl');
    expect(screen.getByTestId('camera-viewfinder-frame')).toBeInTheDocument();
  });

  it('compiles valid scanned PNG pages into a local PDF immediately without backend upload', async () => {
    const api = (await import('@/api/client')).default;
    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const raw = atob(pngBase64);
    const pngBytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) pngBytes[i] = raw.charCodeAt(i);

    const createUrlSpy = vi.fn().mockReturnValue('blob:local-scan-pdf');
    (URL as any).createObjectURL = createUrlSpy;

    renderComponent();
    const fileInputs = document.querySelectorAll('input[type="file"]');
    const dropInput = fileInputs[fileInputs.length - 1] as HTMLInputElement;

    const validScan = new File([pngBytes.buffer as ArrayBuffer], 'valid_scan.png', {
      type: 'image/png',
    });
    fireEvent.change(dropInput, { target: { files: [validScan] } });

    const convertBtn = await screen.findByRole('button', { name: /Convert to PDF/i });
    fireEvent.click(convertBtn);

    await waitFor(() => {
      expect(screen.getByText('Processing Complete!')).toBeInTheDocument();
      const dlLink = screen.getByRole('link', { name: /Download PDF/i });
      expect(dlLink.getAttribute('href')).toBe('blob:local-scan-pdf');
    });

    expect(api.post).not.toHaveBeenCalled();
  });
});
