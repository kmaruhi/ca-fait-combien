/* =========================================================
   Service worker : garde une copie de l'application sur le
   téléphone pour qu'elle s'ouvre même sans Internet.
   ---------------------------------------------------------
   IMPORTANT : quand vous modifiez un fichier de l'appli,
   changez le numéro de version ci-dessous (v1 → v2…) pour que
   les téléphones téléchargent la nouvelle version.
   ========================================================= */
const VERSION = "ca-fait-combien-v1";

// Les fichiers à garder en mémoire
const FICHIERS = [
  "./",
  "index.html",
  "css/style.css",
  "js/app.js",
  "data/pays.json",
  "manifest.json",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
];

// 1. Installation : on met les fichiers en mémoire
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FICHIERS)));
  self.skipWaiting();
});

// 2. Activation : on efface les anciennes versions
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((noms) =>
      Promise.all(noms.filter((n) => n !== VERSION).map((n) => caches.delete(n)))
    )
  );
  self.clients.claim();
});

// 3. Chaque demande de fichier
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);

  // Les taux de change (autres sites) : on laisse passer, app.js s'en occupe
  if (url.origin !== self.location.origin) return;

  // Nos fichiers : on essaie Internet d'abord (pour avoir la dernière version),
  // et sans connexion on prend la copie en mémoire.
  e.respondWith(
    fetch(e.request)
      .then((reponse) => {
        const copie = reponse.clone();
        caches.open(VERSION).then((cache) => cache.put(e.request, copie));
        return reponse;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
