// docs-site.js - Documents du site, pour le technicien seul (v2.63, demande de Quentin du 2026-12-14)
//
// Plan de prévention, consignes du site, notices, schémas de l'installateur… : photographiés ou joints
// (image ou PDF) pour ne pas transporter de papier, et ouverts en un toucher sur site (menu ⋯ de la
// mission › « Documents du site », ou menu ⋯ de la fiche pour ceux liés à l'installation).
//
// JAMAIS DANS LE RAPPORT : ils sont rangés à part, dans m.docsTechnicien, une liste que le rapport, le
// zip des photos et les autres sorties ne lisent pas (les documents à annexer au rapport restent dans
// m.documentsJoints, js/documents-joints.js). Le technicien peut s'en servir pour rédiger une
// observation, mais rien n'en est recopié.
//
// Données : m.docsTechnicien = [{ id, nom, source: 'image'|'pdf', pages: [photoId…], instIds: [],
// precedente: true si repris de la visite précédente }] ; pages en IndexedDB comme les photos.
// Ils suivent la mission : export .json (images embarquées), fusion, visite suivante (marqués « visite
// précédente » : un plan de prévention change d'une année sur l'autre), protection des photos.

var DOCS_SITE_MAX_PAGES = 60; // un plan de prévention dépasse souvent les 12 pages des documents annexés

function docsSite(m) {
  if (!m) return [];
  if (!Array.isArray(m.docsTechnicien)) m.docsTechnicien = [];
  return m.docsTechnicien;
}

function docsSiteDe(m, inst) {
  return inst && inst.id !== undefined ? docsSite(m).filter(function (d) { return (d.instIds || []).indexOf(inst.id) !== -1; }) : [];
}

function docsSiteParId(m, id) {
  return docsSite(m).filter(function (d) { return d.id === id; })[0] || null;
}

// ————————————————————————————————————————————
// Écran « Documents du site »
// ————————————————————————————————————————————

// Depuis la mission, ou depuis une fiche (seulement les documents de l'installation, retour à la fiche)
function docsSiteOuvrir(depuisFiche) {
  state.docsSiteFiche = depuisFiche ? { typeId: state.currentTypeId, idx: state.currentInstIndex } : null;
  state.docSiteOuvert = null;
  state.view = 'docs-site';
  render();
}

function docsSiteRetour() {
  var f = state.docsSiteFiche;
  state.docsSiteFiche = null;
  if (f) { state.currentTypeId = f.typeId; state.currentInstIndex = f.idx; state.view = 'installation-form'; }
  else navVue(navMemoire().dernier);
  render();
}

function renderDocsSite() {
  var m = getCurrentMission();
  if (!m) { state.view = 'home'; return renderHome(); }
  var f = state.docsSiteFiche, inst = f && m.installations[f.typeId] ? m.installations[f.typeId][f.idx] : null;
  var docs = inst ? docsSiteDe(m, inst) : docsSite(m);
  var h = '<button class="back-btn" onclick="docsSiteRetour();">' + ICONS.arrowLeft + ' ' + (inst ? 'Fiche' : navRetourNom()) + '</button>';
  h += '<div class="card"><h1>' + DOC_ICON + ' Documents du site</h1>' +
    '<p class="subtitle">Plan de prévention, consignes, notices, schémas… pour vous sur site. <b>Jamais dans le rapport.</b></p>';
  if (inst) h += '<p class="subtitle">Liés à : ' + escapeHtml(overviewRowTitle({ type: getInstallationType(f.typeId), inst: inst, idx: f.idx })) +
    ' · <a href="#" onclick="state.docsSiteFiche=null;render();return false;">tous les documents</a></p>';
  if (!inst) h += '<label class="btn btn-primary plan-add-label docs-site-ajout">' + ICONS.plus + ' Photographier ou joindre (photo, image, PDF)' +
    '<input type="file" accept="image/*,application/pdf,.pdf" multiple style="display:none;" onchange="docsSiteJoindre(this);"></label>';
  h += '</div>';
  if (!docs.length) h += '<div class="empty-state"><p>' + (inst ? 'Aucun document lié à cette installation.' : 'Aucun document pour ce site.') + '</p></div>';
  docs.forEach(function (d) { h += docsSiteCarteHtml(m, d); });
  return h;
}

