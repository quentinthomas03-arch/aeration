// phrase.js - Une phrase remplit une fiche (v3.0)
//
// « Bureau 12, bâtiment A, 45 m³, 2 personnes, double flux, soufflage 60, extraction 55 » : l'appli trouve le
// type, le nom, le lieu et range chaque valeur dans sa case. On écrit, ou on dicte avec le micro du clavier du
// téléphone. L'analyse se fait sur l'appareil : elle marche sans réseau et rien n'est envoyé.
//
// Règles :
//  - rien n'est enregistré avant d'avoir été montré (aperçu au fil de la frappe) puis validé d'un toucher ;
//  - un avis n'est jamais déduit ; seule une phrase de la liste du champ, dite telle quelle, est reprise ;
//  - ce qui n'est pas compris est affiché, et gardé dans la note de la fiche (hors rapport) ;
//  - une valeur « N-1 » ou « l'an dernier » n'est jamais prise pour une mesure du jour.
// Une ligne = une installation : plusieurs lignes créent plusieurs fiches.

// ————————————————————————————————————————————
// Lecture de la phrase
// ————————————————————————————————————————————

// Mots qui désignent un type. p = 1 : mot de local, cède la place à un équipement cité dans la même phrase.
var PHR_TYPES = [
  ['sorbonnes', 'sorbonnes?'], ['hottes', 'hottes?'], ['bras_aspiration', 'bras(?: aspirants?| d.aspiration| articules?)?'],
  ['cabines_peinture', 'cabines?(?: de)? peinture'], ['box_peinture', 'box(?: de)?(?: preparation)?(?: de)?(?: peinture)?|labo(?:ratoire)?(?: de)? peinture'],
  ['torches_aspirantes', 'torches?(?: aspirantes?)?'], ['locaux_charge', 'loca(?:l|ux) de charge|charge de batteries'],
  ['tts', 'traitement de surface|tts|cuves?|bains?'], ['gaz_echappement', 'gaz d.echappement|(?:extracteur|captage) d.echappement|pots? d.echappement'],
  ['menuiserie_bis', 'raboteuses?|degauchisseuses?|scies?|toupies?|tenonneuses?|deligneuses?|plaqueuses?|ponceuses?|tronconneuses?|machines? a bois'],
  ['menuiserie', 'depoussiereurs?|menuiserie|reseau bois|silo a copeaux'], ['decapage', 'decapage|grenaillage|grenailleuses?|sableuses?|sablage'],
  ['fluide_coupe', 'centres? d.usinage|fraiseuses?|rectifieuses?|tours? (?:cn|numeriques?|a commande numerique)|machines?.outils?'],
  ['poste_solvant', 'fontaines?(?: de degraissage| a solvants?)?|postes? (?:manuels? )?(?:aux? |de )?solvants?'],
  ['cta', 'cta|centrales?(?: de)? traitement d.air|centrales? d.air'], ['extracteur', 'extracteurs?|tourelles?(?: d.extraction)?|caissons? d.extraction'],
  ['locaux_fumeurs', 'loca(?:l|ux) fumeurs?|fumoirs?'], ['recyclage', 'recyclage de l.air|recyclage'],
  ['local_specifique', 'loca(?:l|ux) a pollution specifique'],
  ['sanitaires', 'sanitaires?|toilettes|wc|vestiaires?|douches?', 1],
  ['bureaux', 'bureaux?|open.?spaces?|salles?|refectoires?|cantines?|accueil|secretariat|ateliers?|magasins?|locaux|local|infirmerie|hall', 1]
];

var PHR_NB = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10 };
var PHR_NUM = '(\\d{1,3}(?:[ \\u202f\\u00a0]\\d{3})+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?)(?!\\d|[.,]\\d)';
var PHR_CPT = '(\\d+|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)';
var PHR_U = '(?: ?(m3 ?\\/ ?h|m³ ?\\/ ?h|m(?:etres?)? cubes? (?:par |a l.)?heures?|metres? (?:par |a la )?secondes?|m ?\\/ ?s|m3|m³|m(?:etres?)? cubes?|millimetres?|centimetres?|metres?|mm|cm|m|pascals?|pa|degres?|°c|°|%)(?![a-z0-9³\\/]))?';
var PHR_LIEN = '(?: ?(?:de|du|d\'|a|est|en|au|la|le|total|totale|mesuree?|moyenne|moyen|:|=))* ?';
var PHR_COMPTES = '(?! ?(?:personnes?|occupants?|travailleurs?|salaries?|(?:bouches?|grilles?)(?! (?:en|sont|est|a|propres?|sales?|encrassees?) ?)|wc|toilettes|urinoirs?|lavabos?|douches?|machines?|x|×|\\*)(?![a-z]))';
var PHR_VIDES = /^(?:de|du|des|d|la|le|les|l|a|au|aux|en|et|avec|un|une|est|sont|il|y|on|pour|dans|sur|par|mesure|mesuree|mesures|valeur|debit|vitesse|environ|soit|fait|total|moyenne|m3|h|c|ventilation|type|s|n|numero|pas)$/;

function phrNorm(s) {
  return String(s).toLowerCase().split('').map(function (c) { return c === '’' ? '\'' : c === '\n' ? ';' : (c.normalize('NFD')[0] || c); }).join('');
}

