// reprise-choix.js - Choisir ce qu'on reprend en dupliquant (demande de Quentin du 2026-12-14)
//
// « Dupliquer », « Dupliquer en série » et « Terminé, un autre à la suite » ouvrent une feuille en bas :
// « Reprendre de Bureau 101 », cinq groupes à cocher (emplacement et date, configuration, dimensions,
// valeurs de référence, état constaté) avec, sous chacun, ce qu'il va recopier ; puis « Créer ».
//  - Les mesures ne sont jamais proposées (champs appariés N-1, grilles, valeurs calculées, photos,
//    commentaires, avis et conditions de mesure).
//  - Les cases sont retenues par type pour l'emplacement, la configuration et les dimensions : une série
//    de bureaux identiques ne coûte qu'un toucher de plus.
//  - Les valeurs de référence et l'état constaté partent toujours décochés : une référence ou un constat
//    recopié sans le vouloir donnerait un avis faux (« enregistrer automatiquement, c'est dangereux »).

var RCH_GROUPES = [
  { k: 'emplacement', titre: 'Emplacement et date', defaut: true, memo: true },
  { k: 'configuration', titre: 'Configuration', defaut: true, memo: true },
  { k: 'dimensions', titre: 'Dimensions', defaut: true, memo: true },
  { k: 'references', titre: 'Valeurs de référence', defaut: false, memo: false },
  { k: 'constats', titre: 'État constaté', defaut: false, memo: false }
];
var RCH_MEMO_CLE = 'aeration_reprise_choix_v1';
var RCH_JAMAIS = /^(avis|conclusion|critere_)|(^|_)temperature(_conduit)?$|(^|_)pression_statique$|^commentaire|_n1$/;
var RCH_EMPLACEMENT = /^(batiment|niveau|localisation|locaux_alimentes|locaux_extraits|atelier|repere|date_controle|date_mesure|date_installation)$/;
var RCH_NOMS = /^(reference_(local|equipement|machine)|activite_reference_local)$/;
var RCH_REFERENCE = /(^|_)(reference|reco|recommandee?|valeur_recommandee|norme_valeur)(_|$)|recommandee_par|^referentiel$|efficacite_constructeur/;

// Champ qui nomme l'installation : jamais dans un groupe (numéro suivant ou « (copie) »)
function rchChampNom(t, data) {
  var cles = typeof OVERVIEW_TITLE_KEYS !== 'undefined' ? OVERVIEW_TITLE_KEYS : [];
  for (var i = 0; i < cles.length; i++) {
    var f = t.fields.find(function (x) { return x.key === cles[i] && x.type === 'text' && data && data[cles[i]]; });
    if (f) return f.key;
  }
  var g = t.fields.find(function (f) { return f.type === 'text' && f.key !== 'batiment' && f.key !== 'niveau' && !/date/.test(f.key); });
  return g ? g.key : null;
}

// { emplacement: [clés], configuration: [...], ... } : champs que l'on peut reprendre, par groupe
function rchClasser(typeId, data) {
  var t = getInstallationType(typeId), out = {};
  RCH_GROUPES.forEach(function (g) { out[g.k] = []; });
  if (!t) return out;
  var garder = {}, n1 = typeof n1PairedFieldKeys === 'function' ? n1PairedFieldKeys(typeId) : {}, nom = rchChampNom(t, data);
  (typeof duplicationFieldKeys === 'function' ? duplicationFieldKeys(typeId) : []).forEach(function (k) { garder[k] = true; });
  var dims = typeof rdChamps === 'function' ? rdChamps(typeId) : [];
  t.fields.forEach(function (f) {
    if (f.key === nom || f.key.charAt(0) === '_' || n1[f.key] || RCH_JAMAIS.test(f.key)) return;
    if (['section', 'computed', 'grid', 'photo', 'textarea', 'charger-list'].indexOf(f.type) !== -1) return;
    var constat = typeof isDuplicationFindingField === 'function' && isDuplicationFindingField(f);
    if (!garder[f.key] && !constat) return; // hors de la liste relue champ par champ : peut être une mesure
    var g = constat ? 'constats'
      : (!RCH_NOMS.test(f.key) && ((typeof gwChampReference === 'function' && gwChampReference(f)) || RCH_REFERENCE.test(f.key))) ? 'references'
      : RCH_EMPLACEMENT.test(f.key) ? 'emplacement'
      : dims.indexOf(f.key) !== -1 ? 'dimensions' : 'configuration';
    out[g].push(f.key);
  });
  return out;
}

function rchMemo() {
  try { return JSON.parse(localStorage.getItem(RCH_MEMO_CLE) || '{}') || {}; } catch (e) { return {}; }
}

// Cases cochées à l'ouverture : mémoire du type pour les groupes retenus, décoché sinon
function rchCochesInitiales(typeId) {
  var memo = rchMemo()[typeId] || {}, c = {};
  RCH_GROUPES.forEach(function (g) { c[g.k] = g.memo && memo[g.k] !== undefined ? !!memo[g.k] : g.defaut; });
  return c;
}

// Clés à recopier d'après les cases cochées (seulement les champs remplis dans la source)
function rchCles(typeId, data, coches) {
  var cl = rchClasser(typeId, data), out = [];
  RCH_GROUPES.forEach(function (g) {
    if (!coches[g.k]) return;
    cl[g.k].forEach(function (k) { if (data && !rchVide(data[k])) out.push(k); });
  });
  return out;
}

function rchVide(v) { return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length); }

