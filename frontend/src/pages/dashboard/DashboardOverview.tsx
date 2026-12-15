import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Files,
  Zap,
  ChevronRight,
  HardDrive,
  Bot,
  RefreshCw,
  Clock,
  ShieldCheck,
  Download,
  Crown,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import apiClient from '@/api/client';
import { FileRecord } from '@/types';
import { formatDistanceToNow } from 'date-fns';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import { useModelTier } from '@/utils/modelTier';
import { SUBSCRIPTION_PLANS, getNextPlan, isLastSubscription, getSessionPolicyDisplay } from '@/utils/tools';
import { FileTypeIcon, StatusBadge } from './DashboardCommon';

export const DashboardOverview: React.FC = () => {
  const { user } = useAuthStore();
  const modelTier = useModelTier();
  const navigate = useNavigate();

  const activePlanId = (user?.plan || 'free').toLowerCase();
  const currentPlan = SUBSCRIPTION_PLANS.find((p) => p.id === activePlanId) || SUBSCRIPTION_PLANS[0];
  const nextPlan = getNextPlan(activePlanId);
  const isEnterprise = isLastSubscription(activePlanId);
  const sessionPolicy = getSessionPolicyDisplay(user?.role, activePlanId);
  const effectiveSessionLabel = user?.session_timeout_label || sessionPolicy.label;

  const { data: files } = useQuery({
    queryKey: ['files', 'recent'],
    queryFn: async () => {
      const { data } = await apiClient.get('/files?per_page=5');
      return data;
    },
  });

  const storageMaxMb = currentPlan.limits.storage_gb * 1024;
  const storageUsedMb = Math.round((user?.storage_used_bytes ?? 0) / 1024 / 1024);
  const storagePercent = Math.min(100, Math.round((storageUsedMb / Math.max(1, storageMaxMb)) * 100));

  const aiUsed = user?.ai_requests_used ?? 0;
  const aiLimit = user?.role === 'admin' ? -1 : currentPlan.limits.ai_requests_per_month;
  const aiRemainingLabel = aiLimit === -1 ? 'Unlimited' : `${Math.max(0, aiLimit - aiUsed)} left`;

  const stats: Array<{
    label: string;
    value: string | number;
    subValue?: string;
    icon: React.ReactNode;
    color: string;
    bg: string;
  }> = [
      {
        label: 'Files Processed',
        value: files?.total ?? 0,
        icon: <Files className="w-5 h-5" />,
        color: 'text-brand-400',
        bg: 'bg-brand-500/10',
      },
      {
        label: 'Conversions',
        value: user?.conversions_used ?? 0,
        icon: <RefreshCw className="w-5 h-5" />,
        color: 'text-emerald-400',
        bg: 'bg-emerald-500/10',
      },
      {
        label: 'AI Credits Used / Left',
        value: aiUsed,
        subValue: aiLimit === -1 ? '(Unlimited)' : `/ ${aiRemainingLabel}`,
        icon: <Bot className="w-5 h-5" />,
        color: 'text-accent-400',
        bg: 'bg-accent-500/10',
      },
      {
        label: 'Storage Used',
        value: `${Math.round((user?.storage_used_bytes ?? 0) / 1024 / 1024)} MB`,
        icon: <HardDrive className="w-5 h-5" />,
        color: 'text-amber-400',
        bg: 'bg-amber-500/10',
      },
    ];

  const quickTools = [
    { icon: '📄', label: 'PDF to DOCX', route: '/tools/pdf/convert?op=to_docx' },
    { icon: '🗜️', label: 'PDF Compress', route: '/tools/pdf/compress' },
    { icon: '✂️', label: 'MP3 Cutter', route: '/tools/audio/cut' },
    { icon: '🖼️', label: 'Image Crop', route: '/tools/image/crop' },
    { icon: '🎬', label: 'Video Cutter', route: '/tools/video/cut' },
    { icon: '💬', label: 'Ask Document', route: '/tools/ai/ask' },
    { icon: '🧠', label: 'AI Analyser', route: '/tools/ai/analyzer' },
    { icon: '🧾', label: 'Invoice AI', route: '/tools/ai/invoice' },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Welcome */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-3xl font-black text-slate-900 dark:text-white leading-snug">
            Welcome back,{' '}
            <span className="whitespace-nowrap">
              {user?.full_name?.split(' ')[0] || user?.username}! 👋
            </span>
          </h1>
          <p className="text-slate-600 dark:text-slate-300 mt-1 font-medium text-sm">{modelTier.description}</p>
        </div>
        <Link
          to="/tools"
          className="btn-primary w-fit self-start sm:self-auto inline-flex items-center gap-2 text-sm px-4 py-2.5 shadow-md shadow-brand-500/20 rounded-xl whitespace-nowrap cursor-pointer"
        >
          <Zap className="w-4 h-4" />
          <span>New Conversion</span>
        </Link>
      </div>

      {/* Stats Grid — 2 cols mobile, 4 cols desktop */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-xs min-w-0"
          >
            <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl ${stat.bg} flex items-center justify-center ${stat.color} mb-2.5 sm:mb-3`}>
              {stat.icon}
            </div>
            <div className="flex items-baseline flex-wrap gap-x-1.5 gap-y-0.5 min-w-0">
              <span className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-tight break-words">
                {stat.value}
              </span>
              {stat.subValue && (
                <span className="text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400 leading-tight">
                  {stat.subValue}
                </span>
              )}
            </div>
            <div className="text-slate-500 dark:text-slate-400 text-[11px] sm:text-xs mt-1 font-medium leading-snug">
              {stat.label}
            </div>
          </div>
        ))}

        {/* Model Tier Card */}
        <div
          className={`rounded-2xl p-4 sm:p-5 col-span-2 lg:col-span-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3.5 sm:gap-4 border shadow-xs ${modelTier.isAdmin
            ? 'border-amber-300 dark:border-amber-700/80 bg-amber-50/60 dark:bg-amber-950/40'
            : 'border-blue-200 dark:border-blue-800/80 bg-blue-50/60 dark:bg-slate-900/90'
            }`}
          id="model-tier-card"
        >
          <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
            <div
              className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center text-lg sm:text-xl flex-shrink-0 shadow-xs ${modelTier.isAdmin ? 'bg-amber-100 dark:bg-amber-900/50' : 'bg-blue-100 dark:bg-slate-800'
                }`}
            >
              {modelTier.isAdmin ? '⚡' : '🚀'}
            </div>
            <div className="flex-1 min-w-0">
              <p className={`font-bold text-sm ${modelTier.isAdmin ? 'text-amber-900 dark:text-amber-300' : 'text-blue-900 dark:text-blue-300'}`}>
                {modelTier.label} Active
              </p>
              <div className="flex flex-wrap gap-x-3.5 gap-y-1 mt-1">
                <span className="text-slate-500 dark:text-slate-400 text-xs">
                  AI: <span className="text-slate-900 dark:text-slate-100 font-semibold capitalize">{modelTier.aiDepth}</span>
                </span>
                <span className="text-slate-500 dark:text-slate-400 text-xs">
                  Image: <span className="text-slate-900 dark:text-slate-100 font-semibold capitalize">{modelTier.imageQuality}</span>
                </span>
                <span className="text-slate-500 dark:text-slate-400 text-xs">
                  Batch: <span className="text-slate-900 dark:text-slate-100 font-semibold">up to {modelTier.batchLimit} files</span>
                </span>
              </div>
            </div>
          </div>
          {modelTier.isAdmin && (
            <Link
              to="/admin"
              className="btn-secondary w-full sm:w-auto justify-center text-xs text-amber-800 dark:text-amber-300 hover:text-amber-900 dark:hover:text-amber-200 border-amber-300 dark:border-amber-700/80 hover:bg-amber-100 dark:hover:bg-amber-950/60 dark:bg-slate-800 whitespace-nowrap flex items-center gap-1.5 font-bold !min-h-[40px] py-2 px-4"
              id="go-to-admin-panel"
            >
              <ShieldCheck className="w-3.5 h-3.5" /> Admin Panel
            </Link>
          )}
        </div>
      </div>

      {/* Quick Tools + Storage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <div className="lg:col-span-7 xl:col-span-8 min-w-0">
          <h2 className="font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
            <Zap className="w-4 h-4 text-brand-600 dark:text-brand-400" /> Quick Tools
          </h2>
          <div className="quick-tools-grid">
            {quickTools.map((tool) => (
              <button
                key={tool.route}
                onClick={() => navigate(tool.route)}
                className="bg-white dark:bg-slate-900 rounded-2xl p-4 text-center border border-slate-200 dark:border-slate-800 hover:border-brand-500 dark:hover:border-brand-500 shadow-xs hover:shadow-sm transition-all group cursor-pointer"
                id={`quick-${tool.label.replace(/\s+/g, '-').toLowerCase()}`}
              >
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">{tool.icon}</div>
                <div className="text-slate-700 dark:text-slate-300 text-xs font-semibold leading-tight group-hover:text-brand-600 dark:group-hover:text-brand-400">{tool.label}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 xl:col-span-4 min-w-0">
          <h2 className="font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-brand-600 dark:text-brand-400" /> Storage
          </h2>
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex justify-between text-sm mb-3">
              <span className="text-slate-500 dark:text-slate-400 text-xs font-semibold">Used</span>
              <span className="text-slate-900 dark:text-white font-bold">
                {storageUsedMb} MB / {currentPlan.limits.storage_gb >= 1 ? `${currentPlan.limits.storage_gb} GB` : `${storageMaxMb} MB`}
              </span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full h-2.5 mb-4 p-0.5">
              <div
                className="progress-bar h-full rounded-full transition-all duration-500"
                style={{ width: `${storagePercent}%` }}
              />
            </div>
            <p className="text-slate-500 dark:text-slate-400 text-xs mb-3 font-medium">
              {storagePercent}% of {currentPlan.name} cloud storage used
            </p>
            {isEnterprise ? (
              <div className="text-center text-xs font-bold py-2.5 px-3 rounded-xl bg-slate-900 dark:bg-slate-800 border border-slate-800 dark:border-amber-600/40 text-amber-300 shadow-2xs flex items-center justify-center gap-1.5">
                <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Enterprise Active • 200 GB Storage</span>
              </div>
            ) : nextPlan ? (
              <Link to="/dashboard/subscription" className="btn-primary w-full text-center text-sm block py-2 shadow-xs">
                Upgrade to {nextPlan.name} ({nextPlan.limits.storage_gb} GB)
              </Link>
            ) : (
              <Link to="/dashboard/subscription" className="btn-secondary w-full text-center text-sm block py-2 shadow-xs">
                Manage Storage
              </Link>
            )}
          </div>

          {/* Plan info */}
          <div
            data-testid="overview-current-plan-card"
            className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 mt-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5 sm:space-y-4"
          >
            <div className="flex items-center justify-between gap-2.5 flex-wrap">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${isEnterprise
                    ? 'bg-slate-900 dark:bg-amber-500/20 text-amber-400 border-slate-800 dark:border-amber-600/40'
                    : 'bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 border-brand-200 dark:border-brand-800'
                    }`}
                >
                  {isEnterprise ? <Crown className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-tight">
                    Current Plan
                  </span>
                  <span className="block text-sm font-black text-slate-900 dark:text-white capitalize truncate mt-0.5">
                    {currentPlan.name} Plan
                  </span>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 whitespace-nowrap border ${isEnterprise
                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-700/60'
                  : activePlanId === 'free'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  }`}
              >
                {isEnterprise ? 'Final Tier' : 'Active'}
              </span>
            </div>

            <div
              data-testid="overview-session-policy"
              className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 text-xs"
            >
              <span className="text-slate-500 dark:text-slate-400 font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0">
                <Clock className="w-3.5 h-3.5 text-brand-500 shrink-0" />
                <span>Session Lifetime</span>
              </span>
              <span
                className={`font-bold whitespace-nowrap shrink-0 ml-auto ${
                  sessionPolicy.unlimited
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-800 dark:text-slate-200'
                }`}
              >
                {effectiveSessionLabel}
              </span>
            </div>

            <Link
              to="/dashboard/subscription"
              className="w-full py-2.5 px-3 rounded-xl bg-brand-50/70 hover:bg-brand-100/80 dark:bg-brand-950/30 dark:hover:bg-brand-950/50 border border-brand-200/80 dark:border-brand-800/60 text-brand-700 dark:text-brand-300 text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <span className="leading-snug">{isEnterprise ? 'Manage Enterprise Subscription' : 'View All Plans'}</span>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </Link>
          </div>
        </div>
      </div>

      {/* Recent Files */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-brand-600 dark:text-brand-400" /> Recent Files
          </h2>
          <Link
            to="/dashboard/files"
            className="text-brand-600 dark:text-brand-400 text-sm hover:text-brand-700 dark:hover:text-brand-300 font-bold flex items-center gap-1"
          >
            View all <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-xs">
          {files?.items?.length ? (
            <div className="overflow-x-auto">
              <table className="data-table w-full table-fixed sm:table-auto text-xs [&_th]:!px-2.5 sm:[&_th]:!px-4 [&_th]:!py-2.5 sm:[&_th]:!py-3 [&_td]:!px-2.5 sm:[&_td]:!px-4 [&_td]:!py-2.5 sm:[&_td]:!py-3.5">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold bg-slate-50/80 dark:bg-slate-800/80">
                    <th className="w-auto min-w-0">File</th>
                    <th className="hidden sm:table-cell">Tool</th>
                    <th className="w-[98px] sm:w-auto">Status</th>
                    <th className="hidden md:table-cell">Date</th>
                    <th className="w-[64px] sm:w-auto text-right">
                      <span className="sm:hidden">Action</span>
                      <span className="hidden sm:inline">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {files.items.map((file: FileRecord) => (
                    <tr key={file.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/60 transition-colors">
                      <td className="min-w-0">
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 w-full">
                          <FileTypeIcon mime={file.mime_type} />
                          <span className="truncate flex-1 min-w-0 sm:flex-none sm:max-w-[220px] text-xs font-semibold text-slate-900 dark:text-white">
                            {file.filename}
                          </span>
                        </div>
                      </td>
                      <td className="hidden sm:table-cell">
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{file.tool_type || '—'}</span>
                      </td>
                      <td className="[&_.badge]:!px-2 sm:[&_.badge]:!px-2.5 [&_.badge]:!text-[11px] sm:[&_.badge]:!text-xs">
                        <StatusBadge status={file.status} />
                      </td>
                      <td className="hidden md:table-cell">
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                          {formatDistanceToNow(new Date(file.created_at), { addSuffix: true })}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-1.5">
                          {file.download_url && (
                            <a
                              href={getDownloadUrlWithToken(file.download_url, file.filename)}
                              download={file.filename}
                              className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 bg-slate-50 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-slate-700 rounded-xl border border-slate-200/90 dark:border-slate-700 transition-all shadow-2xs hover:shadow-xs active:scale-95 cursor-pointer shrink-0"
                              id={`download-${file.id}`}
                              title={`Download ${file.filename}`}
                            >
                              <Download className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-12 text-center text-slate-500 dark:text-slate-400">
              <Files className="w-10 h-10 mx-auto mb-3 opacity-30 text-slate-400" />
              <p className="font-medium text-slate-600 dark:text-slate-300">No files yet. Start by converting a file!</p>
              <Link to="/tools" className="btn-primary inline-flex mt-4 text-sm">
                Browse Tools
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DashboardOverview;
