/* Wetterkarte: Wind in Bewegung (Teilchen), Windpfeile, Böen, Isobaren, Wolken, Niederschlag, Gefahren – 72 h stündlich, mit Modellwahl,
   Höhen GND bis FL200 in 1000-ft-Schritten und eingeblendeter Fahrt (gerechnet oder gespeichert). Geladen erst beim Öffnen des Reiters,
   Zusatzdaten erst, wenn eine Ebene oder Höhe gewählt wird.

   Höhen: «ft» bis 6000 ft sind Höhen über Meer, ab 7000 ft (Transition Altitude der Schweiz) Flugflächen (Druckhöhe, Standardatmosphäre).
   Open-Meteo liefert Wind nur auf Druckflächen (1000, 975, 950, 925, 900, 850, 800, 700, 600, 500, 400 hPa); dazwischen wird gerechnet:
   - Höhe über Meer: linear in der Höhe zwischen den beiden Nachbarflächen, deren wirkliche Höhe das Geopotential liefert (fehlt es: Standardatmosphäre).
     Unterste Stütze ist der 10-m-Wind über dem Gelände; Flächen unter dem Gelände fallen weg; unter dem Gelände gibt es keinen Wert.
   - Flugfläche: linear im Logarithmus des Drucks zwischen den Nachbarflächen – exakt die Druckhöhe der Flugfläche.
   Fehler (dokumentiert in hilfe.html und docs/wetterkarte.md): Abstand der Flächen 25–100 hPa (≈ 200–1000 m); bei gleichmässigem Profil
   meist unter 2–3 kt, in Inversionen, Scherzonen und Strahlströmen bis 10 kt und mehr. Wind wird als Vektor gemittelt, dreht er zwischen den
   Flächen stark, fällt die Stärke dazwischen etwas zu klein aus. Ohne Geopotential (Standardatmosphäre) verschiebt sich die Höhe je nach
   Luftdruck und Temperatur um bis zu ±150 m in 1500 m und ±300 m in 5500 m.

   Modelle: nur die, deren Gebiet den ganzen Ausschnitt deckt; fällt das gewählte beim Wechsel des Ausschnitts heraus, gilt still «Auto».
   meteoblue (nur mit Zugang über den Server-Schlüssel): grobes 7×7-Raster je Ausschnitt, bilinear verfeinert, 2 h im Speicher – nur Höhenwind. */
(function(){
'use strict';
const W=window.BW||{},B=window.B||{},$=s=>document.querySelector(s),esc=W.esc||(s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))),Y=()=>window.BWSYN;
const D=1.5,HRS=72,FT=0.3048,TA=7000,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const PL=[1000,975,950,925,900,850,800,700,600,500,400],PL_MB=[950,900,850,800,750,700,650,600,550,500];
/* Standardatmosphäre (ICAO) bis 11 km */
const isaH=p=>44330.8*(1-Math.pow(p/1013.25,0.190263)),isaP=h=>1013.25*Math.pow(1-h/44330.8,5.25588);
/* Höhen: GND und 1000 ft bis FL200 */
const HTS=[];for(let f=0;f<=20000;f+=1000)HTS.push(f);
const levOf=ft=>ft?'h'+ft:'10',ftOf=lev=>lev==='10'?0:/^h\d+$/.test(lev)?+lev.slice(1):Math.round(isaH(+lev)/FT/1000)*1000;
/* Höhe in ft gewählt (Einstellungen → Einheiten): nur die exakte ft-Zahl (FL090 = 9'000 ft). Sonst würde die Einheiten-Umrechnung die gerundeten
   Meter zurückrechnen («FL090 · ≈ 8'999 ft», Meldung David 16.12.2026). */
const ftU=()=>{try{return!!(window.U&&window.U.unit&&window.U.unit('alt')==='ft')}catch(e){return false}},ftG=ft=>String(ft).replace(/\B(?=(\d{3})+(?!\d))/g,"'");
const hLab=ft=>!ft?'GND (10 m über Grund)':ftU()?(ft<TA?ftG(ft)+' ft':'FL'+String(ft/100).padStart(3,'0')+' · '+ftG(ft)+' ft'):ft<TA?ft+' ft · '+Math.round(ft*FT)+' m':'FL'+String(ft/100).padStart(3,'0')+' · ≈ '+Math.round(ft*FT)+' m';
const hShort=ft=>!ft?'GND':ft<TA?ft+' ft':'FL'+String(ft/100).padStart(3,'0');
const MAXH=3;
/* Modelle: [Open-Meteo-Name, Anzeige, Gebiet [Süd, Nord, West, Ost] oder null = weltweit, Metadaten-Name für den Lauf] */
const MODS=[['auto','Auto (bestes Modell je Ort)',null,null],
  ['icon_d2','ICON-D2 · DWD · 2 km · 48 h',B.MODCOV.icon_d2,'dwd_icon_d2'],
  ['meteofrance_arome_france','AROME · Météo-France · 1,3 km · 42 h',B.MODCOV.meteofrance_arome_france,'meteofrance_arome_france0025'],
  ['icon_eu','ICON-EU · DWD · 7 km',B.MODCOV.icon_eu,'dwd_icon_eu'],
  ['meteofrance_arpege_europe','ARPEGE Europa · Météo-France · 11 km',B.MODCOV.meteofrance_arpege_europe,'meteofrance_arpege_europe'],
  ['ecmwf_ifs025','ECMWF IFS · 25 km',null,'ecmwf_ifs025'],
  ['icon_global','ICON global · DWD · 13 km',null,'dwd_icon'],
  ['gfs_seamless','GFS · NOAA',null,'ncep_gfs013'],
  ['ukmo_seamless','UKMO · Met Office',null,'ukmo_global_deterministic_10km'],
  ['gem_seamless','GEM · Kanada',null,'cmc_gem_gdps']];/* meteoblue nur noch für das Strasi-Modell (David 27.12.2026) */
const modOf=id=>MODS.find(m=>m[0]===id)||MODS[0];
const mbOK=()=>false;
function boxOf(G){const la1=G.lat0+(G.ny-1)*G.d,lo1=G.lon0+(G.nx-1)*(G.dlon||G.d);return[G.lat0,la1,G.lon0,lo1]}
function covers(id,G){const m=modOf(id);if(id==='mb')return mbOK();if(!m[2])return true;const b=boxOf(G),a=m[2];return b[0]>=a[0]&&b[1]<=a[1]&&b[2]>=a[2]&&b[3]<=a[3]}
const modelsFor=G=>MODS.filter(m=>covers(m[0],G));

let LSk='bw2wx',saved0={};try{saved0=JSON.parse(localStorage.getItem(LSk)||'{}')||{}}catch(e){}
const M={F:{},key:'eu',busy:false,err:'',note:'',ti:0,lev:'10',hs:['10'],auto:true,model:'auto',
  lay:Object.assign({flow:true,iso:true,cloud:true},saved0.lay||{}),op:saved0.op||1,res:0.25,cv:{},radar:null,play:null,route:'',map:null,pt:null,fitKey:'',
  saved:null,savedBusy:false,rides:{},perf:{calls:0,mbCalls:0,loadMs:0,fps:0},tip:null};
if(saved0.model&&modOf(saved0.model)[0]===saved0.model)M.model=saved0.model;
if(Array.isArray(saved0.hs)&&saved0.hs.length){M.hs=saved0.hs.filter(l=>HTS.includes(ftOf(l))).slice(0,MAXH);if(!M.hs.length)M.hs=['10'];M.lev=M.hs[0]}
/* Zeitschritt 15/30/60 min (Standard 30) und Abspieltempo 0.5×/1×/2× (Wunsch David 15.12.2026), gemerkt; M.fr = Bruchteil der Stunde */
M.stepMin=[15,30,60].includes(+saved0.stepMin)?+saved0.stepMin:30;M.speed=[0.5,1,2].includes(+saved0.speed)?+saved0.speed:1;M.fr=0;
const persist=()=>{try{localStorage.setItem(LSk,JSON.stringify({lay:M.lay,op:M.op,model:M.model,hs:M.hs,stepMin:M.stepMin,speed:M.speed}))}catch(e){};try{if(W.SET){W.SET.wxStep={min:M.stepMin,speed:M.speed};W.saveSet&&W.saveSet()}}catch(e){}};
try{const ws=W.SET&&W.SET.wxStep;if(ws){if([15,30,60].includes(+ws.min))M.stepMin=+ws.min;if([0.5,1,2].includes(+ws.speed))M.speed=+ws.speed}}catch(e){}

/* ---------- Fahrten: gerechnet (Detail in einem Reiter) oder gespeichert (Gespeicherte Fahrten, eigene Live-Fahrten) ---------- */
const SEL=[['#a-detail','Alpenüberquerung'],['#w-detail','Weitfahrt'],['#g-detail','Gasballon'],['#e-detail2','Eco Flight']];
/* dazu die Region-Fahrt (app.js regionRide), damit «Fahrt einblenden» und der Ausschnitt auch in Region wirken */
const routes=()=>{const o=[];const g=window.BWF&&window.BWF.DETget;if(g)for(const[s,n]of SEL){const r=g(s);if(r&&r.path&&r.path.length>1)o.push({s,n,r})}try{const rr=W.regionRide&&W.regionRide();if(rr)o.unshift({s:'region',n:'Region',r:rr})}catch(e){}return o};
const curRoute=()=>{if(!M.route)return null;if(M.rides[M.route])return M.rides[M.route].r;const R=routes();return(R.find(x=>x.s===M.route)||{}).r||null};
const rAlt=q=>q.alt!=null?q.alt:(q.ft||0)*FT;
function posAt(r,t){const p=r.path;if(t<p[0].t||t>p[p.length-1].t)return null;for(let i=1;i<p.length;i++)if(p[i].t>=t){const a=p[i-1],b=p[i],w=(t-a.t)/Math.max(1,b.t-a.t);return{lat:a.lat+(b.lat-a.lat)*w,lon:a.lon+(b.lon-a.lon)*w,alt:rAlt(a)+(rAlt(b)-rAlt(a))*w}}return null}
const MAXRIDES=25;
async function getJ(u){const r=await fetch(u,{cache:'no-store'});if(!r.ok)throw new Error(String(r.status));return r.json()}
/* Liste erst beim Öffnen der Auswahl laden; höchstens MAXRIDES, neueste zuerst. Spuren erst, wenn eine Fahrt gewählt wird. */
async function savedLoad(){if(M.saved||M.savedBusy)return;M.savedBusy=true;const L=[];
  try{const j=await getJ('/api/trips');for(const t of j.trips||[])if(t.path&&(t.arch||t.watch))L.push({key:'trip:'+t.id,n:t.title||'Fahrt',t0:t.t0,typ:t.kind==='gas'?'Gas':'Heissluft',src:t.arch?'Archiv':'beobachtet',path:t.path})}catch(e){}
  try{const j=await getJ('/api/track');for(const r of j.rides||[])if(r.mine&&(r.n||0)>1)L.push({key:'trk:'+r.id,n:r.title||'Live-Fahrt',t0:r.tStart||r.t0||r.created,typ:r.type==='gas'?'Gas':'Heissluft',src:'Live-Spur'})}catch(e){}
  M.saved=L.sort((a,b)=>(b.t0||0)-(a.t0||0)).slice(0,MAXRIDES);M.savedBusy=false;routeOpts()}
