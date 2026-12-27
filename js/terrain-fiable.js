// terrain-fiable.js - Audit « une journée de terrain » du 2026-12-13 (v2.60)
//
// Corrections trouvées en jouant une visite complète sur téléphone, une très grosse mission et un
// appareil vierge :
//  1. Profil repris tout seul : une nouvelle mission (ou un site précédent, un fichier Rapso) prend le
//     nom, le téléphone, le mail et l'agence du profil, sans toucher « Utiliser mon profil ».
//  2. Mémoire des missions : toutes les missions (textes et mesures, hors photos) tiennent dans une
//     petite mémoire du navigateur (environ 5 Mo sur Chrome, la moitié sur iPad). L'indicateur de
//     l'accueil ne mesurait que la grande mémoire des photos. On prévient maintenant bien avant
//     qu'elle soit pleine, et on propose de libérer les missions terminées dont une copie existe
//     (elles passent par « Supprimées récemment », récupérables 30 jours).
//  3. Photos orphelines : une photo que plus aucune mission (ni la corbeille) ne mentionne est
//     retirée, une fois par jour au démarrage, avec des garde-fous (voir plus bas).

// ————————————————————————————————————————————
// 1. Profil repris tout seul
// ————————————————————————————————————————————

function profilAppliquer(m) {
  var p = typeof getProfilTechnicien === 'function' ? getProfilTechnicien() : null;
  if (!m || !p || !p.nom) return false;
  m.donneesInternes = m.donneesInternes || {};
  m.intervenantSite = m.intervenantSite || {};
  m.donneesInternes.auteurRapport = p.nom || '';
  m.donneesInternes.telAuteur = p.tel || '';
  m.donneesInternes.mailAgenceAuteur = p.mail || '';
  m.controleur = p.nom || '';
  // L'agence du profil (celle du technicien qui fait la visite) passe devant celle de l'an dernier
  if (p.agence) {
    m.intervenantSite.agenceAuteur = p.agence || '';
    m.intervenantSite.adresseAgence = p.adresse || '';
    m.intervenantSite.codePostal = p.codePostal || '';
    m.intervenantSite.ville = p.ville || '';
  }
  return true;
}

if (typeof createMission === 'function') {
  var _creerMissionBase = createMission;
  createMission = function () {
    _creerMissionBase.apply(this, arguments);
    var m = typeof getCurrentMission === 'function' ? getCurrentMission() : null;
    if (m && profilAppliquer(m)) { persistMissions(); render(); }
  };
}
if (typeof createMissionFromPreviousSite === 'function') {
  var _creerDepuisSiteBase = createMissionFromPreviousSite;
  createMissionFromPreviousSite = function (source) {
    var m = _creerDepuisSiteBase.apply(this, arguments);
    profilAppliquer(m);
    return m;
  };
}

// ————————————————————————————————————————————
// 2. Mémoire des missions
// ————————————————————————————————————————————

var STOCK_FICHES_ALERTE = 0.7;   // à partir de 70 % : alerte et proposition de libérer
var STOCK_FICHES_AFFICHER = 0.4; // à partir de 40 % : simple ligne sous l'indicateur

// Capacité en caractères : 5 Mo comptés en UTF-16 côté iPad/Safari (≈ 2,6 millions de caractères),
// 10 Mo côté Chrome/Edge (≈ 5,2 millions). Valeur prudente : en cas de doute, la plus petite.
function stockFichesCapacite() {
  var ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  var safari = /iPad|iPhone|iPod/.test(ua) || (/Safari/.test(ua) && !/Chrome|Chromium|CriOS|Edg|Android/.test(ua)) ||
    (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);
  var chromium = /Chrome|Chromium|Edg/.test(ua) && !safari;
  return chromium ? 5200000 : 2600000;
}

function stockFichesUtilisee() {
  var n = 0;
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      n += k.length + (localStorage.getItem(k) || '').length;
    }
  } catch (e) { return 0; }
  return n;
}

function stockFichesPart() {
  return stockFichesUtilisee() / stockFichesCapacite();
}

// Missions qu'on peut retirer sans rien perdre : terminées (ou archivées) et copiées depuis leur
// dernière modification (copie envoyée, rapport envoyé avec la mission, sauvegarde automatique)
function stockFichesMissionsLiberables() {
  return (state.missions || []).filter(function (m) {
    if (m.id === state.currentMissionId && state.view !== 'home') return false;
    var p = typeof missionProgress === 'function' ? missionProgress(m) : null;
    var finie = m.archived || (p && p.status === 'terminee');
    if (!finie) return false;
    var mod = typeof missionDerniereModif === 'function' ? missionDerniereModif(m) : 0;
    return !!m._sauvegarde && m._sauvegarde >= mod;
  });
}

function stockFichesTaille(m) {
  try { return JSON.stringify(m).length; } catch (e) { return 0; }
}

