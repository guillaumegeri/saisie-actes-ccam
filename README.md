# Saisie des actes CCAM

Application pour saisir au lit du patient les **actes CCAM supplémentaires** réalisés en
réanimation, USIP et chirurgie. Le médecin scanne l'étiquette du patient (numéro de dossier, NDA),
touche les actes réalisés, indique la date et si c'était la nuit, puis envoie les saisies.
Une page de synthèse fusionne les envois de tous les téléphones.

> **Prototype.** À utiliser avec des données fictives tant que le projet n'a pas été validé
> avec le DIM, la DSI et le DPO de l'établissement (voir [Confidentialité](#7-confidentialité)).

Adresse : https://guillaumegeri.github.io/saisie-actes-ccam/

---

## Sommaire

1. [Installer l'appli sur le téléphone](#1-installer-lappli-sur-le-téléphone)
2. [Saisir des actes](#2-saisir-des-actes)
3. [Envoyer les saisies](#3-envoyer-les-saisies)
4. [Faire la synthèse](#4-faire-la-synthèse)
5. [Format des fichiers](#5-format-des-fichiers)
6. [Modifier la liste des actes](#6-modifier-la-liste-des-actes)
7. [Confidentialité](#7-confidentialité)
8. [En cas de problème](#8-en-cas-de-problème)
9. [Limites et suite du projet](#9-limites-et-suite-du-projet)
10. [Pour les développeurs](#10-pour-les-développeurs)

---

## 1. Installer l'appli sur le téléphone

Pas besoin de store : l'appli s'installe depuis le navigateur (PWA). Une fois installée, elle a son
icône « Actes CCAM », s'ouvre en plein écran et fonctionne **hors connexion** (seul l'envoi a
besoin du réseau).

**Samsung Internet**
1. Ouvrir https://guillaumegeri.github.io/saisie-actes-ccam/
2. Menu **≡** (en bas à droite) › **Ajouter page à** › **Écran d'accueil**.

**Chrome (Android)**
1. Ouvrir la même adresse.
2. Menu **⋮** › **Installer l'application** (ou « Ajouter à l'écran d'accueil »).

**Safari (iPhone)**
1. Ouvrir la même adresse.
2. Bouton **Partager** › **Sur l'écran d'accueil**.

Au premier scan, le téléphone demande l'autorisation d'utiliser la caméra : accepter.

---

## 2. Saisir des actes

### Écran 1 : identifier le patient

**Paramètres** : à la première ouverture, l'appli demande les **initiales** de l'utilisateur
(liste GG, PE, LNG, DL, MB, JCD, OB) et l'**adresse mail d'envoi**. Les deux sont mémorisés sur le
téléphone et se changent ensuite avec « ⚙ Paramètres » en haut de l'écran d'accueil.
Pour garder l'accueil léger, l'export CSV, le lien vers la Synthèse et la note de confidentialité
sont aussi dans Paramètres. Les initiales sont inscrites dans chaque saisie, dans l'objet du mail
(« Actes CCAM - LNG - … ») et dans le nom du fichier. Sans initiales ou sans adresse, l'appli
ouvre les Paramètres au lieu d'enregistrer ou d'envoyer ; les actes cochés restent sélectionnés.
La liste des initiales se modifie dans `app.js` (constante `UTILISATEURS`).

Trois façons de lire le numéro de dossier (NDA) :

| Bouton | Quand l'utiliser |
| --- | --- |
| **📷 Photo de l'étiquette** (bouton principal) | Cas normal : ouvre l'appareil photo du téléphone (mise au point nette). Le numéro de dossier imprimé est lu sur la photo. |
| **Scanner en direct** | Alternative : cadrez **en gros plan le numéro de dossier imprimé** dans le bandeau ; il est lu en continu et proposé quand la même lecture revient deux fois de suite. |
| **Capturer** (apparaît pendant le scan) | Si le scan ne réagit pas : fige l'image de la caméra et la lit comme une photo. |
| **Saisir le numéro de dossier** | Si l'étiquette est illisible. |

**Numéro de dossier imprimé (lecture du texte)** : le code-barres de l'étiquette ne contient que
l'IPP. Quand l'appli voit ce code (scan, Capturer ou photo), elle lit le **texte imprimé** de
l'étiquette (« N° dossier : … ») et en extrait le numéro à 9 chiffres. Le numéro lu n'est **jamais
validé seul** : il s'affiche dans le champ NDA, encadré, à vérifier (et corriger si besoin) avant de
toucher **Valider**. La lecture se fait dans le téléphone, hors ligne, avec Tesseract.js
(`vendor/tesseract`, licence Apache 2.0) ; le module (environ 5 Mo) n'est téléchargé qu'à la
première lecture, puis gardé par le navigateur. Rien n'est envoyé à l'extérieur.

**Sécurité sur le numéro** : seul le **numéro de dossier à 9 chiffres** est accepté (l'IPP à
6 chiffres est refusé). Un code-barres contient une seule chaîne de caractères ; si elle contient
le numéro de dossier parmi d'autres caractères (préfixe, plusieurs numéros), l'appli l'en extrait,
à condition d'y trouver une seule suite de 9 chiffres. La ligne de diagnostic sous la caméra montre
les derniers codes lus, tels quels (format, contenu, nombre de caractères). Sur une **photo**,
l'appli lit **tous** les codes-barres de l'étiquette et garde celui du numéro de dossier. Si le scan lit un autre code de l'étiquette (l'IPP), il est ignoré, un message l'indique et le
scan continue : visez le bon code-barres. Une photo ou une saisie au mauvais format est refusée de
même. Le format se règle dans `app.js` (constante `NB_CHIFFRES_NDA`).

Aucun nom n'est saisi : seul le NDA est conservé. Pas besoin d'indiquer l'unité, le NDA suffit.

### Écran 2 : choisir les actes

1. **Date** : aujourd'hui par défaut, modifiable.
2. **20h – 8h** : à activer pour un acte de nuit. L'heure exacte n'est pas demandée.
   Un acte fait à 2h du matin prend la date du jour où il est réalisé, avec « nuit » activé.
3. **Toucher tous les actes réalisés** à cette date (plusieurs à la fois).
4. Si besoin, **changer de date** (ou de créneau) et cocher d'autres actes, y compris le même acte
   (par exemple une échographie hier et une aujourd'hui). La liste « À enregistrer » sous les actes
   reprend toutes les dates ; « retirer » enlève une ligne.
5. **Enregistrer n actes** enregistre tout en une fois, chaque acte avec sa date et son créneau.

**Acte hors favoris** : le champ « Autre acte : catalogue CCAM », sous les favoris, cherche dans
le catalogue CCAM complet (8 310 actes) par code (`GGJB001`) ou par mots, accents facultatifs
(`drainage pleural`). Un résultat se coche comme un favori. Le catalogue (environ 140 Ko
transférés) n'est téléchargé qu'à la première recherche, puis gardé dans le téléphone : la
recherche fonctionne ensuite hors connexion et l'ouverture de l'appli n'est pas ralentie.

Si un acte est déjà saisi le même jour pour ce séjour, il porte la mention « déjà saisi ce jour ».
Une alerte « Doublon possible » s'affiche avant l'enregistrement si un acte en attente est déjà
saisi ce jour-là, ou coché deux fois le même jour (jour et nuit).

### Écran 3 : récapitulatif du séjour

- Tous les actes du séjour, **dans l'ordre chronologique**, regroupés par jour, avec « Jour » ou « Nuit ».
- « Doublon ? » signale le même acte saisi deux fois le même jour.
- **Annuler** retire un acte saisi par erreur (l'annulation est tracée, et transmise au prochain envoi).
- **Patient suivant** ramène au scan.

---

## 3. Envoyer les saisies

- **Enregistrer** garde les actes dans le téléphone, sans rien envoyer.
- **Envoyer (n)** (accueil et récapitulatif) envoie **toutes** les saisies pas encore envoyées,
  tous patients confondus. On peut envoyer une fois en fin de garde.
  - L'**adresse de destination** est celle des Paramètres (demandée à la première ouverture).
  - « Envoyer » ouvre directement la messagerie du téléphone avec le destinataire, l'objet
    et les saisies **dans le corps du mail** (texte CSV) : il n'y a plus qu'à appuyer sur Envoyer.
    Un lien mail ne permet pas de joindre un fichier, d'où le texte dans le corps.
  - « envoyer en pièce jointe » (sous le bouton) ouvre le menu de partage du téléphone avec un
    fichier CSV, pour choisir une autre appli.
- Le compteur « Envoyer (n) » rappelle ce qui reste à envoyer ; « Tout est envoyé » quand c'est fait.
- **Effacement automatique** : les saisies envoyées sont effacées du téléphone **7 jours après l'envoi**
  (le téléphone ne peut pas vérifier que le message est réellement parti ; ce délai permet de
  renvoyer en cas de problème).
- Un acte **annulé après envoi** repasse « à envoyer » pour que l'annulation soit transmise.

**Destinataire conseillé à terme : une adresse de messagerie sécurisée de santé (MSSanté)**, plutôt qu'un
mail ordinaire, puisque les fichiers contiennent des numéros de dossier.

---

## 4. Faire la synthèse

Page **Synthèse** (lien en bas de l'écran d'accueil, ou
https://guillaumegeri.github.io/saisie-actes-ccam/synthese.html), à ouvrir **sur un ordinateur** :

1. **Exports des téléphones** : sélectionner d'un coup tous les fichiers CSV reçus, **ou coller le
   texte des mails reçus** (plusieurs mails à la suite possible) puis « Ajouter le texte collé » ;
   les en-têtes, signatures et citations sont ignorés.
   - Ils sont fusionnés ; un même fichier reçu deux fois n'est compté qu'une fois.
   - Les actes annulés sont écartés (y compris quand l'annulation arrive dans un envoi ultérieur).
   - Les doublons (même NDA, même date, même code) sont signalés « Doublon ? ».
2. **Planning** (facultatif) : un fichier CSV pour remplir automatiquement l'exécutant.
3. **Télécharger la synthèse (CSV)**.

Tout est traité dans le navigateur : **aucun fichier n'est envoyé sur Internet**.

### Format du planning

Un fichier CSV (séparateur `;` ou `,`) avec trois colonnes :

```
date;creneau;medecin
15/12/2026;jour;Dr A
15/12/2026;nuit;Dr B
```

- `date` : `15/12/2026` ou `2026-12-15`.
- `creneau` : `jour` ou `nuit`.
- La date et le créneau saisis par le médecin font foi : un acte « 15/12, nuit » est attribué au
  médecin de la ligne `15/12/2026;nuit`. Le planning doit donc dater les nuits de la même façon.
- Un acte dont la date n'est pas dans le planning est marqué « exécutant à vérifier ».

---

## 5. Format des fichiers

Fichiers **CSV**, séparateur `;`, encodage UTF-8 (s'ouvrent directement dans Excel).
**Une ligne par code CCAM** : un acte à deux codes (ex. compliance pulmonaire) donne deux lignes.

### Envoi depuis le téléphone

| Colonne | Contenu |
| --- | --- |
| `nda` | Numéro de dossier |
| `date` | Date de l'acte (AAAA-MM-JJ) |
| `nuit_20h_8h` | `oui` ou `non` |
| `code_ccam` | Code CCAM |
| `libelle` | Libellé de l'acte |
| `saisi_le` | Date et heure d'enregistrement (traçabilité) |
| `annule_le` | Date et heure d'annulation, vide sinon |
| `saisi_par` | Initiales de l'utilisateur du téléphone |

```
"260012345";"2026-12-15";"oui";"GFQP001";"Compliance pulmonaire";"2026-12-15T21:14:02Z";"";"GG"
"260012345";"2026-12-15";"oui";"YYYY058";"Compliance pulmonaire";"2026-12-15T21:14:02Z";"";"GG"
```

### Synthèse

Sans les actes annulés, triée par NDA, date, puis jour avant nuit.

| Colonne | Contenu |
| --- | --- |
| `nda`, `date`, `nuit_20h_8h`, `code_ccam`, `libelle` | Comme ci-dessus |
| `executant` | Médecin du planning (vide sans planning) |
| `controle` | `doublon ?` et/ou `executant a verifier` |
| `saisi_par` | Initiales de l'utilisateur qui a saisi l'acte |

```
"260012345";"2026-12-15";"non";"DZQM005";"Échocardiographie transthoracique (ETT)";"Dr A";"";"GG"
```

---

## 6. Modifier la liste des actes

La liste des actes proposés est dans [`actes.js`](actes.js), commune aux trois secteurs.
Elle se modifie directement sur GitHub (icône crayon), sans rien installer :

```js
{
  famille: "Actes fréquents",
  actes: [
    { id: "ett", libelle: "Échocardiographie transthoracique (ETT)", codes: ["DZQM005"] },
    { id: "compliance", libelle: "Compliance pulmonaire", codes: ["GFQP001", "YYYY058"] }
  ]
}
```

- `id` : identifiant court et **unique** ; ne plus le changer une fois des saisies faites.
- `libelle` : texte affiché sur le bouton.
- `codes` : un ou plusieurs codes CCAM, enregistrés ensemble en un seul clic.
- Pour une nouvelle famille (ex. « Abords vasculaires »), copier un bloc `{ famille: …, actes: [ … ] }`.
- Faire valider les codes par le DIM.

La mise à jour arrive sur les téléphones à la prochaine ouverture avec du réseau.

Le catalogue complet utilisé par la recherche est [`ccam.txt`](ccam.txt) : une ligne par acte,
`CODE<tabulation>libellé`, en UTF-8. Pour une nouvelle version de la CCAM, régénérer ce fichier
depuis le CSV de l'Assurance Maladie (colonnes code et libellé uniquement).

---

## 7. Confidentialité

- **Aucune donnée d'identité** : seul le NDA est saisi et stocké, jamais le nom, la date de
  naissance ou un diagnostic. Pas de champ de texte libre.
- **Stockage local** : les saisies restent dans le téléphone (stockage du navigateur) jusqu'à
  l'envoi, puis sont effacées 7 jours après. Aucun serveur ne reçoit de données : GitHub sert
  uniquement les fichiers de l'appli.
- **Photos** : la photo de l'étiquette sert seulement à lire le code ; elle n'est pas conservée
  par l'appli (elle peut rester dans la galerie si elle a été prise avec l'appareil photo).
- **Envoi** : par le menu de partage du téléphone ; privilégier **MSSanté**.
- **Synthèse** : calculée dans le navigateur, rien n'est envoyé.
- Un NDA reste une **donnée de santé pseudonymisée** au sens du RGPD. Avant tout usage avec de
  vrais patients : en parler au **DPO** (registre des traitements, analyse d'impact), à la **DSI**
  et au **RSSI** (téléphones utilisés, messagerie) et au **DIM**.

---

## 8. En cas de problème

| Problème | Solution |
| --- | --- |
| Le scan ne réagit pas | Bouton **Capturer**, ou **Prendre une photo de l'étiquette**. Vérifier la ligne de diagnostic sous le viseur (version, images analysées, erreur). |
| Image floue | Reculer à 15–20 cm, toucher l'image ; essayer **⟲ Objectif** s'il apparaît. |
| Ancienne version affichée | Fermer et rouvrir l'appli avec du réseau ; la ligne de diagnostic indique la version. |
| « Caméra inaccessible » | Autoriser la caméra pour le site dans les réglages du navigateur. |
| Rien à envoyer | « Tout est envoyé » : les saisies sont déjà parties. |
| Changement de téléphone | Envoyer d'abord les saisies : elles ne passent pas d'un téléphone à l'autre. |

Le scan en direct est moins fiable sur **Samsung Internet** que sur **Chrome** ; la photo fonctionne sur les deux.

---

## 9. Limites et suite du projet

**Limites actuelles**
- Les saisies vivent dans chaque téléphone jusqu'à l'envoi ; pas de base commune.
- Pas d'identification du médecin dans l'appli (l'exécutant vient du planning).
- L'envoi dépend du médecin (bouton Envoyer) et de la messagerie choisie.

**Pistes**
- **Appli Android (APK)** emballant la même appli, si l'installation depuis le navigateur ne suffit pas.
- **Serveur interne à l'hôpital** (avec la DSI) : base de données commune, connexion par l'annuaire
  de l'établissement, envoi automatique, plus de fichiers à fusionner.
- Liste d'actes complète validée avec le DIM, format de synthèse adapté au circuit PMSI.

---

## 10. Pour les développeurs

Fichiers statiques, sans compilation ni dépendance à installer.

| Fichier | Rôle |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | Appli de saisie (3 écrans) |
| `lecture.js` | Lecture des codes-barres (photo et vidéo) |
| `actes.js` | Liste des actes |
| `synthese.html`, `synthese.js` | Page de synthèse |
| `manifest.webmanifest`, `sw.js`, `icons/` | Installation (PWA) et hors connexion |
| `vendor/zxing-library.min.js` | [ZXing](https://github.com/zxing-js/library) v0.21.3, licence MIT |

- Tester en local : `python3 -m http.server 8000` puis http://localhost:8000 (la caméra exige HTTPS ou `localhost`).
- Publication : GitHub Pages, branche `main`, dossier racine.
- Après une modification, incrémenter la version (`?v=` dans `index.html`, `VERSION` dans `app.js`,
  `CACHE` dans `sw.js`) pour que les téléphones prennent la nouvelle version.
- Délai d'effacement : `DELAI_PURGE_JOURS` dans `app.js`.
- Données du téléphone : `localStorage`, clé `ccam-saisies-v1`.
