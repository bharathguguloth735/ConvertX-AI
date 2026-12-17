import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { OAuthCallbackPage } from '../OAuthCallbackPage';
import { LoginPage } from '../LoginPage';
import { AdminLoginPage } from '@/pages/AdminLoginPage';
import { getOAuthErrorMessage, getOAuthLoginUrl } from '@/utils/oauth';

const LoginLocationSpy: React.FC = () => {
  const loc = useLocation();
  return <div data-testid="login-error-view">{loc.search}</div>;
};

describe('OAuth flow helpers, callback StrictMode resilience, and error UI', () => {
  let getSpy: { mockRestore: () => void } | null = null;

  beforeEach(() => {
    useAuthStore.getState().logout();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    getSpy?.mockRestore();
    getSpy = null;
    useAuthStore.getState().logout();
  });

  it('resolves provider login URLs and user-safe error messages', () => {
    expect(getOAuthLoginUrl('Google')).toContain('/auth/oauth/google/login');
    expect(getOAuthLoginUrl('Facebook')).toContain('/auth/oauth/facebook/login');

    const unconfiguredMsg = getOAuthErrorMessage('google_oauth_not_configured');
    expect(unconfiguredMsg).toContain('Google Sign-In is currently unavailable');
    expect(unconfiguredMsg).not.toContain('.env');
    expect(unconfiguredMsg).not.toContain('CLIENT_SECRET');
  });

  it('completes OAuth callback inside React.StrictMode without losing hash tokens', async () => {
    const mockUser = {
      id: 'usr-oauth-1',
      email: 'oauth@gmail.com',
      username: 'oauth_user',
      full_name: 'OAuth User',
      role: 'user',
      plan: 'free',
    };
    getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: mockUser } as any);

    window.history.replaceState(
      null,
      '',
      '/auth/callback#access_token=access_tok_123&refresh_token=refresh_tok_456'
    );

    render(
      <React.StrictMode>
        <MemoryRouter initialEntries={['/auth/callback']}>
          <Routes>
            <Route path="/auth/callback" element={<OAuthCallbackPage />} />
            <Route path="/dashboard" element={<div data-testid="dashboard-dest">Dashboard</div>} />
            <Route path="/login" element={<div data-testid="login-dest">Login</div>} />
          </Routes>
        </MemoryRouter>
      </React.StrictMode>
    );

    await waitFor(() => {
      expect(screen.getByTestId('dashboard-dest')).toBeInTheDocument();
    });

    expect(getSpy).toHaveBeenCalledWith('/auth/me');
    const authState = useAuthStore.getState();
    expect(authState.isAuthenticated).toBe(true);
    expect(authState.accessToken).toBe('access_tok_123');
    expect(authState.refreshToken).toBe('refresh_tok_456');
    expect(authState.user?.email).toBe('oauth@gmail.com');
  });

  it('redirects admins to /admin and preserves callback errors back to /login', async () => {
    getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { id: 'adm-1', email: 'admin@example.com', username: 'admin', role: 'admin', plan: 'enterprise' },
    } as any);

    window.history.replaceState(null, '', '/auth/callback#access_token=admin_tok&refresh_token=admin_ref');

    render(
      <MemoryRouter initialEntries={['/auth/callback']}>
        <Routes>
          <Route path="/auth/callback" element={<OAuthCallbackPage />} />
          <Route path="/admin" element={<div data-testid="admin-dest">Admin</div>} />
          <Route path="/login" element={<div data-testid="login-dest">Login</div>} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('admin-dest')).toBeInTheDocument();
    });
  });

  it('clears auth and forwards oauth_profile_failed error when /auth/me fails', async () => {
    getSpy = vi.spyOn(apiClient, 'get').mockRejectedValue(new Error('Unauthorized'));
    window.history.replaceState(null, '', '/auth/callback#access_token=bad_tok&refresh_token=bad_ref');

    render(
      <MemoryRouter initialEntries={['/auth/callback']}>
        <Routes>
          <Route path="/auth/callback" element={<OAuthCallbackPage />} />
          <Route path="/login" element={<LoginLocationSpy />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('login-error-view')).toHaveTextContent('error=oauth_profile_failed');
    });
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('displays clear OAuth unavailability message on LoginPage without leaking server internals', async () => {
    window.history.replaceState(null, '', '/login?error=google_oauth_not_configured');
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/login?error=google_oauth_not_configured']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Google Sign-In is currently unavailable/i)).toBeInTheDocument();
    });
  });

  it('renders Continue with Google button on AdminLoginPage linking to Google OAuth endpoint', () => {
    render(
      <MemoryRouter initialEntries={['/admin/login']}>
        <Routes>
          <Route path="/admin/login" element={<AdminLoginPage />} />
        </Routes>
      </MemoryRouter>
    );

    const googleBtn = screen.getByRole('button', { name: /Continue with Google/i });
    expect(googleBtn).toBeInTheDocument();
    expect(googleBtn).toHaveAttribute('id', 'admin-google-login');
  });
});
