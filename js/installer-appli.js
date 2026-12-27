// installer-appli.js - Proposer d'installer l'appli sur la tablette (v2.50)
//
// Ouverte dans le navigateur, l'appli garde la barre d'adresse, se ferme plus facilement par erreur et
// ses données sont moins bien protégées. Installée (icône sur l'écran d'accueil, plein écran), Android la
// traite comme une appli. Le navigateur prévient quand l'installation est possible (beforeinstallprompt,
// Chrome et Edge) : un bouton « Installer » apparaît alors dans la barre du bas de l'accueil. Déjà
// installée, ou navigateur qui ne le permet pas (iPhone) : aucun bouton.

var _installDemande = null;

function installPossible() {
  return !!_installDemande;
}

function installerAppli() {
  var d = _installDemande;
  if (!d) return;
  _installDemande = null;
  d.prompt();
  var fin = function () {
    // Installée : redemander la protection du stockage (accordée plus volontiers à une appli installée)
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().then(function (ok) { state._stockageProtege = !!ok; }).catch(function () {});
    }
    render();
  };
  if (d.userChoice && d.userChoice.then) d.userChoice.then(fin, fin); else fin();
}

function installBoutonHtml() {
  if (!installPossible()) return '';
  return '<button type="button" class="home-tab-btn" onclick="installerAppli();">' + ICONS.download + '<span>Installer</span></button>';
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); // pas de bandeau du navigateur : le bouton de l'accueil suffit
    _installDemande = e;
    if (state.view === 'home') render();
  });
  window.addEventListener('appinstalled', function () {
    _installDemande = null;
    if (state.view === 'home') render();
  });
}
