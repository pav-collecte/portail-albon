/* « Installer l'appli » : bandeau en haut du portail tant qu'il n'est pas installé (ou petit lien en bas de page, voir plus bas).
 * Chrome / Edge / Android (dans le vrai navigateur) : la fenêtre d'installation du système (beforeinstallprompt,
 * capté tôt dans index.html → window.__installation). Ailleurs (onglet ouvert depuis une autre appli, iPhone,
 * Firefox…) : le geste à faire, expliqué pas à pas. Masqué une fois installé ; × = masqué 30 jours. */
const CLE = "pav-portail-installer-masque", DELAI = 30 * 24 * 3600 * 1000;
/* Où est-on ?
 * - « Fenêtre d'appli » (display-mode standalone) : soit le portail installé, soit la fenêtre d'une AUTRE appli
 *   installée (Collecte, Agenda, Salles) qui a ouvert le portail (Android l'affiche ainsi, barre avec une croix).
 *   Jamais le gros bandeau dans une fenêtre d'appli.
 * - « Installé » = ouvert depuis l'icône du portail : start_url ./?app=1 (gardé pour la session), ou une fenêtre
 *   d'appli sans page d'origine étrangère (une icône lancée depuis l'écran d'accueil n'a pas de referrer), ou
 *   l'installation déjà vue sur cet appareil (événement appinstalled, ou un lancement ?app=1 passé).
 * Installé : rien du tout. Fenêtre d'une autre appli, ou navigateur alors que l'appli est déjà installée :
 * seulement un petit lien en bas de page. Navigateur, pas encore installé : le bandeau. */
const autonome = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const DEJA = "pav-portail-installe";
const lireL = k => { try { return localStorage.getItem(k); } catch { return null; } };
const ecrireL = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const referrerEtranger = () => { try { return !!document.referrer && new URL(document.referrer).origin !== location.origin; } catch { return false; } };
const installe = () => {
  try {
    if (new URLSearchParams(location.search).get("app") === "1") { sessionStorage.setItem("pav-portail-app", "1"); ecrireL(DEJA, "1"); }
    if (!autonome()) return false;
    if (sessionStorage.getItem("pav-portail-app") === "1") return true;
    if (!referrerEtranger()) { sessionStorage.setItem("pav-portail-app", "1"); return true; }
    return false;
  } catch { return false; }
};
const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const android = /Android/i.test(navigator.userAgent);
const safari = ios && /Safari/i.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|GSA|FBAN|FBAV|Instagram/i.test(navigator.userAgent);

/* iPhone (20/12, sixtine) : l'appli ajoutée à l'écran d'accueil ne reprend pas la mémoire de Safari, donc pas le code d'accès.
 * Si un code est gardé ici, on le montre avec « Copier » avant les étapes : il se colle à la première ouverture. */
const codeGarde = () => { try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i);
  if (k && k.indexOf("pav-portail-code-") === 0 && k.indexOf("-autre-") < 0) { const v = localStorage.getItem(k); if (v) return v; } } } catch {} return ""; };
const echapper = s => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
function etapes() {
  const code = ios ? codeGarde() : "";
  if (ios) return (code ? `<li><b>D'abord, copiez votre code d'accès</b> : <b class="code-garde">${echapper(code)}</b> <button type="button" class="btn-copier-code" data-copier-code="${echapper(code)}">Copier</button><br><span class="petit">L'appli de l'écran d'accueil vous le demandera une seule fois : touchez « Coller ».</span></li>` : "")
    // 21/12 (sixtine : lien du mail ouvert dans l'appli Google, pas dans Safari) : bouton qui rouvre la page dans Safari (adresse sans code).
    + (safari ? "" : `<li>Ouvrez ensuite cette page dans <b>Safari</b> : <a class="btn-copier-code" href="x-safari-https://${location.host}${location.pathname}">Ouvrir dans Safari</a><br><span class="petit">Si rien ne s'ouvre : menu « ⋯ » ou « Partager », puis « Ouvrir dans Safari ».</span></li>`)
    + "<li>Touchez le bouton <b>Partager</b> (carré avec une flèche vers le haut).</li>"
    + "<li>Choisissez <b>« Sur l'écran d'accueil »</b>, puis <b>« Ajouter »</b>.</li>";
  if (android) return "<li>Touchez les <b>trois points ⋮</b> en haut à droite, puis <b>« Ouvrir dans Chrome »</b>.</li>"
    + "<li>Dans Chrome, touchez <b>« Installer »</b> dans le bandeau en haut, puis confirmez.</li>"
    + "<li>Si Chrome ne propose rien : trois points ⋮, puis <b>« Installer l'appli »</b> ou <b>« Ajouter à l'écran d'accueil »</b>.</li>";
  return "<li>Dans Chrome ou Edge, cliquez sur l'<b>icône d'installation</b> à droite de la barre d'adresse (un écran avec une flèche).</li>"
    + "<li>Ou ouvrez le menu du navigateur et choisissez <b>« Installer »</b>.</li>";
}

