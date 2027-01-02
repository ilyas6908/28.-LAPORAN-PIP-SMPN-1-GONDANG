const CACHE_NAME = 'simpip-smpn1-v1.18.0';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './version.json',
  './src/styles.css',
  './src/mitra-showcase.css',
  './src/seed-data.js',
  './src/db.js',
  './src/importer.js',
  './src/templates.js',
  './src/exporters.js',
  './src/widgets.js',
  './src/app.js',
  './src/mitra-showcase.js',
  './src/update-notifier.js',
  './gas-receiver/Code.gs',
  './vendor/xlsx.full.min.js',
  './vendor/docx.umd.js',
  './vendor/jspdf.umd.min.js',
  './vendor/html2canvas.min.js',
  './vendor/jszip.min.js',
  './assets/img/logo-mojokerto.png',
  './assets/img/logo-smpn1.png',
  './assets/img/logos/kab-mojokerto.png',
  './assets/img/logos/dies-natalis-44.png',
  './assets/img/logos/smpn1-gondang.png',
  './assets/img/banner-pemanfaatan.png',
  './assets/img/stempel-ttd.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Always check latest version metadata from network first
  if (url.pathname.endsWith('version.json')) {
    event.respondWith(
      fetch(new Request(event.request, { cache: 'no-store' }))
        .catch(() => caches.match('./version.json'))
    );
    return;
  }

  // Navigation & app shell: network-first with cache fallback so updates apply immediately
  if (
    event.request.mode === 'navigate' ||
    url.pathname.endsWith('.html') ||
    url.pathname.includes('/src/')
  ) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(event.request).then((c) => c || caches.match('./index.html')))
    );
    return;
  }

  // Static vendor & media: cache-first
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      });
    })
  );
});
