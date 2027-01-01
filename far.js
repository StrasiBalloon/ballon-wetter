/* Ballon-Wetter v2 – Reiter „Weitfahrt & Nacht“ (Heissluft ab Hasle) und „Gasballon“ (Gladbeck, Burgkirchen, Augsburg). */
(function(){
'use strict';
const B=window.B,FAR=window.FAR,W=window.BW,MD=window.MapData,clamp=B.clamp,$=s=>document.querySelector(s);
const{ST,SET,esc,fHM,fDay,fDH,hm,lamp,LVN,HASLE,sortRows,sth,sortNote,fbar,fpass}=W;
const yieldUI=()=>new Promise(r=>setTimeout(r,10));
const altColor=z=>'hsl('+Math.round(225-225*clamp((z-300)/5200,0,1))+',85%,44%)';
SET.far=Object.assign({sunBuf:30,days:7,maxH:8,minH:6,target:250,maxAlt:4000,clr:300,step:60,nightH:2,moonMin:60,mode:'weit',nOff:[60],nMaxH:4,nSites:['waldhaus','gruenenmatt','belp'],cStep:120,cMaxElev:1000,cCand:5},SET.far||{});
if(!Array.isArray(SET.far.nOff)||!SET.far.nOff.length)SET.far.nOff=[60];if(!Array.isArray(SET.far.nSites))SET.far.nSites=['waldhaus','gruenenmatt','belp'];
SET.gas=Object.assign({},FAR.GAS0,{days:7,slots:['ss','night','sr'],weekend:true,sites:['gladbeck','burgkirchen','augsburg','bitterfeld','stuttgart'],goal:'dist'},SET.gas||{});
/* Landereserve Standard 50 kg (Entscheid David 17.12.2026, vorher 25 kg = FAR.GAS0, das für die bitgleiche Vergleichsrechnung bleibt). Gespeicherte 25 kg einmalig auf 50 */
if(!(SET.gas.resV>=2)){if(SET.gas.reserveKg==null||+SET.gas.reserveKg===25)SET.gas.reserveKg=50;SET.gas.resV=2}
/* Gasballone: Liste eigener Ballone, der aktive bestimmt Volumen, Leermasse und max. Startmasse der Rechnung */
if(!Array.isArray(SET.gas.balloons)||!SET.gas.balloons.length){const k=FAR.tier(SET.gas.volume||1000);SET.gas.balloons=[{id:'Gasballon '+(SET.gas.volume||1000)+' m³',volume:SET.gas.volume||1000,tot:FAR.TOT[k],mtow:FAR.MAXM[k]}]}
function gasApply(){const G=SET.gas,b=G.balloons.find(x=>x.id===G.ball)||G.balloons[0];G.ball=b.id;G.volume=+b.volume;G.tot=+b.tot;G.mtow=+b.mtow}
gasApply();
if(!SET.gas.bittAdded){SET.gas.bittAdded=1;if(!SET.gas.sites.includes('bitterfeld'))SET.gas.sites.push('bitterfeld')}
if(!SET.gas.stgAdded){SET.gas.stgAdded=1;if(!SET.gas.sites.includes('stuttgart'))SET.gas.sites.push('stuttgart')}
if(!SET.gas.goal)SET.gas.goal='dist';
/* Liste in sites-tpl.js (GAS_STARTS), damit auch «Mein Profil → Widget» die Gas-Startorte kennt (20.12.2026) */
const GSITES=window.GAS_STARTS;
/* Gas-Startplätze: feste Liste und – falls auf der Karte gewählt – der eigene (SET.gas.cust, id «cust»); ohne eigenen genau die feste Liste (Rechnung unverändert) */
const gSites=()=>{const c=SET.gas&&SET.gas.cust;if(!c||!isFinite(+c.lat)||!isFinite(+c.lon))return GSITES;const e=c.elev!=null?+c.elev:B.elev(+c.lat,+c.lon,false);return GSITES.concat([{id:'cust',n:String(c.n||'Eigener Startplatz'),lat:+c.lat,lon:+c.lon,elev0:e!=null&&isFinite(e)?e:0}])};
const FG={weit:{},gas:{},night:{},ch:{},fr:{},de:{},bw:{}};window.BWF={rankCols:(...a)=>rankCols(...a),renderWeit:(...a)=>renderWeit(...a),renderGas:(...a)=>renderGas(...a),tripSum,gasApply,robust,dabsItems,safety,safetyHtml:(...a)=>safetyHtml(...a),prefetch:async()=>{await weitField();for(const m of['ch','fr','de'])await fineField(m);if(!FG.gas.F)FG.gas.F=await grid(GGRID,GPL,false)},prefetchWeit:async()=>{await weitField();const m=SET.far.mode;if(isReg(m))await fineField(m)},prefetchGas:async()=>{if(!FG.gas.F)FG.gas.F=await grid(GGRID,GPL,false)},grid,showPath,isReg:m=>['ch','fr','de','bw'].includes(m),nSites,airTip,FG,runMode,runNacht,runRegion,runWeit,runGas,renderWeit,renderGas,GSITES,gasDetail,airAlong,loadAirEU,markSel,routeDetail,asRoute};

/* ---------- Daten ---------- */
const FINEW=!(window.claude&&window.claude.use),rngW=(a,b,s)=>{const r=[];for(let x=a;x<=b+1e-9;x+=s)r.push(+x.toFixed(3));return r};
const WGRID=FINEW?{lats:rngW(43.5,51.5,0.5),lons:rngW(2,14,0.75)}:{lats:[43.5,44.5,45.5,46.5,47.5,48.5,49.5,50.5,51.5],lons:[2,3.5,5,6.5,8,9.5,11,12.5,14]},
  /* Druckflächen des Weitfahrt-/Nacht-/Regionsfelds. Bis 31.12.2026 endete das Feld bei 600 hPa (≈ 4200 m / 13 800 ft): darüber hielt B.windF den obersten Wind fest –
     «Höhe durchgehen» bewegte die Bahn ab dort nicht mehr (Video David 1.1.2027, Start Toblach), und eine Fahrt mit Höchsthöhe über 4200 m rechnete oben mit dem
     Wind von 600 hPa. Jetzt bis 400 hPa (≈ 7200 m) wie beim Alpen- und Eco-Feld; darunter ändert sich nichts (die Stützpunkte bis 600 hPa sind dieselben). */
  WPL=[950,925,900,850,800,700,600,500,400];
/* Gasballon-Feld Europa: auf der eigenen Seite 1,5° × 2° (17 × 22 Punkte), im Claude-Artefakt grob 3° × 3,5° */
const GGRID=FINEW?{lats:rngW(38,62,1.5),lons:rngW(-10,32,2)}:{lats:[38,41,44,47,50,53,56,59,62],lons:[-10,-6.5,-3,0.5,4,7.5,11,14.5,18,21.5,25,28.5,32]},GPL=[1000,975,950,925,900,850,800,700,600,500];
/* Gas: Temperatur je Druckfläche und bodennah, damit die Rechnung Prallhöhe, Sonnenuntergang und Inversionen kennt (Vorschlag 16.12.2026). Nur das Gas-Feld
   der Rechnung (ohne Modellangabe); der Modellvergleich spielt nur den Weg nach und lädt keine Temperatur. */
const GTV=['temperature_2m','temperature_80m','temperature_120m','temperature_180m'].concat(GPL.map(p=>'temperature_'+p+'hPa'));
/* Modellvergleich Gas: spielt nur den Weg mit dem Wind nach – die bisherigen 6 Druckflächen genügen (Gewicht je Modell rund 900 statt 1500) */
const GPLV=[950,925,850,700,600,500];
async function grid(G,pl,agl,extra,fd,model,label,noCloud){
  const lab=label||(G===GGRID?'Gasballon':G===WGRID?'Weitfahrt':G===CGRID?'Weitfahrt Schweiz':G===RGRID.fr?'Weitfahrt Frankreich':G===RGRID.de?'Weitfahrt Deutschland':'');
  /* 31.12.2026: die Zeilenpakete werden gleichzeitig angefordert statt eines nach dem anderen – dieselben Abrufe, dieselben Daten, dieselbe Reihenfolge der Zeilen;
     die Warteschlange hinter W.om lässt (wie beim feinen Alpenfeld) zwei Abrufe zugleich zu. Vorher wartete jedes Paket, bis das vorige da war. */
  const vars=(agl?B.AGL.map(a=>['wind_speed_'+a+'m','wind_direction_'+a+'m']).flat():[]).concat(pl.map(p=>['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa','geopotential_height_'+p+'hPa'].concat(noCloud?[]:['cloud_cover_'+p+'hPa'])).flat()).concat(extra||(G===GGRID&&!model?GTV:[]));
  const jobs=[];for(let y=0;y<G.lats.length;y+=3){const la=G.lats.slice(y,y+3),pts=[];for(const a of la)for(const b of G.lons)pts.push([a,b]);
    jobs.push(W.om('https://api.open-meteo.com/v1/forecast?'+B.qs({latitude:pts.map(p=>p[0]).join(','),longitude:pts.map(p=>p[1]).join(','),hourly:vars.join(','),models:model&&model!=='best_match'?model:undefined,forecast_days:fd||8,wind_speed_unit:'kmh',timezone:'GMT'}),undefined,lab).then(j=>{const S=B.parseOM(j);
      if(S.length!==pts.length)throw{code:'parse',message:'Windfeld unvollständig'};const out=[];for(let k=0;k<la.length;k++)out.push(S.slice(k*G.lons.length,(k+1)*G.lons.length));return out}))}
  /* der erste Fehler bricht wie bisher sofort ab; die übrigen Abrufe laufen aus (ihre Fehler sind damit behandelt, ihre Antworten bleiben im Speicher) */
  for(const j of jobs)j.catch(()=>{});const parts=await Promise.all(jobs),rows=[];for(const q of parts)for(const r of q)rows.push(r);
  return B.buildField(rows,G.lats,G.lons,pl);
}
/* Gasvorrat und Verbrauch je Höhe für die Heissluft-Weitfahrt (nur wenn „Fahrzeit aus dem Gasvorrat begrenzen“ an ist) */
function fuelOpt(F){try{if(!SET.hot||!SET.hot.useFuel||!window.BWE||!window.BWE.rateLh)return null;const X=W.liftFor('weit'),R=X.R,m=R.total,V=R.b.vol,L=R.fuelL;if(!(L>0&&V>0&&m>0))return null;
  const T=(z,la,lo,t)=>{const v=F&&F.tt&&B.tempF?B.tempF(F,la,lo,z,t):null;return v!=null?v:15-6.5*z/1000};
  return{L,res:L*(SET.hot.res||20)/100,T,rate:(Tc,z)=>{const r=window.BWE.rateLh(Tc,z,m,V);return r?r.lh:null}}}catch(e){return null}}
/* Weitfahrt-Windfeld: Standard um die Schweiz; liegt der Start im Osten (z. B. Toblach), ein Feld bis Ungarn, Kroatien, Bosnien, Albanien und Süditalien */
const WGRID_E=FINEW?{lats:rngW(38,50.5,0.5),lons:rngW(7,22,1)}:{lats:[38,39.5,41,42.5,44,45.5,47,48.5,50],lons:[7,8.5,10,11.5,13,14.5,16,17.5,19,20.5,22]};
const inG=(G,s,m)=>s.lat>G.lats[0]+m&&s.lat<G.lats[G.lats.length-1]-m&&s.lon>G.lons[0]+m&&s.lon<G.lons[G.lons.length-1]-m,WGD={};
/* Startplatz ausserhalb Europas: Windfeld rund um den Startplatz (erst geladen, wenn dort gerechnet wird) */
const wGrid=()=>{const s=wStart();if(inG(WGRID,s,1.5)&&!(s.lon>10.5||s.lat<45.6))return WGRID;if(inG(WGRID_E,s,1.5))return WGRID_E;
  const k=Math.round(s.lat*2)/2+'|'+Math.round(s.lon*2)/2;if(!WGD[k]){const la=Math.round(s.lat*2)/2,lo=Math.round(s.lon*2)/2,f=1/Math.max(0.35,Math.cos(la*Math.PI/180));
    WGD[k]=FINEW?{lats:rngW(Math.max(-85,la-5),Math.min(85,la+5),0.5),lons:rngW(lo-7*f,lo+7*f,0.75*f)}:{lats:rngW(Math.max(-85,la-6),Math.min(85,la+6),1.5),lons:rngW(lo-8*f,lo+8*f,2*f)}}return WGD[k]};
/* Gelände rund um einen Startplatz ausserhalb der eingebauten Raster: einmalig laden (Copernicus DEM über Open-Meteo), im Browser speichern */
/* E4: Gelände-Hülle für Startphase und Nahbereich ausserhalb der eingebauten feinen Raster. Copernicus DEM 90 m über Open-Meteo (/api/get),
   Punktwerte alle 0,02° (~2,2 km, Länge im selben Abstand in km) über ±0,5° Breite um den Platz (51×51 Punkte, 27 Abrufe à 100, einmalig, im Browser gespeichert).
   Das Raster gilt als «fein»: terrMax nimmt wie beim ICON-D2-Raster das Maximum über ±2 Zellen plus die halbe Reliefspanne dort.
   Genauigkeit: Punktwerte treffen einzelne Gipfel zwischen zwei Punkten nicht; die ±2-Zellen-Hülle mit Aufschlag deckt das in der Regel ab,
   ist aber nicht beweisbar vollständig (siehe docs/weltweit.md, «Gelände ausserhalb der eingebauten Daten»). */
const DEML={d:0.02,r:0.5};
function demLocalSpec(lat,lon){const la=Math.round(lat*5)/5,lo=Math.round(lon*5)/5,f=1/Math.max(0.2,Math.cos(la*Math.PI/180)),n=Math.round(2*DEML.r/DEML.d)+1,dlon=+(DEML.d*f).toFixed(5);
  return{id:'L'+la.toFixed(1)+'_'+lo.toFixed(1),src:'Copernicus DEM 90 m (Open-Meteo), Punkte alle 0,02° um den Startplatz',lat0:+(la-DEML.r).toFixed(3),lon0:+(lo-(n-1)/2*dlon).toFixed(5),dlat:DEML.d,dlon,ny:n,nx:n}}
const fineCovers=(lat,lon,m)=>B.DEM.grids.some(g=>!g.coarse&&!g.mx&&g.dlat<=0.0625&&lat-m>=g.lat0&&lat+m<=g.lat0+(g.ny-1)*g.dlat&&lon-m*1.5>=g.lon0&&lon+m*1.5<=g.lon0+(g.nx-1)*g.dlon);
async function ensureDemLocal(lat,lon,say){if(fineCovers(lat,lon,0.25))return;
  const G=demLocalSpec(lat,lon),N=G.ny*G.nx,key='bw2demL_'+G.id;if(B.DEM.grids.some(g=>g.id===G.id))return;
  let z=null;const c=await idbGet(key);if(c&&c.length===N)z=c;
  if(!z){z=new Array(N);for(let q=0;q<N;q+=100){const part=[];for(let p=q;p<Math.min(N,q+100);p++)part.push(p);if(say)say('Lade Gelände am Startplatz (einmalig, '+(q/100+1)+' von '+Math.ceil(N/100)+') …');
      const j=await W.om('https://api.open-meteo.com/v1/elevation?'+B.qs({latitude:part.map(p=>(G.lat0+Math.floor(p/G.nx)*G.dlat).toFixed(4)).join(','),longitude:part.map(p=>(G.lon0+(p%G.nx)*G.dlon).toFixed(4)).join(',')}),30*864e5);
      if(!j||!j.elevation||j.elevation.length!==part.length||j.elevation.some(v=>v==null||!isFinite(v)))throw new Error('Geländedaten unvollständig');part.forEach((p,n)=>{const v=j.elevation[n];z[p]=v==null||!isFinite(v)?-999:Math.round(v)})}/* G2-08: Lücke bleibt «fehlt», nur vollständig speichern */if(!z.includes(-999))idbSet(key,z)}
  G.z=z;const i=B.DEM.grids.findIndex(g=>g.coarse);if(i<0)B.DEM.grids.push(G);else B.DEM.grids.splice(i,0,G);B.DEM.ver++;
}
async function ensureDemAround(lat,lon,say){await ensureDemLocal(lat,lon,say);if(B.elev(lat,lon,false)!=null&&B.elev(lat+3,lon,false)!=null&&B.elev(lat-3,lon,false)!=null)return;
  const la=Math.round(lat),lo=Math.round(lon),id='w'+la+'_'+lo;if(B.DEM.grids.some(g=>g.id===id))return;
  const f=1/Math.max(0.35,Math.cos(la*Math.PI/180)),G={id,coarse:1,src:'Copernicus DEM 90 m (Open-Meteo), Punkte alle 0,25°',lat0:la-5,lon0:+(lo-7*f).toFixed(3),dlat:0.25,dlon:+(0.35*f).toFixed(4),ny:41,nx:41},N=G.ny*G.nx,key='bw2demW_'+id;
  let z=null;const c=await idbGet(key);if(c&&c.length===N)z=c;
  if(!z){z=new Array(N).fill(-999);for(let q=0;q<N;q+=100){const part=[];for(let p=q;p<Math.min(N,q+100);p++)part.push(p);if(say)say('Lade Gelände rund um den Startplatz (einmalig, '+(q/100+1)+' von '+Math.ceil(N/100)+') …');
      const j=await W.om('https://api.open-meteo.com/v1/elevation?'+B.qs({latitude:part.map(p=>(G.lat0+Math.floor(p/G.nx)*G.dlat).toFixed(3)).join(','),longitude:part.map(p=>(G.lon0+(p%G.nx)*G.dlon).toFixed(3)).join(',')}),30*864e5);
      if(!j||!j.elevation||j.elevation.length!==part.length)throw new Error('Geländedaten unvollständig');part.forEach((p,n)=>{const v=j.elevation[n];z[p]=v==null||!isFinite(v)?-999:Math.round(v)})}/* G2-08: Lücke bleibt «fehlt», nur vollständig speichern */if(!z.includes(-999))idbSet(key,z)}
  G.z=z;B.DEM.grids.push(G);B.DEM.ver++;
  /* Land/Meer ausserhalb der Europa-Maske: Höhe 0 im Copernicus-Gelände = Meer */
  if(FAR.LAND&&!FAR.LAND.fb)FAR.LAND.fb=(a,b)=>{for(const g of B.DEM.grids){if(!/^w/.test(g.id))continue;const y=Math.round((a-g.lat0)/g.dlat),x=Math.round((b-g.lon0)/g.dlon);if(y>=0&&x>=0&&y<g.ny&&x<g.nx){const v=g.z[y*g.nx+x];return v===-999?null:v>0}}return null}}
const WPRE={hasle:null,toblach:{n:'Toblach (Südtirol)',lat:46.7335,lon:12.2205}};
async function weitField(){const G=wGrid();if(!FG.weit.F||FG.weit.Fg!==G){FG.weit.F=await grid(G,WPL,true,null,undefined,undefined,G===WGRID_E?'Weitfahrt Ost':'Weitfahrt');FG.weit.Fg=G}return FG.weit.F}
function startEval(S,t){return S?B.evalHour(S,t,SET.th):null}

/* ---------- Weitfahrt (Heissluft ab Hasle oder eigenem Startplatz) ---------- */
/* Startplatz: der gewählte, sonst der erste eigene Favorit – jedes Konto hat seine eigenen Plätze (David 27.12.2026, wie im Reiter Region). Ohne eigenen Platz bleibt nur die Kartenmitte (none), gerechnet wird dann nicht. */
const elv=(la,lo,d)=>{const e=B.elev(la,lo);return Math.round(e!=null?e:d!=null?d:500)};
const wStart=()=>{const c=SET.far.cust;if(c&&isFinite(+c.lat)&&isFinite(+c.lon))return{id:'cust',n:c.n||'Eigener Startplatz',lat:+c.lat,lon:+c.lon,elev0:elv(+c.lat,+c.lon,c.elev)};
  const f=W.farSites()[0];return f?Object.assign({},f,{elev0:elv(f.lat,f.lon,f.elev0)}):Object.assign({n:'Hasle'},HASLE,{none:1})};
const sameP=(a,b)=>!!(a&&b&&Math.abs(a.lat-b.lat)<1e-3&&Math.abs(a.lon-b.lon)<1e-3),needStart=()=>{if(wStart().none)throw new Error('Kein Startplatz gewählt.')};
/* Auswahl wie im Reiter Region: Favoriten, eigene Startplätze, sonst der frei gewählte Ort; der Stern macht ihn zum Favoriten */
function startSel(){const L=W.farSites().filter(x=>x.id!=='cust'),S0=wStart(),i=L.find(x=>sameP(x,S0)),G=[...new Set(L.map(x=>x.grp))];
  return'<div class="row" style="margin-bottom:8px"><label>Startplatz <select data-fstart="1">'+(i?'':'<option value="" selected>'+(S0.none?'– bitte wählen –':esc(S0.n))+'</option>')+
    G.map(g=>'<optgroup label="'+esc(g)+'">'+L.filter(x=>x.grp===g).map(x=>'<option value="'+esc(x.id)+'"'+(x===i?' selected':'')+'>'+esc(x.n)+'</option>').join('')+'</optgroup>').join('')+'</select></label>'+(i&&W.favStar?W.favStar(i.id):'')+' <a href="profil.html#startplaetze" class="note">im Profil bearbeiten</a></div>'+W.pickBox('far')}
async function runWeit(){W.newAct&&W.newAct('runWeit');
  const st=FG.weit;if(st.busy)return;st.busy=true;const JB=W.jobStart(st),ck=()=>W.jobLive(JB);st.sel=null;FG.night.sel=null;st.err='';st.res=null;st.msg='Lade Windfeld Mitteleuropa …';(ck(),renderWeit());try{await(W.vecP&&W.vecP())}catch(e){}/* T-01: Ortsnamen */
  try{
    needStart();let S0=wStart();const cust=S0.id==='cust',WG=wGrid();try{await ensureDemAround(S0.lat,S0.lon,t=>{if(!JB.c){st.msg=t;renderWeit()}})}catch(e){}S0=wStart();/* Platzhöhe erst mit dem geladenen Gelände */if(S0.lat<WG.lats[0]+0.3||S0.lat>WG.lats[WG.lats.length-1]-0.3||S0.lon<WG.lons[0]+0.3||S0.lon>WG.lons[WG.lons.length-1]-0.3)throw new Error('Der Startplatz liegt ausserhalb des Windfelds (44–51° N, 2–14° E).');
    const F=await weitField();let S;if(cust){st.msg='Lade Wetter am Startplatz …';(ck(),renderWeit());S=B.parseOM(await W.om(B.urlSurface([S0])))[0]}else{if(!ST.surf)await W.loadSurface();S=W.S1(S0.id);/* Der Platz steht nicht in der eigenen Platzliste (neue Konten): Wetter direkt für den Startplatz holen */if(!S||!S.daily){st.msg='Lade Wetter am Startplatz …';(ck(),renderWeit());S=B.parseOM(await W.om(B.urlSurface([S0])))[0]}}if(!S||!S.daily)throw new Error('Wetter am Startplatz fehlt');st.tz=S.tz||null;
    await demEast();await alpAround(S0.lat,S0.lon);const ens=await ensLoad(WG,false,t=>{if(!JB.c){st.msg=t;renderWeit()}});st.msg='Lade Lufträume …';(ck(),renderWeit());const idx=await weitIdx(S0.lat,S0.lon),P=SET.far,res=[],now=Date.now();
    const jobs=[];for(let d=0;d<Math.min(P.days,S.daily.time.length);d++){if(W.dayIn&&!W.dayIn(P,d,S.tz))continue;const tt=B.dayNoon(S.daily.time[d],S0.lon,S.tz),su=B.sunTimes(tt,S0.lat,S0.lon);
      const FX=W.startFix&&W.startFix(P,d,now,S.tz);for(let t=FX||Math.ceil((su.rise+20*60000)/3600000)*3600000;FX?t===FX:t<=su.set-P.minH*3600000-P.sunBuf*60000;t=FX?t+1:t+P.step*60000)if(t>now&&t>=F.tv0&&t<F.tv1)jobs.push({t,tLand:su.set-P.sunBuf*60000,ss:su.set})}
    const POT={};
    for(let i=0;i<jobs.length;i++){if(i%3===0){st.msg='Berechne Start '+(i+1)+' von '+jobs.length+' …';(ck(),renderWeit());(await yieldUI(),ck())}
      const j=jobs[i],dk=new Date(j.tLand).toISOString().slice(0,10);if(!POT[dk]){const t0d=Math.min(...jobs.filter(q=>new Date(q.tLand).toISOString().slice(0,10)===dk).map(q=>q.t));POT[dk]=FAR.hotPot(F,S0.lat,S0.lon,t0d,Math.min(j.tLand+20*60000,t0d+W.hotMaxH(P.maxH)*36e5+36e5),{maxAlt:P.maxAlt,clr:P.clr,sunBuf:P.sunBuf})}
      const r=FAR.longSim(F,S0.lat,S0.lon,S0.elev0,j.t,{climb:SET.th&&SET.th.mRateNo,maxH:W.hotMaxH(P.maxH),maxAlt:P.maxAlt,clr:P.clr,tLand:j.tLand+20*60000,sunBuf:P.sunBuf,idx,ens,K:80,cloud:W.cloudOpt(),shear:W.shearLim(),pot:POT[dk],fuel:fuelOpt(F)});lockAlp(r);r.i=i;r.ss=j.ss;r.sv=startEval(S,j.t);if(r.ok){r.ss=B.sunTimes(r.end.t,r.end.lat,r.end.lon).set;if(r.end.t>r.ss-P.sunBuf*60000){r.ok=false;r.why='Landung zu nahe am Sonnenuntergang'}}
      if(r.ok){const nm=[];let lv=0;const up=(l,x)=>{lv=Math.max(lv,l);nm.push(x)};if(r.spWarn)up(1,B.spWarnTxt(r.spWarn));
        if(r.dist<P.target*0.8)up(2,'nur '+Math.round(r.dist)+' km');else if(r.dist<P.target)up(1,'nur '+Math.round(r.dist)+' km (Ziel '+P.target+')');
        if(r.dur<P.minH*3600000&&r.dist<P.target)up(1,'kürzer als '+P.minH+' h');
        if(r.sv&&r.sv.lv)up(r.sv.lv,'Start '+S0.n+': '+r.sv.why.join(', '));if(!r.sv)up(1,'Startwetter unbekannt');
        {const gs=B.gustSpan(S,r.t0!=null?r.t0:j.t,(r.land&&r.land.t)||(r.end&&r.end.t)||((r.t0||0)+(r.dur||0)),SET.th,1);if(gs){r.gs=gs;up(gs.lv,gs.txt)}}
        if(r.warns.length)up(1,r.warns.length+' Freigabezone(n): '+r.warns.slice(0,3).join(', '));
        if(r.mtn)up(1,'Landung im Hochgebirge – nichts Besseres gefunden');
        if(FG.gas.airErr)nm.push('Luftraum Europa nicht geladen – nur CH/IT/AT geprüft');
        r.lv=lv;r.notes=nm}else{r.lv=2;r.notes=[r.why]}
      r.site=S0;res.push(r)}
    ck();st.res=res;st.start=S0;st.sel=null;st.msg='';
  }catch(e){if(JB.c){if(W.jobOf(st)===JB){st.msg='';renderWeit()}return}st.err=W.errText(e)}
  if(JB.c)return;st.busy=false;renderWeit();autoHero('#w-head');
}
/* ---------- Nachtfahrt (Heissluft ab Hasle, Mond) ---------- */
function nightEval(){
  const S=W.S1('hasle'),F=FG.weit.F,P=SET.far;if(!S||!S.daily)return;const out=[];
  for(let d=0;d<S.daily.time.length-1;d++){
    const tSS=B.sunTimes(B.dayNoon(S.daily.time[d],HASLE.lon,S.tz),HASLE.lat,HASLE.lon).set,tSR=B.sunTimes(B.dayNoon(S.daily.time[d+1],HASLE.lon,S.tz),HASLE.lat,HASLE.lon).rise;
    let best=null;
    for(let t=Math.ceil((tSS+3600000)/3600000)*3600000;t+P.nightH*3600000<=tSR-1800000;t+=3600000){
      if(t<Date.now()-3600000)continue;
      let lv=0;const why=[];for(let h=0;h<=P.nightH;h++){const e=startEval(S,t+h*3600000);if(!e){lv=Math.max(lv,1);continue}if(e.lv){lv=Math.max(lv,e.lv);e.why.forEach(x=>{if(!why.includes(x))why.push(x)})}}
      const mn=FAR.moonNight(t,t+P.nightH*3600000,HASLE.lat,HASLE.lon),ml=mn.upShare>=0.8&&mn.illum*100>=P.moonMin?0:1;
      const sc=(2-lv)*10+(ml?0:5)+mn.illum*3+mn.upShare;
      if(!best||sc>best.sc)best={t,lv,why,mn,ml,sc}}
    if(!best)continue;
    let path=null;if(F&&best.t>=F.tv0&&best.t<F.tv1){path=B.traj((a,b,z,t)=>B.windF(F,a,b,z,t),HASLE.lat,HASLE.lon,HASLE.elev0+600,best.t,P.nightH*60,10).map((p,i)=>Object.assign(p,{alt:HASLE.elev0+600,t:best.t+p.min*60000}))}
    const lv=Math.max(best.lv,best.ml);out.push({d,date:S.daily.time[d],t:best.t,lv,why:best.why,mn:best.mn,ml:best.ml,path,i:d})}
  FG.night.res=out;
}

/* ---------- Programme der Weitfahrt: Nachtfahrt, Weitfahrt innerhalb CH / Baden-Württemberg ---------- */
const BELP={lat:46.9141,lon:7.4997};/* nur noch für den Hinweis CTR Bern */
/* Startplatz und Gebiet getrennt (David 27.12.2026: Startplatz im Reiter Weitfahrt immer frei wählbar); «Toblach» ist kein Programm mehr, sondern ein Startplatz */
const FPROG=[['weit','Beliebige Richtung'],['ch','Nur in der Schweiz'],['fr','Nur in Frankreich'],['de','Nur in Deutschland'],['bw','Nur in Baden-Württemberg']];
function migT(){const P=SET.far;if(P.prog!=='toblach')return;P.prog='weit';if(alpLock())P.cust=null;else{P.cust=Object.assign({},WPRE.toblach);P.nSites=['cust']}if(P.mode!=='nacht')P.mode='weit';try{W.saveSet()}catch(e){}}
const FMODES=[['weit','1. Ab Startplatz (Hasle oder eigener) – beliebige Richtung'],['ch','2. Switzerland – innerhalb der Schweiz'],['fr','3. France – innerhalb Frankreichs (Festland)'],['de','4. Germany – innerhalb Deutschlands'],['bw','5. Baden-Württemberg – innerhalb BW'],['nacht','Nachtfahrt ab Waldhaus / Grünenmatt / Bern-Belp']];
const REG=['ch','fr','de','bw'],isReg=m=>REG.includes(m);
const RNAME={ch:'der Schweiz',fr:'Frankreichs',de:'Deutschlands',bw:'Baden-Württembergs'};
/* Nachtfahrt: gewählter Platz und die eigenen Favoriten (höchstens 6) */
function nSites(){migT();const S0=wStart(),ss=W.farSites().filter(x=>x.id!=='cust');if(S0.none)return[];
  return[S0].concat(ss.filter(x=>x.fav&&!sameP(x,S0)&&inG(wGrid(),x,1.5)).slice(0,5))}
const nOn=()=>{const L=nSites(),q=L.filter(s=>SET.far.nSites.includes(s.id));return q.length?q:L.slice(0,1)};
/* Sperrgebiet Gordon Bennett 2026 laden; Abstand der Fahrt zur Grenze und die Grenzstücke in der Nähe (nur dann wird sie gezeichnet) */
let NFP=null;window.BWNOFLY=()=>noflyLoad();function noflyLoad(){if(!NFP)NFP=fetch('nofly.json').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(j=>{FAR.setNoFly(j);return j}).catch(e=>{NFP=null;return null});return NFP}
if(SET.gas&&!SET.gas.gb26){SET.gas.gb26=1;SET.gas.forbid=SET.gas.forbid||[];if(!SET.gas.forbid.includes('GB'))SET.gas.forbid.unshift('GB');W.saveSet()}
function noFlyNear(path,show){const N=FAR.NOFLY;if(!N||!path||!path.length)return null;let a=90,b=-90,c=180,d=-180;for(const q of path){a=Math.min(a,q.lat);b=Math.max(b,q.lat);c=Math.min(c,q.lon);d=Math.max(d,q.lon)}
  const R=show||150,mg=R/111+0.2,mgo=mg/Math.max(0.3,Math.cos((a+b)/2*Math.PI/180));let km=1e9;const lines=[];
  for(const L of[N.east,N.kal]){let run=null;for(const p of L){let near=false;if(p[0]>=a-mg&&p[0]<=b+mg&&p[1]>=c-mgo&&p[1]<=d+mgo){for(let i=0;i<path.length;i+=1){const dd=B.dist(p[0],p[1],path[i].lat,path[i].lon);if(dd<km)km=dd;if(dd<=R){near=true}}}
      if(near){if(!run){run=[];lines.push(run)}run.push({lat:p[0],lon:p[1]})}else run=null}}
  return{km,lines:lines.filter(l=>l.length>1)}}
let GRZ=null;async function grenzen(){if(!GRZ)GRZ=await fetch('grenzen.json').then(r=>{if(!r.ok)throw new Error('Landesgrenzen nicht geladen (HTTP '+r.status+')');return r.json()});return GRZ}
/* feineres Windfeld für Schweiz und Baden-Württemberg: 0,5° statt 1,5° (4 Abrufe) */
const CGRID=FINEW?{lats:rngW(45.5,50,0.25),lons:rngW(5.5,11,0.375)}:{lats:[45.5,46,46.5,47,47.5,48,48.5,49,49.5,50],lons:[5.5,6,6.5,7,7.5,8,8.5,9,9.5,10,10.5,11]};
const rng=(a,b,s)=>{const r=[];for(let x=a;x<=b+1e-9;x+=s)r.push(+x.toFixed(3));return r};
/* Windfelder je Gebiet: Schweiz/BW 0,5° (≈ 50 km), Frankreich 1° (≈ 100 km), Deutschland 0,75° (≈ 75 km) */
const RGRID={ch:CGRID,bw:CGRID,fr:FINEW?{lats:rng(41.5,51.5,0.5),lons:rng(-5,10,0.75)}:{lats:rng(41.5,51.5,1),lons:rng(-5,10,1)},de:FINEW?{lats:rng(47,55.25,0.5),lons:rng(5.5,15.25,0.75)}:{lats:rng(47,55.25,0.75),lons:rng(5.5,15.25,0.75)}};
const RRES={ch:'0,5° (≈ 50 km)',bw:'0,5° (≈ 50 km)',fr:'1° (≈ 100 km)',de:'0,75° (≈ 75 km)'};
/* Datenmenge: Felder Schweiz/Frankreich/Deutschland nicht beim Öffnen des Reiters, sondern erst, wenn der gewählte Modus sie braucht (im Hintergrund; runRegion holt sie sonst selbst) */
function preMode(){const m=SET.far.mode;if(isReg(m))fineField(m).catch(()=>{})}
async function fineField(m){const k=m==='bw'?'ch':m||'ch';FG.cFs=FG.cFs||{};if(!FG.cFs[k])FG.cFs[k]=await grid(RGRID[k],WPL,true);FG.cF=FG.cFs.ch;return FG.cFs[k]}
/* Gelände für Frankreich und Deutschland (die eingebauten Raster decken nur den Alpenraum): Punkte alle 0,2° × 0,3° (≈ 22 km) innerhalb der Grenze,
   Copernicus-DEM 90 m über Open-Meteo, einmalig geladen und im Browser gespeichert. Gelände = höchster der vier umliegenden Punkte. */
const DEMR={fr:{lat0:41.2,lon0:-5.4,dlat:0.2,dlon:0.3,ny:52,nx:52},de:{lat0:47.0,lon0:5.4,dlat:0.2,dlon:0.3,ny:42,nx:34}};
async function ensureDemRegion(k,st){
  if(B.DEM.grids.some(g=>g.id==='r'+k||g.id==='eu2'))return;const G=Object.assign({id:'r'+k,coarse:1,src:'Copernicus DEM 90 m (Open-Meteo), Punkte alle 0,2°×0,3°'},DEMR[k]),key='bw2demR_'+k,N=G.ny*G.nx;
  let z=null;const c=await idbGet(key);if(c&&c.length===N)z=c;else{const s=W.LS.get(key);if(s){const a=s.split(',').map(Number);if(a.length===N)z=a}}
  if(!z){const GZ=await grenzen(),rings=GZ[k],ins=new Uint8Array(N),need=new Uint8Array(N);
    for(let i=0;i<G.ny;i++)for(let j=0;j<G.nx;j++)ins[i*G.nx+j]=rings.some(r=>B.pip(r,G.lat0+i*G.dlat,G.lon0+j*G.dlon))?1:0;
    for(let i=0;i<G.ny;i++)for(let j=0;j<G.nx;j++)if(ins[i*G.nx+j])for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){const y=i+a,x=j+b;if(y>=0&&x>=0&&y<G.ny&&x<G.nx)need[y*G.nx+x]=1}
    const idx=[];for(let q=0;q<N;q++)if(need[q])idx.push(q);z=new Array(N).fill(-999);
    for(let q=0;q<idx.length;q+=100){const part=idx.slice(q,q+100);if(st){st.msg='Lade Gelände '+(k==='fr'?'Frankreich':'Deutschland')+' (einmalig, '+(q/100+1)+' von '+Math.ceil(idx.length/100)+') …';renderWeit()}
      const j=await W.om('https://api.open-meteo.com/v1/elevation?'+B.qs({latitude:part.map(p=>(G.lat0+Math.floor(p/G.nx)*G.dlat).toFixed(3)).join(','),longitude:part.map(p=>(G.lon0+(p%G.nx)*G.dlon).toFixed(3)).join(',')}),30*864e5);
      if(!j||!j.elevation||j.elevation.length!==part.length)throw new Error('Geländedaten unvollständig');part.forEach((p,n)=>{z[p]=Math.round(j.elevation[n])})}
    idbSet(key,z);try{W.LS.set(key,z.join(','))}catch(e){}}
  G.z=z;B.DEM.grids.push(G);B.DEM.ver++;
}
function runMode0(){const m=SET.far.mode||'weit';return m==='nacht'?runNacht():isReg(m)?runRegion(m):runWeit()}
/* Entscheid David 13.12.: Wege, die nur durch grobes Gelände im Gebirge führen («nicht beurteilbar», nb.cls g), bekommen feines Gelände nachgeladen
   (Copernicus-Punkte 0,02° über /api/get wie am Startplatz, je Kachel ±0,5°, 30 Tage gespeichert, höchstens FINE_MAX Kacheln je Rechnung), dann wird einmal neu gerechnet.
   Was danach noch grob ist, bleibt «nicht beurteilbar». */
const FINE_MAX=6;
async function fineAlong(list,say){const ids=new Map();for(const r of list||[])if(r&&r.nb&&r.nb.cls==='g'&&r.path)for(const p of r.path){if(ids.size>=FINE_MAX)break;if(!B.coarseRough||!B.coarseRough(p.lat,p.lon)||fineCovers(p.lat,p.lon,0.05))continue;const G=demLocalSpec(p.lat,p.lon);if(!ids.has(G.id))ids.set(G.id,[p.lat,p.lon])}
  let n=0;for(const q of ids.values()){try{await ensureDemLocal(q[0],q[1],say);n++}catch(e){}}return n}
async function runMode(){await runMode0();const m=SET.far.mode||'weit',st=m==='weit'?FG.weit:m==='nacht'?FG.night:FG[m];if(!st||!st.res)return;
  /* feines Gelände entlang der Fahrten nachladen: läuft als Teil der Rechnung (Abbrechen möglich) */
  const J=W.jobStart(st);st.busy=true;let n=0;try{n=await fineAlong(st.res,t=>{if(J.c)return;st.msg=t.replace('am Startplatz','entlang der Fahrten');renderWeit()})}catch(e){}
  if(J.c)return;st.busy=false;if(n)await runMode0();else renderWeit()}
/* G2-11: Weit- und Nachtfahrt prüfen den Luftraum aller Länder mit Daten: CH/IT/AT wie bisher aus airspace.json, die übrigen (DE, FR, NL, BE, PL, CZ, DK) aus
   airspace_eu.json, dazu weitere Länder (airIdxPlus). Fehlt ein Land, meldet es airGapHtml in den Details. */
function weitZones(ch,eu){const own=new Set((ch||[]).map(z=>z.cc).filter(Boolean));const O=own.size?own:new Set(['CH','IT','AT']);return(ch||[]).concat((eu||[]).filter(z=>!O.has(z.cc)))}
async function weitIdx(lat,lon){await loadAirEU();const z=weitZones(ST.air&&ST.air.zones,FG.gas.air);if(!z.length)return null;return airIdxPlus(lat,lon,B.buildIndex(B.prepZones(z,SET.A.cat,2,SET.far.maxAlt+500)))}
/* Entscheid David 13.12.: feines Gelände für den ganzen Alpenbogen (dem_alpen/, erzeugt von tools/alpen-gelaende.js aus Copernicus GLO-90, Lauf «Alpen-Gelände»).
   0,02°-Zellen (wie dem.json), je Zelle Mittelwert z und höchster 90-m-Wert zx; Kacheln 1°×1° werden nur bei Bedarf geladen und im Browser gespeichert.
   Das Raster steht vor allen anderen (alp:1); nicht geladene Zellen sind −999 und fallen auf die übrigen Raster zurück. Gasballon liest es nicht (B.DEM.noAlp). */
const ALP={lat0:43.01,lon0:4.01,d:0.02,ny:300,nx:650,idx:null,have:new Set(),z:null,zx:null};
const alpDec=b=>{const s=atob(b),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return new Int16Array(u.buffer)};
/* dazu die Höchstwert-Kacheln des feinen Geländes (viewfinderpanoramas.org, Stufe m) im selben Gebiet – Grundlage der Korridor-Hülle in der Fahrtsuche (core.js fcHull) */
async function alpTiles(la0,la1,lo0,lo1){const mP=window.BWDEM&&BWDEM.mBox?BWDEM.mBox(la0,la1,lo0,lo1,160).catch(()=>0):0;const n=await alpTiles0(la0,la1,lo0,lo1);
  /* höchstens 45 s warten (Server langsam/offline): was bis dann nicht da ist, rechnet wie bisher */await Promise.race([mP,new Promise(r=>setTimeout(r,45000))]);return n}
async function alpTiles0(la0,la1,lo0,lo1){if(!ALP.idx)ALP.idx=fetch('dem_alpen/index.json').then(r=>r.ok?r.json():null).catch(()=>null);const I=await ALP.idx;if(!I||!Array.isArray(I.tiles))return 0;
  const want=I.tiles.filter(t=>{const la=+t.slice(1,3),lo=+t.slice(4,7);return!ALP.have.has(t)&&la+1>la0&&la<la1&&lo+1>lo0&&lo<lo1});if(!want.length)return 0;
  if(!ALP.z){ALP.z=new Int16Array(ALP.ny*ALP.nx).fill(-999);ALP.zx=new Int16Array(ALP.ny*ALP.nx).fill(-999)}let n=0;
  for(const t of want){const key='alpT_'+I.stand+'_'+t;let j=await idbGet(key);if(!j||!j.z){j=await fetch('dem_alpen/'+t+'.json').then(r=>r.ok?r.json():null).catch(()=>null);if(!j||!j.z)continue;idbSet(key,j)}
    const z=alpDec(j.z),zx=alpDec(j.zx),y0=Math.round((j.lat0-ALP.lat0)/ALP.d),x0=Math.round((j.lon0-ALP.lon0)/ALP.d);if(z.length!==j.ny*j.nx||zx.length!==z.length)continue;
    for(let y=0;y<j.ny;y++)for(let x=0;x<j.nx;x++){const Y=y0+y,X=x0+x;if(Y<0||X<0||Y>=ALP.ny||X>=ALP.nx)continue;ALP.z[Y*ALP.nx+X]=z[y*j.nx+x];ALP.zx[Y*ALP.nx+X]=zx[y*j.nx+x]}ALP.have.add(t);n++}
  if(n){const g={id:'alpen',alp:1,src:I.src,lat0:ALP.lat0,lon0:ALP.lon0,dlat:ALP.d,dlon:ALP.d,ny:ALP.ny,nx:ALP.nx,z:ALP.z,zx:ALP.zx};B.DEM.grids=[g].concat(B.DEM.grids.filter(q=>q.id!=='alpen'));B.DEM.ver++}return n}
/* Suchgebiet einer Fahrt ab (lat,lon): ±2,5° Breite, ±3,5° Länge (Weit-/Nachtfahrt höchstens etwa so weit) */
const alpAround=(lat,lon)=>alpTiles(lat-2.5,lat+2.5,lon-3.5,lon+3.5);
/* Entscheid David 13.12.: eingebautes Osten-Raster (Copernicus 0,0625°, 12,0–13,9° O, alps.js) auch für Weit/Nacht/Regionen/Eco – kein Abruf */
async function demEast(){try{if(window.BWA&&window.BWA.ensureDemEast)await window.BWA.ensureDemEast()}catch(e){}}
function chIdx(){return ST.air?B.buildIndex(B.prepZones(ST.air.zones,SET.A.cat,2,SET.far.maxAlt+500)):null}

async function runNacht(){W.newAct&&W.newAct('runNacht');
  const st=FG.night;if(st.busy)return;st.busy=true;const JB=W.jobStart(st),ck=()=>W.jobLive(JB);st.sel=null;st.err='';st.res=null;st.msg='Lade Windfeld …';(ck(),renderWeit());try{await(W.vecP&&W.vecP())}catch(e){}/* T-01: Ortsnamen */
  try{
    const F=await weitField();if(!ST.surf)await W.loadSurface();
    const P=SET.far,sites=nOn();if(!sites.length)throw new Error('Kein Startplatz gewählt.');
    await demEast();const ens=await ensLoad(wGrid(),false,t=>{if(!JB.c){st.msg=t;renderWeit()}}),now=Date.now(),jobs=[];
    /* Gelände, Lufträume und Bodenwetter am gewählten Platz – nicht mehr nur um Hasle (27.12.2026: frei gewählter Startplatz, z. B. Toblach) */
    const IDX={},WX={};for(const s of sites){const far=B.dist(s.lat,s.lon,HASLE.lat,HASLE.lon)>60,q=far?s:HASLE,k=far?s.id:'h';if(!(k in IDX)){if(far)try{await ensureDemAround(s.lat,s.lon,t=>{if(!JB.c){st.msg=t;renderWeit()}})}catch(e){}await alpAround(q.lat,q.lon);IDX[k]=await weitIdx(q.lat,q.lon)}s.idxK=k;
      const q1=W.S1(s.id);if(q1&&q1.daily&&sameP(q1,s))WX[s.id]=q1;else try{const P1=B.parseOM(await W.om(B.urlSurface([s])));WX[s.id]=P1[0]&&P1[0].daily?P1[0]:null}catch(e){}}
    for(const s of sites)for(let d=0;d<P.days;d++){if(W.dayIn&&!W.dayIn(P,d,B.zoneAt(s)))continue;const ss=B.sunDay(now,d,s.lat,s.lon,B.zoneAt(s)).set;
      const FX=W.startFix&&W.startFix(P,d,now,B.zoneAt(s));for(const off of(FX?[Math.round((ss-FX)/60000)]:P.nOff)){const t=FX||Math.round((ss-off*60000)/9e5)*9e5;if(t>now&&t>=F.tv0&&t<F.tv1)jobs.push({s,t,off,ss})}}
    jobs.sort((a,b)=>a.t-b.t);const res=[],POT={};
    for(let i=0;i<jobs.length;i++){if(i%3===0){st.msg='Berechne '+jobs[i].s.n+' '+fDH(jobs[i].t)+' ('+(i+1)+' von '+jobs.length+') …';(ck(),renderWeit());(await yieldUI(),ck())}
      const j=jobs[i],S=WX[j.s.id]||null,el=S&&S.elev!=null?S.elev:j.s.elev0;
      const pk=j.s.id+'|'+Math.floor(j.ss/864e5);if(!POT[pk]){const T=jobs.filter(q=>q.s.id===j.s.id&&Math.floor(q.ss/864e5)===Math.floor(j.ss/864e5)).map(q=>q.t);POT[pk]=FAR.hotPot(F,j.s.lat,j.s.lon,Math.min(...T),Math.max(...T)+W.hotMaxH(P.nMaxH)*36e5,{maxAlt:P.maxAlt,clr:P.clr,sunBuf:null})}
      const r=FAR.longSim(F,j.s.lat,j.s.lon,el,j.t,{climb:SET.th&&SET.th.mRateNo,maxH:W.hotMaxH(P.nMaxH),maxAlt:P.maxAlt,clr:P.clr,tLand:j.t+W.hotMaxH(P.nMaxH)*36e5,sunBuf:null,idx:IDX[j.s.idxK],ens,K:60,cloud:W.cloudOpt(),shear:W.shearLim(),pot:POT[pk],fuel:fuelOpt(F)});lockAlp(r);
      r.i=i;r.site=j.s;r.off=j.off;r.ss=j.ss;judgeNight(r,S);res.push(r)}
    ck();st.res=res;st.msg='';
  }catch(e){if(JB.c){if(W.jobOf(st)===JB){st.msg='';renderWeit()}return}st.err=W.errText(e)}
  if(JB.c)return;st.busy=false;renderWeit();autoHero('#w-head');
}
function judgeNight(r,S){
  const P=SET.far,nm=[];let lv=0;const up=(l,x)=>{lv=Math.max(lv,l);nm.push(x)};
  if(!r.ok){r.lv=2;r.notes=[r.why];return}if(r.spWarn)up(1,B.spWarnTxt(r.spWarn));
  const tE=r.end.t;let wl=0;const why=[];
  for(let t=r.t0;t<=tE;t+=3600000){const e=startEval(S,t);if(!e){wl=Math.max(wl,1);continue}if(e.lv){wl=Math.max(wl,e.lv);e.why.forEach(x=>{if(!why.includes(x))why.push(x)})}}
  if(!S)up(1,'Startwetter unbekannt');else if(wl)up(wl,'Bodenwetter am Startplatz: '+why.join(', '));
  const nightMs=Math.max(0,tE-r.ss);r.nightH=nightMs/36e5;
  if(nightMs>0){const mn=FAR.moonNight(r.ss,tE,(r.path[0].lat+r.end.lat)/2,(r.path[0].lon+r.end.lon)/2);r.moon=mn;
    if(mn.illum*100<P.moonMin||mn.upShare<0.5)up(1,'wenig Mondlicht ('+Math.round(mn.illum*100)+' %, '+Math.round(mn.upShare*100)+' % über Horizont)')}
  else up(1,'Landung noch vor Sonnenuntergang – keine Nachtfahrt');
  if(r.warns.length)up(1,r.warns.length+' Freigabezone(n): '+r.warns.slice(0,3).join(', '));
  if(r.mtn)up(1,'Landung im Hochgebirge – nichts Besseres gefunden');
  if(B.dist(r.site.lat,r.site.lon,BELP.lat,BELP.lon)<4)nm.push('Start im CTR Bern-Belp: Freigabe der Flugverkehrsleitung nötig');
  r.lv=lv;r.notes=nm;
}

async function runRegion(m){W.newAct&&W.newAct('runRegion');
  const st=FG[m];if(st.busy)return;st.busy=true;const JB=W.jobStart(st),ck=()=>W.jobLive(JB);st.sel=null;st.err='';st.res=null;st.msg='Lade Landesgrenzen und Windfeld …';(ck(),renderWeit());
  try{
    const GZ=await grenzen(),rings=GZ[m];if(!rings||!rings.length)throw new Error('Landesgrenze fehlt');
    const inside=(la,lo)=>rings.some(r=>B.pip(r,la,lo));
    const F=await fineField(m);if(m!=='ch')await ensureDemRegion('de'===m||'bw'===m?'de':'fr',st);
    await demEast();{const S1=wStart();if(S1)await alpAround(S1.lat,S1.lon)}const ens=await ensLoad(wGrid(),false,t=>{if(!JB.c){st.msg=t;renderWeit()}});let idx=null;if(m==='ch')idx=chIdx();else{st.msg='Lade Lufträume …';(ck(),renderWeit());await loadAirEU();idx=FG.gas.idx||null;const S1=wStart();if(S1)idx=await airIdxPlus(S1.lat,S1.lon,idx)}
    const P=SET.far,R0=rings[0];let a=90,b=-90,c=180,d=-180;for(const q of R0){a=Math.min(a,q[1]);b=Math.max(b,q[1]);c=Math.min(c,q[0]);d=Math.max(d,q[0])}
    /* Kandidaten-Startplätze: Raster ~10 km innerhalb der Grenze, nicht höher als die Vorgabe */
    /* grosse Länder: Raster so vergröbern, dass höchstens ~700 Kandidaten bleiben */
    let sy=0.09,sx=0.13,cand=[];for(let tries=0;tries<4;tries++){cand=[];for(let la=a+sy/2;la<b;la+=sy)for(let lo=c+sx/2;lo<d;lo+=sx)if(inside(la,lo)){const e=B.elev(la,lo);if(e==null||e<=P.cMaxElev)cand.push({lat:+la.toFixed(3),lon:+lo.toFixed(3),elev:e==null?450:e})}
      if(cand.length<=700)break;const f=Math.sqrt(cand.length/650);sy*=f;sx*=f}
    if(!cand.length)throw new Error('Keine Startplätze unter '+P.cMaxElev+' m gefunden.');
    if(P.regOwn)needStart();const OWN=P.regOwn?wStart():null;if(OWN&&!inside(OWN.lat,OWN.lon))throw new Error('Der Startplatz «'+OWN.n+'» liegt nicht innerhalb '+RNAME[m]+'.');
    if(OWN){try{await ensureDemAround(OWN.lat,OWN.lon,t=>{if(!JB.c){st.msg=t;renderWeit()}})}catch(e){}OWN.elev0=wStart().elev0;cand=[]}
    const now=Date.now(),cLat=(a+b)/2,cLon=(c+d)/2,jobs=[];
    for(let dd=0;dd<P.days;dd++){if(W.dayIn&&!W.dayIn(P,dd,B.zoneAt({lat:cLat,lon:cLon})))continue;const su=B.sunDay(now,dd,cLat,cLon),tEnd=su.set-P.sunBuf*60000-2*36e5;
      const FX=W.startFix&&W.startFix(P,dd,now,B.zoneAt({lat:cLat,lon:cLon}));for(let t=FX||Math.ceil((su.rise+20*60000)/36e5)*36e5;FX?t===FX:t<=tEnd;t=FX?t+1:t+(OWN?P.step:P.cStep)*60000){if(t<=now||t<F.tv0||t>=F.tv1)continue;
        if(OWN){jobs.push({p:{lat:OWN.lat,lon:OWN.lon,elev:OWN.elev0},t,tLand:su.set-P.sunBuf*60000});continue}
        /* Vorauswahl: wie weit trägt der Wind (ca. 800 m über Grund) bis zur Grenze? */
        const sc=cand.map(p=>{const w=B.windF(F,p.lat,p.lon,p.elev+800,t),sp=Math.hypot(w[0],w[1])*3.6,h=B.heading(w[0],w[1]);let run=0,q=[p.lat,p.lon];
          for(let k=0;k<300;k++){q=B.advance(q[0],q[1],Math.sin(h*B.R)*1000,Math.cos(h*B.R)*1000,3);if(!inside(q[0],q[1]))break;run+=3}
          return{p,score:Math.min(run,sp*P.maxH)}}).sort((x,y)=>y.score-x.score);
        const pick=[];for(const x of sc){if(pick.length>=P.cCand)break;if(pick.every(y=>B.dist(y.p.lat,y.p.lon,x.p.lat,x.p.lon)>25))pick.push(x)}
        for(const x of pick)jobs.push({p:x.p,t,tLand:su.set-P.sunBuf*60000})}}
    const res=[],POTR={};
    for(let i=0;i<jobs.length;i++){if(i%2===0){st.msg='Berechne Start '+(i+1)+' von '+jobs.length+' …';(ck(),renderWeit());(await yieldUI(),ck())}
      const j=jobs[i],pk=j.p.lat.toFixed(2)+'|'+j.p.lon.toFixed(2)+'|'+new Date(j.tLand).toISOString().slice(0,10);if(!POTR[pk]){try{POTR[pk]=FAR.hotPot(F,j.p.lat,j.p.lon,j.t,j.tLand+20*60000,{maxAlt:P.maxAlt,clr:P.clr,sunBuf:P.sunBuf,inside,res:0.25})}catch(_){POTR[pk]=null}}
      const r=FAR.longSim(F,j.p.lat,j.p.lon,j.p.elev,j.t,{climb:SET.th&&SET.th.mRateNo,maxH:W.hotMaxH(P.maxH),maxAlt:P.maxAlt,clr:P.clr,tLand:j.tLand+20*60000,sunBuf:P.sunBuf,idx,ens,K:50,inside,cloud:W.cloudOpt(),shear:W.shearLim(),pot:POTR[pk],fuel:fuelOpt(F)});lockAlp(r);
      r.i=i;r.site=OWN||{id:'p'+i,n:placeTxt(j.p.lat,j.p.lon),lat:j.p.lat,lon:j.p.lon,elev0:j.p.elev};res.push(r)}
    /* Startwetter für die besten Kandidaten (ein Abruf für alle) */
    const top=res.filter(r=>r.ok).sort((x,y)=>y.dist-x.dist).slice(0,40);
    if(top.length){st.msg='Prüfe Startwetter …';(ck(),renderWeit());
      try{const P0=B.parseOM(await W.om(B.urlSurface(top.map(r=>({lat:r.site.lat,lon:r.site.lon})))));top.forEach((r,k)=>{r.S=P0[k]||null})}catch(e){}}
    for(const r of res)judgeRegion(r,m);
    ck();st.res=res;st.msg='';
  }catch(e){if(JB.c){if(W.jobOf(st)===JB){st.msg='';renderWeit()}return}st.err=W.errText(e)}
  if(JB.c)return;st.busy=false;renderWeit();autoHero('#w-head');
}
function judgeRegion(r,m){
  const nm=[];let lv=0;const up=(l,x)=>{lv=Math.max(lv,l);nm.push(x)};
  if(!r.ok){r.lv=2;r.notes=[r.why+' (innerhalb '+RNAME[m]+')'];return}if(r.spWarn)up(1,B.spWarnTxt(r.spWarn));
  const e=r.S?B.evalHour(r.S,r.t0,SET.th):null;r.sv=e;
  if(e&&e.lv)up(e.lv,'Start: '+e.why.join(', '));if(!e)up(1,'Startwetter nicht geprüft');
  {const gs=B.gustSpan(r.S,r.t0,(r.land&&r.land.t)||(r.end&&r.end.t)||((r.t0||0)+(r.dur||0)),SET.th);if(gs){r.gs=gs;up(gs.lv,gs.txt)}}
  if(r.warns.length)up(1,r.warns.length+' Freigabezone(n): '+r.warns.slice(0,3).join(', '));
  if(r.mtn)up(1,'Landung im Hochgebirge – nichts Besseres gefunden');
  if(m!=='ch')nm.push('Lufträume aus der EU-Datei ('+(m==='fr'?'FR':'DE')+') – Stand prüfen');
  r.lv=lv;r.notes=nm;
}

/* ---------- Gasballon ---------- */
async function runGas(){W.newAct&&W.newAct('runGas');
  const st=FG.gas;if(st.busy)return;st.busy=true;const JB=W.jobStart(st),ck=()=>W.jobLive(JB);st.sel=null;st.err='';st.res=null;st.msg='Lade Windfeld Europa …';(ck(),renderGas());
  try{
    if(!FAR.LAND.j)throw new Error('Land/Meer-Daten (land.json) nicht geladen – Seite neu öffnen.');
    if((SET.gas.forbid||[]).includes('GB')&&!FAR.NOFLY){st.msg='Lade Red PZ …';(ck(),renderGas());await noflyLoad()}
    st.msg='Lade Lufträume Europa …';(ck(),renderGas());await loadAirEU();
    if(!st.F)st.F=await grid(GGRID,GPL,false);const F=st.F;
    /* feines Gelände (Höchstwerte m) um die gewählten Startplätze – weiter weg rechnet der Gasballon wie bisher */
    if(window.BWDEM&&BWDEM.mBox)try{st.msg='Lade Gelände …';(ck(),renderGas());const sel=new Set(SET.gas.sites||[]);for(const s of gSites().filter(x=>!sel.size||sel.has(x.id)).slice(0,4))await BWDEM.mBox(s.lat-2.5,s.lat+2.5,s.lon-3.5,s.lon+3.5,80)}catch(e){}
    if(!st.surf){st.msg='Lade Startwetter …';(ck(),renderGas());const P0=B.parseOM(await W.om(B.urlSurface(GSITES)));st.surf={};GSITES.forEach((s,i)=>{if(P0[i])st.surf[s.id]=P0[i]})}
    /* eigener Gas-Startplatz (auf der Karte gewählt, weltweit): Startwetter einmal je Ort nachladen */
    {const c=gSites().find(x=>x.id==='cust');if(c&&st.surfC!==c.lat+','+c.lon){st.surfC=c.lat+','+c.lon;try{const P1=B.parseOM(await W.om(B.urlSurface([c])));if(P1[0])st.surf.cust=P1[0];else delete st.surf.cust}catch(e){delete st.surf.cust}}}
    const G=SET.gas,now=Date.now(),jobs=[];
    /* Startzeiten automatisch je Startort: Sonnenuntergang, Nacht (Sonnenuntergang + 4 h) und Sonnenaufgang (30 min davor) */
    if(!G.slots||!G.slots.length)G.slots=['ss','night','sr'];
    for(const s of gSites().filter(x=>G.sites.includes(x.id)))for(let d=0;d<=G.days;d++){if(G.when==='day'&&d!==(+G.dayOff||0))continue;const su=B.sunDay(now,d,s.lat,s.lon,B.zoneAt(s)),q=900000,rd=t=>Math.round(t/q)*q;
      const FX=W.startFix&&W.startFix(G,d,now,(st.surf[s.id]||{}).tz||B.zoneAt(s)),cand=FX?[['fix',FX]]:[['ss',rd(su.set)],['night',rd(su.set+4*3600000)],['sr',rd(su.rise-30*60000)]];
      for(const[k,tl]of cand)if((k==='fix'||G.slots.includes(k))&&tl>now&&tl>=F.tv0&&tl<F.tv1-12*3600000&&tl<now+G.days*864e5)jobs.push({s,t:tl,slot:k})}
    jobs.sort((a,b)=>a.t-b.t);const res=[],POT={};
    for(let i=0;i<jobs.length;i++){const j=jobs[i];st.msg='Berechne '+j.s.n+' '+fDH(j.t)+' ('+(i+1)+' von '+jobs.length+') …';if(i%2===0){(ck(),renderGas());(await yieldUI(),ck())}
      if(!POT[j.s.id]){st.msg='Vorausschau für '+j.s.n+' …';(ck(),renderGas());(await yieldUI(),ck());const T=jobs.filter(q=>q.s.id===j.s.id).map(q=>q.t);POT[j.s.id]=await FAR.gasPotA(F,j.s.lat,j.s.lon,Math.min(...T),Math.min(F.tv1,Math.max(...T)+(+G.maxH||72)*36e5),G,G.maxFt||16000,ck,T.map(t=>({lat:j.s.lat,lon:j.s.lon,t})));renderGas()}
      let r=FAR.gasSim(F,j.s.lat,j.s.lon,j.t,G,{K:60,idx:st.idx,cloud:W.cloudOpt(),pot:globalThis.NOPOT?null:POT[j.s.id],goal:G.goal});
      try{if(gasBlocked(r)){st.msg='Fahrt endet an der Red PZ – prüfe Umfahrung West und Ost ('+j.s.n+' '+fDH(j.t)+') …';(ck(),renderGas());(await yieldUI(),ck());r=await gasTactics(F,j,r,POT,st,ck)}}catch(e){}
      r.i=i;r.site=j.s;r.slot=j.slot;r.we=isWeekend(j.t);judgeGas(r,st.surf[j.s.id]);res.push(r)}
    /* Wind am Landeort: ein Abruf für alle Fahrten, danach neu bewerten */
    {const okR=res.filter(r=>r.ok&&r.land);if(okR.length){st.msg='Prüfe Wind an der Landung …';(ck(),renderGas());
      try{const P0=B.parseOM(await W.om(B.urlSurface(okR.map(r=>({lat:+r.land.lat.toFixed(2),lon:+r.land.lon.toFixed(2)})))));ck();okR.forEach((r,k)=>{if(P0[k]){r.LS=P0[k];judgeGas(r,st.surf[r.site.id])}})}catch(e){if(JB.c)throw e}}}
    ck();st.res=res;st.sel=null;st.msg='';
  }catch(e){if(JB.c){if(W.jobOf(st)===JB){st.msg='';renderGas()}return}st.err=W.errText(e)}
  if(JB.c)return;st.busy=false;renderGas();autoHero('#g-head');
}
/* Endet die Fahrt am Sperrgebiet (Landung näher als 120 km, im Raum Kaliningrad / Ostgrenze)? Dann andere Taktiken rechnen:
   West = Kaliningrad über die Ostsee umfahren (Korridor nach Osten gesperrt), Ost = durch den Korridor zwischen Kaliningrad und der Ostgrenze (Abstand zur Grenze nur 4 km). */
function gasBlocked(r){if(!r||!r.ok||!FAR.NOFLY||!(SET.gas.forbid||[]).includes('GB'))return false;const nf=noFlyNear([r.land],120);return!!nf&&nf.km<120}
const TACT=[{id:'w',n:'westlich um Kaliningrad (über die Ostsee)',set:{walls:[[53.4,56.25,17.2,26.6]]}},{id:'e',n:'östlich an Kaliningrad vorbei (Korridor Suwałki–Litauen, an der engsten Stelle rund 45 km breit)',set:{nfBuf:4,walls:[[54.45,58.6,13.5,19.4]]},must:p=>p.some(q=>q.lat>=54&&q.lat<=55.7&&q.lon>=22.3&&q.lon<=25.5)}];
async function gasTactics(F,j,r0,POT,st,ck){const G=SET.gas,alts=[];let best=r0;
  for(const T of TACT){const Gs=Object.assign({},G,T.set),pk=j.s.id+'|'+T.id;if(!POT[pk]&&!globalThis.NOPOT)POT[pk]=await FAR.gasPotA(F,j.s.lat,j.s.lon,j.t,Math.min(F.tv1,j.t+(+G.maxH||72)*36e5),Gs,G.maxFt||16000,ck);
    if(POT[pk]&&POT[pk].warmA)await POT[pk].warmA([{lat:j.s.lat,lon:j.s.lon,t:j.t}],ck);
    const r=FAR.gasSim(F,j.s.lat,j.s.lon,j.t,Gs,{K:60,idx:st.idx,cloud:W.cloudOpt(),pot:globalThis.NOPOT?null:POT[pk],goal:G.goal});
    if(!r.ok||(T.must&&!T.must(r.path))){alts.push(T.n.split(' (')[0]+': keine Fahrt gefunden');continue}
    alts.push(T.n.split(' (')[0]+': '+Math.round(r.dist)+' km in '+Math.round(r.dur/36e5)+' h');if(gMet(r)>gMet(best)*1.03){best=r;best.tactic=T.n;best.tacId=T.id}}
  best.tacAlt='Fahrt endete an der Red PZ ('+Math.round(r0.dist)+' km). Umfahrungen geprüft – '+alts.join('; ');return best}
/* Wochenende: Start Freitag ab 15 Uhr bis Sonntag 15 Uhr (Ortszeit) – Fahrt fällt aufs Wochenende */
function isWeekend(t){const wd=B.zfmtC(t,{weekday:'short'}),h=parseInt(B.zfmtC(t,{hour:'2-digit',hourCycle:'h23'}),10);return(/^Fr/.test(wd)&&h>=15)||/^Sa/.test(wd)||(/^So/.test(wd)&&h<15)}
const SLOTN={ss:'Sonnenuntergang',night:'Nacht',sr:'Sonnenaufgang'};
const nDist=n=>{const e=n.path&&n.path[n.path.length-1];return e?B.dist(HASLE.lat,HASLE.lon,e.lat,e.lon):0};
const gMet=r=>SET.gas.goal==='dur'?(r.dur||0)/36e5:(r.dist||0);
const gasRank=(a,b)=>a.lv-b.lv||(b.ok-a.ok)||gMet(b)-gMet(a)||(b.dist||0)-(a.dist||0);
function localTime(ds,h){const g=Date.parse(ds+'T'+String(h).padStart(2,'0')+':00:00Z');const off=parseInt(B.zfmtC(g,{hour:'2-digit',hourCycle:'h23'}),10)-new Date(g).getUTCHours();return g-((off+24)%24)*3600000}
function judgeGas(r,S){
  const G=SET.gas,nm=[];let lv=0;const up=(l,x)=>{lv=Math.max(lv,l);nm.push(x)};
  if(S){const e=B.evalHour(S,r.t0,{wGo:G.launchWind,wNo:G.launchWind*1.3,gGo:G.launchGust,gNo:G.launchGust*1.3,pGo:0.2,pNo:1,visGo:5,visNo:2,capeGo:500,capeNo:800,spread:-99,nd:false});
    r.sv=e;if(e&&e.lv)up(e.lv,'Start: '+e.why.join(', '));if(!e)up(1,'Startwetter unbekannt')}else up(1,'Startwetter unbekannt');
  if(!r.ok){r.lv=2;r.notes=[r.why].concat(nm);return}
  const h=r.dur/3600000;if(h<G.minH)up(2,'nur '+h.toFixed(0)+' h');else if(h<G.goodH)up(1,h.toFixed(0)+' h (Ziel '+G.goodH+' h)');
  const mn=FAR.moonNight(r.t0,r.land.t,(r.path[0].lat+r.land.lat)/2,(r.path[0].lon+r.land.lon)/2);r.moon=mn;
  if(mn.nightH>0&&mn.illum*100<G.moonMin)up(1,'wenig Mond ('+Math.round(mn.illum*100)+' %)');
  if(r.mtn)up(1,'Landung im Hochgebirge – nichts Besseres gefunden');
  if(r.seaH)nm.push('Meer '+r.seaH.toFixed(1)+' h, danach noch '+r.leftH.toFixed(0)+' h Ballast');
  if(r.land.lon>=31||r.land.lat>=61.5||r.land.lon<=-9.5||r.land.lat<=38.5)up(1,'Windfeld endet – Fahrt evtl. länger möglich');
  if(FG.gas.idxAll){const al=airAlong(r),hd=al.filter(a=>a.inside&&a.sev==='hard'),wn=al.filter(a=>a.inside&&a.sev!=='hard');if(hd.length)up(2,'Klasse A/Verbot in Fahrhöhe: '+hd.map(a=>a.z.n).slice(0,2).join(', '));if(wn.length)nm.push(wn.length+' Lufträume in Fahrhöhe (Freigabe/Aktivierung)')}
  if(r.tactic)up(r.tacId==='e'?1:0,'Taktik: '+r.tactic);if(r.tacAlt)nm.push(r.tacAlt);
  const gbOn=(G.forbid||[]).includes('GB')&&FAR.NOFLY;if(gbOn){const nf=noFlyNear(r.path,150);r.nfKm=nf?nf.km:null;if(nf&&nf.km<60)up(1,'Red PZ in '+Math.round(nf.km)+' km – Abstand halten');}
  nm.push('Lufträume nur DE, FR, AT, NL, BE, PL, CZ, DK, CH, IT'+(gbOn?'':(G.forbid||[]).length?'; gesperrt und gemieden: '+G.forbid.filter(x=>x!=='GB').join(', ')+' (grobe Umrisse)':'; gesperrte Länder nicht geprüft'));
  /* Wind und Böen am Landeort zur Landezeit (r.LS = Bodenprognose des Landeorts, ein Abruf für alle Fahrten in runGas; David 29.12.2026).
     Massstab sind die eigenen Startgrenzen; über der Grenze gelb – nie rot, weil der Landeort Tage voraus nur ein Anhalt ist. Liegt die Landung hinter der Prognose: keine Aussage. */
  {const lw=r.LS?B.windAt(r.LS,r.land.t,{wGo:G.launchWind,wNo:1e9,gGo:G.launchGust,gNo:1e9}):null;r.lw=lw;if(lw&&lw.lv)up(1,'Landung: '+lw.what+' '+lw.val+' km/h (Prognose am Landeort)')}
  r.lv=lv;r.notes=nm;
}

/* ---------- Darstellung ---------- */
/* Landegebiet als Ort (Rangliste, Fahrtdetail): nicht das nächste Dorf, sondern ein bekannter Ort in der Nähe (Auftrag David 16.12.2026, «11 km N von Plauen» statt «… von Auerbach»).
   Kriterium: Entfernung × Grössenfaktor, der kleinste Wert gewinnt. Grösse aus den Kartendaten ohne Zusatzabruf: «need» (Zoomstufe, ab der die Karte den Ort zeigt –
   je kleiner, desto bedeutender: GeoNames/Natural Earth nach Einwohnern) bzw. Rang r (0 Grossstadt … 3 Dorf). Faktoren 0.3 / 0.5 / 0.8 / 1.0: ein Ort eine Klasse grösser
   darf also etwa 1,6- bis 2-mal so weit weg sein wie das Dorf. Nur Orte bis 50 km; «bei <Ort>» unter 3 km. */
const placeW=l=>l.need!=null?(l.need<=60?0.3:l.need<=150?0.5:l.need<=300?0.8:1):([0.3,0.5,0.8,1][l.r]||1);
function placeOf(labels,lat,lon){let b=null,bs=1e9,bd=0;for(const l of labels||[]){if(l.k!=='pl')continue;const d=B.dist(lat,lon,l.lat,l.lon);if(d>50)continue;const sc=Math.max(d,0.5)*placeW(l);if(sc<bs){bs=sc;b=l;bd=d}}return b?{l:b,d:bd}:null}
const placeTxt=(lat,lon)=>{const p=placeOf(MD.labels,lat,lon);return p?(p.d<3?'bei '+p.l.t:Math.round(p.d)+' km '+B.rose(B.bearing(p.l.lat,p.l.lon,lat,lon))+' von '+p.l.t):lat.toFixed(2)+'°N '+lon.toFixed(2)+'°E'};
const placeAt=(lat,lon)=>{const t=placeTxt(lat,lon);return /^bei /.test(t)?t:'bei '+t};window.BWF.placeAt=placeAt;window.BWF.placeTxt=placeTxt;window.BWF.placeOf=placeOf;
const dayKey=t=>B.zfmtC(t,{year:'numeric',month:'2-digit',day:'2-digit'});
/* ---------- Top 10: einheitliche Ergebnisliste in allen Reitern ---------- */
/* «Aufwind»: Weitfahrt ohne Gebirgsquerungs-Assistenz – führt die Linie durchs Hochgebirge (farcore hiMtn, mind. zwei Punkte in Folge),
   wird sie nicht als Ergebnis angeboten; Hinweis «Gebirgsüberquerung ist Teil von Höhenflug». Wetter-/Sicherheitswarnungen bleiben. */
const alpLock=()=>!!(window.BWK&&window.BWK.allowed&&!window.BWK.allowed('alpen'));
function mtnCross(path){let n=0;for(const q of path||[]){if(FAR.hiMtn&&FAR.hiMtn(q.lat,q.lon)){if(++n>=2)return true}else n=0}return false}
function lockAlp(r){if(r&&r.ok&&alpLock()&&mtnCross(r.path))r.alpLock=1;return r}
const goodR=r=>!!(r&&r.ok&&!r.adjOf&&!r.alpLock&&r.path&&r.path.length>1&&isFinite(r.dist)&&r.dist>0.5);
/* Rangliste: höchstens 2 Fenster je Tag und Startplatz (B.pickTop), weitere aufklappbar; Länge 10 bei einem Tag, je weiterem Tag +5, höchstens 30.
   o.all = alle gerechneten Fahrten (für die Zahl der abgefragten Tage). o.perDay:false (Gasballon) = wie bisher die besten 10. */
let T10=0;
/* G2-01/03: Fahrten, deren Startphase mit den vorhandenen (groben) Geländedaten nicht beurteilbar ist (Klassen b/c, r.nb) – eigener zugeklappter Block unter allen
   zulässigen Fahrten, nicht antippbar, nie vorausgewählt, grau statt grün. Zahlen: Gelände-Hülle, Bahnhöhe, Abstand, nötiges gegenüber eingestelltem Steigen. */
function nbBlock(all){const L=(all||[]).filter(r=>r&&r.nb).sort((a,b)=>a.t0-b.t0);if(!L.length)return'';
  const td=x=>'<td>'+x+'</td>',row=r=>{const f=r.nb,km=r.dist!=null?r.dist:r.dflown;return'<tr>'+td(r.site&&r.site.n?esc(r.site.n)+'<br>':'')+td(fDH(r.t0))+(f.cls==='g'?td('Gelände nur grob bekannt (Raster 0,25°)')+td('–')+td('–')+td('–')+td('–')+td('ab '+f.d.toFixed(0)+' km')+td('–'):td(f.r?(f.cls==='b'?'Gipfel im Korridor höher als die Bahn':'Abstand zum höchsten Punkt im Korridor zu klein')+' (±'+(f.r/1000).toFixed(f.r<1000?1:0)+' km)':f.cls==='b'?'unter der Gelände-Hülle':'Abstand nicht nachweisbar (Modellgelände)')+td(Math.round(f.T)+' m')+td(Math.round(f.M)+' m')+td(Math.round(f.al)+' m')+
    td(Math.round(f.al-f.T)+' m / '+Math.round(f.h-f.T)+' m')+td(f.d.toFixed(1)+' km')+td(Math.max(0,f.rate).toFixed(1)+' / '+f.climb.toFixed(1)+' m/s'))+td(km!=null&&isFinite(km)?Math.round(km)+' km':'–')+'</tr>'};
  return'<details class="card nbblk" style="border-left:4px solid #8a8a8a"><summary><b>'+(L.every(r=>r.nb.cls==='g')?'Mit den vorhandenen Geländedaten nicht beurteilbar':L.some(r=>r.nb.r)?'Startphase nicht beurteilbar – Bahn zu ungenau bekannt':'Startphase mit den vorhandenen Geländedaten nicht beurteilbar')+' ('+L.length+')</b></summary>'+
    '<div class="note">'+(L.some(r=>r.nb.r)?'Nicht zulässig: Das Gelände ist fein bekannt (30/90 m), aber die Bahn nicht – die Wettermodelle legen sie in den ersten 30 min nur auf den angegebenen Korridor fest, und darin liegt ein höherer Punkt als die Bahn oder der verlangte Abstand fehlt. Ob die Bahn frei ist, muss der Pilot selbst mit Karte und Gelände beurteilen.':'Nicht zulässig und nicht geprüft: Das eingebaute Gelände ist grob (geglättetes Modellgelände, Hülle aus ±2 km). Diese Fahrten liegen in den ersten 30 min über dem Modellgelände, aber unter der Gelände-Hülle oder ohne den verlangten Abstand. Ob die Bahn frei ist, muss der Pilot selbst mit Karte und Gelände beurteilen.')+'</div>'+
    '<div class="tw"><table class="top10"><tr><th>Startplatz</th><th>Start</th><th>Grund</th><th>'+(L.some(r=>r.nb.r)?'höchster Punkt im Korridor':'Gelände-Hülle')+'</th><th>Modellgelände</th><th>Bahn</th><th>Abstand / verlangt</th><th>nach</th><th>nötiges / eingestelltes Steigen</th><th>Strecke</th></tr>'+L.map(row).join('')+'</table></div></details>'}
function top10(o){const NB=nbBlock(o.all),V=o.rows.filter(o.valid||goodR),P=o.perDay===false?{list:V.slice(0,10).map(r=>({r,more:[]})),limit:10}:B.pickTop(V,{all:o.all});
  const hd='Top '+(o.perDay===false?10:Math.min(P.limit,Math.max(10,P.list.length)));
  if(!P.list.length)return'<div class="card"><h2>'+hd+(o.title?' – '+o.title:'')+'</h2><div class="box l2">Keine Fahrt mit gültiger Trajektorie und Landung gefunden. Andere Tage, Startzeiten oder Grenzen versuchen.'+(NB?' Ein Teil der Fahrten ist mit den vorhandenen Geländedaten nicht beurteilbar (unten).':'')+'</div></div>'+NB
  /* Spalten (spalten.js): Schlüssel je Spalte, Reihenfolge/Ausblenden/Breite aus den Einstellungen des Reiters (o.tab) */
  const X=o.tab&&window.BWCOL,C=X?X.arrange(o.tab,o.cols):o.cols.map(c=>Object.assign({hide:false,w:0},c));
  const row=(r,rk,x)=>'<tr class="clk"'+(x?' data-t10="'+x+'" hidden':'')+' '+o.attr(r)+' tabindex="0" role="button"><td class="c-rk"><span class="rk">'+rk+'</span></td>'+C.map(c=>X?X.td(c,c.f(r)):'<td data-h="'+esc(c.h)+'">'+c.f(r)+'</td>').join('')+'</tr>';
  let body='';P.list.forEach((e,k)=>{body+=row(e.r,k+1);if(e.more.length){const g='g'+(++T10);
    body+='<tr class="t10more"><td colspan="'+(C.length+1)+'"><button type="button" class="lnk" onclick="this.closest(\'table\').querySelectorAll(\'tr[data-t10=&quot;'+g+'&quot;]\').forEach(r=>r.hidden=!r.hidden)">+ '+e.more.length+' weitere Fenster an diesem Tag</button></td></tr>'+e.more.map(r=>row(r,'·',g)).join('')}});
  return'<div class="card top10c"><h2><span class="t10h">'+hd+(o.title?' – '+o.title:'')+'</span>'+(X?X.gear(o.tab):'')+'</h2>'+(X?X.panelIf(o.tab):'')+'<div class="tw"><table class="top10"'+(X?' data-coltab="'+esc(o.tab)+'"':'')+'><tr><th class="c-rk">#</th>'+C.map(c=>X?X.th(o.tab,c):'<th>'+c.h+'</th>').join('')+'</tr>'+body+'</table></div>'+
    '<div class="note">Zeile antippen für Details'+(o.rankTxt?' · Rang nach '+o.rankTxt:'')+(o.perDay===false?'':' · höchstens 2 Fenster je Tag und Startplatz')+'.</div>'+(o.note?'<div class="note">'+o.note+'</div>':'')+'</div>'+NB}
/* beste Fahrt nach dem Rechnen gleich auswählen (Karte, Profil, Details) */
const autoSel=(attr,v)=>setTimeout(()=>{try{const el=document.querySelector('['+attr+'="'+v+'"]');if(el&&el.click)el.click()}catch(e){}},30);
function autoHero(c){setTimeout(()=>{try{const el=document.querySelector(c+' .hero.clk');if(el&&el.click)el.click()}catch(e){}},30)}
/* Startzeit der gewählten Fahrt ändern (Wunsch David 13.12.): die ganze Rechnung des Reiters läuft mit genau dieser Startzeit (BW.withStart) – Startwetter, Gelände,
   Luftraum, Sonne und Ampel neu. Das Ergebnis hängt als «angepasst» (adjOf) hinter der Liste, die Rangliste bleibt unverändert; ohne zulässige Fahrt: Meldung, nichts ersetzt.
   RT[Detail-Container] = {go(x,t), reset(x)} je Reiter (Gasballon nicht). */
const RT={};
async function retimeIn(st,x,t,run,selFn,selOf){const old=(st.res||[]).filter(r=>!r.adjOf),base=x.adjOf||x,s0=selOf();await W.withStart(t,run);
  const nr=(st.res||[]).find(r=>r.t0===t&&(!base.site||!r.site||(r.site.id===base.site.id&&r.site.n===base.site.n))),err=st.err;st.res=old;st.err='';selFn(s0);
  if(!nr||!nr.ok){st.err='Startzeit '+fDH(t)+': '+String(nr?(nr.why||'keine zulässige Fahrt'):err||'nicht gerechnet – ausserhalb der geladenen Wetterdaten, vor jetzt oder ausserhalb des eingestellten Zeitraums').replace(/\.+$/,'')+'. Die gewählte Fahrt bleibt unverändert.';return null}
  nr.adjOf=base;nr.i=old.length;old.push(nr);selFn(nr.i);return nr}
function retimeReset(st,x,selFn){st.res=(st.res||[]).filter(r=>!r.adjOf);st.err='';selFn(x.adjOf?x.adjOf.i:null)}
const wSt=x=>[FG.weit,FG.night].concat(REG.map(m=>FG[m])).find(q=>q&&q.res&&q.res.includes(x)),wSel=(q,i)=>{if(q===FG.weit){FG.weit.sel=i;FG.rsel=null}else{const m=q===FG.night?'nacht':REG.find(k=>FG[k]===q);FG.rsel=i==null?null:m+'|'+i;FG.weit.sel=null}},
  wSelOf=q=>{if(q===FG.weit)return FG.weit.sel;const a=FG.rsel&&String(FG.rsel).split('|');return a?+a[1]:null};
RT['#w-detail']={go:async(x,t)=>{const q=wSt(x);if(!q)return;await retimeIn(q,x,t,()=>runMode(),i=>wSel(q,i),()=>wSelOf(q));renderWeit();autoHero('#w-head')},
  reset:x=>{const q=wSt(x);if(!q)return;retimeReset(q,x,i=>wSel(q,i));renderWeit();autoHero('#w-head')}};
window.BWF.RT=RT;window.BWF.demEast=()=>demEast();window.BWF.alpTiles=(...a)=>alpTiles(...a);window.BWF.alpAround=(a,b)=>alpAround(a,b);window.BWF.fineAlong=(l,y)=>fineAlong(l,y);window.BWF.ensLoad=(G,g,y)=>ensLoad(G,g,y);window.BWF.WGRID=WGRID;window.BWF.retimeIn=retimeIn;window.BWF.retimeReset=retimeReset;
window.BWF.top10=top10;window.BWF.nbBlock=nbBlock;window.BWF.autoHero=autoHero;window.BWF.goodR=goodR;window.BWF.mtnCross=mtnCross;window.BWF.alpLock=alpLock;
/* Paket bekannt: Weitfahrt neu zeichnen (ohne Gebirgsquerung-Programme, falls nicht im Paket) */
document.addEventListener('bm:me',()=>{try{renderWeit()}catch(e){}});window.BWF.autoSel=autoSel;
function matrix(rows,cols,cell){return'<div class="tw"><table class="mx"><tr><th></th>'+cols.map(c=>'<th>'+c.h+'</th>').join('')+'</tr>'+rows.map(r=>'<tr><th style="text-align:left">'+r.h+'</th>'+cols.map(c=>cell(r,c)).join('')+'</tr>').join('')+'</table></div>'}
function showPath(map,r,label,start,extra){
  if(!r||!r.path)return;const p=r.path.map(q=>Object.assign({},q));
  /* Sperrgebiet nur zeigen, wenn die Fahrt in die Nähe kommt */
  map.setOverlay({lines:[{pts:p,colorFn:q=>altColor(q.alt),width:3.4,label,t0:r.t0,kw:1}].concat(extra||[]),marks:[{lat:start.lat,lon:start.lon,label:'Start '+start.n.split(' (')[0]+' '+fHM(r.t0),color:'#18864b'},{lat:p[p.length-1].lat,lon:p[p.length-1].lon,label:'Landung '+fDH(p[p.length-1].t),color:'#c0392b',kind:'land'}]},window.boundsOf(p,0.3,0.2),'f'+label+r.t0);
}
function weitHtml(){
  const P=SET.far,st=FG.weit;
  const num=(k,l,s)=>'<label>'+l+'<input type="number" data-far="'+k+'"'+(k==='maxAlt'?' data-u="m"':'')+' step="'+s+'" value="'+P[k]+'"></label>';
  const S0=wStart();
  let h='';
  if(st.res){
    const okL=st.res.filter(goodR).sort((a,b)=>a.lv-b.lv||b.dist-a.dist),b0=okL[0];
    {const hf=()=>{const bB=b0,sl=st.sel!=null?st.res[st.sel]:null,hs=sl&&sl.ok&&sl.end?sl:bB,isB=hs===bB;let h='';if(hs)h+='<div class="hero l'+hs.lv+' clk" data-wi="'+hs.i+'" tabindex="0" role="button"><div class="big">'+lamp(hs.lv)+(isB?' Beste Weitfahrt: ':hs.adjOf?' Gewählte Weitfahrt (angepasst): ':' Gewählte Weitfahrt: ')+Math.round(hs.dist)+' km ab '+esc((hs.site||S0).n)+'</div><div class="note">Start '+fDH(hs.t0)+' · '+hm(hs.dur)+' · Landung '+fHM(hs.end.t)+' '+esc(placeAt(hs.end.lat,hs.end.lon))+' · Richtung '+B.rose(B.bearing((hs.site||S0).lat,(hs.site||S0).lon,hs.end.lat,hs.end.lon))+''+(isB?'':'<div class="note">Beste Fahrt: '+Math.round(bB.dist)+' km, Start '+fDH(bB.t0)+' – in der Liste antippen</div>')+'</div></div>';return h};FG.heroFn=FG.heroFn||{};FG.heroFn.weit=hf;h+='<div id="hero-weit" class="fl-res fl-hero">'+hf()+'</div>'}
    h+='<div class="fl-res fl-list">'+top10({all:st.res,title:'Weitfahrt ab '+((st.start||S0).n),rankTxt:'bestes Wetter, dann weiteste Strecke',rows:okL,attr:r=>'data-wi="'+r.i+'"',
      tab:'weit',cols:flCols(r=>(r.site||S0).n,'weit'),
      note:'Landung an Land bis '+P.sunBuf+' min vor Sonnenuntergang, Hochgebirge gemieden. Lufträume CH, IT, AT, DE, FR, NL, BE, PL, CZ, DK geprüft; Länder ohne Daten stehen in den Details.'})+'</div>';
  }
  return h;
}
function renderWeit(){const m=SET.far.mode||'weit',st=m==='weit'?FG.weit:m==='nacht'?FG.night:FG[m];return W.withTz?W.withTz(st&&st.tz||B.zoneAt(wStart()),renderWeit0):renderWeit0()}
function renderWeit0(){
  const el=$('#w-head');if(!el)return;migT();const m=SET.far.mode||'weit',P=SET.far,pr=m==='nacht'?(P.prog||'weit'):m,Z=window.BWSTEP,night=m==='nacht';
  const num=(k,l,s2)=>'<label>'+l+'<input type="number" data-far="'+k+'"'+(k==='maxAlt'?' data-u="m"':'')+' step="'+s2+'" value="'+P[k]+'"></label>';
  const st=m==='weit'?FG.weit:night?FG.night:FG[m];
  /* Startplatz zuoberst und in jedem Fall frei wählbar (Suche, Karte, eigene Plätze), darunter das Gebiet */
  const reg=isReg(m),own=!reg||!!P.regOwn;
  let s2=(reg?'<div class="grid2 stepgrid"><label>Suche<select data-fown="1"><option value="1"'+(own?' selected':'')+'>ab gewähltem Startplatz</option><option value="0"'+(own?'':' selected')+'>besten Startplatz suchen</option></select></label></div>':'')+
    (own?startSel():'')+
    '<div class="grid2 stepgrid"><label>Gebiet<select data-fprog="1">'+FPROG.map(x=>'<option value="'+x[0]+'"'+(x[0]===pr?' selected':'')+'>'+x[1]+'</option>').join('')+'</select></label>'+
    '</div>',s3='',run;const nSel='<label>Nachtfahrt<select data-fnight="1"><option value="0"'+(night?'':' selected')+'>nein</option><option value="1"'+(night?' selected':'')+'>ja – Start vor Sonnenuntergang</option></select></label>';
  if(night){
    s2+=('<div class="row" style="margin:6px 0"><b>Startplätze:</b>'+nSites().map(s=>'<label><input type="checkbox" data-nsite="'+s.id+'"'+(nOn().some(x=>x.id===s.id)?' checked':'')+'> '+esc(s.n)+'</label>').join('')+'</div>')+
      '<div class="row" style="margin:6px 0"><b>Start vor Sonnenuntergang:</b>'+[60,120,180].map(o=>'<label><input type="checkbox" data-noff="'+o+'"'+(P.nOff.includes(o)?' checked':'')+'> '+o+' min</label>').join('')+'</div>';
    s3='<div class="grid2 stepgrid">'+num('nMaxH','Fahrzeit max. (h)',0.5)+num('maxAlt','Max. Höhe (MSL)',100)+num('moonMin','Mond mind. (%)',5)+'</div><details class="more"><summary>Weitere Einstellungen</summary><div class="grid2">'+num('clr','Abstand Gelände (m)',50)+'</div></details>';
    run='<button id="w-run" class="pri"'+(st.busy?' disabled':'')+'>Nachtfahrten berechnen</button>'+(st.busy?W.stopBtn('w-stop'):'')}
  else if(m==='weit'){
    s3='<div class="grid2 stepgrid">'+num('maxH','Fahrzeit max. (h)',0.5)+num('maxAlt','Max. Höhe (MSL)',100)+num('sunBuf','Landung vor Sonnenuntergang (min)',5)+'</div><details class="more"><summary>Weitere Einstellungen</summary><div class="grid2">'+num('target','Mindestdistanz (km)',10)+num('minH','Fahrzeit mind. (h)',0.5)+num('clr','Abstand Gelände (m)',50)+'</div></details>';
    run='<button id="w-run" class="pri"'+(st.busy?' disabled':'')+'>Weitfahrten berechnen</button>'+(st.busy?W.stopBtn('w-stop'):'')}
  else{
    s2+='<div class="note">Ganze Fahrt innerhalb '+RNAME[m]+(own?'.':' – das Tool sucht den besten Startplatz.')+'</div>';
    s3='<div class="grid2 stepgrid">'+num('maxH','Fahrzeit max. (h)',0.5)+num('maxAlt','Max. Höhe (MSL)',100)+num('sunBuf','Landung vor Sonnenuntergang (min)',5)+'</div><details class="more"><summary>Weitere Einstellungen</summary><div class="grid2">'+num('clr','Abstand Gelände (m)',50)+(own?'':num('cMaxElev','Startplatz höchstens (m ü. M.)',50)+num('cStep','Startzeiten alle (min)',30)+num('cCand','Startplätze je Startzeit',1))+'</div></details>';
    run='<button id="w-run" class="pri"'+(st.busy?' disabled':'')+'>'+(own?'Weitfahrten berechnen':'Besten Startplatz suchen')+'</button>'+(st.busy?W.stopBtn('w-stop'):'')}
  let h='<div class="card fl-in">'+(Z?Z.wizard('weit',[['Ballon',Z.load('std')],['Startplatz',s2],['Eckdaten','<div class="grid2 stepgrid">'+nSel+'</div>'+s3],['Zeitraum',Z.when('far')]],run):s2+s3+run)+
    (window.BWNET&&window.BWNET.flight?window.BWNET.flight(st.msg,'weit'):'')+(st.err?W.errBox(st.err,'#w-run'):'')+'</div>';
  if(st.err&&st.res)h+='<div class="box l2 fl-res fl-hero">'+esc(st.err)+'</div>';
  h+=m==='weit'?weitHtml():progHtml(m);
  el.innerHTML=h;markSel();
}
/* Nachtfahrt / Weitfahrt innerhalb CH oder BW: Eingaben, bester Startplatz, Übersicht Tag, Tabelle */
function progHtml(m){
  const P=SET.far,st=m==='nacht'?FG.night:FG[m],K='w'+m,night=m==='nacht';
  const num=(k,l,s2)=>'<label>'+l+'<input type="number" data-far="'+k+'"'+(k==='maxAlt'?' data-u="m"':'')+' step="'+s2+'" value="'+P[k]+'"></label>';
  let h='';
  if(!st.res)return h;
  const dayT=[];st.res.forEach(r=>{if(!dayT.some(t=>dayKey(t)===dayKey(r.t0)))dayT.push(r.t0)});
  const sitesF=night?nSites().filter(s=>st.res.some(r=>r.site.id===s.id)):null;
  const okR=st.res.filter(goodR),rank=(a,b)=>a.lv-b.lv||(b.dist||0)-(a.dist||0),okS=okR.slice().sort(rank),best=okS[0];
  {const nL=st.res.filter(r=>r.alpLock).length;if(nL)h+='<div class="box l1 alplock fl-res fl-hero">Gebirgsüberquerung ist Teil von Höhenflug ('+nL+' '+(nL===1?'Fahrt':'Fahrten')+' über das Gebirge ausgeblendet). <a href="abo.html">Pakete</a></div>'}
  {const hf=()=>{const bB=best,rs=FG.rsel&&String(FG.rsel).split('|'),sl=rs&&rs[0]===m?st.res[+rs[1]]:null,hs=sl&&sl.ok&&sl.end&&sl.site?sl:bB,isB=hs===bB;let h='';if(hs)h+='<div class="hero l'+hs.lv+' clk" data-ri="'+m+'|'+hs.i+'" tabindex="0" role="button"><div class="big">'+lamp(hs.lv)+' '+(isB?(night?'Beste Nachtfahrt: ':hs.site.id==='cust'?'Beste Fahrt: ab ':'Bester Startplatz: '):hs.adjOf?'Gewählte Fahrt (angepasst): ':'Gewählte Fahrt: ')+esc(hs.site.n)+' – '+Math.round(hs.dist)+' km</div><div class="note">Start '+fDH(hs.t0)+(night?' ('+hs.off+' min vor Sonnenuntergang)':'')+' · '+hm(hs.dur)+' · Landung '+fDH(hs.end.t)+' '+esc(placeAt(hs.end.lat,hs.end.lon))+' · Richtung '+B.rose(B.bearing(hs.site.lat,hs.site.lon,hs.end.lat,hs.end.lon))+(hs.notes.length?'<br>'+esc(hs.notes.join(' · ')):'')+''+(isB?'':'<div class="note">Beste Fahrt: '+esc(bB.site.n)+', '+Math.round(bB.dist)+' km – in der Liste antippen</div>')+'</div></div>';return h};FG.heroFn=FG.heroFn||{};FG.heroFn.reg=hf;h+='<div id="hero-reg" class="fl-res fl-hero">'+hf()+'</div>'}
  h+='<div class="fl-res fl-list">'+top10({all:st.res,title:night?'Nachtfahrten':'Fahrten innerhalb '+RNAME[m],rankTxt:'bestes Wetter, dann weiteste Strecke',rows:okS,attr:r=>'data-ri="'+m+'|'+r.i+'"',
    tab:'weit',cols:flCols(r=>r.site.n,'weit',null,night?r=>r.off+' min vor Sonnenuntergang'+(r.moon?' · Mond '+Math.round(r.moon.illum*100)+' %':''):null,night?[{k:'moon',h:'Mond',f:r=>r.moon?Math.round(r.moon.illum*100)+' %':'<span class="note">–</span>'},{k:'sunoff',h:'vor Sonnenuntergang',f:r=>r.off!=null?r.off+' min':'<span class="note">–</span>'}]:null),
    note:night?'Start '+P.nOff.join(' / ')+' min vor Sonnenuntergang, höchstens '+P.nMaxH+' h. Berechtigung und Bewilligung selbst prüfen.':
      'Ganze Fahrt innerhalb '+RNAME[m]+', Landung bis '+P.sunBuf+' min vor Sonnenuntergang.'})+'</div>';
  return h;
}
function renderGas(){const st=FG.gas,q=st.res&&(st.sel!=null?st.res[st.sel]:st.res[0]);return B.zrun(B.zoneOf(q)||B.zoneAt(gSites().find(s=>(SET.gas.sites||[])[0]===s.id)),renderGas0)}
function renderGas0(){
  const el=$('#g-head'),G=SET.gas,st=FG.gas;if(!el)return;
  const num=(k,l,s)=>'<label>'+l+'<input type="number" data-gas="'+k+'"'+(k==='maxFt'?' data-u="ft"':'')+' step="'+s+'" value="'+G[k]+'"></label>';
  const Z=window.BWSTEP;
  const s2='<div class="row" style="margin-bottom:8px">'+gSites().map(s=>'<label><input type="checkbox" data-gsite="'+s.id+'"'+(G.sites.includes(s.id)?' checked':'')+'> '+esc(s.n)+'</label>').join('')+'</div>'+W.pickBox('gas')+
    '<div class="lblx">Startzeiten<span class="slots">'+Object.keys(SLOTN).map(k=>'<label class="slot"><input type="checkbox" data-gslot="'+k+'"'+((G.slots||[]).includes(k)?' checked':'')+'> '+SLOTN[k]+'</label>').join('')+'</span></div>';
  const s3='<div class="grid2 stepgrid"><label>Leistungsfahrt-Ziel<select data-ggoal="1"><option value="dist"'+(G.goal!=='dur'?' selected':'')+'>Strecke (weiteste)</option><option value="dur"'+(G.goal==='dur'?' selected':'')+'>Zeit (längste Dauer)</option></select></label>'+num('maxH','Fahrzeit max. (h)',1)+num('maxFt','Max. Höhe (ft)',500)+'</div>'+
    '<details class="more"><summary>Weitere Einstellungen</summary><div class="grid2">'+num('minH','Fahrzeit mind. (h)',1)+num('goodH','Fahrzeit Ziel (h)',1)+num('moonMin','Mond mind. (%)',5)+'</div></details>';
  const run='<button id="g-run" class="pri"'+(st.busy?' disabled':'')+'>Gasfahrten berechnen</button>'+(st.busy?W.stopBtn('g-stop'):'');
  let h='<div class="card fl-in">'+(Z?Z.wizard('gas',[['Ballon',Z.load('gas')],['Startplatz',s2],['Eckdaten',Z.load('gasb')+s3],['Zeitraum',Z.when('gas')]],run):s2+s3+run)+(window.BWNET&&window.BWNET.flight?window.BWNET.flight(st.msg,'gas'):'')+(st.err?W.errBox(st.err,'#g-run'):'')+'</div>';
  if(st.res){
    const gl=G.goal==='dur',okS=st.res.filter(r=>goodR(r)&&r.land).sort(gasRank),b0=okS[0];
    {const hf=()=>{const bB=b0,sl=st.sel!=null?st.res[st.sel]:null,hs=sl&&sl.ok&&sl.land?sl:bB,isB=hs===bB;let h='';if(hs)h+='<div class="hero l'+hs.lv+' clk" data-gi="'+hs.i+'" tabindex="0" role="button"><div class="big">'+lamp(hs.lv)+(isB?' Beste Leistungsfahrt – ':' Gewählte Fahrt – ')+(gl?'Zeit':'Strecke')+': '+esc(hs.site.n)+' – '+(gl?Math.round(hs.dur/36e5)+' h':Math.round(hs.dist)+' km')+'</div><div class="note">Start '+fDH(hs.t0)+' ('+SLOTN[hs.slot]+') · '+Math.round(hs.dist)+' km in '+Math.round(hs.dur/36e5)+' h · Landung '+fDH(hs.land.t)+' '+esc(placeAt(hs.land.lat,hs.land.lon))+(hs.notes.length?'<br>'+esc(hs.notes.join(' · ')):'')+''+(isB?'':'<div class="note">Beste Fahrt: '+esc(bB.site.n)+', '+Math.round(bB.dist)+' km – in der Liste antippen</div>')+'</div></div>';return h};FG.heroFn=FG.heroFn||{};FG.heroFn.gas=hf;h+='<div id="hero-gas" class="fl-res fl-hero">'+hf()+'</div>'}
    const FLx=window.BWFL;h+='<div class="fl-res fl-list">'+top10({perDay:false,title:'Gasfahrten',rankTxt:'bestes Wetter, dann '+(gl?'längste Dauer':'weiteste Strecke'),rows:okS,valid:r=>goodR(r)&&!!r.land,attr:r=>'data-gi="'+r.i+'"',
      tab:'gas',cols:rankCols({site:r=>r.site.n,t0:r=>r.t0,startT:r=>SLOTN[r.slot]+(r.we?' · Wochenende':''),end:r=>r.land,landDay:1,dist:r=>r.dist,dur:r=>r.dur,
        gasH:'Ballast reicht',gas:r=>gasBal(r,G),extra:gasExtra(G)}),
      note:'Landung an Land bis Ende der bürgerlichen Dämmerung, Hochgebirge gemieden. Nicht geprüft: Gewitter unterwegs. Wetterwerte im Reiter «Wetter».'})+'</div>';
  }
  if(st.err&&st.res)h+='<div class="box l2 fl-res fl-hero">'+esc(st.err)+'</div>';
  el.innerHTML=h;markSel();
}
/* ---------- Gasfahrt im Detail: Lufträume und Wetter entlang der Route, Vertikalprofil ---------- */
const FT=0.3048,WPL2=[1000,950,925,900,850,800,750,700,650,600,550,500,450,400,350,300];/* bis 300 hPa (rund 9 km): Fahrten bis FL 195 lagen über der obersten Stufe 500 hPa – die Höhen liessen sich darüber nicht durchgehen (David 29.12.2026) */
/* Lufträume Europa: kompakt gespeichert (Koordinaten ×1000, Differenzen), nach dem ersten Laden im Browser (IndexedDB)
   abgelegt und beim Öffnen der Seite im Hintergrund vorbereitet – der Gasballon-Tab muss nicht mehr warten. */
const AIRV='air-'+((typeof document!=='undefined'&&document.querySelector&&document.querySelector('meta[name=airv]'))||{}).content;
function idb(){return new Promise((ok,no)=>{try{const r=indexedDB.open('bw2',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);setTimeout(()=>no('timeout'),3000)}catch(e){no(e)}})}
async function idbGet(k){try{const db=await idb();return await new Promise(ok=>{const q=db.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>ok(q.result);q.onerror=()=>ok(null)})}catch(e){return null}}
async function idbSet(k,v){try{const db=await idb();const t=db.transaction('kv','readwrite');t.objectStore('kv').put(v,k)}catch(e){}}
function airDecode(j){
  if(j.enc!=='d1000')return j;
  for(const z of j.zones){const f=z.p,pts=[];let x=0,y=0,a=90,b=-90,c=180,d=-180;
    for(let i=0;i<f.length;i+=2){x+=f[i];y+=f[i+1];const lo=x/1000,la=y/1000;pts.push([lo,la]);if(la<a)a=la;if(la>b)b=la;if(lo<c)c=lo;if(lo>d)d=lo}
    z.pts=pts;z.b=[a,b,c,d];delete z.p}
  j.enc=null;return j;
}
function gasIdx(){const zs=FG.gas.air;if(!zs||!zs.length)return;const cat={A:'hard',P:'hard',R:'warn',MIL:'warn',CTR:'warn',TMA:'warn'};FG.gas.idx=B.buildIndex(B.prepZones(zs,cat,1,7000));
    FG.gas.idxAll=B.buildIndex(B.dabsAdd(zs).map(z=>Object.assign({},z,{bi:z.b})))}
async function loadAirEU(){
  if(FG.gas.air||FG.gas.airP)return FG.gas.airP;
  return FG.gas.airP=(async()=>{
    let j=null;const t0=Date.now();try{await(W.vecP&&W.vecP())}catch(e){}/* T-01: Ortsnamen Europa vor jeder EU-Rechnung */
    const c=await idbGet('airEU');if(c&&c.v===AIRV&&c.j)j=c.j;
    if(!j){j=airDecode(await fetch('airspace_eu.json').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}));idbSet('airEU',{v:AIRV,j})}
    await Promise.race([dabsLoad(),new Promise(r=>setTimeout(r,4000))]);/* aktive Sperrgebiete vor der ersten Rechnung kennen */
    FG.gas.air=j.zones;FG.gas.airInfo=j.quelle+', Stand '+j.stand;FG.gas.airMs=Date.now()-t0;MD.setAirEU&&MD.setAirEU(j.zones);
    gasIdx();
  })().catch(e=>{FG.gas.air=[];FG.gas.airErr=String(e&&e.message||e)});
}
/* T-01: kein Vorladen beim Start mehr – Reiter Weit/Alpen/Eco/Gas/Nachrechnen laden bei Bedarf (alps.js showTab), Rechnungen warten mit await loadAirEU() */
/* PF: Windfeld oder Druckspalte (p,lat,lon,t) → m für FL-Grenzen (C-01); ohne: Normatmosphäre ±300 m. lo/hi = ungünstigste Grenze entlang des Wegs */
function airAlong(r,PF){
  const idx=FG.gas.idxAll;if(!idx)return[];const L=new Map();PF=PF||FG.gas.F;
  r.path.forEach((p,i)=>{const z=p.ft*FT,g=B.elev(p.lat,p.lon)||200;
    for(const a of B.zonesAt(idx,p.lat,p.lon)){if(!B.pip(a.pts,p.lat,p.lon)||B.dabsOff(a,p.t))continue;const lo=B.zLim(a,false,g,PF,p.lat,p.lon,p.t),hi=B.zLim(a,true,g,PF,p.lat,p.lon,p.t),inside=z>=lo-30&&z<=hi+30;
      let e=L.get(a);if(!e)L.set(a,e={z:a,tIn:p.t,tOut:p.t,lo,hi,inside:false,px:{F:PF,lat:p.lat,lon:p.lon,t:p.t}});else{e.lo=Math.min(e.lo,lo);e.hi=Math.max(e.hi,hi)}e.tOut=p.t;if(inside)e.inside=true}});
  const sevOf=k=>k==='A'||k==='P'?'hard':k==='R'?'warn':'atc';
  return[...L.values()].filter(e=>e.lo<7000).map(e=>{const d=B.dabsNote(e.z,e.tIn,e.tOut);return Object.assign(e,{dabs:d,sev:d&&d.on?'warn':sevOf(e.z.k)})}).sort((a,b)=>a.tIn-b.tIn);
}
/* Detailansicht jeder gerechneten Fahrt: Wetter, Wolken, Inversionen, Wind auf Fahrhöhe und Lufträume entlang des Fahrwegs */
const DET={};Object.assign(window.BWF,{airGapHtml:r=>airGapHtml(r),placeTxt:(...a)=>placeTxt(...a),airAlong:(...a)=>airAlong(...a),profSvg:(...a)=>profSvg(...a),xlBar:()=>xlBar(),xlCls:()=>xlCls(),weitSt:()=>FG.weit,runWeit:()=>runWeit(),noflyLoad,noFlyNear,gasBlocked,gasTactics,ensureDemAround,ensureDemLocal,airGaps,ccAt,airWorldLoad,airIdxPlus,airZonesFor,demLocalSpec,dnBands,wGrid,WGRID_E,cloudRects,GGRID,GPL,WGRID,WPL,weitField,DETget:s=>DET[s],planSegs:(...a)=>planSegs(...a),strasiBlend:(...a)=>strasiBlend(...a),rmod:()=>RMOD});
function asRoute(x,title,kind,site){
  const t0=x.t0!=null?x.t0:x.t,p0=x.path||[];
  const path=p0.map(p=>({lat:p.lat,lon:p.lon,t:p.t!=null?p.t:t0+(p.min||0)*60000,ft:p.ft!=null?p.ft:(p.alt||0)/FT}));
  const e=path[path.length-1]||{t:t0};
  return{src:x,kind:kind||'hot',title,key:(kind||'hot')+'|'+title+'|'+t0,path,t0,land:{lat:e.lat,lon:e.lon,t:e.t},dist:x.dist!=null?x.dist:(x.dflown!=null?x.dflown:(path.length?B.dist(path[0].lat,path[0].lon,e.lat,e.lon):0)),site:site||x.site||{n:'Hasle'}};
}
function gasDetail(r){return routeDetail(Object.assign(r,{kind:'gas',key:'gas|'+r.i+'|'+r.t0,title:'Gasfahrt '+r.site.n+' · '+fDH(r.t0)+' → '+fDH(r.land.t)+' · '+Math.round(r.dist)+' km'}),'#g-detail')}
/* Wetter unterwegs als Grafik: Wind und Temperatur auf Fahrhöhe, Wolken auf Fahrhöhe, Gewitter/Regen */
function wxSvg(r,wx){const P=wx.filter(Boolean);if(P.length<2)return'';const Wd=Math.max(600,Math.min(940,(window.innerWidth||940)-40)),L=44,R=44,t0=P[0].p.t,t1=P[P.length-1].p.t,X=t=>L+(Wd-L-R)*(t-t0)/Math.max(1,t1-t0);
  const y0=26,hA=120,yC=y0+hA+22,hC=16,Hh=yC+2*hC+26,ws=P.map(w=>w.lb&&w.lb.ws!=null?w.lb.ws:null),T=P.map(w=>w.lb&&w.lb.T!=null?w.lb.T:null),wm=Math.max(40,Math.ceil(Math.max(...ws.filter(v=>v!=null),0)/20)*20),Tv=T.filter(v=>v!=null),tmn=Math.floor((Math.min(...Tv,0)-2)/5)*5,tmx=Math.ceil((Math.max(...Tv,0)+2)/5)*5;
  const YW=v=>y0+hA*(1-v/wm),YT=v=>y0+hA*(1-(v-tmn)/(tmx-tmn||1)),cw=(Wd-L-R)/P.length;
  let s='<svg viewBox="0 0 '+Wd+' '+Hh+'" class="chart" role="img" aria-label="Wetter unterwegs">';
  for(let v=0;v<=wm;v+=wm/4)s+='<line x1="'+L+'" x2="'+(Wd-R)+'" y1="'+YW(v)+'" y2="'+YW(v)+'" stroke="var(--line)" stroke-width=".6"/><text x="'+(L-5)+'" y="'+(YW(v)+4)+'" font-size="10.5" text-anchor="end" fill="var(--fg)">'+Math.round(v)+'</text>';
  for(const v of[tmn,(tmn+tmx)/2,tmx])s+='<text x="'+(Wd-R+5)+'" y="'+(YT(v)+4)+'" font-size="10.5" fill="#cf2e22">'+Math.round(v)+'°</text>';
  if(tmn<0&&tmx>0)s+='<line x1="'+L+'" x2="'+(Wd-R)+'" y1="'+YT(0)+'" y2="'+YT(0)+'" stroke="#1f77c9" stroke-width="1" stroke-dasharray="4 4"/><text x="'+(Wd-R-4)+'" y="'+(YT(0)-3)+'" font-size="10" text-anchor="end" fill="#1f77c9">0 °C</text>';
  s+='<text x="'+L+'" y="14" font-size="11" font-weight="700" fill="var(--fg)">Wind auf Fahrhöhe (km/h) <tspan fill="#cf2e22">· Temperatur auf Fahrhöhe ━</tspan></text>';
  const pl=(a,Y)=>P.map((w,i)=>a[i]==null?null:X(w.p.t).toFixed(1)+','+Y(a[i]).toFixed(1)).filter(Boolean).join(' ');
  s+='<polyline fill="none" stroke="#cf2e22" stroke-width="2" points="'+pl(T,YT)+'"/><polyline fill="none" stroke="var(--fg)" stroke-width="2.6" stroke-linejoin="round" points="'+pl(ws,YW)+'"/>';
  const stepA=Math.max(1,Math.ceil(P.length/14));
  P.forEach((w,i)=>{const x=X(w.p.t);if(ws[i]!=null){s+='<circle cx="'+x+'" cy="'+YW(ws[i])+'" r="3" fill="var(--fg)"><title>'+fDH(w.p.t)+': '+Math.round(ws[i])+' km/h aus '+B.rose(w.lb.wd)+(T[i]!=null?', '+T[i].toFixed(1)+' °C':'')+', '+Math.round(w.p.ft/100)*100+' ft</title></circle>';
      if(i%stepA===0)s+='<text x="'+x+'" y="'+(YW(ws[i])-8)+'" font-size="10.5" text-anchor="middle" fill="var(--fg)">'+Math.round(ws[i])+'</text><g transform="translate('+x+','+(y0+hA+11)+') rotate('+Math.round(w.lb.wd+180)+')"><path d="M0 6V-6M-3.5 -2 0 -6 3.5 -2" fill="none" stroke="var(--fg)" stroke-width="1.8" stroke-linecap="round"/></g>'}
    const cc=w.lb?(w.lb.cc||0):0,inC=w.lb&&((w.lb.cc||0)>=50||(w.lb.rh||0)>=97),st=w.cape>=800||(w.cape>=300&&w.pr>=0.5)?2:w.cape>=300||w.pr>=0.3?1:0,xc=L+cw*i;
    s+='<rect x="'+(xc+0.5)+'" y="'+yC+'" width="'+(cw-1)+'" height="'+(hC-1)+'" fill="rgba(var(--cloud),'+(cc/100*0.9).toFixed(2)+')" stroke="'+(inC?'var(--no)':'var(--line)')+'" stroke-width="'+(inC?1.6:0.4)+'"><title>Wolken auf Fahrhöhe '+Math.round(cc)+' %'+(inC?' – in Wolken':'')+'</title></rect>'+
      '<rect x="'+(xc+0.5)+'" y="'+(yC+hC)+'" width="'+(cw-1)+'" height="'+(hC-1)+'" fill="'+['rgba(24,134,75,.25)','rgba(224,165,44,.55)','rgba(207,46,34,.6)'][st]+'"><title>CAPE '+Math.round(w.cape||0)+(w.pr?', '+(+w.pr).toFixed(1)+' mm/h':'')+'</title></rect>'});
  s+='<text x="'+(L-5)+'" y="'+(yC+hC-4)+'" font-size="10.5" text-anchor="end" fill="var(--mut)">Wolken</text><text x="'+(L-5)+'" y="'+(yC+2*hC-4)+'" font-size="10.5" text-anchor="end" fill="var(--mut)">Gewitter</text>';
  const dur=(t1-t0)/36e5,st=(dur>30?6:dur>12?3:dur>5?1:0.5)*36e5;for(let t=Math.ceil(t0/st)*st;t<=t1;t+=st)s+='<line x1="'+X(t)+'" x2="'+X(t)+'" y1="'+y0+'" y2="'+(yC+2*hC)+'" stroke="var(--line)" stroke-width=".5"/><text x="'+X(t)+'" y="'+(Hh-8)+'" font-size="10.5" text-anchor="middle" fill="var(--mut)">'+(dur>20?fDH(t):fHM(t))+'</text>';
  {const lg='Pfeil = wohin der Wind auf Fahrhöhe weht. Wolken: grau = Bedeckung auf Fahrhöhe.',sf='Gewitter: grün ruhig, gelb möglich, rot wahrscheinlich. Roter Rand = in Wolken.';/* G2-17: Sicherheitslegende immer sichtbar, nur die Pfeil-Erklärung hinter «i» */return s+'</svg><div class="note">'+sf+'</div>'+(window.IB&&r.kind!=='gas'?IB(lg):'<div class="note">'+lg+'</div>')}}
