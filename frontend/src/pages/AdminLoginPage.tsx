// ConvertXAI — Dedicated Secure Admin Login Portal
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, Navigate } from 'react-router-dom';
import { ShieldCheck, ArrowLeft, Eye, EyeOff, KeyRound, AlertCircle, X } from 'lucide-react';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { FileFlowBackground } from '@/components/FileFlowBackground';
import { GoogleIcon } from './auth/SocialButtons';
import { getOAuthLoginUrl } from '@/utils/oauth';

export const AdminLoginPage: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const navigate = useNavigate();

  const { user, isAuthenticated, setAuth, logout } = useAuthStore();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('expired') === 'true') {
      setAdminError('Your admin session has expired or was signed out. Please log in again.');
      navigate('/admin/login', { replace: true });
    }
  }, [navigate]);

  // If already logged in as admin, redirect to /admin immediately
  if (isAuthenticated && user?.role === 'admin') {
    return <Navigate to="/admin" replace />;
  }

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setAdminError(null);

    try {
      const form = new URLSearchParams();
      form.append('username', username.trim());
      form.append('password', password);

      const { data } = await apiClient.post('/auth/login', form, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });

      if (data.user?.role !== 'admin') {
        logout();
        setAdminError('Access Denied: Account lacks Administrator privileges.');
        setIsLoading(false);
        return;
      }

      setAuth(data.user, data.access_token, data.refresh_token, null);
      navigate('/admin');
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      let msg = 'Invalid administrative credentials';
      if (typeof detail === 'string') {
        msg = detail;
      } else if (Array.isArray(detail) && detail.length > 0) {
        msg = detail.map((d: any) => d.msg || JSON.stringify(d)).join(' • ');
      }
      setAdminError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 relative overflow-hidden bg-[#F8FAFC] text-slate-900 font-sans">
      <FileFlowBackground />

      {/* Top Navigation / Breadcrumb */}
      <div className="w-full max-w-md mb-5 flex items-center justify-between z-10">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl shadow-2xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
        </Link>
        <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1 rounded-xl border border-amber-200/80 dark:border-amber-800 shadow-2xs">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> RESTRICTED PORTAL
        </span>
      </div>

      {/* Admin Login Card */}
      <div className="w-full max-w-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/90 dark:border-slate-800 rounded-3xl p-8 shadow-xl shadow-slate-200/50 dark:shadow-none relative z-10">
        <div className="text-center mb-6">
          <div className="flex items-center justify-center gap-2 mb-3">
            <img
              src="/logo.png"
              alt="ConvertXAI Logo"
              className="w-12 h-12 object-contain drop-shadow-sm"
            />
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">ConvertXAI Admin Portal</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
            Sign in with authorized administrative credentials to access platform controls.
          </p>
        </div>

        <form onSubmit={handleAdminLogin} className="space-y-4">
          {adminError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                <span>{adminError}</span>
              </div>
              <button
                type="button"
                onClick={() => setAdminError(null)}
                className="text-red-400 hover:text-red-700 transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
              Admin Username or Email
            </label>
            <input
              type="text"
              required
              autoFocus
              className="input w-full text-sm bg-white"
              placeholder="Admin email or username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              id="admin-username-input"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                className="input w-full pr-10 text-sm bg-white"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                id="admin-password-input"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full btn-primary !bg-gradient-to-r !from-amber-500 !to-amber-600 hover:!from-amber-600 hover:!to-amber-700 text-white font-black py-3 rounded-xl shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 text-sm transition-all"
              id="admin-login-submit"
            >
              {isLoading ? (
                <>Verifying authorization...</>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" /> Authenticate as Admin
                </>
              )}
            </button>
          </div>
        </form>

        <div className="flex items-center gap-3 my-5">
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">or sign in with</span>
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
        </div>

        <button
          type="button"
          id="admin-google-login"
          onClick={() => {
            window.location.href = getOAuthLoginUrl('Google');
          }}
          className="w-full py-2.5 px-4 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-xl flex items-center justify-center gap-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-2xs"
        >
          <GoogleIcon />
          <span>Continue with Google</span>
        </button>

        <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 text-center space-y-1.5">
          <Link
            to="/login"
            className="text-xs text-slate-500 hover:text-brand-600 transition-colors font-medium"
          >
            Looking for standard user login or password reset? Click here
          </Link>
        </div>
      </div>
    </div>
  );
};
