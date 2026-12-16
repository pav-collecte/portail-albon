/* Tuiles déplaçables (16/12, demande de sixtine : « qu'on puisse les déplacer à notre goût ») :
 * appui long sur une tuile (habitants ou Mes outils), puis glisser. L'ordre est gardé sur l'appareil (localStorage,
 * une clé par grille ; chaque commune a son adresse, donc son propre ordre). « Remettre l'ordre d'origine » sous la grille.
 * Une tuile nouvelle (module ouvert plus tard) se place après celles déjà rangées.
 * Aucun réglage serveur, aucun changement dans les autres fichiers : les grilles sont surveillées et rangées après chaque affichage. */
const GRILLES = [["#tuiles", "habitants"], ["#outils .grille-outils", "outils"]];
const CLE = k => "pav-portail-ordre-" + k, VU = "pav-portail-ordre-astuce";
const lire = k => { try { const o = JSON.parse(localStorage.getItem(CLE(k)) || "[]"); return Array.isArray(o) ? o : []; } catch (e) { return []; } };
const ecrire = (k, o) => { try { if (o) localStorage.setItem(CLE(k), JSON.stringify(o)); else localStorage.removeItem(CLE(k)); localStorage.setItem(VU, "1"); } catch (e) { /* stockage plein ou interdit */ } };
const idDe = el => el.dataset.id || el.dataset.outil || Object.keys(el.dataset).filter(k => k !== "ordre")[0] || el.textContent.trim().slice(0, 40);
const tuiles = g => Array.from(g.children).filter(x => !x.hidden);
let GLISSE = null, MODE = null;

const st = document.createElement("style");
st.textContent = "#tuiles>*,.grille-outils>*{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-user-drag:none}#tuiles>* *,.grille-outils>* *{-webkit-user-drag:none}"
  + ".ordre-glisse{position:relative;z-index:50;transform-origin:center;box-shadow:0 10px 28px rgba(0,0,0,.28)!important;opacity:.95;pointer-events:none;transition:none!important}"
  + ".ordre-actif #tuiles>*:not(.ordre-glisse),.ordre-actif .grille-outils>*:not(.ordre-glisse){animation:ordre-tremble .35s ease-in-out infinite alternate}"
  + "@keyframes ordre-tremble{from{transform:rotate(-1deg)}to{transform:rotate(1deg)}}"
  + ".ordre-pied{margin:6px auto 0;padding:6px;font-size:12.5px;text-align:center;opacity:.75}"
  + ".ordre-lien{background:none;border:0;padding:6px;font:inherit;color:inherit;text-decoration:underline;cursor:pointer}"
  + ".ordre-fini{border:0;border-radius:999px;padding:9px 22px;font:inherit;font-size:15px;font-weight:700;background:var(--cadre,#E8B100);color:var(--ink,#1F3A2E);cursor:pointer}"
  + "body.ordre-actif .ordre-pied{opacity:1}";
document.head.appendChild(st);

