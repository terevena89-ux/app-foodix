// Foodix — version PC (2.0.0). Styles : pc.css. Maquette : maquettes-foodix/pc-tiroir.html.
// Import circulaire avec app.js : ne RIEN lire d'app.js au chargement, seulement dans des fonctions
// (initPC() est appelé tout à la fin d'app.js).
// Plan : 1 cadre · 2 bulles · 3 liste · 4 classer / choisir · 5 fiche · 6 formulaire · 7 livres · 8 clics et clavier
import { norm, parseItem, dishImg } from "./pixel.js";
import { S, $, esc, icone, lireLocal, ecrireLocal, estPC, toast, vibrer, recette, courantes, testDe, titreTest, parNom, deSaison, estBase, estSection, ingsSeuls,
  FAMILLES_F, NIV_F, NIVEAUX, TRIS, ETIQUETTES, ordreCategories, valeursDe, ecrireRecettes, nouveauRepas, repasListe, demanderBases, listeEnCours, ecrireMenu, enleverRepas,
  render, renderMenu, renderCourses, renderSect, fermer, fermerBulle, formModifie, testModifie, fermerBanque, ouvrirBanque, ouvrirFiche, ouvrirTest, testAuMenu, adopterTest, editerTest, ouvrirFormulaire, nouvelle, nouvelleLuxe, nouvelleSect, vierge, enregistrer,
  SECTS, sectionDe, nomCat, teinteSect, estCocktail, passeCk, htmlFiltresCk, htmlFoCk, majFoCk, TAGS_CK, TEINTES,
  listeEtapes, etapesDe, ligneSource, assemblable, platDansListe, imgIng, ldTag, htmlSousTitre, imgForm, livres, recettesDuLivre, atelierOuvert, sansOpt, btnVerif, portionsMenu } from "./app.js";

const P = { page: "", tiroir: false, choix: new Set(), dernier: null, glisse: null, tcol: null, port: null, vu: false, suite: false };
const VUES = ["cartes", "lignes", "table"];
const vuePC = () => { const v = lireLocal("fx-vue-pc", "cartes"); return VUES.includes(v) ? v : "cartes"; };
const court = c => c.replace(/\s*\(.*\)$/, "");
const ecran = () => S.bq.ouvert ? "banque" : P.page || S.sect || "recettes";
const SECTS_PC = ["desserts", "cocktails", "luxe", "tester"];   // Astuces est à part (une page, pas une liste de recettes)
const surRec = () => ["recettes", ...SECTS_PC].includes(ecran());
const epingle = () => lireLocal("fx-epingle", "0") === "1" && innerWidth >= 1200;

/* ---------- 1. Cadre : barre du haut, onglets, tiroir ---------- */
const OUTILS = [["menu", "cal", "Menu et courses"], ["banque", "carrot", "Banque"], ["astuces", "ampoule", "Astuces"]];
const REPERES = [["fav", "star", "Favoris"], ["vege", "leaf", "Végé"], ["avance", "box", "Lunchbox"], ["invites", "glass", "Invités"], ["saison", "sun", "De saison"]];
const btnOutil = ([k, ic, t], tiroir) => `<button class="${ecran() === k ? "on" : ""}" data-pc="page" data-v="${k}" ${k === "menu" ? `data-dep="@menu"` : ""}>${icone(ic)}<span>${t}</span></button>`;
const nbF = () => REPERES.filter(([k]) => S.f[k]).length + FAMILLES_F.reduce((n, [k]) => n + (k === "cats" ? 0 : (S.f[k] || []).length), 0);
const catOn = c => ecran() === "recettes" && !S.f.q.trim() && (c ? S.f.cats[0] === c : !S.f.cats.length);
const btnSect = (k, ic, t) => `<button class="${ecran() === k && !S.f.q.trim() ? "on" : ""}" data-pc="page" data-v="${k}" ${k === "luxe" ? `data-dep="@luxe"` : k === "desserts" || k === "cocktails" ? `data-dep="${esc(nomCat(k))}"` : ""} ${SECTS[k] ? `data-teinte="${teinteSect(k)}"` : ""}>${icone(ic)}<span>${t}</span></button>`;
const btnsSect = () => SECTS_PC.map(k => btnSect(k, SECTS[k][1], SECTS[k][0])).join("");
const btnCat = (c, t) => `<button class="${catOn(c) ? "on" : ""}" data-pc="cat" data-v="${esc(c)}" ${c && c !== "Sans catégorie" ? `data-dep="${esc(c)}"` : ""}><span>${esc(t)}</span></button>`;
// Catégories proposées pour classer : les présentes + Dessert et Cocktail
const catsChoix = () => { const l = ordreCategories().filter(c => c !== "Sans catégorie"); ["desserts", "cocktails"].map(nomCat).forEach(c => l.includes(c) || l.push(c)); return l; };
const catsPC = () => { const p = new Set(courantes().map(r => r.categorie || "Sans catégorie")); return ordreCategories().filter(c => p.has(c)); };
const icFiltre = () => `<button class="ib ${nbF() ? "on" : ""}" data-pc="filtre" aria-label="Filtrer" title="Filtrer et trier">${icone("entonnoir")}</button><button class="ib" data-pc="vue" aria-label="Affichage" title="Affichage">${icone({ cartes: "grid", lignes: "lignes", table: "table" }[vuePC()])}</button>`;
const marque = () => `<button class="pc-mq" data-pc="tiroir" aria-expanded="${P.tiroir || epingle()}" aria-label="Ouvrir le menu Foodix"><img src="icones/icone.svg" width="32" height="32" alt="">Foodix${icone("down")}</button>`;

function majHaut() {
  // la case de recherche est créée une seule fois : elle garde la saisie et le curseur
  if (!$("#pc-haut")) {
    $("#cote").insertAdjacentHTML("beforebegin", `<div id="pc-haut"><div id="pc-g"></div>
      <div class="pc-q">${icone("search")}<input id="q" placeholder="Chercher, ou coller une nouvelle recette" autocomplete="off" spellcheck="false" aria-label="Chercher ou ajouter une recette"><button class="ib" data-pc="vider-q" aria-label="Effacer">${icone("x")}</button><button class="btn pri" data-pc="ajouter">${icone("plus")}Ajouter</button></div>
      <div id="pc-d"></div></div><nav id="pc-ong" aria-label="Catégories"></nav>`);
  }
  const q = $("#q"), ep = epingle();
  if (q.value !== S.f.q) q.value = S.f.q;
  $("#pc-haut").classList.toggle("plein", !!S.f.q);
  $("#pc-g").innerHTML = ep ? "" : marque();
  $("#pc-d").innerHTML = ep ? (surRec() ? icFiltre() : "") : OUTILS.map(o => btnOutil(o)).join("");
  const o = $("#pc-ong"), x = o.scrollLeft;
  o.hidden = ep || !surRec();
  o.innerHTML = o.hidden ? "" : btnCat("", "Plats") + catsPC().map(c => btnCat(c, court(c))).join("") + `<i class="tr"></i>${btnsSect()}<i class="sp"></i>${icFiltre()}`;
  o.scrollLeft = x;
}
function majTiroir() {
  const ep = epingle(), c = $("#cote"), y = c.scrollTop;
  document.body.classList.toggle("epingle", ep);
  document.body.classList.toggle("tiroir", P.tiroir && !ep);
  c.inert = !ep && !P.tiroir;
  c.innerHTML = `<div class="pc-ht">${marque()}${innerWidth >= 1200 ? `<button class="ib ${ep ? "on" : ""}" data-pc="epingle" title="${ep ? "Détacher la barre" : "Garder la barre ouverte"}" aria-label="${ep ? "Détacher la barre" : "Garder la barre ouverte"}">${icone("epingle")}</button>` : ""}</div>
    ${btnCat("", "Plats")}${catsPC().map(k => btnCat(k, court(k))).join("")}<hr>
    ${btnsSect()}<hr>
    ${REPERES.map(([k, ic, t]) => `<button class="${surRec() && S.f[k] ? "on" : ""}" data-pc="repere" data-v="${k}" aria-pressed="${!!S.f[k]}">${icone(ic)}<span>${t}</span></button>`).join("")}<i class="sp"></i><hr>
    ${OUTILS.slice(0, 2).map(o => btnOutil(o)).join("")}${btnSect("livres", "book", "Livres")}${btnOutil(OUTILS[2])}
    <button data-act="reglages">${icone("gear")}<span>Réglages</span></button>`;
  c.scrollTop = y;
}
function majPage() { document.body.dataset.ecran = ecran(); majHaut(); majTiroir(); }
export function renderCote() { if (estPC() && S.pret) majPage(); }   // banque ouverte ou fermée

