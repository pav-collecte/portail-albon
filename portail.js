/* Portail unique de la commune : une seule icône pour les habitants, les élus et l'équipe.
 * Accueil (pour tous) : Dernières nouvelles + tuiles habitants + Espace équipe + Faire connaître l'appli.
 * Après le code : le même accueil + « Mes outils » (equipe.js).
 * Les applis existantes (Collecte, Agenda, Salles) ne changent pas : les tuiles les ouvrent. */
import * as meteoMini from "./meteo-mini.js";
import { ICONES, habitantsVisibles, lienSur, SUIVRE, moduleActif } from "./tuiles.js";
import * as serveur from "./serveur.js";
import * as nouvelles from "./nouvelles.js";
import * as alertes from "./alertes.js";
import * as equipe from "./equipe.js";
import * as compte from "./compte.js";
import * as chat from "./chat.js";
import * as installation from "./install.js";
import * as signaler from "./signaler.js";
import * as siteSecours from "./site-secours.js";

/* Clavier virtuel : la partie visible de l'écran (visualViewport) est donnée aux fenêtres, pour qu'on puisse toujours
 * faire défiler jusqu'au bouton « Envoyer » (demande de sixtine du 15/12, Android). */
if (window.visualViewport) {
  const vv = window.visualViewport, r = document.documentElement;
  const suivre = () => { const ouvert = vv.height < window.innerHeight * 0.85;
    r.classList.toggle("clavier", ouvert); r.style.setProperty("--vv-h", vv.height + "px"); r.style.setProperty("--vv-haut", vv.offsetTop + "px");
    if (ouvert) { const a = document.activeElement; if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.closest(".voile")) setTimeout(() => a.scrollIntoView({ block: "center" }), 60); } };
  vv.addEventListener("resize", suivre); vv.addEventListener("scroll", suivre);
}


const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const $ = s => document.querySelector(s);
const nomMairie = nom => nom ? "Mairie " + (/^[aeiouyhéèêâîô]/i.test(nom) ? "d'" : "de ") + nom : "Mairie";
const couleur = c => /^#[0-9a-f]{6}$/i.test(c || "") ? c : "";

/* Couleurs de la commune (17/12, sixtine : « un seul réglage pour toutes les applis ») : réglées dans la console
 * (onglet Appli mairie → 🎨), gardées avec celles de l'Agenda et des Salles ; on les lit dans le config.json de ces applis
 * (copie gardée sur l'appareil pour les poser tout de suite). Garde-fous de lisibilité : principale foncée (texte blanc dessus),
 * accent clair (texte foncé dessus) ; sinon les couleurs de l'appli restent. */
