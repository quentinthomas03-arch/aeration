// plaque-lecture.js - Lire la plaque signalétique sur la photo (v2.53, idée retenue le 2026-12-13)
//
// Sous la photo de la plaque (js/plaque.js), « Lire la plaque » : le texte est lu sur l'appareil par
// Tesseract (tesseract.js 7.0.0 + moteur tesseract.js-core 6.1.2, licence Apache 2.0, modèle français
// de Tesseract), sans réseau et sans envoyer l'image. Fichiers dans js/ocr/, gardés hors ligne par sw.js,
// chargés au premier usage seulement.
// L'appli repère ce qui sert au contrôle :
//  - débit nominal (m³/h, ou l/s converti) -> inst.data._nominal (js/aides-mesure.js) ;
//  - facteur K du ventilateur -> inst.data._k ;
//  - marque connue -> champ « Marque » quand la fiche en a un.
// Rien n'est écrit sans le technicien : chaque valeur trouvée est proposée, cochée, à reprendre d'un
// toucher ; le texte lu est montré en entier pour qu'il vérifie. Une valeur déjà saisie n'est pas cochée.

var PL_OCR = { lib: 'js/ocr/tesseract.min.js', worker: 'js/ocr/worker.min.js', core: 'js/ocr/tesseract-core-simd-lstm.wasm.js', langues: 'js/ocr' };
var PL_MARQUES = ['Aldes', 'France Air', 'CIAT', 'Carrier', 'Daikin', 'Systemair', 'Soler & Palau', 'S&P', 'Helios', 'Nicotra', 'ebm-papst',
  'Ziehl-Abegg', 'Rosenberg', 'Swegon', 'Trane', 'Lennox', 'Airwell', 'Atlantic', 'Unelvent', 'Nather', 'Sodeca', 'Elektror', 'Wolf',
  'Hoval', 'Flakt', 'Fläkt', 'Komfovent', 'Salda', 'Zehnder', 'Vortice', 'Casals', 'Comefri', 'Kruger', 'Polar Bear', 'Anjos', 'Caladair',
  'Panasonic', 'Mitsubishi', 'Toshiba', 'Hitachi', 'Blowtherm', 'Nordson', 'Wagner', 'Kemper', 'Plymovent', 'Nederman', 'Geovent',
  'Euromate', 'Waldner', 'Köttermann', 'Kottermann', 'Erlab', 'Asecos', 'Thermo', 'Bassaire', 'Dalap', 'Elta'];

var _plWorker = null, _plArret = null;

function plNombre(t) {
  var s = String(t || '').replace(/\s/g, '');
  // 1.200 ou 1,200 suivis de 3 chiffres : séparateur de milliers ; sinon virgule décimale
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
  else s = s.replace(',', '.');
  var n = parseFloat(s);
  return isNaN(n) ? NaN : n;
}

function plFr(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }

// Texte lu -> { nominal, k, marque } (chaînes au format de saisie, '' si rien de sûr)
function plaqueAnalyser(texte) {
  var t = String(texte || '').replace(/[|]/g, ' ').replace(/m\s*[³3ª]\s*[\/l1]\s*h/gi, 'm3/h').replace(/m3h\b/gi, 'm3/h');
  var out = { nominal: '', k: '', marque: '' };
  var debits = [], re = /(\d[\d .,]*\d|\d)\s*m3\/h/gi, x;
  while ((x = re.exec(t))) { var n = plNombre(x[1]); if (n >= 10 && n <= 500000) debits.push(n); }
  // l/s souvent lu « 1/s », « I/s » ou « US » : accepté juste après un nombre
  var rl = /(\d[\d .,]*\d|\d)\s*(?:[l1I|]\s*\/\s*s|US|Us|lS)\b/g;
  while ((x = rl.exec(t))) { var l = plNombre(x[1]); if (l >= 3 && l <= 150000) debits.push(l * 3.6); }
  if (debits.length) out.nominal = plFr(Math.round(Math.max.apply(null, debits))); // plaque : débit maximal / nominal
  var rk = /(?:^|[^a-z])k\s*(?:-?\s*(?:faktor|factor|facteur|wert|value|valeur))?\s*[=:]\s*(\d+(?:[.,]\d+)?)/i.exec(t);
  if (rk) { var k = plNombre(rk[1]); if (k > 0 && k < 10000) out.k = plFr(k); }
  var bas = t.toLowerCase().replace(/[^a-z0-9&äöü]+/g, ' ');
  for (var i = 0; i < PL_MARQUES.length; i++) {
    var mq = PL_MARQUES[i].toLowerCase().replace(/[^a-z0-9&äöü]+/g, ' ').trim();
    if ((' ' + bas + ' ').indexOf(' ' + mq + ' ') !== -1) { out.marque = PL_MARQUES[i].replace('Fläkt', 'Flakt').replace('Köttermann', 'Kottermann'); break; }
  }
  return out;
}

function plAbs(chemin) { return new URL(chemin, location.href).href; }

function plWorkerPret() {
  clearTimeout(_plArret);
  _plArret = setTimeout(function () { if (_plWorker) { _plWorker.then(function (w) { w.terminate(); }).catch(function () {}); _plWorker = null; } }, 120000);
  if (_plWorker) return _plWorker;
  _plWorker = loadScriptOnce(PL_OCR.lib).then(function () {
    return Tesseract.createWorker('fra', 1, {
      workerPath: plAbs(PL_OCR.worker), corePath: plAbs(PL_OCR.core), langPath: plAbs(PL_OCR.langues),
      gzip: false, cacheMethod: 'none', workerBlobURL: false
    });
  });
  _plWorker.catch(function () { _plWorker = null; });
  return _plWorker;
}

