// Seaside Groceries service worker: the whole game is cached on the first visit, so it opens offline
// and later visits load from the device instead of the network.
// The PRECACHE block is written by `npm run sw` (scripts/precache.mjs). A unit test fails when it
// is out of date, so run `npm run sw` after changing any file in public/.
// BEGIN PRECACHE
const VERSION = '0f9e02b02cc9';
const FILES = [
  '/analytics.js',
  '/art/kingtide/book1-cover.webp',
  '/art/kingtide/tee-print.webp',
  '/art/market-portrait.webp',
  '/art/market.webp',
  '/assets/characters/bob.glb',
  '/assets/characters/fluffy.glb',
  '/assets/characters/grandpa.glb',
  '/assets/characters/spiky.glb',
  '/assets/characters/sundress.glb',
  '/assets/characters/twintails.glb',
  '/assets/characters/worker-female.glb',
  '/assets/characters/worker-male.glb',
  '/assets/decor/Textures/anime.png',
  '/assets/decor/book-set.glb',
  '/assets/decor/cactus-small-a.glb',
  '/assets/decor/crate-carrots.glb',
  '/assets/decor/crate-lettuce.glb',
  '/assets/decor/crate-onions.glb',
  '/assets/decor/crate-potatoes.glb',
  '/assets/decor/crate-tomatoes.glb',
  '/assets/decor/crate.glb',
  '/assets/decor/jar-a-medium.glb',
  '/assets/decor/jar-b-small.glb',
  '/assets/decor/palm.glb',
  '/assets/decor/pictureframe-large-a.glb',
  '/assets/decor/pictureframe-medium.glb',
  '/assets/decor/pictureframe-small-a.glb',
  '/assets/decor/shelf-a-small.glb',
  '/assets/fixtures/Textures/anime.png',
  '/assets/fixtures/cash-register.glb',
  '/assets/fixtures/display-fruit.glb',
  '/assets/fixtures/display-shells.glb',
  '/assets/fixtures/freezer.glb',
  '/assets/fixtures/shelf-boxes.glb',
  '/assets/fixtures/shopping-basket.glb',
  '/assets/manifest.json',
  '/assets/products/Textures/anime.png',
  '/assets/products/apple.glb',
  '/assets/products/banana.glb',
  '/assets/products/can-open.glb',
  '/assets/products/carrot.glb',
  '/assets/products/carton.glb',
  '/assets/products/cheese.glb',
  '/assets/products/coconut-half.glb',
  '/assets/products/cookie-chocolate.glb',
  '/assets/products/croissant.glb',
  '/assets/products/cupcake.glb',
  '/assets/products/donut-sprinkles.glb',
  '/assets/products/egg.glb',
  '/assets/products/fish.glb',
  '/assets/products/honey.glb',
  '/assets/products/ice-cream-cup.glb',
  '/assets/products/lemon.glb',
  '/assets/products/loaf-round.glb',
  '/assets/products/loaf.glb',
  '/assets/products/mussel-open.glb',
  '/assets/products/pineapple.glb',
  '/assets/products/soda-can.glb',
  '/assets/products/strawberry.glb',
  '/assets/products/tomato.glb',
  '/assets/products/watermelon.glb',
  '/fonts/lilita-one.woff2',
  '/fonts/nunito.woff2',
  '/game.css',
  '/game.html',
  '/game.js',
  '/home.css',
  '/home.js',
  '/icons/icon-180.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/index.html',
  '/manifest.webmanifest',
  '/pelly.css',
  '/render/assets.js',
  '/render/decor.js',
  '/render/fast.js',
  '/render/kit.js',
  '/render/look.js',
  '/render/manifest.js',
  '/render/motion.js',
  '/render/outside.js',
  '/render/paint.js',
  '/render/people.js',
  '/render/quality.js',
  '/render/scenery.js',
  '/render/shell.js',
  '/render/sky.js',
  '/settings.css',
  '/settings.js',
  '/shop-file.js',
  '/sim/catalog.js',
  '/sim/clock.js',
  '/sim/commands.js',
  '/sim/commands/breaks.js',
  '/sim/commands/build.js',
  '/sim/commands/checkout.js',
  '/sim/commands/day.js',
  '/sim/commands/guide.js',
  '/sim/commands/restock.js',
  '/sim/commands/shared.js',
  '/sim/commands/shoppers.js',
  '/sim/commands/workers.js',
  '/sim/economy.js',
  '/sim/guide.js',
  '/sim/index.js',
  '/sim/layout.js',
  '/sim/nav.js',
  '/sim/practice.js',
  '/sim/reputation.js',
  '/sim/rest.js',
  '/sim/rng.js',
  '/sim/save.js',
  '/sim/staff.js',
  '/sim/stamps.js',
  '/sim/state.js',
  '/sim/stock.js',
  '/sim/supply.js',
  '/ui/build-mode.js',
  '/ui/day-end.js',
  '/ui/dom.js',
  '/ui/orders.js',
  '/ui/pelly-art.js',
  '/ui/pelly.js',
  '/ui/staff-room.js',
  '/ui/stamps.js',
  '/vendor/babylonjs-7.54.3/babylon.js',
  '/vendor/babylonjs-7.54.3/babylonjs.loaders.min.js',
  '/whats-new.js',
];
// END PRECACHE
const CACHE = 'seaside-' + VERSION;
// Pages are also stored under their pretty URLs (Cloudflare serves /game.html as /game).
const ALIASES = { '/index.html': ['/'], '/game.html': ['/game'] };

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(FILES.map(async path => {
      // 'no-cache' asks the server whether the file changed (a quick 304 when the browser already has it).
      const res = await fetch(path, { cache: 'no-cache' });
      if (!res.ok) throw new Error('could not cache ' + path + ' (' + res.status + ')');
      // A fresh response without the redirect flag (a redirected one cannot answer a page request)
      // and with only its type (the body is already decompressed).
      const body = await res.arrayBuffer();
      const headers = { 'Content-Type': res.headers.get('Content-Type') || 'application/octet-stream' };
      for (const key of [path, ...(ALIASES[path] || [])]) await cache.put(key, new Response(body, { headers }));
    }));
    // A new version takes over straight away, but only once every one of its files is cached.
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('seaside-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Cached files answer whatever the query (pages read ?seed= or ?guide= themselves).
    const hit = await cache.match(url.pathname, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(req); } catch (err) {
      // Offline and not cached: send pages to the home page, which is.
      const home = req.mode === 'navigate' && await cache.match('/');
      if (home) return home;
      throw err;
    }
  })());
});
