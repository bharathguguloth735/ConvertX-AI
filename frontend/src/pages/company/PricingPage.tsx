// DocuFlow AI — PricingPage
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Sparkles, Crown, GraduationCap, CheckCircle2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { SUBSCRIPTION_PLANS, getNextPlan, isLastSubscription, getPlanTierIndex } from '@/utils/tools';
import { useAuthStore } from '@/store/authStore';
import { PaymentModal, PaymentPlan } from '@/components/payment/PaymentModal';
import { StudentProgramModal } from '@/components/student/StudentProgramModal';

// ─── PRICING PAGE ─────────────────────────────────────────────────────────────

export const PricingPage: React.FC = () => {
  const { user } = useAuthStore();
  const [selectedPlan, setSelectedPlan] = useState<PaymentPlan | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isStudentModalOpen, setIsStudentModalOpen] = useState(false);

  // Fetch student verification status
  const { data: studentStatus, refetch: refetchStudentStatus } = useQuery({
    queryKey: ['student-status'],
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

  const activePlan = (user?.plan || localStorage.getItem('docuflow_active_plan') || 'free').toLowerCase();
  const nextPlan = user ? getNextPlan(activePlan) : null;
  const isEnterprise = user ? isLastSubscription(activePlan) : false;
  const activeTierIndex = user ? getPlanTierIndex(activePlan) : -1;

  const handlePlanClick = (plan: any) => {
    if (plan.id === 'free') {
      toast.success('You already have access to the Free tier!');
      return;
    }
    if (plan.id === 'student') {
      if (studentStatus?.is_eligible_for_9_rupees) {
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

  const handlePaymentSuccess = () => {
    // Payment success handler
  };

  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-6 relative z-10">
      <div className="max-w-7xl mx-auto space-y-16">
        {/* Header */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 mb-4 shadow-xs">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Clear, Transparent Pricing</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black text-slate-900 tracking-tight mb-4">
            Plans for Every <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent">Workflow</span>
          </h1>
          <p className="text-slate-600 text-base sm:text-lg max-w-xl mx-auto leading-relaxed font-medium">
            Start completely free with zero credit card required. Upgrade as your file processing requirements scale.
          </p>
        </div>

        {/* Enterprise VIP Active Strip — Shown when logged-in as Enterprise */}
        {user?.plan === 'enterprise' && (
          <div className="relative overflow-hidden rounded-3xl p-6 bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-pink-500/10 border-2 border-indigo-200 bg-white/90 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <Crown className="w-6 h-6 text-amber-300" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-black text-slate-900">Enterprise VIP Plan Active</h3>
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-300">
                    Highest Tier
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Your account has unlocked unlimited conversions, 200 GB storage, 1 GB+ uploads, and dedicated REST APIs. No higher upgrades exist.
                </p>
              </div>
            </div>
            <Link
              to="/dashboard/subscription"
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              View Subscribed Plan Details →
            </Link>
          </div>
        )}

        {/* Student Active Strip — Shown when logged-in as Student */}
        {user?.plan === 'student' && (
          <div className="relative overflow-hidden rounded-2xl p-4 bg-amber-50/80 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              <GraduationCap className="w-5 h-5 text-amber-600 shrink-0" />
              <p className="text-xs text-amber-900 font-semibold">
                <strong>Student Program Active (₹99/mo)</strong> • You have verified student status with 100 conversions & 50 AI requests.
              </p>
            </div>
            <Link
              to="/dashboard/subscription"
              className="text-xs font-bold text-amber-700 hover:text-amber-800 underline whitespace-nowrap self-start sm:self-auto"
            >
              Manage Student Plan →
            </Link>
          </div>
        )}

        {/* Student Program Promo Banner — ONLY for Free users and Guests */}
        {(!user || user.plan === 'free') && (
          <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 bg-gradient-to-r from-amber-500/10 via-brand-500/10 to-purple-500/10 border border-amber-300 bg-white/90 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1 shadow-xs">
                    <GraduationCap className="w-3.5 h-3.5 text-amber-600" />
                    Special Student Program
                  </span>
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-xs">
                    <Sparkles className="w-3 h-3 text-emerald-600" />
                    Flat ₹99 / Month
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900">
                  Are you a <span className="text-amber-600">College</span> or <span className="text-blue-600">University</span> Student?
                </h3>
                <p className="text-slate-700 text-xs sm:text-sm max-w-xl font-medium leading-relaxed">
                  Unlock 100 high-speed conversions, 50 AI Document requests, and full Pro tool capabilities for just <strong className="text-amber-700 font-bold bg-amber-100 px-1.5 py-0.5 rounded">₹99/month</strong>. Upload your student card for instant AI student verification.
                </p>
              </div>
              <button
                onClick={() => {
                  if (studentStatus?.is_eligible_for_9_rupees) {
                    handlePlanClick({ ...SUBSCRIPTION_PLANS.find((p) => p.id === 'student'), price: 99 });
                  } else {
                    setIsStudentModalOpen(true);
                  }
                }}
                className="py-3.5 px-6 rounded-2xl font-bold text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 whitespace-nowrap bg-gradient-to-r from-amber-500 to-blue-600 text-white hover:opacity-95 transition-transform active:scale-95"
              >
                <GraduationCap className="w-4 h-4 text-white" />
                <span>
                  {studentStatus?.is_eligible_for_9_rupees ? 'Claim ₹99 Student Plan' : 'Verify ID for ₹99 Plan'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Pricing Cards — All 5 in One Clean Line on Desktop */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const isCurrent = !!user && plan.id === activePlan;
            const isStudent = plan.id === 'student';
            const isStudentEligible = isStudent && studentStatus?.is_eligible_for_9_rupees;
            const planTierIndex = getPlanTierIndex(plan.id);
            const isNextUpgrade = !!user && nextPlan?.id === plan.id;
            const isLowerTier = !!user && planTierIndex < activeTierIndex;

            const planTheme = {
              free: {
                titleColor: 'text-slate-900',
                priceColor: 'text-slate-900',
                border: 'border-slate-200 bg-white hover:border-slate-300',
              },
              student: {
                titleColor: 'text-amber-600',
                priceColor: 'text-amber-600',
                border: 'border-amber-300 ring-2 ring-amber-400/20 bg-amber-50/15 hover:border-amber-400',
              },
              pro: {
                titleColor: 'text-blue-600',
                priceColor: 'text-blue-600',
                border: 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/10 shadow-md',
              },
              business: {
                titleColor: 'text-purple-600',
                priceColor: 'text-purple-600',
                border: 'border-slate-200 bg-white hover:border-purple-300',
              },
              enterprise: {
                titleColor: 'text-indigo-600',
                priceColor: 'text-indigo-600',
                border: 'border-indigo-400 ring-2 ring-indigo-500/20 bg-indigo-50/10 shadow-sm hover:border-indigo-500',
              },
            }[plan.id as 'free' | 'student' | 'pro' | 'business' | 'enterprise'] || {
              titleColor: 'text-slate-900',
              priceColor: 'text-slate-900',
              border: 'border-slate-200 bg-white',
            };

            return (
              <div
                key={plan.id}
                onClick={(e) => {
                  if ((e.target as HTMLElement).tagName !== 'BUTTON') {
                    handlePlanClick(plan);
                  }
                }}
                className={`relative rounded-2xl p-5 flex flex-col justify-between transition-all border cursor-pointer hover:shadow-md ${planTheme.border} ${isCurrent ? 'ring-2 ring-emerald-500 bg-emerald-50/20' : isNextUpgrade ? 'ring-2 ring-blue-500/50 shadow-md' : ''
                  }`}
              >
                {isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-emerald-600 text-white text-[10px] font-black px-3.5 py-0.5 rounded-full shadow-md tracking-wide">
                    {plan.id === 'enterprise' ? 'Current Plan • Final Tier' : 'Current Active Plan'}
                  </div>
                )}
                {!isCurrent && isNextUpgrade && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white text-[9px] font-black uppercase px-3 py-0.5 rounded-full shadow-md tracking-wider animate-pulse">
                    Recommended Next Upgrade
                  </div>
                )}
                {!isCurrent && !isNextUpgrade && plan.id === 'enterprise' && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full shadow-sm tracking-wider">
                    Top Tier (Final Plan)
                  </div>
                )}
                {!isCurrent && !isNextUpgrade && plan.id === 'pro' && !isStudent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[10px] font-black uppercase px-3 py-0.5 rounded-full shadow-sm tracking-wider whitespace-nowrap">
                    Most Popular
                  </div>
                )}
                {!isCurrent && !isNextUpgrade && isStudent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-xs font-black uppercase px-3 py-1 rounded-full shadow-md flex items-center gap-1">
                    <GraduationCap className="w-3.5 h-3.5" />
                    {isStudentEligible ? 'ID Verified (₹99)' : '₹99 with Student ID'}
                  </div>
                )}
                <div>
                  <h3 className={`font-black text-xl mb-1 flex items-center gap-1.5 ${planTheme.titleColor}`}>
                    {plan.name}
                    {isStudent && <GraduationCap className="w-4 h-4 text-amber-500" />}
                    {plan.id === 'pro' && <Crown className="w-4 h-4 text-amber-500" />}
                  </h3>
                  <div className="mb-4">
                    {isStudent ? (
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-3xl font-black text-amber-600">₹99</span>
                          <span className="text-slate-400 line-through text-sm font-semibold">₹499</span>
                          <span className="text-slate-500 text-sm font-medium ml-1">/month</span>
                        </div>
                        <p className="text-[11px] text-amber-700 font-semibold mt-1">
                          {isStudentEligible ? '✓ Student ID verified rate' : 'Special rate with valid Student ID card'}
                        </p>
                      </div>
                    ) : (
                      <div>
                        <span className={`text-3xl font-black ${planTheme.priceColor}`}>
                          {plan.price === 0 ? 'Free' : `₹${plan.price}`}
                        </span>
                        {plan.price > 0 && <span className="text-slate-500 text-sm font-medium ml-1">/month</span>}
                      </div>
                    )}
                  </div>
                  <ul className="space-y-2.5 mb-6">
                    {plan.features.map((f) => (
                      <li
                        key={f.label}
                        className={`flex items-start gap-2 text-xs sm:text-sm font-medium ${f.included ? 'text-slate-700' : 'text-slate-400 line-through'
                          }`}
                      >
                        <Check
                          className={`w-4 h-4 flex-shrink-0 mt-0.5 ${f.included ? 'text-emerald-600 font-bold' : 'text-slate-300'
                            }`}
                        />
                        <span>{f.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  {isCurrent ? (
                    <button
                      onClick={() => handlePlanClick(plan)}
                      className="w-full py-2.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-800 font-bold text-sm transition-all duration-200 active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <Check className="w-4 h-4 text-emerald-600 font-bold" />
                      <span>{plan.id === 'enterprise' ? 'Active • Final Tier' : 'Current Plan • Manage'}</span>
                    </button>
                  ) : isEnterprise ? (
                    <div className="text-center py-2.5 rounded-xl bg-slate-100 text-slate-500 font-semibold text-xs border border-slate-200">
                      Included in Enterprise Tier
                    </div>
                  ) : isLowerTier ? (
                    <div className="text-center py-2.5 rounded-xl bg-slate-100 text-slate-500 font-semibold text-xs border border-slate-200">
                      Included in Current Plan
                    </div>
                  ) : isStudent ? (
                    <button
                      onClick={() => handlePlanClick(plan)}
                      className="w-full py-2.5 rounded-xl font-bold text-sm transition-all bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-90 text-white shadow-md flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
                    >
                      <GraduationCap className="w-4 h-4" />
                      <span>{isStudentEligible ? 'Claim for ₹99' : 'Verify ID for ₹99'}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handlePlanClick(plan)}
                      className={`w-full block text-center py-2.5 rounded-xl font-bold text-sm transition-all duration-200 active:scale-95 cursor-pointer ${isNextUpgrade
                          ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20'
                          : plan.id === 'pro'
                            ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20'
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
          onVerificationApproved={() => {
            refetchStudentStatus();
          }}
          onProceedToPayment={(studentPlan) => {
            setSelectedPlan(studentPlan);
            setIsPaymentModalOpen(true);
          }}
        />

        {/* Feature Matrix */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm">
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 mb-6 text-center">
            Detailed Plan Comparison
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="pb-3 font-bold text-slate-900">Feature</th>
                  <th className="pb-3 font-bold text-center text-slate-700">Free</th>
                  <th className="pb-3 font-bold text-center text-amber-600">Student</th>
                  <th className="pb-3 font-bold text-center text-blue-600">Pro</th>
                  <th className="pb-3 font-bold text-center text-purple-600">Business</th>
                  <th className="pb-3 font-bold text-center text-indigo-600">Enterprise</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">Monthly Conversions</td>
                  <td className="py-3.5 text-center font-medium text-slate-600">10</td>
                  <td className="py-3.5 text-center font-semibold text-amber-600">100</td>
                  <td className="py-3.5 text-center text-blue-600 font-bold bg-blue-50/50 rounded-lg">1,000</td>
                  <td className="py-3.5 text-center font-semibold text-purple-600">Unlimited</td>
                  <td className="py-3.5 text-center font-bold text-indigo-600">Unlimited (SLA)</td>
                </tr>
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">Cloud Storage</td>
                  <td className="py-3.5 text-center font-medium text-slate-600">500 MB</td>
                  <td className="py-3.5 text-center font-semibold text-amber-600">5 GB</td>
                  <td className="py-3.5 text-center text-blue-600 font-bold bg-blue-50/50 rounded-lg">25 GB</td>
                  <td className="py-3.5 text-center font-semibold text-purple-600">100 GB</td>
                  <td className="py-3.5 text-center font-semibold text-indigo-600">200 GB</td>
                </tr>
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">Max File Size</td>
                  <td className="py-3.5 text-center font-medium text-slate-600">10 MB</td>
                  <td className="py-3.5 text-center font-semibold text-amber-600">50 MB</td>
                  <td className="py-3.5 text-center text-blue-600 font-bold bg-blue-50/50 rounded-lg">200 MB</td>
                  <td className="py-3.5 text-center font-semibold text-purple-600">500 MB</td>
                  <td className="py-3.5 text-center font-semibold text-indigo-600">1 GB+</td>
                </tr>
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">AI Requests/month</td>
                  <td className="py-3.5 text-center font-medium text-slate-600">20</td>
                  <td className="py-3.5 text-center font-semibold text-amber-600">50</td>
                  <td className="py-3.5 text-center text-blue-600 font-bold bg-blue-50/50 rounded-lg">500</td>
                  <td className="py-3.5 text-center font-semibold text-purple-600">Unlimited</td>
                  <td className="py-3.5 text-center font-bold text-indigo-600">Unlimited VIP</td>
                </tr>
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">Batch Zip Processing</td>
                  <td className="py-3.5 text-center text-slate-300 font-bold">—</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base">✓</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base bg-blue-50/50 rounded-lg">✓</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base">✓</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base">✓</td>
                </tr>
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">REST API Access</td>
                  <td className="py-3.5 text-center text-slate-300 font-bold">—</td>
                  <td className="py-3.5 text-center text-slate-300 font-bold">—</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base bg-blue-50/50 rounded-lg">✓</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base">✓</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base">✓ Dedicated</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PricingPage;
