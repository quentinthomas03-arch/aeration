// subjectivite.js - Réduire l'écart d'appréciation entre contrôleurs (demande de Quentin, 2026-12-11 :
// « l'aération c'est possiblement subjectif en fonction du contrôleur, je voudrais réduire cette subjectivité »)
//
// Trois leviers, sans saisie de plus dans le cas courant :
//  1. CTA, seul avis encore choisi à la main : l'appli affiche le critère calculé avec la règle de toutes les
//     autres fiches (débit mesuré ≥ 80 % de la référence, POURCENTAGE_REF). Le choix reste au technicien ; s'il
//     retient un autre avis, il en donne le motif, cité au rapport à côté de l'avis. Sans aucune référence, pas de
//     motif (décision du 2026-12-11).
//  2. Définition de chaque choix qualitatif (état, test fumigène, filtres…) pour que deux techniciens classent
//     un même constat de la même façon. Sans source extérieure : proposées, à valider par la DT.
//  3. Les cas tranchés de la FAQ (js/faq.js) affichés sous la question qu'ils concernent, au lieu d'être rangés
//     dans un menu.
// (Le 4e levier, des phrases identiques pour un même constat, existe déjà : « Rédiger le constat », js/constat.js.)

// ————————————————————————————————————————————
// 1. CTA : critère calculé et motif d'un avis différent
// ————————————————————————————————————————————

var CTA_RESEAUX_CRITERE = [['neuf', 'air neuf'], ['souf', 'air soufflé'], ['rep', 'air repris']];

// null tant qu'aucun débit n'est mesuré ; sinon { avis, detail }
function ctaCritere(d) {
  var lignes = [], sansRef = [], mesure = false, ko = false, ok = false;
  CTA_RESEAUX_CRITERE.forEach(function (r) {
    if (r[0] === 'rep' && d.rep_active !== 'Oui') return;
    var m = num(d[r[0] + '_debit']);
    if (isNaN(m)) return;
    mesure = true;
    var refStr = String(d[r[0] + '_reference'] === undefined ? '' : d[r[0] + '_reference']).trim(), ref = num(refStr);
    if (refStr === '' || refStr === '/' || isNaN(ref) || ref <= 0) { sansRef.push(r[1]); return; }
    var pct = Math.round(m / ref * 100);
    if (m >= ref * POURCENTAGE_REF) ok = true; else ko = true;
    lignes.push(r[1] + ' ' + pct + ' %');
  });
  if (!mesure) return null;
  var avis = ko ? 'Non Satisfaisant' : ok ? 'Satisfaisant' : 'Impossible de se prononcer';
  var detail = lignes.length ? lignes.join(', ') + ' de la référence' : '';
  if (sansRef.length) detail += (detail ? ' ; ' : '') + sansRef.join(', ') + ' sans référence';
  return { avis: avis, detail: detail };
}

function ctaCritereTexte(c) { return c ? c.avis + (c.detail ? ' (' + c.detail + ')' : '') : ''; }

(function sjInstallerCta() {
  if (typeof INSTALLATION_TYPES === 'undefined' || typeof CALC_RULES === 'undefined') return;
  var cta = INSTALLATION_TYPES.filter(function (t) { return t.id === 'cta'; })[0];
  if (!cta || cta.fields.some(function (f) { return f.key === 'avis_critere'; })) return;
  var i = cta.fields.findIndex(function (f) { return f.key === 'avis'; });
  cta.fields.splice(i, 0, { key: 'avis_critere', label: 'Critère calculé : débits ≥ 80 % de la référence (indication)', type: 'computed', raison: 'Débits de la CTA' });
  cta.fields.splice(i + 2, 0, { key: 'avis_motif', label: 'Motif de l’avis retenu (différent du critère calculé)', type: 'text',
    showIf: { key: '_avis_ecart', equals: 'Oui' },
    note: function (d) { return 'Critère calculé : ' + ctaCritereTexte(ctaCritere(d)) + '. Le motif est cité au rapport à côté de l’avis.'; } });
  var steps = (typeof WIZARD_STEPS !== 'undefined' && WIZARD_STEPS.cta) || [];
  steps.forEach(function (s) {
    var j = s.fields.indexOf('avis');
    if (j !== -1) { s.fields.splice(j, 1, 'avis_critere', 'avis', 'avis_motif'); }
  });
  CALC_RULES.cta = (CALC_RULES.cta || []).concat([
    { target: 'avis_critere', fn: function (d) { var c = ctaCritere(d); return c ? ctaCritereTexte(c) : (d.avis_critere !== undefined ? '' : NaN); } },
    { target: '_avis_ecart', fn: function (d) {
      var c = ctaCritere(d);
      // Sans aucune référence (critère « Impossible de se prononcer »), pas de motif demandé : décision de
      // Quentin le 2026-12-11 (10 CTA réelles sur 14 sans toutes leurs références).
      var compare = c && c.avis !== 'Impossible de se prononcer';
      return compare && d.avis && d.avis !== c.avis ? 'Oui' : (d._avis_ecart !== undefined ? '' : NaN);
    } }
  ]);
})();

