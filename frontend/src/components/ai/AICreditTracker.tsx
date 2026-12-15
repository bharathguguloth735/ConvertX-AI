import React from 'react';
import { Link } from 'react-router-dom';
import { Coins, Ticket, Crown, LogIn, ArrowUpRight, Lock } from 'lucide-react';
import type { GuestTrialInfo } from '@/store/aiCreditStore';

interface AICreditHeaderBadgeProps {
  isGuest: boolean;
  isUnlimited: boolean;
  creditsUsed: number;
  creditsLimit: number;
  creditsRemaining: number;
  processCost: number;
  guestTrial: GuestTrialInfo;
  onClickOpenGate?: () => void;
}

export const AICreditHeaderBadge: React.FC<AICreditHeaderBadgeProps> = ({
  isGuest,
  isUnlimited,
  creditsRemaining,
  processCost,
  guestTrial,
  onClickOpenGate,
}) => {
  if (isGuest) {
    const label = guestTrial.exhausted
      ? 'Guest Trial Used (0/1 Left)'
      : guestTrial.can_ask_trial_question
        ? 'Guest: 1 Q&A Left'
        : '1 Free Guest Trial';
    return (
      <button
        type="button"
        onClick={onClickOpenGate}
        data-testid="ai-credit-header-badge"
        className={`flex items-center gap-1.5 text-[11px] sm:text-xs font-bold px-2.5 sm:px-3 py-1 rounded-full border shadow-2xs whitespace-nowrap transition-all ${
          guestTrial.exhausted
            ? 'bg-amber-50 text-amber-800 border-amber-300 cursor-pointer hover:bg-amber-100'
            : 'bg-indigo-50 text-indigo-700 border-indigo-200'
        }`}
      >
        <Ticket className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <Link
      to="/dashboard/usage"
      data-testid="ai-credit-header-badge"
      className={`flex items-center gap-1.5 text-[11px] sm:text-xs font-bold px-2.5 sm:px-3 py-1 rounded-full border shadow-2xs whitespace-nowrap transition-all ${
        isUnlimited
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
          : creditsRemaining < processCost
            ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
            : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
      }`}
      title="View AI credit ledger and remaining balance"
    >
      <Coins className="w-3.5 h-3.5 shrink-0" />
      <span>
        {isUnlimited
          ? 'Unlimited AI Credits'
          : `${creditsRemaining} Credit${creditsRemaining === 1 ? '' : 's'} Left`}
      </span>
    </Link>
  );
};

export interface AICreditTrackerBannerProps {
  isGuest: boolean;
  planName: string;
  isUnlimited: boolean;
  creditsUsed: number;
  creditsLimit: number;
  creditsRemaining: number;
  primaryCost: number;
  secondaryCost?: number;
  processLabel?: string;
  secondaryLabel?: string;
  freeCreditsOnSignup?: number;
  guestTrial: GuestTrialInfo;
  supportsUploadAndQa?: boolean;
  onTriggerLoginGate?: () => void;
  compact?: boolean;
}

export const AICreditTrackerBanner: React.FC<AICreditTrackerBannerProps> = ({
  isGuest,
  planName,
  isUnlimited,
  creditsUsed,
  creditsLimit,
  creditsRemaining,
  primaryCost,
  freeCreditsOnSignup = 20,
  guestTrial,
  supportsUploadAndQa = false,
  onTriggerLoginGate,
  compact = false,
}) => {
  if (isGuest) {
    const usedCount = guestTrial.exhausted ? 1 : 0;
    const remCount = guestTrial.exhausted ? 0 : 1;
    const statusText = guestTrial.exhausted
      ? 'Your 1-time guest AI trial is finished. Log in to unlock free starter AI credits.'
      : guestTrial.can_ask_trial_question
        ? 'Document uploaded! Ask 1 free follow-up question now — login required afterward.'
        : supportsUploadAndQa
          ? `Guest Mode allows 1 free upload + 1 Q&A answer. Sign in for ${freeCreditsOnSignup} free AI credits.`
          : `Guest Mode includes 1 free AI trial run. Create a free account for ${freeCreditsOnSignup} free AI credits.`;

    return (
      <div
        data-testid="ai-credit-ticket"
        className={`w-full rounded-2xl border px-3 sm:px-4 ${compact ? 'py-2.5' : 'py-2.5 sm:py-3'} flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3 shadow-2xs ${
          guestTrial.exhausted
            ? 'bg-gradient-to-r from-amber-50 via-orange-50/70 to-white border-amber-300/90 text-amber-950'
            : 'bg-gradient-to-r from-indigo-50/90 via-blue-50/70 to-white border-indigo-200/80 text-slate-800'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-black uppercase tracking-wider border whitespace-nowrap ${
              guestTrial.exhausted
                ? 'bg-amber-100 text-amber-800 border-amber-300'
                : 'bg-indigo-100 text-indigo-800 border-indigo-200'
            }`}
          >
            {guestTrial.exhausted ? <Lock className="w-3 h-3 shrink-0" /> : <Ticket className="w-3 h-3 shrink-0" />}
            <span>Guest Trial Ticket</span>
          </span>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto text-xs font-bold">
            <span className="inline-flex items-center justify-center sm:justify-start px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-slate-700 whitespace-nowrap">
              Used: {usedCount}/1
            </span>
            <span
              className={`inline-flex items-center justify-center sm:justify-start px-2.5 py-1 rounded-xl border whitespace-nowrap ${
                remCount > 0
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              Remaining: {remCount} Available
            </span>
          </div>

          <p className="text-xs text-slate-600 leading-snug w-full xl:w-auto">{statusText}</p>
        </div>

        <div
          className={`w-full lg:w-auto shrink-0 ${
            guestTrial.exhausted && onTriggerLoginGate
              ? 'flex'
              : 'grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center'
          } gap-2`}
        >
          {guestTrial.exhausted && onTriggerLoginGate ? (
            <button
              type="button"
              onClick={onTriggerLoginGate}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>Login ({freeCreditsOnSignup} Free Credits)</span>
            </button>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold transition-colors whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                <span>Login</span>
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap"
              >
                <span>Claim {freeCreditsOnSignup} Free Credits</span>
              </Link>
            </>
          )}
        </div>
      </div>
    );
  }

  const pct = isUnlimited || creditsLimit <= 0 ? 12 : Math.min(100, Math.round((creditsUsed / creditsLimit) * 100));
  const lowCredits = !isUnlimited && creditsRemaining < primaryCost;

  return (
    <div
      data-testid="ai-credit-ticket"
      className={`w-full rounded-2xl border px-3 sm:px-4 ${compact ? 'py-2.5' : 'py-2.5 sm:py-3'} grid grid-cols-[minmax(0,1fr)_auto] lg:flex lg:flex-row lg:items-center lg:justify-between gap-x-2 gap-y-2.5 sm:gap-3 shadow-2xs ${
        lowCredits
          ? 'bg-gradient-to-r from-rose-50 via-amber-50/60 to-white dark:from-rose-950/40 dark:via-slate-900 dark:to-slate-900 border-rose-200 dark:border-rose-800/70'
          : 'bg-gradient-to-r from-slate-50 via-indigo-50/40 to-white dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 border-slate-200/90 dark:border-slate-800'
      }`}
    >
      <span className="col-start-1 row-start-1 justify-self-start self-center lg:order-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-black uppercase tracking-wider bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/70 max-w-full whitespace-nowrap shrink-0">
        <Ticket className="w-3 h-3 shrink-0" />
        <span className="truncate">{planName} AI Credit Ticket</span>
      </span>

      <div className="col-span-full row-start-2 lg:order-2 lg:flex-1 grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 text-xs font-bold min-w-0">
        <span
          className="inline-flex items-center justify-center sm:justify-start px-2.5 py-1.5 sm:py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap"
          data-testid="ai-credits-used"
        >
          Used: {creditsUsed}
        </span>
        <span
          data-testid="ai-credits-remaining"
          className={`inline-flex items-center justify-center sm:justify-start px-2.5 py-1.5 sm:py-1 rounded-xl border whitespace-nowrap ${
            isUnlimited || creditsRemaining >= primaryCost
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300'
          }`}
        >
          Remaining: {isUnlimited ? 'Unlimited' : `${creditsRemaining} / ${creditsLimit}`}
        </span>

        {!isUnlimited && creditsLimit > 0 && (
          <div className="hidden xl:flex items-center gap-2 w-28">
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  lowCredits ? 'bg-rose-500' : 'bg-indigo-600'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="col-start-2 row-start-1 justify-self-end self-center lg:order-3 flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 shrink-0">
        <Link
          to="/dashboard/usage"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap"
        >
          <span>Credit History</span>
          <ArrowUpRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
        </Link>
        {!isUnlimited && (
          <Link
            to="/pricing"
            className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1 rounded-xl text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap ${
              lowCredits
                ? 'bg-brand-600 hover:bg-brand-700 text-white shadow-xs'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs'
            }`}
          >
            <Crown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-300 shrink-0" />
            <span>{lowCredits ? 'Upgrade AI Credits' : 'Boost Credits'}</span>
          </Link>
        )}
      </div>
    </div>
  );
};
