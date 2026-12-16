import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { recordNavigation } from '@/utils/navigationTracker';
import { BRAND_PREFIX, DEFAULT_BRAND_TITLE } from '@/components/SeoHead';

export const resolveRouteTitle = (path: string): string => {
  if (path === '/' || path === '') return DEFAULT_BRAND_TITLE;
  if (path === '/tools' || path === '/tools/') return `${BRAND_PREFIX}All Tools & Utilities`;
  if (path.startsWith('/tools/social-downloader')) return `${BRAND_PREFIX}Social Video Downloader`;
  if (path.startsWith('/tools/pdf-compare')) return `${BRAND_PREFIX}Compare PDF`;
  if (path.startsWith('/dashboard/subscription')) return `${BRAND_PREFIX}Subscription & Billing`;
  if (path.startsWith('/dashboard/files')) return `${BRAND_PREFIX}My Files`;
  if (path.startsWith('/dashboard/settings')) return `${BRAND_PREFIX}Account Settings`;
  if (path.startsWith('/dashboard/usage')) return `${BRAND_PREFIX}API & Usage`;
  if (path.startsWith('/dashboard')) return `${BRAND_PREFIX}Dashboard`;
  if (path.startsWith('/pricing')) return `${BRAND_PREFIX}Pricing & Plans`;
  if (path.startsWith('/admin/login')) return `${BRAND_PREFIX}Admin Login`;
  if (path.startsWith('/admin')) return `${BRAND_PREFIX}Admin Portal`;
  if (path.startsWith('/developer')) return `${BRAND_PREFIX}Developer API`;
  if (path.startsWith('/login')) return `${BRAND_PREFIX}Login`;
  if (path.startsWith('/register')) return `${BRAND_PREFIX}Create Account`;
  if (path.startsWith('/batch')) return `${BRAND_PREFIX}Batch File Converter`;
  if (path.startsWith('/ai-analyzer') || path.startsWith('/ai-analyser') || path.startsWith('/tools/ai/analyzer')) return `${BRAND_PREFIX}AI Document Analyzer`;
  return '';
};

export const RouteHistoryTracker: React.FC = () => {
  const { pathname, search } = useLocation();
  useEffect(() => {
    recordNavigation(pathname + search);

    const defaultForRoute = resolveRouteTitle(pathname);
    if (defaultForRoute) {
      document.title = defaultForRoute;
    } else if (!document.title.startsWith('ConvertXAI')) {
      document.title = DEFAULT_BRAND_TITLE;
    }
  }, [pathname, search]);
  return null;
};

export const ScrollToTop: React.FC = () => {
  const { pathname, search } = useLocation();
  const isFirstMountRef = useRef(true);

  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    if (typeof window !== 'undefined' && window.scrollY > 0) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    if (document.documentElement && document.documentElement.scrollTop > 0) {
      document.documentElement.scrollTop = 0;
    }
    if (document.body && document.body.scrollTop > 0) {
      document.body.scrollTop = 0;
    }
  }, [pathname, search]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      try {
        window.history.scrollRestoration = 'manual';
      } catch {}
    }

    const handlePopState = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  return null;
};
