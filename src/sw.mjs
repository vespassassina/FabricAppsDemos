// Same-origin static asset cache for Fabric WebApps and GitHub Pages.
// Keeps mutable HTML and deployment bindings network-first while serving
// static JS bundles, stylesheets, icons, and WebP covers cache-first.

const CACHE_NAME = 'fabric-demos-static-v1.11.0';
const PRECACHE_URLS = [
  './tokens.css',
  './gallery.css',
  './rehearsal.css',
  './studio.css',
  './industry.css',
  './favicon.svg',
  './app.mjs',
];
const NETWORK_FIRST_FILES = new Set([
  '',
  'index.html',
  'launch.mjs',
  'bindings.mjs',
  'NOTICE.txt',
  'sw.mjs',
]);
const STATIC_EXTENSIONS = /\.(?:mjs|css|webp|svg)$/i;
const VERSION_QUERY = /^\?v=[a-z0-9._-]{1,32}$/i;
const BYPASS_PATH = /\/(?:BaaSService|auth|\.auth|login|logout|api|mcp|tests)(?:\/|$)/i;

function isLocalDevHost(hostname) {
  return hostname === '127.0.0.1' || hostname === 'localhost';
}

function isVersionedStatic(url) {
  if (!VERSION_QUERY.test(url.search)) return false;
  if (BYPASS_PATH.test(url.pathname)) return false;
  const leaf = url.pathname.split('/').pop() ?? '';
  return !NETWORK_FIRST_FILES.has(leaf) && STATIC_EXTENSIONS.test(leaf);
}

function shouldBypass(url, request) {
  if (request.method !== 'GET') return true;
  if (url.origin !== self.location.origin) return true;
  if (url.search !== '' && !isVersionedStatic(url)) return true;
  if (BYPASS_PATH.test(url.pathname)) return true;
  if (request.headers.has('authorization') || request.headers.has('range')) return true;
  return false;
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response && response.status === 200 && response.type === 'basic') {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw error;
  }
}

async function refreshInBackground(cache, request) {
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.status === 200 && fresh.type === 'basic') {
      await cache.put(request, fresh.clone());
    }
  } catch {
    // Keep existing cached entry when offline or transient network error occurs.
  }
}

async function cacheFirst(event, request, revalidate) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) {
    if (revalidate) event.waitUntil(refreshInBackground(cache, request));
    return cached;
  }
  const response = await fetch(request);
  if (response && response.status === 200 && response.type === 'basic') {
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE_NAME);
      await Promise.allSettled(PRECACHE_URLS.map(url => cache.add(url)));
    } catch {
      // Never block worker installation if an optional stylesheet was bundled away.
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(key => key.startsWith('fabric-demos-static-') && key !== CACHE_NAME)
        .map(key => caches.delete(key)),
    );
    await self.clients.claim();
    const clients = (await self.clients.matchAll?.({ type: 'window' })) ?? [];
    for (const client of clients) {
      client.postMessage?.({ type: 'SW_ACTIVE', cacheName: CACHE_NAME });
    }
  })());
});

self.addEventListener('message', event => {
  const payload = event.data;
  if (!payload || typeof payload !== 'object') return;
  if (payload.type === 'GET_SW_VERSION') {
    event.source?.postMessage?.({ type: 'SW_ACTIVE', cacheName: CACHE_NAME });
    return;
  }
  if (payload.type !== 'WARM_STATIC' || !Array.isArray(payload.urls)) return;
  const targets = payload.urls.slice(0, 80);
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    let idx = 0;
    const warmWorker = async () => {
      while (idx < targets.length) {
        const raw = targets[idx++];
        if (typeof raw !== 'string' || !raw || raw.length > 256) continue;
        let parsed;
        try {
          parsed = new URL(raw, self.location.href);
        } catch {
          continue;
        }
        if (parsed.origin !== self.location.origin) continue;
        if (parsed.search !== '' && !isVersionedStatic(parsed)) continue;
        if (BYPASS_PATH.test(parsed.pathname)) continue;
        const leaf = parsed.pathname.split('/').pop() ?? '';
        if (NETWORK_FIRST_FILES.has(leaf) || !STATIC_EXTENSIONS.test(leaf)) continue;
        const existing = await cache.match(parsed.href);
        if (existing) continue;
        try {
          const res = await fetch(parsed.href);
          if (res && res.status === 200 && res.type === 'basic') {
            await cache.put(parsed.href, res.clone());
          }
        } catch {
          // Ignore individual warm-up misses.
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, targets.length) }, () => warmWorker()));
  })());
});

self.addEventListener('fetch', event => {
  let url;
  try {
    url = new URL(event.request.url);
  } catch {
    return;
  }
  if (shouldBypass(url, event.request)) return;
  const leaf = url.pathname.split('/').pop() ?? '';
  if (
    event.request.mode === 'navigate'
    || url.pathname.endsWith('/')
    || leaf.endsWith('.html')
    || NETWORK_FIRST_FILES.has(leaf)
  ) {
    event.respondWith(networkFirst(event.request));
    return;
  }
  if (STATIC_EXTENSIONS.test(leaf)) {
    event.respondWith(cacheFirst(event, event.request, isLocalDevHost(url.hostname)));
  }
});
