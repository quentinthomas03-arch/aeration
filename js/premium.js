// premium.js - Appli sur site : appareil photo intégré, lampe, glisser une ligne de la liste, raccourcis de
// l'icône, retours visuels (v2.57)
//
// 1. Appareil photo dans l'appli : l'appareil reste ouvert, chaque photo est rangée aussitôt dans la fiche,
//    lampe, zoom à deux doigts, « Fiche suivante › » sans quitter la prise de vue. Le « + » (galerie ou
//    appareil de la tablette) reste là, et sert aussi si l'appareil ne peut pas s'ouvrir dans l'appli.
// 2. Liste de la mission : glisser une ligne vers la gauche montre « À revoir », « Non contrôlée »,
//    « Dupliquer » ; vers la droite, la place sur le plan (seulement si la mission a un plan).
// 3. Raccourcis sur l'icône (manifest.json) : « Reprendre la dernière fiche », « Nouvelle mission ».
// 4. Retours visuels : coche animée quand une partie se complète, glissement d'une fiche à l'autre,
//    « Enregistré » discret après une saisie. Rien de tout cela si l'appareil demande moins d'animations.
// 5. Lampe de poche d'un toucher dans l'en-tête de la fiche (écran tactile, lampe pilotable).

// ————————————————————————————————————————————
// Commun
// ————————————————————————————————————————————

function camDisponible() {
  return typeof navigator !== 'undefined' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) &&
    (typeof window === 'undefined' || window.isSecureContext !== false);
}

function premiumTactile() {
  try { return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); } catch (e) { return false; }
}

function premiumMoinsAnime() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
}

// Premier champ photo d'un type d'installation (ou null)
function premiumChampPhoto(typeId) {
  var t = typeof getInstallationType === 'function' ? getInstallationType(typeId) : null;
  var f = t && (t.fields || []).filter(function (x) { return x.type === 'photo'; })[0];
  return f ? f.key : null;
}

// Fiche suivante dans l'ordre de la liste qui a un champ photo (ou null)
function camSuivante(typeId, idx) {
  var m = getCurrentMission(), items = m ? overviewOrderedItems(m) : [], pos = -1;
  items.forEach(function (it, i) { if (it.type.id === typeId && it.idx === idx) pos = i; });
  if (pos === -1) return null;
  for (var i = pos + 1; i < items.length; i++) if (premiumChampPhoto(items[i].type.id)) return items[i];
  return null;
}

