// PicDrop service worker. Registered as /sw.js?v=<build id>: every deploy is a new
// worker, which waits until the user taps "Tải lại" (see src/components/Pwa.tsx).
// Kill switch: build with NEXT_PUBLIC_SW_KILL=1 → this worker wipes caches and unregisters.
const params = new URL(self.location.href).searchParams;
const VERSION = params.get("v") || "dev";
const KILL = params.has("kill");

const SHELL = `shell-${VERSION}`; // app page, offline page, manifest, icons
const STATIC = `static-${VERSION}`; // hashed /_next/static files of this build
const API = "api"; // last image lists seen (network first)
const THUMBS = "thumbs"; // thumbnails (cache first)
const THUMB_MAX = 300;
const THUMB_TTL = 7 * 24 * 60 * 60 * 1000;
const SHELL_URLS = [
  "/",
  "/offline",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
];

self.addEventListener("install", (event) => {
  if (KILL) {
    self.skipWaiting();
    return;
  }
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL);
      await shell.addAll(SHELL_URLS);
      // The first page load happened before this worker existed: cache the JS/CSS it uses
      // now, so the app also opens offline right after the first visit.
      const html = await (await shell.match("/")).text();
      const assets = [
        ...new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) || []),
      ];
      const stat = await caches.open(STATIC);
      await Promise.all(assets.map((url) => stat.add(url).catch(() => {})));
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = KILL ? [] : [SHELL, STATIC, API, THUMBS];
      for (const key of await caches.keys())
        if (!keep.includes(key)) await caches.delete(key);
      if (KILL) {
        await self.registration.unregister();
        for (const client of await self.clients.matchAll({ type: "window" })) {
          client.navigate(client.url);
        }
        return;
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (KILL || req.method !== "GET" || url.origin !== self.location.origin)
    return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(req, STATIC));
  } else if (/^\/api\/images\/[^/]+\/thumb$/.test(url.pathname)) {
    event.respondWith(thumb(req));
  } else if (url.pathname === "/api/images") {
    event.respondWith(networkFirst(req, API));
  } else if (req.mode === "navigate") {
    event.respondWith(page(req));
  } else if (
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(cacheFirst(req, SHELL));
  }
  // Everything else (originals, downloads, zip, uploads) goes straight to the network.
});

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (e) {
    const hit = await cache.match(req);
    if (hit) return hit;
    throw e;
  }
}

async function page(req) {
  const shell = await caches.open(SHELL);
  try {
    const res = await fetch(req);
    if (res.ok && new URL(req.url).pathname === "/")
      shell.put("/", res.clone());
    return res;
  } catch {
    return (
      (await shell.match("/")) ||
      (await shell.match("/offline")) ||
      Response.error()
    );
  }
}

async function thumb(req) {
  const cache = await caches.open(THUMBS);
  const hit = await cache.match(req);
  if (
    hit &&
    Date.now() - Number(hit.headers.get("x-sw-cached-at") || 0) < THUMB_TTL
  )
    return hit;
  try {
    const res = await fetch(req);
    if (!res.ok) return res;
    const headers = new Headers(res.headers);
    headers.set("x-sw-cached-at", String(Date.now()));
    await cache.put(req, new Response(await res.clone().blob(), { headers }));
    trim(cache, THUMB_MAX);
    return res;
  } catch (e) {
    if (hit) return hit; // expired but offline: stale beats nothing
    throw e;
  }
}

async function trim(cache, max) {
  const keys = await cache.keys(); // insertion order: oldest first
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}
