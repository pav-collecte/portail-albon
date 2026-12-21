/* En haut à droite (21/12, sixtine : « exactement comme pour l'agenda ») :
 *  👤 Mon compte  — sa fiche (nom, e-mail), son code (masqué, afficher, copier, QR), utiliser un autre code, se déconnecter ;
 *  ⚙️ Paramètres  — élus et agents seulement (pas les référents, pas les habitants) : ses points suivis, raccourci « Gérer l'équipe ».
 * Rien de risqué ici : pas de changement de son propre code (il couperait ses autres appareils) ni de réglage de la commune
 * (ils restent dans la console). Serveur : actions moi_profil, moi_modifier, moi_points du workflow « équipe ». */
import { appelEquipe } from "./serveur.js";
import * as equipe from "./equipe.js";
import * as jeu from "./jeu.js";

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const sansAccent = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const AUTRES = ["alertes", "signalements", "equipe", "agenda", "salles", "mails", "chatbot"];
let S = null, FEN = null, ZONE = null, TITRE = null;

const ICO_COMPTE = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>`;
const ICO_PARAM = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`;

const referentSeul = s => !!s && (s.droits || []).includes("referent") && !(s.droits || []).some(d => AUTRES.includes(d));
const codeAdmin = s => !!s && /^ADMIN/i.test(s.code || "");

const lienCollecte = () => { const a = document.querySelector('[data-outil="collecte"]'); return a ? a.href : ""; };
export function brancher(tete) {
  if (!tete || tete.querySelector(".tete-actions")) return;
  const box = document.createElement("div"); box.className = "tete-actions"; box.hidden = true;
  box.innerHTML = `<button type="button" class="tete-btn" data-param aria-label="Paramètres" title="Paramètres : mes points suivis…" hidden>${ICO_PARAM}</button>`
    + `<button type="button" class="tete-btn" data-compte aria-label="Mon compte" title="Mon compte : ma fiche, mon code d'accès, déconnexion">${ICO_COMPTE}</button>`;
  tete.appendChild(box);
  box.querySelector("[data-compte]").onclick = () => ouvrir("compte");
  box.querySelector("[data-param]").onclick = () => ouvrir("param");
  const maj = s => { S = s; box.hidden = !s; box.querySelector("[data-param]").hidden = !s || referentSeul(s) || codeAdmin(s); };
  addEventListener("pav-session", e => maj(e.detail));
  maj(equipe.sessionActuelle());
}

function fenetre() {
  if (FEN) return;
  FEN = document.createElement("div"); FEN.className = "voile"; FEN.hidden = true; FEN.setAttribute("role", "dialog"); FEN.setAttribute("aria-modal", "true");
  FEN.innerHTML = `<div class="feuille chat"><div class="chat-tete"><h2></h2><button type="button" data-fermer aria-label="Fermer">×</button></div><div class="actus-liste compte-zone" data-zone></div></div>`;
  document.body.appendChild(FEN);
  ZONE = FEN.querySelector("[data-zone]"); TITRE = FEN.querySelector("h2");
  FEN.querySelector("[data-fermer]").onclick = fermer;
  FEN.onclick = e => { if (e.target === FEN) fermer(); };
  addEventListener("keydown", e => { if (e.key === "Escape" && !FEN.hidden) fermer(); });
}
function fermer() { FEN.hidden = true; document.documentElement.classList.remove("modal-ouverte"); }
const dire = (t, g) => { const m = ZONE.querySelector("[data-msg]"); if (m) { m.className = "al-msg " + (g || "ok"); m.textContent = t || ""; m.hidden = !t; } };

async function ouvrir(type) {
  if (!S) return;
  fenetre(); FEN.hidden = false; document.documentElement.classList.add("modal-ouverte");
  TITRE.textContent = type === "param" ? "Paramètres" : "Mon compte";
  ZONE.innerHTML = `<p class="petit al-aide">Lecture…</p>`;
  let P = null;
  if (!codeAdmin(S)) { try { P = await appelEquipe("moi_profil", { code: S.code }); } catch (e) { P = { erreur: e.message }; } }
  if (type === "param") return parametres(P);
  compte(P);
}

