import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { KnowledgeBasePage } from '../KnowledgeBasePage';
import { useAuthStore } from '@/store/authStore';
import { useAICreditStore } from '@/store/aiCreditStore';
import apiClient from '@/api/client';

vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
  }),
}));

function renderKnowledgeBase() {
  return render(
    <MemoryRouter>
      <KnowledgeBasePage />
    </MemoryRouter>
  );
}

describe('KnowledgeBasePage Credit System', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      isAuthenticated: false,
      accessToken: null,
      user: null,
    });
    useAICreditStore.setState({
      isGuest: true,
      plan: 'guest',
      planName: 'Guest Trial',
      isUnlimited: false,
      creditsUsed: 0,
      creditsLimit: 1,
      creditsRemaining: 1,
      freeCreditsOnSignup: 20,
      guestTrial: {
        limit: 1,
        used: 0,
        remaining: 1,
        upload_used: false,
        questions_used: 0,
        can_ask_trial_question: false,
        exhausted: false,
        session_token: null,
      },
    });
  });

  it('renders AI Credit System as a Read Guide card and reveals tiers and plan allowances inside the guide modal', async () => {
    (apiClient.get as any).mockResolvedValue({
      data: {
        is_authenticated: false,
        is_guest: true,
        plan: 'guest',
        plan_name: 'Guest Trial',
        is_unlimited: false,
        credits_used: 0,
        credits_limit: 1,
        credits_remaining: 1,
        free_credits_on_signup: 20,
      },
    });

    renderKnowledgeBase();

    const section = await screen.findByTestId('kb-credit-system-section');
    expect(section).toBeInTheDocument();
    expect(screen.getByText('Process-Based AI Credits')).toBeInTheDocument();
    expect(screen.getByText('Read Credit Guide')).toBeInTheDocument();
    expect(screen.queryByText(/1–3 Credits AI/i)).toBeNull();
    expect(section.querySelector('p')?.className).not.toContain('line-clamp-2');
    expect(screen.getByText('#Billing').className).toContain('hidden sm:inline-block');
    expect(screen.queryByTestId('ai-credit-ticket')).toBeNull();
    expect(screen.queryByText('Monthly AI Credit Allowances by Plan')).toBeNull();

    // Existing Knowledge Base articles remain rendered
    expect(screen.getByText('How to Merge Multiple PDF Documents')).toBeInTheDocument();

    // Open Read Credit Guide process modal to inspect full credit tiers and plan limits
    fireEvent.click(section);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Understanding the ConvertXAI AI Credit System & Plans' })
    ).toBeInTheDocument();
    expect(screen.getByTestId('ai-credit-ticket')).toHaveTextContent('Guest Trial Ticket');

    // Per-process credit tiers
    expect(screen.getByText('1 Credit')).toBeInTheDocument();
    expect(screen.getByText('2 Credits')).toBeInTheDocument();
    expect(screen.getByText('3 Credits')).toBeInTheDocument();
    expect(screen.getByText('0 AI credits')).toBeInTheDocument();

    // Monthly plan credit allowances
    expect(screen.getByText('1 Free Run')).toBeInTheDocument();
    expect(screen.getByText('20 / mo')).toBeInTheDocument();
    expect(screen.getByText('100 / mo')).toBeInTheDocument();
    expect(screen.getByText('500 / mo')).toBeInTheDocument();
    expect(screen.getByText('Unlimited')).toBeInTheDocument();
    expect(screen.getByText('Unlimited VIP')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close Guide' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows live signed-in credit balance and active plan inside the Read Credit Guide modal', async () => {
    (apiClient.get as any).mockResolvedValue({
      data: {
        is_authenticated: true,
        is_guest: false,
        plan: 'pro',
        plan_name: 'Pro',
        is_unlimited: false,
        credits_used: 42,
        credits_limit: 500,
        credits_remaining: 458,
      },
    });

    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: 'tok_test',
      user: {
        id: 'u_pro',
        email: 'pro@example.com',
        username: 'pro_user',
        role: 'user',
        plan: 'pro',
        ai_requests_used: 42,
        ai_credits_limit: 500,
        ai_credits_remaining: 458,
        is_active: true,
        is_email_verified: true,
      } as any,
    });

    renderKnowledgeBase();

    // Open step-by-step credit guide modal
    fireEvent.click(screen.getByRole('button', { name: /Read Credit Guide/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Understanding the ConvertXAI AI Credit System & Plans' })
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('ai-credits-remaining')).toHaveTextContent('458 / 500');
    });
    expect(screen.getByText('Active')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close Guide' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
