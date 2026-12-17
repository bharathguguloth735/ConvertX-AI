import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import apiClient from '@/api/client';
import { AdminCreditsView } from '../AdminCreditsView';
import { AdminLoginActivityView } from '../AdminLoginActivityView';
import AdminPage from '@/pages/AdminPage';
import { useAuthStore } from '@/store/authStore';

if (typeof globalThis.ResizeObserver === 'undefined' || !globalThis.ResizeObserver.prototype?.observe) {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('AdminCreditsView', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders user credit balances, activity ledger, and guest trials, and resets user credits', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        summary: {
          total_users: 2,
          total_credits_consumed: 18,
          users_using_credits: 1,
          users_exhausted: 1,
          users_near_limit: 0,
          unlimited_users: 1,
          total_ai_requests: 6,
          ai_requests_24h: 4,
          guest_trials_total: 1,
          guest_trials_active: 0,
          guest_trials_exhausted: 1,
        },
        total: 2,
        page: 1,
        per_page: 20,
        users: [
          {
            id: 'u1',
            email: 'alice@example.com',
            username: 'alice',
            full_name: 'Alice Tester',
            role: 'user',
            plan: 'free',
            plan_name: 'Free',
            is_active: true,
            is_unlimited: false,
            credits_used: 20,
            credits_limit: 20,
            credits_remaining: 0,
            usage_pct: 100,
            status: 'exhausted',
            last_login_at: '2026-11-28T10:00:00',
          },
          {
            id: 'admin1',
            email: 'admin@example.com',
            username: 'admin',
            full_name: 'Admin User',
            role: 'admin',
            plan: 'enterprise',
            plan_name: 'Admin',
            is_active: true,
            is_unlimited: true,
            credits_used: 3,
            credits_limit: -1,
            credits_remaining: -1,
            usage_pct: 0,
            status: 'unlimited',
            last_login_at: '2026-11-28T10:05:00',
          },
        ],
        recent_activity: [
          {
            id: 'act1',
            user_id: 'u1',
            username: 'alice',
            email: 'alice@example.com',
            plan: 'free',
            process: 'summarize',
            label: 'Summarize Document',
            tool_id: 'summarize',
            credits: 2,
            prompt_preview: 'Quarterly summary notes',
            created_at: '2026-11-28T10:02:00',
          },
        ],
        guest_trials: [
          {
            sid: 'gt_guest1234567890',
            sid_preview: 'gt_guest1234...',
            upload_used: true,
            questions_used: 1,
            processes_completed: 1,
            docs_count: 1,
            exhausted: true,
            last_process: 'ask_document',
            updated_at: '2026-11-28T09:50:00',
          },
        ],
        process_definitions: {
          summarize: { cost: 2, label: 'Summarize Document', tool_id: 'summarize' },
        },
      },
    } as any);

    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({
      data: { status: 'updated' },
    } as any);

    renderWithQuery(<AdminCreditsView />);

    await waitFor(() => {
      expect(screen.getByText('AI Credit System & Usage Tracker')).toBeInTheDocument();
    });

    expect(screen.getByText('Alice Tester')).toBeInTheDocument();
    expect(screen.getAllByText('Exhausted').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Admin User')).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledWith(
      '/admin/credits/overview',
      expect.objectContaining({ params: expect.any(Object) })
    );

    // Click Reset on Alice's row
    const resetButtons = screen.getAllByRole('button', { name: /Reset/i });
    fireEvent.click(resetButtons[0]);

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/admin/credits/users/u1', {
        action: 'reset',
        amount: 0,
        reason: 'Admin full credit reset',
      });
    });

    // Switch to Recent Credit Usage sub-tab
    fireEvent.click(screen.getByRole('button', { name: /Recent Credit Usage/i }));
    expect(await screen.findByText('Quarterly summary notes')).toBeInTheDocument();
    expect(screen.getByText('-2 cr')).toBeInTheDocument();

    // Switch to Guest Trials sub-tab
    fireEvent.click(screen.getByRole('button', { name: /Guest Trials/i }));
    expect(await screen.findByText('gt_guest1234...')).toBeInTheDocument();
    expect(screen.getByText('Trial Exhausted')).toBeInTheDocument();
  });
});

