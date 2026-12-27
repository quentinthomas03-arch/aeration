// mesures-libres.js - Mesures complémentaires libres sur n'importe quelle fiche (retour terrain du 2026-12-11)
//
// Pour le technicien expérimenté et les cas particuliers : une mesure que la fiche ne prévoit pas
// (dépression d'un local, débit d'une bouche supplémentaire, vitesse en un point, CO2…), avec la valeur
// à laquelle il la compare et la SOURCE de cette valeur, qu'il indique lui-même (l'appli n'invente aucune
// référence). Rangées dans le menu ⋯ de la fiche, et dans le rapport (4.6).
//
// Règle d'avis, reprise du Rapso (js/calculations.js) :
//  - référence de l'installation (dossier, constructeur, client) : mesuré ≥ POURCENTAGE_REF × référence
//    (« Pourcentage_Ref_TABx », comme les débits et vitesses des fiches) ;
//  - valeur recommandée ou réglementaire (guide, norme, texte) : mesuré ≥ valeur (comme la valeur INRS
//    quand il n'y a pas de référence, avisVitesse) ;
//  - valeur maximale (concentration, bruit…) : mesuré ≤ valeur ;
//  - pas de valeur ou « / » : « Sans Objet - Absence de Val. de Réf. » (mesure pour information).
// Ces mesures n'entrent pas dans l'avis calculé de l'installation (formules du Rapso inchangées) :
// quand l'une est non satisfaisante, la fiche le signale pour que le technicien le reprenne dans son commentaire.
// Données : inst.data._mesuresLibres = [{ id, libelle, valeur, unite, ref, nature: 'ref'|'reco'|'max', source, n1 }]

var ML_UNITES = ['m³/h', 'm/s', 'vol/h', 'Pa'];
var ML_NATURES = [
  { id: 'ref', label: 'Référence de l’installation', aide: 'dossier, constructeur, client : satisfaisant à partir de ' + Math.round(POURCENTAGE_REF * 100) + ' %' },
  { id: 'reco', label: 'Valeur recommandée ou réglementaire', aide: 'guide, norme, texte : à atteindre' },
  { id: 'max', label: 'Valeur maximale', aide: 'à ne pas dépasser' }
];

function mlListe(inst) { return inst && inst.data && Array.isArray(inst.data._mesuresLibres) ? inst.data._mesuresLibres : []; }

function mlAvis(x) {
  var mes = num(x.valeur), refStr = String(x.ref === undefined ? '' : x.ref).trim(), ref = num(refStr);
  if (refStr === '' || refStr === '/') return 'Sans Objet - Absence de Val. de Réf.';
  if (isNaN(mes) || isNaN(ref)) return 'Impossible de se prononcer';
  if (x.nature === 'max') return mes <= ref ? 'Satisfaisant' : 'Non Satisfaisant';
  if (x.nature === 'reco') return mes >= ref ? 'Satisfaisant' : 'Non Satisfaisant';
  return mes >= ref * POURCENTAGE_REF ? 'Satisfaisant' : 'Non Satisfaisant';
}

function mlNatureLabel(id) { var n = ML_NATURES.filter(function (x) { return x.id === id; })[0]; return n ? n.label : ML_NATURES[0].label; }

// Mesure « en cours » de la fiche courante
function mlInstCourante(typeId) {
  var m = getCurrentMission();
  return m && m.installations[typeId] && m.installations[typeId][state.currentInstIndex];
}

function mlAjouter(typeId) {
  var inst = mlInstCourante(typeId);
  if (!inst) return;
  if (!Array.isArray(inst.data._mesuresLibres)) inst.data._mesuresLibres = [];
  inst.data._mesuresLibres.push({ id: 'ml' + Date.now().toString(36), libelle: '', valeur: '', unite: 'm³/h', ref: '', nature: 'ref', source: '' });
  state.outilFiche = { cle: typeId + ':' + state.currentInstIndex, k: 'mesure' };
  touchInstallation(inst);
  persistMissions();
  render();
}

function mlMaj(typeId, i, cle, v) {
  var inst = mlInstCourante(typeId), x = mlListe(inst)[i];
  if (!x) return;
  x[cle] = typeof v === 'string' ? v.trim() : v;
  touchInstallation(inst);
  persistMissions();
  render();
}

