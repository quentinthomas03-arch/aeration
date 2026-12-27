// planche.js - Une installation = une seule page (v3.0)
//
// Toutes les cases de l'installation sont sous les yeux, en petites tuiles : le nom, la valeur, et sa place par
// rapport à la limite. On touche une tuile, on la remplit dans la barre fixe du bas (pavé, choix, texte, photo,
// grille de points), la page ne change jamais. La même barre comprend une phrase, tapée ou dite : « soufflage 60,
// extraction 55 » remplit les deux tuiles d'un coup, dans n'importe quel ordre. Pas d'écrans à parcourir.
//
// Mêmes cases, mêmes calculs et même enregistrement que la fiche détaillée (js/fiche-page.js), qui reste
// accessible par « Vue détaillée ». Les limites viennent du calcul de l'appli lui-même (js/seuils.js).

function plActif() { try { return localStorage.getItem('aeration_fiche_vue') !== 'detail'; } catch (e) { return true; } }
function plAffichee() { return state.view === 'installation-form' && plActif(); }
function plVue(detail) {
  plReplier(true);
  try { localStorage.setItem('aeration_fiche_vue', detail ? 'detail' : 'planche'); } catch (e) { /* stockage indisponible */ }
  state.fpg = null;
  window.scrollTo(0, 0);
  render();
}

function plInst() { return getCurrentInstallation(state.currentTypeId); }
function plEtat() {
  var inst = plInst(), cle = state.currentTypeId + ':' + (inst ? inst.id : '');
  if (!state.pl || state.pl.cle !== cle) state.pl = { cle: cle, champ: null, point: null, txt: '', neuf: true, tout: false, dit: null, viser: false };
  return state.pl;
}
function plDef(k) { return getInstallationType(state.currentTypeId).fields.find(function (f) { return f.key === k; }); }

// ————————————————————————————————————————————
// Cases de l'installation, par partie
// ————————————————————————————————————————————

function plVide(f, inst) {
  if (f.type === 'grid') return grilleIncomplete(f, inst.data);
  return fieldEmptyValue(inst.data[f.key]);
}
function plRequis(f, inst) { return fieldState(f, inst) === 'required-empty'; }

// [{ titre, cases: [champ], calculs: [champ] }] : l'ordre de la fiche, ce qui est visible dans cette configuration
function plParties(t, inst) {
  var d = inst.data, steps = typeof WIZARD_STEPS !== 'undefined' && WIZARD_STEPS[t.id], bruts;
  if (steps) bruts = gwVisibleStepIndices(t.id, inst).map(function (i) { return { titre: fpgTitreCourt(steps[i].title), cles: steps[i].fields }; });
  else {
    bruts = [{ titre: 'Identification', cles: [] }];
    t.fields.forEach(function (f) { if (f.type === 'section') bruts.push({ titre: f.label, cles: [] }); else bruts[bruts.length - 1].cles.push(f.key); });
  }
  var vus = {}, sorties = [];
  bruts.forEach(function (b) {
    var p = { titre: b.titre, cases: [], calculs: [] };
    sorties.push(p);
    b.cles.forEach(function (k) {
      // Sous-titre de la partie (« Air neuf », « Torche 3 ») : ses cases portent les mêmes noms que les voisines
      if (gwEstRubrique(k)) { p = { titre: k.slice(1), cases: [], calculs: [], sous: b.titre }; sorties.push(p); return; }
      var f = t.fields.find(function (x) { return x.key === k; });
      if (!f || vus[k] || f.type === 'section' || (f.showIf && !evalShowIf(f.showIf, d))) return;
      vus[k] = true;
      if (f.type === 'computed') p.calculs.push(f);
      else if (f.type !== 'grid' || (gwGridMeta(f, inst).rows && gwGridMeta(f, inst).cols)) p.cases.push(f);
    });
  });
  return sorties.filter(function (p) { return p.cases.length || p.calculs.length; });
}
function plCases(t, inst) { return [].concat.apply([], plParties(t, inst).map(function (p) { return p.cases; })); }
// Case facultative encore vide : rangée sous « facultatives »
function plRangee(f, inst) { return plVide(f, inst) && !plRequis(f, inst) && f.type !== 'photo'; }

