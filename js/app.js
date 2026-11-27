/* =========================================================
   Ça fait combien ? – le programme de l'application
   ---------------------------------------------------------
   Ce fichier fait 4 choses :
   1. il charge la liste des pays (data/pays.json)
   2. il récupère les taux de change sur Internet
   3. il gère le convertisseur
   4. il gère l'écran « Bon prix ? »
   ========================================================= */

/* ---------- Constantes ---------- */

// Le franc pacifique est attaché à l'euro : 1 euro = 119,33174 F, toujours.
// On récupère donc les taux par rapport à l'euro, puis on multiplie.
const XPF_PAR_EURO = 119.33174;

// Deux services gratuits, sans clé. Si le premier ne répond pas, on essaie le second.
const API_TAUX_1 = "https://open.er-api.com/v6/latest/EUR";
const API_TAUX_2 = "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.json";

// On ne redemande les taux que s'ils ont plus de 12 heures.
const DUREE_VALIDITE_TAUX = 12 * 60 * 60 * 1000; // en millisecondes

/* ---------- L'état de l'application ----------
   Tout ce que l'application doit « se rappeler » est rangé ici. */
const etat = {
  donnees: null,        // le contenu de pays.json
  pays: null,           // le pays choisi
  devise: null,         // la devise choisie (ex : THB)
  sens: "versXPF",      // "versXPF" = devise → F ; "depuisXPF" = F → devise
  categorie: null,      // la catégorie choisie dans « Bon prix ? »
  taux: {},             // ex : { THB: 3.17 } = combien de F pour 1 unité
  dateTaux: null,       // date des taux en ligne (null = taux de secours)
};

/* ---------- Petits raccourcis ---------- */

// Trouve un élément de la page par son id
function $(id) {
  return document.getElementById(id);
}

// Lire et écrire dans la mémoire du téléphone (localStorage).
// try/catch : certains navigateurs (mode privé) refusent, l'appli marche quand même.
function lireMemoire(cle) {
  try {
    return JSON.parse(localStorage.getItem(cle));
  } catch (e) {
    return null;
  }
}
function ecrireMemoire(cle, valeur) {
  try {
    localStorage.setItem(cle, JSON.stringify(valeur));
  } catch (e) {
    /* tant pis */
  }
}

/* ---------- Les nombres ---------- */

// Transforme ce que la personne tape ("1 500,50") en nombre (1500.5)
function lireNombre(texte) {
  const propre = texte.replace(/[\s  ]/g, "").replace(",", ".");
  const nombre = parseFloat(propre);
  return isNaN(nombre) ? 0 : nombre;
}

// Affiche un montant en francs : 3170 → "3 170 F"
function formaterXPF(montant) {
  const arrondi = montant < 10 ? Math.round(montant * 10) / 10 : Math.round(montant);
  return arrondi.toLocaleString("fr-FR") + " F";
}

// Affiche un montant en devise locale : 1500 → "1 500 ฿"
function formaterLocal(montant, devise) {
  // Le dollar et le ringgit ont des centimes, les autres non.
  const decimales = ["USD", "MYR"].includes(devise.code) ? 2 : 0;
  const texte = montant.toLocaleString("fr-FR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimales,
  });
  return texte + " " + devise.symbole;
}

// Arrondit à un « joli » nombre : 1, 2, 5, 10, 20, 50, 100…
function joliNombre(n) {
  const puissance = Math.pow(10, Math.floor(Math.log10(n)));
  const debut = n / puissance;
  let joli;
  if (debut < 1.5) joli = 1;
  else if (debut < 3.5) joli = 2;
  else if (debut < 7.5) joli = 5;
  else joli = 10;
  return joli * puissance;
}

// Le taux de la devise choisie (combien de F pour 1 unité)
function tauxActuel() {
  return etat.taux[etat.devise.code] || etat.devise.taux_secours;
}

/* =========================================================
   1. DÉMARRAGE
   ========================================================= */
