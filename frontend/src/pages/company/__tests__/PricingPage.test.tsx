import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PricingPage from '../PricingPage';
import { useAuthStore } from '@/store/authStore';
import apiClient from '@/api/client';

vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { verified: false, is_eligible_for_9_rupees: false } }),
    post: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/components/payment/PaymentModal', () => ({
  PaymentModal: ({ isOpen, plan }: any) =>
    isOpen ? <div data-testid="payment-modal">Checkout: {plan?.name}</div> : null,
}));

vi.mock('@/components/student/StudentProgramModal', () => ({
  StudentProgramModal: ({ isOpen }: any) =>
    isOpen ? <div data-testid="student-modal">Student Modal</div> : null,
}));

function renderPricing() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PricingPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('PricingPage Tier Locking & Blocked Cursor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('marks Student plan as Already Current Plan with blocked cursor while keeping Pro/Business/Enterprise selectable', async () => {
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: null,
      user: {
        id: 'u_stu',
        email: 'stu@example.com',
        username: 'student_u',
        role: 'user',
        plan: 'student',
        is_active: true,
        is_email_verified: true,
      } as any,
    });

    renderPricing();

    const lowerBtn = await screen.findByRole('button', { name: /Included in Student Tier/i });
    const currentBtn = screen.getByRole('button', { name: /Already Current Plan/i });
    const upgradeBusinessBtn = screen.getByRole('button', { name: /Upgrade to Business/i });
    const upgradeEnterpriseBtn = screen.getByRole('button', { name: /Upgrade to Enterprise/i });

    expect(lowerBtn).toBeDisabled();
    expect(lowerBtn.className).toContain('cursor-not-allowed');
    expect(currentBtn).toBeDisabled();
    expect(currentBtn.className).toContain('cursor-not-allowed');

    // Clicking disabled lower or current card must NOT open checkout or student modal
    fireEvent.click(currentBtn);
    fireEvent.click(lowerBtn);
    expect(screen.queryByTestId('payment-modal')).toBeNull();
    expect(screen.queryByTestId('student-modal')).toBeNull();

    // Higher tiers remain selectable
    expect(upgradeBusinessBtn).toBeEnabled();
    expect(upgradeBusinessBtn.className).toContain('cursor-pointer');
    expect(upgradeEnterpriseBtn).toBeEnabled();

    fireEvent.click(upgradeBusinessBtn);
    await waitFor(() => {
      expect(screen.getByTestId('payment-modal')).toHaveTextContent('Checkout: Business');
    });
  });

  it('locks all 5 plan buttons with cursor-not-allowed when user has Enterprise tier', async () => {
    (apiClient.get as any).mockResolvedValue({ data: { verified: false, is_eligible_for_9_rupees: false } });
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: null,
      user: {
        id: 'u_ent',
        email: 'ent@example.com',
        username: 'ent_u',
        role: 'admin',
        plan: 'enterprise',
        is_active: true,
        is_email_verified: true,
      } as any,
    });

    renderPricing();

    const includedButtons = await screen.findAllByRole('button', { name: /Included in Enterprise Tier/i });
    const finalTierBtn = screen.getByRole('button', { name: /Already Current Plan • Final Tier/i });

    expect(includedButtons).toHaveLength(4);
    for (const btn of includedButtons) {
      expect(btn).toBeDisabled();
      expect(btn.className).toContain('cursor-not-allowed');
    }
    expect(finalTierBtn).toBeDisabled();
    expect(finalTierBtn.className).toContain('cursor-not-allowed');

    // Enterprise VIP banner present without pink-purple gradient
    expect(screen.getByText('Enterprise VIP Plan Active')).toBeInTheDocument();
  });

  it('renders ₹0/forever on Free card and omits Detailed Plan Comparison section for all users', async () => {
    useAuthStore.setState({ isAuthenticated: false, accessToken: null, user: null });
    renderPricing();

    expect(await screen.findByText('₹0')).toBeInTheDocument();
    expect(screen.getByText('/forever')).toBeInTheDocument();
    expect(screen.queryByText(/Regular ₹499\/mo/i)).not.toBeInTheDocument();
    const proHeading = screen.getByRole('heading', { level: 3, name: /^Pro$/i });
    expect(proHeading.querySelector('.lucide-crown')).toBeNull();
    expect(screen.queryByText(/Detailed Plan Comparison/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('pricing-comparison-slider')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pricing-comparison-slide-controls')).not.toBeInTheDocument();
  });

  it('navigates to Home (/) when clicking Get Started Free', async () => {
    useAuthStore.setState({ isAuthenticated: false, accessToken: null, user: null });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/pricing']}>
          <Routes>
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/" element={<div data-testid="home-page">ConvertXAI Home</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const freeBtn = await screen.findByRole('button', { name: 'Get Started Free' });
    fireEvent.click(freeBtn);

    expect(await screen.findByTestId('home-page')).toBeInTheDocument();
  });

  it('shows STUDENT OFFER (₹99) when unverified and switches to ID VERIFIED (₹99) + Claim for ₹99 once verified', async () => {
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: 'tok',
      user: {
        id: 'u_free_student',
        email: 'student.candidate@example.com',
        username: 'student_candidate',
        role: 'user',
        plan: 'free',
        is_active: true,
        is_email_verified: true,
      } as any,
    });

    (apiClient.get as any).mockImplementation((url: string) => {
      if (url === '/student/status') {
        return Promise.resolve({ data: { verified: false, is_eligible_for_9_rupees: false, status: 'not_submitted' } });
      }
      return Promise.resolve({ data: null });
    });

    const { unmount } = renderPricing();
    expect(await screen.findByText('STUDENT OFFER (₹99)')).toBeInTheDocument();
    expect(screen.queryByText('ID VERIFIED (₹99)')).not.toBeInTheDocument();
    expect(screen.getAllByText(/100 AI Credits/i).length).toBeGreaterThanOrEqual(2);

    const verifyBtn = screen.getByRole('button', { name: /Verify ID for ₹99$/i });
    fireEvent.click(verifyBtn);
    expect(await screen.findByTestId('student-modal')).toBeInTheDocument();
    unmount();

    // While pending Admin review, subscribing to Student plan is blocked and notice is displayed
    (apiClient.get as any).mockImplementation((url: string) => {
      if (url === '/student/status') {
        return Promise.resolve({
          data: { verified: false, is_eligible_for_9_rupees: false, status: 'pending_review' },
        });
      }
      return Promise.resolve({ data: null });
    });

    const { unmount: unmountPending } = renderPricing();
    expect(await screen.findByText('PENDING ADMIN REVIEW')).toBeInTheDocument();
    expect(screen.getByText(/Please wait 2 to 4 hours for Admin approval/i)).toBeInTheDocument();
    const pendingCardBtn = screen.getByRole('button', { name: /Pending Approval \(2–4 hrs\)/i });
    expect(pendingCardBtn).toBeDisabled();
    fireEvent.click(pendingCardBtn);
    expect(screen.queryByTestId('payment-modal')).toBeNull();
    unmountPending();

    (apiClient.get as any).mockImplementation((url: string) => {
      if (url === '/student/status') {
        return Promise.resolve({ data: { verified: true, is_eligible_for_9_rupees: true, status: 'approved' } });
      }
      return Promise.resolve({ data: null });
    });

    renderPricing();
    expect(await screen.findByText('ID VERIFIED (₹99)')).toBeInTheDocument();
    const claimBtn = await screen.findByRole('button', { name: /Claim for ₹99/i });
    fireEvent.click(claimBtn);
    expect(await screen.findByTestId('payment-modal')).toHaveTextContent('Checkout: Student');
  });

  it('redirects unauthenticated users to login when selecting Pro and auto-opens checkout upon return', async () => {
    useAuthStore.setState({ isAuthenticated: false, accessToken: null, user: null });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const { unmount } = render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/pricing']}>
          <Routes>
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/login" element={<div data-testid="login-redirect-page">Login Page</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const upgradeProBtn = await screen.findByRole('button', { name: /Upgrade to Pro/i });
    fireEvent.click(upgradeProBtn);
    expect(await screen.findByTestId('login-redirect-page')).toBeInTheDocument();
    unmount();

    // After signing in and returning with ?tier=pro&checkout=true, checkout modal opens automatically
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: 'tok_back',
      user: {
        id: 'u_back',
        email: 'back@example.com',
        username: 'back_u',
        role: 'user',
        plan: 'free',
        is_active: true,
        is_email_verified: true,
      } as any,
    });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/pricing?tier=pro&checkout=true']}>
          <Routes>
            <Route path="/pricing" element={<PricingPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByTestId('payment-modal')).toHaveTextContent('Checkout: Pro');
  });
});
