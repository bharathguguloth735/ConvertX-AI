import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  CURRENT_SW_CACHE,
  clearLegacyCachesSafely,
  isChunkLoadError,
  reloadOnceSafely,
} from '../lazyImport';

describe('lazyImport chunk and SW cache recovery', () => {
  const originalLocation = window.location;
  const originalCaches = window.caches;

  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
    Object.defineProperty(window, 'caches', {
      configurable: true,
      value: originalCaches,
    });
    vi.restoreAllMocks();
  });

  it('detects dynamic import, MIME-type HTML fallback, and Vite preload failures', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /assets/ImagesToPDFTool.js'))).toBe(true);
    expect(isChunkLoadError(new Error("Expected a JavaScript-or-Wasm module script but the server responded with a MIME type of 'text/html'"))).toBe(true);
    expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/ImagesToPDFTool.css'))).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('Null pointer in reducer'))).toBe(false);
  });

  it('deletes legacy SW caches while keeping the current cache unless purgeAll is true', async () => {
    const deleteSpy = vi.fn().mockResolvedValue(true);
    Object.defineProperty(window, 'caches', {
      configurable: true,
      value: {
        keys: vi.fn().mockResolvedValue(['convertxai-v2', 'convertxai-v3', CURRENT_SW_CACHE]),
        delete: deleteSpy,
      },
    });

    clearLegacyCachesSafely(false);
    await Promise.resolve();
    expect(deleteSpy).toHaveBeenCalledWith('convertxai-v2');
    expect(deleteSpy).toHaveBeenCalledWith('convertxai-v3');
    expect(deleteSpy).not.toHaveBeenCalledWith(CURRENT_SW_CACHE);

    deleteSpy.mockClear();
    clearLegacyCachesSafely(true);
    await Promise.resolve();
    expect(deleteSpy).toHaveBeenCalledTimes(3);
  });

  it('reloads once per cooldown window and ignores rapid repeat reloads', () => {
    const reloadSpy = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, reload: reloadSpy },
    });

    expect(reloadOnceSafely(10_000)).toBe(true);
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    expect(reloadOnceSafely(10_000)).toBe(false);
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });
});
