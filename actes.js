// Liste des actes favoris, commune aux 3 secteurs.
// A COMPLETER : renseigner le code CCAM de chaque acte (validé avec le DIM).
// Pour ajouter un acte : copier une ligne { id, libelle, code } dans la bonne famille.
// L'id doit être unique et ne jamais changer une fois des saisies faites.
window.FAVORIS = [
  {
    famille: "Abords vasculaires",
    actes: [
      { id: "cvc", libelle: "Cathéter veineux central", code: "" },
      { id: "art", libelle: "Cathéter artériel", code: "" },
      { id: "dial", libelle: "Cathéter de dialyse", code: "" }
    ]
  },
  {
    famille: "Voies aériennes",
    actes: [
      { id: "iot", libelle: "Intubation", code: "" },
      { id: "fibro", libelle: "Fibroscopie bronchique", code: "" },
      { id: "trach", libelle: "Trachéotomie percutanée", code: "" }
    ]
  },
  {
    famille: "Échographies",
    actes: [
      { id: "ett", libelle: "Échocardiographie", code: "" },
      { id: "echop", libelle: "Échographie pleurale", code: "" }
    ]
  },
  {
    famille: "Ponctions et drainages",
    actes: [
      { id: "drain", libelle: "Drain thoracique", code: "" },
      { id: "pleu", libelle: "Ponction pleurale", code: "" },
      { id: "pl", libelle: "Ponction lombaire", code: "" }
    ]
  },
  {
    famille: "Épuration",
    actes: [
      { id: "eer", libelle: "Séance d'épuration extrarénale", code: "" }
    ]
  }
];
