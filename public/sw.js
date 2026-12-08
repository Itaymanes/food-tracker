// Minimal service worker: makes the app installable and shows an offline
// message instead of the browser's error page. No data caching yet (issue 07).
const OFFLINE_HTML = `<!doctype html><meta name=viewport content="width=device-width">
<body style="font-family:system-ui;padding:2rem;text-align:center">
<h1>You're offline</h1><p>Connect to the internet and try again.</p></body>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html" } }),
    ),
  );
});
