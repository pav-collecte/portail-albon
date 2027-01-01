/* Appels au serveur n8n du portail. Un seul webhook (config.json → portail.endpoint), une « action » par demande.
 * Sans serveur configuré, ou avec « demo » dans l'adresse : réponses de démonstration (mock.js).
 *
 * Workflow n8n « PAV — portail (espace équipe) », webhook pav-portail (source : n8n/construire.py) :
 *   portail_entrer  { commune, code }  → { ok, nom, role, droits: ["collecte","agenda","salles"], dates: [{ debut, journee, titre, lieu }] }
 *   (dates : 3 prochaines de l'Agenda, si la personne y a droit ; portail_dates = même réponse)
 *   alertes_liste / alerte_publier { titre, message, niveau, fin, diffuser, id? } / alerte_terminer { id } : droit « alertes »
 * Les « Dernières nouvelles » ne passent pas par ici : n8n publie nouvelles.json dans le dépôt de la commune. */

let CONF = {}, DEMO = true;
export function regler(conf, demo) { CONF = conf || {}; DEMO = !!demo; }
export const enDemo = () => DEMO;

/* Mémoire courte des lectures (18/12, saturation Google signalée par sixtine) : chaque ouverture de l'appli par l'équipe
 * lisait le classeur une douzaine de fois (entrée, signalements ×2, messages, questions), et chaque passage
 * Collecte → appli, « Nouvelle version » ou réouverture recommençait tout. Les lectures identiques faites dans les
 * 45 s sont servies depuis cette mémoire (localStorage, pour que le passage Collecte → appli, qui ouvre une nouvelle
 * fenêtre, en profite aussi ; les entrées périmées sont effacées), et deux demandes identiques en même temps n'en font
 * qu'une. Toute écriture (n'importe quelle autre action) vide la mémoire. */
const LECTURES = new Set(["portail_entrer", "portail_dates", "alertes_liste", "signalements_liste", "messages_conversations",
  "questions_liste", "questions_compte", "equipe_liste", "referent_liste", "agent_contacts"]);
const DUREE = 45000, EN_COURS = new Map(), PREFIXE = "pav-portail-lu-";
function empreinte(t) { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
function nettoyer(tout) {
  try {
    Object.keys(localStorage).filter(k => k.startsWith(PREFIXE)).forEach(k => {
      let m = null; try { m = JSON.parse(localStorage.getItem(k)); } catch {}
      if (tout || !m || Date.now() - m.t >= DUREE) localStorage.removeItem(k);
    });
  } catch {}
}
// GEN change à chaque écriture : une lecture partie AVANT (ou pendant) une écriture ne garde pas son résultat en mémoire,
// sinon la pastille revenait à l'ancien nombre après « Traité » (19/12, sixtine : il fallait recharger la page).
let GEN = 0;
export function oublierLectures() { GEN++; EN_COURS.clear(); nettoyer(true); }
nettoyer(false);
export async function memo(url, corps, faire) {
  if (!LECTURES.has(corps.action)) { oublierLectures(); try { return await faire(); } finally { oublierLectures(); } }
  const cle = PREFIXE + empreinte(url + "|" + JSON.stringify(corps));
  try { const m = JSON.parse(localStorage.getItem(cle) || "null"); if (m && Date.now() - m.t < DUREE) return m.j; } catch {}
  if (EN_COURS.has(cle)) return EN_COURS.get(cle);
  const gen = GEN;
  const p = (async () => { const j = await faire(); nettoyer(false); if (gen === GEN) try { localStorage.setItem(cle, JSON.stringify({ t: Date.now(), j })); } catch {} return j; })();
  EN_COURS.set(cle, p);
  try { return await p; } finally { EN_COURS.delete(cle); }
}

export async function appel(action, donnees = {}) {
  const corps = Object.assign({ action, commune: CONF.commune && CONF.commune.id }, donnees);
  if (DEMO) return (await import("./mock.js")).repondre(corps);
  const url = CONF.portail && CONF.portail.endpoint;
  if (!url) throw new Error("Serveur non configuré.");
  return memo(url, corps, async () => {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
    const j = await r.json().catch(() => null);
    if (!j) throw new Error("Le serveur ne répond pas. Réessayez dans un instant.");
    // Refus du serveur (code inconnu 401, suspendu 403, trop d'essais 429…) : son vrai message, et le statut
    // pour que l'espace équipe sache revenir à l'accès précédent (19/12 : « Le serveur ne répond pas » affiché à tort).
    if (!r.ok || j.ok === false) { const e = new Error(j.message || "Demande refusée."); e.statut = r.status; throw e; }
    return j;
  });
}

/* Signalements (habitants et équipe) : webhook à part (config.json → signalements.endpoint, workflow « PAV — signalements »).
 * Erreur « definitif » = le serveur a répondu non (pas la peine de réessayer) ; sinon = pas de réseau (le signalement attend). */
// progres (facultatif) : appelé avec la part envoyée (0 à 1) pendant l'envoi de la photo (jauge, 15/12).
// Changement de signalement réussi (19/12, sixtine : « tout de suite la pastille… et le bandeau avec la cloche ») :
// pastilles de l'équipe et « Mes signalements » relus aussitôt sur ce téléphone (événement « pav-signalements »).
const SIG_CHANGE = new Set(["signalement_envoyer", "agent_traiter", "signalement_maj", "referent_decider"]);
export async function appelSignal(action, donnees = {}, progres) {
  const r = await appelSignalBrut(action, donnees, progres);
  if (SIG_CHANGE.has(action) && !(r && r.ok === false)) setTimeout(() => { try { dispatchEvent(new Event("pav-signalements")); } catch {} }, 0);
  return r;
}
async function appelSignalBrut(action, donnees = {}, progres) {
  const corps = Object.assign({ action, commune: CONF.commune && CONF.commune.id }, donnees);
  if (DEMO) { if (progres) for (let i = 1; i <= 10; i++) { await new Promise(ok => setTimeout(ok, 120)); progres(i / 10); } return (await import("./mock.js")).repondreSignal(corps); }
  const url = CONF.signalements && CONF.signalements.endpoint;
  if (!url) { const e = new Error("Signalements non ouverts dans cette commune."); e.definitif = true; throw e; }
  return memo(url, corps, async () => {
    let r;
    try { r = progres ? await envoiSuivi(url, JSON.stringify(corps), progres) : await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }); }
    catch { throw new Error("Pas de réseau."); }
    const j = await r.json().catch(() => null);
    if (!j) throw new Error("Le serveur ne répond pas. Réessayez dans un instant.");
    if (!r.ok || j.ok === false) { const e = new Error(j.message || "Demande refusée."); e.definitif = r.status < 500; throw e; }
    return j;
  });
}

