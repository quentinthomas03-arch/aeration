// saisie-groupee.js - Saisir une fois ce qui se répète sur un site (v2.55, idées retenues par Quentin le 2026-12-13)
//
//  1. Valeurs déjà saisies en un toucher : sous une dimension vide (diamètre, côtés, volume, nombre de
//     bouches…), les valeurs déjà tapées pour ce type dans la mission, les plus fréquentes d'abord.
//  2. Modifier plusieurs installations : dans la vue d'ensemble, on coche des installations puis on écrit
//     une case de configuration (ventilation, niveau, type de local…) dans toutes. Seules les cases vides
//     sont remplies ; le nombre de fiches touchées est affiché avant ; « Annuler » quelques secondes.
//  3. Créer les locaux d'une CTA en une fois : « Bureau 101 à 112 » crée les 12 fiches, déjà cochées
//     comme alimentées par la CTA, avec le bâtiment et le niveau donnés.
//  4. Recopier vers le bas dans le tableau : chaque case vide d'une colonne prend la valeur au-dessus.
// Jamais une mesure, un débit, un constat ni un avis.

// ————————————————————————————————————————————
// 1. Valeurs déjà saisies
// ————————————————————————————————————————————

var SG_PASTILLES_MAX = 5;

function sgValeursConnues(m, typeId, key, instCourante) {
  var compte = {}, ordre = [];
  ((m && m.installations[typeId]) || []).forEach(function (x) {
    if (x === instCourante) return;
    var v = x.data && x.data[key];
    if (v === undefined || v === null || Array.isArray(v)) return;
    v = String(v).trim();
    if (!v || v === '/') return;
    if (!compte[v]) { compte[v] = 0; ordre.push(v); }
    compte[v]++;
  });
  return ordre.sort(function (a, b) { return compte[b] - compte[a]; }).slice(0, SG_PASTILLES_MAX);
}

// Pastilles sous une case de dimension encore vide (js/wizard-engine.js gwBigNumber)
function sgPastillesHtml(typeId, f, inst) {
  if (!inst || !(inst.data[f.key] === undefined || inst.data[f.key] === null || inst.data[f.key] === '')) return '';
  if (typeof rdChamps !== 'function' || rdChamps(typeId).indexOf(f.key) === -1) return '';
  var vals = sgValeursConnues(getCurrentMission(), typeId, f.key, inst);
  if (!vals.length) return '';
  return '<div class="bat-suggestions sg-pastilles">' + vals.map(function (v) {
    return '<button type="button" class="gs-chip" onclick="gwField(\'' + typeId + '\',\'' + f.key + '\',\'' + escapeHtml(jsSafeStr(v)) + '\');">' + escapeHtml(v) + '</button>';
  }).join('') + '</div>';
}

// ————————————————————————————————————————————
// 2. Modifier plusieurs installations
// ————————————————————————————————————————————

// Cases de configuration d'un type : celles que garde une copie, sans le nom de l'installation
function sgChampsConfig(typeId) {
  var t = getInstallationType(typeId);
  if (!t || typeof duplicationFieldKeys !== 'function') return [];
  var garde = {}, n1 = typeof n1PairedFieldKeys === 'function' ? n1PairedFieldKeys(typeId) : {};
  duplicationFieldKeys(typeId).forEach(function (k) { garde[k] = true; });
  var nom = typeof creationChampNom === 'function' ? creationChampNom(t) : null;
  return t.fields.filter(function (f) {
    return garde[f.key] && f.key !== nom && f.type !== 'section' && !(typeof DUPLICATION_ALWAYS_RESET_TYPES !== 'undefined' && DUPLICATION_ALWAYS_RESET_TYPES[f.type]) &&
      !n1[f.key] && !(typeof isDuplicationFindingField === 'function' && isDuplicationFindingField(f)) && !/date|^repere$|^reference|effectif|travailleur|^public$|pourcentage|debit/.test(f.key) && f.type !== 'checkbox-group';
  });
}

function sgActif() { return !!state.sgActif; }

function sgDemarrer() { state.sgActif = true; state.sgSel = {}; state.sgChamp = ''; render(); }
function sgArreter() { state.sgActif = false; state.sgSel = {}; state.sgChamp = ''; render(); }

function sgBasculer(id) {
  if (!state.sgSel) state.sgSel = {};
  if (state.sgSel[id]) delete state.sgSel[id]; else state.sgSel[id] = true;
  render();
}

function sgCocherGroupe(ids, tout, cle) {
  if (!state.sgSel) state.sgSel = {};
  if (cle !== undefined && tout) { if (!state.overviewExpanded) state.overviewExpanded = {}; state.overviewExpanded[cle] = true; } // on voit ce qui est coché
  ids.forEach(function (id) { if (tout) state.sgSel[id] = true; else delete state.sgSel[id]; });
  render();
}

