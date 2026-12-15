import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { AdminUploadHistoryView } from '../AdminUploadHistoryView';
import { Overview, renderPlanTooltip } from '../AdminOverview';
import AdminPage from '@/pages/AdminPage';
import { useAuthStore } from '@/store/authStore';
import { getOpenUrlWithToken } from '@/utils/downloadHelper';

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
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

const MOCK_ALL_HISTORY = {
  summary: {
    total_records: 3,
    input_uploads: 1,
    output_files: 1,
    social_downloads: 1,
    ai_runs: 0,
    total_storage_bytes: 204800,
    unique_users: 2,
    unique_tools: 2,
  },
  categories: [
    { category: 'pdf', count: 2, total_bytes: 102400 },
    { category: 'social', count: 1, total_bytes: 102400 },
  ],
  tools: [
    { tool_type: 'pdf_merge', category: 'pdf', count: 2, total_bytes: 102400 },
    { tool_type: 'social_instagram', category: 'social', count: 1, total_bytes: 102400 },
  ],
  total: 2,
  page: 1,
  per_page: 20,
  items: [
    {
      id: 'f_1',
      user_id: 'u_alice',
      user_name: 'Alice Johnson',
      username: 'alice',
      user_email: 'alice@example.com',
      user_plan: 'pro',
      is_active: true,
      is_guest: false,
      filename: 'quarterly_report.pdf',
      tool_type: 'pdf_merge',
      category: 'pdf',
      record_kind: 'input',
      source: 'files',
      file_size: 102400,
      mime_type: 'application/pdf',
      status: 'completed',
      download_url: '/api/files/download/f_1/quarterly_report.pdf',
      created_at: '2026-12-02T10:00:00',
    },
    {
      id: 'soc_1',
      user_id: 'guest_user_id',
      user_name: 'Guest Session',
      username: 'guest',
      user_email: 'guest@convertxai.local',
      user_plan: 'guest',
      is_active: true,
      is_guest: true,
      filename: 'instagram_reel.mp4',
      tool_type: 'social_instagram',
      category: 'social',
      record_kind: 'social',
      source: 'social',
      file_size: 102400,
      mime_type: 'social/reel',
      status: 'completed',
      download_url: '/api/social/file/instagram_reel.mp4',
      created_at: '2026-12-02T09:50:00',
    },
  ],
};

const MOCK_USERS_SUMMARY = {
  total: 1,
  items: [
    {
      id: 'u_alice',
      username: 'alice',
      full_name: 'Alice Johnson',
      email: 'alice@example.com',
      plan: 'pro',
      is_active: true,
      is_guest: false,
      storage_used_bytes: 102400,
      ai_requests_used: 2,
      conversions_used: 5,
      total_records: 2,
      input_uploads: 1,
      output_files: 1,
      social_downloads: 0,
      ai_runs: 0,
      jobs_count: 0,
      total_bytes: 102400,
      tools_used: [{ tool_type: 'pdf_merge', count: 2 }],
      last_activity_at: '2026-12-02T10:00:00',
    },
  ],
};

const MOCK_INDIVIDUAL_ALICE = {
  user: {
    id: 'u_alice',
    user_id: 'u_alice',
    user_name: 'Alice Johnson',
    username: 'alice',
    user_email: 'alice@example.com',
    full_name: 'Alice Johnson',
    user_plan: 'pro',
    is_active: true,
    is_guest: false,
    storage_used_bytes: 102400,
    ai_requests_used: 2,
    conversions_used: 5,
    created_at: '2026-11-01T00:00:00',
    last_login_at: '2026-12-02T10:00:00',
  },
  stats: {
    total_records: 2,
    input_uploads: 1,
    output_files: 1,
    social_downloads: 0,
    ai_runs: 0,
    jobs_count: 0,
    total_storage_bytes: 102400,
    unique_tools: 1,
  },
  category_breakdown: [{ category: 'pdf', count: 2, total_bytes: 102400 }],
  tool_breakdown: [{ tool_type: 'pdf_merge', category: 'pdf', count: 2, total_bytes: 102400 }],
  total: 1,
  page: 1,
  per_page: 20,
  items: [MOCK_ALL_HISTORY.items[0]],
};

