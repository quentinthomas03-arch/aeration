// poste-relecture.js - Relire et valider une mission (v2.76)
//
// Demande de la direction (2026-12-24) : sur PC, l'appli doit être « très lisible pour relecture facile,
// traitement des données et validation ». L'ancien écran empilait une carte par installation, sans aucune
// mesure : il fallait ouvrir chaque fiche, repliée. Ici :
//  - PC (1100 px et plus) : la liste à gauche, la fiche entière en lecture au centre, la décision à droite.
//    Tout se fait au clavier : ↓ ↑ pour changer de fiche, Entrée pour valider et passer à la suivante.
//  - « Tableau des mesures » (PC) : une ligne par installation, mesure, référence, écart N-1, avis, points à
//    contrôler et observation modifiable ; triable et filtrable.
//  - « Vue du site » et « Page du rapport » (PC, v3.0) : js/vue-site.js.
//  - Téléphone et tablette : la liste, puis la fiche en lecture avec les mêmes boutons en bas de l'écran.
// Rien n'est validé tout seul. Une fiche modifiée après sa validation redevient « à relire », avec la liste
// de ce qui a changé (historique de js/journal.js) : avant, elle restait marquée validée.
//
// inst.data._relecture = { ok, c, t, s } ; t = heure de la décision, s = empreinte du contenu relu. Une épingle
// déplacée sur le plan ou une marque « à revoir » ne compte pas comme une modification.

function relEtat() {
  if (!state.rel || state.rel.mission !== state.currentMissionId) {
    state.rel = { mission: state.currentMissionId, cle: null, filtre: 'toutes', q: '', edit: null, onglet: 'fiche', tri: null, ouvert: false };
  }
  return state.rel;
}
function relCle(it) { return it.type.id + ':' + it.inst.id; }

function relEmpreinte(data) {
  var s = installationSignature(data), a = 5381, b = 52711; // js/fusion.js : photos comparées par leur origine
  for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; }
  return a.toString(36).slice(0, 6) + b.toString(36).slice(0, 6);
}

// '' (à relire) | 'ok' | 'remarque' | 'modifiee' (changée depuis la validation ou la remarque)
function relStatut(inst) {
  var r = relectureDe(inst);
  if (!r) return '';
  if (r.s && r.s !== relEmpreinte(inst.data)) return 'modifiee';
  return r.ok ? 'ok' : (r.c ? 'remarque' : '');
}

// Ce qui a changé depuis la décision du relecteur : [{ label, avant, apres }]
function relChangements(type, inst) {
  var r = relectureDe(inst), vus = {}, out = [];
  if (!r || !r.t) return out;
  (inst.data._journal || []).forEach(function (j) {
    if (!(j.t > r.t)) return;
    if (vus[j.k]) return;
    vus[j.k] = true;
    var f = type.fields.find(function (x) { return x.key === j.k; });
    if (f) out.push({ label: f.label, avant: relTexte(f, j.a), apres: relTexte(f, inst.data[j.k]) });
  });
  return out.filter(function (c) { return c.avant !== c.apres; });
}

// Vraie unité en fin de libellé, à écrire après la valeur ; « (ED 695) », « (max 5) » restent dans le libellé
var REL_UNITE = /\s*\((m³\/h|m\/s|vol\/h|kg\/m³|m³|m²|mm|cm|m|Pa|°C|%|min|s|h|kW|V|A|Ah|dB\(A\)|mg\/m³|µg\/m³|ppm)\)\s*$/;

function relTexte(f, v) {
  if (v === undefined || v === null || v === '') return '—';
  if (f && f.type === 'photo') return Array.isArray(v) ? v.length + ' photo' + (v.length > 1 ? 's' : '') : '—';
  if (Array.isArray(v)) return Array.isArray(v[0]) || (v[0] && typeof v[0] === 'object') ? 'relevé modifié' : v.join(', ');
  return String(milliersEcran(frDisplay(v)));
}

// ————————————————————————————————————————————
// Points à contrôler, par installation (mêmes contrôles que « Vérifier avant de partir » et « Relire les textes »)
// ————————————————————————————————————————————

var _relListe = { sig: '', liste: [] };

