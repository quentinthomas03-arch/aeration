// Génère assets/cp-communes.json : code postal → communes, pour remplir la ville à la saisie du code postal.
// Source : geo.api.gouv.fr (Etalab), qui diffuse les codes postaux de la base officielle La Poste.
//   1. Télécharger : https://geo.api.gouv.fr/communes?fields=nom,codesPostaux,code&format=json
//   2. node outils/cp-communes/generer.js <chemin du communes.json téléchargé>
// Sortie : { "67000": ["Strasbourg"], "68500": ["Guebwiller", "Bergholtz", ...], ... } (noms triés).
var fs = require('fs'), path = require('path');
var src = process.argv[2];
if (!src) { console.error('usage : node generer.js communes.json'); process.exit(1); }
var communes = JSON.parse(fs.readFileSync(src, 'utf8'));
if (!Array.isArray(communes) || communes.length < 30000) throw new Error('liste de communes inattendue (' + (communes && communes.length) + ')');
var table = {};
communes.forEach(function (c) {
  if (typeof c.nom !== 'string' || !Array.isArray(c.codesPostaux)) return;
  var nom = c.nom.replace(/[<>"\\]/g, '').trim();
  if (!nom) return;
  c.codesPostaux.forEach(function (cp) {
    if (!/^\d{5}$/.test(cp)) return;
    (table[cp] = table[cp] || []);
    if (table[cp].indexOf(nom) === -1) table[cp].push(nom);
  });
});
var cps = Object.keys(table).sort(), sortie = {};
cps.forEach(function (cp) { sortie[cp] = table[cp].sort(function (a, b) { return a.localeCompare(b, 'fr'); }); });
var dest = path.join(__dirname, '..', '..', 'assets', 'cp-communes.json');
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, JSON.stringify(sortie));
console.log(cps.length + ' codes postaux, ' + communes.length + ' communes → ' + dest + ' (' + Math.round(fs.statSync(dest).size / 1024) + ' Ko)');