function mlSupprimer(typeId, i) {
  var inst = mlInstCourante(typeId), l = mlListe(inst), x = l[i];
  if (!x) return;
  l.splice(i, 1);
  if (!l.length) delete inst.data._mesuresLibres;
  touchInstallation(inst);
  persistMissions();
  render();
  scheduleUndo('Mesure « ' + (x.libelle || 'sans nom') + ' » supprimée', function () {
    if (!Array.isArray(inst.data._mesuresLibres)) inst.data._mesuresLibres = [];
    inst.data._mesuresLibres.splice(i, 0, x); persistMissions();
  });
}

// Carte de la fiche (menu ⋯)
function mlCarteHtml(typeId, inst) {
  if (!inst) return '';
  var l = mlListe(inst), t = '\'' + typeId + '\'';
  var h = '<div class="card ml-carte"><div class="section-title">Mesures complémentaires</div>';
  if (!l.length) h += '<p class="subtitle">Une mesure que la fiche ne prévoit pas (cas particulier), avec la valeur à laquelle vous la comparez et sa source. Elle figure dans le rapport.</p>';
  var avisCalcule = (function () { var k = resolveAvisFieldKey(getInstallationType(typeId)); return k ? inst.data[k] : ''; })();
  l.forEach(function (x, i) {
    var a = mlAvis(x), set = function (cle) { return 'mlMaj(' + t + ',' + i + ',\'' + cle + '\',this.value);'; };
    var autre = ML_UNITES.indexOf(x.unite) === -1;
    h += '<div class="ml-mesure">';
    h += '<div class="field"><label class="label">Mesure</label><input type="text" class="input" value="' + escapeHtml(x.libelle || '') + '" placeholder="Ex. dépression du local, bouche n° 3, CO2…" onchange="' + set('libelle') + '"></div>';
    h += '<div class="ml-unites">' + ML_UNITES.concat(['Autre']).map(function (u) {
      var on = u === 'Autre' ? autre : x.unite === u;
      return '<button type="button" class="choice-btn' + (on ? ' selected' : '') + '" aria-pressed="' + on + '" onclick="mlMaj(' + t + ',' + i + ',\'unite\',\'' + (u === 'Autre' ? '' : u) + '\');">' + u + '</button>';
    }).join('') + '</div>';
    if (autre) h += '<div class="field"><label class="label">Unité</label><input type="text" class="input" value="' + escapeHtml(x.unite || '') + '" placeholder="ppm, dB(A), °C…" onchange="' + set('unite') + '"></div>';
    var u = x.unite ? ' (' + escapeHtml(x.unite) + ')' : '';
    h += '<div class="ml-valeurs"><div class="field"><label class="label">Valeur mesurée' + u + '</label><input type="text" inputmode="decimal" class="input" value="' + escapeHtml(x.valeur || '') + '" onchange="' + set('valeur') + '">' +
      (x.n1 ? '<div class="field-hint">Année N-1 : ' + escapeHtml(x.n1) + '</div>' : '') + '</div>';
    h += '<div class="field"><label class="label">Valeur de comparaison' + u + '</label><input type="text" inputmode="decimal" class="input" value="' + escapeHtml(x.ref || '') + '" onchange="' + set('ref') + '">' +
      (String(x.ref || '').trim() !== '/' ? '<button type="button" class="today-btn" onclick="mlMaj(' + t + ',' + i + ',\'ref\',\'/\');">/ Aucune valeur de référence</button>' : '') + '</div></div>';
    if (String(x.ref || '').trim() && String(x.ref).trim() !== '/') {
      h += '<div class="ml-natures">' + ML_NATURES.map(function (n) {
        var on = (x.nature || 'ref') === n.id;
        return '<button type="button" class="choice-btn' + (on ? ' selected' : '') + '" aria-pressed="' + on + '" title="' + escapeHtml(n.aide) + '" onclick="mlMaj(' + t + ',' + i + ',\'nature\',\'' + n.id + '\');">' + n.label + '</button>';
      }).join('') + '</div><p class="subtitle">' + escapeHtml(ML_NATURES.filter(function (n) { return n.id === (x.nature || 'ref'); })[0].aide) + '</p>';
      h += '<div class="field"><label class="label">Source de cette valeur</label><input type="text" class="input' + (x.source ? '' : ' state-required-empty') + '" value="' + escapeHtml(x.source || '') + '" placeholder="Ex. notice constructeur, dossier d’installation 2019, NF EN 14175…" onchange="' + set('source') + '">' +
        (x.source ? '' : '<div class="field-hint">Indiquez d’où vient cette valeur : elle est citée dans le rapport.</div>') + '</div>';
    }
    h += '<div class="ml-pied">' + (String(x.valeur || '').trim() === '' ? '<span class="subtitle">À mesurer</span>' : computedValueHtml(a)) + '<button type="button" class="btn btn-gray btn-small" onclick="mlSupprimer(' + t + ',' + i + ');">' + ICONS.trash + ' Retirer</button></div>';
    if (a === 'Non Satisfaisant' && /^Satisfaisant/.test(String(avisCalcule || ''))) {
      h += '<p class="subtitle ml-alerte">L’avis calculé de l’installation (Satisfaisant) ne tient pas compte de cette mesure : si elle doit le changer, dites-le dans votre commentaire.</p>';
    }
    h += '</div>';
  });
  h += '<button type="button" class="btn btn-gray btn-small" onclick="mlAjouter(' + t + ');">' + ICONS.plus + ' Ajouter une mesure</button>';
  return h + '</div>';
}

