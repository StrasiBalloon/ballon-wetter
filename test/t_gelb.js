/* Klare GELB-Fehler aus der Prüfung (G-02, G-05, G-08, G-25). Aufruf: node test/t_gelb.js */
const path=require('path'),fs=require('fs'),R=path.join(__dirname,'..');let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const near=(a,b,e)=>a!=null&&Math.abs(a-b)<=(e||1e-6);
/* G-02: Eingaben mit Tausendertrennzeichen */
{const U=require(R+'/units.js');U.set({});
 const C=[['1,500',1500],['1.500',1500],["1'500",1500],['1 500',1500],['12,500',12500],['1,500,000',1500000],['1.500.000',1500000],['1.500,5',1500.5],['1,500.5',1500.5],['1,5',1.5],['1.5',1.5],['0,250',0.25],['0.250',0.25],['12,50',12.5],['3400',3400],['-1,5',-1.5]];
 const bad2=C.filter(([s,v])=>!near(U.parse('mass',s),v));ok(!bad2.length,'G-02 Eingaben: «1,500»/«1.500»/«1\'500» = 1500, «1,5» = 1.5, «0,250» = 0.25, «1.500,5» = 1500.5'+(bad2.length?' – FALSCH: '+bad2.map(([s])=>s+' → '+U.parse('mass',s)).join(' | '):''));
 U.set({alt:'ft'});ok(near(U.parse('alt','1,500 ft'),457.2),'G-02: «1,500 ft» = 457 m (nicht 0,46 m)');U.set({});}
/* G-05: Datumsgrenze ±180° */
{require(R+'/core.js');const B=globalThis.B;
 ok(near(B.dist(0,179.5,0,-179.5),111.32,0.5)&&near(B.distG(0,179.5,0,-179.5),111.32,0.5),'G-05 Distanz über die Datumsgrenze: 0°/179.5° → 0°/−179.5° = '+B.dist(0,179.5,0,-179.5).toFixed(1)+' km (vorher 39 964 km)');
 ok(near(B.bearing(0,179.5,0,-179.5),90,0.01)&&near(B.bearing(0,-179.5,0,179.5),270,0.01),'G-05 Kurs über die Datumsgrenze: 90° (vorher 270°)');
 const p=B.advance(0,179.99,100,0,3600);ok(p[1]>=-180&&p[1]<180&&near(p[1],-176.78,0.05),'G-05 advance: Länge bleibt in −180…180 ('+p[1].toFixed(2)+', vorher 183.2)');
 ok(B.dist(47,7,46,9)===Math.hypot((9-7)*Math.cos((47+46)/2*B.R)*111.32,(46-47)*111.32),'G-05: Werte fern der Datumsgrenze bitgleich wie bisher');}
/* G-08: Zeitzone des Startplatzes (nicht fest Zürich) für Fenster und Abend */
{const B=globalThis.B,u=new URL(B.urlSurface([{lat:39.74,lon:-104.99}])),up=new URL(B.urlProfile({lat:39.74,lon:-104.99})),ul=new URL(B.urlLanding([[39.74,-104.99]]));
 ok(u.searchParams.get('timezone')==='auto'&&up.searchParams.get('timezone')==='auto'&&ul.searchParams.get('timezone')==='GMT','G-08 Bodenwetter und Profil in der Zeitzone des Ortes abgefragt (timezone=auto; Landeorte rechnen in UTC)');
 /* Denver (UTC−7): Antwort in Ortszeit – Abendfenster vorhanden */
 const N=72,time=[],mk=v=>Array(N).fill(v);for(let i=0;i<N;i++)time.push(new Date(Date.UTC(2026,11,13,7)+i*36e5-7*36e5).toISOString().slice(0,13)+':00');
 const j={latitude:39.74,longitude:-104.99,elevation:1600,utc_offset_seconds:-25200,timezone:'America/Denver',hourly:{time,wind_speed_10m:mk(5),wind_gusts_10m:mk(8),precipitation:mk(0),visibility:mk(20000),cape:mk(0),cloud_cover_low:mk(0),cloud_cover:mk(0),temperature_2m:mk(5),dew_point_2m:mk(0),wind_direction_10m:mk(200)},daily:{time:['2026-12-13','2026-12-14'],sunrise:['2026-12-13T07:15','2026-12-14T07:16'],sunset:['2026-12-13T16:38','2026-12-14T16:38']}};
 const S=B.parseOM(j)[0],e=B.evalWin(S,0,'pm',B.TH0,0);
 ok(e&&e.hrs.join()==='13,14,15'&&S.t[e.idx[0]]===Date.UTC(2026,11,13,20)&&S.tz==='America/Denver','G-08 Denver: Abendfenster 13–16 Uhr Ortszeit (= 20 UTC), Zeitzone gemerkt');}
