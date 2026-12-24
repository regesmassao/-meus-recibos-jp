/* Meus Recibos JP — service worker: network-first, offline fallback */
const CACHE = 'recibos-jp-v1-35-1';
const SHELL = [
  './',
  './index.html',
  './app.js',
  './gate.js',
  './styles.css',
  './manifest.webmanifest',
  './futuro.js',
  './IMG_6760.png',
  './IMG_6759.png',
  './IMG_6758.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {/* rede/resposta falhou: segue com o que já está na tela */});
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});
