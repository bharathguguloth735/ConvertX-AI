import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Loader2, ArrowLeft, CheckCircle2, KeyRound, X, AlertCircle } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { AuthSideShowcase } from '@/components/auth/AuthSideShowcase';
import { getOAuthErrorMessage, getOAuthLoginUrl, OAuthProvider } from '@/utils/oauth';
import { GoogleIcon, FacebookIcon } from './SocialButtons';

export const LoginPage: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get('redirect');
  const safeRedirect =
    rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
      ? rawRedirect
      : null;
  const setAuth = useAuthStore((s) => s.setAuth);

  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSubmitted, setForgotSubmitted] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextSearch = safeRedirect ? `?redirect=${encodeURIComponent(safeRedirect)}` : '';
    if (params.get('expired') === 'true') {
      setAuthError('Your session has expired. Please log in again.');
      navigate(`/login${nextSearch}`, { replace: true });
      return;
    }
    const error = params.get('error');
    if (error) {
      setAuthError(getOAuthErrorMessage(error));
      navigate(`/login${nextSearch}`, { replace: true });
    }
  }, [navigate, safeRedirect]);

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail) return;
    setForgotLoading(true);
    setForgotError(null);
    try {
      await apiClient.post('/auth/forgot-password', { email: forgotEmail });
      setForgotSubmitted(true);
    } catch (err: any) {
      setForgotError(err.response?.data?.detail || 'Failed to dispatch reset link. Please try again.');
    } finally {
      setForgotLoading(false);
    }
  };

  const loginMutation = useMutation({
    mutationFn: async () => {
      setAuthError(null);
      const cleanUser = username.trim();
      const params = new URLSearchParams();
      params.append('username', cleanUser);
      params.append('password', password);
      const { data } = await apiClient.post('/auth/login', params, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      return data;
    },
    onSuccess: (data) => {
      setAuth(data.user, data.access_token, data.refresh_token, data.session_expires_at ?? null);
      navigate(safeRedirect || (data.user.role === 'admin' ? '/admin' : '/dashboard'));
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail;
      let msg = 'Invalid credentials. Please check your details and try again.';
      if (typeof detail === 'string') {
        msg = detail;
      } else if (Array.isArray(detail) && detail.length > 0) {
        msg = detail.map((d: any) => d.msg || JSON.stringify(d)).join(' • ');
      }
      setAuthError(msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loginMutation.mutate();
  };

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
                Login
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-2">
              Don&apos;t have an account yet?{' '}
              <Link
                to={safeRedirect ? `/register?redirect=${encodeURIComponent(safeRedirect)}` : '/register'}
                className="text-brand-600 font-bold hover:underline"
              >
                Sign Up
              </Link>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {authError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                  <span>{authError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAuthError(null)}
                  className="text-red-400 hover:text-red-700 transition-colors shrink-0"
                  aria-label="Dismiss error"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {/* Email Address or Username */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Email Address or Username
              </label>
              <input
                id="login-username"
                type="text"
                className="w-full px-3.5 sm:px-4 py-3 rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15 transition-all text-sm font-medium"
                placeholder="you@example.com or username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoFocus
              />
            </div>

            {/* Password */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotEmail(username || '');
                    setForgotSubmitted(false);
                    setShowForgotPassword(true);
                  }}
                  className="text-xs text-brand-600 font-bold hover:underline"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  className="w-full px-3.5 sm:px-4 py-3 rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15 transition-all text-sm font-medium pr-11"
                  placeholder="Enter 6+ characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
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

            {/* Remember Me */}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="rememberMe"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 accent-brand-600 cursor-pointer"
              />
              <label
                htmlFor="rememberMe"
                className="text-xs text-slate-600 font-medium cursor-pointer select-none"
              >
                Remember me
              </label>
            </div>

            {/* Login Button */}
            <button
              id="login-submit"
              type="submit"
              disabled={loginMutation.isPending}
              className="w-full py-3.5 mt-2 bg-gradient-to-r from-[#dc2626] to-[#ef4444] hover:from-[#b91c1c] hover:to-[#dc2626] text-white font-bold rounded-xl shadow-lg shadow-red-600/25 hover:shadow-xl hover:shadow-red-600/35 transition-all active:scale-[0.99] tracking-wider text-sm flex items-center justify-center gap-2 uppercase"
            >
              {loginMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Logging in...</span>
                </>
              ) : (
                <span>LOGIN</span>
              )}
            </button>
          </form>

          {/* Social Divider */}
          <div className="flex items-center gap-3 my-5">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">or login with</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          {/* Social Login Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleSocialAuth('Google')}
              className="py-2.5 px-3 border border-slate-200 hover:border-slate-300 rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors shadow-sm"
            >
              <GoogleIcon />
              <span>Google</span>
            </button>
            <button
              type="button"
              onClick={() => handleSocialAuth('Facebook')}
              className="py-2.5 px-3 border border-slate-200 hover:border-slate-300 rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors shadow-sm"
            >
              <FacebookIcon />
              <span>Facebook</span>
            </button>
          </div>

          <p className="mt-4 text-[11px] leading-relaxed text-slate-500 text-center">
            By signing in (including via Google or Facebook), you agree to our{' '}
            <Link to="/terms" className="text-brand-600 font-semibold hover:underline">
              Terms
            </Link>{' '}
            and{' '}
            <Link to="/privacy" className="text-brand-600 font-semibold hover:underline">
              DPDP Privacy Notice
            </Link>
            . Optional analytics cookies stay off until opted in; withdraw consent or delete your account anytime in Settings. Grievance Officer:{' '}
            <a href="mailto:grievance@ConvertXAI.com" className="text-brand-600 font-semibold hover:underline">
              grievance@ConvertXAI.com
            </a>
            .
          </p>
        </div>

        {/* Right Side: All File Converter Showcase */}
        <AuthSideShowcase />
      </motion.div>

      {/* Forgot Password Modal */}
      {showForgotPassword && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-slate-100 relative">
            <button
              onClick={() => setShowForgotPassword(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 p-1 rounded-xl hover:bg-slate-100 transition-colors"
              aria-label="Close dialog"
            >
              <X className="w-5 h-5" />
            </button>

            {!forgotSubmitted ? (
              <>
                <div className="w-12 h-12 rounded-2xl bg-rose-50 text-brand-600 flex items-center justify-center mb-4 shadow-xs">
                  <KeyRound className="w-6 h-6" />
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mb-1.5">
                  Reset Password
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mb-6 leading-relaxed">
                  Enter your registered account email. We'll send you a secure 30-minute password reset link.
                </p>
                <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
                  {forgotError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center justify-between gap-2">
                      <span>{forgotError}</span>
                      <button
                        type="button"
                        onClick={() => setForgotError(null)}
                        className="text-red-400 hover:text-red-700 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Account Email
                    </label>
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-500/15 transition-all text-sm font-medium"
                      autoFocus
                    />
                  </div>
                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowForgotPassword(false)}
                      className="flex-1 py-3 px-4 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={forgotLoading}
                      className="flex-1 py-3 px-4 bg-gradient-to-r from-[#dc2626] to-[#ef4444] hover:from-[#b91c1c] hover:to-[#dc2626] text-white font-bold text-xs rounded-xl shadow-lg shadow-red-600/25 disabled:opacity-50 flex items-center justify-center gap-2 transition-all"
                    >
                      {forgotLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" /> Sending...
                        </>
                      ) : (
                        'Send Reset Link'
                      )}
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="text-center py-2">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4 shadow-xs">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-black text-slate-900 tracking-tight mb-2">
                  Check Your Inbox
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-6">
                  If an account exists for <span className="font-bold text-slate-800">{forgotEmail}</span>, you will receive an email with instructions to reset your password.
                </p>
                <button
                  onClick={() => setShowForgotPassword(false)}
                  className="w-full py-3 px-4 bg-gradient-to-r from-[#dc2626] to-[#ef4444] hover:from-[#b91c1c] hover:to-[#dc2626] text-white font-bold text-xs rounded-xl shadow-lg shadow-red-600/20 transition-all"
                >
                  Return to Login
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LoginPage;