// Texte ajouté au commentaire de la synthèse du rapport
function sjMotifRapport(data) {
  if (!data || data._avis_ecart !== 'Oui' || !String(data.avis_motif || '').trim()) return '';
  return 'Avis retenu différent du critère calculé (' + ctaCritereTexte(ctaCritere(data)) + ') : ' + String(data.avis_motif).trim();
}

// ————————————————————————————————————————————
// 2. Définitions des choix qualitatifs
// ————————————————————————————————————————————
// Clés « type.champ » ou « champ » (tous types). Aucune n'a de source extérieure qui la fixe mot à mot :
// propositions tirées de la pratique, à valider par la DT. Une définition sourcée porte son texte (src).

var SJ_RESEAU = {
  'En bon état': 'Aucun dépôt visible dans le réseau ni sur les bouches, aucun percement ni raccord défait.',
  'Le réseau est encrassé': 'Dépôts visibles à l’intérieur du réseau ou sur les bouches, qui réduisent la section de passage.',
  'Les tuyaux sont troués': 'Percement, déchirure ou raccord défait qui laisse entrer de l’air ailleurs qu’au captage.'
};
var SJ_FUMIGENE_TEXTE = {
  'Toute la fumée a été aspirée': 'Fumée émise au point de captage entièrement entraînée vers la bouche, sans échappée.',
  'On observe des irrégularités lors de l\'aspiration des fumées': 'Fumée entraînée vers la bouche mais avec des tourbillons ou un flux instable.',
  'On observe des irrégularités lors de l’aspiration des fumées': 'Fumée entraînée vers la bouche mais avec des tourbillons ou un flux instable.',
  'On constate un phénomène de rétrodiffusion des fumées': 'Une partie de la fumée ressort du captage ou s’échappe vers l’opérateur.',
  'Aucune aspiration': 'La fumée n’est pas entraînée vers la bouche.',
  'Non réalisé': 'Test non fait : dire pourquoi dans les observations.'
};
var SJ_DEFINITIONS = {
  'bras_aspiration.test_fumigene': {
    'Bon': 'Toute la fumée émise à 20 cm est aspirée, sans échappée.',
    'Moyen': 'Fumée aspirée mais avec des tourbillons ou un flux instable.',
    'Insuffisant': 'Une partie de la fumée s’échappe et n’est pas aspirée.',
    'Insatisfaisant': 'La fumée n’est pas entraînée vers la bouche.',
    'Non réalisé': 'Test non fait : dire pourquoi dans les observations.'
  },
  'test_fumigene': SJ_FUMIGENE_TEXTE,
  'direction_flux': SJ_FUMIGENE_TEXTE,
  'etat_visuel_reseau': SJ_RESEAU,
  'bras_aspiration.etat_visuel': SJ_RESEAU,
  'bras_aspiration.etat_conduits': SJ_RESEAU,
  'cta.etat_general': {
    'Bon état général': 'Caisson propre, étanche, portes et panneaux en place.',
    'Traces de corrosion': 'Corrosion de surface, sans perte d’étanchéité ni élément percé.',
    'Les portes de la CTA sont déformées (difficultés de fermeture)': 'Les portes ferment mal ou plus du tout : fuites d’air possibles.',
    'A réparer': 'Défaut qui altère l’étanchéité ou le fonctionnement : corrosion perforante, panneau manquant, élément cassé.',
    'CTA non ouverte': 'Caisson non ouvert (accès impossible, refus du client) : dire pourquoi dans les observations.'
  },
  'cta.prise_air_neuf': {
    'Satisfaisant': 'Grille dégagée, en bon état.',
    'A nettoyer': 'Grille ou pare-pluie obstrué en partie (feuilles, dépôts, nids).',
    'A réparer': 'Grille cassée, déformée ou absente.',
    'Non observée': 'Prise d’air neuf inaccessible ou non trouvée.'
  },
  'batterie_froide': {
    'Satisfaisant': 'Ailettes propres et droites, pas de fuite, bac de condensats propre.',
    'Corrosion': 'Corrosion visible sur les ailettes ou les collecteurs, sans fuite.',
    'Fuite de fluide': 'Trace de fluide ou de givre anormal sur la batterie ou ses raccords.',
    'A réparer': 'Ailettes écrasées sur une partie notable, élément percé ou désolidarisé.',
    'Non Observée': 'Batterie non visible sans démontage.'
  },
  'cta.ventilateur_courroie': {
    'Courroie distendue': 'La courroie fléchit nettement à la pression du doigt ou patine.',
    'Courroie à remplacer': 'Courroie craquelée, effilochée ou lustrée.',
    'Courroie rompue': 'Courroie cassée ou absente.'
  },
  'filt_etat': {
    'Bon Etat': 'Média propre ou peu chargé, en place, sans déchirure ni contournement.',
    'A remplacer': 'Média chargé sur toute la surface, déchiré, déformé ou mal monté ; ou perte de charge au-delà de la maximale admise.',
    'Non observé': 'Étage de filtration non accessible.'
  },
  'cabines_peinture.etat_filtres': {
    'Neuf': 'Filtres changés récemment, média propre.',
    'En bon état': 'Média chargé en partie, sans colmatage ni déchirure.',
    'Encrassé': 'Média chargé sur toute la surface (colmatage).',
    'Détérioré': 'Média déchiré, affaissé ou mal monté.',
    'Non observé': 'Filtres non accessibles.'
  },
  'cabines_peinture.etat_visuel_cabine': {
    'Cabine encombrée': 'Objets stockés qui gênent le flux d’air entre l’opérateur et l’aspiration.',
    'Cabine encrassée': 'Dépôts de peinture sur les parois, grilles ou plénums.'
  },
  'etat_epurateur': {
    'Bon état': 'Épurateur propre, étanche, indicateurs de colmatage dans la zone normale.',
    'Colmaté / encrassé': 'Média chargé ou indicateur de colmatage au-delà du repère.',
    'Fuite ou défaut constaté': 'Fuite visible, rejet de poussières, élément cassé ou mal monté.'
  },
  'sanitaires.etat_bouches': {
    'En bon état': 'Bouche propre, en place, non obstruée.',
    'A nettoyer': 'Poussière ou dépôts sur la bouche qui réduisent le passage.',
    'A réparer': 'Bouche cassée, décrochée ou réglage bloqué.'
  }
};
SJ_DEFINITIONS['batterie_chaude'] = SJ_DEFINITIONS['batterie_froide'];
SJ_DEFINITIONS['decapage.etat_depoussiereur'] = SJ_DEFINITIONS['etat_epurateur'];

