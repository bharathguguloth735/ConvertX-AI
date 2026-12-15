import React from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Coins, Crown, LogIn, Ticket, UserPlus, X } from 'lucide-react';
import type { AICreditGateReason } from '@/store/aiCreditStore';

interface AICreditGateModalProps {
  reason: AICreditGateReason | null;
  onClose: () => void;
}

export const AICreditGateModal: React.FC<AICreditGateModalProps> = ({ reason, onClose }) => {
  if (!reason || typeof document === 'undefined') return null;

  const isGuestGate = reason.kind === 'guest_login_required';
  const signupCredits = reason.freeCreditsOnSignup ?? 20;
  const recommendedPlan = (reason.recommendedPlan || 'pro').toLowerCase();

  return createPortal(
    <div
      className="fixed inset-0 z-[100001] overflow-y-auto bg-slate-950/65 backdrop-blur-xs p-3 sm:p-4 flex items-start sm:items-center justify-center"
      data-testid="ai-credit-gate-modal"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative my-auto w-full max-w-[480px] rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden animate-scale-in">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI credit modal"
          className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10 p-1.5 sm:p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          <div className="flex items-start gap-3 pr-8 sm:pr-9">
            <div
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 border ${
                isGuestGate
                  ? 'bg-indigo-50 text-indigo-600 border-indigo-200'
                  : 'bg-amber-50 text-amber-600 border-amber-200'
              }`}
            >
              {isGuestGate ? <Ticket className="w-5 h-5" /> : <Coins className="w-5 h-5" />}
            </div>
            <div className="min-w-0 flex-1">
              <span
                className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black uppercase tracking-normal sm:tracking-wider border mb-1.5 whitespace-nowrap ${
                  isGuestGate
                    ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
                    : 'bg-amber-100 text-amber-800 border-amber-200'
                }`}
              >
                {isGuestGate ? 'Guest Trial Completed' : 'AI Credit Limit Reached'}
              </span>
              <h3 className="text-[17px] sm:text-[19px] font-black text-slate-900 dark:text-white leading-tight">
                {isGuestGate
                  ? 'Login to Unlock Free AI Credits'
                  : 'Upgrade Your Plan for More AI Credits'}
              </h3>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {reason.message}
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            {isGuestGate ? (
              <>
                <Link
                  to="/login"
                  onClick={onClose}
                  className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>Login to Continue</span>
                </Link>
                <Link
                  to="/register"
                  onClick={onClose}
                  className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition-colors whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span>Sign Up (+{signupCredits} Free)</span>
                </Link>
              </>
            ) : (
              <>
                <Link
                  to={`/pricing?tier=${recommendedPlan}`}
                  onClick={onClose}
                  className="flex-1 py-2.5 sm:py-3 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition-colors whitespace-nowrap"
                >
                  <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>Upgrade Plan</span>
                </Link>
                <Link
                  to="/dashboard/usage"
                  onClick={onClose}
                  className="py-2.5 sm:py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs sm:text-sm flex items-center justify-center transition-colors whitespace-nowrap shrink-0"
                >
                  <span>View Usage</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
