// ConvertXAI — Interactive Per-Path Guided Tour & Onboarding Checklist
// Automatically tailors animated vector walkthroughs + live DOM spotlights to the user's current route,
// while letting users browse or jump to any individual ConvertXAI path.
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useInRouterContext, useLocation, useNavigate } from 'react-router-dom';
import {
  X,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Lightbulb,
  ExternalLink,
} from 'lucide-react';
import { trackOnboarding } from '@/utils/analytics';
import { useThemeStore } from '@/store/themeStore';
import { TourIllustration } from './tour/TourIllustrations';
import './tour/tourAnimations.css';
import {
  GUIDED_TOUR_PATHS,
  GuidedTourPathId,
  resolveTourForPath,
} from './tour/tourPaths';

const ONBOARDING_KEY = 'convertxai_onboarding_done';

interface OnboardingModalProps {
  /** Called when the modal is fully dismissed (complete or skipped) */
  onDismiss?: () => void;
  /** Force show (ignores localStorage) — useful for re-triggering from settings */
  forceShow?: boolean;
  /** Optional explicit pathname override (useful in Storybook or isolated tests) */
  initialPathname?: string;
}

interface RouterPathSyncProps {
  onPathChange: (pathname: string) => void;
  navigateRef: React.MutableRefObject<(to: string) => void>;
}

const RouterPathSync: React.FC<RouterPathSyncProps> = ({ onPathChange, navigateRef }) => {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    onPathChange(location.pathname);
  }, [location.pathname, onPathChange]);

  useEffect(() => {
    navigateRef.current = (to: string) => {
      navigate(to);
    };
  }, [navigate, navigateRef]);

  return null;
};

