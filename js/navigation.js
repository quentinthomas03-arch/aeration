// navigation.js - Navigation d'une mission (v3.1)
//
// Une mission = quatre onglets, dans une barre fixe en bas de l'écran (en haut sur ordinateur) :
//  - Liste   : les installations, leur recherche et trois filtres (js/site-overview.js) ;
//  - Plan    : le plan du site et les installations à placer (js/plans.js) ;
//  - Bilan   : les avis en chiffres (js/ergonomie.js) ;
//  - Rapport : ce qui manque avant le rapport, puis le rapport et tout ce qui sort (ci-dessous).
// Une fiche ouverte, un placement sur le plan ou un écran secondaire n'ont pas la barre : le retour ramène à
// l'onglet d'où l'on vient. En interne, Liste et Plan restent la vue 'mission-detail' (state.overviewMode).
// Rien n'est enregistré ici : ni donnée, ni calcul.

var NAV_ICONE_RAPPORT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>';
var NAV_ONGLETS = [
  { k: 'liste', label: 'Liste', icone: ICONS.list },
  { k: 'plan', label: 'Plan', icone: PLAN_ICON },
  { k: 'bilan', label: 'Bilan', icone: BILAN_ICON },
  { k: 'rapport', label: 'Rapport', icone: NAV_ICONE_RAPPORT }
];

// Onglet affiché, ou null (fiche, écran secondaire, accueil)
function navOnglet() {
  if (state.view === 'mission-detail') return state.overviewMode === 'plan' ? 'plan' : 'liste';
  return state.view === 'bilan' || state.view === 'rapport' ? state.view : null;
}

function navVue(k) {
  if (k === 'plan') { state.view = 'mission-detail'; state.overviewMode = 'plan'; }
  else if (k === 'liste') { state.view = 'mission-detail'; if (state.overviewMode === 'plan' || !state.overviewMode) state.overviewMode = state.navListe || 'batiment'; }
  else state.view = k;
}

// Mémoire de la navigation, propre à une mission : hauteur de chaque onglet, filtre et recherche de la liste et du plan
function navMemoire() {
  if (!state.nav || state.nav.mission !== state.currentMissionId) state.nav = { mission: state.currentMissionId, dernier: 'liste', y: {}, filtres: {} };
  return state.nav;
}

function navAller(k) {
  var avant = navOnglet(), mem = navMemoire();
  state.missionMenuOpen = false; state.navNotes = false;
  if (avant === k) { render(); window.scrollTo(0, 0); return; }
  if (avant) mem.y[avant] = window.scrollY || 0;
  if ((avant || mem.dernier) !== k && (k === 'liste' || k === 'plan')) {
    // Un filtre posé sur la liste ne masque pas les épingles du plan, et inversement
    mem.filtres[k === 'plan' ? 'liste' : 'plan'] = { f: state.overviewFiltre || null, s: state.overviewSearch || '' };
    var x = mem.filtres[k] || { f: null, s: '' };
    state.overviewFiltre = x.f; state.overviewSearch = x.s;
  }
  state.planPlacement = null; state.planFocus = null;
  if (state.sgActif) { state.sgActif = false; state.sgSel = {}; }
  navVue(k);
  render();
  window.scrollTo(0, mem.y[k] || 0);
}

// Écran secondaire (préparation, vérification, textes…) : retour à l'onglet d'où il a été ouvert
function navRetour() { navAller(navMemoire().dernier); }
function navRetourNom() {
  var d = navMemoire().dernier;
  return NAV_ONGLETS.filter(function (o) { return o.k === d; })[0].label;
}
function navRetourHtml(avant) {
  return '<button class="back-btn" onclick="' + (avant || '') + 'navRetour();">' + ICONS.arrowLeft + ' ' + navRetourNom() + '</button>';
}

// Ouvrir une mission depuis l'accueil : toujours sur la liste
function navOuvrirMission(id) {
  state.currentMissionId = id;
  state.nav = null;
  state.overviewFiltre = null; state.overviewSearch = '';
  state.planPlacement = null; state.planMesure = null;
  navVue('liste');
  render();
}

