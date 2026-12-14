// page-compacte.js - Ménage de la page mission sur téléphone et des réglages de l'accueil (v2.61)
//
// Audit du 2026-12-14 : sur téléphone, la première installation n'arrivait qu'après un écran de
// défilement pendant la visite (deux en fin de mission). Sur téléphone seulement :
//  - les notes de visite tiennent sur une ligne (premier mot à mot), un toucher les déplie ;
//  - la carte « Fin de mission » ne montre que le point le plus urgent, les autres derrière « + N autres » ;
//  - « Modifier plusieurs installations à la fois » passe dans le menu ⋯ de la mission (partout) ;
//  - l'en-tête bleu est plus bas (CSS).
// À l'accueil : Thème, Taille du texte, Pavé et Gaucher sont regroupés sous un seul bouton « Réglages »
// qui ouvre une feuille par le bas (même feuille que le menu ⋯ de la fiche, js/confort.js).

function compactTelephone() {
  return typeof window !== 'undefined' && typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= 600;
}

// ————————————————————————————————————————————
// Notes de visite repliées
// ————————————————————————————————————————————

(function () {
  if (typeof notesSiteCarteHtml !== 'function') return;
  var notesComplet = notesSiteCarteHtml;
  notesSiteCarteHtml = function (m) {
    if (!m || !m.notesSite) return '';
    if (!compactTelephone()) return notesComplet(m);
    if (String(state.notesDepliees) === String(m.id)) {
      return notesComplet(m).replace('<b>Notes pour cette visite</b>',
        '<b class="notes-replier" onclick="state.notesDepliees=null;render();">Notes pour cette visite <span class="notes-chevron">▴</span></b>');
    }
    var ligne = String(m.notesSite).split(/\r?\n/).filter(function (l) { return l.trim(); })[0] || '';
    return '<button type="button" class="card notes-carte notes-ligne" onclick="state.notesDepliees=\'' + escapeHtml(String(m.id)) + '\';render();">' +
      ICONS.clipboard + '<span class="notes-apercu"><b>Notes :</b> ' + escapeHtml(ligne) + '</span><span class="notes-chevron">▾</span></button>';
  };
})();

// ————————————————————————————————————————————
// Fin de mission : le point le plus urgent, les autres repliés
// ————————————————————————————————————————————

(function () {
  if (typeof finMissionCompacteHtml !== 'function') return;
  var finComplet = finMissionCompacteHtml;
  finMissionCompacteHtml = function (m) {
    var h = finComplet(m);
    if (!h || !compactTelephone() || String(state.vbLignesOuvertes) === String(m.id)) return h;
    return h.replace(/<div class="vb-lignes">([\s\S]*?)<\/div>/, function (tout, lignes) {
      var boutons = lignes.match(/<button[\s\S]*?<\/button>/g) || [];
      if (boutons.length < 3) return tout; // deux points : les replier ne ferait rien gagner
      // Types cochés sans aucune installation : toujours à l'écran, un local entier oublié (v2.72)
      var gardes = boutons.filter(function (b, i) { return i === 0 || /aucune installation/.test(b); });
      var autres = boutons.length - gardes.length;
      if (!autres) return tout;
      return '<div class="vb-lignes">' + gardes.join('') +
        '<button type="button" class="vb-ligne vb-autres" onclick="state.vbLignesOuvertes=\'' + escapeHtml(String(m.id)) + '\';render();">' +
        '<span class="vb-texte">+ ' + autres + ' autre' + (autres > 1 ? 's points' : ' point') + ' avant le rapport</span><span class="vb-fleche">▾</span></button></div>';
    });
  };
})();

// « Modifier plusieurs » lancé depuis le menu ⋯ : la liste à cocher vient sous les yeux
function compactModifierPlusieurs() {
  sgDemarrer();
  setTimeout(function () {
    var g = document.querySelector('#app .overview-group');
    if (g && g.scrollIntoView) g.scrollIntoView({ block: 'start' });
  }, 60);
}

// ————————————————————————————————————————————
// Réglages de l'accueil
// ————————————————————————————————————————————

function reglagesLignes() {
  var l = [];
  // « Thème auto », « Texte normal » : le nom du réglage est déjà à gauche, seule la valeur reste
  if (typeof cycleTheme === 'function') l.push({ f: 'cycleTheme', icone: THEME_ICON, titre: 'Thème', valeur: themeLabel().replace(/^Thème\s+/i, '') });
  if (typeof cycleTexte === 'function') l.push({ f: 'cycleTexte', icone: TEXTE_ICON, titre: 'Taille du texte', valeur: texteLabel().replace(/^Texte\s+/i, '') });
  if (typeof cyclePave === 'function') l.push({ f: 'cyclePave', icone: PAVE_ICON, titre: 'Saisie des nombres', valeur: paveLabel() });
  if (typeof basculerGaucher === 'function') l.push({ f: 'basculerGaucher', icone: MAIN_ICON, titre: 'Boutons d’action', valeur: gaucherActif() ? 'à gauche (gaucher)' : 'à droite (droitier)' });
  return l;
}

function reglagesBoutonHtml() {
  return '<button type="button" class="home-tab-btn" onclick="state.reglagesOuverts=true;render();">' + REGLAGES_ICON + '<span>Réglages</span></button>';
}

function reglagesFeuilleHtml() {
  if (!state.reglagesOuverts) return '';
  var h = '<div class="bs-voile" onclick="state.reglagesOuverts=false;render();"></div><div class="bs-feuille reglages-feuille"><div class="bs-poignee"></div><div class="bs-titre">Réglages</div>';
  reglagesLignes().forEach(function (r) {
    h += '<button type="button" class="reglage-ligne" onclick="' + r.f + '();"><span class="reglage-icone">' + r.icone + '</span>' +
      '<span class="reglage-titre">' + r.titre + '</span><span class="reglage-valeur">' + escapeHtml(r.valeur.charAt(0).toUpperCase() + r.valeur.slice(1)) + '</span></button>';
  });
  h += '<div class="reglage-aide">Un toucher passe au choix suivant.</div>';
  return h + '</div>';
}

var REGLAGES_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>';

(function () {
  if (typeof renderHome !== 'function') return;
  var accueil = renderHome;
  renderHome = function () {
    var h = accueil.apply(this, arguments);
    // Les 4 boutons de réglage de la barre du bas deviennent un seul « Réglages »
    var premier = true;
    h = h.replace(/<button type="button" class="home-tab-btn" onclick="(cycleTheme|cycleTexte|cyclePave|basculerGaucher)\(\);"[^>]*>[\s\S]*?<\/button>/g, function () {
      if (!premier) return '';
      premier = false;
      return reglagesBoutonHtml();
    });
    return h + reglagesFeuilleHtml();
  };
})();

// Après chaque affichage (crochet des feuilles, js/confort.js ; render() lui-même est redéfini par app.js,
// chargé après) : la feuille se ferme dès qu'on quitte l'accueil et se ferme en la glissant vers le bas
(function () {
  if (typeof bsApresRendu !== 'function') return;
  var feuilles = bsApresRendu;
  bsApresRendu = function () {
    feuilles.apply(this, arguments);
    if (state.view !== 'home') state.reglagesOuverts = false;
    var f = document.querySelector('#app .reglages-feuille');
    if (!f) return;
    bsGlisserPourFermer(f, function () { state.reglagesOuverts = false; render(); });
    document.body.classList.add('bs-ouverte');
  };
})();

console.log('✓ Page compacte chargée');
