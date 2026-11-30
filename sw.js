const CACHE = "afi-shell-v4";

const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./signal-engine.js",
  "./afi-market-bridge.js",
  "./icons/afi-192.svg",
  "./icons/afi-512.svg",
  "./icons/afi-maskable-512.svg"
];

// Install and cache AFI shell files
self.addEventListener("install", event => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(ASSETS);
      await self.skipWaiting();
    })()
  );
});

// Activate and clean up older afi-shell-* caches
self.addEventListener("activate", event => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();

      await Promise.all(
        keys
          .filter(key => key.startsWith("afi-shell-") && key !== CACHE)
          .map(key => caches.delete(key))
      );

      await self.clients.claim();
    })()
  );
});

// Serve fresh HTML when online with offline fallback; cache-first for static assets
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (event.request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(event.request);
          const cache = await caches.open(CACHE);
          cache.put("./index.html", networkResponse.clone());
          return networkResponse;
        } catch {
          return (
            (await caches.match(event.request)) ||
            (await caches.match("./index.html")) ||
            Response.error()
          );
        }
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cached = await caches.match(event.request);
      if (cached) return cached;

      try {
        const networkResponse = await fetch(event.request);
        if (networkResponse.ok && ASSETS.some(asset => url.pathname.endsWith(asset.replace(/^\.\//, "")))) {
          const cache = await caches.open(CACHE);
          cache.put(event.request, networkResponse.clone());
        }
        return networkResponse;
      } catch {
        return new Response("Offline", {
          status: 503,
          statusText: "Service Unavailable"
        });
      }
    })()
  );
});
