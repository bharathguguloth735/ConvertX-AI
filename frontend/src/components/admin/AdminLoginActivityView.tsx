import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Lock,
  LogIn,
  RefreshCw,
  Search,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import apiClient from '@/api/client';
import { Loading, Table } from './AdminCommon';

export interface LoginAttemptItem {
  id: string;
  user_id?: string | null;
  identifier: string;
  matched_username?: string | null;
  matched_email?: string | null;
  matched_full_name?: string | null;
  matched_role?: string | null;
  matched_is_active?: boolean | null;
  auth_method: string;
  status: 'success' | 'failed' | 'locked' | string;
  failure_reason?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at?: string | null;
}

export interface LoginAttemptsResponse {
  summary: {
    total_attempts: number;
    success_count: number;
    failed_count: number;
    locked_count: number;
    attempts_24h: number;
    failed_24h: number;
    unique_failed_ips: number;
  };
  total: number;
  page: number;
  per_page: number;
  items: LoginAttemptItem[];
}

const FAILURE_REASON_LABELS: Record<string, string> = {
  invalid_password: 'Wrong password',
  unknown_account: 'Account does not exist',
  account_disabled: 'Account deactivated',
  account_locked: 'Locked out (brute-force protection)',
  too_many_failed_attempts_locked: 'Locked after too many failures',
  oauth_exchange_failed: 'OAuth handshake failed',
  invalid_user_info: 'OAuth missing email info',
};

const STATUS_FILTERS = [
  { id: 'all', label: 'All Events' },
  { id: 'success', label: 'Successful' },
  { id: 'failed', label: 'Failed Logins' },
  { id: 'locked', label: 'Locked Out' },
] as const;

function formatUserAgentSummary(ua?: string | null): string {
  if (!ua) return 'Unknown client';
  const lower = ua.toLowerCase();
  if (lower.includes('edg/')) return 'Microsoft Edge';
  if (lower.includes('chrome/')) return 'Chrome';
  if (lower.includes('firefox/')) return 'Firefox';
  if (lower.includes('safari/') && !lower.includes('chrome/')) return 'Safari';
  if (lower.includes('curl') || lower.includes('python') || lower.includes('httpx')) return 'API / Script Client';
  return ua.slice(0, 32);
}

