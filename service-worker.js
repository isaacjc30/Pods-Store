// Caché local de páginas, hojas de estilo y scripts. Las fotos del catálogo y reseñas
// siempre van a red para no conservar imágenes de producto más tiempo del necesario.
const CACHE_NAME = "pods-store-static-v1";
const PRECACHE = [
  "index.html", "producto.html", "garantia.html", "privacidad.html", "terminos.html", "seguimiento.html", "admin.html",
  "css/styles.css", "css/shop.css",
  "js/config.js", "js/app.js", "js/backend.js", "js/admin.js", "js/product.js", "js/site.js", "js/snow.js", "js/holiday-banner.js", "js/reviews.js", "js/tracking.js", "js/pwa.js",
  "backend/migrations/import-products.js", "manifest.webmanifest",
];

function cacheKey(url) {
  return new URL(url.pathname, self.location.origin).href;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(PRECACHE.map((path) => new URL(path, self.registration.scope).href));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("pods-store-") && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || /\/img\/(products|reviews)\//i.test(url.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const key = cacheKey(url);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(key, response.clone());
        return response;
      } catch (_) {
        return (await cache.match(key)) || (await cache.match(new URL("index.html", self.registration.scope)));
      }
    })());
    return;
  }

  if (/\.(css|js|webmanifest)$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const key = cacheKey(url);
      const cached = await cache.match(key);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(key, response.clone());
      return response;
    })());
  }
});
