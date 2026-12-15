import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Wrench,
  Clock,
  CheckCircle2,
  Mail,
  Send,
  Users,
  Search,
  ShieldCheck,
  History,
  Sliders,
  User,
  AtSign,
  Copy,
  Square,
  Zap,
  Check,
} from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { sanitizeEmailStatusMessage } from '@/utils/formatters';
import { useMaintenanceStore } from '@/store/maintenanceStore';
import { Loading, Table } from './AdminCommon';

export const MAINTENANCE_TOPICS = [
  {
    id: 'speed-cache',
    badge: 'Performance',
    title: 'Cloud Speed & Cache Upgrade',
    summary: 'Upgrading edge caching nodes and GPU compute clusters for 3x faster document conversions.',
    message: 'We are deploying high-speed NVMe edge nodes and distributed GPU conversion clusters. Document and media operations will execute with up to 3x higher throughput upon completion.',
  },
  {
    id: 'db-index',
    badge: 'Database',
    title: 'Database Migration & Indexing',
    summary: 'Performing scheduled database index maintenance, vacuuming, and read-replica sync.',
    message: 'Core database maintenance is currently underway to optimize query latency, rebuild multi-column indexes, and guarantee 100% data durability.',
  },
  {
    id: 'security-ssl',
    badge: 'Security',
    title: 'Security Patch & SSL Renewal',
    summary: 'Applying scheduled cryptographic security patches and SSL/TLS certificate renewal.',
    message: 'Routine infrastructure security hardening is in progress to maintain enterprise-grade AES-256 encryption, HIPAA/SOC2 alignment, and enhanced perimeter firewalls.',
  },
  {
    id: 'ai-neural',
    badge: 'AI Suite',
    title: 'AI Neural Model Calibration',
    summary: 'Calibrating deep learning document recognition models and neural OCR pipelines.',
    message: 'We are fine-tuning our proprietary neural document extraction models and multilingual OCR pipelines to deliver higher accuracy and zero hallucination rates.',
  },
  {
    id: 'hotfix-queue',
    badge: 'Hotfix',
    title: 'Emergency Hotfix & Queue Recovery',
    summary: 'Deploying hotfix patch to resolve processing pipeline queue stalls.',
    message: 'An urgent system recovery patch is being deployed to restore full processing throughput and clear queued operations immediately.',
  },
];

interface MaintenanceStatusResponse {
  maintenance_mode: boolean;
  summary: string;
  estimated_end: string | null;
  eta_minutes: number;
  apology_message: string;
  banner_message: string;
  last_updated_at: string | null;
  last_updated_by: string | null;
  operational_tools_count: number;
  maintenance_tools_count: number;
  total_tools: number;
  tools: Record<
    string,
    {
      id: string;
      name: string;
      category: string;
      enabled: boolean;
      maintenance_mode: boolean;
      reason?: string;
      eta?: string;
    }
  >;
  history: Array<{
    session_id: string;
    started_at: string;
    ended_at: string | null;
    admin_email: string;
    summary: string;
    eta_minutes: number;
    status: string;
  }>;
}

interface AffectedUsersResponse {
  total_users: number;
  plan_breakdown: Record<string, number>;
  users: Array<{
    id: string;
    email: string;
    username: string;
    full_name: string;
    role: string;
    plan: string;
    is_active: boolean;
    last_login_at: string | null;
    created_at: string | null;
  }>;
  count: number;
}

