import toast from 'react-hot-toast';

interface ErrorDetail {
  field?: string;
  message?: string;
  msg?: string;
  loc?: (string | number)[];
}

interface ApiErrorPayload {
  status?: number;
  error_code?: string;
  message?: string;
  detail?: string | ErrorDetail[];
  details?: ErrorDetail[] | Record<string, unknown>;
}

// In-memory debounce set to prevent duplicated error toasts in rapid succession
const recentToasts = new Set<string>();

/**
 * Normalizes any API, network, or runtime error into a clean, human-readable string.
 */
export function formatApiError(error: unknown, fallback = 'An unexpected error occurred. Please try again.'): string {
  if (!error) return fallback;

  if (typeof error === 'string') return error;

  // Axios or HTTP error
  if (typeof error === 'object' && error !== null) {
    const err = error as {
      isAxiosError?: boolean;
      code?: string;
      message?: string;
      response?: { data?: ApiErrorPayload; status?: number };
    };

    // Network disconnection or DNS resolution failure
    if (err.code === 'ERR_NETWORK' || (!err.response && err.message?.includes('Network Error'))) {
      return 'Unable to reach the server. Please check your network connection.';
    }

    if (err.code === 'ECONNABORTED' || err.message?.includes('timeout')) {
      return 'The request timed out. Please check your connection and try again.';
    }

    const data = err.response?.data;
    if (data) {
      // 1. Structured RFC 7807 ErrorResponse
      if (typeof data.message === 'string' && data.message.trim()) {
        if (Array.isArray(data.details) && data.details.length > 0) {
          const first = data.details[0];
          const field = first.field ? `${first.field}: ` : '';
          const msg = first.message || first.msg || '';
          return `${data.message} (${field}${msg})`;
        }
        return data.message;
      }

      // 2. FastAPI default detail object
      if (typeof data.detail === 'string' && data.detail.trim()) {
        return data.detail;
      }

      // 3. FastAPI Pydantic validation array
      if (Array.isArray(data.detail) && data.detail.length > 0) {
        const first = data.detail[0];
        const field = first.loc ? first.loc.filter((l) => l !== 'body').join('.') : first.field || '';
        const msg = first.msg || first.message || 'Invalid input';
        return field ? `${field}: ${msg}` : msg;
      }
    }

    if (err.response?.status === 413) {
      return 'File size exceeds maximum allowable limit (600 MB).';
    }

    if (err.response?.status === 429) {
      return 'Rate limit exceeded. Please wait a moment before sending more requests.';
    }

    if (err.response?.status === 502 || err.response?.status === 503) {
      return 'Service temporarily unavailable. Please retry shortly.';
    }

    if (err.message) {
      return err.message;
    }
  }

  return fallback;
}

/**
 * Checks whether an error is caused by offline status or network dropout.
 */
export function isNetworkError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null) {
    const err = error as { code?: string; message?: string };
    return err.code === 'ERR_NETWORK' || (err.message?.includes('Network Error') ?? false);
  }
  return false;
}

/**
 * Displays a non-repeating toast notification for an API error.
 */
export function notifyError(error: unknown, fallback?: string): void {
  const message = formatApiError(error, fallback);
  if (recentToasts.has(message)) return;

  recentToasts.add(message);
  toast.error(message);

  setTimeout(() => {
    recentToasts.delete(message);
  }, 2500);
}
