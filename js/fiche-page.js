// fiche-page.js - Fiche sur une seule page (chantier navigation, 2026-12-10 : CTA en v2.21, tous les
// types en v2.22)
//
// Remplace, pour tous les types, la suite d'écrans Suivant / Précédent du moteur
// générique (js/wizard-engine.js) par une seule page :
//  - les parties de la fiche (les écrans de WIZARD_STEPS) se suivent, chacune repliable ;
//  - un sommaire collé en haut : un toucher amène à une partie, avec son état (faite, n à remplir) ;
//  - à l'ouverture, seules les parties où il reste des cases à remplir sont dépliées : une fiche
//    terminée s'ouvre en résumé (une ligne par partie), corriger une valeur = un toucher ;
//  - l'avis, collé en bas de l'écran, mène d'un toucher à la partie qui le porte (ou au critère en cause) ;
//  - les petits champs (nombres, valeurs calculées, dates) tiennent à deux par ligne sur tablette ;
//  - après un premier choix dans une liste à boutons, la case suivante vient à l'écran si elle n'y est pas ;
//  - les sanitaires (wizard à part, 4 courtes parties) s'affichent sur une page, sans sommaire.
// Mêmes champs, même rendu de champ (gwRenderField), mêmes données (inst.data) : seule la navigation
// change. Les parties repliées/dépliées sont un état d'affichage, jamais sauvegardé dans la mission.

// Tous les types à écrans (WIZARD_STEPS) et les sanitaires. Retour aux écrans possible pendant l'essai
// (réglage de l'appareil, « Revenir à la saisie écran par écran » en bas de fiche).
function fpgActif(typeId) {
  if (typeId !== 'sanitaires' && !(typeof WIZARD_STEPS !== 'undefined' && WIZARD_STEPS[typeId])) return false;
  try { return localStorage.getItem('aeration_fiche_ecrans') !== '1'; } catch (e) { return true; }
}

function fpgBasculer(versPage) {
  try { localStorage.setItem('aeration_fiche_ecrans', versPage ? '0' : '1'); } catch (e) { /* stockage indisponible */ }
  state.fpg = null;
  _gwLoadedInstKey = null;
  if (typeof _sanitairesLoadedInstKey !== 'undefined') _sanitairesLoadedInstKey = null;
  window.scrollTo(0, 0);
  render();
}

// État des parties : cases manquantes (même règle que « Vérifier avant de partir ») et cases remplies
function fpgEtats(t, inst) {
  var steps = WIZARD_STEPS[t.id] || [], manques = {}, out = {};
  (typeof verifMissingFields === 'function' ? verifMissingFields(t, inst) : []).forEach(function (f) {
    if (typeof f.stepIdx === 'number' && !/^Photo/i.test(f.label)) manques[f.stepIdx] = (manques[f.stepIdx] || 0) + 1;
  });
  gwVisibleStepIndices(t.id, inst).forEach(function (i) {
    var remplis = gwStepFields(t.id, steps[i]).filter(function (f) {
      return f.type !== 'computed' && (!f.showIf || evalShowIf(f.showIf, inst.data)) && !fieldEmptyValue(inst.data[f.key]);
    }).length;
    out[i] = { manque: manques[i] || 0, remplis: remplis };
  });
  return out;
}

// Ouverture d'une fiche : parties à compléter dépliées, les autres en résumé. Fiche vierge : tout déplié.
function fpgInit(t, inst) {
  var cle = t.id + ':' + inst.id;
  if (state.fpg && state.fpg.cle === cle) return state.fpg;
  var etats = fpgEtats(t, inst), visibles = gwVisibleStepIndices(t.id, inst), ouvertes = {}, premiere = null;
  var nc = !!inst.data._nonControle;
  // Fiche vierge : tout est déplié, y compris une partie aux cases toutes facultatives
  var vierge = visibles.every(function (i) { return !etats[i].remplis; });
  visibles.forEach(function (i) {
    if (!nc && (etats[i].manque || vierge)) { ouvertes[i] = true; if (premiere === null) premiere = i; }
  });
  // On défile jusqu'à la première partie à compléter, sauf si c'est la première de la fiche
  state.fpg = { cle: cle, ouvertes: ouvertes, viser: premiere !== null && premiere !== visibles[0] ? premiere : null };
  return state.fpg;
}