export function AdminMaintenanceView() {
  const queryClient = useQueryClient();
  const [activeSubTab, setActiveSubTab] = useState<'global' | 'tools' | 'users' | 'history'>('global');

  // Form state for Global Maintenance
  const [enabled, setEnabled] = useState<boolean>(false);
  const [summary, setSummary] = useState<string>('');
  const [etaMinutes, setEtaMinutes] = useState<number>(60);
  const [apologyMessage, setApologyMessage] = useState<string>('');
  const [bannerMessage, setBannerMessage] = useState<string>('');
  const [initialized, setInitialized] = useState<boolean>(false);

  // Form state for Broadcast Advisory
  const [targetMode, setTargetMode] = useState<'specific' | 'all' | 'plan'>('specific');
  const [targetEmail, setTargetEmail] = useState<string>('bharathguguloth735@gmail.com');
  const [planFilter, setPlanFilter] = useState<string>('all');
  const [statusType, setStatusType] = useState<'maintenance_started' | 'maintenance_completed'>('maintenance_completed');
  const [broadcastSubject, setBroadcastSubject] = useState<string>(
    '✅ ConvertXAI Maintenance Complete — All Services Restored'
  );
  const [broadcastMessage, setBroadcastMessage] = useState<string>('');
  const [simulationMode, setSimulationMode] = useState<boolean>(false);

  // Tool search state
  const [toolSearch, setToolSearch] = useState<string>('');
  const [toolCategory, setToolCategory] = useState<string>('all');

  // User search state
  const [userSearch, setUserSearch] = useState<string>('');

  // Topic hints interaction state
  const [copiedTopicId, setCopiedTopicId] = useState<string | null>(null);
  const [appliedTopicId, setAppliedTopicId] = useState<string | null>(null);

  // 1. Query current maintenance status
  const { data: statusData, isLoading: isStatusLoading } = useQuery<MaintenanceStatusResponse>({
    queryKey: ['admin', 'maintenance', 'status'],
    queryFn: async () => (await apiClient.get('/admin/maintenance/status')).data,
    refetchInterval: 5000,
  });

  // Sync initial form values once data loads
  if (statusData && !initialized) {
    setEnabled(statusData.maintenance_mode);
    setSummary(statusData.summary || 'Scheduled cloud infrastructure optimization and database maintenance.');
    setEtaMinutes(statusData.eta_minutes || 60);
    setApologyMessage(
      statusData.apology_message ||
        'We sincerely regret any inconvenience caused. Our engineering team is actively upgrading the system to bring you faster speeds and greater reliability.'
    );
    setBannerMessage(statusData.banner_message || '');
    setInitialized(true);
  }

  // 2. Query affected users with login history
  const { data: usersData, isLoading: isUsersLoading } = useQuery<AffectedUsersResponse>({
    queryKey: ['admin', 'maintenance', 'users', planFilter],
    queryFn: async () => (await apiClient.get(`/admin/maintenance/users?limit=50&plan_filter=${planFilter}`)).data,
  });

  // 3. Mutation: Update global maintenance settings
  const setMaintenanceMutation = useMutation({
    mutationFn: async (payload: {
      enabled: boolean;
      summary: string;
      eta_minutes: number;
      apology_message: string;
      banner_message: string;
    }) => {
      const res = await apiClient.post('/admin/maintenance/set', payload);
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'maintenance', 'status'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'maintenance-status'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'tools'] });
      useMaintenanceStore.getState().fetchMaintenanceStatus();
      toast.success(
        data.state.enabled
          ? 'Platform Maintenance Mode ACTIVATED'
          : 'Platform Maintenance Mode DISABLED — Services Restored!'
      );
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to update maintenance settings');
    },
  });

  // 4. Mutation: Toggle single tool maintenance
  const toolMutation = useMutation({
    mutationFn: async (payload: {
      tool_id: string;
      maintenance_mode: boolean;
      maintenance_reason?: string;
      maintenance_eta?: string;
    }) => {
      const res = await apiClient.post('/admin/maintenance/tool', payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'maintenance', 'status'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'maintenance-status'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'tools'] });
      useMaintenanceStore.getState().fetchMaintenanceStatus();
      toast.success('Tool maintenance state updated');
    },
    onError: () => toast.error('Failed to update tool state'),
  });

  // 5. Mutation: Broadcast email notification to affected users
  const notifyMutation = useMutation({
    mutationFn: async (payload: {
      plan_filter: string;
      target_email?: string;
      subject: string;
      custom_message: string;
      status_type: string;
      simulation_mode?: boolean;
    }) => {
      const res = await apiClient.post('/admin/maintenance/notify', payload);
      return res.data;
    },
    onSuccess: (data) => {
      if (data.success) {
        toast.success(data.message || 'Maintenance advisory dispatched to users!');
        setBroadcastMessage('');
      } else {
        toast.error(sanitizeEmailStatusMessage(data.error || data.message));
      }
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || err.response?.data?.detail || 'Failed to dispatch email broadcast');
    },
  });

  if (isStatusLoading && !statusData) return <Loading />;

  // Filter tools
  const toolsArray = Object.values(statusData?.tools || {});
  const filteredTools = toolsArray.filter((t) => {
    const matchQuery =
      t.name.toLowerCase().includes(toolSearch.toLowerCase()) ||
      t.id.toLowerCase().includes(toolSearch.toLowerCase());
    const matchCat = toolCategory === 'all' || t.category === toolCategory;
    return matchQuery && matchCat;
  });
  const categories = Array.from(new Set(toolsArray.map((t) => t.category)));

  // Filter users
  const filteredUsers = (usersData?.users || []).filter((u) => {
    return (
      u.email.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.username.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.full_name?.toLowerCase().includes(userSearch.toLowerCase())
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Header Metric Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            Global Platform Mode
          </p>
          <div className="flex items-center gap-2">
            <span
              className={`w-3 h-3 rounded-full ${
                statusData?.maintenance_mode ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
              }`}
            />
            <span className="font-black text-lg text-slate-900">
              {statusData?.maintenance_mode ? 'Under Maintenance' : 'Operational (Live)'}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            Tools Health
          </p>
          <p className="font-black text-lg text-slate-900">
            <span className="text-emerald-600">{statusData?.operational_tools_count || 0} Live</span>
            <span className="text-slate-400 mx-1.5">/</span>
            <span className="text-amber-600">{statusData?.maintenance_tools_count || 0} Maint</span>
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            Registered Users
          </p>
          <p className="font-black text-lg text-slate-900">
            {usersData?.total_users || 0} Accounts
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            Expected Completion
          </p>
          <p className="font-black text-sm text-slate-800 flex items-center gap-1.5 mt-0.5">
            <Clock className="w-4 h-4 text-amber-500" />
            <span>~{statusData?.eta_minutes || 60} mins</span>
          </p>
        </div>
      </div>

      {/* Sub Navigation Tabs */}
      <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200 overflow-x-auto no-scrollbar">
        {[
          { id: 'global', label: 'Global Maintenance', icon: <Wrench className="w-4 h-4" /> },
          { id: 'tools', label: 'Individual Tools', icon: <Sliders className="w-4 h-4" /> },
          { id: 'users', label: 'Affected Users & Login History', icon: <Users className="w-4 h-4" /> },
          { id: 'history', label: 'Maintenance Log History', icon: <History className="w-4 h-4" /> },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveSubTab(item.id as any)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeSubTab === item.id
                ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* ─── TAB 1: GLOBAL MAINTENANCE CONTROL ───────────────────────────── */}
      {activeSubTab === 'global' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Form Controls */}
          <div className="lg:col-span-8 bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-xs space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-black text-slate-900">Global Maintenance Switch</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  When enabled, all non-admin visitors see the maintenance screen with work summary and timer.
                </p>
              </div>

              {/* Master Toggle */}
              <button
                type="button"
                onClick={() => setEnabled(!enabled)}
                className={`inline-flex items-center gap-2.5 px-4 py-2 rounded-2xl text-xs font-bold transition-all border cursor-pointer ${
                  enabled
                    ? 'bg-amber-500 border-amber-600 text-white shadow-md shadow-amber-500/20'
                    : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    enabled ? 'bg-white animate-pulse' : 'bg-slate-400'
                  }`}
                />
                <span>{enabled ? 'MAINTENANCE ON' : 'OPERATIONAL (OFF)'}</span>
              </button>
            </div>

            {/* Scope / Work Summary */}
            <div>
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                Work Summary & Technical Scope
              </label>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe what work is being performed (e.g., Cloud database migration, GPU server cluster scaling, and security patches)."
                className="input w-full text-xs p-3 leading-relaxed"
              />
              <div className="flex gap-2 mt-2 flex-wrap">
                {[
                  'Cloud Database Optimization & Migration',
                  'High-Speed Worker Cluster Upgrade',
                  'AI Models Latency Calibration',
                  'Scheduled Network Security Patching',
                ].map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    onClick={() => setSummary(tpl)}
                    className="text-[10px] font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 px-2.5 py-1 rounded-lg cursor-pointer transition-colors"
                  >
                    + {tpl}
                  </button>
                ))}
              </div>
            </div>

            {/* Duration / ETA Quick Buttons */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Expected Downtime Duration (Minutes)
                </label>
                {etaMinutes === 0 && (
                  <span className="text-xs font-extrabold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                    ⏹️ Timer Stopped (Immediate Mode)
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap mb-2">
                <button
                  type="button"
                  onClick={() => setEtaMinutes(0)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                    etaMinutes === 0
                      ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                      : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                  }`}
                  title="Stop countdown timer & set ETA to 0 minutes"
                >
                  ⏹️ Stop Timer (0m)
                </button>
                {[15, 30, 45, 60, 90, 120, 240].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setEtaMinutes(mins)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                      etaMinutes === mins
                        ? 'bg-brand-600 text-white border-brand-600 shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={0}
                  max={1440}
                  value={etaMinutes}
                  onChange={(e) => setEtaMinutes(Math.max(0, parseInt(e.target.value) || 0))}
                  className="input w-36 text-xs font-mono font-bold"
                />
                <span className="text-xs text-slate-500 font-medium">
                  {etaMinutes === 0 ? 'Site unlocks immediately / no active timer' : `Countdown scheduled for ~${etaMinutes} mins`}
                </span>
              </div>
            </div>

            {/* Regret Inconvenience Statement */}
            <div>
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                User Apology & Courtesy Statement
              </label>
              <textarea
                rows={2}
                value={apologyMessage}
                onChange={(e) => setApologyMessage(e.target.value)}
                placeholder="We sincerely regret any inconvenience caused..."
                className="input w-full text-xs p-3 leading-relaxed"
              />
            </div>

            {/* Announcement Banner */}
            <div>
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                Top Broadcast Banner Text (Optional)
              </label>
              <input
                type="text"
                value={bannerMessage}
                onChange={(e) => setBannerMessage(e.target.value)}
                placeholder="e.g. System upgrade in progress. Normal operations resume at 05:00 UTC."
                className="input w-full text-xs"
              />
            </div>

            {/* Action Buttons */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setEnabled(false);
                  setMaintenanceMutation.mutate({
                    enabled: false,
                    summary: 'All platform systems operational and certified.',
                    eta_minutes: 0,
                    apology_message: apologyMessage,
                    banner_message: '',
                  });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-all cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Complete Maintenance Work & Restore Site</span>
              </button>

              <button
                type="button"
                disabled={setMaintenanceMutation.isPending}
                onClick={() =>
                  setMaintenanceMutation.mutate({
                    enabled,
                    summary,
                    eta_minutes: etaMinutes,
                    apology_message: apologyMessage,
                    banner_message: bannerMessage,
                  })
                }
                className="btn-primary py-2.5 px-6 text-xs font-bold flex items-center gap-2 shadow-md shadow-brand-500/20 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Save Maintenance Configuration</span>
              </button>
            </div>
          </div>

          {/* Right Column: Live Visitor Preview & Topic Hints */}
          <div className="lg:col-span-4 space-y-6">
            {/* Live Visitor Preview Card */}
            <div
              data-testid="visitor-screen-preview"
              className="bg-white text-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">
                  <span>Visitor Screen Preview</span>
                </div>
                {etaMinutes > 0 && (
                  <button
                    type="button"
                    onClick={() => setEtaMinutes(0)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" />
                    <span>Stop Timer</span>
                  </button>
                )}
              </div>

              <div className="space-y-3.5 text-center">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-600">
                  <Wrench className="w-6 h-6" />
                </div>

                <h4 className="font-black text-lg text-slate-900 leading-snug">
                  ConvertX<span className="text-red-600">AI</span> Platform Maintenance
                </h4>

                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 text-left text-xs">
                  <p className="text-[10px] uppercase font-bold tracking-wider text-rose-600 mb-1">Scope</p>
                  <p className="text-slate-700 font-medium leading-relaxed line-clamp-3">
                    {summary || 'Routine upgrades'}
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 text-center space-y-1.5">
                  <p className="text-[10px] uppercase font-bold tracking-wider text-amber-600">Downtime ETA</p>
                  {etaMinutes === 0 ? (
                    <div>
                      <p className="text-base font-black font-mono text-emerald-600">Timer Stopped (0m)</p>
                      <p className="text-[10px] text-slate-500 font-medium">Immediate Restoration Mode</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-xl font-black font-mono text-slate-900">~{etaMinutes} Minutes</p>
                      <button
                        type="button"
                        onClick={() => setEtaMinutes(0)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition-colors cursor-pointer mx-auto"
                      >
                        <Square className="w-2.5 h-2.5 fill-current" />
                        <span>Stop Countdown Timer</span>
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 italic leading-relaxed px-1">
                  "{apologyMessage}"
                </p>
              </div>

              <div className="pt-3.5 border-t border-slate-100 text-center">
                <span className="text-[11px] text-slate-500 block leading-relaxed">
                  Admins have continuous bypass enabled and can access the panel and test tools anytime.
                </span>
              </div>
            </div>

            {/* Quick Topic Hints & Message Templates (Fills Image 4 Empty Space) */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-3.5">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-brand-50 border border-brand-200 flex items-center justify-center text-brand-600">
                    <Sliders className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-slate-900">Topic Hints & Presets</h4>
                    <p className="text-[10px] text-slate-500">Fast copy & fill for less downtime</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                  {MAINTENANCE_TOPICS.length} Hints
                </span>
              </div>

              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {MAINTENANCE_TOPICS.map((topic) => (
                  <div
                    key={topic.id}
                    className="p-3 rounded-2xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 transition-all text-left space-y-1.5 group"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-brand-700 bg-brand-50 px-2.5 py-0.5 rounded-md border border-brand-200/70 shrink-0 whitespace-nowrap">
                        {topic.badge}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(`${topic.title}\n\nSummary: ${topic.summary}\n\nNotice: ${topic.message}`);
                            setCopiedTopicId(topic.id);
                            setTimeout(() => setCopiedTopicId(null), 2000);
                          }}
                          className="px-2.5 py-1 rounded-md text-[10px] font-bold text-slate-700 hover:text-slate-950 bg-white hover:bg-slate-200/60 border border-slate-200 shadow-2xs transition-all flex items-center gap-1 cursor-pointer active:scale-95 shrink-0 whitespace-nowrap"
                          title="Copy topic and message to clipboard"
                        >
                          {copiedTopicId === topic.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span className="whitespace-nowrap text-emerald-700">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-slate-500 shrink-0" />
                              <span className="whitespace-nowrap">Copy</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSummary(topic.summary);
                            setApologyMessage(topic.message);
                            setBroadcastMessage(topic.message);
                            setAppliedTopicId(topic.id);
                            setTimeout(() => setAppliedTopicId(null), 2000);
                          }}
                          className="px-2.5 py-1 rounded-md text-[10px] font-bold text-brand-700 hover:text-brand-900 bg-brand-50 hover:bg-brand-100 border border-brand-200/80 shadow-2xs transition-all flex items-center gap-1 cursor-pointer active:scale-95 shrink-0 whitespace-nowrap"
                          title="Insert into maintenance form fields"
                        >
                          {appliedTopicId === topic.id ? (
                            <>
                              <Check className="w-3 h-3 text-brand-600 shrink-0" />
                              <span className="whitespace-nowrap font-bold">Applied</span>
                            </>
                          ) : (
                            <>
                              <Zap className="w-3 h-3 text-brand-600 shrink-0" />
                              <span className="whitespace-nowrap">Use</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <p className="font-bold text-xs text-slate-900 leading-tight">
                      {topic.title}
                    </p>
                    <p className="text-[11px] text-slate-600 leading-snug line-clamp-2">
                      {topic.summary}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 2: INDIVIDUAL TOOL MAINTENANCE ──────────────────────────── */}
      {activeSubTab === 'tools' && (
        <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-black text-slate-900">Per-Tool Maintenance Switches</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Disable or put specific tools in maintenance without shutting down the entire website.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  toolsArray.forEach((t) => {
                    toolMutation.mutate({ tool_id: t.id, maintenance_mode: false });
                  });
                  toast.success('Restoring all tools to operational state');
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors"
              >
                Restore All Tools
              </button>
            </div>
          </div>

          {/* Search & Category Filter */}
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search tools by name or ID..."
                className="input w-full !pl-10 text-xs shadow-2xs"
                value={toolSearch}
                onChange={(e) => setToolSearch(e.target.value)}
              />
            </div>

            <div className="flex gap-1.5 w-full sm:w-auto overflow-x-auto no-scrollbar">
              <button
                onClick={() => setToolCategory('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all shrink-0 cursor-pointer ${
                  toolCategory === 'all'
                    ? 'bg-brand-600 text-white shadow-2xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                All
              </button>
              {categories.map((c) => (
                <button
                  key={c}
                  onClick={() => setToolCategory(c)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all shrink-0 cursor-pointer ${
                    toolCategory === c
                      ? 'bg-brand-600 text-white shadow-2xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Tools Table */}
          <Table headers={['Tool Name & ID', 'Category', 'Operational Status', 'Maintenance Mode', 'Reason & ETA']}>
            {filteredTools.map((tool) => (
              <tr key={tool.id} className="hover:bg-slate-50/70 transition-colors">
                <td className="px-4 py-3.5">
                  <p className="text-slate-900 font-bold text-xs">{tool.name}</p>
                  <p className="text-[11px] font-mono text-slate-500">{tool.id}</p>
                </td>
                <td className="px-4 py-3.5">
                  <span className="badge badge-info text-[10px] uppercase font-bold">
                    {tool.category}
                  </span>
                </td>
                <td className="px-4 py-3.5 whitespace-nowrap">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
                      tool.maintenance_mode
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        tool.maintenance_mode ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
                      }`}
                    />
                    <span>{tool.maintenance_mode ? 'Under Maintenance' : 'Operational'}</span>
                  </span>
                </td>
                <td className="px-4 py-3.5 whitespace-nowrap">
                  <button
                    disabled={toolMutation.isPending}
                    onClick={() =>
                      toolMutation.mutate({
                        tool_id: tool.id,
                        maintenance_mode: !tool.maintenance_mode,
                        maintenance_reason: tool.reason || 'Scheduled tool engine upgrade',
                        maintenance_eta: tool.eta || '~30 mins',
                      })
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                      tool.maintenance_mode
                        ? 'bg-amber-500 border-amber-600 text-white shadow-2xs'
                        : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>{tool.maintenance_mode ? 'Take Off Maint' : 'Put Under Maint'}</span>
                  </button>
                </td>
                <td className="px-4 py-3.5">
                  <p className="text-xs text-slate-700 font-medium">
                    {tool.reason || 'Normal operation'}
                  </p>
                  {tool.maintenance_mode && (
                    <p className="text-[10px] font-bold text-amber-700 mt-0.5">
                      ETA: {tool.eta || '~30 mins'}
                    </p>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      {/* ─── TAB 3: AFFECTED USERS & LOGIN HISTORY ──────────────────────── */}
      {activeSubTab === 'users' && (
        <div className="space-y-6">
          {/* Plan Breakdown Chips */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { plan: 'all', label: 'All Plans', count: usersData?.total_users || 0 },
              { plan: 'free', label: 'Free Tier', count: usersData?.plan_breakdown?.free || 0 },
              { plan: 'student', label: 'Student Tier', count: usersData?.plan_breakdown?.student || 0 },
              { plan: 'pro', label: 'Pro Tier', count: usersData?.plan_breakdown?.pro || 0 },
              { plan: 'business', label: 'Business Tier', count: usersData?.plan_breakdown?.business || 0 },
            ].map((p) => (
              <button
                key={p.plan}
                onClick={() => setPlanFilter(p.plan)}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  planFilter === p.plan
                    ? 'bg-brand-50 border-brand-300 ring-2 ring-brand-500/20 shadow-2xs'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">{p.label}</p>
                <p className="text-xl font-black text-slate-900 mt-1">{p.count}</p>
              </button>
            ))}
          </div>

          {/* Broadcast Advisory Card */}
          <div id="broadcast-advisory-card" className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-3 gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-brand-50 flex items-center justify-center text-brand-600">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-black text-sm text-slate-900">Broadcast Maintenance Advisory</h4>
                  <p className="text-[11px] text-slate-500">
                    Dispatch live or simulated email notifications regarding platform maintenance status.
                  </p>
                </div>
              </div>
              <span className="badge badge-info text-[10px] font-bold self-start sm:self-auto">
                {targetMode === 'specific'
                  ? `Target: Specific Email (${targetEmail || 'Not Specified'})`
                  : targetMode === 'plan'
                  ? `Target: ${planFilter.toUpperCase()} Users (${usersData?.count || 0} In Batch)`
                  : `Target: ALL Active Users (${usersData?.total_users || 0} In Batch)`}
              </span>
            </div>

            {/* Target Mode Segmented Switcher */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Who should receive this advisory?</label>
              <div className="inline-flex p-1 bg-slate-100 rounded-2xl gap-1 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setTargetMode('specific')}
                  className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    targetMode === 'specific'
                      ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <User className="w-3.5 h-3.5 text-brand-600" />
                  <span>Specific Recipient Email</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTargetMode('all')}
                  className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    targetMode === 'all'
                      ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 text-brand-600" />
                  <span>All Registered Users</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTargetMode('plan')}
                  className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    targetMode === 'plan'
                      ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5 text-brand-600" />
                  <span>By Subscription Plan</span>
                </button>
              </div>
            </div>

            {/* Recipient Email Input (When Specific Mode) */}
            {targetMode === 'specific' && (
              <div className="bg-brand-50/50 p-4 rounded-2xl border border-brand-200/70 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-extrabold text-brand-900">
                    Recipient Email Address <span className="text-red-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setTargetEmail('bharathguguloth735@gmail.com')}
                    className="text-[11px] font-bold text-brand-700 hover:text-brand-900 underline flex items-center gap-1 cursor-pointer"
                  >
                    <AtSign className="w-3 h-3" />
                    <span>Use My Email (bharathguguloth735@gmail.com)</span>
                  </button>
                </div>
                <input
                  type="email"
                  placeholder="e.g. bharathguguloth735@gmail.com"
                  value={targetEmail}
                  onChange={(e) => setTargetEmail(e.target.value)}
                  className="input w-full text-xs font-medium bg-white"
                />
                <p className="text-[11px] text-slate-500">
                  The advisory will be delivered specifically to this address without triggering batch broadcasts.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Notification Type</label>
                <select
                  value={statusType}
                  onChange={(e) => {
                    const newType = e.target.value as any;
                    setStatusType(newType);
                    if (newType === 'maintenance_started') {
                      setBroadcastSubject('⚠️ ConvertXAI Scheduled Platform Maintenance Notice');
                    } else {
                      setBroadcastSubject('✅ ConvertXAI Maintenance Complete — All Services Restored');
                    }
                  }}
                  className="input w-full text-xs"
                >
                  <option value="maintenance_completed">✅ Maintenance Completed & Restored Notice</option>
                  <option value="maintenance_started">⚠️ Scheduled Maintenance Started Notice</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Email Subject Line</label>
                <input
                  type="text"
                  placeholder="ConvertXAI Maintenance Update"
                  value={broadcastSubject}
                  onChange={(e) => setBroadcastSubject(e.target.value)}
                  className="input w-full text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Custom Message / Instructions to Users</label>
              <textarea
                rows={2}
                placeholder="Add custom notes, service restoration details, or instructions for users (optional)..."
                value={broadcastMessage}
                onChange={(e) => setBroadcastMessage(e.target.value)}
                className="input w-full text-xs p-3 leading-relaxed"
              />
            </div>

            {/* Delivery Mode & Options Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pt-2 border-t border-slate-100 gap-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={simulationMode}
                  onChange={(e) => setSimulationMode(e.target.checked)}
                  className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300"
                />
                <span>🧪 Dry-Run / Simulated Mode (Test preview & verify without sending external SMTP)</span>
              </label>

              <button
                type="button"
                disabled={notifyMutation.isPending || (targetMode === 'specific' && !targetEmail.trim())}
                onClick={() =>
                  notifyMutation.mutate({
                    plan_filter: planFilter,
                    target_email: targetMode === 'specific' ? targetEmail.trim() : undefined,
                    subject: broadcastSubject,
                    custom_message: broadcastMessage,
                    status_type: statusType,
                    simulation_mode: simulationMode,
                  })
                }
                className="btn-primary py-2.5 px-6 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-brand-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {notifyMutation.isPending
                    ? 'Dispatching Advisory...'
                    : targetMode === 'specific'
                    ? `Dispatch Advisory Email to ${targetEmail.trim() || 'Recipient'}`
                    : targetMode === 'plan'
                    ? `Dispatch to ${planFilter.toUpperCase()} Users (${usersData?.count || 0} in batch)`
                    : `Dispatch to ALL Active Users (${usersData?.total_users || 0} in batch)`}
                </span>
              </button>
            </div>
          </div>

          {/* User History Table */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="font-black text-sm text-slate-900">Recent User Login History</h4>
                <p className="text-xs text-slate-500">
                  Users who logged in recently and their subscription plan tier. Click "Email Advisory" to target a user directly.
                </p>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter users..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="input w-full !pl-9 text-xs"
                />
              </div>
            </div>

            {isUsersLoading ? (
              <Loading />
            ) : (
              <Table headers={['User Email & ID', 'Full Name', 'Subscription Plan', 'Last Active / Login', 'Status', 'Send Advisory']}>
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3.5">
                      <p className="text-slate-900 font-bold text-xs">{u.email}</p>
                      <p className="text-[11px] font-mono text-slate-500">{u.id}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-slate-800">
                      {u.full_name || u.username}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="badge badge-brand text-[10px] font-bold uppercase">
                        {u.plan}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                      {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : 'Recently Registered'}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`badge text-[10px] font-bold ${
                          u.is_active ? 'badge-success' : 'badge-error'
                        }`}
                      >
                        {u.is_active ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setTargetMode('specific');
                          setTargetEmail(u.email);
                          toast.success(`Target email set to ${u.email}`);
                          const cardEl = document.getElementById('broadcast-advisory-card');
                          if (cardEl) cardEl.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-brand-50 text-brand-700 hover:bg-brand-100 border border-brand-200 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                        title={`Send advisory directly to ${u.email}`}
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Email User</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </div>
        </div>
      )}

      {/* ─── TAB 4: MAINTENANCE WORK HISTORY ────────────────────────────── */}
      {activeSubTab === 'history' && (
        <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-xs space-y-4">
          <div>
            <h3 className="text-base font-black text-slate-900">Maintenance Work Session Logs</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Historical record of past maintenance windows, trigger admins, and duration.
            </p>
          </div>

          <Table headers={['Session ID', 'Started At', 'Ended At', 'Initiated By', 'Summary', 'Status']}>
            {(statusData?.history || []).map((h) => (
              <tr key={h.session_id} className="hover:bg-slate-50/70 transition-colors">
                <td className="px-4 py-3.5 font-mono text-xs font-bold text-slate-900">
                  {h.session_id}
                </td>
                <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                  {new Date(h.started_at).toLocaleString()}
                </td>
                <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                  {h.ended_at ? new Date(h.ended_at).toLocaleString() : 'In Progress'}
                </td>
                <td className="px-4 py-3.5 text-xs font-semibold text-slate-800">
                  {h.admin_email}
                </td>
                <td className="px-4 py-3.5 text-xs text-slate-600 max-w-xs truncate">
                  {h.summary}
                </td>
                <td className="px-4 py-3.5 whitespace-nowrap">
                  <span
                    className={`badge text-[10px] font-bold ${
                      h.status === 'completed' ? 'badge-success' : 'badge-warning'
                    }`}
                  >
                    {h.status.toUpperCase()}
                  </span>
                </td>
              </tr>
            ))}
          </Table>
        </div>
      )}
    </div>
  );
}
