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

« Enregistrer » garde les actes dans le téléphone. Le bouton « Envoyer (n) » (accueil et
récapitulatif) ouvre la feuille de partage du téléphone (mail, messagerie…) avec un CSV de toutes les
saisies pas encore envoyées, tous patients confondus. Une saisie annulée après envoi repasse « à
envoyer » pour transmettre l'annulation. Les saisies envoyées sont effacées du téléphone 7 jours après
l'envoi (`DELAI_PURGE_JOURS` dans `app.js`) : le téléphone ne peut pas vérifier que le mail est
réellement parti. Les fichiers reçus se fusionnent dans la page Synthèse. Préférer une messagerie sécurisée de santé (MSSanté) à un mail ordinaire.

Un acte fait à 2h du matin prend la date du jour où il est réalisé, avec « nuit » coché.
L'exécutant n'est pas saisi : il sera attribué plus tard à partir du planning des médecins.

## Synthèse (`synthese.html`)

Page à ouvrir sur un ordinateur, depuis le lien « Synthèse » de l'écran d'accueil :

1. Charger les exports CSV de plusieurs téléphones : ils sont fusionnés, une ligne importée deux fois
   n'est gardée qu'une fois, et les actes annulés sont écartés.
2. Repérage des doublons : même NDA, même date, même code CCAM.
3. Planning facultatif (`date;creneau;medecin`, créneau `jour` ou `nuit`) : l'exécutant est celui du
   planning pour la date et le créneau saisis par le médecin, qui font foi. Une date absente du planning
   est marquée « exécutant à vérifier ».
4. Téléchargement de la synthèse en CSV.

Tout est traité dans le navigateur : aucun fichier n'est envoyé.

## Liste des actes

Les favoris sont dans `actes.js`. Un acte peut porter plusieurs codes CCAM (ex. compliance pulmonaire : GFQP001 + YYYY058) ; l'export CSV donne alors une ligne par code.

## Tester

Fichiers statiques, sans compilation. La caméra n'est accessible que sur une page servie
en HTTPS (ou `localhost`). Sur un ordinateur : `python3 -m http.server 8000`, puis
http://localhost:8000.

## Installer sur le téléphone

L'appli est une PWA : ouverte une fois dans le navigateur, elle peut être ajoutée à l'écran d'accueil
(Samsung Internet : menu ≡ › « Ajouter page à » › « Écran d'accueil » ; Chrome : menu ⋮ ›
« Installer l'application »). Elle s'ouvre alors en plein écran avec son icône et fonctionne hors
connexion (`sw.js`).

## Fichiers

- `index.html`, `styles.css`, `app.js` : l'application
- `actes.js` : la liste des actes favoris
- `vendor/zxing-library.min.js` : lecture des codes-barres ([ZXing](https://github.com/zxing-js/library), licence MIT, v0.21.3)

## Pour une mise en service réelle

À voir avec la DSI, le DIM et le DPO : hébergement sur un serveur de l'hôpital,
authentification par l'annuaire de l'établissement, base de données serveur à la place du
stockage dans le navigateur, journal d'audit.
