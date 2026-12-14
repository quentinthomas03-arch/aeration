// guides-locaux.js - Guides INRS sur l'appareil, lus sans réseau (accepté le 2026-12-14)
// Le technicien ajoute une fois les PDF des guides (dossier « GUIDES PAR INSTALLATIONS ») ; ils restent dans
// la base IndexedDB de l'appareil (jamais envoyés ailleurs, jamais dans une sauvegarde ni dans le rapport).
// Dans la Base aération, toucher « ED 795 ↗ » ouvre alors le guide de l'appareil, à la page du paragraphe
// cité ; sans guide sur l'appareil, le lien ouvre la page du guide sur inrs.fr comme avant.

var GL_DB = 'aeration_guides_v1';
var GL_INDEX = 'aeration_guides_index_v1';

function gilIndex() {
  try { var x = JSON.parse(localStorage.getItem(GL_INDEX) || '[]'); return Array.isArray(x) ? x : []; } catch (e) { return []; }
}
function gilIndexEcrire(liste) { try { localStorage.setItem(GL_INDEX, JSON.stringify(liste)); } catch (e) {} }
function gilPresent(num) { return gilIndex().some(function (g) { return g.num === String(num); }); }

// Numéro du guide d'après le nom du fichier : « ED 795 Guide pratique… », « ED750 … », « TI-ED-6120.pdf »
function gilNumDuNom(nom) {
  var m = /(?:^|[^A-Za-z])ED[\s_-]*(\d{3,4})(?!\d)/i.exec(String(nom || ''));
  return m ? m[1] : null;
}

function gilDb() {
  return new Promise(function (res, rej) {
    var r = indexedDB.open(GL_DB, 1);
    r.onupgradeneeded = function () { r.result.createObjectStore('pdf', { keyPath: 'num' }); };
    r.onsuccess = function () { res(r.result); };
    r.onerror = function () { rej(r.error); };
  });
}
function gilTx(mode, fn) {
  return gilDb().then(function (db) {
    return new Promise(function (res, rej) {
      var tx = db.transaction('pdf', mode), out;
      out = fn(tx.objectStore('pdf'));
      tx.oncomplete = function () { db.close(); res(out && out.result); };
      tx.onerror = function () { db.close(); rej(tx.error); };
    });
  });
}

// Édition d'un fichier pour départager deux PDF du même guide : l'année écrite dans son nom ou son dossier
// (« ED 6049 (2025) … ») ; un fichier rangé dans un dossier « Ancienne édition » passe toujours après.
function gilEdition(f) {
  var chemin = String((f && (f.webkitRelativePath || f.chemin || f.nom || f.name)) || '');
  var ans = chemin.match(/(?:^|\D)((?:19|20)\d\d)(?!\d)/g);
  var an = ans ? Math.max.apply(null, ans.map(function (x) { return Number(x.replace(/\D/g, '')); })) : 0;
  return (/ancienne?s?\s+[ée]ditions?/i.test(chemin) ? -10000 : 0) + an;
}

// Parmi les fichiers choisis (plusieurs fichiers ou un dossier entier, sous-dossiers compris) : un seul PDF par
// guide, l'édition la plus récente, et jamais une édition plus ancienne que celle déjà sur l'appareil.
function gilChoisir(liste, index) {
  var choisis = {}, ecartes = [], ignores = [];
  liste.forEach(function (f) {
    if (!/\.pdf$/i.test(f.name)) return; // autres fichiers d'un dossier : sans objet
    var num = gilNumDuNom(f.name);
    if (!num) { ignores.push(f.name); return; }
    if (!choisis[num]) { choisis[num] = f; return; }
    if (gilEdition(f) > gilEdition(choisis[num])) { ecartes.push(choisis[num].name); choisis[num] = f; } else ecartes.push(f.name);
  });
  Object.keys(choisis).forEach(function (num) {
    var deja = (index || []).filter(function (g) { return g.num === num; })[0];
    if (deja && gilEdition(deja) > gilEdition(choisis[num])) { ecartes.push(choisis[num].name); delete choisis[num]; }
  });
  return { choisis: choisis, ecartes: ecartes, ignores: ignores };
}

