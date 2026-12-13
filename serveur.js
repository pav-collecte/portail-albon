/* Appels au serveur n8n du portail. Un seul webhook (config.json → portail.endpoint), une « action » par demande.
 * Sans serveur configuré, ou avec « demo » dans l'adresse : réponses de démonstration (mock.js).
 *
 * Workflow n8n « PAV — portail (espace équipe) », webhook pav-portail (source : n8n/construire.py) :
 *   portail_entrer  { commune, code }  → { ok, nom, role, droits: ["collecte","agenda","salles"], dates: [{ debut, journee, titre, lieu }] }
 *   (dates : 3 prochaines de l'Agenda, si la personne y a droit ; portail_dates = même réponse)
 *   alertes_liste / alerte_publier { titre, message, niveau, fin, diffuser, id? } / alerte_terminer { id } : droit « alertes »
 * Les « Dernières nouvelles » ne passent pas par ici : n8n publie nouvelles.json dans le dépôt de la commune. */

let CONF = {}, DEMO = true;
export function regler(conf, demo) { CONF = conf || {}; DEMO = !!demo; }
export const enDemo = () => DEMO;

export async function appel(action, donnees = {}) {
  const corps = Object.assign({ action, commune: CONF.commune && CONF.commune.id }, donnees);
  if (DEMO) return (await import("./mock.js")).repondre(corps);
  const url = CONF.portail && CONF.portail.endpoint;
  if (!url) throw new Error("Serveur non configuré.");
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error("Le serveur ne répond pas. Réessayez dans un instant.");
  if (j.ok === false) throw new Error(j.message || "Demande refusée.");
  return j;
}