const getWindowPathname = (): string =>
  typeof window !== 'undefined' ? window.location.pathname : '/';

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  onDismiss,
  forceShow = false,
  initialPathname,
}) => {
  const inRouter = useInRouterContext();
  const { showOnboarding, setShowOnboarding, reducedMotion } = useThemeStore();
  const [visible, setVisible] = useState(false);
  const [currentPathname, setCurrentPathname] = useState<string>(
    () => initialPathname ?? getWindowPathname()
  );
  const [activePathId, setActivePathId] = useState<GuidedTourPathId>(
    () => resolveTourForPath(initialPathname ?? getWindowPathname()).id
  );
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<'forward' | 'backward'>('forward');

  const navigateRef = useRef<(to: string) => void>((to: string) => {
    if (typeof window !== 'undefined') {
      window.location.assign(to);
    }
  });

  const handleRouterPathChange = useCallback(
    (pathname: string) => {
      if (initialPathname) return;
      setCurrentPathname(pathname);
    },
    [initialPathname]
  );

  // Sync window popstate when mounted outside React Router
  useEffect(() => {
    if (inRouter || initialPathname || typeof window === 'undefined') return;
    const syncPopState = () => setCurrentPathname(getWindowPathname());
    window.addEventListener('popstate', syncPopState);
    return () => window.removeEventListener('popstate', syncPopState);
  }, [inRouter, initialPathname]);

  // Open logic & auto-detect initial path tour when launched
  useEffect(() => {
    const resolvedPath = initialPathname ?? currentPathname;
    const matchedTour = resolveTourForPath(resolvedPath);

    if (showOnboarding) {
      setActivePathId(matchedTour.id);
      setStep(0);
      setDirection('forward');
      setVisible(true);
      trackOnboarding('start');
      return;
    }
    if (forceShow) {
      setActivePathId(matchedTour.id);
      setStep(0);
      setDirection('forward');
      setVisible(true);
      trackOnboarding('start');
      return;
    }

    const isFocusedAuthOrInviteRoute = [
      '/workspace/invite',
      '/login',
      '/register',
      '/verify-email',
      '/reset-password',
      '/auth/callback',
      '/admin/login',
    ].some((prefix) => resolvedPath.startsWith(prefix));

    const done = localStorage.getItem(ONBOARDING_KEY);
    if (!done && !isFocusedAuthOrInviteRoute) {
      const t = setTimeout(() => {
        const latestPath = initialPathname ?? getWindowPathname();
        setCurrentPathname(latestPath);
        setActivePathId(resolveTourForPath(latestPath).id);
        setStep(0);
        setDirection('forward');
        setVisible(true);
        trackOnboarding('start');
      }, 800);
      return () => clearTimeout(t);
    }
  }, [forceShow, showOnboarding, initialPathname, currentPathname]);

  const currentRouteTour = resolveTourForPath(currentPathname);
  const activeTour =
    GUIDED_TOUR_PATHS.find((t) => t.id === activePathId) ?? currentRouteTour;
  const activeSteps = activeTour.steps;
  const safeStepIndex = Math.min(step, activeSteps.length - 1);
  const current = activeSteps[safeStepIndex];
  const isLast = safeStepIndex === activeSteps.length - 1;
  const isViewingCurrentPageTour = activeTour.id === currentRouteTour.id;

  const dismiss = useCallback(
    (type: 'complete' | 'skip') => {
      localStorage.setItem(ONBOARDING_KEY, '1');
      setVisible(false);
      setShowOnboarding(false);
      trackOnboarding(type, safeStepIndex);
      onDismiss?.();
    },
    [onDismiss, safeStepIndex, setShowOnboarding]
  );

  const handleSelectPath = useCallback(
    (pathId: GuidedTourPathId) => {
      if (pathId === activePathId) return;
      setDirection('forward');
      setActivePathId(pathId);
      setStep(0);
    },
    [activePathId]
  );

  const handleOpenActivePath = useCallback(() => {
    setDirection('forward');
    setStep(0);
    setCurrentPathname(activeTour.route);
    navigateRef.current(activeTour.route);
  }, [activeTour.route]);

  const goToStep = useCallback(
    (targetStep: number) => {
      if (targetStep === safeStepIndex || targetStep < 0 || targetStep >= activeSteps.length) {
        return;
      }
      setDirection(targetStep > safeStepIndex ? 'forward' : 'backward');
      setStep(targetStep);
    },
    [safeStepIndex, activeSteps.length]
  );

  const next = useCallback(() => {
    if (safeStepIndex === activeSteps.length - 1) {
      dismiss('complete');
      return;
    }
    goToStep(safeStepIndex + 1);
  }, [safeStepIndex, activeSteps.length, dismiss, goToStep]);

  const prev = useCallback(() => {
    if (safeStepIndex > 0) {
      goToStep(safeStepIndex - 1);
    }
  }, [safeStepIndex, goToStep]);

  // Keyboard navigation
  useEffect(() => {
    if (!visible) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismiss('skip');
      } else if (e.key === 'ArrowRight') {
        next();
      } else if (e.key === 'ArrowLeft') {
        prev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visible, next, prev, dismiss]);

  if (!visible) {
    return inRouter ? (
      <RouterPathSync onPathChange={handleRouterPathChange} navigateRef={navigateRef} />
    ) : null;
  }

  const progress = ((safeStepIndex + 1) / activeSteps.length) * 100;
  const stepMotionClass = reducedMotion
    ? ''
    : direction === 'forward'
      ? 'animate-tour-step-forward'
      : 'animate-tour-step-backward';

  return (
    <>
      {inRouter && (
        <RouterPathSync onPathChange={handleRouterPathChange} navigateRef={navigateRef} />
      )}

      <div
        className="fixed inset-0 z-[9000] overflow-y-auto flex items-start sm:items-center justify-center p-2.5 sm:p-5"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-step-title"
        aria-describedby="onboarding-step-description"
      >
        {/* Backdrop */}
        <div
          className={`fixed inset-0 bg-slate-950/75 backdrop-blur-sm transition-colors duration-300 ${
            reducedMotion ? '' : 'animate-tour-backdrop'
          }`}
          onClick={() => dismiss('skip')}
          aria-hidden="true"
        />

        {/* Modal Card — unified compact single-panel shell */}
        <div
          data-testid="onboarding-modal-card"
          className={`relative z-[9002] my-auto w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200/90 dark:border-slate-800 overflow-hidden flex flex-col ${
            reducedMotion ? '' : 'animate-tour-modal'
          }`}
        >
          {/* Gradient Hero Header + Path Switcher */}
          <div
            className={`relative shrink-0 bg-gradient-to-br ${current.gradient} px-3.5 sm:px-5 pt-2.5 sm:pt-3.5 pb-2.5 sm:pb-4 text-white overflow-hidden transition-all duration-500`}
          >
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-white/25 via-transparent to-transparent pointer-events-none" />
            <div
              className={`absolute -top-12 -right-12 w-36 h-36 rounded-full bg-white/15 blur-xl pointer-events-none ${
                reducedMotion ? '' : 'animate-pulse'
              }`}
            />
            <div className="absolute -bottom-10 -left-10 w-32 h-32 rounded-full bg-white/10 blur-xl pointer-events-none" />

            {/* Top Path Switcher Strip & Close */}
            <div className="relative z-10 flex items-center justify-between gap-2 pb-2 sm:pb-3">
              <div
                className="flex-1 min-w-0 flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar pr-1"
                role="tablist"
                aria-label="Guided tour paths"
              >
                {GUIDED_TOUR_PATHS.map((pathItem) => {
                  const isSelected = pathItem.id === activeTour.id;
                  const isHere = pathItem.id === currentRouteTour.id;
                  return (
                    <button
                      key={pathItem.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => handleSelectPath(pathItem.id)}
                      className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg text-[10.5px] sm:text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 inline-flex items-center gap-1 ${
                        isSelected
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'bg-white/15 text-white/95 hover:bg-white/25 border border-white/15'
                      }`}
                    >
                      <span>{pathItem.label}</span>
                      {isHere && !isSelected && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => dismiss('skip')}
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/15 hover:bg-red-500/70 border border-white/25 backdrop-blur-md text-white flex items-center justify-center transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-white/60 shrink-0"
                aria-label="Skip onboarding"
              >
                <X className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
              </button>
            </div>

            {/* Inner Animated Illustration + Step Title */}
            <div key={`${activeTour.id}-hero-${safeStepIndex}`} className={`relative z-10 space-y-1.5 sm:space-y-2.5 ${stepMotionClass}`}>
              <TourIllustration scene={current.scene} reducedMotion={reducedMotion} />

              <div className="text-center space-y-0.5 sm:space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-0.5 rounded-full bg-white/15 border border-white/20 backdrop-blur-md text-[9.5px] sm:text-[10px] font-black uppercase tracking-widest text-white shadow-xs">
                  <span>Step {safeStepIndex + 1} of {activeSteps.length}</span>
                  <span className="text-white/60">•</span>
                  <span className="text-white/90 font-semibold">{current.tag}</span>
                </div>
                <h2
                  id="onboarding-step-title"
                  className="text-base sm:text-xl font-black leading-tight text-white drop-shadow-xs"
                >
                  {current.title}
                </h2>
              </div>
            </div>
          </div>

          {/* Integrated Progress Track */}
          <div className="shrink-0 h-1 sm:h-1.5 w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full bg-gradient-to-r ${current.gradient} transition-all duration-500 ease-out`}
              style={{ width: `${progress}%` }}
            />
          </div>

          {/* Modal Body */}
          <div className="p-3 sm:p-5 space-y-2 sm:space-y-3 bg-white dark:bg-slate-900">
            <div key={`${activeTour.id}-body-${safeStepIndex}`} className={`space-y-2 sm:space-y-2.5 ${stepMotionClass}`}>
              <p
                id="onboarding-step-description"
                className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-snug sm:leading-relaxed font-normal text-center"
              >
                {current.description}
              </p>

              {/* High-Contrast Callout Tip Box */}
              <div className="flex items-start gap-2 sm:gap-2.5 p-2 sm:p-3 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700/80 text-left shadow-xs">
                <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 shadow-xs">
                  <Lightbulb className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-200 leading-snug sm:leading-relaxed">
                    {current.tip}
                  </p>
                </div>
              </div>
            </div>

            {/* Step Dots Indicators */}
            <div className="flex justify-center items-center gap-1.5 pt-0.5">
              {activeSteps.map((sItem, i) => (
                <button
                  key={sItem.id}
                  type="button"
                  onClick={() => goToStep(i)}
                  className={`transition-all duration-300 cursor-pointer ${
                    i === safeStepIndex
                      ? `w-7 h-2 rounded-full bg-gradient-to-r ${current.gradient} shadow-xs`
                      : 'w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-700 hover:bg-slate-400 dark:hover:bg-slate-600'
                  }`}
                  aria-label={`Go to step ${i + 1}`}
                />
              ))}
            </div>

            {/* Action Buttons Deck */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-0.5">
              {safeStepIndex > 0 && (
                <button
                  type="button"
                  onClick={prev}
                  className="group flex items-center justify-center gap-1 sm:gap-1.5 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-slate-400 active:scale-[0.98] shrink-0 whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
                  <span>Back</span>
                </button>
              )}

              {!isViewingCurrentPageTour && (
                <button
                  type="button"
                  onClick={handleOpenActivePath}
                  className="inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-2 sm:py-2.5 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/50 hover:bg-brand-100 dark:hover:bg-brand-900/60 text-brand-700 dark:text-brand-300 text-[11px] sm:text-sm font-bold transition-all cursor-pointer active:scale-[0.98] shrink-0 whitespace-nowrap"
                >
                  <span>Open {activeTour.label}</span>
                  <ExternalLink className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={next}
                className="group flex-1 inline-flex items-center justify-center gap-1.5 sm:gap-2 py-2 sm:py-2.5 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-black text-white transition-all shadow-lg shadow-brand-600/20 hover:shadow-xl cursor-pointer bg-brand-600 hover:bg-brand-700 active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500 whitespace-nowrap"
              >
                {isLast ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Get Started!</span>
                  </>
                ) : (
                  <>
                    <span>Next</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </div>

            {/* Skip for now Link */}
            {!isLast && (
              <button
                type="button"
                onClick={() => dismiss('skip')}
                className="w-full text-center text-[11px] sm:text-xs text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-all font-semibold cursor-pointer py-0"
              >
                Skip for now
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

// ─── Onboarding Checklist (item #20 — "check caption") ───────────────────────
// A floating checklist that lets users see their app-readiness at a glance.

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
  href?: string;
}

export interface OnboardingChecklistProps {
  items?: ChecklistItem[];
  onClose?: () => void;
}

export const OnboardingChecklist: React.FC<OnboardingChecklistProps> = ({
  items = [],
  onClose,
}) => {
  const doneCount = items.filter((i) => i.done).length;
  const total = items.length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl shadow-slate-200/50 dark:shadow-none w-72 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <p className="text-sm font-black text-slate-900 dark:text-white">Getting Started</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{doneCount}/{total} complete</p>
        </div>
        <div className="flex items-center gap-2">
          {/* Mini progress ring */}
          <div className="relative w-10 h-10">
            <svg className="w-10 h-10 -rotate-90" viewBox="0 0 36 36">
              <circle cx="18" cy="18" r="15.9" fill="none" stroke="#e2e8f0" strokeWidth="3" className="dark:stroke-slate-800" />
              <circle
                cx="18" cy="18" r="15.9" fill="none"
                stroke="#6366f1"
                strokeWidth="3"
                strokeDasharray={`${pct} 100`}
                strokeLinecap="round"
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-[9px] font-black text-indigo-600 dark:text-indigo-400">
              {pct}%
            </span>
          </div>
          {onClose && (
            <button onClick={onClose} className="p-1 rounded-lg text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer" aria-label="Close checklist">
              <X className="w-4 h-4 stroke-[2.5]" />
            </button>
          )}
        </div>
      </div>

      {/* Items */}
      <ul className="divide-y divide-slate-50 dark:divide-slate-800/60 max-h-72 overflow-y-auto">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={item.href ?? '#'}
              className={`flex items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition group ${item.done ? 'opacity-60' : ''}`}
            >
              <CheckCircle2
                className={`w-4 h-4 shrink-0 transition-colors ${
                  item.done ? 'text-emerald-500' : 'text-slate-200 dark:text-slate-700 group-hover:text-slate-300 dark:group-hover:text-slate-600'
                }`}
              />
              <span className={`text-xs font-semibold flex-1 ${item.done ? 'line-through text-slate-400 dark:text-slate-500' : 'text-slate-700 dark:text-slate-200'}`}>
                {item.label}
              </span>
              {!item.done && <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-slate-500 dark:group-hover:text-slate-400 transition" />}
            </a>
          </li>
        ))}
      </ul>

      {pct === 100 && (
        <div className="px-4 py-3 bg-emerald-50 dark:bg-emerald-950/40 border-t border-emerald-100 dark:border-emerald-900/40 text-center">
          <p className="text-xs font-black text-emerald-700 dark:text-emerald-400">🎉 All set! Your app is production-ready.</p>
        </div>
      )}
    </div>
  );
};

/** Hook — returns whether the user has completed onboarding */
export const useOnboardingDone = (): boolean => {
  return !!localStorage.getItem(ONBOARDING_KEY);
};

/** Reset onboarding (useful from Settings) */
export const resetOnboarding = (): void => {
  localStorage.removeItem(ONBOARDING_KEY);
};

export default OnboardingModal;
