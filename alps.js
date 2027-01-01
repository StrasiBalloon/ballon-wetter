/* Ballon-Wetter v2 – Tab Alpenüberquerung, «Annahmen & Grenzen» (Abschnitt unter Einstellungen), Start der Seite. */
(function(){
'use strict';
const B=window.B,MD=window.MapData,W=window.BW,clamp=B.clamp,$=s=>document.querySelector(s);
const{ST,A,SET,esc,fHM,fDay,fDH,hm,chip,lamp,LVN,rN,HASLE,sortRows,sth,sortNote,fbar,fpass}=W;
const P=SET.A;
const altColor=z=>'hsl('+Math.round(225-225*clamp((z-300)/5700,0,1))+',85%,44%)';
const rngA=(a,b,s)=>{const r=[];for(let x=a;x<=b+1e-9;x+=s)r.push(+x.toFixed(3));return r};
/* Windfeld Alpen: auf der eigenen Seite 0,15° × 0,2° (~17 × 15 km, 21 × 19 Punkte, mit Osten 21 × 36), im Claude-Artefakt grob wie bisher (~55 km) */
const FINEA=!(window.claude&&window.claude.use);
const rng=(a,b,st)=>{const r=[];for(let x=a;x<=b+1e-9;x+=st)r.push(+x.toFixed(3));return r};
/* Südlich des Alpenhauptkamms: grob entlang der Wasserscheide (Seealpen – Mont Blanc – Simplon – Gotthard – Bernina – Reschen – Brenner – Tauern – Karawanken), dazu Italien, Adria, Balkan und die Inseln */
const SOUTH=[[3.5,43.2],[7.53,43.78],[7.0,44.2],[6.9,44.45],[7.0,44.85],[6.75,45.15],[7.1,45.45],[6.85,45.85],[7.6,45.95],[8.1,46.25],[8.45,46.45],[9.0,46.5],[9.6,46.4],[10.2,46.6],[10.5,46.85],[11.3,46.95],[12.2,47.05],[12.9,47.05],[13.7,46.55],[14.6,46.4],[15.5,46.6],[20.5,46.6],[20.5,35],[3.5,35]];
function southOf(la,lo){let c=false;for(let i=0,j=SOUTH.length-1;i<SOUTH.length;j=i++){const[xi,yi]=SOUTH[i],[xj,yj]=SOUTH[j];if((yi>la)!==(yj>la)&&lo<(xj-xi)*(la-yi)/(yj-yi)+xi)c=!c}return c}
const GRID=FINEA?{lats:rngA(44.35,47.8,0.15),lons:rngA(6.6,10.2,0.2)}:{lats:[44.8,45.3,45.8,46.3,46.8,47.3,47.8],lons:[6.6,7.3,8.0,8.7,9.4,10.1]},GRID_E=FINEA?rngA(10.4,13.6,0.2):[10.8,11.5,12.2,12.9,13.6];
/* Osten (Dolomiten, Venetien, Friaul) nur, wenn Toblach gewählt ist */
/* Zielgebiet immer die ganze Ebene von Turin bis Udine (Pilotenvorgabe) – darum immer auch das östliche Windraster */
const eastOn=()=>true;
/* Windfeld: Standard Westalpen, mit Toblach nach Osten, bei eigenem Startplatz so weit erweitert, dass er drin liegt (gleiche Maschenweite) */
/* Start im Osten (Filzmoos, 13,5° O): das Rechengebiet endete bei 13,8° O – bei Nordwestwind trieb jede Fahrt nach 30 min über den Rand und die Meldung nannte fälschlich das Gelände
   (Frage David 27.12.2026). Mit einem Startplatz östlich von 12,9° O reicht es darum bis 15,6° O (Kärnten, Steiermark, Slowenien); sonst bleibt alles wie bisher. */
const EASTX=15.6,eastX=()=>allS().some(s=>(P.sites||[]).includes(s.id)&&s.lon>12.9);
const aGrid=()=>{const E=eastOn(),c=P.cust&&(P.sites||[]).includes('cust')&&isFinite(+P.cust.lat)&&isFinite(+P.cust.lon)?P.cust:null;
  const lats=GRID.lats.slice(),lons=E?GRID.lons.concat(GRID_E):GRID.lons.slice(),sa=lats[1]-lats[0],so=lons[1]-lons[0];let k=E?'|E':'';
  if(c){const la=+c.lat,lo=+c.lon;if(la>lats[lats.length-1]+4.5||la<lats[0]-3||lo<lons[0]-5||lo>lons[lons.length-1]+6)throw new Error(c.n+' liegt zu weit von den Alpen entfernt – für eine Alpenüberquerung einen Startplatz im Alpenraum oder Vorland wählen (Weitfahrt rechnet von überall).');
    while(lats[lats.length-1]<la+0.6)lats.push(+(lats[lats.length-1]+sa).toFixed(3));while(lats[0]>la-0.6)lats.unshift(+(lats[0]-sa).toFixed(3));
    while(lons[lons.length-1]<lo+0.8)lons.push(+(lons[lons.length-1]+so).toFixed(3));while(lons[0]>lo-0.8)lons.unshift(+(lons[0]-so).toFixed(3));
    if(lats.length!==GRID.lats.length||lons.length!==(E?GRID.lons.length+GRID_E.length:GRID.lons.length))k+='|'+lats[0]+','+lats[lats.length-1]+','+lons[0]+','+lons[lons.length-1]}
  if(eastX()){while(lons[lons.length-1]<EASTX+.2)lons.push(+(lons[lons.length-1]+so).toFixed(3));k+='|O'}
  return{lats,lons,k}};
/* Gelände Osten 12.0–13.9°E: Copernicus-DEM-Punktwerte über Open-Meteo, 4 Abrufe, danach im Browser gespeichert */
const MONTH_E=30*864e5;
const DEM_E='-2,-4,-3,-3,-2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,-3,-4,-4,-2,-2,-3,-3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,16,41,-4,-4,-4,2,-3,-4,-3,-3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,10,11,99,2,0,-1,-4,0,-4,-2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,17,97,164,-1,2,-1,-4,-2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,124,179,250,-1,0,0,0,4,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,16,103,170,203,326,1,-2,-3,0,-3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,40,104,210,305,337,1,0,-1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,58,158,237,332,353,4,1,-1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,106,218,297,284,418,7,3,-1,0,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,30,104,158,144,226,167,8,5,3,0,2,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,33,115,213,259,424,413,12,9,6,3,4,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,16,0,84,178,294,337,339,19,16,12,8,6,4,-1,-2,0,0,-2,-2,-2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,73,213,26,24,19,15,10,6,5,2,1,3,-2,-2,-2,0,-2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,372,34,36,37,24,17,12,10,7,6,2,-1,-1,0,-3,-2,-2,-1,0,5,0,0,0,0,0,0,0,0,0,0,351,383,77,78,70,48,39,31,21,12,10,6,1,3,-1,-1,-1,1,2,-1,0,0,0,0,1,2,-1,0,0,202,310,336,320,131,275,290,66,63,46,29,18,13,8,11,9,8,9,7,3,8,4,4,3,0,0,5,7,6,3,194,114,252,259,264,149,139,113,142,113,47,33,23,15,14,13,10,15,12,16,16,12,9,12,11,10,9,12,17,105,38,298,480,274,227,124,906,430,324,315,185,83,58,38,23,23,14,21,23,28,36,34,27,31,27,29,32,33,35,116,42,61,71,154,123,862,587,771,925,528,669,332,134,162,458,29,52,66,51,40,48,55,55,57,56,54,67,67,64,66,77,84,100,382,351,837,1157,1209,241,307,526,664,1148,290,1278,1353,415,137,143,133,131,97,85,93,100,97,98,108,104,97,107,111,178,572,170,732,842,762,1066,985,350,317,342,520,911,477,1079,1797,1079,260,246,209,157,137,105,148,163,190,147,134,124,118,223,145,534,637,124,800,243,663,1795,614,1057,645,508,396,673,1557,857,772,790,691,245,220,197,143,182,162,197,196,178,174,482,845,499,568,647,673,183,796,508,1460,1236,838,1991,1160,478,1130,1281,666,1979,1318,1394,366,942,559,699,737,171,178,512,850,750,769,429,274,290,626,1188,1504,1903,1626,717,1284,1828,1823,1238,692,1309,757,1394,1707,1453,1083,833,545,841,597,909,197,232,1335,1389,938,945,640,581,1446,1650,1060,1618,1556,964,2100,2413,1609,1085,1678,1568,796,1931,1596,1970,1469,1425,534,1399,710,1130,439,271,242,1600,676,490,589,2238,1720,1732,817,1180,1036,2295,1630,1139,1854,1943,1541,1207,1261,904,1068,2026,964,1643,1898,1653,717,505,779,562,922,1101,838,1379,647,1667,1894,2018,1091,1197,1955,1665,2470,918,1849,2049,1905,1117,2318,1547,1555,825,1206,1675,1826,1689,1795,1825,641,1817,511,939,1206,856,1190,1003,1121,1354,1104,1302,882,930,915,772,1244,2011,2926,1273,1673,1424,1452,1385,847,1345,1210,1719,1677,1918,1349,1280,1619,1085,1317,1061,1382,1751,1594,1251,1765,1466,1422,813,602,551,552,721,2251,2243,2124,1602,2260,2281,2177,1999,1743,1658,1291,1712,1458,1406,2064,1785,1596,1643,1336,1127,695,588,616,752,678,742,951,1430,920,583,489,2128,2419,2287,2401,2113,2137,1642,2022,2440,1997,1635,2070,1978,1352,1058,877,703,1072,1393,1280,920,980,1590,1140,1077,1007,992,753,723,635,1105,1447,1664,1185,1191,1602,1516,1172,1245,1538,1761,1905,2322,1955,2272,1311,1091,614,605,617,585,1232,1186,1681,1875,1323,1013,555,1102,1396,1013,1254,1340,1075,2155,2003,2052,1872,1452,1830,2485,1777,1740,1268,764,1003,641,2095,1991,1914,1953,1605,1618,1874,930,689,554,588,1198,805,985,1401,1390,2267,2393,1816,2656,1609,2248,2409,2054,2465,2228,1883,707,1173,1646,1006,1209,1363,1733,2399,1268,1531,926,1162,1343,835,1961,1750,1666,1758,2087,1597,1626,2522,2439,2053,2358,2142,2102,1369,1554,1102,1459,2238,2157,2588,1883,1719,2380,1142,1050,933,1258,1965,2583,1311,1217,1086,1122,1807,1637,2156,1804,1604,2435,2340,2500,2903,2478,2632,1509,1259,1640,1727,2614,2464,2461,1051,1779,2499,2099,2095,1954,1973,2226,1347,1476,2069,1970,1142,1632,2006,1867,1917,2561,2551,1616,2142,2858,2404,2469,2373,1671,2573,1687,2569,2542,1498,1893,2591,2687,1623,1975,2185,3128,2484,1752,2805,1780,1824,1718,1642,1797,1749,1301,1503,2256,3006,2152,2841,2518,3031,2295,1498,2237,2531,3016,2333,2192,1888,2012,1453,1350,1334,1328,2056,1833,1900,1306,1917,1452,1742,1260,1019,1110,1708,1745,1886,2378,1650,2020,1641,1931,1948,2422,2150,1472,2610,2663,1236,2479,1564,1668,1572,1351,1678,1585,2025,1998,1566,1727,2517,1206,1490,1469,1192,1769,2023,1299,1635,961,857,1264,2088,1844,1244,1399,1649,2025,1752,1306,1825,1936,1142,1928,1439,1177,1334,1450,1946,1626,2065,1987,1412,2263,1453,1721,2016,1917,1806,2099,2194,2017,1725,1558,1224,1291,1070,1268,1068,1230,749,1272,1122,749,827,932,1448,1681,1207,1457,1685,1177,1549,1557,1769,1960,2210,1267,1675,1355,935,1668,1656,1523,1729,1373,1376,1628,2057,1359,859,763,1574,1294,1048,1681,1135,798,1381,1287,931,991,1082,1009,1273,934,1565,1753,1351,1188,1420,958,696,1448,931,1537,999,1479,1656,1657,1035,943,767,837,1081,1233,2708,2109,1291,716,890,886,1048,1258,1126,1201,1067,947,717,680,643,509,717,1036,1571,1111,733,1248,812,995,1287,1571,1894,741,1827,1825,1782,1520,1132,568,1596,1436,1065,970,1804,1909,2245,1927,1880,1509,1441,879,1551,522,759,1368,1419,1406,643,1038,1034,2311,1384,1000,1538,1237,1770,1364,1795,1567,1552,1739,959,951,989,1111,1390,623,516,1378,1246,874,1095,1355,824,490,1500,1435,872,1362,1477,1424,1173,999,963,1985,792,731,592,1272,781,630,911,820,1200,1331,1081,1702,525,1342,766,754,1351,787,953,998,477,838,1288,912,773,754,1019,1603,1540,869,713,1023,670,780,759,449,976,1139,1500,1134,1432,1321,1152,594,1101,894,1778,1669,1090,841,461,844,1106,921,792,555,1039,1400,922,1243,981,914,471,551,861,439,875,897,897,1123,773,538,739,1355,1245,778,746,1413,1108,480,472,451,499,615,609,600,530,533,533,696,704,1124,835,557,493,428,436,1032,721,920,736,796,489,470,882,1125,1684,737,647,948';
async function ensureDemEast(){
  if(B.DEM.grids.some(g=>g.id==='east'))return;
  const g={id:'east',src:'Copernicus DEM 90 m (Open-Meteo, Punktwerte ~7 km)',lat0:44.8,lon0:12.0,dlat:0.0625,dlon:0.0625,ny:49,nx:31};
  /* fest eingebaut (Copernicus DEM 90 m, Stand 03.12.2026) – kein Abruf mehr nötig */
  let z=DEM_E.split(',').map(Number);if(z.length!==g.ny*g.nx){const s=W.LS.get('bw2dem_east');z=s?s.split(',').map(Number):null}
  if(!z||z.length!==g.ny*g.nx){
    const pts=[];for(let i=0;i<g.ny;i++)for(let j=0;j<g.nx;j++)pts.push([+(g.lat0+i*g.dlat).toFixed(4),+(g.lon0+j*g.dlon).toFixed(4)]);z=[];
    for(let k=0;k<pts.length;k+=380){const ch=pts.slice(k,k+380);const jj=await W.om('https://api.open-meteo.com/v1/forecast?'+B.qs({latitude:ch.map(p=>p[0]).join(','),longitude:ch.map(p=>p[1]).join(','),daily:'temperature_2m_max',forecast_days:1,timezone:'GMT'}),MONTH_E),Pm=(Array.isArray(jj)?jj:[jj]).map(x=>({elev:x&&x.elevation}));
      if(Pm.length!==ch.length)throw new Error('Geländedaten Osten unvollständig');Pm.forEach(x=>z.push(Math.round(x.elev==null?-999:x.elev)))}
    W.LS.set('bw2dem_east',z.join(','))}
  /* vor die groben Raster (eu2), sonst gewinnt in terrMax das grobe Raster */g.z=z;const i=B.DEM.grids.findIndex(q=>q.coarse);if(i<0)B.DEM.grids.push(g);else B.DEM.grids.splice(i,0,g);B.DEM.ver++;try{MD.redraw(true)}catch(e){}
}
/* Startorte der Alpenüberquerung (Ortslage, nicht die genaue Startwiese) */
/* Liste in sites-tpl.js (ALP_STARTS), damit auch «Mein Profil → Widget» die Startorte kennt (20.12.2026) */
const STARTS=window.ALP_STARTS;
/* eigener Startplatz (SET.A.cust) zusätzlich zu den festen Startorten */
const allS=()=>STARTS.concat(P.cust&&isFinite(+P.cust.lat)?[{id:'cust',n:P.cust.n||'Eigener Startplatz',lat:+P.cust.lat,lon:+P.cust.lon,elev0:Math.round(B.elev(+P.cust.lat,+P.cust.lon)||500)}]:[]);
if(P.wk==null)P.wk=15;if(!P.sites)P.sites=STARTS.map(s=>s.id);if(!P.tobl){P.tobl=1;if(!P.sites.includes('toblach'))P.sites.push('toblach')}if(!P.apV1){P.apV1=1;P.cat=P.cat||{};for(const a of B.APS)if(P.cat['AP_'+a[0]]==null)P.cat['AP_'+a[0]]=a[0]==='MXP'?'hard':(['MXP','LIN','BGY'].includes(a[0])?(P.cat.MIL||a[3]):(P.cat.CTR||a[3]))}if(!P.filz){P.filz=1;if(!P.sites.includes('filzmoos'))P.sites.push('filzmoos')}if(!P.days)P.days=3;
const REFS0=[[45.07,7.69,'Turin'],[45.47,7.88,'Ivrea'],[45.32,8.42,'Vercelli'],[45.446,8.62,'Novara'],[45.19,9.16,'Pavia']],REFS_E=[[45.67,12.24,'Treviso'],[45.96,12.66,'Pordenone'],[46.06,13.24,'Udine']];
let REFS=REFS0;
const yieldUI=()=>new Promise(r=>setTimeout(r,12));
/* Rechnung in Häppchen (Ziel: Oberfläche bleibt bedienbar): höchstens ~30 ms am Stück rechnen, dann kurz abgeben.
   Fortschritt nur über den Ladebalken (BWNET.flight liest «… N von M …»), nicht über ein volles render() je Start –
   das baute bei jedem Start die ganze Seite samt Windtabelle neu und kostete mehr Zeit als die Rechnung selbst. */
const msNow=()=>typeof performance!=='undefined'&&performance.now?performance.now():Date.now();let ySl=0;
async function slice(msg){if(msg!=null)A.msg=msg;if(msNow()-ySl<30)return;if(window.BWNET&&window.BWNET.flight)window.BWNET.flight(A.msg,'alps');else render();await new Promise(r=>setTimeout(r,0));ySl=msNow()}
/* ---------- Rechen-Helfer (Web Worker alpw.js), Rechenzeit 16.12.2026 ----------
   Die Starts werden auf mehrere Helfer verteilt; jeder rechnet mit demselben core.js wie die Seite (bitgleich, test/t_perfgleich.mjs).
   Anzahl nach Prozessorkernen, auf Handys und bei wenig Speicher kleiner (jeder Helfer hält eine Kopie des Windfelds, ~100 MB).
   Ohne Worker (Claude-Artefakt, Node-Tests, Fehler) rechnet die Seite selbst in Häppchen. */
const AW={ws:null,off:false,pk:null};let awId=0;
function awCount(){if(W.awN)return W.awN;const N=typeof navigator!=='undefined'?navigator:{},hc=+N.hardwareConcurrency||2;let n=Math.min(hc-1,6);if(N.deviceMemory&&N.deviceMemory<=4)n=Math.min(n,2);if(/Mobi|Android|iPhone|iPad/i.test(N.userAgent||''))n=Math.min(n,3);return Math.max(1,n)}
function awUse(){return FINEA&&!AW.off&&!W.noWorker&&typeof Worker!=='undefined'}
function awCore(){const s=document.querySelector&&document.querySelector('script[src*="core.js"]');return s&&s.src?s.src:'core.js'}
/* Beenden (Fehler oder «Abbrechen»): offene Aufträge sofort zurückweisen, sonst wartete die Rechnung 60 s auf die Zeitgrenze */
function awKill(why){if(AW.ws)for(const w of AW.ws){try{w.terminate()}catch(e){}if(w.q){const x=new Error(why||'Rechen-Helfer beendet');if(why)x.cancel=true;for(const p of w.q.values())try{p.no(x)}catch(e){}w.q.clear()}}AW.ws=null}
function awFail(e){AW.off=true;awKill();try{console.warn('Rechen-Helfer aus, Seite rechnet selbst:',e&&e.message||e)}catch(x){}}
function awStart(){if(AW.ws)return AW.ws;const n=awCount(),core=awCore();AW.ws=[];
  for(let i=0;i<n;i++){const w=new Worker('alpw.js');w.q=new Map();w.st={};
    w.onmessage=e=>{const d=e.data,p=w.q.get(d.id);if(!p)return;w.q.delete(d.id);if(d.err)p.no(new Error(d.err));else p.ok(d)};
    w.onerror=e=>{const x=new Error('Rechen-Helfer: '+(e&&e.message||'Fehler'));for(const p of w.q.values())p.no(x);w.q.clear()};
    w.postMessage({core});AW.ws.push(w)}
  return AW.ws}
/* Antwort je Auftrag; bleibt ein Helfer 60 s stumm (z. B. vom Browser beendet), rechnet die Seite selbst weiter */
function awSend(w,msg,tr){return new Promise((ok,no)=>{const id=++awId,tm=setTimeout(()=>{if(w.q.delete(id))no(new Error('Rechen-Helfer antwortet nicht'))},60000);
  w.q.set(id,{ok:d=>{clearTimeout(tm);ok(d)},no:e=>{clearTimeout(tm);no(e)}});w.postMessage(Object.assign(msg,{id}),tr||[])})}
/* Windfeld als je ein Puffer für tab, cl, tt (Länge je Rasterpunkt in L, -1 = fehlt), einmal je Feld */
function awPack(F){if(AW.pk&&AW.pk.F===F)return AW.pk;const meta={},packs={};
  for(const k of Object.keys(F)){if(k==='tab'||k==='cl'||k==='tt'||k==='gp'||k==='_ps')continue;meta[k]=F[k]}
  for(const k of ['tab','cl','tt','gp']){/* gp: Druckflächen für FL-Grenzen (C-01) */const T=F[k];if(!T)continue;let C=null,n=0;const L=T.map(row=>row==null?null:row.map(a=>{if(!a)return-1;C=C||a.constructor;n+=a.length;return a.length}));if(!C)continue;
    const buf=new C(n);let o=0;for(const row of T)if(row)for(const a of row)if(a){buf.set(a,o);o+=a.length}packs[k]={ctor:C.name,L,buf:buf.buffer}}
  return AW.pk={F,meta,packs}}
/* Daten, die einem Helfer noch fehlen (Gelände, Windfeld, Flachland, Lufträume je Höhe, Vorausschau) */
function awSync(w,K,ceil){const m={},tr=[];if(w.st.K!==K){w.st.K=K;w.st.pot={}}/* Vorausschau gilt nur für diese Rechnung */
  if(w.st.dem!==B.DEM.grids||w.st.demV!==B.DEM.ver||w.st.noAlp!==!!B.DEM.noAlp){m.dem={grids:B.DEM.grids,noAlp:!!B.DEM.noAlp};w.st.dem=B.DEM.grids;w.st.demV=B.DEM.ver;w.st.noAlp=!!B.DEM.noAlp}
  m.corr={k:B.CORR.k,dd:B.CORR.dd,on:B.CORR.on};
  /* feines Gelände: Höchstwert-Kacheln (je 320 KB) und Schalter; die Stufen-Felder rechnet der Helfer selbst (gleicher Code → gleiche Werte) */
  if(B.DEM.mt&&(w.st.mtN!==B.DEM.mt.size||w.st.noFc!==!!B.DEM.noFc)){const L=[];for(const[t,T]of B.DEM.mt)if(!(w.st.mtH&&w.st.mtH.has(t)))L.push({t,z:T.z,la:T.la,lo:T.lo});m.mt=L;m.noFc=!!B.DEM.noFc;w.st.mtN=B.DEM.mt.size;w.st.noFc=!!B.DEM.noFc;w.st.mtH=new Set(B.DEM.mt.keys())}
  /* Modellfelder der Streuung (je ein Puffer wie das Windfeld), einmal je Satz */
  if(w.st.ens!==K.ens){w.st.ens=K.ens;m.ens=K.ens?K.ens.map(E=>{const pk=awPack(E),packs={};for(const k in pk.packs){const b=pk.packs[k].buf.slice(0);packs[k]=Object.assign({},pk.packs[k],{buf:b});tr.push(b)}return{meta:pk.meta,packs}}):null}
  if(w.st.F!==K.F){const pk=awPack(K.F),packs={};for(const k in pk.packs){const b=pk.packs[k].buf.slice(0);packs[k]=Object.assign({},pk.packs[k],{buf:b});tr.push(b)}m.field={meta:pk.meta,packs};w.st.F=K.F;w.st.pot={}}
  if(w.st.plain!==K.plain){const g=K.plain;m.plain={lat0:g.lat0,lon0:g.lon0,dlat:g.dlat,dlon:g.dlon,ny:g.ny,nx:g.nx,flat:g.flat,D:g.D,n:g.n,box:g.box};w.st.plain=K.plain;w.st.pot={}}
  w.st.z=w.st.z||{};if(w.st.z[ceil]!==K.zones[ceil]){m.zones={[ceil]:K.zones[ceil]};w.st.z[ceil]=K.zones[ceil]}
  return awSend(w,m,tr)}
/* Starts I mit Maximalhöhe ceil rechnen. Vorausschau je Tag wie auf der Seite vom ersten Start in I, der sie braucht – zuerst (parallel), dann an alle Helfer. */
async function awSims(K,I,ceil,prog,ex){const ws=awStart();await Promise.all(ws.map(w=>awSync(w,K,ceil)));
  K.pq=K.pq||{};const DK=I.map(i=>K.dkOf(i,ceil)),U=[...new Set(DK)],need=[];for(const dk of U)if(!K.pq[dk])need.push(K.potA(I[DK.indexOf(dk)],ceil));
  if(need.length){let k=0;await Promise.all(ws.map(async w=>{while(k<need.length){const q=need[k++],d=await awSend(w,{job:'pot',key:q.dk,a:q.a});K.pq[q.dk]=d.Q}}))}
  await Promise.all(ws.map(w=>{const m={};for(const dk of U)if(!w.st.pot[dk]){m[dk]=K.pq[dk];w.st.pot[dk]=1}return Object.keys(m).length?awSend(w,{pots:m}):null}));
  const out=new Array(I.length);let k=0,done=0;
  await Promise.all(ws.map(async w=>{while(k<I.length){const j=k++,o=Object.assign(K.simO(I[j],ceil),{potKey:DK[j]},ex);out[j]=(await awSend(w,{job:'sim',o})).r;done++;if(prog)prog(done)}}));
  return out}
let awT=0;function awProg(){const t=msNow();if(t-awT<100)return;awT=t;if(window.BWNET&&window.BWNET.flight)window.BWNET.flight(A.msg,'alps')}
function nearPlace(lat,lon){let b=null,bd=1e9;for(const l of MD.labels){if(l.k!=='pl'||l.r>2)continue;const d=B.dist(lat,lon,l.lat,l.lon);if(d<bd){bd=d;b=l}}
  return b?(bd<2?'bei '+b.t:Math.round(bd)+' km '+B.rose(B.bearing(b.lat,b.lon,lat,lon))+' von '+b.t):lat.toFixed(3)+'°N '+lon.toFixed(3)+'°E'}

/* ---------- E5: Gebirgsüberquerung mit Gebirgswahl ----------
   Standard «Alpen» rechnet unverändert über run(). Andere Gebirge: ein Datensatz gebirge/<id>.json (tools/gebirge.js), erst bei der Wahl geladen.
   Für diese Gebirge sind KEINE Fachregeln hinterlegt (Föhn/Lee, Mindesthöhen, Saison, Start- und Landegebiete): es zählen nur Gelände, Wind,
   Luftraum und die eigenen Einstellungen (Mindest-Überhöhung, Überhöhung je Gipfelwind, flaches Gelände bis …). Fragen: docs/gebirge-fragen.md. */
const GEBS=[['alpen','Alpen (West und Ost)'],['pyrenaeen','Pyrenäen'],['tatra','Tatra'],['karpaten','Karpaten'],['skandinavien','Skandinavisches Gebirge']];
const gebId=()=>GEBS.some(g=>g[0]===P.geb)?P.geb:'alpen',GEBD={};
async function gebLoad(id){if(!GEBD[id])GEBD[id]=fetch('gebirge/'+id+'.json').then(r=>{if(!r.ok)throw new Error('Datensatz für dieses Gebirge ist noch nicht erzeugt.');return r.json()}).catch(e=>{delete GEBD[id];throw e});
  const d=await GEBD[id],gid='geb_'+id;
  if(!B.DEM.grids.some(g=>g.id===gid)){const s=atob(d.dem.b64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);const z=new Int16Array(u.buffer);
    if(z.length!==d.dem.ny*d.dem.nx)throw new Error('Geländedaten des Gebirges unvollständig');
    const g=Object.assign({id:gid,src:d.quelle},d.dem,{z});delete g.b64;if(d.dem.zx){const t=atob(d.dem.zx),v=new Uint8Array(t.length);for(let i=0;i<t.length;i++)v[i]=t.charCodeAt(i);g.zx=new Int16Array(v.buffer);if(g.zx.length!==z.length)throw new Error('Geländedaten des Gebirges unvollständig');B.DEM.grids.unshift(g);B.DEM.ver++;return d}const i=B.DEM.grids.findIndex(x=>x.coarse);if(i<0)B.DEM.grids.push(g);else B.DEM.grids.splice(i,0,g);B.DEM.ver++}
  return d}
/* Seite des Hauptkamms: Vorzeichen des Kreuzprodukts zum nächsten Kammabschnitt (Länge mit cos(Breite) gestaucht); 0 = kein Kamm */
function crestSide(C,lat,lon){if(!C||C.length<2)return 0;let bd=1e9,sg=0;const k=Math.cos(lat*Math.PI/180);
  for(let i=1;i<C.length;i++){const ax=C[i-1][0]*k,ay=C[i-1][1],bx=C[i][0]*k,by=C[i][1],px=lon*k,py=lat,dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy||1e-12,t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/L)),qx=ax+t*dx-px,qy=ay+t*dy-py,d=qx*qx+qy*qy;
    if(d<bd){bd=d;const c=dx*(py-ay)-dy*(px-ax);sg=c>0?1:c<0?-1:0}}return sg}
