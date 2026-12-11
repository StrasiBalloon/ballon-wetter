/* Cockpit: Rechenlogik aus cockpit.js (IST-Wind aus GPS-Fixen, Höhenbänder, Vergleich mit dem Modell, Korrektur k/dd, Querabstand zur Bahn).
   Lädt core.js und cockpit.js in Node ohne DOM. */
const fs=require('fs'),path=require('path'),R=path.join(__dirname,'..');global.window=globalThis;
eval(fs.readFileSync(path.join(R,'core.js'),'utf8'));eval(fs.readFileSync(path.join(R,'cockpit.js'),'utf8'));
const B=window.B,C=window.BWC;let bad=0;const ok=(c,t)=>{if(!c)bad++;console.log((c?'ok   ':'FAIL ')+t)};const near=(a,b,e)=>Math.abs(a-b)<=e;
ok(C&&typeof C.windSamples==='function'&&typeof document==='undefined','cockpit.js lädt ohne DOM, BWC vorhanden');

/* 1 synthetische Spur mit bekanntem Wind: 8 m/s Richtung 60° (aus WSW), Fix jede Sekunde, mit leichtem GPS-Rauschen, B.advance unabhängig vom Cockpit */
function track(u,v,n,z0,vz,t0,lat,lon,noise){const fx=[];let la=lat||46.95,lo=lon||7.6;let s=1;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647-0.5};
  for(let i=0;i<n;i++){fx.push({lat:la+(noise?rnd()*noise/111320:0),lon:lo+(noise?rnd()*noise/76000:0),t:t0+i*1000,alt:z0+vz*i});const p=B.advance(la,lo,u,v,1);la=p[0];lo=p[1]}return fx}
const t0=Date.UTC(2026,11,10,8),sp=8,hd=60,u=sp*Math.sin(hd*Math.PI/180),v=sp*Math.cos(hd*Math.PI/180);
let fx=track(u,v,600,1500,0,t0,46.95,7.6,4),ss=C.windSamples(fx);
const mu=ss.reduce((a,s)=>a+s.u,0)/ss.length,mv=ss.reduce((a,s)=>a+s.v,0)/ss.length;
ok(ss.length>=8&&ss.every(s=>(s.t-s.t0)>=40000&&(s.t-s.t0)<=90000),'Fenster 40–90 s: '+ss.length+' Messungen aus 10 min');
ok(near(Math.hypot(mu,mv),sp,0.15)&&near(C.hdg(mu,mv),hd,1.5),'Wind zurück: '+Math.hypot(mu,mv).toFixed(2)+' m/s nach '+C.hdg(mu,mv).toFixed(1)+'° (soll 8 m/s nach 60°)');
ok(ss.every(s=>near(s.z,1500,0.01)),'mittlere Höhe des Fensters');
/* Lücke im GPS: Fenster über > 90 s werden nicht gebildet */
{const g=fx.slice(0,30).concat(fx.slice(200,260));const s2=C.windSamples(g);ok(s2.every(s=>(s.t-s.t0)<=90000),'GPS-Lücke: kein Fenster über 90 s')}

/* 2 Höhenbänder füllen sich beim Steigen: 1 m/s Steigen, Wind dreht mit der Höhe */
{const bands={};let t=t0,la=46.95,lo=7.6,fx2=[];for(let i=0;i<900;i++){const z=1000+1*i,h=30+(z-1000)/10,w=[6*Math.sin(h*Math.PI/180),6*Math.cos(h*Math.PI/180)];fx2.push({lat:la,lon:lo,t,alt:z});const p=B.advance(la,lo,w[0],w[1],1);la=p[0];lo=p[1];t+=1000}
  for(const s of C.windSamples(fx2))C.bandAdd(bands,s);const ks=Object.keys(bands).map(Number).sort((a,b)=>a-b);
  ok(ks.length>=8&&ks[0]===1000&&ks[ks.length-1]>=1700,'Steigen 1000→1900 m: '+ks.length+' Bänder '+ks[0]+'…'+ks[ks.length-1]);
  const b=bands[1500],h=C.hdg(b.u,b.v);ok(near(h,30+(b.zm-1000)/10,3),'Band 1500–1600: Kurs '+h.toFixed(1)+'° bei '+b.zm.toFixed(0)+' m');
  /* exponentielle Glättung: neue Messung im selben Band verschiebt den Wert, ältere zählt weniger */
  const bb={};C.bandAdd(bb,{t:0,u:10,v:0,z:1550});C.bandAdd(bb,{t:60000,u:0,v:10,z:1560});const x=bb[1500];ok(x.n===2&&x.u<10&&x.u>0&&x.v>0&&x.v<10,'Glättung: n=2, u '+x.u.toFixed(2)+', v '+x.v.toFixed(2));
  C.bandAdd(bb,{t:4*36e5,u:0,v:10,z:1560});ok(x.v>9.9,'nach 4 h zählt fast nur die neue Messung')}