/* Android, hors de Chrome (fenêtre d'une autre appli, onglet intégré) : on rouvre le portail dans Chrome
 * (lien intent://, repli sur l'adresse normale si Chrome manque), avec ?installer=1. Chrome partage la mémoire
 * du site : le code de la personne y est déjà. Là, un seul appui ouvre la fenêtre d'installation d'Android. */
const lienChrome = () => {
  const u = new URL(location.href); u.searchParams.set("installer", "1"); u.hash = "";
  return "intent://" + u.host + u.pathname + u.search + "#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url="
    + encodeURIComponent(u.href) + ";end";
};
const proposer = async ev => {
  window.__installation = null;
  try { ev.prompt(); const r = await ev.userChoice; return !!(r && r.outcome === "accepted"); } catch { return false; }
};

export function brancher(bandeau, pied) {
  if (!bandeau || installe()) return;
  const q = new URLSearchParams(location.search), demande = q.get("installer") === "1";
  if (demande) { q.delete("installer"); const r = q.toString(); history.replaceState(null, "", location.pathname + (r ? "?" + r : "") + location.hash); }
  let t = 0; try { t = +localStorage.getItem(CLE) || 0; } catch {}
  /* Gros bandeau seulement dans le navigateur, si l'appli n'y a jamais été installée et sans « × » récent. */
  const discret = autonome() || lireL(DEJA) === "1" || (t && Date.now() - t < DELAI);
  if (!demande && discret) { if (pied) pied.hidden = false; } else bandeau.hidden = false;
  const d = document.getElementById("installer"), zone = d.querySelector("[data-etapes]"), action = d.querySelector("[data-action]");
  const fermerAide = () => { d.hidden = true; };
  d.querySelector("[data-fermer]").onclick = fermerAide;
  d.onclick = e => { if (e.target === d) fermerAide(); };
  const montrerEtapes = () => { action.hidden = true; zone.hidden = false; zone.innerHTML = etapes(); d.hidden = false;
    const bc = zone.querySelector("[data-copier-code]");
    if (bc) bc.onclick = async () => { try { await navigator.clipboard.writeText(bc.dataset.copierCode); bc.textContent = "Copié ✓"; } catch { bc.textContent = "Notez-le"; } };
  };
  const fini = () => { bandeau.hidden = true; d.hidden = true; if (pied) pied.hidden = true; ecrireL(DEJA, "1"); };

  const installer = async () => {
    const ev = window.__installation;
    if (ev) { if (await proposer(ev)) fini(); return; }
    if (android && !demande) {
      /* Essai : rouvrir dans Chrome. Si la page est toujours là 1,5 s après (Chrome garde le lien dans la même
       * fenêtre quand il vient de sa propre fenêtre d'appli), on montre le geste « Ouvrir dans Chrome ». */
      location.href = lienChrome();
      setTimeout(() => { if (document.visibilityState === "visible") montrerEtapes(); }, 1500);
      return;
    }
    montrerEtapes();
  };
  bandeau.querySelector("[data-installer]").onclick = installer;
  if (pied) pied.onclick = installer;
  bandeau.querySelector("[data-masquer]").onclick = () => { try { localStorage.setItem(CLE, String(Date.now())); } catch {} bandeau.hidden = true; if (pied) pied.hidden = false; };
  addEventListener("appinstalled", fini);

  /* Arrivée dans Chrome par ce lien : la fenêtre « Installer maintenant » s'ouvre d'elle-même ;
   * Android exige ensuite un appui (le bouton), puis sa propre confirmation. */
  if (demande && autonome()) { montrerEtapes(); return; }
  if (demande) {
    zone.hidden = true; action.hidden = false; d.hidden = false;
    const b = action.querySelector("button"), msg = action.querySelector("p");
    b.disabled = true; msg.textContent = "Préparation…";
    const pret = () => { b.disabled = false; msg.textContent = "Touchez le bouton, puis confirmez « Installer »."; };
    if (window.__installation) pret(); else addEventListener("beforeinstallprompt", () => setTimeout(pret, 0), { once: true });
    setTimeout(() => { if (b.disabled) montrerEtapes(); }, 5000);
    b.onclick = async () => { const ev = window.__installation; if (ev && await proposer(ev)) fini(); else if (!ev) montrerEtapes(); };
  }
}
