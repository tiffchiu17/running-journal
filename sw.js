// App files: newest version when online, saved copy when not. Map tiles: saved copy first.
const APP = 'rj-app-5', MAP = 'rj-map-1', KEEP = 600;
const FILES = ['/', '/styles.css', '/manifest.webmanifest', '/icons/icon-192.png', '/fonts/grandstander-latin-wght-normal.woff2', '/vendor/maplibre-gl.js', '/vendor/maplibre-gl.css', ...['app', 'geo', 'db', 'ui', 'map', 'run', 'music', 'past', 'sync'].map((f) => `/js/${f}.js`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(APP).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('rj-') && n !== APP && n !== MAP).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
async function app(req) {
  const c = await caches.open(APP), old = await c.match(req, { ignoreSearch: true });
  const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; });
  if (!old) return net;
  net.catch(() => {});
  return Promise.race([net.catch(() => old), new Promise((ok) => setTimeout(ok, 2500, old))]);
}
async function tile(e) {
  const c = await caches.open(MAP), old = await c.match(e.request); if (old) return old;
  const r = await fetch(e.request);
  if (r.ok) { const copy = r.clone(); e.waitUntil(c.put(e.request, copy).then(async () => { const k = await c.keys(); if (k.length > KEEP) await Promise.all(k.slice(0, k.length - KEEP).map((x) => c.delete(x))); }).catch(() => {})); }
  return r;
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.pathname.startsWith('/api/')) return;
  if (u.origin === location.origin) e.respondWith(app(e.request));
  else if (u.hostname === 'tiles.openfreemap.org' && u.pathname.endsWith('.pbf')) e.respondWith(tile(e));
});