function plUnite(f) {
  var u = /\(([^()]{1,8})\)/.exec(f.label);
  return u && /[a-zA-Z°%³²]/.test(u[1]) && !/^(ex|max|min)/i.test(u[1]) ? u[1] : '';
}
function plNom(f) {
  // Cases de même nom dans une même partie : la vitesse concernée est ajoutée
  var v = /^v([12])_(?:reference|valeur_recommandee|recommandee_par)$/.exec(f.key), l = f.label;
  if (v) l = (v[1] === '1' ? 'Vitesse moyenne' : 'Vitesse minimale') + ' à vide — ' + l.charAt(0).toLowerCase() + l.slice(1);
  if (f.key === 'commentaire_1') l = 'Commentaire sur la situation';
  return String(l).replace(/\s*\([^()]*\)/g, '').replace(/\s+[—–-]\s+(?=saisir|en |mettre|vide =).*$/i, '').replace(/\s*[—–-]\s*« \/ ».*$/, '').replace(/ mesurée?s?$/, '').replace(/^Présence d'/, '').replace(/\s*[?:]\s*$/, '').replace(/^./, function (c) { return c.toUpperCase(); });
}

// Sur la tuile : les tournures qui reviennent partout sont abrégées ; la barre du bas montre l'intitulé complet
function plNomCourt(f) {
  return plNom(f).replace(/\s*—\s*valeur recommandée/i, ', recommandée').replace(/^(Réf\.?|Référence) (de l['’]|d['’])?équipement et\/ou implantation$/i, 'Équipement, implantation').replace(/\s*—\s*valeur de référence$/i, ', référence').replace(/\s*—\s*valeur normative$/i, ', norme')
    .replace(/\s*—\s*calculée? .*$/i, '').replace(/ donnant directement sur l/i, ' sur l').replace(/maximale (admise|admissible)/i, 'max.').replace(/Concentration en ([a-zé]+), fraction/i, 'Fraction').replace(/^Avertissement automatique de défaillance du captage/, 'Alarme de défaillance du captage')
    .replace(/^Débit (de l['’]extraction générale), .*/, 'Débit $1').replace(/Mesure représentative d['’]une moyenne/, 'Représentatif');
}

// ————————————————————————————————————————————
// Limites (js/seuils.js) et jauge
// ————————————————————————————————————————————

// Recherchées dans le calcul de l'appli : gardées tant que les autres valeurs ne changent pas
var _plLim = { n: 0, m: {} };
function plLimites(f, inst) {
  if (f.type !== 'number' && f.type !== 'grid') return [];
  if (/_n1$|reference|recommand|inrs|vlep/.test(f.key)) return [];
  var d = inst.data, t = getInstallationType(state.currentTypeId), k = t.id + '|' + f.key + '|' + t.fields.filter(function (x) { return x.type !== 'computed' && x.type !== 'photo' && x.type !== 'textarea' && x.key !== f.key; }).map(function (x) { return d[x.key] === undefined ? '' : JSON.stringify(d[x.key]); }).join('|');
  if (!_plLim.m[k]) {
    if (_plLim.n++ > 400) _plLim = { n: 1, m: {} };
    var l = [];
    try { l = seuilsPourChamp(t.id, f, { data: Object.assign({}, d) }).slice(0, 2); } catch (e) { l = []; }
    _plLim.m[k] = l;
  }
  return _plLim.m[k];
}
function plAtteint(l, v) { return (l.min === null || (l.minIncl ? v >= l.min : v > l.min)) && (l.max === null || (l.maxIncl ? v <= l.max : v < l.max)); }
function plPoints(f, data) { return [].concat.apply([], (data[f.key] || []).map(function (r) { return r || []; })).map(num).filter(function (x) { return !isNaN(x); }); }
// Valeur comparée à la limite : la case, ou le minimum / la moyenne d'une grille
function plComparee(l, f, v, points) {
  if (f.type !== 'grid') return v;
  if (!points.length) return NaN;
  return /minim|plus (faible|basse)/i.test(l.nom || '') ? Math.min.apply(null, points) : points.reduce(function (a, b) { return a + b; }, 0) / points.length;
}
function plEchelle(l, valeurs) {
  var h = Math.max(l.min !== null ? l.min * 1.6 : 0, l.max !== null ? l.max * 1.6 : 0, valeurs.length ? Math.max.apply(null, valeurs) * 1.12 : 0);
  if (!(h > 0)) return 1;
  var p = Math.pow(10, Math.floor(Math.log10(h)));
  return ([1, 1.5, 2, 3, 4, 5, 6, 8, 10].find(function (x) { return x * p >= h - 1e-9; }) || 10) * p;
}
function plPiste(l, v, points) {
  var h = plEchelle(l, (points || []).concat(isNaN(v) ? [] : [v])), pct = function (x) { return Math.max(0, Math.min(100, 100 * x / h)); };
  var bas = l.min === null ? 0 : l.min, haut = l.max === null ? h : l.max;
  return '<span class="pl-piste"><span class="pl-zone" style="left:' + pct(bas) + '%;width:' + (pct(haut) - pct(bas)) + '%"></span>' +
    (points || []).map(function (p) { return '<span class="pl-pt" style="left:' + pct(p) + '%"></span>'; }).join('') +
    [l.min, l.max].filter(function (x) { return x !== null; }).map(function (x) { return '<span class="pl-limite" style="left:' + pct(x) + '%"></span>'; }).join('') +
    (isNaN(v) ? '' : '<span class="pl-aiguille ' + (plAtteint(l, v) ? 'ok' : 'bad') + '" style="left:' + pct(v) + '%"></span>') + '</span>';
}

// ————————————————————————————————————————————
// Page
// ————————————————————————————————————————————

function renderPlanche(m, t, inst) {
  var e = plEtat(), parties = plParties(t, inst), rangees = 0, nml = mlListe(inst).length;
  var nom = hasRealInstallationData(inst.data) ? overviewRowTitle({ type: t, inst: inst, idx: state.currentInstIndex }) : 'Nouvelle fiche';
  var h = '<div class="pl"><div class="pl-page"><div class="wizard-header-row"><button class="back-btn" onclick="state.view=vueRetourFiche();state.currentStep=0;render();">' +
    ICONS.arrowLeft + ' ' + escapeHtml(libelleRetourFiche(t)) + '</button>' + duplicateButtonHtml(t.id, state.currentInstIndex) + '</div>' +
    '<div class="pl-titre"><h1>' + escapeHtml(nom) + '</h1><span>' + escapeHtml([relTypeCourt(t), inst.data.batiment, inst.data.niveau].filter(Boolean).join(' · ')) + '</span></div>';
  if (typeof parcoursBandeauHtml === 'function') h += parcoursBandeauHtml();
  if (typeof gsLigneFicheHtml === 'function') h += gsLigneFicheHtml(t, inst);
  if (typeof noteInstallationBandeauHtml === 'function') h += noteInstallationBandeauHtml(inst);
  h += contexteBandeauHtml(t.id, inst) + ncBandeauHtml(t.id, inst) + relectureBandeauHtml(inst) + protBandeauHtml(t.id, inst);

  h += '<div class="pl-cases">';
  parties.forEach(function (p) {
    var tuiles = p.cases.filter(function (f) { var r = plRangee(f, inst); if (r) rangees++; return !r || e.tout || e.champ === f.key; }).map(function (f) { return plTuileHtml(f, inst, e); }).join('');
    var calculs = plCalculsHtml(p.calculs, t, inst);
    var messages = typeof ficheMessagesHtml === 'function' ? ficheMessagesHtml(t.id, p.cases.map(function (f) { return f.key; }), inst) : '';
    if (tuiles || calculs || messages) h += '<section class="pl-partie"><h2>' + escapeHtml(p.titre) + '</h2>' + (tuiles ? '<div class="pl-tuiles">' + tuiles + '</div>' : '') + calculs + messages + '</section>';
  });
  h += '</div>';
  if (rangees || nml) h += '<div class="pl-liens">';
  if (nml) h += '<button type="button" class="fpg-lien" onclick="outilFicheOuvrir(\'mesure\');">' + nml + (nml > 1 ? ' mesures complémentaires' : ' mesure complémentaire') + '</button>';
  if (rangees) h += '<button type="button" class="fpg-lien" onclick="plEtat().tout=!plEtat().tout;render();">' + (e.tout ? 'Masquer les facultatives' : rangees + (rangees > 1 ? ' cases facultatives' : ' case facultative')) + '</button>';
  if (rangees || nml) h += '</div>';
  h += outilsFicheHtml(t.id, inst) + '</div>';
  return h + '<div class="pl-dock' + (e.champ ? ' ouvert' : '') + '" id="pl-dock">' + plDockHtml() + '</div></div>';
}

function plTuileHtml(f, inst, e) {
  var vide = plVide(f, inst), requis = plRequis(f, inst), v = inst.data[f.key], u = plUnite(f), val, large = false, piste = '', etat = '';
  var ici = e.champ === f.key, points = f.type === 'grid' ? plPoints(f, inst.data) : null;
  if (f.type === 'grid') {
    var g = gwGridMeta(f, inst), tot = g.rows * g.cols, unite = plUnite(f) ? ' ' + plUnite(f) : '';
    large = true;
    val = points.length ? points.length + ' / ' + tot + ' points <small>mini ' + phrFr(Math.min.apply(null, points)) + ' · moyenne ' + phrFr(Math.round(1000 * points.reduce(function (a, b) { return a + b; }, 0) / points.length) / 1000) + escapeHtml(unite) + '</small>' : '<span class="pl-a">' + tot + ' points à relever</span>';
  } else if (f.type === 'photo') val = vide ? '<span class="pl-a">Prendre</span>' : ICONS.check + ' Prise';
  else if (f.type === 'charger-list') { large = true; val = vide ? '<span class="pl-a">À remplir</span>' : (Array.isArray(v) ? v.length + ' chargeur' + (v.length > 1 ? 's' : '') : 'Rempli'); }
  else if (vide) val = '<span class="pl-a">' + (requis ? '—' : 'facultatif') + '</span>';
  else {
    var s = Array.isArray(v) ? v.join(', ') : String(milliersEcran(frDisplay(v)));
    large = f.type === 'textarea' || s.length > 34;
    val = escapeHtml(s) + (u && f.type === 'number' && s !== '/' ? ' <small>' + escapeHtml(u) + '</small>' : '');
  }
  if (!vide || f.type === 'grid') {
    var lims = plLimites(f, inst), l = lims.find(function (x) { var c = plComparee(x, f, num(v), points || []); return !isNaN(c) && !plAtteint(x, c); }) || lims[0], c = l ? plComparee(l, f, num(v), points || []) : NaN;
    if (l && !isNaN(c)) { etat = plAtteint(l, c) ? 'ok' : 'bad'; piste = plPiste(l, c, null); }
  }
  // Question longue : une ligne entière, texte complet à gauche, réponse à droite
  var ligne = (f.type === 'select' || f.type === 'toggle') && plNomCourt(f).length > 42;
  var n1 = relN1De(state.currentTypeId, f.key), an = n1 && inst.data[n1];
  return '<button type="button" class="pl-tuile' + (ligne ? ' ligne' : '') + (large ? ' large' : '') + (vide && requis ? ' vide' : '') + (ici ? ' ici' : '') + (e.neufs && e.neufs.indexOf(f.key) !== -1 ? ' neuf' : '') + (etat ? ' ' + etat : '') + '" data-cle="' + f.key + '" aria-pressed="' + ici + '" onclick="plOuvrir(\'' + f.key + '\');">' +
    '<span class="pl-lib">' + escapeHtml(ligne ? plNom(f) : plNomCourt(f)) + '</span><span class="pl-val" id="pl-val-' + f.key + '">' + (etat ? '<i>' + (etat === 'ok' ? '✓' : '✗') + '</i> ' : '') + val + '</span>' +
    (n1 && !fieldEmptyValue(an) && !isNaN(num(an)) ? '<span class="pl-n1">N-1 : ' + escapeHtml(relTexte(null, an)) + '</span>' : '') + piste + '</button>';
}

// Résultats de la partie : débit, taux, avis du critère. L'avis de la fiche est dans la barre du bas.
function plCalculsHtml(l, t, inst) {
  var avis = resolveAvisFieldKey(t);
  var x = l.filter(function (f) { var v = inst.data[f.key]; return f.key !== avis && !fieldEmptyValue(v) && String(v).trim() !== '/' && String(v).length <= 60; }).map(function (f) {
    var v = String(inst.data[f.key]), cls = /satisfaisant|conforme/i.test(v) ? statusClass(v) : '', u = plUnite(f);
    return '<span class="pl-calc">' + escapeHtml(plNom(f)) + ' <b' + (cls ? ' class="' + cls + '"' : '') + '>' + escapeHtml(milliersEcran(frDisplay(v))) + (u && !isNaN(num(v)) ? ' ' + escapeHtml(u) : '') + '</b></span>';
  }).join('');
  return x ? '<div class="pl-calculs">' + x + '</div>' : '';
}

// ————————————————————————————————————————————
// Barre du bas
// ————————————————————————————————————————————

function plDockHtml() {
  var e = plEtat(), inst = plInst(), f = e.champ && plDef(e.champ);
  if (!f) return plDitHtml(e) + (e.dire || plVoixActive() ? '<div class="pl-dire"><input type="text" id="pl-phrase" class="input" enterkeyhint="done" autocomplete="off" placeholder="' + (plVoixActive() ? 'Je vous écoute…' : 'Dire ou taper ' + escapeHtml(plExemple(inst))) + '" aria-label="Remplir en une phrase" onkeydown="if(event.key===\'Enter\'){event.preventDefault();plEnvoyer();}">' +
    '<button type="button" class="pl-micro' + (plVoixActive() ? ' actif' : '') + '" aria-pressed="' + plVoixActive() + '" aria-label="' + (plVoixActive() ? 'Arrêter la voix' : 'Remplir à la voix') + '" onclick="plVoixBasculer();">' + ICONS.mic + '</button><button type="button" class="pl-x" onclick="plDireFermer();" aria-label="Fermer">✕</button></div>' : '') +
    fpgBarreHtml(state.currentTypeId, liveVerdictBarHtml(state.currentTypeId, inst).replace('<div class="live-verdict ', '<div role="button" tabindex="0" title="Pourquoi cet avis" onclick="plEtat().pourquoi=!plEtat().pourquoi;plMaj();" class="fpg-avis live-verdict ')) + plPourquoiHtml(e, inst);
  var tete = '<div class="pl-dock-tete"><button type="button" class="pl-prec" onclick="plVoisine(-1);" aria-label="Case précédente">‹</button><b>' + escapeHtml(plNom(f)) + '</b>' +
    (plVoixPossible() ? '<button type="button" class="pl-micro petit' + (plVoixActive() ? ' actif' : '') + '" aria-label="' + (plVoixActive() ? 'Arrêter la voix' : 'Remplir à la voix') + '" onclick="plVoixBasculer();">' + ICONS.mic + '</button>' : '') +
    '<button type="button" class="pl-x" onclick="plReplier();" aria-label="Fermer la barre">✕</button></div>' + plDitHtml(e);
  var aide = typeof ficheAideHtml === 'function' ? ficheAideHtml(state.currentTypeId, f, inst) : ''; // js/recyclage-aide.js
  if (f.type === 'number' || f.type === 'grid') return tete + plPaveHtml(f, inst, e) + aide;
  var opts = plOptions(f, inst);
  if (opts) {
    var multi = f.type === 'checkbox-group', cur = inst.data[f.key];
    return tete + '<div class="pl-choix' + (opts.some(function (o) { return String(o).length > 24; }) ? ' longs' : '') + '">' + opts.map(function (o, i) {
      var mis = multi ? Array.isArray(cur) && cur.indexOf(o) !== -1 : cur === o;
      return '<button type="button" class="' + (mis ? 'mis' : '') + '" aria-pressed="' + mis + '" onclick="plChoisir(' + i + ');">' + escapeHtml(o) + '</button>';
    }).join('') + '</div>' + (multi ? '<button type="button" class="btn btn-primary pl-suite" onclick="plVoisine(1);">' + ICONS.check + ' OK</button>' : '') + aide;
  }
  // Texte, photo, liste : le champ habituel de l'appli, dans la barre
  return tete + '<div class="pl-champ">' + gwRenderField(state.currentTypeId, f, inst) + '</div><button type="button" class="btn btn-primary pl-suite" onclick="plVoisine(1);">' + ICONS.check + ' OK</button>';
}
// Phrase et voix : appelées depuis le menu ⋯, au repos le bas de la fiche ne porte que l'avis et « Terminé »
function plDireOuvrir(voix) {
  if (!plActif()) plVue(false);
  plReplier(true);
  plEtat().dire = true; plEtat().dit = null;
  render();
  if (voix && !plVoixActive()) return plVoixBasculer();
  var z = document.getElementById('pl-phrase');
  if (z) z.focus();
}
function plDireFermer() {
  plEtat().dire = false; plEtat().dit = null;
  if (plVoixActive()) plVoixArreter();
  render();
}
function plOptions(f, inst) {
  if (!f.options || !f.options.length || ['select', 'toggle', 'checkbox-group'].indexOf(f.type) === -1) return null;
  var sous = f.optionsSelon && f.optionsSelon.valeurs[inst.data[f.optionsSelon.key]];
  return (sous || f.options).filter(function (o) { return o !== ''; });
}
function plExemple(inst) {
  var l = plCases(getInstallationType(state.currentTypeId), inst).filter(function (f) { return f.type === 'number' && plRequis(f, inst); }).slice(0, 2);
  return l.length ? l.map(function (f) { return plNom(f).replace(/^Débit (?=sou|ext)/, '').replace(/ mesurée?$/, '').toLowerCase() + '…'; }).join(', ') : 'une correction, une note…';
}
function plPourquoiHtml(e, inst) {
  if (!e.pourquoi) return '';
  var l = pourquoiAvis(state.currentTypeId, inst).slice(0, 6);
  return l.length ? '<ul class="pl-pourquoi">' + l.map(function (x) { return '<li>' + escapeHtml(x) + '</li>'; }).join('') + '</ul>' : '';
}
function plDitHtml(e) {
  if (!e.dit) return '';
  return '<div class="pl-dit' + (e.dit.non ? ' non' : '') + '" role="status"><span>' + escapeHtml(e.dit.texte) + '</span>' + (e.dit.avant ? '<button type="button" class="fpg-lien" onclick="plAnnuler();">Annuler</button>' : '') + '</div>';
}

function plPaveHtml(f, inst, e) {
  var grille = f.type === 'grid', g = grille ? gwGridMeta(f, inst) : null, u = plUnite(f), unite = u ? ' ' + u : '', essai = plEssai(), v = num(e.txt), h = '';
  if (grille) {
    h += '<div class="pl-points" style="grid-template-columns:repeat(' + g.cols + ',minmax(0,1fr))">';
    for (var r = 0; r < g.rows; r++) for (var c = 0; c < g.cols; c++) {
      var p = gwGridPosition(r, c, g), x = gwGridValue(essai, f.key, r, c);
      h += '<button type="button" class="' + (p === e.point ? 'ici' : fieldEmptyValue(x) ? '' : 'plein') + '" onclick="plPoint(' + p + ');" aria-label="' + escapeHtml(g.rowLabel + ' ' + (r + 1) + ', ' + g.colLabel + ' ' + (c + 1)) + '">' + (fieldEmptyValue(x) ? '' : escapeHtml(String(x).replace('.', ','))) + '</button>';
    }
    h += '</div>';
  }
  var points = grille ? plPoints(f, essai.data) : null, lims = plLimites(f, inst);
  var n1 = relN1De(state.currentTypeId, f.key), an = n1 && inst.data[n1], ec = n1 && !isNaN(v) ? n1Ecart(e.txt, an) : null;
  h += '<div class="pl-lecture"><div class="pl-gros' + (e.txt ? '' : ' vide') + (e.neuf && e.txt ? ' deja' : '') + '" aria-live="polite">' + (e.txt === '/' ? (grille ? 'exclu' : 'aucune') : escapeHtml(e.txt || '—')) + (u && e.txt !== '/' ? ' <small>' + escapeHtml(u) + '</small>' : '') + '</div><div class="pl-cotes">' +
    lims.map(function (l) {
      var c = plComparee(l, f, v, points || []), titre = !l.nom || /constat|^avis|rapport aux/i.test(l.nom) ? 'Limite' : l.nom.replace(/\s*[—–\/].*$/, ''), ok = !isNaN(c) && plAtteint(l, c);
      return '<div class="pl-jauge" role="img" aria-label="' + escapeHtml(titre + ' ' + l.texte + (isNaN(c) ? '' : ok ? ', respectée' : ', non respectée')) + '"><span>' + (isNaN(c) ? '' : '<b class="' + (ok ? 'ok' : 'bad') + '">' + (ok ? '✓' : '✗') + (grille ? ' ' + phrFr(Math.round(c * 1000) / 1000) : '') + '</b> ') + escapeHtml(titre + ' ' + l.texte) + '</span>' + plPiste(l, c, points) + '</div>';
    }).join('') + (n1 && !fieldEmptyValue(an) && !isNaN(num(an)) ? '<div class="pl-an' + (ec && ec.fort ? ' fort' : '') + '">N-1 : ' + escapeHtml(relTexte(null, an)) + unite + (ec ? ' (' + formatEcartPct(ec.pct) + ')' : '') + '</div>' : '') + plResultatsHtml(f, essai, inst) + '</div></div>';
  var touche = function (k, t, cl, a) { return '<button type="button" class="' + (cl || '') + '" onclick="plTouche(\'' + k + '\');"' + (a ? ' aria-label="' + a + '"' : '') + '>' + t + '</button>'; };
  var special = grille ? touche('/', 'Exclure', 'signe') : gwChampReference(f) ? touche('/', '/ Aucune', 'signe') : /pression|difference|temperature/.test(f.key) ? touche('-', '+ / −', 'signe', 'signe moins') : '';
  return h + '<div class="pl-pave' + (special ? ' quatre' : '') + '">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(function (k) { return touche(k, k); }).join('') +
    touche(',', ',', 'signe', 'virgule') + touche('0', '0') + touche('<', '⌫', 'signe', 'effacer') + '<div class="pl-pave-cote">' + special + touche('ok', ICONS.check + '<span>OK</span>', 'pl-ok', 'valider, case suivante') + '</div></div>';
}

// Débit, taux… que cette mesure donne
function plResultatsHtml(f, essai, inst) {
  var t = getInstallationType(state.currentTypeId), x = { data: JSON.parse(JSON.stringify(inst.data)) };
  if (fieldEmptyValue(plEtat().txt) && f.type !== 'grid') return '';
  delete x.data[f.key];
  applyCalculations(t.id, x);
  var refs = REL_MESURES[t.id] || [];
  return t.fields.filter(function (c) {
    if (f.type === 'grid' && /min|moy/.test(c.key)) return false; // déjà sur les jauges
    return c.type === 'computed' && REL_UNITE.test(c.label) && (!c.showIf || evalShowIf(c.showIf, essai.data)) && !isNaN(num(essai.data[c.key])) && String(essai.data[c.key]) !== String(x.data[c.key]);
  }).slice(0, 2).map(function (c) {
    var y = refs.find(function (z) { return z[0] === c.key; }), r = y && y[1].map(function (k) { return essai.data[k]; }).find(function (v) { return !isNaN(num(v)); });
    return '<div class="pl-res">' + escapeHtml(plNom(c)) + ' <b>' + escapeHtml(relTexte(c, essai.data[c.key])) + ' ' + escapeHtml(REL_UNITE.exec(c.label)[1]) + '</b>' + (r !== undefined ? ' / réf. ' + escapeHtml(relTexte(null, r)) : '') + '</div>';
  }).join('');
}

// Copie de l'installation avec la valeur en cours de frappe, recalculée
function plEssai() {
  var e = plEtat(), f = plDef(e.champ), inst = plInst(), d = JSON.parse(JSON.stringify(inst.data)), v = e.txt.replace(/,$/, '');
  if (f.type === 'grid') {
    var c = gwGridCase(e.point, gwGridMeta(f, inst));
    if (!Array.isArray(d[f.key])) d[f.key] = [];
    if (!d[f.key][c.r]) d[f.key][c.r] = [];
    d[f.key][c.r][c.c] = v;
  } else d[f.key] = v;
  var x = { data: d };
  applyCalculations(state.currentTypeId, x);
  return x;
}

// ————————————————————————————————————————————
// Remplir
// ————————————————————————————————————————————

function plOuvrir(k) {
  if (protActive() && !protDemander()) return;
  var e = plEtat(), inst = plInst(), f = plDef(k);
  if (!f || !inst) return;
  if (e.champ && e.champ !== k) plGarder();
  if (typeof jrnVoir === 'function') jrnVoir(inst);
  if (f.type === 'photo' && plVide(f, inst) && typeof camDisponible === 'function' && camDisponible()) { e.champ = null; return camOuvrir(state.currentTypeId, k); }
  e.champ = k; e.point = null; e.dit = null; e.viser = true;
  if (f.type === 'grid') {
    var g = gwGridMeta(f, inst), total = g.rows * g.cols, p = 0;
    while (p < total && !fieldEmptyValue(plPointVal(f, inst, g, p))) p++;
    e.point = p < total ? p : 0;
  }
  plCharger();
  render();
}
function plPointVal(f, inst, g, p) { var c = gwGridCase(p, g); return gwGridValue(inst, f.key, c.r, c.c); }
function plCharger() {
  var e = plEtat(), f = plDef(e.champ), inst = plInst(), v = f.type === 'grid' ? plPointVal(f, inst, gwGridMeta(f, inst), e.point) : f.type === 'number' ? inst.data[f.key] : '';
  e.txt = fieldEmptyValue(v) ? '' : String(v).replace('.', ',');
  e.neuf = true;
}

// Enregistre ce qui vient d'être tapé ; une valeur affichée n'est jamais perdue. Sans frappe, rien n'est écrit.
function plGarder() {
  var e = state.pl, f = e && e.champ && plDef(e.champ), inst = plInst();
  if (!f || !inst || e.neuf || e.cle !== state.currentTypeId + ':' + inst.id) return;
  var v = e.txt.replace(/,$/, '');
  if (v === '-') v = '';
  e.neuf = true;
  if (f.type === 'grid') { var c = gwGridCase(e.point, gwGridMeta(f, inst)); updateGridCell(state.currentTypeId, f.key, c.r, c.c, v); }
  else if (f.type === 'number') updateInstallationField(state.currentTypeId, f.key, v);
}
function plReplier(sansRendu) {
  if (!state.pl || !state.pl.champ) return;
  plGarder();
  state.pl.champ = null;
  if (!sansRendu) render();
}

function plTouche(k) {
  var e = plEtat(), f = plDef(e.champ);
  if (!f) return;
  if (k === 'ok') return plValider();
  if (k === '<') { e.txt = e.neuf || e.txt === '/' ? '' : e.txt.slice(0, -1); e.neuf = false; }
  else if (k === '/') { e.txt = '/'; e.neuf = false; return plValider(); }
  else if (k === '-') { e.txt = e.txt.charAt(0) === '-' ? e.txt.slice(1) : '-' + (e.neuf ? '' : e.txt); e.neuf = false; }
  else {
    var t = e.neuf || e.txt === '/' ? '' : e.txt;
    if (k === ',' && t.indexOf(',') !== -1) return;
    if (t.replace(/\D/g, '').length >= 7) return;
    e.txt = (k === ',' && !t ? '0' : t) + k; e.neuf = false;
  }
  plMaj();
}
function plValider() {
  var e = plEtat(), f = plDef(e.champ), g = f.type === 'grid' ? gwGridMeta(f, plInst()) : null;
  plGarder();
  if (g && e.point + 1 < g.rows * g.cols) { e.point++; plCharger(); return plMaj(); }
  plSuite();
}
function plPoint(p) { plGarder(); plEtat().point = p; plCharger(); plMaj(); }
function plChoisir(i) {
  var e = plEtat(), f = plDef(e.champ), inst = plInst(), o = plOptions(f, inst)[i];
  if (f.type === 'checkbox-group') {
    var v = Array.isArray(inst.data[f.key]) ? inst.data[f.key].slice() : [], k = v.indexOf(o);
    if (k === -1) v.push(o); else v.splice(k, 1);
    return updateInstallationField(state.currentTypeId, f.key, v);
  }
  updateInstallationField(state.currentTypeId, f.key, o);
  plSuite();
}

// Case suivante encore à remplir, sur la même page ; plus rien : la barre se referme sur l'avis. Les cases
// relues après coup (déjà remplies avant) ne sont pas imposées.
function plSuite() {
  var e = plEtat(), inst = plInst(), l = plCases(getInstallationType(state.currentTypeId), inst), i = l.findIndex(function (f) { return f.key === e.champ; });
  var n = l.slice(i + 1).concat(l.slice(0, Math.max(i, 0))).find(function (f) { return f.type !== 'photo' && plRequis(f, inst); });
  if (n) return plOuvrir(n.key);
  e.champ = null;
  render();
}
function plVoisine(sens) {
  var e = plEtat();
  plGarder();
  if (sens > 0) return plSuite();
  if (e.point > 0 && plDef(e.champ).type === 'grid') { e.point--; plCharger(); return plMaj(); }
  var inst = plInst(), l = plCases(getInstallationType(state.currentTypeId), inst).filter(function (f) { return !plRangee(f, inst) || e.tout; }), i = l.findIndex(function (f) { return f.key === e.champ; });
  if (l[i - 1]) plOuvrir(l[i - 1].key); else plReplier();
}

// Pendant la frappe : seule la barre et la tuile concernée changent
function plMaj() {
  var e = plEtat(), d = document.getElementById('pl-dock');
  if (!d) return;
  d.innerHTML = plDockHtml();
  var v = e.champ && document.getElementById('pl-val-' + e.champ), f = e.champ && plDef(e.champ);
  if (v && !e.neuf && (f.type === 'number' || f.type === 'grid')) v.closest('.pl-tuile').outerHTML = plTuileHtml(f, plEssai(), e); // valeur, ✓/✗ et jauge de la tuile suivent la frappe
  plPlace();
}

// Après chaque affichage (js/app.js) : la place de la barre, et la tuile ouverte au-dessus d'elle
function plApresRendu() {
  if (state.pl && state.pl.neufs) state.pl.neufs = null; // allumées une fois
  var ici = plAffichee(), e = state.pl;
  document.body.classList.toggle('pl-ouverte', ici);
  if (plVoixActive() && !document.querySelector('.pl-micro')) plVoixArreter(); // jamais d'écoute sans son bouton à l'écran
  if (!ici) return;
  plPlace();
  if (!e || !e.viser) return;
  e.viser = false;
  var t = document.querySelector('.pl-tuile.ici'), d = document.getElementById('pl-dock');
  if (t && d && t.getBoundingClientRect) {
    var r = t.getBoundingClientRect(), bas = d.getBoundingClientRect(), cote = bas.left > r.right;
    var limite = cote ? window.innerHeight : bas.top;
    if (r.bottom > limite - 8 || r.top < 60) window.scrollBy({ top: r.top - Math.max(70, (limite - r.height) / 2), behavior: 'auto' });
  }
  var champ = e.champ && document.querySelector('#pl-dock .pl-champ input:not([type=file]):not([type=checkbox]), #pl-dock .pl-champ textarea');
  if (champ && champ.focus) champ.focus({ preventScroll: true });
}
function plPlace() {
  var d = document.getElementById('pl-dock'), p = document.querySelector('.pl-page');
  if (d && p && d.offsetHeight) p.style.paddingBottom = window.innerWidth >= 1000 ? '' : (d.offsetHeight + 16) + 'px';
}
// Clavier du téléphone : la barre reste juste au-dessus
if (typeof window !== 'undefined' && window.visualViewport && window.visualViewport.addEventListener) ['resize', 'scroll'].forEach(function (x) {
  window.visualViewport.addEventListener(x, function () {
    var d = document.getElementById('pl-dock'), vv = window.visualViewport;
    if (d && vv.scale < 1.05) d.style.bottom = Math.max(0, window.innerHeight - vv.height - vv.offsetTop) + 'px';
  });
});

// Clavier physique (PC, tablette avec clavier)
function plClavier(ev) {
  var e = state.pl, f = plAffichee() && e && e.champ && plDef(e.champ);
  if (!f || ev.ctrlKey || ev.metaKey || ev.altKey || document.getElementById('pl-dock') === null) return;
  if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); return plReplier(); }
  if ((f.type !== 'number' && f.type !== 'grid') || (ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName))) return;
  var k = ev.key, t = /^\d$/.test(k) ? k : k === ',' || k === '.' ? ',' : k === 'Backspace' ? '<' : k === 'Enter' ? 'ok' : k === '/' ? '/' : k === '-' ? '-' : null;
  if (t) { ev.preventDefault(); ev.stopPropagation(); plTouche(t); }
}
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') document.addEventListener('keydown', plClavier, true);

