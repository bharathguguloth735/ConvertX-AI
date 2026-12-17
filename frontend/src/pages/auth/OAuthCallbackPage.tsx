import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { consumePostAuthRedirect } from '@/utils/oauth';

export const OAuthCallbackPage: React.FC = () => {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  const processedRef = useRef(false);

  useEffect(() => {
    // Guard against React 18 StrictMode double-effect invocation wiping window.location.hash
    if (processedRef.current) {
      return;
    }
    processedRef.current = true;

    const hash = window.location.hash.substring(1);
    const hashParams = new URLSearchParams(hash);
    const searchParams = new URLSearchParams(window.location.search);

    const errorParam = searchParams.get('error') || hashParams.get('error');
    if (errorParam) {
      navigate(`/login?error=${encodeURIComponent(errorParam)}`, { replace: true });
      return;
    }

    const accessToken = hashParams.get('access_token') || searchParams.get('access_token');
    const refreshToken = hashParams.get('refresh_token') || searchParams.get('refresh_token');

    // Immediately scrub sensitive OAuth tokens from URL bar / browser history
    if (typeof window !== 'undefined' && (window.location.hash || window.location.search)) {
      window.history.replaceState(null, '', window.location.pathname);
    }

    if (accessToken) {
      // Temporarily set tokens so apiClient can use them for the /me request
      useAuthStore.getState().setTokens(accessToken, refreshToken || '');

      apiClient
        .get('/auth/me')
        .then((res) => {
          setAuth(res.data, accessToken, refreshToken || '', res.data?.session_expires_at ?? null);
          // Mirror the OAuth refresh_token onto a first-party HttpOnly cookie via same-origin /api/auth rewrite
          if (refreshToken && !import.meta.env.VITEST) {
            void Promise.resolve(
              apiClient.post('/auth/session-cookie', { refresh_token: refreshToken })
            ).catch(() => {});
          }
          const redirectAfterLogin = consumePostAuthRedirect();
          const targetRoute = redirectAfterLogin || (res.data?.role === 'admin' ? '/admin' : '/dashboard');
          navigate(targetRoute, { replace: true });
        })
        .catch((err) => {
          console.error('Failed to fetch user profile:', err);
          useAuthStore.getState().logout();
          navigate('/login?error=oauth_profile_failed', { replace: true });
        });
    } else {
      navigate('/login', { replace: true });
    }
  }, [navigate, setAuth]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="text-center">
        <div className="inline-flex items-center justify-center gap-2 mb-5">
          <img
            src="/logo.png"
            alt="ConvertXAI Logo"
            className="w-10 h-10 object-contain drop-shadow-xs"
          />
          <span className="font-black text-xl tracking-tight text-slate-900">
            ConvertX<span className="gradient-text">AI</span>
          </span>
        </div>
        <Loader2 className="w-8 h-8 animate-spin text-brand-500 mx-auto mb-4" />
        <p className="text-slate-600 font-medium">Completing authentication...</p>
      </div>
    </div>
  );
};

export default OAuthCallbackPage;
