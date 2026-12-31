/* Ballon-Wetter v2 – Rechenkern für Weitfahrt, Nachtfahrt und Gasballon (ohne DOM, in Node testbar).
   Gasballon-Modell nach dem Race-Control-Artefakt (70th Gordon Bennett): Flughandbuch NL-STU (Wörner), 1000 m³ Wasserstoff. */
(function(root){
'use strict';
const B=root.B,R=Math.PI/180,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

/* ---------- Mond (Näherung, ±5 % Beleuchtung, ±1° Höhe) ---------- */
function moonIllum(t){const d=t/864e5-10957.5,age=(((d-5.26)/29.530588853)%1+1)%1;return{f:(1-Math.cos(2*Math.PI*age))/2,age,waxing:age<0.5}}
function moonAlt(t,lat,lon){
  const d=t/864e5-10957.5,L=R*(218.316+13.176396*d),M=R*(134.963+13.064993*d),F=R*(93.272+13.229350*d);
  const l=L+R*6.289*Math.sin(M),b=R*5.128*Math.sin(F),e=R*23.4397;
  const ra=Math.atan2(Math.sin(l)*Math.cos(e)-Math.tan(b)*Math.sin(e),Math.cos(l)),dec=Math.asin(Math.sin(b)*Math.cos(e)+Math.cos(b)*Math.sin(e)*Math.sin(l));
  const H=R*(280.16+360.9856235*d)+lon*R-ra,ph=lat*R;
  return Math.asin(Math.sin(ph)*Math.sin(dec)+Math.cos(ph)*Math.cos(dec)*Math.cos(H))/R;
}
function sunElev(lat,lon,t){
  const d=t/864e5-10957.5,g=R*((357.529+0.98560028*d)%360),q=(280.459+0.98564736*d)%360,L=R*(q+1.915*Math.sin(g)+0.020*Math.sin(2*g)),e=R*(23.439-0.00000036*d);
  const ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L)),dec=Math.asin(Math.sin(e)*Math.sin(L)),gmst=(18.697374558+24.06570982441908*d)%24,ha=R*(gmst*15+lon)-ra;
  return Math.asin(Math.sin(lat*R)*Math.sin(dec)+Math.cos(lat*R)*Math.cos(dec)*Math.cos(ha))/R;
}
/* Mondlicht über eine Zeitspanne: Anteil der Nachtstunden mit Mond über 5°, mittlere Beleuchtung */
function moonNight(t0,t1,lat,lon){
  let n=0,up=0,f=0;for(let t=t0;t<=t1;t+=1800000){if(sunElev(lat,lon,t)>-6)continue;n++;if(moonAlt(t,lat,lon)>5){up++;f+=moonIllum(t).f}}
  return{nightH:n/2,upShare:n?up/n:0,illum:moonIllum((t0+t1)/2).f,lit:n?f/n:0};
}

/* ---------- Land/Meer (Natural Earth 1:50 m, Seen als Wasser), Raster 0.05° ---------- */
const LAND={j:null,rows:null};
function setLand(j){LAND.j=j;LAND.big=null;LAND.rows=j.rle.map(s=>{const r=new Uint8Array(j.nx);let c=0,v=0;for(const n of s.split(',').map(Number)){if(v)r.fill(1,c,c+n);c+=n;v^=1}return r})}
/* Land/Meer: Europa aus der eingebauten Maske; ausserhalb über das nachgeladene Gelände (Höhe 0 = Meer), sonst unbekannt (null) */
function isLand(lat,lon){const j=LAND.j;if(j){const r=Math.floor((lat-j.lat0)/j.d),c=Math.floor((lon-j.lon0)/j.d);if(r>=0&&c>=0&&r<j.ny&&c<j.nx)return LAND.rows[r][c]===1}if(LAND.fb)return LAND.fb(lat,lon);return null}

/* Inseln als Landeort (Praxisregel David 16.12.): eine Insel ist nur dann ein Endpunkt einer Rechnung, wenn sie mindestens etwa 50 × 50 km gross ist.
   Kriterium je zusammenhängender Landfläche der Maske (8er-Nachbarschaft, Raster 0,05°): Fläche ≥ ISLAND_MIN_KM² UND Ausdehnung Nord–Süd und West–Ost je
   ≥ ISLAND_MIN_KM (Umriss-Kasten). Die Fläche allein liesse lange schmale Inseln zu, der Kasten allein grosse, aber dünne Bögen; beides zusammen kommt
   «etwa 50 × 50 km» am nächsten. Flächen am Rand der Maske (Festland, Zypern an 34° O) gelten als gross. Einmal beim ersten Gebrauch vorberechnet
   (Kennzahl je Rasterzelle), keine Rechenzeit pro Schritt. Ausserhalb der Maske unbekannt (keine Prüfung). */
const ISLAND_MIN_KM=50;
function landBigInit(){const j=LAND.j;if(!j||LAND.big)return;const nx=j.nx,ny=j.ny,d=j.d,N=nx*ny,lab=new Int32Array(N).fill(-1),st=new Int32Array(N),big=new Uint8Array(N),C=[];
  for(let i=0;i<N;i++){const r0=(i/nx)|0;if(!LAND.rows[r0][i%nx]||lab[i]>=0)continue;const id=C.length;let sp=0,a=0,ra=1e9,rb=-1,ca=1e9,cb=-1,edge=false;st[sp++]=i;lab[i]=id;
    while(sp){const k=st[--sp],r=(k/nx)|0,c=k-r*nx;a+=d*111.32*d*111.32*Math.cos((j.lat0+(r+0.5)*d)*R);if(r<ra)ra=r;if(r>rb)rb=r;if(c<ca)ca=c;if(c>cb)cb=c;if(!r||!c||r===ny-1||c===nx-1)edge=true;
      for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){const rr=r+dr,cc=c+dc;if((dr||dc)&&rr>=0&&cc>=0&&rr<ny&&cc<nx&&LAND.rows[rr][cc]){const q=rr*nx+cc;if(lab[q]<0){lab[q]=id;st[sp++]=q}}}}
    const ns=(rb-ra+1)*d*111.32,ew=(cb-ca+1)*d*111.32*Math.cos((j.lat0+(ra+rb+1)/2*d)*R);C.push(edge||(a>=ISLAND_MIN_KM*ISLAND_MIN_KM&&ns>=ISLAND_MIN_KM&&ew>=ISLAND_MIN_KM)?1:2)}
  for(let i=0;i<N;i++)if(lab[i]>=0)big[i]=C[lab[i]];LAND.big=big}
/* Land auf einer zu kleinen Insel? true/false; ausserhalb der Maske false (keine Aussage) */
function smallIsle(lat,lon){const j=LAND.j;if(!j)return false;const r=Math.floor((lat-j.lat0)/j.d),c=Math.floor((lon-j.lon0)/j.d);if(r<0||c<0||r>=j.ny||c>=j.nx)return false;if(!LAND.big)landBigInit();return LAND.big[r*j.nx+c]===2}

/* Meer (nicht See): Wasser in der Maske und Gelände auf Meereshöhe. Küstenabstand für Heissluft-Landungen: im Umkreis von 10 km darf kein Meer liegen. */
const COAST_KM=10;
function isSea(lat,lon){if(isLand(lat,lon)!==false)return false;const e=B.elev?B.elev(lat,lon,false):null;return e==null||e<=2}
function nearSea(lat,lon,km){km=km||COAST_KM;if(isSea(lat,lon))return true;const cl=Math.cos(lat*Math.PI/180)||1;
  for(const r of[km/2,km])for(let a=0;a<360;a+=30){if(isSea(lat+r/111.32*Math.cos(a*Math.PI/180),lon+r/(111.32*cl)*Math.sin(a*Math.PI/180)))return true}return false}

/* ---------- Gasballon: Ballast und Grenzen (Race Control / Flughandbuch NL-STU) ---------- */
const SIZES=[280,380,510,640,840,1000],MINB={280:30,380:45,510:45,640:60,840:60,1000:75},MAXM={280:319,380:433,510:581,640:729,840:957,1000:1140},TOT={280:102,380:119,510:143,640:165,840:186,1000:140};
const FT=0.3048,GAS0={volume:1000,crew:2,ballastKg:700,reserveKg:25,lowH:100,maxFt:10000,minH:12,goodH:24,maxH:72,seaReserveH:3,moonMin:50,launchWind:22,launchGust:28,sunsetPct:2,forbid:['GB','BY','RU','UA']};
/* Gebiete, in die beim Gasballon nicht gefahren werden darf (Gordon-Bennett-Reglement der letzten Jahre). Grobe Umrisse (± 20 km) –
   massgebend sind Reglement und Briefing. [lat,lon]-Ringe. */
const FORBID={
  BY:[[51.5,23.6],[52.1,23.2],[52.7,23.9],[53.9,23.5],[54.3,25.5],[55.2,26.6],[55.7,28.2],[56.1,28.7],[55.6,30.9],[54.8,30.8],[54.2,31.8],[53.8,32.7],[53.2,32.5],[53.1,31.4],[52.1,31.8],[51.5,30.6],[51.3,30.2],[51.5,29.2],[51.4,27.8],[51.6,26.0],[51.9,25.0],[51.6,24.0]],
  RU:[[70,31],[72,60],[42,60],[43.4,39.9],[45.2,37.3],[46.1,38.2],[47.3,38.3],[49.0,40.1],[50.0,37.6],[50.4,35.6],[51.2,35.4],[51.6,34.2],[52.3,33.8],[52.3,31.8],[53.1,31.4],[53.2,32.5],[53.8,32.7],[54.2,31.8],[54.8,30.8],[55.6,30.9],[56.1,28.7],[56.4,28.2],[57.5,27.8],[58.0,27.5],[59.4,28.0],[60.5,27.8],[61.4,29.6],[62.9,31.5],[64.5,29.6],[66.0,29.9],[68.4,28.4],[69.7,30.0]],
  RUK:[[54.33,19.6],[54.36,22.79],[54.97,22.84],[55.08,22.0],[55.29,21.27],[55.2,20.5],[54.95,19.95],[54.6,19.6]],
  UA:[[51.5,23.6],[51.6,24.0],[51.9,25.0],[51.6,26.0],[51.4,27.8],[51.5,29.2],[51.3,30.2],[51.5,30.6],[52.1,31.8],[52.3,31.8],[52.3,33.8],[51.6,34.2],[51.2,35.4],[50.4,35.6],[50.0,37.6],[49.0,40.1],[47.3,38.3],[46.1,38.2],[45.2,36.6],[44.4,33.4],[45.4,29.7],[46.4,30.0],[47.2,29.1],[48.3,27.5],[48.0,26.6],[47.7,25.0],[47.95,23.2],[48.4,22.2],[49.0,22.6],[50.4,24.0]]};
