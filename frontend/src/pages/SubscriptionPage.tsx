// DocuFlow AI — Dedicated Subscription & Billing Management Page
import React, { useState, useEffect } from 'react';
import { Crown } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { SUBSCRIPTION_PLANS, getNextPlan, isLastSubscription, getPlanTierIndex } from '@/utils/tools';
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
  const nextPlan = getNextPlan(activePlanId);
  const isEnterprise = isLastSubscription(activePlanId);
  const activeTierIndex = getPlanTierIndex(activePlanId);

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
    <div className="space-y-8 animate-fade-in max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900">Subscription & Plan</h1>
            <span className={`text-xs font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider ${activePlanId === 'enterprise'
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

        {isEnterprise ? (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-pink-500/10 border border-indigo-200 text-indigo-900 font-bold text-xs sm:text-sm shadow-2xs">
            <Crown className="w-4 h-4 text-amber-500" />
            <span>Highest Tier Active • VIP Enterprise (Final Plan)</span>
          </div>
        ) : nextPlan ? (
          <button
            onClick={() => handleSelectPlan(nextPlan)}
            className="btn-primary flex items-center gap-2 text-sm py-2.5 px-5 shadow-md shadow-blue-500/20 rounded-xl whitespace-nowrap cursor-pointer"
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

      {/* Official GST Invoices & Billing History */}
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
        onVerificationApproved={() => {
          refetchStudentStatus();
          handleSelectPlan({ ...SUBSCRIPTION_PLANS.find((p) => p.id === 'student'), price: 99 });
        }}
        onProceedToPayment={(studentPlan) => {
          handleSelectPlan(studentPlan);
        }}
      />
    </div>
  );
};

export default SubscriptionPage;
