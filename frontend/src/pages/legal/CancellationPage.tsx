// ConvertXAI — CancellationPage
import React from 'react';
import { Link } from 'react-router-dom';
import { LegalShell, LegalSection } from './LegalShell';

// ─── CANCELLATION POLICY ──────────────────────────────────────────────────────

export const CancellationPage: React.FC = () => (
  <LegalShell title="Cancellation Policy" lastUpdated="November 2026" badge="🔄 Cancel Anytime Subscriptions">
    <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-4 mb-8 text-sm text-emerald-800 dark:text-emerald-200">
      <strong>Summary:</strong> No lock-in contracts. You can cancel your paid subscription at any time with zero cancellation fees, and continue using your plan through the end of the active billing period.
    </div>

    <LegalSection title="1. Cancel Anytime — No Lock-In">
      <p>
        Every recurring paid ConvertXAI plan (<strong>Student</strong>, <strong>Pro</strong>, <strong>Business</strong>, and <strong>Enterprise</strong>) is flexible and commitment-free. You can cancel your subscription at any time prior to your next renewal date without penalties, exit fees, or long-term lock-in contracts.
      </p>
      <p>
        Free tier accounts do not require a credit card or active billing commitment and do not need cancellation.
      </p>
    </LegalSection>

    <LegalSection title="2. How to Cancel Your Subscription">
      <p>You can cancel your subscription at any time using either of these options:</p>
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          <strong>Self-Service Subscription Settings:</strong> Sign in and visit{' '}
          <Link to="/dashboard/subscription" className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold">
            Dashboard → Subscription
          </Link>{' '}
          to review your active plan and stop upcoming renewals.
        </li>
        <li>
          <strong>Support Assistance:</strong> Email{' '}
          <a href="mailto:support@ConvertXAI.com" className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold">
            support@ConvertXAI.com
          </a>{' '}
          or submit a request through our{' '}
          <Link to="/contact?subject=legal" className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold">
            Contact Support
          </Link>{' '}
          page from your registered account email before the renewal timestamp.
        </li>
      </ul>
    </LegalSection>

    <LegalSection title="3. What Happens After You Cancel">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          <strong>Zero Future Charges:</strong> Recurring billing via Razorpay is halted immediately for subsequent billing cycles.
        </li>
        <li>
          <strong>Full Access Through Billing End Date:</strong> You retain full access to your paid plan quotas, AI requests, storage allowance, and tools until the final day of the billing cycle you have already paid for.
        </li>
        <li>
          <strong>Smooth Downgrade to Free:</strong> At the end of your paid billing period, your account transitions automatically to the standard Free tier without deleting your account.
        </li>
      </ul>
    </LegalSection>

    <LegalSection title="4. Switching Plans or Reactivating Anytime">
      <p>
        Need more capacity later or want to switch tiers? You can upgrade, reactivate, or choose a different subscription tier anytime from our{' '}
        <Link to="/pricing" className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold">
          Pricing
        </Link>{' '}
        page or{' '}
        <Link to="/dashboard/subscription" className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold">
          Dashboard → Subscription
        </Link>.
      </p>
    </LegalSection>

    <LegalSection title="5. Cancellation & Refund Eligibility">
      <p>
        Canceling stops upcoming renewal charges and does not automatically issue a refund for an already-completed billing period. However, if you are within <strong>7 days</strong> of your initial paid subscription purchase, you may also qualify for a full refund under our{' '}
        <Link to="/refund" className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold">
          Refund Policy
        </Link>.
      </p>
    </LegalSection>

    <LegalSection title="6. Billing, Cancellation &amp; DPDP Data Support">
      <p>
        If you experience any issue canceling a renewal or have questions about your billing cycle, write to{' '}
        <a href="mailto:support@ConvertXAI.com" className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold">
          support@ConvertXAI.com
        </a>
        . Canceling stops recurring billing while keeping your access through the active period; to withdraw data-processing consent or permanently delete your account under the DPDP Act 2023, visit{' '}
        <Link to="/dashboard/settings" className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold">
          Dashboard → Settings
        </Link>{' '}
        or contact our Grievance Officer at{' '}
        <a href="mailto:grievance@ConvertXAI.com" className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold">
          grievance@ConvertXAI.com
        </a>
        .
      </p>
    </LegalSection>
  </LegalShell>
);

export default CancellationPage;
