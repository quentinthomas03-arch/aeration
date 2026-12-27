// contexte-visite.js - Une fiche neuve reprend où est le technicien (v2.76)
//
// Demande de la direction (2026-12-24) : minimiser la saisie sur site. En passant d'une hotte à une sorbonne
// du même local, le bâtiment, le niveau et la date étaient redemandés à chaque fiche. Ils viennent maintenant
// de la dernière fiche saisie, si elle l'a été dans les 3 dernières heures. Seulement ces trois cases : jamais
// une mesure, une référence d'équipement ni un avis. La fiche le dit en tête, et un toucher efface la reprise.
//
// inst.data._contexte = valeurs reprises. Tant que rien d'autre n'est saisi, la fiche reste « à faire »
// (hasRealInstallationData, js/site-overview.js).

var CTX_DUREE_MS = 3 * 3600 * 1000;

function contexteChampDate(type) { return type.fields.find(function (f) { return isVisitDateField(f); }); }

// Dernière fiche saisie : { nom, batiment, niveau, date }, null si la dernière saisie est trop ancienne
function contexteVisite(m, maintenant) {
  var limite = (maintenant || Date.now()) - CTX_DUREE_MS, liste = [];
  INSTALLATION_TYPES.forEach(function (t) {
    ((m && m.installations && m.installations[t.id]) || []).forEach(function (inst, i) {
      if (inst.data && inst.data._mod > limite && !inst.data._nonControle && hasRealInstallationData(inst.data)) liste.push({ type: t, idx: i, inst: inst });
    });
  });
  liste.sort(function (a, b) { return b.inst.data._mod - a.inst.data._mod; });
  var plein = function (v) { return v && !/^\s*[\/-]?\s*$/.test(String(v)); };
  var lieu = liste.find(function (x) { return plein(x.inst.data.batiment); });
  var d = liste.map(function (x) { var f = contexteChampDate(x.type); return f && x.inst.data[f.key]; }).find(plein);
  if (d !== todayFr()) d = ''; // une ancienne mission rouverte au bureau : sa date ne se recopie pas
  if (!lieu && !d) return null;
  return { nom: lieu ? overviewRowTitle(lieu) : '', batiment: lieu ? lieu.inst.data.batiment : '', niveau: lieu && plein(lieu.inst.data.niveau) ? lieu.inst.data.niveau : '', date: d || '' };
}

// Remplit les cases encore vides de la fiche neuve. Bâtiment déjà choisi et différent : la date seulement.
function contexteAppliquer(m, type, data) {
  var c = contexteVisite(m), pris = {};
  if (!c) return;
  var mettre = function (cle, v) {
    if (v && !data[cle] && type.fields.some(function (f) { return f.key === cle; })) { data[cle] = v; pris[cle] = v; }
  };
  var memeLieu = !data.batiment || data.batiment === c.batiment;
  if (memeLieu) { mettre('batiment', c.batiment); mettre('niveau', c.niveau); }
  var fd = contexteChampDate(type);
  if (fd) mettre(fd.key, c.date);
  if (Object.keys(pris).length) data._contexte = Object.assign({ _nom: memeLieu ? c.nom : '' }, pris);
}

// La case porte encore la valeur reprise, sans avoir été saisie
function contexteRepris(data, k) {
  return !!(data && data._contexte && k.charAt(0) !== '_' && data._contexte[k] !== undefined && data._contexte[k] === data[k]);
}

// En tête d'une fiche où rien d'autre n'est saisi
function contexteBandeauHtml(typeId, inst) {
  var d = inst && inst.data, c = d && d._contexte;
  if (!c || hasRealInstallationData(d)) return '';
  var v = Object.keys(c).filter(function (k) { return contexteRepris(d, k); }).map(function (k) { return String(d[k]); });
  if (!v.length) return '';
  return '<div class="ctx-bandeau"><span>Repris' + (c._nom ? ' de « ' + escapeHtml(c._nom) + ' »' : '') + ' : <b>' + escapeHtml(v.join(' · ')) + '</b></span>' +
    '<button type="button" class="fpg-lien" onclick="contexteEffacer(\'' + typeId + '\');">Effacer</button></div>';
}

function contexteEffacer(typeId) {
  var m = getCurrentMission(), inst = m && (m.installations[typeId] || [])[state.currentInstIndex];
  if (!inst || !inst.data._contexte) return;
  Object.keys(inst.data._contexte).forEach(function (k) { if (contexteRepris(inst.data, k)) delete inst.data[k]; });
  delete inst.data._contexte;
  persistMissions();
  render();
}

console.log('✓ Contexte de visite chargé');