export function LoginActivityView() {
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]['id']>('all');
  const [authMethod, setAuthMethod] = useState<'all' | 'password' | 'google' | 'facebook'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const perPage = 25;

  const { data, isLoading, isFetching, refetch } = useQuery<LoginAttemptsResponse>({
    queryKey: ['admin', 'login-attempts', statusFilter, authMethod, search, page],
    queryFn: async () => {
      const res = await apiClient.get('/admin/security/login-attempts', {
        params: {
          status: statusFilter,
          auth_method: authMethod,
          search: search.trim() || undefined,
          page,
          per_page: perPage,
        },
      });
      return res.data;
    },
    refetchInterval: 8000,
  });

  if (isLoading && !data) return <Loading />;

  const summary = data?.summary;
  const items = data?.items || [];
  const totalPages = Math.max(1, Math.ceil((data?.total || 0) / perPage));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <LogIn className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            Login Activity & Failed Login Attempts
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track who signed in successfully, who tried and failed to log in, unknown email probes, and brute-force account lockouts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh Logins
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800/90 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Total Login Attempts</span>
            <LogIn className="w-4 h-4 text-slate-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
            {summary?.total_attempts ?? 0}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {summary?.attempts_24h ?? 0} events in last 24h
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800/90 p-4 rounded-xl border border-emerald-200 dark:border-emerald-800/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <span>Successful Logins</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
            {summary?.success_count ?? 0}
          </p>
          <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80 mt-1">
            Verified password &amp; OAuth sign-ins
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800/90 p-4 rounded-xl border border-red-200 dark:border-red-800/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-red-700 dark:text-red-300">
            <span>Failed Login Attempts</span>
            <XCircle className="w-4 h-4 text-red-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
            {summary?.failed_count ?? 0}
          </p>
          <p className="text-xs text-red-600 dark:text-red-300/90 mt-1">
            {summary?.failed_24h ?? 0} failed / locked in 24h
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800/90 p-4 rounded-xl border border-amber-200 dark:border-amber-800/60 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-amber-700 dark:text-amber-300">
            <span>Lockouts &amp; Flagged IPs</span>
            <ShieldAlert className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">
            {summary?.locked_count ?? 0}
          </p>
          <p className="text-xs text-amber-700 dark:text-amber-300/90 mt-1">
            {summary?.unique_failed_ips ?? 0} unique IPs with failures
          </p>
        </div>
      </div>

      {/* Filters Toolbar */}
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
              placeholder="Search attempted email, username, IP, reason..."
              className="w-full min-h-[42px] h-[42px] pl-9 pr-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500/30"
            />
          </div>
          <select
            aria-label="Filter by authentication method"
            value={authMethod}
            onChange={(e) => {
              setAuthMethod(e.target.value as typeof authMethod);
              setPage(1);
            }}
            className="w-full sm:w-40 shrink-0 !min-h-[42px] h-[42px] pl-3 pr-8 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100"
          >
            <option value="all">All Methods</option>
            <option value="password">Password</option>
            <option value="google">Google OAuth</option>
            <option value="facebook">Facebook OAuth</option>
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
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                statusFilter === f.id
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Attempts Table */}
      <Table
        headers={[
          'Attempted Account',
          'Method',
          'Outcome',
          'Details / Failure Reason',
          'IP Address',
          'Client',
          'Time',
        ]}
      >
        {items.length === 0 ? (
          <tr>
            <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-400">
              No login events match your filters yet.
            </td>
          </tr>
        ) : (
          items.map((item) => {
            const reasonText =
              item.status === 'success'
                ? 'Authenticated successfully'
                : FAILURE_REASON_LABELS[item.failure_reason || ''] ||
                  item.failure_reason ||
                  'Authentication rejected';

            return (
              <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                <td className="px-4 py-3.5 align-middle max-w-[260px]">
                  <div className="font-medium text-sm text-slate-900 dark:text-white truncate">
                    {item.identifier}
                  </div>
                  {item.matched_username ? (
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Account: @{item.matched_username} ({item.matched_role || 'user'})
                    </div>
                  ) : (
                    <div className="text-xs text-rose-500 dark:text-rose-400">
                      No matching registered user
                    </div>
                  )}
                </td>
                <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium capitalize bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                    {item.auth_method}
                  </span>
                </td>
                <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                  {item.status === 'success' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                      <CheckCircle2 className="w-3 h-3" />
                      Success
                    </span>
                  )}
                  {item.status === 'failed' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
                      <XCircle className="w-3 h-3" />
                      Failed
                    </span>
                  )}
                  {item.status === 'locked' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                      <Lock className="w-3 h-3" />
                      Locked
                    </span>
                  )}
                </td>
                <td className="px-4 py-3.5 align-middle text-xs text-slate-700 dark:text-slate-300">
                  {reasonText}
                </td>
                <td className="px-4 py-3.5 align-middle font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {item.ip_address || 'Unknown'}
                </td>
                <td
                  className="px-4 py-3.5 align-middle text-xs text-slate-500 dark:text-slate-400 max-w-[160px] truncate whitespace-nowrap"
                  title={item.user_agent || undefined}
                >
                  {formatUserAgentSummary(item.user_agent)}
                </td>
                <td className="px-4 py-3.5 align-middle text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {item.created_at ? new Date(item.created_at).toLocaleString() : '—'}
                </td>
              </tr>
            );
          })
        )}
      </Table>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>
            Page {page} of {totalPages} ({data?.total ?? 0} events)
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
  );
}

export const AdminLoginActivityView = LoginActivityView;
