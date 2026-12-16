// MYSELF service worker: the app's files come from the phone, so it opens at once, even offline.
// Each version is saved whole when it installs (fresh from the website, never an older copy), so the files
// always belong together. Bump VERSION (and VERSION in app.js) when any file changes.
// Google sign-in and Google Drive always go to the network.
// GymBro, Glosor and the Savings Tracker live on the same website, so only MYSELF's own caches are touched.
const VERSION = '2.8';
const PREFIX = 'myself-';
const CACHE = `${PREFIX}${VERSION}`;
const FILES = [
  './', 'index.html', 'styles.css', 'app.js', 'drive.js', 'lock.js', 'claude.js', 'config.js', 'manifest.webmanifest',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon.svg', 'icons/favicon-32.png'
];

self.addEventListener('install', (event) => {
  // all or nothing, and "reload": straight from the website, not the browser's 10-minute copies
  event.waitUntil(caches.open(CACHE)
    .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // only MYSELF's own files (the other apps on the website have their own helpers)
  const base = new URL('./', self.location).pathname;
  if (!url.pathname.startsWith(base)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request, { ignoreSearch: true });
    if (hit) return hit;
    try {
      return await fetch(request);
    } catch (err) {
      if (request.mode === 'navigate') return (await cache.match('./')) || (await cache.match('index.html')) || Response.error();
      return Response.error();
    }
  })());
});