// Bouton retour du téléphone (js/app.js) : ferme d'abord ce qui est ouvert par-dessus l'écran…
function navFermerDessus() {
  if (state.missionMenuOpen || state.navNotes) { state.missionMenuOpen = false; state.navNotes = false; render(); return true; }
  if (state.reglagesOuverts) { state.reglagesOuverts = false; render(); return true; }
  if (state.view === 'installation-form') {
    if (state.ficheMenu) { bsFermerMenuFiche(); return true; }
    if (state.outilFiche || state.ncOuvert || state.noteOuverte) { bsFermerPlus(); return true; }
    if (plAffichee() && state.pl && state.pl.dire) { plDireFermer(); return true; }
  }
  if (state.view === 'mission-detail') {
    if (state.planMesure) { pmFin(); return true; }
    if (state.planPlacement && state.overviewMode === 'plan') { planFinPlacement(); return true; }
    if (state.sgActif) { sgArreter(); return true; }
  }
  return false;
}
// … puis Plan, Bilan et Rapport ramènent à la liste, et la liste à l'accueil
function navReculer() {
  var o = navOnglet();
  if (!o) return false;
  if (o === 'liste') { state.view = 'home'; window.scrollTo(0, 0); render(); }
  else navAller('liste');
  return true;
}

// ————————————————————————————————————————————
// En-tête et barre d'onglets
// ————————————————————————————————————————————

function navInfosTexte(m) {
  var di = m.donneesInternes || {}, si = m.infosSiteIntervention || {}, lieu = [si.siteIntervention, si.ville].filter(Boolean).join(' · ');
  return [di.numeroAffaire ? 'Affaire ' + di.numeroAffaire : '', m.clientSite && missionNom(m) !== m.clientSite ? m.clientSite : '', lieu !== m.clientSite ? lieu : '',
    di.datesIntervention || m.dateControle || '', m.controleur || ''].filter(Boolean).join(' · ');
}

function navEnteteHtml(m) {
  var items = overviewOrderedItems(m), faites = items.filter(function (it) { return it.status.state === 'done'; }).length;
  var infos = navInfosTexte(m), notes = String(m.notesSite || '').trim();
  return '<header class="nav-tete"><div class="nav-tete-ligne">' +
    '<button type="button" class="nav-ic" aria-label="Accueil" onclick="state.missionMenuOpen=false;state.view=\'home\';render();">' + ICONS.arrowLeft + '</button>' +
    '<div class="nav-tete-texte"><h1>' + escapeHtml(missionNom(m)) + '</h1>' + (infos ? '<p class="nav-infos">' + escapeHtml(infos) + '</p>' : '') +
    (items.length ? '<div class="nav-avance"><span class="nav-jauge"><span style="width:' + Math.round(100 * faites / items.length) + '%"></span></span>' +
      '<span><b>' + faites + ' / ' + items.length + '</b> ' + (faites > 1 ? 'terminées' : 'terminée') + '</span>' + rythmeRestantHtml(m) + '</div>' : '') + '</div>' +
    '<button type="button" class="nav-ic' + (notes ? ' nav-point' : '') + '" aria-label="Notes de visite' + (notes ? '' : ' (aucune)') + '" onclick="state.navNotes=true;render();">' + ICONS.clipboard + '</button>' +
    '<button type="button" class="nav-ic" aria-label="Plus d’actions" aria-expanded="' + !!state.missionMenuOpen + '" onclick="state.missionMenuOpen=true;render();">' + MORE_ICON + '</button></div>' +
    (vbPc() ? navBarreHtml(m) : '') + '</header>' +
    (state.missionMenuOpen ? navMenuHtml(m) : '') + (state.navNotes ? navNotesHtml(m) : '');
}

// Pastille de l'onglet Rapport : le nombre de points à régler, une fois toutes les installations commencées
function navBarreHtml(m) {
  var ici = navOnglet(), e = vbEtat(m), pret = e.total && !e.nonCommencees;
  return '<nav class="nav-barre" aria-label="Écrans de la mission">' + NAV_ONGLETS.map(function (o) {
    var n = o.k === 'rapport' && pret ? (e.reste ? '<span class="nav-n">' + (e.reste > 99 ? '99+' : e.reste) + '</span>' : '<span class="nav-n ok">✓</span>') : '';
    return '<button type="button"' + (o.k === ici ? ' class="ici" aria-current="page"' : '') + ' onclick="navAller(\'' + o.k + '\');"><span class="nav-pic">' + o.icone + n + '</span>' + o.label + '</button>';
  }).join('') + '</nav>';
}
function navBarreBasHtml(m) { return vbPc() ? '' : navBarreHtml(m); }

