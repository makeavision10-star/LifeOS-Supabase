const CACHE = 'lifeos-sync-v9';
const ASSETS = [
  './',
  './index.html',
  './horizon.webp',
  './app.js',
  './sync.js',
  './motion.css',
  './manifest.webmanifest',
  './icon.svg',
];
self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('lifeos-') && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener('fetch', (e) => {
  if (e.request.method === 'GET' && new URL(e.request.url).origin === self.location.origin)
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
