// Keeps the app and the map pictures already seen on the phone, so it opens with no signal.
const V = 'app-6', TILES = 'tiles-1', MAX = 3000;
const APP = ['./', 'index.html', 'app.css', 'geo.js', 'lang.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'lib/leaflet.js', 'lib/leaflet.css', 'lib/kp-khmer-400.woff2', 'lib/kp-khmer-600.woff2', 'lib/kp-latin-400.woff2', 'lib/kp-latin-600.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(APP.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('app-') && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
let n = 0;
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (/arcgisonline\.com$|openstreetmap\.org$/.test(u.hostname)) return e.respondWith((async () => {
    const c = await caches.open(TILES), h = await c.match(e.request.url); if (h) return h;
    const r = await fetch(e.request); if (r.ok && r.type === 'cors') { const copy = r.clone(); e.waitUntil(c.put(e.request.url, copy).then(async () => { if (++n % 100 === 0) { const k = await c.keys(); await Promise.all(k.slice(0, Math.max(0, k.length - MAX)).map(x => c.delete(x))); } }).catch(() => {})); } return r;
  })());
  if (u.origin === location.origin) e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(h => h || fetch(e.request)));
});
