// reprise-position.js - Rouvrir là où on en était (v2.49)
//
// Android ferme souvent l'appli en arrière-plan (appareil photo, appel, batterie) : elle redémarrait sur
// l'accueil et le technicien devait retrouver sa mission puis sa fiche. Les saisies, elles, sont déjà
// enregistrées : seule la position se perdait. On garde la mission et la fiche ouvertes (localStorage) et on
// les rouvre au démarrage, si la reprise date de moins de 12 heures (au-delà, c'est une autre journée :
// accueil). Seuls l'écran de mission et la fiche d'une installation sont repris.

var REPRISE_POSITION_CLE = 'aeration_position_v1';
var REPRISE_POSITION_DUREE = 12 * 3600 * 1000;
var REPRISE_POSITION_VUES = ['mission-detail', 'installation-form'];

function positionMemoriser() {
  try {
    if (REPRISE_POSITION_VUES.indexOf(state.view) === -1 || !state.currentMissionId) { localStorage.removeItem(REPRISE_POSITION_CLE); return; }
    localStorage.setItem(REPRISE_POSITION_CLE, JSON.stringify({ vue: state.view, mission: state.currentMissionId,
      type: state.currentTypeId, idx: state.currentInstIndex, mode: state.overviewMode, t: Date.now() }));
  } catch (e) {}
}

// Au démarrage, après le chargement des missions. Renvoie true si une position a été reprise.
function positionReprendre(maintenant) {
  var p = null;
  try { p = JSON.parse(localStorage.getItem(REPRISE_POSITION_CLE) || 'null'); } catch (e) { p = null; }
  if (!p || REPRISE_POSITION_VUES.indexOf(p.vue) === -1 || !((maintenant || Date.now()) - p.t < REPRISE_POSITION_DUREE)) return false;
  var m = (state.missions || []).find(function (x) { return x.id === p.mission; });
  if (!m) return false;
  state.currentMissionId = m.id;
  if (p.mode === 'type' || p.mode === 'batiment') state.overviewMode = p.mode;
  var liste = p.type && m.installations && m.installations[p.type];
  if (p.vue === 'installation-form' && liste && liste[p.idx]) {
    state.currentTypeId = p.type; state.currentInstIndex = p.idx; state.currentStep = 0; state.view = 'installation-form';
  } else state.view = 'mission-detail';
  return true;
}
