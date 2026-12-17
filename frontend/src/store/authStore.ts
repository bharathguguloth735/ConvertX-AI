// ConvertXAI — Zustand Auth Store
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { User, AuthState } from '@/types';
import { broadcastLogoutSync, resetAuthSyncCache } from '@/utils/authSync';

interface LogoutOptions {
  broadcast?: boolean;
}

interface AuthStore extends AuthState {
  sessionExpiresAt: string | null;
  isHydratingSession: boolean;
  setAuth: (user: User, accessToken: string, refreshToken: string, sessionExpiresAt?: string | null) => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  setUser: (user: User) => void;
  setSessionExpiresAt: (expiresAt: string | null) => void;
  setHydratingSession: (hydrating: boolean) => void;
  logout: (options?: LogoutOptions) => void;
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
      isHydratingSession: false,

      setAuth: (user, accessToken, refreshToken, sessionExpiresAt) => {
        resetAuthSyncCache();
        set({
          user,
          accessToken,
          refreshToken,
          isAuthenticated: true,
          isHydratingSession: false,
          sessionExpiresAt: resolveSessionExpiresAt(user, sessionExpiresAt),
        });
      },

      setTokens: (accessToken, refreshToken) =>
        set((state) => ({
          accessToken,
          refreshToken,
          isHydratingSession: accessToken ? false : state.isHydratingSession,
        })),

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

      setHydratingSession: (isHydratingSession) => set({ isHydratingSession }),

      logout: (options) => {
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          isAuthenticated: false,
          sessionExpiresAt: null,
          isHydratingSession: false,
        });
        if (options?.broadcast !== false) {
          broadcastLogoutSync();
        } else {
          resetAuthSyncCache();
        }
      },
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
      onRehydrateStorage: () => (state) => {
        if (state && state.isAuthenticated && !state.accessToken) {
          state.setHydratingSession(true);
        }
      },
    }
  )
);
