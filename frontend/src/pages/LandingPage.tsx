import React, { useState, useMemo, memo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  FileText, Brain,
  ArrowRight, Search, X, RotateCcw, ChevronDown, Zap, ShieldCheck, Flame,
  Camera, Layers, Minimize2, Share2, GraduationCap, Video, Rocket,
  LockKeyhole, Hourglass, UserCheck, BadgeCheck, Languages, Target,
} from 'lucide-react';
import {
  TOOL_CATEGORIES,
  ALL_TOOLS,
  filterTools,
  getTranslatedTool,
  getTranslatedCategoryLabel,
} from '@/utils/tools';
import { ToolCard } from '@/types';
import { useMaintenanceStore } from '@/store/maintenanceStore';
import SeoHead from '@/components/SeoHead';

// Curated top 16 diverse tools shown by default on the landing page (excluding items already in Fast Tools At Your Fingertips)
const TOP_16_TOOL_IDS = [
  'pdf-split',               // Split PDF (PDF)
  'word-to-pdf',             // WORD to PDF (Document)
  'pdf-to-word',             // PDF to WORD (PDF)
  'pdf-to-excel',            // PDF to EXCEL (PDF)
  'ocr-pdf',                 // OCR PDF & Image (PDF)
  'pdf-edit',                // Edit PDF (PDF)
  'pdf-protect',             // Protect PDF (PDF)
  'pdf-unlock',              // Unlock PDF (PDF)
  'image-convert',           // Image Converter (Image)
  'image-compress',          // Compress Image (Image)
  'ai-analyzer',             // AI Document Analyser (AI)
  'resume-ai',               // Resume AI (AI)
  'invoice-ai',              // Invoice AI (AI)
  'audio-merge',             // Audio Merger (Audio)
  'video-to-gif',            // Video to GIF (Video)
  'batch-converter',         // Batch File Converter (PDF/Batch)
];

// ─── Memoized Tool Card — prevents re-render on category/search state changes ──
const ToolCardItem = memo(function ToolCardItem({
  tool,
  index,
  onClick,
}: {
  tool: ToolCard;
  index: number;
  onClick: (route: string) => void;
}) {
  const { t } = useTranslation();
  const isMaintenance = useMaintenanceStore((s) => s.isToolInMaintenance(tool.id));
  const isEnabled = useMaintenanceStore((s) => s.isToolEnabled(tool.id));

  return (
    <motion.div
      key={tool.id}
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.015, 0.3) }}
      className="tool-card group cursor-pointer p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-brand-500/50 dark:hover:border-brand-500/50 hover:shadow-md shadow-xs transition-all flex flex-col justify-between h-full"
      onClick={() => onClick(tool.route)}
    >
      {/* Card Header: Icon on Left, Status / New Badge on Right */}
      <div className="flex items-center justify-between gap-2 mb-2 sm:mb-2.5">
        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-xl sm:text-2xl flex-shrink-0 border border-slate-100 dark:border-slate-700 shadow-2xs group-hover:scale-105 transition-transform">
          {tool.icon}
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {isMaintenance ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md text-amber-700 bg-amber-100 border border-amber-200">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              {t('common.maintenance', 'Maintenance')}
            </span>
          ) : !isEnabled ? (
            <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-md text-slate-600 bg-slate-100 border border-slate-200">
              {t('common.disabled', 'Unavailable')}
            </span>
          ) : tool.isNew ? (
            <span className="badge badge-info text-[10px] font-bold px-1.5 py-0.5 uppercase tracking-wider rounded-md">
              {t('common.new', 'New')}
            </span>
          ) : null}
        </div>
      </div>

      {/* Card Body */}
      <div className="flex-1 min-w-0 mb-2.5 sm:mb-3">
        <div className="text-[10px] sm:text-[11px] font-semibold text-brand-600 sm:text-slate-500 dark:text-brand-400 dark:sm:text-slate-400 uppercase tracking-wider mb-1 capitalize truncate">
          {tool.translatedCategory || tool.category}
        </div>
        <h3 className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm leading-snug group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors line-clamp-2 break-normal mb-1 sm:mb-1.5">
          {tool.title}
        </h3>
        <p className="text-slate-600 dark:text-slate-300 text-[11px] sm:text-xs line-clamp-2 leading-relaxed font-normal">
          {tool.description}
        </p>
      </div>

      {/* Card Footer */}
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-2 sm:pt-2.5 border-t border-slate-100 dark:border-slate-800 mt-auto">
        <span className="font-mono uppercase text-[10px] tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 font-semibold">
          {tool.acceptedFormats[0] || 'any'}
        </span>
        <span className="text-brand-600 dark:text-brand-400 font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform text-xs">
          {t('common.open', 'Open')} <ArrowRight className="w-3 h-3" />
        </span>
      </div>
    </motion.div>
  );
});

// ─── Main Unified Hero & Tools Section ────────────────────────────────────────

