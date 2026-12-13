// mes-textes.js - Mes observations déjà écrites (v2.51, idée retenue le 2026-12-13)
//
// Dans le panneau « Phrases types » d'un champ d'observation, l'appli propose aussi les phrases que le
// technicien a lui-même écrites sur des installations du même type, dans ses missions présentes sur la
// tablette. Elles sont gardées dans un historique sur l'appareil (MES_TEXTES_KEY), qui survit à la
// suppression des missions. Les phrases sont découpées aux fins de ligne et de phrase ; une phrase qui
// contient un chiffre est écartée (une mesure ne se recopie jamais d'une installation à l'autre).
// Les plus souvent écrites en premier. Rien n'est inséré sans un toucher.

var MES_TEXTES_KEY = 'aeration_mes_textes_v1';
var MES_TEXTES_MAX_TYPE = 60;   // phrases gardées par type
var MES_TEXTES_AFFICHEES = 8;   // proposées dans le panneau
var MES_TEXTES_MIN = 12;        // caractères : « RAS. » n'est pas une phrase à proposer

function mesTextesCle(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
}

// Phrases d'un texte d'observation
function mesTextesPhrases(texte) {
  return String(texte || '').replace(/([.!?])\s+(?=[A-ZÀÂÉÈÊÎÔÛÇ])/g, '$1\n').split(/\n+/).map(function (s) { return s.trim(); })
    .filter(function (s) { return s.length >= MES_TEXTES_MIN && !/\d/.test(s); })
    .map(function (s) { return /[.!?]$/.test(s) ? s : s + '.'; });
}

function mesTextesHistorique() {
  try { var h = JSON.parse(localStorage.getItem(MES_TEXTES_KEY) || '{}'); return h && typeof h === 'object' ? h : {}; } catch (e) { return {}; }
}

// Historique d'un type, complété par les missions présentes sur la tablette : [{ t, n }] trié
function mesTextesPourType(typeId) {
  var hist = mesTextesHistorique(), liste = hist[typeId] || [], parCle = {};
  liste.forEach(function (x) { parCle[mesTextesCle(x.t)] = x; });
  // Les missions présentes recomptent leurs phrases (n = nombre d'installations où la phrase figure)
  var vus = {};
  (state.missions || []).forEach(function (m) {
    ((m.installations || {})[typeId] || []).forEach(function (inst) {
      var t = getInstallationType(typeId);
      (t ? t.fields : []).forEach(function (f) {
        if (typeof isRemarkField === 'function' && !isRemarkField(f)) return;
        mesTextesPhrases(inst.data && inst.data[f.key]).forEach(function (p) {
          var k = mesTextesCle(p);
          if (!k) return;
          vus[k] = (vus[k] || 0) + 1;
          if (!parCle[k]) parCle[k] = { t: p, n: 0 };
        });
      });
    });
  });
  Object.keys(vus).forEach(function (k) { parCle[k].n = Math.max(parCle[k].n || 0, vus[k]); });
  liste = Object.keys(parCle).map(function (k) { return parCle[k]; })
    .sort(function (a, b) { return b.n - a.n || a.t.localeCompare(b.t); }).slice(0, MES_TEXTES_MAX_TYPE);
  hist[typeId] = liste;
  try { localStorage.setItem(MES_TEXTES_KEY, JSON.stringify(hist)); } catch (e) {}
  return liste;
}

// Phrases proposées pour un champ : sans celles déjà dans le texte ni les phrases types déjà affichées
function mesTextesProposes(typeId, key) {
  var inst = getCurrentInstallation(typeId);
  var dejaTexte = mesTextesCle(inst && inst.data[key]);
  var p = typeof phrasesForType === 'function' ? phrasesForType(typeId) : { defaut: [], perso: [] };
  var types = {};
  p.defaut.concat(p.perso).forEach(function (s) { types[mesTextesCle(s)] = 1; });
  return mesTextesPourType(typeId).filter(function (x) {
    var k = mesTextesCle(x.t);
    return !types[k] && dejaTexte.indexOf(k) === -1;
  }).slice(0, MES_TEXTES_AFFICHEES);
}

function mesTextesChipsHtml(typeId, key) {
  var l = mesTextesProposes(typeId, key);
  if (!l.length) return '';
  var h = '<div class="mes-textes-titre">Mes textes déjà écrits</div>';
  l.forEach(function (x, i) {
    h += '<button type="button" class="phrase-chip phrase-chip-mien" onclick="mesTextesInserer(\'' + typeId + '\',\'' + key + '\',' + i + ');">' + escapeHtml(x.t) + '</button>';
  });
  return h;
}

// Ajoutée à la suite du texte, sur une nouvelle ligne (comme une phrase type)
function mesTextesInserer(typeId, key, i) {
  var x = mesTextesProposes(typeId, key)[i];
  var inst = getCurrentInstallation(typeId);
  if (!x || !inst) return;
  var cur = inst.data[key] ? String(inst.data[key]) : '';
  updateInstallationField(typeId, key, cur ? cur.replace(/\s+$/, '') + '\n' + x.t : x.t);
}
