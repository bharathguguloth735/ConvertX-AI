import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, AlertTriangle, CreditCard, ExternalLink, Check, Copy,
  RotateCcw, Building2, FileText, Mail,
  ArrowUpRight, Loader2
} from 'lucide-react';
import toast from 'react-hot-toast';

export interface PaymentTransactionItem {
  id: string;
  user_id: string;
  order_id?: string;
  transaction_id: string;
  plan: string;
  amount: number;
  currency: string;
  payment_method: string;
  billing_name?: string;
  billing_email: string;
  status: string;
  bank_ref?: string;
  metadata_json?: string;
  created_at?: string;
}

interface AdminRefundModalProps {
  isOpen: boolean;
  onClose: () => void;
  transaction: PaymentTransactionItem | null;
  onConfirmRefund: (data: {
    transaction_id: string;
    refund_amount: number;
    refund_reason: string;
    refund_channel: string;
    external_refund_id: string;
    admin_notes: string;
    downgrade_user: boolean;
    notify_user: boolean;
  }) => Promise<void>;
  isSubmitting: boolean;
}

const REASON_PRESETS = [
  'Customer requested cancellation within 24 hours',
  'Accidental duplicate payment / charged twice',
  'Customer dissatisfied with AI document tools',
  'Student discount verification adjustment',
  'Fraudulent payment / Chargeback mitigation',
  'Billing error / administrative adjustment',
  'Other / Custom Administrative Reason',
];

export const AdminRefundModal: React.FC<AdminRefundModalProps> = ({
  isOpen,
  onClose,
  transaction,
  onConfirmRefund,
  isSubmitting,
}) => {
  if (!isOpen || !transaction) return null;
  return (
    <AdminRefundModalContent
      key={transaction.id || transaction.transaction_id}
      onClose={onClose}
      transaction={transaction}
      onConfirmRefund={onConfirmRefund}
      isSubmitting={isSubmitting}
    />
  );
};

