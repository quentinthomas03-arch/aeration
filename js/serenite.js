// serenite.js - Ergonomie, qualité, organisation (v2.59)
//
// 1. Mode gaucher : la barre du bas de la fiche, le pavé numérique et l'appareil photo passent leurs
//    boutons d'action à gauche (bouton sur l'accueil).
// 2. Astuces des gestes : la première fois qu'on arrive sur un écran à geste caché, une bulle le montre,
//    une seule fois (écran tactile seulement).
// 3. Valeur inhabituelle pour ce site : une mesure très différente des autres fiches du même type de la
//    mission est soulignée « à vérifier » (simple constat, jamais un avis).
// 4. Missions supprimées récupérables 30 jours (« Supprimées récemment », en bas de l'accueil).
// 5. Batterie faible (15 %) avec une mission modifiée depuis sa dernière copie : copie proposée.
// 6. « Mes vérifications avant de quitter le site » : liste personnelle (Mon profil), à cocher dans
//    « Vérifier avant de partir » de chaque mission, hors rapport.

// ————————————————————————————————————————————
// 1. Mode gaucher
// ————————————————————————————————————————————

var GAUCHER_KEY = 'aeration_gaucher_v1';
var MAIN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12"/><path d="M11 11.5v-2a1.5 1.5 0 0 1 3 0V12"/><path d="M14 10.5a1.5 1.5 0 0 1 3 0V12"/><path d="M17 11.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-2a6 6 0 0 1-4.6-2.2L4 15.5a1.5 1.5 0 0 1 2.3-2L8 15"/></svg>';

function gaucherActif() { try { return localStorage.getItem(GAUCHER_KEY) === '1'; } catch (e) { return false; } }
function gaucherLabel() { return gaucherActif() ? 'Gaucher' : 'Droitier'; }
function basculerGaucher() {
  try { if (gaucherActif()) localStorage.removeItem(GAUCHER_KEY); else localStorage.setItem(GAUCHER_KEY, '1'); } catch (e) {}
  render();
}

// ————————————————————————————————————————————
// 2. Astuces des gestes
// ————————————————————————————————————————————

var ASTUCES_KEY = 'aeration_astuces_v1';
var ASTUCES = {
  liste: 'Astuce : glissez une ligne vers la gauche pour « À revoir », « Non contrôlée » ou « Dupliquer » ; appui long pour voir la fiche sans l’ouvrir.',
  fiche: 'Astuce : glissez le haut de la fiche vers la gauche ou la droite pour passer à la fiche suivante ou précédente.',
  photo: 'Astuce : glissez pour la photo suivante, pincez pour zoomer, glissez vers le bas pour fermer.'
};

function astucesVues() { try { return JSON.parse(localStorage.getItem(ASTUCES_KEY) || '{}') || {}; } catch (e) { return {}; } }

// Astuce à montrer sur l'écran affiché (ou null)
function astuceAMontrer() {
  if (typeof premiumTactile === 'function' && !premiumTactile()) return null;
  if (document.querySelector('.tour-overlay, .fp-voile, #apercu-root')) return null;
  var vues = astucesVues();
  if (document.querySelector('#photo-viewer-root .vis')) return vues.photo ? null : 'photo';
  if (state.view === 'mission-detail' && document.querySelector('#app .overview-row[data-t]')) return vues.liste ? null : 'liste';
  if (state.view === 'installation-form' && document.querySelector('#app .wizard-header-row')) return vues.fiche ? null : 'fiche';
  return null;
}

function astuceMontrer(id) {
  var vues = astucesVues();
  vues[id] = true;
  try { localStorage.setItem(ASTUCES_KEY, JSON.stringify(vues)); } catch (e) {}
  var el = document.getElementById('astuce');
  if (el) el.remove();
  el = document.createElement('div');
  el.id = 'astuce';
  el.className = 'astuce astuce-' + id;
  el.setAttribute('data-ecran', astuceEcran());
  el.setAttribute('role', 'status');
  el.innerHTML = '<span>' + escapeHtml(ASTUCES[id]) + '</span><button type="button" class="astuce-ok">OK</button>';
  document.body.appendChild(el);
  // Disparaît au premier toucher, où qu'il soit (après un court délai pour qu'on ait le temps de la voir)
  setTimeout(function () {
    var fermer = function () { el.classList.add('partie'); setTimeout(function () { el.remove(); }, 250); document.removeEventListener('pointerdown', fermer, true); };
    document.addEventListener('pointerdown', fermer, true);
  }, 700);
}