/* Datenmenge: Wetter entlang der Fahrt (Heissluft) nur bis zum Tag des letzten Punkts. Die Zeitachse beginnt weiter heute 00 UTC (gleicher Index,
   omStale prüft weiter); gelesen wird je Punkt die nächste Stunde, mit 3 h Reserve liegt sie nie am Ende des kürzeren Felds. Gas bleibt bei 8 Tagen. */
function wxFd(pts,now){const d0=Math.floor((now||Date.now())/864e5)*864e5,t=Math.max(...pts.map(p=>p.t));return Math.min(8,Math.max(1,Math.ceil((t+3*36e5-d0)/864e5)))}
/* Druckspalte aus dem Wetter entlang der Fahrt (C-01): Höhe der Druckfläche p am nächsten Wetterpunkt (log-p linear, höchstens 1000 m über die Flächen hinaus) */
function wxPres(wx){const P=(wx||[]).filter(w=>w&&w.lev&&w.lev.length>=2);if(!P.length)return null;
  return(p,lat,lon,t)=>{let w=P[0];for(const q of P)if(Math.abs(q.p.t-t)<Math.abs(w.p.t-t))w=q;const L=w.lev.filter(l=>l.p&&l.z!=null).sort((a,b)=>b.p-a.p);if(L.length<2)return null;
    let j=0;while(j<L.length-2&&L[j+1].p>=p)j++;const a=L[j],b=L[j+1],z=a.z+(b.z-a.z)*(Math.log(p)-Math.log(a.p))/(Math.log(b.p)-Math.log(a.p));
    return z<L[0].z-1000||z>L[L.length-1].z+1000?null:z}}
