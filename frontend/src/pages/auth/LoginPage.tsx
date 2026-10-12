import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Loader2, ArrowLeft, Zap, CheckCircle2, KeyRound, X } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { AuthSideShowcase } from '@/components/auth/AuthSideShowcase';
import { GoogleIcon, FacebookIcon } from './SocialButtons';

export const LoginPage: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);

  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSubmitted, setForgotSubmitted] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const error = params.get('error');
    if (error) {
      if (error === 'facebook_auth_failed') {
        toast.error('Facebook authentication failed or was cancelled.');
      } else if (error === 'google_auth_failed') {
        toast.error('Google authentication failed or was cancelled.');
      } else if (error === 'google_oauth_not_configured') {
        toast.error('Google OAuth is not configured on the server.');
      } else if (error === 'facebook_oauth_not_configured') {
        toast.error('Facebook OAuth is not configured on the server.');
      } else {
        toast.error(`Authentication error: ${error.replace(/_/g, ' ')}`);
      }
      navigate('/login', { replace: true });
    }
  }, [navigate]);

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail) return;
    setForgotLoading(true);
    try {
      await apiClient.post('/auth/forgot-password', { email: forgotEmail });
      setForgotSubmitted(true);
      toast.success('Password reset instructions dispatched.');
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to dispatch reset link. Please try again.');
    } finally {
      setForgotLoading(false);
    }
  };

  const loginMutation = useMutation({
    mutationFn: async () => {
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
      setAuth(data.user, data.access_token, data.refresh_token);
      toast.success(`Welcome back, ${data.user.full_name || data.user.username}!`);
      navigate(data.user.role === 'admin' ? '/admin' : '/dashboard');
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail;
      let msg = 'Invalid credentials. Please check your details and try again.';
      if (typeof detail === 'string') {
        msg = detail;
      } else if (Array.isArray(detail) && detail.length > 0) {
        msg = detail.map((d: any) => d.msg || JSON.stringify(d)).join(' • ');
      }
      toast.error(msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loginMutation.mutate();
  };

  const handleSocialAuth = (provider: string) => {
    const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';
    if (provider === 'Google') {
      window.location.href = `${baseUrl}/auth/oauth/google/login`;
    } else if (provider === 'Facebook') {
      window.location.href = `${baseUrl}/auth/oauth/facebook/login`;
    } else {
      toast.success(`Connecting to ${provider}...`);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center py-6 px-4 sm:px-6 relative overflow-hidden bg-gradient-to-br from-[#8b5cf6] via-[#a855f7] to-[#7c3aed]">
      {/* Decorative Organic Purple Waves / Soft Blobs */}
      <div className="absolute -top-32 -left-32 w-[300px] sm:w-[550px] h-[300px] sm:h-[550px] bg-white/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-[300px] sm:w-[600px] h-[300px] sm:h-[600px] bg-purple-900/30 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/3 -right-20 w-64 sm:w-96 h-64 sm:h-96 bg-fuchsia-400/20 rounded-full blur-2xl pointer-events-none" />

      {/* Top Bar: Return to Home & Logo */}
      <div className="w-full max-w-5xl flex items-center justify-between mb-3 px-2 z-10">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-white/90 hover:text-white transition-colors bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-full backdrop-blur-md"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Home
        </Link>
        <Link to="/" className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-full backdrop-blur-md transition-colors">
          <div className="w-6 h-6 rounded-lg bg-white flex items-center justify-center shadow-sm">
            <Zap className="w-3.5 h-3.5 text-[#7c3aed]" fill="#7c3aed" />
          </div>
          <span className="font-black text-sm tracking-tight text-white">
            DocuFlow <span className="text-yellow-300">AI</span>
          </span>
        </Link>
      </div>

      {/* Main Split-Card Container */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="bg-white rounded-[28px] sm:rounded-[36px] shadow-[0_25px_70px_-15px_rgba(124,58,237,0.2)] border border-purple-100/90 max-w-5xl w-full p-5 sm:p-8 lg:p-10 relative z-10 flex flex-col lg:flex-row items-center justify-between gap-8 lg:gap-12"
      >
        {/* Left Side: Elevated Login Form Card */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-[0_8px_30px_rgba(0,0,0,0.06)] border border-slate-100 max-w-md w-full">
          {/* Header */}
          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight">Login</h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Doesn't have an account yet?{' '}
              <Link to="/register" className="text-[#7c3aed] font-bold hover:underline">
                Sign Up
              </Link>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email Address or Username */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Email Address or Username
              </label>
              <input
                id="login-username"
                type="text"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#7c3aed] focus:ring-4 focus:ring-[#7c3aed]/10 transition-all text-sm font-medium"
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
                  className="text-xs text-[#7c3aed] font-bold hover:underline"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#7c3aed] focus:ring-4 focus:ring-[#7c3aed]/10 transition-all text-sm font-medium pr-11"
                  placeholder="Enter 6 character or more"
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
                className="w-4 h-4 rounded border-slate-300 text-[#7c3aed] focus:ring-[#7c3aed] accent-[#7c3aed] cursor-pointer"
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
              className="w-full py-3.5 mt-2 bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] hover:from-[#6d28d9] hover:to-[#7c3aed] text-white font-bold rounded-xl shadow-lg shadow-[#7c3aed]/25 hover:shadow-xl hover:shadow-[#7c3aed]/35 transition-all active:scale-[0.99] tracking-wider text-sm flex items-center justify-center gap-2 uppercase"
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
            <span className="text-[11px] text-slate-400 font-medium">or login with</span>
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
                <div className="w-12 h-12 rounded-2xl bg-purple-50 text-[#7c3aed] flex items-center justify-center mb-4 shadow-xs">
                  <KeyRound className="w-6 h-6" />
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mb-1.5">
                  Reset Password
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mb-6 leading-relaxed">
                  Enter your registered account email. We'll send you a secure 30-minute password reset link.
                </p>
                <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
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
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#7c3aed] focus:ring-4 focus:ring-[#7c3aed]/10 transition-all text-sm font-medium"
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
                      className="flex-1 py-3 px-4 bg-gradient-to-r from-[#7c3aed] to-[#6d28d9] hover:from-[#6d28d9] hover:to-[#5b21b6] text-white font-bold text-xs rounded-xl shadow-lg shadow-purple-500/25 disabled:opacity-50 flex items-center justify-center gap-2 transition-all"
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
                  className="w-full py-3 px-4 bg-[#7c3aed] hover:bg-[#6d28d9] text-white font-bold text-xs rounded-xl shadow-lg shadow-purple-500/20 transition-all"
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
