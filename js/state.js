// state.js - État global de l'application Contrôle Aération
// Architecture reprise du projet VLEP Mission

var state = {
  view: 'home',

  // Une "mission" = une visite de contrôle chez un client, contenant des installations de différents types
  missions: [],
  currentMissionId: null,

  // Navigation dans le détail d'une installation
  currentTypeId: null,   // ex: 'hottes'
  currentInstIndex: null, // index de l'installation dans la liste du type
  currentStep: 0,         // étape courante dans un écran de saisie en étapes (ex: assistant sanitaires)

  // Écran de vue d'ensemble du site (js/site-overview.js) — état d'affichage uniquement,
  // jamais persisté avec la mission
  overviewMode: 'batiment',   // 'batiment' | 'type'
  overviewExpanded: {},       // clé de groupe -> replié/déplié (accordéon)
  overviewGroupMode: null,    // mode du groupe ouvert en plein écran ("Voir tout")
  overviewGroupKey: null,
  overviewSearch: '',         // recherche en direct (nom / bâtiment / repère), jamais persistée

  // Annuler la dernière action (js/installations.js scheduleUndo) — un seul niveau, en mémoire,
  // jamais persisté : { message, restore }. restore() est appelé par performUndo().
  undoToast: null,

  // Transfert de mission entre appareils (js/import-export.js) — conflit d'id en attente de
  // résolution (écraser / garder les deux / annuler), jamais persisté
  pendingImport: null
};

// Strictement croissant dans une session : auparavant, des centaines d'installations créées dans la
// même milliseconde (import Rapso, préremplissage N-1) tiraient leur id dans 1000 valeurs seulement,
// d'où des doublons (constaté le 2026-10-03) — l'assistant de saisie reprenait alors l'étape d'une
// autre installation de même id.
var _lastGeneratedId = 0;
function generateId() {
  var id = Date.now() * 1000 + Math.floor(Math.random() * 1000);
  if (id <= _lastGeneratedId) id = _lastGeneratedId + 1;
  _lastGeneratedId = id;
  return id;
}

