import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StudentsView } from '../AdminUsers';
import { StudentBanner } from '@/components/subscription/StudentBanner';
import apiClient from '@/api/client';

vi.mock('@/api/client', () => ({
  default: {
    defaults: { baseURL: 'http://localhost:8000/api' },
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

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('Admin StudentsView Rejection Flow & Student Notification Visibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('never renders rejected rows or Approve buttons after rejection, and sends custom rejection message', async () => {
    let itemsState = [
      {
        id: 'verif-1',
        user_id: '8294a43a-0000-0000-0000-000000000001',
        student_name: 'Guguloth Bharath',
        college_name: 'Osmania University',
        student_id_number: '2133ddew23',
        ai_confidence_score: 0.72,
        status: 'pending_review',
      },
      {
        id: 'verif-old-rejected',
        user_id: 'user-old-1',
        student_name: 'Stale Rejected Student',
        college_name: 'Old College',
        student_id_number: 'OLD123',
        ai_confidence_score: 0.25,
        status: 'rejected',
      },
    ];

    (apiClient.get as any).mockImplementation(async (url: string) => {
      if (url === '/admin/student-verifications') {
        return { data: { items: itemsState, total: itemsState.length } };
      }
      return { data: {} };
    });

    (apiClient.post as any).mockImplementation(async (_url: string, body: any) => {
      itemsState = itemsState.filter((row) => row.id !== 'verif-1');
      return { data: { status: 'rejected', rejection_reason: body.reason, notification_sent: true } };
    });

    renderWithQuery(<StudentsView />);

    expect(await screen.findByText('Guguloth Bharath')).toBeInTheDocument();
    // Stale rejected item must NEVER render or expose an Approve button
    expect(screen.queryByText('Stale Rejected Student')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Approve' })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));

    const reasonInput = screen.getByLabelText(/Rejection message for student/i);
    fireEvent.change(reasonInput, { target: { value: 'ID card photo is cropped; upload full front view.' } });

    fireEvent.click(screen.getByRole('button', { name: /Confirm Reject & Notify Student/i }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith('/admin/student-verifications/verif-1/review', {
        action: 'reject',
        reason: 'ID card photo is cropped; upload full front view.',
      });
    });

    await waitFor(() => {
      expect(screen.queryByText('Guguloth Bharath')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    });
    expect(screen.getByText(/Total Student Applications:/i)).toHaveTextContent('0');
  });

  it('displays rejection reason inline on StudentBanner to the respective Free-tier student', () => {
    render(
      <StudentBanner
        activePlanId="free"
        studentStatus={{
          status: 'rejected',
          verified: false,
          is_eligible_for_9_rupees: false,
          verification_details: { rejection_reason: 'Unclear photo on college ID' },
        }}
        nextPlan={{ id: 'pro', name: 'Pro', price: 499 }}
        handleSelectPlan={vi.fn()}
        setIsStudentModalOpen={vi.fn()}
      />
    );

    expect(screen.getByText(/Student ID Rejected:/i)).toBeInTheDocument();
    expect(screen.getByText(/Unclear photo on college ID/i)).toBeInTheDocument();
  });
});
