/* Catalogue des tuiles du portail : le même pour toutes les communes.
 * La commune choisit seulement lesquelles sont visibles, par leurs liens dans config.json
 * (habitants.<id> et outils.<id>, écrits par n8n depuis la console). Une tuile sans lien n'apparaît pas.
 * Ajouter un module plus tard (Alertes, Actualités, Signaler un problème) = une entrée ici + un réglage console. */

const I = d => `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

export const ICONES = {
  salles: I('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4"/>'),
  /* Météo des points de tri : le conteneur de tri (comme « Tournée Collecte ») avec un petit soleil. */
  /* Météo : même couvercle animé que le conteneur de « Mes outils » (demande de sixtine du 16/12). */
  meteo: I('<g transform="translate(-1.5 3) scale(.8)"><g class="couvercle"><path d="M3.5 7.2h17v2.3h-17z"/><path d="M10 5.6h4"/></g><path d="M5 9.5h14l-1.3 10h-11.4z"/><path d="M9 13h6"/><circle cx="8" cy="21" r="1.2"/><circle cx="16" cy="21" r="1.2"/></g><g stroke="#E8B000"><circle cx="18" cy="6" r="3" fill="#E8B000" stroke="none"/><path d="M18 .8v1.2M23.2 6H22M12.8 6H14M21.7 2.3l-.8.8M14.3 2.3l.8.8M21.7 9.7l-.8-.8" stroke-width="1.7"/></g>'),
  /* Chatbot : bulle de dialogue dont les 3 points « écrivent » (animation CSS « chat-points » dans index.html, 16/12). */
  question: I('<path d="M4 5h16v11H9l-5 4z"/><circle class="cp cp1" cx="8.5" cy="10.5" r="1.3" fill="currentColor" stroke="none"/><circle class="cp cp2" cx="12" cy="10.5" r="1.3" fill="currentColor" stroke="none"/><circle class="cp cp3" cx="15.5" cy="10.5" r="1.3" fill="currentColor" stroke="none"/>'),
  site: I('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  /* Conteneur de tri : le couvercle s'ouvre et se referme doucement (animation CSS « couvercle » dans index.html). */
  collecte: I('<g class="couvercle"><path d="M3.5 7.2h17v2.3h-17z"/><path d="M10 5.6h4"/></g><path d="M5 9.5h14l-1.3 10h-11.4z"/><path d="M9 13h6"/><circle cx="8" cy="21" r="1.2"/><circle cx="16" cy="21" r="1.2"/>'),
  /* Agenda en couleurs (ne prend pas la couleur du texte). */
  agenda: `<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="16.5" rx="2.5" fill="#fff"/><path d="M3 7a2.5 2.5 0 0 1 2.5-2.5h13A2.5 2.5 0 0 1 21 7v3H3z" fill="#E5484D"/><rect x="7" y="2.5" width="2" height="4.2" rx="1" fill="#F4F1EA"/><rect x="15" y="2.5" width="2" height="4.2" rx="1" fill="#F4F1EA"/><circle cx="7.5" cy="13.6" r="1.4" fill="#2E9E5B"/><circle cx="12" cy="13.6" r="1.4" fill="#E8B000"/><circle cx="16.5" cy="13.6" r="1.4" fill="#2F80ED"/><circle cx="7.5" cy="17.6" r="1.4" fill="#9B51E0"/><circle cx="12" cy="17.6" r="1.4" fill="#F2994A"/><rect x="14.6" y="15.7" width="3.8" height="3.8" rx="1" fill="#E5484D"/></svg>`,
  /* Salle Mendès-France d'Albon : grand toit en pente qui avance, façade vitrée. */
  gestion: I('<path d="M1.5 12.5L16.5 5l6 4"/><path d="M4 11.3V20M21 8.3V20M1.5 20h21"/><path d="M10 8.3V20M14 7.2V20M18 6.5V20M10 13.5h11"/>'),
  /* Gérer l'équipe (18/12) : deux personnes. */
  equipe: I('<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.4 3-5 6-5s5.4 1.6 6 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.2c2.6-.3 4.6 1.2 5.2 4.3"/>'),
  cadenas: I('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  actualites: I('<path d="M4 5h13v14a1.5 1.5 0 0 0 1.5 1.5H6A2 2 0 0 1 4 18.5z"/><path d="M17 9h3v9.5a2 2 0 0 1-2 2"/><path d="M7 9h7M7 12.5h7M7 16h4"/>'),
  facebook: `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.9v3h2.6V21z"/></svg>`,
  instagram: I('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6" fill="currentColor"/>'),
  panneaupocket: I('<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10 18.5h4"/><path d="M9 7.5h6M9 10.5h6M9 13.5h4"/>'),
  qr: I('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v1M14 20h1M18 18h3v3"/>'),
  /* Poubelles / tri (15/12, pour renommer la tuile « Météo des points de tri » dans la console) : bac à roulettes, et flèches du recyclage. */
  poubelle: I('<path d="M4 6.5h16"/><path d="M9.5 6.5V4.5h5v2"/><path d="M5.5 6.5l1.3 13h10.4l1.3-13"/><path d="M10 10.5v6M14 10.5v6"/><circle cx="8" cy="21.3" r="1.1"/><circle cx="16" cy="21.3" r="1.1"/>'),
  tri: I('<path d="M7.5 10.5L10.3 5.6a2 2 0 0 1 3.4 0l1.4 2.4"/><path d="M13.3 8.3l1.8-.3.4-1.9"/><path d="M17.8 11.6l2.6 4.6a2 2 0 0 1-1.7 3H16"/><path d="M17.5 17.4l-1.5 1.8 1.5 1.6"/><path d="M10.5 19.2H5.3a2 2 0 0 1-1.7-3l1.4-2.4"/><path d="M3.4 14.6l1.6-.8 1.6 1.2"/>'),
  signaler: I('<path d="M3 8h3l2-3h8l2 3h3v11H3z"/><circle cx="12" cy="13" r="4"/>'),
  fleche: I('<path d="M9 6l6 6-6 6"/>'),
  /* Mes mails (16/12) : enveloppe. */
  mails: I('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/>'),
};

