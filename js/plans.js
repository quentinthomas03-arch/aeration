// plans.js - Plan du site avec les installations épinglées (chantier du 2026-10-04)
//
// Le technicien photographie le plan d'évacuation (ou importe le plan du client) et touche le plan
// pour placer chaque installation. Les épingles prennent la couleur de l'avis ; toucher une épingle
// ouvre la fiche. Le plan et les épingles suivent la mission partout : transfert .json, fusion,
// préremplissage de la visite suivante (« Charger un site précédent »), et page « Plan du site » du
// rapport PDF. Utile surtout l'année suivante, ou pour un technicien qui ne connaît pas le site.
//
// Données : m.plans = [{ id, nom, photoId } | { id, nom, svg }] (image du plan en IndexedDB comme les
// photos, ou SVG pour la mission de démonstration) ; position d'une installation dans
// inst.data._plan = { id: planId, x, y } (x, y entre 0 et 1, relatifs à l'image). Préfixe « _ » :
// méta-donnée, jamais un champ du rapport. Un SVG est toujours affiché via <img> (jamais injecté dans
// la page) : un fichier .json reçu d'un tiers ne peut donc pas exécuter de script.

var PLAN_MAX_DIMENSION = 2200;
var PLAN_PIN_COLORS = { 'status-ok': '#16a34a', 'status-bad': '#e5484d', 'status-warn': '#d97706', 'status-muted': '#8a94a3' };
var PLAN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/></svg>';
var PLAN_PLACER_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-6.4 7-12a7 7 0 1 0-14 0c0 5.6 7 12 7 12z"/><path d="M12 7v6M9 10h6"/></svg>';

function missionPlans(m) {
  if (!Array.isArray(m.plans)) m.plans = [];
  return m.plans;
}

function planImageSrc(plan) {
  if (plan.svg) return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(plan.svg);
  return '';
}

// Toujours rangées par bâtiment, quel que soit le mode de la vue d'ensemble : suivre « Par type » ou
// « Par bâtiment » changeait le numéro des épingles, y compris dans le rapport (constaté le 2026-10-30).
function planItemsOrdonnes(m) {
  var sel = m.typesSelectionnes || [], out = [];
  groupByBatiment(listAllInstallations(m, INSTALLATION_TYPES.filter(function (t) { return sel.indexOf(t.id) !== -1; })))
    .forEach(function (g) { out = out.concat(g.items); });
  return out;
}

// Installations de la mission placées sur un plan : leur rang donne le numéro de l'épingle (le même
// dans l'appli et dans le rapport). `items` : liste déjà calculée (planIndex), sinon recalculée.
function planPlacedItems(m, planId, items) {
  return (items || planItemsOrdonnes(m)).filter(function (it) { var p = it.inst.data && it.inst.data._plan; return p && p.id === planId; })
    .map(function (it, i) { return { it: it, n: i + 1, x: it.inst.data._plan.x, y: it.inst.data._plan.y }; });
}

// Repère de chaque installation placée, calculé une fois par écran (listes de 200 lignes) :
// { 'typeId:idx': { plan, n } }
function planIndex(m) {
  var out = {}, plans = missionPlans(m);
  if (!plans.length) return out;
  var items = planItemsOrdonnes(m);
  plans.forEach(function (plan) {
    planPlacedItems(m, plan.id, items).forEach(function (p) { out[planCle(p.it)] = { plan: plan, n: p.n }; });
  });
  return out;
}

// Une épingle dont le plan n'existe plus ne compte pas : l'installation reste à placer
function planDe(m, inst) {
  var p = inst.data && inst.data._plan;
  return p ? missionPlans(m).filter(function (x) { return x.id === p.id; })[0] || null : null;
}

function currentPlan(m) {
  var plans = missionPlans(m);
  if (!plans.length) return null;
  return plans.filter(function (p) { return p.id === state.planCourant; })[0] || plans[0];
}

// ————————————————————————————————————————————
// Vue « Plan » de la vue d'ensemble
// ————————————————————————————————————————————

// Sites à 200 installations (ergonomie du 2026-10-05) :
//  - zoom (pincement à deux doigts, Ctrl + molette / pavé tactile sur PC, ou boutons − / + / Ajuster) :
//    le plan s'agrandit dans un cadre que l'on fait défiler au doigt, les épingles gardent leur taille ;
//    position et zoom conservés d'un rendu à l'autre ;
//  - les compteurs-filtres et la recherche de la vue d'ensemble s'appliquent aussi aux épingles ;
//  - placement à la chaîne par bâtiment : on choisit un bâtiment, l'appli propose ses installations à
//    placer une par une (« Passer » pour en laisser une de côté).
// Sites à plusieurs plans (2026-10-30) :
//  - placer une seule installation depuis sa ligne, sa fiche ou son épingle (planPlacerDepuis) ;
//  - pendant le placement, l'écran se réduit au plan et aux onglets de plans, qui restent utilisables ;
//  - toucher une épingle affiche son nom sous le doigt, un second toucher ouvre la fiche.
// Paliers des boutons ; le pincement donne n'importe quelle valeur entre le premier et le dernier
// (× 6 sur un téléphone ≈ la résolution de l'image, PLAN_MAX_DIMENSION)
var PLAN_ZOOMS = [1, 1.5, 2, 3, 4, 6];
var PLAN_ZOOM_MAX = PLAN_ZOOMS[PLAN_ZOOMS.length - 1];

function planZoomBorne(z) {
  z = Number(z);
  return isFinite(z) ? Math.max(1, Math.min(PLAN_ZOOM_MAX, z)) : 1;
}

function planZoomBarHtml(zoom) {
  return '<div class="plan-zoom-bar" id="plan-zoom-bar"><button type="button" class="btn btn-gray btn-small" aria-label="Dézoomer" onclick="planZoomer(-1);"' + (zoom <= 1 ? ' disabled' : '') + '>−</button>' +
    '<span class="plan-zoom-val">' + (zoom <= 1 ? 'Plan entier' : '× ' + String(Math.round(zoom * 10) / 10).replace('.', ',')) + '</span>' +
    '<button type="button" class="btn btn-gray btn-small" aria-label="Zoomer" onclick="planZoomer(1);"' + (zoom >= PLAN_ZOOM_MAX ? ' disabled' : '') + '>+</button>' +
    (zoom > 1 ? '<button type="button" class="btn btn-gray btn-small" onclick="planZoomer(0);">Ajuster</button>' : '') +
    '<span class="plan-zoom-astuce">Pincez pour zoomer</span></div>';
}

function planCle(it) { return it.type.id + ':' + it.idx; }

