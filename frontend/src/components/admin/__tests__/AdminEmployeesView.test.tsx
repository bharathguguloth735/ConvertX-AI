import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import apiClient from '@/api/client';
import { addMonthsIsoDate } from '@/utils/employees';
import { AdminEmployeesView } from '../AdminEmployeesView';

function renderView() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AdminEmployeesView />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const sampleDirectory = {
  total: 2,
  summary: {
    total: 2,
    active: 1,
    onboarding: 1,
    inactive: 0,
  },
  verification_summary: {
    verified: 1,
    pending_review: 1,
    unverified: 0,
    rejected: 0,
    expired: 0,
    with_documents: 1,
  },
  next_employee_id: 'CXAI-EMP-003',
  items: [
    {
      id: 'emp-rec-1',
      employee_id: 'CXAI-EMP-001',
      full_name: 'Guguloth Bharath',
      email: 'bharath@convertxai.com',
      phone: '+91 98765 43210',
      department: 'Engineering',
      role_title: 'Lead Architect',
      joining_date: '2026-11-29',
      status: 'active',
      notes: 'Hyderabad HQ',
      created_by: 'admin@convertxai.com',
      has_document: true,
      id_document_filename: 'bharath-id.png',
      id_document_mime_type: 'image/png',
      id_document_size: 2048,
      verification_status: 'verified',
      valid_until: '2027-11-29',
      is_valid: true,
      is_expired: false,
      days_until_expiry: 365,
      ai_confidence_score: 0.92,
      created_at: '2026-11-29T10:00:00',
      updated_at: '2026-11-29T10:00:00',
    },
    {
      id: 'emp-rec-2',
      employee_id: 'CXAI-EMP-002',
      full_name: 'Priya Nair',
      email: 'priya@convertxai.com',
      phone: '+91 91234 56789',
      department: 'AI & ML',
      role_title: 'ML Engineer',
      joining_date: '2026-11-28',
      status: 'onboarding',
      notes: null,
      created_by: 'admin@convertxai.com',
      has_document: false,
      verification_status: 'pending_review',
      valid_until: null,
      is_valid: false,
      is_expired: false,
      days_until_expiry: null,
      ai_confidence_score: 0,
      created_at: '2026-11-28T09:30:00',
      updated_at: '2026-11-28T09:30:00',
    },
  ],
};