const HeroAndToolsSection: React.FC = () => {
  const { t } = useTranslation();
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  // Memoized navigate handler — stable reference for ToolCardItem memo
  const handleToolClick = useCallback((route: string) => {
    navigate(route, { state: { from: '/' } });
  }, [navigate]);

  const currentCategory = useMemo(() => {
    return TOOL_CATEGORIES.find((c) => c.id === activeCategory) || TOOL_CATEGORIES[0];
  }, [activeCategory]);

  const filteredTools = useMemo(() => {
    return filterTools(activeCategory, searchQuery);
  }, [activeCategory, searchQuery]);

  const translatedFilteredTools = useMemo(() => {
    return filteredTools.map((tool) => getTranslatedTool(tool, t));
  }, [filteredTools, t]);

  const isCuratedView = activeCategory === 'all' && !searchQuery.trim();

  const toolsToDisplay = useMemo(() => {
    // Show filtered tools when a user searches or picks a category;
    // otherwise show curated top 16 diverse tools on both PC and mobile
    if (!isCuratedView) {
      return translatedFilteredTools;
    }

    const topTools: ToolCard[] = [];
    const toolMap = new Map(ALL_TOOLS.map((toolItem) => [toolItem.id, getTranslatedTool(toolItem, t)]));

    for (const id of TOP_16_TOOL_IDS) {
      const found = toolMap.get(id);
      if (found) topTools.push(found);
    }

    if (topTools.length < 16) {
      for (const tItem of ALL_TOOLS) {
        if (!topTools.some((existing) => existing.id === tItem.id)) {
          topTools.push(getTranslatedTool(tItem, t));
          if (topTools.length >= 16) break;
        }
      }
    }
    return topTools;
  }, [isCuratedView, translatedFilteredTools, t]);

  const heroTitlePrefix = t('landing.heroTitlePrefix', 'The All-in-One AI\u00A0Workspace');
  const heroTitleTo = t('landing.heroTitleTo', 'to');
  const heroTitleGradient = t('landing.heroTitleGradient', 'Convert, Edit & Perfect');
  const heroTitleSuffix = t('landing.heroTitleSuffix', 'Any File');
  const isDefaultHeroPrefix =
    heroTitlePrefix === 'The All-in-One AI Workspace' ||
    heroTitlePrefix === 'The All-in-One AI\u00A0Workspace';

  return (
    <section className="relative pt-[66px] sm:pt-[76px] md:pt-[84px] pb-4 sm:pb-5 overflow-x-hidden hero-pattern">
      <SeoHead
        canonicalPath="/"
        title="ConvertXAI - Convert • Edit • Cut • Compress • Understand"
        description="ConvertXAI is the free all-in-one AI workspace to convert, merge, split, compress, edit, OCR, and analyze PDF, Word, image, audio, and video files."
        keywords="ConvertXAI, free online file converter, PDF to Word, merge PDF, compress PDF, OCR, AI document analyzer, image converter, video compressor"
      />
      <div className="hero-glow w-64 sm:w-80 h-64 sm:h-80 bg-brand-500/[0.02] top-16 left-1/4 -translate-x-1/2" />
      <div className="hero-glow w-56 sm:w-72 h-56 sm:h-72 bg-brand-500/[0.016] top-32 right-1/4 translate-x-1/2" />

      <div className="relative max-w-7xl mx-auto px-3 sm:px-4 md:px-6">
        {/* Centered Hero Header */}
        <div className="max-w-6xl -mx-1 sm:mx-auto text-center mb-3 sm:mb-4">
          <h1 className="hero-title font-black tracking-[-0.03em] sm:tracking-tight text-slate-900 dark:text-white mb-1.5 sm:mb-2">
            <span
              className={
                isDefaultHeroPrefix
                  ? 'block whitespace-nowrap'
                  : 'inline-block whitespace-normal sm:whitespace-nowrap'
              }
            >
              <span className="text-slate-900 dark:text-white">{heroTitlePrefix}</span>
            </span>{' '}
            <span
              className={
                isDefaultHeroPrefix
                  ? 'block whitespace-nowrap'
                  : 'inline-block whitespace-normal sm:whitespace-nowrap'
              }
            >
              {heroTitleTo ? (
                <span className="text-slate-900 dark:text-white">{heroTitleTo}&nbsp;</span>
              ) : null}
              <span className="gradient-text">{heroTitleGradient}</span>{' '}
              <span className="text-slate-900 dark:text-white">{heroTitleSuffix}</span>
            </span>
          </h1>

          <p className="text-slate-600 dark:text-slate-300 text-xs min-[360px]:text-[13px] sm:text-base md:text-lg max-w-md sm:max-w-2xl md:max-w-4xl mx-auto font-normal leading-snug [text-wrap:balance]">
            {t('landing.heroSubtitle', 'Seamlessly merge, compress, sign & AI-analyze PDFs, images, audio & video — fast, free & private.')}
          </p>
        </div>

        {/* ─── Responsive Quick Launch Studio Deck (Appears for PC and Mobile) ─── */}
        <motion.div
          id="quick-studio-deck"
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="mb-4 lg:mb-6 max-w-xl lg:max-w-5xl xl:max-w-6xl mx-auto px-0.5 sm:px-0"
        >
          {/* Main Creative Studio Card — White Theme */}
          <div className="relative overflow-hidden rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-2.5 sm:p-4 lg:p-5 shadow-xs">
            {/* Compact Centered Header */}
            <div className="relative text-center mb-2.5 sm:mb-3.5">
              <h2 className="text-sm sm:text-base lg:text-lg font-black tracking-tight text-slate-900 dark:text-white inline-flex items-center justify-center gap-1.5">
                <span>{t('landing.fastToolsTitle', 'Fast Tools At Your Fingertips')}</span>
                <Rocket className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-brand-600 dark:text-brand-400 fill-brand-500/15 inline flex-shrink-0" aria-hidden="true" />
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 sm:mt-1 max-w-2xl mx-auto leading-snug">
                {t('landing.fastToolsSubtitle', 'Launch your most-used PDF, AI, image, and media workflows in one click — no setup required.')}
              </p>
            </div>

            {/* ─── 2-Column Responsive Deck Grid (Side by side on PC, stacked on mobile) ─── */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 sm:gap-3 lg:gap-4 mb-2 sm:mb-2.5">
              {/* SECTION 1: DOCUMENT ESSENTIALS */}
              <div className="relative bg-slate-50/80 dark:bg-slate-800/60 p-2 sm:p-3 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 shadow-2xs flex flex-col justify-between">
                <div className="flex items-center justify-between mb-1.5 sm:mb-2 px-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-lg bg-slate-900 dark:bg-slate-700 text-white flex items-center justify-center shadow-xs">
                      <Layers className="w-3.5 h-3.5 text-white" />
                    </span>
                    <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tracking-tight">
                      {t('landing.docEssentials', 'Document Essentials')}
                    </h3>
                  </div>
                  <span className="text-[10px] sm:text-[11px] text-slate-600 dark:text-slate-300 font-semibold bg-white dark:bg-slate-800 px-2 sm:px-2.5 py-0.5 rounded-full border border-slate-200/90 dark:border-slate-700 shadow-2xs">
                    {t('landing.quickPdfAi', 'Quick PDF & AI')}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1 sm:gap-2">
                  {/* Action 1: Scan to PDF — directly launches camera */}
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => navigate('/tools/pdf/scan', { state: { autoCamera: true, from: '/' } })}
                    className="flex flex-col items-center justify-center px-0.5 py-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-700/80 active:bg-brand-50 dark:active:bg-slate-700 border border-slate-200/90 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 shadow-2xs transition-all text-center group cursor-pointer min-w-0"
                  >
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-brand-600 to-brand-500 text-white flex items-center justify-center mb-1 shadow-xs group-hover:scale-105 transition-transform flex-shrink-0">
                      <Camera className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                    </div>
                    <span className="text-[9.5px] sm:text-xs tracking-[-0.02em] sm:tracking-normal font-bold text-slate-900 dark:text-white leading-tight truncate w-full">{t('landing.scanDoc', 'Scan Doc')}</span>
                    <span className="text-[8.5px] sm:text-[10px] tracking-tight sm:tracking-normal text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate w-full">{t('landing.camera', 'Camera')}</span>
                  </motion.button>

                  {/* Action 2: Merge PDF */}
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => navigate('/tools/pdf/merge', { state: { from: '/' } })}
                    className="flex flex-col items-center justify-center px-0.5 py-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-700/80 active:bg-brand-50 dark:active:bg-slate-700 border border-slate-200/90 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 shadow-2xs transition-all text-center group cursor-pointer min-w-0"
                  >
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white flex items-center justify-center mb-1 shadow-xs group-hover:scale-105 transition-transform flex-shrink-0">
                      <Layers className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                    </div>
                    <span className="text-[9.5px] sm:text-xs tracking-[-0.02em] sm:tracking-normal font-bold text-slate-900 dark:text-white leading-tight truncate w-full">{t('landing.merge', 'Merge')}</span>
                    <span className="text-[8.5px] sm:text-[10px] tracking-tight sm:tracking-normal text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate w-full">{t('landing.combine', 'Combine')}</span>
                  </motion.button>

                  {/* Action 3: Compress File */}
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => navigate('/tools/pdf/compress', { state: { from: '/' } })}
                    className="flex flex-col items-center justify-center px-0.5 py-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-700/80 active:bg-brand-50 dark:active:bg-slate-700 border border-slate-200/90 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 shadow-2xs transition-all text-center group cursor-pointer min-w-0"
                  >
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-600 text-white flex items-center justify-center mb-1 shadow-xs group-hover:scale-105 transition-transform flex-shrink-0">
                      <Minimize2 className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                    </div>
                    <span className="text-[9.5px] sm:text-xs tracking-[-0.02em] sm:tracking-normal font-bold text-slate-900 dark:text-white leading-tight truncate w-full">{t('landing.compress', 'Compress')}</span>
                    <span className="text-[8.5px] sm:text-[10px] tracking-tight sm:tracking-normal text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate w-full">{t('landing.saveSpace', 'Save space')}</span>
                  </motion.button>

                  {/* Action 4: Ask AI Doc */}
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => navigate('/tools/ai/ask-document', { state: { from: '/' } })}
                    className="flex flex-col items-center justify-center px-0.5 py-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-700/80 active:bg-brand-50 dark:active:bg-slate-700 border border-slate-200/90 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 shadow-2xs transition-all text-center group cursor-pointer min-w-0"
                  >
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-slate-800 to-slate-900 text-white flex items-center justify-center mb-1 shadow-xs group-hover:scale-105 transition-transform flex-shrink-0">
                      <Brain className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-amber-400" />
                    </div>
                    <span className="text-[9.5px] sm:text-xs tracking-[-0.02em] sm:tracking-normal font-bold text-slate-900 dark:text-white leading-tight truncate w-full">{t('landing.askAiDoc', 'Ask AI')}</span>
                    <span className="text-[8.5px] sm:text-[10px] tracking-tight sm:tracking-normal text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate w-full">{t('landing.chatWithFiles', 'Q&A Chat')}</span>
                  </motion.button>
                </div>
              </div>

              {/* SECTION 2: TRENDING & POPULAR */}
              <div className="relative bg-gradient-to-br from-rose-50/35 via-white/85 to-rose-50/20 dark:from-rose-950/30 dark:via-slate-800/60 dark:to-rose-950/20 p-2 sm:p-3 rounded-2xl border border-rose-200/75 dark:border-rose-900/60 shadow-2xs flex flex-col justify-between">
                <div className="flex items-center justify-between mb-1.5 sm:mb-2 px-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-lg bg-brand-600 text-white flex items-center justify-center shadow-xs">
                      <Flame className="w-3.5 h-3.5 fill-white text-white" />
                    </span>
                    <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tracking-tight">
                      {t('landing.creativeStudio', 'Creative & Media Studio')}
                    </h3>
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-bold text-brand-700 dark:text-rose-300 bg-white/90 dark:bg-rose-950/60 px-2 sm:px-2.5 py-0.5 rounded-full border border-rose-200/90 dark:border-rose-900/60 shadow-2xs">
                    {t('landing.smartUtilities', 'Smart Utilities')}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1 sm:gap-2">
                  {/* Action 1: Social Media */}
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => navigate('/tools/social', { state: { from: '/' } })}
                    className="flex flex-col items-center justify-center px-0.5 py-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-700/80 active:bg-brand-50 dark:active:bg-slate-700 border border-slate-200/90 dark:border-slate-700 hover:border-brand-400 dark:hover:border-brand-500/60 shadow-2xs transition-all text-center group cursor-pointer min-w-0"
                  >
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-rose-600 to-pink-500 text-white flex items-center justify-center mb-1 shadow-xs group-hover:scale-105 transition-transform flex-shrink-0">
                      <Share2 className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                    </div>
                    <span className="text-[9.5px] sm:text-xs tracking-[-0.02em] sm:tracking-normal font-bold text-slate-900 dark:text-white leading-tight truncate w-full">{t('landing.socialSaver', 'Social Saver')}</span>
                    <span className="text-[8.5px] sm:text-[10px] tracking-tight sm:tracking-normal text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate w-full">{t('landing.videoReels', 'Videos & Reels')}</span>
                  </motion.button>

                  {/* Action 2: Exam Photo */}
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => navigate('/tools/image/exam-resizer', { state: { from: '/' } })}
                    className="flex flex-col items-center justify-center px-0.5 py-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-700/80 active:bg-brand-50 dark:active:bg-slate-700 border border-slate-200/90 dark:border-slate-700 hover:border-brand-400 dark:hover:border-brand-500/60 shadow-2xs transition-all text-center group cursor-pointer min-w-0"
                  >
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-brand-600 to-brand-500 text-white flex items-center justify-center mb-1 shadow-xs group-hover:scale-105 transition-transform flex-shrink-0">
                      <GraduationCap className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                    </div>
                    <span className="text-[9.5px] sm:text-xs tracking-[-0.02em] sm:tracking-normal font-bold text-slate-900 dark:text-white leading-tight truncate w-full">{t('landing.formatExam', 'Format Exam')}</span>
                    <span className="text-[8.5px] sm:text-[10px] tracking-tight sm:tracking-normal text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate w-full">{t('landing.passportGov', 'Passport & Govt')}</span>
                  </motion.button>

                  {/* Action 3: Video */}
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => navigate('/tools/video/merge', { state: { from: '/' } })}
                    className="flex flex-col items-center justify-center px-0.5 py-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-700/80 active:bg-brand-50 dark:active:bg-slate-700 border border-slate-200/90 dark:border-slate-700 hover:border-brand-400 dark:hover:border-brand-500/60 shadow-2xs transition-all text-center group cursor-pointer min-w-0"
                  >
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white flex items-center justify-center mb-1 shadow-xs group-hover:scale-105 transition-transform flex-shrink-0">
                      <Video className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                    </div>
                    <span className="text-[9.5px] sm:text-xs tracking-[-0.02em] sm:tracking-normal font-bold text-slate-900 dark:text-white leading-tight truncate w-full">{t('landing.audioVideo', 'Audio & Video')}</span>
                    <span className="text-[8.5px] sm:text-[10px] tracking-tight sm:tracking-normal text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate w-full">{t('landing.cutConvert', 'Cut & Convert')}</span>
                  </motion.button>

                  {/* Action 4: Audio */}
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => navigate('/tools/pdf/images-to-pdf', { state: { from: '/' } })}
                    className="flex flex-col items-center justify-center px-0.5 py-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-700/80 active:bg-brand-50 dark:active:bg-slate-700 border border-slate-200/90 dark:border-slate-700 hover:border-brand-400 dark:hover:border-brand-500/60 shadow-2xs transition-all text-center group cursor-pointer min-w-0"
                  >
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-600 text-white flex items-center justify-center mb-1 shadow-xs group-hover:scale-105 transition-transform flex-shrink-0">
                      <Layers className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                    </div>
                    <span className="text-[9.5px] sm:text-xs tracking-[-0.02em] sm:tracking-normal font-bold text-slate-900 dark:text-white leading-tight truncate w-full">{t('landing.imgToPdf', 'Img to PDF')}</span>
                    <span className="text-[8.5px] sm:text-[10px] tracking-tight sm:tracking-normal text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate w-full">{t('landing.multiPhotos', 'Multi photos')}</span>
                  </motion.button>
                </div>
              </div>
            </div>

            {/* Bottom Trust Indicators */}
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 sm:gap-2 pt-2 sm:pt-2.5 border-t border-slate-100 dark:border-slate-800 text-center">
              <div className="flex items-center justify-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs text-slate-600 dark:text-slate-400 font-medium">
                <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 flex-shrink-0" />
                <span className="truncate">{t('landing.private100', '100% Private')}</span>
              </div>
              <div className="flex items-center justify-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs text-slate-600 dark:text-slate-400 font-medium">
                <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 flex-shrink-0" />
                <span className="truncate">{t('landing.instantSpeed', 'Instant Speed')}</span>
              </div>
              <div className="flex items-center justify-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs text-slate-600 dark:text-slate-400 font-medium">
                <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-600 flex-shrink-0" />
                <span className="truncate">{t('landing.noWatermark', 'No Watermark')}</span>
              </div>
              <div className="hidden sm:flex items-center justify-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs text-slate-600 dark:text-slate-400 font-medium">
                <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-600 flex-shrink-0" />
                <span className="truncate">{t('landing.zeroDataRetention', 'Zero Data Retention')}</span>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Unified Search & Category Controls — Responsive Box Designer (PC & Mobile) */}
        <motion.div
          id="search-category-designer-box"
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.05 }}
          className="w-fit max-w-full mx-auto mb-4 sm:mb-6 px-2 sm:px-0"
        >
          <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-3 sm:p-4 shadow-xs">
            {/* Header: Title */}
            <div className="mb-2">
              <span className="text-[11px] sm:text-xs font-black uppercase tracking-normal text-slate-950 dark:text-white">
                {t('landing.browseByCategory', 'Browse by Category & Instant Search')}
              </span>
            </div>

            {/* Category Pills Row inside Box — Strictly 1 Horizontal Line */}
            <div className="w-full overflow-hidden mb-2.5">
              <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto flex-nowrap no-scrollbar scroll-smooth py-0.5">
                {TOOL_CATEGORIES.map((cat) => {
                  const isActive = activeCategory === cat.id;
                  const label = getTranslatedCategoryLabel(cat.id, cat.label, t);
                  return (
                    <button
                      key={cat.id}
                      id={`cat-btn-${cat.id}`}
                      type="button"
                      onClick={() => setActiveCategory(cat.id)}
                      className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer select-none shrink-0 whitespace-nowrap ${isActive
                        ? 'bg-brand-600 text-white shadow-sm shadow-brand-500/25 border border-brand-600 scale-[1.02]'
                        : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white border border-slate-200/90 dark:border-slate-700 shadow-2xs hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                    >
                      <span className="text-sm sm:text-base leading-none">{cat.icon}</span>
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Connected Search Input inside Box (With total tools indicator at the end) */}
            <div className="relative w-full">
              <div className="flex items-center bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100/70 dark:hover:bg-slate-800 focus-within:bg-white dark:focus-within:bg-slate-800 border border-slate-200/90 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 focus-within:border-brand-500 focus-within:ring-3 focus-within:ring-brand-500/15 rounded-xl sm:rounded-2xl px-3 sm:px-3.5 py-1.5 sm:py-2 shadow-2xs transition-all">
                <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 mr-2 flex-shrink-0" />
                <input
                  id="tool-search"
                  type="text"
                  placeholder={
                    activeCategory === 'all'
                      ? t('landing.searchPlaceholder', 'Search 50+ tools...')
                      : `${t('common.search', 'Search')} ${getTranslatedCategoryLabel(currentCategory.id, currentCategory.label, t)}...`
                  }
                  className="w-full bg-transparent text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 text-xs sm:text-sm focus:outline-none min-w-0 font-medium"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md transition-colors flex-shrink-0 cursor-pointer mr-1"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <div className="ml-2 pl-2 sm:pl-2.5 border-l border-slate-200 dark:border-slate-700 text-[10px] sm:text-[11px] font-bold text-slate-600 dark:text-slate-400 flex-shrink-0 whitespace-nowrap">
                  <span>{filteredTools.length} {filteredTools.length === 1 ? t('landing.toolCountSingular', 'tool') : t('landing.toolsCount', 'tools')}</span>
                </div>
              </div>
            </div>

            {/* Active Filter Connection Status Bar inside Box */}
            {(activeCategory !== 'all' || searchQuery.trim()) && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center justify-between mt-2 px-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400"
              >
                <span className="font-medium truncate mr-2">
                  {t('landing.showing', 'Showing')} <strong className="text-slate-900 dark:text-white font-bold">{filteredTools.length}</strong> {filteredTools.length === 1 ? t('landing.toolCountSingular', 'tool') : t('landing.toolsCount', 'tools')}
                  {activeCategory !== 'all' && <> {t('landing.inCategory', 'in')} <span className="text-brand-600 dark:text-brand-400 font-semibold">{getTranslatedCategoryLabel(currentCategory.id, currentCategory.label, t)}</span></>}
                  {searchQuery.trim() && <> {t('landing.matching', 'matching')} "<span className="text-slate-800 dark:text-slate-200 font-semibold">{searchQuery}</span>"</>}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory('all');
                    setSearchQuery('');
                  }}
                  className="text-brand-600 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300 font-semibold hover:underline cursor-pointer flex items-center gap-1 flex-shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  {t('landing.resetFilters', 'Reset')}
                </button>
              </motion.div>
            )}
          </div>
        </motion.div>

        {/* Tool Cards Grid — 4x4 curated deck on PC (2x8 on mobile), full grid when filtered */}
        {toolsToDisplay.length > 0 ? (
          <div
            id="tools-grid-section"
            className={
              isCuratedView
                ? 'grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5 w-full'
                : 'tools-display-grid'
            }
          >
            {toolsToDisplay.map((tool, i) => (
              <ToolCardItem
                key={tool.id}
                tool={tool}
                index={i}
                onClick={handleToolClick}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-16 px-4 bg-white/70 dark:bg-slate-900/80 backdrop-blur-xs rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center mx-auto mb-3 shadow-xs">
              <Search className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">{t('landing.noMatching', 'No matching tools found')}</h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-5">
              {activeCategory !== 'all'
                ? t('landing.noToolsInCat', 'No tools in "{{category}}" matched "{{query}}."', { category: getTranslatedCategoryLabel(currentCategory.id, currentCategory.label, t), query: searchQuery })
                : t('landing.noToolsQuery', 'No tools matched your search query "{{query}}."', { query: searchQuery })}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {activeCategory !== 'all' && (
                <button
                  type="button"
                  onClick={() => setActiveCategory('all')}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand-600 text-white shadow-xs hover:bg-brand-700 transition cursor-pointer"
                >
                  {t('landing.searchInAll', 'Search in All Categories')}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('all');
                  setSearchQuery('');
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                {t('landing.clearAllFilters', 'Clear All Filters')}
              </button>
            </div>
          </div>
        )}

        {/* Show All 50+ Tools button navigating directly to /tools for both PC and mobile users */}
        {toolsToDisplay.length > 0 && (
          <div className="text-center mt-4">
            <button
              type="button"
              id="show-all-tools-btn"
              onClick={() => navigate('/tools')}
              className="btn-secondary text-xs sm:text-sm px-6 py-2.5 inline-flex items-center gap-2 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 shadow-2xs hover:shadow-xs transition-all font-semibold cursor-pointer select-none"
            >
              <span>{t('landing.showAllTools', 'Show All 50+ Tools')}</span>
              <ArrowRight className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};

// ─── AI Highlights Section ───────────────────────────────────────────────────

const AISection: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const aiTools = [
    {
      title: t('landing.askYourDoc', 'Ask Your Document'),
      desc: t('landing.askYourDocDesc', 'Chat with any document using AI and page citations.'),
      icon: <Brain className="w-5 h-5 text-brand-500" />,
      route: '/tools/ai/ask-document',
    },
    {
      title: t('landing.resumeAiAts', 'Resume & CV AI (ATS Score)'),
      desc: t('landing.resumeAiAtsDesc', 'Get a 100-point ATS compatibility score, keyword audit, and profile insights.'),
      icon: <Target className="w-5 h-5 text-purple-600" />,
      route: '/tools/ai/resume',
    },
    {
      title: t('landing.invoiceExtractor', 'Invoice AI Extractor'),
      desc: t('landing.invoiceExtractorDesc', 'Extract structured vendor, line items, and totals automatically.'),
      icon: <FileText className="w-5 h-5 text-emerald-600" />,
      route: '/tools/ai/invoice',
    },
    {
      title: t('landing.aiDocAnalyser', 'AI Document Analyser'),
      desc: t('landing.aiDocAnalyserDesc', 'Interactive split-view document reader, Q&A assistant and summarizer.'),
      icon: <Brain className="w-5 h-5 text-sky-600" />,
      route: '/tools/ai/analyzer',
    },
    {
      title: t('landing.aiTranslator', 'AI Document Translator'),
      desc: t('landing.aiTranslatorDesc', 'Translate PDFs, Word docs, and text across 30+ languages accurately.'),
      icon: <Languages className="w-5 h-5 text-brand-600" />,
      route: '/tools/ai/translate',
    },
  ];

  return (
    <section id="ai-features" className="py-5 sm:py-6 px-4 bg-transparent dark:bg-slate-950/35">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-5">
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mb-1.5">
            <span className="text-slate-900 dark:text-white">{t('landing.aiPrefix', 'AI')}</span>{' '}
            <span className="gradient-text">{t('landing.aiIntelligence', 'Intelligence')}</span>
          </h2>
          <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm max-w-lg mx-auto">
            {t('landing.aiSubtitle', 'Extract insights, ATS resume scores, translations, and answers directly from your files.')}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
          {aiTools.map((tItem) => (
            <div
              key={tItem.title}
              onClick={() => navigate(tItem.route, { state: { from: '/' } })}
              className="glass-card cursor-pointer p-4 rounded-2xl hover:border-brand-500/40 dark:hover:border-brand-500/50 transition-all flex items-start gap-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs"
            >
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 flex-shrink-0">
                {tItem.icon}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-slate-900 dark:text-white text-sm mb-1">{tItem.title}</h3>
                <p className="text-slate-500 dark:text-slate-400 text-xs leading-relaxed mb-2">{tItem.desc}</p>
                <span className="text-brand-600 dark:text-brand-400 text-xs font-semibold inline-flex items-center gap-1">
                  {t('landing.tryTool', 'Try Tool')} <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

// ─── Platform Capabilities & Supported Format Ecosystem ──────────────────────

const PlatformOverviewSection: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const highlights = [
    { value: '50+', label: t('landing.statToolsLabel', 'File & AI Tools'), detail: t('landing.statToolsDetail', 'PDF, Image, Media & AI suite') },
    { value: '20 Credits', label: t('landing.statCreditsLabel', 'Free Starter AI'), detail: t('landing.statCreditsDetail', 'Included on free account signup') },
    { value: '₹99 / month', label: t('landing.statStudentLabel', 'Student Plan'), detail: t('landing.statStudentDetail', '100 conversions w/ ID check') },
    { value: '30+ Formats', label: t('landing.statFormatsLabel', 'Multi-Format Engine'), detail: t('landing.statFormatsDetail', 'PDF, Office, image, audio & video') },
  ];

  const suites = [
    {
      title: 'PDF & Document Studio',
      formats: 'PDF • DOCX • XLSX • TXT',
      desc: 'Merge, split, compress, e-sign, redact sensitive text, organize pages, compare versions, and run neural OCR on scanned files.',
      route: '/tools?category=pdf',
      cta: 'Explore PDF Suite',
      accent: 'text-brand-600 dark:text-brand-400',
    },
    {
      title: 'AI Career & Research',
      formats: 'PDF • DOCX • PNG • MP3',
      desc: 'Score resumes against ATS benchmarks, ask cited Q&A across uploaded documents, extract invoice totals, and transcribe audio.',
      route: '/tools?category=ai',
      cta: 'Explore AI Suite',
      accent: 'text-purple-600 dark:text-purple-400',
    },
    {
      title: 'Exam & Image Utilities',
      formats: 'JPG • PNG • WEBP • ICO',
      desc: 'Format passport photos and signatures for UPSC, SSC, JEE, NEET, and state portals with exact pixel and KB targets.',
      route: '/tools/image/exam-resizer',
      cta: 'Open Exam & Image Tools',
      accent: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      title: 'Media & Batch Processing',
      formats: 'MP4 • MP3 • WAV • ZIP',
      desc: 'Convert multiple files in parallel ZIP batches, merge audio or video clips, create GIFs, and export social clips cleanly.',
      route: '/tools/batch-converter',
      cta: 'Open Batch & Media',
      accent: 'text-amber-800 dark:text-amber-400',
    },
  ];

  return (
    <section
      data-testid="landing-platform-overview"
      className="py-5 sm:py-7 px-4 bg-transparent dark:bg-slate-950/35"
    >
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mb-1.5">
            {t('landing.platformTitlePrefix', 'Built for Every')}{' '}
            <span className="gradient-text">{t('landing.platformTitleSuffix', 'Document Workflow')}</span>
          </h2>
          <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm leading-relaxed">
            {t('landing.platformSubtitle', 'Clean conversion pipelines, layout-preserving exports, and dedicated suites across PDFs, exams, AI analysis, and media.')}
          </p>
        </div>

        {/* Verified Key Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {highlights.map((item) => (
            <div
              key={item.label}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-3.5 sm:p-4 text-center shadow-2xs"
            >
              <div className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white">{item.value}</div>
              <div className="text-xs font-bold text-brand-600 dark:text-brand-400 mt-0.5">{item.label}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.detail}</div>
            </div>
          ))}
        </div>

        {/* Supported Format & Workflow Suites */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {suites.map((suite) => (
            <button
              key={suite.title}
              type="button"
              onClick={() => navigate(suite.route, { state: { from: '/' } })}
              className="text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-brand-400/70 dark:hover:border-brand-600/70 p-4 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="space-y-1.5">
                <span className="inline-block font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {suite.formats}
                </span>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">{suite.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{suite.desc}</p>
              </div>
              <span className={`text-xs font-bold inline-flex items-center gap-1 ${suite.accent}`}>
                <span>{suite.cta}</span>
                <ArrowRight className="w-3 h-3 shrink-0" />
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};

// ─── How It Works Section ───────────────────────────────────────────────────

const HowItWorksSection: React.FC = () => {
  const { t } = useTranslation();
  const steps = [
    {
      title: t('landing.step1Title', '1. Upload Your File'),
      desc: t('landing.step1Desc', 'Simply drag and drop your document, image, or media file into our secure, intuitive upload zone.'),
      img: "/steps/step_1.webp",
    },
    {
      title: t('landing.step2Title', '2. Process & Convert'),
      desc: t('landing.step2Desc', 'Select from over 50+ AI-powered tools to instantly convert, compress, edit, or analyze your file.'),
      img: "/steps/step_2.webp",
    },
    {
      title: t('landing.step3Title', '3. Download Instantly'),
      desc: t('landing.step3Desc', 'Grab your perfectly processed file in seconds. All original formatting and quality are perfectly preserved.'),
      img: "/steps/step_3.webp",
    },
  ];

  return (
    <section className="py-4 sm:py-6 lg:py-8 relative z-10 bg-transparent dark:bg-slate-950/35">
      <div className="max-w-5xl lg:max-w-6xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-4 sm:mb-5 lg:mb-6">
          <h2 className="text-xl sm:text-3xl lg:text-[34px] font-black text-slate-900 dark:text-white mb-1.5">
            <span className="text-slate-900 dark:text-white">{t('landing.howItPrefix', 'How It')}</span>{' '}
            <span className="gradient-text">{t('landing.howItWorksSuffix', 'Works')}</span>
          </h2>
          <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm lg:text-[15px]">
            {t('landing.howItWorksSubtitle', 'Three simple steps to transform your files with our AI tools.')}
          </p>
        </div>
        <div
          data-testid="how-it-works-grid"
          className="flex md:grid md:grid-cols-3 gap-3 sm:gap-4 lg:gap-6 overflow-x-auto md:overflow-visible snap-x snap-mandatory flex-nowrap -mx-4 px-4 md:mx-0 md:px-0 pb-2 md:pb-0 no-scrollbar scroll-smooth"
        >
          {steps.map((step, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.15 }}
              className="group relative shrink-0 w-[225px] sm:w-[240px] md:w-auto snap-start flex"
            >
              <div className="w-full bg-white dark:bg-slate-900 rounded-2xl overflow-hidden shadow-xs border border-slate-200 dark:border-slate-800 hover:shadow-lg hover:border-brand-300 dark:hover:border-brand-500/50 transition-all duration-300 flex flex-col">
                <div className="h-28 sm:h-32 lg:h-44 overflow-hidden relative bg-slate-100 dark:bg-slate-800 shrink-0">
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/50 to-transparent z-10 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                  <img
                    src={step.img}
                    alt={step.title}
                    width={440}
                    height={246}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  {/* Floating Number */}
                  <div className="absolute top-2.5 left-2.5 lg:top-3 lg:left-3 z-20 w-7 h-7 sm:w-8 sm:h-8 lg:w-9 lg:h-9 bg-white/95 dark:bg-slate-800/95 backdrop-blur-sm rounded-full flex items-center justify-center text-xs sm:text-sm lg:text-base font-black text-brand-600 dark:text-brand-400 shadow-sm border border-white/60 dark:border-slate-700/60">
                    {idx + 1}
                  </div>
                </div>
                <div className="p-3.5 sm:p-4 lg:p-6 flex-1">
                  <h3 className="text-sm sm:text-[15px] lg:text-base font-bold text-slate-900 dark:text-white mb-1 sm:mb-1.5 lg:mb-2 leading-snug">
                    {step.title}
                  </h3>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-[11.5px] sm:text-xs lg:text-[13.5px]">
                    {step.desc}
                  </p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

// ─── FAQ Section ─────────────────────────────────────────────────────────────

const FAQSection: React.FC = () => {
  const { t } = useTranslation();
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const fallbackFaqs = [
    {
      q: "What exactly is ConvertXAI's document toolkit?",
      a: "It is an all-in-one, intelligent platform allowing you to seamlessly edit, convert, merge, compress, and analyze a wide variety of file types securely right from your browser."
    },
    {
      q: "Are there any hidden costs or subscription fees?",
      a: "No, our core conversion and editing utilities are completely free to use. We do not impose hidden charges or restrictive paywalls for standard document processing."
    },
    {
      q: "Which file formats are supported by your platform?",
      a: "We support an extensive array of file formats including PDF, Word (DOCX), Excel (XLSX), images (JPG, PNG), and media (MP3, MP4) for both input and output conversions."
    },
    {
      q: "Can I use these tools on my smartphone or tablet?",
      a: "Absolutely. Our platform is fully responsive and engineered to work flawlessly across desktops, laptops, tablets, and all modern mobile devices."
    },
    {
      q: "How do you ensure my original layout and formatting remain intact?",
      a: "We utilize advanced, enterprise-grade parsing engines that meticulously preserve your original fonts, margins, tables, and images during the entire conversion process."
    },
    {
      q: "Is my data secure when uploaded for conversion?",
      a: "Security and privacy are our highest priorities. All files are transferred via secure, encrypted connections and are automatically purged from our temporary servers shortly after processing."
    }
  ];

  const translatedFaqs = t('faqs', { returnObjects: true });
  const faqs: Array<{ q: string; a: string }> = Array.isArray(translatedFaqs) && translatedFaqs.length > 0
    ? translatedFaqs
    : fallbackFaqs;

  return (
    <section data-testid="landing-faq-section" className="py-3 sm:py-4 relative z-10 bg-transparent dark:bg-slate-950/35">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-4">
          <h2 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white mb-2">
            <span className="text-slate-900 dark:text-white">{t('landing.faqPrefix', 'Frequently Asked')}</span>{' '}
            <span className="gradient-text">{t('landing.faqSuffix', 'Questions')}</span>
          </h2>
          <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base">
            {t('landing.faqSubtitle', 'Everything you need to know about our tools and services.')}
          </p>
        </div>
        <div className="space-y-3">
          {faqs.map((faq, idx) => (
            <div key={idx} className="bg-white/95 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs hover:shadow-sm transition-shadow">
              <button
                className="w-full text-left px-6 py-5 flex items-center justify-between text-[13px] sm:text-[15px] leading-snug font-bold text-slate-900 dark:text-white hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus:outline-none cursor-pointer"
                onClick={() => setOpenIndex(openIndex === idx ? null : idx)}
              >
                <span className="pr-4">{faq.q}</span>
                <ChevronDown className={`w-5 h-5 text-slate-400 shrink-0 transition-transform duration-300 ${openIndex === idx ? 'rotate-180' : ''}`} />
              </button>
              <AnimatePresence>
                {openIndex === idx && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3, ease: "easeInOut" }}
                  >
                    <div className="px-6 pb-5 text-slate-600 dark:text-slate-300 text-sm leading-relaxed border-t border-slate-200 dark:border-slate-800 pt-4">
                      {faq.a}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

// ─── Security, Privacy & Getting Started Section ─────────────────────────────

// ─── Combined Security, Privacy & Getting Started Section (Post-FAQ) ────────

const TrustAndSecuritySection: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const safeguards = [
    {
      title: t('landing.secEncryptedTitle', 'Encrypted Uploads & File Checks'),
      desc: t(
        'landing.secEncryptedDesc',
        'Locked HTTPS/TLS transfers with real file-type checks.'
      ),
      icon: LockKeyhole,
      tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400',
    },
    {
      title: t('landing.secRetentionTitle', '2-Hour Guest Auto-Cleanup'),
      desc: t(
        'landing.secRetentionDesc',
        'No sign-up needed — guest files auto-delete after 2 hours.'
      ),
      icon: Hourglass,
      tone: 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400',
    },
    {
      title: t('landing.secAccountTitle', 'Private Accounts & Team Roles'),
      desc: t(
        'landing.secAccountDesc',
        'Private workspace access with sign-in lockout protection.'
      ),
      icon: UserCheck,
      tone: 'bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400',
    },
    {
      title: t('landing.secLinksTitle', 'Safe Links & Trusted Checkout'),
      desc: t(
        'landing.secLinksDesc',
        'Verified ConvertXAI downloads and checkout — zero redirects.'
      ),
      icon: BadgeCheck,
      tone: 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400',
    },
  ];

  return (
    <section
      data-testid="landing-security-section"
      className="pt-2 pb-5 sm:pt-3 sm:pb-7 px-4 relative z-10 bg-transparent dark:bg-slate-950/35"
    >
      <div className="max-w-6xl mx-auto space-y-4 sm:space-y-5">
        <div className="text-center max-w-2xl mx-auto space-y-1.5">
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            {t('landing.safeTitle', 'How We Keep Your Files & Account Safe')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t(
              'landing.safeSubtitle',
              'Encrypted transfers, automatic cleanup, private workspaces, and safe checkout.'
            )}
          </p>
        </div>

        <div
          data-testid="landing-security-grid"
          className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4"
        >
          {safeguards.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-3.5 sm:p-5 shadow-2xs flex flex-col gap-2.5 sm:gap-3"
              >
                <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${item.tone}`}>
                  <Icon className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                </div>
                <div className="min-w-0 space-y-1 sm:space-y-1.5">
                  <h3 className="text-[13px] sm:text-sm font-black text-slate-900 dark:text-white leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <div
          data-testid="landing-cta-banner"
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 lg:gap-6"
        >
          <div className="flex-1 min-w-0 space-y-1">
            <h3 className="text-base sm:text-xl font-black text-slate-900 dark:text-white">
              {t('landing.ctaTitle', 'Start Processing Smarter — Free Forever Tier Included')}
            </h3>
            <p className="text-xs sm:text-sm lg:text-[13px] xl:text-sm text-slate-600 dark:text-slate-300 leading-relaxed lg:whitespace-nowrap">
              {t('landing.ctaDesc', 'Use 50+ tools free, or explore Student (₹99/month), Pro & Enterprise.')}
            </p>
          </div>
          <div
            data-testid="landing-cta-actions"
            className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-row lg:items-center gap-2.5 sm:gap-3 w-full lg:w-auto shrink-0"
          >
            <button
              type="button"
              onClick={() => navigate('/tools')}
              className="btn-primary w-full lg:w-auto text-xs sm:text-sm px-5 py-2.5 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <span>{t('landing.ctaExploreTools', 'Explore All Tools')}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/pricing')}
              className="btn-secondary w-full lg:w-auto text-xs sm:text-sm px-5 py-2.5 inline-flex items-center justify-center whitespace-nowrap cursor-pointer"
            >
              {t('landing.ctaViewPlans', 'View Plans & Pricing')}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

// ─── Landing Page ─────────────────────────────────────────────────────────────

const LandingPage: React.FC = () => (
  <div className="min-h-screen">
    <HeroAndToolsSection />
    <AISection />
    <PlatformOverviewSection />
    <HowItWorksSection />
    <FAQSection />
    <TrustAndSecuritySection />
  </div>
);

export default LandingPage;
