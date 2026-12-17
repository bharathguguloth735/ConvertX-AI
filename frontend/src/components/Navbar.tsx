import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { X, Menu, LogOut, ShieldCheck } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { revokeServerSession } from '@/api/client';
import { useThemeStore } from '@/store/themeStore';
import { useNetworkStore } from '@/store/networkStore';

import { ConvertToPdfDropdown } from './navbar/ConvertToPdfDropdown';
import { ConvertFromPdfDropdown } from './navbar/ConvertFromPdfDropdown';
import { PdfStudioDropdown } from './navbar/PdfStudioDropdown';
import { ImageToolsDropdown } from './navbar/ImageToolsDropdown';
import { NavMobileDrawer } from './navbar/NavMobileDrawer';
import { WorkspaceHubNavButton } from './UnifiedExperienceHub';
import { NotificationCenter } from './NotificationCenter';

export const Navbar: React.FC = () => {
  const { t } = useTranslation();
  const { isAuthenticated, user, logout, accessToken, refreshToken } = useAuthStore();
  const isAdmin = Boolean(isAuthenticated && user?.role === 'admin');

  const handleLogout = () => {
    logout();
    if (accessToken || refreshToken) {
      void revokeServerSession(accessToken, refreshToken);
    }
  };
  const { setHubOpen, isHubOpen } = useThemeStore();
  const bannerHeight = useNetworkStore((s) => s.bannerHeight);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navHeight, setNavHeight] = useState<number>(64);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const getFallback = () =>
      typeof window !== 'undefined' && window.innerWidth < 1024
        ? scrolled
          ? 54
          : 58
        : scrolled
          ? 60
          : 64;

    const el = navRef.current;
    if (!el) {
      setNavHeight(getFallback());
      return;
    }

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        const blockSize = entry?.borderBoxSize?.[0]?.blockSize ?? entry?.contentRect?.height ?? 0;
        const next = blockSize > 0 ? Math.round(blockSize) : getFallback();
        setNavHeight((prev) => (prev === next ? prev : next));
      });
      observer.observe(el);
      return () => observer.disconnect();
    }

    let rafId = 0;
    const syncNavHeight = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const measured = navRef.current?.getBoundingClientRect().height || 0;
        const next = measured > 0 ? Math.round(measured) : getFallback();
        setNavHeight((prev) => (prev === next ? prev : next));
      });
    };

    syncNavHeight();
    window.addEventListener('resize', syncNavHeight, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncNavHeight);
    };
  }, [scrolled]);

  useEffect(() => {
    if (isHubOpen) {
      setMobileOpen(false);
    }
  }, [isHubOpen]);

  const [convertToPdfOpen, setConvertToPdfOpen] = useState(false);
  const [convertFromPdfOpen, setConvertFromPdfOpen] = useState(false);
  const [pdfToolsOpen, setPdfToolsOpen] = useState(false);
  const [imageToolsOpen, setImageToolsOpen] = useState(false);

  const location = useLocation();

  const convertToTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const convertFromTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pdfToolsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const imageToolsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const convertToDropdownRef = useRef<HTMLDivElement>(null);
  const convertFromDropdownRef = useRef<HTMLDivElement>(null);
  const pdfToolsDropdownRef = useRef<HTMLDivElement>(null);
  const imageToolsDropdownRef = useRef<HTMLDivElement>(null);

  const handleConvertToEnter = () => {
    if (convertToTimeoutRef.current) clearTimeout(convertToTimeoutRef.current);
    setConvertFromPdfOpen(false);
    setPdfToolsOpen(false);
    setImageToolsOpen(false);
    setHubOpen(false);
    setConvertToPdfOpen(true);
  };
  const handleConvertToLeave = () => {
    convertToTimeoutRef.current = setTimeout(() => setConvertToPdfOpen(false), 220);
  };

  const handleConvertFromEnter = () => {
    if (convertFromTimeoutRef.current) clearTimeout(convertFromTimeoutRef.current);
    setConvertToPdfOpen(false);
    setPdfToolsOpen(false);
    setImageToolsOpen(false);
    setHubOpen(false);
    setConvertFromPdfOpen(true);
  };
  const handleConvertFromLeave = () => {
    convertFromTimeoutRef.current = setTimeout(() => setConvertFromPdfOpen(false), 220);
  };

  const handlePdfToolsEnter = () => {
    if (pdfToolsTimeoutRef.current) clearTimeout(pdfToolsTimeoutRef.current);
    setConvertToPdfOpen(false);
    setConvertFromPdfOpen(false);
    setImageToolsOpen(false);
    setHubOpen(false);
    setPdfToolsOpen(true);
  };
  const handlePdfToolsLeave = () => {
    pdfToolsTimeoutRef.current = setTimeout(() => setPdfToolsOpen(false), 220);
  };

  const handleImageToolsEnter = () => {
    if (imageToolsTimeoutRef.current) clearTimeout(imageToolsTimeoutRef.current);
    setConvertToPdfOpen(false);
    setConvertFromPdfOpen(false);
    setPdfToolsOpen(false);
    setHubOpen(false);
    setImageToolsOpen(true);
  };
  const handleImageToolsLeave = () => {
    imageToolsTimeoutRef.current = setTimeout(() => setImageToolsOpen(false), 220);
  };

  const closeDropdownsExceptHub = () => {
    setConvertToPdfOpen(false);
    setConvertFromPdfOpen(false);
    setPdfToolsOpen(false);
    setImageToolsOpen(false);
    setMobileOpen(false);
  };

  const closeAllDropdowns = () => {
    closeDropdownsExceptHub();
    setHubOpen(false);
  };

  const prevRouteRef = useRef(`${location.pathname}${location.search}`);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      // Do not treat clicks inside any open dropdown portal as an outside click
      if (target instanceof Element && target.closest('[data-dropdown-portal="true"]')) {
        return;
      }
      if (convertToDropdownRef.current && !convertToDropdownRef.current.contains(target)) {
        setConvertToPdfOpen(false);
      }
      if (convertFromDropdownRef.current && !convertFromDropdownRef.current.contains(target)) {
        setConvertFromPdfOpen(false);
      }
      if (pdfToolsDropdownRef.current && !pdfToolsDropdownRef.current.contains(target)) {
        setPdfToolsOpen(false);
      }
      if (imageToolsDropdownRef.current && !imageToolsDropdownRef.current.contains(target)) {
        setImageToolsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close menus on route change (including query param changes), without closing Hub on initial mount/language remount
  useEffect(() => {
    const nextRoute = `${location.pathname}${location.search}`;
    if (prevRouteRef.current !== nextRoute) {
      prevRouteRef.current = nextRoute;
      setMobileOpen(false);
      closeAllDropdowns();
    }
  }, [location.pathname, location.search]);

  const handleHomeOrBrandClick = () => {
    closeAllDropdowns();
    if (location.pathname === '/' && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Do not render navbar on dashboard or standalone auth pages
  if (
    location.pathname.startsWith('/dashboard') ||
    location.pathname === '/login' ||
    location.pathname === '/register'
  ) {
    return null;
  }

  return (
    <nav
      ref={navRef}
      style={bannerHeight > 0 ? { top: `${bannerHeight}px` } : undefined}
      className={`fixed top-0 left-0 right-0 z-[100] transition-[background-color,border-color,box-shadow,height] duration-300 ${
        scrolled
          ? 'bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl border-b border-slate-200/90 dark:border-slate-800/90 shadow-xs h-[54px] lg:h-[60px]'
          : 'bg-white/75 dark:bg-slate-950/75 backdrop-blur-md border-b border-slate-200/50 dark:border-slate-800/50 h-[58px] lg:h-[64px]'
      }`}
    >
      <div className="w-full h-full px-3 sm:px-4 lg:px-5 xl:px-6 flex items-center justify-between gap-2.5 lg:gap-4 xl:gap-6 min-w-0">
        {/* Logo */}
        <Link to="/" onClick={handleHomeOrBrandClick} className="flex items-center gap-2 xl:gap-2.5 group shrink-0">
          <img
            src="/logo.png"
            alt="ConvertXAI Logo"
            width={36}
            height={36}
            fetchPriority="high"
            decoding="async"
            className="w-8 h-8 xl:w-9 xl:h-9 object-contain group-hover:scale-105 transition-transform drop-shadow-sm shrink-0"
          />
          <span className="font-black text-base sm:text-lg lg:text-xl tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            ConvertX<span className="gradient-text">AI</span>
          </span>
        </Link>

        {/* Desktop Navigation Links */}
        <div className="hidden lg:flex items-center gap-0.5 xl:gap-1.5 lg:pl-2 xl:pl-8 text-[13px] xl:text-[15px] font-medium text-slate-600 dark:text-slate-300 shrink-0">
          <Link
            to="/"
            onClick={handleHomeOrBrandClick}
            className={`inline-flex items-center gap-1.5 py-1.5 px-2 xl:px-2.5 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              location.pathname === '/'
                ? 'text-brand-700 dark:text-brand-400 bg-brand-50 dark:bg-brand-950/60 font-semibold'
                : 'hover:text-brand-600 dark:hover:text-brand-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/80'
            }`}
          >
            {t('nav.home', 'Home')}
          </Link>

          {/* 1. Convert to PDF Dropdown */}
          <ConvertToPdfDropdown
            isOpen={convertToPdfOpen}
            onToggle={() => {
              setConvertFromPdfOpen(false);
              setPdfToolsOpen(false);
              setImageToolsOpen(false);
              setConvertToPdfOpen(!convertToPdfOpen);
            }}
            onClose={() => setConvertToPdfOpen(false)}
            onMouseEnter={handleConvertToEnter}
            onMouseLeave={handleConvertToLeave}
            dropdownRef={convertToDropdownRef}
            currentPath={location.pathname}
            currentSearch={location.search}
          />

          {/* 2. Convert from PDF Dropdown */}
          <ConvertFromPdfDropdown
            isOpen={convertFromPdfOpen}
            onToggle={() => {
              setConvertToPdfOpen(false);
              setPdfToolsOpen(false);
              setImageToolsOpen(false);
              setConvertFromPdfOpen(!convertFromPdfOpen);
            }}
            onClose={() => setConvertFromPdfOpen(false)}
            onMouseEnter={handleConvertFromEnter}
            onMouseLeave={handleConvertFromLeave}
            dropdownRef={convertFromDropdownRef}
            currentPath={location.pathname}
            currentSearch={location.search}
          />

          {/* 3. PDF Studio Mega Menu */}
          <PdfStudioDropdown
            isOpen={pdfToolsOpen}
            onToggle={() => {
              setConvertToPdfOpen(false);
              setConvertFromPdfOpen(false);
              setImageToolsOpen(false);
              setPdfToolsOpen(!pdfToolsOpen);
            }}
            onClose={() => setPdfToolsOpen(false)}
            onMouseEnter={handlePdfToolsEnter}
            onMouseLeave={handlePdfToolsLeave}
            dropdownRef={pdfToolsDropdownRef}
            currentPath={location.pathname}
          />

          {/* 4. Image Converter Mega Menu */}
          <ImageToolsDropdown
            isOpen={imageToolsOpen}
            onToggle={() => {
              setConvertToPdfOpen(false);
              setConvertFromPdfOpen(false);
              setPdfToolsOpen(false);
              setImageToolsOpen(!imageToolsOpen);
            }}
            onClose={() => setImageToolsOpen(false)}
            onMouseEnter={handleImageToolsEnter}
            onMouseLeave={handleImageToolsLeave}
            dropdownRef={imageToolsDropdownRef}
            currentPath={location.pathname}
          />
        </div>

        {/* Right CTA Actions */}
        <div className="hidden lg:flex items-center gap-2 xl:gap-3 shrink-0">
          {/* Workspace Hub Symbol & Controls at Navbar */}
          <WorkspaceHubNavButton
            triggerId="workspace-hub-trigger"
            onMouseEnter={closeDropdownsExceptHub}
          />
          <NotificationCenter />

          {isAuthenticated ? (
            <div className="flex items-center gap-2 xl:gap-2.5 pl-0.5">
              {isAdmin && (
                <Link
                  to="/admin"
                  id="navbar-admin-link"
                  aria-label="Admin Panel"
                  className="inline-flex items-center gap-1.5 text-[13px] xl:text-[14px] font-bold py-1.5 xl:py-2 px-3 xl:px-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200/90 dark:border-amber-800 transition-colors min-h-[38px] lg:min-h-[40px] whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>{t('nav.admin', 'Admin')}</span>
                </Link>
              )}
              <Link
                to="/dashboard"
                className="btn-primary flex items-center gap-2 text-[13px] xl:text-[15px] py-1.5 xl:py-2 px-3.5 xl:px-4.5 shadow-md shadow-brand-500/20 relative group min-h-[38px] lg:min-h-[40px] whitespace-nowrap"
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <span>{t('nav.dashboard', 'Dashboard')}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Logout"
                aria-label="Logout"
                className="w-9 h-9 lg:w-10 lg:h-10 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 rounded-xl border border-slate-200/70 dark:border-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-[18px] h-[18px]" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 xl:gap-2.5 pl-0.5">
              <Link
                to="/register"
                className="inline-flex items-center justify-center text-[13px] xl:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-brand-600 dark:hover:text-brand-400 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-brand-300 dark:hover:border-brand-500 px-3 xl:px-3.5 py-1.5 xl:py-2 rounded-xl shadow-xs transition-all duration-200 whitespace-nowrap min-h-[38px] lg:min-h-[40px]"
              >
                {t('common.register', 'Sign Up')}
              </Link>
              <Link
                to="/login"
                className="btn-primary inline-flex items-center justify-center text-[13px] xl:text-sm font-bold py-1.5 xl:py-2 px-3.5 xl:px-4.5 shadow-md shadow-brand-500/20 whitespace-nowrap min-h-[38px] lg:min-h-[40px]"
              >
                {t('common.login', 'Login')}
              </Link>
            </div>
          )}
        </div>

        {/* Mobile menu trigger, Notification Bell & Workspace Hub */}
        <div className="lg:hidden flex items-center gap-1.5 sm:gap-2">
          <NotificationCenter />
          <WorkspaceHubNavButton
            compact
            triggerId="workspace-hub-trigger-mobile"
            onMouseEnter={closeDropdownsExceptHub}
          />
          <button
            type="button"
            className="flex items-center justify-center w-9 h-9 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            onClick={() => {
              setHubOpen(false);
              setMobileOpen((prev) => !prev);
            }}
            aria-label="Toggle Menu"
            aria-expanded={mobileOpen}
            id="mobile-menu-btn"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <NavMobileDrawer
        isOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        isAuthenticated={isAuthenticated}
        isAdmin={isAdmin}
        onLogout={handleLogout}
        topOffset={navHeight + bannerHeight}
      />
    </nav>
  );
};

export default Navbar;