async function savedPick(key){if(M.rides[key])return M.rides[key];const s=(M.saved||[]).find(x=>x.key===key);if(!s)return null;let path=[];
  try{if(key.startsWith('trip:')){const P=window.BWP&&window.BWP.dec?window.BWP.dec(s.path):[];path=P.map(q=>({lat:q.lat,lon:q.lon,t:q.t,alt:q.alt}))}
    else{const j=await getJ('/api/track?ride='+encodeURIComponent(key.slice(4))+'&since=0');path=(j.pts||[]).filter(q=>isFinite(q.la)&&isFinite(q.lo)&&q.t).map(q=>({lat:q.la,lon:q.lo,t:q.t,alt:q.a!=null?q.a:0}))}}catch(e){M.note='Die Fahrt konnte nicht geladen werden – bitte später nochmals versuchen.';return null}
  if(path.length>600){const st=(path.length-1)/599,o=[];for(let i=0;i<600;i++)o.push(path[Math.round(i*st)]);path=o}
  if(path.length<2){M.note='Diese Fahrt hat keine Spur zum Einblenden.';return null}
  return M.rides[key]={n:s.n,r:{path,t0:path[0].t,title:s.n+' · '+(W.fDH?W.fDH(path[0].t):'')}}}

/* ---------- Ausschnitt und Abruf ---------- */
function gridOf(){if(M.key==='eu')return{k:'eu',lat0:34,lon0:-15,ny:20,nx:21,d:D,dlon:2.25,step:4};
  let la,lo,span=0;const r=M.key==='route'?curRoute():null;
  if(r){let a=90,b=-90,c=180,d=-180;for(const q of r.path){a=Math.min(a,q.lat);b=Math.max(b,q.lat);c=Math.min(c,q.lon);d=Math.max(d,q.lon)}la=(a+b)/2;lo=(c+d)/2;span=Math.max(b-a,(d-c)*Math.cos(la*Math.PI/180))}
  else{const S=W.S1&&W.Q&&W.S1(W.Q.site),c=W.SET&&W.SET.cust;if(S){la=S.lat;lo=S.lon}else if(c){la=+c.lat;lo=+c.lon}else return{k:'eu',lat0:34,lon0:-15,ny:20,nx:21,d:D,dlon:2.25,step:4}}
  const N=21,d=r?clamp(Math.ceil((span+0.6)/(N-1)/M.res)*M.res,M.res,1.5):M.res,dl=Math.round(d/Math.max(0.3,Math.cos(la*Math.PI/180))/0.125)*0.125;
  const dl2=Math.max(dl,d),la0=clamp(Math.round((la-d*(N-1)/2)/d)*d,-88,88-d*(N-1)),lo0=Math.round((lo-dl2*(N-1)/2)/dl2)*dl2;return{k:'f'+d+'|'+la0+'|'+lo0,lat0:la0,lon0:lo0,ny:N,nx:N,d,dlon:dl2,step:d<=0.5?1:2,fine:true}}
/* Cache-Schlüssel mit Modell: Wechsel lädt neu, Zeit/Höhe/Ebenen bleiben */
const fkey=G=>G.k+'|'+M.model;
const F=()=>M.F[fkey(gridOf())];
const omModel=()=>M.model==='auto'||M.model==='mb'?null:M.model;
async function fetchVars(G,vars,label){const rows=[];for(let y=0;y<G.ny;y+=4)rows.push(y);const dlon=G.dlon||D,mo=omModel();
  const parts=await Promise.all(rows.map(y0=>{const la=[],lo=[];for(let y=y0;y<Math.min(G.ny,y0+4);y++)for(let x=0;x<G.nx;x++){la.push(+(G.lat0+y*G.d).toFixed(4));lo.push(+((((G.lon0+x*dlon)+540)%360)-180).toFixed(4))}
    M.perf.calls++;const q={latitude:la.join(','),longitude:lo.join(','),hourly:vars.join(','),forecast_hours:HRS,wind_speed_unit:'kmh',timezone:'GMT'};if(mo)q.models=mo;
    return W.om('https://api.open-meteo.com/v1/forecast?'+B.qs(q),undefined,label)}));
  const pts=[].concat(...parts.map(j=>B.parseOM(j)));if(pts.length!==G.nx*G.ny)throw new Error('Wetterfeld unvollständig ('+pts.length+' von '+G.nx*G.ny+' Punkten)');return pts}
function store(Fd,pts,vars){const n=pts.length,nt=Fd.t.length;for(const v of vars){const a=new Float32Array(nt*n);let any=false;for(let i=0;i<n;i++){const h=pts[i].h[v]||[];for(let k=0;k<nt;k++){const x=h[k];a[k*n+i]=x==null?NaN:x;if(x!=null)any=true}}Fd.v[v]=a;if(!any)(Fd.miss||(Fd.miss={}))[v]=true}}
const BASE=['pressure_msl','cloud_cover','precipitation','wind_speed_10m','wind_direction_10m','wind_gusts_10m'];
const allNaN=a=>{if(!a)return true;for(let i=0;i<a.length;i++)if(a[i]===a[i])return false;return true};
async function load(force){const G=gridOf();if(M.busy)return;
  if(!covers(M.model,G)){M.model='auto';persist()}
  const fk=fkey(G);if(M.F[fk]&&!force&&Date.now()-M.F[fk].at<2*36e5){render();return}M.busy=true;M.err='';render();const t0=performance.now(),c0=M.perf.calls;
  try{const pts=await fetchVars(G,BASE,'Wetterkarte – Druck, Wind, Wolken, Regen'),t=pts[0].t.slice(0,HRS),Fd={t,nx:G.nx,ny:G.ny,lat0:G.lat0,lon0:G.lon0,d:G.d,dlon:G.dlon||G.d,step:G.step||4,v:{},at:Date.now(),pl:new Set(),pend:{},model:M.model,el:Float32Array.from(pts.map(p=>isFinite(p.elev)?p.elev:0))};
    store(Fd,pts,BASE);
    /* gewähltes Modell liefert hier nichts → zurück auf Auto */
    if(M.model!=='auto'&&M.model!=='mb'&&allNaN(Fd.v.wind_speed_10m)){M.note='«'+modOf(M.model)[1].split(' · ')[0]+'» liefert für diesen Ausschnitt keine Daten – zurück auf Auto.';M.model='auto';persist();M.busy=false;return load(force)}
    let last=-1;{const a=Fd.v.wind_speed_10m,n=G.nx*G.ny;for(let k=t.length-1;k>=0&&last<0;k--)for(let i=0;i<n;i+=7)if(a[k*n+i]===a[k*n+i]){last=k;break}}Fd.tEnd=last;
    M.F[fk]=Fd;runOf(Fd);
    M.ti=clamp(Math.round((Date.now()-t[0])/36e5),0,t.length-1);const r=curRoute();if(r)M.ti=clamp(Math.round((r.path[0].t-t[0])/36e5),0,t.length-1)}
  catch(e){M.err=W.errText?W.errText(e):String(e)}
  M.busy=false;M.perf.loadMs=Math.round(performance.now()-t0);M.perf.loadCalls=M.perf.calls-c0;render();
  if(F()){if(M.auto&&curRoute())setT(M.ti);for(const l of M.hs)if(l!=='10')needLev(l);for(const l of LAYS)if(M.lay[l[0]]&&l[2])await need(l[2])}}
/* Lauf des Modells (Open-Meteo-Metadaten; meteoblue liefert ihn mit) */
async function runOf(Fd){const m=modOf(Fd.model);if(!m[3])return;try{const j=await W.om('https://api.open-meteo.com/data/'+m[3]+'/static/meta.json',30*60000);const s=j&&(j.last_run_initialisation_time||j.last_run_availability_time);if(s){Fd.run=s*1000;draw()}}catch(e){}}

/* ---------- Höhen: Druckflächen nachladen und auf die gewählte Höhe rechnen ---------- */
function levelsFor(ft,pls){if(!ft)return[];const z=ft*FT,L=pls.map(p=>[p,isaH(p)]);let lo=null,hi=null;const o=[];
  for(const[p,h]of L){if(Math.abs(h-z)<=1000)o.push(p);if(h<=z&&(!lo||h>lo[1]))lo=[p,h];if(h>=z&&(!hi||h<hi[1]))hi=[p,h]}
  if(lo&&!o.includes(lo[0]))o.push(lo[0]);if(hi&&!o.includes(hi[0]))o.push(hi[0]);return o.sort((a,b)=>b-a)}
/* Wert in einer Säule: X aufsteigend, linear → [u, v] oder null ausserhalb */
function colAt(x,X,U,V){const n=X.length;if(!n||x<X[0]-1e-9||x>X[n-1]+1e-9)return null;for(let j=1;j<n;j++)if(x<=X[j]){const w=(x-X[j-1])/((X[j]-X[j-1])||1);return[U[j-1]+(U[j]-U[j-1])*w,V[j-1]+(V[j]-V[j-1])*w]}return[U[0],V[0]]}
const uvOf=(sp,dir)=>{const r=dir*Math.PI/180;return[sp*Math.sin(r),sp*Math.cos(r)]};
/* eine Höhe für alle Punkte und Stunden rechnen → Fd.v['wind_speed_h<ft>'], 'wind_direction_h<ft>' */
function derive(Fd,lev){const ft=ftOf(lev),z=ft*FT,n=Fd.nx*Fd.ny,nt=Fd.t.length,S=new Float32Array(nt*n).fill(NaN),Dd=new Float32Array(nt*n).fill(NaN);
  const fl=ft>=TA,P=[...Fd.pl].sort((a,b)=>b-a).map(p=>({p,s:Fd.v['wind_speed_'+p+'hPa'],d:Fd.v['wind_direction_'+p+'hPa'],g:Fd.v['geopotential_height_'+p+'hPa'],zi:isaH(p),lp:-Math.log(p)})).filter(c=>c.s&&c.d);
  const s10=Fd.v.wind_speed_10m,d10=Fd.v.wind_direction_10m,xT=fl?-Math.log(isaP(z)):z;
  for(let k=0;k<nt;k++)for(let i=0;i<n;i++){const o=k*n+i,el=Fd.el?Fd.el[i]:0;if(z<el)continue;
    const X=[],U=[],V=[];if(s10&&s10[o]===s10[o]){const w=uvOf(s10[o],d10[o]);X.push(fl?-Math.log(isaP(el+10)):el+10);U.push(w[0]);V.push(w[1])}
    for(const c of P){const sp=c.s[o],dr=c.d[o];if(!(sp===sp&&dr===dr))continue;const zz=c.g&&c.g[o]===c.g[o]?c.g[o]:c.zi;if(zz<=el+10)continue;const w=uvOf(sp,dr);X.push(fl?c.lp:zz);U.push(w[0]);V.push(w[1])}
    let r=null;if(X.length&&xT<X[0]&&!fl&&z>=el)r=[U[0],V[0]];else r=colAt(xT,X,U,V);
    if(r){const sp=Math.hypot(r[0],r[1]);S[o]=sp;Dd[o]=(Math.atan2(r[0],r[1])*180/Math.PI+360)%360}}
  Fd.v['wind_speed_'+lev]=S;Fd.v['wind_direction_'+lev]=Dd;return Fd}
