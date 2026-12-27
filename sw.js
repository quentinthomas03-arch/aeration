// sw.js - Service Worker Contrôle Aération
// IMPORTANT : incrémenter CACHE_NAME à chaque livraison (= APP_VERSION, vérifié par les tests) : sans cela,
// les techniciens ne voient pas la mise à jour.
//
// Fonctionnement depuis la v2.75 (audit du 2026-12-24) : les fichiers de l'appli sont lus SUR L'APPAREIL,
// tous de la même version ; le réseau ne sert plus qu'à préparer la version suivante. Avant, chaque fichier
// était demandé au réseau d'abord, sans délai maximal : avec un réseau accroché mais muet (sous-sol, parking),
// l'appli restait bloquée à l'ouverture alors que tout était sur l'appareil, et une mise à jour en cours de
// publication pouvait mélanger deux versions.
//  - installation : tous les fichiers de la version, relus sur le serveur (cache: 'reload', GitHub les garde
//    10 minutes) ; s'il en manque un seul, l'installation échoue, l'ancienne version continue et le
//    navigateur réessaie plus tard ;
//  - activation : bandeau « Nouvelle version disponible » (js/app.js), jamais pendant une saisie ;
//  - fichier absent de la liste : réseau, 8 s au plus, puis copie gardée.
const CACHE_NAME = 'aeration-v3.2';
const META_CACHE = 'aeration-meta'; // repère de la version en service (voir 'install')
const urlsToCache = [
  './',
  './index.html',
  './manifest.json',
  './favicon.svg',
  './favicon-96x96.png',
  './apple-touch-icon.png',
  './web-app-manifest-192x192.png',
  './web-app-manifest-512x512.png',
  './web-app-manifest-maskable-512x512.png',
  './assets/logo-socotec.jpg',
  // Images du rapport : absentes jusqu'à la v2.74, le premier rapport créé sans réseau échouait
  './assets/report/banner-rapport.jpg',
  './assets/report/cta-schema.jpg',
  './assets/report/divider-box-peinture.jpg',
  './assets/report/divider-bras-aspiration.png',
  './assets/report/divider-bureaux-1.jpg',
  './assets/report/divider-bureaux-2.jpg',
  './assets/report/divider-cabines-peinture.png',
  './assets/report/divider-cta.jpg',
  './assets/report/divider-erp.png',
  './assets/report/divider-extracteur.jpg',
  './assets/report/divider-gaz-echappement-1.jpg',
  './assets/report/divider-gaz-echappement-2.jpg',
  './assets/report/divider-hottes.png',
  './assets/report/divider-installations-diverses.png',
  './assets/report/divider-local-specifique.png',
  './assets/report/divider-locaux-charge-1.jpg',
  './assets/report/divider-locaux-charge-2.jpg',
  './assets/report/divider-locaux-fumeurs.jpg',
  './assets/report/divider-menuiserie.jpg',
  './assets/report/divider-recyclage.jpg',
  './assets/report/divider-sanitaires.png',
  './assets/report/divider-sorbonnes.png',
  './assets/report/divider-torches.jpg',
  './assets/report/divider-tts.jpg',
  './assets/report/methodo-equipements.png',
  './assets/report/methodo-hottes.png',
  './assets/report/sorbonne-schema.png',
  './js/icons.js',
  './js/lazy-libs.js',
  './js/state.js',
  './js/installations-schema.js',
  './js/calculations.js',
  './js/ed-reference.js',
  './js/faq.js',
  './js/report-shared.js',
  './js/pdfmake.min.js',
  './js/vfs_fonts.js',
  './js/fonts-arial.js',
  './js/export-pdf.js',
  './js/xlsx.full.min.js',
  './js/rapso-import.js',
  './js/import-export.js',
  './js/installations.js',
  './js/photos.js',
  './js/storage-indicator.js',
  './js/wizard-steps.js',
  './js/wizard-engine.js',
  './js/fiche-page.js',
  './js/vue-bureau.js',
  './js/recalcul.js',
  './js/poste-relecture.js',
  './js/phrase.js',
  './js/planche.js',
  './js/recyclage-aide.js',
  './js/vue-site.js',
  './js/contexte-visite.js',
  './js/wizard-grid.js',
  './js/wizard-sanitaires.js',
  './js/site-overview.js',
  './js/auto-backup.js',
  './js/missions.js',
  './js/guide-utilisation.js',
  './js/selection-installations.js',
  './js/profil-technicien.js',
  './js/terrain-assist.js',
  './js/ergonomie.js',
  './js/cp-ville.js',
  './assets/cp-communes.json',
  './js/controles.js',
  './js/adoption.js',
  './js/a-propos.js',
  './js/sorties.js',
  './js/fusion.js',
  './js/dvr.js',
  './js/dossier-installation.js',
  './js/locaux-specifiques.js',
  './js/captages-inrs.js',
  './js/rapport-recyclage.js',
  './js/pictos.js',
  './js/plans.js',
  './js/documents-joints.js',
  './js/schemas.js',
  './js/schemas-pretrace.js',
  './js/seuils.js',
  './js/qr.js',
  './js/annotation.js',
  './js/creation-rapide.js',
  './js/plaque.js',
  './js/visite.js',
  './js/temps.js',
  './js/bilans.js',
  './js/groupes.js',
  './js/mesures-libres.js',
  './js/controle-annuel.js',
  './js/subjectivite.js',
  './js/coherence.js',
  './js/geste-fiche.js',
  './js/reprise-position.js',
  './js/ecran-allume.js',
  './js/installer-appli.js',
  './js/relire-textes.js',
  './js/apercu-page.js',
  './js/photo-qualite.js',
  './js/mes-textes.js',
  './js/plaque-lecture.js',
  './js/reprise-dimensions.js',
  './js/saisie-groupee.js',
  './js/journal.js',
  './js/pave.js',
  './js/plan-mesure.js',
  './js/calculette.js',
  './js/mesures.js',
  './js/import-liste.js',
  './js/import-rapport-pdf.js',
  './js/valeurs-reference.js',
  './js/questionnaire.js',
  './js/qualite.js',
  './js/finitions.js',
  './js/conditions-mesure.js',
  './js/ou-mesurer.js',
  './js/base-aeration.js',
  './js/guides-locaux.js',
  './js/recherche.js',
  './js/aides-mesure.js',
  './js/pourquoi-avis.js',
  './js/grands-sites.js',
  './js/saisie-tableau.js',
  './js/fiche-plus.js',
  './js/index-synthese.js',
  './js/rapport-plus.js',
  './js/sauvegarde.js',
  './js/constat.js',
  './js/pdf.min.js',
  './js/pdf.worker.min.js',
  './js/premium.js',
  './js/confort.js',
  './js/serenite.js',
  './js/terrain-fiable.js',
  './js/page-compacte.js',
  './js/navigation.js',
  './js/reprise-choix.js',
  './js/sur-site.js',
  './js/docs-site.js',
  './js/app.js',
  './js/main.css'
];

