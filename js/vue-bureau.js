// vue-bureau.js - Vue PC et fin de mission (chantier navigation, 2026-12-10)
//
// En Aération, une fois le terrain validé il ne reste qu'à sortir le PDF : la fin de mission doit
// rester simple. Ce module ne crée aucun écran, il réunit ce qui existe :
//  - « Fin de mission » : ce qui reste avant le rapport (fiches à compléter, observations à rédiger,
//    points à revoir, doublons, noms de bâtiments, infos de mission), chaque ligne menant à l'endroit
//    où le régler, puis le rapport PDF et ce qui part au client (envoi, compte rendu signé).
//    Mêmes calculs que « Vérifier avant de partir » (computeVerification), rien de bloquant : le
//    rapport se sort toujours, comme aujourd'hui.
//  - Sur PC (fenêtre de 1100 px et plus) : la mission sur deux colonnes, la liste des installations
//    à gauche et « Fin de mission » collé à droite. Une fiche ouverte garde la liste à gauche
//    (vue divisée existante, js/fiche-plus.js).
//  - Sur tablette et téléphone : la carte « Fin de mission » apparaît sous l'en-tête de la mission
//    une fois toutes les installations commencées.

function vbPc() {
  return typeof window !== 'undefined' && window.innerWidth >= 1100;
}

function vbEtat(m) {
  // Mémorisé le temps d'un affichage (state._rendu, js/app.js) : la carte et sa visibilité le demandaient deux fois
  var cle = 'vb|' + (m && m.id);
  if (state._rendu && state._rendu[cle]) return state._rendu[cle];
  var e = vbEtatCalcul(m);
  if (state._rendu) state._rendu[cle] = e;
  return e;
}
function vbEtatCalcul(m) {
  var v = computeVerification(m);
  var e = { total: v.items.length, faites: 0, aCompleter: 0, avisIncomplets: 0, nonCommencees: 0, aRevoir: 0, observations: 0, doublons: 0, batiments: 0, mission: v.missionIssues.length };
  v.items.forEach(function (x) {
    if (x.it.status.state === 'done') e.faites++;
    if (x.notStarted) e.nonCommencees++;
    if (x.notStarted || x.missing.filter(function (f) { return !/^Photo/i.test(f.label); }).length) {
      e.aCompleter++;
      if (x.it.status.state === 'done') e.avisIncomplets++; // avis rendu, mais une case manque
    }
    if (x.ecarts.length || x.anomalies.length || x.aRevoir) e.aRevoir++;
  });
  if (typeof observationsARediger === 'function') e.observations = observationsARediger(m).length;
  if (typeof doublonsPossibles === 'function') e.doublons = doublonsPossibles(m).length;
  if (typeof batimentsSimilaires === 'function') e.batiments = batimentsSimilaires(m).length;
  // Le rapport porte « vérifié par » : une fiche modifiée depuis doit être relue
  e.modifiees = v.items.filter(function (x) { return relStatut(x.it.inst) === 'modifiee'; }).length;
  e.typesVides = vbTypesVides(m);
  e.reste = e.modifiees + e.aCompleter + e.observations + e.aRevoir + e.doublons + e.batiments + e.mission + e.typesVides.length;
  return e;
}

// Types cochés à la création de la mission sans aucune installation : un local entier oublié passait
// inaperçu (« 1 / 2 terminée », rapport sans alerte ; visite de démonstration du 2026-12-14). Le
// technicien crée la première installation ou décoche le type s'il n'existe pas sur le site.
function vbTypesVides(m) {
  var sel = (m && m.typesSelectionnes) || [];
  return INSTALLATION_TYPES.filter(function (t) {
    return sel.indexOf(t.id) !== -1 && !(((m.installations || {})[t.id]) || []).length;
  });
}
function vbTypeCourt(t) { return String(t.label).replace(/\s*\(.*\)\s*$/, ''); }
function vbTypesVidesLigne(vides) {
  var n = vides.length;
  return vbLigne("state.view='add-installation-picker';render();", n,
    vides.map(vbTypeCourt).join(', ') + (n > 1 ? ' : cochés, aucune installation' : ' : coché, aucune installation'), true);
}

function vbLigne(onclick, n, texte, grave) {
  return '<button type="button" class="vb-ligne' + (grave ? ' vb-grave' : '') + '" onclick="' + onclick + '"><span class="vb-n">' + n + '</span>' +
    '<span class="vb-texte">' + escapeHtml(texte) + '</span><span class="vb-fleche">›</span></button>';
}

// « (dont 2 non commencées, 4 avec un avis) » : explique l'écart avec l'anneau des fiches terminées
function vbDetailManque(e) {
  var d = [];
  if (e.nonCommencees) d.push(e.nonCommencees + (e.nonCommencees > 1 ? ' non commencées' : ' non commencée'));
  if (e.avisIncomplets) d.push(e.avisIncomplets + ' avec un avis déjà rendu');
  return d.length ? ' (dont ' + d.join(', ') + ')' : '';
}

