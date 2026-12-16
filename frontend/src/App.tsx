import React, { Suspense, useEffect, useState } from 'react';
import { BrowserRouter, useLocation, useRoutes } from 'react-router-dom';
import { QueryClient, QueryClientProvider, QueryErrorResetBoundary } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Toaster } from 'react-hot-toast';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { OfflineBanner } from '@/components/OfflineBanner';

const CookieConsentBanner = React.lazy(() =>
  import('@/components/CookieConsentBanner').then((m) => ({ default: m.CookieConsentBanner }))
);
import { ResponsiveBottomNav } from '@/components/ResponsiveBottomNav';
import { UnifiedExperienceHub } from '@/components/UnifiedExperienceHub';
import { SiteChrome, SiteFooter } from '@/components/SiteChrome';
import { ScrollToTop, RouteHistoryTracker } from '@/components/RouteHistoryTracker';
import { MaintenanceGatekeeper, findToolForPath } from '@/components/MaintenanceGatekeeper';
export { findToolForPath };
import { usePageTracking } from '@/utils/analytics';
import { useJobNotifications } from '@/hooks/useJobNotifications';
import { useThemeStore } from '@/store/themeStore';
import { useAuthStore } from '@/store/authStore';
import { refreshAccessToken } from '@/api/client';
import { PageLoader, routesConfig } from '@/routes';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      onError: (error: unknown) => {
        const message =
          error instanceof Error
            ? error.message
            : typeof error === 'string'
              ? error
              : 'An unexpected error occurred. Please try again.';
        console.error('[Mutation error]', message);
      },
    },
  },
});

const AnalyticsTracker: React.FC = () => {
  usePageTracking();
  useJobNotifications();
  return null;
};

const AppRoutes: React.FC = () => {
  const location = useLocation();
  const routes = useRoutes(routesConfig);
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary resetKey={location.pathname} onReset={reset}>
          <Suspense fallback={<PageLoader />}>
            {routes}
          </Suspense>
        </ErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  );
};

const App: React.FC = () => {
  const initTheme = useThemeStore((s) => s.initTheme);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const sessionExpiresAt = useAuthStore((s) => s.sessionExpiresAt);
  const logout = useAuthStore((s) => s.logout);
  const { i18n } = useTranslation();
  const [currentLang, setCurrentLang] = useState(i18n.language || 'en');

  useEffect(() => {
    initTheme();
  }, [initTheme]);

  // Silently rehydrate in-memory access token via HttpOnly cookie on full page reload
  useEffect(() => {
    if (isAuthenticated && !accessToken) {
      refreshAccessToken().catch(() => {
        logout();
      });
    }
  }, [isAuthenticated, accessToken, logout]);

  // Enforce plan-based automatic session expiration for non-admin users; Admin sessions never expire
  useEffect(() => {
    if (!isAuthenticated || !user || user.role === 'admin' || user.session_unlimited || !sessionExpiresAt) {
      return;
    }
    const expiryMs = Date.parse(sessionExpiresAt);
    if (!Number.isFinite(expiryMs)) return;

    let timerId: ReturnType<typeof setTimeout> | null = null;
    const MAX_TIMEOUT_MS = 2_000_000_000;

    const scheduleOrExpire = () => {
      const remainingMs = expiryMs - Date.now();
      if (remainingMs <= 0) {
        logout();
        if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
          window.location.href = '/login?expired=true';
        }
        return;
      }
      timerId = setTimeout(scheduleOrExpire, Math.min(remainingMs, MAX_TIMEOUT_MS));
    };

    scheduleOrExpire();
    return () => {
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [isAuthenticated, user, sessionExpiresAt, logout]);

  useEffect(() => {
    const handleLangChange = (lng: string) => {
      setCurrentLang(lng);
    };
    i18n.on('languageChanged', handleLangChange);
    return () => {
      i18n.off('languageChanged', handleLangChange);
    };
  }, [i18n]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <a
          href="#main-content"
          aria-label="Skip to main content"
          tabIndex={0}
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[9999] focus:px-4 focus:py-2.5 focus:bg-[#7c3aed] focus:text-white focus:font-bold focus:rounded-xl focus:shadow-2xl focus:ring-4 focus:ring-purple-300 outline-none transition-all"
        >
          Skip to main content
        </a>
        <ScrollToTop />
        <Toaster
          position="top-right"
          containerStyle={{ top: 'calc(68px + var(--network-banner-height, 0px))', zIndex: 99999 }}
          toastOptions={{
            duration: 4000,
            className:
              '!bg-white dark:!bg-slate-900 !text-slate-900 dark:!text-slate-100 !border !border-slate-200 dark:!border-slate-700 !shadow-xl !rounded-xl !text-sm !font-medium',
          }}
        />
        <AnalyticsTracker />
        <RouteHistoryTracker />
        <OfflineBanner />
        <div className="min-h-[100dvh] flex flex-col">
          <MaintenanceGatekeeper>
            <SiteChrome key={`chrome-${currentLang}`} />
            <main
              id="main-content"
              key={`main-${currentLang}`}
              className="relative z-0 flex-1 flex flex-col bg-transparent text-slate-900 dark:text-slate-100 transition-colors duration-200"
            >
              <AppRoutes />
            </main>
            <SiteFooter key={`footer-${currentLang}`} />
            <ResponsiveBottomNav key={`bnav-${currentLang}`} />
            <Suspense fallback={null}>
              <CookieConsentBanner />
            </Suspense>
          </MaintenanceGatekeeper>
        </div>
        <UnifiedExperienceHub />
      </BrowserRouter>
    </QueryClientProvider>
  );
};

export default App;
