// vue-site.js - Le site en un coup d'œil, et la page du rapport à côté de la fiche (v3.0, PC)
//
// Dans la relecture (js/poste-relecture.js) :
//  - onglet « Vue du site » : chaque mesure placée par rapport à sa référence (100 % = la référence), les plus
//    basses d'abord. La couleur suit l'avis de la fiche : un débit de CTA à 95 % de sa référence, admis par la
//    tolérance, n'est pas en rouge. On voit d'un regard ce qui est bas et ce qui a bougé
//    depuis N-1. Un clic ouvre la fiche. Les mesures et références sont celles du tableau (REL_MESURES) ;
//  - « Page du rapport » : la page telle qu'elle sortira, à la place de la fiche ou à côté sur un grand écran.
//    Elle se refait quand la fiche change. Même moteur que le rapport (js/apercu-page.js).
// Aide à la relecture uniquement : rien de tout cela n'entre dans le rapport.

var VS_MAX = 2;       // au-delà de 200 %, la barre s'arrête au bord et le dit

// Une ligne par mesure qui a une référence chiffrée : { x, e, ratio, n1, etat }
function vsLignes(liste) {
  var avec = [], sans = [];
  liste.forEach(function (x) {
    var ms = x.it.inst.data._nonControle ? [] : relMesures(x.it), n = 0, nonSat = /non satisfaisant/i.test(x.it.status.text);
    ms.forEach(function (e) {
      var v = num(e.valeur), r = num(e.reference);
      if (isNaN(v) || isNaN(r) || !(r > 0)) return;
      var q = v / r, a = num(e.n1);
      n++;
      avec.push({ x: x, e: e, ratio: q, n1: isNaN(a) ? null : a / r, etat: q >= 1 ? 'ok' : nonSat ? 'sous' : 'juste', nb: ms.length });
    });
    if (!n) sans.push(x);
  });
  return { avec: avec, sans: sans };
}

var VS_ETATS = { sous: ['✗', 'Sous la référence, fiche non satisfaisante'], juste: ['≈', 'Sous la référence, à regarder'], ok: ['✓', 'Référence atteinte'] };
var VS_ORDRES = [['marge', 'Les plus basses d’abord'], ['batiment', 'Par bâtiment'], ['type', 'Par type']];

function vsHtml(vus, r) {
  var l = vsLignes(vus), ordre = r.vsOrdre || 'marge', h = '<div class="vs">';
  var compte = function (k) { return l.avec.filter(function (y) { return y.etat === k; }).length; };
  h += '<div class="vs-tete"><div class="vs-legende" role="group" aria-label="Montrer seulement">' + Object.keys(VS_ETATS).map(function (k) {
    return '<button type="button" class="' + (r.vsEtat === k ? 'actif' : '') + '" aria-pressed="' + (r.vsEtat === k) + '" onclick="vsFiltrer(\'' + k + '\');"><span class="vs-cle vs-' + k + '"></span>' + VS_ETATS[k][0] + ' ' + VS_ETATS[k][1] + ' <b>' + compte(k) + '</b></button>';
  }).join('') + (l.avec.some(function (y) { return y.n1 !== null; }) ? '<span class="vs-cle-n1"><span></span> Valeur N-1</span>' : '') + '</div>' +
    '<div class="rel-onglets vs-ordres">' + VS_ORDRES.map(function (o) { return '<button type="button" class="' + (ordre === o[0] ? 'actif' : '') + '" aria-pressed="' + (ordre === o[0]) + '" onclick="relEtat().vsOrdre=\'' + o[0] + '\';render();">' + o[1] + '</button>'; }).join('') + '</div></div>';
  var g = l.avec.filter(function (y) { return !r.vsEtat || y.etat === r.vsEtat; });
  var cle = ordre === 'batiment' ? function (y) { return String(y.x.it.inst.data.batiment || '').trim() || 'Sans bâtiment'; } : ordre === 'type' ? function (y) { return relTypeCourt(y.x.it.type); } : function () { return ''; };
  var groupes = [], par = {};
  g.forEach(function (y) { var k = cle(y); if (!par[k]) groupes.push(par[k] = { nom: k, l: [] }); par[k].l.push(y); });
  groupes.forEach(function (x) { x.l.sort(function (a, b) { return a.ratio - b.ratio; }); });
  // Un groupe qui contient la mesure la plus basse passe devant
  groupes.sort(function (a, b) { return a.l[0].ratio - b.l[0].ratio; });
  h += '<div class="vs-graphe"><div class="vs-axe" aria-hidden="true"><span></span><div>' + [0, 50, 100, 150, 200].map(function (p) { return '<i class="' + (p === 100 ? 'limite' : '') + '" style="left:' + p / 2 + '%">' + (p === 100 ? 'Référence 100 %' : p + ' %') + '</i>'; }).join('') + '</div><span></span></div>';
  if (!g.length) h += '<p class="subtitle vs-vide">Aucune mesure avec une référence chiffrée dans cette liste.</p>';
  groupes.forEach(function (x) {
    if (x.nom) h += '<div class="vs-groupe">' + escapeHtml(x.nom) + '</div>';
    x.l.forEach(function (y) { h += vsLigneHtml(y); });
  });
  h += '</div>';
  if (l.sans.length && !r.vsEtat) h += '<details class="vs-sans"><summary>' + l.sans.length + (l.sans.length > 1 ? ' installations sans référence chiffrée' : ' installation sans référence chiffrée') + '</summary><div>' + l.sans.map(function (x) {
    return '<button type="button" class="rel-nom" onclick="relOuvrir(\'' + x.it.type.id + '\',' + x.it.idx + ');">' + escapeHtml(overviewRowTitle(x.it)) + ' <span class="rel-gris">' + escapeHtml(relTypeCourt(x.it.type)) + ' · ' + escapeHtml(x.it.status.text.replace(/^Terminé · /, '')) + '</span></button>';
  }).join('') + '</div></details>';
  return h + '</div>';
}

