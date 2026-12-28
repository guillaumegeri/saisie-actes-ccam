// Page Synthèse : fusion des envois, annulations, doublons, planning, export.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { test, expect } = require("@playwright/test");
const o = require("./outils");

const ENTETE = "nda;date;nuit_20h_8h;code_ccam;libelle;saisi_le;annule_le;saisi_par;libelle_ccam";
const ligne = (c = {}) => {
  const v = { nda: o.NDA, date: "2026-12-15", nuit: "non", code: "DZQM005", libelle: "ETT", saisi: "2026-12-15T10:00:00.000Z", annule: "", par: "GG", ...c };
  return [v.nda, v.date, v.nuit, v.code, v.libelle, v.saisi, v.annule, v.par, ""].join(";");
};
const csv = (name, ...lignes) => ({ name, mimeType: "text/csv", buffer: Buffer.from("\uFEFF" + lignes.join("\r\n")) });
const rangs = (page) => page.locator("#table tbody tr");
const colonne = (page, n) => page.locator("#table tbody td:nth-child(" + n + ")");

test.beforeEach(async ({ page }) => { await page.goto("synthese.html"); });

test("fusion de plusieurs téléphones ; un fichier reçu deux fois compte une fois", async ({ page }) => {
  const a = csv("a.csv", ENTETE, ligne()), b = csv("b.csv", ENTETE, ligne({ nda: "260022222", nuit: "oui", par: "pe" }));
  await page.locator("#f-saisies").setInputFiles([a, b]);
  await expect(rangs(page)).toHaveCount(2);
  await page.locator("#f-saisies").setInputFiles([]);
  await page.locator("#f-saisies").setInputFiles([a]);
  await expect(rangs(page)).toHaveCount(2);
  await expect(colonne(page, 3)).toHaveText(["Jour", "Nuit"]);
  await expect(colonne(page, 9)).toHaveText(["GG", "PE"]);
  await expect(colonne(page, 6).first()).toContainText("chographie-doppler transthoracique");
  await expect(page.locator("#bilan")).not.toContainText("doublon");
});

for (const ordre of ["après", "avant"]) {
  test("annulation reçue " + ordre + " la saisie : l'acte est écarté", async ({ page }) => {
    const fichiers = [csv("1.csv", ENTETE, ligne(), ligne({ code: "GLHF001" })), csv("2.csv", ENTETE, ligne({ annule: "2026-12-16T09:00:00.000Z" }))];
    if (ordre === "avant") fichiers.reverse();
    await page.locator("#f-saisies").setInputFiles(fichiers);
    await expect(colonne(page, 4)).toHaveText(["GLHF001"]);
    await expect(page.locator("#bilan")).toContainText("1 annulée(s)");
  });
}

test("doublon seulement si même dossier, date, créneau et code", async ({ page }) => {
  await page.locator("#f-saisies").setInputFiles(csv("a.csv", ENTETE,
    ligne(), ligne({ saisi: "2026-12-15T12:00:00.000Z", par: "PE" }),
    ligne({ nuit: "oui" }), ligne({ date: "2026-12-16" }), ligne({ nda: "260022222" }), ligne({ code: "GLHF001" })));
  await expect(rangs(page)).toHaveCount(6);
  await expect(page.locator("#table tr.doublon")).toHaveCount(2);
  await expect(page.locator("#bilan")).toContainText("2 doublon(s)");
});

test("texte de mails collé : en-têtes, signatures et citations ignorés", async ({ page }) => {
  await page.locator("#texte-mails").fill([
    "Bonjour,", ENTETE, ligne(), "> " + ligne({ nda: "260022222" }), "Envoyé depuis mon téléphone ; merci"
  ].join("\n"));
  await page.locator("#btn-coller").click();
  await expect(page.locator("#etat-coller")).toHaveText("2 ligne(s) lue(s) dans le texte collé.");
  await expect(colonne(page, 1)).toHaveText(["260012345", "260022222"]);
});

test("planning : exécutant selon la date et le créneau saisis, puis export", async ({ page }) => {
  await page.locator("#f-saisies").setInputFiles(csv("a.csv", ENTETE, ligne(), ligne({ nuit: "oui" }), ligne({ date: "2026-12-17" })));
  await page.locator("#f-planning").setInputFiles(csv("p.csv", "date;creneau;medecin", "15/12/2026;jour;Dr A", "2026-12-15;nuit;Dr B"));
  await expect(colonne(page, 7)).toHaveText(["Dr A", "Dr B", "absent du planning"]);
  await expect(page.locator("#bilan")).toContainText("1 exécutant(s) à vérifier");
  const f = await o.telechargement(page, () => page.locator("#btn-export").click());
  const lignes = o.lignesCsv(f.texte);
  expect(lignes[0]).toBe("nda;date;nuit_20h_8h;code_ccam;libelle;libelle_ccam;executant;controle;saisi_par");
  expect(lignes).toHaveLength(4);
  expect(lignes[2]).toMatch(/^"260012345";"2026-12-15";"oui";"DZQM005";.*;"Dr B";"";"GG"$/);
  expect(lignes[3]).toContain('"executant a verifier"');
});

test("dossier partagé : saisies et planning reconnus, autres fichiers ignorés", async ({ page }) => {
  // Dossier temporaire sans accent dans le chemin : Chromium se bloque sinon quand le système n'est pas en UTF-8.
  const dossier = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ccam-")), "Actes CCAM");
  fs.mkdirSync(dossier);
  fs.writeFileSync(path.join(dossier, "actes_rea-pc1_2026-12-15.csv"), [ENTETE, ligne()].join("\r\n"));
  fs.writeFileSync(path.join(dossier, "planning.csv"), "date,creneau,medecin\n2026-12-15,jour,Dr A\n");
  fs.writeFileSync(path.join(dossier, "autre.csv"), "a;b\n1;2\n");
  fs.writeFileSync(path.join(dossier, "notes.txt"), "rien");
  await page.locator("#f-dossier").setInputFiles(dossier);
  await expect(page.locator("#etat-dossier")).toHaveText("1 fichier(s) de saisies lu(s), 1 planning(s), 1 fichier(s) ignoré(s).");
  await expect(colonne(page, 7)).toHaveText(["Dr A"]);
});

test("du téléphone à la synthèse : le mail envoyé est relu sans perte", async ({ page, browser }) => {
  const contexte = await browser.newContext({ ...o.TELEPHONE, locale: "fr-FR", timezoneId: "Europe/Paris", baseURL: new URL(".", page.url()).href });
  const tel = await contexte.newPage();
  await o.ouvrirTelephone(tel);
  await o.ouvrirDossier(tel);
  await o.puce(tel, o.COMPLIANCE).click();
  await tel.locator("#btn-nuit").click();
  await o.puce(tel, o.ETT).click();
  await o.enregistrer(tel);
  const mail = await o.lienMail(tel, () => tel.locator("#ecran-recap .btn-envoyer").click());
  await contexte.close();

  await page.locator("#texte-mails").fill(mail.corps);
  await page.locator("#btn-coller").click();
  await expect(colonne(page, 4)).toHaveText(["GFQP001", "YYYY058", "DZQM005"]);
  await expect(colonne(page, 3)).toHaveText(["Jour", "Jour", "Nuit"]);
  await expect(colonne(page, 5)).toHaveText([o.COMPLIANCE, o.COMPLIANCE, o.ETT]);
});
