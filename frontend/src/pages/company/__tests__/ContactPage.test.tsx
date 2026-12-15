import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ContactPage } from '../ContactPage';
import apiClient from '@/api/client';

vi.mock('@/api/client', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

function renderContact() {
  return render(
    <MemoryRouter>
      <ContactPage />
    </MemoryRouter>
  );
}

describe('ContactPage email delivery status cards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows structured Email Sent Successfully card when confirmation_sent is true', async () => {
    (apiClient.post as any).mockResolvedValue({
      data: {
        success: true,
        ticket_id: 'CNAI-48291',
        confirmation_sent: true,
        confirmation_error: null,
      },
    });

    renderContact();

    fireEvent.change(screen.getByPlaceholderText('John Doe'), {
      target: { value: 'Bharath User' },
    });
    fireEvent.change(screen.getByPlaceholderText('john@company.com'), {
      target: { value: 'bharathguguloth735@gmail.com' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Describe your question/i), {
      target: { value: 'Testing confirmation email delivery.' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Submit Ticket/i }));

    await waitFor(() => {
      expect(screen.getByTestId('email-status-success')).toBeInTheDocument();
    });
    expect(screen.getByText('Email Sent Successfully')).toBeInTheDocument();
    expect(screen.getByText(/bharathguguloth735@gmail\.com/i)).toBeInTheDocument();
    expect(screen.getByText('#CNAI-48291')).toBeInTheDocument();
  });

  it('shows structured Email Sending Failed regret card without exposing internal SMTP config when confirmation_sent is false', async () => {
    (apiClient.post as any).mockResolvedValue({
      data: {
        success: true,
        ticket_id: 'CNAI-91827',
        confirmation_sent: false,
        confirmation_error:
          'Gmail SMTP is not configured. Set valid SMTP_USER and 16-character Google App Password (SMTP_PASSWORD) in .env.',
      },
    });

    renderContact();

    fireEvent.change(screen.getByPlaceholderText('John Doe'), {
      target: { value: 'Bharath User' },
    });
    fireEvent.change(screen.getByPlaceholderText('john@company.com'), {
      target: { value: 'bharathguguloth735@gmail.com' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Describe your question/i), {
      target: { value: 'Testing safe email failure message.' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Submit Ticket/i }));

    await waitFor(() => {
      expect(screen.getByTestId('email-status-failed')).toBeInTheDocument();
    });
    expect(screen.getByText('Email Sending Failed')).toBeInTheDocument();
    expect(screen.getByText(/We regret the inconvenience/i)).toBeInTheDocument();
    expect(screen.getByText('#CNAI-91827')).toBeInTheDocument();

    const bodyText = (document.body.textContent || '').toLowerCase();
    expect(bodyText).not.toContain('.env');
    expect(bodyText).not.toContain('smtp_user');
    expect(bodyText).not.toContain('smtp_password');
    expect(bodyText).not.toContain('app password');
    expect(bodyText).not.toContain('gmail smtp');
  });
});
