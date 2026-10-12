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
      <h2 className="text-xl font-bold text-slate-900">Billing History & GST Invoices</h2>

      <div className="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-xs">
        {transactions && transactions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="data-table text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-bold">
                  <th>Invoice / Date</th>
                  <th>Plan</th>
                  <th>Amount (INR)</th>
                  <th>Payment Method</th>
                  <th>Status</th>
                  <th>Action</th>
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
                          ? 'bg-blue-50/90 ring-1 ring-blue-300 shadow-xs'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <p className="font-mono text-slate-900 font-bold">{tx.invoice_number}</p>
                        <p className="text-[10px] text-slate-500 font-medium">
                          {tx.created_at ? new Date(tx.created_at).toLocaleDateString() : 'Recent'}
                        </p>
                      </td>
                      <td className="py-3 px-4 capitalize font-bold text-blue-600">{tx.plan}</td>
                      <td className="py-3 px-4 font-bold text-slate-900">₹{tx.amount}.00</td>
                      <td className="py-3 px-4 text-slate-700 font-medium">{tx.payment_method}</td>
                      <td className="py-3 px-4">
                        <span className="badge badge-success text-[10px] font-bold">PAID</span>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadTaxInvoice(tx);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 transition-colors font-bold text-xs border border-blue-200 cursor-pointer shadow-2xs"
                          title="Download Official GST Tax Invoice"
                        >
                          <Download className="w-3.5 h-3.5 text-blue-600" />
                          <span>Invoice (PDF)</span>
                        </button>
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
              When you upgrade to a paid tier, official GST tax receipts appear here.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
