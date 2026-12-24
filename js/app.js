// app.js - Point d'entrée application Contrôle Aération

// Toucher une case juste après en avoir rempli une autre (mission jouée en entier, 2026-12-10) : la
// case quittée enregistre sa valeur (« change ») et l'écran était redessiné aussitôt, au milieu du
// toucher. La case visée n'existait plus : le clavier ne s'ouvrait pas, le bouton touché ne réagissait
// pas, il fallait toucher deux fois. Pendant un toucher, le redessin est donc reporté après le
// « click », et la case qui a le curseur le retrouve après le redessin.
var _toucher = { bas: false, differe: false, minuterie: null };

function toucherFin() {
  _toucher.bas = false;
  if (_toucher.minuterie) { clearTimeout(_toucher.minuterie); _toucher.minuterie = null; }
  if (_toucher.differe) render();
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('pointerdown', function () { _toucher.bas = true; }, true);
  document.addEventListener('click', function () { if (_toucher.bas || _toucher.differe) setTimeout(toucherFin, 0); }, true);
  // Geste sans « click » (défilement, appui annulé) : on redessine quand même peu après.
  ['pointerup', 'pointercancel'].forEach(function (ev) {
    document.addEventListener(ev, function () { if (_toucher.minuterie) clearTimeout(_toucher.minuterie); _toucher.minuterie = setTimeout(toucherFin, 400); }, true);
  });
}