/* Vignettes (20/12 : petits fichiers Drive, plus dans les classeurs ni dans les listes) : toute image <img data-vig="clé"> posée dans
 * « racine » est remplie à part, trois à la fois, et gardée pour la session (mémoire de la page + sessionStorage).
 * charger(clé) renvoie la réponse du serveur ({ photo: "data:image/jpeg;base64,…" }). */
const VIG = new Map();
export function vignettesAuFil(racine, charger) {
  if (!racine || racine.dataset.vigFil) return; racine.dataset.vigFil = "1";
  let enCours = 0; const file = [];
  const poser = (im, src) => { if (src && im.isConnected && !im.dataset.grande) im.src = src; };   // jamais par-dessus la photo en grand
  const suite = () => {
    while (enCours < 3 && file.length) {
      const im = file.shift(), k = im.dataset.vig; enCours++;
      Promise.resolve().then(() => charger(k)).then(r => { const src = r && r.photo || ""; if (src) { VIG.set(k, src); try { sessionStorage.setItem("vig:" + k, src); } catch {} }
        document.querySelectorAll(`img[data-vig="${CSS.escape(k)}"]`).forEach(x => poser(x, src)); })
        .catch(() => {}).finally(() => { enCours--; suite(); });
    }
  };
  const voir = () => racine.querySelectorAll("img[data-vig]:not([data-vig-vu])").forEach(im => {
    im.dataset.vigVu = "1"; const k = im.dataset.vig;
    let src = VIG.get(k); if (!src) try { src = sessionStorage.getItem("vig:" + k) || ""; if (src) VIG.set(k, src); } catch {}
    if (src) poser(im, src); else if (!file.some(x => x.dataset.vig === k)) file.push(im);
  });
  new MutationObserver(() => { voir(); suite(); }).observe(racine, { childList: true, subtree: true });
  voir(); suite();
}

/* Envoi avec suivi de progression (fetch ne le donne pas) : réponse au même format que fetch (ok, status, json()). */
function envoiSuivi(url, corps, progres) {
  return new Promise((ok, ko) => {
    const x = new XMLHttpRequest();
    x.open("POST", url); x.setRequestHeader("Content-Type", "application/json");
    x.upload.onprogress = e => { if (e.lengthComputable) progres(e.loaded / e.total); };
    x.onload = () => ok({ ok: x.status >= 200 && x.status < 300, status: x.status, json: async () => JSON.parse(x.responseText) });
    x.onerror = x.ontimeout = () => ko(new Error("réseau"));
    x.timeout = 120000; x.send(corps);
  });
}

/* Gérer l'équipe (18/12) : webhook pav-equipe, à côté de pav-portail (workflow « PAV — équipe (appli de la mairie) »,
 * source n8n/construire_equipe.py). Réservé à l'administrateur de la commune. */
