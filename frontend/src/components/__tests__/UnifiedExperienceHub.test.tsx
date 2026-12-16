import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { UnifiedExperienceHub, WorkspaceHubNavButton } from '../UnifiedExperienceHub';
import { useThemeStore } from '@/store/themeStore';
import { useAuthStore } from '@/store/authStore';
import { changeLanguage } from '@/i18n/config';

// Mock i18n
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string) => k,
    i18n: {
      language: 'en',
      changeLanguage: vi.fn(),
    },
  }),
}));

vi.mock('@/i18n/config', () => ({
  changeLanguage: vi.fn(),
}));

describe('UnifiedExperienceHub', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.body.style.overflow = '';
    useThemeStore.setState({
      theme: 'light',
      isDark: false,
      zoom: 100,
      fontScale: 100,
      bgStyle: 'default',
      highContrast: false,
      darkContrast: false,
      highlightLinks: false,
      invertColors: false,
      highSaturation: false,
      largeCursor: false,
      reducedMotion: false,
      soundEffects: true,
      isHubOpen: false,
    });
  });

  it('renders navbar symbol button cleanly', () => {
    render(
      <>
        <WorkspaceHubNavButton />
        <UnifiedExperienceHub />
      </>
    );
    const dockBtn = screen.getByRole('button', { name: /open workspace display & preferences hub/i });
    expect(dockBtn).toBeInTheDocument();
    expect(dockBtn).toHaveAttribute('aria-label', 'Open Workspace Display & Preferences Hub');
    const icon = dockBtn.querySelector('[data-testid="workspace-hub-icon"]') as HTMLElement;
    expect(icon).toBeInTheDocument();
    expect(icon.querySelectorAll('rect')).toHaveLength(3);
  });

  it('opens experience modal when navbar button is clicked', () => {
    render(
      <>
        <WorkspaceHubNavButton />
        <UnifiedExperienceHub />
      </>
    );
    const dockBtn = screen.getByRole('button', { name: /open workspace display & preferences hub/i });
    fireEvent.click(dockBtn);

    expect(screen.getByText(/workspace experience hub/i)).toBeInTheDocument();
    expect(screen.getByText(/configure languages, dark mode/i)).toBeInTheDocument();
  });

  it('automatically opens on cursor hover (mouseEnter) and touch (touchStart)', () => {
    render(
      <>
        <WorkspaceHubNavButton />
        <UnifiedExperienceHub />
      </>
    );
    const dockBtn = screen.getByRole('button', { name: /open workspace display & preferences hub/i });

    // Test cursor hover
    fireEvent.mouseEnter(dockBtn);
    expect(useThemeStore.getState().isHubOpen).toBe(true);

    // Test touch start toggles
    fireEvent.touchStart(dockBtn);
    expect(useThemeStore.getState().isHubOpen).toBe(false);

    fireEvent.touchStart(dockBtn);
    expect(useThemeStore.getState().isHubOpen).toBe(true);
  });

  it('allows selecting only English and Hindi languages, with other languages removed', () => {
    useThemeStore.setState({ isHubOpen: true });
    render(<UnifiedExperienceHub />);

    expect(screen.getByText(/display language/i)).toBeInTheDocument();
    const hindiBtn = screen.getByRole('button', { name: /हिन्दी/i });
    expect(hindiBtn).toBeInTheDocument();
    fireEvent.click(hindiBtn);
    expect(changeLanguage).toHaveBeenCalledWith('hi');

    const englishBtn = screen.getByRole('button', { name: /english/i });
    expect(englishBtn).toBeInTheDocument();
    fireEvent.click(englishBtn);
    expect(changeLanguage).toHaveBeenCalledWith('en');

    // Telugu and other languages must NOT be present
    expect(screen.queryByRole('button', { name: /తెలుగు/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /मराठी/i })).not.toBeInTheDocument();
  });

  it('switches themes when theme buttons are clicked', () => {
    useThemeStore.setState({ isHubOpen: true });
    render(<UnifiedExperienceHub />);

    const darkBtn = screen.getByRole('button', { name: /dark eye comfort/i });
    fireEvent.click(darkBtn);
    expect(useThemeStore.getState().theme).toBe('dark');
    expect(useThemeStore.getState().isDark).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    const lightBtn = screen.getByRole('button', { name: /light clean & crisp/i });
    fireEvent.click(lightBtn);
    expect(useThemeStore.getState().theme).toBe('light');
    expect(useThemeStore.getState().isDark).toBe(false);
  });

  it('adjusts letter sizer font scale with stepper and presets', () => {
    useThemeStore.setState({ isHubOpen: true });
    render(<UnifiedExperienceHub />);

    const increaseBtn = screen.getByRole('button', { name: /increase letter size/i });
    fireEvent.click(increaseBtn);
    expect(useThemeStore.getState().fontScale).toBe(105);

    const decreaseBtn = screen.getByRole('button', { name: /decrease letter size/i });
    fireEvent.click(decreaseBtn);
    expect(useThemeStore.getState().fontScale).toBe(100);

    const preset115 = screen.getByRole('button', { name: /^a\+\s*115%/i });
    fireEvent.click(preset115);
    expect(useThemeStore.getState().fontScale).toBe(115);
  });

  it('toggles accessibility options (high contrast, highlight links, large cursor, high saturation)', () => {
    useThemeStore.setState({ isHubOpen: true });
    render(<UnifiedExperienceHub />);

    const highContrastBtn = screen.getByRole('button', { name: /^high contrast/i });
    fireEvent.click(highContrastBtn);
    expect(useThemeStore.getState().highContrast).toBe(true);

    const highlightLinksBtn = screen.getByRole('button', { name: /^highlight links/i });
    fireEvent.click(highlightLinksBtn);
    expect(useThemeStore.getState().highlightLinks).toBe(true);

    const largeCursorBtn = screen.getByRole('button', { name: /^large cursor/i });
    fireEvent.click(largeCursorBtn);
    expect(useThemeStore.getState().largeCursor).toBe(true);

    const highSaturationBtn = screen.getByRole('button', { name: /^high saturation/i });
    fireEvent.click(highSaturationBtn);
    expect(useThemeStore.getState().highSaturation).toBe(true);

    // Dark Contrast and Invert Colors must be removed
    expect(screen.queryByRole('button', { name: /^dark contrast/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^invert colors/i })).not.toBeInTheDocument();
  });

  it('has removed canvas ambiance and wallpapers section', () => {
    useThemeStore.setState({ isHubOpen: true });
    render(<UnifiedExperienceHub />);

    expect(screen.queryByText(/canvas ambiance & wallpapers/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cosmic aurora/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cyber matrix/i })).not.toBeInTheDocument();
  });

  it('closes panel when Close button is clicked and does not render a Done button or bottom status strip', () => {
    useThemeStore.setState({ isHubOpen: true });
    render(<UnifiedExperienceHub />);

    // Assert that the Done button and status strip are completely removed
    expect(screen.queryByRole('button', { name: /^done$/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/all choices apply directly/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/auto-saved/i)).not.toBeInTheDocument();

    const closeBtn = screen.getByRole('button', { name: /close modal/i });
    fireEvent.click(closeBtn);
    expect(useThemeStore.getState().isHubOpen).toBe(false);
  });

  it('resets all preferences to default when Reset is clicked', () => {
    useThemeStore.setState({
      isHubOpen: true,
      zoom: 125,
      fontScale: 115,
      highContrast: true,
    });
    render(<UnifiedExperienceHub />);

    const resetBtn = screen.getByTitle(/reset all preferences to default/i);
    fireEvent.click(resetBtn);

    expect(useThemeStore.getState().zoom).toBe(100);
    expect(useThemeStore.getState().fontScale).toBe(100);
    expect(useThemeStore.getState().highContrast).toBe(false);
  });

  it('stays open on mobile tap (touchStart followed by synthesized mouseEnter, click, and mouseLeave)', () => {
    vi.useFakeTimers();
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 390 });

    try {
      render(
        <>
          <WorkspaceHubNavButton triggerId="workspace-hub-trigger-mobile" />
          <UnifiedExperienceHub />
        </>
      );
      const dockBtn = screen.getByRole('button', { name: /open workspace display & preferences hub/i });

      // Simulate full browser touch-tap sequence: touchStart -> mouseEnter -> click -> mouseLeave
      fireEvent.touchStart(dockBtn);
      fireEvent.mouseEnter(dockBtn);
      fireEvent.click(dockBtn);
      fireEvent.mouseLeave(dockBtn);

      vi.advanceTimersByTime(500);

      expect(useThemeStore.getState().isHubOpen).toBe(true);
      const hubTitle = screen.getByText(/workspace experience hub/i);
      expect(hubTitle).toBeInTheDocument();
      expect(hubTitle.className).not.toContain('truncate');
      expect(screen.getByText(/display language/i).className).toContain('whitespace-nowrap');

      // Interacting inside the hub (tapping Dark Mode) keeps it open
      const darkBtn = screen.getByRole('button', { name: /dark eye comfort/i });
      fireEvent.touchStart(darkBtn);
      fireEvent.click(darkBtn);
      vi.advanceTimersByTime(500);
      expect(useThemeStore.getState().isHubOpen).toBe(true);

      // Second tap on trigger closes it cleanly without double-toggling
      fireEvent.touchStart(dockBtn);
      fireEvent.click(dockBtn);
      expect(useThemeStore.getState().isHubOpen).toBe(false);
    } finally {
      Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: originalWidth });
      vi.useRealTimers();
    }
  });

  it('does not auto-open or auto-close on mouse hover/leave in mobile viewports (< 768px)', () => {
    vi.useFakeTimers();
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 375 });

    try {
      render(
        <>
          <WorkspaceHubNavButton triggerId="workspace-hub-trigger-mobile" />
          <UnifiedExperienceHub />
        </>
      );
      const dockBtn = screen.getByRole('button', { name: /open workspace display & preferences hub/i });

      fireEvent.mouseEnter(dockBtn);
      expect(useThemeStore.getState().isHubOpen).toBe(false);

      fireEvent.click(dockBtn);
      expect(useThemeStore.getState().isHubOpen).toBe(true);

      fireEvent.mouseLeave(dockBtn);
      vi.advanceTimersByTime(500);
      expect(useThemeStore.getState().isHubOpen).toBe(true);
    } finally {
      Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: originalWidth });
      vi.useRealTimers();
    }
  });

  it('does not render guided tour launcher for guest or authenticated users', () => {
    useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false });
    useThemeStore.setState({ isHubOpen: true, showOnboarding: false });
    const { rerender } = render(<UnifiedExperienceHub />);

    expect(screen.queryByRole('button', { name: /start guided tour/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/new to convertxai\?/i)).not.toBeInTheDocument();

    useAuthStore.setState({
      user: {
        id: 'u_pro',
        email: 'pro@example.com',
        username: 'prouser',
        role: 'user',
        plan: 'pro',
        is_active: true,
        is_email_verified: true,
      } as any,
      accessToken: 'tok_123',
      isAuthenticated: true,
    });
    rerender(<UnifiedExperienceHub />);

    expect(screen.queryByRole('button', { name: /start guided tour/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/new to convertxai\?/i)).not.toBeInTheDocument();
    expect(useThemeStore.getState().showOnboarding).toBe(false);
    useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false });
  });
});
