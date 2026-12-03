/* Ballon-Wetter v2 – Tab Alpenüberquerung, Tab Annahmen, Start der Seite. */
(function(){
'use strict';
const B=window.B,MD=window.MapData,W=window.BW,clamp=B.clamp,$=s=>document.querySelector(s);
const{ST,A,SET,esc,fHM,fDay,fDH,hm,chip,lamp,LVN,HASLE,sortRows,sth,sortNote,fbar,fpass}=W;
const P=SET.A;
const altColor=z=>'hsl('+Math.round(225-225*clamp((z-300)/5700,0,1))+',85%,44%)';
const rngA=(a,b,s)=>{const r=[];for(let x=a;x<=b+1e-9;x+=s)r.push(+x.toFixed(3));return r};
/* Windfeld Alpen: auf der eigenen Seite 0,15° × 0,2° (~17 × 15 km, 21 × 19 Punkte, mit Osten 21 × 36), im Claude-Artefakt grob wie bisher (~55 km) */
const FINEA=!(window.claude&&window.claude.use);
const GRID=FINEA?{lats:rngA(44.8,47.8,0.15),lons:rngA(6.6,10.2,0.2)}:{lats:[44.8,45.3,45.8,46.3,46.8,47.3,47.8],lons:[6.6,7.3,8.0,8.7,9.4,10.1]},GRID_E=FINEA?rngA(10.4,13.6,0.2):[10.8,11.5,12.2,12.9,13.6];
/* Osten (Dolomiten, Venetien, Friaul) nur, wenn Toblach gewählt ist */
const eastOn=()=>(P.sites||[]).includes('toblach');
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
  g.z=z;B.DEM.grids.push(g);B.DEM.ver++;MD.redraw(true);
}
/* Startorte der Alpenüberquerung (Ortslage, nicht die genaue Startwiese) */
const STARTS=[{id:'lausanne',n:'Lausanne',lat:46.545,lon:6.640,elev0:600},{id:'fribourg',n:'Fribourg',lat:46.806,lon:7.161,elev0:630},{id:'thun',n:'Thun',lat:46.758,lon:7.628,elev0:560},
  {id:'hasle',n:'Hasle (Ballonwiese)',lat:HASLE.lat,lon:HASLE.lon,elev0:HASLE.elev0},{id:'buochs',n:'Buochs',lat:46.974,lon:8.420,elev0:450},{id:'ebnat',n:'Ebnat-Kappel',lat:47.262,lon:9.125,elev0:640},{id:'gossau',n:'Gossau SG',lat:47.416,lon:9.250,elev0:640},{id:'toblach',n:'Toblach (Südtirol)',lat:46.7335,lon:12.2205,elev0:1220}];
/* eigener Startplatz (SET.A.cust) zusätzlich zu den festen Startorten */
const allS=()=>STARTS.concat(P.cust&&isFinite(+P.cust.lat)?[{id:'cust',n:P.cust.n||'Eigener Startplatz',lat:+P.cust.lat,lon:+P.cust.lon,elev0:Math.round(B.elev(+P.cust.lat,+P.cust.lon)||500)}]:[]);
if(P.wk==null)P.wk=15;if(!P.sites)P.sites=STARTS.map(s=>s.id);if(!P.tobl){P.tobl=1;if(!P.sites.includes('toblach'))P.sites.push('toblach')}if(!P.days)P.days=3;
const REFS0=[[45.07,7.69,'Turin'],[45.47,7.88,'Ivrea'],[45.32,8.42,'Vercelli'],[45.446,8.62,'Novara'],[45.19,9.16,'Pavia']],REFS_E=[[45.67,12.24,'Treviso'],[45.96,12.66,'Pordenone'],[46.06,13.24,'Udine']];
let REFS=REFS0;
const yieldUI=()=>new Promise(r=>setTimeout(r,12));
function nearPlace(lat,lon){let b=null,bd=1e9;for(const l of MD.labels){if(l.k!=='pl'||l.r>2)continue;const d=B.dist(lat,lon,l.lat,l.lon);if(d<bd){bd=d;b=l}}
  return b?(bd<2?'bei '+b.t:Math.round(bd)+' km '+B.rose(B.bearing(b.lat,b.lon,lat,lon))+' von '+b.t):lat.toFixed(3)+'°N '+lon.toFixed(3)+'°E'}

async function run(){W.newAct&&W.newAct('alpen');
  if(A.busy)return;A.busy=true;A.res=null;A.err='';A.msg='Lade Windfeld (7 Abrufe) …';render();
  try{
    if(!B.DEM.grids.length)throw new Error('Geländedaten (dem.json) nicht geladen – Seite neu öffnen.');
    if(!ST.air)throw new Error('Luftraumdaten (airspace.json) nicht geladen – Berechnung ohne Luftraum wäre irreführend.');
    const E=eastOn(),lons=E?GRID.lons.concat(GRID_E):GRID.lons,gk=P.model+(E?'|E':'')+'|'+Math.min(8,(+P.days||3)+1);REFS=E?REFS0.concat(REFS_E):REFS0;
    if(E)await ensureDemEast();
    if(!A.grid[gk])A.grid[gk]=await W.fetchField(GRID.lats,lons,P.model,B.PL_ALP,!FINEA,Math.min(8,(+P.days||3)+1));
    A.gk=gk;const F=A.grid[gk];if(F.tv0===Infinity)throw new Error('Das gewählte Modell liefert keine Höhenwinde.');
    try{A.foehn=await foehnIdx()}catch(e){A.foehn=null}
    if(!ST.surf)await W.loadSurface().catch(()=>{});
    const SS=allS().filter(s=>P.sites.includes(s.id));if(!SS.length)throw new Error('Kein Startort gewählt.');
    {const AS=allS(),key=AS.map(s=>s.id+s.lat+','+s.lon).join('|');if(!A.ssurf||A.ssKey!==key)try{const Pm=B.parseOM(await W.om(B.urlSurface(AS)));A.ssurf={};A.ssKey=key;AS.forEach((s,i)=>{if(Pm[i])A.ssurf[s.id]=Pm[i]})}catch(e){A.ssurf=null}}
    W.loadProfile(HASLE).then(render);
    const lakes=(ST.base?ST.base.lakes:[]).map(l=>{let a=90,b=-90,c=180,d=-180;const q=l.p.map(p=>{a=Math.min(a,p[0]);b=Math.max(b,p[0]);c=Math.min(c,p[1]);d=Math.max(d,p[1]);return[p[1],p[0]]});return{b:[a,b,c,d],q}});
    A.msg='Suche flaches Gelände in Italien …';render();await yieldUI();
    const plain=A.plain=B.buildPlain({lat0:44.8,lon0:6.6,lat1:47.8,lon1:E?13.8:10.08,maxElev:P.flatMax,lakes});
    if(!plain.n)throw new Error('Kein flaches Gelände unter '+P.flatMax+' m gefunden – Grenzwert prüfen.');
    const zones=B.prepZones(ST.air.zones,P.cat,P.margin,P.ceil),idx=B.buildIndex(zones);
    const step=P.step*60000,now=Date.now(),starts=[];
    for(const S of SS)for(let d=0;d<Math.min(8,P.days);d++){const t=now+d*864e5,sr=B.sunTimes(t,S.lat,S.lon).rise,ss=B.sunTimes(t,45.4,S.lon>10?S.lon:8.4).set;
      for(let s=Math.ceil(Math.max(sr,now+15*60000)/step)*step;s<=ss-P.sunBuf*60000-90*60000;s+=step)if(s>=F.tv0&&s+2*3600000<=F.tv1+3600000)starts.push({t:s,ss,S})}
    starts.sort((x,y)=>x.t-y.t);
    if(!starts.length)throw new Error('Kein Startzeitpunkt zwischen Sonnenaufgang und Sonnenuntergang im Prognosezeitraum.');
    const res=[],POTA={};
    for(let i=0;i<starts.length;i++){
      A.msg='Berechne '+starts[i].S.n+' · Start '+(i+1)+' von '+starts.length+' ('+zones.length+' Luftraumzonen, '+plain.n+' flache Rasterzellen) …';render();await yieldUI();
      const dk=new Date(starts[i].ss).toISOString().slice(0,10);if(!POTA[dk]){const T=starts.filter(q=>new Date(q.ss).toISOString().slice(0,10)===dk).map(q=>q.t),lv=[];for(let z=600;z<=P.ceil;z+=600)lv.push(z);
        POTA[dk]=B.potential(F,{t0:Math.min(...T),t1:Math.min(starts[i].ss,Math.max(...T)+W.hotMaxH(P.maxH)*36e5),dtH:0.5,res:0.1,levels:lv,ground:(la,lo)=>(B.terrMax(la,lo)||B.elev(la,lo,false)||500)+P.clr,term:(la,lo)=>-plain.d(la,lo)})}
      const S=starts[i].S,r=B.simulate({pot:POTA[dk],cloud:W.cloudOpt(),shear:W.shearLim(),F,lat:S.lat,lon:S.lon,elev:S.elev0,t0:starts[i].t,maxH:W.hotMaxH(P.maxH),ceil:P.ceil,clr:P.clr,wk:P.wk,margin:P.margin,desc:P.desc,sunSet:starts[i].ss,sunBuf:P.sunBuf,K:110,plain,idx});
      r.i=i;r.site=S;r.sv=A.ssurf&&A.ssurf[S.id]?B.evalHour(A.ssurf[S.id],r.t0,SET.th):null;res.push(r);
    }
    /* Wetter am Landeort (Nebel, Bodenwind): ein gebündelter Abruf je 8 Punkte */
    A.msg='Lade Nebel- und Bodenwinddaten für die Landeorte …';render();
    const pts=[];for(const r of res)if(r.ok){const la=+r.end.lat.toFixed(1),lo=+r.end.lon.toFixed(1);if(!pts.some(p=>p[0]===la&&p[1]===lo))pts.push([la,lo])}
    REFS.forEach(p=>pts.push([p[0],p[1]]));A.land=[];A.landErr=null;
    try{for(let i=0;i<pts.length;i+=8){const ch=pts.slice(i,i+8),Pm=B.parseOM(await W.om(B.urlLanding(ch)));Pm.forEach((x,k)=>{if(ch[k])A.land.push({lat:ch[k][0],lon:ch[k][1],P:x})})}}catch(e){A.landErr=W.errText(e)}
    for(const r of res)judge(r);
    A.res=res;{const v=ranked().filter(x=>x.ok&&x.lv<2&&x.path&&x.path.length>1);A.sel=v.length?v[0].i:null}A.msg='';
  }catch(e){A.msg='';A.err=e&&e.code?W.errText(e):(e&&e.message)||String(e)}
  A.busy=false;render();
}
function judge(r){
  r.wx=null;r.lv=2;r.notes=[];
  if(!r.ok){r.notes.push(r.why);return}
  let lv=0;const up=(l,t)=>{lv=Math.max(lv,l);r.notes.push(t)};
  let b=null,bd=1e9;for(const p of A.land||[]){const d=B.dist(r.end.lat,r.end.lon,p.lat,p.lon);if(d<bd){bd=d;b=p}}
  if(b&&bd<25){const wx=r.wx=B.landingWx(b.P,r.end.t,P.fogBase);if(wx){r.wx.km=bd;
      if(wx.fog.lv)up(wx.fog.lv,'Landeort: '+wx.fog.txt);
      if(wx.wind>SET.th.wNo||wx.gust>SET.th.gNo)up(2,'Bodenwind am Landeort '+Math.round(wx.wind)+'/'+Math.round(wx.gust)+' km/h');else if(wx.wind>SET.th.wGo||wx.gust>SET.th.gGo)up(1,'Bodenwind am Landeort '+Math.round(wx.wind)+'/'+Math.round(wx.gust)+' km/h');
      if(wx.precip>SET.th.pNo)up(2,'Niederschlag am Landeort')}else up(1,'Landezeit ausserhalb der Nebelprognose')}
  else up(1,'keine Nebel-/Winddaten für den Landeort');
  if(r.sv){if(r.sv.lv)up(r.sv.lv,'Start '+r.site.n.split(' (')[0]+': '+r.sv.why.join(', '))}else up(1,'Wetter am Startort nicht geladen');
  if(r.warns.length)up(1,r.warns.length+' Freigabe-/Warnzone'+(r.warns.length>1?'n':'')+' berührt');
  if(r.pastData)up(1,'Fahrt reicht über das Prognoseende');
  if(A.foehn){const d=foehnAt(r.t0,r.end?r.end.t:r.t0+6*36e5);if(d!=null){r.foehn=d;const a2=Math.abs(d),kind=d>0?'Südföhn':'Nordföhn';
    if(a2>=8)up(2,'starker '+kind+' (Lugano–Zürich '+(d>0?'+':'')+d.toFixed(1)+' hPa) – Lee-Turbulenz und Rotoren');else if(a2>=4)up(1,kind+' (Lugano–Zürich '+(d>0?'+':'')+d.toFixed(1)+' hPa) – Turbulenz im Lee möglich')}}
  r.lv=lv;
}
const ranked=(L)=>(L||A.res).slice().sort((a,b)=>a.lv-b.lv||(b.ok-a.ok)||((b.ok?b.dflown:0)-(a.ok?a.dflown:0))||a.warns.length-b.warns.length||a.t0-b.t0);

function altChart(r){
  const Wd=900,Hh=260,L=46,Bm=24,p=r.path,t0=p[0].t,T=Math.max(0.5,(p[p.length-1].t-t0)/3600000),ym=Math.max(6500,P.ceil+400);
  const X=t=>L+(t-t0)/3600000/T*(Wd-L-10),Y=z=>Hh-Bm-clamp(z,0,ym)/ym*(Hh-Bm-8);
  let s='<svg viewBox="0 0 '+Wd+' '+Hh+'" class="chart" role="img" aria-label="Höhenprofil">';
  for(let z=0;z<=ym;z+=1000)s+='<line x1="'+L+'" x2="'+(Wd-10)+'" y1="'+Y(z)+'" y2="'+Y(z)+'" stroke="rgba(127,142,163,.3)"/><text x="4" y="'+(Y(z)+4)+'" font-size="10" fill="var(--mut)">'+z+' m</text>';
  for(let h=0;h<=T;h+=T>8?2:1)s+='<text x="'+X(t0+h*3600000)+'" y="'+(Hh-7)+'" font-size="10" text-anchor="middle" fill="var(--mut)">'+fHM(t0+h*3600000)+'</text>';
  /* Wolken entlang des Fahrwegs (Bedeckung je 200 m aus dem Windfeld des Modells) */
  {const F=A.grid&&A.grid[A.gk],cov=(W.SET.cloud&&W.SET.cloud.cov)||60;if(F&&F.cl)for(let i=0;i<p.length;i++){const n=p[i],x0=X(i?(p[i-1].t+n.t)/2:n.t),x1=X(i<p.length-1?(n.t+p[i+1].t)/2:n.t);
    for(let z=200;z<ym;z+=200){const cc=B.cloudF(F,n.lat,n.lon,z,n.t);if(cc<15)continue;const dense=cc>=cov;
      s+='<rect x="'+x0.toFixed(1)+'" width="'+Math.max(1,x1-x0).toFixed(1)+'" y="'+Y(z+100).toFixed(1)+'" height="'+Math.max(1,Y(z-100)-Y(z+100)).toFixed(1)+'" fill="'+(dense?'#4b5563':'#8b95a3')+'" fill-opacity="'+(0.15+0.7*Math.pow(cc/100,1.3)).toFixed(2)+'" data-tip="'+esc('<b>Wolken '+Math.round(cc)+' %</b>'+(dense?' – in Wolken':'')+'<br>'+(z-100)+'–'+(z+100)+' m · '+fHM(n.t))+'"/>'}}}
  /* Lufträume über dem Fahrweg (alle aktiven Kategorien) */
  if(A.idx)for(let i=0;i<p.length;i++){const n=p[i],g=B.elev(n.lat,n.lon,false)||0,x0=X(i?(p[i-1].t+n.t)/2:n.t),x1=X(i<p.length-1?(n.t+p[i+1].t)/2:n.t);
    for(const z of B.zonesAt(A.idx,n.lat,n.lon)){if(!B.inZ(z,n.lat,n.lon,0))continue;const fl=z.fa?g+z.f:z.f,ch=Math.min(z.ca?g+z.c:z.c,ym);if(fl>=ym)continue;
      s+='<rect x="'+x0.toFixed(1)+'" width="'+Math.max(1,x1-x0).toFixed(1)+'" y="'+Y(ch).toFixed(1)+'" height="'+Math.max(1,Y(fl)-Y(ch)).toFixed(1)+'" fill="'+(z.sev==='hard'?'rgba(207,46,34,.28)':'rgba(185,122,0,.2)')+'" data-tip="'+esc(window.BWF&&window.BWF.airTip?window.BWF.airTip(z,fl,z.ca?g+z.c:z.c):z.n)+'"/>'}}
  let tr='M'+X(t0)+','+Y(0)+' ',en='';p.forEach((n,i)=>{const x=X(n.t).toFixed(1);tr+='L'+x+','+Y(B.elev(n.lat,n.lon,false)||0).toFixed(1)+' ';const m=B.terrMax(n.lat,n.lon);if(m!=null)en+=(en?'L':'M')+x+','+Y(m).toFixed(1)+' '});tr+='L'+X(p[p.length-1].t)+','+Y(0)+' Z';
  s+='<path d="'+tr+'" fill="#8a7a6a" opacity=".6"/><path d="'+en+'" fill="none" stroke="#8a7a6a" stroke-dasharray="3 3"/>';
  s+='<line x1="'+L+'" x2="'+(Wd-10)+'" y1="'+Y(P.ceil)+'" y2="'+Y(P.ceil)+'" stroke="var(--no)" stroke-dasharray="6 4"/><text x="'+(Wd-12)+'" y="'+(Y(P.ceil)-3)+'" font-size="10" text-anchor="end" fill="var(--no)">Limit '+P.ceil+' m</text>';
  for(let i=1;i<p.length;i++)s+='<line x1="'+X(p[i-1].t).toFixed(1)+'" y1="'+Y(p[i-1].alt).toFixed(1)+'" x2="'+X(p[i].t).toFixed(1)+'" y2="'+Y(p[i].alt).toFixed(1)+'" stroke="'+altColor(p[i].alt)+'" stroke-width="3.2" stroke-linecap="round"/>';
  return s+'</svg><div class="note">Braun = Modellgelände unter dem Fahrweg (~2 km Raster, Gipfel sind in Wirklichkeit höher), gestrichelt = konservative Hülle (Maximum im Umkreis ~4 km). Rot/gelb hinterlegt = harte bzw. Freigabe-Lufträume über dem Fahrweg, grau = Wolken (dunkel = in Wolken). Maus auf Luftraum oder Wolke zeigt Details mit Funkstelle und Frequenz.</div>';
}

function render(){
  const hd=$('#a-head'),ft=$('#a-foot'),rs=$('#a-rest');
  const num=(k,l,st,w)=>'<label>'+l+'<input type="number" data-p="'+k+'"'+(k==='ceil'?' data-u="m"':'')+' step="'+st+'" value="'+P[k]+'"></label>';
  let h='<div class="card"><h2>Alpenüberquerung nach Italien</h2><div class="row" style="margin-bottom:8px"><b>Startorte:</b>'+allS().map(s=>'<label><input type="checkbox" data-site="'+s.id+'"'+(P.sites.includes(s.id)?' checked':'')+'> '+esc(s.n)+'</label>').join('')+'</div>'+W.pickBox('alp')+'<div class="grid2" style="margin-top:8px">'+
    '<label>Tage voraus<select data-p="days">'+[1,2,3,4,5,6,7].map(x=>'<option value="'+x+'"'+(x===P.days?' selected':'')+'>'+x+'</option>').join('')+'</select></label>'+
    num('ceil','Höhenlimit – wird nur genutzt, wenn nötig (MSL)',100)+num('maxH','Max. Fahrzeit (h)',0.5)+num('sunBuf','Landung vor Sonnenuntergang (min)',5)+num('fogBase','Hochnebel-Basis mind. (m ü. Grund)',50)+num('flatMax','Flaches Gelände bis (m MSL)',10)+num('clr','Mindest-Überhöhung über Gelände (m)',50)+num('wk','Überhöhung je km/h Gipfelwind (m)',5)+num('margin','Puffer um harte Lufträume (km)',0.5)+num('desc','Sinkrate Abstieg (m/s)',0.5)+
    '<label>Startraster<select data-p="step">'+[30,60,120].map(x=>'<option value="'+x+'"'+(x===P.step?' selected':'')+'>alle '+x+' min</option>').join('')+'</select></label>'+
    '<label>Wettermodell<select data-p="model" data-str="1">'+[['best_match','Standard (bestes je Ort)'],['icon_eu','ICON-EU'],['ecmwf_ifs025','ECMWF'],['gfs_seamless','GFS']].map(m=>'<option value="'+m[0]+'"'+(m[0]===P.model?' selected':'')+'>'+m[1]+'</option>').join('')+'</select></label></div>'+
    '<div class="row" style="margin-top:10px"><button class="pri" id="a-run"'+(A.busy?' disabled':'')+'>'+(A.busy?'Rechne …':'Fenster berechnen')+'</button><span class="note">Kein festes Ziel: gesucht wird jede Landung in flachem Gelände in Italien, Start ab Sonnenaufgang. Erste Berechnung ≈ 9–11 Connector-Abrufe. Rechenzeit wächst mit Startorten × Tagen × Startraster.</span></div>'+
    (A.msg?'<div class="box">'+esc(A.msg)+'</div>':'')+(A.err?'<div class="box l2">'+esc(A.err)+'</div>':'')+(A.landErr?'<div class="box l1">Nebel-/Winddaten der Landeorte nicht ladbar: '+esc(A.landErr)+'</div>':'')+'</div>';
  let f='',rest='';
  const r=A.res&&A.res.find(x=>x.i===A.sel);
  if(A.res){
    const RES=A.res,okV=x=>x.ok&&x.lv<2&&x.path&&x.path.length>1,okL=ranked(RES).filter(okV);
    if(RES.length){
    const best=okL[0]||ranked(RES)[0],nOk=RES.filter(x=>x.ok).length;
    h+='<div class="hero l'+(okL[0]?best.lv:2)+(okL[0]?' clk" data-i="'+best.i:'')+'"><div class="big">'+(okL[0]?(best.lv===0?'Bestes Fenster':'Bestes Fenster (mit Vorbehalt)')+': Start '+esc(best.site.n)+' '+fDH(best.t0)+' → Landung '+fHM(best.end.t)+' '+esc(nearPlace(best.end.lat,best.end.lon))+' '+lamp(best.lv):'Kein Fenster erfüllt alle Bedingungen')+'</div><div class="note">'+
      (okL[0]?'Fahrzeit '+hm(best.dur)+', max. '+Math.round(best.maxAlt)+' m, '+Math.round(best.dflown)+' km, Landung '+Math.round((best.sunSet-best.end.t)/60000)+' min vor Sonnenuntergang ('+fHM(best.sunSet)+')'+(best.wx?' · Landeort: '+esc(best.wx.fog.txt)+', Bodenwind '+Math.round(best.wx.wind)+' km/h':'')+(best.notes.length?'<br>Vorbehalte: '+esc(best.notes.join(' · ')):''):esc(best.why||''))+
      '<br>'+RES.filter(x=>x.ok&&x.lv===0).length+' grün, '+RES.filter(x=>x.ok&&x.lv===1).length+' gelb, '+RES.filter(x=>!(x.ok&&x.lv<2)).length+' rot – von '+RES.length+' gerechneten Starts ('+nOk+' erreichen flaches Gelände in Italien innerhalb von '+P.maxH+' h und vor Sonnenuntergang).</div></div>';
    h+=window.BWF.top10({title:'Alpenüberquerungen',rankTxt:'bestes Wetter, dann weiteste Strecke',rows:okL,valid:okV,attr:x=>'data-i="'+x.i+'"',
      cols:[['',x=>lamp(x.lv)],['Startort',x=>esc(x.site.n)],['Start',x=>fDH(x.t0)],['Wetter am Start',x=>x.sv?lamp(x.sv.lv)+' <span class="note">'+Math.round(x.sv.wind)+'/'+Math.round(x.sv.gust)+' km/h</span>':'–'],['Landung',x=>fHM(x.end.t)+' <span class="note">(SU '+fHM(x.sunSet)+')</span>'],['Landeort',x=>esc(nearPlace(x.end.lat,x.end.lon))+' <span class="note">'+Math.round(B.elev(x.end.lat,x.end.lon,false)||0)+' m</span>'],['Nebel / Wind dort',x=>x.wx?'<span class="chip l'+x.wx.fog.lv+'">'+esc(x.wx.fog.short)+'</span> '+Math.round(x.wx.wind)+' km/h':'–'],['Dauer',x=>hm(x.dur)],['Strecke',x=>'<b>'+Math.round(x.dflown)+' km</b>'],['max. Höhe',x=>Math.round(x.maxAlt)+' m'],['Lufträume',x=>x.warns.length?esc(x.warns.length+'× '+x.warns[0]+(x.warns.length>1?' …':'')):'–']],
      note:lamp(0)+' Go · '+lamp(1)+' mit Einschränkungen (z. B. Freigabezone, knapper Nebel, Wind am Start). Nebel = schlechtester Wert von 1 h vor bis 1 h nach der Landung am nächstgelegenen Abfragepunkt.'});
    }
  }
  if(r){
    const p=r.path;$('#a-maptitle').innerHTML='<span class="seltag">Ausgewählt</span>'+esc('Fahrweg · Start '+r.site.n+' '+fDH(r.t0)+(r.ok?'':' (keine zulässige Landung – bester Versuch)'));
    if(window.BWF&&window.BWF.routeDetail)setTimeout(()=>window.BWF.routeDetail(Object.assign(window.BWF.asRoute(r,'Alpenüberquerung ab '+r.site.n+' · '+fDH(r.t0)+(r.ok?' · '+Math.round(r.dflown||0)+' km':' (bester Versuch)'),'hot',r.site),{F:A.grid&&(A.grid[A.gk]),noAlt:true,idx:A.idx}),'#a-detail'),0);
    const hr=p.filter((n,i)=>i>0&&!n.desc&&Math.round((n.t-r.t0)/600000)%6===0);
    if(W.mapA)W.mapA.setOverlay({lines:[{pts:p,colorFn:n=>altColor(n.alt),width:4,color:'#222',ticks:hr.map(n=>({lat:n.lat,lon:n.lon,label:fHM(n.t)+' · '+Math.round(n.alt/100)*100+' m'}))}],
      marks:[{lat:r.site.lat,lon:r.site.lon,label:'Start '+r.site.n.split(' (')[0]+' '+fHM(r.t0),color:'#18864b'},{lat:r.end.lat,lon:r.end.lon,label:(r.ok?'Landung ':'Ende ')+fHM(r.end.t),color:r.ok?'#18864b':'#cf2e22',kind:'land'}]},window.boundsOf(p.concat([r.site]),0.4,0.15),'r'+r.site.id+r.t0);
    f='<div class="legend"><span><i class="sw" style="background:'+altColor(600)+'"></i>tief</span><span><i class="sw" style="background:'+altColor(3000)+'"></i>3000 m</span><span><i class="sw" style="background:'+altColor(6000)+'"></i>6000 m</span><span><i class="sw" style="background:#d73027"></i>Malpensa / Linate / Bergamo</span><span><i class="sw" style="background:#2a5bd7"></i>übrige Kontrollzonen (CTR)</span><span>○ = Stundenmarken</span></div>'+
      (r.notes.length?'<div class="box l'+r.lv+'">'+esc(r.notes.join(' · '))+'</div>':'<div class="box l0">Keine Beanstandung im Modell.</div>')+
      (r.warns.length?'<div class="box l1"><b>Berührte Freigabe-/Warnzonen:</b> '+r.warns.map(esc).join('; ')+'</div>':'')+
      '<div class="note">Gewählte Höhe: so tief wie über die Berge sinnvoll, nicht das Höhenlimit. Höchstes Gelände am Weg (Hülle) '+Math.round(r.topMax)+' m, Gipfelwind dort bis '+Math.round(r.twMax)+' km/h → verlangte Überhöhung bis '+Math.round(r.rqMax)+' m, nötige Höhe über den Bergen mindestens '+Math.round(r.needMax)+' m; gefahrene Maximalhöhe '+Math.round(r.maxAlt)+' m (Limit '+P.ceil+' m). Höher als nötig fährt die Route nur, wenn der Wind oben deutlich schneller ans Ziel führt oder ein gesperrter Luftraum überstiegen wird.</div><h3>Höhenprofil</h3>'+altChart(r)+
      '<div class="row" style="margin-top:8px"><button id="a-gpx">GPX speichern</button><span class="note" id="a-gpxm"></span></div><div id="a-gpxbox"></div>'+
      '<details data-open="wp"'+(ST.open.wp?' open':'')+' style="margin-top:8px"><summary>Wegpunkte (alle 30 min)</summary><div class="tw"><table><tr><th>Zeit</th><th>Position</th><th>Höhe</th><th>Gelände</th><th>Kurs</th><th>Fahrt</th><th>Phase</th></tr>'+
      p.filter((n,i)=>i%3===0||i===p.length-1).map(n=>'<tr><td>'+fHM(n.t)+'</td><td>'+n.lat.toFixed(3)+'°N '+n.lon.toFixed(3)+'°E</td><td>'+Math.round(n.alt)+' m</td><td>'+Math.round(B.elev(n.lat,n.lon,false)||0)+' m</td><td>'+Math.round(B.heading(n.u,n.v))+'° '+B.rose(B.heading(n.u,n.v))+'</td><td>'+Math.round(Math.hypot(n.u,n.v)*3.6)+' km/h</td><td>'+(n.desc?'Abstieg':'Fahrt')+(n.it?' · Italien':'')+'</td></tr>').join('')+'</table></div></details>';
  }else $('#a-maptitle').textContent='Karte';
  if(A.land&&A.land.length){
    const refs=A.land.slice(-REFS.length),t1=Math.ceil(Date.now()/3600000/3)*3*3600000,cols=[];for(let t=t1;t<refs[0].P.t[refs[0].P.t.length-1]&&cols.length<18;t+=3*3600000)cols.push(t);
    rest+='<details class="card" data-open="fog"'+(ST.open.fog?' open':'')+'><summary>Nebel &amp; Hochnebel in der Po-Ebene (Übersicht)</summary><div class="tw"><table class="air"><tr><th></th>'+cols.map(t=>'<th>'+W.fT(t,{weekday:'short'})+' '+W.fT(t,{hour:'2-digit'})+'</th>').join('')+'</tr>'+
      refs.map((x,i)=>'<tr><th>'+REFS[i][2]+'</th>'+cols.map(t=>{const fg=B.fogAt(x.P,clamp(Math.round((t-x.P.t[0])/3600000),0,x.P.t.length-1),P.fogBase);return'<td title="'+esc(fg.txt)+'" style="background:'+['rgba(24,134,75,.2)','rgba(185,122,0,.28)','rgba(207,46,34,.28)'][fg.lv]+'">'+esc(fg.short)+'</td>'}).join('')+'</tr>').join('')+
      '</table></div><div class="note">Basis über Grund aus dem Feuchteprofil des Modells geschätzt (±100 m). Grün = frei oder Basis ≥ '+(P.fogBase+100)+' m, gelb = knapp/Dunst, rot = Bodennebel oder Basis unter '+P.fogBase+' m.</div></details>';
  }
  const F=A.grid[A.gk],HP=ST.prof.hasle;
  if(F&&F.tv0!==Infinity){
    const t1=Math.ceil(Math.max(Date.now(),F.tv0)/3600000/3)*3*3600000,cols=[];for(let t=t1;t<=F.tv1&&cols.length<18;t+=3*3600000)cols.push({l:W.fT(t,{weekday:'short'})+' '+W.fT(t,{hour:'2-digit'}),t,sel:r&&Math.abs(t-r.t0)<5400000});
    const ok=HP&&HP.t,ix=t=>clamp(Math.round((t-HP.t[0])/3600000),0,HP.t.length-1),g=k=>t=>ok&&HP.h[k]&&t<=HP.t[HP.t.length-1]?HP.h[k][ix(t)]:null;
    rest+='<details class="card" data-open="airA"'+(ST.open.airA?' open':'')+'><summary>Wind &amp; Wolken über Hasle bis 6000 m</summary>'+W.airTable({cols,rows:[6000,5500,5000,4500,4000,3500,3000,2500,2000,1500,1000].map(z=>({l:z+' m',z})).concat([{l:'Boden 569 m',z:580}]),
      wind:(z,t)=>B.windF(F,HASLE.lat,HASLE.lon,z,t),cloud:ok?(z,t)=>t<=HP.t[HP.t.length-1]?B.cloudS(HP,t,z):0:null,frz:g('freezing_level_height'),
      top:[{l:'Nullgradgrenze',fn:g('freezing_level_height'),fmt:v=>Math.round(v/10)*10+' m'},{l:'Wolken hoch',fn:g('cloud_cover_high')},{l:'Wolken mittel',fn:g('cloud_cover_mid')},{l:'Wolken tief',fn:g('cloud_cover_low')}]})+'</details>';
  }
  const air=ST.air,cnt={};if(air)air.zones.forEach(z=>cnt[z.k]=(cnt[z.k]||0)+1);
  rest+='<details class="card" data-open="cat"'+(ST.open.cat?' open':'')+'><summary>Lufträume in der Berechnung</summary>'+(air?'<div class="note">Quelle: openAIP.net, '+esc(air.src||'Snapshot')+' vom '+esc(air.stand)+', '+air.zones.length+' Zonen Schweiz + Italien, Lizenz CC BY-NC. Die Karte zeigt davon nur die Kontrollzonen; gerechnet wird mit allen unten aktiven Kategorien.</div><div class="tw"><table><tr><th>Kategorie</th><th>Zonen</th><th>Wirkung</th></tr>'+
    B.CATS.map(c=>'<tr><td>'+esc(c[1])+'</td><td>'+(cnt[c[0]]||0)+'</td><td><select data-cat="'+c[0]+'"><option value="hard"'+(P.cat[c[0]]==='hard'?' selected':'')+'>hart – nie hinein</option><option value="warn"'+(P.cat[c[0]]==='warn'?' selected':'')+'>Warnung (wird gemieden, wenn möglich)</option><option value="off"'+(P.cat[c[0]]==='off'?' selected':'')+'>ignorieren</option></select></td></tr>').join('')+'</table></div>':'<div class="box l2">Luftraumdatei nicht geladen.</div>')+
    '<div class="row" style="margin-top:8px"><button id="a-live">Luftraum live von openAIP aktualisieren (2 grosse Abrufe)</button><span class="note" id="a-livem"></span></div>'+
    '<h3>Eigene OpenAir-Datei ergänzen</h3><div class="row"><input type="file" id="a-file" accept=".txt,.air,.openair"><button id="a-imp">Importieren</button><span class="note" id="a-impm"></span></div><textarea id="a-ta" placeholder="OpenAir-Text (Version 2 mit AY-Zeilen) hier einfügen …"></textarea>'+
    '<div class="note">Verbotszonen und die CTR/ATZ von Malpensa, Linate und Bergamo sind harte Sperren. Die Klasse-A-CTA Mailand liegt über der ganzen Ebene und wird standardmässig ignoriert (oben umstellbar). Grenzen in m MSL (FL mit Standarddruck umgerechnet, nicht QNH). Aktivierungszeiten und NOTAM fehlen.</div></details>';
  hd.innerHTML=h;ft.innerHTML=f;rs.innerHTML=rest;document.querySelectorAll('#t-alpen [data-i]').forEach(el=>el.classList.toggle('sel',+el.dataset.i===A.sel));
}
async function saveGPX(){
  const r=A.res&&A.res.find(x=>x.i===A.sel),m=$('#a-gpxm');if(!r)return;
  const g=B.gpx('Alpenüberquerung '+fDH(r.t0),r.path);
  try{if(!window.claude){const u=URL.createObjectURL(new Blob([g],{type:'application/gpx+xml'})),l=document.createElement('a');l.href=u;l.download='alpenueberquerung.gpx';document.body.appendChild(l);l.click();l.remove();m.textContent='Gespeichert.';return}
    if(!W.DL)W.DL=window.claude&&await window.claude.use('downloads');if(!W.DL)throw 0;await W.DL.save({filename:'alpenueberquerung-'+new Date(r.t0).toISOString().slice(0,13).replace(/[-T]/g,'')+'.gpx',data:new Blob([g],{type:'application/gpx+xml'})});m.textContent='Gespeichert.'}
  catch(e){m.textContent='Speichern in dieser Ansicht nicht möglich – GPX-Text unten zum Kopieren.';$('#a-gpxbox').innerHTML='<textarea readonly>'+esc(g)+'</textarea>'}
}
function longest(v,d){if(typeof v==='string')return v;if((d||0)>5||v==null||typeof v!=='object')return'';let b='';for(const k of Object.keys(v)){const s=longest(v[k],(d||0)+1);if(s.length>b.length)b=s}return b}
async function liveAir(){
  const m=$('#a-livem');m.textContent='Lade openAIP-Exporte (CH + IT, ~1,8 MB) …';
  try{if(!W.MCP)throw{message:'kein Connector'};let all=[];
    for(const c of['ch','it']){ST.calls++;W.stat();const res=await W.MCP.callTool('Firecrawl','firecrawl_scrape',{url:'https://s3.openaip.net/openaip-system-exports/'+c+'_asp_v2.txt',formats:['rawHtml'],onlyMainContent:false,maxAge:3600000,objective:'openAIP Luftraumdaten (OpenAir) für Ballon-Routenplanung abrufen'});
      const t=longest(res&&res.payload!==undefined?res.payload:res);if(!/^AC\s/m.test(t))throw{message:'unerwartetes Dateiformat'};all=all.concat(window.OA.compact(window.OA.parse(t),[43.9,48.3,5.4,11.6],6300))}
    ST.air={zones:all,stand:new Date().toISOString().slice(0,10),src:'Live-Abruf'};MD.setAir(all);A.res=null;render();
  }catch(e){m.textContent='Aktualisierung fehlgeschlagen ('+((e&&(e.message||e.code))||'Fehler')+') – eingebauter Stand bleibt.'}
}
function bindAlps(){
  const el=$('#t-alpen');
  el.addEventListener('change',e=>{const t=e.target;
    if(t.dataset.p){const k=t.dataset.p;if(t.dataset.str)P[k]=t.value;else{const v=parseFloat(t.value);if(v===v)P[k]=v}
      P.maxH=clamp(P.maxH,2,12);P.wk=clamp(P.wk,0,50);P.ceil=clamp(P.ceil,2500,7000);P.desc=clamp(P.desc,1,5);P.sunBuf=clamp(P.sunBuf,0,180);W.saveSet();if(k==='fogBase'&&A.res){A.res.forEach(judge);A.sel=ranked()[0].i}render()}
    else if(t.dataset.site){const id=t.dataset.site;P.sites=allS().map(s=>s.id).filter(x=>x===id?t.checked:P.sites.includes(x));W.saveSet()}
    else if(t.dataset.cat){P.cat[t.dataset.cat]=t.value;W.saveSet()}
    else if(t.id==='a-file'&&t.files[0])t.files[0].text().then(x=>{$('#a-ta').value=x})});
  el.addEventListener('click',e=>{const t=e.target;
    if(t.id==='a-run')run();else if(t.id==='a-gpx')saveGPX();else if(t.id==='a-live')liveAir();
    else if(t.id==='a-imp'){try{const z=window.OA.compact(window.OA.parse($('#a-ta').value),[43.9,48.3,5.4,11.6],6300);if(ST.air){ST.air.zones=ST.air.zones.concat(z);MD.setAir(ST.air.zones)}$('#a-impm').textContent=z.length+' Zonen im Kartengebiet ergänzt.'}catch(x){$('#a-impm').textContent='Import fehlgeschlagen.'}}
    else{const r=t.closest('[data-i]');if(r){A.sel=+r.dataset.i;render();$('#a-mapcard').scrollIntoView({behavior:'smooth',block:'start'})}}});
}
/* Zonenindex für das Höhenprofil aktuell halten */
const _sim=B.buildIndex;B.buildIndex=function(z){return A.idx=_sim(z)};

function renderInfo(){
  const air=ST.air;
  ($('#info-main')||$('#t-annahmen')).innerHTML='<div class="card"><h2>Nicht zur alleinigen Flugplanung</h2><p>Dieses Werkzeug rechnet mit frei verfügbaren Modelldaten und vereinfachten Annahmen. Es ersetzt weder Flugwetterberatung noch AIP, NOTAM, DABS oder die eigene Beurteilung vor Ort.</p>'+
  '<h3>Höhenwahl über den Alpen</h3><ul><li>Starker Gipfelwind macht die Fahrt nicht gelb – er fliesst als Überhöhung direkt in die Route ein (Gipfelwind × Faktor, siehe unten). Wie schnell der Ballon oben fährt (auch 150 km/h und mehr), spielt keine Rolle.</li><li>Windscherung: Höhenwechsel nur, wenn sich der Wind auf keinem 300-m-Abschnitt zwischen alter und neuer Höhe um mehr als den eingestellten Wert ändert (Einstellungen, Standard 25 km/h) – kein Sprung von 20 auf 150 km/h auf einmal.</li><li>Das Höhenlimit ist eine Obergrenze, kein Ziel. Die Route sucht die tiefste sinnvolle Höhe über die Berge.</li><li>Überhöhung über dem Gelände = Gipfelwind (km/h) × einstellbarer Faktor (Standard 15 m je km/h), mindestens die Mindest-Überhöhung, höchstens 1500 m. Beispiel: 40 km/h → 600 m, 60 km/h → 900 m. Das ist eine Faustformel gegen Turbulenz und Lee, keine Messung; Rotoren und Leewellen bildet kein Modell ab.</li><li>Gerechnet wird gegen eine Geländehülle (höchster Punkt im Umkreis von rund 4 km plus Zuschlag), weil das Modellgelände Gipfel zu tief zeigt.</li><li>Ab 45 km/h Gipfelwind wird das Fenster gelb.</li></ul>'+
  '<h3>Bergstartplätze (Region)</h3><ul><li>Für Schangnau, Entlebuch, Thun, Interlaken, Adelboden und Gstaad prüft die Ampel zusätzlich die <b>Fahrtrichtung</b> in den ersten zwei Stunden (Mittel aus Wind 120 m über Grund und 850 hPa ≈ 1500 m) gegen einen sicheren Sektor – z. B. Schangnau NNW entlang der Emme. Knapp daneben = gelb, mehr als 25° daneben = rot.</li><li><b>Gelände:</b> Höhen je 15°-Richtung in 1,5–14 km (DEM 90 m). Daraus das nötige Steigen, um mit 300 m Überhöhung über das Hindernis zu kommen; über 1,5 m/s gelb, über 3 m/s rot.</li><li><b>Höhenwind/Föhn:</b> Wind auf 700 hPa (≈ 3000 m) über 30 km/h gelb, über 45 km/h rot; aus Süd als Föhn gekennzeichnet.</li><li>Nicht erfasst: Talwind- und Hangwindsysteme, Kaltluftabfluss, Lee-Rotoren im Detail. Die Sektoren ausser Schangnau sind Vorschläge – unter „Grenzwerte &amp; Einstellungen“ anpassen.</li></ul><h3>Wettermodelle</h3><ul><li><b>Vorschau 7 Tage:</b> Tage 1–2 mit dem feinen ICON-D2, bis etwa Tag 5 ICON-EU, danach nur noch ECMWF/GFS (grob). Ab Tag 4–5 ist die Prognose ein Trend: gut für die Frage „lohnt es sich, den Tag freizuhalten“, nicht für Richtung und Nebel im Detail. Der Modellvergleich hat dann weniger Modelle.</li><li>Daten: Open-Meteo. Bodenwerte und Höhenprofil mit dem jeweils besten Modell je Ort; Trajektorienvergleich mit ICON-D2 (~2 km, 48 h), ICON-EU (~7 km), ECMWF IFS (~25 km, wenige Druckflächen) und GFS (~13–25 km).</li><li>Die Windfelder für die Trajektorien werden nur an 3×3 Punkten (Abstand ~33 km) abgefragt und dazwischen interpoliert; die Feinstruktur von ICON-D2 geht dabei grösstenteils verloren.</li><li><b>Föhn, Talwinde, Bergwind, Kaltluftseen, Wellen und Rotoren sind nicht aufgelöst.</b> Gerade in Bodennähe und in den Alpen kann der wirkliche Wind deutlich abweichen.</li><li>meteoblue rechnet mit einem eigenen Modell (NEMS). Unterschiede zu den hier gezeigten Modellen sind erwartbar; der Modellvergleich zeigt, wie sicher die Richtung ist.</li><li>Trajektorien gelten für konstante Höhe über Meer; Auf- und Abstieg sowie die Bodenwind-Schicht beim Start sind nicht berücksichtigt.</li></ul>'+
  '<h3>Nebel</h3><ul><li>Nebel und Hochnebel sind die schwächste Stelle der Modelle. Die Basis wird aus Feuchteprofil und Taupunktabstand geschätzt (±100 m oder schlechter). Vor dem Start Webcams, Satellitenbild und Meldungen (METAR Malpensa, Turin, Novara) prüfen.</li></ul>'+
  '<h3>Alpenüberquerung</h3><ul><li>Windfeld '+GRID.lats.length+'×'+(GRID.lons.length+(eastOn()?GRID_E.length:0))+' Punkte (Abstand ~'+Math.round((GRID.lats[1]-GRID.lats[0])*111)+' km), Schritt 10 min, Höhenwechsel ±1,5 m/s, perfekte Höhensteuerung – das Ergebnis ist optimistisch.</li><li>Gelände: Modellgelände ICON-D2 (~2 km). Gipfel und Grate sind darin mehrere hundert Meter zu tief. Der Geländeabstand wird gegen das Maximum im Umkreis von ~4 km gerechnet, ist aber <b>kein</b> Nachweis der Hindernisfreiheit.</li><li>„Flaches Gelände“: Modellhöhe unter dem Grenzwert und Umgebung (±5 km) nicht mehr als 100 m höher, in Italien, kein See. Landefelder, Leitungen, Reisfelder, Bebauung werden nicht geprüft.</li><li>Sonnenzeiten sind berechnet (±3 min, ohne Horizont). Sauerstoff, Kälte, Brennstoff und Leistung sind nicht modelliert; 6000 m liegt über FL195.</li><li>Die Klasse-A-CTA Mailand (ca. 2900–5940 m) liegt laut openAIP über der ganzen Ebene östlich von etwa 8,3°E. Solange Klasse A als harte Sperre gilt, findet die Suche Abstiege aus grosser Höhe deshalb fast nur westlich davon (Canavese, Raum Turin–Asti). Die Wirkung ist im Tab unter „Lufträume in der Berechnung“ umstellbar.</li><li>Die Landesgrenze wird für die Rechnung grob angenähert (Alpenhauptkamm, Tessin ausgenommen).</li></ul>'+
  '<h3>Luftraum</h3><ul><li>Quelle: openAIP-Exporte Schweiz + Italien, Stand '+esc(air?air.stand:'2026-11-30')+', Lizenz CC BY-NC. <b>Kein amtliches AIP.</b> Wird jeden Morgen um 03:00 Uhr neu von openAIP geladen. NOTAM, Aktivierungszeiten (HX) und temporäre Zonen enthält openAIP nicht – vor jeder Fahrt das offizielle Briefing (skybriefing, NOTAM) prüfen.</li><li>Auf der Karte erscheinen nur Kontrollzonen (CTR, fast alle Klasse D) sowie rot die Zonen von Malpensa, Linate und Bergamo. Die Berechnung berücksichtigt zusätzlich Klasse A, Verbots-, Beschränkungs- und TMA-Zonen gemäss Einstellung.</li></ul>'+
  '<h3>Karte</h3><ul><li><b>Echte Kartenkacheln (swisstopo, OpenTopoMap usw.) lassen sich in dieser Seite nicht anzeigen</b> – die Sicherheitsrichtlinie der Seite blockiert fremde Bilder. Die Karte wird deshalb selbst aus Vektordaten gezeichnet.</li><li>Eingebaut: Relief aus Modellgelände (Alpenraum ~2 km, Rand ~7 km), Seen, Flüsse, Grenzen, Gletscher, Siedlungsflächen (Natural Earth); für die Schweiz Autobahnen, Hauptstrassen, Hauptbahnlinien, Flüsse, Hochspannungsleitungen und Orte aus OpenStreetMap (Stand 30.11.2026).</li><li>Beim Hineinzoomen in der Schweiz werden Nebenstrassen, Wald, Siedlungen, Bäche, Wege, Gebäude und Leitungen live aus OpenStreetMap nachgeladen (je Kachel 1 Connector-Abruf, im Browser gespeichert), dazu feineres Relief (90-m-Höhenmodell, 100 Punkte je Abruf).</li><li>Italien: im Überblick nur Natural Earth und von Hand ergänzte Orte – keine Strassen und Bahnen. OSM-Details dort nur auf Knopfdruck in sehr kleinen Ausschnitten (ca. 1 km), weil die Datenquelle sonst zu gross wird.</li><li>Einige Orte, Gipfel und Flussläufe (Emme, Ilfis u. a.) sind von Hand ergänzt und nur ungefähr platziert. OSM-Daten können Lücken haben – insbesondere sind <b>nicht alle Leitungen und Seilbahnen</b> erfasst.</li><li>© OpenStreetMap-Mitwirkende (ODbL) · Natural Earth (gemeinfrei) · Höhendaten: Open-Meteo / DWD ICON, Copernicus DEM.</li></ul>'+
  '<h3>Optimierung der Leistungsfahrten (Weitfahrt, Nachtfahrt, Länder, Alpen, Eco, Gas)</h3><ul><li><b>Vorausschau:</b> Vor der eigentlichen Suche rechnet das Tool auf einem groben Raster rückwärts in der Zeit, welche Endentfernung von jedem Ort zu jeder Zeit mit der besten späteren Höhenwahl noch erreichbar ist (Heissluft 0,2°/30 min, Gas 0,5°/1 h, Alpen 0,1°/30 min). Die Suche bewertet ihre Fahrten danach – nicht nach der bisher gemachten Strecke. Tief warten und später in einen starken Wind wechseln wird so nicht mehr zu früh verworfen.</li><li><b>Mehrere Taktiken:</b> Ein gutes Drittel der Plätze geht an die besten nach Vorausschau, eines an die bisher weitesten, der Rest an verschiedene Höhenbänder und Richtungen.</li><li><b>Steuerplan</b> in jedem Fahrtdetail: Abschnitte gleicher Höhe mit Zeit, Höhe (m und FL), Wind und Strecke, dazu für jeden Wechsel, was er 1 h früher oder später an Endentfernung bringen oder kosten würde.</li><li>Die Vorausschau ist optimistisch (ohne Ballast/Gas, Wolken und Lufträume); diese Grenzen prüft danach die genaue Suche. Eco Flight nutzt sie zur Hälfte, weil dort jedes Kilogramm Gas zählt.</li><li><b>Höhe kostet:</b> Heissluft-Weitfahrt und Länder rechnen den Gasverbrauch je Schritt aus Lufttemperatur und Höhe (Eco-Physik, an eurer Referenzfahrt geeicht) plus 1 l je 100 m Steigen, wenn „Fahrzeit aus dem Gasvorrat begrenzen“ an ist. Gasballon: jedes Steigen kostet Ballast (Gasgesetz), dazu Dauerverbrauch und beim Sonnenuntergang der eingestellte Anteil der Masse (Standard 2 %).</li><li><b>Robustheit:</b> Im Fahrtdetail fährt „Steuerplan mit anderen Modellen prüfen“ dieselben Höhen in ICON, ECMWF und GFS ab.</li><li><b>Gasballon-Regeln:</b> Belarus, Russland (mit Kaliningrad) und Ukraine werden nicht befahren (grobe Umrisse ± 20 km, abwählbar in den Einstellungen); Distanz auf dem WGS84-Ellipsoid wie in der FAI-Wertung.</li></ul>'+
  '<h3>Sicherheit entlang der Fahrt</h3><ul><li><b>Föhn</b> (Alpenüberquerung): Luftdruck Lugano − Zürich ab ±4 hPa gelb, ab ±8 hPa rot.</li><li><b>Leewellen/Rotoren:</b> über Gelände ab 1500 m, Wind auf Kammhöhe ab 40 km/h (davon 30 km/h quer zum Alpenkamm) und stabile Schichtung darüber (Temperaturabnahme unter 5 K/km).</li><li><b>Vereisung:</b> Fahrhöhe in Wolken bei 0 bis −20 °C.</li><li><b>Sauerstoff</b> nach EASA (vereinfacht): über 13 000 ft immer, über 10 000 ft ab 30 min.</li><li><b>DABS:</b> Eine Aktion auf GitHub lädt das Daily Airspace Bulletin Switzerland viermal täglich (aus dem DABS-Archiv des SHV) und das Tool prüft die Gebiete mit Radius unter 100 km entlang jeder Fahrt. Nur der Textteil; ersetzt nicht das offizielle Briefing auf skybriefing.com.</li></ul>'+
  '<h3>Nachrechnen</h3><ul><li>Echte Fahrten (Gordon Bennett 2026 ab Gladbeck, 23 Teams, oder eigene GPX) werden mit der damals verfügbaren Prognose (Open-Meteo Historical Forecast) verglichen: Drift je Höhe, Nachfahren mit den Höhen des Piloten, Optimum der Rechnung.</li><li>GPS-Störungen (Jamming/Spoofing) werden gefiltert: Sprünge schneller als 100 km/h, unmögliche Höhenwechsel, Punkte vor dem Start und nach der Landung.</li><li>Eine Korrektur (Windstärke, Drehung) kann für alle Rechnungen übernommen werden – nur sinnvoll, wenn mehrere Nachrechnungen in dieselbe Richtung zeigen.</li></ul>'+
  '<h3>Am Fahrtag</h3><ul><li>Briefing drucken/als PDF, Link für die Crew (Fahrweg in der Adresse, Route zum Landeraum), Neuplanung in der Luft ab aktueller Position mit dem neusten Modelllauf (Gas und Heissluft), offline nutzbar auf der eigenen Seite (zuletzt geladene Daten bleiben im Browser).</li></ul>'+
  '<h3>Datenabruf und Kosten</h3><ul><li><b>Eigene Seite (ballon-wetter.pages.dev):</b> Alle Wetterdaten laufen über den eigenen Zwischenserver mit dem Open-Meteo-Abo (und meteoblue) und liegen im gemeinsamen Speicher für alle Nutzer.</li><li>Beim <b>ersten Öffnen des Tages</b> lädt das Tool einmal automatisch alle Wetterdaten (Region, Alpenüberquerung, Weitfahrt inkl. Schweiz/Frankreich/Deutschland, Eco Flight, Gasballon). Die Trajektorien rechnet es erst, wenn du „berechnen“ drückst – ohne neue Abrufe.</li><li><b>Neu abrufen</b> (frische Modellläufe nach 45 min) darf nur david@strasmann.eu. Alle anderen bekommen die gespeicherten Daten (bis 26 h alt); fehlt etwas, wird es einmal abgerufen und gespeichert – ein weiterer Nutzer kostet so keine zusätzlichen Abrufe.</li><li>Windfelder fein: Region 13 × 13 Punkte (~8 km), Alpen ~17 × 15 km, Weitfahrt 0,5° × 0,75°, Schweiz 0,25° × 0,375°. Grosse Felder werden in Paketen zu 60 Punkten geladen.</li><li><b>Im Claude-Artefakt:</b> Abrufe über die Connectors (Firecrawl / Parallel Search, ca. 1 Credit je Abruf) mit gröberen Windfeldern; der Zähler steht oben in der Kopfzeile.</li></ul></div>';
}

/* ---------- Start ---------- */
function showTab(id){
  if(!['region','alpen','weit','eco','gas','nach','lift','setup','annahmen'].includes(id))id='region';
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===id));
  ['region','alpen','weit','eco','gas','nach','lift','setup','annahmen'].forEach(t=>{const e=$('#t-'+t);if(e)e.hidden=t!==id});if((id==='setup'||id==='lift')&&window.BWS)window.BWS.render();
  if(id==='region'&&W.mapR)W.mapR.resize();if(id==='alpen'&&W.mapA)W.mapA.resize();if(id==='weit'&&W.mapW)W.mapW.resize();if(id==='nach'&&W.mapN){W.mapN.resize();window.BWN&&window.BWN.render()}if(id==='eco'&&W.mapE){W.mapE.resize();window.BWE&&window.BWE.render()}if(id==='gas'&&W.mapG){W.mapG.resize();window.BWF&&window.BWF.loadAirEU&&window.BWF.loadAirEU()}
}
async function getJSON(f){const r=await fetch(f);if(!r.ok)throw new Error(f+' '+r.status);return r.json()}
W.sortRender.alp=()=>render();
/* Föhnindex: Luftdruckunterschied Lugano − Zürich (auf Meereshöhe reduziert). Ab ±4 hPa Föhn, ab ±8 hPa starker Föhn.
   Positiv = Südföhn (Druck im Süden höher), negativ = Nordföhn. */
