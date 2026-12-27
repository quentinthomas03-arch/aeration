// geste-fiche.js - Glisser le doigt sur le haut de la fiche pour changer d'installation (v2.48)
//
// Vers la gauche : fiche suivante ; vers la droite : fiche précédente, dans l'ordre de la liste (les mêmes que
// les flèches ‹ ›, gsVoisines, js/grands-sites.js). Seulement sur le haut de la fiche (ligne du retour et nom
// de l'installation) : jamais sur les cases, les boutons de choix ni le sommaire, qui défile de côté.

var GESTE_FICHE_ZONE = '.wizard-header-row, .fiche-nom';
var GESTE_FICHE_MIN = 60;    // déplacement horizontal minimal (px)
var GESTE_FICHE_DEVIE = 40;  // déplacement vertical maximal (px) : au-delà, c'est un défilement
var GESTE_FICHE_DUREE = 700; // geste rapide (ms)

var _gesteFiche = null;

// Fiche visée par un glissement (dx < 0 : vers la gauche), ou null
function gesteFicheCible(dx, dy, ms) {
  if (Math.abs(dx) < GESTE_FICHE_MIN || Math.abs(dy) > GESTE_FICHE_DEVIE || ms > GESTE_FICHE_DUREE) return null;
  if (typeof gsVoisines !== 'function') return null;
  var v = gsVoisines(state.currentTypeId, state.currentInstIndex);
  return dx < 0 ? v.suiv : v.prec;
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('touchstart', function (e) {
    _gesteFiche = null;
    if (state.view !== 'installation-form' || !e.touches || e.touches.length !== 1) return;
    var zone = e.target && e.target.closest && e.target.closest(GESTE_FICHE_ZONE);
    if (!zone) return;
    _gesteFiche = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    var g = _gesteFiche; _gesteFiche = null;
    if (!g || !e.changedTouches || !e.changedTouches.length) return;
    var c = e.changedTouches[0], it = gesteFicheCible(c.clientX - g.x, c.clientY - g.y, Date.now() - g.t);
    if (it) gsAllerFiche(it.type.id, it.idx);
  }, { passive: true });
}