// Ce que reprend un groupe : « Bâtiment A · Toiture · 14/12/2026 »
function rchApercu(typeId, data, cles) {
  var t = getInstallationType(typeId);
  var vals = cles.filter(function (k) { return !rchVide(data[k]); }).map(function (k) {
    var v = data[k], f = t && t.fields.find(function (x) { return x.key === k; });
    // Nombre seul illisible (« 3 ») : précédé du nom de la case (« Effectif 3 », « Volume 75 m³ »)
    if (f && f.type === 'number' && typeof rdValeurTexte === 'function') return rdValeurTexte(typeId, k, v);
    return Array.isArray(v) ? v.join(', ') : String(v);
  });
  if (!vals.length) return '';
  return vals.slice(0, 4).join(' · ') + (vals.length > 4 ? ' · +' + (vals.length - 4) : '');
}

// mode : 'copie' (Dupliquer), 'suite' (Terminé, un autre à la suite), 'serie' (Dupliquer en série)
function rchDemander(typeId, idx, mode) {
  var m = getCurrentMission(), list = m && m.installations[typeId], src = list && list[idx];
  if (!src) return;
  state.rch = { typeId: typeId, idx: idx, mode: mode || 'copie', coches: rchCochesInitiales(typeId), n: 5 };
  rchAfficher();
}

function rchHtml() {
  var r = state.rch, m = getCurrentMission(), list = m && m.installations[r.typeId], src = list && list[r.idx];
  if (!src) return '';
  var t = getInstallationType(r.typeId), nom = rchChampNom(t, src.data), cl = rchClasser(r.typeId, src.data);
  var titre = (nom && src.data[nom]) || t.label;
  var h = '<div class="bs-voile" onclick="rchFermer();"></div><div class="bs-feuille rch-feuille" role="dialog" aria-label="Que reprendre ?">' +
    '<div class="bs-poignee"></div><div class="bs-titre">Reprendre de ' + escapeHtml(titre) + '</div>';
  var rien = true;
  RCH_GROUPES.forEach(function (g) {
    var ap = rchApercu(r.typeId, src.data, cl[g.k]);
    if (!ap) return; // rien de rempli dans ce groupe
    rien = false;
    h += '<label class="doc-check rch-groupe"><input type="checkbox"' + (r.coches[g.k] ? ' checked' : '') + ' onchange="rchCocher(\'' + g.k + '\',this.checked);">' +
      '<span><b>' + g.titre + '</b><span class="rch-apercu">' + escapeHtml(ap) + '</span></span></label>';
  });
  if (rien) h += '<p class="subtitle">Rien à reprendre : la fiche source est vide.</p>';
  h += '<p class="subtitle rch-note">Les mesures ne sont jamais reprises.</p>';
  if (r.mode === 'serie') {
    h += '<div class="rch-nombre"><span>Nombre de copies</span><button type="button" class="btn btn-gray btn-small" onclick="rchNombre(-1);">−</button>' +
      '<b id="rch-n">' + r.n + '</b><button type="button" class="btn btn-gray btn-small" onclick="rchNombre(1);">+</button></div>';
  }
  h += '<button type="button" class="btn btn-primary rch-creer" onclick="rchCreer();">' + ICONS.copy + ' ' +
    (r.mode === 'serie' ? 'Créer ' + r.n + ' copies' : 'Créer') + '</button>';
  return h + '</div>';
}

function rchAfficher() {
  if (typeof document === 'undefined' || !document.body) return;
  var el = document.getElementById('rch');
  if (!el) { el = document.createElement('div'); el.id = 'rch'; document.body.appendChild(el); }
  el.innerHTML = rchHtml();
  document.body.classList.add('bs-ouverte');
  var f = el.querySelector('.bs-feuille');
  if (f && typeof bsGlisserPourFermer === 'function') bsGlisserPourFermer(f, rchFermer);
}

function rchFermer() {
  state.rch = null;
  if (typeof document === 'undefined') return;
  var el = document.getElementById('rch');
  if (el && el.parentNode) el.parentNode.removeChild(el);
  if (document.body) document.body.classList.remove('bs-ouverte');
}

function rchCocher(k, v) {
  if (!state.rch) return;
  state.rch.coches[k] = !!v;
}

function rchNombre(d) {
  if (!state.rch) return;
  state.rch.n = Math.max(1, Math.min(100, state.rch.n + d));
  // Seulement le chiffre et le bouton : redessiner la feuille rejouait son animation, le toucher
  // suivant (− − −) tombait à côté
  var n = document.getElementById('rch-n'), b = document.querySelector('#rch .rch-creer');
  if (n) n.textContent = state.rch.n;
  if (b) b.innerHTML = ICONS.copy + ' Créer ' + state.rch.n + ' copies';
}

function rchCreer() {
  var r = state.rch;
  if (!r) return;
  var m = getCurrentMission(), src = m && m.installations[r.typeId] && m.installations[r.typeId][r.idx];
  if (!src) { rchFermer(); return; }
  // Mémoire du type : seulement les groupes sans risque
  var memo = rchMemo(), mt = memo[r.typeId] = memo[r.typeId] || {};
  RCH_GROUPES.forEach(function (g) { if (g.memo) mt[g.k] = !!r.coches[g.k]; });
  try { localStorage.setItem(RCH_MEMO_CLE, JSON.stringify(memo)); } catch (e) {}
  var cles = rchCles(r.typeId, src.data, r.coches);
  rchFermer();
  if (r.mode === 'serie') { gsDupliquerSerie(r.typeId, r.idx, r.n, cles); return; }
  duplicateInstallation(r.typeId, r.idx, r.mode === 'suite', cles);
  if (r.mode === 'suite' && typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo(0, 0);
}

console.log('✓ Reprise au choix (dupliquer) chargée');
