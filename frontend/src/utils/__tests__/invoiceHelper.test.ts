import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { downloadTaxInvoice } from '../invoiceHelper';
import toast from 'react-hot-toast';

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('invoiceHelper utility', () => {
  let mockWindow: any;
  let createdBlobContent: string = '';

  beforeEach(() => {
    vi.clearAllMocks();
    createdBlobContent = '';
    mockWindow = {
      focus: vi.fn(),
      print: vi.fn(),
    };

    // Capture Blob contents
    const originalBlob = globalThis.Blob;
    vi.spyOn(globalThis, 'Blob').mockImplementation((blobParts?: any, options?: any) => {
      if (blobParts && blobParts[0]) {
        createdBlobContent = String(blobParts[0]);
      }
      return new originalBlob(blobParts, options);
    });

    // Polyfill URL.createObjectURL for jsdom environment
    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => 'blob:http://localhost/mock-blob-url');
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost/mock-blob-url');
    }

    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('generates official invoice HTML without GSTIN/PAN and with CNTAI prefixes', () => {
    vi.spyOn(window, 'open').mockReturnValue(mockWindow as any);

    downloadTaxInvoice({
      plan: 'pro',
      amount: 499,
      transaction_id: 'TXN_DF_12345',
      order_id: 'DF_ORD_999',
      billing_name: 'Alex Morgan',
    });

    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(window.open).toHaveBeenCalledWith('blob:http://localhost/mock-blob-url', '_blank');
    expect(toast.success).toHaveBeenCalledWith('Official Invoice opened for printing/downloading!');

    // Asserts GSTIN and PAN are completely removed
    expect(createdBlobContent).not.toContain('GSTIN');
    expect(createdBlobContent).not.toContain('PAN');
    expect(createdBlobContent).not.toContain('29AAACD4918K1ZZ');
    expect(createdBlobContent).not.toContain('AAACD4918K');

    // Asserts CNTAI transaction and order numbering
    expect(createdBlobContent).toContain('TXN_CNTAI_12345');
    expect(createdBlobContent).toContain('CNTAI_ORD_999');
    expect(createdBlobContent).toContain('INV-CNTAI-2026-');

    // Asserts clean branding without duplicate AI
    expect(createdBlobContent).toContain('ConvertX<span>AI</span>');
    expect(createdBlobContent).not.toContain('ConvertXAI <span>AI</span>');
    expect(createdBlobContent).toContain('Hyderabad, India');
    expect(createdBlobContent).not.toContain('Bengaluru');
    expect(createdBlobContent).not.toContain('560034');
  });

  it('correctly creates blob url for Student tier (₹99)', () => {
    vi.spyOn(window, 'open').mockReturnValue(mockWindow as any);

    downloadTaxInvoice({
      plan: 'student',
      amount: 99,
      transaction_id: 'CNTAI_STUDENT_001',
    });

    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(window.open).toHaveBeenCalledWith('blob:http://localhost/mock-blob-url', '_blank');
    expect(createdBlobContent).toContain('TXN_CNTAI_STUDENT_001');
    expect(createdBlobContent).toContain('₹99.00');
  });

  it('falls back to programmatic anchor download when browser popup blocker prevents window.open', () => {
    vi.spyOn(window, 'open').mockReturnValue(null);
    const clickSpy = vi.fn();
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      if (tagName === 'a') {
        return {
          set href(_val: string) {},
          set download(_val: string) {},
          click: clickSpy,
        } as any;
      }
      return document.createElement(tagName);
    });

    downloadTaxInvoice({
      plan: 'pro',
      amount: 499,
    });

    expect(clickSpy).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('Official Invoice opened for printing/downloading!');
  });

  it('defaults enterprise plan price to ₹4999, includes 18% GST breakdown, and escapes billing HTML', () => {
    vi.spyOn(window, 'open').mockReturnValue(mockWindow as any);

    downloadTaxInvoice({
      plan: 'enterprise',
      billing_name: '<script>alert(1)</script> Org',
    });

    expect(createdBlobContent).toContain('₹4999.00');
    expect(createdBlobContent).toContain('GST (18% Included)');
    expect(createdBlobContent).not.toContain('GSTIN');
    expect(createdBlobContent).not.toContain('<script>alert(1)</script>');
    expect(createdBlobContent).toContain('&lt;script&gt;alert(1)&lt;/script&gt; Org');
  });

  it('renders REFUNDED badge and source refund status for refunded transactions', () => {
    vi.spyOn(window, 'open').mockReturnValue(mockWindow as any);

    downloadTaxInvoice({
      transaction_id: 'pay_refund_1',
      created_at: '2026-12-17T21:00:00Z',
      plan: 'pro',
      amount: 499,
      currency: 'INR',
      payment_method: 'Razorpay',
      billing_name: 'Test User',
      status: 'refunded',
    });

    expect(createdBlobContent).toContain('INVOICE - REFUNDED');
    expect(createdBlobContent).toContain('Status: Refunded to Original Source');
  });
});
