// Saisie sur téléphone : numéro de dossier, choix des actes, dates, doublons, récapitulatif.
const { test, expect } = require("@playwright/test");
const o = require("./outils");
test.use(o.TELEPHONE);

test("première ouverture : initiales et adresse mail valides exigées", async ({ page }) => {
  await o.preparer(page, { "ccam-mode": "tel" });
  await page.goto("index.html");
  await expect(page.locator("#ecran-params")).toBeVisible();
  await page.locator("#utilisateur").selectOption("LNG");
  await page.locator("#destinataire-saisie").fill("a@b");
  await page.locator("#form-params button[type=submit]").click();
  await expect(page.locator("#params-erreur")).toHaveText("Adresse mail invalide.");
  await page.locator("#destinataire-saisie").fill(o.ADRESSE);
  await page.locator("#form-params button[type=submit]").click();
  await expect(page.locator("#ecran-scan")).toBeVisible();
  await page.reload();
  await expect(page.locator("#ecran-scan")).toBeVisible();
});

for (const [cas, numero] of [["IPP à 6 chiffres", "123456"], ["8 chiffres", "26001234"], ["lettre dans le numéro", "26001234A"]]) {
  test("numéro de dossier refusé : " + cas, async ({ page }) => {
    await o.ouvrirTelephone(page);
    await page.locator("#nda").fill(numero);
    await page.locator("#form-nda button[type=submit]").click();
    await expect(page.locator("#etat-photo")).toContainText("9 chiffres");
    await expect(page.locator("#ecran-actes")).toBeHidden();
  });
}

test("plusieurs actes enregistrés en une fois, sans aucun nom", async ({ page }) => {
  await o.ouvrirTelephone(page);
  await o.ouvrirDossier(page);
  await expect(page.locator("#btn-enregistrer")).toBeDisabled();
  await o.puce(page, o.ETT).click();
  await o.puce(page, o.COMPLIANCE).click();
  await expect(page.locator("#btn-enregistrer")).toHaveText("Enregistrer 2 actes");
  await o.enregistrer(page);
  await expect(page.locator("#confirmation")).toHaveText("2 actes enregistrés");
  const s = await o.saisies(page);
  expect(s.map((x) => [x.nda, x.date, x.nuit, x.codes, x.saisiPar])).toEqual([
    [o.NDA, "2026-12-15", false, ["DZQM005"], "GG"],
    [o.NDA, "2026-12-15", false, ["GFQP001", "YYYY058"], "GG"]
  ]);
  // Seuls ces champs sont stockés : tout nouveau champ doit être ajouté ici en connaissance de cause.
  expect(Object.keys(s[0]).sort()).toEqual(
    ["acteId", "annuleLe", "codes", "date", "id", "libelle", "nda", "nuit", "partageLe", "saisiLe", "saisiPar"]);
});

test("un acte fait à 0h30 porte la date du jour calendaire", async ({ page }) => {
  await o.ouvrirTelephone(page, { quand: "2026-12-16T00:30:00+01:00" });
  await o.ouvrirDossier(page);
  await expect(page.locator("#date")).toHaveValue("2026-12-16");
});

test("même acte sur deux dates, et de nuit, avant un seul enregistrement", async ({ page }) => {
  await o.ouvrirTelephone(page);
  await o.ouvrirDossier(page);
  await o.puce(page, o.ETT).click();
  await page.locator("#date").fill("2026-12-14");
  await page.locator("#btn-nuit").click();
  await expect(o.puce(page, o.ETT)).toHaveAttribute("aria-pressed", "false");
  await o.puce(page, o.ETT).click();
  await expect(page.locator("#btn-enregistrer")).toHaveText("Enregistrer 2 actes sur 2 jours");
  await o.enregistrer(page);
  // Récapitulatif dans l'ordre chronologique, et non dans l'ordre de saisie.
  await expect(page.locator("#liste-recap .jour h2")).toHaveText(["Lundi 14/12/2026", "Mardi 15/12/2026"]);
  await expect(page.locator("#liste-recap .creneau")).toHaveText(["Nuit", "Jour"]);
  await expect(page.locator(".badge-doublon")).toHaveCount(0);
});

