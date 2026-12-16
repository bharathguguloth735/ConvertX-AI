import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useAICreditStore } from '@/store/aiCreditStore';
import { useAuthStore } from '@/store/authStore';
import { AICreditTrackerBanner } from '../AICreditTracker';
import { AICreditGateModal } from '../AICreditGateModal';

describe('AI Credit System (Store, Tracker Ticket & Gate Modal)', () => {
  beforeEach(() => {
    useAuthStore.getState().logout();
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
      },
    });
  });

  it('extracts guest login requirement when 1-time trial is exhausted', () => {
    const err = {
      response: {
        status: 403,
        data: {
          error_code: 'AI_GUEST_TRIAL_EXHAUSTED',
          message: 'Your 1-time free Guest AI trial is complete.',
          details: {
            requires_login: true,
            free_credits_on_signup: 20,
            process: 'ask_document',
            process_cost: 1,
          },
        },
      },
    };

    const gate = useAICreditStore.getState().extractGateError(err);
    expect(gate).not.toBeNull();
    expect(gate?.kind).toBe('guest_login_required');
    expect(gate?.freeCreditsOnSignup).toBe(20);
    expect(useAICreditStore.getState().guestTrial.exhausted).toBe(true);
    expect(useAICreditStore.getState().creditsRemaining).toBe(0);
  });

  it('updates authenticated used and remaining credit balances live', () => {
    useAuthStore.getState().setAuth(
      {
        id: 'u1',
        email: 'u1@example.com',
        username: 'u1',
        role: 'user',
        plan: 'free',
        is_active: true,
        is_email_verified: true,
        ai_requests_used: 0,
      },
      'tok_1',
      'ref_1'
    );

    useAICreditStore.getState().applyServerCredits({
      is_authenticated: true,
      is_guest: false,
      plan: 'free',
      plan_name: 'Free',
      is_unlimited: false,
      credits_used: 3,
      credits_limit: 20,
      credits_remaining: 17,
    });

    const state = useAICreditStore.getState();
    expect(state.creditsUsed).toBe(3);
    expect(state.creditsRemaining).toBe(17);
    expect(useAuthStore.getState().user?.ai_requests_used).toBe(3);
    expect(useAuthStore.getState().user?.ai_credits_remaining).toBe(17);
  });

  it('renders Guest Trial Ticket and Upload+Answer prompt correctly', () => {
    render(
      <MemoryRouter>
        <AICreditTrackerBanner
          isGuest
          planName="Guest 1-Time Trial"
          isUnlimited={false}
          creditsUsed={0}
          creditsLimit={1}
          creditsRemaining={1}
          primaryCost={2}
          secondaryCost={1}
          supportsUploadAndQa
          guestTrial={{
            limit: 1,
            used: 0,
            remaining: 1,
            upload_used: true,
            questions_used: 0,
            can_ask_trial_question: true,
            exhausted: false,
          }}
        />
      </MemoryRouter>
    );

    expect(screen.getByTestId('ai-credit-ticket')).toBeInTheDocument();
    expect(screen.getByTestId('guest-trial-status')).toHaveTextContent(/Remaining: 1\/1 Available/i);
    expect(screen.queryByText(/Used: 0\/1/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Ask 1 free follow-up question now/i)).toBeInTheDocument();
  });

  it('renders authenticated user Used and Remaining credit ticket badges', () => {
    render(
      <MemoryRouter>
        <AICreditTrackerBanner
          isGuest={false}
          planName="Free"
          isUnlimited={false}
          creditsUsed={6}
          creditsLimit={20}
          creditsRemaining={14}
          primaryCost={2}
          processLabel="Analyze Upload"
          guestTrial={{
            limit: 1,
            used: 0,
            remaining: 1,
            upload_used: false,
            questions_used: 0,
            can_ask_trial_question: false,
            exhausted: false,
          }}
        />
      </MemoryRouter>
    );

    expect(screen.getByTestId('ai-credits-used')).toHaveTextContent('Used: 6');
    expect(screen.getByTestId('ai-credits-remaining')).toHaveTextContent('Remaining: 14 / 20');
    expect(screen.queryByText(/Analyze Upload/i)).not.toBeInTheDocument();
  });

  it('keeps Admin Unlimited ticket header/actions paired on row 1 and counters side-by-side on mobile row 2 across AI tools', () => {
    render(
      <MemoryRouter>
        <AICreditTrackerBanner
          isGuest={false}
          planName="Admin"
          isUnlimited={true}
          creditsUsed={12}
          creditsLimit={-1}
          creditsRemaining={-1}
          primaryCost={2}
          guestTrial={{
            limit: 1,
            used: 0,
            remaining: 1,
            upload_used: false,
            questions_used: 0,
            can_ask_trial_question: false,
            exhausted: false,
          }}
        />
      </MemoryRouter>
    );

    const ticket = screen.getByTestId('ai-credit-ticket');
    expect(ticket.className).toContain('grid-cols-[minmax(0,1fr)_auto]');
    expect(ticket.className).toContain('lg:flex');

    const titleBadge = screen.getByText(/Admin AI Credit Ticket/i).closest('span.row-start-1');
    const historyLink = screen.getByRole('link', { name: /Credit History/i });
    const actionsRow = historyLink.parentElement;
    const countersRow = screen.getByTestId('ai-credits-used').parentElement;

    expect(titleBadge?.className).toContain('col-start-1');
    expect(titleBadge?.className).toContain('row-start-1');
    expect(actionsRow?.className).toContain('col-start-2');
    expect(actionsRow?.className).toContain('row-start-1');
    expect(countersRow?.className).toContain('col-span-full');
    expect(countersRow?.className).toContain('row-start-2');
    expect(countersRow?.className).toContain('grid-cols-2');

    expect(screen.getByTestId('ai-credits-used')).toHaveTextContent('Used: 12');
    expect(screen.getByTestId('ai-credits-remaining')).toHaveTextContent('Remaining: Unlimited');
    expect(screen.queryByText(/Boost Credits/i)).not.toBeInTheDocument();
  });

  it('renders compact Login prompt modal without extra credit-tier clutter', () => {
    render(
      <MemoryRouter>
        <AICreditGateModal
          reason={{
            kind: 'guest_login_required',
            message: 'Your 1-time free Guest AI trial is complete.',
            freeCreditsOnSignup: 20,
          }}
          onClose={() => {}}
        />
      </MemoryRouter>
    );

    expect(screen.getByTestId('ai-credit-gate-modal')).toBeInTheDocument();
    expect(screen.getByText(/Login to Unlock Free AI Credits/i)).toBeInTheDocument();
    expect(screen.getByText(/Login to Continue/i)).toBeInTheDocument();
    expect(screen.getByText(/Sign Up \(\+20 Free\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/Included Free Upon Login/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Summary, Q&A, Classify/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Track your Used & Remaining/i)).not.toBeInTheDocument();

    const modalOverlay = screen.getByTestId('ai-credit-gate-modal');
    expect(modalOverlay.className).toContain('overflow-y-auto');
    expect(modalOverlay.className).toContain('items-start');
    expect(modalOverlay.className).toContain('sm:items-center');

    const card = modalOverlay.querySelector('.max-w-\\[480px\\]');
    expect(card).not.toBeNull();
    expect(screen.getByRole('link', { name: /Login to Continue/i }).className).toContain('whitespace-nowrap');
    expect(screen.getByRole('link', { name: /Sign Up \(\+20 Free\)/i }).className).toContain('whitespace-nowrap');
  });

  it('renders compact Upgrade modal without redundant credit stat grid for signed-in users', () => {
    render(
      <MemoryRouter>
        <AICreditGateModal
          reason={{
            kind: 'upgrade_required',
            message: 'Not enough AI credits remaining for Document Translation.',
            creditsUsed: 20,
            creditsLimit: 20,
            creditsRemaining: 0,
            requiredCredits: 2,
            recommendedPlan: 'pro',
          }}
          onClose={() => {}}
        />
      </MemoryRouter>
    );

    expect(screen.getByText(/Upgrade Your Plan for More AI Credits/i)).toBeInTheDocument();
    expect(screen.getByText(/Upgrade Plan/i)).toBeInTheDocument();
    expect(screen.getByText(/View Usage/i)).toBeInTheDocument();
    expect(screen.queryByText(/Credits Used/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Process Cost/i)).not.toBeInTheDocument();
  });
});
