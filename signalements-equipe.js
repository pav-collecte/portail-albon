/* « Signalements » de l'équipe (élus et agents, après le code) : la liste, la carte, la fiche à un appui.
 * Un même problème signalé par plusieurs habitants (même catégorie, moins de 50 m) = un seul signalement dont le compteur
 * monte : priorité haute puis urgente aux seuils réglés dans la console (3 et 5 par défaut), nouvel e-mail à chaque seuil.
 * Chaque changement d'état prévient l'habitant (dans son appli, et par e-mail s'il l'a demandé).
 * Carte réservée à l'équipe (décision de sixtine du 14/12) : rond rouge qui clignote = urgent, triangle orange = priorité haute,
 * rond bleu = normal ; contour pointillé = pris en charge ; coche verte = réglé (si on affiche les clos). */
import { appelSignal, vignettesAuFil } from "./serveur.js";
import { jaugePhoto, jaugeCarte } from "./jauge.js";

const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ETATS = { recu: "Nouveau", encours: "Pris en charge", regle: "Réglé", transmis: "Transmis", refuse: "Clos" };
const PRIO = { urgente: 3, haute: 2, normale: 1 };
const MOTS = {
  encours: "Merci pour votre signalement : nos services s'en occupent.",
  regle: "C'est réglé. Merci de nous l'avoir signalé !",
  transmis: "Ce point ne dépend pas de la mairie : nous l'avons transmis au service compétent.",
  refuse: "Après vérification, nous n'avons pas pu donner suite. Merci quand même.",
};
const TRANSMIS = ["Département", "Intercommunalité", "Syndicat d'énergie (éclairage)", "Syndicat des eaux"];
let MENAGE = false, CODE = "", FEN = null, ZONE = null, LISTE = [], VUE = "atraiter", CARTE = null, CLOS = false;
/* Croix (27/12, LAURENT) : dans une fiche ou dans le ménage, elle ferme ce seul écran et ramène à la liste ; sur la liste, elle ferme la fenêtre.
 * RETOUR = ce qu'il faut faire pour revenir (null sur la liste) ; DEFIL = hauteur où l'on était dans la liste. */
let RETOUR = null, DEFIL = 0, MINI = null;
function ecran(retour, nom) {
  RETOUR = retour; if (MINI) { MINI.remove(); MINI = null; }
  FEN.querySelector("[data-fermer]").setAttribute("aria-label", nom || "Fermer");
}
const versListe = () => { const y = DEFIL; dessiner(); ZONE.scrollTop = y; };

const quand = s => { const d = new Date(s); if (isNaN(d)) return ""; const m = Math.round((Date.now() - d) / 60000);
  return m < 60 ? "il y a " + Math.max(1, m) + " min" : m < 1440 ? "il y a " + Math.round(m / 60) + " h" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }); };
const agent = s => s.source === "agent";
const ordre = (a, b) => agent(b) - agent(a) || (PRIO[b.priorite] || 1) - (PRIO[a.priorite] || 1) || (b.compteur || 1) - (a.compteur || 1) || String(b.date).localeCompare(String(a.date));
const ouverts = () => LISTE.filter(s => s.etat === "recu" || s.etat === "encours").sort(ordre);
const clos = () => LISTE.filter(s => !(s.etat === "recu" || s.etat === "encours")).sort((a, b) => String(b.maj || b.date).localeCompare(String(a.maj || a.date)));
const badge = s => agent(s) ? `<span class="sg-prio agent">🛠️ Agent mairie · urgent</span>${s.compteur > 1 ? ` <span class="sg-prio">×${s.compteur}</span>` : ""}` : badge0(s);
const badge0 = s => s.priorite === "urgente" ? `<span class="sg-prio urgente">Urgent · ${s.compteur} habitants</span>` : s.priorite === "haute" ? `<span class="sg-prio haute">Priorité haute · ${s.compteur} habitant${s.compteur > 1 ? "s" : ""}</span>` : (s.compteur > 1 ? `<span class="sg-prio">×${s.compteur}</span>` : "");