test("« retirer » enlève un acte de la sélection", async ({ page }) => {
  await o.ouvrirTelephone(page);
  await o.ouvrirDossier(page);
  await o.puce(page, o.ETT).click();
  await o.puce(page, o.GDS).click();
  await page.locator("#selection-attente li", { hasText: o.ETT }).getByText("retirer").click();
  await o.enregistrer(page);
  expect((await o.saisies(page)).map((x) => x.acteId)).toEqual(["gds"]);
});

test("doublon : même acte, date et créneau, confirmation demandée", async ({ page }) => {
  await o.ouvrirTelephone(page, { saisies: [o.saisie()] });
  await o.ouvrirDossier(page);
  await expect(o.puce(page, o.ETT)).toContainText("déjà saisi (jour)");
  await o.puce(page, o.ETT).click();
  await expect(page.locator("#alerte-doublon")).toContainText("Doublon");

  page.once("dialog", (d) => d.dismiss());
  await o.enregistrer(page);
  expect(await o.saisies(page)).toHaveLength(1);

  page.once("dialog", (d) => d.accept());
  await o.enregistrer(page);
  await expect(page.locator(".badge-doublon")).toHaveCount(2);
  expect(await o.saisies(page)).toHaveLength(2);
});

test("jour et nuit le même jour : simple information, pas un doublon", async ({ page }) => {
  await o.ouvrirTelephone(page, { saisies: [o.saisie()] });
  await o.ouvrirDossier(page);
  await page.locator("#btn-nuit").click();
  await o.puce(page, o.ETT).click();
  await expect(page.locator("#alerte-doublon")).toContainText("À noter");
  await expect(page.locator("#alerte-doublon")).not.toContainText("Doublon");
  await o.enregistrer(page); // une demande de confirmation bloquerait ici (refusée d'office)
  await expect(page.locator("#ecran-recap")).toBeVisible();
  await expect(page.locator(".badge-doublon")).toHaveCount(0);
});

test("le même acte pour un autre dossier, ou annulé, n'est pas un doublon", async ({ page }) => {
  await o.ouvrirTelephone(page, {
    saisies: [o.saisie({ nda: "260099999" }), o.saisie({ annuleLe: "2026-12-15T11:00:00.000Z" })]
  });
  await o.ouvrirDossier(page);
  await expect(page.locator("#nb-deja")).toHaveText("Aucun acte saisi");
  await o.puce(page, o.ETT).click();
  await expect(page.locator("#alerte-doublon")).toBeHidden();
});

test("annuler un acte déjà envoyé le remet à envoyer", async ({ page }) => {
  await o.ouvrirTelephone(page, { saisies: [o.saisie({ partageLe: "2026-12-15T11:00:00.000Z" })] });
  await expect(page.locator("#ecran-scan .btn-envoyer")).toHaveText("Tout est envoyé");
  await o.ouvrirDossier(page);
  await page.locator("#ecran-actes [data-aller=recap]").click();
  page.once("dialog", (d) => d.accept());
  await page.locator(".btn-annuler").click();
  await expect(page.locator("#liste-recap li.annule")).toHaveCount(1);
  await expect(page.locator("#ecran-recap .btn-envoyer")).toHaveText("Envoyer (1)");
  const [s] = await o.saisies(page);
  expect(s.annuleLe).toBeTruthy();
  expect(s.partageLe).toBeNull();
});

test("recherche dans le catalogue : par mots sans accents, et par code", async ({ page }) => {
  await o.ouvrirTelephone(page);
  await o.ouvrirDossier(page);
  const recherche = page.locator("#recherche-ccam"), resultats = page.locator("#resultats-ccam .puce");
  await recherche.fill("electromyographie electrode surface");
  await expect(resultats.filter({ hasText: "AHQP001" })).toHaveCount(1);
  await recherche.fill("zzzz");
  await expect(page.locator("#etat-recherche")).toHaveText("Aucun acte trouvé.");
  await recherche.fill("ahqp002");
  await expect(resultats).toHaveCount(1);
  await resultats.click();
  // Le code d'un favori reprend ce favori : les doublons sont repérés de la même façon.
  await recherche.fill("DZQM005");
  await expect(resultats).toHaveText(/DZQM005.*\(ETT\)/);
  await resultats.click();
  await o.enregistrer(page);
  expect((await o.saisies(page)).map((x) => [x.acteId, x.codes])).toEqual([
    ["ccam:AHQP002", ["AHQP002"]], ["ett", ["DZQM005"]]
  ]);
});