function premiumToast(texte, cls) {
  if (typeof document === 'undefined') return;
  var el = document.getElementById('premium-toast');
  if (!el) { el = document.createElement('div'); el.id = 'premium-toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.className = 'premium-toast ' + (cls || '');
  el.textContent = texte;
  void el.offsetWidth;
  el.classList.add('visible');
  clearTimeout(el._t);
  el._t = setTimeout(function () { el.classList.remove('visible'); }, cls === 'enregistre' ? 1100 : 2600);
}

// ————————————————————————————————————————————
// 1. Appareil photo intégré
// ————————————————————————————————————————————

var _cam = null; // { typeId, idx, key, flux, piste, lampe, zoom, zoomMat, el }

function camBoutonHtml(typeId, key) {
  if (!camDisponible()) return '';
  return '<button type="button" class="photo-cam-btn" title="Appareil photo (reste ouvert, lampe, fiche suivante)" aria-label="Appareil photo" ' +
    'onclick="camOuvrir(\'' + typeId + '\',\'' + key + '\');">' + ICONS.camera + '</button>';
}

function camInst() {
  var m = getCurrentMission();
  return _cam && m && m.installations[_cam.typeId] ? m.installations[_cam.typeId][_cam.idx] : null;
}

function camOuvrir(typeId, key) {
  if (_cam) return;
  lampeEteindre();
  _cam = { typeId: typeId, idx: state.currentInstIndex, key: key, flux: null, piste: null, lampe: false, zoom: 1, zoomMat: null };
  var el = document.createElement('div');
  el.className = 'cam';
  el.id = 'cam';
  el.innerHTML = '<div class="cam-haut"><div class="cam-titre"></div><button type="button" class="cam-fermer" aria-label="Fermer l’appareil photo" onclick="camFermer();">✕</button></div>' +
    '<div class="cam-vue"><video playsinline muted autoplay></video><div class="cam-eclair"></div><div class="cam-msg"></div></div>' +
    '<div class="cam-bas"><div class="cam-vignettes"></div>' +
    '<div class="cam-commandes"><button type="button" class="cam-lampe" aria-label="Lampe" hidden onclick="camLampe();">' + LAMPE_ICON + '</button>' +
    '<button type="button" class="cam-declencheur" aria-label="Prendre la photo" onclick="camPrendre();"></button>' +
    '<button type="button" class="cam-suivante" onclick="camFicheSuivante();">Fiche suivante ›</button></div></div>';
  document.body.appendChild(el);
  document.body.classList.add('cam-ouverte');
  _cam.el = el;
  camVueZoom(el.querySelector('.cam-vue'));
  camMaj();
  navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } })
    .then(function (flux) {
      if (!_cam) { flux.getTracks().forEach(function (p) { p.stop(); }); return; }
      _cam.flux = flux;
      _cam.piste = flux.getVideoTracks()[0];
      var v = el.querySelector('video');
      v.srcObject = flux;
      var cap = _cam.piste && _cam.piste.getCapabilities ? _cam.piste.getCapabilities() : {};
      if (cap.torch) el.querySelector('.cam-lampe').hidden = false;
      if (cap.zoom && cap.zoom.max > cap.zoom.min) _cam.zoomMat = { min: cap.zoom.min, max: Math.min(cap.zoom.max, 8) };
    })
    .catch(function () {
      if (!_cam) return;
      el.querySelector('.cam-msg').textContent = 'L’appareil photo ne s’ouvre pas dans l’appli (autorisation refusée ou appareil occupé). Fermez et utilisez le bouton + de la fiche.';
      el.querySelector('.cam-declencheur').disabled = true;
    });
}

function camFermer() {
  if (!_cam) return;
  if (_cam.flux) _cam.flux.getTracks().forEach(function (p) { p.stop(); });
  if (_cam.el) _cam.el.remove();
  document.body.classList.remove('cam-ouverte');
  _cam = null;
  render();
}

// Titre, vignettes de la fiche visée, déclencheur (2 photos au plus par fiche), bouton « Fiche suivante »
function camMaj() {
  if (!_cam || !_cam.el) return;
  var el = _cam.el, inst = camInst(), t = getInstallationType(_cam.typeId);
  var titre = t ? t.label : '';
  if (inst && typeof overviewRowTitle === 'function') titre += ' — ' + overviewRowTitle({ type: t, inst: inst, idx: _cam.idx });
  el.querySelector('.cam-titre').textContent = titre;
  var photos = inst && Array.isArray(inst.data[_cam.key]) ? inst.data[_cam.key] : [];
  var plein = photos.length >= PHOTO_MAX_PER_INSTALLATION;
  var vig = '';
  photos.forEach(function (p) { vig += '<img class="cam-vignette" data-photo-src="' + escapeHtml(p.id) + '" alt="">'; });
  vig += '<span class="cam-compte' + (plein ? ' plein' : '') + '">' + photos.length + ' / ' + PHOTO_MAX_PER_INSTALLATION +
    (plein ? ' — fiche complète' : '') + '</span>';
  el.querySelector('.cam-vignettes').innerHTML = vig;
  if (typeof hydratePhotoThumbnails === 'function') hydratePhotoThumbnails();
  var dec = el.querySelector('.cam-declencheur');
  if (!el.querySelector('.cam-msg').textContent) dec.disabled = plein;
  var suiv = camSuivante(_cam.typeId, _cam.idx);
  var bs = el.querySelector('.cam-suivante');
  bs.hidden = !suiv;
  bs.classList.toggle('appel', plein);
}