function sgLienHtml() {
  return '<div class="sg-lien-ligne"><button type="button" class="fpg-lien" onclick="sgDemarrer();">' + ICONS.check + ' Modifier plusieurs installations à la fois</button></div>';
}

// Ligne de la vue d'ensemble en mode « cocher »
function sgRowHtml(it, kicker, title) {
  var on = !!(state.sgSel && state.sgSel[it.inst.id]);
  return '<div class="overview-row sg-row' + (on ? ' sg-on' : '') + ' ' + it.status.cls + '" role="checkbox" aria-checked="' + on + '" onclick="sgBasculer(' + escapeHtml(JSON.stringify(it.inst.id)) + ');">' +
    '<span class="sg-case">' + (on ? '✓' : '') + '</span>' +
    '<div class="overview-row-body">' + kicker + '<div class="overview-row-title">' + escapeHtml(title) + '</div>' +
    '<div class="overview-row-status ' + it.status.cls + '">' + escapeHtml(it.status.text) + '</div></div></div>';
}

function sgGroupeCocherHtml(items, cle) {
  var ids = items.map(function (it) { return it.inst.id; }), tous = ids.every(function (id) { return state.sgSel && state.sgSel[id]; });
  return '<span class="overview-group-manage" onclick="event.stopPropagation();sgCocherGroupe(' + escapeHtml(JSON.stringify(ids)) + ',' + !tous + (cle !== undefined ? ',' + escapeHtml(JSON.stringify(cle)) : '') + ');">' + (tous ? 'Tout décocher' : 'Tout cocher') + '</span>';
}

function sgSelection(m) {
  var sel = state.sgSel || {};
  return overviewOrderedItems(m).filter(function (it) { return sel[it.inst.id]; });
}

// Cases communes aux types cochés (même clé), libellé du premier type
function sgChampsCommuns(items) {
  var types = [];
  items.forEach(function (it) { if (types.indexOf(it.type.id) === -1) types.push(it.type.id); });
  if (!types.length) return [];
  var listes = types.map(sgChampsConfig);
  return listes[0].filter(function (f) { return listes.every(function (l) { return l.some(function (g) { return g.key === f.key; }); }); });
}

function sgRepartition(items, key) {
  var r = { vides: [], pleines: 0, so: 0 };
  items.forEach(function (it) {
    var f = it.type.fields.filter(function (x) { return x.key === key; })[0], d = it.inst.data;
    if (!f) return;
    if (f.showIf && typeof evalShowIf === 'function' && !evalShowIf(f.showIf, d)) { r.so++; return; }
    if (d[key] === undefined || d[key] === null || d[key] === '') r.vides.push(it); else r.pleines++;
  });
  return r;
}

function sgPanneauHtml(m) {
  var items = sgSelection(m), n = items.length;
  var h = '<div class="sg-panneau" id="sg-panneau"><div class="sg-panneau-tete"><b>' + n + ' cochée' + (n > 1 ? 's' : '') + '</b>' +
    '<button type="button" class="btn btn-gray btn-small" onclick="sgArreter();">Fermer</button></div>';
  if (!n) return h + '<div class="subtitle">Touchez les installations à modifier, ou « Tout cocher » sur un groupe.</div></div>';
  var champs = sgChampsCommuns(items);
  if (!champs.length) return h + '<div class="subtitle">Aucune case commune à ces types d’installation.</div></div>';
  var f = champs.filter(function (x) { return x.key === state.sgChamp; })[0];
  h += '<select class="input" aria-label="Case à remplir" onchange="state.sgChamp=this.value;render();"><option value="">Case à remplir…</option>' +
    champs.map(function (c) { return '<option value="' + c.key + '"' + (f && c.key === f.key ? ' selected' : '') + '>' + escapeHtml(c.label) + '</option>'; }).join('') + '</select>';
  if (!f) return h + '</div>';
  if (f.options && f.options.length) {
    h += '<select class="input" id="sg-valeur"><option value="">Valeur…</option>' + f.options.map(function (o) { return '<option>' + escapeHtml(o) + '</option>'; }).join('') + '</select>';
  } else {
    h += '<input type="text" class="input" id="sg-valeur" placeholder="Valeur"' + (f.type === 'number' ? ' inputmode="decimal"' : '') + '>';
  }
  var r = sgRepartition(items, f.key);
  h += '<div class="subtitle">Sera écrite dans ' + r.vides.length + ' fiche' + (r.vides.length > 1 ? 's' : '') + ' où la case est vide' +
    (r.pleines ? ' ; ' + r.pleines + ' gardent leur valeur' : '') + (r.so ? ' ; sans objet pour ' + r.so : '') + '.</div>';
  h += '<button type="button" class="btn btn-primary btn-small"' + (r.vides.length ? '' : ' disabled') + ' onclick="sgAppliquer();">' + ICONS.check + ' Écrire dans ' + r.vides.length + ' fiche' + (r.vides.length > 1 ? 's' : '') + '</button>';
  return h + '</div>';
}

