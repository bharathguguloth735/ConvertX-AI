import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import apiClient from '@/api/client';
import { CareersPage } from '../CareersPage';

const samplePostingsPayload = {
  total: 2,
  departments: ['Engineering', 'Finance & Commerce'],
  summary: {
    total_roles: 2,
    total_openings: 8,
    departments_count: 2,
  },
  postings: [
    {
      id: 'post-1',
      job_code: 'CXAI-JOB-ENG-01',
      title: 'Software Development Engineer (Full Stack)',
      department: 'Engineering',
      location: 'Hyderabad, India (Hybrid)',
      employment_type: 'Full-Time',
      experience_range: '0-2 Years',
      eligible_colleges: 'B.Tech / B.E. / MCA (Accredited Engineering Colleges)',
      eligible_degrees: 'B.Tech, B.E., MCA',
      min_age: 18,
      max_age: 28,
      min_tenth_percentage: 60,
      min_twelfth_percentage: 60,
      min_cgpa: 6.5,
      compensation: '₹8 – ₹14 LPA',
      openings_count: 5,
      summary: 'Build AI & PDF engines.',
      responsibilities: ['Build APIs'],
      requirements: ['B.Tech graduate'],
      skills: ['Python', 'React'],
      application_deadline: '2026-12-31',
      is_active: true,
    },
    {
      id: 'post-2',
      job_code: 'CXAI-JOB-FIN-04',
      title: 'Finance & Billing Analyst',
      department: 'Finance & Commerce',
      location: 'Hyderabad, India',
      employment_type: 'Full-Time',
      experience_range: '0-3 Years',
      eligible_colleges: 'B.Com / BBA Finance Colleges',
      eligible_degrees: 'B.Com, BBA',
      min_age: 19,
      max_age: 28,
      min_tenth_percentage: 55,
      min_twelfth_percentage: 60,
      min_cgpa: 6.0,
      compensation: '₹5.5 – ₹9 LPA',
      openings_count: 3,
      summary: 'GST & settlement audits.',
      responsibilities: ['Audit GST'],
      requirements: ['B.Com'],
      skills: ['Excel', 'GST'],
      application_deadline: '2026-12-31',
      is_active: true,
    },
  ],
};

