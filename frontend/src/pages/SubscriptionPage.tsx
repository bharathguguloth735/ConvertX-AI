// ConvertXAI — Dedicated Subscription & Billing Management Page
import React, { useState, useEffect, useRef } from 'react';
import { Crown } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { SUBSCRIPTION_PLANS, getNextPlan, isLastSubscription, getPlanTierIndex, getStudentPlanEligibility } from '@/utils/tools';
import { PaymentModal, PaymentPlan } from '@/components/payment/PaymentModal';
import { StudentProgramModal } from '@/components/student/StudentProgramModal';
import { PlanComparisonMatrix } from '@/components/subscription/PlanComparisonMatrix';
import { BillingHistoryTable } from '@/components/subscription/BillingHistoryTable';
import { UsageQuotaCards } from '@/components/subscription/UsageQuotaCards';
import { StudentBanner } from '@/components/subscription/StudentBanner';
import { EnterprisePlanCard } from '@/components/subscription/EnterprisePlanCard';
import { PlanTierGrid } from '@/components/subscription/PlanTierGrid';
import { useQuery } from '@tanstack/react-query';
import apiClient from '@/api/client';
import toast from 'react-hot-toast';

export const SubscriptionPage: React.FC = () => {
  const { user } = useAuthStore();
  const [selectedPlan, setSelectedPlan] = useState<PaymentPlan | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isStudentModalOpen, setIsStudentModalOpen] = useState(false);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const autoOpenedStudentRef = useRef(false);
  const autoOpenedCheckoutRef = useRef(false);

  // Sync user from backend on mount so active plan and quotas are 100% current
  useEffect(() => {
    apiClient.get('/auth/me')
      .then(({ data }) => {
        if (data) {
          useAuthStore.getState().setUser(data);
        }
      })
      .catch(() => { });
  }, []);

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

  // Fetch past transactions & invoices
  const { data: historyData, refetch: refetchHistory } = useQuery({
    queryKey: ['payment-history', user?.id ?? 'anonymous'],
    queryFn: async () => {
      try {
        const { data } = await apiClient.get('/payments/history');
        return data;
      } catch {
        return { transactions: [] };
      }
    },
    enabled: !!user,
  });

  const activePlanId = (user?.plan || localStorage.getItem('convertxai_active_plan') || 'free').toLowerCase();
  const currentPlan = SUBSCRIPTION_PLANS.find((p) => p.id === activePlanId) || SUBSCRIPTION_PLANS[0];
  const nextPlan = getNextPlan(activePlanId);
  const isEnterprise = isLastSubscription(activePlanId);
  const activeTierIndex = getPlanTierIndex(activePlanId);

  // Resume Student or paid tier checkout cleanly from deep links (?openStudent=true or ?tier=<plan>&checkout=true)
  useEffect(() => {
    if (typeof window === 'undefined' || !user) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('openStudent') === 'true' && !autoOpenedStudentRef.current && studentStatus !== undefined) {
      autoOpenedStudentRef.current = true;
      if (isEnterprise || activePlanId === 'student' || getPlanTierIndex('student') < activeTierIndex) {
        return;
      }
      const studentPlan = SUBSCRIPTION_PLANS.find((p) => p.id === 'student');
      if (studentEligibility.isVerified && studentPlan) {
        setSelectedPlan({ ...studentPlan, price: 99 });
        setIsPaymentModalOpen(true);
      } else {
        setIsStudentModalOpen(true);
      }
      return;
    }

    if (params.get('checkout') === 'true' && !autoOpenedCheckoutRef.current) {
      const tierParam = (params.get('tier') || '').toLowerCase();
      const targetPlan = SUBSCRIPTION_PLANS.find((p) => p.id === tierParam);
      autoOpenedCheckoutRef.current = true;
      if (
        targetPlan &&
        tierParam !== 'free' &&
        tierParam !== 'student' &&
        !isEnterprise &&
        tierParam !== activePlanId &&
        getPlanTierIndex(tierParam) > activeTierIndex
      ) {
        setSelectedPlan(targetPlan);
        setIsPaymentModalOpen(true);
      }
    }
  }, [user, studentStatus, studentEligibility.isVerified, activePlanId, activeTierIndex, isEnterprise]);

  const handleSelectPlan = (plan: any) => {
    const targetIdx = getPlanTierIndex(plan.id);
    if (plan.id === activePlanId || isEnterprise || targetIdx < activeTierIndex) {
      return;
    }
    if (plan.id === 'free') {
      toast.success('You are already on the standard Free tier.');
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

  const handlePaymentSuccess = async (transactionData: any) => {
    try {
      if (typeof (apiClient as any).refreshSession === 'function') {
        await (apiClient as any).refreshSession({ force: true, retryTransient: false }).catch(() => {});
      }
      const { data } = await apiClient.get('/auth/me');
      if (data) {
        useAuthStore.getState().setUser(data);
      }
    } catch {
      if (transactionData?.plan) {
        localStorage.setItem('convertxai_active_plan', transactionData.plan);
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
    <div className="space-y-6 sm:space-y-8 animate-fade-in w-full pb-12 overflow-x-clip">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 mb-1.5">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white leading-tight">
              Subscription & Plan
            </h1>
            <span
              className={`shrink-0 flex-shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-sm ${
                activePlanId === 'enterprise'
                  ? 'bg-slate-900 text-white shadow-slate-900/25 ring-1 ring-slate-800'
                  : activePlanId !== 'free'
                    ? 'bg-brand-600 text-white shadow-brand-500/25 ring-1 ring-brand-700'
                    : 'bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              <span>{currentPlan.name} Active</span>
            </span>
          </div>
          <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm font-medium">
            Manage your plan limits, billing details, and download official invoices.
          </p>
        </div>

        {isEnterprise ? (
          <div className="w-full sm:w-fit flex items-center gap-2 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-gradient-to-r from-slate-900/5 via-brand-500/10 to-brand-600/10 dark:from-slate-800/80 dark:to-brand-950/50 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-bold text-[11px] sm:text-sm shadow-2xs leading-snug">
            <Crown className="w-4 h-4 text-amber-500 shrink-0" />
            <span>Highest Tier Active • VIP Enterprise (Final Plan)</span>
          </div>
        ) : nextPlan ? (
          <button
            onClick={() => handleSelectPlan(nextPlan)}
            className="btn-primary w-fit self-start sm:self-auto flex items-center gap-2 text-sm py-2.5 px-5 shadow-md shadow-brand-500/20 rounded-xl whitespace-nowrap cursor-pointer"
          >
            <Crown className="w-4 h-4 text-amber-300" />
            <span>Upgrade to {nextPlan.name} (₹{nextPlan.price})</span>
          </button>
        ) : null}
      </div>

      {/* Quota & Usage Progress Cards */}
      <UsageQuotaCards
        conversionsUsed={conversionsUsed}
        maxConversions={maxConversions}
        conversionsPct={conversionsPct}
        aiUsed={aiUsed}
        maxAi={maxAi}
        aiPct={aiPct}
        storageUsedGb={storageUsedGb}
        storageMaxGb={storageMaxGb}
        storagePct={storagePct}
      />

      {/* Student Program Banner & Info Strip */}
      <StudentBanner
        activePlanId={activePlanId}
        studentStatus={studentStatus}
        nextPlan={nextPlan}
        handleSelectPlan={handleSelectPlan}
        setIsStudentModalOpen={setIsStudentModalOpen}
      />

      {/* Conditional Plan View: Enterprise Showcase vs Progressive Ladder */}
      {isEnterprise ? (
        <EnterprisePlanCard
          conversionsUsed={conversionsUsed}
          storageUsedGb={storageUsedGb}
          aiUsed={aiUsed}
        />
      ) : (
        <PlanTierGrid
          activePlanId={activePlanId}
          activeTierIndex={activeTierIndex}
          currentPlanName={currentPlan.name}
          nextPlan={nextPlan}
          studentStatus={studentStatus}
          handleSelectPlan={handleSelectPlan}
        />
      )}

      {/* Detailed Plan Comparison Matrix */}
      <PlanComparisonMatrix
        activePlanId={activePlanId}
      />

      {/* Official Invoices & Billing History */}
      <BillingHistoryTable
        transactions={historyData?.transactions}
        selectedTxId={selectedTxId}
        onSelectTxId={setSelectedTxId}
      />

      {/* Payment Checkout Modal */}
      {selectedPlan && (
        <PaymentModal
          isOpen={isPaymentModalOpen}
          onClose={() => setIsPaymentModalOpen(false)}
          plan={selectedPlan}
          onPaymentSuccess={handlePaymentSuccess}
        />
      )}

      {/* Student Verification ID Upload Modal */}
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
          const canonicalStudentPlan = SUBSCRIPTION_PLANS.find((p) => p.id === 'student');
          setSelectedPlan({ ...(canonicalStudentPlan || studentPlan), ...studentPlan, price: 99 });
          setIsPaymentModalOpen(true);
        }}
      />
    </div>
  );
};

export default SubscriptionPage;
