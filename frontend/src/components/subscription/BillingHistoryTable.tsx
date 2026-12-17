import React from 'react';
import { Download, ShieldCheck } from 'lucide-react';
import { downloadTaxInvoice } from '@/utils/invoiceHelper';

interface Transaction {
  id?: string;
  transaction_id?: string;
  invoice_number: string;
  created_at?: string;
  plan: string;
  amount: number;
  payment_method: string;
  status?: string;
}

interface BillingHistoryTableProps {
  transactions?: Transaction[];
  selectedTxId: string | null;
  onSelectTxId: (id: string | null) => void;
}

export const BillingHistoryTable: React.FC<BillingHistoryTableProps> = ({
  transactions = [],
  selectedTxId,
  onSelectTxId,
}) => {
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-slate-900">Billing History & Invoices</h2>

      <div className="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-xs">
        {transactions && transactions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="data-table text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-bold">
                  <th className="py-3 px-4 text-left whitespace-nowrap">Invoice / Date</th>
                  <th className="py-3 px-4 text-left whitespace-nowrap">Plan</th>
                  <th className="py-3 px-4 text-left whitespace-nowrap">Amount (INR)</th>
                  <th className="py-3 px-4 text-left whitespace-nowrap">Payment Method</th>
                  <th className="py-3 px-4 text-left whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 !text-right text-right whitespace-nowrap min-w-[140px]">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((tx: any) => {
                  const rowKey = tx.id || tx.transaction_id;
                  const isSelected = selectedTxId === rowKey;
                  return (
                    <tr
                      key={rowKey}
                      onClick={() => onSelectTxId(selectedTxId === rowKey ? null : rowKey)}
                      className={`transition-all duration-200 cursor-pointer select-text ${
                        isSelected
                          ? 'bg-brand-50/90 ring-1 ring-brand-300 shadow-xs'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono text-slate-900 font-bold">{tx.invoice_number}</p>
                        <p className="text-[10px] text-slate-500 font-medium">
                          {tx.created_at ? new Date(tx.created_at).toLocaleDateString() : 'Recent'}
                        </p>
                      </td>
                      <td className="py-3 px-4 capitalize font-bold text-brand-600 whitespace-nowrap">{tx.plan}</td>
                      <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">₹{tx.amount}.00</td>
                      <td className="py-3 px-4 text-slate-700 font-medium whitespace-nowrap">{tx.payment_method}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {tx.status === 'failed' ? (
                          <span className="badge badge-error text-[10px] font-bold">FAILED</span>
                        ) : tx.status === 'refunded' ? (
                          <span className="badge badge-warn text-[10px] font-bold">REFUNDED</span>
                        ) : (
                          <span className="badge badge-success text-[10px] font-bold">PAID</span>
                        )}
                      </td>
                      <td className="py-3 px-4 !text-right text-right whitespace-nowrap">
                        <div className="flex items-center justify-end">
                          {tx.status === 'failed' ? (
                            <span className="text-[11px] font-medium text-slate-400">Payment Failed</span>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                downloadTaxInvoice({ ...tx, status: tx.status });
                              }}
                              className="shrink-0 flex-shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 transition-all font-bold text-xs border border-brand-200/90 cursor-pointer shadow-2xs hover:shadow-xs active:scale-95"
                              title="Download Official Invoice"
                            >
                              <Download className="w-3.5 h-3.5 text-brand-600 flex-shrink-0" />
                              <span className="whitespace-nowrap">Invoice (PDF)</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8 text-center text-slate-400 text-xs">
            <ShieldCheck className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p>No past billing records found.</p>
            <p className="text-slate-500 mt-1">
              When you upgrade to a paid tier, official payment receipts appear here.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
