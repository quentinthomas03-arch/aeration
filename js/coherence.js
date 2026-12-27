// coherence.js - Mesures physiquement impossibles entre elles (v2.48, idée retenue le 2026-12-11)
//
// Les contrôles de js/controles.js regardent une valeur à la fois (unité confondue, virgule oubliée).
// Ici, on compare des mesures qui ne peuvent pas être dans cet ordre :
//  - CTA : l'air soufflé contient l'air neuf (soufflé = air neuf + air recyclé), donc air neuf ≤ air soufflé ;
//  - CTA et ses « Locaux alimentés » : l'air neuf mesuré dans les locaux vient de la CTA, donc la somme
//    ne peut pas dépasser l'air neuf de la CTA ;
//  - groupe de débit (js/groupes.js) : les bouches d'un réseau ne peuvent pas débiter plus que la centrale
//    (CTA, extracteur) qui les dessert, pour un même sens d'air.
// Aucune valeur de référence ni seuil réglementaire : seulement une marge pour l'incertitude de mesure
// (COHERENCE_MARGE, à valider par la DT). Simple « à revérifier » dans la fiche et dans « Vérifier avant de
// partir » ; n'entre dans aucun avis.

var COHERENCE_MARGE = 0.1; // 10 % au-delà de la valeur qui devrait être la plus grande

function coherenceFr(v) { return Math.round(v).toLocaleString('fr-FR') + ' m³/h'; }
function coherenceDepasse(petit, grand) { return petit > 0 && grand > 0 && petit > grand * (1 + COHERENCE_MARGE); }

// CTA seule : air neuf > air soufflé
function coherenceCtaAirNeuf(d) {
  var n = num(d.neuf_debit), s = num(d.souf_debit);
  if (!coherenceDepasse(n, s)) return null;
  return 'Air neuf ' + coherenceFr(n) + ' supérieur à l’air soufflé ' + coherenceFr(s) +
    ' : impossible, l’air soufflé contient l’air neuf. Une des deux mesures est à revérifier.';
}

// CTA et locaux alimentés : air neuf mesuré dans les locaux > air neuf de la CTA
function coherenceCtaLocaux(m, inst) {
  if (typeof bilanCta !== 'function' || !m) return null;
  var it = overviewOrderedItems(m).filter(function (x) { return x.inst.id === inst.id; })[0];
  var r = it && bilanCta(m, it);
  if (!r || !r.an || !r.nMesure || !coherenceDepasse(r.mesure, r.an.v)) return null;
  return 'Air neuf mesuré dans les locaux alimentés ' + coherenceFr(r.mesure) + ', supérieur à l’air neuf de la CTA ' +
    coherenceFr(r.an.v) + ' : impossible si la CTA est leur seule arrivée d’air neuf. Mesures ou locaux cochés à revérifier.';
}

// Groupes de débit contenant cette centrale : somme des bouches > centrale(s), même sens d'air
function coherenceGroupes(m, typeId, inst) {
  if (typeof groupesMission !== 'function' || GROUPE_CENTRALES.indexOf(typeId) === -1) return [];
  var out = [];
  groupesMission(m).forEach(function (g) {
    if ((g.membres || []).indexOf(inst.id) === -1) return;
    var r = groupeCalcul(m, g);
    GROUPE_GRANDEURS.forEach(function (gr) {
      var k = gr.id, nk = 'n' + k.charAt(0).toUpperCase() + k.slice(1);
      if (!r.bouches[nk] || !r.centrales[nk] || !coherenceDepasse(r.bouches[k], r.centrales[k])) return;
      out.push('Groupe « ' + (g.nom || 'sans nom') + ' » : ' + gr.label.toLowerCase() + ' des bouches ' + coherenceFr(r.bouches[k]) +
        ', supérieur à la centrale ' + coherenceFr(r.centrales[k]) + ' : impossible sur un même réseau. Mesures ou rattachements à revérifier.');
    });
  });
  return out;
}

function coherenceMessages(m, typeId, inst) {
  var d = inst.data || {}, out = [];
  if (typeId === 'cta') {
    var a = coherenceCtaAirNeuf(d); if (a) out.push({ key: 'souf_debit', message: a });
    var b = coherenceCtaLocaux(m, inst); if (b) out.push({ key: 'neuf_debit', message: b });
  }
  coherenceGroupes(m, typeId, inst).forEach(function (msg) {
    out.push({ key: typeId === 'cta' ? 'souf_debit' : (GROUPE_CLE_EXTRAIT[typeId] || ''), message: msg });
  });
  return out;
}

// « Vérifier avant de partir » (appelé par installationAnomalies, js/controles.js)
function coherenceAnomalies(t, inst, m) {
  // Recyclage : mesure inexploitable ou saisie à vérifier (js/recyclage-aide.js), pas les mises en garde de l'INRS
  var recyclage = t.id === 'recyclage' && typeof rcBlocages === 'function' && !(inst.data || {})._nonControle
    ? rcBlocages(inst.data || {}).concat(rcAlertes(inst.data || {}).filter(function (a) { return a.saisie; })).map(function (x) { return { key: x.champ, message: x.texte }; }) : [];
  return coherenceMessages(m, t.id, inst).concat(recyclage).map(function (c) {
    return { label: t.id === 'recyclage' ? 'Mesure à vérifier' : 'Mesures incohérentes', message: c.message, stepIdx: typeof fieldStepIndex === 'function' ? fieldStepIndex(t.id, c.key) : null };
  });
}

// Dans la fiche : sous le débit calculé concerné
if (typeof gwComputedBadge === 'function') {
  var coherenceComputedBadgeBase = gwComputedBadge;
  gwComputedBadge = function (typeId, f, inst) {
    var h = coherenceComputedBadgeBase(typeId, f, inst), m = typeof getCurrentMission === 'function' ? getCurrentMission() : null;
    var msgs = inst ? coherenceMessages(m, typeId, inst).filter(function (c) { return c.key === f.key; }) : [];
    return h + msgs.map(function (c) { return '<div class="field-hint field-hint-warn">' + ICONS.zap + ' ' + escapeHtml(c.message) + '</div>'; }).join('');
  };
}