// Changement réussi dans « Gérer l'équipe » (19/12, sixtine : son droit retiré ne disparaissait qu'après rechargement) :
// l'écran « Mes outils » se redessine aussitôt (événement « pav-equipe-change » écouté par equipe.js).
const EQ_LECTURES = new Set(["equipe_liste", "equipe_acces", "moi_profil"]);
export async function appelEquipe(action, donnees = {}) {
  const r = await appelEquipeBrut(action, donnees);
  if (!EQ_LECTURES.has(action) && !(r && r.ok === false)) { try { window.dispatchEvent(new CustomEvent("pav-equipe-change", { detail: { action } })); } catch {} }
  return r;
}
async function appelEquipeBrut(action, donnees = {}) {
  const corps = Object.assign({ action, commune: CONF.commune && CONF.commune.id }, donnees);
  if (DEMO) return (await import("./mock.js")).repondreEquipe(corps);
  const url = String((CONF.portail && CONF.portail.endpoint) || "").replace(/pav-portail(\/?)$/, "pav-equipe$1");
  if (!/pav-equipe\/?$/.test(url)) throw new Error("Serveur non configuré.");
  return memo(url, corps, async () => {
    let r;
    try { r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }); }
    catch { throw new Error("Pas de réseau : réessayez dans un instant."); }
    const j = await r.json().catch(() => null);
    if (!j) throw new Error("Le serveur ne répond pas. Réessayez dans un instant.");
    if (j.ok === false) throw new Error(j.message || "Demande refusée.");
    return j;
  });
}

/* 🏆 Jeu Collecte (21/12) : webhook pav-jeu, à côté de pav-portail (workflow « PAV — jeu Collecte », n8n/construire_jeu.py). Lecture seule. */
export async function appelJeu(donnees = {}) {
  const corps = Object.assign({ commune: CONF.commune && CONF.commune.id }, donnees);
  if (DEMO) return (await import("./mock.js")).repondreJeu(corps);
  const url = String((CONF.portail && CONF.portail.endpoint) || "").replace(/pav-portail(\/?)$/, "pav-jeu$1");
  if (!/pav-jeu\/?$/.test(url)) throw new Error("Serveur non configuré.");
  let r;
  try { r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }); }
  catch { throw new Error("Pas de réseau : réessayez dans un instant."); }
  const j = await r.json().catch(() => null);
  if (!j) throw new Error("Le serveur ne répond pas. Réessayez dans un instant.");
  if (j.ok === false) throw new Error(j.message || "Jeu indisponible.");
  return j;
}

/* ── Accès gardés sur ce téléphone (01/01, LAURENT : « Passer à mon accès référent » menait à un autre accès d'agent) ──
 * L'accès ouvert est dans pav-portail-code-<commune> ; les autres, séparés par des espaces, dans pav-portail-code-autre-<commune>.
 * pav-portail-acces-<commune> retient ce que le serveur a dit de chacun (nom, référent ou non) pour nommer les boutons sans se tromper. */
const communeId = () => (CONF.commune && CONF.commune.id) || "commune";
const mem = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) || ""; v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} return ""; };
const cleOuvert = () => "pav-portail-code-" + communeId(), cleAutres = () => "pav-portail-code-autre-" + communeId(), cleConnus = () => "pav-portail-acces-" + communeId();
const connus = () => { try { return JSON.parse(mem(cleConnus()) || "{}") || {}; } catch { return {}; } };
const ecrireAutres = l => {
  mem(cleAutres(), l.join(" "));
  const c = connus(), ouvert = mem(cleOuvert()), g = {}; Object.keys(c).forEach(k => { if (k === ouvert || l.includes(k)) g[k] = c[k]; });
  mem(cleConnus(), Object.keys(g).length ? JSON.stringify(g) : "");
};
export const acces = {
  ouvert: () => mem(cleOuvert()) || null,
  /* Les autres accès : { code, connu, nom, referent }. */
  autres() { const o = mem(cleOuvert()), c = connus(); return mem(cleAutres()).split(/\s+/).filter((x, i, l) => x && x !== o && l.indexOf(x) === i).map(x => Object.assign({ code: x, connu: !!c[x], nom: "", referent: false }, c[x])); },
  ajouter(code, referent) { if (!code || code === mem(cleOuvert())) return; ecrireAutres([code].concat(acces.autres().map(a => a.code).filter(x => x !== code)));
    if (referent) { const c = connus(); c[code] = { nom: "", referent: true }; mem(cleConnus(), JSON.stringify(c)); } },
  /* Ouvre cet accès ; celui qui était ouvert est gardé. */
  passer(code) { const av = mem(cleOuvert()), l = acces.autres().map(a => a.code).filter(x => x !== code); mem(cleOuvert(), code); ecrireAutres(av && av !== code ? [av].concat(l) : l); },
  /* Ferme l'accès ouvert ; rend le suivant, ou null. */
  fermer() { const l = acces.autres().map(a => a.code); mem(cleOuvert(), l[0] || ""); ecrireAutres(l.slice(1)); return l[0] || null; },
  /* Réponse du serveur pour l'accès ouvert. Un seul accès référent par téléphone : les essais d'avant sont oubliés. */
  noter(nom, referent) { const o = mem(cleOuvert()); if (!o) return; const c = connus(); c[o] = { nom: nom || "", referent: !!referent }; mem(cleConnus(), JSON.stringify(c)); if (referent) ecrireAutres(acces.autres().filter(a => !a.referent).map(a => a.code)); },
};
