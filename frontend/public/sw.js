// ConvertXAI — Progressive Web App Service Worker (v4)
const CACHE_NAME = 'convertxai-v4';
const PRECACHE_ASSETS = [
  '/manifest.json',
  '/offline.html',
  '/favicon.png',
  '/favicon.ico',
  '/favicon.svg',
  '/favicon-192.png',
  '/favicon-512.png',
  '/logo.png',
];

// ── Install: Precache offline shell assets ───────────────────────────────────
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

// ── Fetch: Network-first navigation, never cache hashed /assets/ or HTML-as-JS ─
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Skip non-GET requests, API calls, immutable hashed /assets/, sw.js, and third-party origins
  if (
    event.request.method !== 'GET' ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/assets/') ||
    url.pathname === '/sw.js' ||
    url.pathname.startsWith('/docs') ||
    url.pathname.startsWith('/health') ||
    !url.origin.startsWith(self.location.origin)
  ) {
    return;
  }

  // Navigation requests: Network-first → offline fallback (never serve stale precached HTML)
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .catch(() => caches.match('/offline.html'))
    );
    return;
  }

  // Static public assets (icons, images, manifest): Cache-first, never caching HTML fallbacks
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(event.request).then((networkResponse) => {
        const contentType = networkResponse.headers.get('content-type') || '';
        if (
          !networkResponse ||
          networkResponse.status !== 200 ||
          networkResponse.type !== 'basic' ||
          contentType.includes('text/html')
        ) {
          return networkResponse;
        }
        const responseToCache = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseToCache);
        });
        return networkResponse;
      }).catch(() => {
        // For image requests that fail offline, return a transparent response
        if (event.request.destination === 'image') {
          return new Response('', { status: 200, headers: { 'Content-Type': 'image/svg+xml' } });
        }
        return caches.match('/offline.html');
      });
    })
  );
});