/* Wetter an den Landeorten in Paketen zu 8 Orten (31.12.2026): die Pakete werden gleichzeitig angefordert statt eines nach dem anderen (die Warteschlange hinter W.om
   lässt zwei Abrufe zugleich zu) und in derselben Reihenfolge abgelegt. Schlägt eines fehl, bleiben wie bisher die Pakete davor und A.landErr nennt den Fehler. */
async function landLoad(pts){const jobs=[];for(let i=0;i<pts.length;i+=8){const ch=pts.slice(i,i+8);jobs.push(W.om(B.urlLanding(ch)).then(j=>({ch,Pm:B.parseOM(j)})))}
  for(const j of jobs)j.catch(()=>{});
  try{for(const j of jobs){const{ch,Pm}=await j;Pm.forEach((x,k)=>{if(ch[k])A.land.push({lat:ch[k][0],lon:ch[k][1],P:x})})}}catch(e){A.landErr=W.errText(e)}}
async function runGeb(){const id=gebId();W.newAct&&W.newAct('alpen');
  if(A.busy)return;A.busy=true;const JB=W.jobStart(A),ck=()=>W.jobLive(JB);A.res=null;A.err='';A.msg='Lade Gebirge …';A.foehn=null;A.land=[];A.landErr=null;A.gebMiss=null;(ck(),render());
  try{const D=await gebLoad(id),bb=D.bb,c=P.cust&&isFinite(+P.cust.lat)&&isFinite(+P.cust.lon)?P.cust:null;
    if(!c)throw new Error('Für dieses Gebirge sind keine Startgebiete hinterlegt. Bitte einen eigenen Startplatz wählen.');
    const S={id:'cust',n:c.n||'Eigener Startplatz',lat:+c.lat,lon:+c.lon};
    if(S.lat<bb[0]-1||S.lat>bb[1]+1||S.lon<bb[2]-1.5||S.lon>bb[3]+1.5)throw new Error(S.n+' liegt ausserhalb des Gebiets dieses Gebirges.');
    if(window.BWF&&window.BWF.ensureDemLocal)try{await window.BWF.ensureDemLocal(S.lat,S.lon,t=>{if(!JB.c){A.msg=t;render()}})}catch(e){}
    const e0=B.elev(S.lat,S.lon,false);if(e0==null)throw new Error(B.demWhy({nodemAt:[S.lat,S.lon]}));S.elev0=Math.round(e0);
    const side0=crestSide(D.crest,S.lat,S.lon);if(!side0)throw new Error('Hauptkamm im Datensatz fehlt – keine Zielseite bestimmbar.');
    const fd=Math.min(8,(+P.days||3)+1),model=P.model!=='best_match'&&!B.modelCovers(P.model,bb)?'best_match':P.model,area=(bb[1]-bb[0])*(bb[3]-bb[2]),st=+Math.max(FINEA?0.15:0.5,Math.sqrt(area/(FINEA?500:60))).toFixed(2);
    const gk='geb|'+id+'|'+model+'|'+fd;A.msg='Lade Windfeld …';(ck(),render());
    if(!A.grid[gk])A.grid[gk]=await W.fetchField(rng(bb[0],bb[1],st),rng(bb[2],bb[3],+(st*1.4).toFixed(2)),model,B.PL_ALP,!FINEA,fd,'Gebirgsüberquerung');
    A.gk=gk;const F=A.grid[gk];if(F.tv0===Infinity)throw new Error('Das gewählte Modell liefert keine Höhenwinde.');A.gebModel=model;
    A.msg='Lade Lufträume …';(ck(),render());const AZ=window.BWF&&window.BWF.airZonesFor?await window.BWF.airZonesFor(D.laender||[]):{zones:[],miss:D.laender||[]};A.gebMiss=AZ.miss;
    const zones=B.prepZones(AZ.zones,P.cat,P.margin,P.ceil),idx=B.buildIndex(zones);
    try{A.ssurf={cust:B.parseOM(await W.om(B.urlSurface([S])))[0]};A.tz=A.ssurf.cust&&A.ssurf.cust.tz||null}catch(e){A.ssurf=null}
    A.msg='Suche flaches Gelände auf der anderen Seite …';(ck(),render());(await yieldUI(),ck());
    const plain=A.plain=B.buildPlain({lat0:bb[0],lon0:bb[2],lat1:bb[1],lon1:bb[3],maxElev:P.flatMax,lakes:[],side:(la,lo)=>crestSide(D.crest,la,lo)===-side0});
    if(!plain.n)throw new Error('Kein flaches Gelände unter '+P.flatMax+' m auf der anderen Seite gefunden – Grenzwert prüfen.');
    const step=P.step*60000,now=Date.now(),starts=[];
    for(let d=0;d<Math.min(8,P.days);d++){if(W.dayIn&&!W.dayIn(P,d,A.tz))continue;const su=B.sunDay(now,d,S.lat,S.lon,A.tz),FX=W.startFix&&W.startFix(P,d,now,A.tz);
      for(let s=FX||Math.ceil(Math.max(su.rise,now+15*60000)/step)*step;FX?s===FX:s<=su.set-P.sunBuf*60000-90*60000;s=FX?s+1:s+step)if(s>=F.tv0&&s+2*3600000<=F.tv1+3600000&&(!FX||s>now))starts.push({t:s,ss:su.set,S})}
    if(!starts.length)throw new Error('Kein Startzeitpunkt zwischen Sonnenaufgang und Sonnenuntergang im Prognosezeitraum.');
    const res=[];
    ySl=msNow();for(let i=0;i<starts.length;i++){ck(),await slice('Berechne Start '+(i+1)+' von '+starts.length+' …');
      const r=B.simulate({climb:SET.th&&SET.th.mRateNo,cloud:W.cloudOpt(),shear:W.shearLim(),F,lat:S.lat,lon:S.lon,elev:S.elev0,t0:starts[i].t,maxH:W.hotMaxH(P.maxH),ceil:P.ceil,clr:P.clr,wk:P.wk,margin:P.margin,desc:P.desc,sunSet:starts[i].ss,sunBuf:P.sunBuf,K:110,plain,idx});
      if(r.why)r.why=r.why.replace('flaches Gelände in Italien','flaches Gelände auf der anderen Seite');
      r.i=i;r.site=S;r.alt=null;r.sv=A.ssurf&&A.ssurf.cust?B.evalHour(A.ssurf.cust,r.t0,SET.th):null;res.push(r)}
    for(const r of res)if(r.ok)coastCut(r,plain);
    A.msg='Lade Nebel- und Bodenwinddaten für die Landeorte …';(ck(),render());
    const pts=[];for(const r of res)if(r.ok){const la=+r.end.lat.toFixed(1),lo=+r.end.lon.toFixed(1);if(!pts.some(p=>p[0]===la&&p[1]===lo))pts.push([la,lo])}
    await landLoad(pts);
    for(const r of res)judge(r);
    ck();A.res=res;{const v=ranked().filter(x=>x.ok&&x.lv<2&&x.path&&x.path.length>1);A.sel=v.length?v[0].i:null}A.msg='';
  }catch(e){if(JB.c){if(W.jobOf(A)===JB){A.msg='';render()}return}A.msg='';A.err=e&&e.code?W.errText(e):(e&&e.message)||String(e)}
  if(JB.c)return;A.busy=false;render();
}
function gebBox(){const id=gebId();if(id==='alpen')return'';const D=GEBD[id];
  return'<div class="box l1"><b>Für dieses Gebirge sind noch keine Fachregeln hinterlegt – nur Gelände, Wind und Luftraum.</b> Es gelten deine eigenen Einstellungen. Hauptkamm aus dem Gelände abgeleitet, ungeprüft. Seen werden nicht erkannt.'+
    (A.gebMiss&&A.gebMiss.length?'<br><b>Keine Luftraumdaten für '+esc(A.gebMiss.join(', '))+' – Luftraum selbst prüfen.</b>':'')+'</div>'}
