/* Écran « Alertes » de l'équipe (élus et agents, après le code) : rédiger, modifier, terminer une alerte.
 * Le site de la commune est la source : chaque alerte est publiée dans sa rubrique « Alerte » (n8n, accès WordPress),
 * puis l'appli des habitants la reprend (alertes.json, 5 minutes au plus) ; si on coche « Diffuser », le texte part tel quel
 * sur Facebook, Instagram et PanneauPocket de la commune (réglés dans la console). Fin automatique à la date choisie. */
import { appel } from "./serveur.js";

const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const NIVEAUX = [["info", "Info"], ["jaune", "Jaune"], ["orange", "Orange"], ["rouge", "Rouge"]];
const LIBELLE = { info: "Info pratique", jaune: "Vigilance jaune", orange: "Vigilance orange", rouge: "Alerte rouge" };
/* Modèles : titre et message proposés quand on choisit un type (modifiables). */
const TYPES = [
  ["inondation", "Inondation", "orange", "Risque d'inondation", "Évitez les berges et les routes inondées. Ne traversez pas une zone inondée, à pied comme en voiture."],
  ["tempete", "Tempête", "orange", "Vents violents attendus", "Rentrez ou attachez les objets qui peuvent s'envoler. Évitez les déplacements et les abords des arbres."],
  ["canicule", "Canicule", "orange", "Canicule : prenez soin de vous", "Buvez régulièrement, restez au frais aux heures chaudes et prenez des nouvelles des personnes âgées ou isolées."],
  ["neige", "Neige, verglas", "jaune", "Neige et verglas sur les routes", "Limitez vos déplacements et équipez votre véhicule. Pensez à dégager le trottoir devant chez vous."],
  ["eau", "Eau potable", "orange", "Coupure d'eau", "Une coupure d'eau est prévue. Faites une réserve d'eau avant la coupure."],
  ["route", "Route fermée", "info", "Route fermée", "La circulation est interdite. Une déviation est mise en place."],
  // Consignes de sécurité civile (réflexes officiels « mise à l'abri ») : à adapter avant de publier.
  ["industriel", "Accident industriel", "rouge", "Accident industriel : mettez-vous à l'abri",
    "Rentrez dans le bâtiment le plus proche et restez-y. Fermez portes et fenêtres, arrêtez ventilation et climatisation.\n\nN'allez pas chercher les enfants à l'école : les enseignants s'occupent d'eux. Ne téléphonez qu'en cas d'urgence, pour laisser les lignes aux secours. Ne fumez pas, pas de flamme.\n\nÉcoutez la radio (ici, ex-France Bleu) et suivez les consignes des autorités. Ne sortez qu'à la fin de l'alerte."],
  ["guerre", "Guerre, bombardement", "rouge", "Alerte : mettez-vous à l'abri immédiatement",
    "Rejoignez sans attendre un abri : sous-sol, ou pièce intérieure sans fenêtre au centre du bâtiment. Éloignez-vous des fenêtres.\n\nRestez à l'abri jusqu'à la fin de l'alerte. N'allez pas chercher les enfants à l'école. Ne téléphonez qu'en cas d'urgence.\n\nSuivez les consignes des autorités (radio, FR-Alert sur votre téléphone, site de la mairie)."],
  ["autre", "Autre", "", "", ""],
];
const p2 = n => String(n).padStart(2, "0");
const pourChamp = d => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()) + "T" + p2(d.getHours()) + ":" + p2(d.getMinutes());
const demain = () => { const d = new Date(Date.now() + 86400000); d.setMinutes(0, 0, 0); return pourChamp(d); };
const finLisible = f => { const m = String(f || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/); if (!m) return "sans date de fin";
  const d = new Date(+m[1], +m[2] - 1, +m[3]); return "jusqu'au " + d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }) + " " + (+m[4]) + " h" + (m[5] !== "00" ? " " + m[5] : ""); };

const CANAUX = [["facebook", "Facebook"], ["instagram", "Instagram"], ["panneaupocket", "PanneauPocket"]];
let CODE = "", FEN = null, ZONE = null, LISTE = [], RESEAUX = false, CONNUE = false, SERVI = false;

export function ouvrir(code, reseaux) {
  CODE = code; RESEAUX = !!reseaux; FEN = document.getElementById("fen-alertes"); ZONE = FEN.querySelector("[data-zone]");
  const avant = document.activeElement;
  const touche = e => { if (e.key === "Escape") fermer(); };
  const fermer = () => { FEN.hidden = true; document.documentElement.classList.remove("modal-ouverte"); document.removeEventListener("keydown", touche); if (avant && avant.focus) avant.focus(); };
  FEN.querySelector("[data-fermer]").onclick = fermer;
  FEN.onclick = e => { if (e.target === FEN) fermer(); };
  document.addEventListener("keydown", touche);
  FEN.hidden = false; document.documentElement.classList.add("modal-ouverte");
  // Affichage immédiat de la dernière liste connue sur cet appareil, puis mise à jour par le serveur
  // (qui renvoie aussi le droit de diffuser sur les réseaux : pas d'appel en plus).
  const memo = lireMemo();
  CONNUE = !!memo; SERVI = false;
  if (memo) { LISTE = memo.alertes || []; if (typeof memo.reseaux === "boolean") RESEAUX = RESEAUX || memo.reseaux; dessiner("", true); }
  else { dessiner("", true); publiques(); }   // première ouverture sur cet appareil : copie publique, servie tout de suite
  liste();
}

