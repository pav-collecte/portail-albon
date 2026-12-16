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
let GLISSE = null;

const st = document.createElement("style");
st.textContent = "#tuiles>*,.grille-outils>*{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-user-drag:none}#tuiles>* *,.grille-outils>* *{-webkit-user-drag:none}"
  + ".ordre-glisse{position:relative;z-index:50;transform-origin:center;box-shadow:0 10px 28px rgba(0,0,0,.28)!important;opacity:.95;pointer-events:none;transition:none!important}"
  + ".ordre-actif #tuiles>*:not(.ordre-glisse),.ordre-actif .grille-outils>*:not(.ordre-glisse){animation:ordre-tremble .35s ease-in-out infinite alternate}"
  + "@keyframes ordre-tremble{from{transform:rotate(-1deg)}to{transform:rotate(1deg)}}"
  + ".ordre-pied{display:block;margin:6px auto 0;background:none;border:0;padding:6px;font:inherit;font-size:12.5px;color:inherit;opacity:.6;text-align:center}"
  + "button.ordre-pied{text-decoration:underline;cursor:pointer}";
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
  const astuce = !perso && !localStorage.getItem(VU) && tuiles(g).length > 2;
  if (!perso && !astuce) { if (p) p.remove(); return; }
  const tag = perso ? "BUTTON" : "P";
  if (!p || p.tagName !== tag) { if (p) p.remove(); p = document.createElement(tag); p.className = "ordre-pied"; g.after(p); }
  const txt = perso ? "Remettre l'ordre d'origine" : "Astuce : appui long sur une tuile pour la déplacer.";
  if (p.textContent !== txt) p.textContent = txt;
  if (perso) { p.type = "button"; p.onclick = () => { ecrire(k, null); g._defaut.forEach(id => { const el = tuiles(g).find(x => idDe(x) === id); if (el) g.appendChild(el); }); pied(g, k, false); }; }
}
function tout() { if (GLISSE) return; GRILLES.forEach(([sel, k]) => { const g = document.querySelector(sel); if (g && g.children.length) ranger(g, k); }); }
let attente = 0;
new MutationObserver(() => { if (!attente) attente = requestAnimationFrame(() => { attente = 0; tout(); }); }).observe(document.body, { childList: true, subtree: true });
tout();

/* Appui long puis glisser. Doigt : événements tactiles (touchstart / touchmove / touchend), qui continuent pendant l'appui long
 * sur Android, alors que Chrome y coupe les événements « pointer » (pointercancel : menu du lien, glisser-déposer natif).
 * Souris : événements « pointer ». Bouger avant 450 ms = défilement normal de la page. */
const grilleDe = el => { for (const [sel, k] of GRILLES) { const g = document.querySelector(sel); if (g && el && el.parentElement === g) return [g, k]; } return null; };
const tuileSous = t => { let x = t && t.closest ? t.closest("#tuiles>*,.grille-outils>*") : null; return x && grilleDe(x) ? x : null; };
let appui = null, bloquerClic = 0, tuileBloquee = null;
function debut(cible, x, y) {
  if (GLISSE) return;
  const el = tuileSous(cible); if (!el) return;
  const [g, k] = grilleDe(el);
  annulerAppui();
  appui = { el, g, k, x, y, t: setTimeout(() => commencer(appui ? appui.x : x, appui ? appui.y : y), 450) };
}
function annulerAppui() { if (appui) { clearTimeout(appui.t); appui = null; } }
function commencer(x, y) {
  if (!appui) return;
  const r = appui.el.getBoundingClientRect();
  GLISSE = Object.assign(appui, { gx: x - r.left, gy: y - r.top }); appui = null;
  GLISSE.el.classList.add("ordre-glisse"); document.body.classList.add("ordre-actif");
  // Page figée pendant le glisser (sixtine : « l'écran ne doit pas bouger en parallèle »).
  GLISSE.sy = window.scrollY; document.documentElement.style.overflow = "hidden"; document.body.style.overflow = "hidden";
  if (navigator.vibrate) try { navigator.vibrate(25); } catch (e) { /* refusé */ }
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
function finir() {
  annulerAppui(); if (!GLISSE) return;
  const { el, g, k } = GLISSE; GLISSE = null;
  el.classList.remove("ordre-glisse"); el.style.transform = ""; document.body.classList.remove("ordre-actif");
  document.documentElement.style.overflow = ""; document.body.style.overflow = "";
  const o = tuiles(g).map(idDe);
  ecrire(k, o.join() === (g._defaut || []).join() ? null : o);
  pied(g, k, o.join() !== (g._defaut || []).join());
  bloquerClic = Date.now(); tuileBloquee = el;
}
// Doigt
document.addEventListener("touchstart", e => { if (e.touches.length === 1) debut(e.target, e.touches[0].clientX, e.touches[0].clientY); else { annulerAppui(); finir(); } }, { passive: true });
window.addEventListener("scroll", () => { if (GLISSE && window.scrollY !== GLISSE.sy) window.scrollTo(0, GLISSE.sy); }, { passive: true });
document.addEventListener("touchmove", e => { const t = e.touches[0]; if (!t) return; if (GLISSE && e.cancelable) e.preventDefault(); bouger(t.clientX, t.clientY); }, { passive: false });
document.addEventListener("touchend", finir);
document.addEventListener("touchcancel", finir);
// Souris (ordinateur)
document.addEventListener("pointerdown", e => { if (e.pointerType === "mouse" && e.button === 0) debut(e.target, e.clientX, e.clientY); });
document.addEventListener("pointermove", e => { if (e.pointerType === "mouse") bouger(e.clientX, e.clientY); });
document.addEventListener("pointerup", e => { if (e.pointerType === "mouse") finir(); });
// L'appui ne vaut pas un clic ; pas de menu « ouvrir le lien », ni de glisser-déposer natif du lien ou de l'image.
document.addEventListener("click", e => { if (Date.now() - bloquerClic < 600 && tuileBloquee && tuileBloquee.contains(e.target)) { e.preventDefault(); e.stopPropagation(); } }, true);
document.addEventListener("contextmenu", e => { if (tuileSous(e.target)) e.preventDefault(); });
document.addEventListener("dragstart", e => { if (tuileSous(e.target)) e.preventDefault(); });
document.addEventListener("selectstart", e => { if (tuileSous(e.target)) e.preventDefault(); });