/* Côté habitants : visibles par tous, dans cet ordre. « accent » = tuile mise en avant (couleur du pourtour). */
export const HABITANTS = [
  /* Signaler un problème (14/12) : grande tuile en tête, ouvre l'appareil photo (signaler.js) ; module « signalements » de la console. */
  { id: "signaler", titre: "Signaler un problème", icone: "signaler", sous: "Une photo suffit" },
  { id: "salles", titre: "Réserver une salle communale", icone: "salles", accent: true },
  { id: "actualites", titre: "Actualités", icone: "actualites" },
  { id: "meteo", titre: "Météo des poubelles", icone: "meteo" },
  { id: "question", titre: "Chatbot mairie", icone: "question" },
  { id: "site", titre: "Site de la mairie", icone: "site" },
];

/* « Mes outils » : visibles après le code, si la commune a l'appli (outils.<id>) ET si la personne y a droit
 * (réponse du serveur, d'après l'onglet Agents). Le code est transmis à l'appli après « # » (#code=…),
 * comme le font déjà les liens d'accès : il n'est jamais envoyé au serveur qui héberge les pages. */
export const OUTILS = [
  { id: "collecte", titre: "Prendre photo poubelles", icone: "collecte" },
  { id: "agenda", titre: "Agenda de l'équipe", icone: "agenda" },
  { id: "salles", titre: "Gestion des salles", icone: "gestion" },
];

/* Tuiles habitants visibles pour cette commune (« question » : aussi avec un chatbot réglé, voir chat.js). */
/* « actualites » : seulement si la commune a une source d'actualités et des articles (nbActus). */
/* Modules de la commune (config.json → modules, réglés dans la console) : absent = tous ; sinon seuls ceux de la liste. */
export const moduleActif = (conf, id) => !(conf && Array.isArray(conf.modules)) || conf.modules.includes(id);
const MODULE = { signaler: "signalements" };
/* Nom et icône d'une tuile habitants réglables par commune (console → Appli mairie ; config.json → tuiles.<id> { titre, icone }),
 * ex. « Météo des points de tri » → « Poubelles » (demande de sixtine du 15/12). */
const renommer = conf => t => { const o = conf && conf.tuiles && conf.tuiles[t.id]; if (!o || typeof o !== "object") return t;
  return Object.assign({}, t, typeof o.titre === "string" && o.titre.trim() ? { titre: o.titre.trim().slice(0, 40) } : {}, o.icone && ICONES[o.icone] ? { icone: o.icone } : {}); };
export const habitantsVisibles = (conf, nbActus) => HABITANTS.map(renommer(conf)).filter(t => moduleActif(conf, MODULE[t.id] || t.id)).filter(t => t.id === "signaler" ? !!(conf && conf.signalements && (lienSur(conf.signalements.endpoint) || conf.signalements.demo === true))
  : t.id === "actualites" ? !!(conf && conf.nouvelles && conf.nouvelles.actif && nbActus)
  : lienSur(conf && conf.habitants && conf.habitants[t.id]) || (t.id === "question" && /^https:\/\//.test((conf && conf.chatbot && conf.chatbot.endpoint) || "")));

/* « Suivre la mairie » : réseaux de la commune (config.json → suivre.<id>), masqués si vides. */
export const SUIVRE = [
  { id: "facebook", titre: "Facebook" },
  { id: "instagram", titre: "Instagram" },
  { id: "panneaupocket", titre: "PanneauPocket" },
];
/* Outils visibles pour cette personne. */
export const outilsVisibles = (conf, droits) => OUTILS.filter(t => lienSur(conf && conf.outils && conf.outils[t.id]) && (droits || []).includes(t.id));

/* « Mes mails » (16/12, demande de sixtine : plus besoin de configurer Gmail / Outlook sur chaque téléphone) :
 * ouvre la boîte mairie de la personne, son adresse déjà remplie quand la messagerie le permet. Le portail ne voit
 * ni mot de passe ni message. config.json → mails { hebergeur: google | microsoft | ovh | autre, webmail } (console,
 * onglet Appli mairie) ; « {email} » dans l'adresse du webmail = adresse de la personne. */
export function lienMails(m, email) {
  if (!m || typeof m !== "object") return "";
  // Sans adresse valide (code administrateur commun, pas d'e-mail dans l'onglet Agents) : webmail sans pré-remplissage.
  const ok = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(email || ""), e = ok ? encodeURIComponent(email) : "";
  const w = typeof m.webmail === "string" && /^https:\/\//.test(m.webmail) ? m.webmail : "";
  if (w) return w.split("{email}").join(e);
  if (m.hebergeur === "google") return "https://mail.google.com/mail/" + (e ? "u/?authuser=" + e : "");
  if (m.hebergeur === "microsoft") return "https://outlook.office.com/mail/" + (e ? "?login_hint=" + e : "");
  if (m.hebergeur === "ovh") return "https://mail.ovh.net/";
  return "";
}

/* Seuls les liens https:// (ou relatifs à la page) sont acceptés. */
export function lienSur(u) { return typeof u === "string" && (/^https:\/\//.test(u) || /^\.\//.test(u)); }
