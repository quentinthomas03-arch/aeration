// plan-mesure.js - Surface et volume mesurés sur le plan, plan à côté de la fiche (v2.56, idées retenues
// par Quentin le 2026-12-13). Rien de tout cela n'apparaît dans une mission sans plan.
//
// Mesurer : sous le volume d'un local (bureaux, ERP, local spécifique, box, extracteur), « Mesurer sur le
// plan » ouvre le plan. L'échelle se règle une fois par plan en touchant les deux bouts d'une longueur
// connue (porte, cote du plan). On touche ensuite les coins du local : la surface s'affiche, on donne la
// hauteur sous plafond, et le volume s'écrit dans la fiche (retour à la fiche). Le contour est gardé
// (inst.data._surfacePlan) et la surface rappelée sous la case.
//
// Plan à côté de la fiche : en paysage, la colonne de gauche (js/fiche-plus.js) passe de la liste au plan ;
// l'épingle de la fiche ouverte est en surbrillance, toucher une autre épingle ouvre sa fiche.

var PM_CHAMPS = ['volume', 'volume_local'];
var PM_HAUTEUR_KEY = 'aeration_pm_hauteur_v1';

function pmFr(v, dec) { return (Math.round(v * Math.pow(10, dec)) / Math.pow(10, dec)).toLocaleString('fr-FR', { maximumFractionDigits: dec }); }

function pmActif(plan) {
  var pm = state.planMesure;
  return !!(pm && state.view === 'mission-detail' && state.overviewMode === 'plan' && (!plan || pm.planId === plan.id));
}

// Bouton sous la case de volume (js/wizard-engine.js gwBigNumber)
function pmBoutonHtml(typeId, f, inst) {
  if (PM_CHAMPS.indexOf(f.key) === -1 || !inst) return '';
  var m = getCurrentMission();
  if (!m || typeof missionPlans !== 'function' || !missionPlans(m).length) return '';
  var s = inst.data._surfacePlan, rappel = s && s.key === f.key && String(inst.data[f.key]) === String(s.v) ? '<div class="field-hint pm-rappel">Mesuré sur le plan : ' + pmFr(s.s, 1) + ' m² × ' + pmFr(s.h, 2) + ' m</div>' : '';
  return rappel + '<button type="button" class="today-btn pm-btn" onclick="pmDemarrer(\'' + typeId + '\',' + state.currentInstIndex + ',\'' + f.key + '\');">' +
    (typeof PLAN_ICON !== 'undefined' ? PLAN_ICON : '') + ' Mesurer sur le plan</button>';
}

function pmDemarrer(typeId, idx, key) {
  var m = getCurrentMission(), inst = m && m.installations[typeId] && m.installations[typeId][idx];
  if (!inst || !missionPlans(m).length) return;
  var plan = planDe(m, inst) || planSuggere(m, inst), s = inst.data._surfacePlan;
  var pts = s && s.key === key && s.planId === plan.id && Array.isArray(s.pts) ? s.pts.slice() : [];
  state.planMesure = { typeId: typeId, idx: idx, key: key, planId: plan.id, etape: plan.echelle ? 'coins' : 'echelle', ech: [], pts: pts,
    retour: { view: state.view, mode: state.overviewMode, zoom: state.planZoom, planScroll: state.planScroll } };
  state.planCourant = plan.id;
  state.planFocus = null;
  state.planPlacement = null;
  state.overviewMode = 'plan';
  state.view = 'mission-detail';
  state.planZoom = 1; state.planScroll = null;
  render();
  if (typeof planVersBandeau === 'function') planVersBandeau(); // le plan et la consigne, pas l'en-tête de la mission
}

function pmFin() {
  var r = state.planMesure && state.planMesure.retour;
  state.planMesure = null;
  if (r) { state.view = r.view; state.overviewMode = r.mode; state.planZoom = r.zoom; state.planScroll = r.planScroll; }
  render();
}

// Hauteur / largeur de l'image (les points sont rangés de 0 à 1 sur chaque axe)
function pmRapport(plan) {
  var img = document.querySelector('.plan-img[data-plan="' + plan.id + '"]');
  if (img && img.naturalWidth) return img.naturalHeight / img.naturalWidth;
  var r = typeof _planRatios !== 'undefined' && _planRatios[plan.id];
  return r ? 1 / r : (plan.echelle && plan.echelle.r) || 1;
}

