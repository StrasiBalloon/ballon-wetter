/* Reiter «Ziel» – Rechenkern (zielcore.js), 1.1.2027: Rückwärtsplanung «Ziel angeben, Startplatz finden».
   Geprüft mit erfundenem Wind (kein Netz, keine Wetterdaten):
   - Rückwärtsbahn = Umkehrung der Vorwärtsfahrt (auch bei Wind, der sich mit Ort und Zeit ändert);
   - solve() findet von einem Startplatz die Höhe bzw. zwei Höhen nacheinander, mit Landung am Ziel zur gewünschten Zeit;
   - ein Startplatz in der falschen Richtung wird NICHT schöngerechnet (grosser Abstand bleibt gross);
   - Gelände auf Fahrhöhe wird erkannt und eine höhere Fahrt vorgezogen;
   - ausserhalb des Windfelds gibt es kein Ergebnis statt eines falschen;
   - Umriss der Startfläche (Hülle), Fahrhöhen-Stufen.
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
/* 9: Rechenaufwand bleibt klein (14 Höhen, zwei Höhen nacheinander) */
{const t=Date.now(),r=Z.solve(wTurn,flat,{lat:46.70,lon:12.05,elev:1200},TGT,T0,{levels:L,durMin:30,durMax:120});ok(r&&r.n<2500&&Date.now()-t<4000,'Suche für einen Startplatz: '+r.n+' Fahrten in '+(Date.now()-t)+' ms')}
console.log('\n'+(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Tests bestanden'));process.exit(bad?1:0);
