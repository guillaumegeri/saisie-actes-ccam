// Service worker : l'appli fonctionne hors connexion.
// Réseau d'abord (pour toujours avoir la dernière version), copie locale en secours.
const CACHE = "actes-ccam-v33";
const FICHIERS = [
  "./", "./index.html", "./styles.css", "./app.js", "./actes.js", "./lecture.js", "./ocr.js", "./dossier.js",
  "./synthese.html", "./tutoriel.html", "./tutoriel/accueil.jpg", "./tutoriel/actes.jpg",
  "./tutoriel/recap.jpg", "./tutoriel/params.jpg", "./tutoriel/pc.jpg", "./synthese.js", "./manifest.webmanifest",
  "./vendor/zxing-library.min.js", "./icons/icone-192.png", "./icons/icone-512.png"
];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((cles) => Promise.all(cles.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request)
      .then((rep) => {
        const copie = rep.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copie));
        return rep;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