async function needLev(lev){const Fd=F();if(!Fd||lev==='10'||Fd.v[vk(lev,'speed')])return;const pk='L'+lev;if(Fd.pend[pk])return Fd.pend[pk];
  const run=async()=>{await null;render();
    try{if(Fd.model==='mb'){await mbLevels(Fd,gridOf())}
      else{const need=levelsFor(ftOf(lev),PL).filter(p=>!Fd.pl.has(p));if(need.length){const vars=[];for(const p of need)vars.push('wind_speed_'+p+'hPa','wind_direction_'+p+'hPa','geopotential_height_'+p+'hPa');
          store(Fd,await fetchVars({lat0:Fd.lat0,lon0:Fd.lon0,ny:Fd.ny,nx:Fd.nx,d:Fd.d,dlon:Fd.dlon},vars,'Wetterkarte – Wind '+hShort(ftOf(lev))),vars);for(const p of need)Fd.pl.add(p)}}
      derive(Fd,lev)}catch(e){M.err=W.errText?W.errText(e):String(e)}
    delete Fd.pend[pk];FLW.uvKey='';render()};
  return Fd.pend[pk]=run()}
const upper=needLev;

/* ---------- meteoblue: grobes Raster über den Server-Schlüssel, bilinear verfeinert ---------- */
const MBN=7,MBTTL=2*36e5,MBC=new Map();
async function mbOne(lat,lon){const url=B.mbUrl(lat,lon,W.SET.mbKey),c=MBC.get(url);if(c&&Date.now()-c.t<MBTTL)return c.p;
  const p=(async()=>{M.perf.mbCalls++;const j=B.mbFind(await W.scrape(url,MBTTL,'meteoblue Windprofil für die Wetterkarte eines Ballonfahrt-Planungstools abrufen'));if(!j||!j.data_1h)throw{code:'mb',message:'meteoblue: '+((j&&(j.error_message||j.message))||'keine lesbare Antwort')};return B.mbParse(j,lat,lon)})();
  MBC.set(url,{t:Date.now(),p});p.catch(()=>MBC.delete(url));return p}
async function mbLevels(Fd,G){if(Fd.mbDone)return;const b=boxOf(G),la=[],lo=[];for(let i=0;i<MBN;i++){la.push(+(b[0]+(b[1]-b[0])*i/(MBN-1)).toFixed(3));lo.push(+(b[2]+(b[3]-b[2])*i/(MBN-1)).toFixed(3))}
  const R=await Promise.all(la.flatMap(a=>lo.map(o=>mbOne(a,o)))),n=Fd.nx*Fd.ny,nt=Fd.t.length;
  for(const p of PL_MB){const ks=['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa','geopotential_height_'+p+'hPa'];if(!R.every(r=>r.h[ks[0]]))continue;
    const S=new Float32Array(nt*n).fill(NaN),Dd=new Float32Array(nt*n).fill(NaN),Gp=new Float32Array(nt*n).fill(NaN);
    for(let k=0;k<nt;k++){const idx=R.map(r=>{const j=Math.round((Fd.t[k]-r.t[0])/36e5);return j>=0&&j<r.t.length?j:-1});
      for(let y=0;y<Fd.ny;y++)for(let x=0;x<Fd.nx;x++){const lat=Fd.lat0+y*Fd.d,lon=Fd.lon0+x*Fd.dlon,fy=clamp((lat-b[0])/((b[1]-b[0])||1)*(MBN-1),0,MBN-1.0001),fx=clamp((lon-b[2])/((b[3]-b[2])||1)*(MBN-1),0,MBN-1.0001),iy=fy|0,ix=fx|0,wy=fy-iy,wx=fx-ix;
        let u=0,v=0,g=0,ok=true;for(const[yy,xx,w]of[[iy,ix,(1-wy)*(1-wx)],[iy,ix+1,(1-wy)*wx],[iy+1,ix,wy*(1-wx)],[iy+1,ix+1,wy*wx]]){const q=yy*MBN+xx,r=R[q],j=idx[q];if(j<0){ok=false;break}const sp=r.h[ks[0]][j],dr=r.h[ks[1]][j],gz=r.h[ks[2]][j];if(sp==null||dr==null){ok=false;break}const uv=uvOf(sp,dr);u+=w*uv[0];v+=w*uv[1];g+=w*(gz==null?isaH(p):gz)}
        if(ok){const o=k*n+y*Fd.nx+x;S[o]=Math.hypot(u,v);Dd[o]=(Math.atan2(u,v)*180/Math.PI+360)%360;Gp[o]=g}}}
    Fd.v[ks[0]]=S;Fd.v[ks[1]]=Dd;Fd.v[ks[2]]=Gp;Fd.pl.add(p)}
  Fd.mbDone=true;Fd.run=R[0]&&R[0].run?Date.parse(String(R[0].run).replace(' ','T')+(/Z|\+/.test(String(R[0].run))?'':'Z'))||null:null}

/* ---------- Ebenen ---------- */
/* [Schlüssel, Name, zusätzliche Variablen, Art: s = Farbfläche (nur eine gleichzeitig), l = Linien/Symbole (beliebig)] */
const LAYS=[['flow','Wind in Bewegung',null,'l'],['wind','Windpfeile',null,'l'],['windc','Windstärke farbig',null,'s'],['gust','Böen am Boden',null,'s'],['iso','Isobaren',null,'l'],
  ['cloud','Wolken gesamt',null,'s'],['cl','tiefe Wolken',['cloud_cover_low','cloud_cover_mid','cloud_cover_high'],'s'],['cm','mittlere Wolken',['cloud_cover_low','cloud_cover_mid','cloud_cover_high'],'s'],['ch','hohe Wolken',['cloud_cover_low','cloud_cover_mid','cloud_cover_high'],'s'],
  ['rain','Regen (Modell)',null,'s'],['radar','Regenradar jetzt (gemessen)',null,'s'],['vis','Sicht / Nebel',['visibility','cape','freezing_level_height'],'s'],['cape','Gewitter (CAPE)',['visibility','cape','freezing_level_height'],'s'],['frz','Nullgradgrenze',['visibility','cape','freezing_level_height'],'l'],['temp','Temperatur am Boden',['temperature_2m'],'s']];
