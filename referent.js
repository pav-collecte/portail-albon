/* « Mon quartier » du référent de quartier (15/12, demande de sixtine) : habitant accepté par la mairie.
 * Il voit les signalements autour de chez lui (sans photo ni donnée des autres habitants) et dit en un appui
 * « Toujours là » (le compteur monte, priorité haute au moins) ou « Réglé, vu sur place » (la mairie est prévenue par e-mail).
 * Ses propres signalements partent de la tuile « Signaler un problème » : marqués « Référent », en priorité. */
import { ICONES } from "./tuiles.js";
import { appelSignal } from "./serveur.js";

const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ETATS = { recu: "Signalé", encours: "Pris en charge", transmis: "Transmis", regle: "Réglé" };
let CODE = "", FEN = null, ZONE = null, CONF = {}, VOIR_MASQUES = false;
const cleMasques = () => "pav-ref-masques-" + ((CONF.commune && CONF.commune.id) || "commune");
const lireMasques = () => { try { return JSON.parse(localStorage.getItem(cleMasques()) || "[]"); } catch { return []; } };
const garderMasques = l => { try { localStorage.setItem(cleMasques(), JSON.stringify(l.slice(-200))); } catch {} };

// Identifiant de ce téléphone (gardé par signaler.js) : sert à compter les signalements utiles envoyés d'ici.
const appareil = () => { try { return (JSON.parse(localStorage.getItem("pav-signal-" + ((CONF.commune && CONF.commune.id) || "commune")) || "{}") || {}).appareil; } catch { return undefined; } };
const quand = s => { const d = new Date(s); if (isNaN(d)) return ""; const m = Math.round((Date.now() - d) / 60000);
  return m < 60 ? "il y a " + Math.max(1, m) + " min" : m < 1440 ? "il y a " + Math.round(m / 60) + " h" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }); };
const distance = d => d == null ? "" : d < 1000 ? d + " m" : (d / 1000).toFixed(1).replace(".", ",") + " km";

export function ouvrir(code, conf) {
  CODE = code; CONF = conf || {}; FEN = document.getElementById("fen-signalements"); ZONE = FEN.querySelector("[data-zone]");
  const h = FEN.querySelector("h2"), avant = document.activeElement;
  h.textContent = "Incidents du quartier";
  const touche = e => { if (e.key === "Escape") fermer(); };
  const fermer = () => { FEN.hidden = true; h.textContent = "Signalements"; document.documentElement.classList.remove("modal-ouverte"); document.removeEventListener("keydown", touche); if (avant && avant.focus) avant.focus(); };
  FEN.querySelector("[data-fermer]").onclick = fermer;
  FEN.onclick = e => { if (e.target === FEN) fermer(); };
  document.addEventListener("keydown", touche);
  FEN.hidden = false; document.documentElement.classList.add("modal-ouverte");
  charger();
}

