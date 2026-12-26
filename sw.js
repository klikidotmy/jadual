const CACHE = 'jadual-v6';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'corak.svg', 'icons/jadual-v2-192.png', 'icons/jadual-v2-touch-180.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('jadual-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // data disimpan oleh app sendiri
  e.respondWith(fetch(e.request.mode === 'navigate' ? u.href : e.request, { cache: 'no-cache' }).then((r) => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((h) => h || caches.match('index.html'))));
});
