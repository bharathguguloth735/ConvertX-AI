import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useCookieConsent } from '@/components/CookieConsentBanner';

describe('useCookieConsent hook', () => {
  const STORAGE_KEY = 'convertxai_cookie_consent';

  beforeEach(() => {
    localStorage.clear();
  });

  it('returns null when user has not made a cookie consent selection', () => {
    const { result } = renderHook(() => useCookieConsent());
    expect(result.current).toBeNull();
  });

  it('returns "all" when full consent is granted', () => {
    localStorage.setItem(STORAGE_KEY, 'all');
    const { result } = renderHook(() => useCookieConsent());
    expect(result.current).toBe('all');
  });

  it('returns "essential" when non-essential cookies are rejected', () => {
    localStorage.setItem(STORAGE_KEY, 'essential');
    const { result } = renderHook(() => useCookieConsent());
    expect(result.current).toBe('essential');
  });

  it('returns "custom" when user customized their cookie preferences', () => {
    localStorage.setItem(STORAGE_KEY, 'custom');
    const { result } = renderHook(() => useCookieConsent());
    expect(result.current).toBe('custom');
  });
});
