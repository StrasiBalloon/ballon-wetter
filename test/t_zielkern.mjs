/* Reiter «Ziel» – Rechenkern (zielcore.js), 1.1.2027: Rückwärtsplanung «Ziel angeben, Startplatz finden».
   Geprüft mit erfundenem Wind (kein Netz, keine Wetterdaten):
   - Rückwärtsbahn = Umkehrung der Vorwärtsfahrt (auch bei Wind, der sich mit Ort und Zeit ändert);
   - solve() findet von einem Startplatz die Höhe bzw. zwei Höhen nacheinander, mit Landung am Ziel zur gewünschten Zeit;
   - ein Startplatz in der falschen Richtung wird NICHT schöngerechnet (grosser Abstand bleibt gross);
   - Gelände auf Fahrhöhe wird erkannt und eine höhere Fahrt vorgezogen;
   - ausserhalb des Windfelds gibt es kein Ergebnis statt eines falschen;
   - Umriss der Startfläche (Hülle), Fahrhöhen-Stufen;
   - Fahrt in Abschnitten (2.1.2027): Anflug tief im Talwind, Zwischenpunkte, «wann absteigen», Gelände zwischen Zwischenpunkt und Ziel.
   Aufruf: node test/t_zielkern.mjs */
import fs from 'fs';import vm from 'vm';import path from 'path';import {fileURLToPath} from 'url';
const R=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const c={console,Math,Date,JSON,Float32Array,Float64Array,Int16Array,Uint8Array,Uint8ClampedArray,Map,Set,WeakMap,WeakSet,Array,Object,Number,String,Boolean,RegExp,Error,isFinite,isNaN,parseInt,parseFloat,Infinity,NaN,Intl,Symbol,Promise,setTimeout};
c.window=c;c.globalThis=c;vm.createContext(c);for(const f of['core.js','zielcore.js'])vm.runInContext(fs.readFileSync(R+'/'+f,'utf8'),c,{filename:f});
const B=c.B,Z=c.ZIEL,rad=Math.PI/180,T0=Date.UTC(2027,0,6,7,0),TGT={lat:46.73,lon:12.22,elev:1200};
/* Wind «aus» Richtung dd (Grad) mit v m/s → [u,v] */
const from=(dd,v)=>[-v*Math.sin(dd*rad),-v*Math.cos(dd*rad)];
/* 1: gleichmässiger Wind aus West, 5 m/s: 60 min zurück = 18 km westlich */
{const w=()=>from(270,5),p=Z.back(w,TGT.lat,TGT.lon,2000,T0,60,2),e=p[p.length-1],d=B.dist(TGT.lat,TGT.lon,e.lat,e.lon),br=B.bearing(TGT.lat,TGT.lon,e.lat,e.lon);
  ok(p.length===31&&Math.abs(d-18)<0.15&&Math.abs(br-270)<1.5&&e.t===T0-3600000&&!p.cut,'Rückwärtsbahn: 60 min bei 5 m/s Westwind enden 18 km westlich des Ziels ('+d.toFixed(2)+' km, '+br.toFixed(0)+'°)')}
/* 2: Wind dreht mit der Höhe, ändert sich mit Ort und Zeit – zurück und wieder vor landet am Ziel */
const wTurn=(lat,lon,z,t)=>{const dd=250+(z-1200)/1000*35+(lat-46.7)*40,v=3+(z-1200)/1000*2.2+Math.sin((t-T0)/3600000)*0.8+(lon-12.2)*2;return from(dd,Math.max(0.5,v))};
{let worst=0;for(const z of[1500,2200,3000]){const p=Z.back(wTurn,TGT.lat,TGT.lon,z,T0,90,2),e=p[p.length-1],f=B.traj(wTurn,e.lat,e.lon,z,e.t,90,2),g=f[f.length-1];worst=Math.max(worst,B.dist(g.lat,g.lon,TGT.lat,TGT.lon)*1000)}
  ok(worst<25,'Rückwärts und wieder vorwärts (B.traj) trifft das Ziel auf allen Höhen, grösster Fehler '+worst.toFixed(1)+' m')}
