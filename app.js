/* Ma Cave — application de gestion de cave à vins.
   Données : IndexedDB sur l'appareil + fichier ma-cave-donnees.json dans Google Drive.
   Aucun serveur, aucun compte tiers : tout appartient à l'utilisateur. */
'use strict';
{
const Y = new Date().getFullYear();
const TYPES = [['blanc','Blanc','#e2c046',0],['doux','Blanc doux','#d18f22',0],['rose','Rosé','#e88ca3',0],['rouge','Rouge','#7a1f3d',0],['eff_blanc','Effervescent blanc','#cbb24a',1],['eff_rose','Effervescent rosé','#d6688a',1],['eff_rouge','Effervescent rouge','#5a1530',1],['mute','Porto / vin muté','#4a1424',0]];
const TY = Object.fromEntries(TYPES.map(t=>[t[0],t]));
const FORMATS = ['37,5 cl','50 cl','75 cl','Magnum 150 cl','Jéroboam 300 cl','Autre'];
const GUIDE = {'':'—',cite:'Cité','1':'★','2':'★★','3':'★★★'};
const OCC = [['quotidien','Au quotidien'],['budget','Petit budget'],['aperitif','Apéritif'],['amis','Dîner entre amis'],['fete','Fête, Noël, réveillon'],['barbecue','Barbecue, été'],['exception','Grande occasion'],['cadeau','À offrir']];
const APP = window.APPELLATIONS || {};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : ''; };
const now = () => new Date().toISOString();
const today = () => now().slice(0, 10);
const after = p => { const n=now(); return n>String(p||'') ? n : new Date(Date.parse(p)+1).toISOString(); };
const euro = n => n ? Math.round(n).toLocaleString('fr-FR') + ' €' : '';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
function toast(t){ const e=$('#toast'); e.textContent=t; e.classList.add('on'); clearTimeout(e._t); e._t=setTimeout(()=>e.classList.remove('on'),2600); }

/* ================= Stockage local (IndexedDB) ================= */
const idb = {
  db: null,
  open(){ return new Promise((ok,ko)=>{ const r=indexedDB.open('ma-cave',1); r.onupgradeneeded=()=>r.result.createObjectStore('kv'); r.onsuccess=()=>{this.db=r.result;ok()}; r.onerror=()=>ko(r.error); }); },
  get(k){ return new Promise((ok,ko)=>{ const t=this.db.transaction('kv').objectStore('kv').get(k); t.onsuccess=()=>ok(t.result); t.onerror=()=>ko(t.error); }); },
  set(k,v){ return new Promise((ok,ko)=>{ const tx=this.db.transaction('kv','readwrite'); tx.objectStore('kv').put(v,k); tx.oncomplete=()=>ok(); tx.onerror=()=>ko(tx.error); }); }
};
const DEF_R = {budget:15, exception:30, caves:['Cave principale'], theo:{prenom:'Théo',annee:2016}, majLe:''};
const CG='Grande cave', CP='Petite cave';
function normCaves(){ let ch=false; if(!R().caves3){ R().caves=[CG,CP,...R().caves.filter(c=>c!=='Cave principale'&&c!==CG&&c!==CP)]; R().caves3=1; if(R().majLe) R().majLe=now(); ch=true; }
  for(const v of S.vins){ if(v.supprime) continue; if(!v.cave||v.cave==='Cave principale'){ v.cave=(v.type==='rouge'||v.type==='mute')?CG:CP; v.majLe=now(); ch=true; } } return ch; }
const PT_RX=/portugal|douro|duriense|d[ãa]o\b|alentejo|vinho verde|bairrada|lisboa|set[uú]bal|madeira|porto\b/i;
function pays(v){ const r=String(v.region||''), i=r.lastIndexOf(','); if(i>=0) return r.slice(i+1).trim(); if(PT_RX.test(r+' '+(v.appellation||''))) return 'Portugal'; if(/france/i.test(r)||APP[v.appellation]) return 'France'; return r.trim()?r.trim():'France'; }
const isPT=v=>/portugal/i.test(pays(v))||PT_RX.test((v.region||'')+' '+(v.appellation||''));
const isEtr=v=>!isPT(v)&&!/^france$/i.test(pays(v));
const isFR=v=>!isPT(v)&&!isEtr(v);
const theoR=()=>R().theo||DEF_R.theo;
const theoDef=v=>+v.millesime===+theoR().annee;
const inJulie=v=>v.julie===true;
const inGarde=v=>v.garder===true;
const inTheo=v=>!inJulie(v)&&(v.theo===true||(v.theo!==false&&theoDef(v)));
function theoProchain(){ const t=theoR(), md=(t.anniv||'10-23').split('-'), d=new Date(), y=d.getFullYear(), pass=(d.getMonth()+1)*100+d.getDate() > (+md[0])*100+(+md[1]); return (pass?y+1:y)-(+t.annee); }
function theoPrevus(v){ const t=theoR(), A=Array.isArray(v.theoBuvable)?v.theoBuvable.map(Number).filter(a=>a>=theoProchain()):[]; return A.sort((a,b)=>a-b).map(a=>[a,+t.annee+a]); }
function theoAge(v){ const t=theoR(), ju=+v.jusqua||9999, de=+v.de||0, ap=+v.apogee||0;
  const Pv=theoPrevus(v); if(Pv.length) return Pv[0];
  const a0=theoProchain(), C=[]; for(let a=a0;a<=40;a++){ const y=+t.annee+a; if(y<=ju) C.push([a,y]); } if(!C.length) return null;
  const W=C.filter(([a,y])=>y>=de), L=W.length?W:C;
  return ap?L.reduce((b,x)=>Math.abs(x[1]-ap)<Math.abs(b[1]-ap)?x:b):L[0]; }
function theoTxt(v){ if(!inTheo(v)) return ''; const p=theoR().prenom, Pv=theoPrevus(v);
  if(Pv.length){ const ap=new Set((v.theoApogee||[]).map(Number)), ages=Pv.map(x=>x[0]+(ap.has(x[0])?'★':'')), n=ages.length, txt=n===1?ages[0]:ages.slice(0,-1).join(', ')+' et '+ages[n-1]; return `Cave de ${p} · à ouvrir à ${txt} ans`+(ap.size?' (★ apogée)':''); }
  const a=theoAge(v), ju=+v.jusqua||0, b=ju?ju-(+theoR().annee):0; return a?(b>a[0]?`Cave de ${p} · à ouvrir de ${a[0]} à ${b} ans`:`Cave de ${p} · à ouvrir à ${a[0]} ans`):`Cave de ${p} · à ouvrir sans attendre`; }
let S = {vins:[], degustations:[], reglages:{...DEF_R}};
const vins = () => S.vins.filter(v=>!v.supprime);
const degs = () => S.degustations.filter(d=>!d.supprime);
const R = () => S.reglages;
async function persist(sync=true){ await idb.set('state', S); if(sync) Sync.schedule(); }

async function saveVin(id, data){
  data.majLe = id ? after((S.vins.find(x=>x.id===id)||{}).majLe) : now();
  if(id){ const v=S.vins.find(x=>x.id===id); Object.assign(v,data); }
  else { id = uid(); S.vins.push({id, creeLe:data.majLe, ...data}); }
  await persist(); renderAll(); return id;
}
async function delVin(id){
  const i=S.vins.findIndex(v=>v.id===id); if(i<0) return;
  S.vins[i] = {id, supprime:true, majLe:now()};
  S.degustations = S.degustations.map(d=>d.vinId===id?{id:d.id,supprime:true,majLe:now()}:d);
  await persist(); renderAll();
}
async function remettre(degId){ const g=S.degustations.find(x=>x.id===degId); if(!g) return; const v=S.vins.find(x=>x.id===g.vinId&&!x.supprime);
  const i=S.degustations.indexOf(g); S.degustations[i]={id:degId,supprime:true,majLe:now()};
  if(v){ v.qte=(+v.qte||0)+1; v.majLe=after(v.majLe); } await persist(); renderAll(); toast(v?'Bouteille remise en cave · '+v.qte+' en cave':'Sortie annulée'); return v; }
async function addDeg(d){ S.degustations.push({id:uid(), majLe:now(), ...d}); await persist(); }
async function saveR(){ R().majLe = now(); await persist(); renderAll(); }

/* ================= Fusion (synchronisation et import) ================= */
function mergeArr(a,b){ const m=new Map(a.map(x=>[x.id,x])), lim=new Date(Date.now()+60000).toISOString(); for(let x of b||[]){ if(!x||!x.id) continue; if(String(x.majLe||'')>lim) x={...x,majLe:now()}; const y=m.get(x.id); if(!y||String(x.majLe||'')>String(y.majLe||'')) m.set(x.id,x); } return [...m.values()]; }
function merge(other){
  S.vins = mergeArr(S.vins, other.vins);
  S.degustations = mergeArr(S.degustations, other.degustations);
  if(other.reglages && String(other.reglages.majLe||'') > String(R().majLe||'')) S.reglages = {...DEF_R, ...other.reglages};
  normCaves();
  let nph=0; if(other.photos&&typeof other.photos==='object') for(const [id,ph] of Object.entries(other.photos)){ const v=S.vins.find(x=>x.id===id&&!x.supprime); if(v&&!okImg(v.photo)&&okImg(ph)){ v.photo=ph; v.majLe=now(); nph++; } }
  // photos retouchées : remplacent l'ancienne photo seulement si elle n'a pas changé depuis
  if(other.photosRetouchees&&typeof other.photosRetouchees==='object') for(const [id,r] of Object.entries(other.photosRetouchees)){ const v=S.vins.find(x=>x.id===id&&!x.supprime); if(v&&r&&okImg(r.photo)&&okImg(v.photo)&&v.photo.length===r.avantLong&&v.photo.endsWith(r.avantFin)){ v.photo=r.photo; v.majLe=now(); nph++; } }
  return nph;
}
const payload = () => ({app:'ma-cave', version:1, date:now(), reglages:S.reglages, vins:S.vins, degustations:S.degustations});

/* ================= Google Drive ================= */
const Sync = {
  FILE:'ma-cave-donnees.json', SCOPE:'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly',
  token:null, exp:0, timer:null, busy:false,
  cid(){ return (localStorage.getItem('mc_cid')||'542423062328-qjc7nc5v36f9kbe5p10agt7lk132fuce.apps.googleusercontent.com').trim(); },
  valid(){ return this.token && Date.now() < this.exp; },
  restore(){ try{ const t=JSON.parse(localStorage.getItem('mc_tok')||'null'); if(t&&t.exp>Date.now()){this.token=t.token;this.exp=t.exp;} }catch(e){} },
  status(kind, txt){ const b=$('#syncBtn'); b.className='sync '+(kind||''); $('#syncTxt').textContent=txt; },
  loadGis(){ if(window.google&&google.accounts&&google.accounts.oauth2) return Promise.resolve();
    return new Promise((ok,ko)=>{ const s=document.createElement('script'); s.src='https://accounts.google.com/gsi/client'; s.onload=ok; s.onerror=()=>ko(new Error('Google est injoignable (hors ligne ?)')); document.head.appendChild(s); }); },
  async connect(){
    if(!this.cid()) throw new Error('Collez d’abord votre identifiant client Google dans Réglages.');
    await this.loadGis();
    await new Promise((ok,ko)=>{
      const tc = google.accounts.oauth2.initTokenClient({client_id:this.cid(), scope:this.SCOPE,
        callback:r=>{ if(r.error) return ko(new Error(r.error_description||r.error)); this.token=r.access_token; this.exp=Date.now()+((+r.expires_in||3600)-120)*1000;
          try{localStorage.setItem('mc_tok',JSON.stringify({token:this.token,exp:this.exp}))}catch(e){} localStorage.setItem('mc_linked','1'); ok(); },
        error_callback:e=>ko(new Error(e&&e.type==='popup_closed'?'Fenêtre Google fermée':'Connexion Google refusée'))});
      tc.requestAccessToken({prompt: localStorage.getItem('mc_linked') ? '' : 'consent'});
    });
    await this.sync();
  },
  async api(url, opt={}){
    const r = await fetch(url, {...opt, headers:{...(opt.headers||{}), Authorization:'Bearer '+this.token}});
    if(r.status===401){ this.token=null; localStorage.removeItem('mc_tok'); throw new Error('reconnect'); }
    if(!r.ok) throw new Error('Google Drive a répondu '+r.status);
    return r;
  },
  async find(name){ const q=encodeURIComponent(`name='${name}' and trashed=false`);
    const j=await (await this.api(`https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id,modifiedTime)&orderBy=modifiedTime desc`)).json(); return (j.files||[])[0]; },
  async create(name, text, mime='application/json', target){
    const b='mcb'+Date.now(), meta={name, mimeType: target||mime};
    const body=`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${mime}; charset=UTF-8\r\n\r\n${text}\r\n--${b}--`;
    return (await this.api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+b},body})).json(); },
  async update(id, text){ await this.api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`,{method:'PATCH',headers:{'Content-Type':'application/json; charset=UTF-8'},body:text}); },
  schedule(){ if(!this.cid()||!localStorage.getItem('mc_linked')) return; this.status('run','Modifié'); clearTimeout(this.timer); this.timer=setTimeout(()=>this.sync(),2500); },
  async sync(){
    if(!this.cid()||!localStorage.getItem('mc_linked')){ this.status('','Drive non relié'); return; }
    if(!navigator.onLine){ this.status('run','Hors ligne'); return; }
    if(!this.valid()){ this.status('err','Touchez l’écran pour reconnecter'); if(window.google&&google.accounts) {} else this.loadGis().catch(()=>{}); return; }
    if(this.busy){ this.schedule(); return; }
    this.busy=true; this.status('run','Synchronisation…');
    try{
      const f = await this.find(this.FILE);
      let remoteTxt='';
      if(f){ remoteTxt = await (await this.api(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`)).text();
        try{ merge(JSON.parse(remoteTxt)); }catch(e){} }
      await this.boite();
      const mine = JSON.stringify(payload());
      const strip = t => { try{ const o=JSON.parse(t); delete o.date; return JSON.stringify(o); }catch(e){ return ''; } };
      if(!f) await this.create(this.FILE, mine);
      else if(strip(mine)!==strip(remoteTxt)) await this.update(f.id, mine);
      const mois = today().slice(0,7), nom = `ma-cave-sauvegarde-${mois}.json`;
      if(localStorage.getItem('mc_mois')!==mois){ if(!(await this.find(nom))) await this.create(nom, mine); localStorage.setItem('mc_mois',mois); }
      await persist(false); localStorage.setItem('mc_last', now());
      this.status('ok','Drive à jour'); renderAll();
    }catch(e){
      this.status('err', e.message==='reconnect' ? 'Toucher pour reconnecter' : 'Échec de synchro');
      if(e.message!=='reconnect') $('#gMsg').textContent = e.message;
    }finally{ this.busy=false; }
  },
  async boite(){ // fichiers ma-cave-ajout*.json déposés par votre caviste dans Drive
    try{ const q=encodeURIComponent("(name contains 'ma-cave-ajout' or name contains 'ma-cave-photos') and trashed=false");
      const j=await (await this.api(`https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id,name)&pageSize=200`)).json();
      const deja=new Set(R().importes||[]); let nouv=0, vus=0, nph=0;
      for(const fi of j.files||[]){ if(deja.has(fi.id)) continue;
        try{ const o=JSON.parse(await (await this.api(`https://www.googleapis.com/drive/v3/files/${fi.id}?alt=media`)).text()); if(o&&(Array.isArray(o.vins)||o.photos||o.photosRetouchees)){ const avant=vins().length; nph+=merge(o)||0; nouv+=vins().length-avant; } deja.add(fi.id); vus++; }catch(e){ if(e.message==='reconnect') throw e; } }
      if(vus){ R().importes=[...deja]; R().majLe=now(); }
      if(nouv) setTimeout(()=>toast(nouv+' vin'+(nouv>1?'s':'')+' ajouté'+(nouv>1?'s':'')+' par votre caviste'),300);
      if(nph) setTimeout(()=>toast(nph+' photo'+(nph>1?'s':'')+' de bouteille ajoutée'+(nph>1?'s':'')),nouv?2600:300);
    }catch(e){ if(e.message==='reconnect') throw e; } },
  async sheet(){
    if(!this.valid()) await this.connect();
    const r = await this.create('Ma Cave — '+today(), csv(), 'text/csv', 'application/vnd.google-apps.spreadsheet');
    return 'https://docs.google.com/spreadsheets/d/'+encodeURIComponent(r.id);
  }
};

