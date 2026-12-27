// apercu-page.js - Voir la page d'une installation dans le rapport (v2.51, idée retenue le 2026-12-13)
//
// Depuis le menu ⋯ de la fiche : la page de cette installation, telle qu'elle sortira dans l'annexe du
// rapport PDF, sans générer tout le rapport ni chercher la page. Même moteur que le rapport
// (pdfBuildAnnexeForType de js/export-pdf.js, photos et images comprises) appliqué à cette seule
// installation ; les types présentés en tableau montrent leur ligne. Le PDF est dessiné en images
// (pdf.js, déjà utilisé pour les documents joints) : Android n'affiche pas un PDF dans une page.

function apercuPageOuvrir(typeId, idx) {
  var m = getCurrentMission();
  var inst = m && m.installations[typeId] && m.installations[typeId][idx];
  var t = getInstallationType(typeId);
  if (!inst || !t) return;
  apercuPageFermer();
  var root = document.createElement('div');
  root.id = 'apercu-page';
  root.className = 'calc-fond apercu-fond';
  root.setAttribute('onclick', 'if(event.target===this)apercuPageFermer();');
  root.innerHTML = '<div class="apercu-boite"><div class="apercu-barre"><b>Page du rapport</b>' +
    '<button type="button" class="btn btn-gray btn-small" onclick="apercuPageFermer();">Fermer</button></div>' +
    '<div class="apercu-pages"><p class="subtitle">Mise en page…</p></div></div>';
  document.body.appendChild(root);

  // Mission réduite à cette installation : le rapport n'en voit qu'une
  var m1 = Object.assign({}, m, { installations: {} });
  m1.installations[typeId] = [inst];
  // Repère cherché dans le texte des pages : l'aperçu se place sur la page de l'installation (l'annexe
  // d'un type en tableau commence par les extraits du Code du travail)
  var repere = typeof overviewRowTitle === 'function' ? overviewRowTitle({ type: t, inst: inst, idx: idx }) : '';
  apercuPageConstruire(m1, t).then(function (buf) { return apercuPageDessiner(buf, repere); })
    .catch(function (e) {
      var z = document.querySelector('#apercu-page .apercu-pages');
      if (z) z.innerHTML = '<p class="subtitle">Aperçu impossible : ' + escapeHtml(e && e.message || String(e)) + '</p>';
    });
}

function apercuPageFermer() {
  var el = document.getElementById('apercu-page');
  if (el && el.parentNode) el.parentNode.removeChild(el);
}

// Construit le PDF de la seule page de l'installation (mêmes images que le rapport) -> ArrayBuffer
function apercuPageConstruire(m1, t) {
  var docOrig = pdfBuildRapportDocDefinition;
  return ensureLib('pdf')
    .then(function () { return typeof buildPlanComposites === 'function' ? buildPlanComposites(m1) : {}; })
    .then(function (plans) {
      PDF_ASSETS.plans = plans;
      // buildRapportPdfLoaded charge photos et images puis appelle pdfBuildRapportDocDefinition : on lui
      // fait construire la seule annexe du type, le temps de cet appel
      pdfBuildRapportDocDefinition = function (resolved) {
        var list = (resolved.installations[t.id] || []);
        return { pageSize: 'A4', pageMargins: PDF_PAGE_MARGINS, defaultStyle: { font: 'Arial', fontSize: FS(20) },
          content: pdfBuildAnnexeForType(t, list) };
      };
      return buildRapportPdfLoaded(m1);
    })
    .then(function (res) {
      pdfBuildRapportDocDefinition = docOrig;
      if (typeof rapportProgresFin === 'function') rapportProgresFin();
      return new Promise(function (ok) { res.pdf.getBuffer(function (b) { ok(b); }); });
    }, function (e) { pdfBuildRapportDocDefinition = docOrig; throw e; });
}

// cible : zone d'affichage (poste de relecture, js/vue-site.js) ; sinon la fenêtre d'aperçu
function apercuPageDessiner(buf, repere, cible) {
  return ensureLib('pdfjs').then(function () {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'js/pdf.worker.min.js';
    return pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
  }).then(function (doc) {
    var zone = cible || document.querySelector('#apercu-page .apercu-pages');
    if (!zone) return;
    zone.innerHTML = '';
    var largeur = Math.min(zone.clientWidth || 600, 900) * (window.devicePixelRatio || 1);
    var suite = Promise.resolve();
    for (var n = 1; n <= Math.min(doc.numPages, 4); n++) (function (n) {
      suite = suite.then(function () { return doc.getPage(n); }).then(function (page) {
        var vp = page.getViewport({ scale: largeur / page.getViewport({ scale: 1 }).width });
        var c = document.createElement('canvas');
        c.width = vp.width; c.height = vp.height; c.className = 'apercu-canvas';
        zone.appendChild(c);
        return page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () {
          if (!repere || zone._trouve) return;
          return page.getTextContent().then(function (tc) {
            var txt = tc.items.map(function (x) { return x.str; }).join(' ').replace(/\s+/g, ' ');
            if (txt.indexOf(String(repere).replace(/\s+/g, ' ').trim()) !== -1) { zone._trouve = true; if (n > 1) c.scrollIntoView({ block: 'start' }); }
          });
        });
      });
    })(n);
    return suite;
  });
}