function relListe(m) {
  var sig = [m.id, state.overviewMode, (m.typesSelectionnes || []).join()].join('|') + '|' + INSTALLATION_TYPES.map(function (t) {
    return (m.installations[t.id] || []).map(function (i) { return i.id + ':' + (i.data._mod || '') + ':' + (i.data.batiment || ''); }).join();
  }).join('|');
  if (_relListe.sig === sig) return _relListe.liste;
  var verif = {}, textes = {}, aRediger = {}, recalcul = {};
  computeVerification(m).items.forEach(function (x) { verif[relCle(x.it)] = x; });
  relireTextesListe(m).forEach(function (g) {
    g.champs.forEach(function (c) { c.alertes.forEach(function (a) { (textes[relCle(g.it)] = textes[relCle(g.it)] || []).push({ label: c.label, texte: a, key: c.key }); }); });
  });
  observationsARediger(m).forEach(function (x) { aRediger[relCle(x.it)] = true; });
  if (typeof recalculFiches === 'function') recalculFiches(m).forEach(function (x) { recalcul[relCle(x)] = x; });
  var liste = overviewOrderedItems(m).map(function (it) {
    var cle = relCle(it), v = verif[cle] || { missing: [], ecarts: [], anomalies: [] }, s = [];
    if (v.notStarted) s.push({ g: 'bad', texte: 'Fiche non commencée' });
    if (recalcul[cle]) s.push({ g: 'bad', texte: 'Résultat qui ne correspond plus aux mesures : à recalculer depuis la page mission' });
    if (aRediger[cle]) s.push({ g: 'bad', label: 'Observation', texte: 'non satisfaisant sans observation', key: (SYNTHESE_CONFIG[it.type.id] || {}).commentaire });
    // Cases vides réunies sur une ligne ; une photo absente est signalée à part, sans compter comme un défaut
    var vides = v.missing.filter(function (f) { return !/^Photo/i.test(f.label); });
    if (vides.length) s.push({ g: 'warn', label: 'Non renseigné', labels: vides.map(function (f) { return f.label; }), texte: vides.slice(0, 6).map(function (f) { return f.label.replace(/\s*\([^()]*\)\s*$/, ''); }).join(', ') + (vides.length > 6 ? ' et ' + (vides.length - 6) + ' autres' : '') });
    if (vides.length < v.missing.length) s.push({ g: 'info', texte: 'Pas de photo' });
    v.anomalies.forEach(function (a) { if (a.label !== 'Relecture') s.push({ g: 'warn', label: a.label, texte: a.message, key: a.key, stepIdx: a.stepIdx }); });
    v.ecarts.forEach(function (e) { s.push({ g: 'warn', label: e.label, texte: relTexte(null, e.cur) + ' contre ' + relTexte(null, e.n1) + ' à la visite précédente (' + formatEcartPct(e.pct) + ')' }); });
    (textes[cle] || []).forEach(function (a) { s.push({ g: 'warn', label: a.label, texte: a.texte, key: a.key }); });
    if (v.aRevoir) s.push({ g: 'warn', texte: 'Marquée « à revoir » par le technicien' });
    return { it: it, cle: cle, signaux: s, graves: s.filter(function (x) { return x.g !== 'info'; }).length, statut: relStatut(it.inst) };
  });
  _relListe = { sig: sig, liste: liste };
  return liste;
}

var REL_FILTRES = [
  { k: 'toutes', l: 'Toutes', f: function () { return true; } },
  { k: 'reste', l: 'À relire', f: function (x) { return x.statut !== 'ok'; } },
  { k: 'controler', l: 'À contrôler', f: function (x) { return x.graves > 0; } },
  { k: 'ns', l: 'Non satisfaisantes', f: function (x) { return x.it.status.cls === 'status-bad'; } },
  { k: 'remarques', l: 'Remarques', f: function (x) { return x.statut === 'remarque' || x.statut === 'modifiee'; } }
];

function relFiltree(liste, r) {
  var f = REL_FILTRES.find(function (x) { return x.k === r.filtre; }) || REL_FILTRES[0], q = rtNormalise(r.q);
  return liste.filter(function (x) {
    // La fiche ouverte reste dans la liste même si elle vient de sortir du filtre (validée à l'instant)
    return (f.f(x) || (x.cle === r.cle && r.onglet === 'fiche' && r.filtre !== 'toutes' && r.garde === x.cle)) && (!q || rtNormalise(overviewSearchHaystack(x.it)).indexOf(q) !== -1);
  });
}

// ————————————————————————————————————————————
// Écran
// ————————————————————————————————————————————

function renderRelecture() {
  var m = getCurrentMission();
  if (!m) { state.view = 'home'; return renderHome(); }
  var r = relEtat(), pc = vbPc(), liste = relListe(m);
  if (!pc) r.onglet = 'fiche';
  var vus = relFiltree(liste, r);
  var x = liste.find(function (y) { return y.cle === r.cle; });
  if (!x && pc) x = vus.find(function (y) { return y.statut !== 'ok'; }) || vus[0];
  if (x) { r.cle = x.cle; state.currentTypeId = x.it.type.id; state.currentInstIndex = x.it.idx; } else r.cle = null;

  if (!pc && r.ouvert && x) return relTelephoneFicheHtml(m, r, vus, x);
  var h = relEnteteHtml(m, r, liste, pc);
  if (!liste.length) return h + '<div class="card"><p class="subtitle">Aucune installation dans cette mission.</p></div>';
  if (r.onglet === 'tableau') return '<div class="rel-poste">' + h + relFiltresHtml(liste, r) + relTableauHtml(vus, r) + '</div>';
  if (r.onglet === 'site') return '<div class="rel-poste">' + h + relFiltresHtml(liste, r) + vsHtml(vus, r) + '</div>'; // js/vue-site.js
  if (!pc) return h + relFiltresHtml(liste, r) + relLignesHtml(vus, r) + '<div class="card">' + relFinHtml(m, liste) + '</div>';
  return '<div class="rel-poste">' + h + '<div class="rel-grille"><aside class="rel-liste">' + relFiltresHtml(liste, r) + relLignesHtml(vus, r) + '</aside>' +
    '<main class="rel-centre' + (r.page && window.innerWidth >= VP_LARGE ? ' vp-double' : '') + '">' + (x ? vpBoutonsHtml(r) + (r.page && window.innerWidth < VP_LARGE ? '' : relFicheHtml(m, r, x)) + (r.page ? '<div class="card vp-cadre" id="vp-page"></div>' : '') : '<div class="card"><p class="subtitle">Aucune installation avec ce filtre.</p></div>') + '</main>' +
    '<aside class="rel-decision">' + (x ? relDecisionHtml(x) : '') + '<div class="card">' + relFinHtml(m, liste) + '</div></aside></div></div>';
}

