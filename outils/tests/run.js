// Tests automatiques de l'appli Aération — à lancer avant chaque livraison :
//   node outils/tests/run.js            (tout)
//   node outils/tests/run.js fusion     (seulement les tests dont le nom contient « fusion »)
//
// Charge les scripts de l'appli dans l'ordre d'index.html (même code que le navigateur, sans
// navigateur) puis vérifie : la mission de démonstration (statuts, avis, vérification), la génération
// du rapport PDF, du compte rendu et de l'export Excel, les fonctions de contrôle et de fusion, et les
// calculs face au Rapso (outils/non-regression-rapso, si le cache des classeurs est présent).
// Code de sortie 1 au moindre échec.

const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const APP = path.resolve(__dirname, '../..');
const PART = (/^--part=(\d+)\/(\d+)$/.exec(process.argv[2] || '') || []).slice(1).map(Number); // interne : une partie de la suite
const FILTER = PART.length ? '' : process.argv[2] || '';

// ————————————————————————————————————————————
// Chargement de l'appli dans un contexte isolé
// ————————————————————————————————————————————

const { loadApp, dataUrl, initPdfAssets } = require('../charger-appli');

function loadDemo(ctx) {
  const env = JSON.parse(fs.readFileSync(path.join(APP, 'assets/demo/mission-demo.json'), 'utf8'));
  const m = env.mission;
  ctx.normalizeMission(m);
  return m;
}

const clone = o => JSON.parse(JSON.stringify(o));
const { pdfBuffer } = require('../charger-appli');
const pageCount = buf => (buf.toString('latin1').match(/\/Type \/Page\b/g) || []).length;

// Cherche des valeurs mal formées (« undefined », « NaN », « [object ») dans une définition pdfmake
function badStrings(node, out = []) {
  if (typeof node === 'string') { if (/undefined|NaN|\[object /.test(node) && !node.startsWith('data:')) out.push(node.slice(0, 60)); }
  else if (Array.isArray(node)) node.forEach(n => badStrings(n, out));
  else if (node && typeof node === 'object') Object.keys(node).forEach(k => { if (typeof node[k] !== 'function') badStrings(node[k], out); });
  return out;
}

// ————————————————————————————————————————————
// Mini-framework
// ————————————————————————————————————————————

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion fausse'); }
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a !== e) throw new Error((msg ? msg + ' : ' : '') + 'obtenu ' + a + ', attendu ' + e);
}

// ————————————————————————————————————————————
// Mission de démonstration
// ————————————————————————————————————————————

test('démo : statuts et avis', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const items = ctx.overviewOrderedItems(m);
  eq(items.length, 27, 'installations');
  const st = { done: 0, inprogress: 0, todo: 0 };
  items.forEach(it => st[it.status.state]++);
  eq(st, { done: 26, inprogress: 1, todo: 0 }, 'statuts');
  const c = { ok: 0, bad: 0, na: 0, open: 0 };
  items.forEach(it => c[ctx.bilanCategory(it)]++);
  // 2026-11-27 : la cabine de la démo passe satisfaisante — sa vitesse minimale (0,1 saisie à la main)
  // est désormais celle de la grille (0,82), comme le Rapso
  eq(c, { ok: 10, bad: 15, na: 1, open: 1 }, 'catégories du bilan');
});

// Chantier navigation du 2026-12-10 : toutes les fiches se saisissent sur une seule page (js/fiche-page.js)
test('fiche sur une page (tous les types) : résumé, parties à compléter, mêmes champs que les écrans', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.view = 'installation-form';
  const types = Object.keys(ctx.WIZARD_STEPS);
  assert(types.every(id => ctx.fpgActif(id)) && ctx.fpgActif('sanitaires'), 'tous les types sur une page');
  let vus = 0;
  types.forEach(id => {
    const t = ctx.getInstallationType(id);
    // Installations de la démo, plus une fiche vierge par type
    const liste = (m.installations[id] = m.installations[id] || []);
    liste.push({ id: 'vierge-' + id, data: {} });
    liste.forEach((inst, idx) => {
      ctx.state.currentTypeId = id; ctx.state.currentInstIndex = idx; ctx.state.fpg = null;
      const avant = JSON.stringify(inst.data);
      const h = ctx.renderFichePage(m, t, inst);
      const etats = ctx.fpgEtats(t, inst), visibles = ctx.gwVisibleStepIndices(id, inst);
      const vierge = visibles.every(i => !etats[i].remplis);
      const attendues = inst.data._nonControle ? 0 : visibles.filter(i => etats[i].manque || vierge).length;
      eq((h.match(/fpg-partie ouverte/g) || []).length, attendues, id + ' ' + idx + ' : seules les parties à compléter sont dépliées');
      assert(!/undefined|NaN|\[object /.test(h), id + ' ' + idx + ' : valeur mal formée');
      visibles.forEach(i => { ctx.state.fpg.ouvertes[i] = true; });
      const tout = ctx.renderFichePage(m, t, inst);
      visibles.forEach(i => ctx.gwStepFields(id, ctx.WIZARD_STEPS[id][i]).forEach(f => {
        const c = ctx.gwRenderField(id, f, inst);
        if (c) assert(tout.includes(c), id + ' ' + idx + ' : champ ' + f.key + ' absent ou différent');
      }));
      const cible = ctx.fpgPartieAvis(t, inst);
      assert(visibles.indexOf(cible.idx) !== -1, id + ' : l’avis mène à une partie visible');
      eq(JSON.stringify(inst.data), avant, id + ' ' + idx + ' : la navigation n’écrit rien dans les données');
      vus++;
    });
    const vierge = liste[liste.length - 1];
    ctx.state.currentInstIndex = liste.length - 1; ctx.state.fpg = null;
    const h = ctx.renderFichePage(m, t, vierge);
    eq((h.match(/fpg-partie ouverte/g) || []).length, ctx.gwVisibleStepIndices(id, vierge).length, id + ' : fiche vierge entièrement dépliée');
  });
  // Sanitaires : une page, 4 parties, mêmes champs que les écrans
  ctx.state.currentTypeId = 'sanitaires';
  (m.installations.sanitaires || []).forEach((inst, idx) => {
    ctx.state.currentInstIndex = idx;
    const h = ctx.renderSanitairesWizard(m, ctx.getInstallationType('sanitaires'), inst);
    eq((h.match(/fpg-partie ouverte/g) || []).length, 4, 'sanitaires : 4 parties');
    [ctx.renderSanStep1(inst), ctx.renderSanStep2(inst), ctx.renderSanStep3(inst), ctx.renderSanStep4(inst)].forEach(c => assert(h.includes(c), 'sanitaires : partie absente'));
    assert(!/wizard-nav/.test(h), 'sanitaires : plus de Suivant / Précédent');
    vus++;
  });
  return vus + ' fiches';
});

// Fin de mission (js/vue-bureau.js) : mêmes comptes que « Vérifier avant de partir », rapport toujours possible
test('avant le rapport : reste à faire, tout complet, pastille seulement quand tout est commencé', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const v = ctx.computeVerification(m), e = ctx.vbEtat(m);
  eq(e.total, v.items.length, 'installations');
  eq(e.aCompleter, ctx.parcoursCompte(m, v), 'fiches à compléter = parcours « à la suite »');
  eq(e.observations, ctx.observationsARediger(m).length, 'observations à rédiger');
  const h = ctx.finMissionHtml(m, e);
  assert(h.includes('exportRapportPdf()') && h.includes('parcoursDemarrer()'), 'rapport et parcours proposés');
  assert(!/undefined|NaN/.test(h), 'valeur mal formée');
  const pastille = () => { const b = ctx.navBarreHtml(m); return b.includes('nav-n ok') ? 'ok' : b.includes('nav-n"') ? 'reste' : ''; };
  eq(pastille(), e.nonCommencees ? '' : 'reste', 'pastille de l’onglet Rapport');
  // Mission réduite aux installations complètes, sans observation manquante ni point à revoir
  const propres = new Set(v.items.filter(x => !x.notStarted && !x.missing.length && !x.ecarts.length && !x.anomalies.length && !x.aRevoir && x.it.status.cls !== 'status-bad').map(x => x.it.inst.id));
  Object.keys(m.installations).forEach(k => { m.installations[k] = (m.installations[k] || []).filter(i => propres.has(i.id)); });
  m.typesSelectionnes = m.typesSelectionnes.filter(k => (m.installations[k] || []).length); // types vidés décochés (v2.72)
  m.appareilsMesure = m.appareilsMesure && m.appareilsMesure.length ? m.appareilsMesure : [{ type: 'Anémomètre', marque: 'X', modele: 'Y', numero: '1', dateEtalonnage: '01/01/2026' }];
  const e2 = ctx.vbEtat(m), h2 = ctx.finMissionHtml(m, e2);
  assert(e2.total > 0 && !e2.aCompleter && !e2.observations && !e2.aRevoir && !e2.marquees, 'mission propre : ' + JSON.stringify(e2));
  assert(h2.includes('Terrain terminé'), 'titre « Terrain terminé »');
  eq(e2.reste, 0, 'plus rien à faire');
  assert(h2.includes('Tout est complet'), 'message « Tout est complet »');
  eq(pastille(), 'ok', 'tout est complet : ✓ sur l’onglet');
  // Une fiche marquée « À revoir » compte à part
  const tm = Object.keys(m.installations).find(k => m.installations[k].length), im = m.installations[tm][0];
  im.data._aRevoir = true;
  eq([ctx.vbEtat(m).marquees, ctx.vbEtat(m).aRevoir], [1, 0], 'marque À revoir');
  delete im.data._aRevoir;
  // Une installation non commencée : pas de pastille
  const t0 = Object.keys(m.installations).find(k => m.installations[k].length);
  m.installations[t0].push({ id: 'neuve', data: {} });
  eq(pastille(), '', 'pas de pastille tant qu’une installation n’est pas commencée');
  return e2.total + ' installations complètes';
});

test('démo : vérification avant départ', ctx => {
  const m = loadDemo(ctx);
  const v = ctx.computeVerification(m);
  eq(v.missionIssues, [], 'problèmes de mission');
  const aCompleter = v.items.filter(x => x.notStarted || x.missing.filter(f => f.label !== 'Photo' && !/^Photo/.test(f.label)).length);
  eq(aCompleter.map(x => x.it.inst.data.reference_local), ['Bureau méthodes (à mesurer en démo)'], 'seul le bureau de démo reste à saisir');
  eq(v.items.filter(x => x.anomalies.length).length, 0, 'aucune valeur inhabituelle');
});

test('démo : rapport PDF complet', async ctx => {
  const m = loadDemo(ctx);
  initPdfAssets(ctx);
  const dd = ctx.pdfBuildRapportDocDefinition(m);
  eq(badStrings(dd.content), [], 'valeurs mal formées dans le rapport');
  const buf = await pdfBuffer(ctx.pdfMake.createPdf(dd));
  const pages = pageCount(buf);
  assert(pages >= 55 && pages <= 75, 'nombre de pages inattendu : ' + pages);
});

test('démo : compte rendu de fin de visite (2 pages au plus, signatures avec les remarques)', async ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  m.compteRendu = { signataire: 'M. Test', fonction: 'Maintenance', remarques: 'RAS', signature: dataUrl('favicon-96x96.png') };
  const dd = ctx.compteRenduDocDefinition(m, dataUrl(ctx.LOGO_PATH));
  eq(badStrings(dd.content), [], 'valeurs mal formées');
  const pages = pageCount(await pdfBuffer(ctx.pdfMake.createPdf(dd)));
  assert(pages >= 1 && pages <= 2, 'pages : ' + pages);
  const fin = dd.content[dd.content.length - 1];
  assert(fin.unbreakable && JSON.stringify(fin).includes('Le représentant du client') && JSON.stringify(fin).includes('Remarques'), 'bloc final insécable remarques + signatures');
});

test('démo : export Excel', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  let wb = null, name = null;
  ctx.XLSX.writeFile = (w, n) => { wb = w; name = n; };
  ctx.exportSyntheseExcelLoaded(); // cœur synchrone (exportSyntheseExcel attend d'abord le chargement de SheetJS)
  assert(wb, 'classeur non produit');
  assert(/_synthese_aeration\.xlsx$/.test(name), 'nom de fichier : ' + name);
  eq(wb.SheetNames.slice(0, 2), ['Synthèse', 'Mission']);
  eq(wb.SheetNames.length, 17, 'feuilles');
  assert(wb.SheetNames.every(n => n.length <= 31 && n === n.trim()), 'nom de feuille invalide');
  const rows = ctx.XLSX.utils.sheet_to_json(wb.Sheets['Synthèse'], { header: 1 });
  eq(rows.length, 28, 'lignes de synthèse (en-tête + 27)');
});

// ————————————————————————————————————————————
// Contrôles et affichage
// ————————————————————————————————————————————

test('contrôles : valeurs inhabituelles', ctx => {
  const vit = { key: 'vitesse', label: 'Vitesse (m/s)', type: 'number' };
  eq((ctx.plausibilityIssue(vit, '69') || {}).kind, 'hors-plage', '69 m/s');
  eq(ctx.plausibilityIssue(vit, '6,9'), null);
  eq(ctx.plausibilityIssue(vit, '0'), null, 'zéro est un constat valable');
  eq(ctx.plausibilityIssue(vit, '/'), null);
  eq((ctx.plausibilityIssue(vit, '6.9.1') || {}).kind, 'texte', '6.9.1');
  eq(ctx.plausibilityIssue({ key: 'vitesse_reference', label: 'Référence (m/s)', type: 'number' }, '0,5 - 1'), null, 'plage de référence');
  eq((ctx.plausibilityIssue({ key: 'debit', label: 'Débit (m³/h)', type: 'number' }, '250000') || {}).kind, 'hors-plage', '250 000 m³/h');
});

test('contrôles : dates', ctx => {
  const m = { donneesInternes: { datesIntervention: 'du 15/09/2026 au 16/09/2026' } };
  eq(ctx.datesInText('15 et 16/09/2026').length, 2);
  eq(ctx.dateIssue('16/09/2026', m), null);
  assert(/format/.test(ctx.dateIssue('32/01/2026', m)), 'date invalide');
  assert(/futur/.test(ctx.dateIssue('15/09/2099', m)), 'date future');
  assert(/hors des dates/.test(ctx.dateIssue('01/09/2026', m)), 'hors intervention');
});

test('affichage : virgule décimale', ctx => {
  eq(ctx.frDisplay('6.96'), '6,96');
  eq(ctx.frDisplay(1152.58), '1152,58');
  eq(ctx.frDisplay('Satisfaisant'), 'Satisfaisant');
  eq(ctx.frDisplay('15/09/2026'), '15/09/2026');
});

test('identifiants uniques et réparation des doublons', ctx => {
  const ids = Array.from({ length: 20000 }, () => ctx.generateId());
  eq(new Set(ids).size, ids.length, 'generateId');
  const m = ctx.createEmptyMission();
  m.installations.bureaux = [{ id: 7, data: {} }, { id: 7, data: {} }];
  ctx.normalizeMission(m);
  assert(m.installations.bureaux[0].id !== m.installations.bureaux[1].id, 'doublon non réparé');
});

test('import Rapso : apostrophes recalées sur les options', ctx => {
  const d = { ventilation_naturelle: "Présence d'ouvertures haute et basse, diamétralement opposées" };
  ctx.rapsoSnapToOptions('box_peinture', d);
  eq(d.ventilation_naturelle, 'Présence d’ouvertures haute et basse, diamétralement opposées');
});

// ————————————————————————————————————————————
// Fusion de missions (travail à plusieurs)
// ————————————————————————————————————————————

test('fusion : chacun ses installations', ctx => {
  const base = loadDemo(ctx);
  const A = clone(base), B = clone(base);
  A.installations.bureaux[0].data.commentaire = 'Vu par A'; ctx.touchInstallation(A.installations.bureaux[0]);
  B.installations.sanitaires[0].data.observation = 'Vu par B'; ctx.touchInstallation(B.installations.sanitaires[0]);
  B.installations.hottes.push({ id: 424242, data: { batiment: 'Bâtiment Z', reference_equipement: 'Nouvelle hotte' } });
  ctx.state.missions = [A];
  const r = ctx.mergeMissionInto(A, B);
  eq(A.installations.bureaux[0].data.commentaire, 'Vu par A', 'saisie locale conservée');
  eq(A.installations.sanitaires[0].data.observation, 'Vu par B', 'saisie reçue reprise');
  eq(A.installations.hottes.length, 3, 'installation ajoutée');
  eq([r.ajoutees, r.misesAJour, r.conflits.length, r.doublons.length], [1, 1, 0, 0]);
});

test('fusion : modifiée des deux côtés, la plus récente gagne et c’est signalé', ctx => {
  const base = loadDemo(ctx);
  const A = clone(base), B = clone(base);
  A.installations.cta[0].data.observation = 'Version A'; A.installations.cta[0].data._mod = 1000;
  B.installations.cta[0].data.observation = 'Version B'; B.installations.cta[0].data._mod = 2000;
  const r = ctx.mergeMissionInto(A, B);
  eq(A.installations.cta[0].data.observation, 'Version B');
  eq(r.conflits.length, 1, 'conflit signalé');
  const A2 = clone(base), B2 = clone(base);
  A2.installations.cta[0].data.observation = 'Version A'; A2.installations.cta[0].data._mod = 3000;
  B2.installations.cta[0].data.observation = 'Version B'; B2.installations.cta[0].data._mod = 2000;
  ctx.mergeMissionInto(A2, B2);
  eq(A2.installations.cta[0].data.observation, 'Version A', 'version locale plus récente gardée');
});

test('fusion : missions créées séparément, doublons signalés', ctx => {
  const A = ctx.createEmptyMission(), B = ctx.createEmptyMission();
  A.installations.extracteur.push({ id: 1, data: { batiment: 'Atelier', reference_equipement: 'EX-01', vitesse: '5' } });
  B.installations.extracteur.push({ id: 2, data: { batiment: 'Atelier', reference_equipement: 'EX-01', vitesse: '6' } });
  B.installations.extracteur.push({ id: 3, data: { batiment: 'Atelier', reference_equipement: 'EX-02', vitesse: '7' } });
  B.typesSelectionnes = ['extracteur'];
  B.infosClient.nomEntreprise = 'Client B';
  const r = ctx.mergeMissionInto(A, B);
  eq(A.installations.extracteur.length, 3);
  eq(r.doublons.length, 1, 'doublon EX-01');
  eq(A.typesSelectionnes, ['extracteur']);
  eq(A.infosClient.nomEntreprise, 'Client B', 'champ vide complété');
});

test('fusion : fichier identique, rien ne change', ctx => {
  const base = loadDemo(ctx);
  const A = clone(base), before = JSON.stringify(A);
  const r = ctx.mergeMissionInto(A, clone(base));
  eq(r.ajoutees + r.misesAJour + r.conflits.length, 0);
  eq(JSON.stringify(A), before, 'mission modifiée');
});

// ————————————————————————————————————————————
// Relevé pour le dossier de valeurs de référence (js/dvr.js)
// ————————————————————————————————————————————

function dvrLigneDe(ctx, m, typeId, idx, label) {
  const x = ctx.dvrItems(m).find(x => x.it.type.id === typeId && x.it.idx === idx);
  const l = x && x.lignes.find(l => l.def.label === label);
  if (!l) throw new Error('ligne introuvable : ' + typeId + ' #' + idx + ' « ' + label + ' »');
  return l.val;
}

test('valeurs de référence : jamais une valeur non satisfaisante proposée', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  // Hotte satisfaisante : la valeur relevée devient la référence
  const h = dvrLigneDe(ctx, m, 'hottes', 0, 'Vitesse moyenne dans le plan d’ouverture');
  eq([h.origine, h.propose], ['releve', h.releve], 'hotte satisfaisante');
  // Sorbonne non satisfaisante (0,04 m/s) : on propose la valeur normative 0,4, pas la mesure
  const s = dvrLigneDe(ctx, m, 'sorbonnes', 0, 'Vitesse frontale minimale');
  eq([s.origine, s.propose], ['mini', '0,4'], 'sorbonne non satisfaisante');
  // Bureau non satisfaisant : minimum réglementaire proposé, débit relevé laissé à définir
  eq(dvrLigneDe(ctx, m, 'bureaux', 0, 'Débit minimal d’air neuf du local').origine, 'mini');
  eq(dvrLigneDe(ctx, m, 'bureaux', 0, 'Débit d’air neuf relevé (point de comparaison)').origine, 'adefinir');
  // Garde-fou global : toute valeur « relevée » proposée provient d'un critère satisfaisant
  ctx.dvrItems(m).forEach(x => x.lignes.forEach(l => {
    if (l.val.origine !== 'releve') return;
    const avis = x.it.inst.data[l.def.avis || ctx.resolveAvisFieldKey(x.it.type)];
    eq(avis, 'Satisfaisant', x.it.type.id + ' › ' + l.def.label);
  }));
});

test('valeurs de référence : dossier (installation existante, mise en service) et analyse', async ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  initPdfAssets(ctx);
  const texte = dd => JSON.stringify(dd.content);
  // Installation existante : valeurs de référence + consigne, pas de descriptif
  ctx.dvrData(m).mode = 'existante';
  let dd = ctx.dossierInstallationDocDefinition(m);
  eq(badStrings(dd.content), [], 'valeurs mal formées (existante)');
  assert(texte(dd).includes('CONSIGNE D’UTILISATION') && !texte(dd).includes('NOTICE D’INSTRUCTIONS : DESCRIPTIF'), 'existante : sans descriptif');
  assert(texte(dd).includes('Q = Qréf × √(P / Préf)'), 'suivi par la pression statique');
  let pages = pageCount(await pdfBuffer(ctx.pdfMake.createPdf(dd)));
  assert(pages >= 8 && pages <= 30, 'pages (existante) : ' + pages);
  // Pression statique : facultative au contrôle annuel, demandée quand on établit le dossier
  const ext = ctx.getInstallationType('extracteur');
  const pression = () => ctx.verifMissingFields(ext, { data: {} }).some(f => /Pression statique/.test(f.label));
  ctx.dvrData(m).actif = false; assert(!pression(), 'pression facultative hors dossier');
  ctx.dvrData(m).actif = true; assert(pression(), 'pression demandée pour le dossier');
  ctx.dvrData(m).mode = 'analyse'; assert(!pression(), 'pas pour une analyse de dossier');
  ctx.dvrData(m).mode = 'existante';
  // Repérage sur le plan du site (épingles de la démo)
  const placee = ctx.overviewOrderedItems(m).find(it => it.inst.data._plan);
  assert(/^Plan « .+ », repère n°\d+/.test(ctx.dsReperage(m, placee.inst)), 'repérage : ' + ctx.dsReperage(m, placee.inst));
  // Mise en service : descriptif en plus
  ctx.dvrData(m).mode = 'mise_en_service'; ctx.dvrData(m).dateMiseEnService = '01/09/2026';
  dd = ctx.dossierInstallationDocDefinition(m);
  eq(badStrings(dd.content), [], 'valeurs mal formées (mise en service)');
  assert(texte(dd).includes('NOTICE D’INSTRUCTIONS : DESCRIPTIF') && texte(dd).includes('du 01/09/2026'), 'mise en service : descriptif');
  // Analyse : groupes selon les installations, manques, comparaison aux valeurs du dossier
  ctx.dvrData(m).mode = 'analyse';
  const groupes = ctx.dvrVerifGroupes(m).map(g => g.key);
  eq(groupes, ['dossier', 'ns', 'sp', 'rc'], 'groupes applicables');
  ctx.setDvrVerif('dvr', 'etat', 'present');
  ctx.setDvrVerif('ns_filtres', 'etat', 'absent'); ctx.setDvrVerif('ns_filtres', 'com', 'pertes de charge maximales non indiquées');
  ctx.setDvrVerif('sp_efficacite', 'etat', 'partiel');
  eq(ctx.dvrVerifManques(m).map(x => x.item[0]), ['ns_filtres', 'sp_efficacite'], 'éléments à compléter');
  dd = ctx.dossierInstallationDocDefinition(m);
  eq(badStrings(dd.content), [], 'valeurs mal formées (analyse)');
  assert(texte(dd).includes('pertes de charge maximales non indiquées'), 'précision reprise');
  pages = pageCount(await pdfBuffer(ctx.pdfMake.createPdf(dd)));
  assert(pages >= 4 && pages <= 15, 'pages (analyse) : ' + pages);
});

test('valeurs de référence : reprises à la visite suivante une fois validées', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const vpe = dvrLigneDe(ctx, m, 'hottes', 0, 'Vitesse moyenne dans le plan d’ouverture').propose;
  ctx.setDvrValidation('20/09/2026');
  const suivante = ctx.createMissionFromPreviousSite(m);
  eq(suivante.installations.hottes[0].data.vpe_moy_reference, vpe, 'référence reprise');
  eq(suivante.installations.sorbonnes[0].data.vitesse_min_reference, '0,4', 'référence normative reprise');
  // Sans validation, rien n'est repris
  ctx.setDvrValidation('');
  const sansValidation = ctx.createMissionFromPreviousSite(m);
  assert(!sansValidation.installations.hottes[0].data.vpe_moy_reference || sansValidation.installations.hottes[0].data.vpe_moy_reference === '/', 'référence reprise sans validation');
});

// ————————————————————————————————————————————
// Local à pollution spécifique et recyclage (js/locaux-specifiques.js)
// ————————————————————————————————————————————

function calc(ctx, typeId, data) { const inst = { id: 1, data: Object.assign({}, data) }; ctx.applyCalculations(typeId, inst); return inst.data; }

test('local spécifique : air neuf R4222-11 / R4222-6, extraction, choix des mesures', ctx => {
  const base = { type_local: 'Ateliers ou Locaux avec Travail Physique Léger', effectif: '6', mode_air_neuf: 'Soufflage mécanique (CTA, centrale)',
    debit_air_neuf: '300', debit_captages: '900', debit_extraction_generale: '400', valeur_reference_extraction: '/' };
  let d = calc(ctx, 'local_specifique', base);
  eq([d.debit_min_air_neuf, d.avis_air_neuf], ['270', 'Satisfaisant'], '6 × 45 m³/h');
  eq(d.debit_global_extrait, '1300', 'captages + extraction générale');
  eq(d.avis_extraction, 'Sans Objet - Absence de Val. de Réf.');
  eq(d.avis, 'Satisfaisant', 'avis global (sans objet ignoré)');
  d = calc(ctx, 'local_specifique', Object.assign({}, base, { occupants_autres_locaux: '4' }));
  eq(d.debit_min_air_neuf, '450', 'occupants des locaux d’où provient l’air comptés (R4222-11)');
  eq(d.avis, 'Non Satisfaisant');
  d = calc(ctx, 'local_specifique', Object.assign({}, base, { valeur_reference_extraction: '2000' }));
  eq(d.avis_extraction, 'Non Satisfaisant', '1300 < 0,8 × 2000');
  d = calc(ctx, 'local_specifique', Object.assign({}, base, { mode_air_neuf: 'Entrées d’air naturelles (non mesurables)', debit_air_neuf: '' }));
  eq(d.avis_air_neuf, 'Impossible de se prononcer');
  // Air neuf seul : l'extraction n'est ni calculée ni évaluée
  d = calc(ctx, 'local_specifique', Object.assign({}, base, { mesures_realisees: 'Air neuf seul', valeur_reference_extraction: '2000' }));
  eq([d.debit_global_extrait, d.avis_extraction, d.avis], ['', '', 'Satisfaisant'], 'air neuf seul');
  // Extraction seule : pas d'occupation à renseigner
  d = calc(ctx, 'local_specifique', { mesures_realisees: 'Extraction seule', debit_extraction_generale: '1700', valeur_reference_extraction: '2000' });
  eq([d.debit_min_air_neuf, d.avis_air_neuf, d.avis], ['', '', 'Satisfaisant'], 'extraction seule, 1700 ≥ 0,8 × 2000');
  // Taux de renouvellement : informatif sans taux recommandé, jugé sinon (laboratoire à 10 vol/h)
  d = calc(ctx, 'local_specifique', { mesures_realisees: 'Extraction seule', debit_extraction_generale: '1700', valeur_reference_extraction: '2000', volume: '200' });
  eq([d.taux_renouvellement, d.avis_taux, d.avis], ['8.5', '', 'Satisfaisant'], 'taux informatif');
  d = calc(ctx, 'local_specifique', { mesures_realisees: 'Extraction seule', debit_extraction_generale: '1700', valeur_reference_extraction: '2000', volume: '200', taux_recommande: '10' });
  eq([d.avis_taux, d.avis], ['Non Satisfaisant', 'Non Satisfaisant'], '8,5 < 10 vol/h');
  d = calc(ctx, 'local_specifique', { mesures_realisees: 'Extraction seule', debit_extraction_generale: '1700', valeur_reference_extraction: '/', volume: '150', taux_recommande: '10' });
  eq([d.taux_renouvellement, d.avis], ['11.3', 'Satisfaisant'], 'taux atteint, sans valeur de référence du débit');
  d = calc(ctx, 'local_specifique', { mesures_realisees: 'Extraction seule', debit_extraction_generale: '1700', valeur_reference_extraction: '/' });
  eq(d.avis, 'Sans Objet - Absence de Val. de Réf.', 'extraction seule sans valeur de référence');
  const t = ctx.getInstallationType('local_specifique');
  assert(!t.fields.some(f => /compensation|sens_air/.test(f.key)), 'partie compensation retirée');
  assert(!ctx.evalShowIf(t.fields.find(f => f.key === 'effectif').showIf, { mesures_realisees: 'Extraction seule' }), 'effectif masqué en extraction seule');
  eq(ctx.plaqueHtml('local_specifique', { data: {} }), '', 'pas de plaque signalétique pour un local');
  // Taux déjà retenus proposés sur les autres locaux
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.currentInstIndex = 1;
  Object.assign(m.installations.local_specifique[0].data, { taux_recommande: '10', referentiel_taux: 'choix du technicien' });
  const h = ctx.fieldAssistHtml('local_specifique', { key: 'taux_recommande' }, m.installations.local_specifique[1]);
  assert(h.includes('10 vol/h — Analyses chimiques (choix du technicien)'), 'taux proposé : ' + h);
  ctx.lsReprendreTaux(0);
  eq([m.installations.local_specifique[1].data.taux_recommande, m.installations.local_specifique[1].data.referentiel_taux], ['10', 'choix du technicien'], 'taux repris avec sa source');
});

test('valeurs INRS écrites par l’appli comme le Rapso, référence vide = « / »', ctx => {
  const grille = [['0,3', '0,3'], ['0,3', '0,3']];
  const hotte = { mesures_choisies: ["Vitesse au point d'émission"], vpe_nb_points_hauteur: '2', vpe_nb_points_largeur: '2', vpe_grid: grille };
  let d = calc(ctx, 'hottes', hotte);
  eq([d.vpe_min_inrs, d.vpe_moy_inrs], ['0,25', '0,5'], 'hotte : 0,25 / 0,5 m/s sans saisie');
  eq([d.avis_vpe_min, d.avis_vpe_moy], ['Satisfaisant', 'Non Satisfaisant'], 'hotte sans référence : comparée à l’INRS');
  d = calc(ctx, 'hottes', Object.assign({}, hotte, { vpe_min_reference: '/', vpe_moy_reference: '/' }));
  eq([d.avis_vpe_min, d.avis_vpe_moy], ['Satisfaisant', 'Non Satisfaisant'], 'hotte : « / » et vide donnent le même avis');
  d = calc(ctx, 'hottes', Object.assign({}, hotte, { vpe_moy_reference: '0,35' }));
  eq(d.avis_vpe_moy, 'Satisfaisant', 'hotte : référence client 0,35 × 0,8');
  d = calc(ctx, 'hottes', { mesures_choisies: ['Vitesse de transport'], vt_type_polluant: 'Fumées', vt_mesuree: '6' });
  eq(d.avis_vt, 'Non Satisfaisant', 'hotte : vitesse de transport sans référence, 6 < 7 m/s');

  const equip = { mesures_choisies: ["Vitesse au point d'émission"], vpe_conditions_dispersion: 'Emission à faible vitesse en air modérément calme', vpe_mesuree: '0,35' };
  d = calc(ctx, 'installations_diverses', equip);
  eq([d.vpe_inrs, d.avis_vpe], ['0,5 - 1', 'Non Satisfaisant'], 'installation diverse : plage INRS de la condition de dispersion');
  d = calc(ctx, 'installations_diverses', Object.assign({}, equip, { vpe_mesuree: '0,6', vpe_reference: '/' }));
  eq(d.avis_vpe, 'Satisfaisant', 'installation diverse : ≥ début de plage');
  d = calc(ctx, 'installations_diverses', Object.assign({}, equip, { vpe_conditions_dispersion: 'Gaz et vapeurs' }));
  eq(d.avis_vpe, 'Impossible de se prononcer', 'gaz et vapeurs : pas de valeur INRS');

  const echap = { type_vehicule: 'VEHICULE LEGER', type_captage: 'Captage récepteur (non fixé à l’échappement)', type_captage_adapte: 'Oui',
    forme_section: 'Circulaire', diametre_cote1: '10', vitesse_mode: 'Vitesse moyenne directe', vitesse: '15' };
  d = calc(ctx, 'gaz_echappement', echap);
  eq([Number(d.debit_min_inrs), d.avis_constructeur], [1000, 'Non Satisfaisant'], 'échappement VL récepteur : 1000 m³/h (classeur réel)');
  eq(Number(calc(ctx, 'gaz_echappement', Object.assign({}, echap, { type_vehicule: 'POIDS-LOURD et BUS', type_captage: 'Captage enveloppant (fixé à l’échappement)' })).debit_min_inrs), 1000, 'PL enveloppant');
  eq(calc(ctx, 'gaz_echappement', Object.assign({}, echap, { debit_reference: '500' })).avis_constructeur, 'Satisfaisant', 'référence client prioritaire sur l’INRS (Rapso)');
  eq(calc(ctx, 'gaz_echappement', Object.assign({}, echap, { type_captage_adapte: 'Non', debit_reference: '500' })).avis_constructeur, 'Non Satisfaisant', 'captage non adapté');
});

test('recyclage : R4222-10 (4 et 0,9 mg/m³), R4222-14, contrôle semestriel', ctx => {
  const base = { nature_polluant: 'Poussières sans effet spécifique', destination: 'Dans le même local', etat_epurateur: 'Bon état',
    surveillance_etat: 'Systèmes contrôlés et fonctionnels', type_local: 'Autres ateliers et locaux', effectif: '5',
    mode_air_neuf: 'Soufflage mécanique (CTA, centrale)', debit_air_neuf: '400', conc_gaine: '0,3', ref_gaine: '0,5',
    conc_inhalable: '3', conc_alveolaire: '0,5', mesure_8h: 'Oui', date_controle: '15/09/2026' };
  let d = calc(ctx, 'recyclage', base);
  eq([d.debit_min_air_neuf, d.avis_air_neuf, d.avis_gaine, d.avis_atmosphere, d.avis], ['300', 'Satisfaisant', 'Satisfaisant', 'Satisfaisant', 'Satisfaisant']);
  eq(d.prochain_controle, '15/03/2027', 'art. 4 b : six mois');
  eq(calc(ctx, 'recyclage', Object.assign({}, base, { conc_alveolaire: '1,2' })).avis_atmosphere, 'Non Satisfaisant', 'alvéolaire > 0,9');
  eq(calc(ctx, 'recyclage', Object.assign({}, base, { conc_inhalable: '4,5' })).avis_atmosphere, 'Non Satisfaisant', 'inhalable > 4');
  eq(calc(ctx, 'recyclage', Object.assign({}, base, { mesure_8h: 'Non' })).avis_atmosphere, 'Impossible de se prononcer', 'mesure ponctuelle');
  eq(calc(ctx, 'recyclage', Object.assign({}, base, { destination: 'Vers d’autres locaux', meme_nature: 'Non' })).avis, 'Non Satisfaisant', 'R4222-14');
  eq(calc(ctx, 'recyclage', Object.assign({}, base, { ref_gaine: '/' })).avis, 'Satisfaisant', 'sans valeur de référence : ignoré');
  eq(calc(ctx, 'recyclage', Object.assign({}, base, { surveillance_etat: 'Système défaillant' })).avis, 'Non Satisfaisant');
  eq(calc(ctx, 'recyclage', Object.assign({}, base, { nature_polluant: 'Poussières de bois', vlep: '1', conc_inhalable: '1,5' })).avis_atmosphere, 'Non Satisfaisant', 'VLEP bois');
  eq(calc(ctx, 'recyclage', Object.assign({}, base, { surveillance_etat: 'Aucun système de surveillance' })).avis, 'Non Satisfaisant', 'R4222-16 : surveillance obligatoire');
  eq(calc(ctx, 'recyclage', Object.assign({}, base, { destination: 'Vers un local à pollution non spécifique' })).avis, 'Non Satisfaisant', 'R4222-9');
  eq(calc(ctx, 'recyclage', Object.assign({}, base, { information_medecin_cse: 'Non' })).avis, 'Non Satisfaisant', 'R4222-17');
  eq(calc(ctx, 'recyclage', Object.assign({}, base, { information_medecin_cse: 'Non vérifié' })).avis, 'Satisfaisant', 'non vérifié : sans effet');
});

test('bureaux : soufflage sans ouvrant jugé sur l’air neuf, pas sur le volume', ctx => {
  const base = { type_local: 'Bureaux', volume: '30', effectif: '4', ouvrant_exterieur: 'Non', entree_air_exterieur: 'Non' };
  eq(calc(ctx, 'bureaux', Object.assign({}, base, { type_ventilation: 'Soufflage', debit_total_mesure: '400', pourcentage_air_neuf: '100' })).avis, 'Satisfaisant', 'soufflage 400 ≥ 100');
  eq(calc(ctx, 'bureaux', Object.assign({}, base, { type_ventilation: 'Double flux', debit_soufflage: '400', debit_extraction: '380' })).avis, 'Satisfaisant', '% d’air neuf vide : tout l’air soufflé compté');
  eq(calc(ctx, 'bureaux', Object.assign({}, base, { type_ventilation: 'Extraction', debit_total_mesure: '400' })).avis, 'Non Satisfaisant', 'extraction sans entrée d’air : pas d’air neuf');
});

test('pourquoi cet avis : explication fidèle au calcul', ctx => {
  const pq = (typeId, data) => { const inst = { id: 1, data: Object.assign({}, data) }; ctx.applyCalculations(typeId, inst); return { avis: inst.data.avis, txt: ctx.pourquoiAvis(typeId, inst).join(' | ') }; };
  let r = pq('bureaux', { type_local: 'Bureaux', volume: '30', effectif: '4', type_ventilation: 'Soufflage', debit_total_mesure: '400', ouvrant_exterieur: 'Non', entree_air_exterieur: 'Non' });
  assert(r.avis === 'Satisfaisant' && r.txt.includes('25 m³/h × 4 personnes = 100 m³/h') && r.txt.includes('tout l’air soufflé') && r.txt.includes('400 ≥ 100'), r.txt);
  r = pq('bureaux', { type_local: 'Bureaux', volume: '80', effectif: '4', type_ventilation: 'Extraction', debit_total_mesure: '60' });
  assert(r.avis === 'Satisfaisant' && r.txt.includes('volume du local compense'), r.txt);
  r = pq('bureaux', { type_local: 'Bureaux', volume: '80', effectif: '4', type_ventilation: 'Extraction', debit_total_mesure: '600', ouvrant_exterieur: 'Non', entree_air_exterieur: 'Non' });
  assert(r.avis === 'Non Satisfaisant' && r.txt.includes('pas d’apport d’air neuf'), r.txt);
  r = pq('sanitaires', { chambre_erp_individuelle: 'Non', wc_urinoirs: '1', lavabos: '1', individuel_collectif: 'Individuel', debit_mesure: '20' });
  assert(r.avis === 'Satisfaisant' && r.txt.includes('limité à 15 m³/h') && r.txt.includes('privatif'), r.txt);
  r = pq('sanitaires', { chambre_erp_individuelle: 'Non', wc_urinoirs: '4', lavabos: '3', individuel_collectif: 'Collectif', debit_mesure: '100' });
  assert(r.avis === 'Non Satisfaisant' && r.txt.includes('115 m³/h') && r.txt.includes('100 < 115'), r.txt);
  r = pq('local_specifique', { mesures_realisees: 'Air neuf seul', type_local: 'Ateliers ou Locaux avec Travail Physique Léger', effectif: '3', mode_air_neuf: 'Bouches / grilles mesurées', debit_air_neuf: '620' });
  assert(r.avis === 'Satisfaisant' && r.txt.includes('45 m³/h × 3 personnes = 135 m³/h') && r.txt.includes('ne compense pas'), r.txt);
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const h = ctx.pourquoiAvisHtml('hottes', m.installations.hottes[0]);
  assert(h.includes('Pourquoi cet avis ?') && h.includes('Critères évalués'), 'type générique : ' + h.slice(0, 200));
});

test('vue d’ensemble : compteurs-filtres, sous-groupes, retour à la vue d’origine', ctx => {
  const m = loadDemo(ctx);
  m.installations.bureaux = [];
  for (let i = 1; i <= 30; i++) m.installations.bureaux.push({ id: 'b' + i, data: { batiment: 'Bâtiment Z', reference_local: 'Bureau ' + i } });
  m.installations.sanitaires = [{ id: 's1', data: { batiment: 'Bâtiment Z', repere: 'WC 1' } }];
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.overviewMode = 'batiment'; ctx.state.overviewExpanded = {}; ctx.state.overviewFiltre = null;
  let h = ctx.renderSiteOverview(m);
  assert((h.match(/setOverviewFiltre\('(?:afaire|bad|done)'\)/g) || []).length === 3 && (h.match(/setOverviewFiltre\(/g) || []).length === 3, 'trois filtres');
  assert(!h.includes('Voir tout'), 'plus d’écran « Voir tout »');
  assert(!h.includes('Bureau 12'), 'grand bâtiment replié par défaut');
  ctx.state.overviewExpanded = { 'Bâtiment Z': true };
  h = ctx.renderSiteOverview(m);
  assert(h.includes('overview-sub-header') && h.includes('Bureaux / Salles de réunion') && !h.includes('Bureau 12'), 'sous-groupe par type, replié au-delà de 10');
  ctx.state.overviewExpanded = { 'Bâtiment Z': true, 'Bâtiment Z|bureaux': true };
  assert(ctx.renderSiteOverview(m).includes('Bureau 12'), 'sous-groupe déplié');
  ctx.state.overviewExpanded = {};
  ctx.state.overviewFiltre = 'bad';
  h = ctx.renderSiteOverview(m);
  assert(!h.includes('Bureau 12') && h.includes('aria-pressed="true"'), 'filtre non satisfaisant actif');
  ctx.state.overviewFiltre = 'afaire';
  assert(ctx.renderSiteOverview(m).includes('Bureau 12'), 'filtre « À faire » (fiches en cours comprises) : groupe déplié d’office');
  ctx.state.overviewFiltre = null;
  // Fiche ouverte depuis la vue d'ensemble : retour à la vue d'ensemble
  ctx.state.view = 'mission-detail';
  ctx.openOverviewInstallation('bureaux', 3);
  eq([ctx.state.view, ctx.vueRetourFiche()], ['installation-form', 'mission-detail']);
  ctx.state.retourVue = 'type-list';
  eq(ctx.vueRetourFiche(), 'type-list', 'depuis la liste du type');
});

test('plan : filtres sur les épingles, zoom, placement par bâtiment', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.overviewMode = 'plan'; ctx.state.planPlacement = null; ctx.state.planZoom = 1;
  const planId = m.plans[0].id;
  m.installations.bureaux = [];
  for (let i = 0; i < 6; i++) m.installations.bureaux.push({ id: 'pb' + i, data: { batiment: i < 3 ? 'Bât X' : 'Bât Y', reference_local: 'B' + i } });
  m.installations.bureaux[0].data._plan = { id: planId, x: 0.5, y: 0.5 };
  ctx.state.overviewFiltre = null;
  const tout = (ctx.renderSiteOverview(m).match(/class="plan-pin /g) || []).length;
  ctx.state.overviewFiltre = 'bad';
  const nsSeules = (ctx.renderSiteOverview(m).match(/class="plan-pin /g) || []).length;
  assert(nsSeules < tout, 'épingles filtrées : ' + nsSeules + ' / ' + tout);
  ctx.state.overviewFiltre = null;
  ctx.state.planZoom = 2;
  assert(ctx.renderSiteOverview(m).includes('style="width:200%;"'), 'zoom × 2');
  // zoom continu (pincement) : valeur quelconque conservée, bornée, et les boutons repartent du palier voisin
  ctx.state.planZoom = 2.37;
  const hz = ctx.renderSiteOverview(m);
  assert(hz.includes('style="width:237%;"') && hz.includes('× 2,4'), 'zoom continu × 2,37');
  eq(ctx.planZoomBorne(50), 6, 'zoom borné au maximum');
  eq(ctx.planZoomBorne(0.3), 1, 'zoom borné au plan entier');
  ctx.state.planZoom = 1;
  ctx.planDemarrerPlacement(planId);
  ctx.planChoisirBatiment('Bât Y');
  eq(ctx.state.planPlacement.key, 'bureaux:3', 'première à placer du bâtiment');
  ctx.planPasser();
  eq(ctx.state.planPlacement.key, 'bureaux:4', 'passer');
  const h = ctx.renderSiteOverview(m);
  assert(h.includes('Bât Y (3)') && h.includes('Bât X (2)'), 'bâtiments restant à placer');
  ctx.state.planPlacement = null;
});

test('questionnaire client : génération, import, reprise cochée', async ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  let genere = null, nom = '';
  ctx.XLSX.writeFile = (w, n) => { genere = w; nom = n; };
  ctx.telechargerQuestionnaire();
  await new Promise(r => setTimeout(r, 10));
  assert(genere && genere.SheetNames.join() === 'Installations,Site' && /_questionnaire_aeration\.xlsx$/.test(nom), 'classeur généré : ' + nom);
  const items = ctx.overviewOrderedItems(m);
  const bureau = items.find(it => it.type.id === 'bureaux'), hotte = items.find(it => it.type.id === 'hottes');
  bureau.inst.data.effectif = '';
  const entetes = ctx.qcEnTetes(), lb = ctx.qcLigne(bureau), lh = ctx.qcLigne(hotte);
  eq(lh[4], '—', 'effectif sans objet pour une hotte');
  assert(lh[5] && lh[5] !== '—', 'grandeur de référence de la hotte : ' + lh[5]);
  // Le client remplit : effectif du bureau, référence de la hotte, remarque ; feuille Site
  lb[4] = '6'; lh[6] = '0,5'; lh[entetes.length - 1] = 'Hotte arrêtée le vendredi';
  const wb = ctx.XLSX.utils.book_new();
  ctx.XLSX.utils.book_append_sheet(wb, ctx.XLSX.utils.aoa_to_sheet([['Questionnaire'], [], entetes, lb, lh]), 'Installations');
  ctx.XLSX.utils.book_append_sheet(wb, ctx.XLSX.utils.aoa_to_sheet([['Question', 'Réponse'], ['Interlocuteur sur place (nom, téléphone)', 'M. Martin 06 00 00 00 00']]), 'Site');
  const lu = ctx.XLSX.read(ctx.XLSX.write(wb, { type: 'array', bookType: 'xlsx' }), { type: 'array' });
  const r = ctx.qcAnalyser(lu, m);
  const eff = r.props.find(p => p.champ === 'effectif');
  assert(eff && eff.valeur === '6' && eff.coche, 'effectif proposé et coché');
  assert(r.props.some(p => p.it.inst === hotte.inst && p.champ !== '_note' && p.valeur === '0,5'), 'référence de la hotte proposée');
  assert(r.props.some(p => p.champ === '_note' && p.affiche === 'Hotte arrêtée le vendredi'), 'remarque en note de visite');
  eq(r.site.length, 1, 'réponse sur le site');
  ctx.state.qc = { props: r.props, site: r.site, siteCoche: true };
  ctx.alert = () => {};
  ctx.qcAppliquer();
  eq(bureau.inst.data.effectif, '6', 'effectif repris');
  assert(m.notesSite.includes('M. Martin'), 'notes du site');
  assert(String(hotte.inst.data._note).includes('Client : Hotte arrêtée'), 'note de la hotte');
});

test('grands sites : niveau, reprendre, à revoir, série, tableau', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.overviewMode = 'batiment'; ctx.state.overviewFiltre = null;
  // Niveau : champ ajouté après le bâtiment, dans le schéma et l'étape de saisie
  const tb = ctx.getInstallationType('bureaux');
  eq(tb.fields[tb.fields.findIndex(f => f.key === 'batiment') + 1].key, 'niveau');
  assert(ctx.WIZARD_STEPS.bureaux[0].fields.indexOf('niveau') === 1, 'niveau dans l’identification');
  assert(ctx.duplicationFieldKeys('sanitaires').indexOf('niveau') !== -1, 'niveau repris à la duplication des sanitaires');
  m.installations.bureaux = [];
  for (let i = 1; i <= 10; i++) m.installations.bureaux.push({ id: 'g' + i, data: { batiment: 'Bât N', niveau: i <= 5 ? 'R+1' : 'R+2', reference_local: 'Bureau ' + (100 + i) } });
  ctx.state.overviewExpanded = { 'Bât N': true };
  let h = ctx.renderSiteOverview(m);
  assert(h.includes('Niveau R+1') && h.includes('Niveau R+2'), 'bâtiment rangé par niveau');
  assert(h.includes("ouvrirTableau('bureaux','Bât N','R+1')"), 'lien Tableau du niveau');
  // Dupliquer en série
  ctx.state.currentTypeId = 'bureaux'; ctx.state.currentInstIndex = 9;
  ctx.prompt = () => '3';
  ctx.gsDupliquerSerie('bureaux', 9);
  eq(m.installations.bureaux.slice(10).map(x => x.data.reference_local), ['Bureau 111', 'Bureau 112', 'Bureau 113']);
  eq(m.installations.bureaux[10].data.niveau, 'R+2', 'configuration reprise');
  eq(ctx.gsNomsSerie('Local 09', 2), ['Local 10', 'Local 11']);
  eq(ctx.gsNomsSerie('Atelier', 2), ['Atelier 2', 'Atelier 3']);
  // À revoir et reprendre
  ctx.state.currentInstIndex = 2;
  ctx.gsBasculerRevoir('bureaux');
  ctx.gsMemoriserFiche(m, 'bureaux', m.installations.bureaux[2]);
  h = ctx.renderSiteOverview(m);
  assert(h.includes('Continuer') && h.includes('Bureau 103'), 'reprise');
  ctx.state.view = 'rapport';
  assert(/À revoir \(1\)[\s\S]*Bureau 103/.test(ctx.renderRapport()), 'fiche à revoir dans l’onglet Rapport');
  ctx.state.view = 'mission-detail';
  ctx.state.overviewFiltre = 'afaire';
  eq(ctx.navARevoir(m).map(x => x.inst.id), ['g3'], 'à revoir : une fiche');
  assert(ctx.renderSiteOverview(m).includes('Bureau 103'), 'filtre « À faire »');
  ctx.state.overviewFiltre = null;
  const v = ctx.computeVerification(m);
  assert(v.items.some(x => x.aRevoir), 'rappel avant de partir');
  // Saisie en tableau
  ctx.scrollTo = () => {};
  ctx.ouvrirTableau('bureaux', 'Bât N', 'R+1');
  h = ctx.renderSaisieTableau();
  eq((h.match(/<tr>/g) || []).length - 1, 5, 'cinq lignes au niveau R+1');
  const inst = m.installations.bureaux[0];
  Object.assign(inst.data, { type_local: 'Bureaux', type_ventilation: 'Extraction', volume: '40' });
  ctx.document.getElementById = () => null;
  ctx.tbSaisir(0, 'effectif', { value: '2' }, false);
  ctx.tbSaisir(0, 'debit_total_mesure', { value: '80' }, false);
  eq([inst.data.effectif, inst.data.avis], ['2', 'Satisfaisant'], 'avis calculé depuis le tableau');
  ctx.tbAjouterLigne();
  const der = m.installations.bureaux[m.installations.bureaux.length - 1].data;
  eq([der.batiment, der.niveau], ['Bât N', 'R+1'], 'nouvelle ligne dans le bâtiment et le niveau');
});

test('ordre de visite, fiches voisines, reste à faire par bâtiment', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.overviewMode = 'batiment';
  const bats = ctx.gsBatimentsDeLaMission(m).map(b => b.nom);
  ctx.gsDeplacerBatiment(bats.length - 1, -1);
  const ordre = ctx.groupByBatiment(ctx.overviewOrderedItems(m)).map(g => g.key);
  eq(ordre[bats.length - 2], bats[bats.length - 1], 'dernier bâtiment remonté d’un cran');
  ctx.gsOrdreAlphabetique();
  assert(!m.ordreBatiments, 'retour à l’ordre alphabétique');
  const items = ctx.overviewOrderedItems(m);
  const v = ctx.gsVoisines(items[1].type.id, items[1].idx);
  assert(v.prec.inst === items[0].inst && v.suiv.inst === items[2].inst, 'fiches voisines dans l’ordre de la liste');
  ctx.state.retourVue = 'saisie-tableau';
  ctx.scrollTo = () => {};
  ctx.gsAllerFiche(items[2].type.id, items[2].idx);
  eq([ctx.state.view, ctx.state.retourVue], ['installation-form', 'saisie-tableau'], 'écran de retour conservé');
  const h = ctx.gsResteParBatimentHtml(items);
  assert(h.includes('Reste à faire par bâtiment') && h.includes('à compléter'), 'reste à faire dans le bilan');
});

test('tri alphabétique dans les bâtiments, recherche par numéro', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.overviewMode = 'batiment';
  m.installations.bureaux = [10, 2, 104, 1040].map(n => ({ id: 'n' + n, data: { batiment: 'Bât T', reference_local: 'Bureau ' + n } }));
  m.installations.sanitaires.push({ id: 'wc', data: { batiment: 'Bât T', repere: 'Accueil WC' } });
  const g = ctx.groupByBatiment(ctx.overviewOrderedItems(m)).find(x => x.key === 'Bât T');
  eq(g.items.map(it => ctx.overviewRowTitle(it)), ['Accueil WC', 'Bureau 2', 'Bureau 10', 'Bureau 104', 'Bureau 1040']);
  ctx.state.view = 'mission-detail';
  ctx.overviewSearchEntree('104');
  eq([ctx.state.view, ctx.getCurrentInstallation('bureaux').data.reference_local], ['installation-form', 'Bureau 104'], '« 104 » ouvre Bureau 104, pas 1040');
  ctx.state.view = 'mission-detail';
  ctx.overviewSearchEntree('Bureau');
  eq(ctx.state.view, 'mission-detail', 'plusieurs résultats : rien n’est ouvert');
  assert(typeof ctx.entreeSuivante === 'function', 'touche Entrée branchée');
});

test('fiche : cases manquantes à « Terminé », − / +, commentaire sur plusieurs fiches', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.currentTypeId = 'bureaux';
  m.installations.bureaux.push({ id: 'v1', data: { batiment: 'Bât V', reference_local: 'Bureau vide' } });
  ctx.state.currentInstIndex = m.installations.bureaux.length - 1;
  ctx.state.view = 'installation-form';
  ctx.finishInstallation('bureaux', false);
  assert(ctx.state.manquesFiche && ctx.state.manquesFiche.list.some(f => f.label === 'Effectif'), 'cases manquantes signalées');
  eq(ctx.state.view, 'installation-form', 'on reste sur la fiche');
  ctx.state.manquesFiche = null;
  ctx.finishInstallation('bureaux', false, true);
  assert(ctx.state.view !== 'installation-form', 'terminer quand même');
  // − / +
  ctx.state.view = 'installation-form';
  ctx.ficheIncrement('bureaux', 'effectif', 1); ctx.ficheIncrement('bureaux', 'effectif', 1); ctx.ficheIncrement('bureaux', 'effectif', -1);
  eq(m.installations.bureaux[ctx.state.currentInstIndex].data.effectif, '1');
  ctx.ficheIncrement('bureaux', 'effectif', -1); ctx.ficheIncrement('bureaux', 'effectif', -1);
  eq(m.installations.bureaux[ctx.state.currentInstIndex].data.effectif, '0', 'jamais négatif');
  assert(ctx.ficheEstEntier({ key: 'wc_urinoirs' }) && !ctx.ficheEstEntier({ key: 'volume' }), 'nombres entiers seulement');
  // Commentaire sur plusieurs fiches
  const src = ctx.state.currentInstIndex;
  m.installations.bureaux[src].data.commentaire = 'Bouches encrassées.';
  m.installations.bureaux[0].data.commentaire = 'Remarque existante.';
  ctx.state.comMulti = { typeId: 'bureaux', key: 'commentaire', src: src, coches: { 0: true, 1: true } };
  ctx.ficheComAppliquer();
  eq(m.installations.bureaux[0].data.commentaire, 'Remarque existante.\nBouches encrassées.', 'ajouté à la suite');
  ctx.performUndo();
  eq(m.installations.bureaux[0].data.commentaire, 'Remarque existante.', 'annulable');
});

test('compléter à la suite, annuler une valeur remplacée', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.scrollTo = () => {};
  ctx.document.querySelectorAll = () => [];
  const avant = ctx.parcoursCompte(m);
  assert(avant >= 1, 'au moins une fiche incomplète dans la démo');
  ctx.parcoursDemarrer();
  eq([ctx.state.view, ctx.state.retourVue], ['installation-form', 'verification-depart'], 'première fiche incomplète ouverte');
  const premiere = ctx.getCurrentInstallation(ctx.state.currentTypeId);
  ctx.parcoursSuivante();
  if (avant === 1) eq(ctx.state.view, 'verification-depart', 'fin du parcours');
  else assert(ctx.getCurrentInstallation(ctx.state.currentTypeId) !== premiere, 'fiche suivante');
  ctx.parcoursArreter();
  eq(ctx.state.parcoursManques, null);
  // Annuler une valeur remplacée
  ctx.state.currentTypeId = 'bureaux'; ctx.state.currentInstIndex = 0; ctx.state.view = 'installation-form';
  const inst = m.installations.bureaux[0], ancien = inst.data.volume;
  assert(ancien, 'volume renseigné dans la démo');
  ctx.gwField('bureaux', 'volume', '999');
  eq(inst.data.volume, '999');
  assert(ctx.state.undoToast && /remplacé par 999/.test(ctx.state.undoToast.message), 'bandeau Annuler : ' + (ctx.state.undoToast && ctx.state.undoToast.message));
  ctx.performUndo();
  eq(inst.data.volume, ancien, 'valeur retrouvée');
  ctx.state.undoToast = null;
  inst.data.niveau = '';
  ctx.gwField('bureaux', 'niveau', 'R+1');
  assert(!ctx.state.undoToast, 'pas de bandeau à la première saisie');
});

test('rapport : index des installations ; synthèse par bâtiment à part', async ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  initPdfAssets(ctx);
  const dd = ctx.pdfBuildRapportDocDefinition(m);
  const json = JSON.stringify(dd.content);
  assert(json.includes('INDEX DES INSTALLATIONS') && json.includes('"pageReference":"idx-'), 'index en annexe avec renvois de page');
  const ancres = Object.values(ctx.PDF_INDEX_ANCRES);
  assert(ancres.some(a => a.indexOf('idx-inst-') === 0), 'page exacte pour les types à une fiche par installation');
  ancres.forEach(a => assert(json.includes('"id":"' + a + '"'), 'repère présent : ' + a));
  const pages = pageCount(await pdfBuffer(ctx.pdfMake.createPdf(dd)));
  assert(pages >= 56 && pages <= 78, 'pages du rapport avec l’index : ' + pages);
  const ds = ctx.syntheseBatimentsDocDefinition(m, null);
  eq(badStrings(ds.content), [], 'valeurs mal formées dans la synthèse');
  const js = JSON.stringify(ds.content);
  assert(js.includes('SYNTHÈSE PAR BÂTIMENT') && js.includes('Bâtiment B - Production') && js.includes('fait seul foi'), 'synthèse par bâtiment');
  assert(pageCount(await pdfBuffer(ctx.pdfMake.createPdf(ds))) >= 1, 'PDF de la synthèse');
});

test('observations à rédiger, zip des photos, équilibre double flux, versions du rapport', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  // Observations à rédiger
  const ns = ctx.overviewOrderedItems(m).find(it => it.status.cls === 'status-bad' && ctx.SYNTHESE_CONFIG[it.type.id] && ctx.SYNTHESE_CONFIG[it.type.id].commentaire);
  ns.inst.data[ctx.SYNTHESE_CONFIG[ns.type.id].commentaire] = '';
  assert(ctx.observationsARediger(m).some(x => x.it.inst === ns.inst), 'non satisfaisante sans observation repérée');
  assert(ctx.renderVerificationDepart().includes('Observations à rédiger'), 'rappel avant de partir');
  // Zip : format lisible (signature, entrées, CRC connu)
  ctx.Blob = Blob;
  eq(ctx.crc32(new TextEncoder().encode('123456789')).toString(16), 'cbf43926', 'CRC-32');
  const zip = ctx.zipCreer([{ nom: 'Bât A/photo – 1.jpg', data: new Uint8Array([1, 2, 3]) }, { nom: 'Bât B/x.jpg', data: new Uint8Array([4]) }]);
  assert(zip.size > 100 && zip.type === 'application/zip', 'zip produit');
  // Équilibre double flux
  const d = { type_ventilation: 'Double flux', debit_soufflage: '600', debit_extraction: '380' };
  assert(/surpression/.test(ctx.equilibreDoubleFlux(d)), 'surpression signalée');
  assert(ctx.equilibreDoubleFlux(Object.assign({}, d, { debit_extraction: '560' })) === null, 'écart faible : rien');
  assert(/dépression/.test(ctx.equilibreDoubleFlux(Object.assign({}, d, { debit_extraction: '900' }))), 'dépression signalée');
  // Versions du rapport
  assert(ctx.rapportModifications(m) === null, 'pas de version précédente');
  ctx.rapportMemoriserVersion(m);
  m.donneesInternes.natureRevision = 'Version B';
  const b = m.installations.bureaux[0], avant = b.data.volume;
  b.data.volume = '999'; ctx.applyCalculations('bureaux', b);
  m.installations.bureaux.push({ id: 'nouv', data: { batiment: 'Bât X', reference_local: 'Bureau ajouté' } });
  const res = ctx.rapportModifications(m);
  assert(res && res.ref.nature === 'Version initiale', 'comparaison avec la version initiale');
  const txt = JSON.stringify(res.lignes);
  assert(txt.includes('→ 999') && txt.includes(String(avant)), 'valeur modifiée : ' + txt.slice(0, 200));
  assert(txt.includes('Installation ajoutée'), 'installation ajoutée');
  ctx.rapportMemoriserVersion(m); ctx.rapportMemoriserVersion(m);
  eq(m._versionsRapport.map(v => v.nature), ['Version initiale', 'Version B'], 'une copie par version');
});

test('doublons possibles, notes pour la visite suivante', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  eq(ctx.doublonsPossibles(m).length, 0, 'démo sans doublon');
  const b = m.installations.bureaux[0];
  m.installations.bureaux.push({ id: 'dbl', data: { batiment: b.data.batiment, reference_local: ' ' + b.data.reference_local.toUpperCase() + ' ' } });
  const gr = ctx.doublonsPossibles(m);
  assert(gr.length === 1 && gr[0].length === 2, 'doublon repéré malgré casse et espaces');
  assert(ctx.renderVerificationDepart().includes('Doublons possibles'), 'affiché avant de partir');
  m.installations.bureaux.pop();
  // Notes pour la visite suivante
  m.installations.hottes[0].data._nonControle = { motif: 'Accès impossible', precision: 'nacelle absente' };
  m.installations.hottes[1].data._aRevoir = true;
  ctx.state.memoire = null;
  const props = ctx.memoirePropositions(m);
  assert(props.some(p => /Non contrôlée en \d{4} : Accès impossible \(nacelle absente\)/.test(p.texte)), 'non contrôlée proposée');
  assert(props.some(p => /à revoir/.test(p.texte)), 'à revoir proposé');
  assert(ctx.renderVerificationDepart().includes('Pour la prochaine visite'), 'bloc affiché');
  ctx.memoireAppliquer();
  assert(/Accès impossible/.test(m.installations.hottes[0].data._note), 'note ajoutée');
  ctx.state.memoire = null;
  assert(!ctx.memoirePropositions(m).some(p => p.it.inst === m.installations.hottes[0]), 'pas reproposée une fois notée');
  ctx.performUndo();
  assert(!m.installations.hottes[0].data._note, 'annulable');
});

test('rappel de sauvegarde', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state._sauvOuvert = true; // liste dépliée (v2.37)
  const il_y_a = h => Date.now() - h * 3600 * 1000;
  m.createdAt = new Date(il_y_a(10)).toISOString();
  m.installations.bureaux[0].data._mod = il_y_a(1);
  delete m._sauvegarde;
  assert(ctx.missionsASauvegarder().length === 1 && ctx.rappelSauvegardeHtml().includes('aucune copie envoyée'), 'modifiée, jamais envoyée, créée il y a 10 h');
  ctx.marquerSauvegarde(m);
  eq(ctx.missionsASauvegarder().length, 0, 'copie envoyée');
  m._sauvegarde = il_y_a(7); m.installations.bureaux[0].data._mod = il_y_a(0.5);
  assert(ctx.rappelSauvegardeHtml().includes('il y a 7 h'), 'modifiée après une copie de 7 h');
  m._sauvegarde = il_y_a(2);
  eq(ctx.missionsASauvegarder().length, 0, 'copie récente : pas de rappel');
  m._sauvegarde = il_y_a(8); m.installations.bureaux.forEach(i => { if (i.data._mod > m._sauvegarde) i.data._mod = il_y_a(9); });
  Object.keys(m.installations).forEach(t => m.installations[t].forEach(i => { if (i.data._mod && i.data._mod > m._sauvegarde) i.data._mod = il_y_a(9); }));
  eq(ctx.missionsASauvegarder().length, 0, 'rien modifié depuis la copie : pas de rappel');
  ctx.state._sauvOuvert = false;
});

test('fiches alignées sur le Rapso : cases réclamées, listes avec valeur imposée', ctx => {
  const manques = (typeId, data) => ctx.verifMissingFields(ctx.getInstallationType(typeId), { data }).map(f => f.label);
  // CTA : filtration masquée tant qu'on ne l'affiche pas (bouton du Rapso)
  assert(!manques('cta', {}).some(l => /filtre/i.test(l)), 'filtration CTA non réclamée');
  assert(manques('cta', { afficher_filtration: 'Oui' }).some(l => /Pré-filtre/.test(l)), 'filtration réclamée une fois affichée');
  // Température / pression dans le conduit, commentaires, valeurs N-1 : facultatives
  const ext = manques('extracteur', {});
  assert(!ext.some(l => /Température|Pression statique|N-1|Observation/.test(l)), 'extracteur : ' + ext.join(', '));
  // Locaux de charge : une grille à la fois, rien d'obligatoire dans une grille
  const lc = manques('locaux_charge', {});
  assert(!lc.some(l => /Largeur|Diamètre|Valeur mesurée/.test(l)), 'grilles non réclamées : ' + lc.join(', '));
  const t = ctx.getInstallationType('locaux_charge'), f2 = t.fields.find(f => f.key === 'grille2_largeur');
  assert(!ctx.evalShowIf(f2.showIf, {}), 'grille 2 masquée');
  assert(ctx.evalShowIf(f2.showIf, { grille1_diametre: '30' }), 'grille 2 affichée après la grille 1');
  // Bras : commentaire seulement si non adapté ; vitesse de captage imposée par la condition (liste Rapso)
  const bras = ctx.getInstallationType('bras_aspiration');
  const com = bras.fields.find(f => f.key === 'commentaire_1');
  assert(!ctx.evalShowIf(com.showIf, { adapte_situation: 'Oui' }) && ctx.evalShowIf(com.showIf, { adapte_situation: 'Non' }), 'commentaire si non adapté');
  const inst = { data: { conditions_dispersion: 'Emission à faible vitesse en air modérément calme', vitesse_captage: '2' } };
  ctx.applyCalculations('bras_aspiration', inst);
  eq(inst.data.vitesse_captage, '0.5', 'vitesse imposée');
  const gaz = { data: { conditions_dispersion: 'Gaz et vapeurs', vitesse_captage: '0.3' } };
  ctx.applyCalculations('bras_aspiration', gaz);
  eq(gaz.data.vitesse_captage, '0.3', 'gaz et vapeurs : saisie gardée');
  const cond = bras.fields.find(f => f.key === 'conditions_dispersion');
  assert(ctx.selectOptionsHtml(cond, '').includes('modérément calme — 0,5 m/s'), 'vitesse affichée dans la liste');
  assert(ctx.selectOptionsHtml(cond, 'Projection à grande vitesse').includes('selected>Projection à grande vitesse'), 'ancienne valeur conservée');
});

test('installations diverses : le conduit n’est demandé qu’avec la vitesse de transport (retour terrain 28/10)', ctx => {
  const t = ctx.getInstallationType('installations_diverses');
  const vis = (key, data) => { const f = t.fields.find(x => x.key === key); return ctx.evalShowIf(f.showIf, data); };
  const vpe = { mesures_choisies: ["Vitesse au point d'émission"] }, vt = { mesures_choisies: ['Vitesse de transport'] };
  ['gaine', 'forme_section', 'diametre_cote1', 'temperature_conduit', 'pression_statique', 'masse_volumique', 'debit_vt'].forEach(k => {
    assert(!vis(k, vpe), k + ' masqué avec la seule vitesse au point d’émission');
    assert(vis(k, vt), k + ' affiché avec la vitesse de transport');
  });
  assert(!vis('cote2', { mesures_choisies: ["Vitesse au point d'émission"], forme_section: 'Rectangulaire' }), 'côté 2 masqué sans vitesse de transport');
  assert(vis('cote2', { mesures_choisies: ['Vitesse de transport'], forme_section: 'Rectangulaire' }), 'côté 2 affiché en rectangulaire');
  const d = { batiment: 'H', localisation: 'Banc', date_controle: '01/10/2026', reference_equipement: 'B1', etat_visuel_reseau: 'En bon état',
    test_fumigene: 'Toute la fumée a été aspirée', mesures_choisies: ["Vitesse au point d'émission"], vpe_mesuree: '10',
    vpe_conditions_dispersion: 'Emission à faible vitesse en air modérément calme', vpe_reference: '/' };
  const manques = ctx.verifMissingFields(t, { data: d }).map(m => m.key || m.label || String(m));
  assert(!manques.some(m => /temperature|pression|forme_section|diametre|Température|Pression|Forme|Diamètre/.test(m)), 'conduit encore réclamé : ' + manques.join(', '));
});

test('torches : un point tant que le nombre n’est pas choisi ; reprise depuis une installation voisine', ctx => {
  const t = ctx.getInstallationType('torches_aspirantes');
  const vis = (key, data) => { const f = t.fields.find(x => x.key === key); return ctx.evalShowIf(f.showIf, data); };
  assert(vis('torche1_vitesse_centre', {}) && !vis('torche2_vitesse_centre', {}), 'un seul point par défaut');
  assert(vis('torche3_vitesse_centre', { nombre_points_mesure: '3' }) && !vis('torche4_vitesse_centre', { nombre_points_mesure: '3' }), '3 points choisis');
  assert(vis('torche5_vitesse_centre', { torche5_vitesse_centre: '80' }), 'point déjà rempli (ancienne fiche) toujours affiché');
  const manques = ctx.verifMissingFields(t, { data: {} }).length;
  assert(manques < 12, 'fiche vierge : ' + manques + ' cases réclamées');

  const m = { id: 'm1', installations: { sorbonnes: [
    { id: 'a', data: { reference_equipement: 'SO-01', temperature: '21.5', hygrometrie: '45', pression_atmospherique: '1013', appareils_mesure: 'KIMO' } },
    { id: 'b', data: { reference_equipement: 'SO-02' } }],
    bras_aspiration: [
    { id: 'c', data: { reference_equipement: 'P1', etat_visuel: 'En bon état', etat_conduits: 'En bon état', test_fumigene: 'Non réalisé', conditions_dispersion: 'Gaz et vapeurs', vitesse_moyenne: '8' } },
    { id: 'd', data: { reference_equipement: 'P2', test_fumigene: 'Non réalisé' } }] }, typesSelectionnes: ['sorbonnes', 'bras_aspiration'] };
  ctx.state.missions = [m]; ctx.state.currentMissionId = 'm1'; ctx.state.currentInstIndex = 1;
  // Écrans repérés par champ, pas par titre (écrans regroupés le 2026-11-27)
  const steps = ctx.WIZARD_STEPS.sorbonnes, etape = steps.findIndex(s => s.fields.includes('temperature'));
  const html = ctx.repriseVoisineHtml('sorbonnes', steps, etape, m.installations.sorbonnes[1]);
  assert(html.includes('SO-01') && html.includes('21,5 °C'), 'bouton de reprise : ' + html.slice(0, 120));
  ctx.repriseVoisineAppliquer('sorbonnes', 0, etape);
  eq(m.installations.sorbonnes[1].data.temperature, '21.5', 'température reprise');
  eq(m.installations.sorbonnes[1].data.appareils_mesure, 'KIMO', 'appareils repris');
  eq(ctx.repriseVoisineHtml('sorbonnes', steps, etape, m.installations.sorbonnes[1]), '', 'plus de bouton une fois repris');
  // Bras : constats repris, jamais la mesure ; un seul champ à gagner = pas de bouton
  const sb = ctx.WIZARD_STEPS.bras_aspiration, ev = sb.findIndex(s => s.fields.includes('etat_visuel'));
  const hb = ctx.repriseVoisineHtml('bras_aspiration', sb, ev, m.installations.bras_aspiration[1]);
  assert(hb.includes('P1') && !hb.includes('Non réalisé'), 'bouton bras sans le champ déjà identique : ' + hb.slice(0, 160));
  ctx.repriseVoisineAppliquer('bras_aspiration', 0, ev);
  const d = m.installations.bras_aspiration[1].data;
  eq([d.etat_visuel, d.etat_conduits, d.vitesse_moyenne], ['En bon état', 'En bon état', undefined], 'constats repris, pas la mesure');
  // Condition de dispersion : seule sur l'écran des références, un seul champ à gagner = pas de bouton
  const cd = sb.findIndex(s => s.fields.includes('conditions_dispersion'));
  eq(ctx.repriseVoisineHtml('bras_aspiration', sb, cd, d), '', 'un seul champ : pas de bouton');
});

test('recyclage : rapport semestriel autonome, synthèse sans « conforme » non contrôlé', async ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  initPdfAssets(ctx);
  const d = m.installations.recyclage[0].data;
  eq([d.avis_cinquieme, d.avis_surveillance, d.avis], ['Satisfaisant', 'Satisfaisant', 'Satisfaisant'], 'démo conforme');
  // Surveillance non testée : jamais « conforme »
  const inst = JSON.parse(JSON.stringify(m.installations.recyclage[0]));
  inst.data.surveillance_test = 'Non testés';
  ctx.applyCalculations('recyclage', inst);
  const l = ctx.rrLignesSynthese(inst.data).find(x => /systèmes de surveillance$/.test(x[0]));
  eq(l[2], 'Impossible de se prononcer', 'surveillance non testée');
  eq(inst.data.avis, 'Impossible de se prononcer', 'avis global');
  // Dépassement du 1/5 de la VLEP (bois : 1 mg/m³ → 0,2)
  inst.data.surveillance_test = ctx.RC_TESTS[0]; inst.data.dt_total = '0,35';
  ctx.applyCalculations('recyclage', inst);
  eq([inst.data.conc_inhalable_gaine, inst.data.avis_cinquieme], ['0.35', 'Non Satisfaisant'], 'dépassement');
  // Facteur de correction appliqué
  inst.data.dt_total = '0,15'; inst.data.dt_facteur = '2';
  ctx.applyCalculations('recyclage', inst);
  eq(inst.data.conc_inhalable_gaine, '0.3', 'facteur de correction');
  // Ancienne fiche (concentration unique, état de surveillance) toujours évaluée
  const ancienne = { data: { nature_polluant: 'Poussières sans effet spécifique', destination: 'Dans le même local', etat_epurateur: 'Bon état',
    surveillance_etat: 'Systèmes contrôlés et fonctionnels', methode_mesure: 'Appareil à lecture directe', conc_gaine: '0,3', fraction_gaine: 'Fraction inhalable' } };
  ctx.applyCalculations('recyclage', ancienne);
  eq([ancienne.data.conc_inhalable_gaine, ancienne.data.avis_cinquieme, ancienne.data.avis_surveillance], ['0.3', 'Satisfaisant', 'Satisfaisant'], 'ancienne fiche');
  // Rapport
  const dd = ctx.pdfBuildRecyclageDocDefinition(m);
  eq(badStrings(dd.content), [], 'valeurs mal formées');
  const pages = pageCount(await pdfBuffer(ctx.pdfMake.createPdf(dd)));
  assert(pages >= 6 && pages <= 12, 'pages : ' + pages);
  // Mission « recyclage seul » : le bouton Rapport PDF produit ce rapport
  assert(ctx.rrMissionRecyclageSeule({ typesSelectionnes: ['recyclage'] }) && !ctx.rrMissionRecyclageSeule(m), 'recyclage seul');
});

test('recyclage v3.2 : pas de « Satisfaisant » sur une mesure inexploitable', ctx => {
  const S = 'Satisfaisant', N = 'Non Satisfaisant', I = 'Impossible de se prononcer';
  const base = { nature_polluant: ctx.RC_PSES, destination: 'Dans le même local', etat_epurateur: 'Bon état', information_medecin_cse: 'Oui', date_controle: '27/12/2026',
    systemes_surveillance: ['Pressostat / alarme de colmatage'], surveillance_test: ctx.RC_TESTS[0], methode_mesure: ctx.RC_PHOTOMETRE,
    regime_mesure: 'Procédé en production, recyclage en service', heure_debut: '10:00', heure_fin: '10:30', dt_total: '0,3', dt_resp: '0,05' };
  const avis = (x, attendu, quoi) => { const d = calc(ctx, 'recyclage', Object.assign({}, base, x)); eq([d.avis_cinquieme, d.avis], attendu, quoi); return d; };
  avis({}, [S, S], 'cas normal');
  avis({ regime_mesure: 'Recyclage en service, procédé à l’arrêt' }, [I, I], 'procédé à l’arrêt');
  avis({ heure_fin: '10:01' }, [I, I], '1 minute');
  avis({ heure_fin: '10:14' }, [I, I], '14 minutes');
  avis({ heure_fin: '10:15' }, [S, S], '15 minutes');
  avis({ heure_debut: '23:50', heure_fin: '00:10' }, [S, S], 'passage de minuit');
  avis({ heure_fin: '' }, [I, I], 'heure manquante');
  avis({ regime_mesure: '' }, [I, I], 'fonctionnement non renseigné');
  avis({ dt_resp: '' }, [I, I], 'RESP manquant');
  avis({ dt_total: '0,02', dt_resp: '0,15' }, [I, I], 'RESP > TOTAL');
  avis({ dt_total: '0,3', dt_resp: '2' }, [I, I], 'valeurs inversées : un dépassement n’est pas retenu non plus');
  // Un vrai dépassement reste un dépassement, même mesure courte ou machine arrêtée
  avis({ dt_total: '1,1' }, [N, N], 'dépassement');
  avis({ dt_total: '1,1', heure_fin: '10:05' }, [N, N], 'dépassement, mesure courte');
  // Gravimétrie : alvéolaire comprise dans l'inhalable
  const grav = { methode_mesure: ctx.RC_GRAVI, dt_total: '', dt_resp: '' };
  avis(Object.assign({ grav_inhalable: '0,3' }, grav), [I, I], 'alvéolaire à mesurer');
  avis(Object.assign({ grav_inhalable: '0,1' }, grav), [S, S], 'inhalable sous 0,18 : l’alvéolaire l’est aussi');
  // Agents : la mesure de poussières ne prouve pas le dépassement d'un métal
  const agent = (nom, vlep, fraction, x) => Object.assign({ nature_polluant: ctx.RC_AGENT, agent1_nom: nom, agent1_vlep: vlep, agent1_fraction: fraction }, x || {});
  avis(agent('Chrome VI', '0,001', 'Inhalable', { dt_total: '0,1', dt_resp: '0,08' }), [I, I], 'chrome VI : à analyser');
  avis(agent('Chrome VI', '0,001', 'Inhalable', { agent1_conc: '0,0001' }), [S, S], 'chrome VI analysé');
  avis(agent('Chrome VI', '0,001', 'Inhalable', { agent1_conc: '0,0003' }), [N, N], 'chrome VI analysé, dépassement');
  avis(agent('Poussières de bois', '1', 'Inhalable', { dt_total: '0,25' }), [N, N], 'bois : toute la poussière compte');
  // Gaz
  const gaz = { nature_polluant: ctx.RC_GAZ, agent1_nom: 'Toluène', agent1_vlep: '76,8', agent1_fraction: 'Gaz / vapeur', agent1_conc: '3', dt_total: '', dt_resp: '' };
  avis(gaz, [I, I], 'gaz au DustTrak');
  avis(Object.assign({}, gaz, { methode_mesure: 'Autre méthode' }), [S, S], 'gaz, méthode adaptée');
  // Surveillance contradictoire
  const surv = (x, attendu, quoi) => eq(calc(ctx, 'recyclage', Object.assign({}, base, x)).avis_surveillance, attendu, quoi);
  surv({ systemes_surveillance: ['Aucun'] }, I, 'aucun + testés');
  surv({ systemes_surveillance: ['Aucun'], surveillance_test: ctx.RC_TESTS[3] }, N, 'aucun système');
  surv({ systemes_surveillance: ['Aucun'], surveillance_test: '' }, N, 'aucun système, test vide');
  surv({ systemes_surveillance: ['Aucun', 'Contrôle visuel du rejet'] }, I, 'aucun + un autre');
  surv({ surveillance_test: ctx.RC_TESTS[3] }, I, 'un système coché, test « aucun »');
  surv({ systemes_surveillance: [] }, I, 'testés sans dire lesquels');
  // Atmosphère : silice comparée à la fraction alvéolaire
  eq(avis(agent('Silice (quartz)', '0,1', 'Alvéolaire', { agent1_conc: '0,01', conc_inhalable: '0,5', conc_alveolaire: '0,05', mesure_8h: 'Oui' }), [S, S], 'silice').avis_atmosphere, S, 'alvéolaire sous la VLEP');
  // La raison est écrite au rapport, sans « ≤ » ni phrase fausse sur le canal TOTAL
  const d = calc(ctx, 'recyclage', Object.assign({}, base, { heure_fin: '10:01' })), l = ctx.rrLignesSynthese(d)[0];
  assert(/trop courte/.test(l[3]) && !/≤/.test(l[3]), l[3]);
  const code = ['js/locaux-specifiques.js', 'js/rapport-recyclage.js'].map(f => fs.readFileSync(path.join(APP, f), 'utf8')).join('');
  assert(!/TOTAL \(majorant\)|qui la majore/.test(code), 'TOTAL n’est pas un majorant');
});

test('recyclage v3.2 : polluants proposés, mises en garde, aide, anciens avis signalés', ctx => {
  const R = ctx.RC_SUBSTANCES;
  R.forEach(s => { const x = ctx.rcSubstance(s.nom); assert(x && x.id === s.id, 'reconnu : ' + s.nom + ' → ' + (x && x.id)); assert(s.gaz || s.fraction, s.nom); });
  const cad = R.find(s => s.id === 'cadmium');
  eq([ctx.rcVlepDuJour(cad, '11/07/2027'), ctx.rcVlepDuJour(cad, '12/07/2027')], [0.004, 0.001], 'cadmium : valeur transitoire');
  eq([ctx.rcSubstance('poussières de plomb').id, ctx.rcSubstance('Fumées inox'), ctx.rcSubstance('')], ['plomb', null, null], 'métal avant poussière');
  const d = { nature_polluant: ctx.RC_AGENT }; ctx.rcPolluantRemplir(d, 1, R.find(s => s.id === 'bois'));
  eq([d.agent1_nom, d.agent1_vlep, d.agent1_fraction], ['Poussières de bois', '1', 'Inhalable']);
  const msg = x => ctx.rcAlertes(calc(ctx, 'recyclage', x)).map(a => a.texte).join('\n');
  assert(/déconseille/.test(msg(d)) && /VLEP saisie 5/.test(msg(Object.assign({}, d, { agent1_vlep: '5' }))) && !/VLEP saisie/.test(msg(d)), 'bois, VLEP');
  assert(/ne pas recycler/.test(msg({ localisation: 'Atelier soudure' })) && /Peinture/.test(msg({ localisation: 'Cabine de peinture' })) && /0,1 mg/.test(msg({ localisation: 'Fluides de coupe' })), 'activités');
  eq(msg({ localisation: 'Usinage plastique', nature_polluant: ctx.RC_PSES }), '', 'pas d’alerte sans raison');
  assert(/manche percée/.test(msg({ nature_polluant: ctx.RC_PSES, systemes_surveillance: ['Pressostat / alarme de colmatage'] })), 'pressostat seul');
  const demo = loadDemo(ctx).installations.recyclage[0];
  assert(/près de deux fois trop bas/.test(msg(demo.data)) && !/près de deux fois/.test(msg(Object.assign({}, demo.data, { dt_facteur: '1,1' }))), 'près de la limite, sans étalonnage');
  // Une mise en garde ne change pas l'avis
  eq(calc(ctx, 'recyclage', demo.data).avis, 'Satisfaisant', 'avis inchangé par les mises en garde');
  // Aide : champs réels, source toujours donnée
  const t = ctx.getInstallationType('recyclage');
  Object.keys(ctx.RC_AIDES).forEach(k => { assert(t.fields.some(f => f.key === k), k); assert(ctx.RC_AIDES[k].s && ctx.RC_AIDES[k].l.length, 'source : ' + k); });
  // Ancien avis trop favorable : gardé à l'ouverture, signalé par la carte « à revoir »
  const vieux = JSON.parse(JSON.stringify(demo)); vieux.data.heure_fin = '09:11'; vieux.data.duree_mesure = '1';
  const m = loadDemo(ctx); m.installations.recyclage = [vieux]; ctx.normalizeMission && ctx.normalizeMission(m);
  eq(vieux.data.avis, 'Satisfaisant', 'jamais changé en silence');
  eq(ctx.recalculEcartCalcul(t, vieux).apres, 'Impossible de se prononcer', 'signalé');
});

test('questions fréquentes : chaque fiche sourcée ou signalée, recherche', ctx => {
  const ids = new Set();
  ctx.FAQ_CAS.forEach(c => {
    assert(c.id && !ids.has(c.id), 'identifiant unique : ' + c.id); ids.add(c.id);
    assert(c.q && c.r && c.pourquoi && c.source, 'fiche complète : ' + c.id);
    assert(ctx.FAQ_THEMES.includes(c.theme), 'thème connu : ' + c.id);
    assert(c.nature === 'texte' || c.nature === 'interne', 'nature : ' + c.id);
    // Une fiche « source extérieure » cite un texte ou un guide
    if (c.nature === 'texte') assert(/Code du travail|arrêté|INRS|ED \d/i.test(c.source), 'source extérieure citée : ' + c.id);
  });
  assert(ctx.faqFiltrer('climatisé', '').map(c => c.id).includes('bureau-climatise'), 'recherche sans accent');
  assert(ctx.faqFiltrer('', 'Recyclage').every(c => c.theme === 'Recyclage'), 'filtre par thème');
  // Recherche par mots-clés de terrain (synonymes absents de la question)
  assert(ctx.faqFiltrer('toilettes', '').map(c => c.id).includes('sanitaires-tableau'), 'mot-clé synonyme');
  assert(ctx.faqFiltrer('WC bloc', '').map(c => c.id).includes('wc-cabines-bloc'), 'cas des WC en bloc');
  ctx.FAQ_MOTS_RAPIDES.forEach(mo => assert(ctx.faqFiltrer(mo, '').length > 0, 'mot rapide sans résultat : ' + mo));
  ctx.FAQ_THEMES.forEach(t => assert(ctx.faqFiltrer('', t).length > 0, 'thème vide : ' + t));
  // Une question ouverte reste une pratique interne et n'est jamais présentée comme validée
  ctx.FAQ_CAS.filter(c => c.ouvert).forEach(c => assert(c.nature === 'interne' && !c.valide, 'question ouverte : ' + c.id));
  const html = ctx.faqListeHtml(ctx.FAQ_CAS);
  assert(html.includes('Proposition interne, sans source extérieure : à valider par la DT') && html.includes('Proposition, à valider par la DT') && html.includes('Question ouverte : aucune source ne tranche'), 'statuts affichés');
  ctx.state.faqRecherche = 'soudage'; ctx.state.faqTheme = '';
  assert(ctx.renderFaq().includes('faq-mot active'), 'mot rapide actif');
  ctx.state.faqRecherche = ''; ctx.state.faqTheme = '';
  assert(ctx.renderFaq().includes('Poser une question à trancher'), 'écran');
});

test('plans en PDF : nom du niveau lu dans la page', ctx => {
  eq(ctx.planNomDepuisTexte('PLAN D’EVACUATION - REZ-DE-CHAUSSEE - Bât A'), 'RDC');
  eq(ctx.planNomDepuisTexte('Niveau R+1 bureaux'), 'R+1');
  eq(ctx.planNomDepuisTexte('Plan sous-sol -1 parking'), 'Sous-sol -1');
  eq(ctx.planNomDepuisTexte('2ème étage administratif'), '2ème étage');
  eq(ctx.planNomDepuisTexte('Légende extincteurs'), '');
});

test('démo complète : tous les types, avis calculés, rapport sans valeur mal formée', async ctx => {
  const env = JSON.parse(fs.readFileSync(path.join(APP, 'assets/demo/mission-demo-complete.json'), 'utf8'));
  const m = env.mission;
  ctx.normalizeMission(m);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  ctx.INSTALLATION_TYPES.forEach(t => assert((m.installations[t.id] || []).length > 0, 'type présent : ' + t.id));
  eq(m.typesSelectionnes.length, ctx.INSTALLATION_TYPES.length, 'tous les types sélectionnés');
  // Avis enregistrés = avis recalculés (la démo n'a pas d'avis écrit à la main)
  Object.keys(m.installations).forEach(t => (m.installations[t] || []).forEach(i => {
    const avant = JSON.stringify(i.data); ctx.applyCalculations(t, i);
    eq(JSON.stringify(i.data), avant, 'calculs à jour : ' + t + ' ' + ctx.overviewRowTitle({ type: ctx.getInstallationType(t), inst: i, idx: 0 }));
  }));
  initPdfAssets(ctx);
  const dd = ctx.pdfBuildRapportDocDefinition(m);
  eq(badStrings(dd.content), [], 'valeurs mal formées');
  const pages = pageCount(await pdfBuffer(ctx.pdfMake.createPdf(dd)));
  assert(pages > 75, 'pages : ' + pages);
});

test('bâtiments proposés, liste des niveaux', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const vide = { data: {} };
  const connus = ctx.gsBatimentsConnus(vide);
  eq(connus[0], 'Bâtiment B - Production', 'le plus utilisé en premier');
  const h = ctx.gwBigText('bureaux', ctx.getInstallationType('bureaux').fields.find(f => f.key === 'batiment'), vide);
  const hd = h.replace(/&#39;/g, "'").replace(/&#039;/g, "'");
  assert(hd.includes('bat-suggestions') && hd.includes("gwField('bureaux','batiment','Bâtiment B - Production');"), 'bâtiments proposés sous la case');
  const n = ctx.gwBigText('bureaux', ctx.getInstallationType('bureaux').fields.find(f => f.key === 'niveau'), { data: { niveau: 'Mezzanine' } });
  assert(n.includes('<select') && n.indexOf('>RDC<') < n.indexOf('>R+1<') && n.indexOf('>R+5<') < n.indexOf('>R-1<') && n.includes('<option selected>Mezzanine</option>') && n.includes('Autre…'), 'liste des niveaux, étages avant sous-sols, valeur libre gardée');
});

test('sanitaires : WC, douches, lavabos vides = 0, jamais manquants', ctx => {
  const t = ctx.getInstallationType('sanitaires');
  const inst = { data: { batiment: 'Bât S', repere: 'WC accueil', nom_usage: 'sanitaires', chambre_erp_individuelle: 'Non', wc_urinoirs: '1', individuel_collectif: 'Collectif', debit_mesure: '40', nombre_bouches: '1', etat_bouches: 'En bon état' } };
  ctx.applyCalculations('sanitaires', inst);
  eq([inst.data.debit_min_reglementaire, inst.data.avis], ['30', 'Satisfaisant'], 'douches et lavabos vides = 0');
  const manquants = ctx.verifMissingFields(t, inst).map(f => f.label);
  assert(!manquants.some(l => /Douches|Lavabos/.test(l)), 'pas signalés manquants : ' + manquants.join(', '));
  const f = t.fields.find(x => x.key === 'douches');
  assert(ctx.fieldLabelWithTag(f, ctx.fieldState(f, inst)).includes('vide = 0'), 'repère « vide = 0 »');
});

test('décapage (ED 768) : débit surfacique, grandes cabines, caisson, conduit', ctx => {
  const cab = 'Cabine de décapage au jet libre (opérateur à l’intérieur)';
  let d = calc(ctx, 'decapage', { type_installation: cab, deplacement_air: 'Déplacement vertical de l’air (du plafond vers le sol)',
    longueur: '6', largeur: '4', hauteur: '4', debit_extrait: '10000', etat_depoussiereur: 'Bon état' });
  eq([d.section_ventilee, d.debit_minimal, d.avis_debit, d.grande_cabine], ['24', '9600', 'Satisfaisant', 'Non'], '400 m³/h × 24 m²');
  eq(d.avis, 'Satisfaisant');
  d = calc(ctx, 'decapage', { type_installation: cab, deplacement_air: 'Déplacement horizontal de l’air', longueur: '6', largeur: '4', hauteur: '4', debit_extrait: '10000' });
  eq([d.debit_minimal, d.avis_debit], ['16000', 'Non Satisfaisant'], '1 000 m³/h × (4 × 4)');
  d = calc(ctx, 'decapage', { type_installation: cab, deplacement_air: 'Déplacement vertical de l’air (du plafond vers le sol)', longueur: '16', largeur: '5', hauteur: '5',
    debit_extrait: '40000', debit_introduit: '36000', operations_tres_polluantes: 'Oui', etat_depoussiereur: 'Bon état' });
  eq([d.grande_cabine, d.taux_renouvellement, d.avis_taux], ['Oui', '90', 'Non Satisfaisant'], 'grande cabine très polluante : > 120 vol/h');
  d = calc(ctx, 'decapage', { type_installation: 'Caisson de grenaillage (manipulation par manchons)', vitesse_ouvertures: '2,5', vitesse_conduit: '22', etat_depoussiereur: 'Bon état' });
  eq([d.avis_ouvertures, d.avis_conduit, d.avis], ['Non Satisfaisant', 'Satisfaisant', 'Non Satisfaisant'], 'caisson : 3 m/s');
});

test('fluides de coupe (ED 972) : captage, recyclage, atmosphère', ctx => {
  const base = { type_captage: 'Captage enveloppant (machine capotée)', depression_capot: '30', debit_mesure: '600', debit_reference: '/',
    traitement: 'Rejet à l’extérieur', brouillard: 'Aucun brouillard visible' };
  let d = calc(ctx, 'fluide_coupe', base);
  eq([d.avis_capot, d.avis_debit, d.avis_traitement, d.avis_atelier, d.avis], ['Satisfaisant', 'Sans Objet - Absence de Val. de Réf.', 'Satisfaisant', 'Satisfaisant', 'Satisfaisant']);
  eq(calc(ctx, 'fluide_coupe', Object.assign({}, base, { depression_capot: '10' })).avis, 'Non Satisfaisant', 'capot < 20 Pa');
  eq(calc(ctx, 'fluide_coupe', Object.assign({}, base, { traitement: 'Épurateur sur la machine rejetant dans l’atelier' })).avis, 'Non Satisfaisant');
  eq(calc(ctx, 'fluide_coupe', Object.assign({}, base, { traitement: 'Recyclage centralisé avec by-pass vers l’extérieur', conc_aval: '0,15' })).avis_traitement, 'Non Satisfaisant', 'aval > 0,1');
  eq(calc(ctx, 'fluide_coupe', Object.assign({}, base, { conc_atelier: '0,7', mesure_8h: 'Oui' })).avis_atelier, 'Non Satisfaisant', 'objectif 0,5 mg/m³');
  eq(calc(ctx, 'fluide_coupe', Object.assign({}, base, { type_captage: 'Aucun captage' })).avis, 'Non Satisfaisant', 'R4222-12');
});

test('postes aux solvants (ED 6049) : seuils selon le dispositif', ctx => {
  eq(calc(ctx, 'poste_solvant', { type_dispositif: 'Enceinte ventilée (ouvertures de 10 cm au plus)', vitesse_moyenne: '0,55' }).avis, 'Satisfaisant');
  eq(calc(ctx, 'poste_solvant', { type_dispositif: 'Enceinte ventilée (ouvertures de plus de 10 cm)', vitesse_moyenne: '0,55' }).avis, 'Non Satisfaisant', '0,65 m/s');
  eq(calc(ctx, 'poste_solvant', { type_dispositif: 'Table aspirante / dosseret', vitesse_moyenne: '0,6', vitesse_minimale: '0,3' }).avis, 'Non Satisfaisant', 'point < 0,4');
  eq(calc(ctx, 'poste_solvant', { type_dispositif: 'Bac ou récipient avec fentes d’aspiration', vitesse_point_eloigne: '0,3' }).avis, 'Satisfaisant', '0,25 m/s');
  eq(calc(ctx, 'poste_solvant', { type_dispositif: 'Table aspirante / dosseret', vitesse_moyenne: '0,6', test_fumigene: 'Fuites hors du captage' }).avis, 'Non Satisfaisant');
});

test('nouveaux types : fiches PDF et pictogrammes', async ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  m.typesSelectionnes.push('decapage', 'fluide_coupe', 'poste_solvant');
  m.installations.decapage.push({ id: 81, data: calc(ctx, 'decapage', { batiment: 'Bâtiment G', reference_equipement: 'Cabine D1', type_installation: 'Cabine de décapage au jet libre (opérateur à l’intérieur)', deplacement_air: 'Déplacement vertical de l’air (du plafond vers le sol)', longueur: '6', largeur: '4', hauteur: '4', debit_extrait: '10000', etat_depoussiereur: 'Bon état' }) });
  m.installations.fluide_coupe.push({ id: 82, data: calc(ctx, 'fluide_coupe', { batiment: 'Bâtiment G', reference_machine: 'Tour CN 3', type_captage: 'Captage enveloppant (machine capotée)', depression_capot: '30', traitement: 'Rejet à l’extérieur', brouillard: 'Aucun brouillard visible' }) });
  m.installations.poste_solvant.push({ id: 83, data: calc(ctx, 'poste_solvant', { batiment: 'Bâtiment G', reference_equipement: 'Fontaine de dégraissage', type_dispositif: 'Table aspirante / dosseret', vitesse_moyenne: '0,6' }) });
  initPdfAssets(ctx);
  const dd = ctx.pdfBuildRapportDocDefinition(m);
  eq(badStrings(dd.content), [], 'valeurs mal formées');
  const txt = JSON.stringify(dd.content);
  ['Cabine D1', 'Tour CN 3', 'Fontaine de dégraissage', 'ED 768', 'ED 972', 'ED 6049'].forEach(k => assert(txt.includes(k), 'absent du rapport : ' + k));
  await pdfBuffer(ctx.pdfMake.createPdf(dd));
  const sansPicto = ctx.INSTALLATION_TYPES.filter(t => !/^picto_/.test(t.icon)).map(t => t.id);
  eq(sansPicto, [], 'types sans pictogramme');
});

test('plan du site : épingles, visite suivante, fusion, page du rapport', async ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  eq(m.plans.length, 1, 'plan de la démo');
  const placed = ctx.planPlacedItems(m, m.plans[0].id);
  eq(placed.length, 27, 'installations épinglées');
  eq(placed.map(p => p.n), placed.map((_, i) => i + 1), 'numérotation continue');
  assert(placed.every(p => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1), 'coordonnées relatives');
  // Visite suivante : le plan et les emplacements reviennent
  const suivante = ctx.createMissionFromPreviousSite(m);
  eq(suivante.plans.length, 1, 'plan repris');
  eq(ctx.planPlacedItems(suivante, m.plans[0].id).length, 27, 'emplacements repris');
  // Fusion : le plan d'un collègue est ajouté une seule fois
  const A = ctx.createEmptyMission(); ctx.mergeMissionInto(A, clone(m)); ctx.mergeMissionInto(A, clone(m));
  eq(A.plans.length, 1, 'plan ajouté par la fusion');
  // Page « 4.2 Plan du site » (image composée remplacée ici par une image de test)
  initPdfAssets(ctx);
  ctx.PDF_ASSETS.plans = { [m.plans[0].id]: dataUrl('favicon-96x96.png') };
  const page = ctx.pdfBuildPlansSite(m);
  const txt = JSON.stringify(page);
  assert(txt.includes('4.2 PLAN DU SITE') && txt.includes('Sorbonne SO-01'), 'page du plan');
  eq(page.find(n => n.table).table.body.length, 28, 'légende : en-tête + 27');
  eq(badStrings(page), [], 'valeurs mal formées');
  // Sans image composée (pas de navigateur), pas de page vide
  ctx.PDF_ASSETS.plans = {};
  eq(ctx.pdfBuildPlansSite(m).length, 0);
});

test('plusieurs plans : repères, placement depuis une installation, numéros stables', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.view = 'mission-detail';
  ctx.state.overviewMode = 'batiment';
  const p1 = m.plans[0], p2 = { id: 'pl_r1', nom: 'Bâtiment B — R+1', svg: '<svg xmlns="http://www.w3.org/2000/svg"/>' };
  m.plans.push(p2);
  // Le numéro des épingles ne dépend pas du mode de la vue d'ensemble
  const numeros = () => ctx.planPlacedItems(m, p1.id).map(p => ctx.planCle(p.it)).join();
  const parBatiment = numeros();
  ctx.state.overviewMode = 'type';
  eq(numeros(), parBatiment, 'numéros identiques par type et par bâtiment');
  ctx.state.overviewMode = 'batiment';
  // Index des repères : une entrée par installation placée
  const items = ctx.planItemsOrdonnes(m), it = items[0], cle = ctx.planCle(it);
  const index = ctx.planIndex(m);
  eq(Object.keys(index).length, 27, 'repères');
  eq(index[cle].plan.id, p1.id, 'plan du repère');
  // Filtre « À placer » et bouton de la ligne
  delete it.inst.data._plan;
  it.inst.data.batiment = 'Bâtiment B'; it.inst.data.niveau = 'R+1';
  const plan = () => { ctx.state.overviewMode = 'plan'; const h = ctx.renderPlanView(m, ctx.overviewOrderedItems(m)); ctx.state.overviewMode = 'batiment'; return (/À placer : (\d+)/.exec(h) || [])[1]; };
  eq(plan(), '1', 'installation à placer, comptée en haut du plan');
  ctx.overviewPreparerPlans(m);
  assert(ctx.renderOverviewRow(it, 'batiment').includes('Placer sur le plan'), 'bouton de placement sur la ligne');
  const placee = items[1];
  assert(ctx.renderOverviewRow(placee, 'batiment').includes(ctx.escapeHtml(p1.nom) + ' · n° '), 'repère sur la ligne');
  // Épingle dont le plan n'existe plus : à placer de nouveau
  it.inst.data._plan = { id: 'disparu', x: 0.5, y: 0.5 };
  eq(plan(), '1', 'épingle orpheline');
  delete it.inst.data._plan;
  // Le plan proposé suit le niveau et le bâtiment
  eq(ctx.planSuggere(m, it.inst).id, p2.id, 'plan suggéré');
  // Placement d'une seule installation : on reste dessus, on peut changer de plan, on revient à la liste
  ctx.state.view = 'mission-detail';
  ctx.planPlacerDepuis(it.type.id, it.idx);
  const pp = ctx.state.planPlacement;
  assert(pp.unique && pp.key === cle && pp.planId === p2.id, 'placement ouvert sur le plan suggéré');
  eq(ctx.state.overviewMode, 'plan');
  assert(ctx.renderPlanView(m, ctx.overviewOrderedItems(m)).includes('Retour à la liste'), 'retour visible pendant le placement');
  ctx.planChoisir(p1.id);
  assert(ctx.state.planPlacement.key === cle && ctx.state.planPlacement.planId === p1.id, 'placement conservé au changement de plan');
  it.inst.data._plan = { id: p1.id, x: 0.2, y: 0.3 };
  ctx.planFinPlacement();
  assert(ctx.state.planPlacement === null, 'placement terminé');
  eq(ctx.state.overviewMode, 'batiment', 'retour à la liste');
  // Sans plan : rien sur la ligne
  m.plans = [];
  ctx.overviewPreparerPlans(m);
  assert(!ctx.renderOverviewRow(it, 'batiment').includes('Placer sur le plan'), 'pas de bouton sans plan');
  assert(!ctx.overviewFiltreMatch(it, 'aplacer'), 'pas de filtre sans plan');
});

test('documents joints et schéma de réseau : rattachements, visite suivante, fusion, rapport, fichier piégé', async ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const sc = m.schemas[0];
  eq(sc.elements.filter(e => e.k === 'inst' && e.inst).length, 3, 'installations de la démo rattachées');
  // Sens de l'air et rôle des gaines déduits du réseau (ventilateur commun, division vers rejet et retour)
  ctx.schemaItemsParId(m);
  const o = ctx.schemaOrientation(sc), lien = (a, b) => sc.liens.find(l => (l.a === a && l.b === b) || (l.a === b && l.b === a)).id;
  const sens = (a, b) => { const x = o[lien(a, b)]; return x.de + '>' + x.vers + ':' + x.genre; };
  eq([sens('e_scie', 'n_1'), sens('e_toupie', 'n_1'), sens('n_1', 'e_depous'), sens('e_depous', 'e_ventil')],
    ['e_scie>n_1:aspiration', 'e_toupie>n_1:aspiration', 'n_1>e_depous:aspiration', 'e_depous>e_ventil:aspiration'], 'aspiration vers le ventilateur');
  eq([sens('e_ventil', 'n_2'), sens('n_2', 'e_rejet'), sens('n_2', 'e_retour')],
    ['e_ventil>n_2:refoulement', 'n_2>e_rejet:refoulement', 'n_2>e_retour:recyclage'], 'refoulement et recyclage après le ventilateur');
  // Division : toucher une gaine crée un piquage sans changer le tracé
  const sp = clone(sc), avant = sp.liens.length;
  const nid = ctx.schemaCreerPiquage(sp, lien('e_toupie', 'n_1'), 300, 384);
  eq([sp.liens.length, sp.elements.find(e => e.id === nid).k], [avant + 1, 'noeud'], 'piquage inséré');
  ctx.schemaSupprimerDe(sp, { type: 'el', id: nid });
  eq(sp.liens.length, avant, 'piquage supprimé : gaine recousue');
  // Anciens schémas (v1-2) convertis : postes -> installations, registres / mesures -> piquages, textes retirés
  const ancien = { id: 'sc_x', nom: 'x', ratio: 0.7, elements: [{ id: 'a', k: 'poste', x: 0.1, y: 0.1, inst: 1022 }, { id: 'b', k: 'registre', x: 0.3, y: 0.1 }, { id: 'c', k: 'note', x: 0.5, y: 0.5, t: 'Texte' }, { id: 'd', k: 'ventilateur', x: 0.6, y: 0.1 }],
    liens: [{ id: 'l1', a: 'a', b: 'b', g: 'aspiration' }, { id: 'l2', a: 'b', b: 'd' }, { id: 'l3', a: 'c', b: 'd' }] };
  ctx.schemaMigrer(ancien);
  eq([ancien.v, ancien.elements.map(e => e.k).join(','), ancien.liens.length], [3, 'inst,noeud,ventilateur', 2], 'ancien schéma converti');
  const proposees = ctx.schemaInstallationsDuSchema(m, sc);
  assert(proposees.length >= 3 && proposees.every(it => ['menuiserie_bis', 'recyclage'].includes(it.type.id)), 'seules les installations des types du réseau sont proposées');
  eq(ctx.schemaInstallationsDuSchema(m, Object.assign({}, sc, { types: [] })).length, 27, 'types vides : toutes les installations');
  const nomencl = ctx.schemaNomenclature(m, sc);
  eq(nomencl.map(r => r.n), [1, 2, 3], 'installations numérotées');
  eq(ctx.schemaLegendeContenu(m, sc).gaines, ['aspiration', 'refoulement', 'recyclage'], 'gaines de la légende');
  m.documentsJoints = [{ id: 'dj_1', nom: 'Plan réseau client', source: 'pdf', pages: ['ph_a', 'ph_b'], instIds: [1022], rapport: true }];
  // Visite suivante : nouveaux identifiants d'installation, rattachements suivis
  const suivante = ctx.createMissionFromPreviousSite(m);
  const scieId = suivante.installations.menuiserie_bis[0].id;
  assert(scieId !== 1022, 'nouvel identifiant');
  eq(suivante.documentsJoints[0].instIds, [scieId], 'document rattaché à la nouvelle installation');
  eq(suivante.schemas[0].elements.find(e => e.id === 'e_scie').inst, scieId, 'poste du schéma rattaché');
  eq(suivante.schemas[0].liens.length, sc.liens.length, 'gaines reprises');
  // Fusion : ajoutés une seule fois
  const A = ctx.createEmptyMission(); ctx.mergeMissionInto(A, clone(m)); ctx.mergeMissionInto(A, clone(m));
  eq([A.documentsJoints.length, A.schemas.length], [1, 1], 'fusion');
  // Fichier .json piégé : identifiants et symboles assainis
  const piege = clone(m);
  piege.documentsJoints.push({ id: "x');alert(1);//", nom: 'x', pages: ['ph_c'] });
  piege.schemas[0].elements.push({ id: 'e"><script>', k: 'inst', x: 9, y: 'a' }, { id: 'e_ok', k: '<img>', x: 2, y: -1, t: '<b>' }, { id: 'e_ko', k: 'inst', x: 0.5, y: 0.5, t: '<i>x</i>' });
  piege.schemas[0].liens.push({ id: 'l_x', a: 'e_scie', b: 'e_ok', t: '<u>' });
  ctx.normalizeMission(piege);
  const eok = piege.schemas[0].elements.find(e => e.id === 'e_ok');
  eq(eok.k, 'noeud', 'type d’élément inconnu neutralisé');
  eq(piege.documentsJoints.length, 1, 'document à identifiant piégé écarté');
  const ok = piege.schemas[0].elements.find(e => e.id === 'e_ok');
  eq([ok.x, ok.y], [1, 0], 'coordonnées bornées');
  const svg = ctx.schemaSvg(piege, piege.schemas[0], { legende: true });
  assert(!svg.includes('<script') && !svg.includes('<b>') && !svg.includes('<img') && !svg.includes('<i>') && !svg.includes('<u>'), 'SVG sans balise injectée');
  assert(svg.includes('Gaines (la flèche') && svg.includes('Équipements'), 'légende dans le SVG du rapport');
  // Rapport : 3.3, 4.3 et annexe (images de test à la place des rendus du navigateur)
  initPdfAssets(ctx);
  const img = dataUrl('favicon-96x96.png');
  ctx.PDF_ASSETS.docs = { ph_a: { url: img, w: 100, h: 140 }, ph_b: { url: img, w: 140, h: 100 } };
  ctx.PDF_ASSETS.schemas = { [sc.id]: { url: img, w: 1800, h: 1300 } };
  const dd = ctx.pdfBuildRapportDocDefinition(m);
  const txt = JSON.stringify(dd.content);
  assert(txt.includes('3.3    DOCUMENTS JOINTS') && txt.includes('4.3 SCHEMAS DES RESEAUX') && /5\.\d+ DOCUMENTS JOINTS — Document n° 1 : Plan réseau client \(page 2\/2\)/.test(txt), 'sections du rapport');
  assert(txt.includes('sans valeur de plan d’exécution'), 'mention de schéma de principe');
  eq(badStrings(dd.content), [], 'valeurs mal formées');
  const buf = await pdfBuffer(ctx.pdfMake.createPdf(dd));
  assert(pageCount(buf) > 10, 'PDF produit');
  // Hors rapport : rien n'est ajouté
  m.documentsJoints[0].rapport = false; sc.rapport = false;
  eq([ctx.pdfBuildDocsJointsListe(m).length, ctx.pdfBuildSchemas(m).length, ctx.pdfBuildDocsJointsAnnexe(m, 'x').length], [0, 0, 0], 'hors rapport');
});

test('étiquettes QR : codes, visite suivante, duplication, planche PDF, ouverture', async ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const items = ctx.overviewOrderedItems(m), used = {};
  items.forEach(it => ctx.qrCodeInstallation(it.inst, used));
  const codes = items.map(it => it.inst.data._qr);
  eq(new Set(codes).size, 27, 'un code distinct par installation');
  assert(codes.every(c => /^[A-Z2-9]{8}$/.test(c) && !/[01IO]/.test(c)), 'codes lisibles');
  eq(ctx.qrExtraireCode('https://x.github.io/aeration/?qr=' + codes[0]), codes[0], 'code lu dans l’adresse');
  eq(ctx.qrExtraireCode(codes[0].slice(0, 4).toLowerCase() + '-' + codes[0].slice(4)), codes[0], 'référence tapée à la main');
  eq(ctx.qrExtraireCode('https://exemple.com'), null, 'QR étranger refusé');
  const suivante = ctx.createMissionFromPreviousSite(m);
  eq(ctx.overviewOrderedItems(suivante).map(it => it.inst.data._qr).sort(), codes.slice().sort(), 'codes repris à la visite suivante');
  ctx.state.currentMissionId = m.id;
  ctx.duplicateInstallation('hottes', 0);
  assert(!m.installations.hottes[1].data._qr, 'pas de code sur une copie');
  const piege = clone(m); piege.installations.hottes[0].data._qr = '<img src=x>';
  ctx.normalizeMission(piege);
  assert(!piege.installations.hottes[0].data._qr, 'code piégé supprimé');
  // Planche : nom de l'installation sous chaque QR, 21 par page
  const dd = ctx.qrEtiquettesDocDefinition(m, items);
  eq(dd.content.length, 27);
  const txt = JSON.stringify(dd.content[0]);
  assert(txt.includes('"qr":') && txt.includes(ctx.overviewRowTitle(items[0])), 'QR + nom de l’installation');
  eq(dd.content.filter(b => b.pageBreak).length, 1, 'deux planches');
  const buf = await pdfBuffer(ctx.pdfMake.createPdf(dd));
  eq(pageCount(buf), 2, 'PDF de 2 pages');
  // Scan : ouvre la bonne installation, dans la mission la plus récente qui la contient
  suivante.createdAt = '2099-01-01T00:00:00Z';
  ctx.state.missions = [m, suivante]; ctx.state.currentMissionId = null;
  const cible = items.find(it => it.type.id === 'sorbonnes');
  assert(ctx.qrOuvrirCode(cible.inst.data._qr), 'code trouvé');
  eq([ctx.state.currentMissionId, ctx.state.currentTypeId, ctx.state.view], [suivante.id, 'sorbonnes', 'installation-form'], 'fiche ouverte dans la mission de l’année');
});

test('aucune fonction déclarée dans deux fichiers (la dernière chargée écraserait l’autre)', () => {
  // Trouvé le 14/12 : glFermer de guides-locaux.js écrasait celui de premium.js (lignes glissées de la page mission)
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8'), vus = {}, doubles = [];
  [...html.matchAll(/src="(js\/[^"]+\.js)"/g)].forEach(m => {
    const f = path.join(APP, m[1]);
    if (!fs.existsSync(f)) return;
    [...fs.readFileSync(f, 'utf8').matchAll(/^function ([A-Za-z_$][\w$]*)/gm)].forEach(x => {
      if (vus[x[1]] && vus[x[1]] !== m[1]) doubles.push(x[1] + ' : ' + vus[x[1]] + ' et ' + m[1]);
      vus[x[1]] = m[1];
    });
  });
  eq(doubles, [], 'fonctions en double');
});

test('version : appli, cache hors ligne (sw.js) et Nouveautés concordent', ctx => {
  const sw = fs.readFileSync(path.join(APP, 'sw.js'), 'utf8');
  const cache = (sw.match(/CACHE_NAME = 'aeration-v([\d.]+)'/) || [])[1];
  eq(cache, ctx.APP_VERSION, 'sw.js CACHE_NAME = APP_VERSION (sinon les téléphones ne voient pas la mise à jour)');
  eq(ctx.NOUVEAUTES[0].version, ctx.APP_VERSION, 'première entrée des Nouveautés');
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  const manquants = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]).filter(s => !sw.includes("'./" + s + "'"));
  eq(manquants, [], 'chaque script d’index.html est dans le cache hors ligne');
});

test('audit : tout ce que l’appli peut demander est gardé hors ligne', ctx => {
  const sw = fs.readFileSync(path.join(APP, 'sw.js'), 'utf8');
  const listes = [...sw.matchAll(/^  '\.\/([^']+)',?$/gm)].map(m => m[1]);
  eq(listes.filter(f => !fs.existsSync(path.join(APP, f))), [], 'fichiers listés mais absents (l’installation échouerait)');
  const demandes = new Set(fs.readdirSync(path.join(APP, 'assets/report')).map(f => 'assets/report/' + f));
  const code = fs.readdirSync(path.join(APP, 'js')).filter(f => /\.(js|css)$/.test(f) && !/min\.js$|vfs_|fonts-/.test(f)).map(f => fs.readFileSync(path.join(APP, 'js', f), 'utf8')).join('\n') + fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  for (const m of code.matchAll(/['"(](?:\.\/)?((?:assets|js)\/[\w./-]+\.(?:js|css|png|jpg|svg|json|woff2|wasm))['")]/g)) if (fs.existsSync(path.join(APP, m[1]))) demandes.add(m[1]);
  assert(demandes.size > 100, 'liste trop courte : ' + demandes.size);
  eq([...demandes].filter(f => !listes.includes(f)), [], 'fichiers demandés mais pas gardés hors ligne');
  return demandes.size + ' fichiers';
});

test('audit : anciennes fiches au résultat périmé, signalées et jamais changées seules', ctx => {
  const m = loadDemo(ctx);
  ctx.normalizeMission(m); ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const l0 = ctx.recalculFiches(m).map(x => x.type.id + ' ' + x.avant + ' -> ' + x.apres + (x.vides ? ' ' + x.vides : ''));
  eq(l0, [], 'démo : rien à signaler');
  const t = ctx.getInstallationType('bureaux'), inst = m.installations.bureaux[0], cle = ctx.resolveAvisFieldKey(t);
  const contraire = inst.data[cle] === 'Satisfaisant' ? 'Non Satisfaisant' : 'Satisfaisant';
  inst.data[cle] = contraire; inst.data._mod = 1;
  eq(ctx.recalculFiches(m).length, 1, 'fiche signalée');
  assert(/résultat à revoir/.test(ctx.recalculCarteHtml(m)), 'carte');
  eq(inst.data[cle], contraire, 'rien changé sans l’accord du technicien');
  ctx.recalculLaisser(); eq(ctx.recalculFiches(m).length, 0, 'laissée telle quelle'); eq(inst.data[cle], contraire, 'toujours inchangée');
  delete m._recalculLaisse; delete ctx._recalculVu[m.id];
  ctx.recalculAppliquer(); assert(inst.data[cle] !== contraire, 'recalculée'); eq(ctx.recalculFiches(m).length, 0, 'plus rien');
});

test('audit : milliers séparés à l’écran, jamais dans la valeur', ctx => {
  eq(ctx.milliersEcran('22028,53'), '22\u202f028,53', 'décimales'); eq(ctx.milliersEcran('1234567'), '1\u202f234\u202f567', 'millions');
  eq(ctx.milliersEcran('950'), '950', 'petit nombre'); eq(ctx.milliersEcran('Bureau 1040'), 'Bureau 1040', 'texte');
});

test('photo de la plaque : reprise à la visite suivante, jamais copiée par « Dupliquer »', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  m.installations.cta[0].data._plaque = 'ph_plaque1';
  assert(ctx.docsPhotoIds(m).includes('ph_plaque1') && ctx.referencedPhotoIds().ph_plaque1, 'photo référencée (export, nettoyage)');
  eq(ctx.createMissionFromPreviousSite(m).installations.cta[0].data._plaque, 'ph_plaque1', 'reprise l’an prochain');
  ctx.state.currentMissionId = m.id; ctx.duplicateInstallation('cta', 0);
  assert(!m.installations.cta[1].data._plaque, 'pas copiée sur un doublon');
  const piege = clone(m); piege.installations.cta[0].data._plaque = '"><img src=x>';
  ctx.normalizeMission(piege);
  assert(piege.installations.cta[0].data._plaque === undefined, 'identifiant piégé supprimé');
  eq(ctx.plaqueHtml('bureaux', m.installations.bureaux[0]), '', 'pas de plaque pour un bureau');
});

test('préparer la visite : notes reprises, matériel déduit des fiches', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  m.notesSite = 'Badge à l’accueil'; m.installations.sorbonnes[0].data._note = 'Labo fermé le vendredi';
  const s = ctx.createMissionFromPreviousSite(m);
  eq([s.notesSite, s.installations.sorbonnes[0].data._note], ['Badge à l’accueil', 'Labo fermé le vendredi'], 'notes reprises l’an prochain');
  const mat = ctx.materielMission(m).map(x => x.k);
  ['anemometre', 'debit', 'manometre', 'fumigene', 'concentration', 'metre'].forEach(k => assert(mat.includes(k), 'matériel ' + k));
  const sorb = ctx.materielPourType(ctx.getInstallationType('sorbonnes'));
  assert(sorb.fumigene && sorb.anemometre && sorb.ambiance, 'sorbonnes : fumigène, anémomètre, conditions ambiantes');
  assert(!ctx.materielPourType(ctx.getInstallationType('bureaux')).fumigene, 'pas de fumigène pour un bureau');
  const html = ctx.renderPreparation();
  assert(html.includes('Badge à l’accueil') && html.includes('Labo fermé le vendredi') && html.includes('Générateur de fumée'), 'écran de préparation');
});

test('temps passé : cumul par installation, repris comme référence l’an prochain', ctx => {
  const m = loadDemo(ctx);
  m.installations.hottes[0].data._temps = 600; m.installations.hottes[1].data._temps = 900; m.installations.cta[0].data._temps = 3720;
  eq(ctx.tempsMission(m), 5220);
  eq([ctx.tempsFormat(5220), ctx.tempsFormat(600), ctx.tempsFormat(20)], ['1 h 27', '10 min', '< 1 min']);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const html = ctx.tempsBilanHtml(m);
  assert(html.includes('1 h 27') && html.includes('Hottes') && html.includes('hors rapport'), 'carte du Bilan');
  const s = ctx.createMissionFromPreviousSite(m);
  eq([s.tempsN1, ctx.tempsMission(s)], [5220, 0], 'référence de l’an dernier, compteur remis à zéro');
  const dd = JSON.stringify(ctx.pdfBuildRapportDocDefinition(m).content);
  assert(!dd.includes('Temps passé') && !dd.includes('Labo fermé'), 'rien dans le rapport');
});

test('photo de la visite précédente et bilan du réseau', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  m.installations.hottes[0].data._photoN1 = 'ph_n1';
  assert(ctx.docsPhotoIds(m).includes('ph_n1'), 'photo N-1 exportée avec la mission');
  eq(ctx.createMissionFromPreviousSite(m).installations.hottes[0].data._photoN1, 'ph_n1', 'reprise');
  const f = ctx.getInstallationType('hottes').fields.find(x => x.key === 'photo');
  assert(ctx.renderFieldInput('hottes', f, m.installations.hottes[0]).includes('N-1'), 'affichée dans la galerie');
  // Bilan : dépoussiéreur DP-01 (8 500 m³/h) et machines raccordées (542,73 + 1 400,7 m³/h)
  const b = ctx.schemaBilanReseau(m, m.schemas[0]);
  eq(b.length, 1);
  eq([Math.round(b[0].qv), Math.round(b[0].qc), b[0].n, Math.round(b[0].ecart * 100)], [8500, 1943, 2, 77], 'débits comparés');
  assert(ctx.schemaBilanTexte(b[0]).includes('inférieure de 77 %'), 'constat rédigé');
  ctx.initPdfAssetsDone = true; initPdfAssets(ctx);
  ctx.PDF_ASSETS.schemas = { [m.schemas[0].id]: { url: dataUrl('favicon-96x96.png'), w: 1800, h: 1300 } };
  assert(JSON.stringify(ctx.pdfBuildSchemas(m)).includes('Bilan du réseau'), 'dans le rapport 4.3');
});

test('bilan d’air neuf des CTA, historique, calculette', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const items = ctx.overviewOrderedItems(m), cta2 = items.find(it => it.inst.id === 1009);
  const r = ctx.bilanCta(m, cta2);
  eq([Math.round(r.an.v), r.besoin, Math.round(r.mesure), r.locaux.length], [2253, 180, 650, 1], 'CTA-02 : air neuf, besoin, mesure');
  assert(ctx.bilanCtaTexte(r).includes('couvre ce besoin'), 'constat');
  const r1 = ctx.bilanCta(m, items.find(it => it.inst.id === 1008));
  assert(r1.sansBesoin.length === 1 && ctx.bilanCtaTexte(r1).includes('Besoin non calculé'), 'local sans effectif signalé');
  assert(JSON.stringify(ctx.pdfBuildBilansCta(m)).includes('4.4 BILAN'), 'rapport 4.4');
  // Visite suivante : historique prolongé, locaux alimentés suivis
  const s = ctx.createMissionFromPreviousSite(m);
  eq(s.installations.menuiserie_bis[0].data._histo.map(p => p.a + ':' + p.v), ['2023:690', '2024:640', '2025:598', '2026:542.73'], 'historique prolongé de la mesure 2026');
  const ids = s.installations.cta[0].data._alimente, soudure = s.installations.local_specifique.find(i => i.data.reference_local === 'Atelier soudure' || i.data.activite_reference_local === 'Atelier soudure');
  assert(ids.length === 2 && ids.includes(soudure.id), 'locaux alimentés remis sur les nouveaux identifiants');
  const html = ctx.histoCarteHtml('menuiserie_bis', m.installations.menuiserie_bis[0]);
  assert(html.includes('2023') && html.includes('2026') && html.includes('542,73'), 'courbe dans la fiche');
  // Calculette
  const R = (o, v) => ctx.calcResultats(o, v).map(x => x.r);
  eq(R('debit', { v: 10, d1: 20, d2: NaN, rond: true })[1], (1131).toLocaleString('fr-FR') + ' m³/h', 'débit Ø20 à 10 m/s');
  eq(R('debit', { v: 5, d1: 30, d2: 20, rond: false })[1], (1080).toLocaleString('fr-FR') + ' m³/h', 'débit 30×20 à 5 m/s');
  eq(R('pitot', { pd: 60, t: 20 })[1], '9,98 m/s', 'Pitot 60 Pa à 20 °C');
  eq(R('renouv', { q: 1200, vol: 100, taux: 10 }), ['12 vol/h', (1000).toLocaleString('fr-FR') + ' m³/h'], 'renouvellement');
  eq(R('airneuf', { eff: 12, cat: 25 }), ['300 m³/h'], 'R4222-6');
});

test('fiabilité des mesures : point aberrant, valeur proche du seuil, écart au devis', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const hotte = m.installations.hottes[0], f = ctx.getInstallationType('hottes').fields.find(x => x.key === 'vpe_grid');
  const g = hotte.data.vpe_grid.map(r => r.slice());
  eq(ctx.grilleAberrants(f, hotte), [], 'grille de la démo sans point aberrant');
  hotte.data.vpe_grid[1][2] = '25';
  const ab = ctx.grilleAberrants(f, hotte);
  eq([ab.length, ab[0].r, ab[0].c], [1, 1, 2], 'point aberrant repéré');
  assert(ctx.installationAnomalies(ctx.getInstallationType('hottes'), hotte, m).some(a => /très différent/.test(a.message)), 'remonte dans « Vérifier avant de partir »');
  hotte.data.vpe_grid = g;
  // Menuiserie : vitesse de transport à 19,5 m/s pour un objectif de 20 m/s
  const mb = m.installations.menuiserie_bis[0];
  mb.data.vitesse_directe = '19,5'; ctx.applyCalculations('menuiserie_bis', mb);
  const proches = ctx.mesuresProchesSeuil('menuiserie_bis', mb);
  assert(proches.length >= 1 && proches[0].s.texte === '≥ 20 m/s', 'mesure à moins de 5 % du seuil');
  mb.data.vitesse_directe = '13,33'; ctx.applyCalculations('menuiserie_bis', mb);
  eq(ctx.mesuresProchesSeuil('menuiserie_bis', mb).length, 0, 'loin du seuil : rien');
  // Devis
  m.devis = { sorbonnes: 3, hottes: 2 };
  const ecarts = ctx.devisEcarts(m);
  assert(ecarts.some(e => /3 × Sorbonnes, 2 dans la mission/.test(e)), 'quantité différente');
  assert(!ecarts.some(e => /Hottes/.test(e)), 'quantité conforme : rien');
  assert(ecarts.some(e => /non prévu/.test(e)), 'type hors devis signalé');
  assert(ctx.computeVerification(m).missionIssues.some(e => /Devis/.test(e)), 'dans « Vérifier avant de partir »');
});

test('créer les installations par quantités ou depuis un tableau Excel', ctx => {
  const m = ctx.createEmptyMission(); ctx.normalizeMission(m);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const T = x => (ctx.listeType(x) || {}).id || null;
  eq([T('Sorbonne'), T('Hottes'), T('CTA'), T('CTA (Centrale de traitement d’air)'), T('Bureau'), T('WC'), T('Cabine de peinture'), T('Machines à bois'), T('Grenaillage'), T('Truc inconnu')],
    ['sorbonnes', 'hottes', 'cta', 'cta', 'bureaux', 'sanitaires', 'cabines_peinture', 'menuiserie_bis', 'decapage', null], 'types reconnus');
  // Copier-coller depuis Excel (tabulations, ligne d'en-tête)
  const lignes = ctx.listeDepuisTexte('Type d’installation\tNombre\tBâtiment\tNom ou repère\nSorbonne\t3\tBâtiment C\tSO\nHotte\t\tBâtiment B\t\nCTA\t1\tToiture\tCTA-01\nMachin\t2\t\t');
  eq(lignes.map(l => [l.type && l.type.id, l.nb, l.bat, l.nom]), [['sorbonnes', 3, 'Bâtiment C', 'SO'], ['hottes', 1, 'Bâtiment B', ''], ['cta', 1, 'Toiture', 'CTA-01'], [null, 2, '', '']], 'lignes analysées');
  ctx.listeCreerLignes(lignes.filter(l => l.type), true);
  eq([m.installations.sorbonnes.length, m.installations.hottes.length, m.installations.cta.length], [3, 1, 1], 'installations créées');
  eq(m.installations.sorbonnes.map(i => i.data.reference_equipement || ctx.overviewRowTitle({ type: ctx.getInstallationType('sorbonnes'), inst: i, idx: 0 })), ['SO 1', 'SO 2', 'SO 3'], 'noms numérotés');
  eq(m.devis, { sorbonnes: 3, hottes: 1, cta: 1 }, 'quantités du devis');
  assert(['sorbonnes', 'hottes', 'cta'].every(t => m.typesSelectionnes.includes(t)), 'types ajoutés à la mission');
  // CSV avec points-virgules, sans en-tête
  eq(ctx.listeDepuisTexte('Bureaux;4;Bâtiment A').map(l => [l.type.id, l.nb]), [['bureaux', 4]], 'CSV');
});

test('qualité : non contrôlée, contre-visite, bâtiments, relecture', async ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  // Installation non contrôlée
  const bm = m.installations.bureaux.find(i => /méthodes/.test(i.data.reference_local));
  bm.data._nonControle = { motif: 'Accès impossible', precision: 'bureau fermé à clé' };
  const it = ctx.overviewOrderedItems(m).find(x => x.inst === bm);
  eq([it.status.state, it.status.cls, it.status.nc], ['done', 'status-nc', true], 'statut non contrôlée');
  const v = ctx.computeVerification(m).items.find(x => x.inst === bm || x.it.inst === bm);
  eq([v.notStarted, v.missing.length, v.anomalies.length], [false, 0, 0], 'rien à compléter');
  initPdfAssets(ctx);
  const txt = JSON.stringify(ctx.pdfBuildRapportDocDefinition(m).content);
  assert(txt.includes('INSTALLATIONS NON CONTRÔLÉES') && txt.includes('bureau fermé à clé') && txt.includes('Non contrôlée'), 'rapport : synthèse et liste');
  // Contre-visite : seulement les non satisfaisantes, mesure initiale en N-1
  const ns = ctx.contreVisiteInstallations(m);
  const cv = ctx.contreVisiteCreer(m);
  const n = Object.keys(cv.installations).reduce((s, t) => s + cv.installations[t].length, 0);
  eq(n, ns.length, 'installations non satisfaisantes reprises');
  assert(cv.contreVisite && cv.contreVisite.n === ns.length, 'mention de contre-visite');
  const ext = cv.installations.extracteur || [], scie = cv.installations.menuiserie_bis[0];
  assert(scie && !scie.data.vitesse_directe, 'mesures à refaire');
  assert(JSON.stringify(ctx.pdfMentionsQualite(cv)).includes('Contre-visite faisant suite'), 'rappel du rapport d’origine');
  // Harmonisation des bâtiments
  m.installations.hottes[0].data.batiment = 'Bât B'; m.installations.hottes[1].data.batiment = 'Bat. B';
  const g = ctx.batimentsSimilaires(m).find(x => x.noms.some(y => y.nom === 'Bât B'));
  assert(g && g.cible === 'Bâtiment B - Production' && g.noms.length === 3, 'noms proches regroupés');
  assert(!ctx.batimentsSimilaires(m).some(x => x.noms.some(y => /Bâtiment A/.test(y.nom))), 'bâtiments différents non regroupés');
  eq(ctx.harmoniserVers(m, g.noms.map(x => x.nom), g.cible), 2, 'deux installations renommées');
  // Relecture
  const h0 = m.installations.hottes[0];
  ctx.relectureMaj('hottes', 0, 'c', 'Vérifier la largeur saisie');
  assert(ctx.installationAnomalies(ctx.getInstallationType('hottes'), h0, m).some(a => a.label === 'Relecture'), 'commentaire à traiter');
  ctx.relectureMaj('hottes', 0, 'ok', true);
  eq(ctx.relectureAnomalies(ctx.getInstallationType('hottes'), h0).length, 0, 'validée : plus rien à traiter');
  m.relecture = { par: 'Relecteur Test', date: '05/10/2026', t: 1, statut: 'validee' };
  assert(JSON.stringify(ctx.pdfMentionsQualite(m)).includes('Rapport vérifié par Relecteur Test le 05/10/2026'), 'mention dans le rapport');
  const piege = clone(m); piege.relecture.par = '<b>x</b>'.repeat(30); piege.installations.hottes[0].data._nonControle = 'texte';
  ctx.normalizeMission(piege);
  assert(piege.relecture.par.length <= 80 && piege.installations.hottes[0].data._nonControle === undefined, 'données assainies');
});

test('v2.76 : poste de relecture', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.view = 'relecture';
  const T = id => ctx.getInstallationType(id), it = (id, i) => ({ type: T(id), idx: i, inst: m.installations[id][i] });
  // Chaque type a sa mesure et ses références, qui existent dans le schéma
  ctx.INSTALLATION_TYPES.forEach(t => {
    assert(ctx.REL_MESURES[t.id], 'mesure définie : ' + t.id);
    ctx.REL_MESURES[t.id].forEach(x => [x[0]].concat(x[1]).forEach(k => assert(t.fields.some(f => f.key === k), t.id + '.' + k)));
  });
  const cta = ctx.relMesures(it('cta', 0));
  eq([cta[0].label, cta[0].unite, cta[0].valeur, cta[0].reference], ['Air neuf', 'm³/h', '6679.81', m.installations.cta[0].data.neuf_reference], 'mesure et référence de la CTA');
  // Toute valeur saisie se lit dans la fiche en lecture
  ctx.INSTALLATION_TYPES.forEach(t => (m.installations[t.id] || []).slice(0, 1).forEach((inst, i) => {
    const x = ctx.relListe(m).find(y => y.it.inst === inst), h = ctx.relFicheHtml(m, ctx.relEtat(), x);
    const vus = [].concat(...ctx.relParties(t, inst).map(p => p.champs.map(f => f.key)));
    vus.forEach(k => {
      const f = t.fields.find(y => y.key === k), v = inst.data[k];
      if (!f || !/^(text|number|select|toggle|textarea)$/.test(f.type) || (f.showIf && !ctx.evalShowIf(f.showIf, inst.data)) || ctx.fieldEmptyValue(v)) return;
      assert(h.includes(ctx.escapeHtml(ctx.relTexte(f, v))), t.id + '.' + k + ' visible');
    });
  }));
  const hf = ctx.relFicheHtml(m, ctx.relEtat(), ctx.relListe(m).find(x => x.it.type.id === 'hottes'));
  assert(!/<small>(ED|max|ex)/.test(hf) && hf.includes('<small>m/s</small>'), 'seules les vraies unités suivent la valeur');
  // Valider, modifier, relire de nouveau
  const inst = m.installations.hottes[0], c = 'hottes:' + inst.id;
  const statut = () => ctx.relStatut(inst);
  eq(statut(), '', 'à relire');
  ctx.jrnVoir(inst);
  ctx.relectureMaj('hottes', 0, 'ok', true, true);
  eq(statut(), 'ok', 'validée');
  inst.data._plan = { id: 'p', x: 1, y: 1 }; inst.data._mod = Date.now() + 50;
  eq(statut(), 'ok', 'épingle déplacée : toujours validée');
  const avant = inst.data.vpe_largeur_cm;
  inst.data.vpe_largeur_cm = '99';
  eq(statut(), 'modifiee', 'mesure changée : à relire');
  assert(ctx.vbEtat(m).modifiees === 1, 'signalée en fin de mission');
  ctx.relectureMaj('hottes', 0, 'c', 'Largeur ?');
  eq(statut(), 'remarque', 'écrire une remarque ne valide pas la modification');
  inst.data.vpe_largeur_cm = avant;
  // Transfert et import : l’empreinte suit
  ctx.relectureMaj('hottes', 0, 'ok', true, true);
  const copie = clone(m); ctx.normalizeMission(copie);
  eq(ctx.relStatut(copie.installations.hottes[0]), 'ok', 'toujours validée après transfert');
  // Ancienne relecture, sans empreinte
  eq(ctx.relStatut({ data: { _relecture: { ok: true, c: '' }, _mod: 5 } }), 'ok', 'ancienne validation gardée');
  // Filtres et tableau
  const r = ctx.relEtat(); r.filtre = 'ns';
  assert(ctx.relFiltree(ctx.relListe(m), r).every(x => x.it.status.cls === 'status-bad'), 'filtre non satisfaisantes');
  r.filtre = 'toutes'; r.tri = { k: 'points', s: 1 };
  const tab = ctx.relTableauHtml(ctx.relListe(m), r);
  eq((tab.match(/<tr class="rel-t-/g) || []).length, ctx.relListe(m).length, 'une ligne par installation');
  // Contenu piégé
  m.installations.hottes[1].data.reference_equipement = '<img src=x onerror=1>'; m.installations.hottes[1].data._mod = Date.now();
  assert(!ctx.relTableauHtml(ctx.relListe(m), r).includes('<img src=x'), 'texte échappé');
});

test('v2.76 : fiche neuve, lieu et date repris', ctx => {
  const m = loadDemo(ctx), T = id => ctx.getInstallationType(id);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  ctx.INSTALLATION_TYPES.forEach(t => (m.installations[t.id] || []).forEach(i => { delete i.data._mod; }));
  const neuve = id => { ctx.state.view = 'type-list'; ctx.addInstallation(id); return m.installations[id][m.installations[id].length - 1]; };
  eq(Object.keys(neuve('sorbonnes').data).length, 0, 'aucune saisie récente : fiche vide');
  const h = m.installations.hottes[0]; h.data.niveau = 'R+2'; h.data.date_mesure = ctx.todayFr(); ctx.touchInstallation(h);
  const s = neuve('sorbonnes');
  eq([s.data.batiment, s.data.niveau, s.data.date_controle], [h.data.batiment, 'R+2', ctx.todayFr()], 'bâtiment, niveau, date');
  eq(Object.keys(s.data).filter(k => k[0] !== '_').length, 3, 'rien d’autre n’est repris');
  eq(ctx.installationStatus(T('sorbonnes'), s).state, 'todo', 'toujours « à faire »');
  assert(ctx.contexteBandeauHtml('sorbonnes', s).includes('Effacer'), 'dit en tête de fiche');
  ctx.contexteEffacer('sorbonnes');
  eq(Object.keys(s.data).filter(k => k[0] !== '_').length, 0, 'effacé');
  const s2 = neuve('sorbonnes'); s2.data.batiment = 'Autre';
  assert(ctx.hasRealInstallationData(s2.data), 'une case changée : fiche commencée');
  // Date d’une ancienne visite, saisie trop ancienne
  h.data.date_mesure = '01/02/2020'; ctx.touchInstallation(h); delete s2.data.batiment; delete s2.data.date_controle; delete s2.data._mod; delete s.data._mod;
  assert(!neuve('sorbonnes').data.date_controle, 'date passée non recopiée');
  eq(ctx.contexteVisite(m, Date.now() + 4 * 3600 * 1000), null, 'plus de 3 h : rien');
});

test('finitions : positions des points, étiquette sur planche entamée, visa', ctx => {
  eq(ctx.pointsRond(20, 4), [1.3, 5, 15, 18.7], 'Ø20 cm, 4 points : aires égales');
  eq(ctx.pointsRond(20, 3), null, 'nombre impair refusé');
  eq(ctx.pointsRect(30, 3), [5, 15, 25], 'rectangle : centres de bandes égales');
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const ext = m.installations.extracteur[0], f = ctx.getInstallationType('extracteur').fields.find(x => x.key === 'vitesse_grid');
  Object.assign(ext.data, { diametre_cote1: '40', cote2: '', vitesse_nb_axes: '2', vitesse_nb_points: '6' });
  assert(ctx.positionsPointsHtml('extracteur', f, ext).includes('méthode des aires égales'), 'carte sous la grille');
  // Étiquettes : case de départ 20 sur 21 -> la 3e étiquette passe sur une nouvelle planche
  const items = ctx.overviewOrderedItems(m).slice(0, 3), used = {};
  items.forEach(it => ctx.qrCodeInstallation(it.inst, used));
  const dd = ctx.qrEtiquettesDocDefinition(m, items, 20);
  eq(dd.content.map(b => !!b.pageBreak), [false, false, true], 'saut de planche au bon endroit');
  eq(dd.content[0].absolutePosition.y, ctx.QR_PLANCHE.top + 6 * ctx.QR_PLANCHE.h, 'première étiquette en case 20');
  // Visa et relecteur sur la page de garde
  const png = dataUrl('favicon-96x96.png').replace('data:image/png', 'data:image/png');
  ctx.localStorage.setItem(ctx.VISA_KEY, png);
  m.relecture = { par: 'Responsable Qualité', date: '05/10/2026', t: 1, statut: 'validee' };
  initPdfAssets(ctx);
  const garde = JSON.stringify(ctx.pdfBuildRapportDocDefinition(m).content.slice(0, 20));
  assert(garde.includes('Responsable Qualité') && garde.includes('"fit":[110,24]'), 'visa et relecteur sur la page de garde');
  ctx.localStorage.removeItem(ctx.VISA_KEY);
});

test('conditions de mesure : modèle d’incertitude INRS PR 49 et rappel', ctx => {
  // Valeurs du tableau VI de l'article (k traverses, p points, L/D)
  eq(Math.round(ctx.cmErreurMax(2, 1, 1)), 47, '1 point à 2 D');
  eq(Math.round(ctx.cmErreurMax(2, 2, 10)), 4, '2 × 10 points à 2 D');
  eq(Math.round(ctx.cmErreurMax(10, 2, 2)), 4, '2 × 2 points à 10 D');
  eq(Math.round(ctx.cmErreurMax(50, 1, 1)), 5, '1 point à 50 D');
  eq(ctx.cmSchemaConseille(2), [2, 10], 'à 2 D : 2 diamètres de 10 points');
  eq(ctx.cmSchemaConseille(10), [2, 2], 'à 10 D : 2 diamètres de 2 points');
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const ext = m.installations.extracteur[0], steps = ctx.WIZARD_STEPS.extracteur;
  const iv = steps.findIndex(s => s.fields.includes('vitesse_grid'));
  Object.assign(ext.data, { vitesse_mode: 'Grille de points', vitesse_nb_axes: '1', vitesse_nb_points: '2', _ld: 4 });
  const h = ctx.conditionsMesureHtml('extracteur', steps, iv, ext);
  assert(h.includes('erreur maximale estimée <b>16 %</b>') && h.includes('1 diamètre de 10 points'), 'erreur et schéma conseillé : ' + h.slice(0, 200));
  assert(ctx.conditionsMesureHtml('bureaux', ctx.WIZARD_STEPS.bureaux, 2, m.installations.bureaux[0]) === '', 'rien pour un bureau');
});

test('aides de mesure : bouches, tour du conduit, facteur K, nominal', ctx => {
  eq(Math.round(ctx.amDiametreDepuisTour(Math.PI * 40, 0) * 10) / 10, 40, 'tour d’un Ø40');
  eq(Math.round(ctx.amDiametreDepuisTour(Math.PI * 50, 5) * 10) / 10, 40, 'Ø50 avec 5 cm d’isolant -> 40');
  eq(Math.round(ctx.amDebitK(100, 400)), 2000, 'Q = K√Δp');
  eq(ctx.amBouchesFaibles(['120', '110', '40', '115']).map(x => x.i), [2], 'bouche 3 faible');
  eq(ctx.amBouchesFaibles(['120', '40']), [], 'pas de jugement sous 3 bouches');
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.currentInstIndex = 0;
  const b = m.installations.bureaux[0];
  b.data.type_ventilation = 'Extraction';
  b.data._bouchesMode = 'debit';
  ctx.amBouchesMaj('bureaux', 'debit_total_mesure', ['100', '95,5', '', '110'], false);
  eq(b.data.debit_total_mesure, '306', 'somme des bouches');
  eq(b.data.nombre_bouches, '3', 'nombre de bouches');
  // Cône : débit = K × vitesse ; changer K recalcule le total
  ctx.amBouchesReglage('bureaux', 'mode', 'cone');
  ctx.amBouchesReglage('bureaux', 'k', '36');
  ctx.amBouchesMaj('bureaux', 'debit_total_mesure', ['2', '2,5', '1'], false);
  eq(b.data.debit_total_mesure, '198', 'cône K 36 : 72 + 90 + 36');
  ctx.amBouchesReglage('bureaux', 'k', '40');
  eq(b.data.debit_total_mesure, '220', 'K changé : total recalculé');
  eq(ctx.localStorage.getItem(ctx.AM_CONE_K_KEY), '40', 'K du cône retenu');
  const hk = ctx.amBouchesHtml('bureaux', { key: 'debit_total_mesure' }, b);
  assert(['K35 <small>(coeff. 22)', 'K75 <small>(coeff. 50)', 'K120 <small>(coeff. 135)', 'Autre coefficient'].every(x => hk.includes(x)) && hk.includes('value="40"'), 'trois cônes et coefficient libre (40 en libre)');
  ctx.amBouchesReglage('bureaux', 'k', '50');
  eq(b.data.debit_total_mesure, '275', 'cône K75, coeff. 50 : 100 + 125 + 50');
  assert(ctx.amBouchesHtml('bureaux', { key: 'debit_total_mesure' }, b).includes(`actif" onclick="amBouchesReglage('bureaux','k','50');">K75`), 'cône K75 (coeff. 50) sélectionné');
  ctx.amBouchesReglage('bureaux', 'k', '40');
  // Dimensions de la bouche : surface × vitesse × 3600 ; dimensions de la précédente reprises
  ctx.amBouchesReglage('bureaux', 'mode', 'dim');
  ctx.amBouchesMaj('bureaux', 'debit_total_mesure', ['2'], false);
  ctx.amBoucheDim('bureaux', 'debit_total_mesure', 0, 'a', '20');
  ctx.amBoucheDim('bureaux', 'debit_total_mesure', 0, 'b', '30');
  eq(b.data.debit_total_mesure, '432', '0,2 × 0,3 × 2 × 3600');
  ctx.amBoucheAjouter('bureaux', 'debit_total_mesure');
  ctx.amBoucheSaisie('bureaux', 'debit_total_mesure', 1, '1');
  eq(b.data.debit_total_mesure, '648', 'bouche 2 aux mêmes dimensions');
  ctx.amBoucheDim('bureaux', 'debit_total_mesure', 1, 'b', '');
  eq(b.data.debit_total_mesure, '545', 'bouche 2 ronde Ø20 : 113 m³/h');
  assert(ctx.aidesMesureHtml('sanitaires', { key: 'debit_mesure' }, { data: {} }).includes('bouche par bouche'), 'bouches proposées en sanitaires');
  assert(ctx.aidesMesureHtml('local_specifique', { key: 'debit_air_neuf' }, { data: {} }).includes('bouche par bouche'), 'bouches proposées en local spécifique');
  ctx.localStorage.removeItem(ctx.AM_CONE_K_KEY);
  const ext = m.installations.extracteur[0];
  Object.assign(ext.data, { _nominal: '2000', _k: '50', _kdp: '400' });
  const h = ctx.plaqueDonneesHtml('extracteur', ext);
  assert(h.includes('Débit selon K : <b>1000 m³/h</b>') && h.includes('50 % du nominal'), 'débit K et % du nominal : ' + h.slice(0, 300));
});

test('constat rédigé à partir des mesures', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.currentInstIndex = 0;
  const b = m.installations.bureaux[0];
  Object.assign(b.data, { type_ventilation: 'Extraction', debit_total_mesure: '180', etat_bouches: 'A réparer', observation: '' });
  ctx.applyCalculations('bureaux', b);
  const txt = ctx.constatTexte('bureaux', b);
  assert(/Débit total mesuré : 180 m³\/h, pour un objectif ≥ \d+/.test(txt), 'mesure et objectif : ' + txt);
  assert(txt.includes('État des bouches : à réparer.'), 'état défavorable : ' + txt);
  ctx.constatRediger('bureaux', 'observation');
  eq(b.data.observation, txt, 'écrit dans l’observation');
  ctx.constatRediger('bureaux', 'observation');
  eq(b.data.observation, txt, 'pas de doublon');
  b.data.debit_total_mesure = '5000'; b.data.etat_bouches = 'En bon état'; ctx.applyCalculations('bureaux', b);
  eq(ctx.constatBoutonHtml('bureaux', { key: 'observation', type: 'textarea' }, b), '', 'pas de bouton si satisfaisant');
});

test('import du rapport PDF précédent : synthèse et fiches', ctx => {
  const L = (p, s) => ({ p, s });
  const lignes = [
    L(4, 'Conclusion sur les sorbonnes'), L(4, 'Bâtiment | Commentaire'),
    L(4, 'Labo | Salle 2 | Sorbonne S1 | Non Satisfaisant'), L(4, 'Labo | Sorbonne S2 | Satisfaisant | -'),
    L(4, 'Conclusion sur les contrôles des locaux à pollution non spécifique'),
    L(4, 'Bât A | Bureaux | Accueil | Impossible de se prononcer'),
    L(6, 'ANNEXES'),
    L(7, 'CAPTAGE DES GAZ D\'ECHAPPEMENT'), L(8, 'Bâtiment | Atelier'), L(8, 'Ref. de l\'équipement | Bras 1'),
    L(10, 'Bâtiment | Atelier'), L(10, 'Ref. de l\'équipement | Bras 2'),
    L(12, 'SORBONNES DE LABORATOIRE'), L(13, 'Bâtiment | Labo')
  ];
  const res = ctx.rapportAnalyser(lignes);
  eq(res.map(r => r.type.id + '|' + r.bat + '|' + r.nom), ['sorbonnes|Labo|Salle 2 – Sorbonne S1', 'sorbonnes|Labo|Sorbonne S2', 'bureaux|Bât A|Bureaux – Accueil', 'gaz_echappement|Atelier|Bras 1', 'gaz_echappement|Atelier|Bras 2'], 'synthèse puis fiches des types absents');
});

test('rapport précédent : débits N-1 ; dossier de valeurs de référence du client', ctx => {
  eq(ctx.rapportDebitMesure('Extrait | Circulaire | 70 | / | 0,38 | 15,9 | - | 23830 | 22029'), { v: 22029, lib: 'extrait' }, 'débit = surface × vitesse × 3600');
  eq(ctx.rapportDebitMesure("Débit d'air extrait (m3/h) | 1327,04"), { v: 1327.04, lib: '' }, 'ligne libellée');
  eq(ctx.rapportDebitMesure('Débit théorique (m3/h) | 900'), null, 'pas un débit théorique');
  const d = ctx.rapportDonneesN1('extracteur', [{ v: 22029, lib: 'extrait' }], 2025);
  eq(d.debit_annee_n1, '22029', 'champ N-1 de l’extracteur');
  eq(d._histo, [{ a: 2025, v: 22029 }], 'historique');
  eq(Object.keys(ctx.rapportDonneesN1('cta', [{ v: 6680, lib: 'neuf' }, { v: 6044, lib: 'souffle' }], null)), ['neuf_debit_n1', 'souf_debit_n1'], 'CTA : selon la ligne');
  // Dossier de valeurs de référence : rapprochement installation + champ
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const sorb = m.installations.sorbonnes[0], ext = m.installations.extracteur[0];
  sorb.data.reference_equipement = 'SORB-LABO-12'; sorb.data.vitesse_min_reference = ''; sorb.data.debit_reference = '';
  ext.data.reference_equipement = 'EXT-TOIT-3'; ext.data.valeur_reference_recommandee = '';
  const rows = [['Équipement', 'Vitesse minimale (m/s)', 'Débit (m3/h)'], ['SORB-LABO-12', '0,5', '1 250'], ['EXT-TOIT-3', '', '24000']];
  const p = ctx.vrAnalyser(rows, m).map(x => x.it.type.id + '.' + x.ligne.ref + '=' + x.valeur);
  eq(p, ['sorbonnes.vitesse_min_reference=0,5', 'sorbonnes.debit_reference=1250', 'extracteur.valeur_reference_recommandee=24000'], 'valeurs rapprochées');
  // Constat « Impossible de se prononcer »
  ext.data.valeur_reference_recommandee = ''; ctx.applyCalculations('extracteur', ext);
  assert(ctx.constatTexte('extracteur', ext).includes('dossier de valeurs de référence'), 'constat IDSP : ' + ctx.constatTexte('extracteur', ext));
});

test('création rapide d’une installation depuis le schéma ou le plan', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const avant = ctx.overviewOrderedItems(m).length;
  const key = ctx.creationRapideCreer(m, ctx.getInstallationType('hottes'), 'Hotte H4', 'Bâtiment B - Production');
  const [t, i] = key.split(':');
  const inst = m.installations[t][+i];
  eq([t, inst.data.batiment, ctx.overviewRowTitle({ type: ctx.getInstallationType('hottes'), inst, idx: +i })], ['hottes', 'Bâtiment B - Production', 'Hotte H4'], 'nom et bâtiment');
  eq(ctx.overviewOrderedItems(m).length, avant + 1, 'visible dans la mission');
  const k2 = ctx.creationRapideCreer(m, ctx.getInstallationType('decapage'), 'Cabine de grenaillage', '');
  assert(m.typesSelectionnes.includes('decapage') && k2.startsWith('decapage:'), 'type ajouté à la mission si besoin');
});

test('guide d’utilisation : rangé par moment, recherche, icônes existantes', ctx => {
  const e = ctx.GUIDE_UTILISATION_ETAPES;
  const moments = ctx.GUIDE_MOMENTS.map(x => x.k);
  eq(e.filter(x => moments.indexOf(x.moment) === -1).map(x => x.titre), [], 'chaque entrée a son moment');
  moments.forEach(k => assert(ctx.guideEntrees(k, '').length > 0, 'onglet vide : ' + k));
  eq(e.filter(x => /\bétapes?\b|Suivant|Précédent/.test(x.texte)).map(x => x.titre), [], 'plus de mention de l’ancienne navigation écran par écran');
  assert(ctx.guideEntrees('avant', 'ETIQUETTE').length >= 2, 'recherche sans accents, tous onglets');
  e.forEach(x => assert(ctx.guidePoints(x.texte).join(' ').replace(/\s+/g, ' ') === x.texte.replace(/\s+/g, ' '), 'découpage sans perte : ' + x.titre));
  const vide = ctx.getIcon('__inexistante__');
  eq(e.filter(x => ctx.getIcon(x.icon) === vide).map(x => x.icon), [], 'icônes manquantes');
});

test('photo annotée : l’original reste référencé tant que la photo existe', ctx => {
  const m = loadDemo(ctx);
  m.installations.extracteur[0].data.photo = [{ id: 'ph_annotee', orig: 'ph_original', annot: [{ t: 'cercle', c: '#e5484d', p: [[0.1, 0.1], [0.3, 0.3]] }] }];
  ctx.state.missions = [m];
  const refs = ctx.referencedPhotoIds();
  assert(refs.ph_annotee && refs.ph_original, 'photo annotée et original référencés');
  assert(typeof ctx.annoterPhoto === 'function' && typeof ctx.annotRendu === 'function', 'module chargé');
});

test('objectif avant la mesure : déduit du calcul de l’appli', ctx => {
  const m = loadDemo(ctx);
  const f = (typeId, key) => ctx.getInstallationType(typeId).fields.find(x => x.key === key);
  const obj = (typeId, key, data) => ctx.seuilsPourChamp(typeId, f(typeId, key), { data }).map(r => (r.libelle ? r.libelle + ' : ' : '') + r.texte);
  const mb = m.installations.menuiserie_bis[0];
  eq(obj('menuiserie_bis', 'vitesse_directe', mb.data)[0], 'Vitesse de transport : ≥ 20 m/s', 'vitesse de transport ED 750');
  eq(obj('sanitaires', 'debit_mesure', { chambre_erp_individuelle: 'Non', wc_urinoirs: '2', individuel_collectif: 'Collectif' }), ['≥ 60 m³/h'], 'sanitaires 2 WC');
  eq(obj('sanitaires', 'debit_mesure', { chambre_erp_individuelle: 'Non', wc_urinoirs: '1', individuel_collectif: 'Individuel' }), ['≥ 15 m³/h'], 'WC individuel');
  eq(obj('sanitaires', 'debit_mesure', { chambre_erp_individuelle: 'Non' }), [], 'pas d’équipement : pas d’objectif');
  eq(obj('bureaux', 'effectif', m.installations.bureaux[0].data), [], 'champ descriptif : pas d’objectif');
  const r = ctx.seuilsPourChamp('sanitaires', f('sanitaires', 'debit_mesure'), { data: { chambre_erp_individuelle: 'Non', wc_urinoirs: '2', individuel_collectif: 'Collectif', debit_mesure: '45' } });
  eq(r[0].ok, false, 'valeur saisie sous l’objectif');
});

test('retours terrain du 27/11 : débit de cabine calculé, ordre des écrans, référence des machines à bois, import des conduits', ctx => {
  const calc = (type, d) => { const inst = { data: Object.assign({}, d) }; ctx.applyCalculations(type, inst); return inst.data; };
  // Cabine : valeurs volontairement différentes par point, débit = 3600 × moyenne × largeur × longueur
  let c = calc('cabines_peinture', { type_cabine: 'Fermée', largeur_cabine: '4', longueur_cabine: '7', vitesse_nb_axes: '2', vitesse_nb_points: '3',
    vitesse_grid: [['0,31', '0,42', '0,27'], ['0,36', '/', '0,29']], v2_active: 'Oui', v1_reference: '/', v1_valeur_recommandee: '0,3' });
  eq([c.v1_mesuree, c.v2_mesuree], ['0.33', '0.27'], 'vitesses moyenne et minimale depuis la grille');
  eq(c.debit_mesure, String(Math.round(3600 * 0.33 * 4 * 7 * 100) / 100), 'débit cabine vide');
  c = calc('cabines_peinture', { type_cabine: 'Fosse', largeur_cabine: '9', longueur_cabine: '6', v1_mesuree: '0,45' });
  eq(c.debit_mesure, String(3600 * 0.45 * 6), 'fosse : largeur prise à 1 m, vitesse saisie sans grille');
  c = calc('cabines_peinture', { type_cabine: 'Ouverte', v1_mesuree: '0,5', debit_mesure: '12000' });
  eq(c.debit_mesure, '12000', 'dimensions absentes : débit saisi conservé');
  // Ordre des écrans : références avant les mesures, constats en dernier
  const titres = t => ctx.WIZARD_STEPS[t].map(s => s.title);
  eq(titres('menuiserie_bis'), ['Machine', 'Valeurs de référence', 'Mesure dans le conduit', 'Constat'], 'machine à bois en 4 écrans');
  const pos = (t, k) => ctx.WIZARD_STEPS[t].findIndex(s => s.fields.includes(k));
  assert(pos('menuiserie_bis', 'diametre_cote1') < pos('menuiserie_bis', 'conclusion_avis'), 'diamètre avant le constat');
  assert(pos('cabines_peinture', 'v1_reference') < pos('cabines_peinture', 'vitesse_grid') && pos('cabines_peinture', 'vitesse_grid') < pos('cabines_peinture', 'etat_visuel_cabine'),
    'cabine : références, mesures, constats');
  // Machine à bois : rappel de la règle quand la référence est sous les 20 m/s INRS ; objectif de débit nommé
  const fv = ctx.getInstallationType('menuiserie_bis').fields.find(x => x.key === 'vitesse_reference');
  const n = fv.note({ vitesse_reference: '8' });
  assert(n.alerte && /6,4 m\/s/.test(n.texte) && /20 m\/s/.test(n.texte), 'référence 8 m/s : alerte et 6,4 m/s expliqués');
  assert(!fv.note({ vitesse_reference: '25' }).alerte, 'référence au-dessus de l’INRS : simple rappel');
  const fd = ctx.getInstallationType('menuiserie_bis').fields.find(x => x.key === 'vitesse_directe');
  const o = ctx.seuilsPourChamp('menuiserie_bis', fd, { data: { type_machine: 'Toupie pour réalisation de tenon', forme_conduit: 'Circulaire', diametre_cote1: '16',
    vitesse_mode: 'Vitesse moyenne directe', vitesse_reference: '/', debit_reference: '/' } }).map(r => r.libelle + ' : ' + r.texte);
  // Objectif de débit affiché en débit (retour terrain du 30/11), plus en vitesse équivalente (19,34 m/s)
  assert(o.some(x => /^Débit : [≥>] 1400 m³\/h$/.test(x)), 'objectif de débit en m³/h : ' + o.join(' | '));
  assert(!o.some(x => /d[ée]bit.*m\/s|19,3/i.test(x)), 'aucun objectif de débit exprimé en vitesse : ' + o.join(' | '));
  // Import Rapso : conduit et références des machines à bois, dimensions de cabine repris
  const mab = ctx.rapsoSheetToInstallations('menuiserie_bis', [[], [], [], [], ['Référence de la machine à bois', 'Type de conduit_1', 'Diamètre (cm)_2', 'Valeur de référence', 'Date du contrôle'],
    ['Scie 1', 'Circulaire', '12', '/', '01/02/2026']])[0];
  eq(ctx.buildInstallationDataFromPrevious('menuiserie_bis', mab), { reference_machine: 'Scie 1', vitesse_reference: '/', forme_conduit: 'Circulaire', diametre_cote1: '12' }, 'machine à bois reprise');
  const cab = ctx.buildInstallationDataFromPrevious('cabines_peinture', { type_cabine: 'Fermée', largeur_cabine: '4', longueur_cabine: '7', v1_mesuree: '0,3', etat_filtres: 'Encrassé', date_controle: '01/01/2026' });
  eq(cab, { type_cabine: 'Fermée', largeur_cabine: '4', longueur_cabine: '7', v1_mesuree_n1: '0,3' }, 'cabine : dimensions reprises, mesure en N-1, constat et date non');
});

test('retours terrain du 27/11, lot 2 : même trame pour les captages, points sur un écran, reprise par champs', ctx => {
  const types = ['installations_diverses', 'bras_aspiration', 'extracteur', 'gaz_echappement', 'hottes', 'menuiserie', 'sorbonnes', 'tts',
    'torches_aspirantes', 'locaux_charge', 'box_peinture', 'cta'];
  const titres = t => ctx.WIZARD_STEPS[t].map(s => s.title);
  types.forEach(t => {
    assert(ctx.WIZARD_STEPS[t].length <= 7, t + ' : ' + ctx.WIZARD_STEPS[t].length + ' écrans');
    assert(/^Constat/.test(titres(t)[titres(t).length - 1]), t + ' : constat en dernier');
    const champs = ctx.WIZARD_STEPS[t].flatMap(s => s.fields).filter(k => k[0] !== '#');
    eq(champs.filter((k, i) => champs.indexOf(k) !== i), [], t + ' : aucun champ sur deux écrans');
    assert(ctx.DUPLICATION_KEEP_FIELDS[t], t + ' : reprise par liste de champs');
  });
  // Références avant les mesures (l'objectif s'affiche pendant la mesure)
  const pos = (t, k) => ctx.WIZARD_STEPS[t].findIndex(s => s.fields.includes(k));
  assert(pos('hottes', 'vpe_min_reference') < pos('hottes', 'vpe_grid') && pos('hottes', 'vpe_grid') < pos('hottes', 'etat_visuel_reseau'), 'hotte : références, mesures, constats');
  assert(pos('sorbonnes', 'vitesse_min_reference') < pos('sorbonnes', 'grille') && pos('sorbonnes', 'grille') < pos('sorbonnes', 'zones_turbulentes'), 'sorbonne : idem');
  // Points de torche sur un écran : le sous-titre d'un point masqué disparaît avec lui
  const st = ctx.WIZARD_STEPS.torches_aspirantes.find(s => s.title === 'Points de mesure');
  const h = ctx.gwStepBodyHtml('torches_aspirantes', st, { data: { nombre_points_mesure: '2' } });
  assert(h.includes('Point de mesure n°2') && !h.includes('Point de mesure n°3'), 'points 1 et 2 seulement');
  // Reprise : champs structurels ajoutés, mesures et constats toujours exclus
  const r = (t, d) => ctx.buildInstallationDataFromPrevious(t, d);
  eq(r('torches_aspirantes', { torche1_point_mesure: 'Poste 3', torche1_diametre_tube: '28', torche1_vitesse_centre: '12' }), { torche1_point_mesure: 'Poste 3', torche1_diametre_tube: '28' }, 'torche : point et diamètre repris, pas la vitesse');
  eq(r('hottes', { vt_type_polluant: 'Fumées', vt_reference: '/', vt_mesuree: '9', etat_visuel_reseau: 'En bon état' }).vt_type_polluant, 'Fumées', 'hotte : polluant repris');
  assert(!('vt_mesuree' in r('hottes', { vt_mesuree: '9' })), 'hotte : vitesse non reprise');
  eq(r('locaux_charge', { grille2_largeur: '30', grille2_longueur: '20', grille2_valeur_mesuree: '1,2' }), { grille2_largeur: '30', grille2_longueur: '20' }, 'grille : dimensions reprises');
  // Critère nommé par le sous-titre de sa rubrique ou par le schéma
  const nom = (t, k) => ctx.reasonLabel(ctx.getInstallationType(t), ctx.getInstallationType(t).fields.find(f => f.key === k));
  eq([nom('installations_diverses', 'avis_vt'), nom('hottes', 'avis_vpe_min'), nom('extracteur', 'avis_constructeur')],
    ['Vitesse de transport', 'Vitesse minimale au point d’émission', 'Débit'], 'noms des critères');
});

test('outils de la fiche : au menu ⋯, ouverts un par un dans une feuille', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.currentInstIndex = 0; ctx.state.currentTypeId = 'cta'; ctx.state.view = 'installation-form';
  const cta = m.installations.cta[0];
  eq(ctx.outilsFicheHtml('cta', cta), '', 'rien sur la fiche tant qu’aucun outil n’est ouvert');
  ctx.state.ficheMenu = 'cta:0';
  const menu = ctx.renderInstallationForm(); ctx.state.ficheMenu = null;
  ['Mesure complémentaire', 'Groupe de débit', 'Plaque signalétique', 'Note et photo de l’accès', 'Installation non contrôlée', 'un autre comme celui-ci', 'retour à la liste', 'étiquette QR'].forEach(x => assert(menu.includes(x), 'menu ⋯ : ' + x));
  const ouvrir = k => { ctx.outilFicheOuvrir(k); const h = ctx.outilsFicheHtml('cta', cta); ctx.state.outilFiche = ctx.state.ncOuvert = ctx.state.noteOuverte = null; return h; };
  assert(ouvrir('nc').includes('nc-form'), 'non contrôlée'); assert(ouvrir('note').includes('note-champ'), 'note');
  // Au repos, le bas de la fiche ne porte que l'avis et « Terminé, suivante »
  ctx.state.pl = null;
  const dock = ctx.renderInstallationForm().split('id="pl-dock">')[1];
  assert((dock.match(/<button/g) || []).length <= 2, 'rien d’autre en bas'); assert(/Avis actuel/.test(dock) && /Terminé, suivante/.test(dock));
  ctx.state.ficheMenu = 'sanitaires:0'; ctx.state.currentTypeId = 'sanitaires';
  assert(!ctx.renderInstallationForm().includes('Plaque signalétique'), 'sanitaires : pas de plaque');
});

test('navigation : quatre onglets, retour, filtres propres à la liste et au plan', ctx => {
  const m = loadDemo(ctx); ctx.scrollTo = () => {}; ctx.innerWidth = 390; ctx.document.body = null;
  ctx.state.missions = [m];
  ctx.navOuvrirMission(m.id); ctx.navApresRendu();
  eq(ctx.navOnglet(), 'liste', 'une mission s’ouvre sur la liste');
  ctx.state.overviewMode = 'type'; ctx.state.overviewFiltre = 'bad'; ctx.state.overviewSearch = 'x'; ctx.navApresRendu();
  ctx.navAller('plan'); ctx.navApresRendu();
  eq([ctx.navOnglet(), ctx.state.overviewFiltre, ctx.state.overviewSearch], ['plan', null, ''], 'le filtre de la liste ne masque pas le plan');
  // Écran secondaire : le retour ramène à l'onglet d'où l'on vient
  ctx.navAller('rapport'); ctx.navApresRendu();
  assert(ctx.renderRapport().includes('aria-current="page" onclick="navAller(\'rapport\');"'), 'onglet actif');
  ctx.state.view = 'relire-textes'; ctx.navApresRendu();
  eq([ctx.navOnglet(), ctx.navRetourNom()], [null, 'Rapport'], 'libellé du retour');
  ctx.navRetour(); eq(ctx.navOnglet(), 'rapport');
  // Bouton retour du téléphone : onglet → liste (telle qu'on l'a laissée) → accueil
  ctx.navReculer(); eq([ctx.navOnglet(), ctx.state.overviewMode, ctx.state.overviewFiltre], ['liste', 'type', 'bad'], 'retour à la liste');
  ctx.navApresRendu(); ctx.navReculer(); eq(ctx.state.view, 'home', 'puis à l’accueil');
  // Une fiche n'a pas de barre d'onglets
  ctx.state.currentTypeId = 'bureaux'; ctx.state.currentInstIndex = 0; ctx.state.view = 'installation-form';
  assert(!ctx.renderInstallationForm().includes('nav-barre'), 'pas d’onglets sur la fiche');
});

test('navigation : aucune fonction de la v3.0 perdue', ctx => {
  const avant = require('./actions-v3.0.json'), apres = require('./inventaire')(ctx, loadDemo(ctx));
  // Ce qui a changé de forme : ancienne action → ce qui la remplace
  const remplace = [
    [/^setOverviewFiltre\('(todo|inprogress)'\)/, "setOverviewFiltre('afaire');"],          // « À faire » réunit les deux
    [/^setOverviewFiltre\('revoir'\)/, "navAller('rapport');"],                             // fiches « À revoir » : onglet Rapport
    [/^setOverviewFiltre\('aplacer'\)|^setOverviewMode\('plan'\)/, "navAller('plan');"],    // « À placer » : en haut du plan
    [/^state\.view='bilan'/, "navAller('bilan');"], [/^state\.view='mission-detail'/, "navAller('liste');"],
    [/^state\.missionMenuOpen=!/, 'state.missionMenuOpen=true;render();'],
    [/^state\.notesDepliees/, 'state.navNotes=true;render();'],                             // notes : icône de l'en-tête
    [/^state\.vbLignesOuvertes/, "navAller('rapport');"],                                   // points à compléter : tous visibles
    [/^state\.ncOuvert='[^']+'/, "outilFicheOuvrir('nc');"], [/^state\.noteOuverte='/, "outilFicheOuvrir('note');"],
    [/^state\.outilsFicheOuverts/, "outilFicheOuvrir('plaque');"],                          // « Plus » : outils au menu ⋯
    [/^guideAideEcran\(state\.overviewMode/, "guideAideEcran('mission');"]
  ];
  const perdues = avant.filter(a => !apres[a]).filter(a => { const r = remplace.find(x => x[0].test(a)); return !r || !apres[r[1]]; });
  eq(perdues, [], 'actions disparues');
  assert(avant.length > 400, 'référence complète');
  return avant.length + ' actions retrouvées';
});

test('mesure à la source, dans la gaine ou les deux, comme le Rapso', ctx => {
  const champ = (t, k) => ctx.getInstallationType(t).fields.find(f => f.key === k);
  const vu = (t, k, d) => { const c = champ(t, k).showIf; return c ? ctx.evalShowIf(c, d) : true; };
  // Cabine : mesure dans la gaine facultative, demandée sur « Oui », une mesure saisie reste affichée
  assert(ctx.WIZARD_STEPS.cabines_peinture[0].fields.includes('mesure_gaine'), 'question sur l’écran Cabine');
  ['gaine', 'temperature_conduit', 'pression_statique'].forEach(k => {
    eq(vu('cabines_peinture', k, {}), false, k + ' : masqué sans réponse');
    eq(vu('cabines_peinture', k, { mesure_gaine: 'Non' }), false, k + ' : masqué sur « Non »');
    eq(vu('cabines_peinture', k, { mesure_gaine: 'Oui' }), true, k + ' : affiché sur « Oui »');
  });
  eq(vu('cabines_peinture', 'gaine', { temperature_conduit: '20' }), true, 'ancienne fiche avec une mesure dans la gaine : affichée');
  // Extracteur, menuiserie : température et pression masquées pour une mesure sur la grille
  [['extracteur', 'mesure_debit'], ['menuiserie', 'mesure_localisation']].forEach(([t, cle]) => {
    eq(vu(t, 'temperature_conduit', { [cle]: 'Sur la surface de la grille' }), false, t + ' : grille, pas de température');
    eq(vu(t, 'pression_statique', { [cle]: 'Dans le conduit' }), true, t + ' : conduit, pression demandée');
    eq(vu(t, 'pression_statique', {}), true, t + ' : choix vide, tout reste affiché');
    eq(vu(t, 'pression_statique', { [cle]: 'Sur la surface de la grille', pression_statique: '120' }), true, t + ' : valeur saisie conservée');
  });
  // CTA : choix « les deux » du Rapso, réseaux soumis au même choix
  assert(champ('cta', 'mesure_debit').options.includes('Sur la surface de la grille et dans le conduit'), 'CTA : option « les deux »');
  eq(vu('cta', 'neuf_temperature_conduit', { mesure_debit: 'Sur la surface de la grille' }), false, 'CTA grille : pas de température');
  eq(vu('cta', 'souf_pression_statique', { mesure_debit: 'Sur la surface de la grille et dans le conduit' }), true, 'CTA les deux : pression demandée');
  eq(vu('cta', 'rep_temperature_conduit', { mesure_debit: 'Dans le conduit', rep_active: 'Non' }), false, 'CTA : réseau repris non mesuré, toujours masqué');
  eq(vu('cta', 'neuf_vitesse', { mesure_debit: 'Sur la surface de la grille' }), true, 'CTA grille : la vitesse reste demandée');
});

test('sanitaires à usage individuel : débit minimal limité à 15 m³/h (R4212-6)', ctx => {
  const f = d => ctx.debitMinSanitaires(Object.assign({ chambre_erp_individuelle: 'Non' }, d));
  eq(f({ wc_urinoirs: '1', individuel_collectif: 'Collectif' }), 30, 'WC collectif');
  eq(f({ wc_urinoirs: '1', individuel_collectif: 'Individuel' }), 15, 'WC individuel');
  eq(f({ douches: '1', lavabos: '1', individuel_collectif: 'Individuel' }), 15, 'douche individuelle');
  eq(f({ lavabos: '3', individuel_collectif: 'Individuel' }), 25, 'lavabos seuls : non visés');
  eq(f({ wc_urinoirs: '1' }), 30, 'non renseigné : règle générale');
  eq(f({ wc_urinoirs: '1', douches: '1', individuel_collectif: 'Individuel' }), 15, 'salle de douche avec WC, individuelle');
  eq(f({ wc_urinoirs: '3', individuel_collectif: 'Individuel' }), 75, 'WC groupés : tableau, même coché individuel');
  eq(f({ douches: '4', individuel_collectif: 'Individuel' }), 90, 'douches groupées : tableau');
});

test('retours terrain du 2026-10-20 : suppression, import PDF, autres locaux, vestiaires, bras', ctx => {
  // Supprimer depuis la fiche ouverte : retour à la vue d'ensemble
  const m = ctx.createEmptyMission();
  m.installations.bureaux = [{ id: 1, data: { batiment: 'A' } }, { id: 2, data: { batiment: 'B' } }];
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  Object.assign(ctx.state, { view: 'installation-form', retourVue: 'mission-detail', currentTypeId: 'bureaux', currentInstIndex: 1 });
  ctx.deleteInstallation('bureaux', 1);
  eq([ctx.state.view, m.installations.bureaux.length], ['mission-detail', 1], 'supprimée depuis sa fiche');
  ctx.performUndo();
  eq(m.installations.bureaux.length, 2, 'annulation');

  // Import du rapport PDF : un titre sans fiche n'ajoute pas d'installation quand les fiches se lisent
  const L = (p, s) => ({ p, s });
  const res = ctx.rapportAnalyser([L(2, 'ANNEXES'), L(3, 'MENUISERIE'), L(3, 'MACHINE A BOIS'), L(3, 'Bâtiment | Atelier'), L(3, 'Référence de l\'équipement | Scie 1')]);
  eq(res.map(r => r.type.id), ['menuiserie_bis'], 'pas de menuiserie fantôme');
  eq(ctx.rapportAnalyser([L(2, 'ANNEXES'), L(3, 'CABINES DE PEINTURE')]).map(r => r.type.id), ['cabines_peinture'], 'rapport illisible : type à compléter');

  // Autres locaux sans ouvrant : jugés sur le volume seulement avec une entrée d'air permanente
  const loc = { type_local: 'Bureaux', effectif: '2', volume: '100', type_ventilation: 'Nat sans ouvrants' };
  eq(calc(ctx, 'bureaux', loc).avis, 'Impossible de se prononcer', 'entrée d’air permanente non renseignée');
  eq(calc(ctx, 'bureaux', Object.assign({ entree_air_permanente: 'Oui' }, loc)).avis, 'Satisfaisant', 'entrée permanente : volume');
  eq(calc(ctx, 'bureaux', Object.assign({ entree_air_permanente: 'Non' }, loc)).avis, 'Non Satisfaisant', 'ni ouvrant ni entrée');
  eq(calc(ctx, 'erp', { type_local: 'Bureaux', travailleur: '2', volume: '100', type_ventilation: 'Nat sans ouvrants' }).avis, 'Impossible de se prononcer', 'ERP, même règle');
  const fVol = ctx.getInstallationType('bureaux').fields.find(f => f.key === 'volume');
  eq(ctx.fieldState(fVol, { data: { type_ventilation: 'Nat sans ouvrants', entree_air_permanente: 'Non' } }), 'optional-empty', 'volume inutile sans ouvrant ni entrée');
  eq(ctx.fieldState(fVol, { data: { type_ventilation: 'Nat avec ouvrants' } }), 'required-empty', 'volume demandé avec ouvrants');

  // Vestiaire sans équipement : terminé une fois le débit saisi
  const tSan = ctx.getInstallationType('sanitaires');
  const san = d => ctx.installationStatus(tSan, { data: calc(ctx, 'sanitaires', Object.assign({ batiment: 'A', nom_usage: 'Vest. Homme', chambre_erp_individuelle: 'Non' }, d)) });
  eq(san({ debit_mesure: '0' }).state, 'done', 'vestiaire, débit 0');
  eq(san({}).state, 'inprogress', 'débit pas encore saisi');
  eq(san({ debit_mesure: '20', wc_urinoirs: '1' }).text, 'Terminé · Non Satisfaisant', 'avec un WC : débit comparé');

  // Bras : vitesse mesurée dans le conduit, débit sur la section du conduit
  const bras = { forme_bouche: 'Circulaire', diametre_bouche: '20', diametre_conduit: '10', vitesse_moyenne: '10', type_bouche: 'Sans collerette', conditions_dispersion: 'Emission sans vitesse initiale en air calme' };
  eq(calc(ctx, 'bras_aspiration', Object.assign({ localisation_point_mesure: 'Bouche' }, bras)).debit_calcule, '1131', 'bouche Ø 20');
  eq(calc(ctx, 'bras_aspiration', Object.assign({ localisation_point_mesure: 'Conduit' }, bras)).debit_calcule, '283', 'conduit Ø 10');
  const fB = k => ctx.getInstallationType('bras_aspiration').fields.find(f => f.key === k);
  eq(ctx.evalShowIf(fB('vitesse_captage').showIf, bras), false, 'vitesse de captage imposée : pas de saisie');
  eq(ctx.evalShowIf(fB('vitesse_captage').showIf, { conditions_dispersion: 'Gaz et vapeurs' }), true, 'gaz et vapeurs : saisie');
  eq(ctx.evalShowIf(fB('diametre_bras_cone').showIf, {}), false, 'diamètre au cône plus demandé');
  eq(fB('test_fumigene').options, ['Bon', 'Moyen', 'Insuffisant', 'Insatisfaisant', 'Non réalisé'], 'liste du Rapso');
});

test('valeurs de référence : sanitaires classés en pollution spécifique (R4222-3)', ctx => {
  eq(ctx.DVR_CONFIG.sanitaires.cat, 'sp');
});

test('local spécifique et recyclage : rapport PDF, synthèse, anciennes missions', async ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  eq(Array.isArray(m.installations.local_specifique) && Array.isArray(m.installations.recyclage), true, 'listes ajoutées à une mission existante');
  m.installations.local_specifique.push({ id: 91, data: calc(ctx, 'local_specifique', { batiment: 'Bâtiment C - Laboratoire', reference_local: 'Laboratoire contrôle qualité',
    type_local: 'Ateliers ou Locaux avec Travail Physique Léger', effectif: '4', mode_air_neuf: 'Bouches / grilles mesurées', debit_air_neuf: '0.0', debit_captages: '1031' }) });
  m.installations.recyclage.push({ id: 92, data: calc(ctx, 'recyclage', { batiment: 'Bâtiment F - Menuiserie', reference_equipement: 'Dépoussiéreur DP-01',
    nature_polluant: 'Poussières de bois', conc_gaine: '0,2', mesure_8h: 'Oui', conc_inhalable: '0,8', vlep: '1', date_controle: '15/09/2026' }) });
  const s = ctx.sommeDebitsBatiment(m, 'Bâtiment B - Production', false);
  assert(s.n >= 4 && s.total > 0, 'somme des captages du bâtiment : ' + JSON.stringify(s));
  initPdfAssets(ctx);
  const dd = ctx.pdfBuildRapportDocDefinition(m);
  eq(badStrings(dd.content), [], 'valeurs mal formées');
  const txt = JSON.stringify(dd.content);
  ['LOCAUX A POLLUTION SPECIFIQUE', 'RECYCLAGE DE L’AIR', 'Conclusion sur les locaux à pollution spécifique', 'Dépoussiéreur DP-01', '15/03/2027'].forEach(k => assert(txt.includes(k), 'absent du rapport : ' + k));
  const buf = await pdfBuffer(ctx.pdfMake.createPdf(dd));
  assert(pageCount(buf) > 60, 'pages');
});

// ————————————————————————————————————————————
// Calculs face au Rapso (classeurs réels, cache local non versionné)
// ————————————————————————————————————————————

// Écarts connus et expliqués au 2026-10-03 (cf. en-tête de compare.js) : le test échoue s'il y en a plus.
const ECARTS_RAPSO_CONNUS = 16; // 2026-11-27 : -1 (conclusion des 2 cabines V27 sans débit saisi : débit désormais calculé) ; dont 3 commentaires de bureaux en soufflage sans % d’air neuf (règle du 05/10/2026), 3 installations diverses à référence vide comparées à l’INRS (16/10/2026), 1 hotte de un site réel à valeurs INRS / référence inversées

test('où et comment mesurer : schémas proposés aux bonnes étapes, tracés sans valeur manquante', ctx => {
  const m = loadDemo(ctx);
  const etape = (type, champ) => ctx.WIZARD_STEPS[type].findIndex(st => st.fields.includes(champ));
  const fiches = (type, champ, data) => ctx.omFichesEtape(type, ctx.WIZARD_STEPS[type], etape(type, champ), { data: data || m.installations[type][0].data })
    .map(o => o.k).join();
  assert(fiches('sorbonnes', 'grille') === 'sorbonne', 'sorbonne : grille de points');
  assert(fiches('hottes', 'vpe_grid') === 'hotte', 'hotte : grille VPE');
  assert(fiches('bras_aspiration', 'vitesse_moyenne') === 'bras', 'bras : mesures');
  assert(fiches('sorbonnes', 'batiment') === '', 'rien à l’identification');
  assert(fiches('cabines_peinture', 'vitesse_grid') === 'cabine', 'cabine : grille');
  assert(fiches('tts', 'vitesse_fentes', { mesure_mode: ['Mesure dans les ouvertures'] }) === 'cuve', 'cuve : fentes');
  assert(fiches('torches_aspirantes', 'torche1_vitesse_centre', {}) === 'torche', 'torche : point 1');
  assert(fiches('bureaux', 'debit_total_mesure') === 'bouche', 'bureaux : bouches');
  assert(fiches('cta', 'neuf_vitesse', { mesure_debit: 'Dans le conduit' }) === 'conduit', 'CTA : conduit');
  assert(fiches('cta', 'neuf_vitesse', { mesure_debit: 'Sur la surface de la grille' }) === 'bouche', 'CTA : grille');
  assert(fiches('installations_diverses', 'vpe_mesuree', { mesures_choisies: ["Vitesse au point d'émission"] }) === 'emission', 'point d’émission');
  // Toutes les étapes de tous les types, données de la démo puis fiche vide : contenu sourcé, schéma sans valeur manquante
  const cas = {
    tts: [{ mesure_mode: ['Mesure dans les ouvertures'], type_ventilation: 'Extraction bilatérale', nb_fentes: '2' }],
    decapage: [{ type_installation: ctx.DEC_CABINE, deplacement_air: ctx.DEC_HORIZONTAL }, { type_installation: ctx.DEC_CAISSON }],
    fluide_coupe: [{ type_captage: ctx.FC_ENVELOPPANT }],
    poste_solvant: ctx.PS_DISPOSITIFS.map(t => ({ type_dispositif: t })),
    cabines_peinture: [{ pulverisation: 'Poudre', type_flux: 'Verticale', largeur_cabine: '3', longueur_cabine: '8' },
      { pulverisation: 'Poudre', type_flux: 'Horizontale', type_cabine: 'Ouverte', largeur_cabine: '2,5' }, { type_flux: 'Horizontale' }],
    torches_aspirantes: [{ nombre_points_mesure: '2', torche1_diametre_tube: '32', torche1_distance_l: '50' }],
    locaux_charge: [{ grille1_largeur: '20', grille1_longueur: '30' }]
  };
  let vus = new Set();
  Object.keys(ctx.WIZARD_STEPS).forEach(type => {
    const datas = (m.installations[type] || []).map(i => i.data).concat([{}], cas[type] || []);
    datas.forEach(data => ctx.WIZARD_STEPS[type].forEach((st, i) => {
      ctx.omFichesEtape(type, ctx.WIZARD_STEPS[type], i, { data }).forEach(o => {
        vus.add(o.k);
        const c = ctx.omContenu(o.k, data, type), sc = ctx.OM_SCHEMAS[o.k](data, type, o.pre);
        assert(c.titre && c.consignes.length && /INRS ED \d/.test(c.source), 'contenu sourcé : ' + type + ' / ' + o.k);
        assert(!/NaN|undefined|Infinity/.test(sc.svg + sc.legende), 'schéma sans valeur manquante : ' + type + ' / ' + o.k);
      });
    }));
  });
  assert(Object.keys(ctx.OM_FICHES).every(k => vus.has(k)), 'chaque fiche proposée quelque part : ' + Object.keys(ctx.OM_FICHES).filter(k => !vus.has(k)).join());
  // Cabine vide, peinture liquide à flux vertical : 0,50 m des parois, 1,50 m au plus entre points
  const pos = ctx.omCabinePositions(4, false);
  assert(pos[0] === 0.5 && Math.abs(pos[pos.length - 1] - 3.5) < 1e-9 && pos.every((x, i) => !i || x - pos[i - 1] <= 1.5), 'cabine liquide : positions');
  const pp = ctx.omCabinePositions(6, true);
  assert(pp.length >= 2 && pp.every((x, i) => !i || x - pp[i - 1] < 1.5) && pp[0] > 0.25, 'cabine poudre : positions');
});

test('tube de Pitot sous 4 m/s et grille du protocole des cabines', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const champ = (type, key) => ctx.getInstallationType(type).fields.find(f => f.key === key);
  const alerte = (type, key, data) => ctx.pitotAlerteHtml(type, champ(type, key), { data });
  m.appareilsMesure = [{ id: 1, designation: 'Anémomètre à fil chaud' }];
  assert(alerte('extracteur', 'vitesse', { vitesse_mode: 'Vitesse moyenne directe', vitesse: '3' }) === '', 'pas de Pitot dans la mission : rien');
  m.appareilsMesure.push({ id: 2, designation: 'Tube de Pitot' });
  assert(/4 m\/s/.test(alerte('extracteur', 'vitesse', { vitesse: '3,2' })), 'extracteur à 3,2 m/s : alerte');
  assert(alerte('extracteur', 'vitesse', { vitesse: '6' }) === '', 'extracteur à 6 m/s : rien');
  assert(/4 m\/s/.test(alerte('cta', 'neuf_vitesse', { mesure_debit: 'Dans le conduit', neuf_vitesse: '2' })), 'CTA en conduit : alerte');
  assert(alerte('cta', 'neuf_vitesse', { mesure_debit: 'Sur la surface de la grille', neuf_vitesse: '2' }) === '', 'CTA sur la grille : rien');
  assert(/4 m\/s/.test(alerte('extracteur', 'vitesse_grid', { vitesse_nb_axes: '1', vitesse_nb_points: '2', vitesse_grid: [['3', '3,5']] })), 'grille : moyenne sous 4 m/s');
  assert(alerte('bras_aspiration', 'vitesse_moyenne', { vitesse_moyenne: '2' }) === '', 'bras (bouche) : rien');
  // Grille du protocole : liquide, flux vertical, 4 × 7 m → 5 axes (longueur) × 3 points (largeur)
  const g = ctx.omCabineGrilleProtocole({ type_flux: 'Verticale', pulverisation: 'Liquide', largeur_cabine: '4', longueur_cabine: '7' });
  assert(g && g.axes === 5 && g.points === 3, 'cabine 4 × 7 m : 5 × 3');
  assert(ctx.omCabineGrilleProtocole({ type_flux: 'Verticale', largeur_cabine: '4', longueur_cabine: '20' }) === null, 'au-delà de 7 points : pas de bouton');
  assert(ctx.omCabineGrilleProtocole({ type_flux: 'Horizontale' }).axes === 3, 'flux horizontal : 3 × 3');
  assert(ctx.omCabineGrilleBoutonHtml({ type_flux: 'Horizontale', vitesse_nb_axes: '3', vitesse_nb_points: '3' }) === '', 'grille déjà au protocole : pas de bouton');
  assert(ctx.omCabineGrilleBoutonHtml({ type_flux: 'Verticale', largeur_cabine: '1,6', longueur_cabine: '3', vitesse_nb_axes: '2', vitesse_nb_points: '3' }) === '', 'grille au protocole dans l’autre sens : pas de bouton');
});

test('cabines : valeur recommandée du Rapso, voiture, camion, fosse ; fumigène du décapage', ctx => {
  const props = (d, r, b) => ctx.omCdpPropositions(d, r, b).map(p => p.par + '=' + p.valeur + (p.precision ? '(' + p.precision + ')' : '')).join(' ; ');
  assert(props({ type_cabine: 'Fermée', type_flux: 'Verticale', pulverisation: 'Liquide' }, 0) === 'Norme 16985=0,3', 'fermée verticale liquide, moyenne : guide INRS sans valeur');
  assert(props({ type_cabine: 'Fermée', type_flux: 'Verticale', pulverisation: 'Liquide' }, 1) === 'Norme 16985=0,25 ; Guide INRS ED 839=0,3', 'fermée verticale liquide, minimale');
  assert(props({ type_cabine: 'Ouverte', type_flux: 'Verticale', pulverisation: 'Liquide', zone_travail: 'Extérieure' }, 0) === 'Norme 16985=0,4', 'ouverte extérieure');
  assert(props({ type_cabine: 'Ouverte', type_flux: 'Verticale', pulverisation: 'Liquide' }, 0) === '', 'ouverte sans zone de travail : rien');
  assert(props({ type_cabine: 'Voiture', vehicules_subjectiles: 'Véhicules' }, 0, 'avec') === 'Norme 16985=0,3 ; Guide INRS ED 839=0,4', 'voiture, avec le véhicule');
  assert(props({ type_cabine: 'Voiture', vehicules_subjectiles: 'Subjectiles industriels divers' }, 0, 'vide') === 'Norme 16985=0,3', 'voiture, cabine vide');
  assert(props({ type_cabine: 'Encombrant' }, 1) === 'Norme 16985=0,25 ; Guide INRS ED 906=0,3', 'encombrant');
  assert(/Ascendant|ascendant/.test(props({ type_cabine: 'Fosse' }, 0)) && /0,7/.test(props({ type_cabine: 'Fosse' }, 0)), 'fosse : flux ascendant 0,7');
  assert(props({ type_cabine: 'Semi-fermée', type_flux: 'Verticale', pulverisation: 'Liquide' }, 0) === '', 'semi-fermée : absente du Rapso');
  // Écart de 2 m pour les camions et encombrants (Rapso), une ligne pour la fosse
  assert(ctx.omCabineGrilleProtocole({ type_cabine: 'Camion', largeur_cabine: '5', longueur_cabine: '13' }).axes === 7, 'camion 13 m : 7 points (2 m)');
  assert(ctx.omCabineGrilleProtocole({ type_cabine: 'Fermée', largeur_cabine: '5', longueur_cabine: '7' }).axes === 5, 'fermée 7 m : 5 points (1,50 m)');
  const fo = ctx.omCabineGrilleProtocole({ type_cabine: 'Fosse', longueur_cabine: '8' });
  assert(fo.axes === 1 && fo.points === 6, 'fosse 8 m : 1 × 6');
  ['Voiture', 'Camion', 'Fosse'].forEach(t => {
    const sc = ctx.omSchemaCabine({ type_cabine: t }), c = ctx.omContenu('cabine', { type_cabine: t }, 'cabines_peinture');
    assert(!/NaN|undefined/.test(sc.svg + sc.legende) && /INRS ED \d/.test(c.source), 'schéma et consignes : ' + t);
  });
  const f = ctx.getInstallationType('decapage').fields.find(x => x.key === 'debit_extrait');
  const h = ctx.omDecapageFumigeneHtml('decapage', f, { data: { longueur: '6', largeur: '4', hauteur: '3', debit_extrait: '7200' } });
  assert(/108 s à 144 s/.test(h), 'décapage 72 m³ à 7 200 m³/h : 108 à 144 s');
});

test('cabines voiture, camion, encombrant : mesure avec le véhicule ou l’encombrant, cabine vide selon le Rapso', ctx => {
  const calc = data => { const inst = { data }; ctx.applyCalculations('cabines_peinture', inst); return inst.data; };
  // Voiture, véhicules seulement : 10 points (2 × 5), pas de cabine vide dans l'avis
  const vo = calc({ type_cabine: 'Voiture', vehicules_subjectiles: 'Véhicules', avec_grid: [['0,5', '0,5', '0,5', '0,5', '0,5'], ['0,5', '0,5', '0,5', '0,5', '0,3']],
    avec_moy_reference: '/', avec_moy_reco: '0,4', avec_min_reference: '/', avec_min_reco: '0,3', debit_mesure: '20000', debit_reference: '/' });
  assert(vo.avec_nb_points === '10' && vo.avec_nb_lignes === '2' && vo.avec_nb_colonnes === '5', 'voiture : 10 points en 2 × 5');
  assert(vo.avec_v_moy === '0.48' && vo.avec_v_min === '0.3', 'voiture : moyenne et minimum des points (' + vo.avec_v_moy + ' / ' + vo.avec_v_min + ')');
  assert(vo.avec_moy_avis === 'Satisfaisant' && vo.avec_min_avis === 'Satisfaisant' && vo.v1_avis === '', 'voiture : avis du bloc avec, pas de cabine vide');
  assert(vo.conclusion === 'Satisfaisant', 'voiture : conclusion ' + vo.conclusion);
  assert(!ctx.evalShowIf(ctx.CDP_VIDE, vo) && ctx.evalShowIf(ctx.CDP_AVEC, vo), 'voiture véhicules : bloc vide masqué, bloc avec affiché');
  // Voiture avec subjectiles : la cabine vide compte (non mesurée → impossible de se prononcer)
  const vs = calc(Object.assign({}, vo, { vehicules_subjectiles: 'Subjectiles industriels divers' }));
  assert(ctx.evalShowIf(ctx.CDP_VIDE, vs) && vs.conclusion === 'Impossible de se prononcer', 'voiture subjectiles : cabine vide à mesurer');
  // Camion : 12, 14 ou 16 points selon la longueur
  assert(calc({ type_cabine: 'Camion', avec_classe_camion: '12 à 14 m' }).avec_nb_points === '16', 'camion 12 à 14 m : 16 points');
  assert(calc({ type_cabine: 'Camion' }).avec_nb_points === '', 'camion sans longueur : pas de grille');
  // Encombrant : 14 points et toujours la cabine vide ; anciennes cabines fermées inchangées
  assert(calc({ type_cabine: 'Encombrant' }).avec_nb_colonnes === '7', 'encombrant : 2 × 7');
  const fe = calc({ type_cabine: 'Fermée', v1_mesuree: '0,5', v1_reference: '/', v1_valeur_recommandee: '0,3', debit_mesure: '1', debit_reference: '/' });
  assert(fe.v1_avis === 'Satisfaisant' && fe.avec_moy_avis === '' && fe.conclusion === 'Satisfaisant', 'cabine fermée : comme avant');
});

test('mise à jour : aucune valeur saisie perdue au chargement et au recalcul (tous les types, démo complète)', ctx => {
  const env = JSON.parse(fs.readFileSync(path.join(APP, 'assets/demo/mission-demo-complete.json'), 'utf8'));
  const m = env.mission;
  // Fiche local spécifique telle qu'enregistrée avant la v2.5 (effectif, air neuf, sans volume)
  m.installations.local_specifique.push({ id: 9901, data: { reference_local: 'Local phyto (ancienne fiche)', mesures_realisees: 'Extraction et air neuf',
    type_local: 'Ateliers ou Locaux avec Travail Physique Léger', effectif: '2', debit_extraction_generale: '420', mode_air_neuf: 'Bouches / grilles mesurées',
    debit_air_neuf: '350', taux_recommande: '7', referentiel_taux: 'Demande du client', observation: 'Saisie en cours' } });
  const champsCalcules = t => new Set((ctx.CALC_RULES[t] || []).map(r => r.target).concat(ctx.getInstallationType(t).fields.filter(f => f.type === 'computed').map(f => f.key)));
  const avant = {};
  Object.keys(m.installations).forEach(t => (m.installations[t] || []).forEach(i => { avant[t + i.id] = JSON.parse(JSON.stringify(i.data)); }));
  ctx.normalizeMission(m);
  Object.keys(m.installations).forEach(t => (m.installations[t] || []).forEach(i => {
    if (ctx.CALC_RULES[t]) ctx.applyCalculations(t, i);
    const calc = champsCalcules(t), a = avant[t + i.id];
    if (!a) return;
    Object.keys(a).forEach(k => {
      if (calc.has(k)) return;
      assert(JSON.stringify(i.data[k]) === JSON.stringify(a[k]), t + ' « ' + (a.reference_local || a.reference_equipement || i.id) + ' » : ' + k + ' perdu ou modifié');
    });
  }));
});

test('local à pollution spécifique : le taux de renouvellement prime, les occupants ne le valident jamais', ctx => {
  const calc = data => { const inst = { data }; ctx.applyCalculations('local_specifique', inst); return inst.data; };
  const base = { mesures_realisees: 'Air neuf seul', mode_air_neuf: 'Soufflage mécanique (CTA, centrale)', debit_air_neuf: '300', volume: '60', taux_recommande: '7', referentiel_taux: 'Demande du client' };
  // 300 / 60 = 5 vol/h < 7 : non satisfaisant, même si le minimum par occupant est respecté
  const d1 = calc(Object.assign({ type_local: 'Bureaux', effectif: '2' }, base));
  assert(d1.taux_air_neuf === '5' && d1.avis_air_neuf === 'Satisfaisant' && d1.avis_taux === 'Non Satisfaisant' && d1.avis === 'Non Satisfaisant', 'occupants respectés, taux insuffisant : ' + d1.avis);
  // Sans effectif : pas de critère par occupant
  const d2 = calc(Object.assign({}, base, { debit_air_neuf: '480' }));
  assert(d2.avis_air_neuf === '' && d2.avis_taux === 'Satisfaisant' && d2.avis === 'Satisfaisant', 'sans effectif, taux de 8 vol/h atteint');
  // Extraction et soufflage : les deux taux sont vérifiés
  const d3 = calc({ mesures_realisees: 'Extraction et air neuf', debit_extraction_generale: '600', mode_air_neuf: 'Soufflage mécanique (CTA, centrale)', debit_air_neuf: '300', volume: '60', taux_recommande: '7', valeur_reference_extraction: '/' });
  assert(d3.taux_renouvellement === '10' && d3.avis_taux === 'Non Satisfaisant', 'extraction 10 vol/h mais soufflage 5 vol/h');
  // Entrées d'air naturelles : taux en air neuf non mesurable
  const d4 = calc(Object.assign({}, base, { mode_air_neuf: 'Entrées d’air naturelles (non mesurables)' }));
  assert(d4.avis_taux === 'Impossible de se prononcer', 'air neuf naturel : impossible de se prononcer');
  // Sans taux à atteindre : taux informatif
  const d5 = calc(Object.assign({}, base, { taux_recommande: '' }));
  assert(d5.taux_air_neuf === '5' && d5.avis_taux === '', 'sans taux à atteindre : informatif');
});

test('bureaux : commentaire réglementaire du Rapso (effectif maximal selon le volume ou le débit d’air neuf)', ctx => {
  const com = data => { const inst = { data }; ctx.applyCalculations('bureaux', inst); return inst.data; };
  const b = { type_local: 'Bureaux', effectif: '4', volume: '50' }; // 15 m³ et 25 m³/h par occupant
  eq(com(Object.assign({ type_ventilation: 'Nat avec ouvrants' }, b)).commentaire_rapso, 'Effectif : 3 personne (s) max', 'naturelle : effectif selon le volume');
  eq(com(Object.assign({ type_ventilation: 'Extraction', debit_total_mesure: '120' }, b)).commentaire_rapso, 'Effectif : 4 personne (s) max', 'débit suffisant : effectif selon le débit');
  eq(com(Object.assign({ type_ventilation: 'Extraction', debit_total_mesure: '120' }, b, { volume: '300' })).commentaire_rapso, 'Effectif : 20 personne (s) max', 'débit suffisant : le volume permet davantage');
  eq(com(Object.assign({ type_ventilation: 'Extraction', debit_total_mesure: '120' }, b, { volume: '' })).commentaire_rapso, 'Effectif : 4 personne (s) max', 'débit suffisant, volume non mesuré');
  eq(com(Object.assign({ type_ventilation: 'Extraction', debit_total_mesure: '60' }, b, { volume: '20' })).commentaire_rapso,
    'Le débit minimal d\'air neuf et le volume du local ne sont pas suffisants. Ce débit permet d\'accueillir 2 occupant(s).', 'débit et volume insuffisants : le plus grand des deux effectifs');
  eq(com(Object.assign({ type_ventilation: 'Extraction', debit_total_mesure: '60' }, b)).commentaire_rapso,
    'Le débit minimal d\'air neuf et le volume du local ne sont pas suffisants. Ce volume permet d\'accueillir 3 occupant(s).', 'débit et volume insuffisants');
  eq(com(Object.assign({ type_ventilation: 'Extraction', debit_total_mesure: '60' }, b, { effectif: '3' })).commentaire_rapso,
    'Le débit minimal d\'air neuf n\'est pas suffisant. Cependant le volume du local permet d\'accueillir 3 occupant(s).', 'le volume compense');
  eq(com(Object.assign({ type_ventilation: 'Extraction', debit_total_mesure: '60' }, b, { volume: '' })).commentaire_rapso,
    'Le débit minimal d\'air neuf n\'est pas suffisant. Il permet d\'accueillir 2 occupant(s)', 'volume non mesuré : effectif selon le débit');
  eq(com({ type_local: 'Local occupé occasionnellement', type_ventilation: 'Extraction' }).commentaire_rapso,
    'Le local étant occupé occasionnellement, il n\'existe pas de valeur minimale à respecter.', 'occupé occasionnellement');
  eq(com(Object.assign({ type_ventilation: 'Nat avec ouvrants', commentaire: 'Fenêtre condamnée.' }, b)).commentaire_rapport,
    'Effectif : 3 personne (s) max. Fenêtre condamnée.', 'rapport : commentaire de l’appli puis celui du technicien');
  eq(com(Object.assign({ type_ventilation: 'Extraction', debit_total_mesure: '120', commentaire: 'RAS.' }, b)).commentaire_rapport, 'Effectif : 4 personne (s) max. RAS.', 'rapport : effectif puis commentaire du technicien');
  // Phrases de l'appli recopiées par le technicien : une seule fois au rapport, avec le chiffre calculé
  const rapport = (extra, commentaire) => com(Object.assign({ type_ventilation: 'Extraction' }, b, extra, { commentaire })).commentaire_rapport;
  eq(rapport({ debit_total_mesure: '120' }, 'Effectif : 4 personne (s) max'), 'Effectif : 4 personne (s) max', 'même phrase');
  eq(rapport({ debit_total_mesure: '120' }, 'Effectif : 9 personne (s) max'), 'Effectif : 4 personne (s) max', 'ancien chiffre : la valeur calculée reste');
  eq(rapport({ debit_total_mesure: '60', volume: '20' }, 'Le débit minimal d\'air neuf et le volume du local ne sont pas suffisants. Ce volume permet d\'accueillir 1 occupant(s).'),
    'Le débit minimal d\'air neuf et le volume du local ne sont pas suffisants. Ce débit permet d\'accueillir 2 occupant(s).', 'ancienne phrase du Rapso');
  eq(rapport({ debit_total_mesure: '120' }, 'Effectif : 4 personne (s) max. Bouche encrassée.'), 'Effectif : 4 personne (s) max. Bouche encrassée.', 'le reste du commentaire est gardé');
  eq(com(Object.assign({ type_ventilation: 'Extraction', debit_total_mesure: '120', commentaire: 'Effectif : 9 personne (s) max' }, b)).commentaire, 'Effectif : 9 personne (s) max', 'la saisie du technicien n’est pas modifiée');
});

test('rapport PDF : cabines encombrant, voiture et camion (bloc avec le véhicule, cabine vide selon le cas)', async ctx => {
  const m = loadDemo(ctx);
  initPdfAssets(ctx);
  const base = m.installations.cabines_peinture[0];
  const cab = (data) => { const inst = JSON.parse(JSON.stringify(base)); inst.id = Math.random(); Object.assign(inst.data, data); ctx.applyCalculations('cabines_peinture', inst); return inst; };
  const pts = (l, c) => Array.from({ length: l }, (_, r) => Array.from({ length: c }, (_, i) => String((0.3 + 0.02 * (r * c + i)).toFixed(2)).replace('.', ',')));
  m.installations.cabines_peinture = [
    cab({ type_cabine: 'Encombrant', avec_grid: pts(2, 7), avec_moy_reference: '/', avec_moy_reco: '0,3', avec_min_reference: '/', avec_min_reco: '0,25', avec_recommandee_par: 'Norme 16985' }),
    cab({ type_cabine: 'Voiture', vehicules_subjectiles: 'Véhicules', avec_grid: pts(2, 5), avec_moy_reference: '/', avec_moy_reco: '0,4', avec_min_reference: '/', avec_min_reco: '0,3' }),
    cab({ type_cabine: 'Camion', vehicules_subjectiles: 'Subjectiles industriels divers', avec_classe_camion: '12 à 14 m', avec_grid: pts(4, 4) })
  ];
  const dd = ctx.pdfBuildRapportDocDefinition(m);
  eq(badStrings(dd.content), [], 'valeurs mal formées dans le rapport');
  const txt = JSON.stringify(dd.content);
  assert(/cabine avec l'objet encombrant/.test(txt) && /cabine avec une voiture/.test(txt) && /cabine avec le camion/.test(txt), 'titres des blocs avec');
  assert(/Points de mesure autour du véhicule \(16 points\)/.test(txt), 'points du camion');
  const buf = await pdfBuffer(ctx.pdfMake.createPdf(dd));
  fs.mkdirSync(path.join(APP, 'test-output'), { recursive: true });
  fs.writeFileSync(path.join(APP, 'test-output/cabines-vehicules.pdf'), buf);
});

test('import Rapso des cabines : valeur recommandée et norme dans les bons champs', ctx => {
  const h = ['CDP', 'Type de flux', 'Normes', 'Valeur de référence_1', 'Valeur recommandées par_1', 'Valeur recommandées par_2',
    'Valeur de référence_3', 'Valeur recommandées par_3', 'Valeur recommandées par_4'];
  const rows = [[], [], [], [], h, ['CDP Encombrant', 'Verticale', 'Norme 16985', '/', '0,3', '0,25', '/', '', ''],
    ['CDP Fermee', 'Verticale', 'Norme 16985', '', '', '', '/', '0,4', '0,3']];
  const [enc, fer] = ctx.rapsoSheetToInstallations('cabines_peinture', rows);
  assert(enc.avec_moy_reco === '0,3' && enc.avec_min_reco === '0,25' && enc.avec_recommandee_par === 'Norme 16985' && enc.avec_moy_reference === '/', 'cabine encombrante : bloc _1/_2 → mesure avec l’encombrant');
  assert(enc.v1_reference === '/' && !enc.v1_valeur_recommandee, 'cabine encombrante : bloc vide _3/_4 non rempli');
  assert(fer.v1_valeur_recommandee === '0,4' && fer.v2_valeur_recommandee === '0,3' && fer.v1_reference === '/', 'cabine fermée : bloc _3/_4');
  // Reprise d'une cabine voisine : chaque champ listé existe dans le schéma
  ['cabines_peinture', 'decapage', 'fluide_coupe', 'poste_solvant', 'local_specifique', 'recyclage'].forEach(t => ctx.REPRISE_VOISINE[t].forEach(k =>
    assert(ctx.getInstallationType(t).fields.some(f => f.key === k), 'reprise : champ ' + t + '.' + k)));
});

test('machines à bois : observation du Rapso, type « / », Validé par (Kingersheim)', ctx => {
  const base = { vitesse_mode: 'Saisie directe', forme_conduit: 'Circulaire', debit_reference: '/', vitesse_reference: '/' };
  const scie = calc(ctx, 'menuiserie_bis', Object.assign({}, base, { type_machine: 'Scie à panneau verticale', diametre_cote1: '15', vitesse_directe: '8.3' }));
  eq(scie.conclusion_avis, 'Non Satisfaisant', 'scie : non satisfaisant');
  assert(/^Vitesse de transport faible\nDébit minimum recommandé par l'INRS \(ED750\) : 1500 m3\/h\nDébit mesuré : \d+(,\d+)? m3\/h$/.test(scie.observation_rapport), 'observation du Rapso : ' + scie.observation_rapport);
  const asp = calc(ctx, 'menuiserie_bis', Object.assign({}, base, { type_machine: '/', diametre_cote1: '4', vitesse_directe: '30', observation: 'Aspirateur mobile' }));
  eq(asp.conclusion_avis, 'Impossible de se prononcer', 'type « / » : impossible, comme le Rapso');
  eq(asp.observation_rapport, 'Vitesse de transport correct / Impossible de se prononcer en l’absence de valeur de référence\nAspirateur mobile', 'observation + texte du technicien');
  const type = ctx.getInstallationType('menuiserie_bis');
  eq(ctx.installationStatus(type, { data: asp }).state, 'done', 'type « / » mesuré : terminé, pas « en cours »');
  eq(ctx.installationStatus(type, { data: calc(ctx, 'menuiserie_bis', Object.assign({}, base, { type_machine: '/' })) }).state, 'inprogress', 'sans mesure : en cours');
  eq(ctx.SYNTHESE_CONFIG.menuiserie_bis.commentaire, 'observation_rapport', 'commentaire dans le tableau de synthèse');
  const m = loadDemo(ctx);
  m.donneesInternes.validePar = 'Relecteur Saisi';
  initPdfAssets(ctx);
  assert(JSON.stringify(ctx.pdfBuildRapportDocDefinition(m).content.slice(0, 20)).includes('Relecteur Saisi'), 'Validé par sur la page de garde');
});

test('calculs : non-régression face au Rapso', () => {
  const rows = path.join(APP, 'outils/non-regression-rapso/rows');
  if (!fs.existsSync(rows) || !fs.readdirSync(rows).length) return 'ignoré (lancer d’abord outils/non-regression-rapso/dump.js)';
  const out = cp.execFileSync(process.execPath, [path.join(APP, 'outils/non-regression-rapso/compare.js')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const ko = (out.match(/^✗/gm) || []).length, ok = (out.match(/^✓/gm) || []).length;
  assert(ok > 0, 'aucune comparaison effectuée');
  assert(ko <= ECARTS_RAPSO_CONNUS, ko + ' rubriques en écart (connues : ' + ECARTS_RAPSO_CONNUS + ') — détail : node outils/non-regression-rapso/compare.js');
  return ok + ' rubriques identiques, ' + ko + ' écarts connus';
});

// ————————————————————————————————————————————

test('Rapso V31 : photo de la CTA au rapport, vitesses 90/140 cm des sorbonnes sur « Oui », intitulés', async ctx => {
  const cta = ctx.getInstallationType('cta');
  assert(cta.fields.some(f => f.key === 'photo' && f.type === 'photo'), 'champ photo de la CTA');
  assert(ctx.WIZARD_STEPS.cta[0].fields.includes('photo'), 'photo dans l’identification de la CTA');
  const sorb = ctx.getInstallationType('sorbonnes').fields;
  ['v90_mesuree', 'v140_mesuree'].forEach(k => eq(sorb.find(f => f.key === k).showIf, { key: 'perturbations', equals: 'Oui' }, k));
  const m = loadDemo(ctx);
  initPdfAssets(ctx);
  m.installations.cta[0].data.photo = dataUrl(ctx.CTA_SCHEMA_PATH);
  const dd = ctx.pdfBuildRapportDocDefinition(m);
  eq(badStrings(dd.content), [], 'valeurs mal formées dans le rapport');
  const txt = JSON.stringify(dd.content);
  eq((txt.match(/Photo de la centrale de traitement d'air contrôlée/g) || []).length, 2, 'bloc photo sur chaque CTA (avec ou sans photo)');
  ['Photo de la sorbonne', 'Ref. de la sorbonne :', 'Photo de la hotte', 'BRAS ORIENTABLE ARTICULE (BOA)', 'Photo de l’extracteur contrôlé', 'Vitesse moyenne (m/s)']
    .forEach(s => assert(txt.includes(JSON.stringify(s).slice(1, -1)), 'intitulé V31 : ' + s));
  assert(!/moyenne\(m\/s\)/.test(txt), 'plus de « Vitesse moyenne(m/s) » collé');
  assert(!/Centrales de Traitement d/.test(txt), 'plus de page de méthodologie CTA (retirée par la V31)');
  assert(txt.includes('Méthodologie de vérification des sorbonnes'), 'les autres pages de méthodologie restent');
  const buf = await pdfBuffer(ctx.pdfMake.createPdf(dd));
  fs.mkdirSync(path.join(APP, 'test-output'), { recursive: true });
  fs.writeFileSync(path.join(APP, 'test-output/rapso-v31-cta-photo.pdf'), buf);
});

// Vérifiés le 2026-12-10 contre le Rapso V31 (outils/non-regression-rapso/import-5-types.js et oracle-vba.js)
test('Rapso : import des torches, TTS, locaux fumeurs, menuiserie en réseau et ERP', ctx => {
  return require(path.join(APP, 'outils/non-regression-rapso/import-5-types.js')).verifier(ctx);
});

test('TTS : vitesse et a, b, n tirés des tables du Rapso, minimum sans /10 en aspiration latérale, avis par mesure', ctx => {
  const calc = d => { const inst = { data: d }; ctx.applyCalculations('tts', inst); return inst.data; };
  const base = { aspiration_type: 'Aspiration latérale sur cuve ouverte', procede_niveau_vitesse: 'V2', type_ventilation: 'Extraction unilatérale',
    type_cuve: 'Cuve avec dosseret ou appuyée contre un mur', forme_cuve: 'Rectangulaire', longueur_l: '1,6', largeur_l: '0,8' };
  let d = calc(Object.assign({}, base));
  eq([d.coef_a, d.coef_b, d.coef_n, d.vitesse].map(Number), [1.8, 0.2, 1, 0.5], 'latérale V2 avec dosseret');
  eq(Number(d.debit_min_inrs), Number(d.debit_calcule), 'latérale : minimum = Qr, sans division par 10');
  eq([d.debit_qr10, d.debit_so], ['', ''], 'latérale : ni Qr/10 ni So × V');
  d = calc(Object.assign({}, base, { type_ventilation: 'Extraction bilatérale', type_cuve: 'Cuve sans dosseret non appuyée contre un mur', procede_niveau_vitesse: 'V4' }));
  eq([d.coef_a, d.coef_b, d.coef_n, d.vitesse].map(Number), [2.3, 0.15, 2, 0.25], 'latérale V4 bilatérale sans dosseret');
  d = calc(Object.assign({}, base, { aspiration_type: 'Aspiration sous couvercle', procede_niveau_vitesse: 'V1', surface_ouvertures: '0,2', debit_calcule: '1000' }));
  eq(Number(d.vitesse), 1.3, 'sous couvercle V1');
  eq(Number(d.debit_min_inrs), Math.round(Math.max(0.2 * 1.3 * 3600, Number(d.debit_calcule) / 10) * 100) / 100, 'sous couvercle : max(So × V × 3600, Qr/10)');
  eq(calc(Object.assign({}, base, { procede_niveau_vitesse: 'Pas de ventilation obligatoire' })).vitesse, '/', 'pas de ventilation obligatoire');
  // Avis : la référence prime sur le minimum ; une seule mesure → son avis ; les deux → le moins bon
  const min = Number(calc(Object.assign({}, base)).debit_min_inrs);
  eq(calc(Object.assign({}, base, { mesure_mode: ['Mesure dans le conduit'], debit_mesure: String(Math.round(min * 0.9)), debit_reference: '/' })).avis, 'Non Satisfaisant', 'sous le minimum');
  eq(calc(Object.assign({}, base, { mesure_mode: ['Mesure dans le conduit'], debit_mesure: String(Math.round(min * 0.9)), debit_reference: String(Math.round(min)) })).avis, 'Satisfaisant', 'référence × 80 % atteinte');
  eq(calc(Object.assign({}, base, { mesure_mode: ['Mesure dans le conduit', 'Mesure dans les ouvertures'], debit_mesure: String(Math.round(min * 2)),
    nb_fentes: '1', longueur_fente: '1', largeur_fente: '0,01', vitesse_fentes: '1' })).avis, 'Non Satisfaisant', 'deux mesures : la moins bonne');
  // Procédé choisi dans la liste du Rapso (179 lignes) : textes et niveau V remplis ; une fiche importée est rattachée à sa ligne
  eq(ctx.TTS_PROCEDES.length, 179, 'liste des procédés');
  const wood = ctx.TTS_PROCEDES.filter(p => p[1] === 'Nickelage bain de Wood').map(p => p[4]);
  eq(wood, ['V4', 'V2'], 'ligne 83 du Rapso réparée (bain de Wood, bains classiques)');
  const p = ctx.TTS_PROCEDES.find(x => x[0] === 'Dégraissage chimique' && x[4] === 'V3');
  d = calc(Object.assign({}, base, { procede_choix: ctx.ttsProcedeLibelle(p) }));
  eq([d.procede_famille, d.procede_type, d.procede_conditions, d.procede_niveau_vitesse, Number(d.vitesse)], [p[0], p[1], p[3], 'V3', 0.38], 'procédé choisi');
  d = calc(Object.assign({}, base, { procede_famille: p[0], procede_type: p[1], procede_constituants: p[2], procede_conditions: p[3], procede_niveau_vitesse: p[4] }));
  eq(d.procede_choix, ctx.ttsProcedeLibelle(p), 'fiche importée rattachée à sa ligne');
  d = calc(Object.assign({}, base, { procede_choix: ctx.TTS_PROCEDE_AUTRE, procede_famille: 'Anodisation maison', procede_niveau_vitesse: 'V1' }));
  eq([d.procede_famille, Number(d.vitesse)], ['Anodisation maison', 0.75], 'autre procédé : saisie libre');
  // Ancienne fiche sans les choix du Rapso : les valeurs tapées restent
  d = calc({ aspiration_type: 'Aspiration latérale sur cuve ouverte', procede_niveau_vitesse: 'Moyen', coef_a: '0,5', vitesse: '8' });
  eq([d.coef_a, d.vitesse], ['0,5', '8'], 'ancienne fiche');
});

test('calculs : banc des formules VBA du Rapso (torches, menuiserie en réseau, locaux fumeurs)', () => {
  const out = require('child_process').execFileSync(process.execPath, [path.join(APP, 'outils/non-regression-rapso/oracle-vba.js')], { encoding: 'utf8' });
  const ko = out.split('\n').filter(l => /^✗ /.test(l));
  // Seul écart voulu : taille du fumoir, le Rapso exige 35 m² ET 20 %, l'appli 35 m² OU 20 % (R3512-4, à trancher)
  const inattendus = ko.filter(l => l.indexOf('taille du local') === -1);
  assert(!inattendus.length, inattendus.join(' | '));
  return (out.match(/Total : .*/) || [''])[0];
});

test('où et comment mesurer : menu ⋯ de la fiche et recueil du guide, plus rien dans les parties', ctx => {
  const m = loadDemo(ctx);
  let types = 0;
  ctx.INSTALLATION_TYPES.forEach(t => {
    const steps = ctx.WIZARD_STEPS[t.id];
    (m.installations[t.id] || []).slice(0, 1).forEach(inst => {
      (steps || []).forEach((st, i) => assert(ctx.ouMesurerHtml(t.id, steps, i, inst).indexOf('om-btn') === -1, t.id + ' : bouton resté dans la partie ' + st.title));
    });
    const tous = ctx.omFichesInstallation(t.id, { data: {} }, true);
    tous.forEach(o => {
      const sch = ctx.OM_SCHEMAS[o.k]({}, t.id, o.pre), fiche = ctx.omContenu(o.k, {}, t.id);
      assert(/<svg/.test(sch.svg) && fiche.titre && fiche.source, t.id + ' : schéma ' + o.k + ' vide');
    });
    if (tous.length) types++;
  });
  assert(types >= 22, 'types avec schéma : ' + types);
  const cta = ctx.omFichesInstallation('cta', { data: {} }, true).map(ctx.omLibelle);
  assert(cta.length >= 2 && new Set(cta).size === cta.length, 'CTA : un schéma par réseau, libellés distincts ' + cta.join(' | '));
  assert((ctx.omRecueilHtml().match(/om-recueil-type/g) || []).length === types, 'recueil : une ligne par type');
  return types + ' types';
});

test('où et comment mesurer : recyclage, conduit des TTS, dépression du local fumeurs, captage des gaz d’échappement', ctx => {
  const ks = type => ctx.omFichesInstallation(type, { data: {} }, true).map(o => o.k);
  assert(ks('recyclage').includes('recyclage'), 'recyclage : ' + ks('recyclage'));
  assert(ks('tts').includes('conduit') && ks('tts').includes('cuve'), 'TTS : conduit et fentes ' + ks('tts'));
  assert(ks('locaux_fumeurs').includes('fumoir') && ks('locaux_fumeurs').includes('bouche'), 'fumeurs : ' + ks('locaux_fumeurs'));
  assert(ks('gaz_echappement').includes('embout') && ks('gaz_echappement').includes('conduit'), 'gaz : ' + ks('gaz_echappement'));
  ['recyclage', 'fumoir', 'embout'].forEach(k => {
    const f = ctx.omContenu(k, {}, '');
    assert(f.consignes.length >= 3 && f.source, k + ' : fiche sans source');
  });
  assert(/R3512-4/.test(ctx.OM_FICHES.fumoir.source) && /sans source extérieure/.test(ctx.OM_FICHES.fumoir.source), 'fumoir : source et part non sourcée');
  assert(/ED 6246/.test(ctx.OM_FICHES.embout.source), 'embout : ED 6246');
  // Données saisies reprises dans la légende
  const fum = ctx.omSchemaFumoir({ volume: '30' });
  assert(/300 m³\/h/.test(fum.legende), 'fumoir : 10 vol/h sur 30 m³ ' + fum.legende);
  const emb = ctx.omSchemaEmbout({ type_captage: 'Captage récepteur (non fixé à l’échappement)', debit_min_calcule: '392.04' });
  assert(/392 m³\/h/.test(emb.legende) && /choisi/.test(emb.legende), 'embout : ' + emb.legende);
  const rec = ctx.omSchemaRecyclage({ point_mesure_gaine: 'Dans la gaine de recyclage' });
  assert(/① choisi/.test(rec.legende), 'recyclage : ' + rec.legende);
  // Le calcul de l'appli est bien la formule de l'ED 6246 (3 L à 3 000 tr/min ≈ 400 m³/h)
  const d = { cylindree: '3', regime_moteur: '3000' };
  ctx.applyCalculations('gaz_echappement', { data: d });
  assert(Math.abs(Number(String(d.debit_min_calcule).replace(',', '.')) - 392.04) < 0.01, 'ED 6246 : ' + d.debit_min_calcule);
  return 'ok';
});

test('mission jouée en entier : filtre absent, CTA sans référence, cases de même nom, rechargement', ctx => {
  const t = ctx.getInstallationType('cta');
  const base = { afficher_filtration: 'Oui', mesure_debit: 'Dans le conduit', neuf_forme: 'Circulaire', neuf_diametre_cote1: '75', neuf_vitesse: '4,2',
    filt_pre_type: 'Poche', filt_pre_nombre_dimensions: '9', filt_pre_classe: 'Filtre Moyen - M5', filt_pre_etat: 'Bon Etat', filt_pre_perte_charge: '450' };
  const manque = d => ctx.verifMissingFields(t, { data: d }).map(x => x.key);
  // Étage de filtre absent : plus réclamé dès qu'un autre étage est commencé ; tous réclamés tant que rien n'est saisi
  const m1 = manque(Object.assign({}, base));
  assert(!m1.some(k => /^filt_(filtre|absolu)_/.test(k)) && !m1.some(k => /^filt_pre_/.test(k)), 'étages vides réclamés : ' + m1.filter(k => /^filt/.test(k)));
  assert(manque({ afficher_filtration: 'Oui' }).includes('filt_absolu_type'), 'aucun étage saisi : les cases restent à remplir');
  const m2 = manque(Object.assign({}, base, { filt_filtre_type: 'Poche' }));
  assert(m2.includes('filt_filtre_classe') && !m2.includes('filt_absolu_classe'), 'étage commencé : à finir ' + m2.filter(k => /^filt/.test(k)));
  // Débit de référence : facultatif quand l'avis est « Impossible de se prononcer »
  assert(manque(Object.assign({}, base)).includes('neuf_reference'), 'sans avis : référence réclamée');
  assert(!manque(Object.assign({}, base, { avis: 'Impossible de se prononcer' })).includes('neuf_reference'), 'IDSP : référence encore réclamée');
  // Cases de même nom : le sous-titre de la rubrique les distingue
  const refs = ctx.verifMissingFields(t, { data: Object.assign({}, base, { souf_forme: 'Circulaire' }) }).filter(x => /_reference$/.test(x.key));
  assert(refs.length === 2 && refs[0].rubrique !== refs[1].rubrique && /neuf/.test(refs[0].rubrique), 'rubriques : ' + JSON.stringify(refs));
  // CTA « Impossible de se prononcer » avec un débit mesuré : terminée, pas « En cours »
  const d = Object.assign({}, base, { avis: 'Impossible de se prononcer' });
  ctx.applyCalculations('cta', { data: d });
  eq(ctx.installationStatus(t, { data: d }).state, 'done', 'CTA IDSP mesurée');
  eq(ctx.installationStatus(t, { data: { avis: 'Impossible de se prononcer', batiment: 'A' } }).state, 'inprogress', 'CTA IDSP sans mesure');
  // Rechargement avec une case active : la nouvelle page relit les données au lieu de se bloquer
  ctx.state._saisiIci = false; ctx.state._staleTab = false;
  ctx.ecouteStockage({ key: ctx.MISSIONS_STORAGE_KEY, newValue: '[]' });
  assert(!ctx.state._staleTab, 'page rechargée bloquée');
  ctx.persistMissions();
  ctx.ecouteStockage({ key: ctx.MISSIONS_STORAGE_KEY, newValue: '[]' });
  assert(ctx.state._staleTab, 'deux onglets en saisie : blocage attendu');
  return 'ok';
});

test('contrôle annuel (arrêté 1987, R4222-4/8/13/21) : alarme des captages, pressions statiques, filtres, humidificateur, dossier de maintenance, ouvrants, recyclage CTA, avis médecin/CSE', ctx => {
  const champ = (t, k) => ctx.getInstallationType(t).fields.find(f => f.key === k);
  const etapes = t => (ctx.WIZARD_STEPS[t] || []).flatMap(s => s.fields);
  // A1 : sur chaque captage, dans une étape, facultatif
  ctx.CA_TYPES_CAPTAGE.forEach(t => { const f = champ(t, 'alarme_defaillance'); assert(f && f.optional, t); assert(etapes(t).includes('alarme_defaillance'), t + ' étape'); });
  assert(!champ('sorbonnes', 'alarme_defaillance'), 'sorbonnes : alarmes déjà prévues');
  // A2 : écart calculé, valeurs absolues, rien sur fiche vierge
  const inst = { data: { mode_fonctionnement: '', mesure_debit: 'Tube de Pitot', neuf_pression_statique: '-180', neuf_pression_statique_reference: '-160' } };
  ctx.applyCalculations('cta', inst);
  eq(inst.data.neuf_pression_statique_ecart, '+13 %', 'écart');
  const vierge = { data: {} }; ctx.applyCalculations('cta', vierge);
  eq(vierge.data.neuf_pression_statique_ecart, undefined, 'fiche vierge');
  inst.data.neuf_pression_statique_reference = '/'; ctx.applyCalculations('cta', inst);
  eq(inst.data.neuf_pression_statique_ecart, '', 'référence « / »');
  // A3 : perte de charge maximale
  eq(ctx.caPdcConstat('260', '250'), 'Perte de charge maximale admise dépassée (104 %) : filtre à remplacer', 'dépassée');
  eq(ctx.caPdcConstat('125', '250'), '50 % de la perte de charge maximale admise', 'atteinte');
  assert(etapes('cta').includes('filtres_rechange') && etapes('cta').includes('humidificateur'), 'A3/A4 dans les étapes');
  // rapport 4.7
  const m = { id: 7703, clientSite: 'CA', typesSelectionnes: ['cta', 'bras_aspiration'], installations: {
    cta: [{ id: 'c1', data: { reference_equipement: 'CTA 1', afficher_filtration: 'Oui', filt_pre_perte_charge: '260', filt_pre_perte_charge_max: '250', filtres_rechange: 'Absents', humidificateur: 'A nettoyer', neuf_pression_statique: '-180', neuf_pression_statique_reference: '-160' } }],
    bras_aspiration: [{ id: 'b1', data: { reference_equipement: 'BRAS 1', alarme_defaillance: 'Absent' } }] } };
  ctx.normalizeMission(m);
  const pdf = JSON.stringify(ctx.pdfBuildControleAnnuel(m, '4.7'));
  ['4.7 CONTRÔLE ANNUEL', 'Filtres de rechange', 'Absents', 'Humidificateur', 'écart +13 %', 'filtre à remplacer', 'R4222-13'].forEach(x => assert(pdf.includes(x), 'rapport : ' + x));
  // visite suivante : références reprises, mesures non
  const suite = ctx.createMissionFromPreviousSite(m).installations.cta[0].data;
  eq(suite.neuf_pression_statique_reference, '-160', 'référence reprise'); eq(suite.filt_pre_perte_charge_max, '250', 'maximale reprise');
  eq(suite.neuf_pression_statique, undefined, 'mesure non reprise'); eq(suite.humidificateur, undefined, 'constat non repris');
  // A5 : dossier de maintenance, ajouté aux missions existantes, une seule fois
  const notice = m.documentsTransmis.notice;
  eq(notice.filter(n => /dossier de maintenance/i.test(n.label)).length, 1, 'ligne ajoutée');
  ctx.normalizeMission(m); eq(m.documentsTransmis.notice.filter(n => /dossier de maintenance/i.test(n.label)).length, 1, 'pas de doublon');
  const ancienne = { id: 7704, installations: {}, documentsTransmis: { documents: [], notice: [{ label: 'Consigne d’utilisation', presence: 'Présence', commentaire: '' }], observations: '' } };
  ctx.normalizeMission(ancienne); eq(ancienne.documentsTransmis.notice.length, 3, 'mission existante complétée (maintenance + médecin/CSE)');
  eq(m.documentsTransmis.notice.filter(n => /médecin du travail/i.test(n.label)).length, 1, 'B9 ligne médecin/CSE');
  // B7 et B8 : visibles seulement dans leur cas, repris au rapport
  const vis = (t, k, d) => ctx.evalShowIf(ctx.getInstallationType(t).fields.find(f => f.key === k).showIf, d);
  assert(vis('bureaux', 'commande_ouvrants', { type_ventilation: 'Nat avec ouvrants' }) && !vis('bureaux', 'commande_ouvrants', { type_ventilation: 'Extraction' }), 'B7 visibilité');
  assert(vis('cta', 'recyclage_filtration', { mode_fonctionnement: 'AIR NEUF / AIR RECYCLE' }) && !vis('cta', 'recyclage_filtration', { mode_fonctionnement: 'AIR NEUF UNIQUEMENT' }), 'B8 visibilité');
  const m2 = { id: 7705, typesSelectionnes: ['bureaux', 'cta'], installations: { bureaux: [{ id: 'o1', data: { reference_local: 'Bureau 1', type_ventilation: 'Nat avec ouvrants', commande_ouvrants: 'Non' } }],
    cta: [{ id: 'c2', data: { reference_equipement: 'CTA 2', mode_fonctionnement: 'AIR NEUF / AIR RECYCLE', recyclage_filtration: 'Non filtré' } }] } };
  ctx.normalizeMission(m2);
  const pdf2 = JSON.stringify(ctx.pdfBuildControleAnnuel(m2, '4.7'));
  ['Commande des ouvrants accessible (R4222-4)', 'Air recyclé (R4222-8)', 'Non filtré'].forEach(x => assert(pdf2.includes(x), 'rapport : ' + x));
  return 'ok';
});

test('subjectivité : critère calculé de la CTA et motif, définitions des choix, cas tranchés dans la fiche', ctx => {
  const crit = d => ctx.ctaCritere(Object.assign({ rep_active: 'Non' }, d));
  eq(crit({}), null, 'rien de mesuré');
  eq(crit({ neuf_debit: '900', neuf_reference: '1000', souf_debit: '850', souf_reference: '1000' }).avis, 'Satisfaisant', '90 % et 85 %');
  eq(crit({ neuf_debit: '790', neuf_reference: '1000', souf_debit: '950', souf_reference: '1000' }).avis, 'Non Satisfaisant', 'un réseau sous 80 %');
  eq(crit({ neuf_debit: '900', neuf_reference: '/' }).avis, 'Impossible de se prononcer', 'sans référence');
  eq(crit({ neuf_debit: '900', neuf_reference: '1000', rep_debit: '100', rep_reference: '1000' }).avis, 'Satisfaisant', 'repris non mesuré : ignoré');
  eq(ctx.ctaCritereTexte(crit({ neuf_debit: '900', neuf_reference: '1000', souf_debit: '500', souf_reference: '/' })), 'Satisfaisant (air neuf 90 % de la référence ; air soufflé sans référence)', 'texte');
  // écart et motif sur une vraie fiche (débits calculés depuis la vitesse)
  const d = { mesure_debit: 'Dans le conduit', rep_active: 'Non', neuf_forme: 'Circulaire', neuf_diametre_cote1: '50', neuf_vitesse: '4', neuf_reference: '3000', avis: 'Satisfaisant' };
  const inst = { data: d }; ctx.applyCalculations('cta', inst);
  d.neuf_reference = '5000'; ctx.applyCalculations('cta', inst);
  assert(d.avis_critere.startsWith('Non Satisfaisant'), 'critère NS : ' + d.avis_critere);
  eq(d._avis_ecart, 'Oui', 'écart signalé');
  const motif = ctx.getInstallationType('cta').fields.find(f => f.key === 'avis_motif');
  assert(ctx.evalShowIf(motif.showIf, d) && !motif.optional, 'motif demandé');
  const anomalies = ctx.installationAnomalies(ctx.getInstallationType('cta'), inst, {});
  assert(anomalies.some(a => /motif à donner/.test(a.message)), 'signalé dans Vérifier');
  d.avis_motif = 'Mesure faite filtres colmatés, débit nominal confirmé par la GTB';
  assert(ctx.sjMotifRapport(d).startsWith('Avis retenu différent du critère calculé (Non Satisfaisant'), 'cité au rapport');
  d.avis = 'Non Satisfaisant'; ctx.applyCalculations('cta', inst);
  eq(d._avis_ecart, '', 'plus d’écart'); eq(ctx.sjMotifRapport(d), '', 'motif plus cité');
  // fiche vierge : rien d'écrit
  // sans aucune référence : critère « Impossible de se prononcer », pas de motif demandé (décision du 2026-12-11)
  d.neuf_reference = '/'; d.avis = 'Satisfaisant'; ctx.applyCalculations('cta', inst);
  assert(d.avis_critere.startsWith('Impossible de se prononcer'), 'critère IDSP'); eq(d._avis_ecart, '', 'pas de motif sans référence');
  const v = { data: {} }; ctx.applyCalculations('cta', v); eq(v.data.avis_critere, undefined, 'vierge'); eq(v.data._avis_ecart, undefined, 'vierge écart');
  // définitions : chaque option définie existe dans le champ
  ctx.INSTALLATION_TYPES.forEach(t => t.fields.forEach(f => {
    const defs = ctx.sjDefinitions(t.id, f.key); if (!defs || !f.options || !f.options.some(o => defs[o])) return;
    const h = ctx.sjDefinitionsHtml(t.id, f, { data: {} });
    assert(h.includes('à valider par la DT'), t.id + '.' + f.key + ' : statut');
  }));
  assert(ctx.sjDefinitionsHtml('bras_aspiration', ctx.getInstallationType('bras_aspiration').fields.find(f => f.key === 'test_fumigene'), { data: { test_fumigene: 'Moyen' } }).includes('aide-choix-actif'), 'choix fait en évidence');
  // cas tranchés : toutes les fiches citées existent et s'affichent sous la question
  Object.values(ctx.SJ_FAQ_CHAMPS).flat().forEach(id => assert(ctx.FAQ_CAS.some(c => c.id === id), 'fiche FAQ ' + id));
  const champ = ctx.getInstallationType('bras_aspiration').fields.find(f => f.key === 'alarme_defaillance');
  assert(ctx.gwRenderField('bras_aspiration', champ, { data: {} }).includes('Cas tranché'), 'cas tranché sous la question');
  return 'ok';
});

test('mesures complémentaires : avis selon la nature de la valeur, source, rapport, reprise sans la mesure', ctx => {
  eq(ctx.mlAvis({ valeur: '85', ref: '100', nature: 'ref' }), 'Satisfaisant', 'référence : 80 %');
  eq(ctx.mlAvis({ valeur: '79', ref: '100', nature: 'ref' }), 'Non Satisfaisant', 'référence : < 80 %');
  eq(ctx.mlAvis({ valeur: '4', ref: '5', nature: 'reco' }), 'Non Satisfaisant', 'recommandée : à atteindre');
  eq(ctx.mlAvis({ valeur: '5', ref: '5', nature: 'reco' }), 'Satisfaisant', 'recommandée atteinte');
  eq(ctx.mlAvis({ valeur: '1200', ref: '1000', nature: 'max' }), 'Non Satisfaisant', 'maximum dépassé');
  eq(ctx.mlAvis({ valeur: '800', ref: '1000', nature: 'max' }), 'Satisfaisant', 'maximum respecté');
  eq(ctx.mlAvis({ valeur: '12', ref: '/' }), 'Sans Objet - Absence de Val. de Réf.', 'pour information');
  eq(ctx.mlAvis({ valeur: '', ref: '10' }), 'Impossible de se prononcer', 'non mesurée');
  const m = { id: 7702, clientSite: 'ML', typesSelectionnes: ['sanitaires'], installations: { sanitaires: [{ id: 's1', data: { reference_local: 'WC 1', debit_mesure: '90' } }] } };
  ctx.normalizeMission(m);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.currentTypeId = 'sanitaires'; ctx.state.currentInstIndex = 0; ctx.state.view = 'home';
  const inst = m.installations.sanitaires[0];
  assert(/Ajouter une mesure/.test(ctx.mlCarteHtml('sanitaires', inst)), 'bouton');
  ctx.mlAjouter('sanitaires');
  ['libelle:Dépression du local', 'unite:Pa', 'valeur:3', 'ref:5', 'nature:reco'].forEach(p => { const [k, v] = p.split(':'); ctx.mlMaj('sanitaires', 0, k, v); });
  let h = ctx.mlCarteHtml('sanitaires', inst);
  assert(/Indiquez d’où vient cette valeur/.test(h), 'source demandée');
  ctx.mlMaj('sanitaires', 0, 'source', 'Guide INRS ED 999');
  h = ctx.mlCarteHtml('sanitaires', inst);
  assert(!/Indiquez d’où vient/.test(h) && /Non Satisfaisant/.test(h), 'avis affiché');
  const pdf = JSON.stringify(ctx.pdfBuildMesuresLibres(m, '4.6'));
  assert(/4.6 MESURES COMPLÉMENTAIRES/.test(pdf) && /Dépression du local/.test(pdf) && /Guide INRS ED 999/.test(pdf) && /3 Pa/.test(pdf), 'rapport');
  // visite suivante : la mesure reste prévue, valeur vide, ancienne valeur rappelée
  const suite = ctx.createMissionFromPreviousSite(m), y = suite.installations.sanitaires[0].data._mesuresLibres[0];
  eq(y.valeur, '', 'mesure vide'); eq(y.n1, '3', 'N-1 rappelée'); eq(y.source, 'Guide INRS ED 999', 'source reprise'); eq(y.ref, '5', 'référence reprise');
  // duplication : prévue, sans valeur ni N-1
  ctx.duplicateInstallation('sanitaires', 0);
  const d = m.installations.sanitaires[1].data._mesuresLibres[0];
  eq(d.valeur, '', 'copie sans mesure'); eq(d.n1, undefined, 'copie sans N-1');
  // retrait annulable
  ctx.state.currentInstIndex = 0;
  ctx.mlSupprimer('sanitaires', 0); eq(inst.data._mesuresLibres, undefined, 'retirée'); ctx.performUndo(); eq(inst.data._mesuresLibres.length, 1, 'annulé');
  ctx.state.missions = []; ctx.state.currentMissionId = null;
  return 'ok';
});

test('groupes de débit : somme du réseau, centrale à côté, avis seulement avec une référence', ctx => {
  const m = { id: 7701, clientSite: 'G', typesSelectionnes: ['cta', 'bureaux', 'sanitaires'], installations: {
    cta: [{ id: 'c1', data: { reference_equipement: 'CTA 1', souf_debit: '1900', neuf_debit: '1000' } }],
    bureaux: [{ id: 'b1', data: { reference_local: 'Bureau 1', type_ventilation: 'Double flux', debit_soufflage: '600', debit_extraction: '500' } },
              { id: 'b2', data: { reference_local: 'Bureau 2', type_ventilation: 'Soufflage', debit_total_mesure: '400' } }],
    sanitaires: [{ id: 's1', data: { reference_local: 'WC 1', debit_mesure: '90' } }] } };
  ctx.normalizeMission(m);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  ctx.groupeAjouter('c1');
  const g = m.groupes[0];
  eq(g.nom, 'CTA 1', 'nommé d’après la CTA');
  ctx.state.view = 'home';
  ctx.groupeCocher(0, 'b1', true); ctx.groupeCocher(0, 'b2', true);
  let r = ctx.groupeCalcul(m, g);
  eq(r.bouches.souffle, 1000, 'soufflage des bouches'); eq(r.centrales.souffle, 1900, 'soufflage CTA');
  eq(r.bouches.extrait, 500, 'extraction des bouches');
  eq(r.avis, 'Impossible de se prononcer', 'sans référence'); eq(r.motif, 'pas de débit global de référence', 'motif');
  assert(ctx.groupeLignes(r).some(l => /centrale/.test(l[0]) && /\+90 %/.test(l[1])), 'écart CTA / bouches');
  // référence de soufflage : 1000 mesurés pour 1200 → 83 % ≥ 80 % → Satisfaisant
  ctx.groupeMaj(0, 'ref', '1200'); ctx.groupeMaj(0, 'grandeur', 'souffle');
  r = ctx.groupeCalcul(m, g); eq(r.total, 1000, 'total = somme des bouches'); eq(r.avis, 'Satisfaisant', '83 %');
  ctx.groupeMaj(0, 'ref', '1300'); eq(ctx.groupeCalcul(m, g).avis, 'Non Satisfaisant', '77 %');
  ctx.groupeMaj(0, 'ref', '/'); eq(ctx.groupeCalcul(m, g).avis, 'Impossible de se prononcer', '« / »');
  // bouche sans mesure : somme partielle, pas d'avis
  ctx.groupeMaj(0, 'ref', '1200');
  m.installations.bureaux.push({ id: 'b3', data: { reference_local: 'Bureau 3', type_ventilation: 'Soufflage' } });
  ctx.groupeCocher(0, 'b3', true);
  r = ctx.groupeCalcul(m, g); eq(r.avis, 'Impossible de se prononcer', 'somme partielle'); eq(r.sansMesure.join(), 'Bureau 3', 'manque');
  // fiche : un toucher pour rattacher, rien pour un type sans débit
  ctx.state.currentTypeId = 'sanitaires'; ctx.state.currentInstIndex = 0;
  assert(/Nouveau groupe/.test(ctx.groupeFicheHtml('sanitaires', m.installations.sanitaires[0])), 'fiche sanitaire');
  eq(ctx.groupeTypeEligible('recyclage'), false, 'recyclage hors groupes');
  // écran, rapport, visite suivante
  assert(/CTA 1/.test(ctx.renderGroupes()), 'écran');
  const pdf = JSON.stringify(ctx.pdfBuildGroupes(m, '4.5'));
  assert(/4.5 DÉBITS GLOBAUX PAR GROUPE/.test(pdf) && /art. 4.2 a/.test(pdf) && /Bureau 3/.test(pdf), 'rapport');
  const suite = ctx.createMissionFromPreviousSite(m);
  eq(suite.groupes.length, 1, 'groupe repris'); eq(suite.groupes[0].membres.length, 4, 'membres repris'); eq(suite.groupes[0].ref, '1200', 'référence reprise');
  assert(suite.groupes[0].membres.indexOf('b1') === -1, 'nouveaux ids');
  // suppression annulable
  ctx.groupeSupprimer(0); eq(m.groupes.length, 0, 'supprimé'); ctx.performUndo(); eq(m.groupes.length, 1, 'annulé');
  ctx.state.missions = []; ctx.state.currentMissionId = null;
  return 'ok';
});

test('« / Aucune valeur de référence » sur tous les champs de valeur de référence', ctx => {
  const champs = [];
  ctx.INSTALLATION_TYPES.forEach(t => t.fields.forEach(f => { if (ctx.gwChampReference(f)) champs.push(t.id + '.' + f.key); }));
  eq(champs.length, 55, 'nombre de champs (41 + 14 pressions statiques de référence)');
  ['cta.neuf_reference', 'extracteur.valeur_reference_recommandee', 'gaz_echappement.debit_reference', 'menuiserie.valeur_reference_recommandee', 'sorbonnes.debit_reference', 'tts.debit_reference_fentes', 'local_specifique.taux_recommande']
    .forEach(c => assert(champs.indexOf(c) !== -1, c));
  ['cta.reference_equipement', 'bureaux.reference_local', 'cabines_peinture.avec_recommandee_par'].forEach(c => assert(champs.indexOf(c) === -1, 'pas ' + c));
  const f = ctx.getInstallationType('cta').fields.find(x => x.key === 'neuf_reference');
  assert(/Aucune valeur de référence/.test(ctx.gwBigNumber('cta', f, { data: {} })), 'bouton présent');
  assert(!/Aucune valeur de référence/.test(ctx.gwBigNumber('cta', f, { data: { neuf_reference: '/' } })), 'bouton masqué une fois « / »');
  return 'ok';
});

test('nouvelle version du rapport : V2 annule et remplace, tableau des révisions, annulable', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  ctx.confirm = () => true;
  m.donneesInternes.dateRapport = '02/10/2026'; m.donneesInternes.numeroChrono = 'EK2L0/26/101'; delete m.revisions;
  ctx.nouvelleVersionRapport();
  eq(m.revisions.length, 1, 'V1 gardée');
  eq(m.revisions[0].date, '02/10/2026', 'date de la V1');
  assert(/^V2 – Annule et remplace la version du 02\/10\/2026$/.test(m.donneesInternes.natureRevision), 'nature V2');
  eq(m.donneesInternes.dateRapport, ctx.todayFr(), 'date du jour');
  const bloc = ctx.pdfRevisionsBlock(m, m.donneesInternes, 446);
  eq(bloc.table.body.length, 3, 'en-tête + V1 + V2');
  ctx.performUndo();
  eq(m.revisions.length, 0, 'annulée'); eq(m.donneesInternes.dateRapport, '02/10/2026', 'date remise');
  eq(ctx.pdfRevisionsBlock(m, m.donneesInternes, 446).table.body.length, 2, 'version initiale : bloc d’origine');
  for (let i = 0; i < 4; i++) ctx.nouvelleVersionRapport();
  eq(ctx.pdfRevisionsBlock(m, m.donneesInternes, 446).table.body.length, 4, 'trois dernières versions au plus');
  const nm = ctx.createMissionFromPreviousSite(JSON.parse(JSON.stringify(m)));
  assert(!nm.revisions || !nm.revisions.length, 'visite suivante : pas d’historique repris');
  return 'ok';
});

test('accueil : rappel de sauvegarde sur une ligne, liste dépliée d’un toucher', ctx => {
  const vieux = Date.now() - 20 * 86400000;
  ctx.state.missions = [1, 2, 3].map(i => ({ id: 880 + i, nom: 'S' + i, createdAt: new Date(vieux).toISOString(), installations: { cta: [{ data: { _mod: vieux + i } }] } }));
  ctx.state._sauvOuvert = false;
  let h = ctx.renderHome();
  assert(/3 missions sans copie récente/.test(h), 'ligne de résumé');
  assert(!/shareOrExportMission\(/.test(h) && !/sauv-rappel/.test(h), 'repliée par défaut, plus de grande carte');
  assert(h.indexOf('sans copie récente') < h.indexOf('Nouvelle mission'), 'dans l’en-tête');
  ctx.state._sauvOuvert = true;
  h = ctx.renderHome();
  eq((h.match(/shareOrExportMission\(/g) || []).length, 3, 'liste dépliée');
  ctx.state._sauvOuvert = false; ctx.state.missions = [];
  return 'ok';
});

test('ville par code postal : une commune remplie, plusieurs proposées, ville juste gardée', ctx => {
  const t = JSON.parse(fs.readFileSync(path.join(APP, 'assets/cp-communes.json'), 'utf8'));
  assert(Object.keys(t).length > 6000, 'table des codes postaux');
  eq(JSON.stringify(ctx.cpVillePour(t, '67000', '')), JSON.stringify({ ville: 'Strasbourg' }), '67000');
  const r = ctx.cpVillePour(t, '68500', '');
  assert(r.choix && r.choix.indexOf('Guebwiller') !== -1, '68500 : choix');
  eq(ctx.cpVillePour(t, '68500', 'guebwiller'), null, 'ville juste gardée (casse)');
  eq(ctx.cpVillePour(t, '69800', 'Saint Priest'), null, 'Saint Priest = Saint-Priest');
  eq(ctx.cpVillePour(t, '6700', ''), null, 'code incomplet');
  eq(ctx.cpVillePour(t, '33692', ''), null, 'cedex inconnu : rien');
  assert(/cpVilleSaisie/.test(ctx.inputKindAttrs('codePostal')), 'champ code postal branché');
  return 'ok';
});

test('agences SOCOTEC : profil, mission, profil créé depuis la mission', ctx => {
  eq(ctx.AGENCES_SOCOTEC.length, 7, 'sept agences (appli VLEP)');
  const m = { id: 93, nom: 'A', installations: {}, donneesInternes: {}, intervenantSite: {}, typesSelectionnes: ['cta'], _selectionDejaValidee: true };
  ctx.state.missions = [m]; ctx.state.currentMissionId = 93;
  ctx.missionChoisirAgence('woippy');
  eq(m.intervenantSite.ville, 'Woippy', 'ville'); eq(m.intervenantSite.codePostal, '57140', 'CP');
  assert(/Grand Est/.test(m.intervenantSite.agenceAuteur), 'nom de l’agence');
  assert(/Agence SOCOTEC/.test(ctx.renderMissionForm()), 'liste absente de la mission');
  // Pas de profil : « Utiliser mon profil » ouvre le profil, l'enregistrement revient à la mission et l'applique
  ctx.localStorage.removeItem(ctx.PROFIL_TECHNICIEN_KEY);
  ctx.state.view = 'mission-form';
  ctx.utiliserMonProfil();
  eq(ctx.state.view, 'profil-technicien', 'profil ouvert');
  ctx.state._profilTemp = { nom: 'Tech' }; ctx.profilChoisirAgence('angers');
  ctx.enregistrerProfil();
  eq(ctx.state.view, 'mission-form', 'retour à la mission'); eq(m.intervenantSite.ville, 'Angers', 'profil appliqué'); eq(m.controleur, 'Tech', 'nom appliqué');
  ctx.localStorage.removeItem(ctx.PROFIL_TECHNICIEN_KEY);
  return 'ok';
});

test('listes de 5-6 choix en boutons, longues en liste, valeur hors liste en menu', ctx => {
  const t = ctx.getInstallationType('cta'), f = k => t.fields.find(x => x.key === k);
  assert(ctx.gwEnBoutons(f('batterie_froide'), { data: {} }), 'batteries (5 choix) en boutons');
  let h = ctx.gwRenderField('cta', f('ventilateur_courroie'), { data: {} });
  assert(/choice-grid choix-liste/.test(h) && !/<select/.test(h), 'courroie : boutons en liste');
  h = ctx.gwRenderField('cta', f('batterie_froide'), { data: {} });
  assert(/choice-grid state/.test(h) && !/choix-liste/.test(h), 'batteries : grille');
  assert(!ctx.gwEnBoutons(f('batterie_froide'), { data: { batterie_froide: 'Valeur ancienne' } }), 'valeur hors liste : menu');
  const sept = ctx.getInstallationType('cabines_peinture').fields.find(x => x.key === 'type_cabine');
  assert(!ctx.gwEnBoutons(sept, { data: {} }), '7 choix : menu');
  return 'ok';
});

test('mission sans installation : tuiles de la première installation, pas de rapport vide', ctx => {
  const m = { id: 92, nom: 'V', installations: {}, typeMission: 'globale', typesSelectionnes: ['cta', 'sanitaires'] };
  ctx.state.missions = [m]; ctx.state.currentMissionId = 92;
  let h = ctx.renderMissionDetail();
  assert(/Première installation/.test(h), 'carte absente');
  eq((h.match(/onclick="addInstallation\('/g) || []).length, 2, 'une tuile par type choisi');
  assert(!/Rapport PDF/.test(h) && !/overview-counters|Rechercher/.test(h), 'rapport ou compteurs sur une mission vide');
  assert(!/Terrain terminé/.test(ctx.vbMissionPc(m, 'x')), 'PC : terrain terminé 0/0');
  ctx.state.view = 'mission-detail';
  ctx.addInstallation('cta');
  eq(ctx.state.view, 'installation-form', 'fiche ouverte'); eq(m.installations.cta.length, 1, 'CTA créée');
  h = ctx.renderMissionDetail();
  assert(!/Première installation/.test(h) && /nav-plus/.test(h), 'vue normale après la première fiche');
  return 'ok';
});

test('choix des types : tuiles neutres, cochées en bleu, nombre sur « Valider »', ctx => {
  const m = { id: 91, nom: 'T', installations: {}, typeMission: 'globale', typesSelectionnes: ['cta', 'sanitaires'] };
  ctx.state.missions = [m]; ctx.state.currentMissionId = 91;
  const h = ctx.renderSelectInstallations();
  const tuiles = h.match(/<button type="button" class="choice-btn install-select-btn[^"]*"/g) || [];
  eq(tuiles.length, ctx.INSTALLATION_TYPES.length, 'une tuile par type');
  eq(tuiles.filter(x => /selected/.test(x)).length, 2, 'tuiles cochées');
  assert(/Valider \(2 types\)/.test(h), 'nombre absent de « Valider »');
  return 'ok';
});

test('tablette : cases deux par ligne à partir de 700 px, rien ne change sur téléphone', ctx => {
  const t = ctx.getInstallationType('cta'), f = k => t.fields.find(x => x.key === k);
  const trois = t.fields.find(x => x.type === 'select' && x.options && x.options.length === 3);
  const deux = t.fields.find(x => x.type === 'select' && x.options && x.options.length === 2);
  const avant = ctx.innerWidth;
  ctx.innerWidth = 768;
  assert(ctx.fpgEtroit(f('batiment')) && ctx.fpgEtroit(deux), 'tablette : texte et Oui/Non par deux');
  assert(!ctx.fpgEtroit(trois), 'tablette : trois boutons gardent la ligne');
  ctx.innerWidth = 375;
  assert(!ctx.fpgEtroit(f('batiment')) && !ctx.fpgEtroit(deux), 'téléphone : une case par ligne');
  assert(ctx.fpgEtroit(f('neuf_vitesse')), 'téléphone : nombres toujours par deux');
  ctx.innerWidth = avant;
  return 'ok';
});

test('mission jouée en entier : bras à la suite, suivante non terminée, grille partielle', ctx => {
  ctx.state._staleTab = false;
  const bras = { batiment: 'Usine', activite: 'Laboratoire', reference_equipement: 'Bras P1', recyclage: 'Non', type_bouche: 'Sans collerette',
    forme_bouche: 'Circulaire', diametre_bouche: '20', localisation_point_mesure: 'Bouche', vitesse_moyenne: '1,26', distance_utilisation: '10',
    adapte_situation: 'Oui', etat_visuel: 'En bon état', etat_conduits: 'En bon état', test_fumigene: 'Non réalisé' };
  bras.conditions_dispersion = ctx.getInstallationType('bras_aspiration').fields.find(f => f.key === 'conditions_dispersion').options[0];
  const m = { id: 77, nom: 'T', installations: { cta: [{ id: 1, data: { avis: 'Impossible de se prononcer', neuf_debit: '500', batiment: 'Usine' } }],
    bras_aspiration: [{ id: 2, data: Object.assign({}, bras) }] }, typesSelectionnes: ['cta', 'bras_aspiration'] };
  ctx.applyCalculations('bras_aspiration', m.installations.bras_aspiration[0]);
  eq(m.installations.bras_aspiration[0].data.debit_calcule, '143', 'débit du bras');
  ctx.state.missions = [m]; ctx.state.currentMissionId = 77;
  ctx.state.currentTypeId = 'bras_aspiration'; ctx.state.currentInstIndex = 0;
  // Tout est terminé : pas de « suivante » (la CTA terminée était proposée), mais « un autre à la suite »
  eq(ctx.nextInstallationTarget('bras_aspiration'), null, 'suivante terminée proposée');
  assert(/un autre à la suite/.test(ctx.nextInstallationButtonHtml('bras_aspiration')), 'bouton « un autre » absent');
  ctx.finishInstallation('bras_aspiration', 'autre', true);
  if (ctx.state.rch) ctx.rchCreer(); // feuille « Reprendre de… » (v2.74) : cases par défaut
  const l = m.installations.bras_aspiration;
  eq(l.length, 2, 'bras ajouté'); eq(ctx.state.currentInstIndex, 1, 'nouveau bras ouvert');
  eq(l[1].data.reference_equipement, 'Bras P2', 'numéro suivant sur la référence (v2.54)'); eq(l[1].data.activite, 'Laboratoire', 'activité intacte');
  assert(!l[1].data.vitesse_moyenne && !l[1].data.etat_visuel, 'mesure ou constat recopié');
  // Le bras neuf n'est pas terminé : depuis le premier, la suivante est lui
  ctx.state.currentInstIndex = 0;
  eq(ctx.nextInstallationTarget('bras_aspiration').idx, 1, 'suivante = bras à faire');
  // Grille de sorbonne : un seul point saisi ne la rend pas complète ; « / » compte comme rempli
  const ts = ctx.getInstallationType('sorbonnes'), g = ts.fields.find(f => f.key === 'grille');
  assert(ctx.grilleIncomplete(g, { nb_lignes: '2', nb_colonnes: '2', grille: [['0,43']] }), 'grille partielle vue complète');
  assert(!ctx.grilleIncomplete(g, { nb_lignes: '2', nb_colonnes: '2', grille: [['0,43', '/'], ['0,5', '0,6']] }), 'grille pleine vue incomplète');
  return 'ok';
});

test('mesures impossibles entre elles : CTA air neuf > soufflé, locaux > CTA, bouches > centrale', ctx => {
  const m = loadDemo(ctx);
  const ctaIt = ctx.overviewOrderedItems(m).find(it => it.type.id === 'cta');
  const d = ctaIt.inst.data, t = ctaIt.type;
  const anom = () => ctx.installationAnomalies(t, ctaIt.inst, m).filter(a => a.label === 'Mesures incohérentes');
  eq(anom().length, 0, 'démo cohérente');
  // Air neuf au-dessus du soufflé de plus de 10 %
  d.neuf_debit = '5000'; d.souf_debit = '4000';
  assert(/supérieur à l’air soufflé/.test((anom()[0] || {}).message), 'air neuf > soufflé non signalé');
  d.souf_debit = '4600'; eq(anom().length, 0, 'dans la marge de 10 %');
  // Locaux alimentés : air neuf mesuré dans les locaux > air neuf CTA
  d.neuf_debit = '300'; d.souf_debit = '4000';
  const bureau = ctx.overviewOrderedItems(m).find(it => it.type.id === 'bureaux'); bureau.inst.data.debit_air_neuf_introduit = '1000';
  d._alimente = [bureau.inst.id];
  assert(anom().some(a => /locaux alimentés/.test(a.message)), 'locaux > CTA non signalé');
  d._alimente = [];
  // Groupe : bouches > centrale
  d.neuf_debit = '3000';
  m.groupes = [{ id: 'g1', nom: 'Réseau test', membres: [ctaIt.inst.id, bureau.inst.id], ref: '' }];
  const nb = Number(String(bureau.inst.data.debit_air_neuf_introduit).replace(',', '.'));
  d.neuf_debit = String(Math.round(nb / 2));
  assert(anom().some(a => /Groupe « Réseau test »/.test(a.message)), 'groupe non signalé');
  // Indication dans la fiche, sous le débit soufflé
  d.neuf_debit = '5000'; d.souf_debit = '4000'; m.groupes = [];
  const f = t.fields.find(x => x.key === 'souf_debit');
  ctx.state.currentMissionId = m.id; if (!ctx.state.missions.includes(m)) ctx.state.missions.push(m);
  assert(/impossible, l’air soufflé contient l’air neuf/.test(ctx.gwComputedBadge('cta', f, ctaIt.inst)), 'indication absente de la fiche');
  return 'ok';
});

test('ergonomie v2.48 : barre du pouce, glisser, nouveautés courtes, liste mémorisée pendant un affichage', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions.push(m); ctx.state.currentMissionId = m.id;
  // Barre du pouce : « Terminé, suivante » quand une fiche reste à faire, sinon « Terminé »
  const items = ctx.overviewOrderedItems(m), it = items[0];
  ctx.state.currentTypeId = it.type.id; ctx.state.currentInstIndex = it.idx;
  const barre = ctx.fpgBarreHtml(it.type.id, '<div class="live-verdict">avis</div>');
  assert(/fpg-barre/.test(barre) && /Terminé, suivante/.test(barre) && /finishInstallation\('[a-z_]+', true\)/.test(barre), 'barre : ' + barre.slice(0, 200));
  // Glisser : gauche = suivante, droite = précédente ; trop vertical, trop court ou trop lent = rien
  ctx.state.currentTypeId = items[1].type.id; ctx.state.currentInstIndex = items[1].idx;
  const v = ctx.gsVoisines(items[1].type.id, items[1].idx);
  eq(ctx.gesteFicheCible(-120, 5, 200), v.suiv, 'vers la gauche');
  eq(ctx.gesteFicheCible(120, 5, 200), v.prec, 'vers la droite');
  eq(ctx.gesteFicheCible(-120, 80, 200), null, 'geste vertical');
  eq(ctx.gesteFicheCible(-30, 0, 200), null, 'geste trop court');
  eq(ctx.gesteFicheCible(-120, 0, 2000), null, 'geste trop lent');
  // Nouveautés : dernière version seule (3 points au plus), le reste replié
  ctx.localStorage.setItem(ctx.SEEN_VERSION_KEY, '2.40');
  const carte = ctx.renderNouveautesCard();
  eq((carte.split('<details')[0].match(/<li>/g) || []).length, Math.min(3, ctx.NOUVEAUTES[0].items.length), 'points visibles');
  assert(/<details class="news-reste"><summary>\d+ autres nouveautés depuis la version 2\.41/.test(carte), 'reste replié : ' + carte.slice(-300));
  // Liste ordonnée mémorisée le temps d'un affichage seulement, identique à la liste calculée
  const sans = ctx.overviewOrderedItems(m).map(x => x.inst.id);
  ctx.state._rendu = {};
  const a1 = ctx.overviewOrderedItems(m), a2 = ctx.overviewOrderedItems(m);
  eq(a1.map(x => x.inst.id), sans, 'même ordre');
  assert(a1 !== a2, 'copie rendue (la liste mémorisée ne peut pas être modifiée par un appelant)');
  ctx.state._rendu = null;
  return 'ok';
});

test('terrain v2.49 : fiche rouverte après fermeture, cases facultatives repliées', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions.push(m); ctx.state.currentMissionId = m.id;
  // Position mémorisée puis reprise (12 h au plus)
  ctx.state.view = 'installation-form'; ctx.state.currentTypeId = 'cta'; ctx.state.currentInstIndex = 0;
  ctx.positionMemoriser();
  ctx.state.view = 'home'; ctx.state.currentTypeId = null;
  assert(ctx.positionReprendre(), 'position non reprise');
  eq([ctx.state.view, ctx.state.currentTypeId, ctx.state.currentInstIndex], ['installation-form', 'cta', 0], 'fiche rouverte');
  ctx.state.view = 'home';
  assert(!ctx.positionReprendre(Date.now() + 13 * 3600 * 1000), 'reprise après 13 h');
  // Installation supprimée entre-temps : l'écran de mission
  ctx.state.view = 'installation-form'; ctx.state.currentInstIndex = 0; ctx.positionMemoriser();
  m.installations.cta = [];
  ctx.positionReprendre(); eq(ctx.state.view, 'mission-detail', 'repli sur la mission');
  // Accueil : rien à reprendre
  ctx.state.view = 'home'; ctx.positionMemoriser(); ctx.state.view = 'bilan';
  assert(!ctx.positionReprendre(), 'accueil repris');
  // Cases facultatives vides repliées, remplies à leur place
  const m2 = loadDemo(ctx); ctx.state.missions.push(m2); ctx.state.currentMissionId = m2.id;
  const inst = m2.installations.cta[0], t = ctx.getInstallationType('cta');
  const idx = ctx.WIZARD_STEPS.cta.findIndex(st => st.fields.indexOf('neuf_pression_statique_reference') !== -1);
  ctx.state.currentTypeId = 'cta'; ctx.state.currentInstIndex = 0;
  inst.data.neuf_pression_statique = '120'; delete inst.data.neuf_pression_statique_reference;
  let h = ctx.fpgCorpsHtml(t, idx, inst);
  assert(/<details class="fpg-facultatifs[^>]*>[\s\S]*data-cle="neuf_pression_statique_reference"/.test(h), 'case vide non repliée');
  inst.data.neuf_pression_statique_reference = '110';
  h = ctx.fpgCorpsHtml(t, idx, inst);
  assert(!/<details class="fpg-facultatifs[^>]*>(?:(?!<\/details>)[\s\S])*data-cle="neuf_pression_statique_reference"/.test(h), 'case remplie restée repliée');
  return 'ok';
});

test('confort v2.50 : taille du texte et bouton Installer', ctx => {
  ctx.localStorage.removeItem(ctx.TEXTE_KEY);
  eq(ctx.getTextePref(), 'normal', 'normal par défaut');
  const tailles = [];
  for (let i = 0; i < 3; i++) { ctx.cycleTexte(); tailles.push(ctx.getTextePref()); }
  eq(tailles, ['grand', 'tres-grand', 'normal'], 'cycle des tailles');
  ctx.localStorage.setItem(ctx.TEXTE_KEY, 'n-importe');
  eq(ctx.getTextePref(), 'normal', 'valeur inconnue');
  ctx.localStorage.removeItem(ctx.TEXTE_KEY);
  // Pas d'annonce du navigateur : aucun bouton Installer
  eq(ctx.installBoutonHtml(), '', 'bouton sans annonce');
  return 'ok';
});

test('rapport v2.51 : relire les textes, photo ratée, mes textes déjà écrits', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions.push(m); ctx.state.currentMissionId = m.id;
  // Relecture : autre bâtiment cité et texte recopié
  const ctas = m.installations.bureaux; // 0-2 : bâtiment A, 3-4 : bâtiment B
  ctas[0].data.commentaire = 'Voir aussi la gaine du ' + ctas[3].data.batiment + ' : registre fermé.';
  const recopie = 'Courroie du ventilateur détendue, retension à prévoir rapidement.';
  ctas[1].data.commentaire = recopie; ctas[2].data.commentaire = recopie;
  const g = ctx.relireTextesListe(m);
  const champ = (inst, key) => { const x = g.find(y => y.it.inst === inst); return x && x.champs.find(c => c.key === key); };
  assert(champ(ctas[0], 'commentaire').alertes.some(a => /Cite/.test(a)), 'bâtiment cité non signalé');
  assert(champ(ctas[1], 'commentaire').alertes.some(a => /Même texte/.test(a)), 'texte recopié non signalé');
  assert(!champ(ctas[0], 'commentaire').alertes.some(a => /Même texte/.test(a)), 'fausse alerte de recopie');
  ctx.rtModifier('bureaux', 2, 'commentaire', 'Corrigé.');
  eq(ctas[2].data.commentaire, 'Corrigé.', 'modification sur place');
  // Qualité d'une photo : image unie sombre, image nette contrastée
  const w = 40, h = 40, sombre = new Uint8ClampedArray(w * h * 4), nette = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    sombre.fill(15, i * 4, i * 4 + 3); sombre[i * 4 + 3] = 255;
    const v = ((i % w) + Math.floor(i / w)) % 2 ? 230 : 30; nette.fill(v, i * 4, i * 4 + 3); nette[i * 4 + 3] = 255;
  }
  eq(ctx.photoQualiteAvis(ctx.photoQualiteMesurerPixels(sombre, w, h)), 'Photo trop sombre', 'photo sombre');
  eq(ctx.photoQualiteAvis(ctx.photoQualiteMesurerPixels(nette, w, h)), '', 'photo nette');
  const unie = new Uint8ClampedArray(w * h * 4).fill(150);
  eq(ctx.photoQualiteAvis(ctx.photoQualiteMesurerPixels(unie, w, h)), 'Photo floue', 'photo sans détail');
  // Mes textes : phrases découpées, mesures écartées, proposées sur une autre installation du type
  eq(ctx.mesTextesPhrases('Filtres encrassés. Débit de 4200 m³/h mesuré.\nAccès difficile par la toiture'), ['Filtres encrassés.', 'Accès difficile par la toiture.'], 'découpage');
  ctx.localStorage.removeItem(ctx.MES_TEXTES_KEY);
  ctx.state.currentTypeId = 'bureaux'; ctx.state.currentInstIndex = 4;
  const props = ctx.mesTextesProposes('bureaux', 'commentaire').map(x => x.t);
  assert(props.indexOf(recopie) !== -1, 'texte écrit non proposé');
  assert(!props.some(p => /\d/.test(p)), 'phrase avec mesure proposée');
  ctx.localStorage.removeItem(ctx.MES_TEXTES_KEY);
  return 'ok';
});

test('terrain v2.52 : ordre de balayage, photo de l’accès, schémas pré-tracés', ctx => {
  // Ordre de balayage : chemin complet, sans doublon, et aller-retour position <-> case
  const meta = { rows: 3, cols: 4 };
  ['ligne', 'serpentin', 'colonne'].forEach(mode => {
    const vus = {};
    for (let i = 0; i < 12; i++) {
      const c = ctx.gwGridCase(i, meta, mode);
      vus[c.r + ':' + c.c] = true;
      eq(ctx.gwGridPosition(c.r, c.c, meta, mode), i, mode + ' aller-retour ' + i);
    }
    eq(Object.keys(vus).length, 12, mode + ' : tous les points');
  });
  eq(ctx.gwGridCase(4, meta, 'serpentin'), { r: 1, c: 3 }, 'serpentin : retour par la fin de la ligne 2');
  eq(ctx.gwGridCase(1, meta, 'colonne'), { r: 1, c: 0 }, 'colonne : descend d’abord');
  ctx.localStorage.removeItem(ctx.BALAYAGE_KEY);
  eq(ctx.balayageMode(), 'ligne', 'ligne par défaut');
  // Photo de l'accès : reprise à la visite suivante, comptée parmi les photos de la mission
  const m = loadDemo(ctx);
  ctx.state.missions.push(m); ctx.state.currentMissionId = m.id;
  const b0 = m.installations.bureaux[0];
  b0.data._acces = 'ph_acces_test';
  assert(ctx.plaquePhotoIds(m).indexOf('ph_acces_test') !== -1, 'photo de l’accès hors liste des photos');
  assert(/acces-vignette/.test(ctx.noteInstallationBandeauHtml(b0)), 'bandeau sans la photo');
  // Schémas pré-tracés : un groupe de 3 bureaux avec la CTA, et une CTA avec ses locaux
  const items = ctx.overviewOrderedItems(m);
  const cta = items.filter(it => it.type.id === 'cta');
  const bur = items.filter(it => it.type.id === 'bureaux');
  m.groupes = [{ id: 'gx', nom: 'Réseau bureaux A', membres: [bur[0].inst.id, bur[1].inst.id, bur[2].inst.id], ref: '', grandeur: 'extrait' }];
  cta.forEach(it => { delete it.inst.data._alimente; });
  cta[1].inst.data._alimente = [bur[3].inst.id, bur[4].inst.id];
  const reseaux = ctx.schemaPretraceReseaux(m);
  eq(reseaux.map(r => r.sens), ['extraction', 'soufflage'], 'deux réseaux');
  m.schemas = [];
  ctx.schemaPretracer();
  eq(m.schemas.length, 2, 'deux schémas tracés');
  ctx.schemaItemsParId(m);
  const ext = m.schemas[0], souf = m.schemas[1];
  eq(ext.elements.filter(e => e.k === 'inst').length, 3, 'trois installations');
  assert(ext.elements.some(e => e.k === 'ventilateur') && ext.elements.some(e => e.k === 'rejet'), 'ventilateur et rejet');
  const o1 = ctx.schemaOrientation(ext);
  assert(Object.keys(o1).length === ext.liens.length && Object.values(o1).every(o => o.de), 'gaines toutes orientées');
  assert(Object.values(o1).some(o => o.genre === 'refoulement'), 'refoulement vers le rejet');
  const o2 = ctx.schemaOrientation(souf);
  assert(Object.values(o2).every(o => o.genre === 'soufflage'), 'soufflage depuis la CTA');
  const ctaEl = souf.elements.find(e => e.inst === cta[1].inst.id);
  assert(Object.values(o2).some(o => o.de === ctaEl.id), 'l’air part de la CTA');
  // Pas refait une seconde fois ; un grand réseau est coupé
  ctx.schemaPretracer();
  eq(m.schemas.length, 2, 'pas de doublon');
  const faux = { source: 'g:x', nom: 'Grand', sens: 'extraction', centrale: null, membres: [] };
  for (let i = 0; i < 20; i++) faux.membres.push(bur[i % 5]);
  const sch = ctx.schemaPretraceConstruire(faux);
  assert(sch.ratio > 2, 'ratio calculé');
  m.groupes = [{ id: 'gy', nom: 'Grand', membres: [], ref: '' }];
  return 'ok';
});

test('plaque v2.53 : débit nominal, facteur K et marque lus dans le texte', ctx => {
  eq(ctx.plaqueAnalyser('SYSTEMAIR\nDébit max : 4 200 m3/h\nFacteur K = 63,5'), { nominal: '4200', k: '63,5', marque: 'Systemair' }, 'plaque française');
  eq(ctx.plaqueAnalyser('ebm-papst\nqV max 1150 US\nk-Faktor: 93'), { nominal: '4140', k: '93', marque: 'ebm-papst' }, 'l/s mal lu, converti');
  eq(ctx.plaqueAnalyser('Q = 1.250 m³/h  K: 0,5'), { nominal: '1250', k: '0,5', marque: '' }, 'milliers et m³');
  eq(ctx.plaqueAnalyser('230 V 50 Hz 1,2 kW IP54'), { nominal: '', k: '', marque: '' }, 'rien d’inventé');
  return 'ok';
});

test('saisie v2.54 : dimensions reprises, un autre comme celui-ci', ctx => {
  // Champs de dimensions : gaines de la CTA, WC et lavabos ; jamais un débit ni une référence
  const cta = ctx.rdChamps('cta'), san = ctx.rdChamps('sanitaires'), sorb = ctx.rdChamps('sorbonnes');
  assert(cta.indexOf('neuf_diametre_cote1') !== -1 && cta.indexOf('souf_forme') !== -1, 'gaines de la CTA');
  assert(!cta.some(k => /debit|reference/.test(k)), 'débit ou référence repris');
  assert(['wc_urinoirs', 'lavabos', 'douches'].every(k => san.indexOf(k) !== -1), 'équipements sanitaires');
  assert(sorb.indexOf('largeur_mm') !== -1 && sorb.indexOf('vitesse_min_reference') === -1, 'sorbonne');
  const m = loadDemo(ctx);
  ctx.state.missions.push(m); ctx.state.currentMissionId = m.id;
  const b = m.installations.bureaux;
  b[0].data.volume = '120'; b[0].data.nombre_bouches = '2';
  b[1].data.volume = ''; b[1].data.nombre_bouches = '4'; b[1].data.debit_extraction = '';
  ctx.state.currentTypeId = 'bureaux'; ctx.state.currentInstIndex = 1;
  const keys = ctx.getInstallationType('bureaux').fields.map(f => f.key);
  eq(ctx.rdAReprendre('bureaux', keys, b[1]), ['volume'], 'seules les cases vides');
  assert(/Reprendre les dimensions de/.test(ctx.rdHtml('bureaux', keys, b[1])), 'bouton affiché');
  ctx.rdAppliquer('bureaux', String(b[0].id), 'volume,nombre_bouches'); // l'id arrive en texte depuis le bouton
  eq([b[1].data.volume, b[1].data.nombre_bouches], ['120', '4'], 'volume repris, nombre saisi gardé');
  eq(ctx.rdHtml('bureaux', keys, b[1]), '', 'plus rien à reprendre');
  // Un autre comme celui-ci : numéro suivant, sans mesure, mis en avant pour le plan
  const nomCle = ctx.creationChampNom(ctx.getInstallationType('bureaux'));
  b[1].data[nomCle] = 'Bureau 207'; b[1].data.debit_extraction = '350';
  const n = b.length;
  ctx.duplicateInstallation('bureaux', 1, true);
  const copie = m.installations.bureaux[2];
  eq(m.installations.bureaux.length, n + 1, 'une de plus');
  eq(copie.data[nomCle], 'Bureau 208', 'numéro suivant');
  assert(!copie.data.debit_extraction, 'mesure recopiée');
  eq(ctx.state.placerProposer, copie.id, 'placement proposé');
  // Plan : épingle la plus proche d'un toucher
  m.plans = m.plans || [];
  return 'ok';
});

test('saisie groupée v2.55 : pastilles, plusieurs fiches, locaux de CTA, recopier vers le bas', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions.push(m); ctx.state.currentMissionId = m.id;
  const b = m.installations.bureaux;
  // 1. Valeurs déjà saisies, les plus fréquentes d'abord, jamais celle de la fiche ouverte
  b[0].data.volume = '45'; b[1].data.volume = '60'; b[2].data.volume = '60'; b[3].data.volume = '';
  eq(ctx.sgValeursConnues(m, 'bureaux', 'volume', b[3]).slice(0, 2), ['60', '45'], 'ordre des pastilles');
  assert(/gs-chip/.test(ctx.sgPastillesHtml('bureaux', { key: 'volume' }, b[3])), 'pastilles absentes');
  eq(ctx.sgPastillesHtml('bureaux', { key: 'debit_extraction' }, b[3]), '', 'pastille sur un débit');
  // 2. Plusieurs fiches : cases de configuration seulement, cases vides seulement
  const champs = ctx.sgChampsConfig('bureaux').map(f => f.key);
  assert(champs.indexOf('type_ventilation') !== -1 && champs.indexOf('niveau') !== -1, 'ventilation / niveau absents');
  assert(!champs.some(k => /debit|avis|reference_local|date/.test(k)), 'mesure ou nom proposé : ' + champs.join(','));
  b[0].data.type_ventilation = ''; b[1].data.type_ventilation = 'Naturelle';
  ctx.state.sgActif = true; ctx.state.sgSel = {}; ctx.state.sgSel[b[0].id] = true; ctx.state.sgSel[b[1].id] = true;
  ctx.state.sgChamp = 'niveau'; b[0].data.niveau = ''; b[1].data.niveau = 'R+3';
  eq(ctx.sgAppliquer('R+1'), 1, 'une seule case vide');
  eq([b[0].data.niveau, b[1].data.niveau], ['R+1', 'R+3'], 'valeur saisie gardée');
  // 3. Locaux de CTA
  eq(ctx.sgNomsPlage('Bureau 101 à 103'), ['Bureau 101', 'Bureau 102', 'Bureau 103'], 'plage');
  eq(ctx.sgNomsPlage('Salle 08-10'), ['Salle 08', 'Salle 09', 'Salle 10'], 'zéros gardés');
  eq(ctx.sgNomsPlage('Accueil, Salle A'), ['Accueil', 'Salle A'], 'liste');
  eq(ctx.sgNomsPlage('B 1 à 500'), null, 'plus de 100');
  ctx.state.currentTypeId = 'cta'; ctx.state.currentInstIndex = 0;
  const cta = m.installations.cta[0]; cta.data._alimente = [];
  const n = b.length;
  eq(ctx.sgCreerLocaux('bureaux', ['Bureau 301', 'Bureau 302'], 'Bât. C', 'R+3'), 2, 'locaux créés');
  const nouv = m.installations.bureaux.slice(n);
  eq(nouv.map(x => [x.data.batiment, x.data.niveau]), [['Bât. C', 'R+3'], ['Bât. C', 'R+3']], 'bâtiment et niveau');
  eq(cta.data._alimente, nouv.map(x => x.id), 'cochés sur la CTA');
  // 4. Recopier vers le bas : volume oui, débit non
  assert(ctx.sgColonneRecopiable('volume') && !ctx.sgColonneRecopiable('debit_total_mesure') && !ctx.sgColonneRecopiable('reference_local'), 'colonnes');
  ctx.state.tableau = { typeId: 'bureaux', bat: 'Bât. C', niveau: null };
  nouv[0].data.volume = '30'; delete nouv[1].data.volume;
  eq(ctx.sgRecopierBas('volume'), 1, 'case remplie');
  eq(nouv[1].data.volume, '30', 'valeur recopiée');
  return 'ok';
});

test('premium v2.56 : historique des modifications, surface sur le plan', async ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions.push(m); ctx.state.currentMissionId = m.id;
  ctx.state.currentTypeId = 'bureaux'; ctx.state.currentInstIndex = 0;
  const inst = m.installations.bureaux[0];
  inst.data.volume = '45'; delete inst.data._journal;
  ctx.jrnVoir(inst);
  ctx.updateInstallationField('bureaux', 'volume', '50');
  await Promise.resolve();
  ctx.updateInstallationField('bureaux', 'volume', '52');
  await Promise.resolve();
  const j = inst.data._journal;
  eq(j.map(e => [e.k, e.a, e.n]), [['volume', '45', '50'], ['volume', '50', '52']], 'deux changements notés');
  assert(!j.some(e => ctx.jrnCalcule(e.k, 'bureaux')), 'valeur calculée notée');
  assert(/Remettre 45/.test(ctx.jrnCarteHtml('bureaux', inst)), 'bouton Remettre');
  ctx.jrnRemettre('bureaux', 0);
  await Promise.resolve();
  eq(inst.data.volume, '45', 'ancienne valeur remise');
  eq(inst.data._journal.length, 3, 'la remise est notée');
  // Surface : carré de 0,1 × 0,1 largeur de plan (image carrée), 1 largeur = 50 m → 25 m²
  const carre = [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.1 }, { x: 0.2, y: 0.2 }, { x: 0.1, y: 0.2 }];
  eq(Math.round(ctx.pmSurface(carre, 1, 50) * 100) / 100, 25, 'surface');
  eq(Math.round(ctx.pmSurface(carre, 0.5, 50) * 100) / 100, 12.5, 'plan deux fois plus large que haut');
  eq(Math.round(ctx.pmDistance({ x: 0, y: 0 }, { x: 0.3, y: 0.4 }, 1) * 100) / 100, 0.5, 'distance');
  // Sans plan, aucun bouton de mesure
  m.plans = [];
  eq(ctx.pmBoutonHtml('bureaux', { key: 'volume' }, inst), '', 'bouton sans plan');
  m.plans = [{ id: 'p1', nom: 'RDC', svg: '<svg xmlns="http://www.w3.org/2000/svg"/>' }];
  assert(/Mesurer sur le plan/.test(ctx.pmBoutonHtml('bureaux', { key: 'volume' }, inst)), 'bouton avec plan');
  eq(ctx.pmBoutonHtml('bureaux', { key: 'effectif' }, inst), '', 'bouton sur une autre case');
  return 'ok';
});

test('premium v2.57 : raccourcis, glisser une ligne, appareil photo fiche suivante', ctx => {
  const fs = require('fs'), path = require('path');
  const man = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'manifest.json'), 'utf8'));
  eq(man.shortcuts.map(s => s.url), ['./index.html?raccourci=reprendre', './index.html?raccourci=nouvelle'], 'raccourcis de l’icône');
  const m = loadDemo(ctx);
  ctx.state.missions.push(m); ctx.state.currentMissionId = m.id;
  const inst = m.installations.bureaux[1];
  eq(JSON.stringify(ctx.raccourciCible({ mission: m.id, type: 'bureaux', id: inst.id }, ctx.state.missions)), JSON.stringify({ mission: m.id, typeId: 'bureaux', idx: 1 }), 'dernière fiche retrouvée');
  eq(JSON.stringify(ctx.raccourciCible({ mission: m.id, type: 'bureaux', id: 'disparue' }, ctx.state.missions)), JSON.stringify({ mission: m.id }), 'fiche supprimée : la mission');
  eq(ctx.raccourciCible({ mission: 'autre' }, ctx.state.missions), null, 'mission supprimée');
  delete inst.data._aRevoir;
  ctx.glRevoir('bureaux', 1);
  assert(inst.data._aRevoir === true, 'à revoir posé');
  assert(/Plus à revoir/.test(ctx.glActionsHtml('bureaux', 1)), 'action inverse proposée');
  ctx.glRevoir('bureaux', 1);
  assert(!inst.data._aRevoir, 'à revoir retiré');
  const items = ctx.overviewOrderedItems(m), premier = items[0];
  const s = ctx.camSuivante(premier.type.id, premier.idx);
  assert(s && ctx.premiumChampPhoto(s.type.id), 'fiche suivante avec photo');
  const dernier = items[items.length - 1];
  assert(ctx.camSuivante(dernier.type.id, dernier.idx) === null, 'pas de suivante après la dernière');
});

test('confort v2.58 : fiche terminée protégée, ce qui manque, avancement, aperçu', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions.push(m); ctx.state.currentMissionId = m.id;
  ctx.state.view = 'installation-form'; ctx.state.currentTypeId = 'bureaux'; ctx.state.currentInstIndex = 0;
  const inst = m.installations.bureaux[0];
  delete inst.data._termine;
  assert(!ctx.protActive(), 'pas protégée avant Terminé');
  if (ctx.ficheManques('bureaux', inst).length) ctx.finishInstallation('bureaux', false, true);
  else ctx.finishInstallation('bureaux', false);
  assert(inst.data._termine > 0, 'marquée terminée');
  ctx.state.view = 'installation-form'; ctx.state.currentTypeId = 'bureaux'; ctx.state.currentInstIndex = 0; ctx.state.ficheModifiable = null;
  assert(ctx.protActive(), 'protégée');
  assert(/Modifier/.test(ctx.protBandeauHtml('bureaux', inst)), 'bandeau Modifier');
  ctx.state.ficheModifiable = ctx.protCle();
  assert(!ctx.protActive(), 'déverrouillée');
  const copie = ctx.buildInstallationDataForDuplicate('bureaux', inst.data);
  assert(copie._termine === undefined, 'la copie n’est pas terminée');
  // Ce qui manque
  const b1 = m.installations.bureaux[1];
  ctx.state.seulManque = false;
  const n = ctx.ficheManques('bureaux', b1).length;
  eq(ctx.smBoutonHtml({ id: 'bureaux' }, b1).indexOf('(' + n + ')') > -1 || n === 0, true, 'compte des cases manquantes');
  // Avancement
  const a = ctx.avancementMission(m);
  assert(a.total > 0 && a.faits + a.reste === a.total, 'avancement cohérent');
  assert(/75%/.test(ctx.anneauHtml(75)) && /✓/.test(ctx.anneauHtml(100)), 'anneau');
  assert(/Ouvrir la fiche/.test(ctx.apercuHtml('bureaux', 0)), 'aperçu');
});

test('sérénité v2.59 : valeur inhabituelle, corbeille, batterie, mes vérifications', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions.push(m); ctx.state.currentMissionId = m.id;
  const b = m.installations.bureaux;
  assert(b.length >= 5, 'assez de bureaux dans la démo');
  b.forEach((x, i) => { x.data.volume = String(50 + i * 5); });
  eq(ctx.valeursInhabituelles(m, 'bureaux', 0).filter(x => x.key === 'volume').length, 0, 'valeur normale non signalée');
  b[0].data.volume = '900';
  const r = ctx.valeursInhabituelles(m, 'bureaux', 0).filter(x => x.key === 'volume');
  eq(r.length, 1, 'faute de frappe signalée');
  assert(r[0].mediane > 50 && r[0].mediane < 100, 'valeur habituelle');
  b[0].data.volume = '9';
  eq(ctx.valeursInhabituelles(m, 'bureaux', 0).filter(x => x.key === 'volume').length, 1, 'trop petit signalé');
  // Corbeille
  ctx.confirm = () => true; ctx.render = () => {};
  ctx.corbeilleSupprimerMission(m.id);
  assert(!ctx.state.missions.some(x => x.id === m.id), 'mission retirée');
  assert(/Supprimées récemment \(1\)/.test(ctx.corbeilleHtml()), 'dans la corbeille');
  ctx.corbeilleRestaurer(m.id);
  assert(ctx.state.missions.some(x => x.id === m.id), 'mission restaurée');
  eq(ctx.corbeilleHtml(), '', 'corbeille vide');
  // Batterie
  m._sauvegarde = 0; b[0].data._mod = Date.now();
  assert(ctx.batterieMissionAProteger(0.1, false, m) === m, 'batterie faible : copie proposée');
  assert(ctx.batterieMissionAProteger(0.1, true, m) === null, 'en charge : rien');
  assert(ctx.batterieMissionAProteger(0.5, false, m) === null, 'batterie correcte : rien');
  m._sauvegarde = Date.now() + 1000;
  assert(ctx.batterieMissionAProteger(0.1, false, m) === null, 'copie à jour : rien');
  // Mes vérifications
  ctx.mesVerifsEnregistrer('Rendre le badge\n\nRefermer les faux plafonds');
  eq(ctx.mesVerifs(), ['Rendre le badge', 'Refermer les faux plafonds'], 'liste perso');
  ctx.state.currentMissionId = m.id;
  ctx.mesVerifsCocher(0, true);
  assert(/1 \/ 2/.test(ctx.mesVerifsMissionHtml(m)), 'cochée pour la mission');
  ctx.mesVerifsEnregistrer('');
});

test('terrain fiable v2.60 : profil repris, mémoire des fiches, photos orphelines', ctx => {
  // Profil repris tout seul
  ctx.localStorage.setItem('aeration_profil_technicien_v1', JSON.stringify({ nom: 'Jean Test', tel: '0102', mail: 'a@b.fr', agence: 'Agence X', adresse: '1 rue', codePostal: '67000', ville: 'Strasbourg' }));
  const vide = ctx.createEmptyMission();
  assert(ctx.getProfilTechnicien() && ctx.getProfilTechnicien().nom === 'Jean Test', 'profil lu');
  {
    assert(ctx.profilAppliquer(vide), 'profil appliqué');
    eq(vide.donneesInternes.auteurRapport, 'Jean Test', 'auteur');
    eq(vide.controleur, 'Jean Test', 'contrôleur');
    eq(vide.intervenantSite.agenceAuteur, 'Agence X', 'agence');
    const demo = loadDemo(ctx);
    demo.intervenantSite.agenceAuteur = 'Agence de l’an dernier';
    const n1 = ctx.createMissionFromPreviousSite(demo);
    eq(n1.donneesInternes.auteurRapport, 'Jean Test', 'N-1 : auteur = technicien du jour');
    eq(n1.intervenantSite.agenceAuteur, 'Agence X', 'N-1 : agence du profil');
  }
  ctx.localStorage.removeItem('aeration_profil_technicien_v1');
  assert(!ctx.profilAppliquer(ctx.createEmptyMission()), 'sans profil : rien');
  // Mémoire des fiches : seules les missions terminées et copiées sont proposées
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = null; ctx.state.view = 'home';
  ctx.overviewOrderedItems(m).forEach(it => { it.inst.data._nonControle = { motif: 'test' }; });
  eq(ctx.missionProgress(m).status, 'terminee', 'mission terminée');
  m._sauvegarde = 0;
  eq(ctx.stockFichesMissionsLiberables().length, 0, 'sans copie : pas proposée');
  m._sauvegarde = Date.now() + 1000;
  eq(ctx.stockFichesMissionsLiberables().length, 1, 'terminée et copiée : proposée');
  assert(ctx.stockFichesCapacite() >= 2600000, 'capacité');
  // Photos orphelines : seul un identifiant absent de toute la mémoire est retiré
  const texte = JSON.stringify([{ data: { photo: [{ id: 'ph_1' }], _plaque: 'ph_2' } }]);
  eq(ctx.photosOrphelines(['ph_1', 'ph_2', 'ph_3'], texte), ['ph_3'], 'orpheline repérée');
  eq(ctx.photosOrphelines(['ph_1'], texte), [], 'photo utilisée gardée');
  ctx.state.missions = [];
});

test('en-tête de mission et réglages : notes d’un toucher, réglages groupés', ctx => {
  const m = loadDemo(ctx);
  m.notesSite = 'Badge à l’accueil\nChaufferie fermée le matin';
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.view = 'mission-detail'; ctx.state.overviewMode = 'batiment';
  let page = ctx.renderMissionDetail();
  assert(page.includes('nav-point') && !page.includes('Chaufferie'), 'icône des notes signalée, texte fermé');
  ctx.state.navNotes = true;
  assert(ctx.renderMissionDetail().includes('Chaufferie'), 'notes ouvertes : tout le texte'); ctx.state.navNotes = false;
  ctx.state.missionMenuOpen = true;
  page = ctx.renderMissionDetail();
  assert(page.includes('compactModifierPlusieurs();') && !page.includes('sg-lien-ligne'), '« Modifier plusieurs » au menu ⋯, plus dans la liste');
  // Accueil : un seul bouton Réglages, la feuille porte les réglages
  ctx.state.view = 'home'; ctx.state.missionMenuOpen = false; ctx.state.reglagesOuverts = false;
  let accueil = ctx.renderHome();
  eq((accueil.match(/state\.reglagesOuverts=true/g) || []).length, 1, 'un bouton Réglages');
  assert(!accueil.includes('onclick="cycleTheme();"'), 'thème plus dans la barre');
  ctx.state.reglagesOuverts = true;
  accueil = ctx.renderHome();
  ['cycleTheme', 'cycleTexte', 'basculerGaucher'].forEach(f => assert(accueil.includes(f + '();'), 'feuille : ' + f));
});

test('guide v2.64 : libellés « » présents dans l’appli, aide de l’écran, liens Ouvrir', ctx => {
  // Chaque libellé cité entre « » dans le guide doit exister dans le code de l'appli (sinon le guide est périmé)
  const dir = path.join(APP, 'js');
  const norm = s => s.replace(/&rsquo;|\\u2019|’/g, "'").replace(/\s+/g, ' ');
  const code = norm(fs.readdirSync(dir).filter(f => /\.(js|css)$/.test(f) && !/\.min\.js$|guide-utilisation|adoption|faq/.test(f))
    .map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') + fs.readFileSync(path.join(APP, 'index.html'), 'utf8'));
  // libellés construits à la volée dans le code (nombre, date) : vérifiés à la main le 2026-12-14
  const dynamiques = ['atteint / non atteint', 'Tracer les réseaux connus', 'annule et remplace la version du …'];
  const manquants = [];
  ctx.GUIDE_UTILISATION_ETAPES.forEach(e => [...e.texte.matchAll(/«\s*([^»]+?)\s*»/g)].forEach(m => {
    if (dynamiques.indexOf(m[1]) < 0 && code.indexOf(norm(m[1])) < 0) manquants.push(e.titre + ' : « ' + m[1] + ' »');
  }));
  eq(manquants.join(' | '), '', 'libellés du guide introuvables dans l’appli');
  // Les liens du guide visent des entrées qui existent
  const titres = ctx.GUIDE_UTILISATION_ETAPES.map(e => e.titre);
  eq(Object.keys(ctx.GUIDE_LIENS).filter(k => titres.indexOf(k) < 0).join(','), '', 'GUIDE_LIENS sur des titres existants');
  // Aide de cette fiche : entrées de la fiche, retour à la fiche
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.scrollTo = () => {}; ctx.render = () => {};
  ctx.state.view = 'installation-form'; ctx.state.currentTypeId = 'bureaux'; ctx.state.currentInstIndex = 2;
  ctx.guideAideEcran('fiche');
  eq(ctx.state.view, 'guide-utilisation', 'guide ouvert');
  const html = ctx.renderGuideUtilisation();
  assert(/Cette fiche/.test(html) && /Remplir une fiche/.test(html), 'onglet « Cette fiche » avec ses entrées');
  assert(!/Créer ou reprendre une mission/.test(ctx.guideListeHtml()), 'seulement les entrées de la fiche');
  assert(/Ouvrir : Documents du site/.test(ctx.guideListeHtml()), 'lien Ouvrir depuis une mission');
  ctx.state.currentTypeId = 'cta'; ctx.state.currentInstIndex = 0;
  ctx.guideQuitter();
  eq(ctx.state.view + ' ' + ctx.state.currentTypeId + ':' + ctx.state.currentInstIndex, 'installation-form bureaux:2', 'retour à la fiche d’origine');
  // Depuis l'accueil : pas de lien vers un écran de mission
  ctx.state.view = 'guide-utilisation'; ctx.state.guideMoment = 'bureau';
  assert(!/Ouvrir : Bilan/.test(ctx.guideListeHtml()), 'pas de lien de mission depuis l’accueil');
  ctx.state.guideMoment = 'plus';
  assert(/Ouvrir : Réglages/.test(ctx.guideListeHtml()), 'lien Réglages toujours possible');
  ctx.guideOuvrir('Vérifier avant de quitter le site');
  eq(ctx.state.view, 'guide-utilisation', 'lien de mission ignoré hors mission');
});

test('base aération v2.65 : une fiche par type, tout est sourcé, retour à la fiche', ctx => {
  const ids = ctx.INSTALLATION_TYPES.map(t => t.id);
  eq(ids.filter(id => !ctx.BASE_AERATION[id]).join(','), '', 'chaque type a sa fiche');
  const faq = {}; ctx.FAQ_CAS.forEach(c => { faq[c.id] = c; });
  Object.keys(ctx.BASE_AERATION).forEach(id => {
    const d = ctx.BASE_AERATION[id];
    assert(ids.indexOf(id) >= 0, id + ' : type inconnu');
    (d.regles || []).forEach(r => assert(r.t && /(INRS ED \d+|Code d)/.test(r.s), id + ' : règle sans source ' + r.t.slice(0, 40)));
    (d.faq || []).forEach(f => assert(faq[f] && faq[f].nature === 'texte' && faq[f].source, id + ' : cas ' + f + ' absent ou non sourcé'));
    const html = ctx.baFicheHtml(id);
    assert(/Références/.test(html) || /Ce que disent/.test(html), id + ' : fiche vide');
    assert(!/undefined/.test(html), id + ' : « undefined » dans la fiche');
    // Rien d'autre que du sourcé : pas de règle « pratique interne »
    assert(!/Pratique interne|sans source/i.test(html), id + ' : contenu non sourcé');
  });
  const avecRegles = ids.filter(id => (ctx.BASE_AERATION[id].regles || []).length || (ctx.BASE_AERATION[id].faq || []).length).length;
  assert(avecRegles >= 22, 'types avec des règles : ' + avecRegles);
  // Valeurs chiffrées : chaque valeur reprend une source déjà citée dans la fiche du type (règle ou cas tranché)
  ctx.BA_VALEURS.forEach(x => {
    assert(ids.indexOf(x.type) >= 0 && x.g && x.v, 'valeur mal formée ' + x.g);
    const d = ctx.BASE_AERATION[x.type] || {};
    const sources = (d.regles || []).map(r => r.s).concat((d.faq || []).map(f => faq[f].source));
    assert(x.s.split(' ; ').every(s => sources.some(z => z.indexOf(s) >= 0 || s.indexOf(z) >= 0)) || sources.indexOf(x.s) >= 0, x.type + ' : source « ' + x.s + ' » absente de la fiche');
  });
  ctx.state.baVue = 'valeurs'; ctx.state.baRecherche = 'depression';
  const tv = ctx.baValeursHtml();
  assert(/5 Pa/.test(tv) && /10 à 20 Pa/.test(tv) && !/25 m³\/h/.test(tv), 'recherche dépression : ' + tv.length);
  ctx.state.baRecherche = ''; ctx.state.baVue = null;
  // Liens vers inrs.fr : un par guide cité, sauf l’ED 651 (plus de page sur le site)
  const sorb = ctx.baFicheHtml('sorbonnes'), tts = ctx.baFicheHtml('tts');
  assert(sorb.indexOf('href="https://www.inrs.fr/media.html?refINRS=ED%20795"') >= 0 && /target="_blank" rel="noopener"/.test(sorb), 'lien ED 795');
  assert(!/refINRS=ED%20651/.test(tts) && /ED 651/.test(tts), 'pas de lien pour l’ED 651');
  assert(!/refINRS/.test(ctx.baSourceHtml('Code du travail R4222-6')), 'pas de lien pour le Code du travail');
  assert(/Valeurs chiffrées/.test(ctx.renderBaseAeration()), 'onglet Valeurs chiffrées');
  // Recherche
  ctx.state.baRecherche = 'ED 668';
  const l = ctx.baListeHtml();
  assert(/Bras d/.test(l) && /Torches/.test(l) && !/Sanitaires/.test(l), 'recherche ED 668');
  ctx.state.baRecherche = '';
  // Depuis une fiche : retour à la fiche
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.scrollTo = () => {}; ctx.render = () => {};
  ctx.state.view = 'installation-form'; ctx.state.currentTypeId = 'bureaux'; ctx.state.currentInstIndex = 1;
  ctx.baOuvrirDepuisFiche('bureaux');
  eq(ctx.state.view + ' ' + ctx.state.baType, 'base-aeration bureaux', 'fiche du type ouverte');
  assert(/Fiche<\/button>|Fiche$/.test(ctx.renderBaseAeration().split('</button>')[0] + '</button>') || /> Fiche</.test(ctx.renderBaseAeration()), 'bouton retour « Fiche »');
  ctx.baRetour();
  eq(ctx.state.view + ' ' + ctx.state.currentTypeId + ':' + ctx.state.currentInstIndex, 'installation-form bureaux:1', 'retour à la fiche');
  // Jamais dans le rapport
  const dd = JSON.stringify(ctx.pdfBuildRapportDocDefinition(m));
  assert(dd.indexOf('Base aération') < 0, 'pas dans le rapport');
});

test('v2.69 : recherche commune, éditions des guides, guides sur l’appareil ouverts à la page citée', ctx => {
  // Recherche commune : mêmes résultats que chaque écran
  const r = ctx.rechResultats('sorbonne');
  assert(r.types.some(t => t.id === 'sorbonnes') && r.faq.length === ctx.faqFiltrer('sorbonne', '').length && r.guide.length === ctx.guideEntrees(null, 'sorbonne').length, 'sorbonne');
  eq(ctx.rechResultats('s'), null, 'au moins deux lettres');
  ctx.state.rechTexte = 'dépression';
  const h = ctx.rechResultatsHtml();
  assert(/Comment faire dans l’appli/.test(h) && /Ce que disent les textes/.test(h) && /Cas tranchés/.test(h) && /Valeurs chiffrées/.test(h), 'trois groupes');
  assert(/accueil-recherche/.test(ctx.renderHome()), 'case à l’accueil');
  // Retour vers la recherche
  ctx.scrollTo = () => {}; ctx.render = () => {};
  ctx.rechVers('type', 'sorbonnes');
  eq(ctx.state.view + ' ' + ctx.state.baType, 'base-aeration sorbonnes', 'ouvre la fiche');
  assert(/> Recherche</.test(ctx.renderBaseAeration()), 'bouton retour Recherche');
  ctx.baRetour();
  eq(ctx.state.view, 'recherche', 'retour à la recherche');
  ctx.rechVers('guide', 'Base aération'); ctx.guideQuitter(); eq(ctx.state.view, 'recherche', 'retour du guide');
  ctx.state.rechTexte = '';
  // Éditions : chaque guide cité a sa date ; les éditions plus récentes en ligne sont signalées
  Object.keys(ctx.BASE_AERATION).forEach(id => ctx.baGuidesCites(id).forEach(n => assert(ctx.BA_EDITIONS[n], id + ' : ED ' + n + ' sans date')));
  // ED 6049 (2025) et ED 928 (2019) relus le 14/12 : valeurs identiques, seuls les § de l'ED 6049 ont changé (5.x → 4.x)
  Object.keys(ctx.BASE_AERATION).forEach(id => assert(!ctx.baFicheHtml(id).includes('édition plus récente'), id + ' : édition à relire'));
  assert(ctx.baFicheHtml('poste_solvant').includes('ED 6049 : édition de 12/2025') && ctx.baFicheHtml('poste_solvant').includes('§ 4.1'), 'ED 6049 2025');
  const ancien = Object.assign({}, ctx.BA_EDITIONS['6049']); ctx.BA_EDITIONS['6049'].lue = '03/2009';
  assert(ctx.baFicheHtml('poste_solvant').includes('édition plus récente en ligne (12/2025)'), 'édition ancienne signalée');
  ctx.BA_EDITIONS['6049'] = ancien;
  assert(!ctx.baFicheHtml('sorbonnes').includes('édition plus récente') && ctx.baFicheHtml('sorbonnes').includes('ED 795 : édition de 03/2009'), 'ED 795 à jour');
  // Guides sur l’appareil : numéro tiré du nom du fichier, renvoi, page
  eq(['ED 795 Guide pratique de ventilation n°18.pdf', 'ED750 Guide.pdf', 'TI-ED-6120.pdf', 'Guide sans numéro.pdf', 'PRED 12.pdf'].map(ctx.gilNumDuNom).join(','), '795,750,6120,,', 'numéros');
  eq(JSON.stringify(ctx.gilCible(', § 4.2.1 (réseaux)')), '{"titre":"4.2.1"}', '§');
  eq(JSON.stringify(ctx.gilCible(', tableau III')), '{"mot":"tableau III"}', 'tableau');
  eq(JSON.stringify(ctx.gilCible(', ch. 4 (box de préparation)')), '{"mot":"box de préparation","titre":"4"}', 'chapitre');
  const pages = ['Sommaire\n4.1. Généralités 9\n4.2. Débits 10\n4.2.1. Captage 11\n5. Contrôle 14', 'Préambule, voir § 4.2.1.', 'texte\n4.2.1. Captage des gaz\nTableau III vitesses', '4.2.1.2. Autre'];
  eq(ctx.gilPageDuTexte(pages, ctx.gilCible('§ 4.2.1')), 3, 'titre après le sommaire');
  eq(ctx.gilPageDuTexte(pages, ctx.gilCible('tableau III')), 3, 'tableau');
  eq(ctx.gilPageDuTexte(pages, ctx.gilCible('§ 9.9')), 1, 'introuvable : page 1');
  // Liens : vers l’appareil si le guide y est, sinon inrs.fr ; ED 651 lié seulement s’il est sur l’appareil
  ctx.localStorage.setItem('aeration_guides_index_v1', JSON.stringify([{ num: '651', nom: 'ED 651.pdf' }]));
  const tts = ctx.baFicheHtml('tts');
  assert(tts.includes("gilLien(event,'651',', tableau V')") && tts.includes('ED 651 📖'), 'ED 651 sur l’appareil');
  ctx.localStorage.removeItem('aeration_guides_index_v1');
  const tts2 = ctx.baFicheHtml('tts');
  assert(!tts2.includes("gilLien(event,'651'") && !tts2.includes('refINRS=ED%20651') && tts2.includes("gilLien(event,'6008'") === tts2.includes('ED 6008 ↗'), 'ED 651 sans lien en ligne');
});

test('v2.71 : sources liées partout, recherche dans le guide, dossier entier avec l’édition la plus récente', ctx => {
  // Sources de la FAQ, des cas tranchés de la fiche et d’« Où mesurer » : même lien que la Base aération
  ctx.state.faqRecherche = 'sorbonne'; ctx.state.faqTheme = ''; ctx.state.rechDepuis = false;
  const faq = ctx.renderFaq();
  assert(faq.includes("glLien(event,'795'") || faq.includes("gilLien(event,'795'"), 'FAQ : lien ED 795');
  ctx.state.faqRecherche = '';
  ['js/ou-mesurer.js', 'js/subjectivite.js', 'js/faq.js'].forEach(f => assert(/baSourceHtml\((fiche\.source|c\.source)/.test(fs.readFileSync(path.join(APP, f), 'utf8')), f + ' : source liée'));
  // Recherche d’un mot : accents, majuscules et coupures de ligne ignorés
  const textes = ['Sommaire', 'La dépres-\nsion du LOCAL', 'vitesse de 0,4  m/s en tout point', 'Dépression'];
  eq(ctx.gilPagesAvec(textes, 'depression').join(','), '2,4', 'mot coupé en fin de ligne');
  eq(ctx.gilPagesAvec(textes, '0,4 m/s').join(','), '3', 'valeur');
  eq(ctx.gilPagesAvec(textes, 'x').length, 0, 'une lettre : rien');
  // Dossier entier : un PDF par guide, l’édition la plus récente, « Ancienne édition » toujours après
  const f = (name, dossier) => ({ name, webkitRelativePath: 'GUIDES PAR INSTALLATIONS/' + dossier + '/' + name, size: 1 });
  const dossier = [
    f('ED 6049 (2009) Poste.pdf', 'POSTE MANUEL SOLVANT/Ancienne édition'),
    f('ED 6049 (2025) Postes.pdf', 'POSTE MANUEL SOLVANT'),
    f('ED 795 Sorbonnes.pdf', 'SORBONNE'), f('Formation aération.pdf', 'DIVERS'), f('notes.docx', 'DIVERS'),
    f('ED 928 Cabines poudre.pdf', 'CABINE DE PEINTURE/Ancienne édition'), f('ED 928 (2019) Cabines.pdf', 'CABINE DE PEINTURE')
  ];
  [dossier, dossier.slice().reverse()].forEach((l, k) => {
    const t = ctx.gilChoisir(l, []);
    eq(Object.keys(t.choisis).sort().join(','), '6049,795,928', 'un par guide ' + k);
    eq(t.choisis['6049'].name + ' | ' + t.choisis['928'].name, 'ED 6049 (2025) Postes.pdf | ED 928 (2019) Cabines.pdf', 'édition récente ' + k);
    eq(t.ignores.join(','), 'Formation aération.pdf', 'PDF sans numéro signalé, autres fichiers ignorés ' + k);
  });
  const deja = [{ num: '6049', nom: 'ED 6049 (2025) Postes.pdf', chemin: 'GUIDES PAR INSTALLATIONS/POSTE MANUEL SOLVANT/ED 6049 (2025) Postes.pdf' }];
  const t2 = ctx.gilChoisir([{ name: 'ED 6049 (2009) Poste.pdf', size: 1 }], deja);
  assert(!t2.choisis['6049'] && t2.ecartes.length === 1, 'jamais une édition plus ancienne que celle de l’appareil');
  assert(ctx.gilChoisir([{ name: 'ED 795 nouveau.pdf', size: 1 }], [{ num: '795', nom: 'ED 795.pdf' }]).choisis['795'], 'même édition : le nouveau fichier remplace');
});

test('v2.72 : types cochés sans installation, fiche qui ne saute plus, pavé, critère CTA en « ce qui manque »', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  // Types cochés sans installation : comptés dans le reste à faire, une ligne en Fin de mission et au Bilan
  eq(ctx.vbTypesVides(m).length, 0, 'démo : tous les types ont une installation');
  m.typesSelectionnes = m.typesSelectionnes.concat(['sanitaires', 'cta']).filter((t, i, a) => a.indexOf(t) === i);
  m.installations.sanitaires = []; m.installations.cta = [];
  ctx.state._rendu = null;
  const e = ctx.vbEtatCalcul(m);
  eq(e.typesVides.map(t => t.id).sort().join(','), 'cta,sanitaires', 'types vides');
  const h = ctx.finMissionHtml(m, e);
  assert(h.includes('Sanitaires, CTA : cochés, aucune installation') || h.includes('CTA, Sanitaires : cochés, aucune installation'), 'ligne en Fin de mission');
  assert(h.includes("add-installation-picker") && !h.includes('Terrain terminé'), 'mène à « Ajouter une installation »');
  ctx.state.view = 'bilan';
  assert(ctx.renderBilan().includes('aucune installation'), 'Bilan');
  const p = ctx.renderAddInstallationPicker();
  assert(p.includes('Aucune installation pour l’instant') && p.includes('Changer les types contrôlés'), 'écran Ajouter : type vide signalé, décocher possible');
  // Suggestions gardées à leur place une fois touchées
  const bat = ctx.getInstallationType('bureaux').fields.find(f => f.key === 'batiment');
  const inst = m.installations.bureaux[0], b = inst.data.batiment;
  const hb = ctx.gwBigText('bureaux', bat, inst);
  assert(hb.includes('gs-chip choisi') && hb.includes(ctx.escapeHtml(b)), 'bâtiment choisi gardé dans la rangée');
  const date = ctx.getInstallationType('bureaux').fields.find(f => ctx.isVisitDateField(f));
  if (date) {
    const d = { data: Object.assign({}, inst.data, { [date.key]: ctx.todayFr() }) };
    assert(ctx.gwBigText('bureaux', date, d).includes('today-fait'), '« Aujourd’hui » gardé, grisé');
  }
  eq(ctx.fieldHint('required-filled'), ctx.fieldHint('required-empty'), 'case vide ou remplie : même hauteur');
  // Pavé : barre d’avis effacée pendant la frappe
  const css = fs.readFileSync(path.join(APP, 'js/main.css'), 'utf8');
  assert(/body\.pave-ouvert \.fpg-barre \{ display: none; \}/.test(css), 'barre d’avis masquée pendant la frappe');
  // « Seulement ce qui manque » : l’avis de la CTA garde son critère calculé
  eq(ctx.SM_AIDES.avis.join(','), 'avis_critere', 'critère CTA montré avec l’avis');
});

test('v2.73 : « un autre à la suite » ne reprend jamais une valeur de référence, « Dupliquer » garde tout', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const t = ctx.getInstallationType('cta');
  const refs = t.fields.filter(f => ctx.gwChampReference(f)).map(f => f.key);
  assert(refs.indexOf('neuf_reference') !== -1 && refs.indexOf('souf_reference') !== -1, 'références de la CTA : ' + refs.join(','));
  const l = m.installations.cta;
  l[0].data.neuf_reference = '3500'; l[0].data.souf_reference = '4000'; l[0].data.neuf_diametre_cote1 = '60';
  ctx.duplicateInstallation('cta', 0, true); // « Terminé, un autre à la suite »
  const suite = l[1].data;
  assert(!suite.neuf_reference && !suite.souf_reference, 'référence reprise à la suite : ' + suite.neuf_reference + ' / ' + suite.souf_reference);
  eq(suite.neuf_diametre_cote1, '60', 'dimensions toujours reprises');
  ctx.duplicateInstallation('cta', 0); // « Dupliquer », geste volontaire
  eq([l[1].data.neuf_reference, l[1].data.souf_reference].join('/'), '3500/4000', 'Dupliquer garde les références');
  // Tous les types : aucune valeur de référence reprise à la suite
  ctx.INSTALLATION_TYPES.filter(x => x.implemented && (m.installations[x.id] || []).length).forEach(x => {
    const ty = ctx.getInstallationType(x.id), src = m.installations[x.id][0];
    ty.fields.filter(f => ctx.gwChampReference(f)).forEach(f => { src.data[f.key] = '123'; });
    if (x.id === 'recyclage') src.data.efficacite_constructeur = '99 %';
    ctx.duplicateInstallation(x.id, 0, true);
    const c = m.installations[x.id][1].data;
    if (x.id === 'recyclage') assert(!c.efficacite_constructeur, 'efficacité constructeur reprise');
    ty.fields.filter(f => ctx.gwChampReference(f)).forEach(f => assert(!c[f.key], x.id + ' : ' + f.key + ' repris'));
  });
});

test('v2.74 : dupliquer, au choix de ce qu’on reprend (groupes, mémoire, jamais une mesure)', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  // Bureau : emplacement, dimensions (volume), configuration ; les débits mesurés jamais proposés
  const b = m.installations.bureaux[0];
  Object.assign(b.data, { batiment: 'Bât A', niveau: 'R+1', volume: '75', effectif: '3', type_ventilation: 'Soufflage', debit_soufflage: '120' });
  const cl = ctx.rchClasser('bureaux', b.data);
  assert(cl.emplacement.indexOf('batiment') !== -1 && cl.emplacement.indexOf('niveau') !== -1, 'emplacement');
  assert(cl.dimensions.indexOf('volume') !== -1, 'volume dans les dimensions');
  assert(cl.configuration.indexOf('type_ventilation') !== -1, 'type de ventilation dans la configuration');
  const tous = [].concat(...Object.values(cl));
  assert(tous.indexOf('debit_soufflage') === -1 && tous.indexOf('reference_local') === -1, 'mesure ou nom proposés');
  // Sanitaires : lavabos et WC dans les dimensions
  const san = ctx.rchClasser('sanitaires', {});
  assert(['lavabos', 'wc_urinoirs', 'douches'].every(k => san.dimensions.indexOf(k) !== -1), 'équipements des sanitaires : ' + san.dimensions.join(','));
  // CTA : références à part, constats à part, jamais une vitesse ni un avis
  const cta = ctx.rchClasser('cta', {});
  assert(cta.references.indexOf('neuf_reference') !== -1 && cta.references.indexOf('souf_reference') !== -1, 'références CTA');
  assert(cta.constats.indexOf('batterie_froide') !== -1, 'constat CTA');
  const toutCta = [].concat(...Object.values(cta));
  assert(!toutCta.some(k => k !== 'mesure_debit' && /vitesse|^avis|critere|temperature|pression_statique|_debit$|^neuf_debit|^souf_debit/.test(k)), 'mesure ou avis proposés : ' + toutCta.filter(k => /vitesse|avis|debit/.test(k)).join(','));
  // Aucun type : un champ apparié N-1 (mesure de l’année) proposé
  ctx.INSTALLATION_TYPES.filter(t => t.implemented).forEach(t => {
    const n1 = ctx.n1PairedFieldKeys(t.id), c = ctx.rchClasser(t.id, {});
    [].concat(...Object.values(c)).forEach(k => assert(!n1[k], t.id + ' : mesure ' + k + ' proposée'));
  });
  // Cases par défaut : références et constats décochés ; mémoire des seuls groupes sans risque
  ctx.localStorage.removeItem(ctx.RCH_MEMO_CLE);
  const c0 = ctx.rchCochesInitiales('cta');
  assert(c0.emplacement && c0.configuration && c0.dimensions && !c0.references && !c0.constats, 'cases par défaut');
  const l = m.installations.cta;
  Object.assign(l[0].data, { batiment: 'Bât A', neuf_diametre_cote1: '60', neuf_reference: '3500', batterie_froide: 'Satisfaisant', reference_equipement: 'CTA 7' });
  ctx.state.currentTypeId = 'cta'; ctx.state.currentInstIndex = 0;
  ctx.state.rch = { typeId: 'cta', idx: 0, mode: 'suite', coches: { emplacement: true, configuration: true, dimensions: false, references: true, constats: true }, n: 5 };
  const h = ctx.rchHtml();
  assert(h.includes('Reprendre de CTA 7') && h.includes('Valeurs de référence') && h.includes('Les mesures ne sont jamais reprises'), 'feuille');
  const avant = l.length;
  ctx.rchCreer();
  eq(l.length, avant + 1, 'une CTA de plus');
  const n = l[1].data;
  eq([n.batiment, n.neuf_reference, n.batterie_froide, n.reference_equipement].join('|'), 'Bât A|3500|Satisfaisant|CTA 8', 'cases cochées reprises, numéro suivant');
  assert(!n.neuf_diametre_cote1, 'dimensions décochées : non reprises');
  const c1 = ctx.rchCochesInitiales('cta');
  assert(!c1.dimensions && c1.emplacement && !c1.references && !c1.constats, 'mémoire : dimensions décochées retenues, références et constats jamais retenus');
  // Série : nombre choisi, mêmes cases
  const bl = m.installations.bureaux, nb = bl.length;
  b.data.reference_local = 'Bureau 101';
  ctx.gsDupliquerSerie('bureaux', 0, 3, ctx.rchCles('bureaux', b.data, { emplacement: true, configuration: false, dimensions: true, references: false, constats: false }));
  eq(bl.length, nb + 3, 'trois copies');
  eq([bl[1].data.reference_local, bl[1].data.volume, bl[1].data.batiment, bl[1].data.type_ventilation || ''].join('|'), 'Bureau 102|75|Bât A|', 'série : dimensions et emplacement, pas la configuration');
  // Les boutons ouvrent la feuille
  assert(/rchDemander\(/.test(fs.readFileSync(path.join(APP, 'js/site-overview.js'), 'utf8')) && /rchDemander\(typeId, idx, 'copie'\)/.test(fs.readFileSync(path.join(APP, 'js/premium.js'), 'utf8')), 'Dupliquer ouvre la feuille');
});

test('documents du site v2.63 : jamais dans le rapport, suivent la mission', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const it = ctx.overviewOrderedItems(m)[0];
  m.docsTechnicien = [{ id: 'ds_essai', nom: 'Plan de prévention ZORGLUB', source: 'pdf', pages: ['ph_ds1', 'ph_ds2'], instIds: [it.inst.id] }];
  // Rapport : ni la liste des documents joints, ni l'annexe, ni le texte du rapport ne le citent
  eq(ctx.docsPourRapport(m).filter(d => d.id === 'ds_essai').length, 0, 'hors des documents du rapport');
  const dd = JSON.stringify(ctx.pdfBuildRapportDocDefinition(m));
  assert(dd.indexOf('ZORGLUB') < 0 && dd.indexOf('ph_ds1') < 0, 'absent du rapport');
  eq(ctx.photosDeLaMission(m).filter(p => p.id === 'ph_ds1').length, 0, 'absent du zip des photos');
  // Pages protégées et exportées avec la mission
  const ids = ctx.docsPhotoIds(m);
  assert(ids.indexOf('ph_ds1') >= 0 && ids.indexOf('ph_ds2') >= 0, 'pages suivies (export, nettoyage)');
  // Lié à l'installation : visible depuis sa fiche
  eq(ctx.docsSiteDe(m, it.inst).length, 1, 'document lié à la fiche');
  // Visite suivante : repris, rattaché à la nouvelle installation, marqué « visite précédente »
  const n1 = ctx.createMissionFromPreviousSite(m);
  eq(n1.docsTechnicien.length, 1, 'repris');
  assert(n1.docsTechnicien[0].precedente === true, 'marqué visite précédente');
  const nouvelle = ctx.overviewOrderedItems(n1).filter(x => n1.docsTechnicien[0].instIds.indexOf(x.inst.id) >= 0);
  eq(nouvelle.length, 1, 'rattachement remis sur la nouvelle installation');
  // Fichier reçu d'un tiers : identifiants douteux retirés
  const sale = { docsTechnicien: [{ id: 'x"onclick', pages: [] }, { id: 'ds_ok', nom: 'A', pages: ['ph_1', 'bad id"'], instIds: [] }] };
  ctx.docsNormaliser(sale);
  eq(sale.docsTechnicien.length, 1, 'id douteux retiré');
  eq(sale.docsTechnicien[0].pages, ['ph_1'], 'page douteuse retirée');
  // Fusion avec le fichier d'un collègue
  const cible = { docsTechnicien: [] };
  ctx.docsFusionner(cible, m);
  eq(cible.docsTechnicien.length, 1, 'fusion');
  ctx.state.missions = [];
});

test('sur site v2.62 : installation la plus proche, temps restant, légende des photos', ctx => {
  const m = loadDemo(ctx);
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const items = ctx.overviewOrderedItems(m);
  // La démo est presque finie : trois fiches sont déclarées « à faire » pour l'essai
  const statut = ctx.installationStatus;
  ctx.installationStatus = (t, inst) => inst.data._essaiAFaire ? { state: 'todo' } : statut(t, inst);
  items.slice(0, 3).forEach(it => { it.inst.data._essaiAFaire = true; });
  const aFaire = items.filter(it => ctx.installationStatus(it.type, it.inst).state !== 'done');
  assert(aFaire.length >= 3, 'au moins 3 fiches à faire');
  // Plus proche sur le plan : A en (0.1, 0.1), B loin (0.9, 0.9), C tout près (0.15, 0.1)
  const [A, B, C] = aFaire;
  A.inst.data._plan = { id: 'p1', x: 0.1, y: 0.1 };
  B.inst.data._plan = { id: 'p1', x: 0.9, y: 0.9 };
  C.inst.data._plan = { id: 'p1', x: 0.15, y: 0.1 };
  const proche = ctx.procheSuivanteSurPlan(items, A);
  assert(proche && proche.inst === C.inst, 'la plus proche est C');
  C.inst.data._plan.id = 'p2';
  assert(ctx.procheSuivanteSurPlan(items, A).inst === B.inst, 'autre plan ignoré');
  delete A.inst.data._plan;
  eq(ctx.procheSuivanteSurPlan(items, A), null, 'sans épingle : ordre de la liste');
  ctx.state.currentTypeId = A.type.id; ctx.state.currentInstIndex = A.idx;
  const suiv = ctx.nextInstallationTarget(A.type.id);
  assert(suiv && !suiv.proche, 'sans épingle : suivante de la liste');
  // Temps restant : 5 fiches terminées aujourd'hui toutes les 10 min, avec une pause de 2 h comptée 45 min
  const faites = items.filter(it => ctx.installationStatus(it.type, it.inst).state === 'done');
  const maintenant = new Date(2026, 11, 14, 16, 0).getTime(), mn = 60000;
  faites.forEach(it => { it.inst.data._termine = maintenant - 30 * 24 * 60 * mn; }); // un autre jour : ignorées
  eq(ctx.rythmeRestant(m, maintenant), null, 'aucune fiche aujourd’hui : pas d’estimation');
  const heures = [0, 10, 20, 140, 150].map(x => maintenant - 200 * mn + x * mn);
  faites.slice(0, 5).forEach((it, i) => { it.inst.data._termine = heures[i]; });
  const r = ctx.rythmeRestant(m, maintenant);
  const attendu = (10 + 10 + 45 + 10) / 4 * mn * r.restantes;
  eq(Math.round(r.ms), Math.round(attendu), 'rythme moyen, pause plafonnée');
  eq(ctx.rythmeFormat(100 * mn), '1 h 40', 'format');
  // Légende : bâtiment · niveau · installation · date, sans le numéro de photo
  const photos = ctx.photosDeLaMission(m);
  if (photos.length) {
    const l = photos[0].legende;
    assert(l && !/ – \d+$/.test(l) && l.indexOf(' · ') > 0, 'légende : ' + l);
  }
  ctx.state.missions = [];
});

// ————————————————————————————————————————————
// Audit du 2026-12-24 : effacer ou corriger une saisie, pas seulement bien la remplir
// ————————————————————————————————————————————

test('audit : une mesure effacée ou « / » efface aussi son résultat et son avis (tous les types)', ctx => {
  const m = JSON.parse(fs.readFileSync(path.join(APP, 'assets/demo/mission-demo-complete.json'), 'utf8')).mission;
  ctx.normalizeMission(m);
  let essais = 0; const restes = new Set();
  ctx.INSTALLATION_TYPES.forEach(t => (m.installations[t.id] || []).forEach(inst => {
    const calcules = t.fields.filter(f => f.type === 'computed').map(f => f.key);
    t.fields.forEach(f => {
      const v = inst.data[f.key];
      if (f.type !== 'number' && f.type !== 'grid') return;
      if (v === undefined || v === '') return;
      ['', '/'].forEach(vide => {
        const a = { id: 1, data: clone(inst.data) };
        a.data[f.key] = f.type === 'grid' ? [[vide]] : vide;
        const b = clone(a); // même fiche, calculs repartis de zéro : ce qui doit s'afficher
        calcules.concat(Object.keys(b.data._auto || {}).filter(k => k !== f.key)).forEach(k => { delete b.data[k]; });
        delete b.data._auto;
        ctx.applyCalculations(t.id, a); ctx.applyCalculations(t.id, b); essais++;
        calcules.forEach(k => { if ((a.data[k] || '') !== (b.data[k] || '')) restes.add(t.id + ' : ' + f.key + ' « ' + vide + ' » laisse ' + k + ' = ' + a.data[k]); });
      });
    });
  }));
  eq([...restes].slice(0, 5), [], restes.size + ' résultats périmés');
  assert(essais > 300, 'essais : ' + essais);
  return essais + ' effacements';
});

test('audit : saisie à la main gardée, valeur calculée effacée (cabines, bras)', ctx => {
  const cab = { data: { type_cabine: 'Fosse', longueur_cabine: '5', v1_mesuree: '0,4' } };
  ctx.applyCalculations('cabines_peinture', cab);
  eq(cab.data.v1_mesuree, '0,4', 'vitesse tapée gardée'); eq(cab.data.debit_mesure, '7200', 'débit calculé');
  cab.data.v1_mesuree = '/'; ctx.applyCalculations('cabines_peinture', cab);
  eq(cab.data.debit_mesure, '', 'débit calculé effacé'); eq(cab.data.v1_mesuree, '/', '« / » gardé');
  cab.data.debit_mesure = '6800'; ctx.applyCalculations('cabines_peinture', cab);
  eq(cab.data.debit_mesure, '6800', 'débit tapé gardé'); assert(!cab.data._auto, 'plus rien de calculé');
  const bras = { data: { conditions_dispersion: 'Emission à faible vitesse en air modérément calme' } };
  ctx.applyCalculations('bras_aspiration', bras); eq(bras.data.vitesse_captage, '0.5');
  bras.data.conditions_dispersion = 'Gaz et vapeurs'; ctx.applyCalculations('bras_aspiration', bras);
  eq(bras.data.vitesse_captage, '', 'vitesse imposée par l’ancienne condition retirée');
});

test('audit : nombres tapés à la française', ctx => {
  [['1 200', 1200], ['1\u00a0200', 1200], ['1\u202f200,5', 1200.5], ['12 345 678', 12345678], ['1.200,5', 1200.5], ['1 200 m³/h', 1200],
    ['-1 200', -1200], ['1,2', 1.2], ['0.35', 0.35], ['1.200', 1.2], ['7 à 10', 7], ['22', 22], ['5 m/s', 5]].forEach(x => eq(ctx.num(x[0]), x[1], '« ' + x[0] + ' »'));
  ['', '/', '-', 'NC', '12 34', '1 2'].forEach(x => assert(isNaN(ctx.num(x)), '« ' + x + ' » n’est pas un nombre'));
  const base = { forme_section: 'Circulaire', diametre_cote1: '30', vitesse_mode: 'Valeur directe', vitesse: '1' };
  ['1200', '1 200', '1\u00a0200'].forEach(r => eq(calc(ctx, 'extracteur', Object.assign({ valeur_reference_recommandee: r }, base)).avis_constructeur, 'Non Satisfaisant', 'référence ' + r));
  eq(calc(ctx, 'bureaux', { type_local: 'Bureaux', effectif: '10', type_ventilation: 'Soufflage', debit_total_mesure: '1 200' }).avis,
    calc(ctx, 'bureaux', { type_local: 'Bureaux', effectif: '10', type_ventilation: 'Soufflage', debit_total_mesure: '1200' }).avis, 'bureau');
  // Une mesure illisible reste signalée, « 1 200 » ne l'est plus
  const f = { key: 'debit_total_mesure', label: 'Débit (m³/h)', type: 'number' };
  assert(ctx.plausibilityIssue(f, '12 34') && !ctx.plausibilityIssue(f, '1 200'), 'contrôle de la saisie');
});

test('audit : référence de transport non chiffrée = pas de verdict', ctx => {
  const avis = r => calc(ctx, 'hottes', { mesures_choisies: ['Vitesse de transport'], vt_type_polluant: 'Fumées', vt_mesuree: '9', vt_reference: r }).avis_vt;
  eq(['', '/'].map(avis), ['Satisfaisant', 'Satisfaisant'], 'sans référence : plage INRS');
  eq(['-', 'aucune', 'NC'].map(avis), Array(3).fill('Impossible de se prononcer'));
  eq(avis('20'), 'Non Satisfaisant');
});

test('audit : fusion, une fiche avec photo que personne n’a touchée n’est pas un conflit', ctx => {
  const A = loadDemo(ctx), h = A.installations.hottes[0].data;
  Object.keys(A.installations).forEach(t => A.installations[t].forEach((i, n) => { i.data._mod = 1000 + n; }));
  h.photo = [{ id: 'ph_1' }];
  const B = clone(A);
  B.installations.hottes[0].data.photo = [{ id: 'ph_9', src: 'ph_1' }]; // identifiant renouvelé à l'import
  const r = ctx.mergeMissionInto(A, B);
  eq([r.ajoutees, r.misesAJour, r.conflits.length], [0, 0, 0]); eq(h.photo, [{ id: 'ph_1' }], 'photo d’ici gardée');
  // Annotée par le collègue : c'est une autre image
  B.installations.hottes[0].data.photo[0].v = 5; B.installations.hottes[0].data._mod = 9000;
  eq(ctx.mergeMissionInto(A, B).misesAJour, 1, 'photo annotée reprise');
});

test('audit : fusion, aller-retour d’un fichier : seules les vraies doubles saisies sont signalées', ctx => {
  const A = loadDemo(ctx);
  Object.keys(A.installations).forEach(t => A.installations[t].forEach(i => { i.data._mod = 1000; }));
  const B = clone(A);
  B._recu = { de: ctx.appareilId(), t: 2000, ici: 502000 }; // horloge du collègue en avance
  const [c0, c1, c2] = [0, 1].map(i => A.installations.bureaux[i]).concat([A.installations.cta[0]]);
  const b = x => Object.values(B.installations).flat().find(i => i.id === x.id);
  b(c0).data.commentaire = 'Collègue'; b(c0).data._mod = 503000;       // lui seul
  c1.data.commentaire = 'Moi'; c1.data._mod = 3000;                    // moi seul
  c2.data.observation = 'Moi'; c2.data._mod = 4000; b(c2).data.observation = 'Lui'; b(c2).data._mod = 504000; // les deux
  const r = ctx.mergeMissionInto(A, B);
  eq([c0.data.commentaire, c1.data.commentaire], ['Collègue', 'Moi']);
  eq(r.conflits.length, 1, 'un seul vrai conflit');
  eq(ctx.importOrigine({ _exportDate: 'x', _appareil: 'a' }), null, 'date illisible');
});

test('audit : fusion, une installation supprimée ne revient pas', ctx => {
  const A = loadDemo(ctx); ctx.state.missions = [A]; ctx.state.currentMissionId = A.id;
  const B = clone(A), n = A.installations.hottes.length, parti = A.installations.hottes[0];
  ctx.deleteInstallation('hottes', 0);
  let r = ctx.mergeMissionInto(A, clone(B));
  eq([A.installations.hottes.length, r.supprimees, r.ajoutees], [n - 1, 1, 0]);
  assert(/non remise/.test(ctx.mergeReportText(r)), 'dit dans le bilan');
  // Le collègue y a travaillé depuis : elle revient
  const B2 = clone(B); B2.installations.hottes[0].data._mod = Date.now() + 1000;
  r = ctx.mergeMissionInto(A, B2); eq([A.installations.hottes.length, r.ajoutees], [n, 1]);
  // Supprimée par le collègue : gardée ici, mais signalée
  const C = clone(B); C._supprimees = {}; C._supprimees[parti.id] = 1; C.installations.hottes.splice(0, 1);
  r = ctx.mergeMissionInto(A, C); eq([A.installations.hottes.length, r.supprimeesAilleurs.length], [n, 1]);
  // Annuler la suppression l'oublie
  ctx.deleteInstallation('hottes', 0); ctx.performUndo(); assert(!(A._supprimees || {})[parti.id] || !Object.keys(A._supprimees).includes(String(A.installations.hottes[0].id)), 'annulation');
});

test('audit : fusion, les réglages du collègue sont repris', ctx => {
  const A = loadDemo(ctx), B = clone(A), ids = A.installations.bureaux.map(i => i.id);
  Object.assign(B, { groupes: [{ id: 'g1', nom: 'Réseau A', membres: [ids[0], ids[1]], ref: '1200', grandeur: '' }], contreVisite: { affaire: 'X' }, ordreBatiments: ['B', 'C'],
    revisions: [{ nature: 'Version initiale', date: '01/12/2026', chrono: '' }], _materiel: { cone: true }, dvr: { actif: true, polluants: { 1: 'CO' }, exclus: {} }, devis: { cta: 2, hottes: 3 }, _mesVerifs: { clefs: true } });
  B.donneesInternes.natureRevision = 'V2';
  A.groupes = [{ id: 'g1', nom: 'Réseau A', membres: [ids[0]], ref: '', grandeur: '' }]; A.ordreBatiments = ['A', 'B']; A.devis = { cta: 1 };
  B.installations.bureaux[0].data._note = 'Clé au poste'; B.installations.bureaux[0].data._journal = [1];
  ctx.mergeMissionInto(A, B);
  eq(A.groupes, [{ id: 'g1', nom: 'Réseau A', membres: [ids[0], ids[1]], ref: '1200', grandeur: '' }]);
  eq([A.contreVisite, A.ordreBatiments, A._materiel, A._mesVerifs, A.devis], [{ affaire: 'X' }, ['A', 'B', 'C'], { cone: true }, { clefs: true }, { cta: 1, hottes: 3 }]);
  eq([A.revisions.length, A.donneesInternes.natureRevision, A.dvr.actif, A.dvr.polluants[1]], [1, 'V2', true, 'CO']);
  eq([A.installations.bureaux[0].data._note, A.installations.bureaux[0].data._journal], ['Clé au poste', undefined], 'note reprise, historique propre à l’appareil');
});

test('audit : fichier piégé, aucun code dans l’appli', ctx => {
  const m = loadDemo(ctx), mal = "1');alert(1);('";
  m.id = '1);alert(1);('; m.installations.hottes[0].id = mal; m.installations.hottes[0].data.photo = [{ id: mal, dataUrl: 'https://exemple.fr/x' }];
  m.installations.hottes[0].data._plaque = mal; m.groupes = [{ id: mal, nom: 'G', membres: [] }];
  const x = ctx.extractMissionFromImportData({ _format: 'AERATION_Mission_JSON', mission: m });
  ctx.normalizeMission(x); ctx.state.missions = [x]; ctx.state.currentMissionId = x.id;
  assert(typeof x.id === 'number', 'identifiant de mission'); assert(!x.installations.hottes[0].data.photo[0].dataUrl, 'adresse retirée');
  ctx.state.currentTypeId = 'hottes'; ctx.state.currentInstIndex = 0;
  const html = ctx.renderHome() + ctx.renderMissionDetail() + ctx.renderInstallationForm() + (ctx.state.groupeOuvert = x.groupes[0].id, ctx.renderGroupes());
  assert(!/alert\(1\)/.test(html), 'code trouvé dans la page');
  eq(ctx.extractMissionFromImportData(null), null); eq(ctx.extractMissionFromImportData({ id: 12, installations: {} }).id, 12, 'identifiant normal gardé');
});

// ———————————————— v3.0 : phrase, une seule page, voix, vue du site ————————————————
test('phrase : une ligne dictée remplit la bonne fiche', ctx => {
  const lire = (s, o) => { const r = ctx.phrAnalyser(s, o); return Object.assign({ typeId: r.typeId, reste: r.reste }, Object.fromEntries(r.valeurs.map(v => [v.key, String(v.v)]))); };
  const cas = [
    ['Bureau 12, bâtiment A, 45 m³, 2 personnes, double flux, soufflage 60, extraction 55', { typeId: 'bureaux', reference_local: 'Bureau 12', batiment: 'Bâtiment A', volume: '45', effectif: '2', type_ventilation: 'Double flux', debit_soufflage: '60', debit_extraction: '55', reste: '' }],
    ['bureau 12 bâtiment A 45 m3 deux personnes double flux soufflage 60 extraction 55 bouches en bon état', { typeId: 'bureaux', effectif: '2', debit_extraction: '55' }],
    ['Sanitaires femme RDC, 3 WC, 2 lavabos, 120 m³/h', { typeId: 'sanitaires', wc_urinoirs: '3', lavabos: '2', debit_mesure: '120' }],
    ['Extracteur E3 toiture, diamètre 250 mm, vitesse 6,2, référence 1 000 m³/h', { typeId: 'extracteur', forme_section: 'Circulaire', diametre_cote1: '25', vitesse: '6.2', valeur_reference_recommandee: '1000' }],
    ['CTA 1 bâtiment C, air neuf 3,2 m/s, soufflage 4,1', { typeId: 'cta', neuf_vitesse: '3.2', souf_vitesse: '4.1' }]
  ];
  cas.forEach(([s, attendu]) => { const r = lire(s); Object.keys(attendu).forEach(k => assert(String(r[k]).replace(',', '.') === String(attendu[k]).replace(',', '.'), s.slice(0, 30) + ' : ' + k + ' = ' + r[k] + ' au lieu de ' + attendu[k])); });
  const n = lire('Bureau 5, 30 m³, demander la clé à l’accueil');
  assert(/clé/.test(n.reste), 'ce qui n’est pas compris doit être rendu, pas avalé : ' + n.reste);
  assert(!lire('Bureau 5, l’an dernier 70').debit_soufflage, 'une valeur de l’an dernier n’est jamais une mesure');
});
test('phrase : une fiche par ligne, le reste dans la note, jamais au rapport', ctx => {
  const m = ctx.createEmptyMission(); ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.view = 'add-installation-picker';
  ctx.state.phrTexte = 'Bureau 1, 30 m³, 1 personne\nBureau 2, 60 m³, 3 personnes, porte bloquée\nHotte H1 labo';
  ctx.phrCreer();
  assert(m.installations.bureaux.length === 2 && m.installations.hottes.length === 1, 'trois fiches attendues');
  const d = m.installations.bureaux[1].data;
  assert(d.volume === '60' && d.effectif === '3' && /porte bloquée/.test(d._note), JSON.stringify(d));
  assert(!Object.keys(d).some(k => k !== '_note' && /porte bloquée/.test(String(d[k]))), 'le reste ne doit être que dans la note');
});
const planche = ctx => {
  const m = loadDemo(ctx); ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.render = () => {}; ctx.window.scrollTo = () => {};
  ctx.openOverviewInstallation = (t, i) => { ctx.state.currentTypeId = t; ctx.state.currentInstIndex = i; ctx.state.view = 'installation-form'; };
  return m;
};
test('une seule page : toucher toutes les cases de la démo ne change aucune donnée', ctx => {
  const m = planche(ctx); let n = 0, types = 0;
  ctx.INSTALLATION_TYPES.forEach(t => (m.installations[t.id] || []).forEach((inst, i) => {
    ctx.openOverviewInstallation(t.id, i); ctx.state.ficheModifiable = ctx.protCle(); if (!i) types++;
    const avant = JSON.stringify(inst.data), h = ctx.renderPlanche(m, t, inst);
    ctx.plEtat().tout = true;
    ctx.plCases(t, inst).forEach(f => { n++; if (f.type === 'photo') return; ctx.plOuvrir(f.key); const d = ctx.plDockHtml(); assert(d.length > 200 && !/undefined|NaN|\[object/.test(d), t.id + '.' + f.key + ' : barre mal formée'); });
    ctx.plReplier();
    assert(!/undefined|NaN|\[object/.test(h), t.id + ' : page mal formée');
    // Toutes les cases obligatoires de la fiche détaillée sont sur la page
    const cles = ctx.plCases(t, inst).map(f => f.key), manque = ctx.verifMissingFields(t, inst).map(x => x.key).filter(k => k && cles.indexOf(k) === -1);
    assert(!manque.length, t.id + ' : absentes de la page : ' + manque);
    assert(JSON.stringify(inst.data) === avant, t.id + ' ' + i + ' : données modifiées sans saisie');
  }));
  assert(types >= 14, types + ' types'); return n + ' cases, ' + types + ' types';
});
test('une seule page : même résultat que la fiche détaillée, rien de tapé n’est perdu', ctx => {
  const m = planche(ctx), inst = m.installations.extracteur[0], fiche = clone(inst);
  ctx.openOverviewInstallation('extracteur', 0); ctx.state.ficheModifiable = ctx.protCle();
  fiche.data.vitesse = '4,5'; ctx.applyCalculations('extracteur', fiche);
  ctx.plOuvrir('vitesse'); ['4', ',', '5'].forEach(ctx.plTouche);
  assert(ctx.plEssai().data.debit_annee_en_cours === fiche.data.debit_annee_en_cours, 'débit montré pendant la frappe');
  assert(inst.data.vitesse !== '4,5', 'rien n’est écrit pendant la frappe');
  ctx.plReplier(); // fermée sans OK
  assert(String(inst.data.vitesse) === '4,5' && inst.data.debit_annee_en_cours === fiche.data.debit_annee_en_cours, 'valeur gardée et recalculée');
  const s = m.installations.sorbonnes[0]; ctx.openOverviewInstallation('sorbonnes', 0); ctx.state.ficheModifiable = ctx.protCle(); ctx.plOuvrir('grille');
  const g = ctx.gwGridMeta(ctx.plDef('grille'), s), c = ctx.gwGridCase(5, g); ctx.plPoint(5); ['0', ',', '6'].forEach(ctx.plTouche); ctx.plPoint(0);
  assert(String(s.data.grille[c.r][c.c]).replace('.', ',') === '0,6', 'point 6 : ' + s.data.grille[c.r][c.c]);
});
test('une seule page : la jauge et l’avis de la fiche disent la même chose', ctx => {
  const m = planche(ctx); let n = 0;
  ctx.INSTALLATION_TYPES.forEach(t => (m.installations[t.id] || []).slice(0, 2).forEach((inst, i) => { ctx.openOverviewInstallation(t.id, i); ctx.plCases(t, inst).filter(f => f.type === 'number').forEach(f => {
    ctx.plLimites(f, inst).forEach(l => {
      if (l.max !== null || !(l.min > 0)) return;
      const avis = v => { const x = clone(inst); x.data[f.key] = String(v); ctx.applyCalculations(t.id, x); return JSON.stringify(Object.keys(x.data).filter(k => /avis|constat|conforme|conclusion/.test(k)).map(k => x.data[k])); };
      n++; assert(avis(l.min * 0.97) !== avis(l.min * 1.03), t.id + '.' + f.key + ' : l’avis ne change pas autour de ' + l.min);
    });
  }); }));
  assert(n >= 10, n + ' limites'); return n + ' limites';
});
test('une seule page : chaque configuration montre toutes ses cases, sans deux noms pareils dans une partie', ctx => {
  const m = planche(ctx), vu = new Set(); let n = 0;
  ctx.INSTALLATION_TYPES.forEach(t => {
    const l = (m.installations[t.id] || []).concat([{ id: 'x', data: {} }]), base = (l[0] || {}).data;
    t.fields.filter(f => ['select', 'toggle'].includes(f.type) && f.options).forEach(f => f.options.forEach(o => l.push({ id: 'y', data: Object.assign({}, base, { [f.key]: o }) })));
    l.forEach(inst => {
      n++;
      ctx.plParties(t, inst).forEach(p => { const noms = {}; p.cases.forEach(f => { const k = ctx.plNomCourt(f); if (noms[k]) vu.add(t.id + ' « ' + k + ' » : ' + noms[k] + ' et ' + f.key); noms[k] = f.key; }); });
      const cles = ctx.plCases(t, inst).map(f => f.key);
      // Valeurs N-1 : reprises du contrôle précédent, jamais demandées
      t.fields.filter(f => ['computed', 'section', 'grid'].indexOf(f.type) === -1 && !/_n1$/.test(f.key) && (!f.showIf || ctx.evalShowIf(f.showIf, inst.data)) && cles.indexOf(f.key) === -1).forEach(f => vu.add(t.id + ' sans ' + f.key));
    });
  });
  assert(!vu.size, [...vu].join(' ; ')); return n + ' configurations';
});
test('voix : une visite dite de bout en bout', ctx => {
  const m = planche(ctx), n0 = m.installations.bureaux.length; ctx.state.view = 'mission-detail';
  ctx.plPhraseSite('Bureau 914, bâtiment A, 45 m³, 2 personnes, double flux', true);
  assert(m.installations.bureaux.length === n0 + 1 && ctx.state.view === 'installation-form', 'fiche créée et ouverte');
  const d = () => m.installations.bureaux[n0].data;
  ctx.plPhrase('soufflage 60 extraction 55', true); assert(d().debit_soufflage === '60' && d().debit_extraction === '55', JSON.stringify(d()));
  assert(/Rien|Reste/.test(ctx.plPhrase('sans ouvrant, 2 bouches, 100 % d’air neuf', true)) && d().nombre_bouches === '2' && d().pourcentage_air_neuf === '100' && d().ouvrant_exterieur === 'Non', JSON.stringify(d()));
  { const lu = s => Object.fromEntries(ctx.phrAnalyser(s, { typeId: 'bureaux', data: { type_ventilation: 'Double flux' }, mission: m }).valeurs.map(x => [x.key, x.v])), x = lu('soufflage 60, extraction 55, 2 bouches en bon état'), y = lu('soufflage 60 bouches en bon état');
    assert(String(x.nombre_bouches) === '2' && /bon/i.test(x.etat_bouches) && String(x.debit_soufflage) === '60', '« 2 bouches en bon état » : ' + JSON.stringify(x));
    assert(!y.nombre_bouches && String(y.debit_soufflage) === '60', '« soufflage 60 bouches en bon état » : ' + JSON.stringify(y)); }
  ctx.plPhrase('non, 80', true); assert(Number(d().nombre_bouches) === 80 || Number(d().pourcentage_air_neuf) === 80, '« non, 80 » corrige la dernière valeur');
  assert(/Annulé/.test(ctx.plPhrase('annule', true)) && d().pourcentage_air_neuf === '100' && d().nombre_bouches === '2', 'annule la correction');
  assert(/Rien à annuler/.test(ctx.plPhrase('annule', true)), 'plus rien à annuler');
  const avant = JSON.stringify(d()); assert(/Pas compris/.test(ctx.plPhrase('le chat est parti dehors', true)) && JSON.stringify(d()) === avant, 'une phrase mal entendue ne change rien');
  const nom = ctx.overviewRowTitle({ type: ctx.getInstallationType('extracteur'), inst: m.installations.extracteur[0], idx: 0 });
  ctx.confirm = () => true; ctx.plPhrase(nom + ', vitesse 12,5', true);
  assert(ctx.state.currentTypeId === 'extracteur' && String(m.installations.extracteur[0].data.vitesse).replace('.', ',') === '12,5', 'nommer une installation l’ouvre et la remplit');
  assert(m.installations.extracteur.length === 1, 'pas de doublon');
});
test('vue du site : jamais en rouge une fiche satisfaisante', ctx => {
  const m = loadDemo(ctx); ctx.state.missions = [m]; ctx.state.currentMissionId = m.id;
  const l = ctx.vsLignes(ctx.relListe(m));
  assert(l.avec.length >= 25, l.avec.length + ' mesures');
  l.avec.forEach(y => { const ns = /non satisfaisant/i.test(y.x.it.status.text); assert((y.etat === 'sous') === (y.ratio < 1 && ns) && (y.etat === 'ok') === (y.ratio >= 1), y.x.cle + ' ' + y.etat); });
  assert(l.avec.some(y => y.etat === 'juste'), 'la démo contient un débit admis sous sa référence');
  return l.avec.length + ' mesures';
});
test('audit : la photo va sur la fiche où elle a été prise, un échec est dit', async ctx => {
  const m = ctx.createEmptyMission(); m.installations.hottes = [{ id: 1, data: {} }, { id: 2, data: {} }];
  ctx.state.missions = [m]; ctx.state.currentMissionId = m.id; ctx.state.currentTypeId = 'hottes'; ctx.state.currentInstIndex = 0;
  let lacher; const effacees = [];
  ctx.compressImageFile = () => new Promise(r => { lacher = r; });
  ctx.savePhotoBlob = () => Promise.resolve(); ctx.deletePhotoBlob = id => { effacees.push(id); return Promise.resolve(); }; ctx.photoQualiteVerifier = () => {};
  const pause = () => new Promise(r => setTimeout(r, 5));
  ctx.handleInstallationPhoto('hottes', 'photo', { files: [{}] }); await pause();
  ctx.state.currentInstIndex = 1; lacher({}); await pause(); // passé à la fiche suivante pendant la compression
  eq([(m.installations.hottes[0].data.photo || []).length, (m.installations.hottes[1].data.photo || []).length], [1, 0], 'photo sur la bonne fiche');
  ctx.handleInstallationPhoto('hottes', 'photo', { files: [{}] }); await pause();
  m.installations.hottes.splice(1, 1); lacher({}); await pause(); eq(effacees.length, 1, 'fiche supprimée entre-temps : photo retirée');
  ctx.state.currentInstIndex = 0; ctx.savePhotoBlob = () => Promise.reject(Object.assign(new Error('x'), { name: 'QuotaExceededError' }));
  ctx.handleInstallationPhoto('hottes', 'photo', { files: [{}] }); await pause(); lacher({}); await pause();
  assert(/Mémoire de l’appareil pleine/.test(ctx.__alerts.join()), 'échec dit : ' + ctx.__alerts.join());
});

(async () => {
  let failed = 0, ran = 0;
  const t0 = Date.now();
  if (!FILTER && !PART.length) {
    // Suite entière : jusqu'à huit parties en parallèle, deux cœurs laissés libres (chaque test recharge l'appli, aucun ne dépend d'un autre)
    const N = Math.max(2, Math.min(8, require('os').cpus().length - 2)), codes = await Promise.all(Array.from({ length: N }, (_, i) => new Promise(r => {
      let s = ''; const p = require('child_process').spawn(process.execPath, [__filename, '--part=' + i + '/' + N]);
      p.stdout.on('data', d => { s += d; }); p.stderr.on('data', d => { s += d; });
      p.on('close', c => {
        const bilan = /(\d+)\/(\d+) tests réussis/.exec(s);
        process.stdout.write(s.replace(/\n\d+\/\d+ tests réussis.*\n/, ''));
        if (bilan) { ran += +bilan[2]; failed += bilan[2] - bilan[1]; }
        r(bilan ? c : 2);
      });
    })));
    const incomplet = ran !== tests.length;
    console.log('\n' + (ran - failed) + '/' + tests.length + ' tests réussis en ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s' + (incomplet ? ' — SUITE INCOMPLÈTE' : ''));
    process.exit(incomplet || codes.some(c => c) ? 1 : 0);
  }
  for (const [n, t] of tests.entries()) {
    if (FILTER && !t.name.includes(FILTER)) continue;
    if (PART.length && n % PART[1] !== PART[0]) continue;
    ran++;
    try {
      const note = await t.fn(loadApp());
      console.log('✓ ' + t.name + (typeof note === 'string' ? '  (' + note + ')' : ''));
    } catch (e) {
      failed++;
      console.log('✗ ' + t.name + '\n    ' + (e && e.message || e));
    }
  }
  console.log('\n' + (ran - failed) + '/' + ran + ' tests réussis en ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  process.exit(failed ? 1 : 0);
})();