// Écran sur lequel la bulle a été montrée : changée d'écran sans toucher (bouton retour), elle s'en va
function astuceEcran() { return state.view + '|' + state.currentTypeId + '|' + state.currentInstIndex; }

function astucesApresRendu() {
  var ouverte = document.getElementById('astuce');
  if (ouverte && !ouverte.classList.contains('astuce-photo') && ouverte.getAttribute('data-ecran') !== astuceEcran()) ouverte.remove();
  setTimeout(function () {
    if (document.getElementById('astuce')) return;
    var id = astuceAMontrer();
    if (id) astuceMontrer(id);
  }, 900);
}

// ————————————————————————————————————————————
// 3. Valeur inhabituelle pour ce site
// ————————————————————————————————————————————

var INHABITUEL_FACTEUR = 5;   // au moins 5 fois plus grand ou plus petit que la valeur habituelle
var INHABITUEL_MIN_AUTRES = 4; // au moins 4 autres fiches du même type avec une valeur

function inhabituelNombre(v) {
  if (v === undefined || v === null || v === '') return null;
  var n = parseFloat(String(v).replace(/\s/g, '').replace(',', '.'));
  return isFinite(n) ? n : null;
}

function inhabituelMediane(liste) {
  var s = liste.slice().sort(function (a, b) { return a - b; }), k = Math.floor(s.length / 2);
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
}

// Cases numériques de la fiche nettement différentes des autres fiches du même type : [{ key, mediane }]
function valeursInhabituelles(m, typeId, idx) {
  var t = getInstallationType(typeId), liste = m && m.installations[typeId];
  if (!t || !liste || !liste[idx]) return [];
  var inst = liste[idx], res = [];
  (t.fields || []).forEach(function (f) {
    if (f.type !== 'number') return;
    var v = inhabituelNombre(inst.data[f.key]);
    if (v === null || v <= 0) return;
    var autres = [];
    liste.forEach(function (x, i) { if (i !== idx) { var n = inhabituelNombre(x.data && x.data[f.key]); if (n !== null && n > 0) autres.push(n); } });
    if (autres.length < INHABITUEL_MIN_AUTRES) return;
    var med = inhabituelMediane(autres);
    if (med > 0 && (v >= med * INHABITUEL_FACTEUR || v <= med / INHABITUEL_FACTEUR)) res.push({ key: f.key, mediane: med });
  });
  return res;
}

function inhabituelFormat(n) {
  var r = n >= 100 ? Math.round(n) : Math.round(n * 10) / 10;
  return String(r).replace('.', ',');
}

function inhabituelApresRendu() {
  if (state.view !== 'installation-form') return;
  var m = getCurrentMission(), t = getInstallationType(state.currentTypeId);
  if (!m || !t) return;
  valeursInhabituelles(m, state.currentTypeId, state.currentInstIndex).forEach(function (x) {
    var bloc = document.querySelector('#app [data-cle="' + x.key + '"]');
    if (!bloc || bloc.querySelector('.inhabituel')) return;
    bloc.classList.add('a-inhabituel');
    bloc.insertAdjacentHTML('beforeend', '<div class="inhabituel">Nettement différent des autres fiches « ' + escapeHtml(t.label) +
      ' » du site (habituellement ' + inhabituelFormat(x.mediane) + ') : à vérifier.</div>');
  });
}

// ————————————————————————————————————————————
// 4. Missions supprimées récupérables 30 jours
// ————————————————————————————————————————————

var CORBEILLE_JOURS = 30;
var CORBEILLE_DB = 'aeration_corbeille_v1';
var _corbeille = []; // [{ m, t }] du plus récent au plus ancien

function corbeilleDb() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('pas de stockage'));
  if (corbeilleDb._p) return corbeilleDb._p;
  corbeilleDb._p = new Promise(function (resolve, reject) {
    var req = indexedDB.open(CORBEILLE_DB, 1);
    req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('missions')) req.result.createObjectStore('missions'); };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error); };
  });
  return corbeilleDb._p;
}

function corbeilleEcrire(entree, supprimer) {
  return corbeilleDb().then(function (db) {
    return new Promise(function (resolve) {
      var tx = db.transaction('missions', 'readwrite'), st = tx.objectStore('missions');
      if (supprimer) st.delete(String(entree.m.id)); else st.put(entree, String(entree.m.id));
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    });
  }).catch(function () {});
}

