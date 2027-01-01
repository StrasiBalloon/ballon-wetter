/* Ballon-Wetter – Reiter „Nachrechnen“: echte Fahrten (Gordon Bennett 2026 ab Gladbeck oder eigenes GPX) mit der damaligen
   Modellprognose vergleichen. Drei Fragen:
   1. Drift: Wie gut passte der Modellwind zur tatsächlichen Bewegung des Ballons auf seiner Höhe (je Höhenband)?
   2. Nachgefahren: Wo wäre der Ballon mit dem Modellwind gelandet, wenn er genau die Höhen des Piloten gefahren wäre?
   3. Optimum: Welche Distanz hätte die Rechnung des Tools mit derselben Prognose als beste Fahrt vorgeschlagen?
   Die GPS-Spuren werden bereinigt (Störungen durch Jamming/Spoofing: Sprünge über 150 km/h – Gasballon im Höhenwind kann über 100 km/h fahren, von David am 17.12.2026 so festgelegt, unmögliche Höhenwechsel). */
(function(){
const ib=h=>window.IB?IB(h):'<div class="note">'+h+'</div>';
'use strict';
const B=window.B,FAR=window.FAR,W=window.BW,$=s=>document.querySelector(s);
const{SET,esc,fHM,fDH}=W;
const yieldUI=()=>new Promise(r=>setTimeout(r,10));
const N={src:'gbr',model:'best_match',busy:false,msg:'',err:'',res:null,sel:null,gpx:null};
SET.corr=SET.corr||null;
if(SET.corr&&SET.corr.on){B.CORR.k=SET.corr.k;B.CORR.dd=SET.corr.dd;B.CORR.on=true}
const MODELS=[['best_match','Bestes Modell (wie die Prognose im Tool)'],['icon_eu','ICON-EU (DWD, 7 km)'],['ecmwf_ifs025','ECMWF IFS (25 km)'],['gfs_seamless','GFS (NOAA)']];
const PLH=[1000,975,950,925,900,850,800,700,600,500];
const altColor=z=>'hsl('+Math.round(225-225*B.clamp((z-300)/5200,0,1))+',85%,44%)';
const med=a=>{if(!a.length)return NaN;const s=a.slice().sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
const wrap=d=>((d+540)%360)-180;

/* ---------- Spuren lesen und bereinigen ---------- */
function clean(pts,ref){
  pts=pts.filter(p=>isFinite(p.lat)&&isFinite(p.lon)&&isFinite(p.t)).sort((a,b)=>a.t-b.t);const out=[];
  for(const p of pts){if(p.alt!=null&&(p.alt>7000||p.alt<-100))p.alt=null;
    if(out.length){const q=out[out.length-1],dt=Math.max(60,(p.t-q.t)/1000),v=B.distG(q.lat,q.lon,p.lat,p.lon)/(dt/3600);if(v>150)continue;
      if(p.alt!=null&&q.alt!=null&&Math.abs(p.alt-q.alt)/dt>15)p.alt=null}
    out.push(p)}
  /* Start = letzter Punkt vor der ersten Bewegung > 1 km, Landung = ab hier stillstehend */
  const o=ref||out[0];if(!o)return[];let i0=out.findIndex(p=>B.distG(o.lat,o.lon,p.lat,p.lon)>1);if(i0<0)return[];i0=Math.max(0,i0-1);
  let r=out.slice(i0),k=r.length-1;const e=r[k];while(k>1&&B.distG(r[k].lat,r[k].lon,e.lat,e.lon)<1)k--;const res=r.slice(0,k+2);res.all=out;return res}/* .all: ganze bereinigte Spur mit Start- und Landephase (für die Standardfahrt) */
function parseGPX(txt,name){const pts=[];const re=/<(?:trkpt|rtept|wpt)\b[^>]*?lat="([-\d.]+)"[^>]*?lon="([-\d.]+)"[^>]*>([\s\S]*?)<\/(?:trkpt|rtept|wpt)>/g;let m;
  while((m=re.exec(txt))){const e=/<ele>([-\d.]+)<\/ele>/.exec(m[3]),t=/<time>([^<]+)<\/time>/.exec(m[3]);if(!t)continue;pts.push({lat:+m[1],lon:+m[2],alt:e?+e[1]:null,t:Date.parse(t[1])})}
  /* Variante mit lon vor lat */
  if(!pts.length){const re2=/<(?:trkpt|rtept|wpt)\b[^>]*?lon="([-\d.]+)"[^>]*?lat="([-\d.]+)"[^>]*>([\s\S]*?)<\/(?:trkpt|rtept|wpt)>/g;while((m=re2.exec(txt))){const e=/<ele>([-\d.]+)<\/ele>/.exec(m[3]),t=/<time>([^<]+)<\/time>/.exec(m[3]);if(!t)continue;pts.push({lat:+m[2],lon:+m[1],alt:e?+e[1]:null,t:Date.parse(t[1])})}}
  const p=clean(pts);if(p.length<3)return null;return mkTrack(name.replace(/\.gpx$/i,'').replace(/_Positions$/,''),p)}
/* KML: gx:Track (when + gx:coord) oder Placemarks mit Zeit; IGC: B-Sätze mit Datum aus HFDTE. Ohne Zeit je Punkt kein Nachrechnen. */
function parseKML(txt,name){const pts=[],W=[...txt.matchAll(/<when>([^<]+)<\/when>/g)].map(m=>Date.parse(m[1])),C=[...txt.matchAll(/<gx:coord>([^<]+)<\/gx:coord>/g)].map(m=>m[1].trim().split(/\s+/).map(Number));
  if(W.length&&W.length===C.length)for(let i=0;i<W.length;i++){const c=C[i];if(c.length>=2&&isFinite(c[0])&&isFinite(c[1])&&W[i])pts.push({lat:c[1],lon:c[0],alt:c.length>2&&isFinite(c[2])?c[2]:null,t:W[i]})}
  if(!pts.length)for(const m of txt.matchAll(/<Placemark>([\s\S]*?)<\/Placemark>/g)){const w=/<when>([^<]+)<\/when>/.exec(m[1]),c=/<coordinates>\s*([-\d.]+),([-\d.]+)(?:,([-\d.]+))?/.exec(m[1]);if(w&&c)pts.push({lat:+c[2],lon:+c[1],alt:c[3]!=null?+c[3]:null,t:Date.parse(w[1])})}
  const p=clean(pts.sort((a,b)=>a.t-b.t));if(p.length<3)return null;return mkTrack(name.replace(/\.kml$/i,''),p)}
function parseIGC(txt,name){const d=/HFDTE(?:DATE:)?(\d\d)(\d\d)(\d\d)/.exec(txt);if(!d)return null;const base=Date.UTC(2000+ +d[3],+d[2]-1,+d[1]),pts=[];let last=-1,add=0;
  for(const l of txt.split(/\r?\n/)){const m=/^B(\d\d)(\d\d)(\d\d)(\d\d)(\d{5})([NS])(\d{3})(\d{5})([EW])[AV](\d{5}|-\d{4})(\d{5}|-\d{4})/.exec(l);if(!m)continue;
    let sec=+m[1]*3600+ +m[2]*60+ +m[3];if(last>=0&&sec+add<last)add+=86400;sec+=add;last=sec;
    const la=(+m[4]+ +m[5]/60000)*(m[6]==='S'?-1:1),lo=(+m[7]+ +m[8]/60000)*(m[9]==='W'?-1:1),ga=+m[11],pa=+m[10];pts.push({lat:la,lon:lo,alt:ga||pa||null,t:base+sec*1000})}
  const p=clean(pts);if(p.length<3)return null;return mkTrack(name.replace(/\.igc$/i,''),p)}
function parseTrack(txt,name){return/\.igc$/i.test(name)||/^A\w{3}/.test(txt)?parseIGC(txt,name):/\.kml$/i.test(name)||/<kml[\s>]/i.test(txt)?parseKML(txt,name):parseGPX(txt,name)}
function mkTrack(id,p){const a=p[0],e=p[p.length-1],al=p.filter(q=>q.alt!=null).map(q=>q.alt);
  return{id,pts:p,all:p.all||null,t0:a.t,t1:e.t,dist:B.distG(a.lat,a.lon,e.lat,e.lon),maxAlt:al.length?Math.max(...al):null,avgAlt:al.length?al.reduce((s,x)=>s+x,0)/al.length:null}}
async function loadGBR(){const j=await (await fetch('gbr2026.json')).json();
  return{name:j.event+' ab '+j.site.n,tracks:j.teams.map(t=>mkTrack(t.id,t.p.map(q=>({t:t.t0+q[0]*60000,lat:q[1],lon:q[2],alt:q[3]})))),note:j.quelle}}
const at=(tr,t)=>{const p=tr.pts;if(t<=p[0].t)return p[0];for(let i=1;i<p.length;i++)if(p[i].t>=t){const a=p[i-1],b=p[i],f=(t-a.t)/Math.max(1,b.t-a.t);return{lat:a.lat+(b.lat-a.lat)*f,lon:a.lon+(b.lon-a.lon)*f,t}}return p[p.length-1]};
const altAt=(tr,t)=>{let best=null,bd=1e18;for(const q of tr.pts)if(q.alt!=null){const d=Math.abs(q.t-t);if(d<bd){bd=d;best=q.alt}}return best};

/* ---------- Windfeld der damaligen Prognose (Open-Meteo „Historical Forecast“) ---------- */
const iso=t=>new Date(t).toISOString().slice(0,10);
/* Historische Prognosen gibt es bei Open-Meteo im Kunden-Abo erst ab dem Professional-Plan. Darum zuerst direkt vom Browser über den
   freien Zugang (eigenes Kontingent des Geräts), erst im Notfall über den Zwischenserver bzw. die Connectors. */
const HC=new Map();
async function histGet(url){if(HC.has(url))return HC.get(url);let err=null;
  if(!(window.claude&&window.claude.use)){try{const r=await fetch(url,{cache:'force-cache'});const j=await r.json();if(r.ok&&j&&!j.error){HC.set(url,j);return j}err=j&&j.reason}catch(e){err=String(e&&e.message||e)}}
  try{const j=await W.om(url,30*864e5);HC.set(url,j);return j}catch(e){if(err)throw{code:'om',message:'Historische Prognose nicht verfügbar: '+err};throw e}}
async function histField(tracks,model,gas){
  let a=90,b=-90,c=180,d=-180,t0=1e18,t1=0;for(const tr of tracks){for(const p of tr.pts){a=Math.min(a,p.lat);b=Math.max(b,p.lat);c=Math.min(c,p.lon);d=Math.max(d,p.lon)}t0=Math.min(t0,tr.t0);t1=Math.max(t1,tr.t1)}
  const big=gas||b-a>4||d-c>6,mg=big?3:1,dy=big?1:0.25,dx=big?1.5:0.375;
  const lats=[],lons=[];for(let y=Math.floor(a-mg);y<=Math.ceil(b+mg)+1e-9;y+=dy)lats.push(+y.toFixed(3));for(let x=Math.floor(c-mg*1.5);x<=Math.ceil(d+mg*1.5)+1e-9;x+=dx)lons.push(+x.toFixed(3));
  const tEnd=Math.max(t1,gas?t0+72*36e5:t1)+6*36e5;
  const rows=new Array(lats.length);let k=0,done=0;
  await Promise.all([0,1,2].map(async()=>{while(k<lats.length){const y=k++;const pts=lons.map(x=>[lats[y],x]);
    const u=new URL(B.urlField(pts,model,PLH,1));u.hostname='historical-forecast-api.open-meteo.com';u.searchParams.delete('forecast_days');u.searchParams.set('start_date',iso(t0-36e5));u.searchParams.set('end_date',iso(tEnd));
    const S=B.parseOM(await histGet(u.toString()));if(S.length!==pts.length)throw{code:'parse',message:'Windfeld unvollständig (Zeile '+(y+1)+')'};rows[y]=S;done++;N.msg='Lade damalige Prognose … '+done+'/'+lats.length+' Zeilen';render()}}));
  const F=B.buildField(rows,lats,lons,PLH);F.hist={model,t0,t1:tEnd,lats:lats.length,lons:lons.length,dy,dx};return F}

/* ---------- Alle Modelle aus dem Wetterarchiv (eigene Spuren der letzten 30 Tage) ----------
   Der Server hält die Prognosen der archivierten Modelle (seit 16.12.2026 nur meteoblue, siehe docs/wetterarchiv.md) 30 Tage lang vor (/api/wxarch). Fehlt ein Modell dort (nicht archiviert, Lücke, Gebiet),
   holt der Browser es bei Open-Meteo (Historical Forecast) – meteoblue gibt es nur aus dem Archiv. Strasi = Mischung aus ICON, ECMWF und GFS
   mit den gelernten Gewichten und der gelernten Windkorrektur, wie in der Rechnung des Tools. */
const AMOD=[['icon_d2','ICON-D2'],['icon_eu','ICON-EU'],['ecmwf_ifs025','ECMWF'],['gfs_seamless','GFS'],['mb','meteoblue'],['strasi','Strasi']];
const AWHY={alt:'älter als 30 Tage',lang:'Fahrt zu lang für das Archiv',aus:'nicht im Archiv',gebiet:'ausserhalb des Archivgebiets',gross:'Ausschnitt zu gross',luecke:'Lücke im Archiv'};
async function archCmp(tracks,gas){
  let a=90,b=-90,c=180,d=-180,t0=1e18,t1=0;for(const tr of tracks){for(const p of tr.pts){a=Math.min(a,p.lat);b=Math.max(b,p.lat);c=Math.min(c,p.lon);d=Math.max(d,p.lon)}t0=Math.min(t0,tr.t0);t1=Math.max(t1,tr.t1)}
  if(Date.now()-t0>30*864e5)return null;
  let M={};try{const q=new URLSearchParams({la0:a.toFixed(3),la1:b.toFixed(3),lo0:c.toFixed(3),lo1:d.toFixed(3),t0:String(Math.round(t0)),t1:String(Math.round(t1))});
    const r=await fetch('/api/wxarch?'+q,{credentials:'same-origin'});if(r.ok)M=(await r.json()).models||{}}catch(e){}
  /* meteoblue: zuerst die Momentaufnahme der Fahrt (nur Konten mit meteoblue), dann das Archiv */
  try{const q=new URLSearchParams({la0:a.toFixed(3),la1:b.toFixed(3),lo0:c.toFixed(3),lo1:d.toFixed(3),t0:String(Math.round(t0)),t1:String(Math.round(t1))});const r=await fetch('/api/wxsnap?'+q,{credentials:'same-origin'});if(r.ok){const j=await r.json();if(j&&j.snap&&j.snap.rows)M.mb=j.snap}}catch(e){}
  const flds={},rows=[];
  for(const[id,name]of AMOD){if(id==='strasi')continue;const x=M[id];let src=null,why=x&&x.miss?AWHY[x.miss]||x.miss:'Archiv nicht erreichbar';
    if(x&&x.rows){try{flds[id]=B.buildField(x.rows.map(r=>B.parseOM(r)),x.lats,x.lons,x.pl);src='archiv'}catch(e){why='Archivdaten unbrauchbar'}}
    if(!flds[id]&&id!=='mb'){N.msg='Lade '+name+' bei Open-Meteo (nicht im Archiv) …';render();try{flds[id]=await histField(tracks,id,gas);src='om'}catch(e){why=why+'; Open-Meteo: '+(e.message||e)}}
    rows.push({id,name,src,why:src?'':why})}
  const ic=flds.icon_d2||flds.icon_eu,parts=[];const ST0=window.Strasi,PR=(ST0&&ST0.PRIOR_T&&ST0.PRIOR_T[gas?'gas':'hot'])||(ST0&&ST0.PRIOR)||{};
  for(const[id,F]of[['icon_seamless',ic],['ecmwf_ifs025',flds.ecmwf_ifs025],['gfs_seamless',flds.gfs_seamless]])if(F){const f=+PR[id];parts.push({F,id,share:f>0&&isFinite(f)?f:1})}
  if(parts.length>=2){const sw=parts.reduce((x,q)=>x+q.share,0);parts.forEach(q=>q.share/=sw);flds.strasi={blend:parts,elev:0,lats:parts[0].F.lats,lons:parts[0].F.lons,tv0:Math.min(...parts.map(q=>q.F.tv0)),tv1:Math.max(...parts.map(q=>q.F.tv1))}}
  rows.push({id:'strasi',name:'Strasi',src:flds.strasi?'archiv':null,why:flds.strasi?'':'braucht mindestens zwei Modelle'});
  for(const r of rows){const F=flds[r.id];if(!F)continue;let all=[];for(const tr of tracks)all=all.concat(drift(F,tr));r.st=stats(all);if(r.id==='strasi'&&parts.some(q=>q.F.hist))r.src='om'}
  const ok=rows.filter(r=>r.st&&r.st.n&&isFinite(r.st.ve));ok.sort((x,y)=>x.st.ve-y.st.ve);return{rows,best:ok.length?ok[0].id:null}}
const cmpMods=C=>{if(!C||!C.rows)return null;const o={};for(const r of C.rows)if(r.st&&r.st.n&&isFinite(r.st.ve))o[r.id]=Object.assign({src:r.src},r.st);const ic=o.icon_d2||o.icon_eu;if(ic)o.icon_seamless=ic;return Object.keys(o).length?o:null};

/* ---------- Auswertungen ---------- */
const BANDS=[[0,500],[500,1000],[1000,2000],[2000,3000],[3000,9000]];
function drift(F,tr){const P=tr.pts,seg=[];let i=0;
  while(i<P.length-1){let j=i+1;while(j<P.length&&P[j].t-P[i].t<30*60000)j++;if(j>=P.length)break;const a=P[i],b=P[j],h=(b.t-a.t)/36e5;
    if(h<=1.6&&a.alt!=null&&b.alt!=null&&Math.abs(a.alt-b.alt)<600){const ml=(a.lat+b.lat)/2,ae=(b.lon-a.lon)*Math.cos(ml*B.R)*111.32/h,an=(b.lat-a.lat)*111.32/h,z=(a.alt+b.alt)/2,w=B.windF0(F,ml,(a.lon+b.lon)/2,z,(a.t+b.t)/2),me=w[0]*3.6,mn=w[1]*3.6;
      seg.push({z,t:a.t,as:Math.hypot(ae,an),ms:Math.hypot(me,mn),ah:B.heading(ae,an),mh:B.heading(me,mn),ve:Math.hypot(ae-me,an-mn)})}
    i=j}
  return seg}
function stats(seg){const s=seg.filter(x=>x.ms>=5&&x.as>=3);return{n:seg.length,k:med(s.map(x=>x.as/x.ms)),dd:med(s.map(x=>wrap(x.ah-x.mh))),ve:Math.sqrt(seg.reduce((q,x)=>q+x.ve*x.ve,0)/Math.max(1,seg.length)),mae:med(s.map(x=>Math.abs(wrap(x.ah-x.mh))))}}
function replay(F,tr,corr){const dt=600;let out=false;let lat=tr.pts[0].lat,lon=tr.pts[0].lon,t=tr.t0,z=altAt(tr,t)||500;const path=[{lat,lon,t,alt:z}],err={};
  const W0=(a,b,zz,tt)=>{const w=B.windF0(F,a,b,zz,tt);if(!corr)return w;const sp=Math.hypot(w[0],w[1])*corr.k,th=Math.atan2(w[0],w[1])+corr.dd*B.R;return[sp*Math.sin(th),sp*Math.cos(th)]};
  while(t<tr.t1){const za=altAt(tr,t+dt*500);if(za!=null)z=za;const w=W0(lat,lon,z,t+dt*500),m=B.advance(lat,lon,w[0],w[1],dt/2),w2=W0(m[0],m[1],z,t+dt*500),p=B.advance(lat,lon,w2[0],w2[1],dt);if(B.fieldOutside(F,p[0],p[1])){out=true;break}lat=p[0];lon=p[1];t+=dt*1000;path.push({lat,lon,t,alt:z});
    for(const h of[6,12,24])if(err[h]==null&&t-tr.t0>=h*36e5){const q=at(tr,t);err[h]=B.distG(lat,lon,q.lat,q.lon)}}
  const e=tr.pts[tr.pts.length-1];err.end=B.distG(lat,lon,e.lat,e.lon);const rd=B.distG(tr.pts[0].lat,tr.pts[0].lon,lat,lon);
  return{path,err,dist:rd,end:{lat,lon,t},out}}
const POTC={};
async function optimum(F,tr,gas){
  const s=tr.pts[0];if(gas){const G=Object.assign({},FAR.GAS0,SET.gas||{}),k=Math.round(tr.t0/36e5)+'|'+s.lat.toFixed(1)+'|'+s.lon.toFixed(1);
    if(!POTC[k])POTC[k]=FAR.gasPot(F,s.lat,s.lon,tr.t0,Math.min(F.tv1,tr.t0+72*36e5),G,G.maxFt||16000);await yieldUI();
    return FAR.gasSim(F,s.lat,s.lon,tr.t0,G,{K:60,pot:POTC[k]})}
  const P=SET.far||{},o={maxH:Math.max(2,(tr.t1-tr.t0)/36e5+1),maxAlt:P.maxAlt||4000,clr:P.clr||300,tLand:tr.t1+36e5,sunBuf:null};
  const pot=FAR.hotPot(F,s.lat,s.lon,tr.t0,o.tLand,o);return FAR.longSim(F,s.lat,s.lon,B.elev(s.lat,s.lon)||400,tr.t0,Object.assign({},o,{pot,K:60,climb:SET.th&&SET.th.mRateNo}))}

async function run(){if(N.busy)return;N.busy=true;const JB=W.jobStart(N),ck=()=>W.jobLive(JB);N.err='';N.res=null;N.sel=null;N.msg='Lade Spuren …';(ck(),render());
  try{let set;if(N.src==='gbr')set=await loadGBR();else{if(!N.gpx||!N.gpx.length)throw new Error('Bitte zuerst GPX-Dateien wählen');set={name:'Eigene Spuren',tracks:N.gpx}}
    const tracks=set.tracks.filter(t=>t.pts.length>=3);if(!tracks.length)throw new Error('Keine brauchbare Spur');
    const gas=tracks.some(t=>t.t1-t.t0>12*36e5);
    /* Standardfahrt lernen (stdfahrt.js): nur eigene Heissluft-Spuren, 30–120 min; gespeichert werden nur Kennwerte, nie die Spur oder der Ort */
    N.std=null;if(N.src!=='gbr'&&!gas&&window.BWSTD)try{N.std=window.BWSTD.learn(tracks.map(t=>({pts:t.all||t.pts})),(a,b)=>B.elev(a,b))}catch(e){N.std=null}
    if(W.newAct)W.newAct('nach');N.msg='Lade damalige Prognose ('+MODELS.find(m=>m[0]===N.model)[1]+') …';(ck(),render());
    const F=await histField(tracks,N.model,gas);
    const out=[];let all=[];
    for(const tr of tracks){N.msg='Rechne '+tr.id+' nach …';(ck(),render());(await yieldUI(),ck());
      const seg=drift(F,tr),st=stats(seg),rp=replay(F,tr);all=all.concat(seg);out.push({tr,seg,st,rp,opt:null})}
    out.sort((a,b)=>b.tr.dist-a.tr.dist);
    const bands=BANDS.map(b=>Object.assign({b},stats(all.filter(x=>x.z>=b[0]&&x.z<b[1])))),tot=stats(all);
    ck();N.res={set,F,out,bands,tot,gas};N.sel=0;
    /* Korrektur gegenprüfen: Nachfahren mit Korrektur */
    if(isFinite(tot.k)&&isFinite(tot.dd)){const c={k:tot.k,dd:tot.dd};for(const r of out)r.rpc=replay(F,r.tr,c)}
    (ck(),render());
    /* eigene Spuren: Vergleichswerte automatisch auf dem Server ablegen (Grundlage für das Strasi-Lernmodell) */
    if(N.src!=='gbr'){N.msg='Vergleiche alle Modelle (Wetterarchiv) …';(ck(),render());try{N.res.cmp=await archCmp(tracks,gas)}catch(e){N.res.cmp=null}N.res.mods=cmpMods(N.res.cmp);N.msg='';(ck(),render())}
    if(N.src!=='gbr'&&window.BWTRIP&&window.BWTRIP.nachSave)window.BWTRIP.nachSave(N.res,N.model);
    for(const r of out){N.msg='Optimum der Rechnung für '+r.tr.id+' …';(ck(),render());(await yieldUI(),ck());try{r.opt=await optimum(F,r.tr,gas)}catch(e){r.opt={ok:false,why:String(e.message||e)}}}
    N.msg='';
  }catch(e){if(JB.c){if(W.jobOf(N)===JB){N.msg='';render()}return}N.err=W.errText?W.errText(e):String(e&&e.message||e);N.msg=''}
  if(JB.c)return;N.busy=false;render()}

/* ---------- Darstellung ---------- */
function cmpHtml(C){if(!C||!C.rows)return'';const pc=k=>k==null||!isFinite(k)?'–':(k>=1?'+':'')+Math.round((k-1)*100)+' %',dg=d=>d==null||!isFinite(d)?'–':(d>=0?'+':'')+Math.round(d)+'°',src=r=>r.src==='archiv'?'Archiv':r.src==='om'?'Open-Meteo':'–';
  return'<h3 style="margin:14px 0 6px">Alle Modelle im Vergleich</h3><div class="tw"><table id="n-cmp"><tr><th>Modell</th><th>Daten</th><th>Abschnitte</th><th>Wind real gegenüber Modell</th><th>Richtung</th><th>Vektorfehler (RMS)</th></tr>'+
    C.rows.map(r=>'<tr'+(r.id===C.best?' style="font-weight:600"':'')+'><td>'+esc(r.name)+(r.id===C.best?' ★':'')+'</td><td>'+src(r)+'</td>'+(r.st?'<td>'+r.st.n+'</td><td>'+pc(r.st.k)+'</td><td>'+dg(r.st.dd)+'</td><td>'+(isFinite(r.st.ve)?Math.round(r.st.ve)+' km/h':'–')+'</td>':'<td colspan="4" class="note">'+esc(r.why||'keine Daten')+'</td>')+'</tr>').join('')+
    '</table></div>'+ib('Jede Zeile: deine echte Spur gegen die Prognose dieses Modells, die vor dem Start vorlag (Wetterarchiv der letzten 30 Tage). ★ = kleinster Windfehler. Strasi = Mischung aus ICON, ECMWF und GFS mit den gelernten Gewichten.')+ib('Zeilen mit «Open-Meteo»: Die Historical Forecast von Open-Meteo setzt die ersten Stunden jedes Modelllaufs aneinander. Das ist der Laufanfang und nicht die Prognose, die vor dem Start vorlag. Nur meteoblue kommt aus dem eigenen Archiv und ist die Prognose vor dem Start.')+''}
const f0=x=>x==null||x!==x?'–':Math.round(x),pc=k=>k!==k?'–':(k>=1?'+':'−')+Math.abs(Math.round((k-1)*100))+' %',dg=d=>d!==d?'–':(d>=0?'+':'−')+Math.abs(Math.round(d))+'°';
function profile(r){const tr=r.tr,p=tr.pts.filter(q=>q.alt!=null);if(p.length<2)return'';const Wd=900,Hh=200,L=48,t0=tr.t0,T=(tr.t1-t0)/36e5,mx=Math.max(1000,Math.ceil((tr.maxAlt||1000)/500)*500+300);
  const X=t=>L+(t-t0)/36e5/T*(Wd-L-10),Y=z=>Hh-22-B.clamp(z,0,mx)/mx*(Hh-30);let s='<svg viewBox="0 0 '+Wd+' '+Hh+'" class="chart">';
  for(let z=0;z<=mx;z+=mx>3000?1000:500)s+='<line x1="'+L+'" x2="'+(Wd-10)+'" y1="'+Y(z)+'" y2="'+Y(z)+'" stroke="rgba(127,142,163,.3)"/><text x="4" y="'+(Y(z)+4)+'" font-size="10" fill="var(--mut)">'+z+' m</text>';
  const hs=T>30?6:T>12?3:1;for(let h=0;h<=T;h+=hs)s+='<text x="'+X(t0+h*36e5)+'" y="'+(Hh-6)+'" font-size="10" text-anchor="middle" fill="var(--mut)">'+fDH(t0+h*36e5)+'</text>';
  for(let i=1;i<p.length;i++)s+='<line x1="'+X(p[i-1].t).toFixed(1)+'" y1="'+Y(p[i-1].alt).toFixed(1)+'" x2="'+X(p[i].t).toFixed(1)+'" y2="'+Y(p[i].alt).toFixed(1)+'" stroke="'+altColor(p[i].alt)+'" stroke-width="2.6"/>';
  return s+'</svg><div class="note">Gefahrene Höhe (GPS, m ü. M.) von '+esc(tr.id)+'.</div>'}
function showMap(){const R=N.res;if(!R||!W.mapN)return;const p0=R.out[N.sel]&&R.out[N.sel].tr.pts[0];return B.zrun(p0?B.zoneAt(p0):null,()=>showMap0(R))}
function showMap0(R){const r=R.out[N.sel];if(!r)return;const tr=r.tr,s=tr.pts[0],e=tr.pts[tr.pts.length-1];
  const lines=[{pts:tr.pts.map(q=>Object.assign({},q,{alt:q.alt||500})),colorFn:q=>altColor(q.alt),width:3.4,label:tr.id+' '+Math.round(tr.dist)+' km'},
    {pts:r.rp.path,color:'#c0392b',width:2.2,dash:[7,5],label:'Modell mit Pilotenhöhen'}];
  if(r.opt&&r.opt.ok&&r.opt.path)lines.push({pts:r.opt.path,color:'#18864b',width:2.4,dash:[2,4],label:'Optimum Rechnung '+Math.round(r.opt.dist)+' km'});
  const others=R.out.filter((x,i)=>i!==N.sel).map(x=>({pts:x.tr.pts,color:'rgba(90,110,130,.45)',width:1.2}));
  W.mapN.setOverlay({lines:others.concat(lines),marks:[{lat:s.lat,lon:s.lon,label:'Start '+fDH(tr.t0),color:'#18864b'},{lat:e.lat,lon:e.lon,label:'Landung '+fDH(tr.t1),color:'#c0392b',kind:'land'}]},window.boundsOf(tr.pts.concat(r.rp.path),0.5,0.3),'n'+tr.id+N.model)}
if(window.BWSTD)window.BWSTD.onChange(()=>{try{render()}catch(e){}});
/* Uhrzeiten in der Ortszeit am Start der gewählten Spur (bzw. UTC, Profil) */
function render(){const R=N.res,r=R&&R.out&&R.out[N.sel||0],p=r&&r.tr&&r.tr.pts&&r.tr.pts[0];return B.zrun(p?B.zoneAt(p):null,render0)}
function render0(){const el=$('#n-main');if(!el)return;
  let h='<div class="card"><h2><span class="stn">1</span>Fahrten wählen</h2><div class="grid2"><label>Spuren<select data-n="src"><option value="gbr"'+(N.src==='gbr'?' selected':'')+'>Gordon Bennett 2026 ab Gladbeck (23 Teams)</option><option value="gpx"'+(N.src==='gpx'?' selected':'')+'>Eigene GPX-Dateien</option></select></label>'+
    '<label>Modell der damaligen Prognose<select data-n="model">'+MODELS.map(m=>'<option value="'+m[0]+'"'+(N.model===m[0]?' selected':'')+'>'+esc(m[1])+'</option>').join('')+'</select></label></div>'+
    (N.src==='gpx'?'<div class="row" style="margin-top:8px"><input type="file" id="n-file" accept=".gpx,.kml,.igc,application/gpx+xml,application/vnd.google-earth.kml+xml" multiple> <span class="note">'+(N.gpx?N.gpx.length+' Spur(en) gelesen: '+N.gpx.map(t=>esc(t.id)+' '+Math.round(t.dist)+' km').join(', '):'GPX, KML, IGC oder die Aufzeichnung des Cockpits (GPX) – Heissluft oder Gas, mit Zeit und Höhe je Punkt')+'</span></div><p class="note">Dein Track hilft dem Strasi-Modell: gespeichert werden nur anonyme Vergleichswerte (echter gegen vorhergesagten Wind je Höhe), nicht die Spur. Höchstens 5 Dateien zu je 5 MB.</p>':'')+
    '<div class="row" style="margin-top:10px"><button class="pri" data-nrun="1"'+(N.busy?' disabled':'')+'>Nachrechnen</button>'+(N.busy?W.stopBtn('n-stop').replace('id=','data-nstop="1" id='):'')+'<span class="note">'+esc(N.msg||'')+'</span></div>'+(N.err?'<div class="box l2">'+esc(N.err)+'</div>':'')+
    '<div class="note">GPS-Störungen werden gefiltert.</div></div>';
  if(N.std&&window.BWSTD){const L=N.std,SD=window.BWSTD,ig=L.res.filter(x=>!x.ok);h+='<div class="card" id="n-std"><h3>Meine Standardfahrt</h3><div class="note">'+(L.added?L.added+' Fahrt'+(L.added>1?'en':'')+' für die Standardfahrt gelernt (nur Kennwerte).':SET.stdLearnOff===true?'Lernen ist ausgeschaltet (Profil).':'Nicht gelernt.')+(ig.length?' Nicht gezählt: '+ig.map(x=>esc(x.why)).join(', ')+'.':'')+' <a href="profil.html#stdfahrt">Profil</a></div>'+(SET.stdMode==='learn'&&SD.sugOpen()?SD.suggestHtml():'')+'</div>'}
  const R=N.res;
  if(R){const T=R.tot,cor=SET.corr&&SET.corr.on;
    h+='<div class="card"><h2><span class="stn">2</span>Wie gut war die Prognose? · '+esc(R.set.name)+'</h2><div class="tw"><table><tr><th>Höhe</th><th>Abschnitte (30 min)</th><th>Wind real gegenüber Modell</th><th>Richtung real gegenüber Modell</th><th>typische Richtungsabweichung</th><th>Vektorfehler (RMS)</th></tr>'+
      R.bands.filter(b=>b.n).map(b=>'<tr><td>'+b.b[0]+'–'+(b.b[1]>8000?'…':b.b[1])+' m</td><td>'+b.n+'</td><td>'+pc(b.k)+'</td><td>'+dg(b.dd)+'</td><td>'+(b.mae===b.mae?Math.round(b.mae)+'°':'–')+'</td><td>'+f0(b.ve)+' km/h</td></tr>').join('')+
      '<tr><td><b>alle</b></td><td><b>'+T.n+'</b></td><td><b>'+pc(T.k)+'</b></td><td><b>'+dg(T.dd)+'</b></td><td><b>'+(T.mae===T.mae?Math.round(T.mae)+'°':'–')+'</b></td><td><b>'+f0(T.ve)+' km/h</b></td></tr></table></div>'+
      ''+ib('„+10 %“ = Ballon schneller als Modell, „+8°“ = weiter rechts.')+''+cmpHtml(R.cmp)+
      (isFinite(T.k)&&isFinite(T.dd)?'<div class="box '+(cor?'l0':'l1')+'" style="margin-top:8px"><b>Korrektur aus dieser Nachrechnung:</b> Wind ×'+T.k.toFixed(2)+', Richtung '+dg(T.dd)+'. Mit Korrektur landen die nachgefahrenen Spuren im Median '+f0(med(R.out.filter(r=>r.rpc).map(r=>r.rpc.err.end)))+' km statt '+f0(med(R.out.map(r=>r.rp.err.end)))+' km neben der echten Landung. '+
        (cor?'<b>Aktiv</b> für alle Rechnungen (seit '+esc(SET.corr.src||'')+'). <button data-ncorr="off">ausschalten</button>':'<button data-ncorr="on">für alle Rechnungen übernehmen</button>')+
        '<div class="note">Erst übernehmen, wenn mehrere Fahrten in dieselbe Richtung zeigen.</div></div>':'')+'<div class="note" id="nach-saved"></div></div>';
    h+='<div class="card"><h2><span class="stn">3</span>Fahrten: echt, nachgefahren und Optimum der Rechnung</h2><div class="tw"><table><tr><th>Rang</th><th>Team</th><th>Start</th><th>Dauer</th><th>Distanz (WGS84)</th><th>Ø / max. Höhe</th><th>Drift Modell (Stärke / Richtung)</th><th>nachgefahren: Abweichung nach 6 h / 12 h / Landung</th><th>Optimum der Rechnung</th></tr>'+
      R.out.map((r,i)=>{const tr=r.tr,o=r.opt;return'<tr class="clk'+(i===N.sel?' sel':'')+'" data-ni="'+i+'" tabindex="0" role="button"><td>'+(i+1)+'</td><td><b>'+esc(tr.id)+'</b></td><td>'+fDH(tr.t0)+'</td><td>'+((tr.t1-tr.t0)/36e5).toFixed(1)+' h</td><td><b>'+Math.round(tr.dist)+' km</b></td><td>'+f0(tr.avgAlt)+' / '+f0(tr.maxAlt)+' m</td><td>'+pc(r.st.k)+' / '+dg(r.st.dd)+'</td><td>'+f0(r.rp.err[6])+' / '+f0(r.rp.err[12])+' / '+f0(r.rp.err.end)+' km'+(r.rp.out?' <span class="note">(Feldrand)</span>':'')+'</td><td>'+(o?o.ok?Math.round(o.dist)+' km'+(o.dist>tr.dist?' <span class="note">(+'+Math.round(o.dist-tr.dist)+')</span>':''):'<span class="note">'+esc(o.why||'–')+'</span>':'<span class="note">…</span>')+'</td></tr>'}).join('')+'</table></div>'+
      ''+ib('Nachgefahren = Modellwind entlang der Höhen, die der Pilot wirklich gefahren ist – zeigt, wie gut die Prognose seine Fahrt vorhergesagt hätte. Optimum = beste Fahrt, die das Tool mit derselben Prognose und deinen Gasballon-Einstellungen gerechnet hätte (Start zur selben Zeit am selben Ort). Liegt das Optimum deutlich unter dem Sieger, unterschätzt das Tool; liegt es weit darüber, ist es zu optimistisch.')+'</div>';
    const r=R.out[N.sel];
    if(r)h+='<div class="card"><h2><span class="stn">4</span>'+esc(r.tr.id)+' auf der Karte</h2><div class="note">Farbig = echt, rot = Modell, grün = Optimum.</div>'+profile(r)+'<div id="n-lay"></div></div>';
  }
  el.innerHTML=h;if(R)setTimeout(showMap,0);if(R)layNach()}
/* Schichten-Baustein (layers.js): Modellwind je Höhe am Startpunkt der gewählten Spur zum Zeitpunkt ihrer grössten Höhe, mit der damals gefahrenen Höhe markiert – aus dem Windfeld, das die Nachrechnung ohnehin geladen hat */
function layNach(){const h=$('#n-lay'),R=N.res;if(!h||!window.BWLAY||!R)return;
  window.BWLAY.mount(h,'nach',()=>{const r=R.out[N.sel];if(!r||!R.F)return{miss:'Daten fehlen: keine Spur gewählt.'};const tr=r.tr,P=tr.pts.filter(q=>q.alt!=null);if(!P.length)return{miss:'Daten fehlen: Spur ohne Höhen.'};
    const m=P.reduce((b,q)=>q.alt>b.alt?q:b,P[0]),F=R.F;if(B.fieldOutside&&B.fieldOutside(F,m.lat,m.lon))return{miss:'Daten fehlen: ausserhalb des Windfelds.'};
    const g=B.elev(m.lat,m.lon,false);if(g==null)return{miss:'Daten fehlen: Gelände unbekannt.'};
    const zMin=Math.ceil((g+10)/50)*50,zMax=Math.floor(Math.min(5500,Math.max(m.alt+1000,zMin+2000))/50)*50;if(!(zMax>zMin+250))return{miss:'Daten fehlen: zu wenige Höhenstufen.'};
    return{id:'nach',lat:m.lat,lon:m.lon,elev:g,t0:m.t,dur:60,wind:(a,b,z,t)=>B.windF0(F,a,b,z,t),F,model:{n:MODELS.find(x=>x[0]===N.model)[1]},zMin,zMax,z:B.clamp(m.alt,zMin,zMax),plan:{z:m.alt,label:'Fahrthöhe'},th:{go:+SET.th.mHiGo||30,no:+SET.th.mHiNo||45},fHM}})}
document.addEventListener('change',async e=>{const t=e.target;if(!t)return;
  if(t.dataset&&t.dataset.n){N[t.dataset.n]=t.value;N.res=null;render();return}
  if(t.id==='n-file'&&t.files){const out=[];for(const f of [...t.files].slice(0,5)){if(f.size>5*1024*1024)continue;try{const tr=parseTrack(await f.text(),f.name);if(tr&&!out.some(o=>o.t0===tr.t0&&o.t1===tr.t1))out.push(tr)}catch(_){}}N.gpx=out;render()}});
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;
  if(t.closest('[data-nrun]')){run();return}
  if(t.closest('[data-nstop]')){W.jobCancel(N,'nach');render();return}
  const c=t.closest('[data-ncorr]');if(c){const R=N.res;if(c.dataset.ncorr==='on'&&R){SET.corr={on:true,k:+R.tot.k.toFixed(3),dd:+R.tot.dd.toFixed(1),src:R.set.name+', '+MODELS.find(m=>m[0]===N.model)[1]};B.CORR.k=SET.corr.k;B.CORR.dd=SET.corr.dd;B.CORR.on=true}else{SET.corr=null;B.CORR.on=false;B.CORR.k=1;B.CORR.dd=0}W.saveSet();render();return}
  const r=t.closest('[data-ni]');if(r&&N.res){N.sel=+r.dataset.ni;render()}});
/* Kein Reiter in der Leiste mehr (David 1.1.2027: «den Nachrechnen Reiter setzen wir zum User»): «Nachrechnen» steht im Benutzer-Menü und bei den gefahrenen Fahrten
   in «Favoriten». Der Knopf bleibt unsichtbar im Dokument, damit #nach, die Tour und die Verweise weiter denselben Weg nehmen.
   Nur im privaten Claude-Artefakt (kein Konto, also kein Menü) steht er noch in der Leiste. */
function showTab(){const b=document.querySelector('[data-tab="nach"]');if(b)b.hidden=!(window.claude&&window.claude.use)}
function boot(){showTab();if(!$('#n-map'))return;W.mapN=new window.VMap($('#n-map'),{eu:true});W.mapN.fit({minLat:48,maxLat:62,minLon:2,maxLon:36});render()}
window.BWN={lay:layNach,parseKML,parseIGC,parseTrack,N,run,render,boot,parseGPX,clean,drift,stats,replay,histField,loadGBR,archCmp,cmpHtml,cmpMods};
if(document.readyState!=='loading')setTimeout(boot,0);else document.addEventListener('DOMContentLoaded',boot);
})();