const AdminRefundModalContent: React.FC<Omit<AdminRefundModalProps, 'isOpen'> & { transaction: PaymentTransactionItem }> = ({
  onClose,
  transaction,
  onConfirmRefund,
  isSubmitting,
}) => {
  const [refundType, setRefundType] = useState<'full' | 'partial'>('full');
  const [partialAmount, setPartialAmount] = useState<number>(transaction.amount);
  const [refundChannel, setRefundChannel] = useState<'gateway_api' | 'external_portal' | 'manual_upi'>('gateway_api');
  const [externalRefundId, setExternalRefundId] = useState<string>('');
  const [reasonPreset, setReasonPreset] = useState<string>(REASON_PRESETS[0]);
  const [customReason, setCustomReason] = useState<string>('');
  const [adminNotes, setAdminNotes] = useState<string>('');
  const [downgradeUser, setDowngradeUser] = useState<boolean>(true);
  const [notifyUser, setNotifyUser] = useState<boolean>(true);

  const [copiedTxn, setCopiedTxn] = useState<boolean>(false);
  const [copiedEmail, setCopiedEmail] = useState<boolean>(false);

  const finalAmount = refundType === 'full' ? transaction.amount : partialAmount;

  const handleCopy = (text: string, isTxn: boolean) => {
    navigator.clipboard.writeText(text);
    if (isTxn) {
      setCopiedTxn(true);
      setTimeout(() => setCopiedTxn(false), 2000);
    } else {
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    }
    toast.success('Copied to clipboard');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (refundType === 'partial' && (partialAmount <= 0 || partialAmount > transaction.amount)) {
      toast.error(`Partial amount must be between 1 and ${transaction.amount}`);
      return;
    }

    const selectedReason = reasonPreset === 'Other / Custom Administrative Reason'
      ? (customReason.trim() || 'Custom administrative refund')
      : reasonPreset;

    await onConfirmRefund({
      transaction_id: transaction.transaction_id || transaction.id,
      refund_amount: Number(finalAmount),
      refund_reason: selectedReason,
      refund_channel: refundChannel,
      external_refund_id: externalRefundId.trim(),
      admin_notes: adminNotes.trim(),
      downgrade_user: downgradeUser,
      notify_user: notifyUser,
    });
  };

  const razorpayUrl = `https://dashboard.razorpay.com/app/payments/${transaction.transaction_id}`;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2 }}
          className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-7 shadow-2xl border border-slate-100 my-auto relative"
        >
          {/* Header */}
          <div className="flex items-start justify-between pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shadow-xs">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                    Process Transaction Refund
                  </h2>
                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                    Admin Action
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  Select payment gateway refund mode, external portal references, and confirm reversal.
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {/* Transaction Summary Card */}
            <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-200/70 text-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/60">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-500">Txn ID:</span>
                  <span className="font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                    {transaction.transaction_id || transaction.id}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(transaction.transaction_id || transaction.id, true)}
                    className="text-slate-400 hover:text-slate-700 transition-colors"
                    title="Copy Transaction ID"
                  >
                    {copiedTxn ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="uppercase px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-brand-50 text-brand-700 border border-brand-200">
                    {transaction.plan} PLAN
                  </span>
                  <span className="font-black text-slate-900 text-sm">
                    {transaction.currency} {transaction.amount}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5 text-slate-600">
                <div className="flex items-center gap-1.5 truncate">
                  <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{transaction.billing_email || 'No email registered'}</span>
                  {transaction.billing_email && (
                    <button
                      type="button"
                      onClick={() => handleCopy(transaction.billing_email, false)}
                      className="text-slate-400 hover:text-slate-700 transition-colors shrink-0"
                      title="Copy customer email"
                    >
                      {copiedEmail ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5 capitalize truncate">
                  <CreditCard className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Method: <strong>{transaction.payment_method || 'UPI / Gateway'}</strong></span>
                </div>
              </div>
            </div>

            {/* External Gateway / Channel Selector */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                1. Refund Channel & Gateway Destination
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* Option 1: Gateway API Direct */}
                <div
                  onClick={() => setRefundChannel('gateway_api')}
                  className={`p-3 rounded-2xl border cursor-pointer transition-all ${
                    refundChannel === 'gateway_api'
                      ? 'border-brand-500 bg-brand-50/40 ring-2 ring-brand-500/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="w-7 h-7 rounded-lg bg-brand-100/70 text-brand-600 flex items-center justify-center">
                      <CreditCard className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] font-bold uppercase text-brand-600 bg-white px-1.5 py-0.5 rounded border border-brand-200">
                      Automated
                    </span>
                  </div>
                  <p className="font-bold text-xs text-slate-800">Gateway Direct API</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    Auto-reversal via Razorpay / Card / UPI network.
                  </p>
                </div>

                {/* Option 2: External Gateway Portal */}
                <div
                  onClick={() => setRefundChannel('external_portal')}
                  className={`p-3 rounded-2xl border cursor-pointer transition-all ${
                    refundChannel === 'external_portal'
                      ? 'border-brand-500 bg-brand-50/40 ring-2 ring-brand-500/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="w-7 h-7 rounded-lg bg-purple-100/70 text-purple-600 flex items-center justify-center">
                      <ExternalLink className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] font-bold uppercase text-purple-600 bg-white px-1.5 py-0.5 rounded border border-purple-200">
                      External Site
                    </span>
                  </div>
                  <p className="font-bold text-xs text-slate-800">External Gateway Site</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    Inspect / trigger in Razorpay / Bank dashboard.
                  </p>
                </div>

                {/* Option 3: Manual UPI / IMPS */}
                <div
                  onClick={() => setRefundChannel('manual_upi')}
                  className={`p-3 rounded-2xl border cursor-pointer transition-all ${
                    refundChannel === 'manual_upi'
                      ? 'border-brand-500 bg-brand-50/40 ring-2 ring-brand-500/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="w-7 h-7 rounded-lg bg-emerald-100/70 text-emerald-600 flex items-center justify-center">
                      <Building2 className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] font-bold uppercase text-emerald-600 bg-white px-1.5 py-0.5 rounded border border-emerald-200">
                      Manual UTR
                    </span>
                  </div>
                  <p className="font-bold text-xs text-slate-800">Bank / UPI IMPS</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    Record offline transfer or UPI reversal reference.
                  </p>
                </div>
              </div>

              {/* External Site Direct Actions banner if external site is selected */}
              {refundChannel === 'external_portal' && (
                <div className="mt-2.5 p-3 rounded-xl bg-purple-50/80 border border-purple-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-purple-900 flex items-center gap-1.5">
                      <ExternalLink className="w-3.5 h-3.5 text-purple-600" />
                      Razorpay Dashboard Integration
                    </p>
                    <p className="text-purple-700 text-[11px] mt-0.5">
                      Open payment directly in the external gateway portal to view capture or refund logs.
                    </p>
                  </div>
                  <a
                    href={razorpayUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-lg text-xs shadow-xs transition-colors shrink-0"
                  >
                    Open Gateway Site <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              {/* Reference ID input for manual or external tracking */}
              {(refundChannel === 'manual_upi' || refundChannel === 'external_portal') && (
                <div className="mt-2.5">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {refundChannel === 'manual_upi' ? 'Bank UTR / IMPS Reference Number' : 'External Gateway Refund ARN / ID (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={externalRefundId}
                    onChange={(e) => setExternalRefundId(e.target.value)}
                    placeholder={refundChannel === 'manual_upi' ? 'e.g. UTR329184918239 or PhonePe Ref' : 'e.g. rfnd_P8h2K9z01m9x'}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-brand-500 font-mono"
                  />
                </div>
              )}
            </div>

            {/* Refund Type & Amount */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                2. Refund Amount
              </label>
              <div className="flex items-center gap-4 text-xs font-semibold">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="refundType"
                    checked={refundType === 'full'}
                    onChange={() => setRefundType('full')}
                    className="text-brand-600 focus:ring-brand-500 accent-brand-600"
                  />
                  <span>Full Refund ({transaction.currency} {transaction.amount})</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="refundType"
                    checked={refundType === 'partial'}
                    onChange={() => {
                      setRefundType('partial');
                      if (partialAmount <= 0) setPartialAmount(transaction.amount / 2);
                    }}
                    className="text-brand-600 focus:ring-brand-500 accent-brand-600"
                  />
                  <span>Partial Refund</span>
                </label>
              </div>

              {refundType === 'partial' && (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-500">{transaction.currency}</span>
                  <input
                    type="number"
                    min="1"
                    max={transaction.amount}
                    step="0.01"
                    value={partialAmount}
                    onChange={(e) => setPartialAmount(parseFloat(e.target.value) || 0)}
                    className="w-36 px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 focus:outline-none focus:border-brand-500"
                  />
                  <span className="text-[11px] text-slate-400">
                    (Max: {transaction.currency} {transaction.amount})
                  </span>
                </div>
              )}
            </div>

            {/* Reason for Refund */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                3. Reason for Refund
              </label>
              <select
                value={reasonPreset}
                onChange={(e) => setReasonPreset(e.target.value)}
                className="w-full pl-3 pr-8 py-2 text-xs rounded-xl border border-slate-200 bg-white font-medium text-slate-800 focus:outline-none focus:border-brand-500 appearance-none cursor-pointer"
              >
                {REASON_PRESETS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>

              {reasonPreset === 'Other / Custom Administrative Reason' && (
                <input
                  type="text"
                  placeholder="Enter specific custom reason..."
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  className="mt-2 w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-brand-500"
                  required
                />
              )}
            </div>

            {/* Internal Admin Remarks */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                4. Internal Admin Remarks (Audit Trail)
              </label>
              <textarea
                rows={2}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="Optional notes: e.g. Customer approved via ticket #408; authorized by finance."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-brand-500 resize-none placeholder:text-slate-400"
              />
            </div>

            {/* Realistic Admin Checkboxes */}
            <div className="pt-1 space-y-2 text-xs bg-slate-50/70 p-3 rounded-2xl border border-slate-200/60">
              <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700 select-none">
                <input
                  type="checkbox"
                  checked={downgradeUser}
                  onChange={(e) => setDowngradeUser(e.target.checked)}
                  className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 accent-brand-600"
                />
                <span>Immediately downgrade user to <strong>Free</strong> tier</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700 select-none">
                <input
                  type="checkbox"
                  checked={notifyUser}
                  onChange={(e) => setNotifyUser(e.target.checked)}
                  className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 accent-brand-600"
                />
                <span>Dispatch automated GST Credit Note & refund receipt to customer</span>
              </label>
            </div>

            {/* Warning Message */}
            <div className="flex items-start gap-2 text-rose-700 bg-rose-50/80 border border-rose-200/80 p-3 rounded-xl text-[11px]">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <p>
                Confirming will issue a refund of <strong>{transaction.currency} {finalAmount}</strong> and flag the transaction as <strong>refunded</strong>. This action is permanently logged in the system audit logs.
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md shadow-rose-600/20 hover:shadow-lg transition-all flex items-center gap-2 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Processing Refund...</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Confirm & Issue {transaction.currency} {finalAmount} Refund</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export const AdminRefundDetailsModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  transaction: PaymentTransactionItem | null;
}> = ({ isOpen, onClose, transaction }) => {
  if (!isOpen || !transaction) return null;
  return (
    <AdminRefundDetailsModalContent
      key={transaction.id || transaction.transaction_id}
      onClose={onClose}
      transaction={transaction}
    />
  );
};

const AdminRefundDetailsModalContent: React.FC<{
  onClose: () => void;
  transaction: PaymentTransactionItem;
}> = ({ onClose, transaction }) => {
  const [copiedRef, setCopiedRef] = useState(false);

  let refundMeta: any = null;
  let failureMeta: any = null;
  try {
    if (transaction.metadata_json) {
      const parsed = JSON.parse(transaction.metadata_json);
      refundMeta = parsed.refund || null;
      failureMeta = parsed.failure || null;
    }
  } catch {}

  const isFailed = transaction.status === 'failed';

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
    toast.success('Copied reference number');
  };

  const razorpayUrl = `https://dashboard.razorpay.com/app/payments/${transaction.transaction_id}`;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2 }}
          className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 my-auto relative"
        >
          <div className="flex items-start justify-between pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-2xl border flex items-center justify-center shadow-xs ${
                  isFailed
                    ? 'bg-red-50 border-red-100 text-red-600'
                    : 'bg-amber-50 border-amber-100 text-amber-600'
                }`}
              >
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                  {isFailed ? 'Failed Payment & Gateway Record' : 'Refund Audit & Gateway Record'}
                </h2>
                <p className="text-xs text-slate-500 font-medium">
                  {isFailed
                    ? `Diagnostic failure record for ${transaction.transaction_id}`
                    : `Official reversal ledger for ${transaction.transaction_id}`}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-4 space-y-3 text-xs">
            {/* Status Pill & Amount */}
            <div className="p-3 bg-rose-50/70 border border-rose-200/80 rounded-2xl flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold text-rose-700 tracking-wider">Status</span>
                <p className="font-black text-rose-900 text-sm">
                  {isFailed ? 'FAILED / DECLINED' : 'REFUNDED & REVERSED'}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-slate-500">
                  {isFailed ? 'Attempted Amount' : 'Refund Amount'}
                </span>
                <p className="font-black text-slate-900 text-sm">
                  {transaction.currency} {isFailed ? transaction.amount : refundMeta?.refund_amount || transaction.amount}
                </p>
              </div>
            </div>

            {isFailed ? (
              <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200/70 space-y-2">
                <div className="flex justify-between items-center py-1 border-b border-slate-200/50">
                  <span className="text-slate-500 font-medium">User Contact:</span>
                  <span className="font-bold text-slate-800">{transaction.billing_email || transaction.user_id}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/50">
                  <span className="text-slate-500 font-medium">Original Order ID:</span>
                  <span className="font-mono font-bold text-slate-800">
                    {failureMeta?.original_order_id || transaction.order_id || '—'}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/50">
                  <span className="text-slate-500 font-medium">Error Code:</span>
                  <span className="font-mono font-bold text-red-700">
                    {failureMeta?.error_code || transaction.bank_ref || 'PAYMENT_FAILED'}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/50 gap-3">
                  <span className="text-slate-500 font-medium shrink-0">Failure Description:</span>
                  <span className="font-medium text-slate-800 text-right">
                    {failureMeta?.error_description || failureMeta?.error_reason || 'Gateway declined payment'}
                  </span>
                </div>
                {failureMeta?.error_reason && (
                  <div className="flex justify-between items-center py-1 border-b border-slate-200/50">
                    <span className="text-slate-500 font-medium">Gateway Reason:</span>
                    <span className="font-medium text-slate-800">{failureMeta.error_reason}</span>
                  </div>
                )}
                <div className="flex justify-between items-center py-1">
                  <span className="text-slate-500 font-medium">Timestamp:</span>
                  <span className="font-mono text-slate-600">
                    {transaction.created_at ? new Date(transaction.created_at).toLocaleString() : 'Recently'}
                  </span>
                </div>
              </div>
            ) : (
              <>
                {/* Key-Value Details */}
                <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200/70 space-y-2">
                  <div className="flex justify-between items-center py-1 border-b border-slate-200/50">
                    <span className="text-slate-500 font-medium">User Contact:</span>
                    <span className="font-bold text-slate-800">{transaction.billing_email || transaction.user_id}</span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b border-slate-200/50">
                    <span className="text-slate-500 font-medium">Refund Channel:</span>
                    <span className="font-bold text-slate-800 capitalize">
                      {refundMeta?.refund_channel?.replace('_', ' ') || 'Gateway Reversal'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b border-slate-200/50">
                    <span className="text-slate-500 font-medium">Gateway Ref / UTR:</span>
                    <div className="flex items-center gap-1.5 font-mono font-bold text-brand-600">
                      <span>{refundMeta?.external_refund_id || transaction.bank_ref || 'rfnd_system_credit'}</span>
                      <button
                        onClick={() => handleCopy(refundMeta?.external_refund_id || transaction.bank_ref || '')}
                        className="text-slate-400 hover:text-slate-600"
                      >
                        {copiedRef ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b border-slate-200/50">
                    <span className="text-slate-500 font-medium">Refund Reason:</span>
                    <span className="font-medium text-slate-800 text-right max-w-[200px] truncate">
                      {refundMeta?.refund_reason || 'Customer requested cancellation'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b border-slate-200/50">
                    <span className="text-slate-500 font-medium">Processed By:</span>
                    <span className="font-medium text-slate-700">{refundMeta?.refunded_by || 'Admin Portal'}</span>
                  </div>
                  <div className="flex justify-between items-center py-1">
                    <span className="text-slate-500 font-medium">Timestamp:</span>
                    <span className="font-mono text-slate-600">
                      {refundMeta?.refunded_at ? new Date(refundMeta.refunded_at).toLocaleString() : 'Recently'}
                    </span>
                  </div>
                </div>

                {/* Admin Notes if present */}
                {refundMeta?.admin_notes && (
                  <div className="p-3 bg-amber-50/60 border border-amber-200/70 rounded-xl text-amber-900">
                    <p className="font-bold text-[11px] uppercase tracking-wider mb-0.5">Admin Remarks:</p>
                    <p className="text-xs">{refundMeta.admin_notes}</p>
                  </div>
                )}
              </>
            )}

            {/* External Gateway Portal Button */}
            <div className="pt-2">
              <a
                href={razorpayUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl flex items-center justify-center gap-2 transition-colors border border-slate-200"
              >
                <span>Verify on Razorpay External Portal</span>
                <ArrowUpRight className="w-4 h-4 text-slate-500" />
              </a>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
            <button
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-colors"
            >
              Close
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

