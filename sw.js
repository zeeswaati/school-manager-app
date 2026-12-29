const CACHE_NAME = 'school-manager-v36';
const FB_CACHE = 'fb-sdk';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './utils.js',
  './cloud-sync.js',
  './app.js',
  './auth.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== FB_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Cache Firebase SDK modules so offline login persistence continues to work
  if (url.href.startsWith('https://www.gstatic.com/firebasejs/')) {
    event.respondWith(
      caches.open(FB_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      })
    );
    return;
  }

  // Let other external API / Firestore calls always hit the network
  if (url.origin !== self.location.origin) {
    return;
  }

  // Stale-while-revalidate for local app assets with safe offline fallback
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached || (req.mode === 'navigate'
          ? caches.match('./index.html')
          : new Response('Offline', { status: 503, statusText: 'Offline' })));

      return cached || fetchPromise;
    })
  );
});
