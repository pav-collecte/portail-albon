/* « Installer l'appli » : bandeau en haut du portail tant qu'il n'est pas installé.
 * Chrome / Edge / Android (dans le vrai navigateur) : la fenêtre d'installation du système (beforeinstallprompt,
 * capté tôt dans index.html → window.__installation). Ailleurs (onglet ouvert depuis une autre appli, iPhone,
 * Firefox…) : le geste à faire, expliqué pas à pas. Masqué une fois installé ; × = masqué 30 jours. */
const CLE = "pav-portail-installer-masque", DELAI = 30 * 24 * 3600 * 1000;
/* « Installé » = ouvert depuis l'icône du portail (start_url ./?app=1, gardé pour la session).
 * display-mode ne suffit pas : quand une autre appli installée (Collecte, Agenda, Salles) ouvre le portail,
 * Android l'affiche dans la fenêtre de cette appli (barre avec une croix), en mode « standalone » aussi. */
const autonome = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const installe = () => {
  try {
    if (new URLSearchParams(location.search).get("app") === "1") sessionStorage.setItem("pav-portail-app", "1");
    return autonome() && sessionStorage.getItem("pav-portail-app") === "1";
  } catch { return false; }
};
const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const android = /Android/i.test(navigator.userAgent);
const safari = ios && /Safari/i.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|GSA|FBAN|FBAV|Instagram/i.test(navigator.userAgent);

function etapes() {
  if (ios) return (safari ? "" : "<li>Ouvrez d'abord cette page dans <b>Safari</b> (bouton « Ouvrir dans Safari » ou copiez l'adresse).</li>")
    + "<li>Touchez le bouton <b>Partager</b> (carré avec une flèche vers le haut).</li>"
    + "<li>Choisissez <b>« Sur l'écran d'accueil »</b>, puis <b>« Ajouter »</b>.</li>";
  if (android) return "<li>Touchez les <b>trois points ⋮</b> en haut à droite.</li>"
    + "<li>Si vous voyez <b>« Ouvrir dans Chrome »</b>, touchez-le, puis touchez à nouveau les trois points ⋮.</li>"
    + "<li>Touchez <b>« Installer l'appli »</b> ou <b>« Ajouter à l'écran d'accueil »</b>, puis confirmez.</li>";
  return "<li>Dans Chrome ou Edge, cliquez sur l'<b>icône d'installation</b> à droite de la barre d'adresse (un écran avec une flèche).</li>"
    + "<li>Ou ouvrez le menu du navigateur et choisissez <b>« Installer »</b>.</li>";
}

export function brancher(bandeau) {
  if (!bandeau || installe()) return;
  let t = 0; try { t = +localStorage.getItem(CLE) || 0; } catch {}
  if (t && Date.now() - t < DELAI) return;
  bandeau.hidden = false;
  const d = document.getElementById("installer");
  const fermerAide = () => { d.hidden = true; };
  d.querySelector("[data-fermer]").onclick = fermerAide;
  d.onclick = e => { if (e.target === d) fermerAide(); };
  bandeau.querySelector("[data-installer]").onclick = async () => {
    const ev = window.__installation;
    if (ev) {
      window.__installation = null;
      try { ev.prompt(); const r = await ev.userChoice; if (r && r.outcome === "accepted") { bandeau.hidden = true; return; } } catch {}
    }
    d.querySelector("[data-etapes]").innerHTML = etapes();
    d.hidden = false;
  };
  bandeau.querySelector("[data-masquer]").onclick = () => { try { localStorage.setItem(CLE, String(Date.now())); } catch {} bandeau.hidden = true; };
  addEventListener("appinstalled", () => { bandeau.hidden = true; d.hidden = true; });
}
