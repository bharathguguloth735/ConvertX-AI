// DocuFlow AI — Legal Shell
import React from 'react';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';

// ─── LEGAL PAGE SHELL ─────────────────────────────────────────────────────────

const LegalShell: React.FC<{ title: string; lastUpdated: string; badge?: string; children: React.ReactNode }> = ({
  title, lastUpdated, badge, children,
}) => {
  return (
  <div className="min-h-screen relative z-10" style={{ background: 'linear-gradient(160deg, #f0f4ff 0%, #faf9ff 40%, #f8fafc 100%)' }}>
    {/* Decorative gradient blob */}
    <div className="absolute top-0 right-0 w-[600px] h-[400px] pointer-events-none" style={{ background: 'radial-gradient(ellipse at top right, rgba(59,91,252,0.08) 0%, transparent 70%)' }} />
    <div className="absolute top-0 left-0 w-[400px] h-[300px] pointer-events-none" style={{ background: 'radial-gradient(ellipse at top left, rgba(217,70,239,0.05) 0%, transparent 70%)' }} />

    {/* Hero Header */}
    <div className="pt-28 pb-8 px-4 sm:px-6 border-b border-slate-200/70">
      <div className="max-w-3xl mx-auto">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-400 mb-4">
          <Link to="/" className="hover:text-brand-600 transition-colors font-medium">Home</Link>
          <span className="text-slate-300">/</span>
          <span className="text-slate-700 font-semibold">{title}</span>
        </div>

        {/* Badge + Title */}
        {badge && (
          <div className="flex items-center gap-3 mb-2.5">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold text-brand-700 bg-brand-50 border border-brand-200 shadow-2xs">
              {badge}
            </span>
          </div>
        )}
        <h1 className="text-4xl sm:text-5xl font-black text-slate-900 mb-2 tracking-tight">
          {title}
        </h1>
        <p className="text-sm text-slate-400 font-medium">
          Last updated: <span className="text-slate-600 font-semibold">{lastUpdated}</span>
        </p>
      </div>
    </div>

    {/* Content */}
    <div className="px-4 sm:px-6 py-10">
      <div className="max-w-3xl mx-auto">
        <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm divide-y divide-slate-100">
          {children}
        </div>

        {/* Footer contact strip */}
        <div className="mt-8 rounded-2xl bg-gradient-to-r from-brand-50 to-purple-50 border border-brand-100 p-5 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-slate-800 mb-0.5">Have a question about this policy?</p>
            <p className="text-xs text-slate-500">Our team will respond within 2 business days.</p>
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
    <h2 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2.5">
      <span className="inline-block w-1 h-5 rounded-full bg-gradient-to-b from-brand-500 to-purple-500 shrink-0" />
      {title}
    </h2>
    <div className="text-slate-600 text-sm leading-relaxed space-y-3">{children}</div>
  </section>
);

export { LegalShell, LegalSection };
export default LegalShell;
