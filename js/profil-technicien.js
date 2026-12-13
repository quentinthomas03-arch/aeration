// profil-technicien.js
// Remplace l'annuaire "Liste_Intervenant" introuvable : chaque technicien renseigne
// une fois ses propres infos, stockées en localStorage (propres à son appareil),
// et peut ensuite les réinjecter dans une mission via "Utiliser mon profil".

var PROFIL_TECHNICIEN_KEY = 'aeration_profil_technicien_v1';

var PROFIL_TECHNICIEN_FIELDS = [
  { key: 'nom', label: 'Nom (Auteur du rapport)' },
  { key: 'agence', label: 'Agence de l\u2019auteur' },
  { key: 'adresse', label: 'Adresse de l\u2019agence' },
  { key: 'codePostal', label: 'Code postal' },
  { key: 'ville', label: 'Ville' },
  { key: 'tel', label: 'Tel' },
  { key: 'mail', label: 'Mail' }
];

// Agences Environnement Mesures, reprises de l'appli VLEP (js/rapport.js RAPPORT_AGENCES, texte de la macro
// AutoNew de la trame VLEP) le 2026-12-10 : choisir son agence remplit nom, adresse, code postal et ville.
var AGENCES_SOCOTEC = [
  { id: 'ivry', nom: 'Agence Environnement Ile De France Mesures', adresse: '90-112 Avenue de la liberté', codePostal: '94700', ville: 'Maisons-Alfort' },
  { id: 'seclin', nom: 'Agence Environnement Nord Normandie Mesures', adresse: '4-6, rue des Ormes', codePostal: '59810', ville: 'Lesquin' },
  { id: 'woippy', nom: 'Agence Environnement Grand Est Mesures', adresse: 'Parc des Varimonts, 10, route de Thionville', codePostal: '57140', ville: 'Woippy' },
  { id: 'angers', nom: 'Agence Environnement Loire Bretagne Mesures', adresse: '7, rue Bouché Thomas', codePostal: '49000', ville: 'Angers' },
  { id: 'vitrolles', nom: 'Agence Environnement Méditerranée Mesures', adresse: 'ZAC du Petit Arbois, Avenue Louis Philibert', codePostal: '13290', ville: 'Aix-En-Provence' },
  { id: 'merignac', nom: 'Agence Environnement Sud-Ouest Mesures', adresse: 'Domaine du Millénium, 3, impasse Henri Le Chatelier', codePostal: '33692', ville: 'Mérignac Cedex' },
  { id: 'lyon', nom: 'Agence Environnement Auvergne Rhône-Alpes Mesures', adresse: '3 rue Paul Rieupeyroux', codePostal: '69800', ville: 'Saint Priest' }
];

// Liste des agences ; onchange reçoit l'identifiant choisi. Celle dont le nom est déjà saisi est présélectionnée.
function agenceSelectHtml(nomActuel, onchange) {
  var h = '<select class="input" onchange="' + onchange + '"><option value="">Choisir l’agence (remplit l’adresse)…</option>';
  AGENCES_SOCOTEC.forEach(function (a) { h += '<option value="' + a.id + '"' + (a.nom === nomActuel ? ' selected' : '') + '>' + escapeHtml(a.nom) + '</option>'; });
  return h + '</select>';
}
function agenceParId(id) { return AGENCES_SOCOTEC.filter(function (a) { return a.id === id; })[0] || null; }

function profilChoisirAgence(id) {
  var a = agenceParId(id);
  if (!a) return;
  if (!state._profilTemp) state._profilTemp = getProfilTechnicien() || {};
  state._profilTemp.agence = a.nom; state._profilTemp.adresse = a.adresse;
  state._profilTemp.codePostal = a.codePostal; state._profilTemp.ville = a.ville;
  render();
}

function getProfilTechnicien() {
  try {
    var p = localStorage.getItem(PROFIL_TECHNICIEN_KEY);
    return p ? JSON.parse(p) : null;
  } catch (e) { return null; }
}

function saveProfilTechnicien(p) {
  saveData(PROFIL_TECHNICIEN_KEY, p);
}

function renderProfilTechnicien() {
  if (!state._profilTemp) {
    state._profilTemp = getProfilTechnicien() || {};
  }
  var pf = state._profilTemp;

  var retourMission = state.profilRetour === 'mission-form';
  var h = '<button class="back-btn" onclick="state._profilTemp=null;state.view=state.profilRetour===\'mission-form\'?\'mission-form\':\'home\';state.profilRetour=null;render();">' +
    ICONS.arrowLeft + (retourMission ? ' Infos mission' : ' Accueil') + '</button>';
  h += '<div class="card"><h1>' + ICONS.user + ' Mon profil technicien</h1>' +
    '<p class="subtitle">Enregistré uniquement sur cet appareil, réutilisable via "Utiliser mon profil" à la création d\u2019une mission.</p></div>';

  h += '<div class="card">';
  h += '<div class="field"><label class="label">Mon agence</label>' + agenceSelectHtml(pf.agence || '', 'profilChoisirAgence(this.value);') + '</div>';
  PROFIL_TECHNICIEN_FIELDS.forEach(function (f) {
    h += '<div class="field"><label class="label">' + escapeHtml(f.label) + '</label>';
    h += '<input ' + inputKindAttrs(f.key) + ' class="input" value="' + escapeHtml(pf[f.key] || '') + '" onchange="updateProfilTemp(\'' + f.key + '\',this.value);">';
    h += '</div>';
  });
  h += '</div>';

  // Appareils de mesure (js/terrain-assist.js) : enregistrés immédiatement à chaque modification,
  // indépendamment du bouton "Enregistrer" ci-dessous qui ne concerne que les champs d'identité.
  h += renderAppareilsProfil();
  if (typeof visaProfilHtml === 'function') h += visaProfilHtml(); // visa du technicien (js/finitions.js)
  if (typeof mesVerifsProfilHtml === 'function') h += mesVerifsProfilHtml(); // mes vérifications avant de quitter le site (js/serenite.js)

  h += '<button class="btn btn-primary" onclick="enregistrerProfil();">' + ICONS.check + ' Enregistrer</button>';
  return h;
}

function updateProfilTemp(key, value) {
  if (!state._profilTemp) state._profilTemp = {};
  state._profilTemp[key] = value;
}

function enregistrerProfil() {
  saveProfilTechnicien(state._profilTemp || {});
  state._profilTemp = null;
  // Ouvert depuis « Utiliser mon profil » d'une mission : retour à la mission, profil appliqué
  if (state.profilRetour === 'mission-form' && typeof utiliserMonProfil === 'function' && getCurrentMission()) {
    state.profilRetour = null; state.view = 'mission-form'; utiliserMonProfil(); return;
  }
  state.profilRetour = null;
  state.view = 'home';
  render();
}

console.log('✓ Profil technicien chargé');
