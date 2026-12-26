/* Balloon Manager – Cockpit: Vollbild-Anzeige in der Luft mit dem GPS des Geräts. Gestartet am Fahrtag aus «Meine Fahrten» (meine.js) oder als «Cockpit ohne Plan»;
   vor dem Start eine kurze Liste (Briefing, Gas/Ballast, Crew-Link, Checklisten), Aufzeichnung erst beim Abheben, Landung → «Fahrt beenden?», «Neu planen in der Luft».
   Instrumente (Höhe, Steigen, Fahrt, Kurs, Fahrzeit, Strecke), Soll/Ist gegen die geplante Fahrt, Karte mit Spur und Vorausblick,
   Aufzeichnung (GPX, Liste bwTracks) und IST-Wind aus der Drift des Ballons im Vergleich zum Modellwind.
   Die Rechenlogik steht als reine Funktionen in window.BWC (Test: test/t_cockpit.js); die Oberfläche entsteht erst beim Öffnen. */
(function(){
'use strict';
const root=typeof window!=='undefined'?window:globalThis;
/* Live-Meldungen: Code vom Server → verständlicher Grund (track.js BWTK.why), sonst der Text des Servers */
const whyL=(j,f)=>{try{if(root.BWTK&&root.BWTK.why&&j&&(j.code||j.reason))return root.BWTK.why(j)}catch(e){}return(j&&j.reason)||f};
const RAD=Math.PI/180,M_DEG=111320,FT=0.3048;

/* ---------- reine Rechenfunktionen ---------- */
/* Winkel auf −180…+180 (z. B. Richtungsdifferenz über 0/360° hinweg) */
const angN=d=>((d%360)+540)%360-180;
/* Kurs wohin (0 = Nord, 90 = Ost) aus u (Ost) und v (Nord) – gleiche Konvention wie B.heading */
const hdg=(u,v)=>(Math.atan2(u,v)/RAD+360)%360;
/* lokale Ebene um (lat0, lon0): Meter nach Osten und Norden (wie B.advance) */
function enu(lat0,lon0,lat,lon){return[(lon-lon0)*M_DEG*Math.cos((lat0+lat)/2*RAD),(lat-lat0)*M_DEG]}
const distM=(a,b)=>{const p=enu(a.lat,a.lon,b.lat,b.lon);return Math.hypot(p[0],p[1])};
const median=a=>{if(!a.length)return null;const s=a.slice().sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
const altOf=p=>p.alt!=null?p.alt:p.ft!=null?p.ft*FT:null;

/* Güte einer Windmessung (0…1). Ein Ballon zeigt den Wind nur, wenn er mit der Luft im Gleichgewicht fährt. Was das stört:
   1. Steigen/Sinken: bis 1 m/s ohne Abzug, bis 2.5 m/s leichter Abzug (auf 0.5), darüber zählt die Messung kaum noch (Angabe David:
      alles über 2.5 m/s verfälscht Richtung und Tempo). Grund: der Ballon bringt den Schwung der Schicht mit, aus der er kommt.
   2. Änderung des Steigens im Fenster (Brennen, Ventil): der Ballon ist gerade nicht im Gleichgewicht.
   3. Beschleunigen oder Drehen im Fenster (erste gegen zweite Hälfte): er passt sich noch an einen neuen Wind an.
   4. GPS-Genauigkeit im Verhältnis zum Weg im Fenster.
   5. Höhenspanne im Fenster: je mehr Höhe, desto weniger eindeutig das Band. */
const VS_OK=1,VS_LIM=2.5,LAG_S=12;
function vsFactor(vs){const a=Math.abs(vs||0);return a<=VS_OK?1:a<=VS_LIM?1-0.5*(a-VS_OK)/(VS_LIM-VS_OK):Math.max(0.05,0.5*Math.exp(-(a-VS_LIM)/0.6))}
function sampleQ(x){const sp=Math.max(1.5,x.sp||0),f1=vsFactor(x.vs),f2=1/(1+Math.pow((x.dvs||0)/1.5,2)),f3=1/(1+Math.pow((x.dv||0)/Math.max(1.5,0.35*sp),2)),
    sv=x.acc!=null&&x.d>0?1.414*x.acc/x.d:0,f4=1/(1+Math.pow(sv/Math.max(1,0.5*sp),2)),f5=x.dz!=null?1/(1+Math.pow(x.dz/200,2)):1;
  return{w:Math.max(0.02,f1*f2*f3*f4*f5),f:[f1,f2,f3,f4,f5]}}
/* Wind aus der Drift: Fixe [{lat,lon,t(ms),alt,acc}] zeitlich sortiert → Fenster von min…max s (Ziel ~60 s), je Fenster u,v (m/s), Höhe und Güte w.
   Die Höhe wird um den Nachlauf korrigiert: beim Steigen trägt der Ballon noch den Wind von weiter unten (z − vs·12 s), beim Sinken umgekehrt.
   Fenster, in denen der Ballon mehr als maxDz Meter steigt oder sinkt, zählen nicht (die Höhe wäre nicht eindeutig). */
function windSamples(fx,o){o=Object.assign({min:40,max:90,target:60,maxDz:250},o);const out=[];let j=0;
  for(let i=1;i<fx.length;i++){const dt=(fx[i].t-fx[j].t)/1000;if(dt<o.target)continue;let k=i;
    if(dt>o.max){const d2=(fx[i-1].t-fx[j].t)/1000;if(i-1>j&&d2>=o.min)k=i-1;else{j=i;continue}}
    const a=fx[j],b=fx[k],d=(b.t-a.t)/1000,p=enu(a.lat,a.lon,b.lat,b.lon);let zs=0,zn=0,lo=Infinity,hi=-Infinity,acc=0,an=0;
    for(let q=j;q<=k;q++){const z=fx[q].alt;if(z!=null&&isFinite(z)){zs+=z;zn++;lo=Math.min(lo,z);hi=Math.max(hi,z)}if(fx[q].acc!=null&&isFinite(fx[q].acc)){acc+=fx[q].acc;an++}}
    if(!zn||hi-lo<=o.maxDz){const u=p[0]/d,v=p[1]/d;let m=j;const tm=(a.t+b.t)/2;while(m<k&&fx[m].t<tm)m++;const c=fx[m];
      let vs=0,dvs=0,dv=0;const za=a.alt,zb=b.alt,zc=c.alt,ok=z=>z!=null&&isFinite(z);if(ok(za)&&ok(zb))vs=(zb-za)/d;
      if(m>j&&m<k){const d1=(c.t-a.t)/1000,d2=(b.t-c.t)/1000,p1=enu(a.lat,a.lon,c.lat,c.lon),p2=enu(c.lat,c.lon,b.lat,b.lon);dv=Math.hypot(p2[0]/d2-p1[0]/d1,p2[1]/d2-p1[1]/d1);if(ok(za)&&ok(zb)&&ok(zc))dvs=Math.abs((zb-zc)/d2-(zc-za)/d1)}
      const zr=zn?zs/zn:null,sp=Math.hypot(u,v),g=sampleQ({vs,dvs,dv,sp,d,dz:zn?hi-lo:null,acc:an?acc/an:null});
      out.push({t:b.t,t0:a.t,u,v,z:zr!=null?zr-vs*LAG_S:null,zRaw:zr,dz:zn?hi-lo:null,vs,dv,w:g.w,qf:g.f,fast:Math.abs(vs)>VS_LIM})}
    j=k;i=k}
  return out}
/* Höhenbänder (100 m, m ü. M.): gewichtetes Mittel nach Güte; altes Gewicht klingt mit der Zeit ab (tau 10 min), damit frische Messungen mehr zählen.
   b.w = angesammeltes Gewicht, b.q = Güte 0…1 für Anzeige und Korrektur, b.vs = Steigen der stärksten Messung */
function bandAdd(bands,s,o){if(!s||s.z==null||!isFinite(s.z))return null;const tau=(o&&o.tau)||600000,k=Math.floor(s.z/100)*100,w=s.w!=null?s.w:1;let b=bands[k];
  if(!b){b=bands[k]={z:k,u:s.u,v:s.v,zm:s.z,t:s.t,t0:s.t,n:1,w,q:Math.min(1,w),vs:s.vs||0};return b}
  const we=b.w!=null?b.w*Math.exp(-Math.max(0,s.t-b.t)/tau):0,a=w/(we+w);b.u+=a*(s.u-b.u);b.v+=a*(s.v-b.v);b.zm+=a*(s.z-b.zm);if(a>=0.5)b.vs=s.vs||0;
  b.w=Math.min(3,we+w);b.q=Math.min(1,b.w);b.t=Math.max(b.t,s.t);b.n++;return b}
/* Ampel der Abweichung: Richtung nur, wenn es überhaupt Wind hat */
function devLevel(dd,dk,sp){const a=sp>=1.5?Math.abs(dd):0,k=Math.abs(dk);return a>=30||k>=10?2:a>=15||k>=5?1:0}
/* Vergleich je Band: modelFn(z,band) → [u,v] m/s oder null */
function compare(bands,modelFn,now){const rows=[];
  for(const key of Object.keys(bands)){const b=bands[key],is={u:b.u,v:b.v,sp:Math.hypot(b.u,b.v)};is.hd=hdg(b.u,b.v);is.kmh=is.sp*3.6;
    let m=null;try{const w=modelFn?modelFn(b.zm!=null?b.zm:b.z+50,b):null;if(w&&isFinite(w[0])&&isFinite(w[1]))m={u:w[0],v:w[1],sp:Math.hypot(w[0],w[1]),hd:hdg(w[0],w[1])}}catch(e){m=null}
    if(m)m.kmh=m.sp*3.6;const dd=m?angN(is.hd-m.hd):null,dk=m?is.kmh-m.kmh:null;
    rows.push({z:b.z,zm:b.zm,n:b.n,q:b.q!=null?b.q:1,vs:b.vs||0,t:b.t,age:(now-b.t)/60000,ist:is,mod:m,dd,dk,lv:m?devLevel(dd,dk,Math.min(is.sp,m.sp)):null})}
  return rows.sort((a,b)=>b.z-a.z)}
/* Korrektur für das Modell: k = gewichteter Median IST/Modell-Tempo, dd = gewichteter Median der Richtungsdifferenz (im Uhrzeigersinn positiv,
   wie windF in core.js). Gewicht = Güte des Bands × Frische. Nur Bänder mit genug Wind (beide ≥ minMs), frisch (≤ maxAge min) und Güte ≥ minQ –
   Messungen aus starkem Steigen/Sinken (> 2.5 m/s) fallen so heraus. */
function wMedian(v,w){const o=v.map((x,i)=>[x,w[i]]).sort((a,b)=>a[0]-b[0]),tot=o.reduce((q,x)=>q+x[1],0);let c=0;for(let i=0;i<o.length;i++){c+=o[i][1];if(c>=tot/2-1e-12){if(Math.abs(c-tot/2)<1e-9&&i+1<o.length)return(o[i][0]+o[i+1][0])/2;return o[i][0]}}return o.length?o[o.length-1][0]:null}
function corrFrom(rows,o){o=Object.assign({minMs:1.5,maxAge:60,minQ:0.3},o);const c=rows.filter(r=>r.mod&&r.ist.sp>=o.minMs&&r.mod.sp>=o.minMs&&r.age<=o.maxAge),u=c.filter(r=>(r.q==null?1:r.q)>=o.minQ);if(!u.length)return null;
  const w=u.map(r=>(r.q==null?1:r.q)*Math.exp(-Math.max(0,r.age)/30)),k=wMedian(u.map(r=>r.ist.sp/r.mod.sp),w),dd=wMedian(u.map(r=>r.dd),w);
  return{k:Math.min(3,Math.max(0.3,k)),dd,n:u.length,skip:c.length-u.length,span:Math.max(...u.map(r=>r.age))}}
function corrText(c){if(!c)return'Noch keine Korrektur: es braucht frische, ruhige Messungen (Steigen/Sinken unter 2.5 m/s) mit mindestens 1.5 m/s Wind in Bändern, für die das Modell Wind hat.';
  const a=Math.round(Math.abs(c.dd)),p=Math.round(Math.abs(c.k-1)*100),src=' (aus '+c.n+(c.n===1?' Höhenband':' Höhenbändern')+' der letzten '+Math.max(1,Math.ceil(c.span))+' min)';
  const dir=a<3?'Wind kommt wie im Modell':'Wind dreht '+a+'° '+(c.dd>0?'rechts':'links')+' vom Modell',sp=p<5?'ist gleich stark':'ist '+p+' % '+(c.k>1?'stärker':'schwächer');
  return dir+' und '+sp+src+'.'+(c.skip?' '+c.skip+(c.skip===1?' Band':' Bänder')+' nicht gewertet (unsicher, z. B. starkes Steigen oder Sinken).':'')}
/* Querabstand zur geplanten Bahn: nächster Punkt auf dem Polygonzug; side 'links'/'rechts' in Fahrtrichtung, sgn +1 = rechts.
   Dazu Soll-Höhe und Soll-Zeit an dieser Stelle (linear zwischen den Bahnpunkten) */
function crossTrack(path,lat,lon){if(!path||path.length<2)return null;let best=null;
  for(let i=1;i<path.length;i++){const A=path[i-1],Bp=path[i],b=enu(lat,lon,Bp.lat,Bp.lon),a=enu(lat,lon,A.lat,A.lon),dx=b[0]-a[0],dy=b[1]-a[1],L2=dx*dx+dy*dy;
    let f=L2>0?((-a[0])*dx+(-a[1])*dy)/L2:0;const raw=f;f=Math.max(0,Math.min(1,f));const qx=a[0]+f*dx,qy=a[1]+f*dy,d=Math.hypot(qx,qy);
    if(!best||d<best.dm-1e-9){const cr=dx*(-a[1])-dy*(-a[0]);/* > 0: Punkt links der Richtung A→B */
      const za=altOf(A),zb=altOf(Bp);best={dm:d,i,f,raw,cr,alt:za!=null&&zb!=null?za+f*(zb-za):za!=null?za:zb,t:A.t!=null&&Bp.t!=null?A.t+f*(Bp.t-A.t):null}}}
  const sgn=best.cr>0?-1:best.cr<0?1:0;const off=(best.i===1&&best.raw<0)||(best.i===path.length-1&&best.raw>1);
  return{d:best.dm/1000,side:sgn<0?'links':sgn>0?'rechts':'auf der Bahn',sgn,alt:best.alt,t:best.t,i:best.i,f:best.f,off}}
/* Steigen/Sinken in m/s: Regression der Höhe über die letzten win ms */
function vario(fx,win){win=win||10000;const z=fx.filter(p=>p.alt!=null&&isFinite(p.alt));if(z.length<2)return null;const t1=z[z.length-1].t,u=z.filter(p=>p.t>=t1-win);
  if(u.length<2||(t1-u[0].t)<3000)return null;const n=u.length,mt=u.reduce((s,p)=>s+p.t,0)/n,mz=u.reduce((s,p)=>s+p.alt,0)/n;let sxy=0,sxx=0;
  for(const p of u){sxy+=(p.t-mt)*(p.alt-mz);sxx+=(p.t-mt)**2}return sxx>0?sxy/sxx*1000:null}
/* Fahrt (km/h) und Kurs (wohin) aus den Fixen der letzten win ms */
function motion(fx,win){win=win||15000;if(fx.length<2)return null;const e=fx[fx.length-1];let a=null;for(const p of fx)if(p.t>=e.t-win){a=p;break}
  if(!a||a===e||e.t-a.t<3000)return null;const p=enu(a.lat,a.lon,e.lat,e.lon),dt=(e.t-a.t)/1000,u=p[0]/dt,v=p[1]/dt,sp=Math.hypot(u,v);
  return{u,v,kmh:sp*3.6,hd:sp>0.3?hdg(u,v):null}}
/* Aufzeichnung: höchstens alle 3 s einen Punkt, und nur wenn er sich mindestens 15 m (oder 5 m in der Höhe) bewegt hat – spätestens alle 30 s */
function recKeep(last,f){if(!last)return true;const dt=f.t-last.t;if(dt<3000)return false;if(dt>=30000)return true;
  return distM(last,f)>=15||(f.alt!=null&&last.alt!=null&&Math.abs(f.alt-last.alt)>=5)}
function trackStats(pts){let d=0,mx=null;for(let i=0;i<pts.length;i++){if(i)d+=distM(pts[i-1],pts[i]);const z=pts[i].alt;if(z!=null&&isFinite(z))mx=mx==null?z:Math.max(mx,z)}return{dist:d/1000,maxAlt:mx}}
/* auf höchstens max Punkte ausdünnen, Anfang und Ende bleiben */
function thin(pts,max){if(pts.length<=max)return pts.slice();const out=[],st=(pts.length-1)/(max-1);for(let i=0;i<max;i++)out.push(pts[Math.round(i*st)]);return out}
/* Vorausblick mit dem aktuellen Kurs: Punkte nach mins Minuten */
function ahead(lat,lon,u,v,mins){return mins.map(m=>{const la=lat+v*m*60/M_DEG;return{lat:la,lon:lon+u*m*60/(M_DEG*Math.cos((lat+la)/2*RAD)),min:m}})}
/* Live senden: Punkt für die Warteschlange (höchstens alle 2 s) und Quittung des Servers (alles bis Laufnummer seq ist angekommen) */
function livePt(f,mo,vz,seq){const p={seq,t:Math.round(f.t),lat:+f.lat.toFixed(6),lon:+f.lon.toFixed(6)};if(f.alt!=null)p.alt=Math.round(f.alt*10)/10;if(mo&&mo.kmh!=null)p.speed_kmh=Math.round(mo.kmh*10)/10;
  if(mo&&mo.hd!=null)p.course=Math.round(mo.hd);if(vz!=null)p.vario_ms=Math.round(vz*100)/100;if(f.acc!=null)p.accuracy=Math.round(f.acc);if(f.bat!=null)p.battery=f.bat;return p}
const liveKeep=(q,f)=>{const l=q[q.length-1];return!l||f.t-l.t>=2000};
function liveAck(q,seq){return q.filter(p=>p.seq>seq)}
/* Warteschlange begrenzen: bei sehr langer Funkstille zuerst jeden zweiten alten Punkt weglassen, Anfang und Ende bleiben */
function liveCap(q,max){if(q.length<=max)return q;const h=q.length-Math.floor(max/2),old=q.slice(0,h).filter((p,i)=>i%2===0);return liveCap(old.concat(q.slice(h)),max)}
/* ---------- Abheben und Landen erkennen (Auftrag David 16.12.2026: Aufzeichnung erst beim Abheben, Landung → Frage «Fahrt beenden?») ----------
   Schwellen je Ballonart, im Cockpit unter «Erkennung» änderbar (bwCockpit.air). Begründung:
   Abheben – (a) Höhe mindestens dz über dem Boden UND Steigen ≥ vz (über ~10 s): ein Ballon steigt beim Start deutlich (Heissluft meist 1–3 m/s), am Boden
   schwankt die GPS-Höhe aber um ±5–15 m – darum 25 m (Gas 40 m) statt weniger, und erst das Steigen zusammen mit der Höhe zählt;
   (b) oder Höhe mindestens 2·dz über dem Boden (sehr langsamer Start); (c) oder Fahrt ≥ spd km/h über spdT s und dabei mindestens spdDz über dem Boden:
   der Wind nimmt den Ballon gleich mit, wer am Boden geht oder fährt, bleibt in der Höhe. Ohne GPS-Höhe nur (c) ohne Höhenbedingung.
   Der Boden ist der kleinste 30-s-Median der Höhe seit «Bereit». Punkte mit GPS-Genauigkeit schlechter als acc m zählen nicht.
   Aufgezeichnet wird ab dem letzten Punkt am Boden (aus dem Puffer der letzten 5 min) – auch wenn die Erkennung erst nach einer Minute anspricht, fehlt nichts.
   Landung – still über land.t s: Weg < land.d m, Höhenspanne < land.dz m; gleiche Werte wie die Landeerkennung des Trackings (docs/live-ablauf.md:
   Heissluft 3 min/100 m/15 m, Gas 5 min/150 m/20 m). Dann nur die Frage «Fahrt beenden?», nie automatisch. */
const AIR0={hot:{dz:25,vz:0.5,spd:5,spdT:60,spdDz:10,acc:50,land:{t:180,d:100,dz:15}},gas:{dz:40,vz:0.4,spd:5,spdT:60,spdDz:15,acc:50,land:{t:300,d:150,dz:20}}};
function airCfg(kind,o){const b=AIR0[kind==='gas'?'gas':'hot'];o=o&&typeof o==='object'?o:{};const num=(v,d)=>v!=null&&v!==''&&isFinite(+v)&&+v>0?+v:d;
  const L=o.land||{};return{dz:num(o.dz,b.dz),vz:num(o.vz,b.vz),spd:num(o.spd,b.spd),spdT:num(o.spdT,b.spdT),spdDz:num(o.spdDz,b.spdDz),acc:num(o.acc,b.acc),land:{t:num(L.t,b.land.t),d:num(L.d,b.land.d),dz:num(L.dz,b.land.dz)}}}
const goodFx=(fx,c)=>fx.filter(p=>p&&!(p.acc>c.acc));
function zMed(fx,t1,win){const z=fx.filter(p=>p.t>=t1-win&&p.t<=t1&&p.alt!=null&&isFinite(p.alt));if(z.length<3||z[z.length-1].t-z[0].t<win/3)return null;return median(z.map(p=>p.alt))}
/* Bodenhöhe nachführen: kleinster 30-s-Median (am Boden kann die GPS-Höhe nur durch Rauschen tiefer liegen, nie durch Abheben) */
function groundOf(fx,prev,c){c=c||AIR0.hot;const g=goodFx(fx,c);if(!g.length)return prev==null?null:prev;const m=zMed(g,g[g.length-1].t,30000);if(m==null)return prev==null?null:prev;return prev==null?m:Math.min(prev,m)}
function liftoff(fx,base,c){c=c||AIR0.hot;const g=goodFx(fx,c);if(g.length<2)return null;const e=g[g.length-1];
  const z=zMed(g,e.t,10000),vz=vario(g,10000),hasZ=base!=null&&z!=null;let a=null;for(const p of g)if(p.t>=e.t-c.spdT*1000){a=p;break}
  const sp=a&&a!==e&&e.t-a.t>=0.8*c.spdT*1000?distM(a,e)/((e.t-a.t)/1000)*3.6:null;let why=null;
  if(hasZ&&z-base>=c.dz&&vz!=null&&vz>=c.vz)why='steigen';else if(hasZ&&z-base>=2*c.dz)why='hoehe';else if(sp!=null&&sp>=c.spd&&(hasZ?z-base>=c.spdDz:z==null))why='fahrt';
  if(!why)return null;let t0=a?a.t:g[0].t;if(hasZ){t0=g[0].t;for(let i=g.length-1;i>=0;i--){const q=g[i];if(q.alt!=null&&q.alt<=base+5){t0=q.t;break}}}
  return{why,t0,dz:hasZ?z-base:null,vz,kmh:sp}}
function landed(fx,c){c=c||AIR0.hot;const L=c.land,g=goodFx(fx,c);if(g.length<3)return false;const e=g[g.length-1],w=g.filter(p=>p.t>=e.t-L.t*1000);
  if(!w.length||e.t-w[0].t<L.t*1000*0.9)return false;let dm=0,lo=Infinity,hi=-Infinity;for(const p of w){dm=Math.max(dm,distM(p,e));if(p.alt!=null&&isFinite(p.alt)){lo=Math.min(lo,p.alt);hi=Math.max(hi,p.alt)}}
  return dm<L.d&&(hi<lo||hi-lo<L.dz)}
/* Hintergrund: wie lange fehlte das GPS? → Hinweis beim Zurückkommen (ab 15 s) */
function gapTxt(hidAt,now,lastFixT){if(!hidAt)return'';const g=now-hidAt;if(g<15000)return'';const m=Math.round(g/60000),gs=m<1?Math.round(g/1000)+' s':m+' min';
  return'Die App war '+gs+' im Hintergrund – in dieser Zeit hat das Handy keine Position aufgezeichnet'+(lastFixT&&now-lastFixT>30000?' (letzter GPS-Punkt vor '+(Math.round((now-lastFixT)/60000)||1)+' min)':'')+'. Die Spur hat dort eine Lücke. Cockpit offen und Bildschirm an lassen.'}
/* Spur kompakt für das Konto (functions/api/trips.js «flown»): erster Punkt absolut, dann Differenzen «lat,lon,t,alt;…» in 1e-5°, s, m; höchstens 800 Punkte */
function encTrk(pts){const P=thin((pts||[]).filter(p=>p&&isFinite(p.lat)&&isFinite(p.lon)&&isFinite(p.t)),800);let a=[0,0,0,0];return P.map(p=>{const v=[Math.round(p.lat*1e5),Math.round(p.lon*1e5),Math.round(p.t/1000),Math.round(p.alt!=null&&isFinite(p.alt)?p.alt:0)],d=v.map((x,i)=>x-a[i]);a=v;return d.join(',')}).join(';')}
function decTrk(s){const out=[];if(!s||typeof s!=='string')return out;let a=[0,0,0,0];for(const q of s.split(';')){const d=q.split(',').map(Number);if(d.length!==4||d.some(x=>!isFinite(x)))return[];a=a.map((x,i)=>x+d[i]);out.push({lat:a[0]/1e5,lon:a[1]/1e5,t:a[2]*1000,alt:a[3]})}return out}
root.BWC={lay:()=>layCk(),livePt,liveKeep,liveAck,liveCap,vsFactor,sampleQ,wMedian,angN,hdg,enu,median,windSamples,bandAdd,devLevel,compare,corrFrom,corrText,crossTrack,vario,motion,recKeep,trackStats,thin,ahead,encTrk,decTrk,AIR0,airCfg,groundOf,liftoff,landed,gapTxt};

/* ---------- Oberfläche ---------- */
if(typeof document==='undefined'||typeof document.createElement!=='function'||typeof document.addEventListener!=='function')return;
const $=s=>document.querySelector(s),B=()=>root.B,W=()=>root.BW||{};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LLV='bwLive',LSK='bwCockpit',LTR='bwTracks',LOFF='bwCockpitOff',PL=[1000,950,925,900,850,800,700,600,500];
const ls={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}};
const nf=(v,n)=>v==null||!isFinite(v)?'–':(+v).toLocaleString('de-CH',{minimumFractionDigits:n||0,maximumFractionDigits:n||0});
const sg=(v,n)=>{if(v==null||!isFinite(v))return'–';const r=+Math.abs(v).toFixed(n||0);return(r===0?'±':v>0?'+':'−')+nf(r,n)};
const d3=v=>v==null?'–':String(Math.round(v)%360).padStart(3,'0')+'°';
const hmm=ms=>{const m=Math.max(0,Math.floor(ms/60000));return Math.floor(m/60)+':'+String(m%60).padStart(2,'0')};
/* Uhrzeiten in der Ortszeit des Startorts der geplanten Fahrt bzw. UTC (core.js) */
const cz=()=>{const b=window.B;return b&&b.zoneOf&&S.plan?b.zoneOf(S.plan.src||S.plan):null};
const clk=t=>{const b=window.B;if(b&&b.zhm)return b.zhm(t,cz());const d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const cday=t=>{const b=window.B;return b&&b.zfmt?b.zfmt(t,{day:'2-digit',month:'2-digit',year:'numeric'},cz()):new Date(t).toLocaleDateString('de-CH')};
const kindOf=sel=>sel==='#g-detail'?'gas':(sel==='#e-detail'||sel==='#e-detail2')?'eco':'hot';
const TAB={gas:'gas',hot:'weit',eco:'eco'};

const S={open:false,sel:null,kind:'hot',plan:null,watch:null,fix:null,fx:[],wbuf:[],bands:{},rec:null,last:null,off:+ls.get(LOFF,0)||0,follow:true,
  F:null,Fc:null,Ft:0,Ferr:'',FerrT:0,Fbusy:false,err:'',wake:null,wakeTxt:'',tick:null,map:null,fitted:false,mapT:0,msg:'',saveT:0,
  arm:false,base:null,trip:null,chk:{},land:{ask:false,no:0},gap:'',hidAt:0,rp:{busy:false,msg:'',res:null,edit:false},airO:{},done:null};
{const o=ls.get(LSK,null);if(o){if(o.rec&&o.rec.on&&Array.isArray(o.rec.pts))S.rec=o.rec;if(o.bands&&typeof o.bands==='object'){const now=Date.now();for(const k in o.bands){const b=o.bands[k];if(b&&now-b.t<3*36e5)S.bands[k]=b}}
  if(o.plan&&o.plan.path)S.plan=o.plan;if(o.kind)S.kind=o.kind;if(o.sel)S.sel=o.sel;if(o.follow===false)S.follow=false;
  if(o.air&&typeof o.air==='object')S.airO=o.air;if(o.arm&&o.armT&&Date.now()-o.armT<12*36e5){S.arm=true;S.base=o.base!=null?o.base:null}if(o.trip&&typeof o.trip==='object')S.trip=o.trip;if(o.chk&&typeof o.chk==='object')S.chk=o.chk}}
/* nur am Gerät: Aufzeichnung, Wind-Bänder, Plan der laufenden Fahrt, Bereitschaft (arm) und Startliste; die Crew steht nie hier */
function save(){S.saveT=Date.now();const keep=(S.rec&&S.rec.on)||S.arm;ls.set(LSK,{rec:S.rec,bands:S.bands,plan:keep?S.plan:null,kind:S.kind,sel:S.sel,follow:S.follow,air:S.airO,arm:S.arm,armT:S.arm?(S.armT||(S.armT=Date.now())):0,base:S.base,trip:keep?S.trip:null,chk:S.chk})}
const cfg=()=>airCfg(S.kind,S.airO);

function planOf(sel){const F=root.BWF;if(!F||!F.DETget)return null;let r=F.DETget(sel);if(!r&&sel==='#e-detail2')r=F.DETget('#e-detail');if(!r||!r.path||r.path.length<2)return null;
  return{title:r.title||'Geplante Fahrt',kind:r.kind,site:r.site&&r.site.n,path:thin(r.path,600).map(p=>({lat:+p.lat,lon:+p.lon,t:p.t,alt:altOf(p)}))}}

function build(){let ov=$('#cockpit');if(ov)return ov;ov=document.createElement('div');ov.id='cockpit';ov.hidden=true;ov.setAttribute('role','dialog');ov.setAttribute('aria-label','Cockpit');
  ov.innerHTML='<div class="ck-top"><b>Cockpit</b><span class="ck-ttl" id="ck-ttl"></span><button type="button" class="ck-x" data-ck="close" aria-label="Cockpit schliessen">✕</button></div>'+
    '<div class="ck-gps" id="ck-gps"></div>'+
    '<div class="ck-gap" id="ck-gap" hidden></div><div class="ck-recst" id="ck-recst"></div><div class="ck-land" id="ck-land" hidden></div><div class="ck-pre" id="ck-pre"></div>'+
    '<div class="ck-tiles" id="ck-tiles"></div>'+
    '<div class="ck-plan" id="ck-plan"></div>'+
    '<div class="ck-btns" id="ck-btns"></div>'+
    '<div class="ck-msg" id="ck-msg" aria-live="polite"></div><div class="ck-live" id="ck-live" hidden></div>'+
    '<div class="ck-mapw"><div id="ck-map"></div></div>'+
    '<div class="ck-sec" id="ck-rp"></div>'+
    '<div class="ck-sec" id="ck-wind"></div>'+
    '<div class="ck-sec" id="ck-lay"></div>'+
    '<div class="ck-sec" id="ck-trk"></div><div class="ck-sec" id="ck-air"></div>'+
    '<p class="ck-note">Planungshilfe – die Entscheidung liegt beim Piloten.</p>';
  document.body.appendChild(ov);
  ov.addEventListener('click',onClick);ov.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset)return;if(t.dataset.ck==='follow'){S.follow=!!t.checked;save();drawMap(true)}
    if(t.dataset.ckchk){S.chk[t.dataset.ckchk]=!!t.checked;save();preKey='';render()}});
  ov.addEventListener('input',e=>{const t=e.target;if(!t||!t.dataset)return;if(t.dataset.ckrp)S.rp.edit=true;
    if(t.dataset.ckgas!=null){const v=t.value===''?null:+t.value;S.chk.gasv=v;S.chk.gas=v!=null&&v>0;const P=root.BWP;if(P&&P.rpKeep&&v!=null)P.rpKeep(S.kind,S.kind==='gas'?{bal:v}:{fuel:v});save();const c=$('[data-ckchk="gas"]');if(c)c.checked=!!S.chk.gas}});
  ov.addEventListener('toggle',e=>{const d=e.target;if(d&&d.id==='ck-rpd'){S.rp.open=d.open;if(d.open)rpFill(false)}},true);
  return ov}