async function routeDetail(r,sel){
  const el=$(sel);if(!el||!r||!r.path||r.path.length<2)return;
  if(DET[sel]&&DET[sel].key===r.key&&el.innerHTML)return;DET[sel]=r;
  el.innerHTML='<div class="card"><h2>'+esc(r.title||'Fahrt')+'</h2><div class="note">Lade Wetter und Lufträume entlang des Fahrwegs …</div></div>';
  await loadAirEU();
  const gas=r.kind==='gas',dur=(r.land.t-r.t0)/36e5,step=gas?3*36e5:(dur>4?36e5:dur>2?30*6e4:20*6e4),pts=[];
  for(const p of r.path)if(!pts.length||p.t-pts[pts.length-1].t>=step-1)pts.push(p);
  if(pts[pts.length-1]!==r.path[r.path.length-1])pts.push(r.path[r.path.length-1]);
  let wx=null,err='';
  try{const vars=['cape','precipitation','cloud_cover_low','cloud_cover_mid','cloud_cover_high','freezing_level_height','wind_speed_10m','wind_direction_10m','wind_gusts_10m','visibility','temperature_2m','pressure_msl'].concat(...WPL2.map(p=>['temperature_'+p+'hPa','relative_humidity_'+p+'hPa','cloud_cover_'+p+'hPa','geopotential_height_'+p+'hPa','wind_speed_'+p+'hPa','wind_direction_'+p+'hPa']));
    const j=await W.om('https://api.open-meteo.com/v1/forecast?'+B.qs({latitude:pts.map(p=>p.lat.toFixed(2)).join(','),longitude:pts.map(p=>p.lon.toFixed(2)).join(','),hourly:vars.join(','),forecast_days:gas?8:wxFd(pts),wind_speed_unit:'kmh',timezone:'GMT'}));
    const L=Array.isArray(j)?j:[j],nH=Math.max(1,Math.round(step/36e5));/* Stundenwerte Regen/Sicht je Abschnitt (Gas-Regeln C-13) */wx=pts.map((p,k)=>{const o=L[k];if(!o)return null;const t=o.hourly.time.map(s=>Date.parse(s+':00Z')),i=Math.max(0,Math.min(t.length-1,Math.round((p.t-t[0])/3600000))),H=o.hourly,g=(n)=>H[n]?H[n][i]:null;
      const lev=WPL2.map(q=>({p:q,z:g('geopotential_height_'+q+'hPa'),T:g('temperature_'+q+'hPa'),rh:g('relative_humidity_'+q+'hPa'),cc:g('cloud_cover_'+q+'hPa'),ws:g('wind_speed_'+q+'hPa'),wd:g('wind_direction_'+q+'hPa')})).filter(l=>l.z!=null&&l.T!=null&&l.z>(o.elevation||0)+20).sort((a,b)=>a.z-b.z);
      /* Inversionen: Temperatur steigt mit der Höhe. Aufeinanderfolgende Schichten zusammengefasst (Stärke = Temperatur oben − unten);
         Bodeninversion: unterste Druckfläche wärmer als 2 m über Grund (typisch nachts/morgens) */
      const inv=[];{const t2=g('temperature_2m'),el=o.elevation||0;if(t2!=null&&lev.length&&lev[0].T-t2>0.5)inv.push({lo:el,hi:lev[0].z,dT:lev[0].T-t2,Tlo:t2,Thi:lev[0].T,ground:true});
        let cur=null;for(let k2=1;k2<lev.length;k2++){const d=lev[k2].T-lev[k2-1].T;if(d>0.3){if(cur&&cur.hi===lev[k2-1].z){cur.hi=lev[k2].z;cur.Thi=lev[k2].T;cur.dT=cur.Thi-cur.Tlo}else{cur={lo:lev[k2-1].z,hi:lev[k2].z,dT:d,Tlo:lev[k2-1].T,Thi:lev[k2].T};inv.push(cur)}}else cur=null}}
      const zb=p.ft*FT;let lb=null;for(let k2=1;k2<lev.length;k2++)if(zb>=lev[k2-1].z&&zb<=lev[k2].z){const w=(zb-lev[k2-1].z)/(lev[k2].z-lev[k2-1].z),a=lev[k2-1],b=lev[k2];lb={T:a.T+(b.T-a.T)*w,rh:a.rh+(b.rh-a.rh)*w,cc:(a.cc||0)+((b.cc||0)-(a.cc||0))*w,ws:a.ws!=null&&b.ws!=null?a.ws+(b.ws-a.ws)*w:null,wd:(w<.5?a:b).wd}}
      if(!lb&&lev.length)lb=zb<lev[0].z?lev[0]:lev[lev.length-1];
      return{p,lev,inv,lb,cape:g('cape'),pr:g('precipitation'),prH:H.precipitation?H.precipitation.slice(i,i+nH):null,visH:H.visibility?H.visibility.slice(i,i+nH):null,cl:g('cloud_cover_low'),cm:g('cloud_cover_mid'),chh:g('cloud_cover_high'),fz:g('freezing_level_height'),w:g('wind_speed_10m'),wd10:g('wind_direction_10m'),gu:g('wind_gusts_10m'),vis:g('visibility'),t2:g('temperature_2m'),qnh:g('pressure_msl'),elev:o.elevation}})}
  catch(e){err=W.errText(e)}
  if(DET[sel]!==r)return;renderGasDetail(r,wx,airAlong(r,wxPres(wx)||undefined),err,el,sel);
  if(window.BWMET)try{window.BWMET.attach(r.src||r,(window.BWFL&&window.BWFL.wxEl(sel))||el)}catch(e){}
}
/* Höhe in ft gewählt (units.js): nur glatte ft – die Meterangabe in Klammern würde sonst zu «(2'986 ft)» umgerechnet (Meldung David 17.12.) */
const altFt=()=>!!(window.U&&window.U.unit&&window.U.unit('alt')==='ft');
const ftm=m=>m==null?'–':Math.round(m/FT/100)*100+' ft'+(altFt()?'':' ('+Math.round(m/10)*10+' m)');
/* Text für das Mouseover eines Luftraums: Name, Klasse/Art, Grenzen, zuständige Stelle mit Frequenz */
/* FL-Grenzen (C-01): «FL95 (heute ≈ 2'780 m / 9'120 ft)», gerechnet wird mit der Höhe aus dem Modelldruck und 100 m Marge (B.zLim); px={F,lat,lon,t} oder Druckspalte */
const flTxt=(z,hi,px)=>B.zLimFl?B.zLimFl(z,hi,px&&px.F,px&&px.lat,px&&px.lon,px&&px.t):null;
function airTip(z,lo,hi,a,px){const fF=flTxt(z,false,px),fC=flTxt(z,true,px);
  const dn=px&&px.t!=null?B.dabsNote(z,px.t):a&&a.tIn?B.dabsNote(z,a.tIn,a.tOut):null;
  const kind=dn?dn.txt:{A:'Klasse A – nicht befahrbar',P:'Sperrgebiet – nicht befahrbar',R:'Gefahren-/Beschränkungsgebiet – Aktivierung prüfen',MIL:'Militär / Mailand – meiden',CTR:'Kontrollzone – Freigabe nötig',TMA:'Nahkontrollbezirk – Freigabe nötig',E:'Luftraum E',Q:'Gefahrengebiet',MATZ:'Militärische Flugplatzzone'}[z.k]||z.ty;
  return'<b>'+esc(z.n)+'</b>'+(z.cc?' <span style="opacity:.7">'+esc(z.cc)+'</span>':'')+'<br>'+(z.cl&&z.cl!=='UNC'?'Klasse '+esc(z.cl)+' · ':'')+esc(z.ty||'')+' – '+esc(kind)+
    '<br>'+(fF?esc(fF):lo<=50?'Boden (GND)':ftm(lo)+(z.fa?' über Grund':''))+' bis '+(fC?esc(fC):hi>=90000?'unbegrenzt':ftm(hi))+(fF||fC?'<br><span style="opacity:.7">FL über den Luftdruck des Modells gerechnet, mit 100 m Marge'+(/\?/.test((fF||'')+(fC||''))?' (FL? = ältere Daten, vielleicht Flugfläche – vorsichtig gerechnet)':'')+'</span>':'')+
    (z.st||z.fq?'<br>Funk: <b>'+esc(z.st||'')+'</b> '+esc(z.fq||''):'<br><span style="opacity:.7">keine Frequenz in den Daten</span>')+
    (a&&a.tIn?'<br>'+fHM(a.tIn)+'–'+fHM(a.tOut)+(a.inside?' · <b>wird in Fahrhöhe durchfahren</b>':' · unter-/überfahren'):'');
}
/* Tag und Nacht im Profil: Nacht dunkel, Dämmerung (Sonne 0 bis −6°) halb, dazu Sonnenuntergang/-aufgang mit Uhrzeit */
function dnBands(P,Xt,y0,hh,ly){if(!P||P.length<2||!window.FAR||!FAR.sunElev)return'';const t0=P[0].t,t1=P[P.length-1].t;let k=0;
  const pos=t=>{while(k<P.length-2&&P[k+1].t<t)k++;return P[k]},st=e=>e>=0?'d':e>=-6?'tw':'n';
  const seg=[],mk=[];let cur=null,prev=null;
  for(let t=t0;t<=t1;t+=Math.max(60000,Math.round((t1-t0)/600))){const p=pos(t),e=FAR.sunElev(p.lat,p.lon,t),c=st(e);
    if(prev!=null){if(prev>=0&&e<0)mk.push({t,txt:'☾ SU '+fHM(t)});if(prev<0&&e>=0)mk.push({t,txt:'☀ SA '+fHM(t)})}prev=e;
    if(!cur||cur.c!==c){if(cur){cur.b=t;seg.push(cur)}cur={c,a:t}}}
  if(cur){cur.b=t1;seg.push(cur)}
  let s='';for(const g of seg)if(g.c!=='d')s+='<rect x="'+Xt(g.a).toFixed(1)+'" y="'+y0+'" width="'+Math.max(1,Xt(g.b)-Xt(g.a)).toFixed(1)+'" height="'+hh+'" fill="#1f2a44" opacity="'+(g.c==='n'?'.30':'.14')+'"><title>'+(g.c==='n'?'Nacht':'Dämmerung')+' '+fHM(g.a)+'–'+fHM(g.b)+'</title></rect>';
  /* Beschriftung rechts der Linie; liegt die Linie nahe am Ende des Profils, links davon (sonst ragt «☀ SA 07:00» aus dem Bild) */
  for(const m of mk){const x=Xt(m.t),lft=x+3+m.txt.length*6.6>Xt(t1);s+='<line x1="'+x.toFixed(1)+'" x2="'+x.toFixed(1)+'" y1="'+y0+'" y2="'+(y0+hh)+'" stroke="#e0a030" stroke-width="1.2" stroke-dasharray="3 3"/><text class="dnlbl" x="'+(lft?x-3:x+3).toFixed(1)+'" y="'+(ly!=null?ly:y0+12)+'"'+(lft?' text-anchor="end"':'')+' font-size="10.5" fill="#c07a10" font-weight="600">'+m.txt+'</text>'}
  return s}
