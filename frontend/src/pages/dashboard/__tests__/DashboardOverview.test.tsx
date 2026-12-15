import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DashboardOverview } from '../DashboardOverview';
import { useAuthStore } from '@/store/authStore';
import apiClient from '@/api/client';

vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { items: [], total: 0 } }),
  },
}));

describe('DashboardOverview Current Plan card layout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders structured Current Plan card with Enterprise Plan, Final Tier badge, and Manage action bar', () => {
    useAuthStore.setState({
      user: {
        id: 'u_ent',
        email: 'ent@example.com',
        username: 'entuser',
        full_name: 'Enterprise User',
        role: 'user',
        plan: 'enterprise',
        conversions_used: 0,
        ai_requests_used: 0,
        storage_used_bytes: 0,
      } as any,
      accessToken: 'tok',
      isAuthenticated: true,
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <DashboardOverview />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(document.getElementById('model-tier-badge')).toBeNull();

    const card = screen.getByTestId('overview-current-plan-card');
    expect(card).toBeInTheDocument();
    expect(screen.getByText('Current Plan')).toBeInTheDocument();
    expect(screen.getByText('Enterprise Plan')).toBeInTheDocument();
    expect(screen.getByText('Final Tier')).toBeInTheDocument();
    const manageLink = screen.getByRole('link', { name: /Manage Enterprise Subscription/i });
    expect(manageLink).toHaveAttribute('href', '/dashboard/subscription');
    expect(screen.getByTestId('overview-session-policy')).toHaveTextContent('30 Days');
  });

  it('prevents KPI overflow, keeps Admin Panel full-width on mobile, and fits Recent Files action button', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        total: 1,
        items: [
          {
            id: 'f_1',
            filename: 'ICU_Research_paper_very_long_title.pdf',
            mime_type: 'application/pdf',
            status: 'completed',
            tool_type: 'pdf_merge',
            created_at: new Date().toISOString(),
            download_url: '/files/f_1/download',
          },
        ],
      },
    });

    useAuthStore.setState({
      user: {
        id: 'u_adm',
        email: 'admin@example.com',
        username: 'adminuser',
        full_name: 'Admin User',
        role: 'admin',
        plan: 'enterprise',
        conversions_used: 1,
        ai_requests_used: 8,
        storage_used_bytes: 0,
      } as any,
      accessToken: 'tok',
      isAuthenticated: true,
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <DashboardOverview />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const unlimitedBadge = screen.getByText('(Unlimited)');
    expect(unlimitedBadge.className).toContain('text-xs');

    const welcomeNameEmoji = screen.getByText(/Admin! 👋/i);
    expect(welcomeNameEmoji.className).toContain('whitespace-nowrap');

    const adminLink = document.getElementById('go-to-admin-panel') as HTMLElement;
    expect(adminLink).toBeInTheDocument();
    expect(adminLink.className).toContain('w-full');
    expect(adminLink.className).toContain('sm:w-auto');

    const downloadBtn = await screen.findByTitle(/Download ICU_Research_paper_very_long_title\.pdf/i);
    expect(downloadBtn.className).toContain('w-8');
    expect(downloadBtn.className).toContain('shrink-0');
    const table = downloadBtn.closest('table') as HTMLElement;
    expect(table.className).toContain('[&_th]:!px-2.5');
    expect(table.className).toContain('table-fixed');
    expect(table.className).toContain('sm:table-auto');
    const headers = Array.from(table.querySelectorAll('thead th')) as HTMLElement[];
    expect(headers[0].className).toContain('min-w-0');
    expect(headers[2].className).toContain('w-[98px]');
    expect(headers[4].className).toContain('w-[64px]');
    expect(headers[4].className).toContain('text-right');
    const sessionPolicyEl = screen.getByTestId('overview-session-policy');
    expect(sessionPolicyEl).toHaveTextContent('Unlimited (Never Expires)');
    expect(sessionPolicyEl.className).toContain('flex-wrap');
    const policySpans = Array.from(sessionPolicyEl.children) as HTMLElement[];
    expect(policySpans.length).toBe(2);
    expect(policySpans[0].className).toContain('shrink-0');
    expect(policySpans[1].className).toContain('shrink-0');
  });
});
