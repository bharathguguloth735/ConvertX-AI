import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { uploadWithProgress } from '@/api/client';
import { AITranslatorPage } from '../AITranslatorPage';
import { useAuthStore } from '@/store/authStore';
import { useAICreditStore } from '@/store/aiCreditStore';

vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn().mockResolvedValue({
      data: {
        is_authenticated: true,
        is_guest: false,
        plan: 'enterprise',
        plan_name: 'Enterprise',
        is_unlimited: true,
        credits_used: 12,
        credits_limit: -1,
        credits_remaining: -1,
      },
    }),
    post: vi.fn(),
  },
  uploadWithProgress: vi.fn(),
  getUserFriendlyErrorMessage: (e: any) => e?.message || 'Error',
}));

describe('AITranslatorPage responsive studio headers and controls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      user: {
        id: 'u_adm',
        email: 'admin@example.com',
        username: 'admin',
        role: 'admin',
        plan: 'enterprise',
        is_active: true,
        is_email_verified: true,
      } as any,
      accessToken: 'tok',
      isAuthenticated: true,
    });
  });

  it('prevents label wrapping on From:/To:, keeps 10,000/10,000 single-line, and prevents Copy/TXT button clipping', async () => {
    vi.mocked(uploadWithProgress).mockResolvedValueOnce({
      data: {
        original_text: 'A'.repeat(10000),
        translated_text: '1. प्रस्तावना\n\nसमुदाय सहभागिता छात्रों को व्यावहारिक अनुभव प्रदान करती है।',
        filename: 'civil_header_cropped.pdf',
      },
    } as any);

    const { container } = render(
      <MemoryRouter>
        <AITranslatorPage />
      </MemoryRouter>
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const pdfFile = new File(['%PDF-1.4'], 'civil_header_cropped.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    // Wait for studio view after translation completes
    const fromLabel = await screen.findByText('From:');
    const toLabel = screen.getByText('To:');
    expect(fromLabel.className).toContain('whitespace-nowrap');
    expect(fromLabel.className).toContain('shrink-0');
    expect(toLabel.className).toContain('whitespace-nowrap');
    expect(toLabel.className).toContain('shrink-0');

    const fromHeader = fromLabel.closest('div')?.parentElement as HTMLElement;
    const toHeader = toLabel.closest('div')?.parentElement as HTMLElement;
    expect(fromHeader.className).toContain('flex-wrap');
    expect(toHeader.className).toContain('flex-wrap');

    expect(screen.getByText('civil_header_cropped.pdf')).toBeInTheDocument();

    const counter = screen.getByText('10,000/10,000');
    expect(counter.className).toContain('whitespace-nowrap');
    expect(counter.className).toContain('tabular-nums');

    const clearBtn = screen.getByRole('button', { name: /^Clear$/i });
    expect(clearBtn.className).toContain('whitespace-nowrap');

    const copyBtn = screen.getByRole('button', { name: /^Copy$/i });
    const txtBtn = screen.getByRole('button', { name: /^TXT$/i });
    expect(copyBtn.className).toContain('whitespace-nowrap');
    expect(copyBtn.className).toContain('shrink-0');
    expect(copyBtn.className).not.toContain('btn-secondary');
    expect(txtBtn.className).toContain('whitespace-nowrap');
    expect(txtBtn.className).toContain('shrink-0');
    expect(txtBtn.className).not.toContain('btn-secondary');

    const footerEngine = screen.getByText(/Engine: ConvertX Multilingual AI/i);
    expect(footerEngine.parentElement?.className).toContain('flex-wrap');
  });

  it('opens credit gate modal and does not leave file stuck on Ready when guest trial is already exhausted', async () => {
    useAuthStore.getState().logout();
    useAICreditStore.setState({
      isGuest: true,
      plan: 'guest',
      planName: 'Guest Trial',
      isUnlimited: false,
      creditsUsed: 1,
      creditsLimit: 1,
      creditsRemaining: 0,
      guestTrial: {
        limit: 1,
        used: 1,
        remaining: 0,
        upload_used: true,
        questions_used: 0,
        can_ask_trial_question: false,
        exhausted: true,
      },
    });

    const apiClient = (await import('@/api/client')).default;
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        is_authenticated: false,
        is_guest: true,
        plan: 'guest',
        plan_name: 'Guest Trial',
        is_unlimited: false,
        credits_used: 1,
        credits_limit: 1,
        credits_remaining: 0,
        guest_trial: {
          limit: 1,
          used: 1,
          remaining: 0,
          upload_used: true,
          questions_used: 0,
          can_ask_trial_question: false,
          exhausted: true,
        },
      },
    } as any);

    const { container } = render(
      <MemoryRouter>
        <AITranslatorPage />
      </MemoryRouter>
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const secondFile = new File(['%PDF-1.4'], 'scanned_document (2).pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [secondFile] } });

    expect(await screen.findByTestId('ai-credit-gate-modal')).toBeInTheDocument();
    expect(uploadWithProgress).not.toHaveBeenCalled();
    expect(screen.queryByText(/Document Loaded & Ready/i)).not.toBeInTheDocument();
    expect(screen.queryByText('scanned_document (2).pdf')).not.toBeInTheDocument();
  });

  it('clears file state when server rejects upload with 403 and resets fully on New Document', async () => {
    vi.mocked(uploadWithProgress)
      .mockResolvedValueOnce({
        data: {
          original_text: 'Hello world',
          translated_text: 'नमस्ते दुनिया',
          filename: 'first_doc.pdf',
        },
      } as any)
      .mockRejectedValueOnce({
        response: {
          status: 403,
          data: {
            error_code: 'AI_GUEST_TRIAL_EXHAUSTED',
            message: 'Your 1-time free Guest AI trial is complete.',
            details: {
              requires_login: true,
              free_credits_on_signup: 20,
              process: 'translate_file',
              process_cost: 2,
            },
          },
        },
      });

    const { container } = render(
      <MemoryRouter>
        <AITranslatorPage />
      </MemoryRouter>
    );

    const firstInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(firstInput, {
      target: { files: [new File(['%PDF-1.4'], 'first_doc.pdf', { type: 'application/pdf' })] },
    });

    expect(await screen.findByText('नमस्ते दुनिया')).toBeInTheDocument();

    // Clicking New Document must clear docFile too so old file isn't shown as Ready
    fireEvent.click(screen.getByRole('button', { name: /New Document/i }));
    await waitFor(() => {
      expect(screen.getByText(/Drag & Drop File Here/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Document Loaded & Ready/i)).not.toBeInTheDocument();
    expect(screen.queryByText('first_doc.pdf')).not.toBeInTheDocument();

    // Dropping a second file that fails with 403 must open gate modal without leaving file stuck on Ready
    const secondInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(secondInput, {
      target: { files: [new File(['%PDF-1.4'], 'scanned_document (2).pdf', { type: 'application/pdf' })] },
    });

    expect(await screen.findByTestId('ai-credit-gate-modal')).toBeInTheDocument();
    expect(screen.queryByText(/Document Loaded & Ready/i)).not.toBeInTheDocument();
    expect(screen.queryByText('scanned_document (2).pdf')).not.toBeInTheDocument();
  });
});
