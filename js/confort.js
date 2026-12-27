// confort.js - Ergonomie, qualité, organisation inspirées d'applis courantes (v2.58)
//
// 1. Appui long sur une ligne de la liste : aperçu de la fiche (parties résumées, avis, photo) sans l'ouvrir.
// 2. Visionneuse de photos : glisser d'une photo à l'autre, pincer ou toucher deux fois pour zoomer,
//    glisser vers le bas pour fermer, « Partager » (Teams, mail…).
// 3. Menus par le bas de l'écran : le menu ⋯ de la fiche et ses outils montent du bas, à portée de
//    pouce, et se ferment en touchant à côté ou en glissant vers le bas.
// 4. Fiche terminée protégée : après « Terminé », toucher une case demande confirmation avant de modifier.
// 5. « Seulement ce qui manque » : la fiche ne montre plus que les cases à compléter.
// 6. Avancement : pastille sur l'icône de l'appli (fiches restantes de la mission ouverte), anneau sur
//    les cartes de mission de l'accueil.

// ————————————————————————————————————————————
// 1. Aperçu par appui long
// ————————————————————————————————————————————

var APERCU_DELAI = 480;
var _apercuAppui = null, _apercuBloqueClic = 0;

function apercuHtml(typeId, idx) {
  var m = getCurrentMission(), t = getInstallationType(typeId), inst = m && m.installations[typeId] && m.installations[typeId][idx];
  if (!t || !inst) return '';
  var st = installationStatus(t, inst), titre = overviewRowTitle({ type: t, inst: inst, idx: idx });
  var lieu = [inst.data.batiment, inst.data.niveau].filter(Boolean).join(' · ');
  var h = '<div class="apercu-voile" onclick="if(event.target===this)apercuFermer();"><div class="apercu" role="dialog" aria-label="Aperçu de la fiche">' +
    '<div class="bs-poignee"></div><div class="apercu-type">' + escapeHtml(t.label) + (lieu ? ' · ' + escapeHtml(lieu) : '') + '</div>' +
    '<div class="apercu-titre">' + escapeHtml(titre) + '</div>' +
    '<div class="overview-row-status ' + st.cls + '">' + escapeHtml(st.text) + '</div>';
  var champPhoto = (t.fields || []).filter(function (f) { return f.type === 'photo'; })[0];
  var photo = champPhoto && Array.isArray(inst.data[champPhoto.key]) && inst.data[champPhoto.key][0];
  var parties = '';
  try {
    var steps = WIZARD_STEPS[t.id] || [];
    gwVisibleStepIndices(t.id, inst).forEach(function (i) {
      var r = typeof fpgResume === 'function' ? fpgResume(t, steps[i], inst) : '';
      if (r) parties += '<div class="apercu-partie"><b>' + escapeHtml(steps[i].title) + '</b><span>' + escapeHtml(r) + '</span></div>';
    });
  } catch (e) { parties = ''; }
  h += '<div class="apercu-corps">' + (photo ? '<img class="apercu-photo" data-photo-src="' + escapeHtml(photo.id) + '" alt="">' : '') +
    '<div class="apercu-parties">' + (parties || '<p class="subtitle">Rien de saisi pour l’instant.</p>') + '</div></div>';
  if (inst.data._aRevoir) h += '<div class="overview-row-revoir">' + GS_REVOIR_ICON + ' À revoir</div>';
  h += '<div class="row apercu-boutons"><button type="button" class="btn btn-gray" onclick="apercuFermer();">Fermer</button>' +
    '<button type="button" class="btn btn-primary" onclick="apercuFermer();openOverviewInstallation(\'' + typeId + '\',' + idx + ');">Ouvrir la fiche ' + ICONS.chevronRight + '</button></div>';
  return h + '</div></div>';
}

function apercuOuvrir(typeId, idx) {
  apercuFermer();
  var html = apercuHtml(typeId, idx);
  if (!html) return;
  var el = document.createElement('div');
  el.id = 'apercu-root';
  el.innerHTML = html;
  document.body.appendChild(el);
  if (typeof hydratePhotoThumbnails === 'function') hydratePhotoThumbnails();
  bsGlisserPourFermer(el.querySelector('.apercu'), apercuFermer);
}

