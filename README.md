# Saisie des actes CCAM

Application pour saisir au lit du patient les **actes CCAM supplémentaires** réalisés en
réanimation, USIP et chirurgie. Le médecin scanne l'étiquette du patient (numéro de dossier, NDA),
touche les actes réalisés, indique la date et si c'était la nuit, puis envoie les saisies.
Une page de synthèse fusionne les envois de tous les téléphones.

> **Prototype.** À utiliser avec des données fictives tant que le projet n'a pas été validé
> avec le DIM, la DSI et le DPO de l'établissement (voir [Confidentialité](#7-confidentialité)).

Adresse : https://guillaumegeri.github.io/saisie-actes-ccam/

**Mode d'emploi pour les utilisateurs** : [`tutoriel.html`](tutoriel.html) (lien « Tutoriel » dans Paramètres) et sa version [`tutoriel.pdf`](tutoriel.pdf) à envoyer. Le PDF est généré depuis la page HTML (impression A4) : le régénérer après toute modification de la page.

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
| **Scanner le n° de dossier** | Cas normal : cadrez **en gros plan le numéro de dossier imprimé** dans le bandeau ; il est lu en continu et proposé quand la même lecture revient deux fois de suite. |
| **Saisir le numéro de dossier** | Si l'étiquette est illisible. |

**Lecture du numéro de dossier** : le code-barres de l'étiquette ne contient que l'IPP, donc
l'appli lit le **texte imprimé**. Cadrez en gros plan la ligne « N° dossier » dans le bandeau du
viseur : le texte est lu en continu, et le numéro à **9 chiffres** est proposé quand la même lecture
revient deux fois de suite. Il n'est **jamais validé seul** : il s'affiche dans le champ NDA,
encadré, à vérifier (et corriger si besoin) avant de toucher **Valider**. Si un code-barres contient
directement un numéro à 9 chiffres, il est accepté aussi ; l'IPP (6 chiffres) est toujours refusé,
comme toute saisie manuelle qui n'a pas 9 chiffres. Le format se règle dans `app.js` (constante
`NB_CHIFFRES_NDA`). La ligne de diagnostic sous la caméra montre ce qui a été lu.

La lecture se fait dans le téléphone, hors ligne, avec Tesseract.js (`vendor/tesseract`, licence
Apache 2.0) ; le module (environ 5 Mo) n'est téléchargé qu'à la première lecture, puis gardé par le
navigateur. Rien n'est envoyé à l'extérieur, aucune image n'est conservée.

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
le catalogue CCAM complet (version 85 applicable au 15/12/2026, 8 269 actes) par code (`GGJB001`) ou par mots, accents facultatifs
(`drainage pleural`). Un résultat se coche comme un favori. Le catalogue (environ 140 Ko
transférés) n'est téléchargé qu'à la première recherche, puis gardé dans le téléphone : la
recherche fonctionne ensuite hors connexion et l'ouverture de l'appli n'est pas ralentie.

Si un acte est déjà saisi pour ce séjour à cette date et dans ce créneau, il porte la mention
« déjà saisi (jour) » ou « déjà saisi (nuit) ».

**Jour et nuit le même jour** : on peut cocher des actes de jour, activer « 20h – 8h », cocher des
actes de nuit, puis tout enregistrer en une fois ; la liste « À enregistrer » indique Jour ou Nuit.
Un **doublon** est le même dossier, le même acte, la même date **et le même créneau** : l'appli le
signale et demande confirmation avant d'enregistrer. Le même acte de jour et de nuit le même jour
n'est pas un doublon : une simple information s'affiche.

### Écran 3 : récapitulatif du séjour

- Tous les actes du séjour, **dans l'ordre chronologique**, regroupés par jour, avec « Jour » ou « Nuit ».
- « Doublon ? » signale le même acte saisi deux fois le même jour dans le même créneau.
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

### Sur un ordinateur du service : enregistrement dans un dossier partagé

Sur un PC de l'hôpital (**Edge ou Chrome**), l'appli peut écrire directement dans un dossier
partagé du réseau, sans mail. Les deux façons de faire cohabitent : téléphone (scan + mail) et
ordinateur (clavier + dossier).

1. Ouvrir https://guillaumegeri.github.io/saisie-actes-ccam/ dans Edge ou Chrome
   (ou la copie locale, voir plus bas).
