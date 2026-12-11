// controle-annuel.js - Points du contrôle annuel absents des fiches (étude de la réglementation du 2026-12-11)
//
// Arrêté du 8 octobre 1987 et Code du travail, lus le 2026-12-11 (code.travail.gouv.fr ; articles 2 à 5 de
// l'arrêté, version OPPBTP mise à jour en 2023). Ce que le contrôle annuel exige et que les fiches du Rapso
// ne demandaient pas :
//  A1 - R4222-13 : « Un dispositif d'avertissement automatique signale toute défaillance des installations
//       de captage qui n'est pas directement décelable par les occupants des locaux » ; art. 4.1 : le dossier
//       décrit les « systèmes de surveillance mis en oeuvre ». → une case sur chaque installation de captage.
//  A2 - Art. 4.2 a (au minimum tous les ans, pollution spécifique) : « contrôle des pressions statiques ou des
//       vitesses aux points caractéristiques de l'installation, notamment au niveau des systèmes de captage » ;
//       art. 3.2 (pollution non spécifique), lorsque le dossier de valeurs de référence est constitué. Les
//       vitesses sont déjà mesurées ; la pression statique était relevée sans être comparée à sa référence.
//       → pression statique de référence (dossier) et écart, affichés quand la pression est mesurée.
//       Aucun seuil d'avis : l'arrêté ne fixe pas de tolérance, l'écart est un constat.
//  A3 - Art. 3.2 : examen « de la présence et de la conformité des filtres de rechange par rapport à la
//       fourniture initiale (caractéristique, classe d'efficacité), de leurs dimensions, de leur perte de
//       charge » ; art. 3.1 : le dossier donne la « perte de charge initiale et maximale admise ».
//  A4 - Art. 3.2 : « examen de l'état des systèmes de traitement de l'air (humidificateur, batterie
//       d'échangeurs) » : la CTA avait les batteries, pas l'humidificateur.
//  A5 - Art. 2 b : le dossier de maintenance (dates et résultats des contrôles, entretiens, nettoyages,
//       réglages) ; art. 2 a : dossier de valeurs de référence établi au plus tard un mois après la première
//       mise en service. → ligne ajoutée aux documents (js/state.js, js/missions.js, js/export-pdf.js).
//  B7 - R4222-4 : en ventilation naturelle permanente, les locaux « comportent des ouvrants donnant directement
//       sur l'extérieur et leurs dispositifs de commande sont accessibles aux occupants ».
//  B8 - R4222-8 : « L'air envoyé après recyclage dans les locaux à pollution non spécifique est filtré. [...] En cas
//       de panne du système d'épuration ou de filtration, le recyclage est arrêté. » → CTA en air neuf / air recyclé.
//  (B6, R4222-7, locaux de circulation et occupés de façon épisodique : déjà couvert par le type de local
//   « Local occupé occasionnellement », avis « Sans objet ».)
//  B9 - R4222-21 : consigne soumise au médecin du travail et au CSE → ligne de la notice (js/state.js).
// Toutes ces cases sont facultatives (elles ne bloquent pas la fiche) et n'entrent pas dans l'avis calculé
// du Rapso ; elles figurent dans le rapport (4.7).

var CA_TYPES_CAPTAGE = ['bras_aspiration', 'hottes', 'installations_diverses', 'cabines_peinture', 'menuiserie', 'menuiserie_bis',
  'box_peinture', 'torches_aspirantes', 'fluide_coupe', 'poste_solvant', 'decapage', 'gaz_echappement', 'tts'];
var CA_ALARME_OPTIONS = ['Présent et vérifié', 'Présent, non vérifié', 'Absent', 'Sans objet (panne visible ou audible)'];
var CA_FILTRES_RECHANGE = ['Présents et conformes', 'Présents, non conformes', 'Absents', 'Non vérifié'];
var CA_HUMIDIFICATEUR = ['Absent', 'Bon état', 'A nettoyer', 'A réparer', 'Non observé'];
var CA_COMMANDE_OUVRANTS = ['Oui', 'Non'];
var CA_RECYCLAGE_CTA = ['Filtré, recyclage arrêté en cas de panne', 'Filtré, pas d’arrêt en cas de panne', 'Non filtré', 'Non vérifié'];
var CA_ANCRES_CONSTAT = ['test_fumigene', 'etat_conduits', 'etat_visuel', 'etat_visuel_reseau', 'etat_filtres', 'observation_visuel', 'etat_depoussiereur', 'etat_filtre'];

function caNote(t) { return function () { return t; }; }

