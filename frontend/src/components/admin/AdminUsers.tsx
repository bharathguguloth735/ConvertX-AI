import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { User } from '@/types';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import { formatBytes, Loading, Table } from './AdminCommon';

export function UsersView() {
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
    onError: () => toast.error('Could not update user'),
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

export function StudentsView() {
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

      <Table headers={['Student Name', 'College & Roll No', 'AI Verification Score', 'Status', 'ID Document', 'Actions']}>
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