function apercuFermer() {
  var el = document.getElementById('apercu-root');
  if (el) el.remove();
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('touchstart', function (e) {
    clearTimeout(_apercuAppui && _apercuAppui.t);
    _apercuAppui = null;
    if (state.view !== 'mission-detail' || state.sgActif || !e.touches || e.touches.length !== 1) return;
    var row = e.target && e.target.closest && e.target.closest('.overview-row[data-t]');
    if (!row || e.target.closest('button, .gl-actions')) return;
    var a = { x: e.touches[0].clientX, y: e.touches[0].clientY, row: row };
    a.t = setTimeout(function () {
      if (_apercuAppui !== a) return;
      _apercuAppui = null;
      _apercuBloqueClic = Date.now();
      apercuOuvrir(row.getAttribute('data-t'), +row.getAttribute('data-i'));
    }, APERCU_DELAI);
    _apercuAppui = a;
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    var a = _apercuAppui;
    if (!a || !e.touches || !e.touches.length) return;
    if (Math.abs(e.touches[0].clientX - a.x) > 10 || Math.abs(e.touches[0].clientY - a.y) > 10) { clearTimeout(a.t); _apercuAppui = null; }
  }, { passive: true });
  document.addEventListener('touchend', function () { if (_apercuAppui) { clearTimeout(_apercuAppui.t); _apercuAppui = null; } }, { passive: true });
  // Menu du navigateur sur appui long (Android) ou clic droit (ordinateur) : l'aperçu à la place
  document.addEventListener('contextmenu', function (e) {
    var row = state.view === 'mission-detail' && e.target && e.target.closest && e.target.closest('.overview-row[data-t]');
    if (!row) return;
    e.preventDefault();
    if (Date.now() - _apercuBloqueClic < 1000) return;
    apercuOuvrir(row.getAttribute('data-t'), +row.getAttribute('data-i'));
  });
  document.addEventListener('click', function (e) {
    if (Date.now() - _apercuBloqueClic < 700 && e.target.closest && e.target.closest('.overview-row')) {
      e.stopPropagation(); e.preventDefault();
    }
  }, true);
}

// ————————————————————————————————————————————
// 2. Visionneuse de photos
// ————————————————————————————————————————————

var _vis = null; // { ids, pos, z, tx, ty }

// Photos voisines de celle touchée : la même galerie de la fiche, sinon elle seule
function visPhotosAutour(id) {
  // Les vignettes affichées n'ont plus data-photo-src (retiré une fois chargées) : on lit l'id dans leur onclick
  var idDe = function (img) { var r = /openPhotoViewer\('([^']+)'\)/.exec(img.getAttribute('onclick') || ''); return r ? r[1] : img.getAttribute('data-photo-src'); };
  var galeries = document.querySelectorAll('#app .photo-gallery'), ids = [];
  for (var g = 0; g < galeries.length && !ids.length; g++) {
    var liste = [];
    galeries[g].querySelectorAll('img').forEach(function (x) { var v = idDe(x); if (v && liste.indexOf(v) === -1) liste.push(v); });
    if (liste.indexOf(id) > -1) ids = liste;
  }
  return ids.length ? ids : [id];
}

function visUrl(id) {
  if (_photoObjectUrlCache[id]) return Promise.resolve(_photoObjectUrlCache[id]);
  return getPhotoBlob(id).then(function (blob) {
    if (!blob) return '';
    return (_photoObjectUrlCache[id] = URL.createObjectURL(blob));
  });
}

