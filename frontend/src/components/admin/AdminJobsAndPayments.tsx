import { useState, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, RotateCcw, FileText, Search, Filter } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { Loading, Table } from './AdminCommon';
import {
  AdminRefundModal,
  AdminRefundDetailsModal,
  PaymentTransactionItem,
} from './AdminRefundModal';

export function JobsView() {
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

export function PaymentsView() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'refunded'>('all');

  // Modal states
  const [activeRefundTxn, setActiveRefundTxn] = useState<PaymentTransactionItem | null>(null);
  const [activeDetailsTxn, setActiveDetailsTxn] = useState<PaymentTransactionItem | null>(null);

  const { data, isLoading } = useQuery<{
    items: PaymentTransactionItem[];
  }>({
    queryKey: ['admin', 'payments'],
    queryFn: async () => (await apiClient.get('/admin/payments')).data,
    refetchInterval: 4000,
  });

  const refundMutation = useMutation({
    mutationFn: async (payload: {
      transaction_id: string;
      refund_amount: number;
      refund_reason: string;
      refund_channel: string;
      external_refund_id: string;
      admin_notes: string;
      downgrade_user: boolean;
      notify_user: boolean;
    }) => {
      const response = await apiClient.post(
        `/admin/payments/${payload.transaction_id}/refund`,
        payload
      );
      return response.data;
    },
    onSuccess: (res) => {
      toast.success(res?.message || 'Transaction refunded successfully');
      setActiveRefundTxn(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Refund failed to process');
    },
  });

  const filteredItems = useMemo(() => {
    if (!data?.items) return [];
    return data.items.filter((item) => {
      const matchesSearch =
        searchTerm === '' ||
        item.transaction_id?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.billing_email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.user_id?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.plan?.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesStatus =
        statusFilter === 'all' || item.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [data?.items, searchTerm, statusFilter]);

  if (isLoading) return <Loading />;

  return (
    <div className="space-y-4">
      {/* Search & Filter Toolbar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by Txn ID, Email, UID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-brand-500 font-medium"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-start sm:justify-end flex-wrap">
          <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <div className="flex bg-slate-100 p-0.5 rounded-xl text-xs font-bold text-slate-600 shrink-0">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                statusFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'
              }`}
            >
              All ({data?.items.length || 0})
            </button>
            <button
              onClick={() => setStatusFilter('success')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                statusFilter === 'success' ? 'bg-white text-emerald-700 shadow-xs' : 'hover:text-slate-900'
              }`}
            >
              Success
            </button>
            <button
              onClick={() => setStatusFilter('refunded')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                statusFilter === 'refunded' ? 'bg-white text-rose-700 shadow-xs' : 'hover:text-slate-900'
              }`}
            >
              Refunded
            </button>
          </div>
        </div>
      </div>

      {/* Main Transactions Table */}
      <Table headers={['Date', 'Txn ID', 'User / Contact', 'Plan', 'Amount', 'Method', 'Status', 'Actions']}>
        {filteredItems.map((p) => {
          const hasRefund = p.status === 'refunded';
          return (
            <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
              <td className="px-4 py-3.5 text-xs text-slate-500 font-medium whitespace-nowrap">
                {p.created_at ? new Date(p.created_at).toLocaleDateString() : '—'}
              </td>
              <td className="px-4 py-3.5 font-mono text-xs text-slate-700 font-bold">
                {p.transaction_id || p.id.slice(0, 8)}
              </td>
              <td className="px-4 py-3.5">
                <p className="font-mono text-[10px] text-slate-400 font-bold">UID: {p.user_id.slice(0, 8)}</p>
                <p className="text-xs text-slate-700 font-medium truncate max-w-[150px]">{p.billing_email || '—'}</p>
              </td>
              <td className="px-4 py-3.5">
                <span className={`badge ${p.plan === 'pro' ? 'badge-info' : p.plan === 'student' ? 'badge-success' : 'badge-neutral'} uppercase`}>
                  {p.plan}
                </span>
              </td>
              <td className="px-4 py-3.5 font-black text-slate-900 text-sm whitespace-nowrap">
                {p.currency} {p.amount}
              </td>
              <td className="px-4 py-3.5">
                <div className="flex items-center gap-1.5 capitalize font-bold text-slate-600 text-xs whitespace-nowrap">
                  <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                  {p.payment_method || 'card'}
                </div>
              </td>
              <td className="px-4 py-3.5">
                <span
                  className={`badge uppercase font-bold text-[10px] ${
                    p.status === 'success'
                      ? 'badge-success'
                      : p.status === 'refunded'
                      ? 'badge-error'
                      : 'badge-warn'
                  }`}
                >
                  {p.status}
                </span>
              </td>
              <td className="px-4 py-3.5 text-right whitespace-nowrap">
                {p.status === 'success' && (
                  <button
                    onClick={() => setActiveRefundTxn(p)}
                    className="inline-flex items-center gap-1.5 text-xs py-1.5 px-3 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl border border-rose-200/80 font-bold transition-all shadow-2xs hover:shadow-xs active:scale-95 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Refund</span>
                  </button>
                )}

                {hasRefund && (
                  <button
                    onClick={() => setActiveDetailsTxn(p)}
                    className="inline-flex items-center gap-1.5 text-xs py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl border border-slate-200 font-semibold transition-all cursor-pointer whitespace-nowrap"
                    title="View refund ledger & external gateway info"
                  >
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                    <span>Details</span>
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </Table>

      {/* Realistic Admin Refund Modal */}
      <AdminRefundModal
        isOpen={Boolean(activeRefundTxn)}
        onClose={() => setActiveRefundTxn(null)}
        transaction={activeRefundTxn}
        onConfirmRefund={async (data) => {
          await refundMutation.mutateAsync(data);
        }}
        isSubmitting={refundMutation.isPending}
      />

      {/* Refund Details Record Modal */}
      <AdminRefundDetailsModal
        isOpen={Boolean(activeDetailsTxn)}
        onClose={() => setActiveDetailsTxn(null)}
        transaction={activeDetailsTxn}
      />
    </div>
  );
}