function phrFamille(u) {
  if (!u) return null;
  u = u.replace(/\s/g, '');
  if (/^m(3|³|(etres?)?cubes?)(\/h|(par|al.)?heures?)$/.test(u)) return { f: 'deb' };
  if (/^(m\/s|metres?(par|ala)?secondes?)$/.test(u)) return { f: 'vit' };
  if (/^m(3|³|(etres?)?cubes?)$/.test(u)) return { f: 'vol' };
  if (/^(mm|millimetres?)$/.test(u)) return { f: 'long', k: 1 };
  if (/^(cm|centimetres?)$/.test(u)) return { f: 'long', k: 10 };
  if (/^(m|metres?)$/.test(u)) return { f: 'long', k: 1000 };
  if (/^pa/.test(u)) return { f: 'pa' };
  if (u === '%') return { f: 'pct' };
  return { f: 'temp' };
}
function phrFamilleChamp(f) {
  var l = phrNorm(f.label), m = /\((m³\/h|m3\/h|m\/s|m³|mm|cm|m|pa|%|°c)\)/.exec(l);
  return m ? phrFamille(m[1]) : null;
}

function phrFr(n) { return String(Math.round(n * 10000) / 10000).replace('.', ','); }

// Valeur à écrire dans la case, dans son unité ; null si l'unité dite n'est pas la sienne
function phrConvertir(brut, u, f) {
  var txt = String(brut).replace(/[ \u202f\u00a0]/g, '').replace('.', ','), dit = phrFamille(u), attendu = phrFamilleChamp(f);
  if (!dit || !attendu) return txt;
  if (dit.f !== attendu.f) return null;
  return dit.f === 'long' && dit.k !== attendu.k ? phrFr(parseFloat(txt.replace(',', '.')) * dit.k / attendu.k) : txt;
}

// Type désigné par la phrase : { id, i, long }
function phrType(n, imposes) {
  var mieux = null;
  PHR_TYPES.forEach(function (t) {
    if (imposes && imposes.indexOf(t[0]) === -1) return;
    var m = new RegExp('(^|[^a-z])(' + t[1] + ')(?![a-z])').exec(n);
    if (!m) return;
    var x = { id: t[0], i: m.index + m[1].length, long: m[2].length, p: t[2] || 0 };
    // « 3 WC » dans un vestiaire, « scie 2 » dans l'atelier : l'équipement l'emporte sur le local, puis le premier cité
    if (!mieux || x.p < mieux.p || (x.p === mieux.p && (x.i < mieux.i || (x.i === mieux.i && x.long > mieux.long)))) mieux = x;
  });
  return mieux;
}