function inPoly(R,lat,lon){let c=false;for(let i=0,j=R.length-1;i<R.length;j=i++){const a=R[i],b=R[j];if(((a[0]>lat)!==(b[0]>lat))&&lon<(b[1]-a[1])*(lat-a[0])/(b[0]-a[0])+a[1])c=!c}return c}
/* Offizielles Sperrgebiet Gordon Bennett 2026 (Ostgrenze entlang Strassen, Kaliningrad): Zeilenraster 0,05° mit rund 11 km Sicherheitsabstand, aus nofly.json */
/* NFB: Umriss des Sperrgebiets (kleinste/grösste Länge aller Zeilen) – Punkte weit westlich davon (fast ganz Westeuropa) fallen ohne Zeilensuche heraus; Ergebnis gleich */
let NOFLY=null,NFB=null;function setNoFly(j){NOFLY=j&&j.rows?j:null;NFB=null;if(NOFLY){let a=Infinity,b=-Infinity;for(const row of NOFLY.rows)if(row)for(const iv of row){if(iv[0]<a)a=iv[0];if(iv[1]>b)b=iv[1]}NFB={a,b,n:NOFLY.rows.length}}}
function inNoFly(lat,lon,buf){if(!NOFLY)return false;const d=NOFLY.d,b=buf!=null?buf:(NOFLY.bufKm||10),n=Math.ceil(b/111/d),ext=b/111/Math.max(0.2,Math.cos(lat*Math.PI/180)),r0=Math.round((lat-NOFLY.lat0)/d);
  if(NFB&&(lon<NFB.a-ext||lon>NFB.b+ext||r0+n<0||r0-n>=NFB.n))return false;
  for(let r=r0-n;r<=r0+n;r++){const row=NOFLY.rows[r];if(!row)continue;for(const iv of row)if(lon>=iv[0]-ext&&lon<=iv[1]+ext)return true}return false}
/* list: gesperrte Gebiete; buf: Abstand zum Sperrgebiet in km; walls: zusätzliche gesperrte Kästen [lat0,lat1,lon0,lon1] für Umfahrungs-Taktiken */
function forbidden(lat,lon,list,buf,walls){if(walls)for(const w of walls)if(lat>=w[0]&&lat<=w[1]&&lon>=w[2]&&lon<=w[3])return'W';if(!list||!list.length)return null;if(NOFLY&&list.includes('GB'))return inNoFly(lat,lon,buf)?'GB':null;for(const k of list){if(FORBID[k]&&inPoly(FORBID[k],lat,lon))return k;if(k==='RU'&&inPoly(FORBID.RUK,lat,lon))return k}return null}
function rho(ft){const h=Math.min(ft,36000)*FT,T=288.15-0.0065*h,p=101325*Math.pow(T/288.15,5.2559);return p/(287.05*T)}
function tier(v){for(const s of SIZES)if(v<=s*1.05)return s;return 1000}
/* tot = Leermasse (Hülle, Netz, Korb, Ausrüstung), mtow = max. Startmasse – aus dem gewählten Ballon, sonst aus der Grössentabelle */
function fixMass(s){const k=tier(s.volume);return(s.tot>0?+s.tot:TOT[k])+s.crew*77+10}
function maxBallast(s){const k=tier(s.volume);return Math.max(0,Math.round((s.mtow>0?+s.mtow:MAXM[k])-fixMass(s)))}
function mass0(s){return fixMass(s)+Math.min(s.ballastKg,maxBallast(s))}
function carry(ft,s){return 0.93*s.volume*rho(ft)}
function rateK(s){const fix=fixMass(s),full=fix+maxBallast(s),end=fix+Math.min(s.reserveKg,maxBallast(s));return end<full?Math.log(full/end)/Math.max(12,s.lowH):0}
function ceilFt(M,s){const r=M/(0.93*s.volume*1.225);if(r>=1)return 0;return Math.min(36000,(1-Math.pow(r,1/4.2559))*288.15/0.0065/FT)}
const GLEV=[1800,3000,5000,7500,10000,13000,16000];
/* Hochgebirge als Landeort meiden (statt fester Höhengrenze): hoch gelegen (ab 1800 m) oder schroff (höchster Punkt im Umkreis
   mind. 900 m über dem Landeort, ab 700 m Lage). Solche Landungen zählen nur halb – die Rechnung nimmt sie nur, wenn es nichts Besseres gibt. */
const MTN_F=0.5;
function hiMtn(a,b){const e=B.elev?B.elev(a,b):null;if(e==null)return false;if(e>=1800)return true;const m=B.terrMax?B.terrMax(a,b):null;return m!=null&&e>=700&&m-e>=900}
const landVal=(d,a,b)=>hiMtn(a,b)?d*MTN_F:d;

/* Gasfahrt: Strahlsuche über die Fahrhöhe (Entscheid alle 3 h, Steigen nur bei Tag oder direkt nach dem Start, höchstens 3000 ft je Entscheid).
   Ballast: Dauerverbrauch M·k je Stunde, Steigen kostet sofort M−carry(Höhe). Landung: bei Tag (Sonne > 3°), an Land, nicht im Hochgebirge,
   mit Reserve; nach einer Meeresstrecke mit mindestens seaReserveH Stunden Ballast übrig. Ergebnis = weiteste gültige Landung. */
/* Gasballon unverändert: ohne das feine Alpen-Raster (B.DEM.noAlp) */
/* ---------- Gasballon: Planung nach Temperatur (Vorschlag 16.12.2026, Auftrag David 16.12.2026: gilt grundsätzlich für Strecke und Dauer) ----------
   Annahmen an EINER Stelle. Kein Benutzerschalter. Quellen: FAA Balloon Flying Handbook FAA-H-8083-11B Kap. 11; Flughandbuch NL-STU (Wörner),
   Ausgabe 2.0 Rev. 4; US Army TM 1-325 «Aerostatics»; Praxisregeln David. Herleitung: Vorschlag «Gasballon: Planung nach Temperatur» Abschnitt 2–3.
   Gegenprüfung (16.12.2026): BalloonWiki/Ballaeron e.V., Theorielehrgang Lektion 3 «Homogene Atmosphäre» (balloonwiki.org/ausbildung/doku.php/kurs/homogene-atmosphaere):
   praller Ballon steigt x % von 8000 m ⇒ x % der Masse abgeben (400 m ≈ 5 %), «bei einer Inversion steigt man weniger hoch» – stützt Posten a) und b);
   Lektion 4 «Gaslehre Temperatureinfluss» nur Gasgesetze, nichts zu Überhitzung. Ballonteam Frieden (ballonfrieden.ch/aufbau-des-gasballons):
   1 % Masse ≈ 80 m Steigen (wie NL-STU 4.10.4). Für s_Tag, s_Nacht, c0 und kd fand sich in keiner dieser Quellen eine Zahl. */
