/* Theory service worker: after the first visit everything works without a connection. */
const VER = '12';
const SHELL = 'theory-app-' + VER;
const PICS = 'theory-pictures-1'; // stays from version to version, so pictures are only ever downloaded once
const v = (f) => f + '?v=' + VER;
const FILES = [
  'index.html', 'manifest.webmanifest', ...['styles.css', 'engine.js', 'shaders.js', 'leds.js', 'world.js', 'sound.js', 'rigs.js', 'app.js', 'data/bank.json', 'data/learn.json'].map(v),
  'fonts/flex-latin.woff2', 'fonts/flex-greek.woff2',
  'data/car.bin', 'data/stars.bin', 'data/plants.webp', 'data/cuts.json', 'data/atlas.webp', 'data/props.bin', 'data/still-road.webp', 'data/still-tunnel.webp',
  'icons/icon-192.png?v=2', 'icons/apple-touch-icon.png?v=2'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== SHELL && k !== PICS) await caches.delete(k);
    await self.clients.claim(); for (const c of await self.clients.matchAll()) c.postMessage({ ver: VER });
  })());
});

/* The page asks for this once it is up and running, so the pictures never slow down the first screen.
   Photos live in img/, cut-out signs in signs/. Anything the app no longer uses is cleared out. */
let filling = false;
async function fill() {
  if (filling) return; filling = true;
  try {
    const shell = await caches.open(SHELL), cache = await caches.open(PICS), res = await shell.match(v('data/learn.json'));
    if (res) {
      const root = new URL('./', self.location).pathname, want = Object.entries((await res.json()).pics).map(([n, p]) => root + (p[2] === 1 ? 'img/' : 'signs/') + n + '.webp'), need = new Set(want);
      for (const r of await cache.keys()) { const path = new URL(r.url).pathname; if (need.has(path)) need.delete(path); else await cache.delete(r); }
      const list = [...need]; for (let i = 0; i < list.length; i += 6) await Promise.all(list.slice(i, i + 6).map((n) => cache.add(n).catch(() => {})));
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
  else event.respondWith(file(req, /\/(img|signs)\//.test(url.pathname) ? PICS : SHELL));
});