/* ================= Règles de caviste ================= */
const label = v => [v.nom,v.cuvee].filter(Boolean).join(' · ') || 'Vin sans nom';
const dot = v => { const t=TY[v.type]||TY.rouge; return `<span class="dot${t[3]?' eff':''}" style="background:${t[2]}" title="${esc(t[1])}"></span>`; };
function prixRef(v){ const p=v.expert&&v.expert.prix; if(p&&(+p.min||+p.max)){ const a=+p.min||+p.max, b=+p.max||+p.min; return (a+b)/2; } return +v.prix||0; }
function statut(v){ const de=+v.de||0, ap=+v.apogee||0, ju=+v.jusqua||0;
  if(inGarde(v)) return {k:'garde',t:'À conserver',o:9};
  if(!de&&!ap&&!ju) return {k:'inconnu',t:'Garde à préciser',o:6};
  if(ju&&ju<Y) return {k:'passe',t:'À boire vite',o:0};
  if(ju&&ju===Y) return {k:'urgent',t:'À boire vite',o:1};
  if(de&&de>Y) return {k:'attendre',t:'Patience · dès '+de,o:5};
  if(ap&&Math.abs(ap-Y)<=1) return {k:'apogee',t:'Au top maintenant',o:3};
  if(ap&&ap<Y) return {k:'decline',t:'Ne plus attendre'+(ju?' · avant '+ju:''),o:2};
  return {k:'pret',t:'Ouvrable'+(ap?' · encore mieux en '+ap:''),o:4}; }
// Les étapes du vin, année par année : Trop tôt · Montée · Apogée · Déclin (mêmes étapes que la courbe).
function plateau(v){ const de=+v.de||0, ju=+v.jusqua||0; if(!de||!ju||ju<de) return null; let ap=+v.apogee||Math.round((de+ju)/2); ap=Math.min(Math.max(ap,de),ju);
  const h=Math.max(.5,(ju-de)/6); return {de,ju,ap,ps:Math.max(de,ap-h),pe:Math.min(ju,ap+h)}; }
function etapes(v){ const P=plateau(v); if(!P) return []; if(P.ju<Y) return [{k:'passe',t:'Fenêtre passée',a:P.ju,b:P.ju}];
  const ph=y=> y<P.de?['tot','Trop tôt']: y<P.ps-.01?['montee','Montée']: y<=P.pe+.01?['apogee','Apogée']:['declin','Déclin'];
  const G=[]; for(let y=Y;y<=P.ju;y++){ const [k,t]=ph(y), g=G[G.length-1]; if(g&&g.k===k) g.b=y; else G.push({k,t,a:y,b:y}); } return G; }
// Mini-courbe pour la liste : montée, apogée (bande dorée), déclin, point « aujourd’hui ».
function miniCourbe(v){ const P=plateau(v); if(!P) return ''; const {de,ju,ps,pe}=P, x0=de-1.5, x1=ju+1.2, a=Math.min(x0,Y-.5), b=Math.max(x1,Y+.5);
  const W=170,H=40,L=4,R=4,T=6,B=12, X=x=>L+(x-a)/(b-a)*(W-L-R), base=H-B;
  const ss=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)}, f=x=> x<=ps?ss((x-x0)/(ps-x0)):x<=pe?1:1-ss((x-pe)/(x1-pe)), Yp=x=>base-(base-T)*f(x);
  let d=''; for(let i=0;i<=60;i++){ const x=a+(b-a)*i/60; d+=(i?'L':'M')+X(x).toFixed(1)+' '+Yp(x).toFixed(1); }
  const yn=Math.min(Math.max(Y,a),b), lab=(x,t,an)=>`<text x="${X(x).toFixed(1)}" y="${H-1}" text-anchor="${an}" class="mc-y">${t}</text>`;
  const apA=Math.round(ps+.49), apB=Math.round(pe-.49), apT=apA>=apB?apA:apA+'–'+String(apB).slice(2);
  return `<svg class="mc" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Apogée ${apT}"><rect x="${X(ps).toFixed(1)}" y="${T-3}" width="${Math.max(2,X(pe)-X(ps)).toFixed(1)}" height="${base-T+3}" class="mc-pl"/><line x1="${L}" x2="${W-R}" y1="${base}" y2="${base}" class="mc-ax"/><path d="${d}" class="mc-c"/><path d="M${X(ps).toFixed(1)} ${T}L${X(pe).toFixed(1)} ${T}" class="mc-ap"/><circle cx="${X(yn).toFixed(1)}" cy="${Yp(yn).toFixed(1)}" r="3.6" class="mc-dot"/>${lab(de,de,'middle')}${lab(ju,ju,'middle')}</svg>`; }
function etapesHtml(v){ const G=etapes(v); if(!G.length) return '';
  return `<span class="eta">${G.map(g=>`<span class="e-${g.k}${g.a<=Y&&Y<=g.b?' now':''}">${g.t} ${g.a===g.b?g.a:g.a+'–'+g.b}</span>`).join(' · ')}</span>`; }
const isExc = v => v.guideNote==='3' || v.guideCC || prixRef(v) >= (+R().exception||40);
const isBudget = v => { const p=prixRef(v); return p>0 && p<=(+R().budget||15); };
(()=>{ const st=document.createElement('style'); st.textContent='.prix{font-size:13px;font-weight:700;padding:2px 8px;border-radius:999px;white-space:nowrap;background:var(--soft);color:var(--ink)}.prix.p-exc{background:var(--gold);color:#fff}.prix.p-bud{color:var(--ok)}.right{gap:5px}'; document.head.appendChild(st); })();
const prov=v=>[v.provenance&&v.provenance!=='Achat'?v.provenance:'',v.deQui,v.noteEntree].filter(Boolean).join(' · ');
function btl(v,big){ const t=TY[v.type]||TY.rouge, eff=t[3]; return `<svg class="btl${big?' big':''}" viewBox="0 0 30 80" aria-hidden="true"><path d="M11 2h8v15c0 4 7 6 7 15v44a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V32c0-9 7-11 7-15z" fill="${t[2]}"/><rect x="4" y="44" width="22" height="17" rx="1" fill="#f6f0e6" opacity=".92"/><rect x="11" y="2" width="8" height="${eff?9:5}" fill="${eff?'#c9a45c':'#3a1420'}"/></svg>`; }
function prixTag(v,long){ const p=prixRef(v), k=!p?'':p>=(+R().exception||40)?'exc':p<=(+R().budget||15)?'bud':'mid';
  if(long){ const a=+v.prix; return `<span class="prix p-${k}">${p?'Prix moyen ≈ '+euro(p):'Prix à préciser'}${k==='exc'?' · exception':''}</span>${a&&Math.round(a)!==Math.round(p)?` <span class="note">acheté ${euro(a)}</span>`:''}`; }
  return `<span class="prix p-${k}" title="Prix moyen estimé">${p?'≈ '+euro(p):'prix ?'}</span>`; }
const PLATS = [
  [/hu[iî]tre|fruits de mer|coquillage|crustac|langoust|homard|crevette|sushi/i, ['blanc','eff_blanc'], 'les fruits de mer'],
  [/poisson|sole|bar\b|saumon|cabillaud|turbot|truite/i, ['blanc','eff_blanc','rose'], 'le poisson'],
  [/foie gras/i, ['doux','eff_blanc','blanc'], 'le foie gras'],
  [/dessert|g[aâ]teau|tarte|chocolat|b[ûu]che|fruit/i, ['doux','eff_rose','eff_blanc'], 'le dessert'],
  [/fromage|comt[ée]|ch[eè]vre|roquefort|brie|camembert/i, ['blanc','rouge','doux'], 'le fromage'],
  [/gibier|chevreuil|sanglier|li[eè]vre|daube|civet/i, ['rouge'], 'le gibier'],
  [/b[œo]euf|entrec[ôo]te|c[ôo]te de|agneau|gigot|magret|canard|grillade|barbecue/i, ['rouge'], 'la viande rouge'],
  [/volaille|poulet|dinde|chapon|pintade|veau|porc/i, ['rouge','blanc'], 'la viande blanche ou la volaille'],
  [/ap[ée]ro|ap[ée]ritif|amuse/i, ['eff_blanc','eff_rose','blanc','rose'], 'l’apéritif'],
  [/salade|l[ée]gume|v[ée]g[ée]tarien|asiatique|[ée]pic/i, ['blanc','rose'], 'ce plat'],
];
function suggere(occ, plat){
  const pri={passe:6,urgent:5,decline:5,apogee:4,pret:2,inconnu:1,attendre:-9};
  const okPlat = PLATS.find(p=>p[0].test(plat||''));
  const mots = (plat||'').toLowerCase().split(/[^a-zà-ÿœ]+/).filter(m=>m.length>3);
  return vins().filter(v=>+v.qte>0&&!inTheo(v)&&!inJulie(v)&&!inGarde(v)).map(v=>{
    const s=statut(v), p=prixRef(v), exc=isExc(v), eff=String(v.type).startsWith('eff');
    let sc=pri[s.k]||0; const pq=[];
    if(s.o<=1) pq.push('à boire en priorité'); else if(s.k==='decline') pq.push('à ne plus attendre'); else if(s.k==='apogee') pq.push('au top maintenant');
    switch(occ){
      case 'quotidien': if(exc) sc-=8; if(isBudget(v)||!p) sc+=3; break;
      case 'budget': if(!isBudget(v)) sc-=8; else { sc+=4-p/10; pq.push(euro(p)); } break;
      case 'aperitif': if(eff){sc+=5;pq.push('les bulles ouvrent l’appétit');} else if(['blanc','rose'].includes(v.type)) sc+=3; else sc-=3; if(exc) sc-=3; break;
      case 'amis': if(exc) sc-=1; if(p>=(+R().budget||15)) sc+=2; break;
      case 'fete': if(eff){sc+=5;pq.push('des bulles pour la fête');} if(exc){sc+=3;pq.push('une bouteille d’exception');} break;
      case 'barbecue': if(['rouge','rose'].includes(v.type)) sc+=3; else sc-=2; if(exc) sc-=4; break;
      case 'exception': if(exc){sc+=6;pq.push('une bouteille d’exception');} else sc-=6; break;
      case 'cadeau': sc+= (exc?5:0) + (v.guideNote>='2'||v.guideCC?3:0); if(s.k==='attendre') sc+=9; break;
    }
    if(okPlat){ const i=okPlat[1].indexOf(v.type); if(i>=0){ sc+=4-i; pq.push('accord classique avec '+okPlat[2]); } else sc-=4; }
    const acc=[v.accords, v.expert&&Array.isArray(v.expert.accords)?v.expert.accords.join(' '):''].join(' ').toLowerCase();
    if(mots.some(m=>acc.includes(m))){ sc+=4; pq.push('accord noté sur la fiche'); }
    if(v.guideCC) sc+=1;
    return {v, sc, pq};
  }).filter(x=>x.sc>0).sort((a,b)=>b.sc-a.sc).slice(0,3);
}

