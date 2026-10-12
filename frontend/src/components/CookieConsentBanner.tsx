import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Settings2, Shield, BarChart2, ChevronDown, ChevronUp } from 'lucide-react';
import { Link } from 'react-router-dom';

type ConsentLevel = 'all' | 'essential' | null;
const STORAGE_KEY = 'docuflow_cookie_consent';

export const CookieConsentBanner: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(true);

  useEffect(() => {
    const consent = localStorage.getItem(STORAGE_KEY);
    if (!consent) {
      const t = setTimeout(() => setVisible(true), 500);
      return () => clearTimeout(t);
    }
  }, []);

  useEffect(() => {
    const handleOpen = () => {
      setVisible(true);
      setExpanded(true);
    };
    window.addEventListener('docuflow_open_cookie_banner', handleOpen);
    return () => window.removeEventListener('docuflow_open_cookie_banner', handleOpen);
  }, []);

  const save = (level: ConsentLevel) => {
    if (level) localStorage.setItem(STORAGE_KEY, level);
    setVisible(false);
    setExpanded(false);
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 280, damping: 26 }}
          className="fixed bottom-4 left-4 right-4 z-[9999] sm:bottom-5 sm:left-5 sm:right-5 md:left-auto md:right-5 md:max-w-[480px]"
          role="dialog"
          aria-label="Cookie consent"
        >
          <div
            className="w-full rounded-2xl overflow-hidden shadow-2xl"
            style={{
              background: 'rgba(255,255,255,0.97)',
              backdropFilter: 'blur(20px)',
              border: '1px solid rgba(59,91,252,0.15)',
              boxShadow: '0 8px 40px rgba(59,91,252,0.12), 0 2px 8px rgba(0,0,0,0.08)',
            }}
          >
            {/* Top accent bar */}
            <div className="h-1 w-full" style={{ background: 'linear-gradient(90deg, #3b5bfc 0%, #d946ef 50%, #06b6d4 100%)' }} />

            {/* Main content */}
            <div className="p-4 sm:p-5">
              <div className="flex items-start gap-3 mb-3">
                {/* Icon */}
                <div
                  className="flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-lg"
                  style={{ background: 'linear-gradient(135deg, #eff2ff, #f5e9ff)' }}
                >
                  🍪
                </div>

                {/* Text */}
                <div className="flex-1 min-w-0 pr-1">
                  <p className="text-sm font-bold text-slate-900 leading-snug mb-1">
                    We use cookies
                  </p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Essential cookies keep the site working. Optional analytics help us improve DocuFlow AI.{' '}
                    <Link to="/cookies" className="font-semibold text-brand-600 hover:underline">Cookie Policy</Link>
                    {' · '}
                    <Link to="/privacy" className="font-semibold text-brand-600 hover:underline">Privacy</Link>
                  </p>
                </div>

                {/* Dismiss */}
                <button
                  onClick={() => save('essential')}
                  className="flex-shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                  aria-label="Dismiss — essential only"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setExpanded(e => !e)}
                  className="flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-brand-600 px-2.5 py-1.5 rounded-lg hover:bg-brand-50 border border-slate-200 hover:border-brand-200 transition-all"
                  aria-expanded={expanded}
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  Customize
                  {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>

                <button
                  onClick={() => save('essential')}
                  className="flex-1 text-xs font-semibold text-slate-600 py-1.5 px-3 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-all"
                >
                  Essential Only
                </button>

                <button
                  onClick={() => save('all')}
                  className="flex-1 text-xs font-bold text-white py-1.5 px-3 rounded-lg transition-all shadow-sm hover:shadow-md"
                  style={{ background: 'linear-gradient(135deg, #3b5bfc, #6366f1)' }}
                >
                  Accept All
                </button>
              </div>
            </div>

            {/* Customize Panel */}
            <AnimatePresence>
              {expanded && (
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: 'auto' }}
                  exit={{ height: 0 }}
                  transition={{ duration: 0.22, ease: 'easeInOut' }}
                  className="overflow-hidden"
                >
                  <div className="border-t border-slate-100 bg-slate-50/80 px-4 sm:px-5 pt-4 pb-3 space-y-3">

                    {/* Essential */}
                    <div className="flex items-start gap-3 bg-white rounded-xl p-3 border border-slate-200">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Shield className="w-4 h-4 text-emerald-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-slate-800">Essential Cookies</p>
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full whitespace-nowrap">
                            Always On
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                          Required for login, session security, and core functionality.
                        </p>
                      </div>
                    </div>

                    {/* Analytics */}
                    <div className="flex items-start gap-3 bg-white rounded-xl p-3 border border-slate-200">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <BarChart2 className="w-4 h-4 text-blue-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-slate-800">Analytics Cookies</p>
                          {/* Toggle */}
                          <button
                            onClick={() => setAnalyticsEnabled(v => !v)}
                            role="switch"
                            aria-checked={analyticsEnabled}
                            className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors duration-200 ${
                              analyticsEnabled ? 'bg-brand-600' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform duration-200 ${
                                analyticsEnabled ? 'translate-x-4' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                          Help us improve DocuFlow AI. No personal data is sold.
                        </p>
                      </div>
                    </div>

                    {/* Save button */}
                    <button
                      onClick={() => save(analyticsEnabled ? 'all' : 'essential')}
                      className="w-full text-xs font-bold text-white py-2 rounded-xl transition-all shadow-sm hover:shadow-md"
                      style={{ background: 'linear-gradient(135deg, #3b5bfc, #6366f1)' }}
                    >
                      Save My Preferences
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/** Hook to read current consent level anywhere in the app */
export const useCookieConsent = (): ConsentLevel => {
  return localStorage.getItem(STORAGE_KEY) as ConsentLevel;
};

export default CookieConsentBanner;
