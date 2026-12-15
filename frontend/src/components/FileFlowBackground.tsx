import React from 'react';
import { useThemeStore } from '@/store/themeStore';

/**
 * ConvertXAI — Pristine Ambient Canvas Background
 * Supports 5 interactive visual wallpaper / ambiance styles:
 * - default: Micro-dot matrix + gentle centered wash
 * - aurora: Luminous Northern Lights animated mesh
 * - cyber: Cyberpunk high-tech digital grid
 * - mesh: Colorful blended fluid spheres
 * - minimal: Pure clean porcelain/obsidian solid
 */
export const FileFlowBackground: React.FC = () => {
  const bgStyle = useThemeStore((s) => s.bgStyle);

  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden -z-10 select-none bg-[#FFFDFD] dark:bg-[#050307] transition-colors duration-500"
      aria-hidden="true"
    >
      {/* 1. Default Style: Balanced Light Crimson Perimeter Shade Across All Pages */}
      {bgStyle === 'default' && (
        <>
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(239,68,68,0.02)_0%,rgba(254,226,226,0.028)_35%,rgba(255,253,253,0)_70%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(239,68,68,0.035)_0%,rgba(127,29,29,0.018)_40%,rgba(5,3,7,0)_72%)] pointer-events-none transition-all duration-300" />
          <div className="absolute -top-32 -left-32 w-[360px] sm:w-[500px] h-[360px] sm:h-[500px] rounded-full bg-brand-500/[0.02] dark:bg-brand-600/[0.035] blur-3xl pointer-events-none" />
          <div className="absolute top-[28%] -right-28 w-[340px] sm:w-[480px] h-[340px] sm:h-[480px] rounded-full bg-rose-500/[0.018] dark:bg-rose-600/[0.03] blur-3xl pointer-events-none" />
          <div className="absolute -bottom-32 -left-24 w-[400px] sm:w-[540px] h-[320px] sm:h-[400px] rounded-full bg-brand-500/[0.018] dark:bg-brand-600/[0.035] blur-3xl pointer-events-none" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_62%,rgba(254,226,226,0.05)_100%)] dark:bg-[radial-gradient(ellipse_at_center,transparent_62%,rgba(127,29,29,0.04)_100%)] pointer-events-none" />
          <div
            className="absolute inset-0 bg-[radial-gradient(rgba(220,38,38,0.025)_1px,transparent_1px)] dark:bg-[radial-gradient(rgba(255,255,255,0.04)_1px,transparent_1px)] [background-size:24px_24px] transition-all duration-300"
            style={{
              maskImage: 'linear-gradient(to bottom, black 30%, rgba(0,0,0,0.4) 75%, rgba(0,0,0,0.18) 100%)',
              WebkitMaskImage: 'linear-gradient(to bottom, black 30%, rgba(0,0,0,0.4) 75%, rgba(0,0,0,0.18) 100%)',
            }}
          />
        </>
      )}

      {/* 2. Cosmic Aurora Style: Northern Lights Waves */}
      {bgStyle === 'aurora' && (
        <>
          <div className="absolute -top-32 -left-32 w-[600px] h-[600px] rounded-full bg-emerald-500/15 dark:bg-emerald-500/20 blur-3xl animate-pulse-slow" />
          <div className="absolute top-10 right-0 w-[700px] h-[500px] rounded-full bg-cyan-500/15 dark:bg-cyan-500/20 blur-3xl animate-float" />
          <div className="absolute top-1/3 left-1/3 w-[800px] h-[500px] rounded-full bg-indigo-500/10 dark:bg-indigo-500/20 blur-3xl" />
          <div
            className="absolute inset-0 bg-[radial-gradient(rgba(16,185,129,0.15)_1px,transparent_1px)] dark:bg-[radial-gradient(rgba(6,182,212,0.1)_1px,transparent_1px)] [background-size:32px_32px]"
            style={{
              maskImage: 'linear-gradient(to bottom, black 30%, transparent 100%)',
              WebkitMaskImage: 'linear-gradient(to bottom, black 30%, transparent 100%)',
            }}
          />
        </>
      )}

      {/* 3. Cyber Matrix Style: High-Tech Digital Grid */}
      {bgStyle === 'cyber' && (
        <>
          <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(239,68,68,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(99,102,241,0.035)_1px,transparent_1px)] dark:bg-[linear-gradient(to_right,rgba(239,68,68,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(99,102,241,0.06)_1px,transparent_1px)] [background-size:40px_40px]" />
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-[350px] bg-gradient-to-b from-brand-500/[0.04] via-indigo-500/[0.03] to-transparent blur-2xl" />
        </>
      )}

      {/* 4. Fluid Mesh Style: Soft Colorful Spheres */}
      {bgStyle === 'mesh' && (
        <>
          <div className="absolute top-12 left-1/4 w-[500px] h-[500px] rounded-full bg-rose-400/[0.06] dark:bg-rose-500/[0.08] blur-3xl animate-float" />
          <div className="absolute top-24 right-1/4 w-[550px] h-[550px] rounded-full bg-violet-400/10 dark:bg-violet-600/10 blur-3xl animate-pulse-slow" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 w-[650px] h-[400px] rounded-full bg-rose-400/[0.05] dark:bg-rose-500/[0.06] blur-3xl" />
        </>
      )}

      {/* 5. Minimal Style: Pure Crisp Canvas */}
      {bgStyle === 'minimal' && (
        <div className="absolute inset-0 bg-[#F8FAFC] dark:bg-[#020617]" />
      )}
    </div>
  );
};

export default FileFlowBackground;