// texte -> { typeId, nom, valeurs: [{ key, v }], reste }. ctx = { typeId (imposé), data (fiche ouverte), mission }
function phrAnalyser(texte, ctx) {
  ctx = ctx || {};
  var src = String(texte || '').replace(/z[ée]ro ?virgule/gi, '0 virgule').replace(/(\d) ?virgule ?(\d)/gi, '$1,$2').trim();
  var n = phrNorm(src), pris = [], m = ctx.mission || null;
  var trouve = phrType(n, ctx.typeId ? [ctx.typeId] : null), id = ctx.typeId || (trouve && trouve.id);
  // Établissement recevant du public : même local, autre fiche
  if (!ctx.typeId && id === 'bureaux') {
    var sel = (m && m.typesSelectionnes) || [];
    if (/(^|[^a-z])(erp|public|visiteurs)(?![a-z])/.test(n) || (sel.indexOf('erp') !== -1 && sel.indexOf('bureaux') === -1)) id = 'erp';
  }
  var type = id && getInstallationType(id);
  if (!type) return { typeId: null, nom: '', valeurs: [], reste: src };

  var data = Object.assign({}, ctx.data || {}), mis = [];
  var champ = function (k) { return type.fields.find(function (f) { return f.key === k && f.type !== 'computed' && f.type !== 'section'; }); };
  var dejaMis = function (k) { return mis.some(function (x) { return x.key === k; }); };
  var libre = function (d, f) { for (var i = d; i < f; i++) if (pris[i]) return false; return true; };
  var prendre = function (d, f) { for (var i = d; i < f; i++) pris[i] = true; };
  var mettre = function (k, v, d, f) {
    if (!champ(k) || dejaMis(k)) return false;
    data[k] = v; mis.push({ key: k, v: v, d: d, f: f });
    return true;
  };
  // Première occurrence encore libre qui convient (fn renvoie false pour passer à la suivante)
  var chercher = function (motif, fn) {
    var re = new RegExp('(^|[^a-z0-9])' + motif, 'g'), x;
    while ((x = re.exec(n))) {
      var d = x.index + x[1].length, f = x.index + x[0].length;
      if (f <= d) { re.lastIndex++; continue; }
      if (libre(d, f) && fn(x.slice(2), d, f) !== false) { prendre(d, f); return true; }
      re.lastIndex = d + 1;
    }
    return false;
  };
  // Valeur chiffrée dans la première des cases « cles » qui accepte son unité
  var chiffre = function (cles, brut, u, d, f) {
    var k = cles.find(function (c) { var ch = champ(c); return ch && !dejaMis(c) && phrConvertir(brut, u, ch) !== null; });
    return k ? mettre(k, phrConvertir(brut, u, champ(k)), d, f) : false;
  };
  var apres = function (mot, cles) { return chercher('(?:' + mot + ')' + PHR_LIEN + PHR_NUM + PHR_COMPTES + PHR_U, function (g, d, f) { return chiffre(cles, g[0], g[1], d, f); }); };
  var avant = function (mot, cles) { return chercher(PHR_NUM + PHR_U + PHR_LIEN + '(?:d.|l.)?(?:' + mot + ')(?![a-z])', function (g, d, f) { return chiffre(cles, g[0], g[1], d, f); }); };
  var valeur = function (mot, cles) { return apres(mot, cles) || avant(mot, cles); };
  var nb = function (s) { return PHR_NB[s] || parseInt(s, 10); };
  var option = function (k, motif) { var ch = champ(k); return ch && ch.options && ch.options.find(function (o) { return motif.test(phrNorm(o)); }); };

  // 1. Valeur de l'année précédente : laissée de côté, jamais prise pour la mesure du jour
  var ancien = '(?:l.an(?:nee)? (?:dernier|derniere|passee?)|annee (?:derniere|precedente)|n ?- ?1)';
  var garder = [];
  [PHR_NUM + PHR_U + PHR_LIEN + ancien, ancien + PHR_LIEN + PHR_NUM + PHR_U].forEach(function (mo) {
    while (chercher(mo, function (g, d, f) { garder.push([d, f]); })) { /* toutes */ }
  });

  // 2. Nombres d'équipements et de personnes
  var compter = function (mot, cles) {
    var total = 0, d0 = null, f0 = null, cle = cles.find(function (k) { return champ(k); });
    if (!cle) return;
    while (chercher(PHR_CPT + ' ?(?:' + mot + ')(?![a-z]| (?:en bon|sont|est|a (?:nettoyer|reparer)|propres?|sales?|encrassees?))', function (g, d, f) { total += nb(g[0]); d0 = d0 === null ? d : d0; f0 = f; })) { /* cumul */ }
    if (d0 === null) chercher('(?:nombre d. ?)?(?:' + mot + ') ?:? ?' + PHR_CPT + '(?![a-z0-9]|[.,]\\d)' + '(?! ?m)', function (g, d, f) { total = nb(g[0]); d0 = d; f0 = f; });
    if (d0 !== null) mettre(cle, String(total), d0, f0);
  };
  compter('visiteurs?|public', ['public']);
  compter('travailleurs?|salaries?|employes?', ['travailleur', 'effectif']);
  if (id !== 'erp') compter('personnes?|occupants?|effectif|postes? de travail', ['effectif']);
  compter('bouches?|grilles? de ventilation', ['nombre_bouches']);
  if (id === 'sanitaires') {
    compter('wc|toilettes?|urinoirs?|cabinets?', ['wc_urinoirs']); compter('douches?', ['douches']); compter('lavabos?', ['lavabos']);
    if (dejaMis('wc_urinoirs') || dejaMis('douches') || dejaMis('lavabos')) mettre('chambre_erp_individuelle', 'Non');
  }
  compter('machines?', ['nb_machines_reliees']);

  // 3. Dimensions « 5 x 4 x 2,5 », « 40 x 30 cm »
  var X = ' ?(?:x|×|\\*|sur|par) ?', NU = PHR_NUM + PHR_U;
  var metre = function (b, u) { var fa = phrFamille(u); return parseFloat(String(b).replace(/\s/g, '').replace(',', '.')) * (fa && fa.f === 'long' ? fa.k / 1000 : 1); };
  var volume = champ('volume') ? 'volume' : champ('volume_local') ? 'volume_local' : null;
  chercher(NU + X + NU + X + NU, function (g, d, f) {
    var u = g[5] || g[3] || g[1], v = [[g[0], g[1] || u], [g[2], g[3] || u], [g[4], u]];
    if (champ('largeur') && champ('longueur') && champ('hauteur')) return ['longueur', 'largeur', 'hauteur'].map(function (k, i) { return chiffre([k], v[i][0], v[i][1], d, f); })[0];
    if (!volume || dejaMis(volume)) return false;
    var p = v.reduce(function (a, x) { return a * metre(x[0], x[1]); }, 1);
    return p > 0 && mettre(volume, phrFr(Math.round(p * 10) / 10), d, f);
  });
  chercher(NU + X + NU, function (g, d, f) {
    var u = g[3] || g[1], u1 = g[1] || u, paire = [['diametre_cote1', 'cote2'], ['vpe_largeur_cm', 'vpe_hauteur_cm'], ['longueur_cabine', 'largeur_cabine'], ['longueur_l', 'largeur_l']].find(function (p) { return champ(p[0]) && champ(p[1]) && !dejaMis(p[0]); });
    if (!paire) {
      // Surface au sol et hauteur dites séparément : « 5 x 4, hauteur 2,5 »
      var h = /hauteur(?: sous plafond)? ?(?:de |:)? ?(\d+(?:[.,]\d+)?)/.exec(n);
      if (!volume || dejaMis(volume) || !h || !libre(h.index, h.index + h[0].length)) return false;
      prendre(h.index, h.index + h[0].length);
      return mettre(volume, phrFr(Math.round(metre(g[0], u1) * metre(g[2], u) * metre(h[1]) * 10) / 10), d, f);
    }
    if (!chiffre([paire[0]], g[0], u1, d, f)) return false;
    chiffre([paire[1]], g[2], u, d, f);
    ['forme_section', 'forme_conduit'].forEach(function (k) { if (paire[1] === 'cote2') mettre(k, 'Rectangulaire'); });
  });

  // 4. Valeurs nommées, de la plus précise à la plus générale
  var REF = '(?:de |du )?(?:references?|ref|constructeur|recommandee?)';
  chercher('(vitesse |debit )?' + REF + PHR_LIEN + PHR_NUM + PHR_COMPTES + PHR_U, function (g, d, f) {
    var fam = (phrFamille(g[2]) || {}).f || (/^vit/.test(g[0] || '') ? 'vit' : /^deb/.test(g[0] || '') ? 'deb' : null);
    var deb = ['debit_reference', 'valeur_reference_recommandee'].filter(champ), vit = ['vitesse_reference', 'v1_reference'].filter(champ);
    var cles = fam === 'deb' ? deb : fam === 'vit' ? vit : deb.length && vit.length ? [] : deb.concat(vit);
    return chiffre(cles, g[1], g[2], d, f);
  });
  if (volume) { valeur('volume', [volume]); }
  if (champ('vt_mesuree')) valeur('(?:vitesse )?(?:de )?transport', ['vt_mesuree']);
  if (champ('vpe_mesuree')) valeur('(?:vitesse )?(?:au point )?d.emission', ['vpe_mesuree']);
  valeur('vitesse (?:minimale|mini|min|la plus faible)', ['vitesse_minimale']);
  valeur('pression statique', ['pression_statique']);
  valeur('pression atmospherique', ['pression_atmospherique']);
  valeur('hygrometrie|humidite', ['hygrometrie']);
  valeur('temperature', ['temperature_conduit', 'temperature']);
  if (champ('pourcentage_air_neuf')) chercher(PHR_NUM + ' ?(?:%|pour ?cents?)(?: d.)? ?(?:d.)?air neuf', function (g, d, f) { return mettre('pourcentage_air_neuf', g[0].replace('.', ','), d, f); });
  if (id === 'cta') {
    valeur('air neuf|neuf', ['neuf_vitesse']); valeur('souffle|soufflage', ['souf_vitesse']); valeur('repris|reprise', ['rep_vitesse']);
    if (dejaMis('rep_vitesse')) mettre('rep_active', 'Oui');
  }
  valeur('distance(?: d.utilisation)?', ['distance_utilisation']);
  valeur('cylindree', ['cylindree']);
  chercher(PHR_NUM + ' ?(?:tours?(?: ?(?:\\/|par) ?min(?:utes?)?)?|tr ?\\/ ?min)(?![a-z])', function (g, d, f) { return chiffre(['regime_moteur'], g[0], null, d, f); });
  if (chercher('(?:diametre|diam|ø)' + PHR_LIEN + PHR_NUM + PHR_U, function (g, d, f) { return chiffre(['diametre_cote1', 'diametre_bouche', 'diametre_conduit', 'torche1_diametre_tube'], g[0], g[1], d, f); })) {
    if (dejaMis('diametre_cote1')) { mettre('forme_section', 'Circulaire'); mettre('forme_conduit', 'Circulaire'); }
    if (dejaMis('diametre_bouche')) mettre('forme_bouche', 'Circulaire');
  }
  valeur('largeur', ['largeur', 'vpe_largeur_cm', 'largeur_cabine', 'largeur_mm', 'largeur_l']);
  valeur('longueur', ['longueur', 'longueur_cabine', 'longueur_l']);
  valeur('hauteur', ['hauteur', 'vpe_hauteur_cm']);

  // 5. Ventilation d'un local : le mode, puis les débits qui vont avec
  var occupe = champ('type_ventilation') && option('type_ventilation', /^double flux$/);
  if (occupe) {
    var SF = 'soufflage|souffle|insufflation', EX = 'extraction|extrait|reprise|repris';
    var dit = null, vent = function (mo, v) { if (!dit) chercher('(?:' + mo + ')(?![a-z])', function (g, d, f) { dit = v; return mettre('type_ventilation', v, d, f); }); };
    vent('double flux', 'Double flux');
    vent('(?:ventilation |aeration )?naturelle (?:sans|pas d.) ?ouvrants?|(?:nat )sans ouvrants?', 'Nat sans ouvrants');
    vent('(?:ventilation |aeration )?naturelle(?: avec ouvrants?)?|nat avec ouvrants?|(?:avec )?ouvrants? seuls?', 'Nat avec ouvrants');
    [['soufflage seul', 'Soufflage'], ['extraction seule|vmc|simple flux', 'Extraction']].forEach(function (x) {
      if (!dit) chercher('(?:' + x[0] + ')' + PHR_LIEN + PHR_NUM + PHR_COMPTES + PHR_U, function (g, d, f) { if (!chiffre(['debit_total_mesure'], g[0], g[1], d, f)) return false; dit = x[1]; mettre('type_ventilation', x[1]); });
    });
    vent('(?:vmc )?simple flux|vmc|extraction seule', 'Extraction');
    vent('soufflage seul', 'Soufflage');
    // « 60 soufflage 55 extraction » ou « soufflage 60 extraction 55 » : le dernier élément dit le sens de lecture
    var derniers = n.split('').map(function (c, i) { return pris[i] ? ' ' : c; }).join('').match(new RegExp('\\d(?=[^\\d]*$)|(?:' + SF + '|' + EX + ')(?!.*(?:' + SF + '|' + EX + '))', 'g')) || [];
    var motFinal = derniers.length && !/\d/.test(derniers[derniers.length - 1]);
    var lire = function (mots, cles) { return motFinal ? (avant(mots, cles) || apres(mots, cles)) : valeur(mots, cles); };
    var mode = dit || data.type_ventilation || '';
    var aussi = function (mots) { return new RegExp('(^|[^a-z])(?:' + mots + ')(?![a-z])').test(n); };
    if (!mode) mode = aussi(SF) && aussi(EX) ? 'Double flux' : aussi(SF) ? 'Soufflage' : aussi(EX) ? 'Extraction' : '';
    if (mode === 'Double flux') { lire(SF, ['debit_soufflage']); lire(EX, ['debit_extraction']); }
    else if (mode === 'Soufflage' || mode === 'Extraction') { lire(mode === 'Soufflage' ? SF : EX, ['debit_total_mesure']); valeur('debit(?: total)?', ['debit_total_mesure']); }
    if (mode && !dit && mode !== data.type_ventilation) {
      if (mode !== 'Double flux' && !dejaMis('debit_total_mesure')) chercher('(?:' + SF + '|' + EX + ')(?![a-z])', function (g, d, f) { return mettre('type_ventilation', mode, d, f); });
      else mettre('type_ventilation', mode);
    }
  } else if (id !== 'cta') {
    valeur('soufflage|air introduit|introduit|air neuf', ['debit_air_neuf', 'debit_introduit']);
    valeur('extraction|extrait|debit d.extraction', ['debit_mesure', 'debit_extraction', 'debit_extrait', 'debit_extraction_generale']);
  }

  // 6. « débit 1 200 », « vitesse 18 », ou l'unité seule
  var DEB = occupe ? (/^(Soufflage|Extraction)$/.test(data.type_ventilation || '') ? ['debit_total_mesure'] : []) : ['debit_mesure', 'debit_extraction', 'debit_extrait'];
  var VIT = id === 'installations_diverses' || id === 'hottes' ? [] : ['vitesse', 'vitesse_directe', 'vitesse_moyenne', 'vitesse_fentes', 'vitesse_ouvertures', 'torche1_vitesse_centre'];
  valeur('debit', DEB); valeur('vitesse', VIT);
  var seule = function (fam, cles) { chercher(PHR_NUM + PHR_U, function (g, d, f) { return g[1] && phrFamille(g[1]).f === fam ? chiffre(cles, g[0], g[1], d, f) : false; }); };
  if (volume) seule('vol', [volume]);
  seule('deb', DEB); seule('vit', VIT); seule('temp', ['temperature_conduit', 'temperature']); seule('pa', ['pression_statique', 'perte_charge']);
  if (dejaMis('vitesse') || dejaMis('vitesse_directe')) mettre('vitesse_mode', 'Vitesse moyenne directe');
  // Mesure dite : la mesure est « choisie » dans la fiche
  if (champ('mesures_choisies')) {
    var choisies = [].concat(Array.isArray(data.mesures_choisies) ? data.mesures_choisies : []), nbAvant = choisies.length;
    [['vt_mesuree', /transport/], ['vpe_mesuree', /emission/], ['vpe_largeur_cm', /emission/]].forEach(function (x) {
      var o = dejaMis(x[0]) && option('mesures_choisies', x[1]);
      if (o && choisies.indexOf(o) === -1) choisies.push(o);
    });
    if (choisies.length > nbAvant) mettre('mesures_choisies', choisies);
  }

  // 7. Choix de liste
  var choix = function (k, mo, motif) { var o = option(k, motif); if (o && !dejaMis(k)) chercher('(?:' + mo + ')(?![a-z])', function (g, d, f) { return mettre(k, o, d, f); }); };
  if (id === 'sanitaires') chercher('(vestiaires?(?: (?:et )?(?:sanitaires?|wc))?|douches?|sanitaires?|wc|toilettes)(?: (hommes?|femmes?|messieurs|dames))?(?:[ -](pmr|handicapes?))?(?![a-z])', function (g, d, f) {
    var qui = /^(h|m)/.test(g[1] || '') ? ' homme' : g[1] ? ' femme' : '', base = /^vest/.test(g[0]) ? (/ /.test(g[0]) ? 'vest.+san.' : 'vest.') : /^douche/.test(g[0]) ? 'douche' : 'sanitaires';
    var o = option('nom_usage', new RegExp('^' + (base + qui + (g[2] && qui ? '-pmr' : '')).replace(/[.+]/g, '\\$&') + '$'));
    return o ? mettre('nom_usage', o, d, f) : false;
  });
  choix('individuel_collectif', 'individuels?', /^individuel$/); choix('individuel_collectif', 'collectifs?', /^collectif$/);
  // « 2 bouches en bon état » : le nombre, s'il n'appartient pas à la mesure d'avant (« soufflage 60, bouches… »), déjà lue
  if (champ('nombre_bouches') && !dejaMis('nombre_bouches')) chercher('(?:^|[^0-9,.])(\\d{1,2}) (?=bouches? (?:sont |est )?(?:en bon|propres?|a nettoyer|encrassees?|sales?|a reparer|cassees?|hs|hors))', function (g, d, f) { return mettre('nombre_bouches', String(nb(g[0])), d, f); });
  choix('etat_bouches', 'bouches? (?:sont |est )?(?:en )?bon etat|bouches? propres?', /bon etat/);
  choix('etat_bouches', 'bouches? (?:sont |est )?(?:a nettoyer|encrassees?|sales?)', /nettoyer/);
  choix('etat_bouches', 'bouches? (?:sont |est )?(?:a reparer|cassees?|hs|hors service)', /reparer/);
  ['etat_visuel_reseau', 'etat_visuel', 'etat_visuel_installations', 'etat_visuel_aspiration'].forEach(function (k) {
    choix(k, '(?:reseau |conduits? |gaines? |le tout )?(?:est )?en bon etat', /bon etat/); choix(k, '(?:reseau|conduits?|gaines?) (?:est |sont )?encrasses?e?s?', /encrasse/);
    choix(k, '(?:reseau|tuyaux?|flexibles?|conduits?|gaines?) (?:est |sont )?(?:trouee?s?|perces?)', /trouee?s?$/);
  });
  choix('type_vehicule', 'vehicules? legers?|vl|voitures?', /^vehicule leger/); choix('type_vehicule', 'poids.lourds?|pl|camions?|bus', /^poids/);
  choix('ouvrant_exterieur', '(?:avec |il y a )?(?:un |des |une? )?(?:ouvrants?|fenetres?)(?: (?:donnant )?(?:directement )?sur l.exterieur)? ?:? oui|(?:avec|il y a|presence d.) ?(?:un |des |une )?(?:ouvrants?|fenetres?)', /^oui$/);
  choix('ouvrant_exterieur', '(?:sans|pas d.|aucune?) ?(?:ouvrants?|fenetres?)|(?:ouvrants?|fenetres?) ?:? non', /^non$/);
  choix('type_local', 'travail physique leger', /physique leger/);
  if (champ('type_local') && !dejaMis('type_local') && trouve) {
    // Le mot du local donne sa catégorie, sans être retiré du nom ; « atelier » et « local » ne tranchent pas
    var mot = n.slice(trouve.i, trouve.i + trouve.long), cat = /^(bureau|open)/.test(mot) ? /^bureaux$/ : /^(refectoire|cantine|magasin)/.test(mot) || /salles? de (?:reunion|restauration|pause)/.test(n) ? /restauration/ : null;
    if (cat && option('type_local', cat)) mettre('type_local', option('type_local', cat));
  }
  // Machine à bois : « scie à ruban volant 400 mm », la largeur ou le diamètre choisit la ligne de l'ED 750
  if (id === 'menuiserie_bis') phrMachineBois(n, champ, mettre);
  // Toute autre phrase d'une liste, dite telle quelle (une seule case peut la porter)
  type.fields.forEach(function (f) {
    if (f.type !== 'select' || !f.options || dejaMis(f.key)) return;
    f.options.forEach(function (o) {
      var no = phrNorm(o);
      if (no.length < 11 || type.fields.filter(function (g) { return g.options && g.options.indexOf(o) !== -1; }).length > 1) return;
      chercher(no.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z])', function (g, d, fin) { return mettre(f.key, o, d, fin); });
    });
  });

  // 8. Le lieu
  if (champ('niveau')) {
    var niv = function (mo, v) { if (!dejaMis('niveau')) chercher('(?:au |en )?(?:' + mo + ')(?![a-z0-9])', function (g, d, f) { return mettre('niveau', typeof v === 'function' ? v(g) : v, d, f); }); };
    niv('rdc|rez.de.chaussee', 'RDC'); niv('r ?\\+ ?(\\d)', function (g) { return 'R+' + g[0]; }); niv('r ?- ?(\\d)', function (g) { return 'R-' + g[0]; });
    niv('sous.sol', 'R-1'); niv('(\\d)(?:er|ere|e|eme|nd)? etage', function (g) { return 'R+' + g[0]; }); niv('premier etage', 'R+1'); niv('etage (\\d)', function (g) { return 'R+' + g[0]; });
    niv('toiture|toit(?:.terrasse)?', 'Toiture');
  }
  // Suite de mots à partir de d : jusqu'à une virgule, une valeur déjà rangée ou un mot qui ouvre autre chose
  var STOP = /^ *(?:batiment|bat|avec|double|dans|niveau|etage|au|en|et|est|situee?|localisation|volume|vitesse|debit|diametre|observation|note)(?![a-z])/;
  var suite = function (d, max) {
    var f = d, mots = 0;
    while (f < n.length && !pris[f] && !/[;:()]/.test(n[f]) && !(/[,.]/.test(n[f]) && !/\d/.test(n[f + 1] || ''))) {
      if (n[f] === ' ' || f === d) {
        if (f > d && (STOP.test(n.slice(f)) || (max && ++mots >= max))) break;
        if (trouve && f > d && f + 1 === trouve.i) break;
      }
      f++;
    }
    return { d: d, f: f, texte: src.slice(d, f).trim() };
  };
  if (champ('batiment')) chercher('(?:batiment|bat\\.?) ', function (g, d, f) {
    var s = suite(f, 3);
    if (!s.texte) return false;
    var connu = (m ? creationBatiments(m) : []).find(function (b) { var x = phrNorm(b).replace(/^bat(iment|\.)? /, ''); return x === phrNorm(s.texte); });
    prendre(s.d, s.f);
    return mettre('batiment', connu || 'Bâtiment ' + s.texte.charAt(0).toUpperCase() + s.texte.slice(1), d, s.f);
  });
  var lieu = ['localisation', 'atelier', 'activite_reference_local'].find(champ);
  if (lieu) {
    var poser = function (depuisMot) { return function (g, d, f) { var s = suite(depuisMot ? d : f, 5); if (!s.texte) return false; prendre(s.d, s.f); return mettre(lieu, s.texte.charAt(0).toUpperCase() + s.texte.slice(1), d, s.f); }; };
    if (!chercher('(?:localisation|situee? (?:dans|au|a)|dans|au) (?:le |la |l.|les )?', poser(false))) chercher('(?=(?:atelier|labo|laboratoire|cuisine|garage)(?![a-z]))[a-z]', poser(true));
  }

  // 9. Le nom : le mot du type et ce qui le suit
  var nom = '', cn = creationChampNom(type);
  if (trouve) {
    var deb = trouve.i;
    if (id === 'sanitaires') { while (deb < n.length && pris[deb]) deb++; }
    if (!pris[deb]) {
      var s = suite(deb);
      nom = s.texte.replace(/^[\s\-,]+/, '');
      if (nom) prendre(s.d, s.f);
    }
  }
  if (nom && cn && (!ctx.data || fieldEmptyValue(ctx.data[cn])) && !dejaMis(cn)) mettre(cn, nom.charAt(0).toUpperCase() + nom.slice(1));

  // 10. Valeur dont la case n'existe pas dans cette configuration : rendue au texte non compris
  var gardees = mis.filter(function (x) {
    var f = champ(x.key), ok = !f.showIf || evalShowIf(f.showIf, data);
    if (!ok && x.d !== undefined) for (var i = x.d; i < x.f; i++) pris[i] = false;
    return ok;
  });
  garder.forEach(function (g) { for (var i = g[0]; i < g[1]; i++) pris[i] = false; });
  var reste = [], cour = '';
  for (var i = 0; i <= src.length; i++) {
    if (i < src.length && !pris[i] && !/[;\n]/.test(src[i]) && !(/,/.test(src[i]) && !/\d/.test(src[i + 1] || ''))) cour += src[i];
    else { if (phrUtile(cour)) reste.push(cour.replace(/\s+/g, ' ').replace(/^[\s.:\-]+|[\s.:\-]+$/g, '')); cour = ''; }
  }
  return { typeId: id, nom: nom, valeurs: gardees.map(function (x) { return { key: x.key, v: x.v }; }), reste: reste.join(', ') };
}

