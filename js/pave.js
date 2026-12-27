// pave.js - Pavé numérique de l'appli (v2.56, idée retenue par Quentin le 2026-12-13)
//
// Le clavier de la tablette cache la moitié de la fiche, et selon l'appareil n'a ni la virgule ni le « / ».
// Sur un écran tactile, les cases chiffrées ouvrent à la place un pavé en bas de l'écran : grosses
// touches, virgule, « / », « − », « Suivant » (case suivante, comme la touche Entrée) et « OK ». La case
// et l'avis restent visibles au-dessus. Réglage sur l'accueil : « Pavé de l'appli » ou « Clavier de
// l'appareil » (gardé sur l'appareil). Un clavier physique continue de marcher.

var PAVE_KEY = 'aeration_pave_v1';
var _paveCible = null, _paveEl = null;

function paveTactile() {
  try { return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); } catch (e) { return false; }
}

function getPavePref() {
  try { var v = localStorage.getItem(PAVE_KEY); return v === 'on' || v === 'off' ? v : 'auto'; } catch (e) { return 'auto'; }
}

function paveActif() {
  var p = getPavePref();
  return p === 'on' || (p === 'auto' && paveTactile());
}

function paveLabel() { return paveActif() ? 'Pavé de l’appli' : 'Clavier de l’appareil'; }

function cyclePave() {
  try { localStorage.setItem(PAVE_KEY, paveActif() ? 'off' : 'on'); } catch (e) {}
  render();
}

var PAVE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h8"/></svg>';

// Cases concernées : les cases chiffrées de la fiche, de la grille et du tableau (pas les dates)
function paveCases() {
  return document.querySelectorAll('#app input[inputmode="decimal"], #app input[data-pave]');
}

// Après chaque rendu (js/app.js) : le clavier de l'appareil ne s'ouvre plus sur ces cases
function paveApresRendu() {
  if (typeof document === 'undefined') return;
  var actif = paveActif();
  Array.prototype.forEach.call(paveCases(), function (el) {
    if (actif) { el.setAttribute('data-pave', '1'); el.setAttribute('inputmode', 'none'); }
    else if (el.getAttribute('data-pave')) { el.removeAttribute('data-pave'); el.setAttribute('inputmode', 'decimal'); }
  });
  if (_paveCible && !document.body.contains(_paveCible)) paveFermer();
}

var PAVE_TOUCHES = [['7', '8', '9', '⌫'], ['4', '5', '6', ','], ['1', '2', '3', '/'], ['−', '0', 'OK', 'Suivant ›']];

function paveCreer() {
  if (_paveEl) return _paveEl;
  var el = document.createElement('div');
  el.id = 'pave';
  el.className = 'pave';
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', 'Pavé numérique');
  el.innerHTML = PAVE_TOUCHES.map(function (l) {
    return l.map(function (k) {
      var cls = k === 'Suivant ›' ? ' pave-suivant' : k === 'OK' ? ' pave-ok' : /[⌫,\/−]/.test(k) ? ' pave-signe' : '';
      return '<button type="button" class="pave-touche' + cls + '" data-k="' + k + '">' + k + '</button>';
    }).join('');
  }).join('');
  // La case garde le focus : les touches ne le prennent jamais
  el.addEventListener('pointerdown', function (ev) { ev.preventDefault(); });
  el.addEventListener('mousedown', function (ev) { ev.preventDefault(); });
  el.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('.pave-touche') : null;
    if (b) paveTouche(b.getAttribute('data-k'));
  });
  document.body.appendChild(el);
  _paveEl = el;
  return el;
}

function paveOuvrir(el) {
  _paveCible = el;
  el._paveAvant = el.value; // valeur à l'arrivée : enregistrée en quittant la case si elle a changé
  paveCreer().classList.add('ouvert');
  document.body.classList.add('pave-ouvert');
  // La case et la ligne dessous (débit calculé, objectif) restent au-dessus du pavé
  setTimeout(function () {
    if (_paveCible !== el || !_paveEl) return;
    var r = el.getBoundingClientRect(), haut = _paveEl.getBoundingClientRect().top;
    if (r.bottom > haut - 110) window.scrollBy(0, r.bottom - haut + 130);
  }, 30);
}

function paveFermer() {
  _paveCible = null;
  if (_paveEl) _paveEl.classList.remove('ouvert');
  if (document.body) document.body.classList.remove('pave-ouvert');
}

function paveTouche(k) {
  var el = _paveCible;
  if (!el || !document.body.contains(el)) { paveFermer(); return; }
  if (k === 'OK') { el.blur(); paveFermer(); return; }
  if (k === 'Suivant ›') {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    // Plus de case chiffrée en vue : on referme
    setTimeout(function () { var a = document.activeElement; if (!a || !a.getAttribute || !a.getAttribute('data-pave')) paveFermer(); }, 60);
    return;
  }
  var v = el.value, d = el.selectionStart, f = el.selectionEnd;
  if (d === null || d === undefined) { d = v.length; f = v.length; }
  if (k === '⌫') {
    if (d === f && d > 0) d--;
    el.value = v.slice(0, d) + v.slice(f);
  } else {
    var c = k === '−' ? '-' : k;
    el.value = v.slice(0, d) + c + v.slice(f);
    d += c.length;
  }
  try { el.setSelectionRange(d, d); } catch (e) {}
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('focusin', function (ev) {
    var t = ev.target;
    if (t && t.getAttribute && t.getAttribute('data-pave') && paveActif()) paveOuvrir(t);
    else if (_paveCible && t !== _paveCible) paveFermer();
  });
  // Une valeur posée par le pavé ne déclenche pas « change » toute seule : on le fait en quittant la case,
  // comme le navigateur pour une saisie au clavier (le « change » natif, lui, remet le repère à jour)
  document.addEventListener('change', function (ev) { if (ev.target && ev.target._paveAvant !== undefined) ev.target._paveAvant = ev.target.value; }, true);
  document.addEventListener('focusout', function (ev) {
    var t = ev.target;
    if (t && t._paveAvant !== undefined && t.value !== t._paveAvant) { t._paveAvant = t.value; t.dispatchEvent(new Event('change', { bubbles: true })); }
    if (ev.target !== _paveCible) return;
    setTimeout(function () { var a = document.activeElement; if (!a || !a.getAttribute || !a.getAttribute('data-pave')) paveFermer(); }, 80);
  });
}

console.log('✓ Pavé numérique chargé');
