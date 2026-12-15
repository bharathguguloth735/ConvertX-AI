/**
 * ConvertXAI — Client-Side File Hashing & Pre-flight Deduplication
 * Computes SHA-256 cryptographic hashes in browser memory to identify identical files
 * without uploading them again, saving network bandwidth and latency.
 */

export async function computeFileSHA256(file: File | Blob): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

export interface CachedFileInfo {
  hash: string;
  filename: string;
  size: number;
  lastProcessed: number;
  resultUrl?: string;
  metadata?: Record<string, any>;
}

const HASH_CACHE_PREFIX = 'convertxai_file_hash_';

export function getCachedFileResult(hash: string): CachedFileInfo | null {
  try {
    const raw = localStorage.getItem(HASH_CACHE_PREFIX + hash);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setCachedFileResult(
  hash: string,
  info: Omit<CachedFileInfo, 'hash' | 'lastProcessed'>
): void {
  try {
    const data: CachedFileInfo = {
      ...info,
      hash,
      lastProcessed: Date.now(),
    };
    localStorage.setItem(HASH_CACHE_PREFIX + hash, JSON.stringify(data));
  } catch {
    // LocalStorage quota may be exceeded; fail gracefully
  }
}
