// schemas-pretrace.js - Schémas de réseau pré-tracés (v2.52, idée retenue le 2026-12-13)
//
// Le schéma de réseau se dessinait à la main (js/schemas.js). La mission sait pourtant déjà comment
// sont reliées une partie des installations :
//  - les groupes de débit (js/groupes.js, m.groupes) : un groupe = un réseau ; ses bouches, locaux ou
//    captages, et sa centrale (CTA ou extracteur) si elle y est cochée ;
//  - les locaux alimentés par une CTA (js/bilans.js, inst.data._alimente sur la CTA).
// L'appli en tire un schéma par réseau, rangé en colonnes : installations, collecteur, ventilateur (ou
// extracteur contrôlé), rejet ; ou, en soufflage, la CTA puis les locaux qu'elle alimente. Le technicien
// n'a plus qu'à corriger (filtre, recyclage, position) dans l'éditeur habituel.
//  - Rien n'est inventé : seuls les liens connus de la mission sont tracés ; un réseau déjà pré-tracé
//    n'est pas refait (le technicien a pu le corriger) : s.source garde son origine.
//  - Aucun élément propre : ce sont les éléments et gaines de js/schemas.js (même rendu, même rapport).

var SP_COL_INST = 0.17, SP_COL_PIQ = 0.42, SP_COL_VENT = 0.62, SP_COL_REJET = 0.86;
var SP_PAS = 130; // hauteur d'une ligne d'installation, en unités du schéma (largeur 1000)
var SP_MAX = 14;  // installations par schéma au plus (hauteur ≤ 2 × largeur)

function spItems(m) {
  var o = {};
  schemaInstallations(m).forEach(function (it) { if (it.inst && it.inst.id) o[it.inst.id] = it; });
  return o;
}

// Réseaux connus de la mission : [{ source, nom, sens: 'extraction'|'soufflage', centrale: it|null, membres: [it] }]
function schemaPretraceReseaux(m) {
  var items = spItems(m), out = [], ctaCouvertes = {};
  (Array.isArray(m.groupes) ? m.groupes : []).forEach(function (g) {
    var its = (g.membres || []).map(function (id) { return items[id]; }).filter(Boolean);
    var centrales = its.filter(function (it) { return it.type.id === 'cta' || it.type.id === 'extracteur'; });
    var membres = its.filter(function (it) { return centrales.indexOf(it) === -1; });
    if (!membres.length) return;
    var centrale = centrales[0] || null;
    var sens = (centrale && centrale.type.id === 'cta' && g.grandeur !== 'extrait') || g.grandeur === 'souffle' || g.grandeur === 'neuf' ? 'soufflage' : 'extraction';
    if (centrale && centrale.type.id === 'cta' && sens === 'soufflage') ctaCouvertes[centrale.inst.id] = true;
    out.push({ source: 'g:' + g.id, nom: g.nom || 'Réseau', sens: sens, centrale: centrale, membres: membres });
  });
  Object.keys(items).forEach(function (id) {
    var it = items[id];
    if (it.type.id !== 'cta' || ctaCouvertes[id] || !Array.isArray(it.inst.data._alimente)) return;
    var membres = it.inst.data._alimente.map(function (x) { return items[x]; }).filter(Boolean);
    if (membres.length) out.push({ source: 'cta:' + id, nom: overviewRowTitle(it), sens: 'soufflage', centrale: it, membres: membres });
  });
  // Un schéma garde au plus SP_MAX installations par colonne (au-delà, il devient illisible et dépasse
  // la hauteur admise à l'import d'un fichier) : un grand réseau est coupé en plusieurs schémas.
  var coupes = [];
  out.forEach(function (r) {
    var n = Math.ceil(r.membres.length / SP_MAX);
    if (n <= 1) { coupes.push(r); return; }
    for (var i = 0; i < n; i++) {
      coupes.push({ source: r.source + '#' + (i + 1), nom: r.nom + ' (' + (i + 1) + '/' + n + ')', sens: r.sens, centrale: r.centrale,
        membres: r.membres.slice(i * SP_MAX, (i + 1) * SP_MAX) });
    }
  });
  return coupes;
}

// Réseaux pas encore pré-tracés
function schemaPretraceAFaire(m) {
  var faits = {};
  missionSchemas(m).forEach(function (s) { if (s.source) faits[s.source] = true; });
  return schemaPretraceReseaux(m).filter(function (r) { return !faits[r.source]; });
}