const GAS_T={
  sTag:8,          /* K Überhitzung des Gases bei Sonne ≥ 10°. Annahme, Frage an David offen (TM 1-325 § 15: bis ≈ 17 K im Extremfall; Sonnenuntergang ≈ D·Δs/T ≈ 37 kg beim 1000 m³) */
  sNacht:-1.5,     /* K Gas nachts kälter als Luft (Abstrahlung). Annahme, Frage an David offen (gemessen nur an unbemannten Ballonen, NASA NTRS 19820008175) */
  tau:45,          /* min Trägheit der Gastemperatur. Annahme, Frage an David offen */
  kd:0.002,        /* 1/h Gasverlust (Diffusion, Undichtheit) als Anteil der Tragkraft. ANNAHME VORLÄUFIG (Entscheid David 17.12.2026: kein Praxiswert bekannt, bleibt 0,2 %/h) */
  c0:0.004,        /* 1/h Halteverbrauch nachts in Normatmosphäre (Stabilität S = 1), Anteil der Masse. ANNAHME VORLÄUFIG (Entscheid David 17.12.2026: mit kd ≈ 1,8 kg/h in einer ruhigen Winternacht beim 1000 m³, bleibt) */
  vSink:1.5,       /* m/s Sinkgeschwindigkeit beim gewollten Höhenwechsel vor dem Abfangen. Annahme, Frage an David offen; Bremsballast = v² × Widerstandszahl (NL-STU 2.10, S. 2-6) */
  invMinAGL:150,   /* m Inversionsoberkante mindestens so hoch über Grund. Praxisregel David */
  invMinDT:1,      /* K Mindeststärke einer tragenden Inversion. Annahme, Frage an David offen (Klasse «mässig» der vorhandenen Erkennung) */
  invMinDTCloud:2, /* K Mindeststärke am Tag bei Wolken über dem Ballon (Schatten). Annahme, Frage an David offen */
  stabMin:2,       /* Stabilität S der Schicht unter der Oberkante nachts mindestens (S = 2 ⇔ Γ ≤ 3,2 K/km). Annahme, Frage an David offen */
  rTyp:0.006,      /* 1/h erwarteter Verbrauch je Stunde (Anteil Startmasse) – nur für «Ballaststunden» in Wertung und Meeresreserve. Annahme, Frage an David offen */
  cloudCut:0.7,    /* Wolken über dem Ballon mindern die Überhitzung um bis zu 70 %. Annahme (Vorschlag 3.1 «optional») */
  /* --- Nachtrag 17.12.2026 (Meldung David «Sandberechnung passt nicht», Augsburg 72:30 h: 188 kg gerechnet, David erwartet «alles bis auf die Reserve» ≈ 650 kg) --- */
  wUp:1,           /* m/s Steiggeschwindigkeit beim gewollten Aufstieg ohne Sonne. Praxisregel David («Sand für ~1 m/s»). Kostet Bremsballast wUp² × Widerstandszahl (NL-STU 2.10) */
  gamD:9.76,       /* K/km trockenadiabatische Abkühlung des Gases beim Steigen (g/cp; TM 1-325 § 44: Gas 1 °F je 200 ft). Physik, keine Annahme */
  preH:3,          /* h Vorlauf für die Überhitzung beim Start: das Gas steht während des Füllens in der Sonne (Trägheit tau wie in der Luft). ANNAHME VORLÄUFIG: 3 h Sonne vor dem Abendstart (Entscheid David 17.12.2026: kein Wert bekannt, bleibt) */
  /* --- Entscheid David 17.12.2026 (Sand-Fragen ohne Praxiszahlen) --- */
  dew:0,           /* kg/h Tau, Reif, Regen auf der Hülle nachts. 0, bis die Feuchte im Gas-Feld ist (dann eigener Posten). Entscheid David */
  endH:12          /* h vor dem Fahrtende: aufgesparter Sand zählt in der Wertung nicht mehr («Ballaststunden»), die Planung setzt ihn für Höhe und Tempo ein – bis auf die Landereserve. Entscheid David
                      Gewollte Höhenwechsel: Entscheid alle 3 h, je Hin und Zurück 3000↔10 000 ft ≈ 50 kg (Formel 2.1, t_gassand) – ANNAHME VORLÄUFIG, Anzahl der Wechsel offen */
};
/* Bremsballast-Widerstandszahl je Hüllengrösse (NL-STU 2.10, S. 2-6), linear dazwischen */
const WZ=[[380,2.0],[510,2.4],[640,2.8],[840,3.4],[1000,4.0]];
function wzahl(V){if(V<=WZ[0][0])return WZ[0][1]*V/WZ[0][0];for(let i=1;i<WZ.length;i++)if(V<=WZ[i][0]){const a=WZ[i-1],b=WZ[i];return a[1]+(b[1]-a[1])*(V-a[0])/(b[0]-a[0])}return WZ[WZ.length-1][1]*V/1000}
const RD=287.05,PISA=new Float64Array(200);for(let k=0;k<200;k++)PISA[k]=101325*Math.pow(Math.max(0.01,1-0.0065*k*50/288.15),5.2559);
const pIsa=z=>{const f=clamp(z/50,0,198.999),k=f|0,w=f-k;return PISA[k]*(1-w)+PISA[k+1]*w};
/* Durchsteige-Ballast einer Inversion: die Luft wird um dT wärmer – M·dT/T (FAA Kap. 11; in far.js für die Anzeige) */
function invBal(M,dT,TloC){return M*dT/((TloC!=null?TloC:0)+273.15)}
/* Sonnenhöhe schnell (nur Gas-Modell nach Temperatur): Zeitteil je Zeitpunkt einmal (gleiche Formeln wie sunElev, Abweichung < 1e-9°) */
const SUNC=new Map();
function sunE(lat,lon,t){let c=SUNC.get(t);if(!c){const d=t/864e5-10957.5,g=R*((357.529+0.98560028*d)%360),q=(280.459+0.98564736*d)%360,L=R*(q+1.915*Math.sin(g)+0.020*Math.sin(2*g)),e=R*(23.439-0.00000036*d);
    const ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L)),dec=Math.asin(Math.sin(e)*Math.sin(L)),gmst=(18.697374558+24.06570982441908*d)%24;c=[Math.sin(dec),Math.cos(dec),gmst*15,ra];if(SUNC.size>4000)SUNC.clear();SUNC.set(t,c)}
  const la=lat*R;return Math.asin(Math.sin(la)*c[0]+Math.cos(la)*c[1]*Math.cos(R*(c[2]+lon)-c[3]))/R}
/* Temperatur in K aus einer Säule (B.tempCol), Normatmosphäre wo keine Werte */
const tK=(col,z)=>{const v=col?col(z):NaN;return(v===v?v:15-6.5*z/1000)+273.15};
/* Tragkraft prall C(z) mit Überhitzung s: 0,93·V·p/(R·Ta)·(1+0,075·s/Ta) (Vorschlag 2.1) */
const carryC=(col,V,z,s)=>{const T=tK(col,z);return 0.93*V*pIsa(z)/(RD*T)*(1+0.075*s/T)};
function carryT(F,lat,lon,z,t,s,V){return carryC(B.tempCol(F,lat,lon,t),V||GAS0.volume,z,s||0)}
/* Prallhöhe: höchste Höhe (50-m-Raster, Suche von unten ab Grund + 300 m), auf der die Tragkraft prall noch ≥ M ist */
/* zs: Startwert der Suche (vorige Prallhöhe). Die Tragkraft nimmt mit der Höhe streng ab (p/T fällt bei jedem Gradienten unter 34 K/km),
   darum findet die Suche ab zs dieselbe Stufe wie die Suche von unten – nur schneller. */
function zCeilC(col,g,M,s,V,zmax,zs){const b=g+300;let z=b;
  if(zs!=null&&zs>b){z=b+Math.floor((Math.min(zs,zmax)-b)/50)*50;if(carryC(col,V,z,s)<M){while(z>b&&carryC(col,V,z-50,s)<M)z-=50;return Math.max(b,Math.min(zmax,z-50))}}
  for(;z<=zmax;z+=50)if(carryC(col,V,z,s)<M)break;return Math.max(b,Math.min(zmax,z-50))}
function zCeilT(F,lat,lon,t,M,s,V,zmax){const e=B.elev?B.elev(lat,lon):null;return zCeilC(B.tempCol(F,lat,lon,t),e==null?0:e,M,s,V||GAS0.volume,zmax||5000)}
/* Inversionen auf dem 100-m-Raster: zusammenhängende Schichten mit Zunahme; Oberkante ≥ minAGL über Grund und Stärke ≥ minDT. Tlo in °C */
function invTopsC(col,g,zmax,minAGL,minDT){const out=[],z0=Math.ceil(g/100)*100;let b0=null,Tlo=null,Tp=col(z0);
  for(let z=z0;z<=zmax;z+=100){const T=Tp,Tn=col(z+100);Tp=Tn;if(!(T===T&&Tn===Tn)){b0=null;continue}
    if(Tn-T>0.05){if(b0==null){b0=z;Tlo=T}}else if(b0!=null){const dT=T-Tlo;if(dT>=minDT&&z-g>=minAGL)out.push({top:z,base:b0,dT,Tlo});b0=null}}
  return out}
function invTopsF(F,lat,lon,t,zmax,minAGL,minDT){const col=B.tempCol(F,lat,lon,t);if(!col)return[];const e=B.elev?B.elev(lat,lon):null;
  return invTopsC(col,e==null?0:e,zmax||5000,minAGL!=null?minAGL:GAS_T.invMinAGL,minDT!=null?minDT:GAS_T.invMinDT)}
/* Stabilität der Schicht 200 m unter dem Ballon: S = (9,8 − Γu)/(9,8 − 6,5), begrenzt 0,3 … 6 (Vorschlag 3.1 e) */
const stabC=(col,z)=>{const L=(tK(col,z-200)-tK(col,z))/0.2;return clamp((9.8-L)/3.3,0.3,6)};
function stabBelow(F,lat,lon,z,t){return stabC(B.tempCol(F,lat,lon,t),z)}
/* Zielwert der Überhitzung je Sonnenstand (−3° … 10° linear), Wolken darüber mindern den Tagesanteil */
/* P: Annahmen der Rechnung (opt.gasT wirkt so auch auf sTag/sNacht/cloudCut – vorher immer GAS_T, Fehler gefunden 17.12.2026) */
function sTarget(e,cov,P){P=P||GAS_T;if(e<=-3)return P.sNacht;const w=e>=10?1:(e+3)/13;return P.sNacht+(P.sTag-P.sNacht)*w*(1-P.cloudCut*clamp(cov/100,0,1))}
/* Temperaturprofil vorhanden und ohne Lücke im Zeitraum? */
function ttOk(F,t0,t1){const G=F&&F.blend?F.blend[0].F:F;if(!G||!G.tt||G.tt.length!==G.lats.length)return false;
  for(const row of G.tt)if(!row||row.length!==G.lons.length||row.some(c=>!c))return false;if(!G.ttv)return true;
  const a=Math.max(0,Math.floor((t0-G.t0)/36e5)),b=Math.min(G.nh-1,Math.ceil((t1-G.t0)/36e5));for(let i=a;i<=b;i++)if(!G.ttv[i])return false;return true}
const T_MISS='Temperaturprofil fehlt – Ballast pauschal geschätzt';

/* Gasfahrt. Normalfall: Modell nach Temperatur (gasSimT). Rückfall auf das alte Pauschalmodell (gasSimA) nur, wenn das Temperaturprofil fehlt
   (Hinweis T_MISS in der Fahrt) oder intern mit opt.thermo===false (nur Tests: t_gasgleich prüft damit die alte Rechnung bitgleich zu main). */