function visOuvrir(id) {
  var root = document.getElementById('photo-viewer-root');
  if (!root) return;
  _vis = { ids: visPhotosAutour(id), pos: 0, z: 1, tx: 0, ty: 0 };
  _vis.pos = Math.max(0, _vis.ids.indexOf(id));
  var partage = !!(navigator.share && navigator.canShare);
  root.innerHTML = '<div class="vis" role="dialog" aria-label="Photo">' +
    '<div class="vis-haut"><span class="vis-compte"></span>' +
    (partage ? '<button type="button" class="vis-btn" onclick="visPartager();">Partager</button>' : '') +
    '<button type="button" class="vis-btn vis-fermer" aria-label="Fermer" onclick="closePhotoViewer();">✕</button></div>' +
    '<div class="vis-scene"><img class="vis-img" alt=""></div>' +
    '<button type="button" class="vis-fleche vis-prec" aria-label="Photo précédente" onclick="visAller(-1);">‹</button>' +
    '<button type="button" class="vis-fleche vis-suiv" aria-label="Photo suivante" onclick="visAller(1);">›</button></div>';
  visGestes(root.querySelector('.vis-scene'));
  visAfficher();
}

function visAfficher() {
  var root = document.getElementById('photo-viewer-root');
  if (!_vis || !root) return;
  var id = _vis.ids[_vis.pos], n = _vis.ids.length;
  _vis.z = 1; _vis.tx = 0; _vis.ty = 0;
  visTransform();
  root.querySelector('.vis-compte').textContent = n > 1 ? (_vis.pos + 1) + ' / ' + n : '';
  root.querySelector('.vis-prec').hidden = _vis.pos === 0;
  root.querySelector('.vis-suiv').hidden = _vis.pos >= n - 1;
  visUrl(id).then(function (url) { var img = root.querySelector('.vis-img'); if (img && _vis && _vis.ids[_vis.pos] === id) img.src = url; });
}

function visAller(sens) {
  if (!_vis) return;
  var p = _vis.pos + sens;
  if (p < 0 || p >= _vis.ids.length) return;
  _vis.pos = p;
  visAfficher();
}

function visTransform(dy) {
  var img = document.querySelector('#photo-viewer-root .vis-img'), fond = document.querySelector('#photo-viewer-root .vis');
  if (!img || !_vis) return;
  img.style.transform = 'translate(' + _vis.tx + 'px,' + (_vis.ty + (dy || 0)) + 'px) scale(' + _vis.z + ')';
  if (fond) fond.style.backgroundColor = 'rgba(8,12,20,' + Math.max(0.35, 0.96 - Math.abs(dy || 0) / 400) + ')';
}

