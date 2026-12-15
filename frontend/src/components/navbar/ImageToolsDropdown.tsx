import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ShieldCheck, Zap, RefreshCw, Sliders, Cpu } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  IMAGE_CONVERT_STUDIO,
  IMAGE_MODIFY_STUDIO,
  IMAGE_OPTIMIZE_STUDIO,
  ImageSquareIcon,
} from './navConstants';
import { DropdownPortal, useDropdownCaretOffset } from './DropdownPortal';

interface ImageToolsDropdownProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  dropdownRef: React.RefObject<HTMLDivElement | null>;
  currentPath: string;
}

export const ImageToolsDropdown: React.FC<ImageToolsDropdownProps> = ({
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
  const caretOffset = useDropdownCaretOffset(buttonRef, cardRef, isOpen, 700);

  const isActive =
    isOpen ||
    (currentPath.startsWith('/tools/image') && !currentPath.includes('/pdf/'));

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
        id="image-tools-menu-trigger"
        aria-haspopup="true"
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close Image Studio menu' : 'Open Image Studio menu'}
      >
        <span className="whitespace-nowrap">{t('nav.imageTools', 'Image Studio')}</span>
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
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="pt-2 pointer-events-auto max-w-full"
            >
              <div className="relative max-w-full">
                {/* Dynamically Aligned Caret */}
                <div
                  style={{ left: `${caretOffset}px` }}
                  className="absolute -top-1.5 w-4 h-4 bg-white dark:bg-slate-900 rotate-45 border-t border-l border-slate-200/90 dark:border-slate-800 shadow-xs -translate-x-1/2 z-20"
                />

                <div
                  ref={cardRef}
                  className="relative bg-white dark:bg-slate-900 rounded-3xl shadow-[0_25px_70px_-15px_rgba(0,0,0,0.35)] border border-slate-200/90 dark:border-slate-800 p-6 lg:p-7 w-[920px] max-w-full max-h-[calc(100vh-80px)] overflow-y-auto text-slate-900 dark:text-slate-100"
                >
                  <div className="relative z-10">
                {/* Brand Studio Header Bar */}
                <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/70 border border-amber-200/80 dark:border-amber-800/70 text-amber-600 dark:text-amber-400 flex items-center justify-center shadow-2xs">
                      <Sliders className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
                          ConvertX Image Studio
                        </h2>
                        <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-full border border-amber-200/80 dark:border-amber-800/70">
                          Lossless Engine
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                        Universal image formatting, government exam sizing &amp; batch optimization.
                      </p>
                    </div>
                  </div>
                  <div className="hidden sm:flex items-center gap-3.5 text-xs text-slate-500 font-medium">
                    <span className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      100% Private Processing
                    </span>
                    <span className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                      <Zap className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                      Lossless Compression
                    </span>
                  </div>
                </div>

                {/* 3 Perfectly Balanced Distinct Columns */}
                <div className="grid grid-cols-3 gap-6 items-start">
                  {/* Column 1: Format Conversions */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 mb-3 px-1">
                      <span className="w-6 h-6 rounded-lg bg-blue-50 border border-blue-200/70 text-blue-600 flex items-center justify-center shadow-2xs">
                        <RefreshCw className="w-3.5 h-3.5" />
                      </span>
                      <div>
                        <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                          Format Conversion
                        </h3>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium block">
                          Universal Translation
                        </span>
                      </div>
                    </div>
                    <div className="space-y-0.5">
                      {IMAGE_CONVERT_STUDIO.map((item) => (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={onClose}
                          className="flex items-center gap-2.5 py-1.5 px-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors group cursor-pointer"
                        >
                          <ImageSquareIcon iconKey={item.iconKey || 'img_convert'} />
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

                  {/* Column 2: Precision Sizing & Templates */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 mb-3 px-1">
                      <span className="w-6 h-6 rounded-lg bg-pink-50 border border-pink-200/70 text-pink-600 flex items-center justify-center shadow-2xs">
                        <Sliders className="w-3.5 h-3.5" />
                      </span>
                      <div>
                        <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                          Dimensions &amp; Sizing
                        </h3>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium block">
                          Presets &amp; Templates
                        </span>
                      </div>
                    </div>
                    <div className="space-y-0.5">
                      {IMAGE_MODIFY_STUDIO.map((item) => (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={onClose}
                          className="flex items-center gap-2.5 py-1.5 px-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors group cursor-pointer"
                        >
                          <ImageSquareIcon iconKey={item.iconKey || 'img_resize'} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-xs text-slate-900 dark:text-slate-200 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors truncate">
                                {item.title}
                              </span>
                              {item.isNew && (
                                <span className="text-[9px] font-black uppercase text-brand-700 dark:text-brand-400 bg-brand-50 dark:bg-brand-950/60 px-1 py-0.2 rounded border border-brand-200/70 dark:border-brand-800/70">
                                  Govt Exam
                                </span>
                              )}
                            </div>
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

                  {/* Column 3: Compression & Batch Automation */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 mb-3 px-1">
                      <span className="w-6 h-6 rounded-lg bg-emerald-50 border border-emerald-200/70 text-emerald-600 flex items-center justify-center shadow-2xs">
                        <Cpu className="w-3.5 h-3.5" />
                      </span>
                      <div>
                        <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                          Optimize &amp; Batch
                        </h3>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium block">
                          High Throughput
                        </span>
                      </div>
                    </div>
                    <div className="space-y-0.5">
                      {IMAGE_OPTIMIZE_STUDIO.map((item) => (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={onClose}
                          className="flex items-center gap-2.5 py-1.5 px-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors group cursor-pointer"
                        >
                          <ImageSquareIcon iconKey={item.iconKey || 'img_compress'} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-xs text-slate-900 dark:text-slate-200 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors truncate">
                                {item.title}
                              </span>
                              {item.title.includes('Compress') && (
                                <span className="text-[9px] font-black px-1 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300">
                                  -85%
                                </span>
                              )}
                            </div>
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
