// photo-qualite.js - Photo floue ou trop sombre signalée juste après la prise de vue (v2.51, idée
// retenue le 2026-12-13)
//
// En local technique sombre ou avec des gants, la photo est souvent ratée et on ne le voit qu'au
// rapport. Après l'ajout d'une photo, l'appli mesure sa netteté (variance du laplacien sur une copie
// réduite en niveaux de gris) et sa luminosité moyenne. En dessous des seuils, un bandeau propose de la
// reprendre ; « Garder » la laisse telle quelle. Rien n'est supprimé sans le technicien.
// Seuils réglés le 2026-12-13 sur des images d'essai 1280 px (netteté 1574 nette, 124 avec un flou de 5 px,
// 34 avec 8 px ; luminosité 138 normale, 35 très sombre), volontairement bas pour éviter les fausses
// alertes (un mur uni net a peu de détails) : à ajuster avec les retours du terrain.

var PHOTO_Q_TAILLE = 256;      // côté max de la copie analysée (px)
var PHOTO_Q_SEUIL_FLOU = 50;   // variance du laplacien en dessous de laquelle la photo est dite floue
var PHOTO_Q_SEUIL_SOMBRE = 40; // luminosité moyenne (0-255) en dessous de laquelle elle est dite sombre

// Mesure sur des pixels RGBA (ImageData) : { lum, nettete }
function photoQualiteMesurerPixels(data, w, h) {
  var g = new Float32Array(w * h), somme = 0;
  for (var i = 0, p = 0; i < g.length; i++, p += 4) {
    g[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    somme += g[i];
  }
  var n = 0, s = 0, s2 = 0;
  for (var y = 1; y < h - 1; y++) {
    for (var x = 1; x < w - 1; x++) {
      var k = y * w + x;
      var l = g[k - 1] + g[k + 1] + g[k - w] + g[k + w] - 4 * g[k];
      s += l; s2 += l * l; n++;
    }
  }
  var moy = n ? s / n : 0;
  return { lum: g.length ? somme / g.length : 0, nettete: n ? s2 / n - moy * moy : 0 };
}

function photoQualiteAvis(q) {
  if (!q) return '';
  if (q.lum < PHOTO_Q_SEUIL_SOMBRE) return 'Photo trop sombre';
  // Une photo très sombre a peu de détails : la netteté n'est jugée que sur une photo assez claire
  if (q.nettete < PHOTO_Q_SEUIL_FLOU) return 'Photo floue';
  return '';
}

// Analyse d'une photo enregistrée (blob JPEG) -> Promise<{ lum, nettete }>
function photoQualiteMesurer(blob) {
  return new Promise(function (resolve) {
    var img = new Image(), url = URL.createObjectURL(blob);
    img.onload = function () {
      URL.revokeObjectURL(url);
      var e = Math.min(1, PHOTO_Q_TAILLE / Math.max(img.naturalWidth, img.naturalHeight));
      var c = document.createElement('canvas');
      c.width = Math.max(3, Math.round(img.naturalWidth * e)); c.height = Math.max(3, Math.round(img.naturalHeight * e));
      var ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, c.width, c.height);
      try { resolve(photoQualiteMesurerPixels(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height)); } catch (err) { resolve(null); }
    };
    img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}

// Après l'ajout de photos sur une fiche : la première photo ratée est signalée
function photoQualiteVerifier(typeId, key, ids) {
  if (!ids || !ids.length || typeof getPhotoBlob !== 'function') return;
  var idx = state.currentInstIndex;
  ids.reduce(function (p, id) {
    return p.then(function (trouve) {
      if (trouve) return trouve;
      return getPhotoBlob(id).then(function (b) { return b ? photoQualiteMesurer(b) : null; })
        .then(function (q) { var a = photoQualiteAvis(q); return a ? { id: id, avis: a } : null; });
    });
  }, Promise.resolve(null)).then(function (r) {
    if (r) photoQualiteBandeau(typeId, key, idx, r.id, r.avis);
  });
}

function photoQualiteBandeau(typeId, key, idx, id, avis) {
  photoQualiteFermer();
  var el = document.createElement('div');
  el.id = 'photo-qualite';
  el.className = 'undo-toast photo-qualite';
  el.innerHTML = '<span>' + escapeHtml(avis) + ' : la reprendre ?</span>' +
    '<button type="button" class="undo-toast-btn" onclick="photoQualiteReprendre(\'' + typeId + '\',\'' + key + '\',' + idx + ',\'' + id + '\');">Reprendre</button>' +
    '<button type="button" class="undo-toast-btn" onclick="photoQualiteFermer();">Garder</button>';
  document.body.appendChild(el);
  setTimeout(function () { if (document.getElementById('photo-qualite') === el) photoQualiteFermer(); }, 12000);
}

function photoQualiteFermer() {
  var el = document.getElementById('photo-qualite');
  if (el && el.parentNode) el.parentNode.removeChild(el);
}

// Retire la photo ratée puis rouvre l'appareil photo du même champ (le toucher sur « Reprendre » autorise
// l'ouverture du sélecteur de fichier)
function photoQualiteReprendre(typeId, key, idx, id) {
  photoQualiteFermer();
  var m = getCurrentMission();
  var inst = m && m.installations[typeId] && m.installations[typeId][idx];
  if (inst && Array.isArray(inst.data[key])) {
    inst.data[key] = inst.data[key].filter(function (p) { return p.id !== id; });
    if (typeof touchInstallation === 'function') touchInstallation(inst);
    persistMissions();
    deletePhotoBlob(id);
  }
  render();
  var input = document.querySelector('input[type="file"][onchange*="handleInstallationPhoto(\'' + typeId + '\',\'' + key + '\'"]');
  if (input) input.click();
}