export function renderPC() {
  if (!estPC()) return;
  majPage();
  renderMenu(); renderCourses();     // toujours à jour, même cachés
  if (P.page === "livres") renderLivres();
  else if (S.sect === "astuces") renderSect();
  else listePC();
  majCadre();
  if (!P.vu) { P.vu = true; if (!$("#modal").innerHTML && document.activeElement === document.body) $("#q").focus({ preventScroll: true }); }
}
// Changer d'écran : recettes, luxe, tester, menu, livres, astuces, banque
export function allerPC(k) {
  P.tiroir = false; P.choix.clear(); fermerPop(); if (S.bulle) fermerBulle();
  if (k === "banque") { if (!S.bq.ouvert) ouvrirBanque(); return renderPC(); }
  if (S.bq.ouvert) fermerBanque();
  if ($("#modal").classList.contains("lateral") && !formModifie() && !testModifie()) fermer();
  P.page = ["menu", "livres"].includes(k) ? k : "";
  S.sect = [...SECTS_PC, "astuces"].includes(k) ? k : null;
  S.f.q = ""; S.qs = "";
  if (k === "recettes") S.f.cats = [];
  renderPC(); $("#main").scrollTop = 0;
}
const estLateral = md => !!md.innerHTML && (!!md.querySelector(".fiche[data-test-id], .fiche[data-test-form]")
  || (!!(md.dataset.recette || md.dataset.form) && !["rep", "choix", "asm", "filtres", "archive", "vc"].some(k => md.dataset[k])));
export function majCadre() {
  const md = $("#modal"), d = md.dataset, lat = estPC() && estLateral(md);
  md.classList.toggle("lateral", lat);
  document.body.classList.toggle("p-vis", lat);
  document.body.classList.toggle("p-form", lat && !!(d.form || md.querySelector("[data-test-form]")));
  if (!estPC()) return;
  document.querySelectorAll("#liste .sel").forEach(b => b.classList.remove("sel"));
  const t = md.querySelector("[data-test-id]"), id = lat && (d.recette || (t && t.dataset.testId));
  const c = id && $(`#liste [data-fiche="${CSS.escape(id)}"], #liste [data-test="${CSS.escape(id)}"]`);
  if (c) { c.classList.add("sel"); if (P.vuSel !== id) c.scrollIntoView({ block: "nearest" }); }
  P.vuSel = id || null;
  if (P.page === "livres" && !md.innerHTML && P.lvModal) renderLivres();
  P.lvModal = !!md.innerHTML;
}

// Bord gauche de la fiche : glisser règle sa largeur (gardée sur cet appareil), double-clic = d'origine
function poignee() {
  const el = $("#redim-p"), pose = v => v ? document.body.style.setProperty("--lf", v + "px") : document.body.style.removeProperty("--lf");
  const larg = () => Math.round($("#modal .voile").getBoundingClientRect().width), garde = v => { pose(v); ecrireLocal("fx-lf", v ? String(v) : ""); };
  pose(+lireLocal("fx-lf", "") || 0);
  el.addEventListener("pointerdown", e => {
    if (e.button) return;
    e.preventDefault(); el.setPointerCapture(e.pointerId);
    const x0 = e.clientX, v0 = larg(); let bouge = false;
    el.classList.add("actif"); document.body.classList.add("redim-en-cours");
    const va = ev => { if (Math.abs(ev.clientX - x0) > 2) bouge = true; if (bouge) pose(Math.max(340, Math.round(v0 + x0 - ev.clientX))); };
    const fin = () => {
      el.removeEventListener("pointermove", va); el.removeEventListener("pointerup", fin); el.removeEventListener("pointercancel", fin);
      el.classList.remove("actif"); document.body.classList.remove("redim-en-cours");
      if (bouge) garde(larg());      // la largeur vraiment obtenue (bornée par pc.css), pas celle visée
    };
    el.addEventListener("pointermove", va); el.addEventListener("pointerup", fin); el.addEventListener("pointercancel", fin);
  });
  el.addEventListener("dblclick", () => garde(0));
  el.addEventListener("keydown", e => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); pose(larg() + (e.key === "ArrowLeft" ? 20 : -20)); garde(larg()); } });
}
function basculerCadre() {
  document.body.classList.toggle("pc", estPC());
  if (!estPC()) { delete document.body.dataset.ecran; document.body.classList.remove("epingle", "tiroir"); fermerPop(); ["#pc-haut", "#pc-ong", "#pc-lot"].forEach(s => $(s) && $(s).remove()); P.page = ""; }
}

/* ---------- 2. Bulles (filtre, affichage, valeur d'une case…) ---------- */
function fermerPop() { const p = $("#pc-pop"); if (p) p.remove(); }
function bulle(btn, html, clic, cls = "") {
  const deja = $("#pc-pop"), meme = deja && deja.dequi === btn; fermerPop(); if (meme) return;
  const p = document.createElement("div"); p.id = "pc-pop"; p.className = cls; p.dequi = btn; p.clic = clic; p.innerHTML = html;
  document.body.appendChild(p);
  const b = btn.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight;
  p.style.left = Math.max(8, Math.min(b.left, innerWidth - w - 8)) + "px";
  p.style.top = (b.bottom + 6 + h > innerHeight - 8 ? Math.max(8, b.top - h - 6) : b.bottom + 6) + "px";
}
const choixPop = l => l.map((o, i) => `<button data-pc-i="${i}" class="${o.on ? "on" : ""}">${o.h}</button>`).join("");
const bulleChoix = (btn, l, fait) => bulle(btn, choixPop(l), t => { const b = t.closest("[data-pc-i]"); if (b) { fermerPop(); fait(l[+b.dataset.pcI], +b.dataset.pcI); } });

const libF = (k, v) => NIV_F[k] ? NIVEAUX[NIV_F[k]][v - 1] : v;
function htmlFiltre() {
  const fam = FAMILLES_F.filter(([k]) => k !== "cats").map(([k, titre, , val]) => {
    const nb = new Set(S.recettes.map(val).filter(v => v != null && v !== ""));
    const l = [...nb].sort((a, b) => NIV_F[k] ? a - b : String(a).localeCompare(String(b), "fr"));
    return l.length ? `<h4>${titre}</h4><div class="pc-cc">${l.map(v => `<button data-ff="${k}" data-v="${esc(v)}" class="${(S.f[k] || []).includes(v) ? "on" : ""}">${esc(libF(k, v))}</button>`).join("")}</div>` : "";
  }).join("");
  return `<div class="pc-cc">${REPERES.map(([k, ic, t]) => `<button data-rep="${k}" class="${S.f[k] ? "on" : ""}">${icone(ic)}${t}</button>`).join("")}</div>${fam}
    <h4>Trier par</h4><div class="pc-cc">${Object.entries(TRIS).map(([k, [t]]) => `<button data-tri="${k}" class="${S.tri === k && !P.tcol ? "on" : ""}">${t}</button>`).join("")}</div>
    ${nbF() ? `<button class="btn" data-net="1">Tout effacer</button>` : ""}`;
}
function bulleFiltre(btn) {
  bulle(btn, htmlFiltre(), t => {
    const b = t.closest("button"); if (!b) return;
    const d = b.dataset;
    if (d.rep) S.f[d.rep] = !S.f[d.rep];
    else if (d.ff) { const l = S.f[d.ff] = S.f[d.ff] || [], v = NIV_F[d.ff] ? +d.v : d.v, i = l.indexOf(v); i >= 0 ? l.splice(i, 1) : l.push(v); }
    else if (d.tri) { S.tri = d.tri; P.tcol = null; ecrireLocal("fx-tri", d.tri); }
    else if (d.net) { REPERES.forEach(([k]) => { S.f[k] = false; }); FAMILLES_F.forEach(([k]) => { if (k !== "cats") S.f[k] = []; }); }
    const p = $("#pc-pop"), y = p.scrollTop; p.innerHTML = htmlFiltre(); p.scrollTop = y;
    majPage(); listePC();
  }, "large");
}

