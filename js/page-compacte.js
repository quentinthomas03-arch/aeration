// page-compacte.js - Réglages de l'accueil (v2.61)
//
// À l'accueil : Thème, Taille du texte, Pavé et Gaucher sont regroupés sous un seul bouton « Réglages »
// qui ouvre une feuille par le bas (même feuille que le menu ⋯ de la fiche, js/confort.js).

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