/* Range la grille d'après l'ordre gardé (sans rien toucher si c'est déjà le bon ordre). */
function ranger(g, k) {
  Array.from(g.querySelectorAll("a,img,svg")).forEach(x => { if (x.getAttribute("draggable") !== "false") x.setAttribute("draggable", "false"); });
  const els = tuiles(g), ids = els.map(idDe), sig = ids.slice().sort().join("|");
  if (g._sig !== sig) { g._sig = sig; g._defaut = ids.slice(); }      // nouvel affichage : ordre d'origine
  const o = lire(k);
  if (o.length) {
    const rang = el => { const i = o.indexOf(idDe(el)); return i >= 0 ? i : 1000 + g._defaut.indexOf(idDe(el)); };
    const voulu = els.slice().sort((a, b) => rang(a) - rang(b));
    if (voulu.some((el, i) => el !== els[i])) voulu.forEach(el => g.appendChild(el));
  }
  pied(g, k, o.length > 0);
}
function pied(g, k, perso) {
  let p = g.nextElementSibling && g.nextElementSibling.classList.contains("ordre-pied") ? g.nextElementSibling : null;
  const mode = MODE && MODE.g === g, astuce = !perso && !localStorage.getItem(VU) && tuiles(g).length > 2;
  if (!mode && !perso && !astuce) { if (p) p.remove(); return; }
  if (!p) { p = document.createElement("div"); p.className = "ordre-pied"; g.after(p); }
  const html = mode ? '<button type="button" class="ordre-fini" data-ordre-fini>✓ Terminé</button>' + (lire(k).length ? ' <button type="button" class="ordre-lien" data-ordre-raz>Remettre l\'ordre d\'origine</button>' : "")
    : perso ? '<button type="button" class="ordre-lien" data-ordre-raz>Remettre l\'ordre d\'origine</button>' : "Astuce : appui long sur une tuile pour la déplacer.";
  if (p._html !== html) { p._html = html; p.innerHTML = html; }
  const raz = p.querySelector("[data-ordre-raz]"), fini = p.querySelector("[data-ordre-fini]");
  if (raz) raz.onclick = () => { ecrire(k, null); g._defaut.forEach(id => { const el = tuiles(g).find(x => idDe(x) === id); if (el) g.appendChild(el); }); pied(g, k, false); };
  if (fini) fini.onclick = () => fermerMode();
}
function tout() { if (GLISSE || MODE) return; GRILLES.forEach(([sel, k]) => { const g = document.querySelector(sel); if (g && g.children.length) ranger(g, k); }); }
let attente = 0;
new MutationObserver(() => { if (!attente) attente = requestAnimationFrame(() => { attente = 0; tout(); }); }).observe(document.body, { childList: true, subtree: true });
tout();

/* Appui long puis glisser, comme l'écran d'accueil d'un téléphone (sixtine 16/12 : un appui plus long doit aussi marcher) :
 * l'appui long (450 ms) ouvre le « mode déplacement » (tuiles qui frémissent) et soulève la tuile. Tant que ce mode est ouvert,
 * n'importe quelle tuile se glisse tout de suite, sans nouvel appui long : si le téléphone interrompt le geste (menu du lien,
 * appui très long sur Android), on reprend simplement la tuile. « Terminé », ou un appui hors des tuiles, ferme le mode.
 * Doigt : événements tactiles ; souris : événements « pointer ». Bouger avant 450 ms = défilement normal de la page. */
