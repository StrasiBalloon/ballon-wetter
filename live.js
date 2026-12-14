/* Balloon Manager – Live-Fahrt: Start im Reiter «Live-Cockpit» und Analyse-Motor auf dem SENDENDEN Gerät.
   Ablauf: Planen (wie bisher) → Starten («Fahrt starten» im Fahrtdetail, in «Meine Fahrten» oder hier «Live starten») → das Cockpit sendet →
   Verfolgen (track.html, eine Ansicht für alle Freigeschalteten und Link-Besucher) → Lernen (nach Landung/«Fahrt beenden», einmal je Fahrt).
   Das Gerät an Bord ist die einzige Quelle: es sendet die Punkte (cockpit.js) und rechnet hier alle 5 min die Analyse, die es mit auf den Server legt:
   Planung (gespeicherte Fahrt des Sendenden, Plan aus dem Fahrtdetail oder ab dem ersten Punkt neu gerechnet), Steuerplan in ICON/ECMWF/GFS und im
   Strasi-Mischfeld, Wind gemessen gegen Modell, Live-Korrektur der Restfahrt, Landeort-Prognosen. track.html zeigt sie nur an.
   Sichtbar nur für Konten, die der Betreiber für «Fahrt verfolgen» freigeschaltet hat (/api/me → track). */