const LGRP=[['Wind',['flow','wind','windc','gust']],['Druck',['iso']],['Wolken',['cloud','cl','cm','ch']],['Niederschlag',['rain','radar']],['Gefahren',['vis','cape']],['Temperatur',['frz','temp']]];
const isSurf=k=>(LAYS.find(l=>l[0]===k)||[])[3]==='s';
const LSV={barb:'<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" transform="rotate(50 12 12)"><path d="M12 3v18M12 3l7-2.400M12 6.500l7-2.400"/></g>',ok:n=>'<circle cx="12" cy="12" r="8" fill="'+(n===4?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.800"/>'+(n===4?'':'<text x="12" y="16" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor">'+n+'</text>')};
const LINF={flow:['Strömung','<path d="M3 8c4-3 8 3 12 0s4-2 6-1M3 14c4-3 8 3 12 0s4-2 6-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="20" cy="7" r="1.6" fill="currentColor"/><circle cx="20" cy="13" r="1.6" fill="currentColor"/>','Wind in Bewegung: Teilchen ziehen mit dem Wind der gewählten Höhe, Farbe nach Stärke. Bei «Bewegung reduzieren» im System: stehende Pfeile.'],
  wind:['Pfeile',LSV.barb,'Windfiederung: Schaft zeigt, woher der Wind kommt. Kurzer Strich 5 kt, langer 10 kt, Dreieck 50 kt.'],
  windc:['Stärke','<path d="M3 16c3-6 6-6 9 0s6 6 9 0" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/><path d="M3 9c3-6 6-6 9 0s6 6 9 0" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" opacity=".45"/>','Windstärke der gewählten Höhe als Farbfläche: gelb ab 30, orange ab 50, rot ab 75 km/h.'],
  gust:['Böen','<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" transform="rotate(50 12 12)"><path d="M12 3v18M12 10.500l7-2.400"/><path d="M12 2.500l7 2-7 2z" fill="currentColor"/></g>','Stärkste Böen am Boden (10 m) in der gewählten Stunde.'],
  iso:['Isobaren','<path d="M3 8c5-4 13-4 18 0M3 13c5-4 13-4 18 0M3 18c5-4 13-4 18 0" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>','Linien gleichen Luftdrucks am Boden, mit Hoch (H) und Tief (T). Eng beieinander = viel Wind.'],
  cloud:['gesamt',LSV.ok(4),'Gesamtbedeckung: alle Wolkenstockwerke zusammen.'],cl:['tief',LSV.ok('L'),'Tiefe Wolken (bis etwa 2000 m): Stratus, Hochnebel, Quellwolken – entscheidend für Start und Landung.'],
  cm:['mittel',LSV.ok('M'),'Mittelhohe Wolken (etwa 2000–6000 m).'],ch:['hoch',LSV.ok('H'),'Hohe Wolken (über etwa 6000 m): Schleier, für die Fahrt meist ohne Belang.'],
  rain:['Modell','<circle cx="7" cy="12" r="3" fill="currentColor"/><circle cx="17" cy="12" r="3" fill="currentColor"/>','Niederschlag laut Wettermodell für die gewählte Stunde.'],
  radar:['Radar','<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.800"/><path d="M12 12l5.500-5.500" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="1.800" fill="currentColor"/>','Regenradar: gemessener Niederschlag jetzt – unabhängig von der Zeitleiste.'],
  vis:['Nebel','<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>','Sicht am Boden: dunkel = unter 1 km (Nebel).'],
  cape:['Gewitter','<path d="M5 5h13M8 5v15M18 5l-6 7 5 7.500m0 0-4-.8m4 .8.500-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>','Gewitterneigung (CAPE): je kräftiger die Farbe, desto mehr Energie für Schauer und Gewitter.'],
  frz:['0 °C','<text x="12" y="16.500" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">0°</text>','Höhe der Nullgradgrenze – darüber ist in Wolken Vereisung möglich.'],
  temp:['Boden','<path d="M12 4v10" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/><circle cx="12" cy="17" r="3.400" fill="currentColor"/>','Temperatur 2 m über Boden.']};
async function need(vars){const Fd=F();if(!Fd||!vars||Fd.v[vars[0]])return;const pk='V'+vars[0];if(Fd.pend[pk])return Fd.pend[pk];
  return Fd.pend[pk]=(async()=>{await null;draw();try{store(Fd,await fetchVars(gridOf(),vars,'Wetterkarte – Zusatzebenen'),vars)}catch(e){M.err=W.errText?W.errText(e):String(e)}delete Fd.pend[pk];render()})()}
async function radar(){if(M.radar&&Date.now()-M.radar.at<5*60000)return;try{const j=await (await fetch('https://api.rainviewer.com/public/weather-maps.json')).json(),p=j.radar&&j.radar.past,f=p&&p[p.length-1];if(!f)throw new Error('keine Radarbilder');M.radar={at:Date.now(),t:f.time*1000,u:j.host+f.path+'/256/{z}/{x}/{y}/2/1_1.png'}}catch(e){M.radar={at:Date.now(),err:'Regenradar hier nicht erreichbar'}}draw()}
/* Ebene schalten – Regel: höchstens EINE Farbfläche, Linien und Symbole beliebig */
function setLay(k,on){M.lay[k]=!!on;if(on&&isSurf(k))for(const l of LAYS)if(l[0]!==k&&l[3]==='s')M.lay[l[0]]=false;
  for(const l of LAYS){const cb=document.querySelector('[data-xlay="'+l[0]+'"]');if(cb)cb.checked=!!M.lay[l[0]]}
  const L=LAYS.find(l=>l[0]===k);if(on&&L&&L[2])need(L[2]);if(on&&k==='radar')radar();persist();legend();flowSync();draw()}
/* Farbverläufe: [Wert, r, g, b, Deckkraft] */
const RAMP={cloud:[[20,125,135,150,0],[50,125,135,150,.3],[100,115,125,140,.62]],cl:[[20,95,110,135,0],[60,95,110,135,.4],[100,85,100,125,.72]],cm:[[20,140,145,155,0],[100,140,145,155,.55]],ch:[[20,235,240,250,0],[100,235,240,250,.6]],
  rain:[[0.08,140,200,245,0],[0.2,140,200,245,.4],[0.7,60,140,235,.55],[2,20,70,200,.65],[5,150,40,170,.72],[12,220,40,90,.78]],
  windc:[[8,60,180,90,0],[15,60,180,90,.3],[30,190,200,40,.42],[50,240,160,30,.5],[75,225,70,40,.56],[110,150,40,170,.62]],
  vis:[[900,70,75,85,.75],[3000,110,115,125,.55],[6000,150,155,165,.3],[10000,170,175,185,0]],
  cape:[[150,240,220,60,0],[400,240,200,40,.4],[1000,240,130,30,.55],[2000,220,50,40,.65],[3500,150,40,170,.7]],
  temp:[[-25,90,40,160,.45],[-10,40,90,220,.45],[0,60,180,220,.42],[10,90,190,90,.4],[20,235,210,60,.42],[30,235,120,40,.48],[40,200,40,40,.5]]};
function ramp(R,v){if(!(v===v))return null;if(v<=R[0][0])return R[0];if(v>=R[R.length-1][0])return R[R.length-1];for(let i=1;i<R.length;i++)if(v<=R[i][0]){const a=R[i-1],b=R[i],w=(v-a[0])/(b[0]-a[0]);return[v,a[1]+(b[1]-a[1])*w,a[2]+(b[2]-a[2])*w,a[3]+(b[3]-a[3])*w,a[4]+(b[4]-a[4])*w]}return null}
/* Farbe der Teilchen nach Stärke (km/h) */
const SPC=[[0,'#8fb8dc'],[10,'#4fb3a0'],[20,'#8cc63f'],[30,'#e3c727'],[40,'#f39a1d'],[55,'#e5532b'],[75,'#c42d5c'],[100,'#8a2aa0']];
const spCol=sp=>{let c=SPC[0][1];for(const s of SPC)if(sp>=s[0])c=s[1];return c};
const Rr=Math.PI/180,myd=lat=>Math.log(Math.tan(Math.PI/4+lat*Rr/2))/Rr,imyd=y=>(2*Math.atan(Math.exp(y*Rr))-Math.PI/2)/Rr;
function image(Fd,key,a,R){const f=8,Wp=(Fd.nx-1)*f+1,Hp=(Fd.ny-1)*f+1,lat1=Fd.lat0+(Fd.ny-1)*Fd.d,y0=myd(Fd.lat0),y1=myd(lat1);
  let cv=M.cv[key];if(!cv||cv.width!==Wp||cv.height!==Hp){cv=document.createElement('canvas');cv.width=Wp;cv.height=Hp;M.cv[key]=cv}const cx=cv.getContext('2d'),im=cx.createImageData(Wp,Hp),dt=im.data;
  for(let j=0;j<Hp;j++){const fy=clamp((imyd(y1-(y1-y0)*j/(Hp-1))-Fd.lat0)/Fd.d,0,Fd.ny-1.0001),iy=fy|0,wy=fy-iy;
    for(let i=0;i<Wp;i++){const fx=Math.min(i/f,Fd.nx-1.0001),ix=fx|0,wx=fx-ix,v=a[iy*Fd.nx+ix]*(1-wy)*(1-wx)+a[iy*Fd.nx+ix+1]*(1-wy)*wx+a[(iy+1)*Fd.nx+ix]*wy*(1-wx)+a[(iy+1)*Fd.nx+ix+1]*wy*wx,c=ramp(R,v),o=(j*Wp+i)*4;
      if(c&&c[4]>0){dt[o]=c[1];dt[o+1]=c[2];dt[o+2]=c[3];dt[o+3]=Math.round(c[4]*255)}}}
  cx.putImageData(im,0,0);return{cv,lat0:Fd.lat0,lat1,lon0:Fd.lon0,lon1:Fd.lon0+(Fd.nx-1)*Fd.dlon,alpha:M.op}}
/* Zwischen zwei Modellstunden linear (nur Anzeige): Werte je Gitterpunkt; Wind als u/v-Komponenten, nicht als Richtung. Kein Abruf, Rechnung unverändert. */
const FRC={key:'',F:null};
function frame(Fd,k,fr){const key=Fd.at+'|'+Fd.model+'|'+k+'|'+fr+'|'+Object.keys(Fd.v).length;if(FRC.key===key)return FRC.F;const n=Fd.nx*Fd.ny,v={},R=Math.PI/180;
  for(const kk in Fd.v){const A=Fd.v[kk];if(!A||A.length<(k+2)*n||/direction/.test(kk))continue;const o=new Float32Array(n);for(let i=0;i<n;i++){const a=A[k*n+i],b=A[(k+1)*n+i];o[i]=a===a&&b===b?a+(b-a)*fr:a}v[kk]=o}
  for(const kk in Fd.v){if(!/direction/.test(kk))continue;const D=Fd.v[kk],S=Fd.v[kk.replace('direction','speed')];if(!D||!S||D.length<(k+2)*n)continue;const od=new Float32Array(n),os=new Float32Array(n);
    for(let i=0;i<n;i++){const s0=S[k*n+i],s1=S[(k+1)*n+i],d0=D[k*n+i]*R,d1=D[(k+1)*n+i]*R;if(!(s0===s0&&s1===s1&&d0===d0&&d1===d1)){od[i]=D[k*n+i];os[i]=s0;continue}
      const u=-(s0*Math.sin(d0))*(1-fr)-(s1*Math.sin(d1))*fr,w=-(s0*Math.cos(d0))*(1-fr)-(s1*Math.cos(d1))*fr;os[i]=Math.hypot(u,w);od[i]=((Math.atan2(-u,-w)/R)+360)%360}
    v[kk]=od;v[kk.replace('direction','speed')]=os}
  FRC.key=key;FRC.F=Object.assign({},Fd,{t:[Fd.t[k]+fr*36e5],v,interp:true});return FRC.F}
const tNow=Fd=>Fd.t[M.ti]+(M.fr&&M.ti<Fd.t.length-1?M.fr*36e5:0);
function setPos(h){const Fd=F();if(!Fd)return;h=clamp(h,0,Fd.t.length-1);const k=Math.floor(h+1e-9),fr=Math.round((h-k)*4)/4;M.fr=k>=Fd.t.length-1?0:fr;setT(k,true)}
const vk=(lev,w)=>lev==='10'?'wind_'+w+'_10m':/^h\d+$/.test(lev)?'wind_'+w+'_'+lev:'wind_'+w+'_'+lev+'hPa';
function at(Fd,v,k,lat,lon){const a=Fd.v[v];if(!a)return null;const n=Fd.nx*Fd.ny,fy=(lat-Fd.lat0)/Fd.d,fx=(lon-Fd.lon0)/Fd.dlon;if(fy<0||fx<0||fy>Fd.ny-1||fx>Fd.nx-1)return null;
  const iy=Math.min(Fd.ny-2,fy|0),ix=Math.min(Fd.nx-2,fx|0),wy=fy-iy,wx=fx-ix,g=(y,x)=>a[k*n+y*Fd.nx+x];const r=g(iy,ix)*(1-wy)*(1-wx)+g(iy,ix+1)*(1-wy)*wx+g(iy+1,ix)*wy*(1-wx)+g(iy+1,ix+1)*wy*wx;return r===r?r:null}
function windAt(Fd,lev,k,lat,lon){const n=Fd.nx*Fd.ny,S=Fd.v[vk(lev,'speed')],Dd=Fd.v[vk(lev,'direction')];if(!S||!Dd)return null;const fy=(lat-Fd.lat0)/Fd.d,fx=(lon-Fd.lon0)/Fd.dlon;if(fy<0||fx<0||fy>Fd.ny-1||fx>Fd.nx-1)return null;
  const iy=Math.min(Fd.ny-2,fy|0),ix=Math.min(Fd.nx-2,fx|0),wy=fy-iy,wx=fx-ix;let u=0,v=0;for(const[y,x,w]of[[iy,ix,(1-wy)*(1-wx)],[iy,ix+1,(1-wy)*wx],[iy+1,ix,wy*(1-wx)],[iy+1,ix+1,wy*wx]]){const i=k*n+y*Fd.nx+x,r=Dd[i]*Math.PI/180;u+=w*S[i]*Math.sin(r);v+=w*S[i]*Math.cos(r)}
  const sp=Math.hypot(u,v);return sp===sp?{sp,dir:(Math.atan2(u,v)*180/Math.PI+360)%360}:null}
const slice=(Fd,v,k)=>{const n=Fd.nx*Fd.ny;return Fd.v[v].subarray(k*n,(k+1)*n)};
const RM=()=>!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
/* Modellbahnen: Schlüssel der eingeblendeten Fahrt in BWMV.DATA ('region' oder Selektor des Fahrtdetails) */
const MV=()=>window.BWMV;
function mvKey(){const k=M.route,V=MV();return k&&V&&V.DATA&&V.DATA[k]?k:null}
function mvOv(t){const k=mvKey();if(!k)return null;try{return MV().overlay(k,t)}catch(e){return null}}
function overlay(k){let Fd=F();const ov={lines:[],marks:[],barbs:[],barbGap:46};if(!Fd)return ov;const L=M.lay;if(M.fr&&k===M.ti&&k<Fd.t.length-1){Fd=frame(Fd,k,M.fr);k=0}
  ov.images=[];ov.tiles=[];const img=(lay,v,rk)=>{if(L[lay]&&Fd.v[v])ov.images.push(image(Fd,lay,slice(Fd,v,k),RAMP[rk||lay]))};
  img('temp','temperature_2m');img('windc',vk(M.lev,'speed'));if(L.gust&&Fd.v.wind_gusts_10m)ov.images.push(image(Fd,'gust',slice(Fd,'wind_gusts_10m',k),RAMP.windc));
  img('ch','cloud_cover_high');img('cm','cloud_cover_mid');img('cl','cloud_cover_low');img('cloud','cloud_cover');img('vis','visibility');img('cape','cape');img('rain','precipitation');
  if(L.radar&&M.radar&&M.radar.u)ov.tiles.push({u:M.radar.u,max:7,alpha:0.85*M.op});
  if(L.frz&&Fd.v.freezing_level_height&&Y()){const sx=Fd.dlon/Fd.d;for(const c of Y().contours(null,Fd.d<=0.5?250:500,null,{a:slice(Fd,'freezing_level_height',k),nx:Fd.nx,ny:Fd.ny,lat0:Fd.lat0,lon0:Fd.lon0,d:Fd.d}))ov.lines.push({pts:c.pts.map(q=>({lat:q.lat,lon:Fd.lon0+(q.lon-Fd.lon0)*sx})),iso:true,isoLabel:'0° '+c.lv+' m',width:1.4,color:'#0aa3c2'})}
  if(L.iso&&Y()){const fld={a:slice(Fd,'pressure_msl',k),nx:Fd.nx,ny:Fd.ny,lat0:Fd.lat0,lon0:Fd.lon0,d:Fd.d};
    const sx=Fd.dlon/Fd.d,fix=q=>({lat:q.lat,lon:Fd.lon0+(q.lon-Fd.lon0)*sx});
    for(const c of Y().contours(null,Fd.step,null,fld))ov.lines.push({pts:sx===1?c.pts:c.pts.map(fix),iso:true,isoLabel:String(c.lv),width:c.lv%(Fd.step*5)===0?1.9:1.1,color:c.lv>=1016?'#1f5fbf':'#b3392b'});
    if(Fd.step>=4)for(const c of Y().centers(null,fld))ov.marks.push({lat:c.lat,lon:fix(c).lon,kind:'hl',hl:c.k,label:Math.round(c.p)+''})}
  /* Windpfeile – auch als ruhiger Ersatz für die Teilchen, wenn das System weniger Bewegung wünscht */
  if(L.wind||(L.flow&&RM())){const S=Fd.v[vk(M.lev,'speed')],Dd=Fd.v[vk(M.lev,'direction')],n=Fd.nx*Fd.ny;if(S&&Dd)for(let y=0;y<Fd.ny;y++)for(let x=0;x<Fd.nx;x++){const i=k*n+y*Fd.nx+x;if(S[i]===S[i])ov.barbs.push({lat:Fd.lat0+y*Fd.d,lon:Fd.lon0+x*Fd.dlon,sp:S[i],dir:Dd[i]})}
    if(S&&Dd&&M.map&&M.map.s>=60)for(let y=0;y<Fd.ny-1;y++)for(let x=0;x<Fd.nx-1;x++){const la=Fd.lat0+(y+0.5)*Fd.d,lo=Fd.lon0+(x+0.5)*Fd.dlon,w=windAt(Fd,M.lev,k,la,lo);if(w)ov.barbs.push({lat:la,lon:lo,sp:w.sp,dir:w.dir})}}
  /* Modellbahnen der gewählten Fahrt (modelle.js) – eine Karte für Wetter-Ebenen und Modelle (Wunsch David 15.12.2026, 14:49) */
  const mo=mvOv(Fd.t[k]);if(mo){for(const l of mo.lines)ov.lines.push(l);for(const q of mo.marks)ov.marks.push(q)}
  const r=curRoute();if(r){const t=Fd.t[k],p=r.path.map(q=>({lat:q.lat,lon:q.lon,t:q.t,alt:rAlt(q)})),b=posAt(r,t),e=r.path[r.path.length-1];ov.lines.push({pts:p,color:'#111',width:3.2,label:r.title||'Fahrt'});
    /* mit Modellbahnen tragen deren Schilder Start und Landeorte – keine doppelten Schilder */
    if(!mo)ov.marks.push({lat:r.path[0].lat,lon:r.path[0].lon,label:'Start '+W.fHM(r.path[0].t),color:'#18864b'},{lat:e.lat,lon:e.lon,label:'Landung '+W.fHM(e.t),color:'#18864b',kind:'land'});
    if(b)ov.marks.push({lat:b.lat,lon:b.lon,label:'Ballon '+W.fHM(t)+' · '+Math.round(b.alt/100)*100+' m',color:'#e30613',kind:/Gas/.test(r.title||'')?'gas':'hot'})}
  if(M.pt)ov.marks.push({lat:M.pt.lat,lon:M.pt.lon,label:'Punkt',color:'#8e44ad',kind:'land'});
  return ov}
/* Fahrhöhe (m über Meer) → nächster 1000-ft-Schritt */
const levFor=alt=>{const ft=clamp(Math.round(alt/FT/1000)*1000,0,20000);return levOf(ft)};

/* ---------- Werte an einem Punkt (Tooltip und Infofeld) ---------- */
const kt=kmh=>kmh/1.852;
function modelLabel(Fd){Fd=Fd||F();const m=modOf(Fd?Fd.model:M.model),n=m[0]==='auto'?'Auto':m[1].split(' · ')[0];return'Modell: '+n+(m[0]==='mb'?' (Höhenwind; Boden, Druck, Wolken: Auto)':'')+(Fd&&Fd.run?', Lauf '+(W.fDH?W.fDH(Fd.run):new Date(Fd.run).toISOString()):m[0]==='auto'?', Lauf je Modell':'')}
function tipData(Fd,k,lat,lon){if(!Fd)return null;const el=Fd.el?at(Object.assign({},Fd,{v:{e:Fd.el}}),'e',0,lat,lon):null;
  const hs=[...M.hs].sort((a,b)=>ftOf(a)-ftOf(b)).map(lev=>{const ft=ftOf(lev),w=windAt(Fd,lev,k,lat,lon),ld=!!Fd.pend['L'+lev]||(lev!=='10'&&!Fd.v[vk(lev,'speed')]);
    return{lev,ft,lab:hShort(ft),m:Math.round(ft*FT),on:lev===M.lev,sp:w?w.sp:null,kt:w?kt(w.sp):null,dir:w?w.dir:null,rose:w&&B.rose?B.rose(w.dir):'',why:w?'':ld?'lädt …':el!=null&&ft&&ft*FT<el?'unter Gelände':'keine Daten'}});
  const g=at(Fd,'wind_gusts_10m',k,lat,lon);return{t:Fd.t[k],lat,lon,el,hs,gust:g,gustKt:g!=null?kt(g):null,model:modelLabel(Fd)}}
function tipHtml(d){if(!d)return'';const r=Math.round;
  return'<b>'+esc(W.fDH?W.fDH(d.t):'')+'</b><br>'+d.hs.map(h=>'<span class="wxtr'+(h.on?' on':'')+'"><b>'+esc(h.lab)+(h.ft&&!ftU()?' <small>'+h.m+' m</small>':'')+'</b> '+(h.sp!=null?r(h.sp)+' km/h · '+r(h.kt)+' kt aus '+String(r(h.dir)%360).padStart(3,'0')+'° '+esc(h.rose):'<i>'+esc(h.why)+'</i>')+'</span>').join('<br>')+
    (d.gust!=null?'<br>Böen am Boden '+r(d.gust)+' km/h · '+r(d.gustKt)+' kt':'')+'<br><span class="vm-dim">'+esc(d.model)+(d.el!=null?' · Gelände ≈ '+r(d.el)+' m':'')+'</span>'}
function info(k){const Fd=F();if(!Fd)return'';const t=Fd.t[k],r=curRoute(),b=r&&posAt(r,t),q=M.pt||b;let h='';
  const line=(nm,la,lo)=>{const p=at(Fd,'pressure_msl',k,la,lo),c=at(Fd,'cloud_cover',k,la,lo),rr=at(Fd,'precipitation',k,la,lo);if(p==null)return'<div class="note">'+esc(nm)+': ausserhalb des Kartenfelds.</div>';
    return'<div class="wxpt"><b>'+esc(nm)+'</b> · '+la.toFixed(2)+'°, '+lo.toFixed(2)+'° · Druck '+Math.round(p)+' hPa · Wolken '+Math.round(c)+' % · Regen '+(rr>=0.05?rr.toFixed(1)+' mm/h':'keiner')+'<div class="wxws">'+tipHtml(tipData(Fd,k,la,lo))+'</div></div>'};
  if(r){const t0=r.path[0].t,t1=r.path[r.path.length-1].t;if(t1<Fd.t[0]||t0>Fd.t[Fd.t.length-1])h+='<div class="box l1">Diese Fahrt ('+esc(W.fDH(t0))+' – '+esc(W.fHM(t1))+') liegt ausserhalb der 72 h dieser Prognose. Die Linie wird gezeigt, Wind und Ballon zur Fahrzeit nicht.</div>'}
  if(b)h+=line('Ballon um '+W.fHM(t)+' auf '+Math.round(b.alt/100)*100+' m',b.lat,b.lon);else if(r&&!/ausserhalb/.test(h))h+='<div class="note">Die Fahrt läuft von '+esc(W.fDH(r.path[0].t))+' bis '+esc(W.fDH(r.path[r.path.length-1].t))+' – Zeit dorthin schieben, dann zeigt die Karte den Ballon.</div>';
  if(M.pt)h+=line('Gewählter Punkt',M.pt.lat,M.pt.lon);else h+='<div class="note">Karte antippen = Werte am Punkt.</div>';
  return h}
function setT(k,keep){const Fd=F();if(!Fd)return;if(!keep)M.fr=0;M.ti=clamp(k,0,Fd.t.length-1);const r=curRoute(),b=r&&posAt(r,tNow(Fd));if(M.auto&&b){const l=levFor(b.alt);if(l!==M.lev)setLev(l,true)}FLW.uvKey='';draw()}
/* Höhe wählen: ersetzt die Haupthöhe in der Vergleichsliste */
function setLev(l,auto){if(!auto)M.auto=false;const i=M.hs.indexOf(M.lev);if(!M.hs.includes(l)){if(i>=0)M.hs[i]=l;else M.hs.unshift(l)}M.lev=l;M.hs=[...new Set(M.hs)].slice(0,MAXH);persist();needLev(l);FLW.uvKey='';hsDraw();draw()}
function box200(){let c=null;try{const q=W.Q&&W.Q.site;c=q==='cust'?W.SET.cust:(typeof W.sites==='function'?W.sites():Array.isArray(W.sites)?W.sites:[]).find(x=>x.id===q)}catch(e){}if(!c||!isFinite(c.lat))c=W.HASLE&&isFinite(W.HASLE.lat)?W.HASLE:{lat:47.02,lon:7.65};
  const hl=100/111,hw=100/(111*Math.cos(c.lat*Math.PI/180));return{minLat:c.lat-hl,maxLat:c.lat+hl,minLon:c.lon-hw,maxLon:c.lon+hw}}

/* ---------- Wind in Bewegung: Teilchen auf eigener Zeichenfläche über der Karte ---------- */
const FLW={cv:null,cx:null,P:[],raf:0,uvKey:'',U:null,V:null,view:'',fr:0,fT:0,skip:0};
const mobile=()=>(M.map&&M.map.W<700)||!!(window.matchMedia&&matchMedia('(pointer: coarse)').matches);
function flowOK(){const t=$('#t-wetter');return!!(M.lay.flow&&!RM()&&M.map&&FLW.cv&&F()&&document.visibilityState!=='hidden'&&!(t&&t.hidden))}
function flowSync(){if(flowOK()){if(!FLW.raf){FLW.fT=performance.now();FLW.fr=0;FLW.raf=requestAnimationFrame(flowStep)}}else{if(FLW.raf)cancelAnimationFrame(FLW.raf);FLW.raf=0;if(FLW.cx&&FLW.cv)FLW.cx.clearRect(0,0,FLW.cv.width,FLW.cv.height)}}
function flowUV(Fd){const key=fkey(gridOf())+'|'+M.ti+'|'+M.lev;if(FLW.uvKey===key&&FLW.U)return true;const S=Fd.v[vk(M.lev,'speed')],Dd=Fd.v[vk(M.lev,'direction')];if(!S||!Dd)return false;
  const n=Fd.nx*Fd.ny,o=M.ti*n,U=new Float32Array(n),V=new Float32Array(n);for(let i=0;i<n;i++){const s=S[o+i],r=Dd[o+i]*Rr;U[i]=s===s?-s*Math.sin(r):NaN;V[i]=s===s?-s*Math.cos(r):NaN}FLW.U=U;FLW.V=V;FLW.uvKey=key;return true}
function flowSample(Fd,lat,lon){const fy=(lat-Fd.lat0)/Fd.d,fx=(lon-Fd.lon0)/Fd.dlon;if(fy<0||fx<0||fy>Fd.ny-1||fx>Fd.nx-1)return null;const iy=Math.min(Fd.ny-2,fy|0),ix=Math.min(Fd.nx-2,fx|0),wy=fy-iy,wx=fx-ix,i=iy*Fd.nx+ix,U=FLW.U,V=FLW.V;
  const u=U[i]*(1-wy)*(1-wx)+U[i+1]*(1-wy)*wx+U[i+Fd.nx]*wy*(1-wx)+U[i+Fd.nx+1]*wy*wx,v=V[i]*(1-wy)*(1-wx)+V[i+1]*(1-wy)*wx+V[i+Fd.nx]*wy*(1-wx)+V[i+Fd.nx+1]*wy*wx;return u===u&&v===v?[u,v]:null}
function flowSeed(Fd,p){const m=M.map,b=m.bounds(),la0=Math.max(b.minLat,Fd.lat0),la1=Math.min(b.maxLat,Fd.lat0+(Fd.ny-1)*Fd.d),lo0=Math.max(b.minLon,Fd.lon0),lo1=Math.min(b.maxLon,Fd.lon0+(Fd.nx-1)*Fd.dlon);
  p=p||{};if(la1<=la0||lo1<=lo0){p.lat=NaN;p.age=0;return p}p.lat=imyd(myd(la0)+Math.random()*(myd(la1)-myd(la0)));p.lon=lo0+Math.random()*(lo1-lo0);p.age=0;p.max=40+Math.random()*80;return p}
function flowStep(now){FLW.raf=0;if(!flowOK()){flowSync();return}FLW.raf=requestAnimationFrame(flowStep);
  /* Karte gerade nicht sichtbar (anderes Register, z. B. «Höhenwind»): Schleife läuft weiter, rechnet und zeichnet aber nichts (sparsam beim Ziehen im Höhenprofil) */
  if(M.map&&M.map.host&&!M.map.host.getClientRects().length)return;
  const mob=mobile();if(mob&&(FLW.skip=(FLW.skip+1)%2))return;/* Handy: halbe Bildrate, ruhiger und sparsamer */
  const Fd=F(),m=M.map,cv=FLW.cv,cx=FLW.cx,d=m.dpr||1;if(!flowUV(Fd))return;
  const w=Math.round(m.W*d),h=Math.round(m.H*d);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;FLW.view=''}
  const want=clamp(Math.round(m.W*m.H/(mob?1000:650)),mob?300:400,mob?700:2400);while(FLW.P.length<want)FLW.P.push(flowSeed(Fd));if(FLW.P.length>want)FLW.P.length=want;
  const view=m.c.lat.toFixed(5)+'|'+m.c.lon.toFixed(5)+'|'+m.s.toFixed(3);cx.setTransform(d,0,0,d,0,0);
  if(view!==FLW.view){FLW.view=view;cx.clearRect(0,0,m.W,m.H)}else{cx.globalCompositeOperation='destination-in';cx.fillStyle='rgba(0,0,0,'+(mob?0.92:0.95)+')';cx.fillRect(0,0,m.W,m.H);cx.globalCompositeOperation='source-over'}
  const kpx=(mob?0.045:0.06)*clamp(m.s/150,0.6,2.2)**0.25,seg={};
  for(const p of FLW.P){if(!(p.lat===p.lat)||p.age++>p.max){flowSeed(Fd,p);continue}const uv=flowSample(Fd,p.lat,p.lon);if(!uv){flowSeed(Fd,p);continue}
    const x=m.X(p.lon),y=m.Y(p.lat),nx=x+uv[0]*kpx,ny=y-uv[1]*kpx;if(x<-20||y<-20||x>m.W+20||y>m.H+20){flowSeed(Fd,p);continue}
    const q=m.inv(nx,ny);p.lat=q.lat;p.lon=q.lon;const c=M.lay.windc?'rgba(255,255,255,.85)':spCol(Math.hypot(uv[0],uv[1]));(seg[c]||(seg[c]=[])).push(x,y,nx,ny)}
  cx.lineWidth=mob?2:1.8;cx.lineCap='round';for(const c in seg){const a=seg[c];cx.strokeStyle=c;cx.beginPath();for(let i=0;i<a.length;i+=4){cx.moveTo(a[i],a[i+1]);cx.lineTo(a[i+2],a[i+3])}cx.stroke()}
  FLW.fr++;if(now-FLW.fT>=1000){M.perf.fps=Math.round(FLW.fr*1000/(now-FLW.fT)*(mob?1:1));M.perf.particles=FLW.P.length;FLW.fr=0;FLW.fT=now}}
if(typeof document.addEventListener==='function')document.addEventListener('visibilitychange',()=>flowSync());

/* ---------- Anzeige ---------- */
function legend(){const el=$('#x-leg');if(!el)return;const L=M.lay,o=[],sw=(c,t)=>'<span><i class="sw" style="background:'+c+'"></i>'+t+'</span>';
  if(L.flow)o.push(RM()?'<span>Bewegung reduziert: stehende Windpfeile</span>':'<span class="wxsp">Teilchen nach Stärke '+SPC.map(s=>'<i class="sw" style="background:'+s[1]+'"></i>'+s[0]).join(' ')+' km/h</span>');
  if(L.wind)o.push('<span>Windpfeile: Schaft zeigt, woher der Wind kommt · kurzer Strich 5 kt · langer 10 kt · Dreieck 50 kt</span>');
  if(L.windc||L.gust)o.push(sw('rgba(190,200,40,.7)',(L.gust?'Böen ':'Wind ')+'30')+sw('rgba(240,160,30,.75)','50')+sw('rgba(225,70,40,.8)','75 km/h'));
  if(L.iso)o.push('<span>Isobaren: blau hoch, rot tief</span>');if(L.frz)o.push('<span>türkis = Nullgradgrenze</span>');
  if(L.cloud||L.cl||L.cm||L.ch)o.push(sw('rgba(115,125,140,.7)','Wolken (dichter = dunkler)'));
  if(L.rain)o.push(sw('rgba(140,200,245,.7)','Regen schwach')+sw('rgba(20,70,200,.75)','mässig')+sw('rgba(150,40,170,.8)','stark'));
  if(L.radar)o.push('<span>Radar: gemessen, nicht Prognose</span>');if(L.vis)o.push(sw('rgba(70,75,85,.8)','Sicht unter 1 km'));
  if(L.cape)o.push(sw('rgba(240,200,40,.6)','CAPE 400')+sw('rgba(220,50,40,.7)','2000 J/kg'));if(L.temp)o.push(sw('rgba(40,90,220,.5)','−10')+sw('rgba(90,190,90,.5)','10')+sw('rgba(235,120,40,.6)','30 °C'));
  el.innerHTML=o.join('');el.hidden=!o.length}
function hsDraw(){const el=$('#x-hs');if(!el)return;el.innerHTML=M.hs.length>1?M.hs.map(l=>'<span class="wxh'+(l===M.lev?' on':'')+'"><button type="button" data-xhs="'+l+'" title="als Hauptebene">'+esc(hShort(ftOf(l)))+'</button>'+(l===M.lev?'':'<button type="button" data-xhrm="'+l+'" aria-label="entfernen">×</button>')+'</span>').join(''):'';
  const a=$('#x-hadd');if(a)a.disabled=M.hs.length>=MAXH}
function routeOpts(){const s=$('#x-route');if(!s)return;const R=routes(),SV=M.saved;
  s.innerHTML='<option value="">keine</option>'+(R.length?'<optgroup label="Gerechnet (dieser Besuch)">'+R.map(x=>'<option value="'+x.s+'"'+(x.s===M.route?' selected':'')+'>'+esc(x.n+' · '+((x.r.title||'').split(' · ').slice(-3).join(' · ')||W.fDH(x.r.t0)))+'</option>').join('')+'</optgroup>':'')+
    (SV?(SV.length?'<optgroup label="Gespeicherte Fahrten (neueste '+SV.length+')">'+SV.map(x=>'<option value="'+esc(x.key)+'"'+(x.key===M.route?' selected':'')+'>'+esc(x.n+' · '+(x.t0&&W.fDH?W.fDH(x.t0):'')+' · '+x.typ+' · '+x.src)+'</option>').join('')+'</optgroup>':'<option disabled>keine gespeicherten Fahrten</option>'):'<option disabled>'+(M.savedBusy?'lade Gespeicherte Fahrten …':'Gespeicherte Fahrten: Auswahl öffnen lädt')+'</option>');
  s.value=M.route}
function modelOpts(){const s=$('#x-model');if(!s)return;const L=modelsFor(gridOf());if(!L.some(m=>m[0]===M.model))M.model='auto';s.innerHTML=L.map(m=>'<option value="'+m[0]+'">'+esc(m[1])+'</option>').join('');s.value=M.model}
/* Gruppe «Modelle» der Bedienleiste: Schalter je Modell, Alle, Nur gewähltes, Mittel aus allen mit Streuung (modelle.js) */
function mvCtl(){const el=$('#x-mv');if(!el)return;const k=mvKey(),V=MV();let h,st='';
  if(k&&V&&V.ctl){h=V.ctl(k);try{const o=V.trOf(k);st=o?o.tr.length+'/'+o.all.length+(o.E?' · '+TT('Mittel'):''):''}catch(e){}}
  else h='<div class="note">'+esc(TT(curRoute()?'Modellbahnen werden gerechnet …':'Modellbahnen: erst mit gewählter Fahrt.'))+'</div>';
  if(el._h!==h){el._h=h;el.innerHTML=h}const s=$('#x-mvs');if(s&&s.textContent!==st)s.textContent=st}
function draw(){const Fd=F();if(!Fd){layWx();mvCtl();return}const k=M.ti,sl=$('#x-sl'),hv=k+M.fr;if(sl){const st=String(M.stepMin/60);if(sl.step!==st)sl.step=st;if(Math.abs(+sl.value-hv)>1e-6)sl.value=hv}const tt=$('#x-time');if(tt)tt.innerHTML='<b class="wxtt">'+esc(W.fDH(tNow(Fd)))+'</b><span class="note wxint">'+(M.fr?esc(TT('zwischen den Modellstunden geglättet')):'')+'</span>';
  try{if(window.BWSYN&&window.BWSYN.S.F)window.BWSYN.setTime(tNow(Fd))}catch(e){}
  const lv=$('#x-lev');if(lv)lv.value=M.auto&&curRoute()?'auto':M.lev;const ln=$('#x-levn');if(ln)ln.textContent=M.auto&&curRoute()?'→ '+hLab(ftOf(M.lev)):'';
  const busy=Object.keys(Fd.pend||{});const up=$('#x-up');if(up)up.textContent=busy.some(x=>x[0]==='L')?'Lade Höhenwind '+(Fd.model==='mb'?'(meteoblue, '+MBN*MBN+' Punkte) ':'')+'…':busy.length?'Lade Zusatzebene …':M.lay.radar&&M.radar?(M.radar.err||'Radar gemessen '+W.fHM(M.radar.t)+' (RainViewer)'):(Fd.tEnd>=0&&k>Fd.tEnd?'Dieses Modell reicht nur bis '+W.fDH(Fd.t[Fd.tEnd])+' – danach keine Werte.':'');
  const pi=$('#x-info');if(pi)pi.innerHTML=info(k);const bd=$('#x-badge');if(bd)bd.textContent=modelLabel(Fd)+' · '+hLab(ftOf(M.lev));
  const gi=$('#x-grid');if(gi)gi.textContent='Raster: ca. '+Math.round(Fd.d*111)+' km · Isobaren alle '+Fd.step+' hPa'+(Fd.d<=0.5?' · feines Regionalmodell, zeigt auch Täler und Schauer grob':'')+'.';
  const db=$('#x-days');if(db){const ds=[];for(let i=0;i<Fd.t.length;i++)if(window.B.zparts(Fd.t[i]).h===12)ds.push(i);const on=ds.find(i=>Math.abs(i-k)<12),dk=ds.join(',')+'|'+on;if(db.dataset.k!==dk){db.dataset.k=dk;db.innerHTML=ds.map(i=>'<button type="button" data-xt="'+i+'"'+(i===on?' class="pri"':'')+'>'+esc(W.fDay(Fd.t[i]))+'</button>').join('');
    /* Handy: Tagesknöpfe in einer waagrecht scrollbaren Reihe – den gewählten Tag in seiner Reihe sichtbar machen, ohne die Seite zu verschieben */
    const a=db.querySelector('.pri');if(a&&db.scrollWidth>db.clientWidth+1)db.scrollLeft=Math.max(0,a.offsetLeft-db.offsetLeft-(db.clientWidth-a.offsetWidth)/2)}}
  if(M.tip)tipShow(M.tip.lat,M.tip.lon,M.tip.pin);
  if(M.map)try{const r=curRoute(),G=gridOf(),mo=r?mvOv(tNow(Fd)):null,fk=r?'route|'+M.route+'|'+(r.key||r.t0)+(M.wide?'|w':'')+(mo?'|'+mo.key:''):fkey(G),bb=r?rideBB(r,G,M.wide,mo&&mo.pts):!G.fine?box200():{minLat:Fd.lat0+2*Fd.d,maxLat:Fd.lat0+(Fd.ny-3)*Fd.d,minLon:Fd.lon0+2*Fd.dlon,maxLon:Fd.lon0+(Fd.nx-3)*Fd.dlon};
    if(fk!==M.fitKey){M.fitKey=fk;M.map.setOverlay(overlay(k),bb,fk)}else M.map.setOverlay(overlay(k));
    const V=MV(),mk=mvKey();if(V&&V.MAPS){for(const x in V.MAPS)if(V.MAPS[x]===M.map&&x!==mk)delete V.MAPS[x];if(mk){V.MAPS[mk]=M.map;M.map._mvEns=mo?mo.E:null}}}catch(e){}
  mvCtl();
  {const iw=$('#x-isow'),r=curRoute();if(iw){const sm=r&&M.lay.iso&&(M.wide||isoSmall(M.map&&M.map.bounds()));iw.hidden=!sm;iw.innerHTML=sm?(M.wide?'<button type="button" class="lnk" data-xwide="0">'+esc(TT('Ausschnitt der Fahrt'))+'</button>':'<button type="button" class="lnk wxisob" data-xwide="1">'+esc(TT('Isobaren:'))+' '+esc(TT('grösseren Ausschnitt zeigen'))+'</button>'):''}}
  flowSync();layWx()}
/* Ausschnitt = Gebiet der Fahrt (Start bis Landung; Region: Bereich der Trajektorien) mit etwas Rand (Korrektur David 15.12. 07:43: «Die Karte muss
   entsprechend der Fahrt gezoomt sein», keine Mindestgrösse). Rand: 20 % je Seite, mindestens ca. 1.5 km. Auf Wunsch («Isobaren: grösseren Ausschnitt
   zeigen») zwei Zoomstufen hinaus (Kantenlänge ×4, Regel der Grosswetterlage). Neu eingepasst nur bei anderer Fahrt – eigenes Zoomen bleibt. */
function rideBB(r,G,wide,xp){let a=90,b=-90,c=180,d=-180;for(const q of xp&&xp.length?r.path.concat(xp):r.path){if(!isFinite(q.lat)||!isFinite(q.lon))continue;a=Math.min(a,q.lat);b=Math.max(b,q.lat);c=Math.min(c,q.lon);d=Math.max(d,q.lon)}
  const cl=(a+b)/2,co=(c+d)/2,k=Math.max(0.3,Math.cos(cl*Math.PI/180));let o;
  if(wide){const h=(b-a)*2,w=(d-c)*2;o={minLat:cl-Math.max(h,0.15),maxLat:cl+Math.max(h,0.15),minLon:co-Math.max(w,0.15/k),maxLon:co+Math.max(w,0.15/k)}}
  else{const pl=Math.max((b-a)*0.2,0.0135),po=Math.max((d-c)*0.2,0.0135/k);o={minLat:a-pl,maxLat:b+pl,minLon:c-po,maxLon:d+po}}
  /* begrenzt auf das geladene Wetterfeld (ausserhalb keine Werte), aber Start und Landung bleiben immer drin */
  if(G&&G.fine){const B0=boxOf(G);o.minLat=Math.min(a,Math.max(o.minLat,B0[0]));o.maxLat=Math.max(b,Math.min(o.maxLat,B0[1]));o.minLon=Math.min(c,Math.max(o.minLon,B0[2]));o.maxLon=Math.max(d,Math.min(o.maxLon,B0[3]))}return o}
/* Isobaren auf kleinem Ausschnitt kaum aussagekräftig: Hinweis, der nur auf Antippen hinauszoomt */
const TT=x=>window.BWT?window.BWT(x):x;
const isoSmall=b=>b&&(b.maxLat-b.minLat)<1.2;
/* Schichten-Baustein (layers.js): Wind je Höhe am gewählten Punkt und Zeitpunkt – nur aus den Höhenstufen, die die Karte schon geladen hat (kein Abruf) */
function layWx(){const h=$('#x-lay');if(!h||!window.BWLAY)return;
  window.BWLAY.mount(h,'wxkarte',()=>{const Fd=F();if(!Fd)return{miss:'Daten fehlen: Karte noch nicht geladen.'};const k=M.ti,t=Fd.t[k],r=curRoute(),b=r&&posAt(r,t),q=M.pt||b;
    if(!q)return{miss:'Daten fehlen: Karte antippen, um den Ort zu wählen.'};
    const d=tipData(Fd,k,q.lat,q.lon);if(!d)return{miss:'Daten fehlen: ausserhalb des Rasters.'};const el0=d.el!=null?d.el:null;if(el0==null)return{miss:'Daten fehlen: Gelände unbekannt.'};
    const L=d.hs.filter(x=>x.sp!=null&&x.dir!=null&&!(x.m&&x.m<=el0)).map(x=>{const z=x.lev==='10'?el0+10:x.m,ms=x.sp/3.6,a=x.dir*Math.PI/180;return{z,u:-ms*Math.sin(a),v:-ms*Math.cos(a)}}).sort((a,c)=>a.z-c.z);
    if(L.length<2)return{miss:L.length?'Daten fehlen: Höhenwind ist nur auf einer Höhe geladen, weitere Höhen in der Karte zufügen.':'Daten fehlen: Höhenwind ist an diesem Punkt nicht geladen.'};
    const zMin=Math.ceil(L[0].z/50)*50,zMax=Math.floor(L[L.length-1].z/50)*50;if(!(zMax>zMin+250))return{miss:'Daten fehlen: zu wenige Höhenstufen.'};
    const pz=b?b.alt:M.lev!=='10'?ftOf(M.lev)*FT:null;
    return{id:'wxkarte',lat:q.lat,lon:q.lon,elev:el0,t0:t,dur:60,wind:window.BWLAY.fromLevels(L),model:{n:modelLabel(Fd)},zMin,zMax,z:pz!=null?clamp(pz,zMin,zMax):undefined,plan:pz!=null?{z:pz,label:b?'Fahrthöhe':'Kartenhöhe'}:null,th:{go:+W.SET.th.mHiGo||30,no:+W.SET.th.mHiNo||45},fHM:W.fHM}},{minMs:600})}
/* Tooltip: Maus (bewegen) oder Finger (antippen) */
function tipShow(lat,lon,pin){const el=$('#x-tip'),m=M.map,Fd=F();if(!el||!m||!Fd)return;const d=tipData(Fd,M.ti,lat,lon);if(!d||!d.hs.some(h=>h.sp!=null||h.why)){el.hidden=true;return}
  el.innerHTML=(pin?'<button type="button" class="vm-x" data-xtipx="1" aria-label="Schliessen">×</button>':'')+tipHtml(d);el.hidden=false;el.classList.toggle('pin',!!pin);
  const x=m.X(lon),y=m.Y(lat),w=el.offsetWidth||230,h=el.offsetHeight||110;let L=x+16,T=y+16;if(L+w>m.W-6)L=x-w-16;if(T+h>m.H-6)T=y-h-16;el.style.left=Math.max(4,L)+'px';el.style.top=Math.max(4,T)+'px';M.tip={lat,lon,pin:!!pin}}
function tipHide(){const el=$('#x-tip');if(el)el.hidden=true;M.tip=null}
function render(){const el=$('#x-main');if(!el)return;const Fd=F();
  if(!$('#x-map')){el.innerHTML='<div class="card wxc"><div class="wxgrps"><details class="wxgrp" id="x-gwx"><summary>'+esc(TT('Wetter-Ebenen'))+'</summary><div class="wxbar">'+
      '<label class="wxf">Modell<select id="x-model"></select></label>'+
      '<div class="wxf"><span class="wxl">Höhe <small>ft über Meer · ab 7000 ft Flugfläche</small></span><div class="wxstep"><button type="button" data-xh="-1" aria-label="tiefer">−</button><select id="x-lev" aria-label="Höhe"><option value="auto">wie der Ballon</option>'+HTS.map(f=>'<option value="'+levOf(f)+'">'+hLab(f)+'</option>').join('')+'</select><button type="button" data-xh="1" aria-label="höher">+</button><button type="button" id="x-hadd" class="sec" title="Diese Höhe zum Vergleich im Tooltip behalten (höchstens '+MAXH+')">＋ vergleichen</button></div><div id="x-hs" class="wxhs"></div></div>'+
      '<label class="wxf">Fahrt einblenden<select id="x-route"></select></label>'+
      '<details class="wxmore"><summary>Ausschnitt</summary><div class="grid2"><label>Ausschnitt<select id="x-key"><option value="eu">Europa (Übersicht, ca. 165 km)</option><option value="site">fein um den Startplatz (ca. 25 km)</option><option value="route">fein um die Fahrt</option></select></label><label>Feinheit<select id="x-res"><option value="0.25">ca. 28 km (550 km breit)</option><option value="0.125">ca. 14 km (280 km breit)</option><option value="0.0625">ca. 7 km (140 km breit)</option></select></label></div></details></div>'+
      '<div class="wxlay2">'+LGRP.map(g=>'<div class="lyg"><span class="lyh">'+g[0]+'</span>'+g[1].map(k=>{const l=LAYS.find(x=>x[0]===k),i=LINF[k];return'<label class="lyc'+(l[3]==='s'?' sf':'')+'" data-tip="'+esc('<b>'+l[1]+'</b><br>'+i[2]+(l[3]==='s'?'<br><i>Farbfläche – ersetzt die andere Farbfläche.</i>':''))+'"><input type="checkbox" data-xlay="'+k+'"'+(M.lay[k]?' checked':'')+'><span class="lyb"><svg viewBox="0 0 24 24" aria-hidden="true">'+i[1]+'</svg>'+i[0]+'</span></label>'}).join('')+'</div>').join('')+
      '<label class="wxop" title="Deckkraft der Farbfläche">Deckkraft <input type="range" id="x-op" min="0.2" max="1" step="0.05" value="'+M.op+'"></label></div></details>'+
      '<details class="wxgrp" id="x-gmv"><summary>'+esc(TT('Modelle'))+' <span class="note" id="x-mvs"></span></summary><div id="x-mv"></div></details></div><div class="row" style="margin:2px 0"><span class="note" id="x-levn"></span><span class="note" id="x-up"></span></div>'+
      '<div id="x-msg"></div><div class="wxtl"><div class="wxtl-now" id="x-time"></div>'+
      '<div class="wxtl-ctl"><button type="button" data-xstep="-1" id="x-prev" aria-label="früher">◀</button><button type="button" data-xstep="1" id="x-next" aria-label="später">▶</button><button type="button" id="x-play" class="pri">▶ Abspielen</button></div>'+
      '<div class="wxtl-opt"><label class="wxsm"><span>'+esc(TT('Schritt'))+'</span><select id="x-stepw">'+[15,30,60].map(m=>'<option value="'+m+'"'+(m===M.stepMin?' selected':'')+'>'+(m<60?m+' min':'1 h')+'</option>').join('')+'</select></label><label class="wxsm"><span>'+esc(TT('Tempo'))+'</span><select id="x-speed">'+[[0.5,'langsam'],[1,'mittel'],[2,'schnell']].map(o=>'<option value="'+o[0]+'"'+(o[0]===M.speed?' selected':'')+'>'+esc(TT(o[1]))+'</option>').join('')+'</select></label></div>'+
      '<div id="x-days" class="wxdays"></div>'+
      '<input type="range" id="x-sl" min="0" max="'+(HRS-1)+'" step="'+(M.stepMin/60)+'" value="0" aria-label="Zeitpunkt"></div>'+
      '<div id="x-isow" class="row" hidden></div><div id="x-map" class="vmap wxmap"></div><div class="legend" id="x-leg"></div>'+
      '<div class="note" id="x-grid"></div><div id="x-info"></div><div id="x-lay"></div></div>';
    {const nar=(window.innerWidth||1200)<700;for(const id of['#x-gwx','#x-gmv']){const d=$(id);if(d)d.open=!nar}}
    try{M.map=new window.VMap($('#x-map'),{eu:true});M.map.fit(box200());M.map.onMark=q=>{M.pt={lat:q.lat,lon:q.lon};tipShow(q.lat,q.lon,true);draw()};
      const host=$('#x-map'),cv=host.querySelector('canvas');
      /* Zeichenfläche der Teilchen direkt über der Karte, unter Knöpfen und Hinweisen; Klicks gehen durch */
      if(cv&&cv.after){FLW.cv=document.createElement('canvas');FLW.cv.className='wx-flow';FLW.cv.setAttribute('aria-hidden','true');cv.after(FLW.cv);FLW.cx=FLW.cv.getContext('2d')}
      if(host.appendChild){const tp=document.createElement('div');tp.id='x-tip';tp.className='vm-tip wx-tip';tp.hidden=true;host.appendChild(tp);const bg=document.createElement('div');bg.id='x-badge';bg.className='wx-badge';host.appendChild(bg)}
      if(cv&&cv.addEventListener){let q=0;cv.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||(M.tip&&M.tip.pin))return;const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;if(q)return;q=requestAnimationFrame(()=>{q=0;const mt=host.querySelector('.vm-tip:not(.wx-tip)');if(mt&&!mt.hidden){tipHide();return}const p=M.map.inv(x,y);tipShow(p.lat,p.lon,false)})});
        cv.addEventListener('pointerleave',()=>{if(!(M.tip&&M.tip.pin))tipHide()})}
      if(M.map.addLayers)M.map.addLayers(LAYS.filter(l=>LINF[l[0]]).map(l=>{const k=l[0];return{k,label:l[1],tip:LINF[k][2],icon:LINF[k][1],get:()=>!!M.lay[k],set:on=>setLay(k,on)}}))}catch(e){M.map=null}}
  if(M.route&&!M.rides[M.route]&&!routes().some(x=>x.s===M.route))M.route='';
  routeOpts();modelOpts();hsDraw();legend();
  $('#x-key').value=M.key;{const xr=$('#x-res');if(xr)xr.value=String(M.res)}
  $('#x-msg').innerHTML=(M.note?'<div class="note">'+esc(M.note)+'</div>':'')+(M.err?'<div class="box l1">Wetterkarte nicht geladen: '+esc(M.err)+' <button data-xload="1">nochmal</button></div>':M.busy?'<div class="note">Lade Wetterfeld …</div>':!Fd?'<div class="note">Noch nicht geladen. <button data-xload="1">Wetterkarte laden</button></div>':'');
  if(M.map)try{M.map.resize()}catch(e){}
  draw()}
