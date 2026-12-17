import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PaymentModal } from '../PaymentModal';
import { useAuthStore } from '@/store/authStore';
import apiClient from '@/api/client';

vi.mock('@/api/client', () => ({
  default: {
    post: vi.fn().mockResolvedValue({
      data: {
        order_id: 'order_test_123',
        razorpay_order_id: 'rzp_ord_123',
        razorpay_key_id: 'rzp_test_123',
        amount: 499,
      },
    }),
  },
}));

describe('PaymentModal responsive mobile layout & failure logging', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: 'tok',
      user: {
        id: 'u1',
        email: 'user@example.com',
        username: 'testuser',
        full_name: 'Test User',
        role: 'user',
        plan: 'free',
        is_active: true,
        is_email_verified: true,
      } as any,
    });
  });

  it('removes checkout header SSL/Razorpay pills and keeps channels, refund guarantee, and modal footer cleanly aligned', async () => {
    render(
      <PaymentModal
        isOpen
        onClose={vi.fn()}
        plan={{ id: 'pro', name: 'Pro', price: 499 }}
        onPaymentSuccess={vi.fn()}
      />
    );

    const title = await screen.findByText('ConvertXAI Checkout');
    expect(screen.queryByText('256-Bit SSL')).not.toBeInTheDocument();
    expect(screen.queryByText('Razorpay Secured')).not.toBeInTheDocument();

    const headerGroup = title.closest('.flex.items-center');
    const iconBox = headerGroup?.querySelector('.w-10.h-10');
    expect(iconBox?.className).toContain('shrink-0');

    const channelsHeading = screen.getByText('Channels Supported by Razorpay:');
    const pciBadge = screen.getByText('PCI-DSS L1');
    expect(pciBadge.className).toContain('whitespace-nowrap');
    expect(pciBadge.className).toContain('shrink-0');
    expect(screen.getByText('UPI, GPay & PhonePe')).toBeInTheDocument();
    expect(screen.getByText('50+ NetBanking')).toBeInTheDocument();

    const channelsGrid = channelsHeading.closest('.space-y-2')?.querySelector('.grid');
    expect(channelsGrid?.className).toContain('grid-cols-1');
    expect(channelsGrid?.className).toContain('min-[440px]:grid-cols-2');

    const refundText = screen.getByText('Instant activation • 7-day refund guarantee');
    expect(refundText.className).toContain('min-[380px]:whitespace-nowrap');
  });

  it('records failed Razorpay payments via /payments/record-failure', async () => {
    const handlers: Record<string, (payload: any) => void> = {};
    (window as any).Razorpay = vi.fn().mockImplementation(() => ({
      on: (eventName: string, cb: (payload: any) => void) => {
        handlers[eventName] = cb;
      },
      open: () => {
        handlers['payment.failed']?.({
          error: {
            code: 'GATEWAY_ERROR',
            description: 'Payment declined by bank',
            reason: 'payment_declined',
            step: 'payment_authentication',
            source: 'issuer',
            metadata: { order_id: 'rzp_ord_123', payment_id: 'pay_fail_999' },
          },
        });
      },
    }));

    render(
      <PaymentModal
        isOpen
        onClose={vi.fn()}
        plan={{ id: 'pro', name: 'Pro', price: 499 }}
        onPaymentSuccess={vi.fn()}
      />
    );

    const payBtn = await screen.findByRole('button', { name: /Pay ₹499 with Razorpay/i });
    fireEvent.click(payBtn);

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(
        '/payments/record-failure',
        expect.objectContaining({
          order_id: 'rzp_ord_123',
          transaction_id: 'pay_fail_999',
          plan_id: 'pro',
          error_code: 'GATEWAY_ERROR',
          error_description: 'Payment declined by bank',
        })
      );
    });
  });
});
