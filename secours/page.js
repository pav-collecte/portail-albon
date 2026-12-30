var SECOURS = {"galerie": [["img/pxl-20261028-112851360-768x577-640.jpg", "Espace paramédical"], ["img/photo-2026-10-12-11-44-38-768x576-640.jpg", "Stade de football Bernard d’Yvoire"], ["img/madone-640.jpg", "Statue de la Madone"], ["img/service-techniques-opt-768x265-640.jpg", "Services techniques"], ["img/saint-romain-opt-640.jpg", "Église de Saint-Romain"], ["img/ecole-louise-michel3-opt-768x518-640.jpg", "Groupe scolaire Louise Michel"], ["img/bibliotheque-2-opt-768x463-640.jpg", "Bibliothèque Pierre Mendes France"], ["img/saintmartin1-opt-768x310-640.jpg", "Église de Saint-Martin-des-Rosiers"], ["img/parking-garanchon-opt-768x475-640.jpg", "Parking Garanchon"], ["img/saintphilibert-opt-640.jpg", "Église de Saint-Philibert"], ["img/pierre-mendes-france-opt-768x419-640.jpg", "Salle des fêtes Pierre Mendès France"], ["img/circom-andancette-opt-768x419-640.jpg", "Déchetterie d’Andancette"], ["img/bassin-opt-768x341-640.jpg", "Ancien lavoir"], ["img/pierre-vallier2-opt-768x310-640.jpg", "École Pierre Vallier"], ["img/golf-albon-senaud-edited-768x452-640.jpg", "Parcours du Golf d'Albon-Senaud"], ["img/mairie-albon-hero-recadre-768x198-640.jpg", "Mairie d’Albon"]]};

/* Page de secours : assistant, galerie, réservation de salles. */
/* L'assistant du site relit le site à chaque question : site en panne, il ne répond plus. La page interroge donc
   d'abord le chatbot de l'appli de la mairie, qui garde sa propre copie du site (refaite chaque nuit), puis celui du site. */
var SERVEUR = 'https://serveur.mairie-albon.fr/webhook/';
function appareilAssistant(){
  var c = 'albon-secours-appareil', v = null;
  try { v = localStorage.getItem(c); } catch (e) {}
  if (!v || !/^[a-f0-9]{32}$/.test(v)) {
    v = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(16)), function(x){ return ('0' + x.toString(16)).slice(-2); }).join('');
    try { localStorage.setItem(c, v); } catch (e) {}
  }
  return v;
}
function envoyer(chemin, corps, delai){
  var a = new AbortController(), t = setTimeout(function(){ a.abort(); }, delai);
  return fetch(SERVEUR + chemin, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), signal: a.signal })
    .then(function(r){ if (!r.ok) throw new Error('statut ' + r.status); return r.json(); })
    .finally(function(){ clearTimeout(t); });
}
/* Les pages citées sont sur le site en panne : on retire ces adresses. Les autres liens restent. */
function sansSources(t){
  var MORT = 'https?:\\/\\/(?:www\\.)?mairie-albon\\.fr[^\\s)\\]]*';
  return String(t).split('\n').filter(function(l){
    return !new RegExp('^\\W*(?:sources?\\s*:\\s*)?(?:\\[[^\\]]*\\]\\()?' + MORT + '\\)?\\W*$', 'i').test(l);
  }).join('\n')
    .replace(new RegExp('\\[([^\\]]*)\\]\\(' + MORT + '\\)', 'gi'), '$1')
    .replace(new RegExp('\\s*\\(?' + MORT + '\\)?', 'gi'), '')
    .replace(/\[([^\]]*)\]\((https?:[^\s)]+)\)/g, '$1 : $2').replace(/\*\*/g, '').replace(/\n{3,}/g, '\n\n').trim();
}
function demanderAssistant(question, histoire){
  var h = [], i;
  for (i = 0; i + 1 < histoire.length - 1; i += 2) h.push({ q: String(histoire[i].content).slice(0, 300), r: String(histoire[i + 1].content).slice(0, 600) });
  return envoyer('pav-chatbot', { action: 'question', commune: 'albon', appareil: appareilAssistant(), message: question.slice(0, 500), historique: h.slice(-3) }, 45000)
    .then(function(j){ if (!j || j.ok === false || !j.reponse) throw new Error('pas de réponse'); return { reply: sansSources(j.reponse) }; })
    .catch(function(){
      return envoyer('chatbot-mairie', { message: question, history: histoire.slice(-10) }, 45000)
        .then(function(j){ if (!j || !j.reply) throw new Error('pas de réponse'); return { reply: sansSources(j.reply) }; });
    });
}