function stop(){if(M.play){clearInterval(M.play);M.play=null;const b=$('#x-play');if(b)b.textContent='▶ Abspielen'}}
function show(sel){M.wide=false;M.route=sel;M.auto=true;M.key='route';M.pt=null;M.fitKey='';const r=curRoute(),Fd=F();if(r&&Fd)M.ti=clamp(Math.round((r.path[0].t-Fd.t[0])/36e5),0,Fd.t.length-1);try{location.hash='wetter'}catch(e){}}
async function pickRoute(v){M.note='';M.wide=false;if(v&&!routes().some(x=>x.s===v)&&!M.rides[v]){const r=await savedPick(v);if(!r){M.route='';render();return}}M.route=v;M.fitKey='';const r=curRoute(),Fd=F();
  if(r&&Fd){M.auto=true;const t0=r.path[0].t;if(t0>=Fd.t[0]&&t0<=Fd.t[Fd.t.length-1])setT(clamp(Math.round((t0-Fd.t[0])/36e5),0,Fd.t.length-1));else{const l=levFor(r.path.reduce((a,q)=>Math.max(a,rAlt(q)),0)/2);setLev(l,true)}}
  if(r&&M.key!=='eu'){M.key='route';await load()}else render()}
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;const go=t.closest('[data-wxshow]');if(go){show(go.dataset.wxshow);return}
  const xw=t.closest('[data-xwide]');if(xw){M.wide=xw.dataset.xwide==='1';draw();return}
  if(!t.closest('#t-wetter'))return;
  if(t.closest('[data-xtipx]')){tipHide();M.pt=null;draw();return}
  if(t.closest('#x-play')){if(M.play){stop();return}const Fd=F();if(!Fd)return;t.closest('#x-play').textContent='❚❚ Pause';M.play=setInterval(()=>{const Fd2=F();if(!Fd2||$('#t-wetter').hidden){stop();return}const r=curRoute();let a=0,b=(Fd2.tEnd>=0?Fd2.tEnd:Fd2.t.length-1);if(r){a=clamp(Math.floor((r.path[0].t-Fd2.t[0])/36e5)-2,0,b);b=clamp(Math.ceil((r.path[r.path.length-1].t-Fd2.t[0])/36e5)+2,a+1,b)}const h=M.ti+M.fr,q=M.stepMin/60;setPos(h>=b?a:h+q)},Math.round(650*M.stepMin/60/M.speed)+120);return}
  const st=t.closest('[data-xstep]');if(st){stop();setPos(M.ti+M.fr+(+st.dataset.xstep)*M.stepMin/60);return}
  const xt=t.closest('[data-xt]');if(xt){stop();setT(+xt.dataset.xt);return}
  const xh=t.closest('[data-xh]');if(xh){const i=HTS.indexOf(ftOf(M.lev)),j=clamp(i+ +xh.dataset.xh,0,HTS.length-1);if(j!==i)setLev(levOf(HTS[j]));return}
  if(t.closest('#x-hadd')){if(M.hs.length<MAXH){const i=HTS.indexOf(ftOf(M.lev)),cand=[i+3,i-3,i+5,i+1].map(j=>HTS[clamp(j,0,HTS.length-1)]).map(levOf).find(l=>!M.hs.includes(l));if(cand){M.hs.push(cand);needLev(cand);persist();hsDraw();draw()}}return}
  const hs=t.closest('[data-xhs]');if(hs){M.auto=false;M.lev=hs.dataset.xhs;needLev(M.lev);FLW.uvKey='';persist();hsDraw();draw();return}
  const hr=t.closest('[data-xhrm]');if(hr){M.hs=M.hs.filter(l=>l!==hr.dataset.xhrm);persist();hsDraw();draw();return}
  if(t.closest('[data-xload]')){load(true);return}});