/* 3: Startplatz genau auf der Rückwärtsbahn einer Höhe → solve findet diese Höhe, Landung am Ziel zur Zeit */
const flat=()=>1200,L=Z.levels(1200,3600,100,14);
{ok(L[0]===1400&&L[L.length-1]<=3600&&L.length<=14&&L.every((z,i)=>!i||z>L[i-1]),'Fahrhöhen: ab 150 m über Grund aufgerundet, höchstens 14 Stufen bis zur Höchsthöhe ('+L.join(', ')+')');
  const wS=(lat,lon,z)=>from(240+(z-1200)/1000*40,4+(z-1200)/1000*2),zz=L[3];
  /* Startpunkt: eine echte Fahrt rückwärts nachgebaut – Vorwärtsfahrt von einem Punkt, den wir durch Probieren so legen, dass die Landung am Ziel liegt */
  const guess=Z.back(wS,TGT.lat,TGT.lon,zz,T0,55,1),e=guess[guess.length-1],site={lat:e.lat,lon:e.lon,elev:1200,n:'Test'};
  const r=Z.solve(wS,flat,site,TGT,T0,{levels:L,durMin:30,durMax:90,climb:2,sink:2});
  ok(r&&!r.none&&r.miss<400,'Startplatz auf der Rückwärtsbahn von '+zz+' m: Landung '+Math.round(r.miss)+' m neben dem Ziel (Höhe'+(r.kind===2?'n ':' ')+r.legs.map(l=>l.z).join(' → ')+' m)');
  ok(Math.abs(r.land.t-T0)<90000,'… Landung zur gewünschten Zeit (Abweichung '+Math.round(Math.abs(r.land.t-T0)/1000)+' s)');
  ok(r.t0<T0&&r.dur>=25&&r.dur<=100&&r.path[0].alt===1200&&Math.abs(r.land.alt-1200)<1,'… Startzeit vor der Ankunft, Dauer '+Math.round(r.dur)+' min, Start und Landung am Boden');
  const top=Math.max(...r.path.map(p=>p.alt));ok(top<=Math.max(...r.legs.map(l=>l.z))+1&&top>=1400,'… steigt auf die Fahrhöhe und nicht darüber ('+Math.round(top)+' m)')}
/* 4: zwei Höhen nötig – Startplatz zwischen den Bahnen zweier Höhen */
{const wS=(lat,lon,z)=>z<2000?from(270,4):from(200,6);/* unten aus West, oben aus Südsüdwest */
  const a=Z.back(wS,TGT.lat,TGT.lon,1600,T0,30,1).pop(),b=Z.back(wS,a.lat,a.lon,2600,a.t,25,1).pop(),site={lat:b.lat,lon:b.lon,elev:1200};
  const r=Z.solve(wS,flat,site,TGT,T0,{levels:Z.levels(1200,3200,200,14),durMin:30,durMax:90});
  ok(r&&r.kind===2&&r.miss<700&&r.legs[0].z>=2000&&r.legs[1].z<2000,'zwei Höhen: erst oben ('+(r&&r.legs[0].z)+' m), dann unten ('+(r&&r.legs[1]&&r.legs[1].z)+' m) – '+Math.round(r.miss)+' m neben dem Ziel');
  ok(r.one&&r.one.miss>r.miss*1.5,'… mit nur einer Höhe wäre es deutlich schlechter ('+Math.round(r.one.miss)+' m)')}
/* 5: falsche Richtung – der Startplatz liegt im Lee des Ziels: kein Schönrechnen */
{const w=()=>from(270,5),site={lat:TGT.lat,lon:TGT.lon+0.2,elev:1200},r=Z.solve(w,flat,site,TGT,T0,{levels:L,durMin:30,durMax:90});
  ok(r&&r.miss>15000,'Startplatz östlich des Ziels bei Westwind: Abstand bleibt gross ('+Math.round(r.miss/1000)+' km), kein Scheintreffer')}
