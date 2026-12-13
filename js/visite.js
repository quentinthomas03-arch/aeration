// visite.js - Préparer la visite : notes pratiques et matériel à emporter (chantier du 2026-10-04)
//
//  - Notes pour la prochaine visite : sur la mission (m.notesSite) et sur chaque installation
//    (inst.data._note). Infos pratiques (clé, nacelle, horaires, contact) : jamais dans le rapport,
//    reprises à la visite suivante et affichées en tête de mission et de fiche.
//  - Photo de l'accès (v2.52, idée retenue le 2026-12-13) : trappe, échelle, local technique, chemin
//    vers l'installation (inst.data._acces, identifiant de l'image en IndexedDB). Hors rapport, reprise
//    l'année suivante avec la note, montrée en tête de fiche et dans « Préparer la visite » : un
//    technicien qui ne connaît pas le site trouve l'installation comme l'habitué.
//  - Matériel à emporter : déduit des mesures prévues dans les fiches des installations de la mission
//    (champs de vitesse, de pression, de concentration…), avec l'étalonnage des appareils du profil.
//    Case à cocher au départ du bureau (m._materiel, propre à la visite).

// ————————————————————————————————————————————
// Notes
// ————————————————————————————————————————————

function notesSiteCarteHtml(m) {
  if (!m.notesSite) return '';
  return '<div class="card notes-carte"><div class="notes-titre">' + ICONS.clipboard + '<b>Notes pour cette visite</b>' +
    '<button type="button" class="btn btn-gray btn-small" onclick="state.view=\'preparation\';render();">Modifier</button></div>' +
    '<div class="notes-texte">' + escapeHtml(m.notesSite) + '</div></div>';
}

function majNotesSite(v) {
  var m = getCurrentMission();
  if (!m) return;
  m.notesSite = String(v || '').slice(0, 2000);
  persistMissions();
}

// Fiche d'installation : rappel en tête, champ en bas
function noteInstallationBandeauHtml(inst) {
  if (!inst || (!inst.data._note && !inst.data._acces)) return '';
  var texte = inst.data._note ? '<b>Note pour la visite :</b> ' + escapeHtml(inst.data._note) : '<b>Accès :</b> voir la photo';
  return '<div class="note-bandeau">' + ICONS.clipboard + '<span>' + texte + '</span>' + accesVignetteHtml(inst) + '</div>';
}

function accesVignetteHtml(inst) {
  var id = inst && inst.data._acces;
  if (!id) return '';
  return '<img class="acces-vignette" alt="Photo de l’accès" data-photo-src="' + escapeHtml(id) + '" onclick="openPhotoViewer(\'' + escapeHtml(id) + '\');">';
}

function accesPhotoChampHtml(typeId, inst) {
  var input = '<input type="file" accept="image/*" capture="environment" style="display:none;" onchange="accesPhotoAjouter(\'' + typeId + '\',this);">';
  if (!inst.data._acces) return '<label class="btn btn-gray btn-small note-ajout">' + ICONS.plus + ' Photo de l’accès' + input + '</label>';
  return '<div class="acces-ligne">' + accesVignetteHtml(inst) + '<span class="subtitle">Photo de l’accès, reprise l’an prochain (hors rapport)</span>' +
    '<label class="btn btn-gray btn-small">Reprendre' + input + '</label>' +
    '<button type="button" class="btn btn-gray btn-small" aria-label="Supprimer la photo de l’accès" onclick="accesPhotoSupprimer(\'' + typeId + '\');">' + ICONS.trash + '</button></div>';
}

function accesInstCourante(typeId) {
  var m = getCurrentMission();
  return m && m.installations[typeId] ? m.installations[typeId][state.currentInstIndex] : null;
}

