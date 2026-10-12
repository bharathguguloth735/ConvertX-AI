// DocuFlow AI — Dedicated Secure Admin Login Portal
import React, { useState } from 'react';
import { Link, useNavigate, Navigate } from 'react-router-dom';
import { ShieldCheck, ArrowLeft, Eye, EyeOff, KeyRound } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { FileFlowBackground } from '@/components/FileFlowBackground';

export const AdminLoginPage: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const { user, isAuthenticated, setAuth, logout } = useAuthStore();

  // If already logged in as admin, redirect to /admin immediately
  if (isAuthenticated && user?.role === 'admin') {
    return <Navigate to="/admin" replace />;
  }

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const form = new URLSearchParams();
      form.append('username', username.trim());
      form.append('password', password);

      const { data } = await apiClient.post('/auth/login', form, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });

      if (data.user?.role !== 'admin') {
        logout();
        toast.error('Access Denied: Account lacks Administrator privileges.');
        setIsLoading(false);
        return;
      }

      setAuth(data.user, data.access_token, data.refresh_token);
      toast.success(`Authenticated as Administrator: ${data.user.username}`);
      navigate('/admin');
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      let msg = 'Invalid administrative credentials';
      if (typeof detail === 'string') {
        msg = detail;
      } else if (Array.isArray(detail) && detail.length > 0) {
        msg = detail.map((d: any) => d.msg || JSON.stringify(d)).join(' • ');
      }
      toast.error(msg);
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
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-2xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
        </Link>
        <span className="text-[11px] font-bold text-amber-700 flex items-center gap-1 bg-amber-50 px-2.5 py-1 rounded-xl border border-amber-200/80 shadow-2xs">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-600" /> RESTRICTED PORTAL
        </span>
      </div>

      {/* Admin Login Card */}
      <div className="w-full max-w-md bg-white/95 backdrop-blur-xl border border-slate-200/90 rounded-3xl p-8 shadow-xl shadow-slate-200/50 relative z-10">
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200/80 flex items-center justify-center mx-auto mb-3 text-amber-600 shadow-md shadow-amber-500/10">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">DocuFlow Admin Portal</h1>
          <p className="text-xs text-slate-500 mt-1 font-medium">
            Sign in with authorized administrative credentials to access platform controls.
          </p>
        </div>

        <form onSubmit={handleAdminLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
              Admin Username or Email
            </label>
            <input
              type="text"
              required
              autoFocus
              className="input w-full text-sm bg-white"
              placeholder="admin@docuflow.ai"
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

        <div className="mt-6 pt-4 border-t border-slate-100 text-center">
          <Link
            to="/login"
            className="text-xs text-slate-500 hover:text-brand-600 transition-colors font-medium"
          >
            Looking for standard user login? Click here
          </Link>
        </div>
      </div>
    </div>
  );
};
