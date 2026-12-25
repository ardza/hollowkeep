// Mashup Mayhem service worker: network first, cache fallback, so updates arrive when online and it still plays offline.
const CACHE = 'mashup-surv-v10';
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'js/chars_a.js', 'js/chars_b.js', 'js/cards.js', 'js/charart.js', 'js/worldart.js', 'js/weapons.js', 'js/arsenal.js', 'js/survivor.js', 'js/meta.js', 'js/runui.js', 'js/screens.js', 'js/ui.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then(m => m || caches.match('index.html'))));
});
