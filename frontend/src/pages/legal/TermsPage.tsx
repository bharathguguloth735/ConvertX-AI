// ConvertXAI — TermsPage
import React from 'react';
import { Link } from 'react-router-dom';
import { LegalShell, LegalSection } from './LegalShell';

// ─── TERMS OF SERVICE ─────────────────────────────────────────────────────────

export const TermsPage: React.FC = () => (
  <LegalShell title="Terms of Service" lastUpdated="December 2026" badge="📜 User Agreement & DPDP Terms">
    <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl p-4 mb-8 text-sm text-amber-800 dark:text-amber-200">
      <strong>Summary:</strong> Use ConvertXAI lawfully. You own your files. The service is provided "as is". We may suspend accounts that violate these terms.
    </div>
    <LegalSection title="1. Acceptance">
      <p>By using ConvertXAI ("the Service"), you agree to these Terms. If you do not agree, please do not use the Service. The Service is operated by <strong>ConvertXAI</strong>, India.</p>
    </LegalSection>
    <LegalSection title="2. What We Provide">
      <p>AI-powered document tools: PDF conversion, editing, compression, image/audio/video processing, and AI-based document analysis. Some features require a paid account.</p>
    </LegalSection>
    <LegalSection title="3. Your Account & Eligibility (DPDP Act Section 9)">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>You must be at least <strong>18 years of age</strong> to register independently, or have verifiable parent/legal guardian consent under Section 9 of India&apos;s DPDP Act, 2023.</li>
        <li>Provide accurate information when registering and keep your password secure.</li>
        <li>Notify us immediately at <a href="mailto:support@ConvertXAI.com" className="text-brand-600 hover:underline">support@ConvertXAI.com</a> or <a href="mailto:grievance@ConvertXAI.com" className="text-brand-600 hover:underline">grievance@ConvertXAI.com</a> if you suspect unauthorized access.</li>
        <li>One account per person.</li>
      </ul>
    </LegalSection>
    <LegalSection title="4. Acceptable Use">
      <p>You must not:</p>
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Upload files containing illegal content, malware, or copyright-infringing material.</li>
        <li>Process documents you do not have permission to process.</li>
        <li>Reverse-engineer, scrape, or abuse the Service.</li>
        <li>Use automated scripts beyond your plan limits.</li>
        <li>Impersonate any person or entity.</li>
        <li>Use the Service for any unlawful purpose under Indian or applicable international law.</li>
      </ul>
    </LegalSection>
    <LegalSection title="5. Your Files">
      <p>You own your files. By uploading, you grant us a limited, temporary license to process them to deliver the requested service. We do not use your files to train AI models. Files are deleted automatically after processing.</p>
    </LegalSection>
    <LegalSection title="6. Intellectual Property">
      <p>The ConvertXAI platform, brand, and software are our property. You may not copy, modify, or distribute them without written permission.</p>
    </LegalSection>
    <LegalSection title="7. Payments">
      <p>Paid plans are billed recurring via Razorpay. You can cancel anytime — see our <Link to="/cancellation" className="text-indigo-600 hover:underline">Cancellation Policy</Link> and <Link to="/refund" className="text-indigo-600 hover:underline">Refund Policy</Link>.</p>
    </LegalSection>
    <LegalSection title="8. Disclaimer">
      <p>The Service is provided <strong>"as is"</strong> without warranty of any kind. We do not guarantee uninterrupted service or accuracy of AI-generated results. You use the Service at your own risk.</p>
    </LegalSection>
    <LegalSection title="9. Limitation of Liability">
      <p>To the fullest extent permitted by law, ConvertXAI shall not be liable for indirect or consequential damages. Our total liability shall not exceed the amount you paid us in the preceding 30 days.</p>
    </LegalSection>
    <LegalSection title="10. Governing Law & DPDP Grievance Redressal">
      <p>These Terms are governed by the laws of India, including the Digital Personal Data Protection Act, 2023. Disputes shall be resolved in the courts of <strong>Hyderabad, Telangana</strong>, India. Data privacy grievances may be sent to our Grievance Officer at <a href="mailto:grievance@ConvertXAI.com" className="text-brand-600 hover:underline">grievance@ConvertXAI.com</a> or via <Link to="/contact?subject=grievance" className="text-brand-600 hover:underline">Contact → DPDP Grievance</Link>.</p>
    </LegalSection>
    <LegalSection title="11. Changes">
      <p>We may update these Terms. Registered users will be notified of significant changes by email. Continued use constitutes acceptance.</p>
    </LegalSection>
  </LegalShell>
);

export default TermsPage;