var VB_VERIF = "state.view='verification-depart';render();";

function finMissionHtml(m, e) {
  e = e || vbEtat(m);
  var pluriel = function (n, s, p) { return n > 1 ? p : s; };
  var h = '<div class="card vb-fin">';
  var vides = e.typesVides || [];
  h += '<div class="vb-titre">' + (e.aCompleter || vides.length ? 'Fin de mission' : ICONS.check + ' Terrain terminé') + '</div>';
  h += '<div class="vb-avance"><div class="vb-jauge"><span style="width:' + (e.total ? Math.round(100 * (e.total - e.aCompleter) / e.total) : 0) + '%"></span></div>' +
    '<span>' + (e.total - e.aCompleter) + ' / ' + e.total + ' ' + pluriel(e.total - e.aCompleter, 'complète', 'complètes') + '</span></div>';
  var l = '';
  if (e.aCompleter) l += vbLigne('parcoursDemarrer();', e.aCompleter, pluriel(e.aCompleter, 'fiche à compléter', 'fiches à compléter') +
    vbDetailManque(e) + ' — à la suite', true);
  if (vides.length) l += vbTypesVidesLigne(vides);
  if (e.observations) l += vbLigne(VB_VERIF, e.observations, pluriel(e.observations, 'non satisfaisante sans observation', 'non satisfaisantes sans observation'), true);
  if (e.aRevoir) l += vbLigne(VB_VERIF, e.aRevoir, pluriel(e.aRevoir, 'installation à revoir (écart, anomalie, marque)', 'installations à revoir (écarts, anomalies, marques)'));
  if (e.doublons) l += vbLigne(VB_VERIF, e.doublons, pluriel(e.doublons, 'doublon possible', 'doublons possibles'));
  if (e.batiments) l += vbLigne(VB_VERIF, e.batiments, pluriel(e.batiments, 'nom de bâtiment à harmoniser', 'noms de bâtiments à harmoniser'));
  if (e.modifiees) l += vbLigne("state.view='relecture';relEtat().filtre='remarques';render();", e.modifiees, pluriel(e.modifiees, 'fiche modifiée depuis la relecture', 'fiches modifiées depuis la relecture'), true);
  if (e.mission) l += vbLigne(VB_VERIF, e.mission, pluriel(e.mission, 'point sur les infos de la mission', 'points sur les infos de la mission'));
  h += l ? '<div class="vb-lignes">' + l + '</div>' : '<div class="vb-ok">' + ICONS.check + ' Tout est complet : le rapport peut sortir.</div>';
  h += '<button type="button" class="btn btn-primary" onclick="exportRapportPdf();">' + ICONS.download + ' Rapport PDF</button>';
  if (vbPc()) h += '<button type="button" class="btn btn-gray" onclick="state.view=\'relecture\';render();">' + ICONS.check + ' Relire et valider</button>'; // js/poste-relecture.js
  h += '<div class="vb-sorties">' +
    '<button type="button" class="btn btn-gray btn-small" onclick="state.view=\'relire-textes\';render();">' + ICONS.edit + ' Relire les textes</button>' +
    '<button type="button" class="btn btn-gray btn-small" onclick="envoyerRapport();">' + ICONS.upload + ' Envoyer</button>' +
    '<button type="button" class="btn btn-gray btn-small" onclick="state.view=\'compte-rendu\';render();">' + ICONS.edit + ' Compte rendu signé</button></div>';
  return h + '</div>';
}

// Carte sous l'en-tête de la mission, sur tablette et téléphone : seulement quand tout est commencé
function finMissionCompacteHtml(m) {
  if (vbPc()) return '';
  var e = vbEtat(m);
  if (!e.total || e.nonCommencees) return '';
  return finMissionHtml(m, e);
}

// La carte est-elle à l'écran (PC : toujours ; ailleurs : tout est commencé) ?
function vbFinVisible(m) {
  if (vbPc()) return true;
  var e = vbEtat(m);
  return !!(e.total && !e.nonCommencees);
}

// Mission sur deux colonnes (PC) : h = écran de mission déjà rendu
function vbMissionPc(m, h) {
  // Aucune installation : pas de « Terrain terminé 0/0 » ni de rapport vide à côté (2026-12-10)
  if (!vbEtat(m).total) return h;
  return '<div class="vb-grille"><div class="vb-principal">' + h + '</div><aside class="vb-cote">' + finMissionHtml(m) + '</aside></div>';
}

// Fenêtre redimensionnée au bureau : la mission passe d'une à deux colonnes (ou l'inverse)
(function () {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  var avant = vbPc();
  window.addEventListener('resize', function () {
    var pc = vbPc();
    if (pc !== avant) { avant = pc; if (state.view === 'mission-detail') render(); }
  });
})();

console.log('✓ Vue bureau chargée');