function docsSiteCarteHtml(m, d) {
  var ouvert = state.docSiteOuvert === d.id, liees = docInstallationsLabels(m, d.instIds);
  var h = '<div class="card doc-joint docs-site-carte' + (ouvert ? ' open' : '') + '">';
  h += '<div class="doc-joint-head" onclick="state.docSiteOuvert=' + (ouvert ? 'null' : '\'' + d.id + '\'') + ';render();">';
  h += d.pages[0] ? '<img class="doc-thumb" alt="" data-photo-src="' + escapeHtml(d.pages[0]) + '">' : '<span class="doc-thumb"></span>';
  h += '<div class="doc-joint-meta"><div class="doc-joint-nom">' + escapeHtml(d.nom) + '</div><div class="subtitle">' +
    (d.source === 'pdf' ? 'PDF · ' : '') + d.pages.length + ' page' + (d.pages.length > 1 ? 's' : '') +
    (liees.length ? ' · ' + liees.length + ' installation' + (liees.length > 1 ? 's' : '') : '') +
    (d.precedente ? ' · <span class="docs-site-ancien">visite précédente, à vérifier</span>' : '') + '</div></div>';
  h += '<span class="doc-joint-chevron">' + (ouvert ? '▴' : '▾') + '</span></div>';
  // Pages : un toucher ouvre la visionneuse (zoom, glisser d'une page à l'autre)
  h += '<div class="photo-gallery doc-pages docs-site-pages">';
  d.pages.forEach(function (pid, i) {
    h += '<img class="doc-page" alt="Page ' + (i + 1) + '" data-photo-src="' + escapeHtml(pid) + '" onclick="openPhotoViewer(\'' + escapeHtml(pid) + '\');">';
  });
  h += '</div>';
  if (ouvert) {
    var items = docInstallationsList(m);
    if (items.length) {
      h += '<details class="docs-site-liens"' + (liees.length ? ' open' : '') + '><summary>Installations concernées' + (liees.length ? ' (' + liees.length + ')' : '') + '</summary><div class="doc-insts">';
      items.forEach(function (it) {
        var on = (d.instIds || []).indexOf(it.inst.id) !== -1;
        h += '<label class="doc-check"><input type="checkbox"' + (on ? ' checked' : '') + ' onchange="docsSiteLier(\'' + d.id + '\',\'' + it.type.id + '\',' + it.idx + ',this.checked);"> ' + escapeHtml(docInstallationLabel(it)) + '</label>';
      });
      h += '</div></details>';
    }
    h += '<div class="row" style="margin-top:10px;">' +
      (d.precedente ? '<button type="button" class="btn btn-gray btn-small" onclick="docsSiteMaj(\'' + d.id + '\',\'precedente\',false);">' + ICONS.check + ' Toujours valable</button>' : '') +
      '<button type="button" class="btn btn-gray btn-small" onclick="docsSiteRenommer(\'' + d.id + '\');">' + ICONS.edit + ' Renommer</button>' +
      '<button type="button" class="btn btn-gray btn-small" onclick="docsSiteSupprimer(\'' + d.id + '\');">' + ICONS.trash + ' Supprimer</button></div>';
  }
  return h + '</div>';
}

function docsSiteMaj(id, cle, valeur) {
  var d = docsSiteParId(getCurrentMission(), id);
  if (!d) return;
  if (valeur === false) delete d[cle]; else d[cle] = valeur;
  persistMissions();
  render();
}

function docsSiteLier(id, typeId, idx, on) {
  var m = getCurrentMission(), d = docsSiteParId(m, id), inst = (m.installations[typeId] || [])[idx];
  if (!d || !inst || inst.id === undefined) return;
  d.instIds = (d.instIds || []).filter(function (x) { return x !== inst.id; });
  if (on) d.instIds.push(inst.id);
  persistMissions();
}

function docsSiteRenommer(id) {
  var d = docsSiteParId(getCurrentMission(), id);
  if (!d) return;
  var nom = prompt('Nom du document (ex. « Plan de prévention 2026 ») :', d.nom);
  if (nom === null || !String(nom).trim()) return;
  d.nom = String(nom).trim().slice(0, 80);
  persistMissions();
  render();
}

function docsSiteSupprimer(id) {
  var m = getCurrentMission(), d = docsSiteParId(m, id);
  if (!d || !confirm('Supprimer « ' + d.nom + ' » ?')) return;
  m.docsTechnicien = docsSite(m).filter(function (x) { return x.id !== id; });
  persistMissions();
  var refs = (typeof referencedPhotoIds === 'function') ? referencedPhotoIds() : {};
  d.pages.forEach(function (pid) { if (!refs[pid]) deletePhotoBlob(pid).catch(function () {}); });
  state.docSiteOuvert = null;
  render();
}