/* ---------- Pyrenäenüberquerung (David 27.12.2026: gleiche Struktur wie die Alpen) ----------
   Ziel ist wie bei den Alpen nicht «irgendwo flach», sondern die grosse Ebene hinter den Bergen: von Frankreich aus das Ebro-Becken mit der katalanischen Senke,
   von Spanien aus das Aquitanische Becken bis ins Lauragais, dazu das Roussillon. Täler im Gebirge (Jaca, Cerdanya, Luchon) zählen nicht. Die Umrisse [Länge, Breite] folgen dem Fuss der Vorberge;
   welche Zellen darin flach sind, prüft buildPlain (Höhe, Hangspanne) wie in der Po-Ebene. Refs = Orte für Nebel und Hochnebel.
   Luftraum: openAIP ES und FR. Klasse A (Barcelona) und die Schiessgebiete Bardenas und San Gregorio sind hier hart gesperrt, Gefahrenzonen werden gemeldet; Andorra hat keine Daten (nur Hinweis, die Ampel bleibt davon unberührt – David 27.12.2026). */
const PYR={bb:[41,44,-2.5,3.4],tgt:{
  S:{n:'Ebro-Becken',tz:'Europe/Madrid',p:[[-2.5,42.62],[-2,42.68],[-1.55,42.62],[-1.2,42.45],[-.85,42.28],[-.4,42.2],[.05,42.14],[.35,42.02],[.7,41.97],[1.05,41.97],[1.45,41.85],[1.75,41.85],[1.95,41.7],[2.1,42.02],[2.35,42.02],[2.4,41.85],[2.75,42.2],[2.85,42.38],[3.4,42.4],[3.4,41],[-2.5,41]],refs:[[42.14,-.41,'Huesca'],[42.04,.13,'Barbastro'],[41.62,.62,'Lleida'],[41.65,-.89,'Zaragoza'],[42.06,-1.61,'Tudela'],[41.58,1.62,'Igualada']]},
  N:{n:'Aquitanisches Becken',tz:'Europe/Paris',p:[[-2.5,43.45],[-1.55,43.45],[-1.1,43.38],[-.75,43.27],[-.55,43.18],[-.2,43.17],[.1,43.14],[.4,43.13],[.75,43.08],[1.1,43.1],[1.45,43.07],[1.75,43.07],[2,43.1],[2.4,43.12],[2.7,43],[2.7,42.72],[2.65,42.6],[2.85,42.5],[3.1,42.52],[3.4,42.6],[3.4,44],[-2.5,44]],refs:[[43.3,-.37,'Pau'],[43.23,.07,'Tarbes'],[43.11,.73,'Saint-Gaudens'],[43.65,.59,'Auch'],[43.6,1.44,'Toulouse'],[42.7,2.89,'Perpignan']]}},
  /* Stauseen, grob [Breite von, bis, Länge von, bis]: Sotonera, Mequinenza */
  lakes:[[42.07,42.15,-.73,-.62],[41.2,41.42,-.1,.36]]};
const isPyr=()=>gebId()==='pyrenaeen';
if(P.flatPyr==null)P.flatPyr=500;if(P.pnear==null)P.pnear=true;
const inPoly=(R,la,lo)=>{let c=false;for(let i=0,j=R.length-1;i<R.length;j=i++){const[xi,yi]=R[i],[xj,yj]=R[j];if((yi>la)!==(yj>la)&&lo<(xj-xi)*(la-yi)/(yj-yi)+xi)c=!c}return c};
/* Seite: 'N' (Frankreich) oder 'S' (Spanien) des Hauptkamms, null solange der Datensatz fehlt; Kamm läuft von West nach Ost → links = Nord */
const pyrSide=(la,lo)=>{const D=PYR.D;if(!D)return null;const s=crestSide(D.crest,la,lo);return s>0?'N':s<0?'S':null},pyrTgt=S=>{const s=pyrSide(S.lat,S.lon);return s==='N'?'S':s==='S'?'N':null};
const tgtSide=t=>(la,lo)=>pyrSide(la,lo)===t&&!(window.FAR&&FAR.isLand&&FAR.isLand(la,lo)===false);/* Weiterfahrt nie über offenes Meer */
const pyrLoad=()=>gebLoad('pyrenaeen').then(d=>PYR.D=d);
/* Startplätze: eigene Plätze im Gebiet (auch die nur für die Weitfahrt), dazu der frei gewählte; P.plist = Kopie der gerechneten Plätze, damit beobachtete Fahrten sie auch ohne Kontoliste kennen */
const pyrIn=s=>s&&+s.lat>=PYR.bb[0]&&+s.lat<=PYR.bb[1]&&+s.lon>=PYR.bb[2]&&+s.lon<=PYR.bb[3];
function pyrSites(){const L=(W.farSites?W.farSites():[]).filter(s=>s.id!=='cust'&&pyrIn(s)).map(s=>({id:s.id,n:s.n,lat:s.lat,lon:s.lon,elev0:s.elev0}));
  for(const s of P.plist||[])if(s&&pyrIn(s)&&!L.some(x=>x.id===s.id)&&(P.psites||[]).includes(s.id)&&s.id!=='cust')L.push(Object.assign({},s));
  const c=P.pcust;if(c&&isFinite(+c.lat)&&isFinite(+c.lon))L.push({id:'cust',n:c.n||'Eigener Startplatz',lat:+c.lat,lon:+c.lon,elev0:c.elev});return L}