export function ouvrir(code, id) {
  CODE = code; FEN = document.getElementById("fen-signalements"); ZONE = FEN.querySelector("[data-zone]"); vignettesAuFil(ZONE, k => k.startsWith("apres:") ? appelSignal("vignette", { code: CODE, quoi: "apres", id: k.slice(6) }) : appelSignal("vignette", { code: CODE, id: k.slice(4) }));
  const avant = document.activeElement;
  const croix = () => RETOUR ? RETOUR() : fermer();
  const touche = e => { if (e.key === "Escape") croix(); };
  const fermer = () => { ecran(null); FEN.hidden = true; document.documentElement.classList.remove("modal-ouverte"); document.removeEventListener("keydown", touche); if (avant && avant.focus) avant.focus(); dispatchEvent(new Event("pav-signalements")); };
  FEN.querySelector("[data-fermer]").onclick = croix;
  FEN.onclick = e => { if (e.target === FEN) croix(); };
  document.addEventListener("keydown", touche);
  FEN.hidden = false; document.documentElement.classList.add("modal-ouverte");
  ecran(null); DEFIL = 0;
  charger(id);
}

async function charger(id, message) {
  if (!LISTE.length) ZONE.innerHTML = `<p class="petit al-aide">Lecture des signalements…</p>`;
  try { const r = await appelSignal("signalements_liste", { code: CODE }); LISTE = r.signalements || []; REFS = r.referents || []; MENAGE = r.menage === true; }
  catch (e) { ecran(null); ZONE.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p>`; return; }
  const s = id && LISTE.find(x => x.id === String(id));
  if (MENAGE_DIRECT) { MENAGE_DIRECT = false; if (MENAGE) return menage(); }
  if (s) fiche(s); else dessiner(message);
}

function onglets() {
  const n = ouverts().length;
  return `<div class="bascule sg-onglets" role="group" aria-label="Affichage">`
    + [["atraiter", "À traiter" + (n ? " " + n : "")], ["carte", "Carte"], ["clos", "Clos"]].map(([k, t]) => `<button type="button" data-vue="${k}" aria-pressed="${VUE === k}">${t}</button>`).join("") + `</div>`;
}
function ligne(s) {
  return `<button type="button" class="sg-ligne sg-bouton" data-id="${esc(s.id)}"><div class="sg-photos"><img alt="" src="${esc(s.vignette || "")}"${s.vig ? ` data-vig="sig:${esc(s.id)}"` : ""}></div>`
    + `<div class="sg-txt"><b>${esc(s.nom || s.categorie)}</b> ${badge(s)}<span class="petit">${esc(s.adresse || "")} · ${esc(quand(s.date))}</span>`
    + (s.commentaire ? `<span class="sg-mot">« ${esc(s.commentaire)} »</span>` : "") + `</div><span class="sg-etat et-${esc(s.etat)}">${esc(ETATS[s.etat] || "")}</span></button>`;
}
function dessiner(message) {
  ecran(null);
  ZONE.innerHTML = (message ? `<p class="al-msg ok" role="status">${esc(message)}</p>` : "") + demandesRef() + onglets() + `<div data-vue-corps></div>`;
  brancherRef();
  ZONE.querySelectorAll("[data-vue]").forEach(b => b.onclick = () => { VUE = b.dataset.vue; DEFIL = 0; dessiner(); });
  const c = ZONE.querySelector("[data-vue-corps]");
  if (VUE === "carte") return carte(c);
  const l = VUE === "clos" ? clos() : ouverts();
  c.innerHTML = l.length ? l.map(ligne).join("") : `<p class="petit al-aide">${VUE === "clos" ? "Aucun signalement clos." : "Rien à traiter pour le moment."}</p>`;
  c.querySelectorAll("[data-id]").forEach(b => b.onclick = () => { DEFIL = ZONE.scrollTop; fiche(LISTE.find(x => x.id === b.dataset.id)); });
  if (MENAGE) { const m = document.createElement("p"); m.className = "sg-menage-lien"; m.innerHTML = `<button type="button" class="lien-clair" data-menage>🧹 Ménage des essais : supprimer des signalements</button>`;
    ZONE.appendChild(m); m.querySelector("[data-menage]").onclick = () => menage(); }
}

/* ── 🧹 Ménage des essais (21/12, sixtine : « même logique que la salle des fêtes ») : administrateur de la commune seulement.
 * Signalements créés depuis une date (annulés compris), rien n'est coché d'office, filtre, Tout cocher / Tout décocher,
 * récapitulatif puis confirmation. Supprimés vraiment de la base ; photos à la corbeille du Drive (30 jours). ── */
export function ouvrirMenage(code) { MENAGE_DIRECT = true; ouvrir(code); }
let MENAGE_DIRECT = false;
function menage() {
  ecran(() => charger(), "Fermer le ménage et revenir aux signalements");
  const iso = d => new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const court = s => { const d = new Date(s); return isNaN(d) ? "" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); };
  const ET = Object.assign({ annule: "Annulé par l'habitant" }, ETATS);
  const SRC = { agent: "🛠️ agent", referent: "★ référent", habitant: "habitant" };
  let depuis = iso(new Date(Date.now() - 30 * 864e5)), liste = null, avant = 0, coche = new Set(), filtre = "", confirmer = false, msg = "", cl = "", attente = false;
  const vus = () => (liste || []).filter(x => !filtre || JSON.stringify(x).toLowerCase().includes(filtre));
  const nbF = () => (liste || []).filter(x => coche.has(x.id)).reduce((t, x) => t + (x.fichiers || 0), 0);
  const dessinerM = () => {
    const l = vus(), n = coche.size, f = nbF();
    ZONE.innerHTML = `<button type="button" class="lien-clair sg-lien" data-retour>‹ Retour aux signalements</button><h3 class="eq-h">🧹 Ménage des essais</h3>`
      + `<p class="al-msg ${cl}" aria-live="polite"${msg ? "" : " hidden"}>${msg}</p>`
      + `<p class="petit al-aide">Supprimer d'un coup les signalements faits pour essayer l'appli. Choisissez une date : sont proposés les signalements <b>créés depuis</b> ce jour (annulés compris). <b>Rien n'est coché</b> : cochez ceux à supprimer. Les photos partent à la <b>corbeille du Drive</b> (récupérables 30 jours) ; les signalements, eux, sont supprimés définitivement.</p>`
      + `<div class="sg-men-b"><label>Créés depuis le <input type="date" data-depuis value="${esc(depuis)}"></label><button type="button" class="eq-btn" data-voir>Afficher</button></div>`
      + (liste === null ? `<p class="petit al-aide">${attente ? "Lecture…" : "Choisissez la date, puis « Afficher »."}</p>`
        : !liste.length ? `<p class="petit al-aide">Aucun signalement créé depuis cette date.${avant ? ` ${avant} plus ancien${avant > 1 ? "s" : ""} : choisissez une date plus ancienne.` : ""}</p>`
        : `<div class="sg-men-b"><input type="search" data-filtre placeholder="Filtrer (catégorie, adresse, mot…)" value="${esc(filtre)}" aria-label="Filtrer la liste">`
          + `<button type="button" class="eq-btn" data-tout>Tout cocher</button><button type="button" class="eq-btn" data-rien>Tout décocher</button></div>`
          + `<p class="petit">${liste.length} signalement${liste.length > 1 ? "s" : ""} depuis le ${esc(new Date(depuis + "T12:00:00").toLocaleDateString("fr-FR"))}${filtre ? ` · ${l.length} affiché${l.length > 1 ? "s" : ""}` : ""}${avant ? ` · ${avant} plus ancien${avant > 1 ? "s" : ""} non proposé${avant > 1 ? "s" : ""}` : ""}.</p>`
          + `<div class="sg-men-liste">${l.map(x => `<label class="sg-men-l"><input type="checkbox" data-c="${esc(x.id)}"${coche.has(x.id) ? " checked" : ""}><span><b>${esc(x.nom)}</b> · n° ${esc(x.id)}${x.adresse ? " — " + esc(x.adresse) : ""}`
            + `<small>${esc(court(x.date))} · ${esc(ET[x.etat] || x.etat || "")} · ${esc(SRC[x.source] || "")}${x.fichiers ? ` · 📷 ${x.fichiers}` : ""}${x.commentaire ? ` · « ${esc(String(x.commentaire).slice(0, 60))} »` : ""}</small></span></label>`).join("")}</div>`)
      + (confirmer ? `<p class="al-msg ko"><b>Confirmer la suppression ?</b><br>${n} signalement${n > 1 ? "s" : ""}${f ? ` et ${f} photo${f > 1 ? "s" : ""}` : ""} : suppression définitive (les photos restent 30 jours dans la corbeille du Drive).</p>` : "")
      + (liste && liste.length ? `<div class="sg-men-b"><button type="button" class="eq-btn" data-annuler${confirmer ? "" : " hidden"}>Annuler</button><button type="button" class="eq-btn ${confirmer ? "sg-men-dang" : "eq-plein"}" data-sup${n ? "" : " disabled"}>${confirmer ? "Oui, supprimer définitivement" : `🧹 Supprimer la sélection (${n})`}</button></div>` : "");
    const q = k => ZONE.querySelector(k);
    q("[data-retour]").onclick = () => charger();
    q("[data-depuis]").onchange = e => { depuis = e.target.value || depuis; };
    q("[data-voir]").onclick = lire;
    const fi = q("[data-filtre]"); if (fi) fi.oninput = e => { filtre = e.target.value.trim().toLowerCase(); const p = e.target.selectionStart; dessinerM(); const z = q("[data-filtre]"); z.focus(); try { z.setSelectionRange(p, p); } catch {} };
    ZONE.querySelectorAll("[data-c]").forEach(c => c.onchange = () => { c.checked ? coche.add(c.dataset.c) : coche.delete(c.dataset.c); confirmer = false; msg = ""; dessinerM(); });
    const t = q("[data-tout]"); if (t) t.onclick = () => { vus().forEach(x => coche.add(x.id)); confirmer = false; dessinerM(); };
    const r = q("[data-rien]"); if (r) r.onclick = () => { coche.clear(); confirmer = false; dessinerM(); };
    const a = q("[data-annuler]"); if (a) a.onclick = () => { confirmer = false; dessinerM(); };
    const s = q("[data-sup]"); if (s) s.onclick = supprimer;
  };
  async function lire() {
    attente = true; liste = null; coche.clear(); confirmer = false; msg = ""; dessinerM();
    try { const r = await appelSignal("signalements_menage", { code: CODE, depuis }); liste = r.signalements || []; avant = r.avant || 0; }
    catch (e) { msg = esc(e.message); cl = "ko"; }
    attente = false; dessinerM();
  }
  async function supprimer() {
    if (!confirmer) { confirmer = true; msg = ""; dessinerM(); return; }
    const b = ZONE.querySelector("[data-sup]"); b.disabled = true; b.textContent = "Suppression…";
    try { const r = await appelSignal("signalements_menage", { code: CODE, etape: "supprimer", ids: [...coche] }); const m = "✅ " + (r.message || "Supprimé."); await lire(); msg = esc(m); cl = "ok"; dessinerM(); dispatchEvent(new Event("pav-signalements")); }
    catch (e) { confirmer = false; msg = esc(e.message); cl = "ko"; dessinerM(); }
  }
  dessinerM();
}

