import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, History, Send, X } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { User } from '@/types';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import { formatBytes, Loading, Table } from './AdminCommon';

export function UsersView({ onInspectHistory }: { onInspectHistory?: (userId: string) => void } = {}) {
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
          <td className="px-3 lg:px-4 py-3.5">
            <p className="text-slate-900 font-bold text-sm">{u.full_name || u.username}</p>
            <p className="text-xs text-slate-500 font-medium">{u.email}</p>
          </td>
          <td className="px-3 lg:px-4 py-3.5 whitespace-nowrap min-w-[125px]">
            <select
              aria-label="Subscription plan"
              value={u.plan}
              onChange={e => change.mutate({ id: u.id, plan: e.target.value })}
              className="bg-white border border-slate-200 text-slate-800 rounded-xl text-xs py-1.5 pl-3 pr-8 font-semibold focus:border-brand-500 shadow-2xs appearance-none cursor-pointer w-full max-w-[125px]"
            >
              <option value="free">Free</option>
              <option value="student">Student</option>
              <option value="pro">Pro</option>
              <option value="business">Business</option>
              <option value="enterprise">Enterprise</option>
            </select>
          </td>
          <td className="px-3 lg:px-4 py-3.5 font-medium text-slate-700 text-xs whitespace-nowrap">
            {formatBytes(u.storage_used_bytes)}
          </td>
          <td className="px-3 lg:px-4 py-3.5 whitespace-nowrap">
            <span className={`badge ${u.is_active ? 'badge-success' : 'badge-error'}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${u.is_active ? 'bg-emerald-500' : 'bg-red-500'}`} />
              <span>{u.is_active ? 'Active' : 'Disabled'}</span>
            </span>
          </td>
          <td className="px-3 lg:px-4 py-3.5 whitespace-nowrap text-right">
            <div className="inline-flex items-center gap-2 justify-end">
              {onInspectHistory && (
                <button
                  type="button"
                  onClick={() => onInspectHistory(u.id)}
                  className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>History</span>
                </button>
              )}
              <button
                disabled={change.isPending}
                onClick={() => change.mutate({ id: u.id, active: !u.is_active })}
                className={`text-xs font-semibold px-3 py-1 rounded-lg border transition-colors cursor-pointer ${u.is_active
                    ? 'text-rose-600 bg-rose-50 border-rose-200 hover:bg-rose-100'
                    : 'text-emerald-600 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                  }`}
              >
                {u.is_active ? 'Disable' : 'Enable'}
              </button>
            </div>
          </td>
        </tr>
      ))}
    </Table>
  );
}

export function StudentsView() {
  const client = useQueryClient();
  const [rejectTarget, setRejectTarget] = useState<{
    id: string;
    studentName: string;
    collegeName: string;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('Unclear ID document or unverified credentials');

  const { data, isLoading } = useQuery<{ items: any[]; total: number }>({
    queryKey: ['admin', 'student-verifications'],
    queryFn: async () => (await apiClient.get('/admin/student-verifications')).data,
    refetchInterval: 3000,
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ id, action, reason }: { id: string; action: string; reason?: string }) =>
      apiClient.post(`/admin/student-verifications/${id}/review`, { action, reason }),
    onSuccess: (_res, variables) => {
      client.setQueryData<{ items: any[]; total: number }>(['admin', 'student-verifications'], (prev) => {
        if (!prev) return prev;
        if (variables.action === 'reject') {
          const nextItems = prev.items.filter((item) => item.id !== variables.id);
          return {
            items: nextItems,
            total: Math.max(0, (prev.total ?? nextItems.length) - (prev.items.length - nextItems.length)),
          };
        }
        return {
          ...prev,
          items: prev.items.map((item) =>
            item.id === variables.id ? { ...item, status: 'approved', rejection_reason: null } : item
          ),
        };
      });
      client.invalidateQueries({ queryKey: ['admin', 'student-verifications'] });
      client.invalidateQueries({ queryKey: ['admin', 'users'] });
      setRejectTarget(null);
      toast.success(
        variables.action === 'reject'
          ? 'Application rejected and message sent to student'
          : 'Student verification approved and student notified'
      );
    },
    onError: (err: any) => toast.error(err.response?.data?.detail || 'Failed to update verification'),
  });

  if (isLoading) return <Loading />;

  const visibleItems = (data?.items ?? []).filter((s) => s.status !== 'rejected');
  const displayTotal = Math.max(0, (data?.total ?? visibleItems.length) - ((data?.items?.length ?? 0) - visibleItems.length));

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center text-xs text-slate-500 font-semibold px-1">
        <p>Total Student Applications: <span className="text-slate-900 font-bold">{displayTotal}</span></p>
      </div>

      {rejectTarget && (
        <div
          role="region"
          aria-label="Reject Student Application"
          className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 space-y-3 shadow-xs"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-rose-900">
                Reject Application &amp; Send Message to {rejectTarget.studentName}
              </h4>
              <p className="text-xs text-rose-700 mt-0.5">
                {rejectTarget.collegeName} — This rejection message will be sent directly to the student&apos;s notifications and email, and the application will be removed from this list.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              aria-label="Cancel rejection"
              className="p-1 text-rose-500 hover:text-rose-800 rounded-lg hover:bg-rose-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              'Unclear ID document or blurry text — please upload a sharp front photo.',
              'Student name or Roll Number on ID card does not match submission details.',
              'Student ID appears expired or invalid — upload current academic year ID.',
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setRejectReason(preset)}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>

          <textarea
            rows={2}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Enter the rejection reason to send to the student..."
            aria-label="Rejection message for student"
            className="w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
          />

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={reviewMutation.isPending || !rejectReason.trim()}
              onClick={() =>
                reviewMutation.mutate({
                  id: rejectTarget.id,
                  action: 'reject',
                  reason: rejectReason.trim(),
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Confirm Reject &amp; Notify Student</span>
            </button>
          </div>
        </div>
      )}

      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-xs text-slate-500 font-medium">
          No pending or active student applications to review.
        </div>
      ) : (
        <Table headers={['Student Name', 'College & Roll No', 'AI Verification Score', 'Status', 'ID Document', 'Actions']}>
          {visibleItems.map((s) => (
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
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:text-brand-700 hover:underline"
                >
                  <span>View ID</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </td>
              <td className="px-4 py-3.5 whitespace-nowrap text-right">
                {s.status === 'pending_review' ? (
                  <div className="inline-flex items-center gap-1.5 justify-end">
                    <button
                      type="button"
                      disabled={reviewMutation.isPending}
                      onClick={() => reviewMutation.mutate({ id: s.id, action: 'approve' })}
                      className="btn-primary text-xs py-1 px-3 !bg-emerald-600 hover:!bg-emerald-500 text-white rounded-lg shadow-2xs font-semibold"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={reviewMutation.isPending}
                      onClick={() => {
                        setRejectTarget({
                          id: s.id,
                          studentName: s.student_name,
                          collegeName: s.college_name,
                        });
                        setRejectReason('Unclear ID document or unverified credentials');
                      }}
                      className="text-xs py-1 px-3 text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg font-semibold transition-colors cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                ) : s.status === 'approved' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approved</span>
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-rose-600">Rejected</span>
                )}
              </td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