function planBatimentDe(it) {
  var d = it.inst.data || {}, b = String(d.batiment || '').trim() || 'Sans bâtiment', n = String(d.niveau || '').trim();
  return n ? b + ' · ' + n : b;
}

// Installations à placer, dans l'ordre de la vue d'ensemble, limitées au bâtiment choisi
function planAPlacer(m, bat) {
  return overviewOrderedItems(m).filter(function (it) { return !planDe(m, it.inst) && (!bat || planBatimentDe(it) === bat); });
}

// Sites à plusieurs plans (2026-10-30) : le plan le plus probable d'une installation, d'après son nom
// (niveau, bâtiment) et les installations voisines déjà placées ; à égalité, le plan affiché.
function planNorm(s) { return String(s || '').trim().toLowerCase(); }

function planSuggere(m, inst) {
  var plans = missionPlans(m), courant = currentPlan(m), d = inst.data || {};
  var bat = planNorm(d.batiment), niv = planNorm(d.niveau), meilleur = courant, score = 0;
  var dansNom = function (mot, nom) { return mot.length > 1 && nom.indexOf(mot) !== -1; };
  [courant].concat(plans.filter(function (p) { return p !== courant; })).forEach(function (plan) {
    var nom = planNorm(plan.nom), s = (dansNom(niv, nom) ? 100 : 0) + (dansNom(bat, nom) ? 100 : 0);
    Object.keys(m.installations).forEach(function (t) {
      (m.installations[t] || []).forEach(function (x) {
        var p = x.data && x.data._plan;
        if (!p || p.id !== plan.id || !bat || planNorm(x.data.batiment) !== bat) return;
        s += planNorm(x.data.niveau) === niv ? 10 : 1;
      });
    });
    if (s > score) { score = s; meilleur = plan; }
  });
  return meilleur;
}

// Bâtiment proposé au placement à la chaîne : le dernier choisi sur ce plan, sinon celui que nomme le plan
function planBatInitial(m, plan) {
  var memo = state.planBatParPlan && state.planBatParPlan[plan.id];
  var vus = {}, nom = planNorm(plan.nom), meilleur = '', score = 0;
  planAPlacer(m, '').forEach(function (it) { vus[planBatimentDe(it)] = it; });
  if (memo !== undefined && (!memo || vus[memo])) return memo;
  Object.keys(vus).forEach(function (b) {
    var d = vus[b].inst.data, bat = planNorm(d.batiment), niv = planNorm(d.niveau);
    var s = (bat.length > 1 && nom.indexOf(bat) !== -1 ? 1 : 0) + (niv.length > 1 && nom.indexOf(niv) !== -1 ? 1 : 0);
    if (s > score) { score = s; meilleur = b; }
  });
  return meilleur;
}

function planPlacementActif(m) {
  var pp = state.planPlacement;
  return !!(pp && (state.overviewMode === 'plan') && missionPlans(m).some(function (p) { return p.id === pp.planId; }));
}

// Largeur / hauteur des images déjà affichées : le cadre garde sa hauteur pendant le rechargement de
// l'image à chaque rendu (sinon la page et le plan zoomé sautaient à chaque épingle posée)
var _planRatios = {};