/* ── Demandes de référent de quartier (15/12) : un habitant propose son aide ; accepter lui envoie son accès par e-mail
 * (« Prendre photo poubelles » pour la météo des points de tri + « Mon quartier ») ; refuser efface son prénom et son e-mail. ── */
let REFS = [];
function demandesRef() {
  if (!REFS.length) return "";
  return `<div class="sg-demandes"><b>🙋 ${REFS.length > 1 ? REFS.length + " habitants veulent" : "Un habitant veut"} devenir référent${REFS.length > 1 ? "s" : ""} de quartier</b>`
    + REFS.map(x => `<div class="sg-demande" data-ref="${esc(x.code)}"><div><b>${esc(x.nom)}</b> <span class="petit">${esc(x.email)}</span><br><span class="petit">${x.adresse ? "Près de " + esc(x.adresse) + " · " : ""}${esc(quand(x.date))}</span></div>`
      + `<div class="sg-demande-btn"><button type="button" class="second" data-refuser>Refuser</button><button type="button" class="al-publier" data-accepter>Accepter</button></div><p class="petit" data-rmsg></p></div>`).join("")
    + `<p class="petit al-aide">Accepter lui ouvre son accès dans l'appli de son téléphone (🔔) : photos des poubelles (météo, podium) et incidents de son quartier.</p></div>`;
}
function brancherRef() {
  ZONE.querySelectorAll("[data-ref]").forEach(d => {
    const go = async (decision, bt) => {
      const msg = d.querySelector("[data-rmsg]");
      if (decision === "refuser" && bt.dataset.sur !== "1") { bt.dataset.sur = "1"; bt.textContent = "Confirmer le refus"; return; }
      d.querySelectorAll("button").forEach(b => b.disabled = true); msg.textContent = "…";
      try { const r = await appelSignal("referent_decider", { code: CODE, ref: d.dataset.ref, decision }); dispatchEvent(new Event("pav-signalements")); await charger(null, r.message); }
      catch (e) { msg.textContent = e.message; d.querySelectorAll("button").forEach(b => b.disabled = false); }
    };
    d.querySelector("[data-accepter]").onclick = e => go("accepter", e.currentTarget);
    d.querySelector("[data-refuser]").onclick = e => go("refuser", e.currentTarget);
  });
}

