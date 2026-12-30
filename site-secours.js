/* Site de la mairie en panne : l'appli mène à la page de secours (demande de LAURENT, 31/12/2026).
 * La page de secours est le dossier « secours/ » du dépôt de la commune (Albon). Sans ce dossier, rien ne change.
 * À l'ouverture de l'appli (puis au retour dessus, au plus toutes les 5 minutes), on demande au site WordPress son nom.
 * Deux échecs de suite, alors que la page de secours répond (donc le téléphone a du réseau) : le site est en panne.
 * Tous les liens de l'appli vers le site (tuile, actualités, alertes, événements) ouvrent alors la page de secours.
 * Le site répond à nouveau : tout revient seul. */
const PAGE = "secours/", DELAI = 8000, PAUSE = 5000, RELIRE = 5 * 60 * 1000;
const hote = u => { try { return new URL(u, location.href).hostname.replace(/^www\./, ""); } catch { return ""; } };
const attendre = ms => new Promise(r => setTimeout(r, ms));
let site = "", panne = false, vuA = 0, enCours = false;

async function repond(url, options, delai) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), delai);
  try { return (await fetch(url, Object.assign({ cache: "no-store", signal: c.signal }, options))).ok; }
  catch { return false; } finally { clearTimeout(t); }
}
const siteRepond = delai => repond(new URL("wp-json/?_fields=name", site).href, {}, delai);
/* HEAD : ne passe pas par la copie gardée sur l'appareil (sw.js), c'est donc aussi la preuve que le téléphone a du réseau. */
const secoursRepond = () => repond(PAGE, { method: "HEAD" }, DELAI);

/* Raccourci d'appui long « Site de la mairie » : une seule question, courte, avant d'ouvrir. */
export async function adresse(url) {
  if (!hote(url)) return url;
  site = url;
  return !(await siteRepond(4000)) && await secoursRepond() ? PAGE : url;
}

export function suivre(conf) {
  const url = conf.habitants && conf.habitants.site;
  if (!/^https:\/\//.test(url || "")) return;
  site = url;
  const voir = async () => {
    if (enCours || Date.now() - vuA < RELIRE) return;
    enCours = true;
    try {
      let ok = await siteRepond(DELAI);
      if (!ok && !panne) { await attendre(PAUSE); ok = await siteRepond(DELAI); }
      if (ok) panne = false; else if (await secoursRepond()) panne = true;
      vuA = Date.now(); montrer();
    } finally { enCours = false; }
  };
  /* L'adresse est changée au moment de l'appui : les listes affichées plus tard sont prises aussi. */
  const detourner = e => {
    const a = panne && e.target.closest && e.target.closest("a[href]");
    if (a && hote(a.href) === hote(site)) { a.dataset.site = a.href; a.href = PAGE; setTimeout(() => { a.href = a.dataset.site; }, 1000); }
  };
  document.addEventListener("click", detourner, true);
  document.addEventListener("auxclick", detourner, true);
  setTimeout(voir, 1500);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") voir(); });
}

/* La tuile du site le dit : « En panne : page de secours ». */
function montrer() {
  const t = document.querySelector('#tuiles a[data-id="site"] .tuile-txt'); if (!t) return;
  let s = t.querySelector(".site-secours");
  if (!panne) { if (s) s.remove(); return; }
  if (!s) { s = document.createElement("small"); s.className = "site-secours"; s.textContent = "En panne : page de secours"; s.style.cssText = "display:block;margin-top:4px;color:#b3261e"; t.appendChild(s); }
}