describe('AdminUploadHistoryView', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders All Tools Upload History and switches into Individual History cleanly', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/uploads/history') return { data: MOCK_ALL_HISTORY } as any;
      if (url === '/admin/uploads/users') return { data: MOCK_USERS_SUMMARY } as any;
      if (url === '/admin/uploads/users/u_alice') return { data: MOCK_INDIVIDUAL_ALICE } as any;
      return { data: { items: [] } } as any;
    });

    renderWithQuery(<AdminUploadHistoryView />);

    expect(await screen.findByText('Upload & Tool History')).toBeInTheDocument();
    expect(screen.getAllByText('quarterly_report.pdf').length).toBeGreaterThan(0);
    expect(screen.getAllByText('instagram_reel.mp4').length).toBeGreaterThan(0);

    // Filter by category chip passes category parameter
    fireEvent.click(screen.getByRole('button', { name: /pdf \(2\)/i }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith(
        '/admin/uploads/history',
        expect.objectContaining({
          params: expect.objectContaining({ category: 'pdf' }),
        })
      );
    });

    // Click Individual History tab
    fireEvent.click(screen.getByRole('button', { name: /^Individual History$/i }));
    expect(await screen.findByText('@alice · alice@example.com')).toBeInTheDocument();
    expect(screen.getByText(/Tools Used by Individual/i)).toBeInTheDocument();

    const kindSelect = screen.getByLabelText('Filter individual record type');
    expect(kindSelect.className).toContain('sm:!w-auto');
    expect(kindSelect.className).toContain('shrink-0');
    expect(kindSelect.className).toContain('pr-9');
    const searchInput = screen.getByLabelText('Search selected user history');
    expect(searchInput.parentElement?.className).toContain('sm:flex-1');
    expect(searchInput.parentElement?.className).toContain('sm:min-w-[180px]');

    expect(getSpy).toHaveBeenCalledWith('/admin/uploads/users', expect.any(Object));
    expect(getSpy).toHaveBeenCalledWith('/admin/uploads/users/u_alice', expect.any(Object));
  });

  it('opens a user individual history from Users view inside AdminPage', async () => {
    useAuthStore.setState({
      user: {
        id: 'admin1',
        email: 'admin@example.com',
        username: 'admin',
        full_name: 'Admin User',
        role: 'admin',
        plan: 'enterprise',
      } as any,
      isAuthenticated: true,
    });

    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/analytics') {
        return {
          data: {
            users: { total: 1, active: 1, disabled: 0, new_today: 0, new_this_week: 0, new_this_month: 1, daily_trend: [], monthly_trend: [] },
            revenue: { total_revenue: 0, gross_revenue: 0, refunded_amount: 0, mrr: 0, arr: 0, revenue_today: 0, revenue_this_month: 0, successful_orders: 0, refunded_orders: 0, arpu: 0, daily_trend: [], monthly_trend: [] },
            subscriptions: { by_plan: [] },
            students: { total: 0, active_verified: 0, pending_review: 0, rejected: 0, verification_rate_pct: 100, active_student_plans: 0, savings_provided_inr: 0, top_colleges: [] },
            realtime: { live_visitors: 1, recent_events: [] },
            jobs: { total: 0, completed: 0, failed: 0, in_progress: 0 },
            top_tools: [],
            files_by_category: [],
          },
        } as any;
      }
      if (url === '/admin/users') {
        return {
          data: {
            total: 1,
            items: [
              {
                id: 'u_alice',
                email: 'alice@example.com',
                username: 'alice',
                full_name: 'Alice Johnson',
                role: 'user',
                plan: 'pro',
                is_active: true,
                storage_used_bytes: 102400,
              },
            ],
          },
        } as any;
      }
      if (url === '/admin/uploads/history') return { data: MOCK_ALL_HISTORY } as any;
      if (url === '/admin/uploads/users') return { data: MOCK_USERS_SUMMARY } as any;
      if (url === '/admin/uploads/users/u_alice') return { data: MOCK_INDIVIDUAL_ALICE } as any;
      return { data: { items: [], unread_count: 0 } } as any;
    });

    renderWithQuery(<AdminPage />);

    // Open Users view
    const usersBtns = await screen.findAllByRole('button', { name: /^Users$/i });
    fireEvent.click(usersBtns[0]);

    const historyBtn = await screen.findByRole('button', { name: /^History$/i });
    fireEvent.click(historyBtn);

    expect(await screen.findByText('@alice · alice@example.com')).toBeInTheDocument();
  });

  it('strips credit suffixes like :1cr from tool pills, aligns Users Actions, and wires Open + Download actions', async () => {
    useAuthStore.getState().setTokens('admin-token', 'refresh-token');
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => ({ closed: false } as Window));
    const toastErrorSpy = vi.spyOn(toast, 'error').mockImplementation(() => '');
    const toastSuccessSpy = vi.spyOn(toast, 'success').mockImplementation(() => '');

    const customIndividual = {
      ...MOCK_INDIVIDUAL_ALICE,
      tool_breakdown: [
        { tool_type: 'file_upload', category: 'pdf', count: 2, total_bytes: 2048 },
        { tool_type: 'classify:1cr', category: 'ai', count: 1, total_bytes: 0 },
      ],
      items: [
        {
          ...MOCK_INDIVIDUAL_ALICE.items[0],
          id: 'f_live',
          filename: 'scanned_document.pdf',
          tool_type: 'images_to_pdf',
          download_url: '/api/files/download/f_live/scanned_document.pdf?token=hmac123',
          file_exists: true,
        },
        {
          ...MOCK_INDIVIDUAL_ALICE.items[0],
          id: 'f_purged',
          filename: 'purged_document.pdf',
          tool_type: 'classify:1cr',
          download_url: '/api/files/download/f_purged/purged_document.pdf?token=hmac456',
          file_exists: false,
        },
      ],
    };

    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/uploads/history') return { data: MOCK_ALL_HISTORY } as any;
      if (url === '/admin/uploads/users') return { data: MOCK_USERS_SUMMARY } as any;
      if (url === '/admin/uploads/users/u_alice') return { data: customIndividual } as any;
      return { data: { items: [], unread_count: 0 } } as any;
    });

    renderWithQuery(<AdminUploadHistoryView initialUserId="u_alice" />);

    // Tool pill renders clean label without raw ":1cr" suffix
    expect(await screen.findByRole('button', { name: /^Classify \(1\)$/i })).toBeInTheDocument();
    expect(screen.queryByText(/Classify:1cr/i)).not.toBeInTheDocument();

    // Open & Download buttons render and invoke inline Open + native Download cleanly
    const openButtons = screen.getAllByRole('button', { name: /^Open$/i });
    const downloadButtons = screen.getAllByRole('button', { name: /^Download$/i });
    expect(openButtons.length).toBeGreaterThanOrEqual(2);
    expect(downloadButtons.length).toBeGreaterThanOrEqual(2);

    // Click Open on live file
    fireEvent.click(openButtons[0]);
    expect(openSpy).toHaveBeenCalledWith(
      expect.stringContaining('inline=1'),
      '_blank'
    );
    expect(openSpy).toHaveBeenCalledWith(
      expect.stringContaining('auth_token=admin-token'),
      '_blank'
    );
    expect(toastErrorSpy).not.toHaveBeenCalled();

    // Click Download on live file triggers download toast
    fireEvent.click(downloadButtons[0]);
    expect(toastSuccessSpy).toHaveBeenCalledWith(
      expect.stringContaining('scanned_document.pdf'),
      expect.any(Object)
    );

    // Click Open on unavailable/purged file shows helpful error instead of opening broken 404 tab
    openSpy.mockClear();
    fireEvent.click(openButtons[1]);
    expect(openSpy).not.toHaveBeenCalled();
    expect(toastErrorSpy).toHaveBeenCalledWith(expect.stringContaining('no longer available'));

    // Verify helper builds inline=1 URL cleanly
    expect(getOpenUrlWithToken('/api/social/file/demo.mp4')).toBe(
      '/api/social/file/demo.mp4?token=admin-token&inline=1'
    );
  });

  it('right-aligns Users table Actions cell to match header alignment', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/users') {
        return {
          data: {
            items: [
              {
                id: 'u_alice',
                username: 'alice',
                full_name: 'Alice Johnson',
                email: 'alice@example.com',
                plan: 'pro',
                role: 'user',
                is_active: true,
                storage_used_bytes: 102400,
              },
            ],
            total: 1,
          },
        } as any;
      }
      if (url === '/admin/analytics') {
        return {
          data: {
            users: { total: 1, active: 1, disabled: 0, new_today: 0, new_this_week: 0, new_this_month: 1, daily_trend: [], monthly_trend: [] },
            revenue: { total_revenue: 0, gross_revenue: 0, refunded_amount: 0, mrr: 0, arr: 0, revenue_today: 0, revenue_this_month: 0, successful_orders: 0, refunded_orders: 0, arpu: 0, daily_trend: [], monthly_trend: [] },
            subscriptions: { by_plan: [] },
            students: { total: 0, active_verified: 0, pending_review: 0, rejected: 0, verification_rate_pct: 100, active_student_plans: 0, savings_provided_inr: 0, top_colleges: [] },
            realtime: { live_visitors: 1, recent_events: [] },
            jobs: { total: 0, completed: 0, failed: 0, in_progress: 0 },
            top_tools: [],
            files_by_category: [],
          },
        } as any;
      }
      return { data: { items: [], unread_count: 0 } } as any;
    });

    renderWithQuery(<AdminPage />);
    const usersBtns = await screen.findAllByRole('button', { name: /^Users$/i });
    fireEvent.click(usersBtns[0]);

    const historyBtn = await screen.findByRole('button', { name: /^History$/i });
    const actionsCell = historyBtn.closest('td');
    expect(actionsCell?.className).toContain('text-right');
  });

  it('wraps View Individual History and Open/Download buttons cleanly inside mobile cards without clipping', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/uploads/history') return { data: MOCK_ALL_HISTORY } as any;
      if (url === '/admin/uploads/users') return { data: MOCK_USERS_SUMMARY } as any;
      return { data: { items: [], unread_count: 0 } } as any;
    });

    renderWithQuery(<AdminUploadHistoryView />);
    const viewIndBtns = await screen.findAllByRole('button', { name: /View Individual History/i });
    expect(viewIndBtns.length).toBeGreaterThan(0);
    expect(viewIndBtns[0].className).toContain('whitespace-nowrap');
    expect(viewIndBtns[0].parentElement?.className).toContain('flex-wrap');
  });

  it('stretches Individuals sidebar panel full-height alongside Individual History table on desktop', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/uploads/history') return { data: MOCK_ALL_HISTORY } as any;
      if (url === '/admin/uploads/users') return { data: MOCK_USERS_SUMMARY } as any;
      if (url === '/admin/uploads/user/u_alice') return { data: MOCK_INDIVIDUAL_ALICE } as any;
      return { data: { items: [], unread_count: 0 } } as any;
    });

    renderWithQuery(<AdminUploadHistoryView />);
    const indTabBtn = await screen.findByRole('button', { name: /^Individual History$/i });
    fireEvent.click(indTabBtn);

    const individualsHeading = await screen.findByText(/Individuals \(/i);
    const leftPanelCard = individualsHeading.closest('div.rounded-2xl');
    const splitGrid = leftPanelCard?.parentElement;
    expect(splitGrid?.className).toContain('items-stretch');
    expect(leftPanelCard?.className).toContain('xl:h-full');

    const aliceLabel = await screen.findByText('alice@example.com');
    const scrollableList = aliceLabel.closest('div.overflow-y-auto');
    expect(scrollableList?.className).toContain('xl:max-h-none');
    expect(scrollableList?.className).toContain('xl:absolute');
    expect(scrollableList?.className).toContain('xl:inset-0');
    expect(scrollableList?.parentElement?.className).toContain('xl:flex-1');
  });

  it('prevents mid-word wrapping and squeezing inside Overview Subscription Plans Breakdown card', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/analytics') {
        return {
          data: {
            users: { total: 1539, active: 1500, disabled: 39, new_today: 12, new_this_week: 40, new_this_month: 120, daily_trend: [], monthly_trend: [] },
            revenue: { total_revenue: 1728000, gross_revenue: 1728000, refunded_amount: 0, mrr: 1728000, arr: 20736000, revenue_today: 0, revenue_this_month: 1728000, successful_orders: 885, refunded_orders: 0, arpu: 1952.33, daily_trend: [], monthly_trend: [] },
            subscriptions: {
              total_paid: 885,
              by_plan: [
                { plan: 'free', name: 'Free Tier', count: 654, share_pct: 42.5, price: 0, mrr: 0 },
                { plan: 'student', name: 'Student Pass', count: 2, share_pct: 0.1, price: 99, mrr: 198 },
                { plan: 'pro', name: 'Pro', count: 577, share_pct: 37.5, price: 499, mrr: 288000 },
                { plan: 'business', name: 'Business', count: 30, share_pct: 1.9, price: 1999, mrr: 60000 },
                { plan: 'enterprise', name: 'Enterprise', count: 276, share_pct: 17.9, price: 4999, mrr: 1380000 },
              ],
            },
            students: { total: 2, active_verified: 2, pending_review: 0, rejected: 0, verification_rate_pct: 100, active_student_plans: 2, savings_provided_inr: 800, top_colleges: [] },
            realtime: { live_visitors: 5, recent_events: [] },
            jobs: { total: 10, completed: 10, failed: 0, in_progress: 0 },
            top_tools: [],
            files_by_category: [],
          },
        } as any;
      }
      return { data: {} } as any;
    });

    renderWithQuery(<Overview />);
    const breakdownHeading = await screen.findByText('Subscription Plans Breakdown');
    const breakdownGrid = breakdownHeading.closest('div.mb-4')?.nextElementSibling;
    expect(breakdownGrid?.className).toContain('lg:grid-cols-1');
    expect(breakdownGrid?.className).toContain('2xl:grid-cols-[200px_minmax(0,1fr)]');

    const enterpriseLabel = screen.getByText('Enterprise');
    const enterpriseMrr = screen.getByText('₹1380k/mo');
    expect(enterpriseLabel.className).toContain('whitespace-nowrap');
    expect(enterpriseMrr.className).toContain('whitespace-nowrap');

    // Center "Total" callout sits behind chart/tooltip layer (`z-0`), while chart sits in `z-10`
    const totalLabel = screen.getByText('Total');
    const totalCallout = totalLabel.parentElement;
    expect(totalCallout?.className).toContain('z-0');
    expect(totalCallout?.nextElementSibling?.className).toContain('z-10');

    // Tooltip renders high-contrast white text over dark slate surface
    const tip = renderPlanTooltip({
      active: true,
      payload: [{ name: 'Enterprise', value: 276, payload: { color: '#10B981' } }],
    });
    const { container: tipContainer } = render(<>{tip}</>);
    expect(tipContainer.firstElementChild?.className).toContain('bg-slate-900');
    expect(tipContainer.firstElementChild?.className).toContain('text-white');
    expect(tipContainer.textContent).toContain('Enterprise:');
    expect(tipContainer.textContent).toContain('276 subscribers');
  });

  it('renders Type & Status column as aligned side-by-side pills cleanly in upload history tables', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/uploads/history') return { data: MOCK_ALL_HISTORY } as any;
      if (url === '/admin/uploads/users') return { data: MOCK_USERS_SUMMARY } as any;
      return { data: { items: [], unread_count: 0 } } as any;
    });

    renderWithQuery(<AdminUploadHistoryView />);
    const uploadBadges = await screen.findAllByText('Upload');
    const desktopBadge = uploadBadges.find((el) => el.closest('td') !== null);
    expect(desktopBadge).toBeDefined();
    const typeStatusWrapper = desktopBadge!.parentElement;
    expect(typeStatusWrapper?.className).toContain('flex-nowrap');
    expect(typeStatusWrapper?.className).toContain('whitespace-nowrap');
    expect(desktopBadge!.closest('td')?.className).toContain('whitespace-nowrap');
    const statusPill = typeStatusWrapper?.querySelectorAll('span')[1];
    expect(statusPill?.className).toContain('rounded-full');
    expect(statusPill?.className).toContain('whitespace-nowrap');

    // Tool & Category cell also stays single-row with truncation on long labels
    const pdfToolLabels = screen.getAllByText('Pdf Merge');
    const desktopToolLabel = pdfToolLabels.find((el) => el.closest('td') !== null);
    expect(desktopToolLabel?.className).toContain('truncate');
    expect(desktopToolLabel?.parentElement?.className).toContain('flex-nowrap');
    expect(desktopToolLabel?.closest('td')?.className).toContain('whitespace-nowrap');
  });
});
