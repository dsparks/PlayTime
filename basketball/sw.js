/* PlayTime Hoops — service worker.
 *
 * A gym is a concrete box with no signal, and this is a web page. The
 * point of this file is that the page opens anyway.
 *
 * How an update reaches an installed app:
 *
 *   index.html   arrives on its own, next launch with signal. The page is
 *                fetched network-first and re-cached on the way past, so
 *                no version bump is needed for app changes.
 *   sw.js        the browser checks it on launch (registered with
 *                updateViaCache:'none'); skipWaiting + claim mean the new
 *                worker takes over without closing every tab.
 *   icons, etc.  served cache-first and refreshed in the background, so a
 *                change lands the launch AFTER the one that fetched it.
 *                BUMP VERSION to make that immediate.
 *
 * The old cache is deleted on activate, so there is never more than one
 * generation on the phone.
 */
const VERSION = 'hoops-v1';

/* Everything needed to open the app with the aeroplane mode on. */
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

/* The only other places worth keeping a copy of. Anything else is left
   to the network, so the cache cannot quietly fill up with strangers. */
const CACHEABLE_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // one miss must not fail the whole install, or the app never caches
    await Promise.all(SHELL.map(url =>
      cache.add(new Request(url, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

/* Give the network a moment, then stop waiting for it. */
function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (err) => { clearTimeout(timer); reject(err); }
    );
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  const mine = url.origin === self.location.origin;
  if (!mine && CACHEABLE_HOSTS.indexOf(url.hostname) < 0) return;

  /* The page itself: ask the network first so an update actually lands,
     but never leave a coach staring at a blank screen because the gym
     has one bar. Two and a half seconds, then the cached copy. */
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(VERSION);
      try {
        /* Deliberately not fetch(req): that would go through the browser's
           own HTTP cache, and GitHub Pages serves this page with a ten
           minute max-age. An update would then take ten minutes to be
           visible even on good signal, and we would cache the stale copy
           on the way past. 'reload' asks the server every time. */
        const fresh = await withTimeout(
          fetch(req.url, { cache: 'reload', credentials: 'same-origin' }), 2500);
        if (fresh && fresh.ok) {
          cache.put('./index.html', fresh.clone());
          return fresh;
        }
        throw new Error('bad response');
      } catch (e) {
        const hit = await cache.match('./index.html') || await cache.match('./');
        return hit || Response.error();
      }
    })());
    return;
  }

  /* Everything else — our own assets, and the typeface — comes straight
     from the cache and is refreshed quietly behind your back. */
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req);
    const net = fetch(req).then((res) => {
      // an opaque response is a cross-origin font; worth keeping even
      // though we are not allowed to look inside it
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    return hit || (await net) || Response.error();
  })());
});
