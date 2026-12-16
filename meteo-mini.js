/* Mini météo des poubelles sur la tuile « Météo des poubelles » (demande de sixtine du 16/12 : « en mini, et donner envie de cliquer »).
 * Même calcul que la page publique de la météo (donnees.json + bac-score.js de la Collecte de la commune) : la lettre de la commune
 * et son libellé (Impeccable, Bon…). Rien à régler : la tuile suit l'adresse de la page Météo de la commune (config habitants.meteo).
 * Le dernier résultat est gardé sur l'appareil pour s'afficher tout de suite, puis il est mis à jour. */
const COULEUR = { A: "#2E7D4F", B: "#65A30D", C: "#CA8A04", D: "#EA580C", E: "#DC2626" };
const CLE = "pav-portail-meteo-mini";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function dessiner(tuile, m) {
  if (!tuile || !m || !COULEUR[m.lettre]) return;
  let b = tuile.querySelector(".mm-badge");
  if (!b) { b = document.createElement("span"); b.className = "mm-badge"; tuile.appendChild(b); }
  b.style.background = COULEUR[m.lettre]; b.textContent = m.lettre;
  b.setAttribute("aria-label", "Note de la commune : " + m.lettre);
  let s = tuile.querySelector(".mm-ligne");
  if (!s) { s = document.createElement("small"); s.className = "mm-ligne"; tuile.querySelector(".tuile-txt").appendChild(s); }
  s.innerHTML = `Aujourd'hui : <b style="color:${COULEUR[m.lettre]}">${esc(m.lab)}</b> <span class="mm-voir">Voir ›</span>`;
}

export async function afficher(conf, demo) {
  const tuile = document.querySelector('#tuiles a[data-id="meteo"]');
  const page = conf && conf.habitants && conf.habitants.meteo;
  if (!tuile || !/^https:\/\//.test(page || "")) return;
  try { dessiner(tuile, JSON.parse(localStorage.getItem(CLE) || "null")); } catch (e) { /* rien en mémoire */ }
  if (demo) { dessiner(tuile, { lettre: "B", lab: "Bon" }); return; }
  try {
    const base = new URL("./", page.split("#")[0]).href;
    const [BS, CF, d] = await Promise.all([import(base + "bac-score.js"), import(base + "config.js"), fetch(base + "donnees.json", { cache: "no-cache" }).then(x => x.json())]);
    await CF.chargerBareme(BS.appliquerBareme, base + "../bareme.json").catch(() => {});
    const n = BS.normaliser(d), g = BS.resume(n.REF, n.OBS, { commune: n.commune }).global;
    if (!g) return;
    const m = { lettre: g.lettre, lab: g.lab };
    localStorage.setItem(CLE, JSON.stringify(m));
    dessiner(tuile, m);
  } catch (e) { /* météo indisponible : la tuile reste comme avant */ }
}
