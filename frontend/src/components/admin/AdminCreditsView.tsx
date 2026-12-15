import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Coins,
  RefreshCw,
  RotateCcw,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { Loading, Table } from './AdminCommon';

export interface AdminUserCreditRow {
  id: string;
  email: string;
  username: string;
  full_name?: string | null;
  role: string;
  plan: string;
  plan_name: string;
  is_active: boolean;
  is_unlimited: boolean;
  credits_used: number;
  credits_limit: number;
  credits_remaining: number;
  usage_pct: number;
  status: 'unlimited' | 'exhausted' | 'near_limit' | 'healthy';
  last_login_at?: string | null;
  created_at?: string | null;
}

export interface AdminCreditActivityRow {
  id: string;
  user_id: string;
  username: string;
  email?: string | null;
  plan?: string | null;
  process: string;
  label: string;
  tool_id: string;
  credits: number;
  prompt_preview?: string;
  response_preview?: string;
  created_at?: string | null;
}

export interface AdminGuestTrialRow {
  sid: string;
  sid_preview: string;
  upload_used: boolean;
  questions_used: number;
  processes_completed: number;
  docs_count: number;
  exhausted: boolean;
  last_process?: string | null;
  updated_at?: string | null;
}

export interface AdminCreditsOverviewResponse {
  summary: {
    total_users: number;
    total_credits_consumed: number;
    users_using_credits: number;
    users_exhausted: number;
    users_near_limit: number;
    unlimited_users: number;
    total_ai_requests: number;
    ai_requests_24h: number;
    guest_trials_total: number;
    guest_trials_active: number;
    guest_trials_exhausted: number;
  };
  total: number;
  page: number;
  per_page: number;
  users: AdminUserCreditRow[];
  recent_activity: AdminCreditActivityRow[];
  guest_trials: AdminGuestTrialRow[];
  process_definitions: Record<string, { cost: number; label: string; tool_id?: string }>;
}

const PLAN_BADGE_STYLES: Record<string, string> = {
  free: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  student: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  pro: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  business: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300',
  enterprise: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
};

const STATUS_FILTERS = [
  { id: 'all', label: 'All Users' },
  { id: 'active_usage', label: 'Using Credits' },
  { id: 'near_limit', label: 'Near Limit' },
  { id: 'exhausted', label: 'Exhausted' },
  { id: 'unlimited', label: 'Unlimited' },
] as const;

