// Network first, so the app is always current; the cached copy only helps when the network is gone.
const CACHE = "formsaathi-app-v5";
// every page, its script and its style must be saved, or the update stops and the older copy stays in use:
// a page cached without app.js would have no guard on its form
const SHELL = ["/app/", "/app/done", "/app/verify", "/app/kiosk", "/app/bank", "/app/hospital", "/app/scan", "/app/app.js", "/app/app.css"];
// nice offline, never worth failing an update over; the voice assistant is the same list demo-loader.js loads
const EXTRA = ["/app/logo.png", "/app/manifest.json", "/ext/demo-loader.js",
  ...["core", "i18n", "scanner", "parser", "context", "voice", "ui", "agent", "main"].map((f) => `/ext/content/${f}.js`)];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE)
  .then((c) => c.addAll(SHELL).then(() => Promise.allSettled(EXTRA.map((u) => c.add(u)))))
  .then(() => self.skipWaiting())));
// only FormSaathi's own older copies are dropped (other apps on this site keep theirs), after the new one is saved
self.addEventListener("activate", (e) => e.waitUntil(caches.keys()
  .then((ks) => Promise.all(ks.filter((k) => k.startsWith("formsaathi-app-") && k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.open(CACHE).then((c) => c.match(e.request))));
});
