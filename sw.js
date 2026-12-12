// MYSELF service worker: keeps the app working offline.
// Bump CACHE when any file changes so phones pick up the new version.
const CACHE = 'myself-v1';
const FILES = [
  './',
  './index.html',
  './styles.css?v=1',
  './app.js?v=1',
  './manifest.webmanifest',
  './apps-script/Code.gs',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/favicon.svg',
  './icons/favicon-32.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Same-site files: answer from the cache at once and refresh it in the background.
// Requests to Google (your Drive sync) are never cached.
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;

  const fresh = fetch(request).then(async (response) => {
    if (response && response.ok && response.type === 'basic') {
      const cache = await caches.open(CACHE);
      await cache.put(request, response.clone());
    }
    return response;
  });

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = (await cache.match(request)) || (request.mode === 'navigate' ? await cache.match('./') : undefined);
    if (cached) {
      event.waitUntil(fresh.catch(() => {}));
      return cached;
    }
    try {
      return await fresh;
    } catch (err) {
      return Response.error();
    }
  })());
});