// Repère d'un élément de #app qui survit au redessin : balise + gestionnaire + rang parmi les pareils.
function repereElement(el) {
  var app = document.getElementById('app');
  if (!el || !app || !app.contains(el) || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return null;
  var attr = el.getAttribute('onchange') || el.getAttribute('oninput') || el.getAttribute('onclick') || '';
  if (!attr) return null;
  var pareils = Array.prototype.filter.call(app.querySelectorAll(el.tagName), function (x) {
    return (x.getAttribute('onchange') || x.getAttribute('oninput') || x.getAttribute('onclick') || '') === attr;
  });
  var debut = null;
  try { debut = el.selectionStart; } catch (e) { debut = null; }
  return { vue: state.view + '|' + state.currentTypeId + '|' + state.currentInstIndex, tag: el.tagName, attr: attr, rang: pareils.indexOf(el), debut: debut, scroll: window.scrollY };
}

function retrouverElement(r) {
  if (!r) return;
  var app = document.getElementById('app');
  var pareils = Array.prototype.filter.call(app.querySelectorAll(r.tag), function (x) {
    return (x.getAttribute('onchange') || x.getAttribute('oninput') || x.getAttribute('onclick') || '') === r.attr;
  });
  var el = pareils[r.rang];
  if (!el || document.activeElement === el) return;
  el.focus({ preventScroll: true });
  if (typeof r.debut === 'number') { try { el.setSelectionRange(r.debut, r.debut); } catch (e) {} }
  if (Math.abs(window.scrollY - r.scroll) > 2) window.scrollTo(0, r.scroll);
}

// Étiquettes lues par les lecteurs d'écran et la commande vocale : le libellé affiché au-dessus de la case
// n'y était pas rattaché (50 cases sur la page Infos)
function etiqueterChamps() {
  Array.prototype.forEach.call(document.querySelectorAll('#app .label'), function (l) {
    var zone = l.closest('.field, .field-big') || l.parentElement;
    if (!zone || l.getAttribute('for')) return;
    var champs = zone.querySelectorAll('input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio]), select, textarea');
    if (champs.length !== 1 || champs[0].getAttribute('aria-label') || champs[0].closest('label')) return;
    if (champs[0].id && document.querySelector('label[for="' + champs[0].id + '"]')) return;
    var c = l.cloneNode(true);
    Array.prototype.forEach.call(c.querySelectorAll('button, .field-tag, .field-label-marker, svg'), function (x) { x.remove(); });
    var txt = c.textContent.replace(/\s+/g, ' ').trim();
    if (txt) champs[0].setAttribute('aria-label', txt);
  });
}

var _vueRendue = null; // écran affiché au dernier rendu (retour en haut de page)

function render() {
  // Appelé par la case quittée pendant qu'un doigt touche l'écran : reporté (voir _toucher).
  if (_toucher.bas && typeof window !== 'undefined' && window.event && window.event.type === 'change') { _toucher.differe = true; return; }
  _toucher.differe = false;
  var curseur = typeof document !== 'undefined' ? repereElement(document.activeElement) : null;
  var h = '';
  if (typeof chronoTick === 'function') chronoTick(); // temps passé par installation (js/temps.js)
  switch (state.view) {
    case 'home': h = renderHome(); break;
    case 'mission-form': h = renderMissionForm(); break;
    case 'select-installations': h = renderSelectInstallations(); break;
    case 'profil-technicien': h = renderProfilTechnicien(); break;
    case 'mission-detail': h = renderMissionDetail(); break;
    case 'type-list': h = renderTypeList(); break;
    case 'installation-form': h = renderInstallationForm(); break;
    case 'add-installation-picker': h = renderAddInstallationPicker(); break;
    case 'site-overview-group': h = renderSiteOverviewGroupFull(); break;
    case 'import-conflict': h = renderImportConflict(); break;
    case 'ed-reference': h = renderEdReference(); break;
    case 'base-aeration': h = renderBaseAeration(); break; // js/base-aeration.js
    case 'guide-utilisation': h = renderGuideUtilisation(); break;
    case 'verification-depart': h = renderVerificationDepart(); break;
    case 'bilan': h = renderBilan(); break;
    case 'compte-rendu': h = renderCompteRendu(); break;
    case 'dvr': h = renderDvr(); break;
    case 'faq': h = renderFaq(); break;
    case 'recherche': h = renderRecherche(); break; // js/recherche.js
    case 'a-propos': h = renderAPropos(); break;
    case 'preparation': h = renderPreparation(); break;
    case 'import-liste': h = renderImportListe(); break;
    case 'valeurs-ref': h = renderValeursReference(); break;
    case 'questionnaire': h = renderQuestionnaire(); break;
    case 'saisie-tableau': h = renderSaisieTableau(); break;
    case 'ordre-batiments': h = renderOrdreBatiments(); break;
    case 'modifs-rapport': h = renderModifsRapport(); break;
    case 'relire-textes': h = renderRelireTextes(); break; // js/relire-textes.js
    case 'docs-site': h = renderDocsSite(); break; // js/docs-site.js
    case 'relecture': h = renderRelecture(); break;
    case 'groupes': h = renderGroupes(); break;
    case 'schema-editor': h = renderSchemaEditor(); break;
    default: h = renderHome();
  }
  if (state.view === 'installation-form') {
    if (state.manquesFiche && typeof manquesFicheHtml === 'function') h += manquesFicheHtml();
  } else { if (state.view !== 'mission-detail') state.planMesure = null; state.fpg = null; state.manquesFiche = null; state.comMulti = null; state.ficheMenu = null; if (state.view !== 'verification-depart') state.parcoursManques = null; }
  // Écran à l'horizontale : liste à gauche, fiche à droite (js/fiche-plus.js)
  var divisee = typeof ficheVueDivisee === 'function' && ficheVueDivisee();
  if (divisee) h = '<div class="fp-split">' + ficheListeLateraleHtml() + '<div class="fp-fiche">' + h + '</div></div>';
  var relDefil = state.view === 'relecture' && typeof relDefilement === 'function' ? relDefilement() : null; // colonnes du poste de relecture
  document.getElementById('app').innerHTML = h;
  if (relDefil) relDefilement(relDefil);
  // Saisie en tableau : page élargie sur tablette (js/saisie-tableau.js)
  if (document.body && document.body.classList) document.body.classList.toggle('vue-large', state.view === 'saisie-tableau' || divisee);
  if (document.body && document.body.classList) document.body.classList.toggle('vue-relecture', state.view === 'relecture' && typeof vbPc === 'function' && vbPc()); // js/poste-relecture.js
  if (document.body && document.body.classList) document.body.classList.toggle('vue-bureau', (state.view === 'mission-detail' || divisee) && typeof vbPc === 'function' && vbPc()); // js/vue-bureau.js
  if (divisee) { var lat = document.querySelector('.fp-liste'), act = lat && lat.querySelector('.actif'); if (act) lat.scrollTop = act.offsetTop - lat.clientHeight / 2; }
  // Nouvel écran : en haut de page (un retour vers la liste garde sa position, juste en dessous)
  var vueCle = state.view + '|' + state.currentMissionId + ((state.view === 'installation-form' || state.view === 'type-list') ? '|' + state.currentTypeId + '|' + state.currentInstIndex : '');
  if (_vueRendue !== null && vueCle !== _vueRendue && typeof window.scrollTo === 'function') window.scrollTo(0, 0);
  _vueRendue = vueCle;
  // Retour d'une fiche ouverte depuis la vue d'ensemble : même position dans la liste (js/site-overview.js)
  if (state.view === 'mission-detail' && typeof state._overviewScroll === 'number') {
    var y = state._overviewScroll;
    state._overviewScroll = null;
    window.scrollTo(0, y);
  }
  if (typeof planRestaurerScroll === 'function') planRestaurerScroll(); // plan zoomé (js/plans.js)
  if (state.view === 'installation-form' || state.view === 'saisie-tableau') {
    Array.prototype.forEach.call(document.querySelectorAll('#app input[type="text"]:not([enterkeyhint])'), function (el) { el.setAttribute('enterkeyhint', 'next'); });
  }
  if (typeof hydratePhotoThumbnails === 'function') hydratePhotoThumbnails();
  if (typeof paveApresRendu === 'function') paveApresRendu(); // pavé numérique (js/pave.js)
  if (typeof premiumApresRendu === 'function') premiumApresRendu(); // coche animée, glissement, raccourci (js/premium.js)
  if (typeof confortApresRendu === 'function') confortApresRendu(); // menus par le bas, fiche protégée, ce qui manque (js/confort.js)
  if (typeof sereniteApresRendu === 'function') sereniteApresRendu(); // gaucher, astuces, valeur inhabituelle (js/serenite.js)
  if (typeof jrnVoir === 'function') { // historique des modifications (js/journal.js) : valeurs de départ
    var jm = typeof getCurrentMission === 'function' ? getCurrentMission() : null;
    if (jm && ficheAffichee()) jrnVoir(jm.installations[state.currentTypeId] && jm.installations[state.currentTypeId][state.currentInstIndex]);
    if (jm && state.view === 'saisie-tableau' && state.tableau) (jm.installations[state.tableau.typeId] || []).forEach(jrnVoir);
  }
  if (state.view === 'profil-technicien' && typeof initVisaPad === 'function') initVisaPad(); // visa (js/finitions.js)
  etiqueterChamps();
  if (typeof hydrateStorageIndicator === 'function') hydrateStorageIndicator();
  if (curseur && curseur.vue === state.view + '|' + state.currentTypeId + '|' + state.currentInstIndex) retrouverElement(curseur);
}

// PWA - Service Worker
// Le SW ne s'active jamais tout seul (pas de skipWaiting() côté install, cf. sw.js) : on affiche un
// bandeau et c'est le technicien qui décide quand actualiser, pour ne jamais couper une saisie en
// cours sur le terrain. reg.update() est aussi relancé périodiquement + au retour au premier plan,
// car le navigateur ne vérifie une nouvelle version qu'à la navigation par défaut — un onglet PWA
// laissé ouvert toute une journée de contrôle ne le détecterait sinon jamais tout seul.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('./sw.js').then(function (reg) {
      setInterval(function () { reg.update(); }, 60 * 60 * 1000);
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') reg.update();
      });
      // Un SW peut déjà être "waiting" au moment où cette page se charge (ex. l'utilisateur avait
      // fermé l'app avant de confirmer une mise à jour précédente) : 'updatefound' ne se redéclenche
      // pas dans ce cas, donc il faut vérifier explicitement ici, pas seulement via l'évènement.
      // Version déjà prête à l'ouverture (« Plus tard » la fois d'avant) et rien de saisi : elle est prise tout
      // de suite. Depuis la v2.75 l'appli est lue sur l'appareil : sans cela, on pourrait rester des semaines
      // sur une ancienne version.
      if (reg.waiting && navigator.serviceWorker.controller) {
        if (state._saisiIci) showSwUpdateBanner(reg);
        else {
          navigator.serviceWorker.addEventListener('message', function (e) { if (e.data === 'versionEnAttente') showSwUpdateBanner(reg); });
          navigator.serviceWorker.startMessages();
          reg.waiting.postMessage('skipWaitingSiSeul');
        }
      }
      reg.addEventListener('updatefound', function () {
        var newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', function () {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            showSwUpdateBanner(reg);
          }
        });
      });
    }).catch(function (err) {
      console.log('[PWA] Erreur SW:', err);
    });

    // Toute première ouverture : l'appli vient de se copier sur l'appareil, il n'y a rien à recharger (la page
    // se rechargeait au milieu de la première saisie)
    var premiereCopie = !navigator.serviceWorker.controller, reloadingAfterUpdate = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (premiereCopie) { premiereCopie = false; return; }
      if (reloadingAfterUpdate) return;
      reloadingAfterUpdate = true;
      window.location.reload();
    });
  });
}

