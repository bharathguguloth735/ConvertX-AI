/**
 * ConvertXAI — Cloudflare Edge CDN Worker
 * Implements edge caching, immutable asset headers, stale-while-revalidate,
 * and automatic brotli/gzip content delivery for sub-50ms global latency.
 */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Bypass CDN caching for API and health endpoints
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/health')) {
      return fetch(request);
    }

    const cache = caches.default;
    let response = await cache.match(request);

    if (response) {
      // Re-add debug header indicating edge cache hit
      const headers = new Headers(response.headers);
      headers.set('X-Edge-Cache', 'HIT');
      return new Response(response.body, { ...response, headers });
    }

    // Cache MISS: Fetch from origin
    response = await fetch(request);
    const headers = new Headers(response.headers);

    // Versioned bundle chunks (/assets/*): 1-year immutable caching
    if (url.pathname.startsWith('/assets/')) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      headers.set('CDN-Cache-Control', 'max-age=31536000');
      headers.set('Cache-Tag', 'convertxai-static-assets');
      headers.set('X-Edge-Cache', 'MISS');
    }
    // HTML & SPA Entry points: Stale-While-Revalidate
    else if (url.pathname === '/' || url.pathname.endsWith('.html')) {
      headers.set('Cache-Control', 'public, max-age=0, must-revalidate, s-maxage=3600, stale-while-revalidate=86400');
      headers.set('X-Edge-Cache', 'MISS');
    }

    const cachedResponse = new Response(response.body, { ...response, headers });

    // Store in Cloudflare Edge Cache if status is 200
    if (response.status === 200) {
      ctx.waitUntil(cache.put(request, cachedResponse.clone()));
    }

    return cachedResponse;
  },
};
