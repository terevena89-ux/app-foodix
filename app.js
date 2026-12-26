// =========================================================
// Foodix — mes recettes, le menu de la semaine et la liste de courses.
// Données : Firebase (connexion Google + base Firestore), synchronisées
// entre le téléphone et le PC, et gardées sur l'appareil pour marcher hors ligne.
//
// Plan du fichier :
//   1. Réglages de base        5. Écran Recettes
//   2. Stockage (Firebase)     6. Fiche recette
//   3. Utilitaires             7. Réglages, thème, Excel
//   4. Affichage général       8. Clics et démarrage
// =========================================================

// Firebase n'est PAS chargé ici d'office : il arrive « à la demande » dans chargerFirebase() (partie 2).
// Ainsi, si ses serveurs ne répondent pas, l'appli démarre quand même et affiche un message
// (et le mode démo, qui n'en a pas besoin, marche toujours).
const FB = "https://www.gstatic.com/firebasejs/12.4.0/";
let initializeApp, getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, onAuthStateChanged, signOut,
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, onSnapshot, setDoc, deleteDoc, writeBatch, deleteField, terminate, clearIndexedDbPersistence;
import { firebaseConfig } from "./firebase-config.js";
import { chargerExcelJS, ajouterFeuille, telechargerClasseur, lireClasseur } from "./excel-style.js";
import { norm, parseItem, keyOf, keyOfAncien, aisleOf, auPlacard, rayonMenage, aisleLabel, AISLES_FOOD, RAYONS_MENAGE, ICONES, fmtQty, ingImg, dishImg, MC, mcIng, mcPlat, mcCherche, PERSO, brut } from "./pixel.js";
import { ouvrirAtelier, fermerAtelier, atelierOuvert } from "./atelier.js";
// Version PC (2.0.0) : tout est dans pc.js / pc.css ; ici, seulement des aiguillages « estPC() »
import { initPC, changerCadre, renderPC, renderCote, majCadre, allerPC, listePC, clicPC, ouvertPC, fermerDessusPC, fichePC, couperIng, ingEchelle, echelle, portionsFiche, changerPortionsFiche, oublierPortions, formPC, brancherFormPC, lireIngsPC, lireEtapesPC, livresPC } from "./pc.js";

/* ---------- 1. Réglages de base ---------- */

const VERSION = "2.1.4";
const NOM_APPLI = "app-foodix"; // dossier dans Firestore et début du nom des fichiers Excel

// Les échelles de 1 à 3 et leurs libellés
const NIVEAUX = {
  prix: ["€", "€€", "€€€"],
  difficulte: ["Facile", "Moyenne", "Difficile"],
  temps: ["Rapide", "Moyen", "Long"],
  maitrise: ["À apprendre", "En progrès", "Maîtrisée"]
};

// Colonnes du fichier Excel : [clé dans l'appli, en-tête Excel, largeur, type]
// Types : oui = Oui / Non ; niv = libellé d'une échelle 1-3 ; liste = éléments séparés par « ; »
const COLONNES = [
  ["id", "ID", 30], ["nom", "Nom", 34], ["famille", "Famille", 16], ["variante", "Variante", 14], ["categorie", "Catégorie", 16],
  ["saison", "Saison", 10], ["origine", "Origine", 15], ["preparation", "Préparation", 13],
  ["vege", "Végé", 8, "oui"], ["favori", "Favori", 8, "oui"], ["prep", "Lunchbox", 11, "oui"], ["date", "Invités", 9, "oui"], ["luxe", "Luxe", 7, "oui"],
  ["prix", "Prix", 7, "niv"], ["difficulte", "Difficulté", 11, "niv"], ["temps", "Temps", 9, "niv"], ["maitrise", "Maîtrise", 13, "niv"],
  ["alcool", "Alcool", 14], ["alcoolBase", "Alcool de base", 14], ["verre", "Verre", 12], ["methode", "Méthode", 12],   // cocktails
  ["portions", "Portions", 9, "nombre"], ["ingredients", "Ingrédients", 70, "liste"],
  ["suggeres", "Ingrédients suggérés", 12, "oui"], ["source", "Source", 24], ["page", "Page", 7, "page"], ["lien", "Lien", 30], ["notes", "Notes", 40], ["etapes", "Étapes", 60, "etapes"],
  ["averif", "À vérifier", 26, "verif"]
];

// Mode démo (adresse qui finit par ?demo) : données gardées dans ce navigateur
// seulement, sans connexion. Sert à tester l'appli sans toucher aux vraies données.
const MODE_DEMO = new URLSearchParams(location.search).has("demo");

// État de l'appli : tout ce qui est affiché vient d'ici
// Réglages du tirage, communs au téléphone et au PC (synchronisés)
const PREFS_DEFAUT = { nb: 5, pers: 2, vege: false, rapide: false, avance: false, invites: false };

const S = {
  recettes: [], pret: false, compte: "",
  menus: [],                              // les listes de courses : la plus récente = en cours, celle d'avant = archive
  propo: { repas: [] },                   // onglet Menu : les plats proposés, pas encore dans la liste
  histo: [],                              // plats des 2 listes effacées avant l'archive (pour varier le tirage)
  prefs: Object.assign({}, PREFS_DEFAUT),
  toujours: [],                           // ancien réglage « Toujours dans la liste » : repris dans la banque au 1er lancement
  banque: [],                             // banque d'ingrédients : seulement ce qui est noté à la main (voir banque())
  bq: { ouvert: false, onglet: "ing", rec: false, placard: false, verif: false, plus: [], detail: null, suppr: null, scroll: 0 },  // écran de la banque (voir 4 quater)
  tests: [], photos: {},                  // à tester (voir 6 ter) ; photos : id -> image
  astuces: [], astCat: "",                // astuces (voir 6 quater) et catégorie filtrée
  sect: null, qs: "",                     // section de Carnet (null = Plats, sinon clé de SECTS) et sa recherche ; gardée en changeant d'onglet
  ck: { alcool: "", base: "" },           // filtres de Cocktails
  partage: new URLSearchParams(location.search).has("partage"),   // ouvert par Partager › Foodix
  cp: null,                               // mode Compléter (voir 7 ter)
  idees: "",                              // Réglages › Notes : idées d'amélioration (synchronisées)
  ic: {},                                 // icônes à vérifier (2.0.5), voir « Icônes à vérifier »
  avantImport: null,                      // copie de secours d'avant le dernier import : { quand, mode, recettes, banque }
  onglet: lireLocal("fx-onglet", "courses"),
  // filtres de l'écran Recettes
  f: { q: "", cats: [], saisons: [], origines: [], preps: [], prix: [], temps: [], diff: [], fav: false, vege: false, saison: false, avance: false, invites: false }
};

/* ---------- 2. Stockage : Firebase ---------- */
// Rangement dans Firestore :
//   users/{mon uid}/app-foodix/donnees                  -> réglages du tirage (prefs)
//   users/{mon uid}/app-foodix/donnees/recettes/{id}    -> une recette par document
//   users/{mon uid}/app-foodix/donnees/menus/{id}       -> une liste de courses par document (en cours + précédente)
// Un document par recette : deux appareils qui modifient deux recettes différentes
// ne se gênent pas. Si les deux modifient la même : la dernière modification gagne.

// Foodix partagé à deux : les deux comptes ouvrent le même coffre (celui du propriétaire).
// Pas un secret : la protection, ce sont les règles Firestore (2e adresse autorisée sur app-foodix seulement).
const COFFRE = "";

let db = null, auth = null, uid = null, arrets = [];
const collRecettes = () => collection(db, "users", uid, NOM_APPLI, "donnees", "recettes");
const collMenus = () => collection(db, "users", uid, NOM_APPLI, "donnees", "menus");
const refDonnees = () => doc(db, "users", uid, NOM_APPLI, "donnees");

// On n'envoie que ce qui a changé depuis la dernière version connue (merge + deleteField) :
// « la dernière modif gagne » joue ainsi case par case, et une coche hors ligne sur le tel
// n'efface plus un article ajouté entre-temps sur le PC (audit A1).
const estObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
const stable = v => JSON.stringify(v, (k, x) => estObj(x) ? Object.keys(x).sort().reduce((o, c) => (o[c] = x[c], o), {}) : x);  // Firestore ne rend pas les clés dans le même ordre
const copie = v => JSON.parse(JSON.stringify(v));
function difference(avant, apres) {
  const p = {};
  Object.keys(apres).forEach(k => {
    const a = avant[k], b = apres[k];
    if (b === undefined) return;
    if (estObj(a) && estObj(b)) { const sous = difference(a, b); if (Object.keys(sous).length) p[k] = sous; }
    else if (stable(a) !== stable(b)) p[k] = b;
  });
  Object.keys(avant).forEach(k => { if (apres[k] === undefined) p[k] = deleteField(); });
  return p;
}

const menusConnus = {};   // id -> dernière version de la liste reçue du serveur ou envoyée
function ecrireMenu(m) {
  m.maj = Date.now();
  if (MODE_DEMO) return sauverDemo();
  const avant = menusConnus[m.id];
  menusConnus[m.id] = copie(m);
  const ref = doc(collMenus(), m.id);
  (avant ? setDoc(ref, difference(avant, m), { merge: true }) : setDoc(ref, m)).catch(erreurEcriture);
}
function effacerMenu(id) {
  delete menusConnus[id];
  if (MODE_DEMO) return sauverDemo();
  deleteDoc(doc(collMenus(), id)).catch(erreurEcriture);
}
function sauverPrefs() {
  if (MODE_DEMO) return sauverDemo();
  setDoc(refDonnees(), { prefs: S.prefs }, { merge: true }).catch(erreurEcriture);
}
// Propositions du menu et historique des plats (dans le même document que les réglages)
function sauverPropo() {
  if (MODE_DEMO) return sauverDemo();
  setDoc(refDonnees(), { propo: S.propo }, { merge: true }).catch(erreurEcriture);
}
function sauverHisto() {
  if (MODE_DEMO) return sauverDemo();
  setDoc(refDonnees(), { histo: S.histo.map(l => ({ ids: l })) }, { merge: true }).catch(erreurEcriture);  // Firestore : pas de liste dans une liste
}
// Réglages › Notes (bloc-notes d'idées) : seulement le champ « idees », sans toucher au reste.
function sauverIdees(texte) {
  S.idees = texte;
  if (MODE_DEMO) return sauverDemo();
  setDoc(refDonnees(), { idees: texte }, { merge: true }).catch(erreurEcriture);
}
// Banque d'ingrédients : en base, une carte « bqm » { clé : article } (avant 1.2.0 : un tableau « banque »,
// réécrit en bloc). En mémoire, S.banque reste un tableau. On écrit aussi « toujours » (vidé, voir migrerToujours).
let banqueConnue = null;
const carteBanque = l => Object.fromEntries(l.map(b => [cleStockee(b) || norm(b.nom) || "?", b]));
function sauverBanque() {
  liensC = null;
  if (MODE_DEMO) return sauverDemo();
  const apres = carteBanque(S.banque);
  const bqm = banqueConnue ? difference(banqueConnue, apres) : apres;
  banqueConnue = copie(apres);
  const envoi = { banque: deleteField(), toujours: S.toujours };
  if (Object.keys(bqm).length) envoi.bqm = bqm;   // jamais bqm: {} : même en merge, une carte vide REMPLACE toute la banque (perdue le 2026-12-23)
  setDoc(refDonnees(), envoi, { merge: true }).catch(erreurEcriture);
}

// Ingrédients déjà vérifiés (2.0.4, voir « Changements à vérifier ») : document à part (donnees/suivi/banque),
// { vus: { clé : { n nom, v variantes, r ids des recettes } } }. S.suivi = null tant qu'on ne sait pas : rien n'est surligné.
const refSuivi = () => doc(db, "users", uid, NOM_APPLI, "donnees", "suivi", "banque");
let recus = {};   // ce qui est arrivé du SERVEUR : le point de départ ne se prend jamais sur une copie locale périmée ou incomplète
function demarrerSuivi() {
  if (S.suivi || !recus.recettes || !recus.donnees || !recus.suivi) return;
  S.suivi = Object.fromEntries(banque().map(e => [e.cle, ficheVue(e)]));   // 1er lancement : tout est considéré comme vérifié
  if (MODE_DEMO) return sauverDemo();
  setDoc(refSuivi(), { vus: S.suivi }).catch(erreurEcriture);
}
function sauverSuivi(chg) {   // chg = { clé: fiche | null (à enlever) }
  if (!Object.keys(chg).length) return;   // jamais de carte vide (voir sauverBanque)
  if (MODE_DEMO) return sauverDemo();
  setDoc(refSuivi(), { vus: Object.fromEntries(Object.entries(chg).map(([k, v]) => [k, v || deleteField()])) }, { merge: true }).catch(erreurEcriture);
}

// Textures Minecraft : document à part (users/{uid}/app-foodix/donnees/textures/mc), lourd et rarement modifié,
// pour ne pas le renvoyer à chaque coche. Jamais dans le code : le dépôt est public.
// Découpé en morceaux mc, mc1, mc2… : un document Firestore ne dépasse pas 1 Mo.
const collTextures = () => collection(db, "users", uid, NOM_APPLI, "donnees", "textures");
let nbMorceaux = 0;
function sauverTextures() {
  if (MODE_DEMO) { try { localStorage.setItem("fx-demo-tex", JSON.stringify(MC.tex)); } catch (e) { toast("Stockage plein"); } return; }
  const morceaux = [{}]; let taille = 0;
  Object.entries(MC.tex).forEach(([k, v]) => {
    if (taille + v.length > 500000) { morceaux.push({}); taille = 0; }
    morceaux[morceaux.length - 1][k] = v; taille += v.length + k.length;
  });
  const nom = i => i ? "mc" + i : "mc";
  morceaux.forEach((tex, i) => setDoc(doc(collTextures(), nom(i)), { tex }).catch(erreurEcriture));
  for (let i = morceaux.length; i < nbMorceaux; i++) deleteDoc(doc(collTextures(), nom(i))).catch(erreurEcriture);
  nbMorceaux = morceaux.length;
}
const lirePropo = p => ({ repas: p && Array.isArray(p.repas) ? p.repas : [] });

// Icônes faites dans l'atelier : un document par icône (donnees/icones/{clé}), à part car une image
// d'internet peut peser quelques dizaines de Ko. Clé « r:<id recette> » ou « i:<clé ingrédient> » (voir PERSO dans pixel.js).
const collIcones = () => collection(db, "users", uid, NOM_APPLI, "donnees", "icones");
const idIcone = cle => cle.replace(/\//g, "_");
function sauverDemoIcones() { try { localStorage.setItem("fx-demo-icones", JSON.stringify(PERSO)); } catch (e) { toast("Stockage plein"); } }
function sauverIcone(cle, ico) {
  PERSO[cle] = Object.assign({ cle, maj: Date.now() }, ico);
  if (MODE_DEMO) return sauverDemoIcones();
  setDoc(doc(collIcones(), idIcone(cle)), PERSO[cle]).catch(erreurEcriture);
}
function effacerIcone(cle) {
  delete PERSO[cle];
  if (MODE_DEMO) return sauverDemoIcones();
  deleteDoc(doc(collIcones(), idIcone(cle))).catch(erreurEcriture);
}
// Ouvre l'atelier pour une recette (r) ou un ingrédient de la banque (e) ; « apres » redessine l'écran d'où l'on vient
function atelierPour(cle, nom, r, apres) {
  const avant = PERSO[cle] || null;
  const mes = [...new Set(Object.values(PERSO).map(x => x.p && x.p.web && x.p.web.src).filter(Boolean))];
  ouvrirAtelier({ nom, recette: r, actuel: avant, mes, toast,
    garder: ico => { sauverIcone(cle, ico); if (styleIcones() !== "perso") { ecrireLocal("fx-icones", "perso"); appliquerIcones(); }  // sinon on ne verrait pas l'icône faite
      render(); apres(); toast("Icône enregistrée", () => { avant ? sauverIcone(cle, avant) : effacerIcone(cle); render(); apres(); }); },
    effacer: () => { effacerIcone(cle); render(); apres(); toast("Icône par défaut", () => { sauverIcone(cle, avant); render(); apres(); }); } });
}

// Recettes à tester : un document par fiche, et un par photo (donnees/tests, donnees/photos)
const collTests = () => collection(db, "users", uid, NOM_APPLI, "donnees", "tests");
const collPhotos = () => collection(db, "users", uid, NOM_APPLI, "donnees", "photos");
function sauverDemoTests() { try { localStorage.setItem("fx-demo-tests", JSON.stringify({ tests: S.tests, photos: S.photos, astuces: S.astuces })); } catch (e) { toast("Stockage plein"); } }
function ecrireTest(t) {
  t.maj = Date.now();
  if (MODE_DEMO) return sauverDemoTests();
  setDoc(doc(collTests(), t.id), t).catch(erreurEcriture);
}
function ecrirePhoto(id, test, src) {
  S.photos[id] = src;
  if (MODE_DEMO) return sauverDemoTests();
  setDoc(doc(collPhotos(), id), { test, src }).catch(erreurEcriture);
}
function effacerPhoto(id) {
  delete S.photos[id];
  if (MODE_DEMO) return sauverDemoTests();
  deleteDoc(doc(collPhotos(), id)).catch(erreurEcriture);
}
function effacerTest(t) {
  S.tests = S.tests.filter(x => x.id !== t.id);
  (t.photos || []).forEach(effacerPhoto);
  if (MODE_DEMO) return sauverDemoTests();
  deleteDoc(doc(collTests(), t.id)).catch(erreurEcriture);
}

// Astuces : un document chacune (donnees/astuces) ; leur photo va avec celles des recettes à tester
const collAstuces = () => collection(db, "users", uid, NOM_APPLI, "donnees", "astuces");
function ecrireAstuce(a) {
  a.maj = Date.now();
  if (MODE_DEMO) return sauverDemoTests();
  setDoc(doc(collAstuces(), a.id), a).catch(erreurEcriture);
}
function effacerAstuce(a) {
  S.astuces = S.astuces.filter(x => x.id !== a.id);
  if (a.photo) effacerPhoto(a.photo);
  if (MODE_DEMO) return sauverDemoTests();
  deleteDoc(doc(collAstuces(), a.id)).catch(erreurEcriture);
}

function erreurEcriture(err) { console.error(err); toast("Échec de l’enregistrement"); }

// Enregistre une recette. On n'attend pas la réponse du serveur : hors ligne,
// Firestore garde l'écriture et l'envoie tout seul au retour du réseau.
function ecrireRecette(r) {
  r.maj = Date.now();
  if (MODE_DEMO) return sauverDemo();
  setDoc(doc(collRecettes(), r.id), r).catch(erreurEcriture);
}
function effacerRecette(id) {
  if (MODE_DEMO) return sauverDemo();
  deleteDoc(doc(collRecettes(), id)).catch(erreurEcriture);
}
// Plusieurs recettes d'un coup (import) : par paquets de 400 (Firestore en accepte 500)
function ecrireRecettes(liste) {
  if (MODE_DEMO) return sauverDemo();
  for (let i = 0; i < liste.length; i += 400) {
    const lot = writeBatch(db);
    liste.slice(i, i + 400).forEach(r => lot.set(doc(collRecettes(), r.id), r));
    lot.commit().catch(erreurEcriture);
  }
}

// Copie de secours prise juste avant chaque import Excel (Réglages › Excel › Restaurer).
// Une seule, synchronisée, dans un document à part (limite Firestore : 1 Mo par document).
const refAvantImport = () => doc(db, "users", uid, NOM_APPLI, "donnees", "sauvegardes", "avant-import");
function sauverAvantImport(c) {
  if (MODE_DEMO) { try { localStorage.setItem("fx-demo-avant-import", JSON.stringify(c)); return true; } catch (e) { return false; } }
  if (JSON.stringify(c).length > 800000) return false;   // accents = 2 octets : on garde de la marge
  setDoc(refAvantImport(), c).catch(erreurEcriture);
  return true;
}

// Mode démo : tout est recopié dans le navigateur après chaque modification
function sauverDemo() {
  try { localStorage.setItem("fx-demo", JSON.stringify({ recettes: S.recettes, menus: S.menus, prefs: S.prefs, toujours: S.toujours, banque: S.banque, idees: S.idees, propo: S.propo, histo: S.histo, suivi: S.suivi, ic: S.ic })); } catch (e) { /* plein ou bloqué */ }
}
function demarrerDemo() {
  let d = {};
  try { d = JSON.parse(localStorage.getItem("fx-demo")) || {}; } catch (e) { /* rien de gardé */ }
  S.recettes = Array.isArray(d.recettes) ? d.recettes : [];
  S.menus = Array.isArray(d.menus) ? d.menus : [];
  S.prefs = Object.assign({}, PREFS_DEFAUT, d.prefs);
  S.toujours = Array.isArray(d.toujours) ? d.toujours : [];
  S.banque = Array.isArray(d.banque) ? d.banque : [];
  S.propo = lirePropo(d.propo);
  S.histo = Array.isArray(d.histo) ? d.histo : [];
  migrerToujours();
  migrerTags();
  S.idees = d.idees || "";
  S.suivi = estObj(d.suivi) ? d.suivi : null;
  S.ic = estObj(d.ic) ? d.ic : {};
  recus = { recettes: true, donnees: true, suivi: true, tex: true, perso: true, ic: true }; demarrerSuivi();
  try { MC.tex = JSON.parse(localStorage.getItem("fx-demo-tex")) || {}; } catch (e) { MC.tex = {}; }
  try { Object.assign(PERSO, JSON.parse(localStorage.getItem("fx-demo-icones")) || {}); } catch (e) { /* rien de gardé */ }
  try { S.avantImport = JSON.parse(localStorage.getItem("fx-demo-avant-import")); } catch (e) { S.avantImport = null; }
  try { const x = JSON.parse(localStorage.getItem("fx-demo-tests")) || {}; S.tests = x.tests || []; S.photos = x.photos || {}; S.astuces = x.astuces || []; } catch (e) { /* rien de gardé */ }
  appliquerIcones();
  uid = "demo";
  S.compte = "Mode démo (données sur cet appareil seulement)";
  S.pret = true;
  render();
}

// Indicateur de synchro (affiché dans Réglages) : synchronisé / en attente / hors ligne
let enAttente = false;
function majSynchro(meta) {
  if (meta) enAttente = !!meta.hasPendingWrites;
  const el = $("#sync");
  if (!el) return;
  const etat = MODE_DEMO ? "horsligne" : !navigator.onLine ? "horsligne" : enAttente ? "attente" : "ok";
  const txt = MODE_DEMO ? "mode démo" : { ok: "synchronisé", attente: "en attente d’envoi", horsligne: "hors ligne" }[etat];
  el.className = "sync " + etat;
  el.innerHTML = icone(etat === "horsligne" ? "cloud-off" : "cloud") + txt;
}
window.addEventListener("online", () => majSynchro());
window.addEventListener("offline", () => majSynchro());

// Écoute la base : chaque changement (venu de ce téléphone ou du PC) redessine l'écran
function ecouter() {
  S.suivi = null; S.ic = {}; recus = {};
  arrets.push(onSnapshot(collRecettes(), { includeMetadataChanges: true }, snap => {
    majSynchro(snap.metadata);
    const recu = snap.docs.map(d => d.data());
    if (JSON.stringify(recu) !== JSON.stringify(S.recettes)) { S.recettes = recu; if (!snap.metadata.fromCache) migrerTags(); rerendre(); }   // migrations : jamais sur une copie locale, elle peut être périmée
    if (!snap.metadata.fromCache) { recus.recettes = true; demarrerSuivi(); }
    if (!S.pret) { S.pret = true; render(); }
  }, err => { console.error(err); if (!S.pret) ecranSansAcces(err); else toast("Accès refusé aux données"); }));
  arrets.push(onSnapshot(collMenus(), snap => {
    const recu = snap.docs.map(d => d.data()).sort((a, b) => a.cree - b.cree);
    recu.forEach(m => { menusConnus[m.id] = copie(m); });
    if (JSON.stringify(recu) !== JSON.stringify(S.menus)) { S.menus = recu; rerendre(); }
  }, err => console.error(err)));
  arrets.push(onSnapshot(refDonnees(), { includeMetadataChanges: true }, snap => {   // metadata : pour savoir quand la copie vient du serveur
    const d = snap.exists() ? snap.data() : {};
    const p = Object.assign({}, PREFS_DEFAUT, d.prefs);
    const tj = d.toujours || [], pr = lirePropo(d.propo), hi = (d.histo || []).map(x => x.ids || []);
    const bq = estObj(d.bqm) ? Object.values(d.bqm) : Array.isArray(d.banque) ? d.banque : [];
    banqueConnue = estObj(d.bqm) ? copie(d.bqm) : null;
    S.idees = d.idees || ""; NotesIdees.maj(S.idees); // un autre appareil a pu changer les notes
    if (JSON.stringify(p) !== JSON.stringify(S.prefs) || JSON.stringify(tj) !== JSON.stringify(S.toujours) || stable(carteBanque(bq)) !== stable(carteBanque(S.banque))
      || JSON.stringify(pr) !== JSON.stringify(S.propo) || JSON.stringify(hi) !== JSON.stringify(S.histo)) {
      S.prefs = p; S.toujours = tj; S.banque = bq; S.propo = pr; S.histo = hi;
      if (!snap.metadata.fromCache) migrerToujours();
      rerendre();
    }
    // Passage du tableau « banque » à la carte « bqm » (1.2.0), une fois, sur une copie venue du serveur
    if (!estObj(d.bqm) && Array.isArray(d.banque) && !snap.metadata.fromCache) sauverBanque();
    if (!snap.metadata.fromCache) { recus.donnees = true; demarrerSuivi(); }
  }, err => console.error(err)));
  arrets.push(onSnapshot(refSuivi(), { includeMetadataChanges: true }, snap => {
    if (snap.exists()) {
      const recu = snap.data().vus || {};
      if (!S.suivi || stable(recu) !== stable(S.suivi)) { S.suivi = recu; rerendre(); }
    } else if (!snap.metadata.fromCache) { recus.suivi = true; demarrerSuivi(); }
  }, err => console.error(err)));
  arrets.push(onSnapshot(refIc(), { includeMetadataChanges: true }, snap => {
    const recu = snap.exists() && estObj(snap.data().l) ? snap.data().l : {};
    if (!snap.metadata.fromCache) recus.ic = true;
    if (stable(recu) !== stable(S.ic)) { S.ic = recu; rerendre(); }
  }, err => console.error(err)));
  // Images reçues : seulement des images en data: (jamais une adresse ou du code glissé dans un src)
  const estImage = v => typeof v === "string" && v.startsWith("data:image/");
  arrets.push(onSnapshot(collTextures(), { includeMetadataChanges: true }, snap => {
    if (!snap.metadata.fromCache) recus.tex = true;
    const tex = {};
    snap.docs.forEach(d => Object.entries(d.data().tex || {}).forEach(([k, v]) => { if (estImage(v)) tex[k] = v; }));
    nbMorceaux = Math.max(nbMorceaux, snap.docs.length);
    if (JSON.stringify(tex) !== JSON.stringify(MC.tex)) { MC.tex = tex; appliquerIcones(); rerendre(); }
  }, err => console.error(err)));
  arrets.push(onSnapshot(collIcones(), { includeMetadataChanges: true }, snap => {
    if (!snap.metadata.fromCache) recus.perso = true;
    const recu = {};
    snap.docs.forEach(d => { const x = d.data(); if (x.cle && estImage(x.src)) recu[x.cle] = x; });
    if (JSON.stringify(recu) !== JSON.stringify(PERSO)) { Object.keys(PERSO).forEach(k => delete PERSO[k]); Object.assign(PERSO, recu); rerendre(); }
  }, err => console.error(err)));
  arrets.push(onSnapshot(collTests(), snap => {
    const recu = snap.docs.map(d => d.data()).map(t => t.mini && !estImage(t.mini) ? Object.assign(t, { mini: "" }) : t);
    if (stable(recu) !== stable(S.tests)) { S.tests = recu; rerendre(); }
  }, err => console.error(err)));
  arrets.push(onSnapshot(collPhotos(), snap => {
    snap.docChanges().forEach(c => { if (c.type === "removed") delete S.photos[c.doc.id]; else if (estImage(c.doc.data().src)) S.photos[c.doc.id] = c.doc.data().src; });
    if (testOuvert() || astuceOuverte()) rerendre();
  }, err => console.error(err)));
  arrets.push(onSnapshot(collAstuces(), snap => {
    const recu = snap.docs.map(d => d.data());
    if (stable(recu) !== stable(S.astuces)) { S.astuces = recu; rerendre(); }
  }, err => console.error(err)));
  arrets.push(onSnapshot(refAvantImport(), snap => { S.avantImport = snap.exists() ? snap.data() : null; }, err => console.error(err)));
}

// Va chercher les 3 morceaux de Firebase (appli, connexion, base de données).
// Une fois venus, le « gardien » hors ligne (sw.js) en garde une copie (cache « foodix-libs », gardé d’une version à l’autre).
async function chargerFirebase() {
  const [a, au, fs] = await Promise.all(["firebase-app.js", "firebase-auth.js", "firebase-firestore.js"].map(f => import(FB + f)));
  ({ initializeApp } = a);
  ({ getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, onAuthStateChanged, signOut } = au);
  ({ initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, onSnapshot, setDoc, deleteDoc, writeBatch, deleteField, terminate, clearIndexedDbPersistence } = fs);
}

async function demarrerFirebase() {
  try { await chargerFirebase(); }
  catch (e) {
    // Pas de réseau à la toute première ouverture, ou serveurs de Google injoignables
    $("#titre").textContent = "Foodix";
    $("#main").innerHTML = `<div class="vide">Impossible de joindre le serveur.<br>Vérifie le réseau.
      <div class="vide-act"><button class="btn pri" data-act="recharger">Réessayer</button></div></div>`;
    return;
  }
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  // Cache local permanent : l'appli marche hors ligne avec la dernière copie connue
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  onAuthStateChanged(auth, user => {
    arrets.forEach(f => f()); arrets = [];
    if (!user) { uid = null; S.pret = false; renderConnexion(); return; }
    uid = COFFRE || user.uid;
    S.compte = user.email || user.displayName || "";
    ecouter();
  });
}

// Première lecture refusée (autre compte Google, règles changées, session expirée) : avant 1.2.0, « Chargement… » sans fin
function ecranSansAcces(err) {
  const refus = err && err.code === "permission-denied";
  $("#main").innerHTML = `<div class="vide">${refus ? `Ce compte n'a pas accès aux données.<br><small>${esc(S.compte)}</small>` : "Lecture des données impossible."}
    <div class="vide-act">${refus ? "" : `<button class="btn pri" data-act="recharger">Réessayer</button>`}<button class="btn${refus ? " pri" : ""}" data-act="deconnexion">Changer de compte</button></div></div>`;
}

// Déconnexion : efface aussi la copie des données gardée sur l'appareil. Pas tant que des modifs attendent d'être envoyées (elles seraient perdues).
async function deconnecter() {
  if (enAttente && S.pret) return toast("Des modifs ne sont pas encore envoyées : attends le réseau");
  fermer(); S.pret = false;
  arrets.splice(0).forEach(f => f());
  try { await signOut(auth); await terminate(db); await clearIndexedDbPersistence(db); } catch (e) { console.error(e); }
  location.reload();
}

async function seConnecter(btn) {
  const fournisseur = new GoogleAuthProvider();
  btn.disabled = true;
  try {
    await signInWithPopup(auth, fournisseur);
  } catch (e) {
    // Fenêtre de connexion bloquée : on passe par une redirection
    if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") signInWithRedirect(auth, fournisseur);
    else if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") { console.error(e); toast(e.code === "auth/network-request-failed" ? "Pas de réseau, réessaie" : "Connexion impossible, réessaie"); }
  } finally { btn.disabled = false; }
}

/* ---------- 3. Utilitaires ---------- */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icone = (nom, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24"><use href="#i-${nom}"/></svg>`;
function lireLocal(k, defaut) { try { return localStorage.getItem(k) || defaut; } catch (e) { return defaut; } }
function ecrireLocal(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* stockage bloqué : vaut pour cette fois */ } }
const parNom = (a, b) => a.nom.localeCompare(b.nom, "fr");
// Identifiant tiré du nom : « Bœuf bourguignon » -> « boeuf-bourguignon » (jamais de « / »)
const idDe = nom => norm(nom).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "recette";
// Nouvelle recette : suffixe au hasard, sinon deux « Tarte » créées hors ligne sur deux appareils prenaient le même id (la 2e écrasait la 1re)
function nouvelId(nom) {
  let id;
  do id = idDe(nom) + "-" + Math.random().toString(36).slice(2, 6); while ([...S.recettes, ...S.tests, ...S.astuces].some(x => x.id === id));
  return id;
}
// « Annuler » : repartir de la liste du moment (une synchro a pu remplacer l'objet gardé dans la fonction)
const actuel = m => S.menus.find(x => x.id === m.id) || m;

// Message en bas de l'écran ; annuler = fonction appelée si on touche « Annuler »
let toastT;
function toast(msg, annuler) {
  let t = $(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
  t.innerHTML = "";
  const span = document.createElement("span"); span.textContent = msg; t.appendChild(span);
  if (annuler) {
    const b = document.createElement("button"); b.textContent = "Annuler";
    b.onclick = () => { t.hidden = true; annuler(); };
    t.appendChild(b);
  }
  t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, annuler ? 6000 : 2800);
}

// Saison : d'avril à septembre = Été, sinon Hiver
// (recalculée à chaque fois : l'appli peut rester ouverte des semaines sur le téléphone)
const saisonActuelle = () => { const m = new Date().getMonth() + 1; return m >= 4 && m <= 9 ? "ete" : "hiver"; };
function deSaison(r) {
  const s = norm(r.saison), SAISON = saisonActuelle();
  return !s || s === "annuel" || s === "aucune" || s === SAISON || (s === "automne" && SAISON === "hiver") || (s === "printemps" && SAISON === "ete");
}

/* ---------- 3 bis. Animations et vibrations ---------- */
// Animations : « Complètes » (par défaut) ou « Simples » dans Réglages (et rien si le téléphone demande moins de mouvement).
const animOK = () => document.documentElement.dataset.anim !== "simples" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
const DOUX = "cubic-bezier(.22,.9,.25,1)", RESSORT = "cubic-bezier(.3,1.5,.5,1)";
// Vibrations (téléphone Android), comme Médiathèque : chaque geste a la sienne, on « sent » ce qu'on a fait sans regarder.
// Réglage de CET appareil : Réglages › Vibrations Oui / Non.
const VIBRATIONS = {
  pas: 8,                     // changer d'onglet, petit choix
  coche: [10, 35, 18],        // article pris, plat cuisiné : double tape franche
  decoche: 6,                 // on décoche : une toute petite
  ajout: [8, 40, 8],          // ajouté à la liste : deux petites
  retire: 28,                 // retiré : une seule, plus longue
  seuil: 5,                   // le doigt a assez glissé pour que ça compte
  tirage: [6, 30, 6, 30, 6],  // nouveau menu : trois légères (les dés)
  gros: [14, 50, 22],         // nouvelle liste, liste remise en cours
  carte: 9                    // Compléter : la carte part
};
const estTel = () => matchMedia("(pointer: coarse)").matches;
function vibrer(sorte = "pas") {
  if (lireLocal("fx-vibr", "oui") === "non" || !estTel()) return;
  try { navigator.vibrate && navigator.vibrate(VIBRATIONS[sorte] ?? sorte); } catch (e) { /* pas de vibreur */ }
}
// Technique « FLIP » : on note où sont les lignes (repérées par data-k), on redessine,
// puis chaque ligne glisse en douceur de son ancienne place à la nouvelle ; les nouvelles apparaissent en fondu.
function flip(selecteur, redessiner) {
  if (!animOK()) return redessiner();
  const avant = new Map([...document.querySelectorAll(selecteur)].map(el => [el.dataset.k, el.getBoundingClientRect().top]));
  redessiner();
  document.querySelectorAll(selecteur).forEach(el => {
    const h = avant.get(el.dataset.k);
    if (h == null) return void el.animate([{ opacity: 0, transform: "scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "ease-out" });
    const d = h - el.getBoundingClientRect().top;
    if (Math.abs(d) > 1) el.animate([{ transform: `translateY(${d}px)` }, { transform: "none" }], { duration: 340, easing: DOUX });
  });
}
// Un plat accepté « vole » vers l'onglet Courses (une copie de son dessin), et l'onglet fait un petit bond
function voler(img, delai = 0) {
  const cible = $('#tabs [data-tab="courses"]');
  if (!img || !cible || !animOK()) return;
  const a = img.getBoundingClientRect(), b = cible.getBoundingClientRect();
  if (!a.width) return;
  const c = img.cloneNode(true);
  Object.assign(c.style, { position: "fixed", left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px", zIndex: 20, pointerEvents: "none", margin: 0 });
  document.body.appendChild(c);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + 18 - (a.top + a.height / 2);
  const vol = c.animate([
    { transform: "translate(0,0) scale(1)", opacity: 1 },
    { transform: `translate(${dx * .5}px, ${dy * .5 - 70}px) scale(1.25)`, opacity: 1, offset: .45 },
    { transform: `translate(${dx}px, ${dy}px) scale(.35)`, opacity: .2 }
  ], { duration: 620, delay: delai, easing: "cubic-bezier(.45,0,.35,1)", fill: "both" });
  vol.onfinish = () => { c.remove(); cible.animate([{ transform: "scale(1)" }, { transform: "scale(1.18)" }, { transform: "scale(1)" }], { duration: 300, easing: RESSORT }); };
}

/* ---------- 4. Affichage général ---------- */

// Redessine sans gêner une saisie en cours (ex. la recherche)
function rerendre() {
  if (!S.pret) return;
  const a = document.activeElement;
  if (a && a.id === "q" && !estPC()) { majListe(); return; }   // PC : la case vit hors de #main, tout peut être redessiné
  if (a && a.id === "q-sect") { majSect(); return; }
  render();
  // la fiche ouverte suit les changements (mais on ne touche jamais au formulaire en cours de saisie)
  if ($("#modal").dataset.recette && !$("#modal").dataset.form) {
    const f0 = $("#modal .fiche"), haut = f0 ? f0.scrollTop : 0;
    ouvrirFiche($("#modal").dataset.recette);
    const f = $("#modal .fiche"); if (f) { f.style.animation = "none"; f.parentElement.style.animation = "none"; f.scrollTop = haut; }
  }
  const tst = testOuvert();
  if (tst && !$("#te-ings")) { const haut = $("#modal .fiche").scrollTop; ouvrirTest(tst.id); const f = $("#modal .fiche"); f.style.animation = "none"; f.parentElement.style.animation = "none"; f.scrollTop = haut; }
  const ast = astuceOuverte(), hAst = ast && $("#modal .fiche").scrollTop;
  if (ast) { sansAnim(() => ouvrirAstuce(ast)); const f = $("#modal .fiche"); if (f) f.scrollTop = hAst; }
  if (S.bq.ouvert || S.bq.detail) majBanque();
  if ($("#icv-ecran") && !$("#ic-pop")) majIcv();
  if ($("#cp-ecran")) majCp(false);  // venu de l'autre appareil : pas pendant qu'on tape
}

function render() {
  if (S.partage && S.pret) return prendrePartage();
  const crs = !estPC() && S.onglet === "courses";
  document.body.classList.toggle("rec-on", !estPC() && S.onglet === "recettes" && !S.sect);
  document.body.classList.toggle("crs-on", crs); document.body.classList.toggle("crs-mag", crs && enMagasin());
  if (S.bulle && !crs && !estPC()) fermerBulle();
  if (estPC()) { majPoint(); return renderPC(); }
  const m = menuEnCours();
  const titres = {
    menu: ["Menu", ""],
    courses: ["Liste de courses", m ? "du " + new Date(m.cree).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : ""],
    recettes: S.sect ? [SECTS[S.sect][0], ""] : ["Plats", courantes().length ? courantes().length + " recette" + (courantes().length > 1 ? "s" : "") : ""]
  };
  const [titre, sous] = titres[S.onglet];
  $("#titre").textContent = titre;
  $("#sub").textContent = sous;
  $("#hd-retour").hidden = !(S.sect === "astuces" && S.onglet === "recettes");
  majIcCarnet();
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === S.onglet));
  placerIndicateur();
  if (S.onglet === "recettes") renderRecettes();
  else if (S.onglet === "menu") renderMenu();
  else renderCourses();
  majBoutonAjout(); majPoint();
}

// La pastille claire sous l'onglet choisi glisse d'un onglet à l'autre
function placerIndicateur() {
  const on = $("#tabs button.on"), ind = $("#tind");
  if (!ind) return;
  ind.style.opacity = on ? 1 : 0;
  if (on) { ind.style.left = on.offsetLeft + "px"; ind.style.width = on.offsetWidth + "px"; }
}
window.addEventListener("resize", placerIndicateur);
// Pas de zoom : on bloque le pincement à deux doigts (en plus du réglage « viewport » de index.html)
document.addEventListener("touchmove", e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.addEventListener("gesturestart", e => e.preventDefault());

function renderConnexion() {
  document.body.classList.remove("crs-on", "crs-mag", "rec-on");
  $("#titre").textContent = "Foodix";
  $("#sub").textContent = "";
  $("#main").innerHTML = `<div class="vide">Connecte-toi pour retrouver tes recettes<br>sur le téléphone et le PC.
    <div><button class="btn pri" data-act="connexion">Se connecter avec Google</button></div></div>`;
}

/* ---------- 4 ter. Version bureau (PC) : voir pc.js ---------- */
const largePC = matchMedia("(min-width: 900px) and (hover: hover) and (pointer: fine)");
const estPC = () => largePC.matches;
// Où dessiner : tel = #main ; PC = deux colonnes côte à côte, toujours présentes
const zm = () => $(estPC() ? "#pmenu" : "#main"), zc = () => $(estPC() ? "#pzone" : "#main");
largePC.addEventListener("change", () => { fermer(); if (S.bulle) fermerBulle(); $("#main").innerHTML = $("#pmenu").innerHTML = $("#pzone").innerHTML = ""; changerCadre(); if (S.pret) render(); });

/* ---------- 4 bis. Menu : des propositions de plats ---------- */
// Pas de jours ni de semaines : « Nouveau menu » propose N plats tirés au sort (S.propo).
// Rien n'arrive dans la liste de courses avant d'avoir accepté un plat (ou tous d'un coup).
// Une proposition = { id: recette, side: accompagnement ou null } ;
// un plat de la liste = { id, side, fait: true/false } (fait = cuisiné : ses ingrédients sortent de la liste).

// La liste de courses en cours = la dernière de S.menus ; celle d'avant = l'archive (« Liste précédente »).
const menuEnCours = () => S.menus[S.menus.length - 1] || null;
const listeArchive = () => S.menus.length > 1 ? S.menus[S.menus.length - 2] : null;
const recette = id => S.recettes.find(r => r.id === id) || commeRecette(testDe(id));   // à tester compris : elles peuvent être au menu
// Compte affiché : sans les propositions dont la recette a été supprimée (ailleurs, ou avant 1.2.2)
const nbPropo = () => S.propo.repas.filter(p => recette(p.id)).length;
const estPlat = r => /plat complet|principal/.test(norm(r.categorie));
// Bases (sous-recettes) : une recette de catégorie « Base », appelée dans une autre en écrivant son nom entre crochets : [Pâte brisée maison].
// Un seul niveau (les crochets dans une base sont lus comme un ingrédient normal). Jamais proposées dans le menu.
const estBase = r => /^bases?\b/.test(norm(r && r.categorie));
// Sections d'une recette (« Sauce », « Garniture »…) : une ligne « # Sauce » dans les ingrédients.
// Les ingrédients qui suivent appartiennent à la section, jusqu'à la suivante. Ce n'est pas un ingrédient (ni courses, ni banque).
const estSection = t => /^\s*#/.test(t || "");
const nomSection = t => (t || "").replace(/^\s*#+\s*/, "").trim();
const ingsSeuls = r => ((r && r.ingredients) || []).filter(t => !estSection(t));
// Ingrédient optionnel : « 50 g parmesan (optionnel) » (ou option, opt, fac, facultatif, avec ou sans parenthèses)
const RE_OPT = /\s*\(?\s*\b(optionnel(?:le)?|option|opt\.?|fac\.?|facultati(?:f|ve))\s*\)?\s*$/i;
const estOptionnel = t => !!t && !estSection(t) && RE_OPT.test(t);
const sansOpt = t => (t || "").replace(RE_OPT, "").trim();
// Ingrédient au choix : « 4 chipolatas ou merguez » (deux choix). La quantité du premier vaut pour le second s'il n'en a pas.
function alternatives(t) {
  const s = sansOpt(t);
  if (nomCrochets(s)) return null;   // [Aubergine poêlée ou à la provençale] : un nom de plat, pas un choix
  const m = s.split(/\s+ou\s+/i);
  if (m.length !== 2 || !m[0].trim() || !m[1].trim()) return null;
  const a = m[0].trim(), b = m[1].trim(), ia = parseItem(a), ib = parseItem(b);
  const prefixe = ia && ia.name ? a.slice(0, a.length - ia.name.length) : "";
  return [a, ib && ib.qty != null ? b : (prefixe + b).trim()];
}
// Change le nom dans une ligne de recette (quantité, « ou » et « (optionnel) » gardés). f(clé brute) -> nouveau nom, ou rien
function reecrire(t, f) {
  if (estSection(t) || nomCrochets(t)) return t;
  const tt = t.trim(), s = sansOpt(tt), fin = tt.slice(s.length);
  const part = p => { const i = parseItem(p), n = i && i.name && f(i.key); return n ? p.slice(0, p.length - i.name.length) + n : p; };
  const nv = (alternatives(tt) ? s.split(/(\s+ou\s+)/i).map((p, k) => k % 2 ? p : part(p)).join("") : part(s)) + fin;
  return nv === tt ? t : nv;
}
// L'ingrédient qu'on achète vraiment, selon les choix du repas (x.choix = { alt: { texte: 1 }, sans: [texte] }) ; null = pas pris
function ingChoisi(t, choix) {
  const c = choix || {};
  if (estOptionnel(t) && (c.sans || []).includes(t)) return null;
  const alt = alternatives(t);
  return alt ? alt[(c.alt || {})[t] ? 1 : 0] : sansOpt(t);
}
// Pour l'icône et la banque : le premier choix, sans « (optionnel) »
const maj1 = v => String(v || "").charAt(0).toUpperCase() + String(v || "").slice(1);
const ingPourIcone = t => { const a = alternatives(t); return a ? a[0] : sansOpt(t); };
// Les questions d'un plat : ses lignes « ou » et optionnelles (et celles de ses accompagnements)
// Plat assemblé ([Saumon]; [Riz]) : on descend dans ses plats et ses bases, comme articles() le fait pour la liste.
const lignesAuChoix = (r, niveau = 0) => {
  const out = [];
  ingsSeuls(r).forEach(t => {
    const b = niveau < 2 && sousRecette(t);
    if (b && b !== r) out.push(...lignesAuChoix(b, estBase(b) ? 2 : niveau + 1));
    else if (alternatives(t) || estOptionnel(t)) out.push(t);
  });
  return [...new Set(out)];
};
const nomCrochets = txt => { const m = /^\s*\[(.+)\]\s*$/.exec(txt || ""); return m ? m[1].trim() : null; };
const recetteParNom = nom => S.recettes.find(r => norm(r.nom) === norm(nom));
const sousRecette = txt => { const n = nomCrochets(txt); const r = n && recetteParNom(n); return r && r.ingredients ? r : null; };
// Les bases d'un plat. Un plat assemblé (« Saumon & riz ») appelle des plats entre crochets : on va chercher leurs bases à eux.
const basesDe = r => {
  if (!r) return [];
  const out = [];
  (r.ingredients || []).map(sousRecette).filter(Boolean).forEach(b => {
    if (estBase(b)) out.push(b);
    else if (b !== r) (b.ingredients || []).map(sousRecette).filter(x => x && estBase(x)).forEach(x => out.push(x));
  });
  return [...new Set(out)];
};
// Plat assemblé : ses ingrédients sont seulement des plats entre crochets ([Saumon]; [Riz]). Reconnu aussi après un import Excel.
const estAssemble = r => !!r && (r.assemble || (ingsSeuls(r).length > 1 && ingsSeuls(r).every(t => { const b = sousRecette(t); return b && !estBase(b); })));
// Les accompagnements d'un plat du menu ou de la liste : un seul tiré au sort (side), ou plusieurs choisis en l'assemblant (sides)
const accompsDe = x => x.sides && x.sides.length ? x.sides : x.side ? [x.side] : [];
// Familles (variantes) : des recettes qui sont des versions du même plat (Burger bœuf / végé / poulet), même « famille »
const famToutes = r => r && r.famille ? S.recettes.filter(x => norm(x.famille) === norm(r.famille)).sort((a, b) => (a.variante || a.nom).localeCompare(b.variante || b.nom, "fr")) : (r ? [r] : []);
const familleDe = famToutes;
const cleFamille = r => r.famille ? "f:" + norm(r.famille) : r.id;
const estAccomp = r => /accompagnement/.test(norm(r.categorie));
const estMezze = r => /mezze|apero/.test(norm(r.categorie));
// Ce qu'on peut assembler : Principal seul, Accompagnement, Mezzé / Apéro (pas les plats complets ni les bases)
const assemblable = r => !!r && !estBase(r) && (veutAccomp(r) || estAccomp(r) || estMezze(r));
const veutAccomp = r => /principal/.test(norm(r && r.categorie));
// Les plats déjà pris : propositions + liste en cours (pour ne pas proposer deux fois le même)
const platsPris = () => [...S.propo.repas.map(x => x.id), ...((menuEnCours() || {}).repas || []).map(x => x.id)];
const accompsPris = () => [...S.propo.repas, ...((menuEnCours() || {}).repas || [])].flatMap(accompsDe);

// Les plats que le tirage peut proposer (de saison, et selon Végé / Rapide)
function candidats() {
  const p = S.prefs;
  return courantes().filter(r => estPlat(r) && deSaison(r) && (!p.vege || r.vege) && (!p.rapide || !r.temps || r.temps <= 1));
}
// Plats des listes récentes (en cours, précédente, et les 2 d'avant gardées dans S.histo) : ils sortiront moins souvent
function recents() {
  const ids = new Set();
  S.menus.slice(-2).forEach(m => m.repas.forEach(x => { ids.add(x.id); accompsDe(x).forEach(a => ids.add(a)); }));
  S.histo.forEach(l => l.forEach(id => ids.add(id)));
  return ids;
}
// Tirage au sort « pondéré » : chaque plat a un poids, plus il est lourd, plus il a de chances de sortir
function poids(r, deja, recent) {
  const p = S.prefs;
  let w = 1;
  if (r.favori) w *= 2.5;                                    // favoris : plus souvent
  if (recent.has(r.id)) w *= 0.12;                           // servi récemment : beaucoup moins
  if (p.avance && r.prep) w *= 2.5;                          // pastille « Lunchbox »
  if (p.invites && r.date) w *= 2.5;                         // pastille « Invités »
  return w;
}
function tirer(liste, poidsDe) {
  if (!liste.length) return null;
  const ws = liste.map(poidsDe), total = ws.reduce((a, b) => a + b, 0);
  let x = Math.random() * total;
  for (let i = 0; i < liste.length; i++) { x -= ws[i]; if (x <= 0) return liste[i]; }
  return liste[liste.length - 1];
}
// Un plat de plus, différent de ceux déjà proposés ou dans la liste
function tirerPlat(deja = platsPris()) {
  const recent = recents(), fams = new Set(deja.map(id => recette(id)).filter(Boolean).map(cleFamille));
  const l = candidats().filter(r => !deja.includes(r.id) && !fams.has(cleFamille(r)));
  const taille = new Map(); l.forEach(r => taille.set(cleFamille(r), (taille.get(cleFamille(r)) || 0) + 1));
  // une famille de 3 variantes ne sort pas 3 fois plus souvent : la variante est tirée au hasard dans la famille
  return tirer(l, r => poids(r, deja, recent) / taille.get(cleFamille(r)));
}
// Un accompagnement de saison (favoris ×2), différent de ceux déjà pris
function tirerAccomp(exclus = []) {
  const r = tirer(courantes().filter(x => estAccomp(x) && deSaison(x) && !exclus.includes(x.id)), x => x.favori ? 2 : 1);
  return r ? r.id : null;
}
// Une proposition : { id: recette, side: accompagnement ou null }
// Suggestions préférées du plat (étoile dans Assembler) : l'une d'elles, sinon un accompagnement au hasard
function tirerPrefere(r) {
  const l = (r.preferes || []).filter(id => { const a = recette(id); return a && !estBase(a) && !sectionDe(a); });
  return l.length ? l[Math.floor(Math.random() * l.length)] : null;
}
const nouveauRepas = r => ({ id: r.id, side: veutAccomp(r) ? (tirerPrefere(r) || tirerAccomp(accompsPris())) : null });

// Une liste de courses vide (les plats acceptés, les articles ajoutés, ce qui est coché)
// Réglage « Personnes par défaut » : repris à chaque nouvelle liste
const creerListe = () => {
  if (S.prefs.persDefaut && S.prefs.pers !== S.prefs.persDefaut) { S.prefs.pers = S.prefs.persDefaut; sauverPrefs(); }
  return { id: "m" + Date.now(), cree: Date.now(), pers: S.prefs.pers, repas: [], ajouts: [], coches: {}, dispo: {} };
};
// La liste en cours, créée si besoin (premier ajout)
function listeEnCours() {
  let m = menuEnCours();
  if (!m) { m = creerListe(); S.menus.push(m); }
  return m;
}

// « Nouveau menu » : de nouvelles propositions (rien n'arrive dans la liste avant d'avoir accepté)
function nouveauMenu() {
  const avant = S.propo.repas;
  S.propo.repas = [];
  for (let i = 0; i < S.prefs.nb; i++) {
    const r = tirerPlat(); if (!r) break;
    S.propo.repas.push(nouveauRepas(r));
  }
  if (!S.propo.repas.length) { S.propo.repas = avant; return toast("Aucun plat ne correspond"); }
  vibrer("tirage"); S.cascade = true;
  sauverPropo(); render();
  toast("Nouvelles propositions", () => { S.propo.repas = avant; sauverPropo(); render(); });
}

// Accepter une proposition (ou toutes) : le plat passe dans la liste de courses
function accepter(i, choixFait) {
  const x = S.propo.repas[i]; if (!x) return;
  if (!choixFait) return demanderBases([x], () => accepter(i, true));
  vibrer("ajout");
  voler($(`.rp.propo [data-repas="${i}"] img`) || $("#modal .fi-hd img"));
  const m = listeEnCours();
  S.propo.repas.splice(i, 1);
  const r = repasListe(x);
  m.repas.push(r);
  sauverPropo(); ecrireMenu(m); fermer(); render();
  toast("Ajouté à la liste", () => { ecrireMenu(enleverRepas(m, [r])); S.propo.repas.splice(i, 0, x); sauverPropo(); render(); });
}
function accepterTout(choixFait) {
  const l = S.propo.repas; if (!l.length) return;
  if (!choixFait) return demanderBases(l, () => accepterTout(true));
  const m = listeEnCours(), ajoutes = l.map(repasListe);
  vibrer("gros");
  document.querySelectorAll(".rp.propo .rp-btn img").forEach((img, k) => voler(img, k * 90));
  m.repas.push(...ajoutes);
  S.propo.repas = [];
  sauverPropo(); ecrireMenu(m); render();
  toast(l.length + " plat" + (l.length > 1 ? "s" : "") + " dans la liste", () => { ecrireMenu(enleverRepas(m, ajoutes)); S.propo.repas = l; sauverPropo(); render(); });
}

// Annuler un ajout : retire ces plats de la liste du moment (les derniers du même id), pas « les n derniers » d'une copie périmée
function enleverRepas(m, ajoutes) {
  const mm = actuel(m);
  ajoutes.forEach(r => { const k = mm.repas.findLastIndex(y => y.id === r.id && (y.side || null) === r.side); if (k >= 0) mm.repas.splice(k, 1); });
  return mm;
}
// Un plat qui entre dans la liste : { id, side, fait, achete: [bases achetées toutes prêtes] }
const repasListe = x => { const o = { id: x.id, side: x.side || null, fait: false, p: x.p || S.prefs.pers || 2 }; if (x.sides) o.sides = x.sides; if (x.achete && x.achete.length) o.achete = x.achete; if (x.choix) o.choix = x.choix; return o; };

// Avant d'ajouter des plats qui utilisent une base (pâte, sauce…) : « je la fais » ou « je l'achète toute prête » ?
// On demande à chaque fois (rien n'est retenu). Le choix est noté sur le plat (x.achete), puis on continue.
// Noter un choix sur un repas : « ou » (0 = premier, 1 = second) ou optionnel pas pris
function noterChoix(x, t, sorte, v) {
  const c = x.choix = x.choix || {};
  if (sorte === "alt") { c.alt = c.alt || {}; if (v) c.alt[t] = 1; else delete c.alt[t]; if (!Object.keys(c.alt).length) delete c.alt; }
  else { const l = new Set(c.sans || []); v ? l.add(t) : l.delete(t); if (l.size) c.sans = [...l]; else delete c.sans; }
  if (!Object.keys(c).length) delete x.choix;
}
function demanderBases(plats, ensuite, avecChoix = false) {
  const q = [], qc = [];
  plats.forEach((x, n) => [x.id, ...accompsDe(x)].forEach(id => basesDe(recette(id)).forEach(b => q.push({ n, plat: recette(id).nom, b }))));
  if (avecChoix) plats.forEach((x, n) => [x.id, ...accompsDe(x)].forEach(id => lignesAuChoix(recette(id)).forEach(t => qc.push({ n, plat: recette(id).nom, t }))));
  if (!q.length && !qc.length) return ensuite();
  const md = $("#modal");
  ["recette", "form", "rep", "src", "choix", "archive", "aj"].forEach(k => delete md.dataset[k]);
  md.innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche" role="dialog" aria-label="Bases">
    <div class="fi-hd"><div class="txt"><h2>${qc.length ? "Avant la liste de courses" : "Je la fais ou je l'achète ?"}</h2><div class="sub">Pour la liste de courses</div></div>
      <button class="ib" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    ${q.map((o, k) => `<div class="base-q"><div class="w"><b>${esc(o.b.nom)}</b><span class="sub">pour ${esc(o.plat)}</span></div>
      <span class="seg" data-base-q="${k}" data-n="${o.n}" data-nom="${esc(o.b.nom)}"><button class="on" data-v="fais">Je la fais</button><button data-v="achete">Je l'achète</button></span></div>`).join("")}
    ${qc.map(o => { const alt = alternatives(o.t);
      return `<div class="base-q choix-q"><div class="w"><b class="${estOptionnel(o.t) ? "opt" : ""}">${esc(sansOpt(o.t))}</b><span class="sub">${alt ? "laquelle ?" : "optionnel"}</span></div>
      ${alt ? `<span class="seg" data-alt-q data-n="${o.n}" data-t="${esc(o.t)}"><button class="on" data-v="0">${imgIng(alt[0], 16)}${esc(maj1(parseItem(alt[0]) ? parseItem(alt[0]).name : alt[0]))}</button><button data-v="1">${imgIng(alt[1], 16)}${esc(maj1(parseItem(alt[1]) ? parseItem(alt[1]).name : alt[1]))}</button></span>` : ""}
      ${estOptionnel(o.t) ? `<span class="seg" data-opt-q data-n="${o.n}" data-t="${esc(o.t)}"><button class="on" data-v="oui">Je le prends</button><button data-v="non">Pas cette fois</button></span>` : ""}</div>`; }).join("")}
    <div class="pied2"><button class="btn" data-act="fermer">Annuler</button><button class="btn pri" data-act="bases-ok">${icone("cart")}Ajouter à la liste</button></div></div></div>`;
  md.suite = () => {
    document.querySelectorAll("[data-base-q]").forEach(g => {
      if (!g.querySelector('[data-v="achete"]').classList.contains("on")) return;
      const x = plats[+g.dataset.n]; x.achete = [...new Set([...(x.achete || []), g.dataset.nom])];
    });
    document.querySelectorAll("[data-alt-q]").forEach(g => { if (g.querySelector('[data-v="1"]').classList.contains("on")) noterChoix(plats[+g.dataset.n], g.dataset.t, "alt", 1); });
    document.querySelectorAll("[data-opt-q]").forEach(g => { if (g.querySelector('[data-v="non"]').classList.contains("on")) noterChoix(plats[+g.dataset.n], g.dataset.t, "sans", true); });
    fermer(); ensuite();
  };
}

// Nombre de propositions : + tire un plat de plus, − retire le dernier
function changerNombre(d) {
  const n = Math.min(14, Math.max(1, S.prefs.nb + d));
  S.prefs.nb = n; sauverPrefs();
  if (S.aj && S.aj.mode === "menu" && S.propo.repas.length) {   // pop-up Ajouter : un plat tiré en plus / le dernier pas encore ajouté retiré
    if (d > 0) { const r = tirerPlat(); if (r) S.propo.repas.push(nouveauRepas(r)); else toast("Plus d'autre plat disponible"); }
    if (d < 0) { const k = S.propo.repas.findLastIndex(x => !platDansListe(x.id)); if (k >= 0 && S.propo.repas.length > 1) S.propo.repas.splice(k, 1); }
    sauverPropo();
  }
  render();
}
function changerPersonnes(d) {
  // portions des prochains plats tirés ; ceux déjà au menu gardent les leurs (x.p)
  S.prefs.pers = Math.min(12, Math.max(1, S.prefs.pers + d)); sauverPrefs();
  render();
}

// Une ligne de plat : image, nom, accompagnements, étoile / végé
const infosRepas = (r, x) => { const s = accompsDe(x).map(recette).filter(Boolean).map(a => a.nom).join(", ");
  return `${dishImg(r, 30)}<span class="txt"><span class="nm">${esc(r.nom)}</span>${s ? `<span class="side">+ ${esc(s)}</span>` : ""}</span>
        <span class="ri">${r.favori ? icone("star", "fav") : ""}${r.vege ? icone("leaf", "acc") : ""}</span>`; };

// v1.8.2 : portions par plat (x.p) ; les anciens plats gardent le nombre de la liste (m.pers)
const portionsDe = (m, x) => x.p || (m && m.pers) || 2;
// Portions prévues au Menu pour une recette (plat ou accompagnement pas encore cuisiné), 0 si elle n’y est pas
function portionsMenu(id) {
  const m = menuEnCours(), x = m && m.repas.find(y => !y.fait && [y.id, ...accompsDe(y)].includes(id));
  return x ? portionsDe(m, x) : 0;
}
// Ingrédients d'un seul plat, à ses portions
const articlesPlat = (m, x) => articles(Object.assign({}, m, { ajouts: [], repas: [Object.assign({}, x, { fait: false, hors: false })] }));
// État des courses d'un plat : « faites » = aucun de ses ingrédients n'attend encore dans la liste (à acheter ou à vérifier au placard)
function etatCoursesPlat(m, x, attente) {
  if (x.fait) return "cuit";
  if (x.hors) return "sans";
  // x.ok (« Faites » à la main) : un ingrédient partagé compte si sa part à lui est cochée
  return articlesPlat(m, x).every(e => !attente.has(e.cle) || (x.ok && dejaPris(m, e) === true)) ? "faites" : "afaire";
}
const MOTS_CO = { cuit: "Cuisiné", sans: "Sans courses", faites: "Courses faites", afaire: "Courses à faire (dans la liste)" };
const ICO_CO = { cuit: "casserole", sans: "cart", faites: "cart-ok", afaire: "cart-liste" };
const motsMenu = () => lireLocal("fx-menu-mots", "mots") === "mots";

// Écran Menu (1.8.2) : toucher un plat déplie ses portions et ses courses ; « Ajouter » = Chercher / Tirer au sort
function renderMenu() {
  const m = menuEnCours();
  if (!S.recettes.length) { zm().innerHTML = `<div class="vide">Pas encore de recettes pour tirer un menu.<div class="vide-act"><button class="btn pri" data-act="aller-recettes">${icone("book")}Aller aux recettes</button></div></div>`; return; }
  const et = m ? etatsCourses(m) : null, attente = new Set(et ? [...et.liste, ...et.questions].map(e => e.cle) : []), mots = motsMenu();
  const dansListe = ((m && m.repas) || []).map((x, i) => {
    const r = recette(x.id);
    if (!r) return "";
    const c = etatCoursesPlat(m, x, attente), p = portionsDe(m, x), o = S.menuOuvert === i;
    const s = accompsDe(x).map(recette).filter(Boolean).map(a => a.nom.toLowerCase()).join(", ");
    const seg = [["sans", "x", "Sans"], ["afaire", "cart-liste", "À faire"], ["faites", "check", "Faites"]]
      .map(([k, ic, t]) => `<button class="${k} ${c === k ? "on" : ""}" data-act="menu-co" data-i="${i}" data-v="${k}" role="radio" aria-checked="${c === k}">${icone(ic)}${t}</button>`).join("");
    const dep = o ? `<div class="mn-dep">
      <div class="mn-lg"><span>${icone("croises")}Portions</span><span class="pas"><button data-act="menu-pm" data-i="${i}" data-v="-1" aria-label="Moins de portions">−</button><b class="num">${p}</b><button data-act="menu-pm" data-i="${i}" data-v="1" aria-label="Plus de portions">+</button></span></div>
      ${x.fait ? "" : `<div class="mn-t">${icone("cart")}Courses</div><div class="mn-seg" role="radiogroup" aria-label="Courses">${seg}</div>
      <div class="mn-exp">${{ sans: "Ingrédients pas dans la liste", afaire: "Ingrédients dans la liste de courses", faites: "Tout est acheté" }[c]}</div>`}
      <div class="gros mn-act"><button class="btn" data-repas="${i}" data-src="l">Voir le plat</button>${x.fait ? "" : `<button class="btn fi-cuis" data-act="menu-cuis" data-i="${i}">${icone("fire")}Cuisiner</button>`}</div></div>` : "";
    return `<div class="mn-l ${o ? "o" : ""}"><div class="rp mn ${x.fait ? "fait" : ""}">
      <button class="rp-btn" data-act="menu-ouvrir" data-i="${i}" aria-expanded="${o}"><span class="mn-im">${dishImg(r, 34)}<span class="mn-bu">${icone("croises")}${p}</span></span>
        <span class="txt"><span class="nm">${esc(r.nom + (s ? ", " + s : ""))}</span><span class="mn-co ${c}">${icone(ICO_CO[c])}${mots ? MOTS_CO[c] : ""}</span></span></button>
      <button class="cb" data-act="fait" data-i="${i}" aria-label="${x.fait ? "Pas encore cuisiné" : "Cuisiné"}">${x.fait ? icone("check") : ""}</button></div>${dep}</div>`;
  }).join("");
  const vider = dansListe ? `<button class="lien-btn vider" data-act="vider-liste">${icone("trash")}Vider</button>` : "";
  zm().innerHTML = (estPC() ? `<div class="pc-tete"><h1>Menu</h1><span class="sp"></span>${vider}<button class="btn pri" data-act="ajout">${icone("plus")}Ajouter</button></div>` : `<div class="sec-t"><h3>Ma liste</h3>${vider}</div>`)
    + (dansListe ? `<div class="repas">${dansListe}</div>` : `<div class="vide petit">Aucun plat dans la liste.</div>`)
    + `<div class="aj-place"></div>`;
  if (S.aj && $("#modal").dataset.aj) majAjout();
}

// Téléphone : « Ajouter » vit hors de #main (son will-change: transform casserait position: fixed)
function majBoutonAjout() {
  let b = $("#aj-flot");
  if (estPC() || S.onglet !== "menu" || !S.recettes.length) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement("button"); b.id = "aj-flot"; b.className = "btn pri"; b.dataset.act = "ajout"; b.innerHTML = icone("plus") + "Ajouter"; document.body.appendChild(b); }
}

// « Vider » : petite question d'abord, puis « Annuler » quelques secondes
function demanderVider() {
  const m = menuEnCours(), n = m ? m.repas.length : 0; if (!n) return;
  $("#modal").innerHTML = `<div class="voile centre" data-act="fermer-fond"><div class="fiche petite" role="alertdialog" aria-label="Vider la liste">
    <h2 class="titre-r">Vider la liste ?</h2><div class="sub">${n} plat${n > 1 ? "s seront retirés" : " sera retiré"}.</div>
    <div class="pied2"><button class="btn" data-act="fermer">Annuler</button><button class="btn rouge" data-act="vider-ok">Vider</button></div></div></div>`;
}
function viderListe() {
  const m = menuEnCours(); if (!m) return fermer();
  const avant = m.repas; m.repas = []; S.menuOuvert = null;
  vibrer("retire"); ecrireMenu(m); fermer(); render();
  toast("Liste vidée", () => { const mm = actuel(m); mm.repas = [...avant, ...mm.repas]; ecrireMenu(mm); render(); });
}

// Pop-up « Ajouter ».
// Les tirages vivent dans S.propo.repas et sont oubliés à la fermeture (finAjout).
// Un tirage déjà passé dans la liste reste affiché « Ajouté » (tirerPlat ne propose jamais un plat déjà dans la liste).
const platDansListe = id => ((menuEnCours() || {}).repas || []).some(y => y.id === id);
function ouvrirAjout() {
  if (S.propo.repas.length) { S.propo.repas = []; sauverPropo(); }
  S.aj = { mode: null, q: "" };
  majAjout(true);
}
// Pop-up « Ajouter » (1.8.2) : choix (a.mode null) › Chercher, ou Tirer au sort (réglages) › tirage (« res »)
function majAjout(premier) {
  const a = S.aj, p = S.prefs, md = $("#modal"); if (!a) return;
  const ancien = md.dataset.aj && $("#aj-res"), defil = ancien ? ancien.scrollTop : 0;
  const fixe = premier ? "" : ' style="animation:none"';   // redessin : pas de nouvelle animation d'ouverture
  const tag = (k, ic, txt, c) => `<button class="tag-p ${c} ${p[k] ? "on" : ""}" data-pref="${k}" aria-pressed="${!!p[k]}">${icone(ic)}${txt}</button>`;
  const tags = `<div class="aj-tags">${tag("vege", "leaf", "Végé", "t-vege")}${tag("rapide", "clock", "Rapide", "t-rap")}${tag("avance", "box", "Lunchbox", "t-lun")}${tag("invites", "glass", "Invités", "t-inv")}</div>`;
  const pas = (act, ic, txt, n) => `<div class="aj-lg"><span>${icone(ic)}${txt}</span><span class="pas"><button data-act="${act}" data-v="-1" aria-label="Moins">−</button><b class="num">${n}</b><button data-act="${act}" data-v="1" aria-label="Plus">+</button></span></div>`;
  const retour = { cherche: "", tirage: "", res: "tirage" }[a.mode];
  const titre = { cherche: "Chercher un plat", tirage: "Tirer au sort", res: S.propo.repas.length > 1 ? S.propo.repas.length + " plats tirés" : "Plat tiré" }[a.mode] || "Ajouter";
  let corps;
  if (!a.mode) corps = `<div><button class="aj-lig" data-act="aj-mode" data-v="cherche">${icone("search")}<span>Chercher un plat</span>${icone("right")}</button>
      <button class="aj-lig" data-act="aj-mode" data-v="tirage">${icone("shuffle")}<span>Tirer au sort</span>${icone("right")}</button></div>`;
  else if (a.mode === "cherche") corps = `<label class="cherche">${icone("search")}<input id="q-aj" type="search" placeholder="Chercher…" autocomplete="off" value="${esc(a.q)}"></label>${tags}<div class="aj-res" id="aj-res"></div>`;
  else if (a.mode === "tirage") corps = `${pas("nb", "assiette", "Nombre de plats", p.nb)}${pas("pers", "croises", "Portions par plat", p.pers)}${tags}
      <button class="btn pri" data-act="aj-tirer">${icone("shuffle")}Tirer au sort</button>`;
  else corps = `<div class="aj-res" id="aj-res"></div><button class="btn pri" data-act="aj-tout" ${S.propo.repas.some(x => !platDansListe(x.id)) ? "" : "disabled"}>${icone("plus")}Ajouter au menu</button>`;
  ["recette", "form", "rep", "src", "choix", "archive", "filtres", "asm", "art", "vc"].forEach(k => delete md.dataset[k]);
  md.dataset.aj = "1";
  md.innerHTML = `<div class="voile centre"${fixe} data-act="fermer-fond"><div class="fiche aj"${fixe} role="dialog" aria-label="${titre}">
    <div class="fi-hd">${retour != null ? `<button class="ib" data-act="aj-mode" data-v="${retour}" aria-label="Retour">${icone("left")}</button>` : ""}<h2 class="titre-r" style="flex:1">${titre}</h2><button class="ib x-rouge" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    ${corps}</div></div>`;
  majAjoutRes();
  if ($("#aj-res")) $("#aj-res").scrollTop = defil;
}
const btnOk = () => `<span class="accepte ok">${icone("check")}Ajouté</span>`;
// Chercher : les pastilles servent de filtres stricts
const passeFiltres = r => { const p = S.prefs; return (!p.vege || r.vege) && (!p.rapide || !r.temps || r.temps <= 1) && (!p.avance || r.prep) && (!p.invites || r.date); };
function majAjoutRes() {
  const a = S.aj, el = $("#aj-res"); if (!a || !el) return;
  if (a.mode === "cherche") {
    const q = norm(a.q);
    const l = S.recettes.filter(r => auMenuOk(r, q) && passeFiltres(r) && (!q || norm(r.nom + " " + (r.ingredients || []).join(" ")).includes(q))).sort(parNom);
    el.innerHTML = l.map(r => `<div class="rp"><span class="rp-btn">${infosRepas(r, {})}</span>
      ${platDansListe(r.id) ? btnOk() : `<button class="accepte" data-act="aj-plat" data-id="${esc(r.id)}" aria-label="Ajouter ${esc(r.nom)} au menu">${icone("plus")}Ajouter</button>`}</div>`).join("") || `<div class="vide petit">Aucun plat.</div>`;
    return;
  }
  const cascade = S.cascade; S.cascade = false;
  el.innerHTML = `<div class="repas ${cascade ? "cascade" : ""}">${S.propo.repas.map((x, i) => {
    const r = recette(x.id); if (!r) return "";
    const ok = platDansListe(x.id);
    const fam = ok ? [] : familleDe(r).filter(v => !sectionDe(v) && (!S.prefs.vege || v.vege));
    const vars = fam.length > 1 ? `<span class="vars">${fam.map(v => `<button class="chip ${v.id === r.id ? "on" : ""}" data-var-propo="${i}" data-v="${esc(v.id)}">${esc(v.variante || v.nom)}</button>`).join("")}</span>` : "";
    return `<div class="rp propo ${vars ? "a-vars" : ""}" style="--i:${i}"><span class="rp-btn">${infosRepas(r, x)}</span>${vars}
      ${ok ? btnOk() : `<button class="accepte autre" data-act="aj-retirer" data-i="${i}" aria-label="Tirer un autre plat">${icone("refresh")}Changer</button>`}</div>`;
  }).join("")}</div>` + (S.propo.repas.length ? "" : `<div class="vide petit">Aucun plat ne correspond.</div>`);
}
// Étapes du pop-up. « res » : tire S.prefs.nb plats (pas deux fois de suite les mêmes, si possible)
function modeAjout(mode) {
  const a = S.aj; if (!a) return;
  if (mode !== "res") { a.mode = mode || null; majAjout(); if (mode === "cherche") { const q = $("#q-aj"); if (q) q.focus(); } return; }
  const vus = S.propo.repas.map(x => x.id);
  S.propo.repas = [];
  for (let i = 0; i < S.prefs.nb; i++) {
    const r = tirerPlat([...platsPris(), ...vus]) || tirerPlat(); if (!r) break;
    S.propo.repas.push(nouveauRepas(r));
  }
  a.mode = mode; vibrer("tirage"); S.cascade = true;
  sauverPropo(); majAjout();
}
// « Ajouter au menu » : tous les plats tirés pas encore ajoutés, puis le pop-up se ferme
function ajouterTirage(choixFait) {
  const l = S.propo.repas.filter(x => !platDansListe(x.id)); if (!l.length) return;
  if (!choixFait) return demanderBases(l, () => ajouterTirage(true), true);
  const m = listeEnCours(), aj = l.map(repasListe);
  m.repas.push(...aj);
  vibrer("gros"); ecrireMenu(m);
  S.aj = null; delete $("#modal").dataset.aj; S.propo.repas = []; sauverPropo();
  fermer(); render();
  toast(aj.length + " plat" + (aj.length > 1 ? "s" : "") + " au menu", () => { ecrireMenu(enleverRepas(m, aj)); render(); });
}
function retirerAjout(i) {
  if (!S.propo.repas[i]) return;
  const r = tirerPlat();
  if (!r) return toast("Plus d'autre plat disponible");
  S.propo.repas[i] = nouveauRepas(r); vibrer("pas");
  sauverPropo(); majAjout();
}
// Un plat passe dans la liste (bases et choix demandés d'abord ; le pop-up revient ensuite, voir finAjout)
function ajouterAuMenu(x, choixFait) {
  if (!choixFait) return demanderBases([x], () => ajouterAuMenu(x, true), true);
  const m = listeEnCours(), r = repasListe(x);
  m.repas.push(r);
  vibrer("ajout"); ecrireMenu(m); render(); majAjout();
  toast("Ajouté à la liste", () => { ecrireMenu(enleverRepas(m, [r])); render(); majAjout(); });
}
// Fermeture : le pop-up Ajouter oublie ses tirages ; une fenêtre ouverte par-dessus (bases) y revient (true)
function finAjout() {
  const md = $("#modal");
  if (md.dataset.aj) { delete md.dataset.aj; S.aj = null; if (S.propo.repas.length) { S.propo.repas = []; sauverPropo(); } return false; }
  return !!S.aj;
}

function cocherFait(i) {
  const m = menuEnCours(); if (!m || !m.repas[i]) return;
  m.repas[i].fait = !m.repas[i].fait;
  vibrer(m.repas[i].fait ? "coche" : "decoche");
  ecrireMenu(m); render();
}
function portionsPlat(i, d) {
  const m = menuEnCours(), x = m && m.repas[i]; if (!x) return;
  const p = Math.min(12, Math.max(1, portionsDe(m, x) + d)); if (p === x.p) return;
  x.p = p; oublierPortions(); vibrer("pas"); ecrireMenu(m); renderMenu();
}
// Courses d'un plat : Sans (x.hors) / À faire / Faites. Faites et À faire passent par les coches de la liste,
// en ajoutant ou retirant la part de CE plat (un ingrédient partagé garde la part des autres plats).
function coursesPlat(i, v) {
  const m = menuEnCours(), x = m && m.repas[i]; if (!x || x.fait) return;
  if (v === "faites") x.ok = true; else delete x.ok;
  if (v === "sans") { if (x.hors) return; x.hors = true; vibrer("decoche"); ecrireMenu(m); return renderMenu(); }
  if (x.hors || v === "afaire") {   // ses ingrédients mis de côté ou retirés reviennent (comme dans Courses › Plats)
    delete x.hors;
    const cles = articlesPlat(m, x).map(e => e.cle);
    ["cote", "masques"].forEach(k => { if (m[k]) { m[k] = Object.assign({}, m[k]); cles.forEach(c => delete m[k][c]); } });
  }
  const tot = new Map(articles(m).map(e => [e.cle, e]));
  m.coches = Object.assign({}, m.coches);
  articlesPlat(m, x).forEach(e => {
    const t = tot.get(e.cle); if (!t) return;
    if (v === "faites") {
      const pris = dejaPris(m, t); if (pris === true) return;
      m.coches[e.cle] = t.qte == null || e.qte == null ? marque(t) : Math.min(t.qte, (pris || 0) + e.qte);
    } else {
      const c = m.coches[e.cle];
      if (c && (c === true || e.qte == null || c - e.qte <= PRECIS)) delete m.coches[e.cle];
      else if (c) m.coches[e.cle] = c - e.qte;
      if (m.dispo && m.dispo[e.cle] === "oui") { m.dispo = Object.assign({}, m.dispo); delete m.dispo[e.cle]; }   // « j'en ai » : à revérifier
    }
  });
  vibrer(v === "faites" ? "coche" : "ajout"); ecrireMenu(m); renderMenu();
}

// Petit menu d'un plat : gros boutons. src « p » = une proposition, « l » = un plat de la liste
function ouvrirRepas(i, src) {
  const l = src === "p" ? S.propo.repas : ((menuEnCours() || {}).repas || []);
  const x = l[i], r = x && recette(x.id);
  if (!r) return;
  const s = accompsDe(x).map(recette).filter(Boolean).map(a => a.nom).join(", ");
  const md = $("#modal");
  md.dataset.rep = i; md.dataset.src = src; delete md.dataset.recette; delete md.dataset.form;
  md.innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche" role="dialog" aria-label="${esc(r.nom)}">
    <div class="fi-hd">${dishImg(r, 44)}<div class="txt"><h2>${esc(r.nom)}</h2>${s ? `<div class="sub">+ ${esc(s)}</div>` : ""}</div>
      <button class="ib" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    ${(() => { const lc = [x.id, ...accompsDe(x)].flatMap(id => lignesAuChoix(recette(id))); if (!lc.length) return "";
      const c = x.choix || {};
      return `<div class="pour-repas"><div class="pr-t">Pour ce repas</div>${lc.map(t => { const alt = alternatives(t), nom = v => esc(maj1(parseItem(v) ? parseItem(v).name : v)), a = (c.alt || {})[t] ? 1 : 0, sans = (c.sans || []).includes(t);
        return `<div class="pr-l"><b class="${estOptionnel(t) ? "opt" : ""}">${esc(sansOpt(t))}</b><span class="pr-c">
          ${alt ? `<span class="seg"><button class="${a ? "" : "on"}" data-repas-alt="0" data-t="${esc(t)}">${imgIng(alt[0], 16)}${nom(alt[0])}</button><button class="${a ? "on" : ""}" data-repas-alt="1" data-t="${esc(t)}">${imgIng(alt[1], 16)}${nom(alt[1])}</button></span>` : ""}
          ${estOptionnel(t) ? `<span class="seg"><button class="${sans ? "" : "on"}" data-repas-opt="oui" data-t="${esc(t)}">Je le prends</button><button class="${sans ? "on" : ""}" data-repas-opt="non" data-t="${esc(t)}">Pas cette fois</button></span>` : ""}</span></div>`; }).join("")}</div>`; })()}
    <div class="actions">
      ${src === "p" ? `<button class="act pri" data-act="accepter" data-i="${i}">${icone("cart")}Ajouter à la liste de courses</button>
      <button class="act" data-act="remplacer">${icone("refresh")}Remplacer (au hasard)</button>
      <button class="act" data-act="choisir">${icone("search")}Choisir un autre plat…</button>` : ""}
      ${assemblable(r) ? `<button class="act" data-act="accomp">${icone("utensils")}Changer l'accompagnement</button>` : ""}
      <button class="act" data-act="voir">${icone("book")}Voir la recette</button>
      <button class="act danger" data-act="retirer">${icone("trash")}${src === "p" ? "Retirer des propositions" : "Retirer de la liste de courses"}</button>
    </div></div></div>`;
}
// Le plat ouvert : sa liste (propositions ou liste de courses), sa place, et comment l'enregistrer
function repasOuvert() {
  const md = $("#modal"), i = +md.dataset.rep;
  if (md.dataset.src === "p") return S.propo.repas[i] ? { l: S.propo.repas, i, src: "p", save: sauverPropo } : null;
  const m = menuEnCours();
  return m && m.repas[i] ? { l: m.repas, i, src: "l", save: () => ecrireMenu(m) } : null;
}

function remplacer() {
  const o = repasOuvert(); if (!o) return;
  const r = tirerPlat();
  if (!r) return toast("Plus d'autre plat disponible");
  o.l[o.i] = nouveauRepas(r);
  o.save(); render(); ouvrirRepas(o.i, o.src);
}
function changerAccomp() {
  const o = repasOuvert(); if (!o) return;
  const x = o.l[o.i];
  x.side = tirerAccomp([x.side, ...accompsPris()].filter(Boolean)) || x.side;
  o.save(); render(); ouvrirRepas(o.i, o.src);
}
function retirer() {
  const o = repasOuvert(); if (!o) return;
  const [x] = o.l.splice(o.i, 1);
  vibrer("retire"); o.save(); fermer(); render();
  toast(o.src === "p" ? "Retiré des propositions" : "Retiré de la liste", () => { o.l.splice(o.i, 0, x); o.save(); render(); });
}

// « Choisir… » : liste des plats avec recherche ; i = proposition à remplacer (ou absent = en proposer un de plus)
function ouvrirChoix(i) {
  const md = $("#modal");
  md.dataset.choix = i ?? ""; delete md.dataset.recette;
  md.innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche" role="dialog" aria-label="Choisir un plat">
    <div class="fi-hd"><h2 class="titre-r" style="flex:1">Choisir un plat</h2><button class="ib" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    <label class="cherche" style="margin:0">${icone("search")}<input id="q-choix" type="search" placeholder="Chercher…" autocomplete="off"></label>
    <div class="choix-l" id="choix-l"></div></div></div>`;
  majChoix();
}
function majChoix() {
  const q = norm($("#q-choix").value);
  const l = S.recettes.filter(r => auMenuOk(r, q) && (!q || norm(r.nom + " " + (r.ingredients || []).join(" ")).includes(q))).sort(parNom);
  $("#choix-l").innerHTML = l.map(r => `<button class="ligne" data-choisi="${esc(r.id)}">${dishImg(r, 28)}<span class="nm">${esc(r.nom)}</span>
    <span class="ri">${r.favori ? icone("star", "fav") : ""}${r.vege ? icone("leaf", "acc") : ""}</span></button>`).join("") || `<div class="vide">Aucun plat.</div>`;
}
function choisirPlat(id) {
  const r = recette(id); if (!r) return;
  const i = $("#modal").dataset.choix, x = nouveauRepas(r);
  if (i !== "" && S.propo.repas[+i]) S.propo.repas[+i] = x; else S.propo.repas.push(x);
  sauverPropo(); fermer(); render();
  toast("Ajouté aux propositions");
}
// Bouton « À la liste » de la fiche recette : le plat va directement dans la liste de courses
function auMenu() {
  const r = recette($("#modal").dataset.recette); if (!r) return;
  const x = nouveauRepas(r);
  demanderBases([x], () => {
  const m = listeEnCours();
  m.repas.push(repasListe(x));
  S.propo.repas = S.propo.repas.filter(x => x.id !== r.id);
  sauverPropo(); ecrireMenu(m); render(); ouvrirFiche(r.id);
  toast("Ajouté à la liste de courses"); vibrer("ajout");
  }, true);
}

/* ---------- 4 bis bis. Assembler un plat complet (principal + un ou plusieurs accompagnements) ---------- */
// Depuis la fiche d'un plat principal ou d'un accompagnement : je vois ce qui va avec, je compose,
// puis « Juste au menu » (provisoire, par défaut : rien n'est créé dans mes recettes)
// ou « Garder dans mes recettes » (une vraie recette « Plat complet » : [Principal]; [Accompagnement]…, liée à ses morceaux).
// Dans les deux cas, le plat arrive dans les propositions du menu.

const nomAssemble = (p, as) => p.nom + " & " + as.map(a => a.nom.charAt(0).toLowerCase() + a.nom.slice(1)).join(", ");

// Depuis la fiche d'un plat (ou « Changer l'accompagnement » d'un repas du menu) : on coche ce qui va avec,
// parmi tous les Principal seul / Accompagnement / Mezzé / Apéro. Les suggestions préférées (étoile) sont cochées d'office.
function ouvrirAssembler(depart, accs = [], repasI = null, src = "p") {
  const r = recette(depart); if (!r) return;
  const prefs = (r.preferes || []).filter(id => assemblable(recette(id)));
  // onglet de départ : Favoris s'il y en a, sinon Accomp. pour un plat principal, Principal pour le reste
  const onglet = prefs.length ? "fav" : veutAccomp(r) ? "acc" : "princ";
  S.asm = { depart, sel: new Set(accs.length ? accs : prefs), repasI, src, onglet };
  vibrer("pas");
  majAssembler(true);
}
// Le plat principal du repas : le premier « Principal seul » choisi (sinon le plat de départ) ; le reste l'accompagne
function repasAssemble() {
  const a = S.asm, tous = [a.depart, ...[...a.sel].filter(id => id !== a.depart && recette(id))];
  const princ = tous.find(id => veutAccomp(recette(id))) || a.depart;
  return { princ, accs: tous.filter(id => id !== princ) };
}
function majAssembler(premier) {
  const a = S.asm, md = $("#modal"), r = recette(a.depart); if (!r) return;
  const haut = !premier && $("#modal .as-corps") ? $("#modal .as-corps").scrollTop : 0;
  const prefs = (r.preferes || []).map(recette).filter(x => assemblable(x) && x.id !== r.id);
  const ligne = x => `<div class="ao ${a.sel.has(x.id) ? "on" : ""}"><button type="button" class="ao-c" data-asm-sel="${esc(x.id)}"><span class="cb">${icone("check")}</span>${dishImg(x, 24)}<span class="nm">${esc(x.nom)}</span></button>
    <button type="button" class="ao-p ${(r.preferes || []).includes(x.id) ? "on" : ""}" data-asm-pref="${esc(x.id)}" aria-label="Suggestion préférée">${icone("star")}</button></div>`;
  // Onglets : un favori est aussi dans son onglet normal
  const ONG = [["fav", `${icone("star")}Favoris`, null], ["princ", "Principal", veutAccomp], ["acc", "Accomp.", estAccomp], ["mez", "Mezzé", estMezze]];
  const test = (ONG.find(o => o[0] === a.onglet) || ONG[0])[2];
  const l = test ? S.recettes.filter(x => x.id !== r.id && !estBase(x) && test(x)).sort(parNom) : prefs;
  const groupes = `<div class="as-ong" role="tablist">${ONG.map(([k, lib]) => `<button type="button" role="tab" class="${k === a.onglet ? "on" : ""} ${k}" data-asm-ong="${k}" aria-selected="${k === a.onglet}">${lib}</button>`).join("")}</div>
    ${l.length ? `<div class="as-l">${l.map(ligne).join("")}</div>` : `<p class="as-vide">${a.onglet === "fav" ? "Pas encore de favori pour ce plat : touche l'étoile d'une recette dans les autres onglets." : "Rien dans cette catégorie."}</p>`}`;
  const { princ, accs } = repasAssemble(), pret = accs.length > 0;
  md.dataset.asm = "1";
  ["recette", "form", "rep", "src", "choix", "archive", "filtres", "vc"].forEach(k => delete md.dataset[k]);
  md.innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche asm2" role="dialog" aria-label="Assembler">
    <div class="as-hd">${dishImg(r, 32)}<div class="txt"><small>Avec quoi ?</small><b>${esc(r.nom)}</b></div><button class="ib" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    <div class="as-corps">
      <div class="as-resume">${pret ? `Au menu : ${[princ, ...accs].map(id => `<b>${esc(recette(id).nom)}</b>`).join(" + ")}` : "Coche ce qui va avec."}</div>
      ${groupes}
    </div>
    <div class="as-pied"><div class="l2"><button class="btn sec" data-act="asm-garder" ${pret ? "" : "disabled"}>${icone("book")}Garder comme plat</button>
      <button class="btn pri" data-act="asm-menu" ${pret ? "" : "disabled"}>${icone("cal")}Au menu</button></div>
      <div class="aide">L'étoile : suggestion préférée de ce plat (plusieurs possibles).</div></div>
  </div></div>`;
  if (!premier) { const f = $("#modal .fiche"); f.style.animation = "none"; f.parentElement.style.animation = "none"; $("#modal .as-corps").scrollTop = haut; }
}
// Le plat assemblé arrive dans les propositions (ou remplace le plat du menu qu'on était en train d'assembler)
function poserAuMenu(x, msg) {
  const i = S.asm.repasI, m = menuEnCours();
  // depuis la liste de courses : on remplace le repas dans la liste ; sinon dans les propositions
  if (S.asm.src === "l" && m && i != null && m.repas[i]) {
    const avant = m.repas[i]; m.repas[i] = Object.assign({}, avant, x); ecrireMenu(m); fermer(); render(); vibrer("ajout");
    return toast(msg, () => { m.repas[i] = avant; ecrireMenu(m); render(); });
  }
  const avant = S.propo.repas.slice();
  if (i != null && S.propo.repas[i]) S.propo.repas[i] = x; else S.propo.repas.push(x);
  S.cascade = false; sauverPropo(); fermer(); render();
  vibrer("ajout");
  toast(msg, () => { S.propo.repas = avant; sauverPropo(); render(); });
}
function assemblerAuMenu() {
  const { princ, accs } = repasAssemble(); if (!accs.length) return;
  poserAuMenu({ id: princ, side: accs[0], sides: accs.slice() }, "Au menu");
}
function assemblerGarder() {
  const { princ, accs } = repasAssemble(), p = recette(princ), as = accs.map(recette).filter(Boolean); if (!p || !as.length) return;
  const nom = nomAssemble(p, as);
  const id = nouvelId(nom);
  const r = { id, nom, categorie: "Plat complet", assemble: true, portions: p.portions || 2, ingredients: [p, ...as].map(x => "[" + x.nom + "]"), ingredientsSource: "app",
    favori: false, vege: !!(p.vege && as.every(x => x.vege)), prep: false, date: false };
  ["saison", "origine"].forEach(k => { if (p[k]) r[k] = p[k]; });
  S.recettes.push(r); ecrireRecette(r);
  poserAuMenu({ id: r.id, side: null }, "Gardé dans mes recettes et mis au menu");
}

/* ---------- 4 ter. Liste de courses ---------- */
// Additionne les ingrédients des repas pas encore cuisinés (plats + accompagnements),
// à l'échelle du nombre de personnes, puis les range par rayon du magasin.
// Clé d'un article = nom simplifié (sans accents, sans pluriel) + unité :
// « 2 oignons » et « 1 oignon » deviennent « 3 oignons ».

const cleAjout = a => "perso|" + norm(a);

function articles(m) {
  const map = new Map();
  const idx = new Map(banque().map(e => [e.cle, e])), L = liens();
  // Variantes demandées sur une ligne : prec = nom -> { n, nom écrit, q } ; nu = demandé aussi sans précision
  const preciser = (e, l, q) => { if (!l) { e.nu = true; return; } const x = e.prec.get(l.v.n) || { n: l.v.n, nom: l.nom, q: null }; if (q != null) x.q = (x.q || 0) + q; e.prec.set(l.v.n, x); };
  m.repas.filter(x => !x.fait && !x.hors).forEach(x => [x.id, ...accompsDe(x)].forEach(id => {
    const r = recette(id); if (!r) return;
    const pers = portionsDe(m, x);
    // Chaque ligne avec son échelle (ex. recette pour 2, on est 4 : ×2).
    // Une base entre crochets : ses ingrédients (même échelle que le plat), ou elle-même si je l'achète toute prête.
    // Un plat entre crochets (plat assemblé) : ses ingrédients à son échelle à lui, et ses bases à lui.
    const lignes = [];
    const deplier = (rec, k, niveau) => ingsSeuls(rec).map(t => ingChoisi(t, x.choix)).filter(Boolean).forEach(txt => {
      const b = niveau < 2 && sousRecette(txt);
      if (!b || b === rec) return lignes.push([nomCrochets(txt) || txt, k]);
      if (estBase(b) && (x.achete || []).includes(b.nom)) return lignes.push([b.nom.replace(/\s+maison$/i, "") + " (tout prêt)", null]);
      deplier(b, estBase(b) ? k : pers / (b.portions || 2), estBase(b) ? 2 : niveau + 1);
    });
    deplier(r, pers / (r.portions || 2), 0);
    lignes.forEach(([txt, k]) => {
      const it = parseItem(txt); if (!it) return;
      const l = L.get(it.key), k0 = l ? l.p : it.key, cle = k0 + "|" + it.unit, b = idx.get(k0), q = it.qty != null ? it.qty * (k || 1) : null;
      const e = map.get(cle) || { cle, nom: l && b ? b.court : it.name, unite: it.unit, qte: null, recettes: [], rayon: b ? b.rayon : rayonAuto(it.name, false), sous: b ? b.sous : "", placard: b ? b.placard : auPlacard(it.name), prec: new Map(), nu: false };
      preciser(e, l, q);
      if (q != null) e.qte = (e.qte || 0) + q;
      if (!e.recettes.includes(r.nom)) e.recettes.push(r.nom);
      map.set(cle, e);
    });
  }));
  // « sel » sans quantité rejoint « 5 g sel » s'il existe
  for (const e of [...map.values()]) if (e.qte == null) {
    const autre = [...map.values()].find(o => o !== e && o.cle.split("|")[0] === e.cle.split("|")[0] && o.qte != null);
    if (autre) { autre.nu ||= e.nu; e.prec.forEach((x, k) => { if (!autre.prec.has(k)) autre.prec.set(k, x); }); e.recettes.forEach(n => { if (!autre.recettes.includes(n)) autre.recettes.push(n); }); map.delete(e.cle); }
  }
  (m.ajouts || []).forEach(a => {
    // « tomate » ajouté à la main alors qu'une recette en demande déjà : une seule ligne (celle des recettes)
    const seul = parseItem(a), l = seul && L.get(seul.key), k0 = seul && (l ? l.p : seul.key);
    const deja = seul && seul.name === a.trim() && [...map.values()].find(x => !x.ajout && x.cle.split("|")[0] === k0);
    if (deja) { if (l) preciser(deja, l, null); return; }
    // « 2 L lait » ajouté à la main alors qu'une recette demande « 50 cl lait » : les quantités s'additionnent
    const meme = seul && seul.qty != null && map.get(k0 + "|" + seul.unit);
    if (meme && !meme.ajout && meme.qte != null) {
      meme.qte += seul.qty; preciser(meme, l, seul.qty);
      if (!meme.recettes.includes("à la main")) meme.recettes.push("à la main");
      return;
    }
    // rayon choisi pour cette liste seulement (m.rayonsAjouts), sinon celui de la banque, sinon « Ajouts »
    const e = idx.get(cleBanque(a)), voulu = (m.rayonsAjouts || {})[cleAjout(a)];
    const choisi = voulu === "perso" ? voulu : vraiRayon(voulu, false) || vraiRayon(voulu, true);
    map.set(cleAjout(a), { cle: cleAjout(a), nom: a, unite: "", qte: null, recettes: [], rayon: choisi || (e ? e.rayon : "perso"), sous: e && (!choisi || choisi === e.rayon) ? e.sous : "", ajout: true, enBanque: !!e });
  });
  // Une seule variante demandée : la ligne porte son nom. Sinon le nom de la fiche + « dont 1 rouge ».
  map.forEach(e => {
    const p = e.prec ? [...e.prec.values()] : [], nu = e.nu; delete e.prec; delete e.nu;
    if (!p.length) return;
    if (!nu && p.length === 1) e.nom = p[0].nom;
    else e.det = (nu ? "dont " : "") + p.map(x => (x.q != null ? fmtQty(x.q, e.unite) + " " : "") + x.n).join(", ");
  });
  return [...map.values()];
}

// Coches et ingrédients retirés retiennent la QUANTITÉ du moment (ex. 2 pour « 2 oignons »),
// ou `true` pour un article sans quantité (et pour les anciennes listes).
// Si la liste en demande plus ensuite (un plat ajouté), la ligne revient pour ce qui manque.
const PRECIS = 1e-6; // marge pour les nombres à virgule (0,1 + 0,2 ne fait pas tout à fait 0,3 en informatique)
const marque = e => e.qte != null ? e.qte : true;
// Ce qui est déjà pris : true = tout, un nombre = une partie, 0 = rien
function dejaPris(m, e) {
  const v = (m.coches || {})[e.cle];
  if (!v) return 0;
  if (v === true || e.qte == null || v + PRECIS >= e.qte) return true;
  return v;
}
const estPris = (m, e) => dejaPris(m, e) === true;
const couvre = (v, e) => !!v && (v === true || e.qte == null || v + PRECIS >= e.qte);
// Retiré de la liste, et la recette n'en demande pas plus depuis
const estMasque = (m, e) => couvre((m.masques || {})[e.cle], e);
const cleArt = e => e.ajout ? cleBanque(e.nom) : e.cle.split("|")[0];   // même clé que dans la banque

// De côté : m.cote = { clé : { n nom, q quantité, u unité, s ce que les plats demandaient, t date, r rayon choisi } }.
// Gardé d'une liste à l'autre. s = 0 : plus aucun plat derrière ; un plat qui en redemande le fait revenir.
function etatsCourses(m) {
  const o = { liste: [], panier: [], questions: [], jai: [], cote: [], retires: 0 };
  if (!m) return o;
  const cote = m.cote || {}, dispo = m.dispo || {}, revenus = new Set();
  articles(m).forEach(e => {
    const c = cote[e.cle];
    if (c) { if (couvre(c.s, e)) return; revenus.add(e.cle); }
    if (estMasque(m, e)) { o.retires++; return; }
    e.pris = dejaPris(m, e);
    if (e.pris === true) o.panier.push(e);
    else if (e.placard && !e.ajout && dispo[e.cle] !== "non") (dispo[e.cle] === "oui" ? o.jai : o.questions).push(e);
    else o.liste.push(e);
  });
  o.cote = Object.entries(cote).filter(([cle]) => !revenus.has(cle))
    .map(([cle, c]) => ({ cle, nom: c.n, qte: c.q ?? null, unite: c.u || "", t: c.t || 0 })).sort((a, b) => b.t - a.t);
  return o;
}
const partiel = e => typeof e.pris === "number" && e.pris > 0;
const resteA = e => partiel(e) ? e.qte - e.pris : e.qte;   // ce qui manque encore
const texteArt = (nom, qte, unite) => qte != null ? fmtQty(qte, unite) + " " + nom : nom;
const platsListe = m => ((m && m.repas) || []).map((x, i) => ({ x, i, r: recette(x.id) })).filter(o => !o.x.fait && o.r);

// Réglages › Liste de courses (cet appareil)
const OPT_C = { col: "1", art: "touche", anim: "simple", bul: "contour", duo: "ens" };
const optC = k => lireLocal("fx-c-" + k, OPT_C[k]);

// « Je pars » : l'étape En magasin est propre à cet appareil et à cette liste ; elle survit à une fermeture de l'appli
const enMagasin = () => { const m = menuEnCours(); return !!m && lireLocal("fx-mag", "") === m.id; };
function allerMagasin(oui) {
  fermerBulle();
  ecrireLocal("fx-mag", oui ? menuEnCours().id : "");
  vibrer(oui ? "gros" : "pas"); placardOuvert = false;
  render(); if (!estPC()) window.scrollTo(0, 0); else zc().scrollTop = 0;
  const d = $(".c-def");
  if (d) d.animate([{ opacity: 0, transform: animOK() ? `translateX(${oui ? 40 : -40}px)` : "none" }, { opacity: 1, transform: "none" }], { duration: 220, easing: DOUX });
}

let placardOuvert = false;
let animsC = 0, retardC = false;   // animations en cours : on ne redessine pas sous leurs pieds (une synchro peut tomber au milieu)
let ordrePanier = [];              // dernier pris en haut du panier

/* Morceaux d'écran */
const pilC = (c, act, ics, n, nom) => `<button class="c-pil ${c} ${n ? "" : "vide"}" data-c="${act}" aria-label="${nom}">${ics}${n ? `<span class="c-ct">${n}</span>` : ""}</button>`;
function teteCourses(m, et) {
  if (enMagasin()) {
    const reste = et.liste.length + et.questions.length, tot = reste + et.panier.length, p = tot ? et.panier.length / tot : 0;
    const g = `calc((100% - 92px) * ${p.toFixed(4)})`;
    return `<div class="c-h"><button class="ib" data-c="prep" aria-label="Retour">${icone("left")}</button><h2>En magasin</h2></div>
      <div class="c-route"><div class="c-rt"><i style="width:${g}"></i><button class="c-flag ${p === 1 ? "fini" : ""}" data-c="effacer" aria-label="Terminer">${icone("drapeau")}</button>${pilC("cad", "panier", icone("cart"), et.panier.length, "Panier").replace("<button", `<button style="left:${g}"`)}</div>${pilC("mis", "cote", icone("clock"), et.cote.length, "De côté")}</div>`;
  }
  const dans = new Set([...et.liste, ...et.questions].map(cleArt)), b = banque();
  const nb = f => b.filter(e => f(e) && dans.has(e.cle)).length;
  const rec = optC("duo") === "moit"
    ? `<div class="c-duo">${pilC("rec", "rec", icone("boucle"), nb(e => e.rec), "Récurrents")}${pilC("men", "men", icone("spray"), nb(e => e.menage), "Ménager")}</div>`
    : pilC("rec dbl", "rec", icone("boucle") + icone("spray"), nb(e => e.rec || e.menage), "Récurrents et ménager");
  return `<div class="c-h prep"><h2>${estPC() ? "Liste de courses" : "Préparer une liste"}</h2>${estPC() ? "" : `<button class="ib" data-act="reglages" aria-label="Réglages">${icone("gear")}</button>`}<button class="ib" data-act="courses-plus" aria-label="Plus d'actions">${icone("more")}</button></div>
    <div class="c-pils">${pilC("plt", "plats", icone("casserole"), platsListe(m).filter(o => !o.x.hors).length, "Plats")}${rec}${pilC("mis", "cote", icone("clock"), et.cote.length, "De côté")}</div>`;
}
const ligneC = (e, mag) => `<div class="c-li" data-k="${esc(e.cle)}"><div class="c-der">De côté${icone("clock")}</div><div class="c-c">${mag ? `<button class="c-cb" aria-label="Pris">${icone("check")}</button>` : ""}<span class="c-ico">${imgIng(e.nom, 24)}${icone("check")}</span><span class="c-tx"><span class="c-n">${esc(e.nom)}</span>${e.det || partiel(e) ? `<small>${esc([e.det, partiel(e) ? fmtQty(e.pris, e.unite) + " déjà pris" : ""].filter(Boolean).join(" · "))}</small>` : ""}</span>${e.qte != null ? `<span class="c-q num">${esc(fmtQty(resteA(e), e.unite))}</span>` : ""}</div></div>`;
const parNomC = l => l.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
const sectionC = (titre, l, mag, tri = (a, b) => a.nom.localeCompare(b.nom, "fr")) => l.length ? `<section class="c-ray"><h3 data-k="h:${esc(titre)}">${esc(titre)}</h3><div class="c-gr">${l.sort(tri).map(e => ligneC(e, mag)).join("")}</div></section>` : "";
const motPlac = `${icone("placard")}<span class="c-mot">J'en ai</span>`, motAch = `${icone("cart")}<span class="c-mot">Acheter</span>`;
function blocPlacard(m, et) {
  const dispo = m.dispo || {}, rep = [...et.jai, ...et.liste.filter(e => e.placard && !e.ajout && dispo[e.cle] === "non")];
  if (!et.questions.length && !rep.length) return "";
  const nom = e => `${imgIng(e.nom, 22)}<span class="c-n" data-c="fiche" data-k="${esc(e.cle)}">${esc(e.nom)}</span>`;
  return `<div class="c-av ${et.questions.length ? "" : "bas"}" data-k="placard"><button class="c-avt ${placardOuvert ? "o" : ""}" data-c="placard" aria-expanded="${placardOuvert}">${icone("placard")}<span>${et.questions.length ? "Déjà au placard ?" : "Placard"}</span>${et.jai.length ? `<em>${et.jai.length}</em>` : ""}${rep.length ? icone("down") : ""}</button>`
    + parNomC(et.questions).map(e => `<div class="c-lp" data-k="${esc(e.cle)}">${nom(e)}<button data-c="jai" aria-label="J'en ai">${motPlac}</button><button class="a" data-c="acheter" aria-label="Acheter">${motAch}</button></div>`).join("")
    + (placardOuvert ? parNomC(rep).map(e => { const v = dispo[e.cle]; return `<div class="c-lp rep">${nom(e)}<span class="c-sg"><button class="${v === "oui" ? "on" : ""}" data-c="dispo" data-v="oui" data-k="${esc(e.cle)}" aria-label="J'en ai">${motPlac}</button><button class="a ${v === "non" ? "on" : ""}" data-c="dispo" data-v="non" data-k="${esc(e.cle)}" aria-label="Acheter">${motAch}</button></span></div>`; }).join("") : "")
    + `</div>`;
}
function corpsCourses(m, et) {
  const mag = enMagasin(), par = {};
  et.liste.forEach(e => (par[e.rayon] ??= []).push(e));
  const rayons = ordreRayons().map(a => sectionC(titreRayon(a), par[a] || [], mag, parSous)).join("");
  const reste = et.liste.length + et.questions.length;
  if (!reste && et.panier.length) return `<div class="c-fin">Tout est pris<button class="c-tch" data-c="effacer">Terminer</button></div>` + (mag ? "" : blocPlacard(m, et));
  if (mag) return rayons + sectionC("Au placard ?", et.questions, true) || `<div class="c-fin">Liste vide</div>`;
  if (!reste && !et.jai.length) return `<div class="c-vd"><p>Liste vide</p><button class="c-tch" data-c="plats">${icone("casserole")}Choisir des plats</button><button class="c-tch s" data-c="rec">${icone("boucle")}Récurrents</button><button class="c-tch s" data-c="men">${icone("spray")}Ménager</button></div>`;
  return et.questions.length ? blocPlacard(m, et) + rayons : rayons + blocPlacard(m, et);
}
const boutonPars = et => { const n = et.liste.length + et.questions.length; return n || et.panier.length ? `<button class="c-tch" data-c="mag">${icone("cart")}${et.panier.length ? "Reprendre" : "Je pars"}</button>` : ""; };

function renderCourses() {
  let el = $(".crs[data-mode]");
  const m = menuEnCours(), mag = enMagasin(), mode = mag ? "mag" : "prep";
  if (el && el.dataset.mode === mode && (animsC || (gliC && gliC.on))) { retardC = true; return; }
  retardC = false;
  if (!el || el.dataset.mode !== mode || !zc().contains(el)) {   // sinon on garde la case Ajouter telle quelle : le clavier reste ouvert
    zc().innerHTML = `<div class="crs" data-mode="${mode}"><div class="c-tete"></div><div class="c-def"></div>${mag ? "" : `<div class="c-pied"><input id="ajout-art" placeholder="Ajouter" aria-label="Ajouter un article" autocomplete="off" enterkeyhint="done"><span class="c-go"></span></div>`}</div>`;
    el = $(".crs[data-mode]");
  }
  el.className = `crs k${optC("col")} s-${optC("art")} ${mag ? "mag" : ""}`;
  const et = etatsCourses(m);
  el.querySelector(".c-tete").innerHTML = teteCourses(m, et);
  el.querySelector(".c-def").innerHTML = corpsCourses(m || {}, et);
  if (!mag) el.querySelector(".c-go").innerHTML = boutonPars(et);
  majBulle(et);
}
// Les boutons du haut seuls (pendant qu'un article s'envole)
function majTeteC() {
  const t = $(".crs .c-tete"); if (!t) return;
  const avant = [...t.querySelectorAll(".c-rt > i, .c-rt .cad")].map(n => n.getBoundingClientRect());
  const et = etatsCourses(menuEnCours()); t.innerHTML = teteCourses(menuEnCours(), et);
  const p = $(".crs .c-go"); if (p) p.innerHTML = boutonPars(et);
  const [i, c] = t.querySelectorAll(".c-rt > i, .c-rt .cad");   // le caddie avance en douceur
  if (c && avant[1] && animOK()) {
    const ic = [i, c].find(n => n.classList.contains("cad")), tr = i === ic ? c : i, a = avant.find(r => r.height > 10) || avant[1];
    const d = a.left - ic.getBoundingClientRect().left;
    if (d) { ic.animate([{ transform: `translateX(${d}px)` }, { transform: "none" }], { duration: 450, easing: DOUX }); const w = tr.getBoundingClientRect().width; tr.animate([{ width: Math.max(0, w + d) + "px" }, { width: w + "px" }], { duration: 450, easing: DOUX }); }
  }
  marquerBulle();
}

/* Animations. Une animation sur un élément retiré ou une page cachée peut ne jamais finir : finC a toujours un délai de secours. */
const dodo = ms => new Promise(r => setTimeout(r, ms));
const finC = (a, ms) => Promise.race([a.finished.catch(() => {}), dodo(ms + 250)]);
const joue = (el, images, ms, opt = {}) => finC(el.animate(images, Object.assign({ duration: ms }, opt)), ms + (opt.delay || 0));
const centre = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const lignesC = () => [...document.querySelectorAll(".c-def [data-k]")].filter(n => !n.matches("[data-c]"));
const ligneDe = cle => [...document.querySelectorAll(".c-li")].find(n => n.dataset.k === cle);
// Redessine : ce qui reste glisse de son ancienne place à la nouvelle
function refaire() {
  if (!$(".crs[data-mode]")) return render();
  if (animsC || (gliC && gliC.on)) { retardC = true; return; }
  const bloc = $(".c-av"), q0 = bloc && bloc.querySelector(".c-lp:not(.rep)") ? bloc.getBoundingClientRect() : null;
  const avant = new Map(lignesC().map(n => [n.dataset.k, n.getBoundingClientRect()]));
  if (q0 && !etatsCourses(menuEnCours()).questions.length) placardOuvert = false;
  renderCourses();
  if (!animOK()) return;
  lignesC().forEach(n => {
    const a = avant.get(n.dataset.k), b = n.getBoundingClientRect(); if (!a) return;
    const x = a.left - b.left, y = a.top - b.top;
    if (Math.abs(x) + Math.abs(y) > 1 && !(n.matches(".c-av") && q0 && n.matches(".bas"))) n.animate([{ translate: `${x}px ${y}px` }, { translate: "0 0" }], { duration: 240, easing: "cubic-bezier(.2,.8,.3,1)" });
  });
  if (q0 && $(".c-av.bas")) tomberPlacard(q0);
}
async function animer(f) {
  animsC++;
  try { await f(); } catch (e) { console.error(e); } finally { animsC--; if (!animsC) { if ($(".crs[data-mode]")) refaire(); else retardC = false; } }
}
// Enlève une ligne tout de suite, les autres se resserrent
function oterLigne(li) {
  if (!li.isConnected) return;
  const avant = new Map(lignesC().map(n => [n, n.getBoundingClientRect()])), s = li.closest(".c-ray");
  li.remove(); if (s && !s.querySelector(".c-li")) s.remove();
  if (animOK()) lignesC().forEach(n => { const a = avant.get(n), b = n.getBoundingClientRect(), x = a.left - b.left, y = a.top - b.top; if (x || y) n.animate([{ translate: `${x}px ${y}px` }, { translate: "0 0" }], { duration: 240, easing: "cubic-bezier(.2,.8,.3,1)" }); });
}
// Copie volante, posée par-dessus l'écran
function copieVol(n) {
  const r = n.getBoundingClientRect(), w = document.createElement("div"), g = n.cloneNode(true);
  w.className = `c-vol crs k${optC("col")} s-${optC("art")}`;
  Object.assign(w.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
  Object.assign(g.style, { width: "100%", height: "100%", margin: 0, visibility: "" });
  w.append(g); document.body.append(w); return w;
}
const vol = (w, images, ms, opt) => joue(w, images, ms, Object.assign({ fill: "both", easing: "cubic-bezier(.55,0,.9,.5)" }, opt)).then(() => w.remove());
function grain(x, y, t, vx, vy, ms = 650) {
  const p = document.createElement("i"); p.className = "c-grain";
  Object.assign(p.style, { left: x + "px", top: y + "px", width: t + "px", height: t + "px" }); document.body.append(p);
  joue(p, [{ transform: "none" }, { transform: `translate(${vx * .5}px,${vy}px)`, offset: .4, easing: "ease-in" }, { transform: `translate(${vx}px,${vy + 110}px)`, opacity: 0 }], ms, { easing: "ease-out" }).then(() => p.remove());
}
const bondit = (s, e = 1.14) => { const n = $(s); if (n && animOK()) n.animate([{ transform: "none" }, { transform: `scale(${e})` }, { transform: "none" }], { duration: 220 }); };

// Pris : l'article part dans le caddie (Aspiré, Traînée ou Ruban)
function prendre(li) {
  const cle = li.dataset.k, m = menuEnCours(), e = m && !li.dataset.part && articles(m).find(x => x.cle === cle); if (!e) return;
  li.dataset.part = "1";
  animer(async () => {
    m.coches = m.coches || {}; m.coches[cle] = marque(e);
    ordrePanier = ordrePanier.filter(k => k !== cle).concat(cle);
    vibrer("coche"); ecrireMenu(m);
    const c = li.querySelector(".c-c"), s = li.closest(".c-ray"); c.classList.add("ok");
    if (!animOK()) { await dodo(120); await joue(li, [{ opacity: 1 }, { opacity: 0 }], 150, { fill: "forwards" }); oterLigne(li); return majTeteC(); }
    if (![...s.querySelectorAll(".c-li")].some(x => !x.dataset.part)) { const r = s.querySelector("h3").getBoundingClientRect(); for (let i = 0; i < 14; i++) grain(r.left + i * 11, r.top + 10, 6, Math.random() * 80 - 40, -20 - Math.random() * 45); }   // rayon fini
    await dodo(170);
    const cad = $(".c-pil.cad .ic"); if (!li.isConnected || !cad) return;
    const ef = optC("anim"), but = centre(cad.getBoundingClientRect()), r = c.getBoundingClientRect(), o = centre(r), dx = but.x - o.x, dy = but.y - o.y;
    let fini;
    if (ef === "train") {
      const w = copieVol(li.querySelector(".c-ico img")), p = centre(w.getBoundingClientRect()), x = but.x - p.x, y = but.y - p.y;
      const iv = setInterval(() => { const z = w.getBoundingClientRect(); for (let i = 0; i < 2; i++) grain(z.left + Math.random() * z.width, z.top + Math.random() * z.height, 4, Math.random() * 24 - 12, -6, 420); }, 22);
      fini = vol(w, [{ transform: "none" }, { transform: `translate(${x * .2 + 34}px,${y * .35}px) scale(1.3)`, offset: .45 }, { transform: `translate(${x}px,${y}px) scale(.5)` }], 470, { easing: "ease-in" }).then(() => clearInterval(iv));
      c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: "forwards" }); await dodo(160);
    } else {
      if (ef === "ruban") {
        const N = optC("col") === "2" ? 8 : 14;
        fini = Promise.all([...Array(N)].map((_, i) => {
          const w = copieVol(c), ox = (i + .5) * r.width / N, X = dx + r.width / 2 - ox;
          w.style.clipPath = `inset(0 ${100 - (i + 1) * 100 / N}% 0 ${i * 100 / N}%)`; w.style.transformOrigin = `${ox}px 50%`;
          return vol(w, [{ transform: "none" }, { transform: `translate(${X * .45}px,${dy * .25}px) scale(1,.75)`, offset: .45 }, { transform: `translate(${X}px,${dy}px) scale(.3,.1)` }], 330, { delay: i * 18, easing: "ease-in" });
        }));
      } else fini = vol(copieVol(c), [{ transform: "none" }, { transform: `translate(${dx}px,${dy}px) scale(.06)`, opacity: .5 }], 380);
      c.style.visibility = "hidden"; await dodo(110);
    }
    oterLigne(li); await fini; majTeteC();
    const ic = $(".c-pil.cad .ic"); if (ic) ic.animate([{ transform: "none" }, { transform: "translateY(3px) scale(1.3,.75)" }, { transform: "translateY(-6px)" }, { transform: "none" }], { duration: 280 });
  });
}
function remettrePris(cle) {
  const m = menuEnCours(); if (!m || !m.coches) return;
  delete m.coches[cle]; vibrer("decoche"); ecrireMenu(m); fermerBulle(); refaire();
}

// De côté : « je le prendrai la prochaine fois ». Un article ajouté à la main quitte m.ajouts : tout est dans m.cote.
function poserCote(m, e, suite = false) {
  const r = (m.rayonsAjouts || {})[e.cle];
  m.cote = Object.assign({}, m.cote, { [e.cle]: Object.assign({ n: e.nom, q: resteA(e) ?? null, u: e.unite || "", s: suite || e.ajout ? 0 : marque(e), t: Date.now() }, r ? { r } : {}) });
  if (e.ajout) m.ajouts = (m.ajouts || []).filter(a => cleAjout(a) !== e.cle);
}
// Annuler une action : les champs touchés reprennent leur valeur (la liste a pu être remplacée par une synchro)
function annulable(m, champs) {
  const av = copie(Object.fromEntries(champs.map(k => [k, m[k] ?? null])));
  return () => { const mm = actuel(m); champs.forEach(k => { if (av[k] === null) delete mm[k]; else mm[k] = copie(av[k]); }); ecrireMenu(mm); refaire(); };
}
const majuscule = s => s.charAt(0).toUpperCase() + s.slice(1);
function mettreDeCote(cle) {
  const m = menuEnCours(), e = m && articles(m).find(x => x.cle === cle); if (!e) return false;
  e.pris = dejaPris(m, e); if (e.pris === true) e.pris = 0;
  const an = annulable(m, ["cote", "ajouts"]);
  poserCote(m, e); ecrireMenu(m); vibrer("retire");
  toast(majuscule(e.nom) + " : de côté", an);
  return true;
}
function remettreCote(cle) {
  const m = menuEnCours(), c = m && (m.cote || {})[cle]; if (!c) return;
  m.cote = Object.assign({}, m.cote); delete m.cote[cle];
  if (!articles(m).some(e => e.cle === cle)) {
    const t = texteArt(c.n, c.q ?? null, c.u || "");
    m.ajouts = m.ajouts || []; if (!m.ajouts.includes(t)) m.ajouts.push(t);
    if (c.r) m.rayonsAjouts = Object.assign({}, m.rayonsAjouts, { [cleAjout(t)]: c.r });
  }
  vibrer("ajout"); ecrireMenu(m); fermerBulle(); refaire();
}

// Glisser vers la gauche (doigt ou souris)
let gliC = null, gliFin = 0;
document.addEventListener("pointerdown", ev => {
  const c = ev.target.closest && ev.target.closest(".c-def .c-c"); if (!c || ev.button || c.parentNode.dataset.part) return;
  gliC = { c, li: c.parentNode, x0: ev.clientX, y0: ev.clientY, w: c.offsetWidth, d: 0, id: ev.pointerId };
});
document.addEventListener("pointermove", ev => {
  const g = gliC; if (!g || ev.pointerId !== g.id) return;
  const d = ev.clientX - g.x0;
  if (!g.on) {
    if (Math.abs(ev.clientY - g.y0) > 12) { gliC = null; return; }
    if (d > -8) return;
    g.on = true; g.li.classList.add("tire"); try { g.c.setPointerCapture(g.id); } catch (e) { /* déjà relâché */ }
  }
  g.d = Math.min(0, d); const cap = -g.d > g.w * .33;
  if (cap !== !!g.cap) vibrer("seuil"); g.cap = cap;
  g.li.classList.toggle("cap", cap); g.c.style.transform = `translateX(${g.d}px)`;
});
function lacherC(annule) {
  const g = gliC; gliC = null; if (!g || !g.on) return;
  gliFin = Date.now();
  if (g.cap && !annule && g.li.isConnected) return animer(async () => {
    await joue(g.c, [{ transform: `translateX(${g.d}px)` }, { transform: animOK() ? `translateX(${-g.w}px)` : `translateX(${g.d}px)` }], 140, { fill: "forwards" });
    await joue(g.li, [{ opacity: 1 }, { opacity: 0 }], 120, { fill: "forwards" });
    if (!mettreDeCote(g.li.dataset.k)) return;
    oterLigne(g.li); majTeteC(); bondit(".c-pil.mis", 1.25);
    const h = $(".c-pil.mis .ic"); if (h && animOK()) h.animate([{ transform: "rotate(0)" }, { transform: "rotate(360deg)" }], { duration: 420 });
  });
  g.c.style.transform = ""; g.li.classList.remove("cap");
  if (animOK()) g.c.animate([{ transform: `translateX(${g.d}px)` }, { transform: "none" }], { duration: 200, easing: "cubic-bezier(.2,1.4,.4,1)" });
  setTimeout(() => { g.li.classList.remove("tire"); if (retardC) refaire(); }, 200);
}
document.addEventListener("pointerup", () => lacherC());
document.addEventListener("pointercancel", () => lacherC(true));

// Placard : « J'en ai » (la ligne se remplit) / « Acheter » (elle part en caddie jusqu'à sa place dans la liste)
function ecrireDispo(cle, v) { const m = menuEnCours(); m.dispo = Object.assign({}, m.dispo, { [cle]: v }); ecrireMenu(m); }
function repondrePlacard(b, v) {
  const li = b.closest(".c-lp"), cle = li.dataset.k; if (li.dataset.part) return;
  li.dataset.part = "1"; b.classList.add("enf"); vibrer(v === "oui" ? "coche" : "ajout");
  if (!animOK()) return void animer(async () => { ecrireDispo(cle, v); await joue(li, [{ opacity: 1 }, { opacity: 0 }], 150, { fill: "forwards" }); });
  let depart, puce;
  animer(async () => {
    ecrireDispo(cle, v);
    const l = li.getBoundingClientRect(), r = b.getBoundingClientRect();
    if (v === "oui") {
      li.insertAdjacentHTML("beforeend", `<span class="c-rempl">${icone("placard")}J'en ai</span>`);
      await joue(li.lastChild, [{ clipPath: `inset(0 ${l.right - r.right}px 0 ${r.left - l.left}px round 10px)` }, { clipPath: "inset(0 0 0 0 round 10px)" }], 210, { easing: "cubic-bezier(.2,.8,.3,1)", fill: "both" });
      await dodo(230);
      return joue(li, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scaleY(.1)" }], 170, { easing: "ease-in", fill: "forwards" });
    }
    depart = l; puce = document.createElement("div"); puce.className = "c-puce"; puce.innerHTML = imgIng(li.querySelector(".c-n").textContent, 18) + icone("cart");
    puce.style.left = l.left + "px"; puce.style.top = l.top + "px"; document.body.append(puce);
    li.animate([{ clipPath: "inset(0 0 0 0 round 10px)" }, { clipPath: "inset(0 100% 0 0 round 10px)" }], { duration: 200, easing: "ease-in", fill: "forwards" });
    await joue(puce, [{ transform: "scale(.3)", opacity: 0 }, { transform: "scale(1.1)", opacity: 1 }, { transform: "none" }], 230);
  }).then(async () => {
    if (v === "oui") return bondit(".c-avt > .ic", 1.25);
    const n = ligneDe(cle); if (!n) return puce.remove();
    n.getAnimations().forEach(a => a.cancel()); n.style.visibility = "hidden";
    const f = n.getBoundingClientRect(), pied = $(".c-pied"), y = Math.min(f.top, (pied ? pied.getBoundingClientRect().top : innerHeight) - 20);
    await joue(puce, [{ transform: "none" }, { transform: `translate(26px,${(y - depart.top) * .5}px) rotate(5deg)` }, { transform: `translate(${f.left - depart.left}px,${y - depart.top}px)` }], 470, { easing: "cubic-bezier(.45,0,.4,1)", fill: "forwards" });
    n.style.visibility = ""; vibrer("pas");
    joue(puce, [{ opacity: 1 }, { opacity: 0 }], 160, { fill: "forwards" }).then(() => puce.remove());
    await joue(n, [{ clipPath: "inset(0 85% 0 0 round 12px)" }, { clipPath: "inset(0 0 -6px 0 round 12px)" }], 240, { easing: "cubic-bezier(.2,.8,.3,1)" });
    n.animate([{ filter: "brightness(1.6)" }, { filter: "none" }], { duration: 420 });
  }).catch(() => puce && puce.remove());
}
// Tout est répondu : le bloc descend en bas de la liste
function tomberPlacard(r) {
  const p = document.createElement("div"), pied = $(".c-pied"), bas = (pied ? pied.getBoundingClientRect().top : innerHeight) - 26, y0 = r.top + r.height / 2 - 20;
  p.className = "c-puce plac"; p.innerHTML = icone("placard"); p.style.left = r.left + r.width / 2 - 24 + "px"; p.style.top = y0 + "px"; document.body.append(p);
  joue(p, [{ transform: "scale(.4)", opacity: 0 }, { transform: "scale(1.15)", opacity: 1, offset: .22 }, { transform: "none", offset: .35, easing: "cubic-bezier(.5,0,.9,.6)" }, { transform: `translateY(${bas - y0 - 14}px)`, opacity: 1, offset: .9 }, { transform: `translateY(${bas - y0 + 14}px)`, opacity: 0 }], 820, { fill: "forwards" }).then(() => p.remove());
}

/* Bulles : s'ouvrent sous leur bouton (ou au-dessus de la case Ajouter). S.bulle = plats, rec, men, panier, cote ou sugg. */
const BOUTON_B = { plats: ".c-pil.plt", rec: ".c-pil.rec", men: ".c-pil.men", panier: ".c-pil.cad", cote: ".c-pil.mis", sugg: "#ajout-art" };
const boutonB = () => $(".crs " + BOUTON_B[S.bulle]) || $(".crs .c-pil.rec") || $(".crs .c-tete");
const couleurB = () => S.bulle === "cote" ? "--ambre" : S.bulle === "men" && optC("duo") === "moit" ? "--prune" : S.bulle === "rec" || S.bulle === "men" ? "--bleu" : "--accent";
function fermerBulle() {
  const b = $("#bulle-c"); if (b) b.remove(); S.bulle = null;
  document.querySelectorAll(".c-pil.ouv").forEach(x => x.classList.remove("ouv"));
}
function ouvrirBulle(type) {
  if (S.bulle === type) return fermerBulle();
  fermerBulle(); S.bulle = type; vibrer("pas");
  const v = document.createElement("div"); v.id = "bulle-c";
  v.className = type === "sugg" ? "haut" : "";
  v.innerHTML = `<div class="c-bul ${type === "sugg" ? "contour" : optC("bul")}" role="dialog"><div class="c-bh"></div><div class="c-bl"></div><div class="c-bp"></div></div>`;
  document.body.append(v);
  majBulle();
}
function marquerBulle() {
  document.querySelectorAll(".c-pil.ouv").forEach(x => x.classList.remove("ouv"));
  if (S.bulle && S.bulle !== "sugg") boutonB().classList.add("ouv");
}
function placerBulle() {
  const v = $("#bulle-c"), crs = $(".crs[data-mode]"); if (!v || !crs) return;
  const z = crs.getBoundingClientRect(), b = boutonB().getBoundingClientRect(), haut = S.bulle === "sugg";
  const y = haut ? (estPC() ? zc().getBoundingClientRect().top : 0) : crs.querySelector(".c-tete").getBoundingClientRect().bottom;
  Object.assign(v.style, { left: z.left + "px", width: z.width + "px", top: y + "px", bottom: haut ? innerHeight - $(".c-pied").getBoundingClientRect().top + "px" : 0 });
  v.style.setProperty("--x", Math.min(z.width - 34, Math.max(30, (haut ? 80 : b.left + b.width / 2 - z.left) - 12)) + "px");
  v.style.setProperty("--co", `var(${couleurB()})`);
}
addEventListener("resize", placerBulle);
const casesB = (l, dans) => `<div class="c-g2">${l.map(e => `<button class="c-ck ${dans.has(e.cle) ? "on" : ""}" data-c="art" data-k="${esc(e.cle)}" aria-pressed="${dans.has(e.cle)}">${ingImg(e.nom, 22, e.icone, e.mc, e.menage)}<span class="c-n">${esc(e.nom)}</span></button>`).join("")}</div>`;
function majBulle(et) {
  const v = $("#bulle-c"); if (!v) return;
  if (!$(".crs[data-mode]")) return fermerBulle();
  const m = menuEnCours(), l = v.querySelector(".c-bl"), y = l.scrollTop, deplies = new Set([...v.querySelectorAll(".c-pl.o")].map(n => n.dataset.i));
  et = et || etatsCourses(m);
  let h = "", c = "", p = "";
  if (S.bulle === "plats") {
    h = `<h3>Plats du menu</h3>`;
    c = platsListe(m).map(({ x, i, r }) => {
      const ings = articles(Object.assign({}, m, { ajouts: [], repas: [Object.assign({}, x, { hors: false })] }));
      return `<div class="c-pl ${deplies.has(String(i)) ? "o" : ""}" data-i="${i}"><div class="c-plr"><button class="c-ck ${x.hors ? "" : "on"}" data-c="plat" data-i="${i}" aria-pressed="${!x.hors}">${dishImg(r, 28)}<span class="c-n">${esc(r.nom)}</span></button><button class="c-chev" data-c="deplier" aria-label="Ingrédients">${icone("down")}</button></div>
        <div class="c-pli">${ings.map(e => `<div>${imgIng(e.nom, 18)}<span class="c-n">${esc(e.nom)}</span><b class="num">${esc(fmtQty(e.qte, e.unite))}</b></div>`).join("")}</div></div>`;
    }).join("") || `<p>Aucun plat au menu</p>`;
    p = `<button class="c-me acc" data-c="ajout-plat">${icone("plus")}Ajouter un plat</button>`;
  } else if (S.bulle === "rec" || S.bulle === "men") {
    const b = banque(), dans = new Set([...et.liste, ...et.questions].map(cleArt)), men = S.bulle === "men";
    h = `<div class="c-seg"><button class="${men ? "" : "on"}" data-c="onglet" data-v="rec">Récurrents</button><button class="${men ? "on" : ""}" data-c="onglet" data-v="men">Ménager</button></div>`;
    const lb = b.filter(e => men ? e.menage : e.rec);
    c = !lb.length ? `<p>${men ? "Aucun produit" : "Aucun récurrent"}</p>` : men ? listeRayons(true).map(({ id, nom }) => { const s = lb.filter(e => e.rayon === id).sort(parSous); return s.length ? `<h4>${esc(nom)}</h4>${casesB(s, dans)}` : ""; }).join("") : casesB(lb, dans);
    p = men ? `<button class="c-me" data-c="nv-menager">${icone("plus")}Nouveau produit</button>` : lb.length ? "" : `<button class="c-me" data-act="banque">${icone("grid")}Choisir dans la banque</button>`;
  } else if (S.bulle === "panier" || S.bulle === "cote") {
    const pan = S.bulle === "panier", lb = pan ? et.panier.slice().sort((a, b) => ordrePanier.indexOf(b.cle) - ordrePanier.indexOf(a.cle)) : et.cote;
    h = `<h3>${pan ? "Dans le panier" : "De côté"}</h3>`;
    c = lb.map(e => `<button class="c-l" data-c="${pan ? "remettre-pris" : "remettre-cote"}" data-k="${esc(e.cle)}">${imgIng(e.nom, 22)}<span class="c-n">${esc(e.nom)}</span><span class="c-bq num">${esc(fmtQty(e.qte, e.unite))}</span><b>Remettre</b></button>`).join("") || `<p>Vide</p>`;
    if (!pan && lb.length) p = `<button class="c-me eff" data-c="vider-cote">${icone("gomme")}Tout effacer</button>`;
  } else {
    const t = ($("#ajout-art") || {}).value || "", q = norm(t.trim());
    if (!q) return fermerBulle();
    const b = banque(), dans = new Set([...et.liste, ...et.questions].map(cleArt));
    const lb = b.filter(e => correspond(e, q)).sort((a, z) => (norm(a.court).startsWith(q) ? 0 : 1) - (norm(z.court).startsWith(q) ? 0 : 1) || z.recettes.length - a.recettes.length || parNom(a, z)).slice(0, 8);
    c = lb.length ? casesB(lb, dans) : "";
    if (!b.some(e => e.cle === cleBanque(t))) p = `<div class="c-nv"><button class="c-me" data-act="ajouter-art">${icone("plus")}<span>« ${esc(t.trim())} »</span></button><button class="c-me" data-act="art-banque">${icone("carrot")}+ Banque</button></div>`;
    else if (liens().has(cleBrute(t)) || (cleBanque(t) !== norm(t.trim()) && parseItem(t) && parseItem(t).qty != null)) p = `<button class="c-me" data-act="ajouter-art">${icone("plus")}<span>« ${esc(t.trim())} »</span></button>`;   // « 2 kg tomates » : avec sa quantité
  }
  v.querySelector(".c-bh").innerHTML = h; l.innerHTML = c; v.querySelector(".c-bp").innerHTML = p;
  l.scrollTop = y; marquerBulle(); placerBulle();
}
const majSuggArt = () => {
  const c = $("#ajout-art"); if (!c) return;
  if (!c.value.trim()) { if (S.bulle === "sugg") fermerBulle(); } else if (S.bulle === "sugg") majBulle(); else ouvrirBulle("sugg");
};

// Plat coché / décoché : il reste au Menu, seuls ses ingrédients entrent ou sortent de la liste
function basculerPlat(i) {
  const m = menuEnCours(), x = m && m.repas[i]; if (!x) return;
  if (x.hors) {
    delete x.hors;
    // on veut ce plat : ses ingrédients mis de côté ou retirés reviennent
    const cles = articles(Object.assign({}, m, { ajouts: [], repas: [x] })).map(e => e.cle);
    ["cote", "masques"].forEach(k => { if (m[k]) { m[k] = Object.assign({}, m[k]); cles.forEach(c => delete m[k][c]); } });
  } else x.hors = true;
  vibrer(x.hors ? "decoche" : "coche"); ecrireMenu(m); refaire(); bondit(".c-pil.plt", 1.1);
}
// Un article de la banque : dans la liste ou non
function basculerArt(cle) {
  const e = banque().find(x => x.cle === cle); if (!e) return;
  const m = listeEnCours(), et = etatsCourses(m), ici = [...et.liste, ...et.questions].filter(x => cleArt(x) === cle);
  if (ici.length) {
    m.ajouts = (m.ajouts || []).filter(a => cleBanque(a) !== cle);
    ici.filter(x => !x.ajout).forEach(x => { m.masques = Object.assign({}, m.masques, { [x.cle]: marque(x) }); });
    ecrireMenu(m);
  } else ajouterALaListe(e.nom, e.menage);
  vibrer(ici.length ? "decoche" : "ajout");
  const sugg = S.bulle === "sugg" && !ici.length;
  refaire(); if (S.bulle !== "sugg") bondit(".c-pil.ouv", 1.1);
  if (sugg) setTimeout(() => { const c = $("#ajout-art"); if (c && S.bulle === "sugg") { c.value = ""; fermerBulle(); c.focus(); } }, 260);   // on voit la case se remplir, puis article suivant
}

// Ajoute un article à la liste en cours. Un article connu de la banque garde son nom d'origine.
// Un article inconnu ne va dans la banque que si on le demande (versBanque).
function ajouterALaListe(texte, menage = false, versBanque = false) {
  const v = texte.trim(); if (!v) return;
  const it = parseItem(v), avecQte = !!it && it.name !== v;  // « 2 L lait » : la quantité reste dans la liste, pas dans la banque
  const cle = cleBanque(v), connu = banque().find(e => e.cle === cle);
  let nom = v;
  if (connu && !avecQte && !liens().has(cleBrute(v))) nom = connu.nom;
  const m = listeEnCours();
  // on le veut : il n'est plus de côté, retiré, dans le panier ni « au placard »
  articles(m).filter(e => cleArt(e) === cle).forEach(e => {
    ["cote", "masques"].forEach(k => { if (m[k]) delete m[k][e.cle]; });
    if (m.coches && estPris(m, e)) delete m.coches[e.cle];
    if (e.placard && !e.ajout) (m.dispo = m.dispo || {})[e.cle] = "non";
  });
  Object.keys(m.cote || {}).forEach(k => { if (cleBanque(m.cote[k].n) === cle) delete m.cote[k]; });
  m.ajouts = m.ajouts || [];
  if (!m.ajouts.some(a => cleBrute(a) === cleBrute(nom))) m.ajouts.push(nom);
  else if (avecQte) m.ajouts = m.ajouts.map(a => cleBrute(a) === cleBrute(nom) ? nom : a);   // déjà là : on prend la nouvelle quantité
  ecrireMenu(m);
  return !connu && versBanque ? versLaBanque(nom, menage) : null;
}
// Article ajouté à la main → banque (avec le rayon choisi pour la liste, s'il y en a un). Renvoie sa clé.
function versLaBanque(nom, menage = false) {
  const it = parseItem(nom), court = it && it.name ? it.name : nom.trim();
  const m = menuEnCours(), r = m && (m.rayonsAjouts || {})[cleAjout(nom)];
  ajouterBanque(court, menage, r && rayonsDe(menage).includes(r) ? r : "");
  if (m && r) { delete m.rayonsAjouts[cleAjout(nom)]; ecrireMenu(m); }  // la banque prend le relais
  toast("Ajouté à la banque");
  return cleBanque(court);
}
function ajouterArticle(versBanque = false) {
  const champ = $("#ajout-art"), v = champ.value.trim();
  if (!v) return champ.focus();
  const nouveau = ajouterALaListe(v, false, versBanque); vibrer("ajout");
  champ.value = ""; fermerBulle(); refaire();
  if (nouveau) return ouvrirFicheBanque(nouveau);  // on règle tout de suite rayon, icône, ménager…
  $("#ajout-art").focus(); // on peut enchaîner les ajouts au clavier
}

// Fiche d'un article de la liste
function ouvrirArticle(cle) {
  const m = menuEnCours(), e = m && articles(m).find(x => x.cle === cle); if (!e) return;
  e.pris = dejaPris(m, e);
  const b = banque().find(x => x.cle === cleArt(e)), ligne = (attr, t, v = "") => `<button class="c-fl" ${attr}><span>${t}</span>${v ? `<em>${esc(v)}</em>` : ""}${icone("right")}</button>`;
  fermer(); vibrer("pas");
  $("#modal").innerHTML = `<div class="voile centre" data-act="fermer-fond"><div class="fiche petite c-fa" role="dialog" aria-label="${esc(e.nom)}">
    <div class="c-ft">${imgIng(e.nom, 28)}<h2 class="c-n">${esc(e.nom)}</h2><b class="num">${esc(fmtQty(resteA(e), e.unite))}</b><button class="ib" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    <p>${e.recettes.length ? "Pour : " + esc(e.recettes.join(", ")) : "Ajouté à la main"}${e.det ? `<br>${esc(maj1(e.det))}` : ""}${partiel(e) ? `<br>${esc(fmtQty(e.pris, e.unite))} déjà pris` : ""}</p>
    ${b ? ligne(`data-c="notes" data-k="${esc(b.cle)}"`, "Prix, variantes, notes", b.prix ? prixTexte(b.prix) : "")
      : ligne(`data-c="rayon" data-n="${esc(e.nom)}"`, "Rayon", titreRayon(e.rayon)) + ligne(`data-art-banque="${esc(e.nom)}"`, "Ajouter à la banque")}
    <div class="c-2"><button class="c-tch s" data-c="fiche-cote" data-k="${esc(cle)}">${icone("clock")}De côté</button><button class="c-tch s r" data-c="fiche-retirer" data-k="${esc(cle)}">Retirer</button></div></div></div>`;
}
// Article hors banque : le ranger dans un rayon (cette liste seulement)
function ouvrirArtFiche(nom) {
  const m = menuEnCours(); if (!m) return;
  const e = articles(m).find(x => x.ajout && x.nom === nom); if (!e) return;
  const md = $("#modal");
  fermer(); md.dataset.art = nom;
  const rayons = ordreRayons();
  md.innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche" role="dialog" aria-label="${esc(nom)}">
    <div class="fi-hd">${imgIng(nom, 28)}<div class="txt"><h2>${esc(nom)}</h2><div class="sub">Rayon pour cette liste</div></div>
      <button class="ib" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    <div class="pastilles">${rayons.map(r => `<button class="chip ${r === e.rayon ? "on" : ""}" data-art-rayon="${r}">${esc(libelleRayon(r))}</button>`).join("")}</div></div></div>`;
}
function rangerArt(rayon) {
  const m = menuEnCours(), nom = $("#modal").dataset.art; if (!m || !nom) return;
  m.rayonsAjouts = Object.assign({}, m.rayonsAjouts);
  m.rayonsAjouts[cleAjout(nom)] = rayon;
  ecrireMenu(m); fermer(); vibrer("ajout"); refaire();
}
// Retirer : un article à la main est effacé ; un ingrédient de plat est caché (avec sa quantité : un plat de plus le fait revenir)
function retirerArt(cle) {
  const m = menuEnCours(), e = m && articles(m).find(x => x.cle === cle); if (!e) return;
  const an = annulable(m, ["ajouts", "masques"]);
  if (e.ajout) m.ajouts = m.ajouts.filter(a => cleAjout(a) !== cle);
  else m.masques = Object.assign({}, m.masques, { [cle]: marque(e) });
  vibrer("retire"); ecrireMenu(m); refaire(); toast(majuscule(e.nom) + " : retiré", an);
}

// Menu « ⋯ »
function menuCourses(btn) {
  if ($("#menu-long")) return;   // déjà ouvert : ce clic le referme
  fermerBulle();
  const b = btn.getBoundingClientRect(), m = document.createElement("div"), et = etatsCourses(menuEnCours());
  const plein = et.liste.length + et.questions.length + et.jai.length + et.panier.length;
  m.id = "menu-long"; m.className = "menu-tri menu-long";
  m.innerHTML = `<button data-act="parcourir">${icone("grid")}<span>Toute la banque</span></button>`
    + (listeArchive() ? `<button data-act="archive">${icone("history")}<span>Liste précédente</span></button>` : "")
    + (et.retires ? `<button data-c="retires">${icone("refresh")}<span>Remettre les retirés (${et.retires})</span></button>` : "")
    + (plein ? `<button class="c-eff" data-c="effacer">${icone("gomme")}<span>Tout effacer</span></button>` : "");
  document.body.appendChild(m);
  m.style.left = Math.max(8, b.right - m.offsetWidth) + "px"; m.style.top = (b.bottom + 6) + "px";
  vibrer("pas");
}

/* ---------- 4 ter bis. Tout effacer et liste précédente ---------- */
// La liste effacée devient la « Liste précédente ». Les plats restent au Menu, décochés ; ce qui est de côté le reste.
const popEffacer = (titre, corps, act) => { fermer(); $("#modal").innerHTML = `<div class="voile centre" data-act="fermer-fond"><div class="fiche petite c-ef" role="alertdialog" aria-label="${titre}"><h2>${titre}</h2>${corps}<div class="c-2"><button class="c-tch s" data-act="fermer">Annuler</button><button class="c-tch dan" data-c="${act}">Tout effacer</button></div></div></div>`; };
const ligneE = (ic, t, d, c = "") => `<div class="c-lb ${c}">${icone(ic)}<span>${t}</span><em>${d}</em></div>`;
const dessinsC = l => l.slice(0, 5).map(e => imgIng(e.nom, 20)).join("");
function demanderEffacer() {
  fermerBulle();
  const m = menuEnCours(), et = etatsCourses(m), b = new Map(banque().map(e => [e.cle, e])), mag = enMagasin(), n = mag ? et.liste.length : 0;
  const main = ((m && m.ajouts) || []).filter(a => { const e = b.get(cleBanque(a)); return !(e && (e.rec || e.menage)); }).length;
  popEffacer("Recommencer une liste de 0&nbsp;?", `<div class="c-blc">${ligneE("casserole", "Plats", "décochés")}${ligneE("boucle", "Récurrents, ménager", "décochés")}${main ? ligneE("plus", "Ajoutés à la main", "effacés") : ""}${et.cote.length ? ligneE("clock", dessinsC(et.cote), "restent de côté", "r") : ""}</div>`
    + (n ? `<div class="c-pp">Pas pris : ${n}</div><div class="c-seg" style="--co:var(--accent)"><button class="on" data-c="reste" data-v="tard">Mettre de côté</button><button data-c="reste" data-v="non">Effacer</button></div>` : ""), "effacer-ok");
}
async function toutEffacer() {
  const garder = !!$('#modal [data-c="reste"][data-v="tard"].on');
  fermer(); vibrer("gros");
  const ls = [...document.querySelectorAll(".c-def .c-li, .c-def h3, .c-av, .c-fin")].filter(n => { const r = n.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; });
  animsC++;
  try { await Promise.all(ls.map((n, i) => joue(n, animOK() ? [{ transform: "none", opacity: 1 }, { transform: "translateX(-105%)", opacity: .2 }] : [{ opacity: 1 }, { opacity: 0 }], animOK() ? 210 : 140, { delay: animOK() ? i * 22 : 0, easing: "ease-in", fill: "forwards" }))); }
  finally { animsC--; }
  effacerListe(garder);
}
function effacerListe(garder) {
  const av = menuEnCours(), magAv = lireLocal("fx-mag", ""); if (!av) return;
  const et = etatsCourses(av);
  ecrireLocal("fx-mag", ""); placardOuvert = false;
  if (!et.liste.length && !et.questions.length && !et.jai.length && !et.panier.length) return render();   // rien à effacer : on garde la vraie liste précédente
  const nv = creerListe(), suite = { cote: {}, ajouts: [], rayonsAjouts: av.rayonsAjouts };
  et.cote.forEach(e => { suite.cote[e.cle] = Object.assign({}, av.cote[e.cle], { s: 0 }); });
  if (garder) et.liste.forEach(e => poserCote(suite, e, true));
  nv.cote = suite.cote;
  nv.repas = av.repas.map(x => Object.assign(copie(x), { hors: true }));
  // On ne garde que la liste précédente : les plus anciennes sont effacées (leurs plats restent dans l'historique du tirage)
  const aEffacer = S.menus.filter(x => x !== av), histoAvant = S.histo;
  if (aEffacer.length) S.histo = [...S.histo, ...aEffacer.map(x => x.repas.map(y => y.id))].slice(-2);
  S.menus = [av, nv];
  aEffacer.forEach(x => effacerMenu(x.id));
  if (aEffacer.length) sauverHisto();
  ecrireMenu(nv); render(); if (!estPC()) window.scrollTo(0, 0);
  if (nv.cote && Object.keys(nv.cote).length) bondit(".c-pil.mis", 1.2);
  toast("Liste effacée", () => {
    S.menus = [...aEffacer, ...S.menus.filter(x => x.id !== nv.id)].sort((a, b) => a.cree - b.cree);
    effacerMenu(nv.id); aEffacer.forEach(ecrireMenu);
    S.histo = histoAvant; sauverHisto(); ecrireLocal("fx-mag", magAv); render();
  });
}
function demanderViderCote() {
  const l = etatsCourses(menuEnCours()).cote; fermerBulle();
  popEffacer("Effacer ce qui est de côté&nbsp;?", `<div class="c-blc">${ligneE("clock", dessinsC(l), l.length, "r")}</div>`, "vider-cote-ok");
}
function viderCote() {
  const m = menuEnCours(); fermer(); if (!m) return;
  const an = annulable(m, ["cote", "masques"]);
  // un ingrédient d'un plat encore coché ne doit pas revenir dans la liste
  const arts = new Map(articles(m).map(e => [e.cle, e]));
  Object.keys(m.cote || {}).forEach(k => { const e = arts.get(k); if (e && couvre(m.cote[k].s, e)) m.masques = Object.assign({}, m.masques, { [k]: marque(e) }); });
  m.cote = {}; vibrer("retire"); ecrireMenu(m); refaire(); toast("De côté : effacé", an);
}

// « Liste précédente » : pour la consulter, y reprendre un article (toucher) ou la remettre en cours
function ouvrirArchive() {
  const a = listeArchive();
  if (!a) return toast("Pas encore de liste précédente");
  const md = $("#modal");
  ["recette", "form", "rep", "choix"].forEach(k => delete md.dataset[k]);
  md.dataset.archive = "1";
  const m = menuEnCours(), deja = new Set(m ? articles(m).filter(e => !estPris(m, e)).map(e => cleBanque(e.nom)) : []);
  // Banque calculée une seule fois (et pas une fois par ligne)
  const menagers = new Set(banque().filter(b => b.menage).map(b => b.cle));
  const l = articles(a), ordre = ordreRayons(); l.sort((x, y) => ordre.indexOf(x.rayon) - ordre.indexOf(y.rayon) || parSous(x, y));
  const plats = a.repas.map(x => recette(x.id)).filter(Boolean);
  md.innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche" role="dialog" aria-label="Liste précédente">
    <div class="fi-hd"><div class="txt"><h2>Liste précédente</h2><div class="sub">du ${new Date(a.cree).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })} · touche un article pour le reprendre</div></div>
      <button class="ib" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    ${plats.length ? `<div class="tg">${plats.map(r => `<span class="t">${esc(r.nom)}</span>`).join("")}</div>` : ""}
    <div class="rc-l">${l.map(e => {
      const txt = e.qte != null ? (fmtQty(e.qte, e.unite) + " " + e.nom) : e.nom, dedans = deja.has(cleBanque(e.nom));
      return `<button class="rc arch ${dedans ? "on" : ""}" data-repris="${esc(txt)}" data-menage="${menagers.has(cleBanque(e.nom)) ? 1 : ""}">
        <span class="cb">${icone("check")}</span>${imgIng(e.nom, 18)}<span class="nm ${estPris(a, e) ? "barre" : ""}">${esc(e.nom)}</span><span class="q num">${esc(fmtQty(e.qte, e.unite))}</span></button>`;
    }).join("") || `<div class="vide">Elle était vide.</div>`}</div>
    <div class="pied2"><button class="btn" data-act="fermer">Fermer</button><button class="btn pri" data-act="restaurer">${icone("history")}Remettre cette liste</button></div>
  </div></div>`;
}
// Reprendre un article de la liste précédente dans la liste en cours (retoucher l'enlève)
function reprendre(btn) {
  const txt = btn.dataset.repris, m = listeEnCours();
  const i = m.ajouts.findIndex(a => cleBanque(a) === cleBanque(txt));
  if (btn.classList.contains("on") && i >= 0) { m.ajouts.splice(i, 1); ecrireMenu(m); btn.classList.remove("on"); vibrer("decoche"); }
  else if (!btn.classList.contains("on")) { ajouterALaListe(txt, !!btn.dataset.menage); btn.classList.add("on"); vibrer("ajout"); }
  else return toast("Déjà dans la liste en cours (vient d'un plat)");
  render();
}
// La liste précédente redevient celle en cours, et inversement. Les plats ajoutés depuis au Menu et ce qui est de côté suivent.
function restaurerArchive() {
  const a = listeArchive(), m = menuEnCours(); if (!a || !m) return;
  const av = [copie(a), copie(m)];
  [a.cree, m.cree] = [m.cree, a.cree];
  const ids = new Set(a.repas.map(x => x.id));
  a.repas = [...a.repas, ...m.repas.filter(x => !ids.has(x.id)).map(x => Object.assign(copie(x), { hors: true }))];
  a.cote = Object.assign({}, a.cote, copie(m.cote || {}));
  S.menus.sort((x, y) => x.cree - y.cree); ecrireMenu(a); ecrireMenu(m);
  fermer(); render(); vibrer("gros");
  toast("Liste précédente remise en cours", () => {
    S.menus = S.menus.map(x => av.find(y => y.id === x.id) || x).sort((x, y) => x.cree - y.cree);
    av.forEach(ecrireMenu); render();
  });
}

// Clics de la liste de courses et de ses bulles
function clicCourses(t) {
  if (t.id === "bulle-c") { fermerBulle(); return true; }
  const b = t.closest("[data-c]"), lg = t.closest(".c-def .c-c");
  if (!b) {
    if (!lg) return false;
    if (Date.now() - gliFin < 350 || lg.parentNode.dataset.part) return true;   // fin d'un glissement : pas un toucher
    if (enMagasin() && t.closest(optC("art") === "casier" ? ".c-ico" : ".c-cb")) prendre(lg.parentNode); else ouvrirArticle(lg.parentNode.dataset.k);
    return true;
  }
  const { c, k, v, i } = b.dataset;
  switch (c) {
    case "mag": allerMagasin(true); break;
    case "prep": allerMagasin(false); break;
    case "plats": case "rec": case "men": case "panier": case "cote":
      if (c === "rec" && S.bulle === "men" && optC("duo") === "ens") fermerBulle(); else ouvrirBulle(c); break;
    case "onglet": S.bulle = v; vibrer("pas"); $("#bulle-c .c-bl").scrollTop = 0; majBulle(); break;
    case "plat": basculerPlat(+i); break;
    case "deplier": { const p = b.closest(".c-pl"), o = p.classList.contains("o"); document.querySelectorAll(".c-pl.o").forEach(n => n.classList.remove("o")); p.classList.toggle("o", !o); vibrer("pas"); break; }
    case "ajout-plat": fermerBulle(); ouvrirAjout(); break;
    case "nv-menager": fermerBulle(); S.bq.onglet = "menage"; ouvrirAjoutBanque(); break;
    case "art": basculerArt(k); break;
    case "remettre-pris": remettrePris(k); break;
    case "remettre-cote": remettreCote(k); break;
    case "vider-cote": demanderViderCote(); break;
    case "vider-cote-ok": viderCote(); break;
    case "placard": placardOuvert = !placardOuvert; vibrer("pas"); refaire(); break;
    case "jai": repondrePlacard(b, "oui"); break;
    case "acheter": repondrePlacard(b, "non"); break;
    case "fiche": ouvrirArticle(k); break;
    case "notes": ouvrirFicheBanque(k); break;
    case "rayon": ouvrirArtFiche(b.dataset.n); break;
    case "fiche-cote": fermer(); if (mettreDeCote(k)) { refaire(); bondit(".c-pil.mis", 1.25); } break;
    case "fiche-retirer": fermer(); retirerArt(k); break;
    case "retires": { const m = menuEnCours(); m.masques = {}; vibrer("ajout"); ecrireMenu(m); refaire(); break; }
    case "effacer": demanderEffacer(); break;
    case "effacer-ok": toutEffacer(); break;
    case "reste": document.querySelectorAll('[data-c="reste"]').forEach(n => n.classList.toggle("on", n === b)); vibrer("pas"); break;
    case "opt": ecrireLocal("fx-c-" + k, v); vibrer("pas"); document.querySelectorAll(`.c-chx [data-k="${k}"]`).forEach(n => n.classList.toggle("on", n === b)); render(); break;
  }
  return true;
}

// Réglages › Liste de courses : un petit dessin par choix (cet appareil)
function ouvrirReglCourses() {
  const pil = (c, ics, n) => `<span class="c-pil ${c}">${ics}<span class="c-ct">${n}</span></span>`, lt = c => `<span class="c-dl ${c}"><u></u><s></s></span>`;
  const anim = v => `<span class="c-dv c-da ${v}">${imgIng("avocat", 20)}${icone("cart")}</span>`;
  const choix = [
    ["col", "Colonnes", [["1", "1", `<span class="c-dv">${"<i></i>".repeat(3)}</span>`], ["2", "2", `<span class="c-dv d2">${"<i></i>".repeat(6)}</span>`]]],
    ["art", "Articles", [["touche", "Touches", `<span class="c-dv">${lt("") + lt("")}</span>`], ["casier", "Casiers", `<span class="c-dv">${lt("cs") + lt("cs")}</span>`]]],
    ["anim", "Article pris", [["simple", "Aspiré", anim("simple")], ["train", "Traînée", anim("train")], ["ruban", "Ruban", anim("ruban")]]],
    ["bul", "Bulles", [["contour", "Contour", `<span class="c-dv c-db"><b></b></span>`], ["ticket", "Ticket", `<span class="c-dv c-db tik"><b></b></span>`]]],
    ["duo", "Récurrents et ménager", [["ens", "Ensemble", `<span class="c-dp">${pil("rec", icone("boucle") + icone("spray"), 5)}</span>`], ["moit", "Moitié", `<span class="c-dp"><span class="c-duo">${pil("rec", icone("boucle"), 2)}${pil("men", icone("spray"), 3)}</span></span>`]]]
  ];
  $("#modal").innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche" role="dialog" aria-label="Liste de courses">
    <button class="retour" data-act="reglages">‹ Réglages</button><h2 class="titre-r">Liste de courses</h2>
    ${choix.map(([k, nom, l]) => `<div class="c-ro"><b>${nom}</b><div class="c-chx">${l.map(([v, n, d]) => `<button class="${optC(k) === v ? "on" : ""}" data-c="opt" data-k="${k}" data-v="${v}" aria-label="${n}">${d}${n}</button>`).join("")}</div></div>`).join("")}</div></div>`;
}

/* ---------- 4 quater. Banque d'ingrédients ---------- */
// Une seule fiche par ingrédient, quelle que soit la façon de l'écrire (« tomate », « 2 tomates »…).
// La banque réunit : 1) tous les ingrédients des recettes (automatique), 2) ce que j'y ai ajouté à la main
// (depuis la banque ou la liste de courses), dont les produits ménagers.
// Dans S.banque, on ne garde que ce qui est noté à la main : { nom, cle, menage, rec, rayon?, icone? }
//   menage : produit ménager   rec : « récurrent » (proposé à chaque nouvelle liste)
//   rayon : rayon choisi (sinon deviné d'après le nom)   icone : dessin choisi (sinon deviné)
//   placard : « souvent déjà au placard » (vrai / faux choisi à la main, sinon deviné d'après le nom)
//   note : texte libre   prix : repère { v, u: "kg" | "L" | "pièce" }   vars : marques et variétés [{ n, a: 1 aimé | -1 pas aimé | 0, t?, mc? texture à elle }]

// cleBrute : le nom tel qu'écrit. cleBanque : la fiche où il est rangé (« poivron rouge » -> « poivron » si c'en est une variante).
const cleBrute = nom => { const it = parseItem(nom); return it && it.key ? it.key : norm(nom); };
const cleBanque = nom => resoudre(cleBrute(nom));
// Clé d'une entrée enregistrée. Si elle date d'avant 0.9.4 (ancienne façon de mettre au singulier,
// ex. « pâtes » rangé comme « pâte »), on la recalcule pour qu'elle retrouve son ingrédient.
const cleStockee = b => { if (!b.cle) return cleBrute(b.nom); const it = parseItem(b.nom), n = it && it.name ? it.name : b.nom; return b.cle === keyOfAncien(n) ? cleBrute(b.nom) : b.cle; };

/* Variantes (2.0.2) : vars = [{ n, a avis, t? note, e? }]. e = écriture complète dans les recettes (« épinards frais ») ; sans e : nom de la fiche + n.
   Les recettes gardent leur texte ; seule la fiche (banque, courses, icône, astuces) est commune. */
const courtDe = nom => { const it = parseItem(nom); return it && it.name ? it.name : nom; };
const ecrit = (b, v) => { const c = courtDe(b.nom); return v.e || (norm(v.n).startsWith(norm(c)) ? v.n : c + " " + v.n); };
let liensC = null, liensDe = null, liensN = 0;   // cache : clé de la variante -> { p clé de la fiche, v, nom }
function liens() {
  if (liensC && liensDe === S.banque && liensN === S.banque.length) return liensC;
  const L = new Map(), fiches = new Set(S.banque.map(cleStockee));
  S.banque.forEach(b => (b.vars || []).forEach(v => {
    const p = cleStockee(b), nom = ecrit(b, v), k = cleBrute(nom);
    // sans lien explicite (e), une fiche qui a déjà ses propres réglages n'est jamais absorbée
    if (k !== p && !L.has(k) && (v.e || !fiches.has(k))) L.set(k, { p, v, nom });
  }));
  [...L].forEach(([k, l]) => { const h = L.get(l.p); if (h) h.p === k ? L.delete(k) : l.p = h.p; });   // jamais de chaîne ni de boucle
  liensDe = S.banque; liensN = S.banque.length;
  return liensC = L;
}
const resoudre = cle => { const l = liens().get(cle); return l ? l.p : cle; };

/* Rayons (2.0.2). S.prefs.rayons (null = ceux d'origine) : { ing: [r], men: [r], renvois: [{ de, vers }] }, r = { id, nom, sous: [{ id, nom }] }.
   Rayon ou sous-catégorie supprimé : un renvoi vers son remplaçant. Les fiches ne sont pas réécrites, et le rayon deviné suit aussi.
   Que des tableaux : setDoc(merge) n'enlève jamais une clé d'une carte. */
const RAYONS_DEFAUT = { ing: AISLES_FOOD.map(id => ({ id, nom: aisleLabel(id), sous: [] })), men: RAYONS_MENAGE.map(([id, nom]) => ({ id, nom, sous: [] })), renvois: [] };
const rayonsConf = () => S.prefs.rayons || RAYONS_DEFAUT;
const listeRayons = menage => rayonsConf()[menage ? "men" : "ing"];
const rayonDe = id => [...listeRayons(false), ...listeRayons(true)].find(r => r.id === id);
const suivreRenvoi = id => { for (let i = 0; i < 30 && id; i++) { const x = (rayonsConf().renvois || []).find(r => r.de === id); if (!x) break; id = x.vers; } return id || ""; };
const vraiRayon = (id, menage) => { const v = suivreRenvoi(id); return rayonsDe(menage).includes(v) ? v : ""; };
const sousDe = rayon => (rayonDe(rayon) || {}).sous || [];
const vraiSous = (id, rayon) => { const v = suivreRenvoi(id); return sousDe(rayon).some(s => s.id === v) ? v : ""; };
const rangSous = e => sousDe(e.rayon).findIndex(s => s.id === e.sous);   // -1 = pas de sous-catégorie : en tête du rayon
const parSous = (a, b) => rangSous(a) - rangSous(b) || a.nom.localeCompare(b.nom, "fr");
const ordreRayons = () => [...rayonsDe(false), "perso", ...rayonsDe(true)];
const titreRayon = id => listeRayons(true).some(r => r.id === id) ? "Ménage · " + libelleRayon(id) : libelleRayon(id);
// Une entrée correspond à ce qui est tapé (q = texte déjà normalisé) : même au pluriel, « tomates » trouve « tomate »
const correspond = (e, q) => norm(e.nom).includes(q) || e.cle.includes(keyOf(q)) || (e.vars || []).some(v => norm(ecrit(e, v)).includes(q));
const rayonAuto = (nom, menage) => vraiRayon(menage ? rayonMenage(nom) : aisleOf(nom), menage) || vraiRayon(menage ? "m-nettoyage" : "epicerie", menage) || rayonsDe(menage)[0];
const rayonsDe = menage => listeRayons(menage).map(r => r.id);
const libelleRayon = id => (rayonDe(suivreRenvoi(id)) || { nom: aisleLabel(id) }).nom;
const entreeDe = cle => S.banque.find(x => cleStockee(x) === cle);
// Dessin d'un ingrédient (celui choisi dans la banque, sinon deviné d'après le nom)
const imgIng = (nom0, px = 18) => { const nom = ingPourIcone(nom0); const l = liens().get(cleBrute(nom)), b = entreeDe(cleBanque(nom)); return ingImg(nom, px, b && b.icone, l && l.v.mc || b && b.mc, b && b.menage); };

function banque() {
  liensC = null;
  const auto = new Map(), L = liens();
  S.recettes.forEach(r => ingsSeuls(r).flatMap(t => alternatives(t) || [sansOpt(t)]).forEach(txt => {
    if (nomCrochets(txt)) return;  // une base : ce n'est pas un ingrédient
    const it = parseItem(txt); if (!it || !it.name) return;
    const l = L.get(it.key), cle = l ? l.p : it.key, e = auto.get(cle) || { noms: {}, recettes: [], parVar: {} };
    if (l) { const x = e.parVar[l.v.n] ||= []; if (!x.includes(r.id)) x.push(r.id); }
    else e.noms[it.name] = (e.noms[it.name] || 0) + 1;
    if (!e.recettes.some(x => x.id === r.id)) e.recettes.push(r);
    auto.set(cle, e);
  }));
  const out = new Map();
  auto.forEach((e, cle) => {
    const nom = Object.keys(e.noms).sort((a, b) => e.noms[b] - e.noms[a] || a.localeCompare(b, "fr"))[0];  // l'écriture la plus courante
    out.set(cle, { cle, nom, menage: false, rec: false, recettes: e.recettes.sort(parNom), parVar: e.parVar });
  });
  S.banque.forEach(b => {
    const cle = cleStockee(b), e = out.get(cle) || { cle, recettes: [], parVar: {} };
    if (L.has(cle)) return;   // devenue une variante
    Object.assign(e, { nom: b.nom || e.nom, menage: !!b.menage, rec: !!b.rec, rayon: b.rayon, sous: b.sous, icone: b.icone, mc: b.mc, pl: b.placard, note: b.note, prix: b.prix, vars: b.vars });
    out.set(cle, e);
  });
  out.forEach(e => {
    const it = parseItem(e.nom); e.court = it && it.name ? it.name : e.nom;  // sans la quantité
    e.rayon = vraiRayon(e.rayon, e.menage) || rayonAuto(e.court, e.menage);
    e.sous = vraiSous(e.sous, e.rayon);
    e.placard = typeof e.pl === "boolean" ? e.pl : auPlacard(e.court);  // choix à la main, sinon deviné d'après le nom
    delete e.pl;
  });
  return [...out.values()].sort(parNom);
}

// Nouvelle entrée à la main (si elle existe déjà, on ne fait rien et on la renvoie)
function ajouterBanque(texte, menage = false, rayon = "") {
  const nom = texte.trim(), cle = cleBanque(nom);
  const ex = banque().find(e => e.cle === cle);
  if (ex) return ex;
  const b = { nom, cle, menage: !!menage, rec: false };
  if (rayon) b.rayon = rayon;
  S.banque.push(b);
  sauverBanque();
  return banque().find(e => e.cle === cle);
}
// Change des réglages d'une entrée (rec, rayon, icone, placard). Elle est créée dans S.banque si elle ne venait que des recettes.
function majEntree(cle, chg) { const g = debutGeste(); poserEntree(cle, chg); sauverBanque(); g.fin(); }
function poserEntree(cle, chg) {
  const e = banque().find(x => x.cle === cle); if (!e) return;
  let b = entreeDe(cle);
  if (!b) { b = { nom: e.nom, cle, menage: e.menage, rec: false }; S.banque.push(b); }
  Object.assign(b, chg);
  if (b.sous && !b.rayon) b.rayon = e.rayon;   // une sous-catégorie n'a de sens que dans son rayon
  ["rayon", "sous", "icone", "mc", "note", "prix"].forEach(k => { if (!b[k]) delete b[k]; });
  if (!b.vars || !b.vars.length) delete b.vars;
  // rien de particulier et déjà dans une recette : l'entrée à la main ne sert plus à rien
  if (!b.rec && !b.menage && !b.rayon && !b.icone && !b.mc && !b.nomFixe && !b.note && !b.prix && !b.vars && typeof b.placard !== "boolean" && e.recettes.length) S.banque = S.banque.filter(x => x !== b);
  liensC = null;
}
// v0.18.0 : des valeurs renommées (« Poêlée » → « Poêle & casserole », saison « Annuel » → « Aucune »), réécrites une fois dans toutes les recettes
const TAGS_RENOMMES = { poelee: "Poêle & casserole", annuel: "Aucune" };
// v0.20.0 : catégories renommées ou fusionnées
const CATS_RENOMMEES = { mezze: "Mezzé / Apéro", principal: "Principal seul", "sandwichs et burgers": "Plat complet", "sauces et marinades": "Bases (sous-recettes)", base: "Bases (sous-recettes)" };
function migrerTags() {
  const chg = S.recettes.filter(r => {
    let c = false;
    const nc = r.categorie && CATS_RENOMMEES[norm(r.categorie)];
    if (nc && r.categorie !== nc) { r.categorie = nc; c = true; }
    if ("proteine" in r) { delete r.proteine; c = true; }  // le tag Protéine n'existe plus
    ["categorie", "preparation", "origine", "saison"].forEach(k => { const n = r[k] && TAGS_RENOMMES[norm(r[k])]; if (n && r[k] !== n) { r[k] = n; c = true; } });
    return c;
  });
  if (chg.length) ecrireRecettes(chg);
}
// Un ancien « Toujours dans la liste » devient des articles récurrents de la banque (une seule fois)
function migrerToujours() {
  if (!S.toujours.length) return;
  S.toujours.forEach(a => {
    const cle = cleBanque(a), b = entreeDe(cle);
    if (b) b.rec = true; else S.banque.push({ nom: a, cle, menage: false, rec: true });
  });
  S.toujours = [];
  sauverBanque();
}

// Renommer : les recettes qui utilisent l'ingrédient sont réécrites (la quantité reste), pour que la banque et les recettes disent la même chose
function renommerIngredient(cle, saisie) {
  const e = banque().find(x => x.cle === cle); if (!e) return;
  const nom = saisie.trim();
  if (!nom || nom === e.nom) return majBanque();
  const it = parseItem(nom), court = it && it.name ? it.name : nom, nvCle = cleBrute(nom);
  if (nvCle !== cle && liens().has(nvCle)) { toast("« " + court + " » est déjà une variante"); return majBanque(); }
  if (nvCle !== cle && banque().some(x => x.cle === nvCle)) { majBanque(); return ouvrirFusion(nvCle); }   // ce nom existe : on propose de fusionner
  const sauve = JSON.parse(JSON.stringify(S.banque)), avant = [], L = liens(), g = debutGeste();
  S.recettes.forEach(r => {
    const ings = (r.ingredients || []).map(t => reecrire(t, k => {
      const l = L.get(k);
      return k === cle ? court : l && l.p === cle && !l.v.e ? ecrit({ nom: court }, l.v) : "";   // « poivron rouge » suit le nouveau nom de « poivron »
    }));
    if (stable(ings) !== stable(r.ingredients || [])) { avant.push({ r, ings: r.ingredients, src: r.ingredientsSource }); r.ingredients = ings; r.ingredientsSource = "app"; ecrireRecette(r); }
  });
  const annulerAst = suivreIngAst(cle, court);
  let b = entreeDe(cle);
  if (b) { b.nom = nom; b.cle = nvCle; }
  else if (rayonAuto(court, e.menage) !== e.rayon) { S.banque.push({ nom, cle: nvCle, menage: e.menage, rec: false, rayon: vraiRayon(e.rayon, e.menage) }); }  // on garde le rayon d'avant
  sauverBanque(); g.fin();
  S.bq.detail = nvCle; majBanque();
  toast(avant.length ? `Renommé dans ${avant.length} recette${avant.length > 1 ? "s" : ""}` : "Renommé", () => {
    avant.forEach(a => { a.r.ingredients = a.ings; if (a.src) a.r.ingredientsSource = a.src; else delete a.r.ingredientsSource; ecrireRecette(a.r); });
    annulerAst();
    S.banque = sauve; sauverBanque(); g.annuler(); S.bq.detail = cle; majBanque();
  });
}
// Supprimer : retire l'ingrédient de la banque et de toutes les recettes qui l'utilisent (avec « Annuler »)
function supprimerIngredient(cle) {
  const e = banque().find(x => x.cle === cle); if (!e) return;
  const sauve = JSON.parse(JSON.stringify(S.banque)), avant = [], g = debutGeste();
  S.recettes.forEach(r => {
    const ings = (r.ingredients || []).filter(t => { const i = parseItem(t); return !(i && resoudre(i.key) === cle); });
    if (ings.length !== (r.ingredients || []).length) { avant.push({ r, ings: r.ingredients, src: r.ingredientsSource }); r.ingredients = ings; r.ingredientsSource = "app"; ecrireRecette(r); }
  });
  S.banque = S.banque.filter(x => cleStockee(x) !== cle);
  sauverBanque(); g.fin();
  const annulerAst = suivreIngAst(cle, "");
  fermer();
  toast("« " + e.court + " » supprimé", () => {
    avant.forEach(a => { a.r.ingredients = a.ings; if (a.src) a.r.ingredientsSource = a.src; else delete a.r.ingredientsSource; ecrireRecette(a.r); });
    annulerAst();
    S.banque = sauve; sauverBanque(); g.annuler(); majBanque();
  });
}

// La banque est une vraie fenêtre (plein écran), pas un pop-up : liste par rayon sur 2 colonnes.
// Deux façons de l'ouvrir :
//   - Recettes › « Ingrédients » : toucher un ingrédient ouvre sa fiche (nom, rayon, icône, recettes, supprimer) ;
//   - Courses › « Parcourir » (choisir = vrai) : toucher un article l'ajoute à la liste (retoucher l'enlève).
function ouvrirBanque(choisir = false) {
  fermer();
  fermerBanque();
  S.bq.detail = null; S.bq.suppr = null; S.bq.ouvert = true; S.bq.choisir = choisir; S.bq.sel = null; S.bq.verif = false;
  const ec = document.createElement("div");
  ec.id = "bq-ecran"; ec.className = "bq-ecran";
  ec.innerHTML = `<div class="bq-in">
    <div class="bq-hd"><button class="ib" data-act="bq-retour" aria-label="Retour">${icone("left")}</button><h2 id="bq-titre">Banque d'ingrédients</h2>
      <span class="spacer"></span>${choisir ? `<button class="btn pri" data-act="bq-retour">${icone("check")}OK</button>` : `<button class="btn" data-act="ray-ouvrir">${icone("sliders")}Rayons</button>`}</div>
    <div class="bq-barre" id="bq-barre">
      <div class="srow" style="margin:0"><label class="cherche">${icone("search")}<input id="q-bq" placeholder="${choisir ? "Chercher ou ajouter…" : "Chercher…"}" autocomplete="off" enterkeyhint="done"></label>
        <button class="fab" data-act="ajouter-banque" aria-label="Ajouter à la banque">${icone("plus")}</button></div>
      <div id="bq-onglets"></div></div>
    <div class="bq-corps" id="bq-corps"></div></div>`;
  document.body.appendChild(ec);
  majBanque();
  renderCote();
}
function fermerBanque() {
  const ec = $("#bq-ecran"); if (ec) ec.remove();
  S.bq.ouvert = false; S.bq.detail = null; S.bq.sel = null;
  renderCote();
}
// Fiche d'un article qu'on vient d'ajouter. seule = ouverte depuis les Courses : Retour referme tout.
function ouvrirFicheBanque(cle) {
  S.bq.suppr = null; S.bq.detail = cle; S.bq.fvar = "";
  const e = banque().find(x => x.cle === cle), d = e && ecartsDe(e);
  S.bq.plus = d && d.rec || [];   // repère « recette de plus » : ouvrir la fiche suffit à l'enlever
  if (d && d.rec) { noterVus({ [cle]: Object.assign({}, S.suivi[cle], { r: ficheVue(e).r }) }); return majBanque(); }
  majFicheIng();
}
function retourBanque() { if (S.bq.sel) { S.bq.sel = null; return majBanque(); } fermerBanque(); render(); }

// Redessine la liste de la banque (si elle est ouverte) et la fiche ouverte par-dessus
function majBanque() {
  majPoint();
  const ec = $("#bq-ecran");
  if (ec) {
    const corps = $("#bq-corps"), haut = corps.scrollTop;
    $("#bq-titre").textContent = S.bq.choisir ? "Ajouter à la liste" : "Banque d'ingrédients";
    corps.innerHTML = htmlListeBanque(banque());
    corps.scrollTop = haut;
    const s = S.bq.sel, lot = $("#bq-lot"); if (lot) lot.remove();
    if (s) $(".bq-in").insertAdjacentHTML("beforeend", `<div class="bq-lot" id="bq-lot"><button class="ib" data-act="bqs-fin" aria-label="Arrêter">${icone("x")}</button><b>${s.size ? s.size + " choisi" + (s.size > 1 ? "s" : "") : "Touche des articles"}</b><button class="btn pri" data-act="bqs-ranger" ${s.size ? "" : "disabled"}>${icone("grid")}Ranger</button></div>`);
  }
  if (S.bq.detail) majFicheIng();
}

function filtreBanque(tous) {
  const men = S.bq.onglet === "menage", q = norm(($("#q-bq") || {}).value || "");
  return tous.filter(e => e.menage === men && (!q || correspond(e, q)) && (!S.bq.rec || e.rec) && (!S.bq.placard || e.placard) && (!S.bq.verif || ecartsDe(e)));
}
function htmlListeBanque(tous) {
  const men = S.bq.onglet === "menage", q = norm(($("#q-bq") || {}).value || "");
  const av = S.bq.choisir ? [] : tous.filter(ecartsDe), ici = av.some(e => e.menage === men), pt = m => av.some(e => e.menage === m) ? " pt" : "";
  if (!ici) S.bq.verif = false;
  const cl = e => { const d = S.bq.choisir ? null : ecartsDe(e); return !d ? "" : d.fort ? " ec-fort" : " ec-rec"; };
  $("#bq-onglets").innerHTML = `<div class="seg bq-seg">
      <button class="${men ? "" : "on"}${pt(false)}" data-act="bq-onglet" data-v="ing">Ingrédients</button>
      <button class="${men ? "on" : ""}${pt(true)}" data-act="bq-onglet" data-v="menage">Produits ménagers</button></div>
    <div class="defile" style="margin:0;padding:0">${ici ? `<button class="chip ${S.bq.verif ? "on" : ""}" data-act="bq-verif">${icone("search")}À vérifier</button>` : ""}${!S.bq.choisir && listeIc().length ? `<button class="chip" data-act="icv-ouvrir">${icone("grid")}Icônes</button>` : ""}<button class="chip ${S.bq.rec ? "on" : ""}" data-act="bq-rec">${icone("refresh")}Récurrents</button><button class="chip ${S.bq.placard ? "on" : ""}" data-act="bq-placard">${icone("box")}Placard</button>${S.bq.choisir ? "" : `<button class="chip ${S.bq.sel ? "on" : ""}" data-act="bqs-choisir">${icone("check")}Choisir</button>`}</div>`;
  const liste = filtreBanque(tous);
  const m = menuEnCours(), dansListe = new Set(((m && m.ajouts) || []).map(cleBanque));
  let html = "";
  if (S.bq.choisir && dansListe.size && !q) html += `<div class="infos" style="margin-top:6px">${dansListe.size} article${dansListe.size > 1 ? "s" : ""} ajouté${dansListe.size > 1 ? "s" : ""} à la main dans la liste</div>`;
  if (S.bq.verif && !S.bq.sel && liste.length) html += `<button class="btn ec-tout" data-act="ec-tout">${icone("check")}Tout valider</button>`;
  rayonsDe(men).forEach(r => {
    const l = liste.filter(e => e.rayon === r); if (!l.length) return;
    // sous-catégories : d'abord ce qui n'en a pas, puis chacune sous son petit titre
    const groupes = [{ id: "", nom: "" }, ...sousDe(r)].map(s => [s.nom, l.filter(e => e.sous === s.id)]).filter(g => g[1].length);
    html += `<div class="rayon"><h3>${esc(libelleRayon(r))}</h3>${groupes.map(([t, l]) => `${t ? `<h4 class="bq-sous">${esc(t)}</h4>` : ""}<div class="bq-grid">${l.map(e => S.bq.sel
      ? `<button class="bq-t pick ${S.bq.sel.has(e.cle) ? "on" : ""}${cl(e)}" data-bq-sel="${esc(e.cle)}" aria-pressed="${S.bq.sel.has(e.cle)}">${ingImg(e.nom, 18, e.icone, e.mc, e.menage)}<span class="nm">${esc(e.nom)}</span><span class="cb">${icone("check")}</span></button>` : S.bq.choisir
      ? `<button class="bq-t pick ${dansListe.has(e.cle) ? "on" : ""}" data-bq-pick="${esc(e.cle)}" aria-pressed="${dansListe.has(e.cle)}">${ingImg(e.nom, 18, e.icone, e.mc, e.menage)}<span class="nm">${esc(e.nom)}</span><span class="cb">${icone("check")}</span></button>`
      : `<button class="bq-t${cl(e)}" data-bq-ouvrir="${esc(e.cle)}">${ingImg(e.nom, 18, e.icone, e.mc, e.menage)}<span class="bq-nm"><span class="nm">${esc(e.nom)}</span>${e.prix ? `<small class="num">${esc(prixTexte(e.prix))}</small>` : ""}</span>${e.note || e.vars ? icone("note", "rec") : ""}${dansListe.has(e.cle) ? icone("cart", "rec") : ""}${e.placard ? icone("box", "rec") : ""}${e.rec ? icone("refresh", "rec") : ""}</button>`).join("")}</div>`).join("")}</div>`;
  });
  if (!html) html = `<div class="vide" style="padding:28px 8px">${q ? "Rien ne correspond. Touche + pour l'ajouter." : S.bq.rec ? "Aucun article récurrent." : S.bq.placard ? "Rien au placard." : "Rien ici pour l'instant."}</div>`;
  return html;
}

// Fiche d'un ingrédient : pop-up (au-dessus de la banque, ou des Courses). Même allure que le formulaire recette :
// nom modifiable en haut, rayon en liste de l'appli, étiquettes Récurrent / Placard / Ménager, Supprimer dans « ⋯ ».
const dansLaListe = cle => { const m = menuEnCours(); return !!m && (m.ajouts || []).some(a => cleBanque(a) === cle); };
function majFicheIng() {
  const e = S.bq.detail && banque().find(x => x.cle === S.bq.detail);
  if (!e) { if (S.bq.detail) fermer(); return; }
  const actif = document.activeElement;
  if (actif && (actif.id === "bq-nom" || actif.id === "bq-note" || actif.id === "ast-rel-q") && $("#modal .bqf")) return;   // on ne redessine pas pendant qu'on écrit
  const n = e.recettes.length, confirme = S.bq.suppr === e.cle, liste = dansLaListe(e.cle);
  const tags = [["bq-rec-fiche", "refresh", "Récurrent", e.rec, "rec"], e.menage ? null : ["bq-placard-fiche", "box", "Placard", e.placard, "placard"], n ? null : ["bq-menage-fiche", "drop", "Ménager", e.menage, "menage"]].filter(Boolean);
  const varDe = r => Object.keys(e.parVar).filter(k => e.parVar[k].includes(r.id)), fv = e.parVar[S.bq.fvar] ? S.bq.fvar : "";
  const recettes = e.recettes.filter(r => !fv || e.parVar[fv].includes(r.id)).map(r => `<button class="ligne" data-fiche="${esc(r.id)}">${dishImg(r, 24)}<span class="nm">${esc(r.nom)}</span>${S.bq.plus.includes(r.id) ? `<span class="ec-nv">nouveau</span>` : ""}${varDe(r).length ? `<span class="bqf-v">${esc(varDe(r).join(", "))}</span>` : ""}<span class="chev">${icone("right")}</span></button>`).join("");
  const md = $("#modal"), haut = md.querySelector(".fiche") ? md.querySelector(".fiche").scrollTop : 0;
  ["recette", "form", "rep", "src", "choix", "archive"].forEach(k => delete md.dataset[k]);
  md.innerHTML = `<div class="voile centre" data-act="fermer-fond"><div class="fiche bqf" role="dialog" aria-label="${esc(e.court)}">
    <div class="bqf-hd"><button type="button" class="bqf-ic" data-act="bq-icones" aria-label="Changer l'icône">${ingImg(e.nom, 30, e.icone, e.mc, e.menage)}<span class="crayon">${icone("pen")}</span></button>
      <input id="bq-nom" value="${esc(e.nom)}" autocomplete="off" enterkeyhint="done" aria-label="Nom">
      <button type="button" class="ib" data-act="menu3" aria-label="Plus d'actions">${icone("more")}</button>
      <button type="button" class="ib" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    <div class="menu3" id="menu3" ${confirme ? "" : "hidden"}>${confirme ? "" : `<button data-act="fus-ouvrir">${icone("branche")}Fusionner avec…</button>`}<button class="danger" data-act="bq-suppr">${icone("trash")}${confirme ? (n ? `Confirmer : retirer de ${n} recette${n > 1 ? "s" : ""}` : "Confirmer") : "Supprimer"}</button></div>
    ${htmlEcarts(e)}
    <div class="bqf-l">${ld("bq-rayon", { lib: "Rayon", teinte: "neutre", val: () => e.rayon, affiche: libelleRayon,
      items: () => rayonsDe(e.menage).map(r => ({ v: r, t: libelleRayon(r) })),
      choisir: v => { majEntree(e.cle, { rayon: v, sous: v === e.rayon ? e.sous : "" }); majBanque(); },
      nouveau: "Nouveau rayon", ajouter: v => { majEntree(e.cle, { rayon: creerRayon(e.menage, v), sous: "" }); majBanque(); } })}
      <button type="button" class="bqf-prix" data-act="bq-prix" aria-label="Prix de référence">${e.prix ? `<b class="num">${esc(nbPrix(e.prix.v))}</b>${esc("€/" + e.prix.u)}` : icone("plus") + "Prix"}</button></div>
    <div class="bqf-l">${ld("bq-sous", { lib: "Sous-catégorie", teinte: "neutre", vide: "Aucune", val: () => e.sous, affiche: v => (sousDe(e.rayon).find(s => s.id === v) || {}).nom || "",
      items: () => sousDe(e.rayon).map(s => ({ v: s.id, t: s.nom })), choisir: v => { majEntree(e.cle, { sous: v }); majBanque(); },
      nouveau: "Nouvelle sous-catégorie", ajouter: v => { majEntree(e.cle, { sous: creerSous(e.rayon, v) }); majBanque(); } })}</div>
    <div class="fo-bsc">${tags.map(([act, ic, t, on, k]) => `<button type="button" class="bsc ${on ? "on" : ""}" data-act="${act}" data-teinte="${k}">${icone(ic)}${t}</button>`).join("")}</div>
    <div class="champ"><span class="lbl">Variantes</span><div>${(e.vars || []).map((v, i) => `<div class="va">${btnAvis(v.a, `data-va-avis="${i}"`)}<button type="button" class="va-t" data-va="${i}">${v.mc && mcActif() ? imgIng(ecrit(e, v), 18) : ""}<b>${esc(v.n)}</b>${v.t ? `<span>${esc(v.t)}</span>` : ""}</button>${(k => k.length ? `<button type="button" class="va-nb ${fv === v.n ? "on" : ""}" data-va-rec="${esc(v.n)}">${k.length} recette${k.length > 1 ? "s" : ""}${icone(fv === v.n ? "x" : "right")}</button>` : "")(e.parVar[v.n] || [])}</div>`).join("")}
      <button type="button" class="va-plus" data-va="-1">${icone("plus")}Ajouter</button></div></div>
    <div class="champ"><label class="lbl" for="bq-note">Note</label><textarea class="saisie" id="bq-note" rows="1">${esc(e.note || "")}</textarea></div>
    ${champAstuces(e.cle)}
    ${n ? `<div class="champ"><span class="lbl">Recettes${fv ? " · " + esc(fv) : ""}</span><div class="bqf-rec">${recettes}</div></div>` : ""}
    <button type="button" class="btn ${liste ? "" : "pri"} bqf-liste" data-act="bq-liste">${icone(liste ? "x" : "cart")}${liste ? "Retirer de la liste" : "À la liste"}</button>
  </div></div>`;
  md.querySelector(".fiche").scrollTop = haut;
}
/* Notes d'un ingrédient (1.5.1) : prix repère, marques et variétés, note libre.
   Tout s'enregistre tout seul : fermer une petite fenêtre (OK, fond, Retour) garde ce qu'on a écrit. */
const UNITES_PRIX = ["kg", "L", "pièce"], AVIS = { "1": "Aimé", "0": "Sans avis", "-1": "Pas aimé" };
const nbPrix = v => v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const prixTexte = p => nbPrix(p.v) + " €/" + p.u;
// « 1,80 €/kg », « 2.5 », « 0,30 € / pièce » -> { v, u } (sans unité : le kilo)
function lirePrix(t) {
  const m = String(t ?? "").replace(/[\s\u00a0\u202f]/g, "").match(/^€?(\d+(?:[.,]\d+)?)€?(?:\/?(.*))?$/); if (!m) return null;
  const v = Math.round(parseFloat(m[1].replace(",", ".")) * 100) / 100, u = norm(m[2] || "");
  return v > 0 ? { v, u: /^l/.test(u) ? "L" : /^(p|u)/.test(u) ? "pièce" : "kg" } : null;
}
const btnAvis = (a, attr) => `<button type="button" class="avis" data-a="${a || 0}" ${attr} aria-label="${AVIS[a || 0]}">${icone("pouce")}</button>`;
const varsDe = cle => copie((banque().find(x => x.cle === cle) || {}).vars || []);
function changerAvis(i) {
  const l = varsDe(S.bq.detail); if (!l[i]) return;
  l[i].a = { "0": 1, "1": -1, "-1": 0 }[l[i].a || 0];
  majEntree(S.bq.detail, { vars: l }); vibrer("pas"); majBanque();
}
// La note s'écrit pendant la frappe (après une pause) : le Retour d'Android ferme sans prévenir la case
let noteAttente = null, noteTimer = 0;
function suivreNote(texte) {
  noteAttente = { cle: S.bq.detail, texte }; clearTimeout(noteTimer); noteTimer = setTimeout(garderNote, 600);
}
function garderNote() {
  clearTimeout(noteTimer);
  const n = noteAttente; noteAttente = null;
  if (n && n.cle) majEntree(n.cle, { note: n.texte.trim() });
}
// Petite fenêtre par-dessus la fiche, dans #ic-pop (même fermeture que le choix d'icône)
let popGarder = null;   // enregistre le contenu à la fermeture
function petiteFenetre(titre, corps, garder, suppr = false) {
  fermerIconesIng();
  const p = document.createElement("div");
  p.id = "ic-pop"; p.className = "voile centre ic-pop";
  p.innerHTML = `<div class="fiche petite" role="dialog" aria-label="${titre}"><div class="fi-hd"><h2 class="titre-r" style="flex:1">${titre}</h2>${suppr ? `<button type="button" class="ib" data-act="va-suppr" aria-label="Supprimer">${icone("trash")}</button>` : ""}<button type="button" class="ib pop-ok" data-act="ic-fermer" aria-label="OK">${icone("check")}</button></div>${corps}</div>`;
  document.body.appendChild(p);
  popGarder = garder;
}
const segPop = (l, on) => `<div class="seg seg-pop">${l.map(([v, t]) => `<button type="button" class="${String(v) === String(on) ? "on" : ""}" data-pop-seg="${v}">${t}</button>`).join("")}</div>`;
const segPopVal = () => $("#ic-pop .seg-pop .on").dataset.popSeg;
function ouvrirPrix() {
  const cle = S.bq.detail, e = banque().find(x => x.cle === cle); if (!e) return;
  petiteFenetre("Prix de référence", `<input class="saisie" id="pop-prix" inputmode="decimal" placeholder="0,00" aria-label="Prix" autocomplete="off" enterkeyhint="done" value="${e.prix ? nbPrix(e.prix.v).replace(/[\s\u00a0\u202f]/g, "") : ""}">${segPop(UNITES_PRIX.map(u => [u, "€/" + u]), e.prix ? e.prix.u : "kg")}`, () => {
    const t = $("#pop-prix").value.trim(), p = lirePrix(t);
    if (t && !p) return toast("Prix non reconnu");
    if (p) p.u = segPopVal();
    if (stable(p) !== stable(e.prix || null)) majEntree(cle, { prix: p });
  });
  $("#pop-prix").focus();
}
let vaOuverte = -1;
function ouvrirVariete(i) {
  const cle = S.bq.detail, v = varsDe(cle)[i]; vaOuverte = v ? i : -1;
  const fiche = banque().find(x => x.cle === cle); if (!fiche) return;
  // ingrédients dont le nom commence pareil (« poivron rouge ») : les relier d'un toucher
  const proches = v ? [] : banque().filter(x => x.menage === fiche.menage && x.cle.startsWith(cle + " ")).slice(0, 8);
  petiteFenetre("Variante", `${v && mcActif() ? `<button type="button" class="btn va-ic" data-act="va-icone">${imgIng(ecrit(fiche, v), 24)}Icône</button>` : ""}<input class="saisie" id="pop-nom" placeholder="Rouge, bio, une marque…" aria-label="Nom" autocomplete="off" enterkeyhint="done" value="${esc(v ? v.n : "")}">
    ${proches.length ? `<div class="pastilles">${proches.map(x => `<button type="button" class="chip" data-va-lier="${esc(x.cle)}">${icone("link")}${esc(x.court)}</button>`).join("")}</div>` : ""}
    ${segPop([[1, icone("pouce") + "Aimé"], [0, "Sans avis"], [-1, icone("pouce", "bas") + "Pas aimé"]], v ? v.a || 0 : 0)}
    <textarea class="saisie" id="pop-note" rows="2" placeholder="Note" aria-label="Note">${esc(v ? v.t || "" : "")}</textarea>`, () => {
    const n = $("#pop-nom").value.trim(), t = $("#pop-note").value.trim(), a = +segPopVal(), l = varsDe(cle);
    if (!n && !v) return t ? toast("Il manque le nom : rien n'a été ajouté") : 0;
    const nv = Object.assign({ n: n || v.n, a }, t ? { t } : {}, v && v.e ? { e: v.e } : {}, v && v.mc ? { mc: v.mc } : {});   // nom vidé : on garde l'ancien
    if (v && stable(nv) === stable(v)) return;
    if (l.some((x, k) => k !== i && norm(x.n) === norm(nv.n))) return toast("« " + nv.n + " » existe déjà");
    const f = banque().find(x => x.cle === cle);
    if (v && !v.e && nv.n !== v.n && f.parVar[v.n]) nv.e = ecrit(f, v);   // renommée : les recettes gardent leur texte, le lien aussi
    const autre = !v && banque().find(x => x.cle !== cle && x.cle === cleBrute(ecrit(f, nv)));
    if (autre) return fusionner(autre.cle, cle, nv);   // cet ingrédient avait sa propre fiche
    if (v && l[i]) l[i] = nv; else l.push(nv);
    majEntree(cle, { vars: l });
  }, !!v);
  if (!v) $("#pop-nom").focus();
}
function supprimerVariete() {
  const cle = S.bq.detail, i = vaOuverte, avant = varsDe(cle); if (!avant[i]) return;
  popGarder = null; fermerIconesIng();
  majEntree(cle, { vars: avant.filter((x, k) => k !== i) }); vibrer("retire"); majBanque();
  toast("« " + avant[i].n + " » supprimé", () => { const l = varsDe(cle); l.splice(i, 0, avant[i]); majEntree(cle, { vars: l }); majBanque(); });
}

/* ---------- Changements à vérifier (2.0.4) ----------
   Pas de repère posé à chaque écriture : on compare la banque à sa dernière version vérifiée (S.suivi). Recette, import, courses,
   autre appareil : tout est vu, et un retour en arrière efface le surlignage tout seul. Le rayon n'est pas suivi (choix du propriétaire).
   Les gestes faits dans la banque sont encadrés par debutGeste() … fin() : ce qu'ils changent est vérifié d'office.
   Attention : changer la façon de calculer les clés (parseItem) ferait passer les ingrédients touchés pour nouveaux. */
const ficheVue = e => ({ n: e.nom, v: copie(e.vars || []), r: e.recettes.map(r => r.id) });
// null = rien à vérifier, sinon { nouveau } ou { nom: ancien, vars: { plus, moins }, rec: [ids] } ; fort = à valider par « C'est bon »
function ecartsDe(e) {
  if (!S.suivi) return null;
  const vu = S.suivi[e.cle]; if (!vu) return { nouveau: true, fort: true };
  const d = {}, a = vu.v || [], b = e.vars || [], sans = (l, m) => l.filter(x => !m.some(y => norm(y.n) === norm(x.n)));
  if (vu.n !== e.nom) d.nom = vu.n;
  const plus = sans(b, a), moins = sans(a, b); if (plus.length || moins.length) d.vars = { plus, moins };
  const rec = e.recettes.filter(r => !(vu.r || []).includes(r.id)).map(r => r.id); if (rec.length) d.rec = rec;
  d.fort = "nom" in d || !!d.vars;
  return d.fort || d.rec ? d : null;
}
// Note des fiches comme vérifiées. Rend de quoi revenir en arrière.
function noterVus(chg) {
  const avant = {}, envoi = {};
  Object.entries(chg).forEach(([k, v]) => {
    const a = S.suivi[k] || null; if (stable(a) === stable(v)) return;
    avant[k] = a; envoi[k] = v; if (v) S.suivi[k] = v; else delete S.suivi[k];
  });
  sauverSuivi(envoi);
  return () => noterVus(avant);
}
function debutGeste() {
  if (!S.suivi) return { fin() {}, annuler() {} };
  const avant = new Map(banque().map(e => [e.cle, ecartsDe(e) || {}]));
  let retour = () => {};
  return { fin() {
    const chg = {}, reste = new Set();
    banque().forEach(e => {
      reste.add(e.cle);
      const d = ecartsDe(e), a = avant.get(e.cle); if (!d) return;
      const f = ficheVue(e); if (!a) { chg[e.cle] = f; return; }
      if (d.nouveau) return;
      const vu = copie(S.suivi[e.cle]);   // ce qui était déjà à vérifier avant le geste le reste
      if ("nom" in d && !("nom" in a)) vu.n = f.n;
      if (d.vars && !a.vars) vu.v = f.v;
      if (d.rec && !a.rec) vu.r = f.r;
      chg[e.cle] = vu;
    });
    avant.forEach((x, cle) => { if (!reste.has(cle)) chg[cle] = null; });
    retour = noterVus(chg);
  }, annuler: () => retour() };
}
// Petit point sur Recettes et sur les boutons de la banque. Regroupé : render() passe souvent, et banque() relit toutes les recettes.
let pointTimer = 0;
function majPoint() { clearTimeout(pointTimer); pointTimer = setTimeout(() => document.body.classList.toggle("bq-averif", !!S.suivi && banque().some(ecartsDe)), 60); }
const htmlEcarts = e => {
  const d = ecartsDe(e); if (!d || !d.fort) return "";
  const l = (t, avant, apres, k) => `<div class="ec-l"><span class="lbl">${t}</span><span class="ec-v">${avant ? `<s>${esc(avant)}</s>` : ""}${avant && apres ? icone("right") : ""}${apres ? `<b>${esc(apres)}</b>` : ""}</span><button type="button" class="vf-r" data-act="ec-remettre" data-v="${k}">Remettre</button></div>`;
  const noms = x => x.map(v => v.n).join(", ");
  return `<div class="ec">${d.nouveau ? `<b>Nouvel ingrédient</b>` : ""}${"nom" in d ? l("Nom", d.nom, e.nom, "nom") : ""}${d.vars ? l("Variantes", noms(d.vars.moins), noms(d.vars.plus), "vars") : ""}
    <button type="button" class="btn ec-ok" data-act="ec-ok">${icone("check")}C'est bon</button></div>`;
};
function remettreEcart(k) {
  const e = banque().find(x => x.cle === S.bq.detail), vu = e && S.suivi && S.suivi[e.cle]; if (!vu) return;
  if (k === "nom") majEntree(e.cle, { nom: vu.n, nomFixe: true });
  else majEntree(e.cle, { vars: copie(vu.v || []).map(v => (e.vars || []).find(x => norm(x.n) === norm(v.n)) || v) });   // avis et notes d'aujourd'hui gardés
  vibrer("retire"); majBanque();
}
function validerEcart() {
  const e = banque().find(x => x.cle === S.bq.detail); if (!e) return;
  noterVus({ [e.cle]: ficheVue(e) }); vibrer("coche");
  fermer(); majBanque();
}
function toutValider() {
  const l = filtreBanque(banque()); if (!l.length) return;
  const retour = noterVus(Object.fromEntries(l.map(e => [e.cle, ficheVue(e)])));
  S.bq.verif = false; vibrer("coche"); majBanque();
  toast(l.length > 1 ? l.length + " articles vérifiés" : "1 article vérifié", () => { retour(); S.bq.verif = true; majBanque(); });
}

/* ---------- Icônes à vérifier (2.0.5) ----------
   Paquet foodix-icones (.json, hors dépôt : images de jeux) : textures + à qui elles vont. S.ic = { clé: { de, vers, main? } },
   clé « i:<ingrédient> », « v:<fiche>|<variante> », « r:<id recette> » ; de = texture d'avant (« - » = dessin Foodix).
   main : icône choisie à la main (mc, icone, atelier), gardée ; « vers » n'est qu'une proposition.
   Une entrée ne compte plus dès que l'icône a changé autrement (enAttenteIc) : rien à tenir à jour ailleurs. */
const avecMC = f => { const a = MC.actif; MC.actif = true; try { return f(); } finally { MC.actif = a; } };
const RAYON_REC = r => r.categorie || "Sans catégorie";
// Cibles actuelles : clé -> { nom, mc, perso, dessin(tex, px), poser(tex) }
function ciblesIc() {
  const C = new Map();
  banque().forEach(e => {
    const img = (tex, px, nom = e.nom, ic = e.icone) => avecMC(() => brut(() => ingImg(nom, px, ic, tex, e.menage)));
    const parent = () => e.mc || avecMC(() => mcIng(e.nom, e.icone, "", e.menage)) || "-";
    C.set("i:" + e.cle, { nom: e.court, onglet: e.menage ? "men" : "ing", groupe: e.rayon, mc: e.mc || "", perso: "i:" + e.cle, main: !!(e.mc || e.icone), auto: parent, dessin: img,
      poser: tex => poserEntree(e.cle, { mc: tex }) });
    (e.vars || []).forEach(v => C.set("v:" + e.cle + "|" + norm(v.n), { nom: ecrit(e, v), onglet: e.menage ? "men" : "ing", groupe: e.rayon, mc: v.mc || "", perso: "", main: !!v.mc, auto: parent, dessin: (tex, px) => img(tex, px, ecrit(e, v)),
      poser: tex => { const l = varsDe(e.cle), x = l.find(y => norm(y.n) === norm(v.n)); if (x) { if (tex) x.mc = tex; else delete x.mc; poserEntree(e.cle, { vars: l }); } } }));
  });
  S.recettes.forEach(r => C.set("r:" + r.id, { nom: r.nom, onglet: "rec", groupe: RAYON_REC(r), mc: r.mc || "", perso: "r:" + r.id, main: !!r.mc, auto: () => avecMC(() => mcPlat(Object.assign({}, r, { mc: "" }))) || "-",
    dessin: (tex, px) => avecMC(() => brut(() => dishImg(Object.assign({}, r, { mc: tex }), px))),
    poser: tex => { if (tex) r.mc = tex; else delete r.mc; ecrireRecette(r); } }));
  return C;
}
const enAttenteIc = (x, c) => !!x && !!c && !!MC.tex[x.vers] && (x.main ? c.mc !== x.vers : c.mc === x.vers && !(c.perso && PERSO[c.perso]));
function listeIc() {
  if (!Object.keys(S.ic).length) return [];
  const C = ciblesIc();
  return Object.entries(S.ic).filter(([k, x]) => enAttenteIc(x, C.get(k))).map(([k, x]) => Object.assign({ k, x }, C.get(k)));
}
const refIc = () => doc(db, "users", uid, NOM_APPLI, "donnees", "suivi", "icones");
function noterIc(chg) {   // { clé: entrée | null }. Rend de quoi revenir en arrière.
  const avant = {};
  Object.entries(chg).forEach(([k, v]) => { avant[k] = S.ic[k] || null; if (v) S.ic[k] = v; else delete S.ic[k]; });
  if (!Object.keys(chg).length) return () => {};   // jamais de carte vide (voir sauverBanque)
  if (MODE_DEMO) sauverDemo();
  else setDoc(refIc(), { l: Object.fromEntries(Object.entries(chg).map(([k, v]) => [k, v || deleteField()])) }, { merge: true }).catch(erreurEcriture);
  return () => noterIc(avant);
}

function importerPaquetIc(p) {
  // Sur une copie locale incomplète, on écraserait des textures ou des réglages pas encore reçus
  if (!["recettes", "donnees", "tex", "perso", "ic"].every(k => recus[k])) return toast("Connexion nécessaire : réessaie dans un instant");
  const neuf = {}, l = v => Array.isArray(v) ? v.filter(Array.isArray) : [];
  Object.entries(p.textures || {}).forEach(([k, d]) => { if (typeof d === "string" && d.startsWith("data:image/png;base64,") && d.length < 20000) neuf[k] = d; });
  const copieAvant = { quand: Date.now(), mode: "fusion", recettes: copie(S.recettes), banque: copie(S.banque), rayons: copie(S.prefs.rayons || null) };
  if (!sauverAvantImport(copieAvant)) return toast("Copie de secours impossible : import annulé");
  S.avantImport = copieAvant;
  // « avant » se calcule avec les textures d'AVANT : en ajouter change déjà certaines icônes automatiques
  const C = ciblesIc(), voulu = new Map(), dejaTex = MC.tex;
  [...l(p.ing), ...l(p.men)].forEach(([nom, tex]) => { const k = "i:" + cleBrute(String(nom)); if (C.has(k) && !voulu.has(k)) voulu.set(k, tex); });
  l(p.vars).forEach(([ing, n, tex]) => voulu.set("v:" + cleBrute(String(ing)) + "|" + norm(n), tex));
  l(p.rec).forEach(([id, tex]) => voulu.set("r:" + id, tex));
  const chg = {}, recs = [], parCle = new Map(S.banque.map(b => [cleStockee(b), b])), fiches = new Map(banque().map(e => [e.cle, e]));
  const entree = cle => { let b = parCle.get(cle); const e = fiches.get(cle); if (!b) { b = { nom: e.nom, cle, menage: e.menage, rec: false }; S.banque.push(b); parCle.set(cle, b); } return b; };
  voulu.forEach((tex, k) => {
    const c = C.get(k); if (!c || !neuf[tex] || c.mc === tex) return;
    const main = c.main || !!(c.perso && PERSO[c.perso]), de = c.mc || c.auto();
    if (!main && de === tex && dejaTex[tex]) return;   // déjà la bonne
    chg[k] = Object.assign({ de, vers: tex }, main ? { main: true } : {});
    if (main) return;
    const cle = k.slice(2);
    if (k[0] === "i") entree(cle).mc = tex;
    else if (k[0] === "v") { const i = cle.lastIndexOf("|"), v = (entree(cle.slice(0, i)).vars || []).find(x => norm(x.n) === cle.slice(i + 1)); if (v) v.mc = tex; }
    else { const r = recette(cle); r.mc = tex; recs.push(r); }
  });
  MC.tex = Object.assign({}, MC.tex, neuf); sauverTextures(); appliquerIcones();
  const n = Object.keys(chg).length;
  if (n) { sauverBanque(); if (recs.length) ecrireRecettes(recs); noterIc(chg); }
  fermer(); render();
  if (n) ouvrirIcv(); else toast("Icônes déjà à jour");
}

let icvOnglet = "";
const ONGLETS_ICV = [["ing", "Ingrédients"], ["men", "Ménagers"], ["rec", "Recettes"], ["rev", ""]];   // rev : drapeau « à revoir », sorties des autres onglets
const ongletIcv = x => x.x.drapeau ? "rev" : x.onglet;
function ouvrirIcv() {
  fermer(); fermerBanque(); icvOnglet = "";
  const ec = document.createElement("div");
  ec.id = "icv-ecran"; ec.className = "bq-ecran cp-ecran";
  ec.innerHTML = `<div class="bq-in"><div class="bq-hd"><button class="ib" data-act="icv-fermer" aria-label="Fermer">${icone("left")}</button><h2>Icônes à vérifier</h2></div>
    <div class="bq-barre" id="icv-haut"></div><div class="bq-corps" id="icv-corps"></div></div>`;
  document.body.appendChild(ec); majIcv();
}
function fermerIcv() { const ec = $("#icv-ecran"); if (ec) ec.remove(); render(); }
function majIcv() {
  const corps = $("#icv-corps"); if (!corps) return;
  const tout = listeIc(), nb = o => tout.filter(x => ongletIcv(x) === o).length, haut = corps.scrollTop;
  if (!nb(icvOnglet)) icvOnglet = (ONGLETS_ICV.find(o => nb(o[0])) || ["ing"])[0];
  $("#icv-haut").innerHTML = tout.length ? `<div class="seg bq-seg">${ONGLETS_ICV.map(([v, t]) => `<button class="${icvOnglet === v ? "on" : ""}" data-icv-ong="${v}" ${nb(v) ? "" : "disabled"} ${v === "rev" ? `aria-label="À revoir" title="À revoir"` : ""}>${v === "rev" ? icone("drapeau") : t} <span class="num">${nb(v) || ""}</span></button>`).join("")}</div>
    ${styleIcones() === "perso" ? "" : `<p class="sub icv-st">Cet appareil est en style Foodix : ces icônes se voient en style Perso.</p>`}` : "";
  const rev = icvOnglet === "rev", l = tout.filter(x => ongletIcv(x) === icvOnglet).map(x => rev ? Object.assign(x, { groupe: x.onglet }) : x).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const groupes = rev ? ONGLETS_ICV.map(o => o[0]) : icvOnglet === "rec" ? [...new Set(l.map(x => x.groupe))].sort((a, b) => (a === "Sans catégorie") - (b === "Sans catégorie") || a.localeCompare(b, "fr")) : rayonsDe(icvOnglet === "men");
  corps.innerHTML = groupes.map(g => {
    const s = l.filter(x => x.groupe === g); if (!s.length) return "";
    return `<div class="rayon"><h3 class="icv-t"><span>${esc(rev ? ONGLETS_ICV.find(o => o[0] === g)[1] : icvOnglet === "rec" ? g : libelleRayon(g))}</span>${rev ? "" : `<button type="button" class="btn" data-icv-ok="${esc(g)}">${icone("check")}Valider ${s.length > 1 ? "les " + s.length : ""}</button>`}</h3>
      <div class="icv-g">${s.map(x => `<div class="icv${x.x.main ? " main" : ""}"><button type="button" class="icv-b" data-icv="${esc(x.k)}"><span class="icv-d"><span class="${x.x.main ? "ici" : ""}">${avantIc(x, 30)}</span>${icone("right")}<span class="${x.x.main ? "" : "ici"}">${x.dessin(x.x.vers, 30)}</span></span><span class="nm">${esc(x.nom)}</span></button>${barreIcv(x)}</div>`).join("")}</div></div>`;
  }).join("") || `<div class="cp-fin"><div class="cp-bravo">${icone("check")}</div><h3>Tout est vérifié !</h3></div>`;
  corps.scrollTop = haut;
}
// Un clic : croix = l'ancienne (ou la mienne), drapeau = à revoir, coche = la nouvelle
const barreIcv = x => `<div class="icv-a">${[["non", "x", x.x.main ? "Garder la mienne" : "Garder l'ancienne"], ["rev", "drapeau", x.x.drapeau ? "Enlever le drapeau" : "À revoir"], ["oui", "check", "Prendre la nouvelle"]]
  .map(([a, ic, t]) => `<button type="button" class="${a}${a === "rev" && x.x.drapeau ? " on" : ""}" data-icv-${a}="${esc(x.k)}" aria-label="${t}" title="${t}">${icone(ic)}</button>`).join("")}</div>`;
function drapeauIcv(k) {
  const x = S.ic[k]; if (!x) return majIcv();
  // drapeau: false écrit en toutes lettres : en merge, un champ absent resterait à true sur le serveur
  const poser = v => { if (S.ic[k]) noterIc({ [k]: Object.assign({}, S.ic[k], { drapeau: v }) }); majIcv(); }, v = !x.drapeau;
  fermerIconesIng(); vibrer("pas"); poser(v);
  toast(v ? "À revoir plus tard" : "Drapeau enlevé", () => poser(!v));
}
// Icône d'avant ; choisie à la main : celle d'aujourd'hui, atelier compris
const avantIc = (x, px) => { const p = x.x.main && x.perso && PERSO[x.perso]; return p ? `<img class="px ${p.pixel ? "" : "lisse"}" src="${p.src}" width="${px}" height="${px}" alt="">` : x.dessin(x.x.de, px); };
function validerIcv(g) {
  const l = listeIc().filter(x => ongletIcv(x) === icvOnglet && x.groupe === g); if (!l.length) return;
  const retour = noterIc(Object.fromEntries(l.map(x => [x.k, null])));   // ce qui est affiché reste
  vibrer("coche"); majIcv();
  toast(l.length > 1 ? l.length + " icônes validées" : "1 icône validée", () => { retour(); majIcv(); });
}
function choisirIcv(k, tex) {
  const x = listeIc().find(y => y.k === k); fermerIconesIng(); if (!x) return majIcv();
  const mc = x.mc, atelier = x.perso && PERSO[x.perso];
  const garde = x.x.main ? tex === "avant" : tex === mc;   // déjà celle affichée : rien à changer
  if (!garde) {
    x.poser(tex === "avant" ? x.x.de : tex);
    if (atelier) effacerIcone(x.perso);   // sinon l'icône d'atelier resterait devant
    if (k[0] !== "r") sauverBanque();
  }
  const retour = noterIc({ [k]: null });
  vibrer("coche"); majIcv();
  toast("« " + x.nom + " » vérifiée", () => {
    if (!garde) { const c = ciblesIc().get(k); if (c) c.poser(mc); if (atelier) sauverIcone(x.perso, atelier); if (k[0] !== "r") sauverBanque(); }
    retour(); majIcv();
  });
}
let icvCle = "";
function ouvrirChoixIcv(k) {
  const x = listeIc().find(y => y.k === k); if (!x) return majIcv();
  fermerIconesIng(); icvCle = k; texQ = ""; nommerTextures();
  const p = document.createElement("div"); p.id = "ic-pop"; p.className = "voile centre ic-pop";
  p.innerHTML = `<div class="fiche petite icv-p" role="dialog" aria-label="${esc(x.nom)}"><div class="fi-hd"><h2 class="titre-r" style="flex:1">${esc(x.nom)}</h2><button type="button" class="ib icv-dr${x.x.drapeau ? " on" : ""}" data-icv-rev="${esc(k)}" aria-label="À revoir" title="À revoir">${icone("drapeau")}</button><button type="button" class="ib" data-act="ic-fermer" aria-label="Fermer">${icone("x")}</button></div>
    <div class="icv-2"><button type="button" data-icv-choix="avant">${avantIc(x, 56)}<b>${x.x.main ? "La mienne" : "L'ancienne"}</b></button><button type="button" data-icv-choix="${esc(x.x.vers)}">${x.dessin(x.x.vers, 56)}<b>La nouvelle</b></button></div>
    <span class="lbl">Une autre</span>${htmlChoixTex("icv-choix", "", "")}</div>`;
  document.body.appendChild(p);
}
// Recherche en français : une texture porte aussi le nom de ce qui l'utilise
function nommerTextures() {
  const N = MC.noms = {}, plus = (t, n) => { if (t) N[t] = (N[t] || "") + " " + norm(n); };
  S.banque.forEach(b => { plus(b.mc, b.nom); (b.vars || []).forEach(v => plus(v.mc, ecrit(b, v))); });
  S.recettes.forEach(r => plus(r.mc, r.nom));
}
let icvClic = 0;
function clicIcv(t) {
  // Double-clic : la case suivante a déjà glissé sous la souris, elle serait validée aussi
  if (t.closest && t.closest(".icv-a")) { const n = Date.now(); if (n - icvClic < 250) return true; icvClic = n; }
  const v = (k, f) => { const b = t.closest && t.closest(`[data-${k}]`); if (!b) return false; f(b.getAttribute("data-" + k)); return true; };
  return v("icv-choix", tex => choisirIcv(icvCle, tex)) || v("icv-ok", validerIcv) || v("icv-non", k => choisirIcv(k, "avant")) || v("icv-oui", k => choisirIcv(k, (S.ic[k] || {}).vers)) || v("icv-rev", drapeauIcv) || v("icv-ong", o => { icvOnglet = o; vibrer("pas"); majIcv(); $("#icv-corps").scrollTop = 0; }) || v("icv", ouvrirChoixIcv)
    || v("va-mc", tex => { const l = varsDe(S.bq.detail), i = vaOuverte; if (!l[i]) return; if (tex) l[i].mc = tex; else delete l[i].mc; majEntree(S.bq.detail, { vars: l }); fermerIconesIng(); majBanque(); ouvrirVariete(i); });
}
function ouvrirIconeVar() {
  const cle = S.bq.detail, i = vaOuverte; fermerIconesIng();   // enregistre d'abord la petite fenêtre
  const e = banque().find(x => x.cle === cle), v = e && (e.vars || [])[i]; if (!v) return;
  vaOuverte = i; nommerTextures();
  const p = document.createElement("div"); p.id = "ic-pop"; p.className = "voile ic-pop";
  p.innerHTML = `<div class="fiche" role="dialog" aria-label="Icône"><div class="fi-hd"><h2 class="titre-r" style="flex:1">${esc(ecrit(e, v))}</h2><button class="ib" data-act="ic-fermer" aria-label="Fermer">${icone("x")}</button></div>${htmlChoixTex("va-mc", v.mc, ingImg(e.nom, 24, e.icone, e.mc, e.menage))}</div>`;
  document.body.appendChild(p);
}

/* ---------- Fusionner deux fiches (2.0.2) ----------
   de -> vers. variante = { n, a, t? } : le texte des recettes reste, la fiche devient une variante. null : un seul nom, recettes réécrites. */
function fusionner(de, vers, variante) {
  const tous = banque(), a = tous.find(x => x.cle === de), b = tous.find(x => x.cle === vers); if (!a || !b || a === b) return;
  const sauve = copie(S.banque), avant = [], m = menuEnCours(), ajouts = m && copie(m.ajouts || []), g = debutGeste();
  // Les variantes de la fiche absorbée suivent, avec leur écriture d'origine figée
  const vars = copie(b.vars || []), suivent = (a.vars || []).map(v => Object.assign({}, v, { e: ecrit(a, v) }));
  if (variante) suivent.unshift(Object.assign({ a: 0 }, a.note ? { t: a.note } : {}, a.mc ? { mc: a.mc } : {}, variante, { e: a.court }));
  suivent.forEach(v => { let n = v.n, k = 2; while (vars.some(x => norm(x.n) === norm(v.n))) v.n = n + " " + k++; vars.push(v); });
  vars.forEach(v => { if (v.e && cleBrute(ecrit({ nom: b.court }, { n: v.n })) === cleBrute(v.e)) delete v.e; });   // « poivron » + « rouge » suffit : elle suivra un renommage
  const annulerAst = variante ? () => {} : suivreIngAst(de, b.court);
  if (!variante) {
    const remplace = t => reecrire(t, k => k === de ? b.court : "");
    S.recettes.forEach(r => {
      const ings = (r.ingredients || []).map(remplace);
      if (stable(ings) === stable(r.ingredients || [])) return;
      avant.push({ r, ings: r.ingredients, src: r.ingredientsSource }); r.ingredients = ings; r.ingredientsSource = "app"; ecrireRecette(r);
    });
    if (m && (m.ajouts || []).some(t => cleBrute(t) === de)) { m.ajouts = m.ajouts.map(remplace); ecrireMenu(m); }
  }
  S.banque = S.banque.filter(x => cleStockee(x) !== de); liensC = null;
  const chg = { vars };
  if (a.rec && !b.rec) chg.rec = true;
  if (a.prix && !b.prix) chg.prix = a.prix;
  if (a.note && !b.note && !variante) chg.note = a.note;
  poserEntree(vers, chg); sauverBanque(); g.fin();
  if (S.bq.detail) S.bq.detail = vers;
  vibrer("ajout"); majBanque(); if (!S.bq.ouvert) render();
  toast(`« ${a.court} » ${variante ? "est une variante de" : "fusionné dans"} « ${b.court} »`, () => {
    avant.forEach(x => { const r = recette(x.r.id); if (!r) return; r.ingredients = x.ings; if (x.src) r.ingredientsSource = x.src; else delete r.ingredientsSource; ecrireRecette(r); });
    annulerAst();
    const l = m && actuel(m); if (l && !variante && stable(l.ajouts || []) !== stable(ajouts)) { l.ajouts = ajouts; ecrireMenu(l); }
    S.banque = sauve; sauverBanque(); g.annuler(); if (S.bq.detail) S.bq.detail = de; majBanque(); if (!S.bq.ouvert) render();
  });
}
// Ce qui distingue « épinards frais » de « épinards » : « frais »
function resteNom(nom, base) {
  const mots = new Set(keyOf(base).split(" ")), r = nom.split(" ").filter(w => !mots.has(keyOf(w))).join(" ").trim();
  return r || nom;
}
let fus = null;   // { de, vers, var } pendant le choix
function ouvrirFusion(vers = "") {
  if (!S.bq.detail) return;
  fermerIconesIng();
  fus = { de: S.bq.detail, vers, garder: false };
  const p = document.createElement("div"); p.id = "ic-pop"; p.className = "voile centre ic-pop"; p.innerHTML = `<div class="fiche petite fus" role="dialog" aria-label="Fusionner"></div>`;
  document.body.appendChild(p); majFusion();
}
function majFusion() {
  const box = $("#ic-pop .fus"), tous = banque(), a = tous.find(x => x.cle === fus.de), b = tous.find(x => x.cle === fus.vers); if (!box || !a) return;
  const hd = t => `<div class="fi-hd"><h2 class="titre-r" style="flex:1">${t}</h2><button type="button" class="ib" data-act="ic-fermer" aria-label="Fermer">${icone("x")}</button></div>`;
  if (!b) {
    box.innerHTML = `${hd("Fusionner avec…")}<label class="cherche">${icone("search")}<input id="fus-q" placeholder="Chercher…" autocomplete="off"></label><div class="dest-l" id="fus-l"></div>`;
    return majFusionListe();
  }
  const n = a.recettes.length;
  box.innerHTML = `${hd("Fusionner")}<div class="fus-s">${imgIng(a.nom, 22)}<b>${esc(a.court)}</b>${icone("right")}${imgIng(b.nom, 22)}<b>${esc(b.court)}</b></div>
    <div class="seg"><button type="button" class="${fus.garder ? "" : "on"}" data-act="fus-mode" data-v="">Un seul nom</button><button type="button" class="${fus.garder ? "on" : ""}" data-act="fus-mode" data-v="1">Variante</button></div>
    ${fus.garder ? `<input class="saisie" id="fus-n" aria-label="Nom de la variante" autocomplete="off" value="${esc(resteNom(a.court, b.court))}">` : ""}
    <p class="sub">${fus.garder ? `« ${esc(a.court)} » reste écrit dans les recettes, sur la fiche « ${esc(b.court)} ».` : n ? `${n} recette${n > 1 ? "s" : ""} : « ${esc(a.court)} » devient « ${esc(b.court)} ».` : `« ${esc(a.court)} » disparaît de la banque.`}</p>
    <div class="pied2"><button type="button" class="btn" data-act="ic-fermer">Annuler</button><button type="button" class="btn pri" data-act="fus-ok">Fusionner</button></div>`;
}
function majFusionListe() {
  const l = $("#fus-l"), tous = banque(), a = tous.find(x => x.cle === fus.de), q = norm(($("#fus-q") || {}).value || ""); if (!l || !a) return;
  const mots = a.cle.split(" ").filter(w => w.length > 2), note = x => x.cle.split(" ").filter(w => mots.includes(w)).length;   // les noms proches d'abord
  l.innerHTML = tous.filter(x => x !== a && x.menage === a.menage && (!q || correspond(x, q))).sort((x, y) => note(y) - note(x) || parNom(x, y)).slice(0, 60)
    .map(x => `<button type="button" class="ld-o" data-fus="${esc(x.cle)}">${ingImg(x.nom, 20, x.icone, x.mc, x.menage)}${esc(x.court)}</button>`).join("") || `<p class="sub">Rien ne correspond.</p>`;
}

/* ---------- Choisir une destination (rayon, sous-catégorie) : petite fenêtre par-dessus ---------- */
let destSuite = null;
function choisirDest(titre, choix, suite) {
  fermerIconesIng(); destSuite = suite;
  const p = document.createElement("div"); p.id = "ic-pop"; p.className = "voile centre ic-pop";
  p.innerHTML = `<div class="fiche petite" role="dialog" aria-label="${esc(titre)}"><div class="fi-hd"><h2 class="titre-r" style="flex:1">${esc(titre)}</h2><button type="button" class="ib" data-act="ic-fermer" aria-label="Fermer">${icone("x")}</button></div>
    <div class="dest-l">${choix.map(([v, t, d]) => `<button type="button" class="ld-o ${d ? "sous" : ""}" data-dest="${esc(v)}">${esc(t)}</button>`).join("")}</div></div>`;
  document.body.appendChild(p);
}
// Ranger en lot
function rangerLot() {
  const s = S.bq.sel, men = S.bq.onglet === "menage"; if (!s || !s.size) return;
  const choix = listeRayons(men).flatMap(r => [[r.id + "|", r.nom], ...r.sous.map(x => [r.id + "|" + x.id, x.nom, 1])]);
  choisirDest(`Ranger ${s.size} article${s.size > 1 ? "s" : ""}`, choix, v => {
    const [rayon, sous] = v.split("|"), sauve = copie(S.banque), n = s.size;
    s.forEach(cle => poserEntree(cle, { rayon, sous })); sauverBanque();
    S.bq.sel = null; vibrer("ajout"); majBanque();
    toast(`${n} article${n > 1 ? "s" : ""} dans « ${sous ? sousDe(rayon).find(x => x.id === sous).nom : libelleRayon(rayon)} »`, () => { S.banque = sauve; sauverBanque(); majBanque(); });
  });
}

/* ---------- Rayons et sous-catégories (2.0.2) : banque › Rayons, ou Réglages › Rayons ---------- */
let rayDepuis = false, rayMen = false;
const idNeuf = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function sauverRayons(c) { S.prefs.rayons = c; sauverPrefs(); if (S.bq.ouvert) majBanque(); else render(); }
// Travaille sur une copie : f(conf) la modifie
function changerRayons(f) { const c = copie(rayonsConf()), r = f(c); sauverRayons(c); return r; }
const dansConf = (c, id) => [...c.ing, ...c.men].find(r => r.id === id);
const nomNet = t => t.trim().replace(/\s+/g, " ");
function creerRayon(menage, nom) {
  const deja = listeRayons(menage).find(r => norm(r.nom) === norm(nom)); if (deja) return deja.id;
  const id = idNeuf("r-"); changerRayons(c => c[menage ? "men" : "ing"].push({ id, nom: nomNet(nom), sous: [] })); return id;
}
function creerSous(rayon, nom) {
  const deja = sousDe(rayon).find(s => norm(s.nom) === norm(nom)); if (deja) return deja.id;
  const id = idNeuf("s-"); changerRayons(c => dansConf(c, rayon).sous.push({ id, nom: nomNet(nom) })); return id;
}
const ficheRay = (label, corps) => { $("#modal").innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche ray" role="dialog" aria-label="${esc(label)}">${corps}</div></div>`; };
// Ordre relu à la fin du glissé (le doigt peut se lever hors de la liste)
function trierRay(f) {
  const l = $("#ray-l"); if (!l) return;
  rendreTriable(l, ".oc", $("#modal .fiche"));
  l.addEventListener("pointerdown", e => { if (e.target.closest(".poignee")) document.addEventListener("pointerup", () => {
    const ids = [...l.querySelectorAll(".oc")].map(x => x.dataset.id); vibrer("pas"); changerRayons(c => f(c, (a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)));
  }, { once: true }); });
}
function ouvrirRayons() {
  const pg = `<span class="poignee" aria-label="Déplacer">${icone("grip")}</span>`;
  ficheRay("Rayons", `${rayDepuis ? `<button class="retour" data-act="reglages">‹ Réglages</button>` : ""}<div class="fi-hd"><h2 class="titre-r" style="flex:1">Rayons</h2>${rayDepuis ? "" : `<button class="ib" data-act="fermer" aria-label="Fermer">${icone("x")}</button>`}</div>
    <div class="seg bq-seg"><button class="${rayMen ? "" : "on"}" data-act="ray-type" data-v="">Ingrédients</button><button class="${rayMen ? "on" : ""}" data-act="ray-type" data-v="1">Produits ménagers</button></div>
    <div class="oc-l" id="ray-l">${listeRayons(rayMen).map(r => `<div class="oc" data-id="${esc(r.id)}">${pg}<button type="button" class="ray-b" data-ray="${esc(r.id)}"><span>${esc(r.nom)}</span>${r.sous.length ? `<small>${r.sous.length}</small>` : ""}${icone("right")}</button></div>`).join("")}</div>
    <div class="lv-aj"><input class="saisie" id="ray-neuf" placeholder="Nouveau rayon" aria-label="Nouveau rayon" autocomplete="off" enterkeyhint="done"><button class="btn pri" data-act="ray-plus">${icone("plus")}Ajouter</button></div>`);
  trierRay((c, tri) => c[rayMen ? "men" : "ing"].sort(tri));
}
function ouvrirRayon(id) {
  const r = rayonDe(id); if (!r) return ouvrirRayons();
  ficheRay(r.nom, `<button class="retour" data-act="ray-liste">‹ Rayons</button>
    <div class="lv-hd"><input class="saisie" id="ray-nom" data-id="${esc(id)}" value="${esc(r.nom)}" aria-label="Nom du rayon" autocomplete="off" enterkeyhint="done"><button class="ib" data-ray-x="${esc(id)}" aria-label="Supprimer le rayon">${icone("trash")}</button></div>
    <div class="champ"><span class="lbl">Sous-catégories</span>${r.sous.length ? `<div class="oc-l" id="ray-l">${r.sous.map(s => `<div class="oc ac-s" data-id="${esc(s.id)}"><span class="poignee" aria-label="Déplacer">${icone("grip")}</span><input value="${esc(s.nom)}" aria-label="Nom" enterkeyhint="done"><button type="button" class="ib" data-sous-x="${esc(s.id)}" aria-label="Supprimer">${icone("x")}</button></div>`).join("")}</div>` : ""}</div>
    <div class="lv-aj"><input class="saisie" id="sous-neuf" data-id="${esc(id)}" placeholder="Nouvelle sous-catégorie" aria-label="Nouvelle sous-catégorie" autocomplete="off" enterkeyhint="done"><button class="btn pri" data-act="ray-sous-plus">${icone("plus")}Ajouter</button></div>`);
  trierRay((c, tri) => dansConf(c, id).sous.sort(tri));
}
function ajouterRay(sous) {
  const c = $(sous ? "#sous-neuf" : "#ray-neuf"), v = c.value.trim(), id = c.dataset.id; if (!v) return c.focus();
  if ((sous ? sousDe(id) : listeRayons(rayMen)).some(x => norm(x.nom) === norm(v))) return toast("Ce nom existe déjà");
  if (sous) creerSous(id, v); else creerRayon(rayMen, v);
  vibrer("ajout"); sansAnim(() => sous ? ouvrirRayon(id) : ouvrirRayons()); $(sous ? "#sous-neuf" : "#ray-neuf").focus();
}
// Enregistré pendant la frappe : le Retour d'Android ferme sans prévenir la case. dit = avertir si le nom est pris
let rayTimer = 0;
function renommerRay(champ, dit) {
  const oc = champ.closest(".ac-s"), rayon = oc ? $("#ray-nom").dataset.id : champ.dataset.id, id = oc ? oc.dataset.id : rayon, nom = nomNet(champ.value);
  const freres = oc ? sousDe(rayon) : listeRayons(listeRayons(true).some(r => r.id === id)), x = freres.find(y => y.id === id); if (!x) return;
  const pris = freres.some(y => y.id !== id && norm(y.nom) === norm(nom));
  if (nom && !pris && nom !== x.nom) changerRayons(c => { const r = dansConf(c, rayon); (oc ? r.sous.find(s => s.id === id) : r).nom = nom; });
  else if (dit && (pris || !nom)) { if (pris) toast("Ce nom existe déjà"); champ.value = x.nom; }
}
function supprimerRay(id, sous) {
  const rayon = sous ? $("#ray-nom").dataset.id : id, men = listeRayons(true).some(r => r.id === rayon), avant = S.prefs.rayons || null;
  if (!sous && listeRayons(men).length < 2) return toast("Il faut garder un rayon");
  const n = banque().filter(e => sous ? e.sous === id : e.rayon === id).length, nom = sous ? sousDe(rayon).find(s => s.id === id).nom : libelleRayon(id);
  const redessine = () => { if ($("#modal .ray")) sansAnim(() => sous ? ouvrirRayon(rayon) : ouvrirRayons()); };
  const faire = vers => {
    clearTimeout(rayTimer);
    changerRayons(c => {
      if (sous) { const r = dansConf(c, rayon); r.sous = r.sous.filter(s => s.id !== id); }
      else { const k = men ? "men" : "ing"; c[k] = c[k].filter(r => r.id !== id); }
      (c.renvois ||= []).push({ de: id, vers });
    });
    vibrer("retire"); redessine();
    toast(`« ${nom} » supprimé`, () => { sauverRayons(avant); redessine(); });
  };
  const autres = sous ? [["", "Sans sous-catégorie"], ...sousDe(rayon).filter(s => s.id !== id).map(s => [s.id, s.nom])] : listeRayons(men).filter(r => r.id !== id).map(r => [r.id, r.nom]);
  // vide : le renvoi sert quand même (rayon deviné d'un futur ingrédient)
  if (!n) return faire(sous ? "" : autres.some(a => a[0] === "epicerie") ? "epicerie" : autres[0][0]);
  choisirDest(`Où ranger ${n > 1 ? "les " + n + " articles" : "l'article"} ?`, autres, faire);
}
document.addEventListener("input", e => {
  const x = e.target;
  if (x.id === "fus-q") majFusionListe();
  if (x.id === "ray-nom" || (x.closest && x.closest(".ac-s"))) { clearTimeout(rayTimer); rayTimer = setTimeout(() => renommerRay(x), 400); }
});
document.addEventListener("change", e => { const x = e.target; if ((x.id === "ray-nom" || (x.closest && x.closest(".ac-s"))) && x.isConnected) { clearTimeout(rayTimer); renommerRay(x, true); } });
document.addEventListener("keydown", e => {
  if (e.key !== "Enter") return;
  if (e.target.id === "ray-neuf") ajouterRay(false); else if (e.target.id === "sous-neuf") ajouterRay(true);
  else if (e.target.id === "fus-n") validerFusion();
  else if (e.target.id === "ray-nom" || (e.target.closest && e.target.closest(".ac-s"))) e.target.blur();
});
function validerFusion() {
  const { de, vers, garder } = fus, n = garder ? $("#fus-n").value.trim() : ""; if (garder && !n) return $("#fus-n").focus();
  fermerIconesIng(); fusionner(de, vers, garder ? { n } : null);
}
// true si le clic a été traité
function clicBanque(t) {
  const v = (attr, f) => { const el = t.closest(`[data-${attr}]`); if (!el) return false; f(el.getAttribute("data-" + attr), el); return true; };
  const act = t.closest("[data-act^='ray-'], [data-act^='fus-'], [data-act^='bqs-']");
  if (act) {
    const val = act.dataset.v;
    ({ "ray-ouvrir": () => { rayDepuis = false; rayMen = S.bq.onglet === "menage"; ouvrirRayons(); }, "ray-type": () => { rayMen = !!val; vibrer("pas"); sansAnim(ouvrirRayons); }, "ray-liste": () => sansAnim(ouvrirRayons),
      "ray-plus": () => ajouterRay(false), "ray-sous-plus": () => ajouterRay(true),
      "fus-ouvrir": () => { $("#menu3").hidden = true; ouvrirFusion(); }, "fus-mode": () => { fus.garder = !!val; vibrer("pas"); majFusion(); }, "fus-ok": validerFusion,
      "bqs-choisir": () => { S.bq.sel = S.bq.sel ? null : new Set(); vibrer("pas"); majBanque(); }, "bqs-fin": () => { S.bq.sel = null; majBanque(); }, "bqs-ranger": rangerLot })[act.dataset.act]();
    return true;
  }
  return v("ray", id => sansAnim(() => ouvrirRayon(id)))
    || v("ray-x", id => supprimerRay(id, false))
    || v("sous-x", id => supprimerRay(id, true))
    || v("dest", id => { const f = destSuite; destSuite = null; fermerIconesIng(); if (f) f(id); })
    || v("fus", cle => { fus.vers = cle; fus.garder = cle.split(" ").every(w => fus.de.split(" ").includes(w)) && fus.de !== cle; majFusion(); })
    || v("va-rec", n => { S.bq.fvar = S.bq.fvar === n ? "" : n; vibrer("pas"); majBanque(); })
    || v("va-lier", de => { const vers = S.bq.detail, a = banque().find(x => x.cle === de), b = banque().find(x => x.cle === vers); popGarder = null; fermerIconesIng(); if (a && b) fusionner(de, vers, { n: resteNom(a.court, b.court) }); })
    || v("bq-sel", cle => { const s = S.bq.sel; if (!s) return; s.has(cle) ? s.delete(cle) : s.add(cle); vibrer(s.has(cle) ? "coche" : "decoche"); majBanque(); });
}

// Choix de l'icône : petite fenêtre par-dessus la fiche ; choisir la referme
function ouvrirIconesIng() {
  const e = banque().find(x => x.cle === S.bq.detail); if (!e) return;
  fermerIconesIng();
  // Style Minecraft : textures importées (champ « mc », indépendant de l'icône Foodix)
  nommerTextures();
  const icones = brut(() => mcActif() ? htmlChoixTex("bq-mc", e.mc, ingImg(e.court, 24, e.icone, "", e.menage))
    : `<div class="bq-icones"><button type="button" class="bq-ic auto ${e.icone ? "" : "on"}" data-bq-icone="" aria-label="Automatique">${ingImg(e.court, 24)}<small>Auto</small></button>`
      + Object.keys(ICONES).map(k => `<button type="button" class="bq-ic ${e.icone === k ? "on" : ""}" data-bq-icone="${k}" aria-label="${ICONES[k]}">${ingImg(e.court, 24, k)}</button>`).join("") + `</div>`);
  const p = document.createElement("div");
  p.id = "ic-pop"; p.className = "voile ic-pop";
  p.innerHTML = `<div class="fiche" role="dialog" aria-label="Icône"><div class="fi-hd"><h2 class="titre-r" style="flex:1">Icône</h2><button class="btn" data-act="ing-atelier">${icone("sliders")}Atelier</button><button class="ib" data-act="ic-fermer" aria-label="Fermer">${icone("x")}</button></div>${icones}</div>`;
  document.body.appendChild(p);
}
function fermerIconesIng() {
  const p = $("#ic-pop"), garder = popGarder; popGarder = null;
  if (p && garder) garder();   // avant d'enlever la fenêtre : on y lit les cases
  if (p) p.remove();
  if (p && garder && S.bq.detail) majBanque();
}

// « + » de la banque (hors Parcourir) : petite fenêtre Nom / Type / Rayon (rayon vide = deviné d'après le nom)
let bqa = null;
function ouvrirAjoutBanque() {
  bqa = { menage: S.bq.onglet === "menage", rayon: "" };
  $("#modal").innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche" role="dialog" aria-label="Nouvel article">
    <div class="fi-hd"><h2 class="titre-r" style="flex:1">Nouvel article</h2><button class="ib" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    <div class="champ"><label for="bqa-nom">Nom</label><input class="saisie" id="bqa-nom" value="${esc(($("#q-bq") || {}).value || "")}" autocomplete="off" enterkeyhint="done"></div>
    <div id="bqa-corps" style="display:flex;flex-direction:column;gap:12px"></div>
    <div class="pied2"><button class="btn" data-act="fermer">Annuler</button><button class="btn pri" data-act="bqa-ok">${icone("plus")}Ajouter</button></div></div></div>`;
  majAjoutBanque();
  const c = $("#bqa-nom"); c.focus(); c.setSelectionRange(c.value.length, c.value.length);
}
function majAjoutBanque() {
  $("#bqa-corps").innerHTML = `<div class="seg bq-seg"><button class="${bqa.menage ? "" : "on"}" data-act="bqa-type" data-v="">Ingrédient</button><button class="${bqa.menage ? "on" : ""}" data-act="bqa-type" data-v="1">Produit ménager</button></div>
    <div class="champ"><span class="lbl">Rayon</span><div class="pastilles"><button type="button" class="chip ${bqa.rayon ? "" : "on"}" data-act="bqa-rayon" data-v="">Auto</button>${rayonsDe(bqa.menage).map(r => `<button type="button" class="chip ${r === bqa.rayon ? "on" : ""}" data-act="bqa-rayon" data-v="${r}">${esc(libelleRayon(r))}</button>`).join("")}</div></div>`;
}
function validerAjoutBanque() {
  const v = $("#bqa-nom").value.trim();
  if (!v) return $("#bqa-nom").focus();
  const ex = banque().find(e => e.cle === cleBanque(v));
  fermer();
  if (ex) { S.bq.onglet = ex.menage ? "menage" : "ing"; return ouvrirFicheBanque(ex.cle), toast("Déjà dans la banque"); }
  const g = debutGeste(), e = ajouterBanque(v, bqa.menage, bqa.rayon); g.fin();
  S.bq.onglet = e.menage ? "menage" : "ing";
  const q = $("#q-bq"); if (q) q.value = "";
  majBanque(); vibrer("ajout");
  toast("Ajouté dans « " + libelleRayon(e.rayon) + " »");
}
// Appui long sur un article de la banque : il va dans la liste de courses en cours
// (déjà dans la liste : l'appui long l'en retire, avec « Annuler »)
function commanderBanque(el) {
  const e = banque().find(x => x.cle === el.dataset.bqOuvrir); if (e) basculerListe(e);
}
function basculerListe(e) {
  const m = listeEnCours(); m.ajouts = m.ajouts || [];
  const i = m.ajouts.findIndex(a => cleBanque(a) === e.cle);
  if (i >= 0) {
    const a = m.ajouts.splice(i, 1)[0]; ecrireMenu(m); majBanque(); vibrer("decoche");
    return toast("« " + e.court + " » retiré de la liste", () => { const l = listeEnCours(); (l.ajouts = l.ajouts || []).push(a); ecrireMenu(l); majBanque(); });
  }
  ajouterALaListe(e.nom, e.menage); majBanque(); vibrer("ajout");
  toast("« " + e.court + " » dans la liste", () => { const l = listeEnCours(), j = l.ajouts.findIndex(a => cleBanque(a) === e.cle); if (j >= 0) { l.ajouts.splice(j, 1); ecrireMenu(l); } majBanque(); });
}

// Parcourir : « + » (ou Entrée) ajoute ce qui est tapé, sauf si l'article existe déjà : on le montre alors
function ajouterDepuisBanque() {
  if (!S.bq.choisir) return ouvrirAjoutBanque();
  const champ = $("#q-bq"), v = champ.value.trim();
  if (!v) return champ.focus();
  const ex = banque().find(e => e.cle === cleBanque(v));
  if (ex && S.bq.choisir) { ajouterALaListe(ex.nom, ex.menage); champ.value = ""; majBanque(); return toast("« " + ex.court + " » est dans la liste"); }
  if (ex) {
    S.bq.onglet = ex.menage ? "menage" : "ing"; champ.value = ex.court;
    majBanque(); return toast("Déjà dans la banque");
  }
  const g = debutGeste(), e = ajouterBanque(v, S.bq.onglet === "menage"); g.fin();
  if (S.bq.choisir) ajouterALaListe(e.nom, e.menage);
  champ.value = ""; ouvrirFicheBanque(e.cle);
  toast((S.bq.choisir ? "Ajouté à la liste et dans « " : "Ajouté dans « ") + libelleRayon(e.rayon) + " »");
}
// Mode « Parcourir » : toucher un article l'ajoute à la liste en cours, retoucher l'enlève
function basculerPick(cle) {
  const e = banque().find(x => x.cle === cle); if (!e) return;
  const m = listeEnCours(), i = m.ajouts.findIndex(a => cleBanque(a) === cle);
  if (i >= 0) { m.ajouts.splice(i, 1); ecrireMenu(m); } else ajouterALaListe(e.nom, e.menage);
  vibrer(i >= 0 ? "decoche" : "ajout");
  majBanque();
}

/* ---------- 5. Écran Recettes ---------- */

// Les recettes qui passent la recherche et les filtres (plusieurs valeurs d'une famille : l'une OU l'autre ; familles entre elles : ET)
const saisonFiltre = r => /^ete$/.test(norm(r.saison)) ? "Été" : /^hiver$/.test(norm(r.saison)) ? "Hiver" : !r.saison || /^(aucune|annuel)$/.test(norm(r.saison)) ? "Toute l'année" : r.saison;
const FAMILLES_F = [
  ["cats", "Catégorie", "neutre", r => r.categorie || "Sans catégorie"],
  ["saisons", "Saison", "ambre", saisonFiltre],
  ["origines", "Origine", "bleu", r => r.origine],
  ["preps", "Préparation", "prune", r => r.preparation],
  ["prix", "Prix", "accent", r => r.prix],
  ["temps", "Temps", "accent", r => r.temps],
  ["diff", "Difficulté", "accent", r => r.difficulte],
];
const NIV_F = { prix: "prix", temps: "temps", diff: "difficulte" };
const nbFiltres = () => FAMILLES_F.reduce((n, [k]) => n + (S.f[k] || []).length, 0);
function filtrees() {
  const f = S.f, q = norm(f.q);
  return courantes().filter(r =>
    (!q || norm([r.nom, r.famille, r.origine, ingsSeuls(r).join(" ")].join(" ")).includes(q)) &&
    FAMILLES_F.every(([k, , , val]) => !(f[k] || []).length || f[k].includes(val(r))) &&
    (!f.fav || r.favori) && (!f.vege || r.vege) && (!f.saison || deSaison(r)) &&
    (!f.avance || r.prep) && (!f.invites || r.date)
  ).sort(parNom);
}

function renderRecettes() {
  if (estPC()) return S.pret && renderPC();
  if (S.sect) return renderSect();
  if (!S.recettes.length) {
    $("#main").innerHTML = `<div class="vide">Aucune recette pour l’instant.<div class="pied2" style="justify-content:center;margin-top:14px">
      <button class="btn" data-act="reglages">Importer un fichier Excel</button><button class="btn pri" data-act="nouvelle">${icone("plus")}Ajouter</button></div>
      <div style="margin-top:10px"><button class="btn" data-act="banque">${icone("carrot")}Banque d'ingrédients</button></div></div>`;
    return;
  }
  const f = S.f, nf = nbFiltres();
  // Rangée sans défilement : tri, entonnoir des filtres, puis les 5 étiquettes en icônes (appui long = leur nom)
  const ico = (k, ic, nom) => `<button class="chip ico ${f[k] ? "on" : ""}" data-bascule="${k}" data-nom="${nom}" data-teinte="${k}" aria-label="${nom}" aria-pressed="${!!f[k]}">${icone(ic)}</button>`;
  const cherche = `<label class="cherche">${icone("search")}<input id="q" type="search" placeholder="Chercher…" value="${esc(f.q)}" autocomplete="off" enterkeyhint="search">
      ${f.q ? `<button data-act="effacer-q" aria-label="Effacer">${icone("x")}</button>` : ""}</label>`;
  const barre = `<div class="barre-r">
      <button class="chip ico loupe" data-act="chercher-r" aria-label="Chercher">${icone("search")}</button><button class="chip tri ${S.tri !== "categorie" ? "change" : ""}" data-act="trier" aria-label="Trier">${icone(TRIS[S.tri][1])}<b>${TRIS[S.tri][0]}</b>${S.tri !== "categorie" ? `<span class="tri-x" data-act="tri-reset" aria-label="Revenir au tri par catégorie">${icone("x")}</span>` : ""}</button>
      <button class="chip ico entonnoir ${nf ? "on" : ""}" data-act="filtres" aria-label="Filtres">${icone("entonnoir")}${nf ? `<b>${nf}</b>` : ""}</button>
      <span class="barre-sep"></span>
      ${ico("fav", "star", "Favoris")}${ico("vege", "leaf", "Végé")}${ico("saison", "sun", "De saison")}${ico("avance", "box", "Lunchbox")}${ico("invites", "glass", "Invités")}</div>`;
  $("#main").innerHTML = `<div class="srow">${cherche}<button class="fab" data-act="nouvelle" id="fab-r" aria-label="Ajouter une recette">${icone("plus")}</button></div>
    <div class="rec-fixe">${barre}<div class="cats" id="cats" role="group" aria-label="Catégories"></div></div>
    <div id="liste"></div>`;
  majListe();
}
// ---------- Tri, regroupement des variantes, catégories repliées (gardés sur l'appareil) ----------
const TRIS = { categorie: ["Catégorie", "rows"], nom: ["Nom", "grid"], recentes: ["Récentes", "history"], temps: ["Temps", "clock"], maitrise: ["Maîtrise", "check"] };
S.tri = TRIS[lireLocal("fx-tri", "categorie")] ? lireLocal("fx-tri", "categorie") : "categorie";
S.regroupe = lireLocal("fx-regroupe", "1") === "1";
function choisirTri(v) {
  S.tri = TRIS[v] ? v : "categorie"; ecrireLocal("fx-tri", S.tri); S.catOng = ""; vibrer("pas"); fermerTri(); renderRecettes(); hautListe();
}
function fermerTri() { const m = $("#menu-tri"); if (m) m.remove(); }
function ouvrirTri(btn) {
  if ($("#menu-tri")) return fermerTri();
  const b = btn.getBoundingClientRect(), m = document.createElement("div");
  m.id = "menu-tri"; m.className = "menu-tri";
  m.innerHTML = `<div class="mt-t">Trier par</div>${Object.entries(TRIS).map(([k, [nom, ic]]) => `<button class="${S.tri === k ? "on" : ""}" data-act="tri" data-v="${k}">${icone(ic)}${nom}</button>`).join("")}
    <button class="mt-sw ${S.regroupe ? "on" : ""}" data-act="regroupe">${icone("branche")}Regrouper les variantes<i></i></button>`;
  m.style.left = Math.max(8, b.left) + "px"; m.style.top = (b.bottom + 6) + "px";
  document.body.appendChild(m); vibrer("pas");
}
// ---------- Téléphone : filtres + onglets de catégories qui restent en haut (maquette C) ----------
// Tri par catégorie : l'onglet suit le défilement et y emmène. Autre tri : il filtre (S.catOng, "" = Tout).
S.catOng = "";
const VUES_LISTE = ["lignes", "blocs", "deux"];
const vueListe = () => { const v = lireLocal("fx-liste", "lignes"); return VUES_LISTE.includes(v) ? v : "lignes"; };
const recCollee = () => { const x = $(".rec-fixe"); return !!x && x.classList.contains("colle"); };
// Après un filtre ou un tri : retour au début de la liste, sans redescendre l'en-tête
function hautListe() {
  if (!recCollee()) return;
  window.scrollTo(0, $("#liste").getBoundingClientRect().top + scrollY - $(".rec-fixe").offsetHeight); suivreCat(true);
}
function majCats(cats, filtre) {
  const c = $("#cats"); if (!c) return;
  const l = filtre ? ["", ...cats] : cats;
  c.hidden = cats.length < 2 && !S.catOng;
  c.innerHTML = l.map(x => `<button data-cat-r="${esc(x)}" class="${filtre && x === S.catOng ? "on" : ""}">${x ? esc(x.replace(/\s*\(.*\)$/, "")) : "Tout"}</button>`).join("");
  suivreCat(true);
}
function suivreCat(direct) {
  const fixe = $(".rec-fixe"), c = $("#cats"); if (!fixe) return;
  let bouge = false;
  fixe.classList.toggle("colle", scrollY > 0 && fixe.getBoundingClientRect().top <= (parseFloat(getComputedStyle(fixe).top) || 0) + .5);
  if (S.tri === "categorie") {
    const bas = fixe.getBoundingClientRect().bottom + 5;
    let v = null;
    for (const s of document.querySelectorAll("#liste .sec-r")) if (v === null || s.firstElementChild.getBoundingClientRect().bottom <= bas) v = s.dataset.catS; else break;
    c.querySelectorAll("button").forEach(b => { const on = b.dataset.catR === v; if (on !== b.classList.contains("on")) { b.classList.toggle("on", on); bouge = true; } });
  }
  const on = c.querySelector(".on");
  if (on && (direct || bouge)) c.scrollTo({ left: on.offsetLeft - (c.clientWidth - on.offsetWidth) / 2, behavior: direct || !animOK() ? "auto" : "smooth" });
}
addEventListener("scroll", () => suivreCat(), { passive: true });
function allerCat(v) {
  vibrer("pas");
  if (S.tri !== "categorie") { S.catOng = v; majListe(); return hautListe(); }
  const s = [...document.querySelectorAll("#liste .sec-r")].find(x => x.dataset.catS === v); if (!s) return;
  window.scrollTo({ top: s.firstElementChild.getBoundingClientRect().bottom + scrollY - $(".rec-fixe").offsetHeight, behavior: animOK() ? "smooth" : "auto" });
}
// Ordre des catégories : réglable (Réglages), sinon Principal seul, Plat complet, Accompagnement, Mezzé / Apéro, les autres, les bases
const ORDRE_CATS = ["Principal seul", "Plat complet", "Accompagnement", "Mezzé / Apéro"];
function ordreCategories() {
  const presentes = [...new Set(S.recettes.map(r => r.categorie || "Sans catégorie"))];
  const base = (S.prefs.ordreCats && S.prefs.ordreCats.length ? S.prefs.ordreCats : ORDRE_CATS);
  const reste = presentes.filter(c => !base.includes(c)).sort((a, b) => (/^bases?\b/.test(norm(a)) - /^bases?\b/.test(norm(b))) || a.localeCompare(b, "fr"));
  return [...base.filter(c => presentes.includes(c)), ...reste];
}
// Réglages › Ordre des catégories : on glisse les lignes
function ouvrirOrdreCats() {
  const l = ordreCategories().filter(c => !sectionDe({ categorie: c }));
  $("#modal").innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche" role="dialog" aria-label="Ordre des catégories">
    <button class="retour" data-act="reglages">‹ Réglages</button>
    <h2 class="titre-r">Ordre des catégories</h2>
    <p class="sub">Glisse les catégories pour changer l'ordre de la liste des recettes.</p>
    <div class="oc-l" id="oc-l">${l.map(c => `<div class="oc" data-cat-o="${esc(c)}"><span class="poignee" aria-label="Déplacer">${icone("grip")}</span><span>${esc(c)}</span></div>`).join("")}</div>
    <button class="btn" data-act="ordre-defaut" style="align-self:flex-start">${icone("refresh")}Remettre l'ordre par défaut</button>
  </div></div>`;
  rendreTriable($("#oc-l"), ".oc", $("#modal .fiche"));
  $("#oc-l").addEventListener("pointerup", () => setTimeout(() => {
    S.prefs.ordreCats = [...document.querySelectorAll("#oc-l .oc")].map(x => x.dataset.catO); sauverPrefs(); vibrer("pas");
  }, 30));
}

// Redessine seulement la liste (pendant la frappe dans la recherche)
// Une famille = une seule ligne (« Burger · Bœuf, Végé, Poulet »), sur la 1re variante qui passe les filtres.
// Les bases (sous-recettes) sont rangées à part, en bas.
function majListe() {
  if (estPC()) return S.sect === "astuces" ? majSect() : listePC();
  if (S.sect) return majSect();
  const l0 = filtrees(), familleDe = r => famToutes(r).filter(x => !sectionDe(x));   // une variante d'une autre section ne se montre pas ici
  const vues = new Set(), l = S.regroupe ? l0.filter(r => { const k = cleFamille(r); if (vues.has(k)) return false; vues.add(k); return true; }) : l0;
  const nomDe = r => { const fam = S.regroupe ? familleDe(r) : [r]; return fam.length > 1 ? r.famille : r.nom; };
  const icones = r => { const fam = S.regroupe ? familleDe(r) : [r];
    return `${fam.some(x => x.favori) ? icone("star", "fav") : ""}${fam.some(x => x.vege) ? icone("leaf", "acc") : ""}${fam.some(x => x.prep) ? icone("box", "lb") : ""}${fam.some(x => x.date) ? icone("glass", "inv") : ""}`; };
  const attrs = r => { const fam = S.regroupe ? familleDe(r) : [r];
    return fam.length > 1 ? `data-famille="${esc(cleFamille(r))}" data-fiche="${esc(r.id)}"` : `data-fiche="${esc(r.id)}"`; };
  const ligne = r => {
    const fam = S.regroupe ? familleDe(r) : [r];
    return `<button class="ligne" ${attrs(r)} data-k="${esc(S.regroupe ? cleFamille(r) : r.id)}">${dishImg(r, 28)}
      <span class="nm ${fam.length > 1 ? "fam" : ""}"><span class="n1">${esc(nomDe(r))}</span>${fam.length > 1 ? `<small>${fam.map(x => esc(x.variante || x.nom)).join(" · ")}</small>` : ""}</span>
      <span class="ri">${fam.length > 1 ? `<span class="t acc nbv">${fam.length} variantes</span>` : ""}${estBase(r) ? `<span class="t fav">Base</span>` : ""}${estAssemble(r) ? `<span class="t acc">Assemblé</span>` : ""}${icones(r)}</span></button>`;
  };
  const bloc = a => `<div class="grp-l">${a.map(ligne).join("")}</div>`;
  const catDe = r => r.categorie || "Sans catégorie", presentes = new Set(l.map(catDe)), cats = ordreCategories().filter(c => presentes.has(c));
  if (S.catOng && !presentes.has(S.catOng)) S.catOng = "";
  // tri
  const nv = (r, k) => r[k] || 99;
  const tri = { nom: (a, b) => nomDe(a).localeCompare(nomDe(b), "fr"), recentes: (a, b) => (b.maj || 0) - (a.maj || 0) || parNom(a, b),
    temps: (a, b) => nv(a, "temps") - nv(b, "temps") || parNom(a, b), maitrise: (a, b) => (b.maitrise || 0) - (a.maitrise || 0) || parNom(a, b) }[S.tri];
  let html;
  if (!l.length) html = S.f.q.trim() ? `<div class="vide">Aucune recette « ${esc(S.f.q.trim())} ».<button class="btn pri cree-q" data-act="nouvelle-q">${icone("plus")}Créer la recette « ${esc(S.f.q.trim().replace(/^./, c => c.toUpperCase()))} »</button></div>`
    : `<div class="vide">Aucune recette ne correspond.</div>`;
  else if (S.tri === "categorie") {
    html = cats.map(c => {
      const g = l.filter(r => catDe(r) === c).sort((a, b) => nomDe(a).localeCompare(nomDe(b), "fr"));
      return `<section class="sec-r" data-cat-s="${esc(c)}"><h2>${esc(c)}</h2>${bloc(g)}</section>`;
    }).join("");
  } else {
    const lc = S.catOng ? l.filter(r => catDe(r) === S.catOng) : l;
    const plats = lc.filter(r => !estBase(r)).sort(tri), bases = lc.filter(estBase).sort(tri);
    html = (plats.length ? bloc(plats) : "") + (bases.length ? `<div class="sec-t"><h3>Bases (sous-recettes)</h3></div>` + bloc(bases) : "");
  }
  // Recherche depuis Plats : ce qui porte ce nom dans les autres sections (sinon on recrée un dessert qu'on a déjà)
  const qa = norm(S.f.q.trim()), autres = qa ? S.recettes.filter(r => sectionDe(r) && norm(r.nom).includes(qa)).sort(parNom) : [];
  if (autres.length) html = (l.length ? html : "") + `<div class="sec-t"><h3>Autres sections</h3></div><div class="grp-l">${autres.map(r => ligneSect(r, SECTS[sectionDe(r)][0])).join("")}</div>`;
  const el = $("#liste"); el.innerHTML = html;
  el.className = "v-" + vueListe();
  // Liste longue : un peu de vide à la fin, pour que la dernière catégorie puisse remonter jusqu'en haut
  if (el.offsetHeight > innerHeight) el.classList.add("longue");
  majCats(cats, S.tri !== "categorie");
  // recherche sans résultat : le + devient « + Tajine » et ouvre le formulaire avec ce nom
  const fab = $("#fab-r"), q = S.f.q.trim();
  if (fab) {
    // + : formulaire vide, ou déjà rempli avec ce qui est tapé dans la recherche
    const cree = !l.length && !autres.length && q;
    fab.classList.toggle("large", !!cree); fab.dataset.act = q ? "nouvelle-q" : "nouvelle";
    fab.innerHTML = icone("plus") + (cree ? `<span>${esc(q.replace(/^./, c => c.toUpperCase()))}</span>` : "");
  }
}
// Une famille regroupée dans la liste : on choisit la variante à ouvrir
function ouvrirChoixVariante(cle) {
  const r0 = S.recettes.find(r => cleFamille(r) === cle); if (!r0) return;
  const fam = familleDe(r0).filter(x => !sectionDe(x)), md = $("#modal");
  ["recette", "form", "rep", "src", "choix", "archive", "filtres", "asm"].forEach(k => delete md.dataset[k]);
  md.dataset.vc = "1";
  md.innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche vc" role="dialog" aria-label="${esc(r0.famille)}">
    <div class="vc-t">${icone("branche")}<b>${esc(r0.famille)}</b><small>${fam.length} variantes</small></div>
    ${fam.map(x => `<button class="vc-o" data-fiche="${esc(x.id)}">${dishImg(x, 26)}<span>${esc(x.variante || x.nom)}</span><span class="ri">${x.vege ? icone("leaf", "acc") : ""}${x.prep ? icone("box", "lb") : ""}${x.date ? icone("glass", "inv") : ""}${x.favori ? icone("star", "fav") : ""}</span></button>`).join("")}
  </div></div>`;
  vibrer("pas");
}

// Feuille « Filtres » : une ligne par famille, fermée (« Toutes ») ; on l'ouvre pour voir toutes les valeurs et en choisir
function ouvrirFiltres() {
  const f = S.f, n = filtrees().length;
  const libelle = (k, v) => NIV_F[k] ? NIVEAUX[NIV_F[k]][v - 1] : v;
  const fam = ([k, titre, teinte, val]) => {
    const nb = new Map();
    courantes().forEach(r => { const v = val(r); if (v != null && v !== "") nb.set(v, (nb.get(v) || 0) + 1); });
    let vals = [...nb.keys()];
    if (NIV_F[k]) vals.sort((a, b) => a - b);
    else if (k === "saisons") vals = ["Été", "Hiver", "Toute l'année", ...vals.filter(v => !["Été", "Hiver", "Toute l'année"].includes(v))].filter(v => nb.has(v));
    else if (k === "cats") vals = ordreCategories().filter(v => nb.has(v));
    else vals.sort((a, b) => String(a).localeCompare(String(b), "fr"));
    if (!vals.length) return "";
    const sel = f[k] || [], ouvert = S.fOuvert === k;
    const resume = sel.length ? sel.map(v => libelle(k, v)).join(", ") : "Toutes";
    return `<div class="ff ${ouvert ? "ouvert" : ""}" data-teinte="${teinte}"><button class="ff-hd" data-ff="${k}" aria-expanded="${ouvert}"><span>${titre}</span><span class="v ${sel.length ? "on" : ""}">${esc(String(resume))}</span>${icone("down")}</button>
      ${ouvert ? `<div class="ff-c">${vals.map(v => `<button class="ffp ${sel.includes(v) ? "on" : ""}" data-ffv="${k}" data-v="${esc(String(v))}">${k === "saisons" && v === "Été" ? icone("sun") : k === "saisons" && v === "Hiver" ? icone("flocon") : ""}${esc(String(libelle(k, v)))} <em>${nb.get(v)}</em></button>`).join("")}</div>` : ""}</div>`;
  };
  ["recette", "form", "rep", "src", "choix", "archive", "vc", "asm"].forEach(k => delete $("#modal").dataset[k]);
  $("#modal").dataset.filtres = "1";
  const haut = $("#modal .filtres-f") ? $("#modal .fiche").scrollTop : 0, deja = !!$("#modal .filtres-f");
  $("#modal").innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche filtres-f" role="dialog" aria-label="Filtres">
    <div class="fi-hd"><h2 class="titre-r" style="flex:1">Filtres</h2><button class="ib" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    ${FAMILLES_F.map(fam).join("")}
    <div class="pied2"><button class="btn" data-act="filtres-effacer">Tout effacer</button><button class="btn pri" data-act="fermer">Voir ${n} recette${n > 1 ? "s" : ""}</button></div></div></div>`;
  if (deja) { const fi = $("#modal .fiche"); fi.style.animation = "none"; fi.parentElement.style.animation = "none"; fi.scrollTop = haut; }
}

/* ---------- 6. Fiche recette (mini pop-up) ---------- */

/* ---------- Mes livres de recettes (1.5.0) ----------
   S.prefs.livres = liste de titres. Une recette garde le titre en clair (r.source, r.page) : lisible dans l'Excel,
   et rien n'est perdu si le livre est retiré. Contrepartie : renommer un livre réécrit ses recettes. */
const livres = () => [...(S.prefs.livres || [])].sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
const livreDe = txt => txt ? livres().find(l => norm(l) === norm(txt)) : undefined;
const recettesDuLivre = l => S.recettes.filter(r => r.source && norm(r.source) === norm(l))
  .sort((a, b) => (parseInt(a.page) || 1e6) - (parseInt(b.page) || 1e6) || parNom(a, b));
const texteSource = r => esc(r.source) + (r.page ? ` <i>p. ${esc(r.page)}</i>` : "");
const ligneSource = r => !r.source ? "" : livreDe(r.source)
  ? `<button class="source" data-livre="${esc(livreDe(r.source))}" data-depuis="${esc(r.id)}">${icone("book")}<span>${texteSource(r)}</span>${icone("right")}</button>`
  : `<div class="source">${icone("book")}<span>${texteSource(r)}</span></div>`;

let livresDirect = false;   // ouverts par les bulles : une croix, pas « ‹ Réglages »
function ouvrirLivres() {
  if (livresPC()) return;
  ["recette", "archive"].forEach(k => delete $("#modal").dataset[k]);
  const l = livres();
  $("#modal").innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche" role="dialog" aria-label="Mes livres">
    ${livresDirect ? `<div class="fi-hd"><h2 class="titre-r" style="flex:1">Mes livres</h2><button class="ib" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>`
      : `<button class="retour" data-act="reglages">‹ Réglages</button><h2 class="titre-r">Mes livres</h2>`}
    <div class="lv-aj"><input class="saisie" id="lv-nom" placeholder="Titre du livre" aria-label="Titre du livre" enterkeyhint="done"><button class="btn pri" data-act="livre-ajouter">${icone("plus")}Ajouter</button></div>
    ${l.length ? `<div class="oc-l">${l.map(t => `<button class="oc lv" data-livre="${esc(t)}">${icone("book")}<span class="nm">${esc(t)}</span><span class="n">${recettesDuLivre(t).length || ""}</span>${icone("right")}</button>`).join("")}</div>` : ""}
  </div></div>`;
}
function ajouterLivre() {
  const c = $("#lv-nom"), t = c.value.trim().replace(/\s+/g, " ");
  if (!t) return c.focus();
  if (livreDe(t)) return toast("Ce livre est déjà dans la liste");
  S.prefs.livres = [...(S.prefs.livres || []), t]; sauverPrefs(); vibrer("ajout");
  sansAnim(ouvrirLivres); $("#lv-nom").focus();
}
function sansAnim(f) {
  f();
  const x = $("#modal .fiche"); if (x) { x.style.animation = "none"; x.parentElement.style.animation = "none"; }
}

// Un livre : ses recettes par page. « depuis » = la fiche d'où l'on vient, sinon Réglages › Mes livres
let livreDepuis = "";
function ouvrirLivre(t, depuis = "", renommer = false) {
  livreDepuis = depuis;
  ["recette", "archive"].forEach(k => delete $("#modal").dataset[k]);
  const o = depuis && recette(depuis);
  $("#modal").innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche" role="dialog" aria-label="${esc(t)}">
    <button class="retour" data-act="livre-retour">‹ ${o ? esc(o.nom) : "Mes livres"}</button>
    <div class="lv-hd">${renommer ? `<input class="saisie" id="lv-titre" value="${esc(t)}" data-avant="${esc(t)}" aria-label="Titre du livre" enterkeyhint="done">` : `<h2 class="titre-r">${esc(t)}</h2>`}
      <button class="ib" data-act="menu3" aria-label="Plus d'actions">${icone("more")}</button></div>
    <div class="menu3" id="menu3" hidden><button data-act="livre-renommer">${icone("pen")}Renommer</button>
      <button class="danger" data-act="livre-suppr">${icone("trash")}Supprimer</button></div>
    <div class="lrd-c"><button type="button" class="lrd-b" data-act="lrd" aria-expanded="false">${icone("plus")}<span>Ajouter une recette</span>${icone("down")}</button>
      <div class="lrd" hidden><div id="lv-pend"></div><input class="saisie lrd-q" placeholder="Chercher une recette…" aria-label="Chercher une recette"><div class="lrd-l"></div></div></div>
    <div id="lv-recs"></div>
  </div></div>`;
  $("#modal").livre = t; majLivre();
  if (renommer) { const c = $("#lv-titre"); c.focus(); c.select(); }
}
// Le nouveau titre est pris en quittant la case (comme le nom d'un ingrédient dans la banque)
function renommerLivre(c) {
  const avant = c.dataset.avant, t = c.value.trim().replace(/\s+/g, " ");
  if (!t || t === avant) return;
  if (norm(t) !== norm(avant) && livreDe(t)) { c.value = avant; return toast("Ce livre est déjà dans la liste"); }
  const l = recettesDuLivre(avant);
  S.prefs.livres = (S.prefs.livres || []).map(x => x === avant ? t : x); sauverPrefs();
  l.forEach(r => { r.source = t; r.maj = Date.now(); });
  if (l.length) ecrireRecettes(l);
  c.dataset.avant = t; $("#modal").livre = t;
  toast("Livre renommé");
}
function supprimerLivre() {
  const t = $("#modal").livre, avant = S.prefs.livres || [];
  S.prefs.livres = avant.filter(x => x !== t); sauverPrefs(); vibrer("retire");
  ouvrirLivres();
  toast("Livre supprimé", () => { S.prefs.livres = [...(S.prefs.livres || []).filter(x => x !== t), t]; sauverPrefs(); if ($(".fiche[aria-label='Mes livres']")) sansAnim(ouvrirLivres); else livresPC(); });
}

/* Lignes déroulantes : une case pour filtrer + une liste, dépliées sur place (un seul « .lrd » par fenêtre) */
const drOuvert = () => $("#modal .lrd:not([hidden])");
function basculerDr(ouvrir) {
  const d = $("#modal .lrd"), b = $("#modal [data-act='lrd']"); if (!d) return;
  if (!ouvrir) validerPageLivre();
  d.hidden = !ouvrir; b.setAttribute("aria-expanded", ouvrir);
  if (!ouvrir) { const p = $("#lv-pend"); if (p) p.innerHTML = ""; return; }
  const c = d.querySelector(".lrd-q"), libre = c.id === "f-src-q" && !livreDe($("#f-source").value) ? $("#f-source").value : "";
  c.value = libre; delete c.dataset.tape;   // texte libre déjà choisi : repris pour le corriger, sans filtrer la liste
  majDr(); c.focus(); c.select();
  d.parentElement.scrollIntoView({ block: "nearest" });
}
function majDr() {
  const d = drOuvert(); if (!d) return;
  const c = d.querySelector(".lrd-q"), txt = c.value.trim().replace(/\s+/g, " "), q = c.dataset.tape ? norm(txt) : "";
  const opt = (attr, img, nom, n = "", cls = "") => `<button type="button" class="lrd-o ${cls}" ${attr}>${img}<span class="nm">${nom}</span>${n ? `<span class="n">${n}</span>` : ""}</button>`;
  let h;
  if (c.id === "f-src-q") {
    const act = $("#f-source").value, choisi = livreDe(act);
    h = livres().filter(x => !q || norm(x).includes(q)).map(x => opt(`data-src="${esc(x)}"`, icone("book"), esc(x), x === choisi ? icone("check") : "")).join("");
    if (q && !livreDe(txt)) h += opt(`data-src="${esc(txt)}"`, icone("pen"), `Utiliser « ${esc(txt)} »`, "", "libre");
    if (act && !q) h += opt(`data-src=""`, icone("x"), "Aucune source", "", "libre");
    h ||= `<div class="sub">Écris une source. Tes livres s'ajoutent dans Réglages.</div>`;
  } else if (c.id === "as-ing-q") h = optionsIngAst(txt, q, opt);
  else if (c.id === "ast-rel-q") h = optionsLierAst(q, opt);
  else {
    const t = $("#modal").livre;
    h = S.recettes.filter(r => norm(r.source || "") !== norm(t) && (!q || norm(r.nom).includes(q))).sort(parNom)
      .map(r => opt(`data-lv-rec="${esc(r.id)}"`, dishImg(r, 22), esc(r.nom), esc(r.source || ""))).join("") || `<div class="sub">Aucune recette.</div>`;
  }
  const l = d.querySelector(".lrd-l"); l.innerHTML = h; l.scrollTop = 0;
}

// Formulaire : texte libre ou un de mes livres ; la case « page » n'existe que pour un livre
function majSource() {
  const c = $("#f-source"); if (!c) return;
  const v = c.value, b = $("#modal").brouillon || {};
  $("#f-page-l").hidden = !(livreDe(v) || (b.page && v && norm(b.source || "") === norm(v)));  // livre retiré de la liste : sa page reste
  const n = $("#f-src-t"); n.textContent = v || "Source"; n.classList.toggle("rien", !v);
}
function choisirSource(v) {
  if (norm(v) !== norm($("#f-source").value)) $("#f-page").value = "";   // la page était celle de l'ancien livre
  $("#f-source").value = v; basculerDr(false); majSource(); vibrer("pas");
  if (livreDe(v)) $("#f-page").focus();
}
function lireSource(r) {
  // Enregistrer avec la ligne encore ouverte : ce qui vient d'être tapé compte
  const c = $("#f-src-q"), tape = drOuvert() && c.dataset.tape ? c.value.trim() : "", src = $("#f-source").value, t = tape || src;
  const p = $("#f-page-l").hidden || norm(t) !== norm(src) ? "" : $("#f-page").value.trim().replace(/^p(age|\.)?\s*/i, "");
  if (t) r.source = livreDe(t) || t; else delete r.source;
  if (t && p) r.page = p; else delete r.page;
}

// Écran d'un livre : recettes rangées par page, et ajout à la chaîne (recette, page, recette suivante…)
function majLivre() {
  const l = recettesDuLivre($("#modal").livre);
  $("#lv-recs").innerHTML = l.map(r => `<button class="ligne" data-fiche="${esc(r.id)}">${dishImg(r, 28)}<span class="nm">${esc(r.nom)}</span><span class="lv-p">${r.page ? "p. " + esc(r.page) : ""}</span></button>`).join("") || `<div class="sub">Aucune recette de ce livre.</div>`;
}
function ajouterAuLivre(id) {
  const r = recette(id), t = $("#modal").livre; if (!r) return;
  const avant = [r.source, r.page];
  validerPageLivre();
  r.source = t; delete r.page; ecrireRecette(r); vibrer("ajout");
  $("#lv-pend").innerHTML = `<label class="lv-pend">${dishImg(r, 22)}<span class="nm">${esc(r.nom)}</span>p.<input class="saisie" id="lv-page" data-id="${esc(id)}" inputmode="numeric" enterkeyhint="next" aria-label="Page"></label>`;
  const c = $("#modal .lrd-q"); c.value = ""; majDr(); majLivre(); $("#lv-page").focus();
  toast(avant[0] ? "Source remplacée" : "Recette ajoutée", () => {
    const x = recette(id); if (!x) return;
    ["source", "page"].forEach((k, i) => { if (avant[i]) x[k] = avant[i]; else delete x[k]; });
    ecrireRecette(x);
    if (!$("#lv-recs")) return;
    const p = $("#lv-page"); if (p && p.dataset.id === id) $("#lv-pend").innerHTML = "";
    majLivre(); majDr();
  });
}
function validerPageLivre() {
  const c = $("#lv-page"), r = c && recette(c.dataset.id); if (!r) return;
  const p = c.value.trim().replace(/^p(age|\.)?\s*/i, "");
  if (p === (r.page || "")) return;
  if (p) r.page = p; else delete r.page;
  ecrireRecette(r); majLivre();
}
document.addEventListener("input", e => { if (e.target.matches(".lrd-q")) { e.target.dataset.tape = "1"; majDr(); } });
document.addEventListener("change", e => { if (e.target.id === "lv-page") validerPageLivre(); });
document.addEventListener("keydown", e => {
  if (e.key !== "Enter" || !e.target.matches) return;
  if (e.target.matches(".lrd-q")) { e.preventDefault(); const o = e.target.dataset.tape && e.target.value.trim() && $("#modal .lrd-o"); if (o) o.click(); }   // Entrée : 1re proposition
  if (e.target.id === "lv-page") { e.preventDefault(); validerPageLivre(); $("#lv-pend").innerHTML = ""; $("#modal .lrd-q").focus(); }
});
document.addEventListener("change", e => { if (e.target.id === "lv-titre") renommerLivre(e.target); });
document.addEventListener("keydown", e => {
  if (e.key !== "Enter") return;
  if (e.target.id === "lv-nom") { e.preventDefault(); ajouterLivre(); }
  if (e.target.id === "lv-titre") { e.preventDefault(); renommerLivre(e.target); sansAnim(() => ouvrirLivre($("#modal").livre, livreDepuis)); }
});

function ouvrirFiche(id) {
  const r = S.recettes.find(x => x.id === id);
  if (!r) return testDe(id) ? ouvrirTest(id) : fermer();
  // Catégorie puis les 3 étiquettes sur une ligne ; saison (Été / Hiver seulement), origine, préparation en texte coloré dessous
  const etiq = ETIQUETTES.filter(([k]) => r[k]).map(([k, i, t]) => `<span class="fe" data-teinte="${k}">${icone(i)}<span>${t}</span></span>`).join("");
  const s2 = [/^ete$/.test(norm(r.saison)) ? `<span class="ft ete">${icone("sun")}Été</span>` : /^hiver$/.test(norm(r.saison)) ? `<span class="ft hiver">${icone("flocon")}Hiver</span>` : "",
    ...TAGS_CK.filter(k => estCocktail(r) && r[k]).map(k => `<span class="ft" data-teinte="${TEINTES[k]}">${esc(r[k])}</span>`),
    r.origine ? `<span class="ft" data-teinte="bleu">${esc(r.origine)}</span>` : "", r.preparation ? `<span class="ft" data-teinte="prune">${esc(r.preparation)}</span>` : ""].filter(Boolean).join("");
  // Niveaux sur une ligne : € (les manquants en gris), difficulté en points, temps en horloges, maîtrise en couleur
  const n3 = (n, f) => [1, 2, 3].map(i => f(i > n)).join("");
  const nivs = Object.keys(NIVEAUX).some(k => r[k]) ? `<div class="fi-niv">
    <div><small>Prix</small><b>${r.prix ? `${"€".repeat(r.prix)}<span class="off">${"€".repeat(3 - r.prix)}</span>` : `<span class="off">—</span>`}</b></div>
    <div><small>Difficulté</small><b>${r.difficulte ? n3(r.difficulte, off => `<i class="pt ${off ? "off" : ""}"></i>`) : `<span class="off">—</span>`}</b></div>
    <div><small>Temps</small><b>${r.temps ? n3(r.temps, off => `<span class="${off ? "off" : ""}">${icone("clock")}</span>`) : `<span class="off">—</span>`}</b></div>
    <div><small>Maîtrise</small><b class="${r.maitrise ? "m" + r.maitrise : ""}">${r.maitrise ? NIVEAUX.maitrise[r.maitrise - 1] : `<span class="off">—</span>`}</b></div></div>` : "";
  // Variantes : pastilles pour passer de l'une à l'autre ; les ingrédients propres à cette variante sont marqués
  const fam = familleDe(r), communs = fam.length > 1 ? (r.ingredients || []).filter(t => fam.every(x => (x.ingredients || []).includes(t))) : null;
  let dansSection = false;
  const ings = (r.ingredients || []).map((t, i) => {
    if (estSection(t)) { dansSection = true; return `<li class="sect-f">${esc(nomSection(t))}</li>`; }
    const b = sousRecette(t), dans = dansSection ? "dans" : "";
    if (b && !estBase(r)) {
      const ouvert = S.basesOuvertes && S.basesOuvertes.has(b.id);
      return `<li class="base-l ${dans} ${ouvert ? "ouvert" : ""}"><button class="base-hd" data-deplier="${esc(b.id)}" aria-expanded="${!!ouvert}">${icone("book")}<span>${esc(b.nom)}<small>${estBase(b) ? "sous-recette" : "plat"}</small></span>${icone("right", "chev")}</button>
        ${ouvert ? `<div class="base-in">${ingsSeuls(b).map(x => `<span>${imgIng(x, 16)}${esc(ingEchelle(x, estBase(b) ? echelle(r) : portionsFiche(r) / (b.portions || 2)))}</span>`).join("")}<button class="lien-btn" data-fiche="${esc(b.id)}">Ouvrir la recette ${icone("right")}</button></div>` : ""}</li>`;
    }
    const propre = communs && !communs.includes(t), pc = estPC() && couperIng(t, echelle(r));
    const txt = esc(pc ? pc.nom : ingEchelle(t, echelle(r))).replace(/\s+ou\s+/i, ' <i class="ou">ou</i> ');
    return `<li class="${propre ? "propre" : ""} ${dans} ${estOptionnel(t) ? "opt" : ""}">${imgIng(t, pc ? 22 : 18)}<span>${txt}</span>${pc && pc.q ? `<b class="q">${esc(pc.q)}</b>` : ""}</li>`;
  }).join("");
  const etapes = etapesDe(r).length, btnCuis = `<button class="btn fi-cuis" data-act="cuisiner">${icone("fire")}Cuisiner</button>`;
  const utilisee = estBase(r) ? S.recettes.filter(x => (x.ingredients || []).some(t => norm(nomCrochets(t) || "") === norm(r.nom))) : [];
  const avant = estPC() && $("#modal").dataset.recette === id && $("#modal .fr-pc .pc-corps"), y = avant ? avant.scrollTop : 0;
  ["form", "rep", "choix", "filtres", "vc", "asm"].forEach(k => delete $("#modal").dataset[k]);
  $("#modal").dataset.recette = id;
  if (estPC()) { $("#modal").innerHTML = fichePC(r, { fam, ings, communs, utilisee }); $("#modal .pc-corps").scrollTop = y; return majCadre(); }
  $("#modal").innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche fr" role="dialog" aria-label="${esc(r.nom)}">
    <div class="fi-hd"><button type="button" class="bqf-ic fi-ic" data-act="rec-icone" aria-label="Changer l'icône">${dishImg(r, 44)}<span class="crayon">${icone("pen")}</span></button><div class="txt"><h2>${esc(r.nom)}</h2>
      ${fam.length > 1 ? `<button class="fi-var" data-act="var-menu" aria-label="Variante : changer">${icone("branche")}<span class="fv-t"><b>${esc(r.famille)}</b> ·</span><b class="v">${esc(r.variante || r.nom)}${icone("down")}</b></button>` : ""}</div>
      <button class="ib fi-etoile ${r.favori ? "on" : ""}" data-act="favori" aria-label="${r.favori ? "Retirer des favoris" : "Mettre en favori"}">${icone("star")}</button>
      <button class="ib" data-act="menu3" aria-label="Plus d'actions">${icone("more")}</button>
      <button class="ib" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    <div class="menu3" id="menu3" hidden>
      <button data-act="modifier">${icone("pen")}Modifier</button>
      <button data-act="dupliquer">${icone("copy")}Dupliquer</button>
      <button data-act="rec-icone">${icone("grid")}Icône</button>
      ${estBase(r) ? "" : `<button data-act="variante">${icone("plus")}Nouvelle variante</button>`}
      <button class="danger" data-act="supprimer">${icone("trash")}Supprimer</button></div>
    ${fam.length > 1 ? `<div class="menu3 var-menu" id="var-menu" hidden>${fam.map(x => `<button class="${x.id === r.id ? "on" : ""}" data-fiche="${esc(x.id)}" data-variante>${x.vege ? icone("leaf") : icone("branche")}${esc(x.variante || x.nom)}</button>`).join("")}</div>` : ""}
    ${r.categorie || etiq ? `<div class="fi-tags1">${r.categorie ? `<span class="fc">${esc(r.categorie)}</span>` : ""}${r.categorie && etiq ? `<span class="fsep"></span>` : ""}${etiq}</div>` : ""}
    ${s2 ? `<div class="fi-tags2">${s2}</div>` : ""}
    ${btnVerif(r)}
    ${utilisee.length ? `<p class="infos">Base (sous-recette) : elle sert dans ${utilisee.map(u => `<b>${esc(u.nom)}</b>`).join(", ")}. Jamais proposée dans le menu.</p>` : ""}
    ${nivs}
    ${etapes ? `<div class="fi-ong seg" role="tablist"><button class="on" data-fi-ong="ing" role="tab">Ingrédients</button><button data-fi-ong="et" role="tab">Étapes <i>${etapes}</i></button></div>` : ""}
    <div class="fi-p" data-p="ing"><div class="h4 fi-port"><span>${etapes ? "Portions" : `Ingrédients${r.ingredientsSource === "suggestion" ? " <i>suggérés</i>" : ""}`}</span>
        <span class="pas"><button data-act="fi-port" data-v="-1" aria-label="Moins de portions">−</button><b class="num" aria-label="Portions">${portionsFiche(r)}</b><button data-act="fi-port" data-v="1" aria-label="Plus de portions">+</button></span></div>
      ${communs ? `<div class="legende"><i></i>propre à « ${esc(r.variante || r.nom)} » · le reste est commun</div>` : ""}
      ${ings ? `<ul class="ings">${ings}</ul>` : `<div class="sub">Aucun ingrédient.</div>`}</div>
    ${etapes ? `<div class="fi-p" data-p="et" hidden>${listeEtapes(r)}</div>` : ""}
    ${r.notes ? `<p class="notes">${esc(r.notes)}</p>` : ""}
    ${ligneSource(r)}
    ${/^https?:\/\//.test(r.lien || "") ? `<a class="lien" href="${esc(r.lien)}" target="_blank" rel="noopener">${icone("link")}Voir la recette en ligne</a>` : ""}
    ${estBase(r) ? (etapes ? `<div class="gros">${btnCuis}</div>` : "") : `<div class="gros">${assemblable(r) ? `<button class="btn fi-asm" data-act="assembler">${icone("utensils")}Assembler</button>` : ""}${etapes ? btnCuis : ""}
      ${menuEnCours() && menuEnCours().repas.some(x => x.id === r.id)
        ? `<button class="btn" disabled>${icone("check")}Dans la liste</button>`
        : `<button class="btn pri" data-act="au-menu">${icone("cart")}À la liste</button>`}</div>`}
  </div></div>`;
  // catégorie + étiquettes sur une seule ligne : si ça ne tient pas, les étiquettes passent en icônes seules
  const t1 = $("#modal .fi-tags1"); if (t1 && t1.scrollWidth > t1.clientWidth + 1) t1.classList.add("icones");
}

function basculerFavori() {
  const r = S.recettes.find(x => x.id === $("#modal").dataset.recette);
  if (!r) return;
  r.favori = !r.favori;
  ecrireRecette(r); vibrer(r.favori ? "coche" : "decoche");
  render(); ouvrirFiche(r.id);
  const f = $("#modal .fiche"); if (f) { f.style.animation = "none"; f.parentElement.style.animation = "none"; }
}

/* ---------- Étapes d'une recette (1.4.0) : r.etapes = [{ t: phrase courte, d: détail facultatif }] ---------- */
const etapesDe = r => ((r && r.etapes) || []).filter(e => e && e.t);
// « 10 min », « 1 h 30 », « 45 s » deviennent un bouton minuteur. (?![a-zà-ÿ]) : pas « 2 sachets », « 3 heures » oui.
const RE_TEMPS = /(\d+)\s*h(?:eures?)?\s*(\d{1,2})?(?![a-zà-ÿ])|(\d+)\s*(?:min(?:utes?)?|mn)(?![a-zà-ÿ])|(\d+)\s*(?:s|sec|secondes?)(?![a-zà-ÿ])/gi;
const avecMinuteurs = txt => esc(txt).replace(RE_TEMPS, (m, h, hm, mi, se) => {
  const s = h ? +h * 3600 + (+hm || 0) * 60 : mi ? +mi * 60 : +se;
  return s > 0 ? `<button type="button" class="minu" data-minu="${s}">${icone("clock")}${m}</button>` : m;
});
// Icône d'une étape (Phosphor, symboles « p-… » dans index.html) + petit ingrédient de la recette en bas à droite.
// Choix gardés sur l'étape : e.i / e.g absents = deviné, "-" = aucun, sinon la clé d'icône / le texte de l'ingrédient.
// Devinée d'après les mots : la 1re règle qui marche gagne (le four avant « cuire », la casserole avant « ajouter »…).
const ICONES_ET = [
  ["oven", "Four", /\b(four|enfourn|prechauff|gratin|rotir)/],
  ["bowl-steam", "Vapeur", /vapeur/],
  ["campfire", "Barbecue", /barbecue|plancha|\bbrais/],
  ["egg-crack", "Œufs", /\bcass\w* (les |l |des )?oeuf/],
  ["scissors", "Ciseaux", /ciseau/],
  ["knife", "Couper", /\b(coup|eminc|hach|tranch|cisel|decoup|eplu|pel(er|ez)\b|epep|zest|rap(er|ez)\b|detaill|rondelle|lamelle|en des\b)/],
  ["funnel", "Égoutter", /egoutt|filtr|passoire|tamis/],
  ["scales", "Peser", /\bpes(er|ez)\b/],
  ["drop", "Huile / arroser", /\b(huil(er|ez)|arros|napp|graiss)/],
  ["sparkle", "Assaisonner", /\b(sal(er|ez)\b|poivr|assaison|saupoudr|parsem)/],
  ["wine", "Déglacer", /deglac/],
  ["cooking-pot", "Casserole", /\b(casserole|bouill|mijot|faitout|cocotte|blanch|poch)/],
  ["flame", "Poêle / saisir", /\b(poel|revenir|saisi|dor(er|ez)\b|rissol|grill|frire|frit|sauter|caramelis|fond(re|ez)\b)/],
  ["fire", "Cuire", /\b(cuire|cuisson|cuit|chauff)/],
  ["spiral", "Remuer", /\b(remu|touill)/],
  ["hand", "À la main", /\b(petr|malax|form(er|ez)\b|faconn|roul(er|ez)\b|etal|frott)/],
  ["bowl-food", "Mélanger", /\b(melang|fouett|batt|incorpor|mix|ajout|vers(er|ez)\b|combin)/],
  ["snowflake", "Au frais", /\b(frigo|refriger|congel|refroid|au frais)/],
  ["hourglass", "Reposer", /\b(repos|attend|marin|lever)/],
  ["thermometer", "Température", /temperatur|thermom/],
  ["jar", "Conserver", /\b(bocal|conserv)/],
  ["tray", "Plaque", /\bplaque\b/],
  ["fork-knife", "Servir", /\b(servi|dress|degust)/],
  ["timer", "Minuteur", null]   // au choix seulement
];
const svgEt = k => `<svg class="ic pi" viewBox="0 0 256 256" aria-hidden="true"><use href="#p-${k}"/></svg>`;
const devinerIcone = t => { const n = norm(t); const x = ICONES_ET.find(([, , re]) => re && re.test(n)); return x ? x[0] : null; };
// Ingrédient cité dans l'étape : le 1er mot de son nom (sans s / x final) trouvé dans la phrase ; le plus tôt cité gagne
function devinerIng(ings, t) {
  const n = " " + norm(t).replace(/[^a-z0-9]+/g, " ") + " ";
  let best = null, pos = Infinity;
  ings.forEach(x => {
    if (estSection(x) || nomCrochets(x)) return;
    const it = parseItem(ingPourIcone(x)), mot = norm(it ? it.name : x).replace(/[^a-z0-9]+/g, " ").trim().split(" ")[0].replace(/[sx]$/, "");
    if (mot.length < 3) return;
    const k = n.indexOf(" " + mot);
    if (k >= 0 && k < pos) { pos = k; best = x; }
  });
  return best;
}
const iconeEtape = e => e.i === "-" ? null : e.i || devinerIcone(e.t);
const ingEtape = (e, ings) => e.g === "-" ? null : e.g || devinerIng(ings, e.t);
const pastilleEt = (ic, ing) => ic || ing ? `<span class="et-ic">${ic ? svgEt(ic) : ""}${ing ? `<span class="et-mini ${ic ? "" : "seul"}">${imgIng(ing, 16)}</span>` : ""}</span>` : "";
// Étapes cochées (appui long) : pour la recette ouverte seulement, oubliées en fermant
const etFaites = new Map();   // recette -> étapes (plusieurs recettes : onglets de Cuisiner)
const etFaite = (rid, i) => etFaites.has(rid) && etFaites.get(rid).has(i);
const listeEtapes = (r, gros) => `<ol class="etapes ${gros ? "gros" : ""}">${etapesDe(r).map((e, i) => `<li class="et ${etFaite(r.id, i) ? "fait" : ""} ${e.d ? "a-d" : ""}" data-etape="${i}">
  <span class="et-n">${i + 1}</span>${pastilleEt(iconeEtape(e), ingEtape(e, r.ingredients || []))}<div class="et-c"><div class="et-t">${avecMinuteurs(e.t)}</div>${e.d ? `<div class="et-d">${avecMinuteurs(e.d)}</div>` : ""}</div>${e.d ? icone("down", "et-chev") : ""}</li>`).join("")}</ol>`;
function cocherEtape(li) {
  const rid = $("#modal").dataset.recette || $("#modal").dataset.cuis, i = +li.dataset.etape;
  if (!etFaites.has(rid)) etFaites.set(rid, new Set());
  const l = etFaites.get(rid);
  l.has(i) ? l.delete(i) : l.add(i);
  li.classList.toggle("fait", l.has(i));
  vibrer(l.has(i) ? "coche" : "decoche");
}

// Écran « Cuisiner » : les étapes en gros, ingrédients repliés en haut ; l'écran du tel reste allumé
let veille = null;
async function garderAllume(oui) {
  if (lireLocal("fx-veille", "oui") === "non") oui = false;   // réglage « Écran allumé en cuisinant »
  try {
    if (oui && !veille && navigator.wakeLock && document.visibilityState === "visible") { veille = await navigator.wakeLock.request("screen"); veille.addEventListener("release", () => { veille = null; }); }
    if (!oui && veille) { const v = veille; veille = null; await v.release(); }
  } catch (e) { /* refusé (batterie faible…) : tant pis */ }
}
// Le navigateur relâche le verrou quand on quitte l'appli : on le reprend au retour
document.addEventListener("visibilitychange", () => { if ($("#modal").dataset.cuis) garderAllume(true); });
// cuis = { l: recettes (un onglet chacune), i: onglet, n: portions, choix, menu: ouvert depuis le Menu, id + pos: le plat du Menu, y: défilement par onglet }
let cuis = null;
// Plat assemblé ([Saumon]; [Riz]) sans étapes à lui : un onglet par plat
const platsACuire = r => estAssemble(r) && !etapesDe(r).length ? ingsSeuls(r).map(sousRecette).filter(Boolean) : [r];
function ouvrirCuisiner(id) { const r = recette(id); if (r) lancerCuisiner({ l: [r], n: portionsFiche(r), id }); }
function cuisinerPlat(pos) {
  const m = menuEnCours(), x = m && m.repas[pos]; if (!x) return;
  const l = [...new Set([x.id, ...accompsDe(x)].map(recette).filter(Boolean).flatMap(platsACuire))];
  if (l.length) lancerCuisiner({ l, n: portionsDe(m, x), choix: x.choix, id: x.id, pos, menu: true });
}
function lancerCuisiner(c) {
  const md = $("#modal");
  ["recette", "form", "rep", "src", "choix", "archive", "filtres", "asm", "art", "vc", "aj"].forEach(k => delete md.dataset[k]);
  cuis = Object.assign({ i: 0, y: [] }, c);
  majCuisiner(); garderAllume(true);
}
// Le plat du Menu qu'on cuisine : sa place peut avoir bougé (synchro) ; -1 = pas au Menu
function placeCuis() {
  const l = (menuEnCours() || {}).repas || [], va = x => x && !x.fait && x.id === cuis.id;
  return va(l[cuis.pos]) ? cuis.pos : l.findIndex(va);
}
function ingsCuisiner(r) {
  const ligne = (t, k, dans) => { const s = cuis.menu ? ingChoisi(t, cuis.choix) : t; return s ? `<li class="${dans} ${estOptionnel(t) ? "opt" : ""}">${imgIng(s, 16)}<span>${esc(ingEchelle(s, k))}</span></li>` : ""; };
  const k = cuis.n / (r.portions || 2);
  const base = t => { const b = sousRecette(t); return b !== r && b; }, l = ingsSeuls(r);
  // sous-recettes à la fin : sinon les ingrédients du plat qui suivent sembleraient en faire partie
  return l.filter(t => !base(t)).map(t => ligne(t, k, "")).join("")
    + l.map(base).filter(Boolean).map(b => `<li class="sect-f">${esc(b.nom)}</li>` + ingsSeuls(b).map(x => ligne(x, estBase(b) ? k : cuis.n / (b.portions || 2), "dans")).join("")).join("");
}
function majCuisiner() {
  const r = cuis.l[cuis.i], plat = recette(cuis.id) || r, et = etapesDe(r).length, ings = ingsCuisiner(r);
  $("#modal").dataset.cuis = r.id;
  $("#modal").innerHTML = `<div class="voile cuis-v"><div class="fiche cuis" role="dialog" aria-label="Cuisiner ${esc(plat.nom)}">
    <div class="fi-hd">${dishImg(plat, 32)}<div class="txt"><h2>${esc(plat.nom)}</h2></div><button class="ib" data-act="cuis-fermer" aria-label="Fermer">${icone("x")}</button></div>
    ${cuis.l.length > 1 ? `<div class="seg cuis-ong" role="tablist">${cuis.l.map((x, i) => `<button class="${i === cuis.i ? "on" : ""}" data-act="cuis-ong" data-i="${i}" role="tab" aria-selected="${i === cuis.i}"><span>${esc(x.nom)}</span></button>`).join("")}</div>` : ""}
    ${ings ? `<details class="cuis-ings" ${et ? "" : "open"}><summary>${icone("carrot")}Ingrédients<small>pour ${cuis.n}</small>${icone("down", "chev")}</summary><ul class="ings">${ings}</ul></details>` : ""}
    <div class="cuis-corps">${et ? listeEtapes(r, true) : `<div class="vide petit">Pas d’étapes dans cette recette.</div>${r.notes ? `<p class="notes">${esc(r.notes)}</p>` : ""}
      ${/^https?:\/\//.test(r.lien || "") ? `<a class="lien" href="${esc(r.lien)}" target="_blank" rel="noopener">${icone("link")}Voir la recette en ligne</a>` : ""}`}
      ${placeCuis() >= 0 ? `<button class="btn pri cuis-fin" data-act="cuis-fin">${icone("check")}C’est cuisiné</button>` : ""}</div></div></div>`;
  $("#modal .cuis-corps").scrollTop = cuis.y[cuis.i] || 0;
}
function ongletCuisiner(i) {
  if (i === cuis.i) return;
  cuis.y[cuis.i] = $("#modal .cuis-corps").scrollTop; cuis.i = i; vibrer("pas");
  sansAnim(majCuisiner);
}
function finirCuisiner() {
  const i = placeCuis(), id = cuis.id, m = menuEnCours(); fermer(); if (i < 0) return;
  const marquer = (k, v) => { const l = actuel(m).repas, j = l[k] && l[k].id === id && !!l[k].fait !== v ? k : l.findIndex(x => x.id === id && !!x.fait !== v); if (j < 0) return; l[j].fait = v; ecrireMenu(actuel(m)); render(); };
  S.menuOuvert = null; vibrer("coche"); marquer(i, true);
  if (!estPC() && S.onglet !== "menu") changerOnglet("menu");
  toast(recette(id).nom + " : cuisiné", () => marquer(i, false));
}
function fermerCuisiner() {
  if (cuis.menu) return fermer();
  const id = cuis.id; delete $("#modal").dataset.cuis; garderAllume(false); ouvrirFiche(id); montrerOngletFiche("et");
}
function montrerOngletFiche(k) {
  document.querySelectorAll("#modal [data-fi-ong]").forEach(b => { b.classList.toggle("on", b.dataset.fiOng === k); b.setAttribute("aria-selected", b.dataset.fiOng === k); });
  document.querySelectorAll("#modal .fi-p").forEach(p => { p.hidden = p.dataset.p !== k; });
}
// Fermer : oublie les coches et rend la veille au tel (Cuisiner -> retour à la fiche, voir cuis-fermer)
function finEtapes() {
  if ($("#modal").dataset.cuis) { delete $("#modal").dataset.cuis; garderAllume(false); }
  etFaites.clear(); cuis = null; oublierPortions();
}

// Minuteurs : petites pastilles en haut de l'écran, au-dessus de tout ; plusieurs à la fois possibles.
// Le compte se fait à l'heure de fin (pas en ajoutant des secondes) : juste même si le tel a mis l'appli en pause.
const minuteurs = [];
let ticMinu = null, sonMinu = null;
const fmtMinu = s => (s >= 3600 ? Math.floor(s / 3600) + ":" + String(Math.floor(s % 3600 / 60)).padStart(2, "0") : Math.floor(s / 60)) + ":" + String(s % 60).padStart(2, "0");
function lancerMinuteur(s, nom) {
  // le son ne peut démarrer qu'après un toucher : on prépare le haut-parleur maintenant
  try { sonMinu = sonMinu || new (window.AudioContext || window.webkitAudioContext)(); sonMinu.resume(); } catch (e) { /* pas de son */ }
  minuteurs.push({ id: Date.now() + Math.random(), fin: Date.now() + s * 1000, nom });
  vibrer("ajout"); majMinuteurs();
}
function bip() {
  if (!sonMinu || lireLocal("fx-son", "oui") === "non") return;
  try { [0, .35, .7].forEach(t => { const o = sonMinu.createOscillator(), g = sonMinu.createGain(); o.frequency.value = 880; g.gain.value = .25; o.connect(g).connect(sonMinu.destination); o.start(sonMinu.currentTime + t); o.stop(sonMinu.currentTime + t + .2); }); } catch (e) { /* */ }
}
function majMinuteurs() {
  let box = $("#minuteurs");
  if (!minuteurs.length) { if (box) box.remove(); clearInterval(ticMinu); ticMinu = null; return; }
  if (!box) { box = document.createElement("div"); box.id = "minuteurs"; document.body.appendChild(box); }
  const now = Date.now();
  minuteurs.forEach(m => { if (!m.sonne && now >= m.fin) { m.sonne = true; bip(); vibrer([400, 150, 400, 150, 400]); toast("Minuteur fini" + (m.nom ? " : " + m.nom : "")); } });
  box.innerHTML = minuteurs.map(m => { const r = Math.max(0, Math.ceil((m.fin - now) / 1000));
    return `<div class="mt ${r ? "" : "fini"}">${icone("clock")}<b>${fmtMinu(r)}</b>${m.nom ? `<small>${esc(m.nom)}</small>` : ""}<button type="button" class="ib" data-minu-stop="${m.id}" aria-label="Arrêter le minuteur">${icone("x")}</button></div>`; }).join("");
  if (!ticMinu) ticMinu = setInterval(majMinuteurs, 1000);
}

// Formulaire : une ligne par étape (comme les ingrédients), détail facultatif dessous ; la dernière ligne sert à ajouter
const ligneEtape = (e, ajout = false) => `<div class="li le ${ajout ? "ajout" : ""}" ${e && e.i ? `data-i="${esc(e.i)}"` : ""} ${e && e.g ? `data-g="${esc(e.g)}"` : ""}><span class="poignee" aria-label="Déplacer">${icone("grip")}</span><span class="li-plus">${icone("plus")}</span><span class="le-n"></span>
  <button type="button" class="le-ic" data-act="etape-ic" aria-label="Icône de l'étape"></button><input class="le-t" value="${esc(e ? e.t : "")}" placeholder="${ajout ? "Ajouter une étape" : "Étape"}" autocomplete="off" enterkeyhint="next" aria-label="Étape">
  <button type="button" class="le-db" data-act="etape-detail" ${e && e.d ? "hidden" : ""}>${icone("plus")}détail</button><button type="button" class="ib" data-act="retirer-etape" aria-label="Retirer">${icone("x")}</button>
  <textarea class="le-d" rows="2" placeholder="Détail (facultatif)" aria-label="Détail" ${e && e.d ? "" : "hidden"}>${esc(e && e.d || "")}</textarea></div>`;
function activerEtapeAjout(li) {
  li.classList.remove("ajout");
  li.querySelector(".le-t").placeholder = "Étape";
  $("#f-etapes").insertAdjacentHTML("beforeend", ligneEtape(null, true));
}
const lireEtapes = () => [...document.querySelectorAll("#f-etapes > .le:not(.ajout)")].map(li => {
  const t = li.querySelector(".le-t").value.trim(), d = li.querySelector(".le-d").value.trim();
  if (!t) return null;
  const e = { t };
  if (d) e.d = d;
  if (li.dataset.i) e.i = li.dataset.i;
  if (li.dataset.g) e.g = li.dataset.g;
  return e;
}).filter(Boolean);
// Pastille de la ligne dans Modifier : suit la phrase et les ingrédients tapés (un choix fait à la main reste)
const ingsForm = () => [...document.querySelectorAll("#f-ings > .li:not(.sect):not(.ajout) input")].map(i => i.value.trim()).filter(Boolean);
function majIcEtape(li, ings = ingsForm()) {
  const b = li.querySelector(".le-ic"); if (!b) return;
  const e = { t: li.querySelector(".le-t").value, i: li.dataset.i, g: li.dataset.g };
  b.innerHTML = pastilleEt(iconeEtape(e), ingEtape(e, ings)) || `<span class="et-ic vide">${svgEt("sparkle")}</span>`;
}
const majIcEtapes = () => { const ings = ingsForm(); document.querySelectorAll("#f-etapes > .le:not(.ajout)").forEach(li => majIcEtape(li, ings)); };
// Petit panneau sous la ligne : Icône (Auto / Aucune / la liste) et Ingrédient (Auto / Aucun / ceux de la recette)
function choixIcEtape(li) {
  const ouvert = li.querySelector(".le-choix");
  document.querySelectorAll("#f-etapes .le-choix").forEach(p => p.remove());
  if (ouvert) return;
  const ings = ingsForm(), i = li.dataset.i, g = li.dataset.g;
  const bt = (k, v, on, html, lib) => `<button type="button" class="lc-b ${on ? "on" : ""}" data-act="etape-ic-choix" data-k="${k}" data-v="${esc(v)}" title="${esc(lib)}" aria-label="${esc(lib)}">${html}</button>`;
  li.insertAdjacentHTML("beforeend", `<div class="le-choix">
    <div class="lc-t">Icône</div><div class="lc-g">${bt("i", "", !i, "Auto", "Auto")}${bt("i", "-", i === "-", "Aucune", "Aucune")}${ICONES_ET.map(([k, lib]) => bt("i", k, i === k, svgEt(k), lib)).join("")}</div>
    <div class="lc-t">Ingrédient</div><div class="lc-g">${bt("g", "", !g, "Auto", "Auto")}${bt("g", "-", g === "-", "Aucun", "Aucun")}${ings.map(x => bt("g", x, g === x, imgIng(x, 16) + `<span>${esc(parseItem(ingPourIcone(x)) ? parseItem(ingPourIcone(x)).name : x)}</span>`, x)).join("")}</div></div>`);
}
function choisirIcEtape(b) {
  const li = b.closest(".le"), k = b.dataset.k, v = b.dataset.v;
  if (v) li.dataset[k] = v; else delete li.dataset[k];
  b.parentElement.querySelectorAll(".lc-b").forEach(x => x.classList.toggle("on", x === b));
  majIcEtape(li); vibrer("pas");
}
// Excel : une étape par ligne, « 1. Phrase — détail » ; choix faits à la main en fin de ligne : « {icône: oven | ingr.: Oignon} »
const etapesVersCase = l => (l || []).map((e, i) => {
  const ch = [e.i && "icône: " + e.i, e.g && "ingr.: " + e.g].filter(Boolean).join(" | ");
  return `${i + 1}. ${e.t}${e.d ? " — " + e.d.replace(/\s*\n\s*/g, " ") : ""}${ch ? ` {${ch}}` : ""}`;
}).join("\n");
const etapesDepuisCase = s => String(s).split(/\n+/).map(x => x.replace(/^\s*\d+\s*[.)-]\s*/, "").trim()).filter(Boolean)
  .map(x => {
    const e = {}, ch = x.match(/\s*\{([^{}]*)\}\s*$/);
    if (ch) {
      x = x.slice(0, ch.index);
      ch[1].split("|").forEach(p => { const [k, ...v] = p.split(":"), val = v.join(":").trim(); if (!val) return; if (/^\s*ic/i.test(k)) e.i = val; else if (/^\s*ing/i.test(k)) e.g = val; });
    }
    const m = x.split(/\s+[—–]\s+/), d = m.slice(1).join(" — ").trim();
    return Object.assign({ t: m[0].trim() }, d ? { d } : {}, e);
  });

function fermer() {
  const retourAjout = finAjout();
  finEtapes();
  $("#modal").innerHTML = "";
  ["recette", "form", "rep", "src", "choix", "archive", "filtres", "asm", "art", "vc"].forEach(k => delete $("#modal").dataset[k]);
  finFicheIng();
  if (retourAjout) majAjout(true);
}
// Fiche ingrédient refermée : la liste dessous reprend ses changements (panier, nom, icône…)
function finFicheIng() {
  if (!S.bq.detail) return;
  garderNote(); S.bq.detail = null; S.bq.suppr = null; fermerIconesIng();
  if (S.bq.ouvert) majBanque(); else render();
}

// Supprime tout de suite, avec « Annuler » pendant quelques secondes
// Supprimer : part aussi son icône perso (sinon reprise par une future recette du même id) et ses propositions du menu
function supprimer() {
  const r = S.recettes.find(x => x.id === $("#modal").dataset.recette);
  if (!r) return;
  const cle = "r:" + r.id, ico = PERSO[cle], propoAvant = S.propo.repas.slice();
  S.recettes = S.recettes.filter(x => x !== r);
  effacerRecette(r.id);
  if (ico) effacerIcone(cle);
  S.propo.repas = S.propo.repas.filter(p => p.id !== r.id);
  if (S.propo.repas.length !== propoAvant.length) sauverPropo();
  fermer(); render();
  toast("Recette supprimée", () => {
    S.recettes.push(r);
    ecrireRecette(r);
    if (ico) sauverIcone(cle, ico);
    if (S.propo.repas.length !== propoAvant.length) { S.propo.repas = propoAvant; sauverPropo(); }
    render();
  });
}

/* ---------- 6 bis-a. Listes déroulantes de l'appli ---------- */
// Une pastille qui déplie un panneau de choix, aux couleurs de Foodix (pas la liste du téléphone).
// Chaque liste a un identifiant et une « recette » dans LD :
//   lib (nom du tag), teinte, placeholder, plein (pleine largeur), vide (« — » = rien) ou null,
//   val() → valeur choisie, affiche(v) → texte affiché, items() → [{ v, t, g (groupe) }],
//   choisir(v), nouveau (« Nouvelle origine » : dernière ligne pour en taper une), ajouter(v), pied() → html en bas.
const LD = {};
let ldOuvert = null, ldSaisie = false;
function ld(id, conf) { LD[id] = conf; return htmlLd(id); }
function htmlLd(id) {
  const c = LD[id], v = c.val(), o = ldOuvert === id;
  const lib = v ? (c.lib && !c.plein ? `<span class="k">${esc(c.lib)} · </span>` : "") + esc(c.affiche ? c.affiche(v) : v) : `<span class="k">${esc(c.placeholder || c.lib)}</span>`;
  let h = `<div class="ld ${o ? "ouvert" : ""} ${c.plein ? "plein" : ""}" data-ld="${esc(id)}" data-teinte="${c.teinte || "accent"}">
    <button type="button" class="ld-b ${v ? "" : "vide"}" data-ld-b="${esc(id)}" aria-expanded="${o}">${icone("plus", "ld-plus")}<span class="v">${lib}</span>${icone("down", "ld-chev")}</button>`;
  if (o) {
    let g = null;
    const items = c.items().map(x => {
      const tete = x.g && x.g !== g ? `<div class="ld-g">${esc(x.g)}</div>` : ""; g = x.g;
      return tete + `<button type="button" class="ld-o ${x.v === v ? "on" : ""}" data-ld-v="${esc(x.v)}">${esc(x.t || x.v)}${x.v === v ? icone("check", "ld-ck") : ""}</button>`;
    }).join("");
    const nouv = !c.nouveau ? "" : ldSaisie
      ? `<div class="ld-nouv-l"><input data-ld-txt placeholder="${esc(c.nouveau)}" autocomplete="off" enterkeyhint="done"><button type="button" data-ld-ok aria-label="Ajouter">${icone("check")}</button></div>`
      : `<button type="button" class="ld-nouv" data-ld-nouv>${icone("plus")}${esc(c.nouveau)}</button>`;
    h += `<div class="ld-p"><div class="ld-l">${c.vide != null ? `<button type="button" class="ld-o aucun" data-ld-v="">${c.vide}</button>` : ""}${items}</div>${nouv}${c.pied ? c.pied() : ""}</div>`;
  }
  return h + `</div>`;
}
const elLd = id => document.querySelector(`.ld[data-ld="${CSS.escape(id)}"]`);
function majLd(id) {
  const el = elLd(id); if (!el) return;
  el.outerHTML = htmlLd(id);
  const n = elLd(id), p = n && n.querySelector(".ld-p");
  if (!p) return;
  // le panneau ne doit pas sortir de la fenêtre : il se cale à droite si besoin
  const cadre = (n.closest(".fiche, .cp-carte") || document.body).getBoundingClientRect(), r = p.getBoundingClientRect();
  if (r.right > cadre.right - 6) p.classList.add("droite");
  const champ = n.querySelector("[data-ld-txt]");
  if (champ) champ.focus(); else { const on = n.querySelector(".ld-o.on"); if (on) on.scrollIntoView({ block: "nearest" }); }
}
function fermerLd() { const id = ldOuvert; ldOuvert = null; ldSaisie = false; if (id) majLd(id); }
function ldValider() {
  const id = ldOuvert; if (!id) return;
  const c = LD[id], champ = elLd(id) && elLd(id).querySelector("[data-ld-txt]"), v = champ ? champ.value.trim() : "";
  ldOuvert = null; ldSaisie = false;
  if (v) { (c.ajouter || c.choisir)(v); vibrer("ajout"); }
  majLd(id);
}
// Clics sur une liste : true = géré. Toucher ailleurs ferme la liste ouverte (et le clic continue son chemin).
function clicLd(t) {
  const b = t.closest("[data-ld-b]");
  if (b) {
    const id = b.dataset.ldB, avant = ldOuvert;
    ldOuvert = avant === id ? null : id; ldSaisie = false;
    if (avant && avant !== id) majLd(avant);
    majLd(id); vibrer("pas"); return true;
  }
  const dans = t.closest(".ld");
  if (dans && ldOuvert && dans.dataset.ld === ldOuvert) {
    const o = t.closest("[data-ld-v]");
    if (o) { const id = ldOuvert; ldOuvert = null; LD[id].choisir(o.dataset.ldV); majLd(id); vibrer("pas"); return true; }
    if (t.closest("[data-ld-nouv]")) { ldSaisie = true; majLd(ldOuvert); return true; }
    if (t.closest("[data-ld-ok]")) { ldValider(); return true; }
    if (t.closest("[data-ld-txt], .ld-g, .ld-l")) return true;
    return false;  // un bouton du pied de la liste (data-act) : il continue
  }
  if (ldOuvert) fermerLd();
  return false;
}
// Couleur et nom de chaque tag
const TEINTES = { categorie: "neutre", saison: "ambre", origine: "bleu", preparation: "prune", alcool: "bleu", alcoolBase: "ambre", verre: "prune", methode: "accent" };
const NOMS_TAG = { categorie: "Catégorie", saison: "Saison", origine: "Origine", preparation: "Préparation", alcool: "Alcool", alcoolBase: "Base", verre: "Verre", methode: "Méthode" };
const NOUV_TAG = { categorie: "Nouvelle catégorie", origine: "Nouvelle origine", preparation: "Nouvelle préparation", alcoolBase: "Autre alcool", verre: "Autre verre", methode: "Autre méthode" };
// Tags réservés aux cocktails, avec des valeurs proposées d'office
const TAGS_CK = ["alcool", "alcoolBase", "verre", "methode"];
const PROPOSES = { alcool: ["Avec alcool", "Sans alcool"], alcoolBase: ["Rhum", "Gin", "Vodka", "Tequila", "Whisky"], verre: ["Highball", "Tumbler", "Coupe", "Flûte", "Verre à vin"], methode: ["Shaker", "Cuillère", "Direct", "Blender"] };
const sansAlcool = r => /^sans/.test(norm(r.alcool));
const ETIQUETTES = [["vege", "leaf", "Végé"], ["prep", "box", "Lunchbox"], ["date", "glass", "Invités"], ["luxe", "couronne", "Luxe"]];

/* ---------- 6 bis. Formulaire (ajouter, modifier, dupliquer) ---------- */
// Le formulaire travaille sur un brouillon : rien n'est enregistré avant « Enregistrer ».
// Les pastilles et les cases changent juste leur allure à l'écran ; au moment
// d'enregistrer, on relit tout le formulaire d'un coup (lireFormulaire).

// Valeurs proposées en pastilles : celles déjà utilisées, les plus fréquentes d'abord
function valeursDe(k, actuelle) {
  const n = {};
  S.recettes.forEach(r => { if (r[k]) n[r[k]] = (n[r[k]] || 0) + 1; });
  const liste = Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b, "fr"));
  liste.push(...(k === "categorie" ? ["desserts", "cocktails"].map(nomCat) : PROPOSES[k] || []).filter(v => !liste.some(x => norm(x) === norm(v))));
  // la valeur déjà choisie passe en tête, pour être visible sans faire défiler
  return actuelle ? [actuelle, ...liste.filter(v => v !== actuelle)] : liste;
}
const SAISONS = ["Aucune", "Été", "Hiver"];

// Un tag du formulaire : liste déroulante de l'appli. Les valeurs vivent dans S.fo jusqu'à « Enregistrer ».
function ldTag(k) {
  return ld("fo-" + k, {
    lib: NOMS_TAG[k], teinte: TEINTES[k], vide: "—",
    val: () => S.fo.v[k] || "",
    items: () => { const l = k === "saison" ? SAISONS.slice() : valeursDe(k), v = S.fo.v[k]; if (v && !l.includes(v)) l.push(v); return l.map(x => ({ v: x })); },
    choisir: v => {
      S.fo.v[k] = v;
      if (k === "categorie") majFoCk();
      if (k === "alcoolBase" && v) { S.fo.v.alcool = "Avec alcool"; majLd("fo-alcool"); }
      if (k === "alcool" && sansAlcool({ alcool: v })) { S.fo.v.alcoolBase = ""; majLd("fo-alcoolBase"); }
    },
    nouveau: NOUV_TAG[k] || null,
    pied: k === "categorie" ? () => `<div class="ld-pied"><button type="button" class="ld-var ${S.fo.famille ? "rempli" : ""}" data-act="fo-variante">${icone("branche")}<span>${S.fo.famille ? texteVariante() : "Variante d'un autre plat…"}</span></button></div>` : null
  });
}
// Tags de cocktail : seulement si la catégorie en est une
const htmlFoCk = () => estCocktail(S.fo.v) ? TAGS_CK.map(ldTag).join("") : "";
function majFoCk() { const el = $("#fo-ck"); if (el) { el.innerHTML = htmlFoCk(); el.hidden = !el.innerHTML; } }
// Variante : sous le nom (« Variante de Curry · Poulet »), réglée dans un petit encadré en haut du formulaire
const texteVariante = () => `Variante de <b>${esc(S.fo.famille)}</b>${S.fo.variante ? " · " + esc(S.fo.variante) : ""}`;
const htmlSousTitre = () => S.fo.famille ? `<button type="button" class="fo-sous" data-act="fo-variante">${icone("branche")}<span>${texteVariante()}</span></button>` : "";
function majSousTitre() { const el = $("#fo-sous"); if (el) el.innerHTML = htmlSousTitre(); }
function familles() {
  const l = [...new Set(S.recettes.map(x => x.famille).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  if (S.fo.famille && !l.includes(S.fo.famille)) l.push(S.fo.famille);
  return l;
}
function htmlVariante() {
  return `<div class="fo-var" id="fo-var"><div class="fo-var-hd">${icone("branche")}<span>Variante d'un autre plat</span></div>
    <div class="fo-var-l">${ld("fo-famille", { lib: "Famille", placeholder: "Famille", teinte: "accent", vide: null,
      val: () => S.fo.famille || "", items: () => familles().map(x => ({ v: x })),
      choisir: v => { S.fo.famille = v; majSousTitre(); majPiedVariante(); }, nouveau: "Nouvelle famille" })}
      <input class="saisie" id="f-variante" placeholder="ex. Végé" value="${esc(S.fo.variante)}" autocomplete="off" enterkeyhint="done" aria-label="Nom de la variante"></div>
    <div class="fo-var-pied" id="fo-var-pied">${piedVariante()}</div></div>`;
}
const piedVariante = () => `${S.fo.famille ? `<button type="button" class="lien-g" data-act="fo-sans-var">Ce n'est pas une variante</button>` : "<span></span>"}
  <button type="button" class="btn pri fo-ok" data-act="fo-var-ok">${icone("check")}OK</button>`;
function majPiedVariante() { const el = $("#fo-var-pied"); if (el) el.innerHTML = piedVariante(); }
function ouvrirVariante() {
  fermerLd();
  if (!$("#fo-var")) $(".fo-corps").insertAdjacentHTML("afterbegin", htmlVariante());
  $(".fo-corps").scrollTop = 0;
}
function fermerVariante() { if (ldOuvert === "fo-famille") fermerLd(); const el = $("#fo-var"); if (el) el.remove(); majSousTitre(); }

// Icône choisie dans le formulaire : gardée de côté jusqu'à « Enregistrer » (undefined = pas touchée, null = icône par défaut)
let iconeForm;
const imgForm = r => {
  const ico = iconeForm !== undefined ? iconeForm : r.id && PERSO["r:" + r.id];
  return ico && styleIcones() === "perso" || iconeForm ? `<img class="px ${ico.pixel ? "" : "lisse "}dish" src="${ico.src}" width="30" height="30" alt="">` : brut(() => dishImg(r, 30));
};
function atelierFormulaire() {
  const r = lireFormulaire(), avant = iconeForm !== undefined ? iconeForm : (r.id && PERSO["r:" + r.id]) || null;
  const maj = () => { const b = $(".fo-plat"); if (b) b.innerHTML = imgForm(r) + `<span class="crayon">${icone("pen")}</span>`; };
  ouvrirAtelier({ nom: r.nom || "Nouvelle recette", recette: r, actuel: avant, toast,
    mes: [...new Set(Object.values(PERSO).map(x => x.p && x.p.web && x.p.web.src).filter(Boolean))],
    garder: ico => { iconeForm = ico; maj(); }, effacer: () => { iconeForm = null; maj(); } });
}
function ouvrirFormulaire(brouillon, titre) {
  iconeForm = undefined;
  const r = brouillon;
  S.fo = { v: Object.fromEntries(["categorie", "saison", "origine", "preparation", ...TAGS_CK].map(k => [k, r[k] || ""])), famille: r.famille || "", variante: r.variante || "" };
  ldOuvert = null; ldSaisie = false;
  const niveaux = Object.keys(NIVEAUX).map(k => `<div class="niv"><span class="lbl">${{ prix: "Prix", difficulte: "Difficulté", temps: "Temps", maitrise: "Maîtrise" }[k]}</span>
    <span class="seg" data-niv="${k}">${NIVEAUX[k].map((l, i) => `<button type="button" class="${r[k] === i + 1 ? "on" : ""}" data-v="${i + 1}">${l}</button>`).join("")}</span></div>`).join("");
  const m = $("#modal");
  m.dataset.form = "1";
  if (r.id) m.dataset.recette = r.id; else delete m.dataset.recette;
  if (estPC()) {
    m.innerHTML = formPC(r, titre); m.brouillon = r;
    brancherFormPC(); majSource(); majCadre();
    m.depart = JSON.stringify(lireFormulaire());
    if (!r.id) $(r.nom ? "#f-ings-t" : "#f-nom").focus();
    return;
  }
  // En-tête et pied fixes, seul le milieu défile
  m.innerHTML = `<div class="voile"><div class="fiche form fo" role="dialog" aria-label="${titre}">
    <div class="fo-hd"><button type="button" class="fo-plat bqf-ic fi-ic" data-act="form-icone" aria-label="Changer l'icône">${imgForm(r)}<span class="crayon">${icone("pen")}</span></button>
      <div class="fo-titre"><small>${titre}</small><input id="f-nom" value="${esc(r.nom)}" placeholder="Nom de la recette" autocomplete="off" aria-label="Nom"><div id="fo-sous">${htmlSousTitre()}</div></div>
      <button type="button" class="ib fo-etoile ${r.favori ? "on" : ""}" data-case="favori" aria-label="Favori" title="Favori">${icone("star")}</button>
      <button type="button" class="ib" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    <div class="fo-corps">
      <div class="fo-tags">${ldTag("categorie")}</div>
      <div class="fo-tags" id="fo-ck" ${estCocktail(r) ? "" : "hidden"}>${htmlFoCk()}</div>
      <div class="fo-bsc">${ETIQUETTES.map(([k, i, t]) => `<button type="button" class="bsc ${r[k] ? "on" : ""}" data-case="${k}" data-teinte="${k}">${icone(i)}${t}</button>`).join("")}</div>
      <div class="fo-sec"><div class="fo-sec-t">Ingrédients<span class="fo-portions"><span>pour</span><button type="button" data-act="portions" data-v="-1" aria-label="Moins">−</button><b id="f-portions">${r.portions || 2}</b><button type="button" data-act="portions" data-v="1" aria-label="Plus">+</button></span></div>
        <div class="ingl" id="f-ings">${(r.ingredients || []).map(t => ligneIngredient(t)).join("")}${ligneIngredient("", true)}</div></div>
      <div class="fo-sec"><div class="fo-sec-t">Étapes</div>
        <div class="ingl etl" id="f-etapes">${etapesDe(r).map(e => ligneEtape(e)).join("")}${ligneEtape(null, true)}</div></div>
      <button type="button" class="fo-pd" data-act="plus" aria-expanded="false"><span><span class="lib">Plus de détails</span>${icone("down")}</span></button>
      <div id="f-plus" class="fo-plus" hidden>
        <div class="fo-tags">${ldTag("saison")}${ldTag("origine")}${ldTag("preparation")}</div>
        <div class="fo-niv">${niveaux}</div>
        <div class="fo-notes">
          <div class="fo-src"><button type="button" class="lrd-b" data-act="lrd" aria-expanded="false">${icone("book")}<span id="f-src-t"></span>${icone("down")}</button><label id="f-page-l" hidden>p.<input class="saisie" id="f-page" inputmode="numeric" value="${esc(r.page)}" aria-label="Page"></label>
            <input type="hidden" id="f-source" value="${esc(r.source)}"></div>
          <div class="lrd" hidden><input class="saisie lrd-q" id="f-src-q" placeholder="Livre, personne…" aria-label="Chercher ou écrire une source" enterkeyhint="done"><div class="lrd-l"></div></div>
          <input class="saisie" id="f-lien" type="url" placeholder="Lien vers la recette" value="${esc(r.lien)}" aria-label="Lien">
          <textarea class="saisie" id="f-notes" rows="2" placeholder="Notes : astuces, ce qui a plu…" aria-label="Notes">${esc(r.notes)}</textarea></div>
      </div>
    </div>
    <div class="fo-pied" id="fo-pied">${piedFormulaire()}</div>
  </div></div>`;
  m.brouillon = r; // gardé à côté du formulaire jusqu'à l'enregistrement
  rendreTriable($("#f-ings"), ".li:not(.ajout)", $(".fo-corps"));
  majSections(); majSource();
  $("#f-ings").addEventListener("pointerup", () => setTimeout(() => { const aj = $("#f-ings .li.ajout"); if (aj && aj.nextElementSibling) $("#f-ings").appendChild(aj); majSections(); }, 30));
  rendreTriable($("#f-etapes"), ".le:not(.ajout)", $(".fo-corps"));
  majIcEtapes();
  $("#f-etapes").addEventListener("pointerup", () => setTimeout(() => { const aj = $("#f-etapes .le.ajout"); if (aj && aj.nextElementSibling) $("#f-etapes").appendChild(aj); }, 30));
  // une ombre sous l'en-tête dès qu'on fait défiler
  const corps = $(".fo-corps"), hd = $(".fo-hd");
  corps.addEventListener("scroll", () => hd.classList.toggle("ombre", corps.scrollTop > 4), { passive: true });
  m.depart = JSON.stringify(lireFormulaire());  // pour savoir si quelque chose a changé en fermant
  if (!r.id) $("#f-nom").focus();
}
const piedFormulaire = () => `<button type="button" class="btn ghost" data-act="fermer">Annuler</button><button type="button" class="btn pri" data-act="enregistrer">Enregistrer</button>`;
const formModifie = () => $("#modal").dataset.form && $("#modal").depart && JSON.stringify(lireFormulaire()) !== $("#modal").depart;
// Fermer avec des changements : même question à 3 boutons que dans toutes les applis (garde-fiche.js)
function demanderAbandon() {
  GardeFiche.demander().then(r => {
    if (r === "enregistrer") $('#modal [data-act="enregistrer"]')?.click();
    else if (r === "jeter") fermer();
  });
}

// Une ligne d'ingrédient : poignée pour glisser, dessin, texte, croix
// La dernière ligne (« ajout ») est toujours vide : on y tape, elle devient une vraie ligne et une nouvelle case vide attend dessous.
// Une section (« # Sauce ») : son nom se tape dans la ligne. Une sous-recette ([Pâte brisée]) : ligne discrète avec un livre orange.
const ligneIngredient = (txt = "", ajout = false) => {
  if (!ajout && estSection(txt)) return ligneSection(nomSection(txt));
  const b = !ajout && sousRecette(txt);
  if (b) return `<div class="li sous"><span class="poignee" aria-label="Déplacer">${icone("grip")}</span>${icone("book", "li-livre")}
    <span class="li-nom">${esc(b.nom)}<small>${estBase(b) ? "sous-recette" : "plat"}</small></span><input type="hidden" value="${esc(txt)}"><button type="button" class="ib" data-act="retirer-ing" aria-label="Retirer">${icone("x")}</button></div>`;
  return `<div class="li ${ajout ? "ajout" : ""} ${estOptionnel(txt) ? "opt" : ""}"><span class="poignee" aria-label="Déplacer">${icone("grip")}</span>
  <span class="li-plus">${icone("plus")}</span>${dessinIng(txt)}<input value="${esc(txt)}" placeholder="${ajout ? "Ajouter un ingrédient" : "ex. 250 g pâtes"}" autocomplete="off" enterkeyhint="next">${etiquetteIng(txt)}${ajout ? `<button type="button" class="fo-sect-b" data-act="ajout-section">${icone("plus")}Section</button>` : ""}<button type="button" class="ib" data-act="retirer-ing" aria-label="Retirer">${icone("x")}</button></div>`;
};
// « ou » / « opt. » : petite étiquette discrète au bout de la ligne
const etiquetteIng = t => `<span class="li-tag">${alternatives(t) ? "ou" : ""}${alternatives(t) && estOptionnel(t) ? " · " : ""}${estOptionnel(t) ? "opt." : ""}</span>`;
const ligneSection = (nom = "") => `<div class="li sect"><span class="poignee" aria-label="Déplacer">${icone("grip")}</span>
  <input class="sect-nom" value="${esc(nom)}" placeholder="Nom de la section (ex. Sauce)" autocomplete="off" enterkeyhint="next" aria-label="Nom de la section"><button type="button" class="ib" data-act="retirer-ing" aria-label="Retirer la section">${icone("x")}</button></div>`;
// Les ingrédients qui suivent une section sont décalés d'un cran (jusqu'à la section suivante)
function majSections() {
  let dans = false;
  document.querySelectorAll("#f-ings > .li").forEach(li => {
    if (li.classList.contains("sect")) { dans = true; return; }
    li.classList.toggle("dans", dans && !li.classList.contains("ajout"));
  });
}
// La ligne d'ajout reçoit du texte : elle devient une ligne normale, une nouvelle ligne d'ajout se place en bas
function activerLigneAjout(li) {
  vibrer("pas");
  li.classList.remove("ajout");
  li.querySelector("input").placeholder = "ex. 250 g pâtes";
  const bs = li.querySelector(".fo-sect-b"); if (bs) bs.remove();
  $("#f-ings").insertAdjacentHTML("beforeend", ligneIngredient("", true));
  majSections();
}
// « + Section » : une ligne de section juste avant la case d'ajout ; ce qu'on tape ensuite va dedans
function ajouterSection() {
  const aj = $("#f-ings .li.ajout");
  aj.insertAdjacentHTML("beforebegin", ligneSection());
  majSections(); vibrer("pas");
  aj.previousElementSibling.querySelector("input").focus();
}
function dessinIng(txt) {
  const it = parseItem(txt);
  return imgIng(txt || "sachet", 18);
}
// Sous la ligne en cours de saisie : les ingrédients de la banque qui ressemblent à ce qu'on tape.
// Toucher l'un d'eux remplace le nom (la quantité tapée reste) : pas de « tomate » et « tomates » en double.
const ecritures = () => banque().filter(e => !e.menage).flatMap(e => [e, ...(e.vars || []).filter(v => v.e || e.parVar[v.n])
  .map(v => { const nom = ecrit(e, v); return Object.assign({}, e, { nom, court: nom, cle: cleBrute(nom), recettes: e.parVar[v.n] || [] }); })]);
function majSuggIng(li) {
  document.querySelectorAll(".sugg-ing").forEach(x => x.remove());
  if (!li) return;
  const it = parseItem(li.querySelector("input").value);
  if (!it || norm(it.name).length < 2) return;
  const q = norm(it.name);
  const bases = S.recettes.filter(b => estBase(b) && norm(b.nom).includes(q)).slice(0, 2);
  const l = ecritures().filter(e => norm(e.court) !== q && (norm(e.court).includes(q) || e.cle === it.key))
    .sort((a, b) => (a.cle === it.key ? 0 : 1) - (b.cle === it.key ? 0 : 1) || (norm(a.court).startsWith(q) ? 0 : 1) - (norm(b.court).startsWith(q) ? 0 : 1) || b.recettes.length - a.recettes.length || parNom(a, b)).slice(0, 5 - bases.length);
  if (!l.length && !bases.length) return;
  // ce qui est déjà sur une autre ligne de la recette
  const ici = new Set([...document.querySelectorAll("#f-ings .li:not(.sect) input")].filter(i => i.closest(".li") !== li).map(i => { const x = parseItem(i.value); return x && x.key; }));
  const box = document.createElement("div");
  box.className = "sugg-ing";
  box.innerHTML = l.map(e => `<button type="button" class="sg ${ici.has(e.cle) ? "ici" : ""}" data-sugg-ing="${esc(e.court)}">${imgIng(e.court, 18)}<span>${esc(e.court)}</span>${ici.has(e.cle) ? "<small>déjà dans la recette</small>" : ""}</button>`).join("")
    + bases.map(b => `<button type="button" class="sg base" data-sugg-base="${esc(b.nom)}">${icone("book")}<span>${esc(b.nom)}</span><small>sous-recette</small></button>`).join("");
  li.appendChild(box);
  // au-dessus de la ligne, sauf s'il n'y a pas la place (on la met alors dessous)
  const zone = li.closest(".fo-corps");
  if (zone && li.getBoundingClientRect().top - zone.getBoundingClientRect().top < box.offsetHeight + 8) box.classList.add("dessous");
}
function choisirSuggIng(btn) {
  const li = btn.closest(".li"), champ = li.querySelector("input");
  const txt = champ.value.trimEnd(), it = parseItem(txt);
  champ.value = (it ? txt.slice(0, txt.length - it.name.length) : "") + btn.dataset.suggIng;
  li.querySelector("img").outerHTML = dessinIng(champ.value);
  majSuggIng(null);
  champ.focus();
}
function ajouterIngredient(apres) {
  if (apres && apres.classList.contains("ajout")) return;  // Entrée sur la ligne d'ajout vide : rien à faire
  const suiv = apres && apres.nextElementSibling;
  if (suiv && suiv.classList.contains("ajout")) { suiv.querySelector("input").focus(); return; }
  const tmp = document.createElement("div");
  tmp.innerHTML = ligneIngredient();
  const ligne = tmp.firstElementChild;
  if (apres) apres.after(ligne); else $("#f-ings").appendChild(ligne);
  majSections();
  ligne.querySelector("input").focus();
}

// Relit tout le formulaire et renvoie la recette complète
function lireFormulaire() {
  const r = Object.assign({}, $("#modal").brouillon);
  r.nom = $("#f-nom").value.trim();
  Object.keys(S.fo.v).forEach(k => { const v = (S.fo.v[k] || "").trim(); if (v) r[k] = v; else delete r[k]; });
  document.querySelectorAll("#modal [data-case]").forEach(b => { r[b.dataset.case] = b.classList.contains("on"); });
  document.querySelectorAll("[data-niv]").forEach(g => {
    const on = g.querySelector("button.on");
    if (on) r[g.dataset.niv] = +on.dataset.v; else delete r[g.dataset.niv];
  });
  r.portions = +$("#f-portions").textContent || 2;
  const ings = estPC() ? lireIngsPC() : [...document.querySelectorAll("#f-ings > .li")].map(li => {
    const v = li.querySelector("input").value.trim();
    return li.classList.contains("sect") ? (v ? "# " + v : "") : v;
  }).filter(Boolean);
  // Ingrédients touchés : ce ne sont plus des « suggestions »
  if (ings.join("|") !== (r.ingredients || []).join("|")) r.ingredientsSource = "app";
  r.ingredients = ings;
  const fa = (S.fo.famille || "").trim(), va = (S.fo.variante || "").trim();
  if (fa) r.famille = fa; else delete r.famille;
  if (fa && va) r.variante = va; else delete r.variante;
  const lien = $("#f-lien").value.trim(), notes = $("#f-notes").value.trim();
  if (lien) r.lien = lien; else delete r.lien;
  if (notes) r.notes = notes; else delete r.notes;
  lireSource(r);
  const et = estPC() ? lireEtapesPC() : lireEtapes();
  if (et.length) r.etapes = et; else delete r.etapes;
  return r;
}

// Recette sans ingrédient ou nom déjà pris : on prévient, et un 2e appui sur Enregistrer (dans les 8 s) confirme
let aConfirmer = null;
function enregistrer(suite) {   // suite = PC, « Enregistrer et suivante »
  const r = lireFormulaire();
  if (!r.nom) { toast("Il faut un nom"); $("#f-nom").focus(); return; }
  const doute = S.recettes.some(x => x.id !== r.id && norm(x.nom) === norm(r.nom)) ? "Ce nom existe déjà"
    : !(r.ingredients || []).length ? "Aucun ingrédient" : null;
  if (doute) {
    const cle = doute + "|" + norm(r.nom);
    if (!aConfirmer || aConfirmer.cle !== cle || Date.now() - aConfirmer.t > 8000) {
      aConfirmer = { cle, t: Date.now() };
      vibrer("retire"); return toast(doute + " : touche encore Enregistrer pour confirmer");
    }
  }
  aConfirmer = null;
  if (!r.id) {
    // Nouvelle recette : identifiant tiré du nom, sans doublon
    const test = r.deTest && testDe(r.deTest);
    r.id = test ? test.id : nouvelId(r.nom);
    delete r.deTest;
    if (test) effacerTest(test);   // fiche et photos : recopiées, elles partent
    S.recettes.push(r);
  } else {
    S.recettes = S.recettes.map(x => x.id === r.id ? r : x);
  }
  // Première variante d'une recette seule : l'original rejoint la famille (variante « Classique » si rien n'est dit)
  if (r.varianteDe) {
    const o = recette(r.varianteDe);
    if (o && !o.famille && r.famille) { o.famille = r.famille; o.variante = o.variante || "Classique"; ecrireRecette(o); }
    delete r.varianteDe;
  }
  ecrireRecette(r);
  if (iconeForm) { sauverIcone("r:" + r.id, iconeForm); if (styleIcones() !== "perso") { ecrireLocal("fx-icones", "perso"); appliquerIcones(); } }
  else if (iconeForm === null && PERSO["r:" + r.id]) effacerIcone("r:" + r.id);
  iconeForm = undefined;
  vibrer("ajout");
  render();
  if (suite === true) ouvrirFormulaire(Object.assign(vierge(), { categorie: r.categorie || "" }, r.luxe ? { luxe: true } : {}), "Nouvelle recette");
  else ouvrirFiche(r.id);
  toast("Enregistré");
}

const vierge = (nom = "") => ({ nom, categorie: "Plat complet", vege: false, favori: false, prep: false, date: false, portions: 2, ingredients: [], ingredientsSource: "app" });
function nouvelle(nom = "") { ouvrirFormulaire(vierge(nom), "Nouvelle recette"); }
const nouvelleLuxe = (nom = "") => ouvrirFormulaire(Object.assign(vierge(nom), { luxe: true }), "Nouvelle recette");
const nouvelleSect = (k, nom = "") => ouvrirFormulaire(Object.assign(vierge(nom), { categorie: nomCat(k) }), k === "desserts" ? "Nouveau dessert" : "Nouveau cocktail");
function modifier() {
  const r = S.recettes.find(x => x.id === $("#modal").dataset.recette);
  if (r) ouvrirFormulaire(JSON.parse(JSON.stringify(r)), "Modifier");
}
// « Nouvelle variante » : une copie rangée dans la même famille (la famille est créée si la recette n'en avait pas)
function nouvelleVariante() {
  const r = S.recettes.find(x => x.id === $("#modal").dataset.recette);
  if (!r) return;
  const copie = JSON.parse(JSON.stringify(r));
  delete copie.id; delete copie.maj; delete copie.variante;
  copie.famille = r.famille || r.nom;
  copie.nom = copie.famille + " (variante)";
  copie.varianteDe = r.id; delete copie.averif;
  ouvrirFormulaire(copie, "Nouvelle variante");
  ouvrirVariante();
  $("#f-variante").focus();
}
function dupliquer() {
  const r = S.recettes.find(x => x.id === $("#modal").dataset.recette);
  if (!r) return;
  const copie = JSON.parse(JSON.stringify(r));
  delete copie.id; delete copie.maj; delete copie.averif;
  copie.nom = r.nom + " (copie)";
  ouvrirFormulaire(copie, "Nouvelle recette");
}

// Clics à l'intérieur du formulaire qui ne font que changer l'allure des boutons
function clicFormulaire(t) {
  const cas = t.closest("[data-case]");
  if (cas) { vibrer(cas.classList.toggle("on") ? "coche" : "decoche"); return true; }
  const niv = t.closest("[data-niv] button");
  if (niv) {
    const etait = niv.classList.contains("on");
    niv.parentElement.querySelectorAll("button").forEach(b => b.classList.remove("on"));
    if (!etait) niv.classList.add("on");
    vibrer(etait ? "decoche" : "pas");
    return true;
  }
  return false;
}

/* ---------- Glisser-déposer qui suit le doigt (modèle : Stuff to go) ----------
   On attrape une ligne par sa poignée : elle suit le doigt pixel par pixel,
   et les autres lignes s'écartent en douceur pour lui faire de la place. */
function rendreTriable(conteneur, selecteur, zoneDefile) {
  conteneur.addEventListener("pointerdown", e => {
    const prise = e.target.closest(".poignee");
    const ligne = prise && prise.closest(selecteur);
    if (!ligne) return;
    e.preventDefault();
    const doigt = e.pointerId; // on ne suit que ce doigt-là
    // Où le doigt a attrapé la ligne : on garde ce décalage pour qu'elle reste « collée » au doigt
    const prisA = e.clientY - ligne.getBoundingClientRect().top;
    let decalage = 0, dernierY = e.clientY;
    ligne.classList.add("glisse");
    ligne.style.pointerEvents = "none"; // pour « voir » la ligne qui est sous le doigt
    ligne.style.transition = "box-shadow .12s";
    const suivre = () => {
      const vraieHaut = ligne.getBoundingClientRect().top - decalage;
      decalage = dernierY - prisA - vraieHaut;
      ligne.style.transform = `translateY(${decalage}px) scale(1.03)`;
    };
    // Change la ligne de place et fait glisser en douceur celles qui bougent
    // (technique « FLIP » : on note où elles étaient, on déplace, on anime depuis l'ancienne place)
    const deplacer = action => {
      const avant = new Map([...conteneur.querySelectorAll(selecteur)].filter(x => x !== ligne).map(x => [x, x.getBoundingClientRect().top]));
      action();
      for (const [x, haut] of avant) {
        const ecart = haut - x.getBoundingClientRect().top;
        if (ecart && x.animate) x.animate([{ transform: `translateY(${ecart}px)` }, { transform: "none" }], { duration: 160, easing: "ease-out" });
      }
      suivre();
    };
    const bouger = ev => {
      if (ev.pointerId !== doigt) return;
      ev.preventDefault();
      dernierY = ev.clientY;
      // Défilement automatique près des bords de la fiche
      const z = zoneDefile.getBoundingClientRect();
      if (ev.clientY < z.top + 50) zoneDefile.scrollBy(0, -10);
      else if (ev.clientY > z.bottom - 50) zoneDefile.scrollBy(0, 10);
      suivre();
      const sous = document.elementFromPoint(ev.clientX, ev.clientY);
      const cible = sous && sous.closest(selecteur);
      if (!cible || cible === ligne || !conteneur.contains(cible)) return;
      const r = cible.getBoundingClientRect();
      const apres = ev.clientY > r.top + r.height / 2;
      if (apres && cible.nextElementSibling !== ligne) deplacer(() => cible.after(ligne));
      else if (!apres && cible.previousElementSibling !== ligne) deplacer(() => cible.before(ligne));
    };
    const lacher = ev => {
      if (ev.pointerId !== doigt) return;
      document.removeEventListener("pointermove", bouger);
      document.removeEventListener("pointerup", lacher);
      document.removeEventListener("pointercancel", lacher);
      // La ligne se « pose » en douceur à sa nouvelle place
      ligne.style.transition = "transform .15s ease-out";
      ligne.style.transform = "translateY(0) scale(1)";
      setTimeout(() => {
        ligne.classList.remove("glisse");
        ligne.style.transform = ligne.style.transition = ligne.style.pointerEvents = "";
      }, 160);
    };
    document.addEventListener("pointermove", bouger, { passive: false });
    document.addEventListener("pointerup", lacher);
    document.addEventListener("pointercancel", lacher);
  });
}

/* ---------- 6 ter. Recettes de luxe et À tester (1.6.0) ----------
   Luxe : une vraie recette avec r.luxe ; absente de la liste normale et du tirage.
   À tester : S.tests, rangé à part de S.recettes, pour que banque, tirage, filtres et variantes l'ignorent d'office.
   Adopter crée la recette avec le MÊME identifiant : les menus qui la citent continuent de marcher. */
// Desserts et Cocktails (2.1.0) : pas de champ à eux, la catégorie suffit. Luxe l'emporte (une recette = une seule section).
const estDessert = r => /dessert/.test(norm(r && r.categorie)), estCocktail = r => /cocktail/.test(norm(r && r.categorie));
const sectionDe = r => r.luxe ? "luxe" : estDessert(r) ? "desserts" : estCocktail(r) ? "cocktails" : "";
// Nom exact de la catégorie : celle déjà utilisée (« Desserts »…), sinon la nôtre
const nomCat = k => (S.recettes.find(r => (k === "desserts" ? estDessert : estCocktail)(r)) || { categorie: k === "desserts" ? "Dessert" : "Cocktail" }).categorie;
const courantes = () => S.recettes.filter(r => !sectionDe(r));
// Ajout à la main au menu : les plats ; desserts, cocktails et luxe seulement si on les cherche
const auMenuOk = (r, q) => estPlat(r) || !!(q && sectionDe(r));
const testDe = id => S.tests.find(t => t.id === id);
const hoteDe = l => { try { return new URL(l).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
const titreTest = t => t.nom || (t.notes || "").split("\n")[0].trim().slice(0, 60) || hoteDe(t.lien) || "Sans nom";
const commeRecette = t => t && Object.assign({}, t, { nom: titreTest(t), categorie: "", ingredients: t.ingredients || [], portions: t.portions || 2 });
const photosDe = t => (t.photos || []).map(id => S.photos[id]).filter(Boolean);
const MAX_PHOTOS = 5;
const idPhoto = () => "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Sections de Carnet : [nom, icône, couleur d'origine (data-teinte)]. Couleur réglable : S.prefs.sectC
const SECTS = { plats: ["Plats", "casserole", "prep"], desserts: ["Desserts", "gateau", "date"], cocktails: ["Cocktails", "cocktail", "bleu"], luxe: ["Luxe", "couronne", "ambre"], tester: ["À tester", "fiole", "prune"], astuces: ["Astuces", "ampoule", "accent"] };
const COULEURS_SECT = [["prep", "Orange"], ["date", "Rose"], ["bleu", "Bleu"], ["ambre", "Jaune"], ["prune", "Violet"], ["accent", "Vert"]];
const teinteSect = k => { const c = (S.prefs.sectC || {})[k]; return COULEURS_SECT.some(x => x[0] === c) ? c : SECTS[k][2]; };
let sectAvant = null;   // Astuces : la flèche ramène à la section d'où on vient
function ouvrirSect(k) {
  if (k === "plats") k = null;
  if (estPC()) return allerPC(k || "recettes");
  if (S.bq.ouvert) fermerBanque();
  if (k === "astuces" && S.sect !== k) sectAvant = S.sect;
  S.sect = k; S.qs = "";
  if (S.onglet !== "recettes") { S.onglet = "recettes"; ecrireLocal("fx-onglet", "recettes"); }
  render(); window.scrollTo(0, 0); $("#main").scrollTop = 0;
  if (animOK()) $("#main").animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: DOUX });
}
function fermerSect() { if (estPC()) return allerPC("recettes"); S.sect = S.sect === "astuces" ? sectAvant : null; S.qs = ""; render(); window.scrollTo(0, 0); }
// Onglet Carnet : le livre + la petite icône de la section
function majIcCarnet() {
  const k = S.sect || "plats", p = $("#ic-carnet"); if (!p) return;
  p.dataset.teinte = teinteSect(k);
  if (p.dataset.s !== k) { p.dataset.s = k; p.innerHTML = icone(SECTS[k][1]); p.parentElement.parentElement.setAttribute("aria-label", "Carnet : " + SECTS[k][0]); }
}
// Réglages › Couleurs des sections (synchronisé, comme l'ordre des catégories)
function ouvrirCouleursSect() {
  $("#modal").innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche" role="dialog" aria-label="Couleurs des sections">
    <button class="retour" data-act="reglages">‹ Réglages</button>
    <h2 class="titre-r">Couleurs des sections</h2>
    <div class="cs-l">${Object.entries(SECTS).map(([k, [nom, ic]]) => `<div class="cs" data-teinte="${teinteSect(k)}"><i>${icone(ic)}</i><span>${nom}</span><div role="group" aria-label="${nom}">${COULEURS_SECT.map(([c, n]) => `<button data-act="sect-couleur" data-v="${k}:${c}" data-teinte="${c}" class="${teinteSect(k) === c ? "on" : ""}" aria-label="${n}" aria-pressed="${teinteSect(k) === c}"></button>`).join("")}</div></div>`).join("")}</div>
    <button class="btn" data-act="sect-couleur" data-v="" style="align-self:flex-start">${icone("refresh")}Couleurs d'origine</button>
  </div></div>`;
}
function changerCouleurSect(v) {
  const [k, c] = v.split(":");
  // valeurs explicites partout : en « merge », Firestore ne retirerait pas une clé absente
  S.prefs.sectC = Object.fromEntries(Object.keys(SECTS).map(s => [s, !v ? SECTS[s][2] : s === k ? c : teinteSect(s)]));
  sauverPrefs(); vibrer("pas"); render(); sansAnim(ouvrirCouleursSect);
}
const ligneSect = (r, sous) => `<button class="ligne" data-fiche="${esc(r.id)}">${dishImg(r, 28)}<span class="nm">${esc(r.nom)}${sous ? `<small>${esc(sous)}</small>` : ""}</span>
  <span class="ri">${r.favori ? icone("star", "fav") : ""}${r.vege ? icone("leaf", "acc") : ""}${r.prep ? icone("box", "lb") : ""}${r.date ? icone("glass", "inv") : ""}</span></button>`;
// Filtres de Cocktails : avec / sans alcool, puis les alcools de base présents
const avecAlcool = r => !sansAlcool(r) && !!(r.alcool || r.alcoolBase);
const passeCk = r => { const f = S.ck; return (!f.alcool || (f.alcool === "sans" ? sansAlcool(r) : avecAlcool(r))) && (!f.base || norm(r.alcoolBase) === norm(f.base)); };
function htmlFiltresCk() {
  const l = S.recettes.filter(r => sectionDe(r) === "cocktails"), f = S.ck, bases = [...new Map(l.filter(r => r.alcoolBase).map(r => [norm(r.alcoolBase), r.alcoolBase])).values()].sort((a, b) => a.localeCompare(b, "fr"));
  if (f.base && !bases.some(b => norm(b) === norm(f.base))) f.base = "";
  const b = (k, v, t) => `<button class="chip ${f[k] === v ? "on" : ""}" data-act="ck-filtre" data-k="${k}" data-v="${esc(v)}" aria-pressed="${f[k] === v}">${esc(t)}</button>`;
  return !l.length ? "" : b("alcool", "avec", "Avec alcool") + b("alcool", "sans", "Sans alcool") + (bases.length && f.alcool !== "sans" ? `<span class="barre-sep"></span>` + bases.map(x => b("base", x, x)).join("") : "");
}
function filtrerCk(k, v) {
  S.ck[k] = S.ck[k] === v ? "" : v; if (k === "alcool" && v === "sans") S.ck.base = "";
  vibrer("pas"); const x = $("#ck-f") ? $("#ck-f").scrollLeft : 0; majSect(); if ($("#ck-f")) $("#ck-f").scrollLeft = x;
}
function renderSect() {
  if (estPC() && S.sect !== "astuces") return listePC();
  const ast = S.sect === "astuces";
  const plus = { desserts: ["nouvelle-sect", "Ajouter un dessert"], cocktails: ["nouvelle-sect", "Ajouter un cocktail"], luxe: ["nouvelle-luxe", "Ajouter une recette de luxe"], tester: ["test-nouveau", "Ajouter une recette à tester"], astuces: ["ast-nouveau", "Ajouter une astuce"] }[S.sect];
  const cherche = `<label class="cherche">${icone("search")}<input id="q-sect" type="search" placeholder="Chercher…" value="${esc(S.qs)}" autocomplete="off" enterkeyhint="search"></label>`;
  $("#main").innerHTML = (estPC()
    ? `<div class="pc-tete"><h1>${SECTS[S.sect][0]}</h1>${cherche}<span class="sp"></span><button class="btn pri" data-act="${plus[0]}">${icone("plus")}Ajouter</button></div>`
    : `<div class="srow">${cherche}<button class="fab" data-act="${plus[0]}" aria-label="${plus[1]}">${icone("plus")}</button></div>`) + (ast ? `<div class="ast-f" id="ast-f"></div>` : S.sect === "cocktails" ? `<div class="defile" id="ck-f"></div>` : "") + `<div id="liste" class="l-${S.sect}"></div>`;
  majSect();
}
function majSect() {
  if (estPC() && S.sect !== "astuces") return listePC();
  const q = norm(S.qs.trim()), el = $("#liste"); if (!el) return;
  if (S.sect === "desserts" || S.sect === "cocktails") {
    const ck = S.sect === "cocktails"; if (ck) $("#ck-f").innerHTML = htmlFiltresCk();
    const tous = S.recettes.filter(r => sectionDe(r) === S.sect), l = tous.filter(r => (!ck || passeCk(r)) && (!q || norm([r.nom, r.famille, r.alcoolBase, ingsSeuls(r).join(" ")].join(" ")).includes(q))).sort(parNom);
    el.className = `l-${S.sect} v-${vueListe()}`;
    el.innerHTML = l.length ? `<div class="grp-l">${l.map(r => ligneSect(r, ck ? [r.alcoolBase || r.alcool, r.methode, r.verre].filter(Boolean).join(" · ") : "")).join("")}</div>`
      : `<div class="vide">${tous.length ? "Aucune recette ne correspond." : ck ? "Aucun cocktail." : "Aucun dessert."}</div>`;
  } else if (S.sect === "luxe") {
    el.innerHTML = S.recettes.filter(r => r.luxe && (!q || norm([r.nom, r.famille, ingsSeuls(r).join(" ")].join(" ")).includes(q))).sort(parNom).map(r =>
      `<button class="vit" data-fiche="${esc(r.id)}">${dishImg(r, 48)}<span class="txt"><b>${esc(r.nom)}</b><span>${esc([r.categorie, r.temps ? NIVEAUX.temps[r.temps - 1] : ""].filter(Boolean).join(" · "))}</span></span>
        <span class="ri">${r.favori ? icone("star", "fav") : ""}${r.vege ? icone("leaf", "acc") : ""}</span></button>`).join("")
      || `<div class="vide">${q ? "Aucune recette ne correspond." : "Aucune recette de luxe."}</div>`;
  } else if (S.sect === "astuces") {
    if (S.astCat && !catAst(S.astCat)) S.astCat = "";
    $("#ast-f").className = "ast-f" + (catsAst().length > 4 ? " l2" : ""); $("#ast-f").innerHTML = htmlFiltresAst(); el.innerHTML = htmlListeAst(q);
  } else {
    const sous = t => [(t.photos || []).length ? "Photo" : "", titreTest(t) === hoteDe(t.lien) ? "Lien" : hoteDe(t.lien)].filter(Boolean).join(" · ") || "Note";
    el.innerHTML = S.tests.filter(t => !q || norm([titreTest(t), t.notes, t.lien, (t.ingredients || []).join(" ")].join(" ")).includes(q)).sort((a, b) => b.cree - a.cree).map(t =>
      `<button class="ligne" data-test="${esc(t.id)}"><span class="vi">${t.mini ? `<img src="${t.mini}" alt="">` : icone(t.lien ? "link" : "note")}</span>
        <span class="nm">${esc(titreTest(t))}<small>${esc(sous(t))}</small></span>${platDansListe(t.id) ? `<span class="ri">${icone("cart", "acc")}</span>` : ""}</button>`).join("")
      || `<div class="vide">${q ? "Rien ne correspond." : "Rien à tester pour l’instant."}</div>`;
  }
  majCadre();
}

// --- Photos : réduites, une par document (limite Firestore : 1 Mo) ---
// On limite surtout la LARGEUR : une capture longue réduite par son plus grand côté deviendrait illisible.
async function reduirePhoto(fichier) {
  const bmp = await createImageBitmap(fichier, { imageOrientation: "from-image" });
  let larg = 900, qual = .74, out = "";
  for (let i = 0; i < 8; i++) {
    const r = Math.min(1, larg / bmp.width, 4200 / bmp.height), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * r)); c.height = Math.max(1, Math.round(bmp.height * r));
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
    out = c.toDataURL("image/jpeg", qual);
    if (out.length < 420000) break;
    if (qual > .55) qual -= .1; else larg *= .85;
  }
  if (bmp.close) bmp.close();
  return out;
}
// Vignette de la liste : le haut de la 1re photo, en carré
const vignette = src => new Promise(ok => {
  const im = new Image();
  im.onload = () => { const c = document.createElement("canvas"); c.width = c.height = 96; const s = Math.min(im.width, im.height);
    c.getContext("2d").drawImage(im, (im.width - s) / 2, 0, s, s, 0, 0, 96, 96); ok(c.toDataURL("image/jpeg", .7)); };
  im.onerror = () => ok(""); im.src = src;
});

// --- Fenêtres ---
const modalTest = (titre, boutons, corps, attrs = "") => {
  const md = $("#modal");
  ["recette", "form", "rep", "src", "choix", "archive", "filtres", "asm", "art", "vc"].forEach(k => delete md.dataset[k]);
  md.innerHTML = `<div class="voile centre" data-act="fermer-fond"><div class="fiche tst" style="--h75:${Math.round(hautMax * .75)}px" role="dialog" aria-label="${esc(titre)}" ${attrs}>
    <div class="fi-hd">${boutons}<button class="ib rou" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>${corps}</div></div>`;
};
const bandePhotos = srcs => srcs.length ? `<div class="ens">${srcs.map((s, i) => `<button type="button" class="vi" data-voir-photo="${i}" aria-label="Agrandir la photo"><img src="${s}" alt=""></button>`).join("")}</div>` : "";
function ouvrirTest(id) {
  const t = testDe(id); if (!t) return fermer();
  const ings = t.ingredients || [], nom = titreTest(t);
  te = null;
  modalTest(nom, `<h2 class="titre-r">${esc(nom)}</h2><button class="ib" data-act="test-modifier" aria-label="Modifier">${icone("pen")}</button>`,
    `${bandePhotos(photosDe(t))}
    ${/^https?:\/\//.test(t.lien || "") ? `<a class="lien" href="${esc(t.lien)}" target="_blank" rel="noopener">${icone("link")}${esc(hoteDe(t.lien))}</a>` : ""}
    ${t.notes ? `<p class="notes">${esc(t.notes)}</p>` : ""}
    ${ings.length ? `<div class="h4">Ingrédients <i>pour ${t.portions || 2}</i></div><ul class="ings">${ings.map(x => `<li>${imgIng(x, 18)}<span>${esc(x)}</span></li>`).join("")}</ul>` : ""}
    ${platDansListe(id) ? `<button class="btn" disabled>${icone("check")}Dans la liste</button>` : `<button class="btn" data-act="test-menu">${icone("cal")}Mettre au menu</button>`}
    <div class="gros"><button class="btn rou" data-act="test-poubelle">${icone("trash")}Poubelle</button><button class="btn pri" data-act="test-adopter">${icone("check")}Adopter</button></div>`, `data-test-id="${esc(id)}"`);
}
const testOuvert = () => { const f = $("#modal .fiche[data-test-id]"); return f ? testDe(f.dataset.testId) : null; };

// Brouillon en cours (ajout ou modification) : { id, photos: [{ id, src, neuve }], enCours, depart }
let te = null;
const choixPers = n => `<span class="fo-portions"><span>pour</span><button type="button" data-act="te-pers" data-v="-1" aria-label="Moins">−</button><b id="te-pers">${n}</b><button type="button" data-act="te-pers" data-v="1" aria-label="Plus">+</button></span>`;
const caseIngs = (l, n) => `<div><div class="fo-sec-t">Ingrédients${choixPers(n)}</div><textarea class="saisie" id="te-ings" rows="4" placeholder="Un par ligne" aria-label="Ingrédients, un par ligne">${esc(l.join("\n"))}</textarea></div>`;
const lignesIngs = () => $("#te-ings") ? $("#te-ings").value.split(/[\n;]+/).map(x => x.trim()).filter(Boolean) : [];
function editerTest(t = {}, photos = []) {
  te = { id: t.id || null, photos: t.id ? (t.photos || []).map(id => ({ id, src: S.photos[id] || "" })) : [], enCours: 0 };
  const ings = t.ingredients || [];
  modalTest(t.id ? "Modifier" : "À tester", `<button class="ib vert" data-act="test-garder" aria-label="Enregistrer">${icone("disquette")}</button><h2 class="titre-r">${t.id ? "Modifier" : "À tester"}</h2>`,
    `<div class="ens" id="te-photos"></div>
    <input class="saisie" id="te-nom" placeholder="Nom" aria-label="Nom" value="${esc(t.nom)}">
    <input class="saisie" id="te-lien" type="url" inputmode="url" placeholder="Lien" aria-label="Lien" value="${esc(t.lien)}">
    <textarea class="saisie" id="te-notes" rows="3" placeholder="Notes" aria-label="Notes">${esc(t.notes)}</textarea>
    <div id="te-zone">${ings.length ? caseIngs(ings, t.portions || 2) : `<button type="button" class="btn ajout" data-act="te-ings">${icone("carrot")}Ingrédients</button>`}</div>`, "data-test-form");
  majPhotosTest();
  // un ajout prérempli (partage, collage) compte déjà comme modifié
  te.depart = t.id || !(photos.length || t.lien || t.notes || t.nom) ? empreinteTest() : "";
  if (photos.length) ajouterPhotosTest(photos);
}
const lireTest = () => ({ nom: $("#te-nom").value.trim(), lien: $("#te-lien").value.trim(), notes: $("#te-notes").value.trim(), ingredients: lignesIngs() });
const empreinteTest = () => JSON.stringify([lireTest(), te.photos.map(p => p.id), lignesIngs().length ? $("#te-pers").textContent : ""]);
const testModifie = () => !!(te && $(te.ast ? "#modal [data-ast-form]" : "#modal [data-test-form]") && (te.enCours || (te.ast ? empreinteAst() : empreinteTest()) !== te.depart));
const demanderTest = () => GardeFiche.demander().then(r => { if (r === "enregistrer") te && te.ast ? garderAstuce() : garderTest(); else if (r === "jeter") { te = null; fermer(); } });
function majPhotosTest() {
  $("#te-photos").innerHTML = te.photos.map((p, i) => `<span class="vi">${p.src ? `<img src="${p.src}" alt="">` : icone("photo")}<button type="button" data-te-retirer="${i}" aria-label="Retirer la photo">${icone("x")}</button></span>`).join("")
    + (te.enCours ? `<span class="vi charge">${icone("photo")}</span>` : "")
    + (te.photos.length < (te.max || MAX_PHOTOS) ? `<label class="vi aj" aria-label="Ajouter une photo">${icone("photo")}<input type="file" id="te-fichier" accept="image/*" ${te.max === 1 ? "" : "multiple"} hidden></label>` : "");
}
async function ajouterPhotosTest(fichiers) {
  const moi = te; if (!moi) return;
  if (moi.enCours) return toast("Photo en préparation…");
  const max = moi.max || MAX_PHOTOS, place = max - moi.photos.length, l = [...fichiers].slice(0, place);
  if (fichiers.length > place) toast(max > 1 ? max + " photos maximum" : "Une seule photo");
  if (!l.length) return;
  moi.enCours = 1; majPhotosTest();
  for (const f of l) {
    try { moi.photos.push({ id: idPhoto(), src: await reduirePhoto(f), neuve: true }); }
    catch (e) { console.error(e); toast("Photo illisible"); }
  }
  moi.enCours = 0;
  if (te === moi && $("#te-photos")) majPhotosTest();
}
let gardeEnCours = false;
async function garderTest() {
  if (!te || gardeEnCours) return;
  if (te.enCours) return toast("Photo en préparation…");
  const c = lireTest(), moi = te, avant = moi.id ? testDe(moi.id) : null;
  if (c.lien && !/^https?:\/\//i.test(c.lien)) c.lien = "https://" + c.lien;
  if (!moi.photos.length && !c.nom && !c.lien && !c.notes && !c.ingredients.length) return toast("Ajoute une photo, un lien ou un mot");
  const t = { id: moi.id || nouvelId(c.nom || "test"), cree: avant ? avant.cree : Date.now(), photos: moi.photos.map(p => p.id) };
  ["nom", "lien", "notes"].forEach(k => { if (c[k]) t[k] = c[k]; });
  if (c.ingredients.length) { t.ingredients = c.ingredients; t.portions = +$("#te-pers").textContent || 2; }
  const un = moi.photos[0], dejaMini = un && avant && (avant.photos || [])[0] === un.id ? avant.mini : "";
  gardeEnCours = true;
  const mini = dejaMini || (un && un.src ? await vignette(un.src) : "");
  gardeEnCours = false;
  if (mini) t.mini = mini;
  moi.photos.filter(p => p.neuve).forEach(p => ecrirePhoto(p.id, t.id, p.src));
  if (avant) (avant.photos || []).filter(id => !t.photos.includes(id)).forEach(effacerPhoto);
  S.tests = [...S.tests.filter(x => x.id !== t.id), t];
  ecrireTest(t); te = null; vibrer("ajout"); fermer(); render();
  if (avant) ouvrirTest(t.id);
  toast("Enregistré");
}
function poubelleTest() {
  const t = testOuvert(); if (!t) return;
  const photos = (t.photos || []).map(id => [id, S.photos[id]]).filter(p => p[1]);
  effacerTest(t); vibrer("retire"); fermer(); render();
  toast("À la poubelle", () => { photos.forEach(([id, src]) => ecrirePhoto(id, t.id, src)); S.tests.push(t); ecrireTest(t); render(); });
}
// Au menu : sans ingrédients, on les demande d'abord (gardés dans la fiche) ; « Sans courses » = juste le plat
function testAuMenu() {
  const t = testOuvert(); if (!t) return;
  if ((t.ingredients || []).length) return poserTest(t.id);
  modalTest("Quels ingrédients ?", `<h2 class="titre-r">Quels ingrédients ?</h2>`,
    `${bandePhotos(photosDe(t))}${caseIngs([], S.prefs.pers)}
    <div class="pied2"><button class="btn" data-act="test-sans">Sans courses</button><button class="btn pri" data-act="test-avec">Au menu</button></div>`, `data-test-id="${esc(t.id)}"`);
  $("#te-ings").focus();
}
function poserTest(id) {
  const x = { id, side: null };
  demanderBases([x], () => {
    const m = listeEnCours(), r = repasListe(x);
    m.repas.push(r); vibrer("ajout"); ecrireMenu(m); fermer(); render();
    toast("Ajouté au menu", () => { ecrireMenu(enleverRepas(m, [r])); render(); });
  }, true);
}
function testAvec() {
  const t = testOuvert(), l = lignesIngs(); if (!t) return;
  if (!l.length) { toast("Aucun ingrédient"); return $("#te-ings").focus(); }
  t.ingredients = l; t.portions = +$("#te-pers").textContent || 2; ecrireTest(t);
  poserTest(t.id);
}
// Adopter : le formulaire normal, prérempli, photos au-dessus. La fiche et ses photos partent à l'enregistrement (voir enregistrer())
function adopterTest() {
  const t = testOuvert(); if (!t) return;
  const b = { nom: t.nom || "", categorie: "Plat complet", vege: false, favori: false, prep: false, date: false, portions: t.portions || 2, ingredients: (t.ingredients || []).slice(), ingredientsSource: "app", deTest: t.id };
  if (t.lien) b.lien = t.lien;
  if (t.notes) b.notes = t.notes;
  ouvrirFormulaire(b, "Adopter la recette");
  const ph = photosDe(t);
  if (ph.length) { const d = document.createElement("div"); d.className = "fo-photos"; d.innerHTML = ph.map((s, i) => `<img src="${s}" alt="" data-voir-photo="${i}">`).join(""); $(".fo-hd").after(d); }
}

// --- Photo en grand : toucher agrandit (le pincement est bloqué dans l'appli) ---
let vue = null;
function voirPhotos(srcs, i) { vue = { srcs, i }; const d = document.createElement("div"); d.id = "vue-photo"; document.body.appendChild(d); majVue(); }
function majVue() {
  const n = vue.srcs.length;
  $("#vue-photo").innerHTML = `<div class="vue-z"><img src="${vue.srcs[vue.i]}" alt="Photo de la recette"></div><button class="ib vue-x" data-vue="x" aria-label="Fermer">${icone("x")}</button>
    ${n > 1 ? `<button class="ib vue-g" data-vue="-1" aria-label="Photo précédente">${icone("left")}</button><button class="ib vue-d" data-vue="1" aria-label="Photo suivante">${icone("right")}</button>` : ""}`;
}
function fermerVue() { const v = $("#vue-photo"); if (v) v.remove(); vue = null; }
// true si le clic a été traité
function clicTests(t) {
  if (t.closest("#vue-photo")) {
    const b = t.closest("[data-vue]");
    if (b) { if (b.dataset.vue === "x") fermerVue(); else { vue.i = (vue.i + +b.dataset.vue + vue.srcs.length) % vue.srcs.length; majVue(); } }
    else if (t.tagName === "IMG") t.parentNode.classList.toggle("gros");
    else fermerVue();
    return true;
  }
  const v = t.closest("[data-voir-photo]");
  if (v) { voirPhotos([...v.parentNode.querySelectorAll("img")].map(i => i.src), +v.dataset.voirPhoto); return true; }
  const x = t.closest("[data-te-retirer]");
  if (x) { te.photos.splice(+x.dataset.teRetirer, 1); vibrer("retire"); majPhotosTest(); return true; }
  const l = t.closest("[data-test]");
  if (l) { ouvrirTest(l.dataset.test); return true; }
  return false;
}
// Coller une image (PC) : dans la fiche ouverte, ou depuis l'écran À tester pour en créer une
document.addEventListener("paste", e => {
  const im = [...(e.clipboardData ? e.clipboardData.files : [])].filter(f => f.type.startsWith("image/"));
  if (!im.length || atelierOuvert()) return;
  if ($("#modal [data-test-form], #modal [data-ast-form]")) { e.preventDefault(); ajouterPhotosTest(im); }
  else if (S.sect === "tester" && (estPC() || S.onglet === "recettes") && !$("#modal").innerHTML && !S.bq.ouvert) { e.preventDefault(); editerTest({}, im); }
});

// --- Partager › Foodix (Android) : sw.js range l'envoi dans le cache « foodix-partage », puis ouvre ./?partage=1 ---
async function prendrePartage() {
  S.partage = false;
  const u = new URL(location.href); u.searchParams.delete("partage"); history.replaceState(history.state, "", u);
  S.sect = "tester"; S.onglet = "recettes"; render();
  try {
    const c = await caches.open("foodix-partage"), rep = await c.match("infos"); if (!rep) return;
    const d = await rep.json(), photos = [];
    for (let i = 0; i < d.n; i++) { const p = await c.match("photo-" + i); if (p) photos.push(await p.blob()); }
    await caches.delete("foodix-partage");
    editerTest(lirePartage(d), photos);
  } catch (e) { console.error(e); toast("Partage illisible"); }
}
// Instagram et d'autres glissent le lien dans le texte
function lirePartage({ title = "", text = "", url = "" }) {
  const m = /https?:\/\/\S+/.exec(url || text), t = {};
  let lien = m ? m[0] : "";
  try { const u = new URL(lien); [...u.searchParams.keys()].forEach(k => { if (/^(utm_|igsh|igshid|fbclid|si$)/.test(k)) u.searchParams.delete(k); }); lien = u.href; } catch (e) { /* pas de lien */ }
  const notes = text.replace(/https?:\/\/\S+/g, "").trim(), nom = title.replace(/https?:\/\/\S+/g, "").trim();
  if (lien) t.lien = lien;
  if (nom) t.nom = nom;
  if (notes && notes !== nom) t.notes = notes;
  return t;
}

// --- Excel : onglet « À tester », photos comprises ---
async function feuilleTests(wb) {
  if (!S.tests.length) return;
  const l = S.tests.slice().sort((a, b) => b.cree - a.cree), n = Math.max(0, ...l.map(t => photosDe(t).length)), H = 90;
  const cols = [["nom", "Nom", 30], ["lien", "Lien", 34], ["notes", "Notes", 46], ["ingredients", "Ingrédients", 46], ["portions", "Portions", 9]];
  for (let i = 1; i <= n; i++) cols.push(["ph" + i, "Photo " + i, 17]);
  cols.push(["id", "ID", 24]);
  const ws = ajouterFeuille(wb, "À tester", cols.map(([key, header, width]) => ({ key, header, width, centre: key === "portions" })),
    l.map(t => ({ nom: t.nom || "", lien: t.lien || "", notes: t.notes || "", ingredients: (t.ingredients || []).join("; "), portions: (t.ingredients || []).length ? t.portions || 2 : "", id: t.id })), { hauteur: H, figer: 1 });
  ws.getRow(1).height = HAUTEUR_XL;
  for (let k = 0; k < l.length; k++) {
    [1, 2, 3, 4].forEach(c => { ws.getRow(k + 2).getCell(c).alignment = { vertical: "middle", wrapText: true }; });
    const ph = photosDe(l[k]);
    for (let i = 0; i < ph.length; i++) {
      const im = await new Promise(ok => { const x = new Image(); x.onload = x.onerror = () => ok(x); x.src = ph[i]; });
      const e = Math.min(112 / (im.width || 1), 108 / (im.height || 1));
      ws.addImage(wb.addImage({ base64: ph[i].split(",")[1], extension: "jpeg" }), { tl: { col: 5 + i + .05, row: k + 1 + .04 }, ext: { width: Math.round(im.width * e), height: Math.round(im.height * e) }, editAs: "oneCell" });
    }
  }
}
function lireTests(wb) {
  const ws = wb.worksheets.find(w => norm(w.name) === "a tester"), out = []; if (!ws) return out;
  const tetes = {}; ws.getRow(1).eachCell((c, i) => { tetes[norm(valeurCase(c.value))] = i; });
  const photos = {};
  ws.getImages().forEach(im => {
    const f = wb.getImage(Number(im.imageId)); if (!f || !f.buffer || !/png|jpe?g/i.test(f.extension || "")) return;
    const r = Math.floor(im.range.tl.nativeRow ?? im.range.tl.row) + 1;
    (photos[r] ||= []).push([im.range.tl.nativeCol ?? im.range.tl.col, new Blob([f.buffer], { type: "image/" + (/png/i.test(f.extension) ? "png" : "jpeg") })]);
  });
  ws.eachRow((rang, n) => {
    if (n === 1) return;
    const v = h => tetes[h] ? String(valeurCase(rang.getCell(tetes[h]).value)).trim() : "";
    const t = { id: v("id"), nom: v("nom"), lien: v("lien"), notes: v("notes"), ingredients: v("ingredients").split(/[;\n]+/).map(x => x.trim()).filter(Boolean), portions: +v("portions") || 2,
      fichiers: (photos[n] || []).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, MAX_PHOTOS) };
    if (t.nom || t.lien || t.notes || t.ingredients.length || t.fichiers.length) out.push(t);
  });
  return out;
}
// Fiches inconnues ajoutées, textes des connues mis à jour (sauf « Ajouter le nouveau »).
// Jamais de suppression : la copie de secours d'avant import ne contient pas les photos.
const testConnu = l => !!l.id && !!(testDe(l.id) || recette(l.id));   // déjà adoptée : on ne la recrée pas
async function fusionTests(lignes, mode) {
  const t0 = Date.now();
  for (const [rang, l] of lignes.entries()) {
    const avant = l.id ? testDe(l.id) : null;
    if (avant ? mode === "ajout" : testConnu(l)) continue;
    const t = avant ? Object.assign({}, avant) : { id: l.id ? idDe(l.id) : nouvelId(l.nom || "test"), cree: t0 - rang, photos: [] };   // garde l'ordre du fichier
    ["nom", "lien", "notes"].forEach(k => { if (l[k]) t[k] = l[k]; });
    if (l.ingredients.length) { t.ingredients = l.ingredients; t.portions = l.portions; }
    if (!avant) for (const f of l.fichiers) {
      try { const src = await reduirePhoto(f), id = idPhoto(); ecrirePhoto(id, t.id, src); t.photos.push(id); if (!t.mini) t.mini = await vignette(src); } catch (e) { console.error(e); }
    }
    if (avant && stable(avant) === stable(t)) continue;
    S.tests = [...S.tests.filter(x => x.id !== t.id), t]; ecrireTest(t);
  }
}

/* ---------- 6 quater. Astuces (1.7.0) ----------
   S.astuces : { id, titre, texte?, cat?, ings? (noms en clair, comparés avec cleBanque), icone?, lien?, photo?, cree }.
   Un document par astuce : l'appli LPT pourra les lire plus tard.
   icone : « f:dessin Foodix », « m:texture », « p:icône d'atelier » ; absente = celle du 1er ingrédient.
   Catégories dans S.prefs.astCats ; celle d'une astuce peut avoir été supprimée (elle reste dans « Tout »). */
const TEINTES_AST = ["bleu", "prep", "date", "accent", "prune", "ambre"];
const CATS_AST = [["acheter", "Acheter"], ["cuisiner", "Cuisiner"], ["rattraper", "Rattraper"], ["conserver", "Conserver"]].map(([id, nom], i) => ({ id, nom, t: TEINTES_AST[i] }));
const catsAst = () => S.prefs.astCats || CATS_AST;
const catAst = id => catsAst().find(c => c.id === id);
const teinteAst = a => (catAst(a.cat) || { t: "neutre" }).t;
const astuceDe = id => S.astuces.find(a => a.id === id);
const astucesIng = cle => S.astuces.filter(a => (a.ings || []).some(n => cleBanque(n) === cle)).sort((a, b) => b.cree - a.cree);
const majEcranAst = () => { if (S.sect === "astuces" && (estPC() || S.onglet === "recettes")) renderSect(); };
function sauverCatsAst(l) { S.prefs.astCats = l; sauverPrefs(); majEcranAst(); }
function creerCatAst(nom) {
  nom = nom.trim().replace(/\s+/g, " ");
  const l = catsAst(), ex = l.find(c => norm(c.nom) === norm(nom)); if (ex) return ex;
  const c = { id: idDe(nom) + "-" + Math.random().toString(36).slice(2, 6), nom, t: TEINTES_AST.find(t => !l.some(x => x.t === t)) || TEINTES_AST[l.length % TEINTES_AST.length] };
  sauverCatsAst([...l, c]); return c;
}
// Le dessin choisi s'affiche tel quel, quel que soit le style d'icônes de l'appareil
function imgAst(a, px) {
  const s = (a.icone || "").slice(0, 2), k = (a.icone || "").slice(2), img = (src, cls = "") => `<img class="px ${cls}" src="${esc(src)}" width="${px}" height="${px}" alt="">`;
  if (s === "p:" && PERSO[k]) return img(PERSO[k].src, PERSO[k].pixel ? "" : "lisse");
  if (s === "m:" && MC.tex[k]) return img(MC.tex[k]);
  if (s === "f:" && ICONES[k]) { const mc = MC.actif; MC.actif = false; try { return ingImg("", px, k); } finally { MC.actif = mc; } }
  return (a.ings || []).length ? imgIng(a.ings[0], px) : icone("ampoule");
}

// --- Liste ---
const htmlFiltresAst = () => [{ id: "", nom: "Tout", t: "accent" }, ...catsAst()].map(c =>
  `<button class="${c.id === S.astCat ? "on" : ""}" data-ast-f="${esc(c.id)}" data-teinte="${esc(c.t)}" aria-pressed="${c.id === S.astCat}">${esc(c.nom)}</button>`).join("");
function htmlListeAst(q) {
  const titres = lireLocal("fx-astuces", "detail") === "titres";
  return S.astuces.filter(a => (!S.astCat || a.cat === S.astCat) && (!q || norm([a.titre, a.texte, (a.ings || []).join(" "), (catAst(a.cat) || {}).nom].join(" ")).includes(q)))
    .sort((a, b) => b.cree - a.cree).map(a => `<button class="ast ${titres ? "serre" : ""}" data-ast="${esc(a.id)}"><span class="ast-ic" data-teinte="${esc(teinteAst(a))}">${imgAst(a, titres ? 20 : 28)}</span>
      <span class="nm"><b>${esc(a.titre)}</b>${a.texte && !titres ? `<small>${esc(a.texte)}</small>` : ""}</span></button>`).join("")
    || `<div class="vide">${q || S.astCat ? "Rien ne correspond." : "Aucune astuce pour l’instant."}</div>`;
}

// --- Fiche ---
function ouvrirAstuce(id) {
  const a = astuceDe(id); if (!a) return fermer();
  te = null; S.bq.detail = null;
  const c = catAst(a.cat), ph = a.photo && S.photos[a.photo];
  modalTest(a.titre, `<span class="ast-cat" data-teinte="${esc(teinteAst(a))}">${c ? esc(c.nom) : ""}</span><button class="ib" data-act="ast-modifier" aria-label="Modifier">${icone("pen")}</button><button class="ib" data-act="menu3" aria-label="Plus d'actions">${icone("more")}</button>`,
    `<div class="menu3" id="menu3" hidden><button class="danger" data-act="ast-suppr">${icone("trash")}Supprimer</button></div>
    <div class="ast-t"><span class="ast-ic gr" data-teinte="${esc(teinteAst(a))}">${imgAst(a, 40)}</span><h2 class="titre-r">${esc(a.titre)}</h2></div>
    ${a.texte ? `<p class="notes">${esc(a.texte)}</p>` : ""}
    ${ph ? `<div><button type="button" class="ast-ph" data-voir-photo="0" aria-label="Agrandir la photo"><img src="${ph}" alt=""></button></div>` : ""}
    ${(a.ings || []).length ? `<div class="pastilles">${a.ings.map(n => `<button type="button" class="chip cp-ing seul" data-ast-ing="${esc(n)}">${imgIng(n, 18)}${esc(n)}</button>`).join("")}</div>` : ""}
    ${/^https?:\/\//.test(a.lien || "") ? `<a class="lien" href="${esc(a.lien)}" target="_blank" rel="noopener">${icone("link")}${esc(hoteDe(a.lien) || "Lien")}</a>` : ""}`, `data-ast-id="${esc(id)}"`);
}
const astuceOuverte = () => { const f = $("#modal .fiche[data-ast-id]"); return f ? f.dataset.astId : ""; };
function supprimerAstuce() {
  const a = astuceDe(astuceOuverte()), src = a && a.photo && S.photos[a.photo]; if (!a) return;
  effacerAstuce(a); vibrer("retire"); fermer(); render();
  toast("Astuce supprimée", () => { if (src) ecrirePhoto(a.photo, a.id, src); S.astuces.push(a); ecrireAstuce(a); render(); });
}

// --- Formulaire : même brouillon « te » que À tester (photos, « Enregistrer ? », touche retour) ---
// depuis = clé de l'ingrédient d'où l'on vient : on y retourne après Enregistrer
function editerAstuce(a = {}, depuis = "") {
  garderNote(); S.bq.detail = null;
  te = { ast: true, max: 1, id: a.id || null, depuis, enCours: 0, photos: a.photo ? [{ id: a.photo, src: S.photos[a.photo] || "" }] : [],
    ings: (a.ings || []).slice(), cat: catAst(a.cat) ? a.cat : "", icone: a.icone || "" };
  const titre = a.id ? "Modifier" : "Nouvelle astuce";
  const teinte = () => (catAst(te.cat) || { t: "neutre" }).t;
  const choisir = v => { te.cat = v; LD["ast-cat"].teinte = teinte(); majIconeAst(); };
  modalTest(titre, `<button class="ib vert" data-act="ast-garder" aria-label="Enregistrer">${icone("disquette")}</button><h2 class="titre-r">${titre}</h2>`,
    `<div class="ast-t"><button type="button" class="bqf-ic" id="as-ic" data-act="ast-icone" aria-label="Changer l'icône"></button>
      <input class="saisie" id="as-titre" placeholder="Titre" aria-label="Titre" value="${esc(a.titre)}"></div>
    <textarea class="saisie" id="as-texte" rows="4" placeholder="Astuce" aria-label="Astuce">${esc(a.texte)}</textarea>
    ${ld("ast-cat", { lib: "Catégorie", teinte: teinte(), vide: "Aucune", val: () => te ? te.cat : "", affiche: v => (catAst(v) || { nom: "" }).nom,
      items: () => catsAst().map(c => ({ v: c.id, t: c.nom })), choisir, nouveau: "Nouvelle catégorie", ajouter: v => choisir(creerCatAst(v).id) })}
    <div class="pastilles" id="as-ings"></div>
    <div class="lrd-c"><button type="button" class="lrd-b" data-act="lrd" aria-expanded="false">${icone("carrot")}<span>Ajouter un ingrédient</span>${icone("down")}</button>
      <div class="lrd" hidden><input class="saisie lrd-q" id="as-ing-q" placeholder="Chercher…" aria-label="Chercher un ingrédient"><div class="lrd-l"></div></div></div>
    <input class="saisie" id="as-lien" type="url" inputmode="url" placeholder="Lien" aria-label="Lien" value="${esc(a.lien)}">
    <div class="ens" id="te-photos"></div>`, "data-ast-form");
  majPhotosTest(); majIngsAst();
  te.depart = empreinteAst();
  if (!a.id) $("#as-titre").focus();
}
const lireAstuce = () => ({ titre: $("#as-titre").value.trim(), texte: $("#as-texte").value.trim(), lien: $("#as-lien").value.trim() });
const empreinteAst = () => JSON.stringify([lireAstuce(), te.photos.map(p => p.id), te.ings, te.cat, te.icone]);
function majIconeAst() { const b = $("#as-ic"); if (b) { b.dataset.teinte = (catAst(te.cat) || { t: "neutre" }).t; b.innerHTML = imgAst(te, 30) + `<span class="crayon">${icone("pen")}</span>`; } }
function majIngsAst() {
  $("#as-ings").innerHTML = te.ings.map((n, i) => `<span class="chip cp-ing">${imgIng(n, 18)}${esc(n)}<button type="button" data-ast-x="${i}" aria-label="Retirer">${icone("x")}</button></span>`).join("");
  $("#as-ings").hidden = !te.ings.length;
  majIconeAst();
}
// Contenu des listes dépliées (appelé par majDr) : ingrédients du formulaire, astuces à relier à un ingrédient
function optionsIngAst(txt, q, opt) {
  const pris = new Set(te.ings.map(cleBanque)), tous = banque();
  const l = tous.filter(e => !pris.has(e.cle) && (!q || correspond(e, q)))
    .sort((a, b) => q ? (norm(b.court).startsWith(q) - norm(a.court).startsWith(q)) || parNom(a, b) : 0).slice(0, 60);
  const cle = q && cleBanque(txt), neuf = q && !pris.has(cle) && !tous.some(e => e.cle === cle);
  return l.map(e => opt(`data-ast-plus="${esc(e.court)}"`, ingImg(e.nom, 22, e.icone, e.mc, e.menage), esc(e.court))).join("")
    + (neuf ? opt(`data-ast-plus="${esc(txt)}"`, icone("plus"), `Ajouter « ${esc(txt)} »`, "", "libre") : "") || `<div class="sub">Aucun ingrédient.</div>`;
}
function optionsLierAst(q, opt) {
  const ici = new Set(astucesIng(S.bq.detail).map(a => a.id));
  return S.astuces.filter(a => !ici.has(a.id) && (!q || norm(a.titre + " " + (a.texte || "")).includes(q))).sort((a, b) => a.titre.localeCompare(b.titre, "fr"))
    .map(a => opt(`data-ast-lier="${esc(a.id)}"`, imgAst(a, 22), esc(a.titre))).join("") || `<div class="sub">Aucune astuce.</div>`;
}
function garderAstuce() {
  if (!te || !te.ast) return;
  if (te.enCours) return toast("Photo en préparation…");
  const c = lireAstuce(), moi = te, avant = moi.id ? astuceDe(moi.id) : null, p = moi.photos[0];
  if (!c.titre) { toast("Il manque le titre"); return $("#as-titre").focus(); }
  if (c.lien && !/^https?:\/\//i.test(c.lien)) c.lien = "https://" + c.lien;
  const a = { id: moi.id || nouvelId(c.titre), titre: c.titre, cree: avant ? avant.cree : Date.now() };
  ["texte", "lien"].forEach(k => { if (c[k]) a[k] = c[k]; });
  if (moi.cat) a.cat = moi.cat;
  if (moi.icone) a.icone = moi.icone;
  if (moi.ings.length) { a.ings = moi.ings; moi.ings.forEach(n => ajouterBanque(n)); }   // déjà dans la banque : ne fait rien
  if (p) { a.photo = p.id; if (p.neuve) ecrirePhoto(p.id, a.id, p.src); }
  if (avant && avant.photo && avant.photo !== a.photo) effacerPhoto(avant.photo);
  S.astuces = [...S.astuces.filter(x => x.id !== a.id), a];
  ecrireAstuce(a); te = null; vibrer("ajout"); fermer(); render();
  if (moi.depuis) ouvrirFicheBanque(moi.depuis); else if (avant) ouvrirAstuce(a.id);
  toast("Enregistré");
}

// Icône : mes icônes d'atelier, les dessins Foodix, et les textures si cet appareil est en style Perso
function grilleIcAst(q) {
  const b = (v, img, nom) => `<button type="button" class="bq-ic ${te.icone === v ? "on" : ""}" data-ast-ic="${esc(v)}" aria-label="${esc(nom)}">${img}</button>`;
  const perso = Object.keys(PERSO).map(k => [k, k.startsWith("r:") ? (recette(k.slice(2)) || {}).nom || "" : k.slice(2)]).filter(([, n]) => norm(n).includes(q));
  return `<button type="button" class="bq-ic auto ${te.icone ? "" : "on"}" data-ast-ic="" aria-label="Automatique">${imgAst({ ings: te.ings }, 24)}<small>Auto</small></button>`
    + perso.map(([k, n]) => b("p:" + k, imgAst({ icone: "p:" + k }, 24), n)).join("")
    + Object.keys(ICONES).filter(k => norm(ICONES[k]).includes(q)).map(k => b("f:" + k, imgAst({ icone: "f:" + k }, 24), ICONES[k])).join("")
    + (mcActif() ? mcCherche(q).map(k => b("m:" + k, imgAst({ icone: "m:" + k }, 24), k.replace(/[_-]/g, " "))).join("") : "");
}
function ouvrirIconesAst() {
  fermerIconesIng();
  const p = document.createElement("div");
  p.id = "ic-pop"; p.className = "voile ic-pop";
  p.innerHTML = `<div class="fiche" role="dialog" aria-label="Icône"><div class="fi-hd"><h2 class="titre-r" style="flex:1">Icône</h2><button class="ib rou" data-act="ic-fermer" aria-label="Fermer">${icone("x")}</button></div>
    <input class="saisie tex-q" id="ast-ic-q" placeholder="Chercher…" aria-label="Chercher une icône" enterkeyhint="search"><div class="bq-icones tex-grille" id="ast-ic-g">${grilleIcAst("")}</div></div>`;
  document.body.appendChild(p);
}

// --- Fiche d'un ingrédient : ses astuces, à dérouler ---
const astDepliees = new Set();
function champAstuces(cle) {
  const l = astucesIng(cle);
  return `<div class="champ"><span class="lbl">Astuces</span><div>${l.map(a => {
    const o = astDepliees.has(a.id), c = catAst(a.cat);
    return `<div class="va"><button type="button" class="va-t" data-ast-o="${esc(a.id)}" aria-expanded="${o}"><b>${esc(a.titre)}</b>${o && a.texte ? `<span>${esc(a.texte)}</span>` : ""}</button>${o ? `<button type="button" class="ib" data-ast-mod="${esc(a.id)}" aria-label="Modifier">${icone("pen")}</button>`
      : c ? `<span class="ast-cat" data-teinte="${esc(c.t)}">${esc(c.nom)}</span>` : ""}</div>`;
  }).join("")}
    <div class="ast-b"><button type="button" class="va-plus" data-act="ast-nouveau-ing">${icone("plus")}Ajouter une astuce</button>${l.length < S.astuces.length ? `<button type="button" class="va-plus" data-act="lrd" aria-expanded="false">${icone("link")}Relier</button>` : ""}</div>
    <div class="lrd" hidden><input class="saisie lrd-q" id="ast-rel-q" placeholder="Chercher une astuce…" aria-label="Chercher une astuce"><div class="lrd-l"></div></div></div></div>`;
}
// Ingrédient renommé (nom) ou supprimé (nom vide) : les astuces suivent. Renvoie de quoi annuler.
function suivreIngAst(cle, nom) {
  const avant = astucesIng(cle).map(a => ({ a, ings: a.ings }));
  avant.forEach(({ a, ings }) => {
    a.ings = nom ? ings.map(n => cleBanque(n) === cle ? nom : n) : ings.filter(n => cleBanque(n) !== cle);
    if (!a.ings.length) delete a.ings;
    ecrireAstuce(a);
  });
  return () => avant.forEach(({ a, ings }) => { const x = astuceDe(a.id); if (x) { x.ings = ings; ecrireAstuce(x); } });
}

// --- Réglages › Astuces › Catégories ---
function ouvrirCatsAst() {
  $("#modal").innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche" role="dialog" aria-label="Catégories d'astuces">
    <button class="retour" data-act="reglages">‹ Réglages</button>
    <h2 class="titre-r">Catégories d'astuces</h2>
    <div class="oc-l" id="ac-l">${catsAst().map(c => `<div class="oc ac" data-ac="${esc(c.id)}" data-teinte="${esc(c.t)}"><span class="poignee" aria-label="Déplacer">${icone("grip")}</span>
      <input value="${esc(c.nom)}" aria-label="Nom" enterkeyhint="done"><button type="button" class="ac-c" data-ac-t aria-label="Changer la couleur"></button><button type="button" class="ib" data-ac-x aria-label="Supprimer">${icone("x")}</button></div>`).join("")}</div>
    <div class="lv-aj"><input class="saisie" id="ac-nom" placeholder="Nouvelle catégorie" aria-label="Nouvelle catégorie" enterkeyhint="done"><button class="btn pri" data-act="ast-cat-plus">${icone("plus")}Ajouter</button></div>
  </div></div>`;
  const l = $("#ac-l");
  rendreTriable(l, ".oc", $("#modal .fiche"));
  // écoute sur toute la page : le doigt peut se lever hors de la liste
  l.addEventListener("pointerdown", e => { if (e.target.closest(".poignee")) document.addEventListener("pointerup", () => {
    const ids = [...l.querySelectorAll(".oc")].map(x => x.dataset.ac);
    if (ids.join() !== catsAst().map(c => c.id).join()) { sauverCatsAst(ids.map(catAst).filter(Boolean)); vibrer("pas"); }
  }, { once: true }); });
}
// Enregistré pendant la frappe : le Retour d'Android ferme l'écran sans prévenir la case
let catAstTimer = 0;
function renommerCatAst(id, saisie) {
  const nom = saisie.trim().replace(/\s+/g, " "), c = catAst(id);
  if (!c || !nom || nom === c.nom || catsAst().some(x => x.id !== id && norm(x.nom) === norm(nom))) return;
  sauverCatsAst(catsAst().map(x => x.id === id ? Object.assign({}, x, { nom }) : x));
}
function ajouterCatAst() {
  const c = $("#ac-nom"), v = c.value.trim(); if (!v) return c.focus();
  if (catsAst().some(x => norm(x.nom) === norm(v))) return toast("Cette catégorie existe déjà");
  creerCatAst(v); vibrer("ajout"); sansAnim(ouvrirCatsAst); $("#ac-nom").focus();
}
function supprimerCatAst(id) {
  const avant = catsAst(), i = avant.findIndex(c => c.id === id), c = avant[i]; if (!c) return;
  if (S.astCat === id) S.astCat = "";
  sauverCatsAst(avant.filter(x => x !== c)); vibrer("retire"); sansAnim(ouvrirCatsAst);
  toast("Catégorie supprimée", () => { const l = catsAst().slice(); l.splice(i, 0, c); sauverCatsAst(l); if ($("#ac-l")) sansAnim(ouvrirCatsAst); });
}
document.addEventListener("input", e => {
  const x = e.target, oc = x.closest && x.closest(".ac");
  if (oc) { const id = oc.dataset.ac, v = x.value; clearTimeout(catAstTimer); catAstTimer = setTimeout(() => renommerCatAst(id, v), 400); }
  if (x.id === "ast-ic-q") $("#ast-ic-g").innerHTML = grilleIcAst(norm(x.value.trim()));
});
document.addEventListener("change", e => {
  const oc = e.target.closest && e.target.closest(".ac"); if (!oc) return;
  clearTimeout(catAstTimer); renommerCatAst(oc.dataset.ac, e.target.value);
  const c = catAst(oc.dataset.ac), v = e.target.value.trim();
  if (c && v && norm(v) !== norm(c.nom)) toast("Cette catégorie existe déjà");
  if (c) e.target.value = c.nom;
});
document.addEventListener("keydown", e => {
  if (e.key !== "Enter") return;
  if (e.target.id === "ac-nom") ajouterCatAst(); else if (e.target.closest(".ac input")) e.target.blur();
});

// true si le clic a été traité
function clicAstuces(t) {
  const v = (attr, f) => { const el = t.closest(`[data-${attr}]`); if (!el) return false; f(el.getAttribute("data-" + attr), el); return true; };
  const act = t.closest("[data-act^='ast-']");
  if (act) {
    const id = astuceOuverte(), cle = S.bq.detail;
    ({ "ast-nouveau": () => editerAstuce({ cat: S.sect === "astuces" ? S.astCat : "" }), "ast-modifier": () => editerAstuce(astuceDe(id)), "ast-suppr": supprimerAstuce, "ast-garder": garderAstuce, "ast-icone": ouvrirIconesAst, "ast-cat-plus": ajouterCatAst,
      "ast-nouveau-ing": () => { const e = banque().find(x => x.cle === cle); if (e) editerAstuce({ ings: [e.court] }, cle); } })[act.dataset.act]();
    return true;
  }
  return v("ast", ouvrirAstuce)
    || v("ast-f", id => { S.astCat = S.astCat === id ? "" : id; vibrer("pas"); majSect(); })
    || v("ast-ing", n => ouvrirFicheBanque(ajouterBanque(n).cle))
    || v("ast-x", i => { te.ings.splice(+i, 1); vibrer("retire"); majIngsAst(); if (drOuvert()) majDr(); })
    || v("ast-plus", n => { te.ings.push(n); vibrer("ajout"); basculerDr(false); majIngsAst(); })
    || v("ast-lier", id => {
      const a = astuceDe(id), e = banque().find(x => x.cle === S.bq.detail); if (!a || !e) return;
      a.ings = [...(a.ings || []), e.court]; ecrireAstuce(a); vibrer("ajout");
      if (document.activeElement) document.activeElement.blur();   // sinon la fiche ne se redessine pas (garde de majFicheIng)
      sansAnim(majFicheIng);
    })
    || v("ast-ic", k => { te.icone = k; fermerIconesIng(); vibrer("pas"); majIconeAst(); })
    || v("ast-o", id => { astDepliees.has(id) ? astDepliees.delete(id) : astDepliees.add(id); vibrer("pas"); if (document.activeElement) document.activeElement.blur(); sansAnim(majFicheIng); })
    || v("ast-mod", id => editerAstuce(astuceDe(id), S.bq.detail))
    || v("ac-x", (x, el) => supprimerCatAst(el.closest(".ac").dataset.ac))
    || v("ac-t", (x, el) => {
      const oc = el.closest(".ac"), t1 = TEINTES_AST[(TEINTES_AST.indexOf(oc.dataset.teinte) + 1) % TEINTES_AST.length];
      oc.dataset.teinte = t1; vibrer("pas"); sauverCatsAst(catsAst().map(c => c.id === oc.dataset.ac ? Object.assign({}, c, { t: t1 }) : c));
    });
}

// --- Excel : onglet « Astuces » (une ligne vide de photo n'efface jamais celle de l'appli) ---
const COLONNES_AST = [["titre", "Titre", 34], ["cat", "Catégorie", 14], ["texte", "Texte", 70], ["ings", "Ingrédients", 28], ["lien", "Lien", 30], ["photo", "Photo", 11], ["icone", "Icône", 16], ["id", "ID", 24]];
async function feuilleAstuces(wb) {
  if (!S.astuces.length) return;
  const H = 45, lignes = [];
  for (const a of S.astuces.slice().sort((x, y) => y.cree - x.cree)) {
    const f = (a.icone || "").startsWith("f:") && ICONES[a.icone.slice(2)];
    lignes.push({ _image: await pngDe(imgAst(a, 32)), titre: a.titre, cat: (catAst(a.cat) || { nom: "" }).nom, texte: a.texte || "", ings: (a.ings || []).join("; "), lien: a.lien || "", icone: f || a.icone || "", id: a.id, src: a.photo && S.photos[a.photo] });
  }
  const ws = ajouterFeuille(wb, "Astuces", [{ header: "", key: "_img", width: 8.5 }, ...COLONNES_AST.map(([key, header, width]) => ({ key, header, width }))], lignes, { hauteur: H, figer: 2 });
  ws.getRow(1).height = HAUTEUR_XL;
  for (const [k, l] of lignes.entries()) {
    [2, 4, 5, 6].forEach(c => { ws.getRow(k + 2).getCell(c).alignment = { vertical: "middle", wrapText: true }; });
    if (!l.src) continue;
    const im = await new Promise(ok => { const x = new Image(); x.onload = x.onerror = () => ok(x); x.src = l.src; });
    const e = Math.min(70 / (im.width || 1), 54 / (im.height || 1));
    ws.addImage(wb.addImage({ base64: l.src.split(",")[1], extension: "jpeg" }), { tl: { col: 6.06, row: k + 1.06 }, ext: { width: Math.round(im.width * e), height: Math.round(im.height * e) }, editAs: "oneCell" });
  }
}
function lireAstuces(wb) {
  const ws = wb.worksheets.find(w => norm(w.name) === "astuces"), out = []; if (!ws) return out;
  const cols = {}, photos = {};
  ws.getRow(1).eachCell((c, i) => { const k = COLONNES_AST.find(x => norm(x[1]) === norm(valeurCase(c.value))); if (k) cols[k[0]] = i; });
  ws.getImages().forEach(im => {
    const f = wb.getImage(Number(im.imageId)); if (!f || !f.buffer || !/png|jpe?g/i.test(f.extension || "")) return;
    if (Math.floor(im.range.tl.nativeCol ?? im.range.tl.col) + 1 !== cols.photo) return;   // l'icône (1re colonne) n'est pas une photo
    photos[Math.floor(im.range.tl.nativeRow ?? im.range.tl.row) + 1] = new Blob([f.buffer], { type: "image/" + (/png/i.test(f.extension) ? "png" : "jpeg") });
  });
  ws.eachRow((rang, n) => {
    if (n === 1) return;
    const l = {}; COLONNES_AST.forEach(([k]) => { l[k] = cols[k] ? String(valeurCase(rang.getCell(cols[k]).value)).trim() : ""; });
    if (!l.titre) return;
    const f = Object.keys(ICONES).find(k => norm(ICONES[k]) === norm(l.icone));
    out.push({ id: l.id, titre: l.titre, texte: l.texte, cat: l.cat, lien: /^https?:\/\//i.test(l.lien) ? l.lien : "", ings: l.ings.split(/[;\n]+/).map(x => x.trim()).filter(Boolean), icone: f ? "f:" + f : /^[mp]:/.test(l.icone) ? l.icone : "", fichier: photos[n] });
  });
  return out;
}
const astuceConnue = l => (l.id && astuceDe(l.id)) || S.astuces.find(a => norm(a.titre) === norm(l.titre));
// Comme À tester : ajoute et met à jour, ne supprime jamais
async function fusionAstuces(lignes, mode) {
  const t0 = Date.now();
  for (const [rang, l] of lignes.entries()) {
    const avant = astuceConnue(l);
    if (avant && mode === "ajout") continue;
    const a = avant ? Object.assign({}, avant) : { id: l.id ? idDe(l.id) : nouvelId(l.titre), cree: t0 - rang };
    ["titre", "texte", "lien", "icone"].forEach(k => { if (l[k]) a[k] = l[k]; });
    if (l.ings.length) { a.ings = l.ings; l.ings.forEach(n => ajouterBanque(n)); }
    if (l.cat) a.cat = creerCatAst(l.cat).id;
    if (l.fichier && !a.photo) try { const src = await reduirePhoto(l.fichier), id = idPhoto(); ecrirePhoto(id, a.id, src); a.photo = id; } catch (e) { console.error(e); }
    if (avant && stable(avant) === stable(a)) continue;
    S.astuces = [...S.astuces.filter(x => x.id !== a.id), a]; ecrireAstuce(a);
  }
}

/* ---------- 7. Réglages, thème, Excel ---------- */

// Thème : réglage de CET appareil (pas synchronisé)
const SOMBRE = window.matchMedia("(prefers-color-scheme: dark)");
function appliquerTheme() {
  const c = lireLocal("fx-theme", "auto");
  document.documentElement.dataset.theme = c === "auto" ? (SOMBRE.matches ? "sombre" : "clair") : c;
}
SOMBRE.addEventListener("change", appliquerTheme); // le téléphone passe en sombre le soir : on suit si « Auto »
// Réglages : sections dessinées par reglages-communs.js (même ordre dans toutes mes applis)
const blocSync = document.createElement("div");
blocSync.className = "reg";
blocSync.innerHTML = `<span>Synchro</span><span id="sync" class="sync"></span>`;
const siConnecte = f => () => uid ? f() : (toast("Connecte-toi d'abord"), false);
// Avant 1.4.3 la date du dernier export était dans fx-dernier-export : passée une fois au module
if (+lireLocal("fx-dernier-export", 0)) {
  if (!lireLocal("rc-" + NOM_APPLI, "")) ecrireLocal("rc-" + NOM_APPLI, JSON.stringify({ sauvegarde: +lireLocal("fx-dernier-export", 0) }));
  try { localStorage.removeItem("fx-dernier-export"); localStorage.removeItem("fx-rappel-export"); } catch (e) { /* stockage bloqué */ }
}

ReglagesCommuns.init({
  appli: NOM_APPLI, nom: "Foodix", version: VERSION,
  classes: { titre: "sect", ligne: "reg", valeur: "val", segments: "seg", bouton: "btn", boutons: "rg-btns", nombre: "rg-nombre",
    panneau: "fiche", tete: "fi-hd", teteTitre: "titre-r", retour: "ib" },
  classeEcran: "voile",
  icone: nom => nom === "chevron" ? icone("right") : nom === "exporter" ? icone("download") : nom === "importer" ? icone("upload") : "",
  theme: { lire: () => lireLocal("fx-theme", "auto"), changer: v => { ecrireLocal("fx-theme", v); appliquerTheme(); } },
  notes: siConnecte(() => NotesIdees.ouvrir(S.idees, sauverIdees)),
  excel: { exporter: siConnecte(exporter), importer: siConnecte(() => $("#fichier").click()) },
  compte: { info: () => uid ? S.compte : "Pas connecté", synchro: blocSync, deconnecter: MODE_DEMO ? null : siConnecte(deconnecter) },
  reinit: { cles: ["fx-theme", "fx-anim", "fx-vibr", "fx-icones", "fx-veille", "fx-son", "fx-mag", "fx-c-col", "fx-c-art", "fx-c-anim", "fx-c-bul", "fx-c-duo", "fx-astuces", "fx-regroupe", "fx-tri", "fx-liste", "fx-replies", "fx-panneau", "fx-lc", "fx-lp"] },
  pret: () => S.pret && !MODE_DEMO && S.recettes.length > 0,
  // La touche retour est gérée par fermerDessus()
  garde: { ouvrir: () => null, fermer: () => {} },
  apres: () => majSynchro()
});
// Réglages de cet appareil gardés en « oui » / « non »
const interLocal = (nom, cle, apres = () => {}) => ({ nom, interrupteur: true, lire: () => lireLocal(cle, "oui") !== "non", changer: v => { ecrireLocal(cle, v ? "oui" : "non"); apres(); } });

function ouvrirReglages() {
  importEnAttente = null;
  ["recette", "archive"].forEach(k => delete $("#modal").dataset[k]);
  $("#modal").innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche" role="dialog" aria-label="Réglages">
    <div class="fi-hd"><h2 class="titre-r" style="flex:1">Réglages</h2><button class="ib" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    <div id="reglages-communs"></div>
    <input type="file" id="fichier" accept=".xlsx" hidden>
  </div></div>`;
  const imp = document.createElement("div");   // résultat de l'import, sous les boutons Excel
  imp.id = "imp";
  let restaurer = null;
  if (uid && S.avantImport && Array.isArray(S.avantImport.recettes)) {
    restaurer = document.createElement("button");
    restaurer.className = "reg"; restaurer.dataset.act = "restaurer-import";
    restaurer.innerHTML = `<span>Restaurer avant l'import</span><span class="val">${dateCourte(S.avantImport.quand)} ›</span>`;
  }
  const aCompleter = () => { const n = S.recettes.filter(r => Object.values(GROUPES_CP).some(g => g.manque(r))).length; return n ? n + " à compléter" : ""; };
  ReglagesCommuns.dessiner($("#reglages-communs"), {
    avant: uid ? [
      { titre: "Recettes", lignes: [
        { nom: "Ordre des catégories", ouvrir: ouvrirOrdreCats },
        { nom: "Couleurs des sections", ouvrir: ouvrirCouleursSect },
        { nom: "Rayons", ouvrir: () => { rayDepuis = true; ouvrirRayons(); } },
        { nom: "Mes livres", valeur: () => livres().length || "", ouvrir: () => { livresDirect = false; ouvrirLivres(); } },
        { nom: "Compléter mes recettes", valeur: aCompleter, ouvrir: ouvrirCompleter },
        ...(aVerifier().length ? [{ nom: "À vérifier", valeur: () => aVerifier().length, ouvrir: () => ouvrirVerif() }] : []),
        ...(listeIc().length ? [{ nom: "Icônes à vérifier", valeur: () => listeIc().length, ouvrir: ouvrirIcv }] : [])
      ] },
      { titre: "Courses", lignes: [{ nom: "Liste de courses", ouvrir: ouvrirReglCourses }] },
      { titre: "Astuces", lignes: [
        { nom: "Liste", choix: [["detail", "Détaillée"], ["titres", "Titres"]], lire: () => lireLocal("fx-astuces", "detail"), changer: v => { ecrireLocal("fx-astuces", v); majEcranAst(); } },
        { nom: "Catégories", valeur: () => catsAst().length || "", ouvrir: ouvrirCatsAst }
      ] },
      { titre: "Cuisine", lignes: [
        { nom: "Personnes par défaut", nombre: { min: 1, max: 12 }, lire: () => S.prefs.persDefaut || S.prefs.pers, changer: v => { S.prefs.persDefaut = v; sauverPrefs(); } },
        interLocal("Écran allumé en cuisinant", "fx-veille"),
        interLocal("Son des minuteurs", "fx-son")
      ] }
    ] : [],
    affichage: [
      estPC() ? null : { nom: "Recettes", choix: [["lignes", "Lignes"], ["blocs", "Blocs"], ["deux", "2 colonnes"]], lire: vueListe,
        changer: v => { ecrireLocal("fx-liste", v); if (S.onglet === "recettes" && $("#liste")) majListe(); } },
      { nom: "Menu", choix: [["mots", "Mots"], ["symboles", "Symboles"]], lire: () => lireLocal("fx-menu-mots", "mots"),
        changer: v => { ecrireLocal("fx-menu-mots", v); if (S.onglet === "menu") renderMenu(); } },
      { nom: "Icônes", valeur: () => styleIcones() === "perso" ? "Perso" : "Foodix", ouvrir: ouvrirIcones },
      { nom: "Animations", choix: [["completes", "Complètes"], ["simples", "Simples"]], lire: () => lireLocal("fx-anim", "completes"),
        changer: v => { ecrireLocal("fx-anim", v); document.documentElement.dataset.anim = v; } },
      navigator.vibrate ? interLocal("Vibration", "fx-vibr", () => vibrer("coche")) : null
    ],
    donnees: [{ element: imp }, restaurer ? { element: restaurer } : null]
  });
}

// Icônes : style de CET appareil (comme le thème) ; les textures, elles, sont synchronisées
// « perso » = mes icônes d'atelier, sinon les textures Minecraft, sinon Foodix (l'ancien réglage « minecraft » vaut « perso »)
const styleIcones = () => lireLocal("fx-icones", "foodix") === "foodix" ? "foodix" : "perso";
const mcActif = () => styleIcones() === "perso" && Object.keys(MC.tex).length > 0;
function appliquerIcones() { MC.actif = mcActif(); MC.perso = styleIcones() === "perso"; }
function ouvrirIcones() {
  const c = lireLocal("fx-icones", "foodix"), n = Object.keys(MC.tex).length;
  const choix = [["foodix", "Foodix", "Dessins de base"], ["perso", "Perso", "Mes icônes, sinon Minecraft"]];
  $("#modal").innerHTML = `<div class="voile" data-act="fermer-fond"><div class="fiche" role="dialog" aria-label="Icônes">
    <button class="retour" data-act="reglages">‹ Réglages</button>
    <h2 class="titre-r">Icônes</h2>
    ${choix.map(([v, nom, desc]) => `<button class="choix ${v === c ? "on" : ""}" data-act="icones-style" data-v="${v}"><span class="rond"></span><span><b>${nom}</b>${desc ? `<small>${desc}</small>` : ""}</span></button>`).join("")}
    ${n ? `<div class="mc-apercu">${Object.keys(MC.tex).slice(0, 40).map(k => `<img class="px" src="${MC.tex[k]}" width="20" height="20" alt="">`).join("")}</div>` : ""}
    <div class="sect">Textures</div>
    <div class="reg" style="justify-content:flex-start"><label class="btn">Importer<input type="file" id="f-tex" accept=".json,.png,application/json,image/png" multiple hidden></label>
      ${n ? `<button class="btn" data-act="tex-effacer">Effacer</button>` : ""}</div>
  </div></div>`;
}
// Choix d'une texture (fiche ingrédient, ou recette) : case Chercher + grille qui défile.
// Seule la grille est redessinée pendant la frappe (sinon le clavier se ferme).
let texCtx = { attr: "", actuel: "", auto: "" }, texQ = "";
function grilleTex() {
  const { attr, actuel, auto } = texCtx;
  return (auto ? `<button type="button" class="bq-ic auto ${actuel ? "" : "on"}" data-${attr}="" aria-label="Automatique">${auto}<small>Auto</small></button>` : "")
    + mcCherche(texQ).map(k => `<button type="button" class="bq-ic ${actuel === k ? "on" : ""}" data-${attr}="${esc(k)}" aria-label="${esc(k.replace(/[_-]/g, " "))}"><img class="px" src="${MC.tex[k]}" width="24" height="24" alt=""></button>`).join("");
}
function htmlChoixTex(attr, actuel, auto) {
  if (texCtx.attr !== attr) texQ = "";
  texCtx = { attr, actuel: actuel || "", auto };
  return `<input class="saisie tex-q" id="tex-q" placeholder="Chercher… (fromage, curry…)" value="${esc(texQ)}" autocomplete="off" enterkeyhint="search">
    <div class="bq-icones tex-grille" id="tex-grille">${grilleTex()}</div>`;
}

// Import : un paquet .json ({ textures: { nom: "data:image/png;base64,…" } }) et/ou des .png (nom du fichier = nom de la texture)
async function importerTextures(fichiers) {
  const lire = f => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; f.type === "application/json" || /\.json$/i.test(f.name) ? r.readAsText(f) : r.readAsDataURL(f); });
  const neuf = {};
  try {
    for (const f of fichiers) {
      const v = await lire(f);
      if (/\.json$/i.test(f.name)) {
        const p = JSON.parse(v); if (p && p.format === "foodix-icones") return importerPaquetIc(p);
        const t = (p && p.textures) || {};
        Object.entries(t).forEach(([k, d]) => { if (typeof d === "string" && d.startsWith("data:image/png;base64,") && d.length < 20000) neuf[k] = d; });
      } else if (/\.png$/i.test(f.name) && v.length < 20000) neuf[f.name.replace(/\.png$/i, "").toLowerCase().replace(/[^a-z0-9_]/g, "_")] = v;
    }
  } catch (e) { console.error(e); return toast("Fichier illisible"); }
  const n = Object.keys(neuf).length;
  if (!n) return toast("Aucune texture trouvée");
  MC.tex = Object.assign({}, MC.tex, neuf);
  sauverTextures();
  if (styleIcones() !== "perso") ecrireLocal("fx-icones", "perso");  // on vient d'importer : on veut voir le résultat
  appliquerIcones(); render(); ouvrirIcones();
  toast(n + " texture" + (n > 1 ? "s" : "") + " importée" + (n > 1 ? "s" : ""));
}
function effacerTextures() {
  const avant = MC.tex;
  MC.tex = {}; sauverTextures(); appliquerIcones(); render(); ouvrirIcones();
  toast("Textures effacées", () => { MC.tex = avant; sauverTextures(); appliquerIcones(); render(); if ($(".fiche[aria-label=Icônes]")) ouvrirIcones(); });
}

// --- Export : un vrai fichier .xlsx propre, au style commun de mes applis ---
function versCase(type, k, v) {
  if (type === "oui") return v ? "Oui" : "Non";
  if (type === "niv") return v ? NIVEAUX[k][v - 1] : "";
  if (type === "liste") return (v || []).join("; ");
  if (type === "etapes") return etapesVersCase(v);
  if (type === "page") return /^\d+$/.test(v || "") ? +v : v || "";
  if (type === "verif") return Object.keys(v || {}).map(nomChamp).join("; ");
  return v ?? "";
}
// Colonnes des onglets « Ingrédients » et « Produits ménagers » (Type : seulement relu dans les anciens fichiers « Banque d'ingrédients »)
const COLONNES_BANQUE = [["nom", "Nom", 24], ["type", "Type", 11], ["rayon", "Rayon", 24], ["sous", "Sous-catégorie", 20], ["rec", "Récurrent", 10, "c"], ["placard", "Placard", 10, "c"], ["icone", "Icône", 12], ["prix", "Prix repère", 13, "c"], ["note", "Note", 40], ["nb", "Nb", 6, "c"], ["recettes", "Recettes", 80]];
// e : écriture complète dans les recettes, si ce n'est pas « ingrédient + variante »
const COLONNES_VARS = [["ing", "Ingrédient", 24], ["n", "Variante", 26], ["e", "Écrit dans les recettes", 28], ["a", "Avis", 10, "c"], ["t", "Note", 70]];
const COLONNES_RAYONS = [["type", "Type", 18], ["nom", "Rayon", 34], ["sous", "Sous-catégories", 90], ["id", "ID", 16]];
// Largeurs resserrées des colonnes Recettes dans l'Excel (les autres : celles de COLONNES)
const LARG_XL = { nom: 30, famille: 12, variante: 12, categorie: 14, saison: 8, origine: 11, preparation: 11, vege: 6, favori: 7, prep: 9, date: 8, luxe: 6, prix: 5, difficulte: 9, temps: 8, maitrise: 11, alcool: 12, alcoolBase: 14, verre: 11, methode: 10, portions: 8, ingredients: 90, suggeres: 10, source: 24, page: 7, lien: 24, notes: 40, etapes: 60, averif: 26, id: 28 };
const CENTRE_XL = new Set(["vege", "favori", "prep", "date", "luxe", "prix", "portions", "suggeres", "page"]);
const HAUTEUR_XL = 21;  // points : toutes les lignes pareilles, image comprise

// Dessin (balise <img> de ingImg / dishImg) -> PNG 32 px aux pixels nets, pour l'Excel (qui lisse les petites images)
const pngCache = new Map();
// Pixels bruts : une balise <img> applique le profil de couleurs de l'écran aux textures (gAMA/sRGB), l'export différait d'un appareil à l'autre
async function toile32(src) {
  let im = null;
  try {
    const o = Uint8Array.from(atob(src.slice(src.indexOf(",") + 1)), c => c.charCodeAt(0));   // pas de fetch(data:) : bloqué par la CSP
    im = await createImageBitmap(new Blob([o], { type: src.slice(5, src.indexOf(";")) }), { colorSpaceConversion: "none" });
  } catch (e) { im = await new Promise(ok => { const x = new Image(); x.onload = () => ok(x); x.onerror = () => ok(null); x.src = src; }); }
  if (!im) return null;
  const c = document.createElement("canvas"); c.width = c.height = 32;
  const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingEnabled = false; x.drawImage(im, 0, 0, 32, 32);
  return c;
}
function pngDe(balise) {
  const src = (balise.match(/src="([^"]+)"/) || [])[1];
  if (!src) return Promise.resolve("");
  if (!pngCache.has(src)) pngCache.set(src, toile32(src).then(c => c ? c.toDataURL("image/png") : ""));
  return pngCache.get(src);
}
// Lignes groupées : [{ _titre }, lignes du groupe…, { _titre }, …]
const enGroupes = (groupes) => groupes.flatMap(([titre, l]) => l.length ? [{ _titre: titre }, ...l] : []);

async function classeurRecettes() {
  const ExcelJS = await chargerExcelJS();
  const wb = new ExcelJS.Workbook();
  const opt = { hauteur: HAUTEUR_XL, figer: 2 };
  const colImg = { header: "", key: "_img", width: 4.6 };

  // Recettes, groupées par catégorie (la plus fournie d'abord). Image, Nom… et l'ID tout au bout (il ne sert qu'à l'import).
  const cols = [...COLONNES.filter(c => c[0] !== "id"), COLONNES.find(c => c[0] === "id")];
  const ligneRec = async r => {
    const l = { _image: await pngDe(dishImg(r, 32)) };
    cols.forEach(([k, , , type]) => { l[k] = versCase(type, k, k === "suggeres" ? r.ingredientsSource === "suggestion" : r[k]); });
    return l;
  };
  const parCat = {};
  S.recettes.forEach(r => { (parCat[r.categorie || "Sans catégorie"] ||= []).push(r); });
  const cats = Object.keys(parCat).sort((a, b) => (a === "Sans catégorie") - (b === "Sans catégorie") || parCat[b].length - parCat[a].length || a.localeCompare(b, "fr"));
  const groupesRec = await Promise.all(cats.map(async c => [c, await Promise.all(parCat[c].sort(parNom).map(ligneRec))]));
  ajouterFeuille(wb, "Recettes", [colImg, ...cols.map(([k, h, w]) => ({ header: h, key: k, width: LARG_XL[k] || w, centre: CENTRE_XL.has(k) }))], enGroupes(groupesRec), opt);

  // Ingrédients et Produits ménagers, groupés par rayon (ordre du magasin). Relus à l'import :
  // on peut y changer le nom (même ingrédient), le rayon, « récurrent », « souvent au placard », l'icône, ou ajouter des articles.
  const rangs = ordreRayons(), ordre = r => rangs.indexOf(r);
  const tous = banque();
  const feuilleBanque = async (nom, menage) => {
    const liste = tous.filter(e => e.menage === menage).sort((a, b) => ordre(a.rayon) - ordre(b.rayon) || parSous(a, b));
    const parRayon = new Map();
    for (const e of liste) {
      const l = {
        _image: await pngDe(ingImg(e.nom, 32, e.icone, e.mc, e.menage)),
        nom: e.nom, rayon: libelleRayon(e.rayon), sous: (sousDe(e.rayon).find(s => s.id === e.sous) || {}).nom || "", rec: e.rec ? "Oui" : "Non", placard: e.placard ? "Oui" : "Non",
        icone: e.icone && ICONES[e.icone] ? ICONES[e.icone] : "", nb: e.recettes.length || "", recettes: e.recettes.map(r => r.nom).join("; "),
        prix: e.prix ? prixTexte(e.prix) : "", note: e.note || ""
      };
      const t = libelleRayon(e.rayon);
      if (!parRayon.has(t)) parRayon.set(t, []);
      parRayon.get(t).push(l);
    }
    const garder = menage ? ["nom", "rayon", "sous", "rec", "icone", "prix", "note"] : ["nom", "rayon", "sous", "rec", "placard", "icone", "prix", "note", "nb", "recettes"];
    const c = COLONNES_BANQUE.filter(x => garder.includes(x[0])).map(([k, h, w, centre]) => ({ header: h, key: k, width: w, centre: !!centre }));
    ajouterFeuille(wb, nom, [colImg, ...c], enGroupes([...parRayon]), opt);
  };
  await feuilleBanque("Ingrédients", false);
  await feuilleBanque("Produits ménagers", true);
  // Onglet « Variantes » (« Variétés » avant 2.0.2) : une ligne par variante (relu à l'import)
  const lv = [];
  for (const e of tous.filter(x => x.vars)) {
    const _image = await pngDe(ingImg(e.nom, 32, e.icone, e.mc, e.menage));
    for (const v of e.vars) lv.push({ _image: v.mc ? await pngDe(ingImg(e.nom, 32, e.icone, v.mc, e.menage)) : _image, ing: e.nom, n: v.n, e: v.e || "", a: v.a ? AVIS[v.a] : "", t: v.t || "" });
  }
  if (lv.length) ajouterFeuille(wb, "Variantes", [colImg, ...COLONNES_VARS.map(([k, h, w, c]) => ({ header: h, key: k, width: w, centre: !!c }))], lv, opt);
  // Onglet « Rayons » : dans l'ordre du magasin (relu à l'import)
  const lr = [false, true].flatMap(men => listeRayons(men).map(r => ({ type: men ? "Produits ménagers" : "Ingrédients", nom: r.nom, sous: r.sous.map(s => s.nom).join("; "), id: r.id })));
  ajouterFeuille(wb, "Rayons", COLONNES_RAYONS.map(([k, h, w]) => ({ header: h, key: k, width: w })), lr, { hauteur: HAUTEUR_XL, figer: 2 });

  // Onglet « Familles », juste pour lire (ignoré à l'import) : les variantes et ce qu'elles ont en commun
  const fams = [...new Set(S.recettes.map(r => r.famille).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")).map(f => {
    const l = S.recettes.filter(r => r.famille === f);
    return { famille: f, variantes: l.map(r => r.variante || r.nom).join("; "), communs: (l[0].ingredients || []).filter(t => l.every(x => (x.ingredients || []).includes(t))).join("; ") };
  });
  if (fams.length) ajouterFeuille(wb, "Familles", [{ header: "Famille", key: "famille", width: 20 }, { header: "Variantes", key: "variantes", width: 36 }, { header: "Ingrédients communs", key: "communs", width: 90 }], fams, { hauteur: HAUTEUR_XL, figer: 1 });
  if (livres().length) ajouterFeuille(wb, "Livres", [{ header: "Titre", key: "titre", width: 44 }, { header: "Nb", key: "nb", width: 6, centre: true }], livres().map(t => ({ titre: t, nb: recettesDuLivre(t).length || "" })), { hauteur: HAUTEUR_XL, figer: 1 });
  await feuilleTests(wb);
  await feuilleAstuces(wb);
  return wb;
}
// true si le fichier est parti (le module de Réglages en garde la date pour le rappel de sauvegarde)
async function exporter() {
  toast("Préparation du fichier…");
  try { await telechargerClasseur(await classeurRecettes(), NOM_APPLI); toast("Fichier téléchargé"); return true; }
  catch (e) { console.error(e); toast("Export impossible, réessaie"); return false; }
}

// --- Import : fusionne le fichier avec mes recettes ---
// Même ID (ou même nom) : mise à jour, une case vide n'efface rien. Sinon : ajout.
let importEnAttente = null;

// Valeur brute d'une case Excel (texte, nombre, lien, formule…)
function valeurCase(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if (v.richText) return v.richText.map(t => t.text).join("");
    if (v.hyperlink) return typeof v.text === "string" ? v.text : v.hyperlink;
    if ("result" in v) return valeurCase(v.result);
    return "";
  }
  return v;
}
// Une case -> valeur de l'appli ; undefined = case vide (on ne touche à rien)
function depuisCase(type, k, v) {
  const s = String(v).trim();
  if (s === "") return undefined;
  if (type === "oui") return /^(oui|1|x|vrai|true)$/i.test(s);
  if (type === "niv") {
    const i = NIVEAUX[k].findIndex(l => norm(l) === norm(s));
    return i >= 0 ? i + 1 : [1, 2, 3].includes(+s) ? +s : undefined;
  }
  if (type === "nombre") return +s > 0 ? +s : undefined;
  if (type === "liste") return s.split(/[;\n]+/).map(x => x.trim()).filter(Boolean);
  if (type === "etapes") return etapesDepuisCase(s);
  if (type === "verif") return s.split(/[;\n]+/).map(x => COLONNES.find(c => norm(c[1]) === norm(x.trim()))).filter(c => c && !["id", "averif"].includes(c[0])).map(c => c[0]);
  return s;
}

function lireRecettes(wb) {
  // Pas d'onglet « Recettes » : la 1re feuille, sauf si c'est une feuille de banque (fichier d'ingrédients seuls)
  const ws = wb.worksheets.find(w => norm(w.name).startsWith("recette")) || wb.worksheets.find((w, i) => i === 0 && !/^(banque|ingredient|produits menager)/.test(norm(w.name)));
  if (!ws) return [];
  const parEntete = {};
  COLONNES.forEach(c => { parEntete[norm(c[1])] = c; });
  ["À l'avance", "Prepmeal"].forEach(h => { parEntete[norm(h)] = COLONNES.find(c => c[0] === "prep"); });  // anciens en-têtes de cette colonne
  const cols = [];
  ws.getRow(1).eachCell((c, i) => { cols[i] = parEntete[norm(valeurCase(c.value))]; });
  const out = [];
  ws.eachRow((rang, n) => {
    if (n === 1) return;
    const o = {};
    const vides = [];  // colonnes présentes mais vides : effacées en mode « Tout remplacer »
    cols.forEach((c, i) => { if (!c) return; const v = depuisCase(c[3], c[0], valeurCase(rang.getCell(i).value)); if (v !== undefined) o[c[0]] = v; else vides.push(c[0]); });
    if (o.nom) out.push(Object.assign(o, { __vides: vides }));
  });
  return out;
}

// Relit l'onglet « Banque d'ingrédients » (s'il est là) : [{ nom, menage, rayon, rec, placard }]. Une case vide ne change rien.
// Onglets lus : « Ingrédients » et « Produits ménagers » (depuis 0.13.0), ou l'ancien « Banque d'ingrédients » (colonne Type).
function lireBanque(wb) {
  const out = [];
  wb.worksheets.forEach(ws => {
    const nomF = norm(ws.name);
    const menageF = nomF.startsWith("produits menager") ? true : nomF.startsWith("ingredient") ? false : nomF.startsWith("banque") ? undefined : null;
    if (menageF !== null) lireUneBanque(wb, ws, menageF, out);
  });
  lireVarietes(wb, out);
  return out;
}
// Onglet « Rayons » -> { ing: [{ id, nom, sous: [noms] }], men: […] }, ou null
function lireRayons(wb) {
  const ws = wb.worksheets.find(w => norm(w.name) === "rayons"); if (!ws) return null;
  const cols = [], out = { ing: [], men: [] };
  ws.getRow(1).eachCell((c, i) => { const k = COLONNES_RAYONS.find(x => norm(x[1]) === norm(valeurCase(c.value))); if (k) cols[i] = k[0]; });
  ws.eachRow((rang, n) => {
    if (n === 1) return;
    const o = {}; cols.forEach((k, i) => { o[k] = nomNet(String(valeurCase(rang.getCell(i).value))); });
    const l = out[/menag/.test(norm(o.type || "")) ? "men" : "ing"];
    if (o.nom && !l.some(r => norm(r.nom) === norm(o.nom))) l.push({ id: o.id || "", nom: o.nom, sous: (o.sous || "").split(/[;\n]+/).map(nomNet).filter((s, i, t) => s && t.findIndex(x => norm(x) === norm(s)) === i) });
  });
  return out.ing.length || out.men.length ? out : null;
}
// Rayons de l'appli + ceux du fichier. ajout : ne fait qu'ajouter ; fusion : noms et ordre du fichier, le reste gardé après ; remplacer : ceux du fichier.
function confAvecRayons(lus, mode) {
  const c = copie(rayonsConf()), pris = new Set([...c.ing, ...c.men].map(r => r.id));
  ["ing", "men"].forEach(k => {
    if (!lus[k].length) return;
    const l = c[k], vus = [];
    lus[k].forEach(x => {
      let r = l.find(y => x.id && y.id === x.id && !vus.includes(y)) || l.find(y => norm(y.nom) === norm(x.nom) && !vus.includes(y));
      if (!r) { const id = x.id && !pris.has(x.id) ? x.id : idNeuf("r-"); pris.add(id); r = { id, nom: x.nom, sous: [] }; }
      const sous = x.sous.map(n => r.sous.find(s => norm(s.nom) === norm(n)) || { id: idNeuf("s-"), nom: n });
      if (mode === "ajout") r.sous = [...r.sous, ...sous.filter(s => !r.sous.includes(s))];
      else { if (!l.some(y => y !== r && norm(y.nom) === norm(x.nom))) r.nom = x.nom; r.sous = mode === "remplacer" ? sous : [...sous, ...r.sous.filter(s => !sous.includes(s))]; }
      vus.push(r);
    });
    c[k] = mode === "ajout" ? [...l, ...vus.filter(r => !l.includes(r))] : mode === "remplacer" ? vus : [...vus, ...l.filter(r => !vus.includes(r))];
  });
  c.renvois = (c.renvois || []).filter(x => ![...c.ing, ...c.men].some(r => r.id === x.de || r.sous.some(s => s.id === x.de)));
  return c;
}
// Onglet « Variantes » (ou « Variétés ») : rangées dans la ligne de leur ingrédient (ajoutée si l'onglet Ingrédients ne l'a pas)
function lireVarietes(wb, out) {
  const ws = wb.worksheets.find(w => ["variantes", "varietes"].includes(norm(w.name))); if (!ws) return;
  out.colVars = true;
  const cols = [], parCle = new Map(out.map(l => [cleBrute(l.nom), l]));
  ws.getRow(1).eachCell((c, i) => { const t = norm(valeurCase(c.value)), k = COLONNES_VARS.find(x => norm(x[1]) === t || (x[0] === "n" && t === "marque ou variete")); if (k) cols[i] = k[0]; });
  ws.eachRow((rang, n) => {
    if (n === 1) return;
    const o = {}; cols.forEach((k, i) => { o[k] = String(valeurCase(rang.getCell(i).value)).trim(); });
    if (!o.ing || !o.n) return;
    const cle = cleBrute(o.ing);
    let l = parCle.get(cle); if (!l) { l = { nom: o.ing }; parCle.set(cle, l); out.push(l); }
    const a = norm(o.a || "");
    (l.vars ||= []).push(Object.assign({ n: o.n, a: /^(aime|oui|\+|1)/.test(a) ? 1 : /^(pas|non|-)/.test(a) || o.a === "-1" ? -1 : 0 }, o.t ? { t: o.t } : {}, o.e ? { e: o.e } : {}));
  });
}
// Fusionner : une variété du même nom est mise à jour, les autres restent
function fusionVars(avant, lues) {
  const l = copie(avant || []);
  lues.forEach(v => { const i = l.findIndex(x => norm(x.n) === norm(v.n)); if (i < 0) l.push(v); else l[i] = Object.assign({}, l[i].t ? { t: l[i].t } : {}, l[i].e ? { e: l[i].e } : {}, l[i].mc ? { mc: l[i].mc } : {}, v); });
  return l;
}
// Onglet « Livres » : les titres que je n'ai pas encore. Aucun mode d'import n'en retire.
function lireLivres(wb) {
  const ws = wb.worksheets.find(w => norm(w.name) === "livres"), out = [];
  if (ws) ws.eachRow((rang, n) => { const t = String(valeurCase(rang.getCell(1).value)).trim(); if (n > 1 && t && !livreDe(t) && !out.some(x => norm(x) === norm(t))) out.push(t); });
  return out;
}
// Image posée dans une ligne (1re colonne) -> data URL. ExcelJS les range à part : ancrage (ligne) + fichier du classeur.
function imagesParLigne(wb, ws) {
  const m = new Map();
  ws.getImages().forEach(im => {
    const f = wb.getImage(Number(im.imageId));
    if (!f || !f.buffer || !/png|jpe?g|gif/i.test(f.extension || "")) return;
    const o = new Uint8Array(f.buffer); let s = "";
    for (let i = 0; i < o.length; i += 0x8000) s += String.fromCharCode.apply(null, o.subarray(i, i + 0x8000));
    m.set(Math.round(im.range.tl.nativeRow ?? im.range.tl.row) + 1, `data:image/${f.extension === "jpg" ? "jpeg" : f.extension};base64,` + btoa(s));
  });
  return m;
}
function lireUneBanque(wb, ws, menageF, out) {
  const images = imagesParLigne(wb, ws);
  const parEntete = {}, cols = [];
  COLONNES_BANQUE.forEach(c => { parEntete[norm(c[1])] = c[0]; });
  parEntete[norm("Souvent au placard")] = "placard";  // en-tête des fichiers d'avant 0.13.0
  ws.getRow(1).eachCell((c, i) => { cols[i] = parEntete[norm(valeurCase(c.value))]; });
  if (cols.includes("note")) out.colNotes = true;
  ws.eachRow((rang, n) => {
    if (n === 1) return;
    const o = {};
    cols.forEach((k, i) => { if (k) o[k] = String(valeurCase(rang.getCell(i).value)).trim(); });
    if (!o.nom) return;  // ligne vide ou titre de rayon
    const oui = v => v === "" || v == null ? undefined : /^(oui|1|x|vrai|true)$/i.test(v);
    const menage = o.type ? /menag/.test(norm(o.type)) : menageF;
    const e = { nom: o.nom, menage, rec: oui(o.rec), placard: oui(o.placard) };
    if (o.rayon) e.rayonT = o.rayon;   // en toutes lettres : l'onglet « Rayons » du même fichier peut le créer (voir fusionBanque)
    if (o.sous) e.sousT = o.sous;
    // Icône : son nom (« Oignon »), ou « Auto » pour revenir au dessin deviné d'après le nom. Vide = pas de changement.
    if (o.icone) {
      if (norm(o.icone) === "auto") e.icone = null;
      else { const id = Object.keys(ICONES).find(k => norm(ICONES[k]) === norm(o.icone) || k === norm(o.icone)); if (id) e.icone = id; }
    }
    if (o.note) e.note = o.note;
    const px = lirePrix(o.prix); if (px) e.prix = px;
    if (images.has(n)) e.img = images.get(n);  // devient une texture (imagesVersTextures)
    out.push(e);
  });
}
// Applique la banque relue (simuler = juste compter). Modes :
//   ajout     : seulement les articles inconnus
//   fusion    : + réglages des articles connus mis à jour (une case vide ne change rien)
//   remplacer : la banque devient celle du fichier ; ce qui n'y est pas perd ses réglages (ou disparaît s'il n'est dans aucune recette).
//               Une texture choisie à la main est gardée, sauf si le fichier donne une image pour cet article.
function fusionBanque(lignes, simuler, mode = "fusion") {
  let ajout = 0, maj = 0, retire = 0, efface = 0;
  let ancien = null, conf = null;
  // Textes du fichier -> identifiants. Une sous-catégorie inconnue est créée ; un rayon inconnu est ignoré (faute de frappe probable).
  const placer = (l, menage, rayon) => {
    const o = {}, r = l.rayonT && listeRayons(menage).find(x => norm(x.nom) === norm(l.rayonT) || x.id === l.rayonT);
    if (r) o.rayon = r.id;
    if (!l.sousT) { if (r && r.id !== rayon) o.sous = ""; return o; }
    const id = o.rayon || rayon, s = sousDe(id).find(x => norm(x.nom) === norm(l.sousT));
    if (s) o.sous = s.id;
    else if (simuler) o.sous = "?";
    else { conf ||= copie(rayonsConf()); o.sous = idNeuf("s-"); dansConf(conf, id).sous.push({ id: o.sous, nom: nomNet(l.sousT) }); S.prefs.rayons = conf; }
    return o;
  };
  if (mode === "remplacer") {
    // retire = ajoutés à la main (disparaissent) ; efface = ingrédients de recettes qui reprennent leurs réglages automatiques
    const dansFichier = new Set(lignes.map(l => cleBrute(l.nom)));
    const deRecettes = new Set(banque().filter(e => e.recettes.length).map(e => e.cle));
    S.banque.filter(b => !dansFichier.has(cleStockee(b))).forEach(b => { if (deRecettes.has(cleStockee(b))) efface++; else retire++; });
    if (!simuler) { ancien = S.banque; S.banque = []; }
  }
  const tous = new Map(banque().map(e => [e.cle, e]));
  lignes.forEach(l => {
    const cle = cleBrute(l.nom), e = tous.get(cle);
    if (!e && liens().has(cle)) return;   // rangé depuis comme variante d'un autre ingrédient
    if (!e) {
      ajout++;
      if (simuler) return;
      const b = { nom: l.nom, cle, menage: !!l.menage, rec: !!l.rec }, pl = placer(l, b.menage, rayonAuto(courtDe(l.nom), b.menage));
      if (pl.rayon) b.rayon = pl.rayon;
      if (pl.sous) { b.sous = pl.sous; b.rayon ||= rayonAuto(courtDe(l.nom), b.menage); }
      if (typeof l.placard === "boolean" && !b.menage) b.placard = l.placard;
      if (l.icone) b.icone = l.icone;
      ["mc", "note", "prix", "vars"].forEach(k => { if (l[k]) b[k] = copie(l[k]); });
      S.banque.push(b); tous.set(cle, b); return;
    }
    if (mode === "ajout") return;
    const chg = {};
    // Même ingrédient écrit autrement (« carotte » pour « carottes », « Pain » -> « pain ») : on garde la nouvelle écriture
    if (l.nom !== e.nom) Object.assign(chg, { nom: l.nom, nomFixe: true });
    if (l.menage !== undefined && l.menage !== e.menage) chg.menage = l.menage;
    if (l.rec !== undefined && l.rec !== e.rec) chg.rec = l.rec;
    const pl = placer(l, l.menage ?? e.menage, e.rayon);
    if (pl.rayon && pl.rayon !== e.rayon) chg.rayon = pl.rayon;
    if (pl.sous !== undefined && pl.sous !== (e.sous || "")) { chg.sous = pl.sous; chg.rayon ||= e.rayon; }
    if (l.placard !== undefined && !(l.menage ?? e.menage) && l.placard !== e.placard) chg.placard = l.placard;
    if (l.icone !== undefined && (l.icone || null) !== (e.icone || null)) chg.icone = l.icone;  // null = revenir au dessin automatique
    if (l.mc && l.mc !== e.mc) chg.mc = l.mc;
    if (l.note && l.note !== e.note) chg.note = l.note;
    if (l.prix && stable(l.prix) !== stable(e.prix)) chg.prix = l.prix;
    if (l.vars) { const v = fusionVars(e.vars, l.vars); if (stable(v) !== stable(e.vars)) chg.vars = v; }
    if (!Object.keys(chg).length) return;
    maj++;
    if (simuler) return;
    let b = entreeDe(cle);
    if (!b) { b = { nom: e.nom, cle, menage: e.menage, rec: false }; S.banque.push(b); }
    Object.assign(b, chg);
    if (b.icone === null) delete b.icone;
    if (!b.sous) delete b.sous;
  });
  if (!simuler) { liensC = null; const L = liens(); S.banque = S.banque.filter(b => !L.has(cleStockee(b))); }   // devenues des variantes
  if (conf) sauverPrefs();
  if (ancien) {
    const connus = new Set(banque().map(e => e.cle));
    // Fichier d'avant 1.5.1, sans ces colonnes : les notes d'ici sont gardées
    const garder = ["mc", ...(lignes.colNotes ? [] : ["note", "prix"]), ...(lignes.colVars ? [] : ["vars"])];
    ancien.filter(b => garder.some(k => b[k]) && connus.has(cleStockee(b))).forEach(b => {
      const cle = cleStockee(b);
      let n = entreeDe(cle);
      if (!n) { const e = banque().find(x => x.cle === cle); n = { nom: e.nom, cle, menage: e.menage, rec: false }; S.banque.push(n); }
      garder.forEach(k => { if (b[k] && !n[k]) n[k] = b[k]; });  // l'image du fichier passe avant
    });
  }
  if (!simuler && (ajout || maj || ancien)) sauverBanque();
  return { ajout, maj, retire, efface };
}

// Recettes relues. Modes : ajout (nouvelles seulement), fusion (+ mises à jour, une case vide ne change rien),
// remplacer (les recettes deviennent celles du fichier : cases vides effacées, recettes absentes supprimées).
function fusion(lignes, simuler, mode = "fusion") {
  const data = S.recettes.map(r => Object.assign({}, r));
  const parId = {}, parNomN = {};
  data.forEach((r, i) => { parId[r.id] = i; parNomN[norm(r.nom)] = i; });
  const touchees = new Set(), vues = new Set();
  const TYPES = Object.fromEntries(COLONNES.map(c => [c[0], c[3]]));
  let ajout = 0, maj = 0;
  lignes.forEach(ligne => {
    const o = Object.assign({}, ligne), vides = o.__vides || [], verif = o.averif || [];
    delete o.__vides; delete o.averif;
    let i = o.id && parId[o.id] !== undefined ? parId[o.id] : parNomN[norm(o.nom)];
    if ("suggeres" in o) { o.ingredientsSource = o.suggeres ? "suggestion" : "app"; delete o.suggeres; }
    if (i !== undefined) {
      vues.add(i);
      if (mode === "ajout") return;
      const avant = JSON.stringify(data[i]), old = Object.assign({}, data[i]);
      Object.keys(o).forEach(k => { if (k !== "id") data[i][k] = o[k]; });
      if (mode === "remplacer") vides.forEach(k => {
        if (k === "id" || k === "nom" || TYPES[k] === "nombre") return;  // une recette garde toujours ses portions
        if (k === "suggeres") data[i].ingredientsSource = "app";
        else if (TYPES[k] === "oui") data[i][k] = false;
        else if (TYPES[k] === "liste") data[i][k] = [];
        else delete data[i][k];
      });
      // « À vérifier » : une case vide citée là est voulue (effacée). Marquée seulement si la valeur change vraiment
      // (réimporter le même fichier ne remet pas les repères). averif = { champ: valeur d'avant ("" = vide) }
      verif.forEach(k => {
        const oui = TYPES[k] === "oui", vide = v => v === undefined || v === "" || (oui && !v);
        if (vides.includes(k) && k !== "nom" && !oui && TYPES[k] !== "liste") delete data[i][k];
        if (vide(old[k]) ? vide(data[i][k]) : stable(old[k]) === stable(data[i][k])) return;
        data[i].averif = Object.assign({ [k]: old[k] ?? (oui ? false : "") }, data[i].averif);
      });
      if (norm(old.nom) !== norm(data[i].nom)) relier(data, old.nom, data[i].nom).forEach(r => touchees.add(data.indexOf(r)));
      if (JSON.stringify(data[i]) === avant) return;  // rien n'a changé
      maj++;
    } else {
      let id = o.id ? idDe(o.id) : idDe(o.nom);
      while (parId[id] !== undefined) id += "-2";
      const r = Object.assign({ vege: false, favori: false, prep: false, date: false, portions: 2, ingredients: [], ingredientsSource: "app" }, o, { id });
      if (verif.length) r.averif = Object.fromEntries(verif.map(k => [k, TYPES[k] === "oui" ? false : ""]));
      data.push(r); i = data.length - 1;
      parId[id] = parNomN[norm(r.nom)] = i;
      vues.add(i);
      ajout++;
    }
    touchees.add(i);
  });
  const aSuppr = mode === "remplacer" ? data.filter((r, i) => !vues.has(i)) : [];
  if (!simuler) {
    const t = Date.now();
    const aEcrire = [...touchees].map(i => Object.assign(data[i], { maj: t }));
    S.recettes = data.filter(r => !aSuppr.includes(r));
    ecrireRecettes(aEcrire);
    aSuppr.forEach(r => effacerRecette(r.id));
  }
  return { ajout, maj, suppr: aSuppr.length };
}

// Images de l'onglet Ingrédients / Produits ménagers -> icône (texture « mc ») de l'article.
// Comparées pixel à pixel en 32 px : une image déjà dans les textures reprend son nom ; une image identique
// au dessin que l'appli ferait de toute façon ne force rien ; une nouvelle devient la texture « xl_<clé> ».
async function signature(src) {
  const c = src && await toile32(src); if (!c) return null;
  const px = c.getContext("2d").getImageData(0, 0, 32, 32).data;
  let h = 2166136261, f = 2166136261;
  for (const v of new Uint32Array(px.buffer)) { h = Math.imul(h ^ v, 16777619); f = Math.imul(f ^ (v >>> 24), 16777619); }
  return { h: h >>> 0, forme: f >>> 0, px, url: () => c.toDataURL("image/png") };   // forme : transparence seule, jamais touchée par le profil de couleurs
}
// Écart moyen de couleur (0-255) entre deux images de même forme
function ecartCouleur(a, b) {
  if (!a || !b || a.forme !== b.forme) return Infinity;
  let n = 0, s = 0;
  for (let i = 0; i < a.px.length; i += 4) if (a.px[i + 3]) { n += 3; s += Math.abs(a.px[i] - b.px[i]) + Math.abs(a.px[i + 1] - b.px[i + 1]) + Math.abs(a.px[i + 2] - b.px[i + 2]); }
  return n ? s / n : 0;
}
const ECART_MAX = 28;   // exports d'avant 2.1.2 : jusqu'à 25 mesuré (fromages) sur un écran à couleurs étendues
async function imagesVersTextures(bq) {
  const avecImg = bq.filter(l => l.img);
  if (!avecImg.length) return;
  const parSig = new Map(), parForme = new Map();
  await Promise.all(Object.entries(MC.tex).map(async ([k, v]) => {
    const s = await signature(v); if (!s) return;
    if (!parSig.has(s.h)) parSig.set(s.h, k);
    if (!parForme.has(s.forme)) parForme.set(s.forme, []);
    parForme.get(s.forme).push([k, s]);
  }));
  for (const l of avecImg) {
    const s = await signature(l.img); delete l.img;
    if (!s) continue;
    const b = entreeDe(cleBrute(l.nom)), ic = l.icone || (b && b.icone), men = l.menage ?? (b && b.menage);
    const dessin = mc => ingImg(l.nom, 32, ic, mc, men), garder = () => { if (b && b.mc) l.mc = b.mc; };
    // Même image qu'aujourd'hui, dans un style ou l'autre : rien à changer (sinon un réimport figeait les icônes automatiques comme des choix)
    const vus = [];
    for (const src of new Set([dessin(b && b.mc), avecMC(() => dessin(b && b.mc))])) vus.push(await signature(await pngDe(src)));
    if (vus.some(v => v && v.h === s.h)) { garder(); continue; }
    if (parSig.has(s.h)) { l.mc = parSig.get(s.h); continue; }
    let deja = false;   // icône automatique ou dessin Foodix (export fait en style Foodix, ou avant l'arrivée d'une texture) : rien à figer
    for (const src of new Set([dessin(""), dessin("-")])) { const v = await signature(await pngDe(src)); if (v && v.h === s.h) deja = true; }
    if (deja) continue;
    // Couleurs décalées : la plus proche de même forme ; à peu près à égalité, celle d'aujourd'hui gagne
    let pres = "", e = Infinity;
    (parForme.get(s.forme) || []).forEach(([k, t]) => { const x = ecartCouleur(s, t); if (x < e) { e = x; pres = k; } });
    const ici = Math.min(...vus.map(v => ecartCouleur(s, v)));
    if (ici <= ECART_MAX && ici <= e + 1) { garder(); continue; }
    if (e <= ECART_MAX) { l.mc = pres; continue; }
    l.mc = "xl_" + cleBanque(l.nom).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    l.tex = s.url();
    parSig.set(s.h, l.mc);
  }
}

// Un onglet absent du fichier ne touche à rien : avant 1.2.0, « Tout remplacer » sans onglet Recettes effaçait toutes les recettes.
const fusionRecettesSi = (lignes, simuler, mode) => lignes.length ? fusion(lignes, simuler, mode) : { ajout: 0, maj: 0, suppr: 0 };
const fusionBanqueSi = (bq, simuler, mode) => bq.length ? fusionBanque(bq, simuler, mode) : { ajout: 0, maj: 0, retire: 0, efface: 0 };

// Réglages › Excel › Restaurer : remet les recettes et la banque d'avant le dernier import (2e appui pour confirmer)
const dateCourte = t => new Date(t).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
function restaurerAvantImport(el) {
  const s = S.avantImport; if (!s || !Array.isArray(s.recettes)) return;
  if (!el.dataset.sur) { el.dataset.sur = "1"; el.classList.add("sur"); el.querySelector(".val").textContent = "Confirmer ›"; return; }
  const garde = new Set(s.recettes.map(r => r.id));
  const aSuppr = S.recettes.filter(r => !garde.has(r.id));
  S.recettes = copie(s.recettes);
  ecrireRecettes(S.recettes);
  aSuppr.forEach(r => effacerRecette(r.id));
  S.banque = copie(s.banque || []); sauverBanque();
  if ("rayons" in s) { S.prefs.rayons = s.rayons; sauverPrefs(); }
  fermer(); render();
  toast("Recettes et banque remises au " + dateCourte(s.quand));
}

const sansId = c => stable(["ing", "men"].map(k => c[k].map(r => [r.id, r.nom, r.sous.map(s => s.nom)])));   // les identifiants neufs changent à chaque calcul
// Après lecture : un résumé par mode et trois boutons. « Tout remplacer » demande un 2e appui (bouton rouge avec le décompte).
async function importerFichier(fichier) {
  const box = $("#imp");
  box.innerHTML = `<div class="infos">Lecture du fichier…</div>`;
  try {
    const wb = await lireClasseur(fichier);
    const lignes = lireRecettes(wb), bq = lireBanque(wb), ry = lireRayons(wb), lv = lireLivres(wb), ts = lireTests(wb), as = lireAstuces(wb);
    if (!lignes.length && !bq.length && !ts.length && !as.length && !ry) { box.innerHTML = `<div class="infos">Aucune recette trouvée (il faut une colonne « Nom »).</div>`; return; }
    await imagesVersTextures(bq);
    // Fichier partiel (sans colonne Catégorie) : « Tout remplacer » viderait des cases et supprimerait des recettes
    const partiel = lignes.length && !lignes.some(l => "categorie" in l || l.__vides.includes("categorie"));
    const res = {}, rayAvant = S.prefs.rayons || null;
    // le décompte se fait avec les rayons du fichier, remis comme avant juste après
    ["ajout", "fusion", "remplacer"].forEach(m => {
      const c = ry && confAvecRayons(ry, m), change = !!c && sansId(c) !== sansId(rayonsConf());
      if (change) S.prefs.rayons = c;
      try { res[m] = { r: fusionRecettesSi(lignes, true, m), b: fusionBanqueSi(bq, true, m), ry: change }; } finally { S.prefs.rayons = rayAvant; }
    });
    importEnAttente = { lignes, bq, ry, lv, ts, as, res };
    const n = (x, un, plusieurs) => x + " " + (x > 1 ? plusieurs : un);
    const detail = m => {
      const { r, b } = res[m], t = [];
      if (r.ajout) t.push("+" + n(r.ajout, "recette", "recettes"));
      if (b.ajout) t.push("+" + n(b.ajout, "article", "articles"));
      if (res[m].ry) t.push("rayons");
      if (lv.length) t.push("+" + n(lv.length, "livre", "livres"));
      const nt = ts.filter(l => !testConnu(l)).length; if (nt) t.push("+" + nt + " à tester");
      const na = as.filter(l => !astuceConnue(l)).length; if (na) t.push("+" + n(na, "astuce", "astuces"));
      if (m !== "ajout") { if (r.maj) t.push(n(r.maj, "recette modifiée", "recettes modifiées")); if (b.maj) t.push(n(b.maj, "article modifié", "articles modifiés")); }
      if (m === "remplacer") { if (r.suppr) t.push(n(r.suppr, "recette supprimée", "recettes supprimées")); if (b.retire) t.push(n(b.retire, "article retiré", "articles retirés")); if (b.efface) t.push(n(b.efface, "réglage effacé", "réglages effacés")); }
      return t.join(" · ") || "Rien ne change";
    };
    const bouton = (m, titre, cls = "") => `<button class="btn imp-mode ${cls}" data-act="confirmer-import" data-mode="${m}"><b>${titre}</b><small>${detail(m)}</small></button>`;
    box.innerHTML = `<div class="imp-modes">${bouton("ajout", "Ajouter le nouveau", "pri")}${bouton("fusion", "Fusionner")}${partiel ? "" : bouton("remplacer", "Tout remplacer", "danger-btn")}</div>`;
  } catch (e) {
    box.innerHTML = `<div class="infos">Impossible de lire ce fichier. Est-ce bien un export Excel de Foodix ?</div>`;
  }
}
function confirmerImport(el) {
  if (!importEnAttente) return;
  const mode = el && el.dataset.mode || "fusion";
  const { lignes, bq, ry, lv, ts, as, res } = importEnAttente;
  if (mode === "remplacer" && !el.dataset.sur) {
    const { r, b } = res.remplacer, t = [];
    if (r.suppr) t.push(`supprimer ${r.suppr} recette${r.suppr > 1 ? "s" : ""}`);
    if (b.retire) t.push(`retirer ${b.retire} article${b.retire > 1 ? "s" : ""}`);
    if (b.efface) t.push(`effacer ${b.efface} réglage${b.efface > 1 ? "s" : ""}`);
    el.dataset.sur = "1";
    el.classList.add("sur");
    el.innerHTML = `<b>Confirmer</b><small>${t.length ? t.join(", ") : "Tout remplacer"}</small>`;
    return;
  }
  const avant = { quand: Date.now(), mode, recettes: copie(S.recettes), banque: copie(S.banque), rayons: copie(S.prefs.rayons || null) };
  if (!sauverAvantImport(avant)) return toast("Copie de secours impossible : import annulé");
  S.avantImport = avant;
  const r = fusionRecettesSi(lignes, false, mode);
  // Nouvelles textures venues des images : enregistrées avant la banque qui les cite (sauf « ajout » : articles connus non touchés)
  const neuves = Object.fromEntries(bq.filter(l => l.tex).map(l => [l.mc, l.tex]));
  if (Object.keys(neuves).length) {
    MC.tex = Object.assign({}, MC.tex, neuves); sauverTextures();
    if (styleIcones() !== "perso") ecrireLocal("fx-icones", "perso");  // les images du fichier ne s'affichent qu'en style Minecraft
    appliquerIcones();
  }
  if (res[mode].ry) { S.prefs.rayons = confAvecRayons(ry, mode); sauverPrefs(); }   // avant la banque, qui s'y range
  const b = fusionBanqueSi(bq, false, mode);  // après les recettes : les ingrédients des nouvelles recettes sont déjà connus
  if (lv.length) { S.prefs.livres = [...(S.prefs.livres || []), ...lv]; sauverPrefs(); }
  importEnAttente = null;
  fermer(); render();
  if (ts.length) fusionTests(ts, mode).then(render);
  if (as.length) fusionAstuces(as, mode).then(render);
  const t = [`${r.ajout + r.maj} recettes`];
  if (r.suppr) t.push(`${r.suppr} supprimées`);
  if (b.ajout + b.maj) t.push(`${b.ajout + b.maj} articles`);
  if (as.length) t.push(`${as.length} astuce${as.length > 1 ? "s" : ""}`);
  toast("Import terminé : " + t.join(", "));
}

/* ---------- 7 bis. Gestes au doigt : changer d’onglet ---------- */
const ORDRE_ONGLETS = ["courses", "recettes", "menu"];
// Change d'onglet : la page part d'un côté et la nouvelle arrive de l'autre (depuisX = où le doigt l'avait laissée)
function changerOnglet(tab, depuisX = 0) {
  if (estPC()) return allerPC(tab === "recettes" ? tab : "menu");
  const avant = S.onglet;
  if (!S.pret) { S.onglet = tab; ecrireLocal("fx-onglet", tab); return; }
  if (tab === avant && tab === "recettes") return $("#bulles") ? fermerBulles() : ouvrirBulles();
  if (tab === avant) { window.scrollTo({ top: 0, behavior: animOK() ? "smooth" : "auto" }); return; }
  S.onglet = tab; ecrireLocal("fx-onglet", tab);
  vibrer("pas");
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  placerIndicateur();
  const main = $("#main"), dir = ORDRE_ONGLETS.indexOf(tab) > ORDRE_ONGLETS.indexOf(avant) ? 1 : -1, w = innerWidth;
  const montrer = () => { main.style.transform = ""; render(); window.scrollTo(0, 0); };
  if (!animOK()) return montrer();
  main.animate([{ transform: `translateX(${depuisX}px)`, opacity: 1 }, { transform: `translateX(${-dir * w * .35}px)`, opacity: 0 }],
    { duration: 130, easing: "ease-in" }).onfinish = () => {
    montrer();
    main.animate([{ transform: `translateX(${dir * w * .35}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, easing: DOUX });
  };
}


// Fermer une fenêtre en douceur : elle redescend, le fond s'éclaircit (si rien d'autre ne s'est ouvert entre-temps)
function fermerDoux() {
  const fiche = $("#modal .fiche"), voile = $("#modal .voile");
  if (!fiche || !animOK() || $("#modal").dataset.form || $("#modal").classList.contains("lateral") || (S.aj && !$("#modal").dataset.aj) || $("#modal").dataset.cuis) return fermer();
  finAjout(); finEtapes();
  const contenu = $("#modal").firstElementChild;
  ["recette", "form", "rep", "src", "choix", "archive"].forEach(k => delete $("#modal").dataset[k]);
  finFicheIng();
  voile.style.pointerEvents = "none";
  voile.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: "ease-in", fill: "forwards" });
  fiche.animate([{ transform: "none" }, { transform: "translateY(60%)" }], { duration: 180, easing: "ease-in", fill: "forwards" })
    .onfinish = () => { if ($("#modal").firstElementChild === contenu) $("#modal").innerHTML = ""; };
}

/* ---------- 7 ter. Mode « Compléter » (Réglages › Compléter mes recettes) ---------- */
// Comme dans Médiathèque : les recettes incomplètes défilent une par une, comme des cartes.
// Je remplis ce qui manque (tout est enregistré au fur et à mesure), puis je jette la carte :
// à gauche = recette suivante, à droite = retour à la précédente (ou les boutons en bas).
const GROUPES_CP = {
  cat: { nom: "Catégorie", manque: r => !r.categorie },
  ing: { nom: "Ingrédients", manque: r => !(r.ingredients || []).length || r.ingredientsSource === "suggestion" },
  niv: { nom: "Prix, difficulté, temps, maîtrise", manque: r => Object.keys(NIVEAUX).some(k => !r[k]) },
  opt: { nom: "Saison, végé, lunchbox, invités", manque: r => !r.saison }
};
const manquesCp = r => [...S.cp.champs].filter(g => GROUPES_CP[g].manque(r));
const recetteCp = () => S.cp && S.cp.etape === "cartes" ? recette(S.cp.ids[S.cp.i]) : null;

function ouvrirCompleter() {
  fermer();
  S.cp = Object.assign({ champs: new Set(["cat", "ing", "niv", "opt"]) }, S.cp, { etape: "choix", ids: [], i: 0, verif: false });
  ecranCp("Compléter mes recettes");
}
// « À vérifier » (2.0.1) : mêmes cartes, mais avec ce qu'un import Excel a changé (r.averif). « Tout est bon » retire le repère.
const aVerifier = () => S.recettes.filter(r => r.averif);
const clesVerif = r => COLONNES.map(c => c[0]).filter(k => r.averif && k in r.averif);
const nomChamp = k => (COLONNES.find(c => c[0] === k) || [k, k])[1];
const btnVerif = r => r.averif ? `<button type="button" class="fi-verif" data-act="verifier">${icone("search")}<b>À vérifier</b><span>${clesVerif(r).map(nomChamp).join(", ")}</span></button>` : "";
function ouvrirVerif(id) {
  fermer();
  const ids = aVerifier().sort(parNom).map(r => r.id);
  if (!ids.length) return;
  S.cp = Object.assign({ champs: new Set(["cat", "ing", "niv", "opt"]) }, S.cp, { etape: "cartes", ids, i: Math.max(0, ids.indexOf(id)), verif: true });
  ecranCp("À vérifier");
}
// Recette renommée : les liens [Ancien nom] des autres recettes suivent. Rend les recettes changées.
function relier(liste, de, vers) {
  return liste.filter(r => {
    if (!(r.ingredients || []).some(t => norm(nomCrochets(t) || "") === norm(de))) return false;
    r.ingredients = r.ingredients.map(t => norm(nomCrochets(t) || "") === norm(de) ? t.replace(/\[[^\]]*\]/, () => "[" + vers + "]") : t);
    return true;
  });
}
function finVerif(r, k) {
  const v = Object.assign({}, r.averif); delete v[k];
  if (Object.keys(v).length) r.averif = v; else delete r.averif;
}
function remettreVerif(k) {
  const r = recetteCp(); if (!r || !r.averif || !(k in r.averif)) return;
  const v = r.averif[k], nom = r.nom;
  majRecetteCp(x => { if (v === "") delete x[k]; else x[k] = v; finVerif(x, k); });
  if (k === "nom") { const l = relier(S.recettes, nom, v); if (l.length) ecrireRecettes(l); }
}
function htmlCarteVerif(r) {
  const cles = clesVerif(r), TYPE = Object.fromEntries(COLONNES.map(c => [c[0], c[3]]));
  const txt = (k, v) => v === "" || v === undefined ? "" : String(versCase(TYPE[k], k, v));
  const val = k => {
    if (TYPE[k] === "oui") return `<span class="seg">${[[true, "Oui"], [false, "Non"]].map(([v, t]) => `<button class="${!!r[k] === v ? "on" : ""}" data-vf-oui="${k}" data-v="${v ? 1 : ""}">${t}</button>`).join("")}</span>`;
    if (NIVEAUX[k]) return `<span class="seg">${NIVEAUX[k].map((l, i) => `<button class="${r[k] === i + 1 ? "on" : ""}" data-cp-niv="${k}" data-v="${i + 1}">${l}</button>`).join("")}</span>`;
    if (NOMS_TAG[k]) return ld("vf-" + k, { lib: NOMS_TAG[k], teinte: TEINTES[k], vide: "—", val: () => r[k] || "", nouveau: NOUV_TAG[k] || null,
      items: () => { const l = k === "saison" ? SAISONS.slice() : valeursDe(k); if (r[k] && !l.includes(r[k])) l.push(r[k]); return l.map(v => ({ v })); },
      choisir: v => majRecetteCp(x => { if (v) x[k] = v; else delete x[k]; }) });
    return `<b class="vf-v">${esc(txt(k, r[k])) || "vide"}</b>`;
  };
  return `<div class="cp-hd">${dishImg(r, 52)}<div><h3>${esc(r.nom)}</h3><div class="sub">${esc(r.categorie || "Sans catégorie")}</div></div></div>
    ${cles.length ? cles.map(k => { const a = txt(k, r.averif[k]);
      return `<section class="vf"><div class="vf-t"><span class="lbl">${nomChamp(k)}</span>${a ? `<s>${esc(a)}</s>` : `<i>ajouté</i>`}<button class="vf-r" data-vf-non="${k}">${a ? "Remettre" : "Retirer"}</button></div>${val(k)}</section>`; }).join("")
      : `<div class="cp-t ok">${icone("check")}Vérifiée</div>`}
    ${ingsSeuls(r).length ? `<p class="vf-ing">${ingsSeuls(r).map(esc).join(" · ")}</p>` : ""}`;
}
function ecranCp(titre) {
  const ec = document.createElement("div");
  ec.id = "cp-ecran"; ec.className = "bq-ecran cp-ecran";
  ec.innerHTML = `<div class="bq-in">
    <div class="bq-hd"><button class="ib" data-act="cp-fermer" aria-label="Fermer">${icone("left")}</button><h2>${titre}</h2><span class="spacer"></span><span class="sub num" id="cp-n"></span></div>
    <div class="cp-corps" id="cp-corps"></div></div>`;
  document.body.appendChild(ec);
  majCp();
}
function fermerCompleter() {
  const ec = $("#cp-ecran"); if (ec) ec.remove();
  S.cp.etape = "ferme"; render();
}

function majCp(force = true) {
  const corps = $("#cp-corps"); if (!corps) return;
  const a = document.activeElement;
  if (!force && a && a.id === "cp-ing") return;   // on ne redessine pas pendant qu'on tape un ingrédient
  $("#cp-n").textContent = S.cp.etape === "cartes" ? `${S.cp.i + 1} / ${S.cp.ids.length}` : "";
  if (S.cp.etape === "choix") {
    const n = S.recettes.filter(r => manquesCp(r).length).length;
    corps.innerHTML = `<div class="cp-choix"><p class="sub">Qu'est-ce que je veux compléter ?</p>
      ${Object.entries(GROUPES_CP).map(([k, g]) => {
        const c = S.recettes.filter(r => g.manque(r)).length;
        return `<button class="rc ${S.cp.champs.has(k) ? "on" : ""}" data-cp-champ="${k}"><span class="cb">${icone("check")}</span><span class="nm">${g.nom}</span><span class="t">${c}</span></button>`;
      }).join("")}
      <button class="btn pri cp-go" data-act="cp-go" ${n ? "" : "disabled"}>${n ? `${icone("right")}Commencer · ${n} recette${n > 1 ? "s" : ""}` : "Tout est complet !"}</button>
      <p class="sub cp-aide">Glisse la carte à gauche pour passer à la suivante, à droite pour revenir.</p></div>`;
    return;
  }
  if (S.cp.etape === "fin" && S.cp.verif) {
    const n = aVerifier().length;
    corps.innerHTML = `<div class="cp-fin"><div class="cp-bravo">${icone("check")}</div><h3>${n ? "C'est tout pour cette fois" : "Tout est vérifié !"}</h3>
      ${n ? `<p class="sub">Encore ${n} recette${n > 1 ? "s" : ""} à vérifier.</p>` : ""}
      <div class="pied2"><button class="btn" data-act="cp-retour">${icone("left")}Revenir</button><button class="btn pri" data-act="cp-fermer">Terminer</button></div></div>`;
    return;
  }
  if (S.cp.etape === "fin") {
    const finies = S.cp.ids.filter(id => { const r = recette(id); return r && !manquesCp(r).length; }).length;
    corps.innerHTML = `<div class="cp-fin"><div class="cp-bravo">${icone("check")}</div><h3>${finies ? "Bravo !" : "C'est tout pour cette fois"}</h3>
      <p class="sub">${finies} recette${finies > 1 ? "s" : ""} complète${finies > 1 ? "s" : ""} sur ${S.cp.ids.length}.</p>
      <div class="pied2"><button class="btn" data-act="cp-retour">${icone("left")}Revenir</button><button class="btn pri" data-act="cp-fermer">Terminer</button></div></div>`;
    return;
  }
  const r = recetteCp();
  if (!r) { S.cp.etape = "fin"; return majCp(); }
  const haut = corps.querySelector(".cp-carte") ? corps.querySelector(".cp-carte").scrollTop : 0;
  const memeCarte = corps.dataset.id === r.id;
  corps.dataset.id = r.id;
  corps.innerHTML = `<div class="cp-pile"><div class="cp-dessous"></div><div class="cp-carte" id="cp-carte">${S.cp.verif ? htmlCarteVerif(r) : htmlCarteCp(r)}</div></div>
    <div class="cp-nav">${S.cp.verif ? `<button class="btn vf-p" data-act="cp-prec" aria-label="Précédente" ${S.cp.i ? "" : "disabled"}>${icone("left")}</button><button class="btn" data-act="cp-suiv">${r.averif ? "Plus tard" : "Suivante"}</button>${r.averif ? `<button class="btn pri" data-act="vf-ok">${icone("check")}Tout est bon</button>` : ""}</div>` : `<button class="btn" data-act="cp-prec" ${S.cp.i ? "" : "disabled"}>${icone("left")}Précédente</button>
      <button class="btn pri" data-act="cp-suiv">${S.cp.i < S.cp.ids.length - 1 ? "Suivante" : "Terminer"}${icone("right")}</button></div>`}`;
  if (memeCarte) $("#cp-carte").scrollTop = haut;
}

function htmlCarteCp(r) {
  const m = manquesCp(r), titre = g => `<div class="cp-t ${m.includes(g) ? "manque" : "ok"}">${m.includes(g) ? "" : icone("check")}${GROUPES_CP[g].nom}</div>`;
  const liste = (k, l) => { if (r[k] && !l.includes(r[k])) l.push(r[k]); return ld("cp-" + k, { lib: NOMS_TAG[k], teinte: TEINTES[k], vide: "—",
    val: () => r[k] || "", items: () => l.map(v => ({ v })), choisir: v => majRecetteCp(x => { if (v) x[k] = v; else delete x[k]; }) }); };
  const parts = [`<div class="cp-hd">${dishImg(r, 52)}<div><h3>${esc(r.nom)}</h3><div class="sub">${m.length ? m.length + " chose" + (m.length > 1 ? "s" : "") + " à compléter" : "Complète !"}</div></div></div>`];
  if (S.cp.champs.has("cat")) parts.push(`<section>${titre("cat")}
    <span class="lbl">Catégorie</span>${liste("categorie", valeursDe("categorie"))}</section>`);
  if (S.cp.champs.has("ing")) {
    const ings = r.ingredients || [];
    parts.push(`<section>${titre("ing")}
      ${r.ingredientsSource === "suggestion" && ings.length ? `<div class="cp-sugg">Ingrédients suggérés, à vérifier <button class="chip on" data-act="cp-ing-ok">${icone("check")}C'est bon</button></div>` : ""}
      <div class="cp-ings">${ings.map((t, i) => `<span class="chip cp-ing">${imgIng(t, 16)}${esc(t)}<button data-cp-ing-x="${i}" aria-label="Retirer">${icone("x")}</button></span>`).join("") || `<span class="sub">Aucun ingrédient.</span>`}</div>
      <label class="cherche" style="margin:0">${icone("plus")}<input id="cp-ing" placeholder="ex. 250 g pâtes" autocomplete="off" enterkeyhint="done"></label>
      <div class="sugg" id="cp-ing-sugg"></div></section>`);
  }
  if (S.cp.champs.has("niv")) parts.push(`<section>${titre("niv")}${Object.keys(NIVEAUX).map(k => `<div class="niv"><span class="lbl">${{ prix: "Prix", difficulte: "Difficulté", temps: "Temps", maitrise: "Maîtrise" }[k]}</span>
    <span class="seg">${NIVEAUX[k].map((l, i) => `<button class="${r[k] === i + 1 ? "on" : ""}" data-cp-niv="${k}" data-v="${i + 1}">${l}</button>`).join("")}</span></div>`).join("")}</section>`);
  if (S.cp.champs.has("opt")) parts.push(`<section>${titre("opt")}
    <span class="lbl">Saison</span>${liste("saison", SAISONS.slice())}
    <div class="cases">${[["vege", "leaf", "Végé"], ["prep", "box", "Lunchbox"], ["date", "glass", "Invités"], ["favori", "star", "Favori"]]
      .map(([k, i, t]) => `<button class="chip ${r[k] ? "on" : ""}" data-cp-case="${k}">${icone(i)}${t}</button>`).join("")}</div></section>`);
  return parts.join("");
}

// Chaque toucher enregistre tout de suite la recette
function majRecetteCp(chg) {
  const r = recetteCp(); if (!r) return;
  chg(r); ecrireRecette(r); vibrer("pas"); majCp(true);
}
function cpIngredient(texte) {
  const v = texte.trim(); if (!v) return;
  majRecetteCp(r => { r.ingredients = [...(r.ingredients || []), v]; r.ingredientsSource = "app"; });
  const c = $("#cp-ing"); if (c) { c.value = ""; $("#cp-ing-sugg").innerHTML = ""; c.focus(); }
}
// En tapant un ingrédient : ceux de la banque qui ressemblent (toucher = ajouter, la quantité tapée reste)
function majSuggCp() {
  const champ = $("#cp-ing"), box = $("#cp-ing-sugg"); if (!champ || !box) return;
  const it = parseItem(champ.value);
  if (!it || norm(it.name).length < 2) { box.innerHTML = ""; return; }
  const q = norm(it.name);
  box.innerHTML = ecritures().filter(e => norm(e.court).includes(q)).slice(0, 6)
    .map(e => `<button class="chip" data-cp-sugg="${esc(e.court)}">${esc(e.court)}</button>`).join("");
}

// Passer à la carte suivante (sens 1) ou précédente (-1). La carte part du côté où on l'a jetée, la suivante arrive de derrière.
function allerCp(sens, depuisX = 0) {
  const n = S.cp.i + sens;
  if (n < 0) return rebondCp();
  const carte = $("#cp-carte");
  if (document.activeElement && document.activeElement.id === "cp-ing") document.activeElement.blur();
  const changer = () => {
    if (n >= S.cp.ids.length) S.cp.etape = "fin"; else S.cp.i = n;
    majCp();
    const c = $("#cp-carte");
    if (c && animOK()) c.animate([{ transform: `translateX(${sens > 0 ? 0 : -40}px) scale(.94)`, opacity: .3 }, { transform: "none", opacity: 1 }], { duration: 260, easing: DOUX });
  };
  vibrer("carte");
  if (!carte || !animOK()) return changer();
  const w = innerWidth;
  carte.animate([{ transform: `translateX(${depuisX}px) rotate(${depuisX / 22}deg)` }, { transform: `translateX(${-sens * w * 1.2}px) rotate(${-sens * 18}deg)`, opacity: .6 }],
    { duration: 220, easing: "ease-in", fill: "forwards" }).onfinish = changer;
}
function rebondCp() {
  const c = $("#cp-carte"); vibrer("decoche");
  if (c && animOK()) c.animate([{ transform: "translateX(0)" }, { transform: "translateX(18px)" }, { transform: "translateX(0)" }], { duration: 260, easing: RESSORT });
}

// La carte suit le doigt (avec un peu de rotation) ; passé un tiers de l'écran : elle part
let gesteCp = null;
document.addEventListener("touchstart", e => {
  gesteCp = null;
  const carte = e.target.closest && e.target.closest("#cp-carte");
  if (!carte || e.touches.length !== 1 || e.target.closest("input")) return;
  gesteCp = { x0: e.touches[0].clientX, y0: e.touches[0].clientY, dx: 0, t0: Date.now(), h: false, seuil: false, carte };
}, { passive: true });
document.addEventListener("touchmove", e => {
  const g = gesteCp; if (!g) return;
  const dx = e.touches[0].clientX - g.x0, dy = e.touches[0].clientY - g.y0;
  if (!g.h) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { gesteCp = null; return; }  // on fait défiler la carte
    if (Math.abs(dx) < 12) return;
    g.h = true;
  }
  e.preventDefault();
  g.dx = dx;
  const x = dx > 0 && !S.cp.i ? dx / 4 : dx;   // pas de carte avant la première : ça résiste
  g.carte.style.transform = `translateX(${x}px) rotate(${x / 22}deg)`;
  g.carte.style.setProperty("--g", Math.max(-1, Math.min(1, x / (innerWidth * .33))));
  g.carte.classList.toggle("vers-g", x < -20); g.carte.classList.toggle("vers-d", x > 20);
  const passe = Math.abs(x) > innerWidth * .33;
  if (passe !== g.seuil) { g.seuil = passe; if (passe) vibrer("seuil"); }
}, { passive: false });
document.addEventListener("touchend", () => {
  const g = gesteCp; gesteCp = null;
  if (!g || !g.h) return;
  const rapide = Math.abs(g.dx) > 60 && Date.now() - g.t0 < 250;
  if (Math.abs(g.dx) > innerWidth * .33 || rapide) return allerCp(g.dx < 0 ? 1 : -1, g.dx);
  const t = g.carte.style.transform;
  g.carte.style.transform = ""; g.carte.classList.remove("vers-g", "vers-d");
  if (animOK()) g.carte.animate([{ transform: t }, { transform: "none" }], { duration: 260, easing: RESSORT });
});

// Clics propres au mode Compléter (renvoie vrai si le clic a été traité)
function clicCompleter(t) {
  if (!$("#cp-ecran")) return false;
  const ch = t.closest("[data-cp-champ]");
  if (ch) { const k = ch.dataset.cpChamp; S.cp.champs.has(k) ? S.cp.champs.delete(k) : S.cp.champs.add(k); vibrer("pas"); majCp(); return true; }
  const niv = t.closest("[data-cp-niv]");
  if (niv) { const k = niv.dataset.cpNiv, v = +niv.dataset.v; majRecetteCp(r => { if (r[k] === v) delete r[k]; else r[k] = v; }); return true; }
  const cas = t.closest("[data-cp-case]");
  if (cas) { const k = cas.dataset.cpCase; majRecetteCp(r => { r[k] = !r[k]; }); return true; }
  const vo = t.closest("[data-vf-oui]");
  if (vo) { majRecetteCp(r => { r[vo.dataset.vfOui] = !!vo.dataset.v; }); return true; }
  const vn = t.closest("[data-vf-non]");
  if (vn) { remettreVerif(vn.dataset.vfNon); return true; }
  const x = t.closest("[data-cp-ing-x]");
  if (x) { const i = +x.dataset.cpIngX; majRecetteCp(r => { r.ingredients = r.ingredients.filter((_, j) => j !== i); r.ingredientsSource = "app"; }); return true; }
  const sg = t.closest("[data-cp-sugg]");
  if (sg) { const c = $("#cp-ing"), it = parseItem(c.value), txt = c.value.trimEnd(); cpIngredient((it ? txt.slice(0, txt.length - it.name.length) : "") + sg.dataset.cpSugg); return true; }
  const el = t.closest("[data-act]");
  switch (el && el.dataset.act) {
    case "cp-go":
      S.cp.ids = S.recettes.filter(r => manquesCp(r).length).sort(parNom).map(r => r.id);
      S.cp.i = 0; S.cp.etape = S.cp.ids.length ? "cartes" : "choix"; vibrer("carte"); majCp(); return true;
    case "cp-suiv": allerCp(1); return true;
    case "vf-ok": { const r = recetteCp(); if (r) { delete r.averif; ecrireRecette(r); } allerCp(1); return true; }
    case "cp-prec": allerCp(-1); return true;
    case "cp-retour": S.cp.etape = "cartes"; S.cp.i = S.cp.ids.length - 1; majCp(); return true;
    case "cp-ing-ok": majRecetteCp(r => { r.ingredientsSource = "app"; }); return true;
    case "cp-fermer": fermerCompleter(); return true;
  }
  return false;
}

/* ---------- 8. Clics et démarrage ---------- */

document.addEventListener("click", e => {
  const t = e.target;
  // après un appui long, le clic qui suit ne compte pas
  const lg = t.closest && t.closest("[data-long]");
  if (lg) { delete lg.dataset.long; e.preventDefault(); return; }
  if (estPC() && t.closest && clicPC(t, e)) return;
  // Étapes : minuteur, onglets de la fiche, détail qui se déplie
  const minu = t.closest && t.closest("[data-minu]");
  if (minu) { const li = minu.closest(".et"); lancerMinuteur(+minu.dataset.minu, li ? "Étape " + (+li.dataset.etape + 1) : ""); return; }
  const mstop = t.closest && t.closest("[data-minu-stop]");
  if (mstop) { const k = minuteurs.findIndex(m => String(m.id) === mstop.dataset.minuStop); if (k >= 0) minuteurs.splice(k, 1); vibrer("pas"); majMinuteurs(); return; }
  const fong = t.closest && t.closest("[data-fi-ong]");
  if (fong) { montrerOngletFiche(fong.dataset.fiOng); vibrer("pas"); return; }
  const etD = t.closest && t.closest(".et.a-d");
  if (etD) { etD.classList.toggle("ouvert"); return; }
  if (t.id === "ic-pop") return fermerIconesIng();   // toucher le fond grisé de la fenêtre des icônes
  const seg = t.closest && t.closest("[data-pop-seg]");
  if (seg) { seg.parentNode.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === seg)); vibrer("pas"); return; }
  const vAvis = t.closest && t.closest("[data-va-avis]");
  if (vAvis) return changerAvis(+vAvis.dataset.vaAvis);
  if (clicIcv(t)) return;
  const va = t.closest && t.closest("[data-va]");
  if (va) return ouvrirVariete(+va.dataset.va);
  if ($("#menu-tri") && !t.closest("#menu-tri") && !t.closest("[data-act='trier']")) fermerTri();
  // Bulles de Carnet : tout clic les ferme ; à côté, il ne fait rien d'autre. Sur l'onglet Carnet, changerOnglet s'en charge
  if ($("#bulles") && !t.closest("#tabs button")) { fermerBulles(); if (!t.closest("#bulles button")) return; }
  // le petit menu ⋯ se ferme au clic suivant (après avoir fait ce qu'on a touché dedans)
  const ml = $("#menu-long"); if (ml) setTimeout(() => ml.remove(), 0);
  if ($("#var-menu") && !$("#var-menu").hidden && !t.closest("#var-menu") && !t.closest("[data-act='var-menu']")) $("#var-menu").hidden = true;
  if (clicLd(t)) return;
  if (clicCompleter(t)) return;
  if (clicTests(t) || clicAstuces(t) || clicBanque(t) || clicCourses(t)) return;
  const onglet = t.closest("#tabs button");
  if (onglet) return changerOnglet(onglet.dataset.tab);
  const dep = t.closest("[data-deplier]");
  if (dep) { S.basesOuvertes = S.basesOuvertes || new Set(); const k = dep.dataset.deplier; S.basesOuvertes.has(k) ? S.basesOuvertes.delete(k) : S.basesOuvertes.add(k); vibrer("pas"); const fi = $("#modal .fiche"), h = fi ? fi.scrollTop : 0; ouvrirFiche($("#modal").dataset.recette); const f2 = $("#modal .fiche"); if (f2) { f2.style.animation = "none"; f2.parentElement.style.animation = "none"; f2.scrollTop = h; } return; }
  // une famille regroupée dans la liste : on choisit d'abord la variante
  const famL = t.closest("#liste [data-famille]");
  if (famL) return ouvrirChoixVariante(famL.dataset.famille);
  const ligne = t.closest("[data-fiche]");
  if (ligne) {
    S.bq.detail = null; S.bq.suppr = null;   // depuis la fiche d'un ingrédient : la recette la remplace
    const garder = ligne.hasAttribute("data-variante"), fi = $("#modal .fiche");
    if (garder) vibrer("pas");
    ouvrirFiche(ligne.dataset.fiche);
    if (garder && fi) { const f2 = $("#modal .fiche"); f2.style.animation = "none"; f2.parentElement.style.animation = "none"; }
    return;
  }
  const ff = t.closest("[data-ff]");
  if (ff) {
    const k = ff.dataset.ff, y0 = ff.getBoundingClientRect().top;
    S.fOuvert = S.fOuvert === k ? null : k; vibrer("pas"); ouvrirFiltres();
    const n = $(`[data-ff="${k}"]`), fi = $("#modal .fiche"); if (n && fi) fi.scrollTop += n.getBoundingClientRect().top - y0;
    return;
  }
  const ffv = t.closest("[data-ffv]");
  if (ffv) {
    const k = ffv.dataset.ffv, v = NIV_F[k] ? +ffv.dataset.v : ffv.dataset.v, l = S.f[k] = S.f[k] || [], i = l.indexOf(v);
    i >= 0 ? l.splice(i, 1) : l.push(v); vibrer(i >= 0 ? "decoche" : "pas"); renderRecettes(); return ouvrirFiltres();
  }
  const fc = t.closest("[data-filtre-case]");
  if (fc) { const l = S.f[fc.dataset.filtreCase], v = fc.dataset.v, i = l.indexOf(v); i >= 0 ? l.splice(i, 1) : l.push(v); vibrer("pas"); renderRecettes(); return ouvrirFiltres(); }
  const rf = t.closest("[data-retire-f]");
  if (rf) { const l = S.f[rf.dataset.retireF], i = l.indexOf(rf.dataset.v); if (i >= 0) l.splice(i, 1); vibrer("decoche"); return flip("#liste [data-k]", renderRecettes); }
  const prc = t.closest("[data-repas-alt], [data-repas-opt]");
  if (prc) {
    const o = repasOuvert(); if (!o) return;
    const x = o.l[o.i], tt = prc.dataset.t;
    if (prc.dataset.repasAlt != null) noterChoix(x, tt, "alt", prc.dataset.repasAlt === "1"); else noterChoix(x, tt, "sans", prc.dataset.repasOpt === "non");
    o.save(); vibrer("pas"); render(); ouvrirRepas(o.i, o.src);
    const f = $("#modal .fiche"); if (f) { f.style.animation = "none"; f.parentElement.style.animation = "none"; }
    return;
  }
  const bq = t.closest("[data-base-q] button, [data-alt-q] button, [data-opt-q] button");
  if (bq) { bq.parentElement.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === bq)); vibrer("pas"); return; }
  const artR = t.closest("[data-art-rayon]");
  if (artR) return rangerArt(artR.dataset.artRayon);
  const artB = t.closest("[data-art-banque]");
  if (artB) { const cle = versLaBanque(artB.dataset.artBanque); fermer(); renderCourses(); return ouvrirFicheBanque(cle); }
  const sb = t.closest("[data-sugg-base]");
  if (sb) {
    const li = sb.closest(".li"); majSuggIng(null);
    if (li.classList.contains("ajout")) activerLigneAjout(li);
    li.outerHTML = ligneIngredient("[" + sb.dataset.suggBase + "]");
    majSections(); vibrer("ajout"); $("#f-ings .li.ajout input").focus(); return;
  }
  const suggIng = t.closest("[data-sugg-ing]");
  if (suggIng) return choisirSuggIng(suggIng);
  const rc = t.closest("[data-rc]");
  if (rc) { vibrer(rc.classList.toggle("on") ? "pas" : "decoche"); return; }
  const bqOuvrir = t.closest("[data-bq-ouvrir]");
  if (bqOuvrir) return ouvrirFicheBanque(bqOuvrir.dataset.bqOuvrir);
  const aong = t.closest("[data-asm-ong]");
  if (aong) { S.asm.onglet = aong.dataset.asmOng; vibrer("pas"); majAssembler(); $("#modal .as-corps").scrollTop = 0; return; }
  const asel = t.closest("[data-asm-sel]");
  if (asel) { const id = asel.dataset.asmSel, l = S.asm.sel; l.has(id) ? l.delete(id) : l.add(id); vibrer(l.has(id) ? "coche" : "decoche"); return majAssembler(); }
  const apref = t.closest("[data-asm-pref]");
  if (apref) {
    const r = recette(S.asm.depart), id = apref.dataset.asmPref; if (!r) return;
    const l = r.preferes || [], on = !l.includes(id);
    r.preferes = on ? [...l, id] : l.filter(x => x !== id); if (!r.preferes.length) delete r.preferes;
    if (on) S.asm.sel.add(id);
    ecrireRecette(r); vibrer(on ? "coche" : "decoche"); return majAssembler();
  }
  const vp = t.closest("[data-var-propo]");
  if (vp) { const x = S.propo.repas[+vp.dataset.varPropo], r = recette(vp.dataset.v); if (x && r) { x.id = r.id; if (!veutAccomp(r)) x.side = null; else if (!x.side) x.side = tirerAccomp(accompsPris()); sauverPropo(); vibrer("pas"); renderMenu(); } return; }
  const bqIcone = t.closest("[data-bq-icone]");
  if (bqIcone) { majEntree(S.bq.detail, { icone: bqIcone.dataset.bqIcone }); fermerIconesIng(); return majBanque(); }
  const bqMc = t.closest("[data-bq-mc]");
  if (bqMc) { majEntree(S.bq.detail, { mc: bqMc.dataset.bqMc }); fermerIconesIng(); return majBanque(); }
  const repas = t.closest("[data-repas]");
  if (repas) return ouvrirRepas(+repas.dataset.repas, repas.dataset.src);
  const pick = t.closest("[data-bq-pick]");
  if (pick) return basculerPick(pick.dataset.bqPick);
  const repris = t.closest("[data-repris]");
  if (repris) return reprendre(repris);
  const choisi = t.closest("[data-choisi]");
  if (choisi) return choisirPlat(choisi.dataset.choisi);
  const pref = t.closest("[data-pref]");
  if (pref) { const k = pref.dataset.pref; S.prefs[k] = !S.prefs[k]; sauverPrefs(); vibrer("pas"); return renderMenu(); }
  const bascule = t.closest("[data-bascule]");
  if (bascule) { const k = bascule.dataset.bascule; S.f[k] = !S.f[k]; vibrer("pas"); return flip("#liste [data-k]", () => { renderRecettes(); hautListe(); }); }
  const catR = t.closest("[data-cat-r]");
  if (catR) return allerCat(catR.dataset.catR);
  if ($("#modal").dataset.form && clicFormulaire(t)) return;
  const lvr = t.closest("[data-livre]");
  if (lvr) return ouvrirLivre(lvr.dataset.livre, lvr.dataset.depuis || "");
  const dro = t.closest(".lrd-o");
  if (dro) return "src" in dro.dataset ? choisirSource(dro.dataset.src) : ajouterAuLivre(dro.dataset.lvRec);
  const el = t.closest("[data-act]");
  // Menu ⋯ ouvert : un clic n'importe où ailleurs le referme
  const m3 = $("#menu3");
  if (m3 && !m3.hidden && (!el || el.dataset.act !== "menu3")) m3.hidden = true;
  if (!el) return;
  switch (el.dataset.act) {
    case "nouveau-menu": nouveauMenu(); break;
    case "ajout": ouvrirAjout(); break;
    case "aj-mode": modeAjout(el.dataset.v); break;
    case "aj-tirer": modeAjout("res"); break;
    case "aj-tout": ajouterTirage(); break;
    case "menu-ouvrir": S.menuOuvert = S.menuOuvert === +el.dataset.i ? null : +el.dataset.i; vibrer("pas"); renderMenu(); break;
    case "menu-pm": portionsPlat(+el.dataset.i, +el.dataset.v); break;
    case "menu-co": coursesPlat(+el.dataset.i, el.dataset.v); break;
    case "aj-retirer": retirerAjout(+el.dataset.i); break;
    case "aj-plus": { const x = S.propo.repas[+el.dataset.i]; if (x) ajouterAuMenu(x); break; }
    case "aj-plat": { const r = recette(el.dataset.id); if (r) ajouterAuMenu(nouveauRepas(r)); break; }
    case "vider-liste": demanderVider(); break;
    case "vider-ok": viderListe(); break;
    case "bases-ok": if ($("#modal").suite) $("#modal").suite(); break;
    case "accepter": accepter(+el.dataset.i); break;
    case "accepter-tout": accepterTout(); break;
    case "choisir-plat": ouvrirChoix(); break;
    case "archive": ouvrirArchive(); break;
    case "restaurer": restaurerArchive(); break;
    case "parcourir": ouvrirBanque(true); break;
    case "ajouter-art": ajouterArticle(); break;
    case "art-banque": ajouterArticle(true); break;
    case "bq-menage-fiche": { const e = banque().find(x => x.cle === S.bq.detail); if (e) { majEntree(e.cle, { menage: !e.menage, rayon: "", sous: "" }); majBanque(); } break; }
    case "banque": ouvrirBanque(); break;
    case "completer": ouvrirCompleter(); break;
    case "lrd": basculerDr(!drOuvert()); break;
    case "livre-ajouter": ajouterLivre(); break;
    case "livre-renommer": ouvrirLivre($("#modal").livre, livreDepuis, true); break;
    case "livre-suppr": supprimerLivre(); break;
    case "livre-retour": { const c = $("#lv-titre"); if (c) renommerLivre(c); livreDepuis && recette(livreDepuis) ? ouvrirFiche(livreDepuis) : ouvrirLivres(); break; }
    case "ajouter-banque": ajouterDepuisBanque(); break;
    case "bqa-type": bqa.menage = !!el.dataset.v; bqa.rayon = ""; majAjoutBanque(); break;
    case "bqa-rayon": bqa.rayon = el.dataset.v; majAjoutBanque(); break;
    case "bqa-ok": validerAjoutBanque(); break;
    case "bq-onglet": S.bq.onglet = el.dataset.v; if (S.bq.sel) S.bq.sel = new Set(); majBanque(); break;
    case "bq-rec": S.bq.rec = !S.bq.rec; majBanque(); break;
    case "bq-verif": S.bq.verif = !S.bq.verif; vibrer("pas"); majBanque(); break;
    case "ec-ok": validerEcart(); break;
    case "ec-tout": toutValider(); break;
    case "ec-remettre": remettreEcart(el.dataset.v); break;
    case "bq-placard": S.bq.placard = !S.bq.placard; majBanque(); break;
    case "bq-placard-fiche": { const e = banque().find(x => x.cle === S.bq.detail); if (e) { majEntree(e.cle, { placard: !e.placard }); majBanque(); } break; }
    case "courses-plus": menuCourses(el); break;
    case "bq-retour": retourBanque(); break;
    case "bq-rec-fiche": { const e = banque().find(x => x.cle === S.bq.detail); if (e) { majEntree(e.cle, { rec: !e.rec }); majBanque(); } break; }
    case "va-icone": ouvrirIconeVar(); break;
    case "icv-ouvrir": ouvrirIcv(); break;
    case "icv-fermer": fermerIcv(); break;
    case "bq-icones": ouvrirIconesIng(); break;
    case "ic-fermer": fermerIconesIng(); break;
    case "bq-prix": ouvrirPrix(); break;
    case "va-suppr": supprimerVariete(); break;
    case "bq-liste": { const e = banque().find(x => x.cle === S.bq.detail); if (e) basculerListe(e); break; }
    case "bq-suppr":
      if (S.bq.suppr === S.bq.detail) supprimerIngredient(S.bq.detail);
      else { S.bq.suppr = S.bq.detail; majBanque(); }
      break;
    case "nb": changerNombre(+el.dataset.v); break;
    case "pers": changerPersonnes(+el.dataset.v); break;
    case "fait": cocherFait(+el.dataset.i); break;
    case "remplacer": remplacer(); break;
    case "choisir": ouvrirChoix($("#modal").dataset.rep); break;
    case "accomp": case "asm-repas": { const o = repasOuvert(); if (o) { const x = o.l[o.i]; ouvrirAssembler(x.id, accompsDe(x), o.i, o.src); } break; }
    case "voir": { const o = repasOuvert(); if (o) ouvrirFiche(o.l[o.i].id); break; }
    case "retirer": retirer(); break;
    case "au-menu": auMenu(); break;
    case "cuisiner": ouvrirCuisiner($("#modal").dataset.recette); break;
    case "menu-cuis": cuisinerPlat(+el.dataset.i); break;
    case "cuis-ong": ongletCuisiner(+el.dataset.i); break;
    case "cuis-fin": finirCuisiner(); break;
    case "cuis-fermer": fermerCuisiner(); break;
    case "fi-port": { const r = recette($("#modal").dataset.recette), y = $("#modal .fiche").scrollTop; changerPortionsFiche(r, +el.dataset.v); vibrer("pas"); sansAnim(() => ouvrirFiche(r.id)); $("#modal .fiche").scrollTop = y; break; }
    case "etape-detail": { const li = el.closest(".le"), d = li.querySelector(".le-d"); d.hidden = false; el.hidden = true; d.focus(); break; }
    case "retirer-etape": el.closest(".le").remove(); vibrer("retire"); break;
    case "etape-ic": choixIcEtape(el.closest(".le")); break;
    case "etape-ic-choix": choisirIcEtape(el); break;
    case "nouvelle": nouvelle(); break;
    case "nouvelle-luxe": nouvelleLuxe(); break;
    case "nouvelle-sect": nouvelleSect(S.sect); break;
    case "sect": ouvrirSect(el.dataset.v); break;
    case "sect-couleur": changerCouleurSect(el.dataset.v); break;
    case "ck-filtre": filtrerCk(el.dataset.k, el.dataset.v); break;
    case "livres": livresDirect = true; ouvrirLivres(); break;
    case "sect-retour": fermerSect(); break;
    case "test-nouveau": editerTest(); break;
    case "test-modifier": { const x = testOuvert(); if (x) editerTest(x); break; }
    case "test-garder": garderTest(); break;
    case "test-poubelle": poubelleTest(); break;
    case "test-adopter": adopterTest(); break;
    case "test-menu": testAuMenu(); break;
    case "test-sans": { const x = testOuvert(); if (x) poserTest(x.id); break; }
    case "test-avec": testAvec(); break;
    case "te-ings": $("#te-zone").innerHTML = caseIngs([], S.prefs.pers); $("#te-ings").focus(); break;
    case "te-pers": { const b = $("#te-pers"); b.textContent = Math.min(12, Math.max(1, +b.textContent + +el.dataset.v)); vibrer("pas"); break; }
    case "menu3": $("#menu3").hidden = !$("#menu3").hidden; break;
    case "modifier": modifier(); break;
    case "form-icone": atelierFormulaire(); break;
    case "rec-icone": { const id = $("#modal").dataset.recette, r = S.recettes.find(x => x.id === id); if (r) atelierPour("r:" + id, r.nom, r, () => ouvrirFiche(id)); break; }
    case "ing-atelier": { const e = banque().find(x => x.cle === S.bq.detail); fermerIconesIng(); if (e) atelierPour("i:" + e.cle, e.court || e.nom, null, majBanque); break; }
    case "dupliquer": dupliquer(); break;
    case "verifier": ouvrirVerif($("#modal").dataset.recette); break;
    case "variante": nouvelleVariante(); break;
    case "assembler": ouvrirAssembler($("#modal").dataset.recette); break;
    case "asm-menu": assemblerAuMenu(); break;
    case "asm-garder": assemblerGarder(); break;
    case "filtres": ouvrirFiltres(); break;
    case "filtres-effacer": FAMILLES_F.forEach(([k]) => { S.f[k] = []; }); renderRecettes(); ouvrirFiltres(); break;
    case "supprimer": supprimer(); break;
    case "enregistrer": enregistrer(); break;
    case "ajout-ing": ajouterIngredient(); break;
    case "retirer-ing": el.closest(".li").remove(); majSections(); vibrer("retire"); break;
    case "ajout-section": ajouterSection(); break;
    case "plus": {
      const ouvert = $("#f-plus").hidden;
      fermerLd(); vibrer("pas");
      $("#f-plus").hidden = !ouvert;
      el.setAttribute("aria-expanded", ouvert);
      el.querySelector(".lib").textContent = ouvert ? "Moins de détails" : "Plus de détails";
      break;
    }
    case "fo-variante": $("#fo-var") ? fermerVariante() : ouvrirVariante(); vibrer("pas"); break;
    case "fo-var-ok": fermerVariante(); vibrer("coche"); break;
    case "fo-sans-var": S.fo.famille = ""; S.fo.variante = ""; fermerVariante(); vibrer("decoche"); break;
    case "fo-continuer": $("#fo-pied").innerHTML = piedFormulaire(); break;
    case "portions": {
      const n = Math.min(12, Math.max(1, +$("#f-portions").textContent + +el.dataset.v));
      $("#f-portions").textContent = n; vibrer("pas");
      break;
    }
    case "connexion": seConnecter(el); break;
    case "deconnexion": deconnecter(); break;
    case "recharger": location.reload(); break;
    case "aller-recettes": changerOnglet("recettes"); break;
    case "reglages": ouvrirReglages(); break;
    case "icones": ouvrirIcones(); break;
    case "icones-style": ecrireLocal("fx-icones", el.dataset.v); appliquerIcones(); render(); ouvrirIcones(); break;
    case "tex-effacer": effacerTextures(); break;
    case "confirmer-import": confirmerImport(el); break;
    case "restaurer-import": restaurerAvantImport(el); break;
    case "favori": basculerFavori(); break;
    case "var-menu": { const vm = $("#var-menu"); if (vm) { vm.hidden = !vm.hidden; vibrer("pas"); } break; }
    case "trier": ouvrirTri(el); break;
    case "chercher-r": window.scrollTo(0, 0); $("#q").focus({ preventScroll: true }); break;
    case "tri": choisirTri(el.dataset.v); break;
    case "tri-reset": choisirTri("categorie"); break;
    case "regroupe": S.regroupe = !S.regroupe; ecrireLocal("fx-regroupe", S.regroupe ? "1" : "0"); vibrer("pas"); fermerTri(); majListe(); break;
    case "nouvelle-q": nouvelle(S.f.q.trim().replace(/^./, c => c.toUpperCase())); break;
    case "ordre-defaut": delete S.prefs.ordreCats; sauverPrefs(); vibrer("pas"); ouvrirOrdreCats(); break;
    case "effacer-q": S.f.q = ""; renderRecettes(); break;
    case "fermer": if (testModifie()) { demanderTest(); break; }
      if (formModifie() && !el.dataset.force) { demanderAbandon(); break; }
      if ($("#modal").dataset.filtres) { delete $("#modal").dataset.filtres; flip("#liste [data-k]", () => { renderRecettes(); hautListe(); }); } fermerDoux(); break;
    case "fermer-fond": if (t === el && testModifie()) demanderTest(); else if (t === el) { delete $("#modal").dataset.filtres; fermerDoux(); } break; // toucher le fond grisé ferme, pas la fiche elle-même
  }
});
document.addEventListener("change", e => {
  if (e.target.id === "fichier" && e.target.files[0]) importerFichier(e.target.files[0]);
  if (e.target.id === "te-fichier" && e.target.files.length) ajouterPhotosTest([...e.target.files]);
  if (e.target.id === "f-tex" && e.target.files.length) importerTextures([...e.target.files]);
  if (e.target.id === "bq-nom") renommerIngredient(S.bq.detail, e.target.value);
  if (e.target.id === "bq-note") garderNote();
});
// Revenir dans la case d'ajout rouvre la liste déroulante (elle se ferme quand on touche ailleurs)
document.addEventListener("focusin", e => { if (e.target.id === "ajout-art") majSuggArt(); });
document.addEventListener("input", e => {
  if (e.target.id === "q") { S.f.q = e.target.value; majListe(); }
  if (e.target.id === "q-sect") { S.qs = e.target.value; majSect(); }
  if (e.target.id === "q-choix") majChoix();
  if (e.target.id === "q-aj" && S.aj) { S.aj.q = e.target.value; majAjoutRes(); }
  if (e.target.id === "ajout-art") majSuggArt();
  if (e.target.id === "q-bq") majBanque();
  if (e.target.id === "bq-note") suivreNote(e.target.value);
  if (e.target.id === "tex-q") { texQ = e.target.value; $("#tex-grille").innerHTML = grilleTex(); }
  if (e.target.id === "cp-ing") majSuggCp();
  if (e.target.id === "f-variante") { S.fo.variante = e.target.value; majSousTitre(); }
  // En tapant un ingrédient, son petit dessin se met à jour
  const li = e.target.closest && e.target.closest("#f-ings .li");
  if (li && li.classList.contains("ajout") && e.target.value.trim()) activerLigneAjout(li);
  const le = e.target.matches && e.target.matches("#f-etapes .le.ajout .le-t") && e.target.value.trim() && e.target.closest(".le");
  if (le) activerEtapeAjout(le);
  if (e.target.matches && e.target.matches("#f-etapes .le-t")) majIcEtape(e.target.closest(".le"));
  else if (li) majIcEtapes();
  if (li && !li.classList.contains("sect") && li.querySelector("img")) {
    li.querySelector("img").outerHTML = dessinIng(e.target.value); majSuggIng(li);
    li.classList.toggle("opt", estOptionnel(e.target.value));
    const tg = li.querySelector(".li-tag"); if (tg) tg.outerHTML = etiquetteIng(e.target.value);
  }
});
// Les suggestions suivent la ligne où l'on écrit, et disparaissent quand on la quitte
document.addEventListener("focusin", e => {
  const li = e.target.closest && e.target.closest("#f-ings .li");
  if (li && e.target.tagName === "INPUT") majSuggIng(li);
});
document.addEventListener("focusout", e => {
  if (!(e.target.closest && e.target.closest("#f-ings .li"))) return;
  setTimeout(() => { if (!(document.activeElement && document.activeElement.closest("#f-ings .li"))) majSuggIng(null); }, 150);
});
// Appui long (450 ms sans bouger) : ce qui est appuyé reçoit data-long, pour que le clic qui suit soit ignoré
function appuiLong(selecteur, action) {
  let t = null, x = 0, y = 0;
  const stop = () => { if (t) { clearTimeout(t); t = null; } };
  document.addEventListener("pointerdown", e => {
    const el = e.target.closest && e.target.closest(selecteur); if (!el) return;
    x = e.clientX; y = e.clientY; stop();
    t = setTimeout(() => { t = null; el.dataset.long = "1"; vibrer("pas"); action(el); setTimeout(() => delete el.dataset.long, 800); }, 450);
  });
  document.addEventListener("pointermove", e => { if (t && Math.hypot(e.clientX - x, e.clientY - y) > 10) stop(); });
  ["pointerup", "pointercancel", "scroll"].forEach(ev => document.addEventListener(ev, stop, true));
  document.addEventListener("contextmenu", e => { if (e.target.closest && e.target.closest(selecteur)) e.preventDefault(); });
}
// La bulle : de la couleur de l'étiquette, avec le nombre de recettes ; jamais hors de l'écran (la flèche reste sur l'icône)
const NB_ICO = { fav: r => r.favori, vege: r => r.vege, saison: r => deSaison(r), avance: r => r.prep, invites: r => r.date };
appuiLong(".barre-r [data-bascule]", el => {
  document.querySelectorAll(".bulle-l").forEach(x => x.remove());
  const k = el.dataset.bascule, n = courantes().filter(NB_ICO[k]).length, b = el.getBoundingClientRect();
  const bu = document.createElement("div"); bu.className = "bulle-l"; bu.dataset.teinte = k;
  bu.innerHTML = `${el.innerHTML}<span>${esc(el.dataset.nom)}</span><small>· ${n} recette${n > 1 ? "s" : ""}</small><i></i>`;
  document.body.appendChild(bu);
  const w = bu.offsetWidth, cx = b.left + b.width / 2, gauche = Math.min(Math.max(cx - w / 2, 8), innerWidth - w - 8);
  bu.style.left = gauche + "px"; bu.style.top = (b.top - bu.offsetHeight - 10) + "px";
  bu.querySelector("i").style.left = (cx - gauche - 5) + "px";
  setTimeout(() => bu.remove(), 1800);
});
appuiLong(".bq-t[data-bq-ouvrir]", commanderBanque);
appuiLong(".et[data-etape]", cocherEtape);
/* ---------- Bulles de Carnet (téléphone, 2.1.0) ----------
   Toucher l'onglet déjà ouvert (géré par changerOnglet), ou appuyer (220 ms) / glisser jusqu'à une bulle et relâcher. */
const POS_BULLES = { plats: [11, 84], desserts: [30.5, 116], cocktails: [50, 128], luxe: [69.5, 116], tester: [89, 84] };   // % de large, px du bas
function ouvrirBulles() {
  if ($("#bulles") || estPC() || !S.pret) return;
  const d = document.createElement("div"), actif = S.sect || "plats", w = Math.min(innerWidth, 640);
  d.id = "bulles";
  d.innerHTML = `<div class="bu-li">${[["banque", "", "carrot", "Ingrédients"], ["livres", "", "livres", "Livres"], ["sect", "astuces", "ampoule", "Astuces"]].map(([a, v, ic, t]) =>
      `<button data-act="${a}" data-v="${v}" ${v ? `data-teinte="${teinteSect(v)}"` : ""} class="${v && v === actif ? "on" : ""}">${icone(ic)}<span>${t}</span></button>`).join("")}</div>`
    + Object.entries(POS_BULLES).map(([k, [x, y]], i) => `<button class="bu ${k === actif ? "on" : ""}" data-act="sect" data-v="${k}" data-teinte="${teinteSect(k)}" style="left:${x}%;--y:${y}px;--dx:${Math.round((50 - x) / 100 * w)}px;--dy:${y - 10}px;animation-delay:${i * 22}ms"><i>${icone(SECTS[k][1])}</i><span>${SECTS[k][0]}</span></button>`).join("")
    + `<button class="bu-pl" data-act="test-nouveau" data-teinte="${teinteSect("tester")}" aria-label="Ajouter une recette à tester"><i>${icone("plus")}</i></button>`;
  $("#tabs").before(d);   // sous les onglets : ils restent visibles et touchables
  vibrer("pas");
}
function fermerBulles() { const d = $("#bulles"); if (d) d.remove(); }
{
  let g = null;   // doigt posé sur l'onglet Carnet
  const tab = '#tabs button[data-tab="recettes"]';
  const glisser = () => { clearTimeout(g.t); g.long = true; g.el.dataset.long = "1"; ouvrirBulles(); };
  const fin = () => { const x = g; g = null; if (x) { clearTimeout(x.t); setTimeout(() => delete x.el.dataset.long, 60); } return x; };   // data-long : le clic qui suit ne compte pas
  document.addEventListener("pointerdown", e => {
    const el = e.target.closest && e.target.closest(tab); if (!el || e.button || estPC()) return;
    fin(); g = { el, x: e.clientX, y: e.clientY, long: false }; g.t = setTimeout(() => g && glisser(), 220);
  });
  document.addEventListener("pointermove", e => {
    if (!g) return;
    if (!g.long) { if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 14) return; glisser(); }
    const c = document.elementFromPoint(e.clientX, e.clientY), v = c && c.closest("#bulles button");
    document.querySelectorAll("#bulles button").forEach(b => { if (b.classList.contains("vise") !== (b === v)) { b.classList.toggle("vise", b === v); if (b === v) vibrer("pas"); } });
  });
  document.addEventListener("pointerup", () => { const x = fin(), v = x && x.long && $("#bulles .vise"); if (v) v.click(); });
  document.addEventListener("pointercancel", fin);
  document.addEventListener("contextmenu", e => { if (e.target.closest && e.target.closest(tab + ", #bulles")) e.preventDefault(); });
}
// Formulaire sur téléphone : pendant qu'on tape, le pied (Annuler / Enregistrer) laisse sa place au clavier
const tactile = matchMedia("(pointer: coarse)");
const champFo = el => el && el.matches && el.matches(".fo-corps input, .fo-corps textarea");
document.addEventListener("focusin", e => { if (tactile.matches && champFo(e.target) && $(".fo") && !$(".fo-abandon")) $(".fo").classList.add("clavier"); });
document.addEventListener("focusout", () => setTimeout(() => { const f = $(".fo"); if (f && !champFo(document.activeElement)) f.classList.remove("clavier"); }, 60));
// Android : fermer le clavier (flèche du bas) ne fait pas perdre le champ (pas de focusout), le pied restait caché.
// On repère le clavier à la hauteur de la fenêtre (interactive-widget=resizes-content) : revenue à sa taille = clavier fermé.
let hautMax = innerHeight, clavierVu = false;
addEventListener("resize", () => {
  hautMax = Math.max(hautMax, innerHeight);
  const f = $(".fo"); if (!f || !f.classList.contains("clavier")) { clavierVu = false; return; }
  if (innerHeight < hautMax * .8) { clavierVu = true; return; }
  if (!clavierVu) return;
  clavierVu = false; f.classList.remove("clavier");
  if (champFo(document.activeElement)) document.activeElement.blur();
});
// Toucher une suggestion ne doit pas faire perdre le champ en cours (le clavier reste ouvert)
document.addEventListener("mousedown", e => { if (e.target.closest && e.target.closest(".sugg-ing, #bulle-c.haut .c-bul")) e.preventDefault(); });
document.addEventListener("keydown", e => {
  // Listes de l'appli : Entrée valide la nouvelle valeur, Échap referme
  if (e.key === "Enter" && e.target.matches && e.target.matches("[data-ld-txt]")) { e.preventDefault(); ldValider(); return; }
  if (e.key === "Escape" && ldOuvert) { fermerLd(); return; }
  if (e.key === "Escape" && drOuvert()) { basculerDr(false); return; }
  if (e.key === "Enter" && e.target.id === "f-variante") { e.preventDefault(); fermerVariante(); return; }
  // Entrée dans un ingrédient : nouvelle ligne juste en dessous (comme une liste au clavier)
  const li = e.target.closest && e.target.closest("#f-ings .li");
  if (li && e.key === "Enter") { e.preventDefault(); ajouterIngredient(li); return; }
  // Entrée dans une étape : on passe à la suivante (la ligne d'ajout en bas)
  if (e.key === "Enter" && e.target.matches && e.target.matches("#f-etapes .le-t")) { e.preventDefault(); const s = e.target.closest(".le").nextElementSibling; if (s) s.querySelector(".le-t").focus(); return; }
  if (e.key === "Enter" && e.target.id === "ajout-art") { e.preventDefault(); ajouterArticle(); return; }
  if (e.key === "Enter" && e.target.id === "q-bq") { e.preventDefault(); ajouterDepuisBanque(); return; }
  if (e.key === "Enter" && e.target.id === "cp-ing") { e.preventDefault(); cpIngredient(e.target.value); return; }
  if (e.key === "Escape" && $("#icv-ecran") && !$("#ic-pop")) { fermerIcv(); return; }
  if (e.key === "Escape" && $("#cp-ecran")) { fermerCompleter(); return; }
  if (e.key === "Enter" && e.target.id === "bq-nom") { e.preventDefault(); e.target.blur(); return; }
  if ((e.key === "Enter" && ["pop-prix", "pop-nom"].includes(e.target.id)) || (e.key === "Escape" && $("#ic-pop"))) { e.preventDefault(); fermerIconesIng(); return; }
  if (e.key === "Enter" && e.target.id === "bqa-nom") { e.preventDefault(); validerAjoutBanque(); return; }
  // Échap ferme une fiche, mais pas le formulaire (pour ne pas perdre une saisie)
  if (e.key === "Escape" && vue) return fermerVue();
  if (e.key === "Escape" && testModifie()) return demanderTest();
  if (e.key === "Escape" && $("#modal").innerHTML && !$("#modal").dataset.form) fermer();
  else if (e.key === "Escape" && S.bq.ouvert && !$("#modal").innerHTML) retourBanque();
});

/* ---------- Bouton Retour d'Android ---------- */
// Le navigateur a un « historique » (la pile des pages visitées). Retour = dépiler une page.
// Dès qu'une fenêtre ou un écran s'ouvre, on empile des fausses pages : chaque Retour en dépile une
// et ferme la fenêtre du dessus, au lieu de quitter l'appli. Rien d'ouvert : Retour quitte, comme d'habitude.
// (Un « observateur » regarde la page changer, ce qui évite de toucher à chaque fonction qui ouvre quelque chose.)
// Piège (1.0.1) : Chrome saute au Retour une page ajoutée sans toucher l'écran. Re-empiler après un Retour
// (formulaire « Encore Retour », sous-écran) faisait donc quitter l'appli au Retour suivant.
// D'où une réserve de pages, posée seulement juste après un toucher (userActivation).
const RESERVE = 3;
if (window.GardeFiche) GardeFiche.notesParAppli = true;   // l'écran Notes est fermé par fermerDessus()
let pile = (history.state && history.state.fx) || 0, ignorerPop = false, retourFormT = 0;
const magOuvert = () => !estPC() && S.onglet === "courses" && enMagasin();   // Retour ramène de En magasin à Préparer
const quelqueChoseOuvert = () => !!($("#modal").innerHTML || S.bq.ouvert || $("#cp-ecran") || $("#icv-ecran") || $(".ni-ecran, .rc-ecran") || $("#menu-tri") || $("#menu-long") || $("#bulles") || $("#ic-pop") || $("#vue-photo") || S.bulle || ouvertPC() || magOuvert() || (S.sect && (estPC() || S.onglet === "recettes")) || atelierOuvert());
function majGardeRetour() {
  if (ignorerPop) return;
  const ouvert = quelqueChoseOuvert(), touche = !navigator.userActivation || navigator.userActivation.isActive;
  if (ouvert && pile < RESERVE && touche) while (pile < RESERVE) history.pushState({ fx: ++pile }, "");
  else if (!ouvert && pile > 0) { ignorerPop = true; const n = pile; pile = 0; history.go(-n); } // fermé par un bouton : on retire les fausses pages
}
function fermerDessus() {
  // petits menus d'abord (tri, appui long, ⋯, variantes, listes du formulaire)
  if (atelierOuvert()) return fermerAtelier();
  if ($("#vue-photo")) return fermerVue();
  if (fermerDessusPC(true)) return;
  if ($("#ic-pop")) return fermerIconesIng();
  if ($("#menu-tri")) return fermerTri();
  if (S.bulle) return fermerBulle();
  if ($("#menu-long")) return $("#menu-long").remove();
  if ($("#bulles")) return fermerBulles();
  const petit = ["#menu3", "#var-menu"].map(s => $(s)).find(m => m && !m.hidden);
  if (petit) { petit.hidden = true; return; }
  if (ldOuvert) return fermerLd();
  if (drOuvert()) return basculerDr(false);
  const notes = $(".ni-ecran [data-ni='retour']");
  if (notes) return notes.click();
  const sous = $(".rc-ecran .rc-retour-b");   // Thème, Nouveautés
  if (sous) return sous.click();
  const md = $("#modal");
  if (md.innerHTML) {
    const retour = md.querySelector(".retour");  // sous-écran (ex. Thème) : on remonte d'un cran
    if (retour) return retour.click();
    if (md.dataset.form) return formModifie() ? demanderAbandon() : fermer();   // formulaire touché : on demande
    const x = md.querySelector('[data-act="fermer"]');
    return x ? x.click() : fermer();
  }
  if ($("#cp-ecran")) return fermerCompleter();
  if ($("#icv-ecran")) return fermerIcv();
  if (S.bq.ouvert) return retourBanque();
  if (fermerDessusPC(false)) return;
  if (S.sect && (estPC() || S.onglet === "recettes")) return fermerSect();
  if (magOuvert()) return allerMagasin(false);
}
window.addEventListener("popstate", () => {
  const n = (history.state && history.state.fx) || 0;
  if (ignorerPop) { ignorerPop = false; pile = n; setTimeout(majGardeRetour, 50); return; }
  pile = n;
  fermerDessus();
  setTimeout(majGardeRetour, 50); // encore quelque chose d'ouvert : on complète la réserve si on vient de toucher l'écran
});
let gardeRetourPrevue = false;
new MutationObserver(() => {
  if (gardeRetourPrevue) return;
  gardeRetourPrevue = true;
  setTimeout(() => { gardeRetourPrevue = false; majGardeRetour(); }, 30);
}).observe(document.body, { childList: true, subtree: true });

// Le « gardien » hors ligne (service worker) : garde une copie des fichiers de l'appli
// et installe tout seul les nouvelles versions.
if ("serviceWorker" in navigator && !MODE_DEMO && location.protocol === "https:") {
  // updateViaCache "none" : toujours demander sw.js au serveur pour savoir s'il y a du neuf
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(reg => {
    // Sur Android l'appli reste ouverte en arrière-plan : on vérifie à chaque retour dessus
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") reg.update().catch(() => {});
    });
  }).catch(() => {}); // pas de gardien possible : l'appli marche quand même
  // Nouvelle version installée : on recharge une fois (pas à la 1re installation),
  // en attendant que je ne sois pas en train de faire quelque chose
  // (fiche ouverte, banque, Notes, « Compléter », ou une case où je tape).
  const avaitUneVersion = !!navigator.serviceWorker.controller;
  let dejaRecharge = false;
  const occupe = () => {
    const a = document.activeElement;
    return !!$("#modal").innerHTML || S.bq.ouvert || !!$(".ni-ecran") || !!$("#cp-ecran") || !!$("#icv-ecran")
      || !!(a && !(a.id === "q" && !a.value) && (a.matches("input, textarea, select") || a.isContentEditable));
  };
  const recharger = () => {
    if (dejaRecharge) return;
    if (occupe()) return setTimeout(recharger, 3000);
    dejaRecharge = true;
    location.reload();
  };
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (avaitUneVersion) recharger(); });
}

// Mode démo uniquement : accès pour les tests automatiques (préparer et vérifier un fichier Excel)
if (MODE_DEMO) window.foodixTest = { S, lireTests, fusionTests, lireAstuces, fusionAstuces, lireClasseur, lirePartage, editerTest, recette, tirerPlat, fusionRecettes: fusion, lireBanque, lireLivres, fusionBanque, banque, liens, fusionner, articles, lireRayons, confAvecRayons, lireVarietes, classeurRecettes, lireRecettes, fusion, render, candidats, articles, etatsCourses, effacerListe, restaurerArchive, ajouterALaListe, dejaPris, estMasque, menuEnCours, listeEnCours, repasListe, renderCourses };

// Pour pc.js (import circulaire : il ne lit ces noms que dans ses fonctions)
export { S, $, esc, icone, lireLocal, ecrireLocal, estPC, toast, vibrer, recette, courantes, testDe, titreTest, parNom, deSaison, estBase, estSection, ingsSeuls,
  FAMILLES_F, NIV_F, NIVEAUX, TRIS, ETIQUETTES, ordreCategories, valeursDe, ecrireRecettes, nouveauRepas, repasListe, demanderBases, listeEnCours, ecrireMenu, enleverRepas,
  render, renderMenu, renderCourses, renderSect, fermer, fermerBulle, formModifie, testModifie, fermerBanque, ouvrirBanque, ouvrirFiche, ouvrirTest, testAuMenu, adopterTest, editerTest, ouvrirFormulaire, nouvelle, nouvelleLuxe, nouvelleSect, vierge, enregistrer,
  SECTS, sectionDe, nomCat, teinteSect, estCocktail, passeCk, htmlFiltresCk, htmlFoCk, majFoCk, TAGS_CK, TEINTES,
  listeEtapes, etapesDe, ligneSource, assemblable, platDansListe, imgIng, ldTag, htmlSousTitre, imgForm, livres, recettesDuLivre, atelierOuvert, sansOpt, btnVerif, portionsMenu };

initPC(lireFormulaire);
appliquerIcones();
if (MODE_DEMO) demarrerDemo(); else demarrerFirebase();