/* ---------- GPS ---------- */
function startGps(){if(S.watch!=null)return;const g=navigator.geolocation;
  if(!g||typeof g.watchPosition!=='function'){S.err='Dieses Gerät oder dieser Browser liefert keine Position (kein GPS).';return}
  if(root.isSecureContext===false){S.err='Standort gibt es nur über eine sichere Verbindung (https).';return}
  S.err='Warte auf GPS …';
  try{S.watch=g.watchPosition(onPos,onErr,{enableHighAccuracy:true,maximumAge:0,timeout:30000})}catch(e){S.err='GPS nicht verfügbar: '+(e&&e.message||e)}}
function stopGps(){if(S.watch!=null&&navigator.geolocation)try{navigator.geolocation.clearWatch(S.watch)}catch(e){}S.watch=null}
function onErr(e){const c=e&&e.code;S.err=c===1?'Keine Erlaubnis für den Standort. Erlaube ihn in den Einstellungen des Browsers (iPhone: Einstellungen › Datenschutz › Ortungsdienste › Safari-Websites) und öffne das Cockpit neu.':
  c===2?'Position nicht verfügbar – kein GPS-Empfang?':c===3?'GPS antwortet nicht (Zeitüberschreitung) – es wird weiter versucht.':'GPS-Fehler: '+(e&&e.message||'unbekannt');
  if(c===1)stopGps();render()}
