/* « Gérer l'équipe » (18/12, maquette validée par sixtine) : tuile de Mes outils réservée à l'administrateur de la commune
 * (code admin commun, administrateur terrain ou Agenda admin : droit « equipe » donné par le serveur).
 * Même grille « Qui a quoi » que la console : les changements passent en jaune et partent ensemble avec « Enregistrer ».
 * Fiche d'une personne : envoyer son accès (e-mail, SMS, partage, QR à montrer), nouveau code, suspendre, retirer.
 * Ajouter une personne : élu ou agent, ou référent de quartier (jamais « Mes mails » pour un référent).
 * Serveur : webhook pav-equipe (serveur.js → appelEquipe). Les codes ne sont jamais dans la liste.
 * 01/01/2027 : le serveur ne garde plus que l'empreinte des codes (DATA.masque). Un code n'est lisible qu'à sa création : il reste ici (NEUFS),
 * le temps d'envoyer l'accès, et disparaît à la fermeture. Code perdu = « Nouveau code ». Ancien serveur (sans DATA.masque) : comme avant. */
import { appelEquipe } from "./serveur.js";

const esc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const AG = [["non", "Aucun"], ["oui", "Accès"], ["admin", "Admin"]], SA = [["non", "Aucun"], ["oui", "Consult."], ["gestion", "Gestion"]];
let CONF = {}, CODE = "", FEN = null, ZONE = null, TITRE = null, DATA = null, ATT = {}, MSG = null, RECH = "";
const sansAccent = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const NEUFS = new Map(), cleNeuf = p => p.id + "|" + p.nom, codeNeuf = p => NEUFS.get(cleNeuf(p)) || "";
export function ouvrir(conf, code) {
  NEUFS.clear(); CONF = conf; CODE = code; ATT = {}; DATA = null; MSG = null;
  FEN = document.getElementById("fen-equipe"); ZONE = FEN.querySelector("[data-zone]"); TITRE = FEN.querySelector("h2");
  const avant = document.activeElement;
  const touche = e => { if (e.key === "Escape") fermer(); };
  const fermer = () => {
    if (Object.keys(ATT).length && !FEN.dataset.confirme) { FEN.dataset.confirme = "1"; dire("Vous avez des changements pas enregistrés : touchez encore × pour les abandonner.", "ko"); return; }
    delete FEN.dataset.confirme; FEN.hidden = true; document.documentElement.classList.remove("modal-ouverte"); document.removeEventListener("keydown", touche); if (avant && avant.focus) avant.focus();
  };
  FEN.querySelector("[data-fermer]").onclick = fermer;
  FEN.onclick = e => { if (e.target === FEN) fermer(); };
  document.addEventListener("keydown", touche);
  FEN.hidden = false; document.documentElement.classList.add("modal-ouverte");
  charger();
}

/* Dernière action réussie, gardée sur ce téléphone pour la tuile « Gérer l'équipe » (18/12, sixtine). */
const noterDerniere = t => { try { localStorage.setItem("pav-portail-equipe-derniere-" + ((CONF.commune && CONF.commune.id) || "commune"), JSON.stringify({ t: Date.now(), txt: t.replace(/^✓\s*/, "").replace(/\s*Les tuiles changent.*$/, "").slice(0, 90) })); } catch {} };
const dire = (t, g) => { const m = ZONE.querySelector("[data-msg]"); if (m) { m.className = "al-msg " + (g || "ok"); m.textContent = t; m.hidden = !t; } if (g === "ok" && /^✓/.test(t || "")) noterDerniere(t); };
const nomCommune = () => (DATA && DATA.commune) || (CONF.commune && (CONF.commune.nom || CONF.commune.id)) || "";

async function charger() {
  TITRE.textContent = "Gérer l'équipe";
  ZONE.innerHTML = `<p class="petit al-aide">Lecture de l'équipe…</p>`;
  // 18/12 : Google refuse parfois une lecture (quota) → un 2e essai automatique 4 s plus tard avant d'afficher l'erreur.
  const lire = () => appelEquipe("equipe_liste", { code: CODE });
  try { DATA = await lire().catch(async e => { if (!/satur|réessayez|minute/i.test(e.message)) throw e; ZONE.innerHTML = `<p class="petit al-aide">Google est un peu lent, nouvel essai…</p>`; await new Promise(r => setTimeout(r, 4000)); return lire(); }); }
  catch (e) { ZONE.innerHTML = `<p class="al-msg ko">${esc(e.message)}</p><button type="button" class="eq-btn" data-re>Réessayer</button>`; ZONE.querySelector("[data-re]").onclick = charger; return; }
  grille();
}