const pyrSel=()=>{const L=pyrSites();return Array.isArray(P.psites)?L.filter(s=>P.psites.includes(s.id)):L};
const pyrCat=()=>Object.assign({},P.cat,{A:'hard',Q:P.cat.Q==='hard'?'hard':'warn'}),pyrZone=z=>/BARDENAS|SAN GREGORIO/i.test(z.n||'')?Object.assign({},z,{k:'P'}):z;
const PYRG={lats:rng(40.5,44.5,.5),lons:rng(-3,4,1)},PYRF={lats:rng(37,47.5,.5),lons:rng(-7,5,1)};
async function runPyr(){W.newAct&&W.newAct('alpen');
  if(A.busy)return;A.busy=true;const JB=W.jobStart(A),ck=()=>W.jobLive(JB),say=t=>{if(!JB.c){A.msg=t;render()}};A.res=null;A.err='';A.foehn=null;A.land=[];A.landErr=null;A.southErr=null;A.gebMiss=null;A.msg='Lade Gelände der Pyrenäen …';(ck(),render());
  try{const D=await pyrLoad(),bb=PYR.bb,SS=pyrSel();if(!SS.length)throw new Error('Kein Startort gewählt.');
    for(const S of SS){if(!pyrIn(S))throw new Error(S.n+' liegt ausserhalb des Pyrenäen-Gebiets – einen Startplatz zwischen Zaragoza und Toulouse wählen (Weitfahrt rechnet von überall).');S.tgt=pyrTgt(S);if(!S.tgt)throw new Error(S.n+' liegt auf dem Hauptkamm – keine Zielseite bestimmbar.')}
    P.plist=SS.map(s=>({id:s.id,n:s.n,lat:s.lat,lon:s.lon,elev0:s.elev0}));
    const fd=Math.min(8,(+P.days||3)+1),model=P.model!=='best_match'&&!B.modelCovers(P.model,bb)?'best_match':P.model,gk='pyr|'+model+'|'+fd;say('Lade Windfeld …');
    if(!A.grid[gk])A.grid[gk]=await W.fetchField(rng(bb[0],bb[1],FINEA?.15:.5),rng(bb[2],bb[3],FINEA?.2:.7),model,B.PL_ALP,!FINEA,fd,'Pyrenäenüberquerung');
    ck();A.gk=gk;A.gebModel=model;const F=A.grid[gk];if(F.tv0===Infinity)throw new Error('Das gewählte Modell liefert keine Höhenwinde.');
    try{A.foehn=await foehnIdx()}catch(e){A.foehn=null}
    {const key='pyr|'+SS.map(s=>s.id+s.lat+','+s.lon).join('|');if(!A.ssurf||A.ssKey!==key)try{const Pm=B.parseOM(await W.om(B.urlSurface(SS)));A.ssurf={};A.ssKey=key;SS.forEach((s,i)=>{if(Pm[i])A.ssurf[s.id]=Pm[i]})}catch(e){A.ssurf=null}}
    for(const S of SS){const q=A.ssurf&&A.ssurf[S.id],e=q&&q.elev!=null?q.elev:S.elev0!=null?S.elev0:B.elev(S.lat,S.lon,false);if(e==null)throw new Error(B.demWhy({nodemAt:[S.lat,S.lon]}));S.elev0=Math.round(e)}
    A.tz=PYR.tgt[SS[0].tgt==='S'?'N':'S'].tz;
    say('Lade feines Gelände (einmalig) …');if(window.BWF&&window.BWF.alpTiles)await window.BWF.alpTiles(bb[0],bb[1],bb[2],bb[3]);
    const ens=window.BWF&&window.BWF.ensLoad?await window.BWF.ensLoad(PYRG,false,say).catch(()=>null):null;
    say('Lade Lufträume …');if(!(window.BWF&&window.BWF.airZonesFor))throw new Error('Lufträume nicht geladen – Berechnung ohne Luftraum wäre irreführend.');
    const AR=await window.BWF.airZonesFor(D.laender||['ES','FR','AD']);A.gebMiss=AR.miss;if(!AR.zones.length||AR.miss.some(x=>/^(ES|FR)$|Spanien|Frankreich/.test(x)))throw new Error('Lufträume von Spanien oder Frankreich nicht geladen – Berechnung ohne Luftraum wäre irreführend.');
    const RAW=AR.zones.map(pyrZone),cat=pyrCat(),zones=B.prepZones(RAW,cat,P.margin,P.ceil),idx=B.buildIndex(zones);
    const step=P.step*60000,now=Date.now(),res=[],GR=[];let nI=0;A.plains={};
    /* je Fahrtrichtung (Zielebene) eine Gruppe: Starts, Flachland, Vorausschau */
    for(const t of ['S','N']){const LS=SS.filter(s=>s.tgt===t);if(!LS.length)continue;const T=PYR.tgt[t];say('Suche flaches Gelände: '+T.n+' …');(await yieldUI(),ck());
      const plain=B.buildPlain({lat0:bb[0],lon0:bb[2],lat1:bb[1],lon1:bb[3],maxElev:P.flatPyr,lakes:PYR.lakes.map(b=>({b,q:[[b[2],b[0]],[b[3],b[0]],[b[3],b[1]],[b[2],b[1]]]})),side:(la,lo)=>inPoly(T.p,la,lo)&&!(window.FAR&&FAR.isLand&&FAR.isLand(la,lo)===false)});
      if(!plain.n)throw new Error('Kein flaches Gelände unter '+P.flatPyr+' m gefunden – Grenzwert prüfen.');A.plains[t]=plain;
      const mid=T.refs[2],starts=[];for(const S of LS)for(let d=0;d<Math.min(8,P.days);d++){const tz=B.zoneAt(S);if(W.dayIn&&!W.dayIn(P,d,tz))continue;const sr=B.sunDay(now,d,S.lat,S.lon).rise,ss=B.sunDay(now,d,mid[0],S.lon,tz).set,FX=W.startFix&&W.startFix(P,d,now,tz);
        for(let q=FX||Math.ceil(Math.max(sr,now+15*60000)/step)*step;FX?q===FX:q<=ss-P.sunBuf*60000-90*60000;q=FX?q+1:q+step)if(q>=F.tv0&&q+2*3600000<=F.tv1+3600000&&(!FX||q>now))starts.push({t:q,ss,S})}
      starts.sort((x,y)=>x.t-y.t);if(starts.length)GR.push({t,T,plain,starts})}
    if(!GR.length)throw new Error('Kein Startzeitpunkt zwischen Sonnenaufgang und Sonnenuntergang im Prognosezeitraum.');
    const nT=GR.reduce((a,g)=>a+g.starts.length,0),AZ={},AZz={[P.ceil]:zones},azOf=c=>{if(!AZ[c]){AZz[c]=B.prepZones(RAW,cat,P.margin,c);AZ[c]=B.buildIndex(AZz[c])}return AZ[c]};
    for(const G of GR){const {starts,plain,T}=G,POTA={},n0=nI;
      const dkOf=(i,ceil)=>new Date(starts[i].ss).toISOString().slice(0,10)+'|'+ceil,potA=(i,ceil)=>{const dk=dkOf(i,ceil),L=starts.filter(q=>new Date(q.ss).toISOString().slice(0,10)===dk.slice(0,10)).map(q=>q.t),lv=[];for(let z=600;z<=ceil;z+=600)lv.push(z);
          return{dk,a:{t0:Math.min(...L),t1:Math.min(starts[i].ss,Math.max(...L)+W.hotMaxH(P.maxH)*36e5),dtH:.5,res:.1,levels:lv,clr:P.clr}}},
        potOf=a=>B.potential(F,{t0:a.t0,t1:a.t1,dtH:a.dtH,res:a.res,levels:a.levels,ground:(la,lo)=>(B.terrMax(la,lo)||B.elev(la,lo,false)||500)+a.clr,term:(la,lo)=>-plain.d(la,lo)}),
        simO=(i,ceil)=>{const S=starts[i].S;return{climb:SET.th&&SET.th.mRateNo,cloud:W.cloudOpt(),shear:W.shearLim(),lat:S.lat,lon:S.lon,elev:S.elev0,t0:starts[i].t,maxH:W.hotMaxH(P.maxH),ceil,clr:P.clr,wk:P.wk,margin:P.margin,desc:P.desc,sunSet:starts[i].ss,sunBuf:P.sunBuf,K:110}},
        sim=(i,ceil,ix,ex)=>{const q=potA(i,ceil);if(!POTA[q.dk])POTA[q.dk]=potOf(q.a);return B.simulate(Object.assign(simO(i,ceil),{pot:POTA[q.dk],F,plain,idx:ix,ens},ex))};
      const WK=awUse()?{F,plain,potA,dkOf,simO,zones:AZz,n:starts.length,ens}:null;let R1=null;
      if(WK)try{R1=await awSims(WK,starts.map((_,i)=>i),P.ceil,k=>{A.msg='Berechne Start '+(n0+k)+' von '+nT+' ('+T.n+') …';awProg()})}catch(e){if(JB.c)throw e;awFail(e)}
      const part=[];for(let i=0;i<starts.length;i++){if(!R1)ck(),await slice('Berechne '+starts[i].S.n+' · Start '+(n0+i+1)+' von '+nT+' …');
        const r=R1?R1[i]:sim(i,P.ceil,idx),S=starts[i].S;if(r.why)r.why=String(r.why).replace(/flaches Gelände in Italien/g,'flaches Gelände: '+T.n).replace(/Landung nicht in Italien/g,'Landung nicht in der Zielebene ('+T.n+')');
        r.i=nI++;r.gi=i;r.tgt=G.t;r.site=S;r.sv=A.ssurf&&A.ssurf[S.id]?B.evalHour(A.ssurf[S.id],r.t0,SET.th):null;part.push(r)}
      await altPass({res:part,WK,sim,azOf,JB,ck,ix:r=>r.gi});
      const ok=part.filter(r=>r.ok);if(!P.pnear&&ok.length&&window.BWF.grid&&window.FAR&&FAR.longSim){say('Lade Windfeld hinter den Pyrenäen …');const kS=model+'|'+fd;let FS=null;
        try{if(!A.gridP||A.gridPk!==kS){A.gridP=await window.BWF.grid(PYRF,[950,900,850,800,700,600,500],true,null,fd,model||undefined,'Pyrenäenüberquerung weiter');A.gridPk=kS}FS=A.gridP}catch(e){A.southErr=W.errText(e)}
        if(FS)for(let q=0;q<ok.length;q++){ck(),await slice('So weit wie möglich weiter: '+(q+1)+' von '+ok.length+' Fahrten …');farOn(ok[q],plain,FS,idx,tgtSide(G.t))}}
      for(const r of part)if(r.ok)coastCut(r,plain);res.push(...part)}
    say('Lade Nebel- und Bodenwinddaten für die Landeorte …');ck();
    REFS=[].concat(...GR.map(g=>g.T.refs));const pts=[];for(const r of res)if(r.ok){const la=+r.end.lat.toFixed(1),lo=+r.end.lon.toFixed(1);if(!pts.some(p=>p[0]===la&&p[1]===lo))pts.push([la,lo])}REFS.forEach(p=>pts.push([p[0],p[1]]));
    await landLoad(pts);
    for(const r of res)judge(r);
    ck();A.res=res;{const v=ranked().filter(x=>x.ok&&x.lv<2&&x.path&&x.path.length>1);A.sel=v.length?v[0].i:null}A.msg='';W.saveSet();
  }catch(e){if(JB.c){if(W.jobOf(A)===JB){A.msg='';render()}return}A.msg='';A.err=e&&e.code?W.errText(e):(e&&e.message)||String(e)}
  if(JB.c)return;A.busy=false;render();
}
async function run(){if(isPyr())return runPyr();if(gebId()!=='alpen')return runGeb();W.newAct&&W.newAct('alpen');
  if(A.busy)return;A.busy=true;const JB=W.jobStart(A),ck=()=>W.jobLive(JB);A.res=null;A.err='';A.msg='Lade Windfeld …';(ck(),render());
  try{
    if(!B.DEM.grids.length)throw new Error('Geländedaten (dem.json) nicht geladen – Seite neu öffnen.');
    if(!ST.air)throw new Error('Luftraumdaten (airspace.json) nicht geladen – Berechnung ohne Luftraum wäre irreführend.');
    const E=eastOn(),XE=eastX(),AG=aGrid(),lons=AG.lons,gk=P.model+AG.k+'|'+Math.min(8,(+P.days||3)+1);REFS=E?REFS0.concat(REFS_E):REFS0;
    if(E)await ensureDemEast();
    if(P.cust&&P.sites.includes('cust')&&window.BWF&&window.BWF.ensureDemAround)try{await window.BWF.ensureDemAround(+P.cust.lat,+P.cust.lon,t=>{if(!JB.c){A.msg=t;render()}})}catch(e){}
    if(!A.grid[gk])A.grid[gk]=await W.fetchField(AG.lats,lons,P.model,B.PL_ALP,!FINEA,Math.min(8,(+P.days||3)+1),'Alpenüberquerung');
    A.gk=gk;const F=A.grid[gk];if(F.tv0===Infinity)throw new Error('Das gewählte Modell liefert keine Höhenwinde.');
    try{A.foehn=await foehnIdx()}catch(e){A.foehn=null}
    if(window.BWSYN&&!window.BWSYN.S.F)try{await window.BWSYN.load()}catch(e){}
    if(!ST.surf)await W.loadSurface().catch(()=>{});
    const SS=allS().filter(s=>P.sites.includes(s.id));if(!SS.length)throw new Error('Kein Startort gewählt.');
    {const AS=allS(),key=AS.map(s=>s.id+s.lat+','+s.lon).join('|');if(!A.ssurf||A.ssKey!==key)try{const Pm=B.parseOM(await W.om(B.urlSurface(AS)));A.ssurf={};A.ssKey=key;AS.forEach((s,i)=>{if(Pm[i])A.ssurf[s.id]=Pm[i]})}catch(e){A.ssurf=null}}
    {const tz=[...new Set(SS.map(s=>A.ssurf&&A.ssurf[s.id]&&A.ssurf[s.id].tz||null))];A.tz=tz.length===1?tz[0]:null}
    W.loadProfile(HASLE).then(render);
    const lakes=(ST.base?ST.base.lakes:[]).map(l=>{let a=90,b=-90,c=180,d=-180;const q=l.p.map(p=>{a=Math.min(a,p[0]);b=Math.max(b,p[0]);c=Math.min(c,p[1]);d=Math.max(d,p[1]);return[p[1],p[0]]});return{b:[a,b,c,d],q}});
    A.msg='Suche flaches Gelände in Italien …';(ck(),render());(await yieldUI(),ck());try{await W.baseP;await(W.vecP&&W.vecP())}catch(e){}
    /* feines Alpen-Gelände (dem_alpen/) für das Rechengebiet und die Startplätze, nur bei Bedarf geladen */
    if(window.BWF&&window.BWF.alpTiles){A.msg='Lade Alpen-Gelände (einmalig) …';(ck(),render());await window.BWF.alpTiles(Math.min(44.3,...SS.map(x=>x.lat-0.5)),Math.max(47.9,...SS.map(x=>x.lat+0.5)),Math.min(5.8,...SS.map(x=>x.lon-0.7)),Math.max(XE?EASTX+.3:13.9,...SS.map(x=>x.lon+0.7)))}
    /* Modellstreuung (ICON, ECMWF, GFS) → Breite des Gelände-Korridors (core.js FCR); ohne Höchstwert-Kacheln oder mit weniger als zwei Modellen: null (Ersatzbreite) */
    const ens=window.BWF&&window.BWF.ensLoad?await window.BWF.ensLoad(XE?{lats:rng(43.5,51.5,.5),lons:rng(2,16.25,.75)}:window.BWF.WGRID,false,t=>{if(!JB.c){A.msg=t;render()}}).catch(()=>null):null;
    const plain=A.plain=B.buildPlain({lat0:44.35,lon0:6.6,lat1:47.8,lon1:XE?EASTX:13.8,maxElev:P.flatMax,lakes});
    if(!plain.n)throw new Error('Kein flaches Gelände unter '+P.flatMax+' m gefunden – Grenzwert prüfen.');
    /* airspace.json reicht bis 14,2° O: im Osten Österreich und Italien ab dort sowie Slowenien dazu */
    let ZR=ST.air.zones;if(XE){const Q=window.BWF&&window.BWF.airZonesFor?window.BWF.airZonesFor:null,a=Q?await Q(['AT','IT']):null,s=Q?await Q(['SI']):null;
      if(!a||!s||a.miss.length||s.miss.length)throw new Error('Lufträume im Osten (Österreich, Slowenien) nicht geladen – Berechnung ohne Luftraum wäre irreführend.');
      ZR=ZR.concat(a.zones.filter(z=>z.pts&&z.pts.every(p=>p[0]>14.2)),s.zones)}
    (await yieldUI(),ck());const zones=B.prepZones(ZR,P.cat,P.margin,P.ceil),idx=B.buildIndex(zones);
    const step=P.step*60000,now=Date.now(),starts=[];
    for(const S of SS)for(let d=0;d<Math.min(8,P.days);d++){if(W.dayIn&&!W.dayIn(P,d,B.zoneAt(S)))continue;const sr=B.sunDay(now,d,S.lat,S.lon).rise,ss=B.sunDay(now,d,45.4,S.lon>10?S.lon:8.4,B.zoneAt(S)).set;
      const FX=W.startFix&&W.startFix(P,d,now,B.zoneAt(S));for(let s=FX||Math.ceil(Math.max(sr,now+15*60000)/step)*step;FX?s===FX:s<=ss-P.sunBuf*60000-90*60000;s=FX?s+1:s+step)if(s>=F.tv0&&s+2*3600000<=F.tv1+3600000&&(!FX||s>now))starts.push({t:s,ss,S})}
    starts.sort((x,y)=>x.t-y.t);
    if(!starts.length)throw new Error('Kein Startzeitpunkt zwischen Sonnenaufgang und Sonnenuntergang im Prognosezeitraum.');
    const res=[],POTA={};
    /* Vorausschau je Tag und Maximalhöhe: wie bisher von dem Start aus, der sie zuerst braucht (potA), gerechnet in potOf */
    const dkOf=(i,ceil)=>new Date(starts[i].ss).toISOString().slice(0,10)+'|'+ceil,potA=(i,ceil)=>{const dk=dkOf(i,ceil),T=starts.filter(q=>new Date(q.ss).toISOString().slice(0,10)===dk.slice(0,10)).map(q=>q.t),lv=[];for(let z=600;z<=ceil;z+=600)lv.push(z);
        return{dk,a:{t0:Math.min(...T),t1:Math.min(starts[i].ss,Math.max(...T)+W.hotMaxH(P.maxH)*36e5),dtH:0.5,res:0.1,levels:lv,clr:P.clr}}},
      potOf=a=>B.potential(F,{t0:a.t0,t1:a.t1,dtH:a.dtH,res:a.res,levels:a.levels,ground:(la,lo)=>(B.terrMax(la,lo)||B.elev(la,lo,false)||500)+a.clr,term:(la,lo)=>-plain.d(la,lo)}),
      simO=(i,ceil)=>{const S=starts[i].S;return{climb:SET.th&&SET.th.mRateNo,cloud:W.cloudOpt(),shear:W.shearLim(),lat:S.lat,lon:S.lon,elev:S.elev0,t0:starts[i].t,maxH:W.hotMaxH(P.maxH),ceil,clr:P.clr,wk:P.wk,margin:P.margin,desc:P.desc,sunSet:starts[i].ss,sunBuf:P.sunBuf,K:110}};
    const sim=(i,ceil,ix,ex)=>{const q=potA(i,ceil);if(!POTA[q.dk])POTA[q.dk]=potOf(q.a);return B.simulate(Object.assign(simO(i,ceil),{pot:POTA[q.dk],F,plain,idx:ix,ens},ex))};
    /* Rechen-Helfer (alpw.js): gleiche Rechnung parallel neben der Seite; klappt etwas nicht, rechnet die Seite selbst (gleiches Ergebnis) */
    const AZ={},AZz={},azOf=c=>{if(!AZ[c]){AZz[c]=B.prepZones(ZR,P.cat,P.margin,c);AZ[c]=_sim(AZz[c])}return AZ[c]};AZz[P.ceil]=zones;
    const WK=awUse()?{F,plain,potA,dkOf,simO,zones:AZz,n:starts.length,ens}:null;let R1=null;
    if(WK)try{R1=await awSims(WK,starts.map((_,i)=>i),P.ceil,k=>{A.msg='Berechne Start '+k+' von '+starts.length+' ('+zones.length+' Luftraumzonen, '+plain.n+' flache Rasterzellen, '+AW.ws.length+' Rechen-Helfer) …';awProg()})}catch(e){if(JB.c)throw e;awFail(e)}
    for(let i=0;i<starts.length;i++){
      if(!R1)ck(),await slice('Berechne '+starts[i].S.n+' · Start '+(i+1)+' von '+starts.length+' ('+zones.length+' Luftraumzonen, '+plain.n+' flache Rasterzellen) …');
      const r=R1?R1[i]:sim(i,P.ceil,idx),S=starts[i].S;
      r.i=i;r.site=S;r.sv=A.ssurf&&A.ssurf[S.id]?B.evalHour(A.ssurf[S.id],r.t0,SET.th):null;res.push(r);
    }
    /* Alternative «höher als eingestellt»: Geht es mit der eingestellten Maximalhöhe gar nicht oder nur knapp über die Berge
       (weniger als TIGHT m zwischen nötiger Höhe und Maximalhöhe), dieselbe Fahrt mit +500, +1000 und +1500 m rechnen (höchstens 7000 m).
       Die erste Höhe, mit der die Überquerung gelingt, wird als Alternative gezeigt – die eingestellte Fahrt bleibt unverändert. */
    await altPass({res,WK,sim,azOf,JB,ck,ix:r=>r.i});
    /* Nach der Überquerung so weit wie möglich weiter: Landung irgendwo auf Land oder Insel südlich des Alpenhauptkamms */
    {const ok=res.filter(r=>r.ok);if(!P.north&&ok.length&&window.BWF&&window.BWF.grid&&window.FAR&&FAR.longSim){
      A.msg='Lade Windfeld südlich der Alpen …';(ck(),render());(await yieldUI(),ck());let FS=null;
      const fdS=Math.min(8,(+P.days||3)+1),kS=(P.model||'')+'|'+fdS;
      try{if(!A.gridS||A.gridSk!==kS){A.gridS=await window.BWF.grid(FINEA?{lats:rng(38,47.5,0.5),lons:rng(4,22,1)}:{lats:rng(38,47.5,1),lons:rng(4,22,1.5)},[950,900,850,800,700,600,500],true,null,fdS,P.model||undefined,'Alpenüberquerung Süd');A.gridSk=kS}FS=A.gridS}catch(e){A.southErr=W.errText(e)}
      if(FS)for(let q=0;q<ok.length;q++){const r=ok[q];ck(),await slice('Weiter nach Süden: '+(q+1)+' von '+ok.length+' Fahrten …');
        farOn(r,plain,FS,idx,southOf)}}}
    /* Küstenregel: liegt der Landeort näher als 10 km an der Küste (oder über Meer), die Fahrt kürzen – Landung am letzten Punkt der Bahn, der die Regel einhält */
    for(const r of res)if(r.ok)coastCut(r,plain);
    /* Wetter am Landeort (Nebel, Bodenwind): ein gebündelter Abruf je 8 Punkte */
    A.msg='Lade Nebel- und Bodenwinddaten für die Landeorte …';(ck(),render());
    const pts=[];for(const r of res)if(r.ok){const la=+r.end.lat.toFixed(1),lo=+r.end.lon.toFixed(1);if(!pts.some(p=>p[0]===la&&p[1]===lo))pts.push([la,lo])}
    REFS.forEach(p=>pts.push([p[0],p[1]]));A.land=[];A.landErr=null;
    await landLoad(pts);
    for(const r of res)judge(r);
    ck();A.res=res;{const v=ranked().filter(x=>x.ok&&x.lv<2&&x.path&&x.path.length>1);A.sel=v.length?v[0].i:null}A.msg='';
  }catch(e){if(JB.c){if(W.jobOf(A)===JB){A.msg='';render()}return}A.msg='';A.err=e&&e.code?W.errText(e):(e&&e.message)||String(e)}
  if(JB.c)return;A.busy=false;render();
}
/* Alternative «höher als eingestellt» je Fahrt; ix = Nummer des Starts in sim/WK (Alpen und Pyrenäen gleich) */
async function altPass({res,WK,sim,azOf,JB,ck,ix}){
    {const todo=[],CS=[];for(let c=P.ceil+500;c<=Math.min(7000,P.ceil+1500);c+=500)CS.push(c);
      for(const r of res){r.alt=null;r.tight=null;r.ceil0=P.ceil;
      if(r.ok){if(!(r.needMax>0&&P.ceil-r.needMax<TIGHT))continue;r.tight=Math.max(0,Math.round(P.ceil-r.needMax))}else if(!(r.stats&&r.stats.pruneT>0))continue;todo.push(r)}
      const altOf=(r,c,a)=>{if(!a.ok)return false;if(r.ok&&!(c-a.needMax>=TIGHT||c-a.needMax>P.ceil-r.needMax+100))return false;
        r.alt={ceil:c,dur:a.dur,dflown:a.dflown,maxAlt:a.maxAlt,needMax:a.needMax,end:a.end,path:a.path,warns:a.warns};return true};
      let done=false;
      /* Rechenzeit (David 31.12.2026): für Starts, die mit der eingestellten Höhe NICHT über die Berge kommen, zuerst die grösste Alternative (bis +1500 m) rechnen.
         Geht es auch damit nicht, entfallen die kleineren Stufen – vorher wurden an Tagen mit vielen roten Starts je Start drei aussichtslose Fahrten gerechnet
         (über die Hälfte der ganzen Rechenzeit). Geht es mit der grössten, wird wie bisher die kleinste Stufe gesucht, mit der es gelingt.
         Annahme dabei: was mit +1500 m nicht geht, geht auch mit +500 m nicht. Knappe zulässige Fahrten (r.ok) laufen unverändert Stufe für Stufe. */
      const cm=CS[CS.length-1],low=CS.slice(0,-1),top=r=>!r.ok&&CS.length>1;
      /* Alternativen zählen nur, wenn sie zulässig sind (altOf: a.ok) – der zweite Lauf «nicht beurteilbar» (core.js simulate1) bringt dafür nichts und entfällt */
      const NR={noRelax:true};
      /* mit Rechen-Helfern Höhe für Höhe: wer mit c nicht über die Berge kommt, wird mit der nächsten Höhe gerechnet – dieselbe Reihenfolge wie unten */
      if(WK&&!AW.off&&todo.length)try{let k0=0;const tot=todo.length,msg=k=>{A.msg='Rechne Alternativen mit grösserer Maximalhöhe: '+Math.min(tot,k0+k)+' von '+tot+' …';awProg()},TM=new Map();
        const T=todo.filter(top);if(T.length){azOf(cm);const Rm=await awSims(WK,T.map(ix),cm,msg,NR);T.forEach((r,j)=>{if(Rm[j]&&Rm[j].ok)TM.set(r,Rm[j]);else k0++})}
        let need=todo.filter(r=>!top(r)||TM.has(r));
        for(const c of CS){if(!need.length)break;const now=need.filter(r=>!(c===cm&&TM.has(r)));need.filter(r=>c===cm&&TM.has(r)).forEach(r=>{altOf(r,cm,TM.get(r));k0++});
          if(!now.length){need=[];break}azOf(c);const R2=await awSims(WK,now.map(ix),c,msg,NR);
          const nx=[];now.forEach((r,j)=>{if(!altOf(r,c,R2[j]))nx.push(r)});k0+=now.length-nx.length;need=nx}
        done=true}catch(e){if(JB.c)throw e;awFail(e);for(const r of todo)r.alt=null}
      if(!done)for(let q=0;q<todo.length;q++){const r=todo[q];ck(),await slice('Rechne Alternativen mit grösserer Maximalhöhe: '+(q+1)+' von '+todo.length+' …');
        if(top(r)){const am=sim(ix(r),cm,azOf(cm),NR);if(!am.ok)continue;let hit=false;for(const c of low){if(altOf(r,c,sim(ix(r),c,azOf(c),NR))){hit=true;break}}if(!hit)altOf(r,cm,am);continue}
        for(const c of CS){if(altOf(r,c,sim(ix(r),c,azOf(c),NR)))break}}}
}
/* Fahrt nach der Überquerung mit dem Windfeld FS weiterführen, so weit wie möglich auf der Zielseite (side) */
function farOn(r,plain,FS,idx,side){
        const j=r.path.findIndex(n=>!n.desc&&plain.isFlat(n.lat,n.lon)&&side(n.lat,n.lon));if(j<0)return;const n0=r.path[j],rem=W.hotMaxH(P.maxH)-(n0.t-r.t0)/36e5-0.3;if(rem<0.6)return;
        const tL=B.sunTimes(n0.t,n0.lat,n0.lon).set-P.sunBuf*60000-20*60000;if(tL-n0.t<40*60000)return;
        let L=null;try{L=FAR.longSim(FS,n0.lat,n0.lon,n0.alt,n0.t,{air:true,maxH:rem,maxAlt:P.ceil,clr:P.clr,tLand:tL,sunBuf:P.sunBuf,idx,K:40,inside:side,o0:[r.site.lat,r.site.lon],cloud:W.cloudOpt(),shear:W.shearLim()})}catch(e){}
        if(!L||!L.ok)return;const e=L.end,d2=B.dist(r.site.lat,r.site.lon,e.lat,e.lon);if(!(d2>(r.dflown||0)+10))return;
        const g=B.elev(e.lat,e.lon,false)||0,tD=e.t+Math.max(60,(e.alt-g)/Math.max(0.5,P.desc||2.5))*1000;
        const tail=L.path.slice(1).map(p=>({lat:p.lat,lon:p.lon,alt:p.alt,t:p.t}));tail.forEach((p,k)=>{const q=k?tail[k-1]:n0,dts=Math.max(1,(p.t-q.t)/1000);p.v=(p.lat-q.lat)*111320/dts;p.u=(p.lon-q.lon)*111320*Math.cos(p.lat*Math.PI/180)/dts});
        const ssE=B.sunTimes(e.t,e.lat,e.lon).set;if(tD>ssE-P.sunBuf*60000||tD-r.t0>W.hotMaxH(P.maxH)*36e5)return;
        r.end={lat:e.lat,lon:e.lon,t:tD};r.dflown=d2;r.far=1;r.dur=tD-r.t0;r.sunSet=ssE;r.path=r.path.slice(0,j+1).concat(tail,[{lat:e.lat,lon:e.lon,alt:g,t:tD,desc:true,u:0,v:0}]);
        r.warns=r.warns.concat(L.warns||[]).filter((x,i,A2)=>A2.indexOf(x)===i);r.maxAlt=Math.max(r.maxAlt||0,L.maxAlt||0);
        let sea=0;for(let k=1;k<tail.length;k++)if(window.FAR.isLand&&FAR.isLand(tail[k].lat,tail[k].lon)===false)sea+=B.dist(tail[k-1].lat,tail[k-1].lon,tail[k].lat,tail[k].lon);r.seaKm=sea}
