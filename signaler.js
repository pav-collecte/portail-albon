/* « Signaler un problème » (habitants) : une photo, la position prise toute seule, la catégorie = envoyé.
 * Pas de compte, pas de nom. Le téléphone garde un identifiant au hasard (« appareil ») qui sert de clé pour suivre
 * SES signalements (Mes signalements) et pour compter les habitants différents qui signalent le même problème.
 * Sans réseau : le signalement attend sur l'appareil (IndexedDB) et part tout seul au retour du réseau.
 * Réglages par commune (console → Appli mairie → Signalements) : config.json → signalements { endpoint, categories }. */
import { ICONES } from "./tuiles.js";
import { acces, appelSignal, vignettesAuFil } from "./serveur.js";
import { dessin } from "./sg-dessins.js";
import { jaugeCarte } from "./jauge.js";

const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const CATEGORIES = [
  { id: "route", nom: "Route, trottoir" }, { id: "eclairage", nom: "Éclairage" }, { id: "depot", nom: "Dépôt sauvage" },
  { id: "tri", nom: "Poubelles" }, { id: "vegetation", nom: "Arbre, végétation" }, { id: "autre", nom: "Autre" },
];
export const ETATS = { attente: "Pas encore parti", recu: "Reçu", encours: "Pris en charge", regle: "Réglé", transmis: "Transmis", refuse: "Clos", annule: "Annulé", retire: "Envoi retiré", efface: "Retiré par la mairie" };

/* ── Sons, comme Collecte : deux notes montantes + courte vibration quand c'est parti ; trois notes basses + longue
 * vibration si c'est gardé faute de réseau ; deux notes descendantes si refusé. Le navigateur n'autorise le son qu'après
 * un geste : le contexte audio est ouvert à l'appui (catégorie, Envoyer, Valider ce lieu). ── */
let AUDIO = null;
const debloquerSon = () => { try { AUDIO = AUDIO || new (window.AudioContext || window.webkitAudioContext)(); if (AUDIO.state === "suspended") AUDIO.resume(); } catch {} };
function notes(liste, type, vol, vib) {
  try { if (navigator.vibrate) navigator.vibrate(vib); } catch {}
  try {
    if (!AUDIO || document.visibilityState !== "visible") return;
    if (AUDIO.state === "suspended") AUDIO.resume();
    const t = AUDIO.currentTime + 0.02;
    liste.forEach(([f, d, l]) => {
      const o = AUDIO.createOscillator(), g = AUDIO.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(vol, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + l);
      o.connect(g); g.connect(AUDIO.destination); o.start(t + d); o.stop(t + d + l + 0.05);
    });
  } catch {}
}
const sonOk = () => notes([[880, 0, 0.28], [1318.5, 0.13, 0.28]], "sine", 0.3, 60);
const sonAttente = () => notes([[220, 0, 0.18], [220, 0.24, 0.18], [147, 0.48, 0.55]], "square", 0.25, [250, 100, 250, 100, 400]);
const sonRefus = () => notes([[392, 0, 0.32], [262, 0.18, 0.32]], "triangle", 0.35, [120, 80, 120]);
/* Idées proposées sous « Autre » (toutes communes, en plus des catégories au-delà des 6 tuiles). */
const MOTIFS = ["Stationnement gênant", "Tag, graffiti", "Mobilier urbain abîmé", "Panneau abîmé", "Fuite d'eau", "Bouche d'égout bouchée", "Déjections canines", "Animal errant", "Bruit", "Aire de jeux abîmée"];
const norme = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const TUILES_CAT = 6;   // grandes tuiles ; les catégories suivantes sont dans la liste « Autre problème »
export const categories = conf => {
  const l = conf && conf.signalements && Array.isArray(conf.signalements.categories) ? conf.signalements.categories.filter(c => c && /^[a-z0-9-]{1,30}$/.test(c.id) && c.nom) : [];
  return l.length ? l.slice(0, 20) : CATEGORIES;
};
export const actif = conf => !!(conf && conf.signalements && (conf.signalements.endpoint || conf.signalements.demo));

let CONF = {}, FEN = null, ZONE = null, POS = null, SUIVI = null;
const cle = () => "pav-signal-" + ((CONF.commune && CONF.commune.id) || "commune");
function memoire() {
  let m = null; try { m = JSON.parse(localStorage.getItem(cle()) || "null"); } catch { m = null; }
  if (!m || !/^[a-f0-9-]{20,}$/.test(m.appareil || "")) m = { appareil: (crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, "0")).join("")), liste: [] };
  if (!Array.isArray(m.liste)) m.liste = [];
  return m;
}
const garder = m => { try { localStorage.setItem(cle(), JSON.stringify(m)); } catch { m.liste.forEach(x => { if (x.vignette_apres) x.vignette_apres = ""; }); try { localStorage.setItem(cle(), JSON.stringify(m)); } catch {} } };
export const mesSignalements = conf => { CONF = conf || CONF; return memoire().liste; };

/* ── File d'attente hors ligne (IndexedDB) ── */
const base = () => new Promise((ok, ko) => { const r = indexedDB.open("pav-signal", 1); r.onupgradeneeded = () => r.result.createObjectStore("file", { keyPath: "cle" }); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
async function file(op, v) {
  const db = await base();
  return new Promise((ok, ko) => {
    const t = db.transaction("file", op === "lire" ? "readonly" : "readwrite"), s = t.objectStore("file");
    const r = op === "lire" ? s.getAll() : op === "mettre" ? s.put(v) : s.delete(v);
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  });
}
/* Au démarrage et au retour du réseau : envoie ce qui attend. */
export async function vider(conf) {
  CONF = conf || CONF; if (!actif(CONF) || !("indexedDB" in window)) return;
  let l = []; try { l = await file("lire"); } catch { return; }
  for (const x of l) {
    if (x.cle === "brouillon") continue;
    try { const r = await appelSignal("signalement_envoyer", x.corps); noter(x.cle, r); await file("effacer", x.cle); }
    catch (e) { if (e.definitif) { await file("effacer", x.cle).catch(() => {}); noter(x.cle, { ok: false, message: e.message }); } else break; }
  }
}
function noter(cleLocale, r) {
  const m = memoire(), s = m.liste.find(x => x.cle === cleLocale); if (!s) return;
  if (r && r.ok) Object.assign(s, { id: r.id, etat: "recu", compteur: r.compteur || 1 }); else Object.assign(s, { etat: "refuse", message: (r && r.message) || "Non envoyé." });
  garder(m);
}

/* ── Photo : réduite dans le navigateur (photo 1600 px pour la mairie, vignette 320 px pour les listes).
 * Comme Collecte : createImageBitmap puis close() et canvas remis à zéro, sinon une photo de 12 Mpx (48 Mo décodée)
 * peut faire tuer l'onglet par Android, et la photo est perdue. ── */
async function reduire(fichier, cote, qualite) {
  let im = null, url = "";
  try { im = await createImageBitmap(fichier); }
  catch {
    url = URL.createObjectURL(fichier);
    im = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error("Photo illisible : reprenez-la.")); i.src = url; });
  }
  try {
    const w = im.width || im.naturalWidth, h = im.height || im.naturalHeight, k = Math.min(1, cote / Math.max(w, h));
    const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    const d = c.toDataURL("image/jpeg", qualite); c.width = c.height = 0; return d;
  } finally { if (im && im.close) im.close(); if (url) URL.revokeObjectURL(url); }
}

/* ── Brouillon : la photo est gardée sur le téléphone dès qu'elle est prise (IndexedDB, clé « brouillon »),
 * jusqu'à l'envoi ou la mise en file d'attente. Fermer la fenêtre, quitter l'appli ou perdre le GPS ne la perd plus :
 * au prochain appui sur la tuile, « Reprendre ». ── */
let BR = null, BRC = null;   // BRC : copie connue au démarrage, pour décider sans attendre au moment de l'appui (l'appareil photo exige le geste)
const garderBrouillon = () => { if (BR) { BRC = Object.assign({ cle: "brouillon" }, BR); file("mettre", BRC).catch(() => {}); } };
const oublierBrouillon = () => { BR = null; BRC = null; return file("effacer", "brouillon").catch(() => {}); };
export const brouillon = () => !!(BRC && BRC.photo);
export async function preparer(conf) { CONF = conf || CONF; if ("indexedDB" in window) BRC = await lireBrouillon(); return brouillon(); }
async function lireBrouillon() { try { return ((await file("lire")) || []).find(x => x.cle === "brouillon") || null; } catch { return null; } }

