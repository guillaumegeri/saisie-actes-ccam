// Liste des actes favoris, commune aux 3 secteurs.
// Pour ajouter un acte : copier une ligne { id, libelle, codes } dans la bonne famille.
// - id : unique, ne jamais le changer une fois des saisies faites.
// - codes : un ou plusieurs codes CCAM saisis ensemble (un clic = tous les codes).
// On peut ajouter d'autres familles sur le même modèle.
window.FAVORIS = [
  {
    famille: "Actes fréquents",
    actes: [
      { id: "ett", libelle: "Échocardiographie transthoracique (ETT)", codes: ["DZQM005"] },
      { id: "echo-thorax", libelle: "Échographie thoracique", codes: ["GFQM001"] },
      { id: "compliance", libelle: "Compliance pulmonaire", codes: ["GFQP001", "YYYY058"] },
      { id: "gds", libelle: "Gaz du sang", codes: ["GLHF001"] },
      { id: "echo-vesicale", libelle: "Échographie vésicale (bladder)", codes: ["JDQM001"] },
      { id: "pl", libelle: "Ponction lombaire (PL)", codes: ["AFHB002"] },
      { id: "echo-guidage", libelle: "Échoguidage", codes: ["YYYY028"] },
      { id: "kt-dialyse", libelle: "KT de dialyse", codes: ["EPLF003"] },
      { id: "dialyse-ira", libelle: "Dialyse / IRA", codes: ["JVJF005"] },
      { id: "dialyse-irc", libelle: "Dialyse / IRC", codes: ["JVJF008"] },
      { id: "pca-morphine", libelle: "PCA morphine", codes: ["ANMP001"] },
      { id: "irrigations-vesicales", libelle: "Irrigations vésicales", codes: ["JDJD002"] },
      { id: "sonde-vesicale", libelle: "Sonde vésicale", codes: ["JDLD001"] },
      { id: "dtc", libelle: "Doppler transcrânien", codes: ["EAQM004"] }
    ]
  }
];
