// DocuFlow AI — Dedicated Subscription & Billing Management Page
import React, { useState, useEffect } from 'react';
import {
  Crown, Check, Zap, Bot, HardDrive, ShieldCheck, Download, GraduationCap, Sparkles
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { SUBSCRIPTION_PLANS } from '@/utils/tools';
import { PaymentModal, PaymentPlan } from '@/components/payment/PaymentModal';
import { WelcomeProPrompt } from '@/components/payment/WelcomeProPrompt';
import { StudentProgramModal } from '@/components/student/StudentProgramModal';
import { downloadTaxInvoice } from '@/utils/invoiceHelper';
import { useQuery } from '@tanstack/react-query';
import apiClient from '@/api/client';
import toast from 'react-hot-toast';

export const SubscriptionPage: React.FC = () => {
  const { user } = useAuthStore();
  const [selectedPlan, setSelectedPlan] = useState<PaymentPlan | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isStudentModalOpen, setIsStudentModalOpen] = useState(false);
  const [welcomePromptData, setWelcomePromptData] = useState<any>(null);

  // Sync user from backend on mount so active plan and quotas are 100% current
  useEffect(() => {
    apiClient.get('/auth/me')
      .then(({ data }) => {
        if (data) {
          useAuthStore.getState().setUser(data);
        }
      })
      .catch(() => {});
  }, []);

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
  });

  // Fetch past transactions & invoices
  const { data: historyData, refetch: refetchHistory } = useQuery({
    queryKey: ['payment-history'],
    queryFn: async () => {
      try {
        const { data } = await apiClient.get('/payments/history');
        return data;
      } catch {
        return { transactions: [] };
      }
    },
  });

  const activePlanId = (user?.plan || localStorage.getItem('docuflow_active_plan') || 'free').toLowerCase();
  const currentPlan = SUBSCRIPTION_PLANS.find((p) => p.id === activePlanId) || SUBSCRIPTION_PLANS[0];

  const handleSelectPlan = (plan: any) => {
    if (plan.id === 'free') {
      toast.success('You are already on the standard Free tier.');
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

  const handlePaymentSuccess = async (transactionData: any) => {
    setWelcomePromptData(transactionData);
    try {
      const { data } = await apiClient.get('/auth/me');
      if (data) {
        useAuthStore.getState().setUser(data);
      }
    } catch {
      if (transactionData?.plan) {
        localStorage.setItem('docuflow_active_plan', transactionData.plan);
      }
    }
    refetchStudentStatus();
    refetchHistory();
  };

  // Usage percentages & limits calculations
  const maxConversions = currentPlan.limits.conversions_per_month;
  const conversionsUsed = user?.conversions_used || 0;
  const conversionsPct = maxConversions > 0 ? Math.min(100, Math.round((conversionsUsed / maxConversions) * 100)) : 0;

  const maxAi = currentPlan.limits.ai_requests_per_month;
  const aiUsed = user?.ai_requests_used || 0;
  const aiPct = maxAi > 0 ? Math.min(100, Math.round((aiUsed / maxAi) * 100)) : 0;

  const storageMaxGb = currentPlan.limits.storage_gb;
  const storageUsedBytes = user?.storage_used_bytes || 0;
  const storageUsedGb = Number((storageUsedBytes / (1024 * 1024 * 1024)).toFixed(2));
  const storagePct = storageMaxGb > 0 ? Math.min(100, Math.round((storageUsedGb / storageMaxGb) * 100)) : 0;

  return (
    <div className="space-y-8 animate-fade-in max-w-6xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900">Subscription & Plan</h1>
            <span className={`text-xs font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
              activePlanId === 'enterprise'
                ? 'bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 text-white shadow-md'
                : activePlanId !== 'free'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 border border-slate-200'
            }`}>
              {currentPlan.name} Active
            </span>
          </div>
          <p className="text-slate-600 text-sm font-medium">
            Manage your plan limits, billing details, and download official GST tax invoices.
          </p>
        </div>

        {activePlanId === 'free' && (
          <button
            onClick={() => handleSelectPlan(SUBSCRIPTION_PLANS.find(p => p.id === 'pro'))}
            className="btn-primary flex items-center gap-2 text-sm py-2.5 px-5 shadow-md shadow-blue-500/20 rounded-xl whitespace-nowrap cursor-pointer"
          >
            <Crown className="w-4 h-4 text-amber-300" />
            <span>Upgrade to Pro (₹499)</span>
          </button>
        )}
      </div>

      {/* Quota & Usage Progress Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Conversions Card */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-blue-600" /> Monthly Conversions
            </span>
            <span className="text-xs font-bold text-slate-900">
              {conversionsUsed} / {maxConversions === -1 ? 'Unlimited' : maxConversions}
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 border border-slate-200 rounded-full overflow-hidden p-0.5">
            <div
              className="h-full bg-blue-600 rounded-full transition-all duration-500"
              style={{ width: `${maxConversions === -1 ? 15 : conversionsPct}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500">
            {maxConversions === -1 ? 'Unlimited high-speed processing' : `${Math.max(0, maxConversions - conversionsUsed)} remaining this month`}
          </p>
        </div>

        {/* AI Document Quota Card */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
              <Bot className="w-4 h-4 text-purple-600" /> AI Document Quota
            </span>
            <span className="text-xs font-bold text-slate-900">
              {aiUsed} / {maxAi === -1 ? 'Unlimited' : maxAi}
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 border border-slate-200 rounded-full overflow-hidden p-0.5">
            <div
              className="h-full bg-purple-600 rounded-full transition-all duration-500"
              style={{ width: `${maxAi === -1 ? 15 : aiPct}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500">
            {maxAi === -1 ? 'Unlimited AI analysis & summarization' : `${Math.max(0, maxAi - aiUsed)} AI queries remaining`}
          </p>
        </div>

        {/* Cloud Storage Card */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
              <HardDrive className="w-4 h-4 text-emerald-600" /> Cloud Storage
            </span>
            <span className="text-xs font-bold text-slate-900">
              {storageUsedGb} GB / {storageMaxGb} GB
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 border border-slate-200 rounded-full overflow-hidden p-0.5">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-500"
              style={{ width: `${storagePct}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500">
            Encrypted storage with instant one-click downloads
          </p>
        </div>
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
                handleSelectPlan({ ...SUBSCRIPTION_PLANS.find((p) => p.id === 'student'), price: 9 });
              } else {
                setIsStudentModalOpen(true);
              }
            }}
            className="py-3.5 px-6 rounded-2xl font-bold text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 whitespace-nowrap bg-gradient-to-r from-amber-500 to-blue-600 text-white hover:opacity-95 transition-transform active:scale-95 cursor-pointer"
          >
            <GraduationCap className="w-4 h-4 text-white" />
            <span>
              {studentStatus?.is_eligible_for_9_rupees ? 'Claim ₹9 Student Plan' : 'Verify ID for ₹9 Plan'}
            </span>
          </button>
        </div>
      </div>

      {/* Available Plans Switcher Grid */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <span>Available Plans</span>
          <span className="text-xs font-normal text-slate-500">• Real-time activation via UPI or Card</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const isCurrent = plan.id === activePlanId;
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
              enterprise: {
                titleColor: 'text-indigo-600',
                priceColor: 'text-indigo-600',
                border: 'border-indigo-400 ring-2 ring-indigo-500/20 bg-indigo-50/10 shadow-md',
              },
            }[plan.id as 'free' | 'student' | 'pro' | 'business' | 'enterprise'] || {
              titleColor: 'text-slate-900',
              priceColor: 'text-slate-900',
              border: 'border-slate-200 bg-white',
            };

            return (
              <div
                key={plan.id}
                className={`relative rounded-2xl p-5 pt-6 flex flex-col justify-between transition-all border ${planTheme.border} ${
                  isCurrent ? 'ring-2 ring-emerald-500 bg-emerald-50/20' : ''
                }`}
              >
                {plan.id === 'pro' && !isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[9px] font-black uppercase px-3 py-0.5 rounded-full shadow-sm tracking-wider">
                    Most Popular
                  </div>
                )}
                {isStudent && !isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full shadow-md flex items-center gap-1">
                    <GraduationCap className="w-3 h-3" />
                    <span>{isStudentEligible ? 'ID Verified (₹9)' : 'Student ₹9'}</span>
                  </div>
                )}
                {isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-emerald-600 text-white text-[9px] font-black uppercase px-3 py-0.5 rounded-full shadow-md tracking-wider">
                    Current Plan
                  </div>
                )}

                <div>
                  <h3 className={`font-black text-lg mt-1 mb-1 flex items-center gap-1.5 ${planTheme.titleColor}`}>
                    {plan.name}
                    {isStudent && <GraduationCap className="w-4 h-4 text-amber-500" />}
                    {plan.id === 'pro' && <Crown className="w-4 h-4 text-amber-500" />}
                  </h3>
                  <div className="mb-3">
                    {isStudent ? (
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-black text-amber-600">₹9</span>
                        <span className="text-slate-400 line-through text-xs font-semibold">₹99</span>
                        <span className="text-slate-500 text-xs font-medium ml-1">/month</span>
                      </div>
                    ) : (
                      <div>
                        <span className={`text-2xl font-black ${planTheme.priceColor}`}>
                          {plan.price === 0 ? 'Free' : `₹${plan.price}`}
                        </span>
                        {plan.price > 0 && <span className="text-slate-500 text-xs font-medium ml-1">/month</span>}
                      </div>
                    )}
                  </div>

                  <ul className="space-y-2 mb-6 text-xs font-medium">
                    {plan.features.map((f) => (
                      <li
                        key={f.label}
                        className={`flex items-start gap-1.5 ${
                          f.included ? 'text-slate-700' : 'text-slate-400 line-through'
                        }`}
                      >
                        <Check
                          className={`w-3.5 h-3.5 flex-shrink-0 mt-0.5 ${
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
                    <div className="text-center py-2 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-800 font-bold text-xs">
                      Active Plan
                    </div>
                  ) : isStudent ? (
                    <button
                      onClick={() => handleSelectPlan(plan)}
                      className="w-full py-2.5 rounded-xl font-bold text-xs transition-all bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-90 text-white shadow-md flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>{isStudentEligible ? 'Claim for ₹9' : 'Verify ID for ₹9'}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handleSelectPlan(plan)}
                      className={`w-full py-2.5 rounded-xl font-bold text-xs transition-all duration-200 active:scale-95 cursor-pointer ${
                        plan.id === 'pro'
                          ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20'
                          : 'btn-secondary text-slate-800 font-semibold'
                      }`}
                    >
                      {plan.price === 0 ? 'Standard Free' : `Upgrade to ${plan.name}`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Transaction & Billing History Table */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Billing History & GST Invoices</h2>

        <div className="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-xs">
          {historyData?.transactions?.length ? (
            <div className="overflow-x-auto">
              <table className="data-table text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600 font-bold">
                    <th>Invoice / Date</th>
                    <th>Plan</th>
                    <th>Amount (INR)</th>
                    <th>Payment Method</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historyData.transactions.map((tx: any) => (
                    <tr key={tx.id || tx.transaction_id}>
                      <td>
                        <p className="font-mono text-slate-900 font-semibold">{tx.invoice_number}</p>
                        <p className="text-[10px] text-slate-500">
                          {tx.created_at ? new Date(tx.created_at).toLocaleDateString() : 'Recent'}
                        </p>
                      </td>
                      <td className="capitalize font-bold text-blue-600">{tx.plan}</td>
                      <td className="font-bold text-slate-900">₹{tx.amount}.00</td>
                      <td className="text-slate-600 font-medium">{tx.payment_method}</td>
                      <td>
                        <span className="badge badge-success text-[10px]">PAID</span>
                      </td>
                      <td>
                        <button
                          onClick={() => downloadTaxInvoice(tx)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-700 transition-colors font-bold text-xs border border-brand-200 cursor-pointer shadow-2xs"
                          title="Download Official GST Tax Invoice"
                        >
                          <Download className="w-3.5 h-3.5 text-brand-600" />
                          <span>Invoice (PDF)</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-slate-400 text-xs">
              <ShieldCheck className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p>No past billing records found.</p>
              <p className="text-slate-500 mt-1">When you upgrade to a paid tier, official GST tax receipts appear here.</p>
            </div>
          )}
        </div>
      </div>

      {/* Payment Gateway Modal */}
      {selectedPlan && (
        <PaymentModal
          isOpen={isPaymentModalOpen}
          onClose={() => setIsPaymentModalOpen(false)}
          plan={selectedPlan}
          onPaymentSuccess={handlePaymentSuccess}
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

      {/* Welcome Celebration Board (Pure Welcome Board, Invoice in Dashboard) */}
      {welcomePromptData && (
        <WelcomeProPrompt
          isOpen={!!welcomePromptData}
          onClose={() => setWelcomePromptData(null)}
          transactionData={welcomePromptData}
        />
      )}
    </div>
  );
};

export default SubscriptionPage;
