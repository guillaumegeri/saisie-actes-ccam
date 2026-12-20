// Synthèse : fusion des exports CSV de plusieurs téléphones, repérage des doublons,
// attribution de l'exécutant à partir d'un planning jour/nuit. Rien n'est envoyé sur le réseau.
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  let saisies = [];   // lignes fusionnées (une par code CCAM)
  let planning = {};  // "AAAA-MM-JJ|jour" ou "|nuit" -> médecin
  // Libellés officiels du catalogue CCAM (ccam.txt : code<TAB>libellé), pour chaque code exporté,
  // y compris ceux des favoris (qui gardent leur nom court dans la colonne libelle).
  let catalogue = null;
  // Page ouverte depuis une copie locale (file://) : fetch est refusé, on charge ccam-data.js.
  function catalogueParScript() {
    return new Promise((ok) => {
      const s = document.createElement("script");
      s.src = "ccam-data.js";
      s.onload = () => ok(window.CCAM_TEXTE || "");
      s.onerror = () => ok("");
      document.head.appendChild(s);
    });
  }
  fetch("ccam.txt?v=32").then((r) => r.ok ? r.text() : "").catch(catalogueParScript).then((t) => {
    catalogue = new Map();
    t.split("\n").forEach((l) => { const i = l.indexOf("\t"); if (i > 0) catalogue.set(l.slice(0, i), l.slice(i + 1)); });
    rafraichir();
  }).catch(() => { catalogue = new Map(); });
  function libelleCcam(code) {
    if (!catalogue) return "";
    return catalogue.get(String(code || "").trim().toUpperCase()) || "code absent du catalogue";
  }

  // ---------- Lecture CSV (séparateur ; ou , , guillemets doublés) ----------
  function parseCsv(texte) {
    texte = texte.replace(/^﻿/, "");
    const premiere = texte.split(/\r?\n/, 1)[0];
    const sep = (premiere.match(/;/g) || []).length >= (premiere.match(/,/g) || []).length ? ";" : ",";
    const lignes = []; let ligne = []; let champ = ""; let guill = false;
    for (let i = 0; i < texte.length; i++) {
      const c = texte[i];
      if (guill) {
        if (c === '"' && texte[i + 1] === '"') { champ += '"'; i++; }
        else if (c === '"') guill = false;
        else champ += c;
      } else if (c === '"') guill = true;
      else if (c === sep) { ligne.push(champ); champ = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && texte[i + 1] === "\n") i++;
        ligne.push(champ); champ = "";
        if (ligne.some((x) => x.trim() !== "")) lignes.push(ligne);
        ligne = [];
      } else champ += c;
    }
    ligne.push(champ);
    if (ligne.some((x) => x.trim() !== "")) lignes.push(ligne);
    return lignes;
  }
  function enObjets(lignes) {
    const entete = lignes[0].map((h) => h.trim().toLowerCase());
    return lignes.slice(1).map((l) => Object.fromEntries(entete.map((h, i) => [h, (l[i] || "").trim()])));
  }
  function dateIso(v) {
    v = (v || "").trim();
    let m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return v;
    m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
    return "";
  }
  function lireFichier(f) { return f.text(); }

  // ---------- Exécutant ----------
  // Le créneau (jour ou nuit) et la date saisis par le médecin font foi :
  // on prend le médecin du planning pour cette date et ce créneau.
  function executant(s) {
    if (!Object.keys(planning).length) return { nom: "", verif: false };
    const nom = planning[s.date + "|" + (s.nuit ? "nuit" : "jour")];
    return nom ? { nom, verif: false } : { nom: "absent du planning", verif: true };
  }

  // ---------- Affichage ----------
  function rafraichir() {
    const actives = saisies.filter((s) => !s.annule);
    const compte = {};
    actives.forEach((s) => { const k = s.nda + "|" + s.date + "|" + s.nuit + "|" + s.code; compte[k] = (compte[k] || 0) + 1; });
    actives.sort((x, y) => x.nda.localeCompare(y.nda) || x.date.localeCompare(y.date) || (x.nuit - y.nuit) || x.code.localeCompare(y.code));
    actives.forEach((s) => {
      s.doublon = compte[s.nda + "|" + s.date + "|" + s.nuit + "|" + s.code] > 1;
      const e = executant(s); s.executant = e.nom; s.verifExec = e.verif;
    });

    const nbDoublons = actives.filter((s) => s.doublon).length;
    const nbVerif = actives.filter((s) => s.verifExec).length;
    const nbAnnules = saisies.length - actives.length;
    const bilan = $("#bilan");
    bilan.replaceChildren();
    const puce = (texte, att) => { const s = document.createElement("span"); s.textContent = texte; if (att) s.className = "att"; bilan.appendChild(s); };
    puce(actives.length + " ligne" + (actives.length > 1 ? "s" : "") + " (une par code)");
    puce(new Set(actives.map((s) => s.nda)).size + " séjour(s)");
    if (nbAnnules) puce(nbAnnules + " annulée(s) écartée(s)");
    if (nbDoublons) puce(nbDoublons + " doublon(s) à vérifier", true);
    if (Object.keys(planning).length) puce(nbVerif ? nbVerif + " exécutant(s) à vérifier" : "Exécutants attribués", nbVerif > 0);
    else puce("Pas de planning chargé");

    const corps = $("#table tbody");
    corps.replaceChildren();
    actives.forEach((s) => {
      const tr = document.createElement("tr");
      if (s.doublon) tr.className = "doublon";
      const controle = [s.doublon ? "Doublon ?" : "", s.verifExec ? "Exécutant à vérifier" : ""].filter(Boolean).join(" · ");
      [s.nda, s.date.split("-").reverse().join("/"), s.nuit ? "Nuit" : "Jour", s.code, s.libelle, libelleCcam(s.code), s.executant, controle, s.saisiPar].forEach((v, i) => {
        const td = document.createElement("td");
        td.textContent = v;
        if ((i === 6 && s.verifExec) || (i === 7 && controle)) td.className = "verif";
        tr.appendChild(td);
      });
      corps.appendChild(tr);
    });
    $("#table").hidden = actives.length === 0;
    $("#btn-export").disabled = actives.length === 0;
    window.__synthese = actives;
  }

  // ---------- Chargement ----------
  function ajouter(obj) {
    const vus = new Set(saisies.map((s) => s.cle));
      obj.forEach((o) => {
        if (!o.nda) return;
        const s = {
          nda: o.nda, date: dateIso(o.date), nuit: /^(oui|1|true)$/i.test(o.nuit_20h_8h || ""),
          code: o.code_ccam || "", libelle: o.libelle || "", saisiLe: o.saisi_le || "",
          annule: !!(o.annule_le || "").trim(), saisiPar: (o.saisi_par || "").toUpperCase()
        };
        // Même ligne importée deux fois (même export chargé en double) : gardée une seule fois.
        s.cle = [s.nda, s.date, s.nuit, s.code, s.libelle, s.saisiLe].join("|");
        if (vus.has(s.cle)) {
          // Même saisie reçue à nouveau avec une annulation : on l'applique.
          if (s.annule) saisies.forEach((x) => { if (x.cle === s.cle) x.annule = true; });
          return;
        }
        vus.add(s.cle); saisies.push(s);
      });
  }
  $("#f-saisies").addEventListener("change", async (e) => {
    for (const f of e.target.files) ajouter(enObjets(parseCsv(await lireFichier(f))));
    rafraichir();
  });
  // Dossier partagé entier (saisies des ordinateurs, et CSV des téléphones qu'on y a déposés) :
  // chaque fichier .csv est reconnu par sa première ligne. Saisies (colonne nda) ou planning
  // (colonnes creneau et medecin) ; les autres fichiers sont ignorés.
  $("#f-dossier").addEventListener("change", async (e) => {
    let nbS = 0, nbP = 0, nbI = 0;
    const plannings = [];
    for (const f of e.target.files) {
      if (!/\.csv$/i.test(f.name)) continue;
      const lignes = parseCsv(await lireFichier(f));
      if (!lignes.length) { nbI++; continue; }
      const entete = lignes[0].map((h) => h.trim().toLowerCase());
      if (entete.includes("nda")) { ajouter(enObjets(lignes)); nbS++; }
      else if (entete.includes("creneau") && entete.includes("medecin")) { plannings.push(enObjets(lignes)); nbP++; }
      else nbI++;
    }
    if (plannings.length) { planning = {}; plannings.forEach(chargerPlanning); }
    $("#etat-dossier").textContent = nbS + " fichier(s) de saisies lu(s)" + (nbP ? ", " + nbP + " planning(s)" : "") + (nbI ? ", " + nbI + " fichier(s) ignoré(s)" : "") + ".";
    e.target.value = "";
    rafraichir();
  });
  // Texte de mails collé : on garde les lignes de données (7 champs séparés par ;),
  // en ignorant les en-têtes, signatures et citations ("> ").
  const COLONNES = ["nda", "date", "nuit_20h_8h", "code_ccam", "libelle", "saisi_le", "annule_le", "saisi_par", "libelle_ccam"];
  $("#btn-coller").addEventListener("click", () => {
    const objets = [];
    $("#texte-mails").value.split(/\r?\n/).forEach((l) => {
      const champs = l.replace(/^[>\s]+/, "").split(";").map((x) => x.trim().replace(/^"|"$/g, ""));
      if (champs.length < 6 || !/^\d{4}-\d{2}-\d{2}$/.test(champs[1] || "")) return;
      objets.push(Object.fromEntries(COLONNES.map((c, i) => [c, champs[i] || ""])));
    });
    ajouter(objets);
    $("#etat-coller").textContent = objets.length + " ligne(s) lue(s) dans le texte collé.";
    $("#texte-mails").value = "";
    rafraichir();
  });
  $("#f-planning").addEventListener("change", async (e) => {
    planning = {};
    const f = e.target.files[0];
    if (f) {
      chargerPlanning(enObjets(parseCsv(await lireFichier(f))));
    }
    rafraichir();
  });
  function chargerPlanning(objets) {
    objets.forEach((o) => {
      const d = dateIso(o.date); const c = (o.creneau || "").toLowerCase();
      if (d && (c === "jour" || c === "nuit") && o.medecin) planning[d + "|" + c] = o.medecin;
    });
  }

  // ---------- Export ----------
  $("#btn-export").addEventListener("click", () => {
    const champ = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const entete = ["nda", "date", "nuit_20h_8h", "code_ccam", "libelle", "libelle_ccam", "executant", "controle", "saisi_par"];
    const lignes = (window.__synthese || []).map((s) => [
      s.nda, s.date, s.nuit ? "oui" : "non", s.code, s.libelle, libelleCcam(s.code), s.executant,
      [s.doublon ? "doublon ?" : "", s.verifExec ? "executant a verifier" : ""].filter(Boolean).join(" ; "),
      s.saisiPar
    ].map(champ).join(";"));
    const csv = "﻿" + [entete.join(";")].concat(lignes).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = "synthese-actes.csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
})();
