// DocuFlow AI — Dashboard Usage & Analytics Page
import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3, HardDrive, RefreshCw, Bot, Crown,
  FileText, CheckCircle2, Zap
} from 'lucide-react';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { getNextPlan, isLastSubscription } from '@/utils/tools';

interface UsageData {
  plan: string;
  role: string;
  storage_used_bytes: number;
  storage_limit_bytes: number;
  ai_requests_used: number;
  ai_requests_limit: number;
  conversions_used: number;
  conversions_limit: number;
  total_files: number;
  files_by_type: Record<string, number>;
}

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
};

export const DashboardUsagePage: React.FC = () => {
  const { user } = useAuthStore();
  const nextPlan = getNextPlan(user?.plan);
  const isEnterprise = isLastSubscription(user?.plan);

  const { data: usage } = useQuery<UsageData>({
    queryKey: ['auth', 'usage'],
    queryFn: async () => {
      const { data } = await apiClient.get('/auth/usage');
      return data;
    },
    // Fallback if backend is warming up
    placeholderData: {
      plan: user?.plan || 'free',
      role: user?.role || 'user',
      storage_used_bytes: user?.storage_used_bytes || 0,
      storage_limit_bytes: 500 * 1024 * 1024,
      ai_requests_used: user?.ai_requests_used || 0,
      ai_requests_limit: 0,
      conversions_used: user?.conversions_used || 0,
      conversions_limit: 10,
      total_files: 0,
      files_by_type: {},
    },
  });

  const storageUsed = usage?.storage_used_bytes ?? 0;
  const storageLimit = usage?.storage_limit_bytes ?? 500 * 1024 * 1024;
  const storagePercent = Math.min(100, Math.round((storageUsed / Math.max(1, storageLimit)) * 100));

  const convUsed = usage?.conversions_used ?? 0;
  const convLimit = usage?.conversions_limit ?? 10;
  const convPercent = convLimit === -1 ? 15 : Math.min(100, Math.round((convUsed / Math.max(1, convLimit)) * 100));

  const aiUsed = usage?.ai_requests_used ?? 0;
  const aiLimit = usage?.ai_requests_limit ?? 0;
  const aiPercent = aiLimit === -1 ? 15 : aiLimit <= 0 ? 0 : Math.min(100, Math.round((aiUsed / Math.max(1, aiLimit)) * 100));

  const categoryEntries = Object.entries(usage?.files_by_type || {});
  const totalCategoryFiles = categoryEntries.reduce((acc, [, c]) => acc + c, 0) || 1;

  const categoryColors: Record<string, string> = {
    pdf: 'bg-red-500',
    document: 'bg-blue-500',
    image: 'bg-violet-500',
    audio: 'bg-emerald-500',
    video: 'bg-amber-500',
    ai: 'bg-fuchsia-500',
    social: 'bg-cyan-500',
    other: 'bg-slate-500',
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-brand-600" /> Usage & Quotas
          </h1>
          <p className="text-slate-600 text-sm mt-1 font-medium">
            Real-time tracking of file storage, conversion volume, and AI processing limits.
          </p>
        </div>
        {isEnterprise ? (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-pink-500/10 border border-indigo-200 text-indigo-900 font-bold text-xs sm:text-sm shadow-2xs">
            <Crown className="w-4 h-4 text-amber-500" />
            <span>Highest Tier • VIP Enterprise Active</span>
          </div>
        ) : nextPlan ? (
          <Link
            to="/dashboard/subscription"
            className="btn-primary inline-flex items-center gap-2 text-sm self-start sm:self-auto shadow-md shadow-brand-500/20"
          >
            <Crown className="w-4 h-4 text-amber-300" />
            <span>Upgrade to {nextPlan.name} (₹{nextPlan.price})</span>
          </Link>
        ) : (
          <Link
            to="/dashboard/subscription"
            className="btn-primary inline-flex items-center gap-2 text-sm self-start sm:self-auto shadow-md shadow-brand-500/20"
          >
            <Crown className="w-4 h-4 text-amber-300" /> Manage Subscription
          </Link>
        )}
      </div>

      {/* Quota Progress Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Storage Meter */}
        <div className="bg-white rounded-2xl p-5 flex flex-col justify-between border border-slate-200 shadow-xs">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500">
                <HardDrive className="w-5 h-5" />
              </div>
              <span className="badge badge-info text-xs font-bold">{storagePercent}%</span>
            </div>
            <h3 className="text-sm font-bold text-slate-900">Cloud File Storage</h3>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">Encrypted document workspace</p>
          </div>
          <div className="mt-6">
            <div className="flex justify-between text-xs mb-1.5 font-semibold">
              <span className="text-slate-900">{formatBytes(storageUsed)}</span>
              <span className="text-slate-500">{formatBytes(storageLimit)}</span>
            </div>
            <div className="w-full bg-slate-100 border border-slate-200 rounded-full h-2.5 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-700"
                style={{ width: `${storagePercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Conversions Meter */}
        <div className="bg-white rounded-2xl p-5 flex flex-col justify-between border border-slate-200 shadow-xs">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                <RefreshCw className="w-5 h-5" />
              </div>
              <span className="badge badge-success text-xs font-bold">{convPercent}%</span>
            </div>
            <h3 className="text-sm font-bold text-slate-900">Monthly Conversions</h3>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">Document & media transformations</p>
          </div>
          <div className="mt-6">
            <div className="flex justify-between text-xs mb-1.5 font-semibold">
              <span className="text-slate-900">{convUsed} used</span>
              <span className="text-slate-500">{convLimit === -1 ? 'Unlimited' : `${convLimit} allowed`}</span>
            </div>
            <div className="w-full bg-slate-100 border border-slate-200 rounded-full h-2.5 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-700"
                style={{ width: `${convPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* AI Requests Meter */}
        <div className="bg-white rounded-2xl p-5 flex flex-col justify-between border border-slate-200 shadow-xs">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-xl bg-brand-500/10 flex items-center justify-center text-brand-500">
                <Bot className="w-5 h-5" />
              </div>
              <span className="badge badge-info text-xs font-bold">{aiPercent}%</span>
            </div>
            <h3 className="text-sm font-bold text-slate-900">AI Processing Units</h3>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">Analysis, summarization & RAG Q&A</p>
          </div>
          <div className="mt-6">
            <div className="flex justify-between text-xs mb-1.5 font-semibold">
              <span className="text-slate-900">{aiUsed} units</span>
              <span className="text-slate-500">{aiLimit === -1 ? 'Unlimited' : aiLimit <= 0 ? 'Not Included (Free)' : `${aiLimit} units`}</span>
            </div>
            <div className="w-full bg-slate-100 border border-slate-200 rounded-full h-2.5 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-500 to-accent-500 transition-all duration-700"
                style={{ width: `${aiPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Plan Status Banner & Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Category Breakdown */}
        <div className="bg-white rounded-2xl p-6 lg:col-span-2 space-y-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <FileText className="w-4 h-4 text-brand-600" /> Files by Category
            </h3>
            <span className="text-xs text-slate-500 font-mono font-medium">
              {usage?.total_files || 0} files total
            </span>
          </div>

          {categoryEntries.length > 0 ? (
            <div className="space-y-3">
              {/* Stacked multi-color bar */}
              <div className="w-full h-3 rounded-full bg-slate-100 border border-slate-200 overflow-hidden flex">
                {categoryEntries.map(([cat, count]) => (
                  <div
                    key={cat}
                    className={`${categoryColors[cat.toLowerCase()] || 'bg-slate-500'} h-full transition-all`}
                    style={{ width: `${(count / totalCategoryFiles) * 100}%` }}
                    title={`${cat}: ${count} files`}
                  />
                ))}
              </div>

              {/* Legend grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
                {categoryEntries.map(([cat, count]) => (
                  <div key={cat} className="flex items-center gap-2 text-xs">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        categoryColors[cat.toLowerCase()] || 'bg-slate-500'
                      }`}
                    />
                    <span className="text-slate-800 capitalize font-medium">{cat}</span>
                    <span className="text-slate-500 ml-auto font-mono">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-6 text-center font-medium">
              No files stored in your account yet. Convert files to see distribution breakdown.
            </p>
          )}
        </div>

        {/* Current Plan Tier Card */}
        <div className="bg-white rounded-2xl p-6 flex flex-col justify-between border border-blue-200 shadow-xs bg-gradient-to-br from-blue-50/40 to-white">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Current Plan
              </span>
              <span className="badge badge-info uppercase font-bold text-xs">
                {usage?.plan || 'Free'}
              </span>
            </div>
            <h3 className="text-xl font-black text-slate-900 capitalize">
              {usage?.plan || 'Free'} Tier
            </h3>
            <p className="text-xs text-slate-600 mt-1 font-medium">
              Monthly quotas automatically reset on the 1st of every calendar month.
            </p>

            <ul className="space-y-2 mt-4 text-xs text-slate-700 font-medium">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                <span>{formatBytes(storageLimit)} Cloud Storage</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                <span>{convLimit} Conversions / month</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                <span>{aiLimit} AI requests / month</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                <span>Developer API Access</span>
              </li>
            </ul>
          </div>

          <div className="pt-5 border-t border-slate-200 mt-5">
            {isEnterprise ? (
              <div className="text-center py-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs">
                <Crown className="w-3.5 h-3.5 text-amber-500" />
                <span>Enterprise Final Tier Active</span>
              </div>
            ) : nextPlan ? (
              <Link
                to="/dashboard/subscription"
                className="btn-primary w-full text-center text-xs py-2.5 flex items-center justify-center gap-1.5 shadow-xs"
              >
                <Zap className="w-3.5 h-3.5" /> Upgrade to {nextPlan.name} (₹{nextPlan.price})
              </Link>
            ) : (
              <Link
                to="/dashboard/subscription"
                className="btn-secondary w-full text-center text-xs py-2.5 flex items-center justify-center gap-1.5 shadow-xs"
              >
                Manage Subscription
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
