/* « Poser une question à la mairie » : le chatbot du site de la mairie, ouvert directement dans le portail.
 * Même serveur que le widget du site (config.json → chatbot.endpoint, ex. webhook n8n « chatbot-mairie ») :
 *   POST { message, sessionId } → { reply }   (réponses tirées du site de la mairie, avec le lien de la page source).
 * Sans chatbot réglé, la tuile ouvre simplement son lien (habitants.question). */
const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
/* Texte de la réponse : échappé, puis liens https rendus cliquables et **gras** respecté. */
const rendu = t => esc(t)
  .replace(/\*\*([^*\n]{1,200})\*\*/g, "<b>$1</b>")
  .replace(/\[([^\]\n]{1,200})\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
  .replace(/(^|[\s(])(https:\/\/[^\s<)]+[^\s<).,;:!?])/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');

let CONF = {}, SESSION = "";
export const actif = conf => !!(conf && conf.chatbot && /^https:\/\//.test(conf.chatbot.endpoint || ""));

export function ouvrir(conf) {
  CONF = conf;
  const d = document.getElementById("chat"), fil = d.querySelector("[data-fil]"), f = d.querySelector("[data-form]"), champ = f.querySelector("textarea");
  if (!SESSION) SESSION = "portail-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const ajouter = (cls, html) => { const b = document.createElement("div"); b.className = "bulle " + cls; b.innerHTML = html; fil.appendChild(b); fil.scrollTop = fil.scrollHeight; return b; };
  if (!fil.children.length) ajouter("mairie", esc(conf.chatbot.accueil || "Bonjour ! Posez votre question sur la commune : horaires, démarches, salles, événements, menus de la cantine… Je réponds à partir du site de la mairie."));
  const m = conf.chatbot.mentions;
  d.querySelector("[data-note]").innerHTML = "Vos questions sont conservées 6 mois pour améliorer les réponses. Ne donnez pas d'informations personnelles."
    + (/^https:\/\//.test(m || "") ? ` <a href="${esc(m)}" target="_blank" rel="noopener">En savoir plus</a>` : "");
  const avant = document.activeElement;
  const fermer = () => { d.hidden = true; document.documentElement.classList.remove("modal-ouverte"); document.removeEventListener("keydown", touche); if (avant && avant.focus) avant.focus(); };
  const touche = e => { if (e.key === "Escape") fermer(); };
  d.querySelector("[data-fermer]").onclick = fermer;
  d.onclick = e => { if (e.target === d) fermer(); };
  document.addEventListener("keydown", touche);
  champ.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } };
  f.onsubmit = async e => {
    e.preventDefault();
    const q = champ.value.trim(); if (!q) return;
    champ.value = ""; ajouter("moi", esc(q));
    const btn = f.querySelector("button"); btn.disabled = true;
    const att = ajouter("mairie attente", "Je cherche sur le site de la mairie…");
    try {
      const r = await fetch(CONF.chatbot.endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: q.slice(0, 500), sessionId: SESSION }) });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || !j.reply) throw new Error();
      att.className = "bulle mairie"; att.innerHTML = rendu(j.reply);
    } catch {
      att.className = "bulle mairie"; att.innerHTML = esc("Désolé, je n'arrive pas à répondre pour le moment. Réessayez dans un instant ou contactez l'accueil de la mairie.");
    }
    btn.disabled = false; fil.scrollTop = fil.scrollHeight; champ.focus();
  };
  document.documentElement.classList.add("modal-ouverte");
  d.hidden = false; champ.focus();
}
