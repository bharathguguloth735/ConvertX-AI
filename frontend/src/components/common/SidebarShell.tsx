import React, { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Menu } from 'lucide-react';

export function isCoarsePointerOrMobile(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.innerWidth < 768) return true;
  if (typeof window.matchMedia === 'function') {
    if (
      window.matchMedia('(hover: none)')?.matches ||
      window.matchMedia('(pointer: coarse)')?.matches
    ) {
      return true;
    }
  }
  return false;
}

export interface GmailSidebarController {
  isMobile: boolean;
  collapsed: boolean;
  hoverExpanded: boolean;
  mobileOpen: boolean;
  setMobileOpen: React.Dispatch<React.SetStateAction<boolean>>;
  effectiveAsideCollapsed: boolean;
  isHoverOverlayActive: boolean;
  handleHamburgerToggle: () => void;
  handleMouseEnter: () => void;
  handleMouseLeave: () => void;
  handleTouchStart: (e: React.TouchEvent) => void;
  handleTouchEnd: (e: React.TouchEvent) => void;
}

/**
 * Shared Gmail-style collapsible sidebar controller for both PC (cursor hover onto
 * the collapsed hamburger/rail auto-expands, mouse leave auto-collapses, click pins/unpins)
 * and Mobile (persistent symbol rail with touch tap/swipe open & collapse).
 */
export function useGmailSidebar(): GmailSidebarController {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [collapsed, setCollapsed] = useState(false);
  const [hoverExpanded, setHoverExpanded] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recentTouchAtRef = useRef<number>(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onResize = () => {
      const nextMobile = window.innerWidth < 768;
      setIsMobile(nextMobile);
      if (!nextMobile) {
        setMobileOpen(false);
      } else {
        setHoverExpanded(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    };
  }, []);

  const clearLeaveTimer = useCallback(() => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }, []);

  const handleHamburgerToggle = useCallback(() => {
    clearLeaveTimer();
    if (isMobile) {
      setMobileOpen((prev) => !prev);
      return;
    }
    setCollapsed((prev) => {
      if (prev && hoverExpanded) {
        // Clicking while temporarily hover-expanded pins the sidebar open
        return false;
      }
      return !prev;
    });
    setHoverExpanded(false);
  }, [clearLeaveTimer, hoverExpanded, isMobile]);

  const handleMouseEnter = useCallback(() => {
    if (isMobile || isCoarsePointerOrMobile()) return;
    if (Date.now() - recentTouchAtRef.current < 600) return;
    clearLeaveTimer();
    setHoverExpanded((prev) => (collapsed ? true : prev));
  }, [clearLeaveTimer, collapsed, isMobile]);

  const handleMouseLeave = useCallback(() => {
    if (isMobile || isCoarsePointerOrMobile()) return;
    clearLeaveTimer();
    leaveTimerRef.current = setTimeout(() => {
      setHoverExpanded(false);
    }, 140);
  }, [clearLeaveTimer, isMobile]);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    recentTouchAtRef.current = Date.now();
    const touch = e.touches[0];
    if (touch) {
      touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    }
  }, []);

  const handleTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      recentTouchAtRef.current = Date.now();
      if (!isMobile || !touchStartRef.current) return;
      const touch = e.changedTouches[0];
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        setMobileOpen(dx > 0);
      }
    },
    [isMobile]
  );

  const isHoverOverlayActive = !isMobile && collapsed && hoverExpanded;
  const effectiveAsideCollapsed = isMobile ? true : collapsed && !hoverExpanded;

  return {
    isMobile,
    collapsed,
    hoverExpanded,
    mobileOpen,
    setMobileOpen,
    effectiveAsideCollapsed,
    isHoverOverlayActive,
    handleHamburgerToggle,
    handleMouseEnter,
    handleMouseLeave,
    handleTouchStart,
    handleTouchEnd,
  };
}

interface SidebarBrandHeaderProps {
  title: ReactNode;
  subtitle: string;
  mobile?: boolean;
  collapsed?: boolean;
  isHoverExpanded?: boolean;
  onToggleCollapse?: () => void;
  onHoverEnter?: () => void;
  onClose?: () => void;
  closeLabel?: string;
}

/**
 * Shared brand header used by both User Dashboard and Admin Portal sidebars.
 */