/* ---------- 3. La liste : images, lignes ou tableau ; recherche dans tout ---------- */
const passe = r => FAMILLES_F.every(([k, , , val]) => k === "cats" || !(S.f[k] || []).length || S.f[k].includes(val(r)))
  && (!S.f.fav || r.favori) && (!S.f.vege || r.vege) && (!S.f.saison || deSaison(r)) && (!S.f.avance || r.prep) && (!S.f.invites || r.date);
const nivVide = (r, k) => r[k] || 99;
const TRI = { recentes: (a, b) => (b.maj || 0) - (a.maj || 0) || parNom(a, b),
  temps: (a, b) => nivVide(a, "temps") - nivVide(b, "temps") || parNom(a, b), maitrise: (a, b) => (b.maitrise || 0) - (a.maitrise || 0) || parNom(a, b) };
const commeCarte = t => ({ id: t.id, nom: titreTest(t), test: t, ingredients: t.ingredients || [], maj: t.cree });
const attrC = r => `${r.test ? "data-test" : "data-fiche"}="${esc(r.id)}" data-k="${esc(r.id)}" draggable="true" class="${P.choix.has(r.id) ? "ch " : ""}`;
const imageC = (r, px) => r.test ? (r.test.mini ? `<img class="mini" src="${r.test.mini}" alt="">` : icone(r.test.lien ? "link" : "note")) : dishImg(r, px);
const signes = r => `${r.test ? icone("fiole") : ""}${r.luxe && S.sect !== "luxe" ? icone("couronne") : ""}${r.favori ? icone("star", "fav") : ""}`;
const carteP = r => `<button ${attrC(r)}pc-ca"><span class="im">${imageC(r, 56)}</span><span class="si">${signes(r)}</span><b>${esc(r.nom)}</b></button>`;
const ligneP = r => `<button ${attrC(r)}pc-lg" title="${esc(r.nom)}">${imageC(r, 28)}<span>${esc(r.nom)}</span>${signes(r)}</button>`;

const COLS = { categorie: "Catégorie", preparation: "Préparation", temps: "Temps", difficulte: "Difficulté", prix: "Prix", maitrise: "Maîtrise", saison: "Saison", origine: "Origine" };
const texteCol = (r, k) => NIVEAUX[k] ? (r[k] ? NIVEAUX[k][r[k] - 1] : "") : k === "saison" && /^aucune$/i.test(r[k] || "") ? "" : r[k] || "";
function tableau(l) {
  const c = P.tcol;
  if (c) l = [...l].sort((a, b) => {
    const x = NIVEAUX[c.k] ? a[c.k] : c.k === "nom" ? a.nom : texteCol(a, c.k), y = NIVEAUX[c.k] ? b[c.k] : c.k === "nom" ? b.nom : texteCol(b, c.k);
    if (!x !== !y) return x ? -1 : 1;    // les cases vides toujours en bas
    return (typeof x === "number" ? x - y : String(x || "").localeCompare(String(y || ""), "fr")) * c.s || parNom(a, b);
  });
  const th = (k, t) => `<th class="c-${k}"><button data-pc="col" data-v="${k}" class="${c && c.k === k ? "on" : ""}">${t}${c && c.k === k ? (c.s > 0 ? " ↓" : " ↑") : ""}</button></th>`;
  return `<table class="pc-t"><thead><tr>${th("nom", "Nom")}${Object.entries(COLS).map(([k, t]) => th(k, t)).join("")}<th></th></tr></thead><tbody>${l.map(r =>
    `<tr ${attrC(r)}"><td class="n"><div>${imageC(r, 26)}<span>${esc(r.nom)}</span></div></td>${Object.keys(COLS).map(k => `<td class="c-${k}">${r.test ? "" : `<button class="val ${texteCol(r, k) ? "" : "nul"}" data-pc="val" data-id="${esc(r.id)}" data-v="${k}">${esc(texteCol(r, k) || "Ajouter")}</button>`}</td>`).join("")}<td class="si">${signes(r)}${r.vege ? icone("leaf", "acc") : ""}${r.prep ? icone("box") : ""}${r.date ? icone("glass") : ""}</td></tr>`).join("")}</tbody></table>`;
}
const bloc = l => vuePC() === "table" ? tableau(l) : `<div class="${vuePC() === "lignes" ? "pc-gl" : "pc-gc"}">${l.map(vuePC() === "lignes" ? ligneP : carteP).join("")}</div>`;
const titreG = t => `<h2>${esc(t)}</h2>`;

function resultats() {
  const mots = norm(S.f.q).split(" ").filter(Boolean), a = txt => { const n = norm(txt); return mots.every(m => n.includes(m)); };
  const q = norm(S.f.q), tous = [...S.recettes.filter(passe), ...(nbF() ? [] : S.tests.map(commeCarte))];
  const rang = r => { const n = norm(r.nom); return n === q ? 0 : n.startsWith(q) ? 1 : 2; };
  const noms = tous.filter(r => a([r.nom, r.famille, r.variante].join(" "))).sort((x, y) => rang(x) - rang(y) || parNom(x, y)), vus = new Set(noms.map(r => r.id));
  return { noms, ings: tous.filter(r => !vus.has(r.id) && a([ingsSeuls(r).join(" "), r.origine].join(" "))).sort(parNom), exact: tous.some(r => norm(r.nom) === q) };
}
const nomTape = () => S.f.q.trim().replace(/\s+/g, " ").replace(/^./, c => c.toUpperCase());
export function listePC() {
  if (!surRec()) return;
  const m = $("#main");
  if (!$("#liste") || !$("#liste").classList.contains("pc-l")) m.innerHTML = `<div id="liste" class="pc-l"></div>`;
  let h = "";
  if (S.f.q.trim()) {
    const { noms, ings, exact } = resultats();
    h = (exact ? "" : `<button class="pc-cree" data-pc="ajouter">${icone("plus")}<span>Ajouter <b>« ${esc(nomTape())} »</b></span></button>`)
      + (noms.length ? titreG("Recettes") + bloc(noms) : "") + (ings.length ? titreG("Avec cet ingrédient") + bloc(ings) : "");
  } else if (S.sect === "tester") {
    const l = S.tests.map(commeCarte).sort((a, b) => S.tri === "nom" ? parNom(a, b) : b.maj - a.maj);
    h = l.length ? titreG("À tester") + (vuePC() === "table" ? `<div class="pc-gl">${l.map(ligneP).join("")}</div>` : bloc(l)) : `<div class="vide">Rien à tester pour l’instant.</div>`;
  } else {
    const ck = S.sect === "cocktails", fck = ck ? htmlFiltresCk() : "";   // d'abord : il oublie un filtre devenu impossible
    const l = S.recettes.filter(r => sectionDe(r) === (S.sect || "") && passe(r) && (!ck || passeCk(r))), cat = r => r.categorie || "Sans catégorie";
    const cats = ordreCategories().filter(c => (S.sect || !S.f.cats.length || S.f.cats[0] === c) && l.some(r => cat(r) === c));
    const filtre = l.filter(r => cats.includes(cat(r))), tri = TRI[S.tri] || parNom;
    if (!S.recettes.length) h = `<div class="vide">Aucune recette pour l’instant.<div class="vide-act"><button class="btn" data-act="reglages">Importer un fichier Excel</button><button class="btn pri" data-pc="ajouter">${icone("plus")}Ajouter</button></div></div>`;
    else if (!filtre.length) h = `<div class="vide">${nbF() ? `Aucune recette ne correspond.<div class="vide-act"><button class="btn" data-pc="net">Effacer les filtres</button></div>` : { luxe: "Aucune recette de luxe.", desserts: "Aucun dessert.", cocktails: S.ck.alcool || S.ck.base ? "Aucune recette ne correspond." : "Aucun cocktail." }[S.sect] || "Aucune recette ici."}</div>`;
    else if (vuePC() === "table" || (S.tri !== "categorie")) h = bloc([...filtre].sort(vuePC() === "table" && S.tri === "categorie" ? (a, b) => cats.indexOf(cat(a)) - cats.indexOf(cat(b)) || parNom(a, b) : tri));
    else h = cats.map(c => titreG(court(c)) + bloc(filtre.filter(r => cat(r) === c).sort(parNom))).join("");
    if (fck) h = `<div class="pc-ck">${fck}</div>` + h;
  }
  $("#liste").innerHTML = h;
  majLot(); majCadre();
}