/* Première ouverture : alertes.json (la copie publiée pour les habitants, sur le même site que l'appli) s'affiche
 * en attendant le serveur. Elle peut avoir jusqu'à 5 minutes de retard : Modifier et Terminer restent grisés
 * jusqu'à la réponse du serveur, qui la remplace. « + Nouvelle alerte » est utilisable tout de suite. */
async function publiques() {
  let j = null;
  try { j = await fetch("alertes.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null); } catch { j = null; }
  if (!j || !Array.isArray(j.alertes) || SERVI || FEN.querySelector("form.al-form")) return;   // serveur déjà arrivé, ou formulaire ouvert
  LISTE = j.alertes.filter(a => a && a.titre && LIBELLE[a.niveau]).map(a => ({ id: a.id, titre: a.titre, niveau: a.niveau, fin: a.fin || "", lien: a.lien, date: a.date, copie: true }));
  CONNUE = true; dessiner("", true);
}

const CLE_MEMO = () => "pav-alertes-equipe-" + location.hostname;
const lireMemo = () => { try { return JSON.parse(localStorage.getItem(CLE_MEMO()) || "null"); } catch { return null; } };
const ecrireMemo = v => { try { localStorage.setItem(CLE_MEMO(), JSON.stringify(v)); } catch {} };

async function liste(message) {
  const deja = !!ZONE.querySelector("[data-nouvelle]");
  if (!deja) ZONE.innerHTML = `<p class="petit al-aide">Lecture des alertes du site…</p>`;
  else { const m = ZONE.querySelector("[data-maj]"); if (m) m.hidden = false; }
  let r;
  try { r = await appel("alertes_liste", { code: CODE }); }
  catch (e) { if (deja) { const m = ZONE.querySelector("[data-maj]"); if (m) { m.hidden = false; m.textContent = e.message; } } else ZONE.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p>`; return; }
  LISTE = r.alertes || []; SERVI = CONNUE = true;
  if (typeof r.reseaux === "boolean") RESEAUX = r.reseaux;
  ecrireMemo({ alertes: LISTE, reseaux: RESEAUX });
  if (FEN.querySelector("form.al-form")) return;   // formulaire ouvert pendant la mise à jour : on ne l'écrase pas
  dessiner(message, false);
}

function dessiner(message, enAttente) {
  ZONE.innerHTML = (message ? `<p class="al-msg ok" role="status">${esc(message)}</p>` : "")
    + `<p class="petit al-aide" data-maj ${enAttente ? "" : "hidden"}>Mise à jour depuis le site…</p>`
    + `<button type="button" class="al-nouvelle" data-nouvelle>+ Nouvelle alerte</button>`
    + `<h3 class="al-rub">En cours sur le site et dans l'appli</h3>`
    + (LISTE.length ? LISTE.map(a => `<div class="al-carte"><span class="al-badge niv-${esc(a.niveau)}">${esc(LIBELLE[a.niveau] || "")}</span>`
      + `<b>${esc(a.titre)}</b><span class="petit">${a.copie && !a.fin ? "" : esc(finLisible(a.fin))}${a.diffusion ? " · réseaux : " + esc(a.diffusion) : ""}</span>`
      + `<div class="al-actions"><button type="button" data-modifier="${a.id}"${enAttente ? " disabled" : ""}>Modifier</button><button type="button" data-terminer="${a.id}"${enAttente ? " disabled" : ""}>Terminer</button></div></div>`).join("")
      : `<p class="petit al-aide">${enAttente && !CONNUE ? "" : "Aucune alerte en cours."}</p>`)
    + `<p class="petit al-aide">Une alerte publiée ici va dans la rubrique « Alerte » du site, puis dans l'appli des habitants (5 minutes au plus). Elle disparaît d'elle-même à sa date de fin.</p>`;
  ZONE.querySelector("[data-nouvelle]").onclick = () => formulaire();
  ZONE.querySelectorAll("[data-modifier]").forEach(b => b.onclick = () => formulaire(LISTE.find(a => String(a.id) === b.dataset.modifier)));
  ZONE.querySelectorAll("[data-terminer]").forEach(b => b.onclick = async () => {
    if (b.dataset.sur !== "1") { b.dataset.sur = "1"; b.textContent = "Confirmer la fin"; b.classList.add("danger"); return; }
    b.disabled = true; b.textContent = "Fin en cours…";
    try { const r = await appel("alerte_terminer", { code: CODE, id: +b.dataset.terminer }); liste(r.message); }
    catch (e) { b.disabled = false; b.dataset.sur = ""; b.classList.remove("danger"); b.textContent = "Terminer"; alerteMsg(e.message); }
  });
  ZONE.scrollTop = 0;
}
const alerteMsg = t => { const p = document.createElement("p"); p.className = "al-msg ko"; p.textContent = t; ZONE.prepend(p); ZONE.scrollTop = 0; };

function formulaire(a) {
  const ed = a || { niveau: "", titre: "", message: "", fin: demain() };
  ZONE.innerHTML = `<form class="al-form" novalidate>
    <button type="button" class="lien-clair" data-retour>‹ Retour aux alertes</button>
    <h3 class="al-rub">${a ? "Modifier l'alerte" : "Nouvelle alerte"}</h3>
    ${a ? "" : `<fieldset><legend>Type</legend><div class="al-puces">${TYPES.map(t => `<button type="button" data-type="${t[0]}">${t[1]}</button>`).join("")}</div></fieldset>`}
    <fieldset><legend>Niveau</legend><div class="al-niveaux">${NIVEAUX.map(n => `<button type="button" class="niv-${n[0]}" data-niveau="${n[0]}" aria-pressed="${ed.niveau === n[0]}">${n[1]}</button>`).join("")}</div></fieldset>
    <label>Titre (court)<input name="titre" maxlength="140" required value="${esc(ed.titre)}"></label>
    <label>Message et consignes pour les habitants<textarea name="message" rows="5" maxlength="3000" required>${esc(ed.message)}</textarea></label>
    <label>Fin automatique<input type="datetime-local" name="fin" value="${esc(ed.fin)}"></label>
    ${a || !RESEAUX ? "" : `<fieldset class="al-canaux"><legend>Publier aussi MAINTENANT sur les réseaux de la commune</legend>
      ${CANAUX.map(c => `<label class="al-coche"><input type="checkbox" name="canal" value="${c[0]}" checked> ${c[1]}</label>`).join("")}
      <p class="petit">Sans validation par mail, texte tel quel. Décochez un réseau pour ne pas y publier. Les alertes ne passent jamais par le circuit habituel des actualités : pas de double publication, et ce circuit continue normalement pour les autres articles.</p></fieldset>`}
    <div class="al-apercu" data-apercu></div>
    <p class="al-msg ko" data-erreur hidden></p>
    <button type="submit" class="al-publier"></button>
  </form>`;
  const f = ZONE.querySelector("form"); let niveau = ed.niveau;
  const apercu = () => {
    const t = f.titre.value.trim(), m = f.message.value.trim();
    f.querySelector("[data-apercu]").innerHTML = niveau && t ? `<span class="petit">Aperçu pour les habitants</span><div class="alerte niv-${niveau}"><span class="al-txt"><small>${LIBELLE[niveau]}</small><b>${esc(t)}</b>${m ? `<span>${esc(m)}</span>` : ""}</span></div>` : "";
  };
  const choisirNiveau = n => { niveau = n; f.querySelectorAll("[data-niveau]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.niveau === n))); apercu(); };
  f.querySelectorAll("[data-niveau]").forEach(b => b.onclick = () => choisirNiveau(b.dataset.niveau));
  f.querySelectorAll("[data-type]").forEach(b => b.onclick = () => {
    const t = TYPES.find(x => x[0] === b.dataset.type);
    f.querySelectorAll("[data-type]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    if (t[3]) { f.titre.value = t[3]; f.message.value = t[4]; } if (t[2]) choisirNiveau(t[2]); apercu();
  });
  f.titre.oninput = f.message.oninput = apercu;
  // Bouton Publier : liste les canaux où l'alerte part tout de suite.
  const canauxCoches = () => [...f.querySelectorAll("[name=canal]:checked")].map(x => x.value);
  const libelle = () => a ? "Enregistrer les changements"
    : "Publier : site, appli" + canauxCoches().map(v => ", " + CANAUX.find(c => c[0] === v)[1]).join("");
  const majBouton = () => { f.querySelector("[type=submit]").textContent = libelle(); };
  f.querySelectorAll("[name=canal]").forEach(x => x.onchange = majBouton); majBouton();
  f.querySelector("[data-retour]").onclick = () => dessiner("", false);
  f.onsubmit = async e => {
    e.preventDefault();
    const err = f.querySelector("[data-erreur]"), btn = f.querySelector("[type=submit]");
    const d = { code: CODE, titre: f.titre.value.trim(), message: f.message.value.trim(), niveau, fin: f.fin.value, diffuser: canauxCoches() };
    if (a) d.id = a.id;
    const manque = !niveau ? "Choisissez un niveau." : d.titre.length < 4 ? "Donnez un titre à l'alerte." : !d.message ? "Écrivez le message pour les habitants." : "";
    if (manque) { err.hidden = false; err.textContent = manque; return; }
    btn.disabled = true; btn.textContent = "Publication…"; err.hidden = true;
    try { const r = await appel("alerte_publier", d); liste(r.message); }
    catch (x) { btn.disabled = false; btn.textContent = libelle(); err.hidden = false; err.textContent = x.message; }
  };
  apercu(); ZONE.scrollTop = 0; f.titre.focus();
}
