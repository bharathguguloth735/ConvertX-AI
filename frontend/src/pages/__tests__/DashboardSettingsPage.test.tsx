import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import apiClient from '@/api/client';
import { DashboardSettingsPage } from '../DashboardSettingsPage';
import { useAuthStore } from '@/store/authStore';
import { useNotificationStore } from '@/store/notificationStore';

function renderSettings() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <DashboardSettingsPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('DashboardSettingsPage Profile Saving', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    useNotificationStore.setState({ notifications: [], unreadCount: 0, connected: false });
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: 'jwt-token',
      user: {
        id: 'u1',
        email: 'user@example.com',
        username: 'old_user',
        full_name: 'Old Name',
        avatar_url: undefined,
        role: 'user',
        plan: 'pro',
        is_active: true,
        is_email_verified: true,
      },
    });
  });

  it('hydrates profile from /auth/me, saves edited fields, updates authStore, and shows confirmation', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/auth/me') {
        return {
          data: {
            id: 'u1',
            email: 'user@example.com',
            username: 'old_user',
            full_name: 'Server Name',
            avatar_url: '',
            role: 'user',
            plan: 'pro',
            is_active: true,
            is_email_verified: true,
          },
        } as any;
      }
      return { data: [] } as any;
    });

    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({
      data: {
        id: 'u1',
        email: 'user@example.com',
        username: 'new_user_name',
        full_name: 'Updated Full Name',
        avatar_url: 'https://example.com/avatar.png',
        role: 'user',
        plan: 'pro',
        is_active: true,
        is_email_verified: true,
      },
    } as any);

    renderSettings();

    const fullNameInput = await screen.findByLabelText(/full name/i);
    await waitFor(() => {
      expect((fullNameInput as HTMLInputElement).value).toBe('Server Name');
    });

    const usernameInput = screen.getByLabelText(/username/i);
    const avatarInput = screen.getByLabelText(/avatar image url/i);

    fireEvent.change(fullNameInput, { target: { value: 'Updated Full Name' } });
    fireEvent.change(usernameInput, { target: { value: 'new_user_name' } });
    fireEvent.change(avatarInput, { target: { value: 'https://example.com/avatar.png' } });

    fireEvent.click(screen.getByRole('button', { name: /save profile changes/i }));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/auth/profile', {
        full_name: 'Updated Full Name',
        username: 'new_user_name',
        avatar_url: 'https://example.com/avatar.png',
      });
    });

    expect(await screen.findByText(/profile changes saved to your account/i)).toBeInTheDocument();
    expect(useAuthStore.getState().user?.full_name).toBe('Updated Full Name');
    expect(useAuthStore.getState().user?.username).toBe('new_user_name');
    expect(useAuthStore.getState().user?.avatar_url).toBe('https://example.com/avatar.png');
    expect(
      useNotificationStore.getState().notifications.some((n) => n.title === 'Profile Updated')
    ).toBe(true);
  });

  it('supports selecting a preset avatar and uploading a photo directly', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        id: 'u1',
        email: 'user@example.com',
        username: 'old_user',
        full_name: 'Old Name',
        avatar_url: '',
        role: 'user',
        plan: 'pro',
        is_active: true,
        is_email_verified: true,
      },
    } as any);

    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({
      data: {
        id: 'u1',
        email: 'user@example.com',
        username: 'old_user',
        full_name: 'Old Name',
        avatar_url: '/avatars/preset-2.svg',
        role: 'user',
        plan: 'pro',
        is_active: true,
        is_email_verified: true,
      },
    } as any);

    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        id: 'u1',
        email: 'user@example.com',
        username: 'old_user',
        full_name: 'Old Name',
        avatar_url: '/api/auth/avatars/u1_abc.png',
        role: 'user',
        plan: 'pro',
        is_active: true,
        is_email_verified: true,
      },
    } as any);

    renderSettings();

    const presetBtn = await screen.findByRole('button', { name: /Slate Avatar/i });
    expect(screen.queryByRole('button', { name: /Crimson Avatar/i })).not.toBeInTheDocument();
    fireEvent.click(presetBtn);
    expect((screen.getByLabelText(/avatar image url/i) as HTMLInputElement).value).toBe('/avatars/preset-2.svg');

    fireEvent.click(screen.getByRole('button', { name: /save profile changes/i }));
    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/auth/profile', {
        full_name: 'Old Name',
        username: 'old_user',
        avatar_url: '/avatars/preset-2.svg',
      });
    });

    const fileInput = screen.getByLabelText(/avatar file upload/i) as HTMLInputElement;
    const file = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'me.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/auth/profile/avatar',
        expect.any(FormData),
        expect.objectContaining({
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      );
      expect(useAuthStore.getState().user?.avatar_url).toBe('/api/auth/avatars/u1_abc.png');
    });
  });

  it('supports DPDP consent withdrawal ("Permission Wapas"), data export, and account deletion', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/user/consent') {
        return {
          data: {
            analytics_consent: true,
            marketing_consent: false,
            ai_processing_consent: true,
            is_minor_account: false,
          },
        } as any;
      }
      if (url === '/user/export-data') {
        return { data: { account: { email: 'user@example.com' } } } as any;
      }
      return { data: {} } as any;
    });

    const postSpy = vi.spyOn(apiClient, 'post').mockImplementation(async (url: string) => {
      if (url === '/user/withdraw-consent') {
        return { data: { success: true } } as any;
      }
      if (url === '/user/delete-account') {
        return { data: { success: true } } as any;
      }
      return { data: {} } as any;
    });

    localStorage.setItem('convertxai_cookie_consent', 'all');
    renderSettings();

    fireEvent.click(screen.getByRole('button', { name: /Privacy & DPDP Rights/i }));
    expect(await screen.findByText(/Consent & Tracking Controls/i)).toBeInTheDocument();
    expect(screen.queryByText(/grievance@ConvertXAI\.com/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Grievance Officer/i)).not.toBeInTheDocument();

    // Withdraw all optional consents
    fireEvent.click(screen.getByRole('button', { name: /Withdraw All Optional Consents/i }));
    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/user/withdraw-consent',
        expect.objectContaining({
          withdraw_analytics: true,
          withdraw_marketing: true,
          withdraw_ai_processing: true,
        })
      );
      expect(localStorage.getItem('convertxai_cookie_consent')).toBe('essential');
    });

    // Permanently delete account with phrase check
    const deleteBtn = screen.getByRole('button', { name: /Delete My Account Permanently/i });
    expect(deleteBtn).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText('DELETE MY ACCOUNT'), {
      target: { value: 'DELETE MY ACCOUNT' },
    });
    expect(deleteBtn).not.toBeDisabled();

    fireEvent.click(deleteBtn);
    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/user/delete-account',
        expect.objectContaining({ confirmation: 'DELETE MY ACCOUNT' })
      );
      expect(useAuthStore.getState().isAuthenticated).toBe(false);
    });
  });
});