function showSwUpdateBanner(reg) {
  if (document.getElementById('sw-update-banner')) return;
  var banner = document.createElement('div');
  banner.id = 'sw-update-banner';
  banner.className = 'sw-update-banner';
  // « Plus tard » (mission jouée en entier, 2026-12-10) : le bandeau couvrait le retour et le menu ⋯ de
  // la fiche tant qu'on n'actualisait pas ; la version est prise à la prochaine ouverture de l'appli.
  banner.innerHTML = '<span>Nouvelle version disponible</span><span class="envoi-choix-btns">' +
    '<button type="button" class="sw-update-btn" style="color:#94a0b8;">Plus tard</button>' +
    '<button type="button" class="sw-update-btn">Actualiser</button></span>';
  var btns = banner.querySelectorAll('button');
  btns[0].addEventListener('click', function () { banner.remove(); });
  btns[1].addEventListener('click', function () {
    if (reg.waiting) reg.waiting.postMessage('skipWaiting');
  });
  document.body.appendChild(banner);
}

// Appelé par saveData() (js/state.js) en cas d'échec d'écriture localStorage (quota dépassé le plus
// souvent) — auparavant complètement silencieux : la dernière saisie était perdue sans aucun
// avertissement (audit du 2026-09-18). Un seul bandeau à la fois, non auto-masqué : l'utilisateur doit
// le fermer lui-même après avoir libéré de la place, pour ne pas laisser croire que c'est résolu tout seul.
function showStorageErrorBanner() {
  if (document.getElementById('storage-error-banner')) return;
  var banner = document.createElement('div');
  banner.id = 'storage-error-banner';
  banner.className = 'storage-error-banner';
  banner.innerHTML = '<span>' + ICONS.database + ' Espace de stockage insuffisant — la dernière modification n’a PAS été enregistrée. Exportez puis supprimez d’anciennes missions.</span><button type="button" class="storage-error-banner-btn">Fermer</button>';
  banner.querySelector('button').addEventListener('click', function () {
    banner.remove();
  });
  document.body.appendChild(banner);
}

