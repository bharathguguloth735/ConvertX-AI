// DocuFlow AI — Dedicated Subscription & Billing Management Page
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Crown, Check, Zap, Bot, HardDrive, ShieldCheck, GraduationCap, Sparkles,
  Key, Layers, CheckCircle2
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { SUBSCRIPTION_PLANS, getNextPlan, isLastSubscription, getPlanTierIndex } from '@/utils/tools';
import { PaymentModal, PaymentPlan } from '@/components/payment/PaymentModal';
import { StudentProgramModal } from '@/components/student/StudentProgramModal';
import { PlanComparisonMatrix } from '@/components/subscription/PlanComparisonMatrix';
import { BillingHistoryTable } from '@/components/subscription/BillingHistoryTable';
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

      {/* Student Program Banner — ONLY shown to Free users */}
      {activePlanId === 'free' && (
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
                  handleSelectPlan({ ...SUBSCRIPTION_PLANS.find((p) => p.id === 'student'), price: 99 });
                } else {
                  setIsStudentModalOpen(true);
                }
              }}
              className="py-3.5 px-6 rounded-2xl font-bold text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 whitespace-nowrap bg-gradient-to-r from-amber-500 to-blue-600 text-white hover:opacity-95 transition-transform active:scale-95 cursor-pointer"
            >
              <GraduationCap className="w-4 h-4 text-white" />
              <span>
                {studentStatus?.is_eligible_for_9_rupees ? 'Claim ₹99 Student Plan' : 'Verify ID for ₹99 Plan'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Verified Student Info Strip — ONLY for Student tier users */}
      {activePlanId === 'student' && (
        <div className="rounded-2xl p-4 bg-amber-50/80 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-slate-900">Active Student Program</h4>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                  ID Verified • ₹99/mo
                </span>
              </div>
              <p className="text-xs text-slate-600">
                You receive 100 high-speed conversions, 50 AI requests, and 5 GB cloud storage.
              </p>
            </div>
          </div>
          {nextPlan && (
            <button
              onClick={() => handleSelectPlan(nextPlan)}
              className="btn-primary py-2 px-4 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              <Crown className="w-3.5 h-3.5 text-amber-300" />
              Upgrade to Pro (₹499)
            </button>
          )}
        </div>
      )}

      {/* ── CONDITIONAL PLAN VIEW: ENTERPRISE SHOWCASE vs PROGRESSIVE LADDER ── */}
      {isEnterprise ? (
        /* ── ENTERPRISE SUBSCRIBED PLAN DETAILED SPECIFICATIONS ── */
        <div className="space-y-6">
          <div className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-indigo-200/90 shadow-md space-y-6 relative overflow-hidden">
            {/* Ambient Background Accent */}
            <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-br from-indigo-500/10 via-purple-500/10 to-transparent rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-slate-100 pb-6 relative z-10">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase bg-gradient-to-r from-indigo-600 to-purple-600 text-white flex items-center gap-1.5 shadow-xs">
                    <Crown className="w-3.5 h-3.5 text-amber-300" />
                    Subscribed Plan: Enterprise VIP
                  </span>
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-300 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    Active & In Good Standing
                  </span>
                  <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                    Terminal Plan • Highest Tier
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
                  DocuFlow Enterprise VIP Plan
                </h2>
                <p className="text-slate-600 text-sm max-w-2xl font-medium leading-relaxed">
                  You are subscribed to the highest tier on DocuFlow AI. Your account operates with dedicated SLA compute, multi-gigabyte processing bandwidth, unlimited AI intelligence, and private REST API infrastructure. No upgrades are required.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-right shrink-0 min-w-[220px]">
                <p className="text-xs font-semibold text-slate-500">Plan Rate</p>
                <div className="flex items-baseline justify-end gap-1 my-1">
                  <span className="text-3xl font-black text-indigo-700">₹4,999</span>
                  <span className="text-xs font-medium text-slate-500">/month</span>
                </div>
                <div className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-900 bg-indigo-100/70 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-700" /> 100% Unlocked
                </div>
              </div>
            </div>

            {/* 6 Rich Detailed Specification Blocks */}
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-2">
                <span>Enterprise Detailed Plan Specifications</span>
                <span className="text-xs font-normal text-slate-500 normal-case">• Complete Breakdown of Your Active Privileges</span>
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* 1. Monthly Conversions */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                      <Zap className="w-5 h-5 text-blue-600" />
                    </div>
                    <span className="text-[11px] font-black uppercase text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                      Unlimited SLA
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">Monthly Document Conversions</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Unrestricted conversions with parallel multi-threading and guaranteed 99.9% uptime SLA processing queue.
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500 pt-1 border-t border-slate-200/60">
                    Current Usage: <strong>{conversionsUsed} converted</strong> (Uncapped)
                  </p>
                </div>

                {/* 2. Cloud Storage */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                      <HardDrive className="w-5 h-5 text-emerald-600" />
                    </div>
                    <span className="text-[11px] font-black uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      200 GB Secure
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">Cloud Storage Allocation</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    200 GB persistent AES-256 encrypted cloud storage with instant one-click batch downloading.
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500 pt-1 border-t border-slate-200/60">
                    Current Usage: <strong>{storageUsedGb} GB used</strong> of 200 GB limit
                  </p>
                </div>

                {/* 3. Max File Size */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                      <Layers className="w-5 h-5 text-amber-600" />
                    </div>
                    <span className="text-[11px] font-black uppercase text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                      1 GB+ Uploads
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">Maximum File Size Limit</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Upload and convert multi-gigabyte documents, high-resolution architectural scans, raw audio, and 4K video.
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500 pt-1 border-t border-slate-200/60">
                    Maximum Single File: <strong>1,024 MB (1 GB)</strong>
                  </p>
                </div>

                {/* 4. AI Document Intelligence */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                      <Bot className="w-5 h-5 text-purple-600" />
                    </div>
                    <span className="text-[11px] font-black uppercase text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-full">
                      VIP AI Uncapped
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">AI Intelligence & Q&A</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Unlimited AI Summarizer, Document Q&A RAG, OCR Scanner, and Invoice Classifier running on VIP GPU priority.
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500 pt-1 border-t border-slate-200/60">
                    Current Usage: <strong>{aiUsed} AI requests</strong> (Uncapped)
                  </p>
                </div>

                {/* 5. Batch Zip Processing */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center">
                      <Layers className="w-5 h-5 text-teal-600" />
                    </div>
                    <span className="text-[11px] font-black uppercase text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
                      ✓ Unlocked
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">Batch ZIP Multi-Processing</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Convert up to 50 documents simultaneously in parallel and bundle into lossless, clean ZIP downloads.
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500 pt-1 border-t border-slate-200/60">
                    Concurrency: <strong>Max Parallel Threads</strong>
                  </p>
                </div>

                {/* 6. Dedicated REST API */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                      <Key className="w-5 h-5 text-indigo-600" />
                    </div>
                    <span className="text-[11px] font-black uppercase text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                      ✓ Dedicated
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">Dedicated REST API & Webhooks</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Generate unlimited production secret keys, configure live event webhooks, and integrate into backend services.
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500 pt-1 border-t border-slate-200/60">
                    Endpoints: <strong>Full REST API & SDKs</strong>
                  </p>
                </div>
              </div>
            </div>

            {/* Enterprise Dedicated Action Toolbar */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
                <Crown className="w-4 h-4 text-amber-500" />
                <span>Enterprise privileges are active across all tools & workspaces.</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Link
                  to="/dashboard/settings"
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs border border-slate-200 transition-colors flex items-center gap-1.5"
                >
                  <Key className="w-3.5 h-3.5 text-indigo-600" />
                  Manage REST API Keys
                </Link>
                <Link
                  to="/tools/batch"
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs border border-slate-200 transition-colors flex items-center gap-1.5"
                >
                  <Layers className="w-3.5 h-3.5 text-blue-600" />
                  Launch Batch ZIP Studio
                </Link>
                <Link
                  to="/tools/ai/summarize"
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs border border-slate-200 transition-colors flex items-center gap-1.5"
                >
                  <Bot className="w-3.5 h-3.5 text-purple-600" />
                  AI Intelligence Studio
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ── NON-ENTERPRISE: PROGRESSIVE UPGRADES GRID ── */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <span>Available Plans & Upgrades</span>
              <span className="text-xs font-normal text-slate-500">• Real-time activation via UPI or Card</span>
            </h2>
            <span className="text-xs font-semibold text-slate-600">
              Active Plan: <strong className="text-slate-900 capitalize">{currentPlan.name}</strong>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {SUBSCRIPTION_PLANS.map((plan) => {
              const isCurrent = plan.id === activePlanId;
              const isStudent = plan.id === 'student';
              const isStudentEligible = isStudent && studentStatus?.is_eligible_for_9_rupees;
              const planTierIndex = getPlanTierIndex(plan.id);
              const isNextUpgrade = nextPlan?.id === plan.id;
              const isLowerTier = planTierIndex < activeTierIndex;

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
                  className={`relative rounded-2xl p-5 pt-6 flex flex-col justify-between transition-all border ${planTheme.border} ${isCurrent ? 'ring-2 ring-emerald-500 bg-emerald-50/20' : isNextUpgrade ? 'ring-2 ring-blue-500/50 shadow-md' : ''
                    }`}
                >
                  {isCurrent && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-emerald-600 text-white text-[9px] font-black uppercase px-3 py-0.5 rounded-full shadow-md tracking-wider">
                      Current Active Plan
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
                  {!isCurrent && !isNextUpgrade && isStudent && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full shadow-md flex items-center gap-1">
                      <GraduationCap className="w-3 h-3" />
                      <span>{isStudentEligible ? 'ID Verified (₹99)' : 'Student ₹99'}</span>
                    </div>
                  )}
                  {!isCurrent && !isNextUpgrade && plan.id === 'pro' && !isStudent && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[9px] font-black uppercase px-3 py-0.5 rounded-full shadow-sm tracking-wider">
                      Most Popular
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
                          <span className="text-2xl font-black text-amber-600">₹99</span>
                          <span className="text-slate-400 line-through text-xs font-semibold">₹499</span>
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
                          className={`flex items-start gap-1.5 ${f.included ? 'text-slate-700' : 'text-slate-400 line-through'
                            }`}
                        >
                          <Check
                            className={`w-3.5 h-3.5 flex-shrink-0 mt-0.5 ${f.included ? 'text-emerald-600 font-bold' : 'text-slate-300'
                              }`}
                          />
                          <span>{f.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    {isCurrent ? (
                      <div className="text-center py-2.5 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-800 font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs">
                        <Check className="w-4 h-4 text-emerald-600 font-bold" />
                        <span>Current Active Plan</span>
                      </div>
                    ) : isLowerTier ? (
                      <div className="text-center py-2 rounded-xl bg-slate-100 text-slate-500 font-semibold text-xs border border-slate-200">
                        Included in Current Plan
                      </div>
                    ) : isStudent ? (
                      <button
                        onClick={() => handleSelectPlan(plan)}
                        className="w-full py-2.5 rounded-xl font-bold text-xs transition-all bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-90 text-white shadow-md flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                      >
                        <GraduationCap className="w-3.5 h-3.5" />
                        <span>{isStudentEligible ? 'Claim for ₹99' : 'Verify ID for ₹99'}</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => handleSelectPlan(plan)}
                        className={`w-full py-2.5 rounded-xl font-bold text-xs transition-all duration-200 active:scale-95 cursor-pointer ${isNextUpgrade
                          ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20'
                          : 'btn-secondary text-slate-800 font-semibold'
                          }`}
                      >
                        {isNextUpgrade ? `Next Upgrade • ${plan.name}` : `Upgrade to ${plan.name}`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Detailed Plan Comparison Matrix */}
      <PlanComparisonMatrix activePlanId={activePlanId} />

      {/* Transaction & Billing History Table */}
      <BillingHistoryTable
        transactions={historyData?.transactions}
        selectedTxId={selectedTxId}
        onSelectTxId={setSelectedTxId}
      />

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
    </div>
  );
};

export default SubscriptionPage;