function corbeilleCharger() {
  return corbeilleDb().then(function (db) {
    return new Promise(function (resolve) {
      var req = db.transaction('missions', 'readonly').objectStore('missions').getAll();
      req.onsuccess = function () { resolve(req.result || []); };
      req.onerror = function () { resolve([]); };
    });
  }).then(function (liste) {
    var limite = Date.now() - CORBEILLE_JOURS * 86400000;
    _corbeille = liste.filter(function (e) { return e && e.m && e.t >= limite; }).sort(function (a, b) { return b.t - a.t; });
    // Plus de 30 jours : supprimées pour de bon, photos comprises
    liste.filter(function (e) { return e && e.m && e.t < limite; }).forEach(function (e) {
      corbeilleEcrire(e, true).then(function () { if (typeof deleteMissionPhotoBlobs === 'function') deleteMissionPhotoBlobs(e.m); });
    });
    if (state.view === 'home') render();
  }).catch(function () {});
}

// Remplace la suppression définitive (js/missions.js)
function corbeilleSupprimerMission(id) {
  var m = (state.missions || []).filter(function (x) { return x.id === id; })[0];
  if (!m) return;
  if (!confirm('Supprimer cette mission ? Elle restera récupérable ' + CORBEILLE_JOURS + ' jours (« Supprimées récemment », en bas de l’accueil).')) return;
  var entree = { m: m, t: Date.now() };
  _corbeille.unshift(entree);
  corbeilleEcrire(entree);
  state.missions = state.missions.filter(function (x) { return x.id !== id; });
  if (state.currentMissionId === id) state.currentMissionId = null;
  persistMissions();
  render();
}

function corbeilleRestaurer(id) {
  var e = _corbeille.filter(function (x) { return x.m.id === id; })[0];
  if (!e) return;
  if ((state.missions || []).some(function (x) { return x.id === id; })) { alert('Une mission avec le même identifiant existe déjà sur cet appareil.'); return; }
  state.missions.push(e.m);
  persistMissions();
  _corbeille = _corbeille.filter(function (x) { return x !== e; });
  corbeilleEcrire(e, true);
  if (typeof premiumToast === 'function') premiumToast('Mission restaurée');
  render();
}

function corbeilleEffacer(id) {
  var e = _corbeille.filter(function (x) { return x.m.id === id; })[0];
  if (!e || !confirm('Supprimer définitivement cette mission et ses photos ? Ce n’est pas annulable.')) return;
  _corbeille = _corbeille.filter(function (x) { return x !== e; });
  corbeilleEcrire(e, true).then(function () { if (typeof deleteMissionPhotoBlobs === 'function') deleteMissionPhotoBlobs(e.m); });
  render();
}

function corbeilleHtml() {
  if (!_corbeille.length) return '';
  var ouvert = !!state.corbeilleOuverte;
  var h = '<div class="corbeille"><button type="button" class="fpg-lien corbeille-lien" onclick="state.corbeilleOuverte=!state.corbeilleOuverte;render();">' +
    ICONS.trash + ' Supprimées récemment (' + _corbeille.length + ')</button>';
  if (!ouvert) return h + '</div>';
  h += '<p class="subtitle">Gardées ' + CORBEILLE_JOURS + ' jours après leur suppression, photos comprises.</p>';
  _corbeille.forEach(function (e) {
    var reste = Math.max(1, CORBEILLE_JOURS - Math.floor((Date.now() - e.t) / 86400000));
    h += '<div class="corbeille-ligne"><span><b>' + escapeHtml(typeof missionNom === 'function' ? missionNom(e.m, 'Sans nom') : (e.m.clientSite || 'Mission')) + '</b><br>' +
      '<span class="subtitle">supprimée le ' + new Date(e.t).toLocaleDateString('fr-FR') + ' · encore ' + reste + ' jour' + (reste > 1 ? 's' : '') + '</span></span>' +
      '<button type="button" class="btn btn-primary btn-small" onclick="corbeilleRestaurer(' + e.m.id + ');">Restaurer</button>' +
      '<button type="button" class="agent-delete" title="Supprimer définitivement" aria-label="Supprimer définitivement" onclick="corbeilleEffacer(' + e.m.id + ');">' + ICONS.trash + '</button></div>';
  });
  return h + '</div>';
}

// ————————————————————————————————————————————
// 5. Batterie faible : copie de sauvegarde proposée
// ————————————————————————————————————————————

var BATTERIE_SEUIL = 0.15;
var _batterieProposee = {};

// Mission à mettre à l'abri si la batterie est faible (ou null)
function batterieMissionAProteger(niveau, enCharge, m) {
  if (enCharge || !(niveau <= BATTERIE_SEUIL) || !m || m.archived) return null;
  var mod = typeof missionDerniereModif === 'function' ? missionDerniereModif(m) : 0;
  return mod && mod > (m._sauvegarde || 0) ? m : null;
}

