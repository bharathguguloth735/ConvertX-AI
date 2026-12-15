import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TicketsView } from '../AdminTickets';
import apiClient from '@/api/client';
import toast from 'react-hot-toast';

vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

function renderTickets() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <TicketsView />
    </QueryClientProvider>
  );
}

describe('AdminTickets Short ID & Receiver Email Delivery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays short #CNAI-XXXXX ticket IDs and emails receiver via Reply modal with honest delivery feedback', async () => {
    (apiClient.get as any).mockResolvedValue({
      data: {
        total: 1,
        items: [
          {
            id: 'CNAI-48291',
            user_id: 'u1',
            user_email: 'receiver@gmail.com',
            user_name: 'Receiver User',
            subject: 'Complaint & Compliance Report',
            message: 'Need compliance update.',
            status: 'open',
            priority: 'high',
            admin_notes: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ],
      },
    });

    (apiClient.post as any).mockResolvedValue({
      data: {
        message: 'Reply emailed',
        status: 'resolved',
        email_sent: true,
        email_error: null,
      },
    });

    renderTickets();

    await waitFor(() => {
      expect(screen.getByText('#CNAI-48291')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Review \/ Reply/i }));

    expect(screen.getByText(/Email update directly to receiver/i)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Type your official resolution response/i), {
      target: { value: 'Compliance check complete.' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Send Reply & Update/i }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith('/admin/tickets/CNAI-48291/reply', {
        reply: 'Compliance check complete.',
        status: 'in_progress',
        notify_user: true,
      });
      expect(toast.success).toHaveBeenCalledWith(
        expect.stringContaining('Email sent successfully to receiver')
      );
    });
  });

  it('surfaces safe error toast without exposing SMTP details when email delivery fails', async () => {
    (apiClient.get as any).mockResolvedValue({
      data: {
        total: 1,
        items: [
          {
            id: 'CNAI-51234',
            user_id: null,
            user_email: 'receiver@gmail.com',
            user_name: 'Receiver User',
            subject: 'Complaint',
            message: 'Issue.',
            status: 'open',
            priority: 'high',
            admin_notes: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ],
      },
    });

    (apiClient.post as any).mockResolvedValue({
      data: {
        status: 'in_progress',
        email_sent: false,
        email_error: 'Gmail SMTP is not configured. Set valid SMTP_USER and SMTP_PASSWORD in .env.',
      },
    });

    renderTickets();

    await waitFor(() => {
      expect(screen.getByText('#CNAI-51234')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Review \/ Reply/i }));
    fireEvent.change(screen.getByPlaceholderText(/Type your official resolution response/i), {
      target: { value: 'Checking issue.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send Reply & Update/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringContaining('Email sending failed. We regret the inconvenience')
      );
      const toastMsg = (toast.error as any).mock.calls[0][0] as string;
      expect(toastMsg.toLowerCase()).not.toContain('.env');
      expect(toastMsg.toLowerCase()).not.toContain('smtp_password');
    });
  });
});
