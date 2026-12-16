import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { I18nextProvider } from 'react-i18next'
import i18n from './i18n/config'
import { initWebVitals } from './utils/webVitals'
import { initDevAccessibility } from './utils/devAccessibility'

// Initialize real-user Web Vitals monitoring (CLS, LCP, INP, FCP, TTFB)
if (typeof window !== 'undefined') {
  initWebVitals();
  if (import.meta.env.VITE_SENTRY_DSN) {
    void import('./utils/errorReporter').then(({ initErrorReporter }) => {
      initErrorReporter();
    });
  }
  if (import.meta.env.DEV) {
    initDevAccessibility();
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <I18nextProvider i18n={i18n}>
      <App />
    </I18nextProvider>
  </React.StrictMode>,
)

// Register Service Worker for offline PWA capabilities in production only.
// In development, automatically unregister any existing service worker and clear caches to prevent stale caching/blank page issues.
if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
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