// Écart en % de |mesuré| à |référence| (pressions souvent négatives : on compare les valeurs absolues)
function caEcart(mes, refStr) {
  var r = String(refStr === undefined ? '' : refStr).trim(), m = num(mes), ref = num(r);
  if (r === '' || r === '/' || isNaN(m) || isNaN(ref) || ref === 0) return null;
  return Math.round((Math.abs(m) - Math.abs(ref)) / Math.abs(ref) * 100);
}
function caEcartTexte(e) { return e === null ? '' : (e > 0 ? '+' : e < 0 ? '−' : '') + Math.abs(e) + ' %'; }

// Perte de charge comparée à la maximale admise
function caPdcConstat(pdc, max) {
  var p = num(pdc), x = num(max);
  if (isNaN(p) || isNaN(x) || x <= 0) return '';
  return p > x ? 'Perte de charge maximale admise dépassée (' + Math.round(p / x * 100) + ' %) : filtre à remplacer'
    : Math.round(p / x * 100) + ' % de la perte de charge maximale admise';
}

// Insère des clés dans les étapes, après une clé donnée (ou en fin de la dernière étape)
function caInsererApres(typeId, apres, cles) {
  var steps = (typeof WIZARD_STEPS !== 'undefined' && WIZARD_STEPS[typeId]) || [];
  for (var i = 0; i < steps.length; i++) {
    var j = steps[i].fields.indexOf(apres);
    if (j !== -1) { Array.prototype.splice.apply(steps[i].fields, [j + 1, 0].concat(cles)); return true; }
  }
  if (steps.length) { steps[steps.length - 1].fields = steps[steps.length - 1].fields.concat(cles); return true; }
  return false;
}
function caAjouterChamps(t, apresKey, champs) {
  var idx = t.fields.findIndex(function (f) { return f.key === apresKey; });
  Array.prototype.splice.apply(t.fields, [idx === -1 ? t.fields.length : idx + 1, 0].concat(champs));
}
function caRegle(typeId, regle) { if (!CALC_RULES[typeId]) CALC_RULES[typeId] = []; CALC_RULES[typeId].push(regle); }

(function caInstaller() {
  if (typeof INSTALLATION_TYPES === 'undefined' || typeof CALC_RULES === 'undefined') return;
  var type = function (id) { return INSTALLATION_TYPES.filter(function (t) { return t.id === id; })[0]; };

  // A1 - avertissement de défaillance des captages
  CA_TYPES_CAPTAGE.forEach(function (id) {
    var t = type(id);
    if (!t || t.fields.some(function (f) { return f.key === 'alarme_defaillance'; })) return;
    var steps = (typeof WIZARD_STEPS !== 'undefined' && WIZARD_STEPS[id]) || [];
    var tous = [].concat.apply([], steps.map(function (s) { return s.fields; }));
    var ancre = CA_ANCRES_CONSTAT.filter(function (k) { return tous.indexOf(k) !== -1; }).pop();
    caAjouterChamps(t, ancre || null, [{ key: 'alarme_defaillance', label: 'Avertissement automatique de défaillance du captage (R4222-13)', type: 'select',
      options: CA_ALARME_OPTIONS, optional: true,
      note: caNote('Obligatoire quand une panne du captage ne se voit pas ou ne s’entend pas directement au poste (R4222-13). « Sans objet » si la panne est décelable par les occupants.') }]);
    caInsererApres(id, ancre || '', ['alarme_defaillance']);
  });

  // A2 - pression statique de référence et écart, partout où la pression statique est mesurée
  INSTALLATION_TYPES.forEach(function (t) {
    t.fields.filter(function (f) { return f.type === 'number' && /pression_statique$/.test(f.key); }).forEach(function (f) {
      var refKey = f.key + '_reference', ecKey = f.key + '_ecart';
      if (t.fields.some(function (x) { return x.key === refKey; })) return;
      var vu = { anyFilled: [f.key] }, si = f.showIf ? { and: [f.showIf, vu] } : vu;
      caAjouterChamps(t, f.key, [
        { key: refKey, label: 'Pression statique de référence (Pa, « / » si aucune)', type: 'text', optional: true, showIf: si,
          note: caNote('Valeur du dossier de valeurs de référence (arrêté du 8 octobre 1987, art. 3 et 4).') },
        { key: ecKey, label: 'Écart à la pression statique de référence', type: 'computed', showIf: si }
      ]);
      caInsererApres(t.id, f.key, [refKey, ecKey]);
      caRegle(t.id, { target: ecKey, fn: function (d) {
        var e = caEcart(d[f.key], d[refKey]);
        if (e === null) return d[ecKey] !== undefined ? '' : NaN; // n'écrit rien sur une fiche vierge
        return caEcartTexte(e);
      } });
    });
  });

  // A3 et A4 - CTA : filtres de rechange, pertes de charge maximales, humidificateur
  var cta = type('cta');
  if (cta && !cta.fields.some(function (f) { return f.key === 'humidificateur'; })) {
    var siFiltration = { key: 'afficher_filtration', equals: 'Oui' };
    ['filt_pre', 'filt_filtre'].forEach(function (p) {
      var lib = p === 'filt_pre' ? 'Pré-filtre' : 'Filtre', pdc = p + '_perte_charge', max = p + '_perte_charge_max', cst = p + '_perte_charge_constat';
      var si = { and: [siFiltration, { anyFilled: [pdc] }] };
      caAjouterChamps(cta, pdc, [
        { key: max, label: lib + ' — Perte de charge maximale admise (Pa)', type: 'number', optional: true, showIf: si,
          note: caNote('Valeur du dossier de valeurs de référence ou du fabricant (arrêté du 8 octobre 1987, art. 3.1).') },
        { key: cst, label: lib + ' — Perte de charge mesurée / maximale admise', type: 'computed', showIf: si }
      ]);
      caInsererApres('cta', pdc, [max, cst]);
      caRegle('cta', { target: cst, fn: function (d) { var c = caPdcConstat(d[pdc], d[max]); return c || (d[cst] !== undefined ? '' : NaN); } });
    });
    caAjouterChamps(cta, 'filt_absolu_classe', [{ key: 'filtres_rechange', label: 'Filtres de rechange (présence, conformité à la fourniture initiale)', type: 'select',
      options: CA_FILTRES_RECHANGE, optional: true, showIf: siFiltration,
      note: caNote('Classe d’efficacité, dimensions et perte de charge identiques aux filtres d’origine (arrêté du 8 octobre 1987, art. 3.2).') }]);
    caInsererApres('cta', 'filt_absolu_etat', ['#Filtres de rechange', 'filtres_rechange']);
    caAjouterChamps(cta, 'batterie_chaude', [{ key: 'humidificateur', label: 'Humidificateur', type: 'select', options: CA_HUMIDIFICATEUR, optional: true,
      note: caNote('Examen de l’état des systèmes de traitement de l’air (arrêté du 8 octobre 1987, art. 3.2).') }]);
    caInsererApres('cta', 'batterie_chaude', ['humidificateur']);
  }
})();

