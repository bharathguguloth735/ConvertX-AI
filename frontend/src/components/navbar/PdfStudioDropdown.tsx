import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ShieldCheck, Zap, Layers, FileUp, FileDown, PenTool } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  PAGE_OPS_TOOLS,
  CONVERT_TO_PDF_STUDIO,
  CONVERT_FROM_PDF_STUDIO,
  EDIT_SECURITY_TOOLS,
  AI_STUDIO_TOOLS,
  CategorySquareIcon,
  ConvertBadgeIcon,
} from './navConstants';
import { DropdownPortal, useDropdownCaretOffset } from './DropdownPortal';

interface PdfStudioDropdownProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  dropdownRef: React.RefObject<HTMLDivElement | null>;
  currentPath: string;
}

export const PdfStudioDropdown: React.FC<PdfStudioDropdownProps> = ({
  isOpen,
  onToggle,
  onClose,
  onMouseEnter,
  onMouseLeave,
  dropdownRef,
  currentPath,
}) => {
  const { t } = useTranslation();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const caretOffset = useDropdownCaretOffset(buttonRef, cardRef, isOpen, 360);

  const isActive =
    isOpen ||
    (currentPath.startsWith('/tools/pdf') && !currentPath.includes('/pdf/convert'));

  return (
    <div
      ref={dropdownRef}
      className="relative shrink-0"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <button
        ref={buttonRef}
        onClick={onToggle}
        className={`inline-flex items-center gap-1.5 py-1.5 px-2 xl:px-2.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${isActive
          ? 'text-brand-600 bg-brand-50 dark:bg-brand-950/60 dark:text-brand-400 font-semibold'
          : 'text-slate-700 dark:text-slate-200 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/80'
          }`}
        id="pdf-tools-menu-trigger"
        aria-haspopup="true"
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close PDF Studio menu' : 'Open PDF Studio menu'}
      >
        <span className="whitespace-nowrap">{t('nav.pdfStudio', 'PDF Studio')}</span>
        <ChevronDown
          aria-hidden="true"
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-brand-600' : 'text-slate-400'
            }`}
        />
      </button>

      <DropdownPortal
        anchorRef={buttonRef}
        isOpen={isOpen}
        align="viewport-center"
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      >
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.98 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="pt-2 pointer-events-auto max-w-full"
            >
              <div className="relative max-w-full">
                {/* Dynamically Aligned Caret Arrow */}
                <div
                  style={{ left: `${caretOffset}px` }}
                  className="absolute -top-1.5 w-4 h-4 bg-white dark:bg-slate-900 rotate-45 border-t border-l border-slate-200/90 dark:border-slate-800 shadow-xs -translate-x-1/2 z-20"
                />

                <div
                  ref={cardRef}
                  className="relative bg-white dark:bg-slate-900 rounded-3xl shadow-[0_25px_70px_-15px_rgba(0,0,0,0.35)] border border-slate-200/90 dark:border-slate-800 p-5 lg:p-6 w-[1220px] max-w-full max-h-[calc(100vh-80px)] overflow-y-auto text-slate-800 dark:text-slate-100"
                >
                  {/* Brand Header Bar */}
                  <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-brand-50 dark:bg-brand-950/70 border border-brand-200/80 dark:border-brand-800/70 text-brand-600 dark:text-brand-400 flex items-center justify-center shadow-2xs">
                        <Layers className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
                            ConvertX PDF Studio
                          </h2>
                          <span className="text-[10px] font-bold text-brand-700 dark:text-brand-400 bg-brand-50 dark:bg-brand-950/60 px-2 py-0.5 rounded-full border border-brand-200/80 dark:border-brand-800/70">
                            Complete Workspace
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                          Every document, conversion, and AI tool unified in one place.
                        </p>
                      </div>
                    </div>
                    <div className="hidden sm:flex items-center gap-3.5 text-xs text-slate-500 font-medium">
                      <span className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        100% Private &amp; Secure
                      </span>
                      <span className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                        <Zap className="w-3.5 h-3.5 text-amber-500" />
                        Instant Speed
                      </span>
                    </div>
                  </div>

                  {/* 5 Distinct Symmetrical Columns */}
                  <div className="grid grid-cols-5 gap-3.5 lg:gap-4 items-start">
                    {/* Column 1: Page Assembly */}
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 mb-2.5 px-1">
                        <span className="w-6 h-6 rounded-lg bg-orange-50 border border-orange-200/70 text-orange-600 flex items-center justify-center shadow-2xs">
                          <Layers className="w-3.5 h-3.5" />
                        </span>
                        <div>
                          <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                            Page Assembly
                          </h3>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium block">
                            Structure &amp; Pages
                          </span>
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        {PAGE_OPS_TOOLS.map((item) => (
                          <Link
                            key={item.to}
                            to={item.to}
                            onClick={onClose}
                            className="flex items-center gap-2 py-1.5 px-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors group cursor-pointer"
                          >
                            <CategorySquareIcon category="organize" iconKey={item.iconKey || 'organize'} />
                            <div className="min-w-0">
                              <span className="block font-bold text-xs text-slate-900 dark:text-slate-200 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors truncate">
                                {item.title}
                              </span>
                              {item.desc && (
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate font-medium">
                                  {item.desc}
                                </span>
                              )}
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>

                    {/* Column 2: Convert to PDF */}
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 mb-2.5 px-1">
                        <span className="w-6 h-6 rounded-lg bg-blue-50 border border-blue-200/70 text-blue-600 flex items-center justify-center shadow-2xs">
                          <FileUp className="w-3.5 h-3.5" />
                        </span>
                        <div>
                          <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                            Convert to PDF
                          </h3>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium block">
                            To Standard PDF
                          </span>
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        {CONVERT_TO_PDF_STUDIO.map((item) => (
                          <Link
                            key={item.to}
                            to={item.to}
                            onClick={onClose}
                            className="flex items-center gap-2 py-1.5 px-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors group cursor-pointer"
                          >
                            <ConvertBadgeIcon type={item.iconType || 'word'} direction={item.direction} />
                            <div className="min-w-0">
                              <span className="block font-bold text-xs text-slate-900 dark:text-slate-200 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors truncate">
                                {item.title}
                              </span>
                              {item.desc && (
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate font-medium">
                                  {item.desc}
                                </span>
                              )}
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>

                    {/* Column 3: Convert from PDF */}
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 mb-2.5 px-1">
                        <span className="w-6 h-6 rounded-lg bg-indigo-50 border border-indigo-200/70 text-indigo-600 flex items-center justify-center shadow-2xs">
                          <FileDown className="w-3.5 h-3.5" />
                        </span>
                        <div>
                          <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                            Convert from PDF
                          </h3>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium block">
                            Export &amp; Extract
                          </span>
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        {CONVERT_FROM_PDF_STUDIO.map((item) => (
                          <Link
                            key={item.to}
                            to={item.to}
                            onClick={onClose}
                            className="flex items-center gap-2 py-1.5 px-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors group cursor-pointer"
                          >
                            <ConvertBadgeIcon type={item.iconType || 'word'} direction={item.direction} />
                            <div className="min-w-0">
                              <span className="block font-bold text-xs text-slate-900 dark:text-slate-200 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors truncate">
                                {item.title}
                              </span>
                              {item.desc && (
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate font-medium">
                                  {item.desc}
                                </span>
                              )}
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>

                    {/* Column 4: Edit & Security */}
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 mb-2.5 px-1">
                        <span className="w-6 h-6 rounded-lg bg-emerald-50 border border-emerald-200/70 text-emerald-600 flex items-center justify-center shadow-2xs">
                          <PenTool className="w-3.5 h-3.5" />
                        </span>
                        <div>
                          <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                            Edit &amp; Security
                          </h3>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium block">
                            Style &amp; Protection
                          </span>
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        {EDIT_SECURITY_TOOLS.map((item) => (
                          <Link
                            key={item.to}
                            to={item.to}
                            onClick={onClose}
                            className="flex items-center gap-2 py-1.5 px-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors group cursor-pointer"
                          >
                            <CategorySquareIcon
                              category={
                                item.iconKey === 'compress'
                                  ? 'optimize'
                                  : item.iconKey === 'protect' || item.iconKey === 'unlock' || item.iconKey === 'compare'
                                    ? 'security'
                                    : 'edit'
                              }
                              iconKey={item.iconKey || 'edit'}
                            />
                            <div className="min-w-0">
                              <span className="block font-bold text-xs text-slate-900 dark:text-slate-200 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors truncate">
                                {item.title}
                              </span>
                              {item.desc && (
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate font-medium">
                                  {item.desc}
                                </span>
                              )}
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>

                    {/* Column 5: AI File Intelligence */}
                    <div className="relative rounded-2xl bg-gradient-to-b from-brand-50/70 via-rose-50/30 to-slate-50/70 dark:from-brand-950/40 dark:via-slate-800/40 dark:to-slate-900/60 border border-brand-200/80 dark:border-brand-900/60 p-3 shadow-2xs">
                      <div className="flex items-center justify-between mb-2.5 px-0.5">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-lg bg-brand-600 text-white flex items-center justify-center shadow-xs">
                            <Layers className="w-3.5 h-3.5" />
                          </span>
                          <div>
                            <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                              AI Intelligence
                            </h3>
                            <span className="text-[10px] text-brand-700 dark:text-brand-400 font-bold block">
                              ConvertX Suite
                            </span>
                          </div>
                        </div>
                        <span className="text-[9px] font-bold text-brand-700 dark:text-brand-400 bg-white dark:bg-slate-800 px-2 py-0.5 rounded-full border border-brand-200 dark:border-brand-800 shadow-2xs">
                          AI
                        </span>
                      </div>

                      <div className="space-y-0.5">
                        {AI_STUDIO_TOOLS.map((item) => (
                          <Link
                            key={item.to}
                            to={item.to}
                            onClick={onClose}
                            className="flex items-center gap-2 py-1.5 px-2 rounded-xl bg-white/80 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700 hover:border-brand-300 dark:hover:border-brand-500/50 shadow-2xs transition-all group cursor-pointer"
                          >
                            <CategorySquareIcon category="intelligence" iconKey={item.iconKey || 'analyzer'} />
                            <div className="min-w-0">
                              <span className="block font-bold text-xs text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors truncate">
                                {item.title}
                              </span>
                              {item.desc && (
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate font-medium">
                                  {item.desc}
                                </span>
                              )}
                            </div>
                          </Link>
                        ))}
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-brand-200/60 dark:border-brand-900/50 text-center">
                        <Link
                          to="/tools/ai/ask-document"
                          onClick={onClose}
                          className="inline-flex items-center justify-center gap-1.5 w-full py-1.5 px-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
                        >
                          <span>Try Ask Document AI</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </DropdownPortal>
    </div>
  );
};
