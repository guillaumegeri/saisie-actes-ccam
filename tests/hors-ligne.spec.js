// Fonctionnement sans réseau (appli installée) et depuis une copie locale (file://).
const path = require("path");
const { pathToFileURL } = require("url");
const { test, expect } = require("@playwright/test");
const o = require("./outils");
test.use(o.TELEPHONE);

test("hors connexion : l'appli s'ouvre et enregistre", async ({ page, context }) => {
  await o.ouvrirTelephone(page);
  // L'appli n'active son service worker qu'en HTTPS : on l'active ici à la main.
  await page.evaluate(async () => {
    const pret = new Promise((ok) => navigator.serviceWorker.addEventListener("controllerchange", ok, { once: true }));
    await navigator.serviceWorker.register("sw.js");
    await pret;
  });
  await context.setOffline(true);
  await page.reload();
  await o.ouvrirDossier(page);
  await o.puce(page, o.ETT).click();
  await o.enregistrer(page);
  await expect(page.locator("#confirmation")).toHaveText("1 acte enregistré");
});

test("copie locale (file://) : le catalogue reste disponible", async ({ page }) => {
  await o.preparer(page, { "ccam-utilisateur": "GG", "ccam-destinataire": o.ADRESSE, "ccam-mode": "tel" });
  await page.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await o.ouvrirDossier(page);
  await page.locator("#recherche-ccam").fill("AHQP001");
  await expect(page.locator("#resultats-ccam .puce")).toHaveCount(1);
});
