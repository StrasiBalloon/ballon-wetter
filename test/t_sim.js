require('../core.js');const B=globalThis.B,mock=require('./mock.js'),fs=require('fs');
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m)}else console.log('ok  ',m)};
const dem=JSON.parse(fs.readFileSync('../dem.json')),air=JSON.parse(fs.readFileSync('../airspace.json')),base=JSON.parse(fs.readFileSync('../basemap.json'));
B.DEM.grids=dem.grids;
console.log('Höhen: Hasle',Math.round(B.elev(47.019,7.656)),'Vercelli',Math.round(B.elev(45.32,8.42)),'Novara',Math.round(B.elev(45.446,8.62)),'Monte Rosa',Math.round(B.elev(45.937,7.867)),'hülle',B.terrMax(45.937,7.867),'Jungfrau',Math.round(B.elev(46.537,7.962)),'Mailand',Math.round(B.elev(45.464,9.19)),'ausserhalb d2 (Genf)',Math.round(B.elev(46.2,6.15)));
ok(Math.abs(B.elev(47.019,7.656)-569)<80,'DEM Hasle ~569 m');ok(B.elev(45.32,8.42)<200,'DEM Vercelli flach');ok(B.elev(45.937,7.867)>3200,'DEM Monte Rosa hoch');
ok(B.isIt(45.3,8.4)&&!B.isIt(46.2,8.8)&&!B.isIt(45.87,8.98)&&!B.isIt(47,7.6)&&B.isIt(45.7,9.67)&&B.isIt(46.1,8.29),'isIt: Vercelli ja, Locarno nein, Mendrisio nein, Hasle nein, Bergamo ja, Domodossola ja');
const lakes=base.lakes.map(l=>{let a=90,b=-90,c=180,d=-180;const q=l.p.map(p=>{a=Math.min(a,p[0]);b=Math.max(b,p[0]);c=Math.min(c,p[1]);d=Math.max(d,p[1]);return[p[1],p[0]]});return{b:[a,b,c,d],q}});
let T=Date.now();const plain=B.buildPlain({lat0:44.8,lon0:6.6,lat1:47.3,lon1:10.08,maxElev:350,lakes});console.log('Ebene: Zellen',plain.n,'in',Date.now()-T,'ms');
ok(plain.isFlat(45.32,8.42)&&plain.isFlat(45.2,8.8)&&plain.isFlat(45.4,8.3),'flach: Vercelli, Lomellina, Santhià-Ebene');
ok(!plain.isFlat(46.115,8.292)&&!plain.isFlat(46.17,8.8)&&!plain.isFlat(45.737,7.32)&&!plain.isFlat(45.99,9.25)&&!plain.isFlat(47.019,7.656),'nicht flach: Domodossola, Magadino, Aosta, Comersee, Hasle');
ok(plain.d(47.019,7.656)>150&&plain.d(45.32,8.42)<0,'Abstandsfeld: Hasle '+Math.round(plain.d(47.019,7.656))+' km, Vercelli '+plain.d(45.32,8.42).toFixed(1)+' km');
// ASCII-Karte der Ebene
let s='';for(let y=plain.ny-1;y>=0;y-=2){for(let x=0;x<plain.nx;x++)s+=plain.flat[y*plain.nx+x]?'#':B.isIt(plain.lat0+y*.04,plain.lon0+x*.06)?'.':' ';s+='\n'}
const cat=Object.fromEntries(B.CATS.map(c=>[c[0],c[2]])),zones=B.prepZones(air.zones,cat,2,6000),idx=B.buildIndex(zones);
const g=B.elev(45.63,8.72);let h=B.zoneHit(idx,45.63,8.72,g,g+300,g,2);ok(h.hard&&/MALPENSA/.test(h.hard.n),'Malpensa am Boden = harte Zone ('+(h.hard&&h.hard.n)+')');
h=B.zoneHit(idx,45.445,9.277,100,400,105,2);ok(h.hard&&/LINATE/.test(h.hard.n),'Linate hart');h=B.zoneHit(idx,45.67,9.70,230,500,230,2);ok(h.hard&&/BERGAMO/.test(h.hard.n),'Bergamo hart');
h=B.zoneHit(idx,45.55,9.0,2000,2400,150,2);ok(!h.hard||h.hard.k!=='A','Klasse A Mailand standardmässig ignoriert (nur Flughäfen gemieden)');
h=B.zoneHit(idx,45.55,9.0,3500,3600,150,2);console.log('  Mailand 3500 m:',h.hard?h.hard.n:'frei',h.warn.map(z=>z.n).join(','));
h=B.zoneHit(idx,45.32,8.42,130,400,130,2);console.log('  Vercelli Boden:',h.hard?h.hard.n:'frei',h.warn.map(z=>z.n).join(','));
h=B.zoneHit(idx,46.91,7.5,600,900,510,2);ok(!h.hard&&h.warn.some(z=>/BERN/.test(z.n)),'CTR Bern = Warnung');
// Simulation: Nordwind 60 km/h in der Höhe (schneller oben), 3 Tage
const lats=[44.8,45.3,45.8,46.3,46.8,47.3],lons=[6.6,7.3,8.0,8.7,9.4,10.1];
function field(w){const om=mock.make(w,{elev:(a,b)=>B.elev(a,b)||500}),rows=lats.map(la=>B.parseOM(om(B.urlField(lons.map(lo=>[la,lo]),'best_match',B.PL_ALP))));return B.buildField(rows,lats,lons,B.PL_ALP)}
function runSim(F,t0,extra){const ss=B.sunTimes(t0,45.3,8.4).set;return B.simulate(Object.assign({F,lat:47.019,lon:7.656,elev:569,t0,maxH:6,ceil:6000,clr:300,margin:2,desc:2.5,sunSet:ss,sunBuf:30,K:110,plain,idx},extra||{}))}
const t0=Date.UTC(2026,11,1,7,0);// 08:00 MEZ
/* Wind aus 340° (Spur über Simplon/Domodossola). Mit 350° führt die Spur über die Ostflanke des Monte Rosa: dort liegen Gelände-Hülle + Überhöhung
   (≈4700 + 975 m) zwischen den Rechenpunkten über 6000 m – seit R-05 (Prüfung auch zwischen den Punkten) zu Recht keine zulässige Route. */
