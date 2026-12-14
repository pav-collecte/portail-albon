/* « Signaler un problème » (habitants) : une photo, la position prise toute seule, la catégorie = envoyé.
 * Pas de compte, pas de nom. Le téléphone garde un identifiant au hasard (« appareil ») qui sert de clé pour suivre
 * SES signalements (Mes signalements) et pour compter les habitants différents qui signalent le même problème.
 * Sans réseau : le signalement attend sur l'appareil (IndexedDB) et part tout seul au retour du réseau.
 * Réglages par commune (console → Appli mairie → Signalements) : config.json → signalements { endpoint, categories }. */
import { appelSignal } from "./serveur.js";

const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const CATEGORIES = [
  { id: "route", nom: "Route, trottoir" }, { id: "eclairage", nom: "Éclairage" }, { id: "depot", nom: "Dépôt sauvage" },
  { id: "tri", nom: "Point de tri" }, { id: "vegetation", nom: "Arbre, végétation" }, { id: "autre", nom: "Autre" },
];
export const ETATS = { attente: "Pas encore parti", recu: "Reçu", encours: "Pris en charge", regle: "Réglé", transmis: "Transmis", refuse: "Clos" };
export const categories = conf => {
  const l = conf && conf.signalements && Array.isArray(conf.signalements.categories) ? conf.signalements.categories.filter(c => c && /^[a-z0-9-]{1,30}$/.test(c.id) && c.nom) : [];
  return l.length ? l.slice(0, 8) : CATEGORIES;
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
    try { const r = await appelSignal("signalement_envoyer", x.corps); noter(x.cle, r); await file("effacer", x.cle); }
    catch (e) { if (e.definitif) { await file("effacer", x.cle).catch(() => {}); noter(x.cle, { ok: false, message: e.message }); } else break; }
  }
}
function noter(cleLocale, r) {
  const m = memoire(), s = m.liste.find(x => x.cle === cleLocale); if (!s) return;
  if (r && r.ok) Object.assign(s, { id: r.id, etat: "recu", compteur: r.compteur || 1 }); else Object.assign(s, { etat: "refuse", message: (r && r.message) || "Non envoyé." });
  garder(m);
}

/* ── Photo : réduite dans le navigateur (photo 1600 px pour la mairie, vignette 320 px pour les listes) ── */
async function reduire(fichier, cote, qualite) {
  const url = URL.createObjectURL(fichier);
  try {
    const im = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error("Photo illisible.")); i.src = url; });
    const k = Math.min(1, cote / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", qualite);
  } finally { URL.revokeObjectURL(url); }
}

/* ── Position : demandée dès l'appui sur la tuile, la meilleure des 20 premières secondes ── */
function suivrePosition() {
  POS = null;
  if (!navigator.geolocation) return () => {};
  const id = navigator.geolocation.watchPosition(p => { if (!POS || p.coords.accuracy < POS.precision) POS = { lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6), precision: Math.round(p.coords.accuracy) }; maj(); },
    () => { POS = POS || { refus: true }; maj(); }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
  const fin = () => navigator.geolocation.clearWatch(id); setTimeout(fin, 20000); return fin;
}
let maj = () => {};

/* Adresse lisible (Base Adresse Nationale), seulement pour rassurer l'habitant : le serveur refait le calcul. */
async function adresse(p) {
  try {
    const r = await fetch(`https://api-adresse.data.gouv.fr/reverse/?lon=${p.lon}&lat=${p.lat}&limit=1`).then(x => x.json());
    const f = r && r.features && r.features[0]; return f ? { rue: f.properties.name, ville: f.properties.city } : null;
  } catch { return null; }
}

