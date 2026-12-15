// Lecture d'un code-barres dans une photo, sans passer par un élément <img> :
// image -> pixels en niveaux de gris -> ZXing. Plusieurs essais (taille, rotation, recadrage).
(function (racine) {
  "use strict";

  function lecteurZXing(Z) {
    const hints = new Map();
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [
      Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.DATA_MATRIX,
      Z.BarcodeFormat.QR_CODE, Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.ITF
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

  // Navigateur : fichier image -> texte du code, ou null.
  async function lireCodeDansPhoto(fichier) {
    const Z = racine.ZXing;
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
    const L = source.width, H = source.height;
    // Image entière à plusieurs tailles, puis zone centrale (le code est souvent au centre).
    const cadres = [
      [0, 0, L, H, 1600], [0, 0, L, H, 1000], [0, 0, L, H, 2400],
      [L * 0.15, H * 0.25, L * 0.7, H * 0.5, 1600]
    ];
    const toile = document.createElement("canvas");
    const ctx = toile.getContext("2d", { willReadFrequently: true });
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

  racine.LectureCode = { lireGris, enGris, lireCodeDansPhoto };
})(typeof window !== "undefined" ? window : globalThis);
