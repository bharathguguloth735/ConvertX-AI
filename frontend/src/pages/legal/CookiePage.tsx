// DocuFlow AI — CookiePage
import React from 'react';
import { LegalShell, LegalSection } from './LegalShell';

// ─── COOKIE POLICY ────────────────────────────────────────────────────────────

export const CookiePage: React.FC = () => (
  <LegalShell title="Cookie Policy" lastUpdated="September 2026" badge="🍪 Cookie Preferences & Tracking">
    <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 mb-8 text-sm text-purple-800">
      <strong>Summary:</strong> Essential cookies keep the site working. Optional analytics cookies are only set with your consent.
    </div>
    <LegalSection title="1. What Are Cookies?">
      <p>Cookies are small text files stored on your device by your browser. They help websites remember your session and preferences.</p>
    </LegalSection>
    <LegalSection title="2. Cookies We Use">
      <div className="space-y-4">
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <p className="font-bold text-slate-900 mb-2">🔒 Essential Cookies — Always Active</p>
          <p className="text-xs text-slate-500 mb-3">Required for the site to function. Cannot be disabled.</p>
          <table className="w-full text-xs border-collapse">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="pb-2 pr-4">Cookie</th><th className="pb-2 pr-4">Purpose</th><th className="pb-2">Duration</th></tr></thead>
            <tbody>
              <tr className="border-b border-slate-100"><td className="py-1.5 pr-4 font-mono">auth_token</td><td className="py-1.5 pr-4">Keeps you logged in</td><td className="py-1.5">30 days</td></tr>
              <tr className="border-b border-slate-100"><td className="py-1.5 pr-4 font-mono">session</td><td className="py-1.5 pr-4">Session security</td><td className="py-1.5">Session</td></tr>
              <tr><td className="py-1.5 pr-4 font-mono">cookie_consent</td><td className="py-1.5 pr-4">Stores your cookie choice</td><td className="py-1.5">1 year</td></tr>
            </tbody>
          </table>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <p className="font-bold text-slate-900 mb-2">📊 Analytics Cookies — Optional (requires consent)</p>
          <table className="w-full text-xs border-collapse">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="pb-2 pr-4">Cookie</th><th className="pb-2 pr-4">Purpose</th><th className="pb-2">Duration</th></tr></thead>
            <tbody>
              <tr className="border-b border-slate-100"><td className="py-1.5 pr-4 font-mono">_analytics</td><td className="py-1.5 pr-4">Page views and usage analytics</td><td className="py-1.5">1 year</td></tr>
              <tr><td className="py-1.5 pr-4 font-mono">_sentry</td><td className="py-1.5 pr-4">Error tracking</td><td className="py-1.5">Session</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </LegalSection>
    <LegalSection title="3. Managing Preferences">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Click <strong>"Cookie Settings"</strong> in the site footer at any time.</li>
        <li>Clear cookies via your browser settings (you will be logged out).</li>
        <li>Use your browser's built-in privacy controls.</li>
      </ul>
    </LegalSection>
    <LegalSection title="4. Third-Party Cookies">
      <p>Razorpay may set cookies on their checkout pages, governed by Razorpay's own cookie policy.</p>
    </LegalSection>
    <LegalSection title="5. Updates">
      <p>We may update this policy when we add or change cookies. The "Last Updated" date will reflect any changes.</p>
    </LegalSection>
  </LegalShell>
);

export default CookiePage;
