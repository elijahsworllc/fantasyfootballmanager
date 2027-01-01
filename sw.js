// App shell: always try the network first so updates show up, fall back to the saved copy offline.
const SHELL = "cc-shell-v12";
const FILES = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "favicon-32.png", "favicon-16.png", "favicon-48.png", "favicon.ico"];
self.addEventListener("install", e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(self.clients.claim()); });
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin || new URL(req.url).pathname.startsWith("/api/") || req.url.endsWith(".mp4")) return;   // the data API always answers live
  e.respondWith(fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)).catch(() => {}); } return res; })   // never save an error page as the offline copy
    .catch(() => caches.match(req).then(m => m || caches.match("index.html"))));
});

// Game-day alerts (Nov 29): show the notification, and open FFU on the right screen when it's tapped.
self.addEventListener("push", e => {
  let m = {}; try{ m = e.data ? e.data.json() : {}; }catch(_){ m = { title: "Fantasy Football Universe", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(m.title || "Fantasy Football Universe", {
    body: m.body || "", tag: m.tag || undefined, renotify: !!m.tag, icon: "icon-192.png", badge: "icon-192.png", data: { url: m.url || "/" }
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) if (new URL(c.url).origin === self.location.origin) { c.postMessage({ ffuGo: new URL(url).searchParams.get("go") || "" }); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
