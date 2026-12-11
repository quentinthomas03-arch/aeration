// groupes.js - Groupes de débit : somme des débits d'un réseau (retour terrain du 2026-12-11)
//
// Le contrôle annuel porte sur le débit GLOBAL de l'installation (arrêté du 8 octobre 1987, art. 3.2 :
// « contrôle du débit global minimal d'air neuf de l'installation » ; art. 4.2 a : « contrôle du débit global
// d'air extrait par l'installation »). Quand on mesure aux bouches et pas à la centrale, ce débit global est la
// somme des bouches du réseau : le technicien la faisait à la main. Un groupe = un réseau, nommé librement ;
// on y coche les installations (bouches, locaux, captages, et la CTA ou l'extracteur s'il est mesuré).
//  - Somme par sens (soufflage, extraction, air neuf), les centrales à part : « mesuré à la centrale » à côté
//    de « somme des bouches », avec l'écart.
//  - Débit global de référence facultatif (dossier de valeurs de référence) : avis avec la règle des fiches
//    (≥ POURCENTAGE_REF de la référence, js/calculations.js) ; sans référence ou « / » : impossible de se
//    prononcer ; mesures manquantes dans le groupe : impossible de se prononcer (somme partielle).
// Données : m.groupes = [{ id, nom, membres: [id d'installation], ref, grandeur }] — rien dans les fiches.
// Une installation peut appartenir à plusieurs groupes (local double flux : réseau de soufflage et d'extraction).

var GROUPE_CENTRALES = ['cta', 'extracteur'];

// Débits d'une installation, en m³/h : { souffle, extrait, neuf } (NaN si absent)
function groupeDebits(typeId, d) {
  var n = function (k) { return num(d[k]); }, r = { souffle: NaN, extrait: NaN, neuf: NaN };
  switch (typeId) {
    case 'bureaux': case 'erp':
      if (d.type_ventilation === 'Extraction') r.extrait = n('debit_total_mesure');
      else if (d.type_ventilation === 'Soufflage') r.souffle = n('debit_total_mesure');
      else if (d.type_ventilation === 'Double flux') { r.souffle = n('debit_soufflage'); r.extrait = n('debit_extraction'); }
      r.neuf = n('debit_air_neuf_introduit');
      break;
    case 'cta': r.souffle = n('souf_debit'); r.neuf = n('neuf_debit'); r.extrait = n('rep_debit'); break;
    case 'local_specifique': r.extrait = n('debit_global_extrait'); r.neuf = n('debit_air_neuf'); break;
    case 'decapage': r.extrait = n('debit_extrait'); r.souffle = n('debit_introduit'); break;
    default:
      var cle = GROUPE_CLE_EXTRAIT[typeId];
      if (cle) r.extrait = n(cle);
  }
  return r;
}
var GROUPE_CLE_EXTRAIT = {
  sanitaires: 'debit_mesure', locaux_fumeurs: 'debit_extraction', extracteur: 'debit_annee_en_cours', sorbonnes: 'debit_mesure',
  hottes: 'vpe_debit', bras_aspiration: 'debit_calcule', cabines_peinture: 'debit_mesure', installations_diverses: 'debit_vt',
  fluide_coupe: 'debit_mesure', poste_solvant: 'debit_mesure', gaz_echappement: 'debit_mesure', menuiserie: 'debit_annee_en_cours',
  menuiserie_bis: 'debit', box_peinture: 'debit_extraction_box', torches_aspirantes: 'total_debit', locaux_charge: 'debit_mesure_local',
  tts: 'debit_mesure'
};
function groupeTypeEligible(typeId) { return ['bureaux', 'erp', 'cta', 'local_specifique', 'decapage'].indexOf(typeId) !== -1 || !!GROUPE_CLE_EXTRAIT[typeId]; }

var GROUPE_GRANDEURS = [{ id: 'neuf', label: 'Air neuf' }, { id: 'souffle', label: 'Soufflage' }, { id: 'extrait', label: 'Extraction' }];

function groupesMission(m) { return Array.isArray(m && m.groupes) ? m.groupes : []; }

