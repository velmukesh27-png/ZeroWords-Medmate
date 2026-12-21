const cache = "medmate-live-dev";
const shell = null;
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(cache);
      const html = shell
        ? new Response(shell, {
            headers: { "Content-Type": "text/html; charset=utf-8" },
          })
        : await fetch("/", { cache: "no-store" });
      if (!html.ok) throw Error("Shell unavailable");
      const text = await html.clone().text();
      await c.put("/", html);
      await c.addAll(
        Array.from(text.matchAll(/"(\/assets\/[^"]+)"/g), (m) => m[1]),
      );
      await Promise.allSettled(
        [
          "/logo.svg",
          ...["ta", "en", "hi", "ml", "kn", "te"].flatMap((lang) =>
            [0, 2].map((i) => "/journey/" + lang + "-" + i + ".mp3"),
          ),
          "/hills.svg",
          "/speech-worker.js",
          "/voices/espeak-ng.js",
          "/voices/espeak-ng.data",
          ...["ta", "en", "hi", "ml", "kn", "te"].flatMap((lang) =>
            Array.from(
              { length: 7 },
              (_, n) => "/practice/" + lang + "-" + n + ".mp3",
            ),
          ),
        ].map((path) => c.add(path)),
      );
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("medmate-live-") && key !== cache)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (
    url.origin !== location.origin ||
    e.request.method !== "GET" ||
    url.pathname.startsWith("/api/")
  )
    return;
  if (
    url.pathname.startsWith("/voices/") ||
    url.pathname.startsWith("/packs/") ||
    url.pathname.startsWith("/journey/") ||
    url.pathname.startsWith("/practice/") ||
    url.pathname.startsWith("/sample-audio/") ||
    url.pathname === "/speech-worker.js"
  ) {
    e.respondWith(
      caches
        .open(cache)
        .then(async (c) => (await c.match(e.request)) || fetch(e.request)),
    );
    return;
  }
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request.url, { cache: "no-store", credentials: "same-origin" })
        .then((r) => {
          if (!r.ok) throw Error("Navigation failed");
          return r;
        })
        .catch(async () => (await caches.open(cache)).match("/")),
    );
    return;
  }
  if (url.pathname.startsWith("/assets/") || url.pathname.endsWith(".svg"))
    e.respondWith(
      fetch(e.request).catch(() =>
        caches.open(cache).then((c) => c.match(e.request)),
      ),
    );
});
