// sw.js - Service Worker Contrôle Aération
// IMPORTANT : incrémenter CACHE_NAME à chaque changement significatif de js/*.js ou main.css, sinon
// les techniciens de terrain restent bloqués sur une version périmée (cf. incident du 19/08/2026 :
// des correctifs export-pdf.js n'étaient pas pris en compte malgré un rechargement normal de la
// page, car fetch() sans option "cache" consulte le cache HTTP heuristique du navigateur avant même
// d'atteindre ce fetch handler "network-first" — un simple F5 ne suffisait pas).
const CACHE_NAME = 'aeration-v2.74';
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
  './assets/demo/mission-demo.json',
  './assets/demo/mission-demo-complete.json',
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
  // Lecture de la plaque (js/plaque-lecture.js) : chargés au premier usage, gardés hors ligne
  './js/ocr/tesseract.min.js',
  './js/ocr/worker.min.js',
  './js/ocr/tesseract-core-simd-lstm.wasm.js',
  './js/ocr/fra.traineddata',
  './js/premium.js',
  './js/confort.js',
  './js/serenite.js',
  './js/terrain-fiable.js',
  './js/page-compacte.js',
  './js/reprise-choix.js',
  './js/sur-site.js',
  './js/docs-site.js',
  './js/app.js',
  './js/main.css'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      var allOk = true;
      return Promise.all(urlsToCache.map(function (url) {
        return cache.add(url).catch(function (err) {
          allOk = false;
          console.warn('[SW] Fichier ignoré:', url, err);
        });
      })).then(function () {
        // Marqueur lu par 'activate' ci-dessous (audit du 2026-09-18) : sous connexion instable sur
        // le terrain, un seul fichier peut échouer à se mettre en cache ici sans faire échouer
        // l'installation entière (juste averti en console). Si on purge quand même les anciennes
        // versions à l'activation, ce fichier manquant n'a alors plus AUCUN exemplaire disponible
        // hors-ligne. On garde donc les anciennes caches comme filet tant qu'une mise en cache
        // complète n'a pas réussi.
        return cache.put('__precache_status__', new Response(allOk ? 'ok' : 'partial'));
      }).then(function () {
        // Versions en attente jamais activées (« Plus tard ») : retirées, sauf celle en service
        if (!allOk) return;
        return caches.open(META_CACHE).then(function (meta) { return meta.match('actif'); })
          .then(function (r) { return r ? r.text() : null; })
          .then(function (actif) {
            if (!actif) return; // version en service inconnue : on ne touche à rien
            return caches.keys().then(function (names) {
              return Promise.all(names.map(function (n) {
                if (n !== CACHE_NAME && n !== actif && n !== META_CACHE) return caches.delete(n);
              }));
            });
          }).catch(function () {});
      });
    })
    // Pas de skipWaiting() automatique ici : la nouvelle version reste "en attente" tant que
    // l'utilisateur n'a pas confirmé via le bandeau "Nouvelle version disponible" (js/app.js), pour
    // ne jamais couper une saisie en cours sur le terrain. Voir le message 'skipWaiting' ci-dessous.
  );
});

self.addEventListener('message', function (event) {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.match('__precache_status__'); })
      .then(function (statusResp) { return statusResp ? statusResp.text() : 'ok'; })
      .then(function (status) {
        if (status !== 'ok') return; // mise en cache incomplète : on ne touche pas aux anciennes versions
        return caches.keys().then(function (names) {
          return Promise.all(names.map(function (n) {
            if (n !== CACHE_NAME && n !== META_CACHE) return caches.delete(n);
          }));
        });
      })
      .then(function () { return caches.open(META_CACHE).then(function (meta) { return meta.put('actif', new Response(CACHE_NAME)); }).catch(function () {}); })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  event.respondWith(
    // cache: 'no-store' force une vraie requête réseau à chaque fois — sans ça, fetch() peut être
    // satisfait par le cache HTTP heuristique du navigateur (pas de Cache-Control côté serveur) et ne
    // jamais atteindre le réseau, malgré cette stratégie "network-first". C'est ce qui causait des
    // rapports de version périmée persistant après un rechargement normal (cf. commentaire CACHE_NAME).
    fetch(event.request, { cache: 'no-store' }).then(function (response) {
      if (response && response.status === 200) {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put(event.request, copy); });
      }
      return response;
    }).catch(function () {
      // Raccourcis de l'icône (index.html?raccourci=…) : la page en cache sans le paramètre, hors ligne
      return caches.match(event.request).then(function (r) { return r || caches.match(event.request, { ignoreSearch: true }); });
    })
  );
});
