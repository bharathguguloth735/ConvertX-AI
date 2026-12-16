// ConvertXAI — Dashboard Usage & Analytics Page
import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  HardDrive,
  RefreshCw,
  Bot,
  Crown,
  FileText,
  CheckCircle2,
  Zap,
  Ticket,
  Coins,
  ScanText,
  Image as ImageIcon,
  Film,
  Music,
  FileSpreadsheet,
  Share2,
  FolderOpen,
  ArrowRight,
  User,
} from 'lucide-react';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { getNextPlan, isLastSubscription } from '@/utils/tools';
import { getFileCategoryMeta } from '@/utils/fileCategories';
import type { AICreditSummaryPayload } from '@/store/aiCreditStore';

interface UsageData {
  plan: string;
  role: string;
  storage_used_bytes: number;
  storage_limit_bytes: number;
  ai_requests_used: number;
  ai_requests_limit: number;
  ai_credits_used?: number;
  ai_credits_limit?: number;
  ai_credits_remaining?: number;
  ai_credits_unlimited?: boolean;
  conversions_used: number;
  conversions_limit: number;
  total_files: number;
  files_by_type: Record<string, number>;
  files_by_type_bytes?: Record<string, number>;
}

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  pdf: FileText,
  ai: Bot,
  ocr: ScanText,
  image: ImageIcon,
  video: Film,
  audio: Music,
  document: FileSpreadsheet,
  social: Share2,
  auth: User,
  other: FolderOpen,
};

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
      ai_requests_limit: 20,
      ai_credits_used: user?.ai_requests_used || 0,
      ai_credits_limit: 20,
      ai_credits_remaining: Math.max(0, 20 - (user?.ai_requests_used || 0)),
      conversions_used: user?.conversions_used || 0,
      conversions_limit: 10,
      total_files: 0,
      files_by_type: {},
    },
  });

  const { data: creditLedger } = useQuery<AICreditSummaryPayload>({
    queryKey: ['ai', 'credits'],
    queryFn: async () => {
      const { data } = await apiClient.get('/ai/credits');
      return data;
    },
  });

  const storageUsed = usage?.storage_used_bytes ?? 0;
  const storageLimit = usage?.storage_limit_bytes ?? 500 * 1024 * 1024;
  const storagePercent = Math.min(100, Math.round((storageUsed / Math.max(1, storageLimit)) * 100));

  const convUsed = usage?.conversions_used ?? 0;
  const convLimit = usage?.conversions_limit ?? 10;
  const convPercent = convLimit === -1 ? 15 : Math.min(100, Math.round((convUsed / Math.max(1, convLimit)) * 100));

  const aiUsed = creditLedger?.credits_used ?? usage?.ai_credits_used ?? usage?.ai_requests_used ?? 0;
  const aiLimit = creditLedger?.credits_limit ?? usage?.ai_credits_limit ?? usage?.ai_requests_limit ?? 20;
  const aiRemaining =
    aiLimit === -1 ? -1 : Math.max(0, (creditLedger?.credits_remaining ?? usage?.ai_credits_remaining ?? aiLimit - aiUsed));
  const aiPercent = aiLimit === -1 ? 15 : aiLimit <= 0 ? 0 : Math.min(100, Math.round((aiUsed / Math.max(1, aiLimit)) * 100));

  const categoryEntries = Object.entries(usage?.files_by_type || {})
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
  const totalCategoryFiles = categoryEntries.reduce((acc, [, c]) => acc + c, 0);
  const categoryBytesMap = usage?.files_by_type_bytes || {};
  const topCategory = categoryEntries[0];
  const topCategoryMeta = topCategory ? getFileCategoryMeta(topCategory[0]) : null;
  const topCategoryShare =
    topCategory && totalCategoryFiles > 0
      ? Math.round((topCategory[1] / totalCategoryFiles) * 100)
      : 0;

  return (
    <div className="space-y-6 animate-fade-in w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-brand-600" /> Usage & Quotas
          </h1>
          <p className="text-slate-600 dark:text-slate-400 text-sm mt-1 font-medium">
            Real-time tracking of file storage, conversion volume, and AI processing limits.
          </p>
        </div>
        {isEnterprise ? (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-slate-900/5 via-brand-500/10 to-brand-600/10 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-bold text-xs sm:text-sm shadow-2xs">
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
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 flex flex-col justify-between border border-slate-200 dark:border-slate-800 shadow-xs">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500">
                <HardDrive className="w-5 h-5" />
              </div>
              <span className="badge badge-info text-xs font-bold">{storagePercent}%</span>
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Cloud File Storage</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium">Encrypted document workspace</p>
          </div>
          <div className="mt-6">
            <div className="flex justify-between text-xs mb-1.5 font-semibold">
              <span className="text-slate-900 dark:text-white">{formatBytes(storageUsed)}</span>
              <span className="text-slate-500 dark:text-slate-400">{formatBytes(storageLimit)}</span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full h-2.5 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-700"
                style={{ width: `${storagePercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Conversions Meter */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 flex flex-col justify-between border border-slate-200 dark:border-slate-800 shadow-xs">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                <RefreshCw className="w-5 h-5" />
              </div>
              <span className="badge badge-success text-xs font-bold">{convPercent}%</span>
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Monthly Conversions</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium">Document & media transformations</p>
          </div>
          <div className="mt-6">
            <div className="flex justify-between text-xs mb-1.5 font-semibold">
              <span className="text-slate-900 dark:text-white">{convUsed} used</span>
              <span className="text-slate-500 dark:text-slate-400">{convLimit === -1 ? 'Unlimited' : `${convLimit} allowed`}</span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full h-2.5 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-700"
                style={{ width: `${convPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* AI Credits Meter */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 flex flex-col justify-between border border-slate-200 dark:border-slate-800 shadow-xs" data-testid="usage-ai-credit-card">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-xl bg-brand-500/10 flex items-center justify-center text-brand-500">
                <Bot className="w-5 h-5" />
              </div>
              <span className="badge badge-info text-xs font-bold">
                {aiLimit === -1 ? 'Unlimited' : `${aiRemaining} Left`}
              </span>
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">AI Intelligence Credits</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium">Process-based AI credits (1–3 cr/run)</p>
          </div>
          <div className="mt-6">
            <div className="flex justify-between text-xs mb-1.5 font-semibold">
              <span className="text-slate-900 dark:text-white">{aiUsed} credits used</span>
              <span className="text-slate-500 dark:text-slate-400">
                {aiLimit === -1 ? 'Unlimited' : `${aiRemaining} remaining of ${aiLimit}`}
              </span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full h-2.5 overflow-hidden p-0.5">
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
        <div
          className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 lg:col-span-2 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-4"
          data-testid="files-by-category-card"
        >
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base flex items-center gap-2">
                  <FileText className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
                  <span>Files by Category</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Processed and uploaded files grouped by tool category. Select any category to open and filter those files.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0 self-start">
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {usage?.total_files ?? totalCategoryFiles}
                </span>
                <span>{(usage?.total_files ?? totalCategoryFiles) === 1 ? 'file total' : 'files total'}</span>
                {storageUsed > 0 && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600">•</span>
                    <span className="font-mono text-slate-600 dark:text-slate-300">{formatBytes(storageUsed)}</span>
                  </>
                )}
              </div>
            </div>

            {categoryEntries.length > 0 ? (
              <>
                {/* Proportional stacked bar (each segment links directly to that category filter) */}
                <div className="space-y-1.5">
                  <div className="w-full h-3.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex">
                    {categoryEntries.map(([cat, count]) => {
                      const meta = getFileCategoryMeta(cat);
                      const sharePct = Math.round((count / Math.max(1, totalCategoryFiles)) * 100);
                      return (
                        <Link
                          key={cat}
                          to={`/dashboard/files?category=${encodeURIComponent(meta.key)}`}
                          className={`${meta.barClass} h-full border-r border-white/40 dark:border-slate-900/40 last:border-r-0 hover:opacity-85 transition-opacity`}
                          style={{
                            width: `${(count / Math.max(1, totalCategoryFiles)) * 100}%`,
                            minWidth: '6px',
                          }}
                          title={`${meta.label}: ${count} ${count === 1 ? 'file' : 'files'} (${sharePct}%) — Click to view`}
                          aria-label={`${meta.label}: ${count} files (${sharePct}%)`}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Distribution across {categoryEntries.length} active {categoryEntries.length === 1 ? 'category' : 'categories'}</span>
                    <span className="font-medium">Click a category below to filter My Files</span>
                  </div>
                </div>

                {/* Actionable category cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {categoryEntries.map(([cat, count]) => {
                    const meta = getFileCategoryMeta(cat);
                    const Icon = CATEGORY_ICONS[meta.key] || FolderOpen;
                    const sharePct = Math.round((count / Math.max(1, totalCategoryFiles)) * 100);
                    const catBytes = categoryBytesMap[meta.key] ?? categoryBytesMap[cat];

                    return (
                      <Link
                        key={cat}
                        to={`/dashboard/files?category=${encodeURIComponent(meta.key)}`}
                        data-testid={`category-card-${meta.key}`}
                        className="group rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 hover:border-brand-300 dark:hover:border-brand-700 hover:shadow-xs p-3.5 transition-all flex flex-col justify-between gap-2.5"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${meta.badgeClass}`}>
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
                                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                                  {meta.label}
                                </p>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                                {meta.description}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white font-mono">
                              {count} {count === 1 ? 'file' : 'files'}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                              {sharePct}%{typeof catBytes === 'number' && catBytes > 0 ? ` • ${formatBytes(catBytes)}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-700 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${meta.barClass} transition-all duration-500`}
                              style={{ width: `${Math.max(4, sharePct)}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
                            <span>View {meta.shortLabel} files</span>
                            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30 p-6 text-center space-y-2.5">
                <FolderOpen className="w-8 h-8 text-slate-400 mx-auto" />
                <div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    No files stored in your workspace yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                    Whenever you convert PDFs, extract text with OCR, run AI document tools, or process media, your stored files will appear here grouped by tool type.
                  </p>
                </div>
                <div className="pt-1 flex items-center justify-center gap-2">
                  <Link to="/tools" className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5">
                    <span>Explore Tools</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </div>

          <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              {topCategoryMeta ? (
                <>
                  Top category:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">{topCategoryMeta.label}</strong>{' '}
                  ({topCategoryShare}% of stored files)
                </>
              ) : (
                'All conversions and AI tool outputs count toward your workspace storage quota.'
              )}
            </span>
            <div className="flex items-center gap-3">
              <Link
                to="/tools"
                className="font-bold text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
              >
                Convert New File
              </Link>
              <Link
                to="/dashboard/files"
                className="font-bold text-brand-600 dark:text-brand-400 hover:text-brand-700 inline-flex items-center gap-1"
              >
                <span>Manage All Files</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Current Plan Tier Card */}
        <div
          data-testid="current-plan-tier-card"
          className="bg-white dark:bg-slate-900 rounded-2xl p-6 flex flex-col justify-between border border-blue-200 dark:border-slate-800 shadow-xs bg-gradient-to-br from-blue-50/40 to-white dark:from-slate-900 dark:to-slate-900"
        >
          <div>
            <div className="mb-2">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Current Plan
              </span>
            </div>
            <h3 className="text-xl font-black text-slate-900 dark:text-white capitalize">
              {usage?.plan || 'Free'} Tier
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 font-medium">
              Monthly quotas automatically reset on the 1st of every calendar month.
            </p>

            <ul className="space-y-2 mt-4 text-xs text-slate-700 dark:text-slate-300 font-medium">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                <span>{formatBytes(storageLimit)} Cloud Storage</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                <span>{convLimit === -1 ? 'Unlimited Conversions' : `${convLimit} Conversions / month`}</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                <span>{aiLimit === -1 ? 'Unlimited AI Credits' : `${aiLimit} AI Credits (${aiRemaining} available)`}</span>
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
                className="btn-primary w-full px-3 text-center text-xs py-2.5 flex items-center justify-center gap-1.5 shadow-xs whitespace-normal leading-tight"
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>Upgrade to {nextPlan.name} (₹{nextPlan.price})</span>
              </Link>
            ) : (
              <Link
                to="/dashboard/subscription"
                className="btn-secondary w-full px-3 text-center text-xs py-2.5 flex items-center justify-center gap-1.5 shadow-xs whitespace-normal leading-tight"
              >
                Manage Subscription
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Application AI Credit Track & Process Ticket Log */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4" data-testid="ai-credit-ticket-ledger">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
              <Ticket className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>AI Credit Track &amp; Usage Ticket</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Per-process AI credit balance tracking across Analyzer, Q&amp;A, Invoice AI, Resume AI, Translator, Classifier &amp; Whisper.
            </p>
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs font-bold shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 whitespace-nowrap">
              Used: {aiUsed}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
              Remaining Available: {aiLimit === -1 ? 'Unlimited' : aiRemaining}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {[
            { label: 'Summary / Classify / Chat', cost: '1 Credit' },
            { label: 'Document Q&A Answer', cost: '1 Credit' },
            { label: 'File Index / Invoice / Resume', cost: '2 Credits' },
            { label: 'Whisper Audio / Bundle', cost: '3 Credits' },
          ].map((tier) => (
            <div key={tier.label} className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 p-3 flex items-center justify-between gap-2.5">
              <span className="text-slate-600 dark:text-slate-300 font-medium leading-snug">{tier.label}</span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-bold shrink-0 whitespace-nowrap">
                <Coins className="w-3 h-3 shrink-0" /> {tier.cost}
              </span>
            </div>
          ))}
        </div>

        {creditLedger?.recent_activity && creditLedger.recent_activity.length > 0 ? (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase text-[10px] font-bold">
                <tr>
                  <th className="px-4 py-2.5 whitespace-nowrap">AI Process</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Details</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Credits Used</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {creditLedger.recent_activity.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">{item.label}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400 truncate max-w-xs">{item.prompt_preview || 'Completed AI operation'}</td>
                    <td className="px-4 py-3 text-right font-bold text-indigo-700 dark:text-indigo-400 whitespace-nowrap">-{item.credits} cr</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-3 px-4 text-center bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
            No AI Intelligence transactions recorded yet in this period. Run any AI tool to track credit deductions live.
          </p>
        )}
      </div>
    </div>
  );
};
