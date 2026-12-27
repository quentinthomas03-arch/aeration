// recyclage-aide.js - Aide à la saisie de la fiche « Recyclage de l'air » (v3.2, 2026-12-27)
//
// Tout reste dans la page de la fiche, rien n'est ajouté au rapport :
//  1. Polluants proposés avec leur VLEP du Code du travail (R4412-149) : un toucher remplit nom, valeur et fraction ;
//  2. Messages sous la partie concernée : ce qui empêche de conclure (rcMotifsMesure, rcSurveillance, qui
//     décident l'avis dans js/locaux-specifiques.js) et les mises en garde de l'INRS (sans effet sur l'avis) ;
//  3. « Comment faire ? » dans la barre de saisie : où et comment mesurer, comment tester une alarme.
//
// Ce qui n'a pas de source extérieure est écrit « sans source extérieure, à valider par la DT ».

// VLEP 8 h en mg/m³, relevées le 27/12/2026 dans l'article R4412-149 (version en vigueur le 10/04/2026).
//   poussiere : toute la poussière est l'agent (bois) ; cmr : cancérogène, mutagène ou toxique pour la
//   reproduction 1A/1B, ou procédé classé ; avant : valeur transitoire et dernier jour où elle s'applique
var RC_VLEP_SOURCE = 'Code du travail R4412-149, version du 10/04/2026';
var RC_SUBSTANCES = [
  { id: 'bois', nom: 'Poussières de bois', court: 'Bois', re: /\bbois\b|sciure/, vlep: 1, fraction: 'Inhalable', poussiere: true },
  { id: 'quartz', nom: 'Silice cristalline (quartz)', court: 'Silice, quartz', re: /quartz|silice/, vlep: 0.1, fraction: 'Alvéolaire', procede: true },
  { id: 'cristobalite', nom: 'Silice cristalline (cristobalite)', court: 'Cristobalite', re: /cristobalite/, vlep: 0.05, fraction: 'Alvéolaire', procede: true },
  { id: 'chrome6', nom: 'Chrome VI (chrome hexavalent)', court: 'Chrome VI', re: /chrome ?(vi\b|6|hexa)|\bcr ?(vi|6)\b/, vlep: 0.001, fraction: 'Inhalable', cmr: true },
  { id: 'nickel', nom: 'Nickel (composés du), fraction inhalable', court: 'Nickel (inhalable)', re: /nickel(?!.*alveolaire)/, vlep: 0.05, fraction: 'Inhalable', cmr: true },
  { id: 'nickel_alv', nom: 'Nickel (composés du), fraction alvéolaire', court: 'Nickel (alvéolaire)', re: /nickel.*alveolaire/, vlep: 0.01, fraction: 'Alvéolaire', cmr: true },
  { id: 'plomb', nom: 'Plomb et composés inorganiques', court: 'Plomb', re: /plomb/, vlep: 0.03, fraction: 'Inhalable', cmr: true },
  { id: 'cadmium', nom: 'Cadmium et composés inorganiques', court: 'Cadmium', re: /cadmium/, vlep: 0.001, fraction: 'Inhalable', cmr: true, avant: { vlep: 0.004, fin: '2027-07-11' } },
  { id: 'beryllium', nom: 'Béryllium et composés inorganiques', court: 'Béryllium', re: /beryllium/, vlep: 0.0002, fraction: 'Inhalable', cmr: true },
  { id: 'toluene', nom: 'Toluène', re: /toluene/, vlep: 76.8, gaz: true },
  { id: 'xylene', nom: 'Xylènes', re: /xylene/, vlep: 221, gaz: true },
  { id: 'ethylbenzene', nom: 'Éthylbenzène', re: /ethylbenzene/, vlep: 88.4, gaz: true },
  { id: 'styrene', nom: 'Styrène', re: /styrene/, vlep: 100, gaz: true },
  { id: 'acetone', nom: 'Acétone', re: /acetone/, vlep: 1210, gaz: true },
  { id: 'acetate_ethyle', nom: 'Acétate d’éthyle', re: /acetate d.ethyle/, vlep: 734, gaz: true },
  { id: 'acetate_butyle', nom: 'Acétate de n-butyle', re: /acetate de (n-)?butyle/, vlep: 241, gaz: true },
  { id: 'dichloromethane', nom: 'Dichlorométhane', re: /dichloromethane/, vlep: 178, gaz: true },
  { id: 'tetrachloroethylene', nom: 'Tétrachloroéthylène', re: /tetrachloroethylene|perchloroethylene/, vlep: 138, gaz: true },
  { id: 'trichloroethylene', nom: 'Trichloroéthylène', re: /trichlor(o)?ethylene/, vlep: 54.7, gaz: true, cmr: true },
  { id: 'formaldehyde', nom: 'Formaldéhyde', re: /formaldehyde|formol/, vlep: 0.37, gaz: true, cmr: true },
  { id: 'benzene', nom: 'Benzène', re: /\bbenzene/, vlep: 0.66, gaz: true, cmr: true }
];