/* ================= Rendu ================= */
let f={cave:'',type:'',stat:''}, occSel='quotidien', current=null;
function stats(){ const L=vins().filter(v=>!inJulie(v)), J=vins().filter(v=>inJulie(v)&&+v.qte>0), nJ=J.reduce((s,v)=>s+(+v.qte||0),0), n=L.reduce((s,v)=>s+(+v.qte||0),0), val=L.reduce((s,v)=>s+(+v.qte||0)*prixRef(v),0), urg=L.filter(v=>v.qte>0&&statut(v).o<=1).length;
  $('#stats').textContent=`${n} bouteille${n>1?'s':''} · ${L.length} référence${L.length>1?'s':''}${val?' · valeur estimée '+euro(val):''}${urg?' · '+urg+' à boire vite':''}${nJ?' — en plus, gardées pour Julie : '+nJ+' bouteille'+(nJ>1?'s':''):''}`; }
function chips(el,items,cur,cb){ el.innerHTML=items.map(([k,l])=>`<button class="chip${k===cur?' on':''}" data-k="${esc(k)}">${esc(l)}</button>`).join(''); el.onclick=e=>{const b=e.target.closest('.chip'); if(b) cb(b.dataset.k)}; }
const okImg = s => typeof s==='string' && s.startsWith('data:image/');
const BULLES='<svg class="bul" viewBox="0 0 18 12" aria-hidden="true"><circle cx="3" cy="8" r="2.2"/><circle cx="9" cy="4" r="2.8"/><circle cx="15" cy="8.5" r="1.8"/></svg>';
function typeTag(v){ const t=String(v.type||''); if(t.startsWith('eff')){ if(/champagne/i.test((v.appellation||'')+' '+(v.nom||''))) return ['<span class="lys">⚜\uFE0E</span>Champagne','#b8902f','tg-cha']; return [BULLES+(t==='eff_rose'?'Pétillant rosé':'Pétillant'),'#cfc6b3','tg-bul']; }
  const m={blanc:['Blanc','#e2c046','tg-bla'],doux:['Moelleux','#d18f22','tg-mo'],rose:['Rosé','#e9a493','tg-ros'],rouge:['Rouge','#7a1f3d','tg-rou'],mute:['Porto','#4a1424','tg-po']}; return m[t]||['Vin','#888','tg-rou']; }
function card(v){ const s=statut(v), tg=typeTag(v);
  return `<div class="card${isExc(v)?' exc':''}" style="--tc:${tg[1]}" role="button" tabindex="0" data-id="${esc(v.id)}">${okImg(v.photo)?`<img src="${esc(v.photo)}" alt="">`:btl(v)}
  <div><span class="tag ${tg[2]}">${tg[0]}</span><b>${esc(label(v))}${v.millesime?' '+esc(v.millesime):''}</b><small>${esc([v.appellation,v.region].filter(Boolean).join(' · '))}</small><small>${esc([v.cave,v.emplacement].filter(Boolean).join(' — '))}</small>${prov(v)?`<small class="prov">${esc(prov(v))}</small>`:''}${inTheo(v)?`<small class="theo">✦ ${esc(theoTxt(v))}</small>`:''}${!inTheo(v)&&!inJulie(v)&&!inGarde(v)&&+v.qte?miniCourbe(v)+etapesHtml(v):''}${inJulie(v)?'<small class="julie">Vin de Julie · gardé pour elle</small>':''}${inGarde(v)?'<small class="garde">Bouteille à conserver · ne pas boire</small>':''}</div>
  <div class="right"><div class="qrow"><button class="qb" data-q="-1" data-id="${esc(v.id)}" aria-label="Sortir une bouteille" ${+v.qte?'':'disabled'}>−</button><span class="qte">${+v.qte||0}</span><button class="qb" data-q="1" data-id="${esc(v.id)}" aria-label="Ajouter une bouteille">+</button></div>${prixTag(v)}<span class="badge b-${s.k}">${esc(+v.qte?s.t:'Épuisé')}</span></div></div>`; }
// Recherche : sans accents ni tirets, mots dans n'importe quel ordre, début de mot suffit, dans toutes les caves.
const MOTS_VIDES=new Set(['de','du','des','la','le','les','l','d','et','au','aux','en','un','une','vin','vins','bouteille','bouteilles','pour','avec','je','cherche','chercher','veux','mon','ma','mes','sur','qui','que','a','y']);
const motsRech=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim().split(' ').filter(w=>w&&!MOTS_VIDES.has(w)).map(w=>w.length>3?w.replace(/s$/,''):w).map(w=>SYNO[w]||w);
const SYNO={apero:'aperitif',apritif:'aperitif',st:'saint',ste:'sainte',raclette:'fromage',fondue:'fromage',tartiflette:'fromage',barbecue:'grillade',bbq:'grillade'};
// Plusieurs mots : on garde d'abord les vins où ils se suivent (« cabernet franc » ≠ « France »).
const suite=(v,mots)=>mots.length<2||motsRech(coeur(v)+' '+foin(v)).join(' ').includes(mots.join(' '));
const motOk=(m,h,joint)=>h.some(w=>w.startsWith(m)||(m.length>=2&&w.includes(m))||(m.length>=6&&presque(m,w))||(m.length>=4&&w.length>=4&&m.startsWith(w)))||(m.length>=3&&joint.includes(m));
// D'abord le nom, la cuvée, le domaine, l'appellation et le millésime ; si rien, tout le reste (cépages, plats, style, notes…).
const coeur=v=>[v.nom,v.cuvee,v.producteur,v.appellation,v.millesime].join(' ');
function score(v,mots,tout){ const h=motsRech(tout?foin(v):coeur(v)), joint=h.join(''); return mots.filter(m=>motOk(m,h,joint)).length; }
function trouve(v,mots,tout){ return score(v,mots,tout)===mots.length; }
function foin(v){ const ty=(TYPES.find(t=>t[0]===v.type)||[])[1]||'', tg=typeTag(v)[0].replace(/<[^>]*>/g,''), E=v.expert||{}, acc=[v.accords,...(Array.isArray(E.accords)?E.accords:[])].join(' ');
  return [v.nom,v.cuvee,v.producteur,v.appellation,v.region,v.cepages,v.millesime,v.cave,v.emplacement,v.lieuAchat,v.mesComments,acc,E.degustation,E.presentation,ty,tg,v.type==='doux'?'moelleux liquoreux':'',v.type==='mute'?'porto':''].join(' '); }
// Une faute de frappe tolérée (lettre en trop, en moins, changée ou inversée) pour les mots de 6 lettres et plus.
function presque(a,b){ if(Math.abs(a.length-b.length)>1) return false;
  const d=(x,y)=>{ const m=x.length,n=y.length,D=[...Array(m+1)].map((_,i)=>[i,...Array(n).fill(0)]); for(let j=1;j<=n;j++) D[0][j]=j;
    for(let i=1;i<=m;i++) for(let j=1;j<=n;j++){ D[i][j]=Math.min(D[i-1][j]+1,D[i][j-1]+1,D[i-1][j-1]+(x[i-1]===y[j-1]?0:1)); if(i>1&&j>1&&x[i-1]===y[j-2]&&x[i-2]===y[j-1]) D[i][j]=Math.min(D[i][j],D[i-2][j-2]+1); } return D[m][n]; };
  return d(a,b)<=1; }
function renderCave(){ const ALL=vins(), J=ALL.filter(inJulie), M=ALL.filter(v=>!inJulie(v)); if(f.cave==='__julie'&&!J.length) f.cave=''; if(f.cave==='__garde'&&!ALL.some(inGarde)) f.cave=''; const L0=f.cave==='__julie'?J:f.cave==='__garde'?ALL.filter(inGarde):M, caves=[...new Set([...R().caves,...M.map(v=>v.cave).filter(Boolean)])];
  const nb=a=>a.filter(v=>+v.qte>0).reduce((s,v)=>s+(+v.qte||0),0), lb=(t,a)=>t+' ('+nb(a)+')';
  const inCave=(v,c)=>!c||c==='__julie'||(c==='__garde'?inGarde(v):c==='__theo'?inTheo(v):c==='__fr'?isFR(v):c==='__pt'?isPT(v):c==='__etr'?isEtr(v):v.cave===c);
  chips($('#fCave'),[['',lb('Toutes les caves',M)],...caves.map(c=>[c,lb(c,M.filter(v=>v.cave===c))]),...(M.some(inTheo)?[['__theo',lb('✦ '+theoR().prenom+' '+theoR().annee,M.filter(inTheo))]]:[]),...(M.some(isFR)?[['__fr',lb('Vins français',M.filter(isFR))]]:[]),...(M.some(isPT)?[['__pt',lb('Vins portugais',M.filter(isPT))]]:[]),...(M.some(isEtr)?[['__etr',lb('Vins étrangers',M.filter(isEtr))]]:[]),...(ALL.some(inGarde)?[['__garde',lb('À conserver – ne pas boire',ALL.filter(inGarde))]]:[]),...(J.length?[['__julie',lb('Vins de Julie',J)]]:[])],f.cave,k=>{f.cave=k;renderCave()});
  const Lc=L0.filter(v=>inCave(v,f.cave));
  chips($('#fType'),[['',lb('Toutes couleurs',Lc)],...TYPES.map(t=>[t[0],lb(t[1],Lc.filter(v=>v.type===t[0]))])],f.type,k=>{f.type=k;renderCave()});
  const Lt=Lc.filter(v=>!f.type||v.type===f.type);
  chips($('#fStat'),[['',lb('Tous',Lt)],['urg',lb('À boire vite',Lt.filter(v=>statut(v).o<=1))],['decline',lb('Ne plus attendre',Lt.filter(v=>statut(v).k==='decline'))],['apogee',lb('Au top',Lt.filter(v=>statut(v).k==='apogee'))],['pret',lb('Ouvrables',Lt.filter(v=>statut(v).k==='pret'))],['attendre',lb('Patience',Lt.filter(v=>statut(v).k==='attendre'))],['exc',lb('Exception',Lt.filter(isExc))],['vide','Épuisés ('+Lt.filter(v=>!(+v.qte)).length+')']],f.stat,k=>{f.stat=k;renderCave()});
  const q=$('#q').value.trim().toLowerCase(), tri=$('#tri').value;
  let L=L0.filter(v=>inCave(v,f.cave)&&(!f.type||v.type===f.type));
  if(f.stat==='vide') L=L.filter(v=>!(+v.qte)); else { L=L.filter(v=>+v.qte>0); if(f.stat==='urg') L=L.filter(v=>statut(v).o<=1); else if(f.stat==='exc') L=L.filter(isExc); else if(f.stat) L=L.filter(v=>statut(v).k===f.stat); }
  if(q){ const mots=motsRech(q); if(mots.length){ let P=ALL.filter(v=>trouve(v,mots,false)); if(!P.length) P=ALL.filter(v=>trouve(v,mots,true)); if(!P.length&&mots.length>1){ const sc=ALL.map(v=>[v,score(v,mots,true)]), mx=Math.max(...sc.map(x=>x[1])); if(mx>0) P=sc.filter(x=>x[1]===mx).map(x=>x[0]); } const S=P.filter(v=>suite(v,mots)), B=S.length?S:P; L=B.filter(v=>+v.qte>0); if(!L.length) L=B; } }
  const by={urgence:(a,b)=>statut(a).o-statut(b).o||(+a.jusqua||9999)-(+b.jusqua||9999),nom:(a,b)=>label(a).localeCompare(label(b),'fr'),mill:(a,b)=>(+a.millesime||0)-(+b.millesime||0),prix:(a,b)=>prixRef(b)-prixRef(a),qte:(a,b)=>(+b.qte||0)-(+a.qte||0)};
  L.sort(f.stat==='exc'&&tri==='urgence'?by.prix:by[tri]);
  $('#liste').innerHTML = L.length ? L.map(card).join('') : (L0.length ? (q?'<div class="empty"><h3>Aucun vin trouvé</h3>Essayez un seul mot : le domaine, l\'appellation ou le millésime.</div>':'<div class="empty"><h3>Aucun vin ici</h3>Changez les filtres.</div>') : '<div class="empty"><h3>Votre cave est vide</h3>Touchez <b>+ Ajouter</b> pour saisir vos premières bouteilles, ou importez un tableau.</div>'); }