/* ── 👤 Mon compte ── */
function compte(P) {
  const code = S.code, lien = location.origin + location.pathname + "#code=" + encodeURIComponent(code);
  let voir = false;
  const fiche = P && P.ok ? `<form class="eq-carte eq-form" data-fiche><label for="mc-nom">Prénom et nom</label><input id="mc-nom" name="nom" maxlength="60" required value="${esc(P.nom)}">`
      + `<label for="mc-mail">E-mail <span class="petit">(pour recevoir votre accès et les messages de la mairie)</span></label><input id="mc-mail" name="email" type="email" maxlength="120" value="${esc(P.email || "")}">`
      + `<button type="submit" class="eq-btn eq-plein eq-large">Enregistrer ma fiche</button></form>`
    : codeAdmin(S) ? `<p class="petit al-aide">Vous êtes entré avec le code administrateur commun : il n'a pas de fiche personnelle.</p>`
    : `<p class="al-msg ko">${esc((P && (P.erreur || P.message)) || "Fiche indisponible pour le moment.")}</p>`;
  let JEU = "";
  const dessiner = () => {
    ZONE.innerHTML = `<p class="petit al-aide">${esc(S.nom || "")}${S.role ? " · " + esc(S.role) : ""}</p><div class="al-msg" data-msg hidden></div>`
      + `<h3 class="eq-h">Ma fiche</h3>` + fiche
      + JEU
      + `<h3 class="eq-h">Mon code d'accès</h3><div class="eq-carte"><div class="eq-code"><span>🔑 <b>${esc(voir ? code : "••••••" + code.slice(-2))}</b></span>`
      + `<span><button type="button" class="eq-btn" data-voir>${voir ? "Masquer" : "Afficher"}</button> <button type="button" class="eq-btn" data-copier>Copier</button></span></div>`
      + (codeAdmin(S) ? "" : `<div class="compte-qr"><svg data-qr role="img" aria-label="QR code personnel"></svg></div><p class="petit">À scanner avec un autre téléphone ou une tablette : l'appli s'y ouvre déjà connectée. Ce QR vaut accès : ne le montrez qu'à vous-même.</p>`)
      + `<p class="petit">Sur iPhone, avant d'ajouter l'appli à l'écran d'accueil : <button type="button" class="eq-btn" data-copier>📋 Copier le code</button>, puis « Coller » à la première ouverture de l'appli installée. Code perdu ou vu par quelqu'un d'autre : demandez un nouveau code à la mairie.</p></div>`
      + `<details class="eq-carte eq-modif"><summary>🔁 Se connecter avec un autre code</summary><form class="eq-form" data-autre><p class="petit">Votre code actuel n'est <b>ni changé ni effacé</b> : ceci sert seulement si la mairie vous a remis un deuxième code (autre rôle). Pour un nouveau code, demandez-le à la mairie.</p><label for="mc-autre">Autre code remis par la mairie</label>`
      + `<input id="mc-autre" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ex. ALB-XXXXXX"><button type="submit" class="eq-btn eq-plein eq-large">Utiliser ce code</button>`
      + `<p class="petit">Vos deux codes restent gardés sur ce téléphone : « Basculer » sous Mes outils passe de l'un à l'autre.</p></form></details>`
      + `<button type="button" class="eq-btn eq-large compte-sortir" data-sortir>Se déconnecter de ce téléphone</button>`;
    const svg = ZONE.querySelector("[data-qr]");
    if (svg) import("./qr.js").then(m => { if (!m.dessiner(svg, lien)) throw 0; }).catch(() => { svg.replaceWith(Object.assign(document.createElement("p"), { className: "petit", textContent: "QR indisponible : utilisez « Copier »." })); });
    ZONE.querySelector("[data-voir]").onclick = () => { voir = !voir; dessiner(); };
    ZONE.querySelectorAll("[data-copier]").forEach(b => b.onclick = async e => { try { await navigator.clipboard.writeText(code); e.currentTarget.textContent = "Copié ✓"; } catch { dire("Copie impossible : notez votre code.", "ko"); } });
    const ff = ZONE.querySelector("[data-fiche]");
    if (ff) ff.onsubmit = async e => { e.preventDefault(); const bt = ff.querySelector("[type=submit]"); bt.disabled = true;
      try { const r = await appelEquipe("moi_modifier", { code, nouveau_nom: ff.nom.value.trim(), email: ff.email.value.trim() }); if (r.ok === false) throw new Error(r.message);
        P = Object.assign({}, P, { nom: r.nom, email: r.email }); S = Object.assign({}, S, { nom: r.nom }); dire("✓ " + r.message, "ok"); try { window.dispatchEvent(new Event("pav-code")); } catch {} }
      catch (er) { dire(er.message, "ko"); } bt.disabled = false; };
    ZONE.querySelector("[data-autre]").onsubmit = e => { e.preventDefault(); const c = e.target.code.value.trim().toUpperCase();
      if (!/^[A-Z0-9-]{4,40}$/.test(c)) return dire("Ce code ne semble pas valide.", "ko");
      if (c === code) return dire("C'est déjà votre code.", "ko");
      fermer(); equipe.utiliserCode(c); };
    ZONE.querySelector("[data-sortir]").onclick = () => { fermer(); equipe.seDeconnecter(); };
    const bj = ZONE.querySelector("[data-jeu-ouvrir]"); if (bj) bj.onclick = () => { fermer(); jeu.ouvrir(S.code, lienCollecte()); };
  };
  dessiner();
  // 🏆 Jeu Collecte (21/12) : carte ajoutée dès que le classement est lu (seulement pour un joueur).
  if ((S.droits || []).includes("collecte") && !codeAdmin(S)) jeu.lire(S.code).then(j => { const h = jeu.carte(j); if (h && !FEN.hidden && TITRE.textContent === "Mon compte") { JEU = h; dessiner(); } }).catch(() => {});
}