function relEnteteHtml(m, r, liste, pc) {
  var ok = liste.filter(function (x) { return x.statut === 'ok'; }).length;
  var h = '<div class="rel-entete">' + navRetourHtml() +
    '<h1>Relecture</h1><div class="rel-avance" role="img" aria-label="' + ok + ' installations validées sur ' + liste.length + '"><div class="vb-jauge"><span style="width:' +
    (liste.length ? Math.round(100 * ok / liste.length) : 0) + '%"></span></div><span>' + ok + ' / ' + liste.length + ' validée' + (liste.length > 1 ? 's' : '') + '</span></div>';
  if (pc) h += '<div class="rel-onglets" role="tablist">' + [['fiche', 'Fiche par fiche'], ['site', 'Vue du site'], ['tableau', 'Tableau des mesures']].map(function (o) {
    return '<button type="button" role="tab" aria-selected="' + (r.onglet === o[0]) + '" class="' + (r.onglet === o[0] ? 'actif' : '') + '" onclick="relEtat().onglet=\'' + o[0] + '\';render();">' + o[1] + '</button>';
  }).join('') + '</div>';
  return h + '</div>';
}

function relFiltresHtml(liste, r) {
  return '<div class="rel-filtres">' + REL_FILTRES.map(function (f) {
    var n = liste.filter(f.f).length;
    return '<button type="button" class="home-filter' + (r.filtre === f.k ? ' active' : '') + '" aria-pressed="' + (r.filtre === f.k) + '" onclick="relFiltrer(\'' + f.k + '\');">' + f.l + ' <span>' + n + '</span></button>';
  }).join('') + '<input type="search" class="input rel-chercher" placeholder="Chercher un nom, un bâtiment" aria-label="Chercher une installation" value="' + escapeHtml(r.q) + '" onchange="relEtat().q=this.value;render();"></div>';
}
function relFiltrer(k) {
  var r = relEtat(), m = getCurrentMission();
  r.filtre = k; r.garde = null; r.edit = null;
  var vus = relFiltree(relListe(m), r);
  if (!vus.some(function (x) { return x.cle === r.cle; })) r.cle = vus.length ? vus[0].cle : r.cle;
  render();
}

var REL_MARQUE = { ok: ['✓', 'Validée'], remarque: ['!', 'Remarque laissée au technicien'], modifiee: ['↻', 'Modifiée depuis votre relecture'], '': ['', 'À relire'] };
function relMarqueHtml(s) { return '<span class="rel-marque rel-m-' + (s || 'vide') + '" title="' + REL_MARQUE[s][1] + '" aria-label="' + REL_MARQUE[s][1] + '">' + REL_MARQUE[s][0] + '</span>'; }

function relLignesHtml(vus, r) {
  var groupe = null, h = '<div class="rel-lignes">';
  if (!vus.length) return '<p class="subtitle rel-vide">Aucune installation avec ce filtre.</p>';
  vus.forEach(function (x) {
    var it = x.it, g = state.overviewMode === 'type' ? it.type.label : (String(it.inst.data.batiment || '').trim() || 'Sans bâtiment');
    if (g !== groupe) { groupe = g; h += '<div class="fp-liste-titre">' + escapeHtml(g) + '</div>'; }
    h += '<button type="button" class="rel-ligne' + (x.cle === r.cle && vbPc() ? ' actif' : '') + '" onclick="relOuvrir(\'' + x.it.type.id + '\',' + x.it.idx + ');">' + relMarqueHtml(x.statut) +
      '<span class="rel-ligne-nom">' + escapeHtml(overviewRowTitle(it)) + '<span class="fp-liste-sous">' + escapeHtml(relTypeCourt(it.type)) + '</span></span>' +
      (x.graves ? '<span class="rel-nb" title="' + x.graves + ' point(s) à contrôler">' + x.graves + '</span>' : '') + '<span class="status-dot ' + it.status.cls + '" title="' + escapeHtml(it.status.text) + '"></span></button>';
  });
  return h + '</div>';
}
function relTypeCourt(t) { return String(t.label).replace(/\s*\(.*\)\s*$/, ''); }

// ————————————————————————————————————————————
// La fiche en lecture
// ————————————————————————————————————————————

function relFicheHtml(m, r, x) {
  var t = x.it.type, inst = x.it.inst, d = inst.data;
  var h = '<article class="card rel-fiche"><header class="rel-titre"><div><div class="overview-row-kicker">' + escapeHtml(relTypeCourt(t)) + (d.batiment ? ' · ' + escapeHtml(d.batiment) : '') +
    (d.niveau ? ' · ' + escapeHtml(d.niveau) : '') + '</div><h2>' + escapeHtml(overviewRowTitle(x.it)) + '</h2></div>' +
    '<span class="status-badge ' + x.it.status.cls + '">' + escapeHtml(x.it.status.text.replace(/^Terminé · /, '')) + '</span></header>';
  var ms = d._nonControle ? [] : relMesures(x.it);
  if (ms.length) h += '<div class="rel-cles">' + ms.map(function (e) {
    return '<div class="rel-cle"><div class="rel-dt">' + escapeHtml(e.label) + '</div><div class="rel-cle-v">' + escapeHtml(relTexte(null, e.valeur)) + ' <small>' + escapeHtml(e.unite) + '</small></div>' +
      '<div class="rel-dt">' + (e.reference === undefined ? 'sans référence' : 'référence ' + escapeHtml(relTexte(null, e.reference))) +
      (e.n1 === undefined ? '' : ' · <span class="' + (e.fort ? 'rel-fort' : '') + '">N-1 ' + escapeHtml(relTexte(null, e.n1)) + (e.pct === null ? '' : ' (' + formatEcartPct(e.pct) + ')') + '</span>') + '</div></div>';
  }).join('') + '</div>';
  if (x.signaux.length) h += '<ul class="rel-signaux">' + x.signaux.map(function (s) {
    return '<li class="rel-s-' + s.g + '">' + (s.label ? '<b>' + escapeHtml(s.label) + '</b> : ' : '') + escapeHtml(s.texte) + '</li>';
  }).join('') + '</ul>';
  var pq = d._nonControle ? [] : pourquoiAvis(t.id, inst).filter(function (l) { return l !== 'Critères évalués :'; });
  if (pq.length) h += '<div class="rel-pourquoi"><b>Ce qui décide l’avis</b><ul>' + pq.map(function (l) { return '<li>' + escapeHtml(l) + '</li>'; }).join('') + '</ul></div>';
  relParties(t, inst).forEach(function (p) {
    var enEdition = r.edit === p.idx && p.idx !== null;
    var corps = enEdition ? '<div class="rel-edition">' + fpgCorpsHtml(t, p.idx, inst) + '</div>' : relValeursHtml(t, inst, p.champs, x.signaux);
    if (!corps) return;
    h += '<section class="rel-partie"><div class="rel-partie-tete"><h3>' + escapeHtml(p.titre) + '</h3><button type="button" class="fpg-lien" onclick="' +
      (p.idx === null ? 'relVersFiche();' : 'relEditer(' + (enEdition ? 'null' : p.idx) + ');') + '">' + (enEdition ? 'Fermer' : 'Corriger') + '</button></div>' + corps + '</section>';
  });
  return h + '</article>';
}