/* ── Fenêtre ── */
function fenetre() {
  FEN = document.getElementById("fen-signal"); ZONE = FEN.querySelector("[data-zone]");
  const avant = document.activeElement;
  const touche = e => { if (e.key === "Escape") fermer(); };
  const fermer = () => { FEN.hidden = true; document.documentElement.classList.remove("modal-ouverte"); document.removeEventListener("keydown", touche); maj = () => {}; if (avant && avant.focus) avant.focus(); };
  FEN.querySelector("[data-fermer]").onclick = fermer;
  FEN.onclick = e => { if (e.target === FEN) fermer(); };
  document.addEventListener("keydown", touche);
  FEN.hidden = false; document.documentElement.classList.add("modal-ouverte");
  return fermer;
}
const titre = t => { FEN.querySelector("h2").textContent = t; };

/* Appui sur la tuile : l'appareil photo s'ouvre tout de suite (même geste), la position est cherchée en même temps. */
export function photo(conf) {
  CONF = conf || CONF;
  const entree = document.createElement("input");
  entree.type = "file"; entree.accept = "image/*"; entree.setAttribute("capture", "environment");
  entree.style.display = "none"; document.body.appendChild(entree);
  const finPos = suivrePosition();
  entree.onchange = () => { const f = entree.files && entree.files[0]; entree.remove(); if (f) choisir(f); else finPos(); };
  entree.click();
}

