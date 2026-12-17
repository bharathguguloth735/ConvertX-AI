export const SUBSCRIPTION_PLANS = [
  {
    id: 'free',
    name: 'Free',
    price: 0,
    currency: 'INR',
    period: 'monthly' as const,
    features: [
      { label: '10 conversions / month', included: true },
      { label: '500MB cloud storage', included: true },
      { label: '10MB max file size', included: true },
      { label: '20 Free AI Starter Credits / month', included: true },
      { label: 'Batch Zip processing', included: false },
      { label: 'REST API access', included: false },
    ],
    limits: { conversions_per_month: 10, storage_gb: 0.5, ai_requests_per_month: 20, max_file_size_mb: 10, batch_processing: false, api_access: false },
    sessionExpiryLabel: '2 Hours',
    sessionExpirySeconds: 7200,
  },
  {
    id: 'student',
    name: 'Student',
    price: 99,
    originalPrice: 499,
    currency: 'INR',
    period: 'monthly' as const,
    features: [
      { label: '100 conversions / month', included: true },
      { label: '5GB cloud storage', included: true },
      { label: '50MB max file size', included: true },
      { label: '100 AI Credits / month', included: true },
      { label: 'Batch Zip processing', included: true },
      { label: 'REST API access', included: false },
    ],
    limits: { conversions_per_month: 100, storage_gb: 5, ai_requests_per_month: 100, max_file_size_mb: 50, batch_processing: true, api_access: false },
    sessionExpiryLabel: '24 Hours',
    sessionExpirySeconds: 86400,
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 499,
    currency: 'INR',
    period: 'monthly' as const,
    features: [
      { label: '1,000 conversions / month', included: true },
      { label: '25GB cloud storage', included: true },
      { label: '200MB max file size', included: true },
      { label: '500 AI Credits / month', included: true },
      { label: 'Batch Zip processing', included: true },
      { label: 'REST API access', included: true },
    ],
    limits: { conversions_per_month: 1000, storage_gb: 25, ai_requests_per_month: 500, max_file_size_mb: 200, batch_processing: true, api_access: true },
    sessionExpiryLabel: '7 Days',
    sessionExpirySeconds: 604800,
  },
  {
    id: 'business',
    name: 'Business',
    price: 1999,
    currency: 'INR',
    period: 'monthly' as const,
    features: [
      { label: 'Unlimited monthly conversions', included: true },
      { label: '100GB cloud storage', included: true },
      { label: '500MB max file size', included: true },
      { label: 'Unlimited AI Credits', included: true },
      { label: 'Batch Zip processing', included: true },
      { label: 'REST API access', included: true },
    ],
    limits: { conversions_per_month: -1, storage_gb: 100, ai_requests_per_month: -1, max_file_size_mb: 500, batch_processing: true, api_access: true },
    sessionExpiryLabel: '14 Days',
    sessionExpirySeconds: 1209600,
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 4999,
    currency: 'INR',
    period: 'monthly' as const,
    features: [
      { label: 'Unlimited conversions (SLA)', included: true },
      { label: '200GB secure cloud storage', included: true },
      { label: '1 GB+ max file size', included: true },
      { label: 'Unlimited VIP AI Credits', included: true },
      { label: 'Batch Zip processing', included: true },
      { label: 'Dedicated REST API & Webhooks', included: true },
    ],
    limits: { conversions_per_month: -1, storage_gb: 200, ai_requests_per_month: -1, max_file_size_mb: 1024, batch_processing: true, api_access: true },
    sessionExpiryLabel: '30 Days',
    sessionExpirySeconds: 2592000,
  },
];

// ─── Progressive Subscription Upgrade Ladder ─────────────────────────────────
// Tiers: Free -> Student -> Pro -> Business -> Enterprise (Terminal / Final)
export const PLAN_LADDER_ORDER = ['free', 'student', 'pro', 'business', 'enterprise'] as const;
export type PlanLadderId = (typeof PLAN_LADDER_ORDER)[number];