function renderBoire(){ chips($('#occ'),OCC,occSel,k=>{occSel=k;renderBoire();occasion()});
  const d=vins().filter(v=>+v.qte>0&&!inTheo(v)&&!inJulie(v)&&!inGarde(v)), dT=vins().filter(v=>+v.qte>0&&inTheo(v)), tp=theoR().prenom;
  const S2=[[`✦ La cave de ${tp} (${theoR().annee})`,`Ses bouteilles de naissance, mises de côté : elles n’apparaissent pas dans les autres conseils. L’âge indiqué est le plus bel anniversaire pour ouvrir chacune.`,dT],['À boire d’urgence','Leur fenêtre de garde se referme : ouvrez-les avant de les perdre.',d.filter(v=>statut(v).o<=1)],
   ['Ne plus attendre','Ils ont passé leur meilleur moment : ouvrez-les avant la date indiquée.',d.filter(v=>statut(v).k==='decline')],
   ['Au top maintenant','Le meilleur moment pour les servir, c’est maintenant.',d.filter(v=>statut(v).k==='apogee')],
   ['Au quotidien, petit budget',`Prêts à boire, jusqu'à ${R().budget} € la bouteille.`,d.filter(v=>isBudget(v)&&statut(v).k!=='attendre'&&statut(v).k!=='inconnu')],
   ['Vins d’exception prêts',`★★★, coups de cœur ou plus de ${R().exception} € — pour les grands moments.`,d.filter(v=>isExc(v)&&statut(v).k!=='attendre'&&statut(v).k!=='inconnu')],
   ['Patience','Trop jeunes : on n’y touche pas encore.',d.filter(v=>statut(v).k==='attendre')],
   ['Garde à préciser','Renseignez la fenêtre de garde (ou demandez-la à Claude) pour recevoir des alertes.',d.filter(v=>statut(v).k==='inconnu')]];
  $('#boireListes').innerHTML = S2.map(([t,ds,L])=>L.length?`<h2 class="sec">${esc(t)} <span class="note">(${L.length})</span></h2><p class="lead">${esc(ds)}</p><div class="list">${L.sort(t.startsWith('Vins d’exception')?(a,b)=>prixRef(b)-prixRef(a):t.startsWith('✦')?(a,b)=>((theoAge(a)||[0,0])[1]-(theoAge(b)||[0,0])[1]):(a,b)=>(+a.jusqua||9999)-(+b.jusqua||9999)).map(card).join('')}</div>`:'').join('') || '<div class="empty">Ajoutez des bouteilles pour recevoir des conseils.</div>'; }
function occasion(){ const res=suggere(occSel,$('#plat').value.trim()), occ=OCC.find(o=>o[0]===occSel)[1];
  $('#occRes').innerHTML = `<div class="expert" style="margin-top:14px"><h3 style="font-size:24px">Pour « ${esc(occ)} »</h3>${res.length?`<div class="list">${res.map(x=>card(x.v)+`<p style="margin:0 0 6px" class="note">${esc(x.pq.join(' · ')||'bon choix pour l’occasion')}${x.v.temp?' · servir à '+esc(x.v.temp):''}${x.v.carafe?' · '+esc(x.v.carafe):''}</p>`).join('')}</div>`:'<p>Rien dans la cave ne convient vraiment à cette occasion.</p>'}</div>`; }
function renderR(){ $('#cavesList').innerHTML=R().caves.map(c=>`<span class="chip">${esc(c)} <button data-c="${esc(c)}" aria-label="Retirer ${esc(c)}" style="border:0;background:none;cursor:pointer;color:var(--mut)">×</button></span>`).join('');
  $('#sBudget').value=R().budget; $('#sExc').value=R().exception; if(document.activeElement!==$('#cid')) $('#cid').value=Sync.cid();
  const last=localStorage.getItem('mc_last'); if(last&&!$('#gMsg').textContent) $('#gMsg').textContent='Dernière synchronisation : '+new Date(last).toLocaleString('fr-FR');
  const n=vins().length, linked=localStorage.getItem('mc_linked');
  $('#alerte').innerHTML = n>=3&&!linked ? '<p class="warn">Vos vins ne sont que sur cet appareil. Reliez Google Drive dans Réglages pour ne jamais les perdre.</p>' : ''; }
function renderAll(){ stats(); renderCave(); renderBoire(); renderR(); renderJournal(); }

/* ================= +1 / −1 et Annuler ================= */
(()=>{ const st=document.createElement('style'); st.textContent=`.qrow{display:flex;align-items:center;gap:6px}
.qb{width:40px;height:40px;border-radius:50%;border:1px solid var(--line);background:var(--soft);color:var(--ink);font-size:22px;font-weight:600;line-height:1;cursor:pointer;display:grid;place-items:center;padding:0}
.qb:disabled{opacity:.35;cursor:default}.qb.big{width:64px;height:64px;font-size:34px;background:var(--wine);color:#fff;border:0}.qb.big:disabled{background:var(--line)}
.lnk{border:0;background:none;color:var(--wine2);text-decoration:underline;cursor:pointer;font:inherit;padding:0}
#undo{position:fixed;left:50%;bottom:calc(84px + env(safe-area-inset-bottom));transform:translateX(-50%);background:var(--ink);color:var(--bg);padding:6px 6px 6px 16px;border-radius:14px;font-size:14px;z-index:41;display:none;align-items:center;gap:4px;width:min(94vw,420px);box-shadow:0 6px 20px rgba(0,0,0,.25)}
#undo.on{display:flex}
.cs-nom{display:grid;gap:6px;margin:4px 0 14px}.cs-nom input{font-size:18px;padding:12px}
.cs-btns{display:grid;gap:10px;margin-bottom:14px}.btn.cs{font-size:19px;padding:16px;min-height:58px;width:100%}#undo span{flex:1}#undo button{border:0;background:transparent;color:var(--gold);font-weight:700;padding:8px 10px;min-height:40px;cursor:pointer;font-size:14px;white-space:nowrap}`; document.head.appendChild(st); })();
function undoBar(msg, actions){ let e=$('#undo'); if(!e){ e=document.createElement('div'); e.id='undo'; e.setAttribute('role','status'); document.body.appendChild(e); }
  e.innerHTML=`<span>${esc(msg)}</span>`+actions.map((a,i)=>`<button data-u="${i}">${esc(a[0])}</button>`).join(''); e.classList.add('on');
  e.onclick=ev=>{ const b=ev.target.closest('[data-u]'); if(!b) return; e.classList.remove('on'); actions[+b.dataset.u][1](); };
  clearTimeout(e._t); e._t=setTimeout(()=>e.classList.remove('on'),8000); }
/* Sortie rapide : 3 boutons « Dégustée avec… », « Offerte à… », « Repas chez… » + le nom (dictée possible) */
const MOTIFS=[['Dégustée','Dégustée avec…','avec'],['Offerte','Offerte à…','à'],['Repas chez','Repas chez…','chez'],['Vendue','Vendue à…','à']];
const quiTxt=d=>{ if(!d.qui) return ''; const m=MOTIFS.find(x=>x[0]===d.motif); return (m?m[2]:'avec')+' '+d.qui; };
const motifTxt=d=>{ const m=d.motif||'Dégustée'; return d.qui&&m==='Repas chez'?'Repas chez '+d.qui:[m,quiTxt(d)].filter(Boolean).join(' '); };
function choixSortie(id){ const v=vins().find(x=>x.id===id); if(!v||!(+v.qte)) return; const retFiche=current===id;
  openSheet(`<h2 style="font-size:30px">Sortir une bouteille</h2><p class="lead">${esc(label(v))} ${esc(v.millesime||'')} — reste ${+v.qte||0}</p>
  <label class="cs-nom">Nom (facultatif)<input id="csQui" autocomplete="off" placeholder="Tapez ou dictez le nom" list="dlQui"></label><datalist id="dlQui">${[...new Set(degs().map(d=>d.qui).filter(Boolean))].map(q=>`<option value="${esc(q)}">`).join('')}</datalist>
  <div class="cs-btns">${MOTIFS.map((m,i)=>`<button type="button" class="btn cs" data-m="${i}">${esc(m[1])}</button>`).join('')}</div>
  <div class="row"><button type="button" class="btn sec" id="csBack">Annuler</button><button type="button" class="lnk" id="csAutre">Autre (perdue, cassée…) ou avec des notes</button></div>`);
  $('#csBack').onclick=()=>{ if(retFiche) openFiche(id); else closeSheet(); };
  $('#csAutre').onclick=()=>openSortie(id);
  $('#sb').querySelectorAll('.cs[data-m]').forEach(b=>b.onclick=()=>{ if(b.dataset.ok) return; b.dataset.ok=1; const m=MOTIFS[+b.dataset.m]; sortieRapide(id,m[0],$('#csQui').value.trim(),retFiche); }); }
async function sortieRapide(id,motif,qui,retFiche){ const v=vins().find(x=>x.id===id); if(!v||!(+v.qte)) return; if(retFiche) openFiche(id); else closeSheet(); await quick(id,-1,{motif,qui}); }
async function quick(id,d,m){ const v=vins().find(x=>x.id===id); if(!v) return; if(d<0&&!m){ choixSortie(id); return; } const old={qte:v.qte,qteEntree:v.qteEntree}; let degId=null;
  if(d<0){ if(!(+v.qte)) return; degId=uid(); S.degustations.push({id:degId,majLe:now(),vinId:id,vin:label(v)+(v.millesime?' '+v.millesime:''),date:today(),motif:m.motif||'Dégustée',...(m.qui?{qui:m.qui}:{})}); await saveVin(id,{qte:(+v.qte)-1}); }
  else await saveVin(id,{qte:(+v.qte||0)+1,qteEntree:(+v.qteEntree||+v.qte||0)+1});
  const open=()=>{ if(current===id&&!$('#sheet').hidden) openFiche(id); }; open(); const n=+v.qte||0;
  undoBar(d<0?`${m.qui?motifTxt({motif:m.motif,qui:m.qui}):'Bouteille sortie'} · il en reste ${n}`:`Bouteille ajoutée · ${n} en cave`,[['Annuler',async()=>{ const x=S.vins.find(y=>y.id===id); Object.assign(x,old,{majLe:after(x.majLe)});
    if(degId){ const i=S.degustations.findIndex(y=>y.id===degId); if(i>=0) S.degustations[i]={id:degId,supprime:true,majLe:now()}; } await persist(); renderAll(); open(); toast('Annulé'); }],
    ...(degId?[['Erreur de saisie',async()=>{ const i=S.degustations.findIndex(y=>y.id===degId); if(i>=0) S.degustations[i]={id:degId,supprime:true,majLe:now()}; await persist(); renderAll(); open(); toast('Corrigé : bouteille retirée, rien noté au journal'); }],['Noter',()=>openSortie(id,degId)]]:[])]); }

