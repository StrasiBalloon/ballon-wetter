/* Ladeanzeige: zeigt oben im Kopf, was gerade geladen wird (Modelle, Windfelder, Nebel, Stationen, Lufträume …).
   Zählt jeden echten Netzabruf: fetch() der Seite und Connector-Aufrufe im Claude-Artefakt. Gespeicherte Daten erscheinen nicht. */
(function(){
'use strict';
const MN={icon_d2:'ICON-D2',icon_eu:'ICON-EU',icon_global:'ICON',icon_seamless:'ICON',ecmwf_ifs025:'ECMWF',ecmwf_aifs025:'ECMWF-AIFS',
  gfs_seamless:'GFS',meteoswiss_icon_ch1:'ICON-CH1',meteoswiss_icon_ch2:'ICON-CH2',meteofrance_seamless:'Météo-France',ukmo_seamless:'UKMO'};
const FILES={'airspace.json':'Lufträume Alpen','airspace_eu.json':'Lufträume Europa','dabs.json':'DABS heute','dabs_next.json':'DABS morgen',
  'grenzen.json':'Landesgrenzen','land.json':'Küstenlinien','gbr2026.json':'Gordon-Bennett-Spuren','nofly.json':'Sperrgebiet Gordon Bennett','i18n.json':'Sprache','dem.json':'Geländemodell Schweiz',
  'dem_eu.json':'Geländemodell Europa','basemap.json':'Kartengrundlage','basemap_eu.json':'Kartengrundlage Europa','osm_ch.json':'Karte Schweiz'};
const norm=s=>String(s||'').replace('://customer-api.','://api.').replace(/([?&])apikey=[^&]*&?/,'$1').replace(/[?&]$/,'');
const HINT=new Map();
function hint(url,label){if(!label)return;HINT.set(norm(url),label);if(HINT.size>600)HINT.delete(HINT.keys().next().value)}
function unwrap(u){try{const x=new URL(u,'https://x.invalid/');if(x.pathname==='/api/get'&&x.searchParams.get('url'))return x.searchParams.get('url')}catch(e){}return String(u)}
function models(p){const m=p.get('models');if(!m)return'';const a=m.split(',').filter(Boolean).map(x=>MN[x]||x.toUpperCase());return a.length>2?a.length+' Modelle':a.join('/')}
/* → {k: Name ohne Punktzahl (zum Gruppieren), n: Anzahl Punkte} */
function classify(url){
  url=unwrap(url);let u;try{u=new URL(url,'https://x.invalid/')}catch(e){return{k:'Daten',n:0}}
  const h=u.hostname,p=u.searchParams,path=u.pathname,file=path.split('/').pop();
  const n=(p.get('latitude')||p.get('lat')||'').split(',').filter(Boolean).length,hv=p.get('hourly')||'',dv=p.get('daily')||'',mod=models(p),M=s=>s+(mod?' '+mod:'');
  let k;
  if(/open-meteo\.com$/.test(h)){
    if(/^historical/.test(h))k=M('Damalige Prognose');
    else if(/^ensemble/.test(h))k=M('Ensemble')+' – Wind-Streuung';
    else if(/elevation/.test(path)||dv==='temperature_2m_max')k='Geländehöhen';
    else if(/pressure_msl/.test(hv)&&!/wind/.test(hv))k=M('Föhn-Index');
    else if(/_1000hPa/.test(hv)&&/visibility/.test(hv))k='Nebel & Bodenwetter Landeplätze';
    else if(/sunrise/.test(dv))k='Bodenwetter Startplätze';
    else if(/cape/.test(hv)&&/temperature_\d+hPa/.test(hv))k='Wetter entlang der Fahrt';
    else if(p.get('past_days'))k='Modellvergleich Messstationen'+(mod?' ('+mod+')':'');
    else if(/hPa/.test(hv)&&/wind_/.test(hv))k=n>1?M('Windfeld'):M('Höhenprofil Wind & Wolken');
    else k=M('Wetter');
  }
  else if(/meteoblue/.test(h))k='meteoblue Höhenwind';
  else if(/ballonfrieden/.test(h))k=p.get('a')==='series'?'Messreihe Station '+(p.get('s')||''):'Messstationen aktuell';
  else if(/openaip/.test(h))k='Lufträume openAIP '+file.slice(0,2).toUpperCase();
  else if(/aviationweather/.test(h))k='METAR/TAF Flugplätze';
  else if(/overpass/.test(h))k=/osm\.ch$/.test(h)?'Kartendetails OpenStreetMap':'Landeraum OpenStreetMap';
  else if(/openstreetmap\.org$/.test(h))k='Kartendetails OpenStreetMap';
  else if(FILES[file])k=FILES[file];
  else if(path==='/api/ping')k='Anmeldung';
  else if(path==='/api/frei')k='Freischaltungen';
  else if(path==='/api/use')return null;
  else if(path==='/api/me'||/^\/api\/auth\//.test(path))return null;
  else if(/\.(png|jpe?g|svg|js|css|html)$/.test(file))return null;
  else k=h&&h!=='x.invalid'?h:(file||'Daten');
  const hl=HINT.get(norm(url));
  return{k:hl?hl+' – '+k:k,n};
}
const RUN=new Map(),LOG=[];let seq=0,burst=0,done=0,bad=0,tm=0,hideT=0;
function el(){return typeof document!=='undefined'&&document.querySelector?document.querySelector('#net'):null}
/* ---------- Ladeanzeige: eine kleine Wettkampffahrt, immer an derselben Stelle oben ----------
   Bei jedem Laden und bei jeder Rechnung fährt ein Ballon eine zufällig gewählte Aufgabe aus dem Wettkampf-Regelwerk (20 Stück):
   Zielkreuze, Wertungsgebiete, Hase, 3D-Ring. An jedem Ziel fällt ein Marker – mal genau, mal daneben. Kein Text; Einzelheiten nur im Tooltip. */
const balloon=(cls,a,b,c)=>'<svg class="'+cls+'" viewBox="0 0 18 25" aria-hidden="true"><path d="M9 1c4.300 0 7.500 3.200 7.500 7.100 0 3.600-2.800 6.100-4.800 8.500H6.300C4.300 14.200 1.500 11.700 1.500 8.100 1.500 4.200 4.700 1 9 1z" fill="'+a+'"/><path d="M9 1c1.600 0 2.800 3.200 2.800 7.100 0 3.600-1 6.100-1.800 8.500H8C7.200 14.200 6.200 11.700 6.200 8.100 6.200 4.200 7.400 1 9 1z" fill="'+b+'" opacity=".92"/><path d="M9 1c.5 0 .9 3.200.9 7.100 0 3.600-.3 6.100-.5 8.500h-.8c-.2-2.400-.5-4.900-.5-8.500C8.100 4.200 8.500 1 9 1z" fill="'+c+'"/>'+
  '<path d="M6.600 16.800l.8 2.600M11.400 16.800l-.8 2.600" stroke="#3b2a18" stroke-width=".55"/><rect x="7.100" y="19.200" width="3.800" height="3" rx=".6" fill="#8a5a2b" stroke="#5c3a17" stroke-width=".45"/></svg>';
/* Hauptballon: der Blaser-Ballon – weisse Hülle mit blauem Schriftzug, blaues Unterteil mit Schweizer Fahne, türkiser Rand, blauer Korb */
/* Schriftzug «Blaser.» aus dem Original-Logo (Logo_Blaser_rgb.eps), Kasten 0–107 × 0–30 */
const BLOGO='M103.42 30.01 C101.28 30.01 99.54 28.27 99.54 26.13 C99.54 23.98 101.28 22.25 103.42 22.25 C105.56 22.25 107.3 23.98 107.3 26.13 C107.3 28.27 105.56 30.01 103.42 30.01 Z M55.97 7.75 C57.68 7.5 61.08 7.59 62.67 7.86 L62.67 14.9 C61.26 14.16 59.37 13.93 58.75 14.32 C58.31 14.61 57.84 15.23 58.52 16.01 C60.03 17.73 63.1 20.02 63.11 23.39 C63.14 28.04 59.59 29.92 55.94 29.89 L50.3 29.89 L50.3 22.16 C50.95 22.79 52.27 23.11 53.17 23.13 C55.67 23.19 54.79 21.6 53.7 20.39 C52.74 19.34 50.43 17.17 50.15 14.36 C49.65 9.26 53.44 8.11 55.97 7.75 Z M77.31 14.32 C76.81 13.28 75.2 13.05 74.5 13.13 C72.64 13.34 70.29 15.7 71.17 18.27 L77.31 14.32 Z M73.42 23.06 C76.13 24.46 82.65 21.84 84.2 19.09 L84.2 27.31 C81.4 29.57 78.96 30.21 75.14 30.21 C68.82 30.21 63.8 25.4 63.8 19.16 C63.8 11.4 69.85 6.99 75.62 7.22 C80.33 7.4 84.22 10.6 85.41 14.98 L73.42 23.06 Z M94.04 19.55 L94.04 29.98 L86.48 29.98 L86.48 7.5 L93.57 7.51 L93.57 10.09 C94.05 8.17 96.06 6.95 99.06 7.26 L99.06 15.8 C98.11 15.33 94.13 14.53 94.04 19.55 Z M39.69 19.77 C38.74 19.77 37.46 20.3 37.46 21.98 C37.46 23.55 38.38 24.24 39.69 24.24 C41 24.24 41.74 23.17 41.74 21.98 C41.74 20.94 41.08 19.77 39.69 19.77 Z M48.82 30.03 L42.21 30.02 L42.21 27.57 C41.3 28.81 40.24 30.15 37.06 30.15 C33.35 30.15 29.89 27.14 30.15 22.54 C30.6 14.69 38.52 13.69 41.52 16.5 L41.52 15.33 C41.52 12.94 37.72 12.35 31.36 14.09 L33.07 8.29 C35.22 7.85 38.7 7.56 41.15 7.74 C45.52 8.08 48.82 9.06 48.82 15.22 L48.82 30.03 Z M21.68 30 L21.68 0 L29.24 0 L29.24 30 L21.68 30 Z M7.93 23.22 L9.74 23.22 C10.89 23.22 12.45 22.44 12.39 20.63 C12.34 19.14 11.89 18.04 9.74 18.03 L7.93 18.03 L7.93 23.22 Z M7.93 12.3 L9.74 12.3 C10.86 12.3 12.45 11.52 12.39 9.71 C12.34 8.22 11.89 7.12 9.74 7.11 L7.93 7.11 L7.93 12.3 Z M0 0.28 L10.98 0.28 C17.12 0.28 20.1 4.07 20.1 8.82 C20.1 11.8 18.99 14.08 16.75 15.49 C17.15 15.23 20.39 17.03 20.55 21.58 C20.7 26.05 18.32 29.97 12.35 29.97 L0 29.97 L0 0.28 Z';
const BLASER='<svg class="rwb rwm" viewBox="0 0 18 25" aria-hidden="true"><defs><clipPath id="bzc"><path d="M9 1c4.300 0 7.500 3.200 7.500 7.100 0 3.600-2.800 6.100-4.800 8.500H6.300C4.300 14.200 1.500 11.700 1.500 8.100 1.500 4.200 4.700 1 9 1z"/></clipPath>'+
  '<radialGradient id="bz1" cx=".36" cy=".26" r=".85"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#eef1f5"/><stop offset=".8" stop-color="#c9d1dc"/><stop offset="1" stop-color="#9eaabb"/></radialGradient>'+
  '<linearGradient id="bz2" x1="0" x2="1"><stop offset="0" stop-color="#1a3f8f"/><stop offset=".32" stop-color="#3a74dd"/><stop offset=".6" stop-color="#2458b8"/><stop offset="1" stop-color="#12306f"/></linearGradient>'+
  '<linearGradient id="bz3" x1="0" x2="1"><stop offset="0" stop-color="#1c7f9f"/><stop offset=".35" stop-color="#49c0e6"/><stop offset="1" stop-color="#176a86"/></linearGradient>'+
  '<radialGradient id="bz4" cx=".34" cy=".22" r=".42"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'+
  '<radialGradient id="bz5" cx=".42" cy=".4" r=".7"><stop offset=".55" stop-color="#001033" stop-opacity="0"/><stop offset="1" stop-color="#001033" stop-opacity=".38"/></radialGradient>'+
  '<linearGradient id="bz6" x1="0" x2="1"><stop offset="0" stop-color="#1b2a6b"/><stop offset=".4" stop-color="#3b55c4"/><stop offset="1" stop-color="#141f52"/></linearGradient></defs>'+
  '<g clip-path="url(#bzc)"><rect x="0" y="0" width="18" height="18" fill="url(#bz1)"/>'+
  '<path transform="translate(2.750 6.150) scale(.1165)" fill="#2458b8" fill-rule="evenodd" d="'+BLOGO+'"/>'+
  '<path d="M0 11.100Q9 12.900 18 11.100V18H0z" fill="url(#bz2)"/><path d="M0 15.250Q9 16.500 18 15.250V18H0z" fill="url(#bz3)"/>'+
  '<path d="M9 1v16M6.900 1.300C4.300 4.500 4.500 11.500 7.700 16.800M11.100 1.300C13.700 4.500 13.500 11.500 10.300 16.800M4.700 2.600C1.900 6 2.600 11.800 6.600 16.800M13.300 2.600C16.100 6 15.400 11.800 11.400 16.800" fill="none" stroke="#56657e" stroke-width=".16" opacity=".5"/>'+
  '<rect x="8.150" y="12.700" width="1.700" height="1.700" fill="#e0262b"/><path d="M9 13.050v1M8.500 13.550h1" stroke="#fff" stroke-width=".4"/>'+
  '<rect x="0" y="0" width="18" height="18" fill="url(#bz5)"/><ellipse cx="6.300" cy="4.800" rx="3.600" ry="3.200" fill="url(#bz4)"/></g>'+
  '<path d="M6.300 16.600h5.400l-.9 1.700H7.200z" fill="url(#bz3)"/><path d="M7.200 18.300l.5 1.300M10.800 18.300l-.5 1.300M9 18.300v1.300" stroke="#26324d" stroke-width=".35"/>'+
  '<rect x="7.100" y="19.500" width="3.800" height="2.900" rx=".55" fill="url(#bz6)"/><rect x="7.100" y="19.500" width="3.800" height=".7" rx=".35" fill="#0f1a45" opacity=".55"/></svg>';
const COLS=[['#0a78c2','#ffffff','#e23b2e'],['#d8342b','#ffd23f','#1b4e9b'],['#1f9d55','#ffffff','#f2b01e'],['#6b3fa0','#ffd23f','#ffffff'],['#f28c1e','#ffffff','#1b4e9b']];
/* Aufgaben: x = Zielkreuze, area = Wertungsgebiete, drop = Markerabwürfe (ohne Angabe: an jedem Kreuz), jeweils als Anteil der Fahrt */
const TASKS=[['JDG','Judge Declared Goal – vom Wettkampfleiter gesetztes Ziel',{x:[.62]}],['PDG','Pilot Declared Goal – selbst gewähltes Ziel',{x:[.74]}],['HWZ','Hesitation Waltz – eines von mehreren Zielen',{x:[.42,.6,.8],one:1}],
  ['FIN','Fly In – eigener Startplatz, Ziel anfahren',{x:[.88],low:1}],['FON','Fly On – nach dem ersten Marker ein neues Ziel',{x:[.38,.8]}],['HNH','Hare and Hounds – dem Hasen folgen',{x:[.86],hare:1}],
  ['WSD','Watership Down – zum Startplatz des Hasen und ihm nach',{x:[.3,.86],hare:1}],['GBM','Gordon Bennett Memorial – Marker im Wertungsgebiet nahe am Ziel',{x:[.72],area:[[.6,.84]]}],
  ['CRT','Calculated Rate of Approach – Wertungsgebiete mit Zeitfenstern',{x:[.75],area:[[.5,.6],[.62,.72],[.74,.84]]}],['RTA','Race to an Area – so schnell wie möglich ins Gebiet',{x:[],area:[[.76,.92]],drop:[.8]}],
  ['ELB','Elbow – grösste Richtungsänderung',{x:[],drop:[.2,.5,.84],kink:1}],['LRN','Land Run – grösstes Dreieck',{x:[],drop:[.2,.52,.86]}],['MDT','Minimum Distance – kürzeste Strecke nach Mindestzeit',{x:[],area:[[.3,.6]],drop:[.34]}],
  ['SFL','Shortest Flight – kürzeste Fahrt ins Wertungsgebiet',{x:[],area:[[.4,.7]],drop:[.43]}],['MDD','Minimum Distance Double Drop – zwei Marker, zwei Gebiete, kleinster Abstand',{x:[],area:[[.3,.48],[.52,.7]],drop:[.46,.54]}],
  ['XDT','Maximum Distance Time – weiteste Strecke in der Zeit',{x:[],drop:[.9],low:1}],['XDI','Maximum Distance – weiteste Strecke im Gebiet',{x:[],area:[[.3,.9]],drop:[.88]}],
  ['XDD','Maximum Distance Double Drop – zwei Marker möglichst weit auseinander',{x:[],area:[[.2,.4],[.66,.86]],drop:[.22,.84]}],['ANG','Angle – grösste Abweichung von der Sollrichtung',{x:[],drop:[.3,.8],kink:1}],
  ['3DT','3D Shape Task – längster Weg durch die Figur am Himmel',{x:[],drop:[],ring:.5}]];
const SKY=['linear-gradient(180deg,#2f6fb8 0,#6fa9dc 45%,#f6d9b0 78%,#f9c98f 100%)','linear-gradient(180deg,#3d86cf 0,#8fc3ee 55%,#dff0fb 100%)','linear-gradient(180deg,#2b4f8f 0,#7d7fb6 42%,#f1a98a 76%,#f8c27c 100%)'];
/* Fahrprofil: bei jedem Laden neu gewürfelt – der Ballon steigt und sinkt mehrmals, über Zielen und Gebieten kommt er tief herunter.
   K = Stützpunkte [Anteil der Fahrt, Höhe im Kasten 0–40 (36 = Boden)], dazwischen weich verbunden; waagrecht läuft er gleichmässig. */
let K=[[0,36],[.5,20],[1,36]];const YT=16.5,YG=36;
function mkPath(o,drops){const low=!!o.low,pts=[[0,YG],[1,YG]],near=(drops||[]).concat(o.x||[],(o.area||[]).map(a=>(a[0]+a[1])/2));
  for(const t of near)if(t>.06&&t<.95)pts.push([t,rnd(29.5,32.5)]);                       /* tief über Ziel und Wertungsgebiet */
  if(o.ring!=null)pts.push([o.ring,rnd(20,24)]);
  const n=4+Math.floor(Math.random()*4);for(let k=0;k<n;k++){const t=rnd(.07,.93);if(pts.some(q=>Math.abs(q[0]-t)<.085))continue;pts.push([t,low?rnd(24,31):rnd(YT+.5,30)])}
  pts.sort((a,b)=>a[0]-b[0]);if(pts.length<4)pts.splice(1,0,[.3,rnd(18,24)],[.65,rnd(18,26)]);
  /* nach dem Start zügig hoch, vor der Landung noch einmal Luft unter dem Korb */
  if(pts[1][0]>.16)pts.splice(1,0,[.09,rnd(22,28)]);if(pts[pts.length-2][0]<.86)pts.splice(pts.length-1,0,[.93,rnd(27,31)]);return pts}
const bfP=t=>{t=Math.max(0,Math.min(1,t));let i=1;while(i<K.length-1&&K[i][0]<t)i++;const a=K[i-1],b=K[i],dt=(b[0]-a[0])||1e-6,u=(t-a[0])/dt,p=K[i-2]||a,n=K[i+1]||b,
    m1=i>1?(b[1]-p[1])/(b[0]-p[0]):0,m2=i<K.length-1?(n[1]-a[1])/(n[0]-a[0]):0,u2=u*u,u3=u2*u,y=(2*u3-3*u2+1)*a[1]+(u3-2*u2+u)*m1*dt+(-2*u3+3*u2)*b[1]+(u3-u2)*m2*dt;
  return[4+90*t,Math.max(YT,Math.min(YG,y))]};
const bfL=(a,b)=>{const N=Math.max(2,Math.ceil((b-a)*110));let s='';for(let i=0;i<=N;i++){const q=bfP(a+(b-a)*i/N);s+=(i?' L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)}return s};
const rnd=(a,b)=>a+Math.random()*(b-a);let SC=null,lastTask=-1;
function newScene(e){let k;do{k=Math.floor(Math.random()*TASKS.length)}while(k===lastTask);lastTask=k;const T=TASKS[k],o=T[2],col=COLS[Math.floor(Math.random()*COLS.length)],flip=Math.random()<.5;
  let dr=(o.drop||o.x).slice();if(o.one&&dr.length)dr=[dr[Math.floor(Math.random()*dr.length)]];K=mkPath(o,dr);
  SC={task:T,drops:dr.map(t=>({t,off:Math.random()<.55?rnd(-1,1):(Math.random()<.5?-1:1)*rnd(2,6.5),on:false})),hare:o.hare?rnd(.16,.24):0,curve:K};
  let h='<svg class="bfc c1" viewBox="0 0 30 14" aria-hidden="true"><ellipse cx="15" cy="9.500" rx="13" ry="4.500"/><ellipse cx="12.500" cy="6" rx="7" ry="5"/><ellipse cx="19.500" cy="7.500" rx="5" ry="3.800"/></svg><svg class="bfc c2" viewBox="0 0 30 14" aria-hidden="true"><ellipse cx="15" cy="9.500" rx="13" ry="4.500"/><ellipse cx="12.500" cy="6" rx="7" ry="5"/><ellipse cx="19.500" cy="7.500" rx="5" ry="3.800"/></svg><svg class="bfs" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"'+(flip?' style="transform:scaleX(-1)"':'')+'><path d="M0 30 C10 24 18 27 27 25 S44 20 55 26 S74 22 84 25 S96 27 100 24 V40 H0z" fill="#7fa7a0" opacity=".7"/><path d="M0 34 C12 29 22 33 34 31 S56 28 68 33 S88 30 100 32 V40 H0z" fill="#4f8a4a"/><path d="M0 37 C20 34 40 38 60 36 S90 35 100 37 V40 H0z" fill="#3c7438"/></svg>'+
    '<svg class="bfs" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="'+bfL(0,1)+'" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.300" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/><path class="bfd" d="" fill="none" stroke="#fff" stroke-width="1.700" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>';
  for(const a of o.area||[]){const x0=bfP(a[0])[0],x1=bfP(a[1])[0];h+='<i class="bfa" style="left:'+x0.toFixed(1)+'%;width:'+(x1-x0).toFixed(1)+'%"></i>'}
  for(const t of o.x)h+='<svg class="bfx" style="left:'+bfP(t)[0].toFixed(1)+'%" viewBox="0 0 15 8" aria-hidden="true"><path d="M1 1l13 6M14 1L1 7" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/></svg>';
  if(o.ring!=null){const q=bfP(o.ring);h+='<i class="bfr" style="left:'+q[0].toFixed(1)+'%;top:'+(q[1]/40*100).toFixed(1)+'%"></i>'}
  if(SC.hare){const hc=COLS[(COLS.indexOf(col)+2)%COLS.length];h+=balloon('rwb rwh',hc[0],hc[1],hc[2])}
  e.style.background=SKY[Math.floor(Math.random()*SKY.length)];e.innerHTML=h+BLASER}
function place(){const e=el();if(!e||!e.style||typeof document==='undefined')return;try{if(e.parentNode!==document.body)document.body.appendChild(e);const n=document.querySelector('#tabs'),r=n&&n.getBoundingClientRect?n.getBoundingClientRect():null;e.style.top=Math.max(8,r&&r.bottom>0?r.bottom+6:8)+'px'}catch(x){}}
if(typeof window!=='undefined'&&window.addEventListener)window.addEventListener('scroll',()=>{const e=el();if(e&&!e.hidden)place()},{passive:true});
/* Flüssige Bewegung: die Anzeige läuft in einer eigenen Bildschleife. Der gemeldete Stand ist nur das Ziel – der Ballon gleitet dorthin,
   kriecht dazwischen langsam weiter und stockt nie; am Ende fährt er in knapp einer Sekunde zum Schluss und der Balken blendet aus. */
const AN={cur:0,tgt:0,idle:false,raf:0,last:0,doneAt:0};
function draw(e){const t=Math.max(0,Math.min(1,AN.cur/100)),q=bfP(t),d=e.querySelector('.bfd'),b=e.querySelector('.rwm'),hh=e.querySelector('.rwh');if(!d)return;d.setAttribute('d',bfL(0,t));
  if(b){b.style.left=q[0].toFixed(2)+'%';b.style.top=(q[1]/40*100).toFixed(2)+'%'}if(hh){const g=bfP(Math.min(1,t+SC.hare));hh.style.left=g[0].toFixed(2)+'%';hh.style.top=(g[1]/40*100).toFixed(2)+'%'}
  /* Marker abwerfen, sobald der Ballon am Ziel vorbei ist: fällt aus Fahrhöhe, landet genau oder daneben */
  for(const m of SC.drops)if(!m.on&&t>=m.t){m.on=true;const g=bfP(m.t),x=Math.max(2,Math.min(98,g[0]+m.off)),k=document.createElement('i');k.className='bfm'+(Math.abs(m.off)<=1?' hit':'');k.style.left=x.toFixed(1)+'%';k.style.setProperty('--fall',Math.max(4,(36-g[1])/40*58).toFixed(0)+'px');k.style.setProperty('--dx',(-m.off*2).toFixed(0)+'px');e.appendChild(k)}}
function tick(ts){AN.raf=0;const e=el();if(!e||e.hidden||!SC)return;const dt=Math.min(0.1,AN.last?(ts-AN.last)/1000:0.016);AN.last=ts;K=SC.curve;
  if(AN.idle){AN.cur=Math.min(100,AN.cur+Math.min(70,Math.max(40,(100-AN.cur)/0.7))*dt)}
  else if(AN.tgt>AN.cur){AN.cur=Math.min(AN.tgt,AN.cur+Math.min(38,Math.max(7,(AN.tgt-AN.cur)*2.2))*dt)}
  else if(AN.cur<97)AN.cur=Math.min(97,AN.cur+Math.max(0.25,(97-AN.cur)*0.012)*dt);
  draw(e);
  if(AN.cur>=100){if(!AN.doneAt)AN.doneAt=ts;if(ts-AN.doneAt>1500&&AN.idle){e.hidden=true;e.innerHTML='';AN.last=0;return}}else AN.doneAt=0;
  AN.raf=requestAnimationFrame(tick)}
function bar(e,pc,cls,tip){const was=e.hidden,idle=/idle/.test(cls);if(!e.setAttribute||!e.querySelector||typeof requestAnimationFrame!=='function'){e.hidden=false;e.className=cls;e.textContent=tip;return}
  if(was&&idle)return;e.hidden=false;
  if(was||!SC||!e.querySelector('.bfd')||(!idle&&AN.cur>=99.5)){newScene(e);place();AN.cur=0;AN.doneAt=0;AN.last=0}
  AN.tgt=Math.max(pc,0);AN.idle=idle;e.className=cls+' bflight';e.setAttribute('role','progressbar');e.setAttribute('aria-label','Daten werden geladen');e.setAttribute('aria-valuenow',Math.round(pc));
  const d=e.querySelector('.bfd');if(d)d.setAttribute('stroke',/bad/.test(cls)?'#ffb38a':'#fff');e.title='Aufgabe '+SC.task[0]+': '+SC.task[1]+'\n'+tip;
  if(!AN.raf)AN.raf=requestAnimationFrame(tick)}
/* Rechnungen in den Reitern melden ihren Stand hierher – angezeigt wird er im selben Balken oben, nicht mehr als Text im Reiter */
const CALC={};let calcT=0;
function flight(msg,key){key=key||'x';if(!msg){if(CALC[key]){delete CALC[key];sched()}return''}const st=CALC[key]||(CALC[key]={t:Date.now(),pc:4});st.msg=String(msg);sched();return''}
function calcPc(){let pc=null,msg='';const now=Date.now();for(const k in CALC){const st=CALC[k];if(now-st.t>15*60000){delete CALC[k];continue}const m=/(\d+)\s+von\s+(\d+)/.exec(st.msg);let p=90*(1-Math.exp(-(now-st.t)/30000));if(m&&+m[2]>0)p=Math.max(p,10+80*Math.min(1,+m[1]/+m[2]));st.pc=Math.max(st.pc,Math.min(96,p));if(pc==null||st.pc<pc){pc=st.pc;msg=st.msg}}return pc==null?null:{pc,msg}}
function paint(){tm=0;const e=el();if(!e)return;const c=calcPc();clearTimeout(calcT);
  if(c){clearTimeout(hideT);bar(e,c.pc,'busy',c.msg+(RUN.size?'\nLädt '+(done+1)+' von '+burst:''));calcT=setTimeout(sched,1000);return}
  if(!RUN.size){if(!burst)return;
    bar(e,100,bad?'idle bad':'idle','✓ '+done+' Abruf'+(done===1?'':'e')+' geladen'+(bad?' · '+bad+' fehlgeschlagen':''));
    clearTimeout(hideT);hideT=setTimeout(()=>{if(!RUN.size&&!calcPc()){burst=done=bad=0;const x=el();if(x&&(!x.querySelector||typeof requestAnimationFrame!=='function')){x.hidden=true;x.innerHTML=''}}},bad?4000:1900);return}
  clearTimeout(hideT);
  bar(e,Math.max(4,Math.min(97,done/Math.max(1,burst)*100)),'busy'+(bad?' bad':''),'Lädt '+(done+1)+' von '+burst+'\n'+LOG.slice(-15).join('\n'));
}
function sched(){if(!tm)tm=setTimeout(paint,120)}
function start(url){const c=classify(url);if(!c)return 0;const id=++seq;RUN.set(id,Object.assign(c,{t:Date.now()}));burst++;sched();return id}
function end(id,ok){if(!id)return;const r=RUN.get(id);if(!r)return;RUN.delete(id);done++;if(!ok)bad++;
  const d=new Date();LOG.push(String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')+' '+(ok?'':'✗ ')+r.k+(r.n>1?' ('+r.n+' P.)':'')+' – '+((Date.now()-r.t)/1000).toFixed(1)+' s');
  if(LOG.length>60)LOG.shift();sched()}
async function track(url,fn){const id=start(url);try{const r=await fn();end(id,!(r&&r.ok===false));return r}catch(e){end(id,false);throw e}}
/* fetch() der Seite: Zwischenserver (/api/get?url=…), direkte Abrufe, eigene Daten-Dateien, Firecrawl-API */
const F0=typeof window!=='undefined'&&window.fetch;
if(F0&&!F0._net){const wrapped=function(input,init){let url=typeof input==='string'?input:(input&&input.url)||'';
    if(/api\.firecrawl\.dev/.test(url)&&init&&typeof init.body==='string'){try{url=JSON.parse(init.body).url||url}catch(e){}}
    return track(url,()=>F0.call(this===undefined||this===wrapped?window:this,input,init))};
  wrapped._net=1;window.fetch=wrapped}
/* Connector im Claude-Artefakt */
function mcp(m){if(!m||m._net||typeof m.callTool!=='function')return m;const ct=m.callTool.bind(m);
  m.callTool=(srv,tool,a)=>{const url=a&&(a.url||(a.urls&&a.urls[0]));return url?track(url,()=>ct(srv,tool,a)):ct(srv,tool,a)};m._net=1;return m}
window.BWNET={flight,hint,classify,mcp,running:()=>RUN.size,log:()=>LOG.slice()};
})();