async function demarrer() {
  // Charger la liste des pays
  const reponse = await fetch("data/pays.json");
  etat.donnees = await reponse.json();

  // Retrouver les choix de la dernière visite (s'il y en a)
  const souvenir = lireMemoire("choix") || {};
  etat.pays = etat.donnees.pays.find((p) => p.id === souvenir.pays) || etat.donnees.pays[0];
  etat.devise = etat.pays.devises.find((d) => d.code === souvenir.devise) || etat.pays.devises[0];
  etat.sens = souvenir.sens || "versXPF";
  etat.categorie =
    etat.donnees.categories.find((c) => c.id === souvenir.categorie) || etat.donnees.categories[0];

  // Construire les boutons
  afficherBoutonsPays();
  afficherBoutonsCategories();
  brancherEvenements();

  // Taux : d'abord ceux gardés en mémoire, puis on essaie d'actualiser
  const tauxEnMemoire = lireMemoire("taux");
  if (tauxEnMemoire) {
    etat.taux = tauxEnMemoire.taux;
    etat.dateTaux = tauxEnMemoire.date;
  }
  toutMettreAJour();

  const tropVieux = !etat.dateTaux || Date.now() - etat.dateTaux > DUREE_VALIDITE_TAUX;
  if (tropVieux) chargerTaux();
}

/* =========================================================
   2. LES TAUX DE CHANGE
   ========================================================= */
async function chargerTaux() {
  $("texte-taux").textContent = "Mise à jour des taux…";

  // La liste des codes à chercher (THB, VND, USD…)
  const codes = [];
  etat.donnees.pays.forEach((p) => p.devises.forEach((d) => codes.push(d.code)));

  try {
    let tauxEuro; // combien d'unités de devise pour 1 euro

    try {
      // Premier service
      const r = await fetch(API_TAUX_1);
      const json = await r.json();
      if (json.result !== "success") throw new Error("réponse invalide");
      tauxEuro = json.rates; // ex : { THB: 37.6, ... }
    } catch (e) {
      // Second service (les codes y sont en minuscules)
      const r = await fetch(API_TAUX_2);
      const json = await r.json();
      tauxEuro = {};
      Object.keys(json.eur).forEach((code) => (tauxEuro[code.toUpperCase()] = json.eur[code]));
    }

    // Conversion en « F pour 1 unité »
    const nouveauxTaux = {};
    codes.forEach((code) => {
      if (tauxEuro[code]) nouveauxTaux[code] = XPF_PAR_EURO / tauxEuro[code];
    });

    etat.taux = nouveauxTaux;
    etat.dateTaux = Date.now();
    ecrireMemoire("taux", { taux: etat.taux, date: etat.dateTaux });
  } catch (erreur) {
    // Pas de connexion : on garde ce qu'on a (mémoire ou taux de secours)
    console.log("Taux non mis à jour :", erreur);
  }

  toutMettreAJour();
}

// Affiche la ligne « 1 ฿ = 3,17 F · taux du … »
function afficherInfoTaux() {
  const d = etat.devise;
  const unite = "1 " + d.symbole + " = " + tauxActuel().toLocaleString("fr-FR", { maximumSignificantDigits: 3 }) + " F";

  let quand;
  if (etat.taux[d.code] && etat.dateTaux) {
    const date = new Date(etat.dateTaux);
    quand = "taux du " + date.toLocaleDateString("fr-FR") + " à " +
      date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  } else {
    quand = "taux approximatif (hors ligne)";
  }
  $("texte-taux").textContent = unite + " · " + quand;
}

/* =========================================================
   3. LES BOUTONS (pays, devises, catégories)
   ========================================================= */
function afficherBoutonsPays() {
  const zone = $("liste-pays");
  zone.innerHTML = "";

  etat.donnees.pays.forEach((pays) => {
    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "bouton-pays" + (pays === etat.pays ? " actif" : "");
    bouton.innerHTML = '<span class="drapeau">' + pays.drapeau + "</span>" + pays.nom;
    bouton.setAttribute("aria-pressed", pays === etat.pays);

    bouton.addEventListener("click", () => {
      etat.pays = pays;
      etat.devise = pays.devises[0];
      afficherBoutonsPays();
      toutMettreAJour();
    });
    zone.appendChild(bouton);
  });
}