function phrUtile(s) {
  return phrNorm(s).split(/[^a-z0-9³%]+/).some(function (x) { return x && !PHR_VIDES.test(x); });
}

// Ligne de l'ED 750 : seulement si la phrase ne laisse qu'un choix
function phrMachineBois(n, champ, mettre) {
  var f = champ('type_machine');
  if (!f) return;
  var mm = /(?:largeur|volant|diametre|ø)(?: ?(?:de|du volant|:))* ?(\d+(?:[.,]\d+)?) ?(mm|cm)/.exec(n), taille = mm ? parseFloat(mm[1].replace(',', '.')) * (mm[2] === 'cm' ? 10 : 1) : null;
  var c = f.options.filter(function (o) {
    var no = phrNorm(o), mots = no.split(/ de | : | pour |, |-(?=raboteuse)/)[0];
    if (/degauchisseuse-raboteuse/.test(no) !== /degauchisseuse.{1,4}raboteuse/.test(n)) return false;
    if (no === '/' || n.indexOf(mots) === -1) return false;
    if (/ pour /.test(no)) return n.indexOf(no.split(' pour ')[1]) !== -1;
    var b = /(<|>) ?(\d+)/.exec(no), e = /entre (\d+) et (\d+)/.exec(no);
    if (!b && !e) return true;
    if (taille === null) return false;
    return e ? taille >= +e[1] && taille <= +e[2] : b[1] === '<' ? taille < +b[2] : taille > +b[2];
  });
  if (c.length === 1) mettre('type_machine', c[0]);
}