// Ouvre une partie et l'amène sous le sommaire (sommaire, avis, cases manquantes de « Terminé »)
function fpgAller(typeId, idx, cle) {
  if (!state.fpg) return;
  state.fpg.ouvertes[idx] = true;
  state.fpg.viser = idx;
  state.fpg.viserChamp = cle || null;
  state.currentStep = idx;
  render();
}

function fpgBasculerPartie(idx) {
  if (!state.fpg) return;
  var ouvrir = !state.fpg.ouvertes[idx];
  state.fpg.ouvertes[idx] = ouvrir;
  if (ouvrir) state.fpg.viser = idx;
  render();
}

function fpgToutDeplier(ouvrir) {
  if (!state.fpg) return;
  var m = getCurrentMission(), t = getInstallationType(state.currentTypeId), inst = m && m.installations[t.id][state.currentInstIndex];
  if (!inst) return;
  gwVisibleStepIndices(t.id, inst).forEach(function (i) { state.fpg.ouvertes[i] = ouvrir; });
  render();
}

function fpgDefiler() {
  var p = state.fpg;
  if (p && p.apresChoix) { fpgMontrerSuivante(p.apresChoix); p.apresChoix = null; }
  if (!p || p.viser === null || p.viser === undefined) return;
  var idx = p.viser, cle = p.viserChamp;
  p.viser = null;
  p.viserChamp = null;
  setTimeout(function () {
    var visee = cle && document.querySelector('#fpg-partie-' + idx + ' [data-cle="' + cle + '"] input, #fpg-partie-' + idx + ' [data-cle="' + cle + '"] select, #fpg-partie-' + idx + ' [data-cle="' + cle + '"] textarea');
    if (visee && visee.focus && !/^(button|checkbox|file)$/i.test(visee.type || '')) { visee.focus({ preventScroll: true }); }
    var champ = cle && document.querySelector('#fpg-partie-' + idx + ' [data-cle="' + cle + '"]');
    if (champ && champ.scrollIntoView) { champ.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    var el = document.getElementById('fpg-partie-' + idx);
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, 0);
}

// Premier choix fait dans une liste à boutons : la case suivante de la partie vient à l'écran si elle n'y
// est pas déjà (rien ne bouge si elle est visible ; jamais après une correction, pour ne pas surprendre).
function fpgApresChoix(typeId, key, avant) {
  if (!state.fpg || !fpgActif(typeId) || !fieldEmptyValue(avant)) return;
  var f = gwFieldDef(typeId, key);
  if (f && (f.type === 'select' || f.type === 'toggle')) state.fpg.apresChoix = key;
}

function fpgMontrerSuivante(key) {
  setTimeout(function () {
    var el = document.querySelector('.fpg-corps [data-cle="' + key + '"]'), s = el && el.nextElementSibling;
    while (s && !s.getAttribute('data-cle')) s = s.nextElementSibling;
    if (!s || !s.getBoundingClientRect) return;
    var r = s.getBoundingClientRect(), bas = window.innerHeight - 90; // barre d'avis collée en bas
    if (r.top > bas || r.bottom > bas) window.scrollBy({ top: Math.min(r.top - 140, r.bottom - bas), behavior: 'smooth' });
  }, 0);
}

// Valeur courte d'un champ pour le résumé d'une partie repliée
function fpgValeurCourte(f, v) {
  if (Array.isArray(v)) return v.join(', ');
  var s = String(frDisplay(v));
  var u = /\(([^()]{1,8})\)\s*$/.exec(f.label);
  if (u && /^-?[\d\s]+(,\d+)?$/.test(s) && /[a-zA-Z°%³²]/.test(u[1])) s += ' ' + u[1];
  if (/^(Oui|Non|Sans objet|Absence|Présence)$/i.test(s)) s = f.label.replace(/\s*\([^)]*\)\s*$/, '').replace(/\s*\?$/, '') + ' : ' + s.toLowerCase();
  return s.length > 48 ? s.slice(0, 46) + '…' : s;
}

function fpgResume(t, step, inst) {
  var champs = gwStepFields(t.id, step).filter(function (f) {
    return f.type !== 'photo' && f.type !== 'section' && f.type !== 'grid' && f.type !== 'charger-list' &&
      (!f.showIf || evalShowIf(f.showIf, inst.data)) && !fieldEmptyValue(inst.data[f.key]) && !/_n1$/.test(f.key) &&
      !/^afficher_/.test(f.key) && String(inst.data[f.key]).trim() !== '/';
  });
  // Le résultat d'abord : débit, avis
  champs.sort(function (a, b) { return fpgPoids(b) - fpgPoids(a); });
  return champs.slice(0, 4).map(function (f) { return fpgValeurCourte(f, inst.data[f.key]); }).join(' · ');
}

function fpgPoids(f) {
  if (/^(avis|conclusion)/.test(f.key)) return 3;
  if (/debit$/.test(f.key)) return 2;
  return f.type === 'textarea' ? -1 : 0;
}

// Champ étroit (deux par ligne) : nombre, valeur calculée, date
function fpgEtroit(f) {
  if (f.type === 'number' || (f.type === 'computed' && !/^(avis|conclusion)/.test(f.key))) return true;
  // Choix à 3-4 boutons : ils passaient sur deux lignes dans une demi-colonne, on leur laisse la ligne
  if (fpgTablette() && (f.type === 'text' || ((f.type === 'select' || f.type === 'toggle') && f.options &&
    (f.options.length <= 2 || f.options.length > GW_BOUTONS_MAX)))) return true; // au-delà : menu déroulant
  return f.type === 'text' && typeof isVisitDateField === 'function' && isVisitDateField(f);
}

// Tablette et plus large (mission jouée en entier, 2026-12-10) : textes et choix vont aussi par deux ;
// sur 768 px, une CTA à une case par ligne faisait plus de 6 000 px de défilement.
function fpgTablette() {
  return typeof window !== 'undefined' && window.innerWidth >= 700;
}
(function () {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  var avant = fpgTablette();
  window.addEventListener('resize', function () {
    var a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return; // clavier du téléphone qui s'ouvre
    var tab = fpgTablette();
    if (tab !== avant) { avant = tab; if (state.view === 'installation-form') render(); }
  });
})();

function fpgCorpsHtml(t, idx, inst) {
  var step = WIZARD_STEPS[t.id][idx], h = '', titre = null, champs = [];
  // Les champs étroits vont par deux ; un étroit resté seul (suivi d'un champ large, d'une rubrique ou de la
  // fin) prend toute la ligne au lieu de laisser une demi-ligne vide (ménage du 2026-12-10).
  var vider = function () {
    var bloc = '';
    champs.forEach(function (c, i) {
      var etroit = c.etroit;
      if (etroit) {
        var rang = 0;
        for (var j = i - 1; j >= 0 && champs[j].etroit; j--) rang++;
        if (rang % 2 === 0 && !(champs[i + 1] && champs[i + 1].etroit)) etroit = false;
      }
      bloc += '<div class="' + (etroit ? 'fpg-etroit' : 'fpg-large') + '" data-cle="' + c.key + '">' + c.html + '</div>';
    });
    if (bloc) h += (titre ? '<div class="wizard-rubrique fpg-large">' + escapeHtml(titre) + '</div>' : '') + bloc;
    champs = [];
  };
  // Cases facultatives encore vides (v2.49) : regroupées en bas de la partie sous une ligne repliée
  // « 3 cases facultatives ». Une case remplie reprend sa place normale ; photos et calculs ne sont jamais repliés.
  var fac = [];
  step.fields.forEach(function (k) {
    if (gwEstRubrique(k)) { vider(); titre = k.slice(1); return; }
    var f = t.fields.find(function (x) { return x.key === k; });
    if (!f) return;
    var c = gwRenderField(t.id, f, inst);
    if (!c) return;
    if (fpgFacultatifReplie(f, inst)) fac.push({ key: f.key, html: c, etroit: false });
    else champs.push({ key: f.key, html: c, etroit: fpgEtroit(f) });
  });
  vider();
  if (fac.length) {
    var cle = t.id + '|' + idx, ouvert = !!(state.fpgFacOuverts && state.fpgFacOuverts[cle]);
    titre = null; champs = fac; var avant = h; h = ''; vider(); var corps = h; h = avant;
    h += '<details class="fpg-facultatifs fpg-large"' + (ouvert ? ' open' : '') + ' ontoggle="fpgFacBasculer(\'' + cle + '\', this.open);">' +
      '<summary>' + fac.length + (fac.length > 1 ? ' cases facultatives' : ' case facultative') + '</summary><div class="fpg-fac-corps">' + corps + '</div></details>';
  }
  return '<div class="fpg-champs">' + h + '</div>';
}

function fpgFacultatifReplie(f, inst) {
  if (!f.optional || f.type === 'computed' || f.type === 'photo' || f.type === 'section') return false;
  return typeof fieldEmptyValue === 'function' ? fieldEmptyValue(inst.data[f.key]) : (inst.data[f.key] === undefined || inst.data[f.key] === '');
}

// Ouverture gardée d'un affichage à l'autre (chaque saisie redessine la fiche)
function fpgFacBasculer(cle, ouvert) {
  state.fpgFacOuverts = state.fpgFacOuverts || {};
  if (!!state.fpgFacOuverts[cle] === !!ouvert) return;
  state.fpgFacOuverts[cle] = !!ouvert;
}

// Partie de la fiche qui porte l'avis : critère en cause s'il est sur une partie, sinon le champ d'avis
function fpgPartieAvis(t, inst) {
  var key = typeof resolveAvisFieldKey === 'function' ? resolveAvisFieldKey(t) : null;
  var steps = WIZARD_STEPS[t.id] || [], visibles = gwVisibleStepIndices(t.id, inst);
  var cles = [];
  t.fields.forEach(function (f) {
    if (f.type !== 'computed' || f.key === key) return;
    if (f.showIf && !evalShowIf(f.showIf, inst.data)) return;
    if (inst.data[f.key] === 'Non Satisfaisant') cles.push(f.key);
  });
  if (key) cles.push(key);
  for (var c = 0; c < cles.length; c++) {
    for (var j = 0; j < visibles.length; j++) if (steps[visibles[j]].fields.indexOf(cles[c]) !== -1) return { idx: visibles[j], cle: cles[c] };
  }
  return { idx: visibles[visibles.length - 1], cle: null };
}

function fpgSommaireHtml(t, inst, etats, visibles) {
  var steps = WIZARD_STEPS[t.id];
  var h = '<nav class="fpg-sommaire" aria-label="Parties de la fiche">';
  visibles.forEach(function (i) {
    var e = etats[i], cls = e.manque ? (e.remplis ? 'encours' : 'vide') : 'ok';
    h += '<button type="button" class="fpg-puce fpg-' + cls + '" onclick="fpgAller(\'' + t.id + '\',' + i + ');">' +
      '<span class="fpg-puce-etat">' + (cls === 'ok' ? '✓' : e.manque) + '</span>' + escapeHtml(fpgTitreCourt(steps[i].title)) + '</button>';
  });
  return h + '</nav>';
}

// « Mesure du réseau d’air neuf » -> « Air neuf » : le sommaire doit tenir sur une ligne
function fpgTitreCourt(titre) {
  return String(titre).replace(/\s*\([^)]*\)\s*$/, '').replace(/^Mesure avec le véhicule ou l’encombrant$/, 'Avec véhicule')
    .replace(/^Mesure (du réseau d’|du réseau d'|de la |du |des |dans le |sur les )?/i, '').replace(/^air /, 'Air ')
    .replace(/^Valeurs de référence$/, 'Références').replace(/^./, function (c) { return c.toUpperCase(); });
}

// Barre d'avis (collée en bas de l'écran, toujours visible) rendue touchable
function fpgAvisHtml(t, inst) {
  var bar = typeof liveVerdictBarHtml === 'function' ? liveVerdictBarHtml(t.id, inst) : '';
  var cible = fpgPartieAvis(t, inst);
  if (bar) bar = bar.replace('<div class="live-verdict ', '<div role="button" tabindex="0" title="Aller à l’avis" onclick="fpgAller(\'' + t.id + '\',' +
    cible.idx + ',\'' + (cible.cle || '') + '\');" class="fpg-avis live-verdict ');
  return fpgBarreHtml(t.id, bar);
}

// Barre du pouce (v2.48) : l'avis et « Terminé » côte à côte, collés en bas de l'écran. On valide depuis
// n'importe quel endroit de la fiche, sans redescendre jusqu'aux boutons de fin.
function fpgBarreHtml(typeId, avisHtml) {
  var next = typeof nextInstallationTarget === 'function' ? nextInstallationTarget(typeId) : null;
  var bouton = '<button type="button" class="btn btn-primary fpg-barre-btn" onclick="finishInstallation(\'' + typeId + '\', ' + (next ? 'true' : 'false') + ');"' +
    (next ? ' title="Terminé, installation suivante : ' + escapeHtml(nextInstallationLabel(next)) + '"' : '') + '>' +
    ICONS.check + (next ? ' Terminé, suivante' : ' Terminé') + '</button>';
  return '<div class="fpg-barre">' + (avisHtml || '<div class="fpg-barre-vide"></div>') + bouton + '</div>';
}

function renderFichePage(m, t, inst) {
  var steps = WIZARD_STEPS[t.id];
  var p = fpgInit(t, inst), etats = fpgEtats(t, inst), visibles = gwVisibleStepIndices(t.id, inst);
  var h = '<div class="wizard-header-row"><button class="back-btn" onclick="state.view=vueRetourFiche();state.currentStep=0;render();">' +
    ICONS.arrowLeft + ' ' + escapeHtml(libelleRetourFiche(t)) + '</button>' + duplicateButtonHtml(t.id, state.currentInstIndex) + '</div>';
  h += installationNomHtml(t, inst);
  if (typeof noteInstallationBandeauHtml === 'function') h += noteInstallationBandeauHtml(inst);
  if (typeof ncBandeauHtml === 'function') h += ncBandeauHtml(t.id, inst) + relectureBandeauHtml(inst);
  if (typeof protBandeauHtml === 'function') h += protBandeauHtml(t.id, inst); // fiche terminée protégée (js/confort.js)

  h += fpgSommaireHtml(t, inst, etats, visibles);

  var toutes = visibles.every(function (i) { return p.ouvertes[i]; }), aucune = visibles.every(function (i) { return !p.ouvertes[i]; });
  h += '<div class="fpg-outils">' + (toutes ? '' : '<button type="button" class="fpg-lien" onclick="fpgToutDeplier(true);">Tout déplier</button>') +
    (aucune ? '' : '<button type="button" class="fpg-lien" onclick="fpgToutDeplier(false);">Tout replier</button>') +
    (typeof smBoutonHtml === 'function' ? smBoutonHtml(t, inst) : '') + '</div>'; // seulement ce qui manque (js/confort.js)

  visibles.forEach(function (i) {
    var e = etats[i], ouverte = !!p.ouvertes[i], cls = e.manque ? (e.remplis ? 'encours' : 'vide') : 'ok';
    var resume = ouverte ? '' : fpgResume(t, steps[i], inst);
    var etat = cls === 'ok' ? '' : '<span class="fpg-a-remplir">' + e.manque + ' à remplir</span>';
    h += '<section class="card fpg-partie' + (ouverte ? ' ouverte' : '') + '" id="fpg-partie-' + i + '">' +
      '<button type="button" class="fpg-tete" aria-expanded="' + ouverte + '" onclick="fpgBasculerPartie(' + i + ');">' +
      '<span class="fpg-marque fpg-' + cls + '">' + (cls === 'ok' ? '✓' : '') + '</span>' +
      '<span class="fpg-tete-texte"><span class="fpg-titre">' + escapeHtml(steps[i].title) + '</span>' +
      (resume ? '<span class="fpg-resume">' + escapeHtml(resume) + '</span>' : '') + '</span>' + etat +
      '<span class="fpg-chevron">' + (ouverte ? '▴' : '▾') + '</span></button>';
    if (ouverte) {
      h += '<div class="fpg-corps">';
      if (typeof conditionsMesureHtml === 'function') h += conditionsMesureHtml(t.id, steps, i, inst);
      if (typeof ouMesurerHtml === 'function') h += ouMesurerHtml(t.id, steps, i, inst);
      if (typeof repriseVoisineHtml === 'function') h += repriseVoisineHtml(t.id, steps, i, inst);
      if (typeof rdEtapeHtml === 'function') h += rdEtapeHtml(t.id, steps, i, inst); // dimensions d'une autre installation (js/reprise-dimensions.js)
      h += fpgCorpsHtml(t, i, inst) + '</div>';
    }
    h += '</section>';
  });

  h += '<div class="fpg-fin">' + finishButtonHtml(t.id) + nextInstallationButtonHtml(t.id) + '</div>';
  h += fpgAvisHtml(t, inst);
  h += outilsFicheHtml(t.id, inst);
  h += '<div class="fpg-essai"><button type="button" class="fpg-lien" onclick="fpgBasculer(false);">Revenir à la saisie écran par écran</button></div>';
  fpgDefiler();
  return h;
}

// Sanitaires : wizard à part (js/wizard-sanitaires.js), 4 courtes parties toujours ouvertes, sans sommaire
function renderSanitairesPage(m, t, inst) {
  var h = '<div class="wizard-header-row"><button class="back-btn" onclick="state.view=vueRetourFiche();state.currentStep=0;render();">' +
    ICONS.arrowLeft + ' ' + escapeHtml(libelleRetourFiche(t)) + '</button>' + duplicateButtonHtml(t.id, state.currentInstIndex) + '</div>';
  h += installationNomHtml(t, inst);
  if (typeof noteInstallationBandeauHtml === 'function') h += noteInstallationBandeauHtml(inst);
  if (typeof ncBandeauHtml === 'function') h += ncBandeauHtml('sanitaires', inst) + relectureBandeauHtml(inst);
  if (typeof rdHtml === 'function') h += rdHtml('sanitaires', rdChamps('sanitaires'), inst); // nombre de WC, lavabos, douches d'un autre bloc
  var corps = [renderSanStep1(inst), renderSanStep2(inst),
    renderSanStep3(inst), renderSanStep4(inst)];
  SANITAIRES_STEP_LABELS.forEach(function (titre, i) {
    h += '<section class="card fpg-partie ouverte san-partie" id="fpg-partie-' + i + '"><div class="fpg-tete fpg-tete-fixe"><span class="fpg-tete-texte"><span class="fpg-titre">' +
      escapeHtml(titre) + '</span></span></div><div class="fpg-corps">' + corps[i] + '</div></section>';
  });
  h += '<div class="fpg-fin">' + finishButtonHtml('sanitaires') + nextInstallationButtonHtml('sanitaires') + '</div>';
  h += fpgBarreHtml('sanitaires', liveVerdictBarHtml('sanitaires', inst).replace('<div class="live-verdict ', '<div role="button" tabindex="0" title="Aller au constat" ' +
    'onclick="var c=document.getElementById(\'fpg-partie-3\');if(c)c.scrollIntoView({block:\'start\',behavior:\'smooth\'});" class="fpg-avis live-verdict '));
  if (typeof outilsFicheHtml === 'function') h += outilsFicheHtml('sanitaires', inst);
  h += '<div class="fpg-essai"><button type="button" class="fpg-lien" onclick="fpgBasculer(false);">Revenir à la saisie écran par écran</button></div>';
  return h;
}

console.log('✓ Fiche sur une page chargée');