function onPos(p){const c=p.coords,t=p.timestamp||Date.now(),raw=c.altitude!=null&&isFinite(c.altitude)?c.altitude:null;
  const f={lat:c.latitude,lon:c.longitude,t,alt:raw!=null?raw+S.off:null,raw,acc:c.accuracy,altAcc:c.altitudeAccuracy};S.fix=f;S.err='';
  if(!(f.acc>100)){S.fx.push(f);while(S.fx.length&&S.fx[0].t<t-300000)S.fx.shift();
    S.wbuf.push(f);const ss=windSamples(S.wbuf);for(const s of ss)bandAdd(S.bands,s);if(ss.length){const tl=ss[ss.length-1].t;S.wbuf=S.wbuf.filter(x=>x.t>=tl)}if(S.wbuf.length>400)S.wbuf=S.wbuf.slice(-200);
    if(S.rec&&S.rec.on){recAdd(f);
      if(!S.land.ask&&Date.now()-(S.land.no||0)>cfg().land.t*1000&&landed(S.fx,cfg())){S.land.ask=true;try{navigator.vibrate&&navigator.vibrate([200,100,200])}catch(e){}}}
    else if(S.arm){S.base=groundOf(S.fx,S.base,cfg());const L=liftoff(S.fx,S.base,cfg());if(L)recBegin(L)}}
  if(LV.bat!=null)f.bat=LV.bat;
  if(LV.on&&!(f.acc>100)&&liveKeep(LV.q,f)){LV.seq++;LV.q.push(livePt(f,motion(S.fx),vario(S.fx),LV.seq));LV.q=liveCap(LV.q,6000);if(Date.now()-LV.saveT>20000)lvSave()}
  if(needField(f))loadField(f);
  if(Date.now()-S.saveT>30000)save();
  render()}

/* ---------- Modellwind: 3×3-Gitter um die Position ---------- */
function needField(f){if(S.Fbusy)return false;if(S.Ferr&&Date.now()-S.FerrT<120000)return false;if(!S.F||!S.Fc)return true;
  return Date.now()-S.Ft>3*36e5||Math.abs(f.lat-S.Fc.lat)>0.25||Math.abs(f.lon-S.Fc.lon)>0.375}
async function loadField(f){const F0=root.BWF;if(!F0||!F0.grid){S.Ferr='Windmodell im Programm nicht verfügbar';S.FerrT=Date.now();return}
  S.Fbusy=true;const la=Math.round(f.lat*4)/4,lo=Math.round(f.lon*4)/4;render();
  try{const F=await F0.grid({lats:[la-0.5,la,la+0.5],lons:[lo-0.75,lo,lo+0.75]},PL,true,null,2,undefined,'Cockpit');S.F=F;S.Fc={lat:la,lon:lo};S.Ft=Date.now();S.Ferr=''}
  catch(e){S.Ferr=W().errText?W().errText(e):String(e&&e.message||e);S.FerrT=Date.now()}
  finally{S.Fbusy=false;render()}}
function rows(){const now=Date.now(),f=S.fix,Bc=B(),F=S.F;
  const fn=F&&f&&Bc&&!Bc.fieldOutside(F,f.lat,f.lon)?(z=>Bc.windF0(F,f.lat,f.lon,z,now)):null;return compare(S.bands,fn,now)}

