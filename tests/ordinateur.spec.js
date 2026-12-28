// Mode ordinateur : écriture des saisies dans un dossier partagé.
// Le vrai sélecteur de dossier ne peut pas être piloté : on lui substitue un dossier privé du navigateur.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { test: base, expect, chromium } = require("@playwright/test");
const o = require("./outils");

// Profil de navigateur normal, comme sur un poste du service. En navigation privée (le défaut de
// Playwright), Chromium s'arrête sur GitHub quand l'appli relit le dossier mémorisé.
const test = base.extend({
  page: async ({ baseURL, locale, timezoneId }, use) => {
    const profil = fs.mkdtempSync(path.join(os.tmpdir(), "ccam-profil-")); // chemin sans accent
    const contexte = await chromium.launchPersistentContext(profil, { baseURL, locale, timezoneId });
    await use(contexte.pages()[0]);
    await contexte.close();
    fs.rmSync(profil, { recursive: true, force: true });
  }
});

const FICHIER = "actes_rea-pc1_2026-12-15.csv";

async function ouvrirOrdinateur(page) {
  await page.clock.setFixedTime(new Date("2026-12-15T14:00:00+01:00"));
  await page.addInitScript(() => {
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle("Actes CCAM", { create: true });
    // Réseau de l'hôpital coupé : l'écriture échoue tant que window.reseauCoupe est vrai.
    const creer = FileSystemFileHandle.prototype.createWritable;
    FileSystemFileHandle.prototype.createWritable = async function (...a) {
      while (window.reseauLent) await new Promise((ok) => setTimeout(ok, 20));
      return window.reseauCoupe ? Promise.reject(new Error("réseau coupé")) : creer.apply(this, a);
    };
  });
  await page.goto("index.html");
  // Première ouverture : Paramètres, mode ordinateur proposé d'office.
  await expect(page.locator("#ecran-params")).toBeVisible();
  await expect(page.locator("input[name=mode][value=pc]")).toBeChecked();
  await page.locator("#utilisateur").selectOption("PE");
  await page.locator("#nom-poste").fill("Réa PC1");
  await page.locator("#form-params button[type=submit]").click();
  await expect(page.locator("#params-erreur")).toHaveText("Choisissez le dossier partagé.");
  await page.locator("#choisir-dossier").click();
  await expect(page.locator("#nom-dossier")).toHaveText("Actes CCAM");
  await page.locator("#nom-poste").fill("rea pc1");
  await page.locator("#form-params button[type=submit]").click();
  await expect(page.locator("#ecran-scan")).toBeVisible();
}
const contenu = (page, nom) => page.evaluate(async (n) => {
  const d = await (await navigator.storage.getDirectory()).getDirectoryHandle("Actes CCAM");
  return (await (await d.getFileHandle(n)).getFile()).text();
}, nom);

test("chaque enregistrement est écrit dans le fichier du poste et du jour", async ({ page }) => {
  await ouvrirOrdinateur(page);
  await expect(page.locator("#btn-scan")).toBeHidden();
  await o.ouvrirDossier(page);
  await o.puce(page, o.ETT).click();
  await o.enregistrer(page);
  await expect(page.locator("#confirmation")).toContainText("écrit dans le dossier partagé (" + FICHIER + ")");
  await expect(page.locator("#ecran-recap .btn-envoyer")).toHaveText("Tout est écrit dans le dossier");

  // Le dossier reste choisi après un rechargement, et le fichier garde les saisies précédentes.
  await page.reload();
  await o.ouvrirDossier(page, "260022222");
  await o.puce(page, o.GDS).click();
  await o.enregistrer(page);
  await expect(page.locator("#confirmation")).toContainText(FICHIER);
  const lignes = o.lignesCsv(await contenu(page, FICHIER));
  expect(lignes).toHaveLength(3);
  expect(lignes[1]).toContain('"260012345";"2026-12-15";"non";"DZQM005"');
  expect(lignes[2]).toContain('"260022222";"2026-12-15";"non";"GLHF001"');
  expect(lignes[1]).toContain('"PE"');
});

test("réseau coupé : la saisie reste en attente, puis part au nouvel essai", async ({ page }) => {
  await ouvrirOrdinateur(page);
  await o.ouvrirDossier(page);
  await page.evaluate(() => { window.reseauCoupe = true; });
  await o.puce(page, o.ETT).click();
  await o.enregistrer(page);
  await expect(page.locator("#confirmation")).toContainText("pas encore dans le dossier partagé");
  const bouton = page.locator("#ecran-recap .btn-envoyer");
  await expect(bouton).toHaveText("Écrire dans le dossier (1)");
  expect((await o.saisies(page))[0].partageLe).toBeNull();

  await page.evaluate(() => { window.reseauCoupe = false; });
  await bouton.click();
  await expect(bouton).toHaveText("Tout est écrit dans le dossier");
  expect(o.lignesCsv(await contenu(page, FICHIER))).toHaveLength(2);
});

test("une annulation est écrite dans le dossier", async ({ page }) => {
  await ouvrirOrdinateur(page);
  await o.ouvrirDossier(page);
  await o.puce(page, o.ETT).click();
  await o.enregistrer(page);
  await expect(page.locator("#confirmation")).toContainText(FICHIER);
  page.once("dialog", (d) => d.accept());
  await page.locator(".btn-annuler").click();
  await expect(page.locator("#ecran-recap .btn-envoyer")).toHaveText("Tout est écrit dans le dossier");
  const lignes = o.lignesCsv(await contenu(page, FICHIER));
  expect(lignes).toHaveLength(2);
  expect(lignes[1].split(";")[6]).toMatch(/^"2026-12-15T/); // colonne annule_le
});

test("réseau lent : un second patient enregistré pendant l'écriture est écrit aussi", async ({ page }) => {
  await ouvrirOrdinateur(page);
  await page.evaluate(() => { window.reseauLent = true; });
  await o.ouvrirDossier(page);
  await o.puce(page, o.ETT).click();
  await o.enregistrer(page);
  // Première écriture bloquée : on passe au patient suivant sans attendre.
  await page.locator("#ecran-recap [data-aller=scan]").click();
  await o.ouvrirDossier(page, "260022222");
  await o.puce(page, o.GDS).click();
  await o.enregistrer(page);
  await expect(page.locator("#confirmation")).toHaveText("1 acte enregistré"); // rien d'annoncé avant l'écriture
  await page.evaluate(() => { window.reseauLent = false; });
  await expect(page.locator("#confirmation")).toHaveText("1 acte enregistré et écrit dans le dossier partagé (" + FICHIER + ").");
  await expect(page.locator("#ecran-recap .btn-envoyer")).toHaveText("Tout est écrit dans le dossier");
  const lignes = o.lignesCsv(await contenu(page, FICHIER));
  expect(lignes).toHaveLength(3);
  expect(lignes[2]).toContain('"260022222"');
});
