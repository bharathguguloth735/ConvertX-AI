// ConvertXAI — PricingPage
import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Crown, GraduationCap, CheckCircle2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { SUBSCRIPTION_PLANS, getNextPlan, isLastSubscription, getPlanTierIndex, getStudentPlanEligibility } from '@/utils/tools';
import { useAuthStore } from '@/store/authStore';
import { PaymentModal, PaymentPlan } from '@/components/payment/PaymentModal';
import { StudentProgramModal } from '@/components/student/StudentProgramModal';

// ─── PRICING PAGE ─────────────────────────────────────────────────────────────

export const PricingPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedTier = (searchParams.get('tier') || '').toLowerCase();
  const shouldOpenStudent = searchParams.get('openStudent') === 'true';
  const { user, setUser, accessToken } = useAuthStore();
  const [selectedPlan, setSelectedPlan] = useState<PaymentPlan | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isStudentModalOpen, setIsStudentModalOpen] = useState(false);
  const hasAutoOpenedStudentRef = useRef(false);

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

  const handlePlanClick = (plan: any) => {
    const planIdx = getPlanTierIndex(plan.id);
    if (user && (plan.id === activePlan || isEnterprise || planIdx < activeTierIndex)) {
      return;
    }
    if (plan.id === 'free') {
      navigate('/');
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
        setUser({ ...user, plan: transactionData.plan as any, conversions_used: 0, ai_requests_used: 0 });
      } else {
        localStorage.setItem('convertxai_active_plan', transactionData.plan);
      }
      window.dispatchEvent(new Event('convertxai_plan_changed'));
    }
    toast.success(`Subscription updated to ${transactionData?.plan_name || 'selected tier'}!`);
  };

  return (
    <div className="min-h-screen pt-[72px] sm:pt-20 pb-8 sm:pb-10 px-3.5 sm:px-6 relative z-10 overflow-x-hidden">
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
                  with instant AI student verification.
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
          </div>
        )}

        {/* Pricing Cards — Stacked cleanly on Mobile, 5 in One Line on Desktop */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6 sm:gap-5 lg:gap-4 pt-1">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const isCurrent = !!user && plan.id === activePlan;
            const isStudent = plan.id === 'student';
            const planTierIndex = getPlanTierIndex(plan.id);
            const isNextUpgrade = !!user && nextPlan?.id === plan.id;
            const isLowerTier = !!user && planTierIndex < activeTierIndex;
            const isLocked = isCurrent || isEnterprise || isLowerTier;

            const planTheme = {
              free: {
                titleColor: 'text-slate-900',
                priceColor: 'text-slate-900',
                border: 'border-slate-200 bg-white',
              },
              student: {
                titleColor: 'text-amber-600',
                priceColor: 'text-amber-600',
                border: 'border-amber-300 ring-2 ring-amber-400/20 bg-amber-50/15',
              },
              pro: {
                titleColor: 'text-brand-600',
                priceColor: 'text-brand-600',
                border: 'border-brand-400 ring-2 ring-brand-500/15 bg-brand-50/10 shadow-sm',
              },
              business: {
                titleColor: 'text-slate-900',
                priceColor: 'text-slate-900',
                border: 'border-slate-300 bg-white',
              },
              enterprise: {
                titleColor: 'text-brand-700',
                priceColor: 'text-brand-700',
                border: 'border-brand-300 ring-2 ring-brand-500/20 bg-brand-50/10 shadow-sm',
              },
            }[plan.id as 'free' | 'student' | 'pro' | 'business' | 'enterprise'] || {
              titleColor: 'text-slate-900',
              priceColor: 'text-slate-900',
              border: 'border-slate-200 bg-white',
            };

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
                className={`relative rounded-2xl p-5 pt-6 flex flex-col justify-between transition-all border ${planTheme.border} ${isLocked ? 'cursor-not-allowed' : 'cursor-pointer hover:shadow-md'
                  } ${isCurrent
                    ? 'ring-2 ring-emerald-500 bg-emerald-50/20'
                    : requestedTier === plan.id
                      ? 'ring-2 ring-amber-500 shadow-lg scale-[1.01]'
                      : isNextUpgrade
                        ? 'ring-2 ring-brand-500/50 shadow-md'
                        : ''
                  }`}
              >
                {isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-emerald-600 text-white text-[9.5px] sm:text-[10px] font-black uppercase px-3 py-0.5 rounded-full shadow-md tracking-wide flex items-center justify-center flex-nowrap shrink-0 z-10">
                    <span className="whitespace-nowrap shrink-0">
                      {plan.id === 'enterprise' ? 'Already Current Plan • Final Tier' : 'Already Current Plan'}
                    </span>
                  </div>
                )}
                {!isCurrent && isNextUpgrade && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-brand-600 text-white text-[9px] font-black uppercase px-3 py-0.5 rounded-full shadow-md tracking-wider flex items-center justify-center flex-nowrap shrink-0 z-10">
                    <span className="whitespace-nowrap shrink-0">Recommended Next Upgrade</span>
                  </div>
                )}
                {!isCurrent && !isNextUpgrade && plan.id === 'enterprise' && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-slate-900 text-white text-[9.5px] sm:text-[10px] font-black uppercase px-3 py-0.5 rounded-full shadow-sm tracking-wider flex items-center justify-center flex-nowrap shrink-0 z-10">
                    <span className="whitespace-nowrap shrink-0">Enterprise • Final Tier</span>
                  </div>
                )}
                {!isCurrent && !isNextUpgrade && plan.id === 'pro' && !isStudent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-brand-600 text-white text-[9.5px] sm:text-[10px] font-black uppercase px-3 py-0.5 rounded-full shadow-sm tracking-wider flex items-center justify-center flex-nowrap shrink-0 z-10">
                    <span className="whitespace-nowrap shrink-0">Most Popular</span>
                  </div>
                )}
                {!isCurrent && !isNextUpgrade && isStudent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-[9.5px] sm:text-[10px] font-black uppercase px-3 py-0.5 rounded-full shadow-md flex items-center justify-center flex-nowrap shrink-0 gap-1 z-10">
                    <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                    <span className="whitespace-nowrap shrink-0">{studentEligibility.badgeLabel}</span>
                  </div>
                )}
                <div>
                  <h3 className={`font-black text-xl mb-1 flex items-center gap-1.5 ${planTheme.titleColor}`}>
                    {plan.name}
                    {isStudent && <GraduationCap className="w-4 h-4 text-amber-500" />}
                  </h3>
                  <div className="mb-4">
                    {isStudent ? (
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-3xl font-black text-amber-600">₹99</span>
                          <span className="text-slate-600 dark:text-slate-400 line-through text-sm font-semibold">₹499</span>
                          <span className="text-slate-500 text-sm font-medium ml-1">/month</span>
                        </div>
                        <p className="text-[11px] text-amber-700 font-semibold mt-1">
                          {studentEligibility.subtitle}
                        </p>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-1">
                        <span className={`text-3xl font-black ${planTheme.priceColor}`}>
                          {plan.price === 0 ? '₹0' : `₹${plan.price}`}
                        </span>
                        <span className="text-slate-500 text-sm font-medium">
                          {plan.price === 0 ? '/forever' : '/month'}
                        </span>
                      </div>
                    )}
                  </div>
                  <ul className="space-y-2.5 mb-6">
                    {plan.features.map((f) => (
                      <li
                        key={f.label}
                        className={`flex items-start gap-2 text-xs sm:text-sm font-medium ${f.included ? 'text-slate-700' : 'text-slate-600 dark:text-slate-400 line-through'
                          }`}
                      >
                        <Check
                          className={`w-4 h-4 flex-shrink-0 mt-0.5 ${f.included ? 'text-emerald-600 font-bold' : 'text-slate-300'
                            }`}
                        />
                        <span>{f.label}</span>
                      </li>
                    ))}
                    <li className="flex items-start gap-2 text-xs sm:text-sm font-medium text-slate-700">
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
                      className="w-full py-2.5 px-3 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-800 font-bold text-xs sm:text-sm cursor-not-allowed flex items-center justify-center gap-1.5 shadow-2xs"
                    >
                      <Check className="w-4 h-4 text-emerald-600 font-bold shrink-0" />
                      <span>{plan.id === 'enterprise' ? 'Already Current Plan • Final Tier' : 'Already Current Plan'}</span>
                    </button>
                  ) : isEnterprise ? (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="w-full text-center py-2.5 px-3 rounded-xl bg-slate-100 text-slate-500 font-semibold text-xs border border-slate-200 cursor-not-allowed"
                    >
                      Included in Enterprise Tier
                    </button>
                  ) : isLowerTier ? (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="w-full text-center py-2.5 px-3 rounded-xl bg-slate-100 text-slate-500 font-semibold text-xs border border-slate-200 cursor-not-allowed"
                    >
                      Included in {activePlanObj.name} Tier
                    </button>
                  ) : isStudent ? (
                    <button
                      type="button"
                      onClick={() => handlePlanClick(plan)}
                      className="w-full py-2.5 rounded-xl font-bold text-sm transition-all bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-90 text-white shadow-md flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
                    >
                      <GraduationCap className="w-4 h-4" />
                      <span>{studentEligibility.cardCtaLabel}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handlePlanClick(plan)}
                      className={`w-full block text-center py-2.5 rounded-xl font-bold text-sm transition-all duration-200 active:scale-95 cursor-pointer ${isNextUpgrade || plan.id === 'pro'
                        ? 'bg-brand-600 hover:bg-brand-700 text-white shadow-md shadow-brand-500/20'
                        : 'btn-secondary text-slate-800 font-semibold'
                        }`}
                    >
                      {isNextUpgrade ? `Next Upgrade • ${plan.name}` : plan.price === 0 ? 'Get Started Free' : `Upgrade to ${plan.name}`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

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