/* ---------- Anzeige ---------- */
function tile(lab,val,sub,cls){return'<div class="ck-t'+(cls?' '+cls:'')+'"><small>'+lab+'</small><b>'+val+'</b><span>'+(sub||'&nbsp;')+'</span></div>'}
/* Ein Fehler in einem Teil der Anzeige (Karte, Wind, Liste …) darf die übrigen Teile, das GPS und die Aufzeichnung nie anhalten: jeder Teil läuft für sich, der Fehler geht ins Protokoll */
const partBad={};function part(n,f){try{f()}catch(e){if(!partBad[n]){partBad[n]=1;try{root.BWU&&root.BWU.add&&root.BWU.add('Fehler','Cockpit '+n+': '+String(e&&e.message||e).slice(0,140))}catch(_){}}}}
function render(){if(!S.open)return;const f=S.fix,now=Date.now(),mo=motion(S.fx),vz=vario(S.fx);
  const t=$('#ck-ttl');if(t)t.textContent=S.plan?S.plan.title:'ohne Plan – nur GPS und Wind';
  part('GPS',()=>{const g=$('#ck-gps');if(g){let h,c;if(f){const age=(now-f.t)/1000;c=age>30?'l2':age>10||f.acc>50?'l1':'l0';
      h='<b>GPS</b> ±'+nf(f.acc)+' m'+(f.altAcc!=null?' (Höhe ±'+nf(f.altAcc)+' m)':'')+' · letzter Punkt vor '+(age<60?nf(age)+' s':hmm(age*1000)+' h')+(f.raw==null?' · <b>keine GPS-Höhe</b>':'')+(S.err&&S.err!=='Warte auf GPS …'?' · '+esc(S.err):'')}
    else{c=S.err&&S.err!=='Warte auf GPS …'?'l2':'l1';h=esc(S.err||'Warte auf GPS …')}
    g.className='ck-gps '+c;g.innerHTML=h+(S.wakeTxt?' · <span>'+esc(S.wakeTxt)+'</span>':'')}});
  part('Kacheln',()=>{const el=$('#ck-tiles');if(el){const z=f&&f.alt,rec=S.rec&&S.rec.on;
    el.innerHTML=tile('Höhe m ü. M.',z!=null?nf(z):'–',z!=null?nf(z/FT)+' ft'+(S.off?' · abgeglichen':''):'keine GPS-Höhe')+
      tile('Steigen / Sinken',vz==null?'–':sg(vz,1),'m/s (über ~10 s)',vz==null?'':vz>0.3?'up':vz<-0.3?'dn':'')+
      tile('Fahrt',mo?nf(mo.kmh):'–','km/h über Grund')+
      tile('Kurs (wohin)',mo&&mo.hd!=null?d3(mo.hd):'–',mo&&mo.hd!=null?B().rose(mo.hd):'')+
      tile('Fahrzeit',rec?hmm(now-S.rec.t0):'–',rec?'seit Start der Aufzeichnung':'Aufzeichnung aus')+
      tile('Strecke',rec?nf(S.rec.dist,1):'–',rec?'km gefahren':'km')}});
  part('Plan',()=>{const el=$('#ck-plan');if(el){let h='';
    if(!S.plan)h='<span class="note">Ohne Plan – starte das Cockpit in «Meine Fahrten» bei einer beobachteten Fahrt, dann steht hier Soll/Ist.</span>';
    else if(!f)h='<span class="note">Soll/Ist erscheint mit der ersten GPS-Position.</span>';
    else{const x=crossTrack(S.plan.path,f.lat,f.lon);if(x){const dz=f.alt!=null&&x.alt!=null?f.alt-x.alt:null,dm=x.t!=null?(now-x.t)/60000:null,lv=x.d>10?2:x.d>3?1:0;
      h='<div class="ck-pl l'+lv+'"><small>Querabstand zur Bahn</small><b>'+nf(x.d,x.d<10?1:0)+' km</b><span>'+(x.d<0.05?'auf der Bahn':x.side+' der Bahn')+(x.off?' · ausserhalb des Plans':'')+'</span></div>'+
        '<div class="ck-pl"><small>Soll-Höhe hier</small><b>'+(x.alt!=null?nf(x.alt):'–')+' m</b><span>'+(dz!=null?(Math.abs(dz)<30?'auf Soll-Höhe':sg(dz)+' m '+(dz>0?'zu hoch':'zu tief')):'Ist-Höhe fehlt')+'</span></div>'+
        '<div class="ck-pl"><small>Zeit gegen Plan</small><b>'+(dm==null?'–':Math.abs(dm)<1?'±0':nf(Math.abs(dm)))+' min</b><span>'+(dm==null?'':Math.abs(dm)<1?'im Plan':dm>0?'hinter Plan':'vor Plan')+'</span></div>'}}
    el.innerHTML=h}});
  part('Knöpfe',()=>{const el=$('#ck-btns');if(el){const rec=S.rec&&S.rec.on;
    el.innerHTML=(S.last&&!rec?'<button type="button" data-ck="gpx">GPX speichern</button>':'')+
      (trackOn()?(LV.on?'<button type="button" data-ck="link">Live-Link teilen</button><button type="button" data-ck="end" class="ck-stop">■ Fahrt beenden</button>':'<button type="button" data-ck="start" title="Live-Fahrt anlegen: die Crew und alle Freigeschalteten sehen die Position">● Live senden</button>'):'')+
      '<button type="button" data-ck="cal" title="Nur am Boden drücken: setzt die angezeigte Höhe gleich der Geländehöhe an dieser Stelle">Höhe am Boden abgleichen</button>'+
      (S.off?'<button type="button" data-ck="calx" class="ck-sm">Abgleich '+sg(S.off)+' m zurücksetzen</button>':'')+
      '<label class="ck-fol"><input type="checkbox" data-ck="follow"'+(S.follow?' checked':'')+'> Karte folgt</label>'}});
  part('Aufzeichnung',renderRec);part('Startliste',renderPre);part('Neuplanung',renderRp);part('Erkennung',renderAir);
  part('Meldung',()=>{const el=$('#ck-msg');if(el)el.textContent=S.msg||''});
  part('Live',()=>{const el=$('#ck-live');if(el){el.hidden=!LV.on&&!LV.txt;el.innerHTML=LV.on||LV.txt?lvText():''}});
  part('Wind',renderWind);part('Spuren',renderTracks);part('Karte',()=>drawMap(false));part('Schichten',layCk)}
/* Schichten-Baustein (layers.js): Modellwind je Höhe an der GPS-Position, Ist-Höhe als Ballon, Soll-Höhe des Plans markiert – aus dem Windfeld, das das Cockpit ohnehin geladen hat; höchstens alle 15 s neu gezeichnet */
function layCk(){const h=$('#ck-lay');if(!h||!root.BWLAY)return;
  root.BWLAY.mount(h,'cockpit',()=>{const f=S.fix,Bc=B(),F=S.F;if(!f)return{miss:'Daten fehlen: noch keine GPS-Position.'};if(!F)return{miss:S.Fbusy?'Daten fehlen: Modellwind wird noch geladen.':'Daten fehlen: Modellwind ist nicht geladen.'};if(Bc.fieldOutside(F,f.lat,f.lon))return{miss:'Daten fehlen: ausserhalb des Windfelds.'};
    const g=Bc.elev(f.lat,f.lon,false);if(g==null)return{miss:'Daten fehlen: Gelände unbekannt.'};const x=S.plan&&S.plan.path?crossTrack(S.plan.path,f.lat,f.lon):null,pz=x&&x.alt!=null?x.alt:null,zi=f.alt!=null?f.alt:pz;
    const zMin=Math.ceil((g+10)/50)*50,zMax=Math.floor(Math.min(5500,Math.max((zi||0)+1000,zMin+2000))/50)*50;if(!(zMax>zMin+250))return{miss:'Daten fehlen: zu wenige Höhenstufen.'};const Wc=W(),now=Date.now();
    return{id:'cockpit',lat:f.lat,lon:f.lon,elev:g,t0:now,dur:60,wind:(a,b,z,t)=>Bc.windF0(F,a,b,z,t),F,model:{n:'Modellwind'},zMin,zMax,z:zi!=null?Bc.clamp(zi,zMin,zMax):undefined,plan:pz!=null?{z:pz,label:'Soll'}:null,th:{go:+Wc.SET.th.mHiGo||30,no:+Wc.SET.th.mHiNo||45},fHM:Wc.fHM}},{minMs:15000})}
/* Aufzeichnung gross: «● Aufzeichnung läuft» (rot, mit Zeit) oder «Bereit – Aufzeichnung beginnt beim Abheben», dazu Start/Stopp von Hand */
const hms=ms=>{const s=Math.max(0,Math.floor(ms/1000));return Math.floor(s/3600)+':'+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};
function renderRec(){const el=$('#ck-recst');if(!el)return;const rec=S.rec&&S.rec.on,f=S.fix,now=Date.now();let h;
  if(rec)h='<div class="ck-rec on" role="status"><b>● Aufzeichnung läuft</b><span class="ck-rect">'+hms(now-S.rec.t0)+'</span><span class="ck-recs">seit '+clk(S.rec.t0)+(S.rec.auto&&S.rec.auto!=='hand'?' · Abheben erkannt':' · von Hand')+' · '+nf(S.rec.dist,1)+' km</span><button type="button" class="ck-stop" data-ck="rec">■ Aufzeichnung stoppen</button></div>';
  else if(S.arm){const z=f&&f.alt!=null&&S.base!=null?f.alt-S.base:null;h='<div class="ck-rec arm" role="status"><b>Bereit – Aufzeichnung beginnt beim Abheben</b><span class="ck-recs">'+(S.base!=null?'Boden '+nf(S.base)+' m'+(z!=null?' · jetzt '+sg(z)+' m':''):f?'Boden wird bestimmt …':'Warte auf GPS …')+'</span><button type="button" class="pri" data-ck="rec">● Jetzt von Hand starten</button></div>'}
  else h='<div class="ck-rec off" role="status"><b>Aufzeichnung aus</b>'+(S.done?'<span class="ck-recs">'+esc(doneTxt(S.done))+' <a href="#fahrten" data-ck="close">Meine Fahrten</a></span>':'')+'<button type="button" class="pri" data-ck="rec">● Aufzeichnung starten</button><button type="button" data-ck="arm">Beim Abheben starten</button></div>';
  el.innerHTML=h;
  const ld=$('#ck-land');if(ld){ld.hidden=!(rec&&S.land.ask);if(!ld.hidden)ld.innerHTML='<b>Gelandet? Seit '+Math.round(cfg().land.t/60)+' min still.</b> Fahrt beenden?<div class="row"><button type="button" class="pri" data-ck="endyes">Fahrt beenden</button><button type="button" data-ck="endno">Weiter aufzeichnen</button></div>'}
  const gp=$('#ck-gap');if(gp){gp.hidden=!S.gap;if(S.gap)gp.innerHTML=esc(S.gap)+' <button type="button" class="ck-sm" data-ck="gapx">OK</button>'}}
/* Vor dem Start: kurze Liste zum Abhaken. Neu gezeichnet nur, wenn sich etwas ändert (sonst gingen offene Felder und Links bei jedem Sekundentakt verloren). */
let preKey='';
function crewLink(){if(LV.on&&LV.vkey)return{url:location.origin+'/track.html#v='+LV.vkey,live:true};const P=root.BWP;
  if(S.plan&&S.plan.path&&S.plan.path.length>1&&P&&P.enc){try{return{url:location.origin+'/#crew='+P.enc({path:S.plan.path})+'&n='+encodeURIComponent(String(S.plan.title||'Fahrt').slice(0,60)),live:false}}catch(e){}}return null}
