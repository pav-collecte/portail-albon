/* « Questions des habitants » (droit « chatbot », chatbot clé en main) : l'équipe répond aux questions que le chatbot
 * n'a pas su traiter et que l'habitant a transmises. La réponse part dans l'appli de l'habitant (pastille 🔔, pas d'e-mail)
 * et, si la case est cochée, le chatbot la réutilise ensuite pour tout le monde.
 * Workflow « PAV — chatbot » (webhook pav-chatbot), actions équipe :
 *   questions_liste { code } → { a_traiter, pas_utiles, traitees, stats } · questions_compte { code } → { a_traiter, pas_utiles }
 *   question_repondre { code, id, reponse, ajouter } · question_ignorer { code, id } */
import { memo } from "./serveur.js";
const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let CONF = {}, CODE = "", FEN = null, ZONE = null, DATA = null, VUE = "a_traiter";

export async function appelChat(conf, action, donnees = {}) {
  const c = conf.chatbot || {};
  if (!/^https:\/\//.test(c.endpoint || "")) throw new Error("Chatbot non réglé.");
  const corps = Object.assign({ action, commune: c.commune || (conf.commune && conf.commune.id) }, donnees);
  return memo(c.endpoint, corps, async () => {   // mémoire courte des lectures (serveur.js)
    const r = await fetch(c.endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
    const j = await r.json().catch(() => null);
    if (!j) throw new Error("Le serveur ne répond pas. Réessayez dans un instant.");
    if (j.ok === false) throw new Error(j.message || "Demande refusée.");
    return j;
  });
}
/* Pastille de la tuile : questions transmises à traiter. */
export async function compter(conf, code) {
  try { const r = await appelChat(conf, "questions_compte", { code }); return r.a_traiter || 0; } catch { return 0; }
}

const quand = s => { const d = new Date(s); if (isNaN(d)) return ""; const m = Math.round((Date.now() - d) / 60000);
  return m < 60 ? "il y a " + Math.max(1, m) + " min" : m < 1440 ? "il y a " + Math.round(m / 60) + " h" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }); };

export function ouvrir(conf, code) {
  CONF = conf; CODE = code; FEN = document.getElementById("fen-chatbot"); ZONE = FEN.querySelector("[data-zone]");
  const avant = document.activeElement;
  const touche = e => { if (e.key === "Escape") fermer(); };
  const fermer = () => { FEN.hidden = true; document.documentElement.classList.remove("modal-ouverte"); document.removeEventListener("keydown", touche); if (avant && avant.focus) avant.focus(); dispatchEvent(new Event("pav-chatbot")); };
  FEN.querySelector("[data-fermer]").onclick = fermer;
  FEN.onclick = e => { if (e.target === FEN) fermer(); };
  document.addEventListener("keydown", touche);
  FEN.hidden = false; document.documentElement.classList.add("modal-ouverte");
  charger();
}

async function charger(message) {
  if (!DATA) ZONE.innerHTML = `<p class="petit al-aide">Lecture des questions…</p>`;
  try { DATA = await appelChat(CONF, "questions_liste", { code: CODE }); }
  catch (e) { ZONE.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p>`; return; }
  dessiner(message);
}

function dessiner(message) {
  const n = k => (DATA[k] || []).length, st = DATA.stats || {};
  const onglets = [["a_traiter", "À traiter" + (n("a_traiter") ? " " + n("a_traiter") : "")], ["pas_utiles", "Pas utiles" + (n("pas_utiles") ? " " + n("pas_utiles") : "")], ["traitees", "Répondues"]];
  const liste = DATA[VUE] || [];
  ZONE.innerHTML = (message ? `<p class="al-msg ok" role="status">${esc(message)}</p>` : "")
    + `<p class="petit al-aide">Ce mois-ci : <b>${st.questions || 0}</b> question${st.questions > 1 ? "s" : ""}, <b>${st.trouvees || 0}</b> réponse${st.trouvees > 1 ? "s" : ""} trouvée${st.trouvees > 1 ? "s" : ""} par le chatbot, <b>${st.transmises || 0}</b> transmise${st.transmises > 1 ? "s" : ""} à la mairie.</p>`
    + `<div class="bascule sg-onglets" role="group" aria-label="Affichage">` + onglets.map(([k, t]) => `<button type="button" data-vue="${k}" aria-pressed="${VUE === k}">${t}</button>`).join("") + `</div>`
    + (liste.length ? liste.map(carte).join("") : `<p class="petit al-aide">${VUE === "a_traiter" ? "🎉 Aucune question en attente." : VUE === "pas_utiles" ? "Aucune réponse jugée inutile par les habitants." : "Aucune réponse de la mairie pour le moment."}</p>`);
  ZONE.querySelectorAll("[data-vue]").forEach(b => b.onclick = () => { VUE = b.dataset.vue; dessiner(); });
  ZONE.querySelectorAll("form[data-id]").forEach(brancher);
  ZONE.querySelectorAll("[data-ignorer]").forEach(b => b.onclick = async () => {
    b.disabled = true;
    try { const r = await appelChat(CONF, "question_ignorer", { code: CODE, id: b.dataset.ignorer }); await charger(r.message); }
    catch (e) { b.disabled = false; alert0(b, e.message); }
  });
}

function carte(x) {
  const fini = x.statut === "traite";
  return `<div class="cb-carte">${x.direct ? `<span class="cb-direct">✉️ Message direct d'un habitant</span>` : ""}<div class="cb-q"><b>« ${esc(x.question)} »</b><span class="petit">${esc(quand(x.date))}${x.fois > 1 ? " · posée " + x.fois + " fois" : ""}</span></div>`
    + (x.reponse ? `<details class="cb-bot"><summary>Ce que le chatbot a répondu</summary><p>${esc(x.reponse)}</p></details>` : "")
    + (fini ? `<p class="cb-rep"><b>Réponse de la mairie${x.par ? " (" + esc(x.par) + ")" : ""} :</b> ${esc(x.reponse_mairie)}${x.ajoutee ? `<br><span class="petit">✓ Ajoutée au chatbot</span>` : ""}</p>`
      : `<form class="cb-form" data-id="${esc(x.id)}"><label class="petit" for="cb-${esc(x.id)}">Votre réponse (l'habitant la verra dans l'appli)</label>`
        + `<textarea id="cb-${esc(x.id)}" name="reponse" rows="3" maxlength="1500" required></textarea>`
        + `<label class="cb-case"><input type="checkbox" name="ajouter"${x.direct ? "" : " checked"}> Ajouter cette réponse au chatbot (pour les prochains habitants)</label>`
        + `<div class="cb-boutons"><button type="submit" class="chat-transmettre">Envoyer la réponse</button><button type="button" class="cb-ignorer" data-ignorer="${esc(x.id)}">Ignorer</button></div></form>`)
    + `</div>`;
}

function brancher(f) {
  f.onsubmit = async e => {
    e.preventDefault();
    const rep = f.reponse.value.trim(); if (rep.length < 2) return;
    const b = f.querySelector("[type=submit]"); b.disabled = true; b.textContent = "Envoi…";
    try { const r = await appelChat(CONF, "question_repondre", { code: CODE, id: f.dataset.id, reponse: rep, ajouter: f.ajouter.checked }); await charger(r.message); }
    catch (err) { b.disabled = false; b.textContent = "Envoyer la réponse"; alert0(b, err.message); }
  };
}
const alert0 = (el, t) => { const p = document.createElement("p"); p.className = "al-msg ko"; p.textContent = t; el.closest(".cb-carte").appendChild(p); setTimeout(() => p.remove(), 6000); };
