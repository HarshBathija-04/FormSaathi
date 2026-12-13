// Network first, so the app is always current; the cached copy only helps when the network is gone.
const CACHE = "formsaathi-app-v3";
// saved during an update, so the app still opens offline right after it (one missing file never stops the update)
const SHELL = ["/app/", "/app/done", "/app/verify", "/app/kiosk", "/app/bank", "/app/hospital", "/app/scan", "/app/app.js", "/app/app.css", "/app/logo.png", "/app/manifest.json"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(SHELL.map((u) => c.add(u)))).then(() => self.skipWaiting())));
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