// ————————————————————————————————————————————
// Une phrase, tapée ou dite
// ————————————————————————————————————————————

function plEnvoyer() {
  var z = document.getElementById('pl-phrase'), s = z ? z.value.trim() : '';
  if (s) (plAffichee() ? plPhrase : plPhraseSite)(s, false);
}

// Remplit les cases citées. Dite, une phrase non comprise n'est gardée nulle part ; tapée, le reste va en note.
function plPhrase(texte, voix) {
  if (protActive() && !protDemander()) return '';
  var e = plEtat(), inst = plInst(), id = state.currentTypeId, src = String(texte).replace(/z[ée]ro ?virgule/gi, '0 virgule').replace(/(\d) ?virgule ?(\d)/gi, '$1,$2').trim(), n = phrNorm(src).replace(/[.!?]$/, '').trim(), x;
  if (/^(annule|annuler|efface|non annule)$/.test(n)) return plRepondre(plAnnuler() ? 'Annulé. ' + plReste() : 'Rien à annuler.', voix, true);
  if (/^(suivante?|(l.)?installation suivante|terminee?|terminer|fini)$/.test(n)) { finishInstallation(id, !!nextInstallationTarget(id)); var s = state.view === 'installation-form' && plInst(); return plRepondre(s ? overviewRowTitle({ type: getInstallationType(state.currentTypeId), inst: s, idx: state.currentInstIndex }) + '. ' + plReste() : 'Terminé.', voix); }
  if ((x = /^(?:nouveau|nouvelle|ajoute[rz]?|cree[rz]?)\s+(?:une? )?(.+)$/i.exec(src))) {
    if (!phrAnalyser(x[1], { mission: getCurrentMission() }).typeId) return plRepondre('Type d’installation non reconnu : ' + x[1], voix, true);
    state.phrTexte = x[1]; phrCreer();
    return plRepondre('Fiche créée. ' + plReste(), voix);
  }
  // Une autre installation est nommée en tête : on y va, sans repasser par la liste
  var autre = plNommee(src, inst);
  if (autre) return plAller(autre, voix);
  if (typeof jrnVoir === 'function') jrnVoir(inst);
  var avant = JSON.stringify(inst.data), mis = [], t = getInstallationType(id), nombres = src.match(/-?\d+(?:[.,]\d+)?/g) || [];
  // « non, 13 » : corrige la dernière valeur dite
  var corrige = /^(?:non|corrige[rz]?|correction|plutot)[ ,:]+(?=\d|moins)/.exec(n);
  if (corrige) { src = src.slice(corrige[0].length); n = n.slice(corrige[0].length); }
  var seul = new RegExp('^(?:moins )?' + '\\d[\\d \\u202f]*(?:[.,]\\d+)?' + PHR_U + '$').test(n);
  var f = e.champ && plDef(e.champ);
  if (f && f.type === 'grid' && nombres.length && !/[a-z]{4}/.test(n.replace(/metres?|seconde|virgule|puis|ensuite/g, ''))) {
    // Points d'une grille dits à la suite : « 0,43 0,37 0,31 »
    var g = gwGridMeta(f, inst), total = g.rows * g.cols;
    e.neuf = true;
    nombres.forEach(function (v) { if (e.point >= total) return; var c = gwGridCase(e.point, g); updateGridCell(id, f.key, c.r, c.c, v.replace('.', ',')); e.point++; mis.push(v.replace('.', ',')); });
    var fini = e.point >= total;
    if (fini) { e.champ = null; e.point = null; } else plCharger();
    return plRepondre(mis.length + (mis.length > 1 ? ' points : ' : ' point : ') + mis.join(' · ') + (fini ? '. ' + plBilan(avant) : ''), voix, false, avant);
  }
  if (seul) {
    // Un nombre seul : la case ouverte, sinon la première mesure encore vide, sinon la dernière valeur dite
    var der = e.dernier && plDef(e.dernier), cible = corrige && der ? der : f && f.type === 'number' ? f : plCases(t, inst).find(function (y) { return y.type === 'number' && plRequis(y, inst); }) || der, m = new RegExp(PHR_NUM + PHR_U).exec(n), v = cible && m ? phrConvertir(m[1], m[2], cible) : null;
    if (cible && v !== null) {
      e.neuf = true;
      updateInstallationField(id, cible.key, (/^moins /.test(n) ? '-' : '') + String(v));
      e.champ = null; e.dernier = cible.key; e.neufs = [cible.key];
      return plRepondre(plNom(cible) + ' : ' + phrFr(num(plInst().data[cible.key])) + '. ' + plBilan(avant), voix, false, avant);
    }
  }
  x = phrAnalyser(src, { typeId: id, data: inst.data, mission: getCurrentMission() });
  var note = /^note[ :,]+(.+)$/i.exec(src);
  if (note) x = { valeurs: [], reste: note[1] };
  if (!x.valeurs.length && !note) return plRepondre('Pas compris : ' + src, voix, true);
  if (voix && !note) x = { valeurs: x.valeurs, reste: '', perdu: x.reste };
  phrAppliquer(id, inst, x);
  persistMissions();
  e.champ = null; e.neuf = true; e.neufs = x.valeurs.map(function (y) { return y.key; });
  x.valeurs.forEach(function (y) { if (plDef(y.key).type === 'number') e.dernier = y.key; });
  var dits = x.valeurs.filter(function (y) { return !/_mode$|^forme_|^mesures_choisies$/.test(y.key); }).map(function (y) { var c = plDef(y.key); return plNom(c) + ' ' + (Array.isArray(y.v) ? y.v.join(', ') : c.type === 'number' ? phrFr(num(y.v)) : y.v); });
  // À l'écran les tuiles remplies s'allument : on ne récite que ce qui a été dit à la voix
  return plRepondre((dits.length ? (voix && dits.length <= 4 ? dits.join(' · ') : dits.length + (dits.length > 1 ? ' cases remplies' : ' case remplie')) + '. ' : '') + (note || x.reste ? 'En note : ' + x.reste + '. ' : '') + (x.perdu ? 'Pas compris : ' + x.perdu + '. ' : '') + plBilan(avant), voix, false, avant);
}