// La bascule dollar / riel (seulement si le pays a plusieurs devises)
function afficherChoixDevise() {
  const zone = $("choix-devise");
  zone.innerHTML = "";

  if (etat.pays.devises.length < 2) {
    zone.hidden = true;
    return;
  }
  zone.hidden = false;

  etat.pays.devises.forEach((devise) => {
    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.textContent = devise.symbole + " " + devise.nom;
    bouton.className = devise === etat.devise ? "actif" : "";
    bouton.setAttribute("aria-pressed", devise === etat.devise);
    bouton.addEventListener("click", () => {
      etat.devise = devise;
      toutMettreAJour();
    });
    zone.appendChild(bouton);
  });
}

function afficherBoutonsCategories() {
  const zone = $("liste-categories");
  zone.innerHTML = "";

  etat.donnees.categories.forEach((cat) => {
    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "bouton-categorie" + (cat === etat.categorie ? " actif" : "");
    bouton.innerHTML = '<span class="emoji">' + cat.emoji + "</span>" + cat.nom;
    bouton.setAttribute("aria-pressed", cat === etat.categorie);
    bouton.addEventListener("click", () => {
      etat.categorie = cat;
      afficherBoutonsCategories();
      toutMettreAJour();
    });
    zone.appendChild(bouton);
  });
}

/* =========================================================
   4. LE CONVERTISSEUR
   ========================================================= */
function mettreAJourConvertisseur() {
  const d = etat.devise;
  const montant = lireNombre($("montant").value);

  if (etat.sens === "versXPF") {
    // Devise locale → francs
    $("etiquette-depart").textContent = "Prix en " + d.nom;
    $("symbole-depart").textContent = d.symbole;
    $("etiquette-arrivee").textContent = "En francs pacifique";
    $("texte-inverser").textContent = "F → " + d.nom;
    $("resultat").textContent = formaterXPF(montant * tauxActuel());
  } else {
    // Francs → devise locale
    $("etiquette-depart").textContent = "Montant en francs pacifique";
    $("symbole-depart").textContent = "F";
    $("etiquette-arrivee").textContent = "En " + d.nom;
    $("texte-inverser").textContent = d.nom + " → F";
    $("resultat").textContent = formaterLocal(montant / tauxActuel(), d);
  }
}

// Le tableau « Repères rapides » : environ 100 F, 500 F, 1 000 F… en devise locale
function mettreAJourReperes() {
  const d = etat.devise;
  const taux = tauxActuel();
  const corps = $("tableau-reperes");
  corps.innerHTML = "";

  const ciblesXPF = [100, 500, 1000, 2000, 5000, 10000];
  const dejaVus = [];

  ciblesXPF.forEach((cible) => {
    const local = joliNombre(cible / taux);
    if (dejaVus.includes(local)) return; // pas deux fois la même ligne
    dejaVus.push(local);

    const ligne = document.createElement("tr");
    ligne.innerHTML =
      "<td>" + formaterLocal(local, d) + "</td>" +
      '<td class="fleche">→</td>' +
      "<td>" + formaterXPF(local * taux) + "</td>";
    corps.appendChild(ligne);
  });
}

/* =========================================================
   5. ÉCRAN « BON PRIX ? »
   ========================================================= */
