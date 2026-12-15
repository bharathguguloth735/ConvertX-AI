// ConvertXAI — Model Tier Context
// Determines AI model quality tier based on user role.
// Admins get 'advanced', regular users get 'standard'.

import { useAuthStore } from '@/store/authStore';

export type ModelTier = 'standard' | 'advanced';

export interface ModelTierConfig {
  tier: ModelTier;
  isAdmin: boolean;
  label: string;
  badge: string;
  description: string;
  /** Processing / Rendering dots-per-inch */
  renderDpi: 150 | 300 | 600;
  /** AI summarization depth */
  aiDepth: 'fast' | 'balanced' | 'deep';
  /** Image processing quality */
  imageQuality: 'normal' | 'high' | 'lossless';
  /** Maximum batch files */
  batchLimit: 10 | 25 | 50;
}

export const STANDARD_CONFIG: ModelTierConfig = {
  tier: 'standard',
  isAdmin: false,
  label: 'Smart Mode',
  badge: '🚀 Smart',
  description: 'Optimised for speed and quality — perfect for everyday tasks.',
  renderDpi: 150,
  aiDepth: 'balanced',
  imageQuality: 'high',
  batchLimit: 25,
};

export const ADVANCED_CONFIG: ModelTierConfig = {
  tier: 'advanced',
  isAdmin: true,
  label: 'Advanced Mode',
  badge: '⚡ Advanced',
  description: 'Full-power models with maximum accuracy and extended options.',
  renderDpi: 300,
  aiDepth: 'deep',
  imageQuality: 'lossless',
  batchLimit: 50,
};

/**
 * Returns tier configuration for a given role string.
 */
export function getModelTierForRole(role?: string | null): ModelTierConfig {
  if (role === 'admin') return ADVANCED_CONFIG;
  return STANDARD_CONFIG;
}

/**
 * Returns tier configuration for a given user object.
 */
export function getModelTier(user?: { role?: string } | null): ModelTierConfig {
  return getModelTierForRole(user?.role);
}

/**
 * `useModelTier` custom hook
 *
 * Evaluates and returns the active AI model tier configuration for the currently authenticated user
 * based on their account role (e.g., standard users receive standard token/context allotments,
 * while administrators and pro subscribers receive elevated quota allowances).
 *
 * @returns {ModelTierConfig} The computed model tier configuration object.
 *
 * @example
 * ```tsx
 * const ToolHeader: React.FC = () => {
 *   const { maxPages, tierName } = useModelTier();
 *   return <span>Current Tier: {tierName} (Max {maxPages} pages)</span>;
 * };
 * ```
 */
export function useModelTier(): ModelTierConfig {
  const user = useAuthStore((s) => s.user);
  return getModelTier(user);
}

/**
 * `useIsAdmin` custom hook
 *
 * Checks whether the currently authenticated user possesses administrative privileges.
 *
 * @returns {boolean} `true` if the current user has `role === 'admin'`, `false` otherwise.
 *
 * @example
 * ```tsx
 * const AdminMenu: React.FC = () => {
 *   const isAdmin = useIsAdmin();
 *   if (!isAdmin) return null;
 *   return <AdminNavLinks />;
 * };
 * ```
 */
export function useIsAdmin(): boolean {
  const user = useAuthStore((s) => s.user);
  return user?.role === 'admin';
}