// Parties de la fiche : celles de la saisie ; sanitaires (écran à part) : les sections du schéma
function relParties(t, inst) {
  if (WIZARD_STEPS[t.id]) return gwVisibleStepIndices(t.id, inst).map(function (i) {
    return { idx: i, titre: WIZARD_STEPS[t.id][i].title, champs: WIZARD_STEPS[t.id][i].fields.map(function (k) {
      return gwEstRubrique(k) ? { type: 'rubrique', label: k.slice(1) } : t.fields.find(function (f) { return f.key === k; });
    }).filter(Boolean) };
  });
  var out = [], p = { idx: null, titre: 'Installation', champs: [] };
  t.fields.forEach(function (f) { if (f.type === 'section') { out.push(p); p = { idx: null, titre: f.label, champs: [] }; } else p.champs.push(f); });
  return out.concat(p);
}

function relN1De(typeId, key) {
  var p = (N1_COMPARISON_FIELDS[typeId] || []).find(function (x) { return x.current === key; });
  return p && p.n1;
}

function relValeursHtml(t, inst, champs, signaux) {
  var d = inst.data, h = '', bas = '', n1 = {}, parLabel = {}, rubrique = '';
  (N1_COMPARISON_FIELDS[t.id] || []).forEach(function (p) { if (d[p.current] !== undefined && d[p.current] !== '') n1[p.n1] = true; });
  signaux.forEach(function (s) { if (s.g !== 'info') (s.labels || [s.label]).forEach(function (l) { if (l) parLabel[l] = s; }); });
  champs.forEach(function (f) {
    if (f.type === 'rubrique') { rubrique = '<div class="rel-rubrique">' + escapeHtml(f.label) + '</div>'; return; } // montrée si une case suit
    if (f.type === 'section' || (f.showIf && !evalShowIf(f.showIf, d)) || n1[f.key]) return;
    var v = d[f.key], vide = fieldEmptyValue(v), s = parLabel[f.label];
    if (f.type === 'photo') { bas += relPhotosHtml(v); return; }
    if (vide && !s) return;
    if (!vide && f.type === 'grid') { bas += relGrilleHtml(f, v); return; }
    if (!vide && f.type === 'charger-list') { bas += relChargeursHtml(f, v); return; }
    var label = String(f.label), u = REL_UNITE.exec(label), unite = '';
    var txt = vide ? 'non renseigné' : relTexte(f, v);
    if (u && /^-?[\d\s\u202f]+(,\d+)?$/.test(txt)) { unite = ' <small>' + escapeHtml(u[1]) + '</small>'; label = label.slice(0, u.index); }
    var cls = statusClass(v), avis = !vide && f.type === 'computed' && cls !== 'status-muted';
    var ref = relN1De(t.id, f.key), e = ref ? n1Ecart(v, d[ref]) : null, long = f.type === 'textarea' || txt.length > 60;
    h += rubrique + '<div class="rel-val' + (long ? ' rel-long' : '') + (s ? ' rel-val-alerte' : '') + (f.type === 'computed' ? ' rel-calcul' : '') + '"><dt>' + escapeHtml(label) + '</dt><dd>' +
      (avis ? '<span class="status-badge ' + cls + '">' + escapeHtml(txt) + '</span>' : escapeHtml(txt) + unite) +
      (e ? '<span class="rel-n1' + (e.fort ? ' fort' : '') + '">N-1 : ' + escapeHtml(relTexte(null, d[ref])) + ' (' + formatEcartPct(e.pct) + ')</span>' : '') + '</dd></div>';
    rubrique = '';
  });
  return (h ? '<dl class="rel-vals">' + h + '</dl>' : '') + bas;
}

function relPhotosHtml(v) {
  if (!Array.isArray(v) || !v.length) return '';
  return '<div class="rel-photos">' + v.map(function (p) {
    return p && p.id ? '<img data-photo-src="' + escapeHtml(p.id) + '" alt="Photo de l’installation" onclick="openPhotoViewer(\'' + escapeHtml(p.id) + '\');">' : '';
  }).join('') + '</div>';
}

