import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ORGANIZE_PDF_TOOLS,
  OPTIMIZE_PDF_TOOLS,
  CONVERT_TO_PDF,
  CONVERT_FROM_PDF,
  EDIT_PDF_TOOLS,
  SECURITY_PDF_TOOLS,
  INTELLIGENCE_PDF_TOOLS,
  CategorySquareIcon,
  ConvertBadgeIcon,
} from './navConstants';
import { DropdownPortal } from './DropdownPortal';

interface PdfStudioDropdownProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  dropdownRef: React.RefObject<HTMLDivElement>;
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
  const buttonRef = useRef<HTMLButtonElement>(null);

  const isActive =
    isOpen ||
    (currentPath.startsWith('/tools/pdf') && !currentPath.includes('/pdf/convert'));

  return (
    <div
      ref={dropdownRef}
      className="relative"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <button
        ref={buttonRef}
        onClick={onToggle}
        className={`inline-flex items-center gap-1.5 py-1 px-2.5 rounded-lg transition-colors cursor-pointer ${
          isActive
            ? 'text-blue-600 bg-blue-50 font-semibold'
            : 'hover:text-blue-600 hover:bg-slate-100/80'
        }`}
        id="pdf-tools-menu-trigger"
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <span>PDF Studio</span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-blue-600' : 'text-slate-400'
          }`}
        />
      </button>

      <DropdownPortal
        anchorRef={buttonRef as React.RefObject<HTMLElement>}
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
              <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-4 h-4 bg-white rotate-45 border-t border-l border-slate-200/90 shadow-xs" />

              <div className="relative bg-white rounded-2xl shadow-[0_25px_70px_-15px_rgba(0,0,0,0.35)] border border-slate-200/90 p-7 w-[1040px] max-w-[95vw] text-slate-800">
              <div className="grid grid-cols-6 gap-6">
                {/* 1. MANAGE & ORGANIZE */}
                <div>
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                    MANAGE & ORGANIZE
                  </h3>
                  <div className="space-y-1">
                    {ORGANIZE_PDF_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2.5 py-1.5 px-2 rounded-lg hover:bg-slate-50 transition-colors group cursor-pointer"
                      >
                        <CategorySquareIcon category="organize" iconKey={item.iconKey} />
                        <span className="font-semibold text-xs text-slate-800 group-hover:text-blue-600 transition-colors whitespace-nowrap">
                          {item.title}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* 2. COMPRESS & OPTIMIZE */}
                <div>
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                    COMPRESS & OPTIMIZE
                  </h3>
                  <div className="space-y-1">
                    {OPTIMIZE_PDF_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2.5 py-1.5 px-2 rounded-lg hover:bg-slate-50 transition-colors group cursor-pointer"
                      >
                        <CategorySquareIcon category="optimize" iconKey={item.iconKey} />
                        <span
                          className={`text-xs transition-colors whitespace-nowrap ${
                            item.highlightRed
                              ? 'text-red-600 font-bold hover:text-red-700'
                              : 'font-semibold text-slate-800 group-hover:text-blue-600'
                          }`}
                        >
                          {item.title}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* 3. CONVERT TO PDF */}
                <div>
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                    CONVERT TO PDF
                  </h3>
                  <div className="space-y-1">
                    {CONVERT_TO_PDF.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2.5 py-1.5 px-2 rounded-lg hover:bg-slate-50 transition-colors group cursor-pointer"
                      >
                        <ConvertBadgeIcon type={item.iconType} direction={item.direction} />
                        <span className="font-semibold text-xs text-slate-800 group-hover:text-blue-600 transition-colors whitespace-nowrap">
                          {item.title}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* 4. CONVERT FROM PDF */}
                <div>
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                    CONVERT FROM PDF
                  </h3>
                  <div className="space-y-1">
                    {CONVERT_FROM_PDF.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2.5 py-1.5 px-2 rounded-lg hover:bg-slate-50 transition-colors group cursor-pointer"
                      >
                        <ConvertBadgeIcon type={item.iconType} direction={item.direction} />
                        <span className="font-semibold text-xs text-slate-800 group-hover:text-blue-600 transition-colors whitespace-nowrap">
                          {item.title}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* 5. EDIT & ANNOTATE */}
                <div>
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                    EDIT & ANNOTATE
                  </h3>
                  <div className="space-y-1">
                    {EDIT_PDF_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2.5 py-1.5 px-2 rounded-lg hover:bg-slate-50 transition-colors group cursor-pointer"
                      >
                        <CategorySquareIcon category="edit" iconKey={item.iconKey} />
                        <span className="font-semibold text-xs text-slate-800 group-hover:text-blue-600 transition-colors whitespace-nowrap">
                          {item.title}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* 6. SECURITY & PRIVACY */}
                <div>
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                    SECURITY & PRIVACY
                  </h3>
                  <div className="space-y-1">
                    {SECURITY_PDF_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2.5 py-1.5 px-2 rounded-lg hover:bg-slate-50 transition-colors group cursor-pointer"
                      >
                        <CategorySquareIcon category="security" iconKey={item.iconKey} />
                        <span className="font-semibold text-xs text-slate-800 group-hover:text-blue-600 transition-colors whitespace-nowrap">
                          {item.title}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>

              {/* 7. AI & INTELLIGENCE (Bottom row) */}
              <div className="border-t border-slate-100 pt-4 mt-4">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                  AI INTELLIGENCE
                </h3>
                <div className="flex flex-wrap items-center gap-6">
                  {INTELLIGENCE_PDF_TOOLS.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={onClose}
                      className="flex items-center gap-2.5 py-1.5 px-2 rounded-lg hover:bg-slate-50 transition-colors group cursor-pointer"
                    >
                      <CategorySquareIcon category="intelligence" iconKey={item.iconKey} />
                      <span className="font-semibold text-xs text-slate-800 group-hover:text-blue-600 transition-colors">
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