// Résultat d'un groupe : sommes, centrales, grandeur comparée, avis
function groupeCalcul(m, g) {
  var items = overviewOrderedItems(m).filter(function (it) { return (g.membres || []).indexOf(it.inst.id) !== -1 && !(it.inst.data && it.inst.data._nonControle); });
  var vide = function () { return { souffle: 0, extrait: 0, neuf: 0, nSouffle: 0, nExtrait: 0, nNeuf: 0 }; };
  var r = { items: items, bouches: vide(), centrales: vide(), nBouches: 0, nCentrales: 0, sansMesure: [] };
  items.forEach(function (it) {
    var d = groupeDebits(it.type.id, it.inst.data || {}), c = GROUPE_CENTRALES.indexOf(it.type.id) !== -1 ? r.centrales : r.bouches;
    if (c === r.centrales) r.nCentrales++; else r.nBouches++;
    var a = false;
    [['souffle', 'nSouffle'], ['extrait', 'nExtrait'], ['neuf', 'nNeuf']].forEach(function (p) { if (!isNaN(d[p[0]])) { c[p[0]] += d[p[0]]; c[p[1]]++; a = true; } });
    if (!a) r.sansMesure.push(overviewRowTitle(it));
  });
  var nb = function (c, k) { return c['n' + k.charAt(0).toUpperCase() + k.slice(1)]; };
  // Grandeur comparée à la référence : choisie, sinon air neuf, extraction puis soufflage selon ce qui est mesuré
  r.grandeur = g.grandeur || (['neuf', 'extrait', 'souffle'].filter(function (k) { return nb(r.bouches, k) || nb(r.centrales, k); })[0] || 'extrait');
  // Total retenu : la somme des bouches s'il y en a, sinon la mesure à la centrale
  r.source = nb(r.bouches, r.grandeur) ? 'bouches' : (nb(r.centrales, r.grandeur) ? 'centrale' : '');
  r.total = r.source === 'bouches' ? r.bouches[r.grandeur] : r.source === 'centrale' ? r.centrales[r.grandeur] : NaN;
  var refStr = String(g.ref === undefined ? '' : g.ref).trim(), ref = num(refStr);
  if (refStr === '' || refStr === '/' || isNaN(ref) || ref <= 0) r.avis = 'Impossible de se prononcer';
  else if (!items.length || isNaN(r.total) || (r.source === 'bouches' && r.sansMesure.length)) r.avis = 'Impossible de se prononcer';
  else r.avis = r.total >= ref * POURCENTAGE_REF ? 'Satisfaisant' : 'Non Satisfaisant';
  r.ref = isNaN(ref) ? null : ref;
  r.motif = r.avis !== 'Impossible de se prononcer' ? '' : (refStr === '' || refStr === '/' ? 'pas de débit global de référence' :
    !items.length ? 'aucune installation dans le groupe' : r.sansMesure.length ? 'mesures manquantes (somme partielle)' : 'pas de débit mesuré');
  return r;
}

// Résumé court des sommes (puce de la fiche) : « S 1 000 · E 500 m³/h »
function groupeResume(r) {
  var t = [['souffle', 'S'], ['extrait', 'E'], ['neuf', 'AN']].filter(function (p) {
    return r.bouches['n' + p[0].charAt(0).toUpperCase() + p[0].slice(1)] || r.centrales['n' + p[0].charAt(0).toUpperCase() + p[0].slice(1)];
  }).map(function (p) { var c = r.bouches['n' + p[0].charAt(0).toUpperCase() + p[0].slice(1)] ? r.bouches : r.centrales; return p[1] + ' ' + Math.round(c[p[0]]).toLocaleString('fr-FR'); });
  return t.length ? t.join(' · ') + ' m³/h' : '';
}
function groupeFr(v) { return isNaN(v) ? '—' : Math.round(v).toLocaleString('fr-FR') + ' m³/h'; }

