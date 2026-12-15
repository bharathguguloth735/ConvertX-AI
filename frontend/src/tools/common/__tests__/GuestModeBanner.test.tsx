import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { GuestModeBanner } from '../GuestModeBanner';
import { useAuthStore } from '@/store/authStore';
import type { User } from '@/types';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, fallback?: string) => (typeof fallback === 'string' ? fallback : _key),
  }),
}));

const makeUser = (overrides: Partial<User> = {}): User => ({
  id: 'usr_123',
  email: 'user@example.com',
  username: 'convertxuser',
  full_name: 'ConvertX User',
  role: 'user',
  plan: 'free',
  is_active: true,
  is_email_verified: true,
  storage_used_bytes: 0,
  ai_requests_used: 0,
  conversions_used: 0,
  ...overrides,
});

describe('GuestModeBanner', () => {
  beforeEach(() => {
    act(() => {
      useAuthStore.getState().logout();
    });
  });

  const renderBanner = (initialEntry = '/tools/pdf/merge', props: Partial<React.ComponentProps<typeof GuestModeBanner>> = {}) =>
    render(
      <MemoryRouter initialEntries={[initialEntry]}>
        <GuestModeBanner {...props} />
      </MemoryRouter>
    );

  it('renders Guest Mode banner with Login and Create Account redirect links for unauthenticated users', () => {
    renderBanner('/tools/pdf/split?mode=range');

    expect(screen.getByTestId('guest-mode-banner')).toBeInTheDocument();
    expect(screen.getByText(/Guest Mode:/i)).toBeInTheDocument();

    const loginLink = screen.getByRole('link', { name: /Login/i });
    const registerLink = screen.getByRole('link', { name: /Sign Up|Create Account/i });

    expect(loginLink).toHaveAttribute('href', '/login?redirect=%2Ftools%2Fpdf%2Fsplit%3Fmode%3Drange');
    expect(registerLink).toHaveAttribute('href', '/register?redirect=%2Ftools%2Fpdf%2Fsplit%3Fmode%3Drange');
  });

  it('omits redirect query param on home and auth routes', () => {
    const { unmount } = renderBanner('/');
    expect(screen.getByRole('link', { name: /Login/i })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /Sign Up|Create Account/i })).toHaveAttribute('href', '/register');
    unmount();

    renderBanner('/login');
    expect(screen.getByRole('link', { name: /Login/i })).toHaveAttribute('href', '/login');
  });

  it.each([
    { label: 'Free plan user', overrides: { role: 'user' as const, plan: 'free' as const } },
    { label: 'Pro plan user', overrides: { role: 'user' as const, plan: 'pro' as const } },
    { label: 'Enterprise plan user', overrides: { role: 'user' as const, plan: 'enterprise' as const } },
    { label: 'Admin account', overrides: { role: 'admin' as const, plan: 'enterprise' as const } },
  ])('never renders for logged-in $label', ({ overrides }) => {
    act(() => {
      useAuthStore.getState().setAuth(makeUser(overrides), 'access_tok', 'refresh_tok');
    });

    renderBanner('/tools/ai/analyzer');
    expect(screen.queryByTestId('guest-mode-banner')).not.toBeInTheDocument();
  });

  it('hides even if only user object is populated without isAuthenticated flag and vice-versa', () => {
    act(() => {
      useAuthStore.setState({ user: makeUser({ plan: 'pro' }), isAuthenticated: false });
    });
    const { rerender } = renderBanner('/tools/pdf/compress');
    expect(screen.queryByTestId('guest-mode-banner')).not.toBeInTheDocument();

    act(() => {
      useAuthStore.setState({ user: null, isAuthenticated: true });
    });
    rerender(
      <MemoryRouter initialEntries={['/tools/pdf/compress']}>
        <GuestModeBanner />
      </MemoryRouter>
    );
    expect(screen.queryByTestId('guest-mode-banner')).not.toBeInTheDocument();
  });

  it('hides immediately when a guest logs in and re-appears cleanly when logging out', () => {
    renderBanner('/tools/batch-converter');
    expect(screen.getByTestId('guest-mode-banner')).toBeInTheDocument();

    act(() => {
      useAuthStore.getState().setAuth(makeUser({ plan: 'pro' }), 'access_tok', 'refresh_tok');
    });
    expect(screen.queryByTestId('guest-mode-banner')).not.toBeInTheDocument();

    act(() => {
      useAuthStore.getState().logout();
    });
    expect(screen.getByTestId('guest-mode-banner')).toBeInTheDocument();
  });

  it('dismisses locally without requiring onDismiss and invokes optional onDismiss callback', () => {
    const onDismiss = vi.fn();
    renderBanner('/tools/image/crop', { onDismiss });

    const dismissButton = screen.getByRole('button', { name: /Dismiss guest banner/i });
    fireEvent.click(dismissButton);

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('guest-mode-banner')).not.toBeInTheDocument();

    // After login + logout cycle, banner appears again for the new guest session
    act(() => {
      useAuthStore.getState().setAuth(makeUser(), 'tok', 'ref');
    });
    act(() => {
      useAuthStore.getState().logout();
    });
    expect(screen.getByTestId('guest-mode-banner')).toBeInTheDocument();
  });

  it('renders PC-only extra guest information pills hidden on mobile and tablet and absent when logged in', () => {
    renderBanner('/tools/pdf/merge');

    const pcInfo = screen.getByTestId('guest-mode-pc-info');
    expect(pcInfo).toBeInTheDocument();
    expect(pcInfo.className).toContain('hidden');
    expect(pcInfo.className).toContain('lg:flex');
    expect(screen.queryByText('Zero-Retention SSL')).not.toBeInTheDocument();
    expect(screen.getByText('Auto-deletes in 2 hours')).toBeInTheDocument();
    const xlPerk = screen.getByText('No Watermarks · 20 Free AI Credits');
    expect(xlPerk).toBeInTheDocument();
    expect(xlPerk.className).toContain('hidden');
    expect(xlPerk.className).toContain('xl:inline-flex');

    act(() => {
      useAuthStore.getState().setAuth(makeUser({ plan: 'free' }), 'tok', 'ref');
    });
    expect(screen.queryByTestId('guest-mode-pc-info')).not.toBeInTheDocument();
  });
});
