import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle,
  Copy,
  MessageSquare,
  Search,
  Send,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { Loading, Table } from './AdminCommon';

export interface Ticket {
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

export function TicketsView() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyStatus, setReplyStatus] = useState<string>('in_progress');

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
    mutationFn: async ({ id, reply, status }: { id: string; reply: string; status?: string }) =>
      apiClient.post(`/admin/tickets/${id}/reply`, { reply, status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'tickets'] });
      toast.success('Admin reply sent to user and ticket updated');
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
            placeholder="Search tickets by ID (#DF-...), email, subject..."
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
      <Table headers={['Ticket ID', 'Customer', 'Subject & Message', 'Priority', 'Status', 'Submitted', 'Actions']}>
        {data?.items.map((ticket) => (
          <tr key={ticket.id} className="hover:bg-slate-50/70 transition-colors">
            <td className="px-4 py-3.5 whitespace-nowrap">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg">
                  #{ticket.id}
                </span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(ticket.id);
                    toast.success(`Copied Ticket #${ticket.id}`);
                  }}
                  title="Copy Ticket ID"
                  className="text-slate-400 hover:text-blue-600 transition-colors p-1 rounded hover:bg-slate-100 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            </td>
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
                className={`badge text-[10px] uppercase font-bold ${ticket.priority === 'high' || ticket.priority === 'urgent'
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
                onClick={() => {
                  setSelectedTicket(ticket);
                  setReplyStatus(ticket.status === 'open' ? 'in_progress' : ticket.status);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold text-brand-600 bg-brand-50 hover:bg-brand-100 border border-brand-200 transition-colors cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" /> Review / Reply
              </button>
            </td>
          </tr>
        ))}
      </Table>

      {/* Ticket Reply & Verification Modal */}
      {selectedTicket && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-xl p-6 sm:p-7 shadow-2xl relative space-y-4 max-h-[90vh] overflow-y-auto border border-slate-200">
            <button
              onClick={() => setSelectedTicket(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-bold text-brand-600 bg-brand-50 px-2.5 py-0.5 rounded-full border border-brand-200">
                  Support Ticket
                </span>
                <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-md border border-blue-200 inline-flex items-center gap-1">
                  #{selectedTicket.id}
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(selectedTicket.id);
                      toast.success(`Copied #${selectedTicket.id}`);
                    }}
                    className="hover:text-blue-900 p-0.5"
                    title="Copy Ticket ID"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </span>
                <span className="text-xs uppercase font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                  Priority: {selectedTicket.priority}
                </span>
              </div>
              <h2 className="text-lg font-black text-slate-900">{selectedTicket.subject}</h2>
              <p className="text-xs text-slate-500">
                Submitter: <strong className="text-slate-800">{selectedTicket.user_name}</strong> ({selectedTicket.user_email}) •{' '}
                <span>{selectedTicket.created_at ? new Date(selectedTicket.created_at).toLocaleString() : 'Recent'}</span>
              </p>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
              {selectedTicket.message}
            </div>

            {selectedTicket.admin_notes && (
              <div className="bg-amber-50 p-4 rounded-2xl border border-amber-200">
                <p className="text-xs font-bold text-amber-800 mb-1">Previous Internal / Public Notes:</p>
                <p className="text-xs text-amber-900 whitespace-pre-wrap">{selectedTicket.admin_notes}</p>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800">Admin Response</label>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-500 font-medium">Update Status to:</span>
                  <select
                    value={replyStatus}
                    onChange={(e) => setReplyStatus(e.target.value)}
                    className="bg-white border border-slate-200 text-slate-800 rounded-lg text-xs py-0.5 px-2 font-semibold"
                  >
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                    <option value="open">Open</option>
                  </select>
                </div>
              </div>
              <textarea
                rows={3}
                className="input w-full text-xs p-3"
                placeholder="Type your official resolution response to the customer..."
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
                className="text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <CheckCircle className="w-3.5 h-3.5" /> Quick Resolve
              </button>
              <button
                disabled={!replyText.trim() || replyMutation.isPending}
                onClick={() => replyMutation.mutate({ id: selectedTicket.id, reply: replyText, status: replyStatus })}
                className="btn-primary text-xs flex items-center gap-1.5 font-bold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Send Reply & Update
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