/* ================= Journal & statistiques ================= */
const MOIS=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
function renderJournal(){ const el=$('#journal'); if(!el) return;
  const D=degs().filter(d=>d.date).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const vinOf=d=>S.vins.find(v=>v.id===d.vinId)||{};
  if(!D.length){ el.innerHTML='<div class="empty"><h3>Aucune sortie pour l’instant</h3>Chaque bouteille sortie avec le bouton − s’inscrit ici avec sa date. Vos statistiques apparaîtront dès les premières sorties.</div>'; return; }
  const ym=today().slice(0,7), an=D.filter(d=>String(d.date).startsWith(String(Y))), mo=D.filter(d=>String(d.date).startsWith(ym));
  const val=D.reduce((s,d)=>s+prixRef(vinOf(d)),0), f0=String(D[D.length-1].date);
  const nbMois=Math.max(1,(Y-+f0.slice(0,4))*12+(new Date().getMonth()+1)-(+f0.slice(5,7))+1);
  const mois=[]; for(let i=11;i>=0;i--){ const dt=new Date(); dt.setDate(1); dt.setMonth(dt.getMonth()-i); const k=dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0'); mois.push([MOIS[dt.getMonth()].slice(0,3),D.filter(d=>String(d.date).startsWith(k)).length]); }
  const max=Math.max(1,...mois.map(x=>x[1]));
  const cnt=f=>{ const o={}; D.forEach(d=>{ const k=f(d); if(k) o[k]=(o[k]||0)+1; }); return Object.entries(o).sort((a,b)=>b[1]-a[1]); };
  const bars=L=>{ const t=L.reduce((s,x)=>s+x[1],0)||1; return L.slice(0,6).map(([k,n])=>`<div class="hb"><span>${esc(k)}</span><i style="width:${Math.max(4,Math.round(n/t*100))}%"></i><b>${n}</b></div>`).join('')||'<p class="note">—</p>'; };
  const perdues=D.filter(d=>/Perdue/.test(d.motif||'')).length;
  const tile=(n,l)=>`<div class="kpi"><b>${esc(n)}</b><span>${esc(l)}</span></div>`;
  let cur=''; const lignes=D.map(d=>{ const k=String(d.date).slice(0,7); let h=''; if(k!==cur){ cur=k; h=`<h3 class="jm">${MOIS[+k.slice(5,7)-1]} ${k.slice(0,4)}</h3>`; } const v=vinOf(d), p=prixRef(v);
    return h+`<div class="jl" data-vin="${esc(d.vinId||'')}" data-deg="${esc(d.id)}"><span class="jd">${esc(String(d.date).slice(8,10))}</span><div><b>${esc(d.vin||label(v))}</b><small>${esc([motifTxt(d),d.quoi&&'sur '+d.quoi].filter(Boolean).join(' · '))}${d.note?' · '+'★'.repeat(+d.note):''}</small>${d.appreciation?`<small><i>${esc(d.appreciation)}</i></small>`:''}</div>${p?`<span class="prix">≈ ${euro(p)}</span>`:'<span></span>'}<button class="ret" data-ret="${esc(d.id)}" title="Remettre en cave" aria-label="Remettre en cave">↩</button></div>`; }).join('');
  el.innerHTML=`<div class="kpis">${tile(mo.length,'ce mois-ci')}${tile(an.length,'en '+Y)}${tile((D.length/nbMois).toFixed(1).replace('.',','),'par mois en moyenne')}${tile(val?euro(val):'—','valeur sortie')}</div>
  <h2 class="sec">Les 12 derniers mois</h2><div class="mbars">${mois.map(([l,n])=>`<div class="mb"><b>${n||''}</b><i style="height:${Math.round(n/max*100)}%"></i><span>${l}</span></div>`).join('')}</div>
  <div class="grid2"><div><h2 class="sec">Par couleur</h2>${bars(cnt(d=>(TY[vinOf(d).type]||[])[1]))}</div><div><h2 class="sec">Par région</h2>${bars(cnt(d=>(vinOf(d).region||'').split(',')[0]))}</div></div>
  <h2 class="sec">Pourquoi elles sont sorties</h2>${bars(cnt(d=>(d.motif||'Dégustée').replace(/ \(.*\)/,'')))}${perdues?`<p class="warn">${perdues} bouteille${perdues>1?'s':''} perdue${perdues>1?'s':''} : surveillez l’onglet « À boire » pour ne plus en laisser passer.</p>`:''}
  <h2 class="sec">Historique</h2><p class="note">Touchez une ligne pour compléter la date, avec qui, le plat ou votre note.</p><div class="journal">${lignes}</div>`; }
document.addEventListener('click',async e=>{ const r=e.target.closest('[data-ret]'); if(r){ e.stopPropagation(); const g=S.degustations.find(x=>x.id===r.dataset.ret); if(g&&confirm(`Remettre « ${g.vin||'cette bouteille'} » en cave et effacer cette sortie ?`)) await remettre(r.dataset.ret); return; } const l=e.target.closest('.jl[data-deg]'); if(!l) return; if(vins().some(x=>x.id===l.dataset.vin)) openSortie(l.dataset.vin,l.dataset.deg); else toast('Ce vin a été supprimé de la cave'); });

/* ================= Fiche ================= */
/* Retour arrière du téléphone (glisser sur le côté) : une fiche ouverte et chaque onglet sont des étapes de l'historique */
let finRetour=null, retourEnCours=null;
function openSheet(h){ $('#sb').innerHTML=h; if($('#sheet').hidden){ try{ history.pushState({sheet:1},'',location.hash||'#cave'); }catch(e){} } $('#sheet').hidden=false; $('.sheet-in').scrollTop=0; }
function closeSheet(){ $('#sheet').hidden=true; current=null;
  if(history.state&&history.state.sheet&&!retourEnCours){ retourEnCours=new Promise(r=>{finRetour=r;}); setTimeout(()=>{ if(finRetour){ const f=finRetour; finRetour=null; retourEnCours=null; f(); } },800); history.back(); } }
addEventListener('popstate',e=>{ if(finRetour){ const f=finRetour; finRetour=null; retourEnCours=null; f(); return; }
  if(!$('#sheet').hidden&&!(e.state&&e.state.sheet)){ $('#sheet').hidden=true; current=null; } });
function frise(v){ /* Courbe d’apogée : montée, plateau, déclin, repère « Aujourd’hui ». */ const de=+v.de||0, ju=+v.jusqua||0; if(!de||!ju||ju<de) return '';
  const {ap,ps,pe}=plateau(v);
  const x0=de-2, x1=ju+1.5, a=Math.min(x0,Y-.5)-.3, b=Math.max(x1,Y+.5)+.3;
  const rot=Math.floor(b)-Math.ceil(a)>8, W=320,H=rot?170:150,L=14,R=14,T=30,B=rot?54:34, X=x=>L+(x-a)/(b-a)*(W-L-R), base=H-B, top=T+14;
  const ss=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
  const f=x=> x<=ps ? ss((x-x0)/(ps-x0)) : x<=pe ? 1 : 1-ss((x-pe)/(x1-pe));
  const Yp=x=>base-(top-T+ (base-top))*0+ -(base-top)*f(x)+0;
  let d=''; for(let i=0;i<=120;i++){ const x=a+(b-a)*i/120; d+=(i?'L':'M')+X(x).toFixed(1)+' '+Yp(x).toFixed(1); }
  const s=statut(v), fia=(v.expert&&v.expert.fiabilite||'').toLowerCase();
  const conf=fia.startsWith('haut')?['forte',3]:fia.startsWith('moy')?['moyenne',2]:fia.startsWith('faib')?['faible',1]:null;
  const bars=n=>`<svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true">${[0,1,2].map(i=>`<rect x="${i*5}" y="${8-i*4}" width="3" height="${4+i*4}" rx="1" fill="${i<n?'currentColor':'var(--line)'}"/>`).join('')}</svg>`;
  const yrs=[]; for(let y=Math.ceil(a);y<=Math.floor(b);y++) yrs.push(y); const cle=[de,ap,ju,Y];
  const tk=x=>`<line x1="${X(x)}" x2="${X(x)}" y1="${base}" y2="${base+4}" class="cb-ax"/>`+(rot?`<text transform="translate(${X(x)+3} ${base+8}) rotate(-60)" text-anchor="end" class="cb-y${cle.includes(x)?' cb-k':''}">${x}</text>`:`<text x="${X(x)}" y="${base+16}" text-anchor="middle" class="cb-y${cle.includes(x)?' cb-k':''}">${x}</text>`);
  return `<section class="cb" aria-label="Courbe d'apogée"><div class="cb-h"><h3>L’apogée</h3><span class="badge b-${s.k}">${s.t}</span></div>
  <svg viewBox="0 0 ${W} ${H}" class="cb-svg" role="img" aria-label="Montée jusqu'en ${Math.round(ps)}, plateau jusqu'en ${Math.round(pe)}, déclin jusqu'en ${ju}">
   <rect x="${X(ps)}" y="${T}" width="${X(pe)-X(ps)}" height="${base-T}" class="cb-pl"/>
   <line x1="${L}" x2="${W-R}" y1="${base}" y2="${base}" class="cb-ax"/>
   <path d="${d}" class="cb-c"/>
   <text x="${X(ps)-5}" y="${base-8}" text-anchor="end" class="cb-l">Montée</text>
   <text x="${(X(ps)+X(pe))/2}" y="${base-8}" text-anchor="middle" class="cb-l">Apogée</text>
   <text x="${X(pe)+5}" y="${base-8}" text-anchor="start" class="cb-l">Déclin</text>
   <line x1="${X(Y)}" x2="${X(Y)}" y1="${T-6}" y2="${base}" class="cb-now"/>
   <circle cx="${X(Y)}" cy="${Yp(Y)}" r="5" class="cb-dot"/>
   <text x="${X(Y)}" y="${T-12}" text-anchor="middle" class="cb-t">Aujourd’hui</text>
   ${yrs.map(tk).join('')}</svg>
  ${inTheo(v)?'':`<p style="margin:6px 0 0">${etapesHtml(v)}</p>`}<p class="note" style="margin:6px 0 2px">Prêt dès ${de} · apogée ${+v.apogee||ap+' (estimée)'} · jusqu’en ${ju}. Estimation indicative.</p>
  <p class="note cb-conf">${conf?bars(conf[1])+' Confiance '+conf[0]:'✎ Dates saisies à la main'}</p></section>`; }
function dl(rows){ const r=rows.filter(x=>x[1]!==''&&x[1]!==undefined&&x[1]!==null&&x[1]!==false); return r.length?`<dl>${r.map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`:'<p class="note">Non renseigné.</p>'; }
const pen=s=>`<button type="button" class="pen-s" data-pen="${s}" aria-label="Modifier">✎</button>`;
function openFiche(id){ const v=vins().find(x=>x.id===id); if(!v) return closeSheet(); current=id; const s=statut(v), e=v.expert, qq=encodeURIComponent([label(v),v.millesime].filter(Boolean).join(' '));
  const mem=degs().filter(d=>d.vinId===id).sort((a,b)=>String(b.date).localeCompare(a.date));
  openSheet(`<button class="pen" id="fPen" aria-label="Modifier ce vin" title="Modifier">✎</button><div class="fiche-h"><label class="ph" title="Photo de la bouteille">${okImg(v.photo)?`<img src="${esc(v.photo)}" alt="Étiquette">`:btl(v,true)}<input type="file" accept="image/*" id="fPhoto" hidden><span>${okImg(v.photo)?'Changer':'+ Photo'}</span></label><div><p class="note" style="margin:0">${dot(v)} ${esc((TY[v.type]||TY.rouge)[1])}${v.format?' · '+esc(v.format):''}</p><h2>${esc(label(v))}</h2><p style="margin:4px 0">${esc([v.millesime,v.appellation,v.region].filter(Boolean).join(' · '))}</p><span class="badge b-${s.k}">${esc(s.t)}</span> ${prixTag(v,true)}</div></div>
  <div class="stepper"><button class="qb big" data-q="-1" data-id="${esc(id)}" aria-label="Sortir une bouteille" ${+v.qte?'':'disabled'}>−</button><div style="text-align:center;flex:1"><span class="qte">${+v.qte||0}</span><br><span class="note">bouteille${(+v.qte||0)>1?'s':''} en cave</span></div><button class="qb big" data-q="1" data-id="${esc(id)}" aria-label="Ajouter une bouteille">+</button></div><p class="note" style="text-align:center;margin:-4px 0 8px">− quand vous en buvez une · + quand vous en rachetez · <button class="lnk" id="fNoter">sortir avec des notes</button></p>
  ${frise(v)}
  <div class="row"><button class="btn ghost" id="fEdit">Modifier</button><button class="btn ghost" id="fDup">Dupliquer</button><button class="btn" id="fExp">${e?'Mettre à jour la fiche Claude':'Fiche Claude'}</button></div>
  <fieldset><legend>Identité ${pen('id')}</legend>${dl([['Producteur',v.producteur],['Cépages',v.cepages],['Degré',v.degre?v.degre+' %':'']])}</fieldset>
  <fieldset><legend>Achat & provenance ${pen('achat')}</legend>${dl([['Lieu',v.lieuAchat],['Date',v.dateAchat],['Prix',v.prix?euro(v.prix):''],['Contact',v.contact],['Provenance',[v.provenance,v.deQui].filter(Boolean).join(' — ')],['Note',v.noteEntree]])}${v.provenance||v.deQui?'':`<button class="lnk" data-pen="prov">+ Ajouter la provenance (cadeau, de qui…)</button>`}</fieldset>
  <fieldset><legend>Gestion ${pen('gestion')}</legend>${dl([['Cave',v.cave],['Collection',inJulie(v)?'Vins de Julie — gardé pour elle, hors de ma cave'+(inGarde(v)?' · à conserver – ne pas boire':''):inGarde(v)?'À conserver – ne pas boire':theoTxt(v)],['Emplacement',v.emplacement],['À boire',[v.de&&'dès '+v.de,v.apogee&&'apogée '+v.apogee,v.jusqua&&'jusqu’en '+v.jusqua].filter(Boolean).join(' · ')],['Entrées',v.qteEntree],['Service',[v.temp,v.carafe].filter(Boolean).join(' — ')],['Accords',v.accords]])}</fieldset>
  <fieldset><legend>Dégustation ${pen('degus')}</legend>${dl([['Guide Hachette',(v.guideNote?GUIDE[v.guideNote]:'')+(v.guideCC?' ♥ coup de cœur':'')+(v.guideEdition?' (éd. '+v.guideEdition+')':'')],['Commentaire du Guide',v.guideComment],['Ma note',v.maNote?'★'.repeat(+v.maNote):''],['Mes commentaires',v.mesComments]])}</fieldset>
  ${e?`<div class="expert"><h3 style="font-size:24px">L’avis du caviste</h3><p class="note">Fiche du ${esc(e.date||'')}${e.fiabilite?' · fiabilité '+esc(e.fiabilite):''}</p>
   ${e.presentation?`<p>${esc(e.presentation)}</p>`:''}${e.avis?`<p><b>Ce qu’on en dit :</b> ${esc(e.avis)}</p>`:''}${e.degustation?`<p><b>En bouche :</b> ${esc(e.degustation)}</p>`:''}
   ${Array.isArray(e.accords)?`<p><b>Accords :</b> ${esc(e.accords.join(' · '))}</p>`:''}${e.aEviter?`<p><b>À éviter :</b> ${esc(e.aEviter)}</p>`:''}
   ${e.prix&&(e.prix.min||e.prix.max)?`<p><b>Prix moyen :</b> ${esc(e.prix.min)}–${esc(e.prix.max)} € ${e.prix.commentaire?'<span class="note">('+esc(e.prix.commentaire)+')</span>':''}</p>`:''}
   ${e.temperature||e.carafe?`<p><b>Service :</b> ${esc([e.temperature,e.carafe].filter(Boolean).join(' — '))}</p>`:''}</div>`:''}
  <div class="links"><span class="note">En ligne :</span><a href="https://www.wine-searcher.com/find/${qq}" target="_blank" rel="noopener">Prix (Wine-Searcher)</a><a href="https://www.vivino.com/search/wines?q=${qq}" target="_blank" rel="noopener">Avis (Vivino)</a><a href="https://www.google.com/search?q=${qq}+site%3Ahachette-vins.com" target="_blank" rel="noopener">Guide Hachette</a><a href="https://www.google.com/search?q=${qq}+accords+mets+vins" target="_blank" rel="noopener">Accords</a></div>
  <fieldset><legend>Mémoire gourmande</legend>${mem.length?mem.map(d=>`<div class="memo"><b>${esc(d.date)}</b> <small>${esc(motifTxt(d))}</small>${d.note?' '+'★'.repeat(+d.note):''}<br>${esc([d.quoi&&'sur '+d.quoi].filter(Boolean).join(', '))}${d.appreciation?`<br><small>${esc(d.appreciation)}</small>`:''}</div>`).join(''):'<p class="note">Aucune bouteille ouverte pour l’instant.</p>'}</fieldset>
  <button class="btn danger" id="fDel" style="margin-top:18px">Supprimer la fiche (erreur de saisie)</button>`);
  $('#fNoter').onclick=()=>openSortie(id);
  $('#fPhoto').onchange=async e=>{ const fl=e.target.files[0]; if(!fl) return; try{ await saveVin(id,{photo:await vignette(fl)}); toast('Photo enregistrée'); openFiche(id); }catch(er){ toast(er.message); } }; $('#fEdit').onclick=()=>openForm(v); $('#fPen').onclick=()=>openForm(v); document.querySelectorAll('#sb [data-pen]').forEach(b=>b.onclick=()=>openForm(v,'',b.dataset.pen));
  $('#fDup').onclick=()=>{ const c={...v}; delete c.id; delete c.creeLe; c.millesime=''; c.emplacement=''; openForm(c,'Dupliquer : changez le millésime, la quantité ou l’emplacement'); };
  $('#fExp').onclick=()=>openClaude([v]);
  $('#fDel').onclick=()=>{ const b=$('#fDel'); if(b.dataset.ok){ const before=JSON.parse(JSON.stringify(S.vins.find(x=>x.id===id))), dsv=S.degustations.filter(d=>d.vinId===id).map(d=>JSON.parse(JSON.stringify(d))); closeSheet(); delVin(id).then(()=>undoBar('Fiche supprimée',[['Annuler',async()=>{ const t=now(); const i=S.vins.findIndex(x=>x.id===id); S.vins[i]={...before,majLe:t}; for(const d of dsv){ const j=S.degustations.findIndex(x=>x.id===d.id); if(j>=0) S.degustations[j]={...d,majLe:t}; } await persist(); renderAll(); toast('Fiche restaurée'); }]])); } else { b.dataset.ok=1; b.textContent=`Oui, effacer définitivement la fiche${+v.qte?' et ses '+(+v.qte)+' bouteille'+(+v.qte>1?'s':''):''}`; const w=document.createElement('p'); w.className='warn'; w.textContent='Pour une bouteille bue, utilisez plutôt le bouton −. Supprimer efface la fiche entière et son historique.'; b.before(w); } }; }
function openSortie(id,degId){ const v=vins().find(x=>x.id===id); const g0=degId?(S.degustations.find(x=>x.id===degId)||{}):{};
  openSheet(`<h2 style="font-size:30px">${degId?'Noter cette bouteille':'Sortir une bouteille'}</h2><p class="lead">${esc(label(v))} ${esc(v.millesime||'')} — reste ${+v.qte||0}</p>
  <form id="sf" class="grid2"><label>Motif<select name="motif">${['Dégustée','Offerte','Repas chez','Vendue','Perdue (bouchonnée, cassée…)'].map(o=>`<option ${g0.motif===o?'selected':''}>${o}</option>`).join('')}</select></label>
  <label>Servi le<input type="date" name="date" value="${esc(g0.date||today())}"></label><label>Avec qui / à qui / chez qui<input name="qui" value="${esc(g0.qui||'')}"></label><label>Avec quoi<input name="quoi" placeholder="Le plat" value="${esc(g0.quoi||'')}"></label>
  <label style="grid-column:1/-1">Appréciation<textarea name="appreciation" placeholder="Comment était-il ? Prêt, fermé, à son sommet ?">${esc(g0.appreciation||'')}</textarea></label>
  <label>Note<select name="note"><option value="">—</option>${[1,2,3,4,5].map(n=>`<option value="${n}" ${+g0.note===n?'selected':''}>${'★'.repeat(n)}</option>`).join('')}</select></label>
  <div class="row" style="grid-column:1/-1"><button class="btn">Enregistrer</button><button type="button" class="btn sec" id="sBack">Annuler</button>${degId?'<button type="button" class="btn sec" id="sRet">↩ Remettre en cave</button>':''}</div>${degId?'<p class="note" style="grid-column:1/-1;margin:0">Pas finalement bue ? « Remettre en cave » annule cette sortie et rajoute la bouteille.</p>':''}</form>`);
  $('#sBack').onclick=()=>openFiche(id);
  if(degId) $('#sRet').onclick=async()=>{ if(!confirm('Remettre cette bouteille en cave et effacer cette sortie du journal ?')) return; await remettre(degId); openFiche(id); };
  $('#sf').onsubmit=async e=>{ e.preventDefault(); const d=Object.fromEntries(new FormData(e.target)); d.vinId=id; d.vin=label(v)+(v.millesime?' '+v.millesime:'');
    if(degId){ const g=S.degustations.find(x=>x.id===degId); if(g) Object.assign(g,d,{majLe:now()}); await persist(); }
    else { await addDeg(d); await saveVin(id,{qte:Math.max(0,(+v.qte||0)-1)}); }
    toast('Souvenir enregistré'); openFiche(id); }; }

/* ================= Formulaire ================= */
const inp=(k,l,v,t='text',x='')=>`<label>${l}<input name="${k}" type="${t}" value="${esc(v??'')}" ${t==='number'?'inputmode="decimal" step="any"':''} ${x}></label>`;
function openForm(v={},titre,sec){ v={type:'rouge',format:'75 cl',qte:1,cave:R().derniereCave||R().caves[0],...v}; const id=v.id;
  const prev=k=>[...new Set(vins().map(x=>x[k]).filter(Boolean))];
  openSheet(`<h2 style="font-size:30px">${id?'Modifier le vin':'Nouveau vin'}</h2>${titre?`<p class="lead">${esc(titre)}</p>`:''}
  <form id="vf"><label class="ph" style="justify-items:start">${okImg(v.photo)?`<img src="${esc(v.photo)}" alt="Étiquette">`:btl(v,true)}<input type="file" accept="image/*" id="vfPhoto" hidden><span>${okImg(v.photo)?'Changer la photo':'+ Photo de la bouteille (facultatif)'}</span></label><fieldset><legend id="s-id">Identité du vin</legend>
  <div class="types">${TYPES.map(t=>`<label><input type="radio" name="type" value="${t[0]}" ${v.type===t[0]?'checked':''}><span class="dot${t[3]?' eff':''}" style="background:${t[2]}"></span>${t[1]}</label>`).join('')}</div>
  <div class="grid2">${inp('nom','Nom du vin / domaine *',v.nom,'text','required list="dlNom"')}${inp('cuvee','Cuvée',v.cuvee)}${inp('millesime','Millésime',v.millesime,'number')}${inp('producteur','Producteur',v.producteur,'text','list="dlProd"')}
  ${inp('appellation','Appellation',v.appellation,'text','list="dlApp" id="fApp"')}${inp('region','Région / Pays',v.region,'text','id="fReg"')}${inp('cepages','Cépages',v.cepages)}
  <label>Format<select name="format">${FORMATS.map(x=>`<option ${x===v.format?'selected':''}>${x}</option>`).join('')}</select></label></div></fieldset>
  <datalist id="dlApp">${Object.keys(APP).map(a=>`<option value="${esc(a)}">`).join('')}</datalist>
  <datalist id="dlNom">${prev('nom').map(a=>`<option value="${esc(a)}">`).join('')}</datalist><datalist id="dlProd">${prev('producteur').map(a=>`<option value="${esc(a)}">`).join('')}</datalist>
  <fieldset><legend id="s-gestion">Gestion</legend><div class="grid2">${inp('qte','Quantité en cave',v.qte,'number','min="0"')}
  <label>Cave<input name="cave" list="dlc" value="${esc(v.cave||'')}"><datalist id="dlc">${R().caves.map(c=>`<option value="${esc(c)}">`).join('')}</datalist></label>${inp('emplacement','Emplacement (casier, rangée…)',v.emplacement)}<label style="display:flex;gap:8px;align-items:center;color:var(--ink);grid-column:1/-1"><input type="checkbox" name="theoX" ${inTheo(v)?'checked':''}> ✦ Réserver pour la cave de ${esc(theoR().prenom)}</label><label style="display:flex;gap:8px;align-items:center;color:var(--ink);grid-column:1/-1"><input type="checkbox" name="julieX" ${inJulie(v)?'checked':''}> Vin de Julie (gardé pour elle, hors de ma cave)</label><label style="display:flex;gap:8px;align-items:center;color:var(--ink);grid-column:1/-1"><input type="checkbox" name="garderX" ${inGarde(v)?'checked':''}> Bouteille à conserver – ne pas boire</label>
  ${inp('de','À boire à partir de',v.de,'number')}${inp('apogee','Apogée',v.apogee,'number')}${inp('jusqua','À boire jusqu’en',v.jusqua,'number')}</div></fieldset>
  <fieldset><legend id="s-achat">Achat</legend><div class="grid2">${inp('prix','Prix unitaire (€)',v.prix,'number')}${inp('dateAchat','Date d’achat',v.dateAchat||(id?'':today()),'date')}${inp('lieuAchat','Lieu d’achat',v.lieuAchat,'text','list="dlLieu"')}${inp('contact','Contact',v.contact)}</div>
  <datalist id="dlLieu">${prev('lieuAchat').map(a=>`<option value="${esc(a)}">`).join('')}</datalist></fieldset>
  <details id="s-degus" style="margin-top:14px" ${sec==='degus'?'open':''}><summary style="cursor:pointer;font-weight:600;min-height:44px;display:flex;align-items:center">Dégustation, Guide Hachette, service</summary>
  <div class="grid2" style="margin-top:10px"><label>Note du Guide<select name="guideNote">${Object.entries(GUIDE).map(([k,l])=>`<option value="${k}" ${(v.guideNote||'')===k?'selected':''}>${l}</option>`).join('')}</select></label>
  <label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" name="guideCC" ${v.guideCC?'checked':''}> ♥ Coup de cœur</label>${inp('guideEdition','Édition du Guide',v.guideEdition,'number')}
  <label>Ma note<select name="maNote"><option value="">—</option>${[1,2,3,4,5].map(n=>`<option value="${n}" ${+v.maNote===n?'selected':''}>${'★'.repeat(n)}</option>`).join('')}</select></label>
  ${inp('degre','Degré (%)',v.degre,'number')}${inp('temp','Température de service',v.temp)}${inp('carafe','Carafage',v.carafe)}${inp('accords','Accords',v.accords)}</div>
  <label style="margin-top:12px">Commentaires du Guide<textarea name="guideComment">${esc(v.guideComment||'')}</textarea></label>
  <label style="margin-top:12px">Mes commentaires<textarea name="mesComments">${esc(v.mesComments||'')}</textarea></label></details>
  <fieldset><legend id="s-prov">Provenance (facultatif)</legend><div class="grid2"><label>Comment je l’ai eu<select name="provenance">${['','Achat','Cadeau','Héritage','Échange','Gagné / concours','Autre'].map(o=>`<option value="${o}" ${(v.provenance||'')===o?'selected':''}>${o||'—'}</option>`).join('')}</select></label>${inp('deQui','De qui / où (ex. Marie, caviste de Lyon)',v.deQui)}</div><label>Petite note<input name="noteEntree" value="${esc(v.noteEntree||'')}" placeholder="Ex. pour mes 50 ans"></label></fieldset>
  <div class="row" style="margin-top:18px"><button class="btn">Enregistrer</button>${id?'':'<button type="button" class="btn sec" id="saveSim">Enregistrer et saisir un similaire</button>'}</div></form>`);
  $('#fApp').addEventListener('change',()=>{ const a=APP[$('#fApp').value.trim()]; if(!a) return; if(!$('#fReg').value) $('#fReg').value=a[0];
    if(!id&&!v.typeManuel){ const r=document.querySelector(`#vf [name=type][value="${a[1]}"]`); if(r) r.checked=true; } });
  document.querySelectorAll('#vf [name=type]').forEach(r=>r.addEventListener('change',()=>v.typeManuel=true));
  const go=async sim=>{ const fm=$('#vf'); if(!fm.reportValidity()) return; const d={};
    for(const el of fm.querySelectorAll('[name]')){ if(el.type==='radio'){ if(el.checked) d[el.name]=el.value; } else if(el.type==='checkbox') d[el.name]=el.checked; else if(el.type==='number') d[el.name]=num(el.value); else d[el.name]=el.value.trim(); }
    d.julie=d.julieX?true:null; delete d.julieX; d.garder=d.garderX?true:null; delete d.garderX; d.theo=d.julie?false:((d.theoX===theoDef(d))?null:d.theoX); delete d.theoX; d.qte=Math.max(0,parseInt(d.qte)||0); if(v.photo) d.photo=v.photo; if(!id){ d.qteEntree=d.qte; if(v.photo) d.photo=v.photo; if(v.expert) d.expert=v.expert; }
    if(d.cave&&!R().caves.includes(d.cave)) R().caves.push(d.cave); if(R().derniereCave!==d.cave){ R().derniereCave=d.cave; R().majLe=now(); }
    const nid=await saveVin(id,d); toast(id?'Fiche mise à jour':'Vin ajouté à la cave');
    if(sim){ const c={...d}; delete c.photo; delete c.expert; delete c.theo; delete c.julie; delete c.garder; c.millesime=''; c.qte=1; c.emplacement=''; openForm(c,'Même vin : changez le millésime, la quantité ou l’emplacement'); } else openFiche(nid); };
  $('#vf').onsubmit=e=>{ e.preventDefault(); go(false); };
  if(sec){ const t=$('#s-'+sec); if(t) setTimeout(()=>{ t.scrollIntoView({block:'start',behavior:'smooth'}); const f=(t.closest('fieldset,details')||t).querySelector('input,select,textarea'); if(f&&sec!=='degus') f.focus({preventScroll:true}); },60); }
  $('#vfPhoto').onchange=async e=>{ const fl=e.target.files[0]; if(!fl) return; try{ v.photo=await vignette(fl); const ph=e.target.closest('.ph'); ph.querySelector('img,svg').outerHTML=`<img src="${v.photo}" alt="">`; ph.querySelector('span').textContent='Changer la photo'; }catch(er){ toast(er.message); } }; const s=$('#saveSim'); if(s) s.onclick=()=>go(true); }

/* ================= Photo ================= */
/* Retouche automatique de l'étiquette : redressement, recadrage 3:4 sur l'étiquette, balance des blancs, lumière, contraste, netteté. */
function vignette(file){ return new Promise((ok,ko)=>{ const url=URL.createObjectURL(file), img=new Image();
  img.onload=()=>{ URL.revokeObjectURL(url); try{ ok(retoucheEtiquette(img)); }catch(e){ const m=480, s=Math.min(1,m/Math.max(img.width,img.height)), c=document.createElement('canvas'); c.width=Math.round(img.width*s); c.height=Math.round(img.height*s); c.getContext('2d').drawImage(img,0,0,c.width,c.height); ok(c.toDataURL('image/jpeg',.8)); } };
  img.onerror=()=>ko(new Error('Image illisible')); img.src=url; }); }
function retoucheEtiquette(img,larg=600){
  const OW=larg, OH=Math.round(larg*4/3), W0=img.naturalWidth||img.width, H0=img.naturalHeight||img.height;
  // 1. petite image d'analyse
  const k=Math.min(1,260/Math.max(W0,H0)), w=Math.max(8,Math.round(W0*k)), h=Math.max(8,Math.round(H0*k));
  const a=document.createElement('canvas'); a.width=w; a.height=h; const ax=a.getContext('2d',{willReadFrequently:true}); ax.drawImage(img,0,0,w,h);
  const d=ax.getImageData(0,0,w,h).data, g=new Float32Array(w*h);
  for(let i=0;i<w*h;i++) g[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];
  // 2. inclinaison : bords horizontaux (lignes de texte, bords d'étiquette), profil le plus net entre -6° et +6°
  const ex=[],ey=[],ew=[];
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){ const gy=g[(y+1)*w+x]-g[(y-1)*w+x], gx=g[y*w+x+1]-g[y*w+x-1]; if(Math.abs(gy)>40&&Math.abs(gy)>2*Math.abs(gx)){ ex.push(x-w/2); ey.push(y-h/2); ew.push(Math.abs(gy)); } }
  const score=t=>{ const r=t*Math.PI/180, c=Math.cos(r), s=Math.sin(r), n=h*2, b=new Float32Array(n); for(let i=0;i<ex.length;i++){ const yy=Math.round(ey[i]*c-ex[i]*s+h); if(yy>=0&&yy<n) b[yy]+=ew[i]; } let q=0; for(const v of b) q+=v*v; return q; };
  let ang=0; if(ex.length>150){ const s0=score(0); let best=s0; for(let t=-6;t<=6.01;t+=.5){ const q=score(t); if(q>best){best=q;ang=t;} } if(best<s0*1.08||Math.abs(ang)<.75) ang=0; }
  // 3. image redressée (agrandie juste assez pour cacher les coins), puis zone claire et peu saturée = étiquette
  const rad=-ang*Math.PI/180, cs=Math.abs(Math.cos(rad)), sn=Math.abs(Math.sin(rad));
  const Z=ang?Math.max(cs+sn*h/w, cs+sn*w/h):1;
  const b=document.createElement('canvas'); b.width=w; b.height=h; const bx=b.getContext('2d',{willReadFrequently:true});
  bx.translate(w/2,h/2); bx.rotate(rad); bx.scale(Z,Z); bx.drawImage(img,-w/2,-h/2,w,h);
  const e=bx.getImageData(0,0,w,h).data, m=new Uint8Array(w*h);
  for(let i=0;i<w*h;i++){ const R=e[i*4],G=e[i*4+1],B=e[i*4+2], mx=Math.max(R,G,B), mn=Math.min(R,G,B); m[i]=(mx>140&&(mx-mn)<mx*.35)?1:0; }
  const col=new Float32Array(w), row=new Float32Array(h);
  for(let x=0;x<w;x++){ let s=0; for(let y=Math.round(h*.2);y<h*.8;y++) s+=m[y*w+x]; col[x]=s/(h*.6); }
  const run=(arr,n,lim)=>{ let c=Math.floor(n/2); if(arr[c]<lim){ let bi=-1,bv=0; for(let i=Math.round(n*.3);i<n*.7;i++) if(arr[i]>bv){bv=arr[i];bi=i;} if(bv<lim) return null; c=bi; } let a0=c,a1=c; while(a0>0&&arr[a0-1]>=lim*.7) a0--; while(a1<n-1&&arr[a1+1]>=lim*.7) a1++; return [a0,a1]; };
  let box=null; const cx=run(col,w,.45);
  if(cx){ for(let y=0;y<h;y++){ let s=0; for(let x=cx[0];x<=cx[1];x++) s+=m[y*w+x]; row[y]=s/(cx[1]-cx[0]+1); } const cy=run(row,h,.4); if(cy) box=[cx[0],cy[0],cx[1]-cx[0]+1,cy[1]-cy[0]+1]; }
  if(box&&(box[2]*box[3]<.12*w*h||box[2]<.4*w||box[2]>.85*w)) box=null;
  // 4. cadre 3:4 autour de l'étiquette (marge 4 %), sinon cadre 3:4 centré
  let X0=0,Y0=0,CW=w,CH=h;
  if(box&&box[2]*box[3]<.82*w*h){ const mx=box[2]*.04, my=box[3]*.04; X0=box[0]-mx; Y0=box[1]-my; CW=box[2]+2*mx; CH=box[3]+2*my; }
  const ccx=X0+CW/2, ccy=Y0+CH/2; if(CW/CH<.75) CW=CH*.75; else CH=CW/.75; if(CW>w){CW=w;CH=w/.75;} if(CH>h){CH=h;CW=h*.75;}
  X0=Math.min(Math.max(0,ccx-CW/2),w-CW); Y0=Math.min(Math.max(0,ccy-CH/2),h-CH);
  // 5. rendu pleine qualité : même transformation, appliquée à l'image d'origine
  const o=document.createElement('canvas'); o.width=OW; o.height=OH; const ox=o.getContext('2d',{willReadFrequently:true});
  ox.imageSmoothingQuality='high'; const sc=OW/CW;
  ox.setTransform(sc,0,0,sc,-X0*sc,-Y0*sc); ox.translate(w/2,h/2); ox.rotate(rad); ox.scale(Z,Z); ox.drawImage(img,-w/2,-h/2,w,h); ox.setTransform(1,0,0,1,0,0);
  const id=ox.getImageData(0,0,OW,OH), p=id.data, N=OW*OH;
  // 6. balance des blancs sur le papier de l'étiquette (corrigée à 70 % pour garder les papiers crème)
  const vals=new Uint8Array(N); for(let i=0;i<N;i++) vals[i]=Math.max(p[i*4],p[i*4+1],p[i*4+2]);
  const hist=new Uint32Array(256); for(const v of vals) hist[v]++; const pct=q=>{ let c=0; for(let v=0;v<256;v++){ c+=hist[v]; if(c>=q*N) return v; } return 255; };
  const v70=pct(.7); let sr=0,sg=0,sb=0,nn=0;
  for(let i=0;i<N;i++){ const R=p[i*4],G=p[i*4+1],B=p[i*4+2],mx=vals[i],mn=Math.min(R,G,B); if(mx>=v70&&mx>60&&(mx-mn)<mx*.28){ sr+=R; sg+=G; sb+=B; nn++; } }
  let gr=1,gg=1,gb=1; if(nn>N*.01){ sr/=nn; sg/=nn; sb/=nn; const gm=(sr+sg+sb)/3; gr=1+.7*(gm/sr-1); gg=1+.7*(gm/sg-1); gb=1+.7*(gm/sb-1); }
  // 7. niveaux (0,8 % – 99,3 %), légère courbe en S, saturation +8 %
  const h2=new Uint32Array(256); for(let i=0;i<N;i++){ h2[Math.min(255,Math.round(p[i*4]*gr))]++; h2[Math.min(255,Math.round(p[i*4+1]*gg))]++; h2[Math.min(255,Math.round(p[i*4+2]*gb))]++; }
  const pc=q=>{ let c=0; for(let v=0;v<256;v++){ c+=h2[v]; if(c>=q*3*N) return v; } return 255; }; const lo=pc(.008), hi=Math.max(lo+40,pc(.993));
  const lut=new Uint8ClampedArray(256); for(let v=0;v<256;v++){ let x=Math.min(1,Math.max(0,(v-lo)/(hi-lo))); x=x+.25*x*(1-x)*(2*x-1); lut[v]=Math.round(250*x); }
  for(let i=0;i<N;i++){ const R=lut[Math.min(255,Math.round(p[i*4]*gr))],G=lut[Math.min(255,Math.round(p[i*4+1]*gg))],B=lut[Math.min(255,Math.round(p[i*4+2]*gb))], L=(R+G+B)/3; p[i*4]=L+(R-L)*1.08; p[i*4+1]=L+(G-L)*1.08; p[i*4+2]=L+(B-L)*1.08; }
  // 8. netteté (masque flou léger)
  const src=new Uint8ClampedArray(p);
  for(let y=1;y<OH-1;y++) for(let x=1;x<OW-1;x++){ const i=(y*OW+x)*4; for(let c=0;c<3;c++){ const s=src[i+c-4]+src[i+c+4]+src[i+c-OW*4]+src[i+c+OW*4]; p[i+c]=src[i+c]*1.6-s*.15; } }
  ox.putImageData(id,0,0); return o.toDataURL('image/jpeg',.8);
}