function rcNormal(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function rcSubstance(nom) {
  var n = rcNormal(nom);
  if (!n.trim()) return null;
  // Le métal ou la silice l'emporte sur « poussières de… » ; cristobalite avant silice
  var l = RC_SUBSTANCES.filter(function (s) { return s.re.test(n); });
  return l.find(function (s) { return s.id === 'cristobalite'; }) || l.find(function (s) { return !s.poussiere; }) || l[0] || null;
}
function rcVlepDuJour(s, dateFr) {
  if (!s.avant) return s.vlep;
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(dateFr || '').trim()), deux = function (x) { return ('0' + x).slice(-2); };
  var jour = m ? m[3] + '-' + deux(m[2]) + '-' + deux(m[1]) : new Date().toISOString().slice(0, 10);
  return jour <= s.avant.fin ? s.avant.vlep : s.vlep;
}
function rcVlepTexte(v) { return String(v).replace('.', ','); }

// ————————————————————————————————————————————
// 1. Polluants proposés
// ————————————————————————————————————————————

function rcPolluantsHtml(rang, d) {
  var gaz = rcNature(d) === RC_GAZ, choisie = rcSubstance(d['agent' + rang + '_nom']);
  return '<div class="rc-polluants"><p>Toucher pour remplir le nom, la VLEP et la fraction :</p><div>' + RC_SUBSTANCES.filter(function (s) { return !!s.gaz === gaz; }).map(function (s) {
    return '<button type="button" class="' + (choisie === s ? 'mis' : '') + '" onclick="rcPolluantChoisir(' + rang + ',\'' + s.id + '\');">' + escapeHtml(s.court || s.nom) + ' <small>' + rcVlepTexte(rcVlepDuJour(s, d.date_controle)) + '</small></button>';
  }).join('') + '</div><p class="aide-choix-statut">VLEP 8 h en mg/m³ : ' + escapeHtml(RC_VLEP_SOURCE) + '. Autre polluant : l’écrire et saisir sa VLEP.</p></div>';
}

function rcPolluantRemplir(d, rang, s) {
  d['agent' + rang + '_nom'] = s.nom;
  d['agent' + rang + '_vlep'] = rcVlepTexte(rcVlepDuJour(s, d.date_controle));
  d['agent' + rang + '_fraction'] = s.gaz ? 'Gaz / vapeur' : s.fraction;
}
function rcPolluantChoisir(rang, id) {
  var inst = getCurrentInstallation('recyclage'), s = RC_SUBSTANCES.find(function (x) { return x.id === id; });
  if (!inst || !s) return;
  rcPolluantRemplir(inst.data, rang, s);
  if (typeof plAffichee === 'function' && plAffichee()) plReplier(true);
  updateInstallationField('recyclage', 'agent' + rang + '_fraction', inst.data['agent' + rang + '_fraction']);
}

// ————————————————————————————————————————————
// 2. Messages dans la page
// ————————————————————————————————————————————