// Lignes de résultat d'un groupe (écran et rapport) : [libellé, valeur]
function groupeLignes(r) {
  var l = [], gl = function (k) { return GROUPE_GRANDEURS.filter(function (x) { return x.id === k; })[0].label.toLowerCase(); };
  GROUPE_GRANDEURS.forEach(function (x) {
    var nB = r.bouches['n' + x.id.charAt(0).toUpperCase() + x.id.slice(1)], nC = r.centrales['n' + x.id.charAt(0).toUpperCase() + x.id.slice(1)];
    if (nB) l.push([x.label + ' — somme de ' + nB + ' installation' + (nB > 1 ? 's' : ''), groupeFr(r.bouches[x.id])]);
    if (nC) {
      var t = groupeFr(r.centrales[x.id]);
      if (nB && r.bouches[x.id] > 0) t += ' (écart ' + (r.centrales[x.id] >= r.bouches[x.id] ? '+' : '') + Math.round((r.centrales[x.id] - r.bouches[x.id]) / r.bouches[x.id] * 100) + ' %)';
      l.push([x.label + ' — mesuré à la centrale', t]);
    }
  });
  if (r.ref) l.push(['Débit global de référence (' + gl(r.grandeur) + ')', groupeFr(r.ref) + (isNaN(r.total) ? '' : ' — mesuré : ' + Math.round(r.total / r.ref * 100) + ' %')]);
  return l;
}

// ————————————————————————————————————————————
// Écran « Groupes de débit »
// ————————————————————————————————————————————

function renderGroupes() {
  var m = getCurrentMission();
  if (!m) { state.view = 'home'; return renderHome(); }
  var h = '<button class="back-btn" onclick="state.groupeOuvert=null;state.view=\'mission-detail\';render();">' + ICONS.arrowLeft + ' ' + escapeHtml(missionNom(m)) + '</button>';
  h += '<div class="card"><h1>' + ICONS.list + ' Groupes de débit</h1><p class="subtitle">Un groupe = un réseau (CTA, extraction d’un atelier…). Cochez ses bouches, locaux ou captages : l’appli fait la somme des débits, à comparer au débit global de l’installation (arrêté du 8 octobre 1987, art. 3.2 et 4.2 a).</p></div>';
  groupesMission(m).forEach(function (g, gi) { h += groupeCarteHtml(m, g, gi); });
  h += '<button class="btn btn-primary" onclick="groupeAjouter();">' + ICONS.plus + ' Nouveau groupe</button>';
  return h;
}