// Installation nommée en tête de phrase : { it, reste } si elle existe, { creer } si c'est une nouvelle numérotée
// (« Bureau 14, 30 m³ » dit depuis le bureau 12). Même nom à plusieurs endroits : le bâtiment dit tranche.
function plNommee(src, courante) {
  var n = phrNorm(src), m = getCurrentMission(), l = overviewOrderedItems(m).map(function (it) { return { it: it, t: phrNorm(overviewRowTitle(it)) }; }).filter(function (x) {
    return x.t.length > 2 && !/^#/.test(x.t) && n.indexOf(x.t) === 0 && !/[a-z0-9]/.test(n.charAt(x.t.length));
  });
  var long = Math.max.apply(null, [0].concat(l.map(function (x) { return x.t.length; })));
  l = l.filter(function (x) { return x.t.length === long; });
  if (l.length > 1) { var b = l.filter(function (x) { var y = phrNorm(x.it.inst.data.batiment || ''); return y && n.indexOf(y) !== -1; }); if (b.length) l = b; }
  if (l.some(function (x) { return x.it.inst === courante; })) return null;
  if (l.length) return { it: l[0].it, reste: src.slice(long).replace(/^[\s,:.;-]+/, ''), doute: l.length > 1 };
  var x = phrAnalyser(src, { mission: m }), cn = x.typeId && creationChampNom(getInstallationType(x.typeId));
  if (!x.typeId || x.typeId === 'menuiserie_bis' || !/\d/.test(x.nom) || n.indexOf(phrNorm(x.nom)) !== 0) return null;
  return courante && (!cn || fieldEmptyValue(courante.data[cn])) ? null : { creer: src };
}
function plAller(a, voix) {
  if (a.creer) { state.phrTexte = a.creer; phrCreer(); return plRepondre('Fiche créée. ' + plReste(), voix); }
  openOverviewInstallation(a.it.type.id, a.it.idx);
  if (phrUtile(phrNorm(a.reste))) return plPhrase(a.reste, voix);
  return plRepondre(overviewRowTitle(a.it) + (a.doute ? ' (plusieurs portent ce nom)' : '') + '. ' + plReste(), voix);
}

