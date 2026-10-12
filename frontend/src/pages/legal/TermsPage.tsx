// DocuFlow AI — TermsPage
import React from 'react';
import { Link } from 'react-router-dom';
import { LegalShell, LegalSection } from './LegalShell';

// ─── TERMS OF SERVICE ─────────────────────────────────────────────────────────

export const TermsPage: React.FC = () => (
  <LegalShell title="Terms of Service" lastUpdated="September 2026" badge="📜 User Agreement & Terms">
    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-8 text-sm text-amber-800">
      <strong>Summary:</strong> Use DocuFlow AI lawfully. You own your files. The service is provided "as is". We may suspend accounts that violate these terms.
    </div>
    <LegalSection title="1. Acceptance">
      <p>By using DocuFlow AI ("the Service"), you agree to these Terms. If you do not agree, please do not use the Service. The Service is operated by <strong>DocuFlow AI</strong>, India.</p>
    </LegalSection>
    <LegalSection title="2. What We Provide">
      <p>AI-powered document tools: PDF conversion, editing, compression, image/audio/video processing, and AI-based document analysis. Some features require a paid account.</p>
    </LegalSection>
    <LegalSection title="3. Your Account">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Provide accurate information when registering.</li>
        <li>Keep your password secure — you are responsible for all activity under your account.</li>
        <li>Notify us immediately at <a href="mailto:support@docuflowai.com" className="text-indigo-600 hover:underline">support@docuflowai.com</a> if you suspect unauthorized access.</li>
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
      <p>The DocuFlow AI platform, brand, and software are our property. You may not copy, modify, or distribute them without written permission.</p>
    </LegalSection>
    <LegalSection title="7. Payments">
      <p>Paid plans are billed recurring via Razorpay. See our <Link to="/refund" className="text-indigo-600 hover:underline">Refund Policy</Link>.</p>
    </LegalSection>
    <LegalSection title="8. Disclaimer">
      <p>The Service is provided <strong>"as is"</strong> without warranty of any kind. We do not guarantee uninterrupted service or accuracy of AI-generated results. You use the Service at your own risk.</p>
    </LegalSection>
    <LegalSection title="9. Limitation of Liability">
      <p>To the fullest extent permitted by law, DocuFlow AI shall not be liable for indirect or consequential damages. Our total liability shall not exceed the amount you paid us in the preceding 30 days.</p>
    </LegalSection>
    <LegalSection title="10. Governing Law">
      <p>These Terms are governed by the laws of India. Disputes shall be resolved in the courts of <strong>Hyderabad, Telangana</strong>, India.</p>
    </LegalSection>
    <LegalSection title="11. Changes">
      <p>We may update these Terms. Registered users will be notified of significant changes by email. Continued use constitutes acceptance.</p>
    </LegalSection>
  </LegalShell>
);

export default TermsPage;
