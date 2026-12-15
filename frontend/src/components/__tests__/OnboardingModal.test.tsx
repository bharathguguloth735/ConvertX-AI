import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { OnboardingModal } from '../OnboardingModal';
import { useThemeStore } from '@/store/themeStore';

const ONBOARDING_KEY = 'convertxai_onboarding_done';

describe('OnboardingModal Component', () => {
  beforeEach(() => {
    localStorage.clear();
    useThemeStore.setState({ reducedMotion: false, showOnboarding: false });
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens after 800ms when user has not completed onboarding', () => {
    render(<OnboardingModal />);

    // Initially hidden
    expect(screen.queryByText('Welcome to ConvertXAI')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(900);
    });

    expect(screen.getByText('Welcome to ConvertXAI')).toBeInTheDocument();
  });

  it('does not open when onboarding is already marked done in localStorage', () => {
    localStorage.setItem(ONBOARDING_KEY, '1');

    render(<OnboardingModal />);

    act(() => {
      vi.advanceTimersByTime(900);
    });

    expect(screen.queryByText('Welcome to ConvertXAI')).not.toBeInTheDocument();
  });

  it('forceShow opens modal immediately regardless of localStorage', () => {
    localStorage.setItem(ONBOARDING_KEY, '1');

    render(<OnboardingModal forceShow={true} />);

    expect(screen.getByText('Welcome to ConvertXAI')).toBeInTheDocument();
  });

  it('steps through the onboarding sequence on clicking Next', () => {
    render(<OnboardingModal forceShow={true} />);

    expect(screen.getByText('Welcome to ConvertXAI')).toBeInTheDocument();

    // Click Next
    const nextBtn = screen.getByRole('button', { name: /Next/i });
    fireEvent.click(nextBtn);

    act(() => {
      vi.advanceTimersByTime(200);
    });

    expect(screen.getByText('Powerful Tools for Every File')).toBeInTheDocument();
  });

  it('dismisses and records completion when skipped', () => {
    const handleDismiss = vi.fn();
    render(<OnboardingModal forceShow={true} onDismiss={handleDismiss} />);

    const skipBtn = screen.getByRole('button', { name: /^Skip for now$/i });
    fireEvent.click(skipBtn);

    expect(localStorage.getItem(ONBOARDING_KEY)).toBe('1');
    expect(handleDismiss).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Welcome to ConvertXAI')).not.toBeInTheDocument();
  });

  it('animates animated vector scenes directionally without hiding the outer modal shell', () => {
    render(<OnboardingModal forceShow={true} />);

    const modalCard = screen.getByTestId('onboarding-modal-card');
    expect(modalCard.className).toContain('animate-tour-modal');
    expect(modalCard.className).not.toContain('opacity-0');
    expect(screen.getByTestId('tour-illustration-transfer')).toBeInTheDocument();

    // Step 1 -> Step 2 (forward slide)
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByText('Powerful Tools for Every File')).toBeInTheDocument();
    expect(modalCard.className).not.toContain('opacity-0');
    expect(screen.getByTestId('tour-illustration-media-drop')).toBeInTheDocument();
    const step2Body = screen.getByText(/Launch Scan Doc, Merge/i).closest('div');
    expect(step2Body?.className).toContain('animate-tour-step-forward');

    // Step 2 -> Step 1 via Back button (backward slide)
    fireEvent.click(screen.getByRole('button', { name: /Back/i }));
    expect(screen.getByText('Welcome to ConvertXAI')).toBeInTheDocument();
    const step1Body = screen.getByText(/Transfer, edit, convert/i).closest('div');
    expect(step1Body?.className).toContain('animate-tour-step-backward');

    // Step dot forward jump (Step 1 -> Step 4) and backward jump (Step 4 -> Step 2)
    fireEvent.click(screen.getByRole('button', { name: 'Go to step 4' }));
    expect(screen.getByText('Tailored to Every Screen & Preference')).toBeInTheDocument();
    expect(screen.getByText(/Open the Workspace Experience Hub/i).closest('div')?.className).toContain(
      'animate-tour-step-forward'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Go to step 2' }));
    expect(screen.getByText('Powerful Tools for Every File')).toBeInTheDocument();
    expect(screen.getByText(/Launch Scan Doc, Merge/i).closest('div')?.className).toContain(
      'animate-tour-step-backward'
    );
  });

  it('adapts automatically to individual route paths and supports switching paths inside the modal', () => {
    render(
      <MemoryRouter initialEntries={['/tools/ai/analyzer']}>
        <OnboardingModal forceShow={true} />
      </MemoryRouter>
    );

    // Automatically detects AI route and opens AI Suite guided tour
    expect(screen.getByText('Feed PDFs, Invoices, or Scans')).toBeInTheDocument();
    expect(screen.getByTestId('tour-illustration-ai-chat')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /AI Suite/i })).toHaveAttribute('aria-selected', 'true');

    // Switch individual path tab to PDF Studio and preview its animated tour
    fireEvent.click(screen.getByRole('tab', { name: /PDF Studio/i }));
    expect(screen.getByText('Drop PDFs, Scans, or Office Docs')).toBeInTheDocument();
    expect(screen.getByTestId('tour-illustration-media-drop')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open PDF Studio/i })).toBeInTheDocument();
    expect(screen.queryByText('/tools/pdf/*')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Next/i }).className).toContain('bg-brand-600');
  });

  it('renders clean backdrop without background red spotlight outline even when target elements exist', () => {
    const targetEl = document.createElement('div');
    targetEl.id = 'quick-studio-deck';
    document.body.appendChild(targetEl);

    try {
      render(
        <MemoryRouter initialEntries={['/']}>
          <OnboardingModal forceShow={true} />
        </MemoryRouter>
      );

      expect(screen.queryByTestId('tour-spotlight-ring')).not.toBeInTheDocument();
      expect(screen.queryByText(/Highlighted on screen:/i)).not.toBeInTheDocument();
      expect(screen.getByText(/Transfer, edit, convert/i)).toBeInTheDocument();

      // Unified single-panel layout without split inner body scroll trap
      const dialog = screen.getByRole('dialog');
      expect(dialog.className).toContain('overflow-y-auto');
      const modalCard = screen.getByTestId('onboarding-modal-card');
      expect(modalCard.className).toContain('my-auto');
      const bodyPanel = screen.getByText(/Transfer, edit, convert/i).closest('div')?.parentElement;
      expect(bodyPanel?.className).not.toContain('overflow-y-auto');
    } finally {
      targetEl.remove();
    }
  });
});