describe('AdminEmployeesView', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('displays employee directory strictly inside Admin Panel without public /join links, and supports onboarding with optional ID upload, search, and removal', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: sampleDirectory });
    const postSpy = vi.spyOn(apiClient, 'post').mockImplementation(async (url: string) => {
      if (url === '/admin/employees') {
        return {
          data: {
            message: 'Employee EMP-CUSTOM-9 (Rohan Verma) added successfully.',
            employee: {
              ...sampleDirectory.items[0],
              id: 'emp-rec-3',
              employee_id: 'EMP-CUSTOM-9',
              full_name: 'Rohan Verma',
            },
          },
        };
      }
      return { data: { message: 'ID document uploaded', employee: sampleDirectory.items[0] } };
    });
    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({
      data: {
        message: 'Employee CXAI-EMP-002 updated successfully.',
        employee: { ...sampleDirectory.items[1], status: 'active' },
      },
    });
    const deleteSpy = vi.spyOn(apiClient, 'delete').mockResolvedValue({
      data: { message: 'Employee CXAI-EMP-002 removed from directory.', id: 'emp-rec-2' },
    });

    renderView();

    await waitFor(() => {
      expect(screen.getByText('Company Employees')).toBeInTheDocument();
    });

    // Ensure no public join/validate links leak inside Admin view
    expect(screen.queryByRole('link', { name: /Open Join Form|Validate \/ Upload Form/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Copy Join Link/i })).toBeNull();

    expect(screen.getByText('CXAI-EMP-001')).toBeInTheDocument();
    expect(screen.getByText('Guguloth Bharath')).toBeInTheDocument();
    const validateBtn = screen.getByRole('button', { name: 'Validate Guguloth Bharath' });
    expect(validateBtn.className).toContain('whitespace-nowrap');
    expect(validateBtn.parentElement?.className).toContain('flex-nowrap');
    expect(screen.getByText('CXAI-EMP-002')).toBeInTheDocument();
    expect(screen.getByText('Priya Nair')).toBeInTheDocument();
    expect(screen.getByText('CXAI-EMP-003')).toBeInTheDocument();
    expect(screen.getByText('365d left (2027-11-29)')).toBeInTheDocument();

    // Activate onboarding employee
    fireEvent.click(screen.getByRole('button', { name: /Activate/i }));
    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith('/admin/employees/emp-rec-2', { status: 'active' });
    });

    // Open Add Employee modal, fill details, attach ID proof, and save
    fireEvent.click(screen.getByRole('button', { name: /^Add Employee$/i }));
    const idInput = screen.getByLabelText(/Employee ID \*/i) as HTMLInputElement;
    expect(idInput.value).toBe('CXAI-EMP-003');

    fireEvent.change(idInput, { target: { value: 'emp-custom-9' } });
    fireEvent.change(screen.getByLabelText(/Full Name \*/i), { target: { value: 'Rohan Verma' } });
    fireEvent.change(screen.getByLabelText(/Email \*/i), { target: { value: 'rohan@convertxai.com' } });
    fireEvent.change(screen.getByLabelText(/Phone \*/i), { target: { value: '+91 99999 88888' } });
    const modalUpload = document.getElementById('admin-emp-doc-upload') as HTMLInputElement;
    fireEvent.change(modalUpload, {
      target: { files: [new File(['png'], 'rohan-id.png', { type: 'image/png' })] },
    });
    fireEvent.submit(screen.getByRole('button', { name: /Save Employee/i }).closest('form')!);

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/admin/employees',
        expect.objectContaining({
          employee_id: 'EMP-CUSTOM-9',
          full_name: 'Rohan Verma',
          email: 'rohan@convertxai.com',
          phone: '+91 99999 88888',
        })
      );
      expect(postSpy).toHaveBeenCalledWith(
        '/admin/employees/emp-rec-3/upload-document',
        expect.any(FormData),
        expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } })
      );
    });

    // Remove employee using inline confirmation
    fireEvent.click(screen.getByRole('button', { name: 'Remove Priya Nair' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('/admin/employees/emp-rec-2');
    });

    // Search triggers filtered API query
    fireEvent.change(screen.getByLabelText('Search employees'), { target: { value: 'Bharath' } });
    await waitFor(() => {
      expect(getSpy).toHaveBeenLastCalledWith('/admin/employees', {
        params: { search: 'Bharath', status: undefined },
      });
    });
  });

  it('supports Admin Quick Employee ID Validator, viewing uploaded ID document, setting Valid Until date, and uploading document', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/employees/validate') {
        return {
          data: {
            found: true,
            valid: true,
            employee: sampleDirectory.items[0],
          },
        };
      }
      return { data: sampleDirectory };
    });
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        message: 'Employee CXAI-EMP-001 validation updated (verified).',
        employee: { ...sampleDirectory.items[0], valid_until: '2028-12-31' },
      },
    });

    renderView();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Validate Employee ID/i })).toBeInTheDocument();
    });

    // Use Admin Quick Validate lookup
    fireEvent.click(screen.getByRole('button', { name: /Validate Employee ID/i }));
    fireEvent.change(screen.getByLabelText('Employee ID to validate'), {
      target: { value: 'cxai-emp-001' },
    });
    fireEvent.submit(screen.getByRole('button', { name: /^Check ID$/i }).closest('form')!);

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith('/admin/employees/validate', {
        params: { employee_id: 'CXAI-EMP-001' },
      });
    });
    expect(await screen.findByTestId('admin-employee-validation-result')).toHaveTextContent(
      'Valid Credential'
    );
    expect(screen.getByText(/Quick select:/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Approve \(\+1 Year\)/i })).toBeInTheDocument();

    // Open Validate & Document Modal from quick lookup
    fireEvent.click(screen.getByRole('button', { name: /Inspect & Set Valid Date/i }));
    const dialog = screen.getByRole('dialog', { name: 'Validate Employee CXAI-EMP-001' });
    expect(dialog).toBeInTheDocument();

    // Document preview renders image pointing at admin document route
    const imgPreview = screen.getByAltText('Employee ID Document for Guguloth Bharath') as HTMLImageElement;
    expect(imgPreview.getAttribute('src')).toContain('/admin/employees/emp-rec-1/document');

    // Initial Valid Until date matches employee record before upload
    const validUntilInput = screen.getByLabelText(/Valid Until Date \*/i) as HTMLInputElement;
    expect(validUntilInput.value).toBe('2027-11-29');

    // Upload replacement ID document from Admin modal (modal stays open for further review/date approval)
    const fileInput = document.getElementById('admin-inspect-upload') as HTMLInputElement;
    const sampleFile = new File(['png-bytes'], 'updated-id.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [sampleFile] } });
    fireEvent.click(screen.getByRole('button', { name: /Upload & Auto-Verify/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/admin/employees/emp-rec-1/upload-document',
        expect.any(FormData),
        expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } })
      );
    });
    expect(screen.getByRole('dialog', { name: 'Validate Employee CXAI-EMP-001' })).toBeInTheDocument();

    // Rejects approving with a past Valid Until date client-side without calling /validate
    fireEvent.change(validUntilInput, { target: { value: '2020-01-01' } });
    expect(screen.getByText(/Selected date is in the past/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Approve & Save Valid Date/i }));
    expect(postSpy).not.toHaveBeenCalledWith(
      '/admin/employees/emp-rec-1/validate',
      expect.anything()
    );

    // Update Valid Until date to a valid future date, Approve, and verify modal closes cleanly
    fireEvent.change(validUntilInput, { target: { value: '2028-12-31' } });
    fireEvent.click(screen.getByRole('button', { name: /Approve & Save Valid Date/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/admin/employees/emp-rec-1/validate', {
        action: 'approve',
        valid_until: '2028-12-31',
        reason: undefined,
        activate_employee: true,
      });
    });
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Validate Employee CXAI-EMP-001' })
      ).not.toBeInTheDocument();
    });
  });

  it('supports Employee Directory creation & validation alongside ID Docs & Valid Dates compliance tracker', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async () => ({ data: sampleDirectory }));
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        message: 'Validated',
        employee: { ...sampleDirectory.items[1], valid_until: '2028-11-29' },
      },
    });
    const onNavigateSection = vi.fn();

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    const { rerender } = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AdminEmployeesView section="documents" onNavigateSection={onNavigateSection} />
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /ID Docs & Valid Dates/i })).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Validate by ID/i })).not.toBeInTheDocument();
    expect(screen.getByText('Priya Nair')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Renew \+1Y/i }));
    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/admin/employees/emp-rec-2/validate',
        expect.objectContaining({ action: 'approve' })
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Full Directory/i }));
    expect(onNavigateSection).toHaveBeenCalledWith('employees');

    rerender(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AdminEmployeesView section="directory" onNavigateSection={onNavigateSection} />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(screen.getByRole('button', { name: /^Add Employee$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Validate Employee ID/i })).toBeInTheDocument();
  });

  it('defaults expired employee modal Valid Until date to +1 Year and supports inline Quick Select approval', async () => {
    const expiredEmployee = {
      ...sampleDirectory.items[1],
      verification_status: 'expired' as const,
      valid_until: '2020-01-01',
      is_valid: false,
      is_expired: true,
      days_until_expiry: -30,
    };
    const directoryWithExpired = {
      ...sampleDirectory,
      items: [sampleDirectory.items[0], expiredEmployee],
    };

    const getSpy = vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/employees/validate') {
        return {
          data: {
            found: true,
            valid: false,
            employee: expiredEmployee,
          },
        };
      }
      return { data: directoryWithExpired };
    });
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        message: 'Employee CXAI-EMP-002 validation updated (verified).',
        employee: {
          ...expiredEmployee,
          verification_status: 'verified',
          valid_until: addMonthsIsoDate(12),
          is_valid: true,
          is_expired: false,
        },
      },
    });

    renderView();

    await waitFor(() => {
      expect(screen.getByText('Priya Nair')).toBeInTheDocument();
    });

    // Opening Validate modal for an expired employee defaults Valid Until Date to +1 Year instead of past date
    fireEvent.click(screen.getByRole('button', { name: 'Validate Priya Nair' }));
    const validUntilInput = screen.getByLabelText(/Valid Until Date \*/i) as HTMLInputElement;
    expect(validUntilInput.value).toBe(addMonthsIsoDate(12));
    fireEvent.click(screen.getByRole('button', { name: 'Close validation modal' }));

    // Open inline Validate Employee ID drawer and click Quick select pill + Approve (+1 Year)
    fireEvent.click(screen.getByRole('button', { name: /Validate Employee ID/i }));
    const quickPill = await screen.findByRole('button', { name: 'CXAI-EMP-002' });
    fireEvent.click(quickPill);

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith('/admin/employees/validate', {
        params: { employee_id: 'CXAI-EMP-002' },
      });
    });

    const approveOneYearBtn = await screen.findByRole('button', { name: /Approve \(\+1 Year\)/i });
    fireEvent.click(approveOneYearBtn);

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/admin/employees/emp-rec-2/validate', {
        action: 'approve',
        valid_until: addMonthsIsoDate(12),
        activate_employee: true,
      });
    });
  });
});
