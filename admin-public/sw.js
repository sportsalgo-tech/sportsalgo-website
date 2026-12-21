/**
 * SportsAlgo Admin PWA — Service Worker (Strictly scoped to /admin/)
 * Architectural Scope:
 * - Offline Application Shell Caching strictly under /admin/
 * - Never intercepts public website routes (/ , /book , /services , /_blob/*)
 * - Strict Network-Only bypass for /api/*, /__/auth/*, Authorization requests, and external URLs
 * - Never caches authentication tokens, customer personal info, or booking data
 */

const CACHE_NAME = 'sportsalgo-admin-shell-v4';
const STATIC_ASSETS = [
  '/admin/',
  '/admin/index.html',
  '/admin/manifest.webmanifest',
  '/admin/icons/icon.svg',
  '/admin/icons/icon-192.png',
  '/admin/icons/icon-512.png',
  '/admin/favicon.ico',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
            return Promise.resolve(false);
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // 1. Only operate on GET requests within the /admin/ origin path
  if (
    url.origin !== self.location.origin ||
    !url.pathname.startsWith('/admin/') ||
    event.request.method !== 'GET' ||
    event.request.headers.has('Authorization')
  ) {
    return;
  }

  // 2. Never cache the service worker itself or manifest aggressively
  if (url.pathname === '/admin/sw.js') {
    return;
  }

  // 3. Network-first strategy for admin SPA navigation requests (HTML shell)
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() => {
        return caches.match('/admin/index.html') || caches.match('/admin/');
      })
    );
    return;
  }

  if (!/^\/admin\/(assets|icons)\//.test(url.pathname)) return;
  // 4. Stale-while-revalidate for /admin/ static assets only
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            networkResponse.type === 'basic'
          ) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache);
            });
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});
