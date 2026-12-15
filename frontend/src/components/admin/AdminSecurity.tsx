import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { Loading, Table } from './AdminCommon';

export interface SecurityOverview {
  active_sessions: number;
  total_ip_bans: number;
  recent_audit_events: number;
  system_status: string;
}

export interface IPBanItem {
  ip_address: string;
  reason: string;
  banned_by: string;
  created_at: string | null;
}

export interface ActiveSessionItem {
  id: string;
  user_id: string;
  email: string;
  username: string;
  role: string;
  plan?: string;
  ip_address: string;
  user_agent: string;
  created_at: string | null;
  expires_at: string | null;
  session_unlimited?: boolean;
  session_timeout_label?: string;
}

export function SecurityView() {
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

        <Table headers={['User', 'Role', 'IP Address', 'Client / User Agent', 'Connected', 'Session Expiry', 'Action']}>
          {sessionsQuery.data?.items.map((sess) => {
            const isUnlimited = Boolean(sess.session_unlimited || sess.role === 'admin' || !sess.expires_at);
            return (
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
              <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                {isUnlimited ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Unlimited (Never Expires)
                  </span>
                ) : (
                  <div>
                    <span className="font-semibold text-slate-700 block">
                      {new Date(sess.expires_at!).toLocaleString()}
                    </span>
                    <span className="text-[10px] font-medium text-slate-400 uppercase">
                      {sess.plan ? `${sess.plan} · ` : ''}{sess.session_timeout_label || 'Timed'}
                    </span>
                  </div>
                )}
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
            );
          })}
        </Table>
      </div>
    </div>
  );
}

export function LogsView() {
  const { data, isLoading } = useQuery<any>({
    queryKey: ['admin', 'logs'],
    queryFn: async () => (await apiClient.get('/admin/logs')).data,
    refetchInterval: 3000,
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
