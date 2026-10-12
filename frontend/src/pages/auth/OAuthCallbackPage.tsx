import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';

export const OAuthCallbackPage: React.FC = () => {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);

  useEffect(() => {
    const hash = window.location.hash.substring(1);
    const hashParams = new URLSearchParams(hash);
    const searchParams = new URLSearchParams(window.location.search);

    const errorParam = searchParams.get('error') || hashParams.get('error');
    if (errorParam) {
      toast.error(`Authentication failed: ${errorParam.replace(/_/g, ' ')}`);
      navigate('/login');
      return;
    }

    const accessToken = hashParams.get('access_token') || searchParams.get('access_token');
    const refreshToken = hashParams.get('refresh_token') || searchParams.get('refresh_token');

    if (accessToken && refreshToken) {
      // Temporarily set tokens so apiClient can use them for the /me request
      useAuthStore.getState().setTokens(accessToken, refreshToken);

      // Fetch actual user profile before navigating
      apiClient
        .get('/auth/me')
        .then((res) => {
          setAuth(res.data, accessToken, refreshToken);
          toast.success('Successfully logged in!');
          navigate('/dashboard');
        })
        .catch((err) => {
          console.error('Failed to fetch user profile:', err);
          toast.error('Failed to load user profile.');
          navigate('/login');
        });
    } else {
      toast.error('Authentication failed.');
      navigate('/login');
    }
  }, [navigate, setAuth]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="text-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand-500 mx-auto mb-4" />
        <p className="text-slate-600 font-medium">Completing authentication...</p>
      </div>
    </div>
  );
};

export default OAuthCallbackPage;
