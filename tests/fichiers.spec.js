// Cohérence des fichiers : erreurs faciles à faire en modifiant la liste des actes, le catalogue ou la version.
const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");

const RACINE = path.join(__dirname, "..");
const lireTexte = (f) => fs.readFileSync(path.join(RACINE, f), "utf8");
// Exécute un script de données (actes.js, ccam-data.js), qui remplit « window ».
function charger(f) { const window = {}; new Function("window", lireTexte(f))(window); return window; }

const favoris = charger("actes.js").FAVORIS.flatMap((f) => f.actes);
const catalogue = new Map(lireTexte("ccam.txt").split("\n").filter(Boolean).map((l) => l.split("\t")));

test("actes.js : identifiants uniques, libellés et codes remplis", () => {
  const ids = favoris.map((a) => a.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const a of favoris) {
    expect(a.id, JSON.stringify(a)).toBeTruthy();
    expect(a.libelle, a.id).toBeTruthy();
    expect(a.codes.length, a.id).toBeGreaterThan(0);
  }
});

test("actes.js : chaque code existe dans le catalogue CCAM", () => {
  const absents = favoris.flatMap((a) => a.codes).filter((c) => !catalogue.has(c));
  expect(absents).toEqual([]);
});

test("ccam.txt : une ligne « code, tabulation, libellé » par acte, sans code en double", () => {
  const lignes = lireTexte("ccam.txt").split("\n").filter(Boolean);
  expect(lignes.filter((l) => !/^[A-Z]{4}\d{3}\t\S/.test(l))).toEqual([]);
  expect(catalogue.size).toBe(lignes.length);
  expect(lignes.length).toBeGreaterThan(8000);
});

test("ccam-data.js est la copie exacte de ccam.txt", () => {
  expect(charger("ccam-data.js").CCAM_TEXTE === lireTexte("ccam.txt"), "régénérer ccam-data.js (voir README)").toBe(true);
});

test("même numéro de version dans app.js, index.html et sw.js", () => {
  const version = lireTexte("app.js").match(/const VERSION = "v(\d+)"/)[1];
  expect(lireTexte("sw.js").match(/actes-ccam-v(\d+)/)[1]).toBe(version);
  const html = lireTexte("index.html");
  const versions = [...html.matchAll(/\?v=(\d+)/g)].map((m) => m[1]);
  expect(versions.length).toBeGreaterThan(0);
  expect(new Set(versions)).toEqual(new Set([version]));
  expect(html.match(/id="diag"[^>]*>v(\d+)</)[1]).toBe(version);
});

test("les fichiers cités par les pages, le manifeste et sw.js existent", () => {
  const cites = [...lireTexte("sw.js").match(/FICHIERS = \[([\s\S]*?)\]/)[1].matchAll(/"\.\/([^"]*)"/g)].map((m) => m[1]);
  for (const page of fs.readdirSync(RACINE).filter((f) => f.endsWith(".html"))) {
    for (const m of lireTexte(page).matchAll(/(?:src|href)="([^"#]+)"/g)) if (!/^[a-z]+:/.test(m[1])) cites.push(m[1].split("?")[0]);
  }
  JSON.parse(lireTexte("manifest.webmanifest")).icons.forEach((i) => cites.push(i.src));
  expect(cites.filter((f) => f && !fs.existsSync(path.join(RACINE, f)))).toEqual([]);
});
