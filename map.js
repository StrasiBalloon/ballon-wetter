/* Ballon-Wetter v2 – eigene Vektorkarte auf Canvas (Relief + Natural Earth + OSM), frei zoom- und verschiebbar. */
(function(){
/* Grenze in Flugflächen (Daten mit Kennzeichen fl, C-01) als «FL95» statt Normatmosphären-Meter */
const flN=(z,hi)=>{const n=window.B&&B.zFl?B.zFl(z,hi):null;return n>0?'FL'+n:null};
'use strict';
const B=window.B,R=B.R,clamp=B.clamp;
const my=lat=>Math.log(Math.tan(Math.PI/4+lat*R/2))/R,imy=y=>(2*Math.atan(Math.exp(y*R))-Math.PI/2)/R;
const CH=[[7.59,47.59],[7.95,47.56],[8.42,47.61],[8.62,47.80],[8.72,47.70],[9.00,47.66],[9.55,47.52],[9.48,47.25],[9.52,47.05],[9.88,46.92],[10.05,46.86],[10.45,46.87],[10.47,46.62],[10.05,46.25],[9.60,46.33],[9.33,46.50],[9.15,46.25],[9.03,45.83],[8.90,45.95],[8.72,46.00],[8.40,46.12],[8.15,46.19],[8.00,45.98],[7.87,45.94],[7.66,45.98],[7.40,45.90],[7.17,45.87],[6.95,45.90],[6.80,46.00],[6.81,46.39],[6.35,46.30],[6.12,46.14],[5.96,46.20],[6.10,46.35],[6.15,46.45],[6.45,46.60],[6.75,46.85],[6.95,47.15],[7.00,47.35],[7.30,47.45],[7.55,47.50]];
const inCH=(lat,lon)=>B.pip(CH,lat,lon);

/* ---------- gemeinsamer Datenbestand aller Karten ---------- */
function feat(flat){/* flach [lat,lon,…] -> {q:[mercY,lon,…], b:[minY,maxY,minLon,maxLon]} */
  const n=flat.length,q=new Float64Array(n);let a=1e9,b=-1e9,c=1e9,d=-1e9;
  for(let i=0;i<n;i+=2){const y=my(flat[i]),x=flat[i+1];q[i]=y;q[i+1]=x;if(y<a)a=y;if(y>b)b=y;if(x<c)c=x;if(x>d)d=x}
  return{q,b:[a,b,c,d]};
}
const flatOf=p=>{const f=[];for(const x of p)f.push(x[0],x[1]);return f};
const MD={L:{},labels:[],lakeLab:[],rivLab:[],zones:[],zonesAll:[],tiles:new Map(),pend:new Map(),failed:new Map(),maps:new Set(),loader:null,auto:true,status:'',
  add(kind,flats){const a=MD.L[kind]||(MD.L[kind]=[]);for(const f of flats)if(f.length>=4)a.push(feat(f))},
  redraw(relief){MD.maps.forEach(m=>{if(relief)m._reliefKey='';m.draw()})},
  setBase(b){
    MD.add('urban',b.urban.map(x=>flatOf(x.p)));MD.add('glacier',b.glaciers.map(x=>flatOf(x.p)));MD.add('lake',b.lakes.map(x=>flatOf(x.p)));
    MD.add('riverNE',b.rivers.map(x=>flatOf(x.p)));MD.add('border',b.border.map(x=>flatOf(x.p)));
    for(const l of b.lakes)if(l.n)MD.lakeLab.push([l.n,l.c[0],l.c[1]]);
    const seen={};for(const r of b.rivers){if(!r.n)continue;const m=r.p[r.p.length>>1];if(seen[r.n]&&seen[r.n].some(q=>Math.hypot(q[0]-m[0],q[1]-m[1])<0.5))continue;(seen[r.n]=seen[r.n]||[]).push(m);MD.rivLab.push([r.n,m[0],m[1]])}
    for(const p of b.places)MD.labels.push({t:p[0],lat:p[1],lon:p[2],r:p[5],k:'pl',src:'ne'});
    for(const p of b.peaks)MD.labels.push({t:p[0]+' '+p[3],lat:p[1],lon:p[2],r:p[4]==='p'?2:(p[3]>=4000?0:1),k:p[4]==='p'?'pass':'peak'});
    for(const a of b.airports)MD.labels.push({t:'✈ '+a[0],lat:a[1],lon:a[2],r:1,k:'apt'});
    MD.dedupe();MD.redraw();
  },
  setBaseEU(b){/* Europa ausserhalb des Alpen-Ausschnitts: Natural Earth 1:10m */
    if(MD.hasEU)return;MD.hasEU=true;for(const l of MD.labels)if(l.src==='ne'&&l.need==null)l.need=l.r===0?45:l.r===1?300:undefined;
    if(b.land)MD.add('landEU',b.land.map(x=>flatOf(x.p)));MD.add('range',b.ranges.map(x=>flatOf(x.p)));MD.add('urban',(b.urban||[]).map(x=>flatOf(x.p)));MD.add('lake',b.lakes.map(x=>flatOf(x.p)));
    MD.add('riverNE',b.rivers.filter(x=>x.r===0).map(x=>flatOf(x.p)));MD.add('rivEU1',b.rivers.filter(x=>x.r===1).map(x=>flatOf(x.p)));MD.add('rivEU2',b.rivers.filter(x=>x.r===2).map(x=>flatOf(x.p)));
    MD.add('border',b.border.map(x=>flatOf(x.p)));
    if(b.roads){MD.add('roadEU1',b.roads.filter(x=>x.k===1).map(x=>flatOf(x.p)));MD.add('roadEU2',b.roads.filter(x=>x.k===2).map(x=>flatOf(x.p)));MD.add('roadEU3',b.roads.filter(x=>x.k===3).map(x=>flatOf(x.p)))}
    for(const p of b.towns||[])MD.labels.push({t:p[0],lat:p[1],lon:p[2],r:p[4],need:p[3],k:'pl',src:'eu'});
    for(const l of b.lakes)if(l.n)MD.labels.push({t:l.n,lat:l.c[0],lon:l.c[1],r:2,need:l.s<=2?90:l.s<=6?250:600,k:'lake',src:'eu'});
    const seen={};for(const r of b.rivers){if(!r.n||r.r>1)continue;const m=r.p[r.p.length>>1];if(seen[r.n]&&seen[r.n].some(q=>Math.hypot(q[0]-m[0],q[1]-m[1])<1.2))continue;(seen[r.n]=seen[r.n]||[]).push(m);MD.rivLab.push([r.n,m[0],m[1],r.r?400:150])}
    for(const r of b.ranges)MD.labels.push({t:r.n,lat:r.c[0],lon:r.c[1],r:1,need:r.s<=3?0:30,max:900,k:'rng',src:'eu'});
    for(const c of b.countries)MD.labels.push({t:c[0].toUpperCase(),lat:c[1],lon:c[2],r:0,need:0,max:260,k:'cty',src:'eu'});
    for(const p of b.places)MD.labels.push({t:p[0],lat:p[1],lon:p[2],r:p[4],need:p[3],k:'pl',src:'eu'});
    for(const p of b.peaks)MD.labels.push({t:p[0]+' '+p[3],lat:p[1],lon:p[2],r:p[3]>=2500?0:1,k:'peak',src:'eu'});
    for(const a of b.airports)MD.labels.push({t:'✈ '+a[0]+(a[3]?' ('+a[3]+')':''),lat:a[1],lon:a[2],r:1,need:a[4]===1?120:400,k:'apt',src:'eu'});
    MD.redraw();
  },
  setOSM(o){
    for(const k of['mw','pr','rail','riv','pow'])MD.add(k,o[k]);
    for(const p of o.places){const r=p[4]==='city'?0:p[4]==='town'?1:p[3]>=2500?2:3;MD.labels.push({t:p[0],lat:p[1],lon:p[2],r,k:'pl',src:'osm'})}
    MD.hasOSM=true;MD.dedupe();MD.redraw();
  },
  dedupe(){/* Natural-Earth-/Hand-Orte weglassen, wenn ein OSM-Ort in <3 km liegt */
    const osm=MD.labels.filter(l=>l.src==='osm');if(!osm.length)return;const g=new Map();
    for(const l of osm){const k=Math.round(l.lat*25)+'|'+Math.round(l.lon*18);(g.get(k)||g.set(k,[]).get(k)).push(l)}
    MD.labels=MD.labels.filter(l=>{if(l.src!=='ne')return true;const y=Math.round(l.lat*25),x=Math.round(l.lon*18);
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const o of g.get((y+a)+'|'+(x+b))||[])if(Math.hypot(o.lat-l.lat,(o.lon-l.lon)*0.69)<0.03){if(l.r<o.r)o.r=l.r;return false}return true});
  },
  setAirEU(zs){MD._eu0=zs;MD.zonesEUall=B.dabsAdd?B.dabsAdd(zs):zs;MD.zonesEU=zs.map(z=>{const f=[];for(const p of z.pts)f.push(p[1],p[0]);return Object.assign(feat(f),{z})});MD.redraw()},
  setAir(zs){MD._ch0=zs;MD.dz=(B.dabsAdd?B.dabsAdd(zs):[]).filter(z=>B.dabsKey(z)||(z._d&&z._d.tmp)).map(z=>{const f=[];for(const p of z.pts)f.push(p[1],p[0]);return Object.assign(feat(f),{z})});MD.zonesAll=B.dabsAdd?B.dabsAdd(zs):zs;MD.zones=zs.filter(z=>z.k==='CTR'||z.k==='MIL').map(z=>{const f=[];for(const p of z.pts)f.push(p[1],p[0]);return Object.assign(feat(f),{z})});MD.redraw()},
  addTile(key,lv,data){
    if(MD.tiles.has(key))return;MD.tiles.set(key,1);
    for(const k of Object.keys(data)){const v=data[k];if(!v||!v.length)continue;
      if(k==='pl'){for(const p of v)MD.labels.push({t:p[0],lat:p[1],lon:p[2],r:(p[4]==='village'||p[4]==='suburb')?3:4,k:'pl',src:'live'})}
      else if(k==='peak'){for(const p of v)MD.labels.push({t:p[0]+(p[3]?' '+p[3]:''),lat:p[1],lon:p[2],r:3,k:'peak'})}
      else MD.add(k,v)}
  }
};

/* ---------- Darstellung ---------- */
const HYPS=[[0,[178,214,168]],[300,[196,224,180]],[600,[214,230,188]],[1000,[232,236,196]],[1500,[238,226,178]],[2100,[224,200,156]],[2800,[204,178,152]],[3400,[200,190,190]],[4000,[234,234,240]],[4800,[255,255,255]]];
function hyps(e){if(e<=0)return HYPS[0][1];for(let i=1;i<HYPS.length;i++)if(e<=HYPS[i][0]){const a=HYPS[i-1],b=HYPS[i],w=(e-a[0])/(b[0]-a[0]);return[a[1][0]+(b[1][0]-a[1][0])*w,a[1][1]+(b[1][1]-a[1][1])*w,a[1][2]+(b[1][2]-a[1][2])*w]}return HYPS[HYPS.length-1][1]}
const dark=()=>window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches;
/* Ebenen: [Art, minS (px je Längengrad), Typ, Stil hell, Stil dunkel] in Zeichenreihenfolge */
/* ---------- Echte Kartenkacheln (Web-Mercator) als Grundkarte, Vektorkarte bleibt Rückfall ---------- */
/* MapTiler (bezahlter Plan «Flex», Wunsch David 16.12.2026): Topo/Outdoor hell und dunkel, Satellit – weltweit. Kacheln 256 px ohne @2x
   (eine Kachel = 1 Abruf; 512 px und @2x zählen 4). Der Schlüssel kommt nur für Angemeldete vom Server (/api/maptiler, Cloudflare-Secret MAPTILER_KEY),
   steht nie im Repository und nie in einem Protokoll. Ohne Schlüssel sind die Einträge unsichtbar und die App bleibt bei OpenTopoMap.
   lo: Zoomstufe ohne Retina-Zuschlag (spart auf Handy und Retina-Bildschirm drei Viertel der Abrufe, Kacheln etwas weicher). */
const mtU=(id,ext)=>'https://api.maptiler.com/maps/'+id+'/256/{z}/{x}/{y}.'+ext+'?key={k}';
const MTATT='<a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener">© MapTiler</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap-Mitwirkende</a> · ';
const TILE={mt:{n:'Topografie (MapTiler)',sh:'MapTiler',u:mtU('outdoor-v4','png'),ud:mtU('outdoor-v4-dark','png'),max:18,mt:1,lo:1,berge:1,atth:MTATT+'Relief: Copernicus DEM · '},
  topo:{n:'Topografie (OpenTopoMap)',sh:'OpenTopoMap',u:'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',sub:'abc',max:17,att:'© OpenTopoMap (CC-BY-SA) · © OpenStreetMap'},
  osm:{berge:1,n:'Strassenkarte (OpenStreetMap)',u:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',max:19,att:'© OpenStreetMap-Mitwirkende · Relief: Copernicus DEM'},
  sat:{n:'Satellit (Sentinel-2)',sh:'Sentinel-2',u:'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg',max:14,att:'Sentinel-2 cloudless 2020 von EOX (Copernicus-Daten)',labels:true,keep:['border']},
  swiss:{n:'Landeskarte Schweiz (swisstopo)',sh:'Landeskarte swisstopo',noosm:1,u:'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg',max:18,att:'© swisstopo',box:[45.6,48,5.7,10.7]},
  mtsat:{n:'Satellit (MapTiler)',sh:'MapTiler Satellit',u:mtU('satellite-v4','jpg'),max:18,mt:1,lo:1,atth:MTATT,labels:true,keep:['border']},
  vec:{n:'Vektor (schnell, offline)',sh:'Vektor'},
  swissimg:{n:'Luftbild Schweiz (swisstopo)',sh:'Luftbild swisstopo',u:'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg',max:19,att:'© swisstopo',labels:true,box:[45.6,48,5.7,10.7]}};
const TC=new Map();let tOk=0,tFail=0,mOk=0,mFail=0;
/* Grundkarte «Automatisch» (Standard): Ansicht überwiegend in der Schweiz und nah genug gezoomt → Landeskarte swisstopo (Luftbild bei «Satellit automatisch»),
   sonst MapTiler (ohne Schlüssel OpenTopoMap bzw. Sentinel-2). Eine Karte je Ansicht, nie gemischt. Nachtmodus: immer MapTiler dunkel.
   Eigene Wahl geht vor: bwBase wird nur geschrieben, wenn der Nutzer in der Auswahl selbst etwas wählt (MD.setTiles) – ein vorhandener gültiger Eintrag ist
   also immer eine Wahl und bleibt; fehlt er (oder ist er unbekannt), gilt «Automatisch». «Automatisch» selbst wird als 'auto' bzw. 'autosat' gespeichert.
   Schweizer Umriss: luftraum/laender.json (Natural Earth 1:50m Admin 0, gemeinfrei, auf 0,01° vereinfacht), Ring der Schweiz, 126 Punkte lon,lat. */
const CHR=[9.524,47.524,9.626,47.467,9.609,47.392,9.528,47.271,9.484,47.173,9.488,47.062,9.62,47.057,9.845,47.007,9.878,46.938,9.997,46.885,10.133,46.852,10.18,46.862,10.349,46.985,10.415,46.964,10.455,46.899,10.398,46.665,10.438,46.619,10.431,46.55,10.272,46.565,10.196,46.621,10.087,46.6,10.038,46.483,10.046,46.448,10.082,46.421,10.11,46.363,10.145,46.254,10.128,46.238,10.081,46.228,10.041,46.238,9.939,46.362,9.884,46.368,9.639,46.296,9.529,46.306,9.481,46.349,9.428,46.482,9.304,46.496,9.26,46.475,9.251,46.287,9.203,46.219,9.022,46.051,9.003,46.015,8.999,45.983,9.047,45.876,9.024,45.846,8.954,45.83,8.904,45.862,8.885,45.919,8.778,45.996,8.827,46.061,8.819,46.077,8.642,46.111,8.458,46.246,8.438,46.283,8.443,46.403,8.423,46.446,8.371,46.445,8.232,46.341,8.096,46.271,8.082,46.256,8.127,46.188,8.125,46.161,7.993,46.016,7.788,45.922,7.539,45.978,7.328,45.912,7.129,45.88,7.056,45.904,7.021,45.926,6.954,46.017,6.772,46.165,6.817,46.275,6.784,46.314,6.767,46.369,6.776,46.407,6.758,46.416,6.578,46.437,6.429,46.431,6.322,46.394,6.235,46.333,6.224,46.319,6.273,46.252,6.199,46.193,6.087,46.147,5.971,46.151,5.97,46.215,6.096,46.279,6.123,46.379,6.06,46.428,6.161,46.611,6.41,46.755,6.439,46.926,6.456,46.948,6.667,47.027,6.688,47.058,6.952,47.267,7.001,47.339,6.921,47.361,6.9,47.394,6.968,47.453,7.053,47.489,7.136,47.49,7.203,47.433,7.266,47.426,7.42,47.455,7.495,47.547,7.616,47.593,7.698,47.57,7.927,47.564,8.094,47.576,8.198,47.607,8.454,47.596,8.559,47.624,8.567,47.652,8.452,47.652,8.413,47.663,8.403,47.688,8.436,47.731,8.51,47.767,8.573,47.776,8.618,47.766,8.728,47.7,8.793,47.717,8.831,47.704,8.881,47.656,9.183,47.671,9.524,47.524];
const CH_IN=0.6,CH_OUT=0.4,CH_ZIN=9,CH_ZOUT=8.5;
const chBB=(()=>{let a=90,b=-90,c=180,d=-180;for(let i=0;i<CHR.length;i+=2){c=Math.min(c,CHR[i]);d=Math.max(d,CHR[i]);a=Math.min(a,CHR[i+1]);b=Math.max(b,CHR[i+1])}return[a,b,c,d]})();
function chIn(lon,lat){if(lat<chBB[0]||lat>chBB[1]||lon<chBB[2]||lon>chBB[3])return false;let r=false;for(let i=0,j=CHR.length-2;i<CHR.length;j=i,i+=2){const xi=CHR[i],yi=CHR[i+1],xj=CHR[j],yj=CHR[j+1];if((yi>lat)!==(yj>lat)&&lon<(xj-xi)*(lat-yi)/(yj-yi)+xi)r=!r}return r}
MD.chIn=chIn;
const AUTO={auto:{n:'Automatisch'},autosat:{n:'Satellit automatisch'}};
{let b0=null;try{b0=localStorage.getItem('bwBase')}catch(e){}
  MD.baseSet=!!(b0&&TILE[b0]);MD.pick=MD.baseSet?b0:(b0==='autosat'?'autosat':'auto');MD.auto=MD.baseSet?0:(MD.pick==='autosat'?'sat':'map');MD.noCH=false;
  MD.base=MD.baseSet?b0:'topo'}
if(typeof Image==='undefined'){MD.base='vec';MD.auto=0}
const MT={key:'',wait:false};MD.MT=MT;
/* Karte ausserhalb der Schweiz im Automatik-Betrieb: MapTiler, solange ein Schlüssel da ist oder noch unterwegs, sonst OpenTopoMap bzw. Sentinel-2 */
const autoOut=()=>(MT.key||MT.wait)?(MD.auto==='sat'?'mtsat':'mt'):(MD.auto==='sat'?'sat':'topo');
const mtCut=u=>String(u||'').replace(/([?&])key=[^&#]*/g,'$1key=…');MD.mtCut=mtCut;
/* Schlüssel übernehmen (leer = keiner): ohne Schlüssel zurück auf OpenTopoMap bzw. Sentinel-2 – nur für diese Sitzung, die Wahl im Browser bleibt */
function mtSet(k){k=typeof k==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(k)?k:'';MT.wait=false;if(k)MT.key=k;
  if(MD.auto)MD.base=autoOut();
  else if(!MT.key&&TILE[MD.base]&&TILE[MD.base].mt)MD.base=MD.base==='mtsat'?'sat':'topo';MD.maps.forEach(m=>m._baseUi&&m._baseUi());MD.redraw()}
MD.mtSet=mtSet;
/* Seiten ohne Konto (geteilte Fahrt, share.html): kein Schlüsselabruf – dort nur Kacheln ohne Schlüssel (Landeskarte in der Schweiz, sonst OpenTopoMap/Sentinel-2) */
const NOACCT=typeof location!=='undefined'&&/^\/share(\.html)?$/.test(location.pathname||'');
if(!NOACCT&&MD.base!=='vec'&&typeof fetch==='function'&&typeof location!=='undefined'&&/^https?:$/.test(location.protocol)){
  MT.wait=true;if(MD.auto)MD.base=autoOut();
  /* höchstens 4 s warten (so lange zeigt die Karte nur den Hintergrund, damit keine zweite Kachelquelle umsonst lädt) */
  const to=setTimeout(()=>{if(MT.wait)mtSet('')},4000);
  fetch('/api/maptiler',{cache:'no-store',credentials:'same-origin'}).then(r=>r.ok?r.json():null).then(j=>{clearTimeout(to);mtSet(j&&j.key)}).catch(()=>{clearTimeout(to);mtSet('')})}
else if(MD.auto)MD.base=autoOut();
else if(TILE[MD.base]&&TILE[MD.base].mt)MD.base=MD.base==='mtsat'?'sat':'topo';
/* Berge über den Kartenkacheln (Wunsch David 27.12.2026: «Mir fehlen die Berge, die Konturen»): MapTiler und OpenStreetMap zeigen in der Übersicht kaum Relief.
   Eigene Höhen aus berge/ (tools/berge.js, Copernicus DEM, 1/80°, Blöcke 5°×5°, nur die sichtbaren) – NUR Anzeige, die Rechnungen lesen B.DEM. Ausserhalb Europas bleibt die Karte wie bisher. */
const BG={p:null,I:null,m:new Map(),busy:new Set()};
const bgIdx=()=>BG.p||(BG.p=fetch('berge/index.json').then(r=>r.ok?r.json():null).then(j=>{if(j&&Array.isArray(j.t)&&j.n===400&&j.d===80){BG.I=new Set(j.t);MD.maps.forEach(m=>{m._bg=null});MD.redraw()}}).catch(()=>{setTimeout(()=>{BG.p=null},60000)}));
async function bgBlock(id){if(BG.m.has(id)||BG.busy.has(id)||typeof DecompressionStream==='undefined')return;BG.busy.add(id);
  try{const r=await fetch('berge/'+id+'.bin');if(!r.ok)throw 0;const b=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),z=new Int16Array(b),N=400;if(z.length!==N*N)throw 0;
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=y*N+x;z[i]+=(x?z[i-1]:0)+(y?z[i-N]:0)-(x&&y?z[i-N-1]:0)}BG.m.set(id,z);if(BG.m.size>24)BG.m.delete(BG.m.keys().next().value);MD.maps.forEach(m=>{m._bg=null});MD.redraw()}
  catch(e){BG.m.set(id,null)/* fehlt oder offline: nächster Versuch nach 1 min */;setTimeout(()=>{if(BG.m.get(id)===null)BG.m.delete(id)},60000)}finally{BG.busy.delete(id)}}
let sOk=0,sFail=0;
function tileImg(url,mt){let t=TC.get(url);if(t)return t;t={img:new Image(),ok:false,bad:false};TC.set(url,t);if(TC.size>(window.matchMedia&&matchMedia('(pointer:coarse)').matches?240:900)){const k0=TC.keys().next().value;TC.delete(k0)}
  t.img.crossOrigin='anonymous';const sw=!mt&&/geo\.admin\.ch/.test(url);t.img.onload=()=>{t.ok=true;if(mt)mOk++;else{tOk++;if(sw)sOk++}MD.redraw()};
  /* MapTiler nicht erreichbar oder Schlüssel abgelehnt: auf OpenTopoMap bzw. Sentinel-2 wechseln (Meldung ohne Adresse – dort stünde der Schlüssel) */
  t.img.onerror=()=>{t.bad=true;if(mt){mFail++;if(mFail>=6&&mOk===0&&TILE[MD.base]&&TILE[MD.base].mt){MD.base=MD.base==='mtsat'?'sat':'topo';MD.tileErr='MapTiler-Karte nicht erreichbar – '+TILE[MD.base].n+' aktiv.';MD.maps.forEach(m=>m._baseUi&&m._baseUi());MD.redraw()}return}
    /* Automatik: swisstopo nicht erreichbar → ohne Landeskarte weiter (MapTiler bzw. OpenTopoMap), nicht gleich Vektorkarte */
    if(sw&&MD.auto){if(!MD.noCH&&++sFail>=6&&sOk===0){MD.noCH=true;MD.tileErr='Landeskarte swisstopo nicht erreichbar – '+TILE[MD.base].n+' aktiv.';MD.maps.forEach(m=>{m._ck='';m._baseUi&&m._baseUi()});MD.redraw()}return}
    tFail++;if(tFail>=8&&tOk===0&&MD.base!=='vec'){MD.base='vec';MD.tileErr='Kartenkacheln nicht erreichbar – Vektorkarte aktiv.';MD.maps.forEach(m=>m._baseUi&&m._baseUi());MD.redraw()}};
  t.img.src=url;return t}
MD.setTiles=b=>{const A=b==='auto'||b==='autosat';if(!A&&(!TILE[b]||(TILE[b].mt&&!MT.key)))return;MD.pick=b;MD.baseSet=!A;MD.auto=A?(b==='auto'?'map':'sat'):0;MD.base=A?autoOut():b;MD.noCH=false;sFail=0;MD.tileErr='';tFail=0;mFail=0;MD.maps.forEach(m=>{m._ck='';m._ch=false});try{localStorage.setItem('bwBase',b)}catch(e){}MD.maps.forEach(m=>m._baseUi&&m._baseUi());MD.redraw()};
/* Auswahl der Grundkarte: MapTiler-Einträge nur mit Schlüssel */
/* Platzhalter, solange der Schlüssel noch unterwegs ist: nur Hintergrund, keine Kacheln, keine grossen Vektordaten */
const MTW={wait:1};
const baseKeys=()=>['auto','autosat'].concat(Object.keys(TILE).filter(k=>!TILE[k].mt||MT.key));
const baseOpts=()=>baseKeys().map(k=>'<option value="'+k+'">'+(AUTO[k]||TILE[k]).n+'</option>').join('');
MD.TILE=TILE;
const LAYERS=[
 ['range',0,'fill','rgba(140,120,70,.09)','rgba(200,170,120,.08)'],['urban',0,'fill','rgba(200,125,115,.30)'],['resid',1500,'fill','rgba(205,170,160,.45)'],['forest',1500,'fill','rgba(96,150,84,.38)'],['glacier',0,'fill','rgba(235,245,255,.75)'],
 ['lake',0,'fill','#9cc9ea','#5d93bd'],['water',1500,'fill','#9cc9ea'],
 ['ditch',9000,'line','#6fa8d6',0.7],['stream',1500,'line','#5f9fd2',0.9],['rivEU2',250,'line','#6aa3d4',0.8],['rivEU1',60,'line','#5a98cc',1.0],['riverNE',0,'line','#4f8fc6',1.3],['riv',300,'line','#4f8fc6',1.5],
 ['border',0,'border','#b3261e',1.5],
 ['track',9000,'dash','#8a6f52',0.9],['road3',5000,'line','#ffffff',1.4,'#8d8d8d'],['road2',1500,'line','#fffbe0',1.8,'#9a8f6a'],['roadEU3',130,'line','#c9b48f',0.8],['roadEU2',50,'line','#e6b45a',1.2],['pr',150,'line','#f7d36b',2.0,'#a8842c'],['roadEU1',18,'line','#d8602f',2.0],['mw',18,'line','#e8683a',2.6,'#9c3d1c'],
 ['rail',250,'rail','#3a3a3a',1.3],['bld',9000,'fill','rgba(120,100,95,.75)'],
 ['powmin',2500,'power','#9c27b0',0.9],['pow',450,'power','#c2185b',1.4]
];

/* Ebenen, die jeder für sich ein- und ausblendet (gilt für alle Karten, im Browser gespeichert) */
const LGRP={land:['range','urban','resid','forest','glacier','bld'],water:['lake','water','ditch','stream','rivEU2','rivEU1','riverNE','riv'],border:['border'],road:['track','road3','road2','roadEU3','roadEU2','pr','roadEU1','mw'],rail:['rail'],power:['powmin','pow']};
const LKEY={};for(const g in LGRP)for(const k of LGRP[g])LKEY[k]=g;
const LIC={air:'<path d="M4 18 12 4l8 14z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 13h8" stroke="currentColor" stroke-width="1.6"/>',
  route:'<path d="M4 19c4-1 4-8 8-8s4 5 8-6" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2"/>',mark:'<path d="M12 21s6-6 6-11a6 6 0 0 0-12 0c0 5 6 11 6 11z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="10" r="2" fill="currentColor"/>',
  stn:'<path d="M12 21V8M12 8l6 2-6 2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="21" r="1.5" fill="currentColor"/>',wx:'<path d="M6 16h11a4 4 0 0 0 0-8 5 5 0 0 0-9.500-1.500A4 4 0 0 0 6 16z" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  relief:'<path d="M2 19 9 8l4 6 3-4 6 9z" fill="none" stroke="currentColor" stroke-width="1.8"/>',land:'<path d="M12 3 6 13h4l-3 5h10l-3-5h4z" fill="none" stroke="currentColor" stroke-width="1.6"/>',water:'<path d="M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  road:'<path d="M9 3 6 21M15 3l3 18M12 5v3M12 11v3M12 17v3" fill="none" stroke="currentColor" stroke-width="1.8"/>',rail:'<path d="M8 3v18M16 3v18M8 7h8M8 12h8M8 17h8" fill="none" stroke="currentColor" stroke-width="1.6"/>',power:'<path d="M12 3 7 21M12 3l5 18M8 9h8M6 15h12" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M13 2l-3 5h3l-2 4" fill="none" stroke="currentColor" stroke-width="1.2"/>',
  border:'<path d="M3 12h3M9 12h2M14 12h3M20 12h1" stroke="currentColor" stroke-width="2.2"/>',nofly:'<path d="M4 4h16v16H4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="4 2"/><path d="M4 20 20 4" stroke="currentColor" stroke-width="1.8"/>',grid:'<path d="M3 8h18M3 16h18M8 3v18M16 3v18" stroke="currentColor" stroke-width="1.3"/>'};
const LDEF=[['air','Lufträume','Kontrollzonen, Sperr- und Gefahrengebiete (openAIP)'],['route','Fahrwege','Berechnete Trajektorien und Spuren'],['mark','Punkte','Startplätze, Landungen und Markierungen'],['stn','Messstationen','Wind an den Messstationen'],['wx','Wetter-Ebenen','Radar, Wolken, Windpfeile, Isobaren und Farbflächen'],
  ['relief','Relief','Bergschatten und Höhenlinien'],['land','Siedlung & Wald','Siedlungen, Wald, Gletscher, Gebäude'],['water','Gewässer','Seen und Flüsse'],['road','Strassen','Autobahn bis Feldweg'],['rail','Bahn','Eisenbahnlinien'],['power','Stromleitungen','Hochspannungs- und Mittelspannungsleitungen'],['border','Landesgrenzen','Staatsgrenzen'],['nofly','Red PZ','Gordon-Bennett-Sperrgebiet (Fläche und Grenzlinien, nur Gasballon-Karte)'],['grid','Gitternetz','Längen- und Breitengrade']];
MD.lay=(()=>{try{return JSON.parse(localStorage.getItem('bwLay')||'{}')||{}}catch(e){return{}}})();
const LON=k=>MD.lay[k]!==false;
MD.setLay=(k,on)=>{MD.lay[k]=!!on;try{localStorage.setItem('bwLay',JSON.stringify(MD.lay))}catch(e){}MD.maps.forEach(m=>{m._reliefKey='';m._layUi&&m._layUi()});MD.redraw()};
class VMap{
  constructor(host,opt){
    this.opt=opt||{};this.host=host;host.classList.add('vmap');
    host.innerHTML='<canvas></canvas><div class="vm-ctl"><button type="button" class="vm-big" title="Karte vergrössern" aria-label="Karte vergrössern"></button><button type="button" class="vm-full" title="Vollbild" aria-label="Vollbild" hidden></button><button data-lay="1" class="vm-layb" title="Ebenen ein- und ausblenden" aria-label="Ebenen" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 8l10 5 10-5z" fill="currentColor" opacity=".85"/><path d="m2 12 10 5 10-5M2 16l10 5 10-5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></button><button data-z="i" title="Hineinzoomen" aria-label="Hineinzoomen">+</button><button data-z="o" title="Herauszoomen" aria-label="Herauszoomen">−</button><button data-z="r" title="Auf Inhalt zurücksetzen" aria-label="Zurücksetzen">⟲</button></div><div class="vm-stat"></div><div class="vm-hint" hidden></div><div class="vm-tip" hidden></div><select class="vm-base" title="Grundkarte" aria-label="Grundkarte">'+baseOpts()+'</select><div class="vm-terr" hidden></div><div class="vm-att"><span class="vm-tatt"></span><span class="vm-osm">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OSM</a> · </span><a href="#" class="vm-srcl">Quellen</a><span class="vm-srcx" hidden><br>© OpenStreetMap-Mitwirkende (ODbL) · Natural Earth · Relief: Open-Meteo (ICON-Modellgelände, Copernicus DEM) · Höhendaten: <a href="https://viewfinderpanoramas.org/dem3.html" target="_blank" rel="noopener">viewfinderpanoramas.org (Jonathan de Ferranti)</a> · Luftraum: openAIP (CC BY-NC 4.0)</span></div>';
    {const a=host.querySelector('.vm-srcl');if(a)a.onclick=e=>{e.preventDefault();e.stopPropagation();const x=host.querySelector('.vm-srcx');x.hidden=!x.hidden;a.textContent=x.hidden?'Quellen':'schliessen'}}
    {const sb=host.querySelector('.vm-base');if(sb){sb.value=MD.pick;sb.onchange=()=>MD.setTiles(sb.value);for(const ev of['pointerdown','mousedown','touchstart','wheel','dblclick','click'])sb.addEventListener(ev,e=>e.stopPropagation())}}
    this._extra=[];if(typeof host.appendChild==='function'&&host.querySelector('.vm-layb')){const pn=document.createElement('div');pn.className='vm-lay';pn.hidden=true;host.appendChild(pn);this._lay=pn;const lb=host.querySelector('.vm-layb');
      for(const ev of['pointerdown','mousedown','touchstart','wheel','dblclick','click'])pn.addEventListener(ev,e=>e.stopPropagation());
      lb.addEventListener('pointerdown',e=>e.stopPropagation());lb.onclick=e=>{e.preventDefault();e.stopPropagation();pn.hidden=!pn.hidden;lb.setAttribute('aria-expanded',pn.hidden?'false':'true');if(!pn.hidden)this._layUi()};
      pn.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset)return;if(t.dataset.lk)MD.setLay(t.dataset.lk,t.checked);else if(t.dataset.lx!=null){const it=this._extra[+t.dataset.lx];if(it)try{it.set(t.checked)}catch(err){}}})}
    this._bigUi();
    this.cv=host.querySelector('canvas');this.cx=this.cv.getContext('2d');this.stat=host.querySelector('.vm-stat');this.tip=host.querySelector('.vm-tip');this.pin=null;
    this.bar=document.createElement('div');this.bar.className='vm-bar';this.bar.innerHTML='<button class="vm-more" hidden></button><span class="vm-info note">Antippen: Gelände und Lufträume am Punkt</span>';
    host.after(this.bar);this.more=this.bar.querySelector('.vm-more');this.info=this.bar.querySelector('.vm-info');
    this.c={lat:46.6,lon:8.2};this.s=150;this.ov={lines:[],marks:[]};this.W=600;this.H=400;this._reliefKey='';this.fitB=null;
    MD.maps.add(this);this._bind();
    if(window.ResizeObserver)new ResizeObserver(()=>this.resize()).observe(host);
    if(window.matchMedia){const mq=matchMedia('(prefers-color-scheme: dark)'),fn=()=>{this._reliefKey='';this.draw()};if(mq.addEventListener)mq.addEventListener('change',fn);else if(mq.addListener)mq.addListener(fn)}
    this.resize();this._baseUi();
  }
  resize(){const r=this.host.getBoundingClientRect();if(r.width<10||r.height<10)return;const d=Math.min(Math.max(window.devicePixelRatio||1,1.5),3);this.W=r.width;this.H=r.height;this.dpr=d;this.cv.width=Math.round(r.width*d);this.cv.height=Math.round(r.height*d);
    if(this._pendFit){const b=this._pendFit;this._pendFit=null;this.fit(b)}else this.draw();this._settle()}
  /* Karte gross ansehen (David 26.12.2026): der erste Knopf füllt das Fenster, dort erscheint zusätzlich «Vollbild» (ganzer Bildschirm, wo das Gerät es kann).
     Die Karte bleibt an ihrem Platz im Dokument und kommt nur in die oberste Ebene (popover) – so laufen Auswahl, Ebenen und Rechnung unverändert weiter. */
  _bigUi(){const h=this.host,b=h.querySelector&&h.querySelector('.vm-big'),f=h.querySelector&&h.querySelector('.vm-full');if(!b||!b.addEventListener||!h.classList||!h.setAttribute)return;
    const I={up:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',dn:'<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',fs:'<rect x="3" y="5" width="18" height="12" rx="1.5"/><path d="M9 21h6M12 17v4"/>'},ic=k=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">'+I[k]+'</svg>',tr=s=>window.BWT?window.BWT(s):s;
    b.innerHTML=ic('up');if(f)f.innerHTML=ic('fs');
    for(const x of[b,f])if(x)x.addEventListener('pointerdown',e=>e.stopPropagation());
    b.onclick=e=>{e.preventDefault();e.stopPropagation();this.big(!this._big)};
    if(f)f.onclick=e=>{e.preventDefault();e.stopPropagation();try{if(document.fullscreenElement)document.exitFullscreen();else{const p=h.requestFullscreen();if(p&&p.catch)p.catch(()=>{})}}catch(x){}};
    this._bigIc=on=>{const t=tr(on?'Karte verkleinern':'Karte vergrössern');b.innerHTML=ic(on?'dn':'up');b.title=t;b.setAttribute('aria-label',t);b.setAttribute('aria-pressed',on?'true':'false');if(f)f.hidden=!(on&&document.fullscreenEnabled&&h.requestFullscreen)}}
  big(on){const h=this.host;on=!!on;if(on===!!this._big||!this._bigIc)return;this._big=on;
    if(on){if(VMap.cur&&VMap.cur!==this)VMap.cur.big(false);VMap.cur=this;const r=h.getBoundingClientRect(),ph=document.createElement('div');ph.className='vm-ph';ph.style.height=r.height+'px';h.after(ph);this._ph=ph;h.classList.add('vm-isbig');
      try{if(h.showPopover){h.setAttribute('popover','manual');h.showPopover()}}catch(e){}
      document.documentElement.style.overflow='hidden';this._esc=e=>{if(e.key==='Escape'&&!document.fullscreenElement){e.preventDefault();e.stopPropagation();this.big(false)}};document.addEventListener('keydown',this._esc,true)}
    else{if(VMap.cur===this)VMap.cur=null;try{if(document.fullscreenElement===h)document.exitFullscreen()}catch(e){}try{if(h.hidePopover&&h.hasAttribute('popover'))h.hidePopover()}catch(e){}h.removeAttribute('popover');h.classList.remove('vm-isbig');if(this._ph){this._ph.remove();this._ph=null}document.documentElement.style.overflow='';document.removeEventListener('keydown',this._esc,true)}
    this._bigIc(on);const c=this.c,s=this.s,w=this.W,hh=this.H;this.resize();/* Ausschnitt mitnehmen: gleicher Mittelpunkt, Inhalt wächst mit */if(w>50&&this.W>50&&this.H>50){this.c=c;this.s=clamp(s*Math.min(this.W/w,this.H/hh),8,60000);this.draw();this._settle()}
    if(this.onBig)try{this.onBig(on)}catch(e){}}
  /* Projektion */
  /* Kacheln einer Vorlage zeichnen (Grundkarte oder Wetter-Overlay); zmax begrenzt, darüber wird vergrössert */
  _tiles(T,alpha){const cx=this.cx,W=this.W,H=this.H,s=this.s,z=clamp(Math.round(Math.log2(s*(T.lo?1:Math.min(this.dpr||1,2))*360/256)),1,T.max||18),n=2**z,sz=360/n*s,v=this.bounds(),cy=my(this.c.lat);
    const x0=Math.floor((v.minLon+180)/360*n),x1=Math.floor((v.maxLon+180)/360*n),y0=Math.max(0,Math.floor((180-my(Math.min(85,v.maxLat)))/360*n)),y1=Math.min(n-1,Math.floor((180-my(Math.max(-85,v.minLat)))/360*n));
    if((x1-x0+1)*(y1-y0+1)>120)return;const U=T.ud&&dark()?T.ud:T.u;if(alpha!=null)cx.globalAlpha=alpha;cx.imageSmoothingEnabled=true;cx.imageSmoothingQuality='high';
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const xx=((x%n)+n)%n,url=U.replace('{s}',T.sub?T.sub[(xx+y)%T.sub.length]:'').replace('{z}',z).replace('{x}',xx).replace('{y}',y).replace('{k}',MT.key),t=tileImg(url,T.mt);
      const px=this.X(x/n*360-180),py=(cy-(180-y/n*360))*s+H/2;if(t.ok)cx.drawImage(t.img,Math.floor(px),Math.floor(py),Math.ceil(sz)+1,Math.ceil(sz)+1)}
    cx.globalAlpha=1}
  /* Anteil der sichtbaren Fläche innerhalb der Schweiz (Raster 20×14 über die Bildfläche, gleiche Bildpunkt-Flächen) */
  _chShare(){const nx=20,ny=14;let n=0;for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const p=this.inv((i+.5)/nx*this.W,(j+.5)/ny*this.H);if(chIn(p.lon,p.lat))n++}return n/(nx*ny)}
  /* Grundkarte dieser Ansicht: Wahl des Nutzers, sonst Automatik mit Hysterese (Schweiz ab >60 % und Zoom ≥9, zurück erst bei <40 % oder Zoom <8,5) */
  _eff(){if(!MD.auto)return MD.base;const o=MD.base;if(MD.noCH||!(o==='mt'||o==='topo'||o==='mtsat'||o==='sat'))return o;const sat=MD.auto==='sat';if(!sat&&dark())return o;
    if(this.W<50||this.H<50)return this._ch?(sat?'swissimg':'swiss'):o;
    const k=this.c.lat+'|'+this.c.lon+'|'+this.s+'|'+this.W+'|'+this.H;
    if(k!==this._ck){this._ck=k;const z=Math.log2(this.s*360/256);let ch=!!this._ch;if(z<(ch?CH_ZOUT:CH_ZIN))ch=false;else{const f=this._chShare();ch=ch?f>CH_OUT:f>CH_IN}this._ch=ch}
    return this._ch?(sat?'swissimg':'swiss'):o}
  _baseUi(){const sel=this.host.querySelector('.vm-base');if(sel){if(sel.options&&sel.options.length!==baseKeys().length)sel.innerHTML=baseOpts();if(sel.value!==MD.pick)sel.value=MD.pick;const cur=this._bk||MD.base;for(const op of sel.options||[]){const k=op.value,t=AUTO[k]?AUTO[k].n+(k===MD.pick&&TILE[cur]?': '+TILE[cur].sh:''):null;if(t&&op.textContent!==t)op.textContent=t}}
    const bk=this._bk||MD.base,a=this.host.querySelector('.vm-tatt');if(a){const T=TILE[bk];if(T&&T.atth)a.innerHTML=T.atth;else a.textContent=T&&T.att?T.att+' · ':''}const o=this.host.querySelector('.vm-osm');if(o){const T=TILE[bk];o.hidden=!!(T&&(T.atth||T.noosm))}const e=this.host.querySelector('.vm-terr');if(e){e.textContent=MD.tileErr||'';e.hidden=!MD.tileErr}}
  X(lon){return(lon-this.c.lon)*this.s+this.W/2}
  Yq(y){return(this._cy-y)*this.s+this.H/2}
  Y(lat){return(my(this.c.lat)-my(lat))*this.s+this.H/2}
  inv(x,y){return{lat:imy(my(this.c.lat)-(y-this.H/2)/this.s),lon:this.c.lon+(x-this.W/2)/this.s}}
  bounds(){const a=this.inv(0,this.H),b=this.inv(this.W,0);return{minLat:a.lat,maxLat:b.lat,minLon:a.lon,maxLon:b.lon}}
  fit(b,keep){
    if(!b)return;this.fitB=b;if(this.W<50||this.host.offsetParent===null){this._pendFit=b;return}
    const w=Math.max(b.maxLon-b.minLon,1e-4),h=Math.max(my(b.maxLat)-my(b.minLat),1e-4);
    this.s=clamp(Math.min(this.W/w,this.H/h)*0.9,8,60000);this.c={lat:imy((my(b.maxLat)+my(b.minLat))/2),lon:(b.minLon+b.maxLon)/2};this.draw();this._settle();
  }
  /* Inhalt setzen; neu einpassen nur, wenn sich fitKey ändert oder der Inhalt nicht mehr sichtbar wäre */
  /* zusätzliche Ebenen einer Karte (z. B. Wetterkarte): [{k,label,tip,icon,get(),set(on)}] */
  addLayers(items){this._extra=items||[];if(this._lay&&!this._lay.hidden)this._layUi()}
  _layUi(){const pn=this._lay;if(!pn||pn.hidden)return;const row=(attr,on,ic,lab,tip)=>'<label class="vm-lr" title="'+tip.replace(/"/g,'&quot;')+'"><svg viewBox="0 0 24 24" aria-hidden="true">'+ic+'</svg><span><b>'+lab+'</b><small>'+tip+'</small></span><input type="checkbox" '+attr+(on?' checked':'')+'><i></i></label>';
    let h='<div class="vm-lh">Ebenen<button type="button" class="vm-lc" aria-label="schliessen">×</button></div>';
    if(this._extra.length)h+='<div class="vm-lg">Wetter</div>'+this._extra.map((it,i)=>row('data-lx="'+i+'"',!!it.get(),it.icon||LIC.wx,it.label,it.tip||'')).join('');
    h+='<div class="vm-lg">Karte</div>'+LDEF.filter(d=>!(d[0]==='wx'&&this._extra.length)&&(d[0]!=='nofly'||this.nofly)).map(d=>row('data-lk="'+d[0]+'"',LON(d[0]),LIC[d[0]]||'',d[1],d[2])).join('');
    pn.innerHTML=h;pn.querySelector('.vm-lc').onclick=e=>{e.stopPropagation();pn.hidden=true;const lb=this.host.querySelector('.vm-layb');if(lb)lb.setAttribute('aria-expanded','false')}}
  setOverlay(ov,bounds,fitKey){if(ov&&window.BWT&&window.BWI&&window.BWI.lang!=='de'){for(const l of ov.lines||[])if(l.label&&!l.__t){l.label=window.BWT(l.label);l.__t=1}for(const k of ov.marks||[])if(k.label&&!k.__t){k.label=window.BWT(k.label);k.__t=1}}
    this.ov=ov||{lines:[],marks:[]};if(window.BWKW)try{window.BWKW.onOverlay(this)}catch(e){}
    if(bounds){const v=this.bounds(),out=bounds.minLat<v.minLat||bounds.maxLat>v.maxLat||bounds.minLon<v.minLon||bounds.maxLon>v.maxLon;
      /* David 31.12.2026: der Ausschnitt folgt der Trajektorie in beide Richtungen – wird sie (z. B. mit dem Höhenregler) deutlich kleiner als der Ausschnitt, zoomt die Karte hinein.
         Nur wenn sich der Inhalt wirklich geändert hat, damit ein von Hand gewählter Ausschnitt beim blossen Neuzeichnen bleibt. */
      const bk=[bounds.minLat,bounds.maxLat,bounds.minLon,bounds.maxLon].map(x=>(+x).toFixed(4)).join(','),chg=bk!==this._bKey;this._bKey=bk;
      const fw=(bounds.maxLon-bounds.minLon)/Math.max(v.maxLon-v.minLon,1e-9),fh=(my(bounds.maxLat)-my(bounds.minLat))/Math.max(my(v.maxLat)-my(v.minLat),1e-9),small=chg&&Math.max(fw,fh)<0.45;
      if(fitKey!==this._fitKey||out||small||this._pendFit){this._fitKey=fitKey;this.fit(bounds);return}this.fitB=bounds}
    this.draw();
  }
  zoomAt(px,py,f){const p=this.inv(px,py),ns=clamp(this.s*f,8,60000);this.s=ns;this.c={lat:imy(my(p.lat)+(py-this.H/2)/ns),lon:p.lon-(px-this.W/2)/ns};
    this.c.lat=clamp(this.c.lat,33,65);this.c.lon=clamp(this.c.lon,-14,36);this.draw();this._settle()}
  _bind(){
    const cv=this.cv,pts=new Map();let drag=null,pinch=null,moved=0;
    const pos=e=>{const r=cv.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
    /* Scrollen der Seite hat Vorrang: Mausrad zoomt nur mit Strg/⌘ (Trackpad-Pinch sendet Strg) oder nachdem in die Karte geklickt wurde */
    const hint=this.host.querySelector('.vm-hint');let hintT=0;
    const showHint=txt=>{hint.textContent=txt;hint.hidden=false;hint.classList.add('on');clearTimeout(hintT);hintT=setTimeout(()=>{hint.classList.remove('on');setTimeout(()=>{if(!hint.classList.contains('on'))hint.hidden=true},300)},1400)};
    const mac=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent||'');
    cv.addEventListener('wheel',e=>{
      if(!(e.ctrlKey||e.metaKey||this.active)){showHint((mac?'⌘':'Strg')+' + Mausrad zum Zoomen – oder einmal in die Karte klicken');return}
      e.preventDefault();const p=pos(e);this.zoomAt(p[0],p[1],Math.exp(-clamp(e.deltaY,-240,240)*0.0022))},{passive:false});
    cv.addEventListener('pointerleave',()=>{this.active=false;this.host.classList.remove('vm-active')});
    /* Touch: ein Finger scrollt die Seite, zwei Finger verschieben und zoomen die Karte, kurzes Tippen = Details */
    let tc=null,tap=null;
    const tpos=t=>{const r=cv.getBoundingClientRect();return[t.clientX-r.left,t.clientY-r.top]};
    const two=e=>{const a=tpos(e.touches[0]),b=tpos(e.touches[1]);return{m:[(a[0]+b[0])/2,(a[1]+b[1])/2],d:Math.hypot(a[0]-b[0],a[1]-b[1])}};
    cv.addEventListener('touchstart',e=>{if(e.touches.length===1&&this.onRouteGrab){const p0=tpos(e.touches[0]),h0=this._hitAt(p0[0],p0[1]),g0=h0&&h0.k==='pt'?this._tryGrab(h0):null;if(g0){e.preventDefault();this._tg={g:g0,y0:e.touches[0].clientY};tap=null;return}}
      if(e.touches.length>=2){e.preventDefault();tc=two(e);tap=null;this.tip.hidden=true}else{tap={p:tpos(e.touches[0]),t:Date.now()}}},{passive:false});
    cv.addEventListener('touchmove',e=>{
      if(this._tg){if(e.cancelable)e.preventDefault();this._tg.g.move(e.touches[0].clientY-this._tg.y0);return}
      if(e.touches.length>=2&&tc){if(e.cancelable)e.preventDefault();const n=two(e);
        if(tc.d>5&&n.d>5)this.zoomAt(n.m[0],n.m[1],n.d/tc.d);
        const dx=n.m[0]-tc.m[0],dy=n.m[1]-tc.m[1];if(dx||dy){this.c={lat:clamp(imy(my(this.c.lat)+dy/this.s),33,65),lon:clamp(this.c.lon-dx/this.s,-14,36)};this.draw();this._settle()}
        tc=n;return}
      if(tap){const p=tpos(e.touches[0]);if(Math.hypot(p[0]-tap.p[0],p[1]-tap.p[1])>10){tap=null;showHint('Karte mit zwei Fingern verschieben und zoomen')}}},{passive:false});
    cv.addEventListener('touchend',e=>{if(this._tg){const g=this._tg.g;this._tg=null;try{g.up()}catch(x){}return}if(e.touches.length<2)tc=null;if(tap&&!e.touches.length){if(Date.now()-tap.t<400)this._click(tap.p);tap=null}});
    cv.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')return;this.active=true;this.host.classList.add('vm-active');pts.set(e.pointerId,pos(e));try{cv.setPointerCapture(e.pointerId)}catch(_){}
      if(pts.size===1&&this.onRouteGrab&&!this._grab){const p0=pos(e),h0=this._hitAt(p0[0],p0[1]),g0=h0&&h0.k==='pt'?this._tryGrab(h0):null;if(g0){this._grab={g:g0,y0:e.clientY};drag=null;moved=99;return}}
      if(pts.size===1){drag={p:pos(e),c:Object.assign({},this.c)};moved=0}else if(pts.size===2){const a=[...pts.values()];pinch=Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]);drag=null;moved=99}});
    cv.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId)&&e.pointerType!=='touch'&&!this.pin&&!this._grab&&!this._tg){const p=pos(e);this._showTip(this._hitAt(p[0],p[1]),p,false)}});
    cv.addEventListener('pointerleave',()=>{if(!this.pin)this.tip.hidden=true});
    this.tip.addEventListener('click',e=>{if(e.target.closest('[data-x]')){this.pin=null;this.tip.hidden=true}});
    cv.addEventListener('pointermove',e=>{if(this._grab){this._grab.g.move(e.clientY-this._grab.y0);return}if(e.pointerType==='touch'||!pts.has(e.pointerId))return;const p=pos(e);pts.set(e.pointerId,p);
      if(pinch&&pts.size===2){const a=[...pts.values()],d=Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]);if(d>5&&pinch>5)this.zoomAt((a[0][0]+a[1][0])/2,(a[0][1]+a[1][1])/2,d/pinch);pinch=d}
      else if(drag){const dx=p[0]-drag.p[0],dy=p[1]-drag.p[1];moved=Math.max(moved,Math.hypot(dx,dy));if(moved>3){this.c={lat:clamp(imy(my(drag.c.lat)+dy/this.s),33,65),lon:clamp(drag.c.lon-dx/this.s,-14,36)};this.draw();this._settle()}}});
    const up=e=>{const had=pts.has(e.pointerId);pts.delete(e.pointerId);if(pts.size<2)pinch=null;if(!pts.size){if(had&&drag&&moved<=3&&e.type==='pointerup')this._click(pos(e));drag=null}else if(pts.size===1){drag={p:[...pts.values()][0],c:Object.assign({},this.c)}}};
    const gup=e=>{if(this._grab){const g=this._grab.g;this._grab=null;try{g.up()}catch(x){}}};
    cv.addEventListener('pointerup',e=>{gup();up(e)});cv.addEventListener('pointercancel',e=>{gup();up(e)});
    cv.addEventListener('dblclick',e=>{const p=pos(e);this.zoomAt(p[0],p[1],2)});
    this.host.querySelector('.vm-ctl').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.z==='r'){if(this.fitB)this.fit(this.fitB)}else{/* + und −: um die Trajektorie zoomen, nicht um die zufällige Kartenmitte (David 31.12.2026) */const f=this.fitB;if(f){this.c={lat:imy((my(f.maxLat)+my(f.minLat))/2),lon:(f.minLon+f.maxLon)/2}}this.zoomAt(this.W/2,this.H/2,b.dataset.z==='i'?1.8:1/1.8)}});
    this.more.addEventListener('click',()=>this.details(true));
  }
  /* Mouseover / Antippen: nächste Messstation oder nächster Wegpunkt einer Trajektorie (bis 14 px) */
  _tryGrab(h){try{return this.onRouteGrab(h)||null}catch(e){return null}}
  _hitAt(x,y){
    let best=null,bd=14;const v=this.view?this.view():null;
    if(window.BWKW&&LON('route')){const k=window.BWKW.hit(this,x,y);if(k)return k}
    if(MD.stations&&MD.showSt!==false)for(const st of MD.stations){if(st.wind_mean==null)continue;const sx=this.X(st.lon),sy=this.Y(st.lat);if(sx<-20||sy<-20||sx>this.W+20||sy>this.H+20)continue;const d=Math.hypot(sx-x,sy-y);if(d<bd){bd=d;best={k:'st',st,x:sx,y:sy}}}
    if(best)return best;bd=12;
    for(const l of this.ov.lines||[]){if(l.iso)continue;const p=l.pts||[];for(let i=0;i<p.length;i++){const sx=this.X(p[i].lon),sy=this.Y(p[i].lat),d=Math.hypot(sx-x,sy-y);if(d<bd){bd=d;best={k:'pt',l,i,x:sx,y:sy}}}}
    if(best)return best;bd=14;
    for(const mk of this.ov.marks||[]){if(mk.kind==='hl'||(mk.kind==='dot'&&!mk.pick))continue;const sx=this.X(mk.lon),sy=this.Y(mk.lat),d=Math.hypot(sx-x,sy-y);if(d<bd){bd=d;best={k:'mk',mk,x:sx,y:sy}}}
    return best;
  }
  _tipHtml(h,pinned){
    const es=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),f=(v,n)=>v==null||v!==v?'–':(+v).toFixed(n||0);
    const B=window.B,hm=t=>B&&B.zfmt?B.zfmt(t,{weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+(B.Z.utc?' Z':''):new Date(t).toISOString().slice(11,16)+' Z';
    let s='';
    if(h.k==='st'){const st=h.st,age=Math.round((Date.now()/1000-(st.wind_ts||st.ts||0))/60),sp=st.temp!=null&&st.dewpoint!=null?st.temp-st.dewpoint:null;
      s='<b>'+es(st.name)+'</b> · '+f(st.height)+' m<br>Wind '+(st.wind_mean<2||st.wind_dir==null?'still':'aus '+B.rose(st.wind_dir)+' ('+f(st.wind_dir)+'°)')+' · <b>'+f(st.wind_mean)+' | '+f(st.gust)+' km/h</b><br>'+f(st.temp,1)+' °C · Spread '+f(sp,1)+(sp!=null?B.DC:'')+' · '+f(st.humidity)+' % · QNH '+f(st.qnh)+'<br><span class="vm-dim">gemessen vor '+age+' min</span>'+
        (pinned?'<br><a href="https://ballonfrieden.ch/wetterstationen/#'+encodeURIComponent(st.abbr||'')+'" target="_blank" rel="noopener">Station mit Verlauf öffnen ↗</a>':'<br><span class="vm-dim">Klick: Link zur Station</span>')}
    else if(h.k==='kw')s=window.BWKW.tip(h);
    else if(h.k==='pt'){const p=h.l.pts,q=p[h.i],a=p[Math.max(0,h.i-1)],b=p[Math.min(p.length-1,h.i+1)],tt=o=>o.t!=null?o.t:o.min!=null?o.min*60000:null,dt=tt(b)!=null&&tt(a)!=null?(tt(b)-tt(a))/1000:0;
      let len=0;for(let i=1;i<=h.i;i++)len+=B.dist(p[i-1].lat,p[i-1].lon,p[i].lat,p[i].lon);
      s='<b>'+es(h.l.label||'Trajektorie')+'</b>'+(q.t!=null?'<br>'+hm(q.t):'')+(q.min!=null?'<br>nach '+Math.round(q.min)+' min'+(h.l.t0?' · '+hm(h.l.t0+q.min*60000):''):'')+
        (q.alt!=null?'<br>Höhe '+Math.round(q.alt)+' m MSL'+(q.g!=null?' · '+Math.max(0,Math.round(q.alt-q.g))+' m über Grund':''):'')+
        (dt>0?'<br>Fahrt '+f(B.dist(a.lat,a.lon,b.lat,b.lon)/dt*3600)+' km/h nach '+B.rose(B.bearing(a.lat,a.lon,b.lat,b.lon)):'')+
        '<br>'+f(len,1)+' km ab Start · '+f(B.dist(p[0].lat,p[0].lon,q.lat,q.lon),1)+' km Luftlinie'+(h.l.info?'<br>'+h.l.info:'')+(q.tw?'<br>Gipfelwind '+f(q.tw)+' km/h · Überhöhung verlangt '+f(q.rq)+' m':'')+(q.wn&&q.wn.length?'<br>Zone: '+es(q.wn.join(', ')):'')+
        '<br><span class="vm-dim">'+q.lat.toFixed(4)+'°N '+q.lon.toFixed(4)+'°E'+(function(){const e=B.elev(q.lat,q.lon);return e!=null?' · Gelände ≈ '+Math.round(e)+' m':''})()+'</span>'}
    else{s='<b>'+es(h.mk.label||'')+'</b><br><span class="vm-dim">'+h.mk.lat.toFixed(4)+'°N '+h.mk.lon.toFixed(4)+'°E</span>'+(pinned?'<br><a href="https://www.openstreetmap.org/?mlat='+h.mk.lat.toFixed(5)+'&mlon='+h.mk.lon.toFixed(5)+'#map=14/'+h.mk.lat.toFixed(5)+'/'+h.mk.lon.toFixed(5)+'" target="_blank" rel="noopener">Ort auf OpenStreetMap ↗</a>':'')}
    return(pinned?'<button data-x="1" aria-label="Schliessen" class="vm-x">×</button>':'')+s;
  }
  _showTip(h,p,pinned){
    const t=this.tip;if(!h){if(!pinned)t.hidden=true;return}
    t.innerHTML=this._tipHtml(h,pinned);t.hidden=false;t.classList.toggle('pin',!!pinned);
    const w=t.offsetWidth||220,hh=t.offsetHeight||90;let x=h.x+14,y=h.y+14;if(x+w>this.W-6)x=h.x-w-14;if(y+hh>this.H-6)y=h.y-hh-14;t.style.left=Math.max(4,x)+'px';t.style.top=Math.max(4,y)+'px';
  }
  _click(p){
    if(this.onPick){const q=this.inv(p[0],p[1]),f=this.onPick;this.onPick=null;f(q);return}
    const hit=this._hitAt(p[0],p[1]);if(hit){if(hit.k==='pt'&&this.onLinePick)try{if(this.onLinePick(hit.l)===true)return}catch(e){}if(hit.k==='mk'&&this.onMarkPick)try{if(this.onMarkPick(hit.mk)===true)return}catch(e){}this.pin=hit;this._showTip(hit,p,true);return}
    if(this.pin){this.pin=null;this.tip.hidden=true}
    const q=this.inv(p[0],p[1]),e=B.elev(q.lat,q.lon),zs=((this.opt.eu&&MD.zonesEUall)||MD.zonesAll).filter(z=>q.lat>=z.b[0]&&q.lat<=z.b[1]&&q.lon>=z.b[2]&&q.lon<=z.b[3]&&B.pip(z.pts,q.lat,q.lon));
    const al=(v,agl)=>v>=90000?'unbegrenzt':Math.round(v)+' m'+(agl?' ü. Grund':'');
    this.mark=q;if(this.onMark)try{this.onMark(q)}catch(e){}this.info.textContent=q.lat.toFixed(4)+'°N '+q.lon.toFixed(4)+'°E'+(e!=null?' · Gelände ≈ '+Math.round(e)+' m':'')+' · Lufträume: '+(zs.length?zs.map(z=>z.n+' ['+(z.cl||z.ty)+', '+(flN(z,false)||(z.f?al(z.f,z.fa):'Boden'))+'–'+(flN(z,true)||al(z.c,z.ca))+']').join('; '):'keine in den Daten');
    this.draw();
  }
  _settle(){clearTimeout(this._st);this._st=setTimeout(()=>{this.draw(true);this.details(false)},260)}

  /* ---------- Nachladen: feines Relief + OSM-Details ---------- */
  details(manual){
    if(!MD.loader||this.host.offsetParent===null)return;
    const v=this.bounds(),wv=v.maxLon-v.minLon,sLat=this.s/Math.cos(this.c.lat*R),jobs=[],extra=[];
    const want=(key,fn,auto)=>{if(MD.tiles.has(key)||MD.pend.has(key))return;const f=MD.failed.get(key);if(f&&!manual&&Date.now()-f<120000)return;(auto?jobs:extra).push([key,fn])};
    /* Relief: feiner als das mitgelieferte 2-km-Raster, sobald dieses >14 px je Zelle zeigt */
    if(0.02*sLat>14){let Lw=0;for(let i=B.DEM.FL.length-1;i>=0;i--)if(B.DEM.FL[i]*sLat>=6){Lw=i;break}
      let autoDone=false;
      for(let L=Lw;L>=0;L--){const t0=B.fineTileOf(L,v.minLat,v.minLon),t1=B.fineTileOf(L,v.maxLat,v.maxLon),n=(t1[0]-t0[0]+1)*(t1[1]-t0[1]+1),auto=!autoDone&&n<=6;
        if(!auto&&(L!==Lw||n>24))continue;if(auto)autoDone=true;
        for(let y=t0[0];y<=t1[0];y++)for(let x=t0[1];x<=t1[1];x++){if(B.DEM.fine.has(B.fineKey(L,y,x)))continue;want('dem/'+L+'/'+y+'/'+x,()=>MD.loader.dem(L,y,x),auto)}}}
    /* OSM */
    const lvls=[];if(wv<=0.5)lvls.push('mid');if(wv<=0.13)lvls.push('near');
    for(const lv of lvls){const a=B.osmTile(lv,v.minLat,v.minLon),b=B.osmTile(lv,v.maxLat,v.maxLon),n=(b[0]-a[0]+1)*(b[1]-a[1]+1);if(n>20)continue;
      for(let y=a[0];y<=b[0];y++)for(let x=a[1];x<=b[1];x++){const bx=B.osmBox(lv,y,x);if(!(inCH((bx[0]+bx[2])/2,(bx[1]+bx[3])/2)||inCH(bx[0],bx[1])||inCH(bx[2],bx[3])))continue;
        want('osm/'+lv+'/'+y+'/'+x,()=>MD.loader.osm(lv,y,x).then(d=>({lv,d})),n<=6)}}
    /* Italien / ausserhalb CH: nur auf Knopfdruck, nur sehr kleine Ausschnitte (api.openstreetmap.org) */
    const mid=this.c;let itN=0;
    if(wv<=0.05&&!inCH(mid.lat,mid.lon)){const dl=0.012,dn=0.016,y0=Math.floor(v.minLat/dl),y1=Math.floor(v.maxLat/dl),x0=Math.floor(v.minLon/dn),x1=Math.floor(v.maxLon/dn);
      if((y1-y0+1)*(x1-x0+1)<=9)for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const k='it/'+y+'/'+x;if(MD.tiles.has(k)||MD.pend.has(k))continue;itN++;extra.push([k,()=>MD.loader.osmIt([+(x*dn).toFixed(4),+(y*dl).toFixed(4),+((x+1)*dn).toFixed(4),+((y+1)*dl).toFixed(4)]).then(d=>({lv:'it',d}))])}}
    const run=manual?jobs.concat(extra):(MD.auto?jobs:[]),rest=manual?0:(MD.auto?extra.length:jobs.length+extra.length);
    this.more.hidden=!rest;if(rest)this.more.textContent='Kartendetails für diesen Ausschnitt laden';
    for(const j of run){const key=j[0];MD.pend.set(key,1);MD.setStatus();
      j[1]().then(r=>{MD.pend.delete(key);if(r&&r.d)MD.addTile(key,r.lv,r.d);else MD.tiles.set(key,1);MD.setStatus();MD.redraw(key.startsWith('dem'))})
        .catch(e=>{MD.pend.delete(key);MD.failed.set(key,Date.now());MD.setStatus('Kartendetails nicht ladbar ('+((e&&(e.message||e.code))||'Fehler')+') – Basiskarte bleibt.')})}
  }

  /* ---------- Zeichnen ---------- */
  draw(full){if(this.pin&&this.tip){const h=this.pin,o=h.k==='st'?h.st:h.k==='pt'?h.l.pts[h.i]:h.k==='kw'?h.m:h.mk;if(!o||((h.k==='pt'||h.k==='kw')&&!(this.ov.lines||[]).includes(h.l))){this.pin=null;this.tip.hidden=true}else{h.x=this.X(o.lon);h.y=this.Y(o.lat);this._showTip(h,null,true)}}if(this._raf)return;this._full=this._full||full;this._raf=requestAnimationFrame(()=>{this._raf=0;const f=this._full;this._full=false;try{this._draw(f)}catch(e){console.error(e)}})}
  _relief(){
    const W=this.W,H=this.H,pad=0.2,rw=Math.round(clamp(W/1.7,200,560)),rh=Math.max(60,Math.round(rw*H/W));
    const a=this.inv(-W*pad,H*(1+pad)),b=this.inv(W*(1+pad),-H*pad),key=[a.lat.toFixed(4),a.lon.toFixed(4),b.lat.toFixed(4),b.lon.toFixed(4),rw,B.DEM.ver,dark()].join();
    if(key===this._reliefKey)return;this._reliefKey=key;
    if(!B.DEM.grids.length){this._rel=null;return}
    const cv=this._relCv||(this._relCv=document.createElement('canvas'));cv.width=rw;cv.height=rh;const cx=cv.getContext('2d'),im=cx.createImageData(rw,rh),Z=new Float32Array(rw*rh);
    const y0=my(b.lat),y1=my(a.lat),dy=(y0-y1)/rh,dx=(b.lon-a.lon)/rw;
    for(let y=0;y<rh;y++){const lat=imy(y0-(y+0.5)*dy);for(let x=0;x<rw;x++){const e=B.elev(lat,a.lon+(x+0.5)*dx);Z[y*rw+x]=e==null?NaN:e}}
    const mpp=dx*111320*Math.cos(this.c.lat*R),ex=clamp(Math.sqrt(mpp/40),1.3,7)/(2*mpp),dk=dark()?0.6:1;
    for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){
      const e=Z[y*rw+x],k=(y*rw+x)*4;if(e!==e){im.data[k+3]=0;continue}
      let zl=Z[y*rw+(x?x-1:x)],zr=Z[y*rw+(x<rw-1?x+1:x)],zu=Z[(y?y-1:y)*rw+x],zd=Z[(y<rh-1?y+1:y)*rw+x];if(zl!==zl)zl=e;if(zr!==zr)zr=e;if(zu!==zu)zu=e;if(zd!==zd)zd=e;
      const gx=(zr-zl)*ex,gy=(zu-zd)*ex,sh=clamp((0.55*gx-0.55*gy+0.62)/(Math.hypot(gx,gy,1)*1.0),0,1.25),c=hyps(e),f=(0.52+0.62*sh)*dk;
      im.data[k]=clamp(c[0]*f,0,255);im.data[k+1]=clamp(c[1]*f,0,255);im.data[k+2]=clamp(c[2]*f,0,255);im.data[k+3]=255;
    }
    cx.putImageData(im,0,0);this._rel={cv,lon0:a.lon,lon1:b.lon,y0,y1};
  }
  /* Bergschatten und Höhenlinien als durchsichtige Ebene über den Kacheln; neu nur, wenn der Ausschnitt ruht (full) oder Höhen dazukommen */
  _berge(){const W=this.W,H=this.H,s=this.s,zm=Math.log2(s*360/256);this._bg={none:1};if(zm<4.6||zm>11.5)return;
    const pad=0.15,a=this.inv(-W*pad,H*(1+pad)),b=this.inv(W*(1+pad),-H*pad);if(!BG.I){bgIdx();return}
    let have=0;for(let y=Math.floor(a.lat/5)*5;y<=b.lat;y+=5)for(let x=Math.floor(a.lon/5)*5;x<=b.lon;x+=5){const id=y+'_'+x;if(!BG.I.has(id))continue;if(BG.m.get(id))have++;else bgBlock(id)}if(!have)return;
    const st=zm<9?1.5:2,w=Math.min(1100,Math.round(W*(1+2*pad)/st)),h=Math.max(2,Math.round(w*H/W)),y0=my(b.lat),y1=my(a.lat),dy=(y0-y1)/h,dx=(b.lon-a.lon)/w,Z=new Float32Array(w*h);
    /* je Bildpunkt bilinear; liegen mehrere Zellen in einem Bildpunkt, deren Mittel (sonst flimmert die Übersicht) */
    const k=Math.max(1,Math.round(80*dx));let bz=null,by0=0,bx0=0;const get=(Y,X)=>{const yy=Y-by0,xx=X-bx0;if(bz&&yy>=0&&xx>=0&&yy<400&&xx<400)return bz[yy*400+xx];const q=Math.floor(Y/400)*400,p=Math.floor(X/400)*400;const z=BG.m.get(q/80+'_'+p/80);if(z){bz=z;by0=q;bx0=p;return z[(Y-q)*400+X-p]}return 0};
    for(let y=0;y<h;y++){const fy=imy(y0-(y+0.5)*dy)*80-0.5;for(let x=0;x<w;x++){const fx=(a.lon+(x+0.5)*dx)*80-0.5;let v=0;
      if(k>1){const Y=Math.round(fy-(k-1)/2),X=Math.round(fx-(k-1)/2);for(let j=0;j<k;j++)for(let i=0;i<k;i++)v+=get(Y+j,X+i);v/=k*k}
      else{const Y=Math.floor(fy),X=Math.floor(fx),p=fy-Y,q=fx-X;v=(get(Y,X)*(1-q)+get(Y,X+1)*q)*(1-p)+(get(Y+1,X)*(1-q)+get(Y+1,X+1)*q)*p}Z[y*w+x]=v*10}}
    const dk=dark()&&!!(this._TB&&this._TB.ud),r=document.createElement('canvas');r.width=w;r.height=h;const rc=r.getContext('2d'),im=rc.createImageData(w,h),mpp=dx*111320*Math.cos(this.c.lat*R),ex=clamp(Math.sqrt(mpp/60),1.5,6)/(2*mpp),
      fd=clamp((11.5-zm)/2,0.1,1)/* nah: MapTiler hat dort eigenes, feineres Relief */;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=y*w+x,gx=(Z[y*w+Math.min(w-1,x+1)]-Z[y*w+Math.max(0,x-1)])*ex,gy=(Z[Math.max(0,y-1)*w+x]-Z[Math.min(h-1,y+1)*w+x])*ex;if(!gx&&!gy)continue;
      const d=(0.55*gx-0.55*gy+0.63)/Math.hypot(gx,gy,1)-0.63,i=o*4;if(d<0){im.data[i]=38;im.data[i+1]=30;im.data[i+2]=44;im.data[i+3]=clamp(-d*0.62*fd,0,0.6)*255}else{im.data[i]=im.data[i+1]=im.data[i+2]=255;im.data[i+3]=clamp(d*(dk?0.3:0.95)*fd,0,0.55)*255}}
    rc.putImageData(im,0,0);
    const q=Math.min(2,this.dpr||1)*st*0.75,cv=document.createElement('canvas');cv.width=Math.round(w*q);cv.height=Math.round(h*q);const c=cv.getContext('2d');c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(r,0,0,cv.width,cv.height);
    /* Höhenlinien (Marching Squares auf jedem 2. Bildpunkt), Abstand nach Zoom; näher zeichnet MapTiler eigene, genauere */
    if(zm<9.6){const D=zm<7.2?1000:zm<9?500:200,g=2,nx=Math.floor((w-1)/g),ny=Math.floor((h-1)/g),A=new Float32Array((nx+1)*(ny+1));
      for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){let v=0,n=0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const Y=y*g+j,X=x*g+i;if(Y<0||X<0||Y>=h||X>=w)continue;v+=Z[Y*w+X];n++}A[y*(nx+1)+x]=v/n}
      const thin=new Path2D(),bold=new Path2D(),sc=g*q,o2=q/2;
      for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const i=y*(nx+1)+x,p=A[i],u=A[i+1],v=A[i+nx+2],t=A[i+nx+1],lo=Math.min(p,u,v,t),hi=Math.max(p,u,v,t);
        for(let L=Math.max(D,Math.ceil(lo/D)*D);L<=hi;L+=D){if(L<=lo)continue;const P=[];const E=(a1,b1,xa,ya,xb,yb)=>{if((a1<L)!==(b1<L)){const f=(L-a1)/(b1-a1);P.push([(x+xa+(xb-xa)*f)*sc+o2,(y+ya+(yb-ya)*f)*sc+o2])}};E(p,u,0,0,1,0);E(u,v,1,0,1,1);E(v,t,1,1,0,1);E(t,p,0,1,0,0);
          const T=L%(D*(D===200?5:2))===0?bold:thin;for(let e=0;e+1<P.length;e+=2){T.moveTo(P[e][0],P[e][1]);T.lineTo(P[e+1][0],P[e+1][1])}}}
      c.lineCap='round';c.strokeStyle=dk?'rgba(230,196,150,.5)':'rgba(112,66,28,.55)';c.lineWidth=0.7*q/st;c.stroke(thin);c.strokeStyle=dk?'rgba(240,206,160,.7)':'rgba(104,58,22,.8)';c.lineWidth=1.15*q/st;c.stroke(bold)}
    this._bg={cv,lon0:a.lon,lon1:b.lon,y0,y1}}
  /* Zeitspanne der gezeichneten Fahrten (für DABS): aus den Punkten mit Zeit oder Minuten ab Start; null ohne Fahrt */
  _tr(){const L=(this.ov&&this.ov.lines)||[];if(this._trL===L&&this._trN===L.length)return this._trV;let a=1e15,b=-1e15;for(const l of L){const P=l.pts||[];for(const q of[P[0],P[P.length-1]]){const t=q&&(q.t!=null?q.t:l.t0!=null&&q.min!=null?l.t0+q.min*60000:null);if(t!=null&&isFinite(t)){if(t<a)a=t;if(t>b)b=t}}}this._trL=L;this._trN=L.length;return this._trV=b>=a?[a,b]:null}
  _path(f,close){const q=f.q,cx=this.cx,s=this.s,cl=this.c.lon,cy=this._cy,hw=this.W/2,hh=this.H/2;cx.moveTo((q[1]-cl)*s+hw,(cy-q[0])*s+hh);for(let i=2;i<q.length;i+=2)cx.lineTo((q[i+1]-cl)*s+hw,(cy-q[i])*s+hh);if(close)cx.closePath()}
  _draw(full){
    const bk=this._eff();if(bk!==this._bk){this._bk=bk;this._baseUi()}
    const TB0=TILE[bk],TB=TB0&&TB0.mt&&!MT.key?(MT.wait?MTW:null):TB0&&TB0.u&&(!TB0.box||(this.c.lat>TB0.box[0]-1&&this.c.lat<TB0.box[1]+1&&this.c.lon>TB0.box[2]-1.5&&this.c.lon<TB0.box[3]+1.5))?TB0:null;
    const cx=this.cx,W=this.W,H=this.H,s=this.s,dk=dark()&&(!TB||!TB.u);if(!this.dpr)return;
    /* T-01: grosse Vektordaten (Europa, OSM Schweiz) erst laden, wenn eine sichtbare Karte sie zeichnet (Vektorkarte, Satellit/Luftbild mit Beschriftung, ausserhalb der Kacheln) */
    if(MD.wantVec&&W>0&&(!TB||TB.labels||TB.keep)){const f=MD.wantVec;MD.wantVec=null;try{f()}catch(e){}}
    cx.setTransform(this.dpr,0,0,this.dpr,0,0);this._cy=my(this.c.lat);
    cx.fillStyle=dk?'#26303a':'#e9eedf';cx.fillRect(0,0,W,H);
    if(MD.L.landEU){cx.fillStyle=dk?'#1f3a52':'#a9cfe9';cx.fillRect(0,0,W,H);cx.fillStyle=dk?'#26303a':'#e9eedf';cx.beginPath();for(const f of MD.L.landEU)this._path(f,true);cx.fill();cx.strokeStyle=dk?'#4d7fa8':'#6fa5d0';cx.lineWidth=0.8;cx.stroke()}
    else if(MD.landImg){const L=MD.landImg;cx.imageSmoothingEnabled=false;cx.drawImage(L.cv,this.X(L.lon0),this.Yq(L.y1),(L.lon1-L.lon0)*s,(L.y1-L.y0)*s);cx.imageSmoothingEnabled=true}
    const RL=LON('relief');if(!TB&&RL&&(full||!this._rel))this._relief();
    if(TB&&TB.u)this._tiles(TB);
    if(TB&&TB.berge&&RL&&typeof document!=='undefined'&&typeof Path2D==='function'){const bk0=[this.c.lat,this.c.lon,s,W,H,dark()].join();this._TB=TB;if(!this._bg||(full&&this._bgK!==bk0)){this._bgK=bk0;try{this._berge()}catch(e){this._bg={none:1}}}
      const g=this._bg;if(g&&g.cv){cx.imageSmoothingEnabled=true;cx.imageSmoothingQuality='high';cx.drawImage(g.cv,this.X(g.lon0),this.Yq(g.y0),(g.lon1-g.lon0)*s,(g.y0-g.y1)*s)}}
    if(!TB&&RL&&this._rel){const r=this._rel;cx.imageSmoothingEnabled=true;cx.imageSmoothingQuality='high';cx.drawImage(r.cv,this.X(r.lon0),this.Yq(r.y0),(r.lon1-r.lon0)*s,(r.y0-r.y1)*s)}
    const v=this.bounds(),vy0=my(v.minLat),vy1=my(v.maxLat),vis=f=>f.b[1]>=vy0&&f.b[0]<=vy1&&f.b[3]>=v.minLon&&f.b[2]<=v.maxLon;
    const zf=clamp(Math.log2(s/900)*0.22+1,0.75,2.2);cx.lineJoin='round';cx.lineCap='round';
    for(const L of LAYERS){
      if(TB&&!(TB.keep&&TB.keep.includes(L[0])))continue;
      if(LKEY[L[0]]&&!LON(LKEY[L[0]]))continue;
      const fs=MD.L[L[0]];if(!fs||s<L[1]||(L[0]==='range'&&s>700))continue;const col=dk&&L[2]==='fill'&&L[4]?L[4]:L[3];
      if(L[2]==='fill'){cx.fillStyle=col;cx.beginPath();for(const f of fs)if(vis(f))this._path(f,true);cx.fill();if(L[0]==='lake'){cx.strokeStyle='#4f8fc6';cx.lineWidth=0.8;cx.stroke()}}
      else{
        cx.beginPath();for(const f of fs)if(vis(f))this._path(f,false);
        const w=L[4]*zf;
        if(L[2]==='line'){if(L[5]){cx.strokeStyle=L[5];cx.lineWidth=w+1.4;cx.stroke()}cx.strokeStyle=col;cx.lineWidth=w;cx.stroke()}
        else if(L[2]==='dash'){cx.setLineDash([5,4]);cx.strokeStyle=col;cx.lineWidth=w;cx.stroke();cx.setLineDash([])}
        else if(L[2]==='border'){cx.setLineDash([9,4,2,4]);cx.strokeStyle=col;cx.lineWidth=w;cx.stroke();cx.setLineDash([])}
        else if(L[2]==='rail'){cx.strokeStyle=dk?'#d0d0d0':col;cx.lineWidth=w+1.2;cx.stroke();cx.setLineDash([6,6]);cx.strokeStyle=dk?'#333':'#fff';cx.lineWidth=w*0.7;cx.stroke();cx.setLineDash([])}
        else if(L[2]==='power'){cx.strokeStyle=dk?'#ff6fae':col;cx.lineWidth=w;cx.setLineDash([10,3,2,3]);cx.stroke();cx.setLineDash([])}
      }
    }
    if(!TB&&LON('grid'))this._grid(v,dk);
    const WX=this._extra.length?true:LON('wx');
    /* Wetter: Kachel-Overlays (Radar) und weiche Rasterbilder */
    if(WX)for(const T of this.ov.tiles||[])this._tiles(T,T.alpha!=null?T.alpha:0.8);
    if(WX)for(const I of this.ov.images||[]){const xa=this.X(I.lon0),xb=this.X(I.lon1),ya=this.Y(I.lat1),yb=this.Y(I.lat0);cx.imageSmoothingEnabled=true;cx.imageSmoothingQuality='high';if(I.alpha!=null)cx.globalAlpha=I.alpha;try{cx.drawImage(I.cv,xa,ya,xb-xa,yb-ya)}catch(e){}cx.globalAlpha=1}
    /* Kontrollzonen */
    const labs=[];
    const EU=this.opt.eu&&MD.zonesEU,ZL=EU?MD.zonesEU:MD.zones,ZC={A:['rgba(215,48,39,.13)','#c0392b',[]],P:['rgba(215,48,39,.20)','#a01010',[]],R:['rgba(230,126,34,.12)','#d35400',[6,4]],MIL:['rgba(215,48,39,.16)','#d73027',[]],CTR:['rgba(40,90,200,.12)','#2a5bd7',[7,4]],TMA:['rgba(40,90,200,.05)','#5b7fd9',[3,4]]};
    if(LON('air'))for(const f of ZL){if(!vis(f))continue;const z=f.z;if(EU&&B.dabsKey&&B.dabsKey(z)&&!/^LSRGS/.test(B.dabsKey(z))&&MD.dz)continue;/* Sperrgebiete CH: unten nach DABS */const mil=z.k==='MIL'||(EU&&(z.k==='A'||z.k==='P')),c=EU?(ZC[z.k]||ZC.TMA):mil?ZC.MIL:ZC.CTR;if(EU&&s<120&&z.k==='TMA')continue;const thin=EU&&s<45&&!mil;cx.beginPath();this._path(f,true);if(!thin){cx.fillStyle=c[0];cx.fill()}cx.globalAlpha=thin?0.55:1;cx.strokeStyle=c[1];cx.lineWidth=thin?0.6:mil?1.8:1.3;cx.setLineDash(c[2]);cx.stroke();cx.setLineDash([]);cx.globalAlpha=1;
      if(s>=(EU?420:260)){const al=(x,g)=>x>=90000?'UNL':Math.round(x)+(g?' m GND':' m');labs.push({t:z.n.replace(/\s*\(HX\)/,''),t2:(flN(z,false)||(z.f?al(z.f,z.fa):'GND'))+'–'+(flN(z,true)||al(z.c,z.ca)),x:this.X((f.b[2]+f.b[3])/2),y:this.Yq((f.b[0]+f.b[1])/2),p:EU?(mil?5:16):mil?1:6,col:mil?'#b3261e':'#2348b0',font:'600 11px system-ui,sans-serif'})}}
    /* Sperrgebiete der Schweiz (LS-R, LS-D, zeitweilige): laut DABS während der gezeichneten Fahrt aktiv → kräftig mit Zeit; nicht aktiv → weg; unbekannt → blass (nur Europa-Karte, wie bisher) */
    if(LON('air')&&MD.dz&&B.dabsNote){const T=this._tr();for(const f of MD.dz){if(!vis(f))continue;const z=f.z;if(/^LSRGS/.test(B.dabsKey(z)))continue;const d=T?B.dabsNote(z,T[0],T[1]):null,on=!!(d&&d.on);
      if(!on&&(!EU||z.k==='Q'||(z._d&&z._d.tmp)||(T&&B.dabsOff(z,T[0])&&B.dabsOff(z,T[1]))))continue;cx.beginPath();this._path(f,true);cx.fillStyle=on?'rgba(215,48,39,.20)':ZC.R[0];cx.fill();cx.strokeStyle=on?'#c62828':ZC.R[1];cx.lineWidth=on?2:1.1;cx.setLineDash(on?[]:ZC.R[2]);cx.stroke();cx.setLineDash([]);
      if(on&&s>=150)labs.push({t:z.n.replace(/\s*\(DABS.*$/,''),t2:d.txt.replace('aktiv laut DABS ',''),x:this.X((f.b[2]+f.b[3])/2),y:this.Yq((f.b[0]+f.b[1])/2),p:0.5,col:"#b3261e",font:'700 11.5px system-ui,sans-serif'})}}
    /* Overlays */
    if(WX&&this.ov.cells)for(const c of this.ov.cells){const x0=this.X(c.lon-c.dlon/2),x1=this.X(c.lon+c.dlon/2),y0=this.Y(c.lat+c.dlat/2),y1=this.Y(c.lat-c.dlat/2);cx.fillStyle=c.color;cx.fillRect(x0,y0,x1-x0+0.5,y1-y0+0.5)}
    if(this.ov.circle){const o=this.ov.circle,x=this.X(o.lon),y=this.Y(o.lat),ry=Math.abs(this.Y(o.lat+o.km/111)-y),rx=Math.abs(this.X(o.lon+o.km/111/Math.cos(o.lat*Math.PI/180))-x);cx.setLineDash([7,5]);cx.strokeStyle=dk?'#ddd':'#333';cx.lineWidth=1.3;cx.beginPath();cx.ellipse(x,y,rx,ry,0,0,7);cx.stroke();cx.setLineDash([])}
    /* Windpfeile (Luftfahrt): Schaft zeigt dorthin, woher der Wind kommt; kurzer Strich 5 kt, langer 10 kt, Dreieck 50 kt */
    if(WX&&this.ov.barbs){const seen=new Set(),gp=this.ov.barbGap||44;for(const b of this.ov.barbs){const x=this.X(b.lon),y=this.Y(b.lat);if(x<-10||y<-10||x>W+10||y>H+10||b.sp==null||b.dir==null)continue;const key=Math.round(x/gp)+'|'+Math.round(y/gp);if(seen.has(key))continue;seen.add(key);
        let kt=Math.round(b.sp/1.852/5)*5;const col=b.sp>=90?'#c0392b':b.sp>=50?'#d9641a':dk?'#e8eef4':'#1d2733';cx.save();cx.translate(x,y);cx.strokeStyle=col;cx.fillStyle=col;cx.lineWidth=1.5;cx.lineCap='round';
        if(kt<5){cx.beginPath();cx.arc(0,0,3.2,0,7);cx.stroke();cx.restore();continue}
        cx.rotate(b.dir*Math.PI/180);const Ln=22;cx.beginPath();cx.moveTo(0,0);cx.lineTo(0,-Ln);cx.stroke();cx.beginPath();cx.arc(0,0,1.6,0,7);cx.fill();let yy=-Ln;
        while(kt>=50){cx.beginPath();cx.moveTo(0,yy);cx.lineTo(9,yy+2.5);cx.lineTo(0,yy+5);cx.closePath();cx.fill();yy+=6.5;kt-=50}
        while(kt>=10){cx.beginPath();cx.moveTo(0,yy);cx.lineTo(9,yy-3.5);cx.stroke();yy+=3.6;kt-=10}
        if(kt>=5){if(yy===-Ln)yy+=3.6;cx.beginPath();cx.moveTo(0,yy);cx.lineTo(4.8,yy-1.9);cx.stroke()}
        cx.restore()}}
    /* Red PZ (Gordon Bennett): ganze Sperrfläche und Grenzlinien, als Ebene ein- und ausblendbar (nur Karten mit this.nofly) */
    if(this.nofly&&LON('nofly')){const N=this.nofly,d=N.d||0.025;cx.save();cx.fillStyle=dk?'rgba(255,90,90,.20)':'rgba(208,2,27,.13)';
      for(let r=0;r<N.rows.length;r++){const row=N.rows[r];if(!row||!row.length)continue;const la0=N.lat0+r*d,y1=this.Y(la0),y0=this.Y(la0+d);if(y1<-4||y0>H+4)continue;
        for(const iv of row){const x0=this.X(iv[0]),x1=this.X(iv[1]);if(x1<-4||x0>W+4)continue;const a=Math.max(-4,x0),b=Math.min(W+4,x1);cx.fillRect(a,y0-0.5,Math.max(1,b-a),Math.max(1,y1-y0)+1)}}
      cx.strokeStyle='#d0021b';cx.lineWidth=2.6;cx.setLineDash([9,5]);cx.lineJoin='round';
      for(const L of[N.east,N.kal]){if(!L||L.length<2)continue;cx.beginPath();L.forEach((q,i)=>{const x=this.X(q[1]),y=this.Y(q[0]);i?cx.lineTo(x,y):cx.moveTo(x,y)});cx.stroke()}
      cx.setLineDash([]);cx.restore();
      const q0=N.east&&N.east[0];if(q0)labs.push({t:'Red PZ',x:this.X(q0[1])+7,y:this.Y(q0[0])-5,p:2,col:'#d0021b',font:'700 12px system-ui,sans-serif',left:true})}
    this._ovLines(cx,this.ov,labs,dk,WX);
    /* Messstationen (aktuelle Werte): Pfeil = wohin der Wind weht, Farbe nach Ampel-Grenzwerten; ausgedünnt auf ein 30-px-Raster */
    if(MD.stations&&MD.showSt!==false&&LON('stn')){const th=MD.stTh||{wGo:8,wNo:15,gGo:15,gNo:25},seen=new Set(),now=Date.now()/1000;
      for(const st of MD.stations){if(st.lat<v.minLat||st.lat>v.maxLat||st.lon<v.minLon||st.lon>v.maxLon||st.wind_mean==null)continue;
        const x=this.X(st.lon),y=this.Y(st.lat),key=Math.round(x/30)+'|'+Math.round(y/30);if(seen.has(key))continue;seen.add(key);
        const old=now-(st.wind_ts||st.ts||0)>3600,g=st.gust,w=st.wind_mean,lv=(g!=null&&g>th.gNo)||w>th.wNo?2:(g!=null&&g>th.gGo)||w>th.wGo?1:0,col=old?'#9aa3af':['#1fa35c','#e0a800','#d93025'][lv];
        cx.save();cx.translate(x,y);cx.lineWidth=3.6;cx.lineCap='round';
        const shape=()=>{cx.beginPath();if(w<2||st.wind_dir==null){cx.arc(0,0,4,0,7)}else{cx.moveTo(0,8);cx.lineTo(0,-8);cx.moveTo(-4.5,-3);cx.lineTo(0,-8);cx.lineTo(4.5,-3)}};
        if(!(w<2||st.wind_dir==null))cx.rotate((st.wind_dir+180)*Math.PI/180);
        cx.strokeStyle=dk?'rgba(0,0,0,.7)':'rgba(255,255,255,.9)';cx.lineWidth=4.6;shape();cx.stroke();cx.strokeStyle=col;cx.lineWidth=2.4;shape();cx.stroke();cx.restore();
        if(s>=700)labs.push({t:Math.round(w)+(g!=null?'|'+Math.round(g):'')+(s>=2500?' '+st.name:''),x:x+9,y:y+4,p:3,col:dk?'#fff':'#111',font:'11px system-ui,sans-serif',left:true})}}
    this._ovMarks(cx,this.ov,labs,dk,WX);
    if(this.mark){const x=this.X(this.mark.lon),y=this.Y(this.mark.lat);cx.strokeStyle=dk?'#fff':'#000';cx.lineWidth=1.5;cx.beginPath();cx.moveTo(x-7,y);cx.lineTo(x+7,y);cx.moveTo(x,y-7);cx.lineTo(x,y+7);cx.stroke()}
    /* Beschriftungen: wachsen und rücken mit dem Zoom nach */
    const minS=[0,300,1100,2500,6000],fsz=[13,12,11.5,11,10.5],grow=s>=9000?2:s>=3000?1:0;
    if(!TB||TB.labels)for(const l of MD.labels){if(l.lat<v.minLat||l.lat>v.maxLat||l.lon<v.minLon||l.lon>v.maxLon)continue;
      if(l.max&&s>l.max)continue;let need=l.need!=null?l.need:minS[l.r];if(l.need!=null){}else if(l.k==='peak')need=l.r===0?150:l.r===1?450:3500;else if(l.k==='pass')need=900;else if(l.k==='apt')need=250;if(s<need)continue;
      const x=this.X(l.lon),y=this.Y(l.lat),pk=l.k==='peak'||l.k==='pass';
      if(l.k==='cty'){labs.push({t:l.t,x,y,p:6,center:true,col:dk?'rgba(230,230,230,.75)':'rgba(70,70,70,.72)',font:'600 '+(s<40?11:12.5)+'px system-ui,sans-serif'});continue}
      if(l.k==='rng'){labs.push({t:l.t,x,y,p:9,center:true,col:dk?'#e0c49a':'#7a5a2e',font:'italic 11px system-ui,sans-serif'});continue}
      if(l.k==='lake'){labs.push({t:l.t,x,y,p:15,center:true,col:dk?'#bfe0ff':'#1d5c94',font:'italic '+(10.5+grow)+'px system-ui,sans-serif'});continue}
      labs.push({t:l.t,x,y,p:10+l.r*3+(pk?2:0)+(l.src==='live'?4:0),dot:l.k==='pl',tri:l.k==='peak',col:pk?(dk?'#e8c9a0':'#6b3f12'):l.k==='apt'?(dk?'#c9b6ff':'#4a2c8f'):(dk?'#f0f3f7':'#16202c'),font:(l.r<=1&&!pk?'600 ':pk?'italic ':'')+(fsz[Math.min(l.r,4)]+grow)+'px system-ui,sans-serif'})}
    if(!TB&&s>=250)for(const l of MD.lakeLab)labs.push({t:l[0],x:this.X(l[2]),y:this.Y(l[1]),p:14,col:dk?'#bfe0ff':'#1d5c94',font:'italic '+(11+grow)+'px system-ui,sans-serif',center:true});
    if(!TB)for(const l of MD.rivLab)if(s>=(l[3]||500))labs.push({t:l[0],x:this.X(l[2]),y:this.Y(l[1]),p:22,col:dk?'#bfe0ff':'#1d5c94',font:'italic '+(10.5+grow)+'px system-ui,sans-serif',center:true});
    this._labs(cx,labs,dk);
    /* Massstab + Nordpfeil */
    const kmpp=111.32*Math.cos(this.c.lat*R)/s,sb=[0.1,0.2,0.5,1,2,5,10,20,50,100,200].find(k=>k/kmpp>=70)||200,bw=sb/kmpp,bx=W-bw-14,by=H-26;
    cx.fillStyle=dk?'rgba(20,26,33,.8)':'rgba(255,255,255,.85)';cx.fillRect(bx-6,by-16,bw+12,24);cx.strokeStyle=dk?'#fff':'#111';cx.lineWidth=2;cx.beginPath();cx.moveTo(bx,by-4);cx.lineTo(bx,by+2);cx.lineTo(bx+bw,by+2);cx.lineTo(bx+bw,by-4);cx.stroke();
    cx.fillStyle=dk?'#fff':'#111';cx.font='11px system-ui,sans-serif';cx.fillText(sb<1?(sb*1000)+' m':sb+' km',bx+3,by-4);
    cx.beginPath();cx.moveTo(W-22,54);cx.lineTo(W-16,72);cx.lineTo(W-28,72);cx.closePath();cx.fill();cx.fillText('N',W-26,84);
    /* Höhenanzeige beim Anfassen des Fahrwegs: grüner Korridor (Mindest- bis Höchsthöhe), gelber Punkt = gewählte Höhe, 12 m je Pixel */
    /* Steuerbereich beim Ziehen: nur die Grenzen als Zahlen am Punkt, kein Balken und kein Mouseover */
    if(this.gauge){const g=this.gauge,px=this.X(g.lon),py=this.Y(g.lat);cx.save();cx.font='bold 13px system-ui,sans-serif';cx.lineWidth=4;cx.strokeStyle='#fff';cx.fillStyle='#0e6b3a';
      const lab=(t,y)=>{cx.strokeText(t,px+12,y);cx.fillText(t,px+12,y)};lab('max '+Math.round(g.hi)+' m',py-14);lab('min '+Math.round(g.lo)+' m',py+22);cx.restore()}

    this._dk=dk;this._WX=WX;if(this._live)this._drawLive();else if(this._lv&&this._lv.style.display!=='none'){this._lv.style.display='none';this._lv.getContext('2d').clearRect(0,0,this._lv.width,this._lv.height)}
  }
  /* Zieh-Ebene (Höhenprofil ziehen, layers.js): eine bewegliche Überlagerung {lines,marks} auf einer eigenen, durchsichtigen Leinwand über der Karte.
     Beim Ziehen zeichnet nur sie neu (Linie, Windpfeile, Landepunkt); Kacheln, Gelände, Lufträume und Beschriftungen der Karte bleiben stehen.
     setLive(null) räumt sie weg (danach zeichnet setOverlay die Karte wie immer). */
  setLive(ov){if(!ov){if(this._live){this._live=null;this.draw()}return}/* weg erst mit dem nächsten Bild der Karte (sonst fehlt die Bahn ein Bild lang) */
    this._live=ov;if(!this._lv){const c=document.createElement('canvas');c.className='vm-live';c.setAttribute('aria-hidden','true');c.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none';this.cv.after(c);this._lv=c}
    this._lv.style.display='';if(this._lv.width!==this.cv.width||this._lv.height!==this.cv.height){this._lv.width=this.cv.width;this._lv.height=this.cv.height}
    if(this._dk===undefined)this.draw();else this._drawLive()}
  _drawLive(){const lv=this._lv,ov=this._live;if(!lv||!ov||!this.dpr)return;if(lv.width!==this.cv.width||lv.height!==this.cv.height){lv.width=this.cv.width;lv.height=this.cv.height}
    const cx=lv.getContext('2d');cx.setTransform(1,0,0,1,0,0);cx.clearRect(0,0,lv.width,lv.height);cx.setTransform(this.dpr,0,0,this.dpr,0,0);this._cy=my(this.c.lat);cx.lineJoin='round';cx.lineCap='round';
    const labs=[];this._ovLines(cx,ov,labs,this._dk,this._WX);this._ovMarks(cx,ov,labs,this._dk,this._WX);this._labs(cx,labs,this._dk)}
  /* Fahrwege, Windpfeile (kartenwind.js) und Punkte einer Überlagerung – für die Karte selbst (this.ov) und die Zieh-Ebene (setLive) */
  _ovLines(cx,ov,labs,dk,WX){const W=this.W,H=this.H;
    for(const l of ov.lines||[]){const p=l.pts;if(!p||p.length<2)continue;if(l.iso?!WX:!LON('route'))continue;const w=l.width||3;
      if(l.iso){cx.beginPath();p.forEach((q,i)=>{const x=this.X(q.lon),y=this.Y(q.lat);i?cx.lineTo(x,y):cx.moveTo(x,y)});cx.strokeStyle=l.color;cx.globalAlpha=dk?0.95:0.8;cx.lineWidth=l.width||1.1;cx.lineJoin='round';cx.stroke();cx.globalAlpha=1;
        if(l.isoLabel){let last=-130,acc=0;for(let i=1;i<p.length;i++){const x=this.X(p[i].lon),y=this.Y(p[i].lat);acc+=Math.hypot(x-this.X(p[i-1].lon),y-this.Y(p[i-1].lat));if(acc-last>260&&x>30&&x<W-30&&y>16&&y<H-16){last=acc;labs.push({t:l.isoLabel,x,y:y+4,p:1,center:true,col:l.color,font:'700 11px system-ui,sans-serif'})}}}
        continue}
      cx.lineWidth=w+2.4;cx.strokeStyle=dk?'rgba(0,0,0,.6)':'rgba(255,255,255,.85)';cx.beginPath();p.forEach((q,i)=>{const x=this.X(q.lon),y=this.Y(q.lat);i?cx.lineTo(x,y):cx.moveTo(x,y)});cx.stroke();
      if(l.colorFn){for(let i=1;i<p.length;i++){cx.beginPath();cx.moveTo(this.X(p[i-1].lon),this.Y(p[i-1].lat));cx.lineTo(this.X(p[i].lon),this.Y(p[i].lat));cx.strokeStyle=l.colorFn(p[i]);cx.lineWidth=w;cx.stroke()}}
      else{cx.strokeStyle=l.color;cx.lineWidth=w;if(l.dash)cx.setLineDash(l.dash);cx.stroke();cx.setLineDash([])}
      for(const t of l.ticks||[]){const x=this.X(t.lon),y=this.Y(t.lat);cx.beginPath();cx.arc(x,y,3.6,0,7);cx.fillStyle='#fff';cx.fill();cx.strokeStyle=l.color||'#222';cx.lineWidth=1.6;cx.stroke();if(t.label)labs.push({t:t.label,x:x+6,y:y+4,p:3,col:dk?'#fff':'#111',font:'11px system-ui,sans-serif',left:true})}
      if(l.label){const e=p[p.length-1];labs.push({t:l.label,x:this.X(e.lon)+7,y:this.Y(e.lat)-5,p:2,col:l.color||(dk?'#fff':'#111'),font:'700 12px system-ui,sans-serif',left:true})}
    }
    if(window.BWKW&&LON('route'))try{window.BWKW.draw(ov===this.ov?this:Object.assign(Object.create(this),{ov}),cx,labs,dk)}catch(e){}
  }
  _ovMarks(cx,ov,labs,dk,WX){
    for(const m of ov.marks||[]){if(m.kind==='hl'?!WX:!LON('mark'))continue;const x=this.X(m.lon),y=this.Y(m.lat);
      if(m.kind==='hl'){const c=m.hl==='H'?'#1f5fbf':'#c0392b';cx.font='800 26px system-ui,sans-serif';cx.textAlign='center';cx.lineWidth=4;cx.strokeStyle=dk?'rgba(0,0,0,.75)':'rgba(255,255,255,.9)';cx.strokeText(m.hl,x,y+9);cx.fillStyle=c;cx.fillText(m.hl,x,y+9);cx.font='700 12px system-ui,sans-serif';cx.strokeText(m.label,x,y+24);cx.fillText(m.label,x,y+24);cx.textAlign='left';continue}
      if((m.kind==='hot'||m.kind==='gas')&&balloonDraw(cx,x,y,m.kind,m.color)){labs.push({t:m.label,x:x+15,y:y-14,p:0,col:dk?'#fff':'#111',font:'700 12.5px system-ui,sans-serif',left:true});continue}
      /* Marker zur gewählten Zeit auf einer Modellbahn (Karte, Lage & Modelle): kleiner Punkt ohne Schild */
      if(m.kind==='dot'){const r=m.r||5;cx.beginPath();cx.arc(x,y,r,0,7);cx.fillStyle=m.color||'#111';cx.fill();cx.strokeStyle=m.r?'#fff':dk?'#111':'#fff';cx.lineWidth=2;cx.stroke();if(m.label)labs.push({t:m.label,x:x+r+3,y:y+4,p:2,col:dk?'#fff':'#111',font:(m.r?'700 12px':'600 11px')+' system-ui,sans-serif',left:true,flip:m.flip?r+3:0});continue}
      /* big: gewählter Start (Reiter «Ziel») – grösser, Schild mit farbigem Grund (pill); flip: Schild am rechten Kartenrand nach links */
      const g=m.big?1.5:1;cx.beginPath();if(m.kind==='land'){cx.arc(x,y,7,0,7)}else{cx.moveTo(x,y-10*g);cx.lineTo(x+8*g,y+6*g);cx.lineTo(x-8*g,y+6*g);cx.closePath()}cx.fillStyle=m.color||'#1a9850';cx.fill();cx.strokeStyle='#fff';cx.lineWidth=m.big?2.6:2;cx.stroke();
      /* Modellschilder (rob, z. B. «GFS 198 km») kommen in die Kollisionsliste: bei Enge weglassen, Antippen zeigt sie */
      labs.push({t:m.label,x:x+(m.pill?19:11*g),y:y+4,p:m.rob?2:m.pill?-1:0,col:dk?'#fff':'#111',font:(m.rob?'600 11.5px':m.pill?'800 13px':'700 12.5px')+' system-ui,sans-serif',left:true,flip:m.flip?(m.pill?19:11*g):0,bg:m.pill?(m.color||'#18864b'):null})}
  }
  _labs(cx,labs,dk){const W=this.W,H=this.H;
    labs.sort((a,b)=>a.p-b.p);const used=[];cx.textBaseline='alphabetic';
    for(const l of labs){if(l.x<-60||l.x>W+20||l.y<-10||l.y>H+14)continue;cx.font=l.font;const tw=cx.measureText(l.t).width,h=13;
      let bx=l.left?l.x:l.center?l.x-tw/2:l.x+6,by=l.left?l.y:l.center?l.y+4:l.y+4;if(l.flip&&bx+tw>W-6&&l.x-2*l.flip-tw>2)bx=l.x-2*l.flip-tw;const box=l.bg?[bx-7,by-h-3,bx+tw+7,by+6]:[bx-2,by-h,bx+tw+2,by+(l.t2?14:3)];
      if(l.p>1&&used.some(u=>box[0]<u[2]&&box[2]>u[0]&&box[1]<u[3]&&box[3]>u[1]))continue;used.push(box);
      if(l.dot){cx.beginPath();cx.arc(l.x,l.y,2.6,0,7);cx.fillStyle=dk?'#fff':'#222';cx.fill();cx.strokeStyle=dk?'#222':'#fff';cx.lineWidth=1;cx.stroke()}
      if(l.tri){cx.beginPath();cx.moveTo(l.x,l.y-4);cx.lineTo(l.x+4,l.y+3);cx.lineTo(l.x-4,l.y+3);cx.closePath();cx.fillStyle=l.col;cx.fill()}
      if(l.bg){cx.beginPath();if(cx.roundRect)cx.roundRect(box[0],box[1],box[2]-box[0],box[3]-box[1],7);else cx.rect(box[0],box[1],box[2]-box[0],box[3]-box[1]);cx.fillStyle=l.bg;cx.fill();cx.lineWidth=1.6;cx.strokeStyle='#fff';cx.stroke();cx.fillStyle='#fff';cx.fillText(l.t,bx,by);continue}
      cx.lineWidth=3;cx.strokeStyle=dk?'rgba(15,20,26,.85)':'rgba(255,255,255,.88)';cx.strokeText(l.t,bx,by);cx.fillStyle=l.col;cx.fillText(l.t,bx,by);
      if(l.t2){cx.font='10px system-ui,sans-serif';cx.strokeText(l.t2,bx,by+12);cx.fillText(l.t2,bx,by+12)}}
  }
  _grid(v,dk){
    const cx=this.cx,span=v.maxLon-v.minLon,st=[5,2,1,0.5,0.2,0.1,0.05,0.02,0.01,0.005].find(x=>span/x>=3)||0.005,dg=st<0.01?3:st<0.1?2:st<1?1:0;
    cx.strokeStyle=dk?'rgba(255,255,255,.16)':'rgba(40,50,70,.2)';cx.lineWidth=0.6;cx.fillStyle=dk?'rgba(255,255,255,.7)':'rgba(30,40,60,.75)';cx.font='10px system-ui,sans-serif';cx.beginPath();
    for(let lo=Math.ceil(v.minLon/st)*st;lo<v.maxLon;lo+=st){const x=this.X(lo);cx.moveTo(x,0);cx.lineTo(x,this.H);cx.fillText(lo.toFixed(dg)+'°E',x+3,11)}
    for(let la=Math.ceil(v.minLat/st)*st;la<v.maxLat;la+=st){const y=this.Y(la);cx.moveTo(0,y);cx.lineTo(this.W,y);cx.fillText(la.toFixed(dg)+'°N',3,y-3)}
    cx.stroke();
  }
}
MD.setStatus=function(msg){if(msg!==undefined)MD.status=msg;const n=MD.pend.size,t=n?'lädt '+n+' Kartenkachel'+(n>1?'n':'')+' …':(MD.status||'');MD.maps.forEach(m=>{m.stat.textContent=t;m.stat.hidden=!t});if(!n&&MD.status){clearTimeout(MD._cl);MD._cl=setTimeout(()=>{MD.status='';MD.setStatus()},7000)}};
function boundsOf(pts,minHalf,pad){let a=90,b=-90,c=180,d=-180;for(const p of pts){a=Math.min(a,p.lat);b=Math.max(b,p.lat);c=Math.min(c,p.lon);d=Math.max(d,p.lon)}
  const la=(a+b)/2,lo=(c+d)/2,hl=Math.max((b-a)/2*(1+pad),minHalf),ho=Math.max((d-c)/2*(1+pad),minHalf/Math.cos(la*R));return{minLat:la-hl,maxLat:la+hl,minLon:lo-ho,maxLon:lo+ho}}
MD.setLand=function(j){try{const ny=j.ny,nx=j.nx,y0=my(j.lat0),y1=my(j.lat0+ny*j.d),H=Math.round(ny*1.4),cv=document.createElement('canvas');cv.width=nx;cv.height=H;const c=cv.getContext('2d'),img=c.createImageData(nx,H),rows=window.FAR&&window.FAR.LAND.rows;if(!rows)return;
  for(let y=0;y<H;y++){const lat=imy(y1-(y+0.5)*(y1-y0)/H),r=Math.floor((lat-j.lat0)/j.d);if(r<0||r>=ny)continue;const row=rows[r];for(let x=0;x<nx;x++)if(!row[x]){const o=(y*nx+x)*4;img.data[o]=150;img.data[o+1]=190;img.data[o+2]=225;img.data[o+3]=255}}
  c.putImageData(img,0,0);MD.landImg={cv,lon0:j.lon0,lon1:j.lon0+nx*j.d,y0,y1};MD.redraw()}catch(e){}};
/* Live-Position als kleines Ballonsymbol im Blaser-Look (eigene Zeichnung): Hülle mit blauen (#008bd2) und weissen Bahnen, Rand Marine (#003a75),
   Korb/Gondel dunkel. Heissluft = Tropfenhülle mit Korb, Gas = Kugelhülle mit Netz und Gondel. Die Pilotenfarbe färbt NIE die Hülle, nur den Punkt
   an der Spitze (Position) – so bleiben mehrere Piloten unterscheidbar. Box 36×41, die Spitze (18,40) liegt auf der Position. */
const BALLOON={hot:{env:'M18 2C27 2 32 9 32 16C32 23 26 27 22 31H14C10 27 4 23 4 16C4 9 9 2 18 2Z',rope:'M14 31L15 34M22 31L21 34',bask:'M14.5 34H21.5V38H14.5Z'},
  gas:{env:'M18 2A13 13 0 1 1 17.99 2Z',rope:'M8 24L15.5 33M28 24L20.5 33M18 28V33',bask:'M14.5 33H21.5V37H14.5Z'}};
const BSTRIPE=[[7.5,4],[15,6],[24.5,4]],BCOL={blue:'#008bd2',navy:'#003a75',white:'#ffffff',bask:'#2b2f36'};
/* id je Bild eindeutig: Chrome nimmt bei doppelter id die erste – liegt sie in einem verborgenen Teil, wirkt der Zuschnitt nicht (weisse Bahnen ragen aus der Hülle) */
let BSN=0;
function balloonSvg(type,px,col){const t=type==='gas'?'gas':'hot',b=BALLOON[t],h=px||34,id='bmc-'+t+'-'+(++BSN);return'<svg class="bm-balloon bm-'+t+'" viewBox="0 0 36 42" width="'+Math.round(h*36/42)+'" height="'+h+'" aria-label="'+(t==='gas'?'Gasballon':'Heissluftballon')+'"><defs><clipPath id="'+id+'"><path d="'+b.env+'"/></clipPath></defs>'+
  '<g stroke="#fff" stroke-width="3.2" fill="none" stroke-linejoin="round"><path d="'+b.env+'"/><path d="'+b.bask+'"/></g><path d="'+b.env+'" fill="'+BCOL.blue+'"/><g clip-path="url(#'+id+')" fill="'+BCOL.white+'">'+BSTRIPE.map(q=>'<rect x="'+q[0]+'" y="0" width="'+q[1]+'" height="34"/>').join('')+'</g>'+
  '<path d="'+b.env+'" fill="none" stroke="'+BCOL.navy+'" stroke-width="1.1"/><path d="'+b.rope+'" stroke="'+BCOL.navy+'" stroke-width="1"/><path d="'+b.bask+'" fill="'+BCOL.bask+'" stroke="#111" stroke-width=".6"/>'+
  '<circle cx="18" cy="39.6" r="2.4" fill="'+(col||BCOL.navy)+'" stroke="#fff" stroke-width="1.2"/></svg>'}
function balloonDraw(cx,x,y,type,col){if(typeof Path2D!=='function')return false;const t=type==='gas'?'gas':'hot',b=BALLOON[t],sc=0.85;MD.balloonN=(MD.balloonN||0)+1;MD.balloonLast=t;
  cx.save();cx.translate(x-18*sc,y-39.6*sc);cx.scale(sc,sc);const E=new Path2D(b.env),K=new Path2D(b.bask);cx.lineJoin='round';
  cx.strokeStyle='rgba(255,255,255,.95)';cx.lineWidth=3.2;cx.stroke(E);cx.stroke(K);cx.fillStyle=BCOL.blue;cx.fill(E);
  cx.save();cx.clip(E);cx.fillStyle=BCOL.white;for(const q of BSTRIPE)cx.fillRect(q[0],0,q[1],34);cx.restore();
  cx.strokeStyle=BCOL.navy;cx.lineWidth=1.1;cx.stroke(E);cx.lineWidth=1;cx.stroke(new Path2D(b.rope));cx.fillStyle=BCOL.bask;cx.fill(K);
  cx.beginPath();cx.arc(18,39.6,2.4,0,7);cx.fillStyle=col||BCOL.navy;cx.fill();cx.strokeStyle='#fff';cx.lineWidth=1.2;cx.stroke();cx.restore();MD.balloonCol=col||null;return true}
MD.balloonSvg=balloonSvg;MD.balloonDraw=balloonDraw;MD.BALLOON=BALLOON;MD.BCOL=BCOL;
window.VMap=VMap;window.MapData=MD;window.boundsOf=boundsOf;window.inCH=inCH;
})();
