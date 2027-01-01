/* Espace équipe : le même portail pour habitants, élus et agents. Après le code, l'accueil reste le même
 * et un bloc « Mes outils » s'ajoute (tuiles selon les droits de l'onglet Agents), avec « Mes prochaines dates »
 * (Agenda) si la commune a l'Agenda et que la personne y a droit.
 * Le code est gardé sur l'appareil (cloisonné par commune) jusqu'à « Se déconnecter ». */
import { ICONES, outilsVisibles, lienMails } from "./tuiles.js";
import { acces, appel, appelSignal, oublierLectures } from "./serveur.js";

/* Tuile « Alertes » (droit « alertes » renvoyé par le serveur) : ouvre l'écran de l'équipe dans le portail. */
const ALERTE_ICO = `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/></svg>`;

/* Tuile « Signalements » (droit « signalements ») : liste, carte et fiche des signalements des habitants. */
const SIGNAL_ICO = `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-7-7-12a7 7 0 0 1 14 0c0 5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>`;
/* Tuile « Questions des habitants » (droit « chatbot », 16/12) : questions transmises par le chatbot clé en main. */
const CHAT_ICO = `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4V5z"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.4M12 14.5h.01"/></svg>`;
/* Tuile « Messagerie » (15/12) : référent ↔ mairie, un fil privé par référent (messagerie.js). */
const MSG_ICO = `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M17 9h3a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-1v3l-4-3h-4a2 2 0 0 1-1.7-1"/></svg>`;
/* Lien des e-mails envoyés à l'équipe : ?signalement=<n°> ouvre la fiche (après le code s'il n'est pas encore donné). */
let SIGNAL_DEMANDE = (() => { try { const q = new URLSearchParams(location.search), v = q.get("signalement"); return /^[0-9]{1,8}$/.test(v || "") ? v : q.get("referents") === "1" ? "referents" : ""; } catch { return ""; } })();

const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let CONF = {};
const lire = acces.ouvert;

export function regler(conf) { CONF = conf || {}; }
/* Plusieurs accès sur un même téléphone (15/12, sixtine : élue ET référente en test ; liste dans serveur.js depuis le 01/01) :
 * l'accès remplacé est gardé, un bouton par autre accès ; « Se déconnecter » ramène à l'accès suivant s'il existe. */
const changer = acces.passer;

