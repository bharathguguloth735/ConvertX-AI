import React from 'react';
import { Link } from 'react-router-dom';
import { Crown, CheckCircle2, ShieldCheck, Zap, HardDrive, Layers, Bot, Key } from 'lucide-react';

export interface EnterprisePlanCardProps {
  conversionsUsed: number;
  storageUsedGb: number;
  aiUsed: number;
}

export const EnterprisePlanCard: React.FC<EnterprisePlanCardProps> = ({
  conversionsUsed,
  storageUsedGb,
  aiUsed,
}) => {
  return (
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
  );
};

export default EnterprisePlanCard;