function relGrilleHtml(f, v) {
  var pleins = [].concat.apply([], v).map(function (c) { return num(c); }).filter(function (c) { return !isNaN(c); });
  if (!pleins.length) return '';
  var min = Math.min.apply(null, pleins), max = Math.max.apply(null, pleins);
  return '<div class="rel-grille-mesures"><div class="rel-dt">' + escapeHtml(f.label) + ' — ' + pleins.length + ' points, de ' + relTexte(null, min) + ' à ' + relTexte(null, max) + '</div><table>' + v.map(function (l) {
    return '<tr>' + (l || []).map(function (c) { var n = num(c); return '<td' + (n === min && min !== max ? ' class="rel-min" title="Point le plus bas"' : '') + '>' + (isNaN(n) ? '·' : escapeHtml(relTexte(null, c))) + '</td>'; }).join('') + '</tr>';
  }).join('') + '</table></div>';
}

function relChargeursHtml(f, v) {
  return '<div class="rel-grille-mesures"><div class="rel-dt">' + escapeHtml(f.label) + '</div><table>' + v.map(function (c) {
    return '<tr>' + Object.keys(c || {}).map(function (k) { return '<td>' + escapeHtml(relTexte(null, c[k])) + '</td>'; }).join('') + '</tr>';
  }).join('') + '</table></div>';
}

// ————————————————————————————————————————————
// La décision
// ————————————————————————————————————————————

function relDecisionHtml(x) {
  var r = relectureDe(x.it.inst) || {}, s = x.statut, ch = s === 'modifiee' ? relChangements(x.it.type, x.it.inst) : [];
  var h = '<div class="card rel-decider"><div class="rel-etat">' + relMarqueHtml(s) + '<b>' + REL_MARQUE[s][1] + '</b></div>';
  if (s === 'modifiee') h += '<ul class="rel-changements">' + (ch.length ? ch.slice(0, 8).map(function (c) {
    return '<li><b>' + escapeHtml(c.label) + '</b> : ' + escapeHtml(c.avant) + ' → ' + escapeHtml(c.apres) + '</li>';
  }).join('') : '<li>Fiche enregistrée de nouveau.</li>') + '</ul>';
  h += '<label class="label" for="rel-commentaire">Remarque pour le technicien</label>' +
    '<textarea class="input" id="rel-commentaire" rows="3" maxlength="500" spellcheck="true" lang="fr" placeholder="Facultatif. Il la verra en tête de la fiche." onchange="relectureMaj(\'' + x.it.type.id + '\',' + x.it.idx + ',\'c\',this.value);">' + escapeHtml(r.c || '') + '</textarea>';
  return h + relBoutonsHtml(x) + (vbPc() ? '<p class="rel-clavier"><kbd>Entrée</kbd> valider, suivante · <kbd>↓</kbd> <kbd>↑</kbd> changer de fiche · <kbd>R</kbd> remarque</p>' : '') + '</div>';
}

function relBoutonsHtml(x) {
  var ok = x.statut === 'ok';
  return '<div class="rel-boutons"><button type="button" class="btn btn-primary" id="rel-valider" onclick="relDecider(true);">' + ICONS.check + (ok ? ' Validée, suivante' : ' Valider, suivante') + '</button>' +
    '<button type="button" class="btn btn-gray" onclick="relDecider(false);">À corriger, suivante</button></div>' +
    (ok ? '<button type="button" class="fpg-lien" onclick="relAnnuler();">Retirer la validation</button>' : '');
}

function relFinHtml(m, liste) {
  var p = (typeof getProfilTechnicien === 'function' && getProfilTechnicien()) || {}, h = '';
  var validee = m.relecture && m.relecture.statut === 'validee';
  var apres = validee ? liste.filter(function (x) { return x.statut === 'modifiee'; }).length : 0;
  if (validee) h += '<div class="relecture-ok">' + ICONS.check + ' Relecture terminée par ' + escapeHtml(m.relecture.par) + ' le ' + escapeHtml(m.relecture.date) + '</div>' +
    (apres ? '<p class="field-hint field-hint-warn">' + apres + ' fiche' + (apres > 1 ? 's modifiées' : ' modifiée') + ' depuis : à relire avant d’envoyer le rapport.</p>' : '');
  h += '<label class="label" for="relecteur">Relu par</label><input type="text" class="input" id="relecteur" maxlength="80" value="' + escapeHtml((m.relecture && m.relecture.par) || p.nom || '') + '">' +
    '<button type="button" class="btn btn-gray" onclick="relectureTerminer();">' + ICONS.check + ' Relecture terminée : rapport vérifié</button>' +
    '<button type="button" class="fpg-lien" onclick="shareOrExportMission(' + m.id + ');">Renvoyer la mission au technicien (.json)</button>';
  return h;
}