// Écran « + Installation » (js/phrase.js) : nommer une installation l'ouvre et la remplit, ou la crée.
function plPhraseSite(texte, voix) {
  var src = String(texte).trim().replace(/^(?:nouveau|nouvelle|ajoute[rz]?|cree[rz]?|ouvre|va à|aller à)\s+(?:une? |le |la |l['’])?/i, ''), a = plNommee(src, null);
  if (!a && phrAnalyser(src, { mission: getCurrentMission() }).typeId) a = { creer: src };
  if (a) return plAller(a, voix);
  premiumToast('Pas compris : commencez par l’installation, « Bureau 14… »');
  if (voix) plParler('Pas compris. Commencez par l’installation.');
  return '';
}

// Ce que la phrase a changé : l'avis s'il bouge, puis ce qui manque encore
function plBilan(avant) {
  var t = getInstallationType(state.currentTypeId), k = resolveAvisFieldKey(t), a = k && plInst().data[k];
  return (a && !/^impossible/i.test(a) && a !== JSON.parse(avant)[k] ? a + '. ' : '') + plReste();
}
function plReste() {
  var inst = plInst(), l = inst ? plCases(getInstallationType(state.currentTypeId), inst).filter(function (f) { return f.type !== 'photo' && plRequis(f, inst); }) : [];
  return l.length ? 'Reste : ' + l.slice(0, 3).map(function (f) { return plNom(f).toLowerCase(); }).join(', ') + (l.length > 3 ? '… (' + l.length + ')' : '') + '.' : 'Rien ne manque.';
}
function plRepondre(texte, voix, non, avant) {
  var e = plEtat();
  e.dit = { texte: texte, non: !!non, avant: avant || null };
  render();
  if (voix) plParler(texte);
  return texte;
}
function plAnnuler() {
  var e = plEtat(), inst = plInst();
  if (!e.dit || !e.dit.avant || !inst) return false;
  inst.data = JSON.parse(e.dit.avant);
  touchInstallation(inst);
  persistMissions();
  e.dit = null; e.champ = null;
  render();
  return true;
}

// ————————————————————————————————————————————
// Voix : on parle, l'appli remplit et répond. Reconnaissance du téléphone (hors de l'appli) : sur l'appareil
// si le navigateur le propose, sinon par son service en ligne, annoncé avant la première utilisation.
// ————————————————————————————————————————————

var _plVoix = { rec: null, active: false, parle: false };
function plVoixClasse() { return typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null; }
function plVoixPossible() { return !!plVoixClasse(); }
function plVoixActive() { return _plVoix.active; }

function plVoixBasculer() {
  if (_plVoix.active) return plVoixArreter();
  var R = plVoixClasse();
  if (!R) { // pas de reconnaissance dans ce navigateur : le micro du clavier
    var z = document.getElementById('pl-phrase') || document.getElementById('phr-texte');
    if (z) z.focus();
    return premiumToast('Touchez le micro de votre clavier pour dicter');
  }
  var local = typeof R.available === 'function' ? R.available({ langs: ['fr-FR'], processLocally: true }).then(function (x) { return x === 'available'; }, function () { return false; }) : Promise.resolve(false);
  return local.then(function (surAppareil) {
    if (!surAppareil) {
      var ok = false;
      try { ok = localStorage.getItem('aeration_voix_accord') === '1'; } catch (e) { /* stockage indisponible */ }
      if (!ok) {
        if (!confirm('La voix est transcrite par le service du téléphone (Google ou Apple), donc hors de l’appareil et avec du réseau.\n\nDictez des mesures, pas de nom de personne ni de client.\n\nActiver la voix ?')) return;
        try { localStorage.setItem('aeration_voix_accord', '1'); } catch (e) { /* stockage indisponible */ }
      }
    }
    var rec = new R();
    rec.lang = 'fr-FR'; rec.continuous = true; rec.interimResults = false;
    if (surAppareil) rec.processLocally = true;
    rec.onresult = function (ev) { for (var i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal && !_plVoix.parle) (plAffichee() ? plPhrase : plPhraseSite)(ev.results[i][0].transcript, true); };
    rec.onend = function () { if (_plVoix.active && !_plVoix.parle) setTimeout(plEcouter, 250); };
    rec.onerror = function (ev) {
      if (/not-allowed|service-not-allowed/.test(ev.error)) { plVoixArreter(); premiumToast('Micro refusé : autorisez-le dans les réglages du navigateur'); }
      else if (ev.error === 'network') { plVoixArreter(); premiumToast('Voix indisponible sans réseau : tapez la phrase'); }
    };
    _plVoix = { rec: rec, active: true, parle: false };
    plEcouter();
    if (plAffichee()) { plEtat().dit = null; plMaj(); } else render();
  });
}
function plEcouter() { if (_plVoix.active && !_plVoix.parle) try { _plVoix.rec.start(); } catch (e) { /* déjà en écoute */ } }
function plVoixArreter() {
  _plVoix.active = false;
  try { _plVoix.rec.abort(); } catch (e) { /* déjà arrêtée */ }
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  if (plAffichee()) plMaj(); else if (document.getElementById('phr-texte')) render();
}
// L'écoute se coupe pendant la réponse, pour ne pas s'entendre elle-même
function plParler(texte) {
  if (typeof speechSynthesis === 'undefined' || !_plVoix.active) return;
  var u = new SpeechSynthesisUtterance(texte.replace(/ · /g, ', ').replace(/N-1/g, 'l’an dernier'));
  var fin = function () { if (!_plVoix.parle) return; _plVoix.parle = false; plEcouter(); };
  u.lang = 'fr-FR'; u.rate = 1.1; u.onend = fin; u.onerror = fin;
  _plVoix.parle = true;
  try { _plVoix.rec.abort(); } catch (e) { /* déjà arrêtée */ }
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
  setTimeout(fin, 1500 + texte.length * 110); // filet : certaines voix n'annoncent pas leur fin
}

console.log('✓ Fiche sur une seule page chargée');
