import { describe, it, expect, beforeEach } from 'vitest';
import { useAuthStore } from '../authStore';
import { User } from '@/types';

const mockUser: User = {
  id: 'usr_123',
  email: 'test@example.com',
  username: 'testuser',
  full_name: 'Test User',
  role: 'user',
  plan: 'free',
  is_active: true,
  is_email_verified: true,
  storage_used_bytes: 0,
  ai_requests_used: 0,
  conversions_used: 0,
};

describe('authStore Zustand store', () => {
  beforeEach(() => {
    useAuthStore.getState().logout();
  });

  it('initializes with logged-out state', () => {
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.user).toBeNull();
    expect(state.accessToken).toBeNull();
  });

  it('sets authentication state properly', () => {
    useAuthStore.getState().setAuth(mockUser, 'access_token_abc', 'refresh_token_xyz');
    const state = useAuthStore.getState();

    expect(state.isAuthenticated).toBe(true);
    expect(state.user?.email).toBe('test@example.com');
    expect(state.accessToken).toBe('access_token_abc');
    expect(state.refreshToken).toBe('refresh_token_xyz');
  });

  it('clears state on logout', () => {
    useAuthStore.getState().setAuth(mockUser, 'token1', 'token2');
    useAuthStore.getState().logout();

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.user).toBeNull();
    expect(state.accessToken).toBeNull();
    expect(state.refreshToken).toBeNull();
  });

  it('updates tokens via setTokens without modifying existing user object', () => {
    useAuthStore.getState().setAuth(mockUser, 'old_access', 'old_refresh');
    useAuthStore.getState().setTokens('new_access_token', 'new_refresh_token');

    const state = useAuthStore.getState();
    expect(state.user?.id).toBe('usr_123');
    expect(state.accessToken).toBe('new_access_token');
    expect(state.refreshToken).toBe('new_refresh_token');
    expect(state.isAuthenticated).toBe(true);
  });

  it('updates user profile via setUser while keeping current tokens intact', () => {
    useAuthStore.getState().setAuth(mockUser, 'access_token_123', 'refresh_token_456');

    const updatedUser: User = {
      ...mockUser,
      plan: 'pro',
      conversions_used: 15,
      storage_used_bytes: 52428800,
    };

    useAuthStore.getState().setUser(updatedUser);

    const state = useAuthStore.getState();
    expect(state.user?.plan).toBe('pro');
    expect(state.user?.conversions_used).toBe(15);
    expect(state.user?.storage_used_bytes).toBe(52428800);
    expect(state.accessToken).toBe('access_token_123');
    expect(state.refreshToken).toBe('refresh_token_456');
    expect(state.isAuthenticated).toBe(true);
  });

  it('allows safe multiple logout invocations without throwing', () => {
    expect(() => {
      useAuthStore.getState().logout();
      useAuthStore.getState().logout();
    }).not.toThrow();

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.user).toBeNull();
  });

  it('overwrites previous user session when a new user signs in', () => {
    useAuthStore.getState().setAuth(mockUser, 'token_user_1', 'refresh_user_1');

    const secondUser: User = {
      ...mockUser,
      id: 'usr_999',
      email: 'second@example.com',
      username: 'seconduser',
    };

    useAuthStore.getState().setAuth(secondUser, 'token_user_2', 'refresh_user_2');

    const state = useAuthStore.getState();
    expect(state.user?.id).toBe('usr_999');
    expect(state.user?.email).toBe('second@example.com');
    expect(state.accessToken).toBe('token_user_2');
    expect(state.refreshToken).toBe('refresh_user_2');
  });

  it('does not persist accessToken or refreshToken to localStorage (XSS protection)', () => {
    useAuthStore.getState().setAuth(mockUser, 'secret_access_jwt', 'secret_refresh_jwt');
    const persistedRaw = localStorage.getItem('convertxai-auth') || '';
    expect(persistedRaw).toContain('usr_123');
    expect(persistedRaw).not.toContain('secret_access_jwt');
    expect(persistedRaw).not.toContain('secret_refresh_jwt');
    expect(persistedRaw).not.toContain('accessToken');
    expect(persistedRaw).not.toContain('refreshToken');
  });

  it('tracks sessionExpiresAt for plan users and keeps Admin sessions unlimited (null)', () => {
    const expiryIso = new Date(Date.now() + 7200 * 1000).toISOString();
    useAuthStore.getState().setAuth(mockUser, 'tok_u', 'ref_u', expiryIso);
    expect(useAuthStore.getState().sessionExpiresAt).toBe(expiryIso);

    const adminUser: User = {
      ...mockUser,
      id: 'adm_1',
      role: 'admin',
      plan: 'enterprise',
      session_unlimited: true,
    };
    useAuthStore.getState().setAuth(adminUser, 'tok_a', 'ref_a', expiryIso);
    // Admin always overrides sessionExpiresAt to null (never expires)
    expect(useAuthStore.getState().sessionExpiresAt).toBeNull();

    useAuthStore.getState().setAuth(mockUser, 'tok_u2', 'ref_u2', expiryIso);
    expect(useAuthStore.getState().sessionExpiresAt).toBe(expiryIso);
    useAuthStore.getState().logout();
    expect(useAuthStore.getState().sessionExpiresAt).toBeNull();
  });
});