function camPrendre() {
  if (!_cam || !_cam.el) return;
  var v = _cam.el.querySelector('video'), inst = camInst();
  if (!inst || !v.videoWidth) return;
  var photos = Array.isArray(inst.data[_cam.key]) ? inst.data[_cam.key] : [];
  if (photos.length >= PHOTO_MAX_PER_INSTALLATION) return;
  // Zoom sans optique : on garde le centre de l'image, comme à l'écran
  var z = _cam.zoomMat ? 1 : _cam.zoom, sw = v.videoWidth / z, sh = v.videoHeight / z;
  var echelle = Math.min(1, PHOTO_MAX_DIMENSION / Math.max(sw, sh));
  var c = document.createElement('canvas');
  c.width = Math.round(sw * echelle); c.height = Math.round(sh * echelle);
  c.getContext('2d').drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, c.width, c.height);
  var eclair = _cam.el.querySelector('.cam-eclair');
  eclair.classList.remove('flash'); void eclair.offsetWidth; eclair.classList.add('flash');
  var cible = { typeId: _cam.typeId, idx: _cam.idx, key: _cam.key }, m = getCurrentMission();
  c.toBlob(function (blob) {
    if (!blob) { alert(photoErreurTexte()); return; }
    var id = generatePhotoId();
    savePhotoBlob(id, blob).then(function () {
      var it = (m.installations[cible.typeId] || []).indexOf(inst) !== -1 ? inst : null; // fiche supprimée entre-temps
      if (!it) { deletePhotoBlob(id); return; }
      var ph = Array.isArray(it.data[cible.key]) ? it.data[cible.key] : [];
      if (ph.length >= PHOTO_MAX_PER_INSTALLATION) { deletePhotoBlob(id); return; }
      it.data[cible.key] = ph.concat([{ id: id }]);
      touchInstallation(it);
      persistMissions();
      render();
      camMaj();
      if (typeof photoQualiteVerifier === 'function' && state.currentTypeId === cible.typeId && state.currentInstIndex === cible.idx) photoQualiteVerifier(cible.typeId, cible.key, [id]);
    }).catch(function (err) { alert(photoErreurTexte(err)); }); // mémoire pleine : dit tout de suite (audit du 2026-12-24)
  }, 'image/jpeg', PHOTO_JPEG_QUALITY);
}

function camFicheSuivante() {
  if (!_cam) return;
  var it = camSuivante(_cam.typeId, _cam.idx);
  if (!it) return;
  gsAllerFiche(it.type.id, it.idx);
  _cam.typeId = it.type.id; _cam.idx = it.idx; _cam.key = premiumChampPhoto(it.type.id);
  camMaj();
}

function camLampe() {
  if (!_cam || !_cam.piste) return;
  _cam.lampe = !_cam.lampe;
  _cam.piste.applyConstraints({ advanced: [{ torch: _cam.lampe }] }).catch(function () { _cam.lampe = false; });
  _cam.el.querySelector('.cam-lampe').classList.toggle('actif', _cam.lampe);
}

// Zoom à deux doigts : optique si l'appareil le permet, sinon agrandissement du centre (repris à la prise)
function camVueZoom(vue) {
  var depart = null;
  var ecart = function (e) { var a = e.touches[0], b = e.touches[1]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); };
  vue.addEventListener('touchstart', function (e) { if (e.touches.length === 2 && _cam) depart = { d: ecart(e), z: _cam.zoom }; }, { passive: true });
  vue.addEventListener('touchmove', function (e) {
    if (!depart || e.touches.length !== 2 || !_cam) return;
    e.preventDefault();
    var min = _cam.zoomMat ? _cam.zoomMat.min : 1, max = _cam.zoomMat ? _cam.zoomMat.max : 4;
    _cam.zoom = Math.max(min, Math.min(max, depart.z * ecart(e) / depart.d));
    if (_cam.zoomMat && _cam.piste) _cam.piste.applyConstraints({ advanced: [{ zoom: _cam.zoom }] }).catch(function () {});
    else vue.querySelector('video').style.transform = 'scale(' + _cam.zoom + ')';
  }, { passive: false });
  vue.addEventListener('touchend', function (e) { if (e.touches.length < 2) depart = null; }, { passive: true });
}

// ————————————————————————————————————————————
// 5. Lampe de poche dans l'en-tête de la fiche
// ————————————————————————————————————————————