function renderPlanView(m, items, visibles) {
  var plans = missionPlans(m);
  var h = '';
  if (!plans.length) {
    return '<div class="card plan-empty"><div class="plan-empty-icon">' + PLAN_ICON + '</div>' +
      '<p><b>Aucun plan pour ce site.</b></p><p class="subtitle">Prenez en photo le plan d’évacuation affiché sur place, ou importez le plan fourni par le client, puis placez chaque installation d’un toucher. L’année suivante, le plan et les emplacements seront repris.</p>' +
      planAddButtonHtml('btn btn-primary') + '</div>' + planSchemasBlock(m);
  }
  // Mesure d'une surface en cours (js/plan-mesure.js) : écran à part
  if (typeof pmActif === 'function' && pmActif()) {
    var pmPlan = plans.filter(function (p) { return p.id === state.planMesure.planId; })[0];
    if (pmPlan) return pmRenderPlan(m, pmPlan);
  }
  var plan = currentPlan(m);
  state.planCourant = plan.id;
  var placing = planPlacementActif(m) && state.planPlacement.planId === plan.id;
  var pp = placing ? state.planPlacement : null, unique = !!(pp && pp.unique);
  var cles = visibles ? visibles.map(planCle) : null;
  var index = planIndex(m);
  var placedAll = planPlacedItems(m, plan.id);
  var aPlacer = items.filter(function (it) { return !index[planCle(it)]; });
  // En placement, toutes les épingles restent visibles (on place par rapport aux autres) ; de même avec
  // le filtre « À placer », qui ne vise par définition aucune épingle
  var toutes = placing || !cles;
  var placed = toutes ? placedAll : placedAll.filter(function (p) { return cles.indexOf(planCle(p.it)) !== -1; });
  var zoom = planZoomBorne(state.planZoom);

  // Pendant un placement, les boutons de vue sont masqués : ce retour reste toujours visible
  if (placing) h += '<button type="button" class="back-btn" id="plan-placement-retour" onclick="planFinPlacement();">' + ICONS.arrowLeft + ' ' + planRetourLibelle(pp) + '</button>';

  if (!placing && aPlacer.length) h += planAPlacerHtml(plan, aPlacer);

  var nbParPlan = {};
  Object.keys(index).forEach(function (k) { var id = index[k].plan.id; nbParPlan[id] = (nbParPlan[id] || 0) + 1; });
  h += '<div class="plan-tabs">';
  plans.forEach(function (p) {
    h += '<button type="button" class="home-filter' + (p.id === plan.id ? ' active' : '') + '" onclick="planChoisir(\'' + p.id + '\');">' + escapeHtml(p.nom) +
      ' <span class="plan-tab-n">' + (nbParPlan[p.id] || 0) + '</span></button>';
  });
  if (!placing) h += planAddButtonHtml('home-filter plan-add');
  h += '</div>';

  if (placing) h += planPlacingBarHtml(m, pp, plan, items, index);
  h += planZoomBarHtml(zoom);

  h += '<div class="plan-cadre"><div class="plan-viewport" id="plan-viewport" onscroll="planMemoriserScroll(this);">';
  // Beaucoup d'épingles en vue entière : épingles réduites (taille normale dès le zoom × 2)
  var dense = placed.length > 60 && zoom < 2;
  h += '<div class="plan-stage' + (placing ? ' placing' : '') + (unique ? ' placing-unique' : '') + (dense ? ' plan-dense' : '') + '" data-nb-pins="' + placed.length + '" style="width:' + Math.round(zoom * 100) + '%;" onclick="planStageClick(event,\'' + plan.id + '\');">';
  var ratio = _planRatios[plan.id] ? ' style="aspect-ratio:' + _planRatios[plan.id] + ';"' : '';
  h += plan.photoId ? '<img class="plan-img" alt="" data-plan="' + plan.id + '"' + ratio + ' data-photo-src="' + escapeHtml(plan.photoId) + '">' : '<img class="plan-img" alt="" data-plan="' + plan.id + '"' + ratio + ' src="' + planImageSrc(plan) + '">';
  var focusPin = null;
  placed.forEach(function (p) {
    var sel = placing ? pp.key === planCle(p.it) : state.planFocus === planCle(p.it);
    if (sel && !placing) focusPin = p;
    h += '<button type="button" class="plan-pin ' + p.it.status.cls + (sel ? ' selected' : '') + '" style="left:' + (p.x * 100).toFixed(2) + '%;top:' + (p.y * 100).toFixed(2) + '%;" ' +
      'title="' + escapeHtml(p.it.type.label + ' — ' + overviewRowTitle(p.it)) + '" onclick="event.stopPropagation();planPinClick(\'' + p.it.type.id + '\',' + p.it.idx + ',\'' + plan.id + '\');">' + p.n + '</button>';
  });
  if (!placing) h += planIciMarqueHtml(plan); // « Nouvelle installation ici » (v2.54)
  h += '</div></div>' + (focusPin ? planPinBarHtml(focusPin) : '') + '</div>';
  if (!placing) h += planIciPanneauHtml(m, plan) + (items.length ? renderOverviewSearch() + renderOverviewCounters(items) : ''); // sous le plan : ce que montrent les épingles

  if (unique) return h;
  if (placing) {
    var bat = pp.bat || '';
    var toutesAPlacer = planAPlacer(m, '');
    var restantes = planAPlacer(m, bat);
    var cible = items.filter(function (it) { return planCle(it) === pp.key; })[0];
    // Bâtiments qui ont encore des installations à placer
    var parBat = {};
    toutesAPlacer.forEach(function (it) { var b = planBatimentDe(it); parBat[b] = (parBat[b] || 0) + 1; });
    var bats = Object.keys(parBat); // dans l'ordre de la vue d'ensemble (ordre de visite)
    if (bats.length > 1) {
      h += '<div class="plan-bats"><button type="button" class="home-filter' + (!bat ? ' active' : '') + '" onclick="planChoisirBatiment(\'\');">Tous (' + toutesAPlacer.length + ')</button>';
      bats.forEach(function (b) {
        h += '<button type="button" class="home-filter' + (bat === b ? ' active' : '') + '" onclick="planChoisirBatiment(\'' + escapeHtml(jsSafeStr(b)) + '\');">' + escapeHtml(b) + ' (' + parBat[b] + ')</button>';
      });
      h += '</div>';
    }
    h += '<p class="subtitle plan-info">' + restantes.length + ' à placer' + (bat ? ' dans ce bâtiment' : '') + '. Touchez une épingle pour la déplacer.</p>';
    h += '<select class="input" onchange="state.planPlacement.key=this.value;render();">';
    var opt = function (it, suffixe) {
      var k = planCle(it);
      return '<option value="' + k + '"' + (k === pp.key ? ' selected' : '') + '>' + escapeHtml(it.type.label + ' — ' + overviewRowTitle(it) + (!bat && it.inst.data.batiment ? ' (' + it.inst.data.batiment + ')' : '') + suffixe) + '</option>';
    };
    var dansBat = items.filter(function (it) { return !bat || planBatimentDe(it) === bat; });
    var nonPlacees = dansBat.filter(function (it) { return !index[planCle(it)]; });
    var deja = dansBat.filter(function (it) { return index[planCle(it)]; });
    h += '<option value="">—</option>';
    if (nonPlacees.length) h += '<optgroup label="À placer (' + nonPlacees.length + ')">' + nonPlacees.map(function (it) { return opt(it, ''); }).join('') + '</optgroup>';
    if (deja.length) h += '<optgroup label="Déjà placées (déplacer)">' + deja.map(function (it) { return opt(it, ' ✓ ' + index[planCle(it)].plan.nom); }).join('') + '</optgroup>';
    h += '</select>';
    if (typeof creationRapideHtml === 'function') h += creationRapideHtml(m, 'plan', m.typesSelectionnes || []);
    h += '<div class="row" style="margin-top:8px;">';
    if (cible && index[pp.key]) h += '<button class="btn btn-gray btn-small" onclick="planRetirer();">Retirer du plan</button>';
    h += '<button class="btn btn-primary btn-small" onclick="planFinPlacement();">' + ICONS.check + ' Terminer le placement</button></div>';
  } else {
    var filtreActif = cles && cles.length !== items.length;
    h += '<p class="subtitle plan-info">' + (filtreActif ? placed.length + ' épingle(s) affichée(s) avec ce filtre, sur ' + placedAll.length + ' placée(s).'
      : placedAll.length + ' sur ce plan, ' + aPlacer.length + ' encore à placer sur le site.') + ' Touchez une épingle pour voir son nom.</p>';
    h += '<div class="row plan-actions">';
    if (!aPlacer.length) h += '<button class="btn btn-gray btn-small" onclick="planDemarrerPlacement(\'' + plan.id + '\');">' + PLAN_ICON + ' Placer des installations</button>';
    h += '<button class="btn btn-gray btn-small" onclick="planRenommer(\'' + plan.id + '\');">' + ICONS.edit + ' Renommer</button>';
    h += '<button class="btn btn-gray btn-small" onclick="planSupprimer(\'' + plan.id + '\');">' + ICONS.trash + ' Supprimer</button></div>';
  }
  return h + (placing ? '' : planSchemasBlock(m));
}

// En tête de l'onglet Plan : ce qui n'a pas encore d'épingle, à la suite ou une par une
function planAPlacerHtml(plan, aPlacer) {
  return '<div class="card nav-aplacer"><div class="nav-aplacer-tete"><b>À placer : ' + aPlacer.length + '</b><button class="btn btn-primary btn-small" onclick="planDemarrerPlacement(\'' + plan.id + '\');">' + PLAN_PLACER_ICON + ' Placer des installations</button></div>' +
    '<details' + (state.planListe ? ' open' : '') + ' ontoggle="state.planListe=this.open;"><summary>Choisir dans la liste</summary><div class="vb-lignes">' + aPlacer.map(function (it) {
      return '<button type="button" class="vb-ligne" onclick="planPlacerDepuis(\'' + it.type.id + '\',' + it.idx + ');"><span class="vb-texte"><b>' + escapeHtml(overviewRowTitle(it)) + '</b><br><span class="subtitle">' +
        escapeHtml([it.type.label, it.inst.data.batiment, it.inst.data.niveau].filter(Boolean).join(' · ')) + '</span></span><span class="vb-fleche">›</span></button>';
    }).join('') + '</div></details></div>';
}

