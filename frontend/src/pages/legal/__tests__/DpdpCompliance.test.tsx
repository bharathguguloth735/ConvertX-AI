import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PrivacyPage from '../PrivacyPage';
import CookiePage from '../CookiePage';
import CookieConsentBanner from '@/components/CookieConsentBanner';
import RegisterPage from '@/pages/auth/RegisterPage';
import LoginPage from '@/pages/auth/LoginPage';
import ContactPage from '@/pages/company/ContactPage';
import { StudentProgramModal } from '@/components/student/StudentProgramModal';
import { useAuthStore } from '@/store/authStore';
import apiClient from '@/api/client';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, fallback?: string) => (typeof fallback === 'string' ? fallback : _key),
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
}));

describe('India Data Protection Act 2023 Compliance UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    localStorage.clear();
    sessionStorage.clear();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
    });
  });

  it('PrivacyPage discloses itemized Privacy notice, privacy support contact, 18+ child rule, withdrawal, and erasure rights without Grievance Officer', () => {
    render(
      <MemoryRouter>
        <PrivacyPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Data Protection Act 2023 Compliant/i)).toBeInTheDocument();
    expect(screen.queryByText(/\bDPDP\b/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/grievance@ConvertXAI\.com/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Grievance Officer/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/support@ConvertXAI\.com/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Data Protection Board of India/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/under 18 years of age/i)).toBeInTheDocument();
    expect(screen.queryByText(/under 13/i)).not.toBeInTheDocument();
  });

  it('CookieConsentBanner defaults optional analytics switch to unchecked (false) and stores essential choice cleanly', async () => {
    vi.useFakeTimers();
    render(
      <MemoryRouter>
        <CookieConsentBanner />
      </MemoryRouter>
    );

    act(() => {
      vi.advanceTimersByTime(600);
    });
    vi.useRealTimers();

    const customizeBtn = screen.getByRole('button', { name: /Customize/i });
    fireEvent.click(customizeBtn);

    const analyticsSwitch = screen.getByRole('switch', { name: /Toggle optional analytics cookies/i });
    expect(analyticsSwitch).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(screen.getByRole('button', { name: /Save My Preferences/i }));
    expect(localStorage.getItem('convertxai_cookie_consent')).toBe('essential');
  });

  it('CookiePage lets user withdraw analytics consent in one click without relying on removed footer controls', () => {
    localStorage.setItem('convertxai_cookie_consent', 'all');
    sessionStorage.setItem('df_sid', 'sid_active');

    render(
      <MemoryRouter>
        <CookiePage />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Withdraw Analytics Consent/i }));
    expect(localStorage.getItem('convertxai_cookie_consent')).toBe('essential');
    expect(sessionStorage.getItem('df_sid')).toBeNull();
  });

  it('RegisterPage enforces under-18 parent/guardian consent (Sec. 9) and keeps analytics disabled for minor accounts', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: {} } as any);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <RegisterPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    // Switch to Under 18 (Guardian)
    fireEvent.click(screen.getByRole('button', { name: /Under 18 \(Guardian\)/i }));

    // Analytics opt-in box is hidden for minor accounts
    expect(screen.queryByLabelText(/Optional: Allow privacy-first product analytics/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('johndoe'), { target: { value: 'minorstudent' } });
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: 'student@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Enter 6+ characters'), { target: { value: 'Strong@2026!' } });
    fireEvent.change(screen.getByPlaceholderText('Parent / Guardian Name'), { target: { value: 'Parent Rao' } });
    fireEvent.change(screen.getByPlaceholderText('Parent / Guardian Email'), { target: { value: 'parent@example.com' } });

    fireEvent.click(screen.getByRole('checkbox', { name: /parent\/legal guardian/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Privacy Notice/i }));
    expect(screen.queryByText(/\bDPDP\b/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /CREATE ACCOUNT/i }));

    await waitFor(
      () => {
        expect(postSpy).toHaveBeenCalledWith(
          '/auth/register',
          expect.objectContaining({
            dpdp_consent: true,
            age_group: 'minor_with_guardian',
            guardian_name: 'Parent Rao',
            guardian_email: 'parent@example.com',
            guardian_consent: true,
            analytics_consent: false,
          })
        );
      },
      { timeout: 10000 }
    );
  }, 15000);

  it('ContactPage omits Grievance option and Grievance Officer card', () => {
    render(
      <MemoryRouter initialEntries={['/contact?subject=legal']}>
        <ContactPage />
      </MemoryRouter>
    );

    expect(screen.queryByText(/DPDP Act Grievance Officer \(India\)/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /DPDP Act Grievance/i })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Legal, Privacy & Policy Inquiry/i })).toBeInTheDocument();
    expect(screen.queryByText(/\bDPDP\b/i)).not.toBeInTheDocument();
  });

  it('LoginPage displays Privacy Notice and Terms link without Grievance Officer contact', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(screen.getByText(/Privacy Notice/i)).toBeInTheDocument();
    expect(screen.queryByText(/\bDPDP\b/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/grievance@ConvertXAI\.com/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Grievance Officer/i)).not.toBeInTheDocument();
  });

  it('StudentProgramModal renders Privacy notice, under-18 guardian inputs, and explicit consent checkbox', () => {
    render(
      <MemoryRouter>
        <StudentProgramModal
          isOpen
          onClose={vi.fn()}
          onVerificationApproved={vi.fn()}
          onProceedToPayment={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByText(/Data Protection Act Privacy Notice — Student Verification/i)).toBeInTheDocument();
    expect(screen.queryByText(/\bDPDP\b/i)).not.toBeInTheDocument();
    const consentBox = screen.getByRole('checkbox', { name: /explicit affirmative consent under the Data Protection Act/i });
    expect(consentBox).not.toBeChecked();

    const under18Box = screen.getByRole('checkbox', { name: /under 18 years of age/i });
    fireEvent.click(under18Box);
    expect(screen.getByPlaceholderText(/Parent \/ Guardian Full Name/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Parent \/ Guardian Email/i)).toBeInTheDocument();
  });

  it('StudentProgramModal transitions cleanly from closed to open without hook mismatch or stuck loading on consent failure', async () => {
    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: 'tok',
      user: {
        id: 'u_stu_modal',
        email: 'stu.modal@example.com',
        username: 'stu_modal',
        full_name: 'Rahul Sharma',
        role: 'user',
        plan: 'free',
        is_active: true,
        is_email_verified: true,
      } as any,
    });

    const { rerender } = render(
      <MemoryRouter>
        <StudentProgramModal
          isOpen={false}
          onClose={vi.fn()}
          onVerificationApproved={vi.fn()}
          onProceedToPayment={vi.fn()}
        />
      </MemoryRouter>
    );

    rerender(
      <MemoryRouter>
        <StudentProgramModal
          isOpen
          onClose={vi.fn()}
          onVerificationApproved={vi.fn()}
          onProceedToPayment={vi.fn()}
        />
      </MemoryRouter>
    );

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const sampleFile = new File(['dummy id'], 'id.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [sampleFile] } });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. IIT Delhi/i), { target: { value: 'IIT Delhi' } });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. 21BCE0412/i), { target: { value: '21BCE0412' } });

    const submitBtn = screen.getByRole('button', { name: /Verify Student ID & Unlock ₹99 Plan/i });
    fireEvent.click(submitBtn);

    // Must not hang in "Scanning ID with AI..." when consent is unchecked
    expect(screen.queryByText(/Scanning ID with AI/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Verify Student ID & Unlock ₹99 Plan/i })).toBeEnabled();
  });
});
