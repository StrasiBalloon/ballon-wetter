/* Korridor-Hülle in der echten Alpen-Suche (B.simulate): Modellstreuung je Rechenpunkt (o.ens, B.ensStep) bestimmt die Breite; Pfadpunkte tragen sie (fr).
   Gelände: eingebautes Modellgelände (dem.json), daraus nachgebildete Höchstwert-Kacheln (Stufe m) – geprüft wird die Verdrahtung, nicht das Gelände.
   Wind: Testwetter aus 340° (wie test/t_sim.js), zweites Modell um 6° gedreht und 8 % schneller. Aufruf: cd test && node t_korridor_sim.js */
require('../core.js');const B=globalThis.B,mock=require('./mock.js'),fs=require('fs');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
B.DEM.grids=JSON.parse(fs.readFileSync('../dem.json')).grids;const air=JSON.parse(fs.readFileSync('../airspace.json'));
const plain=B.buildPlain({lat0:44.8,lon0:6.6,lat1:47.3,lon1:10.08,maxElev:350,lakes:[]});
const zones=B.prepZones(air.zones,Object.fromEntries(B.CATS.map(c=>[c[0],c[2]])),2,6000),idx=B.buildIndex(zones);
const lats=[44.8,45.3,45.8,46.3,46.8,47.3],lons=[6.6,7.3,8.0,8.7,9.4,10.1];
const field=w=>{const om=mock.make(w,{elev:(a,b)=>B.elev(a,b)||500}),rows=lats.map(la=>B.parseOM(om(B.urlField(lons.map(lo=>[la,lo]),'best_match',B.PL_ALP))));return B.buildField(rows,lats,lons,B.PL_ALP)};
const F=field((la,lo,z)=>({sp:z<1500?10:z<3000?35:65,dir:340})),F2=field((la,lo,z)=>({sp:(z<1500?10:z<3000?35:65)*1.08,dir:346}));
const t0=Date.UTC(2026,11,1,7,0),run=extra=>B.simulate(Object.assign({F,lat:47.019,lon:7.656,elev:569,t0,maxH:6,ceil:6000,clr:300,margin:2,desc:2.5,sunSet:B.sunTimes(t0,45.3,8.4).set,sunBuf:30,K:110,plain,idx},extra||{}));
const sig=r=>JSON.stringify([r.ok,r.why,r.path.map(p=>[+p.lat.toFixed(5),+p.lon.toFixed(5),p.alt,p.t])]);
const r0=run();ok(r0.path.every(p=>p.fr==null),'ohne feines Gelände: keine Korridorbreite im Pfad ('+(r0.ok?'fahrbar':r0.why)+')');
/* Höchstwert-Kacheln aus dem Modellgelände (Zellmitte) für 44–47° N, 6–10° O */
for(let la=44;la<=47;la++)for(let lo=6;lo<=10;lo++){const z=new Int16Array(400*400);for(let r=0;r<400;r++)for(let c=0;c<400;c++){const v=B.elev(la+1-(r+0.5)/400,lo+(c+0.5)/400,false);z[r*400+c]=v==null?-32768:Math.round(v)}B.DEM.mt.set((la>=0?'N':'S')+la+'E0'+String(lo).padStart(2,'0'),{z,la,lo,lv:{}})}
B.DEM.ver++;
B.DEM.noFc=1;const r1=run();ok(sig(r1)===sig(r0),'Höchstwert-Kacheln geladen, aber DEM.noFc = 1: Ergebnis bitgleich zu ohne');B.DEM.noFc=0;
const a=run();ok(a.path.every(p=>p.fr==null),'ohne Modellfelder: Ersatzbreite (Pfad ohne fr) – '+(a.ok?'fahrbar, max '+Math.round(a.maxAlt)+' m':a.why));
ok(B.DEM.fcR===null,'nach der Suche ist die Korridorbreite zurückgesetzt');
const b=run({ens:[F]});const fb=b.path.filter(p=>p.fr!=null).map(p=>p.fr);
ok(fb.length>0&&fb.every(x=>x===B.FCR.R0),'gleiches Modell als «Streuung»: Korridor überall '+B.FCR.R0+' m (Mindestbreite)');
const c=run({ens:[F,F2]});const fc=c.path.filter(p=>p.fr!=null).map(p=>p.fr);
ok(fc.length>3&&fc[fc.length-1]>fc[0]&&Math.max(...fc)>2000,'zweites Modell 6° gedreht, 8 % schneller: Korridor wächst mit der Streuung ('+fc.map(x=>Math.round(x/100)/10).join(' ')+' km)');
ok(sig(run({ens:[F,F2]}))===sig(c),'gleiche Eingaben → gleiches Ergebnis (Seite und Rechen-Helfer rechnen identisch)');
const sum=r=>r.ok?'fahrbar, max '+Math.round(r.maxAlt)+' m, '+Math.round(r.dflown)+' km':r.why;
console.log('  ohne fein: '+sum(r0)+' | fein, Ersatzbreite: '+sum(a)+' | fein, 400 m: '+sum(b)+' | fein, Streuung: '+sum(c));
console.log(bad?bad+' von '+n+' Tests «Korridor in der Suche» fehlgeschlagen':'alle '+n+' Tests «Korridor in der Suche» bestanden');process.exit(bad?1:0);
