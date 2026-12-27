/* Dialogue avec les référents de quartier (15/12, demande de sixtine « comme un Teams ») : un fil PRIVÉ par référent
 * avec la mairie (choix de sixtine : confidentialité). Bulles, photo ou PDF en pièce jointe, pastille des messages non lus.
 *   Référent : tuile « Dialogue avec la mairie » de son Espace référent → son fil avec la mairie.
 *   Équipe (droit Signalements) : tuile « Dialogue avec les référents » → une conversation par référent, on répond dans le fil.
 * Pas d'e-mail : tout passe par l'appli (le fil est relu toutes les 20 s tant qu'il est ouvert, et à chaque ouverture). */
import { jaugeCarte } from "./jauge.js";
import { appelSignal, vignettesAuFil } from "./serveur.js";

const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const lienTexte = t => esc(t).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
let FEN, FIL, FORM, JOINT, TITRE, RETOUR, CODE = "", MODE = "referent", REF = null, MSGS = [], PJ = null, MINUTERIE = 0, EN_COURS = false, LU = "", COMMUNE = "";
/* Avatars façon Teams (16/12, sixtine « pas assez Teams ») : initiales sur une couleur propre à chaque personne ; la mairie = 🏛️. */
const TEINTES = ["#6264A7", "#C4314B", "#0F7B6C", "#CA5010", "#8764B8", "#038387", "#986F0B", "#4F6BED", "#B4009E", "#2E7D4F"];
const initiales = n => String(n || "?").trim().split(/[\s-]+/).filter(Boolean).slice(0, 2).map(x => x.charAt(0).toUpperCase()).join("") || "?";
const teinte = n => { let h = 0; for (const c of String(n || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TEINTES[h % TEINTES.length]; };
const avatar = (nom, mairie, petit) => mairie ? `<span class="msg-av mairie${petit ? " petit" : ""}" aria-hidden="true">🏛️</span>`
  : `<span class="msg-av${petit ? " petit" : ""}" style="background:${teinte(nom)}" aria-hidden="true">${esc(initiales(nom))}</span>`;
const jourDe = s => { const d = new Date(s); if (isNaN(d)) return ""; const a = new Date(); const hier = new Date(a); hier.setDate(a.getDate() - 1);
  if (d.toDateString() === a.toDateString()) return "Aujourd'hui"; if (d.toDateString() === hier.toDateString()) return "Hier";
  const t = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }); return t.charAt(0).toUpperCase() + t.slice(1); };
const hm = s => { const d = new Date(s); return isNaN(d) ? "" : d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); };
const deLa = c => c ? (/^[aeiouyéèh]/i.test(c) ? " d'" : " de ") + c : "";
const EMOJIS = ["👍", "😊", "🙏", "👏", "😂", "😮", "❤️", "✅", "⚠️", "🗑️", "🚧", "💡", "📸", "📍", "👋", "🎉"];
function enTete(titre, sous, av) { TITRE.innerHTML = (av || "") + `<span class="msg-tete-txt"><span>${esc(titre)}</span>${sous ? `<small>${esc(sous)}</small>` : ""}</span>`; }

const heure = s => { const d = new Date(s); if (isNaN(d)) return "";
  const h = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return new Date().toDateString() === d.toDateString() ? h : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + " " + h; };

function preparer(titre) {
  if (FIL) FIL.classList.remove("avec-carte");
  FEN = document.getElementById("fen-messages"); FIL = FEN.querySelector("[data-fil]"); vignettesAuFil(FIL, k => appelSignal("vignette", MODE === "referent" ? { code: CODE, id: k.slice(4) } : { code: CODE, quoi: "msg", id: k.slice(4) })); FORM = FEN.querySelector("[data-form]");
  JOINT = FEN.querySelector("[data-joint]"); TITRE = FEN.querySelector("h2"); RETOUR = FEN.querySelector("[data-retour]");
  enTete(titre);
  const avant = document.activeElement;
  const touche = e => { if (e.key === "Escape") fermer(); };
  const fermer = () => { FEN.hidden = true; clearInterval(MINUTERIE); document.documentElement.classList.remove("modal-ouverte"); document.removeEventListener("keydown", touche);
    if (avant && avant.focus) avant.focus(); dispatchEvent(new Event("pav-messages")); };
  FEN.querySelector("[data-fermer]").onclick = fermer;
  FEN.onclick = e => { if (e.target === FEN) fermer(); };
  document.addEventListener("keydown", touche);
  FEN.hidden = false; document.documentElement.classList.add("modal-ouverte");
  brancherSaisie();
}

