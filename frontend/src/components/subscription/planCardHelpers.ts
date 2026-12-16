export interface PlanBadgeMeta {
  label: string;
  className: string;
  showGraduationCap?: boolean;
}

export interface PlanCardTheme {
  titleColor: string;
  priceColor: string;
  border: string;
}

export const PLAN_CARD_THEMES_DASHBOARD: Record<string, PlanCardTheme> = {
  free: {
    titleColor: 'text-slate-900 dark:text-white',
    priceColor: 'text-slate-900 dark:text-white',
    border: 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300',
  },
  student: {
    titleColor: 'text-amber-600 dark:text-amber-400',
    priceColor: 'text-amber-600 dark:text-amber-400',
    border: 'border-amber-300 dark:border-amber-700 ring-2 ring-amber-400/20 bg-amber-50/15 dark:bg-amber-950/20 hover:border-amber-400',
  },
  pro: {
    titleColor: 'text-brand-600 dark:text-brand-400',
    priceColor: 'text-brand-600 dark:text-brand-400',
    border: 'border-brand-500 ring-2 ring-brand-500/20 bg-brand-50/10 dark:bg-brand-950/20 shadow-md',
  },
  business: {
    titleColor: 'text-slate-900 dark:text-white',
    priceColor: 'text-slate-900 dark:text-white',
    border: 'border-slate-800 dark:border-slate-600 ring-2 ring-slate-800/20 bg-slate-50/30 dark:bg-slate-900/90',
  },
  enterprise: {
    titleColor: 'text-slate-950 dark:text-white',
    priceColor: 'text-slate-950 dark:text-white',
    border: 'border-slate-900 dark:border-slate-500 ring-2 ring-slate-900/20 bg-slate-50/20 dark:bg-slate-900 shadow-md',
  },
};

export const PLAN_CARD_THEMES_PUBLIC: Record<string, PlanCardTheme> = {
  free: {
    titleColor: 'text-slate-900 dark:text-white',
    priceColor: 'text-slate-900 dark:text-white',
    border: 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900',
  },
  student: {
    titleColor: 'text-amber-600 dark:text-amber-400',
    priceColor: 'text-amber-600 dark:text-amber-400',
    border: 'border-amber-300 dark:border-amber-700 ring-2 ring-amber-400/20 bg-amber-50/15 dark:bg-amber-950/20',
  },
  pro: {
    titleColor: 'text-brand-600 dark:text-brand-400',
    priceColor: 'text-brand-600 dark:text-brand-400',
    border: 'border-brand-400 ring-2 ring-brand-500/15 bg-brand-50/10 dark:bg-brand-950/20 shadow-sm',
  },
  business: {
    titleColor: 'text-slate-900 dark:text-white',
    priceColor: 'text-slate-900 dark:text-white',
    border: 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900',
  },
  enterprise: {
    titleColor: 'text-brand-700 dark:text-brand-300',
    priceColor: 'text-brand-700 dark:text-brand-300',
    border: 'border-brand-300 dark:border-brand-700 ring-2 ring-brand-500/20 bg-brand-50/10 dark:bg-brand-950/20 shadow-sm',
  },
};

export const DEFAULT_PLAN_CARD_THEME: PlanCardTheme = {
  titleColor: 'text-slate-900 dark:text-white',
  priceColor: 'text-slate-900 dark:text-white',
  border: 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900',
};

/** Resolve the single top badge shown inside a tier card without overflowing card or scroll containers. */
export function getPlanTopBadge(opts: {
  planId: string;
  isCurrent: boolean;
  isNextUpgrade: boolean;
  studentBadgeLabel: string;
}): PlanBadgeMeta | null {
  const { planId, isCurrent, isNextUpgrade, studentBadgeLabel } = opts;

  if (isCurrent) {
    return {
      label: planId === 'enterprise' ? 'Already Current Plan • Final Tier' : 'Already Current Plan',
      className: 'bg-emerald-600 text-white shadow-sm tracking-wide',
    };
  }
  if (isNextUpgrade) {
    return {
      label: 'Recommended Next Upgrade',
      className: 'bg-brand-600 text-white shadow-sm tracking-wider',
    };
  }
  if (planId === 'enterprise') {
    return {
      label: 'Enterprise • Final Tier',
      className: 'bg-slate-900 dark:bg-slate-800 text-white shadow-sm tracking-wider',
    };
  }
  if (planId === 'student') {
    return {
      label: studentBadgeLabel,
      className: 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-sm',
      showGraduationCap: true,
    };
  }
  if (planId === 'pro') {
    return {
      label: 'Most Popular',
      className: 'bg-brand-600 text-white shadow-sm tracking-wider',
    };
  }
  return null;
}

export const PLAN_CARD_CTA_PRIMARY_CLASS =
  'w-full px-3 py-2.5 min-h-[44px] rounded-xl font-bold text-xs leading-tight text-center transition-all duration-200 active:scale-95 flex items-center justify-center whitespace-normal break-words cursor-pointer bg-brand-600 hover:bg-brand-700 text-white shadow-md shadow-brand-500/20';

export const PLAN_CARD_CTA_SECONDARY_CLASS =
  'w-full px-3 py-2.5 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 hover:border-brand-500 dark:hover:border-brand-400 text-slate-800 dark:text-slate-100 font-semibold text-xs leading-tight text-center shadow-sm transition-all duration-200 active:scale-95 flex items-center justify-center whitespace-normal break-words cursor-pointer';

export const PLAN_CARD_CTA_LOCKED_CLASS =
  'w-full px-3 py-2.5 min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-semibold text-xs leading-tight text-center border border-slate-200 dark:border-slate-700 cursor-not-allowed flex items-center justify-center whitespace-normal break-words';

export const PLAN_CARD_CTA_CURRENT_CLASS =
  'w-full px-3 py-2.5 min-h-[44px] rounded-xl bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 font-bold text-xs leading-tight text-center flex items-center justify-center gap-1.5 shadow-2xs cursor-not-allowed whitespace-normal break-words';

export const PLAN_CARD_CTA_STUDENT_CLASS =
  'w-full px-3 py-2.5 min-h-[44px] rounded-xl font-bold text-xs leading-tight text-center transition-all bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-90 text-slate-950 shadow-md flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer whitespace-normal break-words';