/* ── Grille « Qui a quoi » ── */
function grille() {
  TITRE.textContent = "L'équipe" + (nomCommune() ? " · " + nomCommune() : "");
  const cols = DATA.cols || [], P = DATA.personnes || [];
  const ag = P.filter(p => p.role !== "referent"), refs = P.filter(p => p.role === "referent");
  const sel = (p, k, opts) => { const c = p.id + "|" + k, v = ATT[c] ? ATT[c].v : p[k];
    return `<td${ATT[c] ? ' class="eq-modif"' : ""}><select data-k="${k}" data-id="${p.id}" aria-label="${k === "agenda" ? "Agenda" : "Salles"} de ${esc(p.nom)}">`
      + opts.map(([x, l]) => `<option value="${x}"${x === v ? " selected" : ""}>${l}</option>`).join("") + `</select></td>`; };
  const ligne = p => {
    const off = p.actif === "non", ref = p.role === "referent";
    const tete = `<td><button type="button" class="eq-nom" data-fiche="${p.id}">${ref ? "⭐ " : ""}${esc(p.nom)}${p.moi ? " (vous)" : ""}</button>${off ? '<small>⏸ suspendu</small>' : ref && p.quartier ? `<small>${esc(p.quartier)}</small>` : ""}</td>`;
    if (ref) return `<tr class="ref${off ? " off" : ""}" data-n="${esc(sansAccent(p.nom))}">${tete}<td colspan="${2 + cols.length}" class="eq-refexp">Espace référent (toujours) : signaler, son quartier, dialogue avec la mairie</td></tr>`;
    return `<tr${off ? ' class="off"' : ""} data-n="${esc(sansAccent(p.nom))}">${tete}${DATA.applis.agenda ? sel(p, "agenda", AG) : ""}${DATA.applis.salles ? sel(p, "salles", SA) : ""}`
      + cols.map(c => { const x = (p.outils || {})[c.id] || {}, k = p.id + "|" + c.id, v = ATT[k] ? ATT[k].on : x.on;
        if (x.interdit) return `<td><input type="checkbox" disabled title="Jamais pour un référent de quartier"></td>`;
        if (c.id === "equipe" && p.moi) return `<td><input type="checkbox" checked disabled title="C'est vous : votre accès se règle dans la console"></td>`;
        return `<td${ATT[k] ? ' class="eq-modif"' : ""}><input type="checkbox" data-o="${c.id}" data-id="${p.id}"${v ? " checked" : ""}${x.fixe ? ' disabled title="Référent du chatbot (se change dans la console)"' : ""} aria-label="${esc(c.nom)} pour ${esc(p.nom)}"></td>`; }).join("") + `</tr>`;
  };
  const nb = Object.keys(ATT).length;
  ZONE.innerHTML = `<div class="eq-haut"><span class="petit">${P.length} personne${P.length > 1 ? "s" : ""}</span><button type="button" class="eq-btn eq-plein" data-ajouter>+ Ajouter</button></div>`
    + `<p class="al-msg" data-msg hidden role="status"></p>`
    + `<div class="eq-cherche"><input type="search" data-cherche list="eq-noms" placeholder="🔍 Rechercher une personne…" autocomplete="off" aria-label="Rechercher une personne" value="${esc(RECH)}"><datalist id="eq-noms">${P.map(p => `<option value="${esc(p.nom)}">`).join("")}</datalist></div>`
    + `<p class="petit" data-aucun hidden>Personne ne correspond.</p>`
    + `<div class="eq-table"><table class="eq-grille"><thead><tr><th>Personne</th>${DATA.applis.agenda ? "<th>Agenda</th>" : ""}${DATA.applis.salles ? "<th>Salles</th>" : ""}${cols.map(c => `<th>${esc(c.nom)}</th>`).join("")}</tr></thead><tbody>`
    + ag.map(ligne).join("") + (refs.length ? `<tr class="eq-sep"><td colspan="${3 + cols.length}">⭐ Référents de quartier (${refs.length})</td></tr>` + refs.map(ligne).join("") : "")
    + `</tbody></table></div>`
    + `<p class="petit al-aide">Touchez une case pour la changer : elle passe en jaune. Rien n'est enregistré avant « Enregistrer ». Touchez un nom pour envoyer son accès.</p>`
    + `<div class="eq-barre" data-barre${nb ? "" : " hidden"}><b data-nb>${nb} changement${nb > 1 ? "s" : ""}</b><button type="button" class="eq-btn" data-annuler>Annuler</button><button type="button" class="eq-btn eq-plein" data-ok>Enregistrer</button></div>`;
  if (MSG) { dire(MSG[0], MSG[1]); MSG = null; }
  /* Recherche en tête (18/12, demande de sixtine) : complétion des noms, filtre la grille ; Entrée ouvre la fiche si une seule personne. */
  const champ = ZONE.querySelector("[data-cherche]");
  const filtrer = () => {
    RECH = champ.value; const q = sansAccent(RECH.trim());
    let vus = 0, refsVus = 0;
    ZONE.querySelectorAll("tbody tr[data-n]").forEach(tr => { const ok = !q || tr.dataset.n.includes(q); tr.hidden = !ok; if (ok) { vus++; if (tr.classList.contains("ref")) refsVus++; } });
    const sep = ZONE.querySelector("tr.eq-sep"); if (sep) sep.hidden = !!q && !refsVus;
    ZONE.querySelector("[data-aucun]").hidden = vus > 0;
    return vus;
  };
  champ.oninput = filtrer;
  champ.onkeydown = e => { if (e.key !== "Enter") return; e.preventDefault(); const l = [...ZONE.querySelectorAll("tbody tr[data-n]:not([hidden]) [data-fiche]")]; if (l.length === 1) fiche(+l[0].dataset.fiche); };
  if (RECH) filtrer();
  const barre = () => { const n = Object.keys(ATT).length, b = ZONE.querySelector("[data-barre]"); b.hidden = !n; b.querySelector("[data-nb]").textContent = n + (n > 1 ? " changements" : " changement"); delete FEN.dataset.confirme; };
  ZONE.onchange = e => {
    const x = e.target, id = +x.dataset.id; if (!id) return;
    const p = P.find(y => y.id === id); if (!p) return;
    if (x.dataset.k) { const c = id + "|" + x.dataset.k; if (x.value === p[x.dataset.k]) delete ATT[c]; else ATT[c] = { id, nom: p.nom, k: x.dataset.k, v: x.value }; x.closest("td").classList.toggle("eq-modif", !!ATT[c]); }
    else if (x.dataset.o) { const c = id + "|" + x.dataset.o, avant = !!((p.outils || {})[x.dataset.o] || {}).on; if (x.checked === avant) delete ATT[c]; else ATT[c] = { id, nom: p.nom, o: x.dataset.o, on: x.checked }; x.closest("td").classList.toggle("eq-modif", !!ATT[c]); }
    barre();
  };
  ZONE.querySelector("[data-ajouter]").onclick = () => ajouter();
  ZONE.querySelectorAll("[data-fiche]").forEach(b => b.onclick = () => fiche(+b.dataset.fiche));
  ZONE.querySelector("[data-annuler]").onclick = () => { ATT = {}; MSG = ["Changements annulés : rien n'a été enregistré.", "ok"]; grille(); };
  ZONE.querySelector("[data-ok]").onclick = async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = "Enregistrement…";
    const par = {};
    Object.values(ATT).forEach(x => { const c = par[x.id] = par[x.id] || { id: x.id, nom: x.nom }; if (x.k) c[x.k] = x.v; else (c.outils = c.outils || {})[x.o] = x.on; });
    try { DATA = await appelEquipe("equipe_enregistrer", { code: CODE, changements: Object.values(par) }); ATT = {}; MSG = ["✓ " + (DATA.message || "Enregistré.") + " Vos propres tuiles sont déjà à jour ; les autres personnes les verront à leur prochaine ouverture de l'appli.", "ok"]; }
    catch (er) { MSG = [er.message + " Vos changements sont gardés en jaune.", "ko"]; }
    grille();
  };
}

