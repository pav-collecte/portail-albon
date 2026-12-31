/* Service worker du portail : installation sur téléphone et ordinateur, ouverture sans réseau.
   Réseau d'abord, mais pas plus de 3 s : au-delà, la copie gardée sur l'appareil répond aussitôt.
   Les appels au serveur (n8n, autre origine) et les applis ouvertes depuis les tuiles ne passent pas ici. */
const CACHE = "portail-v151";
const BASE = ["./", "./index.html", "./config.json", "./version.json", "./nouvelles.json", "./alertes.json", "./alertes.js", "./alertes-equipe.js", "./signaler.js", "./signalements-equipe.js", "./chatbot-equipe.js", "./portail.js", "./tuiles.js", "./nouvelles.js",
  "./equipe.js", "./serveur.js", "./jauge.js", "./partage.js", "./chat.js", "./install.js", "./mock.js", "./qr.js", "./partage-qr.js", "./ordre.js", "./meteo-mini.js", "./site-secours.js", "./avis.js",
  "./icon-192.png", "./icon-512.png", "./favicon.png", "./apple-touch-icon.png", "./manifest.webmanifest"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(BASE.map(u => c.add(new Request(u, { cache: "no-cache" })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const garde = r => caches.match(r, { ignoreSearch: true }).then(rep => rep || (r.mode === "navigate" ? caches.match("./index.html") : undefined));
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin) return;
  if (u.href.startsWith(self.registration.scope + "secours/")) return;   // page de secours du site : jamais remplacée par l'appli si le réseau est lent
  const cle = new Request(u.origin + u.pathname);
  e.respondWith(new Promise(ok => {
    let fini = false;
    const repondre = rep => { if (!fini && rep) { fini = true; ok(rep); } };
    const t = setTimeout(() => garde(cle).then(rep => repondre(rep)), 3000);
    fetch(r.mode === "navigate" ? r.url : r, { cache: "no-cache" })
      .then(rep => { clearTimeout(t); if (rep.ok) { const c = rep.clone(); caches.open(CACHE).then(x => x.put(cle, c)).catch(() => {}); } repondre(rep); })
      .catch(() => { clearTimeout(t); garde(cle).then(rep => repondre(rep || Response.error())); });
  }));
});