/* ---------- Vertikalprofil mit schaltbaren Schichten (vorerst nur ausserhalb von dev./www. sichtbar, d. h. auf b-dev) ----------
   Jede Schicht ist im SVG mit data-xl markiert; die Knöpfe blenden sie über eine Klasse am Rahmen ein und aus – ohne neu zu rechnen. */
const XLAB=true;
const XL=[['places','Orte & Berge',1],['cloud','Wolken',1],['wind','Wind',1],['fz','0 °C',1],['temp','Temperatur',0],['ice','Vereisung',0],['shear','Scherung',0],['rain','Niederschlag',1],['inv','Inversion',1],['air','Luftraum',1],['terr','Gelände',1],['dn','Tag/Nacht',1]];
const xlOn=k=>{const o=SET.xl||{},d=XL.find(x=>x[0]===k);return o[k]!=null?!!o[k]:!!(d&&d[2])};
const xlCls=()=>XL.filter(x=>!xlOn(x[0])).map(x=>' xl-off-'+x[0]).join('');
function xlBar(){return'<div class="xlbar" role="group" aria-label="Schichten im Vertikalprofil">'+XL.map(x=>'<button type="button" class="xlb'+(xlOn(x[0])?' on':'')+'" data-xlt="'+x[0]+'" aria-pressed="'+(xlOn(x[0])?'true':'false')+'">'+x[1]+'</button>').join('')+'</div>'+
  '<style>.xlbar{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.xlb{font-size:12.5px;padding:5px 11px;border-radius:99px;border:1.5px solid rgba(0,139,210,.45);background:transparent;color:inherit;opacity:.6}.xlb.on{background:var(--b1w,var(--b1,#0072ad));border-color:var(--b1w,var(--b1,#0072ad));color:#fff;opacity:1}'+XL.map(x=>'.xl-off-'+x[0]+' [data-xl="'+x[0]+'"]{display:none}').join('')+'</style>'}
if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('[data-xlt]');if(!b)return;const k=b.dataset.xlt,on=!xlOn(k);SET.xl=SET.xl||{};SET.xl[k]=on;W.saveSet();
  document.querySelectorAll('[data-xlt="'+k+'"]').forEach(x=>{x.classList.toggle('on',on);x.setAttribute('aria-pressed',on?'true':'false')});document.querySelectorAll('.xlwrap').forEach(x=>x.classList.toggle('xl-off-'+k,!on))});
/* Windfiederung nach ICAO: Fahne zeigt in die Richtung, aus der der Wind kommt; halber Strich 5 kt, ganzer 10 kt, Dreieck 50 kt */
function barbG(x,y,dir,kmh,tip){let kt=Math.round(kmh/1.852/5)*5,b='',q=-11;if(kt<3)return'<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="2.600" fill="none" stroke="#12365f" stroke-width="1.100" data-tip="'+tip+'"/>';
  while(kt>=50){b+='<path d="M0 '+q+'l5 1.300-5 1.300z" fill="#12365f"/>';q+=3.2;kt-=50}while(kt>=10){b+='<path d="M0 '+q+'l5-1.700"/>';q+=2.2;kt-=10}if(kt>=5){if(q===-11)q+=2.2;b+='<path d="M0 '+q+'l2.600-.9"/>'}
  return'<g transform="translate('+x.toFixed(1)+' '+y.toFixed(1)+') rotate('+Math.round(dir)+')" fill="none" stroke="#12365f" stroke-width="1.150" stroke-linecap="round" data-tip="'+tip+'"><circle r="6" fill="#fff" fill-opacity="0" stroke="none"/><path d="M0 0v-11"/>'+b+'</g>'}
function xlExtra(wx,G){const{X,Y,hOf,hrs,top,Tp,ph}=G,C=wx.map((w,k)=>{if(!w)return null;const pv=wx[k-1],nx=wx[k+1],h=hOf(w.p.t);return{w,h,h0:pv?(hOf(pv.p.t)+h)/2:0,h1:nx?(h+hOf(nx.p.t))/2:hrs}}).filter(Boolean);if(!C.length)return'';
  const stepC=Math.max(1,Math.ceil(C.length/16)),inY=z=>z/FT<=top&&z/FT>=0;let wind='',temp='',ice='',shear='',rain='';
  C.forEach((c,k)=>{const lv=c.w.lev,xm=X((c.h0+c.h1)/2);
    if(k%stepC===0){let ly=1e9;for(const l of lv){if(l.ws==null||l.wd==null||!inY(l.z))continue;const y=Y(l.z/FT);if(ly-y<17)continue;ly=y;wind+=barbG(xm,y,l.wd,l.ws,esc('<b>Wind '+Math.round(l.ws)+' km/h ('+Math.round(l.ws/1.852)+' kt) aus '+B.rose(l.wd)+'</b><br>'+ftm(l.z)+' · '+fHM(c.w.p.t)))}
      let ty=1e9;for(const l of lv){if(!inY(l.z))continue;const y=Y(l.z/FT);if(ty-y<22)continue;ty=y;temp+='<text x="'+(xm+8).toFixed(1)+'" y="'+(y+3.5).toFixed(1)+'" font-size="9.5" fill="'+(l.T<=0?'#1f6fd1':'#b5451b')+'">'+(l.T>0?'+':'')+Math.round(l.T)+'°</text>'}}
    lv.forEach((l,j)=>{const a=j?(lv[j-1].z+l.z)/2:l.z-150,b=j<lv.length-1?(l.z+lv[j+1].z)/2:l.z+400,cc=l.cc!=null?l.cc:(l.rh>=97?80:0);if(!inY(a))return;const x0=X(c.h0),wd=Math.max(1,X(c.h1)-x0),y1=Y(Math.min(top,b/FT)),hh=Math.max(1,Y(a/FT)-y1);
      if(cc>=50&&l.T<=0&&l.T>=-15)ice+='<rect x="'+x0+'" y="'+y1+'" width="'+wd+'" height="'+hh+'" fill="url(#xlice)" stroke="#0aa5c0" stroke-width=".8" data-tip="'+esc('<b>Vereisung möglich</b><br>Wolken '+Math.round(cc)+' %, '+l.T.toFixed(0)+' °C<br>'+ftm(a)+' – '+ftm(b))+'"/>';
      if(j&&l.ws!=null&&lv[j-1].ws!=null){const p=lv[j-1],R=Math.PI/180,du=l.ws*Math.sin(l.wd*R)-p.ws*Math.sin(p.wd*R),dv=l.ws*Math.cos(l.wd*R)-p.ws*Math.cos(p.wd*R),dz=Math.max(50,l.z-p.z),sh=Math.hypot(du,dv)/dz*100;
        if(sh>=4&&inY(l.z)){const ym=Y((p.z+l.z)/2/FT),st=sh>=8;shear+='<path d="M'+(x0+2)+' '+ym+' q'+(wd/8)+' -5 '+(wd/4)+' 0 t'+(wd/4)+' 0 t'+(wd/4)+' 0 t'+(wd/4-4)+' 0" fill="none" stroke="'+(st?'#d93025':'#e67e22')+'" stroke-width="'+(st?2.2:1.5)+'" data-tip="'+esc('<b>Windscherung '+sh.toFixed(1)+' km/h je 100 m</b>'+(st?' – stark':'')+'<br>'+ftm(p.z)+' – '+ftm(l.z))+'"/>'}}});
    if(c.w.pr>=0.1){const sn=c.w.t2!=null&&c.w.t2<=0.5,n=c.w.pr>=1?3:c.w.pr>=0.3?2:1,g=c.w.elev!=null?c.w.elev:0,y=Math.min(Tp+ph-6,Y(g/FT)-8);for(let i=0;i<n;i++){const x=xm+(i-(n-1)/2)*9;rain+=sn?'<text x="'+x.toFixed(1)+'" y="'+(y+4)+'" text-anchor="middle" font-size="13" fill="#1f6fd1" data-tip="'+esc('<b>Schnee</b> '+c.w.pr.toFixed(1)+' mm/h')+'">✱</text>':'<circle cx="'+x.toFixed(1)+'" cy="'+y+'" r="2.800" fill="#1f6fd1" data-tip="'+esc('<b>Regen</b> '+c.w.pr.toFixed(1)+' mm/h')+'"/>'}}});
  /* Isothermen −20, −10, +10 °C: je Spalte die Höhe, in der die Temperatur den Wert kreuzt */
  for(const tv of[10,-10,-20]){const pts=[];C.forEach(c=>{const lv=c.w.lev;for(let j=1;j<lv.length;j++){const a=lv[j-1],b=lv[j];if((a.T-tv)*(b.T-tv)<=0&&a.T!==b.T){const z=a.z+(b.z-a.z)*(a.T-tv)/(a.T-b.T);if(inY(z))pts.push([X(c.h),Y(z/FT)]);break}}});
    if(pts.length>1)temp+='<polyline fill="none" stroke="'+(tv>0?'#b5451b':'#1f6fd1')+'" stroke-width="1.100" stroke-dasharray="2 3" points="'+pts.map(q=>q[0].toFixed(1)+','+q[1].toFixed(1)).join(' ')+'"/><text x="'+(pts[pts.length-1][0]-4).toFixed(1)+'" y="'+(pts[pts.length-1][1]-3).toFixed(1)+'" text-anchor="end" font-size="10" font-weight="600" fill="'+(tv>0?'#b5451b':'#1f6fd1')+'">'+(tv>0?'+':'')+tv+' °C</text>'}
  return'<defs><pattern id="xlice" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#0aa5c0" fill-opacity=".10"/><line x1="0" y1="0" x2="0" y2="7" stroke="#0aa5c0" stroke-width="1.600" stroke-opacity=".7"/></pattern></defs>'+
    '<g data-xl="ice">'+ice+'</g><g data-xl="temp">'+temp+'</g><g data-xl="shear">'+shear+'</g><g data-xl="rain">'+rain+'</g><g data-xl="wind">'+wind+'</g>'}
/* Gasballon: Ballast grob beim Durchsteigen einer Inversion – die Luft wird um dT wärmer und damit leichter, das Gas zieht verzögert nach;
   Auftriebsverlust ≈ Gesamtmasse × dT / T (Kelvin) */
function invBal(dT,Tlo){try{const G=Object.assign({},FAR.GAS0,SET.gas),M=FAR.mass0?FAR.mass0(G):900;return Math.max(1,Math.round(FAR.invBal(M,dT,Tlo)))}catch(e){return Math.max(1,Math.round(900*dT/273))}}
/* Geländefarbe (David 27.12.2026: «kein Braun, einfach die Baumgrenze nehmen und ab dort grau»): unter der Baumgrenze grün, darüber grau, klare Kante.
   Ein Wert für alle: 2000 m (Alpennordseite etwa 1800 m, Zentralalpen und Pyrenäen etwa 2200 m) – nur Darstellung, keine Rechnung. */
const BAUMG=2000,GRUEN='#8ab857',GRAU='#77797f';
/* Felsen über der Baumgrenze andeuten (David 27.12.2026: «gerne schroff Felsen andeuten»): kantige Facetten vom Grat abwärts, ansteigende Seite hell, abfallende dunkel, dazu Risse.
   Fest aus der Lage gewürfelt (kein Zufall je Aufruf), zugeschnitten auf das Gelände über yB. */
function rockSvg(S,X,Y,yB,clip){const R=[],rn=k=>{const v=Math.sin(k*127.1+311.7)*43758.5453;return v-Math.floor(v)};let last=-1e9;
  for(const q of S){const x=X(q.h);if(x-last<7&&q!==S[S.length-1])continue;last=x;R.push([x,Y(q.g/FT)])}
  let li='',da='',cr='';const f=v=>v.toFixed(1);
  for(let i=1;i<R.length;i++){const a=R[i-1],b=R[i];if(Math.min(a[1],b[1])>=yB)continue;const k=Math.round(a[0]*3),up=b[1]<=a[1],t=up?b:a,H=Math.max(4,yB-t[1]),d1=H*(.35+.55*rn(k)),d2=H*(.2+.45*rn(k+1)),sx=(up?-1:1)*(3+7*rn(k+2));
    const m=[t[0]+sx,t[1]+d1],n=[(a[0]+b[0])/2+(rn(k+3)-.5)*5,Math.max(a[1],b[1])+d2],tri='M'+f(a[0])+' '+f(a[1])+'L'+f(b[0])+' '+f(b[1])+'L'+f(n[0])+' '+f(n[1])+'L'+f(m[0])+' '+f(m[1])+'z';if(up)li+=tri;else da+=tri;
    if(rn(k+4)>.45){const y0=t[1]+H*(.25+.4*rn(k+5)),x0=t[0]+(rn(k+6)-.5)*10,l=H*(.12+.22*rn(k+7));cr+='M'+f(x0)+' '+f(y0)+'l'+f(3*(rn(k+8)-.5)+2)+' '+f(l*.5)+'l'+f(-4*rn(k+9))+' '+f(l*.5)}}
  if(!li&&!da)return'';
  return'<g class="prock" data-xl="terr" clip-path="url(#'+clip+')" pointer-events="none"><path d="'+li+'" fill="#b4b7be" fill-opacity=".75"/><path d="'+da+'" fill="#3f4249" fill-opacity=".62"/><path d="'+cr+'" fill="none" stroke="#2c2e33" stroke-opacity=".6" stroke-width="1" stroke-linejoin="bevel"/></g>'}