function visPartager() {
  if (!_vis) return;
  var id = _vis.ids[_vis.pos], leg = typeof photoLegendePourId === 'function' ? photoLegendePourId(id) : null; // v2.62 (js/sur-site.js)
  (leg ? photoBlobLegendee(id, leg) : getPhotoBlob(id)).then(function (blob) {
    if (!blob) return;
    var f = new File([blob], 'photo-' + (_vis.pos + 1) + '.jpg', { type: blob.type || 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(function () {});
  });
}

// Un doigt : glisser (photo suivante, précédente, ou vers le bas pour fermer) ; zoomée : déplacer.
// Deux doigts : pincer. Deux touchers rapides : zoom ×2 ou retour.
function visGestes(scene) {
  var g = null, dernierToucher = 0;
  var ecart = function (t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); };
  scene.addEventListener('touchstart', function (e) {
    if (!_vis) return;
    if (e.touches.length === 2) g = { pince: true, d: ecart(e.touches), z: _vis.z };
    else if (e.touches.length === 1) {
      var maintenant = Date.now();
      if (maintenant - dernierToucher < 300) { _vis.z = _vis.z > 1 ? 1 : 2; _vis.tx = 0; _vis.ty = 0; visTransform(); g = null; dernierToucher = 0; return; }
      dernierToucher = maintenant;
      g = { x: e.touches[0].clientX, y: e.touches[0].clientY, tx: _vis.tx, ty: _vis.ty, dx: 0, dy: 0 };
    }
  }, { passive: true });
  scene.addEventListener('touchmove', function (e) {
    if (!g || !_vis) return;
    e.preventDefault();
    if (g.pince && e.touches.length === 2) { _vis.z = Math.max(1, Math.min(5, g.z * ecart(e.touches) / g.d)); visTransform(); return; }
    if (g.pince || e.touches.length !== 1) return;
    g.dx = e.touches[0].clientX - g.x; g.dy = e.touches[0].clientY - g.y;
    if (_vis.z > 1) { _vis.tx = g.tx + g.dx; _vis.ty = g.ty + g.dy; visTransform(); return; }
    if (Math.abs(g.dy) > Math.abs(g.dx)) { _vis.tx = 0; visTransform(Math.max(0, g.dy)); }
    else { _vis.tx = g.dx; visTransform(); }
  }, { passive: false });
  scene.addEventListener('touchend', function () {
    if (!g || !_vis) { g = null; return; }
    var x = g; g = null;
    if (x.pince) { if (_vis.z <= 1.05) { _vis.z = 1; _vis.tx = 0; _vis.ty = 0; visTransform(); } return; }
    if (_vis.z > 1) return;
    if (x.dy > 110 && Math.abs(x.dy) > Math.abs(x.dx)) { closePhotoViewer(); return; }
    if (x.dx < -70 && _vis.pos < _vis.ids.length - 1) { visAller(1); return; }
    if (x.dx > 70 && _vis.pos > 0) { visAller(-1); return; }
    _vis.tx = 0; visTransform();
  }, { passive: true });
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('keydown', function (e) {
    if (!_vis) return;
    if (e.key === 'Escape') closePhotoViewer();
    else if (e.key === 'ArrowRight') visAller(1);
    else if (e.key === 'ArrowLeft') visAller(-1);
  });
}

// ————————————————————————————————————————————
// 3. Menus par le bas de l'écran
// ————————————————————————————————————————————

function bsFermerMenuFiche() { state.ficheMenu = null; render(); }
function bsFermerPlus() { state.outilFiche = null; state.ncOuvert = null; state.noteOuverte = null; render(); }

// Feuille qui se ferme en la glissant vers le bas (depuis sa poignée ou son haut)
function bsGlisserPourFermer(feuille, fermer) {
  if (!feuille || feuille._bsGlisser) return;
  feuille._bsGlisser = true;
  var g = null;
  feuille.addEventListener('touchstart', function (e) {
    var haut = e.touches.length === 1 && (e.target.closest('.bs-poignee') || (feuille.scrollTop <= 0 && e.touches[0].clientY - feuille.getBoundingClientRect().top < 56));
    g = haut ? { y: e.touches[0].clientY, dy: 0 } : null;
  }, { passive: true });
  feuille.addEventListener('touchmove', function (e) {
    if (!g) return;
    g.dy = Math.max(0, e.touches[0].clientY - g.y);
    if (g.dy > 4) { e.preventDefault(); feuille.style.transition = 'none'; feuille.style.transform = 'translateY(' + g.dy + 'px)'; }
  }, { passive: false });
  feuille.addEventListener('touchend', function () {
    if (!g) return;
    var dy = g.dy; g = null;
    feuille.style.transition = ''; feuille.style.transform = '';
    if (dy > 90) fermer();
  }, { passive: true });
}

function bsApresRendu() {
  var menu = document.querySelector('#app .fiche-menu');
  if (menu && !menu.classList.contains('bs-feuille')) {
    menu.classList.add('bs-feuille');
    menu.insertAdjacentHTML('afterbegin', '<div class="bs-poignee"></div>');
    menu.insertAdjacentHTML('beforebegin', '<div class="bs-voile" onclick="bsFermerMenuFiche();"></div>');
    bsGlisserPourFermer(menu, bsFermerMenuFiche);
  }
  var plus = document.querySelector('#app .outils-fiche.ouvert .outils-fiche-contenu');
  if (plus && !plus.classList.contains('bs-feuille')) {
    plus.classList.add('bs-feuille');
    plus.insertAdjacentHTML('afterbegin', '<div class="bs-poignee"></div><div class="bs-titre">' + plus.getAttribute('data-titre') + '</div>');
    plus.insertAdjacentHTML('beforebegin', '<div class="bs-voile" onclick="bsFermerPlus();"></div>');
    bsGlisserPourFermer(plus, bsFermerPlus);
  }
  var feuille = document.querySelector('#app .nav-feuille'); // menu ⋯ et notes de la mission (js/navigation.js)
  if (feuille) bsGlisserPourFermer(feuille, navFermerDessus);
  document.body.classList.toggle('bs-ouverte', !!(menu || plus || feuille));
}

// ————————————————————————————————————————————
// 4. Fiche terminée protégée
// ————————————————————————————————————————————

// Clé de la fiche ouverte ; state.ficheModifiable = clé de la fiche déverrouillée (jusqu'à la quitter)
function protCle() { return state.currentMissionId + '|' + state.currentTypeId + '|' + state.currentInstIndex; }

function protInst() {
  var m = getCurrentMission();
  return m && m.installations[state.currentTypeId] ? m.installations[state.currentTypeId][state.currentInstIndex] : null;
}

function protActive() {
  if (state.view !== 'installation-form') return false;
  var inst = protInst();
  return !!(inst && inst.data._termine && state.ficheModifiable !== protCle());
}

function protBandeauHtml(typeId, inst) {
  if (!inst || !inst.data._termine) return '';
  if (state.ficheModifiable === protCle()) {
    return '<div class="prot-bandeau ouvert">Fiche terminée, modifications autorisées' +
      '<button type="button" class="fpg-lien" onclick="state.ficheModifiable=null;render();">Protéger</button></div>';
  }
  return '<div class="prot-bandeau">' + ICONS.check + ' Fiche terminée : protégée des changements involontaires' +
    '<button type="button" class="fpg-lien" onclick="state.ficheModifiable=protCle();render();">Modifier</button></div>';
}

function protDemander() {
  if (!confirm('Cette fiche est terminée. La modifier quand même ?')) return false;
  state.ficheModifiable = protCle();
  return true;
}

// Ce qui reste libre sur une fiche protégée : ouvrir ou fermer une partie, les liens d'aide, les photos à regarder
var PROT_ZONE = '.fpg-partie, .wizard-content';
var PROT_LIBRE = '.pl-tuile, .fpg-tete, .fpg-lien, summary, details.cas-tranche, .photo-thumb img, a';

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('click', function (e) {
    if (!protActive() || !e.target.closest) return;
    var cible = e.target.closest('button, label, [onclick], input, select, textarea');
    if (!cible || !cible.closest(PROT_ZONE) || cible.closest(PROT_LIBRE)) return;
    e.preventDefault(); e.stopPropagation();
    if (protDemander()) { render(); }
  }, true);
  document.addEventListener('focusin', function (e) {
    var el = e.target;
    if (!protActive() || !el || !el.matches || !el.matches('input, select, textarea') || !el.closest(PROT_ZONE)) return;
    el.blur();
    if (protDemander()) {
      render();
      var cle = el.closest('[data-cle]') && el.closest('[data-cle]').getAttribute('data-cle');
      var nouv = cle && document.querySelector('#app [data-cle="' + cle + '"] input, #app [data-cle="' + cle + '"] select, #app [data-cle="' + cle + '"] textarea');
      if (nouv) nouv.focus();
    }
  }, true);
}

