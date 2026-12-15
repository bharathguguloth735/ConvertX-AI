import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import apiClient from '@/api/client';
import { AdminCareerApplicationsView } from '../AdminCareerApplicationsView';

function renderView(initialTab: 'applications' | 'postings' = 'applications') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AdminCareerApplicationsView initialTab={initialTab} />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const sampleApplicationsPayload = {
  total: 1,
  summary: {
    total: 1,
    pending_verification: 1,
    verified: 0,
    shortlisted: 0,
    hired: 0,
    rejected: 0,
  },
  items: [
    {
      id: 'app-1',
      application_code: 'CXAI-APP-001',
      posting_id: 'post-1',
      job_code: 'CXAI-JOB-ENG-01',
      job_title: 'Software Development Engineer (Full Stack)',
      department: 'Engineering',
      full_name: 'Aarav Reddy',
      email: 'aarav@example.com',
      phone: '+91 98765 43210',
      date_of_birth: '2003-05-14',
      age_years: 23,
      city_location: 'Hyderabad',
      tenth_school: 'Bhashyam School',
      tenth_board: 'SSC',
      tenth_year: '2019',
      tenth_percentage: 92.4,
      twelfth_college: 'Narayana Jr College',
      twelfth_stream: 'MPC',
      twelfth_year: '2021',
      twelfth_percentage: 94.1,
      studied_colleges: [{ institution_name: 'Narayana Jr College', level: '12th', location: 'Hyd', year_range: '2019-2021' }],
      current_program: 'B.Tech / B.E.',
      current_college_name: 'JNTU Hyderabad',
      specialization: 'CSE',
      graduation_year: '2025',
      current_cgpa: 8.65,
      additional_educations: [{ program: 'Cloud Architecture', institution_name: 'NPTEL', score_or_cgpa: '91%', year: '2024' }],
      id_type: 'PAN Card',
      id_number: 'ABCDE1234F',
      resume_filename: 'aarav-resume.pdf',
      resume_mime_type: 'application/pdf',
      resume_size: 2048,
      id_doc_filename: 'aarav-id.png',
      id_doc_mime_type: 'image/png',
      id_doc_size: 1024,
      ai_confidence_score: 0.9,
      detected_keywords: ['name_match:aarav'],
      eligibility_passed: true,
      eligibility_notes: 'Meets all criteria',
      status: 'pending_verification',
      valid_until: null,
    },
  ],
};

