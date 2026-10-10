import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ArrowRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  IMAGE_CONVERT_TOOLS,
  IMAGE_MODIFY_TOOLS,
  IMAGE_OPTIMIZE_TOOLS,
  ImageSquareIcon,
} from './navConstants';
import { DropdownPortal } from './DropdownPortal';

interface ImageToolsDropdownProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  dropdownRef: React.RefObject<HTMLDivElement>;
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
  const buttonRef = useRef<HTMLButtonElement>(null);

  const isActive =
    isOpen ||
    (currentPath.startsWith('/tools/image') && !currentPath.includes('/pdf/'));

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
      >
        <span>Image Converter</span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-blue-600' : 'text-slate-400'
          }`}
        />
      </button>

      <DropdownPortal
        anchorRef={buttonRef as React.RefObject<HTMLElement>}
        isOpen={isOpen}
        align="right"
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
              className="mt-2 w-[720px] max-w-[92vw] bg-white rounded-2xl shadow-2xl border border-slate-200/80 p-6 text-slate-900"
            >
              {/* Caret */}
              <div className="absolute -top-2 right-24 w-4 h-4 bg-white border-t border-l border-slate-200/80 transform rotate-45" />

            <div className="relative z-10">
              <div className="grid grid-cols-3 gap-6">
                {/* 1. CONVERT IMAGES */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      CONVERT IMAGES
                    </h3>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/60">
                      Fast
                    </span>
                  </div>
                  <div className="space-y-1">
                    {IMAGE_CONVERT_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-slate-50 transition-colors group cursor-pointer"
                      >
                        <ImageSquareIcon iconKey={item.iconKey} />
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-xs text-slate-800 group-hover:text-blue-600 transition-colors">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-400 leading-tight truncate">
                            {item.desc}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* 2. MODIFY & TRANSFORM */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      MODIFY & TRANSFORM
                    </h3>
                  </div>
                  <div className="space-y-1">
                    {IMAGE_MODIFY_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-slate-50 transition-colors group cursor-pointer"
                      >
                        <ImageSquareIcon iconKey={item.iconKey} />
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-xs text-slate-800 group-hover:text-blue-600 transition-colors">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-400 leading-tight truncate">
                            {item.desc}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* 3. OPTIMIZE & EXTRACT */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      OPTIMIZE & EXTRACT
                    </h3>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                      Pro
                    </span>
                  </div>
                  <div className="space-y-1">
                    {IMAGE_OPTIMIZE_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-start gap-2.5 p-2 rounded-xl hover:bg-slate-50 transition-colors group cursor-pointer"
                      >
                        <ImageSquareIcon iconKey={item.iconKey} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-semibold text-xs transition-colors ${
                                item.highlightGreen
                                  ? 'text-emerald-700 font-bold group-hover:text-emerald-800'
                                  : 'text-slate-800 group-hover:text-blue-600'
                              }`}
                            >
                              {item.title}
                            </span>
                            {item.highlightGreen && (
                              <span className="text-[9px] font-bold px-1 py-0.2 rounded bg-emerald-100 text-emerald-800">
                                -85%
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 leading-tight truncate">
                            {item.desc}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>

              {/* Bottom quick banner */}
              <div className="border-t border-slate-100 pt-3.5 mt-4 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-slate-500">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>High-fidelity image conversions with metadata preservation</span>
                </div>
                <Link
                  to="/tools/batch-converter"
                  onClick={onClose}
                  className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-700 transition-colors group"
                >
                  <span>Batch Process Files</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              </div>
            </div>
            </motion.div>
          )}
        </AnimatePresence>
      </DropdownPortal>
    </div>
  );
};