async function foehnIdx(){const S=B.parseOM(await W.om('https://api.open-meteo.com/v1/forecast?'+B.qs({latitude:'46.00,47.46',longitude:'8.96,8.55',hourly:'pressure_msl',models:P.model&&P.model!=='best_match'?P.model:undefined,forecast_days:Math.min(8,(+P.days||3)+1),timezone:'GMT'})));
  if(S.length<2||!S[0].h.pressure_msl||!S[1].h.pressure_msl)return null;return{t:S[0].t,d:S[0].h.pressure_msl.map((p,i)=>p!=null&&S[1].h.pressure_msl[i]!=null?p-S[1].h.pressure_msl[i]:null)}}
function foehnAt(t0,t1){const F=A.foehn;if(!F)return null;let best=null;for(let i=0;i<F.t.length;i++){if(F.t[i]<t0-36e5||F.t[i]>t1+36e5||F.d[i]==null)continue;if(best==null||Math.abs(F.d[i])>Math.abs(best))best=F.d[i]}return best}
async function boot(){
  document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{try{location.hash=b.dataset.tab}catch(e){}showTab(b.dataset.tab)});
  window.addEventListener('hashchange',()=>showTab(location.hash.slice(1)));
  W.mapR=new window.VMap($('#r-map'));W.mapR.onMark=q=>{W.ST.mark=q;W.renderRegion()};W.mapA=new window.VMap($('#a-map'));W.pkRegister('alp',{map:()=>W.mapA,cur:()=>P.cust||null,set:(n,lat,lon)=>{P.cust={n,lat,lon};if(!P.sites.includes('cust'))P.sites.push('cust');A.res=null;A.sel=null},del:()=>{P.cust=null;P.sites=P.sites.filter(x=>x!=='cust');A.res=null;A.sel=null},render:()=>{render();const c=allS().find(s=>s.id==='cust');if(c&&W.mapA)W.mapA.setOverlay({lines:[],marks:[{lat:c.lat,lon:c.lon,label:'Start '+c.n,color:'#18864b'}]})}});
  W.mapR.fit({minLat:46.85,maxLat:47.2,minLon:7.35,maxLon:7.95});W.mapA.fit({minLat:44.8,maxLat:47.3,minLon:6.8,maxLon:9.9});
  window.BWF&&window.BWF.boot();
  W.bindRegion();bindAlps();renderInfo();render();W.renderRegion();showTab(location.hash.slice(1));
  /* gespeicherte feine Reliefkacheln und abgelaufene Wetterdaten */
  for(const k of W.LS.keys('bw2d|')){const a=k.slice(5).split('/'),v=W.LS.get(k);if(v&&a.length===3){B.DEM.fine.set(B.fineKey(+a[0],+a[1],+a[2]),v.split(',').map(Number))}}
  for(const k of W.LS.keys('bw2c|')){const v=W.LS.get(k)||'',t=+v.slice(0,v.indexOf('|'));if(!(Date.now()-t<40*60000)&&!/elevation/.test(k))W.LS.del(k)}
  getJSON('dem.json').then(j=>{B.DEM.grids=j.grids.concat(B.DEM.grids.filter(g=>g.coarse));B.DEM.ver++;MD.redraw(true)}).catch(()=>W.stat('Reliefdaten nicht geladen'));
  /* Gelände ganz Europa (fest eingebaut, 0,1° × 0,15°, Maximum-gefiltert) – nach den feinen Rastern, damit diese Vorrang haben */
  getJSON('dem_eu.json').then(j=>{if(!j||!j.b64)return;const s=atob(j.b64),z=new Int16Array(s.length);for(let i=0;i<s.length;i++)z[i]=s.charCodeAt(i)*(j.unit||20);
    if(z.length!==j.ny*j.nx)return;B.DEM.grids=B.DEM.grids.filter(g=>g.id!=='eu2').concat([{id:'eu2',coarse:1,mx:1,src:j.src,lat0:j.lat0,lon0:j.lon0,dlat:j.dlat,dlon:j.dlon,ny:j.ny,nx:j.nx,z}]);B.DEM.ver++}).catch(()=>{});
  getJSON('basemap.json').then(j=>{ST.base=j;MD.setBase(j)}).then(()=>getJSON('basemap_eu.json')).then(j=>MD.setBaseEU&&MD.setBaseEU(j)).catch(()=>{});
  getJSON('osm_ch.json').then(j=>MD.setOSM(j)).catch(()=>{});
  getJSON('airspace.json').then(j=>{ST.air={zones:j.zones,stand:j.stand,src:'eingebauter Stand'};MD.setAir(j.zones);renderInfo();render()}).catch(()=>{ST.air=null;render()});
  $('#reload').onclick=()=>{W.newAct('reload');W.mem.clear();W.LS.keys('bw2c|').forEach(k=>{if(!/elevation/.test(k))W.LS.del(k)});ST.fields={};ST.prof={};ST.strasi={};ST.surf=null;A.grid={};A.res=null;A.land=null;if(window.BWF){const G=window.BWF.FG;G.weit={};G.gas={};G.night={};window.BWF.renderWeit();window.BWF.renderGas()}render();W.loadRegion()};
  try{W.MCP=window.claude&&window.claude.use?await window.claude.use('mcp'):null}catch(e){W.MCP=null}
  W.loadRegion();autoAll();
  try{W.DL=window.claude&&window.claude.use?await window.claude.use('downloads'):null}catch(e){}
}
/* Beim ersten Öffnen des Tages (eigene Seite mit Zwischenserver) lädt das Tool einmal automatisch alle Wetterdaten: Windfelder für
   Alpenüberquerung, Weitfahrt (Hasle, Schweiz, Frankreich, Deutschland), Eco Flight und Gasballon – gerechnet wird erst auf Knopfdruck.
   Die Daten liegen im gemeinsamen Speicher; nur der Admin holt nach Ablauf frische Daten. */