function accesPhotoAjouter(typeId, input) {
  var file = input.files && input.files[0];
  input.value = '';
  var inst = accesInstCourante(typeId);
  if (!file || !inst) return;
  compressImageFile(file).then(function (blob) {
    var id = generatePhotoId(), ancien = inst.data._acces;
    return savePhotoBlob(id, blob).then(function () {
      inst.data._acces = id;
      persistMissions();
      if (ancien && typeof referencedPhotoIds === 'function' && !referencedPhotoIds()[ancien]) deletePhotoBlob(ancien).catch(function () {});
      render();
    });
  }).catch(function (err) { alert('Impossible d’enregistrer la photo :\n\n' + err.message); });
}

function accesPhotoSupprimer(typeId) {
  var inst = accesInstCourante(typeId);
  if (!inst || !inst.data._acces || !confirm('Supprimer la photo de l’accès ?')) return;
  var ancien = inst.data._acces;
  delete inst.data._acces;
  persistMissions();
  if (typeof referencedPhotoIds === 'function' && !referencedPhotoIds()[ancien]) deletePhotoBlob(ancien).catch(function () {});
  render();
}

function noteInstallationChampHtml(typeId, inst) {
  if (!inst) return '';
  var ouvert = inst.data._note || state.noteOuverte === typeId + ':' + state.currentInstIndex;
  if (!ouvert) {
    return '<div class="acces-boutons"><button type="button" class="btn btn-gray btn-small note-ajout" onclick="state.noteOuverte=\'' + typeId + ':\'+state.currentInstIndex;render();">' + ICONS.plus + ' Note pour la prochaine visite</button>' +
      accesPhotoChampHtml(typeId, inst) + '</div>';
  }
  return '<div class="card note-champ"><label class="label" for="note-inst">Note pour la prochaine visite (hors rapport)</label>' +
    '<textarea class="input" id="note-inst" rows="2" maxlength="500" placeholder="Chemin, accès, clé, nacelle, horaire, contact…" onchange="majNoteInstallation(\'' + typeId + '\',this.value);">' + escapeHtml(inst.data._note || '') + '</textarea>' +
    '<div class="mt-8">' + accesPhotoChampHtml(typeId, inst) + '</div></div>';
}

function majNoteInstallation(typeId, v) {
  var m = getCurrentMission(), inst = m && m.installations[typeId] && m.installations[typeId][state.currentInstIndex];
  if (!inst) return;
  var t = String(v || '').trim().slice(0, 500);
  if (t) inst.data._note = t; else delete inst.data._note;
  persistMissions();
  render();
}

// ————————————————————————————————————————————
// Matériel à emporter, déduit des mesures prévues dans les fiches
// ————————————————————————————————————————————

var MATERIEL = [
  { k: 'anemometre', nom: 'Anémomètre', detail: 'vitesses d’air (grilles de points, conduits, ouvertures)' },
  { k: 'debit', nom: 'Cône de mesure de débit ou balomètre', detail: 'débits aux bouches et grilles' },
  { k: 'manometre', nom: 'Manomètre différentiel', detail: 'pressions statiques, pertes de charge, dépressions' },
  { k: 'thermometre', nom: 'Thermomètre', detail: 'température dans le conduit ou du local' },
  { k: 'ambiance', nom: 'Hygromètre et baromètre', detail: 'conditions ambiantes des sorbonnes' },
  { k: 'fumigene', nom: 'Générateur de fumée', detail: 'test au fumigène' },
  { k: 'concentration', nom: 'Mesure ou prélèvement des concentrations', detail: 'poussières, aérosols (recyclage, fluides de coupe)' },
  { k: 'metre', nom: 'Mètre ou télémètre', detail: 'dimensions des ouvertures, conduits et locaux' }
];
var MATERIEL_TYPES_DEBIT_BOUCHES = ['bureaux', 'erp', 'sanitaires', 'local_specifique', 'locaux_fumeurs'];

