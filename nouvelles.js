/* Bandeau « Dernières nouvelles » : les 3 derniers titres de la source de la commune (flux WordPress, autre RSS,
 * PanneauPocket), choisie dans la console. n8n lit la source et publie nouvelles.json dans le dépôt de la commune :
 *   { "maj": "2026-12-11T08:00:00Z", "source": "…", "articles": [{ "titre", "lien", "date" }] }
 * Rien à ressaisir. Pas de source, fichier absent ou vide : le bandeau est masqué. */
import { lienSur } from "./tuiles.js";

const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function ilYA(iso) {
  const d = new Date(iso); if (isNaN(d)) return "";
  const j = Math.floor((Date.now() - d.getTime()) / 86400000);
  return j <= 0 ? "aujourd'hui" : j === 1 ? "hier" : j < 30 ? `il y a ${j} j` : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/* Articles de la commune (jusqu'à 10) : { titre, lien, date, image?, resume? }. Le bandeau en montre 3,
 * la tuile « Actualités » ouvre la liste complète dans le portail. */
export async function lire(conf, demo) {
  if (!conf || !conf.nouvelles || !conf.nouvelles.actif) return [];
  let j = null;
  if (demo) j = (await import("./mock.js")).NOUVELLES;
  else try { j = await fetch("nouvelles.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null); } catch { j = null; }
  return ((j && j.articles) || []).filter(a => a && a.titre && lienSur(a.lien)).slice(0, 10);
}

export function afficher(el, articles, ouvrirListe) {
  if (!articles.length) { el.hidden = true; el.innerHTML = ""; return; }
  el.hidden = false;
  el.innerHTML = `<h2 class="carte-titre">Dernières nouvelles</h2>`
    + articles.slice(0, 3).map(a => `<a class="ligne" href="${esc(a.lien)}" target="_blank" rel="noopener"><span class="ligne-txt">${esc(a.titre)}</span><span class="ligne-date">${esc(ilYA(a.date))}</span></a>`).join("")
    + (articles.length > 3 && ouvrirListe ? `<button type="button" class="ligne lien-tout" data-tout>Toutes les actualités<span aria-hidden="true">›</span></button>` : "");
  const b = el.querySelector("[data-tout]"); if (b) b.onclick = ouvrirListe;
}

/* Fenêtre « Actualités » : la liste complète (photo, date, titre, résumé) ; un article s'ouvre sur le site de la mairie. */
export function ouvrirListe(articles, site) {
  const d = document.getElementById("actus"), zone = d.querySelector("[data-liste]"), avant = document.activeElement;
  const dateLongue = iso => { const x = new Date(iso); return isNaN(x) ? "" : x.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }); };
  zone.innerHTML = articles.map(a => `<a class="actu" href="${esc(a.lien)}" target="_blank" rel="noopener">`
    + (a.image && lienSur(a.image) ? `<img src="${esc(a.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : "")
    + `<span class="actu-txt"><small>${esc(dateLongue(a.date))}</small><b>${esc(a.titre)}</b>${a.resume ? `<span>${esc(a.resume)}</span>` : ""}</span></a>`).join("")
    + (site && lienSur(site) ? `<a class="actu-site" href="${esc(site)}" target="_blank" rel="noopener">Plus d'actualités sur le site de la mairie</a>` : "");
  const touche = e => { if (e.key === "Escape") fermer(); };
  const fermer = () => { d.hidden = true; document.documentElement.classList.remove("modal-ouverte"); document.removeEventListener("keydown", touche); if (avant && avant.focus) avant.focus(); };
  d.querySelector("[data-fermer]").onclick = fermer;
  d.onclick = e => { if (e.target === d) fermer(); };
  document.addEventListener("keydown", touche);
  d.hidden = false; document.documentElement.classList.add("modal-ouverte"); zone.scrollTop = 0;
  d.querySelector("[data-fermer]").focus();
}
