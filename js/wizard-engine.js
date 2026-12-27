// wizard-engine.js - Moteur générique d'écran de saisie en étapes, pour les 17 types autres que
// sanitaires (qui garde son wizard dédié js/wizard-sanitaires.js, premier jet validé sur le terrain
// avant généralisation). Un type y accède dès qu'il a une entrée dans WIZARD_STEPS
// (js/wizard-steps.js) ; sinon il reste sur le rendu à plat existant (renderInstallationForm).
//
// Réutilise entièrement le moteur de données existant (updateInstallationField, applyCalculations,
// persistMissions, evalShowIf, statusClass) ainsi que les helpers d'état à 4 champs partagés avec le
// wizard sanitaires (fieldState/fieldLabelWithTag/fieldHint/computedLabelWithTag, définis dans
// installations.js) — seule la présentation/navigation change, aucun impact sur le calcul ou le
// format de sauvegarde.

var _gwLoadedInstKey = null;

function gwFieldDef(typeId, key) {
  var t = getInstallationType(typeId);
  return t.fields.find(function (f) { return f.key === key; });
}

function gwField(typeId, key, value) {
  if (typeof fpgApresChoix === 'function') { var mm = getCurrentMission(), ii = mm && mm.installations[typeId] && mm.installations[typeId][state.currentInstIndex]; if (ii) fpgApresChoix(typeId, key, ii.data[key]); } // js/fiche-page.js
  var info = typeof ficheSaisie === 'function' ? ficheSaisie(typeId, key, value) : null; // valeur remplacée : « Annuler » (js/fiche-plus.js)
  updateInstallationField(typeId, key, value);
  if (info) ficheProposerAnnulation(typeId, key, info);
}

function gwToggleMulti(typeId, key, option) {
  var m = getCurrentMission();
  var inst = m.installations[typeId][state.currentInstIndex];
  var current = Array.isArray(inst.data[key]) ? inst.data[key] : [];
  var idx = current.indexOf(option);
  if (idx === -1) current.push(option); else current.splice(idx, 1);
  inst.data[key] = current;
  touchInstallation(inst);
  if (typeof applyCalculations === 'function') applyCalculations(typeId, inst);
  persistMissions();
  render();
}

// === Composants de champ tap-friendly (mêmes gabarits que le wizard sanitaires) ===

