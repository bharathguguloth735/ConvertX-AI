import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import {
  Sun,
  Moon,
  Monitor,
  Type,
  Globe,
  Check,
  X,
  Eye,
  Volume2,
  VolumeX,
  Maximize2,
  RotateCcw,
  Minus,
  Plus,
  MousePointer,
  Link2,
  Droplet,
} from 'lucide-react';
import { useThemeStore, ThemeMode } from '@/store/themeStore';
import { changeLanguage } from '@/i18n/config';
import { DropdownPortal } from './navbar/DropdownPortal';
import { resolveTourForPath } from './tour/tourPaths';

const FONT_PRESETS = [
  { scale: 85, label: 'A-', title: 'Compact' },
  { scale: 100, label: 'A', title: 'Default' },
  { scale: 115, label: 'A+', title: 'Comfort' },
  { scale: 130, label: 'A++', title: 'Large' },
];

export interface IndianLanguageItem {
  code: string;
  name: string;
  native: string;
  region: string;
}

export const INDIAN_LANGUAGES: IndianLanguageItem[] = [
  { code: 'en', name: 'English', native: 'English', region: 'Default' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', region: 'भारत' },
];

/**
 * Custom vector Workspace Experience Hub emblem combining modular workspace tiles with an experience sparkle.
 */
export const WorkspaceHubIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    data-testid="workspace-hub-icon"
    aria-hidden="true"
  >
    <rect x="3.5" y="3.5" width="7" height="7" rx="2" stroke="currentColor" strokeWidth="1.9" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="2" stroke="currentColor" strokeWidth="1.9" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="2" stroke="currentColor" strokeWidth="1.9" />
    <path
      d="M17 3L17.95 5.95L20.9 6.9L17.95 7.85L17 10.8L16.05 7.85L13.1 6.9L16.05 5.95L17 3Z"
      fill="currentColor"
    />
  </svg>
);

export const workspaceHubAnchor = { current: null as HTMLElement | null };

let hubHoverTimeout: ReturnType<typeof setTimeout> | null = null;
let hubOpenedByTouch = false;

const isTouchOrMobileViewport = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (window.innerWidth < 768) return true;
  if (typeof window.matchMedia === 'function') {
    if (window.matchMedia('(hover: none)').matches || window.matchMedia('(pointer: coarse)').matches) {
      return true;
    }
  }
  return false;
};

const getVisibleWorkspaceHubTrigger = (): HTMLElement | null => {
  if (
    workspaceHubAnchor.current &&
    workspaceHubAnchor.current.isConnected &&
    workspaceHubAnchor.current.offsetWidth > 0
  ) {
    return workspaceHubAnchor.current;
  }
  if (typeof document !== 'undefined') {
    const triggers = document.querySelectorAll<HTMLElement>('[data-workspace-hub-trigger="true"]');
    for (const el of triggers) {
      if (el.isConnected && el.offsetWidth > 0) {
        return el;
      }
    }
    if (workspaceHubAnchor.current && workspaceHubAnchor.current.isConnected) {
      return workspaceHubAnchor.current;
    }
    return document.getElementById('workspace-hub-trigger') || triggers[0] || null;
  }
  return workspaceHubAnchor.current?.isConnected ? workspaceHubAnchor.current : null;
};

export const cancelHubCloseTimeout = () => {
  if (hubHoverTimeout) {
    clearTimeout(hubHoverTimeout);
    hubHoverTimeout = null;
  }
};

export const scheduleHubCloseTimeout = (closeFn: () => void, delay = 220) => {
  cancelHubCloseTimeout();
  hubHoverTimeout = setTimeout(() => {
    closeFn();
  }, delay);
};