function gasSim(F,lat0,lon0,t0,s0,opt){const na=B.DEM&&B.DEM.noAlp,fr=B.DEM&&B.DEM.fcR;if(B.DEM){B.DEM.noAlp=1;B.DEM.fcR=null}try{return gasSim0(F,lat0,lon0,t0,s0,opt)}finally{if(B.DEM){B.DEM.noAlp=na;B.DEM.fcR=fr}}}
function gasSim0(F,lat0,lon0,t0,s0,opt){if(opt&&opt.thermo===false)return gasSimA(F,lat0,lon0,t0,s0,opt);
  const s=Object.assign({},GAS0,s0),tEnd=Math.min(t0+s.maxH*3600000,F.tv1);
  if(!B.tempCol||!ttOk(F,t0,tEnd)){const r=gasSimA(F,lat0,lon0,t0,s0,opt,true);r.tNote=T_MISS;return r}
  return gasSimT(F,lat0,lon0,t0,s0,opt)}

/* Modell nach Temperatur (Vorschlag 3.1–3.5). Zustand je Punkt: Höhe z (m), Masse M, Gasvorrat G (Tragkraft bei Tg = Ta), Überhitzung sh.
   Sand je Schritt aus den Posten a) Durchsteigen von Inversionen, b) über der Prallhöhe, c) Auftrieb (Sonnenuntergang, Unterkühlung, Gasverlust),
   d) Abfangen nach Sinken, e) Halten nachts je Stabilität der Schicht darunter. Entscheid alle 3 h, dazu der Abendentscheid beim Sonnenuntergang
   (nur gleich hoch oder tiefer, ohne Suchkosten). Am Tag mit Überhitzung auf Prallhöhe, nie tiefer (kein Ventil). */