function coastCut(r,plain){
  if(!(r.end&&r.path&&r.path.length>2&&window.FAR&&FAR.nearSea&&FAR.nearSea(r.end.lat,r.end.lon)))return false;
  const p=r.path,flat=n=>(plain&&plain.isFlat(n.lat,n.lon))||(r.far&&(r.tgt?tgtSide(r.tgt):southOf)(n.lat,n.lon)&&(B.elev(n.lat,n.lon,false)||0)<=(+(r.tgt?P.flatPyr:P.flatMax)||600));
  let k=-1;for(let i=p.length-1;i>0;i--){const n=p[i];if(n.desc)continue;if(FAR.isLand(n.lat,n.lon)===false||FAR.nearSea(n.lat,n.lon)||!flat(n))continue;k=i;break}
  if(k<1)return false;const n=p[k],g=B.elev(n.lat,n.lon,false)||0,tD=n.t+Math.max(60,(n.alt-g)/Math.max(0.5,P.desc||2.5))*1000,e0=r.end;
  r.path=p.slice(0,k+1).concat([{lat:n.lat,lon:n.lon,alt:g,t:tD,desc:true,u:0,v:0}]);r.end={lat:n.lat,lon:n.lon,t:tD};r.dflown=B.dist(r.site.lat,r.site.lon,n.lat,n.lon);r.dur=tD-r.t0;r.sunSet=B.sunTimes(tD,n.lat,n.lon).set;
  r.maxAlt=Math.max(...r.path.map(q=>q.alt||0));r.coastCut=Math.round(B.dist(e0.lat,e0.lon,n.lat,n.lon));
  let sea=0;for(let i=1;i<r.path.length;i++)if(FAR.isLand(r.path[i].lat,r.path[i].lon)===false)sea+=B.dist(r.path[i-1].lat,r.path[i-1].lon,r.path[i].lat,r.path[i].lon);r.seaKm=sea;return true}
/* Grenze «knapp über die Berge»: weniger als so viele Meter zwischen nötiger Höhe (Gelände + Überhöhung) und eingestellter Maximalhöhe */
const TIGHT=300;
const altTxt=r=>r.alt?'Alternative höher: mit max. '+r.alt.ceil+' m statt '+(r.ceil0||P.ceil)+' m '+(r.ok?'mehr Spielraum über den Bergen':'ist die Überquerung möglich')+' ('+hm(r.alt.dur)+', '+Math.round(r.alt.dflown)+' km, gefahren bis '+Math.round(r.alt.maxAlt)+' m)':'';
function judge(r){
  r.wx=null;r.lv=2;r.notes=[];
  if(!r.ok){r.notes.push(r.why);if(r.alt)r.notes.push(altTxt(r));return}
  let lv=0;const up=(l,t)=>{lv=Math.max(lv,l);r.notes.push(t)};if(r.spWarn)up(1,B.spWarnTxt(r.spWarn));
  let b=null,bd=1e9;for(const p of A.land||[]){const d=B.dist(r.end.lat,r.end.lon,p.lat,p.lon);if(d<bd){bd=d;b=p}}
  if(b&&bd<25){const wx=r.wx=B.landingWx(b.P,r.end.t,P.fogBase);if(wx){r.wx.km=bd;
      if(wx.fog.lv)up(wx.fog.lv,'Landeort: '+wx.fog.txt);
      if(wx.wind>SET.th.wNo||wx.gust>SET.th.gNo)up(2,'Bodenwind am Landeort '+Math.round(wx.wind)+'/'+Math.round(wx.gust)+' km/h');else if(wx.wind>SET.th.wGo||wx.gust>SET.th.gGo)up(1,'Bodenwind am Landeort '+Math.round(wx.wind)+'/'+Math.round(wx.gust)+' km/h');
      if(wx.precip>SET.th.pNo)up(2,'Niederschlag am Landeort');else if(wx.precip>SET.th.pGo)up(1,'Niederschlag am Landeort');/* gelb wie am Start (Prüfung der Ampelregeln 27.12.2026) */
      {const nd=[['wind','Bodenwind'],['gust','Böen'],['precip','Niederschlag']].filter(([k])=>wx[k]==null||!isFinite(wx[k])).map(x=>x[1]);if(nd.length)up(1,'Landeort: Daten fehlen: '+nd.join(', '))}}else up(1,'Landezeit ausserhalb der Nebelprognose')}
  else up(1,'keine Nebel-/Winddaten für den Landeort');
  if(r.sv){if(r.sv.lv)up(r.sv.lv,'Start '+r.site.n.split(' (')[0]+': '+r.sv.why.join(', '))}else up(1,'Wetter am Startort nicht geladen');
  if(r.warns.length)up(1,r.warns.length+' Freigabe-/Warnzone'+(r.warns.length>1?'n':'')+' berührt');
  if(r.pastData)up(1,'Fahrt reicht über das Prognoseende');
  if(r.coastCut!=null)up(0,'Fahrt gekürzt'+(r.coastCut?', Landung '+r.coastCut+' km früher':'')+': mindestens '+FAR.COAST_KM+' km vor der Küste');
  if(r.end&&window.FAR&&FAR.nearSea&&FAR.nearSea(r.end.lat,r.end.lon))up(2,'Landeort näher als '+FAR.COAST_KM+' km an der Küste');
  if(r.seaKm>=5)up(1,'Strecke über Meer ('+Math.round(r.seaKm)+' km)');
  if(A.foehn){const d=foehnAt(r.t0,r.end?r.end.t:r.t0+6*36e5);if(d!=null){r.foehn=d;const a2=Math.abs(d),kind=d>0?'Südföhn':'Nordföhn';
    /* Föhn ist ein Hinweis, kein Ausschluss (Pilotenvorgabe): massgebend ist, dass die Überhöhung über den Bergen eingehalten wird –
       und die wächst in der Rechnung mit dem Gipfelwind. Eine Fahrt mit r.ok hält sie auf dem ganzen Weg ein. */
    if(a2>=4)up(0,(a2>=8?'starker ':'')+kind+' ('+(r.tgt?'Monzón–Lannemezan':'Lugano–Zürich')+' '+(d>0?'+':'')+d.toFixed(1)+' hPa) – Hinweis: Überhöhung über den Bergen eingehalten'+(r.rqMax>0?' (bis '+Math.round(r.rqMax)+' m bei Gipfelwind '+Math.round(r.twMax)+' km/h)':''))}}
  if(r.tgt&&r.path&&r.path.some(p=>p.lat>42.42&&p.lat<42.67&&p.lon>1.4&&p.lon<1.8))up(0,'Weg über Andorra: keine Luftraumdaten – selbst prüfen');
  if(r.tight!=null)up(0,'knapp über die Berge: nötig '+Math.round(r.needMax)+' m, eingestellt max. '+(r.ceil0||P.ceil)+' m'+(r.alt?' – '+altTxt(r):''));
  r.lv=lv;
}
/* Startzeit der gewählten Fahrt ändern: ganze Alpenrechnung mit dieser Startzeit (BWF.retimeIn), Rangliste unverändert */
setTimeout(()=>{const F=window.BWF;if(F&&F.RT)F.RT['#a-detail']={go:async(x,t)=>{await F.retimeIn(A,x,t,()=>run(),i=>{A.sel=i},()=>A.sel);render()},reset:x=>{F.retimeReset(A,x,i=>{A.sel=i});render()}}},0);
const ranked=(L)=>(L||A.res).slice().sort((a,b)=>a.lv-b.lv||(b.ok-a.ok)||((b.ok?b.dflown:0)-(a.ok?a.dflown:0))||a.warns.length-b.warns.length||a.t0-b.t0);

