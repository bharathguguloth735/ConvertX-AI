import { describe, it, expect } from 'vitest';
import {
  getModelTier,
  getModelTierForRole,
  STANDARD_CONFIG,
  ADVANCED_CONFIG,
} from '../modelTier';

describe('modelTier utility', () => {
  it('returns standard tier for guest / logged-out user', () => {
    const tier = getModelTier(null);
    expect(tier.tier).toBe('standard');
    expect(tier.isAdmin).toBe(false);
    expect(tier.batchLimit).toBe(25);
    expect(tier.renderDpi).toBe(150);
  });

  it('returns standard tier for normal user role', () => {
    const user = {
      id: 'u-1',
      email: 'user@example.com',
      username: 'regular_user',
      role: 'user',
    };

    const tier = getModelTier(user);
    expect(tier.tier).toBe('standard');
    expect(tier.isAdmin).toBe(false);
    expect(tier.badge).toContain('Smart');
    expect(tier.aiDepth).toBe('balanced');
  });

  it('returns advanced tier for admin role', () => {
    const user = {
      id: 'admin-1',
      email: 'admin@convertxai.com',
      username: 'superadmin',
      role: 'admin',
    };

    const tier = getModelTier(user);
    expect(tier.tier).toBe('advanced');
    expect(tier.isAdmin).toBe(true);
    expect(tier.batchLimit).toBe(50);
    expect(tier.renderDpi).toBe(300);
    expect(tier.aiDepth).toBe('deep');
    expect(tier.imageQuality).toBe('lossless');
  });

  it('correctly maps arbitrary role strings via getModelTierForRole', () => {
    expect(getModelTierForRole('admin')).toEqual(ADVANCED_CONFIG);
    expect(getModelTierForRole('user')).toEqual(STANDARD_CONFIG);
    expect(getModelTierForRole('guest')).toEqual(STANDARD_CONFIG);
    expect(getModelTierForRole(undefined)).toEqual(STANDARD_CONFIG);
  });
});
