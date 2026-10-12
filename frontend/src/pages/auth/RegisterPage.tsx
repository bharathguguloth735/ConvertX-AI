import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Loader2, ArrowLeft, Zap } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { AuthSideShowcase } from '@/components/auth/AuthSideShowcase';
import { GoogleIcon, FacebookIcon } from './SocialButtons';

export const RegisterPage: React.FC = () => {
  const [form, setForm] = useState({ email: '', username: '', password: '', full_name: '' });
  const [agreed, setAgreed] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);

  const update = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const registerMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        full_name: form.full_name?.trim() || undefined,
        username: form.username.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
      };
      const { data } = await apiClient.post('/auth/register', payload);
      return data;
    },
    onSuccess: async () => {
      toast.success('Account created! Signing you in...');
      try {
        const loginParams = new URLSearchParams();
        loginParams.append('username', form.email.trim().toLowerCase());
        loginParams.append('password', form.password);
        const { data: loginData } = await apiClient.post('/auth/login', loginParams, {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        });
        setAuth(loginData.user, loginData.access_token, loginData.refresh_token);
        navigate('/dashboard');
      } catch (loginErr) {
        toast('Account created successfully! Please log in with your credentials.');
        navigate('/login');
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
      toast.error(msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreed) {
      toast.error('Please accept the Terms of Service to proceed.');
      return;
    }
    registerMutation.mutate();
  };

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
      navigate('/register', { replace: true });
    }
  }, [navigate]);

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
      {/* Ambient Glow Orbs */}
      <div className="absolute -top-32 -left-32 w-[550px] h-[550px] bg-white/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-[600px] h-[600px] bg-purple-900/30 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/3 -right-20 w-96 h-96 bg-fuchsia-400/20 rounded-full blur-2xl pointer-events-none" />

      {/* Top Bar */}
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
        {/* Left Side: Elevated Registration Form Card */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-[0_8px_30px_rgba(0,0,0,0.06)] border border-slate-100 max-w-md w-full">
          {/* Header */}
          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight">Sign Up</h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Already have an account?{' '}
              <Link to="/login" className="text-[#7c3aed] font-bold hover:underline">
                Login
              </Link>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Full Name & Username in 2 columns */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Full Name
                </label>
                <input
                  id="reg-fullname"
                  type="text"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#7c3aed] focus:ring-4 focus:ring-[#7c3aed]/10 transition-all text-sm font-medium"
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
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#7c3aed] focus:ring-4 focus:ring-[#7c3aed]/10 transition-all text-sm font-medium"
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
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#7c3aed] focus:ring-4 focus:ring-[#7c3aed]/10 transition-all text-sm font-medium"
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
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#7c3aed] focus:ring-4 focus:ring-[#7c3aed]/10 transition-all text-sm font-medium pr-11"
                  placeholder="Enter 6 character or more"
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

            {/* Terms checkbox */}
            <div className="flex items-start gap-2 pt-1">
              <input
                type="checkbox"
                id="terms"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded border-slate-300 text-[#7c3aed] focus:ring-[#7c3aed] accent-[#7c3aed] cursor-pointer"
              />
              <label htmlFor="terms" className="text-xs text-slate-600 cursor-pointer leading-tight">
                I agree to the{' '}
                <a href="#terms" className="text-[#7c3aed] font-semibold hover:underline">
                  Terms of Service
                </a>{' '}
                and{' '}
                <a href="#privacy" className="text-[#7c3aed] font-semibold hover:underline">
                  Privacy Policy
                </a>
              </label>
            </div>

            {/* Register Button */}
            <button
              id="reg-submit"
              type="submit"
              disabled={registerMutation.isPending}
              className="w-full py-3.5 mt-2 bg-gradient-to-r from-[#7c3aed] to-[#8b5cf6] hover:from-[#6d28d9] hover:to-[#7c3aed] text-white font-bold rounded-xl shadow-lg shadow-[#7c3aed]/25 hover:shadow-xl hover:shadow-[#7c3aed]/35 transition-all active:scale-[0.99] tracking-wider text-sm flex items-center justify-center gap-2 uppercase"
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
