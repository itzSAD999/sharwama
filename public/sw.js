// Minimal service worker: makes the app installable and lets the menu
// open instantly / offline from cache. API calls always go to the network.
// Staff pages fall back to their last copy when there is no data.
const CACHE = "sharwa-v2";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  // Static build assets: cache first (they are content-hashed).
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/pwa-icon/")) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
            return res;
          }),
      ),
    );
    return;
  }

  // Staff pages: always fresh when there is data; with no data, the last copy
  // (so Record order still opens and can save orders with Z codes).
  if (req.mode === "navigate" && (url.pathname === "/v" || url.pathname.startsWith("/v/")) && url.pathname !== "/v/login") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !res.redirected) {
            const copy = res.clone(); // clone now, before the page reads the body
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("/v/new")).then((hit) => hit || Response.error())),
    );
    return;
  }

  // Menu pages: serve cached copy instantly, refresh in the background.
  if (req.mode === "navigate" && url.pathname.startsWith("/s/")) {
    e.respondWith(
      caches.open(CACHE).then(async (c) => {
        const hit = await c.match(req);
        const net = fetch(req)
          .then((res) => {
            if (res.ok) c.put(req, res.clone());
            return res;
          })
          .catch(() => hit);
        return hit || net;
      }),
    );
  }
});
