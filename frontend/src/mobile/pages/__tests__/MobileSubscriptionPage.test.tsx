import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import MobileSubscriptionPage from '../MobileSubscriptionPage';
import { useAuthStore } from '@/store/authStore';

vi.mock('@/mobile/components/MobileLayout', () => ({
  MobileLayout: ({ children }: any) => <div>{children}</div>,
}));

// Also mock relative import used in MobileSubscriptionPage
vi.mock('../components/MobileLayout', () => ({
  MobileLayout: ({ children }: any) => <div>{children}</div>,
}));

describe('MobileSubscriptionPage Spec Parity & Deep-Links', () => {
  beforeEach(() => {
    useAuthStore.setState({ isAuthenticated: false, accessToken: null, user: null });
  });

  it('displays canonical Free, Student, and paid plan quotas and INR pricing', () => {
    render(
      <MemoryRouter initialEntries={['/mobile/subscription']}>
        <MobileSubscriptionPage />
      </MemoryRouter>
    );

    expect(screen.getByText('10 conversions / month')).toBeInTheDocument();
    expect(screen.getByText('10 MB max file size')).toBeInTheDocument();
    expect(screen.getByText('20 Free AI Credits / month')).toBeInTheDocument();
    expect(screen.getByText('100 AI Credits / month')).toBeInTheDocument();
    expect(screen.getByText('99')).toBeInTheDocument();
    expect(screen.getByText('499')).toBeInTheDocument();
    expect(screen.getByText('1,999')).toBeInTheDocument();
    expect(screen.getByText('4,999')).toBeInTheDocument();
  });

  it('routes unauthenticated Pro upgrade to login and authenticated upgrade directly to checkout deep-link', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/mobile/subscription']}>
        <Routes>
          <Route path="/mobile/subscription" element={<MobileSubscriptionPage />} />
          <Route path="/login" element={<div data-testid="mob-login-redirect">Mobile Login Redirect</div>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Upgrade to PRO/i }));
    expect(screen.getByTestId('mob-login-redirect')).toBeInTheDocument();
    unmount();

    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: 'tok_mob',
      user: { id: 'u_mob', email: 'm@example.com', username: 'm_u', role: 'user', plan: 'free' } as any,
    });

    render(
      <MemoryRouter initialEntries={['/mobile/subscription']}>
        <Routes>
          <Route path="/mobile/subscription" element={<MobileSubscriptionPage />} />
          <Route path="/dashboard/subscription" element={<div data-testid="sub-checkout-target">Sub Page</div>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Upgrade to PRO/i }));
    expect(screen.getByTestId('sub-checkout-target')).toBeInTheDocument();
  });
});