// ————————————————————————————————————————————
// Écran
// ————————————————————————————————————————————

var PHR_EXEMPLES = {
  bureaux: 'Bureau 12, 45 m³, 2 personnes, double flux, soufflage 60, extraction 55', erp: 'Salle de réunion, 5 x 6 x 2,5, 2 travailleurs, 12 visiteurs, extraction 400',
  sanitaires: 'Sanitaires femme, 3 WC, 2 lavabos, 120 m³/h, bouches à nettoyer', extracteur: 'Extracteur E3, diamètre 250 mm, vitesse 6,2, référence 1 000 m³/h',
  menuiserie_bis: 'Raboteuse largeur 500 mm, diamètre 160 mm, vitesse 19', hottes: 'Hotte H4, 120 x 60 cm, fumigène non réalisé', bras_aspiration: 'Bras B2, atelier soudure, diamètre 200 mm, vitesse 8'
};

// Zone en tête de « Ajouter une installation » et de la première installation
function phrCarteHtml() {
  return '<div class="card phr-carte"><label class="section-title" for="phr-texte">Décrivez-la, la fiche se remplit</label>' +
    phrSaisieHtml('', PHR_EXEMPLES.bureaux, 'Une ligne par installation. Une installation déjà créée s’ouvre et se complète.') +
    '<button type="button" class="btn btn-gray pl-micro-ligne pl-micro' + (plVoixActive() ? ' actif' : '') + '" aria-pressed="' + plVoixActive() + '" onclick="plVoixBasculer();">' + ICONS.mic + (plVoixActive() ? ' Je vous écoute… toucher pour arrêter' : ' Dicter') + '</button></div>';
}

