// relire-textes.js - Relire tous les textes du rapport sur une page (v2.51, idée retenue le 2026-12-13)
//
// Avant de sortir le rapport, toutes les zones de texte libre des installations (observations,
// remarques, commentaires, descriptions) sont réunies sur un seul écran, modifiables sur place, avec le
// correcteur d'orthographe du navigateur en français. L'appli signale deux erreurs fréquentes :
//  - un texte qui cite un autre bâtiment de la mission que celui de l'installation (texte recopié) ;
//  - un même texte long repris sur plusieurs installations (à vérifier, ce n'est pas forcément faux).
// Les installations non satisfaisantes sans observation figurent aussi, avec leur case vide.
// Rien n'est corrigé tout seul : le technicien relit et décide.

var RT_VIDES = { '': 1, '/': 1, '-': 1 };
var RT_TEXTE_LONG = 30; // caractères : en dessous, un texte repris (« RAS. ») n'est pas signalé

function rtTypesMission(m) {
  var sel = m.typesSelectionnes || [];
  return INSTALLATION_TYPES.filter(function (t) { return sel.indexOf(t.id) !== -1; });
}

function rtNormalise(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

// Textes à relire : [{ it, champs: [{ key, label, val, aRediger, alertes: [] }] }] dans l'ordre de la liste
function relireTextesListe(m) {
  var items = listAllInstallations(m, rtTypesMission(m));
  var batiments = {};
  items.forEach(function (it) { var b = String(it.inst.data.batiment || '').trim(); if (b.length >= 4) batiments[rtNormalise(b)] = b; });
  var groupes = [], parTexte = {};
  items.forEach(function (it) {
    if (it.inst.data._nonControle) return;
    var cfg = (typeof SYNTHESE_CONFIG !== 'undefined' && SYNTHESE_CONFIG[it.type.id]) || {};
    var champs = [];
    it.type.fields.forEach(function (f) {
      if (f.type !== 'textarea') return;
      if (f.showIf && typeof evalShowIf === 'function' && !evalShowIf(f.showIf, it.inst.data)) return;
      var val = String(it.inst.data[f.key] || '');
      var vide = RT_VIDES[val.trim()] === 1;
      var aRediger = vide && f.key === cfg.commentaire && it.status.cls === 'status-bad' && !it.status.nc;
      if (vide && !aRediger) return;
      var c = { key: f.key, label: f.label, val: val, aRediger: aRediger, alertes: [] };
      if (!vide) {
        var propre = rtNormalise(it.inst.data.batiment), texte = rtNormalise(val);
        Object.keys(batiments).forEach(function (b) {
          if (b !== propre && propre.indexOf(b) === -1 && b.indexOf(propre || '\u0000') === -1 && texte.indexOf(b) !== -1) {
            c.alertes.push('Cite « ' + batiments[b] + ' » alors que l’installation est ' + (it.inst.data.batiment ? 'dans « ' + it.inst.data.batiment + ' »' : 'sans bâtiment'));
          }
        });
        if (texte.length >= RT_TEXTE_LONG) (parTexte[texte] = parTexte[texte] || []).push(c);
      }
      champs.push(c);
    });
    if (champs.length) groupes.push({ it: it, champs: champs });
  });
  Object.keys(parTexte).forEach(function (k) {
    var l = parTexte[k];
    if (l.length > 1) l.forEach(function (c) { c.alertes.push('Même texte que sur ' + (l.length - 1) + ' autre' + (l.length > 2 ? 's' : '') + ' installation' + (l.length > 2 ? 's' : '') + ' : vérifier qu’il n’a pas été recopié'); });
  });
  return groupes;
}

function rtModifier(typeId, idx, key, value) {
  var m = getCurrentMission();
  var inst = m && m.installations[typeId] && m.installations[typeId][idx];
  if (!inst) return;
  inst.data[key] = value;
  if (typeof touchInstallation === 'function') touchInstallation(inst);
  if (typeof applyCalculations === 'function') applyCalculations(typeId, inst);
  persistMissions();
}

function renderRelireTextes() {
  var m = getCurrentMission();
  if (!m) { state.view = 'home'; return renderHome(); }
  var groupes = relireTextesListe(m);
  var nTextes = 0, nAlertes = 0, nARediger = 0;
  groupes.forEach(function (g) { g.champs.forEach(function (c) { if (c.aRediger) nARediger++; else nTextes++; if (c.alertes.length) nAlertes++; }); });
  var h = '<button class="back-btn" onclick="state.view=\'mission-detail\';render();">' + ICONS.arrowLeft + ' ' + escapeHtml(missionNom(m)) + '</button>';
  h += '<div class="card"><h1>' + ICONS.edit + ' Relire les textes du rapport</h1>' +
    '<p class="subtitle">' + nTextes + ' texte' + (nTextes > 1 ? 's' : '') + ' de la mission, modifiables ici. Les fautes d’orthographe sont soulignées.' +
    (nAlertes ? ' <b>' + nAlertes + ' à vérifier</b> (autre bâtiment cité ou texte repris).' : '') +
    (nARediger ? ' <b>' + nARediger + ' observation' + (nARediger > 1 ? 's' : '') + ' à rédiger.</b>' : '') + '</p></div>';
  if (!groupes.length) return h + '<div class="card"><p class="subtitle">Aucun texte saisi pour l’instant.</p></div>';
  groupes.forEach(function (g) {
    var it = g.it;
    h += '<div class="card rt-inst"><button type="button" class="rt-titre" onclick="openVerificationTarget(\'' + it.type.id + '\',' + it.idx + ',null);">' +
      '<span class="status-dot ' + it.status.cls + '"></span>' +
      escapeHtml(it.type.label.replace(/\s*\(.*\)\s*$/, '') + ' — ' + overviewRowTitle(it) + (it.inst.data.batiment ? ' (' + it.inst.data.batiment + ')' : '')) + ' ›</button>';
    g.champs.forEach(function (c) {
      h += '<label class="label rt-label">' + escapeHtml(c.label) + (c.aRediger ? ' <span class="rt-a-rediger">à rédiger</span>' : '') + '</label>' +
        '<textarea class="input rt-texte" rows="3" spellcheck="true" lang="fr" onchange="rtModifier(\'' + it.type.id + '\',' + it.idx + ',\'' + c.key + '\',this.value);">' +
        escapeHtml(RT_VIDES[c.val.trim()] === 1 ? '' : c.val) + '</textarea>';
      c.alertes.forEach(function (a) { h += '<div class="field-hint field-hint-warn">' + escapeHtml(a) + '</div>'; });
    });
    h += '</div>';
  });
  return h;
}
