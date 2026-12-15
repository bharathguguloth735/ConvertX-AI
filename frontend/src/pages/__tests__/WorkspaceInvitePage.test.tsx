import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import WorkspaceInvitePage from '../WorkspaceInvitePage';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';

vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/store/authStore', () => ({
  useAuthStore: vi.fn(),
}));

const samplePreview = {
  id: 'inv_1',
  workspace_id: 'ws_1',
  workspace_name: 'ConvertX Team Alpha',
  workspace_slug: 'convertx-team-alpha',
  invited_email: 'bharathguguloth735@gmail.com',
  role: 'member',
  inviter_name: 'Bharath Owner',
  status: 'pending',
  expires_at: new Date(Date.now() + 7 * 86400_000).toISOString(),
};

describe('WorkspaceInvitePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows invitation details and allows unauthenticated user to decline as Not Interested', async () => {
    (useAuthStore as any).mockReturnValue({ isAuthenticated: false, user: null });
    (apiClient.get as any).mockResolvedValue({ data: samplePreview });
    (apiClient.post as any).mockResolvedValue({
      data: {
        success: true,
        status: 'declined',
        message: 'You have declined the invitation to ConvertX Team Alpha.',
      },
    });

    render(
      <MemoryRouter initialEntries={['/workspace/invite?token=tok_abc&action=decline']}>
        <WorkspaceInvitePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'ConvertX Team Alpha' })).toBeInTheDocument();
    });

    expect(screen.getByText(/You selected/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Sign In to Accept/i })).toHaveAttribute(
      'href',
      expect.stringContaining('/login?redirect=')
    );

    const notInterestedBtn = screen.getByRole('button', { name: /Not Interested/i });
    fireEvent.click(notInterestedBtn);

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith('/workspaces/invites/decline', {
        invite_token: 'tok_abc',
      });
      expect(screen.getByText('Marked Not Interested')).toBeInTheDocument();
    });
  });

  it('allows signed-in user to accept invitation and proceed to workspace', async () => {
    (useAuthStore as any).mockReturnValue({
      isAuthenticated: true,
      user: { email: 'bharathguguloth735@gmail.com' },
    });
    (apiClient.get as any).mockResolvedValue({ data: samplePreview });
    (apiClient.post as any).mockResolvedValue({
      data: {
        success: true,
        workspace_id: 'ws_1',
        workspace_name: 'ConvertX Team Alpha',
        role: 'member',
        message: 'Welcome to ConvertX Team Alpha!',
      },
    });

    render(
      <MemoryRouter initialEntries={['/workspace/invite?token=tok_abc&action=accept']}>
        <WorkspaceInvitePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Accept Invitation/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Accept Invitation/i }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith('/workspaces/invites/accept', {
        invite_token: 'tok_abc',
      });
      expect(screen.getByText('Invitation Accepted')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Open Team Workspace/i })).toHaveAttribute(
        'href',
        '/dashboard/workspace'
      );
    });
  });

  it('renders unavailable error when token query param is missing', async () => {
    (useAuthStore as any).mockReturnValue({ isAuthenticated: false, user: null });

    render(
      <MemoryRouter initialEntries={['/workspace/invite']}>
        <WorkspaceInvitePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Invitation Unavailable')).toBeInTheDocument();
    });
  });
});