/* ── Référent : son fil avec la mairie ── */
export function ouvrirReferent(code, conf) {
  CODE = code; MODE = "referent"; REF = null;
  const c = conf && conf.commune && conf.commune.nom; COMMUNE = c || "";
  preparer("Mairie" + (c ? " d'" + c : ""));
  enTete("Mairie" + deLa(c), "Votre fil privé avec l'équipe", avatar("", true));
  RETOUR.hidden = true; FORM.hidden = false;
  FIL.innerHTML = `<p class="bulle attente">Lecture des messages…</p>`;
  lireFil(true, c);
  MINUTERIE = setInterval(() => { if (!document.hidden) lireFil(false, c); }, 20000);
}

/* ── Équipe : conversations des référents ── */
export function ouvrirEquipe(code) {
  CODE = code; MODE = "equipe"; REF = null;
  preparer("Dialogue avec les référents quartiers");
  conversations();
}

async function conversations() {
  FIL.classList.remove("avec-carte");
  clearInterval(MINUTERIE); REF = null; MSGS = [];
  enTete("Dialogue avec les référents quartiers", "Un fil privé par référent"); RETOUR.hidden = true; FORM.hidden = true; JOINT.hidden = true;
  FIL.innerHTML = `<p class="bulle attente">Lecture des conversations…</p>`;
  let r; try { r = await appelSignal("messages_conversations", { code: CODE }); } catch (e) { FIL.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p>`; return; }
  const l = r.conversations || [];
  FIL.innerHTML = l.length ? `<p class="petit al-aide">Un fil privé par référent : lui seul et l'équipe de la mairie le voient.</p>` + l.map(c => `<button type="button" class="msg-conv${c.nonlus ? " nonlu" : ""}" data-ref="${esc(c.ref)}">`
      + avatar(c.nom)
      + `<span class="msg-conv-txt"><b>${esc(c.nom)}</b>${c.adresse ? `<span class="petit">${esc(c.adresse)}</span>` : ""}`
      + `<span class="msg-apercu">${c.dernier ? (c.dernier.de === "mairie" ? "Vous : " : "") + esc(c.dernier.texte) : "<i>Pas encore de message : écrivez-lui !</i>"}</span></span>`
      + `<span class="msg-conv-droite">${c.dernier ? `<span class="petit">${esc(heure(c.dernier.date))}</span>` : ""}${c.nonlus ? `<span class="msg-nb">${c.nonlus}</span>` : ""}</span></button>`).join("")
    : `<p class="petit al-aide">Aucun référent de quartier pour l'instant. Les habitants peuvent le devenir après un signalement ; vous acceptez leur demande dans l'écran Signalements.</p>`;
  if (l.some(aPlace)) FIL.insertAdjacentHTML("afterbegin", `<div class="msg-vues"><button type="button" class="actif" aria-pressed="true">☰ Liste</button><button type="button" data-voir-carte aria-pressed="false">🗺️ Carte des quartiers</button></div>`);
  const vc = FIL.querySelector("[data-voir-carte]"); if (vc) vc.onclick = () => carteQuartiers(l, null);
  FIL.querySelectorAll("[data-ref]").forEach(b => b.onclick = () => ouvrirConv(l.find(x => x.ref === b.dataset.ref)));
}
function ouvrirConv(c) {
  FIL.classList.remove("avec-carte");
  REF = c; clearInterval(MINUTERIE);
  enTete(c.nom, "Référent de quartier" + (c.adresse ? " · " + c.adresse : ""), avatar(c.nom, false, true)); RETOUR.hidden = false; FORM.hidden = false;
  if (aPlace(c)) TITRE.insertAdjacentHTML("beforeend", `<button type="button" class="msg-quartier" data-quartier title="Voir son quartier" aria-label="Voir son quartier sur la carte">🗺️</button>`);
  const q = TITRE.querySelector("[data-quartier]"); if (q) q.onclick = () => carteQuartiers([c], c);
  RETOUR.onclick = () => { dispatchEvent(new Event("pav-messages")); conversations(); };
  FIL.innerHTML = `<p class="bulle attente">Lecture des messages…</p>`;
  lireFil(true);
  MINUTERIE = setInterval(() => { if (!document.hidden) lireFil(false); }, 20000);
}

