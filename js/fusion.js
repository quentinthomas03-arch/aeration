// fusion.js - Travailler à plusieurs sur un même site (chantier du 2026-10-03)
//
// Déroulé type : le technicien A prépare la mission et la transfère (.json) au technicien B ; chacun
// saisit ses bâtiments ; en fin de visite B renvoie son fichier, et A le FUSIONNE dans sa mission (au
// lieu de l'écraser ou d'en garder deux copies). Marche aussi avec deux missions créées séparément
// pour le même site : les installations de l'autre sont alors ajoutées, et les doublons probables
// (même type, même bâtiment, même nom) sont signalés.
//
// Règle pour une installation présente des deux côtés (même identifiant) : la version modifiée le plus
// récemment est gardée (inst.data._mod, posé à chaque saisie — cf. touchInstallation). Si les deux ont
// été modifiées, c'est signalé dans le bilan de fusion pour que le technicien vérifie.
//
// Audit du 2026-12-24 : groupes de débit, contre-visite, ordre des bâtiments, versions du rapport, matériel,
// dossier de valeurs de référence, devis et vérifications du collègue sont repris ; une installation supprimée
// ne revient plus ; une fiche avec photo que personne n'a touchée n'est plus signalée en conflit.

// Horodatage de la dernière saisie d'une installation (méta-donnée « _ », ignorée partout ailleurs)
function touchInstallation(inst) {
  if (inst && inst.data) inst.data._mod = Date.now();
}

// Une photo change d'identifiant à chaque import (js/photos.js) : on compare la photo d'origine (src) et sa
// dernière annotation (v), pas l'identifiant.
function photoSignature(p) { return p && p.id ? (p.src || p.id) + '|' + (p.v || 0) : p; }

function installationSignature(data) {
  var copy = {};
  Object.keys(data || {}).sort().forEach(function (k) {
    if (k.charAt(0) === '_') return;
    copy[k] = k === 'photo' && Array.isArray(data[k]) ? data[k].map(photoSignature) : data[k];
  });
  return JSON.stringify(copy);
}

// Identifiant de cet appareil : dit, au retour du fichier, si la mission était partie d'ici
var APPAREIL_KEY = 'aeration_appareil_v1';
function appareilId() {
  var id = null;
  try { id = localStorage.getItem(APPAREIL_KEY); if (!id) { id = 'ap_' + generateId(); localStorage.setItem(APPAREIL_KEY, id); } } catch (e) {}
  return id;
}

// Installation supprimée : on s'en souvient, pour que la fusion ne la fasse pas revenir (m._supprimees)
function suppressionNoter(m, inst) {
  if (!m || !inst || inst.id === undefined) return;
  if (!m._supprimees) m._supprimees = {};
  m._supprimees[inst.id] = Date.now();
}
function suppressionOublier(m, inst) {
  if (m && m._supprimees && inst) delete m._supprimees[inst.id];
}

// Repères de la fiche hors rapport (plaque, accès, note, épingle du plan, groupe de points…) : ceux que
// `source` a et que `data` n'a pas. L'historique et l'horodatage restent propres à chaque appareil.
var FUSION_META_PROPRES = ['_mod', '_step', '_auto', '_journal', '_termine', '_temps'];
function fusionMeta(data, source) {
  Object.keys(source || {}).forEach(function (k) {
    if (k.charAt(0) !== '_' || FUSION_META_PROPRES.indexOf(k) !== -1) return;
    var v = source[k];
    if (data[k] === undefined && v !== undefined && v !== null && v !== '') data[k] = JSON.parse(JSON.stringify(v));
  });
}

function filledFieldCount(data) {
  return Object.keys(data || {}).filter(function (k) {
    var v = data[k];
    return k.charAt(0) !== '_' && v !== '' && v !== undefined && v !== null && !(Array.isArray(v) && !v.length);
  }).length;
}

function fillEmptyFields(target, source) {
  if (!target || !source) return;
  Object.keys(source).forEach(function (k) {
    if ((target[k] === undefined || target[k] === '') && typeof source[k] !== 'object') target[k] = source[k];
  });
}

