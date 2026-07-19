/* MacroPilot service worker — offline-first app shell.
   Bump CACHE_VERSION whenever any shipped file changes. */
const CACHE_VERSION = 'macropilot-v1.0.6';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/app.css',
  './js/db.js',
  './js/starter-foods.js',
  './js/calc.js',
  './js/parser.js',
  './js/charts.js',
  './js/app.js',
  './js/sync.js',
  './js/ai.js',
  './js/vendor/zxing.min.js',
  './js/views.js',
  './js/views2.js',
  './js/boot.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;

  // Never cache third-party API calls (e.g. Open Food Facts); the app caches
  // chosen foods in IndexedDB itself.
  if (url.origin !== self.location.origin) {
    return; // default network behavior
  }

  // Navigations: cache-first with network fallback so the app opens offline.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => cached || fetch(event.request))
    );
    return;
  }

  event.respondWith(
    // ignoreSearch lets ?v= cache-busting query strings hit the precached files
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((resp) => {
        if (resp && resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy));
        }
        return resp;
      });
    })
  );
});

// Allow the app (diagnostics screen) to clear caches without touching IndexedDB.
self.addEventListener('message', (event) => {
  if (event.data === 'clear-caches') {
    caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))));
  }
});
