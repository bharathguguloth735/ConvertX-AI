import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import PricingPage from '../company/PricingPage';
import SubscriptionPage from '../SubscriptionPage';
import { useAuthStore } from '@/store/authStore';
import apiClient from '@/api/client';

vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => {
  const fn: any = vi.fn();
  fn.success = vi.fn();
  fn.error = vi.fn();
  return { default: fn };
});

describe('Student Pricing End-to-End Flow (PricingPage & SubscriptionPage)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: 'tok_stu',
      user: {
        id: 'u_stu_flow',
        email: 'rahul@college.edu',
        username: 'rahul_stu',
        full_name: 'Rahul Sharma',
        role: 'user',
        plan: 'free',
        is_active: true,
        is_email_verified: true,
        conversions_used: 0,
        ai_requests_used: 0,
        storage_used_bytes: 0,
      } as any,
    });
  });

  function wrap(ui: React.ReactElement, route = '/pricing') {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </QueryClientProvider>
    );
  }

  it('opens real StudentProgramModal on PricingPage without crashing, verifies ID, and opens PaymentModal at ₹99', async () => {
    (apiClient.get as any).mockImplementation((url: string) => {
      if (url === '/auth/me') {
        return Promise.resolve({ data: useAuthStore.getState().user });
      }
      if (url === '/student/status') {
        return Promise.resolve({ data: { verified: false, is_eligible_for_9_rupees: false, status: 'not_submitted' } });
      }
      return Promise.resolve({ data: null });
    });

    (apiClient.post as any).mockImplementation((url: string) => {
      if (url === '/student/verify-id') {
        return Promise.resolve({
          data: {
            success: true,
            status: 'approved',
            confidence: 0.88,
            message: 'Congratulations! Your student ID card has been verified automatically. ₹99 Student Plan unlocked!',
            student_name: 'Rahul Sharma',
            college_name: 'NIT Warangal',
          },
        });
      }
      if (url === '/payments/create-order') {
        return Promise.resolve({
          data: {
            order_id: 'CNTAI_ORD_STU_99',
            order_token: 'tok_ord_99',
            razorpay_order_id: 'order_rzp_99',
            razorpay_key_id: 'rzp_test_stu',
            amount: 99,
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    wrap(<PricingPage />);

    expect(await screen.findByText('STUDENT OFFER (₹99)')).toBeInTheDocument();
    const verifyCardBtn = screen.getByRole('button', { name: 'Verify ID for ₹99' });
    fireEvent.click(verifyCardBtn);

    expect(await screen.findByText(/Verify Student ID & Get Pro for/i)).toBeInTheDocument();

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(['png'], 'id_card.png', { type: 'image/png' })] },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. IIT Delhi/i), { target: { value: 'NIT Warangal' } });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. 21BCE0412/i), { target: { value: '21BCE0412' } });
    const consentCheckbox = screen.getByRole('checkbox', { name: /explicit affirmative consent under the Data Protection Act/i });
    expect(consentCheckbox.className).toContain('w-6');
    expect(consentCheckbox.className).toContain('h-6');
    expect(consentCheckbox.className).toContain('shrink-0');
    fireEvent.click(consentCheckbox);

    fireEvent.click(screen.getByRole('button', { name: /Verify Student ID & Unlock ₹99 Plan/i }));

    expect(await screen.findByText(/Student ID Verified!/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Proceed to ₹99 Checkout/i }));

    expect(await screen.findByText('ConvertXAI Checkout')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pay ₹99 with Razorpay/i })).toBeInTheDocument();
  });

  it('SubscriptionPage charges ₹99 (not ₹9) for verified students and after modal approval', async () => {
    (apiClient.get as any).mockImplementation((url: string) => {
      if (url === '/auth/me') {
        return Promise.resolve({ data: useAuthStore.getState().user });
      }
      if (url === '/student/status') {
        return Promise.resolve({ data: { verified: true, is_eligible_for_9_rupees: true, status: 'approved' } });
      }
      if (url === '/payments/history') {
        return Promise.resolve({ data: { transactions: [] } });
      }
      return Promise.resolve({ data: null });
    });

    (apiClient.post as any).mockResolvedValue({
      data: {
        order_id: 'CNTAI_ORD_SUB_99',
        order_token: 'tok_sub_99',
        razorpay_order_id: 'order_sub_99',
        razorpay_key_id: 'rzp_test_stu',
        amount: 99,
      },
    });

    wrap(<SubscriptionPage />, '/dashboard/subscription');

    const claimBtns = await screen.findAllByRole('button', { name: /Claim .*₹99/i });
    fireEvent.click(claimBtns[0]);

    expect(await screen.findByText('ConvertXAI Checkout')).toBeInTheDocument();
    expect(screen.getByText('₹99.00')).toBeInTheDocument();
    expect(screen.queryByText('₹9.00')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Pay ₹99 with Razorpay/i })).toBeInTheDocument();
    });
  });
});
