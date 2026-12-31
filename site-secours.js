/* Site de la mairie en panne : l'appli mène à la page de secours (demande de LAURENT, 31/12/2026), pour toute commune.
 * Réglage (console → Appli mairie → Web) : config.json → tuiles.site.secours { url, mode, wordpress }.
 *   url        adresse de la page de secours ; vide = le dossier « secours/ » de l'appli, s'il existe. Ni l'un ni l'autre : rien ne change.
 *   mode       « auto » (d'office) : quand le site ne répond plus ; « maintenant » : tout de suite, même si le site répond (site piraté) ; « jamais ».
 *   wordpress  false : site d'un autre type. On ne peut alors voir que l'arrêt complet du site, pas une page d'erreur.
 * À l'ouverture de l'appli (puis au retour dessus, au plus toutes les 5 minutes), on interroge le site.
 * Deux échecs de suite, alors que le téléphone a du réseau : le site est en panne.
 * Tous les liens de l'appli vers le site (tuile, actualités, alertes, événements) ouvrent alors la page de secours.
 * Le site répond à nouveau : tout revient seul.
 * Le réglage est relu à chaque retour dans l'appli et toutes les 5 minutes à l'écran : changé dans la console, il s'applique
 * sans fermer l'appli (31/12/2026 : l'appli restée ouverte gardait « maintenant » après le retour au mode normal). */
const DOSSIER = "secours/", DELAI = 8000, PAUSE = 5000, RELIRE = 5 * 60 * 1000;
const hote = u => { try { return new URL(u, location.href).hostname.replace(/^www\./, ""); } catch { return ""; } };
const attendre = ms => new Promise(r => setTimeout(r, ms));
let site = "", page = DOSSIER, mode = "auto", wordpress = true, panne = false, vuA = 0, enCours = false;

function regler(conf) {
  const s = conf.habitants && conf.habitants.site, r = (conf.tuiles && conf.tuiles.site && conf.tuiles.site.secours) || {};
  if (!/^https:\/\//.test(s || "")) return false;
  site = s; page = /^https:\/\//.test(r.url || "") ? r.url : DOSSIER; mode = r.mode || "auto"; wordpress = r.wordpress !== false;
  return mode !== "jamais" && hote(page) !== hote(site);
}
async function demander(url, options, delai) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), delai);
  try { const r = await fetch(url, Object.assign({ cache: "no-store", signal: c.signal }, options)); return r.ok || r.type === "opaque"; }
  catch { return false; } finally { clearTimeout(t); }
}
/* WordPress laisse lire son nom depuis une autre adresse : une erreur du site se voit. Autre site : on sait seulement s'il répond. */
const siteRepond = delai => wordpress ? demander(new URL("wp-json/?_fields=name", site).href, {}, delai) : demander(site, { mode: "no-cors" }, delai);
/* Le téléphone a-t-il du réseau, et le dossier de secours existe-t-il ? HEAD ne passe pas par la copie gardée sur l'appareil (sw.js). */
const secoursPret = () => demander(page === DOSSIER ? DOSSIER : "config.json", { method: "HEAD" }, DELAI);

/* Raccourci d'appui long « Site de la mairie » : une seule question, courte, avant d'ouvrir. */
export async function adresse(conf) {
  const url = conf.habitants.site;
  if (!regler(conf)) return url;
  return (mode === "maintenant" || !(await siteRepond(4000))) && await secoursPret() ? page : url;
}

/* Réglage du moment ; illisible (pas de réseau) : on garde celui d'avant. */
const relire = conf => fetch("config.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : conf).catch(() => conf);

export function suivre(conf) {
  let actif = regler(conf), premier = true;
  const voir = async () => {
    if (enCours) return;
    enCours = true;
    try {
      if (!premier) {
        const avant = [actif, site, page, mode, wordpress].join("|");
        conf = await relire(conf); actif = regler(conf);
        if (avant !== [actif, site, page, mode, wordpress].join("|")) vuA = 0;   // réglage changé : on n'attend pas les 5 minutes
      }
      premier = false;
      if (!actif) { panne = false; montrer(); return; }
      if (Date.now() - vuA < RELIRE) return;
      let ok = mode !== "maintenant" && await siteRepond(DELAI);
      if (!ok && !panne && mode !== "maintenant") { await attendre(PAUSE); ok = await siteRepond(DELAI); }
      if (ok) panne = false; else if (await secoursPret()) panne = true;
      vuA = Date.now(); montrer();
    } finally { enCours = false; }
  };
  /* L'adresse est changée au moment de l'appui : les listes affichées plus tard sont prises aussi. */
  const detourner = e => {
    const a = panne && e.target.closest && e.target.closest("a[href]");
    if (a && hote(a.href) === hote(site)) { a.dataset.site = a.href; a.href = page; setTimeout(() => { a.href = a.dataset.site; }, 1000); }
  };
  document.addEventListener("click", detourner, true);
  document.addEventListener("auxclick", detourner, true);
  setTimeout(voir, mode === "maintenant" ? 0 : 1500);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") voir(); });
  setInterval(() => { if (!document.hidden) voir(); }, RELIRE);
}

/* La tuile du site le dit : « En panne : page de secours ». */
function montrer() {
  const t = document.querySelector('#tuiles a[data-id="site"] .tuile-txt'); if (!t) return;
  let s = t.querySelector(".site-secours");
  if (!panne) { if (s) s.remove(); return; }
  if (!s) { s = document.createElement("small"); s.className = "site-secours"; s.textContent = "En panne : page de secours"; s.style.cssText = "display:block;margin-top:4px;color:#b3261e"; t.appendChild(s); }
}
