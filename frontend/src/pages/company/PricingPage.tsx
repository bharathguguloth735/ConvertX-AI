// DocuFlow AI — PricingPage
import React, { useState } from 'react';
import { Check, Sparkles, Crown, GraduationCap, CheckCircle2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { SUBSCRIPTION_PLANS } from '@/utils/tools';
import { useAuthStore } from '@/store/authStore';
import { PaymentModal, PaymentPlan } from '@/components/payment/PaymentModal';
import { WelcomeProPrompt } from '@/components/payment/WelcomeProPrompt';
import { StudentProgramModal } from '@/components/student/StudentProgramModal';

// ─── PRICING PAGE ─────────────────────────────────────────────────────────────

export const PricingPage: React.FC = () => {
  const { user } = useAuthStore();
  const [selectedPlan, setSelectedPlan] = useState<PaymentPlan | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isStudentModalOpen, setIsStudentModalOpen] = useState(false);
  const [welcomePromptData, setWelcomePromptData] = useState<any>(null);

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

  const handlePlanClick = (plan: any) => {
    if (plan.id === 'free') {
      toast.success('You already have access to the Free tier!');
      return;
    }
    if (plan.id === 'student') {
      if (studentStatus?.is_eligible_for_9_rupees) {
        setSelectedPlan({ ...plan, price: 9 });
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
    setWelcomePromptData(transactionData);
  };

  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-6 relative z-10">
      <div className="max-w-6xl mx-auto space-y-16">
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

        {/* Student Program Promo Banner */}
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
                  Flat ₹9 / Month
                </span>
              </div>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900">
                Are you a <span className="text-amber-600">College</span> or <span className="text-blue-600">University</span> Student?
              </h3>
              <p className="text-slate-700 text-xs sm:text-sm max-w-xl font-medium leading-relaxed">
                Unlock 100 high-speed conversions, 50 AI Document requests, and full Pro tool capabilities for just <strong className="text-amber-700 font-bold bg-amber-100 px-1.5 py-0.5 rounded">₹9/month</strong>. Upload your student card for instant AI OCR verification.
              </p>
            </div>
            <button
              onClick={() => {
                if (studentStatus?.is_eligible_for_9_rupees) {
                  handlePlanClick({ ...SUBSCRIPTION_PLANS.find((p) => p.id === 'student'), price: 9 });
                } else {
                  setIsStudentModalOpen(true);
                }
              }}
              className="py-3.5 px-6 rounded-2xl font-bold text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 whitespace-nowrap bg-gradient-to-r from-amber-500 to-blue-600 text-white hover:opacity-95 transition-transform active:scale-95"
            >
              <GraduationCap className="w-4 h-4 text-white" />
              <span>
                {studentStatus?.is_eligible_for_9_rupees ? 'Claim ₹9 Student Plan' : 'Verify ID for ₹9 Plan'}
              </span>
            </button>
          </div>
        </div>

        {/* Pricing Cards */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const isCurrent = plan.id === activePlan;
            const isStudent = plan.id === 'student';
            const isStudentEligible = isStudent && studentStatus?.is_eligible_for_9_rupees;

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
            }[plan.id as 'free' | 'student' | 'pro' | 'business'] || {
              titleColor: 'text-slate-900',
              priceColor: 'text-slate-900',
              border: 'border-slate-200 bg-white',
            };

            return (
              <div
                key={plan.id}
                className={`relative rounded-2xl p-6 flex flex-col justify-between transition-all border ${planTheme.border} ${
                  isCurrent ? 'ring-2 ring-emerald-500 bg-emerald-50/20' : ''
                }`}
              >
                {plan.id === 'pro' && !isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-black uppercase px-3.5 py-1 rounded-full shadow-sm tracking-wider">
                    Most Popular
                  </div>
                )}
                {isStudent && !isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-xs font-black uppercase px-3 py-1 rounded-full shadow-md flex items-center gap-1">
                    <GraduationCap className="w-3.5 h-3.5" />
                    {isStudentEligible ? 'ID Verified (₹9)' : '₹9 with Student ID'}
                  </div>
                )}
                {isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-emerald-600 text-white text-xs font-black px-3.5 py-1 rounded-full shadow-md tracking-wide">
                    Current Active Plan
                  </div>
                )}
                <div>
                  <h3 className={`font-black text-xl mb-1 flex items-center gap-1.5 ${planTheme.titleColor}`}>
                    {plan.name}
                    {isStudent && <GraduationCap className="w-5 h-5 text-amber-500" />}
                    {plan.id === 'pro' && <Crown className="w-4 h-4 text-amber-500" />}
                  </h3>
                  <div className="mb-4">
                    {isStudent ? (
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-3xl font-black text-amber-600">₹9</span>
                          <span className="text-slate-400 line-through text-sm font-semibold">₹99</span>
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
                        className={`flex items-start gap-2 text-xs sm:text-sm font-medium ${
                          f.included ? 'text-slate-700' : 'text-slate-400 line-through'
                        }`}
                      >
                        <Check
                          className={`w-4 h-4 flex-shrink-0 mt-0.5 ${
                            f.included ? 'text-emerald-600 font-bold' : 'text-slate-300'
                          }`}
                        />
                        <span>{f.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  {isCurrent ? (
                    <div className="text-center py-2.5 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-800 font-bold text-sm">
                      Current Plan
                    </div>
                  ) : isStudent ? (
                    <button
                      onClick={() => handlePlanClick(plan)}
                      className="w-full py-2.5 rounded-xl font-bold text-sm transition-all bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-90 text-white shadow-md flex items-center justify-center gap-2 active:scale-95"
                    >
                      <GraduationCap className="w-4 h-4" />
                      <span>{isStudentEligible ? 'Claim for ₹9' : 'Verify ID for ₹9'}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handlePlanClick(plan)}
                      className={`w-full block text-center py-2.5 rounded-xl font-bold text-sm transition-all duration-200 active:scale-95 ${
                        plan.id === 'pro'
                          ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20'
                          : 'btn-secondary text-slate-800 font-semibold'
                      }`}
                    >
                      {plan.price === 0 ? 'Get Started Free' : `Choose ${plan.name}`}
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

        {/* Welcome to DocuFlow AI Prompt */}
        {welcomePromptData && (
          <WelcomeProPrompt
            isOpen={!!welcomePromptData}
            onClose={() => setWelcomePromptData(null)}
            transactionData={welcomePromptData}
          />
        )}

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
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">Monthly Conversions</td>
                  <td className="py-3.5 text-center font-medium text-slate-600">10</td>
                  <td className="py-3.5 text-center font-semibold text-amber-600">100</td>
                  <td className="py-3.5 text-center text-blue-600 font-bold bg-blue-50/50 rounded-lg">1,000</td>
                  <td className="py-3.5 text-center font-semibold text-purple-600">Unlimited</td>
                </tr>
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">Cloud Storage</td>
                  <td className="py-3.5 text-center font-medium text-slate-600">500 MB</td>
                  <td className="py-3.5 text-center font-semibold text-amber-600">5 GB</td>
                  <td className="py-3.5 text-center text-blue-600 font-bold bg-blue-50/50 rounded-lg">25 GB</td>
                  <td className="py-3.5 text-center font-semibold text-purple-600">100 GB</td>
                </tr>
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">Max File Size</td>
                  <td className="py-3.5 text-center font-medium text-slate-600">10 MB</td>
                  <td className="py-3.5 text-center font-semibold text-amber-600">50 MB</td>
                  <td className="py-3.5 text-center text-blue-600 font-bold bg-blue-50/50 rounded-lg">200 MB</td>
                  <td className="py-3.5 text-center font-semibold text-purple-600">500 MB</td>
                </tr>
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">AI Requests / mo</td>
                  <td className="py-3.5 text-center text-slate-300 font-bold">—</td>
                  <td className="py-3.5 text-center font-semibold text-amber-600">50</td>
                  <td className="py-3.5 text-center text-blue-600 font-bold bg-blue-50/50 rounded-lg">500</td>
                  <td className="py-3.5 text-center font-semibold text-purple-600">Unlimited</td>
                </tr>
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">Batch Zip Processing</td>
                  <td className="py-3.5 text-center text-slate-300 font-bold">—</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base">✓</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base bg-blue-50/50 rounded-lg">✓</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base">✓</td>
                </tr>
                <tr>
                  <td className="py-3.5 font-bold text-slate-900">REST API Access</td>
                  <td className="py-3.5 text-center text-slate-300 font-bold">—</td>
                  <td className="py-3.5 text-center text-slate-300 font-bold">—</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base bg-blue-50/50 rounded-lg">✓</td>
                  <td className="py-3.5 text-center text-emerald-600 font-bold text-base">✓</td>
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
