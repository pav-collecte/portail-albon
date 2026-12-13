/* Catalogue des tuiles du portail : le même pour toutes les communes.
 * La commune choisit seulement lesquelles sont visibles, par leurs liens dans config.json
 * (habitants.<id> et outils.<id>, écrits par n8n depuis la console). Une tuile sans lien n'apparaît pas.
 * Ajouter un module plus tard (Alertes, Actualités, Signaler un problème) = une entrée ici + un réglage console. */

const I = d => `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

export const ICONES = {
  salles: I('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4"/>'),
  meteo: I('<circle cx="9" cy="9" r="3.5"/><path d="M9 2v1.5M2 9h1.5M4 4l1 1M14 4l-1 1"/><path d="M10 20h8a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.6 1.5A3 3 0 0 0 10 20z"/>'),
  question: I('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>'),
  site: I('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  collecte: I('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>'),
  agenda: I('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M7 13.5h.01M12 13.5h.01M17 13.5h.01M7 17.5h.01M12 17.5h.01" stroke-width="2.6"/>'),
  gestion: I('<path d="M3 9l9-5 9 5M4 9h16M5 20h14M3 21h18M6 11v7M10 11v7M14 11v7M18 11v7"/>'),
  cadenas: I('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  qr: I('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v1M14 20h1M18 18h3v3"/>'),
  fleche: I('<path d="M9 6l6 6-6 6"/>'),
};

/* Côté habitants : visibles par tous, dans cet ordre. « accent » = tuile mise en avant (couleur du pourtour). */
export const HABITANTS = [
  { id: "salles", titre: "Réserver une salle", icone: "salles", accent: true },
  { id: "meteo", titre: "Météo des points de tri", icone: "meteo" },
  { id: "question", titre: "Poser une question à la mairie", icone: "question" },
  { id: "site", titre: "Site de la mairie", icone: "site" },
];

/* « Mes outils » : visibles après le code, si la commune a l'appli (outils.<id>) ET si la personne y a droit
 * (réponse du serveur, d'après l'onglet Agents). Le code est transmis à l'appli après « # » (#code=…),
 * comme le font déjà les liens d'accès : il n'est jamais envoyé au serveur qui héberge les pages. */
export const OUTILS = [
  { id: "collecte", titre: "Tournée Collecte", icone: "collecte" },
  { id: "agenda", titre: "Agenda de l'équipe", icone: "agenda" },
  { id: "salles", titre: "Gestion des salles", icone: "gestion" },
];

/* Tuiles habitants visibles pour cette commune (« question » : aussi avec un chatbot réglé, voir chat.js). */
export const habitantsVisibles = conf => HABITANTS.filter(t => lienSur(conf && conf.habitants && conf.habitants[t.id]) || (t.id === "question" && /^https:\/\//.test((conf && conf.chatbot && conf.chatbot.endpoint) || "")));
/* Outils visibles pour cette personne. */
export const outilsVisibles = (conf, droits) => OUTILS.filter(t => lienSur(conf && conf.outils && conf.outils[t.id]) && (droits || []).includes(t.id));

/* Seuls les liens https:// (ou relatifs à la page) sont acceptés. */
export function lienSur(u) { return typeof u === "string" && (/^https:\/\//.test(u) || /^\.\//.test(u)); }