/* ── Position : jamais bloquante. Recherchée dès l'appui sur la tuile, la meilleure sur 60 s.
 * Sans réponse au bout de 8 s (ou refus) : « introuvable », avec Réessayer, Placer sur la carte ou Décrire le lieu.
 * Une position qui arrive plus tard est prise quand même (sauf si l'habitant a placé le point à la main). ── */
const ATTENTE_GPS = 8000;
let GPS = { etat: "cherche" }, finGps = () => {}, minuterie = 0;
function suivrePosition() {
  finGps(); clearTimeout(minuterie);
  GPS = { etat: "cherche" };
  if (!navigator.geolocation) { GPS = { etat: "introuvable", raison: "Ce téléphone ne donne pas sa position." }; return; }
  const id = navigator.geolocation.watchPosition(p => {
    const n = { lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6), precision: Math.round(p.coords.accuracy) };
    if (POS && POS.manuel) return;
    if (!POS || n.precision < POS.precision) { POS = n; GPS = { etat: n.precision > 150 ? "approx" : "ok" }; if (BR) { BR.pos = POS; garderBrouillon(); } maj(); }
  }, e => {
    if (POS) return;                                   // erreur passagère après une position : on garde celle-ci (comme Collecte)
    GPS = { etat: "introuvable", raison: e && e.code === 1 ? "La position est refusée pour cette appli (réglages du téléphone)." : "Le GPS ne répond pas ici." }; maj();
  }, { enableHighAccuracy: true, maximumAge: 15000, timeout: 30000 });
  minuterie = setTimeout(() => { if (!POS && GPS.etat === "cherche") { GPS = { etat: "introuvable", raison: "Le GPS ne répond pas ici." }; maj(); } }, ATTENTE_GPS);
  const t = setTimeout(() => navigator.geolocation.clearWatch(id), 60000);
  finGps = () => { navigator.geolocation.clearWatch(id); clearTimeout(t); finGps = () => {}; };
}
let maj = () => {};

/* Adresse lisible (Base Adresse Nationale), seulement pour rassurer l'habitant : le serveur refait le calcul. Sans réseau : rien. */
async function adresse(p) {
  try {
    const r = await fetch(`https://api-adresse.data.gouv.fr/reverse/?lon=${p.lon}&lat=${p.lat}&limit=1`).then(x => x.json());
    const f = r && r.features && r.features[0]; return f ? { rue: f.properties.name, ville: f.properties.city } : null;
  } catch { return null; }
}
/* Centre de la commune pour la carte quand le GPS ne donne rien. */
async function centreCommune() {
  const nom = (CONF.commune && CONF.commune.nom) || "";
  if (!nom) return null;
  try {
    const r = await fetch(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(nom)}&type=municipality&limit=1`).then(x => x.json());
    const f = r && r.features && r.features[0]; return f ? { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] } : null;
  } catch { return null; }
}
const chargeCarte = src => new Promise((ok, ko) => {
  if (src.endsWith(".css")) { if (!document.querySelector(`link[href="${src}"]`)) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = src; document.head.appendChild(l); } return ok(); }
  if (window.L) return ok(); const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => ko(new Error("Carte indisponible sans réseau : décrivez le lieu en une ligne.")); document.head.appendChild(s);
});

/* ── Fenêtre ── */
function fenetre() {
  FEN = document.getElementById("fen-signal"); ZONE = FEN.querySelector("[data-zone]");
  // Vignette « après » (20/12 : petit fichier Drive) : demandée une fois, puis gardée dans « Mes signalements » sur ce téléphone.
  vignettesAuFil(ZONE, async k => { const id = k.slice(6), m = memoire(); const r = await appelSignal("vignette_habitant", { appareil: m.appareil, id, apres: true });
    if (r && r.photo) { const s = m.liste.find(x => x.id === id); if (s) { s.vignette_apres = r.photo; s.vig_apres = false; garder(m); } } return r; });
  const avant = document.activeElement;
  const touche = e => { if (e.key === "Escape") fermer(); };
  const fermer = () => { FEN.hidden = true; document.documentElement.classList.remove("modal-ouverte"); document.removeEventListener("keydown", touche); maj = () => {}; finGps(); clearTimeout(minuterie); if (SUIVI) SUIVI(); if (avant && avant.focus) avant.focus(); };
  FEN.querySelector("[data-fermer]").onclick = fermer;
  FEN.onclick = e => { if (e.target === FEN) fermer(); };
  document.addEventListener("keydown", touche);
  FEN.hidden = false; document.documentElement.classList.add("modal-ouverte");
  return fermer;
}
const titre = t => { FEN.querySelector("h2").textContent = t; };

/* Appui sur la tuile : s'il reste une photo pas envoyée, on la propose d'abord ; sinon l'appareil photo s'ouvre tout de suite
 * (même geste, exigé par le navigateur) et la position est cherchée en même temps. */
export function photo(conf, onChange) {
  CONF = conf || CONF; SUIVI = onChange || SUIVI;
  if (BRC && BRC.photo) return reprise(BRC);
  ouvrirAppareil();
}
function ouvrirAppareil() {
  const entree = document.createElement("input");
  entree.type = "file"; entree.accept = "image/*"; entree.setAttribute("capture", "environment");
  entree.style.display = "none"; document.body.appendChild(entree);
  POS = null; suivrePosition();
  entree.onchange = () => { const f = entree.files && entree.files[0]; entree.remove(); if (f) choisir(f); else { finGps(); clearTimeout(minuterie); } };
  entree.click();
}
function reprise(b) {
  fenetre(); titre("Signaler un problème");
  ZONE.innerHTML = `<div class="sg-merci"><img class="sg-vignette grande" alt="Votre photo" src="${esc(b.vignette)}">
    <h3>Photo pas encore envoyée</h3><p>Prise le ${esc(new Date(b.date).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }))}. Elle est gardée sur ce téléphone.</p>
    <div class="sg-fin"><button type="button" class="second" data-nouvelle>Nouvelle photo</button><button type="button" class="al-publier" data-reprendre>Terminer l'envoi</button></div>
    <button type="button" class="lien-clair sg-lien sg-annuler" data-suppr>Supprimer cette photo</button></div>`;
  brancherSuppr();
  ZONE.querySelector("[data-reprendre]").onclick = () => { POS = b.pos || null; if (!POS) suivrePosition(); else GPS = { etat: POS.manuel ? "carte" : "ok" }; formulaire(b); };
  ZONE.querySelector("[data-nouvelle]").onclick = async () => { await oublierBrouillon(); FEN.querySelector("[data-fermer]").click(); ouvrirAppareil(); };
}

/* Confirmation claire (15/12, sixtine trouvait « Confirmer l'annulation » peu intuitif) : le lien laisse la place à une
 * question et deux boutons distincts, « Non, garder » et « Oui, … » (rouge). */
function confirmer(bouton, question, oui, action) {
  const suite = bouton.nextElementSibling;
  if (suite && suite.classList.contains("sg-conf")) return;
  bouton.hidden = true;
  bouton.insertAdjacentHTML("afterend", `<div class="sg-conf" role="alertdialog" aria-label="${esc(question)}"><p>${esc(question)}</p>`
    + `<div class="sg-conf-btn"><button type="button" class="second" data-non>Non, garder</button><button type="button" class="sg-oui" data-oui>${esc(oui)}</button></div></div>`);
  const box = bouton.nextElementSibling;
  box.querySelector("[data-non]").onclick = () => { box.remove(); bouton.hidden = false; bouton.focus(); };
  const ok = box.querySelector("[data-oui]"); ok.focus();
  ok.onclick = () => { box.querySelectorAll("button").forEach(b => b.disabled = true); action(() => { box.remove(); bouton.hidden = false; }); };
}
/* Supprimer la photo pas encore envoyée (demande de sixtine) : confirmée, effacée du téléphone. */
function brancherSuppr() {
  const bt = ZONE.querySelector("[data-suppr]"); if (!bt) return;
  bt.onclick = () => confirmer(bt, "Supprimer cette photo ? Elle ne sera pas envoyée.", "Oui, supprimer", async () => {
    await oublierBrouillon(); finGps(); clearTimeout(minuterie); maj = () => {};
    ZONE.innerHTML = `<div class="sg-merci"><h3>Photo supprimée</h3><p>Elle est effacée de ce téléphone, rien n'a été envoyé.</p><button type="button" class="al-publier" data-ok>Terminé</button></div>`;
    ZONE.querySelector("[data-ok]").onclick = () => FEN.querySelector("[data-fermer]").click();
    if (SUIVI) SUIVI();
  });
}

