/* Jauges de chargement (27/12, LAURENT : en voiture, photo et carte lentes, « qu'on voie que l'action est prise en compte »).
 * Posées par-dessus la photo ou la carte, dès l'appui, retirées quand c'est affiché. Même dessin que la jauge d'envoi (.sg-jauge). */

const LENT = 8000;   // au-delà : on dit que c'est le réseau

function poserJauge(boite, texte) {
  boite.querySelectorAll(":scope > .sg-jauge-sur").forEach(x => x.remove());
  const el = document.createElement("div"); el.className = "sg-jauge-sur"; el.setAttribute("role", "status");
  el.innerHTML = `<p class="sg-jauge-txt"></p><div class="sg-jauge" aria-hidden="true"><span></span></div>`;
  boite.appendChild(el);
  const txt = el.querySelector("p"), barre = el.querySelector(".sg-jauge span");
  const dire = t => { if (txt.textContent !== t) txt.textContent = t; };
  dire(texte);
  return { el, dire, avancer: x => { barre.style.width = Math.round(Math.max(3, Math.min(100, x * 100))) + "%"; } };
}

/* Photo : le serveur répond en une fois, sans dire où il en est. La jauge avance donc au temps passé, de plus en plus
 * lentement et sans dépasser 92 % (comme l'ouverture d'un document dans Salles). Échec : message et « Réessayer ».
 * demander() → { photo } ; poser(photo) affiche l'image. */
export function jaugePhoto(boite, demander, poser) {
  const j = poserJauge(boite, "Chargement de la photo…"), t0 = Date.now();
  boite.classList.add("en-charge"); j.avancer(0);
  const tic = setInterval(() => {
    if (!boite.isConnected) return clearInterval(tic);
    const t = Date.now() - t0;
    j.avancer(Math.min(.92, 1 - Math.exp(-t / 5000)));
    if (t > LENT) j.dire("Réseau lent, la photo arrive…");
  }, 200);
  const fin = () => { clearInterval(tic); boite.classList.remove("en-charge"); };
  return demander().then(r => {
    if (!r || !r.photo) throw new Error("Photo indisponible.");
    fin(); poser(r.photo); j.avancer(1); setTimeout(() => j.el.remove(), 350);
  }).catch(e => {
    fin(); if (!boite.isConnected) return;
    j.el.querySelector(".sg-jauge").outerHTML = `<button type="button" class="second">Réessayer</button>`;
    j.dire("Photo non chargée. " + (e.message || ""));
    j.el.querySelector("button").onclick = () => jaugePhoto(boite, demander, poser);
  });
}

/* Carte (Leaflet) : à appeler avant de charger la bibliothèque, puis suivre(fond) avec le fond de carte avant de l'ajouter.
 * Ici l'avancement est réel : morceaux de carte reçus sur morceaux demandés. Revient si l'on déplace la carte, seulement
 * quand les morceaux tardent. Ne gêne jamais les appuis sur la carte (pointer-events: none). */
export function jaugeCarte(boite) {
  let j = poserJauge(boite, "Chargement de la carte…"), attente = 0, lent = 0, demandes = 0, recus = 0, rates = 0;
  const surveiller = () => { clearTimeout(lent); lent = setTimeout(() => { if (j) j.dire("Réseau lent, la carte arrive…"); }, LENT); };
  const retirer = () => { clearTimeout(attente); clearTimeout(lent); if (j) j.el.remove(); j = null; };
  const part = () => { if (j) j.avancer(.15 + .85 * (demandes ? (recus + rates) / demandes : 0)); };
  j.avancer(.05); surveiller();
  return {
    retirer,
    suivre(fond) {
      fond.on("loading", () => {
        demandes = recus = rates = 0; clearTimeout(attente);
        if (j) { j.el.classList.remove("ko"); j.dire("Chargement de la carte…"); surveiller(); }
        else attente = setTimeout(() => { if (boite.isConnected) { j = poserJauge(boite, "Chargement de la carte…"); part(); surveiller(); } }, 400);
      });
      fond.on("tileloadstart", () => { demandes++; part(); });
      fond.on("tileload", () => { recus++; part(); });
      fond.on("tileerror", () => { rates++; part(); });
      fond.on("load", () => {
        if (!rates) return retirer();
        clearTimeout(attente); clearTimeout(lent);
        if (!j) j = poserJauge(boite, "");
        j.el.classList.add("ko"); j.dire("Fond de carte incomplet (réseau). Zoomez ou déplacez la carte pour réessayer.");
      });
      return fond;
    },
  };
}
