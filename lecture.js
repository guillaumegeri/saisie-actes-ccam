// Lecture d'un code-barres dans une photo, sans passer par un élément <img> :
// image -> pixels en niveaux de gris -> ZXing. Plusieurs essais (taille, rotation, recadrage).
(function (racine) {
  "use strict";

  function lecteurZXing(Z) {
    const hints = new Map();
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [
      Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.DATA_MATRIX,
      Z.BarcodeFormat.QR_CODE, Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.ITF,
      Z.BarcodeFormat.CODABAR, Z.BarcodeFormat.CODE_93, Z.BarcodeFormat.EAN_8,
      Z.BarcodeFormat.PDF_417, Z.BarcodeFormat.AZTEC, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E
    ]);
    const r = new Z.MultiFormatReader();
    r.setHints(hints);
    return { r, hints };
  }

  // gris : Uint8ClampedArray (un octet par pixel), largeur, hauteur. Renvoie le texte ou null.
  function lireGris(Z, gris, largeur, hauteur) {
    const { r, hints } = lecteurZXing(Z);
    const essais = [
      () => new Z.RGBLuminanceSource(gris, largeur, hauteur),
      // Code tenu verticalement : image tournée d'un quart de tour.
      () => { const t = tourner(gris, largeur, hauteur); return new Z.RGBLuminanceSource(t, hauteur, largeur); }
    ];
    for (const fabrique of essais) {
      for (const Binariseur of [Z.HybridBinarizer, Z.GlobalHistogramBinarizer]) {
        try {
          const res = r.decode(new Z.BinaryBitmap(new Binariseur(fabrique())), hints);
          if (res && res.getText()) return res.getText();
        } catch (e) { /* pas trouvé : essai suivant */ }
      }
    }
    return null;
  }

  // Tous les codes d'une image : on lit un code, on le masque (blanc), on relit, etc.
  // Utile quand l'étiquette porte plusieurs codes-barres (IPP, numéro de dossier…).
  function lireTousGris(Z, gris, L, H) {
    const { r, hints } = lecteurZXing(Z);
    const g = new Uint8ClampedArray(gris);
    const trouves = [];
    const nomFormat = (f) => (Z.BarcodeFormat[f] !== undefined && typeof Z.BarcodeFormat[f] === "string") ? Z.BarcodeFormat[f] : String(f);
    for (let n = 0; n < 12; n++) {
      let res = null, tourne = false;
      for (const rot of [false, true]) {
        const src = rot ? new Z.RGBLuminanceSource(tourner(g, L, H), H, L) : new Z.RGBLuminanceSource(g, L, H);
        for (const Binariseur of [Z.HybridBinarizer, Z.GlobalHistogramBinarizer]) {
          try { res = r.decode(new Z.BinaryBitmap(new Binariseur(src)), hints); } catch (e) { res = null; }
          if (res && res.getText()) break;
        }
        if (res && res.getText()) { tourne = rot; break; }
      }
      if (!res) break;
      const texte = res.getText();
      // Même code relu (reste non masqué d'un code 1D haut) : on masque encore, sans le recompter.
      if (!trouves.some((t) => t.texte === texte)) trouves.push({ texte, format: nomFormat(res.getBarcodeFormat()) });
      // Points du code, ramenés dans l'image d'origine.
      const pts = (res.getResultPoints() || []).map((p) => tourne ? [p.getY(), H - 1 - p.getX()] : [p.getX(), p.getY()]);
      if (!pts.length) break;
      let x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0]));
      let y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
      const lw = x1 - x0, lh = y1 - y0;
      if (pts.length <= 2) { // code 1D : une ligne de lecture, on masque une bande autour
        const long = Math.max(lw, lh, 10);
        if (lw >= lh) { x0 -= 0.08 * long; x1 += 0.08 * long; y0 -= 0.1 * long; y1 += 0.1 * long; }
        else { y0 -= 0.08 * long; y1 += 0.08 * long; x0 -= 0.1 * long; x1 += 0.1 * long; }
      } else { const m = 0.15 * Math.max(lw, lh, 10); x0 -= m; x1 += m; y0 -= m; y1 += m; }
      x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
      x1 = Math.min(L - 1, Math.ceil(x1)); y1 = Math.min(H - 1, Math.ceil(y1));
      for (let y = y0; y <= y1; y++) g.fill(255, y * L + x0, y * L + x1 + 1);
    }
    return trouves;
  }

  function tourner(g, L, H) {
    const o = new Uint8ClampedArray(L * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) o[x * H + (H - 1 - y)] = g[y * L + x];
    return o;
  }

  function enGris(rgba) {
    const n = rgba.length / 4;
    const g = new Uint8ClampedArray(n);
    for (let i = 0; i < n; i++) {
      g[i] = (rgba[4 * i] * 299 + rgba[4 * i + 1] * 587 + rgba[4 * i + 2] * 114) / 1000;
    }
    return g;
  }

  // Lit un code dans une image, une vidéo ou un bitmap, sur une liste de cadres [x, y, l, h, tailleMax].
  let toile = null, ctx = null;
  function lireDansSource(source, L, H, cadres) {
    const Z = racine.ZXing;
    if (!toile) { toile = document.createElement("canvas"); ctx = toile.getContext("2d", { willReadFrequently: true }); }
    for (const [x, y, l, h, max] of cadres) {
      const k = Math.min(1, max / Math.max(l, h));
      toile.width = Math.max(1, Math.round(l * k));
      toile.height = Math.max(1, Math.round(h * k));
      ctx.drawImage(source, x, y, l, h, 0, 0, toile.width, toile.height);
      const pix = ctx.getImageData(0, 0, toile.width, toile.height).data;
      const texte = lireGris(Z, enGris(pix), toile.width, toile.height);
      if (texte) return texte;
    }
    return null;
  }

  // Navigateur : fichier image -> texte du code, ou null.
  async function ouvrirImage(fichier) {
    let source;
    try {
      // Respecte l'orientation de la photo (EXIF) quand le navigateur le permet.
      source = await createImageBitmap(fichier, { imageOrientation: "from-image" });
    } catch (e) {
      source = await new Promise((ok, ko) => {
        const img = new Image();
        img.onload = () => ok(img);
        img.onerror = ko;
        img.src = URL.createObjectURL(fichier);
      });
    }
    return source;
  }
  async function lireCodeDansPhoto(fichier) {
    const source = await ouvrirImage(fichier);
    const L = source.width, H = source.height;
    // Image entière à plusieurs tailles, puis zone centrale (le code est souvent au centre).
    return lireDansSource(source, L, H, [
      [0, 0, L, H, 1600], [0, 0, L, H, 1000], [0, 0, L, H, 2400],
      [L * 0.15, H * 0.25, L * 0.7, H * 0.5, 1600]
    ]);
  }

  // Photo : tous les codes trouvés [{ texte, format }], sans doublon.
  async function lireCodesDansPhoto(fichier, tailles) {
    const Z = racine.ZXing;
    const source = await ouvrirImage(fichier);
    const L = source.width, H = source.height;
    if (!toile) { toile = document.createElement("canvas"); ctx = toile.getContext("2d", { willReadFrequently: true }); }
    const tous = [];
    for (const max of (tailles || [1600])) {
      const k = Math.min(1, max / Math.max(L, H));
      toile.width = Math.max(1, Math.round(L * k)); toile.height = Math.max(1, Math.round(H * k));
      ctx.drawImage(source, 0, 0, L, H, 0, 0, toile.width, toile.height);
      const pix = ctx.getImageData(0, 0, toile.width, toile.height).data;
      lireTousGris(Z, enGris(pix), toile.width, toile.height).forEach((c) => {
        if (!tous.some((t) => t.texte === c.texte)) tous.push(c);
      });
    }
    return tous;
  }

  // Vidéo en direct : une image, bande centrale du viseur (rapide), en alternant les tailles.
  let tour = 0;
  function lireImageVideo(video) {
    const L = video.videoWidth, H = video.videoHeight;
    if (!L || !H) return null;
    tour++;
    const bande = [0, H * 0.3, L, H * 0.4, tour % 2 ? 1280 : 900];
    const centre = [L * 0.1, H * 0.15, L * 0.8, H * 0.7, 1000];
    return lireDansSource(video, L, H, tour % 3 === 0 ? [centre] : [bande]);
  }

  racine.LectureCode = { lireGris, lireTousGris, enGris, lireCodeDansPhoto, lireCodesDansPhoto, lireImageVideo };
})(typeof window !== "undefined" ? window : globalThis);