/* Carte des quartiers (17/12, sixtine : « une carte pour bien voir son quartier », « un cercle de couverture paramétrable ») :
 * chaque référent = un cercle de sa couleur autour de l'adresse de son quartier, rayon réglé dans la console (sinon celui de la commune, 800 m par défaut).
 * Un appui sur un cercle ouvre son fil. Depuis un fil : la carte de ce seul référent, « Retour » revient aux messages. */
const RAYON_DEFAUT = 800;
const aPlace = c => c && isFinite(+c.lat) && isFinite(+c.lon) && (+c.lat || +c.lon);
const chargeCarte = (src, css) => new Promise((ok, ko) => {
  if (css) { if (!document.querySelector(`link[href="${src}"]`)) { const k = document.createElement("link"); k.rel = "stylesheet"; k.href = src; document.head.appendChild(k); } return ok(); }
  if (window.L) return ok(); const t = document.createElement("script"); t.src = src; t.onload = ok; t.onerror = () => ko(new Error("Carte indisponible (réseau).")); document.head.appendChild(t);
});
async function carteQuartiers(liste, seul) {
  clearInterval(MINUTERIE); FORM.hidden = true; JOINT.hidden = true;
  const refs = liste.filter(aPlace);
  if (!seul) { enTete("Carte des quartiers", refs.length + " référent" + (refs.length > 1 ? "s" : "") + " · appuyez sur un cercle"); RETOUR.hidden = false; RETOUR.onclick = () => conversations(); }
  else RETOUR.onclick = () => { RETOUR.onclick = () => { dispatchEvent(new Event("pav-messages")); conversations(); }; ouvrirConv(seul); };
  FIL.classList.add("avec-carte");
  FIL.innerHTML = `<div class="msg-carte" data-carte></div><div class="msg-legende">${refs.map(c => `<button type="button" data-ref="${esc(c.ref)}"><span style="background:${teinte(c.nom)}"></span>${esc(c.nom)} <small>${esc(rayonTxt(c))}</small></button>`).join("")}</div>`;
  const z = FIL.querySelector("[data-carte]"), jauge = jaugeCarte(z);
  try { await chargeCarte("leaflet.css", true); await chargeCarte("leaflet.js"); } catch (e) { jauge.retirer(); z.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p>`; return; }
  if (!z.isConnected) return jauge.retirer();   // écran quitté pendant le chargement
  const L = window.L;
  const m = L.map(z, { zoomControl: true, attributionControl: true });
  if (refs.length) m.setView([+refs[0].lat, +refs[0].lon], 15);
  jauge.suivre(L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" })).addTo(m);
  const groupe = L.featureGroup().addTo(m);
  refs.forEach(c => {
    const coul = teinte(c.nom), r = +c.rayon > 0 ? +c.rayon : RAYON_DEFAUT;
    const cercle = L.circle([+c.lat, +c.lon], { radius: r, color: coul, weight: 2, fillColor: coul, fillOpacity: .18 }).addTo(groupe);
    L.circleMarker([+c.lat, +c.lon], { radius: 5, color: "#fff", weight: 2, fillColor: coul, fillOpacity: 1 }).addTo(groupe)
      .bindTooltip(esc(c.nom), { permanent: true, direction: "top", offset: [0, -6], className: "msg-etiquette" });
    if (!seul) cercle.on("click", () => ouvrirConv(c));
  });
  setTimeout(() => { m.invalidateSize(); if (refs.length) m.fitBounds(groupe.getBounds(), { padding: [20, 20], maxZoom: 17 }); }, 60);
  FIL.querySelectorAll(".msg-legende [data-ref]").forEach(b => b.onclick = () => { if (!seul) ouvrirConv(refs.find(x => x.ref === b.dataset.ref)); else { const c = seul; m.fitBounds(groupe.getBounds(), { padding: [20, 20], maxZoom: 17 }); return c; } });
}
const rayonTxt = c => { const r = +c.rayon > 0 ? +c.rayon : RAYON_DEFAUT; return r >= 1000 ? (r / 1000).toLocaleString("fr-FR") + " km" : r + " m"; };

async function lireFil(premier, commune) {
  if (EN_COURS) return;
  let r;
  try { r = MODE === "referent" ? await appelSignal("messages_liste", { code: CODE }) : await appelSignal("messages_fil", { code: CODE, ref: REF.ref }); }
  catch (e) { if (premier) FIL.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p>`; return; }
  const l = r.messages || [];
  if (!premier && l.length === MSGS.length && (l[l.length - 1] || {}).id === (MSGS[MSGS.length - 1] || {}).id && (r.lu || "") === LU) return;
  MSGS = l; LU = r.lu || ""; dessiner(commune || r.mairie);
}

