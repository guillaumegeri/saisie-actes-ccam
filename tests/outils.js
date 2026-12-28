// Outils communs aux tests. Toutes les données sont fictives.
const fs = require("fs");
const { expect, devices } = require("@playwright/test");

const TELEPHONE = devices["Galaxy S24"];
const NDA = "260012345";
const ADRESSE = "test@exemple.fr";
const ETT = "Échocardiographie transthoracique (ETT)";
const GDS = "Gaz du sang";
const COMPLIANCE = "Compliance pulmonaire";

// Remplit les réglages du navigateur avant l'ouverture (une seule fois : un rechargement garde
// ce que l'appli a écrit ensuite).
async function preparer(page, reglages) {
  await page.addInitScript((r) => {
    if (localStorage.getItem("test-pret")) return;
    localStorage.setItem("test-pret", "1");
    Object.entries(r).forEach(([k, v]) => localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v)));
  }, reglages);
}
// Téléphone déjà configuré, à une date fixe (heure de Paris).
async function ouvrirTelephone(page, { quand = "2026-12-15T14:00:00+01:00", saisies = [] } = {}) {
  await page.clock.setFixedTime(new Date(quand));
  await preparer(page, {
    "ccam-utilisateur": "GG", "ccam-destinataire": ADRESSE, "ccam-mode": "tel", "ccam-saisies-v1": saisies
  });
  await page.goto("index.html");
  await expect(page.locator("#ecran-scan")).toBeVisible();
}
async function ouvrirDossier(page, nda = NDA) {
  await page.locator("#nda").fill(nda);
  await page.locator("#form-nda button[type=submit]").click();
  await expect(page.locator("#ecran-actes")).toBeVisible();
}
const puce = (page, libelle) => page.locator("#liste-actes .puce", { hasText: libelle });
const enregistrer = (page) => page.locator("#btn-enregistrer").click();
const saisies = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("ccam-saisies-v1")) || []);

// Une saisie telle que l'appli la stocke.
function saisie(champs) {
  return Object.assign({
    id: "id-" + Math.random().toString(36).slice(2), nda: NDA, date: "2026-12-15", nuit: false, acteId: "ett",
    codes: ["DZQM005"], libelle: ETT, saisiLe: "2026-12-15T10:00:00.000Z", annuleLe: null, partageLe: null, saisiPar: "GG"
  }, champs);
}
// « Envoyer » ouvre un lien mailto: : on intercepte l'adresse demandée.
async function lienMail(page, action) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.enable");
  const attente = new Promise((ok) => cdp.on("Page.frameRequestedNavigation", (e) => { if (e.url.startsWith("mailto:")) ok(e.url); }));
  await action();
  const url = new URL(await attente);
  await cdp.detach();
  return { a: url.pathname, objet: url.searchParams.get("subject"), corps: url.searchParams.get("body") };
}
// Contenu d'un fichier téléchargé par la page.
async function telechargement(page, action) {
  const [t] = await Promise.all([page.waitForEvent("download"), action()]);
  return { nom: t.suggestedFilename(), texte: fs.readFileSync(await t.path(), "utf8") };
}
const lignesCsv = (texte) => texte.replace(/^\uFEFF/, "").split("\r\n");

module.exports = {
  TELEPHONE, NDA, ADRESSE, ETT, GDS, COMPLIANCE,
  preparer, ouvrirTelephone, ouvrirDossier, puce, enregistrer, saisies, saisie, lienMail, telechargement, lignesCsv
};