function renderPre(){const el=$('#ck-pre');if(!el)return;const rec=S.rec&&S.rec.on;if(rec){if(preKey!=='rec'){preKey='rec';el.innerHTML=''}return}
  const c=S.chk,gas=S.kind==='gas',lk=crewLink(),tr=trackOn(),P=root.BWP,d=P&&P.rpDef?P.rpDef(S.kind):{},gv=c.gasv!=null?c.gasv:(gas?d.bal:d.fuel);
  const key=JSON.stringify([[c.brief,c.gas,c.crew,c.hide],lk&&lk.url,LV.on,!!LV.vkey,tr,S.trip&&S.trip.id,(root.BWCREW?root.BWCREW.list().length:0)]);if(key===preKey)return;preKey=key;
  if(c.hide){el.innerHTML='<button type="button" class="ck-sm" data-ck="preshow">Startliste zeigen</button>';return}
  const item=(k,lab,sub)=>'<li class="'+(c[k]?'ok':'')+'"><label><input type="checkbox" data-ckchk="'+k+'"'+(c[k]?' checked':'')+'> <b>'+lab+'</b></label>'+(sub?'<div class="ck-presub">'+sub+'</div>':'')+'</li>';
  const n=['brief','gas','crew'].filter(k=>c[k]).length;
  el.innerHTML='<div class="ck-prebox"><div class="ck-prehd"><b>Vor dem Start</b><span class="note">'+n+' von 3 erledigt</span><button type="button" class="ck-sm" data-ck="prex">ausblenden</button></div><ol class="ck-prel">'+
    item('brief','Briefing angesehen',S.trip?'<a href="/#trip='+esc(S.trip.id)+'" target="_blank" rel="noopener">Fahrt mit Briefing öffnen</a> (neues Fenster; Briefing als PDF im Fahrtdetail)':'<span class="note">Ohne Plan: Wetter und Lufträume selbst prüfen.</span>')+
    item('gas',gas?'Ballast eingetragen':'Gas eingetragen','<label class="ck-in">'+(gas?'Ballast an Bord (kg)':'Gas an Bord (l)')+' <input type="number" step="10" min="0" data-ckgas="1" value="'+(gv==null?'':esc(gv))+'"></label> <span class="note">gilt auch für «Neu planen in der Luft»</span>')+
    item('crew','Crew-Link senden',(tr&&!LV.on?'<div class="row"><button type="button" data-ck="start">● Live senden starten</button><span class="note">dann geht der Live-Link an die Crew'+(lk?', sonst der Plan':'')+'</span></div>':'')+(tr&&LV.on&&!LV.vkey?'<div class="row"><button type="button" data-ck="mklink">Live-Link erzeugen</button></div>':'')+
      (lk?'<div class="note">Link: '+(lk.live?'Live-Position':'geplante Fahrt')+'</div>':'<div class="note">Kein Plan und nicht live – die Nachricht geht ohne Link.</div>')+'<div id="ck-crew"></div>')+
    '<li class="ck-sba"><label><input type="checkbox" disabled> <b>Checklisten (folgen)</b></label><div class="ck-presub note">Checklisten der Swiss Ballooning Academy – Inhalte folgen.</div></li></ol></div>';
  const C=root.BWCREW,box=$('#ck-crew');if(C&&box){const t0=S.trip&&S.trip.t0,site=S.trip&&S.trip.site||'',title=S.trip&&S.trip.title||(S.plan&&S.plan.title.split(' · ')[0])||'';
    C.pick(box,{subj:'Ballonfahrt '+(title||cday(Date.now())),mk:nm=>C.msg({name:nm,title,site,hm:t0?clk(t0):'',link:lk&&lk.url,live:lk&&lk.live})},()=>{if(!S.chk.crew){S.chk.crew=true;save();setTimeout(()=>{preKey='';render()},400)}})}}
function renderRp(){const el=$('#ck-rp');if(!el)return;const key=S.kind+'|'+S.rp.busy;if(el.dataset.k!==key){const open=$('#ck-rpd');if(open)S.rp.open=open.open;const keep={};el.querySelectorAll('input').forEach(i=>{keep[i.id]=i.value});
    el.innerHTML=rpHtml();el.dataset.k=key;for(const id in keep){const i=document.getElementById(id);if(i&&keep[id]!=='')i.value=keep[id]}if(S.rp.open)rpFill(false)}
  const m=$('#ck-rpmsg');if(m&&m.textContent!==S.rp.msg)m.textContent=S.rp.msg||''}
function renderAir(){const el=$('#ck-air');if(!el)return;const c=cfg(),key=S.kind+JSON.stringify(c);if(el.dataset.k===key)return;el.dataset.k=key;const inp=(id,lab,v,st)=>'<label>'+lab+'<input type="number" id="ck-air-'+id+'" step="'+st+'" min="0" value="'+v+'"></label>';
  el.innerHTML='<details><summary>Erkennung Abheben und Landung ('+(S.kind==='gas'?'Gasballon':'Heissluft')+')</summary><div class="note">Abheben: Höhe über Boden und Steigen – oder doppelte Höhe – oder Fahrt über '+c.spdT+' s. Landung: so lange still, dann die Frage «Fahrt beenden?».</div><div class="ck-rpg">'+
    inp('dz','Abheben: Höhe über Boden (m)',c.dz,1)+inp('vz','… und Steigen (m/s)',c.vz,0.1)+inp('spd','oder Fahrt (km/h)',c.spd,1)+inp('lt','Landung: still seit (min)',Math.round(c.land.t/60*10)/10,0.5)+inp('ld','… im Umkreis von (m)',c.land.d,10)+
    '</div><div class="row"><button type="button" data-ck="airok">Speichern</button><button type="button" class="ck-sm" data-ck="airx">Standard</button></div></details>'}
function renderWind(){const el=$('#ck-wind');if(!el)return;const R=rows(),c=corrFrom(R),f=S.fix,cur=f&&f.alt!=null?Math.floor(f.alt/100)*100:null;
  const cl=lv=>lv==null?'':' class="l'+lv+'"';
  let st=S.Fbusy?'Modellwind wird geladen …':S.Ferr?'<span class="bad">Modellwind nicht geladen: '+esc(S.Ferr)+'</span> – GPS und IST-Wind laufen weiter. <button type="button" data-ck="wxre" class="ck-sm">nochmals laden</button>':
    S.F?'Modell: Open-Meteo (bestes Modell), geladen '+clk(S.Ft)+(f&&B()&&B().fieldOutside(S.F,f.lat,f.lon)?' · Position ausserhalb – wird neu geladen':''):f?'Modellwind folgt …':'Modellwind wird mit der ersten Position geladen.';
  let h='<h3>Wind: gemessen gegen Modell</h3><div class="note">'+st+'</div>';
  if(!R.length)h+='<p class="note">Noch keine Messung. Der IST-Wind entsteht aus der Drift des Ballons über je 40–90 s und füllt sich je 100-m-Band beim Steigen und Sinken'+(f&&f.raw==null?' – dieses Gerät liefert aber keine GPS-Höhe, ohne Höhe gibt es keine Bänder':'')+'.</p>';
  else{const two=(x,y)=>'<b>'+x+'</b><small>'+y+'</small>';
    h+='<p class="ck-sum">'+esc(corrText(c))+'</p><div class="tw"><table class="ck-wt"><tr><th>Höhe<small>m ü. M.</small></th><th>IST gemessen<small>Kurs (wohin)<br>km/h</small></th><th>Modell<small>Kurs (wohin)<br>km/h</small></th><th>Abweichung<small>IST − Modell</small></th><th>Messung<small>vor · Güte</small></th></tr>'+
    R.map(r=>'<tr class="'+(r.z===cur?'ck-cur ':'')+(r.q<0.3?'ck-lowq':'')+'"><td>'+two(nf(r.z),'bis '+nf(r.z+100))+'</td><td>'+two(d3(r.ist.hd),nf(r.ist.kmh)+' km/h')+'</td><td>'+(r.mod?two(d3(r.mod.hd),nf(r.mod.kmh)+' km/h'):'–')+'</td><td'+cl(r.lv)+'>'+(r.mod?two(Math.min(r.ist.sp,r.mod.sp)>=1.5?sg(r.dd)+'°':'schwach',sg(r.dk)+' km/h'):'–')+'</td><td>'+two(r.age<1?'&lt; 1 min':nf(r.age)+' min',(r.q<0.3?'unsicher'+(Math.abs(r.vs)>1?' · '+(r.vs>0?'+':'−')+Math.abs(r.vs).toFixed(1)+' m/s':''):r.q<0.7?'mittel':'gut')+' · '+r.n+'×')+'</td></tr>').join('')+
    '</table></div>'+(window.IB?IB('Kurs = wohin der Wind den Ballon trägt. Abweichung: + = Wind dreht nach rechts (im Uhrzeigersinn) bzw. ist stärker als im Modell. Farbe: grün &lt; 15° und &lt; 5 km/h, gelb bis 30° / 10 km/h, rot darüber. Güte: Am besten misst der Ballon in ruhiger Fahrt. Bis 1 m/s Steigen oder Sinken zählt die Messung voll, bis 2.5 m/s weniger, darüber kaum noch – dazu zählen Brennen/Ventilieren, Beschleunigen, GPS-Genauigkeit und die Höhenspanne. «Unsicher» (grau) fliesst nicht in die Korrektur ein. Die Korrektur nutzt «Rest der Fahrt neu rechnen».'):'<div class="note">Kurs = wohin der Wind den Ballon trägt. Abweichung: + = Wind dreht nach rechts (im Uhrzeigersinn) bzw. ist stärker als im Modell. Farbe: grün &lt; 15° und &lt; 5 km/h, gelb bis 30° / 10 km/h, rot darüber. Güte: Am besten misst der Ballon in ruhiger Fahrt. Bis 1 m/s Steigen oder Sinken zählt die Messung voll, bis 2.5 m/s weniger, darüber kaum noch – dazu zählen Brennen/Ventilieren, Beschleunigen, GPS-Genauigkeit und die Höhenspanne. «Unsicher» (grau) fliesst nicht in die Korrektur ein. Die Korrektur nutzt «Rest der Fahrt neu rechnen».</div>')+''}
  el.innerHTML=h}
function renderTracks(){const el=$('#ck-trk');if(!el)return;const L=ls.get(LTR,[]);if(!Array.isArray(L)||!L.length){el.innerHTML='';return}
  el.innerHTML='<details><summary>Gespeicherte Spuren ('+L.length+')</summary><ul class="ck-tl">'+L.map(x=>'<li>'+esc(x.title||'Fahrt')+' · '+cday(x.t0)+' '+clk(x.t0)+'–'+clk(x.t1)+' · '+nf(x.dist,1)+' km · max. '+nf(x.maxAlt)+' m <button type="button" class="ck-sm" data-ckgpx="'+esc(x.id)+'">GPX</button></li>').join('')+'</ul><div class="note">Die letzten 20 Spuren bleiben in diesem Browser gespeichert.</div></details>'}
const altCol=z=>z==null?'#8a94a3':'hsl('+Math.round(230-Math.max(0,Math.min(1,z/4500))*230)+',80%,42%)';
function drawMap(force){if(!S.open)return;const host=$('#ck-map');if(!host||!root.VMap)return;const now=Date.now();if(!force&&now-S.mapT<1500)return;S.mapT=now;
  try{if(!S.map){S.map=new root.VMap(host,{eu:true})}
    const f=S.fix,lines=[],marks=[];
    if(S.plan){lines.push({pts:S.plan.path,color:'#5b6b82',width:2.6,dash:[8,6],label:'Plan'});const e=S.plan.path[S.plan.path.length-1];marks.push({lat:e.lat,lon:e.lon,label:'Plan: Landung',color:'#c0392b',kind:'land'})}
    if(S.rp.res&&S.rp.res.path.length>1){lines.push({pts:S.rp.res.path,color:'#7a3fb5',width:3,label:'Neu geplant'});const e=S.rp.res.end;if(e)marks.push({lat:e.lat,lon:e.lon,label:'Neu: Landung '+clk(e.t),color:'#7a3fb5',kind:'land'})}
    const trk=S.rec&&S.rec.on&&S.rec.pts.length>1?S.rec.pts:S.fx;if(trk.length>1)lines.push({pts:trk,colorFn:p=>altCol(p.alt),width:4});
    const mo=motion(S.fx);if(f&&mo&&mo.kmh>=1){const A=ahead(f.lat,f.lon,mo.u,mo.v,[10,20,30]);lines.push({pts:[{lat:f.lat,lon:f.lon}].concat(A),color:'#d9641a',width:2.2,dash:[4,4],ticks:A.map(a=>({lat:a.lat,lon:a.lon,label:a.min+' min'}))})}
    if(f)marks.push({lat:f.lat,lon:f.lon,label:f.alt!=null?nf(f.alt)+' m':'Position',color:'#008bd2',kind:S.kind==='gas'?'gas':'hot'});
    let bnd=null;const pts=(S.plan?S.plan.path:[]).concat(S.rp.res?S.rp.res.path:[]).concat(f?[f]:[]);
    if(!S.fitted&&pts.length&&root.boundsOf){bnd=root.boundsOf(S.follow&&f?[f]:pts,0.08,0.2);S.fitted=true}
    S.map.setOverlay({lines,marks},bnd,bnd?'ck'+now:undefined);
    if(S.follow&&f&&!bnd){S.map.c={lat:f.lat,lon:f.lon};S.map.draw()}}
  catch(e){const m=$('#ck-msg');if(m)m.textContent='Karte nicht darstellbar: '+String(e&&e.message||e).slice(0,80)}}

