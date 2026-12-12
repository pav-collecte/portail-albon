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

export async function lire(conf, demo) {
  if (!conf || !conf.nouvelles || !conf.nouvelles.actif) return [];
  let j = null;
  if (demo) j = (await import("./mock.js")).NOUVELLES;
  else try { j = await fetch("nouvelles.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null); } catch { j = null; }
  return ((j && j.articles) || []).filter(a => a && a.titre && lienSur(a.lien)).slice(0, 3);
}

export function afficher(el, articles) {
  if (!articles.length) { el.hidden = true; el.innerHTML = ""; return; }
  el.hidden = false;
  el.innerHTML = `<h2 class="carte-titre">Dernières nouvelles</h2>`
    + articles.map(a => `<a class="ligne" href="${esc(a.lien)}" target="_blank" rel="noopener"><span class="ligne-txt">${esc(a.titre)}</span><span class="ligne-date">${esc(ilYA(a.date))}</span></a>`).join("");
}
