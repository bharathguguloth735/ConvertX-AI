
import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Loader2, CheckCircle2, XCircle } from 'lucide-react';
import apiClient from '@/api/client';

export const VerifyEmailPage: React.FC = () => {
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const token = params.get('token');

    if (!token) {
      setStatus('error');
      return;
    }

    const verifyToken = async () => {
      try {
        await apiClient.get(`/auth/verify-email?token=${token}`);
        setStatus('success');
      } catch (err: any) {
        setStatus('error');
      }
    };

    verifyToken();
  }, [location]);

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-[#FFFDFD] px-4 pb-20 sm:pb-0">
      {/* Balanced Light Warm Crimson Ambient Background Shade */}
      <div className="fixed inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top,rgba(239,68,68,0.02)_0%,rgba(254,226,226,0.028)_35%,rgba(255,253,253,0)_70%)]" />
      <div className="fixed -top-32 -left-32 w-[450px] h-[450px] bg-brand-500/[0.02] rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-white rounded-3xl shadow-[0_20px_60px_-15px_rgba(220,38,38,0.09)] border border-rose-200/60 p-6 sm:p-8 text-center relative z-10">
        <div className="inline-flex items-center justify-center gap-2 mb-6">
          <img
            src="/logo.png"
            alt="ConvertXAI Logo"
            className="w-8 h-8 object-contain drop-shadow-xs"
          />
          <span className="font-black text-lg tracking-tight text-slate-900">
            ConvertX<span className="gradient-text">AI</span>
          </span>
        </div>
        {status === 'loading' && (
          <>
            <Loader2 className="w-12 h-12 text-brand-600 animate-spin mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-slate-800 mb-2">Verifying Email...</h2>
            <p className="text-slate-500">Please wait while we verify your email address.</p>
          </>
        )}

        {status === 'success' && (
          <>
            <CheckCircle2 className="w-16 h-16 text-emerald-500 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-slate-800 mb-2">Email Verified!</h2>
            <p className="text-slate-500 mb-6">Your account is now fully active.</p>
            <button
              onClick={() => navigate('/login')}
              className="w-full px-4 py-3 bg-gradient-to-r from-[#dc2626] to-[#ef4444] hover:from-[#b91c1c] hover:to-[#dc2626] text-white font-semibold rounded-xl transition-all shadow-md shadow-red-600/25"
            >
              Go to Login
            </button>
          </>
        )}

        {status === 'error' && (
          <>
            <XCircle className="w-16 h-16 text-rose-500 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-slate-800 mb-2">Verification Failed</h2>
            <p className="text-slate-500 mb-6">The link is invalid or has expired.</p>
            <button
              onClick={() => navigate('/login')}
              className="w-full px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium rounded-xl transition-all"
            >
              Back to Login
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default VerifyEmailPage;
