import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useModelTier, useIsAdmin } from '../modelTier';
import { useAuthStore } from '@/store/authStore';
import { User } from '@/types';

const baseUser: User = {
  id: 'usr_normal',
  email: 'member@convertxai.com',
  username: 'member1',
  full_name: 'Member User',
  role: 'user',
  plan: 'free',
  is_active: true,
  is_email_verified: true,
  storage_used_bytes: 0,
  ai_requests_used: 0,
  conversions_used: 0,
};

describe('useModelTier and useIsAdmin hooks', () => {
  beforeEach(() => {
    act(() => {
      useAuthStore.getState().logout();
    });
  });

  it('useModelTier returns STANDARD configuration for logged-out guest', () => {
    const { result } = renderHook(() => useModelTier());
    expect(result.current.tier).toBe('standard');
    expect(result.current.isAdmin).toBe(false);
    expect(result.current.batchLimit).toBe(25);
    expect(result.current.renderDpi).toBe(150);
  });

  it('useIsAdmin returns false for logged-out guest', () => {
    const { result } = renderHook(() => useIsAdmin());
    expect(result.current).toBe(false);
  });

  it('useModelTier returns STANDARD configuration for a regular user', () => {
    act(() => {
      useAuthStore.getState().setAuth(baseUser, 'access_token', 'refresh_token');
    });

    const { result } = renderHook(() => useModelTier());
    expect(result.current.tier).toBe('standard');
    expect(result.current.isAdmin).toBe(false);
    expect(result.current.aiDepth).toBe('balanced');
  });

  it('useModelTier returns ADVANCED configuration for an admin user', () => {
    const adminUser: User = {
      ...baseUser,
      id: 'admin_123',
      role: 'admin',
    };

    act(() => {
      useAuthStore.getState().setAuth(adminUser, 'admin_token', 'admin_refresh');
    });

    const { result } = renderHook(() => useModelTier());
    expect(result.current.tier).toBe('advanced');
    expect(result.current.isAdmin).toBe(true);
    expect(result.current.batchLimit).toBe(50);
    expect(result.current.renderDpi).toBe(300);
    expect(result.current.imageQuality).toBe('lossless');
  });

  it('useIsAdmin returns true when user has admin role and false when regular', () => {
    act(() => {
      useAuthStore.getState().setAuth({ ...baseUser, role: 'admin' }, 'tok', 'ref');
    });

    const { result, rerender } = renderHook(() => useIsAdmin());
    expect(result.current).toBe(true);

    act(() => {
      useAuthStore.getState().setUser({ ...baseUser, role: 'user' });
    });
    rerender();
    expect(result.current).toBe(false);
  });
});