/* Gelände unter der Fahrt, fein abgetastet (alle ~1,5 km), mit Orten, Bergen und Pässen entlang des Weges und einer Kilometerachse */
function profTerrain(r,X,Y,hOf,hrs,Hh,Bt,Tp,ph){
  const p=r.path,cum=[0];for(let i=1;i<p.length;i++)cum.push(cum[i-1]+B.dist(p[i-1].lat,p[i-1].lon,p[i].lat,p[i].lon));
  const tot=cum[cum.length-1];if(!(tot>0.5))return{terr:'',places:'',km:''};
  const at=k=>{let i=1;while(i<cum.length-1&&cum[i]<k)i++;const a=p[i-1],b=p[i],d=cum[i]-cum[i-1]||1e-9,f=clamp((k-cum[i-1])/d,0,1),tt=a.t+(b.t-a.t)*f;return{lat:a.lat+(b.lat-a.lat)*f,lon:a.lon+(b.lon-a.lon)*f,h:hOf(tt),t:tt}};
  /* Feines Gelände (viewfinderpanoramas.org, 30/90 m; demv.js lädt die Teilstücke entlang des Wegs nach): Gelände alle ~120 m, Hülle = höchster Punkt im Korridor ±HULL_M um den Fahrweg.
     Wo es fehlt (noch nicht geladen, offline, ausserhalb), wie bisher: eingebautes Raster und Hülle terrMax (±2 Zellen, 3–4 km). */
  if(r.kind!=='gas'&&window.BWDEM&&BWDEM.want)BWDEM.want(p);/* Gasballon: Fahrten über Hunderte km in der Höhe – kein Nachladen */
  const fv=!!(B.vfVal&&B.DEM&&B.DEM.vf&&B.DEM.vf.size&&p.some(q=>B.vfVal(q.lat,q.lon)!=null));const rOf=frOf(r);
  const NS=fv?Math.min(1500,Math.max(40,Math.round(tot/0.12))):Math.min(420,Math.max(40,Math.round(tot/1.5))),S=[];let nf=0;
  for(let s=0;s<=NS;s++){const q=at(tot*s/NS);q.k=tot*s/NS;const f=fv?B.vfVal(q.lat,q.lon):null,hc=f!=null?B.hullC(q.lat,q.lon,HULL_M):null;if(hc!=null)nf++;
    q.g=f!=null?f:(B.elev(q.lat,q.lon,false)||0);q.m=hc!=null?hc:B.terrMax?(B.terrMax(q.lat,q.lon)||q.g):q.g;
    /* Korridor der Fahrtsuche (Modellstreuung, Pfad .fr) breiter als ±HULL_M: Hülle aus den Höchstwert-Kacheln – so sieht man, womit die Suche gerechnet hat */
    if(rOf&&hc!=null){const rr=rOf(q.t);if(rr>HULL_M){const F=B.fcHull(q.lat,q.lon,rr);if(F!=null&&F>q.m){q.m=F;q.w=rr}}}S.push(q)}
  const fine=nf>=S.length*0.5,base=Tp+ph,pt=(q,v)=>X(q.h).toFixed(1)+','+Y(v/FT).toFixed(1);
  /* Gelände-Hülle (B.terrMax: höchster Punkt im Umkreis von 1–2 Rasterzellen, beim Modellgelände plus halbe Reliefspanne) – damit prüft die Fahrtsuche den Geländeabstand.
     Sie ist NICHT das Gelände unter dem Fahrweg: schraffiert und gestrichelt, damit sie nicht wie ein zweites Gelände aussieht (Meldung David 17.12.: «Was ist hier los mit dem Gelände») */
  /* Farben und Schraffur gehören zu diesem Teilbild und haben eigene Kennungen: beim Nachladen des feinen Geländes wird nur es neu gezeichnet – mit den Kennungen des ganzen Bilds
     blieb die Fläche dann ohne Füllung (Meldung David 27.12.2026) */
  const gid=++PSN,gx0=X(S[0].h),gx1=X(S[S.length-1].h);
  const terr='<defs><linearGradient id="bmTerr-'+gid+'" gradientUnits="userSpaceOnUse" x1="0" y1="'+Tp+'" x2="0" y2="'+base+'">'+(o=>'<stop offset="0" stop-color="'+GRAU+'"/><stop offset="'+o+'" stop-color="'+GRAU+'"/><stop offset="'+o+'" stop-color="'+GRUEN+'"/><stop offset="1" stop-color="'+GRUEN+'"/>')(clamp((Y(BAUMG/FT)-Tp)/((base-Tp)||1),0,1).toFixed(4))+'</linearGradient><linearGradient id="bmTsh-'+gid+'" gradientUnits="userSpaceOnUse" x1="0" y1="'+Tp+'" x2="0" y2="'+base+'"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".6" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#1d2a14" stop-opacity=".22"/></linearGradient>'+
    '<pattern id="bmHull-'+gid+'" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#58763f" fill-opacity=".10"/><line x1="0" y1="0" x2="0" y2="7" stroke="#4c6b2f" stroke-width="1.400" stroke-opacity=".55"/></pattern></defs>'+
    '<polygon class="phull" data-xl="terr" points="'+X(S[0].h).toFixed(1)+','+base+' '+S.map(q=>pt(q,Math.max(q.g,q.m))).join(' ')+' '+X(S[S.length-1].h).toFixed(1)+','+base+'" fill="url(#bmHull-'+gid+')" stroke="#3f5f27" stroke-width="1" stroke-dasharray="4 3" stroke-opacity=".8"><title>'+(fine?'Gelände-Hülle: höchster Punkt im Korridor '+(S.some(q=>q.w)?'±'+HULL_M+' m bis ±'+(Math.max(...S.map(q=>q.w||0))/1000).toFixed(1).replace('.',',')+' km (Breite aus der Modellstreuung)':'±'+HULL_M+' m')+' um den Fahrweg (feine Höhendaten)':'Gelände-Hülle: höchster Punkt im Umkreis von etwa 3–4 km (mit Zuschlag)')+' – nicht das Gelände unter dem Fahrweg</title></polygon>'+
    ((pg,yB)=>'<defs><clipPath id="bmRock-'+gid+'"><polygon points="'+pg+'"/></clipPath><clipPath id="bmRockT-'+gid+'" clip-path="url(#bmRock-'+gid+')"><rect x="0" y="0" width="2000" height="'+yB.toFixed(1)+'"/></clipPath></defs><polygon class="pterr" data-xl="terr" points="'+pg+'" fill="url(#bmTerr-'+gid+')"><title>Gelände unter dem Fahrweg</title></polygon>'+
    rockSvg(S,X,Y,yB,'bmRockT-'+gid)+'<polygon data-xl="terr" points="'+pg+'" fill="url(#bmTsh-'+gid+')" stroke="#33342b" stroke-width="1.300" pointer-events="none"/>')(gx0.toFixed(1)+','+base+' '+S.map(q=>pt(q,q.g)).join(' ')+' '+gx1.toFixed(1)+','+base,clamp(Y(BAUMG/FT),Tp,base));
  let a=90,b=-90,c=180,d=-180;for(const q of S){a=Math.min(a,q.lat);b=Math.max(b,q.lat);c=Math.min(c,q.lon);d=Math.max(d,q.lon)}
  const cand=[];for(const l of (MD&&MD.labels)||[]){if(l.k!=='pl'&&l.k!=='peak'&&l.k!=='pass'&&l.k!=='apt')continue;if(l.lat<a-0.1||l.lat>b+0.1||l.lon<c-0.15||l.lon>d+0.15)continue;
    const lim=l.k==='pl'?(l.r<=1?4:l.r<=2?2.5:1.5):l.k==='apt'?3:6;let bd=1e9,bq=null;for(const q of S){const dd=B.dist(l.lat,l.lon,q.lat,q.lon);if(dd<bd){bd=dd;bq=q}}
    if(bd>lim)continue;const el=+((/(\d{3,4})\s*$/.exec(l.t)||[])[1]||0);cand.push({l,q:bq,bd,pri:l.k==='peak'?100+el/50:l.k==='pass'?60:l.k==='apt'?70:50-(l.r||0)*8-bd})}
  cand.sort((x,y)=>y.pri-x.pri);const used=[],out=[];
  /* Schild mittig über dem Ort, am Anfang und Ende des Profils aber ganz im Bild (z. B. Landeort «Igoumenítsa» ganz rechts) */
  for(const o of cand){if(out.length>=22)break;const x=X(o.q.h),w=o.l.t.length*5.6+10,tw=(o.l.t.length+(o.l.k==='peak'||o.l.k==='pass'?2:0))*6.4+8,cx=Math.min(Math.max(x,X(0)+tw/2),X(hrs)-tw/2);if(used.some(u=>cx+w/2>u[0]&&cx-w/2<u[1]))continue;used.push([cx-w/2,cx+w/2]);out.push(Object.assign(o,{x,cx,w}))}
  let places='';for(const o of out){const g=B.elev(o.l.lat,o.l.lon,false),gy=Y((g!=null?g:o.q.g)/FT),pk=o.l.k==='peak'||o.l.k==='pass',col=pk?'#6b3f12':o.l.k==='apt'?'#4a2c8f':'#1b2733';
    places+='<g data-xl="places" pointer-events="none"><circle cx="'+o.x.toFixed(1)+'" cy="'+gy.toFixed(1)+'" r="'+(pk?3.4:2.8)+'" fill="'+(pk?'#7a4a1a':'#3b2a1a')+'" stroke="#fff" stroke-width="1"/>'+
      '<text x="'+o.cx.toFixed(1)+'" y="'+(gy-7).toFixed(1)+'" text-anchor="middle" font-size="11" font-weight="'+(pk?600:500)+'" fill="'+col+'" stroke="#fff" stroke-width="3" paint-order="stroke" stroke-linejoin="round">'+esc((pk?'▲ ':'')+o.l.t)+'</text></g>'}
  const st=tot>600?100:tot>300?50:tot>120?20:tot>50?10:5;let km='';for(let k=0;k<=tot+1e-6;k+=st){const x=X(at(k).h);km+='<line x1="'+x.toFixed(1)+'" x2="'+x.toFixed(1)+'" y1="'+(Hh-Bt+30)+'" y2="'+(Hh-Bt+35)+'" stroke="#6b7684"/><text class="pkm" x="'+x.toFixed(1)+'" y="'+(Hh-Bt+46)+'" text-anchor="middle" font-size="11" fill="#4a5563">'+k+' km</text>'}
  return{terr,places,km,S,fine,lg:profLg(fine)}
}
/* Korridor der Gelände-Hülle mit feinem Gelände: ±HULL_M quer zur Bahn (Profil, Sicherheitsprüfung); Hindernis an der Bahn: ±HIT_M */
const HULL_M=400,HIT_M=100;
/* Korridorbreite der Fahrtsuche je Zeitpunkt (Pfadpunkte .fr, Meter: Modellstreuung, core.js FCR) – null, wenn die Suche ohne Streuung rechnete */
function frOf(r){const p=r&&r.path;if(!p||!p.some(q=>q.fr!=null))return null;const Q=p.filter(q=>q.fr!=null);return t=>{if(t<=Q[0].t)return Q[0].fr;for(let i=1;i<Q.length;i++)if(Q[i].t>=t){const a=Q[i-1],b=Q[i];return a.fr+(b.fr-a.fr)*(t-a.t)/Math.max(1,b.t-a.t)}return Q[Q.length-1].fr}}
const DEMSRC='Höhendaten: <a href="https://viewfinderpanoramas.org/dem3.html" target="_blank" rel="noopener">viewfinderpanoramas.org (Jonathan de Ferranti)</a>';
const GLEG=()=>'<span class="gleg">'+[[GRUEN,'unter der Baumgrenze'],[GRAU,'über der Baumgrenze (etwa '+(altFt()?"6'500 ft":'2000 m')+')']].map(q=>'<i style="display:inline-block;width:11px;height:11px;border-radius:2px;vertical-align:-1px;margin:0 4px 0 0;background:'+q[0]+'"></i>'+q[1]).join(' &nbsp; ')+'</span><br>';
function profLg(fine){return GLEG()+(fine?'Farbige Fläche = Gelände unter dem Fahrweg (fein, 30/90 m) · grün schraffiert = Gelände-Hülle (höchster Punkt im Korridor ±'+HULL_M+' m um den Fahrweg) · '+DEMSRC+'<br>':
  'Farbige Fläche = Gelände unter dem Fahrweg · grün schraffiert = Gelände-Hülle (höchster Punkt im Umkreis von etwa 3–4 km, mit Zuschlag – damit rechnet die Fahrtsuche den Geländeabstand)<br>')}
/* Nachgeladenes feines Gelände (Ereignis «bm-dem» aus demv.js): Gelände im Profil und Sicherheitskasten der sichtbaren Fahrten neu zeichnen, ohne neu zu rechnen */
const PTR=new Map();let PTN=0;
function ptReg(o){const id=++PTN;PTR.set(id,o);if(PTR.size>40)PTR.delete(PTR.keys().next().value);return id}
if(typeof window!=='undefined'&&window.addEventListener)window.addEventListener('bm-dem',()=>{for(const[id,o]of[...PTR]){const el=document.querySelector(o.sf?'[data-sf="'+id+'"]':'[data-pt="'+id+'"]');if(!el){PTR.delete(id);continue}
  try{if(o.sf){PTR.delete(id);el.outerHTML=safetyHtml(o.r,o.wx);continue}const T=profTerrain(...o.a);el.innerHTML=T.terr;const l=document.querySelector('[data-pl="'+id+'"]');if(l)l.innerHTML=T.lg}catch(e){}}});
/* Höhenmarken auf Abschnitten mit gleichbleibender Höhe (≥ 20 min) */
function profPills(r,X,Y,hOf){
  const p=r.path.filter(q=>!q.desc),zOf=q=>q.alt!=null?q.alt:(q.ft||0)*FT;if(p.length<2)return'';const out=[];let g0=0;
  for(let i=1;i<=p.length;i++){const end=i===p.length||Math.abs(zOf(p[i])-zOf(p[g0]))>150;
    if(end){const a=p[g0],b=p[i-1];if(b.t-a.t>=20*60000){let z=0,n=0;for(let k=g0;k<i;k++){z+=zOf(p[k]);n++}out.push({h:hOf((a.t+b.t)/2),z:z/n})}g0=i}}
  return out.map(o=>{const t=altFt()?String(Math.round(o.z/FT/10)*10).replace(/\B(?=(\d{3})+(?!\d))/g,"'")+' ft':Math.round(o.z/10)*10+' m',w=t.length*6.6+14,x=Math.max(56+w/2,Math.min(938-w/2,X(o.h))),y=Y(o.z/FT);/* Marke bleibt im Bild (Profil 940 breit): am rechten Rand ragte sie sonst hinaus (30.12.2026) */return'<g pointer-events="none"><rect x="'+(x-w/2).toFixed(1)+'" y="'+(y-10).toFixed(1)+'" width="'+w.toFixed(1)+'" height="19" rx="9.500" fill="#fff" stroke="#7b1fa2" stroke-width="1.600"/><text x="'+x.toFixed(1)+'" y="'+(y+4).toFixed(1)+'" text-anchor="middle" font-size="12" font-weight="700" fill="#1b2733">'+t+'</text></g>'}).join('')
}
function profSvg(r,wx,air,ed){
  const Wd=940,Hh=430,L=54,Rm=12,Tp=24,Bt=58,gasK=r.kind==='gas',hrs=Math.max(gasK?6:1,(r.land.t-r.t0)/3600000),mx=Math.max(...r.path.map(p=>p.ft)),top=Math.max(r.topFt||0,gasK?Math.max(12000,Math.ceil((mx+3000)/2000)*2000):Math.max(5000,Math.ceil((mx+2000)/1000)*1000)),pw=Wd-L-Rm,ph=Hh-Tp-Bt;
  const X=h=>L+pw*Math.max(0,Math.min(1,h/hrs)),Y=ft=>Tp+ph*(1-Math.max(0,Math.min(1,ft/top))),hOf=t=>(t-r.t0)/3600000;
  let s='<svg viewBox="0 0 '+Wd+' '+Hh+'" style="width:100%;height:auto;font:11px system-ui,sans-serif'+(ed&&ed.edit?';touch-action:none;cursor:ns-resize':'')+'" role="img" aria-label="Vertikalprofil der Fahrt"><defs><linearGradient id="bmSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fc3ea"/><stop offset="1" stop-color="#e6f1fb"/></linearGradient></defs><rect x="'+L+'" y="'+Tp+'" width="'+pw+'" height="'+ph+'" fill="url(#bmSky)"/>';
  const TR=profTerrain(r,X,Y,hOf,hrs,Hh,Bt,Tp,ph);
  s+='<g data-xl="dn">'+dnBands(r.path,t=>X(hOf(t)),Tp,ph,Tp-7)+'</g>';
  if(wx)wx.forEach((w,k)=>{if(!w)return;const h0=k?hOf((wx[k-1]?wx[k-1].p.t:w.p.t)+(w.p.t-(wx[k-1]?wx[k-1].p.t:w.p.t))/2):0,nx=wx[k+1],h1=nx?hOf(w.p.t+(nx.p.t-w.p.t)/2):hrs;
    w.lev.forEach((l,j)=>{const a=j?(w.lev[j-1].z+l.z)/2:l.z-150,b=j<w.lev.length-1?(l.z+w.lev[j+1].z)/2:l.z+400,cc=l.cc!=null?l.cc:(l.rh>=97?80:0);if(cc>=15){const cov=(SET.cloud&&SET.cloud.cov)||60,dense=cc>=cov,tip='<b>Wolken '+Math.round(cc)+' %</b>'+(dense?' – gilt als <b>in Wolken</b> (ab '+cov+' %)':'')+'<br>'+ftm(a)+' – '+ftm(b)+'<br>'+fHM(r.t0+h0*36e5)+'–'+fHM(r.t0+h1*36e5);s+='<rect data-xl="cloud" x="'+X(h0)+'" y="'+Y(b/FT)+'" width="'+Math.max(1,X(h1)-X(h0))+'" height="'+Math.max(1,Y(a/FT)-Y(b/FT))+'" fill="'+(dense?'#4b5563':'#8b95a3')+'" fill-opacity="'+(0.18+0.72*Math.pow(cc/100,1.3)).toFixed(2)+'"'+(dense?' stroke="#374151" stroke-width=".6"':'')+' data-tip="'+esc(tip)+'"/>'}});
    w.inv.forEach(v=>{const st=v.dT>=3?2:v.dT>=1?1:0,col=['#f0a35e','#e67e22','#c0392b'][st],wd=Math.max(1,X(h1)-X(h0)),yh=Y(v.hi/FT),hh=Math.max(2,Y(v.lo/FT)-yh),
        bal=invBal(v.dT,v.Tlo),tip='<b>'+(v.ground?'Bodeninversion':'Inversion')+' '+['schwach','mässig','stark'][st]+': +'+v.dT.toFixed(1)+B.DC+'</b><br>von '+(v.Tlo!=null?v.Tlo.toFixed(1)+' °C':'?')+' unten auf '+(v.Thi!=null?v.Thi.toFixed(1)+' °C':'?')+' oben<br>'+ftm(v.lo)+' – '+ftm(v.hi)+(gasK?'<br>Oben drauf stabil, wenig Ballast; Aufstieg durch die Schicht grob '+bal+' kg':'<br>Darunter oft ruhige Luft, darüber mehr Wind');
      s+='<rect data-xl="inv" x="'+X(h0)+'" y="'+yh+'" width="'+wd+'" height="'+hh+'" fill="'+col+'" fill-opacity="'+[0.06,0.12,0.2][st]+'" pointer-events="all" stroke="'+col+'" stroke-width="'+[1.1,1.8,2.6][st]+'" stroke-dasharray="4 2" data-tip="'+esc(tip)+'"/>';
      if(wd>=26&&hh>=9)s+='<text data-xl="inv" x="'+(X(h0)+wd/2).toFixed(1)+'" y="'+(yh+Math.min(hh/2+4,14)).toFixed(1)+'" text-anchor="middle" font-size="10" font-weight="700" fill="'+col+'" pointer-events="none">+'+v.dT.toFixed(1)+'°</text>'});
    if(w.fz!=null)s+='<line data-xl="fz" x1="'+X(h0)+'" x2="'+X(h1)+'" y1="'+Y(w.fz/FT)+'" y2="'+Y(w.fz/FT)+'" stroke="#1f6fd1" stroke-width="2" stroke-dasharray="6 3" data-tip="'+esc('<b>Nullgradgrenze</b> '+ftm(w.fz))+'"/>';
    const st=w.cape>=800||(w.cape>=300&&w.pr>=0.5)?2:w.cape>=300||w.pr>=0.3?1:0;s+='<rect x="'+X(h0)+'" y="'+(Hh-Bt+19)+'" width="'+Math.max(1,X(h1)-X(h0))+'" height="9" fill="'+['#1fa35c','#f2c200','#d93025'][st]+'" data-tip="'+esc('<b>'+['ruhig','Schauer möglich','Gewitter'][st]+'</b><br>CAPE '+Math.round(w.cape||0)+' J/kg, Niederschlag '+(w.pr||0).toFixed(1)+' mm/h')+'"/>'});
  air.forEach(a=>{const c=a.sev==='hard'?'#d93025':a.sev==='warn'?'#e67e22':'#2a5bd7';s+='<rect data-xl="air" x="'+X(hOf(a.tIn)-0.25)+'" y="'+Y(Math.min(top,a.hi/FT))+'" width="'+Math.max(3,X(hOf(a.tOut)+0.25)-X(hOf(a.tIn)-0.25))+'" height="'+Math.max(2,Y(a.lo/FT)-Y(Math.min(top,a.hi/FT)))+'" fill="'+c+'" fill-opacity="'+(a.inside?0.22:0.08)+'" stroke="'+c+'" stroke-width="'+(a.inside?1.8:1)+'" stroke-dasharray="'+(a.inside?'':'5 3')+'" data-tip="'+esc(airTip(a.z,a.lo,a.hi,a,a.px))+'"/>'});
  /* Red PZ (Gordon-Bennett-Sperrgebiet): gilt von Boden bis unbegrenzt – als rotes Band über die ganze Profilhöhe, wo der Fahrweg im Gebiet (dunkel) oder in der Pufferzone (hell) liegt */
  if(window.FAR&&window.FAR.NOFLY&&window.FAR.inNoFly){const NF=window.FAR,seg=[];let cur=null;
    for(const p of r.path){const k=NF.inNoFly(p.lat,p.lon,0)?2:NF.inNoFly(p.lat,p.lon)?1:0,h=hOf(p.t);if(k&&cur&&cur.k===k)cur.h1=h;else if(k){cur={k,h0:h,h1:h};seg.push(cur)}else cur=null}
    if(seg.length){s+='<defs><pattern id="bmPZ" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#d93025" fill-opacity=".14"/><line x1="0" y1="0" x2="0" y2="8" stroke="#d93025" stroke-width="2.2" stroke-opacity=".55"/></pattern></defs>';
      for(const q of seg){const x0=X(q.h0-0.1),x1=Math.max(x0+6,X(q.h1+0.1));s+='<g data-xl="air"><rect x="'+x0+'" y="'+Tp+'" width="'+(x1-x0)+'" height="'+ph+'" fill="'+(q.k===2?'url(#bmPZ)':'#d93025')+'" fill-opacity="'+(q.k===2?1:.08)+'" stroke="#d93025" stroke-width="'+(q.k===2?2:1)+'" stroke-dasharray="'+(q.k===2?'':'5 4')+'"><title>Red PZ – Sperrgebiet, gilt von Boden bis unbegrenzt'+(q.k===1?' (Pufferzone)':'')+'</title></rect>'+
        '<text x="'+(x0+x1)/2+'" y="'+(Tp+16)+'" text-anchor="middle" font-size="12" font-weight="700" fill="#b3261e" stroke="#fff" stroke-width="3" paint-order="stroke">'+(q.k===2?'RED PZ – SPERRGEBIET':'Red PZ Puffer')+'</text><text x="'+(x0+x1)/2+'" y="'+(Tp+30)+'" text-anchor="middle" font-size="10" fill="#b3261e" stroke="#fff" stroke-width="3" paint-order="stroke">Ground – Unlimited</text></g>'}}}
  for(let ft=0;ft<=top;ft+=top>16000?4000:top>8000?2000:1000)s+='<line x1="'+L+'" x2="'+(Wd-Rm)+'" y1="'+Y(ft)+'" y2="'+Y(ft)+'" stroke="#9aa3af" stroke-width=".5"/><text class="pkm" x="'+(L-5)+'" y="'+(Y(ft)+4)+'" text-anchor="end" fill="#1b2733">'+(ft?ft/1000+'k ft':'0')+'</text>'+(ft&&!altFt()?'<text x="'+(L-5)+'" y="'+(Y(ft)+15)+'" text-anchor="end" font-size="9" fill="#5b6573">'+Math.round(ft*FT/10)*10+' m</text>':'');
  const ptid=ptReg({a:[r,X,Y,hOf,hrs,Hh,Bt,Tp,ph]});s+='<g data-pt="'+ptid+'">'+(TR.terr||'')+'</g>';
  for(let hh=0;hh<=hrs;hh+=hrs>36?6:hrs>12?3:hrs>4?1:0.5)s+='<line x1="'+X(hh)+'" x2="'+X(hh)+'" y1="'+Tp+'" y2="'+(Hh-Bt)+'" stroke="#9aa3af" stroke-width=".5"/><text class="pkm" x="'+X(hh)+'" y="'+(Hh-Bt+14)+'" text-anchor="middle" fill="#1b2733">'+fHM(r.t0+hh*3600000)+'</text>';
  if(XLAB&&wx)s+=xlExtra(wx,{X,Y,hOf,hrs,top,Tp,ph,L,Wd,Rm});
  s+=TR.places||'';
  {const rp=r.path.map(p=>X(hOf(p.t)).toFixed(1)+','+Y(p.ft).toFixed(1)).join(' ');s+='<polyline fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" points="'+rp+'"/><polyline fill="none" stroke="#8e24aa" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round" points="'+rp+'"><title>Fahrweg (Höhe über Zeit)</title></polyline>'+(ed&&ed.edit?'':profPills(r,X,Y,hOf))}
  s+=TR.km||'';
  if(ed)s+=ed({X,Y,hOf,L,pw,Tp,ph,top,Wd,Hh,Rm,hrs});
  /* Legende als Text unter dem Bild (bricht um, statt rechts abgeschnitten im SVG) */
  s+='</svg><div class="note proflg">Dunkelgrau = in Wolken (ab '+((SET.cloud&&SET.cloud.cov)||60)+' %), hellgrau = einzelne Wolken · orange gestrichelt = Inversion (Zahl = wie viel wärmer oben, je dunkler desto stärker) · blau gestrichelt = Nullgradgrenze · dunkel hinterlegt = Nacht<br><span data-xl="terr" data-pl="'+ptid+'">'+(TR.lg||profLg(false))+'</span>Kästen = Lufträume (durchgezogen: in Fahrhöhe, gestrichelt: unter-/überfahren) · Maus darauf oder antippen zeigt Klasse, Grenzen, Funkstelle und Frequenz · Streifen unten: grün ruhig, gelb Schauer, rot Gewitter</div>';
  /* SVG-Kennungen je Bild eindeutig: jeder Fahrreiter zeichnet ein Vertikalprofil; bei gleicher id nimmt Chrome die erste im Dokument –
     steht die in einem verborgenen Reiter, bleiben Himmel, Gelände und Schraffuren leer (Prüfung 17.12.2026: Gas-Profil ohne Gelände-Füllung) */
  const U='-'+(++PSN);return s.replace(/(id="|url\(#)(bmSky|bmTerr|bmHull|bmPZ|xlice)(?=[")])/g,'$1$2'+U);
}
let PSN=0;
/* ---------- Höhenprofil (wie Alpenüberquerung) und Wind & Wolken nach Höhe entlang der Fahrt – für Weitfahrt, Nacht, Regionen, Eco, Gas ---------- */
function fieldFor(sel){
  if(sel==='#w-detail'){const m=SET.far.mode||'weit';return m==='weit'||m==='nacht'?FG.weit.F:(FG.cFs||{})[m==='bw'?'ch':m]}
  if(sel==='#g-detail')return FG.gas.F;
  if(sel==='#e-detail2'||sel==='#e-detail')return window.BWE&&window.BWE.ST&&window.BWE.ST.F;
  return null;
}
/* Wolken im Höhenprofil, mit Mouseover: Art, Schicht (Basis–Obergrenze), Wahrscheinlichkeit, Wind auf Fahrhöhe */
function cloudRects(F,p,X,Y,ym,cov){let s='';
  for(let i=0;i<p.length;i++){const n=p[i],x0=X(i?(p[i-1].t+n.t)/2:n.t),x1=X(i<p.length-1?(n.t+p[i+1].t)/2:n.t),g=B.elev(n.lat,n.lon,false)||0;
    /* Wolkenschichten dieser Spalte: zusammenhängende Höhen mit ≥ 15 % Bedeckung */
    const C=[];for(let z=200;z<Math.max(ym,6000);z+=200)C.push({z,cc:B.cloudF(F,n.lat,n.lon,z,n.t)});
    const lay=[];for(const c of C){const l=lay[lay.length-1];if(c.cc>=15){if(l&&l.top===c.z-200){l.top=c.z;l.mx=Math.max(l.mx,c.cc)}else lay.push({base:c.z,top:c.z,mx:c.cc})}}
    const w=B.windF(F,n.lat,n.lon,n.alt,n.t),wTxt=w?'Wind auf Fahrhöhe '+Math.round(n.alt)+' m: aus '+B.rose((B.heading(w[0],w[1])+180)%360)+' '+Math.round((B.heading(w[0],w[1])+180)%360)+'°, '+Math.round(Math.hypot(w[0],w[1])*3.6)+' km/h':'';
    for(const c of C){if(c.cc<15||c.z>=ym)continue;const z=c.z,cc=c.cc,dense=cc>=cov,l=lay.find(a=>z>=a.base&&z<=a.top),b0=l.base-100,t0x=l.top+100,dz=t0x-b0;
      const art=dz>=4000&&b0<2500?'Nimbostratus / Cumulonimbus möglich':b0>=6000?'Cirrus':b0>=2000?(dz>=1500?'Altostratus':'Altocumulus'):b0-g<400&&dz<=800?'Stratus / Hochnebel':dz>=1500?'Cumulus congestus':dz>=600?'Stratocumulus / Cumulus':'Stratocumulus';
      const tip='<b>'+fHM(n.t)+' · Wolke '+art+'</b><br>Schicht '+Math.round(b0)+'–'+Math.round(t0x)+' m ü. M. ('+Math.round(dz)+' m dick, Basis '+Math.max(0,Math.round(b0-g))+' m ü. G.)<br>Hier '+z+' m: Wahrscheinlichkeit ≈ '+Math.round(cc)+' % · max. '+Math.round(l.mx)+' %'+(n.alt>=b0&&n.alt<=t0x?'<br><b>Fahrhöhe in der Wolke</b>':n.alt<b0?'<br>Fahrhöhe '+Math.round(b0-n.alt)+' m darunter':'<br>Fahrhöhe '+Math.round(n.alt-t0x)+' m darüber')+(wTxt?'<br>'+wTxt:'');
      s+='<rect x="'+x0.toFixed(1)+'" width="'+Math.max(1,x1-x0).toFixed(1)+'" y="'+Y(z+100).toFixed(1)+'" height="'+Math.max(1,Y(z-100)-Y(z+100)).toFixed(1)+'" fill="'+(dense?'#4b5563':'#8b95a3')+'" fill-opacity="'+(0.15+0.7*Math.pow(cc/100,1.3)).toFixed(2)+'" data-tip="'+esc(tip)+'"/>'}}
  return s}
function altChartG(p,F,o){
  const Wd=900,Hh=270,L=50,Bm=24,t0=p[0].t,T=Math.max(0.5,(p[p.length-1].t-t0)/3600000),top=Math.max(...p.map(q=>q.alt));
  const ym=Math.max(2500,Math.ceil((Math.max(top,o.ceil||0)+700)/500)*500);
  const X=t=>L+(t-t0)/3600000/T*(Wd-L-10),Y=z=>Hh-Bm-clamp(z,0,ym)/ym*(Hh-Bm-8),idx=o.idx;
  const zs=ym>6000?2000:ym>3000?1000:500;
  let s='<svg viewBox="0 0 '+Wd+' '+Hh+'" class="chart" role="img" aria-label="Höhenprofil">'+dnBands(p,X,8,Hh-Bm-8);
  for(let z=0;z<=ym;z+=zs)s+='<line x1="'+L+'" x2="'+(Wd-10)+'" y1="'+Y(z)+'" y2="'+Y(z)+'" stroke="rgba(127,142,163,.3)"/><text x="4" y="'+(Y(z)+4)+'" font-size="10" fill="var(--mut)">'+z+' m</text>';
  const hs=T>36?6:T>16?3:T>8?2:1;for(let h=0;h<=T;h+=hs)s+='<text x="'+X(t0+h*3600000)+'" y="'+(Hh-7)+'" font-size="10" text-anchor="middle" fill="var(--mut)">'+(T>20?fDH(t0+h*3600000):fHM(t0+h*3600000))+'</text>';
  /* Wolken entlang des Fahrwegs */
  const cov=(SET.cloud&&SET.cloud.cov)||60;
  if(F&&F.cl)s+=cloudRects(F,p,X,Y,ym,cov);
  /* Lufträume über dem Fahrweg */
  if(idx)for(let i=0;i<p.length;i++){const n=p[i],g=B.elev(n.lat,n.lon,false)||0,x0=X(i?(p[i-1].t+n.t)/2:n.t),x1=X(i<p.length-1?(n.t+p[i+1].t)/2:n.t);
    for(const z of B.zonesAt(idx,n.lat,n.lon)){if(z._d&&B.zOff(z,n.t)||!B.inZ(z,n.lat,n.lon,0))continue;const fl=B.zLim(z,false,g,F,n.lat,n.lon,n.t),chR=B.zLim(z,true,g,F,n.lat,n.lon,n.t),ch=Math.min(chR,ym);if(fl>=ym)continue;
      s+='<rect x="'+x0.toFixed(1)+'" width="'+Math.max(1,x1-x0).toFixed(1)+'" y="'+Y(ch).toFixed(1)+'" height="'+Math.max(1,Y(fl)-Y(ch)).toFixed(1)+'" fill="'+(z.sev==='hard'?'rgba(207,46,34,.28)':'rgba(185,122,0,.2)')+'" data-tip="'+esc(airTip(z,fl,chR,{tIn:n.t,tOut:n.t,inAlt:n.alt>=fl&&n.alt<=ch},{F,lat:n.lat,lon:n.lon,t:n.t}))+'"/>'}}
  /* Gelände unter dem Fahrweg und vorsichtige Hülle */
  let tr='M'+X(t0)+','+Y(0)+' ',en='';p.forEach(n=>{const x=X(n.t).toFixed(1);tr+='L'+x+','+Y(B.elev(n.lat,n.lon,false)||0).toFixed(1)+' ';const m=B.terrMax(n.lat,n.lon);if(m!=null)en+=(en?'L':'M')+x+','+Y(m).toFixed(1)+' '});tr+='L'+X(p[p.length-1].t)+','+Y(0)+' Z';
  s+='<path d="'+tr+'" fill="#8a7a6a" opacity=".6"/>'+(en?'<path d="'+en+'" fill="none" stroke="#8a7a6a" stroke-dasharray="3 3"/>':'');
  if(o.ceil)s+='<line x1="'+L+'" x2="'+(Wd-10)+'" y1="'+Y(o.ceil)+'" y2="'+Y(o.ceil)+'" stroke="var(--no)" stroke-dasharray="6 4"/><text x="'+(Wd-12)+'" y="'+(Y(o.ceil)-3)+'" font-size="10" text-anchor="end" fill="var(--no)">Limit '+Math.round(o.ceil)+' m</text>';
  for(let i=1;i<p.length;i++)s+='<line x1="'+X(p[i-1].t).toFixed(1)+'" y1="'+Y(p[i-1].alt).toFixed(1)+'" x2="'+X(p[i].t).toFixed(1)+'" y2="'+Y(p[i].alt).toFixed(1)+'" stroke="'+altColor(p[i].alt)+'" stroke-width="3.2" stroke-linecap="round" data-tip="'+esc(fHM(p[i].t)+' · '+Math.round(p[i].alt)+' m MSL ('+Math.round(p[i].alt/FT/100)*100+' ft)')+'"/>';
  return s+'</svg><div class="note">Braun = Gelände, grau = Wolken, rot/gelb = Lufträume.</div>';
}
/* ---------- Robustheit: denselben Steuerplan (Höhen je Zeitabschnitt) in anderen Modellen nachfahren ---------- */
const RMOD=[['icon_seamless','ICON (DWD)'],['ecmwf_ifs025','ECMWF IFS'],['gfs_seamless','GFS (NOAA)']],RFLD={};
/* Modellstreuung für die Korridor-Hülle des feinen Geländes (core.js FCR, B.ensStep): dieselben Modellfelder wie «Steuerplan in anderen Modellen» (RFLD, einmal geladen,
   danach auch für den Modellvergleich der Detailansicht), schon VOR der Fahrtsuche. Nur mit Höchstwert-Kacheln (sonst rechnet die Suche ohnehin wie bisher).
   Weniger als zwei Modelle geladen → null: Ersatzbreite FCR.RFB. */
