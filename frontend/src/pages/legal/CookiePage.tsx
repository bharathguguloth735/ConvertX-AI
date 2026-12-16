// ConvertXAI — CookiePage
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SlidersHorizontal, ShieldOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { LegalShell, LegalSection } from './LegalShell';
import { withdrawAnalyticsConsent } from '@/utils/analytics';

// ─── COOKIE POLICY ────────────────────────────────────────────────────────────

export const CookiePage: React.FC = () => {
  const [consentLevel, setConsentLevel] = useState<'all' | 'essential' | null>(() => {
    try {
      return localStorage.getItem('convertxai_cookie_consent') as 'all' | 'essential' | null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const syncConsent = () => {
      try {
        setConsentLevel(localStorage.getItem('convertxai_cookie_consent') as 'all' | 'essential' | null);
      } catch {}
    };
    window.addEventListener('convertxai_cookie_consent_changed', syncConsent);
    return () => window.removeEventListener('convertxai_cookie_consent_changed', syncConsent);
  }, []);

  const handleOpenBanner = () => {
    window.dispatchEvent(new CustomEvent('convertxai_open_cookie_banner'));
  };

  const handleWithdrawCookies = () => {
    withdrawAnalyticsConsent();
    setConsentLevel('essential');
    toast.success('Analytics cookies withdrawn. Only essential cookies are active.');
  };

  return (
    <LegalShell title="Cookie Policy" lastUpdated="December 2026" badge="🍪 Privacy Consent & Tracking">
      <div className="bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/60 rounded-xl p-4 mb-8 text-sm text-purple-800 dark:text-purple-200">
        <strong>Summary:</strong> Essential cookies keep ConvertXAI secure. Optional analytics tracking (<code className="text-xs">df_sid</code>) is disabled by default under India&apos;s Data Protection Act and never activates for minor accounts (&lt;18) or without your explicit opt-in.
      </div>
      <LegalSection title="1. What Are Cookies & Local Storage?">
        <p>Cookies and browser storage hold session tokens and your privacy preferences so authentication works reliably without forcing tracking.</p>
      </LegalSection>
      <LegalSection title="2. Cookies & Storage Keys We Use">
        <div className="space-y-4">
          <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
            <p className="font-bold text-slate-900 dark:text-white mb-2">🔒 Essential Cookies &amp; Session Keys — Always Active</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Required for authentication, CSRF/session security, and remembering your consent choice.</p>
            <table className="w-full text-xs border-collapse">
              <thead><tr className="text-left text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700"><th className="pb-2 pr-4">Key / Cookie</th><th className="pb-2 pr-4">Purpose</th><th className="pb-2">Duration</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                <tr className="border-b border-slate-100 dark:border-slate-700/60"><td className="py-1.5 pr-4 font-mono text-slate-800 dark:text-slate-200">refresh_token / access_token</td><td className="py-1.5 pr-4">HttpOnly session authentication</td><td className="py-1.5">Plan-based session</td></tr>
                <tr className="border-b border-slate-100 dark:border-slate-700/60"><td className="py-1.5 pr-4 font-mono text-slate-800 dark:text-slate-200">convertxai_cookie_consent</td><td className="py-1.5 pr-4">Stores your privacy cookie preference</td><td className="py-1.5">Until withdrawn</td></tr>
                <tr><td className="py-1.5 pr-4 font-mono text-slate-800 dark:text-slate-200">convertxai_history_stack</td><td className="py-1.5 pr-4">In-app Back button navigation context</td><td className="py-1.5">Tab session</td></tr>
              </tbody>
            </table>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
            <p className="font-bold text-slate-900 dark:text-white mb-2">📊 Analytics Telemetry — Strict Opt-In (Off by Default)</p>
            <table className="w-full text-xs border-collapse">
              <thead><tr className="text-left text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700"><th className="pb-2 pr-4">Key</th><th className="pb-2 pr-4">Purpose</th><th className="pb-2">Condition</th></tr></thead>
              <tbody>
                <tr><td className="py-1.5 pr-4 font-mono">df_sid</td><td className="py-1.5 pr-4">Anonymous tab-scoped page &amp; tool metrics</td><td className="py-1.5">Only when accepted (&ge;18)</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </LegalSection>
      <LegalSection title="3. Managing or Withdrawing Preferences (Permission Wapas)">
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4 space-y-3">
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
            Current preference:{' '}
            <strong className="text-slate-900 dark:text-white">
              {consentLevel === 'all' ? 'All Cookies (Analytics Enabled)' : consentLevel === 'essential' ? 'Essential Only (Analytics Off)' : 'Not Yet Accepted (Analytics Off)'}
            </strong>
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleOpenBanner}
              className="btn-primary text-xs px-4 py-2 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Manage Cookie Preferences
            </button>
            <button
              type="button"
              onClick={handleWithdrawCookies}
              className="btn-secondary text-xs px-4 py-2 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldOff className="w-3.5 h-3.5" />
              Withdraw Analytics Consent (Essential Only)
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Signed-in users can also withdraw consent and manage data privacy rights anytime inside{' '}
            <Link to="/dashboard/settings" className="text-brand-600 font-semibold hover:underline">Dashboard → Settings → Privacy &amp; Data Rights</Link>.
          </p>
        </div>
      </LegalSection>
      <LegalSection title="4. Third-Party Cookies">
        <p>Razorpay may set functional security cookies strictly during checkout flows, governed by Razorpay&apos;s own privacy notice.</p>
      </LegalSection>
    </LegalShell>
  );
};

export default CookiePage;
