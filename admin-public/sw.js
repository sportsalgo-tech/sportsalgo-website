/**
 * SportsAlgo Admin PWA — Service Worker (Strictly scoped to /admin/)
 * Architectural Scope:
 * - Offline Application Shell Caching strictly under /admin/
 * - Never intercepts public website routes (/ , /book , /services , /_blob/*)
 * - Strict Network-Only bypass for /api/*, /__/auth/*, Authorization requests, and external URLs
 * - Never caches authentication tokens, customer personal info, or booking data
 */

const CACHE_NAME = 'sportsalgo-admin-shell-v5';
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

function sanitizeAdminUrl(raw) {
  if (typeof raw !== 'string') return '/admin/bookings';
  try {
    const parsed = new URL(raw, self.location.origin);
    if (parsed.origin !== self.location.origin || !parsed.pathname.startsWith('/admin/')) {
      return '/admin/bookings';
    }
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return '/admin/bookings';
  }
}

self.addEventListener('push', (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json() || {};
    } catch {
      try {
        data = { body: String(event.data.text() || '').slice(0, 160) };
      } catch {
        data = {};
      }
    }
  }

  const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim().slice(0, 80) : 'New Booking Request';
  const body =
    typeof data.body === 'string' && data.body.trim()
      ? data.body.trim().slice(0, 180)
      : 'A new SportsAlgo booking requires your review.';
  const targetUrl = sanitizeAdminUrl(data.url);
  const tag =
    typeof data.tag === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(data.tag)
      ? data.tag
      : 'sa-booking-alert';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/admin/icons/icon-192.png',
      badge: '/admin/icons/icon-192.png',
      tag,
      renotify: true,
      data: { url: targetUrl },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = sanitizeAdminUrl(event.notification?.data?.url);
  const targetUrl = new URL(targetPath, self.location.origin).toString();

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin + '/admin')) {
          return client.focus().then((focused) => {
            if (focused && 'navigate' in focused) {
              return focused.navigate(targetUrl).catch(() => focused);
            }
            return focused;
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