// B7 - commande des ouvrants (bureaux, ERP) en ventilation naturelle par ouvrants
(function caInstallerB7B8() {
  if (typeof INSTALLATION_TYPES === 'undefined') return;
  var type = function (id) { return INSTALLATION_TYPES.filter(function (t) { return t.id === id; })[0]; };
  ['bureaux', 'erp'].forEach(function (id) {
    var t = type(id);
    if (!t || t.fields.some(function (f) { return f.key === 'commande_ouvrants'; })) return;
    caAjouterChamps(t, 'type_ventilation', [{ key: 'commande_ouvrants', label: 'Commande des ouvrants accessible aux occupants (R4222-4)', type: 'select',
      options: CA_COMMANDE_OUVRANTS, optional: true, showIf: { key: 'type_ventilation', equals: 'Nat avec ouvrants' },
      note: caNote('En ventilation naturelle, les ouvrants donnent directement sur l’extérieur et leur commande est accessible aux occupants (R4222-4).') }]);
    caInsererApres(id, 'type_ventilation', ['commande_ouvrants']);
  });
  // B8 - CTA qui recycle
  var cta = type('cta');
  if (cta && !cta.fields.some(function (f) { return f.key === 'recyclage_filtration'; })) {
    caAjouterChamps(cta, 'mode_fonctionnement', [{ key: 'recyclage_filtration', label: 'Air recyclé filtré et recyclage arrêté en cas de panne de filtration (R4222-8)', type: 'select',
      options: CA_RECYCLAGE_CTA, optional: true, showIf: { key: 'mode_fonctionnement', equals: 'AIR NEUF / AIR RECYCLE' },
      note: caNote('R4222-8 : l’air recyclé vers des locaux à pollution non spécifique est filtré ; en cas de panne de la filtration, le recyclage est arrêté. L’air recyclé ne compte pas dans l’air neuf.') }]);
    caInsererApres('cta', 'mode_fonctionnement', ['recyclage_filtration']);
  }
})();

// Visite suivante : les valeurs de référence reprises (pression statique, perte de charge maximale) ;
// la mesure et le constat repartent vides.
var CA_CLES_REPRISE = /(pression_statique_reference|perte_charge_max)$/;
if (typeof buildInstallationDataFromPrevious === 'function') {
  var _caDepuisPrecedente = buildInstallationDataFromPrevious;
  buildInstallationDataFromPrevious = function (typeId, src) {
    var d = _caDepuisPrecedente(typeId, src);
    Object.keys(src || {}).forEach(function (k) { if (CA_CLES_REPRISE.test(k) && String(src[k]).trim() !== '') d[k] = src[k]; });
    return d;
  };
}