// Mises en garde, sans effet sur l'avis : [{ champ, texte, source, saisie }] (saisie = à vérifier avant de partir)
function rcAlertes(d) {
  var a = [], ajoute = function (champ, texte, source, saisie) { a.push({ champ: champ, texte: texte, source: source, saisie: !!saisie }); };
  var lieu = rcNormal([d.localisation, d.reference_equipement, d.agent1_nom, d.agent2_nom].join(' | '));
  var agents = [1, 2].filter(function (i) { return RC_NATURES_AGENT.indexOf(d.nature_polluant) !== -1 && String(d['agent' + i + '_nom'] || '').trim(); });
  if (/\bsoud(age|ure|er|euse|eur)|oxycoupage/.test(lieu)) ajoute('nature_polluant', 'Soudage : l’INRS demande de ne pas recycler. Les gaz de soudage traversent l’épurateur et les fumées peuvent être cancérogènes.', 'INRS ED 668, § 8.2.2');
  if (/peinture|vernis|laquage|\blaque/.test(lieu)) ajoute('nature_polluant', 'Peinture : un dispositif doit rendre le recyclage impossible pendant l’application.', 'INRS ED 839 ; INRS ED 906');
  if (/fluides? de coupe|brouillards? d.huile|huiles? de coupe/.test(lieu)) ajoute('nature_polluant', 'Fluides de coupe : après l’épurateur, 0,1 mg/m³ au plus. Recyclage en saison froide seulement, rejet direct dehors possible.', 'INRS ED 972');
  if (/\bbois\b|menuiserie|scierie|ebenisterie/.test(lieu)) ajoute('nature_polluant', 'Bois : l’INRS déconseille le recyclage. S’il existe, vérifier le rejet possible dehors, le détecteur de poussières en continu et la bride de prélèvement sur la gaine.', 'INRS ED 750');
  agents.forEach(function (i) {
    var s = rcSubstance(d['agent' + i + '_nom']), v = num(d['agent' + i + '_vlep']);
    if (!s) return;
    if (s.cmr) ajoute('nature_polluant', s.nom + ' : cancérogène, mutagène ou toxique pour la reproduction. Ce n’est pas interdit, mais l’INRS recommande de ne pas recycler.', 'INRS ED 657, § 2.5.1');
    if (s.procede) ajoute('nature_polluant', s.nom + ' : travaux classés cancérogènes. Ce n’est pas interdit, mais l’INRS recommande de ne pas recycler un air chargé de cancérogènes.', 'INRS ED 657, § 2.5.1 ; arrêté du 26 octobre 2020');
    var att = rcVlepDuJour(s, d.date_controle), autre = s.id === 'nickel' && d['agent' + i + '_fraction'] === 'Alvéolaire';
    if (!isNaN(v) && v !== att && !autre) ajoute('agent' + i + '_vlep', s.nom + ' : VLEP saisie ' + rcVlepTexte(v) + ', Code du travail ' + rcVlepTexte(att) + ' mg/m³.', RC_VLEP_SOURCE, true);
  });
  var sys = (Array.isArray(d.systemes_surveillance) ? d.systemes_surveillance : []).filter(function (x) { return x !== 'Aucun'; });
  var detecteur = sys.some(function (x) { return /^Détecteur/.test(x); }), pressostat = sys.some(function (x) { return /^Pressostat/.test(x); });
  if (pressostat && !detecteur && rcPoussieres(d)) ajoute('systemes_surveillance', 'Un pressostat voit un filtre colmaté, pas une manche percée : le débit reste normal et les poussières reviennent dans l’atelier.', 'INRS ED 657, annexe 2');
  if (sys.length && !detecteur && !pressostat) ajoute('systemes_surveillance', 'Contrôle visuel seul : il ne donne pas d’alarme. L’INRS écarte une surveillance manuelle pour un produit toxique.', 'INRS ED 657, § 3.2');
  var duree = num(d.duree_mesure);
  if (duree > 720) ajoute('heure_fin', 'Mesure de ' + Math.floor(duree / 60) + ' h ' + ('0' + duree % 60).slice(-2) + ' : heures de début et de fin inversées ?', '', true);
  if (rcPhotometre(d) && rcPoussieres(d) && !rcAncienne(d) && isNaN(num(d.dt_facteur))) {
    var l = rcLignesLimites(d).filter(function (x) { return x.fraction === 'Inhalable' && !x.partiel && x.conc <= x.limite && x.conc * 2 > x.limite; })[0];
    if (l) ajoute('dt_total', l.nom + ' : ' + pqFr(l.conc, 3) + ' pour une limite de ' + pqFr(l.limite, 3) + ' mg/m³. Sans étalonnage, le DustTrak peut lire les poussières totales près de deux fois trop bas : à confirmer par un prélèvement sur filtre.', 'Moazami et al., Heliyon, 2023 (essais en chambre)');
  }
  return a;
}

// Ce qui bloque l'avis, hors cases simplement vides (déjà en bleu dans la page)
function rcBlocages(d) {
  var b = rcMotifsMesure(d).filter(function (x) { return !x.manque; });
  var s = rcSurveillance(d);
  if (/à corriger/.test(s.motif)) b.push({ champ: 'systemes_surveillance', texte: s.motif });
  rcLignesLimites(d).filter(function (l) { return l.analyse; }).forEach(function (l) {
    b.push({ champ: rcPhotometre(d) ? 'dt_total' : 'grav_inhalable', texte: l.nom + ' : la mesure porte sur toutes les poussières et dépasse ' + pqFr(l.limite, 4) + ' mg/m³. Pour conclure, faire analyser ce polluant et saisir sa concentration.' });
  });
  return b;
}

