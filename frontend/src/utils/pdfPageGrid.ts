import * as apiClientModule from '@/api/client';
import { inspectPDFLocally } from '@/utils/clientPdfEngine';

interface SafeApiClient {
  post?: (
    url: string,
    data?: unknown,
    config?: unknown
  ) => Promise<{ data?: { page_count?: number; pages?: PdfPageThumb[] } }>;
  get?: (url: string, config?: unknown) => Promise<{ data?: unknown }>;
}

function getSafeApiClient(): SafeApiClient | null {
  try {
    const mod = apiClientModule as Record<string, unknown>;
    const candidate = mod?.default;
    if (candidate !== null && (typeof candidate === 'object' || typeof candidate === 'function')) {
      return candidate as SafeApiClient;
    }
    return null;
  } catch {
    return null;
  }
}

export interface PdfPageThumb {
  page_number: number;
  image_data?: string;
  width?: number;
  height?: number;
}

export interface PdfGridHandoffEntry {
  id: string;
  title: string;
  badgeText?: string;
  sizeBytes?: number;
  pageCount?: number | null;
  blob?: Blob;
  downloadUrl?: string | null;
  preloadedPages?: PdfPageThumb[];
  createdAt: number;
}

const DB_NAME = 'convertxai_pdf_grid_db';
const DB_VERSION = 1;
const STORE_NAME = 'previews';
const FALLBACK_STORAGE_PREFIX = 'convertxai_pdf_grid_meta_';
const ENTRY_TTL_MS = 60 * 60 * 1000;

export function resolvePageImageSrc(raw?: string | null): string | null {
  if (!raw) return null;
  if (raw.startsWith('data:') || raw.startsWith('blob:') || raw.startsWith('http')) {
    return raw;
  }
  return `data:image/png;base64,${raw}`;
}

export async function fetchPdfPageGridThumbnails(options: {
  file?: Blob | File | null;
  filename?: string;
  previewUrl?: string | null;
  initialPageCount?: number | null;
  dpi?: number;
  startPage?: number;
  maxPages?: number;
}): Promise<{ totalPages: number; pages: PdfPageThumb[] }> {
  const {
    file,
    filename = 'document.pdf',
    previewUrl,
    initialPageCount,
    dpi = 120,
    startPage = 1,
    maxPages = 60,
  } = options;

  let resolvedBlob: Blob | null = file ?? null;
  let totalPages = initialPageCount && initialPageCount > 0 ? initialPageCount : 1;
  const apiClient = getSafeApiClient();

  if (!resolvedBlob && previewUrl) {
    try {
      if (previewUrl.startsWith('blob:')) {
        const resp = await fetch(previewUrl);
        if (resp.ok) {
          resolvedBlob = await resp.blob();
        }
      } else if (typeof apiClient?.get === 'function') {
        const resp = await apiClient.get(previewUrl, { responseType: 'blob' });
        if (resp?.data instanceof Blob) {
          resolvedBlob = resp.data;
        }
      }
    } catch {
      // Ignore network fetch error for preview fallback
    }
  }

  if (resolvedBlob instanceof File || (resolvedBlob && typeof File !== 'undefined')) {
    try {
      const inspectable =
        resolvedBlob instanceof File
          ? resolvedBlob
          : new File([resolvedBlob], filename, { type: 'application/pdf' });
      const meta = await inspectPDFLocally(inspectable);
      if (meta?.pageCount && meta.pageCount > 0) {
        totalPages = meta.pageCount;
      }
    } catch {
      // Ignore invalid or mock PDF bytes during local inspection
    }
  }

  if (resolvedBlob && typeof apiClient?.post === 'function') {
    try {
      const formData = new FormData();
      const uploadFile =
        resolvedBlob instanceof File
          ? resolvedBlob
          : new File([resolvedBlob], filename, { type: 'application/pdf' });
      formData.append('file', uploadFile);
      formData.append('dpi', String(dpi));
      formData.append('start_page', String(startPage));
      formData.append('max_pages', String(maxPages));
      formData.append('include_text_data', 'false');

      const res = await apiClient.post('/pdf/render-preview', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res?.data) {
        const serverCount = Number(res.data.page_count || res.data.pages?.length || totalPages);
        if (serverCount > 0) {
          totalPages = serverCount;
        }
        if (Array.isArray(res.data.pages) && res.data.pages.length > 0) {
          return {
            totalPages,
            pages: res.data.pages,
          };
        }
      }
    } catch {
      // Fall back to numbered visual cards when server render-preview is unavailable
    }
  }

  const endPage = Math.min(totalPages, startPage + maxPages - 1);
  const fallbackPages: PdfPageThumb[] = [];
  for (let p = startPage; p <= endPage; p++) {
    fallbackPages.push({ page_number: p });
  }
  if (fallbackPages.length === 0) {
    fallbackPages.push({ page_number: 1 });
  }

  return {
    totalPages,
    pages: fallbackPages,
  };
}

function openGridDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePdfGridHandoff(entry: PdfGridHandoffEntry): Promise<void> {
  // Always persist lightweight fallback metadata for URL-only sources / environments without IndexedDB
  try {
    if (typeof localStorage !== 'undefined') {
      const lightMeta: PdfGridHandoffEntry = {
        id: entry.id,
        title: entry.title,
        badgeText: entry.badgeText,
        sizeBytes: entry.sizeBytes,
        pageCount: entry.pageCount,
        downloadUrl: entry.downloadUrl,
        createdAt: entry.createdAt,
      };
      localStorage.setItem(`${FALLBACK_STORAGE_PREFIX}${entry.id}`, JSON.stringify(lightMeta));
    }
  } catch {
    // Ignore storage quota errors
  }

  const db = await openGridDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(entry);

      // Best-effort pruning of expired preview entries
      const cutoff = Date.now() - ENTRY_TTL_MS;
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          const val = cursor.value as PdfGridHandoffEntry;
          if (val && val.createdAt < cutoff && val.id !== entry.id) {
            cursor.delete();
          }
          cursor.continue();
        }
      };

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadPdfGridHandoff(id: string): Promise<PdfGridHandoffEntry | null> {
  const db = await openGridDb();
  if (db) {
    const dbEntry = await new Promise<PdfGridHandoffEntry | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(id);
        req.onsuccess = () => {
          db.close();
          resolve((req.result as PdfGridHandoffEntry) || null);
        };
        req.onerror = () => {
          db.close();
          resolve(null);
        };
      } catch {
        db.close();
        resolve(null);
      }
    });
    if (dbEntry) return dbEntry;
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(`${FALLBACK_STORAGE_PREFIX}${id}`);
      if (raw) {
        return JSON.parse(raw) as PdfGridHandoffEntry;
      }
    }
  } catch {
    // Ignore parse errors
  }

  return null;
}
