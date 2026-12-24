// calculations.js - Calculs automatiques
// Formules extraites du code VBA d'origine (Rapso Aération V29)

// Nombre tapé à la française, prêt pour parseFloat (audit du 2026-12-24) : « 1 200 » était lu 1, et une
// référence de 1 200 m³/h donnait « Satisfaisant » à 254 m³/h. Espaces de milliers (simples ou insécables)
// retirés, « 1.200,5 » lu 1200,5 ; « 12 34 », qui ne veut rien dire, n'est plus lu 12.
function nombreTexte(v) {
  if (v === undefined || v === null) return '';
  var s = String(v).trim().replace(/[\u00a0\u202f\u2009]/g, ' ');
  s = s.replace(/^[+-]?\d{1,3}(?: \d{3})+(?!\d)/, function (x) { return x.replace(/ /g, ''); });
  s = s.replace(/^[+-]?\d{1,3}(?:\.\d{3})+(?=,\d)/, function (x) { return x.replace(/\./g, ''); });
  if (/^[+-]?\d+(?:[.,]\d+)? +\d/.test(s)) return '';
  return s.replace(',', '.');
}

function num(v) {
  if (v === undefined || v === null || v === '') return NaN;
  return parseFloat(nombreTexte(v));
}

// Surface d'une section : circulaire = π×(D/100)²/4 ; rectangulaire = (c1/100)×(c2/100)
function surfaceSection(forme, d1cm, d2cm) {
  var a = num(d1cm);
  if (isNaN(a)) return NaN;
  if (forme === 'Rectangulaire') {
    var b = num(d2cm);
    if (isNaN(b)) return NaN;
    return (a / 100) * (b / 100);
  }
  // par défaut circulaire
  return (Math.PI * (a / 100) * (a / 100)) / 4;
}

// Débit (m³/h) = Surface (m²) × Vitesse (m/s) × 3600
function debitFromSV(s, v) {
  var S = num(s), V = num(v);
  if (isNaN(S) || isNaN(V)) return NaN;
  return S * V * 3600;
}

// Masse volumique dans les conditions réelles (kg/m³) — formule VBA
// ρ = 1,293 × (273 / (273 + T)) × ((101300 + P) / 101300)
function masseVolumique(temperature, pression) {
  var T = num(temperature), P = num(pression);
  if (isNaN(T) || isNaN(P)) return '';
  return 1.293 * (273 / (273 + T)) * ((101300 + P) / 101300);
}

// Débit d'un chargeur (locaux de charge) — formule VBA vérifiée sur données réelles :
// round(0,055 × (courant/2) × (tension × 0,4) × nb, 0) × 4
function chargerDebit(c) {
  if (!c) return '';
  var nb = num(c.nb), U = num(c.tension), I = num(c.courant);
  if (isNaN(nb) || isNaN(U) || isNaN(I)) return '';
  return Math.round(0.055 * (I / 2) * (U * 0.4) * nb) * 4;
}

// === HOTTES : logique fidèle au VBA (UserForm_HOTTE) ===

// Table INRS ED 695 : type de polluant -> vitesse de transport recommandée
// Valeurs vérifiées le 2026-09-18 contre le Tableau VI du guide pratique de ventilation n°0
// (ED 695, juillet 2022, p.19) — 3 valeurs étaient erronées (17,5→18 ; 22,5→23 deux fois), ce qui
// changeait le verdict Satisfaisant/Non Satisfaisant pour des vitesses mesurées dans ces intervalles.
var HOTTE_POLLUANTS = {
  'Gaz et vapeurs': 'pas de vitesse de transport minimum nécessaire',
  'Fumées': '7 à 10',
  'Poussières très fines et légères': '10 à 13',
  'Poussières sèches et poudres': '13 à 18',
  'Poussières industrielles moyennes': '18 à 20',
  'Poussières lourdes': '20 à 23',
  'Poussières lourdes ou humides': '> 23'
};
// Vitesse de transport affichée à côté de chaque type de polluant dans la liste (hottes, installations diverses)
INSTALLATION_TYPES.forEach(function (t) {
  t.fields.forEach(function (f) {
    if (f.key !== 'vt_type_polluant') return;
    f.optionHints = {};
    Object.keys(HOTTE_POLLUANTS).forEach(function (k) { f.optionHints[k] = /^[>\d]/.test(HOTTE_POLLUANTS[k]) ? HOTTE_POLLUANTS[k] + ' m/s' : 'pas de minimum'; });
  });
});

var POURCENTAGE_REF = 0.8; // Pourcentage_Ref_TABx dans le VBA

// Valeurs recommandées que le Rapso écrit lui-même dans la fiche (2026-10-16, signalé par Quentin :
// l'appli les laissait à saisir, et une référence laissée vide donnait « Impossible de se prononcer »).
// Hottes : 0,25 m/s (vitesse minimale) et 0,5 m/s (moyenne), valeurs par défaut du formulaire
// UserForm_HOTTE, présentes sur toutes les hottes des classeurs réels.
var HOTTE_VPE_MIN_INRS = '0,25', HOTTE_VPE_MOY_INRS = '0,5'; // texte, comme dans le Rapso et les missions déjà saisies
// Installations diverses : feuille LISTE, plage LISTBOX_EQUIP_1_11 (condition de dispersion → plage INRS)
var EQUIP_VPE_INRS = {
  'Emission sans vitesse initiale en air calme': '0,25 - 0,5',
  'Emission à faible vitesse en air modérément calme': '0,5 - 1',
  'Génération active en zone agitée': '1 - 2,5',
  'Emission à grande vitesse initiale dans une zone à mouvement d\'air très rapide': '2,5 - 10',
  'Gaz et vapeurs': '/'
};
// Gaz d'échappement : UserForm_Choix_ECHAP (débit minimum préconisé INRS selon véhicule et captage) ;
// pour les autres types de véhicule, le Rapso met « / ».
function echapDebitMinInrs(d) {
  var t = { 'VEHICULE LEGER': [400, 1000], 'POIDS-LOURD et BUS': [1000, 2000] }[d.type_vehicule];
  if (!t) return d.type_vehicule ? '/' : '';
  if (/enveloppant/i.test(d.type_captage || '')) return t[0];
  if (/r[ée]cepteur/i.test(d.type_captage || '')) return t[1];
  return '';
}

// Référence laissée vide = pas de référence : le Rapso pré-remplit « / » dans chaque champ de référence
function refOuSlash(reference) {
  var ref = String(reference === undefined || reference === null ? '' : reference).trim();
  return ref === '' ? '/' : ref;
}

// Table LPNS (feuille F_LISTE) : type de local -> volume min/occupant (m³) et débit min/occupant (m³/h)
// Valeurs extraites du classeur Rapso V29
var LOCAL_LPNS = {
  'Bureaux': { vol: 15, debit: 25 },
  'Locaux Sans Travail Physique': { vol: 15, debit: 25 },
  'Locaux de Restauration, Vente ou Réunion': { vol: 15, debit: 30 },
  'Ateliers ou Locaux avec Travail Physique Léger': { vol: 15, debit: 45 },
  'Autres ateliers et locaux': { vol: 24, debit: 60 },
  'Locaux d\u2019hébergement (chambres collectives, dortoirs, cellules — plus de 3 personnes)': { vol: null, debit: 18 },
  'Local occupé occasionnellement': { vol: null, debit: null }
};

// Débit forfaitaire par local (m³/h), indépendant de l'effectif — Règlement Sanitaire Départemental
// type, Article 64, note (1) : "Pour les chambres de moins de trois personnes, le débit minimal à
// prévoir est de 30 m3/heure par local." Utilisé uniquement pour ce cas (par opposition aux types
// LOCAL_LPNS, calculés par occupant).
var LOCAL_LPNS_FORFAIT = {
  'Locaux d\u2019hébergement (chambre de une ou deux personnes)': 30
};

// Débit minimal réglementaire sanitaires (R4212-6). N = nombre d'équipements.
// Débit minimal réglementaire des sanitaires (R.4212-6), calculé à partir du nombre de WC/Urinoirs,
// Douches et Lavabos — reproduit exactement la logique Cas_ValRetenue9 de Userform_SAN.bas (VBA d'origine).
function debitMinSanitaires(d) {
  if (d.chambre_erp_individuelle === 'Oui') return 15;

  var nbUrine = num(d.wc_urinoirs); if (isNaN(nbUrine)) nbUrine = 0;
  var nbDouche = num(d.douches); if (isNaN(nbDouche)) nbDouche = 0;
  var nbLavabos = num(d.lavabos); if (isNaN(nbLavabos)) nbLavabos = 0;

  // R.4212-6 (**) : cabinet d'aisances, salle de bains ou de douches qui n'est pas à usage collectif
  // -> débit minimal limité à 15 m³/h (demande de Quentin du 2026-10-04 ; le relevé « Individuel ou
  // Collectif » n'était jusque-là pas pris en compte). Un local avec seulement des lavabos n'est pas visé.
  // Seulement pour un local isolé (1 WC et/ou 1 douche au plus, retour terrain du 2026-10-05) : des
  // équipements groupés relèvent du tableau (30 + 15 N), même si « Individuel » a été coché.
  if (d.individuel_collectif === 'Individuel' && (nbUrine > 0 || nbDouche > 0) && nbUrine <= 1 && nbDouche <= 1) return 15;

  if (nbUrine === 0 && nbDouche === 0 && nbLavabos < 2) return 0;
  if (nbUrine === 0 && nbDouche === 1 && nbLavabos < 2) return 45;
  if (nbUrine === 1 && nbDouche === 0 && nbLavabos < 2) return 30;
  if (nbUrine === 0 && nbDouche === 0 && nbLavabos >= 2) return 10 + 5 * nbLavabos;
  if (nbUrine === 0 && nbDouche === 1 && nbLavabos >= 2) return 45 + (10 + 5 * nbLavabos);
  if (nbUrine === 1 && nbDouche === 0 && nbLavabos >= 2) return 30 + (10 + 5 * nbLavabos);
  if (nbLavabos < 2) return 30 + 15 * (nbUrine + nbDouche);
  return 30 + 15 * (nbUrine + nbDouche) + (10 + 5 * nbLavabos);
}

// Débit d'air neuf effectivement introduit selon le type de ventilation (VBA)
function debitAirNeufMesure(d) {
  var vt = d.type_ventilation;
  if (vt === 'Extraction') return num(d.debit_total_mesure);
  if (vt === 'Soufflage' || vt === 'Double flux') {
    var base = (vt === 'Double flux') ? num(d.debit_soufflage) : num(d.debit_total_mesure);
    // Part d'air neuf non renseignée : tout l'air soufflé est compté comme air neuf (retour terrain du
    // 2026-10-05 : un local bien alimenté était jugé sur son seul volume, donc non satisfaisant)
    var pct = num(d.pourcentage_air_neuf);
    if (isNaN(pct) && base > 0) pct = 100;
    if (isNaN(base) || isNaN(pct)) return NaN;
    return base * (pct / 100);
  }
  return NaN;
}

// Taille max d'une grille de mesure : 7 colonnes pour une sorbonne de plus de 2,21 m (bandes ED 795,
// cf. sorbonnes.nb_colonnes). Était plafonnée à 5 jusqu'au 2026-10-03 : les colonnes 6 et 7 d'une
// sorbonne large n'étaient ni saisissables ni comptées (écart trouvé contre un classeur Rapso réel,
// sorbonne de 1,90 m : 0,85 m/s au lieu de 0,87).
var GRID_MAX = 7;

function gridStats(grid, rows, cols) {
  // Reproduit la logique VBA : toutes les cases doivent être remplies (nombre ou "/"),
  // "/" exclut le point ; sinon résultat impossible.
  var r = Math.min(parseInt(rows, 10) || 0, GRID_MAX);
  var c = Math.min(parseInt(cols, 10) || 0, GRID_MAX);
  if (!r || !c || !Array.isArray(grid)) return null;
  var sum = 0, count = 0, min = Infinity, incomplete = false;
  for (var i = 0; i < r; i++) {
    for (var j = 0; j < c; j++) {
      var cell = (grid[i] && grid[i][j] !== undefined) ? String(grid[i][j]).trim() : '';
      if (cell === '') { incomplete = true; continue; }
      if (cell === '/') continue;
      var v = num(cell);
      if (isNaN(v)) { incomplete = true; continue; }
      sum += v; count++;
      if (v < min) min = v;
    }
  }
  if (incomplete || count === 0) return { incomplete: true };
  return { min: min, moyenne: sum / count };
}

// Avis Sorbonnes par rapport aux valeurs de référence : "Sans Objet" en l'absence de référence
// (constaté sur exemple réel : "Sans Objet - Absence de Val. de Réf." quand la référence n'est pas
// disponible, sinon comparaison classique mesuré >= référence × 0,8)
function avisSorbonneRef(mesuree, reference) {
  var mes = num(mesuree);
  var ref = String(reference === undefined ? '' : reference).trim();
  if (ref === '' || ref === '/') return 'Sans Objet - Absence de Val. de Réf.';
  if (isNaN(mes) || isNaN(num(ref))) return 'Impossible de se prononcer';
  return mes >= num(ref) * POURCENTAGE_REF ? 'Satisfaisant' : 'Non Satisfaisant';
}