function escapeHtml(t) {
  if (t === undefined || t === null || t === '') return '';
  return String(t)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function saveData(k, d) {
  try {
    localStorage.setItem(k, JSON.stringify(d));
    if (k === MISSIONS_STORAGE_KEY) state._saisiIci = true; // voir l'écoute « storage » plus bas
    return true;
  } catch (e) {
    // Auparavant avalé silencieusement (audit du 2026-09-18) : un quota localStorage dépassé perdait
    // la dernière saisie sans aucun avertissement, l'app continuant comme si tout était enregistré.
    console.error('[Stockage] Échec de sauvegarde locale :', e);
    if (typeof showStorageErrorBanner === 'function') showStorageErrorBanner();
    return false;
  }
}

var MISSIONS_STORAGE_KEY = 'aeration_missions_v1';

// ⚠️ BUG CORRIGÉ le 2026-10-03 : une sauvegarde illisible (JSON tronqué, mission malformée) était
// ignorée en silence — l'app démarrait vide et la PREMIÈRE saisie écrasait définitivement les
// données d'origine. Désormais le contenu illisible est mis de côté (clé de quarantaine + bouton de
// téléchargement) et, si même cette copie échoue (stockage plein), l'enregistrement reste bloqué
// plutôt que d'écraser la seule copie existante.
function loadData() {
  var raw = null;
  try { raw = localStorage.getItem(MISSIONS_STORAGE_KEY); } catch (e) {}
  if (raw) {
    var parsed = null;
    try { parsed = JSON.parse(raw); } catch (e) {}
    if (Array.isArray(parsed)) state.missions = parsed;
    else quarantineUnreadableMissions(raw);
  }
  var bad = [];
  state.missions = state.missions.filter(function (m) {
    try { normalizeMission(m); return true; } catch (e) {
      console.error('[Stockage] Mission illisible mise de côté :', e);
      bad.push(m);
      return false;
    }
  });
  if (bad.length) quarantineUnreadableMissions(JSON.stringify(bad));
}

function quarantineUnreadableMissions(text) {
  var key = MISSIONS_STORAGE_KEY + '_illisible_' + Date.now();
  state._unreadableMissions = (state._unreadableMissions || '') + text;
  try { localStorage.setItem(key, text); } catch (e) { state._saveBlocked = true; }
  if (typeof showDataAlertBanner === 'function') {
    showDataAlertBanner('unreadable-banner', 'Des données de mission enregistrées sont illisibles' +
      (state._saveBlocked ? ' et l’enregistrement est suspendu pour ne pas les écraser.' : ' : elles ont été mises de côté, sans perte.') +
      ' Téléchargez-les et transmettez le fichier pour récupération.', 'Télécharger', downloadUnreadableMissions);
  }
}

function downloadUnreadableMissions() {
  if (!state._unreadableMissions || typeof downloadBlob !== 'function') return;
  downloadBlob(new Blob([state._unreadableMissions], { type: 'application/json' }), 'aeration-donnees-illisibles-' + Date.now() + '.json');
}

// Deux onglets/fenêtres de l'app ouverts en même temps : chacun garde sa propre copie des missions en
// mémoire, et le dernier qui enregistre écrasait en silence tout ce que l'autre avait saisi. Dès qu'un
// autre onglet enregistre, celui-ci cesse d'enregistrer et demande d'être rechargé.
function ecouteStockage(e) {
  if (e.key !== MISSIONS_STORAGE_KEY || state._staleTab) return;
  // ⚠️ BUG CORRIGÉ (mission jouée en entier, 2026-12-10) : en rechargeant l'appli (bouton « Actualiser »
  // d'une mise à jour…) avec une case active, l'ancienne page enregistre cette case en se fermant et la
  // nouvelle reçoit l'évènement : elle se croyait périmée et refusait tout enregistrement, sans bandeau
  // (app.js pas encore chargé). Rien n'ayant été saisi ici, on relit simplement les données.
  if (!state._saisiIci && e.newValue) {
    loadData();
    if (typeof render === 'function' && document.getElementById('app')) render();
    return;
  }
  state._staleTab = true;
  var bandeau = function () {
    if (typeof showDataAlertBanner !== 'function') { setTimeout(bandeau, 200); return; }
    showDataAlertBanner('stale-tab-banner', 'L’application a enregistré des données dans un autre onglet. ' +
      'Rechargez cette page avant de continuer : ici, plus rien n’est enregistré.', 'Recharger', function () { window.location.reload(); });
  };
  bandeau();
}
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('storage', ecouteStockage);

// Complète les missions sauvegardées avant l'ajout de nouveaux champs (rétrocompatibilité)
// Lignes de la notice ajoutées après l'étude de la réglementation du 2026-12-11, ajoutées aussi aux missions
// existantes (normalizeMission) :
//  - arrêté du 8 octobre 1987, art. 2 b : la consigne d'utilisation comporte un dossier de maintenance (dates et
//    résultats des contrôles périodiques, entretiens et nettoyages, aménagements et réglages) ;
//  - R4222-21 : la consigne d'utilisation « est soumise à l'avis du médecin du travail, du comité social et économique ».
var DOSSIER_MAINTENANCE_LABEL = 'Dossier de maintenance (dates et résultats des contrôles, entretiens, nettoyages, réglages)';
var NOTICE_LIGNES_AJOUTEES = [
  { motif: /dossier de maintenance/i, label: DOSSIER_MAINTENANCE_LABEL, article: 'Arrêté du 8/10/1987, art. 2 b',
    aide: 'Prévu par l’arrêté du 8 octobre 1987, art. 2 b.' },
  { motif: /médecin du travail/i, label: 'Consigne soumise à l’avis du médecin du travail et du CSE', article: 'R4222-21',
    aide: 'R4222-21 : la consigne d’utilisation est soumise à l’avis du médecin du travail et du comité social et économique.' }
];
function noticeLigneAjoutee(n) { return NOTICE_LIGNES_AJOUTEES.filter(function (l) { return l.motif.test(n.label || ''); })[0] || null; }
function noticeLigneNeuve(l) { return { label: l.label, article: l.article, presence: '', commentaire: '' }; }

function normalizeMission(m) {
  var ref = createEmptyMission();
  if (!m.donneesInternes) m.donneesInternes = {};
  if (m.donneesInternes.natureRevision === undefined) m.donneesInternes.natureRevision = ref.donneesInternes.natureRevision;
  if (!m.documentsTransmis) m.documentsTransmis = ref.documentsTransmis;
  if (Array.isArray(m.documentsTransmis.notice)) NOTICE_LIGNES_AJOUTEES.forEach(function (l) {
    if (!m.documentsTransmis.notice.some(function (n) { return l.motif.test(n.label || ''); })) m.documentsTransmis.notice.push(noticeLigneNeuve(l));
  });
  if (!m.descriptionLocaux) m.descriptionLocaux = ref.descriptionLocaux;
  if (!Array.isArray(m.appareilsMesure)) m.appareilsMesure = [];
  // Types ajoutés après la création de la mission (ex. local_specifique, recyclage) : liste vide
  if (!m.installations) m.installations = {};
  INSTALLATION_TYPES.forEach(function (t) { if (!Array.isArray(m.installations[t.id])) m.installations[t.id] = []; });

  // Répare les id d'installation en double hérités de l'ancien generateId (cf. ci-dessus).
  var seenInstIds = {};
  Object.keys(m.installations || {}).forEach(function (typeId) {
    (m.installations[typeId] || []).forEach(function (inst) {
      if (!inst) return;
      if (inst.id === undefined || seenInstIds[inst.id]) inst.id = generateId();
      seenInstIds[inst.id] = true;
    });
  });

  // Sanitaires : pré-remplit chambre_erp_individuelle depuis nom_usage uniquement si le champ n'a
  // jamais été renseigné — ne modifie jamais une valeur Oui/Non déjà saisie (même incohérente avec
  // nom_usage), pour ne changer le résultat calculé d'aucun dossier déjà sauvegardé.
  if (m.installations && Array.isArray(m.installations.sanitaires)) {
    m.installations.sanitaires.forEach(function (inst) {
      var d = inst.data;
      if (d && (d.chambre_erp_individuelle === undefined || d.chambre_erp_individuelle === '')) {
        d.chambre_erp_individuelle = (d.nom_usage === 'chambre individuelle dans ERP') ? 'Oui' : 'Non';
      }
    });
  }

  // Bureaux : commentaire réglementaire du Rapso (ajouté le 2026-10-08) calculé sur les dossiers déjà
  // sauvegardés, sans relancer les autres calculs (les avis déjà rendus ne bougent pas)
  if (m.installations && Array.isArray(m.installations.bureaux) && typeof commentaireLpns === 'function') {
    m.installations.bureaux.forEach(function (inst) {
      if (!inst || !inst.data) return;
      inst.data.commentaire_rapso = commentaireLpns(inst.data);
      inst.data.commentaire_rapport = commentaireRapportLpns(inst.data);
    });
  }

  // Machines à bois : observation du Rapso (ajoutée le 2026-10-15) calculée sur les dossiers déjà sauvegardés
  if (m.installations && Array.isArray(m.installations.menuiserie_bis) && typeof observationRapportMAB === 'function') {
    m.installations.menuiserie_bis.forEach(function (inst) {
      if (inst && inst.data) inst.data.observation_rapport = observationRapportMAB(inst.data);
    });
  }

  // Cabines de peinture : force le recalcul de la conclusion (avis global) sur les dossiers déjà
  // sauvegardés. Contrairement à chambre_erp_individuelle, ce champ est un "computed" pur (jamais
  // saisi manuellement) — il n'y a donc aucune valeur explicite à protéger : la formule précédente
  // oubliait debit_avis dans l'agrégation (bug corrigé), et l'ancienne valeur stockée n'est que le
  // résultat périmé de ce bug, pas une décision du technicien.
  if (m.installations && Array.isArray(m.installations.cabines_peinture) && typeof applyCalculations === 'function') {
    m.installations.cabines_peinture.forEach(function (inst) {
      if (inst && inst.data) applyCalculations('cabines_peinture', inst);
    });
  }

  // Bras d'aspiration : même raisonnement que cabines_peinture ci-dessus. conclusion_distance est
  // un champ "computed" pur ; la formule précédente ne tenait pas compte de recyclage = Oui (qui doit
  // forcer Non Satisfaisant, VBA Caller_Conclusion_BOA) — bug corrigé, rien à protéger.
  if (m.installations && Array.isArray(m.installations.bras_aspiration) && typeof applyCalculations === 'function') {
    m.installations.bras_aspiration.forEach(function (inst) {
      if (inst && inst.data) applyCalculations('bras_aspiration', inst);
    });
  }

  // Locaux fumeurs : avis_csp est un champ "computed" pur. La formule précédente utilisait le
  // libellé "Conforme/Non Conforme" (faux, le VBA utilise "Satisfaisant/Non Satisfaisant") — bug
  // corrigé, rien à protéger sur les 3 critères déjà existants (crit_surface_35/crit_ratio_20/
  // crit_renouvellement) : même verdict Satisfaisant/Non Satisfaisant qu'avant, juste le mot qui
  // change. Les 17 nouveaux critères de la checklist réglementaire à 21 critères n'existaient pas
  // avant et restent naturellement vides sur les dossiers déjà saisis (ignorés par la formule tant
  // qu'ils ne sont pas renseignés — cf. commentaire dans calculations.js).
  if (m.installations && Array.isArray(m.installations.locaux_fumeurs) && typeof applyCalculations === 'function') {
    m.installations.locaux_fumeurs.forEach(function (inst) {
      if (inst && inst.data) applyCalculations('locaux_fumeurs', inst);
    });
  }
  // Recyclage : refonte du contrôle semestriel (2026-10-07) — concentrations retenues, critère du 1/5 de
  // la VLEP et avis de surveillance recalculés à partir des anciennes saisies (champs calculés seulement)
  if (m.installations && Array.isArray(m.installations.recyclage) && typeof applyCalculations === 'function') {
    m.installations.recyclage.forEach(function (inst) {
      // Fiches d'avant la refonte seulement : ailleurs, un avis qui change est signalé, jamais changé en silence (js/recalcul.js)
      if (inst && inst.data && inst.data.conc_gaine && inst.data.conc_inhalable_gaine === undefined && inst.data.conc_alveolaire_gaine === undefined) applyCalculations('recyclage', inst);
    });
  }
  // Sorbonnes : seuil normatif 0,4 m/s désormais appliqué aussi après 2005 (comme le Rapso, décision
  // du 2026-10-03) — recalcul au chargement pour que les dossiers existants affichent l'avis normatif
  // (champs calculés uniquement ; une valeur normative déjà saisie n'est jamais écrasée).
  if (m.installations && Array.isArray(m.installations.sorbonnes) && typeof applyCalculations === 'function') {
    m.installations.sorbonnes.forEach(function (inst) {
      if (inst && inst.data) applyCalculations('sorbonnes', inst);
    });
  }
  // TTS : alignement sur le Rapso du 2026-12-10 (minimum de l'aspiration latérale sans division par 10, avis
  // par mesure faite) — recalcul au chargement ; une ancienne fiche sans procédé de la liste garde les a, b, n
  // et la vitesse qui y avaient été tapés.
  if (m.installations && Array.isArray(m.installations.tts) && typeof applyCalculations === 'function') {
    m.installations.tts.forEach(function (inst) {
      if (inst && inst.data) applyCalculations('tts', inst);
    });
  }

  // Menuiserie (machines à bois) : jusqu'au 2026-10-03, debit_reference était un champ CALCULÉ qui
  // recevait la valeur du tableau INRS par type de machine (désormais dans debit_inrs_ed750, comme
  // le Rapso). Ce n'était jamais une saisie du technicien : on le vide une seule fois (drapeau
  // _migMenuiserieRef) pour qu'il ne soit pas pris pour une référence client, puis on recalcule.
  if (!m._migMenuiserieRef) {
    if (m.installations && Array.isArray(m.installations.menuiserie_bis) && typeof applyCalculations === 'function') {
      m.installations.menuiserie_bis.forEach(function (inst) {
        if (!inst || !inst.data) return;
        delete inst.data.debit_reference;
        applyCalculations('menuiserie_bis', inst);
      });
    }
    m._migMenuiserieRef = true;
  }
  if (typeof docsNormaliser === 'function') docsNormaliser(m); // plans, documents joints, schémas
  if (typeof qrNormaliser === 'function') qrNormaliser(m); // codes des étiquettes QR (js/qr.js)
  return m;
}

function persistMissions() {
  if (state._staleTab || state._saveBlocked) {
    console.error('[Stockage] Enregistrement refusé :', state._staleTab ? 'onglet périmé' : 'données illisibles non sauvegardées');
    return false;
  }
  return saveData(MISSIONS_STORAGE_KEY, state.missions);
}

function getCurrentMission() {
  for (var i = 0; i < state.missions.length; i++) {
    if (state.missions[i].id === state.currentMissionId) return state.missions[i];
  }
  return null;
}

// Résout l'installation actuellement affichée (état state.currentInstIndex), en tolérant que la
// mission ait disparu entre-temps (ex. supprimée depuis un autre onglet/écran) — plusieurs endroits
// indexaient m.installations[...] sans vérifier m d'abord et pouvaient planter (audit du 2026-09-18).
function getCurrentInstallation(typeId) {
  var m = getCurrentMission();
  return (m && m.installations[typeId]) ? m.installations[typeId][state.currentInstIndex] : null;
}

// Couleurs des avis hors rapport (synthèse, compte rendu, index, plan, schémas) — mêmes valeurs que les
// variables --status-* de js/main.css ; le rapport garde celles du format Rapso (js/export-pdf.js)
var AVIS_TEINTES = { okTexte: '#166534', badTexte: '#B42318', okFond: '#16a34a', badFond: '#e5484d', warnFond: '#d97706' };

function createEmptyMission() {
  var installations = {};
  INSTALLATION_TYPES.forEach(function (t) { installations[t.id] = []; });
  return {
    id: generateId(),
    createdAt: new Date().toISOString(),

    // Champs "legacy" gardés pour compat (accueil, export Word/JSON) — synchronisés
    // automatiquement depuis infosClient/donneesInternes via updateMissionField()
    clientSite: '',
    controleur: '',
    dateControle: '',

    // Onglet "Entrées" — Données internes
    donneesInternes: {
      numeroAffaire: '',
      referenceOffre: '',
      numeroChrono: '',
      auteurRapport: '',
      validePar: '',
      telAuteur: '',
      mailAgenceAuteur: '',
      datesIntervention: '',
      dateRapport: '',
      natureRevision: 'Version initiale'
    },

    // Onglet "Entrées" — Informations sur le client
    infosClient: {
      nomEntreprise: '',
      nomDemandeur: '',
      adresse: '',
      codePostal: '',
      ville: '',
      tel: ''
    },

    // Onglet "Entrées" — Intervenant sur site
    intervenantSite: {
      intervenant: '',
      agenceAuteur: '',
      adresseAgence: '',
      codePostal: '',
      ville: ''
    },

    // Onglet "Entrées" — Informations sur le site d'intervention
    infosSiteIntervention: {
      siteIntervention: '',
      nomContact: '',
      adresseSite: '',
      codePostal: '',
      ville: '',
      telContact: '',
      portableContact: '',
      mailContact: ''
    },

    // Sélection des installations contrôlées (section 3 de l'onglet Entrées)
    typeMission: '',        // 'non_specifique' | 'globale'
    typesSelectionnes: [],  // ids des INSTALLATION_TYPES retenus pour cette mission

    // Onglet "Entrées" — Documents transmis à SOCOTEC (feuille "Info" du fichier d'origine)
    documentsTransmis: {
      documents: [
        { label: 'Plan général de l\u2019installation', transmis: '', commentaire: '' },
        { label: 'Nombre de postes de travail par local', transmis: '', commentaire: '' },
        { label: 'Données techniques sur les centrales de traitement d\u2019air (CTA)', transmis: '', commentaire: '' },
        { label: 'Planning annuel de maintenance préventive', transmis: '', commentaire: '' },
        { label: 'Contrat d\u2019entretien et de maintenance', transmis: '', commentaire: '' },
        { label: 'Résultats de la vérification de l\u2019année précédente', transmis: '', commentaire: '' }
      ],
      notice: [
        { label: 'Notice d\u2019instruction y compris Dossier de Valeurs de Référence', presence: '', commentaire: '' },
        { label: 'Consigne d\u2019utilisation', presence: '', commentaire: '' },
        noticeLigneNeuve(NOTICE_LIGNES_AJOUTEES[0]), noticeLigneNeuve(NOTICE_LIGNES_AJOUTEES[1])
      ],
      observations: ''
    },

    // Onglet "Entrées" — Description générale des locaux (locaux exclus de la prestation)
    descriptionLocaux: {
      locauxExclus: ''
    },

    // Appareils de mesure utilisés (js/terrain-assist.js) : copie figée des appareils du profil
    // technicien choisis pour cette mission, reprise dans le rapport avec la date d'étalonnage.
    appareilsMesure: [],

    // Une mission neuve est déjà au format actuel : pas de migration menuiserie à appliquer (sinon
    // une référence client reprise d'un import Rapso/N-1 serait effacée, cf. normalizeMission).
    _migMenuiserieRef: true,

    installations: installations
  };
}

// Champs de configuration repris aussi bien par la duplication rapide dans une même mission
// (buildInstallationDataForDuplicate) que par le préremplissage N-1 (buildInstallationDataFromPrevious,
// plus bas) : les deux posent exactement la même question ("cette donnée décrit-elle l'installation
// physique, ou un constat propre à cette visite ?") et partagent donc la même whitelist et le même
// double filtre de sécurité. Une règle par TYPE de champ (garder tous les 'select', par ex.) aurait
// été trop large : plusieurs 'select' sont des constats de visite, pas des attributs fixes (ex. CTA :
// 'batterie_froide' ou 'avis' ne doivent jamais être préremplis avec la conclusion de l'année
// précédente). Deux couches de protection : (1) whitelist d'étapes par type ci-dessous, dérivée de
// wizard-steps.js, qui n'ajoute que des étapes relues champ par champ comme purement
// configuration — une étape ambiguë (mesure et configuration mélangées sans filtre fiable, ex.
// "Cabine vide — dimensions & grille") est sciemment laissée de côté plutôt que risquée ; (2) même
// dans une étape retenue, un champ dont la clé signale un constat individuel reste explicitement
// exclu (ceinture et bretelles) — repéré grâce au bug CTA du chantier N-1 où batterie_froide/avis
// auraient été reconduits comme validés par une règle basée sur le seul type de champ.
// (^|_)temperature(_conduit)?$ / (^|_)pression_statique$ : conditions ambiantes relevées AU MOMENT de
// la mesure de vitesse (servent au calcul de masse volumique) — jamais structurelles, même motif que
// les critères réglementaires, qu'il s'agisse de la forme nue (extracteur, tts...), préfixée par
// réseau (cta : neuf_temperature_conduit, souf_pression_statique...) ou préfixée par captage
// (box_peinture : captage1_temperature — seul endroit du schéma où ce champ perd le suffixe "_conduit",
// vérifié par grep avant d'élargir le motif).
var DUPLICATION_FINDING_KEY_PATTERN = /^(avis|conclusion|constat|critere_|etat_)|_etat$|(^|_)temperature(_conduit)?$|(^|_)pression_statique$/;
var DUPLICATION_FINDING_KEYS = {
  adapte_situation: true, conditions_dispersion: true, direction_flux: true, fiche_maintenance: true,
  mesures_choisies: true, mesure_mode: true, obstacle_point_mesure: true, operateur_hors_volume: true, perturbations: true,
  prise_air_neuf: true, recyclage: true, remarques_complementaires: true, test_fumigene: true,
  type_captage_adapte: true, vpe_conditions_dispersion: true, zones_mortes: true, zones_turbulentes: true,
  batterie_chaude: true, batterie_froide: true, canalisations_gaines: true, ventilateur_courroie: true
};
function isDuplicationFindingField(f) {
  return DUPLICATION_FINDING_KEY_PATTERN.test(f.key) || !!DUPLICATION_FINDING_KEYS[f.key];
}

// Étapes de configuration au-delà d'Identification ('Localisation' pour menuiserie_bis) jugées sûres
// à dupliquer intégralement (la couche 2 ci-dessus filtre quand même tout champ de constat qui s'y
// serait glissé, ex. les 'etat_*' des étapes filtration CTA).
// Étendu le 2026-09-18 (demande explicite de Quentin : "un tech d'une année à l'autre devrait n'avoir
// qu'à vérifier les données et faire la mesure", puis "fais-toi confiance, le but est de rendre
// l'appli top" pour aller au bout du principe) : chaque étape ajoutée ici ne l'a été qu'après
// vérification qu'elle ne contient plus aucun champ de mesure brute non protégé — soit le champ
// "mesure de cette année" a désormais une paire N-1 (auto-exclu par n1PairedFieldKeys, même s'il est
// resté de type 'number' plutôt que 'computed' — des paires vitesse/distance ont été ajoutées le
// 2026-09-18 spécifiquement pour débloquer bras_aspiration/cta/cabines_peinture), soit il est de type
// 'computed' (déjà exclu par DUPLICATION_ALWAYS_RESET_TYPES), soit c'est temperature_conduit/
// pression_statique (exclus par motif, cf. DUPLICATION_FINDING_KEY_PATTERN — conditions ambiantes au
// moment de LA mesure, jamais structurelles). Étapes encore délibérément écartées : celles qui
// contiennent au moins un champ de mesure brute sans aucune de ces protections (ex. les 10 points de
// torches_aspirantes, les captages "vitesse & débit" de box_peinture, cta "Réseau *** — section" est
// déjà inclus mais pas d'étape mélangeant mesure+config sans filtre fiable) — les y ajouter ferait
// passer une vraie mesure de l'an dernier pour une donnée déjà vérifiée cette année.
var DUPLICATION_EXTRA_KEEP_STEPS = {
  bureaux: ['Type de ventilation', 'Débits mesurés'],
  erp: ['Occupation', 'Type de ventilation', 'Débits mesurés'],
  locaux_fumeurs: ['Dimensions du local', "Ratio avec l'établissement"]
  // Types de captage : liste de champs (DUPLICATION_KEEP_FIELDS ci-dessous), indépendante des titres d'écran
};

// Champs repris (duplication, site précédent, import Rapso) donnés champ par champ plutôt que par titre
// d'étape : renommer ou regrouper les écrans ne doit plus rien faire perdre à la reprise (retour terrain
// du 2026-11-27 : diamètres, dimensions de cabine et valeurs de référence perdus à l'import Rapso).
// Les mêmes protections s'appliquent ensuite (mesures appariées N-1, constats, champs calculés).
var DUPLICATION_KEEP_FIELDS = {
  menuiserie_bis: ['reference_machine', 'date_controle', 'type_machine', 'vitesse_reference', 'debit_reference',
    'forme_conduit', 'diametre_cote1', 'cote2', 'vitesse_mode', 'vitesse_nb_axes', 'vitesse_nb_points'],
  cabines_peinture: ['batiment', 'niveau', 'marque', 'type_cabine', 'date_controle', 'reference_equipement',
    'type_flux', 'nature_produits', 'pulverisation', 'zone_travail', 'vehicules_subjectiles', 'mesure_gaine', 'avec_classe_camion',
    'avec_moy_reference', 'avec_moy_reco', 'avec_min_reference', 'avec_min_reco', 'avec_recommandee_par',
    'v1_reference', 'v1_valeur_recommandee', 'v1_recommandee_par', 'v2_active', 'v2_reference', 'v2_valeur_recommandee', 'v2_recommandee_par',
    'debit_reference', 'largeur_cabine', 'longueur_cabine', 'vitesse_nb_axes', 'vitesse_nb_points', 'gaine'],
  // Lot 2 (2026-11-27) : listes figées à l'identique de la reprise par étapes d'avant la réorganisation des
  // écrans, plus les champs structurels qui manquaient (signalés « ajouts »).
  installations_diverses: [
    'batiment', 'niveau', 'localisation', 'type_installation', 'date_controle', 'reference_equipement',
    'vpe_reference', 'vt_type_polluant', 'vt_reference', 'gaine', 'forme_section', 'diametre_cote1', 'cote2'
  ],
  bras_aspiration: [
    'batiment', 'niveau', 'activite', 'atelier', 'reference_equipement', 'type_bouche', 'forme_bouche',
    'diametre_bouche', 'largeur_bouche_ovale', 'longueur_bouche_ovale', 'surface_bouche_autre',
    'localisation_point_mesure', 'diametre_conduit', 'diametre_bras_cone', 'vitesse_captage'
  ],
  extracteur: [
    'batiment', 'niveau', 'locaux_extraits', 'date_controle', 'reference_equipement', 'mesure_debit',
    'forme_section', 'diametre_cote1', 'cote2', 'valeur_reference_recommandee', 'afficher_taux',
    'valeur_recommandee', 'referentiel', 'volume_local'
  ],
  gaz_echappement: [
    'type_vehicule', 'type_vehicule_autre', 'type_captage', 'batiment', 'niveau', 'atelier', 'date_controle',
    'reference_equipement', 'forme_section', 'diametre_cote1', 'cote2', 'debit_reference', 'cylindree',
    'regime_moteur', 'gaine'
  ],
  hottes: [
    'batiment', 'niveau', 'localisation', 'date_installation', 'date_mesure', 'reference_equipement',
    'vpe_largeur_cm', 'vpe_hauteur_cm', 'vpe_nb_points_largeur', 'vpe_nb_points_hauteur', 'vpe_min_reference',
    'vpe_moy_reference', 'vt_type_polluant', 'vt_reference' // + ajouts du 2026-11-27
  ],
  menuiserie: [
    'batiment', 'niveau', 'localisation', 'nb_machines_reliees', 'date_controle', 'reseau_forme',
    'reseau_forme_si_autres', 'presence_trappes', 'ouverture_trappes', 'entree_air_additionnelle', 'reseau_debit',
    'afficher_depoussiereur', 'type_filtre', 'position', 'mesure_localisation', 'forme_section', 'diametre_cote1',
    'cote2', 'valeur_reference_recommandee'
  ],
  sorbonnes: [
    'batiment', 'niveau', 'localisation', 'date_controle', 'reference_equipement', 'largeur_mm',
    'annee_construction', 'h_mm_autre', 'verrouillage_paroi', 'parachute_paroi', 'mesure_vitesse_frontale',
    'alarme_sonore', 'alarme_visuelle', 'eclairage_interieur', 'vitesse_min_reference', 'vitesse_min_norme_valeur',
    'vitesse_moy_reference', 'debit_reference'
  ],
  tts: [
    'batiment', 'niveau', 'date_mesure', 'reference_equipement', 'aspiration_type', 'procede_choix', 'procede_famille',
    'procede_type', 'procede_constituants', 'procede_conditions', 'procede_niveau_vitesse', 'type_ventilation',
    'type_cuve', 'forme_cuve', 'coef_a', 'coef_b', 'coef_n', 'diametre_cuve', 'longueur_l', 'largeur_l',
    'surface_ouvertures', 'gaine', 'debit_reference', 'nb_fentes', 'longueur_fente', 'largeur_fente',
    'debit_reference_fentes' // + ajouts du 2026-11-27
  ],
  torches_aspirantes: [
    'batiment', 'niveau', 'date_controle', 'reference_equipement', 'nombre_points_mesure', 'torche1_point_mesure',
    'torche1_diametre_tube', 'torche1_valeur_reference', 'torche2_point_mesure', 'torche2_diametre_tube',
    'torche2_valeur_reference', 'torche3_point_mesure', 'torche3_diametre_tube', 'torche3_valeur_reference',
    'torche4_point_mesure', 'torche4_diametre_tube', 'torche4_valeur_reference', 'torche5_point_mesure',
    'torche5_diametre_tube', 'torche5_valeur_reference', 'torche6_point_mesure', 'torche6_diametre_tube',
    'torche6_valeur_reference', 'torche7_point_mesure', 'torche7_diametre_tube', 'torche7_valeur_reference',
    'torche8_point_mesure', 'torche8_diametre_tube', 'torche8_valeur_reference', 'torche9_point_mesure',
    'torche9_diametre_tube', 'torche9_valeur_reference', 'torche10_point_mesure', 'torche10_diametre_tube',
    'torche10_valeur_reference', // + ajouts du 2026-11-27
    // Distance L de chaque point (dimension du poste, pas une mesure) — ajoutée le 2026-12-10
    'torche1_distance_l', 'torche2_distance_l', 'torche3_distance_l', 'torche4_distance_l', 'torche5_distance_l',
    'torche6_distance_l', 'torche7_distance_l', 'torche8_distance_l', 'torche9_distance_l', 'torche10_distance_l'
  ],
  locaux_charge: [
    'localisation', 'batiment', 'niveau', 'date_controle', 'reference_equipement', 'ventilation_permanente',
    'ventilation_asservie', 'debit_variable', 'reglage_variateur', 'valeur_reference', 'grille1_largeur',
    'grille1_longueur', 'grille1_diametre', 'grille2_largeur', 'grille2_longueur', 'grille2_diametre',
    'grille3_largeur', 'grille3_longueur', 'grille3_diametre', 'grille4_largeur', 'grille4_longueur',
    'grille4_diametre', 'grille5_largeur', 'grille5_longueur', 'grille5_diametre', 'grille6_largeur',
    'grille6_longueur', 'grille6_diametre', 'grille7_largeur', 'grille7_longueur', 'grille7_diametre',
    'grille8_largeur', 'grille8_longueur', 'grille8_diametre', 'grille9_largeur', 'grille9_longueur',
    'grille9_diametre', 'grille10_largeur', 'grille10_longueur', 'grille10_diametre' // + ajouts du 2026-11-27
  ],
  box_peinture: [
    'nombre_captage', 'batiment', 'niveau', 'date_controle', 'reference_equipement', 'ventilation_naturelle',
    'asservissement', 'type_ventilation', 'volume_local', 'captage1_forme_conduit', 'captage1_diametre_cote1',
    'captage1_cote2', 'captage2_forme_conduit', 'captage2_diametre_cote1', 'captage2_cote2',
    'captage3_forme_conduit', 'captage3_diametre_cote1', 'captage3_cote2', 'captage4_forme_conduit',
    'captage4_diametre_cote1', 'captage4_cote2'
  ],
  cta: [
    'batiment', 'niveau', 'localisation', 'locaux_alimentes', 'date_controle', 'reference_equipement',
    'mode_fonctionnement', 'afficher_filtration', 'mesure_debit', 'filt_pre_type', 'filt_pre_nombre_dimensions',
    'filt_pre_classe', 'filt_pre_perte_charge', 'filt_filtre_type', 'filt_filtre_nombre_dimensions',
    'filt_filtre_classe', 'filt_filtre_perte_charge', 'filt_absolu_type', 'filt_absolu_nombre_dimensions',
    'filt_absolu_classe', 'neuf_forme', 'neuf_diametre_cote1', 'neuf_cote2', 'neuf_reference', 'souf_forme',
    'souf_diametre_cote1', 'souf_cote2', 'souf_reference', 'rep_active', 'rep_forme', 'rep_diametre_cote1',
    'rep_cote2', 'rep_reference'
  ]
};

function duplicationFieldKeys(typeId) {
  if (DUPLICATION_KEEP_FIELDS[typeId]) return DUPLICATION_KEEP_FIELDS[typeId].slice();
  if (typeId === 'sanitaires') {
    return ['batiment', 'niveau', 'repere', 'nom_usage', 'chambre_erp_individuelle', 'wc_urinoirs', 'douches',
      'lavabos', 'individuel_collectif', 'nombre_bouches'];
  }
  var steps = (typeof WIZARD_STEPS !== 'undefined' && WIZARD_STEPS[typeId]) || [];
  var keepTitles = { Identification: true, Localisation: true };
  (DUPLICATION_EXTRA_KEEP_STEPS[typeId] || []).forEach(function (title) { keepTitles[title] = true; });
  var keys = [];
  steps.forEach(function (step) {
    if (keepTitles[step.title]) keys = keys.concat(step.fields);
  });
  return keys;
}

var DUPLICATION_ALWAYS_RESET_TYPES = { computed: true, textarea: true, grid: true, 'charger-list': true, photo: true };

// Un champ apparié dans N1_COMPARISON_FIELDS (des deux côtés, 'current' et 'n1') est par définition
// LA mesure de l'année, jamais un attribut fixe de l'installation — exclu au même titre qu'un champ
// de constat. Ça permet d'inclure sans risque toute une étape "Débit(s)"/"Résultats" qui mélange une
// mesure chiffrée d'une année sur l'autre (protégée par sa paire N-1) avec de vraies valeurs de
// référence/config (cylindrée, débit préconisé...) qui, elles, doivent être reconduites.
function n1PairedFieldKeys(typeId) {
  var keys = {};
  (N1_COMPARISON_FIELDS[typeId] || []).forEach(function (pair) { keys[pair.n1] = true; keys[pair.current] = true; });
  return keys;
}

function buildInstallationDataForDuplicate(typeId, sourceData) {
  var t = getInstallationType(typeId);
  var data = {};
  if (!t || !sourceData) return data;
  var keepKeys = {};
  duplicationFieldKeys(typeId).forEach(function (k) { keepKeys[k] = true; });
  var n1Targets = n1PairedFieldKeys(typeId);
  t.fields.forEach(function (f) {
    if (f.type === 'section' || !keepKeys[f.key]) return;
    if (DUPLICATION_ALWAYS_RESET_TYPES[f.type] || n1Targets[f.key] || isDuplicationFindingField(f)) return;
    if (sourceData[f.key] !== undefined) data[f.key] = sourceData[f.key];
  });
  return data;
}

// Reprend la structure ET la configuration stable d'une mission source (bâtiments, noms,
// emplacements, dimensions, type de ventilation, comptages d'équipement...) avec les mesures/constats
// vierges, pour préremplir une nouvelle visite du même site — distinct du transfert de mission
// (js/import-export.js finishImportMission) qui reprend une mission EN COURS à l'identique, même id.
// Ici on part toujours d'une mission neuve : nouvel id de mission, nouveaux id d'installation, aucune
// résolution de conflit nécessaire.
// Réutilise volontairement la même whitelist et les mêmes deux couches de protection que la
// duplication rapide dans une même mission (duplicationFieldKeys / DUPLICATION_ALWAYS_RESET_TYPES /
// isDuplicationFindingField ci-dessus) : élargi le 2026-09-18 au-delà de la seule étape
// "Identification" (bâtiment/référence) après avoir constaté qu'un technicien revisitant le même site
// d'une année sur l'autre devait ressaisir des attributs qui ne changent pourtant jamais (dimensions
// d'une cabine, type de ventilation, nombre de machines reliées...) — cette même whitelist est déjà
// éprouvée en production par la duplication rapide (chantier "forte volumétrie").
// 'date_controle'/'date_mesure' restent exclus explicitement : contrairement aux autres champs
// d'Identification, ce sont des constats de LA visite (la date de l'an dernier n'a rien à faire
// préremplie dans le contrôle de cette année) — pas de type de champ dédié pour les distinguer (ce
// sont de simples 'text' comme bâtiment/référence), d'où une liste explicite plutôt qu'un filtre par
// type. 'date_installation' (date de pose de l'équipement) reste volontairement structurel.
var N1_EXCLUDED_STRUCTURAL_KEYS = { date_controle: true, date_mesure: true };

function buildInstallationDataFromPrevious(typeId, sourceData) {
  var t = getInstallationType(typeId);
  var data = {};
  if (!t || !sourceData) return data;
  var n1Targets = n1PairedFieldKeys(typeId);
  var keepKeys = {};
  duplicationFieldKeys(typeId).forEach(function (k) { keepKeys[k] = true; });
  t.fields.forEach(function (f) {
    if (f.type === 'section' || !keepKeys[f.key] || N1_EXCLUDED_STRUCTURAL_KEYS[f.key]) return;
    if (DUPLICATION_ALWAYS_RESET_TYPES[f.type] || n1Targets[f.key] || isDuplicationFindingField(f)) return;
    if (sourceData[f.key] !== undefined) data[f.key] = sourceData[f.key];
  });
  var n1Fields = N1_COMPARISON_FIELDS[typeId];
  if (n1Fields) {
    n1Fields.forEach(function (pair) {
      var v = sourceData[pair.current];
      if (v !== undefined && v !== '' && !isNaN(parseFloat(v))) data[pair.n1] = v;
    });
  }
  return data;
}

function createMissionFromPreviousSite(source) {
  var m = createEmptyMission();
  m.infosClient = JSON.parse(JSON.stringify(source.infosClient || m.infosClient));
  m.intervenantSite = JSON.parse(JSON.stringify(source.intervenantSite || m.intervenantSite));
  m.infosSiteIntervention = JSON.parse(JSON.stringify(source.infosSiteIntervention || m.infosSiteIntervention));
  m.clientSite = source.clientSite || m.infosClient.nomEntreprise || '';
  m.typeMission = source.typeMission || '';
  m.typesSelectionnes = (source.typesSelectionnes || []).slice();
  m.plans = JSON.parse(JSON.stringify(source.plans || []));
  if (source.notesSite) m.notesSite = source.notesSite; // notes pratiques (js/visite.js)
  if (typeof tempsMission === 'function' && tempsMission(source)) m.tempsN1 = tempsMission(source); // temps passé l'an dernier (js/temps.js)

  var idMap = {}; // ancien id d'installation -> nouveau (rattachements des documents et schémas)
  Object.keys(source.installations || {}).forEach(function (typeId) {
    if (!m.installations.hasOwnProperty(typeId)) return;
    m.installations[typeId] = (source.installations[typeId] || []).map(function (inst) {
      var data = buildInstallationDataFromPrevious(typeId, inst.data);
      // Relevé de valeurs de référence validé par le client lors de la visite précédente (js/dvr.js) :
      // ses valeurs deviennent les références de cette visite, sans écraser une référence existante.
      var refs = (typeof dvrReferencesFor === 'function') ? dvrReferencesFor(source, inst) : null;
      if (refs) Object.keys(refs).forEach(function (k) { if (data[k] === undefined || data[k] === '' || data[k] === '/') data[k] = refs[k]; });
      // Emplacement sur le plan du site (js/plans.js) : l'installation n'a pas bougé d'une année sur l'autre
      if (inst.data && inst.data._plan) data._plan = JSON.parse(JSON.stringify(inst.data._plan));
      // Étiquette QR collée sur l'installation (js/qr.js) : même code d'une année sur l'autre
      if (inst.data && inst.data._qr) data._qr = inst.data._qr;
      // Photo de la plaque signalétique (js/plaque.js) : l'équipement est le même
      if (inst.data && inst.data._plaque) data._plaque = inst.data._plaque;
      if (inst.data && inst.data._note) data._note = inst.data._note; // note pratique (js/visite.js)
      if (inst.data && inst.data._acces) data._acces = inst.data._acces; // photo de l'accès (js/visite.js)
      if (inst.data && inst.data._photoN1) data._photoN1 = inst.data._photoN1; // photo de la visite précédente
      if (inst.data && inst.data._ld) data._ld = inst.data._ld; // distance du point de mesure à la singularité (js/conditions-mesure.js)
      ['_nominal', '_k'].forEach(function (k) { if (inst.data && inst.data[k]) data[k] = inst.data[k]; }); // données de la plaque (js/aides-mesure.js)
      // Historique des mesures et locaux alimentés par une CTA (js/bilans.js)
      if (typeof histoPourVisiteSuivante === 'function' && inst.data) { var histo = histoPourVisiteSuivante(typeId, inst.data, source); if (histo.length) data._histo = histo; }
      if (inst.data && Array.isArray(inst.data._alimente)) data._alimente = inst.data._alimente.slice();
      if (typeof mlPourInstallationSuivante === 'function' && inst.data && Array.isArray(inst.data._mesuresLibres) && inst.data._mesuresLibres.length) data._mesuresLibres = mlPourInstallationSuivante(inst.data, true); // mesures complémentaires (js/mesures-libres.js)
      var nid = generateId();
      if (inst.id) idMap[inst.id] = nid;
      return { id: nid, data: data };
    });
  });
  // Documents joints et schémas de réseau (js/documents-joints.js) : repris, comme le plan du site
  if (typeof docsReprendrePourVisiteSuivante === 'function') docsReprendrePourVisiteSuivante(m, source, idMap);
  if (typeof groupesPourVisiteSuivante === 'function' && groupesMission(source).length) m.groupes = groupesPourVisiteSuivante(source, idMap); // groupes de débit (js/groupes.js)
  normalizeMission(m);
  return m;
}

console.log('✓ State chargé');
