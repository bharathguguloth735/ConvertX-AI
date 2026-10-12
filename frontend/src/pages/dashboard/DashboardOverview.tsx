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
  Sparkles,
  Download,
  Crown,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import apiClient from '@/api/client';
import { FileRecord } from '@/types';
import { formatDistanceToNow } from 'date-fns';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import { useModelTier } from '@/utils/modelTier';
import { SUBSCRIPTION_PLANS, getNextPlan, isLastSubscription } from '@/utils/tools';
import { FileTypeIcon, StatusBadge } from './DashboardCommon';

export const DashboardOverview: React.FC = () => {
  const { user } = useAuthStore();
  const modelTier = useModelTier();
  const navigate = useNavigate();

  const activePlanId = (user?.plan || 'free').toLowerCase();
  const currentPlan = SUBSCRIPTION_PLANS.find((p) => p.id === activePlanId) || SUBSCRIPTION_PLANS[0];
  const nextPlan = getNextPlan(activePlanId);
  const isEnterprise = isLastSubscription(activePlanId);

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

  const stats = [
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
      label: 'AI Requests',
      value: user?.ai_requests_used ?? 0,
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
    { icon: '🤖', label: 'AI Summarize', route: '/tools/ai/summarize' },
    { icon: '✨', label: 'AI Analyser', route: '/tools/ai/analyzer' },
    { icon: '🧾', label: 'Invoice AI', route: '/tools/ai/invoice' },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Welcome */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${
                modelTier.isAdmin
                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                  : 'bg-brand-50 text-brand-700 border border-brand-200'
              }`}
              id="model-tier-badge"
            >
              {modelTier.isAdmin ? <ShieldCheck className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
              {modelTier.label}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
            Welcome back, {user?.full_name?.split(' ')[0] || user?.username}! 👋
          </h1>
          <p className="text-slate-600 mt-1 font-medium text-sm">{modelTier.description}</p>
        </div>
        <Link to="/tools" className="btn-primary flex items-center gap-2 text-sm shadow-md shadow-brand-500/20">
          <Zap className="w-4 h-4" /> New Conversion
        </Link>
      </div>

      {/* Stats Grid — 2 cols mobile, 4 cols desktop */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
            <div className={`w-10 h-10 rounded-xl ${stat.bg} flex items-center justify-center ${stat.color} mb-3`}>
              {stat.icon}
            </div>
            <div className="text-2xl font-black text-slate-900">{stat.value}</div>
            <div className="text-slate-500 text-xs mt-1 font-medium">{stat.label}</div>
          </div>
        ))}

        {/* Model Tier Card */}
        <div
          className={`bg-white rounded-2xl p-5 col-span-2 lg:col-span-4 flex items-center gap-4 border shadow-xs ${
            modelTier.isAdmin
              ? 'border-amber-300 bg-amber-50/40'
              : 'border-blue-200 bg-blue-50/30'
          }`}
          id="model-tier-card"
        >
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center text-xl flex-shrink-0 shadow-xs ${
              modelTier.isAdmin ? 'bg-amber-100' : 'bg-blue-100'
            }`}
          >
            {modelTier.isAdmin ? '⚡' : '🚀'}
          </div>
          <div className="flex-1 min-w-0">
            <p className={`font-bold text-sm ${modelTier.isAdmin ? 'text-amber-900' : 'text-blue-900'}`}>
              {modelTier.label} Active
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1">
              <span className="text-slate-500 text-xs">
                AI: <span className="text-slate-900 font-semibold capitalize">{modelTier.aiDepth}</span>
              </span>
              <span className="text-slate-500 text-xs">
                Image: <span className="text-slate-900 font-semibold capitalize">{modelTier.imageQuality}</span>
              </span>
              <span className="text-slate-500 text-xs">
                Batch: <span className="text-slate-900 font-semibold">up to {modelTier.batchLimit} files</span>
              </span>
            </div>
          </div>
          {modelTier.isAdmin && (
            <Link
              to="/admin"
              className="btn-secondary text-xs text-amber-800 hover:text-amber-900 border-amber-300 hover:bg-amber-100 whitespace-nowrap flex items-center gap-1 font-bold"
              id="go-to-admin-panel"
            >
              <ShieldCheck className="w-3.5 h-3.5" /> Admin Panel
            </Link>
          )}
        </div>
      </div>

      {/* Quick Tools + Storage */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        <div className="lg:col-span-2 min-w-0">
          <h2 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
            <Zap className="w-4 h-4 text-brand-600" /> Quick Tools
          </h2>
          <div className="quick-tools-grid">
            {quickTools.map((tool) => (
              <button
                key={tool.route}
                onClick={() => navigate(tool.route)}
                className="bg-white rounded-2xl p-4 text-center border border-slate-200 hover:border-brand-500 shadow-xs hover:shadow-sm transition-all group cursor-pointer"
                id={`quick-${tool.label.replace(/\s+/g, '-').toLowerCase()}`}
              >
                <div className="text-2xl mb-2 group-hover:scale-110 transition-transform">{tool.icon}</div>
                <div className="text-slate-700 text-xs font-semibold leading-tight">{tool.label}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <h2 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-brand-600" /> Storage
          </h2>
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
            <div className="flex justify-between text-sm mb-3">
              <span className="text-slate-500 text-xs font-semibold">Used</span>
              <span className="text-slate-900 font-bold">
                {storageUsedMb} MB / {currentPlan.limits.storage_gb >= 1 ? `${currentPlan.limits.storage_gb} GB` : `${storageMaxMb} MB`}
              </span>
            </div>
            <div className="w-full bg-slate-100 border border-slate-200 rounded-full h-2.5 mb-4 p-0.5">
              <div
                className="progress-bar h-full rounded-full transition-all duration-500"
                style={{ width: `${storagePercent}%` }}
              />
            </div>
            <p className="text-slate-500 text-xs mb-3 font-medium">
              {storagePercent}% of {currentPlan.name} cloud storage used
            </p>
            {isEnterprise ? (
              <div className="text-center text-xs font-bold py-2.5 px-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 shadow-2xs flex items-center justify-center gap-1.5">
                <Crown className="w-3.5 h-3.5 text-amber-500" />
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
          <div className="bg-white rounded-2xl p-4 mt-3 border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-slate-600 text-xs font-semibold">Current Plan</span>
              <span className={`badge ${activePlanId === 'enterprise' ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-bold' : activePlanId === 'free' ? 'badge-pending' : 'badge-info'} capitalize`}>
                {currentPlan.name} {isEnterprise && '• Final Tier'}
              </span>
            </div>
            <Link
              to="/dashboard/subscription"
              className="text-brand-600 text-xs hover:text-brand-700 font-bold flex items-center gap-1"
            >
              {isEnterprise ? 'Manage Enterprise Subscription' : 'View all plans'} <ChevronRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>

      {/* Recent Files */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-brand-600" /> Recent Files
          </h2>
          <Link
            to="/dashboard/files"
            className="text-brand-600 text-sm hover:text-brand-700 font-bold flex items-center gap-1"
          >
            View all <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-xs">
          {files?.items?.length ? (
            <div className="overflow-x-auto">
              <table className="data-table text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600 font-bold">
                    <th>File</th>
                    <th className="hidden sm:table-cell">Tool</th>
                    <th>Status</th>
                    <th className="hidden md:table-cell">Date</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {files.items.map((file: FileRecord) => (
                    <tr key={file.id} className="hover:bg-slate-50/80 transition-colors">
                      <td>
                        <div className="flex items-center gap-2">
                          <FileTypeIcon mime={file.mime_type} />
                          <span className="truncate max-w-[120px] sm:max-w-[200px] text-xs font-semibold text-slate-900">
                            {file.filename}
                          </span>
                        </div>
                      </td>
                      <td className="hidden sm:table-cell">
                        <span className="text-xs text-slate-500 font-medium">{file.tool_type || '—'}</span>
                      </td>
                      <td>
                        <StatusBadge status={file.status} />
                      </td>
                      <td className="hidden md:table-cell">
                        <span className="text-xs text-slate-500 font-medium">
                          {formatDistanceToNow(new Date(file.created_at), { addSuffix: true })}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center gap-1">
                          {file.download_url && (
                            <a
                              href={getDownloadUrlWithToken(file.download_url, file.filename)}
                              download={file.filename}
                              className="w-8 h-8 flex items-center justify-center text-slate-500 hover:text-brand-600 transition-colors rounded-lg hover:bg-slate-100"
                              id={`download-${file.id}`}
                              title={`Download ${file.filename}`}
                            >
                              <Download className="w-3.5 h-3.5" />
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
            <div className="py-12 text-center text-slate-500">
              <Files className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="font-medium text-slate-600">No files yet. Start by converting a file!</p>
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