function gasSimT(F,lat0,lon0,t0,s0,opt){
  const P=Object.assign({},GAS_T,opt&&opt.gasT),s=Object.assign({},GAS0,s0),M0=mass0(s),Mend=fixMass(s)+s.reserveKg,dt=1800,dth=dt/3600,K=(opt&&opt.K)||70,V=s.volume;
  const goal=(opt&&opt.goal)||s.goal||'dist',dur=goal==='dur',maxFt=Math.min(s.maxFt,GLEV[GLEV.length-1]),zmax=maxFt*FT,rTyp=P.rTyp*M0;
  const tEnd=Math.min(t0+s.maxH*3600000,F.tv1),levels=GLEV.filter(f=>f<=maxFt).map(f=>f*FT),bz=P.vSink*P.vSink*wzahl(V);
  const elevAt=(a,b)=>{const h=B.fcHull?B.fcHull(a,b):null;if(h!=null)return h;/* feines Gelände: Korridor-Hülle (Ersatzbreite FCR.RFB, Gasballon ohne Modellstreuung) */const e=B.elev?B.elev(a,b):null;return e==null?0:e},fsh=1-Math.exp(-dth*60/P.tau),fkd=Math.exp(-P.kd*dth);
  const z0=opt&&opt.startFt?opt.startFt*FT:levels[0],col0=B.tempCol(F,lat0,lon0,t0),cc0=B.cloudCol(F,lat0,lon0,t0);
  const cov=(cc,z)=>{if(cc.none)return 0;let m=0;for(let k=1;k<=8;k++)m=Math.max(m,cc(z+k*300));return m};
  /* Überhitzung beim Start: nicht der Zielwert im Startaugenblick, sondern über die Füllzeit (P.preH) mit der Trägheit tau nachgeführt.
     Start kurz nach Sonnenuntergang: das Gas ist noch vom Nachmittag warm, die Abkühlung nach dem Start kostet Sand (Regel David: Start bei Sonnenuntergang = 1. Abend) */
  const cv0=cov(cc0,z0);let sh0=sTarget(sunE(lat0,lon0,t0-P.preH*36e5),cv0,P);for(let q=P.preH*2-1;q>=0;q--)sh0+=(sTarget(sunE(lat0,lon0,t0-q*dt*1000),cv0,P)-sh0)*fsh;
  /* Aufschlüsselung je Posten (kg): kd Gasverlust nachts, hn Halten nachts, sk Unterkühlung/Abkühlung nachts (ohne Sonnenuntergang), lg Höhenwechsel thermisch,
     br Bremsen/Anfahren, iv Durchsteigen Inversion, pr über Prallhöhe */
  const Q0={kd:0,hn:0,sk:0,lg:0,br:0,iv:0,pr:0},bu=P.wUp*P.wUp*wzahl(V),gD=P.gamD/1000,wtU=P.wUp*P.tau*60,wtD=P.vSink*P.tau*60;
  const root0={lat:lat0,lon:lon0,z:z0,tag:'',M:M0,G:M0/(1+1.075*sh0/tK(col0,z0)),sh:sh0,t:t0,par:null,sea:0,seaSeen:false,best:null,d:0,ds:0,pT:0,pS:0,pN:0,pW:0,be:null,q:Q0};
  let beam=[root0],bestAll=null,islSeen=false;const nStep=Math.floor((tEnd-t0)/1000/dt);
  for(let i=0;i<nStep;i++){
    const decide=i%6===0,next=[];
    for(const n of beam){
      const t=n.t,ta=t+dt*1000,eT=n.e!=null?n.e:(n.e=sunE(n.lat,n.lon,t)),eA=sunE(n.lat,n.lon,ta),g0=elevAt(n.lat,n.lon);
      const col=B.tempCol(F,n.lat,n.lon,ta),cc=n.cc||(n.cc=B.cloudCol(F,n.lat,n.lon,t)),cv=eA<=-3?0:decide||n.cv==null?cov(cc,n.z):n.cv;
      const sh=n.sh+(sTarget(eA,cv,P)-n.sh)*fsh,night=eA<=0,dayN=eA>0&&sh>2,eve=eT>0&&eA<=0;
      let opts=[{z:n.z,tag:n.tag==='Prall'&&!dayN?'':n.tag}],inv=null;
      if(decide||eve){
        /* Oberkanten bis zur höchsten zulässigen Höhe (maxFt, z. B. Absinkinversion um FL100); liegt die Oberkante knapp darunter, fährt der Ballon auf maxFt */
        inv=invTopsC(col,g0,zmax,P.invMinAGL,P.invMinDT).filter(v=>night?stabC(col,v.top+50)>=P.stabMin:v.dT>=(cv>=50?P.invMinDTCloud:P.invMinDT));
        opts=opts.concat(levels.map(z=>({z,tag:''})),inv.filter(v=>zmax-v.top>=20).map(v=>({z:Math.min(v.top+50,zmax),tag:'Inv',v})));
        /* Abendentscheid (Regel David): beim Übergang in die Nacht alle Höhen gleich hoch oder tiefer wählbar, Steigen nicht */
        if(eve){opts=opts.filter(o=>o.z<=n.z+10);opts.forEach(o=>o.eve=1)}}
      /* Regel David: am Tag mit Überhitzung steigt der Ballon ohne Sand auf Prallhöhe; tiefer nur mit Ventil – nicht zugelassen */
      if(dayN&&!eve){const zc=zCeilC(col,g0,n.M,sh,V,zmax,n.z);opts=opts.filter(o=>o.z>zc+50);opts.push({z:zc,tag:'Prall'})}
      /* gleiche Höhen nur einmal */
      if(opts.length>1){opts.sort((a,b)=>a.z-b.z);const u=[];for(const o of opts){const l=u[u.length-1];if(l&&o.z-l.z<=25){if(o.tag&&!l.tag)u[u.length-1]=o}else u.push(o)}opts=u}
      const wc=n.wc||(n.wc=B.windCol(F,n.lat,n.lon,t)),sLo=night?stabC(col,n.z):0;
      for(const op of opts){
        const z=op.z,T=tK(col,z),f=1+1.075*sh/T;let M=n.M,G=n.G*fkd,sa=0,sc=0,sn=0;
        /* a) Durchsteigen von Inversionen: je durchstiegener Schicht einmal M·dT/T unten (Anteil, falls nur teilweise) */
        /*    (nicht beim Prall-Steigen am Tag: dort steckt die echte Temperatur schon in der Prallhöhe) */
        let dTi=0;if(z>n.z+50&&inv&&op.tag!=='Prall'){for(const v of inv)if(v.top>n.z&&v.base<z){const fr=clamp((Math.min(z,v.top)-Math.max(n.z,v.base))/(v.top-v.base),0,1);sa+=invBal(M,v.dT*fr,v.Tlo);dTi+=v.dT*fr}}
        const sInv=sa;
        /* a2) Höhenwechsel thermisch (Nachtrag 17.12.2026): der unpralle Ballon hat höhenunabhängigen Auftrieb, aber das Gas kühlt beim Steigen
           trockenadiabatisch (gamD), die Luft nur mit dem Gradienten Γ. Das Gas hinkt mit der Trägheit tau nach: bei gleichmässiger Fahrt w beträgt
           der Rückstand nach Δz  s = (gamD − Γ)·w·tau·(1 − e^(−Δz/(w·tau))). Dieser Auftrieb fehlt (Steigen) bzw. ist zu viel (Sinken) und muss mit Sand
           gegeben bzw. mit dem Ventil abgelassen werden; nach dem Angleichen der Gastemperatur ist er als Gas (Ventil oben) bzw. als Sand (Abfangen unten)
           endgültig verbraucht: 1,075·M·s/T. Γ ohne die schon in a) gezählten Inversionen (keine Doppelzählung). Kein Posten für das Steigen auf Prallhöhe
           am Tag (Sonne heizt, Regel David) und für das Absinken am Abend (die Abkühlung treibt es, Sand steckt in c)). Steigen zusätzlich Anfahren mit wUp. */
        let sl=0;const dz=Math.abs(z-n.z);
        if(dz>50&&op.tag!=='Prall'&&!(op.eve&&z<n.z)){const zl=Math.min(z,n.z),zh=Math.max(z,n.z),gam=(tK(col,zl)-tK(col,zh)+(z>n.z?dTi:0))/dz,wt=z>n.z?wtU:wtD;
          sl=1.075*M*Math.max(0,gD-gam)*wt*(1-Math.exp(-dz/wt))/T+(z>n.z?bu:0);sa+=sl}
        /* b) über der Prallhöhe: Gas strömt aus, Sand bis auf die Tragkraft prall */
        const Cf=carryC(col,V,z,sh);let sPr=0;if(M-sa>Cf){sPr=M-Cf-sa;sa=M-Cf;G=Math.min(G,Cf/f)}
        M-=sa;
        /* c) Auftrieb unprall mit Überhitzung: Überschuss → Gas geht ab (kein Sand); Mangel → Sand (Sonnenuntergang, Unterkühlung, Gasverlust) */
        const gkd=n.G*(1-fkd)*f;if(G*f>M)G=M/f;else{sc=M-G*f;M=G*f}
        /* d) Abfangen nach Sinken (NL-STU 2.10) */
        let sd=z<n.z-50?bz:0;
        /* e) nachts unprall: Halteverbrauch ∝ 1/Stabilität der Schicht darunter */
        const Sz=night?stabC(col,z):0;if(night)sn=P.c0*M*dth/Sz+(P.dew||0)*dth;
        M-=sd+sn;if(M<=Mend)continue;
        const w1=wc(z),m=B.advance(n.lat,n.lon,w1[0],w1[1],dt/2),w2=B.windF(F,m[0],m[1],z,t+dt*500),p=B.advance(n.lat,n.lon,w2[0],w2[1],dt);
        if(B.fieldOutside(F,p[0],p[1]))continue;
        if((s.forbid||s.walls)&&forbidden(p[0],p[1],s.forbid,s.nfBuf,s.walls))continue;
        if(opt&&opt.cloud&&((B.cloudCol?B.cloudBlockC(cc,i===0?null:n.z,z,opt.cloud):B.cloudBlock(F,n.lat,n.lon,i===0?null:n.z,z,t,opt.cloud))||B.cloudF(F,p[0],p[1],z,t+dt*1000)>=opt.cloud.cov))continue;
        const g=elevAt(p[0],p[1]);if(z<g+(op.tag==='Inv'?P.invMinAGL:300))continue;
        if(opt&&opt.idx){const h=B.zoneHit(opt.idx,p[0],p[1],z-60,z+60,g||200,1,F,t+dt*1000);if(h.hard)continue}
        /* Phasen: Sonnenuntergang = Auftriebsverlust, solange die Überhitzung fällt; Höhenwechsel = a, b, d */
        /* Inselregel: Land auf einer Insel unter etwa 50 × 50 km zählt wie Meer (kein Landeort, Meeresreserve) */
        /* Sonnenuntergang nur der Anteil aus dem Rückgang der Überhitzung (1,075·G·Δs/T), der Rest (Gasverlust, Halten) zählt zu Tag bzw. Nacht */
        const sunset=sh<n.sh-0.01,sss=sunset?Math.min(sc,Math.max(0,1.075*G*(n.sh-sh)/T)):0,ds=sa+sc+sd+sn,land0=isLand(p[0],p[1]),isl=land0===true&&smallIsle(p[0],p[1]),land=isl?false:land0;
        const c={lat:p[0],lon:p[1],z,tag:op.tag,eve:op.eve,M,G,sh,cv:z===n.z&&eA>-3?cv:null,t:ta,par:n,sea:n.sea+(land===false?0.5:0),seaSeen:n.seaSeen||land===false,best:n.best,d:B.dist(lat0,lon0,p[0],p[1]),ds,
          pT:n.pT+(!night?sc-sss:0),pS:n.pS+sss,pN:n.pN+sn+(night?sc-sss:0),pW:n.pW+sa+sd,be:null,ssk:sss,
          qa:[sa,sc-sss,sd,sn,sInv,sl,sPr,gkd,night,z>n.z],isl:n.isl||(isl&&ta-t0>=3*3600000&&sunE(p[0],p[1],ta)>-6)};if(c.isl)islSeen=true;
        /* Gewinnschwelle beim Aufstieg nachts auf eine Inversionsoberkante: einmaliger Sand gegen gesparten Halteverbrauch */
        /* (auch eine feste Stufe bis 200 m über einer Oberkante liegt «oben auf der Inversion», Nachtrag 17.12.2026) */
        const vOn=op.v||(night&&inv&&z>n.z+50?inv.find(v=>z>=v.top&&z<=v.top+200):null);
        if(night&&vOn&&z>n.z+50){const rLo=P.c0*M/sLo,rTop=P.c0*M/Sz;c.be={E:sa,h:rLo>rTop?sa/(rLo-rTop):Infinity,dT:vOn.dT,top:vOn.top}}
        const hrs=c.t-t0,left=(c.M-Mend)/rTyp;
        if(land===true&&hrs>=3*3600000&&(c.e=sunE(c.lat,c.lon,c.t))>-6&&(!c.seaSeen||left>=s.seaReserveH)){const v0=dur?hrs/36e5:c.d,v=hiMtn(c.lat,c.lon)?v0*MTN_F:v0;if(!c.best||v>c.best.v)c.best={lat:c.lat,lon:c.lon,t:c.t,d:c.d,v,mtn:v<v0,M:c.M,left,node:c}}
        next.push(c)}}
    if(!next.length)break;
    /* Fächer: 150 m Höhe, Inversionsoberkanten mit eigenem Platz (sonst verdrängt sie eine nahe feste Stufe) */
    const buck=new Map(),pot=!dur&&opt&&opt.pot;
    /* Entscheid David 17.12.2026: in den letzten P.endH Stunden vor dem Fahrtende zählen «Ballaststunden» nicht mehr – der Sand wird bis auf die Reserve für Höhe/Tempo eingesetzt.
       Nur Ziel Strecke: beim Ziel Dauer bringt Tempo nichts, dort bleibt der Sand die Reserve für die Dauer (t_gastemp: nachts auf der Inversion). */
    for(const c of next){const key=Math.round(c.lat*2)+'|'+Math.round(c.lon*2)+'|'+Math.round(c.z/150)+(c.tag==='Inv'?'i':''),o=buck.get(key),bh=!dur&&tEnd-c.t<=P.endH*36e5?0:(c.M-Mend)/rTyp*2;
      if(dur){c.sc=c.sg=((c.t-t0)/36e5+bh/2)*20}
      else{const pv=pot?pot.at(c.lat,c.lon,c.t):NaN;c.sc=(pv===pv?Math.max(pv,c.best?c.best.v:0):c.d+(c.best?c.best.v*0.3:0))+bh;c.sg=c.d+(c.best?c.best.v*0.3:0)+bh}
      if(!o||c.sc+c.sg>o.sc+o.sg)buck.set(key,c)}
    beam=B.diversePick([...buck.values()],K,c=>c.sc,c=>Math.round(c.z/300)+'|'+Math.floor(B.bearing(lat0,lon0,c.lat,c.lon)/45),pot?c=>c.sg:null);
    for(const c of beam)if(c.best&&(!bestAll||c.best.v>bestAll.v))bestAll=c.best;
  }
  if(!bestAll)return{ok:false,thermo:true,goal,why:'keine Landung an Land zwischen bürgerlicher Morgen- und Abenddämmerung gefunden'+(islSeen?' (Insel zu klein für die Landung: Inseln unter etwa 50 × 50 km zählen nicht)':''),t0};
  const path=[],nd=bestAll.node,Q=Object.assign({},Q0),eves=[],chg=[];
  for(let n=nd;n;n=n.par)path.push({lat:n.lat,lon:n.lon,alt:n.z,ft:n.z/FT,t:n.t,sea:isLand(n.lat,n.lon)===false||smallIsle(n.lat,n.lon),M:n.M,tag:n.tag||'',sand:n.ds,eve:!!n.eve,be:n.be||undefined,qa:n.qa,ssk:n.ssk||0});path.reverse();
  /* Aufschlüsselung entlang der gewählten Bahn (nur hier, nicht je Knoten im Strahl) */
  let lastSS=-1e15;for(let i=1;i<path.length;i++){const p=path[i],a=p.qa;delete p.qa;const ssk=p.ssk;delete p.ssk;if(!a)continue;const[sa,sc,sd,sn,sInv,sl,sPr,gkd,nq,up]=a;
    Q.iv+=sInv;Q.lg+=sl-(up&&sl>0?bu:0);Q.br+=sd+(up&&sl>0?bu:0);Q.pr+=sPr;Q.hn+=sn;if(nq){const k=Math.min(sc,gkd);Q.kd+=k;Q.sk+=sc-k}
    if(ssk>0){if(p.t-lastSS>6*36e5)eves.push({t:p.t,kg:0});eves[eves.length-1].kg+=ssk;lastSS=p.t}
    if(Math.abs(p.alt-path[i-1].alt)>50)chg.push({t:p.t,from:path[i-1].alt,to:p.alt,kg:sa+sd})}
  let seaH=0,maxSea=0,cur=0;for(const p of path){if(p.sea){cur+=0.5;seaH+=0.5;maxSea=Math.max(maxSea,cur)}else cur=0}
  return{ok:true,thermo:true,goal,t0,land:{lat:bestAll.lat,lon:bestAll.lon,t:bestAll.t},mtn:!!bestAll.mtn,dist:B.distG?B.distG(lat0,lon0,bestAll.lat,bestAll.lon):bestAll.d,dur:bestAll.t-t0,leftH:bestAll.left,
    ballastUsed:M0-bestAll.M,ballastLeft:bestAll.M-fixMass(s),seaH,maxSea,path,maxFt:Math.max.apply(null,path.map(p=>p.ft)),
    isle:!!nd.isl,phase:{tag:nd.pT,ss:nd.pS,nacht:nd.pN,wech:nd.pW,det:Q,eves,chg},invUp:path.filter(p=>p.be).map(p=>({t:p.t,z:p.alt,E:p.be.E,h:p.be.h,dT:p.be.dT}))};
}
/* Sand je Phase (kg) einer Fahrt; null beim Rückfall */
function gasPhase(r){return r&&r.thermo&&r.phase?r.phase:null}
/* Text für das Gas-Detail (Zeile «Ballast»): Sand je Phase, Gewinnschwelle beim Inversionsaufstieg, Hinweis beim Rückfall. fT: Zeitformat der Seite */
function gasNote(r,fT){if(!r)return'';if(r.tNote)return'<br><b>'+r.tNote+'</b>';const P=gasPhase(r);if(!P)return'';const k=v=>Math.round(v)+' kg';fT=fT||(t=>new Date(t).toISOString().slice(11,16)+' UTC');
  let h='<br>Sand je Phase: Tag '+k(P.tag)+' · Sonnenuntergang '+k(P.ss)+' · Nacht '+k(P.nacht)+' · Höhenwechsel '+k(P.wech);
  /* je Abend einzeln (Start bei Sonnenuntergang = 1. Abend) und die Höhenwechsel mit Anzahl (Nachtrag 17.12.2026) */
  if(P.eves&&P.eves.length)h+='<br>Abende einzeln: '+P.eves.map(e=>fT(e.t)+' '+k(e.kg)).join(' · ');
  if(P.chg&&P.chg.length){const c=P.chg.filter(x=>x.kg>=0.5);h+='<br>'+P.chg.length+' Höhenwechsel'+(c.length?', davon '+c.length+' mit Sand (Steigen ohne Sonne, Sinken mit Ventil): '+c.map(x=>Math.round(x.from)+'→'+Math.round(x.to)+' m '+k(x.kg)).join(' · '):'')}
  if(r.isle)h+='<br>Insel zu klein für die Landung (unter etwa 50 × 50 km): dort nicht gelandet, weitergerechnet.';
  for(const u of r.invUp||[])h+='<br>Aufstieg auf Inversion ('+Math.round(u.z)+' m, +'+u.dT.toFixed(1)+' K) '+fT(u.t)+': einmalig '+k(u.E)+(isFinite(u.h)?', lohnt nach '+u.h.toFixed(1)+' h':', spart nichts');
  return h+'<div class="note" style="white-space:normal">Gerechnet mit dem Temperaturprofil: am Tag Prallhöhe, Sand bei Sonnenuntergang und fürs Halten in der Nacht (oben auf einer Inversion weniger). Annahmen zu Überhitzung und Verbrauch vorläufig. Ziel Strecke: in den letzten '+GAS_T.endH+' h zählt aufgesparter Sand nicht mehr – die Rechnung setzt ihn bis auf die Landereserve für Höhe und Tempo ein. Tau und Reif noch nicht gerechnet.</div><div class="note gsandhint" style="white-space:normal"><b>Annahmen vorläufig; Praxiswerte von GB-Teams liegen eher bei 600–700 kg für 3 Nächte.</b></div>'}