// Après chaque affichage (js/app.js) : l'onglet où revenir, et la place réservée à la barre
function navApresRendu() {
  var o = navOnglet(), m = getCurrentMission();
  if (o && m && !state.planPlacement && !state.planMesure) navMemoire().dernier = o;
  if (o === 'liste') state.navListe = state.overviewMode || 'batiment';
  if (document.body && document.body.classList && document.querySelector) document.body.classList.toggle('avec-onglets', !!document.querySelector('.nav-barre'));
}

// ————————————————————————————————————————————
// Feuilles du bas : menu ⋯ et notes de visite
// ————————————————————————————————————————————

function navFeuilleHtml(titre, fermer, corps) {
  return '<div class="bs-voile" onclick="' + fermer + '"></div><div class="bs-feuille nav-feuille" role="dialog" aria-label="' + titre + '"><div class="bs-poignee"></div><div class="bs-titre">' + titre + '</div>' + corps + '</div>';
}

function navLigne(onclick, icone, label) {
  return '<button type="button" class="home-action-row" onclick="state.missionMenuOpen=false;' + onclick + '"><span class="home-action-row-icon">' + icone + '</span><span class="home-action-row-title">' + label + '</span></button>';
}
function navGroupe(titre, lignes) {
  lignes = lignes.filter(Boolean).join('');
  return lignes ? '<div class="mission-menu-groupe">' + titre + '</div>' + lignes : '';
}

// Ce qui sert à préparer et à mener la visite ; tout ce qui sort de la mission est dans l'onglet Rapport
function navMenuHtml(m) {
  var infos = navInfosTexte(m), nd = docsSite(m).length, ng = groupesMission(m).length;
  return navFeuilleHtml('Mission', 'state.missionMenuOpen=false;render();', (infos ? '<p class="subtitle nav-menu-infos">' + escapeHtml(infos) + '</p>' : '') +
    navGroupe('Mission', [
      navLigne('state.view=\'mission-form\';render();', ICONS.edit, 'Infos mission'),
      navLigne('state.view=\'select-installations\';render();', ICONS.list, 'Sélection des installations'),
      navLigne('state.importListe=null;state.view=\'import-liste\';render();', ICONS.upload, 'Créer les installations par quantités (ou Excel)'),
      navLigne('guideAideEcran(\'' + ({ plan: 'plan', rapport: 'rapport' }[navOnglet()] || 'mission') + '\');', ICONS.play, 'Aide de cet écran (guide)')
    ]) +
    navGroupe('Avant la visite', [
      navLigne('state.view=\'preparation\';render();', ICONS.clipboard, 'Préparer la visite (notes, matériel)'),
      navLigne('state.qc=null;state.qcInfo=\'\';state.view=\'questionnaire\';render();', ICONS.clipboard, 'Questionnaire client'),
      navLigne('state.vrPropositions=null;state.vrInfo=\'\';state.view=\'valeurs-ref\';render();', ICONS.upload, 'Importer les valeurs de référence du client'),
      navLigne('render();imprimerEtiquettesQr();', QR_ICON, 'Imprimer les étiquettes QR'),
      navLigne('state.view=\'ordre-batiments\';render();', ICONS.list, 'Ordre de visite des bâtiments')
    ]) +
    navGroupe('Sur site', [
      navLigne('docsSiteOuvrir(false);', DOC_ICON, 'Documents du site (pour moi, hors rapport)' + (nd ? ' · ' + nd : '')),
      navLigne('render();calculetteOuvrir();', ICONS.calc, 'Calculette'),
      navLigne('state.groupeOuvert=null;state.view=\'groupes\';render();', ICONS.list, 'Groupes de débit (somme d’un réseau)' + (ng ? ' · ' + ng : '')),
      navLigne('navVue(\'liste\');compactModifierPlusieurs();', ICONS.check, 'Modifier plusieurs installations à la fois')
    ]) +
    navGroupe('À plusieurs', [
      navLigne('render();shareOrExportMission(' + m.id + ');', ICONS.share, 'Transférer la mission seule (fichier .json)'),
      navLigne('render();triggerMergeMission();', ICONS.merge, 'Fusionner le travail d’un collègue (.json)')
    ]));
}

