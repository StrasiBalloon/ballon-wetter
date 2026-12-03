/* Ballon-Wetter v2 – Reiter „Weitfahrt & Nacht“ (Heissluft ab Hasle) und „Gasballon“ (Gladbeck, Burgkirchen, Augsburg). */
(function(){
'use strict';
const B=window.B,FAR=window.FAR,W=window.BW,MD=window.MapData,clamp=B.clamp,$=s=>document.querySelector(s);
const{ST,SET,esc,fHM,fDay,fDH,hm,lamp,LVN,HASLE,sortRows,sth,sortNote,fbar,fpass}=W;
const yieldUI=()=>new Promise(r=>setTimeout(r,10));
const altColor=z=>'hsl('+Math.round(225-225*clamp((z-300)/5200,0,1))+',85%,44%)';
SET.far=Object.assign({sunBuf:30,days:7,maxH:8,minH:6,target:250,maxAlt:4000,clr:300,step:60,nightH:2,moonMin:60},SET.far||{});
SET.gas=Object.assign({},FAR.GAS0,{days:7,slots:['ss','night','sr'],weekend:true,sites:['gladbeck','burgkirchen','augsburg','bitterfeld'],goal:'dist'},SET.gas||{});
if(!SET.gas.bittAdded){SET.gas.bittAdded=1;if(!SET.gas.sites.includes('bitterfeld'))SET.gas.sites.push('bitterfeld')}
if(!SET.gas.goal)SET.gas.goal='dist';
const GSITES=[{id:'gladbeck',n:'Gladbeck',lat:51.570,lon:6.985,elev0:60},{id:'burgkirchen',n:'Burgkirchen a. d. Alz',lat:48.170,lon:12.720,elev0:420},{id:'augsburg',n:'Augsburg',lat:48.385,lon:10.860,elev0:480},{id:'bitterfeld',n:'Bitterfeld-Wolfen',lat:51.640,lon:12.290,elev0:80}];
const FG={weit:{},gas:{},night:{}};window.BWF={FG,runWeit,runGas,renderWeit,renderGas,GSITES,gasDetail,airAlong,loadAirEU,markSel,routeDetail,asRoute};

/* ---------- Daten ---------- */
const WGRID={lats:[43.5,44.5,45.5,46.5,47.5,48.5,49.5,50.5,51.5],lons:[2,3.5,5,6.5,8,9.5,11,12.5,14]},WPL=[950,925,900,850,800,700,600];
const GGRID={lats:[38,41,44,47,50,53,56,59,62],lons:[-10,-6.5,-3,0.5,4,7.5,11,14.5,18,21.5,25,28.5,32]},GPL=[950,925,850,700,600,500];
async function grid(G,pl,agl){
  const rows=[];for(let y=0;y<G.lats.length;y+=3){const la=G.lats.slice(y,y+3),pts=[];for(const a of la)for(const b of G.lons)pts.push([a,b]);
    const vars=(agl?B.AGL.map(a=>['wind_speed_'+a+'m','wind_direction_'+a+'m']).flat():[]).concat(pl.map(p=>['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa','geopotential_height_'+p+'hPa']).flat());
    const S=B.parseOM(await W.om('https://api.open-meteo.com/v1/forecast?'+B.qs({latitude:pts.map(p=>p[0]).join(','),longitude:pts.map(p=>p[1]).join(','),hourly:vars.join(','),forecast_days:8,wind_speed_unit:'kmh',timezone:'GMT'})));
    if(S.length!==pts.length)throw{code:'parse',message:'Windfeld unvollständig'};for(let k=0;k<la.length;k++)rows.push(S.slice(k*G.lons.length,(k+1)*G.lons.length))}
  return B.buildField(rows,G.lats,G.lons,pl);
}
async function weitField(){if(!FG.weit.F)FG.weit.F=await grid(WGRID,WPL,true);return FG.weit.F}
function startEval(S,t){return S?B.evalHour(S,t,SET.th):null}

/* ---------- Weitfahrt (Heissluft ab Hasle) ---------- */
async function runWeit(){
  const st=FG.weit;if(st.busy)return;st.busy=true;st.sel=null;FG.night.sel=null;st.err='';st.res=null;st.msg='Lade Windfeld Mitteleuropa (3 Abrufe) …';renderWeit();
  try{
    const F=await weitField();if(!ST.surf)await W.loadSurface();const S=W.S1('hasle');if(!S||!S.daily)throw new Error('Wetter für Hasle fehlt');
    const P=SET.far,idx=ST.air?B.buildIndex(B.prepZones(ST.air.zones,SET.A.cat,2,P.maxAlt+500)):null,res=[],now=Date.now();
    const jobs=[];for(let d=0;d<Math.min(P.days,S.daily.time.length);d++){const tt=Date.parse(S.daily.time[d]+'T12:00:00Z'),su=B.sunTimes(tt,HASLE.lat,HASLE.lon);
      for(let t=Math.ceil((su.rise+20*60000)/3600000)*3600000;t<=su.set-P.minH*3600000-P.sunBuf*60000;t+=P.step*60000)if(t>now&&t>=F.tv0&&t<F.tv1)jobs.push({t,tLand:su.set-P.sunBuf*60000,ss:su.set})}
    for(let i=0;i<jobs.length;i++){if(i%3===0){st.msg='Berechne Start '+(i+1)+' von '+jobs.length+' …';renderWeit();await yieldUI()}
      const j=jobs[i],r=FAR.longSim(F,HASLE.lat,HASLE.lon,HASLE.elev0,j.t,{maxH:P.maxH,maxAlt:P.maxAlt,clr:P.clr,tLand:j.tLand+20*60000,sunBuf:P.sunBuf,idx,K:80});r.i=i;r.ss=j.ss;r.sv=startEval(S,j.t);if(r.ok){r.ss=B.sunTimes(r.end.t,r.end.lat,r.end.lon).set;if(r.end.t>r.ss-P.sunBuf*60000){r.ok=false;r.why='Landung zu nahe am Sonnenuntergang'}}
      if(r.ok){const nm=[];let lv=0;const up=(l,x)=>{lv=Math.max(lv,l);nm.push(x)};
        if(r.dist<P.target*0.8)up(2,'nur '+Math.round(r.dist)+' km');else if(r.dist<P.target)up(1,'nur '+Math.round(r.dist)+' km (Ziel '+P.target+')');
        if(r.dur<P.minH*3600000&&r.dist<P.target)up(1,'kürzer als '+P.minH+' h');
        if(r.sv&&r.sv.lv)up(r.sv.lv,'Start Hasle: '+r.sv.why.join(', '));if(!r.sv)up(1,'Startwetter unbekannt');
        if(r.warns.length)up(1,r.warns.length+' Freigabezone(n): '+r.warns.slice(0,3).join(', '));
        if(!B.isIt(r.end.lat,r.end.lon)&&!(r.end.lat>45.8&&r.end.lat<47.9&&r.end.lon>5.9&&r.end.lon<10.5))nm.push('Luftraum ausserhalb CH/IT nicht geprüft');
        r.lv=lv;r.notes=nm}else{r.lv=2;r.notes=[r.why]}
      res.push(r)}
    st.res=res;st.sel=null;st.msg='';
    nightEval();
  }catch(e){st.err=W.errText(e)}
  st.busy=false;renderWeit();
}
/* ---------- Nachtfahrt (Heissluft ab Hasle, Mond) ---------- */
function nightEval(){
  const S=W.S1('hasle'),F=FG.weit.F,P=SET.far;if(!S||!S.daily)return;const out=[];
  for(let d=0;d<S.daily.time.length-1;d++){
    const tSS=B.sunTimes(Date.parse(S.daily.time[d]+'T12:00:00Z'),HASLE.lat,HASLE.lon).set,tSR=B.sunTimes(Date.parse(S.daily.time[d+1]+'T12:00:00Z'),HASLE.lat,HASLE.lon).rise;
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

/* ---------- Gasballon ---------- */
async function runGas(){
  const st=FG.gas;if(st.busy)return;st.busy=true;st.sel=null;st.err='';st.res=null;st.msg='Lade Windfeld Europa (3 Abrufe) …';renderGas();
  try{
    if(!FAR.LAND.j)throw new Error('Land/Meer-Daten (land.json) nicht geladen – Seite neu öffnen.');
    st.msg='Lade Lufträume Europa …';renderGas();await loadAirEU();
    if(!st.F)st.F=await grid(GGRID,GPL,false);const F=st.F;
    if(!st.surf){st.msg='Lade Startwetter …';renderGas();const P0=B.parseOM(await W.om(B.urlSurface(GSITES)));st.surf={};GSITES.forEach((s,i)=>{if(P0[i])st.surf[s.id]=P0[i]})}
    const G=SET.gas,now=Date.now(),jobs=[];
    /* Startzeiten automatisch je Startort: Sonnenuntergang, Nacht (Sonnenuntergang + 4 h) und Sonnenaufgang (30 min davor) */
    if(!G.slots||!G.slots.length)G.slots=['ss','night','sr'];
    for(const s of GSITES.filter(x=>G.sites.includes(x.id)))for(let d=0;d<=G.days;d++){const su=B.sunTimes(now+d*864e5,s.lat,s.lon),q=900000,rd=t=>Math.round(t/q)*q;
      const cand=[['ss',rd(su.set)],['night',rd(su.set+4*3600000)],['sr',rd(su.rise-30*60000)]];
      for(const[k,tl]of cand)if(G.slots.includes(k)&&tl>now&&tl>=F.tv0&&tl<F.tv1-12*3600000&&tl<now+G.days*864e5)jobs.push({s,t:tl,slot:k})}
    jobs.sort((a,b)=>a.t-b.t);const res=[];
    for(let i=0;i<jobs.length;i++){const j=jobs[i];st.msg='Berechne '+j.s.n+' '+fDH(j.t)+' ('+(i+1)+' von '+jobs.length+') …';if(i%2===0){renderGas();await yieldUI()}
      const r=FAR.gasSim(F,j.s.lat,j.s.lon,j.t,G,{K:60,idx:st.idx});r.i=i;r.site=j.s;r.slot=j.slot;r.we=isWeekend(j.t);judgeGas(r,st.surf[j.s.id]);res.push(r)}
    st.res=res;st.sel=null;st.msg='';
  }catch(e){st.err=W.errText(e)}
  st.busy=false;renderGas();
}
/* Wochenende: Start Freitag ab 15 Uhr bis Sonntag 15 Uhr (Ortszeit) – Fahrt fällt aufs Wochenende */
function isWeekend(t){const wd=W.fT(t,{weekday:'short'}),h=parseInt(W.fT(t,{hour:'2-digit',hourCycle:'h23'}),10);return(/^Fr/.test(wd)&&h>=15)||/^Sa/.test(wd)||(/^So/.test(wd)&&h<15)}
const SLOTN={ss:'Sonnenuntergang',night:'Nacht',sr:'Sonnenaufgang'};
const nDist=n=>{const e=n.path&&n.path[n.path.length-1];return e?B.dist(HASLE.lat,HASLE.lon,e.lat,e.lon):0};
const gMet=r=>SET.gas.goal==='dur'?(r.dur||0)/36e5:(r.dist||0);
const gasRank=(a,b)=>a.lv-b.lv||(b.ok-a.ok)||gMet(b)-gMet(a)||(b.dist||0)-(a.dist||0);
function localTime(ds,h){const g=Date.parse(ds+'T'+String(h).padStart(2,'0')+':00:00Z');const off=parseInt(W.fT(g,{hour:'2-digit',hourCycle:'h23'}),10)-new Date(g).getUTCHours();return g-((off+24)%24)*3600000}
function judgeGas(r,S){
  const G=SET.gas,nm=[];let lv=0;const up=(l,x)=>{lv=Math.max(lv,l);nm.push(x)};
  if(S){const e=B.evalHour(S,r.t0,{wGo:G.launchWind,wNo:G.launchWind*1.3,gGo:G.launchGust,gNo:G.launchGust*1.3,pGo:0.2,pNo:1,visGo:5,visNo:2,capeGo:500,capeNo:800,spread:-99});
    r.sv=e;if(e&&e.lv)up(e.lv,'Start: '+e.why.join(', '));if(!e)up(1,'Startwetter unbekannt')}else up(1,'Startwetter unbekannt');
  if(!r.ok){r.lv=2;r.notes=[r.why].concat(nm);return}
  const h=r.dur/3600000;if(h<G.minH)up(2,'nur '+h.toFixed(0)+' h');else if(h<G.goodH)up(1,h.toFixed(0)+' h (Ziel '+G.goodH+' h)');
  const mn=FAR.moonNight(r.t0,r.land.t,(r.path[0].lat+r.land.lat)/2,(r.path[0].lon+r.land.lon)/2);r.moon=mn;
  if(mn.nightH>0&&mn.illum*100<G.moonMin)up(1,'wenig Mond ('+Math.round(mn.illum*100)+' %)');
  if(r.seaH)nm.push('Meer '+r.seaH.toFixed(1)+' h, danach noch '+r.leftH.toFixed(0)+' h Ballast');
  if(r.land.lon>=31||r.land.lat>=61.5||r.land.lon<=-9.5||r.land.lat<=38.5)up(1,'Windfeld endet – Fahrt evtl. länger möglich');
  if(FG.gas.idxAll){const al=airAlong(r),hd=al.filter(a=>a.inside&&a.sev==='hard'),wn=al.filter(a=>a.inside&&a.sev!=='hard');if(hd.length)up(2,'Klasse A/Verbot in Fahrhöhe: '+hd.map(a=>a.z.n).slice(0,2).join(', '));if(wn.length)nm.push(wn.length+' Lufträume in Fahrhöhe (Freigabe/Aktivierung)')}
  nm.push('Lufträume nur DE, FR, AT, NL, BE, PL, CZ, DK, CH, IT; gesperrte Länder nicht geprüft');
  r.lv=lv;r.notes=nm;
}

/* ---------- Darstellung ---------- */
const placeTxt=(lat,lon)=>{let b=null,bd=1e9;for(const l of MD.labels||[]){if(l.k!=='pl'||l.r>1)continue;const d=B.dist(lat,lon,l.lat,l.lon);if(d<bd){bd=d;b=l}}return b&&bd<40?(bd<3?'bei '+b.t:Math.round(bd)+' km '+B.rose(B.bearing(b.lat,b.lon,lat,lon))+' von '+b.t):lat.toFixed(2)+'°N '+lon.toFixed(2)+'°E'};
const dayKey=t=>W.fT(t,{year:'numeric',month:'2-digit',day:'2-digit'});
function matrix(rows,cols,cell){return'<div class="tw"><table class="mx"><tr><th></th>'+cols.map(c=>'<th>'+c.h+'</th>').join('')+'</tr>'+rows.map(r=>'<tr><th style="text-align:left">'+r.h+'</th>'+cols.map(c=>cell(r,c)).join('')+'</tr>').join('')+'</table></div>'}
function showPath(map,r,label,start,extra){
  if(!r||!r.path)return;const p=r.path.map(q=>Object.assign({},q));
  map.setOverlay({lines:[{pts:p,colorFn:q=>altColor(q.alt),width:3.4,label,t0:r.t0}].concat(extra||[]),marks:[{lat:start.lat,lon:start.lon,label:'Start '+start.n.split(' (')[0]+' '+fHM(r.t0),color:'#18864b'},{lat:p[p.length-1].lat,lon:p[p.length-1].lon,label:'Landung '+fDH(p[p.length-1].t),color:'#c0392b',kind:'land'}]},window.boundsOf(p,0.3,0.2),'f'+label+r.t0);
}
function renderWeit(){
  const el=$('#w-head'),P=SET.far,st=FG.weit;if(!el)return;
  const num=(k,l,s)=>'<label>'+l+'<input type="number" data-far="'+k+'" step="'+s+'" value="'+P[k]+'"></label>';
  let h='<div class="card"><h2>Weitfahrt ab Hasle (Heissluft)</h2><div class="grid2">'+num('target','Mindestdistanz (km)',10)+num('minH','Fahrzeit mind. (h)',0.5)+num('maxH','Fahrzeit max. (h)',0.5)+num('maxAlt','Höhe max. (m MSL)',100)+num('clr','Abstand Gelände (m)',50)+num('sunBuf','Landung vor Sonnenuntergang (min)',5)+num('nightH','Nachtfahrt Dauer (h)',0.5)+num('moonMin','Mond mind. (%)',5)+
    '<label>Tage voraus<select data-far="days">'+[1,2,3,4,5,6,7].map(x=>'<option'+(x===P.days?' selected':'')+'>'+x+'</option>').join('')+'</select></label></div>'+
    '<div class="row" style="margin-top:8px"><button id="w-run" class="pri"'+(st.busy?' disabled':'')+'>Weit- und Nachtfahrt berechnen</button><span class="note">'+esc(st.msg||'')+'</span></div>'+(st.err?'<div class="box l2">'+esc(st.err)+'</div>':'')+'</div>';
  if(st.res){
    const dayT=[];st.res.forEach(r=>{if(!dayT.some(t=>dayKey(t)===dayKey(r.t0)))dayT.push(r.t0)});
    h+='<div class="card">'+fbar('weit',{days:dayT,we:true})+'</div>';
    const days=[...new Set(st.res.filter(r=>fpass('weit',r,'',r.t0)).map(r=>dayKey(r.t0)))];
    const bestOf=k=>st.res.filter(r=>dayKey(r.t0)===k).sort((a,b)=>a.lv-b.lv||(b.dist||0)-(a.dist||0))[0];
    const nights=FG.night.res||[];
    h+='<div class="card"><h2>Übersicht</h2>'+matrix([{h:'Weitfahrt',k:'w'},{h:'Nachtfahrt',k:'n'}],days.map(k=>({k,h:fDay(bestOf(k).t0)})),(r,c)=>{
      if(r.k==='w'){const b=bestOf(c.k);return'<td class="clk" data-wi="'+b.i+'" title="'+esc(LVN[b.lv]+(b.ok?' · '+Math.round(b.dist)+' km ab '+fHM(b.t0):''))+'">'+lamp(b.lv)+'</td>'}
      const n=nights.find(x=>dayKey(x.t)===c.k||x.date===c.k.split('.').reverse().join('-'));return n?'<td class="clk" data-ni="'+n.i+'" title="'+esc(LVN[n.lv]+' · Mond '+Math.round(n.mn.illum*100)+' %')+'">'+lamp(n.lv)+'</td>':'<td>–</td>'})+'<div class="note">Farbe = bester Start des Tages. Punkt antippen für Karte.</div></div>';
    const ok=sortRows('weit',st.res.filter(r=>r.ok&&fpass('weit',r,'',r.t0)).sort((a,b)=>a.lv-b.lv||b.dist-a.dist),{lv:r=>r.lv*1e5-r.dist,t0:r=>r.t0,dist:r=>r.dist,d6:r=>r.d6,dur:r=>r.dur,land:r=>r.end.t,ort:r=>placeTxt(r.end.lat,r.end.lon),dir:r=>B.bearing(HASLE.lat,HASLE.lon,r.end.lat,r.end.lon),alt:r=>r.maxAlt}),K='weit';
    h+='<div class="card"><h2>Weitfahrten ('+ok.length+') '+sortNote(K,'bestes Wetter, dann weiteste Strecke')+'</h2><div class="tw"><table><tr>'+sth(K,'lv','')+sth(K,'t0','Start')+sth(K,'dist','Distanz',-1)+sth(K,'d6','nach 6 h',-1)+'<th>nach 8 h</th>'+sth(K,'dur','Dauer',-1)+sth(K,'land','Landung')+sth(K,'ort','Landeort')+sth(K,'dir','Richtung')+sth(K,'alt','max. Höhe')+'<th>Hinweise</th></tr>'+
      ok.slice(0,60).map(r=>'<tr class="clk" data-wi="'+r.i+'"><td>'+lamp(r.lv)+'</td><td>'+fDH(r.t0)+'</td><td><b>'+Math.round(r.dist)+' km</b></td><td>'+Math.round(r.d6)+'</td><td>'+Math.round(r.d8)+'</td><td>'+hm(r.dur)+'</td><td>'+fHM(r.end.t)+' <span class="note">(Sonnenuntergang dort '+fHM(r.ss)+')</span></td><td>'+esc(placeTxt(r.end.lat,r.end.lon))+'</td><td>'+B.rose(B.bearing(HASLE.lat,HASLE.lon,r.end.lat,r.end.lon))+'</td><td>'+Math.round(r.maxAlt)+' m</td><td class="note">'+esc(r.notes.join(' · '))+'</td></tr>').join('')+'</table></div>'+
      '<div class="note">Landung spätestens '+P.sunBuf+' min vor Sonnenuntergang am Landeort, an Land, nicht über 1300 m. Höhe je 30 min frei gewählt (600 m bis Höhenlimit), Geländeabstand über der Geländehülle, harte Lufträume CH/IT gemieden. Lufträume in Deutschland, Frankreich und Österreich sind <b>nicht</b> geprüft.</div></div>';
    const NK='nacht',nS=sortRows(NK,nights.filter(n=>fpass('weit',n,'',n.t)).slice().sort((a,b)=>a.lv-b.lv||nDist(b)-nDist(a)),{lv:n=>n.lv*1e4-nDist(n),t:n=>n.t,km:n=>nDist(n),moon:n=>n.mn.illum,up:n=>n.mn.upShare});
    h+='<div class="card"><h2>Nachtfahrten ab Hasle (Mond) '+sortNote(NK,'bestes Wetter, dann weiteste Strecke')+'</h2><div class="tw"><table><tr>'+sth(NK,'lv','')+sth(NK,'t','Nacht')+'<th>bester Start</th>'+sth(NK,'moon','Mond',-1)+sth(NK,'up','Mond über Horizont',-1)+'<th>Bodenwetter</th>'+sth(NK,'km','Richtung (600 m ü. Grund)',-1)+'</tr>'+
      nS.map(n=>{const e=n.path&&n.path[n.path.length-1];return'<tr class="clk" data-ni="'+n.i+'"><td>'+lamp(n.lv)+'</td><td>'+fDay(n.t)+'</td><td>'+fHM(n.t)+'–'+fHM(n.t+P.nightH*3600000)+'</td><td>'+Math.round(n.mn.illum*100)+' %'+(n.mn.illum>0.95?' (Vollmond)':'')+'</td><td>'+Math.round(n.mn.upShare*100)+' %</td><td>'+(n.why.length?esc(n.why.join(', ')):'ok')+'</td><td>'+(e?Math.round(B.dist(HASLE.lat,HASLE.lon,e.lat,e.lon))+' km '+B.rose(B.bearing(HASLE.lat,HASLE.lon,e.lat,e.lon)):'–')+'</td></tr>'}).join('')+'</table></div>'+
      '<div class="note">Grün = Bodenwetter innerhalb deiner Grenzwerte über die ganze Fahrzeit, Mond mindestens '+P.moonMin+' % beleuchtet und mindestens 80 % der Zeit über dem Horizont. Mondrechnung ist eine Näherung (±5 %). Die rechtlichen Voraussetzungen für Nachtfahrten (Berechtigung, Beleuchtung, Bewilligung) prüft das Tool nicht.</div></div>';
  }
  el.innerHTML=h;markSel();
}
function renderGas(){
  const el=$('#g-head'),G=SET.gas,st=FG.gas;if(!el)return;
  const num=(k,l,s)=>'<label>'+l+'<input type="number" data-gas="'+k+'" step="'+s+'" value="'+G[k]+'"></label>';
  let h='<div class="card"><h2>Gasballon – Startorte</h2><div class="row" style="margin-bottom:8px">'+GSITES.map(s=>'<label><input type="checkbox" data-gsite="'+s.id+'"'+(G.sites.includes(s.id)?' checked':'')+'> '+esc(s.n)+'</label>').join('')+'</div><div class="grid2">'+
    num('volume','Hülle (m³)',10)+num('crew','Besatzung',1)+num('ballastKg','Ballast beim Start (kg)',25)+num('reserveKg','Landereserve (kg)',5)+num('lowH','Voller Ballast reicht (h tief)',1)+num('maxFt','Höhe max. (ft)',500)+num('minH','Fahrzeit mind. (h)',1)+num('goodH','Fahrzeit Ziel (h)',1)+num('maxH','Fahrzeit max. (h)',1)+num('seaReserveH','Nach Meer noch Ballast für (h)',0.5)+num('moonMin','Mond mind. (%)',5)+num('launchWind','Startwind max. (km/h)',1)+num('launchGust','Startböen max. (km/h)',1)+
    '<div class="lblx">Startzeiten<span class="slots">'+Object.keys(SLOTN).map(k=>'<label class="slot"><input type="checkbox" data-gslot="'+k+'"'+((G.slots||[]).includes(k)?' checked':'')+'> '+SLOTN[k]+'</label>').join('')+'</span></div>'+
    '<label>Leistungsfahrt-Ziel<select data-ggoal="1"><option value="dist"'+(G.goal!=='dur'?' selected':'')+'>Strecke (weiteste)</option><option value="dur"'+(G.goal==='dur'?' selected':'')+'>Zeit (längste Dauer)</option></select></label>'+
    '<label>Tage voraus<select data-gas="days">'+[1,2,3,4,5,6,7].map(x=>'<option'+(x===G.days?' selected':'')+'>'+x+'</option>').join('')+'</select></label></div>'+
    '<div class="row" style="margin-top:8px"><button id="g-run" class="pri"'+(st.busy?' disabled':'')+'>Gasfahrten berechnen</button><span class="note">'+esc(st.msg||'')+'</span></div>'+(st.err?'<div class="box l2">'+esc(st.err)+'</div>':'')+
    '<div class="note">Ballast max. bei '+G.crew+' Personen: '+FAR.maxBallast(G)+' kg · Startmasse '+Math.round(FAR.mass0(G))+' kg · Verbrauch tief ≈ '+(FAR.mass0(G)*FAR.rateK(G)).toFixed(1)+' kg/h (Modell aus Race Control, Flughandbuch NL-STU).</div></div>';
  if(st.res){
    const allSites=GSITES.filter(s=>st.res.some(r=>r.site.id===s.id)),dayT=[];st.res.forEach(r=>{if(!dayT.some(t=>dayKey(t)===dayKey(r.t0)))dayT.push(r.t0)});
    h+='<div class="card">'+fbar('gas',{sites:allSites,days:dayT,we:true})+'</div>';
    const fl=(SET.filt.gas||{}),sites=allSites.filter(s=>!fl.site||s.id===fl.site),days=[...new Set(st.res.filter(r=>fpass('gas',r,r.site.id,r.t0)).map(r=>dayKey(r.t0)))];
    const best=(s,k)=>st.res.filter(r=>r.site.id===s.id&&dayKey(r.t0)===k&&fpass('gas',r,r.site.id,r.t0)).sort(gasRank)[0];
    {/* Welcher Startplatz ist der beste für eine Leistungsfahrt? Ampel = Wetter der besten Fahrt dieses Startplatzes */
      const SK='gsite',gl=G.goal==='dur',okF=st.res.filter(r=>r.ok&&fpass('gas',r,r.site.id,r.t0));
      let rows=sites.map(s=>{const L=okF.filter(r=>r.site.id===s.id),top=L.slice().sort(gasRank)[0],bD=L.filter(r=>r.lv<2).sort((a,b)=>a.lv-b.lv||b.dist-a.dist)[0],bT=L.filter(r=>r.lv<2).sort((a,b)=>a.lv-b.lv||b.dur-a.dur)[0];
        return{s,top,bD,bT,lv:top?top.lv:3,n0:L.filter(r=>r.lv===0).length,n1:L.filter(r=>r.lv===1).length}});
      rows.sort((a,b)=>a.lv-b.lv||((b.top?gMet(b.top):-1)-(a.top?gMet(a.top):-1)));
      const win=rows[0];
      rows=sortRows(SK,rows,{lv:x=>x.lv*1e5-(x.top?gMet(x.top):0),site:x=>x.s.n,dist:x=>x.bD?x.bD.dist:null,dur:x=>x.bT?x.bT.dur:null,n:x=>x.n0*100+x.n1});
      const fr=r=>r?fDH(r.t0):'–';
      h+='<div class="card"><h2>Bester Startplatz für eine Leistungsfahrt – '+(gl?'Zeit':'Strecke')+' '+sortNote(SK,'bestes Wetter, dann '+(gl?'längste Dauer':'weiteste Strecke'))+'</h2>'+
        (win&&win.top?'<div class="hero l'+win.lv+'"><div class="big">'+lamp(win.lv)+' '+esc(win.s.n)+' – '+(gl?Math.round(win.top.dur/36e5)+' h':Math.round(win.top.dist)+' km')+'</div><div class="note">Start '+fDH(win.top.t0)+' ('+SLOTN[win.top.slot]+') · '+Math.round(win.top.dist)+' km in '+Math.round(win.top.dur/36e5)+' h · Landung bei '+esc(placeTxt(win.top.land.lat,win.top.land.lon))+'</div></div>':'<div class="box l2">Kein Startplatz mit möglicher Fahrt im gewählten Zeitraum.</div>')+
        '<div class="tw"><table><tr>'+sth(SK,'lv','Ampel')+sth(SK,'site','Startplatz')+sth(SK,'dist','Beste Strecke',-1)+sth(SK,'dur','Längste Dauer',-1)+sth(SK,'n','Starts grün / gelb',-1)+'</tr>'+
        rows.map(x=>'<tr class="clk"'+(x.top?' data-gi="'+x.top.i+'"':'')+'><td>'+lamp(x.top?x.lv:2)+'</td><td><b>'+esc(x.s.n)+'</b></td><td>'+(x.bD?'<b>'+Math.round(x.bD.dist)+' km</b> <span class="note">'+fr(x.bD)+' · '+Math.round(x.bD.dur/36e5)+' h</span>':'–')+'</td><td>'+(x.bT?'<b>'+Math.round(x.bT.dur/36e5)+' h</b> <span class="note">'+fr(x.bT)+' · '+Math.round(x.bT.dist)+' km</span>':'–')+'</td><td>'+x.n0+' / '+x.n1+'</td></tr>').join('')+'</table></div>'+
        '<div class="note">Ampel = Wetter der besten Fahrt dieses Startplatzes (grün = Go, gelb = mit Einschränkungen, rot = keine fahrbare Fahrt). Zeile antippen zeigt diese Fahrt auf der Karte. Ziel unter „Leistungsfahrt-Ziel“ umstellen. Berücksichtigt den Filter.</div></div>'}
    h+='<div class="card"><h2>Übersicht: Startort × Tag</h2>'+matrix(sites.map(s=>({h:esc(s.n),s})),days.map(k=>{const t=st.res.find(r=>dayKey(r.t0)===k).t0,we=/^(Sa|So)/.test(W.fT(t,{weekday:'short'}));return{k,h:(we?'<b>':'')+fDay(t)+(we?'</b>':'')}}),(r,c)=>{const b=best(r.s,c.k);return b?'<td class="clk" data-gi="'+b.i+'" title="'+esc(LVN[b.lv]+(b.ok?' · '+Math.round(b.dist)+' km, '+Math.round(b.dur/36e5)+' h':''))+'">'+lamp(b.lv)+'</td>':'<td>–</td>'})+'</div>';
    const K='gas',ok=sortRows(K,st.res.filter(r=>r.ok&&fpass(K,r,r.site.id,r.t0)).sort(gasRank),{lv:r=>r.lv*1e5-gMet(r),site:r=>r.site.n,t0:r=>r.t0,dist:r=>r.dist,dur:r=>r.dur,land:r=>r.land.t,ort:r=>placeTxt(r.land.lat,r.land.lon),moon:r=>r.moon?r.moon.illum:null,sea:r=>r.seaH||0,bal:r=>r.ballastLeft,alt:r=>r.maxFt});
    h+='<div class="card"><h2>Gasfahrten ('+ok.length+') '+sortNote(K,'bestes Wetter, dann '+(G.goal==='dur'?'längste Dauer':'weiteste Strecke'))+'</h2><div class="tw"><table><tr>'+sth(K,'lv','')+sth(K,'site','Startort')+sth(K,'t0','Start')+sth(K,'dist','Distanz',-1)+sth(K,'dur','Dauer',-1)+sth(K,'land','Landung')+sth(K,'ort','Landeort')+sth(K,'moon','Mond',-1)+sth(K,'sea','Meer')+sth(K,'bal','Ballast übrig',-1)+sth(K,'alt','max. Höhe')+'<th>Hinweise</th></tr>'+
      ok.slice(0,60).map(r=>'<tr class="clk" data-gi="'+r.i+'"><td>'+lamp(r.lv)+'</td><td>'+esc(r.site.n)+'</td><td>'+fDH(r.t0)+'<br><span class="note">'+SLOTN[r.slot]+(r.we?' · Wochenende':'')+'</span></td><td><b>'+Math.round(r.dist)+' km</b></td><td>'+Math.round(r.dur/36e5)+' h</td><td>'+fDH(r.land.t)+'</td><td>'+esc(placeTxt(r.land.lat,r.land.lon))+' · '+B.rose(B.bearing(r.site.lat,r.site.lon,r.land.lat,r.land.lon))+'</td><td>'+(r.moon?Math.round(r.moon.illum*100)+' %':'–')+'</td><td>'+(r.seaH?r.seaH.toFixed(1)+' h':'–')+'</td><td>'+Math.round(r.ballastLeft)+' kg</td><td>'+Math.round(r.maxFt/100)*100+' ft</td><td class="note">'+esc(r.notes.join(' · '))+'</td></tr>').join('')+'</table></div>'+
      '<div class="note">Höhe alle 3 h gewählt (1800 ft bis Höhenlimit), Steigen nur bei Tag oder direkt nach dem Start; jedes Steigen kostet sofort Ballast (Gasgesetz), dazu der Dauerverbrauch. Gelandet wird bei Tag an Land, nicht über 1500 m; nach einer Meeresstrecke nur mit noch '+G.seaReserveH+' h Ballast. Windfeld Europa im 3°-Raster (grob). <b>Nicht geprüft:</b> Lufträume, gesperrte Länder, Gewitter unterwegs, Vereisung, Tagesgang der Höhe durch die Sonne.</div></div>';
  }
  el.innerHTML=h;markSel();
}
/* ---------- Gasfahrt im Detail: Lufträume und Wetter entlang der Route, Vertikalprofil ---------- */
const FT=0.3048,WPL2=[1000,950,925,900,850,800,750,700,650,600,550,500];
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
async function loadAirEU(){
  if(FG.gas.air||FG.gas.airP)return FG.gas.airP;
  return FG.gas.airP=(async()=>{
    let j=null;const t0=Date.now();
    const c=await idbGet('airEU');if(c&&c.v===AIRV&&c.j)j=c.j;
    if(!j){j=airDecode(await fetch('airspace_eu.json').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}));idbSet('airEU',{v:AIRV,j})}
    FG.gas.air=j.zones;FG.gas.airInfo=j.quelle+', Stand '+j.stand;FG.gas.airMs=Date.now()-t0;MD.setAirEU&&MD.setAirEU(j.zones);
    const cat={A:'hard',P:'hard',R:'warn',MIL:'warn',CTR:'warn',TMA:'warn'};FG.gas.idx=B.buildIndex(B.prepZones(j.zones,cat,1,7000));
    FG.gas.idxAll=B.buildIndex(j.zones.map(z=>Object.assign({},z,{bi:z.b})));
  })().catch(e=>{FG.gas.air=[];FG.gas.airErr=String(e&&e.message||e)});
}
setTimeout(()=>{try{loadAirEU()}catch(e){}},2500);
function airAlong(r){
  const idx=FG.gas.idxAll;if(!idx)return[];const L=new Map();
  r.path.forEach((p,i)=>{const z=p.ft*FT,g=B.elev(p.lat,p.lon)||200;
    for(const a of B.zonesAt(idx,p.lat,p.lon)){if(!B.pip(a.pts,p.lat,p.lon))continue;const lo=a.fa?g+a.f:a.f,hi=a.ca?g+a.c:a.c,inside=z>=lo-30&&z<=hi+30;
      let e=L.get(a);if(!e)L.set(a,e={z:a,tIn:p.t,tOut:p.t,lo,hi,inside:false});e.tOut=p.t;if(inside)e.inside=true}});
  const sevOf=k=>k==='A'||k==='P'?'hard':k==='R'?'warn':'atc';
  return[...L.values()].filter(e=>e.lo<7000).map(e=>Object.assign(e,{sev:sevOf(e.z.k)})).sort((a,b)=>a.tIn-b.tIn);
}
/* Detailansicht jeder gerechneten Fahrt: Wetter, Wolken, Inversionen, Wind auf Fahrhöhe und Lufträume entlang des Fahrwegs */
const DET={};
function asRoute(x,title,kind,site){
  const t0=x.t0!=null?x.t0:x.t,p0=x.path||[];
  const path=p0.map(p=>({lat:p.lat,lon:p.lon,t:p.t!=null?p.t:t0+(p.min||0)*60000,ft:p.ft!=null?p.ft:(p.alt||0)/FT}));
  const e=path[path.length-1]||{t:t0};
  return{kind:kind||'hot',title,key:(kind||'hot')+'|'+title+'|'+t0,path,t0,land:{lat:e.lat,lon:e.lon,t:e.t},dist:x.dist!=null?x.dist:(x.dflown!=null?x.dflown:(path.length?B.dist(path[0].lat,path[0].lon,e.lat,e.lon):0)),site:site||x.site||{n:'Hasle'}};
}
function gasDetail(r){return routeDetail(Object.assign(r,{kind:'gas',key:'gas|'+r.i+'|'+r.t0,title:'Gasfahrt '+r.site.n+' · '+fDH(r.t0)+' → '+fDH(r.land.t)+' · '+Math.round(r.dist)+' km'}),'#g-detail')}
async function routeDetail(r,sel){
  const el=$(sel);if(!el||!r||!r.path||r.path.length<2)return;
  if(DET[sel]&&DET[sel].key===r.key&&el.innerHTML)return;DET[sel]=r;
  el.innerHTML='<div class="card"><h2>'+esc(r.title||'Fahrt')+'</h2><div class="note">Lade Wetter und Lufträume entlang des Fahrwegs …</div></div>';
  await loadAirEU();
  const gas=r.kind==='gas',dur=(r.land.t-r.t0)/36e5,step=gas?3*36e5:(dur>4?36e5:dur>2?30*6e4:20*6e4),pts=[];
  for(const p of r.path)if(!pts.length||p.t-pts[pts.length-1].t>=step-1)pts.push(p);
  if(pts[pts.length-1]!==r.path[r.path.length-1])pts.push(r.path[r.path.length-1]);
  let wx=null,err='';
  try{const vars=['cape','precipitation','cloud_cover_low','cloud_cover_mid','cloud_cover_high','freezing_level_height','wind_speed_10m','wind_direction_10m','wind_gusts_10m','visibility','temperature_2m'].concat(...WPL2.map(p=>['temperature_'+p+'hPa','relative_humidity_'+p+'hPa','cloud_cover_'+p+'hPa','geopotential_height_'+p+'hPa','wind_speed_'+p+'hPa','wind_direction_'+p+'hPa']));
    const j=await W.om('https://api.open-meteo.com/v1/forecast?'+B.qs({latitude:pts.map(p=>p.lat.toFixed(2)).join(','),longitude:pts.map(p=>p.lon.toFixed(2)).join(','),hourly:vars.join(','),forecast_days:8,wind_speed_unit:'kmh',timezone:'GMT'}));
    const L=Array.isArray(j)?j:[j];wx=pts.map((p,k)=>{const o=L[k];if(!o)return null;const t=o.hourly.time.map(s=>Date.parse(s+':00Z')),i=Math.max(0,Math.min(t.length-1,Math.round((p.t-t[0])/3600000))),H=o.hourly,g=(n)=>H[n]?H[n][i]:null;
      const lev=WPL2.map(q=>({p:q,z:g('geopotential_height_'+q+'hPa'),T:g('temperature_'+q+'hPa'),rh:g('relative_humidity_'+q+'hPa'),cc:g('cloud_cover_'+q+'hPa'),ws:g('wind_speed_'+q+'hPa'),wd:g('wind_direction_'+q+'hPa')})).filter(l=>l.z!=null&&l.T!=null&&l.z>(o.elevation||0)+20).sort((a,b)=>a.z-b.z);
      const inv=[];for(let k2=1;k2<lev.length;k2++){const d=lev[k2].T-lev[k2-1].T;if(d>0.3)inv.push({lo:lev[k2-1].z,hi:lev[k2].z,dT:d})}
      const zb=p.ft*FT;let lb=null;for(let k2=1;k2<lev.length;k2++)if(zb>=lev[k2-1].z&&zb<=lev[k2].z){const w=(zb-lev[k2-1].z)/(lev[k2].z-lev[k2-1].z),a=lev[k2-1],b=lev[k2];lb={T:a.T+(b.T-a.T)*w,rh:a.rh+(b.rh-a.rh)*w,cc:(a.cc||0)+((b.cc||0)-(a.cc||0))*w,ws:a.ws!=null&&b.ws!=null?a.ws+(b.ws-a.ws)*w:null,wd:(w<.5?a:b).wd}}
      if(!lb&&lev.length)lb=zb<lev[0].z?lev[0]:lev[lev.length-1];
      return{p,lev,inv,lb,cape:g('cape'),pr:g('precipitation'),cl:g('cloud_cover_low'),cm:g('cloud_cover_mid'),chh:g('cloud_cover_high'),fz:g('freezing_level_height'),w:g('wind_speed_10m'),wd10:g('wind_direction_10m'),gu:g('wind_gusts_10m'),vis:g('visibility'),t2:g('temperature_2m')}})}
  catch(e){err=W.errText(e)}
  if(DET[sel]!==r)return;renderGasDetail(r,wx,airAlong(r),err,el);
}
function profSvg(r,wx,air){
  const Wd=940,Hh=360,L=54,Rm=12,Tp=12,Bt=58,gasK=r.kind==='gas',hrs=Math.max(gasK?6:1,(r.land.t-r.t0)/3600000),mx=Math.max(...r.path.map(p=>p.ft)),top=gasK?Math.max(12000,Math.ceil((mx+3000)/2000)*2000):Math.max(5000,Math.ceil((mx+2000)/1000)*1000),pw=Wd-L-Rm,ph=Hh-Tp-Bt;
  const X=h=>L+pw*Math.max(0,Math.min(1,h/hrs)),Y=ft=>Tp+ph*(1-Math.max(0,Math.min(1,ft/top))),hOf=t=>(t-r.t0)/3600000;
  let s='<svg viewBox="0 0 '+Wd+' '+Hh+'" style="width:100%;height:auto;font:11px system-ui,sans-serif" role="img" aria-label="Vertikalprofil der Fahrt"><rect x="'+L+'" y="'+Tp+'" width="'+pw+'" height="'+ph+'" fill="#eef4fb"/>';
  let n0=null;r.path.forEach((p,i)=>{const night=FAR.sunElev(p.lat,p.lon,p.t)<0;if(night&&n0==null)n0=p.t;if((!night||i===r.path.length-1)&&n0!=null){s+='<rect x="'+X(hOf(n0))+'" y="'+Tp+'" width="'+Math.max(1,X(hOf(p.t))-X(hOf(n0)))+'" height="'+ph+'" fill="#1f2a44" opacity=".14"/>';n0=null}});
  if(wx)wx.forEach((w,k)=>{if(!w)return;const h0=k?hOf((wx[k-1]?wx[k-1].p.t:w.p.t)+(w.p.t-(wx[k-1]?wx[k-1].p.t:w.p.t))/2):0,nx=wx[k+1],h1=nx?hOf(w.p.t+(nx.p.t-w.p.t)/2):hrs;
    w.lev.forEach((l,j)=>{const a=j?(w.lev[j-1].z+l.z)/2:l.z-150,b=j<w.lev.length-1?(l.z+w.lev[j+1].z)/2:l.z+400,cc=l.cc!=null?l.cc:(l.rh>=97?80:0);if(cc>=10)s+='<rect x="'+X(h0)+'" y="'+Y(b/FT)+'" width="'+Math.max(1,X(h1)-X(h0))+'" height="'+Math.max(1,Y(a/FT)-Y(b/FT))+'" fill="#7f8a99" opacity="'+(cc/100*0.6).toFixed(2)+'"><title>Wolken '+Math.round(cc)+' % auf '+Math.round(l.z/FT/100)*100+' ft</title></rect>'});
    w.inv.forEach(v=>{s+='<rect x="'+X(h0)+'" y="'+Y(v.hi/FT)+'" width="'+Math.max(1,X(h1)-X(h0))+'" height="'+Math.max(2,Y(v.lo/FT)-Y(v.hi/FT))+'" fill="none" stroke="#e67e22" stroke-width="'+(v.dT>=2?2.2:1.2)+'" stroke-dasharray="4 2"><title>Inversion +'+v.dT.toFixed(1)+' K zwischen '+Math.round(v.lo/FT/100)*100+' und '+Math.round(v.hi/FT/100)*100+' ft</title></rect>'});
    if(w.fz!=null)s+='<line x1="'+X(h0)+'" x2="'+X(h1)+'" y1="'+Y(w.fz/FT)+'" y2="'+Y(w.fz/FT)+'" stroke="#1f6fd1" stroke-width="1.5" stroke-dasharray="6 3"><title>Nullgradgrenze '+Math.round(w.fz/FT/100)*100+' ft</title></line>';
    const st=w.cape>=800||(w.cape>=300&&w.pr>=0.5)?2:w.cape>=300||w.pr>=0.3?1:0;s+='<rect x="'+X(h0)+'" y="'+(Hh-Bt+24)+'" width="'+Math.max(1,X(h1)-X(h0))+'" height="9" fill="'+['#1fa35c','#f2c200','#d93025'][st]+'"><title>CAPE '+Math.round(w.cape||0)+' J/kg, Niederschlag '+(w.pr||0).toFixed(1)+' mm/h</title></rect>'});
  air.forEach(a=>{const c=a.sev==='hard'?'#d93025':a.sev==='warn'?'#e67e22':'#2a5bd7';s+='<rect x="'+X(hOf(a.tIn)-0.25)+'" y="'+Y(Math.min(top,a.hi/FT))+'" width="'+Math.max(3,X(hOf(a.tOut)+0.25)-X(hOf(a.tIn)-0.25))+'" height="'+Math.max(2,Y(a.lo/FT)-Y(Math.min(top,a.hi/FT)))+'" fill="'+c+'" fill-opacity="'+(a.inside?0.28:0.12)+'" stroke="'+c+'" stroke-width="'+(a.inside?1.6:0.8)+'"><title>'+esc(a.z.n)+' ('+esc(a.z.cl||a.z.ty)+') '+Math.round(a.lo/FT/100)*100+'–'+(a.hi>=90000?'UNL':Math.round(a.hi/FT/100)*100+' ft')+(a.inside?' – wird durchfahren':' – unter-/überfahren')+'</title></rect>'});
  for(let ft=0;ft<=top;ft+=top>16000?4000:top>8000?2000:1000)s+='<line x1="'+L+'" x2="'+(Wd-Rm)+'" y1="'+Y(ft)+'" y2="'+Y(ft)+'" stroke="#9aa3af" stroke-width=".5"/><text x="'+(L-5)+'" y="'+(Y(ft)+4)+'" text-anchor="end">'+(ft?ft/1000+'k ft':'0')+'</text>';
  {const gp=[];for(const p of r.path){const g=B.elev(p.lat,p.lon);if(g!=null)gp.push(X(hOf(p.t)).toFixed(1)+','+Y(g/FT).toFixed(1))}if(gp.length>1){const a=gp[0].split(','),z=gp[gp.length-1].split(',');s+='<polygon points="'+a[0]+','+(Tp+ph)+' '+gp.join(' ')+' '+z[0]+','+(Tp+ph)+'" fill="#a98b5b" opacity=".55"><title>Gelände unter dem Fahrweg</title></polygon>'}}
  for(let hh=0;hh<=hrs;hh+=hrs>36?6:hrs>12?3:hrs>4?1:0.5)s+='<line x1="'+X(hh)+'" x2="'+X(hh)+'" y1="'+Tp+'" y2="'+(Hh-Bt)+'" stroke="#9aa3af" stroke-width=".5"/><text x="'+X(hh)+'" y="'+(Hh-Bt+14)+'" text-anchor="middle">'+fHM(r.t0+hh*3600000)+'</text>';
  s+='<polyline fill="none" stroke="#111" stroke-width="2.6" points="'+r.path.map(p=>X(hOf(p.t)).toFixed(1)+','+Y(p.ft).toFixed(1)).join(' ')+'"/>';
  s+='<text x="'+L+'" y="'+(Hh-6)+'">Unwetter-Streifen: grün ruhig · gelb Schauer möglich · rot Gewitter. Grau = Wolken, orange gestrichelt = Inversion, blau gestrichelt = Nullgradgrenze, dunkel = Nacht.</text></svg>';
  return s;
}
function renderGasDetail(r,wx,air,err,el){
  el=el||$('#g-detail');if(!el)return;const f0=(v,n)=>v==null||v!==v?'–':(+v).toFixed(n||0),ftr=m=>Math.round(m/FT/100)*100;
  let h='<div class="card"><h2>'+esc(r.title||('Fahrt '+fDH(r.t0)))+'</h2><div class="note">Start '+fDH(r.t0)+' · Landung '+fDH(r.land.t)+' · '+Math.round(r.dist)+' km · Dauer '+hm(r.land.t-r.t0)+'</div>';
  if(err)h+='<div class="box l1">Wetter entlang der Route nicht geladen: '+esc(err)+'</div>';
  h+='<h3>Vertikalprofil</h3>'+profSvg(r,wx,air);
  const hard=air.filter(a=>a.inside&&a.sev==='hard'),inn=air.filter(a=>a.inside);
  h+='<h3>Lufträume entlang der Route ('+air.length+', davon '+inn.length+' in Fahrhöhe)</h3>'+(hard.length?'<div class="box l2">Achtung: '+hard.map(a=>esc(a.z.n)).join(', ')+' in Fahrhöhe – Route so nicht zulässig.</div>':'')+
    '<div class="tw"><table><tr><th></th><th>Luftraum</th><th>Art</th><th>Untergrenze</th><th>Obergrenze</th><th>Zeit</th><th>in Fahrhöhe?</th><th>Hinweis</th></tr>'+
    air.map(a=>'<tr><td>'+lamp(a.inside?(a.sev==='hard'?2:1):0)+'</td><td>'+esc(a.z.n)+' <span class="note">'+esc(a.z.cc||'')+'</span></td><td>'+esc((a.z.cl&&a.z.cl!=='UNC'?'Klasse '+a.z.cl+' ':'')+a.z.ty)+'</td><td>'+(a.lo<=50?'Boden':ftr(a.lo)+' ft')+'</td><td>'+(a.hi>=90000?'unbegrenzt':ftr(a.hi)+' ft')+'</td><td>'+fDH(a.tIn)+'–'+fHM(a.tOut)+'</td><td>'+(a.inside?'<b>ja</b>':'nein')+'</td><td class="note">'+(a.sev==='hard'?'Klasse A / Verbot – meiden':a.sev==='warn'?'Aktivierung prüfen (NOTAM/AUP)':'Freigabe / Funk')+'</td></tr>').join('')+'</table></div><div class="note">Quelle: '+esc(FG.gas.airInfo||'openAIP')+'. Fehlende Länder (z. B. GB, HU, SK, SI, HR, SE) sind nicht geprüft. Kein amtliches AIP.</div>';
  if(wx){h+='<h3>Wetter unterwegs ('+(r.kind==='gas'?'alle 3 h':'entlang des Fahrwegs')+')</h3><div class="tw"><table><tr><th>Zeit</th><th>Position</th><th>Höhe</th><th>Wind auf Fahrhöhe</th><th>Temp. auf Fahrhöhe</th><th>Wolken auf Fahrhöhe</th><th>Wolkenschichten</th><th>Inversionen</th><th>Nullgrad</th><th>Gewitter / Regen</th><th>Boden</th></tr>'+
    wx.map(w=>{if(!w)return'';const p=w.p,lay=[];let cur=null;w.lev.forEach(l=>{const cc=l.cc!=null?l.cc:0;if(cc>=40){if(cur&&l.z-cur.hi<900){cur.hi=l.z;cur.cc=Math.max(cur.cc,cc)}else{cur={lo:l.z,hi:l.z,cc};lay.push(cur)}}});
      const inC=w.lb&&((w.lb.cc||0)>=50||(w.lb.rh||0)>=97),st=w.cape>=800||(w.cape>=300&&w.pr>=0.5)?2:w.cape>=300||w.pr>=0.3?1:0;
      return'<tr><td>'+fDH(p.t)+'</td><td>'+esc(placeTxt(p.lat,p.lon))+(FAR.isLand(p.lat,p.lon)===false?' <b>(Meer)</b>':'')+'</td><td>'+Math.round(p.ft/100)*100+' ft</td><td>'+(w.lb&&w.lb.ws!=null?f0(w.lb.ws)+' km/h aus '+B.rose(w.lb.wd):'–')+'</td><td>'+(w.lb?f0(w.lb.T,1)+' °C':'–')+'</td><td>'+(w.lb?(inC?'<b>in Wolken</b> ':'')+f0(w.lb.cc)+' %':'–')+'</td><td>'+(lay.length?lay.map(l=>ftr(l.lo)+'–'+ftr(l.hi)+' ft ('+Math.round(l.cc)+' %)').join('<br>'):'keine')+'</td><td>'+(w.inv.length?w.inv.map(v=>'+'+v.dT.toFixed(1)+' K bei '+ftr(v.lo)+'–'+ftr(v.hi)+' ft'+(p.ft*FT>=v.lo-150&&p.ft*FT<=v.hi+150?' <b>(Fahrhöhe)</b>':'')).join('<br>'):'keine')+'</td><td>'+(w.fz!=null?ftr(w.fz)+' ft':'–')+'</td><td>'+lamp(st)+' CAPE '+f0(w.cape)+(w.pr?', '+f0(w.pr,1)+' mm/h':'')+'</td><td>'+(w.t2!=null?f0(w.t2,0)+' °C · ':'')+'Wind '+f0(w.w)+(w.wd10!=null?' aus '+B.rose(w.wd10):'')+' | Böen '+f0(w.gu)+' km/h'+(w.vis!=null&&w.vis<3000?', Sicht '+f0(w.vis/1000,1)+' km':'')+'</td></tr>'}).join('')+'</table></div>'+
    '<div class="note">Wetter: Open-Meteo (Bestes Modell), je Wegpunkt zur Durchfahrtszeit. Inversion = Temperatur nimmt zwischen zwei Druckflächen mit der Höhe zu (Auflösung grob, ca. 300–600 m). Unter einer Inversion fährt ein Gasballon ruhig und braucht wenig Ballast, beim Durchsteigen kostet sie Ballast. Wolken auf Fahrhöhe = Bedeckungsgrad der Modellschicht; Vereisung bei Wolken unter der Nullgradgrenze beachten.</div>'}
  el.innerHTML=h+'</div>';
}
/* ausgewählte Fahrt in Tabellen und Übersicht markieren */
function markSel(){const mk=(attr,v)=>document.querySelectorAll('['+attr+']').forEach(el=>el.classList.toggle('sel',v!=null&&el.getAttribute(attr)===String(v)));
  mk('data-gi',FG.gas.sel);mk('data-wi',FG.weit.sel);mk('data-ni',FG.night.sel)}
const selTitle=(id,txt)=>{const el=$(id);if(el)el.innerHTML='<span class="seltag">Ausgewählt</span>'+esc(txt)};
const toMap=id=>{const el=$(id);if(el&&el.closest('.card')&&el.closest('.card').scrollIntoView)el.closest('.card').scrollIntoView({behavior:'smooth',block:'start'})};
function bindFar(){
  document.addEventListener('click',e=>{const t=e.target;
    if(t.closest('#w-run'))runWeit();else if(t.closest('#g-run'))runGas();
    const wi=t.closest('[data-wi]'),ni=t.closest('[data-ni]'),gi=t.closest('[data-gi]');
    if(wi&&FG.weit.res){const r=FG.weit.res[+wi.dataset.wi];if(r&&r.ok){FG.weit.sel=r.i;FG.night.sel=null;showPath(W.mapW,r,Math.round(r.dist)+' km',HASLE);selTitle('#w-maptitle','Weitfahrt · Start '+fDH(r.t0)+' · '+Math.round(r.dist)+' km in '+hm(r.dur));markSel();toMap('#w-maptitle');routeDetail(asRoute(r,'Weitfahrt ab Hasle · '+fDH(r.t0)+' · '+Math.round(r.dist)+' km'),'#w-detail')}}
    if(ni&&FG.night.res){const n=FG.night.res.find(x=>x.i===+ni.dataset.ni);if(n&&n.path){FG.night.sel=n.i;FG.weit.sel=null;showPath(W.mapW,{path:n.path,t0:n.t},'Nacht '+Math.round(n.mn.illum*100)+' % Mond',HASLE);selTitle('#w-maptitle','Nachtfahrt · '+fDH(n.t)+' · Mond '+Math.round(n.mn.illum*100)+' %');markSel();toMap('#w-maptitle');routeDetail(asRoute(Object.assign({t0:n.t},n),'Nachtfahrt ab Hasle · '+fDH(n.t)+' · Mond '+Math.round(n.mn.illum*100)+' %'),'#w-detail')}}
    if(gi&&FG.gas.res){const r=FG.gas.res[+gi.dataset.gi];if(r&&r.ok){FG.gas.sel=r.i;showPath(W.mapG,{path:r.path.map(p=>Object.assign({},p)),t0:r.t0},Math.round(r.dist)+' km',r.site);selTitle('#g-maptitle','Gasfahrt '+r.site.n+' · '+fDH(r.t0)+' · '+Math.round(r.dist)+' km in '+Math.round(r.dur/36e5)+' h');markSel();toMap('#g-maptitle');gasDetail(r)}}
  });
  document.addEventListener('change',e=>{const t=e.target;
    if(t.dataset.far){const v=+t.value;if(v===v){SET.far[t.dataset.far]=v;W.saveSet()}}
    else if(t.dataset.ggoal){SET.gas.goal=t.value==='dur'?'dur':'dist';W.saveSet();renderGas()}
    else if(t.dataset.gas){const v=+t.value;if(v===v)SET.gas[t.dataset.gas]=v;W.saveSet()}
    else if(t.dataset.gslot){const k=t.dataset.gslot;SET.gas.slots=Object.keys(SLOTN).filter(x=>x===k?t.checked:(SET.gas.slots||[]).includes(x));W.saveSet()}
    else if(t.dataset.gweek){SET.gas.weekend=t.checked;W.saveSet()}
    else if(t.dataset.gsite){const id=t.dataset.gsite;SET.gas.sites=GSITES.map(s=>s.id).filter(x=>x===id?t.checked:SET.gas.sites.includes(x));W.saveSet()}});
}
function bootFar(){
  W.mapW=new window.VMap($('#w-map'));W.mapG=new window.VMap($('#g-map'),{eu:true});
  W.mapW.fit({minLat:44,maxLat:51,minLon:2,maxLon:14});W.mapG.fit({minLat:36,maxLat:62,minLon:-10,maxLon:32});
  fetch('land.json').then(r=>r.json()).then(j=>{FAR.setLand(j);MD.setLand&&MD.setLand(j)}).catch(()=>{});
  bindFar();renderWeit();renderGas();
}
W.sortRender.gas=()=>renderGas();W.sortRender.gsite=()=>renderGas();W.sortRender.weit=()=>renderWeit();W.sortRender.nacht=()=>renderWeit();
window.BWF.boot=bootFar;window.BWF.nightEval=nightEval;
})();