function sjDefinitions(typeId, key) {
  var cle = /^filt_(pre|filtre|absolu)_etat$/.test(key) ? 'filt_etat' : key;
  return SJ_DEFINITIONS[typeId + '.' + key] || SJ_DEFINITIONS[typeId + '.' + cle] || SJ_DEFINITIONS[cle] || null;
}

function sjDefinitionsHtml(typeId, f, inst) {
  if (f.type !== 'select' && f.type !== 'toggle' && f.type !== 'checkbox-group') return '';
  var defs = sjDefinitions(typeId, f.key);
  if (!defs) return '';
  var opts = (f.options || []).filter(function (o) { return defs[o]; });
  if (!opts.length) return '';
  var v = inst.data[f.key], choisi = function (o) { return Array.isArray(v) ? v.indexOf(o) !== -1 : o === v; };
  return '<details class="aide-choix"><summary>Que veut dire chaque choix ?</summary><ul>' + opts.map(function (o) {
    return '<li' + (choisi(o) ? ' class="aide-choix-actif"' : '') + '><b>' + escapeHtml(o) + '</b> : ' + escapeHtml(defs[o]) + '</li>';
  }).join('') + '</ul><p class="aide-choix-statut">Définitions proposées pour que chaque contrôleur classe pareil, sans source extérieure : à valider par la DT.</p></details>';
}

