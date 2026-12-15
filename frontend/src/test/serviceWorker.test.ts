import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Service Worker & Offline Static Asset Caching', () => {
  const swPath = path.resolve(__dirname, '../../public/sw.js');
  const offlineHtmlPath = path.resolve(__dirname, '../../public/offline.html');

  it('verifies sw.js and offline.html exist in public folder', () => {
    expect(fs.existsSync(swPath)).toBe(true);
    expect(fs.existsSync(offlineHtmlPath)).toBe(true);
  });

  it('defines cache version and precache asset list including shell and icons', () => {
    const swContent = fs.readFileSync(swPath, 'utf-8');

    expect(swContent).toContain("CACHE_NAME = 'convertxai-v3'");
    expect(swContent).toContain("'/index.html'");
    expect(swContent).toContain("'/offline.html'");
    expect(swContent).toContain("'/manifest.json'");
    expect(swContent).toContain("'/favicon-192.png'");
    expect(swContent).toContain("'/favicon-512.png'");
    expect(swContent).toContain("'/logo.png'");
  });

  it('implements install event listener with skipWaiting and cache.addAll', () => {
    const swContent = fs.readFileSync(swPath, 'utf-8');

    expect(swContent).toContain("addEventListener('install'");
    expect(swContent).toContain('cache.addAll(PRECACHE_ASSETS)');
    expect(swContent).toContain('self.skipWaiting()');
  });

  it('implements activate event listener with stale cache purging and clients.claim', () => {
    const swContent = fs.readFileSync(swPath, 'utf-8');

    expect(swContent).toContain("addEventListener('activate'");
    expect(swContent).toContain('caches.delete(key)');
    expect(swContent).toContain('self.clients.claim()');
  });

  it('implements fetch event listener with cache-first for static assets and network-first for navigation', () => {
    const swContent = fs.readFileSync(swPath, 'utf-8');

    expect(swContent).toContain("addEventListener('fetch'");
    expect(swContent).toContain("event.request.mode === 'navigate'");
    expect(swContent).toContain("caches.match('/offline.html')");
    expect(swContent).toContain('cache.put(event.request, responseToCache)');
  });
});
