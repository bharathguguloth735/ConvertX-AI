/**
 * ConvertXAI — Modern Skeleton Loader Suite
 * Prevents Cumulative Layout Shift (CLS) and delivers high-end Adobe-grade
 * branded preloading across initial page loads, route transitions, and low-connection states.
 */
import React, { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { Wifi } from 'lucide-react';

// ─── Base Shimmer Primitive ───────────────────────────────────────────────────

interface SkeletonProps {
  className?: string;
  style?: React.CSSProperties;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className, style }) => (
  <div
    style={style}
    className={clsx(
      'relative overflow-hidden rounded-md bg-slate-200/90 dark:bg-slate-800/80',
      'after:absolute after:inset-0 after:-translate-x-full after:animate-[shimmer_1.8s_infinite] after:bg-gradient-to-r after:from-transparent after:via-white/30 dark:after:via-white/5 after:to-transparent',
      className,
    )}
    aria-hidden="true"
  />
);

// ─── Adobe-Grade ConvertX AI Branded Page Skeleton ────────────────────────────
// Used during initial connection, route transitions, and low-network conditions

export const ConvertXPageSkeleton: React.FC = () => {
  const [slowConnection, setSlowConnection] = useState(false);

  useEffect(() => {
    // Detect slow connection via Network Information API if available
    const nav = navigator as any;
    if (nav.connection) {
      const type = nav.connection.effectiveType;
      if (type === '2g' || type === 'slow-2g' || type === '3g') {
        setSlowConnection(true);
      }
    }

    // Fallback: If loading takes longer than 2s, display low connection helper
    const timer = setTimeout(() => {
      setSlowConnection(true);
    }, 2000);

    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      className="min-h-screen bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 transition-colors duration-200 overflow-x-hidden"
      role="status"
      aria-label="Loading ConvertX AI workspace..."
    >
      {/* ─── Top Navbar Skeleton ─── */}
      <header className="sticky top-0 z-40 w-full h-16 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-[#090d16]/80 backdrop-blur-xl px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt="ConvertXAI Logo"
            className="w-9 h-9 object-contain drop-shadow-xs animate-pulse"
          />
          <span className="font-black text-xl tracking-tight text-slate-900 dark:text-white">
            ConvertX<span className="gradient-text">AI</span>
          </span>
        </div>
        <div className="hidden md:flex items-center gap-4">
          <div className="h-4 w-20 rounded-md bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-4 w-24 rounded-md bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-4 w-20 rounded-md bg-slate-200 dark:bg-slate-800 animate-pulse" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-9 w-24 rounded-xl bg-brand-600/30 dark:bg-brand-500/20 border border-brand-500/40 animate-pulse" />
        </div>
      </header>

      {/* ─── Low Connection Alert Pill ─── */}
      {slowConnection && (
        <div className="max-w-md mx-auto mt-3 px-4 animate-fade-in">
          <div className="flex items-center justify-center gap-2 py-1.5 px-3 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs font-semibold shadow-xs text-center">
            <Wifi className="w-3.5 h-3.5 animate-pulse" />
            <span>Low connection detected — optimizing workspace modules…</span>
          </div>
        </div>
      )}

      {/* ─── Main Hero Banner Skeleton (Adobe Inspired with ConvertX Brand Colors) ─── */}
      <main className="max-w-6xl mx-auto px-3 sm:px-6 pt-6 sm:pt-8 pb-16 space-y-6 sm:space-y-8">
        
        {/* Featured Gradient Card (ConvertX Crimson) */}
        <div className="relative overflow-hidden rounded-3xl p-5 sm:p-8 bg-gradient-to-br from-brand-600 via-brand-700 to-brand-950 dark:from-brand-950 dark:via-rose-950 dark:to-slate-950 border border-brand-500/30 dark:border-brand-500/20 shadow-2xl shadow-brand-500/10">
          {/* Subtle Ambient Glow */}
          <div className="absolute -top-12 -left-12 w-48 h-48 rounded-full bg-brand-400/15 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-12 -right-12 w-48 h-48 rounded-full bg-rose-400/15 blur-3xl pointer-events-none" />

          {/* Centered Title Placeholder */}
          <div className="text-center space-y-2 mb-6">
            <div className="h-4 w-40 sm:w-48 mx-auto rounded-full bg-white/30 dark:bg-white/20 animate-pulse" />
            <div className="h-8 sm:h-10 w-3/4 sm:w-3/5 mx-auto rounded-2xl bg-white/40 dark:bg-white/25 animate-pulse" />
            <div className="h-3.5 sm:h-4 w-4/5 sm:w-2/3 mx-auto rounded-full bg-white/25 dark:bg-white/15 animate-pulse" />
          </div>

          {/* Big Featured Action / Dropzone Placeholder Card with Project Logo */}
          <div className="w-full h-40 sm:h-52 rounded-2xl bg-black/20 dark:bg-black/40 backdrop-blur-md border border-white/15 flex flex-col items-center justify-center gap-3 p-4">
            <img
              src="/logo.png"
              alt="ConvertXAI Logo"
              className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow-lg animate-pulse"
            />
            <div className="h-3.5 w-44 rounded-full bg-white/30 dark:bg-white/15 animate-pulse" />
            <div className="h-2.5 w-28 rounded-full bg-white/20 dark:bg-white/10 animate-pulse" />
          </div>
        </div>

        {/* ─── Fast Tools Row (5 Rounded Square Tool Capsules) ─── */}
        <div className="space-y-3">
          <div className="h-3.5 w-32 rounded-md bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="grid grid-cols-5 gap-2 sm:gap-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="flex flex-col items-center justify-center p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-2"
              >
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-slate-200/90 dark:bg-slate-800 animate-pulse" />
                <div className="h-2.5 w-12 rounded-full bg-slate-200 dark:bg-slate-800 animate-pulse" />
              </div>
            ))}
          </div>
        </div>

        {/* ─── Search & Category Pill Strip Skeleton ─── */}
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3">
          <div className="h-3 w-44 rounded-md bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="flex items-center gap-2 overflow-hidden">
            <div className="h-8 w-20 rounded-xl bg-brand-600/30 border border-brand-500/40 flex-shrink-0 animate-pulse" />
            <div className="h-8 w-18 rounded-xl bg-slate-200 dark:bg-slate-800 flex-shrink-0 animate-pulse" />
            <div className="h-8 w-22 rounded-xl bg-slate-200 dark:bg-slate-800 flex-shrink-0 animate-pulse" />
            <div className="h-8 w-18 rounded-xl bg-slate-200 dark:bg-slate-800 flex-shrink-0 animate-pulse" />
            <div className="h-8 w-20 rounded-xl bg-slate-200 dark:bg-slate-800 flex-shrink-0 animate-pulse" />
          </div>
          <div className="h-10 w-full rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 animate-pulse" />
        </div>

        {/* ─── Tool Cards Grid Skeleton (8 Cards Filling All Columns Edge-to-Edge) ─── */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <ToolCardSkeleton key={i} />
          ))}
        </div>
      </main>

      <span className="sr-only">Loading ConvertX AI, please wait…</span>
    </div>
  );
};