// Confort : leur absence n'empêche pas d'installer la version, ils seront demandés au réseau si besoin
const facultatifs = [
  './assets/demo/mission-demo.json',
  './assets/demo/mission-demo-complete.json',
  // Lecture de la plaque (js/plaque-lecture.js) : chargés au premier usage, gardés hors ligne
  './js/ocr/tesseract.min.js',
  './js/ocr/worker.min.js',
  './js/ocr/tesseract-core-simd-lstm.wasm.js',
  './js/ocr/fra.traineddata'
];

const DELAI_RESEAU = 8000;

function telecharger(cache, url, essais) {
  return fetch(new Request(url, { cache: 'reload' })).then(function (r) {
    if (!r || !r.ok) throw new Error(url + ' : ' + (r && r.status));
    return cache.put(url, r);
  }).catch(function (err) {
    if (essais > 1) return telecharger(cache, url, essais - 1);
    throw err;
  });
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(urlsToCache.map(function (url) { return telecharger(cache, url, 3); })).then(function () {
        return Promise.all(facultatifs.map(function (url) {
          return telecharger(cache, url, 2).catch(function (err) { console.warn('[SW] Fichier facultatif ignoré :', url, err); });
        }));
      });
    }).catch(function (err) {
      // Version incomplète : retirée, celle en service continue
      return caches.delete(CACHE_NAME).then(function () { throw err; });
    }).then(function () {
      // Versions en attente jamais activées (« Plus tard ») : retirées, sauf celle en service
      return caches.open(META_CACHE).then(function (meta) { return meta.match('actif'); })
        .then(function (r) { return r ? r.text() : null; })
        .then(function (actif) {
          if (!actif) return; // version en service inconnue : on ne touche à rien
          return caches.keys().then(function (names) {
            return Promise.all(names.map(function (n) {
              if (/^aeration-v/.test(n) && n !== CACHE_NAME && n !== actif) return caches.delete(n);
            }));
          });
        }).catch(function () {});
    })
    // Pas de skipWaiting() automatique ici : la nouvelle version reste "en attente" tant que
    // l'utilisateur n'a pas confirmé via le bandeau "Nouvelle version disponible" (js/app.js), pour
    // ne jamais couper une saisie en cours sur le terrain. Voir le message 'skipWaiting' ci-dessous.
  );
});

self.addEventListener('message', function (event) {
  if (event.data === 'skipWaiting') self.skipWaiting();
  // Activation sans demander (js/app.js, à l'ouverture) : seulement si l'appli n'est pas ouverte ailleurs, une
  // autre fenêtre en pleine saisie se rechargerait ; sinon le bandeau s'affiche
  if (event.data === 'skipWaitingSiSeul') {
    event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (l) {
      if (l.length <= 1) return self.skipWaiting();
      if (event.source) event.source.postMessage('versionEnAttente');
    }));
  }
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.map(function (n) {
        if (/^aeration-v/.test(n) && n !== CACHE_NAME) return caches.delete(n);
      }));
    })
      .then(function () { return caches.open(META_CACHE).then(function (meta) { return meta.put('actif', new Response(CACHE_NAME)); }).catch(function () {}); })
      .then(function () { return self.clients.claim(); })
  );
});

// Réseau avec délai maximal ; la réponse est gardée pour la prochaine fois
function reseau(request) {
  var fini = false;
  return new Promise(function (resolve, reject) {
    var minuterie = setTimeout(function () { fini = true; reject(new Error('réseau muet')); }, DELAI_RESEAU);
    fetch(request, { cache: 'no-store' }).then(function (response) {
      clearTimeout(minuterie);
      if (response && response.status === 200) {
        var copie = response.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copie); }).catch(function () {});
      }
      if (!fini) resolve(response);
    }, function (err) { clearTimeout(minuterie); if (!fini) reject(err); });
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return; // pas pour nous
  event.respondWith(
    caches.open(CACHE_NAME).then(function (cache) {
      // Ouverture de l'appli, raccourcis compris (index.html?raccourci=…) : la page de cette version
      return cache.match(request, { ignoreSearch: request.mode === 'navigate' });
    }).then(function (gardee) {
      return gardee || reseau(request).catch(function (err) {
        return caches.match(request, { ignoreSearch: true }).then(function (r) { if (r) return r; throw err; });
      });
    })
  );
});
