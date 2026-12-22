/* Díky tomuhle souboru apka funguje i bez internetu. */
const CACHE = 'faktury-1';
const SOUBORY = ['./', 'index.html', 'style.css', 'platba.js', 'faktura.js', 'app.js', 'manifest.webmanifest',
  'ikona-192.png', 'ikona-512.png', 'lib/pisma.js', 'lib/qrcode.js', 'lib/pdf-lib.min.js', 'lib/fontkit.umd.min.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SOUBORY)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(k => Promise.all(k.filter(n => n.startsWith('faktury-') && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});
/* Nejdřív zkusí novou verzi z internetu (max. 3 s), jinak použije uloženou. */
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const ulozene = await cache.match(e.request, { ignoreSearch: true });
    if (ulozene && e.request.url.includes('/lib/')) return ulozene;
    const sit = fetch(e.request, { cache: 'no-cache' }).then(r => {
      if (r.ok) cache.put(e.request, r.clone());
      return r;
    });
    if (!ulozene) return sit;
    const limit = new Promise(ok => setTimeout(() => ok(ulozene), 3000));
    return Promise.race([sit.then(r => r.ok ? r : ulozene).catch(() => ulozene), limit]);
  })());
});