/* ── ⚙️ Paramètres (élus et agents) ── */
function parametres(P) {
  const gerer = (S.droits || []).includes("equipe");
  const sites = (P && P.sites) || [], mes = new Set((P && P.points) || []);
  ZONE.innerHTML = `<div class="al-msg" data-msg hidden></div>`
    + (P && P.ok && sites.length ? `<h3 class="eq-h">Mes points suivis <span class="petit" data-n></span></h3>`
      + `<p class="petit al-aide">Les points de collecte dont vous recevez les alertes.</p><form class="eq-carte eq-form" data-points>`
      + `<input type="search" data-filtre placeholder="Filtrer (nom ou code)" autocomplete="off"><div class="eq-pts">`
      + sites.map(s => `<label class="eq-pt${s.actif ? "" : " off"}" data-cle="${esc(sansAccent(s.code + " " + s.nom))}"><input type="checkbox" value="${esc(s.code)}"${mes.has(s.code) ? " checked" : ""}> <b>${esc(s.code)}</b> ${esc(s.nom)}${s.actif ? "" : " <small>(inactif)</small>"}</label>`).join("")
      + `</div><button type="submit" class="eq-btn eq-plein eq-large">Enregistrer mes points suivis</button></form>`
      : P && !P.ok ? `<p class="al-msg ko">${esc(P.erreur || P.message || "Paramètres indisponibles pour le moment.")}</p>` : "")
    + (gerer ? `<h3 class="eq-h">L'équipe</h3><button type="button" class="eq-btn eq-large" data-gerer>👥 Gérer l'équipe (droits, accès, quartiers, points suivis)</button>` : "")
    + (gerer && (S.droits || []).includes("signalements") ? `<h3 class="eq-h">Signalements</h3><button type="button" class="eq-btn eq-large" data-menage-sig>🧹 Ménage des signalements d'essai</button>` : "")
    + `<p class="petit al-aide compte-note">Les réglages de la commune (tuiles, alertes, barème, points de collecte) restent dans la console.</p>`;
  const fp = ZONE.querySelector("[data-points]");
  if (fp) {
    const compter = () => { const n = fp.querySelectorAll("input:checked").length; ZONE.querySelector("[data-n]").textContent = n ? "(" + n + ")" : ""; };
    compter(); fp.onchange = compter;
    fp.querySelector("[data-filtre]").oninput = e => { const q = sansAccent(e.target.value.trim()); fp.querySelectorAll(".eq-pt").forEach(l => { l.hidden = !!q && !l.dataset.cle.includes(q); }); };
    fp.onsubmit = async e => { e.preventDefault(); const bt = fp.querySelector("[type=submit]"); bt.disabled = true;
      try { const r = await appelEquipe("moi_points", { code: S.code, points: [...fp.querySelectorAll("input:checked")].map(x => x.value) }); if (r.ok === false) throw new Error(r.message); dire("✓ " + r.message, "ok"); }
      catch (er) { dire(er.message, "ko"); } bt.disabled = false; };
  }
  const bm = ZONE.querySelector("[data-menage-sig]");
  if (bm) bm.onclick = () => { fermer(); import("./signalements-equipe.js").then(m => m.ouvrirMenage(S.code)); };
  const bg = ZONE.querySelector("[data-gerer]");
  if (bg) bg.onclick = () => { fermer(); const t = document.querySelector("[data-equipe-gerer]"); if (t) t.click(); };
}
