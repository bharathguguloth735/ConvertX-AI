import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PaymentModal } from '../PaymentModal';
import { useAuthStore } from '@/store/authStore';

vi.mock('@/api/client', () => ({
  default: {
    post: vi.fn().mockResolvedValue({
      data: {
        order_id: 'order_test_123',
        key_id: 'rzp_test_123',
        amount_paise: 49900,
      },
    }),
  },
}));

describe('PaymentModal responsive mobile layout', () => {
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
});
