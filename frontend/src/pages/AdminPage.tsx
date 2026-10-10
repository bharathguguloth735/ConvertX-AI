import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity, BarChart3, CreditCard, FileCog, LayoutDashboard, LogOut,
  RefreshCw, ShieldCheck, Users, GraduationCap, Sliders,
  LifeBuoy, Wrench, ShieldAlert, Settings, ExternalLink, Send, CheckCircle,
  Ban, MessageSquare, Search, Trash2, Plus, X
} from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { AnalyticsData, User } from '@/types';
import { FileFlowBackground } from '@/components/FileFlowBackground';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';

type Tab =
  | 'overview'
  | 'users'
  | 'students'
  | 'jobs'
  | 'payments'
  | 'tickets'
  | 'tools'
  | 'security'
  | 'system-settings'
  | 'logs'
  | 'system'
  | 'model-settings';

const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'users', label: 'Users', icon: <Users className="w-4 h-4" /> },
  { id: 'students', label: 'Student IDs', icon: <GraduationCap className="w-4 h-4" /> },
  { id: 'jobs', label: 'Processing Jobs', icon: <FileCog className="w-4 h-4" /> },
  { id: 'payments', label: 'Payments', icon: <CreditCard className="w-4 h-4" /> },
  { id: 'tickets', label: 'Support Tickets', icon: <LifeBuoy className="w-4 h-4" /> },
  { id: 'tools', label: 'Tool Management', icon: <Wrench className="w-4 h-4" /> },
  { id: 'security', label: 'Security Center', icon: <ShieldAlert className="w-4 h-4" /> },
  { id: 'system-settings', label: 'System Settings', icon: <Settings className="w-4 h-4" /> },
  { id: 'logs', label: 'Audit Logs', icon: <ShieldCheck className="w-4 h-4" /> },
  { id: 'system', label: 'System Monitor', icon: <Activity className="w-4 h-4" /> },
  { id: 'model-settings', label: 'Model Settings', icon: <Sliders className="w-4 h-4" /> },
];

const formatBytes = (n = 0) => n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

export default function AdminPage() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('overview');

  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/dashboard" replace />;

  const exit = () => { logout(); navigate('/'); };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-800 relative font-sans">
      <FileFlowBackground />

      {/* Modern Light Sidebar Matching Landing Page */}
      <aside className="w-64 shrink-0 border-r border-slate-200/80 bg-white/85 backdrop-blur-xl p-4 hidden md:flex flex-col min-h-screen sticky top-0 h-screen shadow-xs z-20">
        {/* Brand Header */}
        <Link to="/" className="flex items-center gap-2.5 px-3 py-3 border-b border-slate-100 mb-3 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-accent-500 flex items-center justify-center text-white font-bold shadow-md shadow-brand-500/20 group-hover:scale-105 transition-transform">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="font-black text-lg text-slate-900 tracking-tight">DocuFlow <span className="gradient-text">Admin</span></span>
            <p className="text-[10px] font-semibold text-slate-600 tracking-wider">MANAGEMENT PORTAL</p>
          </div>
        </Link>

        {/* Navigation Tabs */}
        <nav className="space-y-1 mt-1 flex-1 overflow-y-auto pr-1">
          {tabs.map(item => {
            const isActive = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 text-left ${isActive
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25 border border-blue-600'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-transparent'
                  }`}
              >
                <span className={isActive ? 'text-white' : 'text-slate-500'}>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User Card & Logout */}
        <div className="pt-3 border-t border-slate-100 mt-auto space-y-2">
          <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl bg-slate-50 border border-slate-200/60">
            <div className="w-8 h-8 rounded-lg bg-brand-500/10 text-brand-600 flex items-center justify-center font-bold text-xs">
              {user.username?.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-900 truncate">{user.full_name || user.username}</p>
              <p className="text-[10px] text-amber-700 font-semibold capitalize">System Admin</p>
            </div>
          </div>
          <button
            onClick={exit}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-100 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" /> Log Out
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 md:p-8 relative z-10">
        {/* Header Bar */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-200/80">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold text-brand-700 bg-brand-50 border border-brand-200 mb-1.5 shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>SECURE WORKSPACE</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {tabs.find(x => x.id === tab)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200/80 shadow-2xs">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
              <span>Administrator Mode</span>
            </span>
            <button
              onClick={exit}
              className="md:hidden inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200"
            >
              <LogOut className="w-3.5 h-3.5" /> Logout
            </button>
          </div>
        </header>

        {/* Mobile Horizontal Tabs */}
        <div className="md:hidden flex gap-2 overflow-x-auto pb-3 mb-4 -mx-4 px-4 no-scrollbar">
          {tabs.map(item => {
            const isActive = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-all ${isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-white text-slate-600 border border-slate-200 shadow-2xs'
                  }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Tab Views */}
        {tab === 'overview' && <Overview />}
        {tab === 'users' && <UsersView />}
        {tab === 'students' && <StudentsView />}
        {tab === 'jobs' && <JobsView />}
        {tab === 'payments' && <PaymentsView />}
        {tab === 'tickets' && <TicketsView />}
        {tab === 'tools' && <ToolsView />}
        {tab === 'security' && <SecurityView />}
        {tab === 'system-settings' && <SystemSettingsView />}
        {tab === 'logs' && <LogsView />}
        {tab === 'system' && <SystemView />}
        {tab === 'model-settings' && <ModelSettingsView />}
      </main>
    </div>
  );
}

// ─── Overview Tab ─────────────────────────────────────────────────────────────

function Overview() {
  const { data, isLoading } = useQuery<AnalyticsData>({
    queryKey: ['admin', 'analytics'],
    queryFn: async () => (await apiClient.get('/admin/analytics')).data,
    refetchInterval: 3000,
  });

  if (isLoading) return <Loading />;

  const cards = [
    { label: 'Total Users', value: data?.users.total ?? 0, icon: <Users className="w-5 h-5 text-blue-600" />, bg: 'bg-blue-50 border-blue-100' },
    { label: 'Active Users', value: data?.users.active ?? 0, icon: <Activity className="w-5 h-5 text-emerald-600" />, bg: 'bg-emerald-50 border-emerald-100' },
    { label: 'Files Stored', value: data?.files.total ?? 0, icon: <FileCog className="w-5 h-5 text-violet-600" />, bg: 'bg-violet-50 border-violet-100' },
    { label: 'Storage Used', value: formatBytes(data?.files.total_storage_bytes), icon: <CreditCard className="w-5 h-5 text-amber-600" />, bg: 'bg-amber-50 border-amber-100' },
    { label: 'Conversions', value: data?.jobs.completed ?? 0, icon: <CheckCircle className="w-5 h-5 text-cyan-600" />, bg: 'bg-cyan-50 border-cyan-100' },
    { label: 'Failed Jobs', value: data?.jobs.failed ?? 0, icon: <Ban className="w-5 h-5 text-rose-600" />, bg: 'bg-rose-50 border-rose-100' },
  ];

  return (
    <div className="space-y-6">
      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {cards.map((c) => (
          <div
            key={c.label}
            className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-brand-200 transition-all duration-200"
          >
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">{c.label}</p>
              <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${c.bg}`}>
                {c.icon}
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">{c.value}</p>
          </div>
        ))}
      </div>

      {/* Analytics Charts / Cards */}
      <section className="grid lg:grid-cols-2 gap-5">
        <DataCard
          title="Most Used Tools"
          rows={data?.top_tools.map(x => [x.tool, x.count]) ?? []}
        />
        <DataCard
          title="Files by Category"
          rows={data?.files_by_category.map(x => [x.category || 'Other', x.count]) ?? []}
        />
      </section>
    </div>
  );
}

