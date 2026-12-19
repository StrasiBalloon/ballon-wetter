require('../core.js');const B=globalThis.B,mock=require('./mock.js'),fs=require('fs');
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m)}else console.log('ok  ',m)};
const near=(a,b,e)=>Math.abs(a-b)<=e;
// 1 Richtungsmathematik
let w=B.uv(36,270);ok(near(w[0],10,1e-9)&&near(w[1],0,1e-9),'Wind aus 270° -> u=+10 m/s (nach Osten)');
w=B.uv(36,0);ok(near(w[1],-10,1e-9)&&near(w[0],0,1e-9),'Wind aus 0° (Nord) -> Drift nach Süden');
w=B.uv(36,90);ok(near(w[0],-10,1e-9),'Wind aus 90° (Ost) -> Drift nach Westen');
w=B.uv(36,180);ok(near(w[1],10,1e-9),'Wind aus 180° (Süd) -> Drift nach Norden');
w=B.uv(36,225);ok(w[0]>0&&w[1]>0&&near(B.heading(w[0],w[1]),45,1e-6),'Wind aus SW (225°) -> Kurs 45° (NO)');
ok(B.rose(270)==='W'&&B.rose(45)==='NO'&&B.rose(359)==='N','Windrose');
let p=B.advance(47,7.6,10,0,3600);ok(near(p[0],47,1e-9)&&p[1]>7.6&&near(B.dist(47,7.6,p[0],p[1]),36,0.1),'advance: 10 m/s Ost, 1 h = 36 km nach Osten');
ok(near(B.bearing(47,7.6,p[0],p[1]),90,0.01),'bearing nach Osten = 90°');
p=B.advance(47,7.6,0,-10,3600);ok(p[0]<47&&near(B.dist(47,7.6,p[0],p[1]),36,0.1)&&near(B.bearing(47,7.6,p[0],p[1]),180,0.01),'advance Süd');
// 2 Feld aus Mockdaten: gleichförmiger Westwind 36 km/h
const lats=[46.719,47.019,47.319],lons=[7.206,7.656,8.106],pts=[];for(const a of lats)for(const b of lons)pts.push([a,b]);
function field(windFn,opt,model){const om=mock.make(windFn,opt),S=B.parseOM(om(B.urlField(pts,model||'icon_d2',B.PL_REG)));const rows=[];for(let y=0;y<3;y++)rows.push(S.slice(y*3,y*3+3));return B.buildField(rows,lats,lons,B.PL_REG)}
let F=field(()=>({sp:36,dir:270}));
ok(F.valid.every(x=>x===1),'Feld gültig');
w=B.windF(F,47.019,7.656,1500,F.t0+5*3600e3);ok(near(w[0],10,1e-3)&&near(w[1],0,1e-3),'windF gleichförmig West -> (10,0)');
let tr=B.traj((a,b,c,d)=>B.windF(F,a,b,c,d),47.019,7.656,1500,F.t0+8*3600e3,60),e=tr[tr.length-1];
ok(near(e.lat,47.019,1e-4)&&e.lon>7.656&&near(B.dist(47.019,7.656,e.lat,e.lon),36,0.2)&&near(B.bearing(47.019,7.656,e.lat,e.lon),90,0.5),'Trajektorie: Wind aus 270° 36 km/h, 60 min -> 36 km nach Osten ('+B.dist(47.019,7.656,e.lat,e.lon).toFixed(2)+' km)');
F=field(()=>({sp:20,dir:45}));tr=B.traj((a,b,c,d)=>B.windF(F,a,b,c,d),47.019,7.656,1200,F.t0+8*3600e3,90);e=tr[tr.length-1];
ok(near(B.bearing(47.019,7.656,e.lat,e.lon),225,1)&&near(B.dist(47.019,7.656,e.lat,e.lon),30,0.3),'Wind aus NO (45°) 20 km/h, 90 min -> 30 km nach SW');
// Höhenabhängig: unten Ost-, oben Westwind
F=field((la,lo,z)=>z<1200?{sp:10,dir:90}:{sp:40,dir:270});
w=B.windF(F,47.019,7.656,600,F.t0+3600e3);ok(w[0]<0,'unten (600 m) Drift nach Westen');
w=B.windF(F,47.019,7.656,3000,F.t0+3600e3);ok(near(w[0],40/3.6,0.05),'oben (3000 m) Drift nach Osten mit 40 km/h');
// Räumlich: im Norden Westwind, im Süden Ostwind -> Scherung; Zeitwechsel
F=field((la)=>la>47.1?{sp:36,dir:270}:{sp:36,dir:90});
ok(B.windF(F,47.3,7.656,1500,F.t0)[0]>8&&B.windF(F,46.75,7.656,1500,F.t0)[0]<-9,'räumliche Interpolation N/S');
F=field((la,lo,z,k)=>k<12?{sp:36,dir:270}:{sp:36,dir:180});
w=B.windF(F,47.019,7.656,1500,F.t0+11.5*3600e3);ok(near(w[0],5,0.1)&&near(w[1],5,0.1),'zeitliche Interpolation (halb West, halb Süd)');
// Rotation (Zirkulation) als Mittelpunkt-Test: Drehung im Uhrzeigersinn um Hasle -> geschlossene Bahn bleibt etwa auf Radius
// ECMWF-artig: fehlende Flächen
F=field(()=>({sp:36,dir:270}),{noLevels:[950,900,800]},'ecmwf_ifs025');ok(F.valid.every(x=>x===1)&&near(B.windF(F,47.019,7.656,2500,F.t0)[0],10,1e-3),'fehlende Druckflächen (ECMWF) werden übersprungen');
F=field(()=>({sp:36,dir:270}),{noLevels:B.PL_REG});ok(F.valid.every(x=>x===0),'Modell ohne Höhenwinde -> Feld ungültig');
// Modellvergleich
const F1=field(()=>({sp:20,dir:270})),F2=field(()=>({sp:22,dir:265})),F3=field(()=>({sp:20,dir:180}));
let c=B.compare([{id:'a',F:F1},{id:'b',F:F2}],47.019,7.656,[1000,1500],F1.t0+8*3600e3,90);ok(c.lv===0,'Modellvergleich: ähnlich -> einig (Streuung '+c.rows[0].sep.toFixed(1)+' km)');
c=B.compare([{id:'a',F:F1},{id:'c',F:F3}],47.019,7.656,[1000],F1.t0+8*3600e3,90);ok(c.lv===2&&near(c.rows[0].dsp,90,2),'Modellvergleich: 90° verschieden -> uneinig');
c=B.compare([{id:'a',F:F1},{id:'b',F:F2},{id:'mb',F:F3,ref:true}],47.019,7.656,[1000],F1.t0+8*3600e3,90);ok(c.lv===0&&c.rows[0].ends.length===3&&c.rows[0].ends[2].ref,'Modellvergleich: meteoblue als Vergleich (ref) steht in der Tabelle, zählt aber nicht fürs Urteil');
ok(B.mbWebUrl(47.019,7.656,'de')==='https://www.meteoblue.com/de/wetter/aviation/trajectories/47.019N7.656E'&&B.mbWebUrl(-33.9,-70.5)==='https://www.meteoblue.com/en/weather/aviation/trajectories/33.900S70.500W','Vergleich mit meteoblue: Link auf den abgefragten Ort (N/S, E/W, Sprache)');
/* Strasi-Mischfeld für Fahrten: Bodenkorrektur gilt nur am Startort (voll bis 30 km, weg ab 60 km) und klingt bis 600 m über Grund aus */
{const cb={k:2,dd:0},FB={blend:[{F:F1,share:1,corr:{b:[cb,cb,cb,cb]}}],elev:500,near:{lat:47.019,lon:7.656},bucket:()=>0,lats:F1.lats,lons:F1.lons},t=F1.t0+8*3600e3,sp=w=>Math.hypot(w[0],w[1]);
  const w0=sp(B.windF0(F1,47.019,7.656,510,t)),a=sp(B.windF0(FB,47.019,7.656,510,t)),hi=sp(B.windF0(FB,47.019,7.656,1200,t)),w1=sp(B.windF0(F1,47.019,8.6,510,t)),far=sp(B.windF0(FB,47.019,8.6,510,t));
  ok(near(a/w0,2,0.05)&&near(hi/sp(B.windF0(F1,47.019,7.656,1200,t)),1,0.01)&&near(far/w1,1,0.01),'Strasi-Mischfeld: Korrektur am Start ×'+(a/w0).toFixed(2)+', in der Höhe und 70 km entfernt ×1')}
