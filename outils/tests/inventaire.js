// Inventaire des actions atteignables depuis une mission : tout ce qu'un toucher, une saisie ou un choix peut lancer
// sur la liste, le plan, le bilan, le rapport, l'écran « + Installation » et chaque fiche (une page et vue détaillée).
// Sert au test « aucune fonction perdue » (run.js), qui le compare à outils/tests/actions-v3.0.json, relevé avant la
// refonte de la navigation. Fonctionne aussi sur la v3.0 : c'est ainsi que la référence a été produite.

module.exports = function inventaire(ctx, m) {
  const S = ctx.state, ou = {};
  ctx.innerWidth = 390; ctx.scrollTo = () => {}; ctx.confirm = () => true;
  ['premiumTactile', 'camDisponible', 'plVoixPossible', 'qrMissionALesEtiquettes'].forEach(f => { if (ctx[f]) ctx[f] = () => true; });
  S.missions = [m]; S.currentMissionId = m.id; m.notesSite = 'x'; m.dvr = { actif: true };
  // Même action écrite autrement (fermeture d'un menu, guillemets, type ou numéro de fiche) = une seule ligne
  const norme = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(new RegExp(m.id, 'g'), 'ID')
    .replace(/state\.(missionMenuOpen|ficheMenu)=(false|null);/g, '').replace(/^navVue\('liste'\);/, '').replace(/^render\(\);(?=.)/, '')
    .replace(new RegExp("'(" + ctx.INSTALLATION_TYPES.map(t => t.id).join('|') + ")(:\\d+)?'", 'g'), (_, t, n) => n ? "'T:N'" : "'T'")
    .replace(/, /g, ',').replace(/\d+/g, 'N').trim();
  const voir = (ecran, html) => { for (const x of String(html).matchAll(/ on(?:click|change|input|keydown|toggle)="([^"]*)"/g)) { const k = norme(x[1]); if (k) (ou[k] = ou[k] || new Set()).add(ecran); } };

  m.installations.hottes[0].data._aRevoir = true;
  m.installations.bureaux[0].data = { batiment: 'A' }; // une fiche entamée, non placée sur le plan
  for (const mode of ['batiment', 'type', 'plan']) for (const menu of [false, true]) {
    S.view = 'mission-detail'; S.overviewMode = mode; S.missionMenuOpen = menu; S.navNotes = !menu;
    voir(mode === 'plan' ? 'plan' : 'liste', ctx.renderMissionDetail());
  }
  S.missionMenuOpen = false; S.navNotes = false;
  S.view = 'bilan'; voir('bilan', ctx.renderBilan());
  if (ctx.renderRapport) { S.view = 'rapport'; voir('rapport', ctx.renderRapport()); }
  S.view = 'add-installation-picker'; voir('ajout', ctx.renderAddInstallationPicker());
  S.view = 'installation-form';
  const fiche = () => voir('fiche', ctx.renderInstallationForm());
  ctx.INSTALLATION_TYPES.forEach(t => (m.installations[t.id] || []).slice(0, 2).forEach((inst, i) => {
    S.currentTypeId = t.id; S.currentInstIndex = i;
    for (const vue of ['planche', 'detail']) {
      ctx.localStorage.setItem('aeration_fiche_vue', vue);
      S.pl = null; S.fpg = null; S.outilsFicheOuverts = true; S.ficheMenu = null; fiche();
      S.ficheMenu = t.id + ':' + i; fiche(); S.ficheMenu = null;
      if (ctx.outilFicheOuvrir) ctx.OUTILS_FICHE.forEach(o => { ctx.outilFicheOuvrir(o.k); fiche(); S.outilFiche = S.ncOuvert = S.noteOuverte = null; });
      else { S.ncOuvert = S.noteOuverte = t.id + ':' + i; fiche(); S.ncOuvert = S.noteOuverte = null; }
      if (ctx.plDireOuvrir && vue === 'planche') { ctx.plEtat().dire = true; fiche(); }
    }
  }));
  S.pl = null; ctx.localStorage.removeItem('aeration_fiche_vue');
  return Object.fromEntries(Object.keys(ou).sort().map(k => [k, [...ou[k]]]));
};