function mergeInstallationLabel(type, inst) {
  var title = overviewRowTitle({ type: type, inst: inst, idx: 0 }, 'batiment');
  return type.label + ' — ' + (inst.data.batiment ? inst.data.batiment + ' · ' : '') + title;
}

// Fusionne `incoming` dans `target` (modifié en place). Renvoie le bilan de la fusion.
function mergeMissionInto(target, incoming) {
  var report = { ajoutees: 0, misesAJour: 0, conservees: 0, identiques: 0, conflits: [], doublons: [], supprimees: 0, supprimeesAilleurs: [] };
  // Fichier parti d'ici puis revenu : on sait qui a touché quoi depuis l'envoi. Chaque date est comparée à
  // l'horloge de son propre appareil (t : envoi, ici ; ici : réception, chez le collègue).
  var recu = incoming._recu && incoming._recu.de && incoming._recu.de === appareilId() ? incoming._recu : null;
  var effacees = target._supprimees || {}, effaceesLa = incoming._supprimees || {};
  INSTALLATION_TYPES.forEach(function (t) {
    var inc = (incoming.installations || {})[t.id] || [];
    if (!inc.length) return;
    if (!target.installations[t.id]) target.installations[t.id] = [];
    var list = target.installations[t.id];
    inc.forEach(function (ii) {
      var local = list.filter(function (x) { return x.id === ii.id; })[0];
      if (!local && effacees[ii.id]) {
        // Supprimée ici : elle ne revient que si le collègue y a travaillé depuis
        var retouchee = recu ? (ii.data._mod || 0) > recu.ici : (ii.data._mod || 0) > effacees[ii.id];
        if (!retouchee) { report.supprimees++; return; }
        delete effacees[ii.id];
      }
      if (!local) {
        // Même installation créée des deux côtés indépendamment ? (même bâtiment et même nom)
        if (hasRealInstallationData(ii.data)) {
          var key = mergeInstallationLabel(t, ii);
          if (list.some(function (x) { return hasRealInstallationData(x.data) && mergeInstallationLabel(t, x) === key; })) report.doublons.push(key);
        }
        list.push(JSON.parse(JSON.stringify(ii)));
        report.ajoutees++;
        return;
      }
      if (installationSignature(local.data) === installationSignature(ii.data)) { fusionMeta(local.data, ii.data); report.identiques++; return; }
      var mL = local.data._mod || 0, mI = ii.data._mod || 0;
      var takeIncoming = (mL || mI) ? mI > mL : filledFieldCount(ii.data) > filledFieldCount(local.data);
      var iciTouchee = !recu || mL > recu.t, laTouchee = !recu || mI > recu.ici;
      if (iciTouchee !== laTouchee) takeIncoming = laTouchee;
      else if (!iciTouchee) takeIncoming = false; // personne n'y a touché
      if (iciTouchee && laTouchee && mL && mI && hasRealInstallationData(local.data) && hasRealInstallationData(ii.data)) {
        report.conflits.push(mergeInstallationLabel(t, takeIncoming ? ii : local) + (takeIncoming ? ' (version reçue gardée)' : ' (votre version gardée)'));
      }
      if (takeIncoming) {
        var avant = local.data;
        local.data = JSON.parse(JSON.stringify(ii.data));
        // Même photo des deux côtés : on garde celle d'ici (avec l'original d'une photo annotée)
        if (Array.isArray(local.data.photo) && Array.isArray(avant.photo)) local.data.photo = local.data.photo.map(function (p) {
          return avant.photo.filter(function (x) { return photoSignature(x) === photoSignature(p); })[0] || p;
        });
        fusionMeta(local.data, avant);
        report.misesAJour++;
      } else { fusionMeta(local.data, ii.data); report.conservees++; }
    });
  });
  // Supprimées par le collègue mais encore ici : rien n'est effacé sans vous, elles sont listées
  INSTALLATION_TYPES.forEach(function (t) {
    (target.installations[t.id] || []).forEach(function (x) { if (effaceesLa[x.id]) report.supprimeesAilleurs.push(mergeInstallationLabel(t, x)); });
  });

  // Données de mission : celles de la mission locale priment, les champs vides sont complétés
  target.typesSelectionnes = (target.typesSelectionnes || []).concat((incoming.typesSelectionnes || []).filter(function (x) {
    return (target.typesSelectionnes || []).indexOf(x) === -1;
  }));
  ['donneesInternes', 'infosClient', 'intervenantSite', 'infosSiteIntervention', 'descriptionLocaux'].forEach(function (k) {
    if (!target[k]) target[k] = {};
    fillEmptyFields(target[k], incoming[k]);
  });
  var ids = (target.appareilsMesure || []).map(function (a) { return a.id; });
  target.appareilsMesure = (target.appareilsMesure || []).concat((incoming.appareilsMesure || []).filter(function (a) { return ids.indexOf(a.id) === -1; }));
  if (target.documentsTransmis && incoming.documentsTransmis) {
    ['documents', 'notice'].forEach(function (k) {
      (target.documentsTransmis[k] || []).forEach(function (d, i) { fillEmptyFields(d, (incoming.documentsTransmis[k] || [])[i]); });
    });
    if (!target.documentsTransmis.observations) target.documentsTransmis.observations = incoming.documentsTransmis.observations || '';
  }
  if (incoming.compteRendu && !(target.compteRendu && target.compteRendu.signature)) target.compteRendu = incoming.compteRendu;
  // Plans du site (js/plans.js) : ceux du collègue absents de la mission locale sont ajoutés
  (incoming.plans || []).forEach(function (p) {
    if (!Array.isArray(target.plans)) target.plans = [];
    if (!target.plans.some(function (x) { return x.id === p.id; })) target.plans.push(JSON.parse(JSON.stringify(p)));
  });
  if (typeof docsFusionner === 'function') docsFusionner(target, incoming); // documents joints, schémas
  if (!target.notesSite && incoming.notesSite) target.notesSite = incoming.notesSite;
  fusionReglages(target, incoming);
  if (incoming.relecture && (!target.relecture || (incoming.relecture.t || 0) > (target.relecture.t || 0))) target.relecture = incoming.relecture; // js/qualite.js
  return report;
}

