// ConvertXAI — Legal Shell
import React from 'react';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';

// ─── LEGAL PAGE SHELL ─────────────────────────────────────────────────────────

const LegalShell: React.FC<{ title: string; lastUpdated: string; badge?: string; children: React.ReactNode }> = ({
  title, lastUpdated, badge, children,
}) => {
  return (
  <div className="relative z-10 bg-transparent text-slate-800 dark:text-slate-100 transition-colors duration-200">
    {/* Decorative gradient blob */}
    <div className="absolute top-0 right-0 w-[480px] h-[340px] pointer-events-none opacity-35 dark:opacity-20 bg-[radial-gradient(ellipse_at_top_right,rgba(239,68,68,0.022)_0%,transparent_65%)]" />
    <div className="absolute top-0 left-0 w-[340px] h-[260px] pointer-events-none opacity-30 dark:opacity-15 bg-[radial-gradient(ellipse_at_top_left,rgba(220,38,38,0.018)_0%,transparent_65%)]" />

    {/* Hero Header */}
    <div className="pt-20 pb-5 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500 mb-4">
          <Link to="/" className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors font-medium">Home</Link>
          <span className="text-slate-300 dark:text-slate-700">/</span>
          <span className="text-slate-700 dark:text-slate-200 font-semibold">{title}</span>
        </div>

        {/* Badge + Title */}
        {badge && (
          <div className="flex items-center gap-3 mb-2.5">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800 shadow-2xs">
              {badge}
            </span>
          </div>
        )}
        <h1 className="text-4xl sm:text-5xl font-black text-slate-900 dark:text-white mb-2 tracking-tight">
          {title}
        </h1>
        <p className="text-sm text-slate-400 dark:text-slate-500 font-medium">
          Last updated: <span className="text-slate-600 dark:text-slate-300 font-semibold">{lastUpdated}</span>
        </p>
      </div>
    </div>

    {/* Content */}
    <div className="px-4 sm:px-6 pt-2 pb-16 md:pb-8">
      <div className="max-w-3xl mx-auto">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm divide-y divide-slate-100 dark:divide-slate-800">
          {children}
        </div>

        {/* Footer contact strip */}
        <div className="mt-8 rounded-2xl bg-gradient-to-r from-brand-50 to-purple-50 dark:from-slate-900 dark:to-slate-850 border border-brand-100 dark:border-slate-800 p-5 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-slate-800 dark:text-white mb-0.5">Have a question about this policy?</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Our team will respond within 2 business days.</p>
          </div>
          <Link
            to="/contact?subject=legal"
            className="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Contact Support</span>
          </Link>
        </div>
      </div>
    </div>
  </div>
  );
};

const LegalSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="px-8 sm:px-10 py-7 first:pt-8 last:pb-8">
    <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2.5">
      <span className="inline-block w-1 h-5 rounded-full bg-gradient-to-b from-brand-500 to-purple-500 shrink-0" />
      {title}
    </h2>
    <div className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed space-y-3">{children}</div>
  </section>
);

export { LegalShell, LegalSection };
export default LegalShell;