function phrSaisieHtml(typeId, exemple, aide) {
  return '<textarea class="input phr-texte" id="phr-texte" rows="3" maxlength="4000" lang="fr" autocapitalize="sentences" data-type="' + typeId + '" placeholder="Ex. ' + escapeHtml(exemple) + '" oninput="phrVoir();">' +
    escapeHtml(state.phrTexte || '') + '</textarea><p class="subtitle phr-aide">' + aide + '</p><div id="phr-apercu" aria-live="polite">' + phrApercuHtml(typeId) + '</div>';
}

function phrLignes(typeId) {
  var m = getCurrentMission(), inst = typeId ? getCurrentInstallation(typeId) : null, lignes = String(state.phrTexte || '').split('\n').filter(function (l) { return l.trim(); });
  if (typeId) lignes = lignes.length ? [lignes.join(', ')] : [];
  return lignes.slice(0, 40).map(function (l, i) {
    return phrAnalyser(l, { mission: m, typeId: typeId || (state.phrTypes && state.phrTypes[i]) || null, data: inst ? inst.data : null });
  });
}

function phrVoir() {
  var z = document.getElementById('phr-texte'), a = document.getElementById('phr-apercu');
  if (!z || !a) return;
  state.phrTexte = z.value;
  if (!z.value.trim()) state.phrTypes = null;
  a.innerHTML = phrApercuHtml(z.getAttribute('data-type') || '');
}