document.addEventListener('change',e=>{const t=e.target;if(t&&t.id==='x-stepw'){M.stepMin=+t.value;persist();const h=M.ti+M.fr,q=M.stepMin/60;setPos(Math.round(h/q)*q)}else if(t&&t.id==='x-speed'){M.speed=+t.value;persist();if(M.play){stop();const b=$('#x-play');if(b)b.click()}}});
document.addEventListener('input',e=>{const t=e.target;if(t&&t.id==='x-sl'){stop();setPos(+t.value)}else if(t&&t.id==='x-op'){M.op=+t.value;persist();draw()}});
/* «Fahrt einblenden»: gespeicherte Fahrten erst beim Öffnen der Auswahl laden */
for(const ev of['focusin','pointerdown'])document.addEventListener(ev,e=>{const t=e.target;if(t&&t.id==='x-route'&&!M.saved&&!M.savedBusy){savedLoad();routeOpts()}},true);
document.addEventListener('change',e=>{const t=e.target;if(!t)return;
  if(t.id==='x-lev'){if(t.value==='auto'){M.auto=true;setT(M.ti)}else setLev(t.value)}
  else if(t.id==='x-model'){M.model=t.value;M.note='';persist();FLW.uvKey='';load()}
  else if(t.id==='x-route')pickRoute(t.value);
  else if(t.id==='x-key'){M.key=t.value;M.fitKey='';M.pt=null;load()}
  else if(t.id==='x-res'){M.res=+t.value;M.fitKey='';if(M.key==='eu')M.key='site';load()}
  else if(t.dataset&&t.dataset.xlay)setLay(t.dataset.xlay,t.checked)});
window.BWX={mvKey,mvOv,mvCtl,draw,frame,setPos,tNow,rideBB,LAYS,LGRP,MODS,HTS,PL,need,needLev,upper,image,ramp,RAMP,M,load,render,overlay,info,setT,setLev,setLay,show,routes,gridOf,windAt,at,F,posAt,levFor,levOf,ftOf,hLab,isaH,isaP,levelsFor,colAt,derive,covers,modelsFor,tipData,tipHtml,modelLabel,mbLevels,savedLoad,savedPick,pickRoute,FLW,flowSync,flowOK,spCol,fkey};
})();