// Téléphone, tablette : la fiche seule, les boutons sous le pouce
function relTelephoneFicheHtml(m, r, vus, x) {
  var pos = vus.indexOf(x);
  var ch = x.statut === 'modifiee' ? relChangements(x.it.type, x.it.inst) : [];
  return '<div class="wizard-header-row"><button class="back-btn" onclick="relEtat().ouvert=false;render();">' + ICONS.arrowLeft + ' Relecture' + (pos === -1 ? '' : ' · ' + (pos + 1) + ' / ' + vus.length) + '</button>' +
    '<span class="wizard-actions"><button type="button" class="gs-chip gs-nav" aria-label="Fiche précédente" onclick="relBouger(-1);">‹</button><button type="button" class="gs-chip gs-nav" aria-label="Fiche suivante" onclick="relBouger(1);">›</button></span></div>' +
    relFicheHtml(m, r, x) + '<div class="card"><div class="rel-etat">' + relMarqueHtml(x.statut) + '<b>' + REL_MARQUE[x.statut][1] + '</b></div>' +
    (ch.length ? '<ul class="rel-changements">' + ch.slice(0, 8).map(function (c) { return '<li><b>' + escapeHtml(c.label) + '</b> : ' + escapeHtml(c.avant) + ' → ' + escapeHtml(c.apres) + '</li>'; }).join('') + '</ul>' : '') +
    '<label class="label" for="rel-commentaire">Remarque pour le technicien</label><textarea class="input" id="rel-commentaire" rows="2" maxlength="500" spellcheck="true" lang="fr" placeholder="Facultatif" onchange="relectureMaj(\'' +
    x.it.type.id + '\',' + x.it.idx + ',\'c\',this.value);">' + escapeHtml((relectureDe(x.it.inst) || {}).c || '') + '</textarea></div><div class="rel-barre">' + relBoutonsHtml(x) + '</div>';
}

// ————————————————————————————————————————————
// Actions
// ————————————————————————————————————————————

function relOuvrir(typeId, idx) {
  var m = getCurrentMission(), inst = m && m.installations[typeId] && m.installations[typeId][idx], r = relEtat();
  if (!inst) return;
  r.cle = typeId + ':' + inst.id; r.edit = null; r.garde = null; r.ouvert = true; r.onglet = 'fiche';
  if (typeof jrnVoir === 'function') jrnVoir(inst);
  render();
  relHaut();
}
function relHaut() {
  var c = document.querySelector && document.querySelector('.rel-centre'), a = document.querySelector && document.querySelector('.rel-ligne.actif');
  if (c) c.scrollTop = 0; else if (typeof window.scrollTo === 'function') window.scrollTo(0, 0);
  if (a && a.scrollIntoView) a.scrollIntoView({ block: 'nearest' });
}

// Chaque affichage reconstruit la page : les colonnes gardent leur position (js/app.js, render)
function relDefilement(positions) {
  var zones = ['.rel-liste', '.rel-centre', '.rel-decision', '.rel-table-cadre', '.vs-graphe'].map(function (s) { return document.querySelector(s); });
  if (!positions) return zones.map(function (z) { return z ? [z.scrollTop, z.scrollLeft] : null; });
  zones.forEach(function (z, i) { if (z && positions[i]) { z.scrollTop = positions[i][0]; z.scrollLeft = positions[i][1]; } });
}

function relCourante() {
  var r = relEtat(), m = getCurrentMission();
  return m ? relListe(m).find(function (x) { return x.cle === r.cle; }) : null;
}

function relBouger(sens) {
  var r = relEtat(), vus = relFiltree(relListe(getCurrentMission()), r), i = vus.findIndex(function (x) { return x.cle === r.cle; });
  var x = vus[i === -1 ? 0 : i + sens];
  if (x) relOuvrir(x.it.type.id, x.it.idx);
}

function relEnregistrerRemarque() {
  var z = document.getElementById('rel-commentaire'), x = relCourante();
  if (z && x && String(z.value || '').trim() !== ((relectureDe(x.it.inst) || {}).c || '')) relectureMaj(x.it.type.id, x.it.idx, 'c', z.value);
}

// ok : validée ; sinon « à corriger » (la remarque est alors obligatoire : le technicien doit savoir quoi)
function relDecider(ok) {
  relEnregistrerRemarque();
  var x = relCourante(), r = relEtat(), m = getCurrentMission();
  if (!x) return;
  if (!ok && !(relectureDe(x.it.inst) || {}).c) {
    var z = document.getElementById('rel-commentaire');
    alert('Écrivez dans « Remarque pour le technicien » ce qui est à corriger.');
    if (z && z.focus) z.focus();
    return;
  }
  relectureMaj(x.it.type.id, x.it.idx, 'ok', ok, true);
  // Suivante : la prochaine à relire dans la liste filtrée, en repartant du début au besoin
  var vus = relFiltree(relListe(m), Object.assign({}, r, { garde: x.cle })), i = vus.findIndex(function (y) { return y.cle === x.cle; });
  var suite = vus.slice(i + 1).concat(vus.slice(0, Math.max(i, 0))).find(function (y) { return y.statut === '' || y.statut === 'modifiee'; });
  if (suite) return relOuvrir(suite.it.type.id, suite.it.idx);
  r.garde = x.cle; r.edit = null; r.ouvert = false;
  render();
}
function relAnnuler() {
  var x = relCourante();
  if (x) relectureMaj(x.it.type.id, x.it.idx, 'ok', false);
}

function relEditer(idx) {
  relEtat().edit = idx;
  var x = relCourante();
  if (x && typeof jrnVoir === 'function') jrnVoir(x.it.inst);
  render();
}
function relVersFiche() {
  var x = relCourante();
  if (!x) return;
  openOverviewInstallation(x.it.type.id, x.it.idx);
  state.retourVue = 'relecture';
  render();
}

// Clavier (PC) : jamais pendant une saisie
function relClavier(e) {
  if (state.view !== 'relecture' || !vbPc() || relEtat().onglet !== 'fiche') return;
  var c = e.target, saisie = c && /^(INPUT|TEXTAREA|SELECT)$/.test(c.tagName);
  if (saisie) {
    if (c.id === 'rel-commentaire' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); relDecider(!String(c.value || '').trim()); }
    if (e.key === 'Escape') c.blur();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  // Un bouton qui a le focus garde Entrée, sauf une ligne de la liste (déjà ouverte)
  var bouton = c && c.tagName === 'BUTTON' && !(c.classList && c.classList.contains('rel-ligne'));
  if (e.key === 'ArrowDown') { e.preventDefault(); relBouger(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); relBouger(-1); }
  else if (e.key === 'Enter' && !bouton && !e.repeat) { e.preventDefault(); relDecider(true); }
  else if (e.key === 'r' || e.key === 'R') { var z = document.getElementById('rel-commentaire'); if (z) { e.preventDefault(); z.focus(); } }
}
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') document.addEventListener('keydown', relClavier);

