// Lecture du numéro de dossier imprimé sur l'étiquette (OCR), quand le code-barres ne porte que l'IPP.
// Tesseract.js est embarqué dans vendor/tesseract (hors ligne, rien n'est envoyé) et n'est chargé
// qu'au premier besoin (~4,5 Mo téléchargés une fois, puis gardés par le navigateur).
(function (racine) {
  "use strict";

  const BASE = new URL("vendor/tesseract/", document.baseURI).href;
  let moteur = null;

  function chargerScript(src) {
    return new Promise((ok, ko) => {
      const s = document.createElement("script");
      s.src = src; s.onload = ok; s.onerror = () => ko(new Error("module OCR introuvable"));
      document.head.appendChild(s);
    });
  }
  function preparer() {
    if (!moteur) {
      moteur = (async () => {
        if (!racine.Tesseract) await chargerScript(BASE + "tesseract.min.js");
        return racine.Tesseract.createWorker("eng", 1 /* LSTM seulement */, {
          workerPath: BASE + "worker.min.js",
          corePath: BASE + "core",
          langPath: BASE + "lang",
          workerBlobURL: false
        });
      })().catch((e) => { moteur = null; throw e; });
    }
    return moteur;
  }

  // Image (Blob, ImageBitmap, vidéo, canvas) -> canvas en niveaux de gris, contraste renforcé,
  // largeur ramenée vers 1800 px (texte d'étiquette lisible sans calcul trop long).
  async function versToile(source) {
    let img = source;
    if (source instanceof Blob) {
      try { img = await createImageBitmap(source, { imageOrientation: "from-image" }); }
      catch (e) {
        img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = URL.createObjectURL(source); });
      }
    }
    const L = img.videoWidth || img.naturalWidth || img.width, H = img.videoHeight || img.naturalHeight || img.height;
    const k = Math.min(2, 1600 / Math.max(L, H));
    const c = document.createElement("canvas");
    c.width = Math.round(L * k); c.height = Math.round(H * k);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height), p = d.data;
    let min = 255, max = 0;
    for (let i = 0; i < p.length; i += 4) {
      const g = (p[i] * 299 + p[i + 1] * 587 + p[i + 2] * 114) / 1000;
      p[i] = g; if (g < min) min = g; if (g > max) max = g;
    }
    const e = Math.max(1, max - min);
    for (let i = 0; i < p.length; i += 4) { const v = (p[i] - min) * 255 / e; p[i] = p[i + 1] = p[i + 2] = v; }
    ctx.putImageData(d, 0, 0);
    return c;
  }

  // Texte reconnu -> numéro de dossier (n chiffres) ou null.
  // 1) un nombre de n chiffres après le mot « dossier » ; 2) sinon le seul nombre de n chiffres du texte.
  function extraireDossier(texte, n) {
    // Corrections usuelles de l'OCR dans les nombres (O -> 0, l/I -> 1, espaces entre chiffres).
    const t = texte.replace(/(?<=\d)[Oo]|[Oo](?=\d)/g, "0").replace(/(?<=\d)[lI|](?=\d)/g, "1");
    const re = new RegExp("dos+i[eé]r[^\\d\\n]{0,20}((?:\\d[ .]?){" + n + "})(?!\\d)", "i");
    const m = t.match(re);
    if (m) { const v = m[1].replace(/\D/g, ""); if (v.length === n) return v; }
    const seuls = (t.match(new RegExp("(?<!\\d)\\d{" + n + "}(?!\\d)", "g")) || []);
    const uniques = [...new Set(seuls)];
    return uniques.length === 1 ? uniques[0] : null;
  }

  async function lireNumeroDossier(source, n) {
    const w = await preparer();
    const toile = await versToile(source);
    const { data } = await w.recognize(toile);
    return { numero: extraireDossier(data.text || "", n), texte: data.text || "" };
  }

  racine.LectureOCR = { preparer, lireNumeroDossier, extraireDossier };
})(window);