const ALTC='#7a3fb5',altBtn=r=>'<button data-aceil="'+r.alt.ceil+'">Mit max. '+r.alt.ceil+' m neu rechnen</button>';
function altChart(r){
  const Wd=900,Hh=260,L=46,Bm=24,p=r.path,t0=p[0].t,T=Math.max(0.5,(p[p.length-1].t-t0)/3600000),ym=Math.max(6500,P.ceil+400);
  const X=t=>L+(t-t0)/3600000/T*(Wd-L-10),Y=z=>Hh-Bm-clamp(z,0,ym)/ym*(Hh-Bm-8);
  let s='<svg viewBox="0 0 '+Wd+' '+Hh+'" class="chart" role="img" aria-label="Höhenprofil">';
  for(let z=0;z<=ym;z+=1000)s+='<line x1="'+L+'" x2="'+(Wd-10)+'" y1="'+Y(z)+'" y2="'+Y(z)+'" stroke="rgba(127,142,163,.3)"/><text x="4" y="'+(Y(z)+4)+'" font-size="10" fill="var(--mut)">'+z+' m</text>';
  for(let h=0;h<=T;h+=T>8?2:1)s+='<text x="'+X(t0+h*3600000)+'" y="'+(Hh-7)+'" font-size="10" text-anchor="middle" fill="var(--mut)">'+fHM(t0+h*3600000)+'</text>';
  /* Wolken entlang des Fahrwegs (Bedeckung je 200 m aus dem Windfeld des Modells) */
  {const F=A.grid&&A.grid[A.gk],cov=(W.SET.cloud&&W.SET.cloud.cov)||60;if(F&&F.cl&&window.BWF&&window.BWF.cloudRects)s+=window.BWF.cloudRects(F,p,X,Y,ym,cov)}
  /* Lufträume über dem Fahrweg (alle aktiven Kategorien) */
  /* FL-Grenzen über den Modelldruck (B.zLim, C-01) */
  if(A.idx){const FZ=A.grid&&A.grid[A.gk];for(let i=0;i<p.length;i++){const n=p[i],g=B.elev(n.lat,n.lon,false)||0,x0=X(i?(p[i-1].t+n.t)/2:n.t),x1=X(i<p.length-1?(n.t+p[i+1].t)/2:n.t);
    for(const z of B.zonesAt(A.idx,n.lat,n.lon)){if(z._d&&B.zOff(z,n.t)||!B.inZ(z,n.lat,n.lon,0))continue;const fl=B.zLim(z,false,g,FZ,n.lat,n.lon,n.t),chR=B.zLim(z,true,g,FZ,n.lat,n.lon,n.t),ch=Math.min(chR,ym);if(fl>=ym)continue;
      s+='<rect x="'+x0.toFixed(1)+'" width="'+Math.max(1,x1-x0).toFixed(1)+'" y="'+Y(ch).toFixed(1)+'" height="'+Math.max(1,Y(fl)-Y(ch)).toFixed(1)+'" fill="'+(z.sev==='hard'?'rgba(207,46,34,.28)':'rgba(185,122,0,.2)')+'" data-tip="'+esc(window.BWF&&window.BWF.airTip?window.BWF.airTip(z,fl,chR,null,{F:FZ,lat:n.lat,lon:n.lon,t:n.t}):z.n)+'"/>'}}}
  let tr='M'+X(t0)+','+Y(0)+' ',en='';p.forEach((n,i)=>{const x=X(n.t).toFixed(1);tr+='L'+x+','+Y(B.elev(n.lat,n.lon,false)||0).toFixed(1)+' ';const m=B.terrMax(n.lat,n.lon);if(m!=null)en+=(en?'L':'M')+x+','+Y(m).toFixed(1)+' '});tr+='L'+X(p[p.length-1].t)+','+Y(0)+' Z';
  s+='<path d="'+tr+'" fill="#8a7a6a" opacity=".6"/><path d="'+en+'" fill="none" stroke="#8a7a6a" stroke-dasharray="3 3"/>';
  s+='<line x1="'+L+'" x2="'+(Wd-10)+'" y1="'+Y(P.ceil)+'" y2="'+Y(P.ceil)+'" stroke="var(--no)" stroke-dasharray="6 4"/><text x="'+(Wd-12)+'" y="'+(Y(P.ceil)-3)+'" font-size="10" text-anchor="end" fill="var(--no)">Limit '+P.ceil+' m</text>';
  for(let i=1;i<p.length;i++)s+='<line x1="'+X(p[i-1].t).toFixed(1)+'" y1="'+Y(p[i-1].alt).toFixed(1)+'" x2="'+X(p[i].t).toFixed(1)+'" y2="'+Y(p[i].alt).toFixed(1)+'" stroke="'+altColor(p[i].alt)+'" stroke-width="3.2" stroke-linecap="round"/>';
  if(r.alt&&r.alt.path){const tE=p[p.length-1].t,q=r.alt.path.filter(n=>n.t<=tE+1);if(q.length>1)s+='<path d="'+q.map((n,i)=>(i?'L':'M')+X(n.t).toFixed(1)+','+Y(n.alt).toFixed(1)).join(' ')+'" fill="none" stroke="'+ALTC+'" stroke-width="2" stroke-dasharray="6 5"/>'}
  return s+'</svg>'+(window.IB?IB('Braun = Gelände, grau = Wolken, rot/gelb = Lufträume.'+(r.alt?' Violett gestrichelt = Alternative mit max. '+r.alt.ceil+' m.':'')):'<div class="note">Braun = Gelände, grau = Wolken, rot/gelb = Lufträume.'+(r.alt?' Violett gestrichelt = Alternative mit max. '+r.alt.ceil+' m.':'')+'</div>');
}