// ─── Users Tab ────────────────────────────────────────────────────────────────

function UsersView() {
  const client = useQueryClient();
  const { data, isLoading } = useQuery<{ items: User[] }>({
    queryKey: ['admin', 'users'],
    queryFn: async () => (await apiClient.get('/admin/users')).data,
    refetchInterval: 3000,
  });

  const change = useMutation({
    mutationFn: async ({ id, active, plan }: { id: string; active?: boolean; plan?: string }) =>
      plan
        ? apiClient.patch(`/admin/users/${id}/plan`, null, { params: { plan } })
        : apiClient.patch(`/admin/users/${id}/activate`, null, { params: { active } }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['admin', 'users'] });
      client.invalidateQueries({ queryKey: ['admin', 'analytics'] });
      toast.success('User updated successfully');
    },
    onError: () => toast.error('Could not update user')
  });

  if (isLoading) return <Loading />;

  return (
    <Table headers={['User', 'Plan', 'Storage', 'Status', 'Actions']}>
      {data?.items.map(u => (
        <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
          <td className="px-4 py-3.5">
            <p className="text-slate-900 font-bold text-sm">{u.full_name || u.username}</p>
            <p className="text-xs text-slate-500 font-medium">{u.email}</p>
          </td>
          <td className="px-4 py-3.5">
            <select
              aria-label="Subscription plan"
              value={u.plan}
              onChange={e => change.mutate({ id: u.id, plan: e.target.value })}
              className="bg-white border border-slate-200 text-slate-800 rounded-lg text-xs py-1 px-2.5 font-semibold focus:border-brand-500 shadow-2xs"
            >
              <option value="free">Free</option>
              <option value="student">Student</option>
              <option value="pro">Pro</option>
              <option value="business">Business</option>
              <option value="enterprise">Enterprise</option>
            </select>
          </td>
          <td className="px-4 py-3.5 font-medium text-slate-700 text-xs">
            {formatBytes(u.storage_used_bytes)}
          </td>
          <td className="px-4 py-3.5">
            <span className={`badge ${u.is_active ? 'badge-success' : 'badge-error'}`}>
              {u.is_active ? 'Active' : 'Disabled'}
            </span>
          </td>
          <td className="px-4 py-3.5">
            <button
              disabled={change.isPending}
              onClick={() => change.mutate({ id: u.id, active: !u.is_active })}
              className={`text-xs font-semibold px-3 py-1 rounded-lg border transition-colors ${u.is_active
                  ? 'text-rose-600 bg-rose-50 border-rose-200 hover:bg-rose-100'
                  : 'text-emerald-600 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                }`}
            >
              {u.is_active ? 'Disable' : 'Enable'}
            </button>
          </td>
        </tr>
      ))}
    </Table>
  );
}

// ─── Students Tab ─────────────────────────────────────────────────────────────