function vsLigneHtml(y) {
  var it = y.x.it, e = y.e, p = Math.round(y.ratio * 100), larg = Math.min(y.ratio, VS_MAX) / VS_MAX * 100, u = e.unite ? ' ' + e.unite : '';
  var mesure = relTexte(null, e.valeur) + u, dit = overviewRowTitle(it) + ', ' + e.label + ' : ' + mesure + ' pour ' + relTexte(null, e.reference) + u + ', soit ' + p + ' % de la référence' + (y.n1 === null ? '' : ' ; N-1 : ' + relTexte(null, e.n1) + u);
  return '<button type="button" class="vs-ligne" title="' + escapeHtml(dit) + '" aria-label="' + escapeHtml(dit) + '" onclick="relOuvrir(\'' + it.type.id + '\',' + it.idx + ');">' +
    '<span class="vs-nom">' + escapeHtml(overviewRowTitle(it)) + '<small>' + escapeHtml([it.inst.data.batiment, y.nb > 1 ? e.label : relTypeCourt(it.type)].filter(Boolean).join(' · ')) + '</small></span>' +
    '<span class="vs-piste"><span class="vs-barre vs-' + y.etat + (y.ratio > VS_MAX ? ' coupe' : '') + '" style="width:' + Math.max(larg, 0.6) + '%"></span>' +
    (y.n1 === null ? '' : '<span class="vs-n1" style="left:' + Math.min(y.n1, VS_MAX) / VS_MAX * 100 + '%"></span>') + '</span>' +
    '<span class="vs-val"><b>' + VS_ETATS[y.etat][0] + ' ' + p + ' %</b><small>' + escapeHtml(mesure) + ' pour ' + escapeHtml(relTexte(null, e.reference)) + '</small></span></button>';
}
function vsFiltrer(k) { var r = relEtat(); r.vsEtat = r.vsEtat === k ? null : k; render(); }

// ————————————————————————————————————————————
// Page du rapport à côté de la fiche
// ————————————————————————————————————————————

var VP_LARGE = 1500; // fiche et page côte à côte à partir de cette largeur
var _vp = { cle: null, noeud: null, file: Promise.resolve(), attente: null };

function vpBoutonsHtml(r) {
  return '<div class="rel-onglets vp-choix"><button type="button" class="' + (r.page ? '' : 'actif') + '" aria-pressed="' + !r.page + '" onclick="relEtat().page=false;render();">Fiche</button>' +
    '<button type="button" class="' + (r.page ? 'actif' : '') + '" aria-pressed="' + !!r.page + '" onclick="relEtat().page=true;relEtat().edit=null;render();">' + (window.innerWidth >= VP_LARGE ? 'Fiche et page du rapport' : 'Page du rapport') + '</button></div>';
}
function vpCle(x) { return x.cle + '|' + (x.it.inst.data._mod || '') + '|' + x.it.idx; }

// Après chaque affichage (js/app.js) : la page déjà dessinée est remise en place, sinon elle est refaite
function vpApresRendu() {
  var zone = document.getElementById('vp-page');
  if (!zone) return;
  var x = relCourante();
  if (!x) return;
  var cle = vpCle(x);
  if (_vp.noeud && _vp.cle === cle) { zone.appendChild(_vp.noeud); return; }
  zone.innerHTML = '<p class="subtitle">Mise en page…</p>';
  clearTimeout(_vp.attente);
  // On parcourt parfois dix fiches de suite au clavier : seule celle où l'on s'arrête est mise en page
  _vp.attente = setTimeout(function () { _vp.file = _vp.file.then(function () { return vpDessiner(cle, x); }); }, 250);
}

function vpEncore(cle) { var x = state.view === 'relecture' && document.getElementById('vp-page') && relCourante(); return !!x && vpCle(x) === cle; }

function vpDessiner(cle, x) {
  if (!vpEncore(cle)) return;
  var m = getCurrentMission(), t = x.it.type, m1 = Object.assign({}, m, { installations: {} }), n = document.createElement('div');
  m1.installations[t.id] = [x.it.inst];
  n.className = 'apercu-pages vp-pages';
  return apercuPageConstruire(m1, t).then(function (buf) {
    if (!vpEncore(cle)) return;
    var zone = document.getElementById('vp-page');
    zone.innerHTML = ''; zone.appendChild(n);
    return apercuPageDessiner(buf, overviewRowTitle(x.it), n).then(function () { _vp.cle = cle; _vp.noeud = n; });
  }).catch(function (e) {
    var zone = document.getElementById('vp-page');
    if (zone && vpEncore(cle)) zone.innerHTML = '<p class="subtitle">Page impossible à afficher : ' + escapeHtml(e && e.message || String(e)) + '</p>';
  });
}

console.log('✓ Vue du site chargée');
