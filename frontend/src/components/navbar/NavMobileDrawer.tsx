import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CONVERT_TO_PDF,
  CONVERT_FROM_PDF,
  ORGANIZE_PDF_TOOLS,
  OPTIMIZE_PDF_TOOLS,
  EDIT_PDF_TOOLS,
  SECURITY_PDF_TOOLS,
  INTELLIGENCE_PDF_TOOLS,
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
  onLogout: () => void;
}

export const NavMobileDrawer: React.FC<NavMobileDrawerProps> = ({
  isOpen,
  onClose,
  isAuthenticated,
  onLogout,
}) => {
  const [mobileConvertToOpen, setMobileConvertToOpen] = useState(false);
  const [mobileConvertFromOpen, setMobileConvertFromOpen] = useState(false);
  const [mobilePdfToolsOpen, setMobilePdfToolsOpen] = useState(false);
  const [mobileImageToolsOpen, setMobileImageToolsOpen] = useState(false);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="md:hidden bg-white/98 backdrop-blur-2xl border-b border-slate-200 px-3 sm:px-4 py-3 space-y-1 max-h-[80vh] overflow-y-auto overflow-x-hidden shadow-xl text-slate-800 w-full"
        >
          <Link
            to="/"
            className="block py-2.5 px-3 rounded-lg text-slate-700 hover:text-slate-900 hover:bg-slate-100 font-medium text-sm"
            onClick={onClose}
          >
            Home
          </Link>
          <Link
            to="/tools"
            className="block py-2.5 px-3 rounded-lg text-slate-700 hover:text-slate-900 hover:bg-slate-100 font-medium text-sm"
            onClick={onClose}
          >
            All Tools
          </Link>

          {/* Mobile Convert to PDF Accordion */}
          <div>
            <button
              onClick={() => setMobileConvertToOpen(!mobileConvertToOpen)}
              aria-expanded={mobileConvertToOpen}
              aria-label="Toggle Convert to PDF options"
              className="w-full flex items-center justify-between py-2.5 px-3 rounded-lg text-slate-700 hover:text-slate-900 hover:bg-slate-100 font-medium text-sm"
            >
              <span>Convert to PDF</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${mobileConvertToOpen ? 'rotate-180 text-blue-600' : ''}`}
              />
            </button>

            {mobileConvertToOpen && (
              <div className="mt-2 pl-3 space-y-1 border-l border-slate-200 ml-3">
                {CONVERT_TO_PDF.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={onClose}
                    className="flex items-center gap-2.5 py-1.5 px-2 rounded-lg text-slate-700 hover:text-blue-600 hover:bg-slate-100/80 text-xs font-semibold"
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
              onClick={() => setMobileConvertFromOpen(!mobileConvertFromOpen)}
              aria-expanded={mobileConvertFromOpen}
              aria-label="Toggle Convert from PDF options"
              className="w-full flex items-center justify-between py-2.5 px-3 rounded-lg text-slate-700 hover:text-slate-900 hover:bg-slate-100 font-medium text-sm"
            >
              <span>Convert from PDF</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${mobileConvertFromOpen ? 'rotate-180 text-blue-600' : ''}`}
              />
            </button>

            {mobileConvertFromOpen && (
              <div className="mt-2 pl-3 space-y-1 border-l border-slate-200 ml-3">
                {CONVERT_FROM_PDF.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={onClose}
                    className="flex items-center gap-2.5 py-1.5 px-2 rounded-lg text-slate-700 hover:text-blue-600 hover:bg-slate-100/80 text-xs font-semibold"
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
              onClick={() => setMobilePdfToolsOpen(!mobilePdfToolsOpen)}
              aria-expanded={mobilePdfToolsOpen}
              aria-label="Toggle PDF Studio options"
              className="w-full flex items-center justify-between py-2.5 px-3 rounded-lg text-slate-700 hover:text-slate-900 hover:bg-slate-100 font-medium text-sm"
            >
              <span>PDF Studio (All Features)</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${mobilePdfToolsOpen ? 'rotate-180 text-blue-600' : ''}`}
              />
            </button>

            {mobilePdfToolsOpen && (
              <div className="mt-2 pl-3 space-y-4 border-l border-slate-200 ml-3 text-xs">
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500 mb-2">Manage & Organize</div>
                  <div className="space-y-1">
                    {ORGANIZE_PDF_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-600 hover:text-blue-600 rounded-lg hover:bg-slate-50"
                      >
                        <CategorySquareIcon category="organize" iconKey={item.iconKey} />
                        <span className="font-medium">{item.title}</span>
                      </Link>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500 mb-2">Compress & Optimize</div>
                  <div className="space-y-1">
                    {OPTIMIZE_PDF_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-600 hover:text-blue-600 rounded-lg hover:bg-slate-50"
                      >
                        <CategorySquareIcon category="optimize" iconKey={item.iconKey} />
                        <span className={`font-medium ${item.highlightRed ? 'text-red-600 font-bold' : ''}`}>{item.title}</span>
                      </Link>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500 mb-2">Edit & Annotate</div>
                  <div className="space-y-1">
                    {EDIT_PDF_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-600 hover:text-blue-600 rounded-lg hover:bg-slate-50"
                      >
                        <CategorySquareIcon category="edit" iconKey={item.iconKey} />
                        <span className="font-medium">{item.title}</span>
                      </Link>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500 mb-2">Security & Privacy</div>
                  <div className="space-y-1">
                    {SECURITY_PDF_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-600 hover:text-blue-600 rounded-lg hover:bg-slate-50"
                      >
                        <CategorySquareIcon category="security" iconKey={item.iconKey} />
                        <span className="font-medium">{item.title}</span>
                      </Link>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500 mb-2">AI Intelligence</div>
                  <div className="space-y-1">
                    {INTELLIGENCE_PDF_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-600 hover:text-blue-600 rounded-lg hover:bg-slate-50"
                      >
                        <CategorySquareIcon category="intelligence" iconKey={item.iconKey} />
                        <span className="font-medium">{item.title}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Mobile Image Converter Accordion */}
          <div>
            <button
              onClick={() => setMobileImageToolsOpen(!mobileImageToolsOpen)}
              aria-expanded={mobileImageToolsOpen}
              aria-label="Toggle Image Converter and Tools options"
              className="w-full flex items-center justify-between py-2.5 px-3 rounded-lg text-slate-700 hover:text-slate-900 hover:bg-slate-100 font-medium text-sm"
            >
              <div className="flex items-center gap-2">
                <span>Image Converter & Tools</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                  New
                </span>
              </div>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${mobileImageToolsOpen ? 'rotate-180 text-blue-600' : ''}`}
              />
            </button>

            {mobileImageToolsOpen && (
              <div className="mt-2 pl-3 space-y-4 border-l border-slate-200 ml-3 text-xs">
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500 mb-2">Convert Images</div>
                  <div className="space-y-1">
                    {IMAGE_CONVERT_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-600 hover:text-blue-600 rounded-lg hover:bg-slate-50"
                      >
                        <ImageSquareIcon iconKey={item.iconKey} />
                        <div>
                          <span className="font-semibold text-xs block text-slate-800">{item.title}</span>
                          <span className="text-[10px] text-slate-500 block">{item.desc}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500 mb-2">Modify & Transform</div>
                  <div className="space-y-1">
                    {IMAGE_MODIFY_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-600 hover:text-blue-600 rounded-lg hover:bg-slate-50"
                      >
                        <ImageSquareIcon iconKey={item.iconKey} />
                        <div>
                          <span className="font-semibold text-xs block text-slate-800">{item.title}</span>
                          <span className="text-[10px] text-slate-500 block">{item.desc}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500 mb-2">Optimize & Extract</div>
                  <div className="space-y-1">
                    {IMAGE_OPTIMIZE_TOOLS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onClose}
                        className="flex items-center gap-2 py-1 px-1.5 text-slate-600 hover:text-blue-600 rounded-lg hover:bg-slate-50"
                      >
                        <ImageSquareIcon iconKey={item.iconKey} />
                        <div>
                          <span
                            className={`font-semibold text-xs block ${
                              item.highlightGreen ? 'text-emerald-700 font-bold' : 'text-slate-800'
                            }`}
                          >
                            {item.title}
                          </span>
                          <span className="text-[10px] text-slate-500 block">{item.desc}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 flex flex-col gap-2">
            {isAuthenticated ? (
              <>
                <Link to="/dashboard" onClick={onClose} className="btn-primary flex items-center justify-center gap-2 py-2.5 relative group">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                  <span>Go to Dashboard</span>
                </Link>
                <button
                  onClick={() => {
                    onLogout();
                    onClose();
                  }}
                  className="btn-secondary text-center py-2 text-sm"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/about" onClick={onClose} className="btn-secondary text-center py-2.5">
                  About Us
                </Link>
                <Link to="/register" onClick={onClose} className="btn-primary text-center py-2.5">
                  Get Started Free
                </Link>
              </>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