function rcMessagesHtml(cles, inst) {
  var d = inst.data, ici = function (x) { return cles.indexOf(x.champ) !== -1; };
  var h = rcBlocages(d).filter(ici).map(function (x) { return '<div class="rc-message bloque"><b>Avis impossible.</b> ' + escapeHtml(x.texte) + '</div>'; }).join('');
  return h + rcAlertes(d).filter(ici).map(function (x) {
    return '<div class="rc-message">' + escapeHtml(x.texte) + (x.source ? ' <small>' + baSourceHtml(x.source) + '</small>' : '') + '</div>';
  }).join('');
}

// Pourquoi cet avis : les raisons précises d'abord
function pqRecyclage(d) {
  var L = rcBlocages(d).concat(rcMotifsMesure(d).filter(function (x) { return x.manque; })).map(function (x) { return x.texte; });
  var s = rcSurveillance(d);
  if (s.motif && L.indexOf(s.motif) === -1) L.push(s.motif);
  rcLignesLimites(d).forEach(function (l) {
    if (l.avis === 'Non Satisfaisant') L.unshift(l.nom + ' : ' + pqFr(l.conc, 4) + ' mg/m³ pour ' + pqFr(l.limite, 4) + ' au plus (1/5 de la VLEP).');
    else if (l.agent && isNaN(l.vlep)) L.push(l.nom + ' : VLEP à saisir.');
  });
  return L;
}

// ————————————————————————————————————————————
// 3. « Comment faire ? » dans la barre de saisie
// ————————————————————————————————————————————

var RC_SANS_SOURCE = 'sans source extérieure, à valider par la DT';
var RC_NOTICE = 'Notice TSI 6001898 du DustTrak DRX';
var RC_AIDES = {
  information_medecin_cse: { l: ['Demander le compte rendu du CSE et le courrier ou l’échange avec le médecin du travail.', 'Rien à montrer : « Non vérifié ».'], s: 'Code du travail R4222-17. Pièces à demander : ' + RC_SANS_SOURCE },
  derivation_exterieur: { l: ['Chercher sur la gaine de retour un volet ou un clapet qui envoie l’air dehors (by-pass).', 'Le faire manœuvrer par le client : l’air doit partir dehors en cas de panne et hors période de chauffage.'], s: 'INRS ED 6008, chap. 1, § 2 ; INRS ED 657, § 2.5.1' },
  polluants_connus: { l: ['Demander les fiches de données de sécurité et la liste des produits ou matières travaillés.', 'Un seul polluant non identifié : « Non ».'], s: 'INRS ED 657, § 3.1' },
  systemes_surveillance: { l: ['Pressostat : mesure la perte de charge du filtre, alerte quand il se colmate.', 'Détecteur de poussières (sonde triboélectrique) : sur la gaine après le filtre, alerte quand une manche se perce.', 'Contrôle visuel : quelqu’un regarde, aucune alarme.'], s: 'INRS ED 657, annexes 2 et 3 ; INRS ED 750' },
  surveillance_test: { l: ['Le client ou son mainteneur manœuvre, vous constatez.', 'Pressostat : faire simuler un filtre colmaté. L’alarme se voit-elle, s’entend-elle depuis l’atelier ?', 'Détecteur de poussières : lancer la fonction test prévue par le fabricant et noter le seuil réglé.', 'Regarder la suite : le recyclage s’arrête-t-il, ou l’air part-il dehors ?', 'Test impossible : « Non testés », avec la raison en observation.'], s: 'Arrêté du 8 octobre 1987, art. 4.2 b ; INRS ED 657, annexe 3. Façon de tester : ' + RC_SANS_SOURCE },
  methode_mesure: { l: ['Poussières : le DustTrak lit en direct ; le prélèvement sur filtre, pesé au laboratoire, sert de référence.', 'Métal ou silice : le DustTrak ne les distingue pas des autres poussières. Au-dessus de la limite, il faut une analyse.', 'Gaz ou vapeur : « Autre méthode », prélèvement sur support et analyse.'], s: RC_NOTICE + '. Choix de la méthode : ' + RC_SANS_SOURCE },
  point_mesure_gaine: { l: ['Après l’épurateur, sur la gaine qui ramène l’air dans l’atelier.', 'Utiliser la bride de prélèvement si elle existe. Ne jamais percer sans l’accord écrit du client.', 'Choisir une partie droite, loin des coudes et du ventilateur, entrée de la sonde face au flux.', 'Bois, farine, poudres métalliques : demander le zonage ATEX avant d’approcher un appareil électrique.', 'DustTrak à pompe externe : si la gaine est en pression ou en dépression, y ramener aussi le rejet de la pompe.'], schema: true,
    s: 'Arrêté du 8 octobre 1987, art. 4.2 b ; INRS ED 750 (brides NF EN 13284-1) ; ' + RC_NOTICE + '. Partie droite, perçage, ATEX : ' + RC_SANS_SOURCE },
  regime_mesure: { l: ['Machines les plus polluantes en marche, recyclage en service, by-pass fermé.', 'À l’arrêt, le filtre ne reçoit rien : l’appli ne conclut pas.'], s: 'Conditions de mesure : ' + RC_SANS_SOURCE },
  heure_debut: { l: ['Mesurer pendant un cycle complet de travail, décolmatage du filtre compris.', 'Moins de 15 minutes : l’appli ne conclut pas.'], s: 'Durée : ' + RC_SANS_SOURCE },
  dt_total: { l: ['Avant chaque utilisation : remise à zéro avec le filtre zéro (« Zero Cal »).', 'En fin de mesure, relever la moyenne (« Average ») de chaque canal, pas le maximum.', 'TOTAL s’arrête vers 15 µm : les plus grosses poussières ne sont pas vues.'], s: RC_NOTICE },
  dt_facteur: { l: ['Facteur = concentration pesée sur filtre ÷ moyenne lue au DustTrak, au même endroit et en même temps.', 'Il ne vaut que pour cette poussière.', 'Facteur déjà réglé dans l’appareil (« User Cal ») : laisser vide, sinon il compte deux fois.'], s: RC_NOTICE }
};
RC_AIDES.heure_fin = RC_AIDES.heure_debut;
RC_AIDES.dt_resp = RC_AIDES.dt_total;