function navNotesHtml(m) {
  return navFeuilleHtml('Notes de visite', 'state.navNotes=false;render();',
    '<textarea class="input nav-notes" rows="7" maxlength="2000" aria-label="Notes de visite" placeholder="Accès, clés, nacelle, horaires, contact sur place…" oninput="majNotesSite(this.value);">' + escapeHtml(m.notesSite || '') + '</textarea>' +
    '<p class="subtitle">Enregistrées pendant la frappe. Jamais dans le rapport, reprises l’an prochain.</p>' +
    '<button type="button" class="btn btn-gray" onclick="state.navNotes=false;state.view=\'preparation\';render();">' + ICONS.clipboard + ' Préparer la visite (notes, matériel)</button>');
}

// ————————————————————————————————————————————
// Onglet Rapport : ce qui manque, le rapport, puis tout ce qui sort de la mission
// ————————————————————————————————————————————

function navARevoir(m) { return overviewOrderedItems(m).filter(function (it) { return it.inst.data._aRevoir; }); }

function renderRapport() {
  var m = getCurrentMission();
  if (!m) { state.view = 'home'; return renderHome(); }
  var e = vbEtat(m), revoir = navARevoir(m), ns = overviewOrderedItems(m).filter(function (it) { return bilanCategory(it) === 'bad'; }).length, h = navEnteteHtml(m) + '<div class="nav-corps">';

  if (e.total) {
    h += '<div class="card vb-fin">' + vbPointsHtml(m, e) + '</div>';
    if (revoir.length) h += '<div class="card vb-fin"><div class="vb-titre">' + GS_REVOIR_ICON + ' À revoir (' + revoir.length + ')</div><div class="vb-lignes">' + revoir.map(function (it) {
      return '<button type="button" class="vb-ligne" onclick="openOverviewInstallation(\'' + it.type.id + '\',' + it.idx + ');"><span class="vb-texte"><b>' + escapeHtml(overviewRowTitle(it)) + '</b><br><span class="subtitle">' +
        escapeHtml([it.type.label, it.inst.data.batiment].filter(Boolean).join(' · ')) + '</span></span><span class="vb-fleche">›</span></button>';
    }).join('') + '</div></div>';
    h += '<button type="button" class="btn btn-primary nav-rapport" onclick="exportRapportPdf();">' + ICONS.download + ' Rapport PDF</button>' +
      '<div class="nav-trois"><button type="button" onclick="state.view=\'relire-textes\';render();">' + ICONS.edit + 'Relire les textes</button>' +
      '<button type="button" onclick="envoyerRapport();">' + ICONS.upload + 'Envoyer</button>' +
      '<button type="button" onclick="state.view=\'compte-rendu\';render();">' + ICONS.clipboard + 'Compte rendu signé</button></div>';
  } else h += '<div class="empty-state"><div class="empty-state-icon">' + ICONS.empty + '</div><p>Aucune installation : rien à mettre dans un rapport pour l’instant.</p></div>';

  h += '<div class="card nav-listes">' +
    navGroupe('Contrôler', [
      navLigne('state.view=\'verification-depart\';render();', ICONS.check, 'Vérifier avant de partir'),
      navLigne('state.view=\'relecture\';render();', ICONS.search, 'Relire la mission (relecture)')
    ]) +
    navGroupe('Autres documents', [
      navLigne('render();exportSyntheseBatiments();', ICONS.download, 'Synthèse par bâtiment pour le client (PDF à part)'),
      navLigne('render();exportSyntheseExcel();', ICONS.list, 'Exporter la synthèse (Excel)'),
      navLigne('render();exporterPhotosZip();', ICONS.camera, 'Photos de la mission (zip, rangées par bâtiment)'),
      m.dvr && m.dvr.actif ? navLigne('state.view=\'dvr\';render();', ICONS.clipboard, 'Dossier de valeurs de référence') : '',
      rrInstallations(m).length && !rrMissionRecyclageSeule(m) ? navLigne('exportRecyclagePdf(false);', ICONS.download, 'Rapport semestriel du recyclage (PDF)') : ''
    ]) +
    navGroupe('Suites', [
      navLigne('nouvelleVersionRapport();', ICONS.copy, 'Nouvelle version du rapport (V' + ((m.revisions || []).length + 2) + ', annule et remplace)'),
      navLigne('state.view=\'modifs-rapport\';render();', ICONS.list, 'Modifications depuis la version précédente du rapport'),
      navLigne('render();creerContreVisite();', ICONS.copy, 'Créer une contre-visite' + (ns ? ' (' + ns + ' non satisfaisante' + (ns > 1 ? 's' : '') + ')' : ''))
    ]) + '</div>';
  return h + '</div>' + navBarreBasHtml(m);
}

console.log('✓ Navigation par onglets chargée');