/* Altes Pauschalmodell (Rückfall): Dauerverbrauch M·k, Steigen kostet M−carry(Höhe) nach Normatmosphäre, Sonnenuntergang sunsetPct */
/* isle: Inselregel anwenden (beim Rückfall wegen fehlender Temperatur ja; die interne Rückfallebene thermo:false bleibt bitgleich zu main) */
function gasSimA(F,lat0,lon0,t0,s0,opt,isle){
  const s=Object.assign({},GAS0,s0),k=rateK(s),Mend=fixMass(s)+s.reserveKg,dt=1800,K=(opt&&opt.K)||70,maxFt=Math.min(s.maxFt,GLEV[GLEV.length-1]);
  const tEnd=Math.min(t0+s.maxH*3600000,F.tv1);const levels=GLEV.filter(f=>f<=maxFt);
  const elevAt=(a,b)=>{const h=B.fcHull?B.fcHull(a,b):null;if(h!=null)return h;/* feines Gelände: Korridor-Hülle (Ersatzbreite FCR.RFB, Gasballon ohne Modellstreuung) */const e=B.elev?B.elev(a,b):null;return e==null?0:e};
  const sF=opt&&opt.startFt?levels.reduce((a,b)=>Math.abs(b-opt.startFt)<Math.abs(a-opt.startFt)?b:a,levels[0]):levels[0];
  const root0={lat:lat0,lon:lon0,ft:sF,M:mass0(s),t:t0,par:null,sea:0,seaSeen:false,best:null,d:0};
  let beam=[root0],bestAll=null,steps=0;const nStep=Math.floor((tEnd-t0)/1000/dt);
  for(let i=0;i<nStep;i++){
    const decide=i%6===0,next=[];
    for(const n of beam){
      const day=sunElev(n.lat,n.lon,n.t)>0,opts=decide?levels.filter(f=>f<=n.ft||((day||i===0)&&f<=n.ft+3000)):[n.ft];
      for(const ft of opts){
        let M=n.M;const z=ft*FT;
        if(ft>n.ft&&ft>1800){const c=carry(ft,s);if(M>c)M=c}
        M*=Math.exp(-k*dt/3600);
        /* Sonnenuntergang: das Gas kühlt ab, der Ballon verliert seine Überhitzung – Ballast in % der Masse */
        if(s.sunsetPct&&sunElev(n.lat,n.lon,n.t)>0&&sunElev(n.lat,n.lon,n.t+dt*1000)<=0)M-=M*s.sunsetPct/100;
        if(M<=Mend)continue;
        const t=n.t,w1=B.windCol?(n.wc||(n.wc=B.windCol(F,n.lat,n.lon,t)))(z):B.windF(F,n.lat,n.lon,z,t),m=B.advance(n.lat,n.lon,w1[0],w1[1],dt/2),w2=B.windF(F,m[0],m[1],z,t+dt*500),p=B.advance(n.lat,n.lon,w2[0],w2[1],dt);
        if(B.fieldOutside(F,p[0],p[1]))continue;
        if((s.forbid||s.walls)&&forbidden(p[0],p[1],s.forbid,s.nfBuf,s.walls))continue;
        if(opt&&opt.cloud&&((B.cloudCol?B.cloudBlockC(n.cc||(n.cc=B.cloudCol(F,n.lat,n.lon,t)),i===0?null:n.ft*FT,z,opt.cloud):B.cloudBlock(F,n.lat,n.lon,i===0?null:n.ft*FT,z,t,opt.cloud))||B.cloudF(F,p[0],p[1],z,t+dt*1000)>=opt.cloud.cov))continue;
        const g=elevAt(p[0],p[1]);if(z<g+300)continue;
        if(opt&&opt.idx){const h=B.zoneHit(opt.idx,p[0],p[1],z-60,z+60,g||200,1,F,t+dt*1000);if(h.hard)continue}
        const land0=isLand(p[0],p[1]),land=isle&&land0===true&&smallIsle(p[0],p[1])?false:land0,c={lat:p[0],lon:p[1],ft,M,t:t+dt*1000,par:n,sea:n.sea+(land===false?0.5:0),seaSeen:n.seaSeen||land===false,best:n.best,d:B.dist(lat0,lon0,p[0],p[1])};
        /* Landemöglichkeit an diesem Punkt? */
        const hrs=c.t-t0,left=k>0?Math.log(c.M/Mend)/k:0;
        if(land===true&&hrs>=3*3600000&&sunElev(c.lat,c.lon,c.t)>-6&&(!c.seaSeen||left>=s.seaReserveH)){const v=landVal(c.d,c.lat,c.lon);if(!c.best||v>c.best.v)c.best={lat:c.lat,lon:c.lon,t:c.t,d:c.d,v,mtn:v<c.d,M:c.M,left,node:c}}
        next.push(c);
      }
    }
    if(!next.length)break;steps++;
    const buck=new Map();
    const pot=opt&&opt.pot;
    for(const c of next){const key=Math.round(c.lat*2)+'|'+Math.round(c.lon*2)+'|'+c.ft,o=buck.get(key);const pv=pot?pot.at(c.lat,c.lon,c.t):NaN;
      const bh=(k>0?Math.log(c.M/Mend)/k:0)*2,sc=(pv===pv?Math.max(pv,c.best?c.best.v:0):c.d+(c.best?c.best.v*0.3:0))+bh;c.sc=sc;c.sg=c.d+(c.best?c.best.v*0.3:0)+bh;if(!o||sc+c.sg>o.sc+o.sg)buck.set(key,c)}
    beam=B.diversePick([...buck.values()],K,c=>c.sc,c=>c.ft+'|'+Math.floor(B.bearing(lat0,lon0,c.lat,c.lon)/45),pot?c=>c.sg:null);
    for(const c of beam)if(c.best&&(!bestAll||c.best.v>bestAll.v))bestAll=c.best;
  }
  if(!bestAll)return{ok:false,why:'keine Landung an Land zwischen bürgerlicher Morgen- und Abenddämmerung gefunden',t0};
  const path=[];for(let n=bestAll.node;n;n=n.par)path.push({lat:n.lat,lon:n.lon,alt:n.ft*FT,ft:n.ft,t:n.t,sea:isLand(n.lat,n.lon)===false,M:n.M});path.reverse();
  let seaH=0,maxSea=0,cur=0;for(const p of path){if(p.sea){cur+=0.5;seaH+=0.5;maxSea=Math.max(maxSea,cur)}else cur=0}
  const used=mass0(s)-bestAll.M;
  return{ok:true,t0,land:{lat:bestAll.lat,lon:bestAll.lon,t:bestAll.t},mtn:!!bestAll.mtn,dist:B.distG?B.distG(lat0,lon0,bestAll.lat,bestAll.lon):bestAll.d,dur:bestAll.t-t0,leftH:bestAll.left,ballastUsed:used,ballastLeft:bestAll.M-fixMass(s),seaH,maxSea,path,maxFt:Math.max.apply(null,path.map(p=>p.ft))};
}