function planRetourLibelle(pp) {
  var r = pp.retour;
  if (!r || r.mode === 'plan' && r.view !== 'installation-form') return 'Retour au plan';
  return r.view === 'installation-form' ? 'Retour à la fiche' : 'Retour à la liste';
}

// Bandeau au-dessus du plan : ce que l'on place, visible en même temps que le plan
function planPlacingBarHtml(m, pp, plan, items, index) {
  var cible = items.filter(function (it) { return planCle(it) === pp.key; })[0];
  var restantes = planAPlacer(m, pp.bat || '');
  var h = '<div class="plan-placing-bar" id="plan-placing-bar">';
  if (!cible) {
    return h + (restantes.length ? 'Choisissez une installation à placer' : 'Toutes les installations' + (pp.bat ? ' de ' + escapeHtml(pp.bat) : '') + ' sont placées.') + '</div>';
  }
  var rep = index[pp.key], ici = rep && rep.plan.id === plan.id;
  var lieu = [cible.inst.data.batiment, cible.inst.data.niveau].filter(Boolean).join(' · ');
  h += '<div>' + (ici ? 'Placée ici (n° ' + rep.n + '). Touchez ailleurs pour la déplacer :' : 'Touchez le plan à l’emplacement de :') + '</div>' +
    '<b>' + escapeHtml(cible.type.label + ' — ' + overviewRowTitle(cible)) + '</b>' +
    (lieu ? '<div class="subtitle">' + escapeHtml(lieu) + '</div>' : '');
  if (rep && !ici) h += '<div class="subtitle">Actuellement sur « ' + escapeHtml(rep.plan.nom) + ' » : elle passera sur ce plan.</div>';
  else if (!rep && pp.unique && missionPlans(m).length > 1) h += '<div class="subtitle">Pas le bon plan ? Choisissez-le au-dessus.</div>';
  if (pp.unique) {
    if (rep) h += '<div class="row plan-placing-actions"><button class="btn btn-gray btn-small" onclick="planRetirer();">Retirer du plan</button>' +
      '<button class="btn btn-primary btn-small" onclick="planFinPlacement();">' + ICONS.check + ' ' + planRetourLibelle(pp) + '</button></div>';
  } else if (!rep && restantes.length > 1) {
    h += '<button type="button" class="btn btn-gray btn-small" onclick="planPasser();">Passer</button>';
  }
  return h + '</div>';
}

// Épingle touchée : qui est-ce, sans quitter le plan. Second toucher (ou bouton) : la fiche. La barre
// se place du côté opposé à l'épingle pour ne pas la cacher.
function planPinBarHtml(p) {
  var it = p.it, cible = '\'' + it.type.id + '\',' + it.idx;
  var lieu = [it.inst.data.batiment, it.inst.data.niveau].filter(Boolean).join(' · ');
  return '<div class="plan-pin-bar' + (p.y > 0.5 ? ' en-haut' : '') + '"><div class="plan-pin-bar-txt"><b>' + p.n + ' · ' + escapeHtml(overviewRowTitle(it)) + '</b>' +
    '<span>' + escapeHtml([it.type.label, lieu, it.status.text].filter(Boolean).join(' · ')) + '</span></div>' +
    '<div class="plan-pin-bar-btns"><button type="button" class="btn btn-primary btn-small" onclick="openOverviewInstallation(' + cible + ');">Ouvrir la fiche</button>' +
    '<button type="button" class="btn btn-gray btn-small" onclick="planPlacerDepuis(' + cible + ');">Déplacer</button>' +
    '<button type="button" class="btn btn-gray btn-small" aria-label="Fermer" onclick="state.planFocus=null;render();">✕</button></div></div>';
}

// Repère d'une ligne de liste : le plan et le numéro si l'installation est placée
function planRepereHtml(it, rep) {
  return '<button type="button" class="overview-row-plan" title="Voir sur le plan" ' +
    'onclick="event.stopPropagation();gsVoirSurPlan(\'' + it.type.id + '\',' + it.idx + ');">' + PLAN_ICON + escapeHtml(rep.plan.nom) + ' · n° ' + rep.n + '</button>';
}

function planBoutonPlacerHtml(it) {
  return '<button type="button" class="overview-row-duplicate overview-row-placer" title="Placer sur le plan" aria-label="Placer sur le plan" ' +
    'onclick="event.stopPropagation();planPlacerDepuis(\'' + it.type.id + '\',' + it.idx + ');">' + PLAN_PLACER_ICON + '</button>';
}

function planVersBandeau() {
  var el = document.getElementById('plan-placement-retour');
  if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' });
}

// Placer (ou déplacer) une seule installation, depuis sa ligne, sa fiche ou son épingle : on ouvre le
// plan le plus probable, le technicien touche l'emplacement et revient d'où il venait.
function planPlacerDepuis(typeId, idx) {
  var m = getCurrentMission(), inst = m && m.installations[typeId] && m.installations[typeId][idx];
  if (!inst || !missionPlans(m).length) return;
  var plan = planDe(m, inst) || planSuggere(m, inst), p = inst.data._plan;
  var retour = { view: state.view, mode: state.overviewMode, scroll: window.scrollY, zoom: state.planZoom, planScroll: state.planScroll };
  state.planPlacement = { planId: plan.id, bat: '', key: typeId + ':' + idx, unique: true, retour: retour };
  state.planCourant = plan.id;
  state.planFocus = null;
  state.overviewMode = 'plan';
  state.view = 'mission-detail';
  if (planDe(m, inst)) { state.planZoom = Math.max(2, planZoomBorne(state.planZoom)); state.planScroll = { cx: p.x, cy: p.y }; } // déplacement : zoomé sur l'épingle
  else { state.planZoom = 1; state.planScroll = null; }
  render();
  planVersBandeau();
}

function planFinPlacement() {
  var r = state.planPlacement && state.planPlacement.retour;
  state.planPlacement = null;
  if (r) {
    state.overviewMode = r.mode;
    state.view = r.view;
    state.planZoom = r.zoom;
    state.planScroll = r.planScroll;
    if (r.view === 'mission-detail' && r.mode !== 'plan') state._overviewScroll = r.scroll;
  }
  render();
}

