import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle,
  Check,
  Copy,
  ChevronDown,
  Inbox,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { sanitizeEmailStatusMessage } from '@/utils/formatters';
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

const STATUS_CONFIG: Record<
  string,
  { label: string; badge: string; dot: string; ring: string }
> = {
  open: {
    label: 'Open',
    badge: 'bg-blue-50 text-blue-700 border-blue-200/80 hover:bg-blue-100/70',
    dot: 'bg-blue-500',
    ring: 'focus-within:ring-2 focus-within:ring-blue-500/30',
  },
  in_progress: {
    label: 'In Progress',
    badge: 'bg-amber-50 text-amber-700 border-amber-200/80 hover:bg-amber-100/70',
    dot: 'bg-amber-500 animate-pulse',
    ring: 'focus-within:ring-2 focus-within:ring-amber-500/30',
  },
  resolved: {
    label: 'Resolved',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100/70',
    dot: 'bg-emerald-500',
    ring: 'focus-within:ring-2 focus-within:ring-emerald-500/30',
  },
  closed: {
    label: 'Closed',
    badge: 'bg-slate-100 text-slate-700 border-slate-200/80 hover:bg-slate-200/60',
    dot: 'bg-slate-400',
    ring: 'focus-within:ring-2 focus-within:ring-slate-400/30',
  },
};