function StudentsView() {
  const client = useQueryClient();
  const { data, isLoading } = useQuery<{ items: any[]; total: number }>({
    queryKey: ['admin', 'student-verifications'],
    queryFn: async () => (await apiClient.get('/admin/student-verifications')).data,
    refetchInterval: 3000,
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ id, action, reason }: { id: string; action: string; reason?: string }) =>
      apiClient.post(`/admin/student-verifications/${id}/review`, { action, reason }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['admin', 'student-verifications'] });
      client.invalidateQueries({ queryKey: ['admin', 'users'] });
      toast.success('Student verification updated');
    },
    onError: (err: any) => toast.error(err.response?.data?.detail || 'Failed to update verification'),
  });

  if (isLoading) return <Loading />;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center text-xs text-slate-500 font-semibold px-1">
        <p>Total Student Applications: <span className="text-slate-900 font-bold">{data?.total ?? 0}</span></p>
      </div>

      <Table headers={['Student Name', 'College & Roll No', 'AI OCR Score', 'Status', 'ID Document', 'Actions']}>
        {data?.items?.map((s) => (
          <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
            <td className="px-4 py-3.5">
              <p className="text-slate-900 font-bold text-sm">{s.student_name}</p>
              <p className="text-xs text-slate-400 font-mono">{s.user_id.slice(0, 8)}</p>
            </td>
            <td className="px-4 py-3.5">
              <p className="text-slate-800 font-medium text-xs">{s.college_name}</p>
              <p className="text-xs text-brand-600 font-mono font-bold">{s.student_id_number}</p>
            </td>
            <td className="px-4 py-3.5">
              <span className={`badge ${s.ai_confidence_score >= 0.6 ? 'badge-success' : s.ai_confidence_score >= 0.3 ? 'badge-warn' : 'badge-error'}`}>
                {Math.round((s.ai_confidence_score || 0) * 100)}%
              </span>
            </td>
            <td className="px-4 py-3.5">
              <span className={`badge ${s.status === 'approved' ? 'badge-success' : s.status === 'pending_review' ? 'badge-warn' : 'badge-error'}`}>
                {s.status.replace('_', ' ')}
              </span>
            </td>
            <td className="px-4 py-3.5">
              <a
                href={getDownloadUrlWithToken(`${apiClient.defaults.baseURL || ''}/student/id-card/${s.id}`)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:text-brand-700 hover:underline"
              >
                <span>View ID</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </td>
            <td className="px-4 py-3.5">
              <div className="flex items-center gap-1.5">
                {s.status !== 'approved' && (
                  <button
                    disabled={reviewMutation.isPending}
                    onClick={() => reviewMutation.mutate({ id: s.id, action: 'approve' })}
                    className="btn-primary text-xs py-1 px-3 !bg-emerald-600 hover:!bg-emerald-500 text-white rounded-lg shadow-2xs font-semibold"
                  >
                    Approve
                  </button>
                )}
                {s.status !== 'rejected' && (
                  <button
                    disabled={reviewMutation.isPending}
                    onClick={() => {
                      reviewMutation.mutate({
                        id: s.id,
                        action: 'reject',
                        reason: 'Unclear ID document or unverified credentials',
                      });
                    }}
                    className="text-xs py-1 px-3 text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg font-semibold transition-colors"
                  >
                    Reject
                  </button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}

// ─── Jobs Tab ─────────────────────────────────────────────────────────────────

function JobsView() {
  const { data, isLoading } = useQuery<{ items: { id: string; user_id: string; job_type: string; status: string; progress: number; created_at: string }[] }>({
    queryKey: ['admin', 'jobs'],
    queryFn: async () => (await apiClient.get('/admin/jobs')).data,
    refetchInterval: 3000,
  });

  if (isLoading) return <Loading />;

  return (
    <Table headers={['Job ID', 'User ID', 'Tool Type', 'Progress', 'Status']}>
      {data?.items.map(j => (
        <tr key={j.id} className="hover:bg-slate-50/70 transition-colors">
          <td className="px-4 py-3.5 font-mono text-xs text-slate-700 font-semibold">{j.id.slice(0, 8)}</td>
          <td className="px-4 py-3.5 font-mono text-xs text-slate-500">{j.user_id.slice(0, 8)}</td>
          <td className="px-4 py-3.5 font-semibold text-slate-800 text-xs">{j.job_type}</td>
          <td className="px-4 py-3.5">
            <div className="flex items-center gap-2">
              <div className="w-16 bg-slate-200 rounded-full h-1.5 overflow-hidden">
                <div className="bg-brand-500 h-full rounded-full" style={{ width: `${j.progress}%` }} />
              </div>
              <span className="text-xs font-bold text-slate-600">{j.progress}%</span>
            </div>
          </td>
          <td className="px-4 py-3.5">
            <span className="badge badge-info">{j.status}</span>
          </td>
        </tr>
      ))}
    </Table>
  );
}

// ─── Payments Tab ─────────────────────────────────────────────────────────────

function PaymentsView() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery<{
    items: { id: string; user_id: string; transaction_id: string; plan: string; amount: number; currency: string; payment_method: string; billing_email: string; status: string; created_at: string }[]
  }>({
    queryKey: ['admin', 'payments'],
    queryFn: async () => (await apiClient.get('/admin/payments')).data,
    refetchInterval: 3000,
  });

  const refundMutation = useMutation({
    mutationFn: async (transactionId: string) => {
      const response = await apiClient.post(`/admin/payments/${transactionId}/refund`);
      return response.data;
    },
    onSuccess: () => {
      toast.success('Transaction refunded successfully');
      queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Refund failed');
    }
  });

  if (isLoading) return <Loading />;

  return (
    <Table headers={['Date', 'Txn ID', 'User / Contact', 'Plan', 'Amount', 'Method', 'Status', 'Actions']}>
      {data?.items.map(p => (
        <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
          <td className="px-4 py-3.5 text-xs text-slate-500 font-medium whitespace-nowrap">
            {p.created_at ? new Date(p.created_at).toLocaleDateString() : '—'}
          </td>
          <td className="px-4 py-3.5 font-mono text-xs text-slate-700 font-bold">{p.transaction_id || p.id.slice(0, 8)}</td>
          <td className="px-4 py-3.5">
            <p className="font-mono text-[10px] text-slate-400 font-bold">UID: {p.user_id.slice(0, 8)}</p>
            <p className="text-xs text-slate-700 font-medium truncate max-w-[150px]">{p.billing_email || '—'}</p>
          </td>
          <td className="px-4 py-3.5">
            <span className={`badge ${p.plan === 'pro' ? 'badge-info' : 'badge-neutral'} uppercase`}>{p.plan}</span>
          </td>
          <td className="px-4 py-3.5 font-black text-slate-900 text-sm">{p.currency} {p.amount}</td>
          <td className="px-4 py-3.5">
            <div className="flex items-center gap-1.5 capitalize font-bold text-slate-600 text-xs">
              <CreditCard className="w-3.5 h-3.5 text-slate-400" />
              {p.payment_method || 'card'}
            </div>
          </td>
          <td className="px-4 py-3.5">
            <span className={`badge ${p.status === 'success' ? 'badge-success' : p.status === 'refunded' ? 'badge-error' : 'badge-warn'}`}>
              {p.status}
            </span>
          </td>
          <td className="px-4 py-3.5 text-right">
            {p.status === 'success' && (
              <button
                disabled={refundMutation.isPending}
                onClick={() => {
                  if (window.confirm('Are you sure you want to refund this transaction? The user will be downgraded immediately.')) {
                    refundMutation.mutate(p.transaction_id || p.id);
                  }
                }}
                className="btn-primary text-xs py-1.5 px-3 !bg-rose-50 hover:!bg-rose-100 !text-rose-600 border border-rose-200/50 shadow-none font-bold whitespace-nowrap"
              >
                Refund
              </button>
            )}
          </td>
        </tr>
      ))}
    </Table>
  );
}

// ─── Audit Logs Tab ───────────────────────────────────────────────────────────

function LogsView() {
  const { data, isLoading } = useQuery<any>({
    queryKey: ['admin', 'logs'],
    queryFn: async () => (await apiClient.get('/admin/logs')).data,
    refetchInterval: 3000,
    // Real-time working
  });

  if (isLoading) return <Loading />;

  const logsList: { id: string; user_id: string; action: string; details?: string; created_at: string }[] =
    Array.isArray(data) ? data : (data?.items || []);

  const getActionBadge = (action: string) => {
    if (action.startsWith('system.')) return 'badge-info';
    if (action.startsWith('user.')) return 'badge-primary';
    if (action.startsWith('payment.')) return 'badge-success';
    if (action.startsWith('ip.') || action.includes('ban')) return 'badge-error';
    return 'badge-neutral';
  };

  return (
    <Table headers={['Timestamp', 'Administrator', 'Action Performed', 'Details']}>
      {logsList.map(l => (
        <tr key={l.id} className="hover:bg-slate-50/70 transition-colors">
          <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap font-medium">{new Date(l.created_at).toLocaleString()}</td>
          <td className="px-4 py-3.5">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-full bg-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-600">
                {l.user_id?.slice(0, 2).toUpperCase() || 'AD'}
              </div>
              <span className="font-mono text-xs text-slate-700 font-semibold">{l.user_id?.slice(0, 8) || 'System'}</span>
            </div>
          </td>
          <td className="px-4 py-3.5 font-bold text-xs">
            <span className={`badge ${getActionBadge(l.action)}`}>{l.action}</span>
          </td>
          <td className="px-4 py-3.5 text-xs text-slate-600 font-medium">
            <div className="max-w-md break-words whitespace-pre-wrap font-mono text-[10px] bg-slate-50 p-2 rounded-md border border-slate-100">
              {l.details || '—'}
            </div>
          </td>
        </tr>
      ))}
    </Table>
  );
}

// ─── System Monitor Tab ───────────────────────────────────────────────────────

function SystemView() {
  const { data, isLoading, refetch } = useQuery<{ backend: string; database: string; storage: string; queue: { pending: number; failed: number } }>({
    queryKey: ['admin', 'system'],
    queryFn: async () => (await apiClient.get('/admin/system')).data,
    refetchInterval: 3000,
  });

  if (isLoading) return <Loading />;

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <button
          onClick={() => refetch()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 shadow-2xs"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Telemetry
        </button>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        {[
          ['Backend Server', data?.backend],
          ['Relational Database', data?.database],
          ['Cloud Storage', data?.storage]
        ].map(([name, status]) => (
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs" key={String(name)}>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">{name}</p>
            <p className="text-emerald-700 uppercase mt-2 font-black text-lg flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              {status}
            </p>
          </div>
        ))}
      </div>

      <DataCard
        title="Processing Queue Health"
        rows={[
          ['Pending / In-Progress Tasks', data?.queue.pending ?? 0],
          ['Failed / Errored Jobs', data?.queue.failed ?? 0]
        ]}
      />
    </div>
  );
}

// ─── Reusable Components ──────────────────────────────────────────────────────

function DataCard({ title, rows }: { title: string; rows: (string | number)[][] }) {
  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
      <h2 className="font-bold text-slate-900 mb-4 flex gap-2 items-center text-sm sm:text-base">
        <BarChart3 className="w-4 h-4 text-brand-600" />
        {title}
      </h2>
      {rows.length ? (
        <div className="space-y-2">
          {rows.map(([a, b]) => (
            <div
              className="flex justify-between items-center py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100/80 transition-colors text-sm"
              key={String(a)}
            >
              <span className="text-slate-700 font-semibold capitalize text-xs sm:text-sm">{a}</span>
              <span className="font-black text-slate-900 bg-white border border-slate-200 px-2.5 py-0.5 rounded-lg text-xs shadow-2xs">
                {b}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-slate-400 py-6 text-center font-medium">No analytics data available yet</p>
      )}
    </div>
  );
}

function Table({ headers, children }: { headers: string[]; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50/90 border-b border-slate-200/80">
            <tr>
              {headers.map(h => (
                <th key={h} className="px-4 py-3.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {children}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Loading() {
  return (
    <div className="space-y-4 py-6 w-full animate-pulse">
      <div className="flex gap-4">
        <div className="h-24 bg-slate-200 rounded-2xl w-1/4 shadow-sm border border-slate-100"></div>
        <div className="h-24 bg-slate-200 rounded-2xl w-1/4 shadow-sm border border-slate-100"></div>
        <div className="h-24 bg-slate-200 rounded-2xl w-1/4 shadow-sm border border-slate-100"></div>
        <div className="h-24 bg-slate-200 rounded-2xl w-1/4 shadow-sm border border-slate-100"></div>
      </div>
      <div className="h-[400px] bg-slate-200 rounded-2xl w-full shadow-sm border border-slate-100 mt-4"></div>
    </div>
  );
}

// ─── Model Settings Tab ───────────────────────────────────────────────────────

type OcrDpi = '150' | '300' | '600';
type AiDepth = 'fast' | 'balanced' | 'deep';
type ImageQuality = 'normal' | 'high' | 'lossless';
type BatchLimit = '10' | '25' | '50';

const SETTINGS_KEY = 'docuflow_admin_model_settings';

function getStoredSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return JSON.parse(raw) as { ocrDpi: OcrDpi; aiDepth: AiDepth; imageQuality: ImageQuality; batchLimit: BatchLimit };
  } catch { }
  return { ocrDpi: '300' as OcrDpi, aiDepth: 'balanced' as AiDepth, imageQuality: 'high' as ImageQuality, batchLimit: '50' as BatchLimit };
}

function ModelSettingsView() {
  const [settings, setSettings] = React.useState(getStoredSettings);
  const [saved, setSaved] = React.useState(false);

  const update = <K extends keyof typeof settings>(key: K, value: typeof settings[K]) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const save = () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    setSaved(true);
    toast.success('Model settings saved');
    setTimeout(() => setSaved(false), 3000);
  };

  const reset = () => {
    const defaults = { ocrDpi: '300' as OcrDpi, aiDepth: 'balanced' as AiDepth, imageQuality: 'high' as ImageQuality, batchLimit: '50' as BatchLimit };
    setSettings(defaults);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(defaults));
    toast.success('Reset to defaults');
    setSaved(true);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header Info */}
      <div className="bg-amber-50/70 rounded-2xl p-5 border border-amber-200/80 shadow-xs">
        <div className="flex items-center gap-3 mb-1">
          <span className="w-8 h-8 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-700">
            <Sliders className="w-4 h-4" />
          </span>
          <h2 className="font-bold text-slate-900">AI Model Configuration</h2>
          <span className="ml-auto badge badge-info text-xs">Admin Exclusive</span>
        </div>
        <p className="text-slate-600 text-xs sm:text-sm mt-2 ml-11 leading-relaxed">
          These settings configure the processing parameters for <strong className="text-amber-800">Advanced Mode</strong> (administrators).<br />
          Standard users operate on <strong className="text-brand-700">Smart Mode</strong> (automated quality/speed balance).
        </p>
      </div>

      {/* Role Summary Grid */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-amber-200/80 shadow-xs">
          <p className="text-xs text-amber-700 font-bold uppercase tracking-wider mb-3">⚡ Admin — Advanced Mode</p>
          <div className="space-y-2 text-xs sm:text-sm">
            <div className="flex justify-between py-1 border-b border-slate-100"><span className="text-slate-500 font-medium">OCR Quality</span><span className="text-slate-900 font-bold">{settings.ocrDpi} DPI</span></div>
            <div className="flex justify-between py-1 border-b border-slate-100"><span className="text-slate-500 font-medium">AI Depth</span><span className="text-slate-900 font-bold capitalize">{settings.aiDepth}</span></div>
            <div className="flex justify-between py-1 border-b border-slate-100"><span className="text-slate-500 font-medium">Image Quality</span><span className="text-slate-900 font-bold capitalize">{settings.imageQuality}</span></div>
            <div className="flex justify-between py-1"><span className="text-slate-500 font-medium">Max Batch</span><span className="text-slate-900 font-bold">{settings.batchLimit} files</span></div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <p className="text-xs text-brand-700 font-bold uppercase tracking-wider mb-3">🚀 User — Smart Mode (Fixed)</p>
          <div className="space-y-2 text-xs sm:text-sm">
            <div className="flex justify-between py-1 border-b border-slate-100"><span className="text-slate-500 font-medium">OCR Quality</span><span className="text-slate-700 font-semibold">150 DPI</span></div>
            <div className="flex justify-between py-1 border-b border-slate-100"><span className="text-slate-500 font-medium">AI Depth</span><span className="text-slate-700 font-semibold">Balanced</span></div>
            <div className="flex justify-between py-1 border-b border-slate-100"><span className="text-slate-500 font-medium">Image Quality</span><span className="text-slate-700 font-semibold">High</span></div>
            <div className="flex justify-between py-1"><span className="text-slate-500 font-medium">Max Batch</span><span className="text-slate-700 font-semibold">25 files</span></div>
          </div>
        </div>
      </div>

      {/* Controls Card */}
      <div className="bg-white rounded-2xl p-6 space-y-6 border border-slate-200/80 shadow-xs">
        <h3 className="font-bold text-slate-900 text-sm border-b border-slate-100 pb-3">Advanced Mode Configuration Controls</h3>

        {/* OCR DPI */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">OCR Quality (DPI)</label>
          <p className="text-xs text-slate-500 mb-3">Higher DPI extracts finer details from scanned PDFs but requires more processing time.</p>
          <div className="grid grid-cols-3 gap-2" id="ocr-dpi-controls">
            {(['150', '300', '600'] as OcrDpi[]).map(v => (
              <button
                key={v}
                onClick={() => update('ocrDpi', v)}
                className={`py-2 rounded-xl text-xs font-bold transition-all border ${settings.ocrDpi === v
                    ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
              >
                {v} DPI{v === '150' ? ' · Fast' : v === '300' ? ' · Balanced' : ' · Ultra'}
              </button>
            ))}
          </div>
        </div>

        {/* AI Depth */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">AI Summarization Depth</label>
          <p className="text-xs text-slate-500 mb-3">Controls how deeply the LLM synthesizes document analysis and insights.</p>
          <div className="grid grid-cols-3 gap-2" id="ai-depth-controls">
            {(['fast', 'balanced', 'deep'] as AiDepth[]).map(v => (
              <button
                key={v}
                onClick={() => update('aiDepth', v)}
                className={`py-2 rounded-xl text-xs font-bold capitalize transition-all border ${settings.aiDepth === v
                    ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
              >
                {v === 'fast' ? '⚡ Fast' : v === 'balanced' ? '⚖️ Balanced' : '🔬 Deep'}
              </button>
            ))}
          </div>
        </div>

        {/* Image Quality */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">Image Processing Quality</label>
          <p className="text-xs text-slate-500 mb-3">Quality target applied during image transforms and PDF renders.</p>
          <div className="grid grid-cols-3 gap-2" id="image-quality-controls">
            {(['normal', 'high', 'lossless'] as ImageQuality[]).map(v => (
              <button
                key={v}
                onClick={() => update('imageQuality', v)}
                className={`py-2 rounded-xl text-xs font-bold capitalize transition-all border ${settings.imageQuality === v
                    ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
              >
                {v === 'normal' ? '🖼️ Normal' : v === 'high' ? '✨ High' : '💎 Lossless'}
              </button>
            ))}
          </div>
        </div>

        {/* Batch Limit */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">Batch Conversion Limit</label>
          <p className="text-xs text-slate-500 mb-3">Maximum batch ceiling for administrative bulk conversion operations.</p>
          <div className="grid grid-cols-3 gap-2" id="batch-limit-controls">
            {(['10', '25', '50'] as BatchLimit[]).map(v => (
              <button
                key={v}
                onClick={() => update('batchLimit', v)}
                className={`py-2 rounded-xl text-xs font-bold transition-all border ${settings.batchLimit === v
                    ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
              >
                {v} files
              </button>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3 pt-3 border-t border-slate-100">
          <button
            onClick={save}
            className="btn-primary flex items-center gap-2 text-xs font-bold !bg-amber-500 hover:!bg-amber-600 text-white"
            id="save-model-settings"
          >
            {saved ? '✓ Settings Saved' : 'Save Runtime Configuration'}
          </button>
          <button
            onClick={reset}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-2 rounded-xl hover:bg-slate-100 transition-colors"
            id="reset-model-settings"
          >
            Reset to Defaults
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Support Tickets Tab ──────────────────────────────────────────────────────

interface Ticket {
  id: string;
  user_id: string | null;
  user_email: string;
  user_name: string;
  subject: string;
  message: string;
  status: string;
  priority: string;
  admin_notes: string | null;
  created_at: string | null;
  updated_at: string | null;
}

function TicketsView() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [replyText, setReplyText] = useState('');

  const { data, isLoading } = useQuery<{ items: Ticket[]; total: number }>({
    queryKey: ['admin', 'tickets', statusFilter, search],
    queryFn: async () => {
      const params: any = {};
      if (statusFilter !== 'all') params.status = statusFilter;
      if (search.trim()) params.search = search.trim();
      return (await apiClient.get('/admin/tickets', { params })).data;
    },
  });

  const replyMutation = useMutation({
    mutationFn: async ({ id, reply }: { id: string; reply: string }) =>
      apiClient.post(`/admin/tickets/${id}/reply`, { reply }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'tickets'] });
      toast.success('Admin reply sent to user');
      setReplyText('');
      setSelectedTicket(null);
    },
    onError: () => toast.error('Failed to submit reply'),
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      apiClient.patch(`/admin/tickets/${id}/status`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'tickets'] });
      toast.success('Ticket status updated');
    },
    onError: () => toast.error('Failed to update ticket status'),
  });

  if (isLoading) return <Loading />;

  return (
    <div className="space-y-6">
      {/* Controls & Filter */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search tickets by user, subject..."
            className="input w-full !pl-10 text-xs shadow-2xs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-1.5 w-full sm:w-auto overflow-x-auto">
          {['all', 'open', 'in_progress', 'resolved'].map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all shrink-0 ${statusFilter === s
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
            >
              {s.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Tickets Table */}
      <Table headers={['Customer', 'Subject & Message', 'Priority', 'Status', 'Submitted', 'Actions']}>
        {data?.items.map((ticket) => (
          <tr key={ticket.id} className="hover:bg-slate-50/70 transition-colors">
            <td className="px-4 py-3.5">
              <p className="text-slate-900 font-bold text-xs">{ticket.user_name || 'Anonymous'}</p>
              <p className="text-[11px] text-slate-500 font-medium">{ticket.user_email}</p>
            </td>
            <td className="px-4 py-3.5 max-w-xs">
              <p className="text-xs text-slate-900 font-bold line-clamp-1">{ticket.subject}</p>
              <p className="text-[11px] text-slate-500 line-clamp-1">{ticket.message}</p>
            </td>
            <td className="px-4 py-3.5">
              <span
                className={`badge text-[10px] uppercase font-bold ${ticket.priority === 'high'
                    ? 'badge-error'
                    : ticket.priority === 'medium'
                      ? 'badge-warn'
                      : 'badge-info'
                  }`}
              >
                {ticket.priority}
              </span>
            </td>
            <td className="px-4 py-3.5">
              <select
                aria-label="Ticket status"
                value={ticket.status}
                onChange={(e) => statusMutation.mutate({ id: ticket.id, status: e.target.value })}
                className="bg-white border border-slate-200 text-slate-800 rounded-lg text-xs py-1 px-2 font-semibold focus:border-brand-500 shadow-2xs"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </td>
            <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap font-medium">
              {ticket.created_at ? new Date(ticket.created_at).toLocaleDateString() : '—'}
            </td>
            <td className="px-4 py-3.5">
              <button
                onClick={() => setSelectedTicket(ticket)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold text-brand-600 bg-brand-50 hover:bg-brand-100 border border-brand-200 transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5" /> Reply
              </button>
            </td>
          </tr>
        ))}
      </Table>

      {/* Ticket Reply Modal */}
      {selectedTicket && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-xl p-6 sm:p-7 shadow-2xl relative space-y-4 max-h-[90vh] overflow-y-auto border border-slate-200">
            <button
              onClick={() => setSelectedTicket(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-700"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <span className="text-[10px] uppercase font-bold text-brand-600 bg-brand-50 px-2.5 py-0.5 rounded-full border border-brand-200">
                Support Ticket
              </span>
              <h2 className="text-lg font-black text-slate-900 mt-2">{selectedTicket.subject}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                From: <strong className="text-slate-800">{selectedTicket.user_name}</strong> ({selectedTicket.user_email})
              </p>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
              {selectedTicket.message}
            </div>

            {selectedTicket.admin_notes && (
              <div className="bg-amber-50 p-4 rounded-2xl border border-amber-200">
                <p className="text-xs font-bold text-amber-800 mb-1">Previous Responses:</p>
                <p className="text-xs text-amber-900 whitespace-pre-wrap">{selectedTicket.admin_notes}</p>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-800">Admin Response</label>
              <textarea
                rows={3}
                className="input w-full text-xs p-3"
                placeholder="Type your official response..."
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                disabled={statusMutation.isPending}
                onClick={() => {
                  statusMutation.mutate({ id: selectedTicket.id, status: 'resolved' });
                  setSelectedTicket(null);
                }}
                className="text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-colors"
              >
                <CheckCircle className="w-3.5 h-3.5" /> Mark Resolved
              </button>
              <button
                disabled={!replyText.trim() || replyMutation.isPending}
                onClick={() => replyMutation.mutate({ id: selectedTicket.id, reply: replyText })}
                className="btn-primary text-xs flex items-center gap-1.5 font-bold"
              >
                <Send className="w-3.5 h-3.5" /> Send Reply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Tool Management Tab ──────────────────────────────────────────────────────

interface ToolItem {
  id: string;
  name: string;
  category: string;
  enabled: boolean;
  min_plan: string;
  maintenance_mode: boolean;
  description?: string;
}

function ToolsView() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const { data, isLoading } = useQuery<{ items: ToolItem[]; total: number }>({
    queryKey: ['admin', 'tools'],
    queryFn: async () => (await apiClient.get('/admin/tools')).data,
    refetchInterval: 3000,
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Partial<ToolItem> }) =>
      apiClient.patch(`/admin/tools/${id}`, updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'tools'] });
      toast.success('Tool configuration updated');
    },
    onError: () => toast.error('Failed to update tool'),
  });

  if (isLoading) return <Loading />;

  const filteredTools = (data?.items || []).filter((tool) => {
    const matchSearch =
      tool.name.toLowerCase().includes(search.toLowerCase()) ||
      tool.id.toLowerCase().includes(search.toLowerCase());
    const matchCategory = categoryFilter === 'all' || tool.category === categoryFilter;
    return matchSearch && matchCategory;
  });

  const categories = Array.from(new Set(data?.items.map((t) => t.category) || []));

  return (
    <div className="space-y-6">
      {/* Search & Category Filter */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search tools by name or id..."
            className="input w-full !pl-10 text-xs shadow-2xs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-1.5 w-full sm:w-auto overflow-x-auto no-scrollbar">
          <button
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all shrink-0 ${categoryFilter === 'all'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategoryFilter(c)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all shrink-0 ${categoryFilter === c
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Tools Table */}
      <Table headers={['Tool Name & ID', 'Category', 'Required Plan', 'Status', 'Maintenance Mode']}>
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
            <td className="px-4 py-3.5">
              <select
                aria-label="Minimum Plan Requirement"
                value={tool.min_plan}
                onChange={(e) => updateMutation.mutate({ id: tool.id, updates: { min_plan: e.target.value } })}
                className="bg-white border border-slate-200 text-slate-800 rounded-lg text-xs py-1 px-2.5 font-semibold focus:border-brand-500 shadow-2xs"
              >
                <option value="free">Free</option>
                <option value="student">Student</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </td>
            <td className="px-4 py-3.5">
              <button
                disabled={updateMutation.isPending}
                onClick={() => updateMutation.mutate({ id: tool.id, updates: { enabled: !tool.enabled } })}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all border ${tool.enabled
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                    : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                  }`}
              >
                {tool.enabled ? 'Active' : 'Disabled'}
              </button>
            </td>
            <td className="px-4 py-3.5">
              <button
                disabled={updateMutation.isPending}
                onClick={() =>
                  updateMutation.mutate({ id: tool.id, updates: { maintenance_mode: !tool.maintenance_mode } })
                }
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all border ${tool.maintenance_mode
                    ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                    : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                  }`}
              >
                {tool.maintenance_mode ? 'In Maintenance' : 'Normal'}
              </button>
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}

// ─── Security Center Tab ──────────────────────────────────────────────────────

interface SecurityOverview {
  active_sessions: number;
  total_ip_bans: number;
  recent_audit_events: number;
  system_status: string;
}

interface IPBanItem {
  ip_address: string;
  reason: string;
  banned_by: string;
  created_at: string | null;
}

interface ActiveSessionItem {
  id: string;
  user_id: string;
  email: string;
  username: string;
  role: string;
  ip_address: string;
  user_agent: string;
  created_at: string | null;
  expires_at: string | null;
}

function SecurityView() {
  const queryClient = useQueryClient();
  const [newIp, setNewIp] = useState('');
  const [banReason, setBanReason] = useState('');

  const overviewQuery = useQuery<SecurityOverview>({
    queryKey: ['admin', 'security-overview'],
    queryFn: async () => (await apiClient.get('/admin/security/overview')).data,
    refetchInterval: 3000,
  });

  const bansQuery = useQuery<IPBanItem[]>({
    queryKey: ['admin', 'ip-bans'],
    queryFn: async () => (await apiClient.get('/admin/security/ip-bans')).data,
    refetchInterval: 3000,
  });

  const sessionsQuery = useQuery<{ items: ActiveSessionItem[]; total: number }>({
    queryKey: ['admin', 'security-sessions'],
    queryFn: async () => (await apiClient.get('/admin/security/sessions')).data,
    refetchInterval: 3000,
  });

  const addBanMutation = useMutation({
    mutationFn: async ({ ip_address, reason }: { ip_address: string; reason: string }) =>
      apiClient.post('/admin/security/ip-bans', { ip_address, reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'ip-bans'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'security-overview'] });
      toast.success('IP blocked successfully');
      setNewIp('');
      setBanReason('');
    },
    onError: (err: any) => toast.error(err?.response?.data?.detail || 'Failed to ban IP'),
  });

  const removeBanMutation = useMutation({
    mutationFn: async (ip: string) => apiClient.delete(`/admin/security/ip-bans/${ip}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'ip-bans'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'security-overview'] });
      toast.success('IP unblocked');
    },
    onError: () => toast.error('Failed to unban IP'),
  });

  const revokeSessionMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/admin/security/sessions/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'security-sessions'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'security-overview'] });
      toast.success('Session terminated');
    },
    onError: () => toast.error('Failed to terminate session'),
  });

  if (overviewQuery.isLoading) return <Loading />;

  return (
    <div className="space-y-8">
      {/* Telemetry Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">Active Sessions</p>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
            {overviewQuery.data?.active_sessions ?? 0}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">Blocked IPs</p>
          <p className="text-2xl sm:text-3xl font-black text-rose-600 mt-2">
            {overviewQuery.data?.total_ip_bans ?? 0}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">24h Audit Events</p>
          <p className="text-2xl sm:text-3xl font-black text-brand-600 mt-2">
            {overviewQuery.data?.recent_audit_events ?? 0}
          </p>
        </div>
        <div className="bg-emerald-50 rounded-2xl p-5 border border-emerald-200/80 shadow-xs">
          <p className="text-xs text-emerald-800 font-bold uppercase tracking-wider">Defense Posture</p>
          <p className="text-2xl sm:text-3xl font-black text-emerald-700 uppercase mt-2">
            {overviewQuery.data?.system_status || 'Secure'}
          </p>
        </div>
      </div>

      {/* IP Blacklist Management */}
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <Ban className="w-4 h-4 text-rose-600" /> IP Blacklist & Threat Defense
          </h2>
          <p className="text-xs text-slate-500">Block malicious IP addresses from accessing API endpoints and tools.</p>
        </div>

        {/* Add Ban Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newIp.trim()) {
              addBanMutation.mutate({
                ip_address: newIp.trim(),
                reason: banReason.trim() || 'Suspicious request activity',
              });
            }
          }}
          className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row gap-3 items-center"
        >
          <input
            type="text"
            placeholder="IP Address (e.g., 192.168.1.100)"
            className="input w-full sm:w-64 text-xs font-mono"
            value={newIp}
            onChange={(e) => setNewIp(e.target.value)}
            required
          />
          <input
            type="text"
            placeholder="Reason for ban (optional)"
            className="input w-full sm:flex-1 text-xs"
            value={banReason}
            onChange={(e) => setBanReason(e.target.value)}
          />
          <button
            type="submit"
            disabled={addBanMutation.isPending}
            className="btn-primary !bg-rose-600 hover:!bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 w-full sm:w-auto"
          >
            <Plus className="w-3.5 h-3.5" /> Block IP
          </button>
        </form>

        {/* Banned IPs List */}
        <Table headers={['Banned IP', 'Reason', 'Banned By', 'Timestamp', 'Action']}>
          {bansQuery.data?.length === 0 ? (
            <tr>
              <td colSpan={5} className="text-center py-6 text-xs text-slate-500 font-medium">
                No IP addresses are currently blacklisted.
              </td>
            </tr>
          ) : (
            bansQuery.data?.map((ban) => (
              <tr key={ban.ip_address} className="hover:bg-slate-50/70 transition-colors">
                <td className="px-4 py-3.5 font-mono text-xs text-rose-700 font-bold">{ban.ip_address}</td>
                <td className="px-4 py-3.5 text-xs text-slate-700 font-medium">{ban.reason}</td>
                <td className="px-4 py-3.5 text-xs text-slate-500 font-medium">{ban.banned_by}</td>
                <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                  {ban.created_at ? new Date(ban.created_at).toLocaleString() : '—'}
                </td>
                <td className="px-4 py-3.5">
                  <button
                    disabled={removeBanMutation.isPending}
                    onClick={() => removeBanMutation.mutate(ban.ip_address)}
                    className="text-xs text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 font-bold flex items-center gap-1 py-1 px-2.5 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Unblock
                  </button>
                </td>
              </tr>
            ))
          )}
        </Table>
      </div>

      {/* Active User Sessions */}
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600" /> Active Authenticated Sessions
          </h2>
          <p className="text-xs text-slate-500">Inspect live connected sessions and terminate unauthorized access immediately.</p>
        </div>

        <Table headers={['User', 'Role', 'IP Address', 'Client / User Agent', 'Connected', 'Action']}>
          {sessionsQuery.data?.items.map((sess) => (
            <tr key={sess.id} className="hover:bg-slate-50/70 transition-colors">
              <td className="px-4 py-3.5">
                <p className="text-slate-900 font-bold text-xs">{sess.username}</p>
                <p className="text-[11px] text-slate-500 font-medium">{sess.email}</p>
              </td>
              <td className="px-4 py-3.5">
                <span className={`badge text-[10px] uppercase font-bold ${sess.role === 'admin' ? 'badge-warn' : 'badge-info'}`}>
                  {sess.role}
                </span>
              </td>
              <td className="px-4 py-3.5 font-mono text-xs text-slate-700 font-semibold">{sess.ip_address}</td>
              <td className="px-4 py-3.5 text-xs text-slate-500 max-w-xs truncate">{sess.user_agent}</td>
              <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                {sess.created_at ? new Date(sess.created_at).toLocaleString() : '—'}
              </td>
              <td className="px-4 py-3.5">
                <button
                  disabled={revokeSessionMutation.isPending}
                  onClick={() => revokeSessionMutation.mutate(sess.id)}
                  className="text-xs text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 font-bold py-1 px-3 rounded-lg transition-colors"
                >
                  Revoke
                </button>
              </td>
            </tr>
          ))}
        </Table>
      </div>
    </div>
  );
}

// ─── System Settings Tab ──────────────────────────────────────────────────────

interface SystemSettingsResponse {
  app_env: string;
  app_name: string;
  app_version: string;
  storage_provider: string;
  storage_path: string;
  storage_bucket: string | null;
  ai_provider: string;
  ai_model: string;
  ocr_provider: string;
  stt_provider: string;
  smtp_configured: boolean;
  max_upload_size_mb: number;
  maintenance_mode: boolean;
  banner_message: string;
}

function SystemSettingsView() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery<SystemSettingsResponse>({
    queryKey: ['admin', 'system-settings'],
    queryFn: async () => (await apiClient.get('/admin/system/settings')).data,
    refetchInterval: 3000,
  });

  const [maxUpload, setMaxUpload] = useState<number>(100);
  const [maintenance, setMaintenance] = useState<boolean>(false);
  const [banner, setBanner] = useState<string>('');

  React.useEffect(() => {
    if (data) {
      setMaxUpload(data.max_upload_size_mb);
      setMaintenance(data.maintenance_mode);
      setBanner(data.banner_message || '');
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: async () =>
      apiClient.patch('/admin/system/settings', {
        max_upload_size_mb: maxUpload,
        maintenance_mode: maintenance,
        banner_message: banner,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'system-settings'] });
      toast.success('System runtime settings saved');
    },
    onError: () => toast.error('Failed to update system settings'),
  });

  if (isLoading) return <Loading />;

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Infrastructure Card */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
          <Activity className="w-4 h-4 text-brand-600" /> Platform Infrastructure
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
            <span className="text-slate-500 font-medium block mb-1">Environment</span>
            <span className="text-slate-900 font-bold uppercase">{data?.app_env}</span>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
            <span className="text-slate-500 font-medium block mb-1">Storage Provider</span>
            <span className="text-slate-900 font-bold uppercase">{data?.storage_provider}</span>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
            <span className="text-slate-500 font-medium block mb-1">AI Engine</span>
            <span className="text-slate-900 font-bold">{data?.ai_model}</span>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
            <span className="text-slate-500 font-medium block mb-1">OCR Engine</span>
            <span className="text-slate-900 font-bold uppercase">{data?.ocr_provider}</span>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
            <span className="text-slate-500 font-medium block mb-1">Audio Engine</span>
            <span className="text-slate-900 font-bold uppercase">{data?.stt_provider}</span>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
            <span className="text-slate-500 font-medium block mb-1">SMTP Mail</span>
            <span className={`font-bold ${data?.smtp_configured ? 'text-emerald-700' : 'text-amber-700'}`}>
              {data?.smtp_configured ? 'Configured' : 'Offline / Mock'}
            </span>
          </div>
        </div>
      </div>

      {/* Runtime Configuration Controls */}
      <div className="bg-white rounded-2xl p-6 space-y-6 border border-slate-200/80 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
          Runtime Controls & File Limits
        </h2>

        {/* Max Upload Size */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
            Max File Upload Size (MB)
          </label>
          <p className="text-xs text-slate-500 mb-2">
            Caps the maximum single file payload users can upload across tools.
          </p>
          <input
            type="number"
            min={1}
            max={2048}
            className="input w-48 text-sm"
            value={maxUpload}
            onChange={(e) => setMaxUpload(parseInt(e.target.value) || 100)}
          />
        </div>

        {/* Maintenance Mode Toggle */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          <div>
            <label className="block text-xs font-bold text-slate-900">Maintenance Mode</label>
            <p className="text-xs text-slate-500">
              When enabled, warns users and disables document processing operations.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMaintenance(!maintenance)}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all border ${maintenance
                ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
              }`}
          >
            {maintenance ? 'Active' : 'Disabled'}
          </button>
        </div>

        {/* Global Announcement Banner */}
        <div className="pt-3 border-t border-slate-100">
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
            Global Announcement Banner
          </label>
          <p className="text-xs text-slate-500 mb-2">
            Displays a broadcast alert banner across the platform to all active visitors.
          </p>
          <textarea
            rows={2}
            className="input w-full text-xs p-3"
            placeholder="e.g., Scheduled server maintenance on Sunday at 02:00 UTC."
            value={banner}
            onChange={(e) => setBanner(e.target.value)}
          />
        </div>

        {/* Action Button */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
          <button
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            className="btn-primary text-xs font-bold flex items-center gap-1.5"
          >
            <CheckCircle className="w-3.5 h-3.5" /> Save Runtime Settings
          </button>
        </div>
      </div>
    </div>
  );
}