// Bandeau d'alerte données persistant (même style que le bandeau de stockage) : données illisibles
// mises de côté, onglet périmé (js/state.js). Le bouton déclenche l'action proposée.
function showDataAlertBanner(id, message, buttonLabel, onClick) {
  if (!document.body) { document.addEventListener('DOMContentLoaded', function () { showDataAlertBanner(id, message, buttonLabel, onClick); }); return; }
  if (document.getElementById(id)) return;
  var banner = document.createElement('div');
  banner.id = id;
  banner.className = 'storage-error-banner';
  banner.innerHTML = '<span>' + ICONS.database + ' ' + escapeHtml(message) + '</span><button type="button" class="storage-error-banner-btn"></button>';
  var btn = banner.querySelector('button');
  btn.textContent = buttonLabel;
  btn.addEventListener('click', onClick);
  document.body.appendChild(banner);
}

// Les champs n'enregistrent qu'à l'évènement "change" (sortie du champ). Un technicien qui saisit une
// valeur puis verrouille le téléphone ou change d'appli ne quitte jamais le champ, et Android peut
// tuer la page en arrière-plan : la dernière saisie était perdue. On force la validation du champ
// actif dès que la page passe en arrière-plan (blur déclenche "change" de façon synchrone).
function flushPendingInput() {
  var el = document.activeElement;
  if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) el.blur();
}
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'hidden') flushPendingInput();
});
window.addEventListener('pagehide', flushPendingInput);