// ————————————————————————————————————————————
// 5. Seulement ce qui manque
// ————————————————————————————————————————————

function smBoutonHtml(t, inst) {
  var n = typeof ficheManques === 'function' ? ficheManques(t.id, inst).length : 0;
  if (state.seulManque) return '<button type="button" class="fpg-lien sm-actif" onclick="smBasculer(false);">Toute la fiche</button>';
  return n ? '<button type="button" class="fpg-lien" onclick="smBasculer(true);">Seulement ce qui manque (' + n + ')</button>' : '';
}

function smBasculer(actif) {
  state.seulManque = !!actif;
  if (actif && typeof fpgToutDeplier === 'function') fpgToutDeplier(true); else render();
  window.scrollTo(0, 0);
}

// Case calculée qui aide à remplir une case manquante : montrée avec elle (avis de la CTA choisi à la
// main sans son critère calculé, visite de démonstration du 2026-12-14)
var SM_AIDES = { avis: ['avis_critere'] };

function smApresRendu() {
  var app = document.getElementById('app');
  if (!app) return;
  var actif = !!state.seulManque && state.view === 'installation-form';
  app.classList.toggle('seul-manque', actif);
  if (!actif) return;
  var inst = protInst(), manques = inst ? ficheManques(state.currentTypeId, inst) : [];
  var cles = {}, parties = {};
  manques.forEach(function (f) {
    if (f.key) cles[f.key] = true;
    (SM_AIDES[f.key] || []).forEach(function (k) { cles[k] = true; });
    if (typeof f.stepIdx === 'number') parties[f.stepIdx] = true;
  });
  app.querySelectorAll('.fpg-partie').forEach(function (p) {
    var i = +String(p.id).replace('fpg-partie-', '');
    p.classList.toggle('sm-cache', !parties[i]);
  });
  app.querySelectorAll('.fpg-partie [data-cle]').forEach(function (c) { c.classList.toggle('sm-cache', !cles[c.getAttribute('data-cle')]); });
  if (!manques.length && !app.querySelector('.sm-fini')) {
    var outils = app.querySelector('.fpg-outils');
    if (outils) outils.insertAdjacentHTML('afterend', '<div class="card sm-fini">' + ICONS.check + ' Plus rien à compléter dans cette fiche.</div>');
  }
}

