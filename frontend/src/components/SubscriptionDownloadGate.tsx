import React, { useContext } from 'react';
import { createPortal } from 'react-dom';
import { Link, UNSAFE_NavigationContext } from 'react-router-dom';
import { Crown, Building2, Lock, ArrowRight, LogIn, X, CheckCircle2 } from 'lucide-react';
import type { ToolSubscriptionGateState } from '@/hooks/useToolSubscriptionGate';

interface SubscriptionDownloadGateProps {
  gate: ToolSubscriptionGateState;
  children: React.ReactNode;
  actionLabel?: string;
}

const RouterAwareLink: React.FC<{
  to: string;
  className: string;
  onClick?: () => void;
  children: React.ReactNode;
}> = ({ to, className, onClick, children }) => {
  const navCtx = useContext(UNSAFE_NavigationContext) as { navigator?: unknown } | null;
  if (navCtx?.navigator) {
    return (
      <Link to={to} className={className} onClick={onClick}>
        {children}
      </Link>
    );
  }
  return (
    <a href={to} className={className} onClick={onClick}>
      {children}
    </a>
  );
};

function getTierStyles(tier: ToolSubscriptionGateState['normalizedRequiredPlan']) {
  switch (tier) {
    case 'student':
      return {
        icon: <Crown className="w-5 h-5 text-purple-600 dark:text-purple-400" />,
        container: 'border-purple-200 dark:border-purple-800/80 bg-gradient-to-br from-purple-50 via-white to-indigo-50/70 dark:from-purple-950/50 dark:via-slate-900 dark:to-indigo-950/30',
        badge: 'bg-purple-100 dark:bg-purple-900/70 text-purple-800 dark:text-purple-200 border-purple-200 dark:border-purple-700',
        cta: 'bg-purple-600 hover:bg-purple-700 text-white shadow-purple-500/20',
      };
    case 'enterprise':
      return {
        icon: <Building2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />,
        container: 'border-indigo-200 dark:border-indigo-800/80 bg-gradient-to-br from-indigo-50 via-white to-slate-50 dark:from-indigo-950/50 dark:via-slate-900 dark:to-slate-900',
        badge: 'bg-indigo-100 dark:bg-indigo-900/70 text-indigo-800 dark:text-indigo-200 border-indigo-200 dark:border-indigo-700',
        cta: 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-500/20',
      };
    default:
      return {
        icon: <Crown className="w-5 h-5 text-amber-600 dark:text-amber-400" />,
        container: 'border-amber-200 dark:border-amber-800/80 bg-gradient-to-br from-amber-50 via-white to-orange-50/60 dark:from-amber-950/40 dark:via-slate-900 dark:to-slate-900',
        badge: 'bg-amber-100 dark:bg-amber-900/70 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-700',
        cta: 'bg-brand-600 hover:bg-brand-700 text-white shadow-brand-500/25',
      };
  }
}

/**
 * Replaces the download control when a tool requires an active subscription tier
 * higher than the current user's plan, allowing users to upload & process freely
 * first and presenting the upgrade prompt right at download/export time.
 */
export const SubscriptionDownloadGate: React.FC<SubscriptionDownloadGateProps> = ({
  gate,
  children,
  actionLabel = 'downloading this result',
}) => {
  if (!gate.isSubscriptionLocked) {
    return <>{children}</>;
  }

  const styles = getTierStyles(gate.normalizedRequiredPlan);

  return (
    <div
      data-testid="subscription-download-gate"
      className={`rounded-2xl border p-3.5 sm:p-5 text-left space-y-3 shadow-sm overflow-hidden ${styles.container}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-2 min-w-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0 shadow-2xs">
            {styles.icon}
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide border whitespace-nowrap ${styles.badge}`}
          >
            <Lock className="w-3 h-3 shrink-0" />
            <span>Upgrade Required</span>
          </span>
        </div>
        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Processed &amp; Ready</span>
        </span>
      </div>

      <div className="space-y-1">
        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
          Upgrade to Download Your Files
        </h4>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Your file in <strong className="text-slate-900 dark:text-white">{gate.toolName}</strong> is processed and ready. You need to upgrade to proceed with {actionLabel}.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
        <RouterAwareLink
          to={gate.pricingUrl}
          className={`flex-1 py-3 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition-all text-center whitespace-nowrap ${styles.cta}`}
        >
          <span>Upgrade to Download</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </RouterAwareLink>

        {!gate.isAuthenticated && (
          <RouterAwareLink
            to="/login"
            className="py-3 px-4 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs whitespace-nowrap shrink-0"
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" />
            <span>Sign In</span>
          </RouterAwareLink>
        )}
      </div>
    </div>
  );
};

interface SubscriptionRequiredModalProps {
  isOpen: boolean;
  onClose: () => void;
  gate: ToolSubscriptionGateState;
  actionLabel?: string;
}

export const SubscriptionRequiredModal: React.FC<SubscriptionRequiredModalProps> = ({
  isOpen,
  onClose,
  gate,
  actionLabel = 'downloading or exporting this result',
}) => {
  if (!isOpen) return null;

  const styles = getTierStyles(gate.normalizedRequiredPlan);

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Upgrade Required to Download"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
    >
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-md w-full p-4 sm:p-6 space-y-4 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close upgrade prompt"
          className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 pr-7">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
            {styles.icon}
          </div>
          <div className="min-w-0 flex-1">
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide border whitespace-nowrap ${styles.badge}`}>
              <Lock className="w-3 h-3 shrink-0" />
              <span>Upgrade Required</span>
            </span>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white mt-1 leading-snug">
              Upgrade to Download Your Files
            </h3>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Your work in <strong className="text-slate-900 dark:text-white">{gate.toolName}</strong> is ready. You need to upgrade to proceed with {actionLabel}.
        </p>

        <div className="flex flex-col sm:flex-row gap-2 pt-2">
          <RouterAwareLink
            to={gate.pricingUrl}
            onClick={onClose}
            className={`flex-1 py-3 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-all whitespace-nowrap ${styles.cta}`}
          >
            <span>Upgrade to Download</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </RouterAwareLink>

          {!gate.isAuthenticated && (
            <RouterAwareLink
              to="/login"
              onClick={onClose}
              className="py-3 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>Sign In</span>
            </RouterAwareLink>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};