/* 6: Gelände – ein Rücken zwischen Start und Ziel, der die tiefen Höhen sperrt */
{const w=()=>from(270,5),ridge=(lat,lon)=>Math.abs(lon-(TGT.lon-0.12))<0.02?2300:1200,e=Z.back(w,TGT.lat,TGT.lon,1800,T0,60,1).pop(),site={lat:e.lat,lon:e.lon,elev:1200};
  const lo=Z.plan(w,ridge,site,TGT,T0,[{z:1800,min:50}],{elevEnd:1200}),r=Z.solve(w,ridge,site,TGT,T0,{levels:Z.levels(1200,3600,200,14),durMin:40,durMax:80});
  ok(lo&&lo.hit,'Gelände: die tiefe Fahrt (1800 m) über einen 2300-m-Rücken wird als «Gelände auf Fahrhöhe» erkannt');
  ok(r&&!r.hit&&Math.min(...r.legs.map(l=>l.z))>=2400&&r.minAgl>=30,'… die Lösung fährt darüber ('+r.legs.map(l=>l.z).join(' → ')+' m, mindestens '+Math.round(r.minAgl)+' m über Grund)')}
/* 7: Windfeld zu Ende – kein Ergebnis statt eines falschen */
{const w=(lat,lon)=>Math.abs(lon-TGT.lon)>0.1?null:from(270,8),p=Z.back(w,TGT.lat,TGT.lon,2000,T0,60,2);
  ok(p.cut&&p.length<31&&p.length>3,'Rückwärtsbahn endet am Rand des Windfelds (cut), '+p.length+' Punkte');
  const r=Z.solve(w,flat,{lat:TGT.lat,lon:TGT.lon-0.3,elev:1200},TGT,T0,{levels:L,durMin:30,durMax:90});
  ok(r&&r.none,'Startplatz ausserhalb des Windfelds: kein Plan')}
/* 8: Hülle */
{const P=[{lat:0,lon:0},{lat:0,lon:1},{lat:1,lon:1},{lat:1,lon:0},{lat:0.5,lon:0.5},{lat:0.2,lon:0.7}],H=Z.hull(P);
  ok(H.length===4&&Z.inHull(H,0.5,0.5)&&!Z.inHull(H,1.5,0.5),'Startfläche: Hülle aus 4 Ecken, Punkt innen/aussen richtig');
  const d=Z.hullDist(H,0.5,1.5);ok(Z.hullDist(H,0.5,0.5)===0&&Math.abs(d-55.66)<1,'… Abstand zur Fläche: innen 0, ein halbes Grad östlich ≈ 55.7 km ('+d.toFixed(1)+')');
  ok(Z.hull([{lat:1,lon:1},{lat:2,lon:2}]).length===2&&Z.hull([]).length===0,'… weniger als drei Punkte: keine Fläche, kein Absturz')}
/* 8b: Startpunkt je Höhe (seek) – die Vorwärtsfahrt mit Steigen und Sinken trifft das Ziel; die reine Rückwärtsbahn läge daneben */
{let worst=0,gain=0,cnt=0;for(const z of[1600,2200,3000])for(const D of[40,60,90]){const r=Z.seek(wTurn,flat,TGT,T0,z,D,{});if(!r)continue;cnt++;worst=Math.max(worst,r.miss);
    const b=Z.back(wTurn,TGT.lat,TGT.lon,z,T0,D,2).pop(),naive=Z.plan(wTurn,flat,{lat:b.lat,lon:b.lon,elev:1200},TGT,T0,[{z,min:D-(z-1200)/2/60}],{elevEnd:1200});gain=Math.max(gain,naive?naive.miss:0);
    if(Math.abs(r.land.t-T0)>90000||Math.abs(r.dur-D)>3)worst=1e9}
  ok(cnt===9&&worst<60,'Startpunkt je Höhe und Dauer: alle 9 Fahrten landen höchstens '+Math.round(worst)+' m neben dem Ziel, zur Zeit und mit der gewünschten Dauer');
  ok(gain>300,'… die reine Rückwärtsbahn läge bis '+Math.round(gain)+' m daneben (Steigen und Sinken durch andere Windschichten)');
  ok(Z.seek(wTurn,()=>2500,TGT,T0,2000,60,{})===null,'… Fahrhöhe unter dem Gelände am Startpunkt: kein Startpunkt');
  ok(Z.seek((la,lo)=>Math.abs(lo-TGT.lon)>0.05?null:from(270,8),flat,TGT,T0,2000,60,{})===null,'… Rückwärtsbahn verlässt das Windfeld: kein Startpunkt')}