function groupeCarteHtml(m, g, gi) {
  var r = groupeCalcul(m, g), ouvert = state.groupeOuvert === g.id;
  var h = '<div class="card groupe-carte">';
  h += '<div class="field"><label class="label">Nom du groupe</label><input type="text" class="input" value="' + escapeHtml(g.nom || '') + '" placeholder="Ex. CTA 1 – Bâtiment A" onchange="groupeMaj(' + gi + ',\'nom\',this.value);"></div>';
  if (!r.items.length) h += '<p class="subtitle">Aucune installation : cochez celles du réseau.</p>';
  groupeLignes(r).forEach(function (l) { h += '<div class="groupe-ligne"><span>' + escapeHtml(l[0]) + '</span><b>' + escapeHtml(l[1]) + '</b></div>'; });
  if (r.sansMesure.length) h += '<p class="subtitle groupe-manque">Sans débit mesuré : ' + escapeHtml(r.sansMesure.join(', ')) + '</p>';
  // Référence (dossier de valeurs de référence) et avis
  var refVal = g.ref === undefined ? '' : String(g.ref);
  h += '<div class="field" style="margin-top:10px;"><label class="label">Débit global de référence (m³/h, « / » si aucun)</label>' +
    '<input type="text" inputmode="decimal" class="input" value="' + escapeHtml(refVal) + '" onchange="groupeMaj(' + gi + ',\'ref\',this.value.trim());">' +
    (refVal.trim() !== '/' ? '<button type="button" class="today-btn" onclick="groupeMaj(' + gi + ',\'ref\',\'/\');">/ Aucune valeur de référence</button>' : '') + '</div>';
  if (r.ref) {
    h += '<div class="groupe-grandeur">';
    GROUPE_GRANDEURS.forEach(function (x) {
      h += '<button type="button" class="choice-btn' + (r.grandeur === x.id ? ' selected' : '') + '" aria-pressed="' + (r.grandeur === x.id) + '" onclick="groupeMaj(' + gi + ',\'grandeur\',\'' + x.id + '\');">' + x.label + '</button>';
    });
    h += '</div>';
  }
  h += '<div class="groupe-avis">' + computedValueHtml(r.avis) + (r.motif ? '<span class="subtitle">' + escapeHtml(r.motif) + '</span>' : '') + '</div>';
  // Installations du groupe
  if (!ouvert) {
    h += '<div class="groupe-actions"><button type="button" class="btn btn-gray btn-small" onclick="state.groupeOuvert=\'' + g.id + '\';render();">' + ICONS.list + ' Installations du groupe (' + r.items.length + ')</button>' +
      '<button type="button" class="btn btn-gray btn-small" onclick="groupeSupprimer(' + gi + ');">' + ICONS.trash + ' Supprimer</button></div>';
    return h + '</div>';
  }
  var candidats = overviewOrderedItems(m).filter(function (it) { return groupeTypeEligible(it.type.id); }), bat = null;
  h += '<div class="groupe-liste">';
  candidats.forEach(function (it) {
    var b = String(it.inst.data.batiment || '').trim() || 'Sans bâtiment';
    if (b !== bat) { bat = b; h += '<div class="groupe-bat">' + escapeHtml(b) + '</div>'; }
    var on = (g.membres || []).indexOf(it.inst.id) !== -1, d = groupeDebits(it.type.id, it.inst.data || {});
    var deb = ['souffle', 'extrait', 'neuf'].filter(function (k) { return !isNaN(d[k]); }).map(function (k) { return (k === 'souffle' ? 'S ' : k === 'extrait' ? 'E ' : 'AN ') + Math.round(d[k]); }).join(' · ');
    h += '<label class="doc-check"><input type="checkbox"' + (on ? ' checked' : '') + ' onchange="groupeCocher(' + gi + ',\'' + it.inst.id + '\',this.checked);"> ' +
      escapeHtml(it.type.label.replace(/\s*\(.*\)\s*$/, '') + ' — ' + overviewRowTitle(it)) + (deb ? ' <span class="subtitle">' + escapeHtml(deb) + '</span>' : '') + '</label>';
  });
  if (!candidats.length) h += '<p class="subtitle">Aucune installation avec un débit dans la mission.</p>';
  h += '</div><button type="button" class="btn btn-primary btn-small" style="margin-top:8px;" onclick="state.groupeOuvert=null;render();">' + ICONS.check + ' Terminé</button>';
  return h + '</div>';
}

// Depuis la fiche (instId donné) : le groupe naît avec l'installation, nommé d'après elle (CTA, extracteur)
function groupeAjouter(instId) {
  var m = getCurrentMission();
  if (!m) return;
  if (!Array.isArray(m.groupes)) m.groupes = [];
  var it = instId !== undefined ? overviewOrderedItems(m).filter(function (x) { return String(x.inst.id) === String(instId); })[0] : null;
  var nom = it && GROUPE_CENTRALES.indexOf(it.type.id) !== -1 ? overviewRowTitle(it) : 'Groupe ' + (m.groupes.length + 1);
  var g = { id: 'g' + Date.now().toString(36), nom: nom, membres: it ? [it.inst.id] : [], ref: '', grandeur: '' };
  m.groupes.push(g);
  if (!it) state.groupeOuvert = g.id;
  persistMissions();
  render();
}

function groupeMaj(gi, cle, v) {
  var m = getCurrentMission(), g = groupesMission(m)[gi];
  if (!g) return;
  g[cle] = v;
  persistMissions();
  render();
}

function groupeCocher(gi, instId, on) {
  var m = getCurrentMission(), g = groupesMission(m)[gi];
  if (!g) return;
  g.membres = (g.membres || []).filter(function (x) { return String(x) !== String(instId); });
  if (on) {
    var it = overviewOrderedItems(m).filter(function (x) { return String(x.inst.id) === String(instId); })[0];
    if (it) g.membres.push(it.inst.id);
  }
  persistMissions();
  render();
}

function groupeSupprimer(gi) {
  var m = getCurrentMission(), list = groupesMission(m), g = list[gi];
  if (!g) return;
  list.splice(gi, 1);
  persistMissions();
  render();
  scheduleUndo('Groupe « ' + (g.nom || '') + ' » supprimé', function () { list.splice(gi, 0, g); persistMissions(); });
}

