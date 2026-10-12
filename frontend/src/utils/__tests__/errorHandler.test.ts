import { describe, it, expect, vi } from 'vitest';
import { formatApiError, isNetworkError, notifyError } from '../errorHandler';

// Mock react-hot-toast
vi.mock('react-hot-toast', () => ({
  default: {
    error: vi.fn(),
  },
}));

import toast from 'react-hot-toast';

describe('errorHandler utility', () => {
  it('formats RFC 7807 structured ErrorResponse payload', () => {
    const error = {
      response: {
        data: {
          status: 404,
          error_code: 'RESOURCE_NOT_FOUND',
          message: 'Target document was not found',
        },
      },
    };
    expect(formatApiError(error)).toBe('Target document was not found');
  });

  it('formats nested validation field error', () => {
    const error = {
      response: {
        data: {
          status: 422,
          error_code: 'VALIDATION_FAILED',
          message: 'Invalid payload',
          details: [{ field: 'email', message: 'Value is not a valid email address' }],
        },
      },
    };
    expect(formatApiError(error)).toBe('Invalid payload (email: Value is not a valid email address)');
  });

  it('formats standard FastAPI detail string', () => {
    const error = {
      response: {
        data: {
          detail: 'Invalid credentials provided',
        },
      },
    };
    expect(formatApiError(error)).toBe('Invalid credentials provided');
  });

  it('formats network connectivity errors correctly', () => {
    const error = {
      code: 'ERR_NETWORK',
      message: 'Network Error',
    };
    expect(isNetworkError(error)).toBe(true);
    expect(formatApiError(error)).toBe('Unable to reach the server. Please check your network connection.');
  });

  it('handles HTTP status 413, 429, and 503 fallback messages', () => {
    expect(formatApiError({ response: { status: 413, data: {} } })).toBe(
      'File size exceeds maximum allowable limit (600 MB).'
    );
    expect(formatApiError({ response: { status: 429, data: {} } })).toBe(
      'Rate limit exceeded. Please wait a moment before sending more requests.'
    );
    expect(formatApiError({ response: { status: 503, data: {} } })).toBe(
      'Service temporarily unavailable. Please retry shortly.'
    );
  });

  it('debounces duplicate toast notifications', () => {
    const error = 'Something went wrong';
    notifyError(error);
    notifyError(error);

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith('Something went wrong');
  });
});
