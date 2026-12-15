import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToolsView } from '../AdminTools';
import apiClient from '@/api/client';
import { useMaintenanceStore } from '@/store/maintenanceStore';

vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const mockToolsData = {
  items: [
    {
      id: 'pdf-merge',
      name: 'PDF Merge',
      category: 'pdf',
      enabled: true,
      min_plan: 'free',
      maintenance_mode: false,
    },
    {
      id: 'pdf-compare',
      name: 'Compare PDF Differences',
      category: 'pdf',
      enabled: true,
      min_plan: 'pro',
      maintenance_mode: false,
    },
    {
      id: 'exam-photo',
      name: 'Exam Photo Formatter',
      category: 'image',
      enabled: true,
      min_plan: 'student',
      maintenance_mode: false,
    },
    {
      id: 'enterprise-analytics',
      name: 'Enterprise Analytics Suite',
      category: 'ai',
      enabled: true,
      min_plan: 'enterprise',
      maintenance_mode: false,
    },
  ],
  total: 4,
};

function renderToolsView() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToolsView />
    </QueryClientProvider>
  );
}

describe('AdminTools (Tool Management)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useMaintenanceStore.setState({ maintenanceMode: false, tools: {} });
    (apiClient.get as any).mockImplementation(async (url: string) => {
      if (url === '/system/maintenance-status') {
        return { data: { maintenance_mode: false, tools: {} } };
      }
      return { data: mockToolsData };
    });
    (apiClient.patch as any).mockResolvedValue({ data: { message: 'Updated' } });
  });

  it('renders search input, category filters, and plan filter options', async () => {
    renderToolsView();

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/search tools by name or id/i)).toBeInTheDocument();
    });

    // Plan filter buttons
    expect(screen.getByRole('button', { name: /all plans/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /free only/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /paid \(pro\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /student only/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /enterprise/i })).toBeInTheDocument();

    // Table tools displayed
    expect(screen.getByText('PDF Merge')).toBeInTheDocument();
    expect(screen.getByText('Compare PDF Differences')).toBeInTheDocument();
    expect(screen.getByText('Exam Photo Formatter')).toBeInTheDocument();
    expect(screen.getByText('Enterprise Analytics Suite')).toBeInTheDocument();
  });

  it('filters tools by plan when admin selects preferred option (Free, Paid, Student)', async () => {
    renderToolsView();

    await waitFor(() => {
      expect(screen.getByText('PDF Merge')).toBeInTheDocument();
    });

    // 1. Click "Free Only"
    fireEvent.click(screen.getByRole('button', { name: /free only/i }));
    expect(screen.getByText('PDF Merge')).toBeInTheDocument();
    expect(screen.queryByText('Compare PDF Differences')).not.toBeInTheDocument();
    expect(screen.queryByText('Exam Photo Formatter')).not.toBeInTheDocument();

    // 2. Click "Paid (Pro)"
    fireEvent.click(screen.getByRole('button', { name: /paid \(pro\)/i }));
    expect(screen.queryByText('PDF Merge')).not.toBeInTheDocument();
    expect(screen.getByText('Compare PDF Differences')).toBeInTheDocument();
    expect(screen.queryByText('Exam Photo Formatter')).not.toBeInTheDocument();

    // 3. Click "Student Only"
    fireEvent.click(screen.getByRole('button', { name: /student only/i }));
    expect(screen.queryByText('PDF Merge')).not.toBeInTheDocument();
    expect(screen.queryByText('Compare PDF Differences')).not.toBeInTheDocument();
    expect(screen.getByText('Exam Photo Formatter')).toBeInTheDocument();

    // 4. Click "All Plans" to reset
    fireEvent.click(screen.getByRole('button', { name: /all plans/i }));
    expect(screen.getByText('PDF Merge')).toBeInTheDocument();
    expect(screen.getByText('Compare PDF Differences')).toBeInTheDocument();
  });

  it('updates required plan for a specific tool via dropdown', async () => {
    renderToolsView();

    await waitFor(() => {
      expect(screen.getByText('PDF Merge')).toBeInTheDocument();
    });

    const select = screen.getByLabelText('Required Plan for PDF Merge');
    expect(select).toBeInTheDocument();

    fireEvent.change(select, { target: { value: 'pro' } });

    await waitFor(() => {
      expect(apiClient.patch).toHaveBeenCalledWith('/admin/tools/pdf-merge', {
        min_plan: 'pro',
      });
    });
  });

  it('supports selecting multiple tools and applying batch plan update', async () => {
    renderToolsView();

    await waitFor(() => {
      expect(screen.getByText('PDF Merge')).toBeInTheDocument();
    });

    // Select the "PDF Merge" checkbox
    const mergeCheckbox = screen.getByLabelText('Select tool PDF Merge');
    fireEvent.click(mergeCheckbox);

    // Bulk actions bar should appear
    expect(screen.getByText(/1 tool selected/i)).toBeInTheDocument();

    // Click "Set Paid (Pro)"
    const setPaidButton = screen.getByRole('button', { name: /set paid \(pro\)/i });
    fireEvent.click(setPaidButton);

    await waitFor(() => {
      expect(apiClient.patch).toHaveBeenCalledWith('/admin/tools/batch', {
        tool_ids: ['pdf-merge'],
        min_plan: 'pro',
        enabled: undefined,
        maintenance_mode: undefined,
      });
    });
  });

  it('displays read-only Active, Maintenance, or Disabled status badges without clickable toggles', async () => {
    (apiClient.get as any).mockImplementation(async (url: string) => {
      if (url === '/system/maintenance-status') {
        return { data: { maintenance_mode: false, tools: {} } };
      }
      return {
        data: {
          items: [
            { ...mockToolsData.items[0], enabled: true, maintenance_mode: false },
            { ...mockToolsData.items[1], enabled: true, maintenance_mode: true },
            { ...mockToolsData.items[2], enabled: false, maintenance_mode: false },
          ],
          total: 3,
        },
      };
    });

    renderToolsView();

    await waitFor(() => {
      expect(screen.getByTestId('tool-status-pdf-merge')).toBeInTheDocument();
    });

    const mergeStatus = screen.getByTestId('tool-status-pdf-merge');
    const compareStatus = screen.getByTestId('tool-status-pdf-compare');
    const examStatus = screen.getByTestId('tool-status-exam-photo');

    expect(mergeStatus).toHaveTextContent('Active');
    expect(mergeStatus.tagName).toBe('SPAN');
    expect(compareStatus).toHaveTextContent('Maintenance');
    expect(compareStatus.tagName).toBe('SPAN');
    expect(examStatus).toHaveTextContent('Disabled');
    expect(examStatus.tagName).toBe('SPAN');

    // Clicking the status badge does not trigger any mutation
    fireEvent.click(mergeStatus);
    fireEvent.click(compareStatus);
    expect(apiClient.patch).not.toHaveBeenCalled();

    // Global maintenance switches active tool display to Maintenance
    act(() => {
      useMaintenanceStore.setState({ maintenanceMode: true });
    });
    await waitFor(() => {
      expect(screen.getByTestId('tool-status-pdf-merge')).toHaveTextContent('Maintenance');
    });
  });
});