const estMoi = m => (MODE === "referent") === (m.de === "referent");
const nomDe = m => m.de === "mairie" ? (MODE === "referent" ? (m.auteur && m.auteur !== "Administrateur" ? m.auteur + " · Mairie" : "Mairie") : (m.auteur || "Mairie")) : (m.auteur || (REF && REF.nom) || "Référent");
/* Une bulle façon Teams : les miennes à droite (teinte claire), celles des autres à gauche avec avatar, nom et heure.
 * Messages qui se suivent (même personne, moins de 5 min) : groupés sous le même en-tête. */
function bulle(m, suite, dernierMoi) {
  const moi = estMoi(m);
  const pj = !m.pj ? "" : m.pj_type === "image/jpeg"
    ? `<button type="button" class="msg-photo" data-pj="${esc(m.id)}" data-type="image/jpeg" data-nom="${esc(m.pj_nom)}" aria-label="Voir la photo"><img alt="" src="${esc(m.vignette || "")}"${m.vig && !m.vignette ? ` data-vig="msg:${esc(m.id)}"` : ""}></button>`
    : `<button type="button" class="msg-doc" data-pj="${esc(m.id)}" data-type="${esc(m.pj_type)}" data-nom="${esc(m.pj_nom)}"><span class="msg-doc-ico" aria-hidden="true">PDF</span><span>${esc(m.pj_nom || "document.pdf")}<small>Toucher pour ouvrir</small></span></button>`;
  const tete = suite ? "" : `<span class="msg-meta">${moi ? "" : `<b>${esc(nomDe(m))}</b>`}<span>${esc(hm(m.date))}</span></span>`;
  const etat = dernierMoi ? `<span class="msg-vu${m.attente ? "" : LU && LU >= m.date ? " lu" : ""}">${m.attente ? esc(m.attente) : LU && LU >= m.date ? "✓✓ Vu" : "✓ Envoyé"}</span>` : "";
  return `<div class="msg-ligne ${moi ? "moi" : "eux"}${suite ? " suite" : ""}">${moi ? "" : suite ? `<span class="msg-av vide"></span>` : avatar(nomDe(m), m.de === "mairie" && MODE === "referent")}`
    + `<div class="msg-col">${tete}<div class="msg-bulle">${pj}${m.texte ? `<span class="msg-texte">${lienTexte(m.texte)}</span>` : ""}</div>${etat}</div></div>`;
}
function dessiner(commune) {
  const intro = MODE === "referent"
    ? `<div class="msg-accueil">${avatar("", true)}<p><b>Votre fil avec la mairie${esc(deLa(commune))}</b><br>Posez vos questions, envoyez une photo. Seule l'équipe de la mairie lit ce fil.</p></div>`
    : `<div class="msg-accueil">${avatar(REF.nom)}<p><b>${esc(REF.nom)}</b>, référent de quartier${REF.adresse ? "<br>" + esc(REF.adresse) : ""}<br><span class="petit">Fil privé : lui seul et l'équipe de la mairie le voient.</span></p></div>`;
  let html = intro, jour = "", prec = null;
  const iMoi = MSGS.map(estMoi).lastIndexOf(true);
  MSGS.forEach((m, i) => {
    const j = jourDe(m.date);
    if (j !== jour) { html += `<div class="msg-jour"><span>${esc(j)}</span></div>`; jour = j; prec = null; }
    const suite = prec && prec.de === m.de && prec.auteur === m.auteur && new Date(m.date) - new Date(prec.date) < 300000;
    html += bulle(m, suite, i === iMoi); prec = m;
  });
  if (!MSGS.length) html += `<p class="msg-vide">${MODE === "referent" ? "👋 Dites bonjour à la mairie !" : "👋 Pas encore de message : écrivez le premier."}</p>`;
  FIL.innerHTML = html;
  FIL.querySelectorAll("[data-pj]").forEach(b => b.onclick = () => ouvrirPj(b));
  FIL.scrollTop = FIL.scrollHeight;
}

