import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Info, X } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';

export interface GuestModeBannerProps {
  /** Optional callback invoked when the user dismisses the banner. */
  onDismiss?: () => void;
  /** Optional custom desktop description shown before the login/register CTA on sm+ screens. */
  description?: string;
  className?: string;
}

/**
 * Slim non-intrusive guest-mode banner for tool pages.
 * Automatically hides whenever the user is authenticated (all plans & admin),
 * and preserves the current tool route as `?redirect=` on login/register links.
 * Renders a compact 1-2 line prompt on mobile screens and expands to the full message on sm+.
 */
export const GuestModeBanner: React.FC<GuestModeBannerProps> = ({
  onDismiss,
  description,
  className = '',
}) => {
  const { t } = useTranslation();
  const location = useLocation();
  const authResult = useAuthStore((s) => Boolean(s?.isAuthenticated || s?.user));
  const isAuthenticated =
    typeof authResult === 'boolean'
      ? authResult
      : Boolean(
          (authResult as { isAuthenticated?: boolean; user?: unknown } | undefined)?.isAuthenticated ||
            (authResult as { user?: unknown } | undefined)?.user
        );

  const [dismissed, setDismissed] = useState(false);

  // Re-show the banner if an authenticated user logs back out into Guest Mode
  useEffect(() => {
    if (!isAuthenticated) {
      setDismissed(false);
    }
  }, [isAuthenticated]);

  if (isAuthenticated || dismissed) {
    return null;
  }

  const currentRoute = `${location.pathname}${location.search}`;
  const shouldAttachRedirect =
    Boolean(location.pathname) &&
    location.pathname !== '/' &&
    location.pathname !== '/login' &&
    location.pathname !== '/register';
  const redirectQuery = shouldAttachRedirect
    ? `?redirect=${encodeURIComponent(currentRoute)}`
    : '';

  const handleDismiss = () => {
    setDismissed(true);
    onDismiss?.();
  };

  return (
    <div
      data-testid="guest-mode-banner"
      className={`rounded-xl px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-gradient-to-r from-brand-50/55 via-white/95 to-white/95 dark:from-brand-950/45 dark:via-slate-900/85 dark:to-slate-900/90 border border-brand-200/65 dark:border-brand-800/70 flex items-center justify-between gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-slate-700 dark:text-slate-300 shadow-2xs ${className}`}
    >
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
        <Info className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-600 dark:text-brand-400 shrink-0" />
        <p className="leading-snug min-w-0 lg:whitespace-nowrap">
          <span className="font-semibold text-slate-900 dark:text-white">
            {t('common.guestMode', 'Guest Mode:')}
          </span>{' '}
          <span className="hidden sm:inline">
            {description ?? t('common.guestModeDesc', 'Files are processed privately.')}{' '}
          </span>
          <Link
            to={`/login${redirectQuery}`}
            className="font-bold text-brand-600 dark:text-brand-400 hover:underline"
          >
            {t('common.login', 'Login')}
          </Link>{' '}
          {t('common.or', 'or')}{' '}
          <Link
            to={`/register${redirectQuery}`}
            className="font-bold text-brand-600 dark:text-brand-400 hover:underline whitespace-nowrap"
          >
            <span className="sm:hidden">{t('common.registerShort', 'Sign Up')}</span>
            <span className="hidden sm:inline">{t('common.register', 'Create Account')}</span>
          </Link>{' '}
          <span className="sm:hidden whitespace-nowrap">{t('common.toSaveHistoryShort', 'to save history.')}</span>
          <span className="hidden sm:inline">
            {t('common.toSaveHistory', 'to save to dashboard history.')}
          </span>
        </p>
      </div>
      <div
        data-testid="guest-mode-pc-info"
        className="hidden lg:flex items-center gap-1.5 ml-auto shrink-0"
      >
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50/90 dark:bg-amber-950/45 border border-amber-200/80 dark:border-amber-800/60 text-[11px] font-medium text-amber-800 dark:text-amber-300 whitespace-nowrap">
          <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
          {t('common.autoDeletes', 'Auto-deletes in 2 hours')}
        </span>
        <span className="hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-50/90 dark:bg-brand-950/50 border border-brand-200/80 dark:border-brand-800/70 text-[11px] font-medium text-brand-700 dark:text-brand-300 whitespace-nowrap">
          <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0" />
          {t('common.guestPcPerks', 'No Watermarks · 20 Free AI Credits')}
        </span>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        className="p-1 sm:p-1.5 rounded-lg text-slate-500 dark:text-slate-400 bg-white/85 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 shadow-xs transition-all duration-200 cursor-pointer shrink-0 group hover:scale-105"
        title="Dismiss banner"
        aria-label="Dismiss guest banner"
      >
        <X className="w-3 h-3 sm:w-3.5 sm:h-3.5 transition-transform duration-200 group-hover:scale-110" />
      </button>
    </div>
  );
};
