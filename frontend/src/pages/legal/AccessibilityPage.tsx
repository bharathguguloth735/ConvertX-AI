// ConvertXAI — AccessibilityPage
import React from 'react';
import { LegalShell, LegalSection } from './LegalShell';

// ─── ACCESSIBILITY STATEMENT ──────────────────────────────────────────────────

export const AccessibilityPage: React.FC = () => (
  <LegalShell title="Accessibility Statement" lastUpdated="September 2026" badge="♿ Inclusivity & WCAG 2.1 AA">
    <div className="bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/60 rounded-xl p-4 mb-8 text-sm text-teal-800 dark:text-teal-200">
      <strong>Our commitment:</strong> We are working to make ConvertXAI accessible to everyone, including people with disabilities. This is an ongoing effort.
    </div>
    <LegalSection title="1. Our Commitment">
      <p>ConvertXAI is committed to making our platform accessible and usable by as many people as possible. We aim to meet <strong>WCAG 2.1 Level AA</strong> guidelines to the best of our ability.</p>
    </LegalSection>
    <LegalSection title="2. What We Have Done">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Keyboard navigation across all major interactive elements.</li>
        <li>Visible focus states on buttons, links, and form fields.</li>
        <li>Semantic HTML with a single H1 per page and proper heading hierarchy.</li>
        <li>Alternative text on images and icon-only buttons.</li>
        <li>Sufficient color contrast on primary UI elements.</li>
        <li>ARIA labels on interactive components.</li>
        <li>Responsive design that works at all screen sizes and zoom levels up to 200%.</li>
        <li>Clear error messages that describe what went wrong and how to fix it.</li>
        <li>Touch-friendly controls with adequate tap target sizes on mobile.</li>
      </ul>
    </LegalSection>
    <LegalSection title="3. Known Limitations">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Some advanced PDF editing tools use canvas interfaces that may not be fully screen-reader compatible.</li>
        <li>Drag-and-drop uploaders — click-to-browse keyboard alternatives are always available.</li>
        <li>Some third-party components may not yet be fully accessible — we are working to improve these.</li>
      </ul>
    </LegalSection>
    <LegalSection title="4. Getting Help &amp; Grievance Contact">
      <p>If you encounter accessibility barriers, contact us:</p>
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Email: <a href="mailto:support@ConvertXAI.com" className="text-indigo-600 hover:underline">support@ConvertXAI.com</a></li>
        <li>DPDP Data &amp; Grievance Officer: <a href="mailto:grievance@ConvertXAI.com" className="text-indigo-600 hover:underline">grievance@ConvertXAI.com</a></li>
        <li>Subject line: <strong>Accessibility Support</strong></li>
      </ul>
      <p>We will respond within 2 business days.</p>
    </LegalSection>
    <LegalSection title="5. Ongoing Improvement">
      <p>We regularly test with keyboard-only navigation and screen readers. We welcome feedback. This statement was last reviewed in September 2026.</p>
    </LegalSection>
  </LegalShell>
);

export default AccessibilityPage;