// Bouton retour Android (v2.49) : une seule entrée d'historique était posée au démarrage. Le premier appui
// remontait d'un écran, le deuxième quittait l'appli (ou revenait à la page précédente du navigateur).
// Désormais : une fenêtre ouverte (photo, calculette, scanner, annotation, « Où mesurer ») se ferme d'abord ;
// sinon on remonte d'un écran ; l'entrée est reposée à chaque fois. À l'accueil, l'appui suivant quitte.
function retourFermerFenetre() {
  if (typeof document === 'undefined') return false;
  if (document.getElementById('gl-ecran') && typeof gilFermer === 'function') { gilFermer(); return true; } // en premier : le guide s’ouvre par-dessus les autres fenêtres ; guide INRS (js/guides-locaux.js)
  if (document.querySelector('.annot-ecran') && typeof annotFermer === 'function') { annotFermer(false); return true; }
  if (document.getElementById('qr-scanner') && typeof qrScannerFermer === 'function') { qrScannerFermer(); return true; }
  if (document.querySelector('.photo-viewer') && typeof closePhotoViewer === 'function') { closePhotoViewer(); return true; }
  if (document.getElementById('apercu-page') && typeof apercuPageFermer === 'function') { apercuPageFermer(); return true; }
  if (document.getElementById('plaque-lecture') && typeof plFermer === 'function') { plFermer(); return true; }
  if (document.querySelector('.calc-fond') && typeof calculetteFermer === 'function') { calculetteFermer(); return true; }
  if (document.querySelector('.om-overlay') && typeof omFermer === 'function') { omFermer(); return true; }
  if (state.manquesFiche) { state.manquesFiche = null; render(); return true; }
  if (document.getElementById('rch') && typeof rchFermer === 'function') { rchFermer(); return true; } // que reprendre (js/reprise-choix.js)
  return false;
}
function retourArmer() { try { history.pushState({ aeration: true }, '', ''); } catch (e) {} }