// Image réduite à 2000 px au plus, en niveaux de gris (lecture plus sûre et plus rapide)
function plPreparer(blob) {
  return new Promise(function (resolve, reject) {
    var url = URL.createObjectURL(blob), img = new Image();
    img.onload = function () {
      var r = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
      var c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * r); c.height = Math.round(img.naturalHeight * r);
      var g = c.getContext('2d');
      g.filter = 'grayscale(1) contrast(1.3)';
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c);
    };
    img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Image illisible')); };
    img.src = url;
  });
}

function plFenetre(html) {
  var f = document.getElementById('plaque-lecture');
  if (!f) {
    f = document.createElement('div');
    f.id = 'plaque-lecture';
    f.className = 'calc-fond apercu-fond';
    f.onclick = function (ev) { if (ev.target === f) plFermer(); };
    document.body.appendChild(f);
  }
  f.innerHTML = '<div class="apercu-boite pl-boite"><div class="apercu-barre"><b>Lecture de la plaque</b>' +
    '<button type="button" class="btn btn-gray btn-small" onclick="plFermer();">Fermer</button></div><div class="pl-corps">' + html + '</div></div>';
}

function plFermer() {
  var f = document.getElementById('plaque-lecture');
  if (f) f.remove();
}

function plaqueLire(typeId) {
  var inst = plaqueInstCourante(typeId);
  if (!inst || !inst.data._plaque) return;
  var cible = { typeId: typeId, idx: state.currentInstIndex, missionId: state.currentMissionId };
  plFenetre('<p class="subtitle">Lecture en cours, sur la tablette… (la première fois, quelques secondes de plus)</p>');
  Promise.all([getPhotoBlob(inst.data._plaque), plWorkerPret()]).then(function (r) {
    if (!r[0]) throw new Error('Photo introuvable');
    return plPreparer(r[0]).then(function (c) { return r[1].recognize(c); });
  }).then(function (res) {
    if (!document.getElementById('plaque-lecture')) return;
    var texte = (res && res.data && res.data.text || '').trim();
    plAfficher(cible, texte);
  }).catch(function (err) {
    if (!document.getElementById('plaque-lecture')) return;
    plFenetre('<p>La lecture n’a pas pu se faire : ' + escapeHtml(err && err.message || String(err)) + '</p><p class="subtitle">Saisissez les données de la plaque à la main (« Plus » › Données de la plaque).</p>');
  });
}

function plChamps(typeId) {
  var t = getInstallationType(typeId);
  var aMarque = t && t.fields.some(function (f) { return f.key === 'marque'; });
  return [
    { cle: 'nominal', champ: '_nominal', label: 'Débit nominal', unite: 'm³/h' },
    { cle: 'k', champ: '_k', label: 'Facteur K', unite: '' }
  ].concat(aMarque ? [{ cle: 'marque', champ: 'marque', label: 'Marque', unite: '' }] : []);
}

function plAfficher(cible, texte) {
  var m = getCurrentMission(), inst = m && m.installations[cible.typeId] && m.installations[cible.typeId][cible.idx];
  if (!inst) { plFermer(); return; }
  var trouve = plaqueAnalyser(texte), h = '', n = 0;
  plChamps(cible.typeId).forEach(function (c) {
    if (!trouve[c.cle]) return;
    n++;
    var deja = inst.data[c.champ] && String(inst.data[c.champ]) !== String(trouve[c.cle]);
    h += '<label class="pl-ligne"><input type="checkbox" data-champ="' + c.champ + '" data-valeur="' + escapeHtml(trouve[c.cle]) + '"' + (deja ? '' : ' checked') + '>' +
      '<span><b>' + escapeHtml(c.label) + '</b> : ' + escapeHtml(trouve[c.cle]) + (c.unite ? ' ' + c.unite : '') +
      (deja ? '<span class="subtitle"> (déjà saisi : ' + escapeHtml(inst.data[c.champ]) + ')</span>' : '') + '</span></label>';
  });
  var corps = n ? '<p class="subtitle">Trouvé sur la plaque, à vérifier avant de reprendre :</p>' + h +
      '<button type="button" class="btn btn-primary" onclick="plReprendre(\'' + cible.typeId + '\',' + cible.idx + ');">Reprendre dans la fiche</button>'
    : '<p>Aucun débit nominal ni facteur K reconnu.</p><p class="subtitle">Reprenez la photo de plus près, bien en face et sans reflet, ou saisissez les valeurs à la main.</p>';
  corps += '<details class="pl-texte"' + (n ? '' : ' open') + '><summary>Texte lu</summary><pre>' + escapeHtml(texte || '(rien)') + '</pre></details>';
  plFenetre(corps);
}

function plReprendre(typeId, idx) {
  var m = getCurrentMission(), inst = m && m.installations[typeId] && m.installations[typeId][idx];
  if (!inst) { plFermer(); return; }
  var cases = document.querySelectorAll('#plaque-lecture input[data-champ]');
  Array.prototype.forEach.call(cases, function (c) { if (c.checked) inst.data[c.getAttribute('data-champ')] = c.getAttribute('data-valeur'); });
  persistMissions();
  plFermer();
  render();
}

console.log('✓ Lecture de la plaque chargée');