var LAMPE_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2h6l-1 6h-4z"/><path d="M10 8h4v13a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1z"/><path d="M12 12v3"/></svg>';
var _lampe = { flux: null, allumee: false, indispo: false };

function lampeBoutonHtml() {
  if (_lampe.indispo || !camDisponible() || !premiumTactile()) return '';
  return '<button type="button" class="btn btn-gray btn-small lampe-btn' + (_lampe.allumee ? ' active' : '') + '" aria-pressed="' + _lampe.allumee + '" ' +
    'title="Lampe de poche" aria-label="Lampe de poche" onclick="lampeBasculer();">' + LAMPE_ICON + '</button>';
}

function lampeBasculer() {
  if (_lampe.allumee) { lampeEteindre(); render(); return; }
  navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } }).then(function (flux) {
    var piste = flux.getVideoTracks()[0], cap = piste && piste.getCapabilities ? piste.getCapabilities() : {};
    if (!cap.torch) throw new Error('pas de lampe');
    _lampe.flux = flux;
    return piste.applyConstraints({ advanced: [{ torch: true }] }).then(function () { _lampe.allumee = true; render(); });
  }).catch(function () {
    lampeEteindre();
    _lampe.indispo = true;
    premiumToast('Pas de lampe pilotable par l’appli sur cet appareil.');
    render();
  });
}

function lampeEteindre() {
  if (_lampe.flux) _lampe.flux.getTracks().forEach(function (p) { p.stop(); });
  _lampe.flux = null;
  _lampe.allumee = false;
}

// ————————————————————————————————————————————
// 2. Glisser une ligne de la liste de la mission
// ————————————————————————————————————————————

var GL_LARGEUR = 228;  // largeur des trois actions (px)
var GL_SEUIL_PLAN = 110; // glissement vers la droite qui place sur le plan (px)
var _gl = null, _glClicBloque = 0;

function glActionsHtml(typeId, idx) {
  var m = getCurrentMission(), inst = m && m.installations[typeId] && m.installations[typeId][idx];
  var revoir = !!(inst && inst.data._aRevoir), nc = !!(inst && inst.data._nonControle);
  var b = function (cls, fn, texte) {
    return '<button type="button" class="gl-action ' + cls + '" onclick="event.stopPropagation();' + fn + '(\'' + typeId + '\',' + idx + ');">' + texte + '</button>';
  };
  return b('gl-revoir', 'glRevoir', revoir ? 'Plus à revoir' : 'À revoir') +
    b('gl-nc', 'glNonControlee', nc ? 'Non contrôlée ✓' : 'Non contrôlée') +
    b('gl-dup', 'glDupliquer', 'Dupliquer');
}

function glRevoir(typeId, idx) {
  var m = getCurrentMission(), inst = m && m.installations[typeId] && m.installations[typeId][idx];
  if (!inst) return;
  if (inst.data._aRevoir) delete inst.data._aRevoir; else inst.data._aRevoir = true;
  persistMissions();
  render();
}

function glNonControlee(typeId, idx) {
  openOverviewInstallation(typeId, idx);
  var m = getCurrentMission(), inst = m && m.installations[typeId] && m.installations[typeId][idx];
  if (!inst || inst.data._nonControle) return;
  state.ncOuvert = typeId + ':' + idx;
  render();
  var f = document.querySelector('.nc-form');
  if (f) f.scrollIntoView({ block: 'center' });
}

function glDupliquer(typeId, idx) { rchDemander(typeId, idx, 'copie'); } // que reprendre (js/reprise-choix.js)

function glFermer(sauf) {
  document.querySelectorAll('.overview-row.gl-ouverte').forEach(function (r) {
    if (r === sauf) return;
    r.classList.remove('gl-ouverte');
    r.style.transition = ''; r.style.transform = '';
  });
}