async function prefetchA(){const E=eastOn(),lons=E?GRID.lons.concat(GRID_E):GRID.lons,fd=Math.min(8,(+P.days||3)+1),gk=P.model+(E?'|E':'')+'|'+fd;
  if(!A.grid[gk])A.grid[gk]=await W.fetchField(GRID.lats,lons,P.model,B.PL_ALP,!FINEA,fd);A.gk=gk}
async function autoAll(){try{
  const P0=await W.proxyOK();if(!P0)return;const day=new Date().toISOString().slice(0,10),k='bwAuto|'+(P0.user||'-');
  const rl=$('#reload');if(rl&&P0.admin===false){rl.hidden=true}
  if(W.LS.get(k)===day)return;W.LS.set(k,day);W.newAct('auto-'+day);
  await new Promise(r=>setTimeout(r,2500));
  const steps=[['Alpenüberquerung',prefetchA],['Weitfahrt und Länder',()=>window.BWF&&window.BWF.prefetch()],['Eco Flight',()=>window.BWE&&window.BWE.prefetch()]];
  for(const s of steps){try{W.stat('Erster Aufruf heute – lade Wetter: '+s[0]+' …');await s[1]()}catch(e){}}
  W.stat('Wetterdaten für alle Reiter geladen – rechnen jetzt ohne weitere Abrufe.');
}catch(e){}}
window.BWA={foehnAt,A,run,render,judge,ranked,altChart,boot,autoAll};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