/* Code reçu dans l'adresse (#code=…) : gardé puis retiré de la barre d'adresse. */
let OUVRIR = "";
export function codeAdresse() {
  try {
    const u = new URL(location.href), h = new URLSearchParams(u.hash.replace(/^#/, "")), c = h.get("code");
    if (h.get("ouvrir")) { OUVRIR = h.get("ouvrir"); h.delete("ouvrir"); }   // 18/12 : « ouvrir=equipe » depuis le bouton de Collecte
    if (c) { changer(c.trim().toUpperCase()); h.delete("code"); }
    if (!c && !OUVRIR) return;
    const reste = h.toString(); history.replaceState(null, "", u.pathname + u.search + (reste ? "#" + reste : ""));
  } catch {}
}

/* « portail=1 » : l'appli ouverte sait qu'on vient du portail et ne propose ni l'invitation « cette appli déménage »
 * ni sa propre installation (demenage.js). */
const lienOutil = (url, code) => url + (url.includes("#") ? "&" : "#") + "code=" + encodeURIComponent(code) + "&portail=1";
const CADENAS = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;

/* Titre « Pour les habitants » : seulement quand le bloc de l'équipe est affiché (pour un habitant, il va de soi). */
const rubrique = v => { const r = document.getElementById("rubrique-habitants"); if (r) r.hidden = !v; };

let PLACE = null, RETROUVE = false, ERREUR = "";
async function retrouverReferent(code) {
  const c = (CONF.commune && CONF.commune.id) || "commune";
  try {
    if (!localStorage.getItem("pav-referent-" + c)) return false;
    const m = JSON.parse(localStorage.getItem("pav-signal-" + c) || "null");
    if (!m || !m.appareil || !(CONF.signalements && CONF.signalements.endpoint)) return false;
    const r = await appelSignal("referent_etat", { appareil: m.appareil });
    if (r.etat === "accepte" && r.code && r.code !== code) { acces.ajouter(r.code, true); return true; }
  } catch {}
  return false;
}
function placer(el, enTete) {
  const tete = document.getElementById("rubrique-habitants"); if (!tete) return;
  if (!PLACE) { PLACE = document.createComment("outils"); el.after(PLACE); }
  if (enTete) tete.before(el); else PLACE.before(el);
}

// Redessin de « Mes outils » après un changement dans « Gérer l'équipe » (droits ou tuiles de la personne connectée).
/* Session pour l'en-tête (21/12, compte.js : 👤 Mon compte et ⚙️ Paramètres en haut à droite). */
let SESSION = null;
const session = s => { SESSION = s; try { window.dispatchEvent(new CustomEvent("pav-session", { detail: s })); } catch {} };
export const sessionActuelle = () => SESSION;
/* Utiliser un autre code (Mon compte) : l'accès actuel est gardé pour « Basculer », puis l'écran est redessiné. */
export function utiliserCode(c) { changer(String(c || "").trim().toUpperCase()); try { window.dispatchEvent(new Event("pav-code")); } catch {} }
export function seDeconnecter() { const b = DERNIER && DERNIER.el && DERNIER.el.querySelector("[data-sortir]"); if (b) b.click(); }
let DERNIER = null, ECOUTE_EQ = false;
export async function afficher(el, porte) {
  DERNIER = { el, porte };
  if (!ECOUTE_EQ) { ECOUTE_EQ = true; window.addEventListener("pav-equipe-change", () => { if (DERNIER && lire()) { oublierLectures(); afficher(DERNIER.el, DERNIER.porte); } }); }
  const code = lire();
  if (!code) { session(null); porte.hidden = false; el.hidden = true; el.innerHTML = ""; rubrique(false);
    // iPhone (20/12, sixtine : « le raccourci ne garde pas le code ») : l'appli posée sur l'écran d'accueil n'a pas la mémoire
    // de Safari. À sa première ouverture, la saisie du code est ouverte d'office, avec « Coller » (code copié avant l'ajout).
    if (navigator.standalone === true && !SIGNAL_DEMANDE) { const f = porte.querySelector("form"); if (f && f.hidden && !sessionStorage.getItem("pav-porte-vue")) { try { sessionStorage.setItem("pav-porte-vue", "1"); } catch {}
      f.hidden = false; const m = f.querySelector("[data-msg]"); if (m) m.textContent = "Appli installée : saisissez (ou collez) une fois votre code d'accès, il sera gardé ici.";
      // 21/12 (sixtine : « la saisie du code était en bas, pas visible ») : le bloc monte en haut de l'écran le temps de la saisie.
      if (porte.parentNode && porte.parentNode.firstElementChild !== porte) { porte.dataset.remonte = "1"; porte.parentNode.insertBefore(porte, porte.parentNode.firstElementChild); }
      setTimeout(() => { try { porte.scrollIntoView({ block: "start", behavior: "smooth" }); } catch {} }, 300); } }
    if (SIGNAL_DEMANDE) { const f = porte.querySelector("form"); if (f && f.hidden) { f.hidden = false; const m = f.querySelector("[data-msg]"); if (m) m.textContent = SIGNAL_DEMANDE === "referents" ? "Saisissez votre code pour voir les demandes de référent." : "Saisissez votre code pour ouvrir le signalement n° " + SIGNAL_DEMANDE + "."; } }
    return; }
  porte.hidden = true;
  el.hidden = false; el.innerHTML = `<p class="petit clair">Ouverture de vos outils…</p>`;
  let p;
  try { p = await appel("portail_entrer", { code }); }
  catch (e) {
    if (e.statut === 401 || e.statut === 403) p = { ok: false };   // code supprimé ou suspendu : traité comme un refus ci-dessous
    else { el.innerHTML = `<p class="petit clair">${esc(e.message)}</p>`; return; }
  }
  if (!p || p.ok === false) {
    // Code refusé : si un autre accès est gardé (ex. référent), on y revient au lieu de tout perdre.
    if (acces.fermer()) { ERREUR = "Cet accès n'est plus ouvert à la mairie : vous êtes revenu à votre accès précédent."; return afficher(el, porte); }
    el.hidden = true; porte.hidden = false; rubrique(false); session(null); return; }
  rubrique(true);
  session({ code, nom: p.nom || "", role: p.role || "", droits: p.droits || [], email: p.email || "" });
  const questions = (p.droits || []).includes("chatbot") && !!(CONF.chatbot && CONF.chatbot.cle);
  const gerer = (p.droits || []).includes("equipe");
  const alertes = (p.droits || []).includes("alertes"), signal = (p.droits || []).includes("signalements"), quartier = (p.droits || []).includes("referent");
  // Référent de quartier (15/12) : la Collecte devient « Relever un point de tri » (elle alimente la météo des points de tri).
  const outils = outilsVisibles(CONF, p.droits).map(t => quartier && t.id === "collecte" ? Object.assign({}, t, { titre: "Photographier les poubelles" }) : t);
  // Référent seul (15/12, sixtine) : encadré « Espace référent » et placé en tête de l'écran (ses nouveaux outils d'abord).
  const refSeul = quartier && !alertes && !signal;
  acces.noter(p.nom, quartier);
  const autres = acces.autres();
  // Mode test (console) : un élu ou un agent peut essayer l'inscription des référents, qui n'est proposée qu'aux habitants.
  const essaiRef = !quartier && !!CONF.signalements && CONF.signalements.referents !== false && CONF.signalements.referents_test === true && !autres.some(a => a.referent);
  // Mes mails (16/12) : droit « mails » (module coché dans la console + adresse dans l'onglet Agents) et messagerie réglée.
  const mails = (p.droits || []).includes("mails") ? lienMails(CONF.mails, p.email) : "";
  placer(el, refSeul);
  el.innerHTML = `<p class="reserve">${refSeul ? "⭐ Espace référent de quartier" : CADENAS + "Réservé aux élus et agents"}</p><div class="outils-tete"><h2>Mes outils${p.nom ? " · " + esc(p.nom) + (p.role ? ", " + esc(p.role) : "") : ""}</h2>`
    + `<button type="button" class="lien-clair" data-sortir>Se déconnecter</button></div>`
    + autres.map((a, i) => `<button type="button" class="btn-basculer" data-basculer="${i}">↔ Passer à mon ${a.referent ? "accès référent de quartier" : (a.connu ? "accès élu / agent" : "autre accès") + (a.nom ? " · " + esc(a.nom) : "")}</button>`).join("")
    + (essaiRef ? `<button type="button" class="btn-basculer" data-essai-ref>🙋 Essayer l'inscription de référent (mode test)</button>` : "")
    + (!autres.length && refSeul ? `<button type="button" class="btn-basculer" data-autre-code>🔑 J'ai aussi un code élu / agent</button><form class="autre-code" data-autre-form hidden><input name="code" autocomplete="off" autocapitalize="characters" placeholder="Votre code élu ou agent" aria-label="Code élu ou agent"><button type="submit" class="al-publier">Entrer</button></form>` : "")
    // 21/12 (sixtine : « j'ai dû chercher le code dans la console ») : dans le navigateur, le code de la personne est montré ici
    // avec « Copier », pour le coller dans l'appli une fois ajoutée à l'écran d'accueil (iPhone : mémoire séparée). Jamais un code ADMIN….
    + (!(navigator.standalone === true || matchMedia("(display-mode: standalone)").matches) && !/^ADMIN/i.test(code)
      ? `<p class="petit mon-code">🔑 Votre code : <b>${esc(code)}</b> <button type="button" class="lien-clair" data-copier-moncode>Copier</button><br>À coller dans l'appli si vous l'ajoutez à l'écran d'accueil.</p>` : "")
    + (ERREUR ? `<p class="al-msg ko">${esc(ERREUR)}</p>` : "")
    + (outils.length || alertes || signal || quartier || questions || mails || gerer ? `<div class="grille-outils">${outils.map(t => `<a class="tuile-outil" data-outil="${esc(t.id)}" href="${esc(lienOutil(CONF.outils[t.id], code))}">`
      + `<span class="pastille sombre">${ICONES[t.icone]}</span><span>${esc(t.titre)}</span></a>`).join("")}`
      // 🏆 Jeu Collecte (21/12) : tuile montrée seulement si la personne joue (lue juste après l'affichage).
      + (outils.some(t => t.id === "collecte") && !/^ADMIN/i.test(code) ? `<button type="button" class="tuile-outil jeu-outil" data-jeu hidden><span class="pastille sombre jeu-pastille" aria-hidden="true">🏆</span><span>Jeu Collecte<small class="tuile-sous" data-jeu-sous></small></span></button>` : "")
      + (mails ? `<a class="tuile-outil" data-mails href="${esc(mails)}" target="_blank" rel="noopener" title="${esc(p.email || "Ma boîte mairie")}"><span class="pastille sombre">${ICONES.mails}</span><span>Mes mails</span></a>` : "")
      + (alertes ? `<button type="button" class="tuile-outil alerte-outil" data-alertes><span class="pastille sombre">${ALERTE_ICO}</span><span>Lancer une alerte</span></button>` : "")
      + (signal ? `<button type="button" class="tuile-outil" data-signalements><span class="pastille sombre">${SIGNAL_ICO}</span><span>Signalements</span></button>` : "")
      + (questions ? `<button type="button" class="tuile-outil" data-questions><span class="pastille sombre">${ICONES.question}</span><span>Questions des habitants via le chatbot</span></button>` : "")
      + (signal && CONF.signalements && CONF.signalements.referents !== false ? `<button type="button" class="tuile-outil" data-messagerie-equipe><span class="pastille sombre">${MSG_ICO}</span><span>Dialogue avec les référents quartiers</span></button>` : "")
      + ((p.droits || []).includes("equipe") ? `<button type="button" class="tuile-outil" data-equipe-gerer><span class="pastille sombre">${ICONES.equipe}</span><span>Gérer l'équipe${infoEquipe(p)}</span></button>` : "")
      + (quartier ? `<button type="button" class="tuile-outil" data-quartier><span class="pastille sombre">${SIGNAL_ICO}</span><span>Incidents du quartier</span></button>`
        + `<button type="button" class="tuile-outil" data-messagerie><span class="pastille sombre">${MSG_ICO}</span><span>Dialogue avec la mairie</span></button>` : "") + `</div>`
      : `<p class="petit clair">Aucun outil ouvert pour ce code dans cette commune.</p>`)
    + `<div class="carte" data-dates hidden></div>`;
  el.querySelector("[data-sortir]").onclick = () => { MES_DATES = []; oublierLectures(); const rb = document.getElementById("rdv-bandeau"); if (rb) rb.hidden = true; const jb = document.getElementById("jour-bandeau"); if (jb) jb.hidden = true; acces.fermer(); placer(el, false); afficher(el, porte); };
  // Accès référent de ce téléphone perdu (déconnexion avant le 15/12 au soir) : redemandé au serveur, gardé comme « autre ».
  if (!quartier && !RETROUVE && !autres.some(a => a.referent)) { RETROUVE = true; retrouverReferent(code).then(ok => { if (ok) afficher(el, porte); }); }
  ERREUR = "";
  // Référent qui a aussi un code élu / agent : saisi ici, l'accès référent est gardé pour « ↔ Passer à… ».
  const ba2 = el.querySelector("[data-autre-code]"), fa = el.querySelector("[data-autre-form]");
  if (ba2) ba2.onclick = () => { ba2.hidden = true; fa.hidden = false; fa.code.focus(); };
  if (fa) fa.onsubmit = e => { e.preventDefault(); const c = fa.code.value.trim().toUpperCase(); if (c.length < 4) return; changer(c); afficher(el, porte); };
  const bmc = el.querySelector("[data-copier-moncode]");
  if (bmc) bmc.onclick = async () => { try { await navigator.clipboard.writeText(code); bmc.textContent = "Copié ✓"; } catch { bmc.textContent = "Notez-le"; } };
  // Le bloc change de place (référent en haut, équipe sous les tuiles des habitants) : l'écran le suit, sinon il paraît absent.
  el.querySelectorAll("[data-basculer]").forEach(b => b.onclick = () => { changer(autres[+b.dataset.basculer].code); afficher(el, porte).then(() => el.scrollIntoView({ block: "start", behavior: "smooth" })); });
  const ber = el.querySelector("[data-essai-ref]");
  if (ber) ber.onclick = () => import("./signaler.js").then(m => m.devenirReferent(CONF));
  const ba = el.querySelector("[data-alertes]");
  if (ba) ba.onclick = () => import("./alertes-equipe.js").then(m => m.ouvrir(code, (p.droits || []).includes("alertes_reseaux")));
  if (quartier) try { localStorage.setItem("pav-referent-" + ((CONF.commune && CONF.commune.id) || "commune"), "referent"); } catch {}   // plus d'invitation à devenir référent
  const bjeu = el.querySelector("[data-jeu]");
  if (bjeu) import("./jeu.js").then(m => m.lire(code).then(j => {
    if (!j || !j.participe || !j.moi || !bjeu.isConnected) return;
    bjeu.hidden = false;
    bjeu.querySelector("[data-jeu-sous]").textContent = m.mascotte(j.moi.pseudo) + " " + (j.moi.rang === 1 ? "1er" : j.moi.rang + "ᵉ") + " sur " + j.moi.sur + " · " + Number(j.moi.score || 0).toLocaleString("fr-FR") + " pts";
    const a = el.querySelector('[data-outil="collecte"]');
    bjeu.onclick = () => m.ouvrir(code, a ? a.href : "");
  })).catch(() => {});
  const bge = el.querySelector("[data-equipe-gerer]");
  if (bge) bge.onclick = () => import("./equipe-gestion.js").then(m => m.ouvrir(CONF, code));
  if (OUVRIR === "equipe") { OUVRIR = ""; if (bge) bge.click(); }
  const bq = el.querySelector("[data-quartier]");
  if (bq) bq.onclick = () => import("./referent.js").then(m => m.ouvrir(code, CONF));
  // Messagerie (15/12) : pastille rouge = messages non lus ; relue au retour sur l'appli et à la fermeture du fil.
  const bm = el.querySelector("[data-messagerie]"), bme = el.querySelector("[data-messagerie-equipe]");
  if (bm) {
    bm.onclick = () => import("./messagerie.js").then(m => m.ouvrirReferent(code, CONF));
    const compter = () => { const b = document.querySelector("[data-messagerie]"); if (b && !document.hidden && lire()) import("./messagerie.js").then(async m => m.pastille(b, await m.compterReferent(lire()), "Dialogue avec la mairie")); };
    compter();
    if (!MSG_BRANCHE) { MSG_BRANCHE = true; document.addEventListener("visibilitychange", compter); addEventListener("pav-messages", compter); }
  }
  if (bme) bme.onclick = () => import("./messagerie.js").then(m => m.ouvrirEquipe(code));
  const bqh = el.querySelector("[data-questions]");
  if (bqh) {
    bqh.onclick = () => import("./chatbot-equipe.js").then(m => m.ouvrir(CONF, code));
    const relireQ = () => { const b = document.querySelector("[data-questions]"), c = lire(); if (b && !document.hidden && c) import("./chatbot-equipe.js").then(async m => poserCompte(b, await m.compter(CONF, c), "Questions des habitants via le chatbot")); };
    relireQ();
    if (!CHAT_BRANCHE) { CHAT_BRANCHE = true; document.addEventListener("visibilitychange", relireQ); addEventListener("pav-chatbot", relireQ); }
  }
  nouveautesDuJour(code);
  const bs = el.querySelector("[data-signalements]");
  if (bs) {
    bs.onclick = () => import("./signalements-equipe.js").then(m => m.ouvrir(code));
    compteSignal(bs, code);
    if (!COMPTE_BRANCHE) {   // relu au retour sur l'appli et après chaque changement dans l'écran Signalements
      COMPTE_BRANCHE = true;
      const relire = frais => { const b = document.querySelector("[data-signalements]"); if (b && !document.hidden && lire()) compteSignal(b, lire(), frais === true); };
      document.addEventListener("visibilitychange", relire); addEventListener("pav-signalements", relire); addEventListener("pav-messages", relire);
      // Toutes les 30 s tant que l'appli est à l'écran (19/12, sixtine) : un nouveau signalement envoyé ailleurs allume la pastille.
      setInterval(() => relire(true), 30000);
    }
  }
  if (SIGNAL_DEMANDE && signal) { const id = SIGNAL_DEMANDE; SIGNAL_DEMANDE = ""; import("./signalements-equipe.js").then(m => m.ouvrir(code, id)); }
  if (outils.some(t => t.id === "agenda")) dates(el.querySelector("[data-dates]"), code, p);
  pastillesOutils(el, p);
  dernierPointCollecte();
  if (!OUTILS_BRANCHE) {   // relu au retour sur l'appli (une demande ou un rendez-vous a pu arriver entre-temps)
    OUTILS_BRANCHE = true;
    document.addEventListener("visibilitychange", async () => {
      const c = lire(), z = document.querySelector('[data-outil="salles"], [data-outil="agenda"]');
      if (document.hidden || !c || !z) return;
      try { const r = await appel("portail_dates", { code: c }); if (r && r.ok) pastillesOutils(document, r); } catch {}
    });
  }
}

/* Seulement ce qui n'est pas traité (17/12, sixtine) : signalement « reçu », message non lu, question à traiter.
 * « Aujourd'hui » (17/12, sixtine : « dans le bandeau, le dernier signalement du jour, le dernier message du jour… ») :
 * en tête de l'appli, sous le rendez-vous du jour, la dernière nouveauté du jour de chaque sorte, selon les droits de la personne.
 * Un appui ouvre l'écran concerné. Rien d'aujourd'hui : le bloc reste caché. Relu au retour dans l'appli. Vaut pour toutes les communes. */
let JOUR_BRANCHE = false;
const duJour = d => { const x = new Date(d); return !isNaN(x) && x.toDateString() === new Date().toDateString() ? x : null; };
const hm = x => x.getHours() + " h " + String(x.getMinutes()).padStart(2, "0");
/* Tuile « Gérer l'équipe » (18/12, sixtine) : nombre de personnes et dernière action faite sur ce téléphone, en petit. */
function infoEquipe(p) {
  const n = p.equipe_nb; let h = "";
  if (n) h += `<small class="tuile-sous" title="Élus et agents · référents · suspendus">👤 ${n.agents}${n.referents ? " · ⭐ " + n.referents : ""}${n.suspendus ? " · ⏸ " + n.suspendus : ""}</small>`;
  try {
    const d = JSON.parse(localStorage.getItem("pav-portail-equipe-derniere-" + ((CONF.commune && CONF.commune.id) || "commune")) || "null");
    if (d && d.txt && Date.now() - d.t < 30 * 864e5) { const t = new Date(d.t); h += `<small class="tuile-sous fin">${duJour(t) ? hm(t) : t.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} · ${esc(d.txt.replace(/\.$/, ""))}</small>`; }
  } catch {}
  return h;
}
async function nouveautesDuJour(code) {
  const z = document.getElementById("jour-bandeau"); if (!z) return;
  const sig = !!document.querySelector("[data-signalements]"), msgE = !!document.querySelector("[data-messagerie-equipe]"), qh = !!document.querySelector("[data-questions]");
  if (!sig && !msgE && !qh) { z.hidden = true; return; }
  const lignes = [];
  const t = [];
  if (sig) t.push(appelSignal("signalements_liste", { code }).then(r => {
    dernierSurTuile(r.signalements || []);
    const s = (r.signalements || []).filter(x => x.etat === "recu").map(x => ({ x, d: duJour(x.date) })).filter(o => o.d).sort((a, b) => b.d - a.d)[0];
    if (s) lignes.push({ d: s.d, ico: "📷", lib: "Dernier signalement", txt: (s.x.nom || s.x.categorie || "Signalement") + (s.x.adresse ? " · " + s.x.adresse : ""), urgent: s.x.priorite === "urgente",
      ouvrir: () => import("./signalements-equipe.js").then(m => m.ouvrir(code, s.x.id)) });
  }).catch(() => {}));
  if (msgE) t.push(appelSignal("messages_conversations", { code }).then(r => {
    const c = (r.conversations || []).filter(x => x.dernier && x.dernier.de !== "mairie" && +x.nonlus > 0).map(x => ({ x, d: duJour(x.dernier.date) })).filter(o => o.d).sort((a, b) => b.d - a.d)[0];
    if (c) lignes.push({ d: c.d, ico: "💬", lib: "Dernier message", txt: (c.x.nom || "Référent") + " : " + (c.x.dernier.texte || ""), ouvrir: () => import("./messagerie.js").then(m => m.ouvrirEquipe(code)) });
  }).catch(() => {}));
  if (qh) t.push(import("./chatbot-equipe.js").then(m => m.appelChat(CONF, "questions_liste", { code })).then(r => {
    const q = (r.a_traiter || []).map(x => ({ x, d: duJour(x.date) })).filter(o => o.d).sort((a, b) => b.d - a.d)[0];
    if (q) lignes.push({ d: q.d, ico: "❓", lib: "Question d'un habitant", txt: "« " + (q.x.question || "") + " »", ouvrir: () => import("./chatbot-equipe.js").then(m => m.ouvrir(CONF, code)) });
  }).catch(() => {}));
  await Promise.all(t);
  if (lire() !== code) return;   // déconnecté entre-temps
  lignes.sort((a, b) => b.d - a.d);
  z.hidden = !lignes.length; if (!lignes.length) return;
  z.innerHTML = lignes.map((l, i) => `<button type="button" class="jour-l${l.urgent ? " urgent" : ""}" data-i="${i}" aria-label="${esc(l.lib + " aujourd'hui à " + hm(l.d) + " : " + l.txt)}"><span class="jour-ico" aria-hidden="true">${l.ico}</span>`
    + `<span class="jour-txt"><small>${esc(hm(l.d))}</small>${esc(l.txt)}</span><span class="al-plus" aria-hidden="true">›</span></button>`).join("");
  z.querySelectorAll("[data-i]").forEach(b => b.onclick = () => lignes[+b.dataset.i].ouvrir());
  if (!JOUR_BRANCHE) {
    JOUR_BRANCHE = true;
    const relire = () => { const c = lire(); if (!document.hidden && c) nouveautesDuJour(c); };
    document.addEventListener("visibilitychange", relire); addEventListener("pav-signalements", relire); addEventListener("pav-messages", relire); addEventListener("pav-chatbot", relire);
  }
}

/* Tuile Signalements (17/12, sixtine : « comme pour l'agenda, dans le bouton le dernier signalement ») :
 * le dernier signalement pas encore pris en charge, avec son heure (ou sa date) et son lieu ; en rouge comme le rendez-vous. */
function dernierSurTuile(liste) {
  const b = document.querySelector("[data-signalements]"); if (!b) return;
  const x = liste.filter(o => o.etat === "recu" && !isNaN(new Date(o.date))).sort((u, v) => new Date(v.date) - new Date(u.date))[0];
  let ligne = b.querySelector(".rdv-proche");
  if (!x) { if (ligne) ligne.remove(); return; }
  const d = new Date(x.date), auj = duJour(x.date);
  const quand = auj ? hm(d) + " · aujourd'hui" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  if (!ligne) { ligne = document.createElement("small"); ligne.className = "rdv-proche"; b.querySelector(":scope > span:not(.pastille)").appendChild(ligne); }
  ligne.innerHTML = "<b>" + (x.priorite === "urgente" ? "🚨 " : "📷 ") + esc(quand) + "</b><i>" + esc((x.nom || x.categorie || "Signalement") + (x.adresse ? " · " + x.adresse : "")) + "</i>";
}

/* Tuile Tournée Collecte (17/12, sixtine : « en petit le dernier point envoyé ») : dernier relevé de la commune
 * (heure ou date + nom du point), lu dans la météo publique de la Collecte (donnees.json) ; rien d'autre n'est montré. */
async function dernierPointCollecte() {
  const b = document.querySelector('[data-outil="collecte"]'), page = CONF && CONF.habitants && CONF.habitants.meteo;
  if (!b || !/^https:\/\//.test(page || "")) return;
  let d; try { d = await fetch(new URL("./", page.split("#")[0]).href + "donnees.json", { cache: "no-cache" }).then(r => r.json()); } catch { return; }
  const o = (d.observations || []).filter(x => x && x.ts && !isNaN(new Date(x.ts))).sort((u, v) => new Date(v.ts) - new Date(u.ts))[0];
  // 21/12 (sixtine : « le dernier point relevé ouvre la météo et pas la Collecte, ça induit en erreur ») : l'information sort de la tuile.
  // La tuile entière lance toujours la Collecte ; le dernier relevé est une ligne à part, sous les outils, avec son propre « Voir ».
  const grille = b.closest(".grille-outils"); const vieux = b.querySelector(".tuile-info"); if (vieux) vieux.remove();
  let l = grille && grille.parentNode.querySelector(".releve-dernier");
  if (!o || !grille) { if (l) l.remove(); return; }
  const site = (d.referentiel || []).find(x => x.site === o.site), t = new Date(o.ts);
  const quand = duJour(o.ts) ? hm(t) : t.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  const nom = (site && site.nom) || o.site || "";
  if (!l) { l = document.createElement("p"); l.className = "petit releve-dernier"; grille.insertAdjacentElement("afterend", l); }
  const voirOk = site && isFinite(+site.lat);
  l.innerHTML = "📷 Dernier relevé de la commune : <b>" + esc(quand) + "</b> · " + esc(nom)
    + (voirOk ? ' <button type="button" class="lien-clair" data-voir-releve>Voir sur la météo ›</button>' : "");
  const bv = l.querySelector("[data-voir-releve]");
  if (bv) bv.onclick = () => import("./referent.js").then(m => m.pleinEcran(page.split("#")[0].split("?")[0] + "?autour=" + [+site.lat, +site.lon, 40].map(x => +(+x).toFixed(6)).join(","), "Dernier relevé · " + nom));
}

/* Pastilles des tuiles Salles et Agenda (demande de sixtine du 16/12, comme Signalements) :
 * Salles = demandes en ligne à valider (gestionnaires des salles) ; Agenda = mes rendez-vous du jour
 * (ceux où j'interviens, pas encore finis). */
let OUTILS_BRANCHE = false;
function pastillesOutils(racine, p) {
  const poser = (sel, n, lib) => {
    const b = racine.querySelector(sel); if (!b) return;
    let s = b.querySelector(".sg-compte");
    if (!n) { if (s) s.remove(); b.removeAttribute("aria-label"); return; }
    if (!s) { s = document.createElement("span"); s.className = "sg-compte"; b.querySelector(".pastille").appendChild(s); }
    s.textContent = n > 99 ? "99+" : String(n); b.setAttribute("aria-label", lib);
  };
  const nd = +p.salles_demandes || 0;
  poser('[data-outil="salles"]', nd, "Gestion des salles : " + nd + " demande" + (nd > 1 ? "s" : "") + " à valider");
  const na = +p.agenda_jour || 0;
  poser('[data-outil="agenda"]', na, "Agenda : " + na + " rendez-vous pour vous aujourd'hui");
  if (Array.isArray(p.dates)) MES_DATES = p.dates;
  prochaineLocation(racine, p.salles_prochaine, p.salles_derniere);
  rdvProche(racine);
  if (!RDV_MINUTEUR) RDV_MINUTEUR = setInterval(() => { if (!document.hidden) rdvProche(document); }, 30000);
}

/* Tuile Gestion des salles (17/12, sixtine : « mets la prochaine location », « le but est d'inciter à aller voir ») :
 * pastille « 🏛️ ven. 19 déc. · 18 h › » + salle et objet ; un appui ouvre cette réservation dans l'appli Salles (#voir=res:ID:date),
 * le reste de la tuile ouvre l'appli comme avant. Nom de la salle lu dans demande-infos.json de l'appli Salles (public). */
let SALLES_NOMS = null;
/* Dernière demande reçue pas encore traitée (17/12, sixtine, gestionnaires seulement) : elle passe AVANT la prochaine location,
 * en rouge : « 📨 Demande · aujourd'hui 14 h » + salle, date et objet ; un appui l'ouvre dans l'appli Salles pour l'accepter ou la refuser. */
async function prochaineLocation(racine, r, dem) {
  const b = racine.querySelector('[data-outil="salles"]'); if (!b) return;
  let l = b.querySelector(".tuile-info");
  if (dem && dem.id && /^\d{4}-\d{2}-\d{2}$/.test(dem.date || "")) {
    r = { id: dem.id, salle: dem.salle, date: dem.date, debut: dem.debut, objet: dem.objet, demande: true };
    const q = new Date(dem.recue || ""), auj = new Date(); auj.setHours(0, 0, 0, 0);
    const ec = isNaN(q) ? null : Math.round((new Date(q.getFullYear(), q.getMonth(), q.getDate()) - auj) / 86400000);
    r.titre = "Demande"; r.recueTxt = ec === 0 ? "reçue à " + q.getHours() + " h" + (q.getMinutes() ? " " + String(q.getMinutes()).padStart(2, "0") : "") : ec === -1 ? "reçue hier" : ec !== null ? "reçue le " + q.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : "";
  }
  if (!r || !r.id || !/^\d{4}-\d{2}-\d{2}$/.test(r.date || "")) { if (l) l.remove(); return; }
  if (!SALLES_NOMS) { SALLES_NOMS = {}; try { const base = new URL("./", b.href.split("#")[0]).href; const d = await fetch(base + "demande-infos.json", { cache: "no-cache" }).then(x => x.json()); (d.salles || []).concat(d.autres || []).forEach(x => { if (x && x.id) SALLES_NOMS[x.id] = x.nom; }); } catch {} }
  const [a, m, j] = r.date.split("-").map(Number), d = new Date(a, m - 1, j);
  const auj = new Date(); auj.setHours(0, 0, 0, 0); const ecart = Math.round((d - auj) / 86400000);
  const jour = ecart === 0 ? "aujourd'hui" : ecart === 1 ? "demain" : d.toLocaleDateString("fr-FR", ecart > 6 ? { day: "numeric", month: "short" } : { weekday: "short", day: "numeric" });
  const h = /^\d{2}:\d{2}/.test(r.debut || "") ? " · " + (+r.debut.slice(0, 2)) + " h" + (r.debut.slice(3, 5) !== "00" ? " " + r.debut.slice(3, 5) : "") : "";
  const salle = SALLES_NOMS[r.salle] || String(r.salle || "").replace(/^salle-/, "").replace(/-/g, " ");
  if (!l) { l = document.createElement("span"); l.className = "tuile-info"; l.setAttribute("role", "button"); l.tabIndex = 0; b.querySelector(":scope > span:not(.pastille)").appendChild(l); }
  if (r.demande) {
    l.innerHTML = "<b><span>" + esc(r.titre) + "</span><u aria-hidden=\"true\">›</u></b><i>" + esc(salle + " · " + jour + (r.objet ? " · " + r.objet : "")) + "</i>";
    l.dataset.etat = "demande"; l.setAttribute("aria-label", "Dernière demande, " + (r.recueTxt || "reçue") + ", à traiter : " + salle + ", " + jour + h + (r.objet ? ", " + r.objet : "") + ". Ouvrir la demande");
  } else {
    l.innerHTML = "<b><span>" + esc(jour) + "</span><u aria-hidden=\"true\">›</u></b><i>" + esc((h ? h.slice(3) + " · " : "") + salle + (r.objet ? " · " + r.objet : "")) + "</i>";
    delete l.dataset.etat; l.setAttribute("aria-label", "Prochaine location : " + salle + ", " + jour + h + (r.objet ? ", " + r.objet : "") + ". Ouvrir la réservation");
  }
  const voir = e => { e.preventDefault(); e.stopPropagation();
    const u = new URL(b.href), hs = new URLSearchParams(u.hash.replace(/^#/, "")); hs.set("voir", "res:" + r.id + ":" + r.date); u.hash = hs.toString();
    if (b.target === "_blank") window.open(u.href, "_blank", "noopener"); else location.href = u.href; };
  l.onclick = voir; l.onkeydown = e => { if (e.key === "Enter" || e.key === " ") voir(e); };
}

/* Rendez-vous à ne pas rater (17/12, demande de sixtine : « j'ai un rendez-vous à 10 h à ne pas rater ») :
 * toute la journée, la tuile Agenda montre en rouge l'heure et le titre de MON prochain rendez-vous du jour (pastille rouge) ;
 * dans l'heure qui précède, la pastille clignote, le cadre passe au rouge et la tuile dit « dans 25 min » (sixtine : « 2 h avant je devrais voir l'alerte »). Rien à régler : vaut pour toutes les communes. */
let MES_DATES = [], RDV_MINUTEUR = 0;
const RDV_AVANT = 60, RDV_APRES = 10;   // minutes : rouge 1 h avant, jusqu'à 10 min après le début
function rdvProche(racine) {
  const b = document.querySelector('[data-outil="agenda"]'), ban = document.getElementById("rdv-bandeau");
  if (!b) { if (ban) ban.hidden = true; return; }
  const maint = Date.now();
  const x = MES_DATES.map(d => {
    const m = String(d.debut || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (!m || d.journee) return null;
    const t = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime(), ecart = (t - maint) / 60000;
    const auj = new Date(); auj.setHours(0, 0, 0, 0);
    const memeJour = new Date(+m[1], +m[2] - 1, +m[3]).getTime() === auj.getTime();
    return memeJour && ecart >= -RDV_APRES ? { d, ecart, h: (+m[4]) + " h" + (m[5] !== "00" ? " " + m[5] : "") } : null;
  }).filter(Boolean).sort((u, v) => u.ecart - v.ecart)[0];
  let ligne = b.querySelector(".rdv-proche"), s = b.querySelector(".sg-compte");
  if (!x && ban) ban.hidden = true;
  if (!x) { if (ligne) ligne.remove(); if (s) { s.classList.remove("urgent", "rouge"); if (s.dataset.rdv) s.remove(); } b.classList.remove("tuile-rdv"); return; }
  if (!s) { s = document.createElement("span"); s.className = "sg-compte"; s.dataset.rdv = "1"; s.textContent = "!"; b.querySelector(".pastille").appendChild(s); }
  /* Toute la journée : pastille rouge et l'heure du prochain rendez-vous ; dans l'heure qui précède : clignote, cadre rouge. */
  const proche = x.ecart <= RDV_AVANT;
  s.classList.add("rouge"); s.classList.toggle("urgent", proche); b.classList.toggle("tuile-rdv", proche);
  const quand = !proche ? "aujourd'hui" : x.ecart > 0.5 ? "dans " + Math.ceil(x.ecart) + " min" : "maintenant";
  if (!ligne) { ligne = document.createElement("small"); ligne.className = "rdv-proche"; b.querySelector(":scope > span:not(.pastille)").appendChild(ligne); }
  ligne.innerHTML = "<b>⏰ " + esc(x.h) + " · " + esc(quand) + "</b><i>" + esc(x.d.titre || "Rendez-vous") + "</i>";
  /* Bandeau en tête de l'appli (17/12, sixtine : « en en-tête pas de bandeau d'alerte ») : un appui ouvre l'agenda. */
  if (ban) {
    ban.href = b.href; ban.hidden = false; ban.classList.toggle("proche", proche);
    ban.innerHTML = `<span class="al-ico" aria-hidden="true">⏰</span><span class="al-txt"><b>${esc(x.h)}${proche ? " · " + esc(quand) : ""}</b> · ${esc(x.d.titre || "Rendez-vous")}${x.d.lieu ? " · " + esc(x.d.lieu) : ""}</span><span class="al-plus" aria-hidden="true">›</span>`;
    ban.setAttribute("aria-label", "Votre rendez-vous aujourd'hui : " + x.h + ", " + (x.d.titre || ""));
  }
  b.setAttribute("aria-label", "Agenda : rendez-vous à " + x.h + ", " + quand + " : " + (x.d.titre || ""));
}

/* Pastille de la tuile « Signalements » (demande de sixtine du 15/12) : nombre de nouveaux signalements (pas encore
 * pris en charge) ; rouge vif s'il y a un urgent. Le serveur ne renvoie que des nombres (action signalements_liste + compte). */
let COMPTE_BRANCHE = false, MSG_BRANCHE = false, CHAT_BRANCHE = false;
function poserCompte(b, n, lib) {
  let s = b.querySelector(".sg-compte");
  if (!n) { if (s) s.remove(); b.setAttribute("aria-label", lib); return; }
  if (!s) { s = document.createElement("span"); s.className = "sg-compte"; b.querySelector(".pastille").appendChild(s); }
  s.textContent = n > 99 ? "99+" : String(n); b.setAttribute("aria-label", lib + " : " + n + " à traiter");
}
async function compteSignal(bouton, code, frais) {
  // « frais » : relecture périodique, sans la mémoire de 45 s (clé différente à chaque passage de 30 s).
  let r; try { r = await appelSignal("signalements_liste", Object.assign({ code, compte: true }, frais ? { t: Math.floor(Date.now() / 30000) } : {})); } catch { return; }
  const bme = document.querySelector("[data-messagerie-equipe]");
  if (bme) import("./messagerie.js").then(m => m.pastille(bme, r.messages || 0, "Dialogue avec les référents quartiers"));
  let p = bouton.querySelector(".sg-compte");
  const n = (r.nouveaux || 0) + (r.demandes || 0);   // nouveaux signalements + demandes de référent
  if (!n && !r.urgents) { if (p) p.remove(); bouton.setAttribute("aria-label", "Signalements"); return; }
  if (!p) { p = document.createElement("span"); p.className = "sg-compte"; bouton.querySelector(".pastille").appendChild(p); }
  p.textContent = n > 99 ? "99+" : String(n || r.urgents); p.classList.toggle("urgent", !!r.urgents);
  bouton.setAttribute("aria-label", "Signalements : " + n + " nouveau" + (n > 1 ? "x" : "") + (r.urgents ? ", dont urgent" : ""));
}

/* Dates « naïves » du serveur (AAAA-MM-JJ ou AAAA-MM-JJTHH:MM, heure de la mairie) : lues sans conversion de fuseau. */
function quand(x) {
  const m = String(x.debut || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/); if (!m) return ["", ""];
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  const j = d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" });
  return [j.charAt(0).toUpperCase() + j.slice(1), x.journee || !m[4] ? "journée" : (+m[4]) + " h" + (m[5] !== "00" ? " " + m[5] : "")];
}
/* « Mes prochaines dates » : interrupteur Moi / Tous (choix gardé sur l'appareil).
 * Moi = mes événements (participant·e ou auteur·e) ; Tous = tous les événements que je peux voir dans l'Agenda. */
const CLE_VUE = "pav-portail-dates-vue";
async function dates(el, code, rep) {
  let r = rep;
  if (!r || !Array.isArray(r.dates)) { try { r = (await appel("portail_dates", { code })) || {}; } catch { return; } }
  const listes = { moi: (r.dates || []).slice(0, 3), tous: Array.isArray(r.dates_tous) ? r.dates_tous.slice(0, 3) : null };
  if (!listes.moi.length && !(listes.tous && listes.tous.length)) return;
  let vue = "moi"; try { if (listes.tous && localStorage.getItem(CLE_VUE) === "tous") vue = "tous"; } catch {}
  const lien = esc(lienOutil(CONF.outils.agenda, code));
  const dessiner = () => {
    const l = listes[vue] || [];
    el.innerHTML = `<div class="dates-tete"><h2 class="carte-titre">${vue === "tous" ? "Prochaines dates" : "Mes prochaines dates"}</h2>`
      + (listes.tous ? `<div class="bascule" role="group" aria-label="Quels événements">`
        + `<button type="button" data-vue="moi" aria-pressed="${vue === "moi"}">Moi</button><button type="button" data-vue="tous" aria-pressed="${vue === "tous"}">Tous</button></div>` : "")
      + `</div>`
      + (l.length ? l.map(x => { const [j, h] = quand(x);
          return `<a class="ligne" href="${lien}"><span class="ligne-quand"><b>${esc(j)}</b><span>${esc(h)}</span></span><span class="ligne-txt">${esc(x.titre)}</span></a>`; }).join("")
        : `<p class="petit vide">${vue === "moi" ? "Rien de prévu pour vous dans les semaines qui viennent." : "Rien de prévu dans les semaines qui viennent."}</p>`);
    el.querySelectorAll("[data-vue]").forEach(b => b.onclick = () => { vue = b.dataset.vue; try { localStorage.setItem(CLE_VUE, vue); } catch {} dessiner(); });
  };
  el.hidden = false; dessiner();
}

/* Formulaire de code (bouton « Espace équipe »). */
export function brancherPorte(porte, el) {
  const f = porte.querySelector("form"), champ = f.querySelector("input"), msg = f.querySelector("[data-msg]");
  porte.querySelector("[data-ouvrir]").onclick = () => { f.hidden = !f.hidden; if (!f.hidden) champ.focus(); };
  // « Coller » (20/12) : le code copié depuis Safari avant d'ajouter l'appli à l'écran d'accueil de l'iPhone.
  if (navigator.clipboard && navigator.clipboard.readText && !f.querySelector("[data-coller]")) {
    const b = document.createElement("button"); b.type = "button"; b.dataset.coller = "1"; b.className = "porte-coller"; b.textContent = "Coller";
    b.onclick = async () => { try { const t = (await navigator.clipboard.readText() || "").trim().toUpperCase(); if (/^[A-Z0-9-]{4,40}$/.test(t)) { champ.value = t; champ.focus(); } else msg.textContent = "Rien d'utilisable dans le presse-papiers : tapez votre code."; } catch { msg.textContent = "Collage refusé : tapez votre code."; } };
    f.insertBefore(b, f.querySelector("[type=submit]"));
  }
  f.onsubmit = async e => {
    e.preventDefault(); const c = champ.value.trim().toUpperCase(); if (!c) return;
    msg.textContent = "Vérification…";
    try { const p = await appel("portail_entrer", { code: c }); if (!p || p.ok === false) throw new Error((p && p.message) || "Code inconnu."); }
    catch (er) { msg.textContent = er.message; return; }
    changer(c); champ.value = ""; msg.textContent = ""; f.hidden = true; afficher(el, porte);
  };
}