async function ensLoad(G,gas,say){if(!(B.DEM&&B.DEM.mt&&B.DEM.mt.size)||B.DEM.noFc)return null;const pl=gas?GPLV:WPL,out=[];
  for(const[m,n]of RMOD){const k=m+'|'+(gas?'g':G===WGRID_E?'we':G===WGRID?'w':'w'+G.lats[0]+','+G.lons[0]);try{if(!RFLD[k]){if(say)say('Modellstreuung für den Gelände-Korridor: lade '+n+' …');RFLD[k]=await grid(G,pl,!gas,null,8,m,'Modellvergleich')}if(RFLD[k]&&RFLD[k].tv0!==Infinity)out.push(RFLD[k])}catch(e){}}
  return out.length>=2?out:null}
/* Strasi-Mischfeld für eine Fahrt: die Modellfelder (ICON, ECMWF, GFS) nach der Trefferquote an den Messstationen des Startorts gewichtet,
   Bodenkorrektur nur am Startort. ICON-D2 und ICON-EU laufen hier zusammen als ICON (Gewichte addiert, Korrektur des stärkeren). */
function strasiBlend(X,flds,site,type,extra){const parts=[],mods=(X&&X.mods)||[];
  const add=(id,ids)=>{const F=flds[id];if(!F)return;const ms=mods.filter(m=>ids.includes(m.id));if(!ms.length)return;const sh=ms.reduce((a,m)=>a+(m.share||0),0);if(!(sh>0))return;parts.push({F,id,share:sh,corr:ms.slice().sort((x,y)=>(y.share||0)-(x.share||0))[0].corr||null})};
  add('icon_seamless',['icon_d2','icon_eu']);add('ecmwf_ifs025',['ecmwf_ifs025']);add('gfs_seamless',['gfs_seamless']);if(!parts.length)return null;
  /* gelernte Modellgewichte aus Live-Fahrten (cfg:learn.mw, über fahrten.js in Strasi.PRIOR): Faktor auf die Gewichte der Messstationen */
  /* je Ballonart, falls schon genug gelernt; extra = Live-Faktoren der laufenden Fahrt (live.js: das Modell, das gerade am besten trifft, zählt mehr) */
  const ST0=window.Strasi,PR=(type&&ST0&&ST0.PRIOR_T&&ST0.PRIOR_T[type])||(ST0&&ST0.PRIOR);if(PR)parts.forEach(q=>{const f=+PR[q.id];if(f>0&&isFinite(f)){q.prior=f;q.share*=f}});
  if(extra)parts.forEach(q=>{const f=+extra[q.id];if(f>0&&isFinite(f)){q.live=f;q.share*=f}});
  const sw=parts.reduce((a,q)=>a+q.share,0);parts.forEach(q=>q.share/=sw);const F0=parts[0].F;
  return{blend:parts,elev:site.elev,near:{lat:site.lat,lon:site.lon},bucket:window.Strasi&&window.Strasi.bucket,lats:F0.lats,lons:F0.lons,tv0:Math.min.apply(null,parts.map(q=>q.F.tv0)),tv1:Math.max.apply(null,parts.map(q=>q.F.tv1)),single:false,corrTwice:type==='gas'}}
/* Strasi-Modell und Modellvergleich: läuft bei jeder Fahrt automatisch mit (Alpen, Weitfahrt, Eco Flight, Gasballon) */
const ROBP={},SCOL='#c2185b';
function robust(sel){const r=DET[sel];if(!r)return Promise.resolve();const k=sel+'|'+(r.key||'');if(ROBP[k]&&ROBP[k].r===r){const b=$('#rob-'+sel.slice(1));if(b&&r._rob&&!/robbars/.test(b.innerHTML))b.innerHTML=r._rob;try{if(r._mvTrk&&window.BWMV)BWMV.set(sel,r._mvTrk)}catch(e){}return ROBP[k].p}const p=robust0(sel).catch(e=>{const b=$('#rob-'+sel.slice(1));if(b&&DET[sel]===r)b.innerHTML='<div class="box l1">Strasi-Modell und Modellvergleich nicht berechnet: '+esc(W.errText?W.errText(e):String(e))+' <button data-robust="'+sel+'">Nochmals</button></div>';delete ROBP[k]});ROBP[k]={r,p};return p}
async function robust0(sel){const r=DET[sel];let box=$('#rob-'+sel.slice(1));if(!r||!box||!r.path)return;
  const gas=r.kind==='gas',G=gas?GGRID:(sel==='#w-detail'?wGrid():WGRID),pl=gas?GPLV:WPL,p=r.path.map(q=>({lat:q.lat,lon:q.lon,t:q.t,alt:q.alt!=null?q.alt:(q.ft||0)*FT}));
  const S=planSegs(p),segs=S.map(s=>({t0:s.t0,t1:s.t1,z:s.z}));segs[segs.length-1].t1=p[p.length-1].t+1;const l0=p[0],le=p[p.length-1],D0=B.distG(l0.lat,l0.lon,le.lat,le.lon),rows=[],flds={};
  const say=m=>{const b=$('#rob-'+sel.slice(1));if(b&&DET[sel]===r)b.innerHTML='<div class="note">'+m+'</div>'};
  const sx=W.strasiSite?W.strasiSite({lat:l0.lat,lon:l0.lon,elev:Math.round(B.elev(l0.lat,l0.lon,false)||l0.alt||500)}):Promise.resolve(null);
  /* Entscheid David 13.12.: alle Variablen mit Wolken, 8 Tage (Datenmenge 2 zurückgenommen). Schlüssel je Gebiet: Europa (w), Europa fein (we),
     Feld um einen Startplatz ausserhalb Europas (w+Ecke) – sonst bekäme man nach dem einen das falsche Gebiet. */
  for(const[m,n]of RMOD){say('Strasi-Modell: lade '+n+' …');const k=m+'|'+(gas?'g':G===WGRID_E?'we':G===WGRID?'w':'w'+G.lats[0]+','+G.lons[0]);
    try{if(!RFLD[k])RFLD[k]=await grid(G,pl,!gas,null,8,m,'Modellvergleich');flds[m]=RFLD[k];const e=B.replay(RFLD[k],l0.lat,l0.lon,segs,le.t);rows.push({n,e,d:B.distG(l0.lat,l0.lon,e.lat,e.lon),off:B.distG(le.lat,le.lon,e.lat,e.lon),out:e.out})}
    catch(err){rows.push({n,err:W.errText(err)})}}
  const COL=['#e67e22','#8e44ad','#2e8b57'],PC='#008bd2';rows.forEach((x,k)=>x.col=COL[k%3]);
  /* Strasi: gleicher Steuerplan im gewichteten Mischfeld */
  let sr=null,X=null,FBk=null;say('Strasi-Modell: gewichte die Modelle an den Messstationen des Startorts …');
  try{X=await sx;const el=Math.round(B.elev(l0.lat,l0.lon,false)||l0.alt||500),FB=X&&strasiBlend(X,flds,{lat:l0.lat,lon:l0.lon,elev:el},gas?'gas':'hot');FBk=FB||null;
    if(FB){const e=B.replay(FB,l0.lat,l0.lon,segs,le.t);sr={n:'Strasi',strasi:1,col:SCOL,e,d:B.distG(l0.lat,l0.lon,e.lat,e.lon),off:B.distG(le.lat,le.lon,e.lat,e.lon),out:e.out,parts:FB.blend};r.strasi={lat:e.lat,lon:e.lon,d:sr.d,off:sr.off,out:!!e.out}}}catch(e){sr={n:'Strasi',strasi:1,col:SCOL,err:W.errText?W.errText(e):String(e)}}
  if(DET[sel]!==r)return;box=$('#rob-'+sel.slice(1));if(!box)return;
  const _lz=B.Z.site;B.Z.site=B.zoneOf(r)||_lz;
  const others=rows,all=(sr?[sr]:[]).concat(rows),ok=others.filter(x=>x.d!=null&&!x.out),good=ok.filter(x=>x.d>=0.8*D0).length;
  /* Karte des Reiters: Strasi und die Modellbahnen zusätzlich zum Plan */
  try{const M=({'#w-detail':W.mapW,'#g-detail':W.mapG,'#a-detail':W.mapA,'#e-detail2':W.mapE})[sel];if(M&&M.ov){const ov=M.ov;M.setOverlay({lines:(ov.lines||[]).filter(l=>!l.rob).concat(all.filter(x=>x.e&&x.e.pts).map(x=>({pts:x.e.pts,color:x.col,width:x.strasi?3.2:2.6,dash:x.strasi?[10,4]:[7,5],label:x.n.split(' ')[0],rob:1}))),marks:(ov.marks||[]).filter(q=>!q.rob).concat(all.filter(x=>x.e).map(x=>({lat:x.e.lat,lon:x.e.lon,label:x.n.split(' ')[0]+' '+Math.round(x.d)+' km',color:x.col,rob:1})))},null)}}catch(e){}
  const NM={icon_seamless:'ICON',ecmwf_ifs025:'ECMWF',gfs_seamless:'GFS'};let sb='';
  if(sr&&!sr.err){const wt=sr.parts.map(q=>NM[q.id]+' '+Math.round(q.share*100)+' %'+(q.prior&&Math.abs(q.prior-1)>=0.01?' (gelernt ×'+q.prior.toFixed(2)+')':'')).join(', '),lv=sr.out?1:sr.off<=Math.max(10,0.1*D0)?0:sr.off<=Math.max(25,0.25*D0)?1:2;
    sb='<div class="box l'+lv+'" style="border-left-color:'+SCOL+'"><b>Strasi-Modell:</b> '+(sr.out?'Die Bahn verlässt das Windfeld nach '+Math.round(sr.d)+' km.':'Mit demselben Steuerplan Landung '+placeAt(sr.e.lat,sr.e.lon)+' nach <b>'+Math.round(sr.d)+' km</b> (Plan '+Math.round(D0)+' km) – <b>'+Math.round(sr.off)+' km</b> vom geplanten Landeort.')+
      '<div class="note">Gewichte: '+wt+'. '+(X.nSt?'Aus '+X.nSt+' Messstation'+(X.nSt===1?'':'en')+' am Startort (letzte 3 Tage)'+(X.from?', übernommen von '+esc(String(X.from).split(' (')[0]):'')+'; Bodenkorrektur bis 600 m über Grund im Umkreis des Starts.':'Keine Messstation am Startort ('+esc(X.why||'keine Daten')+') – Modelle gleich gewichtet, ohne Bodenkorrektur.')+'</div></div>'}
  else if(sr&&sr.err)sb='<div class="box l1" style="border-left-color:'+SCOL+'"><b>Strasi-Modell:</b> nicht berechnet – '+esc(sr.err)+'</div>';
  else sb='<div class="box l1" style="border-left-color:'+SCOL+'"><b>Strasi-Modell:</b> nicht berechnet – keine Modellfelder geladen.</div>';
  const mxd=Math.max(D0,...all.map(y=>y.d||0));
  /* Register «Modelle»: eine Vergleichstabelle, gleich in allen Reitern (modelle.js) – aus den eben geladenen Feldern, kein weiterer Abruf */
  let mv='',mvTrk=null;try{const MV=window.BWMV,TT=x=>window.BWT?window.BWT(x):x;if(MV){const F0=r.F||fieldFor(sel),g0=Math.round(B.elev(l0.lat,l0.lon,false)||(gas?0:l0.alt)||0),pm=p[Math.floor(p.length/2)],o={l0,pm,g0,gas,z0:(p[1]||p[0]).alt},TH=SET.th||{},
      gl=x=>gas||!x||!x.g?0:x.g.ms*3.6>(+TH.wNo||15)?2:x.g.ms*3.6>(+TH.wGo||8)?1:0,ol=x=>x.out?1:x.off<=Math.max(10,0.1*D0)?0:x.off<=Math.max(25,0.25*D0)?1:2,RID={icon_seamless:'icon_global',ecmwf_ifs025:'ecmwf_ifs025',gfs_seamless:'gfs_seamless'},rt=id=>{try{return W.runTxt?W.runTxt(RID[id]):null}catch(e){return null}};
    const plan=Object.assign({n:TT('Bestes Modell'),sel:1,lv:r.lv!=null?r.lv:(r.ok===false?2:0),land:{txt:placeTxt(le.lat,le.lon),d:D0},run:null},MV.fromField(F0,o));
    const mrows=RMOD.map(([m,n])=>{const x=rows.find(y=>y.n===n)||{};if(x.err||!flds[m])return{n,err:x.err||TT('Daten fehlen')};const q=Object.assign({n,land:x.out?{txt:TT('verlässt das Windfeld'),d:x.d}:{txt:placeTxt(x.e.lat,x.e.lon),d:x.d,off:x.off},run:rt(m)},MV.fromField(flds[m],o));q.lv=Math.max(ol(x),gl(q));return q});
    const srow=!sr?{n:'Strasi (Bodenwind-Korrektur)',strasi:1,err:TT('Daten fehlen')}:sr.err?{n:'Strasi (Bodenwind-Korrektur)',strasi:1,err:sr.err}:(()=>{const q=Object.assign({n:'Strasi (Bodenwind-Korrektur)',strasi:1,land:sr.out?{txt:TT('verlässt das Windfeld'),d:sr.d}:{txt:placeTxt(sr.e.lat,sr.e.lon),d:sr.d,off:sr.off}},FBk?MV.fromField(FBk,o):{g:null,w:null,cl:null});q.lv=Math.max(ol(sr),gl(q));return q})();
    /* Karte der Modellbahnen (modelle.js): Plan kräftig, Modelle mit demselben Steuerplan dünner, Tabelle darunter eingeklappt */
    const MCID={'ICON (DWD)':'icon_seamless','ECMWF IFS':'ecmwf_ifs025','GFS (NOAA)':'gfs_seamless'},trk=[{id:'plan',n:TT('Fahrt')+(r.mdl?' ('+r.mdl+')':''),sel:1,pts:p,d:D0,land:placeTxt(le.lat,le.lon),w:plan.w}]
      .concat(rows.filter(x=>x.e&&x.e.pts).map(x=>{const q=mrows.find(y=>y.n===x.n)||{};return{id:MCID[x.n],n:x.n,pts:x.e.pts,d:x.d,land:x.out?TT('verlässt das Windfeld'):placeTxt(x.e.lat,x.e.lon),w:q.w}}))
      .concat(sr&&sr.e&&sr.e.pts?[{id:'strasi',n:'Strasi',strasi:1,pts:sr.e.pts,d:sr.d,land:sr.out?TT('verlässt das Windfeld'):placeTxt(sr.e.lat,sr.e.lon),w:srow.w}]:[]);
    mvTrk={start:{lat:l0.lat,lon:l0.lon,n:(r.site&&r.site.n||'').split(' (')[0]},tracks:trk,key:r.key||String(r.t0)};
    mv=MV.card?MV.card(sel,TT('Modelle im Vergleich'),trk,MV.html([plan,srow].concat(mrows),{gas})):'<h3>'+TT('Modelle im Vergleich')+'</h3>'+MV.html([plan,srow].concat(mrows),{gas})}}catch(e){mv=''}
  box.innerHTML=mv+'<h3>Strasi-Modell und Steuerplan in anderen Modellen</h3>'+sb+(mvTrk?'':robSvg(p,all,PC))+
    '<div class="robbars">'+[{n:'Plan',d:D0,col:PC}].concat(all.filter(x=>x.d!=null)).map(x=>'<div class="rb"><span class="rbn" style="color:'+x.col+'">'+esc(x.n)+'</span><span class="rbt"><i style="width:'+Math.min(100,Math.round(x.d/mxd*100))+'%;background:'+x.col+'"></i></span><b>'+Math.round(x.d)+' km</b></div>').join('')+'</div>'+
    '<div class="tw"><table><tr><th>Modell</th><th>Endpunkt</th><th>Distanz</th><th>Abstand zum geplanten Landeort</th></tr><tr><td><b style="color:'+PC+'">Plan</b></td><td>'+placeTxt(le.lat,le.lon)+'</td><td><b>'+Math.round(D0)+' km</b></td><td>–</td></tr>'+
    all.map(x=>x.err?'<tr><td>'+esc(x.n)+'</td><td colspan="3" class="note">'+esc(x.err)+'</td></tr>':'<tr><td><b style="color:'+x.col+'">'+esc(x.n)+'</b></td><td>'+(x.out?'verlässt das Windfeld':placeTxt(x.e.lat,x.e.lon))+'</td><td>'+Math.round(x.d)+' km</td><td>'+Math.round(x.off)+' km</td></tr>').join('')+'</table></div>'+
    '<div class="box l'+(good===ok.length&&ok.length?0:good>=ok.length/2?1:2)+'">Die Taktik trägt in <b>'+good+' von '+ok.length+'</b> weiteren Modellen (≥ 80 % der Distanz). Auf der Karte gestrichelt.</div>';r._rob=box.innerHTML;r._mvTrk=mvTrk;try{if(mvTrk&&window.BWMV&&BWMV.set)BWMV.set(sel,mvTrk)}catch(e){}B.Z.site=_lz}
/* Kleine Karte mit OpenTopoMap als Hintergrund (Web-Mercator-Kacheln): Plan und Modellbahnen mit gleichem Steuerplan */
function robSvg(p,rows,PC){const L=[{n:'Plan',pts:p,col:PC,w:3.4}].concat(rows.filter(x=>x.e&&x.e.pts).map(x=>({n:x.n,pts:x.e.pts,col:x.col,w:2.4,dash:'6 4'})));const all=[].concat(...L.map(l=>l.pts));if(all.length<2)return'';
  let a=90,b=-90,c=180,d=-180;for(const q of all){a=Math.min(a,q.lat);b=Math.max(b,q.lat);c=Math.min(c,q.lon);d=Math.max(d,q.lon)}
  const mx=lo=>(lo+180)/360,my=la=>{const sn=Math.sin(Math.max(-85,Math.min(85,la))*Math.PI/180);return 0.5-Math.log((1+sn)/(1-sn))/(4*Math.PI)};
  const Wd=640,Hh=340,pd=30,x0=mx(c),y0=my(b),sx=(mx(d)-x0)||1e-6,sy=(my(a)-y0)||1e-6,sc=Math.min((Wd-2*pd)/sx,(Hh-2*pd)/sy,256*Math.pow(2,13));
  const ox=pd+((Wd-2*pd)-sx*sc)/2-x0*sc,oy=pd+((Hh-2*pd)-sy*sc)/2-y0*sc,X=lo=>ox+mx(lo)*sc,Y=la=>oy+my(la)*sc;
  const z=Math.max(2,Math.min(15,Math.round(Math.log2(sc/256)))),n=Math.pow(2,z),ts=sc/n;
  let s='<svg viewBox="0 0 '+Wd+' '+Hh+'" style="width:100%;height:auto;background:rgba(127,142,163,.08);border-radius:8px;overflow:hidden" role="img" aria-label="Plan und Modellbahnen auf der Karte">';
  for(let ty=Math.max(0,Math.floor(-oy/ts));ty<=Math.min(n-1,Math.floor((Hh-oy)/ts));ty++)for(let tx=Math.floor(-ox/ts);tx<=Math.floor((Wd-ox)/ts);tx++){const wx=((tx%n)+n)%n;
    s+='<image href="https://'+'abc'[(wx+ty)%3]+'.tile.opentopomap.org/'+z+'/'+wx+'/'+ty+'.png" x="'+(ox+tx*ts).toFixed(1)+'" y="'+(oy+ty*ts).toFixed(1)+'" width="'+(ts+0.6).toFixed(1)+'" height="'+(ts+0.6).toFixed(1)+'" preserveAspectRatio="none"/>'}
  for(const l of L){const pt=l.pts.map(q=>X(q.lon).toFixed(1)+','+Y(q.lat).toFixed(1)).join(' ');s+='<polyline fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="'+(l.w+2.4)+'" stroke-linejoin="round" points="'+pt+'"/><polyline fill="none" stroke="'+l.col+'" stroke-width="'+l.w+'"'+(l.dash?' stroke-dasharray="'+l.dash+'"':'')+' stroke-linejoin="round" points="'+pt+'"/>';const e=l.pts[l.pts.length-1];s+='<circle cx="'+X(e.lon).toFixed(1)+'" cy="'+Y(e.lat).toFixed(1)+'" r="5" fill="'+l.col+'" stroke="#fff" stroke-width="1.5"/>'}
  s+='<circle cx="'+X(p[0].lon).toFixed(1)+'" cy="'+Y(p[0].lat).toFixed(1)+'" r="5.5" fill="#18864b" stroke="#fff" stroke-width="1.5"/>';
  s+='<rect x="0" y="'+(Hh-22)+'" width="'+Wd+'" height="22" fill="#fff" fill-opacity=".85"/>'+L.map((l,i)=>'<g transform="translate('+(10+i*128)+','+(Hh-7)+')"><line x1="0" x2="22" y1="-4" y2="-4" stroke="'+l.col+'" stroke-width="3"'+(l.dash?' stroke-dasharray="'+l.dash+'"':'')+'/><text x="27" y="0" font-size="12" fill="#1b2733">'+esc(l.n)+'</text></g>').join('');
  s+='<text x="'+(Wd-6)+'" y="12" text-anchor="end" font-size="9" fill="#1b2733" stroke="#fff" stroke-width="2.5" paint-order="stroke">© OpenTopoMap (CC-BY-SA) · © OpenStreetMap</text>';
  return s+'</svg>'}
/* ---------- Steuerplan: Fahrt in Abschnitte gleicher Höhe zerlegen und für jeden Wechsel prüfen, was er 1 h früher oder später kostet ---------- */
function planSegs(p){const S=[];
  for(const q of p){const s=S[S.length-1];if(s&&Math.abs(s.z-q.alt)<200){s.t1=q.t;s.zs.push(q.alt);s.z=s.zs.reduce((a,b)=>a+b,0)/s.zs.length;s.q1=q}else S.push({t0:q.t,t1:q.t,z:q.alt,zs:[q.alt],q0:q,q1:q})}
  for(let i=1;i<S.length;i++)S[i-1].t1=S[i].t0;
  /* kurze Abschnitte (< 30 min, Steig-/Sinkphasen) dem Nachbarn zuschlagen */
  for(let k=0;k<20;k++){const i=S.findIndex((s,j)=>S.length>1&&s.t1-s.t0<30*60000);if(i<0)break;const j=i>0?i-1:i+1,a=S[Math.min(i,j)],b=S[Math.max(i,j)],keep=i>0?a:b;
    const m={t0:a.t0,t1:b.t1,z:keep.z,zs:keep.zs,q0:a.q0,q1:b.q1};S.splice(Math.min(i,j),2,m)}
  return S}
function planHtml(r,F){
  if(!F||!r.path||r.path.length<4)return'';
  const p=r.path.map(q=>({lat:q.lat,lon:q.lon,t:q.t,alt:q.alt!=null?q.alt:(q.ft||0)*FT})),S=planSegs(p),tEnd=p[p.length-1].t,l0=p[0];
  if(S.length<1)return'';
  const segs=S.map(s=>({t0:s.t0,t1:s.t1,z:s.z}));segs[segs.length-1].t1=tEnd+1;
  const D=sg=>{const e=B.replay(F,l0.lat,l0.lon,sg,tEnd);return e.out?null:B.dist(l0.lat,l0.lon,e.lat,e.lon)},D0=D(segs);
  const shift=(i,dh)=>{if(i===0)return null;const s=segs.map(x=>Object.assign({},x)),tb=s[i].t0+dh*36e5;if(tb<=s[i-1].t0+600000||tb>=s[i].t1-600000)return null;s[i-1].t1=tb;s[i].t0=tb;const d=D(s);return d==null||D0==null?null:d-D0};
  const fd=v=>v==null?'–':(v>=0?'+':'−')+Math.abs(Math.round(v))+' km',col=v=>v==null?'':v>5?' style="color:var(--ok,#18864b);font-weight:700"':v<-5?' style="color:var(--no,#cf2e22)"':'';
  let h='<h3>Steuerplan</h3><div class="tw"><table><tr><th>Zeit</th><th>Höhe</th><th>Wind dort</th><th>Strecke im Abschnitt</th><th>Wechsel 1 h früher</th><th>1 h später</th></tr>';
  S.forEach((s,i)=>{const w=B.windF(F,s.q0.lat,s.q0.lon,s.z,s.t0),sp=Math.hypot(w[0],w[1])*3.6,hd=B.heading(w[0],w[1]),dk=B.dist(s.q0.lat,s.q0.lon,s.q1.lat,s.q1.lon),e=shift(i,-1),l=shift(i,1);
    h+='<tr><td>'+(i?'ab ':'Start ')+fDH(s.t0)+' – '+fHM(i<S.length-1?S[i+1].t0:tEnd)+'</td><td><b>'+Math.round(s.z/50)*50+' m</b> <span class="note">(≈ '+Math.round(s.z/FT/100)*100+' ft MSL)</span></td><td>'+Math.round(sp)+' km/h nach '+B.rose(hd)+'</td><td>'+Math.round(dk)+' km</td>'+
      (i?'<td'+col(e)+'>'+fd(e)+'</td><td'+col(l)+'>'+fd(l)+'</td>':'<td class="note" colspan="2">–</td>')+'</tr>'});
  {const lg='Letzte Spalten: Gewinn/Verlust, wenn du 1 h früher oder später wechselst. Grün = lohnt sich.';return h+'</table></div>'+(window.IB&&r.kind!=='gas'?IB(lg):'<div class="note">'+lg+'</div>')}
}
function routeExtra(r,F,o){
  if(!F||!r.path||r.path.length<2)return'';o=o||{};
  const p=r.path.map(q=>({lat:q.lat,lon:q.lon,t:q.t,alt:q.alt!=null?q.alt:(q.ft||0)*FT}));
  const gas=r.kind==='gas',dur=(p[p.length-1].t-p[0].t)/36e5,step=(gas?3:dur>6?1:0.5)*36e5,cols=[];
  for(let t=p[0].t;t<=p[p.length-1].t+1;t+=step)cols.push({l:dur>20?fDH(t):fHM(t),t});
  const at=t=>{let b=p[0];for(const q of p){if(q.t<=t+1)b=q;else break}return b};
  const maxA=Math.max(...p.map(q=>q.alt)),top=Math.max(2000,Math.ceil((maxA+700)/500)*500),dz=top>5000?1000:top>3000?500:250,rows=[];
  for(let z=top;z>=Math.max(300,Math.floor(Math.min(...p.map(q=>B.elev(q.lat,q.lon)||0))/dz)*dz+dz);z-=dz)rows.push({l:z+' m',z});
  let h='';
  if(!o.noAlt)h+='<h3>Höhenprofil</h3><div class="chartx">'+altChartG(p,F,{idx:o.idx,ceil:o.ceil})+'</div>';
  h+='<!--TAB--><details class="more" data-open="rdAir"'+(ST.open.rdAir?' open':'')+'><summary>Wind &amp; Wolken nach Höhe entlang der Fahrt (Tabelle)</summary>'+W.airTable({cols,rows,wind:(z,t)=>{const q=at(t);return B.windF(F,q.lat,q.lon,z,t)},cloud:(z,t)=>{const q=at(t);return B.cloudF(F,q.lat,q.lon,z,t)},
    top:[{l:'Fahrhöhe',fn:t=>at(t).alt,fmt:v=>Math.round(v)+' m'},{l:'Gelände',fn:t=>{const q=at(t);return B.elev(q.lat,q.lon)},fmt:v=>Math.round(v)+' m'}]})+
    '<div class="note">Spalten = Ort des Ballons zur jeweiligen Zeit.</div></details>';
  return'<div class="routex">'+h+'</div>';
}
/* ---------- Sicherheit entlang der Fahrt: Vereisung, Leewellen/Rotoren, Sauerstoff ---------- */
function safety(r,wx){const PW=wxPres(wx),dFl=(fl,hi,q)=>B.zLim({f:Math.round(fl*30.48),c:Math.round(fl*30.48),fl:3},hi,0,PW,q.lat,q.lon,q.t);/* DABS-FL über den Modelldruck (C-01) */const out=[],cov=(SET.cloud&&SET.cloud.cov)||60,P=r.path.map(q=>({t:q.t,lat:q.lat,lon:q.lon,alt:q.alt!=null?q.alt:(q.ft||0)*FT}));
  /* Vereisung: Fahrhöhe in Wolken bei 0 bis −20 °C */
  const ice=(wx||[]).filter(x=>x&&x.lb&&x.lb.cc>=cov&&x.lb.T<=0&&x.lb.T>=-20);
  /* Gas: Wetterpunkte nur alle 3 h – darum auch dazwischen, also das Steigen und Sinken durch Wolken, prüfen (gaswx.js legs, David 27.12.2026) */
  const icl=r.kind==='gas'&&window.BWGW&&window.BWGW.legs?window.BWGW.legs(r,wx,cov):[],icg=icl.filter(c=>c.ice);
  if(icg.length)out.push([2,'Vereisungsgefahr: Weg führt bei '+Math.round(Math.max(...icg.map(c=>c.Thi)))+' bis '+Math.round(Math.min(...icg.map(c=>c.Tlo)))+' °C durch Wolken ('+icg.map(c=>fHM(c.t0)).slice(0,4).join(', ')+').']);
  else if(ice.length)out.push([2,'Vereisungsgefahr: Fahrhöhe in Wolken bei '+Math.round(Math.max(...ice.map(x=>x.lb.T)))+' bis '+Math.round(Math.min(...ice.map(x=>x.lb.T)))+' °C ('+ice.map(x=>fHM(x.p.t)).slice(0,4).join(', ')+').']);
  /* Leewellen/Rotoren: über Gebirge, Wind auf Kammhöhe stark und quer zum Kamm, stabile Schichtung darüber */
  const lee=[];for(const x of wx||[]){if(!x||!x.lev||x.lev.length<3)continue;const tm=B.terrMax(x.p.lat,x.p.lon);if(tm==null||tm<1500)continue;
    const L=x.lev,ip=(z,k)=>{for(let i=1;i<L.length;i++)if(z<=L[i].z){const a=L[i-1],b=L[i],w=B.clamp((z-a.z)/((b.z-a.z)||1),0,1);return a[k]!=null&&b[k]!=null?a[k]+(b[k]-a[k])*w:null}return L[L.length-1][k]};
    const ws=ip(tm,'ws'),wd=ip(tm,'wd'),T1=ip(tm,'T'),T2=ip(tm+2000,'T');if(ws==null||wd==null||T1==null||T2==null)continue;
    const cross=Math.abs(Math.cos(wd*B.R))*ws,lapse=(T1-T2)/2;if(ws>=40&&cross>=30&&lapse<5)lee.push({t:x.p.t,ws,lapse,tm})}
  if(lee.length){const m=lee.reduce((a,b)=>b.ws>a.ws?b:a);out.push([m.ws>=60?2:1,'Leewellen/Rotoren möglich: Kammwind '+Math.round(m.ws)+' km/h, stabil ('+lee.map(x=>fHM(x.t)).slice(0,3).join(', ')+').'])}
  /* DABS: aktive Gebiete (Schiessen, Drohnen, TEMPO-Zonen) entlang der Fahrt – landesweite Meldungen (Radius ab 100 km) nur als Liste */
  const D=dabsItems(),hit=new Map();
  const zOf=it=>it.a&&((window.MapData&&MapData.zonesAll)||[]).find(z=>B.dabsKey(z)===it.a);
  for(const it of D){if(it.r>=100||it.aus||hit.has(it.id))continue;const zz=zOf(it),pg=zz?zz.pts:it.p;const f0=Date.parse(it.from),t0=Date.parse(it.to);
    for(const q of P){if(q.t<f0||q.t>t0)continue;if(pg?!B.pip(pg,q.lat,q.lon):B.dist(q.lat,q.lon,it.lat,it.lon)>it.r+1)continue;const g=it.lo.agl||it.hi.agl?(B.elev(q.lat,q.lon)||0):0,lo=it.lo.ref?0:it.lo.fl?dFl(it.lo.fl,false,q):it.lo.m+(it.lo.agl?g:0),hi=it.hi.ref?99999:it.hi.fl?dFl(it.hi.fl,true,q):it.hi.m+(it.hi.agl?g:0);if(q.alt>=lo-100&&q.alt<=hi+100){hit.set(it.id,{it,t:q.t});break}}}
  for(const{it,t}of hit.values())out.push([1,'DABS '+it.id+' ('+it.from.slice(11,16)+'–'+it.to.slice(11,16)+' UTC, '+(it.lo.ref?'Grenzen siehe AIP':(it.lo.fl?'FL'+it.lo.fl:it.lo.m+' m')+'–'+(it.hi.fl?'FL'+it.hi.fl:it.hi.m+' m'))+') berührt um '+fHM(t)+': '+it.txt.slice(0,140)]);
  /* Gelände (Meldung David 17.12.): Die Fahrtsuche (Weit, Nacht, Regionen, Alpen) hält Gelände-Hülle + Abstand ein; die Standardfahrt fährt bewusst tief.
     Mit feinem Gelände (viewfinderpanoramas.org, Korridor um den Fahrweg, B.terrSafe):
     - Warnung (gelb, Stufe 1): in der Luft tiefer als das Gelände innerhalb HIT_M (100 m) der Spur – ein echtes Hindernis an der Bahn;
     - Hinweis (Stufe 0, keine Ampel-Änderung): unter der Korridor-Hülle ±HULL_M (400 m) – Hänge nahe der Bahn, ein Talboden zählt nicht mehr als Krete.
     Ohne feines Gelände für den ganzen Weg wie bisher: Hinweis, wenn der Fahrweg in der Luft unter der Hülle B.terrMax (höchster Punkt im Umkreis von 3–4 km) liegt. */
  const rgT=L=>{const rg=[];for(const t of L){const x=rg[rg.length-1];if(x&&t-x[1]<=11*6e4)x[1]=t;else rg.push([t,t])}return rg.slice(0,3).map(x=>x[0]===x[1]?fHM(x[0]):fHM(x[0])+'–'+fHM(x[1])).join(', ')};
  const rOf=frOf(r),TS=B.terrSafe&&B.DEM&&B.DEM.vf&&B.DEM.vf.size?B.terrSafe(P,{rHit:HIT_M,rHull:HULL_M,rOf}):null;if(r.kind!=='gas'&&window.BWDEM&&BWDEM.want)BWDEM.want(r.path);
  if(TS&&TS.n&&!TS.miss){
    if(TS.hit.length){const w=TS.hit.reduce((a,b)=>b.T-b.alt>a.T-a.alt?b:a);out.push([1,'Gelände an der Bahn ('+rgT(TS.hit.map(x=>x.t))+'): bis '+Math.round(w.T/10)*10+' m innerhalb '+HIT_M+' m der Spur, Fahrweg dort '+Math.round(w.alt/10)*10+' m – höher fahren oder Weg prüfen.'])}
    const tA=P[0].t+18e4,tB=P[P.length-1].t-18e4,lo=TS.low.filter(x=>x.t>=tA&&x.t<=tB&&!TS.hit.some(h=>Math.abs(h.t-x.t)<6e4));/* Hinweis nicht in den ersten und letzten 3 min (Start und Landung liegen naturgemäss am Hang) */if(lo.length){const wr=Math.max(HULL_M,...lo.map(x=>x.r||HULL_M));out.push([0,'Tief unter der Gelände-Hülle ('+rgT(lo.map(x=>x.t))+'): Hänge bis '+Math.round(Math.max(...lo.map(x=>x.T))/10)*10+' m im Korridor ±'+(wr>HULL_M?(wr/1000).toFixed(1).replace('.',',')+' km (Modellstreuung)':HULL_M+' m')+' um den Fahrweg. Hindernisse weiter seitlich sind nicht geprüft.'])}}
  else if(B.terrMax){const lo=[];let hmx=0;for(const q of P){const g=B.elev(q.lat,q.lon),T=B.terrMax(q.lat,q.lon);if(g==null||T==null||q.alt<=g+30||q.alt>=T)continue;lo.push(q.t);hmx=Math.max(hmx,T)}
    if(lo.length)out.push([0,'Tief unter der Gelände-Hülle ('+rgT(lo)+'): unter dem höchsten Punkt im Umkreis von 3–4 km (bis '+Math.round(hmx/10)*10+' m). Hindernisse seitlich der Spur sind nicht geprüft.'])}
  /* Sauerstoff (EASA, vereinfacht): über 13 000 ft immer, über 10 000 ft ab 30 min */
  let above=0,mx=0;for(let i=1;i<P.length;i++){if(P[i].alt>3048)above+=(P[i].t-P[i-1].t);mx=Math.max(mx,P[i].alt)}
  if(mx>3962)out.push([1,'Sauerstoff nötig (bis '+Math.round(mx)+' m).']);
  else if(above>30*6e4)out.push([1,'Sauerstoff nötig ('+Math.round(above/6e4)+' min über 10 000 ft).']);
  else if(mx>3048)out.push([0,'Kurz über 10 000 ft – Sauerstoff empfohlen.']);
  return out}