function glAPlans() { var m = getCurrentMission(); return !!(m && typeof missionPlans === 'function' && missionPlans(m).length); }

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('touchstart', function (e) {
    _gl = null;
    if (state.view !== 'mission-detail' || state.sgActif || !e.touches || e.touches.length !== 1) return;
    var row = e.target && e.target.closest && e.target.closest('.overview-row[data-t]');
    glFermer(row);
    if (!row) return;
    if (e.target.closest('.gl-actions')) return;
    _gl = { row: row, x: e.touches[0].clientX, y: e.touches[0].clientY, mode: null, dx: 0,
      base: row.classList.contains('gl-ouverte') ? -GL_LARGEUR : 0 };
  }, { passive: true });

  document.addEventListener('touchmove', function (e) {
    var g = _gl;
    if (!g || !e.touches || e.touches.length !== 1) return;
    var dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y;
    if (!g.mode) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        g.mode = 'h';
        g.plans = glAPlans();
        if (!g.row.querySelector('.gl-actions')) {
          var a = document.createElement('div');
          a.className = 'gl-actions';
          a.innerHTML = glActionsHtml(g.row.getAttribute('data-t'), +g.row.getAttribute('data-i'));
          g.row.appendChild(a);
          if (g.plans) { var p = document.createElement('div'); p.className = 'gl-plan'; p.textContent = 'Placer sur le plan'; g.row.appendChild(p); }
        }
        if (g.row.parentElement) g.row.parentElement.style.overflowX = 'hidden';
        g.row.style.transition = 'none';
      } else if (Math.abs(dy) > 12) { _gl = null; return; }
    }
    if (g.mode !== 'h') return;
    e.preventDefault();
    var x = g.base + dx;
    if (x > 0 && !g.plans) x = x * 0.2; // sans plan : rien à droite, simple résistance
    x = Math.max(-GL_LARGEUR - 30, Math.min(x, 200));
    g.dx = x;
    g.row.style.transform = 'translateX(' + x + 'px)';
    g.row.classList.toggle('gl-pret-plan', !!g.plans && x > GL_SEUIL_PLAN);
  }, { passive: false });

  document.addEventListener('touchend', function () {
    var g = _gl; _gl = null;
    if (!g || g.mode !== 'h') return;
    _glClicBloque = Date.now();
    var row = g.row, x = g.dx;
    row.style.transition = '';
    row.classList.remove('gl-pret-plan');
    if (g.plans && x > GL_SEUIL_PLAN) {
      row.style.transform = '';
      planPlacerDepuis(row.getAttribute('data-t'), +row.getAttribute('data-i'));
    } else if (x < -GL_LARGEUR / 2) {
      row.classList.add('gl-ouverte');
      row.style.transform = 'translateX(' + (-GL_LARGEUR) + 'px)';
    } else {
      row.classList.remove('gl-ouverte');
      row.style.transform = '';
    }
  }, { passive: true });

  // Le toucher qui termine un glissement n'ouvre pas la fiche
  document.addEventListener('click', function (e) {
    if (Date.now() - _glClicBloque < 450 && e.target.closest && e.target.closest('.overview-row') && !e.target.closest('.gl-actions')) {
      e.stopPropagation(); e.preventDefault();
    }
  }, true);
}

// ————————————————————————————————————————————
// 3. Raccourcis de l'icône de l'appli (manifest.json, appui long sur l'icône)
// ————————————————————————————————————————————

var RACCOURCI_CLE = 'aeration_raccourci_v1';

// Fiche visée par « Reprendre la dernière fiche » : { mission, typeId, idx } ou { mission } ou null
function raccourciCible(memo, missions) {
  if (!memo) return null;
  var m = (missions || []).filter(function (x) { return x.id === memo.mission; })[0];
  if (!m) return null;
  var liste = (m.installations && m.installations[memo.type]) || [];
  for (var i = 0; i < liste.length; i++) if (liste[i].id === memo.id) return { mission: m.id, typeId: memo.type, idx: i };
  return { mission: m.id };
}

// Au démarrage (js/app.js), après le chargement des missions
function raccourciTraiter() {
  var q = null;
  try { q = new URLSearchParams(location.search).get('raccourci'); } catch (e) { q = null; }
  if (!q) return;
  try { history.replaceState(history.state, '', location.pathname); } catch (e) {}
  if (q === 'nouvelle') { createMission(); return; }
  if (q !== 'reprendre') return;
  var memo = null;
  try { memo = JSON.parse(localStorage.getItem(RACCOURCI_CLE) || 'null'); } catch (e) { memo = null; }
  var c = raccourciCible(memo, state.missions);
  if (!c) { state.view = 'home'; return; }
  state.currentMissionId = c.mission;
  if (c.typeId) {
    state.currentTypeId = c.typeId; state.currentInstIndex = c.idx; state.currentStep = 0;
    state.retourVue = 'mission-detail'; state.view = 'installation-form';
  } else state.view = 'mission-detail';
}

