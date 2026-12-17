import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AdminRefundModal, AdminRefundDetailsModal } from '../AdminRefundModal';

type RefundTx = NonNullable<React.ComponentProps<typeof AdminRefundDetailsModal>['transaction']>;

function makeTx(overrides: Partial<RefundTx>): RefundTx {
  return {
    id: 'tx_1',
    transaction_id: 'pay_test_1',
    user_id: 'usr_12345678',
    user_email: 'buyer@example.com',
    billing_email: 'buyer@example.com',
    plan: 'pro',
    amount: 499,
    currency: 'INR',
    payment_method: 'Razorpay',
    status: 'success',
    created_at: '2026-12-17T20:00:00Z',
    refunded_amount: 0,
    ...overrides,
  } as RefundTx;
}

describe('AdminRefundModal & AdminRefundDetailsModal hook stability', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('transitions AdminRefundDetailsModal cleanly from closed/null to open failed transaction without hook errors', () => {
    const failedTx = makeTx({
      id: 'tx_failed_1',
      transaction_id: 'pay_UDFfroZi5OAgzt',
      status: 'failed',
      amount: 1999,
      currency: 'INR',
      plan: 'business',
      billing_email: 'b@example.com',
      user_id: 'u1_abcdef12',
      metadata_json: JSON.stringify({
        failure: {
          error_code: 'BAD_REQUEST_ERROR',
          error_description: 'Temporary issue',
        },
      }),
    });

    const { rerender, container } = render(
      <AdminRefundDetailsModal isOpen={false} onClose={vi.fn()} transaction={null} />
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <AdminRefundDetailsModal isOpen={true} onClose={vi.fn()} transaction={failedTx} />
    );

    expect(screen.getByText(/Failed Payment & Gateway Record/i)).toBeInTheDocument();
    expect(screen.getByText(/Temporary issue/i)).toBeInTheDocument();
    expect(screen.getByText(/BAD_REQUEST_ERROR/i)).toBeInTheDocument();
  });

  it('transitions AdminRefundModal cleanly from closed/null to open and resets state across transactions', () => {
    const txA = makeTx({
      id: 'tx_a',
      transaction_id: 'pay_a',
      amount: 499,
      plan: 'pro',
    });
    const txB = makeTx({
      id: 'tx_b',
      transaction_id: 'pay_b',
      amount: 1999,
      plan: 'business',
    });

    const { rerender, container } = render(
      <AdminRefundModal
        isOpen={false}
        onClose={vi.fn()}
        transaction={null}
        onConfirmRefund={vi.fn().mockResolvedValue(undefined)}
        isSubmitting={false}
      />
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <AdminRefundModal
        isOpen={true}
        onClose={vi.fn()}
        transaction={txA}
        onConfirmRefund={vi.fn().mockResolvedValue(undefined)}
        isSubmitting={false}
      />
    );
    expect(screen.getByText(/pay_a/i)).toBeInTheDocument();

    rerender(
      <AdminRefundModal
        isOpen={true}
        onClose={vi.fn()}
        transaction={txB}
        onConfirmRefund={vi.fn().mockResolvedValue(undefined)}
        isSubmitting={false}
      />
    );
    expect(screen.getByText(/pay_b/i)).toBeInTheDocument();
  });
});
