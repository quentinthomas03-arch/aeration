// reprise-dimensions.js - Reprendre les dimensions d'une autre installation (v2.54, idée de Quentin du 2026-12-13)
//
// « Reprendre de… » (js/terrain-assist.js) recopie ce qui se répète pendant une visite (date, bâtiment,
// constats) mais exprès jamais les dimensions. Sur une grosse installation (gaines identiques d'un même
// réseau, locaux en série, blocs sanitaires), on les ressaisissait pourtant à chaque fiche.
// En tête d'une partie qui a des dimensions encore vides : « Reprendre les dimensions de X : … » recopie
// forme et diamètre / côtés du conduit, largeur, longueur, hauteur, surface, volume, nombre de points de
// la grille, nombre de bouches, de WC, de lavabos, de douches…, depuis la voisine la plus proche du même
// type qui les a, ou d'une autre choisie dans la liste. Les valeurs sont affichées avant d'être reprises ;
// seules les cases vides sont remplies ; jamais une mesure d'air, un débit, une référence ni un avis.

var RD_DIMENSIONS = /(forme|diametre|cote1|cote2|largeur|longueur|hauteur|surface|volume|nb_axes|nb_points|nombre_bouches|wc_urinoirs|douches|lavabos|nombre_dimensions|nombre_captage|nombre_points_mesure|nb_fentes|nb_machines|_mm$|_cm$|h_mm)/;
var RD_EXCLUS = /(debit|vitesse_ouvertures|reference|reco|critere|_n1|mesure_|temperature|pression)/;

function rdChamps(typeId) {
  var t = getInstallationType(typeId);
  if (!t) return [];
  return t.fields.filter(function (f) {
    return ['computed', 'section', 'grid', 'photo', 'textarea'].indexOf(f.type) === -1 && RD_DIMENSIONS.test(f.key) && !RD_EXCLUS.test(f.key);
  }).map(function (f) { return f.key; });
}

function rdVide(v) { return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length); }

// Champs de dimensions encore vides dans l'installation, parmi `keys` (ceux d'une partie de la fiche)
function rdAReprendre(typeId, keys, inst) {
  var dims = rdChamps(typeId);
  return keys.filter(function (k) { return dims.indexOf(k) !== -1 && rdVide(inst.data[k]); });
}

// Installations du même type qui ont au moins une de ces valeurs : la plus proche avant, puis après, puis les autres
function rdSources(m, typeId, idx, keys) {
  var list = (m && m.installations[typeId]) || [], out = [];
  var ok = function (i) { return i !== idx && list[i] && keys.some(function (k) { return !rdVide(list[i].data[k]); }); };
  for (var i = idx - 1; i >= 0; i--) if (ok(i)) out.push(i);
  for (var j = idx + 1; j < list.length; j++) if (ok(j)) out.push(j);
  return out;
}

function rdValeurTexte(typeId, k, v) {
  var f = getInstallationType(typeId).fields.filter(function (x) { return x.key === k; })[0];
  var label = f ? String(f.label).replace(/\s*\(([^)]*)\)\s*$/, '') : k, unite = f && /\(([^)]*)\)\s*$/.exec(f.label);
  var val = Array.isArray(v) ? v.join(', ') : (typeof frDisplay === 'function' ? frDisplay(v) : String(v));
  return label + ' ' + val + (unite && /^(cm|mm|m|m²|m³|m2|m3)$/.test(unite[1]) ? ' ' + unite[1] : '');
}

// keys : champs de la partie affichée (ou de toute la fiche)
function rdHtml(typeId, keys, inst) {
  var m = getCurrentMission(), idx = state.currentInstIndex;
  if (!m || !inst) return '';
  var vides = rdAReprendre(typeId, keys, inst);
  if (!vides.length) return '';
  var sources = rdSources(m, typeId, idx, vides);
  if (!sources.length) return '';
  var choix = state.rdSource && state.rdSource[typeId], list = m.installations[typeId];
  var src = sources.filter(function (i) { return String(list[i].id) === String(choix); })[0];
  if (src === undefined) src = sources[0];
  var d = list[src].data, t = getInstallationType(typeId);
  var reprises = vides.filter(function (k) { return !rdVide(d[k]); });
  var nom = function (i) { return overviewRowTitle({ type: t, inst: list[i], idx: i }); };
  var h = '<div class="rd-bloc"><button type="button" class="phrases-toggle" onclick="rdAppliquer(\'' + typeId + '\',\'' + list[src].id + '\',\'' + vides.join(',') + '\');">' + ICONS.copy +
    ' Reprendre les dimensions de ' + escapeHtml(nom(src)) + ' : ' + escapeHtml(reprises.map(function (k) { return rdValeurTexte(typeId, k, d[k]); }).join(' · ')) + '</button>';
  if (sources.length > 1) {
    h += '<select class="input rd-autre" aria-label="Reprendre les dimensions d’une autre installation" onchange="rdChoisir(\'' + typeId + '\',this.value);">';
    sources.forEach(function (i) { h += '<option value="' + list[i].id + '"' + (i === src ? ' selected' : '') + '>' + (i === src ? 'Prises sur : ' : 'Plutôt sur : ') + escapeHtml(nom(i)) + '</option>'; });
    h += '</select>';
  }
  return h + '</div>';
}

function rdChoisir(typeId, instId) {
  if (!state.rdSource) state.rdSource = {};
  state.rdSource[typeId] = instId;
  render();
}

function rdAppliquer(typeId, srcId, keysCsv) {
  var m = getCurrentMission(), list = m && m.installations[typeId];
  var inst = list && list[state.currentInstIndex], src = list && list.filter(function (x) { return String(x.id) === String(srcId); })[0];
  if (!inst || !src || src === inst) return;
  rdAReprendre(typeId, String(keysCsv).split(','), inst).forEach(function (k) {
    if (!rdVide(src.data[k])) inst.data[k] = Array.isArray(src.data[k]) ? src.data[k].slice() : src.data[k];
  });
  if (typeof applyCalculations === 'function') applyCalculations(typeId, inst);
  if (typeof touchInstallation === 'function') touchInstallation(inst);
  persistMissions();
  render();
}

// Partie d'une fiche (écran par écran ou fiche sur une page)
function rdEtapeHtml(typeId, steps, step, inst) {
  if (!steps || !steps[step]) return '';
  return rdHtml(typeId, steps[step].fields.map(function (f) { return typeof f === 'string' ? f : f.key; }), inst);
}

console.log('✓ Reprise des dimensions chargée');
