// recalcul.js - Fiches enregistrées dont le résultat ne correspond plus à la saisie (audit du 2026-12-24)
//
// Jusqu'à la v2.74, une mesure effacée ou remplacée par « / » laissait en place l'ancien résultat et son avis,
// et « 1 200 » était lu 1. Les calculs sont corrigés, mais une fiche déjà enregistrée garde ses valeurs tant
// qu'on ne la modifie pas. Rien n'est changé en silence (le rapport est peut-être déjà parti) : la page
// mission liste les fiches concernées, le technicien les ouvre, les recalcule ou les laisse telles quelles.
//
// Une fiche n'est signalée que si son avis change au recalcul, ou si un résultat chiffré n'a plus de mesure.

var _recalculVu = {}; // par mission : liste établie une fois par ouverture, puis à chaque fiche modifiée

// Résultat gardé fiche par fiche (v2.76) : modifier une fiche ne recalcule plus toutes les autres (1,2 s pour 260)
var _recalculFiche = typeof WeakMap === 'function' ? new WeakMap() : null;
function recalculEcart(type, inst) {
  var mod = inst && inst.data && inst.data._mod, vu = _recalculFiche && mod && _recalculFiche.get(inst);
  if (vu && vu.data === inst.data && vu.mod === mod) return vu.ecart;
  var ecart = recalculEcartCalcul(type, inst);
  if (_recalculFiche && mod) _recalculFiche.set(inst, { data: inst.data, mod: mod, ecart: ecart });
  return ecart;
}

function recalculEcartCalcul(type, inst) {
  var d = inst && inst.data;
  if (!d || d._nonControle || !CALC_RULES[type.id] || !hasRealInstallationData(d)) return null;
  var essai = { data: JSON.parse(JSON.stringify(d)) };
  applyCalculations(type.id, essai);
  var cle = resolveAvisFieldKey(type), avant = cle ? d[cle] || '' : '', apres = cle ? essai.data[cle] || '' : '';
  if (avant && avant !== apres) return { avant: avant, apres: apres };
  var vides = type.fields.filter(function (f) {
    return f.type === 'computed' && /\d/.test(d[f.key]) && !isNaN(num(d[f.key])) && essai.data[f.key] === '';
  });
  return vides.length ? { avant: avant, apres: apres, vides: vides.map(function (f) { return f.label; }) } : null;
}

function recalculSignature(m) {
  return INSTALLATION_TYPES.map(function (t) {
    return (m.installations[t.id] || []).map(function (i) { return i.id + ':' + ((i.data && i.data._mod) || ''); }).join(',');
  }).join('|');
}

// [{ type, inst, idx, avant, apres }]
function recalculFiches(m) {
  var sig = recalculSignature(m), vu = _recalculVu[m.id];
  if (vu && vu.sig === sig) return vu.liste;
  var liste = [], laissees = m._recalculLaisse || [];
  INSTALLATION_TYPES.forEach(function (t) {
    (m.installations[t.id] || []).forEach(function (inst, idx) {
      if (laissees.indexOf(inst.id) !== -1) return;
      var e = recalculEcart(t, inst);
      if (e) liste.push({ type: t, inst: inst, idx: idx, avant: e.avant, apres: e.apres, vides: e.vides });
    });
  });
  _recalculVu[m.id] = { sig: sig, liste: liste };
  return liste;
}

function recalculCarteHtml(m) {
  var l = recalculFiches(m);
  if (!l.length) return '';
  var un = l.length === 1;
  return '<div class="card recalcul-carte"><div style="font-weight:600;">' + (un ? 'Une fiche a un résultat à revoir' : l.length + ' fiches ont un résultat à revoir') + '</div>' +
    '<p class="subtitle" style="margin:4px 0 8px;">Enregistrées avec une ancienne version : le résultat affiché ne correspond plus aux mesures saisies.</p>' +
    l.slice(0, 8).map(function (x) {
      return '<button type="button" class="vb-ligne" onclick="openOverviewInstallation(\'' + x.type.id + '\',' + x.idx + ');"><span class="vb-texte"><b>' +
        escapeHtml(docInstallationLabel({ type: x.type, inst: x.inst })) + '</b><br>' +
        (x.avant !== x.apres ? escapeHtml(x.avant) + ' → ' + escapeHtml(x.apres || 'pas d’avis, mesure manquante') : 'Sans mesure : ' + escapeHtml(x.vides.join(', '))) +
        '</span><span class="vb-fleche">›</span></button>';
    }).join('') + (l.length > 8 ? '<p class="subtitle">et ' + (l.length - 8) + ' autres</p>' : '') +
    '<div class="envoi-choix-btns" style="margin-top:8px;"><button type="button" class="btn btn-primary btn-small" onclick="recalculAppliquer();">Recalculer</button>' +
    '<button type="button" class="btn btn-gray btn-small" onclick="recalculLaisser();">Laisser tel quel</button></div></div>';
}

function recalculAppliquer() {
  var m = getCurrentMission();
  if (!m) return;
  recalculFiches(m).forEach(function (x) {
    applyCalculations(x.type.id, x.inst);
    touchInstallation(x.inst); // la fiche a changé : fusion, relecture et contrôles en tiennent compte
    if (_recalculFiche) _recalculFiche.delete(x.inst);
  });
  delete _recalculVu[m.id];
  persistMissions();
  render();
}

function recalculLaisser() {
  var m = getCurrentMission();
  if (!m) return;
  m._recalculLaisse = (m._recalculLaisse || []).concat(recalculFiches(m).map(function (x) { return x.inst.id; }));
  delete _recalculVu[m.id];
  persistMissions();
  render();
}

console.log('✓ Recalcul des anciennes fiches chargé');