// Changer de plan : en placement, on continue sur l'autre plan au lieu de tout abandonner
function planChoisir(planId) {
  var m = getCurrentMission(), pp = planPlacementActif(m) ? state.planPlacement : null;
  var plan = missionPlans(m).filter(function (p) { return p.id === planId; })[0];
  if (!plan) return;
  state.planCourant = planId;
  state.planZoom = 1; // l'autre plan s'ouvre en entier
  state.planScroll = null;
  state.planFocus = null;
  if (pp) {
    pp.planId = planId;
    if (!pp.unique) {
      pp.bat = planBatInitial(m, plan);
      var liste = planAPlacer(m, pp.bat).map(planCle);
      if (liste.indexOf(pp.key) === -1) pp.key = liste[0] || '';
    }
  }
  render();
}

// Zoom : sens -1 / +1, 0 pour revenir au plan entier ; le centre de la vue reste au même endroit
// Après un pincement, palier suivant / précédent par rapport à la valeur courante
function planZoomer(sens) {
  var z = planZoomBorne(state.planZoom), nz = 1;
  if (sens > 0) nz = PLAN_ZOOMS.filter(function (v) { return v > z + 0.01; })[0] || PLAN_ZOOM_MAX;
  else if (sens < 0) nz = PLAN_ZOOMS.filter(function (v) { return v < z - 0.01; }).pop() || 1;
  var vp = document.getElementById('plan-viewport');
  if (vp && vp.scrollWidth) {
    var cx = (vp.scrollLeft + vp.clientWidth / 2) / vp.scrollWidth, cy = (vp.scrollTop + vp.clientHeight / 2) / vp.scrollHeight;
    state.planScroll = { cx: cx, cy: cy };
  }
  state.planZoom = nz;
  render();
}

// Zoom sans re-rendu (pincement, molette) : le point du plan sous (px, py) — coordonnées écran — reste
// sous le doigt. On agit directement sur la largeur du plan et le défilement du cadre ; pas de render()
// pour ne pas recharger l'image à chaque mouvement.
function planZoomVers(vp, z, px, py, ancre) {
  var stage = vp.querySelector('.plan-stage');
  if (!stage) return;
  z = planZoomBorne(z);
  var r = vp.getBoundingClientRect(), ox = px - r.left, oy = py - r.top;
  // ancre : position relative (0..1) dans le plan du point à garder sous le doigt
  if (!ancre) ancre = { x: (vp.scrollLeft + ox) / (vp.scrollWidth || 1), y: (vp.scrollTop + oy) / (vp.scrollHeight || 1) };
  stage.style.width = (z * 100) + '%';
  var nb = parseInt(stage.getAttribute('data-nb-pins'), 10) || 0;
  stage.classList.toggle('plan-dense', nb > 60 && z < 2);
  vp.scrollLeft = Math.max(0, ancre.x * vp.scrollWidth - ox);
  vp.scrollTop = Math.max(0, ancre.y * vp.scrollHeight - oy);
  state.planZoom = z;
  planMemoriserScroll(vp);
}

// Fin de geste : met à jour la barre de zoom (libellé, boutons) sans re-rendre la page
function planZoomBarMaj() {
  var bar = document.getElementById('plan-zoom-bar');
  if (bar) bar.outerHTML = planZoomBarHtml(planZoomBorne(state.planZoom));
}

// Pincement à deux doigts dans le cadre du plan. Le défilement à un doigt reste celui du navigateur
// (touch-action: pan-x pan-y) ; le zoom de la page entière est bloqué sur le plan.
function planInitGestes(vp) {
  if (vp._planGestes) return;
  vp._planGestes = true;
  var g = null, raf = 0, dernier = null;
  var dist = function (t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1; };
  var milieu = function (t) { return { x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 }; };
  vp.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 2) return;
    var c = milieu(e.touches), r = vp.getBoundingClientRect();
    g = { d0: dist(e.touches), z0: planZoomBorne(state.planZoom),
      ancre: { x: (vp.scrollLeft + c.x - r.left) / (vp.scrollWidth || 1), y: (vp.scrollTop + c.y - r.top) / (vp.scrollHeight || 1) } };
  }, { passive: true });
  vp.addEventListener('touchmove', function (e) {
    if (!g || e.touches.length !== 2) return;
    e.preventDefault();
    // l'ancre suit le milieu des deux doigts : on peut zoomer et se déplacer dans le même geste
    dernier = { z: g.z0 * dist(e.touches) / g.d0, c: milieu(e.touches) };
    if (!raf) raf = requestAnimationFrame(function () {
      raf = 0;
      if (g && dernier) planZoomVers(vp, dernier.z, dernier.c.x, dernier.c.y, g.ancre);
    });
  }, { passive: false });
  var fin = function (e) {
    if (!g || e.touches.length >= 2) return;
    g = null; dernier = null;
    state._planPincementFin = Date.now(); // le doigt restant ne doit pas poser une épingle
    planZoomBarMaj();
  };
  vp.addEventListener('touchend', fin);
  vp.addEventListener('touchcancel', fin);
  // PC : Ctrl + molette, ou pincement du pavé tactile (que le navigateur traduit en Ctrl + molette)
  var tempo = 0;
  vp.addEventListener('wheel', function (e) {
    if (!e.ctrlKey) return;
    e.preventDefault();
    planZoomVers(vp, planZoomBorne(state.planZoom) * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
    clearTimeout(tempo);
    tempo = setTimeout(planZoomBarMaj, 150);
  }, { passive: false });
}

function planMemoriserScroll(vp) {
  if (!vp.scrollWidth) return;
  state.planScroll = { cx: (vp.scrollLeft + vp.clientWidth / 2) / vp.scrollWidth, cy: (vp.scrollTop + vp.clientHeight / 2) / vp.scrollHeight };
}

// Appelé après chaque rendu (js/app.js) : remet le plan zoomé à la même position. L'image peut ne pas
// être encore chargée (photo en IndexedDB) : on recommence à son chargement.
function planRestaurerScroll() {
  var vp = document.getElementById('plan-viewport'), s = state.planScroll;
  if (!vp) return;
  planInitGestes(vp);
  var appliquer = function () {
    if (!s) return;
    vp.scrollLeft = Math.max(0, s.cx * vp.scrollWidth - vp.clientWidth / 2);
    vp.scrollTop = Math.max(0, s.cy * vp.scrollHeight - vp.clientHeight / 2);
  };
  appliquer();
  var img = vp.querySelector('.plan-img');
  // Pas de test sur img.complete : une image sans src (photo pas encore lue) passe pour chargée
  if (img) img.addEventListener('load', function () {
    if (img.naturalWidth) _planRatios[img.getAttribute('data-plan')] = img.naturalWidth / img.naturalHeight;
    appliquer();
  }, { once: true });
}