/* 3 Richtungsdifferenz über 0/360° */
ok(C.angN(5-355)===10&&C.angN(355-5)===-10&&C.angN(180)===-180&&C.angN(270)===-90&&C.angN(-270)===90,'angN: 5° gegen 355° = +10°, umgekehrt −10°');
{const bands={1500:{z:1500,zm:1550,u:Math.sin(5*Math.PI/180)*5,v:Math.cos(5*Math.PI/180)*5,t:t0,n:3}};
  const R0=C.compare(bands,()=>[Math.sin(355*Math.PI/180)*4,Math.cos(355*Math.PI/180)*4],t0+120000)[0];
  ok(near(R0.dd,10,1e-6)&&near(R0.dk,3.6,1e-6)&&near(R0.age,2,1e-9),'Vergleich: IST 5° gegen Modell 355° → +10° rechts, +3.6 km/h, Alter 2 min');
  ok(R0.lv===0&&C.devLevel(20,0,5)===1&&C.devLevel(-40,0,5)===2&&C.devLevel(40,0,1)===0&&C.devLevel(0,12,5)===2,'Farbe nach Abweichung (Richtung nur mit Wind)')}

/* 4 Korrektur k/dd: Median aus frischen Bändern mit genug Wind, gleiche Konvention wie windF (im Uhrzeigersinn positiv) */
{const mk=(z,ihd,isp,mhd,msp,ageMin)=>({z,zm:z+50,u:isp*Math.sin(ihd*Math.PI/180),v:isp*Math.cos(ihd*Math.PI/180),t:t0-ageMin*60000,n:2,_m:[msp*Math.sin(mhd*Math.PI/180),msp*Math.cos(mhd*Math.PI/180)]});
  const bands={};[[1000,100,6,90,5,5],[1100,355,6,345,5,10],[1200,12,7.2,0,6,20],[1300,200,0.8,100,0.5,5],[1400,90,9,0,5,200]].forEach(a=>{bands[a[0]]=mk(...a)});
  const rows=C.compare(bands,(z,b)=>b._m,t0),c=C.corrFrom(rows);
  ok(c&&c.n===3&&near(c.dd,10,1e-6)&&near(c.k,1.2,1e-6),'Korrektur aus 3 Bändern (schwach/alt ausgelassen): k='+(c&&c.k.toFixed(3))+' dd='+(c&&c.dd.toFixed(1))+'°');
  ok(/dreht 10° rechts/.test(C.corrText(c))&&/20 % stärker/.test(C.corrText(c))&&/3 Höhenbändern der letzten 20 min/.test(C.corrText(c)),'Satz: «'+C.corrText(c)+'»');
  /* mit dieser Korrektur liefert windF genau den gemessenen Wind */
  /* gleichförmiges Windfeld 90°/5 m/s (alle Höhen), dann B.windF mit gesetzter Korrektur */
  const nz=200,tb=new Float32Array(2*nz*2);for(let i=0;i<tb.length;i+=2){tb[i]=5;tb[i+1]=0}const F={lats:[46,47],lons:[7,8],t0:t0,nh:2,e:[[0,0],[0,0]],tab:[[tb,tb],[tb,tb]]};
  const w0=B.windF0(F,46.5,7.5,1500,t0);B.CORR.k=c.k;B.CORR.dd=c.dd;B.CORR.on=true;const w=B.windF(F,46.5,7.5,1500,t0);B.CORR.on=false;B.CORR.k=1;B.CORR.dd=0;
  ok(near(B.heading(w0[0],w0[1]),90,1e-6)&&near(B.heading(w[0],w[1]),100,1e-4)&&near(Math.hypot(w[0],w[1]),6,1e-4),'Konvention wie B.windF: Modell 90°/5 m/s mit Korrektur → '+B.heading(w[0],w[1]).toFixed(1)+'°/'+Math.hypot(w[0],w[1]).toFixed(2)+' m/s (gemessen 100°/6)');
  ok(C.corrFrom(rows.filter(r=>r.z===1300))===null,'nur schwacher Wind → keine Korrektur')}