/* G-25: OpenAir – Bögen und Kreise werden sichtbar gemeldet, nicht still verworfen (keine erfundene Geometrie); D:M.m-Koordinaten werden gelesen */
{const OA=require(R+'/oa.js');
 const txt=['AC D','AN CTR KREIS','AL GND','AH 3000 ft','V X=47:00:00 N 007:30:00 E','DC 5','','AC D','AN CTR BOGEN','AL GND','AH 3000 ft','DP 47:00:00 N 007:00:00 E','DP 47:10:00 N 007:00:00 E','V X=47:05:00 N 007:05:00 E','DA 5,0,90','DP 47:00:00 N 007:10:00 E',
   '','AC R','AN LSR DM','AL GND','AH FL100','DP 46:30.0 N 007:00.0 E','DP 46:40.5 N 007:00.0 E','DP 46:40.5 N 007:10.0 E'].join('\n');
 const Z=OA.parse(txt),W=Z.warn||[];
 ok(W.some(w=>w.n==='CTR KREIS'&&w.drop)&&W.some(w=>w.n==='CTR BOGEN'&&!w.drop),'G-25 Kreis (nicht übernommen) und Bogen (unvollständig) werden gemeldet: '+W.map(w=>w.n+(w.drop?' (fehlt)':' (unvollständig)')).join(', '));
 const d=Z.find(z=>z.n==='LSR DM');ok(d&&d.pts.length===3&&near(d.pts[1][1],46.675,1e-6),'G-25 Koordinaten D:M.m werden gelesen');
 const b=Z.find(z=>z.n==='CTR BOGEN');ok(b&&b.inc===1&&b.pts.length===3,'G-25 Zone mit Bogen: nur die echten Punkte, als unvollständig markiert (inc)');
 ok(/a-impm[^]*?warn/.test(fs.readFileSync(R+'/alps.js','utf8')),'G-25 Import im Reiter Alpen zeigt die Meldung an');}
/* G-R-15: «1.250» bzw. «1,250» (genau 3 Ziffern nach dem einzigen Trennzeichen) ist mehrdeutig – je Grösse nach Grössenordnung entscheiden, sonst nachfragen */
{const U=require(R+'/units.js');U.set({});
 ok(near(U.parse('alt','1.250'),1250)&&near(U.parse('mass','1,250'),1250)&&near(U.parse('vol','3.400'),3400)&&near(U.parse('press','1.013'),1013),'G-R-15 Höhe, Masse, Volumen, Druck: «1.250» = 1250 (1,25 m/kg/m³/hPa ist unplausibel)');
 ok(near(U.parse('temp','1.250'),1.25)&&near(U.parse('wind','12.500'),12.5/3.6,1e-9),'G-R-15 Temperatur, Wind: Dezimalzeichen');
 ok(U.parse('dist','1.250')===null&&U.ambig('dist','1.250')&&!U.ambig('dist','1.25')&&near(U.parse('dist','1.25'),1.25)&&near(U.parse('dist',"1'250"),1250),'G-R-15 Distanz: «1.250» mehrdeutig → keine Zahl (nachfragen), «1.25» und «1\'250» eindeutig');
 ok(near(U.parse('dist','1.250,0'),1250)&&near(U.parse('dist','1,250.5'),1250.5),'G-R-15 mit beiden Trennzeichen eindeutig');}
console.log(bad?bad+' von '+n+' GELB-Tests fehlgeschlagen':'alle '+n+' GELB-Tests bestanden');process.exit(bad?1:0);
