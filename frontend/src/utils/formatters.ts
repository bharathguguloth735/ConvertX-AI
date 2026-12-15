/**
 * ConvertXAI — Internationalized Number, Date & File Size Formatting Utilities
 * Supports Indian numbering system (Lakhs/Crores), localized dates, and file sizes.
 */

export const LOCALE_MAP: Record<string, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  te: 'te-IN',
};

/**
 * Returns standard BCP-47 locale code for a given language code.
 */
export function getLocaleCode(lang?: string): string {
  if (!lang) return 'en-IN';
  const clean = lang.toLowerCase().split('-')[0].trim();
  return LOCALE_MAP[clean] || 'en-IN';
}

/**
 * Formats numbers according to the active locale (including lakhs and crores for Indian locales).
 */
export function formatNumberByLocale(
  value: number,
  locale = 'en-IN',
  options?: Intl.NumberFormatOptions
): string {
  if (typeof value !== 'number' || isNaN(value)) return '0';
  const effectiveLocale = getLocaleCode(locale);
  try {
    return new Intl.NumberFormat(effectiveLocale, options).format(value);
  } catch {
    return value.toLocaleString();
  }
}

/**
 * Formats a Date or timestamp string according to the active locale.
 */
export function formatDateByLocale(
  dateInput: Date | string | number,
  locale = 'en-IN',
  options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }
): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  const effectiveLocale = getLocaleCode(locale);
  try {
    return new Intl.DateTimeFormat(effectiveLocale, options).format(d);
  } catch {
    return d.toDateString();
  }
}

/**
 * Formats file sizes in bytes into localized readable units (B, KB, MB, GB).
 */
export function formatFileSizeByLocale(
  bytes: number,
  locale = 'en-IN',
  decimals = 2
): string {
  if (!bytes || bytes <= 0 || isNaN(bytes)) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const safeIndex = Math.min(i, units.length - 1);
  const size = bytes / Math.pow(1024, safeIndex);
  const formattedNumber = formatNumberByLocale(size, locale, {
    minimumFractionDigits: safeIndex === 0 ? 0 : decimals,
    maximumFractionDigits: safeIndex === 0 ? 0 : decimals,
  });
  return `${formattedNumber} ${units[safeIndex]}`;
}

export const SAFE_EMAIL_FAILURE_NOTICE = 'Email sending failed. We regret the inconvenience caused.';

const SENSITIVE_EMAIL_MARKERS = [
  '.env',
  'smtp_user',
  'smtp_password',
  'app password',
  'gmail smtp',
  'badcredentials',
  '535',
  'smtpauthenticationerror',
  'smtpserverdisconnected',
  'traceback',
  'errno',
  'winerror',
  'gaierror',
  'connection refused',
  'authentication failed',
  'authentication rejected',
  'credentials missing',
  'not configured',
];

/**
 * Ensures internal SMTP/configuration details are never surfaced to users in UI alerts or toasts.
 */
export function sanitizeEmailStatusMessage(rawError?: string | null): string {
  if (!rawError) return SAFE_EMAIL_FAILURE_NOTICE;
  const trimmed = rawError.trim();
  if (!trimmed) return SAFE_EMAIL_FAILURE_NOTICE;
  const lowered = trimmed.toLowerCase();
  if (SENSITIVE_EMAIL_MARKERS.some((marker) => lowered.includes(marker))) {
    return SAFE_EMAIL_FAILURE_NOTICE;
  }
  return trimmed;
}