/* ---- Fahrt in Abschnitten (2.1.2027): oben anfahren, rechtzeitig absteigen, im Talwind zum Ziel – wie im Bild von David (Toblach) ---- */
/* Höhenwind aus NNW 4 m/s, darunter (unter 1900 m) Talwind aus West 2 m/s */
const wTal=(lat,lon,z)=>z>=1900?from(340,4):from(270,2),LW=[];for(let z=1300;z<=3000;z+=100)LW.push(z);
/* 9b: nie durch den Berg – eine Bahn auf 1500 m durch einen 1700 m hohen Rücken wird erkannt, dieselbe Bahn über flachem Land und eine auf 2000 m nicht */
{const w=()=>from(270,5),ridge=(la,lo)=>{const x=(lo-TGT.lon)*111.32*Math.cos(TGT.lat*rad);return x>-9&&x<-7?1700:1200},st={lat:TGT.lat,lon:TGT.lon-18/(111.32*Math.cos(TGT.lat*rad)),elev:1200};
  const lo=Z.fly(w,ridge,st,T0,[{z:1500,min:50}],{elevEnd:1200}),hi=Z.fly(w,ridge,st,T0,[{z:2000,min:50}],{elevEnd:1200}),fl=Z.fly(w,flat,st,T0,[{z:1500,min:50}],{elevEnd:1200});
  ok(Z.thru(lo,ridge)===true&&lo.hit===true,'durch den Berg: Fahrt auf 1500 m durch einen 1700 m hohen Rücken wird erkannt');
  ok(Z.thru(hi,ridge)===false&&!hi.hit&&Z.thru(fl,flat)===false&&!fl.hit,'frei: dieselbe Fahrt auf 2000 m über den Rücken und auf 1500 m über flachem Land');
  /* ein schmaler Grat zwischen zwei Bahnpunkten (30 s = 150 m bei 5 m/s) wird über die Zwischenpunkte trotzdem gefunden */
  const thin=(la,lo)=>{const x=(lo-TGT.lon)*111.32*Math.cos(TGT.lat*rad);return Math.abs(x+8.03)<0.03?1700:1200},q=Z.fly(w,flat,st,T0,[{z:1500,min:50}],{elevEnd:1200});
  ok(Z.thru(q,thin)===true,'ein 60 m schmaler Grat zwischen zwei Bahnpunkten wird gefunden')}
