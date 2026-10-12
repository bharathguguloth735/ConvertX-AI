import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Loader2, CheckCircle2, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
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
      toast.error('Invalid verification link.');
      return;
    }

    const verifyToken = async () => {
      try {
        await apiClient.get(`/auth/verify-email?token=${token}`);
        setStatus('success');
        toast.success('Email successfully verified! You can now log in.');
      } catch (err: any) {
        setStatus('error');
        toast.error(err.response?.data?.detail || 'Verification failed or link expired.');
      }
    };

    verifyToken();
  }, [location]);

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-gradient-to-br from-[#8b5cf6] via-[#a855f7] to-[#7c3aed] px-4">
      {/* Ambient Glow Orbs */}
      <div className="absolute -top-32 -left-32 w-[550px] h-[550px] bg-white/15 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-white rounded-2xl shadow-[0_25px_70px_-15px_rgba(124,58,237,0.2)] border border-purple-100/90 p-8 text-center relative z-10">
        {status === 'loading' && (
          <>
            <Loader2 className="w-12 h-12 text-[#7c3aed] animate-spin mx-auto mb-4" />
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
              className="w-full px-4 py-3 bg-gradient-to-r from-[#8b5cf6] to-[#7c3aed] hover:from-[#7c3aed] hover:to-[#6d28d9] text-white font-medium rounded-xl transition-all shadow-md shadow-purple-500/25"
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