function sgAppliquer(valeurForcee) {
  var m = getCurrentMission(), key = state.sgChamp;
  var el = document.getElementById('sg-valeur');
  var v = String(valeurForcee !== undefined ? valeurForcee : (el ? el.value : '')).trim();
  if (!m || !key) return;
  if (!v) { alert('Choisissez ou tapez la valeur à écrire.'); return; }
  var cibles = sgRepartition(sgSelection(m), key).vides;
  cibles.forEach(function (it) {
    if (typeof jrnVoir === 'function') jrnVoir(it.inst); // noté dans l'historique de chaque fiche
    it.inst.data[key] = v;
    if (typeof applyCalculations === 'function') applyCalculations(it.type.id, it.inst);
    if (typeof touchInstallation === 'function') touchInstallation(it.inst);
  });
  persistMissions();
  var ids = cibles.map(function (it) { return it.inst.id; }), missionId = m.id;
  if (typeof scheduleUndo === 'function') scheduleUndo('« ' + v + ' » écrit dans ' + cibles.length + ' fiche(s).', function () {
    var mm = state.missions.find(function (x) { return x.id === missionId; });
    if (!mm) return;
    Object.keys(mm.installations).forEach(function (t) {
      (mm.installations[t] || []).forEach(function (inst) {
        if (ids.indexOf(inst.id) === -1) return;
        delete inst.data[key];
        if (typeof applyCalculations === 'function') applyCalculations(t, inst);
      });
    });
    persistMissions();
  });
  state.sgChamp = '';
  render();
  return cibles.length;
}

// ————————————————————————————————————————————
// 3. Créer les locaux d'une CTA en une fois
// ————————————————————————————————————————————

var SG_LOCAUX_MAX = 100;

// « Bureau 101 à 112 », « Bureau 101-112 », ou une liste « Accueil, Salle A, Salle B »
function sgNomsPlage(txt) {
  var s = String(txt || '').trim(), p = s.match(/^(.*?)(\d+)\s*(?:à|a|-|–|—)\s*(\d+)\s*$/i);
  if (p) {
    var a = parseInt(p[2], 10), b = parseInt(p[3], 10), out = [];
    if (b < a || b - a + 1 > SG_LOCAUX_MAX) return null;
    for (var i = a; i <= b; i++) { var nb = String(i); while (nb.length < p[2].length) nb = '0' + nb; out.push(p[1] + nb); }
    return out;
  }
  var l = s.split(/[,;\n]/).map(function (x) { return x.trim(); }).filter(Boolean);
  return l.length && l.length <= SG_LOCAUX_MAX ? l : null;
}

function sgCreerLocauxHtml(inst) {
  var types = INSTALLATION_TYPES.filter(function (t) { return typeof BILAN_TYPES_LOCAUX !== 'undefined' && BILAN_TYPES_LOCAUX.indexOf(t.id) !== -1; });
  if (state.sgLocauxOuvert !== inst.id) {
    return '<button type="button" class="btn btn-gray btn-small sg-locaux-btn" onclick="state.sgLocauxOuvert=' + escapeHtml(JSON.stringify(inst.id)) + ';render();">' + ICONS.plus + ' Créer les locaux alimentés d’un coup</button>';
  }
  var h = '<div class="creation-rapide sg-locaux"><div class="label">Créer les locaux alimentés</div>';
  h += '<select class="input" id="sg-loc-type">' + types.map(function (t) { return '<option value="' + t.id + '">' + escapeHtml(t.label) + '</option>'; }).join('') + '</select>';
  h += '<input type="text" class="input" id="sg-loc-noms" maxlength="400" placeholder="Bureau 101 à 112, ou Accueil, Salle A…">';
  h += '<input type="text" class="input" id="sg-loc-bat" maxlength="60" placeholder="Bâtiment" value="' + escapeHtml(inst.data.batiment || '') + '">';
  h += '<input type="text" class="input" id="sg-loc-niv" maxlength="30" placeholder="Niveau (facultatif)">';
  h += '<div class="row"><button type="button" class="btn btn-gray btn-small" onclick="state.sgLocauxOuvert=null;render();">Annuler</button>' +
    '<button type="button" class="btn btn-primary btn-small" onclick="sgCreerLocauxValider();">' + ICONS.check + ' Créer et cocher</button></div>';
  return h + '</div>';
}