const grilleDe = el => { for (const [sel, k] of GRILLES) { const g = document.querySelector(sel); if (g && el && el.parentElement === g) return [g, k]; } return null; };
const tuileSous = t => { let x = t && t.closest ? t.closest("#tuiles>*,.grille-outils>*") : null; return x && grilleDe(x) ? x : null; };
let appui = null, bloquerClic = 0;
function debut(cible, x, y) {
  if (GLISSE) return;
  const el = tuileSous(cible);
  if (MODE && !MODE.g.isConnected) { MODE = null; document.body.classList.remove("ordre-actif"); }
  if (MODE) {
    if (el && el.parentElement === MODE.g) { appui = { el, g: MODE.g, k: MODE.k, x, y }; commencer(x, y); return; }
    if (!(cible && cible.closest && cible.closest(".ordre-pied"))) fermerMode();
    return;
  }
  if (!el) return;
  const [g, k] = grilleDe(el);
  annulerAppui();
  appui = { el, g, k, x, y, t: setTimeout(() => commencer(appui ? appui.x : x, appui ? appui.y : y), 450) };
}
function annulerAppui() { if (appui) { clearTimeout(appui.t); appui = null; } }
function figer(on) {
  document.documentElement.style.overflow = on ? "hidden" : ""; document.body.style.overflow = on ? "hidden" : "";
}
function commencer(x, y) {
  if (!appui) return;
  const r = appui.el.getBoundingClientRect();
  GLISSE = Object.assign(appui, { gx: x - r.left, gy: y - r.top, sy: window.scrollY }); appui = null;
  if (!MODE) { MODE = { g: GLISSE.g, k: GLISSE.k }; document.body.classList.add("ordre-actif"); if (navigator.vibrate) try { navigator.vibrate(25); } catch (e) { /* refusé */ } }
  GLISSE.el.classList.add("ordre-glisse");
  figer(true);   // page figée pendant le glisser (sixtine : « l'écran ne doit pas bouger en parallèle »)
  bloquerClic = Date.now();
  pied(MODE.g, MODE.k, true);
  suivre(x, y);
}
function suivre(x, y) {
  const el = GLISSE.el;
  el.style.transform = "none"; const r = el.getBoundingClientRect();
  el.style.transform = `translate(${x - GLISSE.gx - r.left}px,${y - GLISSE.gy - r.top}px) scale(1.05)`;
}
function bouger(x, y) {
  if (appui && Math.hypot(x - appui.x, y - appui.y) > 10) annulerAppui();
  if (!GLISSE) return;
  const cible = tuileSous(document.elementFromPoint(x, y));
  if (cible && cible !== GLISSE.el && cible.parentElement === GLISSE.g) {
    const l = tuiles(GLISSE.g);
    if (l.indexOf(cible) > l.indexOf(GLISSE.el)) cible.after(GLISSE.el); else cible.before(GLISSE.el);
  }
  if (window.scrollY !== GLISSE.sy) window.scrollTo(0, GLISSE.sy);
  suivre(x, y);
}
function poser() {   // fin d'un glisser : la tuile se pose, le mode déplacement reste ouvert
  annulerAppui(); if (!GLISSE) return;
  const { el, g, k } = GLISSE; GLISSE = null;
  el.classList.remove("ordre-glisse"); el.style.transform = ""; figer(false);
  const o = tuiles(g).map(idDe);
  ecrire(k, o.join() === (g._defaut || []).join() ? null : o);
  bloquerClic = Date.now();
  pied(g, k, true);
}
function fermerMode() {
  poser(); if (!MODE) return;
  const { g, k } = MODE; MODE = null;
  document.body.classList.remove("ordre-actif");
  pied(g, k, lire(k).length > 0);
}
window.addEventListener("scroll", () => { if (GLISSE && window.scrollY !== GLISSE.sy) window.scrollTo(0, GLISSE.sy); }, { passive: true });
// Doigt
document.addEventListener("touchstart", e => { if (e.touches.length === 1) debut(e.target, e.touches[0].clientX, e.touches[0].clientY); else { annulerAppui(); poser(); } }, { passive: true });
document.addEventListener("touchmove", e => { const t = e.touches[0]; if (!t) return; if (GLISSE && e.cancelable) e.preventDefault(); bouger(t.clientX, t.clientY); }, { passive: false });
document.addEventListener("touchend", poser);
document.addEventListener("touchcancel", poser);
// Souris (ordinateur)
document.addEventListener("pointerdown", e => { if (e.pointerType === "mouse" && e.button === 0) debut(e.target, e.clientX, e.clientY); });
document.addEventListener("pointermove", e => { if (e.pointerType === "mouse") bouger(e.clientX, e.clientY); });
document.addEventListener("pointerup", e => { if (e.pointerType === "mouse") poser(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) fermerMode(); });
// En mode déplacement, toucher une tuile ne l'ouvre pas ; pas de menu « ouvrir le lien », ni de glisser-déposer natif.
document.addEventListener("click", e => { if ((MODE || Date.now() - bloquerClic < 600) && tuileSous(e.target)) { e.preventDefault(); e.stopPropagation(); } }, true);
document.addEventListener("contextmenu", e => { if (tuileSous(e.target)) e.preventDefault(); });
document.addEventListener("dragstart", e => { if (tuileSous(e.target)) e.preventDefault(); });
document.addEventListener("selectstart", e => { if (tuileSous(e.target)) e.preventDefault(); });