/* 10: Anflug tief – 30 min auf 1500 m im Talwind, vorher 2400 m */
{const D=75,A=30,zA=1500,m1=D-A-(zA-1200)/2/60,r=Z.seekL(wTal,flat,TGT,T0,{z:2400,min:m1},[{z:zA,min:A}],{});
  ok(r&&r.miss<60&&Math.abs(r.land.t-T0)<90000&&Math.abs(r.dur-D)<3,'Anflug tief: Fahrt 2400 m → 1500 m landet '+Math.round(r?r.miss:-1)+' m neben dem Ziel, zur Zeit, nach '+D+' min');
  const E=Z.events(r,TGT),ab=E.find(e=>e.k==='ab'),ld=E.find(e=>e.k==='ldg');
  ok(Math.abs(E[0].vs-2)<1e-6&&Math.abs(ab.vs+2)<1e-6&&Math.abs(ld.vs+2)<1e-6&&E[3].vs==null,'Raten je Höhenwechsel aus der Bahn: steigen '+E[0].vs.toFixed(1)+' m/s, absteigen '+ab.vs.toFixed(1)+' m/s, zur Landung '+ld.vs.toFixed(1)+' m/s');
  {const q=Z.fly(wTal,flat,{lat:r.site.lat,lon:r.site.lon,elev:1200},r.t0,[{z:2400,min:20},{z:1500,min:20}],{climb:3,sink:1.5,elevEnd:1200});q.t0=r.t0;q.legs=[{z:2400,min:20},{z:1500,min:20}];const F=Z.events(q,TGT);
    ok(Math.abs(F[0].vs-3)<1e-6&&Math.abs(F[1].vs+1.5)<1e-6&&Math.abs(F[2].vs+1.5)<1e-6,'andere Raten werden so angezeigt, wie gerechnet: '+F.slice(0,3).map(e=>e.vs.toFixed(1)).join(' / ')+' m/s')}
  ok(E.map(e=>e.k).join(',')==='start,ab,ldg,land'&&ab.from===2400&&ab.z===1500&&Math.abs(ab.t-(r.t0+m1*60000))<1000,'Ablauf: Start, absteigen auf 1500 m, absteigen zur Landung, Landung – «absteigen» '+Math.round((T0-ab.t)/60000)+' min vor der Ankunft');
  const br=B.bearing(TGT.lat,TGT.lon,ab.lat,ab.lon);ok(ab.km>3&&ab.km<6&&br>272&&br<300,'Absteigepunkt liegt '+ab.km.toFixed(1)+' km vor dem Ziel: westlich (Talwind, 30 min) und etwas nördlich, weil das Sinken noch durch den Höhenwind führt (Richtung '+Math.round(br)+'° vom Ziel)');
  const lo=r.path.filter(p=>p.t>ab.t+8*60000&&p.t<ld.t),dx=lo[lo.length-1].lon-lo[0].lon,dy=lo[lo.length-1].lat-lo[0].lat;
  ok(lo.length>20&&lo.every(p=>Math.abs(p.alt-1500)<2)&&dx>0&&Math.abs(dy)<Math.abs(dx)*0.1,'nach dem Absteigen fährt der Ballon auf 1500 m mit dem Talwind nach Osten zum Ziel');
  ok(Math.abs((ld.t-r.land.t)/1000+(1500-1200)/2)<45&&ld.km<0.6,'«Absteigen zur Landung» '+Math.round((r.land.t-ld.t)/1000)+' s und '+Math.round(ld.km*1000)+' m vor dem Ziel (300 m mit 2 m/s)');
  /* eigener Startplatz mit demselben Anflug */
  const q=Z.solveL(wTal,flat,{lat:r.site.lat,lon:r.site.lon,elev:1200},TGT,T0,[{z:zA,min:A}],{levels:LW.filter(z=>z>=1400&&z%200===0),durMin:45,durMax:105});
  ok(q&&!q.none&&q.miss<400&&q.legs.length===2&&q.legs[1].z===zA&&q.legs[0].z>=1900,'eigener Startplatz mit Anflug im Tal: '+q.legs.map(l=>l.z).join(' → ')+' m, Landung '+Math.round(q.miss)+' m neben dem Ziel')}