/* ---------- 4. Classer en glissant, choisir plusieurs recettes, remplir une case ---------- */
function majLot() {
  let b = $("#pc-lot"); const n = P.choix.size;
  if (!n || !surRec()) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement("div"); b.id = "pc-lot"; document.body.appendChild(b); }
  b.innerHTML = `<b>${n} choisie${n > 1 ? "s" : ""}</b><button class="btn" data-pc="lot-cat">Catégorie${icone("down")}</button><button class="btn" data-pc="lot-menu">${icone("cal")}Au menu</button><button class="ib" data-pc="lot-x" aria-label="Ne rien choisir">${icone("x")}</button>`;
}
function choisirCarte(el, plage) {
  const ids = [...document.querySelectorAll("#liste [data-fiche]")].map(x => x.dataset.fiche), id = el.dataset.fiche; if (!id) return;
  if (plage && ids.includes(P.dernier)) { const [a, b] = [ids.indexOf(P.dernier), ids.indexOf(id)].sort((x, y) => x - y); ids.slice(a, b + 1).forEach(x => P.choix.add(x)); }
  else P.choix.has(id) ? P.choix.delete(id) : P.choix.add(id);
  P.dernier = id;
  document.querySelectorAll("#liste [data-fiche]").forEach(x => x.classList.toggle("ch", P.choix.has(x.dataset.fiche)));
  majLot();
}
// Change des champs de plusieurs recettes, avec Annuler (sur la recette du moment : une synchro a pu passer)
function changer(ids, champs, msg) {
  const l = ids.map(id => S.recettes.find(r => r.id === id)).filter(r => r && Object.keys(champs).some(k => (r[k] || "") !== (champs[k] || "")));
  if (!l.length) return;
  const cles = Object.keys(champs), avant = l.map(r => [r.id, cles.map(k => r[k])]);
  const poser = (r, vals) => { cles.forEach((k, i) => { if (vals[i] === undefined || vals[i] === "") delete r[k]; else r[k] = vals[i]; }); r.maj = Date.now(); };
  l.forEach(r => poser(r, cles.map(k => champs[k]))); ecrireRecettes(l);
  apresChange(); vibrer("coche");
  toast(msg(l), () => { const l2 = avant.map(([id, v]) => { const r = S.recettes.find(x => x.id === id); if (r) poser(r, v); return r; }).filter(Boolean); ecrireRecettes(l2); apresChange(); });
}
function apresChange() {
  render();
  const id = $("#modal").dataset.recette; if (id && !$("#modal").dataset.form) ouvrirFiche(id);
}
const nomLot = l => l.length > 1 ? l.length + " recettes" : l[0].nom;
function deposer(dep, g) {
  P.choix.clear();
  if (g.test) {
    ouvrirTest(g.test);
    if (dep === "@menu") return testAuMenu();
    adopterTest();                       // « à tester » devient une recette : le formulaire s'ouvre, déjà classé
    if (dep === "@luxe") { const b = $('#modal [data-case="luxe"]'); if (b) b.classList.add("on"); } else { S.fo.v.categorie = dep; majCats(); }
    return;
  }
  if (dep === "@menu") return lotAuMenu(g.ids);
  if (dep === "@luxe") return changer(g.ids, { luxe: true }, l => nomLot(l) + " → Luxe");
  changer(g.ids, { categorie: dep, luxe: false }, l => nomLot(l) + " → " + court(dep));
}
function lotAuMenu(ids) {
  const xs = ids.map(id => recette(id)).filter(r => r && !estBase(r)).map(nouveauRepas);
  if (!xs.length) return toast("Une base ne va pas au menu");
  P.choix.clear(); listePC();
  demanderBases(xs, () => {
    const m = listeEnCours(), l = xs.map(repasListe);
    m.repas.push(...l); ecrireMenu(m); render(); vibrer("ajout");
    toast(l.length > 1 ? l.length + " plats au menu" : recette(l[0].id).nom + " au menu", () => { ecrireMenu(enleverRepas(m, l)); render(); });
  }, true);
}
function bulleValeur(btn) {
  const r = S.recettes.find(x => x.id === btn.dataset.id), k = btn.dataset.v; if (!r) return;
  const l = NIVEAUX[k] ? NIVEAUX[k].map((t, i) => ({ v: i + 1, t })) : (k === "saison" ? ["Été", "Hiver"] : k === "categorie" ? catsChoix() : valeursDe(k)).map(v => ({ v, t: k === "categorie" ? court(v) : v }));
  l.forEach(o => { o.h = esc(o.t); o.on = r[k] === o.v; });
  if (r[k] && k !== "categorie") l.push({ v: "", h: "Vide" });
  if (!l.length) return ouvrirFiche(r.id);
  bulleChoix(btn, l, o => changer([r.id], { [k]: o.v }, () => r.nom + " : " + (o.t || "vide")));
}