/* R-05: Strahl nur aus geländegeprüften Fahrten. pick() wählt aus den Fachbesten; wer gewählt ist, wird geprüft (ok einmal je Fahrt gemerkt);
   scheitert eine, ersetzt sie die nächstbeste ihres Fachs (ungeprüft, sie wird in der nächsten Runde geprüft), dann wird neu gewählt. */
function pickOk(buck,next,K2,ok,cmp,scr,pick){const keyOf=new Map();next.forEach((c,j)=>keyOf.set(c,K2[j]));
  for(let it=0;it<30;it++){const beam=pick();let bad=0;
    for(const c of beam){if(c._ok==null)c._ok=!!ok(c);if(c._ok)continue;bad++;const key=keyOf.get(c);
      const rest=next.filter((q,j)=>K2[j]===key&&q._ok!==false).sort(cmp);if(rest.length){scr(rest[0]);buck.set(key,rest[0])}else buck.delete(key)}
    if(!bad)return beam}
  return pick().filter(c=>(c._ok==null?(c._ok=!!ok(c)):c._ok))}

/* G-R-03: Abschnitt n → (lat,lon) auf Zielhöhe a gegen die Gelände-Hülle + clr, strenge Schranke über alle berührten Rasterzellen (B.segEnv).
   Höhe: beim Steigen linear von n.alt nach a, beim Sinken a. Ohne einzelnes Raster (Rasterrand, Lücke): dicht abtasten (halbe Rasterweite) mit terr. */
function segTerrOk(n,a,lat,lon,clr,terr){const lo=Math.min(a,n.alt),ub=B.envBound?B.envBound(n.lat,n.lon,lat,lon):null;if(ub!=null&&lo>=ub+clr)return true;
  const al=f=>Math.min(a,n.alt+(a-n.alt)*f);
  const r=B.segEnv?B.segEnv(n.lat,n.lon,lat,lon,(T,M,f0)=>al(f0)>=T+clr):null;if(r!=null)return r;
  return !B.segSamples(n.lat,n.lon,lat,lon).concat([[lat,lon,1]]).some(s=>{const h=terr(s[0],s[1]);return h==null||al(s[2])<h+clr})}

/* G2-06: Meldung, wenn in der Luft schon der erste Schritt an Gelände-Hülle + Abstand scheitert */
function airWhy(T,h,clr){return'In der Luft: kein Weg mit Gelände-Hülle + Abstand ab der aktuellen Höhe '+Math.round(h)+' m'+(T!=null?' (Hülle hier '+Math.round(T)+' m + '+clr+' m)':'')+' – die Geländeprüfung gilt ab dem ersten Schritt; höher steigen oder Grenzen prüfen'}
/* ---------- Heissluft-Weitfahrt: Strahlsuche über Fahrhöhe (Entscheid alle 30 min), Landung bei Tag an Land ---------- */
/* G2-01: zweiter Lauf mit Startphasen-Erleichterung (Klassen b/c), Ergebnis dann «nicht beurteilbar» (nb, ok=false) – siehe B.simulate */
function longSim(F,lat0,lon0,elev0,t0,o){const f0=B.DEM?B.DEM.fcR:null;try{return longSim1(F,lat0,lon0,elev0,t0,o)}finally{if(B.DEM)B.DEM.fcR=f0}}
function longSim1(F,lat0,lon0,elev0,t0,o){const r=longSim0(F,lat0,lon0,elev0,t0,o,false);if(r.ok&&B.spFinish&&r.SP)return B.spFinish(r,r,r.SP);if(r.ok||!r.SP||!r.SP.fail||!B.nbMark){delete r._best;return r}const q=longSim0(F,lat0,lon0,elev0,t0,o,true);
  if(!q.ok){delete q._best;return B.relaxNo(r,q)}return B.spFinish(q,r,q.SP)}
function longSim0(F,lat0,lon0,elev0,t0,o,relax){
  const dt=600,K=o.K||90,tEnd=Math.min(t0+o.maxH*3600000,o.tLand,F.tv1+1800000),alts=[];for(let a=600;a<=o.maxAlt;a+=300)alts.push(a);
  /* E4: ohne Gelände keine Annahme (früher 1300 m) – der Punkt gilt als nicht fahrbar, Meldung «Geländedaten fehlen» */
  let noD=0;const terr=(a,b)=>{const g=B.terrMax?B.terrMax(a,b):null;const v=g==null?(B.DEM&&B.DEM.grids.length?B.elev(a,b):null):g;if(v==null)noD++;return v};
  const root0={lat:lat0,lon:lon0,alt:elev0,t:t0,par:null,d:0,wn:null,fuel:o.fuel?o.fuel.L:null};let beam=[root0],best=null,d0=false;
  const SPw=B.startCfg?B.startCfg({lat:lat0,lon:lon0,elev:elev0,clr:o.clr,t0},elev0,o.climb):null;if(SPw)SPw.relax=!!relax;
  const N=Math.floor((tEnd-t0)/1000/dt);
  for(let i=0;i<N;i++){const next=[];
    for(const n of beam){const opts=i%3===0?alts:[n.alt];
      for(const a0 of opts){if(B.DEM)B.DEM.fcR=n.r!=null?n.r:o.ens&&o.ens.length&&B.FCR?B.FCR.R0:null;/* Korridorbreite feines Gelände (core.js FCR) */const g0=terr(n.lat,n.lon),a=Math.max(a0,i===0?a0:0);if(g0==null||(i>0||o.air)&&a<g0+o.clr)continue;
        if(o.shear&&a!==n.alt){const sf=n.sf||(n.sf=B.shearFn(F,n.lat,n.lon,n.t,Math.min(elev0,600),o.maxAlt));if(sf(i===0?elev0+50:n.alt,i===0?Math.max(elev0+150,Math.min(a,elev0+900)):a)>o.shear)continue}
        const z=i===0?Math.max(elev0+150,Math.min(a,elev0+900)):a,t=n.t;let p,sx=null;
        /* G2-04: erster Schritt ab dem Boden in Teilschritten mit dem Wind der erreichten Höhe, Startphasen-Regel je Teilstück (B.startStep) */
        if(i===0&&!o.air&&B.startStep){const st=B.startStep(F,SPw,n,a,dt,'max');if(!st||st.out)continue;p=[st.lat,st.lon];sx=st.sx}
        else{const w1=B.windCol?(n.wc||(n.wc=B.windCol(F,n.lat,n.lon,t)))(z):B.windF(F,n.lat,n.lon,z,t),m=B.advance(n.lat,n.lon,w1[0],w1[1],dt/2),w2=B.windF(F,m[0],m[1],z,t+dt*500);p=B.advance(n.lat,n.lon,w2[0],w2[1],dt)}
        if(B.fieldOutside(F,p[0],p[1]))continue;
        if(o.inside&&!o.inside(p[0],p[1]))continue;
        const es=B.ensStep&&B.DEM&&B.DEM.mt&&B.DEM.mt.size?B.ensStep(o,n,z,dt,p[0],p[1],i===0&&!o.air&&B.startStep&&SPw?{a,climb:SPw.climb}:null):null;if(es)B.DEM.fcR=Math.max(es.r,n.r||0);
        if(o.cloud&&((B.cloudCol?B.cloudBlockC(n.cc||(n.cc=B.cloudCol(F,n.lat,n.lon,t)),i===0?elev0:n.alt,a,o.cloud):B.cloudBlock(F,n.lat,n.lon,i===0?elev0:n.alt,a,t,o.cloud))||B.cloudF(F,p[0],p[1],a,t+dt*1000)>=o.cloud.cov))continue;
        const g=terr(p[0],p[1]);if(g==null||(i>0||o.air)&&a<g+o.clr)continue;
        /* G-R-06: erster Schritt ab dem Boden mit der Startphasen-Regel (B.startPhase, wie in der Alpenrechnung); o.air = Start in der Luft (Fortsetzung) */
        if(i===0&&!o.air&&B.startPhase&&!B.startStep){if(!B.startPhase(SPw,n,a,p[0],p[1],dt,'max'))continue;sx=SPw.cur}
        let wn=n.wn;if(o.idx){const h=B.zoneHit(o.idx,p[0],p[1],a-100,a+100,B.elev(p[0],p[1])||400,2,F,t+dt*1000);if(h.hard)continue;if(h.warn.length)wn=(wn||[]).concat(h.warn.map(x=>x.n)).filter((x,i,A)=>A.indexOf(x)===i)}
        /* Höhe kostet Gas: Verbrauch je Schritt aus Lufttemperatur und Höhe (Eco-Physik, an eurer Referenzfahrt geeicht) plus 1 l je 100 m Steigen */
        let fuel=null;if(o.fuel){const T=o.fuel.T(z,p[0],p[1],t),lh=o.fuel.rate(T,z);if(lh==null)continue;fuel=n.fuel-lh*dt/3600-Math.max(0,z-(i===0?elev0:n.alt))/100;if(fuel<o.fuel.res)continue}
        next.push({lat:p[0],lon:p[1],alt:i===0?a:a,t:t+dt*1000,par:n,d:o.o0?B.dist(o.o0[0],o.o0[1],p[0],p[1]):B.dist(lat0,lon0,p[0],p[1]),wn,g,fuel,i,sx,en:es?es.en:null,r:es?es.r:n.r,cr:n.cr||(B.coarseRough&&B.coarseRough(p[0],p[1])?{d:B.dist(lat0,lon0,p[0],p[1])}:null)})}}
    if(!next.length){if(i===0)d0=true;break}
    /* R-05: Gelände zwischen den Rechenpunkten (Abstand eine Rasterweite, höchstens 2 km; grobe Vorprüfung mit Blockmaxima). Höhe dort: beim Steigen linear
       von der alten zur neuen Höhe (der Ballon braucht Zeit zum Steigen), beim Sinken die neue Höhe. Geprüft werden nur die Fahrten,
       die in den Strahl kommen (pickOk); scheitert eine, rückt die nächstbeste desselben Fachs nach – weniger Rechenzeit, jede Fahrt im Strahl ist geprüft. */
    /* G2-06: in der Luft (o.air) gilt die volle Prüfung schon im ersten Schritt; nur ab dem Boden die Startphasen-Regel */
    const segOk=c=>{if(B.DEM)B.DEM.fcR=c.r!=null||c.par.r!=null?Math.max(c.r||0,c.par.r||0):null;return(c.i===0&&!o.air)||!B.segSamples||segTerrOk(c.par,c.alt,c.lat,c.lon,o.clr,terr)};
    const buck=new Map(),K2=next.map(c=>Math.round(c.lat*10)+'|'+Math.round(c.lon*7)+'|'+c.alt);next.forEach((c,j)=>{const q=buck.get(K2[j]);if(!q||c.d>q.d)buck.set(K2[j],c)});
    const pot=o.pot,scr=c=>{const pv=pot?pot.at(c.lat,c.lon,c.t):NaN,w3=(c.wn?c.wn.length:0)*3;c.sc=(pv===pv?Math.max(pv,c.d):c.d)-w3;c.sg=c.d-w3};for(const c of buck.values())scr(c);
    beam=pickOk(buck,next,K2,segOk,(x,y)=>y.d-x.d,scr,()=>B.diversePick([...buck.values()],K,c=>c.sc,c=>Math.round(c.alt/600)+'|'+Math.floor(B.bearing(lat0,lon0,c.lat,c.lon)/45),pot?c=>c.sg:null));
    if(!beam.length){if(i===0)d0=true;break}
    for(const c of beam){const dur=c.t-t0;if(dur<1800000)continue;
      if(isLand(c.lat,c.lon)!==false&&!smallIsle(c.lat,c.lon)&&(o.sunBuf==null||(!nearSea(c.lat,c.lon)&&c.t<=B.sunTimes(c.t,c.lat,c.lon).set-o.sunBuf*60000))){c.v=landVal(c.d,c.lat,c.lon);if(!best||(!!best.cr===!!c.cr?c.v>best.v:best.cr))best=c}}/* G2-02: Wege nur durch feines oder flaches Gelände gehen vor */
  }
  if(!best)return{ok:false,t0,SP:SPw,why:o.air&&d0?airWhy(terr(lat0,lon0),elev0,o.clr):SPw&&SPw.fail&&d0?B.startWhy(SPw):(noD||SPw&&SPw.nodem)&&B.demWhy?B.demWhy(SPw&&SPw.nodem?SPw:null):'keine Landung an Land gefunden'};
  const path=[];for(let n=best;n;n=n.par){path.push({lat:n.lat,lon:n.lon,alt:n.alt,t:n.t,wn:n.wn,fuel:n.fuel});if(n.r!=null)path[path.length-1].fr=n.r}path.reverse();
  const at=h=>{let q=null;for(const p of path)if(p.t-t0<=h*3600000)q=p;return q?B.dist(lat0,lon0,q.lat,q.lon):0};
  if(best.cr){/* G2-02: nur grobes Gelände im Gebirge – nicht beurteilbar */const q={ok:false,t0,path,end:path[path.length-1],dist:B.distG?B.distG(lat0,lon0,best.lat,best.lon):best.d,dur:best.t-t0,warns:best.wn||[],maxAlt:Math.max.apply(null,path.map(p=>p.alt)),nb:{cls:'g',d:best.cr.d,T:NaN,M:NaN,al:NaN,h:NaN,rate:NaN,climb:SPw?SPw.climb:3}};q.why=B.nbText(q.nb);return q}
  return{ok:true,t0,path,end:path[path.length-1],fuelLeft:best.fuel,mtn:best.v<best.d,dist:B.distG?B.distG(lat0,lon0,best.lat,best.lon):best.d,dur:best.t-t0,d6:at(6),d8:at(8),warns:best.wn||[],maxAlt:Math.max.apply(null,path.map(p=>p.alt)),SP:SPw,nbx:B.nbWorst?B.nbWorst(best):null,_best:best};
}