function planChoisirBatiment(bat) {
  var m = getCurrentMission(), pp = state.planPlacement;
  if (!pp) return;
  pp.bat = bat;
  if (!state.planBatParPlan) state.planBatParPlan = {};
  state.planBatParPlan[pp.planId] = bat;
  var premiere = planAPlacer(m, bat)[0];
  pp.key = premiere ? planCle(premiere) : '';
  render();
}

// Laisser de côté l'installation proposée : on passe à la suivante du bâtiment (en boucle)
function planPasser() {
  var m = getCurrentMission(), pp = state.planPlacement;
  if (!pp) return;
  var liste = planAPlacer(m, pp.bat || '');
  var i = liste.map(planCle).indexOf(pp.key);
  var suivante = liste[(i + 1) % liste.length];
  pp.key = suivante ? planCle(suivante) : '';
  render();
}

// Raccourci vers les schémas de réseau (js/schemas.js), aussi accessibles depuis les données de la mission
function planSchemasBlock(m) {
  if (typeof schemaNouveau !== 'function') return '';
  return '<div class="card plan-schemas"><div class="section-title">' + SCHEMA_ICON + ' Schémas de réseau</div>' +
    '<p class="subtitle">Pas de plan du réseau d’aspiration ou d’extraction ? Dessinez-le sur place : postes, gaines, filtre, ventilateur, rejet… et reliez chaque poste à son installation.</p>' +
    renderSchemasList(m) +
    '<div class="row">' + (typeof schemaPretraceBoutonHtml === 'function' ? schemaPretraceBoutonHtml(m, 'btn-primary') : '') +
    '<button type="button" class="btn btn-' + (typeof schemaPretraceBoutonHtml === 'function' && schemaPretraceBoutonHtml(m) ? 'gray' : 'primary') + ' btn-small" onclick="schemaNouveau();">' + ICONS.plus + ' Dessiner un schéma de réseau</button></div></div>';
}

function planAddButtonHtml(cls) {
  return '<label class="' + cls + ' plan-add-label">' + ICONS.plus + ' Ajouter un plan' +
    '<input type="file" accept="image/*,application/pdf,.pdf" style="display:none;" onchange="planAjouter(this);"></label>';
}

function planDemarrerPlacement(planId) {
  var m = getCurrentMission(), plan = missionPlans(m).filter(function (p) { return p.id === planId; })[0];
  var bat = planBatInitial(m, plan), premiere = planAPlacer(m, bat)[0];
  state.planPlacement = { planId: planId, bat: bat, key: premiere ? planCle(premiere) : '' };
  state.planFocus = null;
  render();
  planVersBandeau();
}

function planInstFromKey(m, key) {
  var parts = String(key || '').split(':');
  var list = m.installations[parts[0]];
  return list ? list[parseInt(parts[1], 10)] : null;
}

// Toucher le plan en mode placement : pose l'épingle de l'installation choisie, puis passe à la
// suivante non placée (placement d'un site entier en quelques touchers). Placement d'une seule
// installation : on reste dessus, un nouveau toucher corrige l'emplacement.
function planStageClick(ev, planId) {
  if (typeof pmActif === 'function' && pmActif()) { pmToucher(ev, planId); return; } // surface d'un local (js/plan-mesure.js)
  var p = state.planPlacement;
  if (!p || p.planId !== planId || !p.key) {
    if (state.planFocus || state.planIci) { state.planFocus = null; state.planIci = null; state.creationRapide = null; render(); return; }
    // Hors placement, toucher un endroit vide du plan : créer une installation à cet endroit (v2.54)
    if (!p && !(state._planPincementFin && Date.now() - state._planPincementFin < 400)) planIciDepuisToucher(ev, planId);
    return;
  }
  if (state._planPincementFin && Date.now() - state._planPincementFin < 400) return;
  var m = getCurrentMission(), inst = planInstFromKey(m, p.key);
  if (!inst) return;
  var etaitPlacee = !!planDe(m, inst);
  var img = ev.currentTarget.querySelector('.plan-img');
  var r = (img || ev.currentTarget).getBoundingClientRect();
  var x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
  if (x < 0 || x > 1 || y < 0 || y > 1) return;
  inst.data._plan = { id: planId, x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 };
  if (typeof touchInstallation === 'function') touchInstallation(inst);
  persistMissions();
  if (!p.unique) {
    var suivante = planAPlacer(m, p.bat || '')[0];
    p.key = suivante ? planCle(suivante) : '';
  }
  render();
  // Placée depuis sa fiche pour la première fois (v2.54) : on y revient seul, l'épingle à peine vue ;
  // un déplacement reste sur le plan (on peut retoucher pour corriger)
  if (p.unique && !etaitPlacee && p.retour && p.retour.view === 'installation-form') {
    setTimeout(function () { if (state.planPlacement === p) planFinPlacement(); }, 500);
  }
}

// ————————————————————————————————————————————
// Nouvelle installation ici (v2.54, idée de Quentin du 2026-12-13) : hors placement, toucher un endroit
// vide du plan pose un repère « + » et ouvre le petit formulaire de création (type, nom, bâtiment). Le
// bâtiment et le niveau sont pris sur l'épingle la plus proche. Créée, l'installation est déjà épinglée
// à cet endroit et sa fiche s'ouvre. Sans plan dans la mission, rien de tout cela n'apparaît.
// ————————————————————————————————————————————

function planIciDepuisToucher(ev, planId) {
  var img = ev.currentTarget.querySelector('.plan-img');
  var r = (img || ev.currentTarget).getBoundingClientRect();
  var x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return;
  var m = getCurrentMission(), proche = planEpingleProche(m, planId, x, y);
  state.planIci = { planId: planId, x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000,
    bat: proche ? String(proche.it.inst.data.batiment || '') : '', niveau: proche ? String(proche.it.inst.data.niveau || '') : '' };
  state.creationRapide = 'plan-ici';
  if (proche) { state.creationBat = state.planIci.bat; if (!state.creationType) state.creationType = proche.it.type.id; }
  render();
  var el = document.getElementById('plan-ici-panneau');
  if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
}

function planEpingleProche(m, planId, x, y) {
  var meilleur = null, dmin = Infinity;
  planPlacedItems(m, planId).forEach(function (p) {
    if (!String(p.it.inst.data.batiment || '').trim()) return; // une épingle sans bâtiment ne renseigne rien
    var d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < dmin) { dmin = d; meilleur = p; }
  });
  return meilleur;
}

function planIciActif(plan) {
  var pi = state.planIci;
  if (!pi || state.creationRapide !== 'plan-ici') return null;
  return pi.planId === plan.id ? pi : null;
}

