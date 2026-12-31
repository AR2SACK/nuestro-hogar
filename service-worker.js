// Nuestro Hogar 2.5: assets locales para uso sin conexión.
const CACHE = 'nuestro-hogar-25-cache-v4';
const FILES = ['./','./index.html','./seguimiento.html','./cloud-config.js','./cloud-sync.js?v=2.5.3','./seguimiento.js?v=2.5.0','./manifest.webmanifest','./icons/endless-knot.svg','./icons/icon-192.png','./icons/icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  // Nunca almacenar URLs que incluyan tokens o parámetros de autenticación.
  const requestUrl = new URL(event.request.url);
  if (['code','access_token','refresh_token','error','error_code','token_hash'].some(key => requestUrl.searchParams.has(key))) {
    event.respondWith(fetch(event.request));
    return;
  }
  event.respondWith(fetch(event.request).then(response => {
    if (response.ok && requestUrl.origin === self.location.origin) {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(event.request, copy));
    }
    return response;
  }).catch(() => caches.match(event.request)));
});
