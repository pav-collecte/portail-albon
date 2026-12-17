/* Tuile habitants « Réserver une salle communale » (17/12, sixtine : « la dernière demande de réservation ») :
 * - le formulaire de demande (page publique de l'appli Salles) s'ouvre DANS l'appli de la mairie (fenêtre plein écran) ;
 * - une fois la demande envoyée, la page prévient l'appli (postMessage pavSallesDemande) : le numéro est gardé sur CE téléphone ;
 * - la tuile montre alors « Votre demande » et son état (en attente / acceptée / refusée), relu au serveur (action publique
 *   demande-suivi : le numéro sert de clé, rien de personnel n'est renvoyé) ;
 * - sans demande en cours : « Prochain samedi libre » de la plus grande salle, d'après demande-infos.json (copie publique),
 *   seulement si la commune affiche le calendrier des créneaux pris. Vaut pour toutes les communes, rien à régler. */
const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const jourFr = s => { const [a, m, j] = s.split("-").map(Number); return new Date(a, m - 1, j).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }); };
const heure = h => /^\d{2}:\d{2}/.test(h || "") ? (+h.slice(0, 2)) + " h" + (h.slice(3, 5) !== "00" ? " " + h.slice(3, 5) : "") : "";
const ETATS = {   // titre court (la pastille est étroite), libellé complet pour les lecteurs d'écran
  attente: ["⏳ En attente", "Votre demande est en attente de réponse"],
  acceptee: ["✅ Acceptée", "Votre demande est acceptée"],
  refusee: ["❌ Refusée", "Votre demande est refusée (réponse envoyée par e-mail)"],
  annulee: ["Annulée", "Votre demande est annulée"],
};

export async function brancher(conf, demo) {
  const a = document.querySelector('#tuiles a[data-id="salles"]'); if (!a) return;
  const page = a.getAttribute("href") || ""; let base, origine;
  try { base = new URL("./", page.split("#")[0]).href; origine = new URL(base).origin; } catch { return; }
  const CLE = "pav-portail-salles-demandes-" + ((conf.commune && conf.commune.id) || "commune");
  const lire = () => { try { const l = JSON.parse(localStorage.getItem(CLE) || "[]"); return Array.isArray(l) ? l : []; } catch { return []; } };
  const garder = l => { try { localStorage.setItem(CLE, JSON.stringify(l.slice(0, 5))); } catch {} };

  // Le formulaire s'ouvre dans l'appli : c'est ce qui permet de garder le numéro de la demande sur le téléphone.
  const ouvrir = () => import("./referent.js").then(m => m.pleinEcran(page, "Réserver une salle communale"));
  a.removeAttribute("target"); a.onclick = e => { e.preventDefault(); ouvrir(); };

  window.addEventListener("message", e => {
    if (e.origin !== origine) return;
    const d = e.data && e.data.pavSallesDemande;
    if (!d || !/^res-[A-Za-z0-9]{6,}$/.test(String(d.id || "")) || !/^\d{4}-\d{2}-\d{2}$/.test(String(d.date || ""))) return;
    garder([{ id: d.id, salle: String(d.salle || "").slice(0, 80), date: d.date, debut: String(d.debut || "").slice(0, 5), fin: String(d.fin || "").slice(0, 5), etat: "attente", recu: Date.now() }]
      .concat(lire().filter(x => x.id !== d.id)));
    dessiner();
  });

  let INFOS;
  const infos = async () => INFOS !== undefined ? INFOS : (INFOS = await fetch(base + "demande-infos.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null).catch(() => null));

  async function dessiner() {
    const auj = iso(new Date());
    const l = lire().filter(x => x.date >= auj || Date.now() - (x.recu || 0) < 2 * 86400000);
    const m = l.sort((x, y) => (y.recu || 0) - (x.recu || 0))[0];
    if (m) {
      const [t, s] = ETATS[m.etat] || ETATS.attente;
      poser(`<b><span>${esc(t)}</span><u aria-hidden="true">›</u></b><i>${esc("Ma demande · " + jourFr(m.date) + (heure(m.debut) ? " · " + heure(m.debut) : "") + (m.salle ? " · " + m.salle : ""))}</i>`,
        `${s} : ${m.salle || ""}, ${jourFr(m.date)}`, ETATS[m.etat] ? m.etat : "attente");
      return;
    }
    // Pas de demande : prochain samedi libre de la plus grande salle (calendrier public seulement).
    const I = await infos();
    if (!I || !I.ok || I.calendrier === false || !Array.isArray(I.salles) || !I.salles.length) return poser("");
    const cap = s => Number(String(s.capacite || "").replace(/\D/g, "")) || 0;
    const sal = I.salles.slice().sort((x, y) => cap(y) - cap(x))[0];
    const pris = new Set((I.occupe || []).filter(o => o.salle === sal.id).map(o => o.date));
    const d = new Date(); d.setHours(12, 0, 0, 0);
    const premier = /^\d{4}-\d{2}-\d{2}$/.test(I.premier || "") ? I.premier : auj, dernier = /^\d{4}-\d{2}-\d{2}$/.test(I.dernier || "") ? I.dernier : "9999-12-31";
    let libre = "";
    for (let k = 0; k < 400 && !libre; k++, d.setDate(d.getDate() + 1)) { const s = iso(d); if (s > dernier) break; if (d.getDay() === 6 && s >= premier && !pris.has(s)) libre = s; }
    if (!libre) return poser("");
    poser(`<b><span>Samedi libre</span><u aria-hidden="true">›</u></b><i>${esc(jourFr(libre) + " · " + sal.nom)}</i>`, `Prochain samedi libre : ${sal.nom}, ${jourFr(libre)}. Faire une demande`, "libre");
  }
  function poser(html, aria, etat) {
    let el = a.querySelector(".tuile-info");
    if (!html) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("span"); el.className = "tuile-info"; a.querySelector(":scope > span:not(.pastille)").appendChild(el); }
    el.innerHTML = html; el.dataset.etat = etat || ""; el.setAttribute("aria-label", aria);
  }

  // État relu au serveur (demandes encore à venir), à l'ouverture puis toutes les 5 min quand l'appli est visible.
  async function relire() {
    const l = lire(), ids = l.filter(x => x.date >= iso(new Date()) || x.etat === "attente").map(x => x.id).slice(0, 5);
    if (!ids.length || demo || document.hidden) return;
    try {
      const c = await fetch(base + "config.json", { cache: "no-cache" }).then(r => r.json());
      const s = c.salles || {}, url = s.endpoint || (c.agenda && c.agenda.endpoint ? String(c.agenda.endpoint).replace(/pav-agenda(\/?)$/, "pav-salles$1") : "");
      if (!/^https:\/\//.test(url)) return;
      const j = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "demande-suivi", commune: (c.commune && (c.commune.id || c.commune.nom)) || "", ids }) }).then(r => r.json());
      if (!j || !j.ok || !Array.isArray(j.demandes)) return;
      const nv = lire().map(x => { const r = j.demandes.find(y => y.id === x.id); return r ? Object.assign(x, r.etat === "inconnue" ? { etat: "annulee" } : { etat: r.etat, salle: r.salle || x.salle, date: r.date || x.date, debut: r.debut || x.debut }) : x; });
      garder(nv); dessiner();
    } catch {}
  }
  await dessiner(); relire();
  setInterval(relire, 5 * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) relire(); });
}