function planIciMarqueHtml(plan) {
  var pi = planIciActif(plan);
  return pi ? '<span class="plan-ici" style="left:' + (pi.x * 100).toFixed(2) + '%;top:' + (pi.y * 100).toFixed(2) + '%;">+</span>' : '';
}

function planIciPanneauHtml(m, plan) {
  if (!planIciActif(plan) || typeof creationRapideHtml !== 'function') return '';
  var types = INSTALLATION_TYPES.filter(function (t) { return t.implemented !== false; }).map(function (t) { return t.id; });
  return '<div class="card plan-ici-panneau" id="plan-ici-panneau"><b>Nouvelle installation à l’endroit touché</b>' + creationRapideHtml(m, 'plan-ici', types) + '</div>';
}

function planPinClick(typeId, idx, planId) {
  var k = typeId + ':' + idx;
  if (state.planPlacement && state.planPlacement.planId === planId) {
    state.planPlacement.key = k; // sélectionne l'installation pour la déplacer
    render();
    return;
  }
  if (state.planFocus === k) { openOverviewInstallation(typeId, idx); return; }
  state.planFocus = k;
  render();
}

function planRetirer() {
  var m = getCurrentMission(), inst = planInstFromKey(m, state.planPlacement && state.planPlacement.key);
  if (!inst) return;
  delete inst.data._plan;
  persistMissions();
  render();
}

function planAjouter(input) {
  var file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  var m = getCurrentMission();
  if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)) { planAjouterPdf(file, m); return; } // plans du client en PDF
  planCompresser(file).then(function (blob) {
    var photoId = generatePhotoId();
    return savePhotoBlob(photoId, blob).then(function () {
      var plans = missionPlans(m);
      var plan = { id: 'pl_' + generateId(), nom: plans.length ? 'Plan ' + (plans.length + 1) : 'Plan du site', photoId: photoId };
      plans.push(plan);
      state.planCourant = plan.id;
      state.overviewMode = 'plan';
      persistMissions();
      render();
    });
  }).catch(function (err) { alert('Impossible d’ajouter le plan :\n\n' + err.message); });
}

// Plans fournis en PDF par le client (2026-10-05) : chaque page devient un plan (20 pages au plus),
// nommée d'après le niveau lu dans la page quand il y figure (RDC, R+1, sous-sol, étage 2…).
var PLAN_PDF_MAX_PAGES = 20;
var PLAN_NIVEAU_RE = /(rez[\s-]*de[\s-]*chauss[ée]e|\bRDC\b|\bR\s?[+-]\s?\d+\b|sous[\s-]*sol(?:\s*-?\d+)?|niveau\s*-?\d+|\b\d+\s*(?:er|e|ème)\s*[ée]tage|[ée]tage\s*\d+|\bcombles?\b|\btoiture(?:[\s-]terrasse)?\b)/i;

function planNomDepuisTexte(txt) {
  var mm = String(txt || '').match(PLAN_NIVEAU_RE);
  if (!mm) return '';
  var s = mm[1].replace(/\s+/g, ' ').trim();
  if (/^rez/i.test(s)) return 'RDC';
  if (/^r\s?[+-]/i.test(s)) return s.replace(/\s/g, '').toUpperCase();
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function planAjouterPdf(file, m) {
  var prog = typeof rapportProgres === 'function' ? rapportProgres : function () {};
  var fin = typeof rapportProgresFin === 'function' ? rapportProgresFin : function () {};
  prog('Lecture du plan PDF…');
  ensureLib('pdfjs').then(function () { return file.arrayBuffer(); }).then(function (buf) {
    return pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
  }).then(function (doc) {
    var n = Math.min(doc.numPages, PLAN_PDF_MAX_PAGES), plans = missionPlans(m), crees = [], vus = {};
    var page = function (i) {
      if (i > n) return null;
      prog('Import du plan : page ' + i + ' / ' + n + '…');
      return doc.getPage(i).then(function (pg) {
        var vp1 = pg.getViewport({ scale: 1 }), scale = PLAN_MAX_DIMENSION / Math.max(vp1.width, vp1.height);
        var vp = pg.getViewport({ scale: scale }), c = document.createElement('canvas');
        c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height); // fond blanc (PDF transparents)
        return Promise.all([pg.render({ canvasContext: ctx, viewport: vp }).promise, pg.getTextContent()]).then(function (r) {
          var txt = r[1].items.map(function (it) { return it.str; }).join(' ');
          return new Promise(function (ok, ko) { c.toBlob(function (b) { if (b) ok({ blob: b, txt: txt }); else ko(new Error('Conversion de la page ' + i + ' échouée')); }, 'image/jpeg', 0.82); });
        });
      }).then(function (res) {
        var photoId = generatePhotoId();
        return savePhotoBlob(photoId, res.blob).then(function () {
          var nom = planNomDepuisTexte(res.txt) || (n === 1 ? (plans.length ? 'Plan ' + (plans.length + 1) : 'Plan du site') : 'Plan page ' + i);
          if (vus[nom]) nom += ' (page ' + i + ')';
          vus[nom] = true;
          var plan = { id: 'pl_' + generateId() + '_' + i, nom: nom, photoId: photoId };
          plans.push(plan); crees.push(plan);
          return page(i + 1);
        });
      });
    };
    return page(1).then(function () {
      fin();
      if (!crees.length) return;
      state.planCourant = crees[0].id;
      state.overviewMode = 'plan';
      persistMissions();
      render();
      if (doc.numPages > PLAN_PDF_MAX_PAGES) alert('Le PDF compte ' + doc.numPages + ' pages : les ' + PLAN_PDF_MAX_PAGES + ' premières ont été importées.');
    });
  }).catch(function (err) { fin(); alert('Impossible d’importer ce PDF :\n\n' + err.message); });
}