// Type choisi à la main quand la phrase ne le dit pas, ou le dit mal
function phrTypeChoisir(i, id) {
  state.phrTypes = state.phrTypes || {};
  if (id) state.phrTypes[i] = id; else delete state.phrTypes[i];
  phrVoir();
}

function phrApercuHtml(typeId) {
  var l = phrLignes(typeId), m = getCurrentMission(), inst = typeId ? getCurrentInstallation(typeId) : null;
  if (!l.length) return '';
  var h = l.map(function (x, i) {
    var t = x.typeId && getInstallationType(x.typeId);
    var c = '<div class="phr-ligne">';
    if (!typeId) c += '<select class="phr-type" aria-label="Type d’installation" onchange="phrTypeChoisir(' + i + ',this.value);"><option value="">Quel type ?</option>' + INSTALLATION_TYPES.filter(function (y) { return y.implemented !== false; }).map(function (y) {
      return '<option value="' + y.id + '"' + (y.id === x.typeId ? ' selected' : '') + '>' + escapeHtml(y.label) + '</option>';
    }).join('') + '</select>';
    if (t) c += x.valeurs.length ? '<dl class="phr-valeurs">' + x.valeurs.map(function (v) {
      var f = t.fields.find(function (y) { return y.key === v.key; }), avant = inst ? inst.data[v.key] : '', change = inst && !fieldEmptyValue(avant) && relTexte(f, avant) !== relTexte(f, v.v);
      var u = REL_UNITE.exec(f.label), nom = u ? f.label.slice(0, u.index) : f.label;
      return '<div' + (change ? ' class="phr-change"' : '') + '><dt>' + escapeHtml(nom) + '</dt><dd>' + escapeHtml(relTexte(f, v.v)) + (u ? ' ' + escapeHtml(u[1]) : '') + (change ? ' <small>remplace ' + escapeHtml(relTexte(f, avant)) + '</small>' : '') + '</dd></div>';
    }).join('') + '</dl>' : '<p class="subtitle">Aucune valeur reconnue pour l’instant.</p>';
    if (x.reste && t) c += '<p class="phr-reste"><b>Non compris :</b> ' + escapeHtml(x.reste) + '<small>Gardé dans la note de la fiche, jamais dans le rapport.</small></p>';
    return c + '</div>';
  }).join('');
  // Nom d'une fiche qui existe déjà : on propose de la compléter plutôt que d'en créer une seconde
  var connue = !typeId && l.length === 1 ? plNommee(String(state.phrTexte).trim(), null) : null;
  if (connue && connue.it) h += '<button type="button" class="btn btn-primary" onclick="phrCompleter();">' + ICONS.edit + ' Ouvrir et compléter ' + escapeHtml(overviewRowTitle(connue.it)) + '</button>';
  var pret = l.filter(function (x) { return x.typeId; }).length;
  if (typeId) h += '<button type="button" class="btn btn-primary" onclick="phrRemplir(\'' + typeId + '\');"' + (l[0].valeurs.length || l[0].reste ? '' : ' disabled') + '>' + ICONS.check + ' Remplir la fiche</button>';
  else h += '<button type="button" class="btn ' + (connue && connue.it ? 'btn-gray' : 'btn-primary') + '" onclick="phrCreer();"' + (pret === l.length ? '' : ' disabled') + '>' + ICONS.check + (l.length > 1 ? ' Créer les ' + l.length + ' fiches' : ' Créer la fiche') + '</button>';
  return h;
}

