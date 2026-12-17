// ConvertXAI — Official Invoice Generator & Downloader
import toast from 'react-hot-toast';

export interface InvoiceTransactionData {
  plan?: string;
  plan_name?: string;
  transaction_id?: string;
  order_id?: string;
  bank_ref?: string;
  invoice_number?: string;
  amount?: number;
  currency?: string;
  payment_method?: string;
  status?: string;
  created_at?: string;
  timestamp?: string;
  billing_name?: string;
}

const PLAN_DEFAULT_PRICES: Record<string, number> = {
  student: 99,
  pro: 499,
  business: 1999,
  enterprise: 4999,
};

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function downloadTaxInvoice(tx: InvoiceTransactionData) {
  const planName = tx.plan_name || (tx.plan ? `${tx.plan.toUpperCase()} Plan` : 'Pro Plan');
  const planKey = (tx.plan || 'pro').toLowerCase();
  const amount = tx.amount != null ? Number(tx.amount) : (PLAN_DEFAULT_PRICES[planKey] ?? 499);
  const subtotal = Math.round((amount / 1.18) * 100) / 100;
  const gstAmount = Math.round((amount - subtotal) * 100) / 100;
  
  // Standardize transaction, order, and invoice IDs with CNTAI prefix
  let rawTxn = tx.transaction_id || `TXN_CNTAI_${Date.now().toString().slice(-8)}`;
  if (rawTxn.startsWith('TXN_DF_')) {
    rawTxn = rawTxn.replace(/^TXN_DF_/, 'TXN_CNTAI_');
  } else if (rawTxn.startsWith('DF_')) {
    rawTxn = rawTxn.replace(/^DF_/, 'TXN_CNTAI_');
  } else if (rawTxn.startsWith('CNTAI_')) {
    rawTxn = `TXN_${rawTxn}`;
  } else if (!rawTxn.startsWith('TXN_CNTAI_') && !rawTxn.startsWith('TXN_')) {
    rawTxn = `TXN_CNTAI_${rawTxn}`;
  }
  const txnId = rawTxn;

  let rawOrder = tx.order_id || `CNTAI_ORD_${Date.now().toString().slice(-6)}`;
  if (rawOrder.startsWith('DF_ORD_')) {
    rawOrder = rawOrder.replace(/^DF_ORD_/, 'CNTAI_ORD_');
  }
  const orderId = rawOrder;

  const bankRef = tx.bank_ref || `UTR_${Date.now().toString().slice(-10)}`;

  let rawInvoice = tx.invoice_number || `INV-CNTAI-2026-${txnId.slice(-6).toUpperCase()}`;
  if (rawInvoice.includes('INV-DF-')) {
    rawInvoice = rawInvoice.replace('INV-DF-', 'INV-CNTAI-');
  }
  const invoiceNum = rawInvoice;

  const dateStr = tx.timestamp || (tx.created_at ? new Date(tx.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }));
  const formattedSubtotal = subtotal.toFixed(2);
  const formattedGst = gstAmount.toFixed(2);
  const formattedAmount = amount.toFixed(2);
  const safeInvoiceNum = escapeHtml(invoiceNum);
  const safeDateStr = escapeHtml(dateStr);
  const safeOrderId = escapeHtml(orderId);
  const safeBillingName = escapeHtml(tx.billing_name || 'Valued Customer');
  const safePaymentMethod = escapeHtml(tx.payment_method || 'Online UPI / Card');
  const safeBankRef = escapeHtml(bankRef);
  const safeTxnId = escapeHtml(txnId);
  const safePlanName = escapeHtml(planName);
  const normalizedStatus = (tx.status || 'success').toLowerCase();
  const isRefunded = normalizedStatus === 'refunded';
  const badgeText = isRefunded ? 'INVOICE - REFUNDED' : 'INVOICE - PAID';
  const badgeBg = isRefunded ? '#fef3c7' : '#dcfce7';
  const badgeColor = isRefunded ? '#92400e' : '#15803d';
  const statusLine = isRefunded ? 'Status: Refunded to Original Source' : 'Status: Completed & Authorized';
  const logoUrl = typeof window !== 'undefined' ? `${window.location.origin}/logo.png` : '/logo.png';

  const invoiceHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Invoice - ${safeInvoiceNum}</title>
      <meta charset="utf-8" />
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1e293b; padding: 40px; margin: 0; background: #fff; }
        .invoice-box { max-width: 800px; margin: auto; border: 1px solid #e2e8f0; padding: 30px; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
        .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #dc2626; padding-bottom: 18px; margin-bottom: 24px; }
        .brand-wrap { display: flex; align-items: flex-start; gap: 14px; }
        .brand-logo { width: 54px; height: 54px; object-fit: contain; flex-shrink: 0; margin-top: 2px; }
        .brand-details { display: flex; flex-direction: column; }
        .logo { font-size: 24px; font-weight: 900; color: #0f172a; line-height: 1.15; letter-spacing: -0.02em; margin-bottom: 3px; }
        .logo span { color: #dc2626; }
        .company-name { margin: 0 0 2px 0; font-size: 12px; font-weight: 600; color: #334155; line-height: 1.35; }
        .address { margin: 0; font-size: 11px; color: #64748b; line-height: 1.35; }
        .badge { background: ${badgeBg}; color: ${badgeColor}; font-weight: 700; padding: 4px 10px; border-radius: 20px; font-size: 12px; }
        .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 25px; font-size: 13px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 25px; font-size: 13px; }
        th { background: #f8fafc; padding: 10px; text-align: left; border-bottom: 1px solid #cbd5e1; font-weight: 700; color: #475569; }
        td { padding: 12px 10px; border-bottom: 1px solid #f1f5f9; }
        .total-box { margin-left: auto; width: 320px; font-size: 13px; }
        .total-row { display: flex; justify-content: space-between; padding: 6px 0; }
        .grand-total { font-size: 16px; font-weight: 800; color: #1e1b4b; border-top: 2px solid #e2e8f0; padding-top: 8px; margin-top: 8px; }
        .footer { text-align: center; margin-top: 35px; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 15px; }
      </style>
    </head>
    <body>
      <div class="invoice-box">
        <div class="header">
          <div class="brand-wrap">
            <img src="${logoUrl}" onerror="this.onerror=null; this.src='/logo.png';" alt="ConvertXAI Logo" class="brand-logo" />
            <div class="brand-details">
              <div class="logo">ConvertX<span>AI</span></div>
              <div class="company-name">ConvertXAI Technologies Pvt. Ltd.</div>
              <div class="address">Hyderabad, India</div>
            </div>
          </div>
          <div style="text-align: right;">
            <span class="badge">${badgeText}</span>
            <h3 style="margin: 10px 0 2px 0; font-size: 16px; color: #0f172a;">${safeInvoiceNum}</h3>
            <p style="margin: 0; font-size: 12px; color: #64748b;">Date: ${safeDateStr}</p>
            <p style="margin: 2px 0 0 0; font-size: 11px; color: #64748b;">Order: ${safeOrderId}</p>
          </div>
        </div>

        <div class="grid">
          <div>
            <strong style="color: #475569; font-size: 11px; text-transform: uppercase;">Billed To:</strong>
            <p style="margin: 4px 0; font-weight: 700; font-size: 14px;">${safeBillingName}</p>
            <p style="margin: 0; color: #64748b;">Payment Method: ${safePaymentMethod}</p>
            <p style="margin: 2px 0; color: #64748b;">Bank Ref / UTR: ${safeBankRef}</p>
          </div>
          <div style="text-align: right;">
            <strong style="color: #475569; font-size: 11px; text-transform: uppercase;">Transaction ID:</strong>
            <p style="margin: 4px 0; font-family: monospace; font-weight: 700; color: #0f172a;">${safeTxnId}</p>
            <p style="margin: 0; color: ${badgeColor}; font-weight: 600;">${statusLine}</p>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Description</th>
              <th>Billing Period</th>
              <th>Qty</th>
              <th style="text-align: right;">Amount (INR)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>ConvertXAI ${safePlanName}</strong><br>
                <span style="font-size: 11px; color: #64748b;">30 Days High-Speed Document & Media AI Cloud Suite</span>
              </td>
              <td>Monthly</td>
              <td>1</td>
              <td style="text-align: right;">₹${formattedAmount}</td>
            </tr>
          </tbody>
        </table>

        <div class="total-box">
          <div class="total-row">
            <span style="color: #64748b;">Base Price (Excl. Tax):</span>
            <span>₹${formattedSubtotal}</span>
          </div>
          <div class="total-row">
            <span style="color: #64748b;">GST (18% Included):</span>
            <span>₹${formattedGst}</span>
          </div>
          <div class="total-row grand-total">
            <span>Total Paid:</span>
            <span style="color: #15803d;">₹${formattedAmount}</span>
          </div>
        </div>

        <div class="footer">
          This is a computer-generated official invoice and requires no physical signature.<br>
          ConvertXAI Support: support@convertxai.com | www.convertxai.com
        </div>
      </div>
      <script>
        window.onload = function() { window.print(); }
      </script>
    </body>
    </html>
  `;

  const blob = new Blob([invoiceHtml], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (win) {
    win.focus();
  } else {
    // Fallback direct download
    const a = document.createElement('a');
    a.href = url;
    a.download = `${invoiceNum}.html`;
    a.click();
  }
  toast.success('Official Invoice opened for printing/downloading!');
}