/* Pièce jointe : photo en grand dans la fenêtre, PDF ouvert par le téléphone. */
async function ouvrirPj(b) {
  const avant = b.innerHTML; b.disabled = true; if (b.classList.contains("msg-doc")) b.textContent = "Ouverture…";
  try {
    const r = await appelSignal("message_pj", { code: CODE, id: b.dataset.pj });
    if (!r.photo) throw new Error("Pièce jointe introuvable.");
    if (b.dataset.type === "image/jpeg") {
      const z = document.createElement("button"); z.type = "button"; z.className = "msg-zoom"; z.setAttribute("aria-label", "Fermer la photo");
      z.innerHTML = `<img alt="Photo jointe" src="${esc(r.photo)}">`; z.onclick = () => z.remove(); FEN.querySelector(".feuille").appendChild(z);
    } else {
      const bin = atob(r.photo.split(",")[1]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([u8], { type: b.dataset.type || "application/pdf" }));
      const a = document.createElement("a"); a.href = url; a.target = "_blank"; a.rel = "noopener"; a.download = b.dataset.nom || "document.pdf"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  } catch (e) { alerteDouce(e.message); }
  b.disabled = false; b.innerHTML = avant;
}
function alerteDouce(t) { const p = document.createElement("p"); p.className = "al-msg ko"; p.textContent = t; FIL.appendChild(p); FIL.scrollTop = FIL.scrollHeight; setTimeout(() => p.remove(), 5000); }

/* ── Saisie : texte, pièce jointe (photo réduite dans le téléphone, ou PDF de 2,5 Mo au plus), envoi ── */
async function reduire(fichier, cote, qualite) {
  let im = null, url = "";
  try { im = await createImageBitmap(fichier); }
  catch { url = URL.createObjectURL(fichier); im = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error("Photo illisible.")); i.src = url; }); }
  try {
    const w = im.width || im.naturalWidth, h = im.height || im.naturalHeight, k = Math.min(1, cote / Math.max(w, h));
    const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    const d = c.toDataURL("image/jpeg", qualite); c.width = c.height = 0; return d;
  } finally { if (im && im.close) im.close(); if (url) URL.revokeObjectURL(url); }
}
const lireFichier = f => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ko(new Error("Fichier illisible.")); r.readAsDataURL(f); });

function montrerJoint() {
  if (!PJ) { JOINT.hidden = true; JOINT.innerHTML = ""; return; }
  JOINT.hidden = false;
  JOINT.innerHTML = (PJ.vignette ? `<img alt="" src="${esc(PJ.vignette)}">` : `<span class="msg-doc-ico">PDF</span>`) + `<span>${esc(PJ.nom)}</span><button type="button" data-oter aria-label="Retirer la pièce jointe">×</button>`;
  JOINT.querySelector("[data-oter]").onclick = () => { PJ = null; montrerJoint(); };
}

