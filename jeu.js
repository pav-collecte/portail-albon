/* 🏆 Jeu Collecte dans l'appli de la mairie (21/12, sixtine : « mon avatar du jeu et mon classement dans Mon compte »,
 * « un bouton jeu avec le classement, les derniers points gagnés, les tendances, pour inciter à faire des relevés »).
 * Serveur : webhook pav-jeu (workflow « PAV — jeu Collecte », n8n/construire_jeu.py) ; le classement est celui de l'appli Collecte.
 * Seulement des pseudos : jamais de nom ni de code des autres joueurs. */
import { appelJeu } from "./serveur.js";

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MASCOTTES = { herisson: "🦔", renard: "🦊", blaireau: "🦡", castor: "🦫", faucon: "🦅", lynx: "🐈", chamois: "🐐", bouquetin: "🐏", heron: "🦢", ecureuil: "🐿️", hibou: "🦉", martinet: "🐦", loriot: "🐤", sanglier: "🐗", chevreuil: "🦌", milan: "🪁",
  chat: "🐱", chien: "🐶", loup: "🐺", ours: "🐻", lapin: "🐰", lievre: "🐇", tortue: "🐢", abeille: "🐝", papillon: "🦋", chouette: "🦉", aigle: "🦅", cerf: "🦌", biche: "🦌", grenouille: "🐸", canard: "🦆", poule: "🐔", coq: "🐓", vache: "🐮", cochon: "🐷", mouton: "🐑", cheval: "🐴", souris: "🐭", escargot: "🐌", poisson: "🐟", dauphin: "🐬", lion: "🦁", tigre: "🐯", panda: "🐼", koala: "🐨", singe: "🐵", pingouin: "🐧", manchot: "🐧", licorne: "🦄", dragon: "🐉" };
export function mascotte(pseudo) {
  const mots = String(pseudo || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z]+/);
  for (const m of mots) if (MASCOTTES[m]) return MASCOTTES[m];
  for (const m of mots) if (m.length > 3 && MASCOTTES[m.replace(/s$/, "")]) return MASCOTTES[m.replace(/s$/, "")];
  return "🏅";
}
const pts = n => Number(n || 0).toLocaleString("fr-FR");
const rangTxt = r => r === 1 ? "1er" : r + "ᵉ";
const medaille = r => r === 1 ? "🥇" : r === 2 ? "🥈" : r === 3 ? "🥉" : "";
let CACHE = null;
/* Lecture du jeu (gardée 2 minutes). Renvoie null si la personne ne joue pas. */
export async function lire(code, force) {
  if (!force && CACHE && CACHE.code === code && Date.now() - CACHE.t < 120e3) return CACHE.j;
  const j = await appelJeu({ code });
  CACHE = { code, t: Date.now(), j };
  return j;
}

/* Carte de 👤 Mon compte : mascotte, pseudo, place et points ; « Voir le jeu ». */
export function carte(j) {
  if (!j || !j.participe || !j.moi) return "";
  const m = j.moi;
  return `<h3 class="eq-h">🏆 Jeu Collecte</h3><button type="button" class="eq-carte jeu-carte" data-jeu-ouvrir>`
    + `<span class="jeu-masc" aria-hidden="true">${mascotte(m.pseudo)}</span><span class="jeu-t"><b>${esc(m.pseudo)}</b>`
    + `<span>${medaille(m.rang)} ${rangTxt(m.rang)} sur ${m.sur} · ${pts(m.score)} pts</span>`
    + `<small>${m.devant ? "Plus que " + pts(m.devant.ecart) + " pts pour passer devant " + mascotte(m.devant.pseudo) + " " + esc(m.devant.pseudo) : m.score > 0 ? "Tu es en tête : garde ta place !" : "Un relevé et tu entres dans la course"}</small></span><span class="jeu-fl" aria-hidden="true">›</span></button>`;
}