/* ================= Claude (hors appli) ================= */
const SCHEMA='{"fiches":[{"id":"identifiant reçu","presentation":"2-3 phrases sur le domaine, l’appellation, le style","avis":"synthèse de ce qu’en disent guides et critiques, sans inventer de note précise","degustation":"profil attendu pour ce millésime","accords":["4 à 6 plats précis"],"aEviter":"accords à éviter","prix":{"min":0,"max":0,"commentaire":"prix public moyen constaté en France"},"garde":{"de":0,"apogee":0,"jusqua":0},"temperature":"ex. 15-16 °C","carafe":"conseil","fiabilite":"haute, moyenne ou faible"}]}';
function demande(L){ return `Tu es caviste et œnologue français expert, dans l'esprit du Guide Hachette des Vins. Nous sommes en ${Y}. Si tu peux chercher sur le web, vérifie les avis et les prix actuels.
Pour chacun des vins ci-dessous, rédige une fiche. Tiens compte du format pour la garde.
Vins : ${JSON.stringify(L.map(v=>({id:v.id,vin:label(v),producteur:v.producteur||'',millesime:v.millesime||'',couleur:(TY[v.type]||[])[1],appellation:v.appellation||'',region:v.region||'',cepages:v.cepages||'',format:v.format||''})))}
Réponds UNIQUEMENT par ce JSON, sans texte autour :
${SCHEMA}`; }
function openClaude(L){ if(!L.length){ toast('Toutes vos fiches sont déjà complètes'); return; }
  const txt=demande(L);
  openSheet(`<h2 style="font-size:30px">Compléter avec Claude</h2>
  <ol class="guide"><li>Copiez la demande (${L.length} vin${L.length>1?'s':''}).</li><li>Collez-la dans Claude (application ou claude.ai).</li><li>Copiez la réponse de Claude et collez-la ci-dessous.</li></ol>
  <pre class="prompt">${esc(txt)}</pre><div class="row"><button class="btn sec" id="cCopy">Copier la demande</button><a class="btn ghost" href="https://claude.ai/new" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center">Ouvrir Claude</a></div>
  <label style="margin-top:14px">Réponse de Claude<textarea id="cRep" placeholder='{"fiches":[ … ]}'></textarea></label>
  <button class="btn" id="cGo" style="margin-top:10px">Enregistrer les fiches</button>`);
  $('#cCopy').onclick=async()=>{ try{ await navigator.clipboard.writeText(txt); toast('Demande copiée'); }catch(e){ toast('Copie impossible : sélectionnez le texte'); } };
  $('#cGo').onclick=async()=>{ try{ const n=await importerFiches($('#cRep').value); toast(n+' fiche(s) enregistrée(s)'); L.length===1?openFiche(L[0].id):closeSheet(); }catch(e){ toast('Réponse illisible : collez tout le JSON'); } }; }
