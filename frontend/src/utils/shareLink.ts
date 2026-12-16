import apiClient from '@/api/client';
import { getShareableDownloadUrl, sanitizeDownloadFilename } from './downloadHelper';

export interface ShareableLinkOptions {
  downloadUrl: string;
  filename?: string;
  outputFileId?: string;
  localBytes?: Uint8Array;
  localBlob?: Blob;
  mimeType?: string;
}

const _resolvedShareUrlCache = new Map<string, string>();
const _pendingShareRequests = new Map<string, Promise<string>>();

function buildCacheKey(options: ShareableLinkOptions): string {
  return `${options.downloadUrl}::${options.filename || ''}::${options.outputFileId || ''}`;
}

export function extractDownloadFileInfo(
  downloadUrl: string,
  explicitFileId?: string
): { fileId: string | null; token: string | null } {
  const cleanUrl = (downloadUrl || '').trim();
  let token: string | null = null;
  let pathPart = cleanUrl;

  const qIdx = cleanUrl.indexOf('?');
  if (qIdx >= 0) {
    pathPart = cleanUrl.slice(0, qIdx);
    const params = new URLSearchParams(cleanUrl.slice(qIdx + 1));
    const tok = params.get('token');
    if (tok) token = tok;
  }

  let fileId = explicitFileId ? explicitFileId.trim() : null;
  if (!fileId) {
    const match = pathPart.match(/\/api\/files\/download\/([^/?#]+)/i);
    if (match?.[1]) {
      try {
        fileId = decodeURIComponent(match[1]);
      } catch {
        fileId = match[1];
      }
    }
  }

  return { fileId, token };
}

export function getCachedShareableDownloadUrl(options: ShareableLinkOptions): string | null {
  return _resolvedShareUrlCache.get(buildCacheKey(options)) || null;
}

async function createShareUrlForBlob(options: ShareableLinkOptions): Promise<string> {
  const safeName = sanitizeDownloadFilename(options.filename || 'document.pdf', 'pdf');
  let blob: Blob;
  if (options.localBlob) {
    blob = options.localBlob;
  } else if (options.localBytes) {
    const bufferCopy = new Uint8Array(options.localBytes).buffer;
    blob = new Blob([bufferCopy], { type: options.mimeType || 'application/pdf' });
  } else {
    const resp = await fetch(options.downloadUrl);
    if (!resp.ok) {
      throw new Error('Could not read local file data for sharing.');
    }
    blob = await resp.blob();
  }

  const formData = new FormData();
  formData.append('file', blob, safeName);

  const response = await apiClient.post('/files/share', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  const serverUrl = response?.data?.share_url || response?.data?.download_url;
  if (!serverUrl || typeof serverUrl !== 'string') {
    throw new Error('Server did not return a shareable download URL.');
  }

  return getShareableDownloadUrl(serverUrl, safeName);
}

/**
 * Resolves a real, cross-device shareable download URL (valid for 2 hours).
 * - Local `blob:` URLs are uploaded via `POST /files/share` so recipients can open them anywhere.
 * - Backend `/api/files/download/...` URLs request a share-scoped token via `POST /files/:id/share-link`
 *   (falling back cleanly to the sanitized absolute HMAC download URL if needed).
 */
export async function resolveShareableDownloadUrl(options: ShareableLinkOptions): Promise<string> {
  const rawUrl = (options.downloadUrl || '').trim();
  if (!rawUrl) {
    throw new Error('Download URL is missing.');
  }

  const cacheKey = buildCacheKey(options);
  const cached = _resolvedShareUrlCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const pending = _pendingShareRequests.get(cacheKey);
  if (pending) {
    return pending;
  }

  const work = (async (): Promise<string> => {
    const preferredName = options.filename ? sanitizeDownloadFilename(options.filename) : undefined;

    if (/^(?:blob|data):/i.test(rawUrl)) {
      const shareUrl = await createShareUrlForBlob(options);
      _resolvedShareUrlCache.set(cacheKey, shareUrl);
      return shareUrl;
    }

    const { fileId, token } = extractDownloadFileInfo(rawUrl, options.outputFileId);
    if (fileId) {
      try {
        const res = await apiClient.post(`/files/${encodeURIComponent(fileId)}/share-link`, {
          token,
          filename: preferredName,
        });
        const issuedUrl = res?.data?.share_url || res?.data?.download_url;
        if (issuedUrl && typeof issuedUrl === 'string') {
          const finalUrl = getShareableDownloadUrl(issuedUrl, preferredName);
          _resolvedShareUrlCache.set(cacheKey, finalUrl);
          return finalUrl;
        }
      } catch {
        // Fall back to sanitized absolute backend URL if share-link endpoint is unavailable
      }
    }

    const fallbackUrl = getShareableDownloadUrl(rawUrl, preferredName);
    if (!fallbackUrl || /^(?:blob|data):/i.test(fallbackUrl)) {
      throw new Error('Unable to create a shareable download link.');
    }
    _resolvedShareUrlCache.set(cacheKey, fallbackUrl);
    return fallbackUrl;
  })();

  _pendingShareRequests.set(cacheKey, work);
  try {
    return await work;
  } finally {
    _pendingShareRequests.delete(cacheKey);
  }
}

/**
 * Normalizes a workspace invitation URL so links generated when backend `FRONTEND_URL`
 * defaults to `localhost` still resolve to the live deployed browser origin in production.
 */
export function normalizeInviteShareUrl(acceptUrl?: string | null, token?: string | null): string {
  const trimmedAccept = (acceptUrl || '').trim();
  const hasWindow = typeof window !== 'undefined' && Boolean(window.location?.origin);
  const origin = hasWindow ? window.location.origin : '';
  const hostname = hasWindow ? window.location.hostname : '';
  const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1';

  if (trimmedAccept) {
    if (origin && !isLocalHost) {
      try {
        const parsed = new URL(trimmedAccept, origin);
        if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
          return `${origin}${parsed.pathname}${parsed.search}${parsed.hash}`;
        }
      } catch {
        // Keep trimmedAccept if parsing fails
      }
    }
    return trimmedAccept;
  }

  if (token && origin) {
    return `${origin}/workspace/invite?token=${encodeURIComponent(token)}&action=accept`;
  }
  return '';
}

export function clearShareLinkCacheForTests(): void {
  _resolvedShareUrlCache.clear();
  _pendingShareRequests.clear();
}