let F=field((la,lo,z)=>({sp:z<1500?10:z<3000?35:65,dir:340}));T=Date.now();let r=runSim(F,t0);
console.log('Sim N-Wind:',r.ok,r.why,'Dauer',(r.dur/3600e3).toFixed(2),'h, max',Math.round(r.maxAlt),'m, Ende',r.end.lat.toFixed(3),r.end.lon.toFixed(3),Math.round(r.end.alt),'m Tiefe',r.depth,'warns',r.warns,'Stats',JSON.stringify(r.stats),Date.now()-T,'ms');
ok(r.ok&&plain.isFlat(r.end.lat,r.end.lon)&&B.isIt(r.end.lat,r.end.lon),'N-Wind 65 km/h oben: Landung in flachem Gelände in Italien');
ok(r.dur<=6*3600e3+1&&r.end.t<=r.sunSet-30*60000,'innerhalb 6 h und ≥30 min vor Sonnenuntergang (Landung '+new Date(r.end.t+3600e3).toISOString().slice(11,16)+', SU '+new Date(r.sunSet+3600e3).toISOString().slice(11,16)+' MEZ)');
ok(r.maxAlt<=6000,'Höhenlimit eingehalten');
ok(Math.abs(r.end.alt-B.elev(r.end.lat,r.end.lon))<5,'Landung auf Geländehöhe');
ok(r.path.filter((p,i)=>p.mt&&i>=3).every(p=>p.alt>=p.tm+p.rq-1)&&r.rqMax>=900&&r.rqMax<=1500,'Überhöhung nach Gipfelwind eingehalten (bis '+Math.round(r.rqMax)+' m bei '+Math.round(r.twMax)+' km/h)');{const r0=runSim(F,t0,{wk:0});ok(r0.rqMax===300,'Faktor 0: nur Mindest-Überhöhung')}
let bad=0,low=0;for(const p of r.path){const gg=B.elev(p.lat,p.lon,false);const hh=B.zoneHit(idx,p.lat,p.lon,p.alt,p.alt,gg,0);if(hh.hard)bad++;if(!p.desc&&p.t-t0>1800e3&&!plain.isFlat(p.lat,p.lon)&&p.alt<B.terrMax(p.lat,p.lon)+299)low++}
ok(bad===0,'kein Wegpunkt in harter Zone');ok(low===0,'Geländeabstand 300 m zur Hülle eingehalten');
{let lowS=0;const P=r.path.filter(p=>!p.desc);for(let i=4;i<P.length;i++)for(const s of B.segSamples(P[i-1].lat,P[i-1].lon,P[i].lat,P[i].lon)){const la=s[0],lo=s[1],al=P[i-1].alt+(P[i].alt-P[i-1].alt)*s[2];if(!plain.isFlat(la,lo)&&al<B.terrMax(la,lo)+299)lowS++}ok(lowS===0,'Geländeabstand 300 m zur Hülle auch zwischen den Rechenpunkten (R-05)')}
ok(r.path.every((p,i)=>!i||Math.abs(p.alt-r.path[i-1].alt)<=(p.desc?2.5*300+1:i<=3?B.TH0.mRateNo*600+1:901)),'Steig-/Sinkraten eingehalten (Startphase bis '+B.TH0.mRateNo+' m/s «Berg: nötiges Steigen», danach 900 m je 10 min)');
const gx=B.gpx('Test',r.path);ok(gx.includes('<trkpt')&&gx.split('<trkpt').length-1===r.path.length&&gx.includes('<wpt'),'GPX mit '+r.path.length+' Punkten');
/* G-R-07: Wind aus 345° – der Strahl blieb vor den Berner Alpen bei 3879 m hängen (lockere Startphase füllte ihn mit zu tiefen Fahrten); jetzt eine Route */
{const r3=runSim(field((la,lo,z)=>({sp:z<1500?10:z<3000?35:65,dir:345})),t0);ok(r3.ok,'Wind aus 345°: Überquerung gefunden ('+(r3.ok?Math.round(r3.maxAlt)+' m max.':r3.why)+')')}
// schwacher Wind -> nicht erreichbar
F=field(()=>({sp:8,dir:350}));r=runSim(F,t0);ok(!r.ok&&/nicht erreicht/.test(r.why),'schwacher Wind: '+r.why);
// Südwind -> falsche Richtung
F=field(()=>({sp:50,dir:180}));r=runSim(F,t0);ok(!r.ok,'Südwind: '+r.why);
// später Start -> Sonnenuntergang begrenzt
F=field((la,lo,z)=>({sp:z<1500?10:z<3000?35:65,dir:350}));r=runSim(F,Date.UTC(2026,11,1,12,30));console.log('  Start 13:30:',r.ok,r.why,r.ok?new Date(r.end.t+3600e3).toISOString().slice(11,16):'');
ok(!r.ok||r.end.t<=r.sunSet-30*60000,'später Start respektiert Sonnenuntergang');
// NW-Wind Richtung Mailand: Route darf nicht durch MIL/A führen
F=field((la,lo,z)=>({sp:z<1500?10:z<3000?40:70,dir:320}));r=runSim(F,t0);bad=0;for(const p of r.path){const hh=B.zoneHit(idx,p.lat,p.lon,p.alt,p.alt,B.elev(p.lat,p.lon,false),0);if(hh.hard)bad++}
console.log('  NW-Wind:',r.ok,r.why,r.ok?r.end.lat.toFixed(2)+','+r.end.lon.toFixed(2):'','warns',r.warns.length);ok(bad===0,'NW-Wind (Richtung Mailand): keine harte Zone berührt');
console.log(fail?fail+' FEHLER':'alle Simulationstests bestanden');process.exit(fail?1:0);
