/* Dessins des catégories de « Signaler un problème » (15/12, demande de sixtine : « une poubelle sale qui dégueule »).
 * Choisis par mots-clés dans l'identifiant ou le nom de la catégorie (réglée par commune dans la console) :
 * une catégorie inconnue garde un simple point d'interrogation. Petits SVG en couleurs, sans fichier à charger. */
const S = (d, t) => `<svg class="sg-dessin" aria-hidden="true" viewBox="0 0 48 48" width="44" height="44">${t ? `<title>${t}</title>` : ""}${d}</svg>`;

const DESSINS = [
  // Stationnement gênant : voiture garée sur le trottoir, panneau d'interdiction.
  [/stationnement|parking|v[ée]hicule|voiture|ventouse/i, S(`
    <circle cx="38" cy="11" r="7.5" fill="#fff" stroke="#c0392b" stroke-width="2.4"/><text x="38" y="15" text-anchor="middle" font-size="11" font-weight="700" fill="#1d4f80" font-family="Arial">P</text><path d="M32.8 5.8l10.4 10.4" stroke="#c0392b" stroke-width="2.4"/>
    <path d="M2 40h44" stroke="#9aa0a8" stroke-width="3"/><path d="M2 36h20" stroke="#c9c2b2" stroke-width="5"/>
    <path d="M7 34l3-7c.6-1.4 1.8-2 3.2-2h11.6c1.4 0 2.6.6 3.2 2l3 7v4H7z" fill="#E8792B" stroke="#8a3d0c" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M12 27.5h14l2 5H10z" fill="#bfe0f5"/><circle cx="12.5" cy="38.5" r="3" fill="#2b2b2b"/><circle cx="26.5" cy="38.5" r="3" fill="#2b2b2b"/>`, "Stationnement gênant")],
  // Animal errant, blessé ou mort ; déjections.
  [/animal|chien|chat|d[ée]jection|crotte|nuisible|\brats?\b/i, S(`
    <ellipse cx="24" cy="31" rx="9" ry="8" fill="#7a5a2a"/><ellipse cx="13" cy="20" rx="4" ry="5" fill="#7a5a2a"/><ellipse cx="21" cy="14" rx="4" ry="5" fill="#7a5a2a"/><ellipse cx="29" cy="14" rx="4" ry="5" fill="#7a5a2a"/><ellipse cx="36" cy="20" rx="4" ry="5" fill="#7a5a2a"/>`, "Animal")],
  // Bruit, nuisance sonore.
  [/bruit|nuisance|sonore|tapage/i, S(`
    <path d="M8 19h8l10-8v26l-10-8H8z" fill="#3b4652" stroke="#1f2a33" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M31 17c3 3 3 11 0 14M35 13c5 5 5 17 0 22M39 9c7 7 7 23 0 30" fill="none" stroke="#c0392b" stroke-width="2.2" stroke-linecap="round"/>`, "Bruit")],
  // Neige, verglas.
  [/neige|verglas|gel|d[ée]neigement/i, S(`
    <path d="M24 5v38M7.5 14.5l33 19M7.5 33.5l33-19" stroke="#3b82c4" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M19 8l5 4 5-4M19 40l5-4 5 4M8.5 21l6-1-2-6M39.5 27l-6 1 2 6M8.5 27l6 1-2 6M39.5 21l-6-1 2-6" fill="none" stroke="#3b82c4" stroke-width="2" stroke-linecap="round"/>`, "Neige")],
  // Signalisation : panneau tordu ou feu en panne.
  [/signalisation|feu|marquage|passage pi[ée]ton/i, S(`
    <path d="M24 44V22" stroke="#6b6b6b" stroke-width="2.6" stroke-linecap="round"/><path d="M22 44h4" stroke="#6b6b6b" stroke-width="3"/>
    <path d="M24 4 L40 22 L8 22 Z" transform="rotate(14 24 16)" fill="#fff" stroke="#c0392b" stroke-width="3" stroke-linejoin="round"/>
    <path d="M24 11v6M24 19.5v.5" transform="rotate(14 24 16)" stroke="#1f2a33" stroke-width="2.4" stroke-linecap="round"/>`, "Signalisation")],
  // Point de tri : conteneur vert qui déborde, couvercle soulevé, sacs et canette par terre, mouches et odeur.
  [/tri|poubel|conteneur|verre|emballage|ordure|bac/i, S(`
    <path d="M9 11c1.5-2 3-2 4.5 0M14 8c1.5-2 3-2 4.5 0" fill="none" stroke="#8a9a3c" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="35" cy="7" r="1.2" fill="#333"/><path d="M33.6 6.2l-1.4-1M36.4 6.2l1.4-1" stroke="#333" stroke-width=".8"/>
    <circle cx="40" cy="12" r="1.1" fill="#333"/><path d="M38.8 11.3l-1.2-.9M41.2 11.3l1.2-.9" stroke="#333" stroke-width=".8"/>
    <path d="M12 21 L36 21 L33.5 42 L14.5 42 Z" fill="#2E7D4F" stroke="#1F3A2E" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M18 26v12M24 26v12M30 26v12" stroke="#1F5A38" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M13 17.5c3-3.5 6-4.5 9-3 1-3 5-4 7.5-1.5 3-1 6 .5 6.5 3.5l.5 4.5H12z" fill="#5b5b5b" stroke="#333" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M20 14.5l2 2M27 13l-1.5 2.5" stroke="#E8B000" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M10.5 19.5 L37.5 14 L38 16.5 L11 22 Z" fill="#3a9963" stroke="#1F3A2E" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M30 20c2.5 3 2 6 .5 8" fill="none" stroke="#7a5a2a" stroke-width="2" stroke-linecap="round"/>
    <ellipse cx="7.5" cy="41" rx="5" ry="3.6" fill="#4a4a4a" stroke="#222" stroke-width="1.1"/><path d="M7.5 37.4l-1-2.2M7.5 37.4l1.2-2" stroke="#222" stroke-width="1.1"/>
    <rect x="37" y="38.5" width="8" height="4.2" rx="1.6" transform="rotate(-18 41 40.6)" fill="#c0392b" stroke="#7a1f16" stroke-width="1"/>
    <path d="M14 44h21" stroke="#9a8a6a" stroke-width="1.4" stroke-linecap="round"/>`, "Poubelle qui déborde")],
  // Dépôt sauvage : tas de sacs et un carton par terre.
  [/d[ée]p[oô]t|encombrant|d[ée]chet|sauvage|gravat/i, S(`
    <path d="M4 42h40" stroke="#9a8a6a" stroke-width="1.6" stroke-linecap="round"/>
    <rect x="25" y="24" width="16" height="17" rx="1.5" fill="#c99a5b" stroke="#7a5a2a" stroke-width="1.4"/><path d="M25 29h16M33 24v5" stroke="#7a5a2a" stroke-width="1.2"/>
    <ellipse cx="15" cy="34" rx="10" ry="8" fill="#3d3d3d" stroke="#1a1a1a" stroke-width="1.3"/><path d="M15 26l-2-4M15 26l2.5-3.5" stroke="#1a1a1a" stroke-width="1.4" stroke-linecap="round"/>
    <ellipse cx="24" cy="38" rx="6" ry="4.5" fill="#5b5b5b" stroke="#1a1a1a" stroke-width="1.2"/>
    <path d="M10 13c1.5-2 3-2 4.5 0M17 10c1.5-2 3-2 4.5 0" fill="none" stroke="#8a9a3c" stroke-width="1.6" stroke-linecap="round"/>`, "Dépôt sauvage")],
  // Route, trottoir : chaussée avec un nid-de-poule et un cône.
  [/route|trottoir|voirie|chauss[ée]e|nid|rue/i, S(`
    <path d="M17 6 L31 6 L44 44 L4 44 Z" fill="#6b7078"/><path d="M24 9v5M24 19v6M24 30v7" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
    <ellipse cx="15" cy="34" rx="6.5" ry="3.4" fill="#2b2b2b"/><path d="M10 32.5l-2-1.5M19.5 31.5l2-1.5M14 37.2l-.5 2" stroke="#2b2b2b" stroke-width="1.2"/>
    <path d="M36 24 L40 40 L32 40 Z" fill="#E8792B" stroke="#8a3d0c" stroke-width="1"/><path d="M34.2 31h3.6M33.4 35h5.2" stroke="#fff" stroke-width="1.6"/>`, "Route abîmée")],
  // Éclairage : lampadaire éteint.
  [/[ée]clairage|lampadaire|lumi[èe]re|candélabre/i, S(`
    <path d="M18 44h12M24 44V14" stroke="#3b4652" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M24 14c0-5 4-8 10-8" fill="none" stroke="#3b4652" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M28 8h12l-2 5H30z" fill="#3b4652"/><path d="M31 15l-2 4M34 15v4.5M37 15l2 4" stroke="#E8B000" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="1.5 2"/>
    <path d="M8 14l6 6M14 14l-6 6" stroke="#c0392b" stroke-width="2.2" stroke-linecap="round"/>`, "Lampadaire")],
  // Arbre, végétation : arbre avec une branche cassée.
  [/arbre|v[ée]g[ée]tation|branche|haie|herbe|espace vert/i, S(`
    <circle cx="20" cy="17" r="11" fill="#3a9963"/><circle cx="29" cy="21" r="9" fill="#2E7D4F"/><circle cx="16" cy="24" r="7" fill="#2E7D4F"/>
    <path d="M23 44V27M23 32l-6-5M23 30l5-4" stroke="#7a5a2a" stroke-width="3" stroke-linecap="round"/>
    <path d="M30 40l10-3M36 38l2-4M34 39l1 3" stroke="#7a5a2a" stroke-width="2.2" stroke-linecap="round"/><path d="M38 33c2-1 4 0 4 2" fill="#3a9963"/>
    <path d="M4 44h40" stroke="#9a8a6a" stroke-width="1.6" stroke-linecap="round"/>`, "Arbre")],
  // Eau : fuite, inondation.
  [/eau|fuite|inond|[ée]gout|caniveau/i, S(`<path d="M24 5C17 16 12 22 12 29a12 12 0 0 0 24 0c0-7-5-13-12-24z" fill="#3b82c4" stroke="#1d4f80" stroke-width="1.4"/><path d="M18 30a6 6 0 0 0 6 6" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>`, "Eau")],
  // Tag, mobilier cassé.
  [/tag|graffiti|mobilier|banc|panneau/i, S(`<rect x="6" y="10" width="36" height="22" rx="2" fill="#e9e4d8" stroke="#6b6b6b" stroke-width="1.4"/><path d="M10 26c4-10 8 4 12-6s6 8 10-2 5 4 6 0" fill="none" stroke="#c0392b" stroke-width="2.4" stroke-linecap="round"/><path d="M14 32v10M34 32v10" stroke="#6b6b6b" stroke-width="2.4"/>`, "Mobilier")],
];
const AUTRE = S(`<circle cx="24" cy="24" r="18" fill="#DCE8E0" stroke="#1F3A2E" stroke-width="1.6"/><path d="M19 19a5 5 0 1 1 6.5 4.8c-1 .4-1.5 1.2-1.5 2.2v2" fill="none" stroke="#1F3A2E" stroke-width="2.6" stroke-linecap="round"/><circle cx="24" cy="33.5" r="1.8" fill="#1F3A2E"/>`, "Autre");

export const dessin = c => { const t = ((c && c.id) || "") + " " + ((c && c.nom) || ""); const d = DESSINS.find(([re]) => re.test(t)); return d ? d[1] : AUTRE; };