function stockFichesHtml() {
  var part = stockFichesPart();
  if (part < STOCK_FICHES_AFFICHER) return '';
  var pct = Math.min(100, Math.round(part * 100)), n = (state.missions || []).length;
  var h = '<div class="subtitle memoire-ligne' + (part >= STOCK_FICHES_ALERTE ? ' storage-indicator-warn' : '') + '">' + ICONS.database +
    ' Mémoire des fiches : ' + pct + ' % (' + n + (n > 1 ? ' missions' : ' mission') + ' sur l’appareil)</div>';
  if (part < STOCK_FICHES_ALERTE) return h;
  var lib = stockFichesMissionsLiberables();
  h += '<div class="storage-indicator-alert memoire-alerte"><b>Mémoire des fiches presque pleine.</b> Quand elle sera pleine, ' +
    'plus aucune saisie ne sera enregistrée. Libérez des missions terminées dont une copie existe.';
  if (!lib.length) {
    h += '<br>Aucune mission terminée avec une copie à jour : envoyez une copie des missions terminées (onglet Rapport, « Envoyer »), puis revenez ici.</div>';
    return h;
  }
  h += '<div class="memoire-liste">';
  lib.slice(0, 8).forEach(function (m) {
    var ko = Math.max(1, Math.round(stockFichesTaille(m) / 1024));
    h += '<div class="memoire-mission"><span><b>' + escapeHtml(typeof missionNom === 'function' ? missionNom(m, 'Mission') : (m.clientSite || 'Mission')) + '</b>' +
      '<br><span class="subtitle">copie du ' + new Date(m._sauvegarde).toLocaleDateString('fr-FR') + ' · ' + ko + ' Ko</span></span>' +
      '<button type="button" class="btn btn-gray btn-small" onclick="stockFichesLiberer(' + m.id + ');">Libérer</button></div>';
  });
  return h + '</div><p class="subtitle">Récupérables 30 jours dans « Supprimées récemment ».</p></div>';
}

function stockFichesLiberer(id) {
  if (typeof corbeilleSupprimerMission === 'function') corbeilleSupprimerMission(id);
  else if (typeof deleteMission === 'function') deleteMission(id);
}

if (typeof storageIndicatorInnerHtml === 'function') {
  var _indicateurBase = storageIndicatorInnerHtml;
  storageIndicatorInnerHtml = function () { return _indicateurBase.apply(this, arguments) + stockFichesHtml(); };
}

// ————————————————————————————————————————————
// 3. Photos orphelines
// ————————————————————————————————————————————
//
// Garde-fous : jamais si l'enregistrement est bloqué (données illisibles, onglet périmé), jamais si
// l'appareil n'a aucune mission ni rien dans la corbeille (cas d'un chargement raté), jamais une
// photo dont l'identifiant figure où que ce soit dans la mémoire de l'appli (toutes les clés,
// quarantaine comprise) ou dans la corbeille ; une fois par jour au plus, quelques secondes après
// le démarrage (aucune photo n'est en cours d'enregistrement).

var ORPHELINES_KEY = 'aeration_orphelines_v1';

function photosOrphelines(cles, texte) {
  return (cles || []).filter(function (k) { return typeof k === 'string' && k && texte.indexOf('"' + k + '"') === -1; });
}

function orphelinesTexteReference(corbeille) {
  var t = '';
  try {
    for (var i = 0; i < localStorage.length; i++) t += localStorage.getItem(localStorage.key(i)) || '';
  } catch (e) { return null; }
  try { t += JSON.stringify(state.missions || []); t += JSON.stringify(corbeille || []); } catch (e) { return null; }
  return t;
}

function orphelinesNettoyer() {
  if (state._saveBlocked || state._staleTab || state.pendingImport) return Promise.resolve(0);
  if (typeof indexedDB === 'undefined' || typeof photoDb !== 'function' && typeof openPhotoDb !== 'function') return Promise.resolve(0);
  var dernier = 0;
  try { dernier = parseInt(localStorage.getItem(ORPHELINES_KEY), 10) || 0; } catch (e) { return Promise.resolve(0); }
  if (Date.now() - dernier < 86400000) return Promise.resolve(0);
  var corbeilleP = typeof corbeilleDb === 'function' ? corbeilleDb().then(function (db) {
    return new Promise(function (resolve, reject) {
      var r = db.transaction('missions', 'readonly').objectStore('missions').getAll();
      r.onsuccess = function () { resolve(r.result || []); };
      r.onerror = function () { reject(r.error); };
    });
  }) : Promise.resolve([]);
  var ouvrir = typeof photoDb === 'function' ? photoDb : openPhotoDb;
  return corbeilleP.then(function (corbeille) {
    if (!(state.missions || []).length && !corbeille.length) return 0;
    var texte = orphelinesTexteReference(corbeille);
    if (texte === null) return 0;
    return ouvrir().then(function (db) {
      return new Promise(function (resolve) {
        var r = db.transaction(PHOTO_STORE, 'readonly').objectStore(PHOTO_STORE).getAllKeys();
        r.onsuccess = function () { resolve(r.result || []); };
        r.onerror = function () { resolve([]); };
      });
    }).then(function (cles) {
      var orph = photosOrphelines(cles, texte);
      try { localStorage.setItem(ORPHELINES_KEY, String(Date.now())); } catch (e) {}
      return Promise.all(orph.map(function (k) { return deletePhotoBlob(k).catch(function () {}); })).then(function () {
        if (orph.length) console.log('[Photos] ' + orph.length + ' photo(s) orpheline(s) retirée(s)');
        return orph.length;
      });
    });
  }).catch(function () { return 0; });
}

if (typeof window !== 'undefined' && typeof document !== 'undefined' && window.addEventListener) {
  window.addEventListener('load', function () { setTimeout(orphelinesNettoyer, 8000); });
}

console.log('✓ Terrain fiable chargé');