/* DABS-Dateien (heute/morgen): beim Start laden, danach höchstens alle 20 min neu (die Aktion auf GitHub legt sie viermal am Tag ab). B.dabsSet verteilt sie auf die Lufträume. */
let DABS=null,dabsAt=0,dabsP=null;function dabsLoad(){if(dabsP&&Date.now()-dabsAt<12e5)return dabsP;dabsAt=Date.now();return dabsP=Promise.all(['dabs.json','dabs_next.json'].map(n=>fetch(n,{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null))).then(L=>{const G=L.filter(j=>j&&Array.isArray(j.items));if(!G.length){dabsAt=0;return}
  B.dabsSet(G);const D=DABS||(DABS=[]);D.length=0;D.push(...B.DABS.items);D.meta=Object.keys(B.DABS.days).map(d=>Object.assign({date:d},B.DABS.days[d]))})}
function dabsItems(){if(!DABS)DABS=[];dabsLoad();return DABS}
B.dabsOn(()=>{try{gasIdx();const M=window.MapData;if(M){if(M._ch0)M.setAir(M._ch0);if(M._eu0)M.setAirEU(M._eu0)}}catch(e){}});
dabsItems();if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('visibilitychange',()=>{if(!document.hidden)dabsLoad()});
/* E4: Luftraum je Land. Eingebaut sind CH, IT, AT (Alpen) und Europa (airspace_eu.json). Weitere Länder: luftraum/<cc>.json aus openAIP
   (tools/luftraum-welt.js, Lauf «Welt-Daten»), Zuordnung Ort → Land über luftraum/laender.json (Natural Earth). Ohne Luftraumdaten für ein
   berührtes Land – oder wenn das Land nicht sicher bestimmbar ist – erscheint ein deutlicher Hinweis, nie stillschweigend «frei». */
const AIRCC0=['CH','IT','AT','DE','FR','NL','BE','PL','CZ','DK'];
const AW={st:0,idx:null,land:null};
function airWorldLoad(){if(AW.st)return;AW.st=1;Promise.all(['luftraum/index.json','luftraum/laender.json'].map(u=>fetch(u).then(r=>r.ok?r.json():null).catch(()=>null))).then(([i,l])=>{AW.idx=i;AW.land=l&&Array.isArray(l.c)?l.c.map(c=>Object.assign({},c,{bb:c.bb||bbOf(c.p)})):null;AW.st=2});
  /* bis luftraum/laender.json erzeugt ist: eingebaute Grenzen CH, DE, FR (grenzen.json); ausserhalb davon gilt das Land als nicht bestimmbar */
  grenzen().then(G=>{AW.land0=[['CH','Schweiz','ch'],['DE','Deutschland','de'],['FR','Frankreich','fr']].filter(x=>G[x[2]]).map(x=>({cc:x[0],n:x[1],p:G[x[2]],bb:bbOf(G[x[2]])}))}).catch(()=>{})}
function bbOf(P){let a=90,b=-90,c=180,d=-180;for(const R of P)for(const q of R){a=Math.min(a,q[1]);b=Math.max(b,q[1]);c=Math.min(c,q[0]);d=Math.max(d,q[0])}return[a,b,c,d]}
/* Land am Punkt (ISO-2) oder null; L = Liste {cc,n,p:[Ring [lon,lat]…],bb} */
function ccAt(L,lat,lon){for(const c of L){const b=c.bb;if(lat<b[0]||lat>b[1]||lon<b[2]||lon>b[3])continue;let ins=false;for(const R of c.p)if(B.pip(R,lat,lon))ins=!ins;if(ins)return c}return null}
/* berührte Länder ohne Luftraumdaten: Punkte der Fahrt und je ±0,1° daneben (Grenznähe). Rückgabe {miss:[Namen], unknown:bool} */
/* Rückfall, solange luftraum/laender.json fehlt: im Rechengebiet der Alpenüberquerung (Turin–Udine, bis vor Slowenien) liegen nur CH, FR, IT, AT, DE, LI –
   abgedeckt durch airspace.json/airspace_eu.json wie vor E4. Dort gilt Luftraum als vorhanden. */
const ALPBOX=[44.35,47.8,5.9,13.4];
function airGaps(pts,L,have,box){const miss=new Map(),seen=new Set();let unknown=false;if(!L&&!box)return{miss:[],unknown:true};
  for(const q of pts)for(const d of[[0,0],[0.1,0],[-0.1,0],[0,0.1],[0,-0.1]]){const la=q.lat+d[0],lo=q.lon+d[1];if(box&&la>=box[0]&&la<=box[1]&&lo>=box[2]&&lo<=box[3])continue;const c=L?ccAt(L,la,lo):null;if(!c){if(d[0]===0&&d[1]===0&&(!FAR.isLand||FAR.isLand(q.lat,q.lon)!==false))unknown=true;continue}if(!have.has(c.cc))miss.set(c.cc,c.n||c.cc);else seen.add(c.cc)}
  return{miss:[...miss.values()],unknown,seen:[...seen]}}
/* Länder ohne eigenen openAIP-Export, deren Luftraum im Export eines Nachbarn steht: Liechtenstein im Schweizer Export (CTA Zürich Alps, LSR3 –
   in luftraum/ch.json über Liechtenstein nachgesehen, 13.12.2026). */
const AIRBY={LI:'CH'};
/* Andorra hat keinen openAIP-Export: nur Hinweis, keine gelbe Ampel (David 27.12.2026) */
const AIRINFO=['AD'];
function airGapHtml(r){airWorldLoad();const have=new Set(AIRCC0.concat(AW.idx&&AW.idx.laender?Object.keys(AW.idx.laender):[]));for(const k in AIRBY)if(have.has(AIRBY[k]))have.add(k);
  const g=airGaps(r.path.filter((q,i)=>i%2===0||i===r.path.length-1),AW.land||AW.land0,have,AW.land?null:ALPBOX),iN=(AW.land||[]).filter(c=>AIRINFO.includes(c.cc)).map(c=>c.n||c.cc);g.info=g.miss.filter(x=>iN.includes(x));g.miss=g.miss.filter(x=>!iN.includes(x));r._airCov=g;
  if(!g.miss.length&&!g.unknown&&g.info.length)return'<div class="note" style="margin:8px 0">Keine Luftraumdaten für '+esc(g.info.join(', '))+' – Luftraum selbst prüfen.</div>';if(!g.miss.length&&!g.unknown)return'';
  return'<div class="box l2" style="margin:8px 0"><b>'+(g.miss.length?'Keine Luftraumdaten für '+esc(g.miss.concat(g.info).join(', '))+' – Luftraum selbst prüfen.':'Land entlang der Fahrt nicht sicher bestimmbar – Luftraum selbst prüfen.')+'</b></div>'}
/* E4: Luftraum weiterer Länder (luftraum/<cc>.json) für Weit/Eco/Gebirge dazuladen: Länder mit Daten, deren Gebiet ±R° um den Start berührt.
   Gibt einen eigenen Index zurück (Gasballon bleibt unverändert bei airspace_eu.json). Ohne Länderdaten: base. */
const AWZ={};
async function airIdxPlus(lat,lon,base,R){airWorldLoad();for(let i=0;i<40&&AW.st<2;i++)await new Promise(r=>setTimeout(r,100));R=R||4;
  if(!AW.land||!AW.idx||!AW.idx.laender)return base;const want=AW.land.filter(c=>AW.idx.laender[c.cc]&&!AIRCC0.includes(c.cc)&&c.bb[0]<=lat+R&&c.bb[1]>=lat-R&&c.bb[2]<=lon+R*1.5&&c.bb[3]>=lon-R*1.5).map(c=>c.cc);
  if(!want.length)return base;const extra=[];
  for(const cc of want){if(!AWZ[cc])AWZ[cc]=fetch('luftraum/'+cc.toLowerCase()+'.json').then(r=>r.ok?r.json():null).then(j=>j?airDecode(j).zones:[]).catch(()=>[]);extra.push(...await AWZ[cc])}
  if(!extra.length)return base;const cat={A:'hard',P:'hard',R:'warn',MIL:'warn',CTR:'warn',TMA:'warn'};
  return B.buildIndex(B.prepZones((FG.gas.air||[]).concat(extra),cat,1,7000))}
/* E5: Zonen der Länder eines Gebirges aus luftraum/<cc>.json; miss = Länder ohne Luftraumdaten (Liechtenstein über CH) */
async function airZonesFor(ccs){airWorldLoad();for(let i=0;i<40&&AW.st<2;i++)await new Promise(r=>setTimeout(r,100));const have=AW.idx&&AW.idx.laender||{},zones=[],miss=[];
  for(const cc of ccs){const c2=have[cc]?cc:AIRBY[cc]&&have[AIRBY[cc]]?null:undefined;if(c2===undefined){miss.push((AW.land&&(AW.land.find(x=>x.cc===cc)||{}).n)||cc);continue}if(c2===null)continue;
    if(!AWZ[cc])AWZ[cc]=fetch('luftraum/'+cc.toLowerCase()+'.json').then(r=>r.ok?r.json():null).then(j=>j?airDecode(j).zones:[]).catch(()=>[]);const z=await AWZ[cc];if(!z.length)miss.push(cc);zones.push(...z)}
  return{zones,miss}}
function safetyHtml(r,wx){const s=safety(r,wx),id=ptReg({sf:1,r,wx});if(!s.length)return'<div class="box l0" data-sf="'+id+'" style="margin:8px 0"><b>Sicherheit:</b> keine Hinweise.</div>';
  const lv=Math.max(...s.map(x=>x[0]));return'<div class="box l'+lv+'" data-sf="'+id+'" style="margin:8px 0"><b>Sicherheit</b><ul style="margin:4px 0 0 18px;padding:0">'+s.map(x=>'<li data-lv="'+x[0]+'">'+esc(x[1])+'</li>').join('')+'</ul></div>'}
/* Kurzbericht der Fahrt: Start, Wetter, Höhe und Fahrt (Ø, min, max), Landung, Gas bzw. Ballast gesamt und je Zeitdrittel (Ballast in kg/h, Propan in l/min) */
function tripSum(r,wx,sel){try{
  const P=r.path,n=P.length;if(n<2)return'';const Z=p=>p.alt!=null?p.alt:(p.ft||0)*FT,T0=P[0].t,T1=P[n-1].t,dur=(T1-T0)/36e5;if(!(dur>0))return'';
  const W0=(wx||[]).filter(Boolean),near=t=>{let b=null,bd=1e15;for(const x of W0){const d=Math.abs(x.p.t-t);if(d<bd){bd=d;b=x}}return b};
  const Tat=(z,t)=>{const x=near(t),L=x&&x.lev;if(L&&L.length){if(z<=L[0].z)return x.t2!=null&&x.elev!=null&&L[0].z>x.elev?x.t2+(L[0].T-x.t2)*(z-x.elev)/(L[0].z-x.elev):L[0].T;for(let k=1;k<L.length;k++)if(z<=L[k].z)return L[k-1].T+(L[k].T-L[k-1].T)*(z-L[k-1].z)/(L[k].z-L[k-1].z);return L[L.length-1].T}return 15-6.5*z/1000};
  let dsum=0,zt=0,tt=0;const sp=[],seg=[];
  for(let i=1;i<n;i++){const a=P[i-1],b=P[i],dt=(b.t-a.t)/36e5;if(!(dt>0))continue;const d=B.dist(a.lat,a.lon,b.lat,b.lon),zm=(Z(a)+Z(b))/2;dsum+=d;zt+=zm*dt;tt+=Tat(zm,(a.t+b.t)/2)*dt;seg.push({a,b,dt,zm});if(dt>=0.04)sp.push(d/dt)}
  const air=P.slice(1,-1).map(Z),zmin=air.length?Math.min(...air):Z(P[0]),zmax=air.length?Math.max(...air):Z(P[0]);
  const f0=v=>v==null||v!==v?'–':Math.round(v),ft=m=>Math.round(m/FT/100)*100,
    /* Audit C 17.12.2026: bei Höhe in ft direkt aus den exakten Metern (Gasstufe 1800 ft = 548,64 m wurde «549 m» → «1'801 ft (1800 ft)») */
    hA=(m,bare,bold)=>{const B0=bold?'<b>':'',B1=bold?'</b>':'';return m==null||m!==m?'–':altFt()&&window.U&&window.U.fmt?B0+window.U.fmt('alt',m)+B1:B0+f0(m)+' m'+B1+(bare?'':' ('+ft(m)+' ft)')},dir=d=>d==null?'':' aus '+B.rose(d);
  const wxT=x=>x?f0(x.w)+'/'+f0(x.gu)+' km/h'+dir(x.wd10)+' · '+(x.t2!=null?x.t2.toFixed(1)+' °C':'–')+' · tiefe Wolken '+f0(x.cl)+' %'+(x.vis!=null?' · Sicht '+(x.vis>=10000?'>10':(x.vis/1000).toFixed(1))+' km':'')+(x.pr>0.1?' · Niederschlag '+x.pr.toFixed(1)+' mm':''):'–';
  const ws=W0[0],wl=W0[W0.length-1],el0=ws&&ws.elev!=null?ws.elev:(B.elev(P[0].lat,P[0].lon,false)||Z(P[0])),ell=wl&&wl.elev!=null?wl.elev:(B.elev(P[n-1].lat,P[n-1].lon,false)||0);
  const thirds=[0,1,2].map(k=>({a:T0+(T1-T0)*k/3,b:T0+(T1-T0)*(k+1)/3,v:0})),min3=dur*60/3;
  const addT=(a,b,val)=>{for(const q of thirds){const o=Math.max(0,Math.min(b,q.b)-Math.max(a,q.a));if(o>0)q.v+=val*o/(b-a)}};
  let gas='';
  if(r.kind==='gas'){if(P[0].M!=null&&P[n-1].M!=null){for(const g of seg)if(g.a.M!=null&&g.b.M!=null)addT(g.a.t,g.b.t,Math.max(0,g.a.M-g.b.M));const tot=thirds.reduce((s,q)=>s+q.v,0);
      gas='<tr><th>Ballast</th><td>gesamt <b>'+f0(tot)+' kg</b> · je Zeitdrittel ('+hm((T1-T0)/3)+'): '+thirds.map((q,k)=>(k+1)+'. '+q.v.toFixed(0)+' kg ('+(q.v/(dur/3)).toFixed(1)+' kg/h)').join(' · ')+(FAR.gasNote?FAR.gasNote(r,fDH):'')+'</td></tr>'}}
  else{const lk=sel==='#a-detail'?'alpen':sel==='#e-detail2'?'eco':sel==='#w-detail'?'weit':null;
    try{const X=lk&&W.liftFor(lk),R=X&&X.R;if(R&&window.BWE&&window.BWE.rateLh){let miss=0;
      for(const g of seg){const q=window.BWE.rateLh(Tat(g.zm,(g.a.t+g.b.t)/2),g.zm,R.total,R.b.vol);if(q&&q.lh>0)addT(g.a.t,g.b.t,q.lh*g.dt);else miss++}
      const tot=thirds.reduce((s,q)=>s+q.v,0),L=R.fuelL||0,res=L*((SET.hot&&SET.hot.res)||20)/100;
      gas='<tr><th>Gas (Propan)</th><td>gesamt <b>'+f0(tot)+' l</b> ≈ '+f0(tot*0.51)+' kg'+(L>0?' · an Bord '+f0(L)+' l, '+(L-tot>=res?'Reserve reicht ('+f0(L-tot)+' l übrig)':'<b>Reserve unterschritten</b> ('+f0(L-tot)+' l übrig, Reserve '+f0(res)+' l)'):'')+
        '<br>je Drittel: '+thirds.map((q,k)=>(k+1)+'. '+(q.v/min3).toFixed(2)+' l/min ('+f0(q.v)+' l)').join(' · ')+(miss?' <span class="note">(teils ausserhalb des Modells)</span>':'')+'<br><span class="note">Ballon '+esc(R.b.id)+', '+f0(R.total)+' kg; Steigen und Manöver kommen dazu.</span></td></tr>'}}catch(e){}}
  return'<div class="box l0 tripsum"><b>Zusammenfassung</b><div class="tw"><table class="kv">'+
    '<tr><th>Start</th><td>'+fDH(T0)+' · '+esc((r.site&&r.site.n)||placeTxt(P[0].lat,P[0].lon)||'')+' · '+f0(el0)+' m</td></tr>'+
    '<tr><th>Wetter Start</th><td>'+wxT(ws)+'</td></tr>'+
    '<tr><th>Höhe</th><td>Ø '+hA(zt/dur,0,1)+' · min. '+hA(zmin,1)+' · max. '+hA(zmax)+'</td></tr>'+
    '<tr><th>Fahrt</th><td>Ø <b>'+f0(dsum/dur)+' km/h</b> · min. '+f0(sp.length?Math.min(...sp):null)+' · max. '+f0(sp.length?Math.max(...sp):null)+' km/h · '+f0(dsum)+' km Weg, '+f0(r.dist)+' km Luftlinie, '+hm(T1-T0)+'</td></tr>'+
    '<tr><th>Temperatur</th><td>auf Fahrhöhe Ø '+(tt/dur).toFixed(1)+' °C</td></tr>'+
    '<tr><th>Landung</th><td>'+fDH(T1)+' · '+esc(placeTxt(P[n-1].lat,P[n-1].lon)||(P[n-1].lat.toFixed(3)+'°N '+P[n-1].lon.toFixed(3)+'°E'))+' · '+f0(ell)+' m</td></tr>'+
    '<tr><th>Wetter Landung</th><td>'+wxT(wl)+'</td></tr>'+gas+'</table></div></div>';
}catch(e){return'<div class="note">Zusammenfassung nicht berechenbar: '+esc(String(e&&e.message||e).slice(0,80))+'</div>'}}
function renderGasDetail(r,...a){return B.zrun(B.zoneOf(r),()=>renderGasDetail0(r,...a))}
function renderGasDetail0(r,wx,air,err,el,sel){sel=sel||'#'+(el&&el.id||'det');
  el=el||$('#g-detail');if(!el)return;const f0=(v,n)=>v==null||v!==v?'–':(+v).toFixed(n||0),ftr=m=>Math.round(m/FT/100)*100;
  let h='<div class="card"><h2>'+esc(r.title||('Fahrt '+fDH(r.t0)))+'</h2><div class="row" style="justify-content:space-between"><div class="note">Start '+fDH(r.t0)+' · Landung '+fDH(r.land.t)+' · '+Math.round(r.dist)+' km · Dauer '+hm(r.land.t-r.t0)+'</div><button class="pri" data-gpxd="'+sel+'">⬇ GPX speichern</button></div><div class="note" data-gpxm="'+sel+'"></div>';
  {let E='';try{const F=r.F||fieldFor(sel);if(F&&window.BWED)E=window.BWED.section(r,F,sel,{idx:r.idx||FG.gas.idx||chIdx(),ceil:r.ceil||(sel==='#a-detail'?SET.A.ceil:null),wx,air,xl:XLAB?xlBar():'',xlc:XLAB?xlCls():''})}catch(e){}
   /* Vertikalprofil mit Lufträumen (und «Fahrt bearbeiten») gehört zu Schritt 8 Luftraum (Wunsch David 15.12.2026): class fl-air, volle Breite unter der Karte, Luftraum-Liste direkt darunter */
   h+='<div class="fl-air flprof">'+(E||('<h3>Vertikalprofil</h3>'+(XLAB?xlBar():'')+'<div class="chartx xlwrap'+(XLAB?xlCls():'')+'">'+profSvg(r,wx,air)+'</div>'))+'</div>'}
  if(r.kind!=='gas'){const lk=sel==='#a-detail'?'alpen':sel==='#e-detail2'?'eco':sel==='#w-detail'?'weit':null,w0=wx&&wx.find(x=>x&&x.t2!=null);
    if(lk&&w0){const el0=w0.elev!=null?w0.elev:(B.elev(r.path[0].lat,r.path[0].lon)||400),prof=[[el0,w0.t2]].concat(w0.lev.filter(l=>l.z>el0+100&&l.z<9000).map(l=>[Math.round(l.z),l.T]));
      W.liftSet(lk,{n:(t0=>/ ab /.test(t0)?t0:t0+' ab '+((r.site&&r.site.n)||placeTxt(r.path[0].lat,r.path[0].lon)))((r.title||'Fahrt').split(' · ')[0]),t:r.t0,lat:r.path[0].lat,lon:r.path[0].lon,prof,qnh:w0.qnh?Math.round(w0.qnh):1013,maxAlt:Math.max(...r.path.map(q=>q.ft*FT)),dur:(r.land.t-r.t0)/36e5,src:'Modell der Berechnung am Startpunkt'})}
    if(lk&&w0){const X=W.liftFor(lk),R=X.R,c=R.surplus>=50&&R.mtowOk?0:R.surplus>=0&&R.mtowOk?1:2;
      h+='<div class="box l'+c+' liftline"><b>Tragkraft für diese Fahrt</b> ('+esc(R.b.id)+', '+(1+R.pax.length)+' Pers., '+esc(R.parts.join(', ')||'keine Flaschen')+'): '+(R.surplus>=0?'Überschuss <b>'+Math.round(R.surplus)+' kg</b>':'es fehlen <b>'+Math.round(-R.surplus)+' kg</b>')+' auf '+X.o.hmax+' m (höchster Punkt) · max. Fahrthöhe '+(R.hMaxOk==null?'–':R.hMaxOk+' m')+' · Startgewicht '+Math.round(R.total)+' / '+R.b.mtow+' kg'+(R.mtowOk?'':' <b>(über MTOW!)</b>')+' · <a href="#lift">Tragkraft</a></div>'}}
  /* Geführter Ablauf (flow.js): Wetterteile (x) stehen im Reiter «Wetter» (#wxd-…), im Fahrreiter bleiben Go/No-Go, Sicherheit, Luftraum, Gas/Ballast, Knöpfe */
  const WX=window.BWFL&&window.BWFL.wxEl?window.BWFL.wxEl(sel):null;let x='';
  /* Gas: Zeitleiste «Was erwartet mich auf der Fahrt?» (gaswx.js) zuoberst im Register «Unterwegs» – aus wx, kein Abruf */
  if(r.kind==='gas'&&wx&&window.BWGW)try{x+=window.BWGW.html(r,wx,{th:SET.th,cov:(SET.cloud&&SET.cloud.cov)||60,place:placeTxt})}catch(e){}
  const ts=tripSum(r,wx,sel);x+=ts;
  {const g=ts.match(/<tr><th>(?:Gas \(Propan\)|Ballast)<\/th>[\s\S]*?<\/td><\/tr>/);if(g&&WX)h+='<div class="box l'+(/Reserve unterschritten/.test(g[0])?2:0)+' tripgas"><div class="tw"><table class="kv">'+g[0]+'</table></div></div>'}
  let tabAir='';
  /* Luftraum-Teile (fl-air): im geführten Ablauf erst in Schritt 8 «Luftraum» sichtbar (flow.js) – nichts fällt weg, nur der Ort wechselt */
  if(r.kind!=='gas')try{const g=airGapHtml(r);if(g)h+='<div class="fl-air">'+g+'</div>'}catch(e){}
  if(wx)try{h+=safetyHtml(r,wx)}catch(e){}
  if(err)h+='<div class="box l1">Daten fehlen: Wetter entlang der Route nicht geladen: '+esc(err)+'</div>';
  try{const F=r.F||fieldFor(sel);if(F){const y=routeExtra(r,F,{idx:r.idx||FG.gas.idx||chIdx(),noAlt:r.noAlt||!!window.BWED,ceil:r.ceil}).split('<!--TAB-->');
    /* routeExtra umschliesst beide Teile mit <div class="routex">: beim Aufteilen jeden Teil für sich schliessen, sonst landet die Karte «Höhenwind» in «Unterwegs» (verborgen) */
    if(y.length>1&&/^<div class="routex">/.test(y[0])){x+=y[0]+'</div>';tabAir='<div class="routex">'+y[1]}else{x+=y[0];tabAir=y[1]||''}}}catch(e){x+='<div class="note">Profil nicht darstellbar: '+esc(String(e&&e.message||e).slice(0,80))+'</div>'}
  if(wx)try{x+='<h3>Wetter unterwegs</h3><div class="chartx">'+wxSvg(r,wx)+'</div>'}catch(e){}
  try{const F=r.F||fieldFor(sel);if(F)x+=planHtml(r,F)}catch(e){}
  let xh='<div class="lycard lyfar"><div class="lyhost" data-lysel="'+sel+'"></div></div>'+tabAir;
  if(wx){x+='<details class="more" data-open="rdWx"'+(ST.open.rdWx?' open':'')+'><summary>Wetter unterwegs – alle Werte (Tabelle)</summary><div class="tw"><table><tr><th>Zeit</th><th>Position</th><th>Höhe</th><th>Wind auf Fahrhöhe</th><th>Temp. auf Fahrhöhe</th><th>Wolken auf Fahrhöhe</th><th>Wolkenschichten</th><th>Inversionen</th><th>Nullgrad</th><th>Gewitter / Regen</th><th>Boden</th></tr>'+
    wx.map(w=>{if(!w)return'';const p=w.p,lay=[];let cur=null;w.lev.forEach(l=>{const cc=l.cc!=null?l.cc:0;if(cc>=40){if(cur&&l.z-cur.hi<900){cur.hi=l.z;cur.cc=Math.max(cur.cc,cc)}else{cur={lo:l.z,hi:l.z,cc};lay.push(cur)}}});
      const inC=w.lb&&((w.lb.cc||0)>=50||(w.lb.rh||0)>=97),st=w.cape>=800||(w.cape>=300&&w.pr>=0.5)?2:w.cape>=300||w.pr>=0.3?1:0;
      return'<tr><td>'+fDH(p.t)+'</td><td>'+esc(placeTxt(p.lat,p.lon))+(FAR.isLand(p.lat,p.lon)===false?' <b>(Meer)</b>':'')+'</td><td>'+Math.round(p.ft/100)*100+' ft</td><td>'+(w.lb&&w.lb.ws!=null?f0(w.lb.ws)+' km/h aus '+B.rose(w.lb.wd):'–')+'</td><td>'+(w.lb?f0(w.lb.T,1)+' °C':'–')+'</td><td>'+(w.lb?(inC?'<b>in Wolken</b> ':'')+f0(w.lb.cc)+' %':'–')+'</td><td>'+(lay.length?lay.map(l=>ftr(l.lo)+'–'+ftr(l.hi)+' ft ('+Math.round(l.cc)+' %)').join('<br>'):'keine')+'</td><td>'+(w.inv.length?w.inv.map(v=>'+'+v.dT.toFixed(1)+' K bei '+ftr(v.lo)+'–'+ftr(v.hi)+' ft'+(p.ft*FT>=v.lo-150&&p.ft*FT<=v.hi+150?' <b>(Fahrhöhe)</b>':'')).join('<br>'):'keine')+'</td><td>'+(w.fz!=null?ftr(w.fz)+' ft':'–')+'</td><td>'+lamp(st)+' CAPE '+f0(w.cape)+(w.pr?', '+f0(w.pr,1)+' mm/h':'')+'</td><td>'+(w.t2!=null?f0(w.t2,0)+' °C · ':'')+'Wind '+f0(w.w)+(w.wd10!=null?' aus '+B.rose(w.wd10):'')+' | Böen '+f0(w.gu)+' km/h'+(w.vis!=null&&w.vis<3000?', Sicht '+f0(w.vis/1000,1)+' km':'')+'</td></tr>'}).join('')+'</table></div>'+
    '<div class="note">Wetter: Open-Meteo (Bestes Modell), je Wegpunkt zur Durchfahrtszeit. Inversion = Temperatur nimmt zwischen zwei Druckflächen mit der Höhe zu (Auflösung grob, ca. 300–600 m). Oben auf einer Inversion (Oberkante mind. 150 m über Grund) liegt ein Gasballon stabil und braucht wenig Ballast. Das Durchsteigen kostet einmalig rund M·dT/T Ballast. Wolken auf Fahrhöhe = Bedeckungsgrad der Modellschicht; Vereisung bei Wolken unter der Nullgradgrenze beachten.</div></details>'}
  /* Aktionen der gewählten Fahrt, in allen Fahrreitern gleich und in fester Reihenfolge (David 28.12.2026): Briefing · Teilen · Fahrt beobachten · Wetterkarte.
     «Link für die Crew» (sehr lange Adresse, nur mit Konto lesbar) ist entfallen – «Teilen» gibt einen kurzen Link, der ohne Konto geht, jetzt auch für Gasballon. Alte Crew-Links öffnen weiter. */
  {const me=window.BWK&&window.BWK.me&&window.BWK.me();h+='<div class="row actrow"><button data-brief="'+sel+'">Fahrtbriefing als PDF</button>'+(me&&(sel!=='#tv-detail'||window.BWTVK)?'<button data-share="'+sel+'">Teilen</button>':'')+((sel==='#a-detail'||sel==='#e-detail2'||(sel==='#g-detail'&&FG.gas.res&&FG.gas.sel!=null)||(sel==='#w-detail'&&(SET.far.mode||'weit')==='weit'&&FG.weit.res&&FG.weit.sel!=null))&&me&&me.feat?'<button data-tripsave="'+sel+'">Fahrt beobachten</button>':'')+'<button data-wxshow="'+sel+'">Auf der Wetterkarte zeigen</button><span class="note" id="crew-'+sel.slice(1)+'"></span></div>'}
  let xm=wx?'<div id="rob-'+sel.slice(1)+'"><div class="note">Modellvergleich und Strasi-Modell: werden beim Öffnen dieses Registers gerechnet …</div></div>':'';
  h+='<div id="land-'+sel.slice(1)+'"></div>';
  const hard=air.filter(a=>a.inside&&a.sev==='hard'),inn=air.filter(a=>a.inside);
  r._air=air;h+='<div class="fl-air"><h3>Lufträume</h3>'+(hard.length?'<div class="box l2">Achtung: '+hard.map(a=>esc(a.z.n)).join(', ')+' in Fahrhöhe – Route so nicht zulässig.</div>':'')+'<details class="more" data-open="rdZone"'+(ST.open.rdZone||hard.length?' open':'')+'><summary>Lufträume entlang der Route ('+air.length+', davon '+inn.length+' in Fahrhöhe)</summary>'+
    '<div class="tw"><table><tr><th></th><th>Luftraum</th><th>Art</th><th>Untergrenze</th><th>Obergrenze</th><th>Zeit</th><th>in Fahrhöhe?</th><th>Funk</th><th>Hinweis</th></tr>'+
    air.map(a=>'<tr><td>'+lamp(a.inside?(a.sev==='hard'?2:1):0)+'</td><td>'+esc(a.z.n)+' <span class="note">'+esc(a.z.cc||'')+'</span></td><td>'+esc((a.z.cl&&a.z.cl!=='UNC'?'Klasse '+a.z.cl+' ':'')+a.z.ty)+'</td><td>'+(a.lo<=50?'Boden':ftr(a.lo)+' ft')+'</td><td>'+(a.hi>=90000?'unbegrenzt':ftr(a.hi)+' ft')+'</td><td>'+fDH(a.tIn)+'–'+fHM(a.tOut)+'</td><td>'+(a.inside?'<b>ja</b>':'nein')+'</td><td>'+(a.z.st||a.z.fq?esc((a.z.st||'')+' '+(a.z.fq||'')):'–')+'</td><td class="note">'+(a.sev==='hard'?'Klasse A / Verbot – meiden':a.dabs&&a.dabs.txt?(a.dabs.on?'<b>'+esc(a.dabs.txt)+'</b>':esc(a.dabs.txt)):a.sev==='warn'?'Aktivierung prüfen (NOTAM/AUP)':'Freigabe / Funk')+'</td></tr>').join('')+'</table></div><div class="note">openAIP, kein amtliches AIP.</div></details></div>';
  if(err&&WX)x+='<div class="box l1">Daten fehlen: Wetter entlang der Route nicht geladen: '+esc(err)+'</div>';
  if(WX){const t2=esc(r.title||('Fahrt '+fDH(r.t0)));el.innerHTML=h+'</div>';
    WX.innerHTML='<div class="card" data-wxp="fahrt"><h2>'+t2+'</h2>'+x+'</div><div class="card" data-wxp="hoehe"><h2>Höhenwind und Schichten</h2>'+xh+'</div>'+(xm?'<div class="card" data-wxp="modelle"><h2>Modelle</h2>'+xm+'</div>':'')+'<div class="card metbox" data-wxp="stationen"></div>';
    if(window.BWFL&&window.BWFL.paint)setTimeout(()=>window.BWFL.paint(),0)}
  else el.innerHTML=h+x+xh+xm+'</div>';
  /* Strasi-Modell und Modellvergleich laufen immer mit */
  /* Modellvergleich (lädt die Felder der anderen Modelle) erst beim Öffnen des Registers «Modelle» (flow.js), danach aus dem Zwischenspeicher */
  if(wx&&r._rob&&typeof setTimeout==='function')setTimeout(()=>{try{if(DET[sel]===r&&$('#rob-'+sel.slice(1)))robust(sel)}catch(e){}},30);
  if(window.BWED)setTimeout(()=>{try{window.BWED.mount(sel)}catch(e){}},0);
  if(wx&&window.BWL)setTimeout(()=>window.BWL.render(r,sel),0);
  try{layRoute(r,wx,sel,WX||el)}catch(e){}
  if(window.BWFL&&window.BWFL.refresh)setTimeout(()=>{try{window.BWFL.refresh()}catch(e){}},0);
}
/* Schichten-Baustein (layers.js) im Fahrtdetail. Daten: der Höhenwind entlang der Fahrt, den dieses Detail ohnehin geladen hat (wx); Gelände: B.elev wie die Rechnung.
   Heissluft: am höchsten Punkt der Fahrt. Gas (mehrtägig): Zeitpunkt mit einem Schieber über die Fahrtzeit wählbar (Rechenpunkte des Wetters, alle 3 h),
   Höhenbereich bis zur obersten geladenen Druckfläche (500 hPa) – reine Darstellung, die Gas-Rechnung bleibt unverändert. */
/* Wind für «ganze Fahrt mit dieser Höhe», auch über der obersten Druckfläche des Rechenfelds (Weitfahrt 600 hPa ≈ 4200 m): dort hält B.windF den obersten Wert fest,
   die Bahn blieb darüber stehen (Meldung David 27.12.2026). Darüber deshalb: Feldwind an der Oberkante plus die Änderung mit der Höhe aus dem Höhenwind entlang der Fahrt
   (bis 500 hPa, zeitlich zwischen den Wetterpunkten) – stetig an der Kante, kein zusätzlicher Abruf. Nur Anzeige. */
function windAbove(F0,pts,wind){const G=F0.blend?F0.blend[0].F:F0,pTop=G&&G.gpl&&G.gpl[G.gpl.length-1],zSure=pTop?44330*(1-Math.pow(pTop/1013.25,0.1903))-700:Infinity,
    P=pts.map(w=>({t:w.p.t,L:w.lev.filter(l=>l.ws!=null&&l.wd!=null).map(l=>{const m=l.ws/3.6,a=l.wd*Math.PI/180;return{z:l.z,u:-m*Math.sin(a),v:-m*Math.cos(a)}})})).filter(q=>q.L.length>1).sort((a,b)=>a.t-b.t),
    at=(L,z)=>{let i=1;while(i<L.length-1&&L[i].z<z)i++;const a=L[i-1],b=L[i],f=B.clamp((z-a.z)/((b.z-a.z)||1),0,1);return[a.u+(b.u-a.u)*f,a.v+(b.v-a.v)*f]},
    along=(z,t)=>{let i=0;while(i<P.length-1&&P[i+1].t<=t)i++;const a=P[i],b=P[Math.min(i+1,P.length-1)],f=b===a?0:B.clamp((t-a.t)/(b.t-a.t),0,1),x=at(a.L,z),y=at(b.L,z);return[x[0]+(y[0]-x[0])*f,x[1]+(y[1]-x[1])*f]};
  return(a,b,z,t)=>{let x=null;try{if(z>zSure&&P.length){const zt=B.presZ(F0,a,b,t,pTop);if(zt!=null&&z>zt){x=B.windF(F0,a,b,zt,t);if(x&&isFinite(x[0])){const h=along(z,t),l=along(zt,t);return[x[0]+h[0]-l[0],x[1]+h[1]-l[1]]}}}x=B.windF(F0,a,b,z,t)}catch(e){}return x&&isFinite(x[0])?x:wind(a,b,z,t)}}
const LAYI={};
function layRoute(r,wx,sel,el){const h=el&&el.querySelector('.lyhost');if(!h||!window.BWLAY||!r.path||!r.path.length)return;
  const gas=r.kind==='gas',pts=(wx||[]).filter(w=>w&&w.lev&&w.lev.length),id='lay'+sel.replace(/\W/g,'');
  if(gas&&pts.length>1){const k=r.key||r.t0;if(!LAYI[sel]||LAYI[sel].k!==k)LAYI[sel]={k,i:0};let tb=h.previousElementSibling;
    if(!tb||!tb.classList.contains('gaslayt')){tb=document.createElement('div');tb.className='gaslayt';h.parentNode.insertBefore(tb,h)}
    const lab=i=>fDH(pts[i].p.t)+' · '+esc(placeTxt(pts[i].p.lat,pts[i].p.lon)),i0=Math.min(LAYI[sel].i,pts.length-1);
    tb.innerHTML='<label class="gaslayr">'+esc(window.BWT?window.BWT('Zeitpunkt der Fahrt'):'Zeitpunkt der Fahrt')+' <input type="range" min="0" max="'+(pts.length-1)+'" step="1" value="'+i0+'" data-gaslay="'+sel+'" aria-label="Zeitpunkt"></label> <b class="gaslayl">'+lab(i0)+'</b>';
    const inp=tb.querySelector('input');inp.addEventListener('input',()=>{LAYI[sel].i=+inp.value;tb.querySelector('.gaslayl').innerHTML=lab(+inp.value);h._lyT=0;BWLAY.mount(h,id,h._lyget,{minMs:0})})}
  BWLAY.mount(h,id,()=>{
    if(!pts.length)return{miss:'Daten fehlen: kein Höhenwind entlang der Fahrt geladen.'};
    let cr,w;if(gas&&LAYI[sel]){w=pts[Math.min(LAYI[sel].i,pts.length-1)];cr=r.path.reduce((b,p)=>Math.abs(p.t-w.p.t)<Math.abs(b.t-w.p.t)?p:b,r.path[0])}
    else{cr=r.path.reduce((b,p)=>p.ft>b.ft?p:b,r.path[0]);w=pts.reduce((b,x)=>Math.abs(x.p.t-cr.t)<Math.abs(b.p.t-cr.t)?x:b,pts[0])}
    const g0=B.elev(cr.lat,cr.lon,false),el0=g0!=null?g0:(w.elev!=null?w.elev:null);
    if(el0==null)return{miss:'Daten fehlen: Gelände unbekannt.'};
    const L=[];if(w.w!=null&&w.wd10!=null)L.push({z:el0+10,ws:w.w,wd:w.wd10});for(const l of w.lev)if(l.ws!=null&&l.wd!=null&&l.z>el0+10)L.push({z:l.z,ws:l.ws,wd:l.wd});
    if(L.length<2)return{miss:'Daten fehlen: Höhenwind unvollständig.'};
    const uv=L.map(l=>{const ms=l.ws/3.6,a=l.wd*Math.PI/180;return{z:l.z,u:-ms*Math.sin(a),v:-ms*Math.cos(a)}}),pz=cr.ft*FT,zMin=Math.ceil(uv[0].z/50)*50,top=uv[uv.length-1].z,zMax=Math.floor(Math.min(top,Math.max(pz+3000,zMin+4000))/50)*50;/* nach oben grosszügig: mindestens 3000 m über der Fahrthöhe, begrenzt nur durch die oberste geladene Stufe */
    if(!(zMax>zMin+250))return{miss:'Daten fehlen: zu wenige Höhenstufen.'};
    const wind=BWLAY.fromLevels(uv);
    /* Höhe ändern = ganze Fahrt mit dieser Höhe (Wunsch David 15.12.2026 14:18): ab dem echten Start der gewählten Fahrt, mit der Steigrate der Einstellungen
       auf die Höhe, dann bis zum Ende der geplanten Fahrtdauer – im zeitabhängigen Windfeld des Reiters (ohne Feld: Höhenwind entlang der Fahrt).
       Karte: diese Bahn kräftig mit Windpfeilen und Zeitschildern, Landepunkt mit Schild; geplante Fahrt blass, übrige Höhen als blasser Fächer über die ganze Fahrt.
       Nur Anzeige, kein Abruf: Rechnung und Ampel der gewählten Fahrt bleiben. */
    const F0=r.F||fieldFor(sel),wF=F0?windAbove(F0,pts,wind):wind;
    const st=r.path[0],en=r.path[r.path.length-1],gS=B.elev(st.lat,st.lon,false),eS=gS!=null?gS:el0,t0l=st.t;
    let aidx=null;try{aidx=r.idx||FG.gas.idx||chIdx()}catch(e){}
    const full={lat:st.lat,lon:st.lon,elev:eS,alt0:eS+5,t0:st.t,dur:Math.max(10,Math.round((en.t-st.t)/60000)),climb:+(SET.th&&SET.th.mRateNo)||3,wind:wF,idx:aidx,
      plan:{end:en,dist:r.dist!=null?r.dist:B.dist(st.lat,st.lon,en.lat,en.lon)},place:(a,b)=>placeTxt(a,b),fT:fDH};
    const route={pts:r.path.map(q=>({lat:q.lat,lon:q.lon,t:q.t,alt:q.alt!=null?q.alt:q.ft*FT})),color:'#5b657380',width:2.4,label:(r.title||'Fahrt')+' (geplant)'},
      fan=[0,0.25,0.5,0.75,1].map(f=>{const z=Math.round((zMin+(zMax-zMin)*f)/50)*50;return{pts:BWLAY.pathFull(full,z),z,color:'#008bd270',width:2,dash:[3,5],t0:t0l,label:Math.round(z)+' m'}}),
      onPick=(z,p)=>{try{laySet(z)}catch(e){}try{const e=p[p.length-1],d=B.dist(st.lat,st.lon,e.lat,e.lon);BWLAY.paintMap(h,id,{nofly:gas&&(SET.gas.forbid||[]).includes('GB'),lines:[route].concat(fan,[{pts:p,z,color:'#008bd2',width:4.6,label:Math.round(z)+' m',kw:1,t0:t0l,sel:1}]),
        marks:[{lat:st.lat,lon:st.lon,label:'Start '+fDH(t0l),color:'#18864b'},{lat:e.lat,lon:e.lon,label:'Landung '+fHM(e.t)+' · '+Math.round(d)+' km',color:'#c62828'}],start:st,key:id+'|'+t0l})}catch(e){}};
    /* Fahrthöhe hier neu festlegen (David 31.12.2026): die im Regler gewählte Höhe wird die Höhe der ganzen Fahrt (edit.js setAll) – Luftraum und Entscheidung rechnen danach mit ihr */
    const fA=m=>window.U&&window.U.fmt?window.U.fmt('alt',m):Math.round(m)+' m',laySet=z=>{const card=h.parentNode,box=card.parentNode;let sb=box.querySelector(':scope>.layset');
      if(!window.BWED||!window.BWED.ED[sel]){if(sb)sb.remove();return}
      if(!sb){sb=document.createElement('div');sb.className='layset';sb.style.gridColumn='1/-1';box.insertBefore(sb,card);
        sb.addEventListener('click',ev=>{const b=ev.target.closest&&ev.target.closest('[data-layset]');if(!b||b.disabled)return;const zz=+sb.dataset.z;b.disabled=true;let k='';try{k=window.BWED.setAll(sel,zz,wF)}catch(e){}
          if(k!=='ok'){b.disabled=false;const n=sb.querySelector('.note');if(n)n.textContent=k==='out'?'Mit dieser Höhe verlässt die Fahrt das geladene Windfeld – nicht übernommen.':'Diese Höhe lässt sich nicht übernehmen.'}})}
      const same=Math.abs(z-pz)<50;sb.dataset.z=String(z);
      sb.innerHTML='<button type="button" class="pri" data-layset'+(same?' disabled':'')+'>'+(same?'Fahrthöhe '+fA(pz):'Fahrt auf '+fA(z)+' legen')+'</button> <span class="note">'+(same?'Höhe im Regler wählen, dann hier für die ganze Fahrt übernehmen.':'geplant '+fA(pz)+' · Fahrzeit bleibt, Luftraum und Wetter rechnen danach mit der neuen Höhe.')+'</span>'};
    try{laySet(clamp(pz,zMin,zMax))}catch(e){}
    /* Steuerbereich am Start, bis zur eingestellten max. Fahrthöhe des Reiters (David 30.12.2026) – begrenzt durch die oberste geladene Höhenstufe */
    try{const mx=gas?(+SET.gas.maxFt||10000)*FT:/^#e-/.test(sel)?+(SET.eco&&SET.eco.maxAlt):+SET.far.maxAlt,tp=Math.min(mx||0,top);const card=h.parentNode,box=card.parentNode;let sb=box.querySelector(':scope>.steer');if(sb)sb.remove();
      if(tp>eS+100&&window.BW&&window.BW.steerHtml){const sr=B.steerRange(z=>wF(st.lat,st.lon,z,st.t),eS,tp);if(sr){const d=document.createElement('div');d.innerHTML=window.BW.steerHtml(sr,window.U&&window.U.fmt?window.U.fmt('alt',sr.top):Math.round(sr.top)+' m');sb=d.firstChild;sb.style.gridColumn='1/-1';box.insertBefore(sb,card)}}}catch(e){}
    return{onPick,id,full,lat:cr.lat,lon:cr.lon,elev:el0,t0:gas?w.p.t:cr.t,dur:gas?180:60,wind,model:{n:window.BWT?window.BWT('Wetter entlang der Fahrt (Bestes Modell)'):'Wetter entlang der Fahrt (Bestes Modell)'},zMin,zMax,z:clamp(pz,zMin,zMax),plan:{z:pz,label:'Fahrthöhe'},th:{go:+SET.th.mHiGo||30,no:+SET.th.mHiNo||45},fHM}},{open:true});/* offen: im Register «Höhenwind» stehen Schichten und Karte nebeneinander (Wunsch David 15.12.2026) */
}
/* ausgewählte Fahrt in Tabellen und Übersicht markieren */
function markSel(){/* Kopfkarte folgt der Auswahl in der Liste */
  try{for(const k of Object.keys(FG.heroFn||{})){const el=document.querySelector('#hero-'+k);if(el)el.innerHTML=FG.heroFn[k]()}}catch(e){}
  const mk=(attr,v)=>document.querySelectorAll('['+attr+']').forEach(el=>el.classList.toggle('sel',v!=null&&el.getAttribute(attr)===String(v)));
  mk('data-gi',FG.gas.sel);mk('data-wi',FG.weit.sel);mk('data-ri',FG.rsel||null);flSync()}
/* Geführter Ablauf (flow.js): Ergebnisliste und gewählte Fahrt der Reiter Weitfahrt (aktueller Modus) und Gasballon melden */
function flSync(){const F=window.BWFL;if(!F)return;try{
  const m=SET.far.mode||'weit',st=m==='weit'?FG.weit:m==='nacht'?FG.night:FG[m];let r=null;
  if(st&&st.res){if(m==='weit')r=st.sel!=null?st.res[st.sel]:null;else{const a=FG.rsel&&String(FG.rsel).split('|');r=a&&a[0]===m?st.res[+a[1]]:null}
    if(!r)r=st.res.filter(goodR).sort((a,b)=>a.lv-b.lv||(b.dist||0)-(a.dist||0))[0]||null}
  F.sync('weit',{res:st&&st.res,busy:st&&st.busy,sel:r&&r.ok?B.zrun(B.zoneOf(r)||st.tz,()=>({lv:r.lv,label:((r.site||wStart()).n||'').split(' (')[0]+', '+fDH(r.t0),key:'w'+m+r.i+'|'+r.t0,tz:B.zoneOf(r)||st.tz||null,why:F.reason(r,r.lv)})):null});
  const g=FG.gas;let q=g.res&&g.sel!=null?g.res[g.sel]:null;if(!q&&g.res)q=g.res.filter(x=>goodR(x)&&x.land).sort(gasRank)[0]||null;
  F.sync('gas',{res:g.res,busy:g.busy,sel:q&&q.ok?B.zrun(B.zoneOf(q),()=>({lv:q.lv,label:q.site.n+', '+fDH(q.t0),key:'g'+q.i+'|'+q.t0,tz:B.zoneOf(q),why:F.reason(q,q.lv)})):null})}catch(e){}}
/* Rangliste Heissluft (Weit, Nacht, Regionen): nur Go/No-Go, Start, Landegebiet, Luftraum, Gas – keine Wetterwerte (Wunsch David 14.12.) */
/* Spalten der Ergebnis-Ranglisten (Wunsch David 15.12.2026, 14:52; 16.12.2026, 07:12): je Spalte ein Schlüssel.
   Standard: # · Strecke · Dauer · Go/No-Go (nur Ampel) · Start (Datum und Zeit) · Landegebiet (Ort) · Luftraum · Gas/Ballast (Ampel) (· km/kg).
   Zusatzspalten, standardmässig aus (off:1): Startplatz · Landung · max. Höhe · Ø Geschwindigkeit · Richtung · Sauerstoff · Sicht/Nebel Start · Modell
   und je Reiter eigene (Gas: Ballast am Ende, Nacht, Meer, Länder; Eco: Gas verbraucht, Gas übrig; Nacht: Mond). Alles aus den Ergebnisdaten der Rechnung –
   kein Abruf, keine neue Rechnung. Anordnung, Ausblenden und Breite: spalten.js. */
/* Datum und Zeit ohne Komma nach dem Wochentag («Do. 17.12. 09:00»; Zone wie überall: Ortszeit Startort bzw. UTC nach Einstellung) */
const fDs=t=>String(fDH(t)).replace(/^([^\d\s,.]+)\.?,?\s*/,'$1. ');
/* Land am Punkt aus den Länderumrissen der Luftraumprüfung (luftraum/laender.json, Rückfall grenzen.json) – null, solange nicht geladen */
function ccName(lat,lon){airWorldLoad();const L=AW.land||AW.land0;if(!L)return null;const c=ccAt(L,lat,lon);return c?(c.n||c.cc):null}
/* Ortsname für das Landegebiet aus der eingebauten Ortsliste der Karte (MapData: Natural Earth/OSM-Orte, basemap_eu.json-Städte – vor jeder Rechnung geladen);
   grössere Orte zählen etwas näher (Rang 0 ×0,45 … Rang 3+ ×1). Ohne Ort in der Nähe: Land und Richtung/Entfernung zum nächsten Ort; Koordinaten nur im Hinweis. */
const RKW=[0.45,0.6,0.8,1,1];
function landName(lat,lon){const cd=lat.toFixed(2)+'°N '+lon.toFixed(2)+'°E';let b=null,bs=1e9,bd=0;
  for(const l of MD.labels||[]){if(l.k!=='pl')continue;const d=B.dist(lat,lon,l.lat,l.lon),sc=d<3?d*0.1:d*(RKW[l.r]!=null?RKW[l.r]:1);if(sc<bs){bs=sc;b=l;bd=d}}
  if(!b)return{t:cd,tip:cd};const tx=bd<3?'bei '+b.t:Math.round(bd)+' km '+B.rose(B.bearing(b.lat,b.lon,lat,lon))+' von '+b.t;
  if(bs<=60)return{t:tx,tip:cd};const c=ccName(lat,lon);return{t:(c?c+', ':'')+tx,tip:cd}}
window.BWF.landName=landName;
/* Sauerstoff wie in «Sicherheit» (EASA, vereinfacht): 2 = nötig (über 13 000 ft oder ab 30 min über 10 000 ft), 1 = empfohlen (kurz über 10 000 ft), 0 = nein */
function o2Of(path){let above=0,mx=0;const P=path||[],z=q=>q.alt!=null?q.alt:(q.ft||0)*FT;for(let i=1;i<P.length;i++){if(z(P[i])>3048)above+=(P[i].t-P[i-1].t);mx=Math.max(mx,z(P[i]))}
  return{lv:mx>3962||above>30*6e4?2:mx>3048?1:0,mx,min:Math.round(above/6e4)}}
/* Sicht/Nebel am Start: dieselben Grenzen wie die Startwetter-Bewertung (B.judge: Sicht visNo/visGo, Taupunktabstand) – aus dem Startwetter der Fahrt (r.sv) */
function fogOf(sv){if(!sv)return null;const th=SET.th||B.TH0;let lv=0;const w=[];
  if(sv.vis!=null){if(sv.vis<th.visNo*1000)lv=2;else if(sv.vis<th.visGo*1000)lv=1;w.push('Sicht '+(sv.vis/1000).toFixed(1)+' km')}
  if(sv.spread!=null){if(B.fogRule(sv,th))lv=Math.max(lv,1);w.push('Taupunktabstand '+sv.spread.toFixed(1)+B.DC)}
  return w.length?{lv,t:w.join(' · ')}:null}
/* Gasballon: «Ballast reicht» als Ampel – grün ab Landereserve (SET.gas.reserveKg), gelb unter der Reserve, rot unter null; Menge im Hinweis */
function gasBal(r,G){const F=window.BWFL,res=+G.reserveKg||0,b=r.ballastLeft,TT=x=>window.BWT?window.BWT(x):x,U=window.U,kg=v=>U&&U.fmt?U.fmt('mass',v):Math.round(v)+' kg';if(b==null||!isFinite(b))return'<span class="note">–</span>';
  const lv=b>=res?0:b>=0?1:2;return F&&F.cpop?F.cpop(lv,TT('Ballast reicht')+': '+TT(['ja','knapp','nein'][lv]),kg(b)+' '+TT('bei der Landung')+', '+TT('Landereserve')+' '+kg(res)):lamp(lv)}
/* Gasballon-Zusatzspalten: Ballast am Ende, Nacht (Stunden und Mond), Meer, Länder entlang der Fahrt */
function gasExtra(G){const U=window.U,kg=v=>U&&U.fmt?U.fmt('mass',v):Math.round(v)+' kg',na='<span class="note">–</span>';
  return[{k:'ballast',h:'Ballast am Ende',f:r=>r.ballastLeft!=null&&isFinite(r.ballastLeft)?kg(r.ballastLeft):na},
    {k:'night',h:'Nacht',f:r=>{const m=r.moon;return m&&m.nightH>0?m.nightH.toFixed(0)+' h <span class="note">'+(window.BWT?window.BWT('Mond'):'Mond')+' '+Math.round(m.illum*100)+' %</span>':m?'0 h':na}},
    {k:'sea',h:'Meer',f:r=>r.seaH?r.seaH.toFixed(1)+' h':'0 h'},
    {k:'ctry',h:'Länder',wrap:1,f:r=>{const P=r.path||[];if(!P.length)return na;const o=[];for(let i=0;i<P.length;i+=2){const c=ccName(P[i].lat,P[i].lon);if(c&&o[o.length-1]!==c&&!o.includes(c))o.push(c)}
      const e=P[P.length-1],c=ccName(e.lat,e.lon);if(c&&!o.includes(c))o.push(c);return o.length?esc(o.join(', ')):na}}]}
window.BWF.gasBal=gasBal;
function rankCols(a){const F=window.BWFL,U=window.U,km=v=>v==null||!isFinite(v)?'–':U&&U.fmt?U.fmt('dist',v,{dec:0}):Math.round(v)+' km',TT=x=>window.BWT?window.BWT(x):x;
  const sn=n=>'<span class="sn" title="'+esc(n)+'">'+esc(n)+'</span>',na='<span class="note">–</span>',zz=q=>q.alt!=null?q.alt:(q.ft||0)*FT;
  const pop=(lv,lab,tip)=>F&&F.cpop?F.cpop(lv,lab,tip):lamp(lv);
  const C=[{k:'dist',h:'Strecke',f:r=>'<b>'+km(a.dist(r))+'</b>'},{k:'dur',h:'Dauer',f:r=>{const d=a.dur(r);return d>0?hm(d):'–'}},
    {k:'go',h:'Go/No-Go',f:a.go||(r=>F?F.ampel(r):lamp(r.lv))},
    {k:'start',h:'Start',f:r=>'<span'+(a.startT||a.site?' title="'+esc([a.site?a.site(r):'',a.startT?a.startT(r):''].filter(Boolean).join(' · '))+'"':'')+'>'+fDs(a.t0(r))+(a.startX?a.startX(r):'')+'</span>'},
    {k:'land',h:'Landegebiet',wrap:1,f:r=>{const e=a.end(r);if(!e)return'–';const n=landName(e.lat,e.lon);return'<span title="'+esc(n.tip)+'">'+esc(n.t)+'</span>'+(a.landX?'<span class="note">'+a.landX(r)+'</span>':'')}},
    {k:'air',h:'Luftraum',f:a.air||(r=>F?F.air(r,true):'–')},{k:'gas',h:a.gasH||'Gas reicht',f:a.gas||(r=>F?F.gasCell(r,a.lk,true):'–')}];
  if(a.kmkg)C.push({k:'kmkg',h:'km/kg',f:a.kmkg});
  /* Zusatzspalten – standardmässig aus */
  const X=[{k:'site',h:'Startplatz',f:r=>{const n=a.site?a.site(r):'';return n?sn(n):na}},
    {k:'landt',h:'Landung',f:r=>{const e=a.end(r);return e&&e.t?(a.landDay?fDs(e.t):fHM(e.t)):na}},
    {k:'maxalt',h:'max. Höhe',f:r=>{const P=r.path||[];const m=r.maxAlt!=null?r.maxAlt:r.maxFt!=null?r.maxFt*FT:P.length?Math.max(...P.map(zz)):null;return m!=null&&isFinite(m)?(U&&U.fmt?U.fmt('alt',m):Math.round(m)+' m'):na}},
    {k:'spd',h:'Ø Geschw.',f:r=>{const d=a.dist(r),t=a.dur(r);return d>0&&t>0?(U&&U.fmt?U.fmt('wind',d/(t/36e5)/3.6):Math.round(d/(t/36e5))+' km/h'):na}},
    {k:'dir',h:'Richtung',f:r=>{const e=a.end(r),p=r.path&&r.path[0]||(r.site);return e&&p?B.rose(B.bearing(p.lat,p.lon,e.lat,e.lon)):na}},
    {k:'o2',h:'Sauerstoff',f:r=>{if(!r.path||r.path.length<2)return na;const o=o2Of(r.path);return pop(o.lv?1:0,TT('Sauerstoff')+': '+TT(['nein','empfohlen','nötig'][o.lv]),TT('bis')+' '+(U&&U.fmt?U.fmt('alt',o.mx):Math.round(o.mx)+' m')+(o.min?', '+o.min+' min über 10 000 ft':''))}},
    {k:'fog',h:'Sicht/Nebel Start',f:r=>{const o=fogOf(r.sv);return o?pop(o.lv,TT('Sicht/Nebel Start')+': '+TT(['Go','mit Vorbehalt','No-Go'][o.lv]),o.t):na}}];
  for(const x of X.concat(a.extra||[]))C.push(Object.assign({off:1},x));
  return C}
function flCols(siteTxt,lk,startX,startT,extra){return rankCols({lk,site:siteTxt,startX,startT,extra,t0:r=>r.t0,end:r=>r.end,dist:r=>r.dist,dur:r=>r.dur})}
const selTitle=(id,txt)=>{const el=$(id);if(el)el.innerHTML='<span class="seltag">Ausgewählt</span>'+esc(txt)};
const toMap=id=>{const el=$(id);if(el&&el.closest('.card')&&el.closest('.card').scrollIntoView)el.closest('.card').scrollIntoView({behavior:'smooth',block:'start'})};
function borderLines(m){if(!GRZ||!GRZ[m])return[];return GRZ[m].filter(r=>r.length>8).map(r=>({pts:r.map(q=>({lat:q[1],lon:q[0]})),color:'#007fd1',width:1.6,dash:[6,4]}))}
async function showBorder(){const m=SET.far.mode;if(!W.mapW)return;if(!isReg(m)){W.mapW.setOverlay({lines:[],marks:[]});return}
  try{await grenzen()}catch(e){return}const L=borderLines(m);if(!L.length)return;const pts=L[0].pts;W.mapW.setOverlay({lines:L,marks:[]},window.boundsOf(pts,0.15,0.1),'grenze'+m)}
function bindFar(){
  document.addEventListener('click',e=>{const t=e.target;
    {const rb=t&&t.closest&&t.closest('[data-robust]');if(rb){robust(rb.dataset.robust);return}}
    const gd=t.closest&&t.closest('[data-gpxd]');if(gd){const r=DET[gd.dataset.gpxd];if(r){const m=document.querySelector('[data-gpxm="'+gd.dataset.gpxd+'"]');W.saveFile(W.gpxName((r.kind==='gas'?'gasfahrt-':'fahrt-')+((r.site&&r.site.n)||'').split(' (')[0],r.t0),B.gpxMulti(r.title||'Fahrt',[{name:r.title||'Fahrt',path:r.path}]),'application/gpx+xml',m)}return}
    if(t.closest('#w-run'))runMode();else if(t.closest('#g-run'))runGas();
    else if(t.closest('#w-stop')){const m=SET.far.mode||'weit',s2=m==='weit'?FG.weit:m==='nacht'?FG.night:FG[m];if(s2){W.jobCancel(s2,'weit');renderWeit()}}
    else if(t.closest('#g-stop')){W.jobCancel(FG.gas,'gas');renderGas()}
    
    const ri=t.closest('[data-ri]');if(ri){const a=ri.dataset.ri.split('|'),m=a[0],st=m==='nacht'?FG.night:FG[m],r=st.res&&st.res[+a[1]];
      if(r&&r.ok){FG.rsel=ri.dataset.ri;FG.weit.sel=null;const nm=m==='nacht'?'Nachtfahrt':'Weitfahrt innerhalb '+RNAME[m];
        showPath(W.mapW,r,Math.round(r.dist)+' km',r.site,borderLines(m));selTitle('#w-maptitle',nm+' · '+r.site.n+' · Start '+fDH(r.t0)+' · '+Math.round(r.dist)+' km in '+hm(r.dur));markSel();toMap('#w-maptitle');
        routeDetail(asRoute(r,nm+' · '+r.site.n+' · '+fDH(r.t0)+' · '+Math.round(r.dist)+' km'),'#w-detail')}}
    const wi=t.closest('[data-wi]'),gi=t.closest('[data-gi]');
    if(wi&&FG.weit.res){const r=FG.weit.res[+wi.dataset.wi];if(r&&r.ok){FG.weit.sel=r.i;FG.rsel=null;showPath(W.mapW,r,Math.round(r.dist)+' km',r.site||HASLE);selTitle('#w-maptitle','Weitfahrt ab '+((r.site||{}).n||'Hasle')+' · Start '+fDH(r.t0)+' · '+Math.round(r.dist)+' km in '+hm(r.dur));markSel();toMap('#w-maptitle');routeDetail(asRoute(r,'Weitfahrt ab '+((r.site||{}).n||'Hasle')+' · '+fDH(r.t0)+' · '+Math.round(r.dist)+' km'),'#w-detail')}}
    if(gi&&FG.gas.res){const r=FG.gas.res[+gi.dataset.gi];if(r&&r.ok){FG.gas.sel=r.i;showPath(W.mapG,{path:r.path.map(p=>Object.assign({},p)),t0:r.t0},Math.round(r.dist)+' km',r.site);selTitle('#g-maptitle','Gasfahrt '+r.site.n+' · '+fDH(r.t0)+' · '+Math.round(r.dist)+' km in '+Math.round(r.dur/36e5)+' h');markSel();toMap('#g-maptitle');gasDetail(r)}}
  });
  document.addEventListener('change',e=>{const t=e.target;
    if(t.dataset.fmode){SET.far.mode=t.value;W.saveSet();renderWeit();showBorder();preMode();return}
    if(t.dataset.fstart){const x=W.farSites().find(q=>q.id===t.value);if(x){W.pkApply('far',x.lat,x.lon,String(x.n).split(' (')[0]);if(x.elev0!=null&&SET.far.cust){SET.far.cust.elev=x.elev0;W.saveSet()}}return}
    if(t.dataset.fown){SET.far.regOwn=t.value==='1';REG.forEach(k=>{FG[k].res=null});W.saveSet();renderWeit();return}
    if(t.dataset.fprog||t.dataset.fnight){const P=SET.far;if(t.dataset.fprog)P.prog=t.value;const night=t.dataset.fnight?t.value==='1':P.mode==='nacht',pr=P.prog||'weit';
      P.mode=night?'nacht':pr;W.saveSet();renderWeit();showBorder();preMode();const c=wStart();if(W.mapW&&P.mode==='weit')W.mapW.setOverlay({lines:[],marks:[{lat:c.lat,lon:c.lon,label:'Start '+c.n,color:'#18864b'}]});return}
    if(t.dataset.far){const v=+t.value;if(v===v){SET.far[t.dataset.far]=v;W.saveSet()}}
    else if(t.dataset.nsite){const id=t.dataset.nsite;{const on=nOn().map(x=>x.id);SET.far.nSites=nSites().map(x=>x.id).filter(x=>x===id?t.checked:on.includes(x))};W.saveSet()}
    else if(t.dataset.noff){const o=+t.dataset.noff;SET.far.nOff=[60,120,180].filter(x=>x===o?t.checked:SET.far.nOff.includes(x));if(!SET.far.nOff.length){SET.far.nOff=[o];t.checked=true}W.saveSet()}
    else if(t.dataset.ggoal){SET.gas.goal=t.value==='dur'?'dur':'dist';W.saveSet();renderGas()}
    else if(t.dataset.gas){const v=+t.value;if(v===v)SET.gas[t.dataset.gas]=v;W.saveSet()}
    else if(t.dataset.gslot){const k=t.dataset.gslot;SET.gas.slots=Object.keys(SLOTN).filter(x=>x===k?t.checked:(SET.gas.slots||[]).includes(x));W.saveSet()}
    else if(t.dataset.gweek){SET.gas.weekend=t.checked;W.saveSet()}
    else if(t.dataset.gsite){const id=t.dataset.gsite;SET.gas.sites=gSites().map(s=>s.id).filter(x=>x===id?t.checked:SET.gas.sites.includes(x));W.saveSet()}});
}
function bootFar(){
  W.mapW=new window.VMap($('#w-map'));W.mapG=new window.VMap($('#g-map'),{eu:true});
  /* Karte: «Höhen vergleichen» (kartenwind.js) – nur mit dem Windfeld, das der Reiter schon geladen hat */
  if(window.BWKW){const K=window.BWKW;
    K.attach(W.mapW,()=>{const F=fieldFor('#w-detail');return F?{F,idx:(SET.far.mode==='ch'||SET.far.mode==='bw'?chIdx():FG.gas.idx)||null,cloud:W.cloudOpt(),shear:W.shearLim(),zMax:SET.far.maxAlt,maxMin:(SET.far.mode==='nacht'?14:8)*60}:null});
    /* Gas: Höhenstufen wie die Gas-Rechnung (FAR.GLEV bis zur eingestellten Höchsthöhe), Luftraum und Wolken wie dort, keine Scherungsregel */
    K.attach(W.mapG,()=>{const F=FG.gas.F;if(!F)return null;const mx=(SET.gas&&SET.gas.maxFt)||FAR.GAS0.maxFt||16000;
      return{F,idx:FG.gas.idx||null,cloud:W.cloudOpt(),levels:FAR.GLEV.filter(f=>f<=mx).map(ft=>({z:Math.round(ft*FT),ft})),maxMin:72*60}})}noflyLoad().then(j=>{if(j&&j.rows&&W.mapG){W.mapG.nofly=j;W.mapG._layUi&&W.mapG._layUi();W.mapG.draw&&W.mapG.draw()}});
  W.pkRegister('gas',{map:()=>W.mapG,cur:()=>SET.gas.cust||null,set:(n,lat,lon)=>{SET.gas.cust={n,lat,lon};if(!(SET.gas.sites||[]).includes('cust'))SET.gas.sites=(SET.gas.sites||[]).concat(['cust']);FG.gas.res=null;FG.gas.sel=null},
    del:()=>{SET.gas.cust=null;SET.gas.sites=(SET.gas.sites||[]).filter(x=>x!=='cust');if(!SET.gas.sites.length)SET.gas.sites=[GSITES[0].id];FG.gas.res=null;FG.gas.sel=null},render:()=>renderGas()});
  W.pkRegister('far',{map:()=>W.mapW,cur:()=>SET.far.cust||null,set:(n,lat,lon)=>{SET.far.cust={n,lat,lon};if(isReg(SET.far.mode))SET.far.regOwn=true;SET.far.nSites=['cust'];[FG.weit,FG.night].concat(REG.map(k=>FG[k])).forEach(q=>{q.res=null})},del:()=>{SET.far.cust=null;SET.far.nSites=(SET.far.nSites||[]).filter(x=>x!=='cust');if(!SET.far.nSites.length)SET.far.nSites=nSites().map(x=>x.id);[FG.weit,FG.night].concat(REG.map(k=>FG[k])).forEach(q=>{q.res=null})},render:()=>{renderWeit();const c=wStart();if(W.mapW)W.mapW.setOverlay({lines:[],marks:[{lat:c.lat,lon:c.lon,label:'Start '+c.n,color:'#18864b'}]})}});
  W.mapW.fit({minLat:44,maxLat:51,minLon:2,maxLon:14});W.mapG.fit({minLat:36,maxLat:62,minLon:-10,maxLon:32});
  fetch('land.json').then(r=>r.json()).then(j=>{FAR.setLand(j);MD.setLand&&MD.setLand(j)}).catch(()=>{});
  bindFar();renderWeit();renderGas();
}
W.sortRender.gas=()=>renderGas();W.sortRender.gsite=()=>renderGas();W.sortRender.weit=()=>renderWeit();W.sortRender.wnacht=()=>renderWeit();W.sortRender.wch=()=>renderWeit();W.sortRender.wbw=()=>renderWeit();W.sortRender.wfr=()=>renderWeit();W.sortRender.wde=()=>renderWeit();W.sortRender.nacht=()=>renderWeit();
window.BWF.boot=bootFar;window.BWF.nightEval=nightEval;
})();