window.addEventListener('popstate', function (event) {
  event.preventDefault();
  if (retourFermerFenetre()) { retourArmer(); return; }
  if (state.view === 'home') return; // accueil : on laisse sortir au prochain appui
  if (state.view === 'installation-form') state.view = vueRetourFiche();
  else if (state.view === 'type-list') state.view = 'mission-detail';
  else if (state.view === 'add-installation-picker') state.view = 'mission-detail';
  else if (state.view === 'site-overview-group') state.view = 'mission-detail';
  else if (state.view === 'verification-depart') state.view = 'mission-detail';
  else if (state.view === 'bilan') state.view = 'mission-detail';
  else if (state.view === 'compte-rendu') state.view = 'bilan';
  else if (state.view === 'dvr') state.view = 'mission-detail';
  else if (state.view === 'a-propos') state.view = 'home';
  else if (state.view === 'preparation') state.view = 'mission-detail';
  else if (state.view === 'import-liste' || state.view === 'valeurs-ref' || state.view === 'questionnaire' || state.view === 'saisie-tableau' || state.view === 'ordre-batiments' || state.view === 'modifs-rapport' || state.view === 'relire-textes') state.view = 'mission-detail';
  else if (state.view === 'relecture') state.view = 'mission-detail';
  else if (state.view === 'docs-site') { docsSiteRetour(); retourArmer(); return; } // js/docs-site.js
  else if (state.view === 'schema-editor') state.view = 'mission-form';
  else if (state.view === 'import-conflict') state.view = 'home';
  else if (state.view === 'ed-reference') state.view = 'home';
  else if (state.view === 'base-aeration') { baRetour(); retourArmer(); return; }
  else if (state.view === 'faq' && state.rechDepuis) { state.rechDepuis = false; state.view = 'recherche'; }
  else if (state.view === 'guide-utilisation') { guideQuitter(); retourArmer(); return; } // retour à l'écran d'où l'aide a été ouverte (v2.64)
  else if (state.view === 'select-installations') state.view = 'mission-detail';
  else if (state.view === 'mission-form') state.view = 'home';
  else if (state.view === 'mission-detail') state.view = 'home';
  else if (state.view === 'profil-technicien') state.view = 'home';
  else state.view = 'home';
  window.scrollTo(0, 0);
  render();
  retourArmer();
});
retourArmer();

loadData();
if (typeof positionReprendre === 'function') positionReprendre(); // rouvrir la fiche en cours (js/reprise-position.js)
if (typeof raccourciTraiter === 'function') raccourciTraiter(); // raccourcis de l'icône de l'appli (js/premium.js)
render();
if (typeof shouldShowTour === 'function' && shouldShowTour()) startTour();

// Migration rétrocompatible des photos base64 brutes (voir js/photos.js migrateLegacyPhotos) — hors
// du chemin critique du premier rendu, ne relance un rendu que si une migration a eu lieu.
if (typeof migrateLegacyPhotos === 'function') {
  migrateLegacyPhotos().then(function (changed) { if (changed) render(); });
}

// Nom du dossier de sauvegarde auto déjà configuré (js/auto-backup.js) — hors du chemin critique
// du premier rendu, ne relance un rendu que si un dossier était déjà configuré.
if (typeof loadAutoBackupDirName === 'function') {
  loadAutoBackupDirName().then(function () { if (state._autoBackupDirName) render(); });
}

// Splash screen : animation complète au tout premier lancement, à peine visible ensuite (il imposait
// 1,4 s d'attente à chaque ouverture alors que l'appli est prête bien avant — ergonomie du 2026-10-04).
(function () {
  var SPLASH_KEY = 'aeration_splash_vu_v1', dejaVu = false;
  try { dejaVu = !!localStorage.getItem(SPLASH_KEY); localStorage.setItem(SPLASH_KEY, '1'); } catch (e) {}
  setTimeout(function () {
    var splash = document.getElementById('splash');
    if (splash) {
      splash.classList.add('fade-out');
      setTimeout(function () { splash.remove(); }, dejaVu ? 250 : 600);
    }
  }, dejaVu ? 150 : 1400);
})();
console.log('✓ App Contrôle Aération chargée');

// Mémoire d'un affichage (gros sites, 2026-12-11) : certains calculs (liste ordonnée des installations, état de
// fin de mission) sont demandés plusieurs fois pendant un même render() ; ils sont gardés jusqu'à la fin de cet
// affichage, puis oubliés (toute saisie relance un render, donc rien de périmé). Hors render (tests), pas de mémoire.
(function () {
  var renderBase = render;
  render = function () {
    var dejaEnCours = !!state._rendu;
    if (!dejaEnCours) state._rendu = {};
    try { return renderBase.apply(this, arguments); } finally {
      if (!dejaEnCours) { state._rendu = null; if (typeof positionMemoriser === 'function') positionMemoriser(); // js/reprise-position.js
        if (typeof ecranAllumeMaj === 'function') ecranAllumeMaj(); } // écran allumé dans une fiche (js/ecran-allume.js)
    }
  };
})();