// ————————————————————————————————————————————
// Rapport : « 4.7 Contrôle annuel : points complémentaires »
// ————————————————————————————————————————————

function caPointsInstallation(it) {
  var d = it.inst.data || {}, t = it.type, out = [];
  if (d.alarme_defaillance) out.push(['Avertissement de défaillance (R4222-13)', d.alarme_defaillance]);
  if (d.commande_ouvrants && d.type_ventilation === 'Nat avec ouvrants') out.push(['Commande des ouvrants accessible (R4222-4)', d.commande_ouvrants]);
  if (d.recyclage_filtration && d.mode_fonctionnement === 'AIR NEUF / AIR RECYCLE') out.push(['Air recyclé (R4222-8)', d.recyclage_filtration]);
  // seulement quand la pression est mesurée ET comparée à une référence (sinon rien à constater)
  t.fields.filter(function (f) { return f.type === 'number' && /pression_statique$/.test(f.key) && caEcart(d[f.key], d[f.key + '_reference']) !== null; }).forEach(function (f) {
    var ref = String(d[f.key + '_reference'] || '').trim(), e = caEcart(d[f.key], ref);
    var res = /^(neuf|souf|rep)_/.test(f.key) ? { neuf: 'air neuf', souf: 'air soufflé', rep: 'air repris' }[f.key.split('_')[0]] : (/^captage(\d+)_/.test(f.key) ? 'captage ' + f.key.match(/^captage(\d+)_/)[1] : '');
    out.push(['Pression statique' + (res ? ' (' + res + ')' : ''), d[f.key] + ' Pa pour ' + ref + ' Pa de référence (écart ' + caEcartTexte(e) + ')']);
  });
  [['filt_pre', 'Pré-filtre'], ['filt_filtre', 'Filtre']].forEach(function (p) {
    var c = caPdcConstat(d[p[0] + '_perte_charge'], d[p[0] + '_perte_charge_max']);
    if (c) out.push([p[1] + ' — perte de charge', d[p[0] + '_perte_charge'] + ' Pa pour ' + d[p[0] + '_perte_charge_max'] + ' Pa admis : ' + c.charAt(0).toLowerCase() + c.slice(1)]);
  });
  if (d.filtres_rechange) out.push(['Filtres de rechange', d.filtres_rechange]);
  if (d.humidificateur) out.push(['Humidificateur', d.humidificateur]);
  return out;
}

function pdfBuildControleAnnuel(m, numero) {
  var lignes = [];
  overviewOrderedItems(m).forEach(function (it) {
    if (it.inst.data && it.inst.data._nonControle) return;
    caPointsInstallation(it).forEach(function (p, i) { lignes.push({ it: it, p: p, premier: i === 0 }); });
  });
  if (!lignes.length) return [];
  var s = { fontSize: 8 }, b = { fontSize: 8, bold: true, fillColor: '#DDEBF7' };
  var body = [[Object.assign({ text: 'Installation' }, b), Object.assign({ text: 'Point contrôlé' }, b), Object.assign({ text: 'Constat' }, b)]];
  lignes.forEach(function (l) {
    body.push([Object.assign({ text: l.premier ? l.it.type.label.replace(/\s*\(.*\)\s*$/, '') + ' — ' + overviewRowTitle(l.it) + (l.it.inst.data.batiment ? ' (' + l.it.inst.data.batiment + ')' : '') : '' }, s),
      Object.assign({ text: l.p[0] }, s), Object.assign({ text: l.p[1] }, s)]);
  });
  return [
    { text: numero + ' CONTRÔLE ANNUEL : POINTS COMPLÉMENTAIRES', bold: true, color: '#00B0F0', fontSize: 12, margin: [0, 30, 0, 6], pageBreak: 'before', pageOrientation: 'portrait' },
    { text: 'Points prévus par le contrôle périodique (arrêté du 8 octobre 1987, art. 3 et 4 : pressions statiques aux points caractéristiques, filtres de rechange, systèmes de traitement de l’air) et par le Code du travail (R4222-4 commande des ouvrants, R4222-8 air recyclé, R4222-13 avertissement automatique de défaillance des captages). Constats présentés à part de l’avis de chaque installation ; l’écart de pression statique n’est assorti d’aucun seuil réglementaire.', fontSize: 8.5, italics: true, margin: [0, 0, 0, 10] },
    { table: { headerRows: 1, widths: [150, 140, '*'], body: body }, layout: 'lightHorizontalLines' }
  ];
}

console.log('✓ Contrôle annuel (points complémentaires) chargé');
