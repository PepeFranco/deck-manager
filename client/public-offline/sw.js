// Service worker for the offline build (GitHub Pages). It makes the app open
// with no connection:
//  - the page and its scripts/styles are served from cache and refreshed in
//    the background;
//  - card images come from the "card-images" cache that the Offline data
//    screen fills (src/offline/sync.js);
//  - data/ (the published decks/collection) is never cached here; the app
//    stores it in IndexedDB.

const SHELL_CACHE = "shell-v1";
const IMAGE_CACHE = "card-images";
const SCOPE = new URL(self.registration.scope).pathname;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isFont = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";

  if (url.origin !== self.location.origin) {
    if (isFont) event.respondWith(staleWhileRevalidate(event, req));
    return;
  }
  if (!url.pathname.startsWith(SCOPE)) return;
  const rel = url.pathname.slice(SCOPE.length);

  if (rel.startsWith("data/")) return;
  if (rel.startsWith("images/")) {
    event.respondWith(cacheFirst(IMAGE_CACHE, url.origin + url.pathname));
    return;
  }
  if (req.mode === "navigate" || rel === "" || rel === "index.html") {
    event.respondWith(appPage(event));
    return;
  }
  event.respondWith(staleWhileRevalidate(event, req));
});

async function cacheFirst(cacheName, key) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(key);
  if (hit) return hit;
  try {
    const res = await fetch(key);
    if (res.ok) cache.put(key, res.clone());
    return res;
  } catch {
    return new Response(null, { status: 404 });
  }
}

async function staleWhileRevalidate(event, req) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(req);
  const network = fetch(req)
    .then((res) => {
      if (res.ok || res.type === "opaque") cache.put(req, res.clone());
      return res;
    })
    .catch(() => null);
  if (hit) {
    event.waitUntil(network);
    return hit;
  }
  return (await network) || new Response("Offline", { status: 503 });
}

// Serves the cached page right away. A fresh copy is stored only after every
// script and stylesheet it references is cached, so losing signal mid-update
// can never leave a page pointing at files this phone doesn't have.
async function appPage(event) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(SCOPE);

  const update = (async () => {
    const res = await fetch(SCOPE, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.clone().text();
    const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
      .map((m) => new URL(m[1], self.location.origin + SCOPE))
      .filter((u) => u.origin === self.location.origin && u.pathname.startsWith(`${SCOPE}assets/`));
    await Promise.all(assets.map(async (u) => {
      if (await cache.match(u.href)) return;
      const r = await fetch(u.href);
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${u.pathname}`);
      await cache.put(u.href, r);
    }));
    await cache.put(SCOPE, res);
  })();

  if (hit) {
    event.waitUntil(update.catch(() => {}));
    return hit;
  }
  try {
    await update;
    return await cache.match(SCOPE);
  } catch {
    return new Response("This app hasn't been opened online yet.", { status: 503 });
  }
}
