/* Startplatz suchen – weltweit: Ortsname (Open-Meteo-Ortssuche, GeoNames; Ersatz meteoblue über den Zwischenserver),
   Koordinaten in allen gängigen Formaten (Dezimal, Grad/Min/Sek, Schweizer LV95/LV03, UTM), Karte, Favoriten. */
(function(){
'use strict';
const W=window.BW,B=window.B,SET=W.SET,esc=s=>W.esc(s),$=s=>document.querySelector(s);
SET.favs=Array.isArray(SET.favs)?SET.favs:[];SET.recent=Array.isArray(SET.recent)?SET.recent:[];

/* ---------- Koordinaten lesen ---------- */
function swiss(E,N){if(E<1e6){E+=2e6;N+=1e6}const y=(E-2600000)/1e6,x=(N-1200000)/1e6;
  const lon=2.6779094+4.728982*y+0.791484*y*x+0.1306*y*x*x-0.0436*y*y*y,lat=16.9023892+3.238272*x-0.270978*y*y-0.002528*x*x-0.0447*y*y*x-0.0140*x*x*x;return[lat*100/36,lon*100/36]}
function utm(z,north,E,N){const a=6378137,f=1/298.257223563,k0=0.9996,e2=f*(2-f),ep=e2/(1-e2),x=E-500000,y=north?N:N-1e7,M=y/k0,mu=M/(a*(1-e2/4-3*e2*e2/64-5*e2**3/256)),e1=(1-Math.sqrt(1-e2))/(1+Math.sqrt(1-e2));
  const p=mu+(3*e1/2-27*e1**3/32)*Math.sin(2*mu)+(21*e1*e1/16-55*e1**4/32)*Math.sin(4*mu)+(151*e1**3/96)*Math.sin(6*mu),C=ep*Math.cos(p)**2,T=Math.tan(p)**2,Nn=a/Math.sqrt(1-e2*Math.sin(p)**2),R=a*(1-e2)/Math.pow(1-e2*Math.sin(p)**2,1.5),D=x/(Nn*k0);
  const lat=p-(Nn*Math.tan(p)/R)*(D*D/2-(5+3*T+10*C-4*C*C-9*ep)*D**4/24+(61+90*T+298*C+45*T*T-252*ep-3*C*C)*D**6/720),lon=(D-(1+2*T+C)*D**3/6+(5-2*C+28*T-3*C*C+8*ep+24*T*T)*D**5/120)/Math.cos(p);
  return[lat*180/Math.PI,(z-1)*6-180+3+lon*180/Math.PI]}
function parseCoord(s){s=String(s||'').trim();if(!s)return null;const t=s.replace(/[’'ʼ]/g,'');let m,ll=null,fmt='';
  if((m=t.match(/^(\d{1,2})\s*([C-HJ-NP-X])\s+(\d{5,7}(?:\.\d+)?)\s*(?:m?\s*E)?[\s,;]+(\d{6,8}(?:\.\d+)?)\s*(?:m?\s*N)?$/i))){ll=utm(+m[1],m[2].toUpperCase()>='N',+m[3],+m[4]);fmt='UTM'}
  else if((m=t.match(/^(\d{6,7}(?:\.\d+)?)\s*[\/,;\s]\s*(\d{6,7}(?:\.\d+)?)$/))){let E=+m[1],N=+m[2];if(N>E){const q=E;E=N;N=q}
    if((E>2.4e6&&E<2.9e6&&N>1.0e6&&N<1.35e6)||(E>4.5e5&&E<9e5&&N>5e4&&N<3.5e5)){ll=swiss(E,N);fmt=E>1e6?'LV95':'LV03'}}
  else if((m=s.match(/^(-?\d+(?:[.,]\d+)?)\s*°?\s*([NS])[\s,;]+(-?\d+(?:[.,]\d+)?)\s*°?\s*([EWO])$/i))){ll=[+m[1].replace(',','.')*(/S/i.test(m[2])?-1:1),+m[3].replace(',','.')*(/W/i.test(m[4])?-1:1)];fmt='Grad'}
  else if(/\d/.test(s)&&!/[a-df-mp-z]{3,}/i.test(s.replace(/[NSEWO°'"″′]/gi,''))){const v=W.parseLL(s);if(v){ll=v;fmt=/°/.test(s)?'Grad/Min/Sek':'Dezimal'}}
  if(!ll||!isFinite(ll[0])||!isFinite(ll[1])||Math.abs(ll[0])>90||Math.abs(ll[1])>180)return null;return{lat:+ll[0].toFixed(5),lon:+ll[1].toFixed(5),fmt}}

/* ---------- Orte suchen ---------- */
const J=raw=>B.extractJSON(raw&&raw.rawHtml!=null?raw.rawHtml:raw);
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]/g,'');
function lev(a,b){const d=[];for(let i=0;i<=a.length;i++){d[i]=[i];for(let j=1;j<=b.length;j++)d[i][j]=i?Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1)):j}return d[a.length][b.length]}
const omRow=r=>({n:r.name,lat:+r.latitude,lon:+r.longitude,elev:r.elevation,tz:r.timezone,sub:[r.admin2&&r.admin2!==r.name?r.admin2:null,r.admin1,r.country].filter(Boolean).join(', '),src:'Open-Meteo'});
/* Abruf: ausserhalb von Claude direkt (Open-Meteo erlaubt Browser-Abrufe), sonst bzw. als Ersatz über Zwischenserver/Connector */
const inClaude=()=>!!(window.claude&&window.claude.use);
async function getJ(url){let err=null;
  if(!inClaude()){try{const r=await fetch(url);const t=await r.text();if(r.ok){const j=JSON.parse(t);if(j&&!j.error)return j;err=j&&(j.reason||j.error_message)}else err='HTTP '+r.status}catch(e){err=String(e&&e.message||e)}}
  const j=J(await W.scrape(url,30*864e5,'Ortssuche für einen Ballon-Startplatz'));if(!j)throw new Error('Antwort der Ortssuche nicht lesbar'+(err?' ('+err+')':''));
  if(j.error&&!j.results)throw new Error('Ortssuche: '+(j.reason||j.error_message||'Fehler'));return j}
async function omSearch(q,n){const j=await getJ('https://geocoding-api.open-meteo.com/v1/search?'+B.qs({name:q,count:n||10,language:'de',format:'json'}));return((j&&j.results)||[]).map(omRow)}
async function mbSearch(q){if(inClaude()||!(await W.proxyOK()))return[];try{const j=J(await W.scrape('https://www.meteoblue.com/de/server/search/query3?'+B.qs({query:q,itemsPerPage:10,apikey:'@server'}),30*864e5,'Ortssuche'));
  return((j&&j.results)||[]).map(r=>({n:r.name,lat:+r.lat,lon:+r.lon,elev:r.asl,tz:r.timezone,sub:[r.admin1,r.country].filter(Boolean).join(', '),src:'meteoblue',dist:r.distance}))}catch(e){return[]}}
async function search(q){let L=await omSearch(q);
  /* Tippfehler: mit den ersten Buchstaben suchen und nach Ähnlichkeit filtern */
  if(!L.length&&norm(q).length>=5){const all=await omSearch(q.slice(0,4),100),k=norm(q),lim=Math.max(2,Math.round(k.length/4));L=all.map(r=>Object.assign(r,{d:lev(norm(r.n),k)})).filter(r=>r.d<=lim).sort((a,b)=>a.d-b.d).slice(0,8);if(L.length)L.fuzzy=1}
  if(!L.length)L=await mbSearch(q);return L}
async function nameAt(lat,lon){try{const L=await mbSearch(lat.toFixed(4)+' '+lon.toFixed(4));if(L[0]&&L[0].dist!=null&&L[0].dist<15)return(L[0].dist<1.5?'':'bei ')+L[0].n}catch(e){}
  const Lb=(window.MapData&&window.MapData.labels)||[];let b=null,bd=12;for(const l of Lb){if(l.k!=='pl')continue;const d=B.dist(lat,lon,l.lat,l.lon);if(d<bd){bd=d;b=l}}return b?(bd<1.5?'':'bei ')+b.t:''}
async function elevAt(lat,lon){const e=B.elev(lat,lon,false);if(e!=null)return Math.round(e);try{const j=await W.om('https://api.open-meteo.com/v1/elevation?'+B.qs({latitude:lat.toFixed(4),longitude:lon.toFixed(4)}));return j&&j.elevation?Math.round(j.elevation[0]):null}catch(e){return null}}

/* ---------- Oberfläche ---------- */
const RES={},TM={};
/* Startplätze des Kontos (SET.sites, verwaltet unter «Mein Profil») als schnelle Auswahl; Favoriten zuerst */
const my=()=>Array.isArray(SET.sites)?SET.sites:[];
function favs(){return my().map((f,i)=>({f,i})).filter(x=>!x.f.only).sort((a,b)=>(b.f.fav?1:0)-(a.f.fav?1:0))}
const same=(a,b)=>a&&b&&Math.abs(a.lat-b.lat)<1e-4&&Math.abs(a.lon-b.lon)<1e-4;
function recent(C){return(SET.recent||[]).map((f,i)=>({f,i})).filter(x=>!same(x.f,C)&&!my().some(f=>same(f,x.f))).slice(0,3)}
function box(key){const P=W.PK&&W.PK[key],C=P&&P.cur(),m=W.PKM&&W.PKM[key];if(PICK[key])setTimeout(()=>pickMap(key),0);
  return'<div class="sitebox" data-sbk="'+key+'"><div class="row sbrow"><input type="search" id="sb-q-'+key+'" data-sbq="'+key+'" autocomplete="off" placeholder="Ort suchen oder Koordinaten eingeben" aria-label="Ort suchen oder Koordinaten eingeben" style="flex:1;min-width:220px">'+
    '<button type="button" data-sbpick="'+key+'"'+(PICK[key]?' class="pri"':'')+' aria-expanded="'+!!PICK[key]+'">'+(PICK[key]?'abbrechen':'auf der Karte wählen')+'</button></div>'+
    (PICK[key]?'<div class="sbpick"><div class="note">Auf die Karte tippen – oder auf einen deiner Startplätze (grüne Punkte). Esc bricht ab.</div><div class="sbmap" id="sb-m-'+key+'"></div></div>':'')+
    '<div id="sb-r-'+key+'" class="sbres"></div>'+
    (m?'<div class="row" style="margin:4px 0"><button class="pri" data-pk="mark|'+key+'">Kartenpunkt '+m.lat.toFixed(4)+', '+m.lon.toFixed(4)+' übernehmen</button></div>':'')+
    '<div class="sbfav">'+(key==='reg'||key==='alp'||key==='far'||key==='fav'?[]:favs().slice(0,24)).map(x=>'<button type="button" class="chip sbc" data-sbfav="'+key+'|'+x.i+'">'+(x.f.fav?'★ ':'')+esc(String(x.f.n||'').split(' (')[0])+'</button>').join('')+
      recent(C).map(x=>'<button type="button" class="chip sbc" title="zuletzt gewählt (in allen Reitern)" data-sbrec="'+key+'|'+x.i+'">⟲ '+esc(x.f.n)+'</button>').join('')+
      (key==='reg'||key==='alp'||key==='far'||key==='fav'?'':' <a class="note" href="profil.html#startplaetze">im Profil bearbeiten</a>')+'</div>'+
    (C&&key==='far'&&my().some(f=>same(f,C))?'':C?'<div class="note sbact">Aktiv: <b>'+esc(C.n)+'</b> · '+(+C.lat).toFixed(4)+'°, '+(+C.lon).toFixed(4)+'°'+(C.elev!=null?' · '+Math.round(C.elev)+' m':'')+(my().some(f=>same(f,C))?' <span class="favstar on" title="in deinen Startplätzen">★</span>':' <button type="button" class="favstar" data-sbstar="'+key+'" title="Als Favorit speichern" aria-label="Als Favorit speichern">☆</button>')+' <button type="button" data-pk="del|'+key+'">entfernen</button></div>':
      '<div class="note">Ort, Flugplatz (ICAO), Dezimal 47.019, 7.656 · 47°01′08″N 7°39′22″E · LV95 2\'614\'500 / 1\'208\'300 · UTM 32T 412345 5208765</div>')+'</div>'}
/* Karte zum Wählen direkt im Schritt «Startplatz» (Bug David 15.12.2026 14:35: der Knopf schaltete auf die Trajektorien-Karte, die erst in Schritt 6 sichtbar ist).
   Mitte: aktiver Startplatz, sonst Gerätestandort (nur wenn schon erlaubt – keine Nachfrage), sonst die eigenen Startplätze. Antippen setzt den Startplatz
   (Name und Höhe wie bei Koordinaten), ein Tipp nahe eines eigenen Startplatzes (grüner Punkt) übernimmt diesen; danach schliesst sich die Karte. Esc/«abbrechen» beendet. */
const PICK={},PM={};
function pickSites(){const L=[],seen=[];const add=(n,lat,lon,elev)=>{lat=+lat;lon=+lon;if(!isFinite(lat)||!isFinite(lon)||seen.some(q=>Math.abs(q.lat-lat)<1e-4&&Math.abs(q.lon-lon)<1e-4))return;const o={n:String(n||'').split(' (')[0],lat,lon,elev};seen.push(o);L.push(o)};
  my().forEach(f=>add(f.n,f.lat,f.lon,f.elev));try{(W.sites?W.sites():[]).forEach(x=>add(x.n,x.lat,x.lon,x.elev0))}catch(e){}return L.slice(0,400)}
function pickMap(key){const h=$('#sb-m-'+key);if(!h||!window.VMap||!h.getClientRects().length)return;let m=PM[key];
  if(!m||m.host!==h||!h.querySelector('canvas')){try{m=PM[key]=new window.VMap(h,{eu:true})}catch(e){return}}
  const P=W.PK&&W.PK[key],C=P&&P.cur(),S=pickSites(),marks=S.map(x=>({lat:x.lat,lon:x.lon,label:x.n,color:'#18864b'}));
  if(C)marks.push({lat:+C.lat,lon:+C.lon,label:'Aktiv: '+String(C.n||'').split(' (')[0],color:'#c62828'});
  const box=(c,d)=>window.boundsOf([{lat:c.lat-d,lon:c.lon-d*1.4},{lat:c.lat+d,lon:c.lon+d*1.4}],0,0),
    b=C?box({lat:+C.lat,lon:+C.lon},0.35):S.length?window.boundsOf(S,0.25,0.15):box({lat:46.8,lon:8.2},1.6);
  m.resize();m.setOverlay({lines:[],marks},b,'sbpick|'+key+'|'+(C?C.lat+','+C.lon:''));
  if(!C&&!S.length&&navigator.permissions&&navigator.geolocation)navigator.permissions.query({name:'geolocation'}).then(r=>{if(r.state==='granted')navigator.geolocation.getCurrentPosition(p=>{if(PM[key]===m)m.fit(box({lat:p.coords.latitude,lon:p.coords.longitude},0.35))},()=>{},{maximumAge:6e5,timeout:8000})}).catch(()=>{});
  m.onPick=q=>pickAt(key,q,m)}
async function pickAt(key,q,m){let near=null,bd=16;for(const x of pickSites()){const d=Math.hypot(m.X(x.lon)-m.X(q.lon),m.Y(x.lat)-m.Y(q.lat));if(d<bd){bd=d;near=x}}
  PICK[key]=false;rk(key);
  if(near){apply(key,{n:near.n,lat:near.lat,lon:near.lon,elev:near.elev});return}
  const lat=+q.lat.toFixed(5),lon=+q.lon.toFixed(5);if(W.stat)W.stat('Startplatz '+lat.toFixed(4)+', '+lon.toFixed(4)+' – Name und Höhe …');
  const [n,e]=await Promise.all([nameAt(lat,lon),elevAt(lat,lon)]);apply(key,{n:n||'Startplatz '+lat.toFixed(3)+', '+lon.toFixed(3),lat,lon,elev:e})}
document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('[data-sbpick]');if(!b)return;e.preventDefault();const k=b.dataset.sbpick;
  for(const x in PICK)if(x!==k)PICK[x]=false;PICK[k]=!PICK[k];rk(k);if(PICK[k])setTimeout(()=>{const h=$('#sb-m-'+k);if(h&&h.scrollIntoView)try{h.scrollIntoView({block:'nearest'})}catch(x){}},60)});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;for(const x in PICK)if(PICK[x]){PICK[x]=false;rk(x)}});
