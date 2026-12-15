import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ImagesToPDFTool } from '../ImagesToPDFTool';
import { useAuthStore } from '@/store/authStore';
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

describe('ImagesToPDFTool Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderComponent = () =>
    render(
      <BrowserRouter>
        <ImagesToPDFTool />
      </BrowserRouter>
    );

  it('renders initial drop zone with Images to PDF title', () => {
    renderComponent();
    expect(screen.getAllByText(/Images to PDF/i).length).toBeGreaterThan(0);
  });

  it('renders specs key-value rows aligned right and workflow steps top-aligned without awkward wrapping', () => {
    renderComponent();
    const formatsLabel = screen.getByText('Accepted Formats');
    const formatsRow = formatsLabel.parentElement;
    expect(formatsRow?.parentElement?.className).not.toContain('divide-y');
    expect(formatsRow?.className).toContain('flex items-start justify-between');
    expect(formatsRow?.className).not.toContain('flex-wrap');
    expect(formatsLabel.className).toContain('shrink-0 whitespace-nowrap');
    expect(formatsRow?.lastElementChild?.className).toContain('text-right');

    const specsLabel = screen.getByText('Specifications');
    const specsRow = specsLabel.parentElement;
    expect(specsRow?.className).toContain('flex items-start justify-between');
    expect(specsRow?.className).not.toContain('flex-wrap');
    expect(specsRow?.lastElementChild?.className).toContain('text-right');

    const engineLabel = screen.getByText('Processing Engine');
    const engineRow = engineLabel.parentElement;
    expect(engineRow?.className).toContain('flex items-start justify-between');
    expect(engineRow?.className).not.toContain('flex-wrap');
    expect(engineRow?.lastElementChild?.className).toContain('text-right');
    expect(engineRow?.lastElementChild?.className).not.toContain('flex-1');
    expect(engineRow?.lastElementChild?.className).not.toContain('font-mono');

    const stepTitle = screen.getByText('Upload Document');
    const stepCard = stepTitle.parentElement?.parentElement;
    expect(stepCard?.className).toContain('items-start');
    expect(stepTitle.className).toContain('block');
  });

  it('handles image file selection and displays preview gallery and settings', async () => {
    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;

    const img1 = new File(['mock image 1'], 'photo1.jpg', { type: 'image/jpeg' });
    fireEvent.change(dropInput, { target: { files: [img1] } });

    await waitFor(() => {
      expect(screen.getByAltText('photo1.jpg')).toBeDefined();
      expect(screen.getByText(/Photo Album/i)).toBeDefined();
      expect(screen.getByText(/Page Size/i)).toBeDefined();
      expect(screen.getByText(/Orientation/i)).toBeDefined();
    });
  });

  it('converts images to PDF and displays download result', async () => {
    (api.post as any).mockResolvedValue({
      data: {
        download_url: '/api/files/download/converted_images.pdf',
        filename: 'images_document.pdf',
        size: 51200,
      },
    });

    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const img1 = new File(['mock image 1'], 'photo1.jpg', { type: 'image/jpeg' });
    fireEvent.change(dropInput, { target: { files: [img1] } });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Convert to PDF/i })).toBeDefined();
    });

    const convertBtn = screen.getByRole('button', { name: /Convert to PDF/i });
    fireEvent.click(convertBtn);

    await waitFor(() => {
      expect(screen.getByText(/PDF Ready!/i)).toBeDefined();
      expect(screen.getByText(/Download PDF/i)).toBeDefined();
      expect(screen.getByRole('link', { name: /Open PDF/i })).toBeDefined();
    });
  });

  it('reacts live on the left preview sheet when user toggles Portrait, Landscape, A4, LETTER, Fit, Margin, and Quality', async () => {
    renderComponent();
    const dropInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const img1 = new File(['mock image 1'], 'QrCode.jpeg', { type: 'image/jpeg' });
    fireEvent.change(dropInput, { target: { files: [img1] } });

    const summary = await screen.findByTestId('pdf-layout-preview-summary');
    const sheet = screen.getByTestId('pdf-sheet-preview-0');
    const marginGuide = screen.getByTestId('pdf-margin-guide-0');

    // Default: A4, Auto (portrait fallback 595.28/841.89), Small margin (5% padding + dashed margin guide)
    expect(summary).toHaveTextContent(/This is your PDF preview based on selected settings/i);
    expect(sheet.style.aspectRatio).toBe('595.28 / 841.89');
    expect(sheet.style.padding).toBe('5%');
    expect(marginGuide.className).toContain('border-dashed');

    // Switch to Landscape
    fireEvent.click(screen.getByRole('button', { name: /^landscape$/i }));
    expect(sheet.style.aspectRatio).toBe('841.89 / 595.28');
    expect(screen.getByText(/A4 · Landscape · Small Margin/i)).toBeDefined();

    // Switch Page Size to LETTER
    fireEvent.click(screen.getByRole('button', { name: /^LETTER$/i }));
    expect(sheet.style.aspectRatio).toBe('792.00 / 612.00');
    expect(screen.getByText(/LETTER · Landscape · Small Margin/i)).toBeDefined();

    // Switch Orientation back to Portrait
    fireEvent.click(screen.getByRole('button', { name: /^portrait$/i }));
    expect(sheet.style.aspectRatio).toBe('612.00 / 792.00');

    // Switch Margin to Large and then None
    fireEvent.click(screen.getByRole('button', { name: /^large$/i }));
    expect(sheet.style.padding).toBe('10%');
    expect(marginGuide.className).toContain('border-dashed');

    fireEvent.click(screen.getByRole('button', { name: /^none$/i }));
    expect(sheet.style.padding).toBe('0%');
    expect(marginGuide.className).not.toContain('border-dashed');

    // Switch Quality to Original
    fireEvent.click(screen.getByRole('button', { name: /^original$/i }));
    expect(summary).toHaveTextContent(/original Quality/i);
  });

  it('shows GuestModeBanner for guests and hides it once user logs in', () => {
    act(() => {
      useAuthStore.getState().logout();
    });
    renderComponent();
    expect(screen.getByTestId('guest-mode-banner')).toBeInTheDocument();

    act(() => {
      useAuthStore.setState({
        isAuthenticated: true,
        user: {
          id: 'u1',
          email: 'pro@example.com',
          username: 'prouser',
          full_name: 'Pro User',
          role: 'user',
          plan: 'pro',
          is_active: true,
          is_email_verified: true,
          storage_used_bytes: 0,
          ai_requests_used: 0,
          conversions_used: 0,
        },
      });
    });

    expect(screen.queryByTestId('guest-mode-banner')).not.toBeInTheDocument();

    act(() => {
      useAuthStore.getState().logout();
    });
  });
});