export function isLastSubscription(planId?: string | null): boolean {
  return (planId || '').toLowerCase() === 'enterprise';
}

export function getNextPlan(currentPlanId?: string | null) {
  const clean = (currentPlanId || 'free').toLowerCase();
  switch (clean) {
    case 'free':
      return SUBSCRIPTION_PLANS.find((p) => p.id === 'pro') || null;
    case 'student':
      return SUBSCRIPTION_PLANS.find((p) => p.id === 'pro') || null;
    case 'pro':
      return SUBSCRIPTION_PLANS.find((p) => p.id === 'business') || null;
    case 'business':
      return SUBSCRIPTION_PLANS.find((p) => p.id === 'enterprise') || null;
    case 'enterprise':
    default:
      // Enterprise is the final / highest subscription tier — no upgrades exist!
      return null;
  }
}

export function getPlanTierIndex(planId?: string | null): number {
  const clean = (planId || 'free').toLowerCase() as PlanLadderId;
  const idx = PLAN_LADDER_ORDER.indexOf(clean);
  return idx === -1 ? 0 : idx;
}

export interface StudentEligibilityPresentation {
  isVerified: boolean;
  isPendingReview: boolean;
  isRejected: boolean;
  badgeLabel: string;
  subtitle: string;
  cardCtaLabel: string;
  bannerCtaLabel: string;
}

export function getStudentPlanEligibility(studentStatus?: any): StudentEligibilityPresentation {
  const status = (studentStatus?.status || '').toLowerCase();
  const isVerified = Boolean(
    studentStatus?.is_eligible_for_student_pricing ??
      studentStatus?.is_eligible_for_9_rupees ??
      studentStatus?.verified
  );
  const isPendingReview = !isVerified && status === 'pending_review';
  const isRejected = !isVerified && status === 'rejected';

  if (isVerified) {
    return {
      isVerified: true,
      isPendingReview: false,
      isRejected: false,
      badgeLabel: 'ID VERIFIED (₹99)',
      subtitle: '✓ Student ID verified rate',
      cardCtaLabel: 'Claim for ₹99',
      bannerCtaLabel: 'Claim ₹99 Student Plan',
    };
  }
  if (isPendingReview) {
    return {
      isVerified: false,
      isPendingReview: true,
      isRejected: false,
      badgeLabel: 'PENDING ADMIN REVIEW',
      subtitle: '⏳ Application pending • Wait 2–4 hrs & continue on Free plan until Admin approves',
      cardCtaLabel: 'Pending Approval (2–4 hrs)',
      bannerCtaLabel: 'Pending Review (2–4 hrs)',
    };
  }
  if (isRejected) {
    return {
      isVerified: false,
      isPendingReview: false,
      isRejected: true,
      badgeLabel: 'RE-VERIFY ID (₹99)',
      subtitle: 'Previous ID needs clearer photo to unlock ₹99/mo',
      cardCtaLabel: 'Re-verify ID for ₹99',
      bannerCtaLabel: 'Re-verify ID for ₹99',
    };
  }
  return {
    isVerified: false,
    isPendingReview: false,
    isRejected: false,
    badgeLabel: 'STUDENT OFFER (₹99)',
    subtitle: 'Special rate with valid Student ID card',
    cardCtaLabel: 'Verify ID for ₹99',
    bannerCtaLabel: 'Verify ID for ₹99 Plan',
  };
}

export function getSessionPolicyDisplay(role?: string | null, planId?: string | null): {
  unlimited: boolean;
  label: string;
  seconds: number | null;
} {
  if ((role || '').toLowerCase() === 'admin') {
    return {
      unlimited: true,
      label: 'Unlimited (Never Expires)',
      seconds: null,
    };
  }
  const clean = (planId || 'free').toLowerCase();
  const matched = SUBSCRIPTION_PLANS.find((p) => p.id === clean) || SUBSCRIPTION_PLANS[0];
  return {
    unlimited: false,
    label: matched.sessionExpiryLabel,
    seconds: matched.sessionExpirySeconds,
  };
}