function rk(k){const P=W.PK&&W.PK[k];try{if(P&&P.render)P.render();else rr()}catch(e){rr()}}
function show(key,html){const el=$('#sb-r-'+key);if(el)el.innerHTML=html}
async function run(key,q){q=String(q||'').trim();if(!q){RES[key]=[];show(key,'');return}
  const c=parseCoord(q);
  if(c){RES[key]=[{n:'',lat:c.lat,lon:c.lon,coord:c.fmt}];show(key,'<button type="button" class="sbhit" data-sbp="'+key+'|0"><b>'+c.lat.toFixed(5)+'°, '+c.lon.toFixed(5)+'°</b> <span class="note">('+c.fmt+') – übernehmen</span></button>');
    const [n,e]=await Promise.all([nameAt(c.lat,c.lon),elevAt(c.lat,c.lon)]);if(RES[key]&&RES[key][0]&&RES[key][0].lat===c.lat){Object.assign(RES[key][0],{n:n||'Startplatz '+c.lat.toFixed(3)+', '+c.lon.toFixed(3),elev:e});
      show(key,'<button type="button" class="sbhit" data-sbp="'+key+'|0"><b>'+esc(RES[key][0].n)+'</b> <span class="note">'+c.lat.toFixed(5)+'°, '+c.lon.toFixed(5)+'° ('+c.fmt+')'+(e!=null?' · '+e+' m':'')+' – übernehmen</span></button>')}return}
  if(q.length<3){show(key,'<div class="note">mindestens 3 Buchstaben</div>');return}
  show(key,'<div class="note">suche …</div>');let L=[];try{L=await search(q)}catch(e){show(key,'<div class="box l1">Ortssuche nicht erreichbar: '+esc(W.errText?W.errText(e):String(e))+'</div>');return}
  const cur=($('#sb-q-'+key)||{}).value;if(cur!=null&&cur.trim()!==q)return;RES[key]=L;
  show(key,L.length?(L.fuzzy?'<div class="note">Kein genauer Treffer – meintest du:</div>':'')+L.map((r,i)=>'<button type="button" class="sbhit" data-sbp="'+key+'|'+i+'"><b>'+esc(r.n)+'</b> <span class="note">'+esc(r.sub||'')+(r.elev!=null?' · '+Math.round(r.elev)+' m':'')+'</span></button>').join(''):'<div class="note">Nichts gefunden – Koordinaten eingeben oder auf der Karte wählen.</div>')}