export const SidebarBrandHeader: React.FC<SidebarBrandHeaderProps> = ({
  title,
  subtitle,
  mobile,
  collapsed = false,
  isHoverExpanded = false,
  onToggleCollapse,
  onHoverEnter,
  onClose,
  closeLabel = 'Close menu',
}) => {
  if (collapsed && !mobile) {
    return (
      <div
        className="flex items-center justify-center px-2 h-[68px] border-b border-slate-200/90 dark:border-slate-800 flex-shrink-0"
        onMouseEnter={onHoverEnter}
      >
        {onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            onMouseEnter={onHoverEnter}
            aria-expanded={false}
            aria-label="Expand navigation sidebar"
            title="Expand navigation sidebar"
            data-testid="sidebar-collapse-toggle"
            className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            <Menu className="w-5 h-5" />
          </button>
        ) : (
          <Link
            to="/"
            aria-label="ConvertXAI Home"
            title="ConvertXAI"
            className="w-10 h-10 flex items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            <img src="/logo.png" alt="ConvertXAI" className="w-8 h-8 object-contain" />
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2 border-b border-slate-200/90 dark:border-slate-800 flex-shrink-0 px-4 h-[68px]">
      <Link
        to="/"
        onClick={onClose}
        className="flex items-center gap-3 min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 group"
      >
        <img
          src="/logo.png"
          alt="ConvertXAI"
          className="w-9 h-9 object-contain shrink-0 drop-shadow-xs group-hover:scale-105 transition-transform"
        />
        <div className="min-w-0">
          <span className="font-black text-base sm:text-[17px] text-slate-900 dark:text-white tracking-tight block leading-tight truncate">
            {title}
          </span>
          <span className="block text-[10.5px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            {subtitle}
          </span>
        </div>
      </Link>
      {mobile && onClose ? (
        <button
          type="button"
          onClick={onClose}
          data-testid="mobile-drawer-collapse-toggle"
          className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white w-10 h-10 flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all cursor-pointer shrink-0 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          aria-label={closeLabel}
          title={closeLabel}
        >
          <Menu className="w-5 h-5" />
        </button>
      ) : onToggleCollapse ? (
        <button
          type="button"
          onClick={onToggleCollapse}
          onMouseEnter={onHoverEnter}
          aria-expanded={true}
          aria-label={isHoverExpanded ? 'Pin navigation sidebar open' : 'Collapse navigation sidebar'}
          title={isHoverExpanded ? 'Pin sidebar open' : 'Collapse navigation sidebar'}
          data-testid="sidebar-collapse-toggle"
          className="w-9 h-9 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all cursor-pointer shrink-0 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
        >
          <Menu className="w-[18px] h-[18px]" />
        </button>
      ) : null}
    </div>
  );
};

interface SidebarNavSectionProps {
  id: string;
  label: string;
  collapsed?: boolean;
  children: ReactNode;
}

/**
 * Semantic section wrapper (<section> + heading + <ul> list) for grouped sidebar menus.
 */
export const SidebarNavSection: React.FC<SidebarNavSectionProps> = ({
  id,
  label,
  collapsed = false,
  children,
}) => (
  <section
    aria-labelledby={id}
    className={
      collapsed
        ? 'space-y-1 pt-2 first:pt-0 border-t border-slate-100 dark:border-slate-800/80 first:border-t-0'
        : 'space-y-1'
    }
  >
    <h2
      id={id}
      className={
        collapsed
          ? 'sr-only'
          : 'px-3 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500 select-none'
      }
    >
      {label}
    </h2>
    <ul className={collapsed ? 'space-y-1 flex flex-col items-center' : 'space-y-0.5'}>{children}</ul>
  </section>
);

export function getSidebarItemClasses(isActive: boolean, collapsed: boolean = false): string {
  const layoutClasses = collapsed
    ? 'w-10 h-10 flex items-center justify-center rounded-xl'
    : 'w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-sm text-left';

  return `group ${layoutClasses} transition-all cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${
    isActive
      ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 font-bold border border-brand-200/90 dark:border-brand-800 shadow-2xs'
      : 'font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80 border border-transparent'
  }`;
}

export function getSidebarIconClasses(isActive: boolean, collapsed: boolean = false): string {
  const iconSize = collapsed ? '[&>svg]:w-[19px] [&>svg]:h-[19px]' : '[&>svg]:w-[17px] [&>svg]:h-[17px]';
  return `shrink-0 transition-colors ${iconSize} ${
    isActive
      ? 'text-brand-600 dark:text-brand-400'
      : 'text-slate-400 dark:text-slate-500 group-hover:text-brand-600 dark:group-hover:text-brand-400'
  }`;
}
