// Prototype : saisie des actes CCAM par numéro de dossier (NDA).
// Données stockées uniquement dans ce navigateur (localStorage). Données fictives seulement.
(function () {
  "use strict";

  const CLE = "ccam-saisies-v1";
  const $ = (sel) => document.querySelector(sel);
  const ecrans = { scan: $("#ecran-scan"), actes: $("#ecran-actes"), recap: $("#ecran-recap"), params: $("#ecran-params") };

  const etat = { nda: "", selection: new Map(), nuit: false };

  // ---------- Stockage ----------
  function lire() {
    try { return JSON.parse(localStorage.getItem(CLE)) || []; } catch (e) { return []; }
  }
  function ecrire(saisies) { localStorage.setItem(CLE, JSON.stringify(saisies)); }

  const actesParId = {};
  window.FAVORIS.forEach((f) => f.actes.forEach((a) => { actesParId[a.id] = a; }));

  function aujourdHui() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function dateLisible(iso) {
    const [a, m, j] = iso.split("-").map(Number);
    const d = new Date(a, m - 1, j);
    const jour = d.toLocaleDateString("fr-FR", { weekday: "long" });
    return jour.charAt(0).toUpperCase() + jour.slice(1) + " " + String(j).padStart(2, "0") + "/" + String(m).padStart(2, "0") + "/" + a;
  }
  // Anciennes saisies : champ "code" unique.
  function codesDe(s) { return s.codes || (s.code ? [s.code] : []); }
  function saisiesSejour(nda) { return lire().filter((s) => s.nda === nda && !s.annuleLe); }

  // ---------- Navigation ----------
  function aller(nom) {
    Object.entries(ecrans).forEach(([k, el]) => { el.hidden = k !== nom; });
    if (nom !== "scan") arreterScan();
    if (nom === "actes") afficherActes();
    if (nom === "recap") afficherRecap();
    majBoutonsEnvoi();
    if (nom === "scan") {
      $("#nda").value = ""; $("#confirmation").hidden = true; $("#form-nda").classList.remove("a-verifier");
      if (document.body.classList.contains("mode-pc")) setTimeout(() => $("#nda").focus(), 0);
    }
  }
  document.addEventListener("click", (e) => {
    const cible = e.target.closest("[data-aller]");
    if (cible) aller(cible.dataset.aller);
  });

  // Sécurité sur le numéro : seul un NDA au bon format ouvre un séjour. Les autres codes de
  // l'étiquette (IPP, etc.) sont refusés et l'on invite à rescanner. Format modifiable ici.
  // Numéro de dossier : 9 chiffres (l'IPP, 6 chiffres, est refusé).
  const NB_CHIFFRES_NDA = 9;
  const FORMAT_NDA = new RegExp("^\\d{" + NB_CHIFFRES_NDA + "}$");
  const FORMAT_NDA_TEXTE = NB_CHIFFRES_NDA + " chiffres";
  function ndaValide(t) { return FORMAT_NDA.test(String(t == null ? "" : t).trim()); }
  // Un code-barres contient une seule chaîne, qui peut réunir plusieurs numéros ou un préfixe.
  // On garde le code s'il contient exactement une suite isolée de 9 chiffres, et on l'en extrait.
  function extraireNda(brut) {
    const t = String(brut == null ? "" : brut).trim();
    if (ndaValide(t)) return t;
    const suites = t.match(new RegExp("(?<!\\d)\\d{" + NB_CHIFFRES_NDA + "}(?!\\d)", "g")) || [];
    return suites.length === 1 ? suites[0] : null;
  }
  // Contenu brut affiché tel quel, caractères invisibles rendus visibles (⟨GS⟩, ⟨0D⟩…).
  function visible(t) {
    return String(t).replace(/[\x00-\x1f\x7f]/g, (c) => c === "\x1d" ? "⟨GS⟩" : "⟨" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0") + "⟩");
  }
  function noterBrut(brut, format) {
    const t = (format ? format + " " : "") + "« " + visible(brut) + " » (" + String(brut).length + " car.)";
    if (!diag.codes.includes(t)) diag.codes = [t].concat(diag.codes).slice(0, 4);
  }
  // Photo / capture : tous les codes de l'image ; on garde celui qui contient le numéro de dossier.
  async function traiterImage(fichier, etatPhoto) {
    // La lecture du texte imprimé (dans un processus à part) démarre tout de suite, en même temps
    // que celle des codes-barres : le code-barres de l'étiquette ne porte que l'IPP.
    etatPhoto.hidden = false;
    etatPhoto.textContent = messageOcr();
    diag.photo = "photo";
    const ocr = lireDossierImprime(fichier);
    let codes = [];
    try { codes = await window.LectureCode.lireCodesDansPhoto(fichier, [1600]); } catch (e) { /* on garde l'OCR */ }
    codes.forEach((c) => noterBrut(c.texte, c.format));
    afficherDiag();
    const bon = codes.find((c) => extraireNda(c.texte));
    if (bon) { etatPhoto.hidden = true; lu(extraireNda(bon.texte)); return true; }
    const numero = await ocr;
    if (numero) { proposer(numero); return true; }
    etatPhoto.textContent = "Numéro de dossier non lu sur la photo" +
      (codes.length ? " (code-barres lu : « " + visible(codes[0].texte).slice(0, 20) + " », ce n'est pas le dossier)" : "") +
      ". Reprenez la photo plus près, texte bien net et à plat, ou saisissez le numéro.";
    return true;
  }

  // ---------- Numéro de dossier imprimé (OCR) ----------
  let ocrPret = false, ocrEnCours = false, dernierOcr = 0;
  function messageOcr() {
    return "Lecture du numéro de dossier imprimé sur l'étiquette…" +
      (ocrPret ? "" : " (première fois : chargement du module de lecture, environ 5 Mo, quelques secondes)");
  }
  async function lireDossierImprime(source) {
    try {
      const r = await window.LectureOCR.lireNumeroDossier(source, NB_CHIFFRES_NDA);
      ocrPret = true;
      localStorage.setItem("ccam-ocr", "1");
      diag.ocr = r.numero ? "n° lu " + r.numero : "rien (" + visible(r.texte.replace(/\s+/g, " ").trim()).slice(0, 60) + ")";
      afficherDiag();
      return r.numero;
    } catch (e) {
      diag.erreur = "OCR : " + (e.message || e); afficherDiag();
      return null;
    }
  }
  // Image nette pour lire le texte : vraie photo de la caméra (pleine résolution, mise au point)
  // quand le navigateur le permet, sinon l'image vidéo du moment.
  async function photoHauteResolution(video) {
    diag.photo = "";
    const p = piste();
    if (p && "ImageCapture" in window) {
      try {
        const blob = await Promise.race([
          new window.ImageCapture(p).takePhoto(),
          new Promise((_, ko) => setTimeout(() => ko(new Error("délai photo")), 3000))
        ]);
        if (blob && blob.size) { diag.photo = "photo HD"; return blob; }
      } catch (e) { diag.photo = "image vidéo (" + (e.message || e.name) + ")"; }
    }
    const c = document.createElement("canvas");
    c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext("2d").drawImage(video, 0, 0);
    if (!diag.photo) diag.photo = "image vidéo";
    return c;
  }
  // Le module de lecture, s'il a déjà servi sur ce téléphone, est préparé dès le début du scan.
  function prechargerOcr() {
    if (localStorage.getItem("ccam-ocr") === "1" && window.LectureOCR) window.LectureOCR.preparer().then(() => { ocrPret = true; }).catch(() => {});
  }
  // Numéro lu par OCR : jamais validé seul. Il est placé dans le champ, à vérifier puis Valider.
  function proposer(numero) {
    arreterScan();
    const etatPhoto = $("#etat-photo");
    $("#nda").value = numero;
    etatPhoto.textContent = "N° de dossier lu sur l'étiquette : " + numero + ". Vérifiez-le (corrigez si besoin), puis touchez Valider.";
    etatPhoto.hidden = false;
    $("#form-nda").classList.add("a-verifier");
    $("#form-nda").scrollIntoView({ block: "center", behavior: "smooth" });
    $("#form-nda button[type=submit]").focus({ preventScroll: true });
    $("#scan-info").textContent = "N° de dossier lu : vérifiez-le ci-dessous.";
  }
  function messageRefus(t) {
    return "Code lu « " + String(t).trim().slice(0, 30) + " » : ce n'est pas un NDA (" + FORMAT_NDA_TEXTE +
      "). Rescannez en visant le code-barres du NDA, ou saisissez-le.";
  }
  function ouvrirSejour(nda) {
    const propre = String(nda).trim();
    if (!ndaValide(propre)) return false;
    etat.nda = propre;
    etat.selection = new Map();
    etat.nuit = false;
    $("#date").value = aujourdHui();
    document.querySelectorAll(".nda-affiche").forEach((el) => { el.textContent = "NDA " + propre; });
    aller("actes");
  }

  // ---------- Écran 1 : scan ----------
  // Lecture en direct : on analyse nous-mêmes les images de la caméra (même lecture que la photo),
  // ou avec le lecteur natif du navigateur quand il existe (Chrome Android).
  let flux = null, boucle = null, enCours = false;
  let cameras = [];      // caméras arrière disponibles
  let basculerPrincipal = false; // passer une fois sur l'objectif principal une fois les caméras connues
  let indexCamera = -1;  // -1 = laisser le navigateur choisir la caméra arrière
  let detecteurNatif = null;
  const VERSION = "v34";
  const diag = { images: 0, natif: "?", erreur: "", debut: 0, codes: [], ocr: "" };
  function afficherDiag() {
    const v = $("#video");
    const p = piste();
    const reglages = p && p.getSettings ? p.getSettings() : {};
    $("#diag").textContent = VERSION + " · images analysées : " + diag.images +
      " · vidéo " + (v.videoWidth || 0) + "×" + (v.videoHeight || 0) +
      " · lecteur natif : " + diag.natif +
      (reglages.focusMode ? " · mise au point : " + reglages.focusMode : "") +
      (diag.codes.length ? " · codes lus : " + diag.codes.join(" | ") : "") +
      (diag.ocr ? " · texte (" + (diag.photo || "photo") + ") : " + diag.ocr : "") +
      (diag.erreur ? " · erreur : " + diag.erreur : "");
  }
  function arreterScan() {
    if (boucle) { clearTimeout(boucle); boucle = null; }
    enCours = false;
    document.body.classList.remove("scan-actif");
    const vis = document.querySelector(".viseur"); if (vis) vis.hidden = true;
    if (flux) { flux.getTracks().forEach((t) => t.stop()); flux = null; }
    $("#video").srcObject = null;
  }
  function lu(texte) {
    if (navigator.vibrate) navigator.vibrate(80);
    arreterScan();
    $("#scan-info").textContent = "Lu : " + texte;
    ouvrirSejour(texte);
  }
  function piste() { return flux ? flux.getVideoTracks()[0] : null; }
  // Mise au point continue et léger zoom quand le navigateur le permet (surtout Android) :
  // le zoom permet de tenir le téléphone plus loin, à une distance où la mise au point se fait.
  async function reglerCamera() {
    const p = piste();
    if (!p || !p.getCapabilities) return;
    const cap = p.getCapabilities();
    const avance = {};
    if (cap.focusMode && cap.focusMode.includes("continuous")) avance.focusMode = "continuous";
    if (cap.zoom) avance.zoom = Math.min(cap.zoom.max, Math.max(cap.zoom.min, 2));
    if (Object.keys(avance).length) { try { await p.applyConstraints({ advanced: [avance] }); } catch (e) { /* ignoré */ } }
  }
  async function listerCameras() {
    try {
      const tous = await navigator.mediaDevices.enumerateDevices();
      const video = tous.filter((d) => d.kind === "videoinput");
      const arriere = video.filter((d) => !/front|avant|user|facetime/i.test(d.label));
      cameras = arriere.length ? arriere : video;
      // Android : « camera2 0 » est en général l'objectif principal (le mieux mis au point de près).
      if (indexCamera < 0) {
        const principal = cameras.findIndex((d) => /camera2 0\b|camera 0\b/i.test(d.label));
        const actuel = piste() && piste().getSettings ? piste().getSettings().deviceId : null;
        if (principal >= 0 && cameras[principal].deviceId !== actuel) { indexCamera = principal; basculerPrincipal = true; }
      }
    } catch (e) { cameras = []; }
  }
  async function preparerNatif() {
    if (detecteurNatif !== null) return;
    if (!("BarcodeDetector" in window)) { detecteurNatif = false; diag.natif = "non"; return; }
    try {
      const dispo = await window.BarcodeDetector.getSupportedFormats();
      const voulus = ["code_128", "code_39", "data_matrix", "qr_code", "ean_13", "itf", "codabar", "code_93", "ean_8", "pdf417", "aztec", "upc_a", "upc_e"].filter((f) => dispo.includes(f));
      detecteurNatif = voulus.length ? new window.BarcodeDetector({ formats: voulus }) : false;
    } catch (e) { detecteurNatif = false; }
    diag.natif = detecteurNatif ? "oui" : "non";
  }
  async function analyser() {
    if (!flux || enCours) return;
    enCours = true;
    const video = $("#video");
    let texte = null, ignore = null;
    try {
      if (detecteurNatif) {
        try {
          // Certains navigateurs (ex. Samsung Internet) peuvent ne jamais répondre : délai max 700 ms.
          const codes = await Promise.race([
            detecteurNatif.detect(video),
            new Promise((_, ko) => setTimeout(() => ko(new Error("délai dépassé")), 700))
          ]);
          codes.forEach((c) => noterBrut(c.rawValue, c.format));
          const bon = codes.find((c) => extraireNda(c.rawValue));
          if (bon) texte = extraireNda(bon.rawValue); else if (codes.length) ignore = codes[0].rawValue;
        } catch (e) { diag.erreur = "natif : " + (e.message || e.name); detecteurNatif = false; diag.natif = "en panne"; }
      }
      if (!texte) {
        const t = window.LectureCode.lireImageVideo(video);
        if (t) noterBrut(t);
        if (t && extraireNda(t)) texte = extraireNda(t); else if (t) ignore = t;
      }
      diag.images++;
    } catch (e) { diag.erreur = e.message || e.name || String(e); }
    enCours = false;
    afficherDiag();
    if (texte) { lu(texte); return; }
    if (flux) boucle = setTimeout(analyser, 150);
  }
  // Scan direct du numéro imprimé : lecture du texte en continu dans le bandeau du viseur (gros plan
  // sur le numéro), sans attendre de code-barres. Le même numéro doit être lu deux fois de suite
  // avant d'être proposé (évite une lecture erronée sur une image floue).
  function zoneDuCadre(video) {
    const vw = video.videoWidth, vh = video.videoHeight;
    const rv = video.getBoundingClientRect(), rc = $(".cadre").getBoundingClientRect();
    if (!vw || !rv.width || !rc.width) return [0, vh * 0.3, vw, vh * 0.4];
    const k = Math.max(rv.width / vw, rv.height / vh); // object-fit: cover
    const ox = (rv.width - vw * k) / 2, oy = (rv.height - vh * k) / 2;
    const x = (rc.left - rv.left - ox) / k, y = (rc.top - rv.top - oy) / k;
    const l = rc.width / k, h = rc.height / k;
    const x0 = Math.max(0, x), y0 = Math.max(0, y);
    return [x0, y0, Math.min(vw - x0, l), Math.min(vh - y0, h)];
  }
  async function lireNumeroEnDirect(jeton) {
    if (!window.LectureOCR) return;
    let precedent = null;
    const actif = () => flux && jeton === jetonScan && !ecrans.scan.hidden;
    if (!ocrPret) $("#scan-info").textContent = "Préparation de la lecture du numéro… (première fois : environ 5 Mo)";
    try { await window.LectureOCR.preparer(); ocrPret = true; localStorage.setItem("ccam-ocr", "1"); }
    catch (e) { diag.erreur = "OCR : " + (e.message || e); afficherDiag(); return; }
    if (actif()) $("#scan-info").textContent = "Cadrez en gros plan le numéro de dossier imprimé dans le bandeau.";
    const c = document.createElement("canvas");
    while (actif()) {
      const v = $("#video");
      if (v.videoWidth) {
        const [x, y, l, h] = zoneDuCadre(v);
        c.width = Math.round(l); c.height = Math.round(h);
        c.getContext("2d").drawImage(v, x, y, l, h, 0, 0, c.width, c.height);
        diag.photo = "direct";
        let r = null;
        try { r = await window.LectureOCR.lireNumeroDossier(c, NB_CHIFFRES_NDA); } catch (e) { diag.erreur = "OCR : " + (e.message || e); }
        if (!actif()) return;
        if (r) {
          diag.ocr = r.numero ? "n° lu " + r.numero : "rien (" + visible(r.texte.replace(/\s+/g, " ").trim()).slice(0, 40) + ")";
          afficherDiag();
          if (r.numero && r.numero === precedent) { proposer(r.numero); return; }
          precedent = r.numero || null;
          if (r.numero) $("#scan-info").textContent = "Numéro repéré, ne bougez plus…";
        }
      }
      await new Promise((ok) => setTimeout(ok, 150));
    }
  }
  // Chaque démarrage reçoit un numéro : si un autre démarrage (double appui, changement
  // d'objectif) arrive pendant l'ouverture de la caméra, l'ancien s'efface sans erreur.
  let jetonScan = 0;
  async function demarrerScan() {
    const info = $("#scan-info");
    const jeton = ++jetonScan;
    arreterScan();
    prechargerOcr();
    diag.erreur = "";
    document.body.classList.add("scan-actif");
    $(".viseur").hidden = false;
    $(".viseur").scrollIntoView({ block: "start", behavior: "smooth" });
    info.textContent = "Cadrez en gros plan le numéro de dossier imprimé dans le bandeau. Touchez l'image pour la mise au point.";
    // Plusieurs essais : certains téléphones (1re autorisation caméra, Samsung Internet) renvoient
    // un flux qui ne démarre jamais, ou refusent la haute résolution. On réessaie plus simplement.
    const base = indexCamera >= 0 && cameras[indexCamera]
      ? { deviceId: { exact: cameras[indexCamera].deviceId } } : { facingMode: { ideal: "environment" } };
    const essais = [
      Object.assign({ width: { ideal: 1920 }, height: { ideal: 1080 } }, base),
      Object.assign({}, base),
      true
    ];
    let derniere = null;
    for (let i = 0; i < essais.length; i++) {
      try {
        const nouveau = await navigator.mediaDevices.getUserMedia({ video: essais[i], audio: false });
        if (jeton !== jetonScan) { nouveau.getTracks().forEach((t) => t.stop()); return; }
        flux = nouveau;
        const v = $("#video");
        v.srcObject = flux;
        // play() peut rester en attente indéfiniment si aucune image n'arrive : on ne l'attend
        // pas plus de 1,5 s. AbortError (« interrompu par un nouveau chargement ») : sans gravité.
        try { await Promise.race([v.play(), new Promise((ok) => setTimeout(ok, 1500))]); } catch (e) {
          if (e.name !== "AbortError") throw e;
        }
        // La vidéo doit vraiment démarrer (images reçues) dans les 3 s, sinon essai suivant.
        const t0 = Date.now();
        while (!v.videoWidth && Date.now() - t0 < 3000) {
          await new Promise((ok) => setTimeout(ok, 100));
          if (jeton !== jetonScan) return;
          if (v.paused) v.play().catch(() => { /* on réessaie */ });
        }
        if (!v.videoWidth) throw new Error("la vidéo ne démarre pas (essai " + (i + 1) + ")");
        if (jeton !== jetonScan) return;
        await reglerCamera();
        await listerCameras();
        if (basculerPrincipal) { basculerPrincipal = false; demarrerScan(); return; }
        await preparerNatif();
        diag.erreur = i ? "démarrage au " + (i + 1) + "e essai" : "";
        analyser();
        lireNumeroEnDirect(jeton);
        return;
      } catch (err) {
        if (jeton !== jetonScan) return;
        derniere = err;
        if (flux) { flux.getTracks().forEach((t) => t.stop()); flux = null; }
        $("#video").srcObject = null;
        // Autorisation refusée : inutile de réessayer.
        if (err && (err.name === "NotAllowedError" || err.name === "SecurityError")) break;
      }
    }
    diag.erreur = derniere ? (derniere.name ? derniere.name + " : " : "") + (derniere.message || "") : "inconnue";
    afficherDiag();
    info.textContent = derniere && derniere.name === "NotAllowedError"
      ? "Accès à la caméra refusé. Autorisez la caméra pour ce site dans les réglages du navigateur, ou utilisez la photo."
      : "La caméra ne démarre pas. Touchez à nouveau « Scanner l'étiquette », ou utilisez la photo.";
    arreterScan();
  }
  // Ouverture de l'accueil : si la caméra est déjà autorisée, le scan démarre tout seul.
  async function scanAuto() {
    try {
      if (!navigator.permissions || !navigator.permissions.query) return;
      const p = await navigator.permissions.query({ name: "camera" });
      if (p.state === "granted" && !ecrans.scan.hidden && !flux) demarrerScan();
    } catch (e) { /* navigateur sans cette information : appui sur Scanner */ }
  }
  $("#btn-scan").addEventListener("click", demarrerScan);
  // Toucher l'image : nouvelle mise au point (si le navigateur le permet).
  $(".viseur").addEventListener("click", async () => {
    const p = piste();
    if (!p || !p.getCapabilities) return;
    const cap = p.getCapabilities();
    if (cap.focusMode && cap.focusMode.includes("single-shot")) {
      try {
        await p.applyConstraints({ advanced: [{ focusMode: "single-shot" }] });
        setTimeout(reglerCamera, 1500);
      } catch (e) { /* ignoré */ }
    }
  });

  $("#form-nda").addEventListener("submit", (e) => {
    e.preventDefault();
    $("#form-nda").classList.remove("a-verifier");
    const etatPhoto = $("#etat-photo");
    if (!ndaValide($("#nda").value)) {
      etatPhoto.textContent = "Le NDA doit comporter " + FORMAT_NDA_TEXTE + ". Vérifiez le numéro saisi.";
      etatPhoto.hidden = false;
      return;
    }
    etatPhoto.hidden = true;
    ouvrirSejour($("#nda").value);
  });

  // ---------- Écran 2 : actes ----------
  // Doublon = même dossier, même acte, même date et même créneau (un acte de jour et le même acte
  // de nuit le même jour sont tous deux possibles).
  function dejaSaisis(date, nuit) {
    return new Set(saisiesSejour(etat.nda).filter((s) => s.date === date && !!s.nuit === !!nuit).map((s) => s.acteId));
  }
  function dejaAutreCreneau(date, nuit) {
    return dejaSaisis(date, !nuit);
  }
  // La sélection est une liste d'actes en attente, chacun avec sa date et son créneau :
  // on peut donc cocher la même échographie hier puis aujourd'hui avant d'enregistrer.
  function cleSel(date, nuit, id) { return date + "|" + (nuit ? "N" : "J") + "|" + id; }
  function dateCourte(d) { const [a, m, j] = d.split("-"); return j + "/" + m + "/" + a; }
  function puceActe(acte, date, deja, avecCode) {
    const cle = cleSel(date, etat.nuit, acte.id);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "puce";
    b.setAttribute("aria-pressed", String(etat.selection.has(cle)));
    if (avecCode) {
      const c = document.createElement("strong");
      c.className = "code";
      c.textContent = acte.codes.join(" + ") + " ";
      b.appendChild(c);
    }
    b.appendChild(document.createTextNode(acte.libelle));
    if (deja.has(acte.id)) {
      const t = document.createElement("span");
      t.className = "deja";
      t.textContent = etat.nuit ? "déjà saisi (nuit)" : "déjà saisi (jour)";
      b.appendChild(t);
    }
    b.addEventListener("click", () => {
      actesParId[acte.id] = acte;
      if (etat.selection.has(cle)) etat.selection.delete(cle);
      else etat.selection.set(cle, { date: date, nuit: etat.nuit, acteId: acte.id });
      afficherActes();
    });
    return b;
  }

  // ---------- Recherche dans le catalogue CCAM complet ----------
  // ccam.txt (code<TAB>libellé, ~140 Ko compressé) n'est chargé qu'au premier usage de la recherche,
  // puis gardé hors ligne par le service worker : l'ouverture de l'appli n'est pas ralentie.
  let catalogue = null, chargement = null, libellesParCode = null;
  const sansAccent = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/[’‘]/g, "'");
  function chargerCatalogue() {
    if (catalogue) return Promise.resolve(catalogue);
    if (!chargement) {
      chargement = fetch("ccam.txt?v=" + VERSION.slice(1)).then((r) => {
        if (!r.ok) throw new Error(r.status);
        return r.text();
      }).catch(catalogueParScript).then((t) => {
        catalogue = t.split("\n").filter(Boolean).map((l) => {
          const i = l.indexOf("\t");
          const code = l.slice(0, i), libelle = l.slice(i + 1);
          return { code, libelle, cherche: code.toLowerCase() + " " + sansAccent(libelle) };
        });
        return catalogue;
      }).catch((e) => { chargement = null; throw e; });
    }
    return chargement;
  }
  // Appli ouverte depuis une copie locale (file://, dossier partagé) : le navigateur refuse fetch,
  // on charge alors le même catalogue sous forme de script (ccam-data.js).
  function catalogueParScript() {
    if (window.CCAM_TEXTE) return Promise.resolve(window.CCAM_TEXTE);
    return new Promise((ok, ko) => {
      const s = document.createElement("script");
      s.src = "ccam-data.js";
      s.onload = () => (window.CCAM_TEXTE ? ok(window.CCAM_TEXTE) : ko(new Error("catalogue vide")));
      s.onerror = () => ko(new Error("catalogue introuvable"));
      document.head.appendChild(s);
    });
  }
  // Un code qui correspond exactement à un favori reprend ce favori (doublons détectés pareil).
  function acteCatalogue(x) {
    for (const f of window.FAVORIS) for (const a of f.actes) {
      if (a.codes.length === 1 && a.codes[0] === x.code) return a;
    }
    return { id: "ccam:" + x.code, libelle: x.libelle, codes: [x.code] };
  }
  function afficherRecherche() {
    const zone = $("#resultats-ccam"), etatR = $("#etat-recherche");
    const q = sansAccent($("#recherche-ccam").value.trim());
    zone.replaceChildren();
    if (q.length < 2) { etatR.textContent = ""; return; }
    if (!catalogue) {
      etatR.textContent = "Chargement du catalogue…";
      chargerCatalogue().then(afficherRecherche).catch(() => {
        etatR.textContent = "Catalogue indisponible (connexion nécessaire au premier usage).";
      });
      return;
    }
    const mots = q.split(/\s+/);
    const trouves = [];
    for (const x of catalogue) {
      if (mots.every((m) => x.cherche.includes(m))) { trouves.push(x); if (trouves.length > 40) break; }
    }
    // code exact ou début de code en premier
    trouves.sort((a, b) => (b.code.toLowerCase().startsWith(q) ? 1 : 0) - (a.code.toLowerCase().startsWith(q) ? 1 : 0));
    const date = $("#date").value || aujourdHui();
    const deja = dejaSaisis(date, etat.nuit);
    trouves.slice(0, 40).forEach((x) => zone.appendChild(puceActe(acteCatalogue(x), date, deja, true)));
    etatR.textContent = trouves.length === 0 ? "Aucun acte trouvé." :
      trouves.length > 40 ? "Plus de 40 résultats : précisez la recherche." : "";
  }
  let minuterie = null;
  $("#recherche-ccam").addEventListener("input", () => { clearTimeout(minuterie); minuterie = setTimeout(afficherRecherche, 200); });
  $("#recherche-ccam").addEventListener("focus", () => { chargerCatalogue().catch(() => {}); }, { once: true });

  function afficherActes() {
    const date = $("#date").value || aujourdHui();
    const deja = dejaSaisis(date, etat.nuit);
    const n = saisiesSejour(etat.nda).length;
    $("#nb-deja").textContent = n === 0 ? "Aucun acte saisi" : n + (n > 1 ? " actes déjà saisis" : " acte déjà saisi");
    $("#btn-nuit").setAttribute("aria-pressed", String(etat.nuit));

    const liste = $("#liste-actes");
    liste.replaceChildren();
    window.FAVORIS.forEach((famille) => {
      const bloc = document.createElement("section");
      bloc.className = "famille";
      const titre = document.createElement("h2");
      titre.textContent = famille.famille;
      const puces = document.createElement("div");
      puces.className = "puces";
      famille.actes.forEach((acte) => { puces.appendChild(puceActe(acte, date, deja)); });
      bloc.append(titre, puces);
      liste.appendChild(bloc);
    });

    if (catalogue) afficherRecherche();

    // Actes en attente, toutes dates confondues
    const attente = $("#selection-attente");
    const items = [...etat.selection.entries()].sort((x, y) => x[0].localeCompare(y[0]));
    attente.replaceChildren();
    attente.hidden = items.length === 0;
    if (items.length) {
      const t = document.createElement("h2");
      t.textContent = "À enregistrer";
      attente.appendChild(t);
      const ul = document.createElement("ul");
      items.forEach(([cle, x]) => {
        const li = document.createElement("li");
        li.textContent = dateCourte(x.date) + (x.nuit ? " · Nuit · " : " · Jour · ") + actesParId[x.acteId].libelle + " ";
        const sup = document.createElement("button");
        sup.type = "button";
        sup.className = "lien";
        sup.textContent = "retirer";
        sup.addEventListener("click", () => { etat.selection.delete(cle); afficherActes(); });
        li.appendChild(sup);
        ul.appendChild(li);
      });
      attente.appendChild(ul);
    }

    // Doublon : déjà enregistré pour ce dossier, même acte, même date, même créneau (confirmation
    // demandée à l'enregistrement). Même acte le même jour dans l'autre créneau : simple information.
    etat.doublons = [];
    const infos = [];
    items.forEach(([, x]) => {
      const lib = actesParId[x.acteId].libelle + " le " + dateCourte(x.date) + (x.nuit ? " (nuit)" : " (jour)");
      if (dejaSaisis(x.date, x.nuit).has(x.acteId)) etat.doublons.push(lib);
      else if (dejaAutreCreneau(x.date, x.nuit).has(x.acteId) || etat.selection.has(cleSel(x.date, !x.nuit, x.acteId))) {
        const autre = actesParId[x.acteId].libelle + " le " + dateCourte(x.date);
        if (!infos.includes(autre)) infos.push(autre);
      }
    });
    const alerte = $("#alerte-doublon");
    const textes = [];
    if (etat.doublons.length) textes.push("Doublon : " + etat.doublons.join(", ") + (etat.doublons.length > 1 ? " sont déjà saisis" : " est déjà saisi") + " (même jour, même créneau).");
    if (infos.length) textes.push("À noter : " + infos.join(", ") + " aussi saisi de " + "jour et de nuit le même jour. Possible si c'est bien deux actes.");
    alerte.hidden = textes.length === 0;
    alerte.textContent = textes.join(" ");

    const k = etat.selection.size;
    const nbDates = new Set(items.map(([, x]) => x.date)).size;
    const btn = $("#btn-enregistrer");
    btn.disabled = k === 0;
    btn.textContent = k === 0 ? "Sélectionnez un ou plusieurs actes" : "Enregistrer " + k + (k > 1 ? " actes" : " acte") + (nbDates > 1 ? " sur " + nbDates + " jours" : "");
  }
  $("#date").addEventListener("change", afficherActes);
  $("#btn-nuit").addEventListener("click", () => { etat.nuit = !etat.nuit; afficherActes(); });
  let numeroEnregistrement = 0;
  $("#btn-enregistrer").addEventListener("click", () => {
    if (etat.selection.size === 0 || !exigerUtilisateur()) return;
    if (etat.doublons && etat.doublons.length &&
      !confirm("Doublon : " + etat.doublons.join(", ") + " déjà saisi (même jour, même créneau). Enregistrer quand même ?")) return;
    const saisies = lire();
    const maintenant = new Date().toISOString();
    const nouvelles = [];
    etat.selection.forEach((x) => {
      const a = actesParId[x.acteId];
      nouvelles.push({
        id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()),
        nda: etat.nda, date: x.date, nuit: x.nuit,
        acteId: x.acteId, codes: (a.codes || []).slice(), libelle: a.libelle,
        saisiLe: maintenant, annuleLe: null, partageLe: null, saisiPar: utilisateur()
      });
    });
    ecrire(saisies.concat(nouvelles));
    chargerCatalogue().catch(() => {}); // pour les intitulés officiels du prochain envoi
    const k = etat.selection.size;
    etat.selection = new Map();
    const conf = $("#confirmation");
    conf.textContent = k + (k > 1 ? " actes enregistrés" : " acte enregistré");
    conf.hidden = false;
    aller("recap");
    const numero = ++numeroEnregistrement;
    if (modePc()) ecrireDansDossier().then((r) => {
      if (numero !== numeroEnregistrement) return; // un autre enregistrement a remplacé ce message
      if (r.ok) conf.textContent += " et écrit" + (k > 1 ? "s" : "") + " dans le dossier partagé (" + r.fichier + ").";
      else conf.textContent += " sur ce poste, mais pas encore dans le dossier partagé : " + r.message;
    });
  });

  // ---------- Écran 3 : récapitulatif ----------
  function afficherRecap() {
    const toutes = lire().filter((s) => s.nda === etat.nda);
    const actives = toutes.filter((s) => !s.annuleLe);
    $("#nb-total").textContent = "Récapitulatif chronologique · " + actives.length + (actives.length > 1 ? " actes" : " acte");

    // Ordre chronologique : date, puis jour avant nuit, puis ordre de saisie.
    toutes.sort((a, b) => a.date.localeCompare(b.date) || (a.nuit - b.nuit) || a.saisiLe.localeCompare(b.saisiLe));
    const compte = {};
    actives.forEach((s) => { const c = s.date + "|" + !!s.nuit + "|" + s.acteId; compte[c] = (compte[c] || 0) + 1; });

    const zone = $("#liste-recap");
    zone.replaceChildren();
    const enAttente = nonPartagees();
    if (enAttente.length) {
      const av = document.createElement("div");
      av.className = "alerte";
      const pc = modePc();
      av.textContent = enAttente.length + (enAttente.length > 1
        ? (pc ? " saisies pas encore écrites dans le dossier partagé (tous patients confondus). " : " saisies pas encore envoyées (tous patients confondus). ")
        : (pc ? " saisie pas encore écrite dans le dossier partagé. " : " saisie pas encore envoyée. "));
      if (pc && dernierEchec) av.textContent += dernierEchec + " ";
      const b = document.createElement("button");
      b.className = "btn btn-secondaire";
      b.style.marginTop = "8px"; b.style.width = "100%";
      b.textContent = pc ? "Écrire dans le dossier maintenant" : "Envoyer maintenant";
      b.addEventListener("click", () => envoyer());
      av.appendChild(b);
      zone.appendChild(av);
    }
    if (toutes.length === 0) {
      const p = document.createElement("p");
      p.className = "vide";
      p.textContent = "Aucun acte saisi pour ce séjour.";
      zone.appendChild(p);
      return;
    }
    const parJour = {};
    toutes.forEach((s) => { (parJour[s.date] = parJour[s.date] || []).push(s); });
    Object.keys(parJour).sort().forEach((date) => {
      const sec = document.createElement("section");
      sec.className = "jour";
      const h = document.createElement("h2");
      h.textContent = dateLisible(date);
      const ol = document.createElement("ol");
      parJour[date].forEach((s) => {
        const li = document.createElement("li");
        if (s.annuleLe) li.className = "annule";
        const cr = document.createElement("span");
        cr.className = "creneau" + (s.nuit ? " nuit" : "");
        cr.textContent = s.nuit ? "Nuit" : "Jour";
        const tx = document.createElement("span");
        tx.className = "texte-acte";
        const lib = document.createElement("span");
        lib.className = "libelle";
        lib.textContent = s.libelle;
        const code = document.createElement("span");
        code.className = "code";
        code.textContent = s.annuleLe ? "Annulé" : (codesDe(s).join(" + ") || "code CCAM à définir");
        tx.append(lib, code);
        li.append(cr, tx);
        if (!s.annuleLe && compte[s.date + "|" + !!s.nuit + "|" + s.acteId] > 1) {
          const b = document.createElement("span");
          b.className = "badge badge-doublon";
          b.textContent = "Doublon ?";
          li.appendChild(b);
        }
        if (!s.annuleLe) {
          const ann = document.createElement("button");
          ann.className = "btn-annuler";
          ann.textContent = "Annuler";
          ann.setAttribute("aria-label", "Annuler " + s.libelle);
          ann.addEventListener("click", () => {
            if (!confirm("Annuler « " + s.libelle + " » ?")) return;
            const tout = lire();
            const cible = tout.find((x) => x.id === s.id);
            // Une annulation doit être renvoyée : la saisie repasse « à envoyer ».
            if (cible) { cible.annuleLe = new Date().toISOString(); cible.partageLe = null; ecrire(tout); }
            $("#confirmation").hidden = true;
            afficherRecap();
            majBoutonsEnvoi();
            if (modePc()) ecrireDansDossier();
          });
          li.appendChild(ann);
        }
        ol.appendChild(li);
      });
      sec.append(h, ol);
      zone.appendChild(sec);
    });
  }

  // ---------- Export CSV ----------
  function csvDe(saisies) {
    const entete = ["nda", "date", "nuit_20h_8h", "code_ccam", "libelle", "saisi_le", "annule_le", "saisi_par", "libelle_ccam"];
    const champ = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const lignes = saisies
      .slice()
      .sort((a, b) => a.nda.localeCompare(b.nda) || a.date.localeCompare(b.date) || (a.nuit - b.nuit))
      // Une ligne par code CCAM : un acte à deux codes donne deux lignes.
      .flatMap((s) => (codesDe(s).length ? codesDe(s) : [""]).map((code) =>
        [s.nda, s.date, s.nuit ? "oui" : "non", code, s.libelle, s.saisiLe, s.annuleLe || "", s.saisiPar || utilisateur(), libelleOfficiel(code)].map(champ).join(";")));
    return "\uFEFF" + [entete.join(";")].concat(lignes).join("\r\n");
  }
  function telecharger(csv, nomFichier) {
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = nomFichier;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function exporter(saisies, nomFichier) { telecharger(csvDe(saisies), nomFichier); }

  // Partage par la feuille de partage du téléphone. Les saisies partagées sont marquées,
  // celles qui ne l'ont pas été restent signalées dans le récapitulatif.
  function marquerPartagees(ids) {
    const quand = new Date().toISOString();
    const tout = lire();
    tout.forEach((x) => { if (ids.has(x.id)) x.partageLe = quand; });
    ecrire(tout);
    majBoutonsEnvoi();
  }
  function partager(saisies, nomFichier) {
    if (!saisies.length) return;
    const csv = csvDe(saisies);
    const ids = new Set(saisies.map((x) => x.id));
    const fichier = new File([csv], nomFichier, { type: "text/csv" });
    if (navigator.canShare && navigator.canShare({ files: [fichier] })) {
      navigator.share({ files: [fichier], title: "Actes saisis", text: "Actes CCAM saisis (" + saisies.length + ")" })
        .then(() => { marquerPartagees(ids); if (!ecrans.recap.hidden) afficherRecap(); })
        .catch(() => { if (!ecrans.recap.hidden) afficherRecap(); });
    } else {
      // Navigateur sans partage de fichiers : téléchargement, à envoyer ensuite.
      telecharger(csv, nomFichier);
      marquerPartagees(ids);
      if (!ecrans.recap.hidden) afficherRecap();
    }
  }
  function nonPartagees() { return lire().filter((x) => !x.partageLe); }
  // Paramètres du téléphone : initiales (liste fixe) et adresse d'envoi. Demandés à la première
  // ouverture, modifiables ensuite dans l'écran Paramètres. Les initiales sont inscrites dans
  // chaque saisie (colonne saisi_par), l'objet du mail et le nom du fichier.
  // Envoi : « Envoyer » ouvre la messagerie avec destinataire, objet et saisies en texte CSV dans le
  // corps (un lien mail ne peut pas joindre de fichier). La page Synthèse sait lire ce texte collé.
  const UTILISATEURS = ["GG", "PE", "LNG", "DL", "MB", "JCD", "OB"];
  const CLE_UTIL = "ccam-utilisateur", CLE_DEST = "ccam-destinataire", CLE_MODE = "ccam-mode", CLE_POSTE = "ccam-poste";
  const ADRESSE_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  function utilisateur() { const u = localStorage.getItem(CLE_UTIL) || ""; return UTILISATEURS.includes(u) ? u : ""; }
  function destinataire() { const a = localStorage.getItem(CLE_DEST) || ""; return ADRESSE_OK.test(a) ? a : ""; }
  // Mode de l'appareil : « tel » (scan + mail) ou « pc » (saisie au clavier + dossier partagé).
  // Par défaut : ordinateur si le navigateur sait écrire dans un dossier et n'est pas un mobile.
  function modeParDefaut() {
    const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    const souris = window.matchMedia && window.matchMedia("(pointer: fine)").matches;
    return window.DossierPartage.disponible && !mobile && souris ? "pc" : "tel";
  }
  function modePc() { return (localStorage.getItem(CLE_MODE) || modeParDefaut()) === "pc"; }
  // Nom du poste, inscrit dans le nom du fichier : un fichier par poste et par jour, donc deux
  // ordinateurs n'écrivent jamais dans le même fichier.
  const nettoyerPoste = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
  function poste() {
    let p = nettoyerPoste(localStorage.getItem(CLE_POSTE));
    if (!p) { p = "poste-" + Math.random().toString(36).slice(2, 6); localStorage.setItem(CLE_POSTE, p); }
    return p;
  }
  let dossierNom = "", dernierEchec = "";
  function appliquerMode() {
    const pc = modePc();
    document.body.classList.toggle("mode-pc", pc);
    $("#nda").placeholder = pc ? "N° de dossier (9 chiffres)" : "NDA (9 chiffres)";
    const r = $("#resume-dossier");
    if (r) r.textContent = dossierNom ? "Poste « " + poste() + " » · enregistrement dans le dossier « " + dossierNom + " »" : "Aucun dossier partagé choisi (⚙ Paramètres).";
    $("#util-accueil").value = utilisateur();
  }
  function majParamsMode() {
    const m = (document.querySelector("input[name=mode]:checked") || {}).value || "tel";
    $("#params-tel").hidden = m !== "tel";
    $("#params-pc").hidden = m !== "pc";
    $("#dossier-indispo").hidden = window.DossierPartage.disponible;
    $("#choisir-dossier").disabled = !window.DossierPartage.disponible;
    $("#nom-dossier").textContent = dossierNom || "Aucun dossier choisi";
  }
  let retourParams = "scan";
  function ouvrirParams(premiere) {
    const visible = Object.keys(ecrans).find((k) => !ecrans[k].hidden && k !== "params");
    retourParams = visible || "scan";
    $("#utilisateur").value = utilisateur();
    $("#destinataire-saisie").value = destinataire();
    document.querySelectorAll("input[name=mode]").forEach((x) => { x.checked = x.value === (modePc() ? "pc" : "tel"); });
    $("#nom-poste").value = poste();
    majParamsMode();
    $("#params-intro").hidden = !premiere;
    $("#params-erreur").hidden = true;
    aller("params");
  }
  // Sans initiales ou sans adresse, rien n'est enregistré ni envoyé : les Paramètres s'ouvrent
  // (la sélection d'actes en cours est conservée, on y revient après).
  function exigerParams() {
    if (utilisateur() && (modePc() ? dossierNom : destinataire())) return true;
    ouvrirParams(true);
    return false;
  }
  const exigerUtilisateur = exigerParams;
  (function initParams() {
    const sel = $("#utilisateur");
    UTILISATEURS.forEach((u) => { const o = document.createElement("option"); o.value = u; o.textContent = u; sel.appendChild(o); });
    $("#ouvrir-params").addEventListener("click", () => ouvrirParams(false));
    $("#fermer-params").addEventListener("click", () => aller(retourParams));
    const acc = $("#util-accueil");
    UTILISATEURS.forEach((u) => { const o = document.createElement("option"); o.value = u; o.textContent = u; acc.appendChild(o); });
    acc.addEventListener("change", () => { localStorage.setItem(CLE_UTIL, acc.value); });
    document.querySelectorAll("input[name=mode]").forEach((x) => x.addEventListener("change", majParamsMode));
    $("#choisir-dossier").addEventListener("click", async () => {
      try {
        const h = await window.DossierPartage.choisir();
        dossierNom = h.name;
        $("#params-erreur").hidden = true;
      } catch (e) {
        if (e && e.name !== "AbortError") { $("#params-erreur").textContent = "Dossier non accessible : " + (e.message || e.name); $("#params-erreur").hidden = false; }
      }
      majParamsMode();
    });
    $("#form-params").addEventListener("submit", (e) => {
      e.preventDefault();
      const m = (document.querySelector("input[name=mode]:checked") || {}).value || "tel";
      const u = $("#utilisateur").value, a = $("#destinataire-saisie").value.trim();
      const p = nettoyerPoste($("#nom-poste").value);
      const err = !UTILISATEURS.includes(u) ? "Choisissez vos initiales." :
        m === "tel" && !ADRESSE_OK.test(a) ? "Adresse mail invalide." :
        m === "pc" && !window.DossierPartage.disponible ? "Ce navigateur ne sait pas écrire dans un dossier : utilisez Edge ou Chrome." :
        m === "pc" && !dossierNom ? "Choisissez le dossier partagé." :
        m === "pc" && !p ? "Donnez un nom à ce poste." : "";
      if (err) { $("#params-erreur").textContent = err; $("#params-erreur").hidden = false; return; }
      localStorage.setItem(CLE_UTIL, u);
      localStorage.setItem(CLE_MODE, m);
      if (m === "tel") localStorage.setItem(CLE_DEST, a);
      else localStorage.setItem(CLE_POSTE, p);
      majDestinataire();
      appliquerMode();
      aller(retourParams);
      if (m === "pc") ecrireDansDossier(); // saisies restées en attente
    });
  })();
  function majDestinataire() {
    const el = $("#resume-params");
    if (el) el.textContent = utilisateur() && destinataire() ? utilisateur() + " · envoi à " + destinataire() : "Paramètres à compléter";
  }
  // Intitulé officiel CCAM d'un code (catalogue ccam.txt), raccourci à 100 caractères pour que le
  // mail reste de taille raisonnable. Vide si le catalogue n'a pas pu être chargé.
  function libelleOfficiel(code) {
    if (!catalogue) return "";
    if (!libellesParCode) libellesParCode = new Map(catalogue.map((x) => [x.code, x.libelle]));
    const t = libellesParCode.get(code) || "";
    return t.length > 100 ? t.slice(0, 99) + "…" : t;
  }
  function texteMail(saisies) {
    const net = (v) => String(v == null ? "" : v).replace(/[;\r\n]/g, " ");
    const lignes = saisies.slice()
      .sort((a, b) => a.nda.localeCompare(b.nda) || a.date.localeCompare(b.date) || (a.nuit - b.nuit))
      .flatMap((s) => (codesDe(s).length ? codesDe(s) : [""]).map((code) =>
        [s.nda, s.date, s.nuit ? "oui" : "non", code, net(s.libelle), s.saisiLe, s.annuleLe || "", s.saisiPar || utilisateur(), net(libelleOfficiel(code))].join(";")));
    return ["nda;date;nuit_20h_8h;code_ccam;libelle;saisi_le;annule_le;saisi_par;libelle_ccam"].concat(lignes).join("\r\n");
  }
  // ---------- Mode ordinateur : écriture dans le dossier partagé ----------
  // Un fichier par poste et par jour d'écriture : actes_<poste>_<AAAA-MM-JJ>.csv. À chaque
  // enregistrement, les saisies en attente rejoignent le fichier du jour, qui est réécrit en entier
  // (même format que l'export CSV). Une annulation d'un acte d'un jour précédent part dans le
  // fichier du jour avec sa date d'annulation : la Synthèse l'applique à la ligne d'origine.
  // Une demande faite pendant une écriture (réseau lent) attend la fin de celle-ci puis réécrit :
  // sa réponse porte donc bien sur les saisies qui viennent d'être enregistrées.
  let ecritureEnCours = null, ecritureSuivante = null;
  function ecrireDansDossier() {
    if (!ecritureEnCours) {
      ecritureEnCours = ecrireMaintenant().finally(() => { ecritureEnCours = null; });
      return ecritureEnCours;
    }
    if (!ecritureSuivante) {
      ecritureSuivante = ecritureEnCours.catch(() => {}).then(() => { ecritureSuivante = null; return ecrireDansDossier(); });
    }
    return ecritureSuivante;
  }
  async function ecrireMaintenant() {
    const echec = (message) => { dernierEchec = message; majBoutonsEnvoi(); if (!ecrans.recap.hidden) afficherRecap(); return { ok: false, message }; };
    const fichier = "actes_" + poste() + "_" + aujourdHui() + ".csv";
    if (!nonPartagees().length) return { ok: true, fichier };
    const acces = await window.DossierPartage.autoriser(true);
    if (acces === "aucun") return echec("aucun dossier partagé choisi (⚙ Paramètres).");
    if (acces === "refuse") return echec("autorisation d'écrire dans le dossier refusée. Touchez « Écrire dans le dossier » et acceptez.");
    await catalogueVite();
    const tout = lire();
    const ids = new Set(tout.filter((x) => !x.partageLe).map((x) => x.id));
    tout.forEach((x) => { if (ids.has(x.id)) x.fichier = fichier; });
    try {
      await window.DossierPartage.ecrireFichier(fichier, csvDe(tout.filter((x) => x.fichier === fichier)));
    } catch (e) {
      return echec("écriture impossible (" + (e.message || e.name) + "). Vérifiez l'accès au dossier réseau, puis réessayez.");
    }
    const quand = new Date().toISOString();
    // Relecture : une saisie faite pendant l'écriture reste en attente pour la prochaine fois.
    const apres = lire();
    apres.forEach((x) => { if (ids.has(x.id)) { x.fichier = fichier; x.partageLe = quand; } });
    ecrire(apres);
    dernierEchec = "";
    majBoutonsEnvoi();
    if (!ecrans.recap.hidden) afficherRecap();
    return { ok: true, fichier };
  }
  async function envoyer() {
    if (modePc()) { const r = await ecrireDansDossier(); if (!r.ok) alert("Saisies non écrites : " + r.message); return; }
    const n = nonPartagees();
    if (!n.length || !exigerUtilisateur()) return;
    // Catalogue pour les intitulés officiels (déjà chargé en général) : 2 s au plus, sinon sans.
    try { await Promise.race([chargerCatalogue(), new Promise((ok) => setTimeout(ok, 2000))]); } catch (e) { /* sans intitulés */ }
    const adr = destinataire();
    const corps = texteMail(n);
    const objet = "Actes CCAM - " + utilisateur() + " - " + n.length + (n.length > 1 ? " saisies - " : " saisie - ") + new Date().toLocaleDateString("fr-FR");
    const lien = "mailto:" + adr + "?subject=" + encodeURIComponent(objet) + "&body=" + encodeURIComponent(corps);
    if (lien.length > 30000) { envoyerFichier(); return; } // très gros envoi : pièce jointe
    marquerPartagees(new Set(n.map((x) => x.id)));
    window.location.href = lien;
  }
  function catalogueVite() { return Promise.race([chargerCatalogue(), new Promise((ok) => setTimeout(ok, 2000))]).catch(() => {}); }
  async function envoyerFichier() {
    const n = nonPartagees();
    if (!n.length || !exigerUtilisateur()) return;
    await catalogueVite();
    const t = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
    partager(n, "actes-" + (utilisateur() || "anonyme") + "-" + t + ".csv");
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("#envoyer-fichier")) envoyerFichier();
  });
  function majBoutonsEnvoi() {
    const n = nonPartagees().length;
    document.querySelectorAll(".btn-envoyer").forEach((b) => {
      b.disabled = n === 0;
      b.textContent = modePc()
        ? (n === 0 ? "Tout est écrit dans le dossier" : "Écrire dans le dossier (" + n + ")")
        : (n === 0 ? "Tout est envoyé" : "Envoyer (" + n + ")");
    });
  }
  document.querySelectorAll(".btn-envoyer").forEach((b) => b.addEventListener("click", envoyer));

  // Les saisies envoyées sont effacées du téléphone après ce délai, le temps de vérifier la réception.
  const DELAI_PURGE_JOURS = 7;
  function purger() {
    const limite = Date.now() - DELAI_PURGE_JOURS * 864e5;
    const tout = lire();
    const garde = tout.filter((x) => !x.partageLe || Date.parse(x.partageLe) > limite);
    if (garde.length !== tout.length) ecrire(garde);
  }

  $("#btn-export").addEventListener("click", async () => { await catalogueVite(); exporter(lire(), "saisies-actes-" + aujourdHui() + ".csv"); });

  purger();
  majDestinataire();
  appliquerMode();
  aller("scan");
  window.DossierPartage.charger().then(() => {
    dossierNom = window.DossierPartage.nom();
    appliquerMode();
    if (!ecrans.params.hidden) majParamsMode();
    else if (!exigerParams()) return; // première ouverture : Paramètres
    if (modePc()) $("#nda").focus();
  });
})();