// ─── Tool Card Skeleton ───────────────────────────────────────────────────────
// Matches the shape of a landing page / catalog tool card in both Light & Dark modes

export const ToolCardSkeleton: React.FC = () => (
  <div
    className="tool-card p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between h-full"
    aria-hidden="true"
  >
    {/* Header: icon + badge placeholder */}
    <div className="flex items-center justify-between gap-2 mb-2 sm:mb-2.5">
      <Skeleton className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl" />
      <Skeleton className="w-8 h-4 rounded-md" />
    </div>

    {/* Body */}
    <div className="flex-1 min-w-0 mb-2.5 sm:mb-3 space-y-1.5">
      <Skeleton className="h-3 w-16" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-3 w-4/5" />
      <Skeleton className="h-3 w-3/5" />
    </div>

    {/* Footer */}
    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
      <Skeleton className="h-4 w-12 rounded-md" />
      <Skeleton className="h-4 w-10 rounded-md" />
    </div>
  </div>
);

// ─── Tool Card Grid Skeleton ──────────────────────────────────────────────────

interface ToolGridSkeletonProps {
  count?: number;
}

export const ToolGridSkeleton: React.FC<ToolGridSkeletonProps> = ({ count = 12 }) => (
  <div className="tools-display-grid" aria-label="Loading tools…" role="status">
    {Array.from({ length: count }).map((_, i) => (
      <ToolCardSkeleton key={i} />
    ))}
    <span className="sr-only">Loading tools, please wait…</span>
  </div>
);

// ─── AI Response Skeleton ─────────────────────────────────────────────────────

export const AIResponseSkeleton: React.FC = () => (
  <div
    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-5 space-y-3 shadow-xs"
    role="status"
    aria-label="AI is generating a response…"
  >
    <div className="flex items-center gap-2 mb-1">
      <Skeleton className="w-6 h-6 rounded-full" />
      <Skeleton className="h-4 w-20" />
    </div>
    <div className="space-y-2">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4 w-4/5" />
    </div>
    <div className="space-y-2">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-10/12" />
      <Skeleton className="h-4 w-3/4" />
    </div>
    <Skeleton className="h-4 w-2/3" />
    <span className="sr-only">AI is generating a response, please wait…</span>
  </div>
);

// ─── Dashboard Stats Skeleton ─────────────────────────────────────────────────

export const StatCardSkeleton: React.FC = () => (
  <div
    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 shadow-xs"
    aria-hidden="true"
  >
    <div className="flex items-center gap-3 mb-3">
      <Skeleton className="w-10 h-10 rounded-xl" />
      <div className="flex-1 space-y-1.5">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-6 w-16" />
      </div>
    </div>
    <Skeleton className="h-3 w-full" />
    <Skeleton className="h-3 w-3/4 mt-1" />
  </div>
);

export const DashboardStatsSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="grid grid-cols-2 md:grid-cols-4 gap-4" role="status" aria-label="Loading stats…">
    {Array.from({ length: count }).map((_, i) => (
      <StatCardSkeleton key={i} />
    ))}
    <span className="sr-only">Loading dashboard statistics…</span>
  </div>
);

// ─── File List Skeleton ───────────────────────────────────────────────────────

export const FileRowSkeleton: React.FC = () => (
  <div
    className="flex items-center gap-3 p-3 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900"
    aria-hidden="true"
  >
    <Skeleton className="w-8 h-8 rounded-lg flex-shrink-0" />
    <div className="flex-1 space-y-1.5 min-w-0">
      <Skeleton className="h-4 w-48 max-w-full" />
      <Skeleton className="h-3 w-24" />
    </div>
    <Skeleton className="h-8 w-20 rounded-lg flex-shrink-0" />
  </div>
);

export const FileListSkeleton: React.FC<{ count?: number }> = ({ count = 5 }) => (
  <div className="space-y-2" role="status" aria-label="Loading files…">
    {Array.from({ length: count }).map((_, i) => (
      <FileRowSkeleton key={i} />
    ))}
    <span className="sr-only">Loading file list…</span>
  </div>
);