/* ---------- Bedienung ---------- */
function say(t){S.msg=t;const m=$('#ck-msg');if(m)m.textContent=t}
/* Punkt in die laufende Aufzeichnung (höchstens alle 3 s, nur mit Bewegung – recKeep) */
function recAdd(f){const P=S.rec.pts,l=P[P.length-1];if(recKeep(l,f)){const q={lat:+f.lat.toFixed(6),lon:+f.lon.toFixed(6),t:f.t,alt:f.alt!=null?Math.round(f.alt*10)/10:null};if(l)S.rec.dist+=distM(l,q)/1000;P.push(q)}}
const recTitle=t0=>S.trip&&S.trip.title?S.trip.title+' – Spur':S.plan?S.plan.title.split(' · ')[0]+' – Spur':'Spontanfahrt '+cday(t0);
/* Aufzeichnung beginnt: von Hand (L.why='hand') oder beim erkannten Abheben – dann ab dem letzten Punkt am Boden aus dem Puffer */
function recBegin(L){const t0=L&&L.t0||Date.now();S.rec={on:true,t0,title:recTitle(t0),auto:L&&L.why||'hand',pts:[],dist:0,trip:S.trip?S.trip.id:null};S.arm=false;S.land={ask:false,no:0};S.done=null;
  for(const f of S.fx)if(f.t>=t0&&!(f.acc>100))recAdd(f);
  if(!S.rec.pts.length){const f=S.fix;if(f&&f.t>Date.now()-10000)recAdd(f)}
  save();say(L&&L.why!=='hand'?'Abheben erkannt ('+(L.why==='fahrt'?'Fahrt '+nf(L.kmh)+' km/h':'+'+nf(L.dz)+' m über Boden')+') – Aufzeichnung läuft seit '+clk(t0)+'.':'Aufzeichnung läuft – Seite offen und Bildschirm an lassen.');updBadge();render()}
/* Aufzeichnung abschliessen: Spur in bwTracks (höchstens 20; passt der Speicher nicht, fallen die ältesten weg). Gehört sie zu einer Fahrt aus «Meine Fahrten»,
   kommen Kurzwerte (keine Spur) an den Server – die Fahrt steht dann unter «Gefahren». */
function finish(){const r=S.rec;if(!r)return null;r.on=false;r.t1=r.pts.length?r.pts[r.pts.length-1].t:Date.now();S.rec=null;S.arm=false;S.land={ask:false,no:0};if(r.pts.length<2){save();updBadge();return null}const st=trackStats(r.pts);
  const pl=S.plan&&S.plan.path&&S.plan.path.length>1?S.plan.path:null,pe=pl?pl[pl.length-1]:null,le=r.pts[r.pts.length-1];
  const tr={id:'t'+r.t0,title:r.title,t0:r.t0,t1:r.t1,dist:+st.dist.toFixed(2),maxAlt:st.maxAlt!=null?Math.round(st.maxAlt):null,pts:thin(r.pts,1500),trip:r.trip||null,kind:S.kind,auto:r.auto||null,
    plan:pl?thin(pl,200).map(p=>({lat:+(+p.lat).toFixed(5),lon:+(+p.lon).toFixed(5),t:p.t,alt:p.alt!=null?Math.round(p.alt):null})):null,dev:pe?+(distM(pe,le)/1000).toFixed(1):null};
  let L=ls.get(LTR,[]);if(!Array.isArray(L))L=[];L=[tr].concat(L.filter(x=>x&&x.id!==tr.id)).slice(0,20);while(L.length&&!ls.set(LTR,L))L.pop();S.last=tr;S.done=tr;save();updBadge();
  if(tr.trip)flown(tr);try{root.BWMF&&root.BWMF.reload&&root.BWMF.reload()}catch(e){}return tr}
async function flown(tr){try{const r=await fetch('/api/trips',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'flown',id:tr.trip,trk:encTrk(tr.pts),fl:{t0:tr.t0,t1:tr.t1,dist:tr.dist,maxAlt:tr.maxAlt,n:tr.pts.length,dev:tr.dev,end:{lat:tr.pts[tr.pts.length-1].lat,lon:tr.pts[tr.pts.length-1].lon}}})});const j=await r.json();tr.sent=!!j.ok}catch(e){tr.sent=false}
  try{root.BWMF&&root.BWMF.reload&&root.BWMF.reload()}catch(e){}}
const doneTxt=tr=>'Fahrt gespeichert: '+nf(tr.dist,1)+' km, '+hmm(tr.t1-tr.t0)+' h'+(tr.dev!=null?', Landung '+nf(tr.dev,1)+' km vom Plan':'')+'. Sie steht in «Meine Fahrten» unter «Gefahren».';
/* Fahrt beenden (Landung bestätigt oder von Hand): Aufzeichnung abschliessen und – falls live – auch die Live-Fahrt */
function endFlight(){if(LV.on&&!LV.ending){liveEnd().then(r=>{say(r.ok?(S.done?doneTxt(S.done):'Fahrt beendet.'):r.error);render()});return}const tr=finish();
  say(tr?doneTxt(tr)+' «GPX speichern» legt die Spur als Datei ab.':'Zu wenige Punkte – keine Spur gespeichert.');render()}
/* Aufzeichnung und Live-Fahrt laufen gemeinsam: Stoppen der Aufzeichnung beendet auch die Live-Fahrt (Rest senden, Fahrt beenden) */
function recToggle(){if(S.rec&&S.rec.on){endFlight();return}recBegin({why:'hand',t0:Date.now()})}
function gpxOf(tr){const Bc=B(),Wc=W();if(!Bc||!Wc.saveFile)return;const pts=tr.pts.map(p=>({lat:p.lat,lon:p.lon,t:p.t,alt:p.alt!=null?p.alt:0}));
  Wc.saveFile(Wc.gpxName('spur-'+String(tr.title||'fahrt').slice(0,40),tr.t0),Bc.gpx(tr.title||'Fahrt',pts),'application/gpx+xml',$('#ck-msg'))}
function calibrate(reset){if(reset){S.off=0;ls.set(LOFF,0);say('Höhenabgleich zurückgesetzt.');render();return}
  const f=S.fix,Bc=B();if(!f||f.raw==null){say('Keine GPS-Höhe – Abgleich nicht möglich.');return}const g=Bc&&Bc.elev(f.lat,f.lon);
  if(g==null){say('Keine Geländehöhe für diese Position bekannt – Abgleich nicht möglich.');return}
  S.off=Math.round((g-f.raw)*10)/10;ls.set(LOFF,S.off);f.alt=f.raw+S.off;say('Höhe abgeglichen: Gelände '+nf(g)+' m, Korrektur '+sg(S.off)+' m (gespeichert).');render()}
/* ---------- Neu planen in der Luft (zog am 16.12.2026 aus der Planung hierher): gleiche Rechnung wie bisher (praxis.js rpCalc – Gas: Ballast, Heissluft/Eco: Gas),
   Position und Höhe vom GPS vorbelegt und von Hand änderbar; gerechnet mit der Windkorrektur aus den gemessenen Bändern; Ergebnis auf der Cockpit-Karte. ---------- */
const rpv=k=>{const e=$('#ck-rp-'+k);return e?e.value:''};
function rpFill(force){const f=S.fix,P=root.BWP;if(!P||!P.rpDef)return;const d=P.rpDef(S.kind),set=(k,v)=>{const e=$('#ck-rp-'+k);if(e&&(force||!e.value))e.value=v==null?'':v};
  if(f&&(force||!S.rp.edit)){set('pos',f.lat.toFixed(5)+', '+f.lon.toFixed(5));if(f.alt!=null)set('alt',Math.round(f.alt))}else{set('pos',d.pos);set('alt',d.alt)}
  set('h',d.h);if(S.kind==='gas')set('bal',S.chk.gasv!=null?S.chk.gasv:d.bal);else set('fuel',S.chk.gasv!=null?S.chk.gasv:d.fuel)}
function rpHtml(){const gas=S.kind==='gas',P=root.BWP,ball=P&&P.rpBall?P.rpBall(S.kind):'';
  return'<details class="ck-rpd" id="ck-rpd"'+(S.rp.open?' open':'')+'><summary><h3>Neu planen in der Luft</h3><span class="note">Rest der Fahrt ab hier mit dem neusten Modelllauf</span></summary>'+
    '<div class="note">Ballon: <b>'+esc(ball)+'</b>'+(gas?' (Gasballon)':' (Heissluft)')+'</div><div class="ck-rpg">'+
    '<label>Position (Koordinaten oder Google-Maps-Link)<input type="text" id="ck-rp-pos" data-ckrp="1" placeholder="47.02, 7.66"></label><label>Höhe jetzt (m ü. M.)<input type="number" id="ck-rp-alt" data-ckrp="1" step="10"></label>'+
    (gas?'<label>Ballast noch (kg)<input type="number" id="ck-rp-bal" data-ckrp="1" step="10"></label>':'<label>Gas noch (l)<input type="number" id="ck-rp-fuel" data-ckrp="1" step="10"></label>')+
    '<label>Fahrzeit noch höchstens (h)<input type="number" id="ck-rp-h" data-ckrp="1" step="1"></label></div>'+
    '<div class="row"><button type="button" data-ck="rpgps">GPS übernehmen</button><button type="button" class="pri" data-ck="replan"'+(S.rp.busy?' disabled':'')+'>Rest der Fahrt neu rechnen</button></div><div class="note" id="ck-rpmsg" aria-live="polite"></div></details>'}
async function replan(){const P=root.BWP,Bc=B(),Wc=W(),kind=S.kind;if(!P||!P.rpCalc){S.rp.msg='Neuplanung im Programm nicht verfügbar.';render();return}if(S.rp.busy)return;
  const ll=Wc.parseLL?Wc.parseLL(rpv('pos')):null;if(!ll){S.rp.msg=S.fix?'Position nicht erkannt.':'Noch keine GPS-Position – Position bitte von Hand eingeben.';render();return}
  const o={pos:{lat:+ll[0],lon:+ll[1]},alt:rpv('alt'),h:rpv('h'),bal:kind==='gas'?rpv('bal'):null,fuel:kind==='gas'?null:rpv('fuel')};
  P.rpKeep(kind,{pos:rpv('pos'),alt:+o.alt||1500,h:+o.h||null,bal:o.bal!=null?+o.bal:null,fuel:o.fuel!=null?+o.fuel:null});
  const c=corrFrom(rows()),C0=Bc.CORR,old={k:C0.k,dd:C0.dd,on:C0.on};S.rp.busy=true;S.rp.msg='Lade neusten Modelllauf und rechne …';render();
  try{if(c){C0.k=c.k;C0.dd=c.dd;C0.on=true}const r=await P.rpCalc(kind,o),p=r.path||[],e=p[p.length-1];
    S.rp.res={title:r.rpTitle,dist:r.dist,path:thin(p,600).map(q=>({lat:+q.lat,lon:+q.lon,t:q.t,alt:altOf(q)})),end:e?{lat:+e.lat,lon:+e.lon,t:e.t}:null,at:Date.now()};
    let pl='';try{pl=e&&root.BWF&&root.BWF.placeTxt?String(root.BWF.placeTxt(e.lat,e.lon)||''):''}catch(_){}
    S.rp.msg=r.rpTitle+(e?' · Landung etwa '+clk(e.t)+(pl?' bei '+pl:' bei '+e.lat.toFixed(3)+', '+e.lon.toFixed(3)):'')+'. Auf der Karte violett.'+(c?' Mit Windkorrektur aus dem Cockpit: '+corrText(c):'');S.fitted=false}
  catch(e){S.rp.msg='Neu rechnen nicht möglich: '+(Wc.errText?Wc.errText(e):String(e&&e.message||e))}
  finally{C0.k=old.k;C0.dd=old.dd;C0.on=old.on;S.rp.busy=false;render();drawMap(true)}}
