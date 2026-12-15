// ConvertXAI — Progressive Web App Service Worker (v3)
const CACHE_NAME = 'convertxai-v3';
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/offline.html',
  '/favicon.png',
  '/favicon.ico',
  '/favicon.svg',
  '/favicon-192.png',
  '/favicon-512.png',
  '/logo.png',
];

// ── Install: Precache shell assets including offline fallback ─────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS);
    }).then(() => self.skipWaiting())
  );
});

// ── Activate: Purge stale caches from previous SW versions ───────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// ── Fetch: Network-first for navigation, Cache-first for static assets ────────
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Skip non-GET requests, API calls, and browser-extension requests
  if (
    event.request.method !== 'GET' ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/docs') ||
    url.pathname.startsWith('/health') ||
    !url.origin.startsWith(self.location.origin)
  ) {
    return;
  }

  // Navigation requests: Network-first → SPA index → offline fallback
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .catch(() =>
          caches.match('/index.html')
            .then((cached) => cached || caches.match('/offline.html'))
        )
    );
    return;
  }

  // Static assets (.js, .css, images, fonts): Cache-first, then network + cache
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(event.request).then((networkResponse) => {
        if (
          !networkResponse ||
          networkResponse.status !== 200 ||
          networkResponse.type !== 'basic'
        ) {
          return networkResponse;
        }
        const responseToCache = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseToCache);
        });
        return networkResponse;
      }).catch(() => {
        // For image/font requests that fail offline, return a transparent response
        if (event.request.destination === 'image') {
          return new Response('', { status: 200, headers: { 'Content-Type': 'image/svg+xml' } });
        }
        return caches.match('/offline.html');
      });
    })
  );
});