// Ajout des PDF choisis ; un PDF sans numéro d'ED est ignoré et signalé
function gilAjouter(fichiers) {
  var index = gilIndex(), ajoutes = [], tri = gilChoisir(Array.prototype.slice.call(fichiers || []), index);
  var ignores = tri.ignores, nums = Object.keys(tri.choisis);
  return nums.reduce(function (p, num) {
    return p.then(function () {
      var f = tri.choisis[num], chemin = f.webkitRelativePath || f.name;
      return gilTx('readwrite', function (st) { return st.put({ num: num, nom: f.name, fichier: f }); }).then(function () {
        index = index.filter(function (g) { return g.num !== num; });
        index.push({ num: num, nom: f.name, chemin: chemin, taille: f.size, ajoute: new Date().toISOString().slice(0, 10) });
        ajoutes.push('ED ' + num);
      });
    });
  }, Promise.resolve()).then(function () {
    index.sort(function (a, b) { return Number(a.num) - Number(b.num); });
    gilIndexEcrire(index);
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) navigator.storage.persist();
    alert((ajoutes.length ? ajoutes.length + ' guide(s) sur l’appareil : ' + ajoutes.join(', ') + '.' : 'Aucun guide ajouté.') +
      (tri.ecartes.length ? '\n\nÉdition la plus récente gardée ; écarté(s) : ' + gilListeCourte(tri.ecartes) : '') +
      (ignores.length ? '\n\nIgnoré(s), sans numéro « ED » dans le nom : ' + gilListeCourte(ignores) : ''));
    render();
  }).catch(function (e) { alert('Les guides n’ont pas pu être enregistrés sur l’appareil (' + (e && e.message || e) + ').'); });
}

function gilListeCourte(l) { return l.slice(0, 5).join(', ') + (l.length > 5 ? ' et ' + (l.length - 5) + ' autre(s)' : ''); }

// Choisir un dossier : pas sur iPhone / iPad (le sélecteur n'y propose que des fichiers)
function gilDossierPossible() {
  try {
    if (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return false;
    return 'webkitdirectory' in document.createElement('input');
  } catch (e) { return false; }
}

function gilRetirer() {
  if (!confirm('Retirer les guides de cet appareil ? Les liens ouvriront de nouveau inrs.fr (réseau nécessaire).')) return;
  gilIndexEcrire([]);
  try { indexedDB.deleteDatabase(GL_DB); } catch (e) {}
  render();
}

// Ligne de la Base aération : combien de guides sont sur l'appareil, ajouter, retirer
function gilCarteHtml() {
  var n = gilIndex().length;
  return '<div class="gl-ligne"><span>' + (n ? n + ' guide(s) sur cet appareil : ils s’ouvrent sans réseau, à la page citée.' : 'Guides INRS sans réseau : ajoutez leurs PDF une fois.') + '</span><div class="gl-boutons">' +
    '<label class="btn btn-gray btn-small gl-ajouter">Ajouter des PDF<input type="file" accept=".pdf,application/pdf" multiple hidden onchange="gilAjouter(this.files);this.value=\'\';"></label>' +
    (gilDossierPossible() ? '<label class="btn btn-gray btn-small gl-ajouter" title="Le dossier GUIDES PAR INSTALLATIONS, sous-dossiers compris">Dossier entier<input type="file" webkitdirectory multiple hidden onchange="gilAjouter(this.files);this.value=\'\';"></label>' : '') +
    (n ? '<button type="button" class="btn btn-gray btn-small" onclick="gilRetirer();">Retirer</button>' : '') + '</div></div>';
}

// ——— Page du paragraphe cité ———
// Ce que l'on cherche dans le guide d'après la source : « § 4.2.1 », « ch. 4 », « tableau III », « encadré 7 »,
// « annexe I », « figure 18 », « partie « Compensation d’air » ».
function gilCible(ref) {
  var s = String(ref || ''), m, p = /\(([^)]+)\)/.exec(s);
  if ((m = /§\s*(\d+(?:\.\d+)*)/.exec(s)) || (m = /\bch(?:ap)?\.\s*(\d+)/i.exec(s))) {
    // Un chapitre entier (« ch. 4 (box de préparation) ») : le seul chiffre est trop vague, on cherche son intitulé
    var g = /«\s*([^»]+?)\s*»/.exec(s);
    if (m[1].indexOf('.') < 0 && (p || g)) return { mot: (g || p)[1], titre: m[1] }; // l'intitulé, sinon le numéro
    return { titre: m[1] };
  }
  if ((m = /\b(tableau|encadré|annexe|figure)\s+([IVXL]+|\d+)\b/i.exec(s))) return { mot: m[1] + ' ' + m[2] };
  if ((m = /«\s*([^»]+?)\s*»/.exec(s))) return { mot: m[1] };
  return null;
}

