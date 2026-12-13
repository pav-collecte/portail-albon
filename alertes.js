/* Alertes de la commune (inondation, tempête, canicule, route fermée…), en tête de l'appli.
 * Le site de la commune est la source : n8n lit sa rubrique « Alerte » toutes les 5 minutes et publie alertes.json
 *   { maj, alertes: [{ id, source, niveau: info|jaune|orange|rouge, titre, resume, lien, date }] }
 * Pas de module « alertes », fichier absent ou vide : rien n'est affiché. L'appli relit le fichier quand on y revient. */
import { lienSur, moduleActif } from "./tuiles.js";

const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const NIVEAUX = {
  info: { libelle: "Info pratique", ico: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>' },
  jaune: { libelle: "Vigilance jaune", ico: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/>' },
  orange: { libelle: "Vigilance orange", ico: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/>' },
  rouge: { libelle: "Alerte rouge", ico: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/>' },
};

export async function lire(conf, demo) {
  if (!moduleActif(conf, "alertes")) return [];
  let j = null;
  if (demo) j = (await import("./mock.js")).ALERTES;
  else try { j = await fetch("alertes.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null); } catch { j = null; }
  // Plusieurs alertes : la plus grave d'abord (rouge, orange, jaune, info), puis la plus récente.
  const rang = Object.keys(NIVEAUX);
  return ((j && j.alertes) || []).filter(a => a && a.titre && NIVEAUX[a.niveau])
    .sort((a, b) => rang.indexOf(b.niveau) - rang.indexOf(a.niveau) || String(b.date || "").localeCompare(String(a.date || "")))
    .slice(0, 5);
}

export function afficher(el, alertes) {
  if (!alertes.length) { el.hidden = true; el.innerHTML = ""; return; }
  el.hidden = false;
  el.innerHTML = alertes.map(a => {
    const n = NIVEAUX[a.niveau];
    const corps = `<svg class="al-ico" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${n.ico}</svg>`
      + `<span class="al-txt"><small>${n.libelle}</small><b>${esc(a.titre)}</b>${a.resume ? `<span>${esc(a.resume)}</span>` : ""}</span>`;
    return lienSur(a.lien) ? `<a class="alerte niv-${a.niveau}" href="${esc(a.lien)}" target="_blank" rel="noopener">${corps}<span class="al-plus" aria-hidden="true">›</span></a>`
      : `<div class="alerte niv-${a.niveau}">${corps}</div>`;
  }).join("");
}

/* Relit les alertes quand l'appli revient au premier plan, et toutes les 5 minutes tant qu'elle reste ouverte. */
export function suivre(el, conf, demo) {
  const maj = () => lire(conf, demo).then(l => afficher(el, l)).catch(() => {});
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") maj(); });
  setInterval(() => { if (document.visibilityState === "visible") maj(); }, 5 * 60 * 1000);
  return maj();
}