function pmDistance(a, b, r) { var dx = b.x - a.x, dy = (b.y - a.y) * r; return Math.sqrt(dx * dx + dy * dy); }

// Surface en m² d'un contour (formule du lacet), échelle en mètres par largeur de plan
function pmSurface(pts, r, metresParLargeur) {
  if (!pts || pts.length < 3) return 0;
  var s = 0;
  for (var i = 0; i < pts.length; i++) {
    var a = pts[i], b = pts[(i + 1) % pts.length];
    s += a.x * (b.y * r) - b.x * (a.y * r);
  }
  return Math.abs(s) / 2 * metresParLargeur * metresParLargeur;
}

function pmToucher(ev, planId) {
  var pm = state.planMesure;
  if (!pm || pm.planId !== planId) return;
  if (state._planPincementFin && Date.now() - state._planPincementFin < 400) return;
  var img = ev.currentTarget.querySelector('.plan-img'), r = (img || ev.currentTarget).getBoundingClientRect();
  var x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return;
  var p = { x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 };
  if (pm.etape === 'echelle') { if (pm.ech.length >= 2) pm.ech = []; pm.ech.push(p); }
  else pm.pts.push(p);
  render();
}

function pmEchelleValider() {
  var pm = state.planMesure, m = getCurrentMission(), plan = m && missionPlans(m).filter(function (p) { return p.id === pm.planId; })[0];
  var el = document.getElementById('pm-longueur'), L = el ? parseFloat(String(el.value).replace(',', '.')) : NaN;
  if (!plan || pm.ech.length !== 2) return;
  if (!(L > 0 && L < 1000)) { alert('Indiquez la longueur réelle entre les deux points, en mètres (ex. 0,90 pour une porte).'); return; }
  var r = pmRapport(plan), d = pmDistance(pm.ech[0], pm.ech[1], r);
  if (!(d > 0.002)) { alert('Les deux points sont trop proches : touchez les deux bouts de la longueur.'); return; }
  plan.echelle = { m: L / d, r: r };
  persistMissions();
  pm.etape = 'coins';
  pm.ech = [];
  render();
}

function pmEcrire() {
  var pm = state.planMesure, m = getCurrentMission(), plan = m && missionPlans(m).filter(function (p) { return p.id === pm.planId; })[0];
  var inst = m && m.installations[pm.typeId] && m.installations[pm.typeId][pm.idx];
  var el = document.getElementById('pm-hauteur'), h = el ? parseFloat(String(el.value).replace(',', '.')) : NaN;
  if (!plan || !inst || !plan.echelle) return;
  if (!(h > 0 && h < 50)) { alert('Indiquez la hauteur sous plafond du local, en mètres.'); return; }
  var s = pmSurface(pm.pts, pmRapport(plan), plan.echelle.m);
  if (!(s > 0)) return;
  var v = s * h;
  try { localStorage.setItem(PM_HAUTEUR_KEY, String(h)); } catch (e) {}
  if (typeof jrnVoir === 'function') jrnVoir(inst);
  inst.data[pm.key] = v >= 10 ? String(Math.round(v)) : pmFr(v, 1);
  inst.data._surfacePlan = { v: inst.data[pm.key], key: pm.key, planId: plan.id, pts: pm.pts.slice(), s: Math.round(s * 100) / 100, h: h };
  if (typeof touchInstallation === 'function') touchInstallation(inst);
  if (typeof applyCalculations === 'function') applyCalculations(pm.typeId, inst);
  persistMissions();
  pmFin();
}