// Avis vitesse (VBA) : réf = "/" (ou vide) -> mesuré >= INRS ; sinon mesuré >= réf × 0,8
function avisVitesse(mesuree, reference, inrs) {
  var mes = num(mesuree);
  var ref = refOuSlash(reference);
  if (isNaN(mes) || (ref !== '/' && isNaN(num(ref)))) return 'Impossible de se prononcer';
  if (ref === '/') {
    var vi = num(inrs);
    if (isNaN(vi)) return 'Impossible de se prononcer';
    return mes >= vi ? 'Satisfaisant' : 'Non Satisfaisant';
  }
  return mes >= num(ref) * POURCENTAGE_REF ? 'Satisfaisant' : 'Non Satisfaisant';
}

// Avis vitesse au point d'émission des installations diverses (VBA UserForm_EQUIP,
// Caller_Resultat_TextBoxFrCXTABX) : sans référence, plage INRS « a - b » -> mesuré >= a ;
// « < x » -> mesuré > x ; « / » (gaz et vapeurs) -> impossible de se prononcer.
function avisVpeEquip(mesuree, reference, inrsStr) {
  var mes = num(mesuree), ref = refOuSlash(reference), inrs = String(inrsStr || '').trim();
  if (isNaN(mes) || inrs === '') return 'Impossible de se prononcer';
  if (ref !== '/') {
    if (isNaN(num(ref))) return 'Impossible de se prononcer';
    return mes >= num(ref) * POURCENTAGE_REF ? 'Satisfaisant' : 'Non Satisfaisant';
  }
  if (inrs.indexOf('<') !== -1) {
    var seuil = num(inrs.split('<')[1]);
    if (isNaN(seuil)) return 'Impossible de se prononcer';
    return mes > seuil ? 'Satisfaisant' : 'Non Satisfaisant';
  }
  if (inrs.indexOf(' - ') !== -1) {
    var debut = num(inrs.split(' - ')[0]);
    if (isNaN(debut)) return 'Impossible de se prononcer';
    return mes >= debut ? 'Satisfaisant' : 'Non Satisfaisant';
  }
  var vi = num(inrs);
  if (!isNaN(vi)) return mes >= vi ? 'Satisfaisant' : 'Non Satisfaisant';
  return 'Impossible de se prononcer';
}

// Commentaire réglementaire des locaux à pollution non spécifique, rédigé comme le Rapso (UserForm_LOC,
// colonne « Commentaires » de la feuille « autres locaux ») : effectif maximal que permettent le volume
// ou le débit d'air neuf. Types d'hébergement (ajout de l'appli, absents du Rapso) : débit seul.
var COMMENTAIRE_LPNS_OCCASIONNEL = 'Le local étant occupé occasionnellement, il n\'existe pas de valeur minimale à respecter.';
function commentaireLpns(d) {
  if (d.type_local === 'Local occupé occasionnellement') return COMMENTAIRE_LPNS_OCCASIONNEL;
  if (!d.type_local) return 'Impossible de se prononcer (Type de local non renseigné)';
  if (!d.type_ventilation) return 'Impossible de se prononcer (Type de ventilation non renseigné)';
  var forfait = LOCAL_LPNS_FORFAIT.hasOwnProperty(d.type_local);
  if (!forfait && String(d.effectif === undefined ? '' : d.effectif).trim() === '') return 'Impossible de se prononcer (Effectif non renseigné)';
  var t = LOCAL_LPNS[d.type_local] || {}, vol = num(d.volume), volMin = num(d.volume_min), parOcc = t.vol;
  var nbVol = function () { return Math.floor(vol / parOcc); };
  // Critère du volume seul (ventilation naturelle)
  var parVolume = function () {
    if (parOcc === null || parOcc === undefined) return '';
    if (isNaN(volMin) || volMin === 0) return 'Impossible de se prononcer (Effectif : 0 occupant)';
    if (isNaN(vol)) return 'Le volume du local n\'a pas pu être mesuré.';
    return 'Effectif : ' + nbVol() + ' personne (s) max';
  };
  var vt = d.type_ventilation;
  if (vt === 'Nat sans ouvrants') {
    if (d.entree_air_permanente === 'Non') return 'Ouvrants ne donnant pas sur l\'extérieur ou non accessibles et absence de ventilation mécanique';
    if (d.entree_air_permanente !== 'Oui') return 'Impossible de se prononcer (présence d\'une entrée d\'air permanente non renseignée)';
    return parVolume();
  }
  if (vt === 'Nat avec ouvrants') return parVolume();
  if (vt === 'Extraction' && d.ouvrant_exterieur === 'Non' && d.entree_air_exterieur === 'Non') {
    return 'En l\'absence d\'ouvrants et d\'entrée d\'air donnant sur l\'extérieur, il n\'y a pas d\'apport d\'air neuf dans ce local.';
  }
  // Ventilation mécanique : débit d\'air neuf (extraction : débit total mesuré), puis volume
  var debit = (vt === 'Extraction') ? num(d.debit_total_mesure) : debitAirNeufMesure(d), min = num(d.debit_min_air_neuf);
  var sansVolume = parOcc === null || parOcc === undefined;
  // Débit suffisant : le Rapso écrit « / », l'appli donne l'effectif que permet le local (demande de
  // Quentin du 2026-10-30). Le plus grand des deux critères, comme l'avis où le volume compense le débit.
  var effectifPermis = function () {
    if (forfait) return '/';
    var n = Math.floor(debit / t.debit);
    if (!sansVolume && !isNaN(vol)) n = Math.max(n, nbVol());
    return 'Effectif : ' + n + ' personne (s) max';
  };
  if (isNaN(min) || (!sansVolume && (isNaN(volMin) || volMin === 0))) return 'Impossible de se prononcer (Effectif : 0 occupant)';
  var parDebit = function () {
    return forfait ? 'Le débit minimal d\'air neuf n\'est pas suffisant.'
      : 'Le débit minimal d\'air neuf n\'est pas suffisant. Il permet d\'accueillir ' + Math.floor(debit / t.debit) + ' occupant(s)';
  };
  if (sansVolume) {
    if (isNaN(debit)) return 'Le débit du local n\'a pas pu être mesuré.';
    return debit >= min ? effectifPermis() : parDebit();
  }
  if (isNaN(debit)) {
    if (isNaN(vol)) return 'Le débit et le volume du local n\'ont pas pu être mesurés';
    return vol >= volMin ? 'Le débit minimal d\'air neuf n\'est pas mesurable. Cependant le volume du local permet d\'accueillir ' + nbVol() + ' occupant(s).'
      : 'Le débit minimal d\'air neuf n\'est pas mesurable. Le volume du local n\'est pas suffisant non plus. Limite son accès à ' + nbVol() + ' occupant(s).';
  }
  if (debit >= min) return effectifPermis();
  if (isNaN(vol)) return parDebit();
  if (vol >= volMin) return 'Le débit minimal d\'air neuf n\'est pas suffisant. Cependant le volume du local permet d\'accueillir ' + nbVol() + ' occupant(s).';
  var nbDebit = Math.floor(debit / t.debit);
  return 'Le débit minimal d\'air neuf et le volume du local ne sont pas suffisants. ' + (nbDebit > nbVol() ? 'Ce débit permet d\'accueillir ' + nbDebit : 'Ce volume permet d\'accueillir ' + nbVol()) + ' occupant(s).';
}

