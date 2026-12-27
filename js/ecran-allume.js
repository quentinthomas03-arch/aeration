// ecran-allume.js - Écran qui reste allumé pendant qu'une fiche est ouverte (v2.49)
//
// Pendant la mesure (anémomètre en main), la tablette se mettait en veille et il fallait la déverrouiller à
// chaque valeur. Tant qu'une fiche d'installation est à l'écran, on demande au navigateur de garder l'écran
// allumé (Screen Wake Lock) ; ailleurs, l'écran s'éteint normalement. Le navigateur lâche ce verrou quand
// l'appli passe en arrière-plan : on le redemande au retour. Navigateur sans cette fonction : rien ne change.

var _ecranVerrou = null, _ecranDemande = false;

function ecranDoitRester() {
  return state.view === 'installation-form' && typeof document !== 'undefined' && document.visibilityState === 'visible';
}

function ecranAllumeMaj() {
  if (typeof navigator === 'undefined' || !navigator.wakeLock || typeof navigator.wakeLock.request !== 'function') return;
  if (ecranDoitRester()) {
    if (_ecranVerrou || _ecranDemande) return;
    _ecranDemande = true;
    navigator.wakeLock.request('screen').then(function (v) {
      _ecranDemande = false;
      if (!ecranDoitRester()) { v.release().catch(function () {}); return; }
      _ecranVerrou = v;
      v.addEventListener('release', function () { if (_ecranVerrou === v) _ecranVerrou = null; });
    }).catch(function () { _ecranDemande = false; }); // refusé (batterie faible, réglage) : sans effet
  } else if (_ecranVerrou) {
    var v = _ecranVerrou; _ecranVerrou = null;
    v.release().catch(function () {});
  }
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('visibilitychange', ecranAllumeMaj);
}