// « / » = pas de valeur de référence, comme dans les cellules du Rapso (retour du 2026-12-11 : le tech devait
// le taper à la main, et le clavier numérique de la tablette n'a pas de « / »). Champs de valeur de référence
// ou recommandée avec une unité de débit, de vitesse ou de taux ; pas les références d'équipement ni « … par ».
function gwChampReference(f) {
  return /reference|recommand/.test(f.key) && !/^(reference_(local|equipement|machine)|activite_reference_local)$/.test(f.key) &&
    !/_par$/.test(f.key) && /\((m³\/h|m\/s|vol\/h|Pa)/.test(f.label || '');
}
function gwSansReferenceHtml(typeId, f, val) {
  if (!gwChampReference(f) || String(val).trim() === '/') return '';
  return '<button type="button" class="today-btn" title="Aucune valeur de référence" aria-label="Aucune valeur de référence" onclick="gwField(\'' + typeId + '\',\'' + f.key + '\',\'/\');">/ Aucune</button>';
}
// Bouton à droite de la case, sur la même ligne (v2.76) : dessous, il ajoutait une ligne à chaque date et référence
function gwAvecBouton(champ, bouton) { return bouton ? '<div class="champ-bouton">' + champ + bouton + '</div>' : champ; }

function gwBigText(typeId, f, inst) {
  var val = inst.data[f.key] !== undefined ? inst.data[f.key] : '';
  var st = fieldState(f, inst);
  var setter = function (v) { return 'gwField(\'' + typeId + '\',\'' + f.key + '\',' + v + ');'; };
  // Niveau : liste RDC, R+1… ; bâtiment : bâtiments déjà saisis proposés (js/grands-sites.js)
  if (f.key === 'niveau' && typeof gsNiveauSelectHtml === 'function') {
    return '<div class="field-big">' + fieldLabelWithTag(f, st) + gsNiveauSelectHtml(f, inst, setter) + fieldHint(st) + '</div>';
  }
  var suggestions = f.key === 'batiment' && typeof gsBatimentsSuggestionsHtml === 'function' ? gsBatimentsSuggestionsHtml(inst, setter) : '';
  // Bouton gardé une fois utilisé (grisé) : en disparaissant il faisait remonter la fiche et le toucher
  // suivant tombait à côté du champ visé (visite de démonstration du 2026-12-14)
  var today = isVisitDateField(f)
    ? todayButtonHtml('gwField(\'' + typeId + '\',\'' + f.key + '\',todayFr());', val === todayFr()) : '';
  return '<div class="field-big">' + fieldLabelWithTag(f, st) +
    gwAvecBouton('<input type="text" class="input-text-big state-' + st + '" value="' + escapeHtml(val) +
    '"' + (isVisitDateField(f) ? ' inputmode="numeric" placeholder="jj/mm/aaaa"' : '') +
    ' onchange="gwField(\'' + typeId + '\',\'' + f.key + '\',this.value);">', today + gwSansReferenceHtml(typeId, f, val)) + suggestions + fieldHint(st) +
    appareilsRepriseHtml(typeId, f, inst) + '</div>';
}

function gwBigNumber(typeId, f, inst) {
  var val = inst.data[f.key] !== undefined ? inst.data[f.key] : '';
  // Valeur écrite par le calcul (0.87) affichée à la française (0,87), comme une saisie
  if (/^-?\d+\.\d+$/.test(String(val))) val = String(val).replace('.', ',');
  var st = fieldState(f, inst);
  var champ = '<input type="text" inputmode="decimal" class="input-big state-' + st + '" value="' + escapeHtml(val) +
    '" onchange="gwField(\'' + typeId + '\',\'' + f.key + '\',this.value);">';
  if (typeof ficheEstEntier === 'function' && ficheEstEntier(f)) champ = ficheStepper(typeId, f, champ); // − / + (js/fiche-plus.js)
  champ = gwAvecBouton(champ, gwSansReferenceHtml(typeId, f, val));
  if (typeof sgPastillesHtml === 'function') champ += sgPastillesHtml(typeId, f, inst); // valeurs déjà saisies (js/saisie-groupee.js)
  if (typeof pmBoutonHtml === 'function') champ += pmBoutonHtml(typeId, f, inst); // volume mesuré sur le plan (js/plan-mesure.js)
  return '<div class="field-big">' + fieldLabelWithTag(f, st) + champ + fieldHint(st) +
    plausibilityHintHtml(typeId, f, val) + gwN1Hint(typeId, f.key, inst) +
    (typeof fieldAssistHtml === 'function' ? fieldAssistHtml(typeId, f, inst) : '') +
    (typeof aidesMesureHtml === 'function' ? aidesMesureHtml(typeId, f, inst) : '') + // bouches, tour du conduit (js/aides-mesure.js)
    (typeof omAideChampHtml === 'function' ? omAideChampHtml(typeId, f, inst) : '') + '</div>'; // Pitot, valeur recommandée des cabines, fumigène du décapage (js/ou-mesurer.js)
}

// Boutons larges (2 colonnes max) : select/toggle à choix restreint (≤4 options).
// Jusqu'à 6 choix : des boutons, un toucher au lieu de deux (mission jouée en entier, 2026-12-10 : état
// général, batteries, courroie, test fumigène, filtres… étaient des menus). Au-delà, le menu déroulant.
// Une valeur hors de la liste (reprise d'un ancien Rapso) garde le menu, qui seul sait l'afficher.
var GW_BOUTONS_MAX = 6;
function gwEnBoutons(f, inst) {
  if (!f.options || f.options.length > GW_BOUTONS_MAX) return false;
  var v = inst.data[f.key];
  return v === undefined || v === null || v === '' || f.options.indexOf(v) !== -1;
}

function gwChoiceButtons(typeId, f, inst) {
  var val = inst.data[f.key] !== undefined ? inst.data[f.key] : '';
  var st = fieldState(f, inst);
  // Choix longs (phrases du Rapso) : un bouton par ligne, texte à gauche, plutôt que des pavés de 5 lignes
  var liste = f.options.length > 4 && f.options.some(function (o) { return String(o).length > 30; });
  var h = '<div class="field-big">' + fieldLabelWithTag(f, st) + '<div class="choice-grid' + (liste ? ' choix-liste' : '') + ' state-' + st + '">';
  f.options.forEach(function (opt) {
    var jsSafeOpt = String(opt).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    h += '<button type="button" class="choice-btn' + (val === opt ? ' selected' : '') + '" onclick="gwField(\'' +
      typeId + '\',\'' + f.key + '\',\'' + jsSafeOpt + '\');">' + escapeHtml(opt) +
      (optionHint(f, opt) ? ' <span class="choice-hint">' + escapeHtml(optionHint(f, opt)) + '</span>' : '') + '</button>';
  });
  h += '</div>' + fieldHint(st) + '</div>';
  return h;
}

// Variante multi-sélection des boutons larges (checkbox-group) : chaque bouton se coche/décoche
// indépendamment, valeur stockée en tableau (même format que l'ancien rendu à plat).
function gwChoiceButtonsMulti(typeId, f, inst) {
  var current = Array.isArray(inst.data[f.key]) ? inst.data[f.key] : [];
  var st = fieldState(f, inst);
  var h = '<div class="field-big">' + fieldLabelWithTag(f, st) + '<div class="choice-grid state-' + st + '">';
  f.options.forEach(function (opt) {
    var jsSafeOpt = String(opt).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    var checked = current.indexOf(opt) !== -1;
    h += '<button type="button" class="choice-btn' + (checked ? ' selected' : '') + '" onclick="gwToggleMulti(\'' +
      typeId + '\',\'' + f.key + '\',\'' + jsSafeOpt + '\');">' + escapeHtml(opt) + '</button>';
  });
  h += '</div>' + fieldHint(st) + '</div>';
  return h;
}

// select à choix nombreux (> GW_BOUTONS_MAX options) : reste un <select> natif agrandi, pas une grille de boutons.
function gwNativeSelect(typeId, f, inst) {
  var val = inst.data[f.key] !== undefined ? inst.data[f.key] : '';
  var st = fieldState(f, inst);
  var h = '<div class="field-big">' + fieldLabelWithTag(f, st) +
    '<select class="input-text-big state-' + st + '" onchange="gwField(\'' + typeId + '\',\'' + f.key + '\',this.value);">';
  h += selectOptionsHtml(f, val);
  h += '</select>' + fieldHint(st) + '</div>';
  return h;
}

function gwTextarea(typeId, f, inst) {
  var val = inst.data[f.key] !== undefined ? inst.data[f.key] : '';
  var st = fieldState(f, inst);
  return '<div class="field-big">' + fieldLabelWithTag(f, st) +
    '<textarea class="input state-' + st + '" rows="4" onchange="gwField(\'' + typeId + '\',\'' + f.key + '\',this.value);">' +
    escapeHtml(val) + '</textarea>' + fieldHint(st) +
    (typeof constatBoutonHtml === 'function' ? constatBoutonHtml(typeId, f, inst) : '') + // constat rédigé (js/constat.js)
    phrasesTypesHtml(typeId, f) +
    (typeof ficheCommentaireMultiHtml === 'function' ? ficheCommentaireMultiHtml(typeId, f, inst) : '') + '</div>'; // js/fiche-plus.js
}

// Rappel N-1 (js/installations-schema.js N1_COMPARISON_FIELDS) : petit texte sous le champ "mesure
// de cette année" (calculé ou saisi) des types qui ont un mécanisme N-1, distinct du hint "Renseigné"
// des champs saisis (fieldHint) pour ne pas laisser croire que le technicien a lui-même déjà validé
// cette valeur cette année — elle vient de la mission source chargée via "Charger un site précédent".
function gwN1Hint(typeId, key, inst) {
  var pairs = N1_COMPARISON_FIELDS[typeId];
  if (!pairs) return '';
  var pair = pairs.filter(function (p) { return p.current === key; })[0];
  if (!pair) return '';
  var v = inst.data[pair.n1];
  if (v === undefined || v === '') return '';
  v = frDisplay(v);
  // Écart avec la mesure de cette année (js/terrain-assist.js) : signalé en couleur au-delà du seuil,
  // pour revérifier sur place une faute de frappe ou une vraie dérive.
  var e = n1Ecart(inst.data[key], v);
  if (e && e.fort) {
    return '<div class="field-hint field-hint-n1 field-hint-n1-ecart">N-1 : ' + escapeHtml(v) + ' · écart ' +
      formatEcartPct(e.pct) + ' — vérifier la mesure</div>';
  }
  return '<div class="field-hint field-hint-n1">N-1 : ' + escapeHtml(v) + (e ? ' · écart ' + formatEcartPct(e.pct) : '') + '</div>';
}

function gwComputedBadge(typeId, f, inst) {
  var avisKey = typeof resolveAvisFieldKey === 'function' ? resolveAvisFieldKey(getInstallationType(typeId)) : null;
  return '<div class="field-big">' + computedLabelWithTag(f.label) + computedValueHtml(inst.data[f.key]) +
    gwN1Hint(typeId, f.key, inst) +
    (f.key === avisKey && typeof pourquoiAvisHtml === 'function' ? pourquoiAvisHtml(typeId, inst) : '') + '</div>'; // js/pourquoi-avis.js
}

// Grille de points / liste de chargeurs / photo : pas encore repensés en tap-friendly (chantier
// séparé à venir) — on réutilise tel quel le rendu générique existant pour ces widgets.
function gwPassthrough(typeId, f, inst) {
  return '<div class="field-big"><label class="label">' + escapeHtml(f.label) + '</label>' +
    renderFieldInput(typeId, f, inst) + '</div>';
}

// Objectif à atteindre, affiché au-dessus du champ de mesure (js/seuils.js)
function seuilAvant(typeId, f, inst) {
  return (typeof seuilObjectifHtml === 'function') ? seuilObjectifHtml(typeId, f, inst) : '';
}

// Rappel sous un champ (f.note(data) -> texte, ou { texte, alerte }) : ex. ce qu'implique la valeur de
// référence saisie pour l'avis (machines à bois, retour terrain du 2026-11-27)
function gwNoteChamp(f, inst) {
  if (typeof f.note !== 'function') return '';
  var n;
  try { n = f.note(inst.data); } catch (e) { return ''; }
  if (!n) return '';
  if (typeof n === 'string') n = { texte: n };
  return '<div class="field-hint field-note' + (n.alerte ? ' field-hint-warn' : '') + '">' + escapeHtml(n.texte) + '</div>';
}

function gwRenderField(typeId, f, inst) {
  if (f.showIf && !evalShowIf(f.showIf, inst.data)) return '';
  // Choix qui dépendent d'un autre champ (TTS : ventilation et type de cuve selon la forme de la cuve, comme
  // dans le Rapso) ; une valeur déjà saisie hors de la liste reste affichée par le menu natif.
  if (f.optionsSelon) {
    var sous = f.optionsSelon.valeurs[inst.data[f.optionsSelon.key]];
    if (sous) f = Object.assign({}, f, { options: sous });
  }
  switch (f.type) {
    case 'computed': return gwComputedBadge(typeId, f, inst);
    case 'text': return gwBigText(typeId, f, inst) + gwNoteChamp(f, inst);
    case 'number': return seuilAvant(typeId, f, inst) + gwBigNumber(typeId, f, inst) + gwNoteChamp(f, inst);
    case 'textarea': return gwTextarea(typeId, f, inst);
    case 'checkbox-group': return gwChoiceButtonsMulti(typeId, f, inst);
    case 'select':
    case 'toggle':
      return (gwEnBoutons(f, inst) ? gwChoiceButtons(typeId, f, inst) : gwNativeSelect(typeId, f, inst)) + gwNoteChamp(f, inst);
    case 'grid':
      return seuilAvant(typeId, f, inst) + (f.pointEntry ? gwGridPointEntry(typeId, f, inst) : gwPassthrough(typeId, f, inst)) +
        (typeof grilleAberrantsHtml === 'function' ? grilleAberrantsHtml(typeId, f, inst) : '') + // point aberrant (js/mesures.js)
        (typeof positionsPointsHtml === 'function' ? positionsPointsHtml(typeId, f, inst) : '') + // positions des points (js/finitions.js)
        (typeof pitotAlerteHtml === 'function' ? pitotAlerteHtml(typeId, f, inst) : ''); // Pitot sous 4 m/s (js/ou-mesurer.js)
    case 'charger-list':
    case 'photo':
      return gwPassthrough(typeId, f, inst);
    default: return '';
  }
}

// === Étapes : visibilité, navigation, reprise ===

function gwStepFields(typeId, stepDef) {
  var t = getInstallationType(typeId);
  return stepDef.fields.map(function (k) { return t.fields.find(function (f) { return f.key === k; }); }).filter(Boolean);
}

// Sous-titres dans un écran (2026-11-27) : une entrée « #Titre » dans fields (js/wizard-steps.js) ouvre
// une rubrique, affichée seulement si l'un de ses champs l'est. Les écrans regroupés restent lisibles.
function gwEstRubrique(k) { return typeof k === 'string' && k.charAt(0) === '#'; }

function gwStepBodyHtml(typeId, stepDef, inst) {
  var t = getInstallationType(typeId), h = '', titre = null, bloc = '';
  var vider = function () {
    if (bloc) h += (titre ? '<div class="wizard-rubrique">' + escapeHtml(titre) + '</div>' : '') + bloc;
    bloc = '';
  };
  stepDef.fields.forEach(function (k) {
    if (gwEstRubrique(k)) { vider(); titre = k.slice(1); return; }
    var f = t.fields.find(function (x) { return x.key === k; });
    if (f) bloc += gwRenderField(typeId, f, inst);
  });
  vider();
  return h;
}

// Nom de la rubrique qui porte un champ : son sous-titre dans l'écran, sinon le titre de l'écran
// (sert à nommer un critère ou une mesure au libellé trop vague : « Avis », « Valeur mesurée »)
function gwChampRubrique(typeId, key) {
  var steps = (typeof WIZARD_STEPS !== 'undefined' && WIZARD_STEPS[typeId]) || [];
  for (var i = 0; i < steps.length; i++) {
    var j = steps[i].fields.indexOf(key);
    if (j === -1) continue;
    for (var k = j - 1; k >= 0; k--) if (gwEstRubrique(steps[i].fields[k])) return steps[i].fields[k].slice(1);
    return steps[i].title;
  }
  return '';
}

function gwStepVisible(typeId, stepDef, inst) {
  return gwStepFields(typeId, stepDef).some(function (f) { return !f.showIf || evalShowIf(f.showIf, inst.data); });
}

function gwVisibleStepIndices(typeId, inst) {
  var steps = WIZARD_STEPS[typeId] || [];
  var out = [];
  steps.forEach(function (s, i) { if (gwStepVisible(typeId, s, inst)) out.push(i); });
  return out;
}

// Avance/recule jusqu'à la prochaine étape visible dans la direction donnée ; peut renvoyer un
// index hors bornes (-1 ou steps.length) pour signaler "plus d'étape dans cette direction".
function gwWalkToVisible(typeId, inst, fromIdx, dir) {
  var steps = WIZARD_STEPS[typeId] || [];
  var i = fromIdx;
  while (i >= 0 && i < steps.length && !gwStepVisible(typeId, steps[i], inst)) i += dir;
  return i;
}

function gwPersistStep(typeId, step) {
  var m = getCurrentMission();
  var inst = m && m.installations[typeId][state.currentInstIndex];
  if (!inst) return;
  inst.data._step = step;
  persistMissions();
}

function gwNextStep(typeId) {
  var m = getCurrentMission();
  var inst = m && m.installations[typeId][state.currentInstIndex];
  if (!inst) { state.view = 'type-list'; render(); return; }
  var steps = WIZARD_STEPS[typeId] || [];
  var next = gwWalkToVisible(typeId, inst, state.currentStep + 1, 1);
  if (next < steps.length) { state.currentStep = next; gwPersistStep(typeId, next); render(); return; }
  // Fin du parcours : persister l'étape 0 (pas seulement en mémoire) — sinon inst.data._step reste
  // sur la dernière étape visitée et rouvrir cette installation plus tard saute directement dessus
  // au lieu de repartir du début (bug trouvé lors de l'audit du 2026-09-18).
  finishInstallation(typeId, false);
}

// Sélecteur d'étape (ergonomie du 2026-09-19) : pour les types à beaucoup d'étapes (ex. CTA, 13
// étapes), naviguer uniquement via Suivant/Précédent impose de traverser tout le formulaire pour
// revenir corriger une valeur en étape 2 depuis l'étape 11. `stepIdx` est un index dans WIZARD_STEPS
// (pas dans la liste des étapes visibles) — toujours une étape réellement visible puisqu'il vient des
// options du <select> rempli par gwVisibleStepIndices.
function gwJumpToStep(typeId, stepIdx, cle) {
  if (typeof plAffichee === 'function' && plAffichee()) { if (cle) plOuvrir(cle); else render(); return; } // js/planche.js
  if (typeof fpgActif === 'function' && fpgActif(typeId) && state.fpg) { fpgAller(typeId, parseInt(stepIdx, 10), cle); return; } // fiche sur une page (js/fiche-page.js)
  state.currentStep = parseInt(stepIdx, 10);
  gwPersistStep(typeId, state.currentStep);
  render();
}

function gwPrevStep(typeId) {
  var m = getCurrentMission();
  var inst = m && m.installations[typeId][state.currentInstIndex];
  if (!inst) { state.view = 'type-list'; render(); return; }
  var prev = gwWalkToVisible(typeId, inst, state.currentStep - 1, -1);
  if (prev >= 0) { state.currentStep = prev; gwPersistStep(typeId, prev); render(); return; }
  state.currentStep = 0;
  state.view = vueRetourFiche();
  render();
}

// Classe d'animation quand l'étape affichée change (vers l'avant ou l'arrière), pas à chaque saisie
function etapeAnimClasse(typeId, step) {
  var cle = typeId + ':' + state.currentInstIndex, prec = state._etapeVue;
  state._etapeVue = { cle: cle, step: step };
  if (!prec || prec.cle !== cle || prec.step === step) return '';
  return step > prec.step ? ' etape-avance' : ' etape-recule';
}

function renderGenericWizard(m, t, inst) {
  var steps = WIZARD_STEPS[t.id];
  if (!steps || !steps.length) return null;
  if (typeof fpgActif === 'function' && fpgActif(t.id)) return renderFichePage(m, t, inst); // fiche sur une page (js/fiche-page.js)

  var instKey = t.id + ':' + inst.id;
  if (_gwLoadedInstKey !== instKey) {
    var saved = (typeof inst.data._step === 'number') ? inst.data._step : 0;
    if (saved < 0 || saved >= steps.length || !gwStepVisible(t.id, steps[saved], inst)) {
      var walked = gwWalkToVisible(t.id, inst, saved, 1);
      saved = (walked < steps.length) ? walked : gwWalkToVisible(t.id, inst, steps.length - 1, -1);
      if (saved < 0) saved = 0;
    }
    state.currentStep = saved;
    _gwLoadedInstKey = instKey;
  }
  var step = state.currentStep;
  var visibleIdx = gwVisibleStepIndices(t.id, inst);
  var posInVisible = visibleIdx.indexOf(step);
  if (posInVisible === -1) posInVisible = 0;

  var h = '<div class="wizard-header-row"><button class="back-btn" onclick="state.view=vueRetourFiche();state.currentStep=0;render();">' +
    ICONS.arrowLeft + ' ' + escapeHtml(libelleRetourFiche(t)) + '</button>' + duplicateButtonHtml(t.id, state.currentInstIndex) + '</div>';
  h += installationNomHtml(t, inst); // local / repère et bâtiment de la fiche ouverte
  if (typeof noteInstallationBandeauHtml === 'function') h += noteInstallationBandeauHtml(inst); // note de la visite (js/visite.js)
  if (typeof ncBandeauHtml === 'function') h += contexteBandeauHtml(t.id, inst) + ncBandeauHtml(t.id, inst) + relectureBandeauHtml(inst); // non contrôlée, relecture (js/qualite.js)

  h += '<div class="wizard-progress">';
  visibleIdx.forEach(function (_, i) {
    h += '<div class="wizard-progress-seg' + (i <= posInVisible ? ' filled' : '') + '"></div>';
  });
  h += '</div>';

  h += '<div class="wizard-step-header"><div class="step-count">';
  // Sélecteur d'étape natif (<select>, ouvre le picker OS sur mobile — pas de composant custom à
  // rendre tap-friendly) : n'apparaît que s'il y a plus d'une étape à choisir, pour ne rien changer
  // aux types courts (sanitaires, box_peinture...). Ne liste que les étapes visibles (visibleIdx) —
  // sauter sur une étape masquée par showIf n'aurait aucun sens.
  if (visibleIdx.length > 1) {
    h += '<select class="wizard-step-jump" onchange="gwJumpToStep(\'' + t.id + '\',this.value);">';
    visibleIdx.forEach(function (idx, i) {
      h += '<option value="' + idx + '"' + (idx === step ? ' selected' : '') + '>' +
        (i + 1) + '/' + visibleIdx.length + ' — ' + escapeHtml(steps[idx].title) + '</option>';
    });
    h += '</select>';
  } else {
    h += 'Étape ' + (posInVisible + 1) + ' / ' + visibleIdx.length;
  }
  h += '</div><h2>' + getIcon(t.icon) + ' ' + escapeHtml(steps[step].title) + '</h2></div>';

  h += '<div class="card' + etapeAnimClasse(t.id, step) + '">';
  if (typeof conditionsMesureHtml === 'function') h += conditionsMesureHtml(t.id, steps, step, inst); // conditions de mesure (js/conditions-mesure.js)
  if (typeof ouMesurerHtml === 'function') h += ouMesurerHtml(t.id, steps, step, inst); // schéma « où et comment mesurer » (js/ou-mesurer.js)
  if (typeof repriseVoisineHtml === 'function') h += repriseVoisineHtml(t.id, steps, step, inst); // reprise d'une installation voisine (js/terrain-assist.js)
  if (typeof rdEtapeHtml === 'function') h += rdEtapeHtml(t.id, steps, step, inst); // dimensions (js/reprise-dimensions.js)
  h += gwStepBodyHtml(t.id, steps[step], inst);
  h += '</div>';

  h += '<div class="wizard-nav row">';
  h += '<button class="btn btn-gray" onclick="gwPrevStep(\'' + t.id + '\');">' + ICONS.arrowLeft + ' ' +
    (posInVisible === 0 ? 'Retour' : 'Précédent') + '</button>';
  if (posInVisible < visibleIdx.length - 1) {
    h += '<button class="btn btn-primary" onclick="gwNextStep(\'' + t.id + '\');">Suivant ' + ICONS.arrowRight + '</button>';
  } else {
    // Auparavant ce bouton revenait à la liste sans passer par la fin de parcours de gwNextStep :
    // la sauvegarde automatique n'était jamais déclenchée pour ces 17 types (constaté le 2026-10-03).
    h += finishButtonHtml(t.id);
  }
  h += '</div>';
  if (posInVisible === visibleIdx.length - 1) h += nextInstallationButtonHtml(t.id);
  h += liveVerdictBarHtml(t.id, inst);
  h += outilsFicheHtml(t.id, inst);

  return h;
}

// Outils de la fiche : rangés dans son menu ⋯ (v3.1, js/grands-sites.js), chacun s'ouvre seul dans une feuille du
// bas. ouvrir : état à poser quand l'outil a son propre formulaire (non contrôlée, note).
var OUTILS_FICHE = [
  { k: 'mesure', nom: 'Mesure complémentaire', icone: ICONS.gauge, fns: ['mlCarteHtml'] },                 // js/mesures-libres.js
  { k: 'groupe', nom: 'Groupe de débit', icone: ICONS.merge, fns: ['groupeFicheHtml'] },                    // js/groupes.js
  { k: 'bilan', nom: 'Bilan d’air neuf', icone: ICONS.link, fns: ['bilanCtaCarteHtml'] },                   // CTA (js/bilans.js)
  { k: 'plaque', nom: 'Plaque signalétique', icone: ICONS.camera, fns: ['plaqueHtml', 'plaqueDonneesHtml'] }, // js/plaque.js, js/aides-mesure.js
  { k: 'note', nom: 'Note et photo de l’accès', icone: ICONS.clipboard, fns: ['noteInstallationChampHtml'], ouvrir: 'noteOuverte' }, // js/visite.js
  { k: 'nc', nom: 'Installation non contrôlée', icone: ICONS.empty, fns: ['ncChampHtml'], ouvrir: 'ncOuvert' }, // js/qualite.js
  { k: 'histo', nom: 'Historique des mesures', icone: ICONS.clock, fns: ['histoCarteHtml'] },               // js/bilans.js
  { k: 'modifs', nom: 'Modifications de cette fiche', icone: ICONS.edit, fns: ['jrnCarteHtml'] }            // js/journal.js
];

function outilFicheContenu(o, typeId, inst) {
  return o.fns.map(function (f) { var fn = (typeof window !== 'undefined' ? window : this)[f]; return typeof fn === 'function' ? fn(typeId, inst) : ''; }).join('');
}
// Outils utiles à cette fiche (pas de plaque sur des sanitaires, pas d'historique sans mesure passée…)
function outilsFicheListe(typeId, inst) {
  return OUTILS_FICHE.filter(function (o) { return o.k === 'nc' || outilFicheContenu(o, typeId, inst); });
}

function outilFicheOuvrir(k) {
  var cle = state.currentTypeId + ':' + state.currentInstIndex, o = OUTILS_FICHE.filter(function (x) { return x.k === k; })[0];
  state.ficheMenu = null; state.ncOuvert = null; state.noteOuverte = null; state.outilFiche = null;
  if (o.ouvrir) state[o.ouvrir] = cle; else state.outilFiche = { cle: cle, k: k };
  render();
}

// Feuille de l'outil ouvert (habillée par js/confort.js), sinon rien : le bas de la fiche reste à l'avis
function outilsFicheHtml(typeId, inst) {
  if (!inst) return '';
  var cle = typeId + ':' + state.currentInstIndex;
  var k = state.ncOuvert === cle ? 'nc' : state.noteOuverte === cle ? 'note' : state.outilFiche && state.outilFiche.cle === cle ? state.outilFiche.k : null;
  var o = k && OUTILS_FICHE.filter(function (x) { return x.k === k; })[0], contenu = o ? outilFicheContenu(o, typeId, inst) : '';
  return contenu ? '<div class="outils-fiche ouvert"><div class="outils-fiche-contenu" data-titre="' + o.nom + '">' + contenu + '</div></div>' : '';
}

console.log('✓ Moteur d\'assistant générique chargé');