/* Fenêtre du jeu : classement et piste, mes derniers points, tendances, points à rattraper, champions. */
let FEN = null;
export async function ouvrir(code, lienCollecte) {
  if (!FEN) {
    FEN = document.createElement("div"); FEN.className = "voile"; FEN.hidden = true; FEN.setAttribute("role", "dialog"); FEN.setAttribute("aria-modal", "true");
    FEN.innerHTML = `<div class="feuille chat"><div class="chat-tete"><h2>🏆 Jeu Collecte</h2><button type="button" data-fermer aria-label="Fermer">×</button></div><div class="actus-liste jeu-zone" data-zone></div></div>`;
    document.body.appendChild(FEN);
    FEN.querySelector("[data-fermer]").onclick = fermer;
    FEN.onclick = e => { if (e.target === FEN) fermer(); };
    addEventListener("keydown", e => { if (e.key === "Escape" && FEN && !FEN.hidden) fermer(); });
  }
  const Z = FEN.querySelector("[data-zone]");
  FEN.hidden = false; document.documentElement.classList.add("modal-ouverte");
  Z.innerHTML = `<p class="petit al-aide">Lecture du classement…</p>`;
  let j; try { j = await lire(code, true); } catch (e) { Z.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p>`; return; }
  if (!j.participe) { Z.innerHTML = `<p class="petit al-aide">Tu ne participes pas encore au jeu. Demande à la mairie de cocher « Jeu podium » sur ta fiche : chaque photo de poubelle relevée te rapporte des points.</p>`; return; }
  Z.innerHTML = vue(j, lienCollecte);
}
function fermer() { if (FEN) FEN.hidden = true; document.documentElement.classList.remove("modal-ouverte"); }

const jourCourt = s => new Date(s + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "narrow" });
const quand = s => { const d = new Date(s); if (isNaN(d)) return ""; const a = new Date(); const hier = new Date(Date.now() - 864e5);
  const h = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === a.toDateString() ? "aujourd'hui " + h : d.toDateString() === hier.toDateString() ? "hier " + h : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + " " + h; };
function vue(j, lien) {
  const m = j.moi || { rang: 0, score: 0, sur: 0 }, cl = j.classement || [];
  const coureurs = cl.filter(x => x.score > 0 || x.moi), maxS = Math.max(1, ...coureurs.map(x => x.score));
  const piste = coureurs.length >= 2 ? `<div class="jeu-piste" aria-hidden="true"><span class="tr"></span>${coureurs.slice().sort((a, b) => (a.moi ? 1 : 0) - (b.moi ? 1 : 0)).map(x => `<i class="${x.moi ? "moi" : ""}" style="left:${6 + Math.round(x.score / maxS * 86)}%">${mascotte(x.pseudo)}</i>`).join("")}</div>` : "";
  const sem = j.semaines || [], maxSem = Math.max(1, ...sem.map(s => s.pts));
  const jours = j.jours || [], maxJ = Math.max(1, ...jours.map(x => x.commune));
  const semPrec = sem.length > 1 ? sem[sem.length - 2].pts : 0, semAct = sem.length ? sem[sem.length - 1].pts : 0;
  const tendance = semAct > semPrec ? `📈 ${pts(semAct)} pts cette semaine, mieux que la semaine dernière (${pts(semPrec)}).` : semAct === semPrec && semAct ? `➡️ ${pts(semAct)} pts cette semaine, comme la semaine dernière.` : semPrec ? `📉 ${pts(semAct)} pts cette semaine contre ${pts(semPrec)} la semaine dernière : un relevé et ça repart !` : "Pas encore de points cette semaine : à toi de lancer la course !";
  const b = j.bareme || {};
  return `<div class="jeu-moi"><span class="jeu-masc grand" aria-hidden="true">${mascotte(m.pseudo)}</span><div><b>${esc(m.pseudo || "")}</b><span>${medaille(m.rang)} ${rangTxt(m.rang)} sur ${m.sur} · <b>${pts(m.score)} pts</b> en ${esc(j.nomMois || "")}</span>`
    + `<small>${m.devant ? "Plus que " + pts(m.devant.ecart) + " pts pour passer devant " + mascotte(m.devant.pseudo) + " " + esc(m.devant.pseudo) + "." : m.score > 0 ? "Tu es en tête : garde ta place !" : "Un relevé = +" + pts(b.releve) + " pts."}</small></div></div>`
    + piste
    + (lien ? `<a class="eq-btn eq-plein eq-large jeu-go" href="${esc(lien)}">📷 Prendre photo poubelles</a>` : "")
    + `<h3 class="eq-h">Classement du mois</h3><ol class="jeu-cl">${cl.map(x => `<li class="${x.moi ? "moi" : ""}"><span class="r">${medaille(x.rang) || x.rang}</span><span class="m">${mascotte(x.pseudo)}</span><span class="p">${esc(x.pseudo)}${x.moi ? " <em>(toi)</em>" : ""}</span><b>${pts(x.score)}</b></li>`).join("")}</ol>`
    + `<h3 class="eq-h">Mes derniers points</h3>` + ((j.derniers || []).length ? `<ul class="jeu-gains">${j.derniers.map(g => `<li><span class="p">+${pts(g.pts)}</span><span><b>${esc(g.nom)}</b> <small>${esc(g.code)}</small><small>${esc(quand(g.t))} · ${esc(g.quoi.join(" + "))}</small></span></li>`).join("")}</ul>` : `<p class="petit al-aide">Pas encore de relevé : ta première photo te rapporte +${pts(b.releve)} pts.</p>`)
    + `<h3 class="eq-h">Tendances</h3><p class="petit">${tendance}</p>`
    + `<div class="jeu-barres" aria-label="Mes points par semaine">${sem.map(s => `<span title="Semaine du ${esc(new Date(s.debut + "T12:00:00").toLocaleDateString("fr-FR"))} : ${pts(s.pts)} pts"><i style="height:${Math.round(s.pts / maxSem * 100)}%"></i><small>${new Date(s.debut + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "numeric" })}</small></span>`).join("")}</div>`
    + `<p class="petit">Relevés de la commune ces 14 derniers jours <span class="jeu-leg"><i class="c"></i>commune <i class="m"></i>moi</span></p>`
    + `<div class="jeu-barres jours">${jours.map(x => `<span title="${esc(x.jour)} : ${x.commune} relevé(s), dont ${x.moi} à toi"><i style="height:${Math.round(x.commune / maxJ * 100)}%"></i><i class="m" style="height:${Math.round(x.moi / maxJ * 100)}%"></i><small>${jourCourt(x.jour)}</small></span>`).join("")}</div>`
    + ((j.aRattraper || []).length ? `<h3 class="eq-h">Points à rattraper</h3><p class="petit al-aide">Pas relevés depuis longtemps : +${pts(b.rattrapage)} pts de bonus pour le premier qui y passe.</p><ul class="jeu-gains">${j.aRattraper.map(x => `<li><span class="p">🎯</span><span><b>${esc(x.nom)}</b> <small>${esc(x.code)}</small><small>${x.jours == null ? "jamais relevé" : "pas relevé depuis " + x.jours + " jours"}</small></span></li>`).join("")}</ul>` : "")
    + (j.champions && (j.champions.podium || []).length ? `<h3 class="eq-h">Champions de ${esc(j.champions.nomMois)}</h3><ol class="jeu-cl">${j.champions.podium.map(x => `<li class="${x.moi ? "moi" : ""}"><span class="r">${medaille(x.rang)}</span><span class="m">${mascotte(x.pseudo)}</span><span class="p">${esc(x.pseudo)}</span><b>${pts(x.score)}</b></li>`).join("")}</ol>` : "")
    + `<p class="petit al-aide">Barème : relevé +${pts(b.releve)} · signalement +${pts(b.signal)} · point en retard +${pts(b.rattrapage)} · semaine sans retard +${pts(b.semaine)}. Le pseudo se change dans l'appli de tournée.</p>`;
}