function gilNorm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, '\''); }

// textes : le texte de chaque page (index 0 = page 1). Renvoie le numéro de page, ou 1.
// Les pages de sommaire (lignes de points) sont écartées ; un titre en début de ligne passe avant une mention.
function gilPageDuTexte(textes, cible) {
  if (!cible) return 1;
  var pages = textes.map(function (t, i) { return { n: i + 1, t: gilNorm(t) }; }).filter(function (p) {
    // Sommaire : lignes de points, ou au moins quatre titres numérotés suivis d'un numéro de page
    return (p.t.match(/\.{4,}|(?:\. ){4,}/g) || []).length < 3 && (p.t.match(/\d+(?:\.\d+)*\.?\s+[a-z][^\n]{2,90}?\s\d{1,3}\s*(?:\n|$)/g) || []).length < 4;
  });
  var motifs = [];
  if (cible.mot) {
    var w = gilNorm(cible.mot).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
    motifs.push(new RegExp('(^|\\n)\\s*' + w + '(?![a-z0-9])'), new RegExp(w + '(?![a-z0-9])'));
  }
  if (cible.titre) {
    var n = cible.titre.replace(/\./g, '\\.');
    // Un seul chiffre (« § 6 ») : seulement un vrai titre, « 6. Réception » en début de ligne
    motifs = motifs.concat(cible.titre.indexOf('.') < 0 ? [new RegExp('(^|\\n)\\s*' + n + '\\.\\s+[a-z]')]
      : [new RegExp('(^|\\n)\\s*' + n + '\\.?\\s+[a-z]'), new RegExp('(^|\\s)' + n + '\\.?\\s+[a-z]')]);
  }
  for (var k = 0; k < motifs.length; k++) {
    for (var i = 0; i < pages.length; i++) if (motifs[k].test(pages[i].t)) return pages[i].n;
  }
  return 1;
}

// ——— Visionneuse ———
var gilVue = null; // { pdf, num, page, zoom, textesP, motCherche }

function gilLien(ev, num, ref) {
  if (!gilPresent(num)) return true; // pas sur l'appareil : inrs.fr
  if (ev && ev.preventDefault) ev.preventDefault();
  gilOuvrir(num, ref);
  return false;
}

function gilOuvrir(num, ref) {
  gilFermer();
  var el = document.createElement('div');
  el.id = 'gl-ecran'; el.className = 'gl-ecran';
  el.innerHTML = '<div class="gl-barre"><button type="button" class="gl-btn" onclick="gilAller(-1);" aria-label="Page précédente">‹</button>' +
    '<span class="gl-titre" id="gl-titre">ED ' + escapeHtml(num) + ' · ouverture…</span>' +
    '<button type="button" class="gl-btn" onclick="gilAller(1);" aria-label="Page suivante">›</button>' +
    '<button type="button" class="gl-btn" onclick="gilChercherOuvrir();" aria-label="Chercher dans le guide">🔍</button>' +
    '<button type="button" class="gl-btn" onclick="gilZoom();" aria-label="Agrandir">⤢</button>' +
    '<button type="button" class="gl-btn" onclick="gilFermer();" aria-label="Fermer">×</button></div>' +
    '<div class="gl-cherche" id="gl-cherche" hidden><input type="search" id="gl-mot" class="input" placeholder="Mot à chercher (dépression, 0,4 m/s…)" onkeydown="if(event.key===\'Enter\')gilChercherSuivant();">' +
    '<button type="button" class="btn btn-gray btn-small" onclick="gilChercherSuivant();">Suivant</button><span id="gl-trouve"></span></div>' +
    '<div class="gl-page" id="gl-page"></div>';
  document.body.appendChild(el);
  gilTx('readonly', function (st) { return st.get(String(num)); }).then(function (rec) {
    if (!rec || !rec.fichier) throw new Error('guide absent de l’appareil');
    return ensureLib('pdfjs').then(function () {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'js/pdf.worker.min.js';
      return rec.fichier.arrayBuffer();
    });
  }).then(function (buf) {
    // isEvalSupported: false, comme pour tout PDF venu de l'extérieur
    return pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
  }).then(function (pdf) {
    gilVue = { pdf: pdf, num: String(num), page: 1, zoom: 1 };
    var cible = gilCible(ref);
    if (!cible) return 1;
    return gilTextes().then(function (textes) { return gilPageDuTexte(textes, cible); });
  }).then(function (page) {
    if (!gilVue) return;
    gilVue.page = page;
    gilAfficher();
  }).catch(function (e) {
    var t = document.getElementById('gl-titre');
    if (t) t.textContent = 'ED ' + num + ' : ' + (e && e.message || e);
  });
}

