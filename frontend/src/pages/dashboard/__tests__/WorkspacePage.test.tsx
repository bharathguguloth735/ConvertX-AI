import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { WorkspacePage } from '../WorkspacePage';
import apiClient from '@/api/client';

vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('WorkspacePage Real-Time Collaboration Deck', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockWorkspace = {
    id: 'ws_test_1',
    name: 'Apollo Engineering',
    slug: 'apollo-eng',
    plan: 'business',
    max_seats: 20,
    used_seats: 3,
    pending_invites_count: 1,
    available_seats: 16,
    brand_watermark_text: 'Apollo Internal',
    brand_watermark_enabled: true,
    current_user_role: 'owner',
    is_owner: true,
    can_manage: true,
  };

  const mockMembers = [
    {
      id: 'm_1',
      user_id: 'u_1',
      email: 'lead@apollo.io',
      name: 'Alex Lead',
      role: 'owner',
      status: 'active',
      joined_at: '2026-11-20T00:00:00Z',
      is_self: true,
    },
  ];

  it('renders workspace details, live collaboration strip, and presence status', async () => {
    (apiClient.get as any).mockImplementation((url: string) => {
      if (url === '/workspaces') {
        return Promise.resolve({ data: { workspaces: [mockWorkspace] } });
      }
      if (url === '/workspaces/ws_test_1') {
        return Promise.resolve({
          data: {
            workspace: mockWorkspace,
            members: mockMembers,
            invites: [],
          },
        });
      }
      if (url.includes('/presence')) {
        return Promise.resolve({
          data: {
            active_collaborators: [
              { user_id: 'u_1', name: 'Alex Lead', status: 'viewing' },
              { user_id: 'u_2', name: 'Sarah Tech', status: 'editing' },
            ],
          },
        });
      }
      if (url.includes('/activity')) {
        return Promise.resolve({
          data: {
            activities: [
              { id: 'act_1', description: 'Sarah Tech joined collaborative session', timestamp: '2026-11-22T00:00:00Z' },
            ],
          },
        });
      }
      if (url.includes('/comments')) {
        return Promise.resolve({
          data: {
            comments: [
              { id: 'c_1', user_name: 'Sarah Tech', content: 'Updated the project guidelines.', timestamp: '2026-11-22T00:01:00Z' },
            ],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <BrowserRouter>
        <WorkspacePage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Apollo Engineering')).toBeInTheDocument();
      expect(screen.getByText(/Live Team Collaboration Hub/i)).toBeInTheDocument();
      expect(document.querySelector('.animate-ping')).toBeNull();
      expect(document.querySelector('.animate-pulse')).toBeNull();
      expect(screen.getByText(/Live Team Notes & Chat/i)).toBeInTheDocument();
      expect(screen.getByText(/Live Team Activity/i)).toBeInTheDocument();
    });
  });

  it('submits a new collaborative team note in the live feed', async () => {
    (apiClient.get as any).mockImplementation((url: string) => {
      if (url === '/workspaces') return Promise.resolve({ data: { workspaces: [mockWorkspace] } });
      if (url === '/workspaces/ws_test_1') {
        return Promise.resolve({ data: { workspace: mockWorkspace, members: mockMembers, invites: [] } });
      }
      return Promise.resolve({ data: { active_collaborators: [], activities: [], comments: [] } });
    });

    (apiClient.post as any).mockResolvedValue({
      data: {
        success: true,
        comment: {
          id: 'c_new',
          user_name: 'Alex Lead',
          content: 'Please verify the final PDF export watermark.',
          timestamp: new Date().toISOString(),
        },
      },
    });

    render(
      <BrowserRouter>
        <WorkspacePage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Leave a collaborative note/i)).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText(/Leave a collaborative note/i);
    fireEvent.change(input, { target: { value: 'Please verify the final PDF export watermark.' } });

    const submitBtn = input.parentElement?.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(submitBtn).toBeDefined();
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText('Please verify the final PDF export watermark.')).toBeInTheDocument();
    });
  });

  it('allows switching live collaborator presence status between viewing, editing, and reviewing', async () => {
    (apiClient.get as any).mockImplementation((url: string) => {
      if (url === '/workspaces') return Promise.resolve({ data: { workspaces: [mockWorkspace] } });
      if (url === '/workspaces/ws_test_1') {
        return Promise.resolve({ data: { workspace: mockWorkspace, members: mockMembers, invites: [] } });
      }
      return Promise.resolve({ data: { active_collaborators: [], activities: [], comments: [] } });
    });

    render(
      <BrowserRouter>
        <WorkspacePage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^editing$/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^editing$/i }));
    expect(screen.getByText(/\(editing\)/i)).toBeInTheDocument();
  });

  it('displays received invitations and lets receiver accept or mark Not Interested', async () => {
    (apiClient.get as any).mockImplementation((url: string) => {
      if (url === '/workspaces') return Promise.resolve({ data: { workspaces: [] } });
      if (url === '/workspaces/invites/mine') {
        return Promise.resolve({
          data: {
            items: [
              {
                id: 'rec_inv_1',
                invite_token: 'tok_rec_1',
                workspace_id: 'ws_invited',
                workspace_name: 'Design Guild',
                workspace_slug: 'design-guild',
                invited_email: 'user@example.com',
                role: 'member',
                inviter_name: 'Owner Name',
                status: 'pending',
                expires_at: new Date(Date.now() + 86400_000).toISOString(),
              },
            ],
            total: 1,
          },
        });
      }
      return Promise.resolve({ data: { active_collaborators: [], activities: [], comments: [] } });
    });

    (apiClient.post as any).mockResolvedValue({
      data: { success: true, status: 'declined', message: 'Declined Design Guild' },
    });

    render(
      <BrowserRouter>
        <WorkspacePage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Invitations For You')).toBeInTheDocument();
      expect(screen.getByText('Design Guild')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Not Interested/i }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith('/workspaces/invites/decline', {
        invite_token: 'tok_rec_1',
      });
    });
  });

  it('allows resending and cancelling pending invitations cleanly', async () => {
    const pendingInvite = {
      id: 'pinv_1',
      email: 'bharathguguloth735@gmail.com',
      role: 'member',
      status: 'pending',
      expires_at: new Date(Date.now() + 86400_000).toISOString(),
      created_at: new Date().toISOString(),
      token: 'tok_pend_1',
      accept_url: 'http://localhost:5175/workspace/invite?token=tok_pend_1&action=accept',
    };

    (apiClient.get as any).mockImplementation((url: string) => {
      if (url === '/workspaces') return Promise.resolve({ data: { workspaces: [mockWorkspace] } });
      if (url === '/workspaces/ws_test_1') {
        return Promise.resolve({
          data: { workspace: mockWorkspace, members: mockMembers, invites: [pendingInvite] },
        });
      }
      if (url === '/workspaces/invites/mine') return Promise.resolve({ data: { items: [], total: 0 } });
      return Promise.resolve({ data: { active_collaborators: [], activities: [], comments: [] } });
    });

    (apiClient.post as any).mockResolvedValue({
      data: { success: true, email_sent: true, message: 'Resent invitation!' },
    });
    (apiClient.delete as any).mockResolvedValue({
      data: { success: true, message: 'Invitation cancelled' },
    });

    render(
      <BrowserRouter>
        <WorkspacePage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('bharathguguloth735@gmail.com')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Resend/i }));
    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith('/workspaces/ws_test_1/invites/pinv_1/resend');
    });

    fireEvent.click(screen.getByRole('button', { name: /Cancel invitation for bharathguguloth735@gmail.com/i }));
    await waitFor(() => {
      expect(apiClient.delete).toHaveBeenCalledWith('/workspaces/ws_test_1/invites/pinv_1');
    });
  });

  it('refreshes workspace details, invitations, and collaboration feed when Refresh is clicked', async () => {
    (apiClient.get as any).mockImplementation((url: string) => {
      if (url === '/workspaces') return Promise.resolve({ data: { workspaces: [mockWorkspace] } });
      if (url === '/workspaces/ws_test_1') {
        return Promise.resolve({ data: { workspace: mockWorkspace, members: mockMembers, invites: [] } });
      }
      if (url === '/workspaces/invites/mine') return Promise.resolve({ data: { items: [], total: 0 } });
      return Promise.resolve({ data: { active_collaborators: [], activities: [], comments: [] } });
    });

    render(
      <BrowserRouter>
        <WorkspacePage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Apollo Engineering')).toBeInTheDocument();
    });

    const initialCalls = (apiClient.get as any).mock.calls.length;
    const refreshBtn = screen.getByRole('button', { name: /Refresh workspace data/i });
    fireEvent.click(refreshBtn);

    await waitFor(() => {
      expect((apiClient.get as any).mock.calls.length).toBeGreaterThan(initialCalls);
      expect(apiClient.get).toHaveBeenCalledWith('/workspaces/ws_test_1/presence');
      expect(apiClient.get).toHaveBeenCalledWith('/workspaces/ws_test_1/activity');
      expect(apiClient.get).toHaveBeenCalledWith('/workspaces/ws_test_1/comments');
    });

    // Verify Seat Quota, Member badge, and Notes badge prevent narrow-card text wrapping
    const memberBadge = screen.getByText(/^1 Member$/i);
    expect(memberBadge.className).toContain('whitespace-nowrap');
    expect(memberBadge.className).toContain('shrink-0');

    const notesBadge = screen.getByText(/^0 Notes$/i);
    expect(notesBadge.className).toContain('whitespace-nowrap');
    expect(notesBadge.className).toContain('shrink-0');

    const quotaHeading = screen.getByText(/Seat Licensing Quota/i);
    expect(quotaHeading.parentElement?.className).toContain('whitespace-nowrap');
    expect(quotaHeading.parentElement?.parentElement?.className).toContain('flex-wrap');
    expect(quotaHeading.parentElement?.parentElement?.className).toContain('text-[11px]');
    expect(quotaHeading.parentElement?.nextElementSibling?.className).not.toContain('ml-auto');

    const onlineBadge = screen.getByText(/Online Now/i);
    expect(onlineBadge.className).toContain('shrink-0');
    expect(onlineBadge.parentElement?.className).toContain('justify-between');
  });
});