async function importerFiches(t){ const a=t.indexOf('{'), b=t.lastIndexOf('}'); const j=JSON.parse(t.slice(a,b+1)); const L=Array.isArray(j.fiches)?j.fiches:[j]; let n=0;
  for(const x of L){ const v=S.vins.find(y=>y.id===x.id&&!y.supprime); if(!v) continue; const {id,...e}=x; e.date=today();
    const u={expert:e}; if(e.garde&&!v.de){ u.de=num(e.garde.de); u.apogee=num(e.garde.apogee); u.jusqua=num(e.garde.jusqua); }
    if(!v.temp&&e.temperature) u.temp=e.temperature; if(!v.carafe&&e.carafe) u.carafe=e.carafe; if(!v.accords&&Array.isArray(e.accords)) u.accords=e.accords.join(', ');
    Object.assign(v,u,{majLe:now()}); n++; }
  await persist(); renderAll(); return n; }

/* ================= Fichiers ================= */
const COLS=['nom','cuvee','millesime','type','producteur','appellation','region','cepages','format','degre','cave','emplacement','qte','prix','dateAchat','lieuAchat','contact','de','apogee','jusqua','guideNote','guideCC','guideEdition','guideComment','maNote','mesComments','temp','carafe','accords','noteEntree','provenance','deQui'];
const ENTETES={nom:'Nom',cuvee:'Cuvée',millesime:'Millésime',type:'Couleur',producteur:'Producteur',appellation:'Appellation',region:'Région',cepages:'Cépages',format:'Format',degre:'Degré',cave:'Cave',emplacement:'Emplacement',qte:'Quantité',prix:'Prix',dateAchat:'Date achat',lieuAchat:'Lieu achat',contact:'Contact',de:'Boire dès',apogee:'Apogée',jusqua:'Boire jusqu’en',guideNote:'Note Guide',guideCC:'Coup de cœur',guideEdition:'Édition Guide',guideComment:'Commentaire Guide',maNote:'Ma note',mesComments:'Mes commentaires',temp:'Température',carafe:'Carafage',accords:'Accords',noteEntree:'Note',provenance:'Provenance',deQui:'De qui / où'};
const cell=x=>{ x=x===undefined||x===null||x===false?'':x===true?'oui':String(x); return /[";\n\r]/.test(x)?'"'+x.replace(/"/g,'""')+'"':x; };
function csv(){ return [COLS.map(k=>ENTETES[k]).join(';'),...vins().map(v=>COLS.map(k=>k==='type'?(TY[v[k]]||[])[1]:k==='guideNote'?(v[k]?GUIDE[v[k]]:''):v[k]).map(cell).join(';'))].join('\n'); }
function parseCsv(t){ t=t.replace(/^﻿/,''); const sep=(t.split('\n')[0].match(/;/g)||[]).length>=(t.split('\n')[0].match(/,/g)||[]).length?';':','; const rows=[]; let row=[],c='',q=false;
  for(let i=0;i<t.length;i++){ const ch=t[i]; if(q){ if(ch==='"'){ if(t[i+1]==='"'){c+='"';i++;} else q=false; } else c+=ch; }
    else if(ch==='"') q=true; else if(ch===sep){ row.push(c); c=''; } else if(ch==='\n'||ch==='\r'){ if(ch==='\r'&&t[i+1]==='\n') i++; row.push(c); rows.push(row); row=[]; c=''; } else c+=ch; }
  if(c||row.length){ row.push(c); rows.push(row); } return rows.filter(r=>r.some(x=>x.trim())); }
const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z]/g,'');
async function importCsv(file){ const rows=parseCsv(await file.text()); if(rows.length<2) throw new Error('Tableau vide');
  const idx={}; rows[0].forEach((h,i)=>{ const n=norm(h); const k=COLS.find(c=>norm(c)===n||norm(ENTETES[c])===n); if(k) idx[k]=i; });
  if(idx.nom===undefined) throw new Error('Colonne « Nom » introuvable');
  const tyByLabel=Object.fromEntries(TYPES.map(t=>[norm(t[1]),t[0]])), gByLabel=Object.fromEntries(Object.entries(GUIDE).map(([k,l])=>[l,k]));
  let n=0;
  for(const r of rows.slice(1)){ const g=k=>idx[k]!==undefined?(r[idx[k]]||'').trim():''; if(!g('nom')) continue;
    const v={}; for(const k of COLS){ const x=g(k); if(x==='') continue; v[k]=['millesime','degre','qte','prix','de','apogee','jusqua','guideEdition','maNote'].includes(k)?num(x):x; }
    v.type=tyByLabel[norm(v.type||'')]||TY[v.type]&&v.type||(APP[v.appellation]||[])[1]||'rouge';
    if(!v.region&&APP[v.appellation]) v.region=APP[v.appellation][0];
    v.guideNote=gByLabel[v.guideNote]??(GUIDE[v.guideNote]!==undefined?v.guideNote:''); v.guideCC=/^(oui|1|x|true|vrai|♥)/i.test(String(v.guideCC||''));
    v.qte=Math.max(0,parseInt(v.qte)||1); v.qteEntree=v.qte; if(!FORMATS.includes(v.format)) v.format='75 cl'; if(!v.cave) v.cave=R().caves[0];
    if(!R().caves.includes(v.cave)){ R().caves.push(v.cave); R().majLe=now(); }
    const t=now(); S.vins.push({id:uid(),creeLe:t,majLe:t,...v}); n++; }
  await persist(); renderAll(); return n; }