// Texte de chaque page, lu une seule fois par ouverture (paragraphe cité, recherche d'un mot)
function gilTextes() {
  var v = gilVue;
  if (!v) return Promise.resolve([]);
  if (v.textesP) return v.textesP;
  var textes = [], suite = Promise.resolve(), pdf = v.pdf;
  for (var i = 1; i <= pdf.numPages; i++) (function (p) {
    suite = suite.then(function () { return pdf.getPage(p); }).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
      textes.push(tc.items.map(function (it) { return it.str + (it.hasEOL ? '\n' : ' '); }).join(''));
    });
  })(i);
  v.textesP = suite.then(function () { return textes; });
  return v.textesP;
}

// Pages (numéros) dont le texte contient le mot, sans tenir compte des accents, majuscules ni coupures de ligne
function gilPagesAvec(textes, mot) {
  var m = gilNorm(mot).replace(/\s+/g, ' ').trim(), pages = [];
  if (m.length < 2) return pages;
  textes.forEach(function (t, k) { if (gilNorm(t).replace(/-\s*\n\s*/g, '').replace(/\s+/g, ' ').indexOf(m) >= 0) pages.push(k + 1); });
  return pages;
}

function gilChercherOuvrir() {
  var r = document.getElementById('gl-cherche');
  if (!r) return;
  r.hidden = !r.hidden;
  if (!r.hidden) { var i = document.getElementById('gl-mot'); if (i) { i.focus(); i.select(); } }
}

// Va à la page suivante qui contient le mot (en boucle) ; « 2 / 5 » = deuxième des cinq pages trouvées
function gilChercherSuivant() {
  var v = gilVue, champ = document.getElementById('gl-mot'), out = document.getElementById('gl-trouve');
  if (!v || !champ || !out) return;
  var mot = champ.value;
  out.textContent = '…';
  gilTextes().then(function (textes) {
    if (gilVue !== v) return;
    var pages = gilPagesAvec(textes, mot);
    if (!pages.length) { out.textContent = String(mot).trim().length < 2 ? '' : 'Rien trouvé'; return; }
    var meme = gilNorm(mot).trim() === v.motCherche;
    var p = pages.filter(function (x) { return meme ? x > v.page : x >= v.page; })[0] || pages[0];
    v.motCherche = gilNorm(mot).trim();
    v.page = p;
    out.textContent = (pages.indexOf(p) + 1) + ' / ' + pages.length;
    gilAfficher();
  });
}

function gilAfficher() {
  var v = gilVue, zone = document.getElementById('gl-page');
  if (!v || !zone) return;
  v.pdf.getPage(v.page).then(function (pg) {
    var base = pg.getViewport({ scale: 1 }), largeur = Math.max(280, zone.clientWidth - 8) * v.zoom;
    var dpr = window.devicePixelRatio || 1, vp = pg.getViewport({ scale: largeur / base.width * dpr });
    var c = document.createElement('canvas');
    c.width = vp.width; c.height = vp.height; c.style.width = (vp.width / dpr) + 'px';
    return pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () {
      zone.innerHTML = ''; zone.appendChild(c); zone.scrollTop = 0;
      var t = document.getElementById('gl-titre');
      if (t) t.textContent = 'ED ' + v.num + ' · p. ' + v.page + '/' + v.pdf.numPages;
    });
  });
}

function gilAller(d) {
  if (!gilVue) return;
  var p = gilVue.page + d;
  if (p < 1 || p > gilVue.pdf.numPages) return;
  gilVue.page = p; gilAfficher();
}
function gilZoom() { if (!gilVue) return; gilVue.zoom = gilVue.zoom === 1 ? 2 : 1; gilAfficher(); }
function gilFermer() {
  var el = document.getElementById('gl-ecran');
  if (el) el.remove();
  if (gilVue && gilVue.pdf && gilVue.pdf.destroy) gilVue.pdf.destroy();
  gilVue = null;
}

console.log('✓ Guides sur l’appareil chargés');