async function choisir(fichier) {
  fenetre(); titre("Signaler un problème");
  ZONE.innerHTML = `<p class="petit al-aide">Préparation de la photo…</p>`;
  let grande, vignette;
  try { grande = await reduire(fichier, 1600, .8); vignette = await reduire(fichier, 320, .6); }
  catch (e) { ZONE.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p><div class="sg-fin"><button type="button" class="al-publier" data-reprise>Reprendre la photo</button></div>`; ZONE.querySelector("[data-reprise]").onclick = () => { FEN.querySelector("[data-fermer]").click(); ouvrirAppareil(); }; return; }
  BR = { photo: grande, vignette, date: new Date().toISOString(), pos: POS && POS.lat ? POS : null, categorie: "", commentaire: "", lieu: "" };
  garderBrouillon();
  formulaire(BR);
}

/* Agent de la mairie (16/12, sixtine) : même tuile ; s'il est connecté avec son code, son envoi part marqué « Agent mairie »
 * (priorité la plus haute) et des boutons « Appeler » (numéros réglés dans la console, jamais publiés) sont proposés. */
let AGENT = null;
async function agentConnecte() {
  const c = codeGarde(); if (!c) { AGENT = null; return null; }
  if (AGENT && AGENT.code === c) return AGENT;
  try { const r = await appelSignal("agent_contacts", { code: c }); AGENT = r.agent ? { code: c, nom: r.nom, appels: r.appels || [] } : null; } catch { AGENT = null; }
  return AGENT;
}
function blocAgent(el) {
  if (!el) return;
  agentConnecte().then(a => {
    if (!a) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = `<p class="sg-agent-titre">🛠️ Signalement d'agent de la mairie${a.nom && a.nom !== "Mairie" ? " · " + esc(a.nom) : ""}</p><p class="petit">Il arrive en tête de la liste de l'équipe, en priorité urgente.</p>`
      + (a.appels.length ? `<div class="sg-appels">${a.appels.map(x => `<a class="sg-appel" href="tel:${esc(x.tel)}">📞 Appeler ${esc(x.nom)}</a>`).join("")}</div>` : "");
  });
}

/* ── Agent qui règle lui-même ce qu'il signale (17/12, demande de sixtine) : depuis le même signalement,
 * « Je m'en occupe » (pris en charge) puis « C'est réglé » avec la photo après (l'appareil photo s'ouvre aussitôt).
 * Le serveur vérifie que le code est celui d'un agent et que l'envoi vient de ce téléphone. ── */
const blocTraiter = (cleL, etat) => `<div class="sg-traiter" data-traiter="${esc(cleL)}"><p class="sg-agent-titre">🛠️ Vous pouvez le régler vous-même ?</p><div class="sg-traiter-btns">`
  + (etat === "recu" ? `<button type="button" class="second" data-t-encours>🙋 Je m'en occupe</button>` : "")
  + `<button type="button" class="al-publier" data-t-regle>✅ C'est réglé (photo après)</button></div>`
  + `<button type="button" class="lien-clair sg-lien" data-t-sans>Réglé, sans photo</button><p class="petit" data-t-msg></p><input type="file" accept="image/*" capture="environment" hidden data-t-photo></div>`;
function brancherTraiter(apres) {
  ZONE.querySelectorAll("[data-traiter]").forEach(z => {
    const msg = z.querySelector("[data-t-msg]"), inp = z.querySelector("[data-t-photo]");
    const go = async (etat, fichier) => {
      const m = memoire(), s = m.liste.find(x => x.cle === z.dataset.traiter); if (!s || !s.id) return;
      z.querySelectorAll("button").forEach(b => b.disabled = true); msg.textContent = etat === "regle" ? "Envoi de la photo après…" : "…";
      try {
        const a = await agentConnecte(); if (!a) throw new Error("Votre code d'agent n'est plus reconnu sur ce téléphone.");
        const corps = { appareil: m.appareil, code: a.code, id: s.id, etat };
        if (fichier) { corps.photo_apres = await reduire(fichier, 1600, .8); corps.vignette_apres = await reduire(fichier, 320, .6); }
        const r = await appelSignal("agent_traiter", corps);
        const m2 = memoire(), s2 = m2.liste.find(x => x.cle === s.cle);   // relu : la liste a pu changer pendant l'envoi
        if (s2) { Object.assign(s2, { etat, message: etat === "regle" ? "Réglé par un agent de la mairie." : "Un agent de la mairie s'en occupe.", vignette_apres: corps.vignette_apres || s2.vignette_apres || "" }); garder(m2); }
        sonOk(); msg.textContent = r.message || "Noté."; if (SUIVI) SUIVI();
        setTimeout(apres, 900);
      } catch (e) { sonRefus(); msg.textContent = e.message; z.querySelectorAll("button").forEach(b => b.disabled = false); }
    };
    const enc = z.querySelector("[data-t-encours]"); if (enc) enc.onclick = () => go("encours");
    z.querySelector("[data-t-regle]").onclick = () => { inp.value = ""; inp.click(); };
    inp.onchange = () => { const f = inp.files && inp.files[0]; if (f) go("regle", f); };
    const sans = z.querySelector("[data-t-sans]");
    sans.onclick = () => confirmer(sans, "Marquer comme réglé sans photo après ?", "Oui, c'est réglé", () => go("regle"));
  });
}

function formulaire(b) {
  BR = b;
  let adr = null, demande = false, attendue = false, envoyerAvec = () => {};
  const cats = categories(CONF);
  /* « Autre » (16/12, sixtine) : la tuile n'envoie pas tout de suite ; elle ouvre des motifs proposés (catégories au-delà des
   * 6 tuiles + idées courantes) et une zone de texte bien visible « Décrivez le problème », puis « Envoyer ». */
  const tuileAutre = cats.slice(0, TUILES_CAT).find(c => c.id === "autre" || /^autre/i.test(c.nom));
  const motifs = !tuileAutre ? [] : cats.slice(TUILES_CAT).map(c => ({ id: c.id, nom: c.nom }))
    .concat(MOTIFS.filter(m => !cats.some(c => norme(c.nom) === norme(m))).map(m => ({ nom: m }))).slice(0, 14);
  ZONE.innerHTML = `<div class="sg-tete"><img class="sg-vignette" alt="Votre photo" src="${esc(b.vignette)}"><div class="sg-ou" data-ou aria-live="polite"></div></div>
    <div class="sg-lieu" data-zone-lieu hidden>
      <div class="sg-boutons-lieu"><button type="button" class="second" data-reessayer>Réessayer le GPS</button><button type="button" class="second" data-carte-btn>Placer sur la carte</button></div>
      <div data-carte-zone hidden><div class="sg-carte petite" data-carte></div><p class="petit al-aide" data-carte-aide>Touchez la carte à l'endroit du problème.</p><button type="button" class="al-publier" data-valider-lieu hidden>Valider ce lieu</button></div>
      <label class="petit">Ou décrivez le lieu en une ligne<input data-lieu maxlength="160" placeholder="Rue, lieu-dit, repère…" value="${esc(b.lieu || "")}"></label>
    </div>
    <div class="sg-agent" data-agent hidden></div>
    <h3 class="sg-q">1. C'est quoi le problème ?</h3>
    <div class="sg-cats invite">${cats.slice(0, TUILES_CAT).map(c => `<button type="button" class="sg-cat" data-cat="${esc(c.id)}">${dessin(c)}<span>${esc(c.nom)}</span></button>`).join("")}</div>
    ${!tuileAutre && cats.length > TUILES_CAT ? `<label class="sg-plus"><span>Autre problème :</span><select data-cat-liste><option value="">choisir dans la liste…</option>${cats.slice(TUILES_CAT).map(c => `<option value="${esc(c.id)}">${esc(c.nom)}</option>`).join("")}</select></label>` : ""}
    <div class="sg-autre" data-zone-autre hidden>
      <p class="sg-autre-titre">Précisez : touchez une idée, ou écrivez ci-dessous</p>
      <div class="sg-motifs">${motifs.map(m => `<button type="button" class="sg-motif" data-motif="${esc(m.id || "")}" data-texte-motif="${esc(m.nom)}">${esc(m.nom)}</button>`).join("")}</div>
    </div>
    <label class="petit sg-mot-libre"><b data-mot-titre>2. Un mot pour la mairie (facultatif)</b><textarea data-texte rows="2" maxlength="500" placeholder="Ex. : trou profond, dangereux pour les vélos">${esc(b.commentaire || "")}</textarea></label>
    <p class="al-msg ko" data-erreur hidden></p>
    <button type="button" class="al-publier sg-envoyer" data-envoyer>📤 Envoyer à la mairie</button>
    <button type="button" class="lien-clair sg-lien sg-annuler" data-suppr>Supprimer cette photo (ne pas l'envoyer)</button>
    <p class="petit al-aide sg-rgpd">La photo reste sur ce téléphone tant qu'elle n'est pas partie. Aucun nom n'est demandé. La photo et le lieu servent seulement à la mairie pour intervenir, puis sont effacés. Évitez de photographier des personnes.</p>`;
  const q = s => ZONE.querySelector(s), ou = q("[data-ou]"), err = q("[data-erreur]"), zl = q("[data-zone-lieu]"), champLieu = q("[data-lieu]");
  const dire = t => { err.hidden = !t; err.textContent = t || ""; if (t) err.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
  maj = () => {
    if (POS && POS.lat) {
      const approx = !POS.manuel && POS.precision > 150;
      ou.innerHTML = `<b>${esc(adr ? adr.rue : POS.manuel ? "Lieu placé sur la carte" : "Position prise")}</b><span class="petit">${adr ? esc(adr.ville) : ""}${adr && !POS.manuel ? " · " : ""}${POS.manuel ? "" : (approx ? "approximative, " : "") + "précision " + POS.precision + " m"}</span>`
        + `<button type="button" class="lien-clair sg-lien petit" data-corriger>${approx ? "Préciser sur la carte" : "Corriger le lieu"}</button>`;
      ou.querySelector("[data-corriger]").onclick = () => { zl.hidden = false; ouvrirCarte(); };
      if (!adr && !demande) { demande = true; adresse(POS).then(a => { adr = a; maj(); }); }
      if (!approx && q("[data-carte-zone]").hidden) zl.hidden = true;
      if (attendue) { attendue = false; envoyerAvec(); }
    } else if (GPS.etat === "introuvable") {
      ou.innerHTML = `<b>Position introuvable</b><span class="petit">${esc(GPS.raison || "")} Placez le point sur la carte ou décrivez le lieu.</span>`;
      zl.hidden = false;
      if (attendue) { attendue = false; envoyerAvec(); }
    } else ou.innerHTML = `<b>Recherche de la position…</b><span class="petit">Restez sur place un instant. Vous pouvez déjà choisir la catégorie.</span>`;
  };
  maj();
  blocAgent(q("[data-agent]"));
  brancherSuppr();
  q("[data-reessayer]").onclick = () => { dire(""); POS = null; adr = null; demande = false; suivrePosition(); maj(); };
  let carteL = null, repere = null, carteEnCours = false;
  const ouvrirCarte = async () => {
    const z = q("[data-carte-zone]"); z.hidden = false; dire("");
    if (carteL) { carteL.invalidateSize(); return; }
    if (carteEnCours) return; carteEnCours = true;   // réseau lent : un second appui ne relance pas le chargement
    const boite = q("[data-carte]"); boite.innerHTML = ""; const jauge = jaugeCarte(boite);
    try { await chargeCarte("leaflet.css"); await chargeCarte("leaflet.js"); } catch (e) { carteEnCours = false; jauge.retirer(); boite.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p>`; champLieu.focus(); return; }
    const c = POS && POS.lat ? POS : await centreCommune();
    carteEnCours = false; if (!boite.isConnected) return jauge.retirer();
    carteL = window.L.map(boite, { zoomControl: true }).setView(c ? [c.lat, c.lon] : [46.6, 2.4], c ? (POS && POS.lat ? 17 : 15) : 5);
    jauge.suivre(window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" })).addTo(carteL);
    const poser = ll => {
      if (repere) repere.setLatLng(ll); else repere = window.L.marker(ll, { draggable: true, icon: window.L.divIcon({ className: "", html: '<span class="sg-m sg-m-normal"></span>', iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(carteL);
      q("[data-valider-lieu]").hidden = false; q("[data-carte-aide]").textContent = "Vous pouvez déplacer le point, puis « Valider ce lieu ».";
    };
    if (POS && POS.lat) poser([POS.lat, POS.lon]);
    carteL.on("click", e => poser(e.latlng));
    setTimeout(() => carteL.invalidateSize(), 60);
  };
  q("[data-carte-btn]").onclick = ouvrirCarte;
  q("[data-valider-lieu]").onclick = () => {
    if (!repere) return; debloquerSon(); const ll = repere.getLatLng();
    finGps(); clearTimeout(minuterie);
    POS = { lat: +ll.lat.toFixed(6), lon: +ll.lng.toFixed(6), precision: 0, manuel: true }; GPS = { etat: "carte" };
    BR.pos = POS; garderBrouillon(); adr = null; demande = false;
    q("[data-carte-zone]").hidden = true; zl.hidden = true; maj();
  };
  /* Démarche simplifiée (21/12, sixtine : « on n'arrive plus à envoyer… simplifier au maximum ») : plus de modes.
   * 1. on touche la catégorie (elle se colore ; « Autre » montre des idées) ; 2. un mot (facultatif, demandé pour « Autre ») ;
   * 3. UN seul bouton « Envoyer », toujours visible. Le lieu n'est demandé que si le GPS n'a rien donné. */
  let choisie = b.categorie || "", motif = null;
  const za = q("[data-zone-autre]"), texte = q("[data-texte]"), btn = q("[data-envoyer]");
  const estAutre = c => !!tuileAutre && c === tuileAutre.id;
  const marquer = () => {
    ZONE.querySelectorAll("[data-cat]").forEach(y => y.setAttribute("aria-pressed", String(y.dataset.cat === choisie)));
    za.hidden = !estAutre(choisie);
    q("[data-mot-titre]").textContent = estAutre(choisie) ? "2. Décrivez le problème en quelques mots" : "2. Un mot pour la mairie (facultatif)";
    texte.placeholder = estAutre(choisie) ? "Ex. : banc cassé devant l'école, fuite d'eau sur le trottoir…" : "Ex. : trou profond, dangereux pour les vélos";
  };
  const choisir = c => { choisie = c; BR.categorie = c; garderBrouillon(); if (!estAutre(c)) motif = null; dire(""); marquer(); };
  ZONE.querySelectorAll("[data-cat]").forEach(x => x.onclick = () => { debloquerSon(); choisir(x.dataset.cat); if (estAutre(x.dataset.cat)) za.scrollIntoView({ block: "nearest", behavior: "smooth" }); });
  const liste = q("[data-cat-liste]");
  if (liste) { if (choisie && [...liste.options].some(o => o.value === choisie)) liste.value = choisie; liste.onchange = () => { if (liste.value) choisir(liste.value); }; }
  za.querySelectorAll("[data-texte-motif]").forEach(x => x.onclick = () => {
    const deja = x.getAttribute("aria-pressed") === "true";
    za.querySelectorAll("[data-texte-motif]").forEach(y => y.setAttribute("aria-pressed", "false"));
    motif = deja ? null : { id: x.dataset.motif, nom: x.dataset.texteMotif };
    if (motif) x.setAttribute("aria-pressed", "true"); dire("");
  });
  // 24/12 : on écrit sans avoir touché de catégorie → rangé dans « Autre » (la tuile se colore).
  const idAutre = () => tuileAutre ? tuileAutre.id : ((cats.find(c => c.id === "autre" || /^autre/i.test(c.nom)) || {}).id || "");
  texte.oninput = () => { BR.commentaire = texte.value; garderBrouillon(); dire(""); if (!choisie && texte.value.trim().length >= 3 && idAutre()) choisir(idAutre()); };
  champLieu.oninput = () => { BR.lieu = champLieu.value.trim(); garderBrouillon(); dire(""); };
  marquer();
  const pret = () => { btn.disabled = false; btn.textContent = "📤 Envoyer à la mairie"; };
  envoyerAvec = async () => {
    debloquerSon();
    if (!choisie && texte.value.trim().length >= 3 && idAutre()) choisir(idAutre());
    if (!choisie) { dire("Touchez d'abord le type de problème (étape 1)."); q(".sg-cats").scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
    const t = texte.value.trim();
    if (estAutre(choisie) && !motif && t.length < 3) { dire("Touchez une idée ou décrivez le problème en quelques mots."); texte.focus(); return; }
    // « Autre » : une idée qui est une catégorie de la commune → cette catégorie ; une idée simple → en tête du message.
    const cat = estAutre(choisie) && motif && motif.id ? motif.id : choisie;
    const commentaire = estAutre(choisie) && motif && !motif.id ? motif.nom + (t ? " : " + t : "") : t;
    const lieu = champLieu.value.trim();
    if (!(POS && POS.lat) && lieu.length < 3) {
      if (GPS.etat === "cherche") { attendue = true; btn.disabled = true; btn.textContent = "Recherche de la position…"; ou.innerHTML = `<b>Encore un instant…</b><span class="petit">Recherche de la position (quelques secondes au plus), puis c'est envoyé.</span>`; return; }
      pret(); zl.hidden = false;
      dire("Indiquez où c'est : placez le point sur la carte, ou décrivez le lieu en une ligne, puis « Envoyer ».");
      zl.scrollIntoView({ block: "nearest", behavior: "smooth" }); return;
    }
    btn.disabled = true; btn.textContent = "Envoi…";
    await envoyer({ categorie: cat, commentaire, lieu, adresse: adr ? adr.rue : "" });
  };
  btn.onclick = () => envoyerAvec();
}

async function envoyer(s) {
  const m = memoire(), nom = (categories(CONF).find(c => c.id === s.categorie) || {}).nom || "", b = BR;
  const corps = { appareil: m.appareil, categorie: s.categorie, photo: b.photo, vignette: b.vignette, commentaire: s.commentaire, lieu: s.lieu || (POS && POS.manuel ? "Point placé sur la carte" : ""),
    lat: POS && POS.lat, lon: POS && POS.lon, precision: POS && POS.precision };
  if (codeGarde()) corps.code = codeGarde();   // référent de quartier : son envoi est marqué et passe en priorité (le serveur vérifie)
  maj = () => {};
  // Jauge systématique (15/12, sixtine) : photo envoyée 0 → 90 %, puis la mairie enregistre (90 → 99 %), 100 % à la réponse.
  ZONE.innerHTML = `<div class="sg-jauge-boite"><p class="sg-jauge-txt" data-jtxt>Envoi de la photo… 0 %</p><div class="sg-jauge"><span data-jauge></span></div></div>`;
  const barre = ZONE.querySelector("[data-jauge]"), jtxt = ZONE.querySelector("[data-jtxt]");
  let pc = 0, lent = null;
  const poser = (v, t) => { pc = Math.max(pc, Math.min(100, Math.round(v))); barre.style.width = pc + "%"; jtxt.textContent = (t || (pc < 90 ? "Envoi de la photo…" : "La mairie enregistre…")) + " " + pc + " %"; };
  const progres = f => { poser(f * 90); if (f >= 1 && !lent) lent = setInterval(() => poser(pc + (99 - pc) * 0.15), 400); };
  let r;
  try { r = await appelSignal("signalement_envoyer", corps, progres); clearInterval(lent); poser(100, "Envoyé"); await new Promise(ok => setTimeout(ok, 350)); }
  catch (e) {
    clearInterval(lent);
    if (e.definitif) {
      // Refus du serveur (lieu hors commune, limite du jour…) : la photo reste gardée, on peut corriger.
      sonRefus();
      ZONE.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p><p class="petit al-aide">Votre photo est toujours gardée sur ce téléphone.</p>
        <div class="sg-fin"><button type="button" class="second" data-abandon>Abandonner</button><button type="button" class="al-publier" data-corriger>Corriger</button></div>`;
      ZONE.querySelector("[data-corriger]").onclick = () => formulaire(b);
      ZONE.querySelector("[data-abandon]").onclick = async () => { await oublierBrouillon(); FEN.querySelector("[data-fermer]").click(); };
      return;
    }
    // Pas de réseau (ou serveur injoignable) : file d'attente, comme Collecte. Le brouillon devient un envoi en attente.
    const local = { cle: "l" + Date.now(), id: "", categorie: s.categorie, nom, adresse: s.adresse || corps.lieu, date: b.date || new Date().toISOString(), vignette: b.vignette, etat: "attente" };
    try { await file("mettre", { cle: local.cle, corps }); m.liste.unshift(local); m.liste = m.liste.slice(0, 30); garder(m); await oublierBrouillon(); }
    catch { ZONE.innerHTML = `<p class="al-msg ko">Pas de réseau. Votre photo reste gardée : touchez la tuile plus tard pour terminer l'envoi.</p>${boutonsFin()}`; brancherFin(); return; }
    sonAttente();
    ZONE.innerHTML = `<div class="sg-merci"><h3>Pas de réseau</h3><p>Votre signalement est gardé sur ce téléphone. Il partira tout seul dès que le réseau revient (à la prochaine ouverture de l'appli au plus tard).</p>${boutonsFin(local.cle, "Supprimer (ne pas l'envoyer)")}</div>`;
    brancherFin(); return;
  }
  await oublierBrouillon(); finGps(); sonOk();
  const cleL = "l" + Date.now();
  const parAgent = !!(AGENT && corps.code === AGENT.code);
  m.liste.unshift({ cle: cleL, id: r.id, categorie: s.categorie, nom, adresse: s.adresse || corps.lieu, date: new Date().toISOString(), vignette: b.vignette, etat: "recu", compteur: r.compteur || 1, agent: parAgent || undefined });
  m.liste = m.liste.slice(0, 30); garder(m);
  ZONE.innerHTML = `<div class="sg-merci"><svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#2E7D4F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7 12.5l3.2 3.2L17 9"/></svg>
    <h3>Merci, c'est envoyé</h3>
    <p>${r.compteur > 1 ? `Ce problème avait déjà été signalé : votre envoi <b>renforce l'alerte</b> (${r.compteur} habitants).` : `Signalement <b>n° ${esc(r.id)}</b> transmis à la mairie.`}</p>
    <p class="petit al-aide">🔔 Pas besoin d'e-mail : une pastille sur « Mes signalements » vous prévient quand la mairie avance.</p>
    ${parAgent && !r.deja ? blocTraiter(cleL, "recu") : ""}
    ${inviter(s.categorie) ? blocInvitation() : ""}
    ${boutonsFin(cleL)}</div>`;
  brancherTraiter(() => liste());
  const gps = POS && !POS.manuel ? POS : {};   // point placé à la main : la position du téléphone est demandée à l'inscription
  brancherInvitation({ lat: gps.lat, lon: gps.lon, signalement: r.id });
  brancherFin();
}
const boutonsFin = (cle, lib) => `<div class="sg-fin"><button type="button" class="second" data-mes>Mes signalements</button><button type="button" class="al-publier" data-ok>Terminé</button></div>`
  + (cle ? `<button type="button" class="lien-clair sg-lien sg-annuler" data-annuler="${esc(cle)}">${esc(lib || "Annuler cet envoi")}</button><p class="petit" data-amsg></p>` : "");
function brancherFin() {
  ZONE.querySelector("[data-ok]").onclick = () => FEN.querySelector("[data-fermer]").click();
  ZONE.querySelector("[data-mes]").onclick = () => liste();
  const a = ZONE.querySelector("[data-annuler]");
  if (a) a.onclick = () => confirmerAnnulation(a, ZONE.querySelector("[data-amsg]"), () => {
    ZONE.innerHTML = `<div class="sg-merci"><h3>Envoi annulé</h3><p>${esc(a.dataset.fait || "C'est annulé.")}</p>${boutonsFin()}</div>`; brancherFin(); });
  if (SUIVI) SUIVI();
}

/* ── Annuler son envoi (demande de sixtine) : en deux appuis. Tant qu'il attend sur le téléphone, il est simplement retiré
 * de la file ; une fois parti, possible tant que la mairie ne l'a pas pris en charge (« Reçu »). S'il renforçait le
 * signalement d'autres habitants, seul cet envoi est retiré (le compteur baisse). ── */
async function annulerEnvoi(cleLocale) {
  const m = memoire(), s = m.liste.find(x => x.cle === cleLocale);
  if (!s) throw new Error("Signalement introuvable sur ce téléphone.");
  if (s.etat === "attente" || !s.id) { await file("effacer", cleLocale).catch(() => {}); m.liste = m.liste.filter(x => x !== s); garder(m); return "Photo supprimée de ce téléphone : elle ne partira pas."; }
  let r;
  try { r = await appelSignal("signalement_annuler", { appareil: m.appareil, id: s.id }); }
  catch (e) {   // déjà supprimé par la mairie : plus rien à annuler, on le marque « Retiré par la mairie » (effaçable)
    if (!e.definitif || !/introuvable/i.test(e.message)) throw e;
    r = { etat: "efface", message: "La mairie l'a déjà retiré : vous pouvez l'effacer de ce téléphone." };
  }
  const m2 = memoire(), s2 = m2.liste.find(x => x.cle === cleLocale);   // relu : la liste a pu changer pendant l'attente
  if (s2) { s2.etat = ["retire", "efface"].includes(r.etat) ? r.etat : "annule"; garder(m2); }
  return r.message || "C'est annulé.";
}
function confirmerAnnulation(bouton, zoneMsg, fini) {
  const local = /Supprimer/.test(bouton.textContent);
  confirmer(bouton, local ? "Supprimer ce signalement ? Il n'est pas encore parti : il ne sera pas envoyé." : "Annuler ce signalement ? La mairie ne s'en occupera pas.",
    local ? "Oui, supprimer" : "Oui, annuler", remettre => {
      if (zoneMsg) zoneMsg.textContent = "…";
      annulerEnvoi(bouton.dataset.annuler).then(t => { bouton.dataset.fait = t; if (SUIVI) SUIVI(); fini(t); })
        .catch(e => { remettre(); if (zoneMsg) zoneMsg.textContent = e.message; });
    });
}

/* ── Devenir référent de quartier (15/12, demande de sixtine) ──
 * Point d'accroche : juste après un signalement de point de tri ou de dépôt (poubelles), l'habitant est invité à devenir référent.
 * Un référent prend de temps en temps une photo des points de tri (elle alimente la météo des points de tri et le podium),
 * suit les signalements de son quartier et ses envois passent en priorité. La mairie accepte ou refuse dans son appli. */
const cleRef = () => "pav-referent-" + ((CONF.commune && CONF.commune.id) || "commune");
// Demande en attente (01/01/2027) : le serveur ne garde que l'empreinte du code ; il est donné à la demande, gardé sur ce téléphone, et sert dès que la mairie accepte.
const cleRefCode = () => "pav-referent-code-" + ((CONF.commune && CONF.commune.id) || "commune");
const codeGarde = () => { try { return localStorage.getItem("pav-portail-code-" + ((CONF.commune && CONF.commune.id) || "commune")) || ""; } catch { return ""; } };
// Pas d'invitation si une demande est déjà partie de ce téléphone ou si la personne est déjà référent (repère posé par equipe.js).
// Un élu ou un agent connecté la voit aussi (pour essayer, ou pour devenir référent de son propre quartier).
// Mode test réglé dans la console : l'invitation revient toujours (on peut redemander pendant les essais).
// Après un refus (« refuse »), l'invitation revient : seuls une demande en attente (date) ou un accès de référent la retirent (19/12).
const referentsOuverts = () => !!(CONF.signalements && CONF.signalements.referents !== false) && (CONF.signalements.referents_test === true || (() => { try { const v = localStorage.getItem(cleRef()); return !v || v === "refuse"; } catch { return true; } })());
// Invitation après CHAQUE signalement, quelle que soit la catégorie (15/12 soir, sixtine).
function inviter() { return !AGENT && referentsOuverts(); }
const nomMeteo = () => { const t = CONF.tuiles && CONF.tuiles.meteo && CONF.tuiles.meteo.titre; return t ? "« " + t + " »" : "météo des poubelles"; };
const blocInvitation = (sansMeteo) => `<div class="sg-ref"><p><span aria-hidden="true">🙋</span> <b>Envie d'aider votre quartier ?</b></p>
  <p>Devenez <b>référent de votre quartier</b> : quand vous sortez vos poubelles, prenez-les de temps en temps en photo. La ${esc(nomMeteo())} est plus juste pour tout le monde, et vos signalements passent en priorité dès 3 photos utiles.</p>
  <p class="sg-jeu">🏆 <b>Et jouez au challenge du mois</b> : chaque photo rapporte des points, avec un pseudo et sa mascotte. Le podium repart à zéro chaque mois.</p>
  ${lienMeteo() && !sansMeteo ? `<button type="button" class="sg-btn-meteo" data-meteo><span class="ico-meteo" aria-hidden="true">${ICONES.meteo}</span> Voir la ${esc(nomMeteo().replace(/« | »/g, ""))}</button>` : ""}
  <form class="sg-ref-inline" data-ref-form novalidate>
    <label class="petit">Votre prénom<input name="prenom" maxlength="40" autocomplete="given-name" enterkeyhint="send" placeholder="Ex. Camille" required></label>
    <p class="al-msg ko" data-rmsg hidden></p>
    <button type="submit" class="al-publier">Devenir référent</button>
    <p class="petit al-aide">${CONF.signalements && CONF.signalements.referents_valider === true ? "La mairie valide, puis votre accès s'ouvre tout seul dans cette appli (🔔)." : "Votre accès s'ouvre tout de suite dans cette appli."} Votre position vérifie que vous êtes dans la commune. Nous gardons votre prénom et votre quartier (la rue, sans le numéro). Pour arrêter, dites-le à la mairie.</p></form></div>`;
/* Demande en un geste (15/12, sixtine) : le prénom se saisit directement dans l'encadré, plus de page à part. */
/* Position du téléphone pour l'inscription (31/12, LAURENT : référent seulement depuis la commune). */
const positionActuelle = () => new Promise((ok, ko) => {
  if (!navigator.geolocation) return ko(new Error("Ce téléphone ne donne pas sa position : la mairie peut vous inscrire, contactez-la."));
  navigator.geolocation.getCurrentPosition(p => ok({ lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6) }),
    e => ko(new Error(e && e.code === 1 ? "Autorisez la position pour cette appli dans les réglages du téléphone, puis réessayez : elle montre que vous êtes dans la commune."
      : "Votre position est introuvable ici. Réessayez dehors ou près d'une fenêtre.")), { enableHighAccuracy: true, maximumAge: 60000, timeout: 20000 });
});
function brancherInvitation(lieu) {
  brancherMeteo(); lieu = lieu || {};
  const f = ZONE.querySelector("[data-ref-form]"); if (!f) return;
  const msg = f.querySelector("[data-rmsg]"), dire = t => { msg.hidden = !t; msg.textContent = t || ""; };
  // Clavier ouvert (19/12, sixtine : « on ne voit pas » le bouton) : on remonte le formulaire pour garder « Devenir référent » visible.
  const voirBouton = () => setTimeout(() => { const bt = f.querySelector("[type=submit]"); if (bt) bt.scrollIntoView({ block: "end", behavior: "smooth" }); }, 350);
  f.prenom.addEventListener("focus", voirBouton);
  if (window.visualViewport) visualViewport.addEventListener("resize", () => { if (document.activeElement === f.prenom) voirBouton(); });
  f.onsubmit = async e => {
    e.preventDefault(); debloquerSon();
    const prenom = f.prenom.value.trim();
    if (prenom.length < 2) { dire("Indiquez votre prénom."); f.prenom.focus(); return; }
    dire(""); const bt = f.querySelector("[type=submit]"); bt.disabled = true; bt.textContent = "Recherche de votre position…";
    try {
      const p = lieu.lat ? lieu : await positionActuelle(); bt.textContent = "Envoi…";
      const r = await appelSignal("referent_demande", { appareil: memoire().appareil, prenom, accord: true, lat: p.lat, lon: p.lon, signalement: lieu.signalement || "" });
      sonOk();
      if (r.accepte && r.code) { accesReferent(r.code, f.closest(".sg-ref"), r.nom || prenom); return; }
      try { localStorage.setItem(cleRef(), new Date().toISOString()); if (r.attente && r.code) localStorage.setItem(cleRefCode(), r.code); } catch {}
      f.closest(".sg-ref").innerHTML = `<p><b>Merci ${esc(prenom)} !</b></p><p>${esc(r.message || "Demande envoyée. Dès que la mairie l'accepte, votre accès s'ouvre tout seul dans cette appli.")}</p>`;
    } catch (x) { sonRefus(); dire(x.message || "Envoi impossible pour le moment."); bt.disabled = false; bt.textContent = "Devenir référent"; }
  };
}
/* Accès direct (19/12, sixtine : « accès directement sans validation, et lui montrer le bouton qu'il faudra utiliser ») :
   le code est gardé sur le téléphone, « Mes outils » s'ouvre, puis on lui montre SON bouton. */
function accesReferent(code, bloc, nom) {
  acces.passer(code); try { localStorage.setItem(cleRef(), "referent"); } catch {}
  dispatchEvent(new CustomEvent("pav-code"));
  const nomBouton = CONF.tuiles && CONF.tuiles.collecte_referent || "Photographier les poubelles";
  bloc.innerHTML = `<p><b>🎉 Bienvenue ${esc(nom)}, vous êtes référent de votre quartier !</b></p>
    <p>Votre bouton, c'est <b>📷 « ${esc(nomBouton)} »</b>, dans <b>« Mes outils »</b> en haut de l'appli. Touchez-le quand vous passez devant un point de tri : votre photo met à jour la météo des poubelles et vous rapporte des points au 🏆 challenge du mois.</p>
    <p>📍 Tous les points de collecte de la commune vous sont ouverts. Vos favoris ⭐ se feront tout seuls, d'après vos photos.</p>
    <p>⭐ Après 3 photos utiles (prises devant un point de tri) ou signalements suivis par la mairie, vos signalements passent en priorité.</p>
    <button type="button" class="al-publier" data-montrer>👆 Me montrer mon bouton</button>`
    // iPhone (21/12, sixtine) : l'appli ajoutée à l'écran d'accueil ne reprend pas ce code ; on le donne à copier tout de suite.
    + (/iPhone|iPad|iPod/i.test(navigator.userAgent) && navigator.standalone !== true
      ? `<p class="petit sg-ref-ios">📱 Sur iPhone, avant d'ajouter l'appli à l'écran d'accueil, copiez votre code <b>${esc(code)}</b> <button type="button" class="lien-clair" data-copier-ref>Copier</button> : l'appli installée vous le demandera une seule fois (« Coller »).</p>` : "");
  const bcr = bloc.querySelector("[data-copier-ref]");
  if (bcr) bcr.onclick = async () => { try { await navigator.clipboard.writeText(code); bcr.textContent = "Copié ✓"; } catch { bcr.textContent = "Notez-le"; } };
  bloc.querySelector("[data-montrer]").onclick = () => { FEN.hidden = true; document.documentElement.classList.remove("modal-ouverte"); dispatchEvent(new CustomEvent("pav-montrer-bouton-ref")); };
}
/* La météo des points de tri en fenêtre, pour montrer à quoi servent les photos du référent (demande de sixtine du 15/12). */
const lienMeteo = () => { const u = CONF.habitants && CONF.habitants.meteo; return /^https:\/\//.test(u || "") ? u : ""; };
function brancherMeteo() { ZONE.querySelectorAll("[data-meteo]").forEach(b => b.onclick = voirMeteo); }
function voirMeteo() {
  const u = lienMeteo(); if (!u) return;
  const v = document.createElement("div"); v.className = "voile sg-meteo"; v.setAttribute("role", "dialog"); v.setAttribute("aria-modal", "true"); v.setAttribute("aria-label", "Météo des poubelles");
  v.innerHTML = `<div class="feuille chat"><div class="chat-tete"><h2>${esc(nomMeteo().replace(/« | »/g, "").replace(/^./, x => x.toUpperCase()))}</h2><button type="button" data-fermer aria-label="Fermer">×</button></div>`
    + `<iframe src="${esc(u)}" title="Météo des poubelles" loading="lazy" referrerpolicy="no-referrer"></iframe>`
    + `<p class="petit al-aide sg-meteo-pied">Chaque photo d'un référent met à jour cette météo. <button type="button" class="lien-clair sg-lien" data-retour-ref>Devenir référent</button></p></div>`;
  const fermer = () => { v.remove(); document.removeEventListener("keydown", touche); };
  const touche = e => { if (e.key === "Escape") fermer(); };
  v.querySelector("[data-fermer]").onclick = fermer; v.onclick = e => { if (e.target === v) fermer(); };
  v.querySelector("[data-retour-ref]").onclick = () => { fermer(); const i = ZONE.querySelector("[data-ref-form] [name=prenom]"); if (i) { i.scrollIntoView({ block: "center" }); i.focus(); } };
  document.addEventListener("keydown", touche); document.body.appendChild(v);
}
/* ── Mes signalements : gardés sur ce téléphone, état relu sur le serveur ── */
// Terminés = plus rien à attendre de la mairie : effaçables de l'historique du téléphone (demande de sixtine du 15/12).
const finis = s => ["regle", "refuse", "transmis", "annule", "retire", "efface"].includes(s.etat);
/* ── Notifications dans l'appli (15/12, sixtine : « un symbole de notification », pas d'e-mail ni d'écran RGPD) ──
 * À l'ouverture et au retour sur l'appli : état des signalements en cours (ceux qui ont bougé sont marqués « nouveau »)
 * et, si une demande de référent attend, sa réponse. Acceptée → le code est gardé et « Mes outils » s'ouvre tout seul. */
const cleCode = () => "pav-portail-code-" + ((CONF.commune && CONF.commune.id) || "commune");
/* Bandeau « Vous êtes référent ! » touché : la nouvelle est lue ; renvoie le code à ouvrir s'il n'est pas déjà celui du téléphone. */
export function acquitterReferent(conf) {
  CONF = conf || CONF; const m = memoire(), code = m.notifCode || ""; delete m.notif; delete m.notifCode; garder(m);
  if (code) acces.passer(code);
  return code;
}
export const notifReferent = conf => { CONF = conf || CONF; return memoire().notif || ""; };
export const nbNotifs = conf => { CONF = conf || CONF; const m = memoire(); return m.liste.filter(s => s.nouveau).length + (m.notif ? 1 : 0); };
/* État des signalements relu sur le serveur (40 par demande, sa limite), puis reporté sur la mémoire du téléphone RELUE APRÈS
 * la réponse : ce qui a été effacé pendant l'attente reste effacé (31/12, LAURENT : les signalements effacés revenaient).
 * Signalement que le serveur ne connaît plus (supprimé par la mairie, 19/12) : « Retiré par la mairie », effaçable de l'historique,
 * au lieu de rester « Reçu » pour toujours. Seulement sur une réponse valide du serveur (liste présente). */
async function relire(appareil, ids, signalerNouveau) {
  for (let i = 0; i < ids.length; i += 40) {
    const lot = ids.slice(i, i + 40), r = await appelSignal("signalement_suivi", { appareil, ids: lot });
    if (!r || r.ok === false || !Array.isArray(r.signalements)) continue;
    const m = memoire(), recus = new Map(r.signalements.map(x => [x.id, x]));
    m.liste.filter(s => s.id && lot.includes(s.id)).forEach(s => {
      const x = recus.get(s.id);
      if (!x) { if (!finis(s)) Object.assign(s, { etat: "efface", message: "" }); return; }
      const change = x.etat && x.etat !== s.etat;
      if (signalerNouveau && !change) return;
      Object.assign(s, { etat: x.etat || s.etat, message: x.message || "", transmis: x.transmis || "", compteur: x.compteur, vignette_apres: x.vignette_apres || s.vignette_apres || "", vig_apres: !!x.vig_apres });
      if (signalerNouveau) s.nouveau = true;
    });
    garder(m);
  }
}
export async function verifier(conf) {
  CONF = conf || CONF;
  if (!actif(CONF) || CONF.signalements.demo) return nbNotifs();
  let flag = null, connu = null; try { flag = localStorage.getItem(cleRef()); connu = localStorage.getItem(cle()); } catch {}
  if (!connu) return 0;
  const m = memoire();
  const ids = m.liste.filter(s => s.id && !finis(s)).map(s => s.id);
  if (ids.length) try {
    await relire(m.appareil, ids, true);
  } catch {}
  if (flag && /^\d{4}-/.test(flag)) try {   // demande envoyée (date), pas encore de réponse
    const r = await appelSignal("referent_etat", { appareil: m.appareil }), n = memoire();
    let garde = ""; try { garde = localStorage.getItem(cleRefCode()) || ""; } catch {}
    const codeRef = r.code || garde;
    if (r.etat !== "demande" && r.etat !== "attente") try { localStorage.removeItem(cleRefCode()); } catch {}
    if (r.etat === "accepte" && !codeRef) { n.notif = "refcode"; try { localStorage.setItem(cleRef(), "referent"); } catch {} }   // demande d'avant, ou téléphone vidé
    else if (r.etat === "accepte") {
      let deja = null; try { deja = localStorage.getItem(cleCode()); } catch {}
      n.notif = "referent"; n.notifCode = deja && deja !== codeRef ? codeRef : "";
      try { localStorage.setItem(cleRef(), "referent"); if (!deja) localStorage.setItem(cleCode(), codeRef); } catch {}
      if (!deja) dispatchEvent(new CustomEvent("pav-code"));
    } else if (r.etat === "aucune") { n.notif = "refus"; try { localStorage.setItem(cleRef(), "refuse"); } catch {} }
    garder(n);
  } catch {}
  return nbNotifs();
}

export function ouvrirMes(conf, onChange) { CONF = conf || CONF; SUIVI = onChange || SUIVI; fenetre(); liste(); }
async function liste() {
  titre("Mes signalements");
  // Ce qui est nouveau est montré une fois, puis la pastille disparaît.
  // « Vous êtes référent ! » : on va droit aux nouveaux outils, pas à la liste (16/12).
  if (memoire().notif === "referent") { FEN.hidden = true; document.documentElement.classList.remove("modal-ouverte"); dispatchEvent(new CustomEvent("pav-aller-referent")); return; }
  const m0 = memoire(), vus = new Set(m0.liste.filter(s => s.nouveau).map(s => s.cle || s.id)), notif = m0.notif, notifCode = m0.notifCode;
  if (vus.size || notif) { m0.liste.forEach(s => delete s.nouveau); delete m0.notif; delete m0.notifCode; garder(m0); if (SUIVI) SUIVI(); }
  const bandeau = notif === "referent" ? `<div class="sg-bravo"><b>🎉 La mairie a accepté : vous êtes référent !</b> ${notifCode ? `<button type="button" class="al-publier" data-ouvrir-ref>Ouvrir mes outils de référent</button>` : "Vos outils sont dans l'appli, sous « Mes outils »."}</div>`
    : notif === "refcode" ? `<div class="sg-bravo"><b>🎉 La mairie a accepté : vous êtes référent !</b> Demandez-lui votre code d'accès pour ouvrir « Mes outils ».</div>`
    : notif === "refus" ? `<div class="sg-bravo">La mairie ne donne pas suite à votre demande de référent pour le moment. Merci pour votre proposition !</div>` : "";
  const dessiner = note => {
    const l = memoire().liste;
    ZONE.innerHTML = bandeau + (note ? `<p class="petit al-aide" data-note>${esc(note)}</p>` : "")
      + (l.length ? l.map(s => `<div class="sg-ligne${vus.has(s.cle || s.id) ? " sg-nouveau" : ""}"><div class="sg-photos"><img alt="" src="${esc(s.vignette || "")}">${s.vignette_apres ? `<img alt="Après" src="${esc(s.vignette_apres)}">` : s.vig_apres && s.id ? `<img alt="Après" data-vig="apres:${esc(s.id)}">` : ""}</div>`
        + `<div class="sg-txt"><b>${esc(s.nom || s.categorie)}</b><span class="petit">${esc(s.adresse || "")}${s.adresse ? " · " : ""}${esc(new Date(s.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }))}${s.id ? " · n° " + esc(s.id) : ""}</span>`
        + (s.message ? `<span class="sg-mot">« ${esc(s.message)} »</span>` : "")
        + (s.agent && s.id && (s.etat === "recu" || s.etat === "encours") ? blocTraiter(s.cle, s.etat) : "")
        + (s.etat === "recu" || s.etat === "attente" ? `<button type="button" class="lien-clair sg-lien sg-annuler" data-annuler="${esc(s.cle)}">${s.etat === "attente" ? "Supprimer (pas encore parti)" : "Annuler"}</button><span class="petit" data-amsg></span>` : "")
        + (s.etat === "encours" ? `<button type="button" class="lien-clair sg-lien sg-annuler" data-oter="${esc(s.cle)}">Retirer de ce téléphone</button>` : "") + `</div>`
        + `<span class="sg-etat et-${esc(s.etat)}">${esc(s.etat === "transmis" && s.transmis ? "Transmis : " + s.transmis : ETATS[s.etat] || "")}</span></div>`).join("")
        : `<p class="petit al-aide">Aucun signalement envoyé depuis ce téléphone.</p>`)
      + (l.some(finis) ? `<p class="sg-effacer"><button type="button" class="lien-clair sg-lien sg-annuler" data-effacer>Effacer l'historique (${l.filter(finis).length} terminé${l.filter(finis).length > 1 ? "s" : ""})</button></p>` : "");
    ZONE.querySelectorAll("[data-annuler]").forEach(a => a.onclick = () => confirmerAnnulation(a, a.nextElementSibling, () => dessiner("")));
    // Pris en charge (31/12, LAURENT) : ne peut plus être annulé, mais peut quitter ce téléphone ; la mairie continue de s'en occuper.
    ZONE.querySelectorAll("[data-oter]").forEach(a => a.onclick = () => confirmer(a, "Retirer ce signalement de ce téléphone ? La mairie continue de s'en occuper, mais vous ne verrez plus la suite ici.", "Oui, retirer", () => {
      const m = memoire(); m.liste = m.liste.filter(x => x.cle !== a.dataset.oter); garder(m); dessiner("Retiré de ce téléphone."); if (SUIVI) SUIVI();
    }));
    brancherTraiter(() => dessiner(""));
    const bo = ZONE.querySelector("[data-ouvrir-ref]");
    if (bo) bo.onclick = () => { acces.passer(notifCode); location.reload(); };
    if (referentsOuverts() && !AGENT) { ZONE.insertAdjacentHTML("beforeend", `<div class="sg-devenir"><button type="button" class="al-publier" data-referent>🙋 Devenir référent de mon quartier</button><span class="petit">Accès tout de suite · 🏆 challenge du mois</span></div>`);
      const bl = ZONE.querySelector("[data-referent]"); bl.onclick = () => { const p = bl.parentElement; p.outerHTML = blocInvitation(); brancherInvitation({}); const i = ZONE.querySelector("[data-ref-form] [name=prenom]"); if (i) { i.scrollIntoView({ block: "center" }); i.focus(); } }; }
    const ef = ZONE.querySelector("[data-effacer]");
    if (ef) ef.onclick = () => confirmer(ef, "Effacer les signalements terminés de ce téléphone ? Ceux en cours restent.", "Oui, effacer", () => {
      const m = memoire(); m.liste = m.liste.filter(x => !finis(x)); garder(m); dessiner("Historique effacé de ce téléphone (les signalements en cours restent)."); if (SUIVI) SUIVI();
    });
  };
  // Question « Oui, effacer / Non, garder » ouverte pendant la mise à jour : ne pas la faire disparaître sous le doigt.
  const actualiser = note => { if (!ZONE.querySelector(".sg-conf")) return dessiner(note); const n = ZONE.querySelector("[data-note]"); if (n) n.textContent = note; };
  dessiner("Mise à jour…");
  await vider(CONF);
  const m = memoire(), ids = m.liste.filter(s => s.id && !["regle", "refuse", "annule", "retire"].includes(s.etat) || (s.etat === "regle" && !s.vignette_apres && !s.vig_apres && s.id)).map(s => s.id);
  if (!ids.length) { actualiser(""); return; }
  try {
    await relire(m.appareil, ids, false);
    actualiser(""); if (SUIVI) SUIVI();
  } catch (e) { actualiser(e.message); }
}

/* Lien ?ouvrir=referent (encart « Devenez référent » de la météo des points de tri, 19/12) :
   l'invitation seule, prénom prêt à saisir. Demande déjà partie ou déjà référent : on le dit. */
export function devenirReferent(conf) {
  CONF = conf || CONF; fenetre(); titre("Devenir référent de mon quartier");
  if (!(CONF.signalements && CONF.signalements.referents !== false)) {
    ZONE.innerHTML = `<div class="sg-merci"><p>La mairie ne prend pas de nouveaux référents par l'appli pour le moment. Vous pouvez la contacter directement.</p></div>`; return;
  }
  if (!referentsOuverts()) {
    let v = ""; try { v = localStorage.getItem(cleRef()) || ""; } catch {}
    ZONE.innerHTML = `<div class="sg-merci"><p>${v === "referent" ? "Vous êtes déjà référent : vos outils sont dans « Mes outils »." : "Votre demande est bien partie. Dès que la mairie l'accepte, votre accès s'ouvre tout seul dans cette appli (🔔)."}</p></div>`; return;
  }
  ZONE.innerHTML = blocInvitation(true); brancherInvitation({});
  const i = ZONE.querySelector("[data-ref-form] [name=prenom]"); if (i) setTimeout(() => i.focus(), 250);
  // Place sous le formulaire : le bouton peut remonter au-dessus du clavier.
  ZONE.insertAdjacentHTML("beforeend", '<div aria-hidden="true" style="height:45vh"></div>');
}
/* Raccourci ?ouvrir=signaler : le navigateur exige un appui pour ouvrir l'appareil photo. */
export function depart(conf) {
  CONF = conf || CONF; fenetre(); titre("Signaler un problème");
  ZONE.innerHTML = `<div class="sg-merci"><p>Prenez le problème en photo : la position est ajoutée toute seule.</p><button type="button" class="al-publier" data-photo>Prendre la photo</button></div>`;
  ZONE.querySelector("[data-photo]").onclick = () => { FEN.hidden = true; document.documentElement.classList.remove("modal-ouverte"); photo(CONF); };
}