export function CreditsView() {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<'users' | 'ledger' | 'guests'>('users');
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]['id']>('all');
  const [page, setPage] = useState(1);
  const perPage = 20;

  const { data, isLoading, isFetching, refetch } = useQuery<AdminCreditsOverviewResponse>({
    queryKey: ['admin', 'credits', search, planFilter, statusFilter, page],
    queryFn: async () => {
      const res = await apiClient.get('/admin/credits/overview', {
        params: {
          search: search.trim() || undefined,
          plan: planFilter !== 'all' ? planFilter : undefined,
          filter_status: statusFilter,
          page,
          per_page: perPage,
        },
      });
      return res.data;
    },
    refetchInterval: 10000,
  });

  const adjustCreditsMutation = useMutation({
    mutationFn: async ({
      userId,
      action,
      amount,
      reason,
    }: {
      userId: string;
      action: 'reset' | 'refund_credits';
      amount: number;
      reason: string;
    }) => {
      const res = await apiClient.patch(`/admin/credits/users/${userId}`, {
        action,
        amount,
        reason,
      });
      return res.data;
    },
    onSuccess: (_res, vars) => {
      toast.success(
        vars.action === 'reset'
          ? 'User AI credits reset to 0 used'
          : `Refunded ${vars.amount} AI credits`
      );
      qc.invalidateQueries({ queryKey: ['admin', 'credits'] });
    },
    onError: () => {
      toast.error('Failed to update user credits');
    },
  });

  if (isLoading && !data) return <Loading />;

  const summary = data?.summary;
  const users = data?.users || [];
  const recentActivity = data?.recent_activity || [];
  const guestTrials = data?.guest_trials || [];
  const processDefs = Object.entries(data?.process_definitions || {});
  const totalPages = Math.max(1, Math.ceil((data?.total || 0) / perPage));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Coins className="w-5 h-5 text-amber-500 shrink-0" />
            AI Credit System & Usage Tracker
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Monitor which registered users and guest sessions are consuming AI credits, remaining balances, and real-time credit ledger.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh Credits
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800/90 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Total Credits Consumed</span>
            <Coins className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
            {(summary?.total_credits_consumed ?? 0).toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {summary?.total_ai_requests ?? 0} AI runs · {summary?.ai_requests_24h ?? 0} in 24h
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800/90 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Active Credit Consumers</span>
            <UserCheck className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
            {summary?.users_using_credits ?? 0}
            <span className="text-sm font-normal text-slate-400 ml-1.5">
              / {summary?.total_users ?? 0}
            </span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {summary?.unlimited_users ?? 0} unlimited plan accounts
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800/90 p-4 rounded-xl border border-amber-200 dark:border-amber-800/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-amber-700 dark:text-amber-300">
            <span>Exhausted / Low Balance</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
            {(summary?.users_exhausted ?? 0) + (summary?.users_near_limit ?? 0)}
          </p>
          <p className="text-xs text-amber-700 dark:text-amber-300/90 mt-1">
            {summary?.users_exhausted ?? 0} exhausted · {summary?.users_near_limit ?? 0} near limit
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800/90 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Guest Trial Sessions</span>
            <Activity className="w-4 h-4 text-purple-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
            {summary?.guest_trials_total ?? 0}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {summary?.guest_trials_active ?? 0} active · {summary?.guest_trials_exhausted ?? 0} exhausted
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
        <button
          type="button"
          onClick={() => setSubTab('users')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${subTab === 'users'
            ? 'bg-red-600 text-white shadow-sm'
            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
        >
          <Users className="w-3.5 h-3.5" />
          User Credit Balances ({data?.total ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('ledger')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${subTab === 'ledger'
            ? 'bg-red-600 text-white shadow-sm'
            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
        >
          <Activity className="w-3.5 h-3.5" />
          Recent Credit Usage ({recentActivity.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('guests')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${subTab === 'guests'
            ? 'bg-red-600 text-white shadow-sm'
            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
        >
          Guest Trials ({guestTrials.length})
        </button>
      </div>

      {/* Panel 1: User Credit Balances */}
      {subTab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between bg-white dark:bg-slate-800/80 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
              <div className="relative w-full sm:flex-1 sm:min-w-[220px] sm:max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search user by name, email, username..."
                  className="w-full min-h-[42px] h-[42px] pl-9 pr-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500/30"
                />
              </div>
              <select
                aria-label="Filter by plan"
                value={planFilter}
                onChange={(e) => {
                  setPlanFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full sm:w-36 shrink-0 !min-h-[42px] h-[42px] pl-3 pr-8 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100"
              >
                <option value="all">All Plans</option>
                <option value="free">Free</option>
                <option value="student">Student</option>
                <option value="pro">Pro</option>
                <option value="business">Business</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(f.id);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${statusFilter === f.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <Table
            headers={[
              'User',
              'Plan',
              'Credits Used / Limit',
              'Remaining',
              'Status',
              'Last Login',
              'Actions',
            ]}
          >
            {users.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-400">
                  No users match your current credit filters.
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const barColor =
                  u.status === 'exhausted'
                    ? 'bg-red-500'
                    : u.status === 'near_limit'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500';
                return (
                  <tr key={u.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="px-4 py-3.5 align-middle max-w-[205px]">
                      <div className="font-semibold text-slate-900 dark:text-white text-sm truncate">
                        {u.full_name || u.username}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate" title={`@${u.username} · ${u.email}`}>
                        @{u.username} · {u.email}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize whitespace-nowrap ${PLAN_BADGE_STYLES[u.plan] || PLAN_BADGE_STYLES.free
                            }`}
                        >
                          {u.plan_name}
                        </span>
                        {u.role === 'admin' && (
                          <span className="text-[10px] font-bold uppercase text-red-600 dark:text-red-400">
                            Admin
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle min-w-[125px] max-w-[155px]">
                      <div className="flex items-baseline justify-between gap-2 text-xs mb-1.5 whitespace-nowrap">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                          {u.credits_used.toLocaleString()}
                          {!u.is_unlimited && (
                            <span className="font-normal text-slate-400 dark:text-slate-500 ml-1">
                              / {u.credits_limit.toLocaleString()}
                            </span>
                          )}
                        </span>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                          {u.is_unlimited ? '∞' : `${Math.round(u.usage_pct)}%`}
                        </span>
                      </div>
                      {!u.is_unlimited && (
                        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${barColor}`}
                            style={{ width: `${Math.min(100, u.usage_pct)}%` }}
                          />
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-middle whitespace-nowrap font-semibold text-sm text-slate-800 dark:text-slate-200">
                      {u.is_unlimited ? 'Unlimited' : u.credits_remaining.toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                      {u.status === 'unlimited' && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300 whitespace-nowrap">
                          Unlimited
                        </span>
                      )}
                      {u.status === 'healthy' && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 whitespace-nowrap">
                          Active
                        </span>
                      )}
                      {u.status === 'near_limit' && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 whitespace-nowrap">
                          Low ({u.credits_remaining})
                        </span>
                      )}
                      {u.status === 'exhausted' && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300 whitespace-nowrap">
                          Exhausted
                        </span>
                      )}
                    </td>
                    <td
                      className="px-4 py-3.5 align-middle text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap"
                      title={u.last_login_at ? new Date(u.last_login_at).toLocaleString() : 'Never'}
                    >
                      {u.last_login_at
                        ? new Date(u.last_login_at).toLocaleString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        })
                        : 'Never'}
                    </td>
                    <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={
                            adjustCreditsMutation.isPending ||
                            u.is_unlimited ||
                            u.credits_used <= 0
                          }
                          onClick={() =>
                            adjustCreditsMutation.mutate({
                              userId: u.id,
                              action: 'refund_credits',
                              amount: 10,
                              reason: 'Admin +10 credit top-up',
                            })
                          }
                          className="inline-flex items-center whitespace-nowrap px-2 py-1 text-[11px] font-semibold rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                          title="Refund 10 used credits"
                        >
                          +10 Cr
                        </button>
                        <button
                          type="button"
                          disabled={
                            adjustCreditsMutation.isPending ||
                            u.is_unlimited ||
                            u.credits_used <= 0
                          }
                          onClick={() =>
                            adjustCreditsMutation.mutate({
                              userId: u.id,
                              action: 'reset',
                              amount: 0,
                              reason: 'Admin full credit reset',
                            })
                          }
                          className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                          title="Reset AI credits used to 0"
                        >
                          <RotateCcw className="w-3 h-3 shrink-0" />
                          <span>Reset</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </Table>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>
                Page {page} of {totalPages} ({data?.total ?? 0} users)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Panel 2: Recent Credit Activity Ledger */}
      {subTab === 'ledger' && (
        <Table headers={['User', 'AI Process', 'Credits', 'Context / Prompt', 'Timestamp']}>
          {recentActivity.length === 0 ? (
            <tr>
              <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-400">
                No AI credit transactions recorded yet.
              </td>
            </tr>
          ) : (
            recentActivity.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                <td className="px-4 py-3.5 align-middle">
                  <div className="font-medium text-slate-900 dark:text-white text-sm">
                    @{item.username}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {item.email || item.user_id}
                  </div>
                </td>
                <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                  <span className="font-medium text-slate-800 dark:text-slate-200 text-xs">
                    {item.label}
                  </span>
                  <div className="text-[11px] text-slate-400 font-mono">{item.process}</div>
                </td>
                <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                    -{item.credits} cr
                  </span>
                </td>
                <td className="px-4 py-3.5 align-middle max-w-xs truncate text-xs text-slate-600 dark:text-slate-300">
                  {item.prompt_preview || '—'}
                </td>
                <td className="px-4 py-3.5 align-middle text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {item.created_at ? new Date(item.created_at).toLocaleString() : '—'}
                </td>
              </tr>
            ))
          )}
        </Table>
      )}

      {/* Panel 3: Anonymous Guest AI Trials */}
      {subTab === 'guests' && (
        <Table
          headers={[
            'Guest Session',
            'Upload Used',
            'Q&A Asked',
            'Processes Done',
            'Last Process',
            'Status',
            'Updated',
          ]}
        >
          {guestTrials.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-400">
                No guest AI trial sessions recorded yet.
              </td>
            </tr>
          ) : (
            guestTrials.map((g) => (
              <tr key={g.sid} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                <td className="px-4 py-3.5 align-middle font-mono text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap" title={g.sid}>
                  {g.sid_preview}
                </td>
                <td className="px-4 py-3.5 align-middle text-xs whitespace-nowrap">
                  {g.upload_used ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Yes</span>
                  ) : (
                    <span className="text-slate-400">No</span>
                  )}
                </td>
                <td className="px-4 py-3.5 align-middle text-xs font-medium whitespace-nowrap">{g.questions_used}</td>
                <td className="px-4 py-3.5 align-middle text-xs font-medium whitespace-nowrap">{g.processes_completed}</td>
                <td className="px-4 py-3.5 align-middle text-xs text-slate-600 dark:text-slate-300 font-mono whitespace-nowrap">
                  {g.last_process || '—'}
                </td>
                <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${g.exhausted
                      ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                      : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                      }`}
                  >
                    {g.exhausted ? 'Trial Exhausted' : 'Active Trial'}
                  </span>
                </td>
                <td className="px-4 py-3.5 align-middle text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {g.updated_at ? new Date(g.updated_at).toLocaleString() : '—'}
                </td>
              </tr>
            ))
          )}
        </Table>
      )}

      {/* Credit Cost Schedule Reference */}
      {processDefs.length > 0 && (
        <div className="bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
            Credit Cost per AI Process
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {processDefs.map(([key, def]) => (
              <div
                key={key}
                className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-100 dark:border-slate-700/80 text-xs"
              >
                <span className="text-slate-700 dark:text-slate-200 font-medium truncate pr-2">
                  {def.label}
                </span>
                <span className="shrink-0 font-bold text-amber-600 dark:text-amber-400">
                  {def.cost} cr
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export const AdminCreditsView = CreditsView;
