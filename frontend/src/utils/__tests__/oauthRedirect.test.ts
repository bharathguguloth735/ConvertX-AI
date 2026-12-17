import { describe, it, expect, beforeEach } from 'vitest';
import {
  isSafeRelativeRedirect,
  setPostAuthRedirect,
  consumePostAuthRedirect,
} from '../oauth';

describe('OAuth post-auth checkout redirect persistence', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('validates safe relative paths and rejects protocol-relative or external URLs', () => {
    expect(isSafeRelativeRedirect('/subscription?tier=pro&checkout=true')).toBe(true);
    expect(isSafeRelativeRedirect('/pricing?openStudent=true')).toBe(true);
    expect(isSafeRelativeRedirect('//evil.com')).toBe(false);
    expect(isSafeRelativeRedirect('https://evil.com/phish')).toBe(false);
    expect(isSafeRelativeRedirect('pricing?tier=pro')).toBe(false);
    expect(isSafeRelativeRedirect('')).toBe(false);
    expect(isSafeRelativeRedirect(null)).toBe(false);
  });

  it('persists and consumes a safe checkout redirect once', () => {
    setPostAuthRedirect('/subscription?tier=pro&checkout=true');

    expect(consumePostAuthRedirect()).toBe('/subscription?tier=pro&checkout=true');
    expect(consumePostAuthRedirect()).toBeNull();
  });

  it('ignores unsafe redirect targets and clears previous stored redirect', () => {
    setPostAuthRedirect('/pricing');
    setPostAuthRedirect('//evil.com');
    expect(consumePostAuthRedirect()).toBeNull();
  });
});
