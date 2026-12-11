/* Balloon Manager – Reiter «Live-Cockpit»: die gerade laufende Fahrt aus «Fahrt verfolgen» gegen ihre Planung.
   Nur für die Konten mit Zugang zum Live-Tracking (/api/me → track); für alle anderen bleibt der Reiter verborgen.
   Planung: die gespeicherte Fahrt des SENDENDEN (trip:<email>:<id>, beim Anlegen zugeordnet; Server: /api/track?ride=&plan=1) – «gespeichert vom …».
   Fehlt sie (nicht gespeichert oder nicht zugeordnet), wird die Fahrt ab dem ersten Punkt der Spur
   mit der Rechnung der App neu gerechnet (wie «Neu planen in der Luft») – «jetzt neu gerechnet». Details (Steuerplan, Strasi-Modell,
   Modellvergleich, Wetter) zeigt das bekannte Fahrtdetail. Soll/Ist, Landeort-Prognosen und Wind gemessen gegen Modell nutzen cockpit.js (BWC). */
(function(){
'use strict';
const root=typeof window!=='undefined'?window:globalThis;
if(typeof document==='undefined')return;
const $=s=>document.querySelector(s),W=()=>root.BW||{},B=()=>root.B,C=()=>root.BWC;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=(v,n)=>v==null||!isFinite(v)?'–':(+v).toLocaleString('de-CH',{minimumFractionDigits:n||0,maximumFractionDigits:n||0});
const p2=n=>String(n).padStart(2,'0'),clk=t=>{const d=new Date(t);return p2(d.getHours())+':'+p2(d.getMinutes())};
const fDT=t=>new Date(t).toLocaleString('de-CH',{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const km=(a,b)=>B().dist(a.lat,a.lon,b.lat,b.lon);
const PL=[1000,950,925,900,850,800,700,600,500];
const ST={rides:null,id:null,ride:null,pts:[],since:0,src:null,trips:null,calc:null,calcErr:'',busy:false,F:null,Fc:null,Ft:0,Fbusy:false,Ferr:'',poll:null,map:null,fit:false,detKey:'',MF:null,M:null,Mw:null,Mbusy:false,Merr:'',learnMsg:'',learnTried:null,learnBusy:false};
const me=()=>root.BWK&&root.BWK.me&&root.BWK.me();
const ok=()=>{const m=me();return!!(m&&m.track)};
const get=async u=>{const r=await fetch(u,{cache:'no-store'});return r.json()};

/* ---------- Planung bestimmen ---------- */
/* gespeicherte Fahrt → {kind:'saved', at, title, path, vers:[{at,sum,path}], sum, trip} */
function fromTrip(t){const P=root.BWP;const vs=(t.vers&&t.vers.length?t.vers:[{at:t.created,sum:t.sum,path:t.path,by:'save'}]),v1=vs[vs.length-1];
  let path=[];try{path=P.dec(v1.path||t.path)}catch(e){}
  return{kind:'saved',at:t.created,last:t.last||null,title:t.title,path,sum:t.sum,vers:vs.map(v=>{let p=null;try{p=v.path?P.dec(v.path):null}catch(e){}return{at:v.at,by:v.by,sum:v.sum||{},path:p}}),trip:t}}
/* neu rechnen ab dem ersten Punkt der Spur: Startplatz = erster Punkt, Zeit = erster Punkt, Fahrtart der Live-Fahrt (Gas: Gasballon-Rechnung, sonst Heissluft-Weitfahrt) */
async function recalc(rd,p0){const F0=root.BWF,FAR=root.FAR,Bc=B(),S=W().SET||{};if(!F0||!FAR||!Bc)throw new Error('Rechnung im Programm nicht verfügbar');
  const t0=p0.t,lat=p0.la,lon=p0.lo,alt=p0.a!=null?p0.a:1000;let r;
  if(rd.kind==='gas'){const h=24,F=await F0.grid(F0.GGRID,F0.GPL,false,null,undefined,undefined,'Live-Cockpit');const G=Object.assign({},FAR.GAS0,S.gas,{maxH:h,ballastKg:rd.rb!=null?rd.rb:((S.gas&&S.gas.ballastKg)||FAR.GAS0.ballastKg)});
    const pot=FAR.gasPot(F,lat,lon,t0,Math.min(F.tv1,t0+h*36e5),G,G.maxFt||16000);r=FAR.gasSim(F,lat,lon,t0,G,{K:60,pot,startFt:Math.round(alt/0.3048)});if(r)r.kind='gas'}
  else{const la=Math.round(lat*2)/2,lo=Math.round(lon*2)/2,G={lats:[-1.5,-1,-0.5,0,0.5,1,1.5].map(d=>la+d),lons:[-2,-1.5,-1,-0.5,0,0.5,1,1.5,2].map(d=>lo+d)};
    const F=await F0.grid(G,F0.WPL||PL,true,null,undefined,undefined,'Live-Cockpit');const o={maxH:6,maxAlt:(S.far&&S.far.maxAlt)||4000,clr:(S.far&&S.far.clr)||300,tLand:Math.min(t0+6*36e5,Bc.sunTimes(t0,lat,lon).set),sunBuf:null};
    if(!(o.tLand>t0+15*60000))o.tLand=t0+3*36e5;
    const pot=FAR.hotPot(F,lat,lon,t0,o.tLand,o);r=FAR.longSim(F,lat,lon,alt,t0,Object.assign({},o,{pot,K:60}));if(r)r.kind='hot'}
  if(!r||!r.ok)throw new Error((r&&r.why)||'keine Fahrt gefunden');
  r.site={n:'Start '+clk(t0),lat,lon};r.t0=r.t0||t0;return r}
const endOf=r=>{const E=r&&(r.end||r.land||(r.path&&r.path[r.path.length-1]));return E?{lat:+E.lat,lon:+E.lon,t:E.t}:null};
function fromCalc(r){const e=endOf(r);return{kind:'calc',at:Date.now(),title:'Neu gerechnet ab '+r.site.n,path:r.path||[],sum:{ok:true,lv:r.lv||0,end:e,dist:Math.round(r.dflown||r.dist||0),dur:Math.round((r.dur||0)/60000),maxAlt:Math.round(r.maxAlt||(r.maxFt?r.maxFt*0.3048:0)),warns:(r.warns||[]).slice(0,8)},vers:[],r}}
async function source(){const rd=ST.ride;if(!rd)return null;
  /* Planung des SENDENDEN (Eigentümer der Live-Fahrt): der Server gibt nur die beim Anlegen zugeordnete gespeicherte Fahrt heraus */
  if(rd.trip){if(ST.planTrip===undefined){try{const j=await get('/api/track?ride='+rd.id+'&plan=1');ST.planTrip=j.trip||null}catch(e){ST.planTrip=null}}if(ST.planTrip)return fromTrip(ST.planTrip)}
  return ST.calc?fromCalc(ST.calc):null}
async function runCalc(){const rd=ST.ride,p0=ST.pts[0];if(!rd||!p0||ST.busy)return;ST.busy=true;ST.calcErr='';draw();
  try{ST.calc=await recalc(rd,p0)}catch(e){ST.calcErr=W().errText?W().errText(e):String(e&&e.message||e)}finally{ST.busy=false;ST.src=await source();ST.detKey='';draw()}}

/* ---------- Wind gemessen gegen Modell (BWC aus cockpit.js) ---------- */
function windRows(){const c=C(),Bc=B();if(!c||ST.pts.length<20)return null;const fx=ST.pts.filter(p=>p.a!=null).map(p=>({lat:p.la,lon:p.lo,t:p.t,alt:p.a,acc:p.acc}));const bands={};
  for(const s of c.windSamples(fx))c.bandAdd(bands,s);const l=ST.pts[ST.pts.length-1],now=l.t,F=ST.F;
  const fn=F&&Bc&&!Bc.fieldOutside(F,l.la,l.lo)?(z=>Bc.windF0(F,l.la,l.lo,z,now)):null;return c.compare(bands,fn,now)}
async function loadField(){const l=ST.pts[ST.pts.length-1],F0=root.BWF;if(!l||!F0||!F0.grid||ST.Fbusy)return;if(ST.Ferr&&Date.now()-ST.Ft<120000)return;
  if(ST.F&&ST.Fc&&Date.now()-ST.Ft<3*36e5&&Math.abs(l.la-ST.Fc.lat)<0.25&&Math.abs(l.lo-ST.Fc.lon)<0.375)return;
  ST.Fbusy=true;const la=Math.round(l.la*4)/4,lo=Math.round(l.lo*4)/4;
  try{ST.F=await F0.grid({lats:[la-0.5,la,la+0.5],lons:[lo-0.75,lo,lo+0.75]},PL,true,null,2,undefined,'Live-Cockpit');ST.Fc={lat:la,lon:lo};ST.Ferr=''}catch(e){ST.Ferr=String(e&&e.message||e)}
  finally{ST.Ft=Date.now();ST.Fbusy=false;draw()}}

/* ---------- Modelle gegen Ist und Lernen ----------
   ICON, ECMWF, GFS (wie der Modellvergleich im Fahrtdetail) und das Strasi-Mischfeld:
   1. Steuerplan der Planung ab Start in jedem Modell nachgefahren → Bahn und Landeort gegen die Ist-Spur.
   2. Während der Fahrt: IST-Wind je 100-m-Band aus der Drift (BWC) gegen jedes Modell → Abweichung (Richtung, Stärke) je Modell.
   3. Restfahrt: ab der aktuellen Position mit dem restlichen Steuerplan, je Modell mit seiner Live-Korrektur (B.CORR) → korrigierter Landeort.
   4. Nach der Landung einmal je Fahrt: Lerneintrag (Format «Nachrechnen» + Kennzahlen je Modell) → Strasi lernt Korrektur und Modellgewichte. */
const MCOL={icon_seamless:'#e67e22',ecmwf_ifs025:'#8e44ad',gfs_seamless:'#2e8b57',strasi:'#c2185b'},MNAME={icon_seamless:'ICON',ecmwf_ifs025:'ECMWF',gfs_seamless:'GFS',strasi:'Strasi'};
const BANDS=[[0,500],[500,1000],[1000,2000],[2000,3000],[3000,9000]];
const med=a=>{if(!a.length)return null;const q=a.slice().sort((x,y)=>x-y),m=q.length>>1;return q.length%2?q[m]:(q[m-1]+q[m])/2};
/* Kennzahlen wie tools/learn.js: k = Median Ist/Modell-Stärke, dd = Median Richtungsdifferenz, mae = Median |dd|, ve = gewichteter mittlerer Vektorfehler km/h */
function mstat(rows){const s=rows.filter(r=>r.ms>=1.5&&r.as>=1.5);let ew=0,e=0;for(const r of rows){ew+=r.w;e+=r.w*r.ve}
  return{n:rows.length,k:s.length?Math.round(med(s.map(r=>r.as/r.ms))*1000)/1000:null,dd:s.length?Math.round(med(s.map(r=>r.dd))*10)/10:null,mae:s.length?Math.round(med(s.map(r=>Math.abs(r.dd)))*10)/10:null,ve:ew?Math.round(e/ew*10)/10:null}}
/* Live-Spur → Vergleich je Modell. fns: {id:(z,t,lat,lon)→[u,v] m/s oder null}. Messungen mit Güte < 0.3 (u. a. Steigen/Sinken über 2.5 m/s,
   ungenaues GPS, Beschleunigen) fallen weg, die übrigen zählen nach ihrer Güte – wie im Cockpit. ref: Modell für die Abschnitte (Nachrechnen-Format). */
function learnFrom(pts,fns,ref){const c=C();const fx=pts.filter(p=>p.a!=null).map(p=>({lat:p.la,lon:p.lo,t:p.t,alt:p.a,acc:p.acc}));if(fx.length<10)return null;
  const S=c.windSamples(fx).filter(s=>s.z!=null&&s.w>=0.3),per={},seg=[],at=t=>{let b=fx[0];for(const p of fx){if(p.t>t)break;b=p}return b};
  for(const s of S){const p=at(s.t),as=Math.hypot(s.u,s.v),ah=c.hdg(s.u,s.v);
    for(const id of Object.keys(fns)){let w=null;try{w=fns[id](s.z,s.t,p.lat,p.lon)}catch(e){}if(!w||!isFinite(w[0])||!isFinite(w[1]))continue;const ms=Math.hypot(w[0],w[1]),mh=c.hdg(w[0],w[1]);
      (per[id]=per[id]||[]).push({z:s.z,t:s.t,as,ms,dd:c.angN(ah-mh),ve:Math.hypot(s.u-w[0],s.v-w[1])*3.6,w:s.w});
      if(id===ref)seg.push([Math.round(s.z),s.t,Math.round(as*36)/10,Math.round(ms*36)/10,Math.round(ah),Math.round(mh)])}}
  const mods={};for(const id of Object.keys(per))mods[id]=mstat(per[id]);const R=per[ref]||[];
  return{model:ref,seg,mods,tot:mstat(R),bands:BANDS.map(b=>Object.assign({b},mstat(R.filter(r=>r.z>=b[0]&&r.z<b[1])))),n:S.length}}
const fnOf=F=>(z,t,lat,lon)=>{const Bc=B();if(!F||t<F.tv0-36e5||t>F.tv1+36e5||Bc.fieldOutside(F,lat,lon))return null;return Bc.windF0(F,lat,lon,z,t)};
/* Felder laden: wie robust0 im Fahrtdetail (gleiche Gitter, Modelle), Strasi-Gewichte von den Messstationen am Startort */
async function loadModels(){const F0=root.BWF,Bc=B(),rd=ST.ride,src=ST.src;if(!F0||!F0.grid||!rd||ST.Mbusy||ST.MF)return;const p0=ST.pts[0]||(src&&src.path&&src.path[0]&&{la:src.path[0].lat,lo:src.path[0].lon});if(!p0)return;
  ST.Mbusy=true;ST.Merr='';const gas=rd.kind==='gas',G=gas?F0.GGRID:F0.WGRID,pl=gas?F0.GPL:F0.WPL,MF={};
  try{for(const[m]of(F0.rmod?F0.rmod():[['icon_seamless'],['ecmwf_ifs025'],['gfs_seamless']])){try{MF[m]=await F0.grid(G,pl,!gas,null,8,m,'Live-Cockpit Modelle')}catch(e){ST.Merr=String(e&&e.message||e)}}
    let FB=null;try{const ss=W().strasiSite;const X=ss?await ss({lat:p0.la,lon:p0.lo,elev:Math.round(Bc.elev(p0.la,p0.lo,false)||500)}):null;FB=F0.strasiBlend?F0.strasiBlend(X||{mods:[{id:'icon_eu',share:1},{id:'ecmwf_ifs025',share:1},{id:'gfs_seamless',share:1}]},MF,{lat:p0.la,lon:p0.lo,elev:500}):null;if(FB)ST.Mw=FB.blend.map(q=>({id:q.id,share:q.share,prior:q.prior||null}))}catch(e){}
    if(FB)MF.strasi=FB;ST.MF=Object.keys(MF).length?MF:null}
  finally{ST.Mbusy=false;models();learn();draw()}}
/* Bahnen und Landeorte je Modell (ab Start mit dem Steuerplan) und die Restfahrt mit Live-Korrektur */
function models(){const MF=ST.MF,src=ST.src,Bc=B(),c=C(),F0=root.BWF;ST.M=null;if(!MF||!src||!src.path||src.path.length<2||!F0||!F0.planSegs)return;
  const p=src.path.map(q=>({lat:q.lat,lon:q.lon,t:q.t,alt:q.alt!=null?q.alt:(q.ft||0)*0.3048})),segs=F0.planSegs(p).map(x=>({t0:x.t0,t1:x.t1,z:x.z}));if(!segs.length)return;segs[segs.length-1].t1=p[p.length-1].t+1;
  const l=ST.pts[ST.pts.length-1],out={};const C0=Bc.CORR,old={k:C0.k,dd:C0.dd,on:C0.on};
  try{for(const id of Object.keys(MF)){const F=MF[id],o={id};C0.on=false;
      try{o.e=Bc.replay(F,p[0].lat,p[0].lon,segs,p[p.length-1].t)}catch(e){o.err=String(e&&e.message||e)}
      if(l&&ST.pts.length>20){const bands={};const fx=ST.pts.filter(q=>q.a!=null).map(q=>({lat:q.la,lon:q.lo,t:q.t,alt:q.a,acc:q.acc}));for(const s of c.windSamples(fx))c.bandAdd(bands,s);
        const fn=fnOf(F);o.rows=c.compare(bands,(z)=>fn(z,l.t,l.la,l.lo),l.t);o.corr=c.corrFrom(o.rows);
        const rest=segs.filter(x=>x.t1>l.t).map(x=>Object.assign({},x,{t0:Math.max(x.t0,l.t)}));
        if(rest.length&&p[p.length-1].t>l.t+600000&&!(ST.ride.status==='landed'||ST.ride.status==='ended')){try{if(o.corr){C0.k=o.corr.k;C0.dd=o.corr.dd;C0.on=true}o.r=Bc.replay(F,l.la,l.lo,rest,p[p.length-1].t)}catch(e){}finally{C0.on=false}}}
      out[id]=o}}
  finally{C0.k=old.k;C0.dd=old.dd;C0.on=old.on}
  ST.M=out}
async function learn(){const rd=ST.ride,MF=ST.MF;if(!rd||!MF||ST.learnBusy||rd.learned||!(rd.status==='landed'||rd.status==='ended')||ST.learnTried===rd.id)return;
  const fns={};for(const id of Object.keys(MF))fns[id]=fnOf(MF[id]);const L=learnFrom(ST.pts,fns,MF.strasi?'strasi':Object.keys(MF)[0]);ST.learnTried=rd.id;
  if(!L||L.seg.length<5){ST.learnMsg='Zu wenige brauchbare Messungen zum Lernen (ruhige Fahrtabschnitte mit Höhe, im Zeitraum der geladenen Modelle).';draw();return}
  ST.learnBusy=true;try{const r=await fetch('/api/track',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'learn',id:rd.id,rec:L})}),j=await r.json();
    ST.learnMsg=j.ok?(j.already?'Diese Fahrt ist schon gelernt.':'Gelernt: '+j.n+' Abschnitte – fliessen beim nächsten wöchentlichen Lauf in das Strasi-Modell ein (Windkorrektur und Modellgewichte).'):(j.reason||'Lernen nicht möglich');if(j.ok)rd.learned=j.at||Date.now()}
  catch(e){ST.learnMsg='Server nicht erreichbar – Lernen später nochmals'}finally{ST.learnBusy=false;draw()}}
function modelsHtml(){const M=ST.M,l=ST.pts[ST.pts.length-1],rd=ST.ride;if(ST.Mbusy)return'<p class="note">Lade die Modelle ICON, ECMWF, GFS und gewichte das Strasi-Modell …</p>';
  if(!ST.MF)return'<p class="note">'+(ST.Merr?'Modelle nicht geladen: '+esc(ST.Merr):'Modelle folgen, sobald Planung und Position da sind.')+'</p>';if(!M)return'<p class="note">Ohne geplante Bahn kein Modellvergleich.</p>';
  const end=rd&&rd.landed?{lat:rd.landed.la,lon:rd.landed.lo}:l?{lat:l.la,lon:l.lo}:null,pe=ST.src.path[ST.src.path.length-1];
  const rows=Object.keys(M).map(id=>{const o=M[id],e=o.e,cr=o.corr;return'<tr><td><b style="color:'+MCOL[id]+'">'+MNAME[id]+'</b></td><td>'+(e&&!e.out?nf(km(e,pe))+' km':e&&e.out?'verlässt das Feld':'–')+'</td><td>'+(e&&end&&!e.out?nf(km(e,end),1)+' km':'–')+'</td>'+
    '<td>'+(cr?(Math.abs(cr.dd)<3?'±0°':(cr.dd>0?'+':'−')+nf(Math.abs(cr.dd))+'°')+' · '+(cr.k>=1?'+':'−')+nf(Math.abs(cr.k-1)*100)+' %':o.rows&&o.rows.length?'unsicher':'–')+'</td><td>'+(o.r&&!o.r.out?o.r.lat.toFixed(3)+'°N '+o.r.lon.toFixed(3)+'°E'+(l?' · '+nf(km(o.r,{lat:l.la,lon:l.lo}))+' km':''):'–')+'</td></tr>'}).join('');
  const w=ST.Mw?'Strasi-Gewichte: '+ST.Mw.map(q=>MNAME[q.id]+' '+Math.round(q.share*100)+' %'+(q.prior&&Math.abs(q.prior-1)>=0.01?' (gelernt ×'+q.prior.toFixed(2)+')':'')).join(', ')+'.':'';
  return'<div class="tw"><table><tr><th>Modell</th><th>Steuerplan: Landung ↔ Plan</th><th>↔ '+(rd&&rd.landed?'echte Landung':'Ist-Position')+'</th><th>Wind Ist gegen Modell (Richtung · Stärke)</th><th>Restfahrt mit Live-Korrektur</th></tr>'+rows+'</table></div>'+
    '<div class="note">'+w+' Die Live-Korrektur je Modell entsteht aus dem gemessenen Wind der letzten Stunde (nur ruhige Abschnitte, Steigen/Sinken unter 2.5 m/s) und wird auf die Restfahrt dieses Modells angewandt.</div>'+
    '<div class="box l'+(rd&&rd.learned?0:1)+'"><b>Strasi lernt:</b> '+esc(ST.learnMsg||(rd&&rd.learned?'Diese Fahrt ist gelernt ('+fDT(rd.learned)+').':rd&&(rd.status==='landed'||rd.status==='ended')?'Lerneintrag wird erstellt …':'Nach der Landung wird aus der Spur einmal ein Lerneintrag erstellt (nur Vergleichswerte, nicht die Spur).'))+'</div>'}

/* ---------- Anzeige ---------- */
const box=(l,h)=>'<div class="box l'+l+'">'+h+'</div>';
function sollIst(){const c=C(),src=ST.src,l=ST.pts[ST.pts.length-1];if(!l)return'<p class="note">Noch keine Position – Soll/Ist erscheint mit dem ersten Punkt.</p>';if(!src||!src.path||src.path.length<2)return'<p class="note">Keine geplante Bahn – Soll/Ist nicht möglich.</p>';
  const x=c.crossTrack(src.path,l.la,l.lo);if(!x)return'';const dz=l.a!=null&&x.alt!=null?l.a-x.alt:null,dm=x.t!=null?(l.t-x.t)/60000:null,lv=x.d>10?2:x.d>3?1:0;
  return'<div class="lv-k"><div class="lv-t l'+lv+'"><small>Abstand zur Bahn</small><b>'+nf(x.d,x.d<10?1:0)+' km</b><span>'+(x.d<0.05?'auf der Bahn':x.side+' der Bahn')+(x.off?' · ausserhalb des Plans':'')+'</span></div>'+
    '<div class="lv-t"><small>Soll-Höhe hier</small><b>'+(x.alt!=null?nf(x.alt)+' m':'–')+'</b><span>'+(dz==null?'Ist-Höhe fehlt':Math.abs(dz)<30?'auf Soll-Höhe':(dz>0?'+':'−')+nf(Math.abs(dz))+' m '+(dz>0?'zu hoch':'zu tief'))+'</span></div>'+
    '<div class="lv-t"><small>Zeit gegen Plan</small><b>'+(dm==null?'–':Math.abs(dm)<1?'±0':nf(Math.abs(dm))+' min')+'</b><span>'+(dm==null?'':Math.abs(dm)<1?'im Plan':dm>0?'hinter Plan':'vor Plan')+'</span></div>'+
    '<div class="lv-t"><small>Ist</small><b>'+(l.a!=null?nf(l.a)+' m':'–')+'</b><span>'+clk(l.t)+' · '+l.la.toFixed(4)+'°N '+l.lo.toFixed(4)+'°E</span></div></div>'}
/* Landeort-Prognosen: jede Fassung der gespeicherten Fahrt bzw. die neue Rechnung, dazu der Ist-Kurs fortgeschrieben bis zur geplanten Landezeit */
function lands(){const src=ST.src,l=ST.pts[ST.pts.length-1],c=C(),rows=[];if(!src)return'';
  if(src.kind==='saved')src.vers.forEach((v,i)=>{const e=v.sum&&v.sum.end||(v.path&&v.path.length?v.path[v.path.length-1]:null);rows.push({n:i===0?'Gespeichert '+fDT(v.at):'Fassung '+fDT(v.at)+(v.by==='auto'?' (automatisch)':''),e,s:v.sum})});
  else rows.push({n:'Neu gerechnet '+fDT(src.at),e:src.sum.end,s:src.sum});
  const pe=src.path&&src.path.length?src.path[src.path.length-1]:null;
  if(l&&ST.pts.length>5&&pe&&pe.t&&pe.t>l.t){const mo=c.motion(ST.pts.slice(-40).map(p=>({lat:p.la,lon:p.lo,t:p.t})),60000);if(mo&&mo.kmh>=1){const mins=Math.round((pe.t-l.t)/60000),A=c.ahead(l.la,l.lo,mo.u,mo.v,[mins])[0];rows.push({n:'Ist-Kurs fortgeschrieben bis '+clk(pe.t)+' (grob)',e:{lat:A.lat,lon:A.lon},s:null,ist:1})}}
  const ref=rows.length&&rows[rows.length-(rows.some(r=>r.ist)?2:1)].e;
  return'<div class="tw"><table><tr><th>Prognose</th><th>Landeort</th><th>Strecke · Dauer</th><th>von hier</th><th>zum neusten Plan</th></tr>'+rows.map(r=>'<tr><td>'+esc(r.n)+'</td><td>'+(r.e?r.e.lat.toFixed(3)+'°N '+r.e.lon.toFixed(3)+'°E':'–')+'</td><td>'+(r.s&&r.s.ok?nf(r.s.dist)+' km · '+Math.floor(r.s.dur/60)+':'+p2(r.s.dur%60)+' h':r.ist?'':'nicht fahrbar')+'</td><td>'+(r.e&&l?nf(km(r.e,{lat:l.la,lon:l.lo}),1)+' km':'–')+'</td><td>'+(r.e&&ref&&r.e!==ref?nf(km(r.e,ref),1)+' km':'–')+'</td></tr>').join('')+'</table></div>'+
    '<div class="note">Die Modelle ICON, ECMWF und GFS einzeln und das Strasi-Modell stehen im Fahrtdetail unten (Modellvergleich).</div>'}
function windHtml(){const c=C(),R=windRows();if(!R)return'<p class="note">Der gemessene Wind entsteht aus der Drift über je 40–90 s; dafür braucht es einige Minuten Spur mit Höhe.</p>';
  const co=c.corrFrom(R),st=ST.Fbusy?'Modellwind wird geladen …':ST.Ferr?'Modellwind nicht geladen: '+esc(ST.Ferr):ST.F?'Modell: Open-Meteo, geladen '+clk(ST.Ft):'Modellwind folgt …';
  return'<div class="note">'+st+'</div><p><b>'+esc(c.corrText(co))+'</b></p><div class="tw"><table><tr><th>Höhe m</th><th>gemessen</th><th>Modell</th><th>Abweichung</th><th>Güte</th></tr>'+R.map(r=>'<tr><td>'+nf(r.z)+'–'+nf(r.z+100)+'</td><td>'+String(Math.round(r.ist.hd)%360).padStart(3,'0')+'° · '+nf(r.ist.kmh)+' km/h</td><td>'+(r.mod?String(Math.round(r.mod.hd)%360).padStart(3,'0')+'° · '+nf(r.mod.kmh)+' km/h':'–')+'</td><td class="'+(r.lv!=null?'lv'+r.lv:'')+'">'+(r.mod?(r.dd>0?'+':'')+nf(r.dd)+'° · '+(r.dk>0?'+':'')+nf(r.dk)+' km/h':'–')+'</td><td>'+(r.q<0.3?'unsicher':r.q<0.7?'mittel':'gut')+'</td></tr>').join('')+'</table></div>'}
function drawMap(){const host=$('#lv-map');if(!host||!root.VMap)return;try{if(!ST.map||ST.map.host!==host){ST.map=new root.VMap(host,{eu:true});ST.fit=false}
  const src=ST.src,lines=[],marks=[],P=ST.pts.map(p=>({lat:p.la,lon:p.lo,alt:p.a,t:p.t}));
  if(src&&src.kind==='saved')src.vers.slice(0,-1).forEach(v=>{if(v.path&&v.path.length>1)lines.push({pts:v.path,color:'#b7c7d8',width:1.6,dash:[5,5]})});
  if(src&&src.path&&src.path.length>1){lines.push({pts:src.path,color:src.kind==='calc'?'#8e44ad':'#5b6b82',width:2.6,dash:[8,6],label:src.kind==='calc'?'neu gerechnet':'Plan'});const e=src.path[src.path.length-1];marks.push({lat:e.lat,lon:e.lon,label:(src.kind==='calc'?'neu gerechnet':'Plan')+': Landung',color:'#8fa3b5',kind:'land'})}
  for(const id of Object.keys(ST.M||{})){const o=ST.M[id];if(o.e&&o.e.pts&&o.e.pts.length>1){lines.push({pts:o.e.pts,color:MCOL[id],width:id==='strasi'?3:2.2,dash:id==='strasi'?[10,4]:[6,5],label:MNAME[id]});marks.push({lat:o.e.lat,lon:o.e.lon,label:MNAME[id],color:MCOL[id]})}if(o.r&&o.r.pts&&o.r.pts.length>1)lines.push({pts:o.r.pts,color:MCOL[id],width:1.6,dash:[2,4]})}
  if(P.length>1)lines.push({pts:P,colorFn:p=>root.BWTK?root.BWTK.altCol(p.alt):'#008bd2',width:4,label:'Ist'});
  if(P.length){const e=P[P.length-1];marks.push({lat:e.lat,lon:e.lon,label:(e.alt!=null?nf(e.alt)+' m · ':'')+clk(e.t),color:'#008bd2'})}
  let bnd=null;const all=(src&&src.path||[]).concat(P);if(!ST.fit&&all.length&&root.boundsOf){bnd=root.boundsOf(all,0.05,0.15);ST.fit=true}ST.map.setOverlay({lines,marks},bnd,bnd?'lv'+ST.id:undefined)}catch(e){}}
function detail(){const src=ST.src,F0=root.BWF,el=$('#lv-detail');if(!src||!F0||!F0.routeDetail||!el)return;const key=src.kind+'|'+(src.kind==='saved'?src.trip.id+'|'+(src.vers.length):src.at);if(ST.detKey===key)return;ST.detKey=key;
  try{let R;if(src.kind==='calc'&&src.r.kind==='gas')R=Object.assign(src.r,{key:'lv|'+src.at,title:src.title,i:-1});
    else{const p=src.path;if(!p||p.length<2)return;const t=src.trip,site=t?t.site:src.r.site;R=src.kind==='calc'?F0.asRoute(src.r,src.title,'hot',src.r.site):F0.asRoute({t0:p[0].t,path:p},src.title,t&&t.kind==='gas'?'gas':'hot',site);R.key='lv|'+key;if(t&&t.kind==='gas')R.kind='gas'}
    F0.routeDetail(R,'#lv-detail')}catch(e){el.innerHTML='<div class="note">Fahrtdetail nicht darstellbar: '+esc(String(e&&e.message||e))+'</div>'}}
function draw(){const el=$('#lv-main');if(!el)return;if(!ok()){el.innerHTML='<div class="card"><p>Kein Zugang.</p></div>';return}
  const R=ST.rides||[],live=R.filter(r=>r.status==='live'||(r.status==='landed'&&Date.now()-(r.inAt||0)<6*36e5)),rest=R.filter(r=>!live.includes(r)&&r.status!=='ended').slice(0,10);
  const opt=r=>'<option value="'+r.id+'"'+(r.id===ST.id?' selected':'')+'>'+esc(r.title)+' · '+(root.BWTK?root.BWTK.STW[r.status]:r.status)+(r.mine?'':' · '+esc(r.ownerName))+'</option>';
  let h='<div class="card"><div class="row"><label style="margin:0;flex:1;min-width:240px">Fahrt<select id="lv-sel">'+(R.length?'':'<option value="">– keine –</option>')+(live.length?'<optgroup label="Live">'+live.map(opt).join('')+'</optgroup>':'')+(rest.length?'<optgroup label="Geplant / gelandet">'+rest.map(opt).join('')+'</optgroup>':'')+'</select></label><a class="btnlink" href="track.html" target="_blank" rel="noopener">Fahrt verfolgen ↗</a></div>'+
    (ST.rides&&!live.length?box(1,'<b>Gerade ist keine Fahrt live.</b> Im Cockpit «Live senden» einschalten oder auf <a href="track.html">Fahrt verfolgen</a> eine Fahrt anlegen.'):'')+'</div>';
  const rd=ST.ride,src=ST.src;
  if(rd){const l=ST.pts[ST.pts.length-1];
    h+='<div class="card"><h2>'+esc(rd.title)+'</h2><div class="note">'+(rd.mine?'eigene Fahrt':'von '+esc(rd.ownerName))+' · '+(l?'letzter Punkt '+clk(l.t)+' ('+(root.BWTK?root.BWTK.ago(Date.now()-l.t):'')+')':'noch keine Position')+'</div>'+
      (src?box(0,src.kind==='saved'?'<b>Planung: gespeichert vom '+fDT(src.at)+'</b>'+(src.last?' · zuletzt neu gerechnet '+fDT(src.last):'')+' – «'+esc(src.title)+'», '+src.vers.length+(src.vers.length===1?' Fassung':' Fassungen'):'<b>Planung: jetzt neu gerechnet '+fDT(src.at)+'</b> – ab dem ersten Punkt der Spur ('+clk(ST.pts[0].t)+'), '+(rd.kind==='gas'?'Gasballon':'Heissluft')+', mit dem aktuellen Modelllauf.')
        :ST.busy?box(1,'Rechne die Fahrt ab dem ersten Punkt der Spur neu … das dauert bis zu einer Minute.'):ST.calcErr?box(2,'Neu rechnen nicht möglich: '+esc(ST.calcErr)):box(1,(rd.trip?'Die zugeordnete gespeicherte Fahrt des Sendenden gibt es nicht mehr. ':'Der Sendende hat keine gespeicherte Fahrt zugeordnet. ')+(ST.pts.length?'Sie wird ab dem ersten Punkt neu gerechnet.':'Neu gerechnet wird, sobald der erste Punkt da ist.')))+
      (src||ST.pts.length?'<div class="row"><button type="button" class="sec" id="lv-calc"'+(ST.busy||!ST.pts.length?' disabled':'')+'>Ab Start neu rechnen</button></div>':'')+'</div>'+
      '<div class="card"><h2>Soll gegen Ist</h2><div id="lv-si">'+sollIst()+'</div><div id="lv-map" class="vmap" style="height:min(56vh,460px)"></div><div class="note">Grau gestrichelt: Plan (hell: ältere Fassungen) · violett: neu gerechnet · Spur nach Höhe eingefärbt.</div></div>'+
      '<div class="card"><h2>Modelle gegen Ist: Steuerplan, Strasi, ICON, ECMWF, GFS</h2><div id="lv-mod">'+modelsHtml()+'</div></div>'+
      '<div class="card"><h2>Landeort-Prognosen</h2><div id="lv-land">'+lands()+'</div></div>'+
      '<div class="card"><h2>Wind: gemessen gegen Modell</h2><div id="lv-wind">'+windHtml()+'</div></div>'+
      '<div class="card"><h2>Fahrtdetail der Planung</h2><div class="note">Steuerplan, Strasi-Modell, Modellvergleich ICON/ECMWF/GFS, Wetter und Lufträume – wie im Fahrtdetail der Reiter.</div><div id="lv-detail"></div></div>'}
  if(el.dataset.k!==String(ST.id)+'|'+(src?src.kind+src.at:'')+'|'+ST.busy+'|'+(ST.rides||[]).length){el.dataset.k=String(ST.id)+'|'+(src?src.kind+src.at:'')+'|'+ST.busy+'|'+(ST.rides||[]).length;el.innerHTML=h;ST.map=null;ST.detKey=''}
  else{const a=$('#lv-si');if(a)a.innerHTML=sollIst();const b=$('#lv-land');if(b)b.innerHTML=lands();const c=$('#lv-wind');if(c)c.innerHTML=windHtml();const d=$('#lv-mod');if(d)d.innerHTML=modelsHtml()}
  setTimeout(()=>{drawMap();detail()},20)}
async function pull(){if(!ST.id)return;try{const j=await get('/api/track?ride='+ST.id+'&since='+ST.since);if(!j.ride)return;const plan=ST.ride&&ST.ride.plan;ST.ride=j.ride;if(!j.ride.plan)ST.ride.plan=plan||[];
  const T=root.BWTK;ST.pts=T?T.merge(ST.pts,j.pts||[]):ST.pts.concat(j.pts||[]);if(ST.pts.length)ST.since=ST.pts[ST.pts.length-1].s;
  if(!ST.src){ST.src=await source();if(!ST.src&&ST.pts.length&&!ST.busy&&!ST.calcErr){draw();return runCalc()}}
  loadField();if(ST.src&&!ST.MF)loadModels();else if(ST.MF){models();learn()}draw()}catch(e){}}
async function pick(id){ST.id=id||null;ST.ride=null;ST.pts=[];ST.since=0;ST.src=null;ST.calc=null;ST.calcErr='';ST.F=null;ST.fit=false;ST.planTrip=undefined;ST.MF=null;ST.M=null;ST.Mw=null;ST.Merr='';ST.learnMsg='';draw();if(id)await pull()}
async function show(){if(!ok())return draw();try{const j=await get('/api/track');ST.rides=j.rides||[]}catch(e){ST.rides=[]}
  if(!ST.id||!ST.rides.some(r=>r.id===ST.id)){const L=ST.rides.filter(r=>r.status==='live').sort((a,b)=>(b.mine-a.mine)||((b.inAt||0)-(a.inAt||0)));await pick(L.length?L[0].id:null)}else{draw();pull()}
  if(ST.poll)clearInterval(ST.poll);ST.poll=setInterval(()=>{const s=$('#t-live');if(!s||s.hidden){clearInterval(ST.poll);ST.poll=null;return}pull()},15000)}
document.addEventListener('change',e=>{if(e.target&&e.target.id==='lv-sel')pick(e.target.value)});
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;if(t.closest('#lv-calc')){ST.src=null;ST.calc=null;runCalc();return}
  const b=t.closest('#tabs button[data-tab="live"]');if(b)setTimeout(show,50)});
/* Reiter nur für die zwei freigeschalteten Konten */
function gate(n){const b=$('#tabs button[data-tab="live"]');if(!b)return;if(ok()){b.hidden=false;const s=$('#t-live');if(s&&!s.hidden)show()}else if((n||0)<10)setTimeout(()=>gate((n||0)+1),1500)}
setTimeout(()=>gate(0),1200);
root.BWLV={learnFrom,mstat,fnOf,loadModels,models,learn,modelsHtml,show,pick,recalc,fromTrip,fromCalc,source,sollIst,lands,windHtml,windRows,draw,ST};
})();
