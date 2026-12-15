const cache = "medmate-live-2";
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(cache);
      const html = await fetch("/");
      const text = await html.clone().text();
      await c.put("/", html);
      await c.addAll([
        "/logo.svg",
        ...["ta","en","hi","ml","kn","te"].flatMap(lang=>[0,2].map(i=>"/journey/"+lang+"-"+i+".mp3")),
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
        ...Array.from(text.matchAll(/"(\/assets\/[^"]+)"/g), (m) => m[1]),
      ]);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("medmate-") && key !== cache)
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
  if (
    e.request.mode === "navigate" ||
    url.pathname.startsWith("/assets/") ||
    url.pathname.endsWith(".svg")
  )
    e.respondWith(
      fetch(e.request).catch(() =>
        caches
          .open(cache)
          .then((c) =>
            c.match(e.request.mode === "navigate" ? "/" : e.request),
          ),
      ),
    );
});