function render(){return W.withTz?W.withTz(A.tz,render0):render0()}
function render0(){
  const hd=$('#a-head'),ft=$('#a-foot'),rs=$('#a-rest');
  const num=(k,l,st,w)=>'<label>'+l+'<input type="number" data-p="'+k+'"'+(k==='ceil'?' data-u="m"':'')+' step="'+st+'" value="'+P[k]+'"></label>';
  const ST1=window.BWSTEP,MOD='<label>Wettermodell<select data-p="model" data-str="1">'+[['best_match','Standard (bestes je Ort)'],['icon_eu','ICON-EU'],['ecmwf_ifs025','ECMWF'],['gfs_seamless','GFS']].map(m=>'<option value="'+m[0]+'"'+(m[0]===P.model?' selected':'')+'>'+m[1]+'</option>').join('')+'</select></label>';
  const py=isPyr(),gid=gebId(),TI=py?'Pyrenäenüberquerung':'Alpenüberquerung';
  /* Zuerst die Frage: welche Berge? */
  const GSEL='<div class="gebq" role="radiogroup" aria-label="Welche Berge willst du überqueren?"><b>Welche Berge willst du überqueren?</b><div class="row">'+GEBS.slice(0,2).map(g=>'<button type="button" role="radio" data-geb="'+g[0]+'" aria-checked="'+(g[0]===gid)+'" class="chip gebb'+(g[0]===gid?' on':'')+'"'+(A.busy?' disabled':'')+'>'+(g[0]==='alpen'?'Alpen':g[1])+'</button>').join('')+'</div>'+
    (py?'<div class="note">Landung nur in der grossen Ebene hinter den Bergen: ab Frankreich im Ebro-Becken, ab Spanien im Aquitanischen Becken.'+(A.gebMiss&&A.gebMiss.length?' <b>Keine Luftraumdaten für '+esc(A.gebMiss.join(', '))+' – selbst prüfen.</b>':'')+'</div>':gid==='alpen'?'':gebBox())+'</div>';
  const PL=py?pyrSites():null,PSL=py?pyrSel().map(x=>x.id):null;
  const s2=py?'<div class="row" style="margin-bottom:8px">'+(PL.length?PL.map(s=>{const t=pyrTgt(s);return'<label><input type="checkbox" data-site="'+esc(s.id)+'"'+(PSL.includes(s.id)?' checked':'')+'> '+esc(s.n)+(t?' <span class="note">→ '+esc(PYR.tgt[t].n)+'</span>':'')+'</label>'}).join(''):'<span class="note">Noch kein Startplatz in den Pyrenäen – unten einen wählen.</span>')+'</div><div class="row" style="margin-bottom:6px"><label><input type="checkbox" data-pnear="1"'+(P.pnear?' checked':'')+'> Landung gleich in der Ebene hinter den Bergen</label></div>'+W.pickBox('alp'):
    '<div class="row" style="margin-bottom:8px">'+allS().map(s=>'<label><input type="checkbox" data-site="'+s.id+'"'+(P.sites.includes(s.id)?' checked':'')+'> '+esc(s.n)+'</label>').join('')+'</div><div class="row" style="margin-bottom:6px"><label><input type="checkbox" data-anorth="1"'+(P.north?' checked':'')+'> Landung in Norditalien</label></div>'+W.pickBox('alp');
  const s3='<div class="grid2 stepgrid">'+num('maxH','Max. Fahrzeit (h)',0.5)+num('ceil','Max. Höhe (MSL)',100)+num('sunBuf','Landung vor Sonnenuntergang (min)',5)+MOD+'</div>'+
    '<details class="more"><summary>Weitere Einstellungen</summary><div class="grid2">'+num('fogBase','Hochnebel-Basis mind. (m ü. Grund)',50)+(py?num('flatPyr','Flaches Gelände bis (m MSL) – Zielebenen Ebro-Becken und Aquitanisches Becken',10):num('flatMax','Flaches Gelände bis (m MSL) – Zielgebiet Ebene Turin bis Udine, im Süden bis zur Küste bei Genua',10))+num('clr','Mindest-Überhöhung über Gelände (m)',50)+num('wk','Überhöhung je km/h Gipfelwind (m)',5)+num('margin','Puffer um harte Lufträume (km)',0.5)+num('desc','Sinkrate Abstieg (m/s)',0.5)+
    '<label>Startraster<select data-p="step">'+[30,60,120].map(x=>'<option value="'+x+'"'+(x===P.step?' selected':'')+'>alle '+x+' min</option>').join('')+'</select></label></div></details>';
  const run='<button class="pri" id="a-run"'+(A.busy?' disabled':'')+'>'+(A.busy?'Rechne …':'Fenster berechnen')+'</button>'+(A.busy?W.stopBtn('a-stop'):'');
  let h='<div class="card fl-in">'+GSEL+(ST1?ST1.wizard('alpen',[['Ballon',ST1.load('std')],['Startplatz',s2],['Eckdaten',s3],['Zeitraum',ST1.when('A')]],run):s2+s3+run)+
    (window.BWNET&&window.BWNET.flight?window.BWNET.flight(A.msg,'alps'):'')+(A.err?W.errBox(A.err,'#a-run'):'')+(A.landErr?'<div class="box l1">Nebel-/Winddaten der Landeorte nicht ladbar: '+esc(A.landErr)+'</div>':'')+'</div>';
  /* Ergebnis (flow.js): Ampel oben, Rangliste ohne Wetterwerte; Datenlücken auch hier sichtbar */
  if(A.landErr&&A.res)h+='<div class="box l1 fl-res fl-hero">Daten fehlen: Nebel-/Winddaten der Landeorte nicht ladbar ('+esc(A.landErr)+') – Landeort selbst prüfen.</div>';
  let f='',rest='';
  const r=A.res&&A.res.find(x=>x.i===A.sel);if(r&&r.tgt&&A.plains)A.plain=A.plains[r.tgt];
  if(A.res){
    const RES=A.res,okV=x=>x.ok&&!x.adjOf&&x.lv<2&&x.path&&x.path.length>1,okL=ranked(RES).filter(okV);
    if(RES.length){
    const best=okL[0]||ranked(RES)[0],nOk=RES.filter(x=>x.ok).length;
    {const bB=best,sl=RES.find(x=>x.i===A.sel),hs=sl&&sl.ok&&sl.end&&sl.path&&sl.path.length>1?sl:bB,isB=hs===bB,hok=isB?okL[0]:true;h+='<div class="fl-res fl-hero"><div class="hero l'+(hok?hs.lv:2)+(hok?' clk" data-i="'+hs.i+'" tabindex="0" role="button':'')+'"><div class="big">'+(hok?(isB?(hs.lv===0?'Bestes Fenster':'Bestes Fenster (mit Vorbehalt)'):hs.adjOf?'Gewählte Fahrt (angepasst)':'Gewählte Fahrt')+': Start '+esc(hs.site.n)+' '+fDH(hs.t0)+' → Landung '+fHM(hs.end.t)+' '+esc(nearPlace(hs.end.lat,hs.end.lon))+' '+lamp(hs.lv):'Kein Fenster erfüllt alle Bedingungen')+'</div><div class="note">'+
      (hok?'Fahrzeit '+hm(hs.dur)+', max. '+Math.round(hs.maxAlt)+' m, '+Math.round(hs.dflown)+' km, Landung '+Math.round((hs.sunSet-hs.end.t)/60000)+' min vor Sonnenuntergang ('+fHM(hs.sunSet)+')'+(hs.notes.length?'<br>Vorbehalte: '+esc(hs.notes.join(' · ')):''):esc(hs.why||''))+
      (!hok&&RES.some(x=>!x.ok&&x.alt)?(x=>'<br><b>'+esc(altTxt(x))+'</b> – Start '+esc(x.site.n)+' '+fDH(x.t0)+'. Wetter am Landeort wird beim Neurechnen geprüft. '+altBtn(x))(RES.filter(x=>!x.ok&&x.alt).sort((a,b)=>a.alt.ceil-b.alt.ceil||b.alt.dflown-a.alt.dflown)[0]):'')+
      (isB||!okL[0]?'':'<br>Bestes Fenster: Start '+esc(bB.site.n)+' '+fDH(bB.t0)+' – in der Liste antippen')+'<br>'+RES.filter(x=>x.ok&&x.lv===0).length+' grün, '+RES.filter(x=>x.ok&&x.lv===1).length+' gelb, '+RES.filter(x=>!(x.ok&&x.lv<2)).length+' rot · '+RES.length+' Starts, '+nOk+(gebId()==='alpen'?' erreichen Italien.':' erreichen das Zielgebiet.')+(RES.some(x=>x.nb)?' '+RES.filter(x=>x.nb).length+' nicht beurteilbar'+(RES.some(x=>x.nb&&x.nb.r)?'':' (Gelände grob)')+'.':'')+'</div></div></div>';}
    {const FLx=window.BWFL;h+='<div class="fl-res fl-list">'+window.BWF.top10({all:RES,title:TI+'en',rankTxt:'bestes Wetter, dann weiteste Strecke',rows:okL,valid:okV,attr:x=>'data-i="'+x.i+'"',
      tab:'alpen',cols:window.BWF.rankCols({lk:'alpen',site:x=>x.site.n,t0:x=>x.t0,end:x=>x.end,dist:x=>x.dflown,dur:x=>x.end&&x.end.t?x.end.t-x.t0:null,extra:[{k:'sunbuf',h:'vor Sonnenuntergang',f:x=>x.sunSet&&x.end&&x.end.t?Math.round((x.sunSet-x.end.t)/60000)+' min':'<span class="note">–</span>'}],
        air:x=>FLx?FLx.air(x,true):(x.warns.length?x.warns.length+'×':'–'),go:x=>FLx?FLx.ampel(x):lamp(x.lv)}),
      note:lamp(0)+' Go · '+lamp(1)+' mit Vorbehalt · '+lamp(2)+' No-Go. Wetterwerte im Reiter «Wetter».'})+'</div>'}
    }
  }
  if(r){
    const p=r.path;$('#a-maptitle').innerHTML='<span class="seltag">Ausgewählt</span>'+esc('Fahrweg · Start '+r.site.n+' '+fDH(r.t0)+(r.ok?'':' (keine zulässige Landung – bester Versuch)'));
    if(window.BWF&&window.BWF.routeDetail)setTimeout(()=>window.BWF.routeDetail(Object.assign(window.BWF.asRoute(r,TI+' ab '+r.site.n+' · '+fDH(r.t0)+(r.ok?' · '+Math.round(r.dflown||0)+' km':' (bester Versuch)'),'hot',r.site),{F:A.grid&&(A.grid[A.gk]),noAlt:true,idx:A.idx}),'#a-detail'),0);
    let iso=[];try{const Y=window.BWSYN;if(Y&&Y.S.F){const tm=(r.t0+(r.end?r.end.t:r.t0))/2,k=Y.idxAt(tm);iso=Y.overlay(k,{step:1,box:[43,49.5,4,16],noHL:true}).lines;if(A.synKey!==r.site.id+'|'+r.t0+'|'+r.i){A.synKey=r.site.id+'|'+r.t0+'|'+r.i;Y.setTime(tm)}}}catch(e){}
    iso=[];if(W.mapA)W.mapA.setOverlay({lines:iso.concat(r.alt&&r.alt.path?[{pts:r.alt.path,color:ALTC,width:2.2,dash:[6,5],label:'Alternative '+r.alt.ceil+' m'}]:[],[{pts:p,colorFn:n=>altColor(n.alt),width:4,color:'#222',kw:1}]),
      marks:[{lat:r.site.lat,lon:r.site.lon,label:'Start '+r.site.n.split(' (')[0]+' '+fHM(r.t0),color:'#18864b'},{lat:r.end.lat,lon:r.end.lon,label:(r.ok?'Landung ':'Ende ')+fHM(r.end.t),color:r.ok?'#18864b':'#cf2e22',kind:'land'}]},window.boundsOf(p.concat([r.site]),0.4,0.15),'r'+r.site.id+r.t0);
    f='<div class="legend"><span><i class="sw" style="background:'+altColor(600)+'"></i>tief</span><span><i class="sw" style="background:'+altColor(3000)+'"></i>3000 m</span><span><i class="sw" style="background:'+altColor(6000)+'"></i>6000 m</span><span><i class="sw" style="background:#d73027"></i>'+(py?'gesperrt (Barcelona Klasse A, Bardenas, San Gregorio, Verbotszonen)':'Malpensa / Linate / Bergamo')+'</span><span><i class="sw" style="background:#2a5bd7"></i>übrige Kontrollzonen (CTR)</span></div>'+
      (r.notes.length?'<div class="box l'+r.lv+'">'+esc(r.notes.join(' · '))+'</div>':'<div class="box l0">Keine Beanstandung im Modell.</div>')+
      (r.alt?'<div class="box l0" id="a-alt"><b>'+esc(altTxt(r))+'.</b> Auf der Karte und im Vertikalprofil violett gestrichelt. Wetter am Landeort und Lufträume werden beim Neurechnen geprüft. '+altBtn(r)+'</div>':'')+
      (r.warns.length?'<div class="box l1"><b>Berührte Freigabe-/Warnzonen:</b> '+r.warns.map(esc).join('; ')+'</div>':'')+
      '<div class="note">Höchstes Gelände '+Math.round(r.topMax)+' m, nötig '+Math.round(r.needMax)+' m, gefahren max. '+Math.round(r.maxAlt)+' m.</div>'+
      '<div class="row" style="margin-top:8px"><button id="a-gpx">GPX speichern</button><span class="note" id="a-gpxm"></span></div><div id="a-gpxbox"></div>'+
      '<details data-open="wp"'+(ST.open.wp?' open':'')+' style="margin-top:8px"><summary>Wegpunkte (alle 30 min)</summary><div class="tw"><table><tr><th>Zeit</th><th>Position</th><th>Höhe</th><th>Gelände</th><th>Kurs</th><th>Fahrt</th><th>Phase</th></tr>'+
      p.filter((n,i)=>i%3===0||i===p.length-1).map(n=>'<tr><td>'+fHM(n.t)+'</td><td>'+n.lat.toFixed(3)+'°N '+n.lon.toFixed(3)+'°E</td><td>'+Math.round(n.alt)+' m</td><td>'+Math.round(B.elev(n.lat,n.lon,false)||0)+' m</td><td>'+Math.round(B.heading(n.u,n.v))+'° '+B.rose(B.heading(n.u,n.v))+'</td><td>'+Math.round(Math.hypot(n.u,n.v)*3.6)+' km/h</td><td>'+(n.desc?'Abstieg':'Fahrt')+(n.it?' · Italien':'')+'</td></tr>').join('')+'</table></div></details>';
  }else $('#a-maptitle').textContent='Karte';
  if(r&&r.ok&&r.twMax!=null)rest+='<div class="box l0" data-wxp="hoehe">Gipfelwind entlang der gewählten Fahrt bis '+Math.round(r.twMax)+' km/h – die Überhöhung über den Bergen ist danach bemessen (nötig '+Math.round(r.needMax)+' m).</div>';
  if(A.land&&A.land.length){
    const refs=A.land.slice(-REFS.length),t1=Math.ceil(Date.now()/3600000/3)*3*3600000,cols=[];for(let t=t1;t<refs[0].P.t[refs[0].P.t.length-1]&&cols.length<18;t+=3*3600000)cols.push(t);
    rest+='<details class="card" data-open="fog"'+(ST.open.fog?' open':'')+'><summary>Nebel &amp; Hochnebel '+(py?'in den Zielebenen':'in der Po-Ebene')+' (Übersicht)</summary><div class="tw"><table class="air"><tr><th></th>'+cols.map(t=>'<th>'+W.fT(t,{weekday:'short'})+' '+W.fT(t,{hour:'2-digit'})+'</th>').join('')+'</tr>'+
      refs.map((x,i)=>'<tr><th>'+REFS[i][2]+'</th>'+cols.map(t=>{const fg=B.fogAt(x.P,clamp(Math.round((t-x.P.t[0])/3600000),0,x.P.t.length-1),P.fogBase);return'<td title="'+esc(fg.txt)+'" style="background:'+['rgba(24,134,75,.2)','rgba(185,122,0,.28)','rgba(207,46,34,.28)'][fg.lv]+'">'+esc(fg.short)+'</td>'}).join('')+'</tr>').join('')+
      '</table></div><div class="note">Rot = Nebel oder Basis unter '+P.fogBase+' m.</div></details>';
  }
  const F=A.grid[A.gk],HP=ST.prof.hasle;
  if(F&&F.tv0!==Infinity){
    const t1=Math.ceil(Math.max(Date.now(),F.tv0)/3600000/3)*3*3600000,cols=[];for(let t=t1;t<=F.tv1&&cols.length<18;t+=3*3600000)cols.push({l:W.fT(t,{weekday:'short'})+' '+W.fT(t,{hour:'2-digit'}),t,sel:r&&Math.abs(t-r.t0)<5400000});
    /* gilt für den Startplatz der gewählten Fahrt (sonst den ersten gewählten Startplatz); nur über Hasle gibt es zusätzlich das Punktprofil */
    const S=(r&&r.site)||(py?pyrSel()[0]:allS().find(x=>(P.sites||[]).includes(x.id)))||{n:'Hasle',lat:HASLE.lat,lon:HASLE.lon,elev0:569},isH=B.dist(S.lat,S.lon,HASLE.lat,HASLE.lon)<3;
    const el=Math.round(isH?569:(S.elev0!=null?S.elev0:(B.elev(S.lat,S.lon,false)||500))),ok=isH&&HP&&HP.t,ix=t=>clamp(Math.round((t-HP.t[0])/3600000),0,HP.t.length-1),g=k=>t=>ok&&HP.h[k]&&t<=HP.t[HP.t.length-1]?HP.h[k][ix(t)]:null;
    const frzF=F.tt?t=>{let p=null;for(let z=el;z<=6500;z+=100){const T=B.tempF(F,S.lat,S.lon,z,t);if(T==null||T!==T)continue;if(T<=0)return p==null?z:Math.round(p.z+(z-p.z)*p.T/(p.T-T));p={z,T}}return null}:null;
    const frz=ok?g('freezing_level_height'):frzF,nm=String(S.n||'Startplatz').split(' (')[0];
    rest+='<details class="card" data-open="airA"'+(ST.open.airA?' open':'')+'><summary>Wind &amp; Wolken über '+esc(nm)+' bis 6000 m</summary>'+W.airTable({cols,rows:[6000,5500,5000,4500,4000,3500,3000,2500,2000,1500,1000].filter(z=>z>=el+150).map(z=>({l:z+' m',z})).concat([{l:'Boden '+el+' m',z:el+10}]),
      wind:(z,t)=>B.windF(F,S.lat,S.lon,z,t),cloud:ok?(z,t)=>t<=HP.t[HP.t.length-1]?B.cloudS(HP,t,z):0:F.cl?(z,t)=>B.cloudF(F,S.lat,S.lon,z,t):null,frz,
      top:ok?[{l:'Nullgradgrenze',fn:g('freezing_level_height'),fmt:v=>Math.round(v/10)*10+' m'},{l:'Wolken hoch',fn:g('cloud_cover_high')},{l:'Wolken mittel',fn:g('cloud_cover_mid')},{l:'Wolken tief',fn:g('cloud_cover_low')}]:frz?[{l:'Nullgradgrenze',fn:frz,fmt:v=>Math.round(v/10)*10+' m'}]:[]})+'</details>';
  }
  const air=ST.air,cnt={};if(air)air.zones.forEach(z=>cnt[z.k]=(cnt[z.k]||0)+1);
  let airS='<details class="card" data-open="cat"'+(ST.open.cat?' open':'')+'><summary>Lufträume in der Berechnung</summary>'+(air?'<div class="note">openAIP, Stand '+esc(air.stand)+'.</div><div class="tw"><table><tr><th>Kategorie</th><th>Zonen</th><th>Wirkung</th></tr>'+
    B.CATS.map(c=>'<tr><td>'+esc(c[1])+'</td><td>'+(cnt[c[0]]||0)+'</td><td><select data-cat="'+c[0]+'"><option value="hard"'+(P.cat[c[0]]==='hard'?' selected':'')+'>hart – nie hinein</option><option value="warn"'+(P.cat[c[0]]==='warn'?' selected':'')+'>Warnung (wird gemieden, wenn möglich)</option><option value="off"'+(P.cat[c[0]]==='off'?' selected':'')+'>ignorieren</option></select></td></tr>').join('')+'</table></div>'+
    '<h3 style="margin:10px 0 4px">Grosse Flughäfen Norditalien</h3><div class="note">Kontrollzone und ATZ je Flughafen – geht der Kategorie oben vor.</div><div class="tw"><table><tr><th>Flughafen</th><th>Zonen</th><th>Wirkung</th></tr>'+
    B.APS.map(a=>{const k='AP_'+a[0],v=P.cat[k]||a[3],n=air.zones.filter(z=>B.apOf(z)===a[0]).length;return'<tr><td>'+esc(a[1])+' ('+a[0]+')</td><td>'+n+'</td><td><select data-cat="'+k+'"><option value="hard"'+(v==='hard'?' selected':'')+'>hart – nie hinein</option><option value="warn"'+(v==='warn'?' selected':'')+'>Hinweis (wird gemieden, wenn möglich)</option><option value="off"'+(v==='off'?' selected':'')+'>ignorieren</option></select></td></tr>'}).join('')+'</table></div>':'<div class="box l2">Luftraumdatei nicht geladen.</div>')+
    '<div class="row" style="margin-top:8px"><button id="a-live">Luftraum neu laden (openAIP, täglich 03:00 aktualisiert)</button><span class="note" id="a-livem"></span></div>'+
    '<h3>Eigene OpenAir-Datei ergänzen</h3><div class="row"><input type="file" id="a-file" accept=".txt,.air,.openair"><button id="a-imp">Importieren</button><span class="note" id="a-impm"></span></div><textarea id="a-ta" placeholder="OpenAir-Text (Version 2 mit AY-Zeilen) hier einfügen …"></textarea>'+
    '<div class="note">Hart gesperrt: Verbotszonen, Malpensa, Linate, Bergamo. Klasse A wird ignoriert.</div></details>';
  hd.innerHTML=h;ft.innerHTML=f;if(rs)rs.innerHTML=rest;{const ax=$('#a-air');if(ax)ax.innerHTML=airS;else if(rs)rs.innerHTML+=airS}
  if(window.BWFL)window.BWFL.sync('alpen',{res:A.res,busy:A.busy,sel:r?{lv:r.ok?r.lv:2,label:r.site.n.split(' (')[0]+', '+fDH(r.t0),key:'a'+r.i+'|'+r.t0,why:window.BWFL.reason(r,r.ok?r.lv:2)}:null});document.querySelectorAll('#t-alpen [data-i]').forEach(el=>el.classList.toggle('sel',+el.dataset.i===A.sel));
}
async function saveGPX(){
  const r=A.res&&A.res.find(x=>x.i===A.sel),m=$('#a-gpxm');if(!r)return;
  const g=B.gpx((r.tgt?'Pyrenäenüberquerung ':'Alpenüberquerung ')+fDH(r.t0),r.path);
  try{if(!window.claude){const u=URL.createObjectURL(new Blob([g],{type:'application/gpx+xml'})),l=document.createElement('a');l.href=u;l.download=(r.tgt?'pyrenaeen':'alpen')+'ueberquerung.gpx';document.body.appendChild(l);l.click();l.remove();m.textContent='Gespeichert.';return}
    if(!W.DL)W.DL=window.claude&&await window.claude.use('downloads');if(!W.DL)throw 0;await W.DL.save({filename:(r.tgt?'pyrenaeen':'alpen')+'ueberquerung-'+new Date(r.t0).toISOString().slice(0,13).replace(/[-T]/g,'')+'.gpx',data:new Blob([g],{type:'application/gpx+xml'})});m.textContent='Gespeichert.'}
  catch(e){m.textContent='Speichern in dieser Ansicht nicht möglich – GPX-Text unten zum Kopieren.';$('#a-gpxbox').innerHTML='<textarea readonly>'+esc(g)+'</textarea>'}
}
function longest(v,d){if(typeof v==='string')return v;if((d||0)>5||v==null||typeof v!=='object')return'';let b='';for(const k of Object.keys(v)){const s=longest(v[k],(d||0)+1);if(s.length>b.length)b=s}return b}
/* Luftraum: der Server holt openAIP jede Nacht um 03:00 (GitHub-Lauf «Luftraum täglich»); hier nur den neusten Stand frisch laden */
async function liveAir(){
  const m=$('#a-livem');m.textContent='Lade neusten Luftraum …';
  try{const r=await fetch('airspace.json?'+Date.now(),{cache:'no-store'});if(!r.ok)throw{message:'HTTP '+r.status};const j=await r.json();if(!j||!Array.isArray(j.zones)||!j.zones.length)throw{message:'leere Datei'};
    ST.air={zones:j.zones,stand:j.stand,src:'neu geladen'};MD.setAir(j.zones);A.res=null;render();const m2=$('#a-livem');if(m2)m2.textContent='Luftraum geladen, Stand '+j.stand+' ('+j.zones.length+' Zonen).';
  }catch(e){m.textContent='Neu laden fehlgeschlagen ('+((e&&(e.message||e.code))||'Fehler')+') – bisheriger Stand bleibt.'}
}
/* Gebirge wechseln: Ergebnis des anderen Gebirges weg, Karte auf das neue Gebiet */
function setGeb(id){if(A.busy||id===gebId())return;P.geb=id;A.res=null;A.sel=null;A.err='';A.tz=null;A.gebMiss=null;A.land=[];A.landErr=null;A.foehn=null;W.saveSet();fitGeb();
  if(isPyr())pyrLoad().then(render).catch(e=>{A.err=e.message;render()});else if(BOOTED)prefetchA().catch(()=>{});render()}
function fitGeb(){if(W.mapA)try{W.mapA.setOverlay({lines:[],marks:[]});W.mapA.fit(isPyr()?{minLat:41.4,maxLat:43.7,minLon:-1.9,maxLon:2.4}:{minLat:44.8,maxLat:47.3,minLon:6.8,maxLon:9.9})}catch(e){}}
function bindAlps(){
  const el=$('#t-alpen');
  el.addEventListener('change',e=>{const t=e.target;
    if(t.dataset.p){const k=t.dataset.p;if(t.dataset.str)P[k]=t.value;else{const v=parseFloat(t.value);if(v===v)P[k]=v}
      P.maxH=clamp(P.maxH,2,12);P.wk=clamp(P.wk,0,50);P.ceil=clamp(P.ceil,2500,7000);P.desc=clamp(P.desc,1,5);P.sunBuf=clamp(P.sunBuf,0,180);W.saveSet();if(k==='fogBase'&&A.res){A.res.forEach(judge);const v=ranked().filter(x=>x.ok&&x.lv<2&&x.path&&x.path.length>1);A.sel=v.length?v[0].i:null}
      if(k==='geb'){A.res=null;A.err='';A.tz=null;A.gebMiss=null;if(gebId()!=='alpen')gebLoad(gebId()).then(render).catch(e=>{A.err=e.message;render()})}render()}
    else if(t.dataset.pnear){P.pnear=t.checked;A.res=null;W.saveSet();render()}
    else if(t.dataset.anorth){P.north=t.checked;A.res=null;W.saveSet();render()}
    else if(t.dataset.site&&isPyr()){const id=t.dataset.site,on=pyrSel().map(s=>s.id);P.psites=pyrSites().map(s=>s.id).filter(x=>x===id?t.checked:on.includes(x));W.saveSet()}
    else if(t.dataset.site){const id=t.dataset.site;P.sites=allS().map(s=>s.id).filter(x=>x===id?t.checked:P.sites.includes(x));W.saveSet()}
    else if(t.dataset.cat){P.cat[t.dataset.cat]=t.value;W.saveSet()}
    else if(t.id==='a-file'&&t.files[0])t.files[0].text().then(x=>{$('#a-ta').value=x})});
  el.addEventListener('click',e=>{const t=e.target;{const g=t.closest&&t.closest('[data-geb]');if(g){setGeb(g.dataset.geb);return}}
    if(t.dataset&&t.dataset.aceil){P.ceil=clamp(+t.dataset.aceil,2500,7000);W.saveSet();run()}else if(t.id==='a-run')run();else if(t.id==='a-stop'){W.jobCancel(A,'alps',()=>{A.foehn=null;A.land=[];A.landErr=null});awKill('abgebrochen');render()}else if(t.id==='a-gpx')saveGPX();else if(t.id==='a-live')liveAir();
    else if(t.id==='a-imp'){try{const zp=window.OA.parse($('#a-ta').value),z=window.OA.compact(zp,[43.9,48.3,5.4,11.6],6300);if(ST.air){ST.air.zones=ST.air.zones.concat(z);MD.setAir(ST.air.zones)}$('#a-impm').textContent=z.length+' Zonen im Kartengebiet ergänzt.'+(zp.warn&&zp.warn.length?' Achtung: '+window.OA.warnTxt(zp.warn):'')}catch(x){$('#a-impm').textContent='Import fehlgeschlagen.'}}
    else{const r=t.closest('[data-i]');if(r){A.sel=+r.dataset.i;render();$('#a-mapcard').scrollIntoView({behavior:'smooth',block:'start'})}}});
}
/* Zonenindex für das Höhenprofil aktuell halten */
const _sim=B.buildIndex;B.buildIndex=function(z){return A.idx=_sim(z)};