(function(){
  function el(n, t, c){ var e = document.createElement(n); if (t) e.textContent = t; if (c) e.className = c; return e; }

  /* Question tapée en haut de page : posée à l'assistant */
  var q = document.getElementById('sec-question');
  if (q) q.addEventListener('submit', function(e){
    e.preventDefault();
    var t = q.querySelector('input').value.trim(), w = document.getElementById('albon-chat-widget');
    if (!t) return;
    if (!w.classList.contains('open')) document.getElementById('albon-chat-toggle').click();
    var champ = document.getElementById('albon-chat-input');
    if (champ.disabled) return;
    champ.value = t; q.querySelector('input').value = '';
    document.getElementById('albon-chat-form').dispatchEvent(new Event('submit', { cancelable: true }));
  });

  /* Galerie photos : douze photos au hasard, défilement en boucle */
  var piste = document.querySelector('.albon-marquee-track'), g = SECOURS.galerie.slice(), i, j, x;
  for (i = g.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); x = g[i]; g[i] = g[j]; g[j] = x; }
  g = g.slice(0, innerWidth < 600 ? 8 : 12);
  g.concat(g).forEach(function(p, n){
    var im = el('img'); im.src = p[0]; im.alt = n < g.length ? p[1] : ''; if (n >= g.length) im.setAttribute('aria-hidden', 'true'); im.title = p[1]; piste.appendChild(im);
  });
  piste.style.animationDuration = Math.max(28, g.length * 4) + 's';

  /* Réservation de salles : hauteur du formulaire et position */
  addEventListener('message', function(e){
    var f = document.getElementById('pav-salles-demande');
    if (e.origin !== 'https://salles.mairie-albon.fr' || !e.data || !f) return;
    if (e.data.pavSallesHauteur) { f.style.minHeight = '0'; f.style.height = (+e.data.pavSallesHauteur + 4) + 'px'; }
    if (typeof e.data.pavSallesDefiler === 'number') scrollTo({ top: Math.max(0, f.getBoundingClientRect().top + pageYOffset + e.data.pavSallesDefiler - 80), behavior: 'smooth' });
  });

  /* Lien « Mentions légales » : ouvre le bloc */
  addEventListener('hashchange', function(){ if (location.hash === '#mentions') document.getElementById('mentions').open = true; });
})();