/* 5 Querabstand zur Bahn links/rechts, Soll-Höhe und -Zeit */
{const P=[{lat:47,lon:7,t:t0,ft:3000},{lat:47,lon:7.3,t:t0+36e5,ft:6000}];/* Bahn nach Osten, Höhe in ft */
  const n=C.crossTrack(P,47.018,7.15),s=C.crossTrack(P,46.982,7.15);
  ok(n.side==='links'&&n.sgn===-1&&near(n.d,2.0,0.05),'nördlich einer Ostbahn = links, '+n.d.toFixed(2)+' km');
  ok(s.side==='rechts'&&s.sgn===1&&near(s.d,2.0,0.05),'südlich = rechts, '+s.d.toFixed(2)+' km');
  ok(near(n.alt,4500*0.3048,1)&&near(n.t,t0+18e5,60000),'Soll-Höhe '+n.alt.toFixed(0)+' m und Soll-Zeit in der Mitte');
  const Q=[{lat:47,lon:7,t:t0,alt:1000},{lat:47.3,lon:7,t:t0+36e5,alt:2000}];/* Bahn nach Norden, Höhe in m */
  const e=C.crossTrack(Q,47.15,7.03);ok(e.side==='rechts'&&near(e.d,0.03*111.32*Math.cos(47*Math.PI/180),0.05)&&near(e.alt,1500,1),'Nordbahn: östlich = rechts, Soll-Höhe 1500 m');
  ok(C.crossTrack(Q,46.9,7).off===true&&C.crossTrack(Q,47.1,7).off===false,'vor dem Anfang der Bahn = ausserhalb des Plans')}

/* 6 Instrumente: Steigen, Fahrt, Kurs, Aufzeichnungsregel, Strecke, Ausdünnen */
{const f=track(3,-3,30,1200,1.5,t0);ok(near(C.vario(f),1.5,1e-6),'Steigen 1.5 m/s aus der Höhe');const mo=C.motion(f);ok(near(mo.kmh,Math.hypot(3,3)*3.6,0.2)&&near(mo.hd,135,0.5),'Fahrt '+mo.kmh.toFixed(1)+' km/h, Kurs '+mo.hd.toFixed(1)+'°');
  const a={lat:47,lon:7,t:0,alt:1000};ok(!C.recKeep(a,{lat:47.001,lon:7,t:2000,alt:1000})&&C.recKeep(a,{lat:47.001,lon:7,t:3000,alt:1000})&&!C.recKeep(a,{lat:47.00001,lon:7,t:10000,alt:1000})&&C.recKeep(a,{lat:47,lon:7,t:31000,alt:1000})&&C.recKeep(a,{lat:47,lon:7,t:4000,alt:1006}),'Aufzeichnung: höchstens alle 3 s, ab 15 m (oder 5 m Höhe), spätestens alle 30 s');
  const st=C.trackStats([{lat:47,lon:7,alt:900},{lat:47.1,lon:7,alt:1800},{lat:47.2,lon:7,alt:1200}]);ok(near(st.dist,22.264,0.01)&&st.maxAlt===1800,'Strecke '+st.dist.toFixed(2)+' km, max. 1800 m');
  const big=Array.from({length:5000},(_,i)=>({i}));const th=C.thin(big,1500);ok(th.length===1500&&th[0].i===0&&th[1499].i===4999,'Ausdünnen auf 1500 Punkte, Anfang und Ende bleiben');
  const A=C.ahead(47,7,10,0,[10,20,30]);ok(near(B.dist(47,7,A[2].lat,A[2].lon),18,0.05)&&A[0].min===10,'Vorausblick 30 min bei 36 km/h = 18 km')}