const lum = c => { const n = parseInt(c.slice(1), 16), f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(n >> 16) + .7152 * f((n >> 8) & 255) + .0722 * f(n & 255); };
function poserCouleurs(c1, c2) {
  const r = document.documentElement.style;
  if (couleur(c1) && lum(c1) < .3) r.setProperty("--brand", c1);
  if (couleur(c2) && lum(c2) > .3) { r.setProperty("--cadre", c2); const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = c2; }
}
async function couleursCommune(conf) {
  const cle = "pav-portail-couleurs";
  try { const g = JSON.parse(localStorage.getItem(cle) || "null"); if (g) poserCouleurs(g[0], g[1]); } catch {}
  const o = conf.outils || {}, sources = [[o.agenda, "agenda"], [o.salles, "salles"]].filter(x => /^https:\/\//.test(x[0] || ""));
  for (const [url, k] of sources) {
    try {
      const j = await fetch(url.replace(/\/?$/, "/") + "config.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null);
      const a = j && j[k]; if (!a || !(couleur(a.couleur) || couleur(a.couleur_cadre))) continue;
      poserCouleurs(a.couleur, a.couleur_cadre);
      try { localStorage.setItem(cle, JSON.stringify([a.couleur || "", a.couleur_cadre || ""])); } catch {}
      return;
    } catch {}
  }
}

async function demarrer() {
  let conf = {};
  try { conf = await fetch("config.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : {}); } catch { conf = {}; }
  const demo = /demo/i.test(location.search + location.hash) || conf.demo === true || !(conf.portail && conf.portail.endpoint);
  // Démonstration : le module Signalements est visible avec ses données d'exemple (mock.js).
  if (demo && !(conf.signalements && conf.signalements.endpoint)) conf.signalements = Object.assign({}, conf.signalements, { demo: true });
  serveur.regler(conf, demo);
  equipe.regler(conf);

  // Raccourci d'appui long (manifest « shortcuts ») : ./?ouvrir=<tuile> → la page de la tuile.
  // « question » avec un chatbot réglé : la fenêtre du chatbot s'ouvre dans le portail (plus bas).
  const ouvrir = new URLSearchParams(location.search).get("ouvrir");
  if (ouvrir && !(ouvrir === "question" && chat.actif(conf)) && conf.habitants && lienSur(conf.habitants[ouvrir])) { location.replace(ouvrir === "site" && !demo ? await siteSecours.adresse(conf.habitants.site) : conf.habitants[ouvrir]); return; }
  // Le raccourci ne sert qu'une fois : retiré de l'adresse, pour qu'un rechargement ou la réouverture
  // de l'onglet ne rouvre pas la même fenêtre (« Devenir référent » à chaque ouverture, 19/12).
  if (ouvrir) { try { const q = location.search.slice(1).split("&").filter(x => x && !/^ouvrir(=|$)/.test(x)).join("&"); history.replaceState(history.state, "", location.pathname + (q ? "?" + q : "") + location.hash); } catch {} }

  // Apparence de la commune
  const p = conf.portail || {}, nom = (conf.commune && conf.commune.nom) || "";
  if (couleur(p.couleur)) document.documentElement.style.setProperty("--brand", p.couleur);
  if (couleur(p.couleur_cadre)) document.documentElement.style.setProperty("--cadre", p.couleur_cadre);
  couleursCommune(conf);
  const titre = p.titre || nomMairie(nom);
  document.title = titre; $("#titre").textContent = titre;
  if (p.accroche) $("#accroche").textContent = p.accroche;
  const logo = conf.commune && conf.commune.logo;
  if (logo && /^(https:\/\/|\.\/|[\w-]+\.(png|jpe?g|svg|webp)$)/i.test(logo)) { const im = $("#logo"); im.src = logo; im.alt = "Logo " + nomMairie(nom); im.hidden = false; }
  $("#demo").hidden = !demo;
  installation.brancher($("#bandeau-installer"), $("#pied-installer"));
  compte.brancher(document.querySelector(".tete"));   // 21/12 : 👤 Mon compte et ⚙️ Paramètres en haut à droite
  // Version du code chargé (écrite à la diffusion) dans le pied de page ; si le serveur en a une plus récente,
  // bandeau « Nouvelle version » : un appui vide la copie gardée sur l'appareil et recharge (15/12, sixtine).
  if (/^[\w.-]{1,40}$/.test(VERSION) && VERSION !== "__" + "VERSION__") $(".pied").firstChild.textContent += " · version " + VERSION.replace(/^pilote-/, "");
  surveillerVersion();

  // Alertes de la commune (alertes.json, lu sur la rubrique « Alerte » du site par n8n) : bandeau en tête, relu au retour dans l'appli.
  alertes.suivre($("#alertes"), conf, demo);

  // Tuiles habitants. Site de la mairie : « Web » + son adresse (ex. « Web mairie-albon.fr », demande de sixtine).
  const titreTuile = t => {
    if (t.id === "site") { try { return "Web<br>" + esc(new URL(conf.habitants.site).hostname.replace(/^www\./, "")); } catch {} }
    return esc(t.titre);
  };
  // Actualités de la commune (nouvelles.json, écrit par n8n) : bandeau des 3 derniers titres + tuile « Actualités ».
  const actus = await nouvelles.lire(conf, demo), avenir = await nouvelles.lireAvenir(conf, demo);
  const voirActus = onglet => nouvelles.ouvrirListe(actus, conf.nouvelles && conf.nouvelles.page || (conf.habitants && conf.habitants.site), avenir, onglet);
  const lienTuile = t => t.id === "actualites" ? "#actualites" : t.id === "signaler" ? "#signaler" : conf.habitants[t.id];
  $("#tuiles").innerHTML = habitantsVisibles(conf, actus.length + avenir.length).map(t =>
    `<a class="tuile${t.accent ? " accent" : ""}${t.id === "signaler" ? " signaler" : ""}" data-id="${t.id}" href="${esc(lienTuile(t))}"${/^https:/.test(lienTuile(t)) ? ' target="_blank" rel="noopener"' : ""}>`
    + `<span class="pastille">${ICONES[t.icone]}</span><span class="tuile-txt">${titreTuile(t)}${t.sous ? `<small>${esc(t.sous)}</small>` : ""}</span></a>`).join("");
  brancherSignaler(conf, ouvrir);
  if (!demo) siteSecours.suivre(conf);   // site en panne : ses liens ouvrent la page de secours
  meteoMini.afficher(conf, demo);
  import("./salles-habitant.js").then(m => m.brancher(conf, demo)).catch(() => {});
  const ta = document.querySelector('#tuiles a[data-id="actualites"]');
  nouvelles.miniTuile(ta, actus);
  if (ta) ta.onclick = e => { e.preventDefault(); nouvelles.marquerVu(actus); voirActus(); };
  // Pas de bandeau « Dernières nouvelles » en tête (décision de sixtine du 13/12) : seulement la tuile Actualités, qui ouvre la liste.
  nouvelles.afficher($("#nouvelles"), [], voirActus);
  if ((ouvrir === "actualites" || ouvrir === "avenir") && actus.length + avenir.length) voirActus(ouvrir);

  // Poser une question : chatbot de la mairie dans le portail (si réglé), sinon le lien de la tuile.
  const tq = document.querySelector('#tuiles a[data-id="question"]');
  // Chatbot clé en main : pastille 🔔 et bandeau quand la mairie a répondu à une question transmise (pas d'e-mail).
  const vuChat = n => {
    if (tq) tq.classList.toggle("notif", n > 0);
    let ban = document.getElementById("chat-notif");
    if (!n) { if (ban) ban.remove(); return; }
    if (!ban) { ban = document.createElement("button"); ban.type = "button"; ban.id = "chat-notif"; ban.className = "sg-notif"; (document.getElementById("rubrique-habitants") || tq).before(ban); ban.onclick = () => chat.ouvrir(conf, vuChat); }
    ban.innerHTML = `<span class="sg-notif-cloche" aria-hidden="true">🔔</span><span><b>La mairie a répondu à votre question</b><small>Toucher pour lire la réponse</small></span>`;
  };
  // Tuile vivante (16/12, sixtine : « toujours moche ») : une question d'exemple qui change toutes les 3,5 s + « Demander ».
  if (tq) {
    const EX = ["Horaires de la mairie ?", "Quand passe le ramassage ?", "Comment louer une salle ?", "Carte d'identité, comment faire ?", "Qui contacter pour la voirie ?"];
    tq.classList.add("tuile-chat");
    const l = document.createElement("small"); l.className = "ch-ligne";
    l.innerHTML = `<span class="ch-ex">« ${EX[0]} »</span><b>Demander ›</b>`;
    tq.querySelector(".tuile-txt").appendChild(l);
    let i = 0; const ex = l.querySelector(".ch-ex");
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) setInterval(() => { if (document.hidden) return; ex.classList.add("sort"); setTimeout(() => { i = (i + 1) % EX.length; ex.textContent = "« " + EX[i] + " »"; ex.classList.remove("sort"); }, 350); }, 3500);
  }
  if (tq && chat.actif(conf)) { tq.removeAttribute("target"); tq.onclick = e => { e.preventDefault(); chat.ouvrir(conf, vuChat); }; }
  if (ouvrir === "question" && chat.actif(conf)) chat.ouvrir(conf, vuChat);
  else if (tq) chat.verifier(conf, vuChat);

  // Suivre la mairie : Facebook, Instagram, PanneauPocket de la commune (masqué si aucun lien).
  const reseaux = !moduleActif(conf, "suivre") ? [] : SUIVRE.filter(r => conf.suivre && /^https:\/\//.test(conf.suivre[r.id] || ""));
  const sv = $("#suivre");
  if (reseaux.length) {
    sv.hidden = false;
    sv.innerHTML = `<h2 class="carte-titre">Suivre la mairie</h2><div class="suivre-liens">`
      + reseaux.map(r => `<a class="suivre-lien ${r.id}" href="${esc(conf.suivre[r.id])}" target="_blank" rel="noopener"><span class="rond">${ICONES[r.id]}</span>${esc(r.titre)}</a>`).join("") + `</div>`;
  }

  // Espace équipe
  
  equipe.codeAdresse();
  equipe.brancherPorte($("#porte"), $("#outils"));
  equipe.afficher($("#outils"), $("#porte"));

  // Faire connaître l'appli
  $("#btn-qr .ico").innerHTML = ICONES.qr;
  $("#btn-qr").onclick = () => import("./partage.js").then(m => m.ouvrir(conf));
  $("#partage [data-fermer]").onclick = () => { $("#partage").hidden = true; };

  if ("serviceWorker" in navigator && !demo) navigator.serviceWorker.register("sw.js").catch(() => {});
}

/* Signaler un problème : la tuile ouvre l'appareil photo ; « Mes signalements » sous les tuiles quand ce téléphone en a envoyé.
 * ?ouvrir=signaler (raccourci) : fenêtre avec un bouton photo (le navigateur exige un appui pour ouvrir l'appareil photo).
 * ?ouvrir=suivi : Mes signalements (lien des e-mails envoyés aux habitants). */
const VERSION = "pilote-172066c";
function surveillerVersion() {
  if (!/^[\w.-]{1,40}$/.test(VERSION) || VERSION === "__" + "VERSION__") return;   // démo / poste de dév
  const voir = () => fetch("version.json?v=" + Date.now(), { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(v => {
    if (!v || !/^[\w.-]{1,40}$/.test(v.version || "") || v.version === VERSION || document.getElementById("maj")) return;
    const b = document.createElement("button"); b.type = "button"; b.id = "maj"; b.className = "bandeau-maj";
    b.innerHTML = "<b>Nouvelle version de l'appli</b><span>Toucher ici pour mettre à jour</span>";
    b.onclick = async () => {
      b.disabled = true; b.querySelector("span").textContent = "Mise à jour…";
      try { const r = await navigator.serviceWorker?.getRegistration(); if (r) await r.update(); } catch {}
      try { await Promise.all((await caches.keys()).map(k => caches.delete(k))); } catch {}
      location.reload();
    };
    document.body.prepend(b);
  }).catch(() => {});
  setTimeout(voir, 2500);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") voir(); });
}

function brancherSignaler(conf, ouvrir) {
  const t = document.querySelector('#tuiles a[data-id="signaler"]');
  if (!t) { if (ouvrir === "referent") signaler.devenirReferent(conf); return; }
  t.onclick = e => { e.preventDefault(); signaler.photo(conf, mes); };
  const mes = () => {
    let b = document.getElementById("mes-sig"); const n = signaler.mesSignalements(conf).length, br = signaler.brouillon();
    const nn = signaler.nbNotifs(conf);   // 🔔 : la mairie a avancé, ou a répondu à la demande de référent
    t.classList.toggle("notif", nn > 0);
    if (!n && !br && !nn) { if (b) b.remove(); const bn = document.getElementById("sg-notif"); if (bn) bn.remove(); return; }
    if (!b) { b = document.createElement("button"); b.type = "button"; b.id = "mes-sig"; b.className = "mes-sig"; t.after(b); }
    b.onclick = () => signaler.brouillon() ? signaler.photo(conf, mes) : signaler.notifReferent(conf) === "referent" ? allerReferent() : signaler.ouvrirMes(conf, mes);
    b.textContent = br ? "📷 Une photo attend d'être envoyée" : "Mes signalements (" + n + ")";
    if (nn && !br) { const c = document.createElement("span"); c.className = "sg-cloche"; c.textContent = "🔔 " + nn; b.append(" ", c); }
    // Bandeau bien visible en haut de l'écran (15/12, sixtine : « notification pas assez visible »).
    let ban = document.getElementById("sg-notif");
    if (!nn) { if (ban) ban.remove(); }
    else {
      if (!ban) { ban = document.createElement("button"); ban.type = "button"; ban.id = "sg-notif"; ban.className = "sg-notif"; (document.getElementById("rubrique-habitants") || t).before(ban); ban.onclick = () => {
        // « Vous êtes référent ! » : on va droit aux nouveaux outils (sixtine) ; sinon, Mes signalements.
        if (signaler.notifReferent(conf) === "referent") allerReferent(); else signaler.ouvrirMes(conf, mes);
      }; }
      const nr = signaler.notifReferent(conf), autres = nn - (nr ? 1 : 0);
      ban.innerHTML = `<span class="sg-notif-cloche" aria-hidden="true">🔔</span><span><b>${nr === "referent" ? "Vous êtes référent !" : nr === "refus" ? "La mairie a répondu à votre demande" : "Du nouveau sur vos signalements"}</b>`
        + `<small>${nr && autres > 0 ? "Et " + autres + " signalement" + (autres > 1 ? "s ont" : " a") + " bougé · " : !nr ? nn + " signalement" + (nn > 1 ? "s ont" : " a") + " bougé · " : ""}Toucher pour voir</small></span>`;
    }
  };
  // Toute porte d'entrée de la nouvelle « Vous êtes référent ! » mène aux nouveaux outils (sixtine, 16/12).
  function allerReferent() {
    const change = signaler.acquitterReferent(conf); mes();
    const o = document.getElementById("outils");
    const aller = () => { o.scrollIntoView({ behavior: "smooth", block: "start" }); o.classList.add("outils-eclair"); setTimeout(() => o.classList.remove("outils-eclair"), 2000); };
    equipe.afficher(o, document.getElementById("porte")).then(aller);
  }
  addEventListener("pav-aller-referent", allerReferent);
  // Nouveau référent (accès direct, 19/12) : « Mes outils » s'affiche et SON bouton est montré du doigt.
  addEventListener("pav-montrer-bouton-ref", () => {
    const o = document.getElementById("outils");
    equipe.afficher(o, document.getElementById("porte")).then(() => {
      const b = o.querySelector('[data-outil="collecte"]') || o.querySelector("[data-quartier]") || o;
      b.scrollIntoView({ behavior: "smooth", block: "center" });
      document.querySelectorAll(".montre-bulle, .pav-astuce").forEach(x => x.remove());
      b.classList.add("montre-moi");
      const bulle = document.createElement("div"); bulle.className = "montre-bulle"; bulle.setAttribute("role", "status");
      bulle.innerHTML = "<b>👆 C'est votre bouton !</b> Touchez-le quand vous passez devant un point de tri : la photo met à jour la météo des poubelles.";
      (b.closest(".grille-outils") || b).after(bulle);
      const fini = () => { b.classList.remove("montre-moi"); bulle.remove(); removeEventListener("pointerdown", fini, true); };
      setTimeout(() => addEventListener("pointerdown", fini, true), 800); setTimeout(fini, 15000);
    });
  });
  mes();
  const verifier = () => signaler.verifier(conf).then(mes).catch(() => {});
  verifier();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") verifier(); });
  // 🔔 sans attendre (19/12, sixtine) : toutes les 30 s tant que l'appli est à l'écran (seulement s'il reste un signalement en cours),
  // et aussitôt après un changement fait sur ce téléphone.
  setInterval(() => { if (!document.hidden) verifier(); }, 30000);
  addEventListener("pav-signalements", () => setTimeout(verifier, 500));
  // Accès de référent arrivé tout seul : « Mes outils » s'ouvre sans rechargement.
  addEventListener("pav-code", () => equipe.afficher(document.getElementById("outils"), document.getElementById("porte")));
  signaler.preparer(conf).then(mes).catch(() => {});
  signaler.vider(conf).then(mes).catch(() => {});
  addEventListener("online", () => signaler.vider(conf).then(mes).catch(() => {}));
  if (ouvrir === "suivi") signaler.ouvrirMes(conf, mes);
  if (ouvrir === "signaler") signaler.depart(conf);
  if (ouvrir === "referent") signaler.devenirReferent(conf);
}

demarrer();
