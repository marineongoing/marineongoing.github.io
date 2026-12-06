// Garde l'app en mémoire pour qu'elle s'ouvre même sans réseau,
// tout en allant chercher la dernière version dès qu'il y a du réseau.
const CACHE = "bts-ndrc-v103";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "../lib/supabase-2.120.0.js"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" }))))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("bts-ndrc") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
const keep = (req, r) => { const c = r.clone(); return caches.open(CACHE).then(k => k.put(req, c)).catch(() => {}); };
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.hostname.endsWith("supabase.co")) return; // données et Claude : toujours en ligne
  const own = u.origin === location.origin;
  if (own && /\.jpg$/.test(u.pathname)) { e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(n => { if (n.ok) keep(e.request, n); return n; }))); return; } // photos de fond : gardées en mémoire
  if (!own) { e.respondWith(fetch(e.request).then(r => { if (r.ok && /jsdelivr|gstatic|googleapis/.test(u.hostname)) keep(e.request, r); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("index.html")))); return; }
  // Tes fichiers : le navigateur demande au serveur si la version a changé (réponse « inchangé » de quelques octets).
  const net = fetch(new Request(e.request, { cache: "no-cache" }));
  e.waitUntil(net.then(r => { if (r.ok) return keep(e.request, r); }).catch(() => {})); // la copie en mémoire est mise à jour même si la page a déjà reçu l'ancienne
  e.respondWith(caches.match(e.request).then(hit => {
    if (!hit) return net.catch(() => caches.match("index.html").then(r => r || Response.error()));
    // Réseau trop lent (plus de 3 secondes) ou absent : la copie en mémoire est servie tout de suite
    return Promise.race([net.catch(() => hit), new Promise(ok => setTimeout(() => ok(hit), 3000))]);
  }));
});