function mettreAJourBonPrix() {
  const d = etat.devise;
  const cat = etat.categorie;
  const prix = lireNombre($("prix-demande").value);

  $("etiquette-prix").textContent = cat.nom + " : prix demandé en " + d.nom;
  $("symbole-prix").textContent = d.symbole;

  const fourchette = d.prix[cat.id]; // [minimum, maximum]
  const carte = $("verdict");

  // Rien de tapé, ou pas de données pour cette catégorie : on cache le verdict
  if (!prix || !fourchette) {
    $("prix-en-xpf").textContent = prix ? "= " + formaterXPF(prix * tauxActuel()) : "";
    carte.hidden = true;
    return;
  }

  const [min, max] = fourchette;
  $("prix-en-xpf").textContent = "= " + formaterXPF(prix * tauxActuel());

  // Le verdict
  let couleur, titre, texte;
  if (prix < min) {
    couleur = "vert";
    titre = "👍 Bonne affaire";
    texte = "C'est moins cher que d'habitude. Vérifiez quand même la qualité.";
  } else if (prix <= max) {
    couleur = "vert";
    titre = "✅ Prix correct";
    texte = "C'est le prix normal pour ici.";
  } else if (prix <= max * 1.5) {
    couleur = "jaune";
    titre = "⚠️ Un peu cher";
    texte = "Vous pouvez négocier ou comparer avec le voisin.";
  } else {
    couleur = "rouge";
    titre = "⛔ Trop cher";
    texte = "C'est bien au-dessus du prix normal. Négociez ou allez ailleurs.";
  }

  carte.hidden = false;
  carte.className = "carte verdict " + couleur;
  $("verdict-titre").textContent = titre;
  $("verdict-texte").textContent = texte;
  $("fourchette").textContent =
    "Prix normal : " + formaterLocal(min, d) + " à " + formaterLocal(max, d) +
    " (" + formaterXPF(min * tauxActuel()) + " à " + formaterXPF(max * tauxActuel()) + ")";

  // La jauge va de 0 à 2 fois le maximum
  const fin = max * 2;
  const pourcent = (valeur) => Math.min(100, (valeur / fin) * 100) + "%";
  $("jauge-zone").style.left = pourcent(min);
  $("jauge-zone").style.width = ((max - min) / fin) * 100 + "%";
  $("jauge-curseur").style.left = pourcent(prix);
}

/* =========================================================
   6. TOUT RELIER
   ========================================================= */

// Redessine tout l'écran et retient les choix
function toutMettreAJour() {
  afficherChoixDevise();
  mettreAJourConvertisseur();
  mettreAJourReperes();
  mettreAJourBonPrix();
  afficherInfoTaux();

  ecrireMemoire("choix", {
    pays: etat.pays.id,
    devise: etat.devise.code,
    sens: etat.sens,
    categorie: etat.categorie.id,
  });
}

function brancherEvenements() {
  // Le résultat change à chaque chiffre tapé
  $("montant").addEventListener("input", mettreAJourConvertisseur);
  $("prix-demande").addEventListener("input", mettreAJourBonPrix);

  // Inverser le sens de conversion
  $("bouton-inverser").addEventListener("click", () => {
    etat.sens = etat.sens === "versXPF" ? "depuisXPF" : "versXPF";
    $("montant").value = "";
    toutMettreAJour();
    $("montant").focus();
  });

  // Actualiser les taux à la main
  $("bouton-actualiser").addEventListener("click", chargerTaux);

  // Les onglets en bas
  document.querySelectorAll(".onglet").forEach((onglet) => {
    onglet.addEventListener("click", () => {
      document.querySelectorAll(".onglet").forEach((o) => o.classList.remove("actif"));
      document.querySelectorAll(".ecran").forEach((e) => (e.hidden = true));
      onglet.classList.add("actif");
      $(onglet.dataset.ecran).hidden = false;
    });
  });
}

/* =========================================================
   7. APPLICATION INSTALLABLE (PWA)
   ========================================================= */

// Le « service worker » garde l'appli en mémoire pour qu'elle marche sans Internet
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js");
  });
}

// Sur Android, le navigateur propose d'installer l'appli : on affiche notre bouton
let demandeInstallation = null;
window.addEventListener("beforeinstallprompt", (evenement) => {
  evenement.preventDefault();
  demandeInstallation = evenement;
  $("bouton-installer").hidden = false;
});
$("bouton-installer").addEventListener("click", async () => {
  if (!demandeInstallation) return;
  demandeInstallation.prompt();
  await demandeInstallation.userChoice;
  demandeInstallation = null;
  $("bouton-installer").hidden = true;
});

// C'est parti !
demarrer();