// Matériel requis par un type d'après ses champs de saisie : { cle: true }
function materielPourType(t) {
  var out = {};
  var etapes = (typeof WIZARD_STEPS !== 'undefined' && WIZARD_STEPS[t.id]) || [];
  t.fields.forEach(function (f) {
    if (f.type !== 'number' && f.type !== 'grid') return;
    var k = f.key, lab = String(f.label || '');
    if (/_n1$|reference|recommand|inrs|vlep|effectif|nb_|nombre|precedent/.test(k)) return;
    if (/m\/s/.test(lab)) out.anemometre = true;
    if (/debit_cone/.test(k) || (MATERIEL_TYPES_DEBIT_BOUCHES.indexOf(t.id) !== -1 && /^debit/.test(k))) out.debit = true;
    if (/pression_statique|perte_charge|depression|difference_pression/.test(k)) out.manometre = true;
    if (/temperature/.test(k)) out.thermometre = true;
    if (/hygrometrie|pression_atmospherique/.test(k)) out.ambiance = true;
    if (/^conc_/.test(k)) out.concentration = true;
    if (/largeur|longueur|hauteur|diametre|cote|_mm/.test(k)) out.metre = true;
  });
  // Test au fumigène demandé par la fiche : titre d'écran, sous-titre (« #Test au fumigène ») ou champ
  // (test_fumigene…) — les écrans regroupés le 2026-11-27 n'ont plus d'écran « Test au fumigène »
  if (etapes.some(function (s) { return /fumig/i.test(s.title) || s.fields.some(function (k) { return /fumig/i.test(k); }); })) out.fumigene = true;
  return out;
}

function materielMission(m) {
  var parCle = {};
  INSTALLATION_TYPES.forEach(function (t) {
    if (!(m.installations[t.id] || []).length) return;
    var req = materielPourType(t);
    Object.keys(req).forEach(function (k) { (parCle[k] = parCle[k] || []).push(t.label.replace(/\s*\(.*\)\s*$/, '')); });
  });
  return MATERIEL.filter(function (x) { return parCle[x.k]; }).map(function (x) { return { k: x.k, nom: x.nom, detail: x.detail, types: parCle[x.k] }; });
}

// ————————————————————————————————————————————
// Écran « Préparer la visite »
// ————————————————————————————————————————————

