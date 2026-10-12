// DocuFlow AI — PrivacyPage
import React from 'react';
import { Link } from 'react-router-dom';
import { LegalShell, LegalSection } from './LegalShell';

// ─── PRIVACY POLICY ───────────────────────────────────────────────────────────

export const PrivacyPage: React.FC = () => (
  <LegalShell title="Privacy Policy" lastUpdated="September 2026" badge="🛡️ Data Protection & Privacy">
    <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 mb-8 text-sm text-indigo-800">
      <strong>Summary:</strong> We collect only what is necessary. Your uploaded files are processed and auto-deleted. We do not sell your data.
    </div>
    <LegalSection title="1. Who We Are">
      <p>DocuFlow AI is operated by <strong>DocuFlow AI</strong>, based in India. We provide AI-powered document processing at <strong>docuflowai.com</strong>. Contact: <a href="mailto:support@docuflowai.com" className="text-indigo-600 hover:underline">support@docuflowai.com</a></p>
    </LegalSection>
    <LegalSection title="2. What We Collect">
      <ul className="list-disc pl-5 space-y-1.5">
        <li><strong>Account info:</strong> Name, email, password (hashed — we never store plain-text passwords).</li>
        <li><strong>Uploaded files:</strong> Temporarily stored for processing; auto-deleted within 2 hours for anonymous users.</li>
        <li><strong>Usage data:</strong> Tool usage, page visits, error events — used to improve the service.</li>
        <li><strong>Payment info:</strong> Transaction references only. Card numbers are handled by Razorpay.</li>
        <li><strong>Device info:</strong> Browser type, OS, IP address — used for security and rate limiting.</li>
      </ul>
      <p>We do <strong>not</strong> collect precise location, biometric data, or other sensitive personal information.</p>
    </LegalSection>
    <LegalSection title="3. How We Use Your Data">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>To provide and operate the DocuFlow AI platform.</li>
        <li>To process your files and deliver results.</li>
        <li>To send transactional emails (verification, password reset).</li>
        <li>To improve and debug the platform.</li>
        <li>To prevent abuse, fraud, and security threats.</li>
        <li>To comply with legal obligations.</li>
      </ul>
      <p>We do <strong>not</strong> use your files to train AI models. We do <strong>not</strong> sell your data.</p>
    </LegalSection>
    <LegalSection title="4. File Retention">
      <p>Uploaded files are auto-deleted after processing (default: 2 hours for temporary files). You can delete files at any time from Dashboard → My Files. Account data is retained while your account is active.</p>
    </LegalSection>
    <LegalSection title="5. Third Parties We Use">
      <ul className="list-disc pl-5 space-y-1.5">
        <li><strong>Cloud hosting:</strong> Server and file storage infrastructure.</li>
        <li><strong>AI providers (Groq, Google, OpenAI):</strong> File content may be sent to generate AI results.</li>
        <li><strong>Razorpay:</strong> Payment processing. Their privacy policy applies to payment data.</li>
        <li><strong>Sentry:</strong> Error and crash reporting.</li>
      </ul>
      <p>We do not share data with advertisers or data brokers.</p>
    </LegalSection>
    <LegalSection title="6. Cookies">
      <p>Essential cookies keep you logged in. Analytics cookies are only set with your consent. See our <Link to="/cookies" className="text-indigo-600 hover:underline">Cookie Policy</Link>.</p>
    </LegalSection>
    <LegalSection title="7. Your Rights">
      <ul className="list-disc pl-5 space-y-1.5">
        <li><strong>Access:</strong> Request a copy of your data.</li>
        <li><strong>Correct:</strong> Update inaccurate data via Dashboard → Settings.</li>
        <li><strong>Delete:</strong> Delete your account and all data via Dashboard → Settings → Delete Account.</li>
        <li><strong>Export:</strong> Download your data via Dashboard → Settings → Export My Data.</li>
        <li><strong>Withdraw cookie consent:</strong> Manage preferences at any time.</li>
      </ul>
    </LegalSection>
    <LegalSection title="8. Security">
      <p>We use HTTPS encryption, hashed passwords, rate limiting, input validation, file type validation, and path traversal protection. No system is 100% secure.</p>
    </LegalSection>
    <LegalSection title="9. Children">
      <p>DocuFlow AI is not directed at children under 13. We do not knowingly collect data from children.</p>
    </LegalSection>
    <LegalSection title="10. Changes">
      <p>We may update this policy from time to time. The "Last Updated" date will reflect changes. Continued use means acceptance of the updated policy.</p>
    </LegalSection>
  </LegalShell>
);

export default PrivacyPage;
