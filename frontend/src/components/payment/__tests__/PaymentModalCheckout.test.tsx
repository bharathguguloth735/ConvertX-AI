import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { PaymentModal } from '../PaymentModal';
import { useAuthStore } from '@/store/authStore';
import apiClient from '@/api/client';
import toast from 'react-hot-toast';

vi.mock('@/api/client', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => {
  const fn: any = vi.fn();
  fn.success = vi.fn();
  fn.error = vi.fn();
  return { default: fn };
});

describe('PaymentModal Checkout Resilience & Mobile Recovery', () => {
  const proPlan = {
    id: 'pro',
    name: 'Pro',
    price: 499,
    features: [{ label: '1,000 conversions / month', included: true }],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: 'tok_checkout',
      user: {
        id: 'u_chk',
        email: 'chk@example.com',
        username: 'chk_user',
        full_name: 'Checkout User',
        role: 'user',
        plan: 'free',
        is_active: true,
        is_email_verified: true,
      } as any,
    });
  });

  it('shows order error with Retry button and refuses to launch Razorpay when create-order fails', async () => {
    const razorpayConstructor = vi.fn();
    (window as any).Razorpay = razorpayConstructor;

    (apiClient.post as any).mockRejectedValueOnce({
      response: {
        status: 403,
        data: { detail: 'Your Student ID application is pending Admin review.' },
      },
    });

    render(
      <PaymentModal
        isOpen={true}
        onClose={vi.fn()}
        plan={proPlan}
        onPaymentSuccess={vi.fn()}
      />
    );

    expect(
      await screen.findByText('Your Student ID application is pending Admin review.')
    ).toBeInTheDocument();
    const retryBtn = screen.getByRole('button', { name: /Retry Order/i });
    expect(retryBtn).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pay ₹499 with Razorpay/i })).toBeDisabled();
    expect(razorpayConstructor).not.toHaveBeenCalled();

    // Retry succeeds with valid order
    (apiClient.post as any).mockResolvedValueOnce({
      data: {
        order_id: 'CNTAI_ORD_RETRY',
        order_token: 'tok_retry',
        razorpay_order_id: 'order_retry_123',
        razorpay_key_id: 'rzp_test_retry',
        amount: 499,
      },
    });

    fireEvent.click(retryBtn);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Pay ₹499 with Razorpay/i })).toBeEnabled();
    });
  });

  it('omits fake default phone prefill and recovers paid mobile UPI orders on modal dismiss', async () => {
    let capturedOptions: any = null;
    (window as any).Razorpay = vi.fn((opts: any) => {
      capturedOptions = opts;
      return { on: vi.fn(), open: vi.fn() };
    });

    (apiClient.post as any).mockResolvedValueOnce({
      data: {
        order_id: 'CNTAI_ORD_MOB',
        order_token: 'tok_mob',
        razorpay_order_id: 'order_mob_456',
        razorpay_key_id: 'rzp_test_mob',
        amount: 499,
      },
    });

    (apiClient.get as any).mockResolvedValueOnce({
      data: {
        status: 'paid',
        reconciled: true,
        transaction_id: 'pay_mob_recovered_789',
        order_id: 'order_mob_456',
        plan: 'pro',
        amount: 499,
        timestamp: '18 Dec 2026, 02:50 AM',
      },
    });

    const onPaymentSuccess = vi.fn();
    render(
      <PaymentModal
        isOpen={true}
        onClose={vi.fn()}
        plan={proPlan}
        onPaymentSuccess={onPaymentSuccess}
      />
    );

    const payBtn = await screen.findByRole('button', { name: /Pay ₹499 with Razorpay/i });
    await waitFor(() => expect(payBtn).toBeEnabled());
    fireEvent.click(payBtn);

    await waitFor(() => expect(capturedOptions).not.toBeNull());
    expect(capturedOptions.prefill.contact).toBeUndefined();

    // Simulate mobile UPI app switch dismiss where payment actually succeeded
    await act(async () => {
      await capturedOptions.modal.ondismiss();
    });

    expect(apiClient.get).toHaveBeenCalledWith('/payments/status/order_mob_456');
    await waitFor(() => {
      expect(onPaymentSuccess).toHaveBeenCalled();
      expect(useAuthStore.getState().user?.plan).toBe('pro');
      expect(useAuthStore.getState().user?.conversions_used).toBe(0);
      expect(useAuthStore.getState().user?.ai_requests_used).toBe(0);
      expect(toast.success).toHaveBeenCalled();
    });
  });
});