describe('AdminLoginActivityView', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('displays successful, failed, and locked login attempts and supports status filtering', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        summary: {
          total_attempts: 3,
          success_count: 1,
          failed_count: 1,
          locked_count: 1,
          attempts_24h: 3,
          failed_24h: 2,
          unique_failed_ips: 2,
        },
        total: 3,
        page: 1,
        per_page: 25,
        items: [
          {
            id: 'l1',
            user_id: 'u1',
            identifier: 'alice@example.com',
            matched_username: 'alice',
            matched_email: 'alice@example.com',
            matched_role: 'user',
            auth_method: 'password',
            status: 'success',
            failure_reason: null,
            ip_address: '127.0.0.1',
            user_agent: 'Mozilla/5.0 Chrome/128.0',
            created_at: '2026-11-28T10:10:00',
          },
          {
            id: 'l2',
            user_id: null,
            identifier: 'intruder@unknown.test',
            matched_username: null,
            auth_method: 'password',
            status: 'failed',
            failure_reason: 'unknown_account',
            ip_address: '198.51.100.42',
            user_agent: 'curl/8.4.0',
            created_at: '2026-11-28T10:12:00',
          },
          {
            id: 'l3',
            user_id: 'u1',
            identifier: 'alice@example.com',
            matched_username: 'alice',
            matched_role: 'user',
            auth_method: 'password',
            status: 'locked',
            failure_reason: 'account_locked',
            ip_address: '203.0.113.19',
            user_agent: 'Mozilla/5.0 Edg/128.0',
            created_at: '2026-11-28T10:15:00',
          },
        ],
      },
    } as any);

    renderWithQuery(<AdminLoginActivityView />);

    await waitFor(() => {
      expect(screen.getByText('Login Activity & Failed Login Attempts')).toBeInTheDocument();
    });

    expect(screen.getByText('intruder@unknown.test')).toBeInTheDocument();
    expect(screen.getByText('No matching registered user')).toBeInTheDocument();
    expect(screen.getByText('Account does not exist')).toBeInTheDocument();
    expect(screen.getByText('Locked out (brute-force protection)')).toBeInTheDocument();
    expect(screen.getByText('198.51.100.42')).toBeInTheDocument();

    // Filter to Failed Logins
    fireEvent.click(screen.getByRole('button', { name: 'Failed Logins' }));

    await waitFor(() => {
      expect(getSpy).toHaveBeenLastCalledWith(
        '/admin/security/login-attempts',
        expect.objectContaining({
          params: expect.objectContaining({ status: 'failed' }),
        })
      );
    });
  });

  it('exposes Credit System and Login & Failed Logins tabs in AdminPage navigation', async () => {
    useAuthStore.setState({
      user: {
        id: 'adm1',
        email: 'admin@convertxai.local',
        username: 'admin',
        role: 'admin',
        plan: 'enterprise',
        is_active: true,
        is_email_verified: true,
      },
      accessToken: 'tok',
      isAuthenticated: true,
    });

    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url.includes('/admin/credits/overview')) {
        return {
          data: {
            summary: {
              total_users: 1,
              total_credits_consumed: 0,
              users_using_credits: 0,
              users_exhausted: 0,
              users_near_limit: 0,
              unlimited_users: 1,
              total_ai_requests: 0,
              ai_requests_24h: 0,
              guest_trials_total: 0,
              guest_trials_active: 0,
              guest_trials_exhausted: 0,
            },
            total: 0,
            page: 1,
            per_page: 20,
            users: [],
            recent_activity: [],
            guest_trials: [],
            process_definitions: {},
          },
        } as any;
      }
      if (url.includes('/admin/security/login-attempts')) {
        return {
          data: {
            summary: {
              total_attempts: 0,
              success_count: 0,
              failed_count: 0,
              locked_count: 0,
              attempts_24h: 0,
              failed_24h: 0,
              unique_failed_ips: 0,
            },
            total: 0,
            page: 1,
            per_page: 25,
            items: [],
          },
        } as any;
      }
      return {
        data: {
          users: {
            total: 1,
            active: 1,
            disabled: 0,
            new_today: 0,
            new_this_week: 1,
            new_this_month: 1,
            daily_trend: [],
            monthly_trend: [],
          },
          revenue: { total: 0, today: 0, mrr: 0, arr: 0, conversion_rate_pct: 0, monthly_trend: [] },
          subscriptions: { by_plan: [] },
          students: { total: 0, approved: 0, pending: 0, rejected: 0, verification_rate_pct: 0, top_colleges: [] },
          realtime: { active_sessions: 0, active_jobs: 0, pending_tickets: 0, recent_events: [] },
          jobs: { total: 0, completed: 0, failed: 0, active: 0 },
          top_tools: [],
          files_by_category: [],
        },
      } as any;
    });

    renderWithQuery(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>
    );

    const adminSidebar = screen.getByRole('complementary', { name: /Admin portal sidebar/i });
    expect(adminSidebar.className).toContain('w-72');
    expect(within(adminSidebar).queryByText('Platform Admin')).not.toBeInTheDocument();
    expect(within(adminSidebar).queryByRole('button', { name: /Log ?Out/i })).not.toBeInTheDocument();

    const adminHeader = screen.getByRole('banner');
    expect(adminHeader.className).toContain('w-full');
    expect(adminHeader.className).toContain('h-[68px]');
    expect(screen.queryByText('Administrator Mode')).not.toBeInTheDocument();
    expect(screen.queryByText('SECURE WORKSPACE')).not.toBeInTheDocument();
    expect(within(adminHeader).queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(document.getElementById('admin-search')).toBeInTheDocument();
    expect(document.getElementById('admin-notifications-btn')).toBeInTheDocument();
    expect(within(adminHeader).queryByRole('link', { name: /Workspace/i })).not.toBeInTheDocument();

    const adminProfileBtn = document.getElementById('admin-profile-btn') as HTMLElement;
    expect(adminProfileBtn).toBeInTheDocument();
    expect(adminProfileBtn.className).toContain('h-11');
    expect(adminProfileBtn.textContent).toContain('admin');
    expect(adminProfileBtn.textContent).toContain('Platform Admin');

    fireEvent.click(adminProfileBtn);
    expect(await within(adminHeader).findByRole('button', { name: /Log Out/i })).toBeInTheDocument();
    fireEvent.click(adminProfileBtn);

    const adminMain = screen.getByRole('main');
    expect(within(adminMain).queryByRole('heading', { level: 1, name: 'Dashboard Overview' })).not.toBeInTheDocument();

    const campusHeading = await within(adminMain).findByRole('heading', {
      name: /Student Verification & Campus Distribution/i,
    });
    const campusHeaderRow = campusHeading.closest('.flex.items-center.justify-between') as HTMLElement;
    expect(campusHeaderRow.className).toContain('gap-3');
    const approvedBadges = within(campusHeaderRow).getAllByText(/% Approved/i);
    expect(approvedBadges[0].className).toContain('whitespace-nowrap');
    expect(approvedBadges[0].className).toContain('shrink-0');

    const creditTabButtons = await screen.findAllByRole('button', { name: /Credit System/i });
    expect(creditTabButtons.length).toBeGreaterThan(0);

    const loginTabButtons = screen.getAllByRole('button', { name: /Login & Failed Logins/i });
    expect(loginTabButtons.length).toBeGreaterThan(0);

    fireEvent.click(creditTabButtons[0]);
    expect(within(adminMain).queryByRole('heading', { level: 1, name: 'Credit System' })).not.toBeInTheDocument();
    expect(await screen.findByText('AI Credit System & Usage Tracker')).toBeInTheDocument();

    fireEvent.click(loginTabButtons[0]);
    expect(within(adminMain).queryByRole('heading', { level: 1, name: 'Login & Failed Logins' })).not.toBeInTheDocument();
    expect(await screen.findByText('Login Activity & Failed Login Attempts')).toBeInTheDocument();

    const adminCollapseBtn = within(adminSidebar).getByTestId('sidebar-collapse-toggle');
    fireEvent.click(adminCollapseBtn);
    expect(adminSidebar.getAttribute('data-collapsed')).toBe('true');
    expect(adminSidebar.className).toContain('w-[72px]');
    expect(within(adminSidebar).queryByText('Credit System')).not.toBeInTheDocument();
    expect(within(adminSidebar).getByRole('button', { name: 'Credit System' })).toHaveAttribute(
      'title',
      'Credit System'
    );

    fireEvent.click(within(adminSidebar).getByTestId('sidebar-collapse-toggle'));
    expect(adminSidebar.getAttribute('data-collapsed')).toBe('false');
    expect(adminSidebar.className).toContain('w-72');

    // Verify Admin portal collapsed rail also auto-expands on PC cursor hover over hamburger logo
    fireEvent.click(within(adminSidebar).getByTestId('sidebar-collapse-toggle'));
    expect(adminSidebar.getAttribute('data-collapsed')).toBe('true');
    fireEvent.mouseEnter(within(adminSidebar).getByTestId('sidebar-collapse-toggle'));
    expect(adminSidebar.getAttribute('data-hover-expanded')).toBe('true');
    expect(within(adminSidebar).getByText('Credit System')).toBeInTheDocument();
  });

  it('shows an explicit retry alert in AdminOverview when analytics fails instead of silent zero cards', async () => {
    const { Overview } = await import('../AdminOverview');
    vi.spyOn(apiClient, 'get').mockRejectedValueOnce(new Error('500 Server Error'));

    renderWithQuery(<Overview />);

    expect(await screen.findByText(/Unable to load live platform analytics right now\./i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
  });

  it('filters All, Success, Failed, and Refunded payments with counts and shows failed payment diagnostics', async () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
    });
    const { PaymentsView } = await import('../AdminJobsAndPayments');
    const mockResponse = {
      summary: { all: 3, success: 1, failed: 1, refunded: 1 },
      items: [
        {
          id: 'p1',
          user_id: 'user_ok_001',
          order_id: 'ord_ok_1',
          transaction_id: 'pay_ok_123',
          plan: 'pro',
          amount: 499,
          currency: 'INR',
          payment_method: 'upi',
          billing_email: 'paid@example.com',
          status: 'success',
          created_at: '2026-12-17T10:00:00',
        },
        {
          id: 'p2',
          user_id: 'user_fail_002',
          order_id: 'ord_fail_2__fail_abc',
          transaction_id: 'pay_fail_456',
          plan: 'business',
          amount: 1999,
          currency: 'INR',
          payment_method: 'Razorpay',
          billing_email: 'declined@example.com',
          status: 'failed',
          metadata_json: JSON.stringify({
            failure: {
              original_order_id: 'ord_fail_2',
              error_code: 'BAD_REQUEST_ERROR',
              error_description: 'Card declined by issuer bank',
              error_reason: 'payment_declined',
            },
          }),
          created_at: '2026-12-17T11:00:00',
        },
        {
          id: 'p3',
          user_id: 'user_ref_003',
          order_id: 'ord_ref_3',
          transaction_id: 'pay_ref_789',
          plan: 'student',
          amount: 99,
          currency: 'INR',
          payment_method: 'card',
          billing_email: 'refund@example.com',
          status: 'refunded',
          created_at: '2026-12-17T12:00:00',
        },
      ],
    };

    vi.spyOn(apiClient, 'get').mockImplementation(async (_url, config?: any) => {
      const status = config?.params?.status;
      return {
        data: {
          ...mockResponse,
          items: status
            ? mockResponse.items.filter((item) => item.status === status)
            : mockResponse.items,
        },
      };
    });

    renderWithQuery(<PaymentsView />);

    expect(await screen.findByText('pay_ok_123')).toBeInTheDocument();
    expect(screen.getByText('pay_fail_456')).toBeInTheDocument();
    expect(screen.getByText('pay_ref_789')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'All (3)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Success (1)' })).toBeInTheDocument();
    const failedBtn = screen.getByRole('button', { name: 'Failed (1)' });
    expect(failedBtn).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Refunded (1)' })).toBeInTheDocument();

    fireEvent.click(failedBtn);
    await waitFor(() => {
      expect(screen.getByText('pay_fail_456')).toBeInTheDocument();
      expect(screen.queryByText('pay_ok_123')).not.toBeInTheDocument();
    });

    const detailsBtn = screen.getByRole('button', { name: /Details/i });
    fireEvent.click(detailsBtn);
    expect(await screen.findByText('Failed Payment & Gateway Record')).toBeInTheDocument();
    expect(screen.getByText('BAD_REQUEST_ERROR')).toBeInTheDocument();
    expect(screen.getByText('FAILED / DECLINED')).toBeInTheDocument();
  });

  it('renders an honest empty state and status filter tabs in JobsView without fake jobs', async () => {
    const { JobsView } = await import('../AdminJobsAndPayments');
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        total: 0,
        summary: { all: 0, pending: 0, processing: 0, completed: 0, failed: 0 },
        items: [],
      },
    });

    renderWithQuery(<JobsView />);

    expect(
      await screen.findByText(/No background processing jobs recorded right now\./i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All (0)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Processing (0)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Completed (0)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Failed (0)' })).toBeInTheDocument();
  });
});
