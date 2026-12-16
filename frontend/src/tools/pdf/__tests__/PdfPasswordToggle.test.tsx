import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { PDFProtectTool, PDFUnlockTool } from '../PdfTools';

vi.mock('@/api/client', () => ({
  default: {
    post: vi.fn().mockResolvedValue({ data: {} }),
    get: vi.fn().mockResolvedValue({ data: {} }),
  },
  uploadWithProgress: vi.fn(),
  getUserFriendlyErrorMessage: (e: any) => e?.message || 'Error',
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, fallback?: string) => (typeof fallback === 'string' ? fallback : _key),
  }),
}));

vi.mock('@/utils/clientPdfEngine', () => ({
  inspectPDFLocally: vi.fn().mockResolvedValue({ pageCount: 1 }),
}));

describe('PDFProtectTool and PDFUnlockTool password visibility toggle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('toggles Protect PDF password between hidden and visible text with the eye button', async () => {
    const { container } = render(
      <BrowserRouter>
        <PDFProtectTool />
      </BrowserRouter>
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const samplePdf = new File(['%PDF-1.4\n%%EOF'], 'secret.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [samplePdf] } });

    const passwordInput = (await screen.findByLabelText(/^Password$/i)) as HTMLInputElement;
    expect(passwordInput.type).toBe('password');

    const toggleBtn = screen.getByRole('button', { name: /Show password/i });
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggleBtn);
    expect(passwordInput.type).toBe('text');
    expect(screen.getByRole('button', { name: /Hide password/i })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Hide password/i }));
    expect(passwordInput.type).toBe('password');
  });

  it('toggles Unlock PDF original password between hidden and visible text with the eye button', async () => {
    const { container } = render(
      <BrowserRouter>
        <PDFUnlockTool />
      </BrowserRouter>
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const samplePdf = new File(['%PDF-1.4\n%%EOF'], 'locked.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [samplePdf] } });

    const passwordInput = (await screen.findByLabelText(/^Original Password$/i)) as HTMLInputElement;
    expect(passwordInput.type).toBe('password');

    const toggleBtn = screen.getByRole('button', { name: /Show original password/i });
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggleBtn);
    expect(passwordInput.type).toBe('text');
    expect(screen.getByRole('button', { name: /Hide original password/i })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Hide original password/i }));
    expect(passwordInput.type).toBe('password');
  });
});
