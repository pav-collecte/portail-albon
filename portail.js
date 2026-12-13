/* Portail unique de la commune : une seule icône pour les habitants, les élus et l'équipe.
 * Accueil (pour tous) : Dernières nouvelles + tuiles habitants + Espace équipe + Faire connaître l'appli.
 * Après le code : le même accueil + « Mes outils » (equipe.js).
 * Les applis existantes (Collecte, Agenda, Salles) ne changent pas : les tuiles les ouvrent. */
import { ICONES, habitantsVisibles, lienSur, SUIVRE, moduleActif } from "./tuiles.js";
import * as serveur from "./serveur.js";
import * as nouvelles from "./nouvelles.js";
import * as alertes from "./alertes.js";
import * as equipe from "./equipe.js";
import * as chat from "./chat.js";
import * as installation from "./install.js";

const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const $ = s => document.querySelector(s);
const nomMairie = nom => nom ? "Mairie " + (/^[aeiouyhéèêâîô]/i.test(nom) ? "d'" : "de ") + nom : "Mairie";
const couleur = c => /^#[0-9a-f]{6}$/i.test(c || "") ? c : "";

async function demarrer() {
  let conf = {};
  try { conf = await fetch("config.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : {}); } catch { conf = {}; }
  const demo = /demo/i.test(location.search + location.hash) || conf.demo === true || !(conf.portail && conf.portail.endpoint);
  serveur.regler(conf, demo);
  equipe.regler(conf);

  // Raccourci d'appui long (manifest « shortcuts ») : ./?ouvrir=<tuile> → la page de la tuile.
  // « question » avec un chatbot réglé : la fenêtre du chatbot s'ouvre dans le portail (plus bas).
  const ouvrir = new URLSearchParams(location.search).get("ouvrir");
  if (ouvrir && !(ouvrir === "question" && chat.actif(conf)) && conf.habitants && lienSur(conf.habitants[ouvrir])) { location.replace(conf.habitants[ouvrir]); return; }

  // Apparence de la commune
  const p = conf.portail || {}, nom = (conf.commune && conf.commune.nom) || "";
  if (couleur(p.couleur)) document.documentElement.style.setProperty("--brand", p.couleur);
  if (couleur(p.couleur_cadre)) document.documentElement.style.setProperty("--cadre", p.couleur_cadre);
  const titre = p.titre || nomMairie(nom);
  document.title = titre; $("#titre").textContent = titre;
  if (p.accroche) $("#accroche").textContent = p.accroche;
  const logo = conf.commune && conf.commune.logo;
  if (logo && /^(https:\/\/|\.\/|[\w-]+\.(png|jpe?g|svg|webp)$)/i.test(logo)) { const im = $("#logo"); im.src = logo; im.alt = "Logo " + nomMairie(nom); im.hidden = false; }
  $("#demo").hidden = !demo;
  installation.brancher($("#bandeau-installer"), $("#pied-installer"));
  fetch("version.json", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(v => { const n = v && /^[\w.-]{1,40}$/.test(v.version || "") ? v.version.replace(/^pilote-/, "") : ""; if (n) $(".pied").firstChild.textContent += " · version " + n; }).catch(() => {});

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
  const lienTuile = t => t.id === "actualites" ? "#actualites" : conf.habitants[t.id];
  $("#tuiles").innerHTML = habitantsVisibles(conf, actus.length + avenir.length).map(t =>
    `<a class="tuile${t.accent ? " accent" : ""}" data-id="${t.id}" href="${esc(lienTuile(t))}"${/^https:/.test(lienTuile(t)) ? ' target="_blank" rel="noopener"' : ""}>`
    + `<span class="pastille">${ICONES[t.icone]}</span><span class="tuile-txt">${titreTuile(t)}</span></a>`).join("");
  const ta = document.querySelector('#tuiles a[data-id="actualites"]');
  if (ta) ta.onclick = e => { e.preventDefault(); voirActus(); };
  // Pas de bandeau « Dernières nouvelles » en tête (décision de sixtine du 13/12) : seulement la tuile Actualités, qui ouvre la liste.
  nouvelles.afficher($("#nouvelles"), [], voirActus);
  if ((ouvrir === "actualites" || ouvrir === "avenir") && actus.length + avenir.length) voirActus(ouvrir);

  // Poser une question : chatbot de la mairie dans le portail (si réglé), sinon le lien de la tuile.
  const tq = document.querySelector('#tuiles a[data-id="question"]');
  if (tq && chat.actif(conf)) { tq.removeAttribute("target"); tq.onclick = e => { e.preventDefault(); chat.ouvrir(conf); }; }
  if (ouvrir === "question" && chat.actif(conf)) chat.ouvrir(conf);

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

demarrer();