// Visite suivante et duplication : la mesure reste prévue (libellé, unité, valeur de comparaison et sa
// source), la valeur mesurée repart vide ; à la visite suivante l'ancienne valeur est rappelée (n1).
function mlPourInstallationSuivante(src, garderN1) {
  var l = Array.isArray(src && src._mesuresLibres) ? src._mesuresLibres : [];
  return l.map(function (x) {
    var y = { id: 'ml' + Math.random().toString(36).slice(2, 9), libelle: x.libelle || '', valeur: '', unite: x.unite || '', ref: x.ref || '', nature: x.nature || 'ref', source: x.source || '' };
    if (garderN1 && String(x.valeur || '').trim()) y.n1 = String(x.valeur).trim();
    return y;
  });
}

// ————————————————————————————————————————————
// Rapport : « 4.6 Mesures complémentaires »
// ————————————————————————————————————————————

function pdfBuildMesuresLibres(m, numero) {
  var lignes = [];
  overviewOrderedItems(m).forEach(function (it) {
    if (it.inst.data && it.inst.data._nonControle) return;
    mlListe(it.inst).filter(function (x) { return String(x.valeur || '').trim() !== ''; }).forEach(function (x) { lignes.push({ it: it, x: x }); });
  });
  if (!lignes.length) return [];
  var s = { fontSize: 8 }, b = { fontSize: 8, bold: true, fillColor: '#DDEBF7' };
  var body = [[Object.assign({ text: 'Installation' }, b), Object.assign({ text: 'Mesure' }, b), Object.assign({ text: 'Valeur mesurée' }, b), Object.assign({ text: 'Valeur de comparaison et source' }, b), Object.assign({ text: 'Avis' }, b)]];
  lignes.forEach(function (l) {
    var x = l.x, u = x.unite ? ' ' + x.unite : '', refStr = String(x.ref || '').trim();
    var cmp = refStr === '' || refStr === '/' ? 'Aucune (mesure pour information)'
      : mlNatureLabel(x.nature) + ' : ' + refStr + u + (x.nature === 'max' ? ' maximum' : '') + '\nSource : ' + (x.source || 'non précisée');
    body.push([
      Object.assign({ text: l.it.type.label.replace(/\s*\(.*\)\s*$/, '') + ' — ' + overviewRowTitle(l.it) + (l.it.inst.data.batiment ? ' (' + l.it.inst.data.batiment + ')' : '') }, s),
      Object.assign({ text: x.libelle || '—' }, s),
      Object.assign({ text: x.valeur + u, alignment: 'center' }, s),
      Object.assign({ text: cmp }, s),
      Object.assign({ text: mlAvis(x), alignment: 'center', bold: true }, s)
    ]);
  });
  return [
    { text: numero + ' MESURES COMPLÉMENTAIRES', bold: true, color: '#00B0F0', fontSize: 12, margin: [0, 30, 0, 6], pageBreak: 'before', pageOrientation: 'portrait' },
    { text: 'Mesures réalisées en complément de celles prévues pour chaque type d’installation, comparées à la valeur indiquée par le technicien avec sa source. Référence de l’installation : satisfaisant à partir de ' + Math.round(POURCENTAGE_REF * 100) + ' % ; valeur recommandée ou réglementaire : à atteindre ; valeur maximale : à ne pas dépasser. Ces mesures sont présentées à part de l’avis de chaque installation.', fontSize: 8.5, italics: true, margin: [0, 0, 0, 10] },
    { table: { headerRows: 1, widths: [110, 90, 60, '*', 70], body: body }, layout: 'lightHorizontalLines' }
  ];
}

console.log('✓ Mesures complémentaires chargées');