// Comme compressImageFile (js/photos.js), mais en plus grand : un plan doit rester lisible
function planCompresser(file) {
  return new Promise(function (resolve, reject) {
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function () {
      URL.revokeObjectURL(url);
      var scale = Math.min(1, PLAN_MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * scale)); c.height = Math.max(1, Math.round(img.naturalHeight * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(function (b) { if (b) resolve(b); else reject(new Error('Compression du plan échouée')); }, 'image/jpeg', 0.82);
    };
    img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Image illisible')); };
    img.src = url;
  });
}

function planRenommer(planId) {
  var m = getCurrentMission(), plan = missionPlans(m).filter(function (p) { return p.id === planId; })[0];
  if (!plan) return;
  var nom = prompt('Nom du plan (ex. « Bâtiment B — rez-de-chaussée ») :', plan.nom);
  if (nom === null || !String(nom).trim()) return;
  plan.nom = String(nom).trim().slice(0, 60);
  persistMissions();
  render();
}

function planSupprimer(planId) {
  var m = getCurrentMission(), plans = missionPlans(m);
  var plan = plans.filter(function (p) { return p.id === planId; })[0];
  if (!plan || !confirm('Supprimer ce plan ? Les installations qui y sont placées perdront leur emplacement.')) return;
  m.plans = plans.filter(function (p) { return p.id !== planId; });
  Object.keys(m.installations).forEach(function (t) {
    (m.installations[t] || []).forEach(function (inst) { if (inst.data && inst.data._plan && inst.data._plan.id === planId) delete inst.data._plan; });
  });
  persistMissions();
  if (plan.photoId && typeof referencedPhotoIds === 'function' && !referencedPhotoIds()[plan.photoId]) deletePhotoBlob(plan.photoId).catch(function () {});
  state.planPlacement = null;
  render();
}

// ————————————————————————————————————————————
// Images des plans : export / import / suppression (js/photos.js) et visite suivante (js/state.js)
// ————————————————————————————————————————————

// Export .json : image du plan embarquée en base64 à côté de sa référence (clone uniquement)
function planImagesForExport(clone, echecs) {
  return Promise.all(missionPlans(clone).map(function (p) {
    if (!p.photoId) return null;
    return getPhotoBlob(p.photoId).then(function (b) { return b ? blobToDataUrl(b) : null; })
      .then(function (u) { if (u) p.dataUrl = u; else if (echecs) echecs.n++; }).catch(function () { if (echecs) echecs.n++; });
  }));
}

// Import .json : image réécrite en IndexedDB sous un identifiant neuf (même raison que les photos)
function planImagesFromImport(mission, echecs) {
  return Promise.all(missionPlans(mission).map(function (p) {
    if (!p.dataUrl) return null;
    var dataUrl = p.dataUrl, id = generatePhotoId();
    delete p.dataUrl;
    return fetch(dataUrl).then(function (r) { return r.blob(); })
      .then(function (b) { return savePhotoBlob(id, b); }).then(function () { p.photoId = id; }).catch(function () { if (echecs) echecs.n++; });
  }));
}

// ————————————————————————————————————————————
// Rapport PDF : page « 4.2 Plan du site »
// ————————————————————————————————————————————

// Image du plan avec ses épingles numérotées, dessinée sur un canvas (navigateur uniquement)
function planCompositeDataUrl(m, plan) {
  var placed = planPlacedItems(m, plan.id);
  if (!placed.length) return Promise.resolve(null);
  var canvas = document.createElement('canvas');
  var ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  var srcP = plan.photoId ? getPhotoBlob(plan.photoId).then(function (b) { return b ? URL.createObjectURL(b) : null; }) : Promise.resolve(planImageSrc(plan));
  return srcP.then(function (src) {
    if (!src) return null;
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        var W = Math.min(img.naturalWidth || 1600, 1800), H = Math.round(W * (img.naturalHeight || 1000) / (img.naturalWidth || 1600));
        canvas.width = W; canvas.height = H;
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
        ctx.drawImage(img, 0, 0, W, H);
        var r = Math.max(14, W * 0.016);
        placed.forEach(function (p) {
          var x = p.x * W, y = p.y * H;
          ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI);
          ctx.fillStyle = PLAN_PIN_COLORS[p.it.status.cls] || PLAN_PIN_COLORS['status-muted']; ctx.fill();
          ctx.lineWidth = r * 0.22; ctx.strokeStyle = '#ffffff'; ctx.stroke();
          ctx.fillStyle = '#ffffff'; ctx.font = 'bold ' + Math.round(r * 1.05) + 'px Arial, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(p.n), x, y + 1);
        });
        if (src.indexOf('blob:') === 0) URL.revokeObjectURL(src);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }).catch(function () { return null; });
}

function buildPlanComposites(m) {
  var out = {};
  if (typeof document === 'undefined') return Promise.resolve(out);
  return Promise.all(missionPlans(m).map(function (p) {
    return planCompositeDataUrl(m, p).then(function (u) { if (u) out[p.id] = u; });
  })).then(function () { return out; });
}

// titre : intitulé de la première page (rapport annuel : « 4.2 PLAN DU SITE » ; dossier de valeurs de référence : annexe)
function pdfBuildPlansSite(m, titre) {
  var content = [], first = true;
  var composites = (typeof PDF_ASSETS !== 'undefined' && PDF_ASSETS.plans) || {};
  missionPlans(m).forEach(function (plan) {
    var placed = planPlacedItems(m, plan.id);
    if (!placed.length || !composites[plan.id]) return;
    content.push({ text: first ? (titre || '4.2 PLAN DU SITE') : '', bold: true, color: '#00B0F0', fontSize: 12, margin: [0, 30, 0, 10],
      pageBreak: 'before', pageOrientation: 'portrait' });
    first = false;
    content.push({ text: plan.nom + ' — emplacement des installations contrôlées', bold: true, fontSize: 10.5, margin: [0, 0, 0, 8] });
    content.push({ image: composites[plan.id], fit: [540, 430], alignment: 'center', margin: [0, 0, 0, 10] });
    var cell = function (t, o) { return Object.assign({ text: t === undefined || t === null || t === '' ? '-' : String(t), fontSize: 8, margin: [3, 2, 3, 2] }, o || {}); };
    var head = function (t) { return cell(t, { bold: true, color: 'white', fillColor: '#0082DE' }); };
    var COLORS = { 'status-ok': '#166534', 'status-bad': '#B42318', 'status-warn': '#92400E' };
    var body = [[head('N°'), head('Installation'), head('Désignation'), head('Bâtiment'), head('Avis')]];
    placed.forEach(function (p) {
      var key = resolveAvisFieldKey(p.it.type);
      body.push([cell(p.n, { alignment: 'center', bold: true }), cell(p.it.type.label), cell(overviewRowTitle(p.it)), cell(p.it.inst.data.batiment),
        cell(p.it.status.nc ? 'Non contrôlée' : p.it.status.state === 'todo' ? 'À faire' : (p.it.inst.data[key] || 'À compléter'), { color: COLORS[p.it.status.cls] || '#333333', bold: p.it.status.cls === 'status-bad' })]);
    });
    content.push({ table: { headerRows: 1, widths: [24, 120, '*', 110, 110], body: body },
      layout: { hLineColor: function () { return '#B7D7F0'; }, vLineColor: function () { return '#B7D7F0'; }, hLineWidth: function () { return 0.6; }, vLineWidth: function () { return 0.6; } } });
  });
  return content;
}

console.log('✓ Plan du site chargé');