function raccourciMemoriser() {
  if (state.view !== 'installation-form') return;
  var m = getCurrentMission(), inst = m && m.installations[state.currentTypeId] && m.installations[state.currentTypeId][state.currentInstIndex];
  if (!inst || !inst.id) return;
  var cle = m.id + '|' + state.currentTypeId + '|' + inst.id;
  if (raccourciMemoriser._der === cle) return;
  raccourciMemoriser._der = cle;
  try { localStorage.setItem(RACCOURCI_CLE, JSON.stringify({ mission: m.id, type: state.currentTypeId, id: inst.id })); } catch (e) {}
}

// ————————————————————————————————————————————
// 4. Retours visuels
// ————————————————————————————————————————————

var _parties = { cle: null, ok: null };
var _ficheSens = null;

// Après chaque affichage (js/app.js)
function premiumApresRendu() {
  raccourciMemoriser();
  if (_lampe.allumee && state.view !== 'installation-form') lampeEteindre();
  if (typeof document === 'undefined') return;
  var app = document.getElementById('app');
  // Coche animée sur une partie qui vient d'être complétée (même fiche)
  var cle = state.view === 'installation-form' ? state.currentMissionId + '|' + state.currentTypeId + '|' + state.currentInstIndex : null;
  var ok = {};
  document.querySelectorAll('.fpg-puce.fpg-ok').forEach(function (b) {
    var r = /fpgAller\('[^']*',(\d+)\)/.exec(b.getAttribute('onclick') || '');
    if (r) ok[r[1]] = b;
  });
  if (cle && _parties.cle === cle && _parties.ok && !premiumMoinsAnime()) {
    Object.keys(ok).forEach(function (i) {
      if (_parties.ok[i]) return;
      ok[i].classList.add('fpg-juste-ok');
      var marque = document.querySelector('#fpg-partie-' + i + ' .fpg-marque');
      if (marque) marque.classList.add('fpg-juste-ok');
    });
  }
  _parties = { cle: cle, ok: cle ? Object.keys(ok).reduce(function (o, k) { o[k] = true; return o; }, {}) : null };
  // Glissement d'une fiche à l'autre
  if (_ficheSens && app && state.view === 'installation-form' && !premiumMoinsAnime()) {
    var c = 'fiche-arrivee-' + _ficheSens;
    app.classList.remove('fiche-arrivee-suiv', 'fiche-arrivee-prec'); void app.offsetWidth; app.classList.add(c);
    clearTimeout(premiumApresRendu._t);
    premiumApresRendu._t = setTimeout(function () { app.classList.remove(c); }, 400);
  }
  _ficheSens = null;
}

(function () {
  if (typeof gsAllerFiche === 'function') {
    var base = gsAllerFiche;
    gsAllerFiche = function (typeId, idx) {
      if (state.view === 'installation-form' && typeof gsVoisines === 'function') {
        var v = gsVoisines(state.currentTypeId, state.currentInstIndex);
        if (v.suiv && v.suiv.type.id === typeId && v.suiv.idx === idx) _ficheSens = 'suiv';
        else if (v.prec && v.prec.type.id === typeId && v.prec.idx === idx) _ficheSens = 'prec';
      }
      return base.apply(this, arguments);
    };
  }
  // « Enregistré » discret après une saisie dans une fiche ou le tableau
  if (typeof touchInstallation === 'function') {
    var baseTouch = touchInstallation;
    touchInstallation = function () {
      var r = baseTouch.apply(this, arguments);
      if ((state.view === 'installation-form' || state.view === 'saisie-tableau') && !_cam) premiumToast('✓ Enregistré', 'enregistre');
      return r;
    };
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', function () { if (document.hidden) { lampeEteindre(); if (_cam) camFermer(); } });
  }
})();