async function charger(message) {
  ZONE.innerHTML = `<p class="petit al-aide">Lecture des signalements de votre quartier…</p>`;
  let r;
  try { r = await appelSignal("referent_liste", { code: CODE, appareil: appareil() }); }
  catch (e) { ZONE.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p>`; return; }
  // Incidents masqués sur ce téléphone (15/12, sixtine) : retirés de l'écran, rien ne change pour la mairie.
  const masques = lireMasques(), tous = r.signalements || [], l = VOIR_MASQUES ? tous : tous.filter(s => !masques.includes(s.id));
  const nbM = tous.filter(s => masques.includes(s.id)).length;
  ZONE.innerHTML = (message ? `<p class="al-msg ok" role="status">${esc(message)}</p>` : "")
    + `<div class="mq-meteo" data-meteo-quartier hidden></div>`
    + `<p class="petit al-aide">Merci ${esc(r.nom || "")} ! ${r.rayon ? "Signalements à moins de " + esc(distance(r.rayon)) + " de chez vous." : "Signalements de toute la commune."} Un appui suffit pour aider la mairie.</p>`
    + (r.utiles_min ? `<p class="petit al-aide">⭐ ${r.prioritaire ? "Vos signalements passent en priorité." : `${r.utiles} sur ${r.utiles_min} : après ${r.utiles_min} photos ou signalements utiles, vos signalements passent en priorité.`}</p>` : "")
    + (l.length ? l.map(s => {
      const ouvert = s.etat !== "regle";
      const m = masques.includes(s.id);
      return `<div class="sg-ligne sg-quartier${m ? " masque" : ""}" data-id="${esc(s.id)}"><div class="sg-txt"><b>${esc(s.nom)}</b>${s.compteur > 1 ? ` <span class="sg-prio">×${esc(s.compteur)}</span>` : ""}`
        + `<span class="petit">${esc(s.adresse || "")}${s.distance != null ? " · " + esc(distance(s.distance)) : ""} · ${esc(quand(s.date))}</span>`
        + (ouvert ? `<div class="sg-quartier-btn"><button type="button" class="second" data-quoi="toujours"${s.confirme ? " disabled" : ""}>${s.confirme ? "✓ Confirmé" : "Toujours là"}</button><button type="button" class="second" data-quoi="regle">Réglé, vu sur place</button></div><span class="petit" data-qmsg></span>` : "")
        + `</div><span class="sg-etat et-${esc(s.etat)}">${esc(ETATS[s.etat] || "")}</span><button type="button" class="mq-masquer" data-cacher-incident aria-label="${m ? "Réafficher" : "Masquer"}" title="${m ? "Réafficher" : "Masquer de mon écran"}">${m ? "↺" : "×"}</button></div>`;
    }).join("") : `<p class="petit al-aide">${nbM ? "Rien d'autre à voir : les incidents restants sont masqués." : (r.rayon ? "Rien de signalé autour de chez vous en ce moment. 👍" : "Rien de signalé dans la commune en ce moment. 👍")}</p>`)
    + (nbM ? `<p class="sg-effacer"><button type="button" class="lien-clair sg-lien" data-voir-masques>${VOIR_MASQUES ? "Cacher les incidents masqués" : "Voir les incidents masqués (" + nbM + ")"}</button></p>` : "");
  ZONE.querySelectorAll("[data-cacher-incident]").forEach(b => b.onclick = () => {
    const id = b.closest("[data-id]").dataset.id, ms = lireMasques();
    garderMasques(ms.includes(id) ? ms.filter(x => x !== id) : ms.concat(id)); charger();
  });
  const vm = ZONE.querySelector("[data-voir-masques]"); if (vm) vm.onclick = () => { VOIR_MASQUES = !VOIR_MASQUES; charger(); };
  meteoQuartier(ZONE.querySelector("[data-meteo-quartier]"), r.centre, r.rayon, r.favoris);
  ZONE.querySelectorAll("[data-quoi]").forEach(b => b.onclick = async () => {
    const d = b.closest("[data-id]"), msg = d.querySelector("[data-qmsg]");
    d.querySelectorAll("button").forEach(x => x.disabled = true); msg.textContent = "…";
    try { const x = await appelSignal("referent_confirmer", { code: CODE, id: d.dataset.id, quoi: b.dataset.quoi }); charger(x.message); }
    catch (e) { msg.textContent = e.message; d.querySelectorAll("button").forEach(x => x.disabled = false); }
  });
}

/* 01/01 (LAURENT) : sans quartier fixé par la mairie, tous les points de la commune, ses favoris (d'après ses photos) en premier. */
/* Météo des points de tri DU QUARTIER (15/12, demande de sixtine) : mêmes données et même calcul que la page publique
 * de la météo (donnees.json + bac-score.js de la Collecte), limités aux points de tri à moins de « rayon » de chez le référent. */
const COULEUR = { A: "#2E7D4F", B: "#65A30D", C: "#CA8A04", D: "#EA580C", E: "#DC2626" };
async function meteoQuartier(el, centre, rayon, favoris) {
  const page = CONF.habitants && CONF.habitants.meteo;
  if (!el || !/^https:\/\//.test(page || "")) return;
  const zone = !!(centre && rayon), fav = favoris || [], rang = c => fav.includes(c) ? fav.indexOf(c) : fav.length;
  try {
    const base = new URL("./", page.split("#")[0]).href;
    const [BS, CF, d] = await Promise.all([import(base + "bac-score.js"), import(base + "config.js"), fetch(base + "donnees.json", { cache: "no-cache" }).then(x => x.json())]);
    await CF.chargerBareme(BS.appliquerBareme, base + "../bareme.json").catch(() => {});
    const n = BS.normaliser(d), loin = s => { if (!zone) return 0; const R = 6371000, k = Math.PI / 180, a = Math.sin((s.lat - centre.lat) * k / 2) ** 2 + Math.cos(centre.lat * k) * Math.cos(s.lat * k) * Math.sin((s.lon - centre.lon) * k / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(a)); };
    const sites = new Set(n.REF.filter(x => !zone || (isFinite(x.lat) && isFinite(x.lon) && loin(x) <= rayon)).map(x => x.site));
    const res = BS.resume(n.REF.filter(x => sites.has(x.site)), n.OBS.filter(o => sites.has(o.site)), { commune: n.commune });
    const pts = res.points.map(p => Object.assign(p, { d: loin(n.REF.find(x => x.site === p.code)) })).sort((a, b) => rang(a.code) - rang(b.code) || a.d - b.d || String(a.nom).localeCompare(String(b.nom)));
    const pastille = (l, grand) => `<span class="mq-lettre${grand ? " grand" : ""}" style="background:${COULEUR[l] || "#9CA3AF"}">${esc(l || "?")}</span>`;
    el.innerHTML = `<div class="mq-tete">${pastille(res.global && res.global.lettre, true)}<div><b>${zone ? "Météo de mon quartier" : "Mes points de collecte"}</b><span class="petit">${res.global ? esc(res.global.lab) + " · " : ""}${pts.length} emplacement${pts.length > 1 ? "s" : ""} de poubelles${zone ? " à moins de " + esc(distance(rayon)) : " dans la commune"}</span></div></div>`
      + (zone ? "" : `<p class="petit al-aide">${fav.length ? "⭐ Vos points favoris, d'après vos photos, sont en premier." : "Vous pouvez photographier tous les points. Vos favoris ⭐ se feront tout seuls, d'après vos photos."}</p>`)
      + (pts.length ? `<ul class="mq-liste">${pts.map(p => `<li>${pastille(p.lettre)}<span><b>${fav.includes(p.code) ? "⭐ " : ""}${esc(p.nom)}</b><span class="petit">${zone ? esc(distance(Math.round(p.d))) + " · " : ""}${p.dernier ? "relevé " + esc(quand(p.dernier)) : "jamais relevé"}</span></span></li>`).join("")}</ul>`
        : `<p class="petit al-aide">Aucune poubelle enregistrée${zone ? " près de chez vous" : ""}.</p>`)
      + `<button type="button" class="sg-btn-meteo" data-meteo-detail><span class="ico-meteo" aria-hidden="true">${ICONES.meteo}</span> Photos et historique${zone ? " de mon quartier" : ""}</button>`
      + `<p class="petit al-aide">Une photo avec « Photographier les poubelles » met cette météo à jour.</p>`;
    el.hidden = false;
    // Le détail = exactement la page Météo, limitée au quartier (?autour=lat,lon,rayon), en plein écran.
    const voir = () => pleinEcran(page.split("#")[0].split("?")[0] + (!zone ? "" : "?autour=" + [centre.lat, centre.lon, rayon].map(x => +(+x).toFixed(6)).join(",")), zone ? undefined : "Météo des poubelles");
    el.querySelector("[data-meteo-detail]").onclick = voir;
    el.querySelector(".mq-tete").onclick = voir; el.querySelector(".mq-tete").style.cursor = "pointer";
  } catch (e) { /* météo indisponible : la liste des signalements suffit */ }
}

export function pleinEcran(u, titre = "Météo de mon quartier") {
  const v = document.createElement("div"); v.className = "voile sg-meteo"; v.setAttribute("role", "dialog"); v.setAttribute("aria-modal", "true"); v.setAttribute("aria-label", titre);
  v.innerHTML = `<div class="feuille chat"><div class="chat-tete"><h2>${esc(titre)}</h2><button type="button" data-fermer aria-label="Fermer">×</button></div>`
    + `<iframe src="${esc(u)}" title="${esc(titre)}" referrerpolicy="no-referrer"></iframe></div>`;
  const fermer = () => { v.remove(); document.removeEventListener("keydown", touche, true); };
  const touche = e => { if (e.key === "Escape") { e.stopPropagation(); fermer(); } };
  v.querySelector("[data-fermer]").onclick = fermer; v.onclick = e => { if (e.target === v) fermer(); };
  document.addEventListener("keydown", touche, true); document.body.appendChild(v);
}