// ————————————————————————————————————————————
// 6. Avancement : pastille sur l'icône, anneau sur l'accueil
// ————————————————————————————————————————————

function avancementMission(m) {
  var total = 0, faits = 0;
  Object.keys((m && m.installations) || {}).forEach(function (typeId) {
    var t = getInstallationType(typeId);
    if (!t) return;
    (m.installations[typeId] || []).forEach(function (inst) {
      total++;
      if (installationStatus(t, inst).state === 'done') faits++;
    });
  });
  return { total: total, faits: faits, reste: total - faits };
}

function anneauHtml(pct) {
  var r = 17, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct));
  return '<span class="anneau" title="' + p + ' % terminé"><svg viewBox="0 0 40 40" aria-hidden="true">' +
    '<circle cx="20" cy="20" r="' + r + '" class="anneau-fond"/>' +
    '<circle cx="20" cy="20" r="' + r + '" class="anneau-plein' + (p >= 100 ? ' fini' : '') + '" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + (c * (1 - p / 100)).toFixed(1) + '"/>' +
    '</svg><span class="anneau-txt">' + (p >= 100 ? '✓' : p + '%') + '</span></span>';
}

var _pastille = { t: null, val: null };
function pastilleMaj() {
  if (typeof navigator === 'undefined' || !navigator.setAppBadge) return;
  clearTimeout(_pastille.t);
  _pastille.t = setTimeout(function () {
    var m = getCurrentMission(), n = m && !m.archived ? avancementMission(m).reste : 0;
    if (n === _pastille.val) return;
    _pastille.val = n;
    (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(function () {});
  }, 800);
}

// ————————————————————————————————————————————
// Branchements
// ————————————————————————————————————————————

function confortApresRendu() {
  if (typeof document === 'undefined') return;
  if (state.view !== 'installation-form') { state.ficheModifiable = null; state.seulManque = false; }
  if (state.view !== 'mission-detail') apercuFermer();
  if (state._confortFiche !== protCle()) { // autre fiche : protégée de nouveau, fiche entière
    if (state._confortFiche) { state.ficheModifiable = null; state.seulManque = false; }
    state._confortFiche = protCle();
  }
  bsApresRendu();
  smApresRendu();
  document.body.classList.toggle('fiche-protegee', protActive());
  pastilleMaj();
}

(function () {
  // « Terminé » : la fiche est marquée terminée (sauf si des cases manquent et qu'on revient les compléter)
  if (typeof finishInstallation === 'function') {
    var baseFin = finishInstallation;
    finishInstallation = function (typeId, goNext, force) {
      var m = getCurrentMission(), inst = m && m.installations[typeId] && m.installations[typeId][state.currentInstIndex];
      var bloque = !force && inst && typeof ficheManques === 'function' && ficheManques(typeId, inst).length;
      if (inst && !bloque) inst.data._termine = Date.now();
      return baseFin.apply(this, arguments);
    };
  }
  if (typeof openPhotoViewer === 'function') {
    openPhotoViewer = function (id) { visOuvrir(id); };
    var baseFermer = closePhotoViewer;
    closePhotoViewer = function () { _vis = null; return baseFermer.apply(this, arguments); };
  }
})();
