import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CONVERT_TO_PDF,
  CONVERT_FROM_PDF,
  PAGE_OPS_TOOLS,
  CONVERT_TO_PDF_STUDIO,
  CONVERT_FROM_PDF_STUDIO,
  EDIT_SECURITY_TOOLS,
  AI_STUDIO_TOOLS,
  IMAGE_CONVERT_TOOLS,
  IMAGE_MODIFY_TOOLS,
  IMAGE_OPTIMIZE_TOOLS,
  ImageSquareIcon,
  ConvertBadgeIcon,
  CategorySquareIcon,
} from './navConstants';

interface NavMobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  isAuthenticated: boolean;
  isAdmin?: boolean;
  onLogout: () => void;
  topOffset?: number;
}

export const NavMobileDrawer: React.FC<NavMobileDrawerProps> = ({
  isOpen,
  onClose,
  isAuthenticated,
  isAdmin = false,
  onLogout,
  topOffset = 72,
}) => {
  const { t } = useTranslation();
  const [mobileConvertToOpen, setMobileConvertToOpen] = useState(false);
  const [mobileConvertFromOpen, setMobileConvertFromOpen] = useState(false);
  const [mobilePdfToolsOpen, setMobilePdfToolsOpen] = useState(false);
  const [mobileImageToolsOpen, setMobileImageToolsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const drawerContent = (
    <AnimatePresence>
      {isOpen && (
        <>
          <div
            data-testid="mobile-drawer-backdrop"
            aria-hidden="true"
            onClick={onClose}
            style={{ top: `${topOffset}px` }}
            className="lg:hidden fixed left-0 right-0 bottom-0 z-[98] bg-slate-950/35 backdrop-blur-[1px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Mobile Navigation Menu"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            style={{ top: `${topOffset}px`, maxHeight: `calc(100dvh - ${topOffset}px)` }}
            className="lg:hidden fixed left-0 right-0 z-[99] bg-white dark:bg-slate-950 rounded-b-2xl border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 pt-3 pb-4 space-y-1 overflow-y-auto overflow-x-hidden shadow-2xl text-slate-800 dark:text-slate-100 w-full"
          >
            <Link
              to="/"
              className="block py-2.5 px-3 rounded-lg text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 font-medium text-sm"
              onClick={onClose}
            >
              {t('nav.home', 'Home')}
            </Link>

            {/* Mobile Convert to PDF Accordion */}
            <div>
              <button
                type="button"
                onClick={() => setMobileConvertToOpen(!mobileConvertToOpen)}
                aria-expanded={mobileConvertToOpen}
                aria-label="Toggle Convert to PDF options"
                className="w-full flex items-center justify-between py-2.5 px-3 rounded-lg text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 font-medium text-sm"
              >
              <span>{t('nav.convertToPdf', 'Convert to PDF')}</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${mobileConvertToOpen ? 'rotate-180 text-blue-600' : ''}`}
              />
            </button>

            {mobileConvertToOpen && (
              <div className="mt-2 pl-3 space-y-1 ml-1">
                {CONVERT_TO_PDF.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={onClose}
                    className="flex items-center gap-2.5 py-1.5 px-2 rounded-lg text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 text-xs font-semibold"
                  >
                    <ConvertBadgeIcon type={item.iconType} direction={item.direction} />
                    <span>{item.title}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Mobile Convert from PDF Accordion */}
          <div>
            <button
              type="button"
              onClick={() => setMobileConvertFromOpen(!mobileConvertFromOpen)}
              aria-expanded={mobileConvertFromOpen}
              aria-label="Toggle Convert from PDF options"
              className="w-full flex items-center justify-between py-2.5 px-3 rounded-lg text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 font-medium text-sm"
            >
              <span>{t('nav.convertFromPdf', 'Convert from PDF')}</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${mobileConvertFromOpen ? 'rotate-180 text-blue-600' : ''}`}
              />
            </button>

            {mobileConvertFromOpen && (
              <div className="mt-2 pl-3 space-y-1 ml-1">
                {CONVERT_FROM_PDF.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={onClose}
                    className="flex items-center gap-2.5 py-1.5 px-2 rounded-lg text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 text-xs font-semibold"
                  >
                    <ConvertBadgeIcon type={item.iconType} direction={item.direction} />
                    <span>{item.title}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Mobile PDF Studio Accordion */}
          <div>
            <button
              type="button"
              onClick={() => setMobilePdfToolsOpen(!mobilePdfToolsOpen)}
              aria-expanded={mobilePdfToolsOpen}
              aria-label="Toggle PDF Studio options"
              className="w-full flex items-center justify-between py-2.5 px-3 rounded-lg text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 font-medium text-sm"
            >
              <span>{t('nav.pdfStudio', 'PDF Studio')}</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${mobilePdfToolsOpen ? 'rotate-180 text-blue-600' : ''}`}
              />
            </button>

            {mobilePdfToolsOpen && (
              <div className="mt-2 pl-3 space-y-4 ml-1 text-xs">
                {/* 1. Page Assembly & Structure */}
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                    <span>Page Assembly &amp; Structure</span>
                  </div>
                  <div className="space-y-1">
                    {PAGE_OPS_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <CategorySquareIcon category="organize" iconKey={item.iconKey || 'organize'} />
                        <span className="font-medium">{item.title}</span>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* 2. Convert to PDF */}
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                    <span>Convert to PDF</span>
                  </div>
                  <div className="space-y-1">
                    {CONVERT_TO_PDF_STUDIO.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <ConvertBadgeIcon type={item.iconType || 'word'} direction={item.direction} />
                        <span className="font-medium">{item.title}</span>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* 3. Convert from PDF */}
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                    <span>Convert from PDF</span>
                  </div>
                  <div className="space-y-1">
                    {CONVERT_FROM_PDF_STUDIO.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <ConvertBadgeIcon type={item.iconType || 'word'} direction={item.direction} />
                        <span className="font-medium">{item.title}</span>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* 3. Edit & Security */}
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>Edit, Style &amp; Security</span>
                  </div>
                  <div className="space-y-1">
                    {EDIT_SECURITY_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <CategorySquareIcon category={item.iconKey === 'compress' ? 'optimize' : item.iconKey === 'protect' || item.iconKey === 'unlock' || item.iconKey === 'compare' ? 'security' : 'edit'} iconKey={item.iconKey || 'edit'} />
                        <span className="font-medium">{item.title}</span>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* 4. AI File Intelligence */}
                <div className="p-2.5 rounded-xl bg-brand-50/70 dark:bg-brand-950/40 border border-brand-200/80 dark:border-brand-900/60">
                  <div className="text-[11px] font-bold uppercase text-brand-800 dark:text-brand-400 mb-2 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-600" />
                    <span>AI File Intelligence Suite</span>
                  </div>
                  <div className="space-y-1">
                    {AI_STUDIO_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-800 dark:text-slate-100 hover:text-brand-600 dark:hover:text-brand-400 rounded-lg bg-white/80 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-900"
                      >
                        <CategorySquareIcon category="intelligence" iconKey={item.iconKey || 'analyzer'} />
                        <span className="font-semibold">{item.title}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Mobile Image Studio Accordion */}
          <div>
            <button
              type="button"
              onClick={() => setMobileImageToolsOpen(!mobileImageToolsOpen)}
              aria-expanded={mobileImageToolsOpen}
              aria-label="Toggle Image Studio and Tools options"
              className="w-full flex items-center justify-between py-2.5 px-3 rounded-lg text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 font-medium text-sm"
            >
              <div className="flex items-center gap-2">
                <span>Image Studio &amp; Tools</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-400 border border-amber-200 dark:border-amber-800/70">
                  Lossless
                </span>
              </div>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${mobileImageToolsOpen ? 'rotate-180 text-brand-600' : ''}`}
              />
            </button>

            {mobileImageToolsOpen && (
              <div className="mt-2 pl-3 space-y-4 ml-1 text-xs">
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                    <span>Format Conversion</span>
                  </div>
                  <div className="space-y-1">
                    {IMAGE_CONVERT_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <ImageSquareIcon iconKey={item.iconKey} />
                        <div>
                          <span className="font-semibold text-xs block text-slate-800 dark:text-slate-100">{item.title}</span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 block">{item.desc}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-pink-500" />
                    <span>Dimensions &amp; Sizing</span>
                  </div>
                  <div className="space-y-1">
                    {IMAGE_MODIFY_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <ImageSquareIcon iconKey={item.iconKey} />
                        <div>
                          <span className="font-semibold text-xs block text-slate-800 dark:text-slate-100">{item.title}</span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 block">{item.desc}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>Optimize &amp; Batch</span>
                  </div>
                  <div className="space-y-1">
                    {IMAGE_OPTIMIZE_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <ImageSquareIcon iconKey={item.iconKey} />
                        <div>
                          <span
                            className={`font-semibold text-xs block ${
                              item.highlightGreen ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            {item.title}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 block">{item.desc}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2">
            {isAuthenticated ? (
              <>
                {isAdmin && (
                  <Link
                    to="/admin"
                    id="mobile-drawer-admin-link"
                    onClick={onClose}
                    className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 hover:bg-amber-100/80 dark:hover:bg-amber-900/60 font-bold text-sm transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>{t('nav.adminPanel', 'Admin Panel')}</span>
                  </Link>
                )}
                <Link to="/dashboard" onClick={onClose} className="btn-primary flex items-center justify-center gap-2 py-2.5 relative group">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                  <span>{t('nav.dashboard', 'Go to Dashboard')}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    onClose();
                  }}
                  className="btn-secondary text-center py-2 text-sm"
                >
                  {t('common.logout', 'Logout')}
                </button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <Link
                  to="/register"
                  onClick={onClose}
                  className="flex items-center justify-center py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-sm shadow-xs transition-all text-center"
                >
                  {t('common.register', 'Sign Up')}
                </Link>
                <Link
                  to="/login"
                  onClick={onClose}
                  className="btn-primary flex items-center justify-center py-2.5 px-3 text-sm font-bold shadow-md shadow-brand-500/20 text-center"
                >
                  {t('common.login', 'Login')}
                </Link>
              </div>
            )}
          </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(drawerContent, document.body);
};