function brancherSaisie() {
  const champ = FORM.querySelector("textarea"), fichier = FORM.querySelector("[data-pj-choisir]"), envoyer = FORM.querySelector("[type=submit]");
  PJ = null; montrerJoint(); champ.value = "";
  const be = FORM.querySelector("[data-emoji]"), pe = FEN.querySelector("[data-emojis]");
  pe.innerHTML = EMOJIS.map(e => `<button type="button">${e}</button>`).join(""); pe.hidden = true;
  be.onclick = () => { pe.hidden = !pe.hidden; };
  pe.querySelectorAll("button").forEach(b => b.onclick = () => { const a = champ.selectionStart ?? champ.value.length; champ.value = champ.value.slice(0, a) + b.textContent + champ.value.slice(champ.selectionEnd ?? a); pe.hidden = true; champ.focus(); });
  champ.oninput = () => { champ.style.height = "auto"; champ.style.height = Math.min(120, champ.scrollHeight) + "px"; };
  champ.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey && matchMedia("(pointer: fine)").matches) { e.preventDefault(); FORM.requestSubmit(); } };
  fichier.onchange = async () => {
    const f = fichier.files[0]; fichier.value = ""; if (!f) return;
    try {
      if (f.type === "application/pdf") {
        if (f.size > 2600000) throw new Error("PDF trop lourd (2,5 Mo au plus).");
        PJ = { pj: await lireFichier(f), nom: f.name, vignette: "" };
      } else if (/^image\//.test(f.type)) {
        PJ = { pj: await reduire(f, 1600, 0.8), vignette: await reduire(f, 320, 0.6), nom: f.name.replace(/\.[^.]+$/, "") + ".jpg" };
      } else throw new Error("Une photo ou un PDF seulement.");
      montrerJoint();
    } catch (e) { alerteDouce(e.message); }
  };
  FORM.onsubmit = async e => {
    e.preventDefault();
    const texte = champ.value.trim(); if (!texte && !PJ) return;
    const joint = PJ, provisoire = { id: "…", date: new Date().toISOString(), de: MODE === "referent" ? "referent" : "mairie", texte, pj: !!joint,
      pj_type: joint && joint.vignette ? "image/jpeg" : "application/pdf", pj_nom: joint && joint.nom, vignette: joint && joint.vignette, attente: "envoi…" };
    MSGS = MSGS.concat(provisoire); dessiner(COMMUNE); envoyer.disabled = true; EN_COURS = true; FEN.querySelector("[data-emojis]").hidden = true;
    champ.value = ""; champ.style.height = ""; PJ = null; montrerJoint();
    const corps = Object.assign({ code: CODE, texte }, MODE === "equipe" ? { ref: REF.ref } : {}, joint ? { pj: joint.pj, pj_nom: joint.nom, vignette: joint.vignette } : {});
    const maj = p => { provisoire.attente = "envoi… " + Math.round(p * 100) + " %"; const t = FIL.querySelectorAll(".msg-vu"); if (t.length) t[t.length - 1].textContent = provisoire.attente; };
    try {
      const r = await appelSignal(MODE === "referent" ? "message_envoyer" : "message_repondre", corps, joint ? maj : undefined);
      MSGS = MSGS.filter(m => m !== provisoire).concat(r.message || []); dessiner(COMMUNE);
    } catch (er) {
      MSGS = MSGS.filter(m => m !== provisoire); dessiner(COMMUNE); champ.value = texte; PJ = joint; montrerJoint(); alerteDouce(er.message);
    }
    envoyer.disabled = false; EN_COURS = false;
  };
}

/* Pastille : nombre de messages non lus (référent : messages_liste + compte ; équipe : renvoyé avec la pastille Signalements). */
export async function compterReferent(code) {
  try { const r = await appelSignal("messages_liste", { code, compte: true }); return r.nonlus || 0; } catch { return 0; }
}
export function pastille(bouton, n, libelle) {
  if (!bouton) return;
  let p = bouton.querySelector(".sg-compte");
  if (!n) { if (p) p.remove(); bouton.setAttribute("aria-label", libelle); return; }
  if (!p) { p = document.createElement("span"); p.className = "sg-compte urgent"; bouton.querySelector(".pastille").appendChild(p); }
  p.textContent = n > 99 ? "99+" : String(n);
  bouton.setAttribute("aria-label", libelle + " : " + n + " message" + (n > 1 ? "s" : "") + " non lu" + (n > 1 ? "s" : ""));
}