/* Accès du référent : aussi à transmettre de la main à la main (SMS, message) si l'e-mail n'arrive pas. */
/* ── Carte (Leaflet, chargé à la demande) ── */
const charge = (src, css) => new Promise((ok, ko) => {
  if (css) { if (!document.querySelector(`link[href="${src}"]`)) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = src; document.head.appendChild(l); } return ok(); }
  if (window.L) return ok(); const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => ko(new Error("Carte indisponible (réseau).")); document.head.appendChild(s);
});
const symbole = s => {
  const ferme = !(s.etat === "recu" || s.etat === "encours");
  const forme = ferme ? "sg-m-regle" : s.priorite === "urgente" ? "sg-m-urgent" : s.priorite === "haute" ? "sg-m-haute" : "sg-m-normal";
  return window.L.divIcon({ className: "", html: `<span class="sg-m ${forme}${s.etat === "encours" ? " sg-m-encours" : ""}"></span>`, iconSize: [26, 26], iconAnchor: [13, 13] });
};
/* Clavier de Leaflet seulement avec une souris : au doigt, le premier appui donnait le focus à la carte, l'écran sautait
 * et l'appui sur un signalement tombait à côté (vu le 27/12). */
const souris = () => matchMedia("(pointer: fine)").matches;
async function carte(c) {
  c.innerHTML = `<div class="sg-carte" data-carte></div>
    <div class="sg-legende petit"><span><i class="sg-m sg-m-urgent"></i>Urgent</span><span><i class="sg-m sg-m-haute"></i>Priorité haute</span><span><i class="sg-m sg-m-normal"></i>Normal</span><span><i class="sg-m sg-m-normal sg-m-encours"></i>Pris en charge</span><span><i class="sg-m sg-m-regle"></i>Réglé</span></div>
    <label class="sg-coche petit"><input type="checkbox" data-clos ${CLOS ? "checked" : ""}> Afficher aussi les signalements clos (pour voir où reviennent les problèmes)</label>`;
  c.querySelector("[data-clos]").onchange = e => { CLOS = e.target.checked; dessiner(); };
  const boite = c.querySelector("[data-carte]"), jauge = jaugeCarte(boite);
  try { await charge("leaflet.css", true); await charge("leaflet.js"); } catch (e) { jauge.retirer(); boite.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p>`; return; }
  if (!boite.isConnected) return jauge.retirer();   // écran quitté pendant le chargement
  const L = window.L, pts = (CLOS ? LISTE : ouverts()).filter(s => isFinite(s.lat) && isFinite(s.lon) && s.lat);
  if (CARTE) { CARTE.remove(); CARTE = null; }
  CARTE = L.map(boite, { zoomControl: true, attributionControl: true, keyboard: souris() });
  const fond = jauge.suivre(L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }));
  pts.forEach(s => L.marker([s.lat, s.lon], { icon: symbole(s), title: s.nom, zIndexOffset: (PRIO[s.priorite] || 1) * 100 }).addTo(CARTE).on("click", () => { DEFIL = ZONE.scrollTop; fiche(s); }));
  if (pts.length) CARTE.fitBounds(L.latLngBounds(pts.map(s => [s.lat, s.lon])).pad(.2), { maxZoom: 17 });
  else CARTE.setView([45.0, 4.85], 13);
  fond.addTo(CARTE);   // après le cadrage : seuls les morceaux utiles sont demandés
  setTimeout(() => CARTE && CARTE.invalidateSize(), 50);
}

/* Photo en grand : la vignette tout de suite si on l'a, une jauge par-dessus, puis la photo (27/12). */
function grandePhoto(s, sel, apres) {
  const im = ZONE.querySelector(sel); if (!im) return;
  jaugePhoto(im.parentElement, () => appelSignal("signalement_photo", Object.assign({ code: CODE, id: s.id }, apres ? { apres: true } : {})),
    photo => { im.dataset.grande = "1"; im.src = photo; });
}

/* Carte du lieu dans la fiche (27/12, LAURENT : « attention à ne pas gêner le scroll ») : au doigt, elle ne se déplace pas,
 * la fiche défile normalement par-dessus ; zoom à deux doigts ou avec + et −, centré sur le signalement. À la souris, elle se déplace. */
const situe = s => isFinite(s.lat) && isFinite(s.lon) && !!s.lat;
const carteFiche = s => situe(s) ? `<div class="sg-carte mini" data-mini role="group" aria-label="Carte du lieu"></div>` : "";
async function miniCarte(s) {
  const boite = ZONE.querySelector("[data-mini]"); if (!boite) return;
  const jauge = jaugeCarte(boite);
  try { await charge("leaflet.css", true); await charge("leaflet.js"); } catch (e) { jauge.retirer(); boite.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p>`; return; }
  if (!boite.isConnected) return jauge.retirer();   // fiche fermée pendant le chargement
  const L = window.L;
  MINI = L.map(boite, { dragging: souris(), keyboard: souris(), touchZoom: "center", scrollWheelZoom: false, doubleClickZoom: "center" }).setView([s.lat, s.lon], 17);
  jauge.suivre(L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" })).addTo(MINI);
  L.marker([s.lat, s.lon], { icon: symbole(s), interactive: false }).addTo(MINI);
}

/* ── Fiche : un appui change l'état et prévient l'habitant ── */
/* Délai de traitement (16/12, sixtine) : du signalement à la clôture. */
const delai = (a, b) => { const m = Math.round((new Date(b) - new Date(a)) / 60000); if (!isFinite(m) || m < 0) return "";
  return m < 60 ? Math.max(1, m) + " min" : m < 1440 ? Math.round(m / 60) + " h" : (m / 1440 < 2 ? "1 jour" : Math.round(m / 1440) + " jours"); };
const CLOS_ETATS = ["regle", "transmis", "refuse"];
const date = s => { const d = new Date(s); return isNaN(d) ? "" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + " à " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); };