// Ajout : images compressées, PDF convertis page par page (même conversion que les documents annexés)
function docsSiteJoindre(input) {
  var files = Array.prototype.slice.call(input.files || []);
  input.value = '';
  if (!files.length) return;
  var m = getCurrentMission(), avertissements = [];
  files.reduce(function (p, file) {
    return p.then(function () {
      var isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      var job = isPdf ? docPdfEnImages(file, avertissements, DOCS_SITE_MAX_PAGES) : planCompresser(file).then(function (b) { return [b]; });
      return job.then(function (blobs) {
        var pages = blobs.map(function () { return generatePhotoId(); });
        return Promise.all(blobs.map(function (b, i) { return savePhotoBlob(pages[i], b); })).then(function () {
          var nom = String(file.name || '').replace(/\.[^.]+$/, '').slice(0, 80);
          if (!nom || /^(image|photo|img)[\s_-]*\d*/i.test(nom)) nom = 'Document du ' + new Date().toLocaleDateString('fr-FR');
          var d = { id: 'ds_' + generateId(), nom: nom, source: isPdf ? 'pdf' : 'image', pages: pages, instIds: [] };
          docsSite(m).push(d);
          state.docSiteOuvert = d.id;
          persistMissions();
          render();
        });
      }).catch(function (err) { avertissements.push('« ' + file.name + ' » : ' + err.message); });
    });
  }, Promise.resolve()).then(function () {
    if (avertissements.length) alert(avertissements.join('\n\n'));
  });
}

// ————————————————————————————————————————————
// La liste suit la mission partout (sauf le rapport)
// ————————————————————————————————————————————

(function () {
  var ok = function (id) { return typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id); };
  var instIdOk = function (id) { return (typeof id === 'number' && isFinite(id)) || (typeof id === 'string' && id.length < 80); };

  // Fichier .json reçu d'un tiers : rien d'injectable dans la page
  if (typeof docsNormaliser === 'function') {
    var normaliser = docsNormaliser;
    docsNormaliser = function (m) {
      normaliser.apply(this, arguments);
      if (m.docsTechnicien === undefined) return;
      m.docsTechnicien = (Array.isArray(m.docsTechnicien) ? m.docsTechnicien : []).filter(function (d) { return d && ok(d.id) && Array.isArray(d.pages); });
      m.docsTechnicien.forEach(function (d) {
        d.nom = String(d.nom || 'Document').slice(0, 80);
        d.source = d.source === 'pdf' ? 'pdf' : 'image';
        d.pages = d.pages.filter(ok);
        d.instIds = (Array.isArray(d.instIds) ? d.instIds : []).filter(instIdOk);
        if (d.precedente) d.precedente = true; else delete d.precedente;
      });
    };
  }

  // Pages : protégées des nettoyages, embarquées dans l'export .json
  if (typeof docsPhotoIds === 'function') {
    var ids = docsPhotoIds;
    docsPhotoIds = function (m) {
      var l = ids.apply(this, arguments);
      docsSite(m).forEach(function (d) { (d.pages || []).forEach(function (p) { if (p) l.push(p); }); });
      return l;
    };
  }
  if (typeof docsImagesFromImport === 'function') {
    var depuisImport = docsImagesFromImport;
    docsImagesFromImport = function (mission) {
      // Les identifiants des pages sont remplacés : on les suit en passant par documentsJoints le temps de l'import
      var tech = docsSite(mission), avant = mission.documentsJoints;
      mission.documentsJoints = (Array.isArray(avant) ? avant : []).concat(tech);
      return depuisImport.apply(this, arguments).then(function () {
        var tous = mission.documentsJoints;
        mission.documentsJoints = tous.slice(0, tous.length - tech.length);
        mission.docsTechnicien = tous.slice(tous.length - tech.length);
        if (avant === undefined && !mission.documentsJoints.length) delete mission.documentsJoints;
      });
    };
  }

  // Visite suivante : repris, rattachements remis à jour, marqués « visite précédente »
  if (typeof docsReprendrePourVisiteSuivante === 'function') {
    var reprendre = docsReprendrePourVisiteSuivante;
    docsReprendrePourVisiteSuivante = function (m, source, idMap) {
      reprendre.apply(this, arguments);
      var memeMission = source && m && source.id === m.id; // démonstration : simple remise des identifiants
      m.docsTechnicien = JSON.parse(JSON.stringify((source && source.docsTechnicien) || [])).map(function (d) {
        d.instIds = (d.instIds || []).map(function (id) { return idMap[id]; }).filter(function (x) { return x !== undefined && x !== null; });
        if (!memeMission) d.precedente = true;
        return d;
      });
    };
  }

  // Fusion avec le fichier d'un collègue
  if (typeof docsFusionner === 'function') {
    var fusionner = docsFusionner;
    docsFusionner = function (target, incoming) {
      fusionner.apply(this, arguments);
      (incoming.docsTechnicien || []).forEach(function (x) {
        if (!Array.isArray(target.docsTechnicien)) target.docsTechnicien = [];
        if (!target.docsTechnicien.some(function (y) { return y.id === x.id; })) target.docsTechnicien.push(JSON.parse(JSON.stringify(x)));
      });
    };
  }
})();

console.log('✓ Documents du site chargés');