// Fiche (outils « Plus ») : rattacher l'installation à un groupe d'un toucher, sans quitter la fiche
function groupeFicheHtml(typeId, inst) {
  var m = getCurrentMission();
  if (!m || !inst || !inst.id || !groupeTypeEligible(typeId)) return '';
  var gs = groupesMission(m), id = JSON.stringify(inst.id).replace(/"/g, '&quot;');
  var h = '<div class="card groupe-fiche"><div class="section-title">Groupe de débit</div>';
  h += '<p class="subtitle">Réseau auquel appartient cette installation : l’appli additionne les débits du groupe.</p><div class="groupe-puces">';
  gs.forEach(function (g, gi) {
    var on = (g.membres || []).indexOf(inst.id) !== -1, r = on ? groupeCalcul(m, g) : null;
    h += '<button type="button" class="choice-btn' + (on ? ' selected' : '') + '" aria-pressed="' + on + '" onclick="groupeCocher(' + gi + ',' + id + ',' + !on + ');">' +
      escapeHtml(g.nom || 'Groupe') + (r && groupeResume(r) ? ' · ' + escapeHtml(groupeResume(r)) : '') + '</button>';
  });
  h += '<button type="button" class="choice-btn" onclick="groupeAjouter(' + id + ');">' + ICONS.plus + ' Nouveau groupe</button></div>';
  if (gs.length) h += '<button type="button" class="today-btn" onclick="state.view=\'groupes\';render();">' + ICONS.list + ' Voir les groupes et leurs sommes</button>';
  return h + '</div>';
}

// Visite suivante : groupes repris avec les nouvelles installations (référence gardée : même dossier)
function groupesPourVisiteSuivante(source, idMap) {
  return groupesMission(source).map(function (g) {
    return { id: g.id, nom: g.nom, ref: g.ref || '', grandeur: g.grandeur || '', membres: (g.membres || []).map(function (x) { return idMap[x]; }).filter(Boolean) };
  });
}

// ————————————————————————————————————————————
// Rapport : « Débits globaux par groupe »
// ————————————————————————————————————————————

function pdfBuildGroupes(m, numero) {
  var gs = groupesMission(m).filter(function (g) { return (g.membres || []).length; });
  if (!gs.length) return [];
  var content = [{ text: numero + ' DÉBITS GLOBAUX PAR GROUPE', bold: true, color: '#00B0F0', fontSize: 12, margin: [0, 30, 0, 6], pageBreak: 'before', pageOrientation: 'portrait' },
    { text: 'Somme des débits mesurés sur les installations de chaque réseau, comparée au débit global de référence quand le dossier de valeurs de référence en fournit un (arrêté du 8 octobre 1987, art. 3.2 : débit global minimal d’air neuf ; art. 4.2 a : débit global d’air extrait). Satisfaisant à partir de ' + Math.round(POURCENTAGE_REF * 100) + ' % de la référence, comme pour les installations.', fontSize: 8.5, italics: true, margin: [0, 0, 0, 10] }];
  gs.forEach(function (g) {
    var r = groupeCalcul(m, g);
    content.push({ text: g.nom || 'Groupe', bold: true, fontSize: 10, margin: [0, 8, 0, 2] });
    content.push({ text: r.items.map(function (it) { return overviewRowTitle(it) + (it.inst.data.batiment ? ' (' + it.inst.data.batiment + ')' : ''); }).join(', '), fontSize: 8, color: '#555555', margin: [0, 0, 0, 3] });
    var body = groupeLignes(r).map(function (l) { return [{ text: l[0], fontSize: 8.5 }, { text: l[1], fontSize: 8.5, alignment: 'right' }]; });
    body.push([{ text: 'Avis', fontSize: 8.5, bold: true }, { text: r.avis + (r.motif ? ' (' + r.motif + ')' : ''), fontSize: 8.5, bold: true, alignment: 'right' }]);
    content.push({ table: { widths: ['*', 200], body: body }, layout: 'lightHorizontalLines', margin: [0, 0, 0, 4] });
  });
  return content;
}

console.log('✓ Groupes de débit chargés');