/* 11: Zwischenpunkt im Tal, 5 km westlich des Ziels */
const W2={lat:TGT.lat,lon:TGT.lon-5/(111.32*Math.cos(TGT.lat*rad))};
{const c=Z.chain(wTal,flat,TGT,T0,[W2],LW,110);
  ok(c&&c.legs.length===1&&c.legs[0].z<1900&&c.legs[0].miss<300&&Math.abs(c.legs[0].min-5000/2/60)<3,'Zwischenpunkt im Tal: Abschnitt zum Ziel auf '+(c&&c.legs[0].z)+' m im Talwind, '+Math.round(c.legs[0].min)+' min, '+Math.round(c.legs[0].miss)+' m am Punkt vorbei');
  const D=90,rest=c.legs,m1=D-c.used-(rest[0].z-1200)/2/60,r=Z.seekL(wTal,flat,TGT,T0,{z:2400,min:m1},rest,{});
  ok(r&&r.miss<60&&Z.passDist(r,W2)<700,'Fahrt über den Zwischenpunkt: Landung '+Math.round(r?r.miss:-1)+' m neben dem Ziel, am Zwischenpunkt '+Math.round(Z.passDist(r,W2))+' m vorbei');
  const ab=Z.events(r,TGT).find(e=>e.k==='ab');ok(ab&&B.dist(ab.lat,ab.lon,W2.lat,W2.lon)<1.2,'abgestiegen wird beim Zwischenpunkt ('+Math.round(B.dist(ab.lat,ab.lon,W2.lat,W2.lon)*1000)+' m davor)')}
/* 12: zwei Zwischenpunkte – der erste oben (NNW des zweiten), der zweite im Tal */
{const e=Z.back(wTal,W2.lat,W2.lon,2400,T0-40*60000,20,1).pop(),W1={lat:e.lat,lon:e.lon},c=Z.chain(wTal,flat,TGT,T0,[W1,W2],LW,120);
  ok(c&&c.legs.length===2&&c.legs[0].z>=1900&&c.legs[1].z<1900&&c.legs.every(l=>l.miss<400)&&c.legs[0].wp===0&&c.legs[1].wp===1,'zwei Zwischenpunkte: erst '+(c&&c.legs[0].z)+' m (Höhenwind), dann '+(c&&c.legs[1].z)+' m (Talwind); Abstände '+c.legs.map(l=>Math.round(l.miss)+' m').join(', '));
  ok(Math.abs(c.legs[0].min-20)<4&&Math.abs(c.used-(c.legs[0].min+c.legs[1].min))<1e-6,'… Dauer der Abschnitte passt ('+c.legs.map(l=>Math.round(l.min)+' min').join(' + ')+')')}
/* 13: Zwischenpunkt, den kein Wind erreicht (östlich des Ziels, im Lee): Abstand wird ehrlich gemeldet */
{const c=Z.chain(wTal,flat,TGT,T0,[{lat:TGT.lat,lon:TGT.lon+0.08}],LW,90);ok(c&&c.legs[0].miss>4000,'Zwischenpunkt im Lee: bleibt '+(c?(c.legs[0].miss/1000).toFixed(1):'?')+' km entfernt – kein Scheintreffer')}
/* 14: Gelände – Zwischenpunkt hinter einem Rücken: die Höhe unter dem Rücken wird nicht gewählt, solange eine freie passt */
{const ridge=(lat,lon)=>Math.abs(lon-(TGT.lon-0.03))<0.008?1750:1200,c=Z.chain(wTal,ridge,TGT,T0,[W2],LW,110);
  ok(c&&!c.legs[0].hit&&c.legs[0].z>=1780&&c.legs[0].z<1900,'Rücken (1750 m) zwischen Zwischenpunkt und Ziel: Abschnitt auf '+(c&&c.legs[0].z)+' m, darüber hinweg und noch im Talwind')}
/* 15: eine Höhe ohne Anflug – «absteigen zur Landung» ist der einzige Abstieg */
{const r=Z.seek(wTal,flat,TGT,T0,2400,60,{}),E=Z.events(r,TGT),ld=E.find(e=>e.k==='ldg');
  ok(E.map(e=>e.k).join(',')==='start,ldg,land'&&Math.abs((r.land.t-ld.t)/1000-600)<45,'eine Höhe: absteigen zur Landung '+Math.round((r.land.t-ld.t)/60000)+' min vor der Ankunft (1200 m mit 2 m/s), '+ld.km.toFixed(1)+' km vor dem Ziel')}
