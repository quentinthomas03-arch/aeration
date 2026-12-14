// sur-site.js - Aides du technicien pendant la visite (v2.62, idées retenues le 2026-12-14)
//
// 1. Installation la plus proche : après « Terminé », quand la fiche est épinglée sur un plan, la suivante
//    proposée est l'épingle pas encore terminée la plus proche sur ce même plan (moins de marche), au lieu
//    de la suivante dans l'ordre de la liste. Sans épingle, rien ne change.
// 2. Temps restant : à partir du rythme réel de la journée (heure à laquelle chaque fiche a été terminée,
//    inst.data._termine, déplacements compris), « ≈ 1 h 40 pour les 23 restantes » dans l'en-tête de la
//    mission. Pour le technicien seul : jamais dans le rapport, rien n'est envoyé.
// 3. Photo légendée : quand une photo sort de l'appli (« Partager » de la visionneuse, zip des photos),
//    le bâtiment, le niveau, le nom de l'installation et la date sont inscrits en bas de l'image.
//    La photo enregistrée et celle du rapport restent intactes.

// ————————————————————————————————————————————
// 1. Installation la plus proche sur le plan
// ————————————————————————————————————————————

// items : liste ordonnée de la mission ; ici : l'installation qu'on quitte. Renvoie l'item le plus proche
// (même plan, pas terminé), ou null. Les positions sont relatives à l'image (0 à 1) : distance approchée.
function procheSuivanteSurPlan(items, ici) {
  var p = ici && ici.inst && ici.inst.data && ici.inst.data._plan;
  if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') return null;
  var meilleur = null, dMin = Infinity;
  items.forEach(function (it) {
    if (it === ici || (it.type.id === ici.type.id && it.idx === ici.idx)) return;
    var q = it.inst.data && it.inst.data._plan;
    if (!q || q.id !== p.id || typeof q.x !== 'number' || typeof q.y !== 'number') return;
    if (installationStatus(it.type, it.inst).state === 'done') return;
    var d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < dMin) { dMin = d; meilleur = it; }
  });
  return meilleur;
}

(function () {
  if (typeof nextInstallationTarget !== 'function') return;
  var suivanteListe = nextInstallationTarget;
  nextInstallationTarget = function (typeId) {
    var m = getCurrentMission();
    if (m) {
      var items = overviewOrderedItems(m);
      var ici = items.filter(function (it) { return it.type.id === typeId && it.idx === state.currentInstIndex; })[0];
      var proche = ici ? procheSuivanteSurPlan(items, ici) : null;
      if (proche) return { type: proche.type, idx: proche.idx, inst: proche.inst, proche: true };
    }
    return suivanteListe.apply(this, arguments);
  };
  if (typeof nextInstallationLabel === 'function') {
    var libelle = nextInstallationLabel;
    nextInstallationLabel = function (next) {
      return libelle.apply(this, arguments) + (next && next.proche ? ' · la plus proche sur le plan' : '');
    };
  }
})();

// ————————————————————————————————————————————
// 2. Temps restant au rythme de la journée
// ————————————————————————————————————————————

var RYTHME_MIN_FICHES = 4;          // fiches terminées aujourd'hui avant d'oser une estimation
var RYTHME_PAUSE_MS = 45 * 60000;   // un écart plus long (repas, réunion) compte pour 45 min au plus

function memeJour(a, b) {
  var x = new Date(a), y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

// { restantes, ms } ou null : temps moyen entre deux fiches terminées aujourd'hui × fiches restantes
function rythmeRestant(m, maintenant) {
  maintenant = maintenant || Date.now();
  var items = overviewOrderedItems(m), heures = [], restantes = 0;
  items.forEach(function (it) {
    if (installationStatus(it.type, it.inst).state === 'done') {
      var t = Number(it.inst.data && it.inst.data._termine);
      if (t && memeJour(t, maintenant)) heures.push(t);
    } else restantes++;
  });
  if (!restantes || heures.length < RYTHME_MIN_FICHES) return null;
  heures.sort(function (a, b) { return a - b; });
  var total = 0;
  for (var i = 1; i < heures.length; i++) total += Math.min(RYTHME_PAUSE_MS, heures[i] - heures[i - 1]);
  var parFiche = total / (heures.length - 1);
  if (!(parFiche > 0)) return null;
  return { restantes: restantes, ms: parFiche * restantes };
}

function rythmeFormat(ms) {
  var mn = Math.max(5, Math.round(ms / 60000 / 5) * 5); // arrondi à 5 min : c'est un ordre d'idée
  var h = Math.floor(mn / 60), r = mn % 60;
  return h ? h + ' h' + (r ? ' ' + (r < 10 ? '0' : '') + r : '') : mn + ' min';
}

function rythmeRestantHtml(m) {
  var r = rythmeRestant(m);
  if (!r) return '';
  return '<span class="rythme-restant" title="Au rythme des fiches terminées aujourd’hui, déplacements compris. Pour vous seul, jamais dans le rapport.">' +
    ICONS.clock + '≈ ' + rythmeFormat(r.ms) + ' pour ' + (r.restantes > 1 ? 'les ' + r.restantes + ' restantes' : 'la dernière') + '</span>';
}

// ————————————————————————————————————————————
// 3. Photo légendée quand elle sort de l'appli
// ————————————————————————————————————————————

function photoLegendeDate(m) {
  var d = (typeof datesInText === 'function') ? datesInText((m.donneesInternes || {}).datesIntervention || m.dateControle) : [];
  return d.length ? new Date(Math.min.apply(null, d.map(Number))).toLocaleDateString('fr-FR') : '';
}

// Légende d'une photo de fiche de la mission ouverte (null si la photo n'est pas dans une fiche)
function photoLegendePourId(id) {
  var m = getCurrentMission();
  if (!m || typeof photosDeLaMission !== 'function') return null;
  var p = photosDeLaMission(m).filter(function (x) { return x.id === id; })[0];
  return p ? p.legende : null;
}

// Blob de la photo avec la légende en bas (bandeau sombre, texte blanc) ; la photo brute si impossible
function photoBlobLegendee(id, legende) {
  return getPhotoBlob(id).then(function (blob) {
    if (!blob || !legende || typeof document === 'undefined' || typeof createImageBitmap !== 'function') return blob;
    return createImageBitmap(blob).then(function (img) {
      var c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      var g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      var taille = Math.max(14, Math.round(Math.min(img.width, img.height) / 28)), marge = Math.round(taille * 0.6);
      g.font = '600 ' + taille + 'px Arial, sans-serif';
      var texte = legende, place = img.width - 2 * marge;
      if (g.measureText(texte).width > place) {
        while (texte.length > 8 && g.measureText(texte + '…').width > place) texte = texte.slice(0, -1);
        texte = texte.trim() + '…';
      }
      var h = taille + 2 * marge;
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.fillRect(0, img.height - h, img.width, h);
      g.fillStyle = '#fff';
      g.textBaseline = 'middle';
      g.fillText(texte, marge, img.height - h / 2);
      return new Promise(function (ok) { c.toBlob(function (b) { ok(b || blob); }, 'image/jpeg', 0.9); });
    }).catch(function () { return blob; });
  });
}

(function () {
  if (typeof photosDeLaMission === 'function') {
    var photos = photosDeLaMission;
    photosDeLaMission = function (m) {
      var liste = photos.apply(this, arguments), date = photoLegendeDate(m);
      liste.forEach(function (p) { p.legende = p.nom.replace(/ – \d+$/, '').replace(/ – /g, ' · ') + (date ? ' · ' + date : ''); });
      return liste;
    };
  }
})();

console.log('✓ Sur site chargé');
