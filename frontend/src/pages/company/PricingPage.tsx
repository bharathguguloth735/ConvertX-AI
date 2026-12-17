// ConvertXAI — PricingPage
import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Clock, Crown, GraduationCap, CheckCircle2 } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { SUBSCRIPTION_PLANS, getNextPlan, isLastSubscription, getPlanTierIndex, getStudentPlanEligibility } from '@/utils/tools';
import { useAuthStore } from '@/store/authStore';
import { PaymentModal, PaymentPlan } from '@/components/payment/PaymentModal';
import { StudentProgramModal } from '@/components/student/StudentProgramModal';
import { PLAN_SLIDER_CARD_WIDTH_CLASS, PlanSliderTrack } from '@/components/subscription/PlanSliderTrack';
import {
  DEFAULT_PLAN_CARD_THEME,
  PLAN_CARD_CTA_CURRENT_CLASS,
  PLAN_CARD_CTA_LOCKED_CLASS,
  PLAN_CARD_CTA_PRIMARY_CLASS,
  PLAN_CARD_CTA_SECONDARY_CLASS,
  PLAN_CARD_CTA_STUDENT_CLASS,
  PLAN_CARD_THEMES_PUBLIC,
  getPlanTopBadge,
} from '@/components/subscription/planCardHelpers';

// ─── PRICING PAGE ─────────────────────────────────────────────────────────────