// Réglages de la mission faits par le collègue. Ce qui existe déjà ici est gardé ; le reste est complété.
function fusionReglages(target, incoming) {
  var copie = function (v) { return JSON.parse(JSON.stringify(v)); };
  var completer = function (cle) { // objet { clé: valeur } : clés absentes ici
    var src = incoming[cle];
    if (!src || typeof src !== 'object' || Array.isArray(src)) return;
    if (!target[cle]) target[cle] = {};
    Object.keys(src).forEach(function (k) { if (target[cle][k] === undefined || target[cle][k] === '') target[cle][k] = copie(src[k]); });
    if (!Object.keys(target[cle]).length) delete target[cle];
  };
  ['devis', '_materiel', '_mesVerifs'].forEach(completer);
  if (!target.contreVisite && incoming.contreVisite) target.contreVisite = copie(incoming.contreVisite);
  // Ordre de visite : le vôtre, suivi des bâtiments que vous n'aviez pas
  if (Array.isArray(incoming.ordreBatiments) && incoming.ordreBatiments.length) {
    var ordre = Array.isArray(target.ordreBatiments) ? target.ordreBatiments : [];
    target.ordreBatiments = ordre.concat(incoming.ordreBatiments.filter(function (b) { return ordre.indexOf(b) === -1; }));
  }
  // Groupes de débit : ajoutés ; un groupe connu des deux côtés réunit les installations cochées par chacun
  (Array.isArray(incoming.groupes) ? incoming.groupes : []).forEach(function (g) {
    if (!g || !g.id) return;
    if (!Array.isArray(target.groupes)) target.groupes = [];
    var ici = target.groupes.filter(function (x) { return x.id === g.id; })[0];
    if (!ici) { target.groupes.push(copie(g)); return; }
    ici.membres = (ici.membres || []).concat((g.membres || []).filter(function (id) { return (ici.membres || []).indexOf(id) === -1; }));
    ['nom', 'ref', 'grandeur'].forEach(function (k) { if (!ici[k] && g[k]) ici[k] = g[k]; });
  });
  // Versions du rapport déjà émises : la liste la plus longue, avec la version en cours qui va avec
  if (Array.isArray(incoming.revisions) && incoming.revisions.length > (target.revisions || []).length) {
    target.revisions = copie(incoming.revisions);
    if (!target.donneesInternes) target.donneesInternes = {};
    ['natureRevision', 'dateRapport', 'numeroChrono'].forEach(function (k) {
      if (incoming.donneesInternes && incoming.donneesInternes[k]) target.donneesInternes[k] = incoming.donneesInternes[k];
    });
  }
  // Dossier de valeurs de référence
  if (incoming.dvr && typeof incoming.dvr === 'object') {
    if (!target.dvr || (!target.dvr.actif && incoming.dvr.actif)) target.dvr = copie(incoming.dvr);
    else Object.keys(incoming.dvr).forEach(function (k) {
      var v = incoming.dvr[k], ici = target.dvr[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && ici && typeof ici === 'object') {
        Object.keys(v).forEach(function (x) { if (ici[x] === undefined || ici[x] === '') ici[x] = copie(v[x]); });
      } else if ((ici === undefined || ici === null || ici === '') && v !== undefined && v !== null) target.dvr[k] = copie(v);
    });
  }
}

