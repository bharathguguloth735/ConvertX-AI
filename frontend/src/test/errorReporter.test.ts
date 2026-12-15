import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as Sentry from '@sentry/react';
import {
  initErrorReporter,
  captureError,
  captureMessage,
  setUserContext,
  addBreadcrumb,
} from '../utils/errorReporter';

vi.mock('@sentry/react', () => ({
  init: vi.fn(),
  browserTracingIntegration: vi.fn(),
  replayIntegration: vi.fn(),
  captureException: vi.fn(),
  captureMessage: vi.fn(),
  setUser: vi.fn(),
  addBreadcrumb: vi.fn(),
  withScope: vi.fn((callback: (scope: any) => void) => {
    const scope = {
      setTag: vi.fn(),
      setExtra: vi.fn(),
    };
    callback(scope);
  }),
}));

describe('Frontend Error Reporter (Sentry APM)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('initializes without throwing error when DSN is absent in local diagnostic mode', () => {
    expect(() => initErrorReporter()).not.toThrow();
  });

  it('captures standard Error instances with context metadata', () => {
    const error = new Error('Test synthesis failure');
    captureError(error, {
      sectionName: 'PDFMerger',
      toolId: 'pdf-merge',
      componentStack: 'at PDFMerger (PDFMerger.tsx:42)',
      extra: { fileCount: 3 },
    });

    expect(Sentry.withScope).toHaveBeenCalledTimes(1);
    expect(Sentry.captureException).toHaveBeenCalledWith(error);
  });

  it('wraps string errors in standard Error object', () => {
    captureError('Raw failure string', { sectionName: 'Converter' });

    expect(Sentry.captureException).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Raw failure string',
      })
    );
  });

  it('captures messages with severity level', () => {
    captureMessage('Storage quota near limit', 'warning');
    expect(Sentry.captureMessage).toHaveBeenCalledWith('Storage quota near limit', 'warning');
  });

  it('sets user context for authenticated user and clears on logout', () => {
    setUserContext({ id: 'user-123', email: 'user@example.com', role: 'admin' });
    expect(Sentry.setUser).toHaveBeenCalledWith({
      id: 'user-123',
      email: 'user@example.com',
      username: 'admin',
    });

    setUserContext(null);
    expect(Sentry.setUser).toHaveBeenCalledWith(null);
  });

  it('adds interaction breadcrumbs with category and metadata', () => {
    addBreadcrumb('navigation', 'User switched to Tools page', { path: '/tools' });
    expect(Sentry.addBreadcrumb).toHaveBeenCalledWith({
      category: 'navigation',
      message: 'User switched to Tools page',
      data: { path: '/tools' },
      level: 'info',
    });
  });
});