function sgCreerLocauxValider() {
  var val = function (id) { var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; };
  var noms = sgNomsPlage(val('sg-loc-noms'));
  if (!noms) { alert('Indiquez les locaux : « Bureau 101 à 112 », ou une liste séparée par des virgules (100 au plus).'); return; }
  var n = sgCreerLocaux(val('sg-loc-type'), noms, val('sg-loc-bat'), val('sg-loc-niv'));
  if (n) { state.sgLocauxOuvert = null; render(); }
}

function sgCreerLocaux(typeId, noms, bat, niveau) {
  var m = getCurrentMission(), cta = m && m.installations.cta && m.installations.cta[state.currentInstIndex], type = getInstallationType(typeId);
  if (!cta || !type || !noms || !noms.length) return 0;
  var crees = [];
  noms.forEach(function (nom) {
    var key = creationRapideCreer(m, type, nom.slice(0, 60), bat), p = key.split(':');
    var inst = m.installations[p[0]][parseInt(p[1], 10)];
    if (niveau && type.fields.some(function (f) { return f.key === 'niveau'; })) inst.data.niveau = niveau;
    crees.push(inst.id);
  });
  cta.data._alimente = (Array.isArray(cta.data._alimente) ? cta.data._alimente : []).concat(crees);
  persistMissions();
  var missionId = m.id, ctaId = cta.id;
  if (typeof scheduleUndo === 'function') scheduleUndo(crees.length + ' local(aux) créé(s) : ' + noms[0] + (noms.length > 1 ? ' à ' + noms[noms.length - 1] : '') + '.', function () {
    var mm = state.missions.find(function (x) { return x.id === missionId; });
    if (!mm) return;
    mm.installations[typeId] = (mm.installations[typeId] || []).filter(function (x) { return crees.indexOf(x.id) === -1; });
    (mm.installations.cta || []).forEach(function (c) {
      if (c.id === ctaId && Array.isArray(c.data._alimente)) c.data._alimente = c.data._alimente.filter(function (x) { return crees.indexOf(x) === -1; });
    });
    persistMissions();
  });
  return crees.length;
}

// ————————————————————————————————————————————
// 4. Recopier vers le bas dans le tableau
// ————————————————————————————————————————————

// Colonnes de configuration seulement : ni le nom du local, ni l'effectif, ni une mesure
function sgColonneRecopiable(k) {
  return !/^(reference_local|repere|effectif|travailleur|public)$|debit|pourcentage/.test(k);
}

function sgRecopierBtnHtml(k, label) {
  if (!sgColonneRecopiable(k)) return '';
  return ' <button type="button" class="sg-bas" title="Recopier vers le bas" aria-label="Recopier vers le bas : ' + escapeHtml(label) + '" onclick="sgRecopierBas(\'' + k + '\');">↓</button>';
}

// Chaque case vide prend la valeur de la ligne remplie au-dessus ; renvoie le nombre de cases remplies
function sgRecopierBas(k) {
  var m = getCurrentMission(), tb = state.tableau;
  if (!m || !tb || typeof tbLignes !== 'function') return 0;
  var t = getInstallationType(tb.typeId), f = t && t.fields.filter(function (x) { return x.key === k; })[0];
  var courante = '', faits = [];
  tbLignes(m, tb).forEach(function (x) {
    var d = x.inst.data, v = d[k];
    if (v !== undefined && v !== null && String(v).trim() !== '') { courante = v; return; }
    if (!courante) return;
    if (f && f.showIf && typeof evalShowIf === 'function' && !evalShowIf(f.showIf, d)) return;
    d[k] = courante;
    if (typeof applyCalculations === 'function') applyCalculations(tb.typeId, x.inst);
    if (typeof touchInstallation === 'function') touchInstallation(x.inst);
    faits.push(x.inst.id);
  });
  if (!faits.length) { alert('Rien à recopier : aucune case vide sous une valeur dans cette colonne.'); return 0; }
  persistMissions();
  var missionId = m.id, typeId = tb.typeId;
  if (typeof scheduleUndo === 'function') scheduleUndo(faits.length + ' case(s) remplie(s).', function () {
    var mm = state.missions.find(function (x) { return x.id === missionId; });
    if (!mm) return;
    (mm.installations[typeId] || []).forEach(function (inst) {
      if (faits.indexOf(inst.id) === -1) return;
      delete inst.data[k];
      if (typeof applyCalculations === 'function') applyCalculations(typeId, inst);
    });
    persistMissions();
  });
  render();
  return faits.length;
}

console.log('✓ Saisie groupée chargée');
