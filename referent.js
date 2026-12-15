/* « Mon quartier » du référent de quartier (15/12, demande de sixtine) : habitant accepté par la mairie.
 * Il voit les signalements autour de chez lui (sans photo ni donnée des autres habitants) et dit en un appui
 * « Toujours là » (le compteur monte, priorité haute au moins) ou « Réglé, vu sur place » (la mairie est prévenue par e-mail).
 * Ses propres signalements partent de la tuile « Signaler un problème » : marqués « Référent », en priorité. */
import { appelSignal } from "./serveur.js";

const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ETATS = { recu: "Signalé", encours: "Pris en charge", transmis: "Transmis", regle: "Réglé" };
let CODE = "", FEN = null, ZONE = null;

const quand = s => { const d = new Date(s); if (isNaN(d)) return ""; const m = Math.round((Date.now() - d) / 60000);
  return m < 60 ? "il y a " + Math.max(1, m) + " min" : m < 1440 ? "il y a " + Math.round(m / 60) + " h" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }); };
const distance = d => d == null ? "" : d < 1000 ? d + " m" : (d / 1000).toFixed(1).replace(".", ",") + " km";

export function ouvrir(code) {
  CODE = code; FEN = document.getElementById("fen-signalements"); ZONE = FEN.querySelector("[data-zone]");
  const h = FEN.querySelector("h2"), avant = document.activeElement;
  h.textContent = "Mon quartier";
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
  try { r = await appelSignal("referent_liste", { code: CODE }); }
  catch (e) { ZONE.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p>`; return; }
  const l = r.signalements || [];
  ZONE.innerHTML = (message ? `<p class="al-msg ok" role="status">${esc(message)}</p>` : "")
    + `<p class="petit al-aide">Merci ${esc(r.nom || "")} ! ${r.rayon ? "Signalements à moins de " + esc(distance(r.rayon)) + " de chez vous." : "Signalements de la commune."} Un appui suffit pour aider la mairie.</p>`
    + (l.length ? l.map(s => {
      const ouvert = s.etat !== "regle";
      return `<div class="sg-ligne sg-quartier" data-id="${esc(s.id)}"><div class="sg-txt"><b>${esc(s.nom)}</b>${s.compteur > 1 ? ` <span class="sg-prio">×${esc(s.compteur)}</span>` : ""}`
        + `<span class="petit">${esc(s.adresse || "")}${s.distance != null ? " · " + esc(distance(s.distance)) : ""} · ${esc(quand(s.date))}</span>`
        + (ouvert ? `<div class="sg-quartier-btn"><button type="button" class="second" data-quoi="toujours"${s.confirme ? " disabled" : ""}>${s.confirme ? "✓ Confirmé" : "Toujours là"}</button><button type="button" class="second" data-quoi="regle">Réglé, vu sur place</button></div><span class="petit" data-qmsg></span>` : "")
        + `</div><span class="sg-etat et-${esc(s.etat)}">${esc(ETATS[s.etat] || "")}</span></div>`;
    }).join("") : `<p class="petit al-aide">Rien de signalé autour de chez vous en ce moment. 👍</p>`);
  ZONE.querySelectorAll("[data-quoi]").forEach(b => b.onclick = async () => {
    const d = b.closest("[data-id]"), msg = d.querySelector("[data-qmsg]");
    d.querySelectorAll("button").forEach(x => x.disabled = true); msg.textContent = "…";
    try { const x = await appelSignal("referent_confirmer", { code: CODE, id: d.dataset.id, quoi: b.dataset.quoi }); charger(x.message); }
    catch (e) { msg.textContent = e.message; d.querySelectorAll("button").forEach(x => x.disabled = false); }
  });
}
