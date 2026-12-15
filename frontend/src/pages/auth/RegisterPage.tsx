import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Loader2, ArrowLeft, AlertCircle, X, ShieldCheck } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { AuthSideShowcase } from '@/components/auth/AuthSideShowcase';
import { getOAuthErrorMessage, getOAuthLoginUrl, OAuthProvider } from '@/utils/oauth';
import { setAnalyticsConsentLevel } from '@/utils/analytics';
import { GoogleIcon, FacebookIcon } from './SocialButtons';

export const RegisterPage: React.FC = () => {
  const [form, setForm] = useState({
    email: '',
    username: '',
    password: '',
    full_name: '',
    guardian_name: '',
    guardian_email: '',
  });
  const [ageGroup, setAgeGroup] = useState<'adult' | 'minor_with_guardian'>('adult');
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [analyticsConsent, setAnalyticsConsent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get('redirect');
  const safeRedirect =
    rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
      ? rawRedirect
      : null;
  const setAuth = useAuthStore((s) => s.setAuth);

  const update = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const registerMutation = useMutation({
    mutationFn: async () => {
      setRegError(null);
      const isMinor = ageGroup === 'minor_with_guardian';
      const payload = {
        full_name: form.full_name?.trim() || undefined,
        username: form.username.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        dpdp_consent: agreed,
        consent_version: '2026-DPDP-v1',
        age_group: ageGroup,
        analytics_consent: isMinor ? false : analyticsConsent,
        marketing_consent: false,
        guardian_name: isMinor ? form.guardian_name.trim() : undefined,
        guardian_email: isMinor ? form.guardian_email.trim().toLowerCase() : undefined,
        guardian_consent: isMinor ? guardianConsent : false,
      };
      const { data } = await apiClient.post('/auth/register', payload);
      return data;
    },
    onSuccess: async () => {
      setAnalyticsConsentLevel(ageGroup === 'adult' && analyticsConsent ? 'all' : 'essential');
      try {
        const loginParams = new URLSearchParams();
        loginParams.append('username', form.email.trim().toLowerCase());
        loginParams.append('password', form.password);
        const { data: loginData } = await apiClient.post('/auth/login', loginParams, {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        });
        setAuth(loginData.user, loginData.access_token, loginData.refresh_token, loginData.session_expires_at ?? null);
        navigate(safeRedirect || '/dashboard');
      } catch (loginErr) {
        navigate(safeRedirect ? `/login?redirect=${encodeURIComponent(safeRedirect)}` : '/login');
      }
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail;
      let msg = 'Registration failed. Please check your details.';
      if (typeof detail === 'string') {
        msg = detail;
      } else if (Array.isArray(detail) && detail.length > 0) {
        msg = detail.map((d: any) => d.msg || JSON.stringify(d)).join(' • ');
      }
      setRegError(msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (ageGroup === 'minor_with_guardian') {
      if (!form.guardian_name.trim() || form.guardian_name.trim().length < 2) {
        setRegError('Under the DPDP Act (Section 9), parent or guardian full name is required for users under 18.');
        return;
      }
      if (!form.guardian_email.trim()) {
        setRegError('Please provide a valid parent or guardian email address.');
        return;
      }
      if (form.guardian_email.trim().toLowerCase() === form.email.trim().toLowerCase()) {
        setRegError('Parent or guardian email must be different from the account email.');
        return;
      }
      if (!guardianConsent) {
        setRegError('Verifiable parent or legal guardian authorization is required for accounts under 18 years.');
        return;
      }
    }
    if (!agreed) {
      setRegError('Please confirm the DPDP Privacy Notice and Terms of Service to give explicit consent.');
      return;
    }
    registerMutation.mutate();
  };

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextSearch = safeRedirect ? `?redirect=${encodeURIComponent(safeRedirect)}` : '';
    const error = params.get('error');
    if (error) {
      setRegError(getOAuthErrorMessage(error));
      navigate(`/register${nextSearch}`, { replace: true });
    }
  }, [navigate, safeRedirect]);

  const handleSocialAuth = (provider: OAuthProvider) => {
    window.location.href = getOAuthLoginUrl(provider);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center pt-5 pb-24 sm:py-8 px-3 sm:px-6 relative overflow-hidden bg-[#FFFDFD] text-slate-900">
      {/* Balanced Light Warm Crimson Ambient Background Shade */}
      <div className="fixed inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top,rgba(239,68,68,0.02)_0%,rgba(254,226,226,0.028)_35%,rgba(255,253,253,0)_70%)]" />
      <div className="fixed -top-28 -left-28 w-[300px] sm:w-[480px] h-[300px] sm:h-[480px] bg-brand-500/[0.02] rounded-full blur-3xl pointer-events-none" />
      <div className="fixed -bottom-28 -right-28 w-[300px] sm:w-[500px] h-[300px] sm:h-[500px] bg-rose-500/[0.018] rounded-full blur-3xl pointer-events-none" />

      {/* Main Responsive Card Container */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="bg-white rounded-[24px] sm:rounded-[32px] shadow-[0_20px_60px_-15px_rgba(220,38,38,0.09)] border border-rose-200/60 max-w-md lg:max-w-5xl w-full p-5 sm:p-8 lg:p-10 relative z-10 flex flex-col lg:flex-row items-center justify-between gap-8 lg:gap-12"
      >
        {/* Left Side: Single Card on Mobile, Elevated Panel on Desktop */}
        <div className="w-full max-w-md mx-auto lg:mx-0 lg:bg-white lg:rounded-2xl lg:p-8 lg:shadow-[0_8px_30px_rgba(0,0,0,0.06)] lg:border lg:border-slate-100">
          {/* Header */}
          <div className="mb-5 sm:mb-6">
            <div className="flex items-center gap-3">
              <Link
                to="/"
                aria-label="Back to Home"
                title="Back to Home"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-50 hover:bg-rose-50 border border-slate-200/80 hover:border-brand-200 text-slate-700 hover:text-brand-600 transition-all shadow-2xs shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </Link>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-none">
                Sign Up
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-2">
              Already have an account?{' '}
              <Link
                to={safeRedirect ? `/login?redirect=${encodeURIComponent(safeRedirect)}` : '/login'}
                className="text-brand-600 font-bold hover:underline"
              >
                Login
              </Link>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {regError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                  <span>{regError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setRegError(null)}
                  className="text-red-400 hover:text-red-700 transition-colors shrink-0"
                  aria-label="Dismiss error"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {/* Full Name & Username */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Full Name
                </label>
                <input
                  id="reg-fullname"
                  type="text"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15 transition-all text-sm font-medium"
                  placeholder="John Doe"
                  value={form.full_name}
                  onChange={update('full_name')}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Username
                </label>
                <input
                  id="reg-username"
                  type="text"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15 transition-all text-sm font-medium"
                  placeholder="johndoe"
                  value={form.username}
                  onChange={update('username')}
                  required
                />
              </div>
            </div>

            {/* Email Address */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                className="w-full px-3.5 sm:px-4 py-2.5 rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15 transition-all text-sm font-medium"
                placeholder="you@example.com"
                value={form.email}
                onChange={update('email')}
                required
              />
            </div>

            {/* Password */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                Password
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  className="w-full px-3.5 sm:px-4 py-2.5 rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15 transition-all text-sm font-medium pr-11"
                  placeholder="Enter 6+ characters"
                  value={form.password}
                  onChange={update('password')}
                  required
                  minLength={6}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* DPDP Act Age Gate (<18 Children's Data Protection Sec. 9) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                  Age &amp; Guardian Verification (DPDP Act)
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAgeGroup('adult');
                    setGuardianConsent(false);
                  }}
                  className={`py-2 px-2.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                    ageGroup === 'adult'
                      ? 'bg-white border-brand-500 text-brand-700 shadow-2xs'
                      : 'bg-transparent border-slate-200 text-slate-600 hover:bg-white/70'
                  }`}
                >
                  18+ Years Old
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAgeGroup('minor_with_guardian');
                    setAnalyticsConsent(false);
                  }}
                  className={`py-2 px-2.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                    ageGroup === 'minor_with_guardian'
                      ? 'bg-white border-brand-500 text-brand-700 shadow-2xs'
                      : 'bg-transparent border-slate-200 text-slate-600 hover:bg-white/70'
                  }`}
                >
                  Under 18 (Guardian)
                </button>
              </div>

              {ageGroup === 'minor_with_guardian' && (
                <div className="space-y-2 pt-1 border-t border-slate-200/80">
                  <p className="text-[11px] text-slate-600 leading-snug">
                    DPDP Act Section 9 requires parent/legal guardian consent for users under 18. Tracking &amp; optional analytics stay strictly disabled.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      id="reg-guardian-name"
                      type="text"
                      placeholder="Parent / Guardian Name"
                      value={form.guardian_name}
                      onChange={update('guardian_name')}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-600"
                    />
                    <input
                      id="reg-guardian-email"
                      type="email"
                      placeholder="Parent / Guardian Email"
                      value={form.guardian_email}
                      onChange={update('guardian_email')}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-600"
                    />
                  </div>
                  <label className="flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer leading-tight">
                    <input
                      id="reg-guardian-consent"
                      type="checkbox"
                      checked={guardianConsent}
                      onChange={(e) => setGuardianConsent(e.target.checked)}
                      className="w-3.5 h-3.5 mt-0.5 rounded border-slate-300 text-brand-600 accent-brand-600 cursor-pointer shrink-0"
                    />
                    <span>
                      I am the parent/legal guardian consenting to this minor&apos;s account creation (no behavioral tracking or marketing applied).
                    </span>
                  </label>
                </div>
              )}
            </div>

            {/* Inline DPDP Privacy Notice Summary */}
            <div className="rounded-xl bg-brand-50/50 border border-brand-200/70 px-3 py-2 text-[11px] text-slate-600 leading-relaxed">
              <strong className="text-slate-800">Privacy Notice (DPDP Act):</strong> We collect your name, username, and email solely for account access &amp; workspace history. Files auto-delete cleanly. Withdraw consent or delete your account anytime in{' '}
              <span className="font-semibold text-slate-800">Settings</span> · Grievance Officer:{' '}
              <a href="mailto:grievance@ConvertXAI.com" className="text-brand-600 font-semibold hover:underline">
                grievance@ConvertXAI.com
              </a>
              .
            </div>

            {/* Primary affirmative DPDP consent checkbox */}
            <div className="flex items-start gap-2 pt-0.5">
              <input
                type="checkbox"
                id="terms"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500 accent-brand-600 cursor-pointer shrink-0"
              />
              <label htmlFor="terms" className="text-xs text-slate-600 cursor-pointer leading-tight">
                I give free, specific consent under the{' '}
                <Link to="/privacy" className="text-brand-600 font-semibold hover:underline">
                  DPDP Privacy Notice
                </Link>{' '}
                and accept the{' '}
                <Link to="/terms" className="text-brand-600 font-semibold hover:underline">
                  Terms of Service
                </Link>
                .
              </label>
            </div>

            {/* Optional un-ticked analytics consent (Adults 18+ only) */}
            {ageGroup === 'adult' && (
              <div className="flex items-start gap-2">
                <input
                  type="checkbox"
                  id="reg-analytics-consent"
                  checked={analyticsConsent}
                  onChange={(e) => setAnalyticsConsent(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500 accent-brand-600 cursor-pointer shrink-0"
                />
                <label htmlFor="reg-analytics-consent" className="text-[11px] text-slate-500 cursor-pointer leading-tight">
                  Optional: Allow privacy-first product analytics (disabled by default; withdraw anytime).
                </label>
              </div>
            )}

            {/* Register Button */}
            <button
              id="reg-submit"
              type="submit"
              disabled={registerMutation.isPending}
              className="w-full py-3.5 mt-2 bg-gradient-to-r from-[#dc2626] to-[#ef4444] hover:from-[#b91c1c] hover:to-[#dc2626] text-white font-bold rounded-xl shadow-lg shadow-red-600/25 hover:shadow-xl hover:shadow-red-600/35 transition-all active:scale-[0.99] tracking-wider text-sm flex items-center justify-center gap-2 uppercase"
            >
              {registerMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Creating Account...</span>
                </>
              ) : (
                <span>CREATE ACCOUNT</span>
              )}
            </button>
          </form>

          {/* Social Divider */}
          <div className="flex items-center gap-3 my-4">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-[11px] text-slate-400 font-medium">or sign up with</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          {/* Social Login Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleSocialAuth('Google')}
              className="py-2 px-3 border border-slate-200 hover:border-slate-300 rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors shadow-sm"
            >
              <GoogleIcon />
              <span>Google</span>
            </button>
            <button
              type="button"
              onClick={() => handleSocialAuth('Facebook')}
              className="py-2 px-3 border border-slate-200 hover:border-slate-300 rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors shadow-sm"
            >
              <FacebookIcon />
              <span>Facebook</span>
            </button>
          </div>
        </div>

        {/* Right Side: All File Converter Showcase */}
        <AuthSideShowcase />
      </motion.div>
    </div>
  );
};

export default RegisterPage;
