import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useAuthStore } from '@/store/authStore';

describe('useAuthStore (Authentication State & Actions)', () => {
  beforeEach(() => {
    useAuthStore.getState().logout();
    vi.clearAllMocks();
  });

  it('should start with unauthenticated state after logout', () => {
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.accessToken).toBeNull();
  });

  it('setTokens() should store accessToken and refreshToken', () => {
    useAuthStore.getState().setTokens('access-token-123', 'refresh-token-456');
    const state = useAuthStore.getState();
    expect(state.accessToken).toBe('access-token-123');
    expect(state.refreshToken).toBe('refresh-token-456');
  });

  it('logout() should reset state cleanly', () => {
    useAuthStore.getState().setTokens('access-token-123', 'refresh-token-456');
    useAuthStore.getState().logout();
    const state = useAuthStore.getState();
    expect(state.accessToken).toBeNull();
    expect(state.refreshToken).toBeNull();
    expect(state.user).toBeNull();
  });

  it('setUser() updates current user object', () => {
    const mockUser = {
      id: 'u1',
      email: 'test@example.com',
      username: 'testuser',
      full_name: 'Test User',
      role: 'user' as const,
      plan: 'free' as const,
      is_active: true,
      is_email_verified: true,
      created_at: new Date().toISOString(),
      storage_used_bytes: 0,
      ai_requests_used: 0,
      conversions_used: 0,
    };
    useAuthStore.getState().setUser(mockUser);
    expect(useAuthStore.getState().user?.email).toBe('test@example.com');
  });
});