function phrCompleter() {
  var s = String(state.phrTexte).trim();
  state.phrTexte = ''; state.phrTypes = null;
  plPhraseSite(s, false);
}

// Écrit les valeurs dans la fiche ; ce qui n'est pas compris rejoint la note
function phrAppliquer(typeId, inst, x) {
  x.valeurs.forEach(function (v) { inst.data[v.key] = v.v; });
  if (x.reste) inst.data._note = ((inst.data._note ? inst.data._note + '\n' : '') + x.reste).slice(0, 500);
  touchInstallation(inst);
  applyCalculations(typeId, inst);
}

function phrCreer() {
  var m = getCurrentMission(), l = phrLignes('');
  if (!m || !l.length || l.some(function (x) { return !x.typeId; })) return;
  var dernier = null;
  l.forEach(function (x) {
    var type = getInstallationType(x.typeId), data = {}, bat = x.valeurs.find(function (v) { return v.key === 'batiment'; });
    if (bat) data.batiment = bat.v;
    contexteAppliquer(m, type, data);
    var inst = { id: generateId(), data: data };
    (m.installations[type.id] = m.installations[type.id] || []).push(inst);
    if ((m.typesSelectionnes || []).indexOf(type.id) === -1) m.typesSelectionnes = (m.typesSelectionnes || []).concat([type.id]);
    phrAppliquer(type.id, inst, x);
    dernier = { id: type.id, idx: m.installations[type.id].length - 1, inst: inst };
  });
  persistMissions();
  state.phrTexte = ''; state.phrTypes = null;
  if (l.length > 1) { navVue('liste'); render(); premiumToast(l.length + ' fiches créées'); return; }
  state.placerProposer = dernier.inst.id;
  state.retourVue = 'mission-detail'; state.currentTypeId = dernier.id; state.currentInstIndex = dernier.idx; state.currentStep = 0;
  state.view = 'installation-form';
  render();
}

console.log('✓ Saisie par une phrase chargée');