function apply(key,r){if(!r)return;const n=r.n||'Startplatz';W.pkApply(key,r.lat,r.lon,n);const P=W.PK[key],C=P&&P.cur();
  if(C&&r.elev!=null){C.elev=Math.round(r.elev);if(r.tz)C.tz=r.tz;if(key==='eco'){SET.eco.elev=Math.round(r.elev)}W.saveSet()}
  {const e={n,lat:+r.lat,lon:+r.lon,elev:r.elev!=null?Math.round(r.elev):(C&&C.elev),tz:r.tz};SET.recent=[e].concat(SET.recent.filter(x=>!same(x,e))).slice(0,6);W.saveSet()}
  const ip=$('#sb-q-'+key);if(ip)ip.value='';RES[key]=[];
  /* Karte des Reiters auf den neuen Startplatz stellen (Region macht das selbst beim Neuladen) */
  try{const map=key!=='reg'&&P&&P.map&&P.map();if(map&&window.boundsOf){map.setOverlay({lines:[],marks:[{lat:r.lat,lon:r.lon,label:'Start '+n,color:'#18864b'}]},window.boundsOf([{lat:r.lat-0.7,lon:r.lon-1},{lat:r.lat+0.7,lon:r.lon+1}],0,0),'site|'+r.lat+'|'+r.lon)}}catch(e){}
  if(W.stat)W.stat('Startplatz: '+n+' – '+(key==='reg'||key==='fav'?'Wetter wird geladen …':'jetzt im letzten Schritt neu berechnen.'))}
