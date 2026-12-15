// ConvertXAI — PrivacyPage
import React from 'react';
import { Link } from 'react-router-dom';
import { LegalShell, LegalSection } from './LegalShell';

// ─── PRIVACY POLICY ───────────────────────────────────────────────────────────

export const PrivacyPage: React.FC = () => (
  <LegalShell title="Privacy Policy (DPDP Notice)" lastUpdated="December 2026" badge="🛡️ DPDP Act 2023 Compliant">
    <div className="bg-brand-50 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-800/60 rounded-xl p-4 mb-8 text-sm text-brand-900 dark:text-brand-200">
      <strong>DPDP Privacy Notice Summary:</strong> ConvertXAI complies with India&apos;s Digital Personal Data Protection (DPDP) Act, 2023. We collect only what is strictly necessary, auto-delete uploaded files within 2 hours, keep optional analytics off by default, protect users under 18, and never sell your personal data.
    </div>

    <LegalSection title="1. Data Fiduciary Identity & Scope">
      <p>
        ConvertXAI is operated by <strong>ConvertXAI</strong> (Hyderabad, Telangana, India) at <strong>ConvertXAI.com</strong>. We act as a Data Fiduciary under India&apos;s DPDP Act, 2023 for digital personal data processed through our web tools and APIs. General support:{' '}
        <a href="mailto:support@ConvertXAI.com" className="text-brand-600 hover:underline">support@ConvertXAI.com</a>
      </p>
    </LegalSection>

    <LegalSection title="2. Itemized Personal Data & Processing Purpose (DPDP Section 5)">
      <ul className="list-disc pl-5 space-y-1.5">
        <li><strong>Account Identity:</strong> Name, username, email, and bcrypt-hashed password — used solely for authentication, workspace access, and account security.</li>
        <li><strong>Uploaded Documents & Media:</strong> Processed strictly to execute the tool action you request and auto-deleted within 2 hours for temporary/guest files (or anytime from Dashboard → My Files).</li>
        <li><strong>Optional Usage Analytics:</strong> Disabled by default; collected only if you affirmatively opt in via the cookie banner or Privacy Settings (never enabled for users under 18).</li>
        <li><strong>Payment & Billing References:</strong> Razorpay transaction references and subscription plan status only. Card/UPI credentials remain directly with Razorpay.</li>
        <li><strong>Security & Abuse Logs:</strong> Request metadata and rate-limiting telemetry used strictly to block attacks, malware, and unauthorized access.</li>
      </ul>
      <p>We do <strong>not</strong> collect biometric identifiers, precise GPS location, or use your files to train AI models.</p>
    </LegalSection>

    <LegalSection title="3. Consent & Right to Withdraw Consent ('Permission Wapas' — Section 6)">
      <p>
        Consent for personal data processing is obtained cleanly through explicit, un-ticked affirmative choices before collection. Under Section 6(4) of the DPDP Act, withdrawing consent is as easy as giving it:
      </p>
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Visit <Link to="/dashboard/settings" className="text-brand-600 font-semibold hover:underline">Dashboard → Settings → Privacy &amp; DPDP Rights</Link> to withdraw optional analytics, marketing, or AI processing consents with one click.</li>
        <li>Visit our <Link to="/cookies" className="text-brand-600 font-semibold hover:underline">Cookie Policy &amp; Preferences</Link> page at any time to revert cookies to Essential Only.</li>
      </ul>
    </LegalSection>

    <LegalSection title="4. Grievance Officer / Contact Person (DPDP Sections 8(10) & 13)">
      <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-2 text-xs sm:text-sm">
        <p><strong>Designated Contact Person:</strong> Data Protection &amp; Grievance Officer — ConvertXAI</p>
        <p>
          <strong>Grievance Email:</strong>{' '}
          <a href="mailto:grievance@ConvertXAI.com" className="text-brand-600 font-semibold hover:underline">grievance@ConvertXAI.com</a>
          {' · '}
          <Link to="/contact?subject=grievance" className="text-brand-600 font-semibold hover:underline">Submit Grievance Ticket</Link>
        </p>
        <p><strong>Office Address:</strong> ConvertXAI Data Privacy Office, HITEC City, Hyderabad, Telangana 500081, India</p>
        <p><strong>Response SLA:</strong> Acknowledgement within <strong>48 hours</strong> and statutory resolution within <strong>30 days</strong>. If unresolved, you retain the right to approach the <strong>Data Protection Board of India (DPBI)</strong>.</p>
      </div>
    </LegalSection>

    <LegalSection title="5. Cookies & Tracking Controls">
      <p>
        Essential cookies maintain login and CSRF/session protection. Non-essential analytics (<code className="text-xs px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">df_sid</code>) never fire unless you affirmatively accept analytics cookies. Manage or withdraw tracking at any time on the <Link to="/cookies" className="text-brand-600 hover:underline">Cookie Policy</Link> page.
      </p>
    </LegalSection>

    <LegalSection title="6. Your DPDP Rights: Access, Correction & Data Deletion (Section 12)">
      <ul className="list-disc pl-5 space-y-1.5">
        <li><strong>Access &amp; Summary:</strong> Export a machine-readable JSON copy via Dashboard → Settings → Privacy &amp; DPDP Rights (or <code className="text-xs">GET /api/user/export-data</code>).</li>
        <li><strong>Correction &amp; Update:</strong> Update your name, username, and profile details in Dashboard → Settings.</li>
        <li><strong>Right to Erasure (Data Delete):</strong> Permanently purge your account, uploaded files, student/career documents, API keys, and active sessions via Dashboard → Settings → Delete Account (verified by confirmation phrase) or request manual erasure through our Grievance Officer.</li>
        <li><strong>Right to Nominate:</strong> Designate a representative to exercise rights on your behalf via written notice to <a href="mailto:grievance@ConvertXAI.com" className="text-brand-600 hover:underline">grievance@ConvertXAI.com</a>.</li>
      </ul>
    </LegalSection>

    <LegalSection title="7. Protection of Children&apos;s Data (&lt; 18 Years — DPDP Section 9)">
      <p>
        Under Section 2(f) and Section 9 of India&apos;s DPDP Act, individuals <strong>under 18 years of age</strong> are minors. Accounts for users under 18 require <strong>verifiable parent or legal guardian consent</strong> during registration. For minor accounts, behavioral tracking, optional analytics cookies, profiling, and marketing communications are <strong>strictly prohibited and locked off</strong>, and parents/guardians may withdraw consent or delete the account at any time.
      </p>
    </LegalSection>

    <LegalSection title="8. Third-Party Processors">
      <ul className="list-disc pl-5 space-y-1.5">
        <li><strong>AI Providers (Groq, Google, OpenAI):</strong> Invoked only upon explicit user AI tool requests; customer documents are not sold or used to train third-party models.</li>
        <li><strong>Razorpay:</strong> Handles payment card/UPI processing directly under PCI-DSS &amp; RBI security controls.</li>
      </ul>
    </LegalSection>

    <LegalSection title="9. Security Safeguards & Breach Notification (Sections 8(5) & 8(6))">
      <p>
        We enforce HTTPS/TLS transport encryption, bcrypt password hashing, envelope encryption helpers, HttpOnly refresh token rotation, strict RBAC &amp; resource ownership verification, path-traversal protection, malware validation, rate limiting, and automatic 2-hour temporary file purging. In the unlikely event of a personal data breach, ConvertXAI will notify the Data Protection Board of India and affected Data Principals promptly within statutory timelines (targeting within 72 hours of confirmation).
      </p>
    </LegalSection>

    <LegalSection title="10. Policy Updates">
      <p>We update this notice when processing purposes or legal requirements evolve. Check the &ldquo;Last Updated&rdquo; date above or contact our Grievance Officer for prior versions.</p>
    </LegalSection>
  </LegalShell>
);

export default PrivacyPage;
