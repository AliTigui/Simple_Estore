const CACHE = 'mt-luxe-shell-v8';
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(['/', '/icon-192.png', '/brand/mt-luxe-monogram.png', '/brand/mt-luxe-logo.png'])));
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => /^(mt-luxe-shell-|epure-shell-)/.test(key) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (/^\/(?:api|media|django-admin|django-static|healthz)(?:\/|$)/.test(url.pathname)) return;
  const navigation = event.request.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/boutique' || url.pathname.startsWith('/produit/'));
  const asset = url.pathname.startsWith('/assets/') || url.pathname.startsWith('/brand/') || /^\/icon-\d+\.png$/.test(url.pathname);
  if (!navigation && !asset) return;
  event.respondWith(fetch(event.request).then(response => {
    if (response.ok && (!navigation || response.headers.get('Content-Type')?.includes('text/html'))) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(async cache => {
        await cache.put(navigation ? '/' : event.request, copy);
        const keys = (await cache.keys()).filter(key => new URL(key.url).pathname !== '/');
        for (const key of keys.slice(0, Math.max(0, keys.length - 59))) await cache.delete(key);
      }));
    }
    return response;
  }).catch(async () => (await caches.match(event.request)) || (event.request.mode === 'navigate' ? await caches.match('/') : Response.error())));
});