function telecharger(nom, texte, type){ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([texte],{type})); a.download=nom; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000); }

/* ================= Navigation et événements ================= */
const VIEWS=['cave','boire','ajout','journal','reglages'];
function show(v){ if(retourEnCours){ retourEnCours.then(()=>show(v)); return; } if(!VIEWS.includes(v)) v='cave'; document.querySelectorAll('.view').forEach(s=>s.classList.toggle('on',s.id==='v-'+v)); document.querySelectorAll('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.v===v)); if(!location.hash) history.replaceState(null,'','#'+v); else if(location.hash!=='#'+v) history.pushState(null,'','#'+v); scrollTo(0,0); if(v==='boire') occasion(); }
document.querySelector('.tabs').onclick=e=>{ const b=e.target.closest('button'); if(b) show(b.dataset.v); };
addEventListener('hashchange',()=>show(location.hash.slice(1)));
document.addEventListener('click',e=>{ const q=e.target.closest('.qb[data-q]'); if(q){ e.stopPropagation(); if(!q.disabled) quick(q.dataset.id,+q.dataset.q); return; } const c=e.target.closest('.card[data-id]'); if(c) openFiche(c.dataset.id); });
document.addEventListener('keydown',e=>{ if(e.key==='Enter'&&e.target.matches&&e.target.matches('.card[data-id]')) openFiche(e.target.dataset.id); });
$('#xs').onclick=closeSheet; $('#sheet').onclick=e=>{ if(e.target.id==='sheet') closeSheet(); };
addEventListener('keydown',e=>{ if(e.key==='Escape'&&!$('#sheet').hidden) closeSheet(); });
$('#q').oninput=()=>{ show('cave'); renderCave(); }; $('#tri').onchange=renderCave;
$('#tForm').onclick=()=>openForm();
$('#tClaude').onclick=()=>openClaude(vins().filter(v=>!v.expert));
$('#photo').onchange=async e=>{ const fl=e.target.files[0]; e.target.value=''; if(!fl) return; try{ openForm({photo:await vignette(fl)},'Photo ajoutée : complétez la fiche'); }catch(er){ toast(er.message); } };
$('#csvF').onchange=async e=>{ const fl=e.target.files[0]; e.target.value=''; if(!fl) return; try{ const n=await importCsv(fl); $('#ajRes').innerHTML=`<p class="warn">${n} vin(s) importé(s).</p>`; toast(n+' vin(s) importé(s)'); }catch(er){ $('#ajRes').innerHTML=`<p class="warn">${esc(er.message)}</p>`; } };
$('#modele').onclick=()=>telecharger('modele-ma-cave.csv','﻿'+COLS.map(k=>ENTETES[k]).join(';')+'\nDomaine Bernard Baudry;Les Grézeaux;2019;Rouge;Bernard Baudry;Chinon;Loire, France;Cabernet franc;75 cl;13;Cave principale;Casier B2;6;18;2024-03-10;Cave du marché;;2023;2027;2032;★★;non;;;;;15-16 °C;1 h en carafe;Agneau, volaille rôtie\n','text/csv');
$('#goOcc').onclick=occasion; $('#plat').onkeydown=e=>{ if(e.key==='Enter') occasion(); };
$('#addCave').onclick=async()=>{ const c=$('#newCave').value.trim(); if(c&&!R().caves.includes(c)){ R().caves.push(c); $('#newCave').value=''; await saveR(); toast('Cave ajoutée'); } };
$('#cavesList').onclick=async e=>{ const b=e.target.closest('[data-c]'); if(!b) return; if(R().caves.length<2){ toast('Gardez au moins une cave'); return; } R().caves=R().caves.filter(c=>c!==b.dataset.c); await saveR(); };
$('#saveS').onclick=async()=>{ R().budget=num($('#sBudget').value)||15; R().exception=num($('#sExc').value)||40; await saveR(); toast('Réglages enregistrés'); };
$('#cid').onchange=()=>{ localStorage.setItem('mc_cid',$('#cid').value.trim()); toast('Identifiant enregistré'); };
const gErr=e=>{ $('#gMsg').textContent=e.message; Sync.status('err','Drive : erreur'); };
$('#gConn').onclick=()=>{ localStorage.setItem('mc_cid',$('#cid').value.trim()); Sync.connect().then(()=>toast('Google Drive relié')).catch(gErr); };
$('#gSync').onclick=()=>{ (Sync.valid()?Sync.sync():Sync.connect()).catch(gErr); };
$('#syncBtn').onclick=()=>{ if(!Sync.cid()){ show('reglages'); return; } (Sync.valid()?Sync.sync():Sync.connect()).catch(gErr); };
$('#gSheet').onclick=async()=>{ try{ const u=await Sync.sheet(); $('#gMsg').innerHTML=`Copie créée : <a href="${esc(u)}" target="_blank" rel="noopener">ouvrir dans Google Sheets</a>`; }catch(e){ gErr(e); } };
$('#dJson').onclick=()=>{ telecharger(`ma-cave-sauvegarde-${today()}.json`,JSON.stringify(payload()),'application/json'); $('#fMsg').textContent='Sauvegarde téléchargée.'; };
$('#dCsv').onclick=()=>telecharger(`ma-cave-${today()}.csv`,'﻿'+csv(),'text/csv');
$('#share').onclick=async()=>{ const fl=new File([JSON.stringify(payload())],`ma-cave-sauvegarde-${today()}.json`,{type:'application/json'});
  if(navigator.canShare&&navigator.canShare({files:[fl]})){ try{ await navigator.share({files:[fl],title:'Sauvegarde Ma Cave'}); }catch(e){} } else $('#fMsg').textContent='Le partage de fichier n’est pas disponible ici : utilisez « Sauvegarde complète ».'; };
$('#impF').onchange=async e=>{ const fl=e.target.files[0]; e.target.value=''; if(!fl) return;
  try{ const j=JSON.parse(await fl.text()); if(!Array.isArray(j.vins)&&!j.photos&&!j.photosRetouchees) throw new Error('Fichier non reconnu');
    const t=now(); (j.vins||[]).forEach(v=>{ if(!v.majLe) v.majLe=t; }); (j.degustations||[]).forEach(d=>{ if(!d.majLe) d.majLe=t; });
    const avant=vins().length; const nph=merge(j)||0; await persist(); renderAll(); Sync.schedule&&Sync.schedule(); $('#fMsg').textContent=`Fusion faite : ${vins().length-avant} nouveau(x) vin(s)${nph?', '+nph+' photo(s)':''}, fiches plus récentes mises à jour.`; }
  catch(er){ $('#fMsg').textContent='Restauration impossible : '+er.message; } };
addEventListener('online',()=>Sync.sync());
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible'){ const l=localStorage.getItem('mc_last'); if(!l||Date.now()-new Date(l)>60000) Sync.sync(); } });
/* Reconnexion Google automatique : l'accès Drive expire chaque heure et Google exige un toucher pour le renouveler.
   On profite donc du premier toucher n'importe où dans l'appli (au plus une fois toutes les 2 minutes), sans bouton à chercher. */
let autoCo=0;
document.addEventListener('click',e=>{ if(e.target.closest('#syncBtn,#gSync')||Sync.valid()||!Sync.cid()||!localStorage.getItem('mc_linked')||!navigator.onLine||Sync.busy) return; if(Date.now()-autoCo<120000) return; autoCo=Date.now(); Sync.connect().catch(()=>{}); },true);

/* ================= Démarrage ================= */
(async()=>{
  try{ await idb.open(); const st=await idb.get('state'); if(st) S={vins:st.vins||[],degustations:st.degustations||[],reglages:{...DEF_R,...(st.reglages||{})}}; }
  catch(e){ $('#alerte').innerHTML='<p class="warn">Stockage indisponible sur ce navigateur (navigation privée ?) : rien ne sera conservé.</p>'; }
  if(navigator.storage&&navigator.storage.persist) navigator.storage.persist().catch(()=>{});
  if(!R().seuils2){ if(+R().exception===40) R().exception=30; R().seuils2=1; }
  if(normCaves()) await idb.set('state',S).catch(()=>{});
  Sync.restore(); show(location.hash.slice(1)||'cave'); renderAll(); Sync.sync();
  if(Sync.cid()&&localStorage.getItem('mc_linked')&&!Sync.valid()) Sync.loadGis().catch(()=>{}); // Google prêt d'avance : le premier toucher reconnecte sans attendre
  if('serviceWorker' in navigator && location.protocol==='https:') navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
}