/* Vorausschau-Felder je Startort: Gasballon (Landung an Land, Sonne höher als −6°: von der bürgerlichen Morgen- bis zur bürgerlichen Abenddämmerung) und Heissluft-Weitfahrt (Landung an Land vor Sonnenuntergang) */
function gasPot(F,lat0,lon0,t0,t1,s,maxFt){if(potLz())return B.potLazy(F,gasPotO(lat0,lon0,t0,t1,s,maxFt),noAlpH());const na=B.DEM&&B.DEM.noAlp;if(B.DEM)B.DEM.noAlp=1;try{return gasPot0(F,lat0,lon0,t0,t1,s,maxFt)}finally{if(B.DEM)B.DEM.noAlp=na}}
function gasPotO(lat0,lon0,t0,t1,s,maxFt){const levels=GLEV.filter(f=>f<=(maxFt||16000)).map(f=>f*FT),fb=s&&s.forbid&&s.forbid.slice(),wl=s&&s.walls,nb=s&&s.nfBuf;
  /* term = termS (ortsfest: Land, Insel, Gebirge, Entfernung) + termT (Sonne) – dasselbe Ergebnis, für die Vorausschau nach Bedarf (B.potLazy) getrennt */
  return{t0,t1,dtH:1,res:0.5,levels,block:(fb&&fb.length)||wl?(a,b)=>!!forbidden(a,b,fb,nb,wl):null,ground:(a,b)=>(B.elev?B.elev(a,b)||0:0)+300,
    term:(a,b,t)=>{if(isLand(a,b)===false||sunElev(a,b,t)<=-6||smallIsle(a,b))return NaN;return landVal(B.dist(lat0,lon0,a,b),a,b)},
    termS:(a,b)=>isLand(a,b)===false||smallIsle(a,b)?NaN:landVal(B.dist(lat0,lon0,a,b),a,b),termT:(a,b,t)=>!(sunElev(a,b,t)<=-6)}}
/* Vorausschau nach Bedarf (B.potLazy, bitgleich); globalThis.POTFULL = alter Weg über das ganze Raster (Vergleich in Tests und tools/perf_fahrt.js) */
const potLz=()=>!!B.potLazy&&!globalThis.POTFULL,noAlpH=()=>{let na;return{enter(){if(B.DEM){na=B.DEM.noAlp;B.DEM.noAlp=1}},leave(){if(B.DEM)B.DEM.noAlp=na}}};
function gasPot0(F,lat0,lon0,t0,t1,s,maxFt){return B.potential(F,gasPotO(lat0,lon0,t0,t1,s,maxFt))}
/* wie gasPot, aber in Scheiben mit Pausen für den Bildschirm (bitgleich); der Gelände-Schalter noAlp gilt nur innerhalb der Scheiben.
   seeds: Startpunkte [{lat,lon,t}] – von dort wird der Bedarf vorgerechnet (ohne Angabe: Startort zur ersten Zeit) */
async function gasPotA(F,lat0,lon0,t0,t1,s,maxFt,stop,seeds){
  if(!potLz())return B.potentialA(F,gasPotO(lat0,lon0,t0,t1,s,maxFt),Object.assign({stop},noAlpH()));
  const p=B.potLazy(F,gasPotO(lat0,lon0,t0,t1,s,maxFt),noAlpH());await p.warmA(seeds&&seeds.length?seeds:[{lat:lat0,lon:lon0,t:t0}],stop);return p}
function hotPot(F,lat0,lon0,t0,t1,o){const levels=[];for(let a=600;a<=o.maxAlt;a+=600)levels.push(a);
  const sb=o.sunBuf,ins=o.inside,O={t0,t1,dtH:0.5,res:o.res||0.2,levels,block:ins?(a,b)=>!ins(a,b):null,ground:(a,b)=>{const g=B.terrMax?B.terrMax(a,b):null;return(g==null?(B.elev(a,b)||400):g)+(o.clr||300)},
    term:(a,b,t)=>{if(isLand(a,b)===false||smallIsle(a,b)||nearSea(a,b)||(ins&&!ins(a,b)))return NaN;if(sb!=null&&t>B.sunTimes(t,a,b).set-sb*60000)return NaN;return landVal(B.dist(lat0,lon0,a,b),a,b)},
    termS:(a,b)=>isLand(a,b)===false||smallIsle(a,b)||nearSea(a,b)||(ins&&!ins(a,b))?NaN:landVal(B.dist(lat0,lon0,a,b),a,b),termT:(a,b,t)=>!(sb!=null&&t>B.sunTimes(t,a,b).set-sb*60000)};
  return potLz()?B.potLazy(F,O):B.potential(F,O)}
root.FAR={ISLAND_MIN_KM,smallIsle,GAS_T,carryT,zCeilT,invTopsF,stabBelow,invBal,wzahl,gasPhase,gasNote,ttOk,T_MISS,tier,TOT,MAXM,moonIllum,moonAlt,sunElev,moonNight,setLand,isLand,isSea,nearSea,COAST_KM,LAND,GAS0,GLEV,rho,maxBallast,fixMass,mass0,carry,rateK,ceilFt,gasSim,longSim,pickOk,segTerrOk,gasPotA,gasPot,hotPot,hiMtn,forbidden,FORBID,setNoFly,inNoFly,get NOFLY(){return NOFLY}};
})(typeof window!=='undefined'?window:globalThis);