function onClick(e){const t=e.target;if(!t||!t.closest)return;const g=t.closest('[data-ckgpx]');if(g){const L=ls.get(LTR,[]),tr=Array.isArray(L)&&L.find(x=>x.id===g.dataset.ckgpx);if(tr)gpxOf(tr);return}
  const b=t.closest('[data-ck]');if(!b)return;const k=b.dataset.ck;
  if(k==='close')close();else if(k==='rec')recToggle();else if(k==='arm'){S.arm=true;S.base=null;S.armT=Date.now();save();say('Bereit – die Aufzeichnung beginnt beim Abheben.');render()}
  else if(k==='endyes')endFlight();else if(k==='endno'){S.land={ask:false,no:Date.now()};say('Aufzeichnung läuft weiter.');render()}
  else if(k==='gapx'){S.gap='';render()}else if(k==='prex'){S.chk.hide=true;save();render()}else if(k==='preshow'){S.chk.hide=false;save();render()}
  else if(k==='gpx'){if(S.last)gpxOf(S.last)}else if(k==='cal')calibrate(false);else if(k==='calx')calibrate(true);
  else if(k==='rpgps'){S.rp.edit=false;rpFill(true)}else if(k==='replan')replan();
  else if(k==='airok'){const v=id=>{const x=$('#ck-air-'+id);return x?x.value:''};S.airO={dz:v('dz'),vz:v('vz'),spd:v('spd'),land:{t:v('lt')?+v('lt')*60:'',d:v('ld')}};save();say('Erkennung gespeichert.');render()}
  else if(k==='airx'){S.airO={};save();say('Erkennung auf Standard zurückgesetzt.');preKey='';render()}
  else if(k==='start')liveStart({trip:S.trip?S.trip.id:undefined,plan:S.plan?S.plan.path:null,title:S.trip?S.trip.title:S.plan?S.plan.title.split(' · ')[0]:'',site:S.trip&&S.trip.site||'',type:S.kind==='gas'?'gas':'hot',kind:S.trip&&S.trip.kind||(S.kind==='gas'?'gas':S.kind==='eco'?'eco':'hot'),open:false}).then(r=>{say(r.ok?'Fahrt «'+r.title+'» ist live – das Cockpit sendet.':r.error);preKey='';render()});
  else if(k==='mklink')liveUrl().then(r=>{say(r.ok?'Live-Link bereit.':r.error);preKey='';render()});
  else if(k==='end'){if(confirm('Fahrt beenden? Danach nimmt sie keine Punkte mehr an.'))endFlight()}else if(k==='link')liveLink().then(r=>say(r.ok?(r.shared?'Link geteilt.':'Link kopiert.'):r.error));else if(k==='wxre'){S.Ferr='';S.FerrT=0;if(S.fix)loadField(S.fix)}}

/* ---------- Bildschirm wach halten ---------- */
async function wake(){if(!S.open)return;const wl=navigator.wakeLock;if(!wl||typeof wl.request!=='function'){S.wakeTxt='Bildschirm selbst anlassen (Sperre nicht steuerbar)';return}
  try{if(S.wake&&!S.wake.released)return;S.wake=await wl.request('screen');S.wakeTxt='Bildschirm bleibt an';if(S.wake.addEventListener)S.wake.addEventListener('release',()=>{S.wake=null;if(S.open)S.wakeTxt='Bildschirm-Sperre wieder aktiv'})}
  catch(e){S.wakeTxt='Bildschirm selbst anlassen (Wachhalten vom Browser abgelehnt)'}}
function unwake(){if(S.wake)try{S.wake.release()}catch(e){}S.wake=null}
/* Hintergrund (visibilitychange): der Browser hält das GPS an. Beim Zurückkommen sichtbar sagen, wie lange die Spur eine Lücke hat.
   Vorbereitet für Phase 2: BWC.onGap(info) – dort kommt später der Server-Push hin, wenn die Positionsmeldung abbricht (braucht Web-Push-Schlüssel). */
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){const busy=(S.rec&&S.rec.on)||S.arm;if(busy&&S.hidAt){const tx=gapTxt(S.hidAt,Date.now(),S.fix&&S.fix.t);if(tx){S.gap=tx;try{root.BWC.onGap&&root.BWC.onGap({from:S.hidAt,to:Date.now(),rec:!!(S.rec&&S.rec.on)})}catch(e){}}}S.hidAt=0;if(S.open){wake();render()}}
  else{if((S.rec&&S.rec.on)||S.arm)S.hidAt=Date.now();save()}});
if(typeof root.addEventListener==='function')root.addEventListener('pagehide',()=>save());

/* ---------- Senden der Live-Fahrt («Fahrt starten» → das Cockpit ist der Sender) ----------
   Nur für Konten, die der Betreiber für «Fahrt verfolgen» freigeschaltet hat (/api/me → track). Jeder GPS-Punkt (höchstens alle 2 s) kommt in eine Warteschlange im Browser (localStorage);
   alle 15 s geht sie gebündelt an /api/track/ingest. Ohne Netz bleibt sie liegen und wird später nachgereicht – der Server überspringt Doppeltes (Laufnummer). */
const LV=Object.assign({on:false,ride:null,title:'',q:[],seq:0,sent:0,err:'',txt:'',saveT:0,busy:false,timer:null},(()=>{const o=ls.get(LLV,null);return o&&typeof o==='object'?{on:!!o.on,ride:o.ride||null,title:o.title||'',q:Array.isArray(o.q)?o.q:[],seq:+o.seq||0,sent:+o.sent||0,nAck:+o.nAck||0,hidAt:+o.hidAt||0,vkey:o.vkey||'',endLater:o.endLater||null}:{}})());
const lvRec=()=>({on:LV.on,ride:LV.ride,title:LV.title,q:LV.q,seq:LV.seq,sent:LV.sent,nAck:LV.nAck||0,hidAt:LV.hidAt||0,vkey:LV.vkey,endLater:LV.endLater||null});
function lvSave(){LV.saveT=Date.now();if(!ls.set(LLV,lvRec())){LV.q=LV.q.slice(-2000);ls.set(LLV,lvRec())}}
/* Nutzerprotokoll (ulog): nur Ereignisse, Zähler und Codes – nie Positionen oder Orte. Gleiche Meldung nicht zweimal hintereinander. */
let lvLast='';function ul(k,d){const t=k+(d?' · '+d:'');if(t===lvLast)return;lvLast=t;try{root.BWU&&root.BWU.add&&root.BWU.add('Live',t)}catch(e){}}
const rid=id=>String(id||'').slice(0,6);
/* Sendestatus kurz: [Klasse, Text] – GPS nicht erlaubt / Hintergrund / Offline / Warte auf Fix / Sendet */
function lvState(now){now=now||Date.now();if(!LV.on)return null;const n=LV.q.length,doc=typeof document!=='undefined'?document:{};
  if(S.err&&/Erlaubnis/.test(S.err))return['bad','GPS nicht erlaubt – in den Einstellungen erlauben'];
  if(doc.visibilityState==='hidden')return['warn','Pausiert: Seite im Hintergrund – Cockpit offen und Bildschirm an lassen'];
  if(LV.net||(typeof navigator!=='undefined'&&navigator.onLine===false))return['warn','Offline – '+n+(n===1?' Punkt':' Punkte')+' in der Warteschlange'];
  if(LV.err)return['bad',LV.err];
  if(!S.fix||now-S.fix.t>30000||S.fix.acc>100)return['warn','Warte auf GPS-Fix …'];
  if(!LV.sent)return['warn','Sendet … noch nichts angekommen'];
  const s=Math.max(0,Math.round((now-LV.sent)/1000));return['ok','Sendet · letzter Punkt vor '+(s<120?s+' s':Math.round(s/60)+' min')+' · '+(LV.nAck||0)+(LV.nAck===1?' Punkt':' Punkte')+(n>1?' · '+n+' warten':'')]}
const trackOn=()=>{const K=root.BWK,m=K&&K.me&&K.me();return!!(m&&m.track)};
function lvText(){const st=lvState();return'<b>'+(LV.on?'● Live':'Live aus')+'</b>'+(LV.title?' · '+esc(LV.title):'')+(st?' <span class="ck-lst '+st[0]+'">'+esc(st[1])+'</span>':'')+
  (LV.ride?' · <a href="track.html#ride='+esc(LV.ride)+'" target="_blank" rel="noopener">In Fahrt verfolgen öffnen</a>':'')+(LV.txt&&!LV.on?' · '+esc(LV.txt):'')}
async function lvPost(b){const r=await fetch(b.ride!==undefined&&b.points?'/api/track/ingest':'/api/track',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});let j={};try{j=await r.json()}catch(e){}j.status_=r.status;return j}
async function lvFlush(){if(!LV.on||LV.busy||!LV.ride)return;if(!LV.q.length){render();return}LV.busy=true;
  try{const pts=LV.q.slice(0,500),j=await lvPost({ride:LV.ride,points:pts});
    /* «angekommen» erst mit Bestätigung des Servers (ok + Laufnummer): nur bestätigte Punkte verlassen die Warteschlange */
    if(j.ok){const first=!LV.nAck;LV.q=liveAck(LV.q,Math.max(j.seq||0,pts[pts.length-1].seq));LV.sent=Date.now();LV.nAck=(LV.nAck||0)+(+j.acc||0);LV.err=j.rej?j.rej+' Punkt(e) abgelehnt: '+(j.why||[]).join(', '):'';
      if(first)ul('Erster Punkt angekommen',rid(LV.ride));if(LV.net)ul('Wieder online',LV.q.length+' warten');LV.net=false}
    else if(j.status_===409){LV.on=false;LV.err='';LV.txt='Die Fahrt ist beendet – Senden ausgeschaltet.';LV.q=[];lvStop();ul('Senden aus','HTTP 409 Fahrt beendet')}
    /* Server: höchstens eine Sendung je paar Sekunden – nach der genannten Wartezeit gleich nochmals (beim Aufholen nach einer Pause nicht 15 s warten) */
    else if(j.status_===429){LV.err='';clearTimeout(LV.rt);LV.rt=setTimeout(lvFlush,Math.min(15,Math.max(1,+j.retry||5))*1000+250)}
    else if(j.status_===401||j.status_===403){LV.err=whyL(j,'Bitte zuerst anmelden.');ul('Fehler','HTTP '+j.status_+(j.code?' '+j.code:''))}
    else{LV.net=!j.status_;LV.err=j.status_?whyL(j,'Der Server hat die Punkte nicht angenommen – sie werden später nachgereicht.'):'';ul(j.status_?'Fehler':'Offline',j.status_?'HTTP '+j.status_+(j.code?' '+j.code:''):'Warteschlange '+LV.q.length)}}
  catch(e){LV.net=true;LV.err='';ul('Offline','Warteschlange '+LV.q.length)}
  finally{LV.busy=false;lvSave();render()}}
function lvStart(){if(LV.timer)clearInterval(LV.timer);LV.timer=setInterval(lvFlush,15000);startGps()}
function lvStop(){if(LV.timer)clearInterval(LV.timer);LV.timer=null}
/* «Fahrt starten» aus dem Reiter Live-Cockpit: ohne Plan, nur Name/Fahrtart/Startplatz. GPS ist Pflicht – erst mit einer Position wird die Fahrt angelegt;
   dann sendet das Handy sofort (erster Punkt gleich, danach alle 15 s), hält den Bildschirm wach und reicht ohne Netz später nach. */
let lvWake=null;
async function lvWakeOn(){try{const wl=navigator.wakeLock;if(wl&&typeof wl.request==='function'&&!(lvWake&&!lvWake.released))lvWake=await wl.request('screen')}catch(e){}}
function lvWakeOff(){if(lvWake)try{lvWake.release()}catch(e){}lvWake=null}
/* Hintergrund: der Browser hält GPS und Zeitgeber an. Beim Verstecken festhalten, beim Zurückkehren sofort senden (Warteschlange) und die Lücke protokollieren. */
function lvVis(){if(!LV.on)return;if(document.visibilityState==='hidden'){LV.hidAt=Date.now();ul('Senden pausiert','Seite im Hintergrund');lvSave();return}
  lvWakeOn();const gap=LV.hidAt?Date.now()-LV.hidAt:0;LV.hidAt=0;ul('Senden fortgesetzt','nach '+Math.round(gap/60000)+' min · Warteschlange '+LV.q.length);lvFlush()}
document.addEventListener('visibilitychange',lvVis);
let lvHidWait=false;const waitFix=ms=>new Promise(res=>{const t0=Date.now();lvHidWait=false;const k=setInterval(()=>{const f=S.fix;if(typeof document!=='undefined'&&document.visibilityState==='hidden')lvHidWait=true;if(f&&f.t>t0-15000&&!(f.acc>100)){clearInterval(k);res(f)}else if(Date.now()-t0>ms||(S.watch==null&&S.err&&S.err!=='Warte auf GPS …')){clearInterval(k);res(null)}},300)});
/* Grund, warum kein Fix kam: Code fürs Protokoll, kurzer Klartext für den Piloten */
function noFix(){const f=S.fix;if(S.err&&/Erlaubnis/.test(S.err))return['gps-erlaubnis','GPS nicht erlaubt – in den Einstellungen erlauben.'];
  if(S.err&&/kein GPS|sichere Verbindung|nicht verfügbar/.test(S.err))return['gps-fehlt',S.err];
  if(lvHidWait)return['hintergrund','Seite war im Hintergrund – Cockpit offen lassen und nochmals starten.'];
  if(f&&f.acc>100)return['gps-ungenau','Kein genauer GPS-Fix (± '+Math.round(f.acc)+' m) – Gerät ohne GPS? Live braucht ein Handy mit GPS.'];
  return['gps-timeout','Kein GPS-Fix innert 30 s – unter freiem Himmel nochmals versuchen.']}