// ————————————————————————————————————————————
// Tableau des mesures (PC)
// ————————————————————————————————————————————

// Mesure qui porte l'avis de chaque type, et ses références par ordre de priorité
var REL_MESURES = {
  bureaux: [['debit_air_neuf_introduit', ['debit_min_air_neuf'], 'Air neuf'], ['volume', ['volume_min'], 'Volume']],
  erp: [['debit_air_neuf_introduit', ['debit_min_air_neuf'], 'Air neuf'], ['volume', ['volume_min'], 'Volume']],
  sanitaires: [['debit_mesure', ['debit_min_reglementaire']]],
  locaux_fumeurs: [['debit_extraction', []]],
  cta: [['neuf_debit', ['neuf_reference'], 'Air neuf'], ['souf_debit', ['souf_reference'], 'Air soufflé'], ['rep_debit', ['rep_reference'], 'Air repris']],
  extracteur: [['debit_annee_en_cours', ['valeur_reference_recommandee'], 'Débit mesuré']],
  menuiserie: [['debit_annee_en_cours', ['valeur_reference_recommandee'], 'Débit mesuré']],
  sorbonnes: [['vitesse_min_mesuree', ['vitesse_min_reference', 'vitesse_min_norme_valeur'], 'Vitesse minimale']],
  hottes: [['vpe_moyenne', ['vpe_moy_reference', 'vpe_moy_inrs'], 'Vitesse moyenne au point d’émission'], ['vt_mesuree', ['vt_reference', 'vt_inrs'], 'Vitesse de transport']],
  bras_aspiration: [['debit_calcule', []], ['vitesse_moyenne', []]],
  cabines_peinture: [['v1_mesuree', ['v1_reference', 'v1_valeur_recommandee'], 'Vitesse moyenne'], ['v2_mesuree', ['v2_reference', 'v2_valeur_recommandee'], 'Vitesse minimale']],
  installations_diverses: [['vpe_mesuree', ['vpe_reference', 'vpe_inrs'], 'Vitesse au point d’émission'], ['vt_mesuree', ['vt_reference', 'vt_inrs'], 'Vitesse de transport']],
  local_specifique: [['taux_renouvellement', ['taux_recommande']], ['debit_global_extrait', ['valeur_reference_extraction']]],
  recyclage: [['debit_air_neuf', ['debit_min_air_neuf']]],
  fluide_coupe: [['debit_mesure', ['debit_reference']]],
  poste_solvant: [['vitesse_moyenne', ['valeur_recommandee']]],
  decapage: [['debit_extrait', ['debit_minimal']]],
  gaz_echappement: [['debit_mesure', ['debit_reference', 'debit_min_calcule', 'debit_min_inrs']]],
  menuiserie_bis: [['debit', ['debit_reference', 'debit_inrs_ed750']], ['vitesse_moyenne', ['vitesse_reference', 'vitesse_inrs_ed750']]],
  box_peinture: [['debit_extraction_box', ['debit_minimal_50vh']]],
  torches_aspirantes: [['total_debit', []]],
  locaux_charge: [['debit_mesure_local', ['valeur_reference', 'valeur_inrs']]],
  tts: [['debit_mesure', ['debit_reference', 'debit_min_inrs']]]
};

// [{ label, valeur, reference, n1, pct, fort }]
function relMesures(it) {
  var d = it.inst.data, plein = function (v) { return v !== undefined && v !== null && !/^\s*[\/\-–]?\s*$/.test(String(v)); };
  return (REL_MESURES[it.type.id] || []).map(function (x) {
    var f = it.type.fields.find(function (y) { return y.key === x[0]; });
    if (!f || !plein(d[x[0]])) return null;
    var ref = x[1].map(function (k) { return d[k]; }).find(plein), n1 = relN1De(it.type.id, x[0]), e = n1 ? n1Ecart(d[x[0]], d[n1]) : null;
    var u = /\(([^()]*\/[^()]{1,4}|Pa|m³)\)/.exec(f.label);
    return { label: x[2] || f.label.replace(/\s*\([^()]*\).*$/, ''), unite: u ? u[1] : '', valeur: d[x[0]], reference: ref, n1: n1 && plein(d[n1]) ? d[n1] : undefined, pct: e ? e.pct : null, fort: !!(e && e.fort) };
  }).filter(Boolean);
}

var REL_COLONNES = [
  ['statut', '', function (x) { return ['', 'modifiee', 'remarque', 'ok'].indexOf(x.statut); }],
  ['batiment', 'Bâtiment', function (x) { return String(x.it.inst.data.batiment || '').toLowerCase(); }],
  ['nom', 'Installation', function (x) { return overviewRowTitle(x.it).toLowerCase(); }],
  ['type', 'Type', function (x) { return relTypeCourt(x.it.type).toLowerCase(); }],
  ['mesure', 'Mesure', null],
  ['reference', 'Référence', null],
  ['n1', 'N-1', function (x) { var e = relMesures(x.it)[0]; return e && e.pct !== null ? -Math.abs(e.pct) : 1e9; }],
  ['avis', 'Avis', function (x) { return x.it.status.text; }],
  ['points', 'À contrôler', function (x) { return -x.graves; }],
  ['observation', 'Observation du rapport', null]
];

