import React from 'react';

const RELOAD_STORAGE_KEY = 'cx_lazy_chunk_reload_ts';
const RELOAD_COOLDOWN_MS = 10_000;

export function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  return /chunkloaderror|loading chunk|dynamically imported module|importing a module script|unable to preload css|failed to fetch/i.test(
    msg
  );
}

export function reloadOnceSafely(cooldownMs: number = RELOAD_COOLDOWN_MS): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage?.getItem(RELOAD_STORAGE_KEY);
    const prev = raw ? Number(raw) : 0;
    if (Number.isFinite(prev) && Date.now() - prev < cooldownMs) {
      return false;
    }
    window.sessionStorage?.setItem(RELOAD_STORAGE_KEY, String(Date.now()));
  } catch {
    // Ignore storage access failures in restricted environments
  }
  window.location.reload();
  return true;
}

async function importWithRetry<T>(factory: () => Promise<T>): Promise<T> {
  try {
    return await factory();
  } catch (firstErr) {
    if (!isChunkLoadError(firstErr)) {
      throw firstErr;
    }
    await new Promise((resolve) => setTimeout(resolve, 180));
    try {
      return await factory();
    } catch (secondErr) {
      reloadOnceSafely();
      throw secondErr;
    }
  }
}

/**
 * Type-safe lazy import helper for named exports with transient chunk retry.
 */
export function lazyImport<
  T extends React.ComponentType<any>,
  I extends { [K2 in K]: T },
  K extends keyof I
>(
  factory: () => Promise<I>,
  name: K
): React.LazyExoticComponent<T> {
  return React.lazy(() => importWithRetry(factory).then((module) => ({ default: module[name] })));
}

/**
 * Lazy import helper for default exports with transient chunk retry.
 */
export function lazyDefault<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return React.lazy(() => importWithRetry(factory));
}