describe('AdminCareerApplicationsView', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('displays submitted applicant academics/uploads and lets Admin inspect Resume, Valid ID, and verify with Valid Until date', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/careers/postings') {
        return { data: { items: [] } };
      }
      return { data: sampleApplicationsPayload };
    });
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        message: 'Application CXAI-APP-001 verified.',
        application: {
          ...sampleApplicationsPayload.items[0],
          status: 'verified',
          valid_until: '2027-06-30',
        },
      },
    });

    renderView();

    await waitFor(() => {
      expect(screen.getByText('CXAI-APP-001')).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: /Career Applications & Hiring Verification/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Job Postings/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Create Recruitment/i })).not.toBeInTheDocument();

    expect(screen.getByText('Aarav Reddy')).toBeInTheDocument();
    expect(screen.getByText(/B\.Tech \/ B\.E\. • 8\.65 CGPA/i)).toBeInTheDocument();
    expect(screen.getByText(/10th: 92\.4% • 12th: 94\.1%/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Verify application CXAI-APP-001' }));

    const dialog = screen.getByRole('dialog', { name: 'Verify Applicant CXAI-APP-001' });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByTestId('admin-hiring-pipeline')).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Narayana Jr College');
    expect(dialog).toHaveTextContent('Cloud Architecture');

    // Switch preview tab to Resume
    fireEvent.click(screen.getByRole('button', { name: /Uploaded Resume/i }));
    expect(screen.getByTitle('Applicant resume preview')).toHaveAttribute(
      'src',
      expect.stringContaining('/admin/careers/applications/app-1/resume')
    );

    // Set Valid Until date & verify applicant
    fireEvent.change(screen.getByLabelText(/Verification Valid Until Date/i), {
      target: { value: '2027-06-30' },
    });
    fireEvent.change(screen.getByLabelText(/Admin Verification Notes/i), {
      target: { value: 'Verified academics and PAN' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Verify & Approve Applicant/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/admin/careers/applications/app-1/verify', {
        action: 'verify',
        valid_until: '2027-06-30',
        reason: undefined,
        admin_notes: 'Verified academics and PAN',
      });
    });

    // Click Hire & Issue Employee ID to complete Admin hiring process
    postSpy.mockResolvedValueOnce({
      data: {
        message: 'Candidate Aarav Reddy hired & assigned Employee ID CXAI-EMP-009.',
        application: {
          ...sampleApplicationsPayload.items[0],
          status: 'hired',
          valid_until: '2027-06-30',
          hired_employee_id: 'CXAI-EMP-009',
        },
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Hire & Issue Employee ID/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/admin/careers/applications/app-1/verify', {
        action: 'hire',
        valid_until: '2027-06-30',
        reason: undefined,
        admin_notes: 'Verified academics and PAN',
        onboard_employee: true,
      });
    });

    await waitFor(() => {
      expect(screen.getByText(/Assigned Employee ID: CXAI-EMP-009/i)).toBeInTheDocument();
    });
  });

  it('gives Admin direct access to create and edit recruitment postings with full eligibility and role fields', async () => {
    const samplePosting = {
      id: 'post-sec-1',
      job_code: 'CXAI-JOB-SEC-07',
      title: 'Application Security Analyst',
      department: 'Security',
      location: 'Hyderabad, India (Hybrid)',
      employment_type: 'Full-Time',
      experience_range: '1-3 Years',
      eligible_colleges: 'B.Tech / MCA Colleges',
      eligible_degrees: 'B.Tech, MCA',
      min_age: 19,
      max_age: 28,
      min_tenth_percentage: 60,
      min_twelfth_percentage: 60,
      min_cgpa: 7.0,
      compensation: '₹9 – ₹14 LPA',
      openings_count: 2,
      summary: 'Audit API security and document flows.',
      responsibilities: ['Run API reviews'],
      requirements: ['B.Tech CS'],
      skills: ['AppSec', 'Python'],
      application_deadline: '2026-12-31',
      is_active: true,
    };

    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/careers/postings') {
        return { data: { items: [samplePosting] } };
      }
      return { data: sampleApplicationsPayload };
    });

    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        message: 'Career posting CXAI-JOB-008 created.',
        posting: { ...samplePosting, id: 'post-new', job_code: 'CXAI-JOB-008', title: 'Cloud Ops Trainee' },
      },
    });
    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({
      data: {
        message: 'Career posting CXAI-JOB-SEC-07 updated.',
        posting: { ...samplePosting, openings_count: 5 },
      },
    });

    renderView('postings');

    await waitFor(() => {
      expect(screen.getByText('CXAI-JOB-SEC-07')).toBeInTheDocument();
    });

    // Dedicated Create Recruitment view: no Career Applications heading or Applicants/Job Postings tabs
    expect(screen.getByRole('heading', { name: 'Create Recruitment' })).toBeInTheDocument();
    expect(screen.queryByText(/Career Applications & Hiring Verification/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Applicants \(/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Job Postings \(/i })).not.toBeInTheDocument();

    // Create a new recruitment posting via the single Create Recruitment button
    expect(screen.queryByRole('button', { name: /Publish New Recruitment/i })).not.toBeInTheDocument();
    const createButtons = screen.getAllByRole('button', { name: /Create Recruitment/i });
    expect(createButtons).toHaveLength(1);
    fireEvent.click(createButtons[0]);
    expect(screen.getByRole('dialog', { name: 'Create Career Posting' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Role Title \*/i), {
      target: { value: 'Cloud Ops Trainee' },
    });
    fireEvent.change(screen.getByLabelText(/Department \*/i), {
      target: { value: 'Cloud Operations' },
    });
    fireEvent.change(screen.getByLabelText(/Work Location \*/i), {
      target: { value: 'Bengaluru, India (Hybrid)' },
    });
    fireEvent.change(screen.getByLabelText(/Role Overview \/ Summary \*/i), {
      target: { value: 'Automate enterprise document processing infrastructure and deployments.' },
    });
    fireEvent.change(screen.getByLabelText(/Key Responsibilities/i), {
      target: { value: 'Manage FastAPI pods\nMonitor health telemetry' },
    });
    fireEvent.change(screen.getByLabelText(/Skills \(comma-separated\)/i), {
      target: { value: 'Docker, Python, Linux' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Publish Recruitment/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/admin/careers/postings',
        expect.objectContaining({
          title: 'Cloud Ops Trainee',
          department: 'Cloud Operations',
          location: 'Bengaluru, India (Hybrid)',
          responsibilities: ['Manage FastAPI pods', 'Monitor health telemetry'],
          skills: ['Docker', 'Python', 'Linux'],
        })
      );
    });

    // Edit existing posting
    fireEvent.click(screen.getByRole('button', { name: 'Edit recruitment CXAI-JOB-SEC-07' }));
    expect(screen.getByRole('dialog', { name: 'Edit Career Posting' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Vacancies \(Openings\) \*/i), {
      target: { value: '5' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith(
        '/admin/careers/postings/post-sec-1',
        expect.objectContaining({ openings_count: 5 })
      );
    });
  });
});
