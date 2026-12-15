import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { NotificationCenter } from '../NotificationCenter';
import { useNotificationStore } from '@/store/notificationStore';
import { useAuthStore } from '@/store/authStore';
import apiClient from '@/api/client';

describe('NotificationCenter & useNotificationStore', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: 'test-token',
      user: {
        id: 'u-1',
        email: 'user@example.com',
        username: 'user1',
        role: 'user',
        plan: 'pro',
        is_active: true,
        is_email_verified: true,
      },
    });
    useNotificationStore.setState({
      notifications: [],
      unreadCount: 0,
      connected: true,
    });
  });

  it('tracks unread push notifications in portal popover and marks read / clears via API', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { items: [] } } as any);
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { updated: 1 } } as any);
    const deleteSpy = vi.spyOn(apiClient, 'delete').mockResolvedValue({ data: { deleted: 1 } } as any);

    useNotificationStore.getState().addNotification({
      id: 'notif-evt-1',
      event_type: 'ai.convertx.job.completed',
      title: 'Job Completed',
      message: 'Your pdf_to_word job finished and is ready to download.',
      severity: 'success',
      job_id: 'job-123',
      action_url: '/dashboard/files',
      timestamp: new Date().toISOString(),
      read: false,
    });

    const { container } = render(
      <MemoryRouter>
        <NotificationCenter />
      </MemoryRouter>
    );

    const badge = screen.getByTestId('notification-badge');
    expect(badge).toHaveTextContent('1');

    fireEvent.click(screen.getByRole('button', { name: /notifications \(1 unread\)/i }));

    const dialog = await screen.findByRole('dialog', { name: /job push notifications/i });
    expect(dialog).toBeInTheDocument();
    // Portaled to document.body outside navbar container so sticky headers cannot clip it
    expect(container.contains(dialog)).toBe(false);
    expect(screen.getByText('Job Completed')).toBeInTheDocument();

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith('/jobs/notifications');
    });

    fireEvent.click(screen.getByRole('button', { name: /read all/i }));
    expect(useNotificationStore.getState().unreadCount).toBe(0);
    expect(postSpy).toHaveBeenCalledWith('/jobs/notifications/read-all');

    fireEvent.click(screen.getByRole('button', { name: /clear notifications/i }));
    expect(useNotificationStore.getState().notifications).toHaveLength(0);
    expect(deleteSpy).toHaveBeenCalledWith('/jobs/notifications');
  });

  it('creates local deduplicated notifications for downloads/tool actions even before WebSocket fires', () => {
    useNotificationStore.getState().pushLocalNotification({
      title: 'File Ready & Downloading',
      message: 'contract_signed.pdf',
      severity: 'success',
      event_type: 'file.downloaded',
      action_url: '/dashboard/files',
    });

    // Immediate duplicate call is suppressed
    useNotificationStore.getState().pushLocalNotification({
      title: 'File Ready & Downloading',
      message: 'contract_signed.pdf',
      severity: 'success',
      event_type: 'file.downloaded',
      action_url: '/dashboard/files',
    });

    expect(useNotificationStore.getState().notifications).toHaveLength(1);
    expect(useNotificationStore.getState().unreadCount).toBe(1);
  });
});
