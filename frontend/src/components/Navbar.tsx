import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Zap, ArrowRight, X, Menu, LogOut } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';

import { ConvertToPdfDropdown } from './navbar/ConvertToPdfDropdown';
import { ConvertFromPdfDropdown } from './navbar/ConvertFromPdfDropdown';
import { PdfStudioDropdown } from './navbar/PdfStudioDropdown';
import { ImageToolsDropdown } from './navbar/ImageToolsDropdown';
import { NavMobileDrawer } from './navbar/NavMobileDrawer';

export const Navbar: React.FC = () => {
  const { isAuthenticated, logout } = useAuthStore();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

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
    setImageToolsOpen(true);
  };
  const handleImageToolsLeave = () => {
    imageToolsTimeoutRef.current = setTimeout(() => setImageToolsOpen(false), 220);
  };

  const closeAllDropdowns = () => {
    setConvertToPdfOpen(false);
    setConvertFromPdfOpen(false);
    setPdfToolsOpen(false);
    setImageToolsOpen(false);
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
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

  // Close menus on route change
  useEffect(() => {
    setMobileOpen(false);
    closeAllDropdowns();
  }, [location.pathname]);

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
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 overflow-x-hidden ${
        scrolled
          ? 'bg-white/90 backdrop-blur-xl border-b border-slate-200/80 shadow-xs py-2.5 sm:py-3'
          : 'bg-white/60 backdrop-blur-md border-b border-slate-200/40 py-3 sm:py-3.5 md:py-4'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 flex items-center justify-between min-w-0">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-glow group-hover:scale-105 transition-transform">
            <Zap className="w-5 h-5 text-white" fill="white" />
          </div>
          <span className="font-black text-xl tracking-tight text-slate-900">
            DocuFlow <span className="gradient-text">AI</span>
          </span>
        </Link>

        {/* Desktop Navigation Links */}
        <div className="hidden md:flex items-center gap-2 lg:gap-3 xl:gap-4 text-sm font-medium text-slate-600">
          <Link
            to="/"
            className={`inline-flex items-center gap-1.5 py-1 px-2.5 rounded-lg transition-colors ${
              location.pathname === '/'
                ? 'text-blue-600 bg-blue-50 font-semibold'
                : 'hover:text-blue-600 hover:bg-slate-100/80'
            }`}
          >
            Home
          </Link>
          <Link
            to="/tools"
            className={`inline-flex items-center gap-1.5 py-1 px-2.5 rounded-lg transition-colors ${
              location.pathname === '/tools'
                ? 'text-blue-600 bg-blue-50 font-semibold'
                : 'hover:text-blue-600 hover:bg-slate-100/80'
            }`}
          >
            All Tools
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
        <div className="hidden md:flex items-center gap-3">
          {isAuthenticated ? (
            <div className="flex items-center gap-3">
              <Link
                to="/dashboard"
                className="btn-primary flex items-center gap-2 text-sm py-2 px-4 shadow-md shadow-brand-500/20 relative group"
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <span>Dashboard</span>
              </Link>
              <button
                onClick={() => logout()}
                title="Logout"
                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Link to="/about" className="btn-ghost text-sm py-2 px-3">
                About Us
              </Link>
              <Link
                to="/register"
                className="btn-primary flex items-center gap-2 text-sm py-2 px-4 shadow-md shadow-brand-500/20"
              >
                <span>Get Started</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>

        {/* Mobile menu trigger */}
        <button
          className="md:hidden flex items-center justify-center w-10 h-10 text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle Menu"
          aria-expanded={mobileOpen}
          id="mobile-menu-btn"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      <NavMobileDrawer
        isOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        isAuthenticated={isAuthenticated}
        onLogout={logout}
      />
    </nav>
  );
};

export default Navbar;