(function(){
var MAJEURE_TAG_ID=7, ALERTE_CAT=6;
var JOURS=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
var MOIS=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
function svg(p,w){return '<svg viewBox="0 0 24 24" '+(w?'width="'+w+'" height="'+w+'" ':'')+'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';}
var IC={
warn:'<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
info:'<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
news:'<path d="M4 4h13v16H6a2 2 0 0 1-2-2z"/><path d="M17 8h3v10a2 2 0 0 1-2 2M8 8h5M8 12h5M8 16h3"/>',
archeo:'<path d="M3 21h18M5 21V10l7-6 7 6v11"/><path d="M9 21v-6h6v6"/>',
sante:'<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/><path d="M9 11h6M12 8v6"/>',
travaux:'<path d="m4 20 8-14 8 14H4Z"/><path d="M9 17h6"/>'
};
function txt(html){var d=document.createElement('div');d.innerHTML=html||'';return (d.textContent||'').replace(/\s+/g,' ').trim();}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function cut(s,n){return s.length>n?s.slice(0,n).replace(/\s+\S*$/,'')+'…':s;}
function pick(t){t=t.toLowerCase();if(/arch[ée]o|fouille/.test(t))return IC.archeo;if(/sant[ée]|infirmi|m[ée]dec/.test(t))return IC.sante;if(/travaux|arr[êe]t[ée]|route/.test(t))return IC.travaux;return IC.news;}
var $=function(id){return document.getElementById(id);};
/* ---------- Heure de Paris + horaires ---------- */
function paris(){var p={};new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Paris',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date()).forEach(function(x){p[x.type]=x.value;});return {d:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(p.weekday),m:(+p.hour%24)*60+(+p.minute)};}
function hm(m){var h=Math.floor(m/60),mn=m%60;return h+'h'+(mn?(mn<10?'0':'')+mn:'');}
function state(days,o,c){var n=paris();if(days.indexOf(n.d)>-1&&n.m>=o&&n.m<c)return {open:true,txt:'ouverte · ferme à '+hm(c)};
for(var i=0;i<8;i++){var d=(n.d+i)%7;if(days.indexOf(d)>-1&&(i>0||n.m<o)){return {open:false,txt:'fermée · ouvre '+(i===0?'à ':i===1?'demain à ':JOURS[d]+' à ')+hm(o)};}}return {open:false,txt:'fermée'};}
function renderStatus(){
var m=state([2,3,4,5],510,810),p=state([1,2,3,4,5,6],525,705),el=$('ah-status');if(!el)return;
el.innerHTML='<a class="ah-chip" href="#contact"><span class="ah-dot '+(m.open?'on':'off')+'"></span><span><b>Mairie</b> '+m.txt+'</span></a>'+
'<a class="ah-chip" href="#contact"><span class="ah-dot '+(p.open?'on':'off')+'"></span><span><b>Agence postale</b> '+p.txt+'</span></a>'+
'<a class="ah-chip" href="tel:+33475031271">'+svg('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',16)+'<span>04 75 03 12 71</span></a>';
}
function renderWeek(id){var ul=$(id);if(!ul)return;var days=ul.dataset.days.split(',').map(Number),h=ul.dataset.h,t=paris().d,order=[1,2,3,4,5,6,0];
ul.innerHTML=order.map(function(d){var on=days.indexOf(d)>-1;return '<li class="'+(on?'':'off ')+(d===t?'today':'')+'"><span>'+JOURS[d].charAt(0).toUpperCase()+JOURS[d].slice(1)+'</span><span>'+(on?h:'Fermé')+'</span></li>';}).join('');}
renderStatus();renderWeek('ah-week-m');renderWeek('ah-week-p');setInterval(renderStatus,60000);
})();

/* Secours menu mobile et recherche pour anciens iPhone (iOS 15 et avant, sans import maps) */
(function(){
if (window.__albonNavFallback) { return; }
window.__albonNavFallback = true;
function find(t, sel){ return t.closest ? t.closest(sel) : null; }
function setMenu(c, open){
c.classList.toggle('is-menu-open', open);
c.classList.toggle('has-modal-open', open);
document.documentElement.classList.toggle('has-modal-open', open);
var dlg = c.querySelector('.wp-block-navigation__responsive-dialog');
if (dlg) {
if (open) { dlg.setAttribute('aria-modal','true'); dlg.setAttribute('role','dialog'); }
else { dlg.removeAttribute('aria-modal'); dlg.removeAttribute('role'); }
}
}
document.addEventListener('click', function(e){
var t = e.target;
var openBtn = find(t, '.wp-block-navigation__responsive-container-open');
var closeBtn = find(t, '.wp-block-navigation__responsive-container-close');
if (openBtn || closeBtn) {
var nav = find(t, '.wp-block-navigation');
var c = nav ? nav.querySelector('.wp-block-navigation__responsive-container') : null;
if (!c) { return; }
var want = openBtn ? true : false;
setTimeout(function(){ if (c.classList.contains('is-menu-open') !== want) { setMenu(c, want); } }, 80);
return;
}
var link = find(t, '.wp-block-navigation__responsive-container.is-menu-open a');
if (link) {
var c2 = find(link, '.wp-block-navigation__responsive-container');
setTimeout(function(){ if (c2) { setMenu(c2, false); } }, 300);
}
var sBtn = find(t, '.wp-block-search__button');
if (sBtn) {
var blk = find(sBtn, '.wp-block-search');
if (blk) {
if (blk.classList.contains('wp-block-search__searchfield-hidden')) {
e.preventDefault();
setTimeout(function(){
if (blk.classList.contains('wp-block-search__searchfield-hidden')) {
blk.classList.remove('wp-block-search__searchfield-hidden');
sBtn.setAttribute('aria-expanded','true');
var input = blk.querySelector('.wp-block-search__input');
if (input) { input.removeAttribute('tabindex'); input.removeAttribute('aria-hidden'); input.focus(); }
}
}, 80);
}
}
}
}, true);
})();


(function(){
function init(){
var WEBHOOK_URL = 'secours';
var widget = document.getElementById('albon-chat-widget');
if (!widget) return;
var toggle = document.getElementById('albon-chat-toggle');
var closeBtn = document.getElementById('albon-chat-close');
var messagesEl = document.getElementById('albon-chat-messages');
var form = document.getElementById('albon-chat-form');
var input = document.getElementById('albon-chat-input');
var sendBtn = document.getElementById('albon-chat-send');
if (!toggle || !closeBtn || !messagesEl || !form || !input || !sendBtn) return;
var history = [];
var opened = false;
var welcomed = false;
function albonLinkify(el, text){
var re = /(https?:\/\/[^\s<>"')\]]+)/g;
var last = 0;
var m;
while ((m = re.exec(text)) !== null) {
if (m.index > last) { el.appendChild(document.createTextNode(text.slice(last, m.index))); }
var url = m[0].replace(/[.,;:!?\u2026]+$/, '');
var a = document.createElement('a');
a.href = url;
a.textContent = url;
a.target = '_blank';
a.rel = 'noopener noreferrer';
el.appendChild(a);
last = m.index + url.length;
re.lastIndex = last;
}
if (text.length > last) { el.appendChild(document.createTextNode(text.slice(last))); }
}
function addMessage(role, text){
var el = document.createElement('div');
el.className = 'albon-msg ' + (role === 'user' ? 'albon-msg-user' : 'albon-msg-bot');
if (role === 'user') { el.textContent = text; } else { albonLinkify(el, text); }
messagesEl.appendChild(el);
messagesEl.scrollTop = messagesEl.scrollHeight;
return el;
}
function showTyping(){
var el = document.createElement('div');
el.className = 'albon-msg-typing';
el.id = 'albon-chat-typing';
el.innerHTML = '<span></span><span></span><span></span>';
messagesEl.appendChild(el);
messagesEl.scrollTop = messagesEl.scrollHeight;
}
function hideTyping(){
var el = document.getElementById('albon-chat-typing');
if (el) el.remove();
}
function hideTeaser(){
var t = document.getElementById('albon-chat-teaser');
if (!t) { return; }
t.classList.remove('show');
setTimeout(function(){ t.hidden = true; }, 320);
}
function showWelcome(){
addMessage('bot', "Bonjour ! Je suis l'assistant virtuel de la mairie d'Albon. Posez-moi toutes vos questions sur la commune - ou choisissez une suggestion ci-dessous.");
addChips(false);
}
function resetChat(){
messagesEl.innerHTML = '';
history.length = 0;
input.value = '';
input.disabled = false;
sendBtn.disabled = false;
showWelcome();
input.focus();
}
function addChips(withReset){
var wrap = document.createElement('div');
wrap.className = 'albon-chips';
var qs = ["Horaires de la mairie", "Réservation de salles", "Horaires des commerces", "Balades et randonnées", "Histoire de la commune", "Que peut-on visiter à Albon ?"];
qs.forEach(function(q){
var b = document.createElement('button');
b.type = 'button';
b.textContent = q;
b.addEventListener('click', function(){
wrap.remove();
input.value = q;
form.dispatchEvent(new Event('submit', { cancelable: true }));
});
wrap.appendChild(b);
});
if (withReset) {
var rb = document.createElement('button');
rb.type = 'button';
rb.className = 'alb-reset';
rb.textContent = '\u21ba Recommencer';
rb.addEventListener('click', function(){ resetChat(); });
wrap.appendChild(rb);
}
messagesEl.appendChild(wrap);
messagesEl.scrollTop = messagesEl.scrollHeight;
}
function openChat(){
widget.classList.add('open');
hideTeaser();
opened = true;
if (!welcomed){
welcomed = true;
showWelcome();
}
setTimeout(function(){ input.focus(); }, 150);
}
function closeChat(){
widget.classList.remove('open');
opened = false;
}
toggle.addEventListener('click', function(){
if (opened) { closeChat(); } else { openChat(); }
});
closeBtn.addEventListener('click', closeChat);
var teaser = document.getElementById('albon-chat-teaser');
function dismissTeaser(){
try { sessionStorage.setItem('albonChatTeaser', '1'); } catch (e) {}
hideTeaser();
}
if (teaser) {
var teaserSeen = false;
try { teaserSeen = sessionStorage.getItem('albonChatTeaser') === '1'; } catch (e) {}
if (!teaserSeen) {
setTimeout(function(){
if (opened) { return; }
teaser.hidden = false;
setTimeout(function(){ teaser.classList.add('show'); }, 30);
setTimeout(function(){ if (!opened) { hideTeaser(); } }, 15000);
}, 3000);
}
teaser.addEventListener('click', function(ev){
var isClose = ev.target.id === 'albon-chat-teaser-close';
dismissTeaser();
if (!isClose) { openChat(); }
});
teaser.addEventListener('keydown', function(ev){
if (ev.key === 'Enter') { dismissTeaser(); openChat(); }
});
}
form.addEventListener('submit', function(e){
e.preventDefault();
var text = input.value.trim();
if (!text) return;
addMessage('user', text);
history.push({ role: 'user', content: text });
input.value = '';
input.disabled = true;
sendBtn.disabled = true;
showTyping();
if (!WEBHOOK_URL || WEBHOOK_URL.indexOf('REMPLACER') > -1) {
setTimeout(function(){
hideTyping();
addMessage('bot', "Ce service n'est pas encore activé. En attendant, contactez le secrétariat de la mairie au 04 75 03 12 71 ou par email à secretariat@mairie-albon.fr.");
input.disabled = false;
sendBtn.disabled = false;
input.focus();
}, 500);
return;
}
demanderAssistant(text, history)
.then(function(data){
var reply = (data && (data.reply || data.output || data.message || data.answer)) ||
"Désolé, je n'ai pas de réponse pour le moment.";
hideTyping();
addMessage('bot', reply);
addChips(true);
history.push({ role: 'assistant', content: reply });
})
.catch(function(){
hideTyping();
addMessage('bot', "Désolé, une erreur est survenue. Vous pouvez contacter le secrétariat au 04 75 03 12 71.");
addChips(true);
})
.finally(function(){
input.disabled = false;
sendBtn.disabled = false;
input.focus();
});
});
}
if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', init);
} else {
init();
}
})();


/* Téléphone (ajout du 18/12) : après l'envoi le clavier se ferme, et chaque réponse s'affiche à partir de son début. */
(function(){
function go(){
var w=document.getElementById('albon-chat-widget'),m=document.getElementById('albon-chat-messages'),f=document.getElementById('albon-chat-form'),i=document.getElementById('albon-chat-input');
if(!w||!m||!window.matchMedia||!matchMedia('(pointer: coarse)').matches)return;
if(i){i.focus=function(){};}
if(f&&i){f.addEventListener('submit',function(){setTimeout(function(){i.blur();},0);});}
if(window.visualViewport){var vv=window.visualViewport;var maj=function(){var o=vv.height<window.innerHeight*0.8;w.classList.toggle('albon-clavier',o);w.style.setProperty('--albon-vv-h',vv.height+'px');w.style.setProperty('--albon-vv-top',vv.offsetTop+'px');};vv.addEventListener('resize',maj);vv.addEventListener('scroll',maj);}
var derniere=null;
new MutationObserver(function(l){l.forEach(function(r){r.addedNodes.forEach(function(n){if(n.nodeType===1&&n.classList.contains('albon-msg-bot')&&!n.classList.contains('albon-msg-typing')&&!n.querySelector('.albon-chat-typing'))derniere=n;});});
if(derniere){var b=derniere;derniere=null;requestAnimationFrame(function(){m.scrollTop=m.scrollTop+b.getBoundingClientRect().top-m.getBoundingClientRect().top-8;});}
}).observe(m,{childList:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
})();