/* ---------- 5. Fiche à côté ---------- */
// Portions affichées dans la fiche : réglées par − / + (P.port), sinon celles du Menu ; ne changent ni la recette ni le Menu
const portionsDepart = r => portionsMenu(r.id) || r.portions || 2;
export const portionsFiche = r => P.port && P.port.id === r.id ? P.port.n : portionsDepart(r);
export const oublierPortions = () => { P.port = null; };
export function changerPortionsFiche(r, d) {
  const n = Math.min(24, Math.max(1, portionsFiche(r) + d));
  P.port = n === portionsDepart(r) ? null : { id: r.id, n };
}
const FRAC = { "½": .5, "¼": .25, "¾": .75 };
// Multiplie les nombres d'une quantité écrite (« 1 ½ », « 1/2 », « 2-3 », « 250 g »), sans les arrondis des courses
const RE_NB = /\d+\s*[½¼¾]|\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?|[½¼¾]/g;
const multiplier = (t, k) => t.replace(RE_NB, m => {
  const s = m.replace(/\s/g, ""), f = s.match(/[½¼¾]/), d = s.split("/");
  const v = (f ? (parseFloat(s) || 0) + FRAC[f[0]] : d.length > 1 ? (+d[1] ? d[0] / d[1] : +d[0]) : parseFloat(s.replace(",", "."))) * k;
  return (v >= 20 ? Math.round(v) : v >= 5 ? Math.round(v * 2) / 2 : Math.round(v * 100) / 100).toLocaleString("fr-FR", { useGrouping: false });
});
// Début d’une ligne : seul le compte change, pas la taille du paquet (« 2 boîtes de 400 g », « 1 boîte (400 g) »)
const multiplierQte = (t, k) => { const i = t.search(/\(|\bde\s+\d/); return i > 0 ? multiplier(t.slice(0, i), k) + t.slice(i) : multiplier(t, k); };
// Ligne entière à l’échelle k (téléphone, Cuisiner) ; « ou » : chaque choix qui a sa quantité
export function ingEchelle(t, k = 1) {
  const s = sansOpt(t); if (k === 1) return s;
  const un = p => {
    const it = parseItem(p); if (!it || it.qty == null) return p;
    const j = p.toLowerCase().lastIndexOf(it.name.toLowerCase()), i = j > 0 ? j : p.match(/^[\d\s.,\/½¼¾-]*/)[0].length;
    return multiplierQte(p.slice(0, i), k) + p.slice(i);
  };
  return s.split(/(\s+ou\s+)/i).map((p, i) => i % 2 ? p : un(p)).join("");
}
// « 250 g de pâtes » → nom « pâtes », quantité « 250 g » (le texte d'origine, pas la version arrondie de la liste de courses)
export function couperIng(t, k = 1) {
  const s = sansOpt(t), it = parseItem(s); if (!it || it.qty == null) return { nom: s, q: "" };
  const i = s.toLowerCase().lastIndexOf(it.name.toLowerCase());
  if (i <= 0 || i + it.name.length < s.length) return { nom: ingEchelle(s, k), q: "" };
  const q = s.slice(0, i).replace(/\s*(?:\bde|\bd['’])\s*$/i, "").trim();
  return { nom: s.slice(i), q: k === 1 ? q : multiplierQte(q, k) };
}
export const echelle = r => portionsFiche(r) / (r.portions || 2);
export function fichePC(r, { fam, ings, communs, utilisee }) {
  const et = etapesDe(r), n = portionsFiche(r), tag = (c, ic, t) => `<span class="pt-${c}">${ic ? icone(ic) : ""}${esc(t)}</span>`;
  const tags = [r.categorie && tag("c", "", court(r.categorie)), ...ETIQUETTES.filter(([k]) => r[k]).map(([, i, t]) => tag("v", i, t)),
    /^(ete|hiver)$/.test(norm(r.saison)) && tag("s", norm(r.saison) === "ete" ? "sun" : "flocon", r.saison), ...TAGS_CK.map(k => estCocktail(r) && r[k] && tag("n", "", r[k])), r.origine && tag("o", "", r.origine), r.preparation && tag("p", "", r.preparation),
    r.temps && tag("n", "clock", NIVEAUX.temps[r.temps - 1]), r.difficulte && tag("n", "", NIVEAUX.difficulte[r.difficulte - 1]), r.prix && tag("n", "", NIVEAUX.prix[r.prix - 1]), r.maitrise && tag("n", "", NIVEAUX.maitrise[r.maitrise - 1])].filter(Boolean).join("");
  return `<div class="voile"><div class="fiche fr fr-pc" role="dialog" aria-label="${esc(r.nom)}">
    <div class="fi-hd"><button type="button" class="bqf-ic fi-ic" data-act="rec-icone" aria-label="Changer l'icône">${dishImg(r, 60)}<span class="crayon">${icone("pen")}</span></button>
      <div class="txt"><h2>${esc(r.nom)}</h2>${fam.length > 1 ? `<button class="fi-var" data-act="var-menu" aria-label="Variante : changer">${icone("branche")}<span class="fv-t"><b>${esc(r.famille)}</b> ·</span><b class="v">${esc(r.variante || r.nom)}${icone("down")}</b></button>
        <div class="menu3 var-menu" id="var-menu" hidden>${fam.map(x => `<button class="${x.id === r.id ? "on" : ""}" data-fiche="${esc(x.id)}" data-variante>${icone(x.vege ? "leaf" : "branche")}${esc(x.variante || x.nom)}</button>`).join("")}</div>` : ""}</div>
      <button class="ib rouge" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    <div class="pc-ac"><button class="btn pri" data-act="modifier">${icone("pen")}Modifier</button>
      ${estBase(r) ? "" : platDansListe(r.id) ? `<button class="btn" disabled>${icone("check")}Au menu</button>` : `<button class="btn" data-act="au-menu">${icone("plus")}Mettre au menu</button>`}
      <i class="sp"></i><button class="ib fi-etoile ${r.favori ? "on" : ""}" data-act="favori" aria-label="${r.favori ? "Retirer des favoris" : "Mettre en favori"}">${icone("star")}</button>
      <button class="ib" data-act="menu3" aria-label="Plus d'actions">${icone("more")}</button>
      <div class="menu3" id="menu3" hidden>${assemblable(r) ? `<button data-act="assembler">${icone("utensils")}Assembler</button>` : ""}<button data-act="dupliquer">${icone("copy")}Dupliquer</button><button data-act="rec-icone">${icone("grid")}Icône</button>
        ${estBase(r) ? "" : `<button data-act="variante">${icone("plus")}Nouvelle variante</button>`}<button class="danger" data-act="supprimer">${icone("trash")}Supprimer</button></div></div>
    <div class="pc-corps">${tags ? `<div class="pc-et">${tags}</div>` : ""}${btnVerif(r)}
      ${utilisee.length ? `<p class="infos">Sert dans ${utilisee.map(u => `<b>${esc(u.nom)}</b>`).join(", ")}</p>` : ""}
      <div class="pc-2"><section><div class="pc-ti"><h3>Ingrédients</h3>${r.ingredientsSource === "suggestion" ? "<i>suggérés</i>" : ""}<i class="sp"></i><button class="ib" data-pc="port" data-v="-1" aria-label="Moins de portions">−</button><b title="Portions">${n}</b><button class="ib" data-pc="port" data-v="1" aria-label="Plus de portions">+</button></div>
        ${communs ? `<div class="legende"><i></i>propre à « ${esc(r.variante || r.nom)} »</div>` : ""}
        ${ings ? `<ul class="ings">${ings}</ul>` : `<div class="sub">Aucun ingrédient.</div>`}</section>
      ${et.length ? `<section><div class="pc-ti"><h3>Étapes</h3></div>${listeEtapes(r)}</section>` : ""}</div>
      ${r.notes ? `<p class="notes">${esc(r.notes)}</p>` : ""}${ligneSource(r)}
      ${/^https?:\/\//.test(r.lien || "") ? `<a class="lien" href="${esc(r.lien)}" target="_blank" rel="noopener">${icone("link")}Voir la recette en ligne</a>` : ""}</div>
  </div></div>`;
}

/* ---------- 6. Formulaire : ingrédients et étapes en blocs de texte ---------- */
const H_LIGNE = 27;
const puce = s => s.replace(/^\s*(?:[-•*·▢☐–—]\s+|[•▢☐])\s*/, "").trim();
const lignes = t => t.split(/\n+/).map(x => x.trim()).filter(Boolean);
// Étape : une ligne ; une ligne qui commence par « - » = le détail de l'étape au-dessus
const texteEtapes = l => l.map(e => e.t + (e.d ? "\n" + e.d.split(/\n+/).filter(x => x.trim()).map(x => "- " + x.trim()).join("\n") : "")).join("\n");
export function lireIngsPC() {
  const c = $("#f-ings-t"), r = $("#modal").brouillon || {};
  if (c.value === c.dataset.avant) return (r.ingredients || []).slice();      // pas touché : rien ne bouge
  return c.value.split(/[\n;]+/).map(puce).filter(x => x && x !== "#");
}
export function lireEtapesPC() {
  const c = $("#f-et-t"), r = $("#modal").brouillon || {}, avant = etapesDe(r);
  if (c.value === c.dataset.avant) return JSON.parse(JSON.stringify(avant));
  const l = lignes(c.value), liste = l.every(x => /^[-•*]\s/.test(x)), out = [], libres = avant.slice();
  l.forEach(x => {
    if (!liste && out.length && /^[-•*]\s/.test(x)) { const e = out[out.length - 1]; e.d = (e.d ? e.d + "\n" : "") + puce(x); return; }
    // phrase inchangée : son icône et son ingrédient choisis à la main restent
    const i = libres.findIndex(e => e.t === x), o = i >= 0 ? libres.splice(i, 1)[0] : null;
    const t = o ? x : puce(x).replace(/^(?:[ée]tape\s*)?\d+\s*[.):]\s*/i, ""); if (!t) return;
    const e = { t }; if (o && o.i) e.i = o.i; if (o && o.g) e.g = o.g;
    out.push(e);
  });
  return out;
}
const chipsCats = () => {
  const v = S.fo.v.categorie, l = catsChoix(); if (v && !l.includes(v)) l.push(v);
  return l.map(c => `<button type="button" data-pc="f-cat" data-v="${esc(c)}" class="${c === v ? "on" : ""}">${esc(court(c))}</button>`).join("") + `<button type="button" class="ib" data-pc="f-cat-plus" title="Nouvelle catégorie" aria-label="Nouvelle catégorie">${icone("plus")}</button>`;
};
function majCats() { const c = $("#f-cats"); if (c) c.innerHTML = chipsCats(); majFoCk(); }
const chipsSaison = () => ["Été", "Hiver"].map(s => `<button type="button" data-pc="f-saison" data-v="${s}" class="${norm(S.fo.v.saison) === norm(s) ? "on" : ""}">${icone(s === "Été" ? "sun" : "flocon")}${s}</button>`).join("");
const casesPC = r => [["favori", "star", "Favori"], ...ETIQUETTES].map(([k, i, t]) => `<button type="button" data-case="${k}" class="${r[k] ? "on" : ""}">${icone(i)}${t}</button>`).join("");
const NOMS_NIV = { temps: "Temps", difficulte: "Difficulté", prix: "Prix", maitrise: "Maîtrise" };
export function formPC(r, titre) {
  const ings = (r.ingredients || []).join("\n"), et = texteEtapes(etapesDe(r));
  return `<div class="voile"><div class="fiche form fo fo-pc" role="dialog" aria-label="${titre}">
    <div class="fo-hd"><button type="button" class="fo-plat bqf-ic fi-ic" data-act="form-icone" aria-label="Changer l'icône">${imgForm(r)}<span class="crayon">${icone("pen")}</span></button>
      <div class="fo-titre"><small>${titre}</small><input id="f-nom" value="${esc(r.nom)}" placeholder="Nom de la recette" autocomplete="off" aria-label="Nom"><div id="fo-sous">${htmlSousTitre()}</div><div id="f-dbl"></div></div>
      <button type="button" class="ib vert" data-act="enregistrer" title="Enregistrer (Ctrl + Entrée)" aria-label="Enregistrer">${icone("disquette")}</button><button type="button" class="ib rouge" data-act="fermer" aria-label="Fermer">${icone("x")}</button></div>
    <div class="fo-corps">
      <div class="pc-cc" id="f-cats">${chipsCats()}</div>
      <div class="fo-tags" id="fo-ck" ${estCocktail(r) ? "" : "hidden"}>${htmlFoCk()}</div>
      <section><div class="pc-ti"><h3>Ingrédients</h3><button type="button" class="lien-btn" data-pc="f-section">Section</button><button type="button" class="lien-btn" data-pc="f-base">Sous-recette</button><i class="sp"></i><small>pour</small><button type="button" class="ib" data-act="portions" data-v="-1" aria-label="Moins">−</button><b id="f-portions">${r.portions || 2}</b><button type="button" class="ib" data-act="portions" data-v="1" aria-label="Plus">+</button></div>
        <div class="pc-zi"><div id="pc-zi" aria-hidden="true"></div><textarea id="f-ings-t" wrap="off" spellcheck="false" placeholder="250 g pâtes\n2 tomates" aria-label="Ingrédients, un par ligne"></textarea></div></section>
      <section><div class="pc-ti"><h3>Étapes</h3></div><textarea class="saisie" id="f-et-t" placeholder="Une étape par ligne\n- un détail de l'étape au-dessus" aria-label="Étapes, une par ligne"></textarea></section>
      <section><div class="pc-ti"><h3>Notes</h3></div><textarea class="saisie" id="f-notes" aria-label="Notes">${esc(r.notes)}</textarea></section>
      <div class="fo-notes"><div class="fo-src"><button type="button" class="lrd-b" data-act="lrd" aria-expanded="false">${icone("book")}<span id="f-src-t"></span>${icone("down")}</button><label id="f-page-l" hidden>p.<input class="saisie" id="f-page" inputmode="numeric" value="${esc(r.page)}" aria-label="Page"></label><input type="hidden" id="f-source" value="${esc(r.source)}"></div>
        <div class="lrd" hidden><input class="saisie lrd-q" id="f-src-q" placeholder="Livre, personne…" aria-label="Chercher ou écrire une source"><div class="lrd-l"></div></div>
        <input class="saisie" id="f-lien" type="url" placeholder="Lien vers la recette" value="${esc(r.lien)}" aria-label="Lien"></div>
      <div class="pc-re"><span>Repères</span><div class="pc-cc">${casesPC(r)}</div>
        ${Object.entries(NOMS_NIV).map(([k, t]) => `<span>${t}</span><div class="pc-cc" data-niv="${k}">${NIVEAUX[k].map((l, i) => `<button type="button" class="${r[k] === i + 1 ? "on" : ""}" data-v="${i + 1}">${l}</button>`).join("")}</div>`).join("")}
        <span>Saison</span><div class="pc-cc" id="f-saison">${chipsSaison()}</div>
        <span>Autres</span><div class="fo-tags">${ldTag("origine")}${ldTag("preparation")}<button type="button" class="ld-b vide" data-act="fo-variante">${icone("branche")}Variante</button></div></div>
    </div>
    <div class="fo-pied"><button type="button" class="btn pri" data-act="enregistrer">${icone("disquette")}Enregistrer</button>${r.id ? "" : `<button type="button" class="btn" data-pc="f-suite">Enregistrer et suivante</button>`}</div>
  </div></div><div hidden id="pc-dep-ings">${esc(ings)}</div><div hidden id="pc-dep-et">${esc(et)}</div>`;
}
// Après l'injection : une textarea mange le 1er retour à la ligne de son HTML, on pose donc les textes par .value
export function brancherFormPC() {
  [["#f-ings-t", "#pc-dep-ings"], ["#f-et-t", "#pc-dep-et"]].forEach(([c, d]) => { $(c).value = $(d).textContent; $(c).dataset.avant = $(c).value; $(d).remove(); });
  majTextes(); majDoublon();
}
function majTextes() {
  const c = $("#f-ings-t"); if (!c) return;
  const l = c.value.split("\n");
  $("#pc-zi").innerHTML = l.map(x => { const t = puce(x); return `<i>${!t ? "" : estSection(t) ? icone("rows") : /^\[/.test(t) ? icone("book") : imgIng(t, 20)}</i>`; }).join("");
  c.style.height = Math.max(5, l.length + 1) * H_LIGNE + 20 + "px";
  ["#f-et-t", "#f-notes"].forEach((s, i) => { const e = $(s), z = $(".fo-corps"), y = z.scrollTop; e.style.height = "0"; e.style.height = Math.max(i ? 62 : 108, e.scrollHeight + 4) + "px"; z.scrollTop = y; });
}
function majDoublon() {
  const d = $("#f-dbl"); if (!d) return;
  const n = norm($("#f-nom").value), moi = $("#modal").dataset.recette;
  const l = n.length < 3 || moi ? [] : [...S.recettes, ...S.tests.map(commeCarte)].filter(r => r.id !== ($("#modal").brouillon || {}).deTest && norm(r.nom).includes(n)).sort((a, b) => a.nom.length - b.nom.length).slice(0, 3);
  d.textContent = l.length ? "Déjà dans Foodix : " + l.map(r => r.nom).join(", ") : "";
}
function insererLigne(txt, choisir) {
  const c = $("#f-ings-t"), i = c.selectionEnd, v = c.value, fin = v.indexOf("\n", i) < 0 ? v.length : v.indexOf("\n", i);
  const ligne = v.slice(v.lastIndexOf("\n", i - 1) + 1, fin), av = v.slice(0, fin) + (ligne.trim() || (!v && !ligne) ? (v ? "\n" : "") : "");
  c.value = av + txt + v.slice(fin); c.focus();
  c.setSelectionRange(av.length + (choisir || txt.length), av.length + txt.length);
  majTextes();
}
function bulleBase(btn) {
  const l = S.recettes.filter(r => (estBase(r) || (r.ingredients || []).length) && r.id !== $("#modal").dataset.recette).sort((a, b) => estBase(b) - estBase(a) || parNom(a, b)).map(r => ({ nom: r.nom, h: dishImg(r, 22) + esc(r.nom) }));
  bulleChoix(btn, l, o => insererLigne("[" + o.nom + "]"));
}
// Texte collé dans la barre : 1re ligne = nom, puis ingrédients ; « Préparation », « Étapes »… fait passer aux étapes
export function recetteCollee(txt) {
  const r = { nom: "", ingredients: [], etapes: [] }; let et = false;
  lignes(txt).forEach(x => {
    if (/^https?:\/\/\S+$/.test(x)) { r.lien = r.lien || x; return; }
    const n = norm(x), pers = n.match(/\b(\d{1,2})\s*(?:personnes?|pers\b|portions?|parts?\b)/), tete = n.length < 45;
    if (pers && tete) r.portions = Math.min(12, Math.max(1, +pers[1]));
    if (!r.nom && !/^ingredients?\b/.test(n)) { r.nom = puce(x); return; }
    if (tete && /^ingredients?\b/.test(n)) { et = false; return; }
    if (tete && /^(preparation|etapes?|instructions?|realisation|methode|la recette|recette)\s*:?$/.test(n)) { et = true; return; }
    if (pers && tete && /^(pour|\d)/.test(n) && !et) return;
    if (et) { const t = puce(x).replace(/^(?:[ée]tape\s*)?\d+\s*[.):]\s*/i, ""); if (t && !/^[ée]tape\s*\d+$/i.test(t)) r.etapes.push({ t }); }
    else { const t = puce(x); if (t) r.ingredients.push(t); }
  });
  if (!r.etapes.length) delete r.etapes;
  return r;
}
function ouvrirCollee(txt) {
  const r = Object.assign(vierge(), recetteCollee(txt));
  if (S.sect === "luxe") r.luxe = true; else if (["desserts", "cocktails"].includes(S.sect)) r.categorie = nomCat(S.sect); else if (S.f.cats.length === 1 && S.f.cats[0] !== "Sans catégorie") r.categorie = S.f.cats[0];
  S.f.q = ""; renderPC();
  ouvrirFormulaire(r, "Nouvelle recette");
  $("#modal").depart = "colle";        // jamais enregistrée : fermer demande toujours
}
function ajouterPC() {
  const nom = S.f.q.trim() ? nomTape() : "", sect = S.sect, cat = S.f.cats[0];
  if (nom) { S.f.q = ""; renderPC(); }
  if (sect === "tester") return editerTest({ nom });
  if (sect === "luxe") return nouvelleLuxe(nom);
  if (sect === "desserts" || sect === "cocktails") return nouvelleSect(sect, nom);
  nouvelle(nom);
  if (cat && cat !== "Sans catégorie") { S.fo.v.categorie = cat; majCats(); $("#modal").depart = JSON.stringify(P.lire()); }
}

/* ---------- 7. Livres (page) ---------- */
function renderLivres() {
  const m = $("#main"), y = m.scrollTop, saisi = $("#lv-nom") ? $("#lv-nom").value : "", foc = document.activeElement && document.activeElement.id === "lv-nom";
  m.innerHTML = `<div class="pc-tete"><h1>Livres</h1><span class="sp"></span><input class="saisie" id="lv-nom" placeholder="Titre du livre" aria-label="Titre du livre" value="${esc(saisi)}"><button class="btn pri" data-act="livre-ajouter">${icone("plus")}Ajouter</button></div>
    <div class="pc-lvs">${livres().map(t => { const l = recettesDuLivre(t); return `<section><button class="pc-lvt" data-livre="${esc(t)}">${icone("book")}<b>${esc(t)}</b>${icone("pen")}</button>
      ${l.map(r => `<button class="pc-lg" data-fiche="${esc(r.id)}">${dishImg(r, 26)}<span>${esc(r.nom)}</span>${r.page ? `<small>p. ${esc(r.page)}</small>` : ""}</button>`).join("") || `<div class="sub">Aucune recette de ce livre.</div>`}</section>`; }).join("") || `<div class="vide">Aucun livre pour l’instant.</div>`}</div>`;
  if (foc) $("#lv-nom").focus();
  m.scrollTop = y;
}
// Les fonctions des livres (app.js) rouvrent « Mes livres » : sur cette page, on la redessine à la place
export function livresPC() { if (!estPC() || P.page !== "livres") return false; const c = $("#lv-nom"); if (c) c.value = ""; fermer(); renderLivres(); return true; }

/* ---------- 8. Clics, clavier, retour ---------- */
// true = traité. Appelé en premier par le clic général d'app.js
export function clicPC(t, e) {
  const pop = $("#pc-pop");
  if (pop) {
    if (t.closest("#pc-pop")) { pop.clic(t); return true; }
    const b = pop.dequi; if (!b.contains(t)) fermerPop();
  }
  if (t.id === "pc-voile") { P.tiroir = false; majPage(); return true; }
  const b = t.closest("[data-pc]"), carte = t.closest("#liste.pc-l [data-fiche]");
  // formulaire ouvert à côté : s'il est modifié, on ne le remplace pas par mégarde
  if (!t.closest("#modal") && (t.closest("[data-fiche], [data-test], [data-livre], [data-act='reglages'], [data-act='livre-ajouter'], [data-act='ajout'], [data-repas], [data-ast], [data-act='ast-nouveau'], [data-bq-ouvrir]") || (b && ["page", "cat", "ajouter", "lot-menu"].includes(b.dataset.pc))) && !((e.ctrlKey || e.metaKey || e.shiftKey) && carte)) {
    if (formModifie() || testModifie()) { toast("Enregistre ou ferme d’abord la recette"); return true; }
  }
  if (carte && (e.ctrlKey || e.metaKey || e.shiftKey)) { choisirCarte(carte, e.shiftKey); return true; }
  if (P.tiroir && t.closest("#cote [data-act='reglages']")) { P.tiroir = false; majPage(); return false; }
  if (!b) { if (carte && P.choix.size) { P.choix.clear(); document.querySelectorAll("#liste .ch").forEach(x => x.classList.remove("ch")); majLot(); } return false; }
  const v = b.dataset.v;
  switch (b.dataset.pc) {
    case "tiroir": if (epingle()) { ecrireLocal("fx-epingle", "0"); P.tiroir = false; } else P.tiroir = !P.tiroir; renderPC(); break;
    case "epingle": ecrireLocal("fx-epingle", epingle() ? "0" : "1"); P.tiroir = false; renderPC(); break;
    case "page": allerPC(v); break;
    case "cat": { allerPC("recettes"); if (v) { S.f.cats = [v]; renderPC(); } break; }
    case "repere": if (!surRec()) { const ep = P.tiroir; allerPC("recettes"); P.tiroir = ep; S.f[v] = true; } else S.f[v] = !S.f[v]; vibrer("pas"); majPage(); listePC(); break;
    case "filtre": bulleFiltre(b); break;
    case "net": REPERES.forEach(([k]) => { S.f[k] = false; }); FAMILLES_F.forEach(([k]) => { if (k !== "cats") S.f[k] = []; }); majPage(); listePC(); break;
    case "vue": bulleChoix(b, [["cartes", "grid", "Images"], ["lignes", "lignes", "Lignes"], ["table", "table", "Tableau"]].map(([k, i, n]) => ({ k, h: icone(i) + n, on: vuePC() === k })), o => { ecrireLocal("fx-vue-pc", o.k); renderPC(); }); break;
    case "vider-q": S.f.q = ""; renderPC(); $("#q").focus(); break;
    case "ajouter": ajouterPC(); break;
    case "col": P.tcol = P.tcol && P.tcol.k === v ? (P.tcol.s > 0 ? { k: v, s: -1 } : null) : { k: v, s: 1 }; listePC(); break;
    case "val": bulleValeur(b); break;
    case "lot-x": P.choix.clear(); listePC(); break;
    case "lot-menu": lotAuMenu([...P.choix]); break;
    case "lot-cat": bulleChoix(b, catsChoix().map(c => ({ c, h: esc(court(c)) })), o => deposer(o.c, { ids: [...P.choix] })); break;
    case "port": { const id = $("#modal").dataset.recette; changerPortionsFiche(recette(id), +v); const y = $("#modal .pc-corps").scrollTop; ouvrirFiche(id); $("#modal .pc-corps").scrollTop = y; break; }
    case "f-cat": S.fo.v.categorie = S.fo.v.categorie === v ? "" : v; majCats(); break;
    case "f-cat-plus": bulle(b, `<input class="saisie" placeholder="Nouvelle catégorie" aria-label="Nouvelle catégorie"><button class="btn pri" data-ok="1">OK</button>`, x => {
      if (!x.closest("[data-ok]")) return; const n = $("#pc-pop input").value.trim().replace(/\s+/g, " "); fermerPop(); if (n) { S.fo.v.categorie = catsChoix().find(c => norm(c) === norm(n)) || n; majCats(); } }, "ligne"); $("#pc-pop input")?.focus(); break;
    case "f-saison": S.fo.v.saison = norm(S.fo.v.saison) === norm(v) ? "Aucune" : v; $("#f-saison").innerHTML = chipsSaison(); break;
    case "f-section": insererLigne("# Section", 2); break;
    case "f-base": bulleBase(b); break;
    case "f-suite": enregistrer(true); break;
  }
  return true;
}
function touche(e) {
  if (!estPC() || !S.pret) return;
  const a = document.activeElement, tape = a && (a.matches("input, textarea, select") || a.isContentEditable);
  if (e.key === "Escape" && $("#pc-pop")) { fermerPop(); e.stopImmediatePropagation(); return; }
  if (e.key === "Enter" && $("#pc-pop input") && a === $("#pc-pop input")) { e.preventDefault(); $("#pc-pop").clic($("#pc-pop [data-ok]")); return; }
  if (e.key === "Escape" && P.tiroir) { P.tiroir = false; renderPC(); e.stopImmediatePropagation(); return; }
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && $("#modal").dataset.form) { e.preventDefault(); return enregistrer(); }
  if (e.key === "/" && !tape && !$("#modal").innerHTML.includes("role=\"alertdialog\"") && !atelierOuvert()) { e.preventDefault(); $("#q").focus(); $("#q").select(); return; }
  if (a && a.id === "q") {
    if (e.key === "Enter" && !e.isComposing && S.f.q.trim()) {
      e.preventDefault();
      if (formModifie() || testModifie()) return toast("Enregistre ou ferme d’abord la recette");
      const { noms, ings } = resultats(), r = noms[0] || ings[0];
      if (!r) return ajouterPC();
      r.test ? ouvrirTest(r.id) : ouvrirFiche(r.id);
    } else if (e.key === "Escape" && !$("#modal").innerHTML && S.f.q) { e.stopImmediatePropagation(); S.f.q = ""; renderPC(); }
  } else if (e.key === "Escape" && P.choix.size && !$("#modal").innerHTML) { P.choix.clear(); listePC(); }
}
// Bouton Retour : ce qu'il reste à fermer, du dessus vers le dessous. avant = au-dessus des fenêtres
export const ouvertPC = () => estPC() && !!($("#pc-pop") || P.tiroir || P.page);
export function fermerDessusPC(avant) {
  if (!estPC()) return false;
  if (avant) { if ($("#pc-pop")) fermerPop(); else if (P.tiroir) { P.tiroir = false; renderPC(); } else return false; return true; }
  if (P.page) { allerPC("recettes"); return true; }
  return false;
}

export function initPC(lireFormulaire) {
  P.lire = lireFormulaire;
  basculerCadre(); poignee();
  // attributeFilter obligatoire : sinon la classe « lateral » posée par majCadre relancerait l'observateur en boucle
  new MutationObserver(majCadre).observe($("#modal"), { childList: true, attributes: true, attributeFilter: ["data-recette", "data-form", "data-rep", "data-choix", "data-asm", "data-filtres", "data-archive", "data-vc"] });
  matchMedia("(min-width: 1200px)").addEventListener("change", () => { if (S.pret) renderPC(); });
  document.addEventListener("keydown", touche, true);
  document.addEventListener("input", e => {
    if (!estPC()) return;
    if (e.target.id === "q") { const s = e.target.value; if (!surRec()) allerPC("recettes"); S.f.q = s; majPage(); P.choix.clear(); $("#main").scrollTop = 0; listePC(); }
    if (["f-ings-t", "f-et-t", "f-notes"].includes(e.target.id)) majTextes();
    if (e.target.id === "f-nom") majDoublon();
  });
  document.addEventListener("paste", e => {
    if (!estPC() || !e.target || e.target.id !== "q") return;
    const txt = (e.clipboardData && e.clipboardData.getData("text")) || "";
    if (lignes(txt).length < 2) return;
    e.preventDefault();
    if (formModifie() || testModifie()) return toast("Enregistre ou ferme d’abord la recette");
    ouvrirCollee(txt);
  });
  // Glisser une carte sur une catégorie, Luxe ou Menu et courses
  document.addEventListener("dragstart", e => {
    const c = estPC() && e.target.closest && e.target.closest("#liste.pc-l [data-k]"); if (!c) return;
    const id = c.dataset.fiche;
    P.glisse = c.dataset.test ? { test: c.dataset.test } : { ids: P.choix.has(id) ? [...P.choix] : [id] };
    e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "");
    setTimeout(() => P.glisse && document.body.classList.add("glisse"), 0);
  });
  const cible = e => P.glisse && e.target.closest && e.target.closest("[data-dep]");
  const nette = () => document.querySelectorAll(".cib").forEach(x => x.classList.remove("cib"));
  document.addEventListener("dragover", e => { const d = cible(e); nette(); if (d) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; d.classList.add("cib"); } });
  document.addEventListener("drop", e => {
    const d = cible(e), g = P.glisse; if (!d) return;
    e.preventDefault(); P.glisse = null; nette(); document.body.classList.remove("glisse");   // ici aussi : la carte redessinée n'envoie pas dragend
    if ((g.test || d.dataset.dep === "@menu") && (formModifie() || testModifie())) return toast("Enregistre ou ferme d’abord la recette");
    deposer(d.dataset.dep, g);
  });
  document.addEventListener("dragend", () => { P.glisse = null; nette(); document.body.classList.remove("glisse"); });
}
export function changerCadre() { basculerCadre(); }
