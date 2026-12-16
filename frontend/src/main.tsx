import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { I18nextProvider } from 'react-i18next'
import i18n from './i18n/config'
import { initWebVitals } from './utils/webVitals'
import { initDevAccessibility } from './utils/devAccessibility'
import { clearLegacyCachesSafely, reloadOnceSafely } from './utils/lazyImport'

// Initialize real-user Web Vitals monitoring (CLS, LCP, INP, FCP, TTFB)
if (typeof window !== 'undefined') {
  initWebVitals();
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    reloadOnceSafely();
  });
  if (import.meta.env.VITE_SENTRY_DSN) {
    void import('./utils/errorReporter').then(({ initErrorReporter }) => {
      initErrorReporter();
    });
  }
  if (import.meta.env.DEV) {
    initDevAccessibility();
  }
}

function renderApp() {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>
    </React.StrictMode>,
  );
}

// Keep the inline-CSS preloader mounted until the non-blocking main stylesheet is ready
// so initial paint is unblocked without causing a post-mount FOUC or layout shift.
const asyncMainCssLink =
  typeof document !== 'undefined'
    ? (document.querySelector('link[data-async-main-css]') as HTMLLinkElement | null)
    : null;

if (asyncMainCssLink && asyncMainCssLink.media === 'print' && !asyncMainCssLink.sheet) {
  let hasMounted = false;
  const mountOnce = () => {
    if (hasMounted) return;
    hasMounted = true;
    renderApp();
  };
  asyncMainCssLink.addEventListener('load', mountOnce, { once: true });
  asyncMainCssLink.addEventListener('error', mountOnce, { once: true });
  window.setTimeout(mountOnce, 2500);
} else {
  renderApp();
}

// Register Service Worker for offline PWA capabilities in production only.
// In development, automatically unregister any existing service worker and clear caches to prevent stale caching/blank page issues.
if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    clearLegacyCachesSafely(false);
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((registration) => {
          void registration.update().catch(() => {});
        })
        .catch((err) => {
          console.warn('Service Worker registration notice:', err);
        });
    });
  } else {
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const registration of registrations) {
        registration.unregister();
      }
    });
    if ('caches' in window) {
      caches.keys().then((keys) => {
        for (const key of keys) {
          caches.delete(key);
        }
      });
    }
  }
}

