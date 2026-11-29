const CACHE_NAME = "umemo-20261129030112";
// Read-ahead cache of card images/audio, filled by the page (src/ui/media.js)
// and kept across app updates.
const MEDIA_CACHE = "umemo-media";
const APP_ASSETS = [
  "./",
  "./index.html",
  "./app.js",
  "./style.css",
  "./favicon.svg",
  "./privacy.html",
  "./terms.html"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter((n) => n.startsWith("umemo-") && n !== CACHE_NAME && n !== MEDIA_CACHE)
          .map((n) => caches.delete(n))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  // Only cache same-origin GETs (app assets); everything else goes straight
  // to the network.
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) {
    // Card media: from the read-ahead cache if there, else the network.
    // Opaque (no-CORS) entries only serve images; media elements need
    // readable responses for range requests.
    const dest = e.request.destination;
    if (dest !== "image" && dest !== "audio") return;
    e.respondWith(
      caches.open(MEDIA_CACHE)
        .then((c) => c.match(e.request.url))
        .then((hit) => (hit && !(hit.type === "opaque" && dest === "audio")) ? hit : fetch(e.request))
    );
    return;
  }

  // Cache-first for app assets, with background revalidation
  e.respondWith(
    caches.match(e.request).then((cached) => {
      const fetchPromise = fetch(e.request).then((response) => {
        if (response.ok && response.type === "basic") {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(e.request, clone));
        }
        return response;
      }).catch(() => cached);

      return cached || fetchPromise;
    })
  );
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "GET_VERSION") {
    e.source.postMessage({ type: "VERSION", version: CACHE_NAME });
  }
  if (e.data && e.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
