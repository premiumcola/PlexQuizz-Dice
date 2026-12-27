// Minimal PWA service worker: precache the app shell, network-first for navigations,
// cache-first for static assets. The API and foreign media are never touched.
const CACHE = 'plexdice-v101';
// The only foreign hosts worth keeping offline. Everything else cross-origin (the iTunes
// previews above all) bypasses the worker: a cached full response can't answer the Range
// requests iOS needs to play audio.
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Only genuine assets may be cached. Flask answers an unknown path with index.html and status
// 200, so a missing hashed bundle would otherwise be stored as HTML under its .js URL for good.
function cacheable(res) {
  if (res.type === 'opaque') return true; // font stylesheet, fetched without CORS
  return res.status === 200 && !(res.headers.get('Content-Type') || '').includes('text/html');
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin && !FONT_HOSTS.includes(url.hostname)) return;
  if (url.pathname.startsWith('/api/')) return;

  // Navigations: fresh HTML when online, cached shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/index.html')));
    return;
  }

  // Static assets: cache-first, populate the cache on first use.
  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request).then((res) => {
      if (cacheable(res)) {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {}));
      }
      return res;
    })),
  );
});
