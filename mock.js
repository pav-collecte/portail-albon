/* Données de démonstration (adresse avec « demo », ou aucun serveur configuré). Rien n'est envoyé.
 * Codes : DEMO-ELU (Collecte, Agenda, Salles), DEMO-AGENT (Collecte seulement). */
const PERSONNES = {
  "DEMO-ELU": { nom: "Marie", role: "élue", droits: ["collecte", "agenda", "salles", "alertes", "alertes_reseaux", "signalements", "mails", "equipe"], email: "marie@mairie-demo.fr" },
  "DEMO-AGENT": { nom: "Paul", role: "agent", droits: ["collecte", "signalements"] },
  "DEMO-REF": { nom: "Léa", role: "référent de quartier", droits: ["collecte", "referent"] },
};
const p2 = n => String(n).padStart(2, "0");
/* Date « naïve » (heure de la mairie, sans fuseau), comme le serveur : AAAA-MM-JJTHH:MM. */
const jour = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()) + "T18:30"; };

export const NOUVELLES = {
  maj: new Date().toISOString(),
  source: "démonstration",
  articles: [
    { titre: "Marché de Noël sur la place samedi", lien: "https://mairie-albon.fr/", date: jour(-2), resume: "Artisans, chocolat chaud et visite du Père Noël de 10 h à 18 h sur la place de la mairie." },
    { titre: "Travaux route de Saint-Rambert", lien: "https://mairie-albon.fr/", date: jour(-4), resume: "Circulation alternée du lundi au vendredi pendant la réfection de la chaussée." },
    { titre: "Compte rendu du conseil municipal", lien: "https://mairie-albon.fr/", date: jour(-6), resume: "Budget, travaux de l'école et nouveau logo : les décisions de la séance." },
    { titre: "Les bons gestes de tri", lien: "https://mairie-albon.fr/", date: jour(-12), resume: "Une campagne de sensibilisation au tri des emballages." },
    { titre: "Les Belles Histoires de Noël à la bibliothèque", lien: "https://mairie-albon.fr/", date: jour(-20), resume: "Une séance de lecture pour les enfants dès 4 ans." },
  ],
};
const jourJ = n => { const d = new Date(Date.now() + n * 86400000); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
export const AVENIR = {
  maj: new Date().toISOString(),
  source: "démonstration",
  evenements: [
    { titre: "Marché de Noël", debut: jourJ(3) + "T10:00", fin: jourJ(3) + "T18:00", lieu: "Place de la mairie", resume: "Artisans, chocolat chaud et visite du Père Noël.", lien: "https://mairie-albon.fr/" },
    { titre: "Concert de Noël à l'église", debut: jourJ(6) + "T20:00", lieu: "Église", lien: "" },
    { titre: "Vœux du maire", debut: jourJ(25) + "T18:30", lieu: "Salle des fêtes", resume: "Toute la population est invitée.", lien: "https://mairie-albon.fr/" },
    { titre: "Classes en 7", debut: jourJ(160), fin: jourJ(160), lieu: "Salle des fêtes", lien: "https://mairie-albon.fr/" },
  ],
};

export const ALERTES = {
  maj: new Date().toISOString(),
  alertes: [
    { id: "demo-1", source: "mairie", niveau: "orange", titre: "Rhône : montée des eaux attendue cette nuit", resume: "Évitez les berges et le chemin du bord du Rhône. Parking de la salle des fêtes fermé.", lien: "https://mairie-albon.fr/", date: jour(0) },
    { id: "demo-2", source: "mairie", niveau: "info", titre: "Route Epaône fermée (travaux)", resume: "Déviation par la RD 122 jusqu'au 20 décembre.", lien: "https://mairie-albon.fr/", date: jour(-3) },
  ],
};

export async function repondre({ action, code }) {
  await new Promise(ok => setTimeout(ok, 250));
  const p = PERSONNES[String(code || "").trim().toUpperCase()];
  if (action === "portail_entrer" || action === "portail_dates") {
    if (!p) return { ok: false, message: "Code inconnu. Vérifiez-le ou demandez-le à la mairie." };
    const bientot = (() => { const d = new Date(Date.now() + (/rdv=loin/.test(location.search) ? 120 : 25) * 60000), z = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + "T" + z(d.getHours()) + ":" + z(d.getMinutes()); })();
    const dates = p.droits.includes("agenda") ? [{ debut: bientot, titre: "Réunion travaux route de l'Argentelle" }, { debut: jour(3), titre: "Conseil municipal" }, { debut: jour(5).slice(0, 10), journee: true, titre: "Journée citoyenne" }, { debut: jour(8), titre: "Arbre de Noël de l'école" }] : [];
    const dates_tous = p.droits.includes("agenda") ? [{ debut: jour(1), titre: "Permanence du maire" }, { debut: jour(2), titre: "Commission travaux" }, dates[0]] : [];
    return Object.assign({ ok: true, dates, dates_tous,
      salles_demandes: p.droits.includes("salles") ? 2 : 0, salles_derniere: p.droits.includes("salles") && /demande/.test(location.search) ? { id: "R-DEM", salle: "salle-mendes-crance", date: new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10), debut: "14:00", recue: new Date(Date.now() - 3600000).toISOString(), objet: "Anniversaire" } : null, salles_prochaine: p.droits.includes("salles") ? { id: "R-DEMO", salle: "salle-mendes-crance", date: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10), debut: "18:00", fin: "23:00", objet: "Repas du club de foot" } : null, agenda_jour: p.droits.includes("agenda") ? 1 : 0, equipe_nb: p.droits.includes("equipe") ? { agents: 4, referents: 1, suspendus: 1 } : null }, p);
  }
  if (["alertes_liste", "alerte_publier", "alerte_terminer"].includes(action)) {
    if (!p || !p.droits.includes("alertes")) return { ok: false, message: "Les alertes ne sont pas ouvertes pour ce code." };
    if (action === "alertes_liste") return { ok: true, reseaux: p.droits.includes("alertes_reseaux"), alertes: ALERTES.alertes.map((a, i) => ({ id: i + 1, titre: a.titre, message: a.resume, niveau: a.niveau, fin: i ? "" : jour(2).slice(0, 11) + "08:00", lien: a.lien, diffusion: i ? "" : "publie" })) };
    if (action === "alerte_terminer") return { ok: true, message: "Démonstration : alerte terminée (rien n'est envoyé)." };
    return { ok: true, message: "Démonstration : alerte publiée (rien n'est envoyé)." };
  }
  return { ok: false, message: "Action inconnue : " + action };
}

