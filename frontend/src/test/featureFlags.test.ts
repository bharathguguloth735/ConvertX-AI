import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  isFeatureEnabled,
  getFeatureVariant,
  hashStringToPercentage,
} from '../utils/featureFlags';

describe('Feature Flags & A/B Testing Framework', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('evaluates 100% rollout flags as true for any user', () => {
    expect(isFeatureEnabled('enable_websocket_progress', 'user_123')).toBe(true);
    expect(isFeatureEnabled('enable_multidoc_rag', 'user_456')).toBe(true);
  });

  it('returns false for undefined or disabled flags', () => {
    expect(isFeatureEnabled('non_existent_flag', 'user_123')).toBe(false);
  });

  it('respects developer localStorage overrides', () => {
    localStorage.setItem('convertx_flag_enable_websocket_progress', 'false');
    expect(isFeatureEnabled('enable_websocket_progress', 'user_123')).toBe(false);

    localStorage.setItem('convertx_flag_non_existent_flag', 'true');
    expect(isFeatureEnabled('non_existent_flag', 'user_123')).toBe(true);
  });

  it('deterministically hashes users into 0-99 percentage buckets', () => {
    const bucket1 = hashStringToPercentage('test_seed:user_1');
    const bucket2 = hashStringToPercentage('test_seed:user_1');
    expect(bucket1).toBe(bucket2);
    expect(bucket1).toBeGreaterThanOrEqual(0);
    expect(bucket1).toBeLessThan(100);
  });

  it('assigns A/B testing variants deterministically', () => {
    const variant1 = getFeatureVariant('enable_ai_smart_crop', 'user_alpha');
    const variant2 = getFeatureVariant('enable_ai_smart_crop', 'user_alpha');
    expect(variant1).toBe(variant2);
    expect(['control', 'smart_crop_v2']).toContain(variant1);
  });

  it('respects developer variant overrides in localStorage', () => {
    localStorage.setItem('convertx_variant_enable_ai_smart_crop', 'smart_crop_v2');
    expect(getFeatureVariant('enable_ai_smart_crop', 'user_alpha')).toBe('smart_crop_v2');
  });
});