function pmBarreHtml(m, plan) {
  var pm = state.planMesure, inst = m.installations[pm.typeId] && m.installations[pm.typeId][pm.idx];
  var nom = inst ? overviewRowTitle({ type: getInstallationType(pm.typeId), inst: inst, idx: pm.idx }) : '';
  var h = '<div class="plan-placing-bar pm-barre" id="plan-placing-bar">';
  if (pm.etape === 'echelle') {
    h += '<div><b>Échelle du plan</b> : touchez les deux bouts d’une longueur connue (une porte, une cote écrite sur le plan).</div>';
    if (pm.ech.length === 2) {
      h += '<div class="pm-ligne"><label for="pm-longueur">Longueur réelle (m)</label><input type="text" class="input pm-champ" id="pm-longueur" inputmode="decimal" placeholder="0,90">' +
        '<button type="button" class="btn btn-primary btn-small" onclick="pmEchelleValider();">' + ICONS.check + ' Valider l’échelle</button></div>';
    } else h += '<div class="subtitle">' + pm.ech.length + ' point sur 2.</div>';
    if (plan.echelle) h += '<button type="button" class="btn btn-gray btn-small" onclick="state.planMesure.etape=\'coins\';state.planMesure.ech=[];render();">Garder l’échelle actuelle</button>';
    return h + '</div>';
  }
  var s = pmSurface(pm.pts, pmRapport(plan), plan.echelle.m);
  h += '<div>Touchez les coins de <b>' + escapeHtml(nom) + '</b>, dans l’ordre.</div>';
  h += '<div class="subtitle">' + pm.pts.length + ' coin' + (pm.pts.length > 1 ? 's' : '') + (s > 0 ? ' · surface <b>' + pmFr(s, 1) + ' m²</b>' : '') + '</div>';
  if (s > 0) {
    var hm = ''; try { hm = localStorage.getItem(PM_HAUTEUR_KEY) || ''; } catch (e) {}
    var anc = inst && inst.data._surfacePlan; if (anc && anc.key === pm.key) hm = String(anc.h);
    h += '<div class="pm-ligne"><label for="pm-hauteur">Hauteur sous plafond (m)</label><input type="text" class="input pm-champ" id="pm-hauteur" inputmode="decimal" value="' + escapeHtml(hm.replace('.', ',')) + '" oninput="pmApercu(' + s + ');">' +
      '<button type="button" class="btn btn-primary btn-small" id="pm-ecrire" onclick="pmEcrire();">' + ICONS.check + ' ' + pmLibelleEcrire(s, hm) + '</button></div>';
  }
  h += '<div class="row pm-actions">' + (pm.pts.length ? '<button type="button" class="btn btn-gray btn-small" onclick="state.planMesure.pts.pop();render();">Effacer le dernier coin</button>' : '') +
    '<button type="button" class="btn btn-gray btn-small" onclick="state.planMesure.etape=\'echelle\';state.planMesure.ech=[];render();">Changer l’échelle</button></div>';
  return h + '</div>';
}

function pmLibelleEcrire(s, hTxt) {
  var h = parseFloat(String(hTxt || '').replace(',', '.'));
  return h > 0 ? 'Écrire le volume : ' + pmFr(s * h, s * h >= 10 ? 0 : 1) + ' m³' : 'Écrire le volume';
}

function pmApercu(s) {
  var el = document.getElementById('pm-hauteur'), b = document.getElementById('pm-ecrire');
  if (el && b) b.innerHTML = ICONS.check + ' ' + pmLibelleEcrire(s, el.value);
}

// Points et contour posés sur le plan
function pmDessinHtml(plan) {
  var pm = state.planMesure, pts = pm.etape === 'echelle' ? pm.ech : pm.pts, h = '';
  if (pts.length > 1) {
    var poly = pts.map(function (p) { return (p.x * 1000).toFixed(1) + ',' + (p.y * 1000).toFixed(1); }).join(' ');
    var ferme = pm.etape === 'coins' && pts.length > 2;
    h += '<svg class="pm-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">' +
      (ferme ? '<polygon points="' + poly + '" class="pm-poly"/>' : '<polyline points="' + poly + '" class="pm-ligne-svg"/>') + '</svg>';
  }
  pts.forEach(function (p, i) {
    h += '<span class="pm-point' + (pm.etape === 'echelle' ? ' pm-ech' : '') + '" style="left:' + (p.x * 100).toFixed(2) + '%;top:' + (p.y * 100).toFixed(2) + '%;">' + (pm.etape === 'echelle' ? '' : i + 1) + '</span>';
  });
  return h;
}

