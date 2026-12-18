/* « Poser une question à la mairie » : chatbot ouvert directement dans le portail.
 * Deux cas (réglés dans la console, onglet Appli mairie → Chatbot ; n8n écrit config.json → chatbot) :
 *  - chatbot du site de la mairie (cas d'Albon) : POST { message, sessionId } → { reply } ;
 *  - chatbot « clé en main » (chatbot.cle = true, workflow « PAV — chatbot », webhook pav-chatbot) :
 *      accueil { commune, appareil } → { accueil, suggestions, reponses: [{ id, question, reponse, date }], attente: [id] }
 *      question { commune, appareil, message, historique } → { id, reponse, transmettre }
 *      transmettre { commune, appareil, id } · avis { commune, appareil, id, utile } · mes_reponses (= accueil)
 *      ecrire { commune, appareil, message } → { id, message } : « ✉️ Écrire à la mairie », message direct à l'équipe, sans le chatbot.
 *    S'il ne sait pas : « Transmettre à la mairie » ; la réponse de la mairie revient ici, avec une pastille 🔔 sur la tuile.
 *    « appareil » = identifiant au hasard gardé par le téléphone (pas de compte, pas de nom).
 * Sans chatbot réglé, la tuile ouvre simplement son lien (habitants.question). */
const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
/* Texte de la réponse : échappé, puis liens https rendus cliquables et **gras** respecté. */
const rendu = t => esc(t)
  .replace(/\*\*([^*\n]{1,200})\*\*/g, "<b>$1</b>")
  .replace(/\[([^\]\n]{1,200})\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
  .replace(/(^|[\s(])(https:\/\/[^\s<)]+[^\s<).,;:!?])/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');

let CONF = {}, SESSION = "", HIST = [], ACCUEILLI = false;
export const actif = conf => !!(conf && conf.chatbot && /^https:\/\//.test(conf.chatbot.endpoint || ""));
const cleEnMain = conf => actif(conf) && conf.chatbot.cle === true;

/* ── Mémoire du téléphone (clé en main) : identifiant, questions transmises, réponses de la mairie déjà vues ── */
const cleMem = () => "pav-chat-" + ((CONF.commune && CONF.commune.id) || "commune");
function memoire() {
  let m = null; try { m = JSON.parse(localStorage.getItem(cleMem()) || "null"); } catch { m = null; }
  if (!m || !/^[A-Za-z0-9-]{8,64}$/.test(m.appareil || "")) m = { appareil: crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, "0")).join(""), attente: [], vus: [] };
  m.attente = Array.isArray(m.attente) ? m.attente.slice(-50) : []; m.vus = Array.isArray(m.vus) ? m.vus.slice(-100) : [];
  return m;
}
const garder = m => { try { localStorage.setItem(cleMem(), JSON.stringify(m)); } catch {} };
async function appelChat(action, donnees = {}) {
  const m = memoire(); garder(m);
  const corps = Object.assign({ action, commune: CONF.chatbot.commune || (CONF.commune && CONF.commune.id), appareil: m.appareil }, donnees);
  const r = await fetch(CONF.chatbot.endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  const j = await r.json().catch(() => null);
  if (!j) throw new Error("Le chatbot ne répond pas pour le moment. Réessayez dans un instant.");
  if (j.ok === false) { const e = new Error(j.message || "Demande refusée."); e.serveur = true; throw e; }
  return j;
}

/* Pastille 🔔 : réponses de la mairie pas encore vues (seulement si une question a été transmise depuis ce téléphone). */
let NOUVELLES = [];
export async function verifier(conf, signaler) {
  CONF = conf;
  if (!cleEnMain(conf)) return 0;
  const m = memoire(); if (!m.attente.length) return 0;
  try {
    const j = await appelChat("mes_reponses");
    NOUVELLES = (j.reponses || []).filter(x => m.attente.includes(x.id) && !m.vus.includes(x.id));
    const attente = new Set(j.attente || []);
    m.attente = m.attente.filter(id => attente.has(id) || NOUVELLES.some(x => x.id === id)); garder(m);
  } catch { NOUVELLES = []; }
  if (signaler) signaler(NOUVELLES.length);
  return NOUVELLES.length;
}

export function ouvrir(conf, apresVu) {
  CONF = conf;
  const d = document.getElementById("chat"), fil = d.querySelector("[data-fil]"), f = d.querySelector("[data-form]"), champ = f.querySelector("textarea");
  const cle = cleEnMain(conf);
  if (!SESSION) SESSION = "portail-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const ajouter = (cls, html) => { const b = document.createElement("div"); b.className = "bulle " + cls; b.innerHTML = html; fil.appendChild(b); fil.scrollTop = fil.scrollHeight; return b; };
  const defaut = "Posez-moi votre question sur la commune : horaires, démarches, salles, événements, menus de la cantine… Je réponds à partir du site de la mairie.";
  const nomCommune = (conf.commune && conf.commune.nom) || "";
  const accueil = t => '<b class="cb-salut">👋 Bonjour !</b>' + esc(String(t || "").replace(/^\s*bonjour\s*[!,.]?\s*/i, ""));
  d.querySelector("[data-titre]").textContent = "Assistant de la mairie";
  d.querySelector("[data-soustitre]").textContent = nomCommune ? nomCommune + " · répond en quelques secondes" : "En ligne, répond en quelques secondes";
  if (!fil.children.length) ajouter("mairie accueil", accueil(conf.chatbot.accueil || defaut));
  const m = conf.chatbot.mentions;
  d.querySelector("[data-note]").innerHTML = "Vos questions sont conservées " + (+conf.chatbot.conservation || 6) + " mois pour améliorer les réponses. Ne donnez pas d'informations personnelles."
    + (/^https:\/\//.test(m || "") ? ` <a href="${esc(m)}" target="_blank" rel="noopener">En savoir plus</a>` : "");
  const avant = document.activeElement;
  const fermer = () => { d.hidden = true; document.documentElement.classList.remove("modal-ouverte"); document.removeEventListener("keydown", touche); if (avant && avant.focus) avant.focus(); };
  const touche = e => { if (e.key === "Escape") fermer(); };
  d.querySelector("[data-fermer]").onclick = fermer;
  d.onclick = e => { if (e.target === d) fermer(); };
  document.addEventListener("keydown", touche);
  champ.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } };

  /* Téléphone : après l'envoi on ferme le clavier ; la réponse s'affiche à partir de son début (pas collée en bas). */
  const tactile = matchMedia("(pointer: coarse)").matches;
  const voir = b => { b.dataset.vu = "1"; requestAnimationFrame(() => { const h = fil.scrollTop + b.getBoundingClientRect().top - fil.getBoundingClientRect().top - 8; fil.scrollTop = h; }); };
  /* « ✉️ Écrire à la mairie » (clé en main) : toujours visible ; un appui = la saisie part directement à l'équipe, pas au chatbot. */
  const barre = d.querySelector("[data-ecrire]");
  let DIRECT = false;
  const mode = on => {
    DIRECT = on; barre.classList.toggle("actif", on);
    barre.innerHTML = on ? '<span>✉️ Votre message part directement à la mairie. Une personne vous répondra ici.</span><button type="button" data-annuler>Annuler</button>'
      : '<button type="button" data-direct>✉️ Écrire à la mairie</button>';
    champ.placeholder = on ? "Votre message à la mairie…" : "Écrivez votre question…";
    champ.maxLength = on ? 1000 : 500;
    const b = barre.querySelector("button"); b.onclick = () => { mode(!on); champ.focus(); };
  };
  barre.hidden = !cle; if (cle) mode(false);
  /* Suggestions (questions fréquentes) : un appui = la question est posée. */
  const suggestions = liste => {
    fil.querySelectorAll(".chat-sugg").forEach(x => x.remove());
    if (!liste || !liste.length) return;
    const z = document.createElement("div"); z.className = "chat-sugg";
    liste.slice(0, 4).forEach(s => { const b = document.createElement("button"); b.type = "button"; b.textContent = s; b.onclick = () => { z.remove(); champ.value = s; f.requestSubmit(); }; z.appendChild(b); });
    fil.appendChild(z); fil.scrollTop = fil.scrollHeight;
  };
  /* Réponses de la mairie arrivées depuis la dernière visite. */
  const reponsesMairie = liste => {
    const mem = memoire();
    liste.forEach(x => {
      ajouter("mairie reponse-mairie", `<span class="chat-etiq">📬 Réponse de la mairie</span><i>« ${esc(x.question)} »</i>\n\n${rendu(x.reponse)}`);
      if (!mem.vus.includes(x.id)) mem.vus.push(x.id);
      mem.attente = mem.attente.filter(id => id !== x.id);
    });
    garder(mem); NOUVELLES = []; if (apresVu) apresVu(0);
  };
  if (cle && !ACCUEILLI) {
    ACCUEILLI = true;
    appelChat("accueil").then(j => {
      const mem = memoire(), nouv = (j.reponses || []).filter(x => !mem.vus.includes(x.id));
      if (j.accueil && fil.children.length === 1 && !conf.chatbot.accueil) fil.firstChild.innerHTML = accueil(j.accueil);
      if (nouv.length) reponsesMairie(nouv.reverse());
      suggestions(j.suggestions);
    }).catch(() => { ACCUEILLI = false; });
  } else if (cle && NOUVELLES.length) reponsesMairie(NOUVELLES.slice());

  /* Sous une réponse : 👍 / 👎 et, si le chatbot ne sait pas (ou réponse jugée inutile), « Transmettre à la mairie ». */
  const actions = (bulle, id, transmettre) => {
    const z = document.createElement("div"); z.className = "chat-actions";
    const btnT = () => {
      if (z.querySelector("[data-transmettre]") || z.dataset.transmise) return;
      const b = document.createElement("button"); b.type = "button"; b.dataset.transmettre = ""; b.className = "chat-transmettre";
      b.textContent = "📨 Transmettre ma question à la mairie";
      b.onclick = async () => {
        b.disabled = true; b.textContent = "Envoi…";
        try {
          const j = await appelChat("transmettre", { id });
          z.dataset.transmise = "1";
          const mem = memoire(); if (!mem.attente.includes(id)) mem.attente.push(id); garder(mem);
          b.replaceWith(Object.assign(document.createElement("p"), { className: "chat-ok", textContent: "✓ " + (j.message || "Question transmise à la mairie. La réponse arrivera ici, dans l'appli.") }));
        } catch (e) { b.disabled = false; b.textContent = "📨 Transmettre ma question à la mairie"; alerteLocale(z, e.message); }
      };
      z.prepend(b);
    };
    if (transmettre) btnT();
    const avis = document.createElement("span"); avis.className = "chat-avis";
    avis.innerHTML = `<button type="button" data-utile="oui" aria-label="Réponse utile">👍</button><button type="button" data-utile="non" aria-label="Réponse pas utile">👎</button>`;
    avis.onclick = async e => {
      const b = e.target.closest("button"); if (!b) return;
      const utile = b.dataset.utile === "oui";
      avis.innerHTML = `<span class="petit">${utile ? "Merci !" : "Merci, c'est noté."}</span>`;
      if (!utile) btnT();
      appelChat("avis", { id, utile }).catch(() => {});
    };
    z.appendChild(avis);
    bulle.after(z); if (!bulle.dataset.vu) fil.scrollTop = fil.scrollHeight;
  };
  const alerteLocale = (z, t) => { const p = document.createElement("p"); p.className = "chat-erreur"; p.textContent = t; z.after(p); setTimeout(() => p.remove(), 6000); };

  f.onsubmit = async e => {
    e.preventDefault();
    const q = champ.value.trim(); if (!q) return;
    fil.querySelectorAll(".chat-sugg").forEach(x => x.remove());
    const btn = f.querySelector("button");
    if (cle && DIRECT) {
      champ.value = ""; ajouter("moi direct", esc(q)); btn.disabled = true; if (tactile) champ.blur();
      const att = ajouter("mairie attente", '<span class="cb-points" aria-hidden="true"><i></i><i></i><i></i></span><span>Envoi à la mairie…</span>');
      try {
        const j = await appelChat("ecrire", { message: q.slice(0, 1000) });
        const mem = memoire(); if (j.id && !mem.attente.includes(j.id)) mem.attente.push(j.id); garder(mem);
        att.className = "bulle mairie"; att.innerHTML = "✓ " + esc(j.message || "Message envoyé à la mairie. La réponse arrivera ici, dans l'appli.");
        mode(false);
      } catch (err) { att.className = "bulle mairie"; att.innerHTML = esc(err && err.serveur ? err.message : "Le message n'est pas parti. Réessayez dans un instant."); champ.value = q; }
      btn.disabled = false; fil.scrollTop = fil.scrollHeight; if (!tactile) champ.focus(); return;
    }
    champ.value = ""; ajouter("moi", esc(q));
    if (tactile) champ.blur();   // téléphone : le clavier se ferme, la réponse a toute la place
    btn.disabled = true;
    const att = ajouter("mairie attente", '<span class="cb-points" aria-hidden="true"><i></i><i></i><i></i></span><span data-att>Je cherche la réponse…</span>');
    const relance = setTimeout(() => { const t = att.querySelector("[data-att]"); if (t) t.textContent = "Je fouille le site de la mairie, encore un instant…"; }, 8000);
    try {
      if (cle) {
        const j = await appelChat("question", { message: q.slice(0, 500), historique: HIST.slice(-3) });
        att.className = "bulle mairie"; att.innerHTML = rendu(j.reponse || ""); voir(att);
        HIST.push({ q: q.slice(0, 300), r: String(j.reponse || "").slice(0, 600) }); HIST = HIST.slice(-3);
        if (j.id) actions(att, j.id, !!j.transmettre);
      } else {
        const r = await fetch(CONF.chatbot.endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: q.slice(0, 500), sessionId: SESSION }) });
        const j = await r.json().catch(() => null);
        if (!r.ok || !j || !j.reply) throw new Error();
        att.className = "bulle mairie"; att.innerHTML = rendu(j.reply); voir(att);
      }
    } catch (err) {
      att.className = "bulle mairie";
      att.innerHTML = esc(err && err.serveur ? err.message : "Désolé, je n'arrive pas à répondre pour le moment. Réessayez dans un instant ou contactez l'accueil de la mairie.");
    }
    clearTimeout(relance); btn.disabled = false; if (!att.dataset.vu) fil.scrollTop = fil.scrollHeight; if (!tactile) champ.focus();
  };
  document.documentElement.classList.add("modal-ouverte");
  d.hidden = false; if (!tactile) champ.focus();
}
