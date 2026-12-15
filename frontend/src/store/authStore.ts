// ConvertXAI — Zustand Auth Store
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { User, AuthState } from '@/types';

interface AuthStore extends AuthState {
  sessionExpiresAt: string | null;
  setAuth: (user: User, accessToken: string, refreshToken: string, sessionExpiresAt?: string | null) => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  setUser: (user: User) => void;
  setSessionExpiresAt: (expiresAt: string | null) => void;
  logout: () => void;
}

function resolveSessionExpiresAt(user: User, explicitExpiresAt?: string | null): string | null {
  if (user.role === 'admin' || user.session_unlimited) {
    return null;
  }
  if (explicitExpiresAt !== undefined) {
    return explicitExpiresAt;
  }
  if (user.session_expires_at !== undefined) {
    return user.session_expires_at;
  }
  return null;
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      sessionExpiresAt: null,

      setAuth: (user, accessToken, refreshToken, sessionExpiresAt) =>
        set({
          user,
          accessToken,
          refreshToken,
          isAuthenticated: true,
          sessionExpiresAt: resolveSessionExpiresAt(user, sessionExpiresAt),
        }),

      setTokens: (accessToken, refreshToken) =>
        set({ accessToken, refreshToken }),

      setUser: (user) =>
        set((state) => ({
          user,
          sessionExpiresAt:
            user.role === 'admin' || user.session_unlimited
              ? null
              : user.session_expires_at !== undefined
                ? user.session_expires_at
                : state.sessionExpiresAt,
        })),

      setSessionExpiresAt: (sessionExpiresAt) => set({ sessionExpiresAt }),

      logout: () =>
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          isAuthenticated: false,
          sessionExpiresAt: null,
        }),
    }),
    {
      name: 'convertxai-auth',
      storage: createJSONStorage(() => localStorage),
      // Security: Never persist accessToken or refreshToken in localStorage (XSS-readable).
      // Access token lives strictly in memory; refresh token lives in HttpOnly cookie.
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
        sessionExpiresAt: state.sessionExpiresAt,
      }),
    }
  )
);