2. **Paramètres** (ouverts d'office la première fois) : initiales, **Cet appareil : Ordinateur**,
   **Choisir…** le dossier partagé (lecteur réseau, par ex. `Z:\Actes CCAM`), puis un **nom de poste**
   (ex. `rea-pc1`). Le navigateur demande d'autoriser la modification des fichiers : accepter.
3. À l'accueil : choisir les initiales de la personne qui saisit (« Saisi par »), taper le numéro
   de dossier (9 chiffres) puis Entrée, cocher les actes, **Enregistrer**.

À chaque enregistrement, les saisies sont écrites dans le dossier, dans **un fichier par poste et
par jour** : `actes_<poste>_<AAAA-MM-JJ>.csv` (même format que l'export CSV). Deux ordinateurs
n'écrivent donc jamais dans le même fichier. Une annulation est écrite dans le fichier du jour où
elle est faite ; la Synthèse l'applique à l'acte d'origine.

- Le dossier est mémorisé. Après un redémarrage du navigateur, celui-ci redemande simplement
  l'autorisation d'écrire au premier enregistrement.
- Si le réseau ou le dossier est inaccessible, les saisies restent sur le poste et le bouton
  **Écrire dans le dossier (n)** permet de réessayer. « Tout est écrit dans le dossier » quand c'est fait.
- Sur ordinateur, pas de scan : le numéro de dossier se tape au clavier.
- Firefox ne sait pas écrire dans un dossier : utiliser Edge ou Chrome.

**Si le réseau de l'hôpital bloque GitHub Pages** : copier l'appli dans le dossier partagé et
l'ouvrir depuis là.
1. Sur un poste qui a accès à Internet, télécharger
   https://github.com/guillaumegeri/saisie-actes-ccam/archive/refs/heads/main.zip et le décompresser
   (le sous-dossier `vendor/tesseract`, qui ne sert qu'au scan sur téléphone, peut être supprimé).
2. Copier le dossier obtenu sur le partage réseau, par ex. `Z:\Actes CCAM\appli\`.
3. Sur chaque poste, ouvrir `index.html` de ce dossier avec Edge ou Chrome (glisser le fichier dans
   le navigateur), et l'ajouter aux favoris. La page Synthèse s'ouvre de la même façon.
   Choisir comme dossier d'enregistrement un autre dossier que celui de l'appli.

---

## 4. Faire la synthèse

Page **Synthèse** (lien en bas de l'écran d'accueil, ou
https://guillaumegeri.github.io/saisie-actes-ccam/synthese.html), à ouvrir **sur un ordinateur** :

1. **Dossier partagé** (saisies des ordinateurs) : choisir le dossier ; tous ses fichiers CSV sont
   lus d'un coup, y compris un planning (`date;creneau;medecin`) s'il y en a un. Les CSV des
   téléphones déposés dans ce dossier sont lus aussi.
   **Exports des téléphones** : sélectionner d'un coup tous les fichiers CSV reçus, **ou coller le
   texte des mails reçus** (plusieurs mails à la suite possible) puis « Ajouter le texte collé » ;
   les en-têtes, signatures et citations sont ignorés.
   - Ils sont fusionnés ; un même fichier reçu deux fois n'est compté qu'une fois.
   - Les actes annulés sont écartés (y compris quand l'annulation arrive dans un envoi ultérieur).
   - Les doublons (même NDA, même date, même créneau, même code) sont signalés « Doublon ? ».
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
| `libelle_ccam` | Intitulé officiel CCAM du code (raccourci à 100 caractères) ; le nom court du favori reste dans `libelle` |

```
"260012345";"2026-12-15";"oui";"GFQP001";"Compliance pulmonaire";"2026-12-15T21:14:02Z";"";"GG";"Mesure de la compliance [de l'élasticité] pulmonaire"
"260012345";"2026-12-15";"oui";"YYYY058";"Compliance pulmonaire";"2026-12-15T21:14:02Z";"";"GG";"Supplément pour réalisation de gaz du sang…"
```

### Synthèse

Sans les actes annulés, triée par NDA, date, puis jour avant nuit.

| Colonne | Contenu |
| --- | --- |
| `nda`, `date`, `nuit_20h_8h`, `code_ccam`, `libelle` | Comme ci-dessus |
| `libelle_ccam` | Libellé officiel du catalogue CCAM pour ce code (favoris compris) |
| `executant` | Médecin du planning (vide sans planning) |
| `controle` | `doublon ?` et/ou `executant a verifier` |
| `saisi_par` | Initiales de l'utilisateur qui a saisi l'acte |

```
"260012345";"2026-12-15";"non";"DZQM005";"Échocardiographie transthoracique (ETT)";"Échographie-doppler transthoracique du coeur…";"Dr A";"";"GG"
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
depuis le fichier de l'Assurance Maladie (ccam-vNN.xls : colonnes Code et Texte, une ligne par
code, première activité).

---

## 7. Confidentialité

- **Aucune donnée d'identité** : seul le NDA est saisi et stocké, jamais le nom, la date de
  naissance ou un diagnostic. Pas de champ de texte libre.
- **Stockage local** : les saisies restent dans le téléphone (stockage du navigateur) jusqu'à
  l'envoi, puis sont effacées 7 jours après. Aucun serveur ne reçoit de données : GitHub sert
  uniquement les fichiers de l'appli.
- **Images** : l'image de la caméra sert seulement à lire le numéro ; elle n'est pas conservée.
- **Envoi** : par le menu de partage du téléphone ; privilégier **MSSanté**.
- **Synthèse** : calculée dans le navigateur, rien n'est envoyé.
- Un NDA reste une **donnée de santé pseudonymisée** au sens du RGPD. Avant tout usage avec de
  vrais patients : en parler au **DPO** (registre des traitements, analyse d'impact), à la **DSI**
  et au **RSSI** (téléphones utilisés, messagerie) et au **DIM**.

---

## 8. En cas de problème

| Problème | Solution |
| --- | --- |
| Le numéro n'est pas lu | Gros plan sur la ligne « N° dossier », bien éclairée ; sinon saisie manuelle. Vérifier la ligne de diagnostic sous le viseur (version, images analysées, erreur). |
| Image floue | Reculer un peu (le zoom compense), toucher l'image pour la mise au point. |
| Ancienne version affichée | Fermer et rouvrir l'appli avec du réseau ; la ligne de diagnostic indique la version. |
| « Caméra inaccessible » | Autoriser la caméra pour le site dans les réglages du navigateur. |
| Rien à envoyer | « Tout est envoyé » : les saisies sont déjà parties. |
| Changement de téléphone | Envoyer d'abord les saisies : elles ne passent pas d'un téléphone à l'autre. |

Testé sur Samsung Internet ; Chrome fonctionne aussi.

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

Fichiers statiques, sans compilation ni dépendance à installer (Node.js ne sert qu'aux tests).

| Fichier | Rôle |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | Appli de saisie (3 écrans), modes téléphone et ordinateur |
| `dossier.js` | Mode ordinateur : écriture dans le dossier partagé (File System Access API) |
| `ccam-data.js` | Copie de `ccam.txt` en script, pour l'appli ouverte en `file://` |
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
- Après une mise à jour de `ccam.txt`, régénérer `ccam-data.js` :
  `python3 -c "import json;t=open('ccam.txt',encoding='utf-8').read();open('ccam-data.js','w',encoding='utf-8').write('window.CCAM_TEXTE = '+json.dumps(t,ensure_ascii=False)+';\n')"`
- Mode de l'appareil : `localStorage` `ccam-mode` (`tel` ou `pc` ; par défaut `pc` sur un
  ordinateur Edge/Chrome), nom du poste `ccam-poste`, dossier choisi dans IndexedDB `ccam-dossier`.
- Données du téléphone : `localStorage`, clé `ccam-saisies-v1`.

### Tests automatiques

GitHub lance les tests à chaque pull request et à chaque modification de `main` (onglet **Actions** ;
coche verte = tout va bien, croix rouge = quelque chose est cassé). Ils ouvrent l'appli dans un vrai
navigateur, avec des données fictives. Un échec n'empêche pas la publication d'une modification faite
directement sur `main` : regarder la coche après coup.

| Fichier | Ce qui est vérifié |
| --- | --- |
| `tests/fichiers.spec.js` | `actes.js` (identifiants, codes présents dans la CCAM), catalogue, numéros de version, fichiers manquants |
| `tests/saisie.spec.js` | Numéro de dossier, dates, nuit, doublons, annulation, recherche dans le catalogue |
| `tests/envoi.spec.js` | Mail, export CSV, effacement après 7 jours |
| `tests/ordinateur.spec.js` | Écriture dans le dossier partagé, réseau coupé |
| `tests/scan.spec.js` | Lecture du numéro imprimé et des codes-barres, avec une caméra simulée |
| `tests/synthese.spec.js` | Fusion, annulations, doublons, planning, export |
| `tests/hors-ligne.spec.js` | Fonctionnement sans réseau et depuis une copie locale |

Sur un ordinateur (Node.js 22 et Python 3) : `npm ci`, `npx playwright install chromium`, puis `npm test`.
Non couvert : la vraie caméra (mise au point, éclairage), Samsung Internet lui-même et le vrai
sélecteur de dossier du navigateur ; à essayer à la main.
