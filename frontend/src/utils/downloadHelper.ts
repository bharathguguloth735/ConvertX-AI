// ConvertXAI — Robust Native File Downloader Utility
import { useAuthStore } from '@/store/authStore';
import { useNotificationStore } from '@/store/notificationStore';
import toast from 'react-hot-toast';
import { resolveApiAssetUrl } from './apiUrls';

/**
 * Clean up and guarantee a safe, user-friendly filename with extension.
 */
export function sanitizeDownloadFilename(filename?: string, fallbackExt?: string): string {
  if (!filename || !filename.trim()) {
    return `convertxai_download${fallbackExt ? (fallbackExt.startsWith('.') ? fallbackExt : `.${fallbackExt}`) : ''}`;
  }

  // Trim whitespace and remove path traversal characters
  let clean = filename.trim().replace(/^.*[\\/]/, '');

  // If there's an extension fallback and the filename does not have it, append
  if (fallbackExt) {
    const ext = fallbackExt.startsWith('.') ? fallbackExt : `.${fallbackExt}`;
    if (!clean.toLowerCase().endsWith(ext.toLowerCase())) {
      clean = `${clean}${ext}`;
    }
  }

  return clean;
}

function _resolveDownloadPathWithFilename(url: string, preferredFilename?: string): string {
  const cleanFilename = sanitizeDownloadFilename(preferredFilename);
  let finalUrl = resolveApiAssetUrl(url);

  if (!finalUrl || /^(?:blob|data):/i.test(finalUrl)) {
    return finalUrl;
  }

  // If filename is not in path, append it for maximum URL-based resilience
  if (cleanFilename) {
    const isDownloadEndpoint = finalUrl.includes('/api/files/download/');
    if (isDownloadEndpoint) {
      const parts = finalUrl.split('?');
      const basePath = parts[0].replace(/\/+$/, '');
      const query = parts[1] ? `?${parts[1]}` : '';
      const pathSegments = basePath.split('/');
      const lastSeg = pathSegments[pathSegments.length - 1];

      // Check if last segment is a raw UUID (32 hex or 36 char with hyphens) without a filename
      const isUUID =
        /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(lastSeg) ||
        /^[0-9a-fA-F]{32}$/.test(lastSeg);

      if (isUUID) {
        finalUrl = `${basePath}/${encodeURIComponent(cleanFilename)}${query}`;
      }
    }
  }

  return finalUrl;
}

/**
 * Resolves a direct, secure download URL with safe filename in the path segment
 * and authenticated with token query parameter.
 */
export function getDownloadUrlWithToken(url: string, preferredFilename?: string): string {
  const token = useAuthStore.getState().accessToken;
  let finalUrl = _resolveDownloadPathWithFilename(url, preferredFilename);

  if (!finalUrl || /^(?:blob|data):/i.test(finalUrl)) {
    return finalUrl;
  }

  // Attach auth token: if 'token=' is already present (e.g. HMAC signed link), attach 'auth_token='
  if (token) {
    if (!finalUrl.includes('token=')) {
      const separator = finalUrl.includes('?') ? '&' : '?';
      finalUrl = `${finalUrl}${separator}token=${encodeURIComponent(token)}`;
    } else if (!finalUrl.includes('auth_token=')) {
      finalUrl = `${finalUrl}&auth_token=${encodeURIComponent(token)}`;
    }
  }

  return finalUrl;
}

/**
 * Builds an absolute, share-safe URL from a backend download URL without leaking
 * personal session JWT `auth_token` parameters.
 */
export function getShareableDownloadUrl(url: string, preferredFilename?: string): string {
  let finalUrl = _resolveDownloadPathWithFilename(url, preferredFilename);
  if (!finalUrl || /^(?:blob|data):/i.test(finalUrl)) {
    return finalUrl;
  }

  // Strip caller-private auth_token from copied URLs while keeping HMAC ?token=...
  const stripAuthToken = (raw: string): string =>
    raw.replace(/([?&])auth_token=[^&]*(&?)/gi, (_m, sep, trailing) => {
      if (sep === '?' && trailing) return '?';
      if (sep === '&' && trailing) return '&';
      return '';
    });

  finalUrl = stripAuthToken(finalUrl);

  if (!/^https?:\/\//i.test(finalUrl) && typeof window !== 'undefined' && window.location?.origin) {
    try {
      return new URL(finalUrl, window.location.origin).toString();
    } catch {
      return `${window.location.origin}${finalUrl.startsWith('/') ? '' : '/'}${finalUrl}`;
    }
  }

  return finalUrl;
}

