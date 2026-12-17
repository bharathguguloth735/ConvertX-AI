// Shared OAuth URL resolution and error formatting helpers

export type OAuthProvider = 'Google' | 'Facebook';

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  google_oauth_not_configured:
    'Google Sign-In is currently unavailable because OAuth credentials are not configured on the server. Please ask an administrator to enable Google OAuth or sign in with your email and password.',
  facebook_oauth_not_configured:
    'Facebook Sign-In is currently unavailable because OAuth credentials are not configured on the server. Please ask an administrator to enable Facebook OAuth or sign in with your email and password.',
  google_auth_failed: 'Google authentication failed or was cancelled. Please try again.',
  facebook_auth_failed: 'Facebook authentication failed or was cancelled. Please try again.',
  invalid_google_user_info:
    'Google did not return an email address for your account. Please verify your Google account email or sign in manually.',
  invalid_facebook_user_info:
    'Facebook did not return valid profile details. Please try again or sign in with email and password.',
  oauth_profile_failed:
    'Sign-in succeeded, but we could not load your account profile. Please try again.',
  account_disabled:
    'This account has been deactivated. Please contact support for assistance.',
  access_denied: 'Authentication was cancelled before completion.',
};

export function resolveOAuthApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL;
  if (configured) {
    return String(configured).replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    // Keep local browser cookie & redirect_uri aligned on localhost instead of mixing 127.0.0.1 vs localhost
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:8000/api';
    }
  }
  return '/api';
}

export function getOAuthLoginUrl(provider: OAuthProvider): string {
  const baseUrl = resolveOAuthApiBaseUrl();
  const slug = provider === 'Google' ? 'google' : 'facebook';
  return `${baseUrl}/auth/oauth/${slug}/login`;
}

const OAUTH_REDIRECT_STORAGE_KEY = 'convertxai_oauth_redirect';

export function isSafeRelativeRedirect(candidate?: string | null): candidate is string {
  return Boolean(candidate && candidate.startsWith('/') && !candidate.startsWith('//'));
}

export function setPostAuthRedirect(path?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (isSafeRelativeRedirect(path)) {
      window.sessionStorage.setItem(OAUTH_REDIRECT_STORAGE_KEY, path);
    } else {
      window.sessionStorage.removeItem(OAUTH_REDIRECT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function consumePostAuthRedirect(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.sessionStorage.getItem(OAUTH_REDIRECT_STORAGE_KEY);
    window.sessionStorage.removeItem(OAUTH_REDIRECT_STORAGE_KEY);
    return isSafeRelativeRedirect(val) ? val : null;
  } catch {
    return null;
  }
}

export function getOAuthErrorMessage(errorCode: string): string {
  return (
    OAUTH_ERROR_MESSAGES[errorCode] ||
    `Authentication error: ${errorCode.replace(/_/g, ' ')}`
  );
}
