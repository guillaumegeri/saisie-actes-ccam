// Mode ordinateur : écriture des saisies dans un dossier partagé (lecteur réseau de l'hôpital).
// Utilise l'API « File System Access » d'Edge et de Chrome sur ordinateur : le dossier est choisi
// une fois, puis mémorisé par le navigateur (IndexedDB). Au redémarrage du navigateur, il redemande
// simplement l'autorisation d'écrire, au premier enregistrement.
(function (racine) {
  "use strict";

  const BASE = "ccam-dossier", MAGASIN = "poignees", CLE = "dossier";
  let poignee = null;

  function base() {
    return new Promise((ok, ko) => {
      const r = indexedDB.open(BASE, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(MAGASIN);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    });
  }
  async function memoriser(h) {
    const d = await base();
    await new Promise((ok, ko) => {
      const t = d.transaction(MAGASIN, "readwrite");
      t.objectStore(MAGASIN).put(h, CLE);
      t.oncomplete = ok; t.onerror = () => ko(t.error);
    });
  }
  async function relire() {
    const d = await base();
    return new Promise((ok, ko) => {
      const r = d.transaction(MAGASIN).objectStore(MAGASIN).get(CLE);
      r.onsuccess = () => ok(r.result || null);
      r.onerror = () => ko(r.error);
    });
  }

  const disponible = typeof racine.showDirectoryPicker === "function";

  // Dossier mémorisé (null si aucun). Appelé au démarrage.
  async function charger() {
    if (!poignee) { try { poignee = await relire(); } catch (e) { poignee = null; } }
    return poignee;
  }
  async function choisir() {
    const h = await racine.showDirectoryPicker({ id: "ccam-actes", mode: "readwrite" });
    poignee = h;
    await memoriser(h);
    return h;
  }
  // Nom affiché (la racine d'un lecteur peut avoir un nom vide).
  function nom() { return poignee ? (poignee.name || "racine du lecteur") : ""; }

  // "ok", "aucun" (pas de dossier choisi) ou "refuse". demander = true seulement après un clic
  // (le navigateur n'affiche la demande d'autorisation qu'en réponse à un geste de l'utilisateur).
  async function autoriser(demander) {
    const h = await charger();
    if (!h) return "aucun";
    if (!h.queryPermission) return "ok";
    const opts = { mode: "readwrite" };
    if ((await h.queryPermission(opts)) === "granted") return "ok";
    if (demander) {
      try { if ((await h.requestPermission(opts)) === "granted") return "ok"; } catch (e) { /* refus */ }
    }
    return "refuse";
  }
  // Remplace le contenu du fichier (créé au besoin) dans le dossier partagé.
  async function ecrireFichier(nomFichier, texte) {
    const h = await charger();
    if (!h) throw new Error("aucun dossier choisi");
    const f = await h.getFileHandle(nomFichier, { create: true });
    const w = await f.createWritable();
    try { await w.write(texte); await w.close(); }
    catch (e) { try { await w.abort(); } catch (e2) { /* ignoré */ } throw e; }
  }

  racine.DossierPartage = {
    disponible, charger, choisir, nom, autoriser, ecrireFichier,
    // Pour les tests automatisés : utiliser un dossier donné sans passer par le sélecteur.
    __utiliser: async (h) => { poignee = h; await memoriser(h); }
  };
})(window);