describe('CareersPage & 4-Step Enterprise Application Form', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('displays department recruitments with college & age criteria and submits all 4 application steps', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: samplePostingsPayload });
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        message: 'Application CXAI-APP-001 submitted.',
        application: {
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
          tenth_school: 'Bhashyam High School',
          tenth_board: 'SSC',
          tenth_year: '2019',
          tenth_percentage: 92.4,
          twelfth_college: 'Narayana Jr College',
          twelfth_stream: 'MPC',
          twelfth_year: '2021',
          twelfth_percentage: 94.1,
          studied_colleges: [],
          current_program: 'B.Tech / B.E.',
          current_college_name: 'JNTU Hyderabad',
          specialization: 'CSE',
          graduation_year: '2025',
          current_cgpa: 8.65,
          additional_educations: [],
          id_type: 'PAN Card',
          id_number: 'ABCDE1234F',
          resume_filename: 'aarav-resume.pdf',
          resume_mime_type: 'application/pdf',
          resume_size: 2048,
          id_doc_filename: 'aarav-id.png',
          id_doc_mime_type: 'image/png',
          id_doc_size: 1024,
          ai_confidence_score: 0.9,
          detected_keywords: [],
          eligibility_passed: true,
          eligibility_notes: 'Meets all criteria',
          status: 'pending_verification',
        },
      },
    });

    render(
      <MemoryRouter>
        <CareersPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Software Development Engineer (Full Stack)')).toBeInTheDocument();
    });

    // Metrics banner removed; Job + Location search bar, Benefits, Framework & Expandable Role Details visible
    expect(screen.queryByText('Total Vacancies')).not.toBeInTheDocument();
    expect(screen.getByTestId('careers-search-box')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Find Jobs' })).toBeInTheDocument();
    expect(screen.getByTestId('careers-benefits-section')).toBeInTheDocument();
    expect(screen.getByText(/Employee Benefits, Growth & Work Culture/i)).toBeInTheDocument();
    expect(screen.queryByTestId('recruitment-framework-section')).not.toBeInTheDocument();
    expect(screen.getByTestId('careers-how-we-hire-section')).toBeInTheDocument();
    expect(screen.getByText('How We Hire at ConvertXAI')).toBeInTheDocument();
    expect(screen.getByTestId('interview-guide-engineering')).toBeInTheDocument();

    // Removed count badge and college filter dropdown for all users; section dividers removed
    expect(screen.queryByTestId('open-recruitments-count')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Filter by college degree/i)).not.toBeInTheDocument();
    expect(screen.queryByText('All Colleges / Streams')).not.toBeInTheDocument();
    const benefitsSection = screen.getByTestId('careers-benefits-section');
    expect(benefitsSection.querySelector('.border-b')).toBeNull();
    const hireSection = screen.getByTestId('careers-how-we-hire-section');
    expect(hireSection.querySelector('.border-b')).toBeNull();

    // Switch stream interview prep guide to Commerce (B.Com / BBA)
    fireEvent.click(screen.getByRole('button', { name: /Finance & Commerce \(B\.Com \/ BBA\)/i }));
    expect(screen.getByTestId('interview-guide-commerce')).toBeInTheDocument();
    expect(screen.getByText(/Billing Reconciliation, GST & Excel Case Study/i)).toBeInTheDocument();

    // Filter by location ("Hybrid") matches only role 1, then clear location brings both back
    const locInput = screen.getByLabelText(/Search by location/i);
    expect(locInput).not.toHaveAttribute('list');
    expect(document.querySelector('datalist')).toBeNull();
    fireEvent.change(locInput, { target: { value: 'Hybrid' } });
    expect(screen.getByText('Software Development Engineer (Full Stack)')).toBeInTheDocument();
    expect(screen.queryByText('Finance & Billing Analyst')).not.toBeInTheDocument();
    fireEvent.change(locInput, { target: { value: '' } });
    expect(screen.getByText('Finance & Billing Analyst')).toBeInTheDocument();

    // Toggle expandable role responsibilities & requirements
    const detailToggles = screen.getAllByRole('button', {
      name: /View Responsibilities & Requirements/i,
    });
    fireEvent.click(detailToggles[0]);
    expect(screen.getByTestId('posting-details-post-1')).toBeInTheDocument();
    expect(screen.getByText('Build APIs')).toBeInTheDocument();

    expect(screen.getByText(/B\.Tech \/ B\.E\. \/ MCA/i)).toBeInTheDocument();
    expect(screen.getByText(/18–28 yrs/i)).toBeInTheDocument();

    // Open 4-step modal for Engineer role
    const applyButtons = screen.getAllByRole('button', { name: /Apply Now/i });
    fireEvent.click(applyButtons[0]);

    const dialog = screen.getByRole('dialog', { name: /Apply for Software Development Engineer/i });
    expect(dialog).toBeInTheDocument();
    expect(dialog.parentElement?.className).toContain('z-[130]');
    expect(screen.getByText('2. 10th & 12th Marks')).toBeInTheDocument();
    expect(screen.getByText('4. Resume & Valid ID')).toBeInTheDocument();

    // Step 1: Personal Details
    fireEvent.change(screen.getByLabelText(/Full Name \*/i), { target: { value: 'Aarav Reddy' } });
    fireEvent.change(screen.getByLabelText(/Email Address \*/i), { target: { value: 'aarav@example.com' } });
    fireEvent.change(screen.getByLabelText(/Phone Number \*/i), { target: { value: '+91 98765 43210' } });
    fireEvent.change(screen.getByLabelText(/Date of Birth \*/i), { target: { value: '2003-05-14' } });
    fireEvent.change(screen.getByLabelText(/Current City \/ Location \*/i), { target: { value: 'Hyderabad' } });
    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));

    // Step 2: 10th, 12th & Studied Colleges
    expect(screen.getByText(/Step 2: 10th & 12th Marks/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/10th School Name \*/i), { target: { value: 'Bhashyam High School' } });
    fireEvent.change(screen.getByLabelText(/10th Marks % \*/i), { target: { value: '92.4' } });
    fireEvent.change(screen.getByLabelText(/12th \/ Junior College Name \*/i), {
      target: { value: 'Narayana Jr College' },
    });
    fireEvent.change(screen.getByLabelText(/12th Marks % \*/i), { target: { value: '94.1' } });
    fireEvent.change(screen.getByLabelText('Studied college 1 name'), {
      target: { value: 'Narayana Junior College' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));

    // Step 3: Present College (B.Tech / Degree / B.Com) & Other Education + CGPA
    expect(screen.getByText(/Step 3: Present College/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Present College \/ University Name \*/i), {
      target: { value: 'JNTU Hyderabad' },
    });
    fireEvent.change(screen.getByLabelText(/Present CGPA/i), { target: { value: '8.65' } });
    fireEvent.click(screen.getByRole('button', { name: /Add Other Education/i }));
    fireEvent.change(screen.getByLabelText('Additional education 1 course'), {
      target: { value: 'Cloud Architecture' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Next Step/i }));

    // Step 4: Resume Upload, Valid ID Proof Upload & Submit
    expect(screen.getByText(/Step 4: Resume Upload, Valid ID Proof/i)).toBeInTheDocument();
    const resumeInput = document.getElementById('career-resume-upload') as HTMLInputElement;
    const idInput = document.getElementById('career-id-doc-upload') as HTMLInputElement;
    fireEvent.change(resumeInput, {
      target: { files: [new File(['%PDF-1.4 resume'], 'aarav-resume.pdf', { type: 'application/pdf' })] },
    });
    fireEvent.change(idInput, {
      target: { files: [new File(['png'], 'aarav-id.png', { type: 'image/png' })] },
    });
    fireEvent.change(screen.getByLabelText(/Valid ID Number \*/i), { target: { value: 'ABCDE1234F' } });
    fireEvent.click(
      screen.getByLabelText(/I consent under the Digital Personal Data Protection Act/i)
    );

    fireEvent.submit(screen.getByRole('button', { name: /Submit Application/i }).closest('form')!);

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        '/careers/apply',
        expect.any(FormData),
        expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } })
      );
    });

    const confirmation = await screen.findByTestId('career-application-confirmation');
    expect(confirmation).toHaveTextContent('CXAI-APP-001');
    expect(confirmation).toHaveTextContent('Aarav Reddy');

    // Close modal and verify Hiring Process Status Tracker on /careers
    fireEvent.click(screen.getByRole('button', { name: /Done & Return to Careers/i }));
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      data: {
        found: true,
        application_code: 'CXAI-APP-001',
        job_code: 'CXAI-JOB-ENG-01',
        job_title: 'Software Development Engineer (Full Stack)',
        department: 'Engineering',
        status: 'shortlisted',
        eligibility_passed: true,
        eligibility_notes: 'Meets all criteria',
        valid_until: '2027-06-30',
        stages: [
          { step: 1, key: 'submitted', title: 'Application Submitted', detail: 'Received', state: 'completed' },
          { step: 2, key: 'verified', title: 'Document & Eligibility Verification', detail: 'Verified', state: 'completed' },
          { step: 3, key: 'shortlisted', title: 'Shortlisted & Domain Assessment', detail: 'Scheduled', state: 'current' },
          { step: 4, key: 'hired', title: 'Final Selection & Onboarding', detail: 'Pending', state: 'upcoming' },
        ],
      },
    });
    fireEvent.change(screen.getByLabelText('Track Application Code'), {
      target: { value: 'CXAI-APP-001' },
    });
    fireEvent.change(screen.getByLabelText('Track Registered Email'), {
      target: { value: 'aarav@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Track Hiring Status/i }));

    const trackCard = await screen.findByTestId('careers-track-result');
    expect(trackCard).toHaveTextContent('CXAI-APP-001');
    expect(trackCard).toHaveTextContent('Shortlisted & Domain Assessment');

    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        application_code: 'CXAI-APP-001',
        message: 'Application CXAI-APP-001 permanently withdrawn and deleted under Data Protection Act.',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Withdraw & Delete Application Data/i }));
    const withdrawConfirm = await screen.findByTestId('careers-withdraw-confirmation');
    expect(withdrawConfirm).toHaveTextContent('CXAI-APP-001');
  });
});
