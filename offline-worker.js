// build-pwa.mjs prepends the content revision, version and public asset paths.
const prefix = "mekrig-app-";
const cacheName = prefix + revision;
const appPaths = new Set(paths);

// Only report the version of the worker that actually finished downloading.
// Activation stays with the browser once every old window has closed.
self.addEventListener("message", (event) => {
  if (event.data === "mekrig-version") {
    event.source?.postMessage({ type: "mekrig-version", version });
  }
});

self.addEventListener("install", (event) => {
  // A partial download must never replace a working version.
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(
        paths.map(
          (path) =>
            new Request(path, {
              cache: "reload",
              redirect: "error",
              credentials: "omit",
            }),
        ),
      );
    })(),
  );
});

self.addEventListener("activate", (event) => {
  // Keep the previous build running until its last window closes.
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== cacheName)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // The app reads ?new and ?demo from the address bar, not from the HTML.
  const entry =
    request.mode === "navigate" &&
    (url.pathname === "/" || url.pathname === "/index.html");
  if (
    !entry &&
    (url.search || url.pathname === "/" || !appPaths.has(url.pathname))
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const hit = await cache.match(entry ? "/" : url.pathname, {
        ignoreVary: true,
      });
      return hit || fetch(request);
    })(),
  );
});
