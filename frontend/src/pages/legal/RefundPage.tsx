// DocuFlow AI — RefundPage
import React from 'react';
import { LegalShell, LegalSection } from './LegalShell';

// ─── REFUND POLICY ────────────────────────────────────────────────────────────

export const RefundPage: React.FC = () => (
  <LegalShell title="Refund Policy" lastUpdated="September 2026" badge="💳 Billing & Refund Guarantee">
    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 mb-8 text-sm text-emerald-800">
      <strong>Summary:</strong> 7-day money-back guarantee on new paid subscriptions. No refunds after 7 days or on renewals.
    </div>
    <LegalSection title="1. Free Plan">
      <p>DocuFlow AI offers a free plan with no credit card required. There is nothing to refund for free plan usage.</p>
    </LegalSection>
    <LegalSection title="2. 7-Day Money-Back Guarantee">
      <p>If you subscribe to a paid plan and are not satisfied, you may request a full refund within <strong>7 days</strong> of your initial subscription. Email <a href="mailto:support@docuflowai.com" className="text-indigo-600 hover:underline">support@docuflowai.com</a> with your registered email and transaction details. Refunds are processed within 5–10 business days via Razorpay.</p>
    </LegalSection>
    <LegalSection title="3. When Refunds Are Not Available">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Requests made after 7 days of the initial subscription date.</li>
        <li>Renewal billing cycles — cancel before renewal to avoid future charges.</li>
        <li>Accounts suspended for Terms of Service violations.</li>
        <li>Repeated subscription-and-refund abuse.</li>
        <li>One-time credits that have already been used.</li>
      </ul>
    </LegalSection>
    <LegalSection title="4. Cancellation">
      <p>Cancel anytime from Dashboard → Subscription. You retain access until the end of your billing period. Cancellation alone does not trigger a refund unless within the 7-day window.</p>
    </LegalSection>
    <LegalSection title="5. Billing Disputes">
      <p>Contact us within 30 days of an incorrect charge at <a href="mailto:support@docuflowai.com" className="text-indigo-600 hover:underline">support@docuflowai.com</a>.</p>
    </LegalSection>
  </LegalShell>
);

export default RefundPage;
