// Lecture de l'étiquette : texte reconnu, code-barres, et scan complet avec une caméra simulée.
const { test, expect } = require("@playwright/test");
const o = require("./outils");
test.use(o.TELEPHONE);

test.describe("numéro de dossier dans le texte reconnu", () => {
  const cas = [
    ["après « dossier »", "IPP : 123456\nN° dossier : 260012345", "260012345"],
    ["avec un autre nombre de 9 chiffres", "Tel 612345678\nN° dossier 260012345", "260012345"],
    ["espaces entre les chiffres", "N° dossier 260 012 345", "260012345"],
    ["O et l lus à la place de 0 et 1", "N° dossier : 26OO12345", "260012345"],
    ["numéro seul, sans le mot dossier", "260012345", "260012345"],
    ["deux numéros possibles : aucun choix", "260012345\n260054321", null],
    ["IPP seul", "IPP 123456", null],
    ["10 chiffres", "N° dossier 2600123456", null]
  ];
  for (const [nom, texte, attendu] of cas) {
    test(nom, async ({ page }) => {
      await o.ouvrirTelephone(page);
      expect(await page.evaluate((t) => window.LectureOCR.extraireDossier(t, 9), texte)).toBe(attendu);
    });
  }
});

// Remplace la caméra par une image fixe : un texte imprimé, ou un code-barres Code 128.
async function simulerCamera(page, { texte, code }) {
  await page.evaluate(({ texte, code }) => {
    const c = document.createElement("canvas");
    c.width = 1080; c.height = 1920;
    const x = c.getContext("2d");
    const dessiner = () => {
      x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = "#000";
      if (texte) {
        x.font = "bold 64px Arial, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
        x.fillText(texte, c.width / 2, c.height / 2);
      }
      if (code) {
        const valeurs = [104, ...[...code].map((l) => l.charCodeAt(0) - 32)];
        valeurs.push(valeurs.reduce((s, v, i) => s + v * Math.max(1, i), 0) % 103, 106);
        const barres = valeurs.flatMap((v) => [...window.ZXing.Code128Reader.CODE_PATTERNS[v]]);
        const module = 5;
        let px = (c.width - module * barres.reduce((s, b) => s + b, 0)) / 2;
        barres.forEach((l, i) => { if (i % 2 === 0) x.fillRect(px, c.height / 2 - 120, l * module, 240); px += l * module; });
      }
    };
    dessiner();
    setInterval(dessiner, 50); // une vidéo a besoin d'images régulières
    navigator.mediaDevices.getUserMedia = async () => c.captureStream(20);
  }, { texte, code });
}

test("scan du numéro imprimé : proposé, mais ouvert seulement après « Valider »", async ({ page }) => {
  test.slow(); // le module de lecture se charge (environ 5 Mo)
  await o.ouvrirTelephone(page);
  await simulerCamera(page, { texte: "N° dossier : 260012345" });
  await page.locator("#btn-scan").click();
  await expect(page.locator("#nda")).toHaveValue("260012345", { timeout: 60000 });
  await expect(page.locator("#etat-photo")).toContainText("Vérifiez-le");
  await expect(page.locator("#ecran-actes")).toBeHidden();
  await expect(page.locator(".viseur")).toBeHidden(); // caméra arrêtée
  await page.locator("#form-nda button[type=submit]").click();
  await expect(page.locator("#ecran-actes .nda-affiche")).toHaveText("NDA 260012345");
});

test("un code-barres contenant le numéro de dossier ouvre le séjour", async ({ page }) => {
  await o.ouvrirTelephone(page);
  await simulerCamera(page, { code: "260012345" });
  await page.locator("#btn-scan").click();
  await expect(page.locator("#ecran-actes .nda-affiche")).toHaveText("NDA 260012345", { timeout: 20000 });
});

test("le code-barres de l'IPP est lu mais n'ouvre pas de séjour", async ({ page }) => {
  await o.ouvrirTelephone(page);
  await simulerCamera(page, { code: "123456" });
  await page.locator("#btn-scan").click();
  await expect(page.locator("#diag")).toContainText("« 123456 »", { timeout: 20000 });
  await expect(page.locator("#ecran-scan")).toBeVisible();
  await expect(page.locator("#nda")).toHaveValue("");
});

test("caméra refusée : message clair, saisie manuelle possible", async ({ page }) => {
  await o.ouvrirTelephone(page);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("refus", "NotAllowedError"); };
  });
  await page.locator("#btn-scan").click();
  await expect(page.locator("#scan-info")).toContainText("Accès à la caméra refusé");
  await o.ouvrirDossier(page);
});