// Phrases que l'appli écrit elle-même. Recopiées dans le commentaire du technicien, même avec un autre
// chiffre, elles ne sortent qu'une fois au rapport : c'est la valeur calculée qui reste (retour terrain du 2026-11-02).
var PHRASES_AUTO_LPNS = [
  /Effectif\s*:\s*\d+\s*personne\s*\(?s?\)?\s*max\.?/gi,
  /Le débit minimal d['’]air neuf (n['’]est pas (suffisant|mesurable)|et le volume du local ne sont pas suffisants)\.?/gi,
  /(Cependant le volume du local|Ce volume|Ce débit|Il|Cependant le débit) permet d['’]accueillir \d+ occupant\(s\)\.?/gi,
  /Le volume du local n['’]est pas suffisant non plus\.?/gi,
  /Limite son accès à \d+ occupant\(s\)\.?/gi
];
function commentaireLibreLpns(libre, auto) {
  var s = String(libre || '');
  if (auto && auto !== '/') s = s.split(auto).join(' ');
  PHRASES_AUTO_LPNS.forEach(function (re) { s = s.replace(re, ' '); });
  s = s.replace(/[ \t]{2,}/g, ' ').replace(/^[\s.,;:/–—-]+/, '').trim();
  return s;
}

// Commentaire du rapport : la phrase de l'appli, suivie de ce que le technicien a ajouté
function commentaireRapportLpns(d) {
  var auto = commentaireLpns(d), libre = commentaireLibreLpns(d.commentaire, auto);
  if (!libre) return auto;
  if (!auto || auto === '/') return libre;
  return auto + (/\.$/.test(auto) ? ' ' : '. ') + libre;
}

// Machines à bois : observation écrite par le Rapso (relevée sur un rapport réel du 2026-10-15)
//   « Vitesse de transport correct » / « Vitesse de transport faible », puis, débit non satisfaisant :
//   « Débit minimum recommandé par l'INRS (ED750) : 1500 m3/h » et « Débit mesuré : 528,02 m3/h » ;
//   débit sans valeur de comparaison : « / Impossible de se prononcer en l’absence de valeur de référence ».
function observationRapsoMAB(d) {
  var fr = function (x) { return String(Math.round(num(x) * 100) / 100).replace('.', ','); };
  var l = d.vitesse_avis === 'Satisfaisant' ? 'Vitesse de transport correct' : (d.vitesse_avis === 'Non Satisfaisant' ? 'Vitesse de transport faible' : '');
  if (d.debit_avis === 'Impossible de se prononcer' && !isNaN(num(d.debit))) {
    return (l ? l + ' / ' : '') + 'Impossible de se prononcer en l’absence de valeur de référence';
  }
  var lignes = l ? [l] : [];
  if (d.debit_avis === 'Non Satisfaisant') {
    var ref = num(d.debit_reference);
    lignes.push(!isNaN(ref) ? 'Débit de référence : ' + fr(ref) + ' m3/h' : 'Débit minimum recommandé par l\'INRS (ED750) : ' + fr(d.debit_inrs_ed750) + ' m3/h');
    lignes.push('Débit mesuré : ' + fr(d.debit) + ' m3/h');
  }
  return lignes.join('\n');
}

function observationRapportMAB(d) {
  var auto = observationRapsoMAB(d), libre = String(d.observation || '').trim();
  return [auto, libre].filter(Boolean).join('\n');
}

// Cabines de peinture (Rapso, UserForm_CDP / Inserer_Annexes) : bloc « avec le véhicule ou l'encombrant »
// pour voiture, camion, encombrant ; bloc « cabine vide » sauf voiture ou camion où l'on ne peint que des
// véhicules (case « subjectiles industriels divers » non cochée).
function cdpAvec(d) { return ['Voiture', 'Camion', 'Encombrant'].indexOf(d.type_cabine) !== -1; }
function cdpVide(d) {
  if (d.type_cabine !== 'Voiture' && d.type_cabine !== 'Camion') return true;
  return /subjectile/i.test(d.vehicules_subjectiles || '');
}
// Débit de la cabine vide (Rapso, Tbx_Debit_1_1) : 3600 × vitesse moyenne × largeur × longueur,
// largeur à 1 m pour une fosse. NaN si une donnée manque (le débit saisi à la main est alors gardé).
function cdpDebitCabineVide(d) {
  if (!cdpVide(d)) return NaN;
  var v = num(d.v1_mesuree), lo = num(d.longueur_cabine);
  var la = d.type_cabine === 'Fosse' ? 1 : num(d.largeur_cabine);
  if (isNaN(v) || isNaN(lo) || isNaN(la)) return NaN;
  return 3600 * v * la * lo;
}
function cdpNbPointsAvec(d) {
  if (d.type_cabine === 'Voiture') return 10;
  if (d.type_cabine === 'Encombrant') return 14;
  if (d.type_cabine === 'Camion') return { 'Inférieure à 10 m': 12, '10 à 12 m': 14, '12 à 14 m': 16 }[d.avec_classe_camion] || 0;
  return 0;
}
// Disposition de la grille de saisie (7 colonnes au plus) : [lignes, colonnes]
function cdpGrilleAvec(d) {
  return { 10: [2, 5], 12: [2, 6], 14: [2, 7], 16: [4, 4] }[cdpNbPointsAvec(d)] || null;
}

// Avis vitesse de transport (VBA) : parse "X à Y", "> X", ou "pas de vitesse..."
function avisTransport(mesuree, reference, inrsStr) {
  var mes = num(mesuree);
  var ref = refOuSlash(reference);
  var inrs = String(inrsStr || '').trim();
  if (inrs === '' || isNaN(mes)) return 'Impossible de se prononcer';
  if (inrs.indexOf('pas de vitesse de transport minimum nécessaire') !== -1) return '/';
  if (ref !== '/') {
    // Référence non chiffrée (« - », « NC », « aucune ») : comme les autres avis, pas de verdict
    if (isNaN(num(ref))) return 'Impossible de se prononcer';
    return mes >= num(ref) * POURCENTAGE_REF ? 'Satisfaisant' : 'Non Satisfaisant';
  }
  if (inrs.indexOf('>') !== -1) {
    var seuil = num(inrs.split('>')[1]);
    if (isNaN(seuil)) return 'Impossible de se prononcer';
    return mes > seuil ? 'Satisfaisant' : 'Non Satisfaisant';
  }
  if (inrs.indexOf(' à ') !== -1) {
    var debut = num(inrs.split(' à ')[0]);
    if (isNaN(debut)) return 'Impossible de se prononcer';
    return mes >= debut ? 'Satisfaisant' : 'Non Satisfaisant';
  }
  var vi = num(inrs);
  if (!isNaN(vi)) return mes >= vi ? 'Satisfaisant' : 'Non Satisfaisant';
  return 'Impossible de se prononcer';
}

// Conclusion = pire des avis des mesures sélectionnées (VBA TextBox17)
function conclusionHotte(d) {
  var mesures = Array.isArray(d.mesures_choisies) ? d.mesures_choisies : [];
  var avis = [];
  if (mesures.indexOf("Vitesse au point d'émission") !== -1) {
    avis.push(d.avis_vpe_min, d.avis_vpe_moy);
  }
  if (mesures.indexOf('Vitesse de transport') !== -1) {
    if (d.avis_vt !== '/') avis.push(d.avis_vt);
  }
  if (avis.length === 0) return '';
  if (avis.some(function (a) { return !a || a === 'Impossible de se prononcer'; })) return 'Impossible de se prononcer';
  if (avis.some(function (a) { return a === 'Non Satisfaisant'; })) return 'Non Satisfaisant';
  return 'Satisfaisant';
}

// Règles de calcul par type : { target, fn(data) }
// fn retourne NaN si les entrées sont incomplètes -> l'ancien résultat est effacé (voir applyCalculations) ;
// sur un champ que le technicien peut aussi remplir à la main, sa saisie est gardée
// Génère les règles de calcul répétées pour un captage du Box préparation peinture
function buildBoxCaptageCalcRules(n) {
  var p = 'captage' + n;
  return [
    { target: p + '_surface', decimals: 4, fn: function (d) {
        return surfaceSection(d[p + '_forme_conduit'], d[p + '_diametre_cote1'], d[p + '_cote2']);
      } },
    { target: p + '_masse_volumique', decimals: 3, fn: function (d) {
        return masseVolumique(d[p + '_temperature'], d[p + '_pression_statique']);
      } },
    { target: p + '_vitesse_moyenne', decimals: 3, fn: function (d) {
        if (d[p + '_vitesse_mode'] === 'Grille de points') {
          var s = gridStats(d[p + '_vitesse_grid'], d[p + '_vitesse_nb_axes'], d[p + '_vitesse_nb_points']);
          return (!s || s.incomplete) ? '' : s.moyenne;
        }
        return d[p + '_vitesse_directe'] || '';
      } },
    // Débit arrondi à l'unité comme le Rapso (542 m³/h) : le taux de renouvellement en découle (15,49 vol/h).
    { target: p + '_debit', decimals: 0, fn: function (d, x) {
        var v = debitFromSV(exactOr(x, d, p + '_surface'), exactOr(x, d, p + '_vitesse_moyenne'));
        return isNaN(v) ? '' : v;
      } }
  ];
}

// Génère les règles de calcul d'une ligne de mesure "Torches aspirantes"
function buildTorcheRowCalcRules(i) {
  var p = 'torche' + i;
  return [
    { target: p + '_debit', fn: function (d) {
        // VBA : débit = Vcentre × 0,89 × π × (D/2 × 10⁻³)² × 3600  (D en mm)
        var v = num(d[p + '_vitesse_centre']), D = num(d[p + '_diametre_tube']);
        if (isNaN(v) || isNaN(D)) return '';
        return Math.round(v * 0.89 * Math.PI * Math.pow((D / 2) * 0.001, 2) * 3600);
      } },
    { target: p + '_ecart_pct', fn: function (d) {
        var q = num(d[p + '_debit']);
        if (isNaN(q)) return '';
        var refStr = String(d[p + '_valeur_reference'] || '').trim();
        var ref = (refStr === '' || refStr === '/' || refStr === '0' || refStr === '-') ? 100 : num(refStr);
        if (isNaN(ref) || ref === 0) return '';
        return Math.round(((q - ref) * 100) / ref);
      } },
    { target: p + '_constat', fn: function (d) {
        var q = num(d[p + '_debit']);
        if (isNaN(q)) return '';
        var refStr = String(d[p + '_valeur_reference'] || '').trim();
        var ref = (refStr === '' || refStr === '/' || refStr === '0' || refStr === '-') ? 100 : num(refStr);
        var constat;
        if (isNaN(ref)) {
          constat = 'Impossible de se prononcer';
        } else {
          constat = (q >= POURCENTAGE_REF * ref) ? 'Satisfaisant' : 'Non Satisfaisant';
        }
        // Rattrapage : si Non Satisfaisant sur le débit, vérifier la vitesse au point d'émission (distance L)
        if (constat === 'Non Satisfaisant') {
          var dist = num(d[p + '_distance_l']);
          if (!isNaN(dist) && dist !== 0) {
            // Le Rapso arrondit la vitesse à 2 décimales avant de la comparer à 0,25 m/s
            // (UserForm_TORCHE, vérifié au banc oracle-vba.js le 2026-12-10) : 0,2503 → 0,25, non satisfaisant.
            var vape = Math.round((q / 3600) / (4 * Math.PI * Math.pow(dist / 1000, 2)) * 100) / 100;
            if (vape > 0.25) constat = 'Satisfaisant';
          }
        }
        return constat;
      } },
    { target: p + '_vitesse_point_emission', decimals: 2, fn: function (d) {
        var q = num(d[p + '_debit']), dist = num(d[p + '_distance_l']);
        if (isNaN(q) || isNaN(dist) || dist === 0) return '';
        return (q / 3600) / (4 * Math.PI * Math.pow(dist / 1000, 2));
      } },
    { target: p + '_valeur_preconisee', fn: function (d) {
        var dist = num(d[p + '_distance_l']);
        return isNaN(dist) || dist === 0 ? '' : 0.25;
      } }
  ];
}

// Génère les règles de calcul d'une ligne "grille" (Locaux de charge)
// Priorité à la mesure directe au cône (m³/h) ; sinon surface × vitesse × 3600
function buildLocalChargeGrilleCalcRules(i) {
  var p = 'grille' + i;
  return [
    { target: p + '_debit_obtenu', fn: function (d) {
        var cone = num(d[p + '_debit_cone']);
        if (!isNaN(cone)) return Math.round(cone);
        var v = num(d[p + '_valeur_mesuree']);
        if (isNaN(v)) return '';
        var l = num(d[p + '_largeur']), L = num(d[p + '_longueur']), diam = num(d[p + '_diametre']);
        var surface;
        if (!isNaN(l) && !isNaN(L)) surface = (l / 100) * (L / 100);
        else if (!isNaN(diam)) surface = Math.PI * Math.pow(diam / 200, 2);
        else return '';
        return Math.round(surface * v * 3600);
      } }
  ];
}

// Surface de la bouche d'un bras d'aspiration (m²), en pleine précision.
// VBA : circulaire π×(D/200)² ; ovale π×(l/200)×(L/200) ; sinon surface saisie
function surfaceBoucheBOA(d) {
  if (d.forme_bouche === 'Circulaire') return Math.PI * Math.pow(num(d.diametre_bouche) / 200, 2);
  if (d.forme_bouche === 'Ovale') return Math.PI * (num(d.largeur_bouche_ovale) / 200) * (num(d.longueur_bouche_ovale) / 200);
  if (d.forme_bouche === 'Autre (surface connue)') return num(d.surface_bouche_autre);
  return NaN;
}

// Libellé canonique d'un type de machine à bois (clé de MACHINE_BOIS_DEBIT_REF), retrouvé sans tenir
// compte de la casse ni des espaces : le Rapso contient "TeNonneuse" et des espaces insécables avant
// les deux-points ("Scie à ruban" + insécable + ": ...") — vérifié sur un classeur réel le 2026-10-03.
function machineBoisCanon(type) {
  if (!type) return '';
  if (MACHINE_BOIS_DEBIT_REF.hasOwnProperty(type)) return type;
  var squash = function (s) { return String(s).replace(/\s+/g, ' ').trim().toLowerCase(); };
  var t = squash(type);
  for (var k in MACHINE_BOIS_DEBIT_REF) { if (squash(k) === t) return k; }
  return '';
}

function machineBoisDebitRef(type) {
  var k = machineBoisCanon(type);
  return k ? MACHINE_BOIS_DEBIT_REF[k] : undefined;
}

// TTS — tables du Rapso V31 (feuille LISTE, TAB_TTS_2_17 et TAB_TTS_3_17), relues le 2026-12-10
var TTS_LATERALE = 'Aspiration latérale sur cuve ouverte';
var TTS_VITESSES = {
  'Aspiration sous couvercle': [1.3, 0.9, 0.65, 0.65],
  'Aspiration enveloppante': [0.5, 0.4, 0.3, 0.3],
  'Aspiration tunnel': [0.7, 0.6, 0.5, 0.5],
  'Aspiration latérale sur cuve ouverte': [0.75, 0.5, 0.38, 0.25]
};
function ttsCoefs(d) {
  var e = { 'Extraction unilatérale': 1, 'Extraction bilatérale': 2 }[d.type_ventilation];
  if (!e && typeof TTS_LONGUEUR_INF !== 'undefined') e = d.type_ventilation === TTS_LONGUEUR_INF ? 1 : d.type_ventilation === TTS_LONGUEUR_SUP ? 2 : 0;
  var c = /sans (dosseret|écran)/.test(d.type_cuve || '') ? 1 : /avec (dosseret|écran)/.test(d.type_cuve || '') ? 2 : 0;
  if (!e || !c) return null;
  // Choix restés d'une autre forme de cuve (forme changée après coup) : rien n'est déduit tant qu'ils ne sont pas refaits
  var circ = /circonf/.test(d.type_ventilation) || /circulaire/.test(d.type_cuve);
  if (d.forme_cuve === 'Circulaire' && !(/circonf/.test(d.type_ventilation) && /circulaire/.test(d.type_cuve))) return null;
  if (d.forme_cuve === 'Rectangulaire' && circ) return null;
  return { a: c === 1 ? 2.3 : 1.8, b: c === 1 ? 0.15 : 0.2, n: e };
}

var CALC_RULES = {

  bureaux: [
    { target: 'commentaire_rapso', fn: function (d) { return commentaireLpns(d); } },
    { target: 'commentaire_rapport', fn: function (d) { return commentaireRapportLpns(d); } },
    { target: 'volume_min', fn: function (d) {
        var t = LOCAL_LPNS[d.type_local]; var eff = num(d.effectif);
        if (!t || t.vol === null || isNaN(eff)) return '';
        return t.vol * eff;
      } },
    { target: 'debit_min_air_neuf', fn: function (d) {
        var t = LOCAL_LPNS[d.type_local]; var eff = num(d.effectif);
        if (!t || t.debit === null || isNaN(eff)) return '';
        return t.debit * eff;
      } },
    { target: 'debit_air_neuf_introduit', fn: function (d) {
        var v = debitAirNeufMesure(d);
        return isNaN(v) ? '' : v;
      } },
    // Fidèle à Aer_Sheets_TAB_1 (VBA, feuille "autres locaux") colonne 24 "type de ventilation". Cas
    // "Nat sans ouvrants" : distingue "Naturelle par ouverture permanente" / "Absence de ventilation"
    // selon entree_air_permanente (colonne 9, vba_dump.txt:23963-23966) — uniquement si le champ a été
    // explicitement répondu ; sur un dossier où il n'a jamais été demandé, on garde le libellé générique
    // pour ne rien changer rétroactivement.
    { target: 'type_ventilation_libelle', fn: function (d) {
        switch (d.type_ventilation) {
          case 'Nat sans ouvrants':
            if (d.entree_air_permanente === 'Oui') return 'Naturelle par ouverture permanente';
            if (d.entree_air_permanente === 'Non') return 'Absence de ventilation';
            return 'Naturelle (absence d’ouvrants)';
          case 'Nat avec ouvrants': return 'Naturelle par ouvrants';
          case 'Extraction': return 'Mécanique Simple Flux';
          case 'Soufflage': return 'Mécanique Simple Flux'; // libellé Rapso (vérifié sur 19 locaux réels, 2026-10-03)
          case 'Double flux': return 'Mécanique Double Flux';
          default: return '';
        }
      } },
    { target: 'avis', fn: function (d) {
        if (d.type_local === 'Local occupé occasionnellement') return 'Sans Objet';
        if (!d.type_local) return 'Impossible de se prononcer';
        if (!d.type_ventilation) return 'Impossible de se prononcer';
        if (num(d.effectif) !== num(d.effectif)) return 'Impossible de se prononcer';

        var vol = num(d.volume), volMin = num(d.volume_min);

        // Nat sans ouvrants : absence d'entrée d'air permanente (VBA Aer_Sheets_TAB_1, vba_dump.txt:
        // 23992-23993 "Ouvrants ne donnant pas sur l'extérieur ou non accessibles et absence de
        // ventilation mécanique") force Non Satisfaisant, mais uniquement si explicitement répondu
        // "Non" — champ ajouté après coup, ne pas pénaliser un dossier où il n'a jamais été demandé.
        if (d.type_ventilation === 'Nat sans ouvrants' && d.entree_air_permanente === 'Non') return 'Non Satisfaisant';
        // Sans réponse, le Rapso (UserForm_LOC, bouton à « Non » par défaut) conclut non satisfaisant ; ici
        // la question reste à poser, mais un local sans ouvrant n'est plus jugé satisfaisant sur son seul
        // volume tant qu'elle n'a pas de réponse (retour terrain du 2026-10-20).
        if (d.type_ventilation === 'Nat sans ouvrants' && d.entree_air_permanente !== 'Oui') return 'Impossible de se prononcer';

        // Ventilation naturelle : le critère est uniquement le volume du local (pas de débit à mesurer).
        if (d.type_ventilation === 'Nat sans ouvrants' || d.type_ventilation === 'Nat avec ouvrants') {
          if (isNaN(vol) || isNaN(volMin)) return 'Impossible de se prononcer';
          return vol >= volMin ? 'Satisfaisant' : 'Non Satisfaisant';
        }

        // Ventilation mécanique : une extraction sans aucune entrée d'air (ouvrant ou entrée d'air
        // dédiée) ne produit pas de renouvellement d'air réel (VBA Aer_Sheets_TAB_1, cas Extraction :
        // "En l'absence d'ouvrants et d'entrée d'air donnant sur l'extérieur, il n'y a pas d'apport
        // d'air neuf dans ce local." — même règle que erp.avis). N'est appliqué que si le technicien a
        // explicitement répondu "Non" à entree_air_exterieur — champ ajouté après coup : sur un dossier
        // existant où il n'a jamais été demandé, on ne veut pas faire basculer l'avis en Non Satisfaisant
        // sur la seule base d'une question jamais posée ; on retombe alors sur le calcul débit/volume.
        // Seulement en extraction (retour terrain du 2026-10-05) : en soufflage ou double flux, l'air neuf
        // est apporté mécaniquement, l'absence d'ouvrant ne compte pas — tout sortait non satisfaisant.
        if (d.type_ventilation === 'Extraction' && d.ouvrant_exterieur === 'Non' && d.entree_air_exterieur === 'Non') return 'Non Satisfaisant';

        var min = num(d.debit_min_air_neuf);
        var vt = d.type_ventilation;
        var mesure = (vt === 'Extraction') ? num(d.debit_total_mesure) : debitAirNeufMesure(d);
        if (isNaN(min)) return 'Impossible de se prononcer';
        if (isNaN(mesure)) {
          if (isNaN(vol) || isNaN(volMin)) return 'Impossible de se prononcer';
          return vol >= volMin ? 'Satisfaisant' : 'Non Satisfaisant';
        }
        if (mesure >= min) return 'Satisfaisant';
        // Débit insuffisant : le volume du local peut compenser (fait accueillir l'effectif malgré tout).
        if (!isNaN(vol) && !isNaN(volMin) && vol >= volMin) return 'Satisfaisant';
        return 'Non Satisfaisant';
      } }
  ],

  sanitaires: [
    { target: 'debit_min_reglementaire', fn: function (d) {
        return debitMinSanitaires(d);
      } },
    { target: 'type_ventilation', fn: function (d) {
        var v = num(d.debit_mesure);
        return (!isNaN(v) && v > 0) ? 'Mécanique' : 'Absence de ventilation';
      } },
    { target: 'avis', fn: function (d) {
        if (d.debit_mesure === undefined || d.debit_mesure === null || d.debit_mesure === '') return '';
        var ref = num(d.debit_min_reglementaire);
        var nbLavabos = num(d.lavabos) || 0;
        if (nbLavabos === 1 && ref === 0) return 'Satisfaisant';
        if (ref === 0) return 'Impossible de se prononcer';
        var v = num(d.debit_mesure);
        if (isNaN(v) || isNaN(ref)) return 'Impossible de se prononcer';
        return v >= ref ? 'Satisfaisant' : 'Non Satisfaisant';
      } }
  ],

  erp: [
    { target: 'debit_min_air_neuf', fn: function (d) {
        if (LOCAL_LPNS_FORFAIT.hasOwnProperty(d.type_local)) return LOCAL_LPNS_FORFAIT[d.type_local];
        var t = LOCAL_LPNS[d.type_local];
        var occ = num(d.travailleur) + (isNaN(num(d.public)) ? 0 : num(d.public));
        if (!t || t.debit === null || isNaN(num(d.travailleur))) return '';
        return t.debit * occ;
      } },
    { target: 'volume_min', fn: function (d) {
        // Restriction à la ventilation naturelle retirée le 2026-09-18 (audit) : bureaux.volume_min
        // (formule identique par ailleurs) le calcule sans condition de ventilation, et le champ est
        // affiché sans showIf dans le schéma des deux types — cette restriction empêchait aussi le
        // repli "débit insuffisant mais volume suffisant" de s'appliquer en ventilation mécanique.
        if (LOCAL_LPNS_FORFAIT.hasOwnProperty(d.type_local)) return '';
        var t = LOCAL_LPNS[d.type_local]; var eff = num(d.travailleur);
        if (!t || t.vol === null || isNaN(eff)) return '';
        return t.vol * eff;
      } },
    // ⚠️ BUG CORRIGÉ : le libellé "Nat sans ouvrants" distingue désormais "Naturelle par ouverture
    // permanente" / "Absence de ventilation" selon entree_air_permanente (colonne 9 de TAB_ERP,
    // structure identique confirmée sur TAB_ERP vs "autres locaux", vba_dump.txt:23963-23966) —
    // uniquement si le champ a été explicitement répondu ; sinon le libellé générique historique est
    // conservé (ne rien changer rétroactivement sur les dossiers où la question n'a jamais été posée).
    { target: 'type_ventilation_libelle', fn: function (d) {
        switch (d.type_ventilation) {
          case 'Nat sans ouvrants':
            if (d.entree_air_permanente === 'Oui') return 'Naturelle par ouverture permanente';
            if (d.entree_air_permanente === 'Non') return 'Absence de ventilation';
            return 'Naturelle (absence d\u2019ouvrants)';
          case 'Nat avec ouvrants': return 'Naturelle par ouvrants';
          case 'Extraction': return 'Mécanique Simple Flux';
          case 'Soufflage': return 'Mécanique Simple Flux'; // libellé Rapso (vérifié sur 19 locaux réels, 2026-10-03)
          case 'Double flux': return 'Mécanique Double Flux';
          default: return '';
        }
      } },
    { target: 'debit_air_neuf_introduit', fn: function (d) {
        var v = debitAirNeufMesure(d);
        return isNaN(v) ? '' : v;
      } },
    // ⚠️ BUG CORRIGÉ : la branche ventilation naturelle réutilisait à tort ouvrant_exterieur/
    // entree_air_exterieur (champs réservés à la ventilation mécanique côté VBA — TAB_1/TAB_ERP les
    // vident explicitement pour "Nat sans ouvrants", vba_dump.txt:23813). Le vrai critère pour "Nat
    // sans ouvrants" est entree_air_permanente (colonne 9) ; "Nat avec ouvrants" n'a aucun critère de
    // ce type côté VBA (uniquement le volume). Impact pratique limité : ouvrant_exterieur/
    // entree_air_exterieur sont masqués par showIf pour la ventilation naturelle, donc quasi toujours
    // vides sur les dossiers Nat déjà saisis — la règle fautive ne se déclenchait presque jamais.
    { target: 'avis', fn: function (d) {
        if (d.type_local === 'Local occupé occasionnellement') return 'Sans objet';
        if (!d.type_local || !d.type_ventilation) return 'Impossible de se prononcer';

        var vol = num(d.volume), volMin = num(d.volume_min);

        if (d.type_ventilation === 'Nat sans ouvrants' && d.entree_air_permanente === 'Non') return 'Non Satisfaisant';
        // Sans réponse, le Rapso (UserForm_LOC, bouton à « Non » par défaut) conclut non satisfaisant ; ici
        // la question reste à poser, mais un local sans ouvrant n'est plus jugé satisfaisant sur son seul
        // volume tant qu'elle n'a pas de réponse (retour terrain du 2026-10-20).
        if (d.type_ventilation === 'Nat sans ouvrants' && d.entree_air_permanente !== 'Oui') return 'Impossible de se prononcer';

        if (d.type_ventilation === 'Nat sans ouvrants' || d.type_ventilation === 'Nat avec ouvrants') {
          if (isNaN(volMin) || isNaN(vol)) return 'Impossible de se prononcer';
          return vol >= volMin ? 'Satisfaisant' : 'Non Satisfaisant';
        }

        // Ventilation mécanique (Extraction / Soufflage / Double flux) : une extraction sans aucune
        // entrée d'air (ouvrant ou entrée d'air dédiée) ne produit pas de renouvellement d'air réel.
        // N'est appliqué que si le technicien a explicitement répondu "Non" à entree_air_exterieur.
        // Seulement en extraction (retour terrain du 2026-10-05) : en soufflage ou double flux, l'air neuf
        // est apporté mécaniquement, l'absence d'ouvrant ne compte pas — tout sortait non satisfaisant.
        if (d.type_ventilation === 'Extraction' && d.ouvrant_exterieur === 'Non' && d.entree_air_exterieur === 'Non') return 'Non Satisfaisant';

        var min = num(d.debit_min_air_neuf);
        var vt = d.type_ventilation;
        var mesure = (vt === 'Extraction') ? num(d.debit_total_mesure) : debitAirNeufMesure(d);
        // Aligné sur bureaux.avis (même logique de repli/compensation par le volume) — écart repéré
        // lors de l'audit du 2026-09-18 : ERP n'avait ni le repli "mesure manquante → volume" ni la
        // compensation "débit insuffisant mais volume suffisant" que bureaux.avis possède déjà.
        if (isNaN(min)) return 'Impossible de se prononcer';
        if (isNaN(mesure)) {
          if (isNaN(vol) || isNaN(volMin)) return 'Impossible de se prononcer';
          return vol >= volMin ? 'Satisfaisant' : 'Non Satisfaisant';
        }
        if (mesure >= min) return 'Satisfaisant';
        if (!isNaN(vol) && !isNaN(volMin) && vol >= volMin) return 'Satisfaisant';
        return 'Non Satisfaisant';
      } }
  ],

  locaux_fumeurs: [
    { target: 'surface', fn: function (d) {
        var L = num(d.largeur), l = num(d.longueur);
        return (isNaN(L) || isNaN(l)) ? NaN : L * l;
      } },
    { target: 'volume', fn: function (d) {
        var L = num(d.largeur), l = num(d.longueur), h = num(d.hauteur);
        return (isNaN(L) || isNaN(l) || isNaN(h)) ? NaN : L * l * h;
      } },
    { target: 'crit_surface_35', fn: function (d) {
        var s = num(d.surface);
        if (isNaN(s)) return '';
        return s < 35 ? 'Oui' : 'Non';
      } },
    { target: 'crit_ratio_20', fn: function (d) {
        var s = num(d.surface), et = num(d.surface_etablissement);
        if (isNaN(s) || isNaN(et) || et === 0) return '';
        return s <= 0.20 * et ? 'Oui' : 'Non';
      } },
    { target: 'taux_renouvellement', fn: function (d, x) {
        // Volume non arrondi, comme le Rapso (TextBox35A) — banc oracle-vba.js du 2026-12-10
        var q = num(d.debit_extraction), vol = exactOr(x, d, 'volume');
        if (isNaN(q) || isNaN(vol) || vol === 0) return '';
        return q / vol;
      } },
    { target: 'crit_renouvellement', fn: function (d) {
        var t = num(d.taux_renouvellement);
        if (isNaN(t)) return '';
        return t >= 10 ? 'Oui' : 'Non';
      } },
    // Fidèle à TestNonConformite (VBA UserForm_LOCFUMEUR, vba_dump.txt:25276-25293) : Non Satisfaisant
    // dès qu'au moins un des 21 critères est explicitement répondu "Non Satisfaisant" (ou "Non" pour les
    // 3 critères numériques crit_surface_35/crit_ratio_20/crit_renouvellement), Satisfaisant sinon dès
    // qu'au moins un critère a été renseigné.
    // ⚠️ BUG CORRIGÉ : la formulation était "Conforme/Non Conforme" — le VBA utilise "Satisfaisant/Non
    // Satisfaisant" (TextBox47 = Libelle_Usf_Satisfaisant / Libelle_Usf_Non_Satisfaisant).
    // ⚠️ Écart volontaire par rapport au VBA : un critère jamais cliqué y est aussi traité comme un
    // échec (bouton par défaut sur "Satisf / Non Satisf ?"). On ne reproduit pas ce comportement ici —
    // les 17 nouveaux critères n'existaient pas dans l'ancien schéma à 3 critères et ne sont jamais
    // renseignés sur les dossiers déjà saisis ; un critère non renseigné est simplement ignoré plutôt
    // que de faire basculer rétroactivement l'avis en Non Satisfaisant.
    { target: 'avis_csp', fn: function (d) {
        var criteresTexte = [d.critere_local_clos, d.critere_aucune_prestation, d.critere_entretien_apres_renouvellement,
          d.critere_pas_lieu_passage, d.critere_fermetures_auto, d.critere_ventilation_mecanique, d.critere_rejet_exterieur,
          d.critere_rejet_distance_passage, d.critere_rejet_distance_prises_air, d.critere_ventilation_independante,
          d.critere_depression, d.critere_attestation_installateur, d.critere_attestation_disponible,
          d.critere_entretien_regulier, d.critere_consultation_chsct, d.critere_panneau_zone_fumeur, d.critere_panneau_interdiction,
          d.critere_reprise_totale];
        var uneReponse = false, echec = false;
        criteresTexte.forEach(function (c) {
          if (c === 'Non Satisfaisant') { echec = true; uneReponse = true; }
          else if (c === 'Satisfaisant') { uneReponse = true; }
        });
        if (d.crit_surface_35 === 'Non' || d.crit_ratio_20 === 'Non' || d.crit_renouvellement === 'Non') { echec = true; uneReponse = true; }
        if (d.crit_surface_35 === 'Oui' || d.crit_ratio_20 === 'Oui' || d.crit_renouvellement === 'Oui') { uneReponse = true; }
        if (echec) return 'Non Satisfaisant';
        if (!uneReponse) return '';
        return 'Satisfaisant';
      } }
  ],

  extracteur: [
    { target: 'surface_m2', decimals: 4, fn: function (d) {
        return surfaceSection(d.forme_section, d.diametre_cote1, d.cote2);
      } },
    { target: 'vitesse_moyenne_grille', decimals: 3, fn: function (d) {
        if (d.vitesse_mode !== 'Grille de points') return '';
        var s = gridStats(d.vitesse_grid, d.vitesse_nb_axes, d.vitesse_nb_points);
        if (!s || s.incomplete) return '';
        return s.moyenne;
      } },
    { target: 'debit_annee_en_cours', fn: function (d, x) {
        var v = (d.vitesse_mode === 'Grille de points') ? exactOr(x, d, 'vitesse_moyenne_grille') : num(d.vitesse);
        var s = exactOr(x, d, 'surface_m2');
        return (isNaN(v) || isNaN(s)) ? NaN : s * v * 3600;
      } },
    { target: 'masse_volumique', decimals: 3, fn: function (d) {
        return masseVolumique(d.temperature_conduit, d.pression_statique);
      } },
    { target: 'volume_par_heure', fn: function (d) {
        if (d.afficher_taux !== 'Oui') return '';
        var q = num(d.debit_annee_en_cours), vol = num(d.volume_local);
        return (isNaN(q) || isNaN(vol) || vol === 0) ? '' : q / vol;
      } },
    { target: 'conclusion_taux', fn: function (d) {
        if (d.afficher_taux !== 'Oui') return '';
        var vph = num(d.volume_par_heure), rec = num(d.valeur_recommandee);
        if (isNaN(vph) || isNaN(rec)) return 'Impossible de se prononcer';
        return vph >= rec ? 'Satisfaisant' : 'Non Satisfaisant';
      } },
    { target: 'avis_constructeur', fn: function (d) {
        // VBA : débit année en cours >= référence × 0.8 ; + prise en compte du taux si affiché.
        // Combine les deux sous-avis selon la priorité Impossible > Non Satisfaisant > Satisfaisant
        // (même règle que conclusionHotte/les autres avis multi-critères) — écart corrigé le
        // 2026-09-18 : un taux de renouvellement indéterminé ("Impossible de se prononcer") pouvait
        // auparavant être masqué par un débit constructeur satisfaisant et afficher "Satisfaisant".
        var debit = num(d.debit_annee_en_cours), ref = num(d.valeur_reference_recommandee);
        var avisDebit = (isNaN(debit) || isNaN(ref)) ? 'Impossible de se prononcer'
          : (debit >= ref * POURCENTAGE_REF ? 'Satisfaisant' : 'Non Satisfaisant');
        var avis = [avisDebit];
        if (d.afficher_taux === 'Oui') avis.push(d.conclusion_taux);
        if (avis.indexOf('Impossible de se prononcer') !== -1) return 'Impossible de se prononcer';
        if (avis.indexOf('Non Satisfaisant') !== -1) return 'Non Satisfaisant';
        return 'Satisfaisant';
      } }
  ],

  gaz_echappement: [
    { target: 'surface_m2', decimals: 4, fn: function (d) {
        return surfaceSection(d.forme_section, d.diametre_cote1, d.cote2);
      } },
    { target: 'vitesse_moyenne_grille', decimals: 3, fn: function (d) {
        if (d.vitesse_mode !== 'Grille de points') return '';
        var s = gridStats(d.vitesse_grid, d.vitesse_nb_axes, d.vitesse_nb_points);
        if (!s || s.incomplete) return '';
        return s.moyenne;
      } },
    { target: 'debit_mesure', fn: function (d, x) {
        var v = (d.vitesse_mode === 'Grille de points') ? exactOr(x, d, 'vitesse_moyenne_grille') : num(d.vitesse);
        var s = exactOr(x, d, 'surface_m2');
        return (isNaN(v) || isNaN(s)) ? NaN : s * v * 3600;
      } },
    { target: 'debit_min_calcule', fn: function (d) {
        // Formule VBA : 1,2 × cylindrée (L) × 0,0363 × régime (tr/min)
        var V = num(d.cylindree), n = num(d.regime_moteur);
        return (isNaN(V) || isNaN(n)) ? '' : 1.2 * V * 0.0363 * n;
      } },
    { target: 'masse_volumique', decimals: 3, fn: function (d) {
        return masseVolumique(d.temperature_conduit, d.pression_statique);
      } },
    { target: 'debit_min_inrs', fn: function (d) { return echapDebitMinInrs(d); } },
    { target: 'avis_constructeur', fn: function (d) {
        // VBA (UserForm_ECHAP, 2026-10-16) : captage non adapté -> Non Satisfaisant ; sinon le débit
        // mesuré est comparé à la référence × 0,8 si elle existe, à défaut au débit minimum INRS, à
        // défaut au débit minimum calculé (l'appli exigeait les trois à la fois).
        if (d.type_captage_adapte === 'Non') return 'Non Satisfaisant';
        var debit = num(d.debit_mesure);
        if (isNaN(debit)) return 'Impossible de se prononcer';
        var ref = num(d.debit_reference), inrs = num(d.debit_min_inrs), calc = num(d.debit_min_calcule);
        if (!isNaN(ref)) return debit >= ref * POURCENTAGE_REF ? 'Satisfaisant' : 'Non Satisfaisant';
        if (!isNaN(inrs)) return debit >= inrs ? 'Satisfaisant' : 'Non Satisfaisant';
        if (!isNaN(calc)) return debit >= calc ? 'Satisfaisant' : 'Non Satisfaisant';
        return 'Impossible de se prononcer';
      } }
  ],

  menuiserie: [
    { target: 'surface_m2', decimals: 4, fn: function (d) {
        return surfaceSection(d.forme_section, d.diametre_cote1, d.cote2);
      } },
    { target: 'vitesse_moyenne_grille', decimals: 3, fn: function (d) {
        if (d.vitesse_mode !== 'Grille de points') return '';
        var s = gridStats(d.vitesse_grid, d.vitesse_nb_axes, d.vitesse_nb_points);
        if (!s || s.incomplete) return '';
        return s.moyenne;
      } },
    { target: 'debit_annee_en_cours', fn: function (d, x) {
        var v = (d.vitesse_mode === 'Grille de points') ? exactOr(x, d, 'vitesse_moyenne_grille') : num(d.vitesse);
        var s = exactOr(x, d, 'surface_m2');
        return (isNaN(v) || isNaN(s)) ? NaN : s * v * 3600;
      } },
    { target: 'masse_volumique', decimals: 3, fn: function (d) {
        return masseVolumique(d.temperature_conduit, d.pression_statique);
      } },
    { target: 'avis_constructeur', fn: function (d) {
        var debit = num(d.debit_annee_en_cours), ref = num(d.valeur_reference_recommandee);
        if (isNaN(debit) || isNaN(ref)) return 'Impossible de se prononcer';
        return debit >= ref * POURCENTAGE_REF ? 'Satisfaisant' : 'Non Satisfaisant';
      } }
  ],

  cta: [
    { target: 'neuf_surface', decimals: 4, fn: function (d) {
        return surfaceSection(d.neuf_forme, d.neuf_diametre_cote1, d.neuf_cote2);
      } },
    { target: 'neuf_masse_volumique', decimals: 3, fn: function (d) {
        return masseVolumique(d.neuf_temperature_conduit, d.neuf_pression_statique);
      } },
    { target: 'neuf_debit', fn: function (d, x) {
        var v = debitFromSV(exactOr(x, d, 'neuf_surface'), d.neuf_vitesse);
        return isNaN(v) ? '' : v;
      } },
    { target: 'souf_surface', decimals: 4, fn: function (d) {
        return surfaceSection(d.souf_forme, d.souf_diametre_cote1, d.souf_cote2);
      } },
    { target: 'souf_masse_volumique', decimals: 3, fn: function (d) {
        return masseVolumique(d.souf_temperature_conduit, d.souf_pression_statique);
      } },
    { target: 'souf_debit', fn: function (d, x) {
        var v = debitFromSV(exactOr(x, d, 'souf_surface'), d.souf_vitesse);
        return isNaN(v) ? '' : v;
      } },
    { target: 'rep_surface', decimals: 4, fn: function (d) {
        if (d.rep_active !== 'Oui') return '';
        return surfaceSection(d.rep_forme, d.rep_diametre_cote1, d.rep_cote2);
      } },
    { target: 'rep_masse_volumique', decimals: 3, fn: function (d) {
        if (d.rep_active !== 'Oui') return '';
        return masseVolumique(d.rep_temperature_conduit, d.rep_pression_statique);
      } },
    { target: 'rep_debit', fn: function (d, x) {
        if (d.rep_active !== 'Oui') return '';
        var v = debitFromSV(exactOr(x, d, 'rep_surface'), d.rep_vitesse);
        return isNaN(v) ? '' : v;
      } }
    // 'avis' est une sélection manuelle (Satisfaisant/Non Satisfaisant/Impossible de se prononcer) :
    // dans le VBA d'origine (UserForm_CTA), l'avis global est un bouton à 3 états choisi par le technicien,
    // pas une valeur calculée — les 3 réseaux (Neuf/Soufflé/Repris) n'ont pas toujours de valeur de
    // référence constructeur disponible (cf. rapport exemple : "Impossible de se prononcer globalement,
    // en l'absence de valeur de référence constructeur pour le débit d'air neuf").
  ],

  menuiserie_bis: [
    { target: 'surface_m2', decimals: 4, fn: function (d) {
        return surfaceSection(d.forme_conduit, d.diametre_cote1, d.cote2);
      } },
    { target: 'masse_volumique', decimals: 3, fn: function (d) {
        return masseVolumique(d.temperature_conduit, d.pression_statique);
      } },
    { target: 'vitesse_moyenne', decimals: 3, fn: function (d) {
        if (d.vitesse_mode === 'Grille de points') {
          var s = gridStats(d.vitesse_grid, d.vitesse_nb_axes, d.vitesse_nb_points);
          return (!s || s.incomplete) ? '' : s.moyenne;
        }
        var v = num(d.vitesse_directe);
        return isNaN(v) ? '' : v;
      } },
    { target: 'debit', fn: function (d, x) {
        // 2 décimales comme le Rapso (542,73) — l'arrondi à l'unité masquait l'écart au tableau INRS.
        var v = debitFromSV(exactOr(x, d, 'surface_m2'), exactOr(x, d, 'vitesse_moyenne'));
        return isNaN(v) ? '' : v;
      } },
    // Valeur recommandée par l'INRS (ED 750/ED 695) pour le transport pneumatique des poussières de bois : 20 m/s
    { target: 'vitesse_inrs_ed750', fn: function () { return 20; } },
    // Corrigé le 2026-10-03 contre 18 machines réelles (classeur Rapso réel) : sans valeur de référence
    // client ("/"), le Rapso compare la vitesse aux 20 m/s INRS — directement, sans le coefficient
    // 0,8 (18,71 m/s y est Non Satisfaisant). L'appli répondait "Impossible de se prononcer".
    { target: 'vitesse_avis', fn: function (d) {
        var v = num(d.vitesse_moyenne);
        if (isNaN(v)) return 'Impossible de se prononcer';
        var ref = num(d.vitesse_reference);
        if (!isNaN(ref)) return v >= ref * POURCENTAGE_REF ? 'Satisfaisant' : 'Non Satisfaisant';
        return v >= 20 ? 'Satisfaisant' : 'Non Satisfaisant';
      } },
    // Valeur recommandée INRS (ED 750) du débit = valeur du tableau par type de machine, comme dans
    // le Rapso. Jusqu'au 2026-10-03, ce champ recevait section × 20 m/s et la valeur du tableau était
    // rangée à tort dans debit_reference (qui est la référence fournie par le client, "/" le plus
    // souvent) — 14 écarts sur 14 machines réelles. debit_reference redevient une saisie.
    { target: 'debit_inrs_ed750', fn: function (d) {
        if (d.type_machine === '/') return '/';
        var r = machineBoisDebitRef(d.type_machine);
        return (r === undefined || r === null) ? '' : r;
      } },
    { target: 'debit_avis', fn: function (d) {
        var v = num(d.debit);
        if (isNaN(v)) return 'Impossible de se prononcer';
        var ref = num(d.debit_reference);
        if (!isNaN(ref)) return v >= ref * POURCENTAGE_REF ? 'Satisfaisant' : 'Non Satisfaisant';
        // Comparaison directe à la valeur INRS, comme pour la vitesse (aucune machine réelle ne
        // permet de trancher pour le débit : le cas entre 80 % et 100 % de la valeur n'apparaît pas).
        var inrs = num(d.debit_inrs_ed750);
        if (isNaN(inrs)) return 'Impossible de se prononcer';
        return v >= inrs ? 'Satisfaisant' : 'Non Satisfaisant';
      } },
    { target: 'conclusion_avis', fn: function (d) {
        // Conforme si vitesse ET débit satisfaisants par rapport aux préconisations INRS
        // (vitesse_avis / debit_avis calculés lors des passes précédentes)
        var va = d.vitesse_avis, db = d.debit_avis;
        if (va === 'Impossible de se prononcer' || db === 'Impossible de se prononcer' || !va || !db) {
          return 'Impossible de se prononcer';
        }
        return (va === 'Satisfaisant' && db === 'Satisfaisant') ? 'Satisfaisant' : 'Non Satisfaisant';
      } },
    // Observation et commentaire de synthèse du rapport : texte écrit par le Rapso, suivi de
    // l'observation du technicien (comparaison du 2026-10-15, Commune de Kingersheim)
    { target: 'observation_rapport', fn: function (d) { return observationRapportMAB(d); } }
  ],

  box_peinture: []
    .concat(buildBoxCaptageCalcRules(1))
    .concat(buildBoxCaptageCalcRules(2))
    .concat(buildBoxCaptageCalcRules(3))
    .concat(buildBoxCaptageCalcRules(4))
    .concat([
    { target: 'debit_extraction_box', fn: function (d) {
        var n = parseInt(d.nombre_captage, 10) || 0;
        var total = 0, any = false;
        for (var i = 1; i <= n; i++) {
          var v = num(d['captage' + i + '_debit']);
          if (!isNaN(v)) { total += v; any = true; }
        }
        return any ? Math.round(total * 10) / 10 : '';
      } },
    { target: 'volume_par_heure', decimals: 2, fn: function (d) {
        var q = num(d.debit_extraction_box), vol = num(d.volume_local);
        return (isNaN(q) || isNaN(vol) || vol === 0) ? '' : q / vol;
      } },
    { target: 'debit_minimal_50vh', fn: function (d) {
        // Formule VBA : 50 × volume du local
        var vol = num(d.volume_local);
        return isNaN(vol) ? '' : 50 * vol;
      } },
    { target: 'conclusion_renouvellement', fn: function (d) {
        // VBA : volume/heure > 50 -> Satisfaisant ; sinon Non Satisfaisant ; sinon Impossible
        var vph = num(d.volume_par_heure);
        if (isNaN(vph)) return 'Impossible de se prononcer';
        return vph > 50 ? 'Satisfaisant' : 'Non Satisfaisant';
      } },
    { target: 'avis', fn: function (d) {
        // VBA (Caller_Avis_Conclusion) : priorité Impossible > Non Satisfaisant > Satisfaisant ;
        // un champ tri-état non répondu compte comme "Impossible". ventilation_naturelle/asservissement/
        // type_ventilation sont des bascules descriptives (UserForm_BOX.bas CB_Choix_5/6/7) — une seule
        // valeur par champ vaut "Satisfaisant", le reste "Non Satisfaisant".
        var ventNat = !d.ventilation_naturelle ? null :
          (d.ventilation_naturelle === 'Présence d’ouvertures haute et basse, diamétralement opposées' ? 'Satisfaisant' : 'Non Satisfaisant');
        var asserv = !d.asservissement ? null :
          (d.asservissement === 'Ventilation mécanique asservie à la présence de l’opérateur' ? 'Satisfaisant' : 'Non Satisfaisant');
        var typeVent = !d.type_ventilation ? null :
          (d.type_ventilation === 'Le renouvellement d’air du local est assuré par un captage localisé' ? 'Satisfaisant' : 'Non Satisfaisant');
        var vals = [ventNat, asserv, typeVent, d.conclusion_renouvellement];
        var presenceSatisfaisant = false, presenceNonSatisfaisant = false, presenceImpossible = false;
        vals.forEach(function (v) {
          if (v === 'Satisfaisant') presenceSatisfaisant = true;
          else if (v === 'Non Satisfaisant') presenceNonSatisfaisant = true;
          else presenceImpossible = true;
        });
        if (presenceImpossible) return 'Impossible de se prononcer';
        if (presenceNonSatisfaisant) return 'Non Satisfaisant';
        return 'Satisfaisant';
      } }
  ]),

  locaux_charge: []
    .concat(buildLocalChargeGrilleCalcRules(1)).concat(buildLocalChargeGrilleCalcRules(2)).concat(buildLocalChargeGrilleCalcRules(3))
    .concat(buildLocalChargeGrilleCalcRules(4)).concat(buildLocalChargeGrilleCalcRules(5)).concat(buildLocalChargeGrilleCalcRules(6))
    .concat(buildLocalChargeGrilleCalcRules(7)).concat(buildLocalChargeGrilleCalcRules(8)).concat(buildLocalChargeGrilleCalcRules(9))
    .concat(buildLocalChargeGrilleCalcRules(10))
    .concat([
    { target: 'valeur_inrs', fn: function (d) {
        var list = Array.isArray(d.chargeurs) ? d.chargeurs : [];
        if (list.length === 0) return '';
        var total = 0, anyValid = false;
        list.forEach(function (c) {
          var deb = chargerDebit(c);
          if (deb !== '' && !isNaN(deb)) { total += deb; anyValid = true; }
        });
        return anyValid ? total : '';
      } },
    { target: 'debit_mesure_local', fn: function (d) {
        var total = 0, any = false;
        for (var i = 1; i <= 10; i++) {
          var v = num(d['grille' + i + '_debit_obtenu']);
          if (!isNaN(v)) { total += v; any = true; }
        }
        return any ? Math.round(total) : '';
      } },
    { target: 'avis', fn: function (d) {
        // VBA : débit mesuré >= référence × 0.8 (ou >= INRS calculé si pas de référence)
        var mes = num(d.debit_mesure_local);
        if (isNaN(mes)) return 'Impossible de se prononcer';
        var refStr = String(d.valeur_reference || '').trim();
        if (refStr !== '' && refStr !== '/') {
          var ref = num(refStr);
          if (isNaN(ref)) return 'Impossible de se prononcer';
          return mes >= ref * POURCENTAGE_REF ? 'Satisfaisant' : 'Non Satisfaisant';
        }
        var inrs = num(d.valeur_inrs);
        if (isNaN(inrs)) return 'Impossible de se prononcer';
        return mes >= inrs ? 'Satisfaisant' : 'Non Satisfaisant';
      } }
  ]),

  tts: [
    // Procédé choisi dans la liste du Rapso → famille, type, constituants, conditions et niveau V. Une fiche
    // sans choix (ancienne, ou importée du Rapso) est rattachée à sa ligne si ses quatre textes y figurent.
    { target: 'procede_choix', fn: function (d) {
        if (d.procede_choix) return d.procede_choix;
        var t = function (x) { return String(x || '').trim(); };
        if (!t(d.procede_famille)) return '';
        for (var i = 0; i < TTS_PROCEDES.length; i++) {
          var p = TTS_PROCEDES[i];
          if (p[0] === t(d.procede_famille) && p[1] === t(d.procede_type) && p[2] === t(d.procede_constituants) && p[3] === t(d.procede_conditions) &&
              (!t(d.procede_niveau_vitesse) || p[4] === t(d.procede_niveau_vitesse))) return ttsProcedeLibelle(p);
        }
        return '';
      } }
  ].concat(['procede_famille', 'procede_type', 'procede_constituants', 'procede_conditions', 'procede_niveau_vitesse'].map(function (k, i) {
    return { target: k, fn: function (d) { var p = ttsProcede(d.procede_choix); return p ? p[i] : (d[k] || ''); } };
  })).concat([
    // Rapso V31, UserForm_TTS (vérifié le 2026-12-10) : a, b, n viennent de TAB_TTS_3_17 selon le type de
    // ventilation (E1 unilatérale ou < 1/2 circonférence, E2 bilatérale ou > 1/2) et le type de cuve (C1 sans
    // dosseret ou sans écran, C2 avec) ; la vitesse V de TAB_TTS_2_17 selon le type d'aspiration et le
    // niveau V1 à V4. Une ancienne fiche sans ces choix garde les valeurs qui y avaient été tapées.
    { target: 'coef_a', fn: function (d) { var c = ttsCoefs(d); return c ? c.a : (d.coef_a || ''); } },
    { target: 'coef_b', fn: function (d) { var c = ttsCoefs(d); return c ? c.b : (d.coef_b || ''); } },
    { target: 'coef_n', fn: function (d) { var c = ttsCoefs(d); return c ? c.n : (d.coef_n || ''); } },
    { target: 'vitesse', fn: function (d) {
        var t = TTS_VITESSES[d.aspiration_type];
        if (t && d.procede_niveau_vitesse === 'Pas de ventilation obligatoire') return '/';
        var i = ['V1', 'V2', 'V3', 'V4'].indexOf(d.procede_niveau_vitesse);
        return t && i !== -1 ? t[i] : (d.vitesse || '');
      } },
    { target: 'surface_cuve', decimals: 4, fn: function (d) {
        if (d.forme_cuve === 'Circulaire') {
          var D = num(d.diametre_cuve);
          return isNaN(D) ? '' : (Math.PI * D * D) / 4;
        }
        var L = num(d.longueur_l), l = num(d.largeur_l);
        return (isNaN(L) || isNaN(l)) ? '' : L * l;
      } },
    { target: 'debit_calcule', fn: function (d) {
        // Formules VBA :
        // Rectangulaire : Qr = L·W·a·(W/(n·L))^b·V·3600
        // Circulaire   : Qc = Sc·a·(1/n)^b·V·3600
        var a = num(d.coef_a), b = num(d.coef_b), n = num(d.coef_n), V = num(d.vitesse);
        if (isNaN(a) || isNaN(b) || isNaN(n) || isNaN(V) || n === 0) return '';
        if (d.forme_cuve === 'Circulaire') {
          var Sc = num(d.surface_cuve);
          if (isNaN(Sc)) return '';
          return Sc * a * Math.pow(1 / n, b) * V * 3600;
        }
        var L = num(d.longueur_l), W = num(d.largeur_l);
        if (isNaN(L) || isNaN(W) || L === 0) return '';
        return L * W * a * Math.pow(W / (n * L), b) * V * 3600;
      } },
    // Qr/10 et So × V : seulement sous couvercle, enveloppante et tunnel (cases noircies dans le Rapso pour
    // l'aspiration latérale).
    { target: 'debit_qr10', fn: function (d) {
        var q = num(d.debit_calcule);
        return isNaN(q) || d.aspiration_type === TTS_LATERALE ? '' : q / 10;
      } },
    { target: 'debit_so', fn: function (d) {
        var so = num(d.surface_ouvertures), v = num(d.vitesse);
        return (isNaN(so) || isNaN(v) || d.aspiration_type === TTS_LATERALE) ? '' : so * v * 3600;
      } },
    { target: 'debit_min_inrs', fn: function (d) {
        // Rapso (Caller_Debit_Minimal_Preconise) : aspiration latérale sur cuve ouverte → Qr (ou Qc), SANS
        // division par 10 (l'appli divisait par 10 jusqu'au 2026-12-10 : minimum dix fois trop bas) ;
        // autres aspirations → le plus grand de So × V × 3600 et Qr/10, les deux étant nécessaires.
        if (d.aspiration_type === TTS_LATERALE) { var q = num(d.debit_calcule); return isNaN(q) ? '' : q; }
        var qr10 = num(d.debit_qr10), so = num(d.debit_so);
        return isNaN(so) || isNaN(qr10) ? '' : Math.max(so, qr10);
      } },
    { target: 'masse_volumique', decimals: 3, fn: function (d) {
        return masseVolumique(d.temperature_conduit, d.pression_statique);
      } },
    { target: 'surface_totale_fentes', decimals: 4, fn: function (d) {
        var n = num(d.nb_fentes), L = num(d.longueur_fente), l = num(d.largeur_fente);
        return (isNaN(n) || isNaN(L) || isNaN(l)) ? '' : n * L * l;
      } },
    { target: 'debit_mesure_fentes', fn: function (d) {
        var s = num(d.surface_totale_fentes), v = num(d.vitesse_fentes);
        return (isNaN(s) || isNaN(v)) ? '' : s * v * 3600;
      } },
    { target: 'avis_fentes', fn: function (d) {
        var mes = num(d.debit_mesure_fentes);
        if (isNaN(mes)) return 'Impossible de se prononcer';
        var refStr = String(d.debit_reference_fentes || '').trim();
        if (refStr !== '' && refStr !== '/') {
          var ref = num(refStr);
          if (isNaN(ref)) return 'Impossible de se prononcer';
          return mes >= ref * POURCENTAGE_REF ? 'Satisfaisant' : 'Non Satisfaisant';
        }
        var inrs = num(d.debit_min_inrs);
        if (isNaN(inrs)) return 'Impossible de se prononcer';
        return mes >= inrs ? 'Satisfaisant' : 'Non Satisfaisant';
      } },
    // Mesure dans le conduit (Rapso, Caller_Conclusion_General) : débit de référence s'il y en a un (80 %),
    // sinon le débit minimum préconisé. Avant le 2026-12-10, l'appli exigeait les deux à la fois.
    { target: 'avis_conduit', fn: function (d) {
        var mes = num(d.debit_mesure);
        if (isNaN(mes)) return 'Impossible de se prononcer';
        var refStr = String(d.debit_reference || '').trim();
        if (refStr !== '' && refStr !== '/') {
          var ref = num(refStr);
          return isNaN(ref) ? 'Impossible de se prononcer' : (mes >= ref * POURCENTAGE_REF ? 'Satisfaisant' : 'Non Satisfaisant');
        }
        var min = num(d.debit_min_inrs);
        if (isNaN(min)) return 'Impossible de se prononcer';
        return mes >= min ? 'Satisfaisant' : 'Non Satisfaisant';
      } },
    // Avis global (Rapso TextBox5) : celui de la seule mesure faite ; les deux mesures faites (cas que le
    // Rapso laisse sans avis) → le moins bon des deux.
    { target: 'avis', fn: function (d) {
        var modes = Array.isArray(d.mesure_mode) ? d.mesure_mode : [];
        var fentes = modes.indexOf('Mesure dans les ouvertures') !== -1, conduit = modes.indexOf('Mesure dans le conduit') !== -1;
        if (!fentes && !conduit) { conduit = !isNaN(num(d.debit_mesure)); fentes = !conduit && !isNaN(num(d.debit_mesure_fentes)); }
        var avis = [];
        if (conduit) avis.push(d.avis_conduit);
        if (fentes) avis.push(d.avis_fentes);
        if (!avis.length || avis.some(function (a) { return !a || a === 'Impossible de se prononcer'; })) return 'Impossible de se prononcer';
        return avis.indexOf('Non Satisfaisant') !== -1 ? 'Non Satisfaisant' : 'Satisfaisant';
      } }
  ]),

  installations_diverses: [
    { target: 'vt_inrs', fn: function (d) {
        return HOTTE_POLLUANTS[d.vt_type_polluant] || '';
      } },
    { target: 'vpe_inrs', fn: function (d) {
        return EQUIP_VPE_INRS[d.vpe_conditions_dispersion] || '';
      } },
    { target: 'avis_vpe', fn: function (d) {
        var mesures = Array.isArray(d.mesures_choisies) ? d.mesures_choisies : [];
        if (mesures.indexOf("Vitesse au point d'émission") === -1) return '';
        return avisVpeEquip(d.vpe_mesuree, d.vpe_reference, d.vpe_inrs);
      } },
    { target: 'avis_vt', fn: function (d) {
        var mesures = Array.isArray(d.mesures_choisies) ? d.mesures_choisies : [];
        if (mesures.indexOf('Vitesse de transport') === -1) return '';
        return avisTransport(d.vt_mesuree, d.vt_reference, d.vt_inrs);
      } },
    { target: 'masse_volumique', decimals: 3, fn: function (d) {
        return masseVolumique(d.temperature_conduit, d.pression_statique);
      } },
    { target: 'debit_vt', decimals: 0, fn: function (d) {
        // Débit dans le conduit de transport, comme le Rapso : surface × vitesse mesurée × 3600.
        var v = debitFromSV(surfaceSection(d.forme_section, d.diametre_cote1, d.cote2), d.vt_mesuree);
        return isNaN(v) ? '' : v;
      } },
    { target: 'avis', fn: function (d) {
        var mesures = Array.isArray(d.mesures_choisies) ? d.mesures_choisies : [];
        var avis = [];
        if (mesures.indexOf("Vitesse au point d'émission") !== -1) avis.push(d.avis_vpe);
        if (mesures.indexOf('Vitesse de transport') !== -1 && d.avis_vt !== '/') avis.push(d.avis_vt);
        avis = avis.filter(function (a) { return a; });
        if (avis.length === 0) return '';
        if (avis.some(function (a) { return a === 'Impossible de se prononcer'; })) return 'Impossible de se prononcer';
        if (avis.some(function (a) { return a === 'Non Satisfaisant'; })) return 'Non Satisfaisant';
        return 'Satisfaisant';
      } }
  ],

  bras_aspiration: [
    // Vitesse de captage imposée par la condition de dispersion choisie (liste du Rapso, comme
    // « Condition de Polluant_2 ») ; condition absente ou « Gaz et vapeurs » : saisie du technicien gardée
    { target: 'vitesse_captage', decimals: 2, fn: function (d) {
        var v = BOA_VITESSE_CAPTAGE[d.conditions_dispersion];
        return typeof v === 'number' ? v : NaN;
      } },
    { target: 'surface_bouche', decimals: 4, fn: function (d) {
        var s = surfaceBoucheBOA(d);
        return isNaN(s) ? '' : s;
      } },
    { target: 'debit_calcule', decimals: 0, fn: function (d) {
        // VBA : débit = surface bouche × vitesse moyenne × 3600, arrondi à l'unité (comme le Rapso).
        // Surface recalculée en pleine précision plutôt que relue depuis surface_bouche (arrondie à
        // 4 décimales pour l'affichage) : sur une petite bouche (Ø 5 cm, 0,00196 m² arrondi à 0,0020)
        // l'arrondi faussait le débit de ~2 % — écart trouvé le 2026-10-03 contre les classeurs Rapso.
        // Vitesse mesurée dans le conduit (Rapso « Localisation du point de mesure » = Conduit) : débit sur
        // la section du conduit ; la distance de captage reste calculée sur la surface de la bouche.
        var s = d.localisation_point_mesure === 'Conduit' ? Math.PI * Math.pow(num(d.diametre_conduit) / 200, 2) : surfaceBoucheBOA(d);
        var v = num(d.vitesse_moyenne);
        return (isNaN(s) || isNaN(v)) ? '' : s * v * 3600;
      } },
    { target: 'distance_max_captage', decimals: 0, fn: function (d) {
        // Formules INRS de captage ponctuel (liste des 4 types de bouche du Rapso, feuille LISTE) :
        //   sans collerette                    Q = Vc × (10x² + A)
        //   avec collerette                    Q = 0,75 × Vc × (10x² + A)
        //   sans collerette reposant sur un plan Q = Vc × (5x² + A)
        //   avec collerette reposant sur un plan Q = 0,75 × Vc × (5x² + A)
        //   =>  x = √((Q / (f·Vc) − A) / n)   (Q en m³/s, A en m², x en m — converti en cm)
        // Q = débit ARRONDI à l'unité, comme le VBA (sinon 9,49 cm au lieu de 9,50 → 9 au lieu de 10).
        // Vérifié le 2026-10-03 sur 71 bras réels : jusque-là seul le cas "sans collerette" était
        // implémenté (ex. Ø 25 cm avec collerette à 8,4 m/s : 28 cm au lieu de 32). "Sans collerette
        // reposant sur un plan" n'apparaît dans aucun classeur réel : formule INRS par analogie.
        var s = surfaceBoucheBOA(d), vc = num(d.vitesse_captage), q = num(d.debit_calcule);
        if (isNaN(s) || isNaN(q) || isNaN(vc) || vc === 0) return '';
        var tb = d.type_bouche || '';
        var f = /^Avec collerette/.test(tb) ? 0.75 : 1;
        var n = /reposant sur un plan/.test(tb) ? 5 : 10;
        var inner = (Math.round(q) / 3600 / (f * vc) - s) / n;
        if (inner < 0) return 0;
        return Math.sqrt(inner) * 100;
      } },
    { target: 'conclusion_distance', fn: function (d) {
        // VBA Caller_Conclusion_BOA : Recyclage = Oui force systématiquement Non Satisfaisant (non-respect
        // du code du travail pour le recyclage), quelle que soit la distance de captage mesurée.
        if (d.recyclage === 'Oui') return 'Non Satisfaisant';
        var dmax = num(d.distance_max_captage), dutil = num(d.distance_utilisation);
        // Mesure incomplète : le Rapso affiche "Impossible de se prononcer" (vérifié 2026-10-03), mais
        // on laisse vide tant que rien n'a été mesuré pour ne pas marquer "en cours" une fiche vierge.
        if (isNaN(dmax) || isNaN(dutil)) {
          return (d.vitesse_moyenne || d.distance_utilisation) ? 'Impossible de se prononcer' : '';
        }
        // Comparaison stricte à la distance max arrondie, comme le Rapso : une distance d'utilisation
        // égale à la distance max est Non Satisfaisante (2 cas réels sur 2, 2026-10-03).
        return dutil < dmax ? 'Satisfaisant' : 'Non Satisfaisant';
      } },
    { target: 'evolution_pct', decimals: 1, fn: function (d) {
        var prev = num(d.debit_precedent), cur = num(d.debit_calcule);
        return (isNaN(prev) || isNaN(cur) || prev === 0) ? '' : ((cur - prev) / prev) * 100;
      } }
  ],

  sorbonnes: [
    { target: 'h_mm', fn: function (d) {
        if (d.annee_construction === 'Avant janvier 2005 - Norme XP X15-203 (h=400mm)') return 400;
        if (d.annee_construction === 'Après janvier 2005 - Norme NF EN 14175-4 (h=500mm)') return 500;
        var v = num(d.h_mm_autre);
        return isNaN(v) ? '' : v;
      } },
    { target: 'surface_ouverture', decimals: 3, fn: function (d) {
        var l = num(d.largeur_mm), h = num(d.h_mm);
        if (isNaN(l) || isNaN(h)) return '';
        return (l / 1000) * (h / 1000);
      } },
    { target: 'nb_colonnes', fn: function (d) {
        var l = num(d.largeur_mm);
        if (isNaN(l)) return '';
        // Bandes du schéma INRS ED795 (nombre de colonnes de points selon la largeur de l'ouverture)
        if (l <= 610) return 2;
        if (l <= 1010) return 3;
        if (l <= 1410) return 4;
        if (l <= 1810) return 5;
        if (l <= 2210) return 6;
        return 7;
      } },
    { target: 'nb_lignes', fn: function () { return 3; } },
    { target: 'espace_horizontal', decimals: 2, fn: function (d) {
        var l = num(d.largeur_mm), n = num(d.nb_colonnes);
        if (isNaN(l) || isNaN(n) || n <= 1) return '';
        return (l - 200) / (n - 1);
      } },
    { target: 'espace_vertical', decimals: 2, fn: function (d) {
        var h = num(d.h_mm);
        if (isNaN(h)) return '';
        return (h - 200) / 2;
      } },
    { target: 'vitesse_min_mesuree', decimals: 2, fn: function (d) {
        var s = gridStats(d.grille, d.nb_lignes, d.nb_colonnes);
        return (!s || s.incomplete) ? '' : s.min;
      } },
    { target: 'vitesse_moy_mesuree', decimals: 2, fn: function (d) {
        var s = gridStats(d.grille, d.nb_lignes, d.nb_colonnes);
        return (!s || s.incomplete) ? '' : s.moyenne;
      } },
    { target: 'debit_mesure', fn: function (d) {
        // Vitesse moyenne NON arrondie, comme le Rapso (0,2733 et non 0,27 : 1 à 2 % d'écart de débit
        // trouvé le 2026-10-03 sur 2 sorbonnes réelles).
        var s = gridStats(d.grille, d.nb_lignes, d.nb_colonnes);
        var v = (s && !s.incomplete) ? debitFromSV(d.surface_ouverture, s.moyenne) : NaN;
        return isNaN(v) ? '' : v;
      } },
    { target: 'vitesse_min_avis_reference', fn: function (d) { return avisSorbonneRef(d.vitesse_min_mesuree, d.vitesse_min_reference); } },
    // Seuil normatif de la vitesse minimale : 0,4 m/s pour TOUTES les sorbonnes, avant comme après
    // 2005, modifiable par le technicien — fidèle au Rapso V29 (UserForm_SORBONNE : la case "Valeurs
    // norme" vaut 0,4 par défaut et le choix de l'année ne change que la hauteur d'ouverture ; 4
    // sorbonnes "après 2005" réelles sur 4 l'appliquent). Décision de Quentin le 2026-10-03, qui
    // annule la restriction "avant 2005 uniquement" du 2026-09-18 (fondée sur le guide ED 795) :
    // l'appli reproduit le Rapso, la DT pourra faire évoluer la règle ensuite.
    { target: 'vitesse_min_norme_valeur', fn: function (d) {
        var v = String(d.vitesse_min_norme_valeur === undefined ? '' : d.vitesse_min_norme_valeur).trim();
        return v === '' ? '0,4' : v;
      } },
    { target: 'vitesse_min_avis_norme', fn: function (d) {
        var mes = num(d.vitesse_min_mesuree), seuil = num(d.vitesse_min_norme_valeur);
        if (isNaN(mes) || isNaN(seuil)) return '';
        return mes >= seuil ? 'Satisfaisant' : 'Non Satisfaisant';
      } },
    { target: 'vitesse_moy_avis_reference', fn: function (d) { return avisSorbonneRef(d.vitesse_moy_mesuree, d.vitesse_moy_reference); } },
    { target: 'debit_avis_reference', fn: function (d) { return avisSorbonneRef(d.debit_mesure, d.debit_reference); } }
  ],

  cabines_peinture: [
    { target: 'masse_volumique', decimals: 3, fn: function (d) {
        return masseVolumique(d.temperature_conduit, d.pression_statique);
      } },
    { target: 'vitesse_moyenne_grille', decimals: 3, fn: function (d) {
        var s = gridStats(d.vitesse_grid, d.vitesse_nb_axes, d.vitesse_nb_points);
        if (!s || s.incomplete) return '';
        return s.moyenne;
      } },
    // Retour terrain du 2026-11-27 : vitesses et débit de la cabine vide n'étaient pas calculés.
    // Comme le Rapso (UserForm_CDP, l. 7022-7036) : grille complète -> vitesse moyenne et minimale
    // reprises dans « Valeur mesurée » (2 décimales) ; débit = 3600 × vitesse moyenne × largeur ×
    // longueur (fosse : largeur prise à 1 m). Grille vide : la vitesse saisie reste et sert au débit.
    // NaN = rien à calculer : la saisie du technicien est conservée.
    { target: 'v1_mesuree', decimals: 2, fn: function (d) {
        var s = gridStats(d.vitesse_grid, d.vitesse_nb_axes, d.vitesse_nb_points);
        return (cdpVide(d) && s && !s.incomplete) ? s.moyenne : NaN;
      } },
    { target: 'v2_mesuree', decimals: 2, fn: function (d) {
        var s = gridStats(d.vitesse_grid, d.vitesse_nb_axes, d.vitesse_nb_points);
        return (cdpVide(d) && s && !s.incomplete) ? s.min : NaN;
      } },
    { target: 'debit_mesure', fn: function (d) { return cdpDebitCabineVide(d); } },
    // Bloc « avec le véhicule ou l'encombrant » (Rapso, UserForm_CDP : Nb_Cas 10 / 12-14-16 / 14 points)
    { target: 'avec_nb_points', fn: function (d) { return String(cdpNbPointsAvec(d) || ''); } },
    { target: 'avec_nb_lignes', fn: function (d) { var g = cdpGrilleAvec(d); return g ? String(g[0]) : ''; } },
    { target: 'avec_nb_colonnes', fn: function (d) { var g = cdpGrilleAvec(d); return g ? String(g[1]) : ''; } },
    { target: 'avec_v_moy', decimals: 2, fn: function (d) {
        var s = cdpGrilleAvec(d) && gridStats(d.avec_grid, d.avec_nb_lignes, d.avec_nb_colonnes);
        return (!s || s.incomplete) ? '' : s.moyenne;
      } },
    { target: 'avec_v_min', decimals: 2, fn: function (d) {
        var s = cdpGrilleAvec(d) && gridStats(d.avec_grid, d.avec_nb_lignes, d.avec_nb_colonnes);
        return (!s || s.incomplete) ? '' : s.min;
      } },
    { target: 'avec_moy_avis', fn: function (d) { return cdpAvec(d) ? avisVitesse(d.avec_v_moy, d.avec_moy_reference, d.avec_moy_reco) : ''; } },
    { target: 'avec_min_avis', fn: function (d) { return cdpAvec(d) ? avisVitesse(d.avec_v_min, d.avec_min_reference, d.avec_min_reco) : ''; } },
    { target: 'v1_avis', fn: function (d) {
        if (!cdpVide(d)) return ''; // voiture ou camion où l'on ne peint que des véhicules : pas de cabine vide
        return avisVitesse(d.v1_mesuree, d.v1_reference, d.v1_valeur_recommandee);
      } },
    { target: 'v2_avis', fn: function (d) {
        if (d.v2_active !== 'Oui' || !cdpVide(d)) return '';
        return avisVitesse(d.v2_mesuree, d.v2_reference, d.v2_valeur_recommandee);
      } },
    { target: 'debit_avis', fn: function (d) {
        // Le Rapso écrit "Sans Objet" (et non le libellé long des sorbonnes) quand il n'y a pas de
        // débit de référence — vérifié sur 4 cabines réelles le 2026-10-03.
        var a = avisSorbonneRef(d.debit_mesure, d.debit_reference);
        return /^Sans Objet/.test(a) ? 'Sans Objet' : a;
      } },
    { target: 'conclusion', fn: function (d) {
        // Fidèle à Caller_Conclusion_CDP (VBA, UserForm_CDP) : l'avis global agrège aussi l'avis
        // débit (Tbx_Debit_1_3/2_3), pas seulement les avis de vitesse. Débit non mesuré = "Impossible
        // de se prononcer", même si les vitesses sont renseignées (2 cabines réelles sur 2, 2026-10-03).
        // Voiture, camion, encombrant : les avis du bloc « avec » comptent aussi ; la cabine vide ne compte
        // que si elle est à mesurer (Caller_Conclusion_CDP : Tbx_Cab_4/8 puis Tbx_Cab_Vide_1_4/1_8).
        var mesure = (cdpVide(d) && d.v1_mesuree) || (cdpAvec(d) && d.avec_v_moy);
        if (mesure && String(d.debit_mesure || '').trim() === '') return 'Impossible de se prononcer';
        var avis = [d.debit_avis];
        if (cdpVide(d)) avis.push(d.v1_avis);
        if (cdpAvec(d)) avis.push(d.avec_moy_avis, d.avec_min_avis);
        if (d.v2_active === 'Oui' && cdpVide(d)) avis.push(d.v2_avis);
        avis = avis.filter(function (a) { return a; });
        if (avis.length === 0) return '';
        if (avis.some(function (a) { return a === 'Impossible de se prononcer'; })) return 'Impossible de se prononcer';
        if (avis.some(function (a) { return a === 'Non Satisfaisant'; })) return 'Non Satisfaisant';
        return 'Satisfaisant';
      } }
  ],

  torches_aspirantes: []
    .concat(buildTorcheRowCalcRules(1)).concat(buildTorcheRowCalcRules(2)).concat(buildTorcheRowCalcRules(3))
    .concat(buildTorcheRowCalcRules(4)).concat(buildTorcheRowCalcRules(5)).concat(buildTorcheRowCalcRules(6))
    .concat(buildTorcheRowCalcRules(7)).concat(buildTorcheRowCalcRules(8)).concat(buildTorcheRowCalcRules(9))
    .concat(buildTorcheRowCalcRules(10))
    .concat([
    { target: 'total_debit', fn: function (d) {
        // ⚠️ BUG CORRIGÉ (2026-09-19) : bouclait sur 1..10 sans tenir compte de nombre_points_mesure,
        // contrairement au même patron pour box_peinture (buildBoxCaptageCalcRules, ci-dessus) qui
        // borne sa boucle sur nombre_captage. Résultat : baisser le nombre de points après avoir
        // rempli des points au-delà (ex. 5 → 2) les masquait du wizard (torchePointShowIf) mais leurs
        // valeurs restaient comptées dans le total, sans que le technicien puisse s'en rendre compte.
        // Non répondu (undefined/'') => 10, pour rester cohérent avec torchePointShowIf qui affiche
        // tous les points tant que le technicien n'a pas choisi de valeur.
        var n = d.nombre_points_mesure ? (parseInt(d.nombre_points_mesure, 10) || 0) : 10;
        var total = 0, any = false;
        for (var i = 1; i <= n; i++) {
          var v = num(d['torche' + i + '_debit']);
          if (!isNaN(v)) { total += v; any = true; }
        }
        return any ? Math.round(total) : '';
      } },
    { target: 'note_reference', fn: function (d) {
        // Avis global = pire des constats des points de mesure renseignés (mêmes règles que
        // conclusionHotte / avis des Box préparation peinture) — sert de colonne "avis" pour la
        // synthèse du contrôle (export Word).
        var n = d.nombre_points_mesure ? (parseInt(d.nombre_points_mesure, 10) || 0) : 10;
        var avis = [];
        for (var i = 1; i <= n; i++) {
          if (!isNaN(num(d['torche' + i + '_debit']))) {
            avis.push(d['torche' + i + '_constat']);
          }
        }
        if (avis.length === 0) return '';
        if (avis.some(function (a) { return !a || a === 'Impossible de se prononcer'; })) return 'Impossible de se prononcer';
        if (avis.some(function (a) { return a === 'Non Satisfaisant'; })) return 'Non Satisfaisant';
        return 'Satisfaisant';
      } }
  ]),

  hottes: [
    { target: 'vpe_min', fn: function (d) {
        var s = gridStats(d.vpe_grid, d.vpe_nb_points_hauteur, d.vpe_nb_points_largeur);
        if (!s) return NaN;
        return s.incomplete ? '' : s.min;
      } },
    { target: 'vpe_moyenne', fn: function (d) {
        var s = gridStats(d.vpe_grid, d.vpe_nb_points_hauteur, d.vpe_nb_points_largeur);
        if (!s) return NaN;
        return s.incomplete ? '' : s.moyenne;
      } },
    { target: 'vpe_debit', fn: function (d) {
        // VBA : (Largeur/100) × (Hauteur/100) × Vmoyenne × 3600, avec la moyenne NON arrondie
        // (vpe_moyenne est arrondie à 2 décimales pour l'affichage : 0,29 au lieu de 0,2936 donnait
        // 1 % d'écart de débit — trouvé le 2026-10-03 contre un classeur Rapso réel).
        var s = gridStats(d.vpe_grid, d.vpe_nb_points_hauteur, d.vpe_nb_points_largeur);
        var L = num(d.vpe_largeur_cm), H = num(d.vpe_hauteur_cm), V = (s && !s.incomplete) ? s.moyenne : NaN;
        return (isNaN(L) || isNaN(H) || isNaN(V)) ? NaN : (L / 100) * (H / 100) * V * 3600;
      } },
    { target: 'vpe_min_inrs', fn: function () { return HOTTE_VPE_MIN_INRS; } },
    { target: 'vpe_moy_inrs', fn: function () { return HOTTE_VPE_MOY_INRS; } },
    { target: 'avis_vpe_min', fn: function (d) {
        if (num(d.vpe_min) !== num(d.vpe_min)) return '';
        return avisVitesse(d.vpe_min, d.vpe_min_reference, d.vpe_min_inrs);
      } },
    { target: 'avis_vpe_moy', fn: function (d) {
        if (num(d.vpe_moyenne) !== num(d.vpe_moyenne)) return '';
        return avisVitesse(d.vpe_moyenne, d.vpe_moy_reference, d.vpe_moy_inrs);
      } },
    { target: 'vt_inrs', fn: function (d) {
        return HOTTE_POLLUANTS[d.vt_type_polluant] || '';
      } },
    { target: 'avis_vt', fn: function (d) {
        return avisTransport(d.vt_mesuree, d.vt_reference, d.vt_inrs);
      } },
    { target: 'conclusion', fn: function (d) {
        return conclusionHotte(d);
      } }
  ]
};

// Champs qui sont la cible d'un calcul (pour affichage "auto")
var COMPUTED_FIELDS = {};
Object.keys(CALC_RULES).forEach(function (typeId) {
  COMPUTED_FIELDS[typeId] = {};
  CALC_RULES[typeId].forEach(function (r) { COMPUTED_FIELDS[typeId][r.target] = true; });
});

function isComputedField(typeId, key) {
  return !!(COMPUTED_FIELDS[typeId] && COMPUTED_FIELDS[typeId][key]);
}

// Applique toutes les règles du type ; passe en plusieurs itérations
// pour propager les calculs en chaîne (surface -> débit -> volume/heure)
// `exact` (2e argument des fn) garde chaque résultat numérique en PLEINE précision, pour les calculs
// en chaîne : inst.data ne reçoit que la valeur arrondie pour l'affichage. Ajouté le 2026-10-03 après
// comparaison aux classeurs Rapso réels : un débit calculé depuis une surface arrondie à 4 décimales
// (Ø 10 cm : 0,0079 au lieu de 0,007854) était faux de 0,6 %, et davantage sur les petites sections.
function exactOr(x, d, key) {
  return (x && typeof x[key] === 'number') ? x[key] : num(d[key]);
}

// Champs du type que seule l'appli remplit (type « computed »)
var _champsSeulsCalcules = {};
function champSeulCalcule(typeId, key) {
  if (!_champsSeulsCalcules[typeId]) {
    var t = (typeof getInstallationType === 'function') ? getInstallationType(typeId) : null, c = {};
    if (!t) return false;
    t.fields.forEach(function (f) { if (f.type === 'computed') c[f.key] = true; });
    _champsSeulsCalcules[typeId] = c;
  }
  return !!_champsSeulsCalcules[typeId][key];
}

// Rien à calculer (mesure effacée ou « / ») : l'ancien résultat ne doit pas rester (audit du 2026-12-24 :
// vitesse mise à « / », le débit et « Satisfaisant » restaient affichés et partaient au rapport).
// Champ que le technicien peut aussi remplir (cabines, bras) : effacé seulement si sa valeur venait du
// calcul (inst.data._auto) ; une valeur tapée à la main est gardée.
function calculEffacer(typeId, data, key) {
  if (champSeulCalcule(typeId, key)) {
    if (data[key] !== undefined && data[key] !== '') data[key] = '';
  } else if (data._auto && data._auto[key] !== undefined) {
    if (data[key] === data._auto[key]) data[key] = '';
    delete data._auto[key];
    if (!Object.keys(data._auto).length) delete data._auto;
  }
}

function applyCalculations(typeId, inst) {
  var rules = CALC_RULES[typeId];
  if (!rules) return;
  var exact = {};
  for (var pass = 0; pass < 3; pass++) {
    rules.forEach(function (r) {
      var v = r.fn(inst.data, exact);
      if (typeof v === 'string') {
        inst.data[r.target] = v;
        delete exact[r.target];
      } else if (!isNaN(v) && isFinite(v)) {
        exact[r.target] = v;
        var dec = (r.decimals !== undefined) ? r.decimals : 2;
        var f = Math.pow(10, dec);
        inst.data[r.target] = String(Math.round(v * f) / f);
        if (!champSeulCalcule(typeId, r.target)) {
          if (!inst.data._auto) inst.data._auto = {};
          inst.data._auto[r.target] = inst.data[r.target];
        }
      } else {
        calculEffacer(typeId, inst.data, r.target);
        delete exact[r.target];
      }
    });
  }
}

console.log('✓ Calculs chargés (' + Object.keys(CALC_RULES).length + ' types avec formules)');
