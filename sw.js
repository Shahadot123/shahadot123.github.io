/* My Diary PWA service worker.
   Cache only the app shell and safe static dependencies. Firebase data/auth requests
   remain online services; Firestore's own persistence handles its supported offline data. */
const CACHE_NAME = 'my-diary-shell-v4';
const SCOPE_URL = new URL(self.registration.scope);
const CORE_FILES = [
  './',
  './index.html',
  './style.css?v=4',
  './purify.js?v=4',
  './app.js?v=4',
  './extras.js?v=4',
  './more.js?v=4',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];
const LIBRARY_HOSTS = new Set([
  'www.gstatic.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'cdn.jsdelivr.net'
]);
const withinScope = url => url.origin === SCOPE_URL.origin && url.pathname.startsWith(SCOPE_URL.pathname);
const navigationKey = new Request(new URL('./', SCOPE_URL), { method: 'GET' });

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const requests = CORE_FILES.map(path => new Request(new URL(path, SCOPE_URL), { cache: 'reload' }));
    // Fail installation if a required local app file is missing: a partial shell is not useful offline.
    await cache.addAll(requests);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('my-diary-shell-') && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const localAppRequest = withinScope(url) && !url.pathname.includes('/__/');
  const externalLibraryRequest = LIBRARY_HOSTS.has(url.hostname);
  if (!localAppRequest && !externalLibraryRequest) return;

  // Third-party static libraries and fonts: cache-first, with network fallback.
  if (externalLibraryRequest) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok || response.type === 'opaque') {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        return cached || Response.error();
      }
    })());
    return;
  }

  // App navigation: prefer fresh HTML, but never leave the user with a blank offline page.
  // Static app assets use network-first too, so deployments update without a manual cache clear.
  event.respondWith((async () => {
    const key = request.mode === 'navigate' ? navigationKey : request;
    const cached = await caches.match(key);
    try {
      const network = fetch(request).then(async response => {
        if (response.ok && response.type !== 'opaque') {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(key, response.clone());
        }
        return response;
      });
      event.waitUntil(network.catch(() => {}));
      const timeout = new Promise(resolve => setTimeout(() => resolve(null), 3500));
      const response = await Promise.race([network, timeout]);
      if (response) return response;
      return cached || await network;
    } catch (error) {
      return cached || (request.mode === 'navigate' ? await caches.match(navigationKey) : null) || Response.error();
    }
  })());
});
