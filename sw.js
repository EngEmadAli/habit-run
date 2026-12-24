/* Keeps Habit run opening without a connection. The newest version wins when there is one. */
const CACHE = 'habit-run-v1';
const SHELL = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-mask.png', 'icon-180.png'];
const FONT = 'https://fonts.googleapis.com/css2?family=Rubik:wght@400;500;600;700&display=swap';

async function fonts(cache) {
  try {
    const css = await fetch(FONT);
    if (!css.ok) return;
    await cache.put(FONT, css.clone());
    const files = [...new Set((await css.text()).match(/https:\/\/fonts\.gstatic\.com\/[^)'"]+/g) || [])];
    await Promise.all(files.map(f => cache.add(f).catch(() => {})));
  } catch {}
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL.map(u => new Request(u, { cache: 'no-cache' })));
    await fonts(cache);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('habit-run-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req.url, { ignoreVary: true }).then(r => r || fetch(req)));
    return;
  }
  if (url.origin !== location.origin) return;
  const page = req.mode === 'navigate';
  const key = page ? './' : req.url;
  const fresh = (async () => {
    const res = await fetch(req.url, { cache: 'no-cache' });
    if (res.ok) await (await caches.open(CACHE)).put(key, res.clone());
    return res;
  })();
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith((async () => {
    const saved = await caches.match(key, { ignoreVary: true });
    if (!saved) return fresh;
    /* a weak signal should not leave the app hanging */
    const wait = new Promise(r => setTimeout(r, 3000, saved));
    return Promise.race([fresh.then(r => r.ok ? r : saved, () => saved), wait]);
  })());
});
