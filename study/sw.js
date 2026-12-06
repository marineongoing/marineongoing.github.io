// Garde l'app en mémoire pour qu'elle s'ouvre même sans réseau,
// tout en allant toujours chercher la dernière version quand il y a du réseau.
const CACHE = "bts-ndrc-v102";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" }))))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("bts-ndrc") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.hostname.endsWith("supabase.co")) return; // données et Claude : toujours en ligne
  const own = u.origin === location.origin;
  if (own && /\.jpg$/.test(u.pathname)) { e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(n => { if (n.ok) { const c = n.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); } return n; }))); return; } // photos de fond : gardées en mémoire
  const req = own ? new Request(e.request, { cache: "no-store" }) : e.request; // ignore le cache du navigateur pour tes fichiers
  e.respondWith(fetch(req).then(r => { if (r.ok && (own || /jsdelivr|gstatic|googleapis/.test(u.hostname))) { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
});
