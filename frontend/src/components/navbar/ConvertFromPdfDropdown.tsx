import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { CONVERT_FROM_PDF, ConvertBadgeIcon } from './navConstants';
import { DropdownPortal } from './DropdownPortal';

interface ConvertFromPdfDropdownProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  dropdownRef: React.RefObject<HTMLDivElement | null>;
  currentPath: string;
  currentSearch: string;
}

export const ConvertFromPdfDropdown: React.FC<ConvertFromPdfDropdownProps> = ({
  isOpen,
  onToggle,
  onClose,
  onMouseEnter,
  onMouseLeave,
  dropdownRef,
  currentPath,
  currentSearch,
}) => {
  const { t } = useTranslation();
  const buttonRef = useRef<HTMLButtonElement>(null);

  const isActive =
    isOpen ||
    (currentPath.includes('/pdf/convert') &&
      CONVERT_FROM_PDF.some((item) => currentSearch.includes(item.to.split('?')[1])));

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
        className={`inline-flex items-center gap-1.5 py-1.5 px-2 xl:px-2.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          isActive
            ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 font-semibold'
            : 'hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300'
        }`}
        id="convert-from-pdf-menu-trigger"
        aria-haspopup="true"
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close Convert from PDF menu' : 'Open Convert from PDF menu'}
      >
        <span className="whitespace-nowrap">{t('nav.convertFromPdf', 'Convert from PDF')}</span>
        <ChevronDown
          aria-hidden="true"
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : 'text-slate-400'
          }`}
        />
      </button>

      <DropdownPortal
        anchorRef={buttonRef}
        isOpen={isOpen}
        align="center"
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
              className="pt-3 pointer-events-auto"
            >
              <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-4 h-4 bg-white dark:bg-slate-900 rotate-45 border-t border-l border-slate-200/90 dark:border-slate-700 shadow-xs" />
              <div className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.3)] dark:shadow-[0_25px_60px_-15px_rgba(0,0,0,0.7)] border border-slate-200/90 dark:border-slate-800 p-5 min-w-[280px] w-max text-slate-800 dark:text-slate-200">
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-2">
                    CONVERT FROM PDF
                  </h3>
                  <div className="space-y-1">
                    {CONVERT_FROM_PDF.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-3.5 px-3 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors group cursor-pointer"
                      >
                        <ConvertBadgeIcon type={item.iconType} direction={item.direction} />
                        <span className="font-bold text-sm text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                          {item.title}
                        </span>
                      </Link>
                    ))}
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