export const PricingPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedTier = (searchParams.get('tier') || '').toLowerCase();
  const shouldOpenStudent = searchParams.get('openStudent') === 'true';
  const shouldAutoCheckout = searchParams.get('checkout') === 'true';
  const { user, setUser, accessToken } = useAuthStore();
  const queryClient = useQueryClient();
  const [selectedPlan, setSelectedPlan] = useState<PaymentPlan | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isStudentModalOpen, setIsStudentModalOpen] = useState(false);
  const hasAutoOpenedStudentRef = useRef(false);
  const hasAutoOpenedCheckoutRef = useRef(false);

  // Sync latest subscription tier when signed in
  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    apiClient
      .get('/auth/me')
      .then(({ data }) => {
        if (active && data?.id) {
          setUser(data);
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [accessToken, setUser]);

  // Fetch student verification status
  const { data: studentStatus, refetch: refetchStudentStatus } = useQuery({
    queryKey: ['student-status', user?.id ?? 'anonymous'],
    queryFn: async () => {
      try {
        const { data } = await apiClient.get('/student/status');
        return data;
      } catch {
        return { verified: false, is_eligible_for_9_rupees: false };
      }
    },
    enabled: !!user,
  });

  const studentEligibility = getStudentPlanEligibility(studentStatus);
  const activePlan = (user?.plan || localStorage.getItem('convertxai_active_plan') || 'free').toLowerCase();
  const activePlanObj = SUBSCRIPTION_PLANS.find((p) => p.id === activePlan) || SUBSCRIPTION_PLANS[0];
  const nextPlan = user ? getNextPlan(activePlan) : null;
  const isEnterprise = user ? isLastSubscription(activePlan) : false;
  const activeTierIndex = user ? getPlanTierIndex(activePlan) : -1;

  // Resume Student flow cleanly when redirected back from login (?tier=student&openStudent=true)
  useEffect(() => {
    if (!shouldOpenStudent || !user || hasAutoOpenedStudentRef.current || studentStatus === undefined) {
      return;
    }
    if (isEnterprise || activePlan === 'student' || getPlanTierIndex('student') < activeTierIndex) {
      hasAutoOpenedStudentRef.current = true;
      return;
    }
    hasAutoOpenedStudentRef.current = true;
    const studentPlan = SUBSCRIPTION_PLANS.find((p) => p.id === 'student');
    if (studentEligibility.isVerified && studentPlan) {
      setSelectedPlan({ ...studentPlan, price: 99 });
      setIsPaymentModalOpen(true);
    } else {
      setIsStudentModalOpen(true);
    }
  }, [shouldOpenStudent, user, studentStatus, studentEligibility.isVerified, isEnterprise, activePlan, activeTierIndex]);

  // Resume paid tier checkout cleanly when redirected back from login (?tier=<plan>&checkout=true)
  useEffect(() => {
    if (
      !shouldAutoCheckout ||
      !user ||
      hasAutoOpenedCheckoutRef.current ||
      !requestedTier ||
      requestedTier === 'free' ||
      requestedTier === 'student'
    ) {
      return;
    }
    const targetPlan = SUBSCRIPTION_PLANS.find((p) => p.id === requestedTier);
    const targetIdx = getPlanTierIndex(requestedTier);
    if (!targetPlan || isEnterprise || requestedTier === activePlan || targetIdx < activeTierIndex) {
      hasAutoOpenedCheckoutRef.current = true;
      return;
    }
    hasAutoOpenedCheckoutRef.current = true;
    setSelectedPlan(targetPlan);
    setIsPaymentModalOpen(true);
  }, [shouldAutoCheckout, requestedTier, user, isEnterprise, activePlan, activeTierIndex]);

  const handlePlanClick = (plan: any) => {
    const planIdx = getPlanTierIndex(plan.id);
    if (user && (plan.id === activePlan || isEnterprise || planIdx < activeTierIndex)) {
      return;
    }
    if (plan.id === 'free') {
      navigate('/');
      return;
    }
    if (!user) {
      const returnUrl =
        plan.id === 'student'
          ? '/pricing?tier=student&openStudent=true'
          : `/pricing?tier=${encodeURIComponent(plan.id)}&checkout=true`;
      if (typeof toast === 'function') {
        toast('Please sign in to upgrade your subscription.', { icon: '🔒' });
      }
      navigate(`/login?redirect=${encodeURIComponent(returnUrl)}`);
      return;
    }
    if (plan.id === 'student') {
      if (studentEligibility.isVerified) {
        setSelectedPlan({ ...plan, price: 99 });
        setIsPaymentModalOpen(true);
      } else {
        setIsStudentModalOpen(true);
      }
      return;
    }
    setSelectedPlan(plan);
    setIsPaymentModalOpen(true);
  };

  const handlePaymentSuccess = (transactionData: any) => {
    if (transactionData?.plan) {
      if (user) {
        const mergedUser = transactionData?.user
          ? {
              ...user,
              ...transactionData.user,
              conversions_used: transactionData.user.conversions_used ?? 0,
              ai_requests_used: transactionData.user.ai_requests_used ?? 0,
            }
          : { ...user, plan: transactionData.plan as any, conversions_used: 0, ai_requests_used: 0 };
        setUser(mergedUser);
        if (typeof (apiClient as any).refreshSession === 'function') {
          void (apiClient as any).refreshSession({ force: true, retryTransient: false }).catch(() => {});
        }
      } else {
        localStorage.setItem('convertxai_active_plan', transactionData.plan);
      }
      window.dispatchEvent(new Event('convertxai_plan_changed'));
    }
    void queryClient.invalidateQueries({ queryKey: ['student-status'] });
    void queryClient.invalidateQueries({ queryKey: ['payment-history'] });
  };

  return (
    <div className="min-h-screen pt-[72px] sm:pt-20 pb-8 sm:pb-10 px-3.5 sm:px-6 relative z-10 overflow-x-clip">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Header */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 mb-2.5 shadow-xs">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Clear, Transparent Pricing</span>
          </div>
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-slate-900 dark:text-white tracking-tight mb-2 leading-tight">
            Plans for Every <span className="text-brand-600 dark:text-brand-400">Workflow</span>
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed font-medium">
            Start completely free with zero credit card required. Upgrade as your file processing requirements scale.
          </p>
        </div>

        {/* Enterprise VIP Active Strip — Shown when logged-in as Enterprise */}
        {user?.plan === 'enterprise' && (
          <div className="relative overflow-hidden rounded-3xl p-5 sm:p-6 bg-white dark:bg-slate-900 border-2 border-amber-300/90 dark:border-amber-700/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-amber-500/20 text-amber-400 border border-slate-800 dark:border-amber-600/40 flex items-center justify-center shadow-sm shrink-0">
                <Crown className="w-6 h-6 text-amber-400" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">Enterprise VIP Plan Active</h3>
                  <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-700">
                    Highest Tier
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Your account has unlocked unlimited conversions, 200 GB storage, 1 GB+ uploads, and dedicated REST APIs. No higher upgrades exist.
                </p>
              </div>
            </div>
            <Link
              to="/dashboard/subscription"
              className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs shadow-sm transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              View Subscribed Plan Details →
            </Link>
          </div>
        )}

        {/* Student Active Strip — Shown when logged-in as Student */}
        {user?.plan === 'student' && (
          <div className="relative overflow-hidden rounded-2xl p-4 bg-amber-50/80 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              <GraduationCap className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <p className="text-xs text-amber-900 dark:text-amber-200 font-semibold">
                <strong>Student Program Active (₹99/mo)</strong> • You have verified student status with 100 conversions &amp; 100 AI credits. Higher plans (Pro, Business, Enterprise) remain available to upgrade anytime.
              </p>
            </div>
            <Link
              to="/dashboard/subscription"
              className="text-xs font-bold text-amber-700 dark:text-amber-300 hover:text-amber-800 dark:hover:text-amber-200 underline whitespace-nowrap self-start sm:self-auto"
            >
              Manage Student Plan →
            </Link>
          </div>
        )}

        {/* Student Program Promo Banner — ONLY for Free users and Guests */}
        {(!user || user.plan === 'free') && (
          <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl p-4 sm:px-5 sm:py-4 lg:px-6 lg:py-4 bg-gradient-to-r from-amber-500/10 via-brand-500/5 to-amber-500/10 dark:from-amber-950/30 dark:via-brand-950/30 dark:to-amber-950/30 border border-amber-300 dark:border-amber-800 bg-white/90 dark:bg-slate-900/90 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5 md:gap-5">
              <div className="space-y-1.5 min-w-0 flex-1">
                <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-snug">
                  Are you a <span className="text-amber-600 dark:text-amber-400">College</span> or <span className="text-blue-600 dark:text-blue-400">University</span> Student?
                </h3>
                <p className="text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-medium leading-relaxed">
                  Unlock 100 high-speed conversions, 100 AI Credits &amp; full Pro tools for just{' '}
                  <strong className="text-amber-700 dark:text-amber-300 font-bold bg-amber-100 dark:bg-amber-950/70 px-1.5 py-0.5 rounded whitespace-nowrap">
                    ₹99/month
                  </strong>{' '}
                  once Admin approves your Student ID (2–4 hours).
                </p>
              </div>
              <div className="w-full md:w-auto shrink-0">
                <button
                  onClick={() => {
                    const studentPlan = SUBSCRIPTION_PLANS.find((p) => p.id === 'student');
                    if (studentEligibility.isVerified && studentPlan) {
                      handlePlanClick({ ...studentPlan, price: 99 });
                    } else {
                      setIsStudentModalOpen(true);
                    }
                  }}
                  className="w-full md:w-auto py-3 px-5 rounded-xl sm:rounded-2xl font-bold text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 whitespace-nowrap bg-gradient-to-r from-amber-500 to-blue-600 text-white hover:opacity-95 transition-transform active:scale-95 shrink-0"
                >
                  <GraduationCap className="w-4 h-4 text-white shrink-0" />
                  <span>{studentEligibility.bannerCtaLabel}</span>
                </button>
              </div>
            </div>
            {studentEligibility.isPendingReview && (
              <div
                role="status"
                className="mt-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/60 dark:border-amber-700 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-100 flex items-start gap-2"
              >
                <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Application Pending Admin Verification:</strong> Please wait 2 to 4 hours for Admin approval. Student Plan subscription is locked until approved — continue using your Free plan until then.
                </span>
              </div>
            )}
          </div>
        )}

        {/* Pricing Cards — Smooth Horizontal Sliding Track across Mobile, Tablet & Desktop */}
        <PlanSliderTrack
          items={SUBSCRIPTION_PLANS}
          activePlanId={user ? activePlan : undefined}
          ariaLabel="Pricing tiers slider"
        >
          {SUBSCRIPTION_PLANS.map((plan) => {
            const isCurrent = !!user && plan.id === activePlan;
            const isStudent = plan.id === 'student';
            const planTierIndex = getPlanTierIndex(plan.id);
            const isNextUpgrade = !!user && nextPlan?.id === plan.id;
            const isLowerTier = !!user && planTierIndex < activeTierIndex;
            const isPendingStudentLock = isStudent && studentEligibility.isPendingReview;
            const isLocked = isCurrent || isEnterprise || isLowerTier || isPendingStudentLock;
            const planTheme = PLAN_CARD_THEMES_PUBLIC[plan.id] || DEFAULT_PLAN_CARD_THEME;
            const topBadge = getPlanTopBadge({
              planId: plan.id,
              isCurrent,
              isNextUpgrade,
              studentBadgeLabel: studentEligibility.badgeLabel,
            });

            return (
              <div
                key={plan.id}
                aria-disabled={isLocked}
                onClick={(e) => {
                  if (isLocked) return;
                  if ((e.target as HTMLElement).tagName !== 'BUTTON') {
                    handlePlanClick(plan);
                  }
                }}
                className={`relative min-w-0 ${PLAN_SLIDER_CARD_WIDTH_CLASS} rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-all border ${planTheme.border} ${isLocked ? 'cursor-not-allowed' : 'cursor-pointer hover:shadow-md'
                  } ${isCurrent
                    ? 'ring-2 ring-emerald-500 bg-emerald-50/20'
                    : requestedTier === plan.id
                      ? 'ring-2 ring-amber-500 shadow-lg scale-[1.01]'
                      : isNextUpgrade
                        ? 'ring-2 ring-brand-500/50 shadow-md'
                        : ''
                  }`}
              >
                <div>
                  <div className="min-h-[34px] mb-2 flex items-center justify-center">
                    {topBadge && (
                      <div
                        className={`max-w-full inline-flex items-center justify-center gap-1 px-2.5 py-0.5 rounded-full text-[9.5px] font-black uppercase text-center leading-tight ${topBadge.className}`}
                      >
                        {topBadge.showGraduationCap && <GraduationCap className="w-3.5 h-3.5 shrink-0" />}
                        <span>{topBadge.label}</span>
                      </div>
                    )}
                  </div>
                  <h3 className={`font-black text-xl mb-1 flex items-center gap-1.5 ${planTheme.titleColor}`}>
                    {plan.name}
                    {isStudent && <GraduationCap className="w-4 h-4 text-amber-500 shrink-0" />}
                  </h3>
                  <div className="mb-4">
                    {isStudent ? (
                      <div>
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-3xl font-black text-amber-600 dark:text-amber-400">₹99</span>
                          <span className="text-slate-600 dark:text-slate-400 line-through text-sm font-semibold">₹499</span>
                          <span className="text-slate-500 dark:text-slate-400 text-sm font-medium">/month</span>
                        </div>
                        <p className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold mt-1">
                          {studentEligibility.subtitle}
                        </p>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-1">
                        <span className={`text-3xl font-black ${planTheme.priceColor}`}>
                          {plan.price === 0 ? '₹0' : `₹${plan.price}`}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 text-sm font-medium">
                          {plan.price === 0 ? '/forever' : '/month'}
                        </span>
                      </div>
                    )}
                  </div>
                  <ul className="space-y-2.5 mb-6">
                    {plan.features.map((f) => (
                      <li
                        key={f.label}
                        className={`flex items-start gap-2 text-xs sm:text-sm font-medium ${f.included ? 'text-slate-700 dark:text-slate-200' : 'text-slate-600 dark:text-slate-400 line-through'
                          }`}
                      >
                        <Check
                          className={`w-4 h-4 flex-shrink-0 mt-0.5 ${f.included ? 'text-emerald-600 font-bold' : 'text-slate-300 dark:text-slate-600'
                            }`}
                        />
                        <span>{f.label}</span>
                      </li>
                    ))}
                    <li className="flex items-start gap-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                      <Check className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-600 font-bold" />
                      <span>{plan.sessionExpiryLabel} active session</span>
                    </li>
                  </ul>
                </div>

                <div>
                  {isCurrent ? (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className={PLAN_CARD_CTA_CURRENT_CLASS}
                    >
                      <Check className="w-4 h-4 text-emerald-600 font-bold shrink-0" />
                      <span>{plan.id === 'enterprise' ? 'Already Current Plan • Final Tier' : 'Already Current Plan'}</span>
                    </button>
                  ) : isEnterprise ? (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className={PLAN_CARD_CTA_LOCKED_CLASS}
                    >
                      Included in Enterprise Tier
                    </button>
                  ) : isLowerTier ? (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className={PLAN_CARD_CTA_LOCKED_CLASS}
                    >
                      Included in {activePlanObj.name} Tier
                    </button>
                  ) : isPendingStudentLock ? (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className={PLAN_CARD_CTA_LOCKED_CLASS}
                      title="Your Student ID application is pending Admin review (2 to 4 hours). Continue using your Free plan until approved."
                    >
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>{studentEligibility.cardCtaLabel}</span>
                    </button>
                  ) : isStudent ? (
                    <button
                      type="button"
                      onClick={() => handlePlanClick(plan)}
                      className={PLAN_CARD_CTA_STUDENT_CLASS}
                    >
                      <GraduationCap className="w-4 h-4 shrink-0" />
                      <span>{studentEligibility.cardCtaLabel}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handlePlanClick(plan)}
                      className={isNextUpgrade || plan.id === 'pro' ? PLAN_CARD_CTA_PRIMARY_CLASS : PLAN_CARD_CTA_SECONDARY_CLASS}
                    >
                      {isNextUpgrade ? `Next Upgrade • ${plan.name}` : plan.price === 0 ? 'Get Started Free' : `Upgrade to ${plan.name}`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </PlanSliderTrack>

        {/* Payment Gateway Modal */}
        {selectedPlan && (
          <PaymentModal
            isOpen={isPaymentModalOpen}
            onClose={() => setIsPaymentModalOpen(false)}
            plan={selectedPlan}
            onPaymentSuccess={handlePaymentSuccess}
            onOpenStudentModal={() => setIsStudentModalOpen(true)}
          />
        )}

        {/* Student Program Verification Modal */}
        <StudentProgramModal
          isOpen={isStudentModalOpen}
          onClose={() => setIsStudentModalOpen(false)}
          studentStatus={studentStatus}
          onVerificationSubmitted={() => {
            refetchStudentStatus();
          }}
          onVerificationApproved={() => {
            refetchStudentStatus();
          }}
          onProceedToPayment={(studentPlan) => {
            setSelectedPlan({ ...studentPlan, price: 99 });
            setIsPaymentModalOpen(true);
          }}
        />
      </div>
    </div>
  );
};

export default PricingPage;