function mergeReportText(r) {
  var lines = ['Fusion terminée :',
    '• ' + r.ajoutees + ' installation(s) ajoutée(s)',
    '• ' + r.misesAJour + ' mise(s) à jour avec la version reçue',
    '• ' + (r.conservees + r.identiques) + ' inchangée(s)'];
  if (r.supprimees) lines.push('• ' + r.supprimees + ' supprimée(s) ici, non remise(s)');
  if (r.supprimeesAilleurs && r.supprimeesAilleurs.length) {
    lines.push('', '⚠️ Supprimées par votre collègue, gardées ici — à supprimer si vous êtes d’accord :');
    r.supprimeesAilleurs.slice(0, 8).forEach(function (c) { lines.push('- ' + c); });
    if (r.supprimeesAilleurs.length > 8) lines.push('- … et ' + (r.supprimeesAilleurs.length - 8) + ' autre(s)');
  }
  if (r.conflits.length) {
    lines.push('', '⚠️ Modifiées sur les deux appareils (la plus récente est gardée, à vérifier) :');
    r.conflits.slice(0, 8).forEach(function (c) { lines.push('- ' + c); });
    if (r.conflits.length > 8) lines.push('- … et ' + (r.conflits.length - 8) + ' autre(s)');
  }
  if (r.doublons.length) {
    lines.push('', '⚠️ Doublons possibles (même bâtiment, même nom) — à supprimer si besoin :');
    r.doublons.slice(0, 8).forEach(function (c) { lines.push('- ' + c); });
    if (r.doublons.length > 8) lines.push('- … et ' + (r.doublons.length - 8) + ' autre(s)');
  }
  return lines.join('\n');
}

// Fusion effective + nettoyage des photos reçues non retenues (versions écartées)
function applyMerge(target, incoming) {
  var report = mergeMissionInto(target, incoming);
  persistMissions();
  if (typeof deleteMissionPhotoBlobs === 'function') deleteMissionPhotoBlobs(incoming);
  state.currentMissionId = target.id;
  state.view = 'mission-detail';
  render();
  alert(mergeReportText(report));
  return report;
}

// Menu « ⋯ » de la mission : fusionner le fichier d'un collègue, quel que soit son identifiant
function triggerMergeMission() {
  var input = document.getElementById('merge-mission-input');
  if (!input) {
    input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.style.display = 'none';
    input.id = 'merge-mission-input';
    input.onchange = function (e) {
      var file = e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (ev) { mergeMissionFromText(ev.target.result); };
      reader.readAsText(file);
    };
    document.body.appendChild(input);
  }
  input.value = '';
  input.click();
}

function mergeMissionFromText(text) {
  var target = getCurrentMission();
  if (!target) return;
  var incoming;
  try { incoming = extractMissionFromImportData(JSON.parse(text)); } catch (e) { incoming = null; }
  if (!incoming || !incoming.installations) { alert('Format non reconnu.\n\nChoisissez un fichier de mission Contrôle Aération (.json).'); return; }
  normalizeMission(incoming);
  restoreMissionPhotosFromImport(incoming).then(function () { applyMerge(target, incoming); })
    .catch(function (err) { alert('Erreur lors de la fusion :\n\n' + err.message); });
}

console.log('✓ Fusion de missions chargée');