// ————————————————————————————————————————————
// 3. Cas tranchés de la FAQ sous la question qu'ils concernent
// ————————————————————————————————————————————
// Champ (tous types, ou « type.champ ») → fiches ; '@avis' = sous l'avis ou la conclusion de la fiche.
var SJ_FAQ_CHAMPS = {
  'alarme_defaillance': ['alarme-captage'],
  'commande_ouvrants': ['ouvrants-accessibles'],
  'recyclage_filtration': ['air-recycle-pas-air-neuf'],
  'filtres_rechange': ['filtres-rechange'],
  'pression_statique_reference': ['pression-statique-suivi'],
  'bureaux.type_local': ['circulation-episodique', 'bureau-climatise'],
  'erp.type_local': ['circulation-episodique'],
  'bureaux.type_ventilation': ['ventilation-naturelle', 'debit-volume'],
  'erp.type_ventilation': ['ventilation-naturelle'],
  'cta.mode_fonctionnement': ['air-repris-meme-local', 'air-recycle-pas-air-neuf'],
  'cta.afficher_filtration': ['filtre-air-neuf'],
  'cta.avis': ['quatre-vingts-pourcent', 'sans-reference'],
  'sorbonnes.@avis': ['sorbonne-04', 'sorbonne-degradation'],
  'bras_aspiration.vitesse_captage': ['soudage-vitesse', 'critere-inducteur'],
  'hottes.@avis': ['captage-recepteur', 'types-captage'],
  'installations_diverses.@avis': ['vitesses-captage', 'critere-inducteur'],
  'cabines_peinture.@avis': ['cabine-peinture-vitesse', 'cabine-peinture-recyclage'],
  'box_peinture.@avis': ['box-peinture'],
  'menuiserie.@avis': ['bois-transport'],
  'menuiserie_bis.@avis': ['bois-transport'],
  'recyclage.@avis': ['recyclage-cinquieme', 'recyclage-surveillance-non-testee', 'recyclage-toxiques'],
  'local_specifique.@avis': ['specifique-air-neuf', 'air-pollue-vers-bureaux'],
  'extracteur.@avis': ['quatre-vingts-pourcent', 'sans-reference'],
  'gaz_echappement.@avis': ['quatre-vingts-pourcent', 'sans-reference']
};

function sjFaqIds(typeId, f) {
  var ids = [], add = function (l) { (l || []).forEach(function (id) { if (ids.indexOf(id) === -1) ids.push(id); }); };
  add(SJ_FAQ_CHAMPS[typeId + '.' + f.key]);
  add(SJ_FAQ_CHAMPS[f.key]);
  if (/pression_statique_reference$/.test(f.key)) add(SJ_FAQ_CHAMPS.pression_statique_reference);
  var t = typeof getInstallationType === 'function' ? getInstallationType(typeId) : null;
  if (t && typeof resolveAvisFieldKey === 'function' && resolveAvisFieldKey(t) === f.key) add(SJ_FAQ_CHAMPS[typeId + '.@avis']);
  return ids;
}

function sjFaqHtml(typeId, f) {
  if (typeof FAQ_CAS === 'undefined') return '';
  var cas = sjFaqIds(typeId, f).map(function (id) { return FAQ_CAS.filter(function (c) { return c.id === id; })[0]; }).filter(Boolean);
  return cas.map(function (c) {
    return '<details class="aide-choix aide-faq"><summary>Cas tranché : ' + escapeHtml(c.q) + '</summary>' +
      '<p><b>' + escapeHtml(c.r) + '</b></p>' + (c.pourquoi ? '<p>' + escapeHtml(c.pourquoi) + '</p>' : '') +
      '<p class="aide-choix-statut">' + (typeof baSourceHtml === 'function' ? baSourceHtml(c.source || '') : escapeHtml(c.source || '')) + (typeof faqStatut === 'function' ? ' — ' + escapeHtml(faqStatut(c)) : '') + '</p></details>';
  }).join('');
}

// Branché sur le rendu de chaque question des fiches (js/wizard-engine.js)
if (typeof gwRenderField === 'function') {
  var _sjRenderField = gwRenderField;
  gwRenderField = function (typeId, f, inst) {
    var h = _sjRenderField(typeId, f, inst);
    if (!h) return h;
    return h + sjDefinitionsHtml(typeId, f, inst) + sjFaqHtml(typeId, f);
  };
}

console.log('✓ Subjectivité (critère CTA, définitions, cas tranchés) chargé');