async function choisir(fichier) {
  fenetre(); titre("Signaler un problème");
  ZONE.innerHTML = `<p class="petit al-aide">Préparation de la photo…</p>`;
  let grande, vignette;
  try { [grande, vignette] = await Promise.all([reduire(fichier, 1600, .8), reduire(fichier, 320, .6)]); }
  catch (e) { ZONE.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p>`; return; }
  let mot = false, adr = null, demande = false;
  const cats = categories(CONF);
  ZONE.innerHTML = `<div class="sg-tete"><img class="sg-vignette" alt="Votre photo" src="${vignette}"><div class="sg-ou" data-ou aria-live="polite"></div></div>
    <h3 class="sg-q">C'est quoi ?</h3>
    <div class="sg-cats">${cats.map(c => `<button type="button" class="sg-cat" data-cat="${esc(c.id)}">${esc(c.nom)}</button>`).join("")}</div>
    <p class="petit al-aide" data-aide>Un appui sur la catégorie et c'est envoyé.</p>
    <button type="button" class="lien-clair sg-lien" data-mot>+ Ajouter un mot (facultatif)</button>
    <div data-zone-mot hidden><label class="petit">Votre message<textarea data-texte rows="3" maxlength="500" placeholder="Ex. : trou profond, dangereux pour les vélos"></textarea></label></div>
    <div data-zone-lieu hidden><label class="petit">Où est-ce ? (position introuvable)<input data-lieu maxlength="160" placeholder="Rue, lieu-dit, repère…"></label></div>
    <p class="al-msg ko" data-erreur hidden></p>
    <button type="button" class="al-publier" data-envoyer hidden>Envoyer</button>
    <p class="petit al-aide sg-rgpd">Aucun nom n'est demandé. La photo et le lieu servent seulement à la mairie pour intervenir, puis sont effacés. Évitez de photographier des personnes.</p>`;
  const ou = ZONE.querySelector("[data-ou]"), err = ZONE.querySelector("[data-erreur]");
  maj = () => {
    if (POS && POS.lat) {
      ou.innerHTML = `<b>${esc(adr ? adr.rue : "Position prise")}</b><span class="petit">${adr ? esc(adr.ville) + " · " : ""}précision ${POS.precision} m</span>`;
      ZONE.querySelector("[data-zone-lieu]").hidden = true;
      if (!adr && !demande) { demande = true; adresse(POS).then(a => { adr = a; maj(); }); }
    } else if (POS && POS.refus) { ou.innerHTML = `<b>Position introuvable</b><span class="petit">Dites où c'est, en une ligne.</span>`; ZONE.querySelector("[data-zone-lieu]").hidden = false; }
    else ou.innerHTML = `<b>Recherche de la position…</b><span class="petit">Restez sur place un instant.</span>`;
  };
  maj();
  let choisie = "";
  const envoyerAvec = async cat => {
    const lieu = ZONE.querySelector("[data-lieu]").value.trim();
    if (!(POS && POS.lat) && lieu.length < 3) { ZONE.querySelector("[data-zone-lieu]").hidden = false; err.hidden = false; err.textContent = POS && POS.refus ? "Indiquez où c'est (rue, lieu)." : "La position arrive : réessayez dans un instant, ou indiquez où c'est."; ZONE.querySelector("[data-zone-lieu]").hidden = false; return; }
    await envoyer({ categorie: cat, photo: grande, vignette, commentaire: ZONE.querySelector("[data-texte]").value.trim(), lieu, adresse: adr ? adr.rue : "" });
  };
  ZONE.querySelectorAll("[data-cat]").forEach(b => b.onclick = () => {
    if (!mot) return envoyerAvec(b.dataset.cat);
    choisie = b.dataset.cat; ZONE.querySelectorAll("[data-cat]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  });
  ZONE.querySelector("[data-mot]").onclick = e => {
    mot = true; e.target.hidden = true; ZONE.querySelector("[data-zone-mot]").hidden = false; ZONE.querySelector("[data-envoyer]").hidden = false;
    ZONE.querySelector("[data-aide]").textContent = "Choisissez la catégorie, écrivez votre mot, puis « Envoyer ».";
    ZONE.querySelector("[data-texte]").focus();
  };
  ZONE.querySelector("[data-envoyer]").onclick = () => { if (!choisie) { err.hidden = false; err.textContent = "Choisissez d'abord la catégorie."; return; } envoyerAvec(choisie); };
}

async function envoyer(s) {
  const m = memoire(), nom = (categories(CONF).find(c => c.id === s.categorie) || {}).nom || "";
  const corps = { appareil: m.appareil, categorie: s.categorie, photo: s.photo, vignette: s.vignette, commentaire: s.commentaire, lieu: s.lieu,
    lat: POS && POS.lat, lon: POS && POS.lon, precision: POS && POS.precision };
  const local = { cle: "l" + Date.now(), id: "", categorie: s.categorie, nom, adresse: s.adresse || s.lieu, date: new Date().toISOString(), vignette: s.vignette, etat: "attente" };
  m.liste.unshift(local); m.liste = m.liste.slice(0, 30); garder(m);
  maj = () => {};
  ZONE.innerHTML = `<p class="petit al-aide">Envoi…</p>`;
  let r;
  try { r = await appelSignal("signalement_envoyer", corps); }
  catch (e) {
    if (e.definitif) { m.liste = m.liste.filter(x => x !== local && x.cle !== local.cle); garder(m); ZONE.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p>`; return; }
    try { await file("mettre", { cle: local.cle, corps }); } catch {}
    ZONE.innerHTML = `<div class="sg-merci"><h3>Pas de réseau</h3><p>Votre signalement est gardé sur ce téléphone. Il partira tout seul dès que le réseau revient.</p>${boutonsFin()}</div>`;
    brancherFin(); return;
  }
  noter(local.cle, r);
  ZONE.innerHTML = `<div class="sg-merci"><svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#2E7D4F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7 12.5l3.2 3.2L17 9"/></svg>
    <h3>Merci, c'est envoyé</h3>
    <p>${r.compteur > 1 ? `Ce problème avait déjà été signalé : votre envoi <b>renforce l'alerte</b> (${r.compteur} habitants).` : `Signalement <b>n° ${esc(r.id)}</b> transmis à la mairie.`}</p>
    <form class="sg-prevenir" data-prevenir><label class="petit">Être prévenu par e-mail quand c'est réglé (facultatif)<input type="email" name="email" autocomplete="email" placeholder="vous@exemple.fr"></label><button type="submit" class="second">Me prévenir</button><span class="petit" data-pmsg></span></form>
    ${boutonsFin()}</div>`;
  const f = ZONE.querySelector("[data-prevenir]");
  f.onsubmit = async e => {
    e.preventDefault(); const em = f.email.value.trim(), msg = f.querySelector("[data-pmsg]");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { msg.textContent = "Adresse e-mail incomplète."; return; }
    msg.textContent = "…";
    try { await appelSignal("signalement_prevenir", { appareil: m.appareil, id: r.id, email: em }); f.innerHTML = `<p class="petit">C'est noté : un e-mail vous préviendra, avec un lien vers l'appli. Votre adresse est effacée avec le signalement.</p>`; }
    catch (x) { msg.textContent = x.message; }
  };
  brancherFin();
}
const boutonsFin = () => `<div class="sg-fin"><button type="button" class="second" data-mes>Mes signalements</button><button type="button" class="al-publier" data-ok>Terminé</button></div>`;
function brancherFin() {
  ZONE.querySelector("[data-ok]").onclick = () => FEN.querySelector("[data-fermer]").click();
  ZONE.querySelector("[data-mes]").onclick = () => liste();
  if (SUIVI) SUIVI();
}

/* ── Mes signalements : gardés sur ce téléphone, état relu sur le serveur ── */
export function ouvrirMes(conf, onChange) { CONF = conf || CONF; SUIVI = onChange || SUIVI; fenetre(); liste(); }
async function liste() {
  titre("Mes signalements");
  const dessiner = note => {
    const l = memoire().liste;
    ZONE.innerHTML = (note ? `<p class="petit al-aide">${esc(note)}</p>` : "")
      + (l.length ? l.map(s => `<div class="sg-ligne"><div class="sg-photos"><img alt="" src="${esc(s.vignette || "")}">${s.vignette_apres ? `<img alt="Après" src="${esc(s.vignette_apres)}">` : ""}</div>`
        + `<div class="sg-txt"><b>${esc(s.nom || s.categorie)}</b><span class="petit">${esc(s.adresse || "")}${s.adresse ? " · " : ""}${esc(new Date(s.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }))}${s.id ? " · n° " + esc(s.id) : ""}</span>`
        + (s.message ? `<span class="sg-mot">« ${esc(s.message)} »</span>` : "") + `</div>`
        + `<span class="sg-etat et-${esc(s.etat)}">${esc(s.etat === "transmis" && s.transmis ? "Transmis : " + s.transmis : ETATS[s.etat] || "")}</span></div>`).join("")
        : `<p class="petit al-aide">Aucun signalement envoyé depuis ce téléphone.</p>`);
  };
  dessiner("Mise à jour…");
  await vider(CONF);
  const m = memoire(), ids = m.liste.filter(s => s.id && !["regle", "refuse"].includes(s.etat) || (s.etat === "regle" && !s.vignette_apres && s.id)).map(s => s.id);
  if (!ids.length) { dessiner(""); return; }
  try {
    const r = await appelSignal("signalement_suivi", { appareil: m.appareil, ids });
    (r.signalements || []).forEach(x => { const s = m.liste.find(y => y.id === x.id); if (s) Object.assign(s, { etat: x.etat, message: x.message || "", transmis: x.transmis || "", compteur: x.compteur, vignette_apres: x.vignette_apres || s.vignette_apres || "" }); });
    garder(m); dessiner(""); if (SUIVI) SUIVI();
  } catch (e) { dessiner(e.message); }
}

/* Raccourci ?ouvrir=signaler : le navigateur exige un appui pour ouvrir l'appareil photo. */
export function depart(conf) {
  CONF = conf || CONF; fenetre(); titre("Signaler un problème");
  ZONE.innerHTML = `<div class="sg-merci"><p>Prenez le problème en photo : la position est ajoutée toute seule.</p><button type="button" class="al-publier" data-photo>Prendre la photo</button></div>`;
  ZONE.querySelector("[data-photo]").onclick = () => { FEN.hidden = true; document.documentElement.classList.remove("modal-ouverte"); photo(CONF); };
}