// Au-dessus de la case : le clavier du téléphone couvre ce qui est dessous
function rcAvantHtml(f, inst) {
  var m = /^agent([12])_nom$/.exec(f.key);
  return m ? rcPolluantsHtml(+m[1], inst.data) : '';
}
function rcAideHtml(f, inst) {
  var d = inst.data, h = '', m = /^agent([12])_(nom|vlep)$/.exec(f.key), a = RC_AIDES[f.key];
  if (m && m[2] === 'vlep') {
    var s = rcSubstance(d['agent' + m[1] + '_nom']);
    h += s ? '<div class="rc-polluants"><div><button type="button" onclick="rcPolluantChoisir(' + m[1] + ',\'' + s.id + '\');">Reprendre ' + escapeHtml(s.nom) + ' <small>' + rcVlepTexte(rcVlepDuJour(s, d.date_controle)) + ' mg/m³</small></button></div><p class="aide-choix-statut">' + escapeHtml(RC_VLEP_SOURCE) + '</p></div>'
      : '<p class="aide-choix-statut">VLEP 8 h : fiche de données de sécurité, rubrique 8.</p>';
  }
  if (a) h += '<details class="aide-choix rc-aide"><summary>Comment faire ?</summary><ul>' + a.l.map(function (x) { return '<li>' + escapeHtml(x) + '</li>'; }).join('') + '</ul>' +
    (a.schema && typeof omOuvrir === 'function' ? '<button type="button" class="fpg-lien" onclick="omOuvrir(\'recyclage\',\'recyclage\',\'\');">Voir le schéma</button>' : '') + '<p class="aide-choix-statut">' + baSourceHtml(a.s) + '</p></details>';
  return h;
}

// Branchements : page unique (js/planche.js) et vue détaillée, relecture (js/wizard-engine.js)
// Raison écrite dans la barre d'avis (js/ergonomie.js) quand la mesure est faite mais ne permet pas de conclure
function ficheRaisonImpossible(typeId, d) {
  var b = typeId === 'recyclage' ? rcBlocages(d) : [];
  return b.length ? b[0].texte : '';
}
function ficheMessagesHtml(typeId, cles, inst) { return typeId === 'recyclage' ? rcMessagesHtml(cles, inst) : ''; }
function ficheAideHtml(typeId, f, inst) { return typeId === 'recyclage' ? rcAideHtml(f, inst) : ''; }

if (typeof gwRenderField === 'function') {
  var _rcRenderField = gwRenderField;
  gwRenderField = function (typeId, f, inst) {
    var h = _rcRenderField(typeId, f, inst);
    if (!h || typeId !== 'recyclage') return h;
    // Dans la page unique, les messages sont déjà sous la partie
    return rcAvantHtml(f, inst) + h + rcAideHtml(f, inst) + (typeof plAffichee === 'function' && plAffichee() ? '' : rcMessagesHtml([f.key], inst));
  };
}

console.log('✓ Aide à la fiche recyclage chargée');