function renderInfo(){
  const air=ST.air;
  ($('#info-main')||$('#t-annahmen')).innerHTML='<div class="card"><h2>Nur Planungshilfe</h2><p>Nicht zur alleinigen Flugplanung. Modelldaten und vereinfachte Annahmen. Ersetzt weder Flugwetter, AIP, NOTAM, DABS noch die eigene Beurteilung.</p>'+
  '<h3>Wetter</h3><ul><li>Open-Meteo (ICON-D2, ICON-EU, ECMWF, GFS). Ab Tag 4 nur Trend.</li><li>Föhn, Talwinde, Rotoren und Nebel sind schwach abgebildet.</li></ul>'+
  '<h3>Rechnung</h3><ul><li>Vorausschau, mehrere Taktiken, Steuerplan mit Wechsel ±1 h.</li><li>Überhöhung über Bergen = Gipfelwind × 15 m je km/h (max. 1500 m). Windscherung max. 25 km/h je 300 m.</li><li>Föhn ist ein Hinweis, kein Ausschluss: massgebend ist die eingehaltene Überhöhung. Geht es knapp über die Berge (unter 300 m Spielraum) oder gar nicht, zeigt die App eine Alternative mit grösserer Maximalhöhe.</li><li>Heissluft: Gas je Höhe und Temperatur. Gas: Ballast je Steigen, Sonnenuntergang 2 %.</li><li>Landung an Land, Hochgebirge gemieden; Gas bis Ende der bürgerlichen Dämmerung, ohne BY/RU/UA.</li><li>Ergebnisse sind optimistisch (perfekte Höhensteuerung).</li></ul>'+
  '<h3>Sicherheit</h3><ul><li>Föhn Lugano–Zürich ab ±4 hPa, Leewellen, Vereisung, Sauerstoff (EASA), DABS (täglich, nur CH).</li></ul>'+
  '<h3>Luftraum</h3><ul><li>openAIP, Stand '+esc(air?air.stand:'–')+', täglich 03:00 aktualisiert. Kein amtliches AIP, ohne NOTAM ausserhalb CH.</li></ul>'+
  '<h3>Landeraum</h3><ul><li>OpenStreetMap: freie Felder, Wald, Wasser, Siedlung, Schutzgebiete, Leitungen, Wege. Vor Ort beurteilen.</li></ul>'+
  '<h3>Daten</h3><ul><li>Gemeinsamer Speicher für alle Nutzer, frische Daten lädt nur der Admin. Windfelder: Region ~8 km, Alpen ~17 km.</li><li>Version '+(window.BW_VER?window.BW_VER.v+' vom '+window.BW_VER.d.split('-').reverse().join('.'):'?')+'.</li><li>Quellen: Open-Meteo, MeteoSchweiz, openAIP (CC BY-NC 4.0), OpenStreetMap, Kartenkacheln © OpenStreetMap / OpenTopoMap.</li></ul></div>';
}

/* ---------- Start ---------- */
let BOOTED=false,CUR='region';
/* «Annahmen & Grenzen» und «Log» stehen als aufklappbare Abschnitte unter Einstellungen: alte Sprünge (#annahmen, #log) öffnen dort */
function openSet(id){const d=$('#'+(id==='log'?'set-log':'annahmen'));if(!d||d.hidden)return;d.open=true;if(id==='log'&&window.BWLOG)window.BWLOG.render();setTimeout(()=>{try{d.scrollIntoView({behavior:'smooth',block:'start'})}catch(e){}},80)}
function showTab(id){let sub=null;if(/^fahrten\b/.test(String(id||'')))id='fahrten';/* Links von aussen: #fahrten&… (E-Mail, alte Seite fahrten.html) */if(id==='annahmen'||id==='log'){sub=id;id='setup'}
  if(!['fahrten','region','ziel','wetter','alpen','weit','eco','gas','nach','lift','live','setup'].includes(id))id='region';CUR=id;
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===id));
  ['fahrten','region','ziel','wetter','alpen','weit','eco','gas','nach','lift','live','setup'].forEach(t=>{const e=$('#t-'+t);if(e)e.hidden=t!==id});if((id==='setup'||id==='lift')&&window.BWS)window.BWS.render();
  if(id==='region'&&W.mapR)W.mapR.resize();if(id==='ziel'&&W.mapZ){W.mapZ.resize();if(window.BWZ)window.BWZ.draw()}if(id==='alpen'&&W.mapA){W.mapA.resize();if(window.BWSYN)window.BWSYN.render()}if(id==='weit'&&W.mapW)W.mapW.resize();if(id==='nach'&&W.mapN){W.mapN.resize();window.BWN&&window.BWN.render()}if(id==='eco'&&W.mapE){W.mapE.resize();window.BWE&&window.BWE.render()}if(id==='gas'&&W.mapG){W.mapG.resize();window.BWF&&window.BWF.loadAirEU&&window.BWF.loadAirEU()}
  /* T-01: Lufträume Europa erst mit einem Reiter, der sie zeigt oder prüft (aus IndexedDB, sonst einmal 1.2 MB); jede Rechnung wartet selbst darauf */
  if(['weit','alpen','eco','nach'].includes(id)&&window.BWF&&window.BWF.loadAirEU)setTimeout(()=>{try{window.BWF.loadAirEU()}catch(e){}},300);
  if(sub)openSet(sub);if(id==='live'&&window.BWLV)window.BWLV.show();if(id==='fahrten'&&window.BWMF)window.BWMF.show();if(id==='wetter'){if(window.BWX)window.BWX.render();if(window.BWFL)window.BWFL.renderWx()}
  if(BOOTED)tabLoad(id);
}
async function getJSON(f){const r=await fetch(f);if(!r.ok)throw new Error(f+' '+r.status);return r.json()}
const T0=s=>window.BWT?window.BWT(s):s;
/* T-01/T-06: feste Daten (Karten, Gelände) auf dem Gerät halten (Cache-API), Schlüssel = Datei + Inhaltskennung aus <meta name="datav"> (setzt tools/build.js
   beim Ausliefern). Ohne Kennung (Entwicklung) normal laden – nie eine alte Fassung ohne Kennung festhalten. */
const DATAV=(()=>{const o={};try{const m=document.querySelector('meta[name=datav]');for(const x of String(m&&m.content||'').split(';')){const i=x.indexOf(':');if(i>0)o[x.slice(0,i)]=x.slice(i+1)}}catch(e){}return o})();
async function dataJSON(f){const v=DATAV[f];if(!v||typeof caches==='undefined')return getJSON(f);const u=f+'?v='+v;
  try{const c=await caches.open('bm-data'),hit=await c.match(u);if(hit)return hit.json();const r=await fetch(u);if(!r.ok)throw new Error(f+' '+r.status);
    c.put(u,r.clone()).then(()=>c.keys()).then(K=>K.forEach(q=>{const x=new URL(q.url);if(x.pathname.endsWith('/'+f)&&x.search!=='?v='+v)c.delete(q)})).catch(()=>{});return r.json()}
  catch(e){return getJSON(f)}}
W.sortRender.alp=()=>render();
/* Föhnindex: Luftdruckunterschied Lugano − Zürich (auf Meereshöhe reduziert). Ab ±4 hPa Föhn, ab ±8 hPa starker Föhn.
   Positiv = Südföhn (Druck im Süden höher), negativ = Nordföhn. */
/* Pyrenäen: Monzón (Ebro-Becken) − Lannemezan, das Stationspaar der Föhnauswertung am Pic du Midi (Gueffier u. a., Atmos. Chem. Phys. 24, 287, 2024). Die Studie nennt keine Schwelle;
   ±4/±8 hPa sind von den Alpen übernommen – darum nur Hinweis. */
async function foehnIdx(){const py=isPyr(),S=B.parseOM(await W.om('https://api.open-meteo.com/v1/forecast?'+B.qs({latitude:py?'41.90,43.13':'46.00,47.46',longitude:py?'0.18,0.37':'8.96,8.55',hourly:'pressure_msl',models:P.model&&P.model!=='best_match'?P.model:undefined,forecast_days:Math.min(8,(+P.days||3)+1),timezone:'GMT'})));
  if(S.length<2||!S[0].h.pressure_msl||!S[1].h.pressure_msl)return null;return{t:S[0].t,d:S[0].h.pressure_msl.map((p,i)=>p!=null&&S[1].h.pressure_msl[i]!=null?p-S[1].h.pressure_msl[i]:null)}}
function foehnAt(t0,t1){const F=A.foehn;if(!F)return null;let best=null;for(let i=0;i<F.t.length;i++){if(F.t[i]<t0-36e5||F.t[i]>t1+36e5||F.d[i]==null)continue;if(best==null||Math.abs(F.d[i])>Math.abs(best))best=F.d[i]}return best}
async function boot(){
  document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{try{location.hash=b.dataset.tab}catch(e){}showTab(b.dataset.tab)});
  window.addEventListener('hashchange',()=>showTab(location.hash.slice(1)));
  W.mapR=new window.VMap($('#r-map'));if(window.BWKW)window.BWKW.attach(W.mapR,null);W.mapR.onMark=q=>{W.ST.mark=q;W.renderRegion()};W.pkRegister('reg',{map:()=>W.mapR,cur:()=>{const c=SET.cust;return c&&isFinite(+c.lat)&&isFinite(+c.lon)?c:null},set:(n,lat,lon)=>W.setCust(lat,lon,n),del:()=>{SET.cust=null;if(W.Q.site==='cust')W.Q.site='hasle';W.ST.surf=null;W.loadRegion()},render:()=>W.renderRegion()});W.mapA=new window.VMap($('#a-map'));if(window.BWKW)window.BWKW.attach(W.mapA,()=>{const F=A.grid&&A.grid[A.gk];return F?{F,idx:A.idx||null,cloud:W.cloudOpt(),shear:W.shearLim(),zMax:SET.A.ceil,maxMin:10*60}:null});W.pkRegister('alp',{map:()=>W.mapA,cur:()=>(isPyr()?P.pcust:P.cust)||null,set:(n,lat,lon)=>{if(isPyr()){P.pcust={n,lat,lon};P.psites=['cust']}else{P.cust={n,lat,lon};P.sites=['cust']}A.res=null;A.sel=null},del:()=>{if(isPyr()){P.pcust=null;P.psites=(P.psites||[]).filter(x=>x!=='cust');if(!P.psites.length)P.psites=null}else{P.cust=null;P.sites=P.sites.filter(x=>x!=='cust');if(!P.sites.length)P.sites=STARTS.map(s=>s.id)}A.res=null;A.sel=null},render:()=>{render();const c=allS().find(s=>s.id==='cust');if(c&&W.mapA)W.mapA.setOverlay({lines:[],marks:[{lat:c.lat,lon:c.lon,label:'Start '+c.n,color:'#18864b'}]})}});
  W.mapR.fit({minLat:46.85,maxLat:47.2,minLon:7.35,maxLon:7.95});fitGeb();if(isPyr())pyrLoad().then(render).catch(()=>{});
  window.BWF&&window.BWF.boot();
  W.bindRegion();bindAlps();renderInfo();render();W.renderRegion();showTab(location.hash.slice(1));
  /* gespeicherte feine Reliefkacheln und abgelaufene Wetterdaten */
  for(const k of W.LS.keys('bw2d|')){const a=k.slice(5).split('/'),v=W.LS.get(k);if(v&&a.length===3){B.DEM.fine.set(B.fineKey(+a[0],+a[1],+a[2]),v.split(',').map(Number))}}
  for(const k of W.LS.keys('bw2c|')){const v=W.LS.get(k)||'',t=+v.slice(0,v.indexOf('|'));if(!(Date.now()-t<40*60000)&&!/elevation/.test(k))W.LS.del(k)}
  dataJSON('dem.json').then(j=>{B.DEM.grids=j.grids.concat(B.DEM.grids.filter(g=>g.coarse));B.DEM.ver++;MD.redraw(true)}).catch(()=>W.stat('Reliefdaten nicht geladen'));
  /* Gelände ganz Europa (fest eingebaut, 0,1° × 0,15°, Maximum-gefiltert) – nach den feinen Rastern, damit diese Vorrang haben */
  dataJSON('dem_eu.json').then(j=>{if(!j||!j.b64)return;const s=atob(j.b64),z=new Int16Array(s.length);for(let i=0;i<s.length;i++)z[i]=s.charCodeAt(i)*(j.unit||20);
    if(z.length!==j.ny*j.nx)return;B.DEM.grids=B.DEM.grids.filter(g=>g.id!=='eu2').concat([{id:'eu2',coarse:1,mx:1,src:j.src,lat0:j.lat0,lon0:j.lon0,dlat:j.dlat,dlon:j.dlon,ny:j.ny,nx:j.nx,z}]);B.DEM.ver++}).catch(()=>{});
  /* T-01: Kartengrundlage Schweiz (klein, auch für die Seen-Prüfung der Alpenrechnung) sofort; Europa und OSM Schweiz (3.4 MB) erst, wenn eine Karte sie zeichnet */
  const baseP=W.baseP=dataJSON('basemap.json').then(j=>{ST.base=j;MD.setBase(j)}).catch(()=>{});
  /* Ortsnamen (Landeplatz «bei …») kommen auch aus diesen Daten: jede Rechnung wartet darauf (W.vecP in run/runWeit/runNacht und loadAirEU) */
  let vecP=null;W.vecP=()=>vecP||(vecP=(MD.setStatus&&MD.setStatus(T0('lädt Kartendaten …')),Promise.all([baseP.then(()=>dataJSON('basemap_eu.json')).then(j=>MD.setBaseEU&&MD.setBaseEU(j)),dataJSON('osm_ch.json').then(j=>MD.setOSM(j))]).catch(()=>{}).then(()=>{MD.setStatus&&MD.setStatus('')})));
  MD.wantVec=()=>W.vecP();
  getJSON('airspace.json').then(j=>{ST.air={zones:j.zones,stand:j.stand,src:'eingebauter Stand'};MD.setAir(j.zones);renderInfo();render()}).catch(()=>{ST.air=null;render()});
  try{W.MCP=window.claude&&window.claude.use?await window.claude.use('mcp'):null;if(W.MCP&&window.BWNET)W.MCP=window.BWNET.mcp(W.MCP)}catch(e){W.MCP=null}
  BOOTED=true;tabLoad(CUR);
  try{W.DL=window.claude&&window.claude.use?await window.claude.use('downloads'):null}catch(e){}
}
async function prefetchA(){if(gebId()!=='alpen')return;let AG;try{AG=aGrid()}catch(e){return}const lons=AG.lons,fd=Math.min(8,(+P.days||3)+1),gk=P.model+AG.k+'|'+fd;
  if(!A.grid[gk])A.grid[gk]=await W.fetchField(AG.lats,lons,P.model,B.PL_ALP,!FINEA,fd,'Alpenüberquerung');
  /* A.gk = Windfeld der angezeigten Ergebnisse: ein im Hintergrund geladenes Alpenfeld darf es nicht ersetzen (David 27.12.2026: «Höhenvergleich: Daten fehlen» bei einer Pyrenäenfahrt) */
  if(gebId()==='alpen'&&!A.busy&&!A.res)A.gk=gk}
/* Beim Start lädt nur der geöffnete Reiter (auch über Lesezeichen, z. B. #gas). Die übrigen holen ihr Wetter beim ersten Öffnen (einmal je Sitzung). */
/* fahrten: die Favoriten-Übersicht braucht das Wetter der Startplätze – öffnet die App direkt im Reiter Favoriten, blieb sie sonst bei «Lade Wetter der Startplätze …» stehen (1.1.2027) */
const TABPRE={fahrten:['Region',()=>W.loadRegion()],region:['Region',()=>W.loadRegion()],lift:['Region',()=>W.loadRegion()],wetter:['Wetterkarte',()=>window.BWX&&window.BWX.load()],alpen:['Alpenüberquerung',async()=>{if(window.BWSYN)window.BWSYN.load();await prefetchA()}],weit:['Weitfahrt',()=>window.BWF&&window.BWF.prefetchWeit()],eco:['Eco Flight',()=>window.BWE&&window.BWE.prefetch()],gas:['Gasballon',()=>window.BWF&&window.BWF.prefetchGas()]},TABDONE={};
async function tabLoad(id){const T=TABPRE[id];if(!T||TABDONE[T[0]])return;TABDONE[T[0]]=1;
  if(T[0]==='Region')return T[1]();
  try{if(!await W.proxyOK())return;W.stat('Lade Wetter: '+T[0]+' …');await T[1]();W.stat(T[0]+': Wetter geladen.')}catch(e){TABDONE[T[0]]=0}}
window.BWA={prefetchA,STARTS,allS,ensureDemEast,southOf,coastCut,foehnAt,A,run,render,judge,ranked,altChart,boot,tabLoad,altTxt,TIGHT,PYR,pyrLoad,pyrSites,pyrSide,setGeb,isPyr};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