// 3 Fenster / Urteil
const om=mock.make(()=>({sp:8,dir:240})),sites=[{lat:47.019,lon:7.656}];
let S=B.parseOM(om(B.urlSurface(sites)))[0];let ev=B.evalWin(S,1,'am',B.TH0,0);
ok(ev&&ev.lv===0&&ev.hrs[0]===8&&ev.hrs.length===3,'Morgenfenster 08-11 (Sonnenaufgang 07:52), GO bei 8 km/h; Urteil '+ev.lv);
ev=B.evalWin(S,1,'pm',B.TH0,0);ok(ev.hrs[0]===13&&ev.hrs[2]===15,'Abendfenster 13-16 (Sonnenuntergang 16:43)');
ok(S.t[S.hIdx['2026-12-01T08:00']]===Date.UTC(2026,11,1,7),'Zeitumrechnung lokal->UTC (08:00 MEZ = 07:00 UTC)');
S=B.parseOM(mock.make(()=>({sp:18,dir:240}))(B.urlSurface(sites)))[0];ok(B.evalWin(S,1,'am',B.TH0,0).lv===1,'18 km/h -> ACHTUNG');
S=B.parseOM(mock.make(()=>({sp:26,dir:240}))(B.urlSurface(sites)))[0];ok(B.evalWin(S,1,'am',B.TH0,0).lv===2,'26 km/h -> NO-GO');
S=B.parseOM(mock.make(()=>({sp:5,dir:240}),{vis:800})(B.urlSurface(sites)))[0];ok(B.evalWin(S,1,'am',B.TH0,0).lv===2,'Sicht 800 m -> NO-GO');
S=B.parseOM(mock.make(()=>({sp:5,dir:240}),{td:4.5})(B.urlSurface(sites)))[0];ok(B.evalWin(S,1,'am',B.TH0,0).lv===1,'Taupunktabstand 0.5 -> ACHTUNG Nebel');
// 4 Sonne (Hasle 30.11.: SA ~07:53 MEZ, SU ~16:43 MEZ)
const sun=B.sunTimes(Date.UTC(2026,10,30,10),47.019,7.656),hm=ms=>new Date(ms+3600e3).toISOString().slice(11,16);
ok(Math.abs(sun.rise-Date.UTC(2026,10,30,6,53))<6*60000&&Math.abs(sun.set-Date.UTC(2026,10,30,15,43))<6*60000,'Sonnenzeiten Hasle 30.11.: '+hm(sun.rise)+' / '+hm(sun.set)+' MEZ (erwartet ~07:53 / 16:43)');
const sj=B.sunTimes(Date.UTC(2026,5,21,10),45.3,8.4);ok(Math.abs(sj.set-Date.UTC(2026,5,21,19,17))<8*60000,'Sonnenuntergang Vercelli 21.6.: '+hm(sj.set+3600e3)+' MESZ (erwartet ~21:17)');
// 5 Nebel
let L=B.parseOM(mock.make(()=>({sp:5,dir:0}),{vis:300})(B.urlLanding([[45.3,8.4]])))[0];ok(B.fogAt(L,10,200).lv===2,'Sicht 300 m -> Nebel NO-GO');
L=B.parseOM(mock.make(()=>({sp:5,dir:0}))(B.urlLanding([[45.3,8.4]])))[0];ok(B.fogAt(L,10,200).lv===0,'trocken -> nebelfrei');
L=B.parseOM(mock.make(()=>({sp:5,dir:0}),{rh0:85,rh:(a,b,z)=>z>600&&z<1000?97:60})(B.urlLanding([[45.3,8.4]])))[0];L.h.cloud_cover_low=L.h.cloud_cover_low.map(()=>90);
let f=B.fogAt(L,10,200);ok(f.lv===1&&B.fogAt(L,10,100).lv===0&&f.base>60&&f.base<400,'feuchte Schicht in der Höhe + tiefe Bewölkung -> Hochnebel, Basis '+Math.round(f.base)+' m ü. Grund');
ok(B.fogAt(L,10,400).lv>=1,'gleiche Lage, Mindestbasis 400 m -> nicht ok');
// 6 GPX / extractJSON
ok(B.extractJSON({payload:{rawHtml:'<pre>'+JSON.stringify({hourly:{time:[]}})+'</pre>'}}).hourly,'extractJSON aus rawHtml');
ok(B.extractJSON({rawHtml:JSON.stringify({elements:[1]})}).elements.length===1,'extractJSON Overpass');
ok(B.extractJSON('{"error":true,"reason":"x"}').error===true,'extractJSON Fehlerobjekt');
// 7 OSM
const oj={elements:[{type:'way',id:1,geometry:[{lat:47,lon:7.6},{lat:47.0001,lon:7.6001},{lat:47.01,lon:7.61}]},{type:'count'},{type:'count'},{type:'count'},{type:'count'},{type:'count'},{type:'count'},{type:'count'},{type:'node',lat:47,lon:7.6,tags:{name:'Dorf',place:'village'}},{type:'count'},{type:'count'}]};
const op=B.osmParse('mid',oj);ok(op.road2.length===1&&op.pl[0][0]==='Dorf'&&op.rail.length===0,'osmParse Gruppen über count-Trenner');
ok(decodeURIComponent(B.osmUrl('mid',470,51)).includes('(47,7.65,47.1,7.8)'),'osmUrl bbox '+B.osmBox('mid',470,51));
const dpr=B.dp([47,7,47.00001,7.5,47,8],0.001);ok(dpr.length===4,'Douglas-Peucker');
console.log(fail?fail+' FEHLER':'alle Kerntests bestanden');process.exit(fail?1:0);
