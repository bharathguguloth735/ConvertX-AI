/**
 * @fileoverview Accessible Loading State Components.
 * Provides micro-spinners for buttons, cards, and asynchronous actions,
 * as well as branded full-page loading indicators with pulsing animations.
 */
import React from 'react';

/**
 * Props for configuring the inline `Spinner` indicator component.
 */
export interface SpinnerProps {
  /**
   * Visual dimension of the spinner: 'xs' (12px), 'sm' (16px), 'md' (24px), 'lg' (32px), 'xl' (48px).
   * @default 'md'
   */
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';

  /**
   * Tailwind CSS border color class defining the primary spinner arc.
   * @default 'border-indigo-600'
   */
  color?: string;

  /**
   * Optional custom CSS class name to append to the spinner element.
   */
  className?: string;
}

const sizeMap = {
  xs: 'w-3 h-3 border-[2px]',
  sm: 'w-4 h-4 border-2',
  md: 'w-6 h-6 border-2',
  lg: 'w-8 h-8 border-[3px]',
  xl: 'w-12 h-12 border-4',
};

/**
 * `Spinner` Component
 *
 * Renders an accessible inline loading indicator. Suitable for insertion inside
 * buttons during form submission or next to asynchronous action labels.
 *
 * @param {SpinnerProps} props - Spinner configuration properties.
 * @returns {React.ReactElement} The animated SVG/CSS spinner element.
 *
 * @example
 * ```tsx
 * <button disabled={isSubmitting}>
 *   {isSubmitting && <Spinner size="sm" className="mr-2" />}
 *   Convert Document
 * </button>
 * ```
 */
export const Spinner: React.FC<SpinnerProps> = ({
  size = 'md',
  color = 'border-indigo-600',
  className = '',
}) => (
  <span
    role="status"
    aria-label="Loading…"
    className={`inline-block rounded-full border-slate-200 border-t-transparent animate-spin ${sizeMap[size]} border-t-${color.replace('border-', '')} ${color} ${className}`}
  />
);

/**
 * Props for the branded `PageLoading` view component.
 */
export interface PageLoadingProps {
  /**
   * Accessible text message displayed underneath the animated brand icon.
   * @default 'Loading…'
   */
  message?: string;
}

/**
 * `PageLoading` Component
 *
 * Renders an accessible, centered full-page loading state featuring the ConvertXAI
 * brand badge and animated spinner during route transitions or heavy workspace initialization.
 *
 * @param {PageLoadingProps} props - Configuration properties.
 * @returns {React.ReactElement} Centered page loading viewport.
 */
export const PageLoading: React.FC<PageLoadingProps> = ({
  message = 'Loading…',
}) => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 animate-fade-in">
    <div className="relative">
      <img
        src="/logo.png"
        alt="ConvertXAI Logo"
        className="w-16 h-16 object-contain animate-pulse drop-shadow-md"
      />
      <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-white bg-brand-600 flex items-center justify-center">
        <Spinner size="xs" color="border-white" />
      </div>
    </div>
    <p className="text-sm font-semibold text-slate-500 tracking-wide animate-pulse">{message}</p>
  </div>
);

// ─── Skeleton shimmer for content placeholders ────────────────────────────────
export const SkeletonLine: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 bg-[length:200%_100%] animate-shimmer rounded-lg ${className}`} />
);

export const SkeletonCard: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-sm ${className}`}>
    <SkeletonLine className="h-4 w-3/4" />
    <SkeletonLine className="h-3 w-full" />
    <SkeletonLine className="h-3 w-5/6" />
    <div className="flex gap-2 pt-1">
      <SkeletonLine className="h-7 w-20 rounded-lg" />
      <SkeletonLine className="h-7 w-16 rounded-lg" />
    </div>
  </div>
);

export const SkeletonList: React.FC<{ rows?: number; className?: string }> = ({
  rows = 4,
  className = '',
}) => (
  <div className={`space-y-3 ${className}`}>
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex items-center gap-3 p-3 rounded-xl border border-slate-100 bg-white">
        <SkeletonLine className="h-10 w-10 rounded-xl shrink-0" />
        <div className="flex-1 space-y-2">
          <SkeletonLine className="h-3.5 w-2/3" />
          <SkeletonLine className="h-2.5 w-1/2" />
        </div>
        <SkeletonLine className="h-7 w-14 rounded-lg shrink-0" />
      </div>
    ))}
  </div>
);

// ─── Button Loading State ─────────────────────────────────────────────────────
interface LoadingButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingText?: string;
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'danger';
}

const variantClasses = {
  primary:
    'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white shadow-md shadow-indigo-500/20 disabled:opacity-60',
  secondary:
    'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 disabled:opacity-50',
  danger:
    'bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-600 hover:to-rose-700 text-white shadow-md shadow-red-500/20 disabled:opacity-60',
};

export const LoadingButton: React.FC<LoadingButtonProps> = ({
  loading = false,
  loadingText = 'Loading…',
  children,
  variant = 'primary',
  className = '',
  disabled,
  ...rest
}) => (
  <button
    disabled={loading || disabled}
    className={`relative inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 cursor-pointer disabled:cursor-not-allowed ${variantClasses[variant]} ${className}`}
    {...rest}
  >
    {loading && <Spinner size="sm" color={variant === 'secondary' ? 'border-slate-500' : 'border-white'} />}
    <span className={loading ? 'opacity-80' : ''}>{loading ? loadingText : children}</span>
  </button>
);

export default Spinner;