/* ── Fiche : envoyer l'accès, nouveau code, suspendre, retirer ── */
const adressePortail = code => location.origin + location.pathname.replace(/[^/]*$/, "") + "#code=" + encodeURIComponent(code);
const texteAcces = (nom, lien) => `Bonjour ${String(nom || "").split(" ")[0]},\n\nVoici votre accès à l'appli de la mairie${nomCommune() ? " de " + nomCommune() : ""} : ${lien}\n\nOuvrez ce lien sur votre téléphone : vous êtes connecté tout de suite. Ensuite, ajoutez l'appli à votre écran d'accueil.\n\nGardez ce message pour vous : le lien contient votre code personnel.`;

/* Quartier d'un référent (21/12, sixtine : « rajoute aussi dans Équipe ») : adresse trouvée par la Base Adresse Nationale
 * (centre du cercle sur la carte des quartiers et de « Mon quartier ») et cercle de couverture ; comme dans la console. */
const RAYONS = [[0, "Comme la commune (800 m par défaut)"]].concat([200, 300, 500, 800, 1000, 1500, 2000, 3000, 5000].map(m => [m, (m >= 1000 ? (m / 1000).toLocaleString("fr-FR") + " km" : m + " m") + " autour de l'adresse"]));
const editeurQuartier = (adr, rayon) => `<label for="eq-qadr">Adresse de son quartier <span class="petit">(centre de son cercle sur la carte)</span></label>`
  + `<div class="eq-qligne"><input id="eq-qadr" data-q-adr maxlength="200" autocomplete="off" placeholder="ex. 12 rue des Écoles" value="${esc(adr || "")}"><button type="button" class="eq-btn" data-q-trouver>📍 Trouver</button></div>`
  + `<p class="petit" data-q-res>${adr ? "Quartier enregistré : " + esc(adr) : "Tapez une adresse puis « Trouver »."}</p>`
  + `<label for="eq-qray">Cercle de couverture</label><select id="eq-qray" data-q-rayon>${RAYONS.map(([v, l]) => `<option value="${v}"${+rayon === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
function brancherQuartier(zone) {
  let Q = null;
  const adr = zone.querySelector("[data-q-adr]"), res = zone.querySelector("[data-q-res]"), bt = zone.querySelector("[data-q-trouver]");
  if (!adr) return () => null;
  adr.oninput = () => { Q = null; res.textContent = "Touchez « 📍 Trouver » pour placer le quartier."; };
  const trouver = async () => {
    const q = adr.value.trim(); if (q.length < 3) { res.textContent = "Adresse trop courte."; return; }
    bt.disabled = true; res.textContent = "Recherche…";
    try {
      const j = await fetch("https://api-adresse.data.gouv.fr/search/?limit=1&q=" + encodeURIComponent(q + " " + nomCommune())).then(r => r.json());
      const f = j && j.features && j.features[0];
      if (!f || f.properties.score < 0.4) { Q = null; res.textContent = "Adresse introuvable : précisez-la."; }
      else { Q = { adresse: f.properties.label, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }; adr.value = f.properties.label; res.textContent = "📍 " + f.properties.label; }
    } catch { res.textContent = "Recherche impossible pour le moment (réseau)."; }
    bt.disabled = false;
  };
  bt.onclick = trouver; adr.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); trouver(); } };
  return () => Q ? Object.assign({}, Q, { rayon: +zone.querySelector("[data-q-rayon]").value || 0 }) : null;
}