/**
 * Resolves an authenticated inline-view URL (`inline=1`) so PDFs, images,
 * and media open directly in a new browser tab instead of forcing attachment download.
 */
export function getOpenUrlWithToken(url: string, preferredFilename?: string): string {
  const finalUrl = getDownloadUrlWithToken(url, preferredFilename);
  if (!finalUrl || finalUrl.startsWith('data:') || finalUrl.startsWith('blob:')) {
    return finalUrl;
  }
  if (/[?&]inline=(1|true)/i.test(finalUrl)) {
    return finalUrl;
  }
  const separator = finalUrl.includes('?') ? '&' : '?';
  return `${finalUrl}${separator}inline=1`;
}

/**
 * Opens a stored file inline in a new browser tab using the freshest auth token at click time.
 */
export function openFile(url: string, preferredFilename?: string): void {
  const openUrl = getOpenUrlWithToken(url, preferredFilename);
  if (!openUrl) {
    toast.error('File URL is unavailable.');
    return;
  }

  // Do NOT pass 'noopener'/'noreferrer' inside windowFeatures: by HTML spec browsers return
  // `null` whenever `noopener` is set there, causing false "Popup was blocked" errors even
  // when the new tab opened cleanly. Clear `win.opener = null` after opening instead.
  const win = window.open(openUrl, '_blank');
  if (win) {
    try {
      win.opener = null;
    } catch {
      // Cross-origin windows may disallow modifying opener
    }
    return;
  }

  // Fallback for restrictive popup policies/webviews: native <a target="_blank"> click in gesture.
  const a = document.createElement('a');
  a.style.position = 'fixed';
  a.style.left = '-9999px';
  a.style.top = '-9999px';
  a.style.opacity = '0';
  a.href = openUrl;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();

  setTimeout(() => {
    if (document.body.contains(a)) {
      document.body.removeChild(a);
    }
  }, 1000);
}

/**
 * Downloads a file cleanly and reliably by triggering a native browser download:
 * 
 * 1. For server URLs: Uses the authenticated finalUrl directly with HTML5 `download` attribute
 *    and server `Content-Disposition` header. This completely avoids converting to an in-memory
 *    Blob URL, which in Microsoft Edge / Chrome causes user activation loss and drops the filename,
 *    resulting in downloads named as raw UUIDs without file extensions!
 * 
 * 2. For local `blob:` / `data:` URLs: Dispatches a native click on the offscreen anchor.
 */
export function downloadFile(
  url: string,
  preferredFilename?: string
): void {
  const cleanFilename = sanitizeDownloadFilename(preferredFilename);
  const finalUrl = getDownloadUrlWithToken(url, preferredFilename);
  const toastId = 'download-progress';

  // If already a local blob/data URL (e.g. client-side canvas, pdf-lib in memory)
  if (url.startsWith('data:') || url.startsWith('blob:')) {
    const a = document.createElement('a');
    a.style.position = 'fixed';
    a.style.left = '-9999px';
    a.style.top = '-9999px';
    a.style.opacity = '0';
    a.href = url;
    if (cleanFilename) {
      a.setAttribute('download', cleanFilename);
      a.download = cleanFilename;
    }
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (document.body.contains(a)) document.body.removeChild(a);
    }, 2000);
    toast.success(`Downloading ${cleanFilename}...`, { id: toastId, duration: 2500 });
    useNotificationStore.getState().pushLocalNotification({
      title: 'File Ready & Downloading',
      message: cleanFilename,
      severity: 'success',
      event_type: 'file.downloaded',
    });
    return;
  }

  // For server URLs: trigger native browser download directly and synchronously.
  // This preserves the active user gesture in Chromium/Edge, delegates to the server's
  // Content-Disposition header, and completely eliminates the bug where Edge renames
  // downloaded files to temporary in-memory blob UUIDs without an extension!
  const a = document.createElement('a');
  a.style.position = 'fixed';
  a.style.left = '-9999px';
  a.style.top = '-9999px';
  a.style.opacity = '0';
  a.href = finalUrl;
  if (cleanFilename) {
    a.setAttribute('download', cleanFilename);
    a.download = cleanFilename;
  }
  document.body.appendChild(a);
  a.click();

  setTimeout(() => {
    if (document.body.contains(a)) {
      document.body.removeChild(a);
    }
  }, 2000);

  toast.success(`Downloading ${cleanFilename}...`, { id: toastId, duration: 2500 });
  useNotificationStore.getState().pushLocalNotification({
    title: 'File Ready & Downloading',
    message: cleanFilename,
    severity: 'success',
    event_type: 'file.downloaded',
    action_url: '/dashboard/files',
  });
}