export interface WorkspaceHubNavButtonProps {
  compact?: boolean;
  className?: string;
  triggerId?: string;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

/**
 * Navbar icon button for opening the Workspace Display & Preferences Hub.
 * Automatically opens on desktop hover, and toggles cleanly on touch/mobile without double-firing or auto-closing.
 */
export const WorkspaceHubNavButton: React.FC<WorkspaceHubNavButtonProps> = ({
  compact = false,
  className = '',
  triggerId = 'workspace-hub-trigger',
  onMouseEnter,
  onMouseLeave,
}) => {
  const { setHubOpen, isHubOpen } = useThemeStore();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const lastTouchAtRef = useRef(0);
  const pendingSynthesizedClickUntilRef = useRef(0);

  const isRecentTouch = () => Date.now() - lastTouchAtRef.current < 1200;

  useEffect(() => {
    if (buttonRef.current && buttonRef.current.offsetWidth > 0) {
      workspaceHubAnchor.current = buttonRef.current;
    }
  });

  const handleMouseEnter = () => {
    if (isTouchOrMobileViewport() || isRecentTouch()) {
      return;
    }
    if (buttonRef.current) {
      workspaceHubAnchor.current = buttonRef.current;
    }
    cancelHubCloseTimeout();
    hubOpenedByTouch = false;
    onMouseEnter?.();
    setHubOpen(true);
  };

  const handleMouseLeave = () => {
    if (isTouchOrMobileViewport() || isRecentTouch() || hubOpenedByTouch) {
      return;
    }
    onMouseLeave?.();
    scheduleHubCloseTimeout(() => setHubOpen(false));
  };

  const handleTouchStart = () => {
    if (buttonRef.current) {
      workspaceHubAnchor.current = buttonRef.current;
    }
    const now = Date.now();
    lastTouchAtRef.current = now;
    pendingSynthesizedClickUntilRef.current = now + 800;
    cancelHubCloseTimeout();

    const nextOpen = !useThemeStore.getState().isHubOpen;
    hubOpenedByTouch = nextOpen;
    if (nextOpen) {
      onMouseEnter?.();
    }
    setHubOpen(nextOpen);
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (Date.now() < pendingSynthesizedClickUntilRef.current) {
      pendingSynthesizedClickUntilRef.current = 0;
      return;
    }
    if (buttonRef.current) {
      workspaceHubAnchor.current = buttonRef.current;
    }
    cancelHubCloseTimeout();
    const nextOpen = !useThemeStore.getState().isHubOpen;
    if (nextOpen) {
      onMouseEnter?.();
    } else {
      hubOpenedByTouch = false;
    }
    setHubOpen(nextOpen);
  };

  return (
    <button
      id={triggerId}
      data-workspace-hub-trigger="true"
      ref={buttonRef}
      type="button"
      onClick={handleClick}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onTouchStart={handleTouchStart}
      aria-expanded={isHubOpen}
      aria-haspopup="dialog"
      aria-label="Open Workspace Display & Preferences Hub"
      title="Workspace Hub: Language, Dark Mode, Letter Size & Accessibility Tools"
      className={`group relative flex items-center justify-center ${compact ? 'w-9 h-9 rounded-xl' : 'w-9 h-9 lg:w-10 lg:h-10 rounded-xl'} bg-gradient-to-br from-brand-600 via-brand-600 to-rose-500 text-white shadow-sm hover:shadow-md hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer shrink-0 ${isHubOpen ? 'ring-2 ring-brand-500/70 ring-offset-2 ring-offset-white dark:ring-offset-slate-900 shadow-md scale-105' : ''
        } ${className}`}
    >
      <WorkspaceHubIcon className={`${compact ? 'w-[18px] h-[18px]' : 'w-5 h-5'} text-white`} />
    </button>
  );
};

export const UnifiedExperienceHub: React.FC = () => {
  const { i18n } = useTranslation();

  const {
    theme,
    setTheme,
    fontScale,
    setFontScale,
    highContrast,
    setHighContrast,
    highlightLinks,
    setHighlightLinks,
    highSaturation,
    setHighSaturation,
    largeCursor,
    setLargeCursor,
    reducedMotion,
    setReducedMotion,
    soundEffects,
    setSoundEffects,
    isHubOpen,
    setHubOpen,
    setShowOnboarding,
    resetAllPreferences,
  } = useThemeStore();

  const targetAnchorRef = useRef<HTMLElement | null>(null);

  const visibleTrigger = getVisibleWorkspaceHubTrigger();
  if (visibleTrigger) {
    targetAnchorRef.current = visibleTrigger;
  }

  useEffect(() => {
    const syncAnchor = () => {
      const el = getVisibleWorkspaceHubTrigger();
      if (el) {
        targetAnchorRef.current = el;
      }
    };
    syncAnchor();
    window.addEventListener('resize', syncAnchor, { passive: true });
    return () => window.removeEventListener('resize', syncAnchor);
  }, [isHubOpen, i18n.language]);

  useEffect(() => {
    if (!isHubOpen) {
      hubOpenedByTouch = false;
    }
  }, [isHubOpen]);

  // Close on ESC key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isHubOpen) {
        setHubOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isHubOpen, setHubOpen]);

  // Close on outside click
  useEffect(() => {
    if (!isHubOpen) return;

    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      const targetEl = target instanceof Element ? target : target.parentElement;
      if (
        targetEl &&
        (targetEl.closest('[data-dropdown-portal="true"]') ||
          targetEl.closest('[data-workspace-hub-trigger="true"]') ||
          targetEl.closest('#workspace-hub-trigger'))
      ) {
        return;
      }
      setHubOpen(false);
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, [isHubOpen, setHubOpen]);

  const handlePortalMouseEnter = () => {
    if (isTouchOrMobileViewport() || hubOpenedByTouch) return;
    cancelHubCloseTimeout();
  };

  const handlePortalMouseLeave = () => {
    if (isTouchOrMobileViewport() || hubOpenedByTouch) return;
    scheduleHubCloseTimeout(() => setHubOpen(false));
  };

  const currentLang =
    INDIAN_LANGUAGES.find((l) => i18n.language === l.code || i18n.language?.startsWith(l.code)) ||
    INDIAN_LANGUAGES[0];

  const boxerContent = (
    <div className="relative bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.35)] dark:shadow-[0_25px_60px_-15px_rgba(0,0,0,0.85)] border border-slate-200/90 dark:border-slate-800 w-[360px] sm:w-[460px] md:w-[490px] max-w-[calc(100vw-20px)] max-h-[calc(100vh-92px)] sm:max-h-[82vh] flex flex-col text-slate-800 dark:text-slate-200 overflow-hidden">
      {/* Modal Header */}
      <div className="flex-shrink-0 px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-600 via-brand-600 to-rose-500 text-white flex items-center justify-center shadow-xs shrink-0">
              <WorkspaceHubIcon className="w-5 h-5" />
            </div>
            <h2 id="hub-title" className="text-[13px] sm:text-sm font-black text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
              Workspace Experience Hub
            </h2>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={resetAllPreferences}
              title="Reset all preferences to default"
              className="shrink-0 whitespace-nowrap px-2 sm:px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200/90 dark:border-slate-700/80 transition-colors text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[11px] font-bold whitespace-nowrap">Reset</span>
            </button>
            <button
              type="button"
              onClick={() => setHubOpen(false)}
              aria-label="Close modal"
              className="shrink-0 p-1.5 rounded-lg text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300 hover:bg-red-500/10 dark:hover:bg-red-500/20 border border-red-200/50 dark:border-red-900/50 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4 text-red-500 dark:text-red-400 stroke-[2.5]" />
            </button>
          </div>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 sm:mt-0.5 sm:pl-[46px] leading-snug">
          Configure languages, dark mode, typography &amp; accessibility tools
        </p>
      </div>

      {/* Modal Body with Strict User Preferences Order */}
      <div className="p-3.5 sm:p-4.5 overflow-y-auto space-y-5 flex-1 text-slate-800 dark:text-slate-200 overscroll-contain">

        {/* ─── 1st PREFERENCE: Language (English & Hindi) ─── */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <div className="flex items-center gap-2 min-w-0">
              <Globe className="w-4 h-4 text-emerald-500 shrink-0" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap">
                Display Language
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Active: {currentLang.native} ({currentLang.name})
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {INDIAN_LANGUAGES.map((lang) => {
              const isSelected = i18n.language === lang.code || i18n.language?.startsWith(lang.code);
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => changeLanguage(lang.code)}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${isSelected
                      ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/40 ring-2 ring-brand-500/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-950/30'
                    }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-slate-900 dark:text-white font-sans">
                      {lang.native}
                    </span>
                    {isSelected && (
                      <div className="w-4 h-4 rounded-full bg-brand-600 text-white flex items-center justify-center text-[10px]">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {lang.name} • {lang.region}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ─── 2nd PREFERENCE: Dark Mode / Appearance ─── */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <div className="flex items-center gap-2 min-w-0">
              <Sun className="w-4 h-4 text-amber-500 shrink-0" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap">
                Appearance &amp; Dark Mode
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 uppercase whitespace-nowrap">
              Active: {theme}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {[
              { id: 'light', label: 'Light', desc: 'Clean & Crisp', icon: Sun, color: 'text-amber-500' },
              { id: 'dark', label: 'Dark', desc: 'Eye Comfort', icon: Moon, color: 'text-indigo-400' },
              { id: 'system', label: 'System', desc: 'OS Sync', icon: Monitor, color: 'text-slate-500' },
            ].map((opt) => {
              const Icon = opt.icon;
              const isSelected = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTheme(opt.id as ThemeMode)}
                  className={`relative p-3 rounded-2xl border text-left transition-all duration-200 cursor-pointer flex flex-col justify-between ${isSelected
                      ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/30 ring-2 ring-brand-500/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-950/30'
                    }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <Icon className={`w-5 h-5 ${opt.color}`} />
                    {isSelected && (
                      <div className="w-5 h-5 rounded-full bg-brand-600 text-white flex items-center justify-center text-xs">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{opt.label}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">{opt.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ─── 3rd PREFERENCE: Letter Size (Font Scale) ─── */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <div className="flex items-center gap-2 min-w-0">
              <Type className="w-4 h-4 text-cyan-500 shrink-0" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap">
                Letter Sizer (Font Scale)
              </h3>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setFontScale(100)}
                className="text-[11px] font-bold text-brand-600 dark:text-brand-400 hover:underline whitespace-nowrap cursor-pointer"
              >
                Default (100%)
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800">
            {/* Font Stepper */}
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setFontScale(fontScale - 5)}
                disabled={fontScale <= 80}
                aria-label="Decrease letter size"
                className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-xs cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>

              <div className="w-20 text-center font-mono text-base font-extrabold text-slate-900 dark:text-white">
                {fontScale}%
              </div>

              <button
                type="button"
                onClick={() => setFontScale(fontScale + 5)}
                disabled={fontScale >= 140}
                aria-label="Increase letter size"
                className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Presets (A-, A, A+, A++) */}
            <div className="grid grid-cols-4 gap-2 flex-1 sm:max-w-xs">
              {FONT_PRESETS.map((preset) => {
                const isSelected = fontScale === preset.scale;
                return (
                  <button
                    key={preset.scale}
                    type="button"
                    onClick={() => setFontScale(preset.scale)}
                    className={`py-2 px-2.5 rounded-xl border text-center transition-all cursor-pointer ${isSelected
                        ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/40 ring-2 ring-brand-500/30 text-brand-600 dark:text-brand-400 font-extrabold'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold'
                      }`}
                  >
                    <div className="text-sm font-black">{preset.label}</div>
                    <div className="text-[9px] opacity-80">{preset.scale}%</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* ─── 4th PREFERENCE: Accessibility & Assistive Tools (Dark Contrast and Invert Colors removed) ─── */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <div className="flex items-center gap-2 min-w-0">
              <Eye className="w-4 h-4 text-purple-500 shrink-0" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap">
                Accessibility &amp; Assistive Tools
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
              WCAG 2.1 Compliant
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {/* High Contrast */}
            <button
              type="button"
              onClick={() => setHighContrast(!highContrast)}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${highContrast
                  ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/40 ring-2 ring-brand-500/30'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-950/30'
                }`}
            >
              <div className="flex items-center justify-between mb-2">
                <Eye className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center ${highContrast ? 'bg-brand-600 text-white' : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                >
                  {highContrast && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">High Contrast</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Sharp Edges &amp; Lines</div>
              </div>
            </button>

            {/* High Saturation */}
            <button
              type="button"
              onClick={() => setHighSaturation(!highSaturation)}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${highSaturation
                  ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/40 ring-2 ring-brand-500/30'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-950/30'
                }`}
            >
              <div className="flex items-center justify-between mb-2">
                <Droplet className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center ${highSaturation ? 'bg-brand-600 text-white' : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                >
                  {highSaturation && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">High Saturation</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Vivid Accent Colors</div>
              </div>
            </button>

            {/* Highlight Links */}
            <button
              type="button"
              onClick={() => setHighlightLinks(!highlightLinks)}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${highlightLinks
                  ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/40 ring-2 ring-brand-500/30'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-950/30'
                }`}
            >
              <div className="flex items-center justify-between mb-2">
                <Link2 className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center ${highlightLinks ? 'bg-brand-600 text-white' : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                >
                  {highlightLinks && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">Highlight Links</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Bold Underlines</div>
              </div>
            </button>

            {/* Large Accessible Cursor */}
            <button
              type="button"
              onClick={() => setLargeCursor(!largeCursor)}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${largeCursor
                  ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/40 ring-2 ring-brand-500/30'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-950/30'
                }`}
            >
              <div className="flex items-center justify-between mb-2">
                <MousePointer className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center ${largeCursor ? 'bg-brand-600 text-white' : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                >
                  {largeCursor && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">Large Cursor</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">High Contrast Pointer</div>
              </div>
            </button>

            {/* Reduce Motion */}
            <button
              type="button"
              onClick={() => setReducedMotion(!reducedMotion)}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${reducedMotion
                  ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/40 ring-2 ring-brand-500/30'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-950/30'
                }`}
            >
              <div className="flex items-center justify-between mb-2">
                <Maximize2 className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center ${reducedMotion ? 'bg-brand-600 text-white' : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                >
                  {reducedMotion && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">Reduce Motion</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Calm UI Animations</div>
              </div>
            </button>

            {/* Audio Cues */}
            <button
              type="button"
              onClick={() => setSoundEffects(!soundEffects)}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${soundEffects
                  ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/40 ring-2 ring-brand-500/30'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-950/30'
                }`}
            >
              <div className="flex items-center justify-between mb-2">
                {soundEffects ? (
                  <Volume2 className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                )}
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center ${soundEffects ? 'bg-brand-600 text-white' : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                >
                  {soundEffects && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">Audio Cues</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">Completion Chimes</div>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Guided Tour / Welcome Walkthrough Launcher */}
      <div className="flex-shrink-0 px-4 py-2.5 bg-brand-50/60 dark:bg-brand-950/40 border-t border-brand-100 dark:border-brand-900/60 flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-brand-900 dark:text-brand-200 flex items-center gap-1.5 min-w-0">
          <span className="truncate">New to ConvertXAI?</span>
          <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-brand-100/90 dark:bg-brand-900/60 text-brand-700 dark:text-brand-300 text-[10px] font-bold shrink-0">
            {resolveTourForPath(typeof window !== 'undefined' ? window.location.pathname : '/').label}
          </span>
        </span>
        <button
          type="button"
          onClick={() => {
            setHubOpen(false);
            setShowOnboarding(true);
          }}
          className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold text-brand-600 dark:text-brand-400 hover:text-white dark:hover:text-white hover:bg-brand-600 dark:hover:bg-brand-500 transition-all duration-200 active:scale-95 cursor-pointer shrink-0"
        >
          <span>Start Guided Tour</span>
          <span
            aria-hidden="true"
            className="inline-block transition-transform duration-200 group-hover:translate-x-1"
          >
            →
          </span>
        </button>
      </div>
    </div>
  );

  if (targetAnchorRef.current) {
    return (
      <DropdownPortal
        anchorRef={targetAnchorRef}
        isOpen={isHubOpen}
        align="right"
        onMouseEnter={handlePortalMouseEnter}
        onMouseLeave={handlePortalMouseLeave}
      >
        <AnimatePresence>
          {isHubOpen && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.98 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="pt-2 sm:pt-3 pointer-events-auto max-w-full"
              role="dialog"
              aria-modal="true"
              aria-labelledby="hub-title"
              onMouseEnter={handlePortalMouseEnter}
              onMouseLeave={handlePortalMouseLeave}
            >
              {/* Top pointer arrow */}
              <div className="hidden sm:block absolute -top-1.5 right-6 sm:right-7 w-3.5 h-3.5 bg-white dark:bg-slate-900 rotate-45 border-t border-l border-slate-200/90 dark:border-slate-800 shadow-xs z-20" />
              {boxerContent}
            </motion.div>
          )}
        </AnimatePresence>
      </DropdownPortal>
    );
  }

  // Fallback for tests or environments where button isn't yet mounted in DOM
  return (
    <AnimatePresence>
      {isHubOpen && (
        <div
          data-dropdown-portal="true"
          className="fixed top-16 right-2.5 sm:right-4 z-[9999] pt-2 max-w-[calc(100vw-20px)]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hub-title"
        >
          {boxerContent}
        </div>
      )}
    </AnimatePresence>
  );
};

export default UnifiedExperienceHub;