function renderPreparation() {
  var m = getCurrentMission();
  if (!m) { state.view = 'home'; return renderHome(); }
  var h = '<button class="back-btn" onclick="state.view=\'mission-detail\';render();">' + ICONS.arrowLeft + ' ' + escapeHtml(missionNom(m)) + '</button>';
  h += '<div class="card"><h1>' + ICONS.clipboard + ' Préparer la visite</h1><p class="subtitle">Avant de partir du bureau : notes pratiques, matériel, appareils, étiquettes.</p></div>';

  h += '<div class="card"><div class="section-title">Notes pour la visite</div>' +
    '<p class="subtitle">Accès, clés, nacelle, horaires, interlocuteur… Hors rapport, reprises l’année suivante.</p>' +
    '<textarea class="input" id="notes-site" rows="4" maxlength="2000" placeholder="Ex. : badge à l’accueil, toiture par l’échelle du bâtiment B, cabine de peinture à mesurer avant 10 h" onchange="majNotesSite(this.value);">' + escapeHtml(m.notesSite || '') + '</textarea></div>';

  var notes = overviewOrderedItems(m).filter(function (it) { return it.inst.data._note || it.inst.data._acces; });
  if (notes.length) {
    h += '<div class="card"><div class="section-title">Notes sur les installations</div><div class="prep-notes">';
    notes.forEach(function (it) {
      h += '<button type="button" class="prep-note" onclick="openOverviewInstallation(\'' + it.type.id + '\',' + it.idx + ');"><b>' + escapeHtml(overviewRowTitle(it)) + '</b><span class="subtitle">' + escapeHtml(it.inst.data._note || 'Photo de l’accès') + '</span>' +
        (it.inst.data._acces ? '<img class="acces-vignette" alt="" data-photo-src="' + escapeHtml(it.inst.data._acces) + '">' : '') + '</button>';
    });
    h += '</div></div>';
  }

  // Quantités prévues au devis, comparées dans « Vérifier avant de partir »
  var typesMission = INSTALLATION_TYPES.filter(function (t) { return (m.typesSelectionnes || []).indexOf(t.id) !== -1; });
  if (typesMission.length) {
    var dv = m.devis || {};
    h += '<div class="card"><div class="section-title">Quantités prévues au devis</div><p class="subtitle">Facultatif. Un écart avec les installations de la mission est signalé avant de partir.</p><div class="devis-liste">';
    typesMission.forEach(function (t) {
      h += '<label class="devis-ligne" for="devis-' + t.id + '"><span>' + escapeHtml(t.label) + '</span><input type="text" inputmode="numeric" class="input" id="devis-' + t.id + '" value="' + (dv[t.id] || '') + '" placeholder="—" onchange="majDevis(\'' + t.id + '\',this.value);"></label>';
    });
    h += '</div></div>';
  }

  var mat = materielMission(m), coche = m._materiel || {};
  h += '<div class="card"><div class="section-title">Matériel à emporter</div><p class="subtitle">D’après les mesures prévues dans les fiches des installations de la mission.</p>';
  if (!mat.length) h += '<p class="subtitle">Aucune installation sélectionnée.</p>';
  mat.forEach(function (x) {
    h += '<label class="prep-item"><input type="checkbox" id="mat-' + x.k + '"' + (coche[x.k] ? ' checked' : '') + ' onchange="cocherMateriel(\'' + x.k + '\',this.checked);">' +
      '<span><b>' + escapeHtml(x.nom) + '</b><span class="subtitle">' + escapeHtml(x.detail) + ' · ' + escapeHtml(x.types.join(', ')) + '</span></span></label>';
  });
  h += '</div>';

  // Appareils choisis pour la mission, sinon ceux du profil
  var choisis = Array.isArray(m.appareilsMesure) ? m.appareilsMesure : [];
  var appareils = choisis.length ? choisis : ((typeof getAppareils === 'function') ? getAppareils() : []);
  h += '<div class="card"><div class="section-title">Appareils de mesure' + (choisis.length ? ' de la mission' : '') + '</div>';
  if (!appareils.length) h += '<p class="subtitle">Aucun appareil dans votre profil. Ajoutez-les dans « Profil » pour suivre leur étalonnage.</p>';
  appareils.forEach(function (a) {
    h += '<div class="prep-appareil"><span>' + escapeHtml(appareilLibelle(a)) + '</span>' + etalonnageBadge(a) + '</div>';
  });
  h += '</div>';

  if (typeof imprimerEtiquettesQr === 'function') {
    h += '<button class="btn btn-gray" onclick="imprimerEtiquettesQr();">' + ICONS.tag + ' Imprimer les étiquettes QR</button>';
  }
  return h;
}

function majDevis(typeId, v) {
  var m = getCurrentMission();
  if (!m) return;
  var n = parseInt(String(v || '').trim(), 10);
  m.devis = m.devis || {};
  if (n > 0) m.devis[typeId] = n; else delete m.devis[typeId];
  persistMissions();
}

// Écarts entre le devis et la mission (« Vérifier avant de partir »)
function devisEcarts(m) {
  var dv = m.devis || {}, out = [];
  if (!Object.keys(dv).length) return out;
  INSTALLATION_TYPES.forEach(function (t) {
    var prevu = dv[t.id] || 0, n = (m.installations[t.id] || []).length;
    if (prevu && n !== prevu) out.push('Devis : ' + prevu + ' × ' + t.label + ', ' + n + ' dans la mission.');
    else if (!prevu && n) out.push(t.label + ' : ' + n + ' dans la mission, non prévu(s) au devis.');
  });
  return out;
}

function cocherMateriel(k, on) {
  var m = getCurrentMission();
  if (!m) return;
  m._materiel = m._materiel || {};
  if (on) m._materiel[k] = true; else delete m._materiel[k];
  persistMissions();
}

console.log('✓ Préparation de visite chargée');