const PRIORITY_CONFIG: Record<string, { label: string; badge: string }> = {
  urgent: { label: 'Urgent', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
  high: { label: 'High', badge: 'bg-orange-50 text-orange-700 border-orange-200' },
  medium: { label: 'Medium', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  low: { label: 'Low', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
};

/**
 * Interactive Status Pill Dropdown
 * Renders a color-coded status badge with a single chevron and a transparent native <select>
 * for maximum accessibility, zero-clipping, and native mobile/desktop support.
 */
function TicketStatusBadge({
  status,
  onChange,
  disabled,
}: {
  status: string;
  onChange: (newStatus: string) => void;
  disabled?: boolean;
}) {
  const normalized = (status || 'open').toLowerCase();
  const config = STATUS_CONFIG[normalized] || STATUS_CONFIG.open;

  return (
    <div
      className={`relative inline-flex items-center min-w-[134px] rounded-xl transition-all ${config.ring}`}
      title="Click to change ticket status"
    >
      <div
        className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all shadow-2xs select-none ${config.badge} ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`w-2 h-2 rounded-full shrink-0 ${config.dot}`} />
          <span className="truncate">{config.label}</span>
        </div>
        <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-60 pointer-events-none" />
      </div>

      <select
        aria-label="Change ticket status"
        value={normalized}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-xs"
      >
        <option value="open">Open</option>
        <option value="in_progress">In Progress</option>
        <option value="resolved">Resolved</option>
        <option value="closed">Closed</option>
      </select>
    </div>
  );
}

export function TicketsView() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('active');
  const [search, setSearch] = useState('');
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyStatus, setReplyStatus] = useState<string>('in_progress');
  const [notifyUser, setNotifyUser] = useState<boolean>(true);
  const [copiedTicketId, setCopiedTicketId] = useState<string | null>(null);

  const { data, isLoading, isFetching, refetch } = useQuery<{ items: Ticket[]; total: number }>({
    queryKey: ['admin', 'tickets', statusFilter, search],
    queryFn: async () => {
      const params: any = {};
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.search = search.trim();
      return (await apiClient.get('/admin/tickets', { params })).data;
    },
  });

  const replyMutation = useMutation({
    mutationFn: async ({
      id,
      reply,
      status,
      notify_user = true,
    }: {
      id: string;
      reply: string;
      status?: string;
      notify_user?: boolean;
    }) => apiClient.post(`/admin/tickets/${id}/reply`, { reply, status, notify_user }),
    onSuccess: (res, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'tickets'] });
      const emailSent = res?.data?.email_sent;
      const emailError = res?.data?.email_error;
      if (variables.notify_user !== false && emailSent === false) {
        toast.error(
          `Reply saved for #${variables.id}. ${sanitizeEmailStatusMessage(emailError)}`
        );
      } else if (emailSent) {
        toast.success(`Email sent successfully to receiver & Ticket #${variables.id} updated`);
      } else if (variables.status === 'closed') {
        toast.success(`Reply sent and Ticket #${variables.id} closed`);
      } else {
        toast.success(`Reply sent and Ticket #${variables.id} updated`);
      }
      setReplyText('');
      setSelectedTicket(null);
    },
    onError: () => toast.error('Failed to submit reply'),
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      apiClient.patch(`/admin/tickets/${id}/status`, { status, notify_user: true }),
    onSuccess: (res, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'tickets'] });
      const emailSent = res?.data?.email_sent;
      const emailError = res?.data?.email_error;
      if (emailSent === false && emailError) {
        toast.error(`Ticket #${variables.id} updated. ${sanitizeEmailStatusMessage(emailError)}`);
      } else if (emailSent) {
        toast.success(`Ticket #${variables.id} updated & email sent successfully to receiver`);
      } else if (variables.status === 'closed') {
        toast.success(`Ticket #${variables.id} closed and archived`);
      } else {
        toast.success(`Ticket #${variables.id} status updated to ${variables.status.replace('_', ' ')}`);
      }
    },
    onError: () => toast.error('Failed to update ticket status'),
  });

  if (isLoading) return <Loading />;

  const items = data?.items || [];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Controls & Filter Bar */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative w-full lg:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search tickets by ID (#CNAI-...), email, subject..."
            className="input w-full !pl-10 !pr-8 text-xs shadow-2xs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 w-full sm:w-auto shrink-0">
          <div className="flex gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200/80 shrink-0">
            {[
              { id: 'active', label: 'Active Tickets' },
              { id: 'open', label: 'Open' },
              { id: 'in_progress', label: 'In Progress' },
              { id: 'resolved', label: 'Resolved' },
              { id: 'closed', label: 'Closed' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => refetch()}
            disabled={isFetching}
            title="Refresh tickets"
            className="p-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin text-brand-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Tickets Table */}
      <Table headers={['Ticket ID', 'Customer', 'Subject & Message', 'Priority', 'Status', 'Submitted', 'Actions']}>
        {items.length === 0 ? (
          <tr>
            <td colSpan={7} className="py-14 text-center">
              <div className="flex flex-col items-center justify-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-center text-slate-400">
                  <Inbox className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-slate-800">No support tickets found</p>
                <p className="text-xs text-slate-500 max-w-sm">
                  {search
                    ? `No tickets match "${search}". Try adjusting your keywords or clearing the search.`
                    : statusFilter === 'active'
                    ? 'All customer support tickets are currently resolved or closed!'
                    : `There are currently no tickets marked as "${statusFilter.replace('_', ' ')}".`}
                </p>
                {(search || statusFilter !== 'active') && (
                  <button
                    onClick={() => {
                      setSearch('');
                      setStatusFilter('active');
                    }}
                    className="text-xs font-bold text-brand-600 hover:underline pt-1 cursor-pointer"
                  >
                    Reset to active tickets
                  </button>
                )}
              </div>
            </td>
          </tr>
        ) : (
          items.map((ticket) => (
            <tr key={ticket.id} className="hover:bg-slate-50/70 transition-colors">
              {/* Ticket ID */}
              <td className="px-4 py-3.5 whitespace-nowrap min-w-[165px]">
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <span className="font-mono text-xs font-bold text-brand-700 bg-brand-50 border border-brand-200/80 px-2.5 py-1 rounded-lg shadow-2xs whitespace-nowrap shrink-0">
                    #{ticket.id}
                  </span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(ticket.id);
                      setCopiedTicketId(ticket.id);
                      setTimeout(() => setCopiedTicketId(null), 2000);
                    }}
                    title="Copy Ticket ID"
                    className="text-slate-400 hover:text-brand-600 transition-colors p-1 rounded hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    {copiedTicketId === ticket.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>
                </div>
              </td>

              {/* Customer */}
              <td className="px-4 py-3.5 whitespace-nowrap min-w-[160px]">
                <p className="text-slate-900 font-bold text-xs">{ticket.user_name || 'Anonymous'}</p>
                <p className="text-[11px] text-slate-500 font-medium truncate max-w-[180px]">{ticket.user_email}</p>
              </td>

              {/* Subject & Message Snippet */}
              <td className="px-4 py-3.5 min-w-[240px] max-w-sm">
                <p className="text-xs text-slate-900 font-bold line-clamp-1">{ticket.subject}</p>
                <p className="text-[11px] text-slate-500 line-clamp-1">{ticket.message}</p>
              </td>

              {/* Priority */}
              <td className="px-4 py-3.5 whitespace-nowrap w-24">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border shadow-2xs ${
                    (PRIORITY_CONFIG[ticket.priority?.toLowerCase()] || PRIORITY_CONFIG.low).badge
                  }`}
                >
                  {ticket.priority || 'Normal'}
                </span>
              </td>

              {/* Status — Dedicated, Non-Clipping Interactive Pill */}
              <td className="px-4 py-3.5 whitespace-nowrap min-w-[146px]">
                <TicketStatusBadge
                  status={ticket.status}
                  onChange={(newStatus) => statusMutation.mutate({ id: ticket.id, status: newStatus })}
                  disabled={statusMutation.isPending}
                />
              </td>

              {/* Submitted Date */}
              <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-500 font-medium w-28">
                {ticket.created_at ? new Date(ticket.created_at).toLocaleDateString() : '—'}
              </td>

              {/* Actions */}
              <td className="px-4 py-3.5 whitespace-nowrap text-right">
                <button
                  onClick={() => {
                    setSelectedTicket(ticket);
                    setReplyStatus(ticket.status === 'open' ? 'in_progress' : ticket.status);
                    setNotifyUser(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-brand-600 bg-brand-50 hover:bg-brand-100/80 border border-brand-200 transition-colors cursor-pointer shadow-2xs"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> Review / Reply
                </button>
              </td>
            </tr>
          ))
        )}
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
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] uppercase font-bold text-brand-600 bg-brand-50 px-2.5 py-0.5 rounded-full border border-brand-200">
                  Support Ticket
                </span>
                <span className="font-mono text-xs font-bold text-brand-700 bg-brand-50 px-2.5 py-0.5 rounded-md border border-brand-200 inline-flex items-center gap-1">
                  #{selectedTicket.id}
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(selectedTicket.id);
                      toast.success(`Copied #${selectedTicket.id}`);
                    }}
                    className="hover:text-brand-900 p-0.5"
                    title="Copy Ticket ID"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </span>
                <span
                  className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-md border ${
                    (PRIORITY_CONFIG[selectedTicket.priority?.toLowerCase()] || PRIORITY_CONFIG.low).badge
                  }`}
                >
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

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800">Admin Response</label>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 text-xs font-medium">Set Status:</span>
                  <TicketStatusBadge
                    status={replyStatus}
                    onChange={(newStatus) => setReplyStatus(newStatus)}
                  />
                </div>
              </div>
              <textarea
                rows={4}
                className="input w-full text-xs p-3.5 rounded-xl border border-slate-200"
                placeholder="Type your official resolution response to the customer..."
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
              />
              {selectedTicket.user_email && (
                <label className="flex items-center gap-2 pt-1 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={notifyUser}
                    onChange={(e) => setNotifyUser(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span>
                    Email update directly to receiver (<strong>{selectedTicket.user_email}</strong>)
                  </span>
                </label>
              )}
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
                onClick={() =>
                  replyMutation.mutate({
                    id: selectedTicket.id,
                    reply: replyText,
                    status: replyStatus,
                    notify_user: notifyUser,
                  })
                }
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