function fiche(id, info) {
  const p = (DATA.personnes || []).find(x => x.id === id); if (!p) return grille();
  TITRE.textContent = p.nom;
  const cols = DATA.cols || [], ref = p.role === "referent", off = p.actif === "non";
  const droits = ref ? ["⭐ Espace référent" + (p.quartier ? " · " + p.quartier : "")] : ["♻️ Collecte"].concat(
    p.agenda !== "non" ? ["📅 Agenda" + (p.agenda === "admin" ? " admin" : "")] : [], p.salles !== "non" ? ["🏛️ Salles" + (p.salles === "gestion" ? " gestion" : "")] : [],
    cols.filter(c => ((p.outils || {})[c.id] || {}).on).map(c => c.nom));
  // Référent sans choix de la mairie = tous les points (01/01, LAURENT) : cases cochées à l'écran, liste vide au serveur pour que les points créés plus tard comptent aussi.
  const parDefaut = ref && !(p.points || []).length, neuf = codeNeuf(p), perdu = !!DATA.masque && !neuf;
  ZONE.innerHTML = `<button type="button" class="eq-retour" data-retour>‹ Toute l'équipe</button>`
    + `<p class="al-msg" data-msg hidden role="status"></p>`
    + `<div class="eq-carte"><div>${p.role === "admin" ? "<b>Administrateur terrain</b> · " : ""}${p.email ? esc(p.email) : '<span class="petit">Pas d’e-mail enregistré</span>'}</div><div class="petit">${droits.map(esc).join(" · ")}</div>${off ? '<div class="eq-off">⏸ Accès suspendu</div>' : ""}</div>`
    // Code masqué (21/12, sixtine) : réservé à l'administrateur de la commune (droit « Gérer l'équipe ») ; affiché 20 s et copié sur demande.
    + (p.moi ? "" : perdu ? `<div class="eq-carte eq-code"><span>🔒 Son code n'est gardé nulle part : la personne est seule à le connaître.</span></div>`
      : neuf ? `<div class="eq-carte eq-code"><span>🔑 Nouveau code : <b data-code-txt>${esc(neuf)}</b><br><span class="petit">À envoyer maintenant : il ne sera plus affiché ensuite.</span></span><button type="button" class="eq-btn" data-code-voir>Copier</button></div>`
      : `<div class="eq-carte eq-code"><span>🔑 Code : <b data-code-txt>••••••••</b></span><button type="button" class="eq-btn" data-code-voir>Afficher et copier</button></div>`)
    // Points suivis (21/12, sixtine) : les points de collecte dont la personne reçoit les alertes (agents et référents de quartier).
    + ((DATA.sites || []).length && !(ref && p.moi) ? `<h3 class="eq-h">Points suivis <span class="petit" data-pts-n></span></h3><form class="eq-carte eq-form" data-points>${ref ? `<p class="petit">${parDefaut ? "Tous les points de la commune lui sont attribués d'office. Ses favoris ⭐ se font d'après ses photos." : "Points choisis par la mairie. Cochez tout pour revenir à la règle de départ : tous les points, favoris ⭐ d'après ses photos."}</p><button type="button" class="eq-btn" data-pts-tout>Tout cocher</button>` : ""}`
      + `<input type="search" data-pts-filtre placeholder="Filtrer (nom ou code)" autocomplete="off">`
      + `<div class="eq-pts">${(DATA.sites || []).map(s => `<label class="eq-pt${s.actif ? "" : " off"}" data-cle="${esc(sansAccent(s.code + " " + s.nom))}"><input type="checkbox" value="${esc(s.code)}"${(parDefaut ? s.actif : (p.points || []).includes(s.code)) ? " checked" : ""}> <b>${esc(s.code)}</b> ${esc(s.nom)}${s.actif ? "" : " <small>(inactif)</small>"}</label>`).join("")}</div>`
      + `<button type="submit" class="eq-btn eq-plein eq-large">Enregistrer les points suivis</button></form>` : "")
    // Nom et e-mail (21/12, « modification du profil »).
    + (!p.moi ? `<details class="eq-carte eq-modif"><summary>✏️ Modifier le nom ou l'e-mail</summary><form class="eq-form" data-modif><label for="eq-mnom">Prénom et nom</label><input id="eq-mnom" name="nom" maxlength="60" required value="${esc(p.nom)}">`
      + `<label for="eq-mmail">E-mail</label><input id="eq-mmail" name="email" type="email" maxlength="120" value="${esc(p.email || "")}"><button type="submit" class="eq-btn eq-plein eq-large">Enregistrer</button></form></details>` : "")
    + (ref && !p.moi ? `<h3 class="eq-h">Son quartier</h3><form class="eq-carte eq-form" data-quartier>${editeurQuartier(p.adresse, p.rayon)}<button type="submit" class="eq-btn eq-plein eq-large">Enregistrer le quartier</button></form>` : "")
    + (perdu && p.moi ? "" : `<h3 class="eq-h">Envoyer son accès</h3>`)
    + (perdu ? p.moi ? "" : `<div class="eq-carte"><p class="petit">Code perdu, ou accès jamais envoyé ? Créez un nouveau code : vous pourrez l'envoyer aussitôt. L'ancien ne marchera plus. Si la personne utilise déjà l'appli, rien à faire.</p><button type="button" class="eq-btn eq-plein eq-large" data-act="code">🔑 Créer un nouveau code</button></div>` :
      `<div class="eq-envoi"><button type="button" class="eq-gros" data-env="mail">✉️<span>E-mail</span></button><button type="button" class="eq-gros" data-env="sms">💬<span>SMS</span></button><button type="button" class="eq-gros jaune" data-env="qr">▦<span>QR à montrer</span></button></div>`)
    + `<form data-mail hidden class="eq-carte eq-mailf"><label for="eq-a">E-mail de ${esc(p.nom.split(" ")[0])}</label><input id="eq-a" type="email" required maxlength="120" autocomplete="off" value="${esc(p.email || "")}"><button type="submit" class="eq-btn eq-plein eq-large">✉️ Envoyer le mail</button><p class="petit">Le mail part de la mairie, mis en forme comme depuis la console (bouton, code, signature). L'envoi est noté dans le journal.</p></form>`
    + `<div data-qr hidden class="eq-carte eq-qr"></div>`
    + `<h3 class="eq-h">Autres actions</h3>`
    + (p.moi ? `<p class="petit al-aide">C'est vous : votre code et votre accès se gèrent dans la console.</p>` :
      `<div class="eq-actions">` + (perdu ? "" : `<button type="button" class="eq-ligne" data-act="code">🔁 Nouveau code (téléphone perdu, départ…)</button>`)
      + (ref ? "" : `<button type="button" class="eq-ligne" data-act="role">${p.role === "admin" ? "🛡️ Retirer « administrateur terrain »" : "🛡️ Passer administrateur terrain"}</button>`)
      + `<button type="button" class="eq-ligne" data-act="actif">${off ? "▶️ Rendre l'accès" : "⏸ Suspendre (garde ses droits)"}</button>`
      + `<button type="button" class="eq-ligne danger" data-act="retirer">Retirer de l'équipe</button></div>`
      + (ref ? `<p class="petit al-aide">Suspendre bloque aussi une nouvelle inscription depuis son téléphone. Retirer efface sa fiche : la personne pourra se réinscrire.</p>` : ""));
  if (info) dire(info[0], info[1]);
  ZONE.querySelector("[data-retour]").onclick = () => grille();
  const fp = ZONE.querySelector("[data-points]");
  if (fp) {
    const actifs = (DATA.sites || []).filter(s => s.actif).map(s => s.code), coches = () => [...fp.querySelectorAll("input[type=checkbox]:checked")].map(x => x.value);
    const tousCoches = () => { const c = coches(); return actifs.every(x => c.includes(x)); };
    const bto = fp.querySelector("[data-pts-tout]"); if (bto) bto.onclick = () => { fp.querySelectorAll(".eq-pt:not(.off) input[type=checkbox]").forEach(x => { x.checked = true; }); compter(); };
    const compter = () => { const n = fp.querySelectorAll("input[type=checkbox]:checked").length; ZONE.querySelector("[data-pts-n]").textContent = ref && tousCoches() ? "(tous)" : n ? "(" + n + ")" : ""; };
    compter(); fp.onchange = compter;
    fp.querySelector("[data-pts-filtre]").oninput = e => { const q = sansAccent(e.target.value.trim()); fp.querySelectorAll(".eq-pt").forEach(l => { l.hidden = !!q && !l.dataset.cle.includes(q); }); };
    fp.onsubmit = async e => { e.preventDefault(); const bt = fp.querySelector("[type=submit]"); bt.disabled = true; bt.textContent = "Enregistrement…";
      const choix = coches(), defaut = ref && (!choix.length || tousCoches()), points = defaut ? [] : choix;
      try { DATA = await appelEquipe("equipe_points", { code: CODE, id: p.id, nom: p.nom, points }); fiche(p.id, ["✓ " + (defaut ? p.nom + " a tous les points de la commune." : DATA.message), "ok"]); }
      catch (er) { bt.disabled = false; bt.textContent = "Enregistrer les points suivis"; dire(er.message, "ko"); } };
  }
  const fm = ZONE.querySelector("[data-modif]");
  if (fm) fm.onsubmit = async e => { e.preventDefault(); const bt = fm.querySelector("[type=submit]"); bt.disabled = true; bt.textContent = "Enregistrement…";
    try { DATA = await appelEquipe("equipe_modifier", { code: CODE, id: p.id, nom: p.nom, nouveau_nom: fm.nom.value.trim(), email: fm.email.value.trim() }); const q = (DATA.personnes || []).find(x => x.id === p.id); if (q && neuf) NEUFS.set(cleNeuf(q), neuf); fiche(q ? q.id : p.id, ["✓ " + DATA.message, "ok"]); }
    catch (er) { bt.disabled = false; bt.textContent = "Enregistrer"; dire(er.message, "ko"); } };
  const fq = ZONE.querySelector("[data-quartier]");
  if (fq) { const lireQ = brancherQuartier(fq); const rayAvant = String(+p.rayon || 0);
    fq.onsubmit = async e => { e.preventDefault(); let q = lireQ();
      // Seul le cercle a changé : l'adresse enregistrée est gardée (sa position est déjà connue du serveur).
      if (!q && p.adresse && fq.querySelector("[data-q-adr]").value.trim() === p.adresse && fq.querySelector("[data-q-rayon]").value !== rayAvant) q = { garder: true };
      if (!q) { dire("Touchez « 📍 Trouver » pour placer le quartier.", "ko"); return; }
      const bt = fq.querySelector("[type=submit]"); bt.disabled = true; bt.textContent = "Enregistrement…";
      try { DATA = await appelEquipe("equipe_quartier", { code: CODE, id: p.id, nom: p.nom, quartier: q.garder ? { garder: true, rayon: +fq.querySelector("[data-q-rayon]").value || 0 } : q }); fiche(p.id, ["✓ " + DATA.message, "ok"]); }
      catch (er) { bt.disabled = false; bt.textContent = "Enregistrer le quartier"; dire(er.message, "ko"); }
    }; }
  const acces = async () => { if (neuf) return neuf; const r = await appelEquipe("equipe_acces", { code: CODE, id: p.id, nom: p.nom }); if (!r.code) { if (r.masque && !DATA.masque) { DATA.masque = true; setTimeout(() => fiche(p.id), 2500); } throw new Error(r.message || "Code non affichable."); } return r.code; };
  const bcv = ZONE.querySelector("[data-code-voir]");
  if (bcv) bcv.onclick = async () => {
    const t = ZONE.querySelector("[data-code-txt]"); bcv.disabled = true;
    try {
      const cc = String(await acces() || ""); if (!cc || /^ADMIN/i.test(cc)) throw new Error("Code non affichable.");
      t.textContent = cc;
      let copie = false; try { await navigator.clipboard.writeText(cc); copie = true; } catch {}
      bcv.textContent = copie ? "Copié ✓" : "Notez-le";
      clearTimeout(bcv._t); bcv._t = setTimeout(() => { if (t.isConnected && neuf) { bcv.textContent = "Copier"; bcv.disabled = false; } else if (t.isConnected) { t.textContent = "••••••••"; bcv.textContent = "Afficher et copier"; bcv.disabled = false; } }, 20000);
    } catch (e) { dire(e.message, "ko"); bcv.disabled = false; }
  };
  ZONE.querySelectorAll("[data-env]").forEach(b => b.onclick = async () => {
    const quoi = b.dataset.env;
    if (quoi === "mail") {
      const f = ZONE.querySelector("[data-mail]"); f.hidden = !f.hidden; ZONE.querySelector("[data-qr]").hidden = true;
      if (!f.hidden) { f.scrollIntoView({ block: "nearest", behavior: "smooth" }); if (!f.querySelector("input").value) f.querySelector("input").focus(); }
      return;
    }
    b.disabled = true;
    try {
      const c = await acces(), lien = adressePortail(c), txt = texteAcces(p.nom, lien), sujet = "Votre accès à l'appli de la mairie";
      if (quoi === "sms") {
        if (navigator.share && /android|iphone|ipad/i.test(navigator.userAgent)) { try { await navigator.share({ title: sujet, text: txt }); } catch {} }
        else location.href = "sms:?&body=" + encodeURIComponent(txt);
      } else {
        const z = ZONE.querySelector("[data-qr]"); z.hidden = false;
        z.innerHTML = `<svg data-svg role="img" aria-label="QR code de l'accès de ${esc(p.nom)}"></svg><p class="petit">${esc(p.nom.split(" ")[0])} le scanne avec son téléphone : l'appli s'ouvre déjà connectée. Le code n'est pas écrit en clair.</p>`;
        const q = await import("./qr.js"); q.dessiner(z.querySelector("[data-svg]"), lien);
        z.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    } catch (e) { dire(e.message, "ko"); }
    b.disabled = false;
  });
  ZONE.querySelector("[data-mail]").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button"), a = f.querySelector("input").value.trim();
    btn.disabled = true; btn.textContent = "Envoi…";
    try {
      const r = await appelEquipe("equipe_mail", { code: CODE, id: p.id, nom: p.nom, a, lien: adressePortail("").replace(/#.*$/, ""), code_neuf: neuf || undefined });
      if (!p.email) p.email = a;
      f.hidden = true; dire("✓ " + r.message, "ok");
    } catch (er) { dire(er.message, "ko"); }
    btn.disabled = false; btn.textContent = "✉️ Envoyer le mail";
  };
  ZONE.querySelectorAll("[data-act]").forEach(b => b.onclick = async () => {
    const a = b.dataset.act;
    if (a !== "actif" && a !== "role" && b.dataset.sur !== "1") { b.dataset.sur = "1"; b.textContent = a === "code" ? "Toucher encore : l'ancien code ne marchera plus" : "Toucher encore pour retirer " + p.nom.split(" ")[0]; return; }
    b.disabled = true;
    try {
      if (a === "code") { const r = await appelEquipe("equipe_nouveau_code", { code: CODE, id: p.id, nom: p.nom }); if (r.code) NEUFS.set(cleNeuf(p), String(r.code)); return fiche(p.id, ["✓ " + r.message, "ok"]); }
      if (a === "role") { DATA = await appelEquipe("equipe_role", { code: CODE, id: p.id, nom: p.nom, admin: p.role !== "admin" }); return fiche(p.id, ["✓ " + DATA.message, "ok"]); }
      if (a === "actif") { DATA = await appelEquipe("equipe_actif", { code: CODE, id: p.id, nom: p.nom, actif: off }); return fiche(p.id, ["✓ " + DATA.message, "ok"]); }
      DATA = await appelEquipe("equipe_retirer", { code: CODE, id: p.id, nom: p.nom }); NEUFS.clear(); ATT = {};   // les numéros de ligne ont changé
      MSG = ["✓ " + DATA.message, "ok"]; grille();
    } catch (e) { b.disabled = false; dire(e.message, "ko"); }
  });
}

/* ── Ajouter une personne ── */
function ajouter() {
  TITRE.textContent = "Ajouter une personne";
  const cols = DATA.cols || [];
  let ref = false;
  const dessiner = () => {
    ZONE.innerHTML = `<button type="button" class="eq-retour" data-retour>‹ Toute l'équipe</button>`
      + `<p class="al-msg" data-msg hidden role="status"></p>`
      + `<div class="eq-type" role="group" aria-label="Type"><button type="button" data-t="0" aria-pressed="${!ref}">👤 Élu ou agent</button><button type="button" data-t="1" aria-pressed="${ref}">⭐ Référent de quartier</button></div>`
      + `<form class="eq-form" data-f><label for="eq-nom">Prénom et nom</label><input id="eq-nom" name="nom" required maxlength="80" autocomplete="off">`
      + `<label for="eq-mail">E-mail <span class="petit">(facultatif, pour lui envoyer l'accès)</span></label><input id="eq-mail" name="email" type="email" autocomplete="off">`
      + (ref ? `<p class="petit al-aide">Un référent a toujours son Espace référent (signaler, son quartier, dialogue avec la mairie). Jamais « Mes mails ».</p>` + editeurQuartier("", 0)
        : (DATA.applis.agenda ? `<label for="eq-ag">Agenda</label><select id="eq-ag" name="agenda">${AG.map(([v, l]) => `<option value="${v}"${v === "oui" ? " selected" : ""}>${l}</option>`).join("")}</select>` : "")
        + (DATA.applis.salles ? `<label for="eq-sa">Salles</label><select id="eq-sa" name="salles">${SA.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select>` : "")
        + (cols.length ? `<fieldset class="eq-outils"><legend>Tuiles de Mes outils</legend>${cols.map(c => `<label><input type="checkbox" name="o-${c.id}"${c.id === "mails" ? " checked" : ""}> ${esc(c.nom)}</label>`).join("")}</fieldset>` : ""))
      + `<button type="submit" class="eq-btn eq-plein eq-large">Ajouter</button></form>`;
    ZONE.querySelector("[data-retour]").onclick = () => grille();
    ZONE.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { ref = b.dataset.t === "1"; dessiner(); });
    const f = ZONE.querySelector("[data-f]"), lireQ = brancherQuartier(f);
    f.onsubmit = async e => {
      e.preventDefault();
      const bt = f.querySelector("[type=submit]"); bt.disabled = true; bt.textContent = "Ajout…";
      const corps = { code: CODE, nom: f.nom.value.trim(), email: f.email.value.trim(), referent: ref };
      if (ref) { const q = lireQ(); if (q) corps.quartier = q; else if (f.querySelector("[data-q-adr]").value.trim()) { bt.disabled = false; bt.textContent = "Ajouter"; dire("Touchez « 📍 Trouver » pour placer le quartier (ou videz l'adresse).", "ko"); return; } }
      if (!ref) { corps.agenda = f.agenda ? f.agenda.value : "non"; corps.salles = f.salles ? f.salles.value : "non"; corps.outils = {}; cols.forEach(c => { corps.outils[c.id] = !!(f["o-" + c.id] && f["o-" + c.id].checked); }); }
      try { DATA = await appelEquipe("equipe_ajouter", corps); { const q = (DATA.personnes || []).find(x => x.id === DATA.nouveau.id); if (q && DATA.nouveau.code) NEUFS.set(cleNeuf(q), String(DATA.nouveau.code)); } fiche(DATA.nouveau.id, ["✓ " + DATA.message + " Envoyez-lui maintenant son accès.", "ok"]); }
      catch (er) { bt.disabled = false; bt.textContent = "Ajouter"; dire(er.message, "ko"); }
    };
    setTimeout(() => f.nom.focus(), 50);
  };
  dessiner();
}
