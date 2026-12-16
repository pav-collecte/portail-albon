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

/* « À venir » : événements futurs publiés sur le site de la commune (agenda WordPress, iCal ou page « Agenda »),
 * lus par n8n toutes les heures → avenir.json { maj, source, evenements: [{ titre, debut, fin, lieu, resume, lien, image }] }.
 * Seuls les événements pas encore finis sont montrés (le fichier peut dater de quelques heures). */
const p2 = n => String(n).padStart(2, "0");
const aujourdhui = () => { const d = new Date(); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); };
export async function lireAvenir(conf, demo) {
  if (!conf || !conf.nouvelles || !conf.nouvelles.actif) return [];
  let j = null;
  if (demo) j = (await import("./mock.js")).AVENIR;
  else try { j = await fetch("avenir.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null); } catch { j = null; }
  const auj = aujourdhui();
  return ((j && j.evenements) || []).filter(e => e && e.titre && /^\d{4}-\d{2}-\d{2}/.test(e.debut || "") && String(e.fin || e.debut).slice(0, 10) >= auj)
    .sort((a, b) => a.debut < b.debut ? -1 : 1).slice(0, 20);
}
const naive = s => { const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/); return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : null; };
function carteEvenement(e) {
  const d = naive(e.debut), h = /T\d{2}:\d{2}/.test(e.debut) ? e.debut.slice(11, 13).replace(/^0/, "") + " h " + e.debut.slice(14, 16) : "";
  const f = naive(e.fin), plusieurs = f && e.fin.slice(0, 10) > e.debut.slice(0, 10);
  const quand = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })
    + (plusieurs ? " au " + f.toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "") + (h ? " · " + h.replace(" h 00", " h") : "");
  const corps = `<span class="ev-date" aria-hidden="true"><b>${d.getDate()}</b>${esc(d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", ""))}</span>`
    + `<span class="actu-txt"><small>${esc(quand)}${e.lieu ? " · " + esc(e.lieu) : ""}</small><b>${esc(e.titre)}</b>${e.resume ? `<span>${esc(e.resume)}</span>` : ""}</span>`
    + (e.image && lienSur(e.image) ? `<img src="${esc(e.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : "");
  return lienSur(e.lien) ? `<a class="actu ev" href="${esc(e.lien)}" target="_blank" rel="noopener">${corps}</a>` : `<div class="actu ev">${corps}</div>`;
}

/* Fenêtre « Actualités » : onglets « À la une » (articles : photo, date, titre, résumé) et « À venir » (événements du site).
 * Un seul onglet s'il n'y a qu'une des deux listes. Un article ou un événement s'ouvre sur le site de la mairie. */
export function ouvrirListe(articles, site, avenir, onglet) {
  avenir = avenir || [];
  const d = document.getElementById("actus"), zone = d.querySelector("[data-liste]"), barre = d.querySelector("[data-onglets]"), avant = document.activeElement;
  const dateLongue = iso => { const x = new Date(iso); return isNaN(x) ? "" : x.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }); };
  const plus = site && lienSur(site) ? `<a class="actu-site" href="${esc(site)}" target="_blank" rel="noopener">Plus d'informations sur le site de la mairie</a>` : "";
  const une = () => articles.map(a => `<a class="actu" href="${esc(a.lien)}" target="_blank" rel="noopener">`
    + (a.image && lienSur(a.image) ? `<img src="${esc(a.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : "")
    + `<span class="actu-txt"><small>${esc(dateLongue(a.date))}</small><b>${esc(a.titre)}</b>${a.resume ? `<span>${esc(a.resume)}</span>` : ""}</span></a>`).join("") + plus;
  const venir = () => avenir.map(carteEvenement).join("") + plus;
  const montrer = quoi => {
    zone.innerHTML = quoi === "avenir" ? venir() : une(); zone.scrollTop = 0;
    barre.querySelectorAll("[data-onglet]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.onglet === quoi)));
  };
  const deux = articles.length && avenir.length;
  barre.hidden = !deux;
  barre.innerHTML = deux ? `<button type="button" role="tab" data-onglet="une">À la une</button><button type="button" role="tab" data-onglet="avenir">À venir <span class="nb">${avenir.length}</span></button>` : "";
  barre.querySelectorAll("[data-onglet]").forEach(b => { b.onclick = () => montrer(b.dataset.onglet); });
  montrer(!articles.length || (onglet === "avenir" && avenir.length) ? "avenir" : "une");
  const touche = e => { if (e.key === "Escape") fermer(); };
  const fermer = () => { d.hidden = true; document.documentElement.classList.remove("modal-ouverte"); document.removeEventListener("keydown", touche); if (avant && avant.focus) avant.focus(); };
  d.querySelector("[data-fermer]").onclick = fermer;
  d.onclick = e => { if (e.target === d) fermer(); };
  document.addEventListener("keydown", touche);
  d.hidden = false; document.documentElement.classList.add("modal-ouverte"); zone.scrollTop = 0;
  d.querySelector("[data-fermer]").focus();
}

/* Mini actualité sur la tuile « Actualités » (demande de sixtine du 16/12 : « en mettre une dans le bouton » et « susciter l'envie ») :
 * la photo du dernier article en vignette ronde, son titre et sa date ; pastille « Nouveau » qui pulse tant que la liste n'a pas été
 * ouverte depuis sa parution (date gardée sur l'appareil). Sans article : la tuile reste comme avant. */
const VU = "pav-portail-actus-vu";
export function miniTuile(tuile, articles) {
  const a = articles && articles[0];
  if (!tuile || !a) return;
  tuile.classList.add("tuile-actu");
  const vu = localStorage.getItem(VU) || "", neuf = a.date && String(a.date) > vu;
  if (a.image && lienSur(a.image)) {
    const img = document.createElement("img"); img.className = "na-vignette"; img.alt = ""; img.src = a.image;
    img.referrerPolicy = "no-referrer"; img.loading = "lazy"; img.onerror = () => img.remove();
    tuile.appendChild(img);
  }
  const s = document.createElement("small"); s.className = "na-ligne";
  s.innerHTML = (neuf ? `<span class="na-neuf">Nouveau</span> ` : "") + `<span class="na-titre">${esc(a.titre)}</span><span class="na-date">${esc(ilYA(a.date))} · <b>Lire ›</b></span>`;
  tuile.querySelector(".tuile-txt").appendChild(s);
}
export function marquerVu(articles) {
  const a = articles && articles[0]; if (a && a.date) localStorage.setItem(VU, String(a.date));
  document.querySelectorAll(".na-neuf").forEach(x => x.remove());
}