document.addEventListener('input',e=>{const t=e.target;if(!t||!t.dataset||!t.dataset.sbq)return;const k=t.dataset.sbq;clearTimeout(TM[k]);TM[k]=setTimeout(()=>run(k,t.value),parseCoord(t.value)?50:400)});
document.addEventListener('keydown',e=>{const t=e.target;if(e.key!=='Enter'||!t||!t.dataset||!t.dataset.sbq)return;e.preventDefault();const k=t.dataset.sbq;clearTimeout(TM[k]);
  const c=parseCoord(t.value);if(c&&(!RES[k]||!RES[k][0]||RES[k][0].lat!==c.lat))run(k,t.value).then(()=>apply(k,RES[k]&&RES[k][0]));else if(RES[k]&&RES[k][0])apply(k,RES[k][0]);else run(k,t.value)});
document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('[data-sbp],[data-sbrec],[data-sbfav],[data-sbdel],[data-sbstar],[data-sbfix]');if(!b)return;e.preventDefault();
  if(b.dataset.sbp){const a=b.dataset.sbp.split('|');apply(a[0],(RES[a[0]]||[])[+a[1]]);return}
  if(b.dataset.sbrec){const a=b.dataset.sbrec.split('|'),f=SET.recent[+a[1]];if(f)apply(a[0],f);return}
  if(b.dataset.sbfav){const a=b.dataset.sbfav.split('|'),f=my()[+a[1]];if(f)apply(a[0],f);return}
  if(b.dataset.sbfix){const a=b.dataset.sbfix.split('|'),s=(W.sites?W.sites():[]).find(x=>x.id===a[1]);if(s)apply(a[0],{n:s.n,lat:s.lat,lon:s.lon,elev:s.elev0});return}
  if(b.dataset.sbstar){const P=W.PK[b.dataset.sbstar],C=P&&P.cur();if(C&&!my().some(f=>same(f,C))){if(!Array.isArray(SET.sites))SET.sites=[];SET.sites.push({id:'s'+Date.now().toString(36),n:C.n,lat:+C.lat,lon:+C.lon,elev:C.elev!=null?C.elev:null,tz:C.tz,fav:true});W.saveSet();rr();if(W.stat)W.stat('«'+C.n+'» ist als Favorit in deinen Startplätzen gespeichert.')}}});
function rr(){if(window.BWSTEP&&window.BWSTEP.rerender)window.BWSTEP.rerender()}
window.BWSITE={box,PICK,PM,pickMap,parseCoord,search,swiss,utm,lev,run,RES,nameAt};
})();