/* Fiche d'un signalement traité (16/12, sixtine) : lecture seule. Photo avant / photo de résolution, délai de traitement,
 * qui et le mot laissé à l'habitant. Plus de boutons d'action (ni d'appareil photo) ; « Rouvrir » discret si clos par erreur. */
function ficheClose(s) {
  ecran(versListe, "Fermer la fiche et revenir à la liste");
  const d = delai(s.date, s.maj), regle = s.etat === "regle";
  ZONE.innerHTML = `<button type="button" class="lien-clair sg-lien" data-retour>‹ Retour</button>
    <div class="sg-avant-apres${regle && (s.vignette_apres || s.vig_apres) ? "" : " seule"}">
      <figure><img data-photo alt="Photo du signalement" src="${esc(s.vignette || "")}"${s.vig ? ` data-vig="sig:${esc(s.id)}"` : ""}><figcaption>Signalé</figcaption></figure>
      ${regle && (s.vignette_apres || s.vig_apres) ? `<figure><img data-photo-apres alt="Photo après intervention" src="${esc(s.vignette_apres || "")}"${s.vig_apres ? ` data-vig="apres:${esc(s.id)}"` : ""}><figcaption>✓ Réglé</figcaption></figure>` : ""}
    </div>
    <div class="sg-fiche-info"><b>${esc(s.nom || s.categorie)} · n° ${esc(s.id)}</b>
      <span class="petit">${esc(s.adresse || "Lieu non précisé")}</span>
      ${s.commentaire ? `<span class="sg-mot">« ${esc(s.commentaire)} »</span>` : ""}</div>
    ${carteFiche(s)}
    <div class="sg-bilan et-${esc(s.etat)}">
      <div><span class="petit">État</span><b>${esc(ETATS[s.etat] || "")}${s.transmis ? " à " + esc(s.transmis) : ""}</b></div>
      ${d ? `<div><span class="petit">Délai de traitement</span><b>${esc(d)}</b></div>` : ""}
      <div><span class="petit">Signalé le</span><b>${esc(date(s.date))}</b></div>
      <div><span class="petit">Clos le</span><b>${esc(date(s.maj))}${s.par ? " · " + esc(s.par) : ""}</b></div>
    </div>
    ${s.message ? `<p class="sg-mot">Mot laissé à l'habitant : « ${esc(s.message)} »</p>` : ""}
    <p class="sg-effacer"><button type="button" class="lien-clair sg-lien" data-rouvrir>Rouvrir ce signalement</button></p>
    <p class="al-msg ko" data-erreur hidden></p>`;
  ZONE.querySelector("[data-retour]").onclick = versListe;
  grandePhoto(s, "[data-photo]");
  miniCarte(s);
  if (regle && (s.vignette_apres || s.vig_apres)) grandePhoto(s, "[data-photo-apres]", true);
  const ro = ZONE.querySelector("[data-rouvrir]"), err = ZONE.querySelector("[data-erreur]");
  ro.onclick = async () => {
    if (ro.dataset.sur !== "1") { ro.dataset.sur = "1"; ro.textContent = "Confirmer : remettre « Pris en charge »"; return; }
    ro.disabled = true; ro.textContent = "Envoi…";
    try { const r = await appelSignal("signalement_maj", { code: CODE, id: s.id, etat: "encours", message: "Nous reprenons votre signalement." }); dispatchEvent(new Event("pav-signalements")); charger(null, r.message || "Signalement rouvert."); }
    catch (e) { err.hidden = false; err.textContent = e.message; ro.disabled = false; ro.textContent = "Rouvrir ce signalement"; }
  };
  ZONE.scrollTop = 0;
}

function fiche(s) {
  if (!s) return dessiner();
  if (CLOS_ETATS.includes(s.etat)) return ficheClose(s);
  ecran(versListe, "Fermer la fiche et revenir à la liste");
  const iti = isFinite(s.lat) && s.lat ? `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}` : "";
  ZONE.innerHTML = `<button type="button" class="lien-clair sg-lien" data-retour>‹ Retour</button>
    <div class="sg-fiche-photo"><img data-photo alt="Photo du signalement" src="${esc(s.vignette || "")}"${s.vig ? ` data-vig="sig:${esc(s.id)}"` : ""}></div>
    <div class="sg-fiche-info"><b>${esc(s.nom || s.categorie)} · n° ${esc(s.id)}</b> ${badge(s)}
      <span class="petit">${esc(s.adresse || "Lieu non précisé")}${s.precision ? " · précision " + esc(s.precision) + " m" : ""} · ${esc(quand(s.date))}${iti ? ` · <a data-iti href="${esc(iti)}" target="_blank" rel="noopener">Itinéraire</a>` : ""}</span>
      ${s.commentaire ? `<span class="sg-mot">« ${esc(s.commentaire)} »</span>` : ""}
      <span class="petit">État : <b>${esc(ETATS[s.etat] || "")}</b>${s.par ? " · " + esc(s.par) : ""}${s.transmis ? " · à " + esc(s.transmis) : ""}${s.email ? " · l'habitant sera prévenu par e-mail" : ""}</span></div>
    ${carteFiche(s)}
    <label class="petit">Mot pour l'habitant (modifiable)<textarea data-mot rows="2" maxlength="400"></textarea></label>
    <div class="sg-actions">
      <button type="button" class="sg-a encours" data-etat="encours">Pris en charge</button>
      <button type="button" class="sg-a regle" data-etat="regle">Réglé + photo après</button>
      <button type="button" class="sg-a transmis" data-etat="transmis">Transmis à…</button>
      <button type="button" class="sg-a refuse" data-etat="refuse">Pas un problème / abusif</button>
    </div>
    <div data-transmis hidden><div class="al-puces">${TRANSMIS.map(t => `<button type="button" data-qui="${esc(t)}">${esc(t)}</button>`).join("")}</div>
      <label class="petit">Ou un autre service<input data-autre maxlength="80"></label><button type="button" class="al-publier" data-ok-transmis>Transmettre</button></div>
    <p class="al-msg ko" data-erreur hidden></p>`;
  const mot = ZONE.querySelector("[data-mot]"), err = ZONE.querySelector("[data-erreur]");
  mot.value = s.message || MOTS.encours;
  ZONE.querySelector("[data-retour]").onclick = versListe;
  grandePhoto(s, "[data-photo]");
  miniCarte(s);
  // Itinéraire : Google Maps peut mettre du temps à s'ouvrir, on montre que l'appui est pris en compte.
  const lienIti = ZONE.querySelector("[data-iti]");
  if (lienIti) lienIti.addEventListener("click", () => { lienIti.textContent = "⏳ Ouverture de l'itinéraire…"; setTimeout(() => { lienIti.textContent = "Itinéraire"; }, 5000); });
  const changer = async (etat, extra, bouton) => {
    err.hidden = true; const t = bouton && bouton.textContent; if (bouton) { bouton.disabled = true; bouton.textContent = "Envoi…"; }
    try { const r = await appelSignal("signalement_maj", Object.assign({ code: CODE, id: s.id, etat, message: mot.value.trim() }, extra || {})); dispatchEvent(new Event("pav-signalements")); charger(null, r.message || "Enregistré : l'habitant est prévenu."); }
    catch (e) { if (bouton) { bouton.disabled = false; bouton.textContent = t; } err.hidden = false; err.textContent = e.message; }
  };
  ZONE.querySelectorAll("[data-etat]").forEach(b => b.onclick = () => {
    const etat = b.dataset.etat;
    if (mot.value === (s.message || MOTS.encours) || Object.values(MOTS).includes(mot.value)) mot.value = MOTS[etat];
    if (etat === "transmis") { ZONE.querySelector("[data-transmis]").hidden = false; return; }
    if (etat === "refuse" && b.dataset.sur !== "1") { b.dataset.sur = "1"; b.textContent = "Confirmer : pas un problème"; return; }
    if (etat === "regle") return photoApres(b, changer);
    changer(etat, null, b);
  });
  let qui = "";
  ZONE.querySelectorAll("[data-qui]").forEach(b => b.onclick = () => { qui = b.dataset.qui; ZONE.querySelectorAll("[data-qui]").forEach(x => x.setAttribute("aria-pressed", String(x === b))); });
  ZONE.querySelector("[data-ok-transmis]").onclick = e => { const a = ZONE.querySelector("[data-autre]").value.trim(); if (!(a || qui)) { err.hidden = false; err.textContent = "À qui ?"; return; } changer("transmis", { transmis: a || qui }, e.target); };
  ZONE.scrollTop = 0;
}

/* « Réglé » : l'appareil photo s'ouvre pour la photo après (facultative : Annuler = réglé sans photo). */
function photoApres(bouton, changer) {
  const entree = document.createElement("input");
  entree.type = "file"; entree.accept = "image/*"; entree.setAttribute("capture", "environment"); entree.style.display = "none"; document.body.appendChild(entree);
  let fait = false;
  const sans = () => { if (fait) return; fait = true; entree.remove(); changer("regle", null, bouton); };
  entree.onchange = async () => {
    const f = entree.files && entree.files[0]; if (!f) return sans(); fait = true; entree.remove();
    const red = (cote, q) => new Promise((ok, ko) => { const u = URL.createObjectURL(f), i = new Image(); i.onload = () => { const k = Math.min(1, cote / Math.max(i.naturalWidth, i.naturalHeight)); const c = document.createElement("canvas"); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", q)); }; i.onerror = ko; i.src = u; });
    try { changer("regle", { photo_apres: await red(1600, .8), vignette_apres: await red(320, .6) }, bouton); } catch { changer("regle", null, bouton); }
  };
  // Annuler sur l'appareil photo : certains navigateurs n'envoient rien ; un bouton « sans photo » prend le relais.
  bouton.textContent = "Réglé sans photo"; bouton.onclick = sans;
  entree.click();
}
