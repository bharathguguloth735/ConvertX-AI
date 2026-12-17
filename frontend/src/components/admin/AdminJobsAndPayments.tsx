import { useState, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CreditCard, RotateCcw, RefreshCw, FileText, Search, Filter } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { Loading, Table } from './AdminCommon';
import {
  AdminRefundModal,
  AdminRefundDetailsModal,
  PaymentTransactionItem,
} from './AdminRefundModal';

type PaymentStatusFilter = 'all' | 'success' | 'failed' | 'refunded';
type JobStatusFilter = 'all' | 'processing' | 'completed' | 'failed';

interface ProcessingJobItem {
  id: string;
  user_id: string;
  job_type: string;
  status: string;
  progress: number;
  error_message?: string | null;
  processing_time_ms?: number | null;
  created_at?: string | null;
  completed_at?: string | null;
}

interface JobSummaryCounts {
  all: number;
  pending: number;
  processing: number;
  completed: number;
  failed: number;
}

interface PaymentSummaryCounts {
  all: number;
  success: number;
  failed: number;
  refunded: number;
}

function parsePaymentFailure(metadataJson?: string): { code?: string; reason?: string } | null {
  if (!metadataJson) return null;
  try {
    const parsed = JSON.parse(metadataJson);
    const failure = parsed?.failure;
    if (!failure || typeof failure !== 'object') return null;
    const reason = failure.error_description || failure.error_reason || undefined;
    const code = failure.error_code || undefined;
    return reason || code ? { code, reason } : null;
  } catch {
    return null;
  }
}

