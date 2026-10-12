import React, { Suspense, useEffect } from 'react';
import { BrowserRouter, useLocation, useRoutes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { FileFlowBackground } from '@/components/FileFlowBackground';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { CookieConsentBanner } from '@/components/CookieConsentBanner';
import { PageLoader, routesConfig } from '@/routes';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      // Surface ALL mutation failures as a visible notification — prevents silent API errors.
      onError: (error: unknown) => {
        const message =
          error instanceof Error
            ? error.message
            : typeof error === 'string'
              ? error
              : 'An unexpected error occurred. Please try again.';
        // Use a native browser notification as a zero-dependency fallback;
        // swap this body for toast(message) once a toast library is wired up.
        console.error('[Mutation error]', message);
        if (typeof window !== 'undefined') {
          const ev = new CustomEvent('app:mutation-error', { detail: message });
          window.dispatchEvent(ev);
        }
      },
    },
  },
});

// ─── Layout Chrome (Public vs Authenticated Shell) ────────────────────────────
// The public marketing chrome must not wrap authenticated workspaces.
// Dashboard and admin have their own navigation and full-height layouts.
const SiteChrome: React.FC = () => {
  const { pathname } = useLocation();
  if (pathname.startsWith('/dashboard') || pathname.startsWith('/admin') || pathname.startsWith('/m')) return null;
  return (
    <>
      <FileFlowBackground />
      <Navbar />
    </>
  );
};

const SiteFooter: React.FC = () => {
  const { pathname } = useLocation();
  const hideFooter =
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/m') ||
    pathname === '/developer' ||
    pathname === '/tools/ai/analyzer' ||
    pathname === '/ai-analyser' ||
    pathname === '/ai-analyzer';
  return hideFooter ? null : <Footer />;
};

// ─── Scroll to top on route change ───────────────────────────────────────────
const ScrollToTop: React.FC = () => {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, search]);
  return null;
};

// ─── Declarative App Routes ───────────────────────────────────────────────────
const AppRoutes: React.FC = () => {
  return useRoutes(routesConfig);
};

// ─── Root App Component ───────────────────────────────────────────────────────
const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[9999] focus:px-4 focus:py-2.5 focus:bg-[#7c3aed] focus:text-white focus:font-bold focus:rounded-xl focus:shadow-2xl focus:ring-4 focus:ring-purple-300 outline-none transition-all"
        >
          Skip to main content
        </a>
        <ScrollToTop />
        <SiteChrome />
        <main id="main-content" className="relative z-0 min-h-screen">
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <AppRoutes />
            </Suspense>
          </ErrorBoundary>
        </main>
        <SiteFooter />
        <CookieConsentBanner />
      </BrowserRouter>
    </QueryClientProvider>
  );
};

export default App;
