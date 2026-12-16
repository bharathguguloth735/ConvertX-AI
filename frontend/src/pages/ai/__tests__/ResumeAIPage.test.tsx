import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { uploadWithProgress } from '@/api/client';
import { ResumeAIPage } from '../ResumeAIPage';
import { useAuthStore } from '@/store/authStore';

vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn().mockResolvedValue({
      data: {
        is_authenticated: true,
        is_guest: false,
        plan: 'pro',
        plan_name: 'Pro',
        is_unlimited: false,
        credits_used: 2,
        credits_limit: 500,
        credits_remaining: 498,
      },
    }),
    post: vi.fn(),
  },
  uploadWithProgress: vi.fn(),
  getUserFriendlyErrorMessage: (e: any) => e?.message || 'Error',
}));

describe('ResumeAIPage ATS Score & Structure Analysis', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      user: {
        id: 'u_pro',
        email: 'pro@example.com',
        username: 'prouser',
        role: 'user',
        plan: 'pro',
        is_active: true,
        is_email_verified: true,
      } as any,
      accessToken: 'tok',
      isAuthenticated: true,
    });
  });

  it('hides ATS Target Benchmark inputs for all users and analyzes resume directly on upload', async () => {
    vi.mocked(uploadWithProgress).mockResolvedValueOnce({
      data: {
        filename: 'ananya_resume.pdf',
        ats_score: 84,
        extracted: {
          candidate_name: 'Ananya Deshmukh',
          email: 'ananya@example.com',
          phone: '+91 9876543210',
          summary: 'Backend architect focused on high-scale APIs.',
          skills: ['Python', 'FastAPI', 'PostgreSQL', 'Docker'],
          experience: [
            {
              role: 'Senior Backend Engineer',
              company: 'FinScale Tech',
              duration: 'Jan 2022 - Present',
              highlights: 'Reduced p95 latency by 42%.',
            },
          ],
          education: [
            { degree: 'B.Tech Computer Science', institution: 'NIT Warangal', year: '2019' },
          ],
          strengths: ['Python', 'FastAPI'],
        },
        ats_analysis: {
          score: 84,
          max_score: 100,
          grade: 'Good',
          band: 'good',
          target_role: 'Backend Architect',
          benchmark_label: 'Backend Architect (Backend Engineering)',
          summary: 'Competitive ATS score with clear sections; targeted metrics or role keywords can push this past 85.',
          word_count: 420,
          estimated_pages: 1,
          links_found: ['https://linkedin.com/in/ananya'],
          breakdown: [
            {
              key: 'contact',
              label: 'Contact & Profile',
              score: 15,
              max_score: 15,
              percentage: 100,
              status: 'strong',
              feedback: 'All core contact details, links, and profile summary detected.',
            },
            {
              key: 'structure',
              label: 'Structure & Formatting',
              score: 18,
              max_score: 20,
              percentage: 90,
              status: 'strong',
              feedback: 'Clean standard sections detected.',
            },
            {
              key: 'skills',
              label: 'Skills & Role Keywords',
              score: 20,
              max_score: 25,
              percentage: 80,
              status: 'strong',
              feedback: '4 verified skills matched against Backend Architect.',
            },
            {
              key: 'experience',
              label: 'Experience & Impact',
              score: 18,
              max_score: 25,
              percentage: 72,
              status: 'good',
              feedback: 'Strong execution history.',
            },
            {
              key: 'education',
              label: 'Education & Credentials',
              score: 13,
              max_score: 15,
              percentage: 87,
              status: 'strong',
              feedback: 'Academic credentials verified.',
            },
          ],
          structure_checks: [
            { key: 'email', label: 'Email Address', passed: true, detail: 'ananya@example.com' },
            { key: 'quantified_metrics', label: 'Quantified Metrics', passed: true, detail: '2 measurable KPI(s) detected' },
          ],
          keyword_audit: {
            matched: ['Python', 'FastAPI'],
            missing: ['Kubernetes', 'Redis'],
            match_rate: 50,
            source: 'job_description',
          },
          metrics_found: ['42%', '250k+'],
          action_verbs_found: ['architected', 'reduced'],
          recommendations: [
            {
              priority: 'high',
              category: 'Skills & Role Keywords',
              title: 'Incorporate missing Backend Architect keywords',
              detail: 'Consider adding Kubernetes, Redis where genuinely applied.',
              potential_gain: 5,
            },
          ],
        },
      },
    } as any);

    const { container } = render(
      <MemoryRouter>
        <ResumeAIPage />
      </MemoryRouter>
    );

    expect(screen.queryByText(/ATS Target Benchmark/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Target Role or Industry/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Job Description for Keyword Match/i)).not.toBeInTheDocument();

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const resumeFile = new File(['dummy resume'], 'ananya_resume.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [resumeFile] } });

    await waitFor(() => {
      expect(screen.getByTestId('ats-score-card')).toBeInTheDocument();
    });

    const uploadCall = vi.mocked(uploadWithProgress).mock.calls[0];
    expect(uploadCall[0]).toBe('/ai/analyze-resume');
    const submittedFormData = uploadCall[1] as FormData;
    expect(submittedFormData.get('target_role')).toBeNull();
    expect(submittedFormData.get('job_description')).toBeNull();

    expect(screen.getByTestId('ats-score-value')).toHaveTextContent('84');
    expect(screen.getByText('Weighted ATS Calculation (84 / 100 pts)')).toBeInTheDocument();
    expect(screen.getByTestId('ats-breakdown')).toHaveTextContent('Contact & Profile');
    expect(screen.getByTestId('ats-breakdown')).toHaveTextContent('15 / 15 pts (100%)');
    expect(screen.getByTestId('ats-structure-checklist')).toHaveTextContent('2/2 Passed');
    expect(screen.getByTestId('ats-keyword-audit')).toHaveTextContent('50% Match Rate');
    expect(screen.getByTestId('ats-keyword-audit')).toHaveTextContent('+ Kubernetes');
    expect(screen.getByTestId('ats-recommendations')).toHaveTextContent('+5 pts');
  });

  it('also keeps ATS Target Benchmark inputs removed for guest users', async () => {
    useAuthStore.setState({
      user: null,
      accessToken: null,
      isAuthenticated: false,
    });

    render(
      <MemoryRouter>
        <ResumeAIPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Drag & Drop File Here/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/ATS Target Benchmark/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Target Role or Industry/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Job Description for Keyword Match/i)).not.toBeInTheDocument();
  });
});
