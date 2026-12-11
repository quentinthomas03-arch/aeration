// cp-ville.js - Ville déduite du code postal (fiche mission, profil technicien)
//
// Table assets/cp-communes.json (outils/cp-communes/generer.js, source geo.api.gouv.fr = codes postaux de la
// base officielle La Poste) : chargée au premier code postal tapé, gardée hors ligne par le service worker.
// Au 5e chiffre : une seule commune → la ville se remplit ; plusieurs → boutons (jusqu'à 12) et suggestions
// dans le champ Ville. Une ville déjà saisie qui correspond au code postal n'est jamais remplacée.
// Repose sur l'ordre des champs : « Ville » suit « Code postal » (missions.js, profil-technicien.js).

var CP_COMMUNES = null, CP_COMMUNES_PROMESSE = null, CP_BOUTONS_MAX = 12;

function cpCommunesCharger() {
  if (CP_COMMUNES) return Promise.resolve(CP_COMMUNES);
  if (!CP_COMMUNES_PROMESSE) {
    CP_COMMUNES_PROMESSE = fetch('./assets/cp-communes.json')
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (t) { CP_COMMUNES = t; return t; })
      .catch(function (e) { CP_COMMUNES_PROMESSE = null; throw e; });
  }
  return CP_COMMUNES_PROMESSE;
}

function cpNormaliser(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/gi, '').toLowerCase();
}

// Ce qu'il faut faire de la ville pour ce code postal : { ville } à écrire, { choix } à proposer, ou null
function cpVillePour(table, cp, villeActuelle) {
  var l = table && /^\d{5}$/.test(cp) ? table[cp] : null;
  if (!l || !l.length) return null;
  var n = cpNormaliser(villeActuelle);
  if (n && l.some(function (v) { return cpNormaliser(v) === n; })) return null; // déjà juste
  if (l.length === 1) return { ville: l[0] };
  return { choix: l };
}

// Champ Ville qui suit le champ code postal
function cpChampVille(cpInput) {
  var f = cpInput.closest('.field'), s = f && f.nextElementSibling;
  var lab = s && s.querySelector('.label'), inp = s && s.querySelector('input');
  return lab && inp && /^Ville/.test(lab.textContent.trim()) ? inp : null;
}

function cpEcrireVille(inp, v) {
  inp.value = v;
  inp.dispatchEvent(new Event('change')); // enregistre via l'onchange du champ (mission ou profil)
  var c = inp.parentNode.querySelector('.cp-choix');
  if (c) c.remove();
}

// oninput du champ code postal (posé par inputKindAttrs, js/ergonomie.js)
function cpVilleSaisie(cpInput) {
  var cp = cpInput.value.trim(), inp = cpChampVille(cpInput);
  if (!inp) return;
  var vieux = inp.parentNode.querySelector('.cp-choix');
  if (vieux) vieux.remove();
  inp.removeAttribute('list');
  if (!/^\d{5}$/.test(cp)) return;
  cpCommunesCharger().then(function (t) {
    if (cpInput.value.trim() !== cp) return; // le code a changé pendant le chargement
    var r = cpVillePour(t, cp, inp.value);
    if (!r) return;
    if (r.ville) { cpEcrireVille(inp, r.ville); return; }
    // Plusieurs communes : suggestions dans le champ, et boutons s'il y en a peu
    var id = 'cp-liste-' + cp;
    if (!document.getElementById(id)) {
      var dl = document.createElement('datalist'); dl.id = id;
      r.choix.forEach(function (v) { var o = document.createElement('option'); o.value = v; dl.appendChild(o); });
      document.body.appendChild(dl);
    }
    inp.setAttribute('list', id);
    var d = document.createElement('div'); d.className = 'cp-choix';
    if (r.choix.length <= CP_BOUTONS_MAX) {
      r.choix.forEach(function (v) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-gray btn-small'; b.textContent = v;
        b.onclick = function () { cpEcrireVille(inp, v); };
        d.appendChild(b);
      });
    } else {
      d.innerHTML = '<span class="cp-choix-note">' + r.choix.length + ' communes pour ce code postal : commencez à taper la ville.</span>';
    }
    inp.parentNode.appendChild(d);
  }).catch(function () { /* table indisponible : la ville se saisit à la main */ });
}

console.log('✓ Ville par code postal chargé');
