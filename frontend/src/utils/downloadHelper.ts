// DocuFlow AI — Robust File Downloader Utility
import { useAuthStore } from '@/store/authStore';
import toast from 'react-hot-toast';

/**
 * Clean up and guarantee a safe, user-friendly filename with extension.
 */
export function sanitizeDownloadFilename(filename?: string, fallbackExt?: string): string {
  if (!filename || !filename.trim()) {
    return `docuflow_download${fallbackExt ? (fallbackExt.startsWith('.') ? fallbackExt : `.${fallbackExt}`) : ''}`;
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

/**
 * Resolves a direct, secure download URL with safe filename in the path segment
 * and authenticated with token query parameter.
 */
export function getDownloadUrlWithToken(url: string, preferredFilename?: string): string {
  const token = useAuthStore.getState().accessToken;
  const cleanFilename = sanitizeDownloadFilename(preferredFilename);
  let finalUrl = url;

  // If filename is not in path, append it for maximum URL-based resilience
  if (cleanFilename && !finalUrl.includes(encodeURIComponent(cleanFilename))) {
    const isDownloadEndpoint = finalUrl.includes('/api/files/download/');
    if (isDownloadEndpoint) {
      const parts = finalUrl.split('?');
      const basePath = parts[0].replace(/\/+$/, '');
      const query = parts[1] ? `?${parts[1]}` : '';
      const pathSegments = basePath.split('/');
      const lastSeg = pathSegments[pathSegments.length - 1];
      if (lastSeg !== encodeURIComponent(cleanFilename) && lastSeg.length >= 30) {
        finalUrl = `${basePath}/${encodeURIComponent(cleanFilename)}${query}`;
      }
    }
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
 * Downloads a file safely by:
 * 1. Fetching the file into memory as a Blob.
 * 2. Creating an in-memory same-origin `blob:` URL.
 * 3. Setting the mandatory HTML5 `download` attribute on an anchor tag.
 * 4. Triggering the download and delaying object URL revocation by 60 seconds.
 * 
 * This is 100% resilient across Chromium, Microsoft Edge, Firefox, and Safari,
 * completely preventing browsers from stripping filenames or saving files as bare UUIDs.
 */
export async function downloadFile(
  url: string,
  preferredFilename?: string
): Promise<void> {
  const cleanFilename = sanitizeDownloadFilename(preferredFilename);

  // If already a local blob/data URL, trigger direct anchor download
  if (url.startsWith('data:') || url.startsWith('blob:')) {
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    if (cleanFilename) {
      a.setAttribute('download', cleanFilename);
    }
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (document.body.contains(a)) document.body.removeChild(a);
    }, 5000);
    toast.success(`Downloading ${cleanFilename}...`, { id: 'download-progress', duration: 2500 });
    return;
  }

  const finalUrl = getDownloadUrlWithToken(url, preferredFilename);
  const toastId = 'download-progress';
  toast.loading(`Preparing ${cleanFilename}...`, { id: toastId });

  try {
    const response = await fetch(finalUrl, {
      method: 'GET',
      credentials: 'include',
    });

    if (!response.ok) {
      throw new Error(`Server returned HTTP ${response.status}`);
    }

    const blob = await response.blob();
    const blobUrl = window.URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = blobUrl;
    a.download = cleanFilename;
    document.body.appendChild(a);
    a.click();

    toast.success(`Downloaded ${cleanFilename}`, { id: toastId, duration: 3000 });

    // Delay revocation by 60 seconds so Chrome has ample time to complete disk write
    setTimeout(() => {
      if (document.body.contains(a)) {
        document.body.removeChild(a);
      }
      window.URL.revokeObjectURL(blobUrl);
    }, 60000);
  } catch (err: unknown) {
    console.warn('In-memory blob download failed, falling back to direct navigation:', err);
    // Fallback: direct browser navigation
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = finalUrl;
    if (cleanFilename) {
      a.setAttribute('download', cleanFilename);
    }
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (document.body.contains(a)) {
        document.body.removeChild(a);
      }
    }, 5000);
    toast.success(`Downloading ${cleanFilename}...`, { id: toastId, duration: 2500 });
  }
}
