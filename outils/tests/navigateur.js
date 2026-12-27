// Essais dans un vrai navigateur (Edge sans fenêtre) : ce que run.js ne peut pas voir.
//   node outils/tests/navigateur.js     (seul : lancé en même temps que run.js, la page met trop longtemps à répondre)
// Fonctionnement hors ligne, réseau muet, mise à jour, tous les écrans sans erreur, page dans la largeur.
// Rien n'est installé : Edge est piloté par son port de débogage, avec un profil temporaire.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { spawn } = require('child_process');
const APP = path.join(__dirname, '..', '..');
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(f => fs.existsSync(f));
if (!EDGE) { console.log('Edge introuvable : essais non faits'); process.exit(2); }
const S = ms => new Promise(r => setTimeout(r, ms));

// Serveur : ok | muet (accepte, ne répond jamais) ; `version` simule une publication ; `manque` = fichier absent
let mode = 'ok', version = '', manque = '', demandes = 0;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const serveur = http.createServer((q, s) => {
  demandes++;
  if (mode === 'muet') return;
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html';
  const f = path.join(APP, p);
  if (!f.startsWith(APP) || p === manque) { s.writeHead(404); return s.end(); }
  fs.readFile(f, (e, b) => {
    if (e) { s.writeHead(404); return s.end(); }
    if (version && p === '/sw.js') b = Buffer.from(String(b).replace(/CACHE_NAME = 'aeration-v[^']+'/, "CACHE_NAME = 'aeration-v" + version + "'"));
    if (version && p === '/js/a-propos.js') b = Buffer.concat([b, Buffer.from('\nwindow.__VERSION="' + version + '";')]);
    s.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' }); s.end(b); // comme GitHub Pages
  });
});

let echecs = 0;
const verif = (nom, ok, detail) => { if (!ok) echecs++; console.log((ok ? '✓ ' : '✗ ') + nom + (detail !== undefined ? '  (' + detail + ')' : '')); };

(async () => {
  await new Promise(r => serveur.listen(0, '127.0.0.1', r));
  const URL_APP = 'http://127.0.0.1:' + serveur.address().port + '/';
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'aeration-nav-'));
  const edge = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profil, '--no-first-run', '--window-size=400,850', 'about:blank'], { stdio: 'ignore' });
  const garde = setTimeout(() => { console.log('✗ délai de 3 min dépassé'); edge.kill(); process.exit(1); }, 180000);
  let port;
  for (let i = 0; i < 80 && !port; i++) { try { port = fs.readFileSync(path.join(profil, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch (e) { await S(150); } }
  const cible = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(t => t.type === 'page');
  const ws = new WebSocket(cible.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
  let id = 0; const att = {}, erreurs = [];
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (att[d.id]) { att[d.id](d.result || d.error); delete att[d.id]; }
    if (d.method === 'Runtime.exceptionThrown') erreurs.push((d.params.exceptionDetails.exception || {}).description || d.params.exceptionDetails.text);
  };
  const cmd = (method, params = {}) => new Promise(r => { att[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
  const ev = (x, max = 5000) => Promise.race([cmd('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })
    .then(r => r.exceptionDetails ? 'ERREUR ' + ((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text) : r.result ? r.result.value : JSON.stringify(r)), S(max).then(() => '(page figée)')]);
  const attendre = async (x, max) => { const t = Date.now(); while (Date.now() - t < max) { if (await ev(x) === true) return Date.now() - t; await S(80); } return null; };
  const PRETE = "typeof state!=='undefined' && document.readyState==='complete' && document.querySelector('#app').innerText.length>50";
  const ouvrir = async (max, suite = '') => { const t = Date.now(); await Promise.race([cmd('Page.navigate', { url: URL_APP + suite }), S(max)]); return await attendre(PRETE, max) === null ? null : Date.now() - t; };
  const MAX_OUV = 6000;
  try {
    await cmd('Page.enable'); await cmd('Runtime.enable');
    verif('première ouverture', await ouvrir(20000) !== null);
    await ev('window.__marque=1');
    verif('l’appli se copie sur l’appareil', await attendre('!!navigator.serviceWorker.controller', 40000) !== null, await ev('caches.keys().then(k=>k.join(", "))'));
    await S(500); verif('la page n’est pas rechargée pendant la première saisie', await ev('window.__marque') === 1);

    mode = 'muet';
    let ms = await ouvrir(MAX_OUV); verif('réseau muet : l’appli s’ouvre', ms !== null, ms + ' ms');
    ms = await ouvrir(MAX_OUV, 'index.html?raccourci=mission'); verif('réseau muet : raccourci de l’icône', ms !== null, ms + ' ms');
    verif('réseau muet : images du rapport disponibles', await ev("fetch('assets/report/banner-rapport.jpg').then(r=>r.ok)") === true);

    // Publication incomplète : l'ancienne version reste
    mode = 'ok'; version = '98.0'; manque = '/js/photos.js';
    await ouvrir(MAX_OUV);
    await ev("navigator.serviceWorker.getRegistration().then(r=>r.update()).catch(()=>0)", 15000); await S(6000);
    verif('publication incomplète : non installée', await ev("caches.keys().then(k=>k.indexOf('aeration-v98.0')===-1)") === true && await ev('navigator.serviceWorker.getRegistration().then(r=>!r.waiting)') === true);

    // Publication complète : l'ancien code tourne jusqu'à « Actualiser »
    version = '99.0'; manque = '';
    await ouvrir(MAX_OUV); await ev('state._saisiIci=true');
    await ev('navigator.serviceWorker.getRegistration().then(r=>r.update()).catch(()=>0)', 15000);
    verif('nouvelle version : bandeau affiché', await attendre("!!document.getElementById('sw-update-banner')", 30000) !== null);
    verif('nouvelle version : pas exécutée avant l’accord', await ev('window.__VERSION===undefined') === true);
    await ev("document.querySelectorAll('#sw-update-banner button')[1].click()"); await S(500);
    verif('« Actualiser » prend la nouvelle version entière', await attendre("window.__VERSION==='99.0' && (" + PRETE + ')', 10000) !== null);
    // « Plus tard » puis réouverture : prise seule, rien n'étant saisi
    version = '99.1'; await ev('navigator.serviceWorker.getRegistration().then(r=>r.update()).catch(()=>0)', 15000);
    await attendre("!!document.getElementById('sw-update-banner')", 30000); await ev("document.querySelectorAll('#sw-update-banner button')[0].click()");
    await ouvrir(MAX_OUV); verif('après « Plus tard », prise à l’ouverture suivante', await attendre("window.__VERSION==='99.1'", 10000) !== null, await ev('String(window.__VERSION)'));
    await attendre(PRETE, 8000);

    // Tous les écrans et toutes les fiches de la démo
    erreurs.length = 0;
    await ev('loadDemoMission()'); await attendre("state.view==='mission-detail' && state.missions.length>0", 15000);
    await ev("document.getElementById('tour-root') && (document.getElementById('tour-root').innerHTML='')");
    const vues = [...new Set([...fs.readFileSync(path.join(APP, 'js/app.js'), 'utf8').matchAll(/case '([\w-]+)':/g)].map(m => m[1]))];
    const r = await ev(`(async()=>{
      const m=state.missions[0], id=m.id, out=[];
      const voir=async nom=>{ try{ render(); }catch(e){ out.push(nom+' : '+e.message); return; }
        await new Promise(r=>setTimeout(r,15));
        if(document.querySelector('#app').innerText.trim().length<10) out.push(nom+' : écran vide');
        const larg=document.documentElement.clientWidth, w=document.documentElement.scrollWidth; if(w>larg+1) out.push(nom+' : déborde de '+(w-larg)+' px'); };
      let n=0;
      for(const v of ${JSON.stringify(vues)}){ if(v==='installation-form'||v==='type-list'||v==='import-conflict') continue; /* le dernier n'existe que pendant un import */ state.currentMissionId=id; state.view=v; n++; await voir(v); }
      for(const t of INSTALLATION_TYPES) for(let i=0;i<(m.installations[t.id]||[]).length;i++){ state.currentMissionId=id; state.currentTypeId=t.id; state.currentInstIndex=i; state.currentStep=0; state.view='installation-form'; n++; await voir('fiche '+t.id+' '+i); }
      const sans=[...document.querySelectorAll('#app input:not([type=hidden]):not([type=file]), #app select, #app textarea')].filter(c=>!c.getAttribute('aria-label')&&!(c.labels&&c.labels.length)).length;
      return JSON.stringify({n,out,sans}); })()`, 60000);
    let b; try { b = JSON.parse(r); } catch (e) { b = { n: 0, out: [String(r)] }; }
    verif('tous les écrans et fiches de la démo à 400 px', b.n > 40 && !b.out.length, b.n + ' écrans' + (b.out.length ? '\n    ' + b.out.join('\n    ') : ''));
    // Relecture : fiche en lecture sur téléphone, puis poste de relecture sur PC, au clavier
    const T = async (key, code, texte) => { await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: code, text: texte }); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: code }); await S(60); };
    const tel = await ev(`(()=>{ const out=[]; state.view='relecture'; for(const x of relListe(state.missions[0])){ relOuvrir(x.it.type.id,x.it.idx); const e=document.documentElement; if(e.scrollWidth>e.clientWidth+1) out.push(x.cle); } relEtat().ouvert=false; render(); return out.join(', '); })()`);
    verif('relecture sur téléphone : toutes les fiches tiennent en largeur', tel === '', tel);
    await cmd('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await S(300);
    await ev("state.rel=null;state.view='relecture';render();relOuvrir('cta',0)");
    verif('poste PC : tient dans l’écran', await ev('document.documentElement.scrollHeight<=window.innerHeight && document.documentElement.scrollWidth<=window.innerWidth') === true);
    const c0 = await ev('relEtat().cle'); await ev('document.activeElement && document.activeElement.blur()');
    await T('ArrowDown', 40); const c1 = await ev('relEtat().cle'); await T('ArrowUp', 38);
    verif('clavier : ↓ puis ↑ change de fiche et revient', c1 !== c0 && await ev('relEtat().cle') === c0);
    await T('Enter', 13, '\r');
    verif('clavier : Entrée valide et passe à la suivante', await ev("relStatut(state.missions[0].installations.cta[0].data?state.missions[0].installations.cta[0]:{})") === 'ok' && await ev('relEtat().cle') !== c0);
    const c2 = await ev('relEtat().cle'); await T('r', 82, 'r'); await T('x', 88, 'x'); await T('Enter', 13, '\r');
    verif('clavier : Entrée dans la remarque ne valide rien', await ev('relEtat().cle') === c2 && await ev("document.getElementById('rel-commentaire').value.length") >= 1 && await ev('relCourante().statut') !== 'ok');
    // Corriger une case sans quitter l'écran : résultat recalculé, fiche validée redevenue à relire
    await ev("relOuvrir('cta',0);relEditer(gwVisibleStepIndices('cta',state.missions[0].installations.cta[0]).find(i=>WIZARD_STEPS.cta[i].fields.includes('neuf_vitesse')))");
    const d0 = await ev('state.missions[0].installations.cta[0].data.neuf_debit');
    await ev("(()=>{const i=document.querySelector('.rel-edition [data-cle=neuf_vitesse] input');i.focus();i.value='2,1';i.dispatchEvent(new Event('change',{bubbles:true}));})()"); await S(200);
    verif('poste PC : une mesure corrigée recalcule, et la fiche redevient à relire', await ev('state.missions[0].installations.cta[0].data.neuf_debit') !== d0 && await ev('relCourante().statut') === 'modifiee' && await ev("!!document.querySelector('.rel-changements li')") === true && await ev('state.view') === 'relecture');
    await ev("relEtat().onglet='tableau';render()");
    verif('tableau des mesures : une ligne par installation', await ev("document.querySelectorAll('.rel-table tbody tr').length===relListe(state.missions[0]).length") === true);

    // Vue du site, page du rapport à côté de la fiche (js/vue-site.js)
    await ev("relEtat().onglet='site';render()");
    verif('vue du site : une barre par mesure, tient dans l’écran', await ev("document.querySelectorAll('.vs-ligne').length>40 && document.documentElement.scrollHeight<=window.innerHeight && document.documentElement.scrollWidth<=window.innerWidth") === true);
    await ev("relOuvrir('hottes',0);relEtat().page=true;render()");
    verif('page du rapport dans la relecture', await attendre("document.querySelectorAll('#vp-page canvas').length>0", 15000) !== null, await ev("document.querySelectorAll('#vp-page canvas').length+' page(s)'"));
    // Une installation = une page, à la taille d'un petit téléphone : chaque tuile ouvre une barre entière
    await cmd('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 1, mobile: true }); await S(300);
    const pl = await ev(`(()=>{ const out=[], m=state.missions[0]; let n=0, t0=performance.now(), lent=0; window.confirm=()=>true;
      for(const t of INSTALLATION_TYPES) for(let i=0;i<Math.min(2,(m.installations[t.id]||[]).length);i++){ openOverviewInstallation(t.id,i); state.ficheModifiable=protCle(); render();
        for(const f of plCases(t,plInst())){ if(f.type==='photo') continue; const a=performance.now(); plOuvrir(f.key); lent=Math.max(lent,performance.now()-a); n++; const d=document.getElementById('pl-dock'), b=d&&d.getBoundingClientRect(), u=document.querySelector('.pl-tuile.ici');
          if(!d||!u){ out.push(t.id+' '+f.key+' : pas de tuile ou de barre'); continue; }
          if(b.bottom>innerHeight+1||b.top<0||d.scrollWidth>d.clientWidth+1) out.push(t.id+' '+f.key+' : barre hors écran');
          if((f.type==='number'||f.type==='grid')&&d.scrollHeight>d.clientHeight+1&&f.type==='number') out.push(t.id+' '+f.key+' : pavé coupé');
          if(document.documentElement.scrollWidth>innerWidth+1) out.push(t.id+' '+f.key+' : page trop large');
          const r=u.getBoundingClientRect(); if(f.type==='number'&&(r.bottom>b.top+1||r.top<0)) out.push(t.id+' '+f.key+' : tuile cachée'); }
        plReplier(); }
      return JSON.stringify({n,lent:Math.round(lent),out:[...new Set(out)]}); })()`, 60000);
    let mb; try { mb = JSON.parse(pl); } catch (e) { mb = { n: 0, out: [String(pl)] }; }
    verif('une seule page à 360 × 640 : tuile et barre visibles pour chaque case', mb.n > 200 && !mb.out.length, mb.n + ' cases, la plus lente ' + mb.lent + ' ms' + (mb.out.length ? '\n    ' + mb.out.slice(0, 30).join('\n    ') : ''));
    await ev("openOverviewInstallation('extracteur',0);state.ficheModifiable=protCle();plOuvrir('vitesse')");
    await T('5', 53, '5'); await T(',', 188, ','); await T('5', 53, '5');
    verif('une seule page : clavier physique et jauge', await ev("document.querySelector('.pl-gros').innerText.indexOf('5,5')===0 && document.querySelector('.pl-tuile.ici').className.indexOf(' bad')>0 && document.getElementById('pl-val-vitesse').innerText.indexOf('5,5')>=0 && !!document.querySelector('.pl-jauge .pl-aiguille')") === true);
    await T('Enter', 13, '\r');
    verif('une seule page : OK enregistre, on reste sur la page', await ev("String(state.missions[0].installations.extracteur[0].data.vitesse)==='5,5' && !!document.querySelector('.pl-tuiles')") === true);
    // Voix simulée : ce que le micro entend remplit les tuiles, l'écoute se coupe pendant la réponse
    await ev("window.webkitSpeechRecognition=window.SpeechRecognition=function(){window.__rec=this;this.start=()=>{this.on=true};this.abort=()=>{this.on=false;setTimeout(()=>this.onend&&this.onend(),0)}};addInstallation('bureaux');plVoixBasculer()"); await S(200);
    await ev("(()=>{const r=[{0:{transcript:'45 mètres cubes 2 personnes double flux soufflage 60 extraction 55'},isFinal:true,length:1}];window.__rec.onresult({resultIndex:0,results:r});})()"); await S(100);
    verif('voix : la phrase entendue remplit la page', await ev("plVoixActive() && plInst().data.debit_soufflage==='60' && document.querySelectorAll('.pl-tuile.neuf').length>=5") === true, await ev("(document.querySelector('.pl-dit')||{}).innerText"));
    await ev("state.view='home';render()");
    verif('voix : coupée en quittant la mission', await ev('plVoixActive()') === false);
    await ev("state.currentMissionId=state.missions[0].id");
    await ev("state.view='add-installation-picker';render();(()=>{const z=document.getElementById('phr-texte');z.value='Bureau 77, 45 m³, 2 personnes, soufflage 60';z.dispatchEvent(new Event('input',{bubbles:true}));})()"); await S(400);
    verif('phrase : aperçu pendant la frappe', await ev("document.querySelectorAll('.phr-valeurs dd').length>=4 && document.documentElement.scrollWidth<=innerWidth") === true);
    // Navigation (v3.1) : on touche vraiment les boutons, sur un petit téléphone
    const barre = "(()=>{const b=document.querySelector('.nav-barre'),r=b&&b.getBoundingClientRect();return !!b&&Math.abs(r.bottom-innerHeight)<=1&&getComputedStyle(b).position==='fixed'&&[...b.children].length===4&&[...b.children].every(x=>x.getBoundingClientRect().height>=44)&&document.documentElement.scrollWidth<=innerWidth})()";
    const onglet = k => ev("[...document.querySelectorAll('.nav-barre button')].find(b=>b.textContent.includes('" + k + "')).click();new Promise(r=>setTimeout(()=>r(navOnglet()),120))");
    const retour = async () => { await ev('history.back();1'); await S(250); return ev('navOnglet()||state.view'); };
    await ev("window.confirm=()=>true;state.view='home';render();navOuvrirMission(state.missions[0].id)"); await S(150);
    const bons = [await ev(barre)]; const suite = [];
    for (const k of ['Plan', 'Bilan', 'Rapport', 'Liste']) { suite.push(await onglet(k)); bons.push(await ev(barre)); }
    verif('onglets : barre fixe sur les quatre écrans, à 360 px', bons.every(x => x === true) && suite.join() === 'plan,bilan,rapport,liste', suite.join(', '));
    verif('liste : un seul bouton flottant, au-dessus de la barre', await ev("(()=>{const p=document.querySelectorAll('.nav-plus'),r=p[0].getBoundingClientRect(),b=document.querySelector('.nav-barre').getBoundingClientRect();return p.length===1&&r.bottom<=b.top&&r.right<=innerWidth})()") === true);
    verif('liste : la dernière ligne reste accessible sous le bouton', await ev("(()=>{state.overviewExpanded={};window.scrollTo(0,1e6);const g=[...document.querySelectorAll('.overview-group')].pop().getBoundingClientRect(),r=document.querySelector('.nav-plus').getBoundingClientRect();window.scrollTo(0,0);return g.bottom<=r.top+1})()") === true);
    await onglet('Rapport'); await ev("[...document.querySelectorAll('.nav-trois button')][0].click()"); await S(150);
    const secondaire = [await ev('state.view'), await ev("!document.querySelector('.nav-barre')")];
    verif('retour du téléphone : écran secondaire → son onglet → liste → accueil', secondaire.join() === 'relire-textes,true' && [await retour(), await retour(), await retour()].join() === 'rapport,liste,home', secondaire.join());
    await ev('navOuvrirMission(state.missions[0].id)'); await S(150);
    await ev("document.querySelector('.nav-tete [aria-label^=\"Plus\"]').click()"); await S(150);
    const menuOuvert = await ev("!!document.querySelector('.nav-feuille')"); 
    verif('retour du téléphone : ferme d’abord le menu', menuOuvert === true && await retour() === 'liste' && await ev("!document.querySelector('.nav-feuille')") === true);
    await ev("openOverviewInstallation('extracteur',0);state.pl=null;render()"); await S(150);
    verif('fiche : pas d’onglets, en bas l’avis et « Terminé, suivante »', await ev("!document.querySelector('.nav-barre')&&/Avis actuel/.test(document.getElementById('pl-dock').innerText)&&/Terminé, suivante/.test(document.getElementById('pl-dock').innerText)&&document.querySelectorAll('#pl-dock button').length<=2") === true);
    const outils = await ev("(async()=>{const out=[];const P=()=>new Promise(r=>setTimeout(r,40));for(const o of outilsFicheListe('extracteur',plInst())){document.querySelector('.fiche-plus-btn').click();await P();const l=[...document.querySelectorAll('.fiche-menu-item')].find(b=>(b.getAttribute('onclick')||'').includes(\"outilFicheOuvrir('\"+o.k+\"')\"));if(!l){out.push(o.k+' absent');continue}l.click();await P();const f=document.querySelector('.bs-feuille');if(!f||f.innerText.trim().length<8||f.scrollWidth>f.clientWidth+1)out.push(o.k+' : feuille');bsFermerPlus();await P();}return out.join(', ')})()");
    verif('fiche : chaque outil du menu ⋯ s’ouvre', outils === '', outils);
    verif('retour du téléphone : la fiche ramène à la liste', await retour() === 'liste');
    await cmd('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await ev("window.dispatchEvent(new Event('resize'));navAller('rapport')"); await S(300);
    verif('ordinateur : onglets en haut, rien en bas', await ev("document.querySelectorAll('.nav-barre').length===1 && document.querySelector('.nav-barre').getBoundingClientRect().top<300 && getComputedStyle(document.querySelector('.nav-barre')).position==='static'") === true);

    verif('aucune erreur JavaScript', !erreurs.length, erreurs.length ? '\n    ' + [...new Set(erreurs)].slice(0, 8).join('\n    ') : undefined);
  } catch (e) { echecs++; console.log('✗ essai interrompu : ' + (e && e.stack || e)); }
  clearTimeout(garde); edge.kill(); serveur.close();
  console.log(echecs ? '\n' + echecs + ' échec(s)' : '\nNavigateur : tout est bon');
  process.exit(echecs ? 1 : 0);
})();
