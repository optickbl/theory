/* Theory service worker: after the first visit everything works without a connection. */
const VER = '10';
const SHELL = 'theory-app-' + VER;
const PICS = 'theory-pictures-1'; // kept from version to version, raise it only when pictures change
const FILES = [
  'index.html', 'styles.css?v=' + VER, 'engine.js?v=' + VER, 'app.js?v=' + VER, 'data/bank.json?v=' + VER, 'data/learn.json?v=' + VER, 'manifest.webmanifest',
  'fonts/sofia-sans-latin.woff2', 'fonts/sofia-sans-latin-ext.woff2', 'fonts/sofia-sans-greek.woff2',
  'icons/icon-192.png?v=1', 'icons/apple-touch-icon.png?v=1'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== SHELL && k !== PICS) await caches.delete(k);
    await self.clients.claim();
  })());
});

/* The page asks for this once it is up and running, so the pictures never slow down the first screen. */
let filling = false;
async function fill() {
  if (filling) return; filling = true;
  try {
    const shell = await caches.open(SHELL), cache = await caches.open(PICS);
    const res = await shell.match('data/learn.json?v=' + VER);
    const names = res ? Object.keys((await res.json()).pics) : [];
    const have = new Set((await cache.keys()).map((r) => new URL(r.url).pathname.split('/').pop()));
    const want = names.map((n) => n + '.webp').filter((n) => !have.has(n));
    for (let i = 0; i < want.length; i += 6) {
      await Promise.all(want.slice(i, i + 6).map((n) => cache.add('img/' + n).catch(() => {})));
    }
  } catch (_) {}
  filling = false;
}
self.addEventListener('message', (event) => { if (event.data === 'pictures') event.waitUntil(fill()); });

const later = (ms) => new Promise((ok) => setTimeout(ok, ms));

/* Pages: the newest version if the network answers quickly, otherwise the saved one, so a weak signal never means a blank screen. */
async function page(request) {
  const cache = await caches.open(SHELL), saved = await cache.match('index.html');
  const fresh = fetch(request.url.split('#')[0], { cache: 'no-store', credentials: 'same-origin' }).then(async (res) => {
    if (res.ok) await cache.put('index.html', res.clone());
    return res;
  });
  if (!saved) return fresh;
  fresh.catch(() => {});
  const res = await Promise.race([fresh.catch(() => null), later(2500).then(() => null)]);
  return res && res.ok ? res : saved;
}
async function file(request, name) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) { const copy = res.clone(); const c = await caches.open(name); c.put(request, copy); }
  return res;
}
self.addEventListener('fetch', (event) => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') event.respondWith(page(req));
  else event.respondWith(file(req, url.pathname.includes('/img/') ? PICS : SHELL));
});