async function liveStart(o){o=o||{};if(!trackOn())return{error:'Für dieses Konto ist «Fahrt verfolgen» nicht freigeschaltet.'};if(LV.on)return{error:'Dieses Handy sendet schon: «'+LV.title+'».'};
  ul('Start','warte auf GPS');startGps();const f=await waitFix(o.wait||30000);if(!f){const r=noFix();if(!(S.open||(S.rec&&S.rec.on)))stopGps();ul('Start fehlgeschlagen',r[0]);return{error:r[1]+' Fahrt nicht gestartet.',code:r[0]}}
  const now=Date.now(),c=await lvPost({action:'create',title:String(o.title||'').trim()||'Fahrt '+cday(now)+' '+clk(now),kind:o.kind||(o.type==='gas'?'gas':'hot'),type:o.type||(o.kind==='gas'?'gas':'hot'),site:o.site||'',tz:(window.B&&B.zcalc?B.zcalc(cz()):null),t0:now,trip:o.trip||undefined,plan:o.plan&&o.plan.length>1?thin(o.plan,600).map(p=>({lat:p.lat,lon:p.lon,t:p.t,alt:altOf(p)})):undefined});
  if(!c.ok){if(!(S.open||(S.rec&&S.rec.on)))stopGps();ul('Anlegen fehlgeschlagen',c.status_?'HTTP '+c.status_+(c.code?' '+c.code:''):'offline');return{error:whyL(c,'Die Fahrt konnte nicht angelegt werden – bitte nochmals versuchen.'),code:c.code||'create'}}
  LV.q=[];LV.seq=0;LV.nAck=0;LV.net=false;LV.hidAt=0;LV.ride=c.id;LV.title=c.ride.title;LV.vkey='';LV.on=true;ul('Live gestartet',rid(c.id));
  /* Aufzeichnung beginnt erst beim Abheben (Cockpit «Bereit»); die Live-Fahrt sendet schon am Boden, damit die Crew den Startplatz sieht */
  if(!(S.rec&&S.rec.on)&&!S.arm){S.arm=true;S.base=null;S.armT=Date.now();save()}LV.err='';LV.txt='';LV.seq++;LV.q.push(livePt(f,motion(S.fx),vario(S.fx),LV.seq));lvSave();lvStart();lvWakeOn();updBadge();
  await lvFlush();if(o.open!==false&&!S.open)open(o.sel||'');render();return{ok:true,id:c.id,title:LV.title}}
async function liveEnd(){if(!LV.ride)return{error:'Keine Fahrt aktiv.'};const id=LV.ride;LV.ending=true;if(LV.on)await lvFlush();
  /* «Fahrt beenden» beendet auch die Aufzeichnung (gleicher Weg) */
  if(S.rec&&S.rec.on){try{finish()}catch(e){}}
  let j={};try{j=await lvPost({action:'end',id})}catch(e){j={reason:'Server nicht erreichbar'}}
  const net=!j.ok&&!j.status_;LV.on=false;ul('Live beendet',rid(id)+' · '+(LV.nAck||0)+(LV.nAck===1?' Punkt':' Punkte')+(net?' · Beenden wird nachgeholt':''));if(!net&&!LV.q.length)LV.q=[];LV.txt='Fahrt beendet';lvStop();lvWakeOff();lvSave();if(!S.open&&!(S.rec&&S.rec.on))stopGps();updBadge();render();
  /* Strasi: letzter Stand der Analyse und des Lerneintrags von diesem (sendenden) Gerät */
  try{if(root.BWLV&&root.BWLV.finish)root.BWLV.finish(id)}catch(e){}
  LV.ending=false;try{if(root.BWLV&&root.BWLV.beacon)root.BWLV.beacon()}catch(e){}
  /* ohne Netz: Rest bleibt in der Warteschlange und Beenden wird beim nächsten Netz nachgeholt */
  if(net||LV.q.length){LV.endLater=id;lvSave()}
  return j.ok?{ok:true,id}:{error:whyL(j,'Beenden ist gerade nicht möglich – wird automatisch nachgeholt.')}}
/* Ansichts-Link der laufenden Fahrt: einmal erzeugen und auf diesem Gerät merken (der Server kennt nur den Fingerabdruck); teilen oder kopieren */
async function liveLink(){if(!LV.ride)return{error:'Keine Fahrt aktiv.'};if(!LV.vkey){const j=await lvPost({action:'view',id:LV.ride});if(!j.ok)return{error:whyL(j,'Der Link konnte nicht erzeugt werden – bitte nochmals versuchen.')};LV.vkey=j.key;lvSave()}
  const url=location.origin+'/track.html#v='+LV.vkey;try{if(navigator.share){await navigator.share({title:LV.title,text:'Fahrt live verfolgen: '+LV.title,url});return{ok:true,url,shared:true}}}catch(e){}
  try{await navigator.clipboard.writeText(url);return{ok:true,url}}catch(e){try{prompt('Ansichts-Link',url)}catch(_){}return{ok:true,url}}}
/* Ansichts-Link nur erzeugen (für die Crew-Nachricht), ohne Teilen-Dialog */
async function liveUrl(){if(!LV.ride)return{error:'Keine Live-Fahrt aktiv.'};if(!LV.vkey){const j=await lvPost({action:'view',id:LV.ride});if(!j.ok)return{error:whyL(j,'Der Link konnte nicht erzeugt werden – bitte nochmals versuchen.')};LV.vkey=j.key;lvSave()}return{ok:true,url:location.origin+'/track.html#v='+LV.vkey}}
/* Nachreichen nach «Fahrt beenden» ohne Netz: Restpunkte senden, dann die Fahrt beenden */
async function lvLater(){const id=LV.endLater;if(!id||LV.on||LV.busy)return;try{if(LV.q.length){const pts=LV.q.slice(0,500),j=await lvPost({ride:id,points:pts});if(j.ok||j.status_===409)LV.q=liveAck(LV.q,Math.max(j.seq||0,pts[pts.length-1].seq));if(j.status_===409)LV.q=[]}
  if(!LV.q.length){const e=await lvPost({action:'end',id});if(e.ok||e.status_===404||e.status_===403){LV.endLater=null;try{root.BWLV&&root.BWLV.finish&&root.BWLV.finish(id)}catch(_){}}}lvSave()}catch(e){}}
if(typeof root.addEventListener==='function')root.addEventListener('online',lvLater);setInterval(lvLater,60000);setTimeout(lvLater,5000);
root.BWC.lvLater=lvLater;
root.BWC.recToggle=()=>recToggle();root.BWC.recOn=()=>!!(S.rec&&S.rec.on);
root.BWC.liveStart=liveStart;root.BWC.liveEnd=liveEnd;root.BWC.liveLink=liveLink;root.BWC.LV=LV;root.BWC.lvState=lvState;root.BWC.lvFlush=lvFlush;root.BWC.lvVis=lvVis;
/* Akkustand (Battery-API, nicht in jedem Browser) – geht als Bordwert mit */
try{if(navigator.getBattery)navigator.getBattery().then(b=>{const u=()=>{LV.bat=Math.round(b.level*100)};u();b.addEventListener&&b.addEventListener('levelchange',u)}).catch(()=>{})}catch(e){}
/* «Fahrt starten» im Fahrtdetail gibt es nicht mehr (16.12.2026): gestartet wird aus «Meine Fahrten» (start) oder mit «Cockpit ohne Plan» */
if(LV.on)setTimeout(()=>{const go=()=>{ul('Live fortgesetzt','nach Neuladen · '+rid(LV.ride)+' · Warteschlange '+LV.q.length);LV.hidAt=0;lvStart();updBadge();lvFlush()};if(trackOn())go();else setTimeout(()=>{if(trackOn())go()},4000)},2500);

/* ---------- öffnen / schliessen ---------- */
/* Start am Fahrtag – nur aus «Meine Fahrten» (mit Plan der beobachteten Fahrt) oder «Cockpit ohne Plan» (o = {}):
   o = {trip, title, site, t0, kind (alpen|weit|eco|gas|region|hot), plan:[{lat,lon,t,alt}]}. Das Cockpit öffnet sich «Bereit»: die Aufzeichnung beginnt beim Abheben. */
function start(o){o=o||{};const run=S.rec&&S.rec.on;
  if(run&&(S.trip&&S.trip.id||null)!==(o.trip||null)){open('');say('Es läuft schon eine Aufzeichnung («'+(S.rec.title||'Fahrt')+'») – erst beenden.');return false}
  if(!run){const k=o.kind==='gas'?'gas':o.kind==='eco'?'eco':'hot',same=S.trip&&o.trip&&S.trip.id===o.trip;S.kind=k;S.sel=null;
    S.trip=o.trip?{id:o.trip,title:String(o.title||'').slice(0,140),site:String(o.site||'').slice(0,80),t0:o.t0||null,kind:o.kind||k}:null;
    S.plan=o.plan&&o.plan.length>1?{title:o.title||'Geplante Fahrt',kind:k,site:o.site||'',path:thin(o.plan,600).map(p=>({lat:+p.lat,lon:+p.lon,t:p.t,alt:altOf(p)}))}:null;
    if(!same)S.chk={};S.arm=true;S.armT=Date.now();S.base=null;S.land={ask:false,no:0};S.done=null;S.rp={busy:false,msg:'',res:null,edit:false,open:false};preKey='';save()}
  open('');return true}
function open(sel){const ov=build();if(sel){const p=planOf(sel);S.sel=sel;S.kind=kindOf(sel);if(p)S.plan=p;else if(!(S.rec&&S.rec.on))S.plan=null}
  S.open=true;S.fitted=false;preKey='';{const r=$('#ck-rp');if(r)r.dataset.k=''}S.msg=S.rec&&S.rec.on?'Aufzeichnung läuft weiter (seit '+clk(S.rec.t0)+').':S.arm?'Bereit – die Aufzeichnung beginnt beim Abheben.':'';ov.hidden=false;document.documentElement.classList.add('ck-on');
  startGps();wake();if(S.tick)clearInterval(S.tick);S.tick=setInterval(render,1000);updBadge();render();setTimeout(()=>drawMap(true),60)}
function close(){const ov=$('#cockpit');S.open=false;if(ov)ov.hidden=true;document.documentElement.classList.remove('ck-on');if(S.tick)clearInterval(S.tick);S.tick=null;unwake();
  if(!(S.rec&&S.rec.on)&&!LV.on&&!S.arm)stopGps();save();updBadge();try{root.BWMF&&root.BWMF.render&&root.BWMF.render()}catch(e){}}
/* läuft die Aufzeichnung bei geschlossenem Cockpit weiter: kleiner Knopf zurück */
function updBadge(){let b=$('#ck-badge');const on=!S.open&&((S.rec&&S.rec.on)||LV.on||S.arm);if(!on){if(b)b.remove();return}
  if(!b){b=document.createElement('button');b.type='button';b.id='ck-badge';b.setAttribute('data-cockpit','');document.body.appendChild(b)}b.textContent=S.rec&&S.rec.on?'● Aufzeichnung läuft – Cockpit':LV.on?'● Live – Cockpit':'Cockpit bereit';b.classList.toggle('arm',!(S.rec&&S.rec.on)&&!LV.on)}
document.addEventListener('click',e=>{const t=e.target;const b=t&&t.closest&&t.closest('[data-cockpit]');if(!b)return;e.preventDefault();open(b.getAttribute('data-cockpit')||'')});
/* nach dem Neuladen: laufende Aufzeichnung (letzter Punkt jünger als 30 min) gleich wieder öffnen */
{const r=S.rec;if(r&&r.on){const l=r.pts[r.pts.length-1],tl=l?l.t:r.t0;if(Date.now()-tl<30*60000)setTimeout(()=>open(''),1500);else finish()}else if(S.arm)setTimeout(()=>open(''),1500)}
/* Stand für «Meine Fahrten»: läuft eine Fahrt (Cockpit offen, bereit oder Aufzeichnung)? */
function state(){return{open:S.open,arm:S.arm,rec:!!(S.rec&&S.rec.on),t0:S.rec&&S.rec.on?S.rec.t0:null,trip:S.trip?S.trip.id:null,title:S.trip?S.trip.title:S.rec&&S.rec.title||'',live:!!LV.on}}
root.BWC.flown=flown;root.BWC.open=open;root.BWC.close=close;root.BWC.start=start;root.BWC.state=state;root.BWC.finish=finish;root.BWC.endFlight=endFlight;root.BWC.replan=replan;root.BWC.crewLink=crewLink;root.BWC.tracks=()=>{const L=ls.get(LTR,[]);return Array.isArray(L)?L:[]};root.BWC.delTrack=id=>{const L=root.BWC.tracks().filter(x=>x&&x.id!==id&&x.trip!==id);ls.set(LTR,L);if(S.last&&(S.last.id===id||S.last.trip===id))S.last=null;if(S.done&&(S.done.id===id||S.done.trip===id))S.done=null;return L.length};root.BWC.S=S;
})();