/* Signalements (démonstration) : rien n'est envoyé, l'état vit le temps de la page. */
const VIGN = c => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="320" height="240" fill="${c}"/><ellipse cx="190" cy="170" rx="70" ry="24" fill="#222"/></svg>`);
const ilya = h => new Date(Date.now() - h * 3600000).toISOString();
let SIG = [
  { id: "0142", date: ilya(.1), categorie: "route", nom: "Route, trottoir", lat: 45.2449, lon: 4.8603, precision: 6, adresse: "Rue du Lavoir", commentaire: "Trou profond", etat: "recu", compteur: 1, priorite: "normale", vignette: VIGN("#5a6067") },
  { id: "0139", date: ilya(20), categorie: "eclairage", nom: "Éclairage", lat: 45.2465, lon: 4.8571, precision: 9, adresse: "Place de l'Église", commentaire: "", etat: "recu", compteur: 5, priorite: "urgente", vignette: VIGN("#39424d"), email: true },
  { id: "0137", date: ilya(48), categorie: "depot", nom: "Dépôt sauvage", lat: 45.2401, lon: 4.8655, precision: 12, adresse: "Chemin des Vignes", commentaire: "Gravats", etat: "encours", compteur: 3, priorite: "haute", vignette: VIGN("#6b5e4e"), par: "Paul" },
  { id: "0130", date: ilya(200), categorie: "vegetation", nom: "Arbre, végétation", lat: 45.2490, lon: 4.8530, precision: 8, adresse: "RD 122", commentaire: "", etat: "transmis", transmis: "Département", compteur: 1, priorite: "normale", vignette: VIGN("#7a8b6a") },
  { id: "0121", date: ilya(400), categorie: "route", nom: "Route, trottoir", lat: 45.2440, lon: 4.8610, precision: 5, adresse: "Rue du Lavoir", commentaire: "", etat: "regle", compteur: 2, priorite: "normale", vignette: VIGN("#5a6067"), vignette_apres: VIGN("#2E7D4F"), maj: ilya(100), par: "Paul", message: "C'est réglé. Merci de nous l'avoir signalé !" },
];
let NUM = 143;
let REFS = [{ code: "ALB-K7P3QD", nom: "Jules", email: "jules@exemple.fr", date: new Date(Date.now() - 3 * 3600000).toISOString(), adresse: "Place de l'Église" }];
/* Messagerie des référents (démonstration) : un fil avec « Léa » (DEMO-REF). */
let MSGS = [
  { id: "M00001", date: new Date(Date.now() - 26 * 3600000).toISOString(), de: "referent", auteur: "Léa", texte: "Bonjour, le conteneur jaune rue du Lavoir déborde tous les lundis. On peut ajouter un bac ?", pj: false },
  { id: "M00002", date: new Date(Date.now() - 20 * 3600000).toISOString(), de: "mairie", auteur: "Paul", texte: "Merci Léa ! On en parle avec l'intercommunalité cette semaine.", pj: false },
];
let LU = { ref: MSGS.length, mairie: 1 };
export async function repondreSignal(b) {
  await new Promise(ok => setTimeout(ok, 400));
  if (["messages_liste", "message_envoyer", "message_pj", "messages_conversations", "messages_fil", "message_repondre"].includes(b.action)) {
    const code = String(b.code || "").trim().toUpperCase(), ref = code === "DEMO-REF", p = PERSONNES[code];
    if (!ref && !p) return { ok: false, message: "Code inconnu ou suspendu." };
    const nouveau = de => { const m = { id: "M" + String(MSGS.length + 1).padStart(5, "0"), date: new Date().toISOString(), de, auteur: de === "referent" ? "Léa" : p.nom, texte: b.texte || "", pj: !!b.pj, pj_nom: b.pj_nom || "", pj_type: b.pj ? (b.vignette ? "image/jpeg" : "application/pdf") : "", vignette: b.vignette || "", _pj: b.pj };
      MSGS.push(m); return { ok: true, message: m }; };
    if (b.action === "message_pj") { const m = MSGS.find(x => x.id === b.id); return m && m._pj ? { ok: true, photo: m._pj } : { ok: false, message: "Pièce jointe introuvable." }; }
    if (ref) {
      if (b.action === "messages_liste") { const n = MSGS.slice(LU.ref).filter(m => m.de === "mairie").length; if (b.compte) return { ok: true, nonlus: n }; LU.ref = MSGS.length; return { ok: true, nom: "Léa", mairie: "Démo", lu: LU.mairie >= MSGS.length ? new Date().toISOString() : "", messages: MSGS }; }
      if (b.action === "message_envoyer") { const r = nouveau("referent"); LU.ref = MSGS.length; setTimeout(() => { MSGS.push({ id: "M" + String(MSGS.length + 1).padStart(5, "0"), date: new Date().toISOString(), de: "mairie", auteur: "Paul", texte: "Démonstration : bien reçu, merci !", pj: false }); }, 3000); return r; }
      return { ok: false, message: "Action réservée à l'équipe." };
    }
    const nl = MSGS.slice(LU.mairie).filter(m => m.de === "referent").length;
    if (b.action === "messages_conversations") { const d = MSGS[MSGS.length - 1]; return { ok: true, conversations: [{ ref: "DEMO-REF", nom: "Léa", adresse: "Rue du Lavoir", lat: 45.2449, lon: 4.8603, rayon: 250, nonlus: nl, dernier: d ? { date: d.date, de: d.de, texte: d.texte || "📎 " + d.pj_nom } : null }, { ref: "DEMO-REF2", nom: "Marc", adresse: "Chemin des Vignes", lat: 45.2401, lon: 4.8655, rayon: 400, nonlus: 0, dernier: null }] }; }
    if (b.ref === "DEMO-REF2") return b.action === "messages_fil" ? { ok: true, ref: "DEMO-REF2", nom: "Marc", adresse: "Chemin des Vignes", messages: [] } : { ok: false, message: "Démonstration : fil vide." };
    if (b.action === "messages_fil") { LU.mairie = MSGS.length; return { ok: true, ref: "DEMO-REF", nom: "Léa", adresse: "Rue du Lavoir", lu: new Date().toISOString(), messages: MSGS }; }
    if (b.action === "message_repondre") { const r = nouveau("mairie"); LU.mairie = MSGS.length; return r; }
  }
  if (b.action === "referent_liste" || b.action === "referent_confirmer") {
    if (String(b.code || "").trim().toUpperCase() !== "DEMO-REF") return { ok: false, message: "Code inconnu ou suspendu." };
    if (b.action === "referent_liste") return { ok: true, nom: "Léa", rayon: 0, centre: null, favoris: [], prioritaire: false, utiles: 1, utiles_min: 3, signalements: SIG.filter(s => ["recu", "encours", "transmis"].includes(s.etat)).map((s, i) => ({ id: s.id, date: s.date, nom: s.nom, adresse: s.adresse, etat: s.etat, compteur: s.compteur, distance: null, confirme: !!s.confirme })) };
    const s = SIG.find(x => x.id === b.id); if (!s) return { ok: false, message: "Signalement introuvable." };
    if (b.quoi === "toujours") { if (s.confirme) return { ok: true, deja: true, message: "Déjà confirmé. Merci !" }; s.confirme = true; s.compteur++; if (s.priorite === "normale") s.priorite = "haute"; return { ok: true, message: "Merci : la mairie voit que c'est toujours là." }; }
    return { ok: true, message: "Merci : la mairie est prévenue." };
  }
  if (b.action === "referent_demande") return { ok: true, accepte: true, code: "DEMO-REF", nom: b.prenom || "Camille", message: "Bienvenue, vous êtes référent de votre quartier !" };
  if (b.action === "referent_etat") return { ok: true, etat: "aucune" };
  if (b.action === "agent_contacts") { const p = PERSONNES[String(b.code || "").trim().toUpperCase()]; return p && !p.droits.includes("referent") ? { ok: true, agent: true, nom: p.nom, appels: [{ nom: "le maire", tel: "0600000000" }, { nom: "le responsable technique", tel: "0611111111" }] } : { ok: false, message: "Code inconnu." }; }
  if (b.action === "referent_decider") { const x = REFS.find(y => y.code === b.ref); REFS = REFS.filter(y => y !== x); return { ok: true, lien: x && b.decision === "accepter" ? "https://appli.exemple.fr/#code=" + x.code : "", nom: x && x.nom, message: x ? (b.decision === "accepter" ? x.nom + " est référent : son accès lui est envoyé par e-mail." : "Demande refusée : le prénom et l'e-mail sont effacés.") : "Demande introuvable." }; }
  const equipe = ["signalements_liste", "signalements_menage", "signalement_photo", "signalement_maj", "vignette"];
  if (equipe.includes(b.action)) {
    const p = PERSONNES[String(b.code || "").trim().toUpperCase()];
    if (!p) return { ok: false, message: "Code inconnu." };
    if (b.action === "signalements_liste" && b.compte) { const o = SIG.filter(x => !["regle","refuse","transmis","annule"].includes(x.etat)); return { ok: true, nouveaux: o.filter(x => x.etat === "recu").length, ouverts: o.length, urgents: o.filter(x => x.priorite === "urgente").length, demandes: REFS.length, messages: MSGS.slice(LU.mairie).filter(m => m.de === "referent").length }; }
    if (b.action === "signalements_menage") { if (b.etape === "supprimer") { const n = SIG.filter(x => b.ids.includes(x.id)).length; SIG = SIG.filter(x => !b.ids.includes(x.id)); return { ok: true, supprimes: n, message: n + " signalement(s) supprimé(s)." }; }
      return { ok: true, avant: 0, signalements: SIG.map(x => ({ id: x.id, date: x.date, nom: x.nom || x.categorie, adresse: x.adresse, commentaire: x.commentaire, etat: x.etat, fichiers: 1, source: x.source || "habitant" })) }; }
    if (b.action === "signalements_liste") return { ok: true, signalements: SIG, referents: REFS, menage: true };
    const s = SIG.find(x => x.id === b.id); if (!s) return { ok: false, message: "Signalement introuvable." };
    if (b.action === "signalement_photo") return { ok: true, photo: b.apres ? (s.vignette_apres || "") : s.vignette };
    if (b.action === "vignette") return { ok: true, photo: b.quoi === "apres" ? (s.vignette_apres || "") : s.vignette };
    Object.assign(s, { etat: b.etat, message: b.message, transmis: b.transmis || "", par: p.nom, maj: new Date().toISOString() }); if (b.vignette_apres) s.vignette_apres = b.vignette_apres;
    return { ok: true, message: "Démonstration : état changé (l'habitant serait prévenu)." };
  }
  if (b.action === "signalement_envoyer") {
    const proche = SIG.find(s => s.categorie === b.categorie && ["recu", "encours"].includes(s.etat) && b.lat && Math.hypot((s.lat - b.lat) * 111000, (s.lon - b.lon) * 78000) < 50);
    if (proche) { proche.compteur++; proche.priorite = proche.compteur >= 5 ? "urgente" : proche.compteur >= 3 ? "haute" : "normale"; return { ok: true, id: proche.id, compteur: proche.compteur }; }
    const id = String(NUM++).padStart(4, "0");
    const ag = PERSONNES[String(b.code || "").toUpperCase()]; const estAg = ag && !ag.droits.includes("referent");
    SIG.unshift({ id, source: estAg ? "agent" : "habitant", date: new Date().toISOString(), categorie: b.categorie, nom: b.categorie, lat: b.lat, lon: b.lon, precision: b.precision, adresse: b.lieu || "", commentaire: (estAg ? "🛠️ Agent mairie " + ag.nom + (b.commentaire ? " : " : "") : "") + (b.commentaire || ""), etat: "recu", compteur: 1, priorite: estAg ? "urgente" : "normale", vignette: b.vignette });
    return { ok: true, id, compteur: 1 };
  }
  if (b.action === "signalement_suivi") return { ok: true, signalements: SIG.filter(s => (b.ids || []).includes(s.id)).map(s => ({ id: s.id, etat: s.etat, message: s.message || "", transmis: s.transmis || "", compteur: s.compteur })) };
  if (b.action === "signalement_prevenir") return { ok: true };
  if (b.action === "agent_traiter") {
    const ag = PERSONNES[String(b.code || "").toUpperCase()]; if (!ag || ag.droits.includes("referent")) return { ok: false, message: "Réservé aux agents de la mairie." };
    const s = SIG.find(x => x.id === b.id); if (!s) return { ok: false, message: "Signalement introuvable." };
    Object.assign(s, { etat: b.etat, par: ag.nom, maj: new Date().toISOString(), message: b.etat === "regle" ? "Réglé par un agent de la mairie." : "Un agent de la mairie s'en occupe.", vignette_apres: b.vignette_apres || "" });
    return { ok: true, etat: b.etat, message: b.etat === "regle" ? "Noté : réglé. Merci !" : "Noté : vous vous en occupez." };
  }
  if (b.action === "signalement_annuler") {
    const s = SIG.find(x => x.id === b.id); if (!s) return { ok: false, message: "Signalement introuvable." };
    if (s.etat !== "recu") return { ok: false, message: "La mairie s'en occupe déjà : il ne peut plus être annulé." };
    if (s.compteur > 1) { s.compteur--; return { ok: true, etat: "retire", message: "Votre envoi est retiré. Le problème reste signalé par d'autres habitants." }; }
    s.etat = "annule"; SIG.splice(SIG.indexOf(s), 1); return { ok: true, etat: "annule", message: "Signalement annulé." };
  }
  return { ok: false, message: "Action inconnue : " + b.action };
}

/* Gérer l'équipe (18/12) : démonstration, rien n'est envoyé. */
const EQ = { cols: [{ id: "alertes", nom: "Alerte" }, { id: "signalements", nom: "Signal." }, { id: "mails", nom: "Mails" }, { id: "equipe", nom: "Équipe" }], applis: { agenda: true, salles: true }, commune: "Démo",
  sites: [["DEM-01", "Îlot École", true], ["DEM-02", "Îlot Stade", true], ["DEM-03", "Îlot Mairie", true], ["DEM-04", "Ancien îlot", false]].map(([code, nom, actif]) => ({ code, nom, actif })),
  personnes: [
    { id: 2, nom: "Marie", actif: "oui", role: "", agenda: "admin", salles: "gestion", email: "marie@mairie-demo.fr", moi: true, outils: { alertes: { on: true }, signalements: { on: true }, mails: { on: true }, equipe: { on: true } } },
    { id: 3, nom: "Paul Martin", actif: "oui", role: "", agenda: "oui", salles: "oui", email: "paul@mairie-demo.fr", outils: { alertes: { on: true }, signalements: { on: false }, mails: { on: true }, equipe: { on: false } } },
    { id: 4, nom: "Christine", actif: "oui", role: "admin", agenda: "oui", salles: "non", email: "", outils: { alertes: { on: true }, signalements: { on: true }, mails: { on: true }, equipe: { on: true } } },
    { id: 5, nom: "Alicia", actif: "non", role: "", agenda: "non", salles: "gestion", email: "", outils: { alertes: { on: true }, signalements: { on: false }, mails: { on: true }, equipe: { on: false } } },
    { id: 6, nom: "Léa Durand", actif: "oui", role: "referent", agenda: "non", salles: "non", email: "", quartier: "Route de l'Argentelle", outils: { alertes: { on: false }, signalements: { on: false }, mails: { on: false, interdit: true }, equipe: { on: false, interdit: true } } },
  ] };
export async function repondreEquipe(c) {
  await new Promise(ok => setTimeout(ok, 300));
  if (String(c.code || "").toUpperCase() !== "DEMO-ELU") return { ok: false, message: "Réservé à l'administrateur de la commune." };
  const p = EQ.personnes.find(x => x.id === +c.id);
  const etat = m => Object.assign({ ok: true, masque: true, message: m || "" }, JSON.parse(JSON.stringify(EQ)));
  if (c.action === "equipe_liste") return etat();
  if (c.action === "equipe_enregistrer") { (c.changements || []).forEach(x => { const q = EQ.personnes.find(y => y.id === x.id); if (!q) return; if (x.agenda) q.agenda = x.agenda; if (x.salles) q.salles = x.salles; Object.keys(x.outils || {}).forEach(o => { q.outils[o] = { on: x.outils[o] }; }); }); return etat((c.changements || []).length + " personne(s) mise(s) à jour (démo)."); }
  if (c.action === "equipe_ajouter") { const id = Math.max(...EQ.personnes.map(x => x.id)) + 1; EQ.personnes.push({ id, nom: c.nom, actif: "oui", role: c.referent ? "referent" : "", agenda: c.agenda || "non", salles: c.salles || "non", email: c.email || "", outils: { alertes: { on: !!(c.outils || {}).alertes }, signalements: { on: !!(c.outils || {}).signalements }, mails: { on: !c.referent && !!(c.outils || {}).mails, interdit: !!c.referent }, equipe: { on: !c.referent && !!(c.outils || {}).equipe, interdit: !!c.referent } } }); return Object.assign(etat(c.nom + " est ajouté (démo)."), { nouveau: { id, nom: c.nom, code: "DEMO-NEW1" } }); }
  if (!p) return { ok: false, message: "La liste a changé." };
  if (c.action === "equipe_points") { p.points = c.points || []; return etat(p.points.length ? p.nom + " suit " + p.points.length + " points." : p.nom + " ne suit plus aucun point."); }
  if (c.action === "equipe_acces") return { ok: true, code: "", masque: true, message: "Son code n’est plus gardé : touchez « Nouveau code », puis envoyez-lui le nouvel accès." };
  if (c.action === "equipe_mail") return { ok: true, id: p.id, nom: p.nom, message: "Mail envoyé à " + c.a + " (démo : rien n'est parti)." };
  if (c.action === "equipe_nouveau_code") return { ok: true, code: "DEMO-" + p.id + "NEW", message: "Nouveau code créé (démo)." };
  if (c.action === "equipe_role") { p.role = c.admin ? "admin" : ""; return etat(p.nom + (c.admin ? " est administrateur terrain." : " n'est plus administrateur terrain.")); }
  if (c.action === "equipe_actif") { p.actif = c.actif ? "oui" : "non"; return etat(p.nom + (c.actif ? " a de nouveau accès." : " est suspendu.")); }
  if (c.action === "equipe_retirer") { EQ.personnes = EQ.personnes.filter(x => x !== p); return etat(p.nom + " est retiré (démo)."); }
  return { ok: false, message: "Action inconnue." };
}

/* Jeu Collecte (démo). */
export function repondreJeu(b) {
  const p = PERSONNES[String(b.code || "").trim().toUpperCase()];
  if (!p || !p.droits.includes("collecte")) return { ok: true, participe: false };
  const now = Date.now(), J = 864e5, jour = t => new Date(t).toISOString().slice(0, 10);
  return { ok: true, participe: true, nomMois: "décembre 2026", bareme: { releve: 10, signal: 5, rattrapage: 15, semaine: 20 }, seuil: 7,
    classement: [{ rang: 1, pseudo: "Renard malin", score: 185, moi: false }, { rang: 2, pseudo: p.nom === "Marie" ? "Hérisson futé" : "Castor du stade", score: 140, moi: true }, { rang: 3, pseudo: "Loup gris", score: 60, moi: false }],
    moi: { rang: 2, score: 140, pseudo: p.nom === "Marie" ? "Hérisson futé" : "Castor du stade", sur: 3, devant: { pseudo: "Renard malin", ecart: 46 } },
    champions: { nomMois: "novembre 2026", podium: [{ rang: 1, pseudo: "Loup gris", score: 320 }, { rang: 2, pseudo: "Renard malin", score: 280 }] },
    derniers: [{ t: new Date(now - 3600e3).toISOString(), code: "ALB-04", nom: "Place de la Mairie", pts: 30, quoi: ["relevé", "signalement", "rattrapage"] }, { t: new Date(now - 26 * 3600e3).toISOString(), code: "ALB-02", nom: "École", pts: 10, quoi: ["relevé"] }],
    semaines: [0, 20, 40, 10, 60, 40].map((v, i) => ({ debut: jour(now - (5 - i) * 7 * J), pts: v, releves: v / 10 })),
    jours: Array.from({ length: 14 }, (_, i) => ({ jour: jour(now - (13 - i) * J), commune: (i * 7) % 5 + 1, moi: i % 3 === 0 ? 1 : 0 })),
    aRattraper: [{ code: "ALB-09", nom: "Stade", jours: 12 }] };
}