/* ---- Startpunkt am Berg → nächster Talboden (1.1.2027) ---- */
{const c0=Math.cos(TGT.lat*rad),kmY=la=>(la-TGT.lat)*111.32,kmX=lo=>(lo-TGT.lon)*111.32*c0,P=(x,y)=>[TGT.lat+y/111.32,TGT.lon+x/(111.32*c0)];
  /* Tal entlang der x-Achse: Talboden 600 m breit auf 1200 m, Hänge 400 m je km bis 2400 m */
  const vT=(la,lo)=>{const y=Math.abs(kmY(la));return y<=0.3?1200:Math.min(2400,1200+(y-0.3)*400)};
  let p=P(2,1.5),v=Z.valley(vT,p[0],p[1]);
  ok(v&&Math.abs(kmY(v.lat))<=0.31&&Math.abs(v.elev-1200)<1&&v.km>1.1&&v.km<1.6&&Math.abs(v.drop-480)<5&&Math.abs(kmX(v.lon)-2)<0.35,'Startpunkt am Hang (1680 m): nächster Talboden '+(v?v.km.toFixed(1):'?')+' km entfernt, '+Math.round(v?v.drop:0)+' m tiefer, gerade hinunter');
  p=P(2,0.1);ok(Z.valley(vT,p[0],p[1])===null,'Startpunkt schon auf dem Talboden: bleibt');
  ok(Z.valley(()=>500,TGT.lat,TGT.lon)===null&&Z.valley(()=>null,TGT.lat,TGT.lon)===null,'flaches Land oder kein Gelände: nichts wird verlegt');
  /* Hochfläche auf dem Berg (flach, aber höher als die Umgebung): wird ins Tal verlegt */
  const vP=(la,lo)=>{const y=Math.abs(kmY(la)-3);return y<=0.5?2200:vT(la,lo)<2200&&Math.abs(kmY(la))<3?Math.min(2200,vT(la,lo)):Math.max(1200,2200-(y-0.5)*500)};
  p=P(0,3);v=Z.valley(vP,p[0],p[1]);ok(v&&v.elev<=1260&&v.drop>900,'flache Hochfläche auf 2200 m: Talboden '+(v?v.km.toFixed(1):'?')+' km entfernt auf '+Math.round(v?v.elev:0)+' m');
  /* hoch gelegenes Seitental (flacher Boden auf 1600 m, Hänge links und rechts, Haupttal 4 km weiter auf 1200 m): bleibt */
  const vS=(la,lo)=>{const x=kmX(lo),y=kmY(la);if(y<0.3)return 1200;const side=1600+Math.max(0,Math.abs(x)-0.3)*450;return Math.min(2600,y<4?Math.min(side,1200+(y-0.3)*110+Math.max(0,Math.abs(x)-0.3)*450):side)};
  p=P(0,5);ok(Z.valley(vS,p[0],p[1])===null,'Boden eines hoch gelegenen Seitentals (1600 m): ist selbst ein Talboden und bleibt');
  p=P(1.2,5);v=Z.valley(vS,p[0],p[1]);ok(v&&Math.abs(kmX(v.lon))<=0.31&&v.km<1.3&&Math.abs(v.elev-1600)<1,'Hang über dem Seitental: nächster Talboden ist der des Seitentals ('+(v?v.km.toFixed(1):'?')+' km), nicht das ferne Haupttal')}
/* 9: Rechenaufwand bleibt klein (14 Höhen, zwei Höhen nacheinander) */
{const t=Date.now(),r=Z.solve(wTurn,flat,{lat:46.70,lon:12.05,elev:1200},TGT,T0,{levels:L,durMin:30,durMax:120});ok(r&&r.n<2500&&Date.now()-t<4000,'Suche für einen Startplatz: '+r.n+' Fahrten in '+(Date.now()-t)+' ms')}
console.log('\n'+(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Tests bestanden'));process.exit(bad?1:0);