function batterieVerifier(bat) {
  var m = batterieMissionAProteger(bat.level, bat.charging, getCurrentMission());
  if (!m || _batterieProposee[m.id]) return;
  _batterieProposee[m.id] = true;
  if (typeof showDataAlertBanner !== 'function') return;
  showDataAlertBanner('batterie-faible', 'Batterie faible (' + Math.round(bat.level * 100) + ' %) : mettez la mission à l’abri avant que la tablette s’éteigne.',
    'Faire une copie maintenant', function () {
      var b = document.getElementById('batterie-faible');
      if (b) b.remove();
      if (typeof shareOrExportMission === 'function') shareOrExportMission(m.id);
    });
}

if (typeof navigator !== 'undefined' && navigator.getBattery) {
  navigator.getBattery().then(function (bat) {
    var verif = function () { batterieVerifier(bat); };
    bat.addEventListener('levelchange', verif);
    bat.addEventListener('chargingchange', verif);
    setInterval(verif, 120000); // une mission peut être modifiée sans que le niveau change
    verif();
  }).catch(function () {});
}

// ————————————————————————————————————————————
// 6. Mes vérifications avant de quitter le site
// ————————————————————————————————————————————

var MES_VERIFS_KEY = 'aeration_mes_verifs_v1';

function mesVerifs() {
  try { return String(localStorage.getItem(MES_VERIFS_KEY) || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean).slice(0, 20); } catch (e) { return []; }
}

function mesVerifsEnregistrer(texte) {
  try { localStorage.setItem(MES_VERIFS_KEY, String(texte || '').slice(0, 2000)); } catch (e) {}
}

// Dans « Mon profil technicien » (js/profil-technicien.js)
function mesVerifsProfilHtml() {
  var txt = '';
  try { txt = localStorage.getItem(MES_VERIFS_KEY) || ''; } catch (e) {}
  return '<div class="card"><div class="section-title">Mes vérifications avant de quitter le site</div>' +
    '<p class="subtitle">Une par ligne. Elles s’ajoutent, à cocher, dans « Vérifier avant de partir » de chaque mission. Hors rapport.</p>' +
    '<textarea class="input" rows="5" placeholder="Rendre le badge à l’accueil&#10;Refermer les faux plafonds ouverts&#10;Remettre les CTA arrêtées en marche" ' +
    'onchange="mesVerifsEnregistrer(this.value);">' + escapeHtml(txt) + '</textarea></div>';
}

// Dans « Vérifier avant de partir » (js/terrain-assist.js) : cochées pour cette mission (m._mesVerifs)
function mesVerifsMissionHtml(m) {
  var l = mesVerifs();
  if (!m || !l.length) return '';
  var faits = m._mesVerifs || {}, n = l.filter(function (x) { return faits[x]; }).length;
  var h = '<div class="card mes-verifs"><div class="section-title">Mes vérifications <span class="subtitle">' + n + ' / ' + l.length + '</span></div>';
  l.forEach(function (x, i) {
    h += '<label class="doc-check"><input type="checkbox"' + (faits[x] ? ' checked' : '') + ' onchange="mesVerifsCocher(' + i + ',this.checked);"> ' + escapeHtml(x) + '</label>';
  });
  return h + '</div>';
}

function mesVerifsCocher(i, coche) {
  var m = getCurrentMission(), x = mesVerifs()[i];
  if (!m || !x) return;
  m._mesVerifs = m._mesVerifs || {};
  if (coche) m._mesVerifs[x] = true; else delete m._mesVerifs[x];
  persistMissions();
  render();
}

// ————————————————————————————————————————————
// Branchements
// ————————————————————————————————————————————

function sereniteApresRendu() {
  if (typeof document === 'undefined' || !document.body) return;
  document.body.classList.toggle('gaucher', gaucherActif());
  inhabituelApresRendu();
  astucesApresRendu();
}

(function () {
  if (typeof deleteMission === 'function') deleteMission = corbeilleSupprimerMission;
  // Les photos des missions de la corbeille ne sont jamais considérées comme orphelines
  if (typeof referencedPhotoIds === 'function') {
    var baseRefs = referencedPhotoIds;
    referencedPhotoIds = function (extra) {
      return baseRefs.call(this, (extra || []).concat(_corbeille.map(function (e) { return e.m; })));
    };
  }
  if (typeof visOuvrir === 'function') {
    var baseVis = visOuvrir;
    visOuvrir = function () { var r = baseVis.apply(this, arguments); astucesApresRendu(); return r; };
    openPhotoViewer = function (id) { visOuvrir(id); };
  }
  if (typeof indexedDB !== 'undefined') corbeilleCharger();
})();
