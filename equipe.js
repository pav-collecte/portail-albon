/* Espace équipe : le même portail pour habitants, élus et agents. Après le code, l'accueil reste le même
 * et un bloc « Mes outils » s'ajoute (tuiles selon les droits de l'onglet Agents), avec « Mes prochaines dates »
 * (Agenda) si la commune a l'Agenda et que la personne y a droit.
 * Le code est gardé sur l'appareil (cloisonné par commune) jusqu'à « Se déconnecter ». */
import { ICONES, outilsVisibles } from "./tuiles.js";
import { appel } from "./serveur.js";

const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let CONF = {}, CLE = "pav-portail-code";
const lire = () => { try { return localStorage.getItem(CLE); } catch { return null; } };
const ecrire = v => { try { v == null ? localStorage.removeItem(CLE) : localStorage.setItem(CLE, v); } catch {} };

export function regler(conf) { CONF = conf || {}; CLE = "pav-portail-code-" + ((CONF.commune && CONF.commune.id) || "commune"); }

/* Code reçu dans l'adresse (#code=…) : gardé puis retiré de la barre d'adresse. */
export function codeAdresse() {
  try {
    const u = new URL(location.href), h = new URLSearchParams(u.hash.replace(/^#/, "")), c = h.get("code");
    if (!c) return; ecrire(c.trim().toUpperCase()); h.delete("code");
    const reste = h.toString(); history.replaceState(null, "", u.pathname + u.search + (reste ? "#" + reste : ""));
  } catch {}
}

/* « portail=1 » : l'appli ouverte sait qu'on vient du portail et ne propose ni l'invitation « cette appli déménage »
 * ni sa propre installation (demenage.js). */
const lienOutil = (url, code) => url + (url.includes("#") ? "&" : "#") + "code=" + encodeURIComponent(code) + "&portail=1";
const CADENAS = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;

export async function afficher(el, porte) {
  const code = lire();
  if (!code) { porte.hidden = false; el.hidden = true; el.innerHTML = ""; return; }
  porte.hidden = true;
  el.hidden = false; el.innerHTML = `<p class="petit clair">Ouverture de vos outils…</p>`;
  let p;
  try { p = await appel("portail_entrer", { code }); }
  catch (e) { el.innerHTML = `<p class="petit clair">${esc(e.message)}</p>`; return; }
  if (!p || p.ok === false) { ecrire(null); el.hidden = true; porte.hidden = false; return; }
  const outils = outilsVisibles(CONF, p.droits);
  el.innerHTML = `<p class="reserve">${CADENAS}Réservé aux élus et agents</p><div class="outils-tete"><h2>Mes outils${p.nom ? " · " + esc(p.nom) + (p.role ? ", " + esc(p.role) : "") : ""}</h2>`
    + `<button type="button" class="lien-clair" data-sortir>Se déconnecter</button></div>`
    + (outils.length ? `<div class="grille-outils">${outils.map(t => `<a class="tuile-outil" href="${esc(lienOutil(CONF.outils[t.id], code))}">`
      + `<span class="pastille sombre">${ICONES[t.icone]}</span><span>${esc(t.titre)}</span></a>`).join("")}</div>`
      : `<p class="petit clair">Aucun outil ouvert pour ce code dans cette commune.</p>`)
    + `<div class="carte" data-dates hidden></div>`;
  el.querySelector("[data-sortir]").onclick = () => { ecrire(null); afficher(el, porte); };
  if (outils.some(t => t.id === "agenda")) dates(el.querySelector("[data-dates]"), code, p.dates);
}

/* Dates « naïves » du serveur (AAAA-MM-JJ ou AAAA-MM-JJTHH:MM, heure de la mairie) : lues sans conversion de fuseau. */
function quand(x) {
  const m = String(x.debut || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/); if (!m) return ["", ""];
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  const j = d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
  return [j.charAt(0).toUpperCase() + j.slice(1), x.journee || !m[4] ? "journée" : (+m[4]) + " h" + (m[5] !== "00" ? " " + m[5] : "")];
}
async function dates(el, code, deja) {
  let l = deja;
  if (!Array.isArray(l)) { try { l = ((await appel("portail_dates", { code })) || {}).dates; } catch { return; } }
  l = (l || []).slice(0, 3); if (!l.length) return;
  const f = (d, x) => quand(x);
  el.hidden = false;
  el.innerHTML = `<h2 class="carte-titre">Mes prochaines dates</h2>` + l.map(x => { const [j, h] = f(x.debut, x);
    return `<a class="ligne" href="${esc(lienOutil(CONF.outils.agenda, code))}"><span class="ligne-quand"><b>${esc(j)}</b><span>${esc(h)}</span></span><span class="ligne-txt">${esc(x.titre)}</span></a>`; }).join("");
}

/* Formulaire de code (bouton « Espace équipe »). */
export function brancherPorte(porte, el) {
  const f = porte.querySelector("form"), champ = f.querySelector("input"), msg = f.querySelector("[data-msg]");
  porte.querySelector("[data-ouvrir]").onclick = () => { f.hidden = !f.hidden; if (!f.hidden) champ.focus(); };
  f.onsubmit = async e => {
    e.preventDefault(); const c = champ.value.trim().toUpperCase(); if (!c) return;
    msg.textContent = "Vérification…";
    try { const p = await appel("portail_entrer", { code: c }); if (!p || p.ok === false) throw new Error((p && p.message) || "Code inconnu."); }
    catch (er) { msg.textContent = er.message; return; }
    ecrire(c); champ.value = ""; msg.textContent = ""; f.hidden = true; afficher(el, porte);
  };
}