// Construit le schéma d'un réseau (pur : ne touche pas à la mission)
function schemaPretraceConstruire(r) {
  var n = r.membres.length;
  var H = Math.max(420, n * SP_PAS + 120), ratio = H / SCHEMA_W, haut = (H - (n * SP_PAS + 120)) / 2; // petit réseau : centré
  var y = function (i) { return (haut + 60 + SP_PAS / 2 + i * SP_PAS) / H; };
  var milieu = n > 1 ? (y(0) + y(n - 1)) / 2 : y(0);
  var id = function (p) { return schemaNouvelId(p); };
  var el = [], li = [];
  var ajouter = function (k, x, yy, inst) { var e = { id: id('e'), k: k, x: x, y: yy, inst: inst || null, t: '' }; el.push(e); return e; };
  var lier = function (a, b) { li.push({ id: id('l'), a: a.id, b: b.id }); };
  var types = {};
  r.membres.concat(r.centrale ? [r.centrale] : []).forEach(function (it) { types[it.type.id] = true; });

  if (r.sens === 'soufflage') {
    // CTA à gauche, locaux à droite : la gaine part de la CTA
    var cta = ajouter('inst', SP_COL_INST, milieu, r.centrale ? r.centrale.inst.id : null);
    var piqs = [];
    r.membres.forEach(function (it, i) {
      var loc = ajouter('inst', 1 - SP_COL_INST, y(i), it.inst.id);
      if (n === 1) { lier(cta, loc); return; }
      var p = ajouter('noeud', 0.5, y(i));
      piqs.push(p);
      lier(p, loc);
    });
    if (n > 1) {
      for (var j = 0; j < piqs.length - 1; j++) lier(piqs[j], piqs[j + 1]);
      var pm = ajouter('noeud', 0.5, milieu);
      // le départ de la CTA rejoint le collecteur en son milieu : piquage dédié, relié aux deux voisins
      var k = Math.floor((piqs.length - 1) / 2);
      li = li.filter(function (l) { return !(l.a === piqs[k].id && l.b === piqs[k + 1].id); });
      lier(piqs[k], pm); lier(pm, piqs[k + 1]); lier(cta, pm);
    }
  } else {
    // Extraction : installations à gauche, collecteur, ventilateur (ou extracteur contrôlé), rejet
    // Extracteur contrôlé : sa fiche, puis son ventilateur (pour que la sortie soit bien du refoulement)
    var fin, ventil;
    if (r.centrale) {
      fin = ajouter('inst', 0.60, milieu, r.centrale.inst.id);
      ventil = ajouter('ventilateur', 0.81, milieu);
      lier(fin, ventil);
    } else fin = ventil = ajouter('ventilateur', SP_COL_VENT, milieu);
    lier(ventil, ajouter('rejet', r.centrale ? 0.94 : SP_COL_REJET, milieu));
    if (n === 1) {
      lier(ajouter('inst', SP_COL_INST, milieu, r.membres[0].inst.id), fin);
    } else {
      var ps = r.membres.map(function (it, i) {
        var e = ajouter('inst', SP_COL_INST, y(i), it.inst.id);
        var p = ajouter('noeud', SP_COL_PIQ, y(i));
        lier(e, p);
        return p;
      });
      var c = ajouter('noeud', SP_COL_PIQ, milieu);
      var m2 = Math.floor((ps.length - 1) / 2);
      for (var q = 0; q < ps.length - 1; q++) {
        if (q === m2) { lier(ps[q], c); lier(c, ps[q + 1]); } else lier(ps[q], ps[q + 1]);
      }
      lier(c, fin);
    }
  }
  // Piquages superposés (milieu tombant sur une ligne) : on garde le premier, les liens sont reportés
  var vus = {}, rempl = {};
  el = el.filter(function (e) {
    if (e.k !== 'noeud') return true;
    var cle = Math.round(e.x * 1000) + ':' + Math.round(e.y * 1000);
    if (vus[cle]) { rempl[e.id] = vus[cle]; return false; }
    vus[cle] = e.id; return true;
  });
  li = li.map(function (l) { return { id: l.id, a: rempl[l.a] || l.a, b: rempl[l.b] || l.b }; })
    .filter(function (l, i, arr) {
      if (l.a === l.b) return false;
      return arr.findIndex(function (o) { return (o.a === l.a && o.b === l.b) || (o.a === l.b && o.b === l.a); }) === i;
    });
  return { id: 'sc_' + generateId(), nom: String(r.nom).slice(0, 60), ratio: ratio, fondPhotoId: null, rapport: true, v: 3,
    types: Object.keys(types), elements: el, liens: li, source: r.source };
}

function schemaPretracer() {
  var m = getCurrentMission();
  if (!m) return;
  var aFaire = schemaPretraceAFaire(m);
  if (!aFaire.length) {
    alert(schemaPretraceReseaux(m).length
      ? 'Tous les réseaux connus sont déjà dessinés.'
      : 'Aucun réseau connu dans cette mission.\n\nPour que l’appli trace les schémas, créez des groupes de débit (réseau de bouches, de captages) ou indiquez les locaux alimentés par chaque CTA.');
    return;
  }
  aFaire.forEach(function (r) { missionSchemas(m).push(schemaPretraceConstruire(r)); });
  persistMissions();
  render();
}

function schemaPretraceBoutonHtml(m, cls) {
  var n = m ? schemaPretraceAFaire(m).length : 0;
  if (!n) return '';
  return '<button type="button" class="btn ' + (cls || 'btn-gray') + ' btn-small" onclick="schemaPretracer();">' + SCHEMA_ICON +
    ' Tracer les ' + (n > 1 ? n + ' réseaux connus' : 'réseau connu') + '</button>';
}

console.log('✓ Schémas pré-tracés chargés');
