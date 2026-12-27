// recherche.js - Une seule recherche pour le guide, la Base aération et la FAQ (accepté le 2026-12-14)
// Une case dans la carte d'en-tête de l'accueil (pas de bouton en plus) ouvre l'écran de recherche ; les
// résultats sont rangés en trois groupes, chacun tiré de la recherche de son écran (mêmes résultats qu'en y
// cherchant directement). Toucher un résultat ouvre l'écran, et son bouton retour ramène ici.

var RECH_MAX = 4;

function rechChampAccueilHtml() {
  return '<input type="search" class="input accueil-recherche" readonly placeholder="Chercher : guide, Base aération, FAQ…" onclick="rechOuvrir();" aria-label="Chercher dans le guide, la Base aération et la FAQ">';
}

function rechOuvrir() {
  state.rechDepuis = false;
  state.view = 'recherche';
  window.scrollTo(0, 0);
  render();
  var c = document.getElementById('rech-champ');
  if (c) c.focus();
}

function rechResultats(recherche) {
  var q = String(recherche || '').trim();
  if (q.length < 2) return null;
  return {
    guide: typeof guideEntrees === 'function' ? guideEntrees(null, q) : [],
    types: typeof baTypesTrouves === 'function' ? baTypesTrouves(q) : [],
    valeurs: typeof baValeursTrouvees === 'function' ? baValeursTrouvees(q) : [],
    faq: typeof faqFiltrer === 'function' ? faqFiltrer(q, '') : []
  };
}

function rechChercher(v) {
  state.rechTexte = v;
  var el = document.getElementById('rech-resultats');
  if (el) el.innerHTML = rechResultatsHtml(); else render();
}

// Ouvrir un résultat ; le retour de l'écran ouvert revient à la recherche (state.rechDepuis)
function rechVers(ou, cle) {
  var q = state.rechTexte || '';
  state.rechDepuis = true;
  if (ou === 'guide') { state.guideRetour = null; state.guideEcran = null; state.guideRecherche = cle || q; state.view = 'guide-utilisation'; }
  else if (ou === 'type') { state.baRetourFiche = null; state.baType = cle; state.view = 'base-aeration'; }
  else if (ou === 'valeurs') { state.baRetourFiche = null; state.baType = null; state.baVue = 'valeurs'; state.baRecherche = q; state.view = 'base-aeration'; }
  else if (ou === 'faq') { state.faqTheme = ''; state.faqRecherche = cle || q; state.view = 'faq'; }
  window.scrollTo(0, 0);
  render();
}

function rechLigne(onclick, titre, detail) {
  return '<button type="button" class="rech-ligne" onclick="' + onclick + '">' + escapeHtml(titre) + (detail ? '<small>' + escapeHtml(detail) + '</small>' : '') + '</button>';
}

function rechGroupeHtml(titre, n, lignes, tout) {
  return '<div class="card rech-groupe"><div class="rech-titre">' + escapeHtml(titre) + ' <span>· ' + n + '</span></div>' +
    (n ? lignes.join('') : '<p class="subtitle" style="margin:0;">Rien ici.</p>') +
    (n > lignes.length && tout ? '<button type="button" class="btn btn-gray btn-small rech-tout" onclick="' + tout + '">Tout voir (' + n + ') ›</button>' : '') + '</div>';
}

function rechResultatsHtml() {
  var r = rechResultats(state.rechTexte);
  if (!r) return '<p class="subtitle" style="margin:4px;">Tapez au moins deux lettres : un mot du guide (plan, QR), une installation (sorbonne, CTA), une valeur (dépression, 0,4 m/s), une question (WC, recyclage).</p>';
  var q = escapeHtml(jsSafeStr(state.rechTexte || ''));
  var h = rechGroupeHtml('Comment faire dans l’appli (Guide)', r.guide.length, r.guide.slice(0, RECH_MAX).map(function (e) {
    return rechLigne('rechVers(\'guide\',\'' + escapeHtml(jsSafeStr(e.titre)) + '\');', e.titre);
  }), 'rechVers(\'guide\',\'' + q + '\');');
  var lignesBase = r.types.slice(0, RECH_MAX).map(function (t) { return rechLigne('rechVers(\'type\',\'' + t.id + '\');', t.label); });
  if (r.valeurs.length) lignesBase.push(rechLigne('rechVers(\'valeurs\');', 'Valeurs chiffrées : ' + r.valeurs.length + ' valeur(s)', r.valeurs.slice(0, 2).map(function (x) { return x.g + ' : ' + x.v; }).join(' · ')));
  h += rechGroupeHtml('Ce que disent les textes (Base aération)', r.types.length + r.valeurs.length, lignesBase,
    r.types.length > RECH_MAX ? 'state.rechDepuis=true;state.baType=null;state.baVue=null;state.baRecherche=state.rechTexte;state.view=\'base-aeration\';render();' : '');
  h += rechGroupeHtml('Cas tranchés (FAQ)', r.faq.length, r.faq.slice(0, RECH_MAX).map(function (c) {
    return rechLigne('rechVers(\'faq\',\'' + escapeHtml(jsSafeStr(c.q)) + '\');', c.q, c.source);
  }), 'rechVers(\'faq\',\'' + q + '\');');
  return h;
}

function renderRecherche() {
  return '<button class="back-btn" onclick="state.view=\'home\';render();">' + ICONS.arrowLeft + ' Accueil</button>' +
    '<div class="card"><h1>' + ICONS.search + ' Chercher</h1><p class="subtitle">Dans le guide de l’appli, la Base aération et la FAQ, en une fois.</p>' +
    '<input type="search" id="rech-champ" class="input guide-recherche" placeholder="Sorbonne, dépression, plan, WC…" value="' + escapeHtml(state.rechTexte || '') + '" oninput="rechChercher(this.value);"></div>' +
    '<div id="rech-resultats">' + rechResultatsHtml() + '</div>';
}

console.log('✓ Recherche commune chargée');
