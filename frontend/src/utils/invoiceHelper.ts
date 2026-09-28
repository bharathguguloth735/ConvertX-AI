// DocuFlow AI — Official GST Tax Invoice Generator & Downloader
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
  created_at?: string;
  timestamp?: string;
  billing_name?: string;
}

export function downloadTaxInvoice(tx: InvoiceTransactionData) {
  const planName = tx.plan_name || (tx.plan ? `${tx.plan.toUpperCase()} Plan` : 'Pro Plan');
  const planKey = (tx.plan || 'pro').toLowerCase();
  const amount = tx.amount != null ? Number(tx.amount) : (planKey === 'student' ? 9 : planKey === 'business' ? 1999 : 499);
  const txnId = tx.transaction_id || `TXN_DF_${Date.now().toString().slice(-8)}`;
  const orderId = tx.order_id || `DF_ORD_${Date.now().toString().slice(-6)}`;
  const bankRef = tx.bank_ref || `UTR_${Date.now().toString().slice(-10)}`;
  const invoiceNum = tx.invoice_number || `INV-DF-2026-${txnId.slice(-6)}`;
  const dateStr = tx.timestamp || (tx.created_at ? new Date(tx.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }));

  const subtotal = (amount / 1.18).toFixed(2);
  const tax = (amount - Number(subtotal)).toFixed(2);
  const cgst = (Number(tax) / 2).toFixed(2);
  const sgst = (Number(tax) / 2).toFixed(2);

  const invoiceHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Tax Invoice - ${invoiceNum}</title>
      <meta charset="utf-8" />
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1e293b; padding: 40px; margin: 0; background: #fff; }
        .invoice-box { max-width: 800px; margin: auto; border: 1px solid #e2e8f0; padding: 30px; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
        .header { display: flex; justify-content: space-between; border-bottom: 2px solid #3b5bfc; padding-bottom: 20px; margin-bottom: 25px; }
        .logo { font-size: 24px; font-weight: 900; color: #0f172a; }
        .logo span { color: #3b5bfc; }
        .badge { background: #dcfce7; color: #15803d; font-weight: 700; padding: 4px 10px; border-radius: 20px; font-size: 12px; }
        .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 25px; font-size: 13px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 25px; font-size: 13px; }
        th { background: #f8fafc; padding: 10px; text-align: left; border-bottom: 1px solid #cbd5e1; font-weight: 700; color: #475569; }
        td { padding: 12px 10px; border-bottom: 1px solid #f1f5f9; }
        .total-box { margin-left: auto; width: 320px; font-size: 13px; }
        .total-row { display: flex; justify-content: space-between; padding: 5px 0; }
        .grand-total { font-size: 16px; font-weight: 800; color: #1e1b4b; border-top: 2px solid #e2e8f0; padding-top: 8px; margin-top: 8px; }
        .footer { text-align: center; margin-top: 35px; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 15px; }
      </style>
    </head>
    <body>
      <div class="invoice-box">
        <div class="header">
          <div>
            <div class="logo">DocuFlow <span>AI</span></div>
            <p style="margin: 4px 0 0 0; font-size: 12px; color: #64748b;">DocuFlow AI Technologies Pvt. Ltd.</p>
            <p style="margin: 2px 0; font-size: 11px; color: #64748b;">GSTIN: 29AAACD4918K1ZZ • PAN: AAACD4918K</p>
            <p style="margin: 2px 0; font-size: 11px; color: #64748b;">Bengaluru, Karnataka - 560034, India</p>
          </div>
          <div style="text-align: right;">
            <span class="badge">TAX INVOICE - PAID</span>
            <h3 style="margin: 10px 0 2px 0; font-size: 16px; color: #0f172a;">${invoiceNum}</h3>
            <p style="margin: 0; font-size: 12px; color: #64748b;">Date: ${dateStr}</p>
            <p style="margin: 2px 0 0 0; font-size: 11px; color: #64748b;">Order: ${orderId}</p>
          </div>
        </div>

        <div class="grid">
          <div>
            <strong style="color: #475569; font-size: 11px; text-transform: uppercase;">Billed To:</strong>
            <p style="margin: 4px 0; font-weight: 700; font-size: 14px;">${tx.billing_name || 'Valued Customer'}</p>
            <p style="margin: 0; color: #64748b;">Payment Method: ${tx.payment_method || 'Online UPI / Card'}</p>
            <p style="margin: 2px 0; color: #64748b;">Bank Ref / UTR: ${bankRef}</p>
          </div>
          <div style="text-align: right;">
            <strong style="color: #475569; font-size: 11px; text-transform: uppercase;">Transaction ID:</strong>
            <p style="margin: 4px 0; font-family: monospace; font-weight: 700; color: #0f172a;">${txnId}</p>
            <p style="margin: 0; color: #15803d; font-weight: 600;">Status: Completed & Authorized</p>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Description</th>
              <th>HSN / SAC</th>
              <th>Qty</th>
              <th style="text-align: right;">Amount (INR)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>DocuFlow AI ${planName}</strong><br>
                <span style="font-size: 11px; color: #64748b;">30 Days High-Speed Document & Media AI Cloud Suite</span>
              </td>
              <td>998313</td>
              <td>1</td>
              <td style="text-align: right;">₹${subtotal}</td>
            </tr>
          </tbody>
        </table>

        <div class="total-box">
          <div class="total-row">
            <span style="color: #64748b;">Subtotal (Tax Exclusive):</span>
            <span>₹${subtotal}</span>
          </div>
          <div class="total-row">
            <span style="color: #64748b;">CGST (9%):</span>
            <span>₹${cgst}</span>
          </div>
          <div class="total-row">
            <span style="color: #64748b;">SGST (9%):</span>
            <span>₹${sgst}</span>
          </div>
          <div class="total-row grand-total">
            <span>Total Paid:</span>
            <span style="color: #15803d;">₹${amount.toFixed(2)}</span>
          </div>
        </div>

        <div class="footer">
          This is a computer-generated official GST tax invoice and requires no physical signature.<br>
          DocuFlow AI Support: support@docuflowai.com | www.docuflowai.com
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
  toast.success('Official Tax Invoice opened for printing/downloading!');
}