/* Güte: starkes Steigen/Sinken verfälscht (Grenze 2.5 m/s), Beschleunigen ebenso */
{ok(C.vsFactor(0.5)===1&&C.vsFactor(-1)===1,'bis 1 m/s Steigen/Sinken volle Güte');
  ok(near(C.vsFactor(2.5),0.5,1e-9)&&near(C.vsFactor(-1.75),0.75,1e-9),'bis 2.5 m/s leichter Abzug (0.5 bei 2.5, gleich für Sinken)');
  ok(C.vsFactor(3.5)<0.12&&C.vsFactor(-4)<0.06,'über 2.5 m/s zählt kaum noch: '+C.vsFactor(3.5).toFixed(2)+' bei 3.5 m/s');
  const calm=C.windSamples(track(u,v,200,1500,0.3,t0,46.95,7.6,0)),fast=C.windSamples(track(u,v,200,1500,3.5,t0,46.95,7.6,0)),sink=C.windSamples(track(u,v,200,3000,-3,t0,46.95,7.6,0));
  ok(calm.every(s=>s.w>0.85&&!s.fast),'ruhige Fahrt: Güte '+calm[0].w.toFixed(2));
  ok(fast.length&&fast.every(s=>s.w<0.1&&s.fast)&&sink.every(s=>s.w<0.15&&s.fast),'3.5 m/s Steigen / 3 m/s Sinken: Güte '+fast[0].w.toFixed(2)+' / '+sink[0].w.toFixed(2)+', als schnell markiert');
  const cl=C.windSamples(track(u,v,200,1500,2,t0,46.95,7.6,0))[0];ok(near(cl.zRaw-cl.z,24,0.5),'Nachlauf: bei 2 m/s Steigen gehört der Wind 24 m tiefer');
  /* Beschleunigen im Fenster: erste Hälfte 4 m/s, zweite 10 m/s */
  const acc=[];{let la=46.95,lo=7.6;for(let i=0;i<70;i++){acc.push({lat:la,lon:lo,t:t0+i*1000,alt:1500});const p=B.advance(la,lo,i<35?4:10,0,1);la=p[0];lo=p[1]}}
  const sa=C.windSamples(acc)[0];ok(sa&&sa.w<0.35,'Beschleunigen im Fenster senkt die Güte: '+sa.w.toFixed(2));
  /* gute Messung bleibt, wenn danach eine schlechte aus starkem Steigen ins gleiche Band fällt */
  const bq={};C.bandAdd(bq,{t:0,u:8,v:0,z:1550,w:1,vs:0});C.bandAdd(bq,{t:60000,u:0,v:8,z:1550,w:0.05,vs:3.5});ok(bq[1500].u>7.4&&bq[1500].v<0.6,'schlechte Messung verschiebt das Band kaum: u '+bq[1500].u.toFixed(2));
  /* Korrektur: unsicheres Band wird nicht gewertet */
  const mk=(z,ih,isp,q)=>({z,age:2,q,ist:{sp:isp,hd:ih},mod:{sp:5,hd:100},dd:C.angN(ih-100)});
  const c2=C.corrFrom([mk(1000,110,6,1),mk(1100,112,6,0.9),mk(1200,170,12,0.1)]);ok(c2&&c2.n===2&&c2.skip===1&&near(c2.dd,11,1.5)&&near(c2.k,1.2,0.01),'Korrektur ohne unsicheres Band: dd '+c2.dd+'°, k '+c2.k+', 1 Band nicht gewertet');
  ok(C.corrFrom([mk(1200,170,12,0.1)])===null,'nur unsichere Messungen → keine Korrektur')}
/* Live senden: Warteschlange */
{const q=[];const f=(t,o)=>Object.assign({t,lat:46.95123456,lon:7.6,alt:1234.56,acc:7},o||{});let seq=0;
  for(let t=0;t<10000;t+=1000)if(C.liveKeep(q,f(t)))q.push(C.livePt(f(t),{kmh:12.34,hd:87.6},0.456,++seq));
  ok(q.length===5&&q[0].lat===46.951235&&q[0].alt===1234.6&&q[0].speed_kmh===12.3&&q[0].course===88&&q[0].vario_ms===0.46&&q[0].accuracy===7,'Live: höchstens alle 2 s ein Punkt, gerundet ('+q.length+' aus 10 s)');
  ok(C.liveAck(q,3).map(p=>p.seq).join()==='4,5','Quittung bis Laufnummer 3 → nur 4 und 5 bleiben');
  const big=[];for(let i=1;i<=9000;i++)big.push({seq:i});const c=C.liveCap(big,6000);ok(c.length<=6000&&c[0].seq===1&&c[c.length-1].seq===9000&&c.slice(-3000).every((p,i,a)=>!i||p.seq===a[i-1].seq+1),'lange Funkstille: Warteschlange begrenzt ('+c.length+'), neueste Punkte vollständig')}
console.log(bad?bad+' FEHLER':'alle Cockpit-Tests bestanden');process.exit(bad?1:0);
