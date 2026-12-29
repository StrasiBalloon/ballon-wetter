/* Ladeanzeige: zeigt oben im Kopf, was gerade geladen wird (Modelle, Windfelder, Nebel, Stationen, Lufträume …).
   Zählt jeden echten Netzabruf: fetch() der Seite und Connector-Aufrufe im Claude-Artefakt. Gespeicherte Daten erscheinen nicht. */
(function(){
'use strict';
const MN={icon_d2:'ICON-D2',icon_eu:'ICON-EU',icon_global:'ICON',icon_seamless:'ICON',ecmwf_ifs025:'ECMWF',ecmwf_aifs025:'ECMWF-AIFS',
  gfs_seamless:'GFS',meteoswiss_icon_ch1:'ICON-CH1',meteoswiss_icon_ch2:'ICON-CH2',meteofrance_seamless:'Météo-France',ukmo_seamless:'UKMO'};
const FILES={'airspace.json':'Lufträume Alpen','airspace_eu.json':'Lufträume Europa','dabs.json':'DABS heute','dabs_next.json':'DABS morgen',
  'grenzen.json':'Landesgrenzen','land.json':'Küstenlinien','gbr2026.json':'Gordon-Bennett-Spuren','nofly.json':'Red PZ','i18n.json':'Sprache','dem.json':'Geländemodell Schweiz',
  'dem_eu.json':'Geländemodell Europa','basemap.json':'Kartengrundlage','basemap_eu.json':'Kartengrundlage Europa','osm_ch.json':'Karte Schweiz'};
/* Schlüssel nie in Anzeige oder Protokoll: apikey= (Open-Meteo, meteoblue) und key= (MapTiler-Kacheln) fallen weg */
const norm=s=>String(s||'').replace('://customer-api.','://api.').replace(/([?&])apikey=[^&]*&?/,'$1').replace(/([?&])key=[^&#]*&?/g,'$1').replace(/[?&]$/,'');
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
  else if(path==='/api/webcams')k='Webcams (Windy)';
  else if(path==='/api/frei')k='Freischaltungen';
  else if(path==='/api/use')return null;
  else if(path==='/api/me'||path==='/api/maptiler'||/^\/api\/auth\//.test(path))return null;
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
window.BWBLOGO=BLOGO;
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
/* Gasballon: kugelförmige Hülle mit Netz, Lastring, langen Korbleinen, Füllansatz und Korb mit Ballastsäcken – viewBox 0 0 18 32.
   Der Blaser-Gasballon trägt den Schriftzug; die Mitbewerber haben einfache Farben. Ankerpunkt wie beim Heissluftballon unten am Korb. */
/* Gasballon wie im Original: Kugel, Netz-Abschluss mit Bögen, Bodenschale, Füllansatz, lange Lastleinen, kleiner Korb (viewBox 0 0 18 25.5) */
let GZ=0;
const gasBody=(o)=>{const id='gz'+(++GZ),cx=9,cy=8,R=7.6;let sc='M2.300 11.200';for(let k=0;k<12;k++)sc+=' q.56 .95 1.12 0';
  const low=o.low||'#dde3ea',lines=[[1.700,9.800],[2.600,12.200],[4.200,14],[6.300,15.200],[11.700,15.200],[13.800,14],[15.400,12.200],[16.300,9.800]];
  return'<defs><radialGradient id="'+id+'g" cx=".36" cy=".3" r=".78"><stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#0b1f3a" stop-opacity=".32"/></radialGradient><clipPath id="'+id+'c"><circle cx="'+cx+'" cy="'+cy+'" r="'+R+'"/></clipPath></defs>'+
  lines.map(q=>'<path d="M'+q[0]+' '+q[1]+' L'+(q[0]<9?8.300:9.700)+' 22.200" stroke="#7b8794" stroke-width=".12" opacity=".75"/>').join('')+
  '<circle cx="'+cx+'" cy="'+cy+'" r="'+R+'" fill="'+(o.fill||'#f6f8fa')+'"/>'+
  '<g clip-path="url(#'+id+'c)">'+(o.stripes?[0,1,2,3,4,5].map(n=>'<path d="M'+(1+n*3)+' 0 q'+(n<3?-1.200:1.200)+' 8 0 16 h1.500 q'+(n<3?-1.200:1.200)+' -8 0 -16z" fill="'+o.stripes+'"/>').join(''):'')+
  '<path d="'+sc+' L16.800 18 L1.200 18Z" fill="'+low+'"/>'+[3.300,5.200,7.100,9,10.900,12.800,14.700].map(x=>'<path d="M'+x+' 12.200 Q'+(x+(x-9)*.12)+' 14 '+(9+(x-9)*.55)+' 15.400" stroke="#9aa5b1" stroke-width=".12" fill="none"/>').join('')+(o.art||'')+'</g>'+
  '<path d="'+sc+'" stroke="#aeb8c4" stroke-width=".22" fill="none"/>'+
  '<circle cx="'+cx+'" cy="'+cy+'" r="'+R+'" fill="url(#'+id+'g)"/>'+(o.top||'')+
  '<ellipse cx="9" cy="14.600" rx="3.700" ry="1" fill="#cbbd98" stroke="#a39572" stroke-width=".2"/>'+
  '<rect x="8.550" y="15.300" width=".9" height="2.900" fill="#e6e9ee" stroke="#b7c0ca" stroke-width=".12"/>'+
  '<rect x="7.700" y="22.100" width="2.600" height="2.300" rx=".3" fill="#8a5a2b" stroke="#5c3a17" stroke-width=".3"/><path d="M7.700 22.900 h2.600" stroke="#5c3a17" stroke-width=".15"/>'+(o.bask||'')};
const GASB=(cls,c)=>'<svg class="'+cls+' gas" viewBox="0 0 18 25.500" aria-hidden="true">'+gasBody(Math.random()<.5?{stripes:c[0],low:'#e3e8ee'}:{low:c[0],art:'<path d="M1 11.200 q2 -2.200 4 -.8 t4 -1.200 t4 .9 t4 -1" stroke="'+c[0]+'" stroke-width=".9" fill="none" opacity=".75"/>'})+'</svg>';
const GASBLASER=()=>{const L=BLOGO;return'<svg class="rwb rwm gas" viewBox="0 0 18 25.500" aria-hidden="true">'+gasBody({low:'#dfe4ea',
  top:'<path transform="translate(2.750 5.300) scale(.1165)" fill="#2458b8" fill-rule="evenodd" d="'+L+'"/>',
  bask:'<rect x="8" y="22.600" width=".9" height=".65" fill="#e0262b"/><path d="M8.450 22.680v.5M8.200 22.930h.5" stroke="#fff" stroke-width=".15"/>'})+'</svg>'};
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
/* Zehn Landschaften, bei jedem Laden eine andere. Kasten 0–100 × 0–40, wird in die Breite gezogen – darum sind Bäume und Gipfel im Kasten schmal gezeichnet.
   sky = Himmel, l = Schichten von hinten nach vorn [Pfad, Farbe, Deckkraft], x = Zutaten, ink = Farbe der Fahrspur, mk = Farbe der Zielkreuze */
const H1='M0 30 C10 24 18 27 27 25 S44 20 55 26 S74 22 84 25 S96 27 100 24 V40 H0z',H2='M0 34 C12 29 22 33 34 31 S56 28 68 33 S88 30 100 32 V40 H0z',H3='M0 37 C20 34 40 38 60 36 S90 35 100 37 V40 H0z';
const firs=(n,y0,y1,h,c,o)=>{let s='';for(let i=0;i<n;i++){const x=(i+.5)*100/n+Math.sin(i*7.3)*1.6,y=y0+(y1-y0)*(.5+.5*Math.sin(i*2.1)),hh=h*(.75+.25*Math.cos(i*3.7));s+='M'+(x-.55).toFixed(2)+' '+y.toFixed(1)+'L'+x.toFixed(2)+' '+(y-hh).toFixed(1)+'L'+(x+.55).toFixed(2)+' '+y.toFixed(1)+'z'}return'<path d="'+s+'" fill="'+c+'" opacity="'+(o||1)+'"/>'};
const dots=(n,y0,y1,r,c,o)=>{let s='';for(let i=0;i<n;i++){const x=(i*37.7+11)%100,y=y0+((i*13.3)%10)/10*(y1-y0);s+='<ellipse cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" rx="'+(r*.3).toFixed(2)+'" ry="'+r+'" fill="'+c+'" opacity="'+(o||1)+'"/>'}return s};
const BG=[
  {n:'Sommer',sky:'linear-gradient(180deg,#2f6fb8 0,#6fa9dc 45%,#f6d9b0 78%,#f9c98f 100%)',l:[[H1,'#7fa7a0',.7],[H2,'#4f8a4a',1],[H3,'#3c7438',1]]},
  {n:'Frühling',sky:'linear-gradient(180deg,#4f9fe0 0,#a8d6f5 60%,#e9f6ff 100%)',l:[[H1,'#a9d3a0',.8],[H2,'#7cc46a',1],[H3,'#5fae4f',1]],x:dots(26,30.500,38,.55,'#fff',.95)+dots(18,31,38.500,.5,'#ffb7d5',.95)+dots(12,33,39,.5,'#ffe45c',.95)},
  {n:'Herbst',sky:'linear-gradient(180deg,#5b86b8 0,#b8c4cf 50%,#f3d3a2 82%,#f0b673 100%)',l:[[H1,'#b98a5a',.75],[H2,'#c9772b',1],[H3,'#9a4f1f',1]],x:dots(22,29.500,35,.9,'#e2a11e',.95)+dots(18,30.500,37,.9,'#c8431b',.95)+dots(12,32,38,.8,'#f2c84b',.9)},
  {n:'Winter',sky:'linear-gradient(180deg,#6f93bd 0,#b9cfe3 50%,#eef4fa 100%)',l:[[H1,'#d7e3ef',.95],[H2,'#eef3f8',1],[H3,'#ffffff',1]],x:firs(16,31,36,4.500,'#2f5a45',.9)+dots(30,4,26,.28,'#fff',.9),ink:'#17479e',mk:'#e0262b'},
  {n:'Berge',sky:'linear-gradient(180deg,#2e6db5 0,#7fb4e2 55%,#dcecf8 100%)',l:[['M0 31 L6 22 L10 26 L17 13 L22 21 L27 17 L33 26 L40 15 L46 24 L53 10 L59 22 L64 18 L71 27 L78 14 L84 23 L90 19 L96 26 L100 22 V40 H0z','#7d8aa0',1],['M15.300 16.300 L17 13 L18.900 16.300 L17.600 15.500 L17 16.600 L16.300 15.400z M51.200 13.800 L53 10 L55 13.800 L53.700 12.900 L53 14.200 L52.200 12.800z M38.300 18.200 L40 15 L41.700 18 L40.600 17.400 L40 18.500 L39.300 17.300z M76.300 17.300 L78 14 L79.800 17.300 L78.600 16.600 L78 17.700 L77.300 16.500z','#f4f8fc',1],[H2,'#5c8f55',1],[H3,'#3f7a3d',1]],x:firs(14,33,37,3.200,'#2d5f3a',.9)},
  {n:'Wald',sky:'linear-gradient(180deg,#3b7cc4 0,#8fc0e8 55%,#e4f1e0 100%)',l:[[H1,'#4f7f62',.85],[H2,'#2f6a43',1],[H3,'#24552f',1]],x:firs(34,27,31,5,'#2b6040',.95)+firs(28,32,36,5.500,'#1f4a2c',1)},
  {n:'Wüste',sky:'linear-gradient(180deg,#e9a65a 0,#f6cf8e 50%,#fdebc4 100%)',l:[['M0 29 C14 22 24 30 38 26 S62 20 74 27 S92 24 100 27 V40 H0z','#e3b271',.9],['M0 33 C16 27 30 35 46 31 S70 27 84 33 S96 31 100 32 V40 H0z','#d99a52',1],[H3,'#c98340',1]],x:'<path d="M20 34v-5M19.300 32.500v-1.800M20.700 31.800v-1.500M19.300 32.500h.7M20.700 31.800h-.7M63 36v-4.500M62.400 34.500v-1.500M62.400 34.500h.6" stroke="#4f7a45" stroke-width=".5" fill="none" stroke-linecap="round"/>',ink:'#7a3b12',mk:'#fff'},
  {n:'See',sky:'linear-gradient(180deg,#3577c2 0,#86bce8 55%,#e6f3fb 100%)',l:[[H1,'#86a9a6',.75],['M0 32 C20 30 40 31 60 30.500 S90 31 100 30.500 V40 H0z','#3f86c9',1],['M0 33.500h100M8 35h30M52 34.600h36M20 36.400h44',null,0],['M0 37 C12 35 20 38 30 37.500 L30 40 H0z M70 38 C80 35.500 92 36 100 35 V40 H70z','#3c7438',1]],x:'<path d="M6 33.800h22M40 34.900h30M70 33.600h24M18 36.200h36" stroke="#cfe6f7" stroke-width=".35" opacity=".7"/>'},
  {n:'Felder',sky:'linear-gradient(180deg,#3f84cc 0,#9ccaee 55%,#f1f7e6 100%)',l:[[H1,'#8fb08a',.8],[H2,'#6aa24f',1],['M0 35 L18 33.500 L30 36 L12 38z','#f2d43c',1],['M34 32.500 L52 31.500 L60 34.500 L40 35.500z','#f2d43c',.95],['M64 34 L84 32.500 L92 35.500 L70 37z','#c9b05a',1],[H3,'#4f8f3f',1]],x:'<path d="M0 36.500l100-3M10 40l30-9M50 40l28-9" stroke="#3c7438" stroke-width=".3" opacity=".6"/>'},
  {n:'Nacht',sky:'linear-gradient(180deg,#0b1736 0,#1c2f5f 50%,#3c4f86 85%,#6b6fa0 100%)',l:[[H1,'#24345c',.9],[H2,'#18294a',1],[H3,'#101d38',1]],x:dots(34,2,24,.26,'#fff',.9)+'<circle cx="262" cy="8" r="3" fill="#fdf6d8" transform="scale(.3 1)"/><circle cx="266" cy="7" r="2.600" fill="#16254d" transform="scale(.3 1)"/>',cloud:.25}];
/* Besondere Balken nur an den Hauptfeiertagen selbst (und auch dann nur bei gut der Hälfte der Ladevorgänge):
   Weihnachten 24.–26.12., Silvester/Neujahr 31.12.–1.1., Ostern Karfreitag bis Ostermontag, Bundesfeier 1. August.
   Am 8. Februar jedes Mal eine stille Fahrt in Gedenken an Peter Blaser – ohne Wettkampfaufgabe, ohne Marker. h = Zutaten, die nicht in die Breite gezogen werden. */
const eggs=dots(7,33.500,38.500,1.250,'#ff6fa5',1)+dots(6,34,38,1.200,'#5fb6ff',1).replace(/cx="(\d+\.?\d*)"/g,(m,x)=>'cx="'+((+x+17)%100).toFixed(1)+'"')+dots(6,33.800,38.800,1.200,'#ffd23f',1).replace(/cx="(\d+\.?\d*)"/g,(m,x)=>'cx="'+((+x+46)%100).toFixed(1)+'"')+dots(5,34,38.500,1.150,'#a77bff',1).replace(/cx="(\d+\.?\d*)"/g,(m,x)=>'cx="'+((+x+71)%100).toFixed(1)+'"');
const fw=()=>{let h='';const C=['#ffd23f','#ff5a6e','#7ad7ff','#9dff8a','#ffffff','#ff9d3c'];for(let k=0;k<5;k++)h+='<i class="bffw" style="left:'+(8+k*19+rnd(-5,5)).toFixed(0)+'%;top:'+rnd(1,16).toFixed(0)+'px;width:'+rnd(15,24).toFixed(0)+'px;--c:'+C[Math.floor(Math.random()*C.length)]+';animation-delay:'+rnd(0,1.6).toFixed(2)+'s"></i>';return h};
const HOL={
  xmas:[{n:'Weihnachten',night:1,sky:'linear-gradient(180deg,#0c1838 0,#213769 55%,#56659f 100%)',l:[[H1,'#aebfd8',.95],[H2,'#dbe5f1',1],[H3,'#ffffff',1]],x:firs(18,31,36,5.200,'#1d4733',1)+dots(16,27.500,34.500,.42,'#ffd23f',1)+dots(14,28,35,.42,'#ff4d4d',1).replace(/cx="(\d+\.?\d*)"/g,(m,x)=>'cx="'+((+x+9)%100).toFixed(1)+'"')+dots(40,2,30,.26,'#fff',.9),h:()=>'<i class="bfstar" style="left:'+rnd(15,85).toFixed(0)+'%"></i>',ink:'#ffe9a8',mk:'#e0262b',mkr:'gift',cloud:.18}],
  newyear:[{n:'Silvester',night:1,sky:'linear-gradient(180deg,#070d24 0,#14224c 60%,#2b3a70 100%)',l:[[H1,'#1d2c52',.95],[H2,'#142243',1],[H3,'#0c1730',1]],x:dots(30,2,22,.24,'#fff',.8),h:fw,cloud:.12}],
  easter:[{n:'Ostern',sky:'linear-gradient(180deg,#56a6e6 0,#b3dcf7 60%,#f0f9ff 100%)',l:[[H1,'#aad6a0',.8],[H2,'#7fc96c',1],[H3,'#62b052',1]],x:dots(20,30.500,37,.5,'#fff',.95)+eggs,mkr:'egg'}],
  peter:[{n:'In Gedenken an Peter Blaser',quiet:1,sky:'linear-gradient(180deg,#3a69a8 0,#8fb3dc 42%,#f3dcc0 78%,#f8e6cc 100%)',
    l:[['M0 27 L5 22 L9 24 L14 15 L17 18 L21 11 L25 17 L29 13 L33 19 L38 16 L43 21 L48 17 L53 22 L58 18 L63 9 L67 14 L70 12 L74 18 L79 15 L84 20 L89 16 L94 21 L100 18 V40 H0z','#9aa6bf',.9],
       ['M12.600 17.400 L14 15 L15.300 17 L14.500 16.600 L14 17.300 L13.400 16.500z M19.700 13.300 L21 11 L22.500 13.400 L21.700 12.900 L21 13.800 L20.400 12.800z M27.800 14.900 L29 13 L30.300 15 L29.500 14.600 L29 15.300 L28.400 14.500z M61.400 12 L63 9 L64.700 12.100 L63.800 11.500 L63 12.600 L62.300 11.400z M68.700 13.900 L70 12 L71.300 13.900 L70.600 13.500 L70 14.200 L69.400 13.400z M77.700 16.800 L79 15 L80.300 16.900 L79.500 16.400 L79 17.100 L78.400 16.300z','#f6f9fc',1],
       ['M0 30 C8 26 15 28 22 27 S36 24 46 27.500 S62 25 72 27 S90 25.500 100 27 V40 H0z','#7fa46c',1],
       ['M0 34 C12 31 22 33.500 34 32.500 S56 30.500 68 33 S88 31.500 100 32.500 V40 H0z','#5f9150',1],[H3,'#4b7d41',1]],
    x:firs(10,30,33,3.400,'#2f5a3a',.9)+dots(14,34.500,38.500,.35,'#ffffff',.85),
    h:()=>'<span class="bfmem">In Gedenken an Peter Blaser</span><i class="bfsun soft" style="left:'+rnd(74,88).toFixed(0)+'%;top:16px"></i>'+
      /* Emmentaler Bauernhaus mit grossem Walmdach und Schweizer Fahne, weiter hinten eine Kirche */
      (window.BWOBJ?window.BWOBJ.blaser(rnd(30,40).toFixed(0),6):'')+'<svg class="bfobj" style="left:'+rnd(10,16).toFixed(0)+'%;bottom:7px;width:30px;height:17px" viewBox="0 0 30 17" aria-hidden="true"><path d="M3 9.500 L15 2.500 L27 9.500 L25.500 10.200 L4.500 10.200z" fill="#7a4a2a"/><path d="M9 6.200 L15 2.500 L21 6.200z" fill="#8f5a33"/><rect x="6" y="10.200" width="18" height="5.800" fill="#e9dcc3"/><rect x="6" y="10.200" width="18" height="1.400" fill="#b98a5a"/>'+
        '<g fill="#5b7fa8"><rect x="8" y="12.300" width="1.800" height="1.600"/><rect x="11.200" y="12.300" width="1.800" height="1.600"/><rect x="17" y="12.300" width="1.800" height="1.600"/><rect x="20.200" y="12.300" width="1.800" height="1.600"/></g><rect x="14" y="12.600" width="2" height="3.400" fill="#7a4a2a"/>'+
        '<path d="M28 16V5.500" stroke="#5a5a5a" stroke-width=".5"/><rect x="28" y="5.500" width="3" height="3" fill="#e0262b"/><path d="M29.500 6.200v1.600M28.700 7h1.600" stroke="#fff" stroke-width=".55"/></svg>'+
      '<svg class="bfobj" style="left:'+rnd(64,72).toFixed(0)+'%;bottom:10px;width:12px;height:17px" viewBox="0 0 12 17" aria-hidden="true"><path d="M6 0.500 L7.300 5 L4.700 5z" fill="#5a6b7d"/><rect x="4.700" y="5" width="2.600" height="7" fill="#f2ede3"/><rect x="5.500" y="6.300" width="1" height="1.300" fill="#5b7fa8"/><path d="M2 12 L6 9.500 L11 12z" fill="#8a5233"/><rect x="2.500" y="12" width="8" height="4.500" fill="#f2ede3"/><rect x="4" y="13.300" width="1" height="1.600" fill="#5b7fa8"/><rect x="7.500" y="13.300" width="1" height="1.600" fill="#5b7fa8"/></svg>',ink:'#fff3dc',cloud:.5}],
  aug1:[{n:'1. August',night:1,sky:'linear-gradient(180deg,#141e45 0,#3a3f7a 45%,#b0607a 80%,#f09a5c 100%)',l:[['M0 31 L6 22 L10 26 L17 13 L22 21 L27 17 L33 26 L40 15 L46 24 L53 10 L59 22 L64 18 L71 27 L78 14 L84 23 L90 19 L96 26 L100 22 V40 H0z','#2c3157',1],[H2,'#1f3a35',1],[H3,'#162b27',1]],x:'<g fill="#ffb02e"><ellipse cx="17" cy="12.600" rx=".35" ry="1.100"/><ellipse cx="53" cy="9.600" rx=".35" ry="1.200"/><ellipse cx="78" cy="13.600" rx=".35" ry="1.100"/><ellipse cx="40" cy="14.600" rx=".3" ry="1"/></g><g fill="#ffe27a"><ellipse cx="17" cy="12.900" rx=".16" ry=".55"/><ellipse cx="53" cy="9.900" rx=".16" ry=".6"/><ellipse cx="78" cy="13.900" rx=".16" ry=".55"/></g>',h:()=>'<i class="bfch" style="left:'+rnd(10,40).toFixed(0)+'%"></i><i class="bfch" style="left:'+rnd(55,90).toFixed(0)+'%"></i>'+fw().split('</i>').slice(0,2).join('</i>')+'</i>',cloud:.15}]};
function easterDay(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mo=Math.floor((h+l-7*m+114)/31),da=((h+l-7*m+114)%31)+1;return new Date(y,mo-1,da)}
function holiday(d){d=d||new Date();const m=d.getMonth()+1,t=d.getDate();if(m===2&&t===8)return'peter';if(m===12&&t>=24&&t<=26)return'xmas';if((m===12&&t===31)||(m===1&&t===1))return'newyear';if(m===8&&t===1)return'aug1';
  const E=easterDay(d.getFullYear()),dd=Math.round((new Date(d.getFullYear(),d.getMonth(),t)-E)/864e5);return dd>=-2&&dd<=1?'easter':null}
let lastBg=-1;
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
/* Wetter im Balken: sechs Schönwetter-Lagen – nie Regen, Gewitter oder Nebel */
const WXS=[['wolkenlos',{}],['heiter',{cu:2}],['Schönwetterwolken',{cu:5}],['Schleierwolken',{ci:1,cu:1}],['Morgendunst',{mist:1,cu:1}],['sonnig',{sun:1,cu:2}]];let lastWx=-1;
function newScene(e,fb,fw){const GAS=!!AN.gas;const hd=typeof fb==='string'?fb:(fb==null?holiday():null),hk=hd&&(hd==='peter'||typeof fb==='string'||Math.random()<.6)?hd:null;
  let k;do{k=Math.floor(Math.random()*TASKS.length)}while(k===lastTask);lastTask=k;const T=hk==='peter'?['','Stille Fahrt',{x:[],drop:[],low:1}]:GAS?['GBR','Gasballon – Langstreckenfahrt: so weit wie möglich',{x:[],drop:[]}]:TASKS[k],o=T[2],col=COLS[Math.floor(Math.random()*COLS.length)],flip=Math.random()<.5;
  let dr=(o.drop||o.x).slice();if(o.one&&dr.length)dr=[dr[Math.floor(Math.random()*dr.length)]];K=mkPath(o,dr);
  SC={task:T,drops:dr.map(t=>({t,off:Math.random()<.55?rnd(-1,1):(Math.random()<.5?-1:1)*rnd(2,6.5),on:false})),hare:o.hare?rnd(.16,.24):0,curve:K};
  const POOL=BG.concat(window.BWSCN||[]);let bi;do{bi=Math.floor(Math.random()*POOL.length)}while(bi===lastBg&&POOL.length>1);if(typeof fb==='number')bi=fb;lastBg=bi;let wi;do{wi=Math.floor(Math.random()*WXS.length)}while(wi===lastWx);if(fw!=null)wi=fw;lastWx=wi;const HV=hk&&HOL[hk],G=HV?HV[Math.floor(Math.random()*HV.length)]:POOL[bi],WX=G.quiet?{}:WXS[wi][1],night=G.night||G.n==='Nacht';SC.wx=WXS[wi][0];const ink=G.ink||'#fff';SC.bg=G;SC.ink=ink;
  const co=G.cloud||1;let sky='';
  if((WX.sun||G.n==='Wüste')&&!night){const x=rnd(12,88);sky+='<i class="bfsun" style="left:'+x.toFixed(0)+'%;top:'+rnd(4,14).toFixed(0)+'px"></i>'}
  if(WX.ci)sky+='<svg class="bfs" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true" style="opacity:'+(.75*co)+'"><path d="M4 7c10-3 20 2 32-1M30 11c12-3 22 1 34-2M58 5c10-2 18 2 30 0M70 12c8-2 16 1 26-1" fill="none" stroke="#fff" stroke-width="1.100" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>';
  for(let k=0;k<(WX.cu||0);k++){const w=rnd(18,34),x=(k+rnd(.15,.85))*100/(WX.cu),t=rnd(2,15);sky+='<svg class="bfc" viewBox="0 0 30 14" aria-hidden="true" style="left:'+x.toFixed(0)+'%;top:'+t.toFixed(0)+'px;width:'+w.toFixed(0)+'px;height:'+(w*.47).toFixed(0)+'px;margin-left:-'+(w/2).toFixed(0)+'px;opacity:'+(rnd(.7,.9)*co).toFixed(2)+'"><ellipse cx="15" cy="9.500" rx="13" ry="4.500"/><ellipse cx="12.500" cy="6" rx="7" ry="5"/><ellipse cx="19.500" cy="7.500" rx="5" ry="3.800"/></svg>'}
  const mist=WX.mist&&!night?'<i class="bfmist"></i>':'';
  let h=sky+'<svg class="bfs" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"'+(flip?' style="transform:scaleX(-1)"':'')+'>'+G.l.filter(q=>q[1]).map(q=>'<path d="'+q[0]+'" fill="'+q[1]+'" opacity="'+q[2]+'"/>').join('')+(G.x||'')+'</svg>'+mist+
    '<svg class="bfs" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="'+bfL(0,1)+'" fill="none" stroke="'+ink+'" stroke-opacity=".7" stroke-width="1.300" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/><path class="bfd" d="" fill="none" stroke="'+ink+'" stroke-width="1.700" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>'+(G.h?G.h():'');
  for(const a of o.area||[]){const x0=bfP(a[0])[0],x1=bfP(a[1])[0];h+='<i class="bfa" style="left:'+x0.toFixed(1)+'%;width:'+(x1-x0).toFixed(1)+'%"></i>'}
  for(const t of o.x)h+='<svg class="bfx" style="left:'+bfP(t)[0].toFixed(1)+'%" viewBox="0 0 15 8" aria-hidden="true"><path d="M1 1l13 6M14 1L1 7" stroke="'+(G.mk||'#fff')+'" stroke-width="2.200" stroke-linecap="round"/></svg>';
  if(o.ring!=null){const q=bfP(o.ring);h+='<i class="bfr" style="left:'+q[0].toFixed(1)+'%;top:'+(q[1]/40*100).toFixed(1)+'%"></i>'}
  if(SC.hare){const hc=COLS[(COLS.indexOf(col)+2)%COLS.length];h+=GAS?GASB('rwb rwh',[hc[0],hc[1]]):balloon('rwb rwh',hc[0],hc[1],hc[2])}
  /* Wettkampf: weitere Ballone fliegen dieselbe Aufgabe – etwas früher oder später, höher oder tiefer – und werfen ihre eigenen Marker */
  SC.riv=[];if(!G.quiet&&(G.comp||Math.random()<.2)){const n=G.comp?6+Math.floor(Math.random()*4):3+Math.floor(Math.random()*3),RC=COLS.concat([['#ff5fa2','#ffffff','#2a2a2a'],['#00a3a3','#ffffff','#f2b01e'],['#2a2a2a','#ffd23f','#e23b2e'],['#8a2be2','#7fff7f','#ffffff']]);
    for(let i=0;i<n;i++){const c=RC[Math.floor(Math.random()*RC.length)];SC.riv.push({dt:rnd(-.17,.11),dy:rnd(-7,3),c:c[0],drops:SC.drops.map(m=>({t:m.t,off:Math.random()<.4?rnd(-1.5,1.5):(Math.random()<.5?-1:1)*rnd(2,8),on:false}))});h+=GAS?GASB('rwb rwr',[c[0],c[1]]):balloon('rwb rwr',c[0],c[1],c[2])}}
  e.style.background=G.sky;e.innerHTML=h+(GAS?GASBLASER():BLASER)}
/* Platz des Balkens: fest im Seitenkopf an Stelle der Statuszeile. Die Statuszeile wird ausgeblendet, ihr Text steht im Tooltip des Balkens.
   Nach dem Laden bleibt der Balken stehen (Ballon gelandet); jede neue Rechnung startet eine neue Fahrt. */
function statTxt(){try{const st=document.querySelector('#stat');return st?st.textContent.trim():''}catch(x){return''}}
/* Warnungen (Quelle nicht erreichbar, Limit, Fehler) bleiben als Zeile sichtbar – nur der normale Stand verschwindet im Tooltip */
const WARN=/nicht erreichbar|not reachable|Fehler|error|Limit|überlastet|offline|veraltet|stale/i;
function place(){try{const st=document.querySelector('#stat');if(!st)return;const d=WARN.test(st.textContent||'')?'':'none';if(st.style.display!==d)st.style.display=d}catch(x){}}
function unplace(){}
/* Flüssige Bewegung: die Anzeige läuft in einer eigenen Bildschleife. Der gemeldete Stand ist nur das Ziel – der Ballon gleitet dorthin,
   kriecht dazwischen langsam weiter und stockt nie; am Ende fährt er in knapp einer Sekunde zum Schluss und der Balken blendet aus. */
/* ---------- Bewegung: läuft im Grafik-Thread des Browsers (Web Animations, nur transform) ----------
   So bleibt der Ballon auch dann flüssig, wenn die App im Hintergrund schwer rechnet. Ohne genaue Kenntnis des Fortschritts
   fährt er gleichmässig abbremsend gegen 97 %; ist alles geladen, fährt er in knapp einer Sekunde ins Ziel. Marker fallen per Zeitplan. */
const AN={t0:0,ts:0,mode:'',anims:[],tm:[],done:false,restart:false};
const TAU=24,LOADMS=70000,ENDMS=1500,SS=f=>f*f*(3-2*f),SSI=v=>{let a=0,b=1;for(let i=0;i<30;i++){const m=(a+b)/2;if(SS(m)<v)a=m;else b=m}return(a+b)/2};
function curT(){if(!AN.ts)return AN.t0;const el=(performance.now()-AN.ts)/1000;if(AN.mode==='end')return Math.min(1,AN.t0+(1-AN.t0)*SS(Math.min(1,el*1000/ENDMS)));return AN.t0+(0.97-AN.t0)*(1-Math.exp(-el/TAU))}
function stopAnims(){for(const a of AN.anims)try{a.cancel()}catch(x){}AN.anims=[];for(const t of AN.tm)clearTimeout(t);AN.tm=[]}
function dropAt(e,m,y0,cls,col){if(m.on)return;m.on=true;const g=bfP(m.t),k=document.createElement('i');k.className='bfm'+(cls||'')+(Math.abs(m.off)<=(cls?1.5:1)?' hit':'')+(!cls&&SC.bg.mkr?' '+SC.bg.mkr:'');
  if(!cls&&SC.bg.mkr==='egg')k.style.setProperty('--egg',['#ff6fa5','#5fb6ff','#ffd23f','#a77bff','#7dd87a'][Math.floor(Math.random()*5)]);if(col)k.style.background=col;
  k.style.left=Math.max(2,Math.min(98,g[0]+m.off)).toFixed(1)+'%';k.style.setProperty('--fall',Math.max(4,(36-(y0==null?g[1]:y0))/40*58).toFixed(0)+'px');k.style.setProperty('--dx',(-m.off*2).toFixed(0)+'px');e.appendChild(k)}
/* Bewegung von t0 bis t1: mode 'load' (abbremsend, lang) oder 'end' (zügig ins Ziel) */
function animate(e,mode){if(!SC)return;stopAnims();/* A-23: «Bewegung reduzieren» – Szene steht still, Fortschritt zeigt der Text */if(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;const t0=AN.t0=curT();AN.mode=mode;AN.ts=performance.now();const W=e.clientWidth||360,H=e.clientHeight||58,N=mode==='end'?40:90,D=mode==='end'?ENDMS:LOADMS;K=SC.curve;
  const tAt=f=>mode==='end'?t0+(1-t0)*SS(f):t0+(0.97-t0)*(1-Math.exp(-f*D/1000/TAU));
  const msAt=t=>{if(mode==='end'){if(t>=1)return D;return SSI((t-t0)/(1-t0))*D}const r=(t-t0)/(0.97-t0);return r>=1?Infinity:-TAU*Math.log(1-r)*1000};
  const P=(t,dy)=>{const q=bfP(t);let y=q[1];if(dy)y=Math.max(YT-3,Math.min(YG,y+(t>0&&t<1?dy*Math.min(1,t*8,(1-t)*8):0)));return[q[0]/100*W,y/40*H,y]};
  const go=(el,fn)=>{if(!el||!el.animate)return;const kf=[];for(let i=0;i<=N;i++){const f=i/N,p=fn(tAt(f));kf.push({transform:'translate('+p[0].toFixed(1)+'px,'+p[1].toFixed(1)+'px)',offset:f})}
    AN.anims.push(el.animate(kf,{duration:D,easing:'linear',fill:'forwards'}))};
  const wm=e.querySelector('.bfw.m');go(wm,t=>P(t));
  const wh=e.querySelector('.bfw.h');if(wh)go(wh,t=>P(Math.min(1,t+SC.hare)));
  const wr=e.querySelectorAll('.bfw.r');(SC.riv||[]).forEach((r,i)=>go(wr[i],t=>P(Math.max(0,Math.min(1,t+r.dt)),r.dy)));
  /* Fahrspur: ein Fenster gibt die durchgezogene Linie bis zum Ballon frei (zwei gegenläufige Verschiebungen) */
  const tw=e.querySelector('.bftw'),ti=e.querySelector('.bfti');if(tw&&ti&&tw.animate){const ko=[],ki=[];for(let i=0;i<=N;i++){const f=i/N,x=P(tAt(f))[0];ko.push({transform:'translateX('+(x-W).toFixed(1)+'px)',offset:f});ki.push({transform:'translateX('+(W-x).toFixed(1)+'px)',offset:f})}
    AN.anims.push(tw.animate(ko,{duration:D,easing:'linear',fill:'forwards'}),ti.animate(ki,{duration:D,easing:'linear',fill:'forwards'}))}
  /* Marker: zur Zeit, in der der Ballon am Ziel vorbeikommt */
  const plan=(m,tm,fire)=>{if(m.on)return;if(tm<=t0){fire();return}const ms=msAt(tm);if(isFinite(ms))AN.tm.push(setTimeout(fire,Math.max(0,ms)))};
  for(const m of SC.drops)plan(m,m.t,()=>dropAt(e,m));
  (SC.riv||[]).forEach(r=>{for(const m of r.drops)plan(m,Math.max(0,m.t-r.dt),()=>dropAt(e,m,P(m.t,r.dy)[2],' riv',r.c))});
  if(mode==='end')AN.tm.push(setTimeout(()=>{AN.done=true;e.setAttribute('aria-valuenow','100')},D))}
/* nach dem Aufbau einer Szene: Ballone in Hüllen für die Bewegung, durchgezogene Fahrspur ins Freigabe-Fenster */
function rig(e){for(const b of e.querySelectorAll('.rwb')){const w=document.createElement('span');w.className='bfw '+(b.classList.contains('rwm')?'m':b.classList.contains('rwh')?'h':'r');b.parentNode.insertBefore(w,b);w.appendChild(b)}
  const d=e.querySelector('.bfd');if(d){d.setAttribute('d',bfL(0,1));const sv=document.createElementNS('http://www.w3.org/2000/svg','svg');sv.setAttribute('class','bfs');sv.setAttribute('viewBox','0 0 100 40');sv.setAttribute('preserveAspectRatio','none');sv.appendChild(d);
    const tw=document.createElement('div'),ti=document.createElement('div');tw.className='bftw';ti.className='bfti';ti.appendChild(sv);tw.appendChild(ti);const first=e.querySelector('.bfobj,.bfx,.bfa,.bfw');e.insertBefore(tw,first||null)}}
function bar(e,pc,cls,tip){if(typeof document.createElementNS!=='function')return;/* Server-Lauf ohne echtes DOM: kein Ladebalken */const was=e.hidden,idle=/idle/.test(cls);if(!e.setAttribute||!e.querySelector||typeof requestAnimationFrame!=='function'){e.hidden=false;e.className=cls;e.textContent=tip;return}
  if(was&&idle&&SC)return;e.hidden=false;place();
  const fresh=!SC||!e.querySelector('.bfw')||AN.restart||(!idle&&AN.done);
  if(fresh){AN.restart=false;AN.done=false;stopAnims();AN.gas=typeof CALC!=='undefined'&&!!CALC.gas;newScene(e);rig(e);AN.t0=0;AN.ts=0;AN.mode=''}
  e.className=cls+' bflight';e.setAttribute('role','progressbar');e.setAttribute('aria-label','Daten werden geladen');if(!AN.done)e.setAttribute('aria-valuenow',Math.round(curT()*100));
  const d=e.querySelector('.bfd');if(d)d.setAttribute('stroke',/bad/.test(cls)?'#ffb38a':(SC.ink||'#fff'));e.title=(statTxt()?statTxt()+'\n':'')+(SC.bg.quiet?SC.bg.n:'Aufgabe '+SC.task[0]+': '+SC.task[1]+'\n'+SC.bg.n+', '+SC.wx)+'\n'+tip;
  if(idle){if(AN.mode!=='end'&&!AN.done)animate(e,'end')}else if(fresh||AN.mode!=='load')animate(e,'load')}
/* Rechnungen in den Reitern melden ihren Stand hierher – angezeigt wird er im selben Balken oben, nicht mehr als Text im Reiter */
const CALC={};let calcT=0;
/* ---------- Dauer einer Rechnung (Wunsch David 27.12.2026: «Hinweis, wenn die Rechenzeit lange geht») ----------
   Vor dem Start: erwartete Dauer unter dem Knopf, sobald sie LANG Sekunden erreicht. Während der Rechnung: Restzeit und Stand («Start 40 von 168»).
   Grundlage sind die letzten Rechnungen auf DIESEM Gerät (bwDauer: Sekunden je Arbeitseinheit und Reiter), nicht geschätzte Werte; nur für die Alpen gibt es
   einen Startwert (392 Starts zu 5 h = 42 s, test/t_perfgleich.mjs). Ohne Erfahrungswert erscheint vor dem Start nichts, die Restzeit kommt dann aus dem laufenden Fortschritt.
   Abgebrochene, fehlgeschlagene und im Hintergrund angehaltene Rechnungen zählen nicht. */
const LANG=20,LADEN=5,DK='bwDauer',WZKEY={alpen:'alps',weit:'weit',gas:'gas',eco:'eco'},T0=s=>typeof window!=='undefined'&&window.BWT?window.BWT(s):s;
const dGet=()=>{try{return JSON.parse(localStorage.getItem(DK))||{}}catch(e){return{}}};
/* Arbeit einer Rechnung: Startplätze × Tage × Starts je Tag × Fahrzeit; k = Reiter samt Art, weil Weit, Nacht und Schweiz verschieden rechnen */
function work(key){try{const S=window.BW.SET,P=key==='alps'?S.A:key==='weit'?S.far:S[key];if(!P)return null;const days=P.when==='day'?1:Math.max(1,Math.min(8,+P.daysN||+P.days||3)),spd=P.when==='day'&&P.tStart?1:600/Math.max(15,+P.step||60);let n=1,k=key,h=+P.maxH||5;
  if(key==='alps'){const py=window.BWA&&BWA.isPyr&&BWA.isPyr(),ps=py?BWA.pyrSites().map(s=>s.id):null;k+=py?'|pyr':'|alpen';n=py?(Array.isArray(P.psites)?ps.filter(x=>P.psites.includes(x)).length:ps.length):(P.sites||[]).length}
  else if(key==='weit'){k+='|'+(P.mode||'weit');if(P.mode==='nacht'){n=Math.max(1,(P.nSites||[]).length);h=+P.nMaxH||4}}
  else if(key==='gas'){n=Math.max(1,(P.sites||[]).length);h=1}
  return n>0?{k,u:n*days*spd*h}:null}catch(e){return null}}
const jobState=key=>{try{return key==='alps'?window.BWA.A:key==='weit'?window.BWF.weitSt():key==='gas'?window.BWF.FG.gas:key==='eco'?window.BWE.ST:null}catch(e){return null}};
/* erwartete Sekunden: {s, own} – own = aus Rechnungen auf diesem Gerät */
function expect(key){const w=work(key);if(!w)return null;const r=+dGet()[w.k];if(r>0)return{s:LADEN+w.u*r,own:true};return w.k==='alps|alpen'?{s:LADEN+w.u*.021,own:false}:null}
const dTxt=s=>s<55?Math.ceil(s/10)*10+' s':s<100?'1 min':Math.round(s/60)+' min';
function learn(key,st){try{const j=jobState(key),s=(Date.now()-st.t)/1000;if(!j||j.busy||j.err||!Array.isArray(j.res)||!j.res.length||st.hid||!st.w||s<3||s>1800)return;const D=dGet(),r=Math.max(.0005,(s-LADEN)/st.w.u),o=+D[st.w.k];D[st.w.k]=+(o>0?o*.5+r*.5:r).toFixed(5);localStorage.setItem(DK,JSON.stringify(D))}catch(e){}}
/* Fortschritt «k von n» je Abschnitt der Rechnung (gleiche Gesamtzahl = gleicher Abschnitt); Ladeschritte zählen nicht */
function step(st){const m=/(\d+)\s+von\s+(\d+)/.exec(st.msg);if(!m||/^Lade/.test(st.msg)){st.ph=null;return}const k=+m[1],n=+m[2];if(!st.ph||st.ph.n!==n||k<st.ph.k)st.ph={n,k0:k,t:Date.now()};st.ph.k=k}
function rest(st,now){const el=(now-st.t)/1000,p=st.ph;let r=null;if(p&&p.k-p.k0>=3&&now-p.t>2000)r=(now-p.t)/1000/(p.k-p.k0)*(p.n-p.k);const x=st.ex&&st.ex.s-el;return r!=null?(x>r?Math.min(x,r+60):r):x>5?x:null}
/* Warte-Animation, losgelöst vom Seiteninhalt (Wunsch David 28.12.2026): Während gerechnet wird, wird unten am Bildschirm ein Ballon in Blaser-Farben aufgerüstet –
   Hülle aus dem Sack ziehen, kalt anblasen, aufheizen und aufrichten. Der Stand folgt der Rechnung (Anteil = vergangen / (vergangen + Rest)); steht der Ballon, ist die Rechnung fertig.
   Reines SVG, keine Bilder; die Karte fängt keine Tipps ab (nur das ×). Bei «Bewegung reduzieren» ohne Übergänge. */
const RIG={el:null,p:0,off:false,doneT:0};
/* Szene (David 29.12.2026: «realistisch, deutlich echter»): Morgendämmerung, die mit der Rechnung heller wird; Fahrzeug mit Anhänger, Mannschaft an Hüllenmund und Kronenleine,
   Gebläse mit Käfig, Korb mit Brennerrahmen; die Hülle ist der Blaser-Ballon aus dem Kopfbild (weiss mit Schriftzug, blaues Unterteil, Schweizer Fahne) mit Licht und Schatten,
   beim Aufheizen leuchtet sie innen. */
/* Hüllenform (David 29.12.2026: «an der Ballonform arbeiten»): natürliche Tropfenform – breite, flachere Krone, grösste Breite über der Mitte, leicht geschwungen zum schmalen Hüllenmund, darunter die Schürze */
const RIGENV=BLASER.replace(/^<svg[^>]*>/,'').replace(/<\/svg>$/,'').replace(/bz([c1-6])/g,'rz$1').replace(/<path d="M6\.300 16\.600h5\.400[\s\S]*$/,'').replace(/<clipPath id="rzc"><path d="[^"]*"\/>/,'<clipPath id="rzc"><path d="M9 .7C13.700 .7 17 3.800 17 7.700C17 10.500 15 12.500 13.300 14.300C12.400 15.300 11.700 16.100 11.400 17H6.600C6.300 16.100 5.600 15.300 4.700 14.300C3 12.500 1 10.500 1 7.700C1 3.800 4.300 .7 9 .7Z"/>')+'<path d="M6.600 16.900h4.800l-.7 1.400H7.300z" fill="url(#rz3)"/><path d="M6.600 16.900h4.800" stroke="#0e4f66" stroke-width=".18"/>';
const rgMan=(x,c)=>'<g transform="translate('+x+' 128)" fill="'+c+'"><circle cx="0" cy="-19.5" r="2.5"/><path d="M-2.6-16.5h5.2l1 8.5h-1.7l.4 8h-2l-.3-7-.3 7h-2l.4-8h-1.7z"/></g>';
const RIGSVG='<svg viewBox="0 0 260 150" aria-hidden="true"><defs><linearGradient id="rgs0" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16264a"/><stop offset=".62" stop-color="#3d5c8f"/><stop offset=".9" stop-color="#e8a56a"/><stop offset="1" stop-color="#f6c98a"/></linearGradient>'+
  '<linearGradient id="rgs1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5aa2e6"/><stop offset=".7" stop-color="#bfe0fb"/><stop offset="1" stop-color="#eef6ff"/></linearGradient>'+
  '<linearGradient id="rgg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fae5a"/><stop offset="1" stop-color="#3f7d3c"/></linearGradient>'+
  '<linearGradient id="rgfl" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#6fc3ff"/><stop offset=".25" stop-color="#fff6c8"/><stop offset=".6" stop-color="#ffb02e"/><stop offset="1" stop-color="#ff6a1a" stop-opacity="0"/></linearGradient>'+
  '<radialGradient id="rggl" cx=".5" cy="1" r=".9"><stop offset="0" stop-color="#ffb347" stop-opacity=".85"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>'+
  '<linearGradient id="rgbk" x1="0" x2="1"><stop offset="0" stop-color="#6b4a2a"/><stop offset=".45" stop-color="#a87a48"/><stop offset="1" stop-color="#5a3c20"/></linearGradient><clipPath id="rgclip"><rect x="0" y="0" width="260" height="150" rx="10"/></clipPath></defs>'+
  '<g clip-path="url(#rgclip)"><rect width="260" height="150" fill="url(#rgs0)"/><rect class="rg-day" width="260" height="150" fill="url(#rgs1)"/><circle class="rg-sun" cx="206" cy="0" r="9" fill="#fff3c4"/>'+
  '<path d="M0 108C30 92 55 100 82 96S140 84 170 94S230 88 260 98V150H0z" fill="#2f5f58" opacity=".55"/><path d="M0 118C40 108 70 114 110 110S190 104 260 114V150H0z" fill="#3c7a4c" opacity=".7"/><rect y="124" width="260" height="26" fill="url(#rgg)"/>'+
  '<path d="M14 128v-3M40 129v-2.5M70 128.5v-3M150 129v-3M190 128.5v-2.5M228 129v-3M246 128v-2.5" stroke="#2f6a33" stroke-width="1" stroke-linecap="round"/>'+
  '<g class="rg-car"><rect x="5" y="110" width="17" height="11" rx="1.500" fill="#cfd8e2"/><circle cx="13.500" cy="123.500" r="2.600" fill="#222a33"/><path d="M22 119h6" stroke="#56606e" stroke-width="1.200"/><rect x="28" y="108" width="26" height="14" rx="2.500" fill="#e9eef4"/><path d="M30 108l3-7h14l5 7z" fill="#dfe6ee"/><path d="M34.500 107l2-4.500h9.500l3.300 4.500z" fill="#6f8fb3"/><rect x="28" y="116" width="26" height="2.200" fill="#0a5fa8"/><circle cx="34.500" cy="123" r="3.200" fill="#222a33"/><circle cx="48" cy="123" r="3.200" fill="#222a33"/></g>'+
  '<ellipse class="rg-sh" cx="130" cy="129" rx="10" ry="2.500" fill="#12301c" opacity=".35"/>'+
  '<g class="rg-crew2">'+rgMan(226,'#233247')+'<path d="M223 113L208 106" stroke="#e8e2d0" stroke-width=".7"/></g>'+
  '<g class="rg-bag"><path d="M121 128c-2-8 0-13 5-13s7 5 5 13z" fill="#1f4f9a"/><path d="M123.500 116l2.500-3.500 2.500 3.500" stroke="#163a73" stroke-width="1.200" fill="none"/></g>'+
  '<g class="rg-k"><path d="M-6.200-12L-4.600-21M6.200-12L4.600-21M-2-12L-1.600-21M2-12L1.600-21" stroke="#2a3340" stroke-width=".9"/><rect x="-5.200" y="-22.500" width="10.400" height="1.600" rx=".8" fill="#56606e"/><rect x="-2.600" y="-25" width="5.200" height="3" rx="1" fill="#9aa6b5"/><rect x="-7" y="-12" width="14" height="12" rx="1.800" fill="url(#rgbk)"/><path d="M-7-8.500h14M-7-5h14M-3.500-12v12M0-12v12M3.500-12v12" stroke="#4a3118" stroke-width=".45" opacity=".7"/><rect x="-7.400" y="-12.600" width="14.800" height="1.800" rx=".9" fill="#3b2a18"/></g>'+
  '<g class="rg-e"><path class="rg-fl" d="M0 1C-4-7-3.200-17 0-29C3.200-17 4-7 0 1Z" fill="url(#rgfl)"/><g class="rg-skin"><g class="rg-env"><g transform="translate(-50.400 -102.480) scale(5.600)">'+RIGENV+'<g clip-path="url(#rzc)"><ellipse class="rg-glow" cx="9" cy="14" rx="6.500" ry="8" fill="url(#rggl)"/></g></g></g></g></g>'+
  '<g class="rg-fan"><path d="M58 128l3-9h10l3 9z" fill="#3a4350"/><circle cx="66" cy="113" r="8.500" fill="#20262e" stroke="#aab4c0" stroke-width="1.200"/><g class="rg-fb"><path d="M66 113c2-6 5-7 6-5s-2 4-6 5zM66 113c-6-2-7-5-5-6s4 2 5 6zM66 113c-2 6-5 7-6 5s2-4 6-5zM66 113c6 2 7 5 5 6s-4-2-5-6z" fill="#dfe7ef"/></g><circle cx="66" cy="113" r="1.800" fill="#aab4c0"/><path d="M57.500 113h17M66 104.500v17" stroke="#aab4c0" stroke-width=".4" opacity=".7"/><path class="rg-wind" d="M77 108h9M78 113h12M77 118h9" stroke="#dff0ff" stroke-width="1.100" stroke-linecap="round"/></g>'+
  '<g class="rg-crew1">'+rgMan(121,'#1d2a3d')+'</g></g></svg>';
/* nur die Hauptrechnung: liegt das Ergebnis schon vor (z. B. Alternativen werden im Hintergrund nachgerechnet), bleibt der Bildschirm frei – die Karte lag sonst über der Empfehlung (Prüfung 28.12.2026) */
const rigOn=k=>{const j=jobState(k);return !!j&&!!j.busy&&!(Array.isArray(j.res)&&j.res.length)};/* nur die vier Fahrreiter; andere Meldungen (Region, Nachladen) lösen die Animation nicht aus – sie blieb sonst über dem Ergebnis stehen */
function rigFrac(){let f=null;const now=Date.now();for(const k in CALC){if(!rigOn(k))continue;const st=CALC[k],el=(now-st.t)/1000,r=rest(st,now);let x=r!=null&&r>=0?el/(el+r):(st.pc||4)/100;x=Math.max(st.rf||0,Math.min(.96,x));st.rf=x;if(f==null||x<f)f=x}return f}
/* Aufstellen wie in echt (David 29.12.2026: «an der Art des Aufstellens arbeiten»): Kalt angeblasen liegt die Hülle mit dem Bauch am Boden, die Krone steht schon schräg hoch.
   Beim Heizen hebt sich zuerst die Krone, die Hülle dreht um den Hüllenmund; der Korb bleibt auf der Seite liegen und kippt erst zum Schluss auf, wenn die Hülle fast steht.
   Hülle und Korb drehen darum getrennt: Korb um seine Bodenkante, Hülle um den Brenner. */
function rigGeo(p){const cl=(v,a,b)=>Math.max(0,Math.min(1,(v-a)/(b-a))),ez=t=>t*t*(3-2*t),D=Math.PI/180;
  const a=cl(p,0,.14),b=ez(cl(p,.14,.6)),c=ez(cl(p,.6,.95)),sy=.16+.84*a,sx=.06+.72*b+.22*c,L=97*sy,R=44.800*sx;
  const tilt=Math.asin(Math.max(0,Math.min(1,(R-7)/Math.max(8,.56*L))))/D,al=(90-tilt)*(1-c),be=90*cl(al,10,42),sb=Math.sin(be*D),cb=Math.cos(be*D);
  const kx=92,ky=128-7*sb,tx=kx+24*sb,ty=ky-24*cb;return{a,b,c,sx,sy,L,R,al,be,kx,ky,tx,ty,sn:Math.sin(al*D)}}
function rigDraw(p,txt){const e=RIG.el;if(!e)return;const q=s=>e.querySelector(s),G=rigGeo(p);
  q('.rg-k').style.transform='translate('+G.kx+'px,'+G.ky.toFixed(1)+'px) rotate('+G.be.toFixed(1)+'deg)';q('.rg-e').style.transform='translate('+G.tx.toFixed(1)+'px,'+G.ty.toFixed(1)+'px) rotate('+G.al.toFixed(1)+'deg)';q('.rg-env').style.transform='scale('+G.sx.toFixed(3)+','+G.sy.toFixed(3)+')';
  const sh=q('.rg-sh');sh.setAttribute('cx',(G.tx+G.L*.55*G.sn).toFixed(1));sh.setAttribute('rx',(8+G.L*.45*G.sn+G.R*.8*(1-G.sn)).toFixed(1));
  q('.rg-day').style.opacity=(.15+.85*p).toFixed(2);q('.rg-sun').style.transform='translateY('+(132-92*p).toFixed(1)+'px)';q('.rg-crew2').style.transform='translateX('+(-46*G.c).toFixed(1)+'px)';
  q('.rg-bag').style.opacity=p<.1?1:0;q('.rg-fan').style.opacity=p>=.1&&p<.66?1:0;q('.rg-fl').style.opacity=p>=.56?1:0;q('.rg-glow').style.opacity=p>=.56?1:0;q('.rg-crew2').style.opacity=p<.9?1:0;q('.rg-crew1').style.opacity=p<.97?1:0;
  e.classList.toggle('heat',p>=.56);e.classList.toggle('fan',p>=.1&&p<.66);e.classList.toggle('up',p>=.95);
  const ph=p>=1?'Startbereit – Rechnung fertig':p<.14?'Hülle auslegen':p<.6?'Kalt anblasen':p<.95?'Aufheizen und aufrichten':'Gleich startbereit';
  q('.rg-ph').textContent=T0(ph);q('.rg-tx').innerHTML=txt||'';q('.rg-pr i').style.width=Math.round(p*100)+'%'}
function rigPaint(){if(typeof document==='undefined'||!document.body)return;const f=rigFrac(),now=Date.now();
  if(f==null){if(RIG.el&&!RIG.doneT){RIG.p=1;rigDraw(1,'');RIG.el.classList.add('done');RIG.doneT=setTimeout(()=>{if(RIG.el)RIG.el.remove();RIG.el=null;RIG.doneT=0;RIG.p=0;RIG.off=false},1900)}else if(!RIG.el)RIG.off=false;return}
  if(RIG.off)return;let old=null,key=null;for(const k in CALC)if(rigOn(k)&&(old==null||CALC[k].t<old)){old=CALC[k].t;key=k}const st=CALC[key];
  if(!RIG.el){if(now-old<2500&&!(st.ex&&st.ex.s>=LANG))return;clearTimeout(RIG.doneT);RIG.doneT=0;const e=document.createElement('div');e.id='rigov';e.setAttribute('role','status');
    e.innerHTML='<button type="button" class="rg-x" aria-label="'+T0('Animation ausblenden')+'">×</button>'+RIGSVG+'<div class="rg-pr"><i></i></div><b class="rg-ph"></b><div class="rg-tx"></div>';document.body.appendChild(e);
    e.querySelector('.rg-x').onclick=()=>{RIG.off=true;e.remove();RIG.el=null};RIG.el=e;RIG.p=0;rigDraw(0,'')}
  if(RIG.doneT){clearTimeout(RIG.doneT);RIG.doneT=0;RIG.el.classList.remove('done')}
  RIG.p=Math.max(RIG.p,f);const r=rest(st,now),p=st.ph;rigDraw(RIG.p,(r==null?'':r<12?T0('Noch wenige Sekunden'):T0('Noch etwa '+dTxt(r)))+(p?(r==null?'':' · ')+T0('Start '+p.k+' von '+p.n):''))}
function dauerTxt(key){const st=CALC[key],now=Date.now();
  if(st){const el=(now-st.t)/1000;if(!(el>=8||(st.ex&&st.ex.s>=LANG)))return'';const r=rest(st,now),p=st.ph;
    return'<b>'+(r==null?T0('Rechnung läuft, das kann etwas dauern'):r<12?T0('Noch wenige Sekunden'):T0('Noch etwa '+dTxt(r)))+'</b>'+(p?' · '+T0('Start '+p.k+' von '+p.n):'')+(r!=null&&r<30?'':'<br>'+T0('App bis dahin offen lassen.'))}
  const j=jobState(key);if(j&&j.busy)return'';const x=expect(key);if(!x||x.s<LANG)return'';
  return T0(x.own?'Dauert auf diesem Gerät etwa '+dTxt(x.s)+'.':'Kann etwa '+dTxt(x.s)+' dauern.')+(x.s>=60?' '+T0('Mit weniger Startplätzen oder Tagen geht es schneller.'):'')}
const dauer=id=>{const key=WZKEY[id];if(!key)return'';const h=dauerTxt(key);return'<div class="note dauer" data-dauer="'+key+'"'+(h?'':' hidden')+'>'+h+'</div>'};
function dauerPaint(){if(typeof document==='undefined'||!document.querySelectorAll)return;for(const e of document.querySelectorAll('[data-dauer]')){const h=dauerTxt(e.dataset.dauer);if(e._h!==h){e._h=h;e.innerHTML=h;e.hidden=!h}}}
if(typeof document!=='undefined'&&document.addEventListener){document.addEventListener('change',()=>setTimeout(dauerPaint,60));document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')for(const k in CALC)CALC[k].hid=true})}
function flight(msg,key){key=key||'x';if(!msg){if(CALC[key]){const st=CALC[key];delete CALC[key];learn(key,st);sched()}return''}if(!CALC[key]){AN.restart=true;AN.gas=key==='gas'}const st=CALC[key]||(CALC[key]={t:Date.now(),pc:4,w:work(key),ex:expect(key)});st.msg=String(msg);step(st);sched();return''}
function calcPc(){let pc=null,msg='';const now=Date.now();for(const k in CALC){const st=CALC[k];if(now-st.t>15*60000){delete CALC[k];continue}const m=/(\d+)\s+von\s+(\d+)/.exec(st.msg);let p=90*(1-Math.exp(-(now-st.t)/30000));if(m&&+m[2]>0)p=Math.max(p,10+80*Math.min(1,+m[1]/+m[2]));st.pc=Math.max(st.pc,Math.min(96,p));if(pc==null||st.pc<pc){pc=st.pc;msg=st.msg}}return pc==null?null:{pc,msg}}
function paint(){tm=0;dauerPaint();try{rigPaint()}catch(e){}const e=el();if(!e)return;if(!e.hidden)place();const c=calcPc();clearTimeout(calcT);
  if(c){clearTimeout(hideT);bar(e,c.pc,'busy',c.msg+(RUN.size?'\nLädt '+(done+1)+' von '+burst:''));calcT=setTimeout(sched,1000);return}
  if(!RUN.size){if(!burst)return;
    bar(e,100,bad?'idle bad':'idle','✓ geladen'+(bad?' · teilweise fehlgeschlagen':''));
    clearTimeout(hideT);hideT=setTimeout(()=>{if(!RUN.size&&!calcPc())burst=done=bad=0},bad?4000:1900);return}
  clearTimeout(hideT);
  bar(e,Math.max(4,Math.min(97,done/Math.max(1,burst)*100)),'busy'+(bad?' bad':''),'Lädt '+(done+1)+' von '+burst+'\n'+LOG.slice(-15).join('\n'));
}
function sched(){if(!tm)tm=setTimeout(paint,120)}
function start(url){const c=classify(url);if(!c)return 0;const id=++seq;RUN.set(id,Object.assign(c,{t:Date.now()}));burst++;sched();return id}
function end(id,ok){if(!id)return;const r=RUN.get(id);if(!r)return;RUN.delete(id);done++;if(!ok)bad++;
  const d=new Date();LOG.push(String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')+' '+(ok?'':'✗ ')+r.k+(r.n>1?' ('+r.n+' P.)':'')+' – '+((Date.now()-r.t)/1000).toFixed(1)+' s');
  if(LOG.length>60)LOG.shift();sched()}
/* Alter der Wetterdaten (eine zentrale Stelle): der Zwischenserver meldet je Antwort die Abrufzeit beim Anbieter (x-bw-t) und, falls er einen älteren
   Eintrag liefert, den Grund (x-bw-stale: swr = wird gerade erneuert, down = Quelle nicht erreichbar, limit = Abrufgrenze). Gesammelt je Aktion
   (mark() beim Start einer Rechnung): ältester Abruf und ältester Notfall-Eintrag → wx(). */
let WX={t:0,stale:null};
/* Nur Wetter-Abrufe zählen (wie app.js WXK): Gelände (elevation), Archiv/historische Läufe, Ortssuche und Statusdateien (meta.json) liegen beim
   Zwischenserver bis 30 Tage – zählten sie mit, stand im Modellvergleich «abgerufen vor 275.4 h» (Bug 15.12.2026). */
function isWx(u){try{const x=new URL(u),h=x.hostname;if(/(^|\.)ballonfrieden\.ch$|^aviationweather\.gov$/.test(h))return true;if(!/open-meteo\.com$/.test(h)||/^(geocoding|historical|archive|previous-runs)/.test(h)||/\/elevation|meta\.json/.test(x.pathname))return false;
  /* Geländeabfrage über die Prognose-API (nur daily=temperature_2m_max, beim Zwischenserver 30 Tage gültig) */return!(!x.searchParams.get('hourly')&&x.searchParams.get('daily')==='temperature_2m_max')}catch(e){return false}}
function wxNote(url,r){try{if(!r||!r.headers||unwrap(url)===String(url)||!isWx(unwrap(url)))return;const t=+r.headers.get('x-bw-t'),why=r.headers.get('x-bw-sw')==='cache'?'offline':r.headers.get('x-bw-stale');note(t,why)}catch(e){}}
/* auch für Antworten aus dem Browser-Speicher (app.js om): Abrufzeit beim Anbieter und Notfall-Vermerk; «offline» = Service Worker ohne Netz */
function note(t,why){if(!(t>0))return;if(!WX.t||t<WX.t)WX.t=t;if(why&&why!=='swr'&&(!WX.stale||t<WX.stale.t))WX.stale={t,why}}
async function track(url,fn){const id=start(url);try{const r=await fn();end(id,!(r&&r.ok===false));wxNote(url,r);return r}catch(e){end(id,false);throw e}}
/* fetch() der Seite: Zwischenserver (/api/get?url=…), direkte Abrufe, eigene Daten-Dateien, Firecrawl-API */
const F0=typeof window!=='undefined'&&window.fetch;
if(F0&&!F0._net){const wrapped=function(input,init){let url=typeof input==='string'?input:(input&&input.url)||'';
    if(/api\.firecrawl\.dev/.test(url)&&init&&typeof init.body==='string'){try{url=JSON.parse(init.body).url||url}catch(e){}}
    return track(url,()=>F0.call(this===undefined||this===wrapped?window:this,input,init))};
  wrapped._net=1;window.fetch=wrapped}
/* Connector im Claude-Artefakt */
function mcp(m){if(!m||m._net||typeof m.callTool!=='function')return m;const ct=m.callTool.bind(m);
  m.callTool=(srv,tool,a)=>{const url=a&&(a.url||(a.urls&&a.urls[0]));return url?track(url,()=>ct(srv,tool,a)):ct(srv,tool,a)};m._net=1;return m}
window.BWNET={rig:p=>{if(p!=null&&RIG.el){RIG.p=p;rigDraw(p,'')}return{on:!!RIG.el,p:RIG.p}},isWx,flight,dauer,hint,classify,mcp,running:()=>RUN.size,log:()=>LOG.slice(),note,mark:()=>{WX={t:0,stale:null}},wx:()=>({t:WX.t,stale:WX.stale})};
})();