// Écran du plan pendant une mesure (appelé par renderPlanView, js/plans.js)
function pmRenderPlan(m, plan) {
  var zoom = planZoomBorne(state.planZoom), plans = missionPlans(m);
  var h = '<button type="button" class="back-btn" id="plan-placement-retour" onclick="pmFin();">' + ICONS.arrowLeft + ' Retour à la fiche</button>';
  if (plans.length > 1) {
    h += '<div class="plan-tabs">' + plans.map(function (p) {
      return '<button type="button" class="home-filter' + (p.id === plan.id ? ' active' : '') + '" onclick="state.planMesure.planId=\'' + p.id + '\';state.planMesure.pts=[];state.planMesure.etape=' +
        '(missionPlans(getCurrentMission()).filter(function(x){return x.id===\'' + p.id + '\';})[0].echelle?\'coins\':\'echelle\');state.planCourant=\'' + p.id + '\';render();">' + escapeHtml(p.nom) + '</button>';
    }).join('') + '</div>';
  }
  h += pmBarreHtml(m, plan) + planZoomBarHtml(zoom);
  var ratio = typeof _planRatios !== 'undefined' && _planRatios[plan.id] ? ' style="aspect-ratio:' + _planRatios[plan.id] + ';"' : '';
  h += '<div class="plan-cadre"><div class="plan-viewport" id="plan-viewport" onscroll="planMemoriserScroll(this);">' +
    '<div class="plan-stage placing pm-stage" style="width:' + Math.round(zoom * 100) + '%;" onclick="planStageClick(event,\'' + plan.id + '\');">';
  h += plan.photoId ? '<img class="plan-img" alt="" data-plan="' + plan.id + '"' + ratio + ' data-photo-src="' + escapeHtml(plan.photoId) + '">'
    : '<img class="plan-img" alt="" data-plan="' + plan.id + '"' + ratio + ' src="' + planImageSrc(plan) + '">';
  h += pmDessinHtml(plan) + '</div></div></div>';
  return h;
}

// ————————————————————————————————————————————
// Plan à côté de la fiche (écran à l'horizontale)
// ————————————————————————————————————————————

function fpPlanOngletsHtml(m) {
  if (!m || typeof missionPlans !== 'function' || !missionPlans(m).length) return '';
  var surPlan = state.fpLateral === 'plan';
  return '<div class="fp-onglets"><button type="button" class="home-filter' + (surPlan ? '' : ' active') + '" onclick="state.fpLateral=\'liste\';render();">Liste</button>' +
    '<button type="button" class="home-filter' + (surPlan ? ' active' : '') + '" onclick="state.fpLateral=\'plan\';render();">' + (typeof PLAN_ICON !== 'undefined' ? PLAN_ICON : '') + ' Plan</button></div>';
}

function fpPlanHtml(m) {
  var inst = m.installations[state.currentTypeId] && m.installations[state.currentTypeId][state.currentInstIndex];
  var plans = missionPlans(m), plan = plans.filter(function (p) { return p.id === state.fpPlan; })[0] || (inst && planDe(m, inst)) || currentPlan(m);
  var h = '';
  if (plans.length > 1) {
    h += '<select class="input fp-plan-choix" aria-label="Plan affiché" onchange="state.fpPlan=this.value;render();">' + plans.map(function (p) {
      return '<option value="' + p.id + '"' + (p.id === plan.id ? ' selected' : '') + '>' + escapeHtml(p.nom) + '</option>';
    }).join('') + '</select>';
  }
  var actif = state.currentTypeId + ':' + state.currentInstIndex;
  h += '<div class="fp-plan"><img class="plan-img" alt="" data-plan="' + plan.id + '"' + (plan.photoId ? ' data-photo-src="' + escapeHtml(plan.photoId) + '"' : ' src="' + planImageSrc(plan) + '"') + '>';
  planPlacedItems(m, plan.id).forEach(function (p) {
    var k = p.it.type.id + ':' + p.it.idx;
    h += '<button type="button" class="plan-pin fp-pin ' + p.it.status.cls + (k === actif ? ' selected' : '') + '" style="left:' + (p.x * 100).toFixed(2) + '%;top:' + (p.y * 100).toFixed(2) + '%;" ' +
      'title="' + escapeHtml(p.it.type.label + ' — ' + overviewRowTitle(p.it)) + '" onclick="gsAllerFiche(\'' + p.it.type.id + '\',' + p.it.idx + ');">' + p.n + '</button>';
  });
  h += '</div>';
  if (inst && !planDe(m, inst)) {
    h += '<div class="subtitle fp-plan-note">Cette installation n’est pas sur le plan.</div><button type="button" class="btn btn-gray btn-small" onclick="planPlacerDepuis(\'' + state.currentTypeId + '\',' + state.currentInstIndex + ');">' +
      (typeof PLAN_PLACER_ICON !== 'undefined' ? PLAN_PLACER_ICON : '') + ' La placer</button>';
  } else h += '<div class="subtitle fp-plan-note">Touchez une épingle pour ouvrir sa fiche.</div>';
  return h;
}

console.log('✓ Mesure sur le plan chargée');