(function(){
'use strict';
const root=typeof window!=='undefined'?window:globalThis;
const whyV=x=>root.BWTK&&root.BWTK.why?root.BWTK.why(x):(x&&x.reason)||'Das hat nicht geklappt – bitte nochmals versuchen.';
if(typeof document==='undefined')return;
const $=s=>document.querySelector(s),W=()=>root.BW||{},B=()=>root.B,C=()=>root.BWC;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* Uhrzeiten in der Ortszeit des Startorts der Fahrt bzw. UTC (core.js) */
const p2=n=>String(n).padStart(2,'0'),lz=()=>ST&&ST.ride&&ST.ride.tz||null,clk=t=>{const b=B();if(b&&b.zhm)return b.zhm(t,lz());const d=new Date(t);return p2(d.getHours())+':'+p2(d.getMinutes())};
const PL=[1000,950,925,900,850,800,700,600,500];
const ST={id:null,ride:null,pts:[],since:0,src:null,planTrip:undefined,calc:null,calcErr:'',busy:false,MF:null,M:null,Mw:null,Mbusy:false,Merr:'',anaAt:0,running:false,learnMsg:'',smsg:'',starting:false};
const me=()=>root.BWK&&root.BWK.me&&root.BWK.me();
const ok=()=>{const m=me();return!!(m&&m.track)};
const get=async u=>{const r=await fetch(u,{cache:'no-store'});return r.json()};
const post=async b=>{const r=await fetch('/api/track',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});return r.json()};
const thin=(a,n)=>{if(!a||a.length<=n)return(a||[]).slice();const o=[],st=(a.length-1)/(n-1);for(let i=0;i<n;i++)o.push(a[Math.round(i*st)]);return o};
const pt=q=>{const o={lat:+(+q.lat).toFixed(5),lon:+(+q.lon).toFixed(5)};if(q.t)o.t=Math.round(q.t);const z=q.alt!=null?q.alt:q.ft!=null?q.ft*0.3048:null;if(z!=null&&isFinite(z))o.alt=Math.round(z);return o};

/* ---------- Planung ---------- */
function fromTrip(t){const P=root.BWP;const vs=(t.vers&&t.vers.length?t.vers:[{at:t.created,sum:t.sum,path:t.path,by:'save'}]),v1=vs[vs.length-1];
  let path=[];try{path=P.dec(v1.path||t.path)}catch(e){}
  return{kind:'saved',at:t.created,last:t.last||null,title:t.title,path,sum:t.sum,vers:vs.map(v=>{let p=null;try{p=v.path?P.dec(v.path):null}catch(e){}return{at:v.at,by:v.by,sum:v.sum||{},path:p}}),trip:t}}
function fromPlan(rd){return{kind:'plan',at:rd.created,title:rd.title,path:rd.plan,sum:null,vers:[]}}
/* G2-06: Ballon in der Luft? Wie die Abheben-Erkennung des Trackings (lib/track.js airborne, Heissluft: über 20 km/h oder mehr als 60 m über der tiefsten Höhe
   der ersten 2 min). Nach dem Abheben (rd.air) gilt ein späterer Punkt als in der Luft, ebenso ein Punkt ohne Höhe – im Zweifel volle Geländeprüfung. */
function liveAir(rd,P,p0){if(!p0||p0.a==null)return true;if(p0.g!=null&&p0.g>20)return true;const ts=rd&&rd.tStart!=null?rd.tStart:P[0]&&P[0].t;let a0=null;for(const q of P)if(q&&q.a!=null&&ts!=null&&q.t-ts<120000)a0=a0==null?q.a:Math.min(a0,q.a);if(a0!=null&&p0.a>a0+60)return true;return!!(rd&&rd.air)&&P[0]!==p0}
/* neu rechnen ab dem ersten Punkt der Spur (Startplatz und Zeit = erster Punkt): Gas mit der Gasballon-Rechnung, sonst Heissluft-Weitfahrt */
async function recalc(rd,p0){const F0=root.BWF,FAR=root.FAR,Bc=B(),S=W().SET||{};if(!F0||!FAR||!Bc)throw new Error('Rechnung im Programm nicht verfügbar');
  const t0=p0.t,lat=p0.la,lon=p0.lo,alt=p0.a!=null?p0.a:1000;let r;
  if(rd.type==='gas'){const h=24,F=await F0.grid(F0.GGRID,F0.GPL,false,null,undefined,undefined,'Live-Fahrt');const G=Object.assign({},FAR.GAS0,S.gas,{maxH:h,ballastKg:rd.rb!=null?rd.rb:((S.gas&&S.gas.ballastKg)||FAR.GAS0.ballastKg)});
    const pot=FAR.gasPot(F,lat,lon,t0,Math.min(F.tv1,t0+h*36e5),G,G.maxFt||16000);r=FAR.gasSim(F,lat,lon,t0,G,{K:60,pot,startFt:Math.round(alt/0.3048)});if(r)r.kind='gas'}
  else{const la=Math.round(lat*2)/2,lo=Math.round(lon*2)/2,G={lats:[-1.5,-1,-0.5,0,0.5,1,1.5].map(d=>la+d),lons:[-2,-1.5,-1,-0.5,0,0.5,1,1.5,2].map(d=>lo+d)};
    const F=await F0.grid(G,F0.WPL||PL,true,null,undefined,undefined,'Live-Fahrt');const o={maxH:6,maxAlt:(S.far&&S.far.maxAlt)||4000,clr:(S.far&&S.far.clr)||300,tLand:Math.min(t0+6*36e5,Bc.sunTimes(t0,lat,lon).set),sunBuf:null};
    if(!(o.tLand>t0+15*60000))o.tLand=t0+3*36e5;
    const pot=FAR.hotPot(F,lat,lon,t0,o.tLand,o);r=FAR.longSim(F,lat,lon,alt,t0,Object.assign({},o,{pot,K:60,climb:S.th&&S.th.mRateNo,air:liveAir(rd,ST.pts||[],p0)}));if(r)r.kind='hot'}/* G2-06: am Boden → Startphasen-Regel; in der Luft oder unklar → volle Geländeprüfung ab dem ersten Schritt */
  if(!r||!r.ok)throw new Error((r&&r.why)||'keine Fahrt gefunden');
  r.site={n:'Start '+clk(t0),lat,lon};r.t0=r.t0||t0;return r}
const endOf=r=>{const E=r&&(r.end||r.land||(r.path&&r.path[r.path.length-1]));return E?{lat:+E.lat,lon:+E.lon,t:E.t}:null};
function fromCalc(r){const e=endOf(r);return{kind:'calc',at:Date.now(),title:'Neu gerechnet ab '+r.site.n,path:r.path||[],sum:{ok:true,lv:r.lv||0,end:e,dist:Math.round(r.dflown||r.dist||0),dur:Math.round((r.dur||0)/60000),maxAlt:Math.round(r.maxAlt||(r.maxFt?r.maxFt*0.3048:0))},vers:[],r}}
/* Planung des SENDENDEN: gespeicherte Fahrt (Server, ?plan=1) → Plan aus dem Fahrtdetail → neu gerechnet */
async function source(){const rd=ST.ride;if(!rd)return null;
  if(rd.trip){if(ST.planTrip===undefined){try{const j=await get('/api/track?ride='+rd.id+'&plan=1');ST.planTrip=j.trip||null}catch(e){ST.planTrip=null}}if(ST.planTrip)return fromTrip(ST.planTrip)}
  if(rd.plan&&rd.plan.length>1)return fromPlan(rd);
  return ST.calc?fromCalc(ST.calc):null}
async function runCalc(pp){const rd=ST.ride,p0=pp||ST.pts[0];if(!rd||!p0||ST.busy)return;ST.busy=true;ST.calcErr='';
  try{ST.calc=await recalc(rd,p0);ST.calcAt=Date.now();if(pp)ST.calc.site.n='Position '+clk(p0.t)}catch(e){ST.calcErr=W().errText?W().errText(e):String(e&&e.message||e)}finally{ST.busy=false;ST.src=await source()}}

/* ---------- Modelle gegen Ist ---------- */
const MNAME={icon_seamless:'ICON',ecmwf_ifs025:'ECMWF',gfs_seamless:'GFS',strasi:'Strasi'};
const BANDS=[[0,500],[500,1000],[1000,2000],[2000,3000],[3000,9000]];
const med=a=>{if(!a.length)return null;const q=a.slice().sort((x,y)=>x-y),m=q.length>>1;return q.length%2?q[m]:(q[m-1]+q[m])/2};
/* Kennzahlen wie tools/learn.js: k = Median Ist/Modell-Stärke, dd = Median Richtungsdifferenz, mae = Median |dd|, ve = gewichteter Vektorfehler km/h */
function mstat(rows){const s=rows.filter(r=>r.ms>=1.5&&r.as>=1.5);let ew=0,e=0,hw=0;for(const r of rows){ew+=r.w;e+=r.w*r.ve;const a=Math.min(r.as,r.ms)>=1.5?Math.abs(r.dd):0;if(a<15&&Math.abs(r.dk||0)<5)hw+=r.w}
  return{hit:ew?Math.round(hw/ew*100)/100:null,n:rows.length,k:s.length?Math.round(med(s.map(r=>r.as/r.ms))*1000)/1000:null,dd:s.length?Math.round(med(s.map(r=>r.dd))*10)/10:null,mae:s.length?Math.round(med(s.map(r=>Math.abs(r.dd)))*10)/10:null,ve:ew?Math.round(e/ew*10)/10:null}}
/* Live-Spur → Vergleich je Modell (fns: id → (z,t,lat,lon) → [u,v] m/s). Messungen mit Güte < 0.3 fallen weg (u. a. Steigen/Sinken über 2.5 m/s,
   ungenaues GPS, Beschleunigen), die übrigen zählen nach Güte – wie im Cockpit. ref: Modell für die Abschnitte im Format «Nachrechnen». */
function learnFrom(pts,fns,ref){const c=C();const fx=pts.filter(p=>p.a!=null).map(p=>({lat:p.la,lon:p.lo,t:p.t,alt:p.a,acc:p.acc}));if(fx.length<10)return null;
  const S=c.windSamples(fx).filter(s=>s.z!=null&&s.w>=0.3),per={},seg=[],at=t=>{let b=fx[0];for(const p of fx){if(p.t>t)break;b=p}return b};
  for(const s of S){const p=at(s.t),as=Math.hypot(s.u,s.v),ah=c.hdg(s.u,s.v);
    for(const id of Object.keys(fns)){let w=null;try{w=fns[id](s.z,s.t,p.lat,p.lon)}catch(e){}if(!w||!isFinite(w[0])||!isFinite(w[1]))continue;const ms=Math.hypot(w[0],w[1]),mh=c.hdg(w[0],w[1]);
      (per[id]=per[id]||[]).push({z:s.z,t:s.t,as,ms,dd:c.angN(ah-mh),dk:(as-ms)*3.6,ve:Math.hypot(s.u-w[0],s.v-w[1])*3.6,w:s.w});
      if(id===ref)seg.push([Math.round(s.z),s.t,Math.round(as*36)/10,Math.round(ms*36)/10,Math.round(ah),Math.round(mh)])}}
  const mods={};for(const id of Object.keys(per))mods[id]=mstat(per[id]);const R=per[ref]||[];
  return{model:ref,seg,mods,tot:mstat(R),bands:BANDS.map(b=>Object.assign({b},mstat(R.filter(r=>r.z>=b[0]&&r.z<b[1])))),n:S.length}}
const fnOf=F=>(z,t,lat,lon)=>{const Bc=B();if(!F||t<F.tv0-36e5||t>F.tv1+36e5||Bc.fieldOutside(F,lat,lon))return null;return Bc.windF0(F,lat,lon,z,t)};
/* Felder wie der Modellvergleich im Fahrtdetail (gleiche Gitter und Modelle), Strasi-Gewichte von den Messstationen am Startort (mit gelernten Faktoren) */
async function loadModels(){const F0=root.BWF,Bc=B(),rd=ST.ride,src=ST.src;if(!F0||!F0.grid||!rd||ST.Mbusy||ST.MF)return;const p0=ST.pts[0]||(src&&src.path&&src.path[0]&&{la:src.path[0].lat,lo:src.path[0].lon});if(!p0)return;
  ST.Mbusy=true;ST.Merr='';const gas=rd.type==='gas',G=gas?F0.GGRID:F0.WGRID,pl=gas?F0.GPL:F0.WPL,MF={};
  try{for(const[m]of(F0.rmod?F0.rmod():[['icon_seamless'],['ecmwf_ifs025'],['gfs_seamless']])){try{MF[m]=await F0.grid(G,pl,!gas,null,8,m,'Live-Fahrt Modelle')}catch(e){ST.Merr=String(e&&e.message||e)}}
    try{const ss=W().strasiSite;ST.X=(ss?await ss({lat:p0.la,lon:p0.lo,elev:Math.round(Bc.elev(p0.la,p0.lo,false)||500)}):null)||{mods:[{id:'icon_eu',share:1},{id:'ecmwf_ifs025',share:1},{id:'gfs_seamless',share:1}]};ST.site={lat:p0.la,lon:p0.lo,elev:500}}catch(e){}
    ST.MF=Object.keys(MF).length?MF:null;ST.MFat=Date.now();blend()}
  finally{ST.Mbusy=false;models()}}
/* Strasi lernt parallel: aus der laufenden Spur je Modell der Windfehler → Live-Faktoren (wie tools/learn.js: 1/(ve+2)², auf Mittel 1, mit n/(n+60)
   zur 1 gezogen, 0.5…2; unter 20 Messungen keine Wirkung). Das Strasi-Mischfeld für die Restfahrt wird damit neu gewichtet – das Modell, das gerade am besten trifft, zählt mehr. */
const FM=['icon_seamless','ecmwf_ifs025','gfs_seamless'];
function liveFactors(mods){const ids=FM.filter(id=>mods&&mods[id]&&mods[id].n>0&&mods[id].ve!=null);const n=ids.reduce((a,id)=>a+mods[id].n,0);if(ids.length<2||n<20)return null;
  const raw={};for(const id of ids)raw[id]=1/Math.pow(mods[id].ve+2,2);const mean=ids.reduce((a,id)=>a+raw[id],0)/ids.length,out={};
  for(const id of ids){const w=mods[id].n/(mods[id].n+60);out[id]=Math.round(Math.min(2,Math.max(0.5,1+(raw[id]/mean-1)*w))*1000)/1000}return out}
function blend(){const MF=ST.MF,F0=root.BWF;if(!MF||!ST.X||!F0||!F0.strasiBlend)return;const raw={};for(const id of FM)if(MF[id])raw[id]=MF[id];
  const fns={};for(const id of Object.keys(raw))fns[id]=fnOf(raw[id]);const L=ST.pts.length>20?learnFrom(ST.pts,fns,Object.keys(raw)[0]):null;ST.live=L?L.mods:null;ST.lf=L?liveFactors(L.mods):null;
  const FB=F0.strasiBlend(ST.X,raw,ST.site||{lat:0,lon:0,elev:500},ST.ride&&ST.ride.type,ST.lf);if(FB){MF.strasi=FB;ST.Mw=FB.blend.map(q=>({id:q.id,share:Math.round(q.share*1000)/1000,prior:q.prior||null,live:q.live||null}))}
  if(ST.lf){(ST.hist=ST.hist||[]).push({t:Date.now(),f:ST.lf});if(ST.hist.length>30)ST.hist.shift()}}
/* je Modell: Steuerplan ab Start nachgefahren, Wind Ist gegen Modell (letzte Stunde), Restfahrt ab jetzt mit dieser Live-Korrektur (B.CORR) */
function models(){const MF=ST.MF,src=ST.src,Bc=B(),c=C(),F0=root.BWF;ST.M=null;if(!MF||!src||!src.path||src.path.length<2||!F0||!F0.planSegs)return;
  const p=src.path.map(q=>({lat:q.lat,lon:q.lon,t:q.t,alt:q.alt!=null?q.alt:(q.ft||0)*0.3048})).filter(q=>q.t);if(p.length<2)return;const segs=F0.planSegs(p).map(x=>({t0:x.t0,t1:x.t1,z:x.z}));if(!segs.length)return;segs[segs.length-1].t1=p[p.length-1].t+1;
  const l=ST.pts[ST.pts.length-1],out={},C0=Bc.CORR,old={k:C0.k,dd:C0.dd,on:C0.on},done=ST.ride.status==='landed'||ST.ride.status==='ended';
  try{for(const id of Object.keys(MF)){const F=MF[id],o={id};C0.on=false;
      try{o.e=Bc.replay(F,p[0].lat,p[0].lon,segs,p[p.length-1].t)}catch(e){o.err=String(e&&e.message||e)}
      if(l&&ST.pts.length>20){const bands={},fx=ST.pts.filter(q=>q.a!=null&&q.t>l.t-36e5).map(q=>({lat:q.la,lon:q.lo,t:q.t,alt:q.a,acc:q.acc}));for(const s of c.windSamples(fx))c.bandAdd(bands,s);
        const fn=fnOf(F);o.rows=c.compare(bands,z=>fn(z,l.t,l.la,l.lo),l.t);o.corr=c.corrFrom(o.rows);
        const rest=segs.filter(x=>x.t1>l.t).map(x=>Object.assign({},x,{t0:Math.max(x.t0,l.t)}));
        if(rest.length&&p[p.length-1].t>l.t+600000&&!done){try{if(o.corr){C0.k=o.corr.k;C0.dd=o.corr.dd;C0.on=true}o.r=Bc.replay(F,l.la,l.lo,rest,p[p.length-1].t)}catch(e){}finally{C0.on=false}}}
      out[id]=o}}
  finally{C0.k=old.k;C0.dd=old.dd;C0.on=old.on}
  ST.M=out}
/* Landeort-Prognosen: Fassungen der Planung bzw. neue Rechnung, dazu der Ist-Kurs fortgeschrieben bis zur geplanten Landezeit (grob) */
function lands(){const src=ST.src,l=ST.pts[ST.pts.length-1],c=C(),rows=[];if(!src)return rows;
  if(src.kind==='saved')src.vers.forEach((v,i)=>{const e=v.sum&&v.sum.end||(v.path&&v.path.length?v.path[v.path.length-1]:null);rows.push({n:(i===0?'Gespeichert ':'Fassung ')+(B()&&B().zfmt?B().zfmt(v.at,{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'},lz())+(B().Z.utc?' Z':''):new Date(v.at).toLocaleString('de-CH'))+(v.by==='auto'?' (automatisch)':''),e,s:v.sum})});
  else if(src.path&&src.path.length)rows.push({n:src.kind==='calc'?'Neu gerechnet '+clk(src.at):'Plan',e:src.sum&&src.sum.end||src.path[src.path.length-1],s:src.sum});
  const pe=src.path&&src.path.length?src.path[src.path.length-1]:null;
  if(l&&ST.pts.length>5&&pe&&pe.t&&pe.t>l.t&&!(ST.ride.status==='landed'||ST.ride.status==='ended')){const mo=c.motion(ST.pts.slice(-40).map(p=>({lat:p.la,lon:p.lo,t:p.t})),60000);if(mo&&mo.kmh>=1){const A=c.ahead(l.la,l.lo,mo.u,mo.v,[Math.round((pe.t-l.t)/60000)])[0];rows.push({n:'Ist-Kurs fortgeschrieben bis '+clk(pe.t)+' (grob)',e:{lat:A.lat,lon:A.lon},s:null,ist:1})}}
  return rows.map(r=>({n:r.n,lat:r.e?+(+r.e.lat).toFixed(4):null,lon:r.e?+(+r.e.lon).toFixed(4):null,dist:r.s&&r.s.ok?r.s.dist:null,dur:r.s&&r.s.ok?r.s.dur:null,ok:r.s?!!r.s.ok:null,ist:!!r.ist}))}
/* Analyse für den Server: alles, was track.html zeigt (für Freigeschaltete und Link-Besucher gleich) – keine Adressen */
function anaOf(){const src=ST.src,M=ST.M||{},c=C(),ref=M.strasi?'strasi':Object.keys(M)[0];
  const out={at:Date.now(),src:src?{kind:src.kind,at:src.at,title:src.title,last:src.last||null,vers:src.kind==='saved'?src.vers.length:0}:null,err:ST.calcErr||ST.Merr||'',
    path:src&&src.path?thin(src.path,300).map(pt):[],models:{},weights:ST.Mw||null,live:ST.live?Object.fromEntries(Object.entries(ST.live).map(([k,v])=>[k,{n:v.n,ve:v.ve,dd:v.dd,k:v.k}])):null,lf:ST.lf||null,hist:(ST.hist||[]).slice(-12),lands:lands(),wind:null,type:ST.ride&&ST.ride.type};
  for(const id of Object.keys(M)){const o=M[id];out.models[id]={n:MNAME[id]||id,e:o.e?{lat:+o.e.lat.toFixed(4),lon:+o.e.lon.toFixed(4),out:!!o.e.out}:null,pts:o.e&&o.e.pts?thin(o.e.pts,120).map(pt):[],
    corr:o.corr?{k:Math.round(o.corr.k*1000)/1000,dd:Math.round(o.corr.dd*10)/10,n:o.corr.n}:null,rest:o.r&&!o.r.out?{lat:+o.r.lat.toFixed(4),lon:+o.r.lon.toFixed(4),pts:thin(o.r.pts||[],60).map(pt)}:null}}
  const R=ref&&M[ref]&&M[ref].rows;if(R&&R.length)out.wind={ref,txt:c.corrText(M[ref].corr),rows:R.slice(0,40).map(r=>[r.z,Math.round(r.ist.hd),Math.round(r.ist.kmh),r.mod?Math.round(r.mod.hd):null,r.mod?Math.round(r.mod.kmh):null,r.dd!=null?Math.round(r.dd):null,r.dk!=null?Math.round(r.dk):null,Math.round((r.q==null?1:r.q)*100)/100,r.lv])};
  return out}
/* Lerneintrag: laufend (alle 10 min) und am Ende aktualisiert – gleicher Schlüssel, wachsender Inhalt, nie addiert; nur dieses (sendende) Gerät schickt ihn */
async function learn(force){const rd=ST.ride,MF=ST.MF;if(!rd||!MF)return;if(!force&&Date.now()-(ST.learnAt||0)<10*60000)return;
  const fns={};for(const id of Object.keys(MF))fns[id]=fnOf(MF[id]);const L=learnFrom(ST.pts,fns,MF.strasi?'strasi':Object.keys(MF)[0]);
  if(!L||L.seg.length<5){ST.learnMsg='noch zu wenige ruhige Messungen';return}if(L.seg.length===ST.learnN&&!force)return;
  try{const j=await post({action:'learn',id:rd.id,rec:L});if(j.ok){ST.learnAt=Date.now();ST.learnN=L.seg.length;ST.learnMsg='Lerneintrag v'+j.ver+': '+j.n+' Abschnitte'}else ST.learnMsg=whyV(j)}catch(e){ST.learnMsg=whyV('net')}}
/* ein Lauf: Punkte holen, Planung bestimmen, Modelle, Analyse auf den Server, ggf. lernen */
async function run(id,final){if(ST.running)return;ST.running=true;
  try{if(ST.id!==id){Object.assign(ST,{postDone:null,id,ride:null,pts:[],since:0,src:null,planTrip:undefined,calc:null,calcErr:'',MF:null,M:null,Mw:null,Merr:'',X:null,live:null,lf:null,hist:[],learnAt:0,learnN:0,learnMsg:''})}
    const j=await get('/api/track?ride='+id+'&since='+ST.since);if(!j.ride)return;const plan=ST.ride&&ST.ride.plan;ST.ride=j.ride;if(!j.ride.plan)ST.ride.plan=plan||[];
    const T=root.BWTK;ST.pts=T?T.merge(ST.pts,j.pts||[]):ST.pts.concat(j.pts||[]);if(ST.pts.length)ST.since=ST.pts[ST.pts.length-1].s;
    if(!ST.src)ST.src=await source();if(!ST.src&&ST.pts.length&&!ST.calcErr)await runCalc();
    /* automatisch aktualisieren, wenn sich Wetter oder Fahrt wesentlich ändern: neue Modellläufe alle 3 h; ohne Plan neu rechnen ab der aktuellen
       Position, wenn die Spur mehr als 15 km von der Rechnung abweicht (höchstens alle 20 min) */
    if(ST.MF&&Date.now()-(ST.MFat||0)>3*36e5)ST.MF=null;
    {const l=ST.pts[ST.pts.length-1],T=root.BWTK;if(ST.src&&ST.src.kind==='calc'&&l&&T&&Date.now()-(ST.calcAt||0)>20*60000&&!(ST.ride.status==='landed'||ST.ride.status==='ended')){const x=T.crossTrack(ST.src.path.map(q=>({lat:q.lat,lon:q.lon,t:q.t,alt:q.alt})),l.la,l.lo);if(x&&x.d>15){await runCalc(l);ST.MF=null}}}
    if(ST.src&&!ST.MF)await loadModels();else{blend();models()}
    if(ST.src||ST.calcErr){const r=await post({action:'ana',id,ana:anaOf()});if(r.ok)ST.anaAt=Date.now()}
    await learn(final||ST.ride.status==='landed'||ST.ride.status==='ended');
    /* Nachrechnen nach dem Ende: echte Spur gegen ICON/ECMWF/GFS/Strasi, Landeort gegen Steuerplan – einmal je Fahrt; der Server schickt dann die Zusammenfassung */
    if(final&&ST.MF&&(ST.ride.status==='ended'||ST.ride.status==='landed')&&ST.postDone!==id){const fns={};for(const k of Object.keys(ST.MF))fns[k]=fnOf(ST.MF[k]);const L=learnFrom(ST.pts,fns,ST.MF.strasi?'strasi':Object.keys(ST.MF)[0]);
      const lp=ST.ride.landed?{la:ST.ride.landed.la,lo:ST.ride.landed.lo}:ST.pts.length?ST.pts[ST.pts.length-1]:null,land={},T=root.BWTK;for(const k of Object.keys(ST.M||{})){const e=ST.M[k].e;if(e&&!e.out&&lp&&T)land[k]=Math.round(T.distKm({la:e.lat,lo:e.lon},lp)*10)/10}
      let best=null;if(L)for(const k of Object.keys(L.mods))if(L.mods[k].n>=5&&L.mods[k].ve!=null&&(!best||L.mods[k].ve<L.mods[best].ve))best=k;
      const r=await post({action:'post',id,post:{ver:1,by:'gerät',n:L?L.n:0,mods:L?L.mods:{},best,bands:L?L.bands.filter(b=>b.n):[],land}});if(r&&r.ok)ST.postDone=id}}
  catch(e){}finally{ST.running=false}}
/* Takt auf dem sendenden Gerät: erste Analyse bald nach dem Start, dann alle 3 min (lernt dabei mit); nach dem Ende einmal abschliessend */
setInterval(()=>{const c=C(),L=c&&c.LV;if(!L||!L.ride||!ok())return;if(L.on&&(Date.now()-ST.anaAt>3*60000||ST.id!==L.ride))run(L.ride);else if(!L.on&&ST.id===L.ride&&!ST.fin){ST.fin=1;run(L.ride,true)}},30000);
async function finish(id){ST.anaAt=0;ST.fin=1;await run(id,true)}

/* ---------- Reiter «Live-Cockpit»: starten, steuern, eine Ansicht ---------- */
function draw(){const el=$('#lv-main');if(!el)return;if(!ok()){el.innerHTML='<div class="card"><p>Kein Zugang.</p></div>';return}
  const L=C()&&C().LV,on=!!(L&&L.on);
  const st=on&&C().lvState?C().lvState():null,live=on?'<b>● Live: «'+esc(L.title)+'»</b>'+(st?' <span class="ck-lst '+st[0]+'">'+esc(st[1])+'</span>':''):'';
  let h='<div class="card lv-start">'+(on?'<div class="box l0">'+live+'</div><div class="row"><button type="button" id="lv-ck" class="pri">Cockpit öffnen</button><button type="button" id="lv-link">Link kopieren</button><button type="button" id="lv-end" class="sec">Fahrt beenden</button></div>'
    :'<div class="row"><button type="button" id="lv-go" class="pri lv-go" title="Live-Fahrt starten: das Cockpit öffnet sich und sendet sofort"'+(ST.starting?' disabled':'')+'>'+(ST.starting?'Warte auf GPS-Fix …':'▶ Live starten')+'</button>'+
      '<details class="lv-opt"><summary class="note">Name, Fahrtart, Startplatz</summary><div class="row"><label style="margin:0;flex:1;min-width:160px">Name<input type="text" id="lv-n" maxlength="120"></label><label style="margin:0">Fahrtart<select id="lv-k"><option value="hot">Heissluft</option><option value="weit">Weitfahrt</option><option value="alpen">Alpenüberquerung</option><option value="eco">Eco Flight</option><option value="gas">Gasballon</option></select></label><label style="margin:0;flex:1;min-width:160px">Startplatz<input type="text" id="lv-s" maxlength="80"></label></div></details></div>')+
    (ST.smsg?'<p class="note">'+esc(ST.smsg)+'</p>':'')+'</div>';
  const src='track.html?embed=1'+(on?'#ride='+L.ride:'');
  h+='<div class="card"><h2>Fahrt verfolgen</h2><iframe id="lv-frame" title="Fahrt verfolgen" src="'+src+'" style="width:100%;height:min(1400px,85vh);border:0;border-radius:10px"></iframe><div class="note"><a href="'+src.replace('?embed=1','')+'" target="_blank" rel="noopener">Im eigenen Fenster öffnen ↗</a></div></div><details class="card lv-adv"><summary>Erweitert</summary><div id="lv-push"></div></details>';
  const key=on+'|'+(L&&L.ride)+'|'+ST.starting+'|'+ST.smsg;if(el.dataset.k!==key){el.dataset.k=key;el.innerHTML=h;if(PU.j)pushDraw();else pushLoad()}
  else{const b=el.querySelector('.lv-start .box');if(b&&on)b.innerHTML=live}}
function show(){draw()}
/* Sendestatus im Reiter alle 5 s auffrischen («letzter Punkt vor … s»), nur solange der Reiter sichtbar ist und live gesendet wird */
setInterval(()=>{const c=C(),L=c&&c.LV,sec=$('#t-live');if(L&&L.on&&sec&&!sec.hidden)draw()},5000);
async function start(o){const c=C();if(!c||!c.liveStart||ST.starting)return{error:'Cockpit nicht geladen'};ST.starting=true;ST.smsg='';draw();const v=id=>{const e=$(id);return e?e.value:''};
  let j;try{j=await c.liveStart(Object.assign({title:v('#lv-n'),kind:v('#lv-k')||'hot',site:v('#lv-s'),open:true},o||{}))}catch(e){j={error:String(e&&e.message||e)}}
  ST.starting=false;ST.smsg=j.ok?'«'+j.title+'» läuft. Für lückenlose Übertragung Seite offen und Bildschirm an lassen (iPhone: kein Hintergrund-GPS im Browser).':j.error;draw();return j}
async function end(){const c=C();if(!c||!c.liveEnd||!confirm('Fahrt beenden? Danach nimmt sie keine Punkte mehr an.'))return;const j=await c.liveEnd();ST.smsg=j.ok?'Fahrt beendet.':j.error;draw()}
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;
  if(t.closest('#lv-go')){start();return}if(t.closest('#lv-end')){end();return}if(t.closest('#lv-ck')){const c=C();if(c&&c.open)c.open('');return}
  if(t.closest('#lv-link')){const c=C();if(c&&c.liveLink)c.liveLink().then(r=>{ST.smsg=r.ok?(r.shared?'Link geteilt.':'Link kopiert: '+r.url):r.error;draw()});return}
  if(t.closest('#tabs button[data-tab="live"]'))setTimeout(show,50)});
/* ---------- Benachrichtigung «Freund ist live» (Web Push, Opt-in je Gerät) ---------- */
const PU={j:null,sub:null,msg:''};
const u8=s=>Uint8Array.from(atob(String(s).replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((String(s).length+3)%4)),c=>c.charCodeAt(0));
async function pushSub(){try{if(!('serviceWorker' in navigator)||!('PushManager' in root))return null;const reg=await navigator.serviceWorker.getRegistration();return reg?await reg.pushManager.getSubscription():null}catch(e){return null}}
async function pushLoad(){try{PU.j=await get('/api/track/push');PU.sub=await pushSub();
    /* Abo still abgleichen: alter Schlüssel oder vom Pushdienst abgelehnt → neu abonnieren (nur mit erteilter Erlaubnis) */
    if(PU.j&&PU.j.pub&&root.Notification&&Notification.permission==='granted'&&((PU.sub&&!root.BWTK.sameKey(PU.sub,PU.j.pub))||PU.j.stale)){const r=await root.BWTK.pushEnsure(PU.j.pub,{stale:PU.j.stale,post:post2});if(r.ok){PU.j.stale=false;PU.sub=await pushSub();if(r.renewed)PU.msg=whyV('renewed')}}}catch(e){PU.j=null}pushDraw()}
function pushDraw(){const el=$('#lv-push');if(!el)return;const j=PU.j;if(!j||j.error){el.innerHTML=j&&j.code&&j.code!=='track'?'<p class="note">'+esc(whyV(j))+'</p>':'';return}
  const ios=/iPhone|iPad/.test(navigator.userAgent||''),standalone=root.matchMedia&&matchMedia('(display-mode: standalone)').matches,can='PushManager' in root&&'serviceWorker' in navigator;
  el.innerHTML='<b>Benachrichtigungen</b> <span class="note" title="Favoriten setzt du mit dem Stern ☆ in «Fahrt verfolgen».">ⓘ</span>'+(j.ready?'<label class="chk"><input type="checkbox" id="pu-dev"'+(PU.sub?' checked':'')+(can?'':' disabled')+'> Auf diesem Gerät</label>':'')+
    (j.mailReady?'<label class="chk"><input type="checkbox" id="pu-mail"'+(j.mail?' checked':'')+'> E-Mail, wenn kein Gerät erreichbar ist</label>':'')+(ios&&!standalone?'<p class="note">iPhone: nur mit der App auf dem Home-Bildschirm (iOS 16.4+).</p>':'')+(PU.msg?'<p class="note">'+esc(PU.msg)+'</p>':'')}
document.addEventListener('change',async e=>{const t=e.target;if(!t)return;
  if(t.id==='pu-dev'){try{if(t.checked){const r=await root.BWTK.pushEnsure(PU.j&&PU.j.pub,{ask:true,stale:PU.j&&PU.j.stale,post:post2});if(!r.ok){PU.msg=whyV(r.code);t.checked=false;return pushDraw()}PU.msg=r.renewed?whyV('renewed'):'Dieses Gerät wird benachrichtigt.'}
    else{const sub=await pushSub();if(sub){await post2({action:'unsub',endpoint:sub.endpoint});await sub.unsubscribe()}PU.msg='Dieses Gerät ist abgemeldet.'}}catch(err){PU.msg=whyV(err&&err.name==='TypeError'?'net':'subfail')}pushLoad();return}
  if(t.id==='pu-mail'){await post2({action:'mail',on:t.checked});pushLoad();return}
});
const post2=async b=>{const r=await fetch('/api/track/push',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});return r.json().catch(()=>({code:r.status>=500?'store':'other'}))};

/* «Fahrt starten» aus «Meine Fahrten»: /#livestart=<gespeicherte Fahrt> */
async function fromLink(n){const m=/[#&]livestart=([a-f0-9]+)/.exec(location.hash);if(!m)return;if(!ok()){if((n||0)<12)setTimeout(()=>fromLink((n||0)+1),800);return}
  history.replaceState(null,'',location.pathname+'#live');const b=$('#tabs button[data-tab="live"]');if(b)b.click();
  try{const j=await get('/api/trips'),t=(j.trips||[]).find(x=>x.id===m[1]);if(!t){ST.smsg='Gespeicherte Fahrt nicht gefunden.';draw();return}
    let path=[];try{const vs=t.vers&&t.vers.length?t.vers:[];path=root.BWP.dec((vs.length&&vs[vs.length-1].path)||t.path)}catch(e){}
    await start({title:t.title,kind:t.kind,site:t.site&&t.site.n||'',trip:t.id,plan:path.map(pt)})}catch(e){ST.smsg='Server nicht erreichbar';draw()}}
/* roter Hinweis am Reiter, solange irgendeine Fahrt live ist (Abruf beim Start und alle 30 s; der Service Worker cacht /api/track nicht) */
async function beacon(){if(!ok())return;let n=0,j={};try{j=await get('/api/track?live=1');n=+j.live||0}catch(e){return}const b=$('#tabs button[data-tab="live"]');if(b){b.classList.toggle('lv-on',n>0);b.title=n>0?(n===1?'Eine Fahrt ist gerade live':n+' Fahrten sind gerade live'):''}ST.liveN=n;ST.who=j.who||[];if(b&&n>0)b.title=(ST.who.map(w=>w.pilot+' ('+(w.type==='gas'?'Gas':'Heissluft')+')').join(', ')||'')+' – live'}
let BEAT=null;
function gate(n){const b=$('#tabs button[data-tab="live"]');if(!b)return;if(ok()){b.hidden=false;const s=$('#t-live');if(s&&!s.hidden)show();fromLink(0);beacon();if(!BEAT)BEAT=setInterval(beacon,30000)}else if((n||0)<10)setTimeout(()=>gate((n||0)+1),1500)}
setTimeout(()=>gate(0),1200);
root.BWLV={pushLoad,PU,beacon,liveFactors,blend,start,end,run,finish,anaOf,lands,learn,learnFrom,mstat,fnOf,loadModels,models,recalc,fromTrip,fromPlan,fromCalc,source,show,draw,ST};
})();
