/* « Faire connaître l'appli » : QR code du portail (agrandir, partager, affiche A4 PDF ou image),
 * même principe que Salles (partage-qr.js, copié ici avec des textes en options). */
export async function ouvrir(conf) {
  const m = await import("./partage-qr.js");
  const nom = (conf.commune && conf.commune.nom) || "";
  const url = (conf.portail && conf.portail.adresse) || location.href.split(/[?#]/)[0];
  const o = {
    url, commune: nom, logo: conf.commune && conf.commune.logo, couleur: conf.portail && conf.portail.couleur,
    titre: "L'appli de votre mairie",
    texte: "Scannez ce code avec l'appareil photo de votre téléphone : réserver une salle, la météo des points de tri, les dernières nouvelles, une question à la mairie.",
    pied: "Gratuite, sans compte : ajoutez-la sur l'écran d'accueil de votre téléphone.",
    fichier: "Affiche-appli-mairie",
    partageTexte: "L'appli de la mairie" + (nom ? " de " + nom : "") + " :",
  };
  const d = document.getElementById("partage"), zone = d.querySelector("[data-zone]");
  m.barre(zone, Object.assign({ msg: t => { d.querySelector("[data-msg]").textContent = t || ""; } }, o));
  d.hidden = false; d.querySelector("[data-fermer]").focus();
}
