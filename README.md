# Saisie des actes CCAM – prototype

Application web pour saisir au lit du patient les actes CCAM supplémentaires
(réanimation, USIP, chirurgie), à partir du numéro de dossier (NDA) lu sur l'étiquette.

**Prototype : données fictives uniquement.** Les saisies sont gardées dans le navigateur
du téléphone (localStorage). Aucun nom de patient n'est saisi ni stocké.

## Parcours

1. **Scanner l'étiquette** (caméra du téléphone) ou saisir le NDA à la main.
2. **Choisir les actes** : date (aujourd'hui par défaut), bouton « 20h – 8h » pour la nuit,
   plusieurs actes touchés puis enregistrés en une fois. Alerte si un acte est déjà saisi le même jour.
3. **Récapitulatif chronologique** du séjour : jour/nuit, repérage des doublons, annulation tracée,
   export CSV (séjour ou toutes les saisies).

Un acte fait à 2h du matin prend la date du jour où il est réalisé, avec « nuit » coché.
L'exécutant n'est pas saisi : il sera attribué plus tard à partir du planning des médecins.

## Liste des actes

Les favoris sont dans `actes.js`. Un acte peut porter plusieurs codes CCAM (ex. compliance pulmonaire : GFQP001 + YYYY058) ; l'export CSV donne alors une ligne par code.

## Tester

Fichiers statiques, sans compilation. La caméra n'est accessible que sur une page servie
en HTTPS (ou `localhost`). Sur un ordinateur : `python3 -m http.server 8000`, puis
http://localhost:8000.

## Fichiers

- `index.html`, `styles.css`, `app.js` : l'application
- `actes.js` : la liste des actes favoris
- `vendor/zxing-library.min.js` : lecture des codes-barres ([ZXing](https://github.com/zxing-js/library), licence MIT, v0.21.3)

## Pour une mise en service réelle

À voir avec la DSI, le DIM et le DPO : hébergement sur un serveur de l'hôpital,
authentification par l'annuaire de l'établissement, base de données serveur à la place du
stockage dans le navigateur, journal d'audit.