export function JobsView() {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<JobStatusFilter>('all');

  const { data, isLoading, isError, refetch } = useQuery<{
    items: ProcessingJobItem[];
    summary?: JobSummaryCounts;
  }>({
    queryKey: ['admin', 'jobs', statusFilter],
    queryFn: async () =>
      (
        await apiClient.get('/admin/jobs', {
          params:
            statusFilter === 'completed' || statusFilter === 'failed'
              ? { status: statusFilter }
              : undefined,
        })
      ).data,
    refetchInterval: 3000,
  });

  const summaryCounts = useMemo(() => {
    const s = data?.summary;
    if (s) {
      return {
        all: s.all,
        active: (s.pending || 0) + (s.processing || 0),
        completed: s.completed || 0,
        failed: s.failed || 0,
      };
    }
    const items = data?.items || [];
    return {
      all: items.length,
      active: items.filter((j) => j.status === 'pending' || j.status === 'processing').length,
      completed: items.filter((j) => j.status === 'completed').length,
      failed: items.filter((j) => j.status === 'failed').length,
    };
  }, [data?.items, data?.summary]);

  const filteredItems = useMemo(() => {
    if (!data?.items) return [];
    const q = searchTerm.trim().toLowerCase();
    return data.items.filter((j) => {
      const matchesSearch =
        q === '' ||
        j.id?.toLowerCase().includes(q) ||
        j.user_id?.toLowerCase().includes(q) ||
        j.job_type?.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'processing'
          ? j.status === 'pending' || j.status === 'processing'
          : j.status === statusFilter);
      return matchesSearch && matchesStatus;
    });
  }, [data?.items, searchTerm, statusFilter]);

  if (isLoading && !data) return <Loading />;

  const statusTabs: {
    id: JobStatusFilter;
    label: string;
    count: number;
    activeClass: string;
  }[] = [
    { id: 'all', label: 'All', count: summaryCounts.all, activeClass: 'bg-white text-slate-900 shadow-xs' },
    { id: 'processing', label: 'Processing', count: summaryCounts.active, activeClass: 'bg-white text-brand-700 shadow-xs' },
    { id: 'completed', label: 'Completed', count: summaryCounts.completed, activeClass: 'bg-white text-emerald-700 shadow-xs' },
    { id: 'failed', label: 'Failed', count: summaryCounts.failed, activeClass: 'bg-white text-red-700 shadow-xs' },
  ];

  return (
    <div className="space-y-4">
      {isError && !data && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Unable to load processing jobs right now.</span>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by Job ID, User ID, Tool..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-brand-500 font-medium"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-start sm:justify-end flex-wrap">
          <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <div className="flex flex-wrap bg-slate-100 p-0.5 rounded-xl text-xs font-bold text-slate-600 shrink-0">
            {statusTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === tab.id ? tab.activeClass : 'hover:text-slate-900'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>
        </div>
      </div>

      <Table headers={['Created', 'Job ID', 'User ID', 'Tool Type', 'Progress', 'Status']}>
        {filteredItems.length === 0 ? (
          <tr>
            <td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-500 space-y-1">
              <p className="font-semibold text-slate-700">
                {statusFilter === 'failed'
                  ? 'No failed processing jobs recorded.'
                  : statusFilter === 'completed'
                  ? 'No completed background processing jobs recorded yet.'
                  : statusFilter === 'processing'
                  ? 'No jobs currently queued or processing.'
                  : 'No background processing jobs recorded right now.'}
              </p>
              {statusFilter === 'all' && (
                <p className="text-[11px] text-slate-400">
                  Only asynchronous server queue jobs (such as 15 MB+ PDF conversions) appear here. Completed uploads and fast synchronous conversions are logged under Upload &amp; Tool History.
                </p>
              )}
            </td>
          </tr>
        ) : (
          filteredItems.map((j) => {
            const normalizedStatus = (j.status || '').toLowerCase();
            const badgeClass =
              normalizedStatus === 'completed'
                ? 'badge-success'
                : normalizedStatus === 'failed'
                ? 'badge-error'
                : normalizedStatus === 'processing'
                ? 'badge-info'
                : 'badge-pending';
            return (
              <tr key={j.id} className="hover:bg-slate-50/70 transition-colors">
                <td className="px-4 py-3.5 text-xs text-slate-500 font-medium whitespace-nowrap">
                  {j.created_at ? new Date(j.created_at).toLocaleString() : '—'}
                </td>
                <td className="px-4 py-3.5 font-mono text-xs text-slate-700 font-semibold">{(j.id || '').slice(0, 8)}</td>
                <td className="px-4 py-3.5 font-mono text-xs text-slate-500">{(j.user_id || '').slice(0, 8) || 'guest'}</td>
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
                  <div className="flex flex-col items-start gap-1">
                    <span className={`badge uppercase font-bold text-[10px] ${badgeClass}`}>{j.status}</span>
                    {normalizedStatus === 'failed' && j.error_message && (
                      <span
                        className="text-[10px] text-red-600 font-medium max-w-[200px] truncate"
                        title={j.error_message}
                      >
                        {j.error_message}
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            );
          })
        )}
      </Table>
    </div>
  );
}

export function PaymentsView() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<PaymentStatusFilter>('all');

  // Modal states
  const [activeRefundTxn, setActiveRefundTxn] = useState<PaymentTransactionItem | null>(null);
  const [activeDetailsTxn, setActiveDetailsTxn] = useState<PaymentTransactionItem | null>(null);

  const { data, isLoading } = useQuery<{
    items: PaymentTransactionItem[];
    summary?: PaymentSummaryCounts;
  }>({
    queryKey: ['admin', 'payments', statusFilter],
    queryFn: async () =>
      (
        await apiClient.get('/admin/payments', {
          params: statusFilter === 'all' ? undefined : { status: statusFilter },
        })
      ).data,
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

  const summaryCounts = useMemo<PaymentSummaryCounts>(() => {
    if (data?.summary) return data.summary;
    const items = data?.items || [];
    return {
      all: items.length,
      success: items.filter((item) => item.status === 'success').length,
      failed: items.filter((item) => item.status === 'failed').length,
      refunded: items.filter((item) => item.status === 'refunded').length,
    };
  }, [data?.items, data?.summary]);

  const filteredItems = useMemo(() => {
    if (!data?.items) return [];
    const q = searchTerm.trim().toLowerCase();
    return data.items.filter((item) => {
      const matchesSearch =
        q === '' ||
        item.transaction_id?.toLowerCase().includes(q) ||
        item.billing_email?.toLowerCase().includes(q) ||
        item.user_id?.toLowerCase().includes(q) ||
        item.plan?.toLowerCase().includes(q);

      const matchesStatus = statusFilter === 'all' || item.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [data?.items, searchTerm, statusFilter]);

  if (isLoading && !data) return <Loading />;

  const statusTabs: {
    id: PaymentStatusFilter;
    label: string;
    count: number;
    activeClass: string;
  }[] = [
    { id: 'all', label: 'All', count: summaryCounts.all, activeClass: 'bg-white text-slate-900 shadow-xs' },
    { id: 'success', label: 'Success', count: summaryCounts.success, activeClass: 'bg-white text-emerald-700 shadow-xs' },
    { id: 'failed', label: 'Failed', count: summaryCounts.failed, activeClass: 'bg-white text-red-700 shadow-xs' },
    { id: 'refunded', label: 'Refunded', count: summaryCounts.refunded, activeClass: 'bg-white text-amber-700 shadow-xs' },
  ];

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
          <div className="flex flex-wrap bg-slate-100 p-0.5 rounded-xl text-xs font-bold text-slate-600 shrink-0">
            {statusTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === tab.id ? tab.activeClass : 'hover:text-slate-900'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Transactions Table */}
      <Table headers={['Date', 'Txn ID', 'User / Contact', 'Plan', 'Amount', 'Method', 'Status', 'Actions']}>
        {filteredItems.length === 0 ? (
          <tr>
            <td colSpan={8} className="px-4 py-10 text-center text-xs font-medium text-slate-400">
              {statusFilter === 'failed'
                ? 'No failed payment transactions recorded.'
                : statusFilter === 'success'
                ? 'No successful payment transactions recorded.'
                : statusFilter === 'refunded'
                ? 'No refunded payment transactions recorded.'
                : 'No payment transactions match your filters yet.'}
            </td>
          </tr>
        ) : (
          filteredItems.map((p) => {
            const hasRefund = p.status === 'refunded';
            const isFailed = p.status === 'failed';
            const failureInfo = isFailed ? parsePaymentFailure(p.metadata_json) : null;
            return (
              <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                <td className="px-4 py-3.5 text-xs text-slate-500 font-medium whitespace-nowrap">
                  {p.created_at ? new Date(p.created_at).toLocaleDateString() : '—'}
                </td>
                <td className="px-4 py-3.5 font-mono text-xs text-slate-700 font-bold">
                  {p.transaction_id || (p.id || '').slice(0, 8)}
                </td>
                <td className="px-4 py-3.5">
                  <p className="font-mono text-[10px] text-slate-400 font-bold">UID: {(p.user_id || '').slice(0, 8) || 'guest'}</p>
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
                  <div className="flex flex-col items-start gap-1">
                    <span
                      className={`badge uppercase font-bold text-[10px] ${
                        p.status === 'success'
                          ? 'badge-success'
                          : p.status === 'failed'
                          ? 'badge-error'
                          : p.status === 'refunded'
                          ? 'badge-warn'
                          : 'badge-pending'
                      }`}
                    >
                      {p.status}
                    </span>
                    {isFailed && failureInfo?.reason && (
                      <span
                        className="text-[10px] text-red-600 font-medium max-w-[180px] truncate"
                        title={failureInfo.reason}
                      >
                        {failureInfo.reason}
                      </span>
                    )}
                  </div>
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

                  {(hasRefund || isFailed) && (
                    <button
                      onClick={() => setActiveDetailsTxn(p)}
                      className="inline-flex items-center gap-1.5 text-xs py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl border border-slate-200 font-semibold transition-all cursor-pointer whitespace-nowrap"
                      title={isFailed ? 'View payment failure diagnostics & gateway info' : 'View refund ledger & external gateway info'}
                    >
                      <FileText className="w-3.5 h-3.5 text-slate-500" />
                      <span>Details</span>
                    </button>
                  )}
                </td>
              </tr>
            );
          })
        )}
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

      {/* Refund / Failure Details Record Modal */}
      <AdminRefundDetailsModal
        isOpen={Boolean(activeDetailsTxn)}
        onClose={() => setActiveDetailsTxn(null)}
        transaction={activeDetailsTxn}
      />
    </div>
  );
}