function relTrier(k) {
  var r = relEtat();
  r.tri = r.tri && r.tri.k === k ? (r.tri.s === 1 ? { k: k, s: -1 } : null) : { k: k, s: 1 };
  render();
}

function relTableauHtml(vus, r) {
  var col = r.tri && REL_COLONNES.find(function (c) { return c[0] === r.tri.k; });
  // Colonnes sans rien à montrer dans cette liste (N-1 d'un premier contrôle) : retirées, la place va aux textes
  var avecN1 = vus.some(function (x) { return relMesures(x.it).some(function (e) { return e.n1 !== undefined; }); });
  var cols = REL_COLONNES.filter(function (c) { return c[0] !== 'n1' || avecN1; });
  var l = vus.map(function (x, i) { return { x: x, i: i, v: col ? col[2](x) : 0 }; });
  if (col) l.sort(function (a, b) {
    var c = typeof a.v === 'number' ? a.v - b.v : String(a.v).localeCompare(String(b.v), 'fr', { numeric: true });
    return (c * r.tri.s) || (a.i - b.i);
  });
  var h = '<div class="rel-table-cadre"><table class="rel-table"><thead><tr>' + cols.map(function (c) {
    var actif = r.tri && r.tri.k === c[0], nom = c[1] || 'État';
    return '<th class="rel-c-' + c[0] + '"' + (actif ? ' aria-sort="' + (r.tri.s === 1 ? 'ascending' : 'descending') + '"' : '') + '>' + (c[2] ? '<button type="button" onclick="relTrier(\'' + c[0] + '\');" title="Trier">' + nom + (actif ? (r.tri.s === 1 ? ' ▲' : ' ▼') : '') + '</button>' : nom) + '</th>';
  }).join('') + '</tr></thead><tbody>';
  l.forEach(function (o) {
    var x = o.x, it = x.it, d = it.inst.data, ms = d._nonControle ? [] : relMesures(it), ouvrir = 'relOuvrir(\'' + it.type.id + '\',' + it.idx + ');';
    var ligne = function (f) { return ms.map(function (e) { return '<div>' + f(e) + '</div>'; }).join(''); };
    var cle = (SYNTHESE_CONFIG[it.type.id] || {}).commentaire, f = cle && it.type.fields.find(function (y) { return y.key === cle; }), obs = String(d[cle] === undefined ? '' : d[cle]);
    var points = x.signaux.filter(function (s) { return s.g !== 'info'; });
    h += '<tr class="rel-t-' + (x.statut || 'vide') + '"><td>' + relMarqueHtml(x.statut) + '</td><td>' + escapeHtml(d.batiment || '—') + '</td>' +
      '<td><button type="button" class="rel-nom" onclick="' + ouvrir + '">' + escapeHtml(overviewRowTitle(it)) + '</button></td><td class="rel-gris">' + escapeHtml(relTypeCourt(it.type)) + '</td>' +
      '<td class="rel-num">' + ligne(function (e) { return (ms.length > 1 ? '<span class="rel-gris">' + escapeHtml(e.label) + '</span> ' : '') + '<b>' + escapeHtml(relTexte(null, e.valeur)) + '</b> <small>' + escapeHtml(e.unite) + '</small>'; }) + '</td>' +
      '<td class="rel-num">' + ligne(function (e) { return e.reference === undefined ? '—' : escapeHtml(relTexte(null, e.reference)); }) + '</td>' +
      (!avecN1 ? '' : '<td class="rel-num">' + ligne(function (e) { return e.n1 === undefined ? '—' : escapeHtml(relTexte(null, e.n1)) + (e.pct === null ? '' : ' <span class="' + (e.fort ? 'rel-fort' : 'rel-gris') + '">' + formatEcartPct(e.pct) + '</span>'); }) + '</td>') +
      '<td><span class="status-badge ' + it.status.cls + '">' + escapeHtml(it.status.text.replace(/^Terminé · /, '')) + '</span></td>' +
      '<td>' + (points.length ? '<ul class="rel-points">' + points.slice(0, 3).map(function (s) { return '<li>' + escapeHtml((s.label ? s.label + ' : ' : '') + s.texte) + '</li>'; }).join('') + (points.length > 3 ? '<li>et ' + (points.length - 3) + ' autres</li>' : '') + '</ul>' : '') + '</td>' +
      '<td class="rel-obs">' + (f && f.type === 'textarea' ? '<textarea rows="2" spellcheck="true" lang="fr" aria-label="Observation, ' + escapeHtml(overviewRowTitle(it)) + '" onchange="relObservation(\'' + it.type.id + '\',' + it.idx + ',\'' + cle + '\',this.value);">' + escapeHtml(obs) + '</textarea>' : escapeHtml(obs || '—')) + '</td></tr>';
  });
  return h + '</tbody></table></div><div class="rel-table-pied"><button type="button" class="btn btn-gray btn-small" onclick="exportSyntheseExcel();">' + ICONS.download + ' Exporter la synthèse (Excel)</button></div>';
}

function relObservation(typeId, idx, key, v) {
  var m = getCurrentMission(), inst = m && m.installations[typeId] && m.installations[typeId][idx];
  if (inst && typeof jrnVoir === 'function') jrnVoir(inst);
  rtModifier(typeId, idx, key, v); // pas de nouvel affichage : la case suivante garde le curseur
}

console.log('✓ Poste de relecture chargé');
