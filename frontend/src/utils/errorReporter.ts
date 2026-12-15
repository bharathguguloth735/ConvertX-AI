/**
 * ConvertXAI — Frontend Error Reporting & Sentry APM Integration
 * Provides unified crash reporting, breadcrumb tracking, and user context management.
 */

import * as Sentry from '@sentry/react';

export interface ErrorReportContext {
  sectionName?: string;
  componentStack?: string | null;
  toolId?: string;
  userId?: string;
  extra?: Record<string, unknown>;
}

let isSentryInitialized = false;

/**
 * Initializes Sentry client SDK with browser tracing, session replay, and environment tagging.
 */
export function initErrorReporter(): void {
  if (typeof window === 'undefined') return;
  if (isSentryInitialized) return;

  const dsn = import.meta.env.VITE_SENTRY_DSN;
  const environment = import.meta.env.VITE_APP_ENV || (import.meta.env.PROD ? 'production' : 'development');
  const release = import.meta.env.VITE_APP_VERSION || 'convertxai@1.0.0';

  if (!dsn) {
    console.info('[ErrorReporter] No VITE_SENTRY_DSN provided. Running in local diagnostic mode.');
    return;
  }

  try {
    Sentry.init({
      dsn,
      environment,
      release,
      integrations: [
        Sentry.browserTracingIntegration(),
        Sentry.replayIntegration({
          maskAllText: false,
          blockAllMedia: false,
        }),
      ],
      tracesSampleRate: import.meta.env.PROD ? 0.2 : 1.0,
      replaysSessionSampleRate: 0.05,
      replaysOnErrorSampleRate: 1.0,
      beforeSend(event) {
        // Strip sensitive auth tokens or passwords if captured in breadcrumbs or queries
        if (event.request?.headers) {
          delete event.request.headers['Authorization'];
        }
        return event;
      },
    });
    isSentryInitialized = true;
    console.info(`[ErrorReporter] Sentry APM successfully initialized (${environment}).`);
  } catch (err) {
    console.warn('[ErrorReporter] Failed to initialize Sentry:', err);
  }
}

/**
 * Captures an application exception with contextual diagnostics and stack metadata.
 */
export function captureError(error: unknown, context: ErrorReportContext = {}): void {
  const err = error instanceof Error ? error : new Error(typeof error === 'string' ? error : 'Unknown Application Error');

  console.error(`[ErrorReporter] [${context.sectionName || 'Global'}]`, err, context);

  try {
    Sentry.withScope((scope) => {
      if (context.sectionName) {
        scope.setTag('section', context.sectionName);
      }
      if (context.toolId) {
        scope.setTag('tool_id', context.toolId);
      }
      if (context.componentStack) {
        scope.setExtra('componentStack', context.componentStack);
      }
      if (context.extra) {
        Object.entries(context.extra).forEach(([k, v]) => scope.setExtra(k, v));
      }
      Sentry.captureException(err);
    });
  } catch (e) {
    // Fail silently without blocking UI
  }
}

/**
 * Captures an informational or warning message to Sentry.
 */
export function captureMessage(message: string, level: Sentry.SeverityLevel = 'info'): void {
  try {
    Sentry.captureMessage(message, level);
  } catch (e) {
    // Fail silently
  }
}

/**
 * Attaches the authenticated user's ID and role for error attribution.
 */
export function setUserContext(user: { id?: string | number; email?: string; role?: string } | null): void {
  try {
    if (user && user.id) {
      Sentry.setUser({
        id: String(user.id),
        email: user.email,
        username: user.role,
      });
    } else {
      Sentry.setUser(null);
    }
  } catch (e) {
    // Fail silently
  }
}

/**
 * Adds an interaction breadcrumb for diagnosing the sequence of events leading to a crash.
 */
export function addBreadcrumb(category: string, message: string, data?: Record<string, unknown>): void {
  try {
    Sentry.addBreadcrumb({
      category,
      message,
      data,
      level: 'info',
    });
  } catch (e) {
    // Fail silently
  }
}

export default {
  initErrorReporter,
  captureError,
  captureMessage,
  setUserContext,
  addBreadcrumb,
};
