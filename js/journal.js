// journal.js - Historique des modifications d'une fiche (v2.56, idée retenue par Quentin le 2026-12-13)
//
// « Annuler » (js/installations.js) ne garde que la dernière action, quelques secondes. Ici, chaque valeur
// changée dans une fiche est gardée avec son heure (inst.data._journal) : « Débit : 320 → 350, 10 h 42 »,
// et un toucher remet l'ancienne valeur. Rangé sous « Plus » dans la fiche (« modifications »).
//
// Principe : une photo des valeurs de l'installation est prise quand on l'affiche (fiche ou tableau) ;
// à chaque enregistrement (touchInstallation), l'écart avec cette photo est noté, puis la photo est
// reprise une fois les calculs faits. Les valeurs calculées par l'appli ne sont jamais notées.

var JRN_MAX = 150, JRN_AFFICHES = 30;
var _jrnPhoto = {};

function jrnCopie(data) {
  var c = {};
  Object.keys(data || {}).forEach(function (k) { if (k.charAt(0) !== '_') c[k] = JSON.stringify(data[k]); });
  return c;
}

// Valeurs calculées par l'appli, par type (un même nom de case peut être saisi dans un type, calculé dans un autre)
var _jrnCalcules = {};
function jrnCalcule(k, typeId) {
  if (!_jrnCalcules[typeId]) {
    var t = typeId && getInstallationType(typeId), c = {};
    if (t) t.fields.forEach(function (f) { if (f.type === 'computed' || f.type === 'section') c[f.key] = true; });
    _jrnCalcules[typeId] = c;
  }
  return !!_jrnCalcules[typeId][k];
}

function jrnTypeDe(inst) {
  var m = typeof getCurrentMission === 'function' ? getCurrentMission() : null;
  if (m) for (var t in m.installations) if ((m.installations[t] || []).indexOf(inst) !== -1) return t;
  return state.currentTypeId;
}

// À l'affichage d'une installation : photo de départ (une seule fois)
function jrnVoir(inst) {
  if (inst && inst.id !== undefined && !_jrnPhoto[inst.id]) _jrnPhoto[inst.id] = jrnCopie(inst.data);
}

function jrnNoter(inst) {
  if (!inst || !inst.data || inst.id === undefined) return;
  var avant = _jrnPhoto[inst.id];
  if (!avant) return;
  var apres = jrnCopie(inst.data), t = Date.now(), notes = [], typeId = jrnTypeDe(inst);
  var cles = Object.keys(avant).concat(Object.keys(apres).filter(function (k) { return !(k in avant); }));
  cles.forEach(function (k) {
    if (jrnCalcule(k, typeId) || avant[k] === apres[k]) return;
    var a = avant[k] === undefined ? undefined : JSON.parse(avant[k]), n = apres[k] === undefined ? undefined : JSON.parse(apres[k]);
    if (jrnVide(a) && jrnVide(n)) return;
    notes.push({ t: t, k: k, a: a, n: n });
  });
  if (notes.length) {
    var j = Array.isArray(inst.data._journal) ? inst.data._journal : [];
    inst.data._journal = j.concat(notes).slice(-JRN_MAX);
  }
  _jrnPhoto[inst.id] = apres;
  // Valeurs recalculées juste après l'enregistrement : prises dans la photo sans être notées
  var reprendre = function () { _jrnPhoto[inst.id] = jrnCopie(inst.data); };
  if (typeof Promise !== 'undefined') Promise.resolve().then(reprendre); else reprendre();
}

function jrnVide(v) { return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length); }

// Chaque enregistrement d'une installation passe par touchInstallation (js/fusion.js)
if (typeof touchInstallation === 'function') {
  var _jrnTouchOrigine = touchInstallation;
  touchInstallation = function (inst) { // eslint-disable-line no-global-assign
    try { jrnNoter(inst); } catch (e) {}
    return _jrnTouchOrigine(inst);
  };
}

function jrnLibelle(typeId, k) {
  var t = getInstallationType(typeId), f = t && t.fields.filter(function (x) { return x.key === k; })[0];
  return f ? String(f.label || k) : k;
}

function jrnValeur(v) {
  if (jrnVide(v)) return 'vide';
  if (Array.isArray(v)) return v.length && typeof v[0] === 'object' ? 'grille' : v.join(', ');
  if (typeof v === 'object') return 'grille';
  var s = String(v);
  return s.length > 40 ? s.slice(0, 38) + '…' : s;
}

function jrnHeure(t) {
  var d = new Date(t), auj = new Date();
  var hm = String(d.getHours()).padStart(2, '0') + ' h ' + String(d.getMinutes()).padStart(2, '0');
  return d.toDateString() === auj.toDateString() ? hm : String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + ' ' + hm;
}

// Carte « Modifications » sous « Plus » (js/wizard-engine.js OUTILS_FICHE)
function jrnCarteHtml(typeId, inst) {
  var j = inst && Array.isArray(inst.data._journal) ? inst.data._journal : [];
  if (!j.length) return '';
  var tout = state.jrnTout === inst.id, liste = j.slice().reverse(), vues = tout ? liste : liste.slice(0, JRN_AFFICHES);
  var h = '<div class="card jrn-carte"><div class="section-title">Modifications de cette fiche</div>';
  vues.forEach(function (e) {
    var pos = j.indexOf(e);
    h += '<div class="jrn-ligne"><span class="jrn-heure">' + jrnHeure(e.t) + '</span><span class="jrn-texte"><b>' + escapeHtml(jrnLibelle(typeId, e.k)) + '</b> : ' +
      escapeHtml(jrnValeur(e.a)) + ' → ' + escapeHtml(jrnValeur(e.n)) + '</span>' +
      '<button type="button" class="btn btn-gray btn-small" onclick="jrnRemettre(\'' + typeId + '\',' + pos + ');">Remettre ' + escapeHtml(jrnValeur(e.a)) + '</button></div>';
  });
  if (liste.length > JRN_AFFICHES) {
    h += '<button type="button" class="fpg-lien" onclick="state.jrnTout=' + (tout ? 'null' : escapeHtml(JSON.stringify(inst.id))) + ';render();">' +
      (tout ? 'Voir moins' : 'Voir les ' + liste.length + ' modifications') + '</button>';
  }
  return h + '</div>';
}

function jrnRemettre(typeId, pos) {
  var m = getCurrentMission(), inst = m && m.installations[typeId] && m.installations[typeId][state.currentInstIndex];
  var e = inst && Array.isArray(inst.data._journal) ? inst.data._journal[pos] : null;
  if (!e) return;
  jrnVoir(inst);
  if (e.a === undefined) delete inst.data[e.k];
  else inst.data[e.k] = Array.isArray(e.a) ? JSON.parse(JSON.stringify(e.a)) : e.a;
  touchInstallation(inst); // la remise est elle-même notée : on peut revenir dessus
  if (typeof applyCalculations === 'function') applyCalculations(typeId, inst);
  persistMissions();
  render();
}

console.log('✓ Historique des modifications chargé');
