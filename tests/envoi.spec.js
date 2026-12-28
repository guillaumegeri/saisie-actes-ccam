// Envoi depuis le téléphone : mail, export CSV, effacement au bout de 7 jours.
const { test, expect } = require("@playwright/test");
const o = require("./outils");
test.use(o.TELEPHONE);

const ENTETE = "nda;date;nuit_20h_8h;code_ccam;libelle;saisi_le;annule_le;saisi_par;libelle_ccam";
const compliance = { acteId: "compliance", codes: ["GFQP001", "YYYY058"], libelle: o.COMPLIANCE, nuit: true };

test("« Envoyer » prépare le mail avec toutes les saisies en attente, une ligne par code", async ({ page }) => {
  await o.ouvrirTelephone(page, {
    saisies: [
      o.saisie({ ...compliance, nda: "260022222" }),
      o.saisie(),
      o.saisie({ nda: "260033333", partageLe: "2026-12-15T11:00:00.000Z" }) // déjà envoyée
    ]
  });
  const bouton = page.locator("#ecran-scan .btn-envoyer");
  await expect(bouton).toHaveText("Envoyer (2)");
  const mail = await o.lienMail(page, () => bouton.click());
  expect(mail.a).toBe(o.ADRESSE);
  expect(mail.objet).toBe("Actes CCAM - GG - 2 saisies - 15/12/2026");
  const lignes = mail.corps.split("\r\n");
  expect(lignes[0]).toBe(ENTETE);
  expect(lignes.slice(1).map((l) => l.split(";").slice(0, 4).join(";"))).toEqual([
    "260012345;2026-12-15;non;DZQM005",
    "260022222;2026-12-15;oui;GFQP001",
    "260022222;2026-12-15;oui;YYYY058"
  ]);
  // Chaque ligne a ses 9 colonnes, dont l'intitulé officiel (100 caractères au plus).
  for (const l of lignes.slice(1)) {
    const champs = l.split(";");
    expect(champs).toHaveLength(9);
    expect(champs[7]).toBe("GG");
    expect(champs[8].length).toBeGreaterThan(10);
    expect(champs[8].length).toBeLessThanOrEqual(100);
  }
  await expect(bouton).toHaveText("Tout est envoyé");
  await expect(bouton).toBeDisabled();
});

test("export CSV : séparateur ; et guillemets, lisible dans Excel", async ({ page }) => {
  await o.ouvrirTelephone(page, { saisies: [o.saisie({ libelle: 'Acte "test" ; divers' })] });
  await page.locator("#ouvrir-params").click();
  const f = await o.telechargement(page, () => page.locator("#btn-export").click());
  expect(f.nom).toBe("saisies-actes-2026-12-15.csv");
  expect(f.texte.charCodeAt(0)).toBe(0xFEFF); // marque UTF-8, pour les accents dans Excel
  const lignes = o.lignesCsv(f.texte);
  expect(lignes[0]).toBe(ENTETE);
  expect(lignes[1]).toContain('"260012345";"2026-12-15";"non";"DZQM005";"Acte ""test"" ; divers"');
});

test("les saisies envoyées depuis plus de 7 jours sont effacées, jamais les autres", async ({ page }) => {
  await o.ouvrirTelephone(page, {
    quand: "2026-12-20T12:00:00Z",
    saisies: [
      o.saisie({ id: "envoyee-8-jours", partageLe: "2026-12-12T12:00:00.000Z" }),
      o.saisie({ id: "envoyee-6-jours", partageLe: "2026-12-14T12:00:00.000Z" }),
      o.saisie({ id: "ancienne-non-envoyee", date: "2026-10-01", saisiLe: "2026-10-01T12:00:00.000Z" })
    ]
  });
  expect((await o.saisies(page)).map((x) => x.id)).toEqual(["envoyee-6-jours", "ancienne-non-envoyee"]);
});
