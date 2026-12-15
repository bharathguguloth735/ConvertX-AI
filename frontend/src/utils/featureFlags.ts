/**
 * ConvertXAI — Feature Flagging & A/B Testing Framework
 * Lightweight, production-grade client-side feature flag and rollout evaluator.
 * Supports boolean toggles, percentage-based gradual rollouts, A/B variants, and developer overrides.
 */

export interface FeatureFlagDefinition {
  name: string;
  enabled: boolean;
  rolloutPercentage?: number; // 0 - 100
  variants?: string[]; // e.g. ['control', 'variant_a', 'variant_b']
  description?: string;
}

export const DEFAULT_FEATURE_FLAGS: Record<string, FeatureFlagDefinition> = {
  enable_websocket_progress: {
    name: 'enable_websocket_progress',
    enabled: true,
    rolloutPercentage: 100,
    description: 'Real-time WebSocket task progress updates before falling back to SSE',
  },
  enable_multidoc_rag: {
    name: 'enable_multidoc_rag',
    enabled: true,
    rolloutPercentage: 100,
    description: 'Cross-modal multi-document indexing and Q&A workspace',
  },
  enable_pwa_offline_caching: {
    name: 'enable_pwa_offline_caching',
    enabled: true,
    rolloutPercentage: 100,
    description: 'Service worker precaching and offline fallback view',
  },
  enable_ai_smart_crop: {
    name: 'enable_ai_smart_crop',
    enabled: true,
    rolloutPercentage: 50,
    variants: ['control', 'smart_crop_v2'],
    description: 'AI-assisted automatic margin and subject bounding box detection',
  },
  enable_high_bitrate_audio: {
    name: 'enable_high_bitrate_audio',
    enabled: true,
    rolloutPercentage: 100,
    description: '320kbps audio encoding for Pro and Enterprise subscribers',
  },
};

/**
 * Deterministic hash function for consistent percentage rollout bucketing.
 */
export function hashStringToPercentage(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0; // Convert to 32bit integer
  }
  return Math.abs(hash) % 100;
}

/**
 * Evaluates whether a given feature flag is active for a specific user.
 */
export function isFeatureEnabled(flagName: string, userId: string = 'guest'): boolean {
  if (typeof window !== 'undefined') {
    // Check developer local storage override
    const override = localStorage.getItem(`convertx_flag_${flagName}`);
    if (override === 'true') return true;
    if (override === 'false') return false;
  }

  const def = DEFAULT_FEATURE_FLAGS[flagName];
  if (!def || !def.enabled) return false;

  const pct = def.rolloutPercentage ?? 100;
  if (pct >= 100) return true;
  if (pct <= 0) return false;

  const userBucket = hashStringToPercentage(`${flagName}:${userId}`);
  return userBucket < pct;
}

/**
 * Returns the assigned A/B testing variant for a user.
 */
export function getFeatureVariant(
  flagName: string,
  userId: string = 'guest'
): string {
  const def = DEFAULT_FEATURE_FLAGS[flagName];
  if (!def || !def.variants || def.variants.length === 0) {
    return 'control';
  }

  if (typeof window !== 'undefined') {
    const override = localStorage.getItem(`convertx_variant_${flagName}`);
    if (override && def.variants.includes(override)) {
      return override;
    }
  }

  const hash = hashStringToPercentage(`${flagName}:variant:${userId}`);
  const index = hash % def.variants.length;
  return def.variants[index];
}

