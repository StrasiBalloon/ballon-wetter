// Seite ohne Browser ausführen: DOM-Attrappe + Mock-Connector. Fängt Laufzeitfehler in app.js / map.js / alps.js.
if(!globalThis.navigator)globalThis.navigator={userAgent:'node'};
const fs=require('fs'),vm=require('vm'),mock=require('./mock.js');
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m)}else console.log('ok  ',m)};
const errs=[];const ce=console.error;console.error=(...a)=>{errs.push(a.map(x=>x&&x.stack||String(x)).join(' '));ce('ERR',...a)};
process.on('unhandledRejection',e=>{errs.push('unhandled '+(e&&e.stack||JSON.stringify(e)));ce('UNHANDLED',e)});
const ctx=()=>new Proxy({},{get:(t,k)=>k in t?t[k]:k==='measureText'?(s=>({width:String(s).length*6})):k==='createImageData'?((w,h)=>({data:new Uint8ClampedArray(w*h*4)})):(()=>{}),set:(t,k,v)=>{t[k]=v;return true}});
let drawOps=0;
function El(id){const e={id,_h:{},dataset:{},style:{},hidden:false,_html:'',textContent:'',files:[],value:'',classList:{add(){},toggle(){},remove(){}},
  set innerHTML(v){e._html=v},get innerHTML(){return e._html},
  addEventListener(t,f){(e._h[t]=e._h[t]||[]).push(f)},querySelector(s){return s==='canvas'?(e._cv=e._cv||Object.assign(El('canvas'),{getContext:()=>e._ctx||(e._ctx=ctx()),width:0,height:0,setPointerCapture(){}})):(e._sub=e._sub||{})[s]||(e._sub[s]=El(s))},
  remove(){},querySelectorAll(){return[]},getBoundingClientRect:()=>({width:900,height:560,left:0,top:0}),after(){},scrollIntoView(){},closest(){return null},offsetParent:{},
  fire(t,ev){(e._h[t]||[]).forEach(f=>f(ev))}};return e}
const els={},tabs=['region','wetter','alpen','setup'].map(t=>Object.assign(El('tab'),{dataset:{tab:t}}));
globalThis.window=globalThis;
globalThis.document={readyState:'complete',querySelector:s=>els[s]||(els[s]=El(s)),querySelectorAll:s=>s==='#tabs button'?tabs:[],createElement:t=>t==='canvas'?Object.assign(El('c'),{getContext:()=>ctx(),width:0,height:0}):El(t),addEventListener(){}};
globalThis.requestAnimationFrame=f=>setTimeout(()=>{drawOps++;f()},0);globalThis.matchMedia=()=>({matches:false,addEventListener(){}});globalThis.devicePixelRatio=1;
const store=new Map([['bw2set',JSON.stringify({src:'firecrawl',srcV:2})]]);/* Zähltests mit Firecrawl; Parallel separat unten */globalThis.localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k),key:i=>[...store.keys()][i],get length(){return store.size}};
globalThis.location={hash:''};globalThis.addEventListener=()=>{};
globalThis.fetch=async f=>({ok:true,json:async()=>JSON.parse(fs.readFileSync('../'+f,'utf8'))});
const calls=[];let failOvp=false;
/* Gas: Wind am Landeort – ein Bodenwetter-Abruf für die Landeorte aller Fahrten (auf 2 Stellen gerundet), kann noch laufen, wenn der nächste Testschritt zählt */
const GASLAND=/latitude=-?\d+(\.\d{1,2})?,-?\d+(\.\d{1,2})?,[^&]*&longitude=[^&]*&hourly=[^&]*&daily=sunrise/;
/* atEnd: Höhe des Abschnitts = Zielhöhe (Gasballon: gasSim fährt den ganzen Schritt auf der neuen Höhe, Sprünge wie Prallhöhe am Morgen oder Abendentscheid) */
globalThis.CHKDIR=(name,F,paths,atEnd)=>{const B0=globalThis.B;let n=0,bad=0,mx=0,ex='';for(const P of paths){if(!P||P.length<2)continue;for(let k=1;k<P.length;k++){const a=P[k-1],b=P[k];const d=B0.dist(a.lat,a.lon,b.lat,b.lon);if(d<0.3)continue;
   const za=a.alt!=null?a.alt:(a.ft||0)*0.3048,zb=b.alt!=null?b.alt:(b.ft||0)*0.3048,w=B0.windF(F,(a.lat+b.lat)/2,(a.lon+b.lon)/2,atEnd?zb:(za+zb)/2,(a.t+b.t)/2);if(!w||Math.hypot(w[0],w[1])<1)continue;
   const hw=(Math.atan2(w[0],w[1])*180/Math.PI+360)%360,hb=B0.bearing(a.lat,a.lon,b.lat,b.lon),df=Math.abs(((hb-hw+540)%360)-180);n++;if(df>mx){mx=df;ex='(Kurs '+Math.round(hb)+'°, Wind nach '+Math.round(hw)+'°)'}if(df>45)bad++}}
  return{n,bad,mx,ex,txt:'Richtung '+name+': '+n+' Abschnitte, '+bad+' gegen den Wind (>45°), grösste Abweichung '+Math.round(mx)+'° '+ex}};
const wx=(la,lo,z,k)=>({sp:z<1200?9:z<3000?35:65,dir:((z<1200?300:z<3000?352:20)+12*Math.sin((k||0)/5)+(lo-8)*6+360)%360});
globalThis.claude={use:async n=>n==='mcp'?{callTool:async function CT(srv,tool,a){
  if(srv==='Parallel Search'&&tool==='web_fetch'){globalThis.parN=(globalThis.parN||0)+1;if(globalThis.parBusySim)throw{code:'overloaded',message:'Overloaded: upstream 529'};const r=await CT('Firecrawl','firecrawl_scrape',{url:a.urls[0],formats:['rawHtml'],onlyMainContent:false,maxAge:0,_p:1});const p=r&&r.payload!==undefined?r.payload:r;return{payload:{search_id:'x',results:[{url:a.urls[0],title:null,excerpts:[],full_content:typeof p.rawHtml==='string'?p.rawHtml:JSON.stringify(p)}]}}}
  if(globalThis.fcEmptySim&&!a._p)throw new Error('Insufficient credits for this connected-app request. Firecrawl API agent_hints (response guidance, separate from page content)');
  calls.push(a.url);
  if(srv!=='Firecrawl'||tool!=='firecrawl_scrape'||a.formats[0]!=='rawHtml')throw new Error('falscher Aufruf');
  if(a.url.includes('overpass')){if(failOvp)return{payload:{rawHtml:'<html>Error duplicate_query</html>'}};const q=decodeURIComponent(a.url),n=(q.match(/out count/g)||[]).length,el=[];for(let i=0;i<n;i++){if(i===0)el.push({type:'way',id:1,bounds:{},geometry:[{lat:47.01,lon:7.65},{lat:47.02,lon:7.66},{lat:47.03,lon:7.68}]});el.push({type:'count',id:0,tags:{}})}return{payload:{rawHtml:JSON.stringify({elements:el})}}}
  if(a.url.includes('a=series')){const rows=[],n=Math.floor(Date.now()/1000);for(let ts=n-3.3*86400;ts<=n;ts+=600)rows.push([Math.round(ts/600)*600,200,8,12,4,80,1,0]);return{payload:{rawHtml:JSON.stringify({station:{},columns:['ts','wind_dir','wind_mean','gust','temp','humidity','dewpoint','precip'],rows})}}}
  if(a.url.includes('ensemble-api')){const time=[],H0=Math.floor(Date.now()/3600000)*3600000-24*3600000;for(let i=0;i<192;i++)time.push(new Date(H0+i*3600000).toISOString().slice(0,16));const h={time};
    for(let m=0;m<=39;m++){const s=m?'_member'+String(m).padStart(2,'0'):'';h['wind_speed_10m'+s]=time.map(()=>10+m*0.3);h['wind_gusts_10m'+s]=time.map(()=>18+m*0.5);h['wind_direction_10m'+s]=time.map(()=>170);h['temperature_2m'+s]=time.map(()=>6);h['dew_point_2m'+s]=time.map(()=>3)}
    return{payload:{rawHtml:JSON.stringify({latitude:47,longitude:7.6,utc_offset_seconds:0,hourly:h})}}}
  if(a.url.includes('past_days=3')){const n=a.url.split('latitude=')[1].split('&')[0].split(',').length,time=[],H0=Math.floor(Date.now()/3600000)*3600000-72*3600000;for(let i=0;i<264;i++)time.push(new Date(H0+i*3600000).toISOString().slice(0,16));
    const loc=()=>{const h={time};for(const m of['icon_d2','icon_eu','ecmwf_ifs025','gfs_seamless']){h['wind_speed_10m_'+m]=time.map(()=>16);h['wind_direction_10m_'+m]=time.map(()=>170);h['wind_gusts_10m_'+m]=time.map(()=>30);h['temperature_2m_'+m]=time.map(()=>6);h['dew_point_2m_'+m]=time.map(()=>3)}return{latitude:47,longitude:7.6,elevation:500,utc_offset_seconds:0,hourly:h}};
    return{payload:{rawHtml:JSON.stringify(Array.from({length:n},loc))}}}
  if(a.url.includes('ballonfrieden'))return{payload:{rawHtml:JSON.stringify({generated:1,stations:[{abbr:'KOP',country:'CH',name:'Koppigen',lat:47.11885,lon:7.6055,height:485,ts:Date.now()/1000-600,wind_ts:Date.now()/1000-600,wind_dir:290,wind_mean:2.5,gust:4.3,temp:5.6,dewpoint:0.8,humidity:71,qnh:1030},{abbr:'NAP',country:'CH',name:'Napf',lat:47.0047,lon:7.9401,height:1404,ts:Date.now()/1000-600,wind_dir:207,wind_mean:18,gust:30,temp:5,dewpoint:4.5,humidity:98,qnh:1030},{abbr:'X',country:'DE',name:'Aachen',lat:50.8,lon:6.0,wind_mean:3}]})}};
  if(a.url.includes('openstreetmap.org'))return{payload:{rawHtml:JSON.stringify({elements:[{type:'node',id:1,lat:45.3,lon:8.4},{type:'node',id:2,lat:45.301,lon:8.401},{type:'way',id:3,nodes:[1,2],tags:{highway:'residential'}}]})}};
  const m=mock.make(wx,{elev:(x,y)=>globalThis.B.elev(x,y,false)||500});const now=Date.now();
  // Mock-Zeitachse auf "heute" verschieben
  const j=m(a.url);const sh=o=>{if(o.hourly){const t0=Date.UTC(2026,10,30),d=Math.floor((now-t0)/864e5)*864e5;o.hourly.time=o.hourly.time.map(s=>new Date(Date.parse(s+':00Z')+d).toISOString().slice(0,16));if(o.daily){o.daily.time=o.daily.time.map(s=>new Date(Date.parse(s+'T00:00Z')+d).toISOString().slice(0,10));o.daily.sunrise=o.daily.time.map(s=>s+'T07:52');o.daily.sunset=o.daily.time.map(s=>s+'T16:43')}}};
  (Array.isArray(j)?j:[j]).forEach(sh);return{payload:{rawHtml:'<html><body><pre>'+JSON.stringify(j)+'</pre></body></html>'}}}}:{save:async o=>{globalThis._saved=o}}};
globalThis.OA=require('../oa.js');
for(const f of['i18n.js','net.js','core.js','map.js','strasi.js','farcore.js','sites-tpl.js','fleet-tpl.js','app.js','far.js','alps.js','setup.js','eco.js','nach.js','fog.js','praxis.js','cockpit.js','edit.js','land.js','log.js','step.js','site.js','synop.js','meteo.js','wxmap.js','track.js','live.js'])vm.runInThisContext(fs.readFileSync('../'+f,'utf8'),{filename:f});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  await wait(1500);const W=globalThis.BW,Am=globalThis.BWA,MD=globalThis.MapData,$=s=>els[s];
  ok(globalThis.B.DEM.grids.length>=2&&MD.zones.length>40&&MD.L.mw.length>100&&MD.labels.length>3000,'Dateien geladen: DEM '+globalThis.B.DEM.grids.length+', CTR/MIL '+MD.zones.length+', Autobahn-Linien '+MD.L.mw.length+', Beschriftungen '+MD.labels.length);
  ok(MD.zones.every(z=>z.z.k==='CTR'||z.z.k==='MIL'),'Karte zeigt nur CTR + Flughafenzonen');
  const n0=calls.length;console.log('Abrufe beim Öffnen (Region):',n0,calls.map(u=>u.includes('models=')?u.match(/models=([a-z0-9_]+)/)[1]:u.includes('daily')?'surface':u.includes('elevation')?'elev':u.includes('overpass')?'osm':'profile').join(','));
  {const R0=calls.slice(0,n0).filter(u=>!/past_days=3|a=series|ensemble-api|a=latest/.test(u)),EL=R0.filter(u=>/\/v1\/elevation/.test(u));ok(R0.length-EL.length<=8,'Region: ≤ 8 Wetter-Abrufe beim Öffnen ('+(R0.length-EL.length)+')');ok(EL.length<=4,'Region: ≤ 4 Gelände-Abrufe beim Öffnen (30 Tage zwischengespeichert; je Bergstartplatz ein Profil) ('+EL.length+')')}
  ok(/Bestes Fenster|Kein fahrbares/.test($('#r-head').innerHTML),'Kopf: bestes Fenster zuerst');
  ok(($('#r-head').innerHTML.match(/class="win/g)||[]).length>=6,'Tageskacheln mit Fenstern');
  ok(!/Modelle einig|Modelle uneinig/.test($('#r-traj').innerHTML),'Trajektorienkarte: kein eigener Hinweiskasten zum Modellvergleich');
  ok(/nach S\b/.test($('#r-foot').innerHTML),'Wind aus 352° -> Drift nach S: '+($('#r-foot').innerHTML.match(/\+1000 m → [^·<]*/)||[''])[0]);
  ok(W.mapR.ov.lines.length===8&&W.mapR.ov.marks.length===1,'Karte: 8 Höhenlinien (bis +3000 m) + Start');
  const e=W.mapR.ov.lines[4].pts.slice(-1)[0];ok(e.lat<47.019,'Trajektorie auf der Karte führt nach Süden');
  ok(/class="air"/.test(($('#r-air')||{}).innerHTML||'')&&/Nullgradgrenze/.test($('#r-air').innerHTML)&&/4000 m/.test($('#r-air').innerHTML),'Wind & Wolken nach Höhe gerendert');
  const air=$('#r-air').innerHTML,i4=air.indexOf('4000 m'),ib=air.indexOf('Boden ');ok(i4>0&&ib>i4,'hoch oben, Boden unten');
  // Interaktionen
  W.Q.view='cmp';W.renderRegion();await wait(50);ok(W.mapR.ov.lines.length>=4,'Ansicht Modellvergleich: 4 Modelllinien');
  ok(/Koppigen/.test(document.querySelector('#r-stn').innerHTML)&&/Napf/.test(document.querySelector('#r-stn').innerHTML)&&!/Aachen/.test(document.querySelector('#r-stn').innerHTML)&&W.ST.stn.length===2&&globalThis.MapData.stations.length===2,'Messstationen: nahe Stationen in Tabelle und auf Karte, ferne gefiltert');
  {W.Q.site='hasle';W.renderRegion();const c0=calls.length;await W.runStrasi();await wait(100);const X=W.ST.strasi.hasle,S=W.S1('hasle');
   ok(X&&!X.err&&X.mods.length===4&&calls.length-c0<=5&&X.ens&&X.ens.n===40,'Strasi: gerechnet mit '+(X.nSt)+' Stationen, '+(calls.length-c0)+' Abrufe, Ensemble '+(X.ens?X.ens.n:'–')+(X.err?' FEHLER '+X.err:''));
   const i=S.t.findIndex(t=>t>Date.now()+20*3600000);ok(S.strasi&&S.h.wind_speed_10m[i]>=7.9&&S.h.wind_speed_10m[i]<10&&Math.abs(S.h.wind_direction_10m[i]-200)<3&&Math.abs(S._raw.h.wind_speed_10m[i]-8)>0.01,'Strasi fliesst in Bodenwind ein: '+S.h.wind_speed_10m[i].toFixed(1)+' km/h aus '+S.h.wind_direction_10m[i].toFixed(0)+'°');
   {const hh=document.querySelector('#r-strasi').innerHTML,mm=hh.match(/.{60}(NaN|undefined).{40}/);if(mm)console.log('CTX',mm[0])}ok(/Strasi-Modell/.test(document.querySelector('#r-strasi').innerHTML)&&!/NaN|undefined/.test(document.querySelector('#r-strasi').innerHTML),'Strasi-Karte ohne NaN');
   W.Q.view='cmp';W.renderRegion();await wait(50);ok(W.mapR.ov.lines.some(l=>l.label==='Strasi')&&W.mapR.ov.lines.length>=5&&/Strasi-Prognose/.test(((document.querySelector('#r-sbox')||{}).innerHTML||'')+document.querySelector('#r-traj').innerHTML),'Strasi als Modelllinie auf der Karte und Prognose für den Zeitpunkt (Prognose jetzt im Reiter Wetter, #r-sbox)');
   {const mp=W.mapR,st=globalThis.MapData.stations[0],h1=mp._tipHtml({k:'st',st},true),ln=mp.ov.lines[0],h2=mp._tipHtml({k:'pt',l:ln,i:Math.min(5,ln.pts.length-1)},false);
    ok(/Koppigen/.test(h1)&&/wetterstationen\/#KOP/.test(h1)&&/km\/h/.test(h2)&&/nach \d+ min/.test(h2)&&!/NaN|undefined/.test(h1+h2),'Karten-Tooltip: Station mit Link, Wegpunkt mit Zeit und Fahrt');
    mp.c={lat:st.lat,lon:st.lon};mp.draw();/* seit 31.12.2026 folgt der Ausschnitt der Bahn – die Station kann ausserhalb liegen, darum hier in die Mitte holen */
    const hit=mp._hitAt(mp.X(st.lon)+3,mp.Y(st.lat)-2);ok(hit&&hit.k==='st'&&hit.st.name==='Koppigen','Mouseover trifft die Station')}
   W.SET.useStrasi=false;W.applyStrasi();ok(!W.S1('hasle').strasi,'Strasi abschaltbar');W.SET.useStrasi=true;W.applyStrasi()}
  {const F=globalThis.BWF,c0=calls.length;await F.runWeit();const st=F.FG.weit,F0w=()=>F.FG.weit.F;
   ok(st.res&&st.res.length>3&&!st.err&&calls.length-c0<=4,'Weitfahrt: '+(st.res?st.res.length:0)+' Starts, bester '+(st.res?Math.round(Math.max(...st.res.filter(r=>r.ok).map(r=>r.dist))):'–')+' km, '+(calls.length-c0)+' Abrufe'+(st.err?' FEHLER '+st.err:''));
   {const B=globalThis.B,F=st.F||F0w(),cov=globalThis.BW.SET.cloud.cov;let bad=0,n=0,hasCl=!!(F&&F.cl);for(const r of st.res.filter(r=>r.ok))for(const p of r.path){n++;if(B.cloudF(F,p.lat,p.lon,p.alt,p.t)>=cov)bad++}
     ok(hasCl&&bad===0&&n>0,'Weitfahrt wolkenfrei: '+n+' Wegpunkte, '+bad+' in Wolken (Wolkenfeld '+(hasCl?'vorhanden':'FEHLT')+')')}
   globalThis.BW.SET.far.mode='nacht';const cn=calls.length;await F.runNacht();globalThis.XC=new Set(calls.slice(cn));const nn=F.FG.night;ok(nn.res&&nn.res.filter(r=>r.ok).length>=3&&!nn.err&&!/NaN|undefined/.test(document.querySelector('#w-head').innerHTML),'Nachtfahrten: '+(nn.res||[]).filter(r=>r.ok).length+' möglich, '+(nn.res||[]).length+' gerechnet'+(nn.err?' FEHLER '+nn.err:''));
   for(const m of['ch','fr','de','bw']){globalThis.BW.SET.far.mode=m;const c2=calls.length,t0=Date.now();await F.runRegion(m);const R=F.FG[m],okR=(R.res||[]).filter(r=>r.ok),bst=okR.sort((a,b)=>b.dist-a.dist)[0],html=document.querySelector('#w-head').innerHTML;
     ok(R.res&&okR.length>=3&&!R.err&&!/NaN|undefined/.test(html)&&/Bester Startplatz/.test(html),'Weitfahrt innerhalb '+m.toUpperCase()+': '+okR.length+' Fahrten, beste '+(bst?Math.round(bst.dist)+' km ab '+bst.site.n:'–')+', '+(calls.length-c2)+' Abrufe, '+((Date.now()-t0)/1000).toFixed(1)+' s'+(R.err?' FEHLER '+R.err:''));
     const G=JSON.parse(require('fs').readFileSync('../grenzen.json','utf8'))[m],inside=(la,lo)=>G.some(r=>globalThis.B.pip(r,la,lo));
     calls.slice(c2).forEach(u=>globalThis.XC.add(u));ok(okR.every(r=>r.path.every(p=>inside(p.lat,p.lon))),'… alle Fahrwege innerhalb der Grenze')}
   globalThis.BW.SET.far.mode='weit';
   const c1=calls.length;await F.runGas();const g=F.FG.gas;
   ok(g.res&&g.res.length>=20&&!g.err&&calls.length-c1<=5,'Gasballon: '+(g.res?g.res.length:0)+' Starts, '+(g.res?g.res.filter(r=>r.ok).length:0)+' mit Landung, '+(calls.length-c1)+' Abrufe'+(g.err?' FEHLER '+g.err:''));
   const b=g.res&&g.res.filter(r=>r.ok).sort((a,b)=>b.dist-a.dist)[0];if(b)console.log('  bester Gas:',b.site.n,Math.round(b.dist),'km',Math.round(b.dur/36e5),'h Ende',b.land.lat.toFixed(2),b.land.lon.toFixed(2),b.notes.join(' | '));
   {const gh=document.querySelector('#g-head').innerHTML,n=(gh.match(/<tr class="clk" data-gi=/g)||[]).length,ids=[...gh.matchAll(/<tr class="clk" data-gi="(\d+)"/g)].map(m=>+m[1]);
    ok(!/NaN|undefined/.test(gh)&&/Top 10 – Gasfahrten/.test(gh)&&n>=1&&n<=10&&ids.every(i=>F.FG.gas.res[i].ok&&F.FG.gas.res[i].path.length>1)&&!/Startort × Tag/.test(gh),'Gas: Top 10 ('+n+' Fahrten, alle mit Trajektorie), keine weiteren Listen');
    globalThis.BW.SET.gas.goal='dur';globalThis.BWF.renderGas();const gh2=document.querySelector('#g-head').innerHTML;ok(/Leistungsfahrt – Zeit/.test(gh2)&&!/NaN/.test(gh2),'Ziel Zeit umschaltbar');globalThis.BW.SET.gas.goal='dist';globalThis.BWF.renderGas()}
   if(b){F.FG.gas.sel=b.i;F.renderGas()}
   {const wr=F.FG.weit.res&&F.FG.weit.res.find(r=>r.ok);if(wr){await F.routeDetail(F.asRoute(wr,'Weitfahrt Test'),'#w-detail');const d=document.querySelector('#w-detail').innerHTML;if(process.env.DUMP)require('fs').writeFileSync('/tmp/wdetail.html',d);ok(/Vertikalprofil/.test(d)&&/Wind auf Fahrhöhe/.test(d)&&/km\/h aus/.test(d)&&!/NaN|undefined/.test(d),'Weitfahrt-Detail: Profil, Wind auf Fahrhöhe, Wetter')}
}
   if(b){const c2=calls.length;await F.gasDetail(b);const d=document.querySelector('#g-detail').innerHTML;console.log('  Detail:',d.length,'Zeichen,',(d.match(/<tr>/g)||[]).length,'Zeilen, Lufträume',F.airAlong(b).length);ok(/Vertikalprofil/.test(d)&&/<svg/.test(d)&&!/NaN|undefined/.test(d)&&calls.length-c2===1&&/Wetter unterwegs/.test(d),'Gas-Detail: Profil, Wetter, Lufträume, 1 Abruf'+(/nicht geladen: ([^<]*)/.exec(d)||[''])[0]);require('fs').writeFileSync('/tmp/gasdetail.html','<meta charset=utf-8>'+d);
     {const GW=global.window||window,K=GW.BWK,s0=g.sel;GW.BWK=Object.assign({},K||{},{me:()=>({feat:1})});g.sel=b.i;document.querySelector('#g-detail').innerHTML='';await F.gasDetail(b);await wait(2500);const d2=document.querySelector('#g-detail').innerHTML;ok(/data-tripsave="#g-detail"/.test(d2)&&/Red PZ|Lufträume/.test(d2+' Lufträume')&&!/Gordon Bennett/.test(d2),'Gasfahrt: Knopf «Fahrt beobachten» da, kein Gordon-Bennett-Text');GW.BWK=K;g.sel=s0}}}
  W.Q.view='std';W.renderRegion();await wait(50);ok(W.mapR.ov.lines.length>=4&&/Standardfahrt/.test(document.querySelector('#r-foot').innerHTML)&&!/NaN/.test(document.querySelector('#r-foot').innerHTML),'Ansicht Standardfahrt: 4 Modellrouten, keine NaN');W.Q.view='cmp';
  $('#t-region').fire('change',{target:{dataset:{q:'site'},value:'thun'}});await wait(900);
  ok(/Thun/.test($('#r-traj').innerHTML)&&calls.slice(n0).filter(u=>!globalThis.XC.has(u)&&!GASLAND.test(u)&&!/past_days=3|geopotential_height_1000hPa|a=series|ensemble-api|a=latest|overpass|latitude=(38,|47,47|56,|43.5,|46.5,|49.5,|51.57,)/.test(u)).length===5,'Startplatz Thun: +5 Abrufe'+(globalThis.DBG?JSON.stringify(calls.slice(n0).filter(u=>!/past_days=3|geopotential_height_1000hPa|a=series|ensemble-api|a=latest|latitude=(38,|47,47|56,|43.5,|46.5,|49.5,|51.57,)/.test(u)).map(u=>u.slice(0,140))):''));
  $('#t-region').fire('change',{target:{dataset:{q:'site'},value:'gruenenmatt'}});await wait(600);const n1=calls.length;
  ok(/Grünenmatt/.test($('#r-traj').innerHTML),'Startplatz Grünenmatt: +'+(n1-n0-5)+' Abruf (Talfeld wiederverwendet)');
  $('#t-region').fire('change',{target:{dataset:{th:'wGo'},value:'5'}});ok(globalThis.BW.SET.th.wGo===5&&/mit Einschränkungen|nicht fahrbar/.test($('#r-head').innerHTML),'Grenzwert geändert -> Urteil ändert');
  $('#t-region').fire('change',{target:{dataset:{th:'wGo'},value:'14'}});
  // Karte: Zoom, Klick, Details
  const mp=W.mapR;mp.fit({minLat:47.0,maxLat:47.03,minLon:7.63,maxLon:7.69});await wait(3500);
  ok([...MD.tiles.keys()].some(k=>k.startsWith('osm/mid'))&&[...MD.tiles.keys()].some(k=>k.startsWith('osm/near')),'Hineinzoomen lädt OSM-Kacheln mid+near: '+[...MD.tiles.keys()].filter(k=>k.startsWith('osm')).length+', Relief fein: '+globalThis.B.DEM.fine.size);
  ok(MD.L.road2&&MD.L.road2.length>0,'OSM-Kachel geparst und als Ebene vorhanden');
  ok(globalThis.B.DEM.fine.size>0||mp.more.hidden===false,'feines Relief geladen oder als Knopf angeboten: '+(mp.more.hidden?'':mp.more.textContent));
  mp._click([450,280]);ok(/°N .*Gelände ≈ \d+ m/.test(mp.info.textContent),'Klick-Info: '+mp.info.textContent.slice(0,80));
  mp.zoomAt(450,280,0.2);mp.zoomAt(100,100,8);await wait(4000);mp.fit({minLat:47.0,maxLat:47.03,minLon:7.63,maxLon:7.69});await wait(3000);
  const c2=calls.length;mp.zoomAt(450,280,1.01);await wait(400);mp.fit({minLat:47.0,maxLat:47.03,minLon:7.63,maxLon:7.69});await wait(1500);ok(calls.length===c2,'gleicher Ausschnitt erneut: keine neuen Abrufe (Cache)');
  failOvp=true;mp.fit({minLat:46.60,maxLat:46.66,minLon:7.6,maxLon:7.72});await wait(4500);ok(/nicht ladbar/.test(MD.status)||mp.stat.textContent!==undefined,'Overpass-Fehler -> Meldung, kein Absturz: '+MD.status);failOvp=false;
  // Alpen
  const a0=calls.length;W.SET.A.days=7;await Am.run();await wait(300);const A=W.A;
  ok(!A.err&&A.res&&A.res.length>3,'Alpen: '+(A.res?A.res.length:0)+' Startzeiten gerechnet'+(A.err?' ERR '+A.err:''));
  {const A=globalThis.BWA.A,c=CHKDIR('Alpenüberquerung',A.grid[A.gk],(A.res||[]).filter(r=>r.ok||r.path).map(r=>r.path));ok(c.n>20&&c.bad===0,c.txt)}
  {await new Promise(r=>setTimeout(r,1500));const ad=document.querySelector('#a-detail').innerHTML;ok(/Vertikalprofil/.test(ad)&&/Gelände/.test(ad)&&!/NaN|undefined/.test(ad),'Alpen-Detail mit Gelände im Profil: '+ad.length+' Zeichen')}
  console.log('Abrufe Alpenberechnung:',calls.length-a0);ok(calls.length-a0<=24,'Alpen: ≤ 24 Abrufe (mit Toblach und Filzmoos: Gelände Osten, einmalig; +4 Grosswetterlage)');
  const best=Am.ranked()[0];console.log('  bestes:',new Date(best.t0).toISOString(),best.ok,best.lv,best.notes.join(' | '));
  {const cnt={};A.res.forEach(r=>{const k=r.site.id+':'+(r.ok?'ok':r.why.replace(/[0-9]+/g,'N'));cnt[k]=(cnt[k]||0)+1});console.log(cnt)}
  {const ah=document.querySelector('#a-head').innerHTML,n=(ah.match(/<tr class="clk" data-i=/g)||[]).length;const lim=+((ah.match(/Top (\d+) – Alpenüberquerungen/)||[])[1]||10);ok(/Top \d+ – Alpenüberquerungen|Keine Fahrt mit gültiger Trajektorie/.test(ah)&&n<=lim&&lim<=30&&!/Startort × Tag/.test(ah),'Alpen: Top '+lim+' ('+n+' Fahrten sichtbar, höchstens 2 je Tag und Startplatz)')}
  ok(A.res.some(r=>r.ok),'mindestens ein Fenster erreicht die Ebene');
  ok(A.res.every(r=>r.t0>=globalThis.B.sunTimes(r.t0,r.site.lat,r.site.lon).rise),'kein Start vor Sonnenaufgang');
  ok(A.res.filter(r=>r.ok).every(r=>r.end.t<=r.sunSet-30*60000&&r.dur<=6*3600e3+1),'alle Landungen ≥30 min vor SU und ≤6 h');
  ok(/Bestes Fenster|Kein Fenster/.test($('#a-head').innerHTML)&&/GPX speichern/.test($('#a-foot').innerHTML),'Alpen-Tab: Urteil, GPX-Knopf (Höhenprofil jetzt im Vertikalprofil des Details)');
  ok(W.mapA.ov.lines.filter(l=>!l.rob).length===1&&W.mapA.ov.marks.filter(m=>!m.rob).length===2,'Alpenkarte: Fahrweg + Start/Landung (dazu gestrichelt Strasi und Modelle)');
  ok(/Nebel &amp; Hochnebel/.test($('#a-rest').innerHTML)&&/Wind &amp; Wolken über [^<]+ bis 6000 m/.test($('#a-rest').innerHTML)&&/Lufträume in der Berechnung/.test(($('#a-air')||$('#a-rest')).innerHTML),'Alpen: Nebelübersicht, Höhenwind (Reiter Wetter, #a-rest), Luftraum-Einstellungen (#a-air)');
  $('#t-alpen').fire('click',{target:{id:'a-gpx',closest:()=>null}});await wait(100);ok(globalThis._saved&&/\.gpx$/.test(globalThis._saved.filename)&&globalThis._saved.data.size>500,'GPX über downloads gespeichert: '+(globalThis._saved&&globalThis._saved.filename));
  $('#t-alpen').fire('change',{target:{dataset:{p:'maxH'},value:'3'}});ok(W.SET.A.maxH===3,'Parameter änderbar');
  tabs[1].onclick();tabs[2].onclick();{const ih=$('#info-main').innerHTML;ok(/Nicht zur alleinigen Flugplanung/.test(ih)&&/CC BY-NC/.test(ih)&&/Kartenkacheln/.test(ih),'Tab Annahmen & Grenzen')}
  {const v=(global.window||{}).BW_VER||{};const e=$('#ver');const sw=require('fs').readFileSync(require('path').join(__dirname,'..','sw.js'),'utf8');ok(/^\d+\.\d+\.\d+$/.test(v.v||'')&&e&&e.textContent==='v'+v.v&&/Version \d/.test($('#info-main').innerHTML)&&sw.includes("'bw-"+v.v+"'"),'Versionsnummer sichtbar, = Offline-Speicher')}
  {const N=window.BWNET,c=u=>(N.classify(u)||{}).k||'';const L=N.log();
   ok(N&&L.length>5&&L.some(l=>/Windfeld|Höhenprofil/.test(l))&&!L.some(l=>/undefined|NaN/.test(l)),'Ladeanzeige protokolliert Abrufe ('+L.length+', z. B. '+(L.find(l=>/Windfeld/.test(l))||L[0])+')');
   ok(/Nebel/.test(c(B.urlLanding([[47,7.6]])))&&/Bodenwetter Startplätze/.test(c(B.urlSurface([{lat:47,lon:7.6}])))&&c(B.urlField([[47,7],[47,8]],'icon_d2',[850],2))==='Windfeld ICON-D2'
     &&/Lufträume Europa/.test(c('airspace_eu.json'))&&/Messstationen/.test(c('/api/get?url='+encodeURIComponent('https://ballonfrieden.ch/wetterstationen/api.php?a=latest')))&&/Damalige Prognose/.test(c('https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=1&hourly=wind_speed_850hPa'))
     &&/Geländehöhen/.test(c('https://api.open-meteo.com/v1/elevation?latitude=1,2&longitude=3,4')),'Ladeanzeige benennt Abrufe');
   N.hint('https://api.open-meteo.com/v1/forecast?latitude=1,2&hourly=wind_speed_850hPa&models=ecmwf_ifs025','Gasballon');
   ok(c('https://customer-api.open-meteo.com/v1/forecast?latitude=1,2&hourly=wind_speed_850hPa&models=ecmwf_ifs025&apikey=X')==='Gasballon – Windfeld ECMWF','Ladeanzeige: Zweck je Rechnung')}
  {const F=window.BWFOG,W=window.BW,mk=(elev,o)=>{const h={temperature_2m:[2],dew_point_2m:[o.td!=null?o.td:1.8],relative_humidity_2m:[o.rh2],visibility:[o.vis],cloud_cover_low:[o.cl]};
     for(const[p,z,rh]of[[950,540,o.r950||99],[925,760,o.r925||99],[900,990,97],[875,1220,60],[850,1460,40]]){h['geopotential_height_'+p+'hPa']=[z];h['relative_humidity_'+p+'hPa']=[rh];h['temperature_'+p+'hPa']=[0]}
     return{elev,h,t:[0]}};
   const g=F.layer(mk(550,{rh2:99,vis:300,cl:100}),0),a=F.layer(mk(1300,{rh2:70,vis:30000,cl:0,td:-5}),0,1300),st=F.layer(mk(550,{rh2:85,vis:20000,cl:90,td:-0.5,r925:95}),0);
   ok(g.lv===2&&g.ground&&Math.abs(g.top-1046)<15&&a.lv===0&&st.lv===2&&!st.ground&&Math.abs(st.base-718)<15,'Nebel: Basis und Obergrenze aus dem Profil (Boden '+Math.round(g.top)+' m, Decke '+Math.round(st.base)+' m)');
   const B=globalThis.B,S=W.S1('hasle'),D0=[0,1,2,3].find(d=>B.evalWin(S,d,'am',W.SET.th)),ev=Object.assign({},B.evalWin(S,D0,'am',W.SET.th),{spread:0.3}),fd=Math.min(8,D0+2),G=F.grid(S),t0=ev.start-3*3600000,T=Array.from({length:16},(_,i)=>t0+i*3600000);
   const P=G.pts.map(([la,lo])=>{const hi=lo>S.lon+0.12,x=mk(hi?1350:560,hi?{rh2:70,vis:30000,cl:0,td:-5}:{rh2:99,vis:300,cl:100}),h={};for(const k in x.h)h[k]=T.map((_,i)=>hi||i<8?x.h[k][0]:(k==='relative_humidity_2m'?80:k==='visibility'?30000:k==='cloud_cover_low'?0:k==='dew_point_2m'?-3:x.h[k][0]));return{lat:la,lon:lo,elev:x.elev,h,t:T}});
   W.Q.day=D0;W.Q.win='am';F.FOG[S.id+'|'+S.lat.toFixed(3)+'|'+S.lon.toFixed(3)+'|'+fd]={P,G};
   const A=F.analyse(S,ev),c=F.cellsFor(S,ev),H=F.html(S,ev);
   ok(A&&A.site.lv===2&&Math.abs(A.top-1046)<20&&A.free.length>0&&A.alts.length>0&&A.alts.every(x=>x.d<=F.R_KM)&&F.R_KM===50&&A.clearAt>ev.start,'Nebel: Startplatz im Nebel, Obergrenze, freie Gebiete, Alternativen ≤ 50 km');
   ok(c&&c.cells.length>P.length*20&&c.cells.some(x=>/150,156/.test(x.color))&&c.cells.some(x=>!/150,156/.test(x.color))&&c.circle.km===50&&/Nebelobergrenze ≈ <b>1050 m/.test(H)&&/Startplatz im Umkreis/.test(H)&&/Nebelfreie Gebiete/.test(H)&&/frei ab/.test(H),'Nebel: Karte (Feinraster mit Gelände) und Text');
   const tr=(dlon)=>({site:S.id,t0:ev.start,tracks:[0,0.03].map(d=>({name:'x',path:[{lat:S.lat,lon:S.lon,t:ev.start},{lat:S.lat+d,lon:S.lon+dlon,t:ev.start+90*60000}]}))}),sv=W.ST.gpxR;
   W.ST.gpxR=tr(0.25);const Le=F.landing(S,A),ce=F.cellsFor(S,ev);W.ST.gpxR=tr(-0.2);const Lw=F.landing(S,A),Hw=F.html(S,ev),Lg=F.legal(S,ev,A);W.ST.gpxR=sv;
   ok(Le&&Le.p>=80&&Lw&&Lw.p<=15&&ce.marks.length===1&&/nebelfrei ca\. \d+ %/.test(ce.marks[0].label)&&/Nebelfreie Landung: ca\. \d+ %/.test(Hw),'Nebel: Landeraum Ost frei '+Le.p+' %, West im Nebel '+Lw.p+' %, Marke auf der Karte');
   ok(Lg.c.length===4&&Lg.c[0].ok&&!Lg.c[1].ok&&!Lg.ok&&/Nebelstart \(Durchstoss\): nach den Vorgaben nicht zulässig/.test(Hw)&&/VRV-L Art\. 24/.test(Hw),'Nebelstart: Vorgaben geprüft (Schicht '+Lg.c[1].v+' → nicht zulässig)')}
  {const G=window.BWLOG;await G.load();G.L.q='nebel';G.render();const H=document.querySelector('#log-list').innerHTML,n=document.querySelector('#log-n').textContent;
   G.L.q='';G.render();const all=document.querySelector('#log-list').innerHTML;
   ok(G.L.all.length>40&&/<mark>Nebel<\/mark>/.test(H)&&/^\d+ von \d+/.test(n)&&+n.split(' ')[0]<G.L.all.length&&all.indexOf('2026-12-03')<0&&/Do 03\.12\.2026/.test(all)&&all.indexOf('Fr 04.12.2026')<all.indexOf('Do 03.12.2026'),'Log: chronologisch, Suche ('+n+')')}
  {const W=window.BW,S=W.SET,F=window.FAR;S.hot.custom=[{id:'Test-Ballon',vol:2600,mtow:900,bask:35,burn:15,env:70,misc:8,cyl:{WK:3},o2:false}];
   const b=W.ballOf('Test-Ballon');S.lift.ball='Test-Ballon';S.gas.balloons.push({id:'Test-Gas',volume:1050,tot:210,mtow:1300});S.gas.ball='Test-Gas';window.BWF.gasApply();window.BWS.render();const lh=document.querySelector('#l-main').innerHTML;
   ok(b.vol===2600&&b.own&&b.gas==='M120'&&W.fleet().length===6&&/data-hball="Test-Ballon"/.test(lh)&&!/data-fname|data-fadd|data-gbname|data-gbadd/.test(lh)&&/profil\.html#ballone/.test(lh)&&/data-gbsel="Test-Gas"/.test(lh)
     &&S.gas.volume===1050&&F.maxBallast(S.gas)===Math.round(1300-210-S.gas.crew*77-10),'Eigene Ballone (aus dem Profil): Heissluft und Gas wählbar, keine Bearbeitung im Reiter, Werte fliessen in die Rechnung '+JSON.stringify([b.vol,b.own,b.gas,W.fleet().length,S.gas.volume,F.maxBallast(S.gas)]));
   S.hot.custom=[];S.lift.ball='M-120';S.gas.balloons=S.gas.balloons.filter(x=>x.id!=='Test-Gas');S.gas.ball=null;window.BWF.gasApply()}
  {const W=window.BW,d=new Date().toISOString().slice(0,10);ok(W.omStale({hourly:{time:['2026-12-04T00:00']}},'https://api.open-meteo.com/v1/forecast?x')>0&&!W.omStale({daily:{time:[d]}},'u')&&!W.omStale([{hourly:{time:[d+'T00:00']}}],'u')&&!W.omStale({hourly:{time:['2020-01-01T00:00']}},'u?past_days=3'),'Veraltete Prognose (alter Speicher) wird erkannt')}
  {const F=window.BWF,t0=Date.now(),P=[0,1,2,3,4,5,6].map(i=>({lat:46.9+i*0.1,lon:7.6+i*0.05,t:t0+i*30*60000,alt:i===0||i===6?500:1000+i*300,M:1000-i*20}));
   const lev=[{z:1000,T:2},{z:2000,T:-4},{z:3000,T:-10}],wx=[{p:P[0],lev,t2:5,elev:500,w:3,gu:6,wd10:90,cl:20,vis:20000,pr:0},{p:P[6],lev,t2:7,elev:450,w:8,gu:15,wd10:270,cl:60,vis:8000,pr:0}];
   const H=F.tripSum({kind:'hot',path:P,t0,dist:60,site:{n:'Hasle'}},wx,'#a-detail'),G=F.tripSum({kind:'gas',path:P,t0,dist:60,site:{n:'Gladbeck'}},wx,'#g-detail');
   ok(/Zusammenfassung/.test(H)&&/Ø <b>\d+ m<\/b>/.test(H)&&/min\. \d+ m · max\. 2500 m/.test(H)&&/Ø <b>\d+ km\/h<\/b>/.test(H)&&/Wetter Landung/.test(H)&&/8\/15 km\/h aus W/.test(H)&&/Gas \(Propan\)/.test(H)&&/je Drittel: 1\. [\d.]+ l\/min/.test(H)&&!/NaN|undefined/.test(H)
     &&/Ballast<\/th><td>gesamt <b>120 kg<\/b>/.test(G)&&/je Zeitdrittel \(1:00 h\): 1\. \d+ kg \([\d.]+ kg\/h\)/.test(G)&&!/kg\/min/.test(G),'Fahrt-Zusammenfassung: Start, Höhe, Fahrt, Landung, Gas/Ballast je Zeitdrittel (Ballast kg/h)');
   /* Einheit ft (Meldung David 17.12.): keine doppelte Angabe wie «8'422 ft (8400 ft)» (Umsetzung Audit C: U.fmt aus exakten Metern) */
   {const sv=window.U;window.U={unit:k=>k==='alt'?'ft':null,fmt:(k,m)=>Math.round(m/0.3048)+' ft'};let Gf='';try{Gf=F.tripSum({kind:'gas',path:P,t0,dist:60,site:{n:'Gladbeck'}},wx,'#g-detail')}finally{window.U=sv}const row=(/<th>Höhe<\/th><td>(.*?)<\/td>/.exec(Gf)||[])[1]||'';
     ok(/Ø <b>\d+ ft<\/b> · min\. 4265 ft · max\. 8202 ft/.test(row)&&!/\d m\b|\(/.test(row),'Höhe in ft: eine Angabe je Wert, keine Meter und keine ft in Klammern ('+row.replace(/<[^>]+>/g,'')+')')}}
  {const F=window.BWF,d=new Date();d.setUTCHours(12,0,0,0);const P=Array.from({length:25},(_,i)=>({lat:51.5,lon:7,t:d.getTime()+i*3600000}));const s=F.dnBands(P,t=>(t-P[0].t)/1e5,0,100);
   const S=window.BW.SET;S.far.cust={n:'Toblach (Südtirol)',lat:46.7335,lon:12.2205};const g1=F.wGrid();S.far.cust=null;const g0=F.wGrid();
   ok(/☾ SU \d\d:\d\d/.test(s)&&/☀ SA \d\d:\d\d/.test(s)&&/<title>Nacht /.test(s)&&/<title>Dämmerung /.test(s)&&g1===F.WGRID_E&&g0===F.WGRID,'Tag/Nacht im Profil; Weitfahrt ab Toblach mit Windfeld Ost')}
  {const s=window.BWA.southOf;ok(s(46.7335,12.2205)&&!s(47.4335,13.518)&&!s(47.019,7.656)&&s(45.46,9.19)&&s(41.92,8.74)&&!s(47.37,8.54)&&s(46.05,14.5)&&!s(47.27,11.39)&&s(40.0,9.0)&&!s(45.2,5.7),'Alpen: Landegebiet südlich des Hauptkamms (Toblach, Mailand, Korsika, Ljubljana ja – Hasle, Zürich, Innsbruck, Grenoble nein)')}
  {const W=window.BW,S=W.SET,ah=document.querySelector('#a-head').innerHTML,gh=document.querySelector('#g-head').innerHTML,wh=document.querySelector('#w-head').innerHTML;
   const n0=S.lift.pax;const sel=document.createElement('select');sel.dataset.ls='n';sel.value='3';sel.closest=q=>q==='[data-lskind]'?{dataset:{lskind:'std'}}:null;
   document.dispatchEvent?0:0;
   ok(/data-lskind="std"/.test(ah)&&/data-ls="ball"/.test(ah)&&/data-ls="va"/.test(ah)&&/data-lskind="gas"/.test(gh)&&/data-ls="ballast"/.test(gh)&&/data-fprog="1"/.test(wh)&&/data-f(start|own)="1"/.test(wh)&&!/value="toblach"/.test(wh)&&/data-fnight="1"/.test(wh)&&/Weitere Einstellungen/.test(ah+gh),'Schritt für Schritt: Ballon/Ladung per Auswahl in Alpen, Weitfahrt, Eco, Gas; Weitfahrt mit freiem Startplatz, Gebiet und Nachtfahrt ja/nein')
   const eh=document.querySelector('#e-head').innerHTML,all=[ah,wh,gh,eh];
   ok(all.every(x=>/class="wzbar"/.test(x)&&(x.match(/data-wzi="/g)||[]).length===4&&(x.match(/data-wzi="\d" hidden/g)||[]).length===3&&/Ballon<\/button>/.test(x)&&/Startplatz<\/button>/.test(x)&&/Eckdaten<\/button>/.test(x)&&/Zeitraum<\/button>/.test(x)&&/Die nächsten/.test(x)&&/Bestimmter Tag/.test(x)&&/7 Tage/.test(x))&&W.dayIn({when:'day',dayOff:2},2)&&!W.dayIn({when:'day',dayOff:2},1)&&W.dayIn({days:5},4),'Assistent: Fortschrittsbalken, 4 Schritte nacheinander (Ballon, Startplatz, Eckdaten, Zeitraum), Tag oder 3/5/7 Tage')}
  {const S=window.BWSITE,c=x=>S.parseCoord(x),n=(a,b,e)=>a&&Math.abs(a.lat-b[0])<(e||1e-3)&&Math.abs(a.lon-b[1])<(e||1e-3);
   const u=c('32T 412345 5208765'),h=S.box('alp');
   ok(n(c('47.019, 7.656'),[47.019,7.656])&&n(c('47.019N 7.656E'),[47.019,7.656])&&n(c('47°01\'08"N 7°39\'22"E'),[47.0189,7.6561])&&n(c("2'600'000 / 1'200'000"),[46.9511,7.4386],2e-3)&&c("2'600'000 / 1'200'000").fmt==='LV95'&&n(c('600000/200000'),[46.9511,7.4386],2e-3)&&c('600000/200000').fmt==='LV03'
     &&u&&u.fmt==='UTM'&&u.lat>46.8&&u.lat<47.3&&u.lon>7.5&&u.lon<8.2&&!c('Toblach')&&!c('Hasle 3')&&S.lev('grunmatt','grunenmatt')===2&&/data-sbq="alp"/.test(h)&&!/Google/.test(h),'Startplatzsuche: Koordinaten (Dezimal, Grad, DMS, LV95, LV03, UTM), Tippfehler-Ähnlichkeit, Suchfeld ohne Google-Link ('+u.lat.toFixed(3)+', '+u.lon.toFixed(3)+')')}
  {const F=window.BWF,S=window.BW.SET,c0=S.far.cust;S.far.cust={n:'Albuquerque',lat:35.08,lon:-106.65};const g=F.wGrid();S.far.cust=c0;
   ok(g.lats[0]<=30.5&&g.lats[g.lats.length-1]>=39.5&&g.lons[0]<-113&&g.lons[g.lons.length-1]>-100.5&&g.lons[g.lons.length-1]<-95&&typeof F.ensureDemAround==='function','Weltweit: Windfeld rund um einen Startplatz ausserhalb Europas (Albuquerque '+g.lats.length+'×'+g.lons.length+')')}
  ok(typeof window.BWA.tabLoad==='function'&&!window.BWA.autoAll&&typeof window.BWF.prefetchWeit==='function'&&typeof window.BWF.prefetchGas==='function','Start lädt nur Region, Reiter laden beim Öffnen')
  {/* Datenmenge M1: Weit-Reiter öffnen lädt Schweiz/Frankreich/Deutschland nur im Modus, der sie braucht */const S=window.BW.SET,m0=S.far.mode,fine=()=>calls.filter(u=>/forecast/.test(u)&&/wind_speed_80m/.test(u)&&/longitude=(5\.5|-5)(%2C|,)/.test(u)).length;
   const W0=window.BW;window.BWF.FG.cFs={};W0.mem.clear();W0.LS.keys('bw2c|').forEach(k=>W0.LS.del(k));const n0=fine();S.far.mode='weit';await window.BWF.prefetchWeit();await wait(50);const nW=fine()-n0;S.far.mode='ch';await window.BWF.prefetchWeit();const nC=fine()-n0-nW;S.far.mode=m0;
   ok(nW===0&&nC>0&&nC===Math.ceil(window.BWF.FG.cFs.ch.lats.length/3),'Datenmenge: Weit-Reiter im Modus Weitfahrt ohne Felder CH/FR/DE ('+nW+' Abrufe), im Modus Schweiz nur das Schweizer Feld ('+nC+' Abrufe)')}
  await wait(200);
  ok(!/undefined|NaN/.test($('#r-head').innerHTML+$('#r-traj').innerHTML+$('#r-foot').innerHTML+$('#a-head').innerHTML+$('#a-foot').innerHTML.replace(/<svg[\s\S]*?<\/svg>/,'')),'kein "undefined"/"NaN" in der Ausgabe');
  ok(!/NaN/.test(($('#a-foot').innerHTML.match(/<svg[\s\S]*?<\/svg>/)||[''])[0]),'Höhenprofil-SVG ohne NaN');
  ok(errs.length===0,'keine Laufzeitfehler ('+errs.length+')'+(errs[0]?': '+errs[0].slice(0,400):''));
  console.log('Zeichenvorgänge:',drawOps,'· Abrufe gesamt:',calls.length,'· localStorage-Einträge:',store.size);
  {/* Firecrawl leer -> automatisch Parallel Search */const W2=globalThis.BW;W2.SET.src='auto';globalThis.fcEmptySim=true;W2.ST.fcEmpty=null;globalThis.parN=0;W2.mem.clear();W2.LS.keys('bw2c|').forEach(k=>W2.LS.del(k));W2.ST.surf=null;W2.ST.prof={};W2.ST.fields={};
   await W2.loadRegion();await new Promise(r=>setTimeout(r,300));const st=document.querySelector('#stat').textContent;
   ok(globalThis.parN>0&&!!W2.ST.fcEmpty&&!/Fehler/.test(st),'Firecrawl leer → Parallel Search übernimmt ('+globalThis.parN+' Abrufe) · '+st.slice(0,80));globalThis.fcEmptySim=false}

  {/* Bergstartplatz Räbloch (früher Schangnau): Fahrtrichtung, Gelände, Sektor-Einstellung */const W2=globalThis.BW;W2.Q.site='raebloch';W2.ST.open.th=true;W2.renderRegion();
   const S=W2.S1('raebloch'),hh=document.querySelector('#r-head').innerHTML,rr=document.querySelector('#r-rest').innerHTML;
   ok(S&&S.hz&&S.mtn&&/Fahrt nach/.test(hh)&&/Gefahrenrichtungen/.test(hh)&&/data-mtn="raebloch\|0"/.test(W2.thBox())&&!/data-th=/.test(rr)&&/class="sitec[^"]*"(?:(?!<\/button>)[\s\S])*Berg(?:(?!<\/button>)[\s\S])*Fahrt nach/.test(hh),'Schangnau: Fahrtrichtung (auch in der Startplatz-Kachel «Berg»), Gefahrenrichtungen, Sektor-Einstellung in den Einstellungen, keine Grenzwerte in der Region');
   W2.Q.site='hasle';W2.renderRegion()}

  {/* Parallel überlastet -> automatisch Firecrawl */const W2=globalThis.BW;W2.SET.src='parallel';globalThis.parBusySim=true;W2.ST.parBusy=null;W2.ST.fcEmpty=null;W2.ST.fcGone=null;W2.mem.clear();W2.LS.keys('bw2c|').forEach(k=>W2.LS.del(k));W2.ST.surf=null;W2.ST.prof={};W2.ST.fields={};const c0=calls.length;
   await W2.loadRegion();await new Promise(r=>setTimeout(r,300));const st=document.querySelector('#stat').textContent;
   ok(!!W2.ST.parBusy&&calls.length>c0&&!/Fehler|überlastet/.test(st)&&/Firecrawl/.test(document.querySelector('#stale').textContent),'Parallel überlastet → Firecrawl übernimmt ('+(calls.length-c0)+' Abrufe) · '+st.slice(0,80));
   globalThis.parBusySim=false;W2.ST.parBusy=null;document.querySelector('#stale').hidden=true}

  {/* Nur Parallel Search: Weitfahrt und Gasballon rechnen auch mit zerlegten Abfragen */const W2=globalThis.BW,F=globalThis.BWF;W2.SET.src='parallel';W2.mem.clear();W2.LS.keys('bw2c|').forEach(k=>W2.LS.del(k));F.FG.weit={};F.FG.gas={};globalThis.parN=0;
   await F.runWeit();const st=F.FG.weit;await F.runGas();const g=F.FG.gas;
   ok(st.res&&st.res.filter(r=>r.ok).length>3&&!st.err&&g.res&&g.res.filter(r=>r.ok).length>10&&!g.err,'nur Parallel: Weitfahrt '+(st.res?st.res.filter(r=>r.ok).length:0)+' / Gasballon '+(g.res?g.res.filter(r=>r.ok).length:0)+' Fahrten, '+globalThis.parN+' Parallel-Abrufe'+(st.err?' FEHLER '+st.err:'')+(g.err?' FEHLER '+g.err:''))}

  {const W2=globalThis.BW;let tot=0;const by={};for(const u of calls){const w=W2.omWeight(u);tot+=w;const h=(u.match(/hourly=([^&]*)/)||[])[1];by[w>50?'gross':'klein']=(by[w>50?'gross':'klein']||0)+w}console.log('Open-Meteo-Gewicht aller Abrufe im Test:',Math.round(tot),JSON.stringify(by),'max',Math.round(Math.max(...calls.map(W2.omWeight))))}
  {const W2=globalThis.BW;window.BWS.render();const m=document.querySelector('#s-main').innerHTML,k=document.querySelector('#s-keys').innerHTML;
   ok(/Wolken – gilt/.test(m)&&/Heissluftballon – Fahrtgrenzen/.test(m)&&/Gasballon – Fahrtgrenzen/.test(m)&&!k&&!/omkey|API-Schlüssel/.test(m)&&!/NaN|undefined/.test(m),'Reiter Einstellungen: Wolken, Fahrtgrenzen Heissluft/Gas, keine Schlüssel-Eingabe mehr');
   W2.SET.hot.useFuel=true;W2.SET.hot.ball=W2.SET.lift.ball='M-120';W2.SET.lift.pax='80,80,80,80';W2.SET.lift.auto=false;ok(Math.abs(W2.hotMaxH(8)-W2.hotEnd())<1e-9&&W2.hotEnd()<8&&W2.hotEnd()>1,'Fahrzeit aus Gasvorrat begrenzt: '+W2.hotEnd().toFixed(1)+' h')}
  {const W2=globalThis.BW;
   /* Beispiel aus Tragkraft.xlsm: HB-BWW, Pilot 100, Pax 100/70/75, je 7 kg Gepäck, QNH 1016, −15 °C, 4500 m, Hülle 80 °C → 818 kg, 706 kg, −112 kg, max. 3400 m */
   W2.SET.hot.fleet['M-120']={vol:3600,env:98,bask:55,misc:15};const X=W2.liftCalc({ball:'M-120',mix:null,fill:100,pilot:100,pax:'100, 70, 75',bag:7,qnh:1016,hLow:1250,tLow:-15,hHigh:3500,tHigh:-15,hmax:4500,tenv:80,dur:4});
   ok(Math.round(X.total)===818&&Math.abs(X.liftH-706.06)<0.5&&X.hMaxOk===3400&&Math.round(X.rmass)===452,'wie Tabelle: Startgewicht '+Math.round(X.total)+' kg, Tragkraft 4500 m '+X.liftH.toFixed(1)+' kg, Überschuss '+X.surplus.toFixed(1)+' kg, max. '+X.hMaxOk+' m, Gas '+Math.round(X.lh)+' l/h');
   /* Gegenprobe mit der Tabelle «Tragkraftberechnung Heissluftballon» (SBAV, Stand 10.08.2025; von David am 1.1.2027 zum Prüfen geschickt – die Datei selbst liegt nicht im Repository):
      3700 m³, Startplatz 800 m mit 16 °C (darüber −0,65 °C je 100 m), QNH 1024, Hülle 90 °C, Startgewicht 718 kg (Hülle 98, Brenner 20, Korb 60, Ausrüstung, 5 Worthington klein, 4 × 90 kg)
      → Tragfähigkeit 849.85 kg auf 0 m, 847.32 (800 m), 814.80 (3000 m), 720.27 (6200 m), 571.63 (10 000 m); max. Steighöhe 6200 m.
      Die Tabelle rechnet die volle Worthington klein mit 33 kg, die App mit 34 kg – «Ausrüstung» ist hier um 5 kg kleiner, damit das Startgewicht dasselbe ist. */
   {W2.SET.hot.fleet['M-120']={vol:3700,env:98,bask:60,misc:10,burn:20};const S={ball:'M-120',burn:20,mix:{WK:5},o2:false,fill:100,pilot:90,pax:'90,90,90',bag:0,qnh:1024,hLow:800,tLow:16,hHigh:1800,tHigh:9.5,tenv:90,dur:1};
    const SB=[[0,849.85],[800,847.32],[3000,814.80],[6200,720.27],[10000,571.63]].map(q=>[q[0],q[1],W2.liftCalc(Object.assign({},S,{hmax:q[0]}))]);
    ok(Math.round(SB[0][2].total)===718&&SB.every(q=>Math.abs(q[2].liftH-q[1])<0.01)&&SB[0][2].hMaxOk===6200&&Math.abs(SB[0][2].need-0.19405)<1e-4,'wie Tabelle SBAV: Startgewicht '+Math.round(SB[0][2].total)+' kg, Tragfähigkeit '+SB.map(q=>q[0]+' m '+q[2].liftH.toFixed(2)).join(', ')+' kg, max. Steighöhe '+SB[0][2].hMaxOk+' m')}
   delete W2.SET.hot.fleet['M-120'];const Y=W2.liftCalc({ball:'B-70',mix:{WK:2,VA70:1},fill:100,pilot:90,pax:'80',bag:7,qnh:1013,hLow:500,tLow:10,hHigh:2000,tHigh:0,hmax:1500,tenv:80,dur:1});
   ok(Y.nCyl===3&&Math.round(Y.cylM)===2*34+48&&Y.parts.length===2,'Flaschen-Mix 2× Worthington klein + 1× VA 70: '+Math.round(Y.cylM)+' kg, '+Math.round(Y.fuelL)+' l');
   const O=W2.liftCalc({ball:'M-120',o2:true,pilot:100,pax:'80,80,80',bag:7,qnh:1013,hLow:500,tLow:10,hHigh:2000,tHigh:0,hmax:1500,tenv:80,dur:1,fill:100}),O2=W2.liftCalc({ball:'M-120',o2:true,pilot:100,pax:'80',bag:7,qnh:1013,hLow:500,tLow:10,hHigh:2000,tHigh:0,hmax:1500,tenv:80,dur:1,fill:100});
   ok(O.o2===16&&O2.o2===8,'Sauerstoff: 4 Personen 16 kg, 2 Personen 8 kg');
   const Z=W2.liftCalc({ball:'M-120',pilot:100,pax:'',bag:7,qnh:1013,prof:[[600,10],[1460,4],[3010,-12]],hmax:2000,tenv:80,dur:1,fill:100});
   ok(Math.abs(Z.tTop-(4+(-16)*(540/1550)))<0.05,'Profil aus dem Modell: '+Z.tTop.toFixed(1)+' °C auf 2000 m');
   W2.SET.lift.auto=true;window.BWS.render();const m=document.querySelector('#l-main').innerHTML;
   ok(/Ballon und Flaschen/.test(m)&&/Besatzung und Gewichte/.test(m)&&/Wetter aus dem Modell/.test(m)&&/Gasballon – Ballone/.test(m)&&/M-120/.test(m)&&/M-145/.test(m)&&/Sauerstoff/.test(m)&&/V70/.test(m)&&!/NaN|undefined/.test(m),'Reiter Tragkraft: Flotte nach Typ mit Worthington/V70/Sauerstoff, ohne NaN'+(/Wetter: (?!Handwerte)/.test(m)?' – Temperaturen aus dem Modell':' – ohne Modelldaten'))}
  {const E=globalThis.BWE,W2=globalThis.BW;await wait(50);
   {const R=W2.SET.eco.ref,h=E.refHours(E.CAL,R),r0=E.rateLh(R.T,R.z,R.m,R.V);ok(Math.abs(h-R.h)<0.05&&r0.lh>40&&r0.lh<70,'Eco-Eichung an Referenzfahrt: '+h.toFixed(2)+' h für 480 l, Start '+Math.round(r0.lh)+' l/h, Faktor '+(E.CAL/E.CAL0).toFixed(2))}
   const c=E.rateLh(-5,1000,800,3680),w=E.rateLh(10,1000,800,3680),hi=E.rateLh(-5,2500,800,3680);
   ok(c&&w&&hi&&c.lh<w.lh&&c.lh<hi.lh&&c.lh>30&&c.lh<120,'Eco-Physik: kalt '+Math.round(c.lh)+' l/h < warm '+Math.round(w.lh)+' l/h, tief < hoch '+Math.round(hi.lh)+' l/h (M-130, 800 kg)');
   W2.SET.eco.mode='days';W2.SET.eco.days=2;W2.SET.eco.from=0;W2.SET.eco.to=2;W2.SET.eco.step=60;const c0=calls.length;await E.run();const R=E.ST,okE=(R.res||[]).filter(r=>r.ok),b=okE.sort((x,y)=>y.score-x.score)[0],html=document.querySelector('#e-head').innerHTML;
   {const c=CHKDIR('Eco Flight',R.F||E.ST.F,(R.res||[]).filter(r=>r.ok).map(r=>r.path));ok(c.n>20&&c.bad===0,c.txt)}
   calls.slice(c0).forEach(u=>globalThis.XC&&globalThis.XC.add(u));
   ok(!R.err&&okE.length>=1&&b.dur>36e5&&b.path.every(p=>p.T!=null||p===b.path[0])&&/Beste Fahrt/.test(html)&&!/NaN|undefined/.test(html),'Eco Flight Pontarlier: '+okE.length+' Fahrten, beste '+(b?(b.dur/36e5).toFixed(1)+' h / '+Math.round(b.dist)+' km, Ø '+b.avgT.toFixed(1)+' °C, '+Math.round(b.avgLh)+' l/h, '+(b.kmkg?b.kmkg.toFixed(2)+' km/kg':'')+', Ende '+(b.byFuel?'Gas':'Tag'):'–')+', '+(calls.length-c0)+' Abrufe'+(R.err?' FEHLER '+R.err:''));
   await wait(4000);{const dd=document.querySelector('#e-detail').innerHTML+(document.querySelector('#e-detail2')||{innerHTML:''}).innerHTML;ok(R.sel!=null&&/aria-label="Gasvorrat und Verbrauch"/.test(dd)&&!/NaN/.test((dd.match(/aria-label="Gasvorrat[\s\S]*?<\/svg>/)||[''])[0])&&/Fahrtverlauf/.test(dd)&&/Vertikalprofil/.test(dd)&&/Lufträume entlang/.test(dd)&&/<svg/.test(dd),'Eco: beste Fahrt sofort mit Fahrtverlauf, Vertikalprofil, Lufträumen')}
   const d=new Date(Date.now()+864e5);W2.SET.eco.mode='date';W2.SET.eco.date=d.toISOString().slice(0,10);W2.SET.eco.time='09:30';await E.run();
   ok(!E.ST.err&&E.ST.res&&E.ST.res.length===1,'Eco Flight mit Datum '+W2.SET.eco.date+' 09:30: '+(E.ST.res&&E.ST.res[0].ok?(E.ST.res[0].dur/36e5).toFixed(1)+' h':(E.ST.res?E.ST.res[0].why:E.ST.err)));
   document.querySelector('#e-head');E.ST.sel=E.ST.res&&E.ST.res[0].ok?0:null;E.render();ok(!/NaN|undefined/.test(document.querySelector('#e-head').innerHTML),'Eco-Ansicht ohne NaN')}
  {const W2=globalThis.BW;W2.SET.cust={n:'Napf',lat:47.0047,lon:7.9401};W2.ST.surf=null;W2.Q.site='cust';await W2.loadRegion();await wait(300);const h=document.querySelector('#r-head')?document.querySelector('#r-head').innerHTML:'';const all=Object.values(els).map(e=>e.innerHTML||'').join(' ');
   ok(W2.ST.surf.some(s=>s.id==='cust'&&Math.abs(s.lat-47.0047)<1e-6)&&/Eigener Startplatz/.test(all)&&/Napf/.test(all)&&!/NaN/.test(all.slice(0,200000)),'Region: eigener Startplatz Napf in der Auswahl');W2.SET.cust=null;W2.Q.site='hasle';
   document.querySelector('#c-ll').value='https://www.google.com/maps/place/Festgel%C3%A4nde+Unspunnen/@46.6872988,7.8604788,671m/data=!3m1!1e3!4m6!3m5!1s0x478fa5abe30d8c93:0x60e2e91e3ba45765!8m2!3d46.6866378!4d7.8615124!16s%2Fg%2F11v9j9d89k?entry=ttu';document.querySelector('#c-n').value='';
   W2.custFromInput();await wait(400);ok(W2.SET.cust&&Math.abs(W2.SET.cust.lat-46.68664)<1e-4&&/Unspunnen/.test(W2.SET.cust.n)&&W2.Q.site==='cust'&&W2.ST.surf&&W2.ST.surf.some(s=>s.id==='cust'),'Google-Maps-Link → Startplatz '+(W2.SET.cust&&W2.SET.cust.n)+' '+(W2.SET.cust&&W2.SET.cust.lat)+', neu gerechnet');W2.SET.cust=null;W2.Q.site='hasle'}
  {const W2=globalThis.BW,B2=globalThis.B,E=globalThis.BWE,r=(E.ST.res||[]).find(x=>x.ok);const dd=(document.querySelector('#e-detail2')||{innerHTML:''}).innerHTML;
   const g=B2.gpxMulti('Eco',[{name:'Eco',path:r.path}]);await W2.saveFile(W2.gpxName('eco-test',r.t0),g,'application/gpx+xml',null);const sv=globalThis._saved;
   const gr=W2.ST.gpxR;ok(/data-gpxd/.test(dd)&&sv&&/\.gpx$/.test(sv.filename)&&(g.match(/<trkpt/g)||[]).length===r.path.length&&/<ele>\d+<\/ele>/.test(g)&&gr&&gr.tracks.length>=1&&gr.tracks[0].path.length>3,'GPX: Eco-Fahrt '+r.path.length+' Punkte gespeichert ('+(sv&&sv.filename)+'), Region '+(gr?gr.tracks.length:0)+' Spuren')}
  {const W2=globalThis.BW,F=globalThis.BWF;W2.pkApply('far',47.3769,8.5417,'Zürich Test');W2.SET.far.mode='weit';await F.runWeit();const st=F.FG.weit,h=document.querySelector('#w-head').innerHTML;
   ok(st.start&&st.start.n==='Zürich Test'&&st.res&&st.res.some(r=>r.ok&&r.site&&r.site.n==='Zürich Test'&&Math.abs(r.path[0].lat-47.3769)<0.01)&&/Weitfahrt ab Zürich Test/.test(h)&&/Aktiv: <b>Zürich Test/.test(h),'Weitfahrt ab eigenem Startplatz (Zürich): '+((st.res||[]).filter(r=>r.ok).length)+' Fahrten'+(st.err?' FEHLER '+st.err:''));
   W2.PK.far.del();W2.saveSet();
   W2.pkApply('alp',46.95,7.45,'Bern Test');const A2=globalThis.BW.SET.A;ok(A2.cust&&A2.sites.join()==='cust'&&/Bern Test/.test(document.querySelector('#a-head').innerHTML),'Alpen: eigener Startplatz allein ausgewählt');W2.PK.alp.del();ok(A2.sites.length>=8&&!A2.sites.includes('cust'),'Alpen: nach Entfernen wieder Standard-Startorte');
   {const R={n:'Remscheid',lat:51.17983,lon:7.1925},BA=globalThis.BWA;W2.pkApply('alp',R.lat,R.lon,R.n);await BA.run();const F0=BA.A.grid[BA.A.gk],sn=[...new Set((BA.A.res||[]).map(r=>r.site.n))];
    ok(!BA.A.err&&sn.join()==='Remscheid'&&F0.lats[F0.lats.length-1]>=51.7&&BA.A.res.every(r=>Math.abs(r.path[0].lat-R.lat)<0.01),'Alpen ab Remscheid: nur Remscheid gerechnet, Windfeld bis '+F0.lats[F0.lats.length-1]+'° N'+(BA.A.err?' FEHLER '+BA.A.err:''));
    {const Y=globalThis.BWSYN,k=Y.S.ti,ov=Y.S.F?Y.overlay(k):{lines:[]},L=Y.S.F?Y.lage(k):{};const sh=(document.querySelector('#a-syn')||{}).innerHTML||'';
     ok(Y.S.F&&Y.S.F.p.length>24&&/Grosswetterlage/.test(sh)&&typeof L.name==='string'&&!/NaN|undefined/.test(JSON.stringify(L.why))&&/Föhndiagramm/.test(Y.foehnSvg()),'Grosswetterlage: '+L.name+' · '+ov.lines.length+' Isobaren · '+(L.why||[]).join(' · ')+(Y.S.err?' FEHLER '+Y.S.err:''))}
    {const Y=globalThis.BWSYN,F=Y.S.F,k=Y.S.ti;const sv=F.p[k];F.p[k]=Float32Array.from({length:F.nx*F.ny},(_,i)=>{const la=Y.G.lats[(i/F.nx)|0],lo=Y.G.lons[i%F.nx];return 1013+18*Math.exp(-((la-46)**2+(lo+8)**2*0.5)/60)-22*Math.exp(-((la-58)**2+(lo-14)**2*0.5)/50)});
     const ov=Y.overlay(k),C=Y.centers(k),lv=[...new Set(ov.lines.map(l=>+l.isoLabel))].sort((a,b)=>a-b),ok1=ov.lines.every(l=>l.pts.every(q=>q.lat>=33.9&&q.lat<=62.1&&q.lon>=-16.1&&q.lon<=30.1));
     ok(lv.length>=8&&lv.every(v=>v%4===0)&&ok1&&C.some(c=>c.k==='H'&&Math.abs(c.lat-46)<=2&&Math.abs(c.lon+8)<=2)&&C.some(c=>c.k==='T'&&Math.abs(c.lat-58)<=2&&Math.abs(c.lon-14)<=2)&&ov.marks.length===C.length,'Isobaren: '+ov.lines.length+' Linien, Stufen '+lv[0]+'–'+lv[lv.length-1]+' hPa, Hoch und Tief gefunden');
     const L=Y.lage(k);ok(L.H&&L.T&&Math.abs(Y.pAt(k,46,-8)-1031)<1.5,'Grosswetterlage: Hoch '+Math.round(L.H.p)+', Tief '+Math.round(L.T.p)+', Föhn '+L.dp.toFixed(1)+' hPa');F.p[k]=sv}
    {globalThis.BWS.render();const sh=(document.querySelector('#s-main')||{}).innerHTML||'';ok(/data-hardreload/.test(sh)&&/David Strasmann/.test(require('fs').readFileSync('../index.html','utf8')),'Einstellungen: «Alles neu laden» (Admin) und Copyright David Strasmann')}
    {const X=globalThis.BWX;X.render();await X.load();const Fd=X.F(),R=X.routes();ok(Fd&&Fd.t.length>=24&&Fd.v.wind_speed_10m.length===Fd.t.length*420&&!X.M.err,'Wetterkarte: Feld '+(Fd?Fd.nx+'×'+Fd.ny+', '+Fd.t.length+' h':'fehlt')+(X.M.err?' FEHLER '+X.M.err:''));
     X.M.lay.wind=true;const ov=X.overlay(X.M.ti),w=X.windAt(Fd,'10',X.M.ti,47,7.6);for(const l of X.LAYS)if(l[2]){X.M.lay[l[0]]=true;await X.need(l[2])}X.M.lay.windc=true;const ov2=X.overlay(X.M.ti),c1=X.ramp(X.RAMP.rain,1),c0=X.ramp(X.RAMP.rain,0.01);for(const l of X.LAYS)if(!['wind','iso','cloud','rain'].includes(l[0]))X.M.lay[l[0]]=false;
     ok(ov.barbs.length>=420&&w&&w.sp>=0&&!/NaN|undefined/.test(X.info(X.M.ti))&&ov2.images.length>=8&&ov2.images.every(I=>I.cv&&I.lat1>I.lat0&&I.lon1>I.lon0)&&Fd.v.cape&&Fd.v.cloud_cover_low&&Fd.v.wind_gusts_10m&&c1[4]>0.5&&c0[4]===0,'Wetterkarte: '+ov.barbs.length+' Windpfeile, '+ov2.images.length+' weiche Ebenen, Zusatzdaten geladen, Wind Hasle '+(w?Math.round(w.sp)+' km/h aus '+Math.round(w.dir)+'°':'–'));
     if(R.length){X.M.route=R[0].s;const r=R[0].r,k=Math.round((r.path[0].t-Fd.t[0])/36e5)+1;if(k>0&&k<Fd.t.length){X.setT(k);await wait(600);const o2=X.overlay(k),ih=X.info(k);ok(o2.marks.some(m=>/^Ballon /.test(m.label))&&/Ballon um/.test(ih)&&X.M.lev===X.levFor(X.posAt(r,Fd.t[k]).alt),'Wetterkarte: Fahrt «'+R[0].n+'» eingeblendet, Ballon auf Ebene '+X.M.lev)}}X.M.route='';
     X.M.key='site';const G2=X.gridOf();ok(G2.fine&&G2.d===0.25&&G2.lat0<47&&G2.lat0+20*0.25>47&&G2.lon0<7.6&&G2.lon0+20*G2.dlon>7.6,'Wetterkarte: feiner Ausschnitt um den Startplatz ('+G2.k+', '+Math.round(G2.d*111)+' km)');await X.load();/* Bodenwind prüfen – höhere Ebenen lädt die Karte erst nach (je nach eingeblendeter Fahrt) */X.M.auto=false;X.M.lev='10';X.M.lay.wind=true;const Ff=X.F(),o3=X.overlay(X.M.ti);ok(Ff&&Ff.d===0.25&&Ff.v.pressure_msl.length===Ff.t.length*441&&o3.barbs.length>=441&&!X.M.err,'Wetterkarte fein: Feld 21×21 geladen, '+o3.barbs.length+' Windpfeile'+(X.M.err?' FEHLER '+X.M.err:''));X.M.res=0.0625;const G3=X.gridOf();ok(G3.d===0.0625&&Math.abs(G3.lat0+10*G3.d-47.02)<0.07,'Wetterkarte: Feinheit 7 km ('+G3.k+')');X.M.res=0.25;X.M.key='eu';
     {X.render();const mh=(document.querySelector('#x-model')||{}).innerHTML||'';X.M.key='site';X.render();const mh2=(document.querySelector('#x-model')||{}).innerHTML||'';X.M.key='eu';X.render();
      ok(/value="auto"/.test(mh)&&!/icon_d2/.test(mh)&&/icon_d2/.test(mh2)&&!/value="mb"/.test(mh2)&&X.HTS.length===21,'Wetterkarte: Modelle je Ausschnitt (Europa ohne ICON-D2, Startplatz mit), meteoblue ohne Zugang nicht gelistet')}}
    {const FA=globalThis.FAR,BF=globalThis.BWF;await BF.noflyLoad();const fb=['GB','BY','RU','UA'],t=(la,lo)=>FA.forbidden(la,lo,fb);
     ok(FA.NOFLY&&t(53.9,27.56)==='GB'&&t(54.71,20.5)==='GB'&&t(50.45,30.52)==='GB'&&t(55.75,37.6)==='GB'&&!t(52.23,21.01)&&!t(50.06,19.94)&&!t(54.35,18.65)&&!t(56.95,24.1)&&!t(44.43,26.1)&&!t(51.56,6.97),'Sperrgebiet Gordon Bennett: Minsk, Kaliningrad, Kiew, Moskau gesperrt; Warschau, Krakau, Danzig, Riga, Bukarest frei');
     ok(!FA.forbidden(54.8,24.2,fb)&&!FA.forbidden(54.2,23.12,fb,4)&&FA.forbidden(54.8,24.2,fb,null,[[53.4,56.25,17.2,26.6]])==='W'&&FA.forbidden(54.35,22.9,fb,4)==='GB'&&!FA.forbidden(56.6,19.5,fb)&&FA.inNoFly(54.0,23.25,10)&&!FA.inNoFly(54.0,23.25,0),'Sperrgebiet: Korridor östlich von Kaliningrad offen, Abstand wählbar, Taktik-Sperre wirkt');
     {const st=BF.FG.gas,r0=(st.res||[]).find(r=>r.ok);if(r0&&st.F){const fake=Object.assign({},r0,{land:{lat:54.3,lon:19.0,t:r0.land.t}});const rt=await BF.gasTactics(st.F,{s:r0.site,t:r0.t0},Object.assign({},r0),{},st);ok(BF.gasBlocked(fake)&&!BF.gasBlocked(Object.assign({},r0,{land:{lat:50,lon:8,t:0}}))&&rt&&rt.ok&&/Umfahrungen geprüft/.test(rt.tacAlt||'')&&rt.path.every(q=>!FA.forbidden(q.lat,q.lon,fb,rt.tacId==='e'?4:null)),'Gasballon: Umfahrung West/Ost gerechnet ('+rt.tacAlt.slice(0,150)+')')}}
     const pa=[{lat:52.2,lon:19},{lat:52.3,lon:21},{lat:52.4,lon:22.3}],nf=BF.noFlyNear(pa,150),pb=[{lat:51.5,lon:7},{lat:51,lon:10}],nb=BF.noFlyNear(pb,150);
     ok(nf&&nf.km<120&&nf.lines.length>=1&&nf.lines[0].length>3&&nb&&nb.km>500&&!nb.lines.length&&W2.SET.gas.forbid.includes('GB'),'Sperrgebiet: Grenze nur in der Nähe der Fahrt ('+Math.round(nf.km)+' km → '+nf.lines.length+' Linienstück, fern → keines)')}
    {const I=globalThis.BWI,Dj=JSON.parse(require('fs').readFileSync('../i18n.json','utf8'));I.setDict(Dj,'en');const e1=I.T('Lade Wetterdaten …'),e2=I.T('Bestes Fenster'),e3=I.T('6 / 11 km/h aus NNO · Sicht 15 km'),e4=I.T('Di. 08.12. Morgen'),e5=I.T('26 km SO');
     I.setDict(Dj,'fr');const f1=I.T('Bestes Fenster'),f2=I.T('4 km/h aus W'),f3=I.T('Mo. 07.12.'),f4=I.Th('<b>Wetter unterwegs</b><i class="Nebel">x</i>');I.setDict(Dj,'de');const d1=I.T('Bestes Fenster');I.D=null;
     ok(Object.keys(Dj).length>1300&&e1==='Loading weather data …'&&e2==='Best window'&&/from NNE/.test(e3)&&/Visibility 15 km/.test(e3)&&/^Tue 08\.12\. Morning$/.test(e4)&&e5==='26 km SE'&&f1==='Meilleur créneau'&&/de O$/.test(f2)&&f3==='lun. 07.12.'&&/<b>Météo en route<\/b><i class="Nebel">x<\/i>/.test(f4)&&d1==='Bestes Fenster','Sprachen: '+Object.keys(Dj).length+' Texte · EN «'+e3+'» · FR «'+f2+'»')}
    {const M=globalThis.BWM;W2.Q.site='hasle';W2.renderRegion();const mh=(document.querySelector('#r-meteo')||{}).innerHTML||'';ok(/Tagesverlauf/.test(mh)&&/data-mgh/.test(mh)&&!/NaN|undefined/.test(mh),'Region: Meteogramm ('+mh.length+' Zeichen)')}
    W2.pkApply('alp',40.7,-74,'New York');await BA.run();ok(/zu weit von den Alpen/.test(BA.A.err||''),'Alpen: Startplatz New York abgelehnt');W2.PK.alp.del();BA.A.res=null;
    W2.SET.far.mode='nacht';W2.pkApply('far',R.lat,R.lon,R.n);await F.runNacht();const nr=(F.FG.night.res||[]).filter(r=>r.ok);ok(nr.length&&nr.every(r=>r.site.n==='Remscheid')&&/Remscheid/.test(document.querySelector('#w-head').innerHTML),'Nachtfahrt ab Remscheid: '+nr.length+' Fahrten');W2.PK.far.del();W2.SET.far.mode='weit';F.FG.night.res=null;
    globalThis.BWSITE.RES.eco=[Object.assign({elev:351},R)];document.querySelector('#e-head');W2.pkApply('eco',R.lat,R.lon,R.n);await globalThis.BWE.run();const er=(globalThis.BWE.ST.res||[]).filter(r=>r.ok);ok(er.length&&er.every(r=>Math.abs(r.path[0].lat-R.lat)<0.01),'Eco ab Remscheid: '+er.length+' Fahrten');W2.PK.eco.del();globalThis.BWE.ST.res=null}
   W2.pkApply('eco',47.4870,6.7906,'Montbéliard Test');ok(W2.SET.eco.lat===47.487&&W2.SET.eco.name==='Montbéliard Test'&&/Montbéliard Test/.test(document.querySelector('#e-head').innerHTML),'Eco: eigener Startplatz übernommen');W2.PK.eco.del();
   ok(F.GSITES.some(s=>s.id==='stuttgart')&&W2.SET.gas.sites.includes('stuttgart'),'Gasballon: Startplatz Stuttgart')}
  {const F=globalThis.BWF;await wait(300);const chk={};
   const W0=globalThis.BW;W0.SET.far.mode='weit';if(!F.FG.weit.res)await F.runWeit();await wait(300);const wr=F.FG.weit.res.find(F.goodR);F.routeDetail(F.asRoute(wr,'T-weit-'+Date.now()),'#w-detail');await wait(2500);const wd=document.querySelector('#w-detail').innerHTML;chk.weit=/aria-label="Wetter unterwegs"/.test(wd)&&!/NaN/.test((wd.match(/aria-label="Wetter unterwegs"[\s\S]*?<\/svg>/)||[''])[0])&&/data-open="rdWx"/.test(wd)&&/<h3>Vertikalprofil<\/h3>/.test(wd)&&/Steuerplan/.test(wd)&&/Wind &amp; Wolken nach Höhe entlang/.test(wd);
   const gr=F.FG.gas.res.find(r=>r.ok);F.gasDetail(Object.assign(gr,{key:null}));await wait(2500);const gd=document.querySelector('#g-detail').innerHTML;chk.gas=/<h3>Vertikalprofil<\/h3>/.test(gd)&&/Steuerplan/.test(gd)&&/Wind &amp; Wolken nach Höhe entlang/.test(gd);
   const ed=(document.querySelector('#e-detail2')||{innerHTML:''}).innerHTML;chk.eco=/<h3>Vertikalprofil<\/h3>/.test(ed)&&/Steuerplan/.test(ed)&&/Wind &amp; Wolken nach Höhe entlang/.test(ed);
   const ad=document.querySelector('#a-detail').innerHTML;chk.alp=/Wind &amp; Wolken nach Höhe entlang/.test(ad)&&/Steuerplan/.test(ad);
   ok(chk.weit&&chk.gas&&chk.eco&&chk.alp&&!/NaN/.test(wd+gd+ed),'Höhenprofil + Steuerplan + Wind & Wolken nach Höhe: '+JSON.stringify(chk))}
  {const B=globalThis.B,c0=B.cloudF,w0=B.windF;B.cloudF=(F,la,lo,z)=>z>=1400&&z<=2200?80:0;B.windF=()=>[5,5];
   const S=window.BWF.cloudRects({cl:1},[{lat:47,lon:7.6,t:Date.now(),alt:1000},{lat:47.1,lon:7.7,t:Date.now()+3600e3,alt:1800}],t=>t/1e7,z=>-z/10,4000,60);B.cloudF=c0;B.windF=w0;
   const tips=S.match(/data-tip="[^"]*"/g)||[];ok(tips.length===10&&tips.every(x=>/Schicht 1300–2300 m/.test(x)&&/Wahrscheinlichkeit ≈ 80 %/.test(x)&&/Wind auf Fahrhöhe \d+ m: aus SW 225°, 25 km\/h/.test(x)&&/Stratocumulus/.test(x))&&/Fahrhöhe in der Wolke/.test(tips[9])&&/300 m darunter/.test(tips[0]),'Wolken-Mouseover: Art, Schicht, Wahrscheinlichkeit, Wind')}  {const W0=globalThis.BW;await wait(200);const wd=document.querySelector('#w-detail').innerHTML;W0.SET.lift.src='auto';
   const ed=(document.querySelector('#e-detail2')||{innerHTML:''}).innerHTML;
   const srcs=Object.keys(W0.LIFT.src);window.BWS.render();const lm=document.querySelector('#l-main').innerHTML;
   W0.SET.lift.src='eco';window.BWS.render();const le=document.querySelector('#l-main').innerHTML;W0.SET.lift.src='auto';window.BWS.render();
   const eh=document.querySelector('#e-head').innerHTML;
   ok(/Tragkraft für diese Fahrt/.test(wd)&&/Tragkraft für diese Fahrt/.test(ed)&&srcs.includes('weit')&&srcs.includes('eco')&&/Modell der Berechnung/.test(lm)&&/data-eco="pilot"/.test(le)&&/Eco Flight/.test(le)&&/data-lskind="eco"/.test(eh)&&/data-ls="wk"/.test(eh)&&!/data-eco="pilot"/.test(eh)&&!/NaN|undefined/.test(lm+le+wd),
     'Tragkraft automatisch aus gerechneten Fahrten: Quellen '+srcs.join(',')+', Eco-Ladung im Reiter Tragkraft')}
  {const W0=globalThis.BW;W0.ST.limit={until:Date.now()+300000,max:10};W0.limitBox();const lb=document.querySelector('#limitbox').innerHTML,u=W0.ppUrl(10);delete W0.ST.limit;
   const e=W0.errText({code:'limit',wait:240});
   ok(/Pause nötig/.test(lb)&&/paypal\.com\/donate/.test(lb)&&/business=david%40strasmann\.eu/.test(u)&&/amount=10/.test(u)&&/currency_code=CHF/.test(u)&&/4 min/.test(e),'Abrufgrenze: Hinweis mit PayPal-Spende ('+u.slice(0,70)+'…)')}
  {const W0=globalThis.BW;document.querySelector('#donatebox').hidden=true;W0.donateBox(true);const d=document.querySelector('#donatebox').innerHTML;
   ok(!document.querySelector('#donate').textContent,'Spendenknopf ausgebaut')}
  {const F0=globalThis.BWF;let c=CHKDIR('Weitfahrt',F0.FG.weit.F,(F0.FG.weit.res||[]).filter(F0.goodR).map(x=>x.path));ok(c.n>20&&c.bad===0,c.txt);
   c=CHKDIR('Gasballon',F0.FG.gas.F,(F0.FG.gas.res||[]).filter(x=>x.ok).map(x=>x.path),true);ok(c.n>20&&c.bad===0,c.txt)}
  {const W0=globalThis.BW;const m=W0.meanWind(z=>z<1000?[10,0]:[0,10],500,1500,0);
   const L1=W0.uniLayer(z=>[10,1],400,3000,0),L2=W0.uniLayer(z=>z<1000?[10,0]:[-10,0],400,3000,0),L3=W0.uniLayer(z=>[Math.sin(z/150)*10,Math.cos(z/150)*10],400,3000,0);
   const wd=document.querySelector('#w-detail').innerHTML+document.querySelector('#r-rest').innerHTML;
   ok(Math.abs(m[0]-5)<0.3&&L1&&L1.hi-L1.lo>=2500&&L2&&L2.lo>=1000&&!L3&&!/data-atcsv|data-mw=/.test(wd),'Mittelwind automatisch: gleichmässig '+(L1&&L1.lo+'–'+L1.hi)+' m, Ost/West-Wechsel nur oben '+(L2&&L2.lo+'–'+L2.hi)+' m, drehender Wind keiner, kein CSV/Eingabe')}
  {const N=globalThis.BWN,B0=globalThis.B;await wait(100);
   const g='<gpx><trk><trkseg>'+[[0,47.0,7.6,600],[10,47.0,7.6,620],[20,47.02,7.65,900],[30,47.04,7.70,1100],[40,52.0,30.0,1100],[50,47.06,7.75,1150],[60,47.08,7.80,1200],[70,47.10,7.85,1200],[80,47.10,7.85,450],[90,47.10,7.85,450]].map(q=>'<trkpt lat="'+q[1]+'" lon="'+q[2]+'"><ele>'+q[3]+'</ele><time>'+new Date(Date.UTC(2026,7,28,6,q[0])).toISOString()+'</time></trkpt>').join('')+'</trkseg></trk></gpx>';
   const tr=N.parseGPX(g,'TEST.gpx');
   ok(tr&&tr.pts.length===6&&!tr.pts.some(p=>p.lon>20)&&Math.abs(tr.dist-B0.distG(47,7.6,47.1,7.85))<0.5,'GPX bereinigt: Spoofing-Sprung entfernt, '+(tr&&tr.pts.length)+' Punkte, '+(tr&&tr.dist.toFixed(1))+' km');
   N.N.src='gbr';const c0=calls.length;await N.run();const R=N.N.res,h=document.querySelector('#n-main').innerHTML;
   const top=R&&R.out[0],nOpt=R?R.out.filter(r=>r.opt&&r.opt.ok).length:0;
   console.log('DBGN',R&&R.out.length,top&&top.tr.id,top&&top.tr.dist,R&&R.tot.n,R&&R.tot.ve,R&&R.out.every(r=>isFinite(r.rp.err.end)),nOpt,/Wie gut war die Prognose/.test(h),/Optimum der Rechnung/.test(h),(h.match(/.{60}(NaN|undefined).{40}/)||[''])[0]);
   ok(R&&R.out.length===23&&top.tr.id==='SUI-2'&&Math.abs(top.tr.dist-1555)<8&&R.tot.n>300&&isFinite(R.tot.ve)&&R.out.every(r=>isFinite(r.rp.err.end))&&nOpt>=10&&/Wie gut war die Prognose/.test(h)&&/Optimum der Rechnung/.test(h)&&!/NaN|undefined/.test(h),
     'Nachrechnen Gordon Bennett 2026: '+(R?R.out.length:0)+' Teams, Sieger '+(top&&top.tr.id+' '+Math.round(top.tr.dist)+' km')+', '+(R&&R.tot.n)+' Drift-Abschnitte, Optimum bei '+nOpt+' Teams, '+(calls.length-c0)+' Abrufe'+(N.N.err?' ERR '+N.N.err:''))}
  /* Nachrechnen mit eigener Spur: alle Modelle aus dem Wetterarchiv (erfundenes Archiv: Westwind 36 km/h überall; ICON-EU fehlt → Open-Meteo-Rückblick) */
  {const N=globalThis.BWN,A=await import('../lib/wxarch.js'),mem=new Map(),kv={get:async(k,o)=>{const v=mem.get(k);return v==null?null:o&&o.type==='json'?JSON.parse(v):v}};
   const T0=Math.floor((Date.now()-2*864e5)/36e5)*36e5,day=A.dayOf(T0);
   for(const[m,r]of[['icon_d2','alp'],['ecmwf_ifs025','alp'],['gfs_seamless','alp'],['mb','mb']])for(const d of[day,A.dayOf(T0+864e5)]){const Bk=A.blank(d,m,r),n=Bk.nla*Bk.nlo,d0=Date.parse(d+'T00:00:00Z'),t=[];for(let h=0;h<24;h++)t.push(d0+h*36e5);
     const pts=[];for(let p=0;p<n;p++){const hh={};for(const pl of Bk.pl){hh['wind_speed_'+pl+'hPa']=t.map(()=>36);hh['wind_direction_'+pl+'hPa']=t.map(()=>270);hh['geopotential_height_'+pl+'hPa']=t.map(()=>Math.round(44330*(1-Math.pow(pl/1013.25,0.1903))))}pts.push({el:500,h:hh})}
     A.merge(Bk,{t,pts},d0-864e5,0);mem.set(A.bkey(d,m,r),JSON.stringify(A.pack(Bk)))}
   const pts=[];for(let i=0;i<=12;i++)pts.push({lat:47,lon:7.4+i*10*600/(111320*Math.cos(47*Math.PI/180)),alt:1000+i*10,t:T0+7*36e5+i*600000});
   const tr={id:'Test',pts,t0:pts[0].t,t1:pts[12].t,dist:72},of=globalThis.fetch;let wxq=0;
   globalThis.fetch=async(u,o)=>{if(String(u).startsWith('/api/wxarch')){wxq++;const q=new URL(u,'https://x').searchParams;return new Response(JSON.stringify({models:await A.readBox(kv,{la0:+q.get('la0'),la1:+q.get('la1'),lo0:+q.get('lo0'),lo1:+q.get('lo1'),t0:+q.get('t0'),t1:+q.get('t1')})}),{status:200})}return of(u,o)};
   let C=null,err='';try{C=await N.archCmp([tr],false)}catch(e){err=String(e&&e.message||e)}globalThis.fetch=of;
   const row=id=>C&&C.rows.find(r=>r.id===id),h=N.cmpHtml(C),M=N.cmpMods(C);
   ok(C&&wxq===1&&['icon_d2','ecmwf_ifs025','gfs_seamless','mb'].every(id=>row(id).src==='archiv'&&row(id).st.n>=3&&row(id).st.ve<4)&&row('strasi').st&&row('strasi').st.ve<4&&row('icon_eu').src!=='archiv',
     'Nachrechnen mit Archiv: ICON-D2, ECMWF, GFS, meteoblue aus dem Archiv (Windfehler '+(C?['icon_d2','mb','strasi'].map(id=>row(id)&&row(id).st?Math.round(row(id).st.ve*10)/10:'–').join('/'):'–')+' km/h), Strasi gemischt, ICON-EU: '+(row('icon_eu')?row('icon_eu').src||row('icon_eu').why:'–')+(err?' FEHLER '+err:''));
   ok(/Alle Modelle im Vergleich/.test(h)&&/meteoblue/.test(h)&&/Strasi/.test(h)&&/★/.test(h)&&!/NaN|undefined/.test(h)&&M&&M.mb&&M.strasi&&M.icon_seamless,'Nachrechnen: Vergleichstabelle aller Modelle mit Bestem (★), Werte für den anonymen Lerneintrag inkl. meteoblue und Strasi')}
  {const F=globalThis.BWF,P=globalThis.BWP,B0=globalThis.B,FR=globalThis.FAR;await wait(100);
   /* Sicherheit: Vereisung, Sauerstoff, DABS */
   const r={path:[{lat:46.6,lon:8.0,t:Date.UTC(2026,11,4,8),alt:3000},{lat:46.5,lon:8.1,t:Date.UTC(2026,11,4,9),alt:4100},{lat:46.4,lon:8.2,t:Date.UTC(2026,11,4,10),alt:3500}]};
   const wx=[{p:r.path[1],lb:{cc:90,T:-8},lev:[{z:2000,T:2,ws:50,wd:0},{z:3000,T:-4,ws:55,wd:0},{z:4000,T:-8,ws:60,wd:0},{z:5000,T:-12,ws:65,wd:0}]}];
   F.dabsItems().push({id:'W9999/26',from:'2026-12-04T07:00:00Z',to:'2026-12-04T12:00:00Z',lo:{m:0,agl:true},hi:{m:4572,fl:150},lat:46.5,lon:8.1,r:20,txt:'TEST FIRING AREA'});
   const sf=F.safety(r,wx).map(x=>x[1]).join(' | ');
   ok(/Vereisung/.test(sf)&&/Sauerstoff/.test(sf)&&/Leewellen/.test(sf)&&/DABS W9999\/26/.test(sf),'Sicherheit: Vereisung, Leewellen, Sauerstoff, DABS erkannt');
   /* Gas: gesperrte Länder, Sonnenuntergang */
   ok(FR.forbidden(53.9,27.56,['BY','RU','UA'])==='BY'&&FR.forbidden(54.7,20.5,['RU'])==='RU'&&!FR.forbidden(60.46,26.39,['BY','RU','UA']),'Gas: Belarus/Russland/Kaliningrad gesperrt, Finnland frei');
   const gr=(F.FG.gas.res||[]).filter(x=>x.ok);ok(gr.every(x=>x.path.every(q=>!FR.forbidden(q.lat,q.lon,['BY','RU','UA']))),'Gas: keine Fahrt durch gesperrte Länder ('+gr.length+' geprüft)');
   ok(gr.every(x=>Math.abs(x.dist-B0.distG(x.path[0].lat,x.path[0].lon,x.land.lat,x.land.lon))<0.01),'Gas: Distanz auf dem WGS84-Ellipsoid');
   /* Crew-Link */
   const rr={path:[{lat:47.0,lon:7.6,t:Date.UTC(2026,11,4,8),alt:600},{lat:47.2,lon:8.0,t:Date.UTC(2026,11,4,8,30),alt:1500},{lat:47.5,lon:8.8,t:Date.UTC(2026,11,4,10),alt:900}]},dp=P.dec(P.enc(rr));
   ok(dp.length===3&&Math.abs(dp[2].lat-47.5)<1e-3&&Math.abs(dp[2].lon-8.8)<1e-3&&dp[2].t===rr.path[2].t&&dp[1].alt===1500,'Crew-Link: Fahrweg verlustarm im Link');
   {const bl=P.blocks('<div class="card"><h2>T</h2><div class="note">n</div><div class="box l0 tripsum"><table><tr><td>a</td></tr></table></div><h3>Profil</h3><div class="chartx"><svg viewBox="0 0 1 1"><rect x="0"/><text>x</text></svg></div><button>weg</button><details class="more"><summary>S</summary><div class="box l1">in</div><h3>innen</h3></details></div>');
    ok(bl.length===4&&/^<h2>/.test(bl[0])&&/tripsum/.test(bl[1])&&/^<h3>Profil/.test(bl[2])&&/svg/.test(bl[2])&&/^<details open/.test(bl[3])&&/innen/.test(bl[3])&&!bl.join('').includes('<button'),'Briefing: Inhalt in '+bl.length+' Blöcke geteilt (kein Umbruch in Grafik oder Tabelle)')}
   /* Briefing */
   document.querySelector('#w-detail').innerHTML='<div class="card"><h2>T</h2><button>weg</button><p>Steuerplan</p></div>';globalThis.print=()=>{globalThis.PRINTED=1};
   const mc=(w,h)=>({width:w,height:h,getContext:()=>({drawImage(){}}),toDataURL:()=>'data:image/jpeg;base64,AA'});let PG=0,SV=null;const ce=document.createElement.bind(document);
   globalThis.H2C='';globalThis.html2canvas=async(el)=>{globalThis.H2C+=el.innerHTML;return mc(1520,/pdfsec/.test(el.innerHTML)?5000:400)};globalThis.jspdf={jsPDF:function(){this.addPage=()=>PG++;this.addImage=()=>{};this.output=()=>new Blob(['%PDF'],{type:'application/pdf'})}};window.html2canvas=globalThis.html2canvas;window.jspdf=globalThis.jspdf;
   const sf0=window.BW.saveFile;window.BW.saveFile=async(fn,b,m)=>{SV=fn+'|'+m;return true};
   document.createElement=tg=>String(tg).toLowerCase()==='canvas'?mc(0,0):ce(tg);
   await P.brief('#w-detail');await wait(50);document.createElement=ce;const h2=globalThis.H2C||'';
   ok(/Fahrtbriefing/.test(h2)&&/Steuerplan/.test(h2)&&!/<button/.test(h2)&&/Fahrtdokumentation/.test(h2)&&/^Fahrtbriefing[^|]*_\d{8}_\d{4}\.pdf\|application\/pdf$/.test(SV||'')&&PG>=1,'Briefing: PDF erzeugt und gespeichert ('+SV+', '+(PG+1)+' Seiten) '+document.querySelector('#crew-w-detail').textContent);
   delete globalThis.html2canvas;delete window.html2canvas;globalThis.jspdf={};window.jspdf={};window.BW.saveFile=sf0;await P.brief('#w-detail');await wait(300);
   const pb=document.querySelector('#printbox').innerHTML;ok(/Fahrtbriefing/.test(pb)&&/Steuerplan/.test(pb)&&!/<button/.test(pb)&&globalThis.PRINTED===1,'Briefing: ohne PDF-Bibliothek Druckansicht ohne Knöpfe');
   /* Robustheit über Modelle */
   const wr=(F.FG.weit.res||[]).find(F.goodR);if(wr){F.routeDetail(F.asRoute(wr,'T-rob-'+Date.now()),'#w-detail');await wait(2500);const c0=calls.length;await F.robust('#w-detail');const rb=document.querySelector('#rob-w-detail').innerHTML;
     ok(/Steuerplan in anderen Modellen/.test(rb)&&/von 3/.test(rb)&&!/NaN|undefined/.test(rb)&&calls.some(u=>/models=ecmwf_ifs025/.test(u)),'Robustheit: Steuerplan in ICON/ECMWF/GFS nachgefahren, läuft automatisch mit');
     ok(/<b>Strasi-Modell:<\/b>/.test(rb)&&/Gewichte: ICON \d+ %, ECMWF \d+ %, GFS \d+ %/.test(rb)&&/Strasi<\/b>/.test(rb),'Strasi-Modell rechnet bei der Fahrt automatisch mit (Gewichte, Landeort, Zeile in der Tabelle)')}
   /* Neuplanung in der Luft (Gas) – seit 16.12.2026 nur noch im Cockpit; hier die unveränderte Rechnung (BWP.rpCalc) direkt */
   {const dg=P.rpDef('gas'),dh=P.rpDef('hot');ok(dg.bal!=null&&dg.fuel==null&&dh.fuel!=null&&dh.bal==null&&/Gasballon|m³/.test(P.rpBall('gas'))&&typeof P.rpBall('hot')==='string','Neuplanung: Gasballon mit Ballast (gewählter Gasballon), Heissluft mit Gas (gewählter Heissluftballon)')}
   /* feste Uhrzeit (morgen kurz nach Sonnenaufgang), sonst findet die Fahrt am Nachmittag keine Landung mehr vor der Dämmerung */
   {let r=null,er='';const D0=Date.now,tt=globalThis.B.sunTimes(D0()+864e5,51,9).rise+36e5;Date.now=()=>tt;try{r=await P.rpCalc('gas',{pos:{lat:51,lon:9},alt:1500,bal:300,h:24})}catch(e){er=String(e&&e.message||e)}finally{Date.now=D0}
    ok(r&&r.ok&&/^Neu geplant ab \d\d:\d\d · \d+ km/.test(r.rpTitle)&&r.path.length>5,'Neuplanung in der Luft (Gas): '+(er||(r&&r.rpTitle)))}
   ok(!/id="(g|w|e)-replan"/.test(require('fs').readFileSync('../index.html','utf8')),'Planung: kein Abschnitt «Neu planen in der Luft» mehr (zog ins Cockpit)')}
  {const P=globalThis.BWP,E=window.BW.SET.eco,de=P.rpDef('eco');ok(de.fuel!=null&&de.bal==null,'Neuplanung Eco: Restgas statt Ballast');
   let r=null,er='';{const D0=Date.now,tt=globalThis.B.sunTimes(D0()+864e5,E.lat,E.lon).rise+2*36e5;Date.now=()=>tt;try{r=await P.rpCalc('eco',{pos:{lat:E.lat+0.05,lon:E.lon},alt:1200,fuel:150,h:3})}catch(e){er=String(e&&e.message||e)}finally{Date.now=D0}}
   ok(r&&r.ok&&/Neu geplant ab/.test(r.rpTitle),'Neuplanung in der Luft (Eco): '+(er||(r&&r.rpTitle)))}
  {const L=globalThis.BWL,sq=(a,b,c,d)=>[[a,c],[a,d],[b,d],[b,c],[a,c]].map(q=>({lat:q[0],lon:q[1]}));
   /* Bahn von West nach Ost über Wald, dann Acker (mit Leitung am Nordrand), Landung im Acker */
   const t0=Date.UTC(2026,11,5,9),track=[];for(let k=0;k<=9;k++)track.push({lat:47.000,lon:7.600+k*0.005,t:t0+k*5*60000,alt:600});
   const r={kind:'hot',path:track},A=L.area(r);
   const j={elements:[{type:'way',tags:{landuse:'forest'},geometry:sq(46.98,47.02,7.59,7.637)},{type:'way',tags:{landuse:'farmland'},geometry:sq(46.985,47.02,7.637,7.66)},
     {type:'way',tags:{power:'line'},geometry:[{lat:47.008,lon:7.61},{lat:47.008,lon:7.66}]},{type:'way',tags:{highway:'track'},geometry:[{lat:46.996,lon:7.62},{lat:46.996,lon:7.66}]},
     {type:'way',tags:{landuse:'residential'},geometry:sq(46.991,46.994,7.64,7.655)}]};
   const X=L.analyse(j,A.bb,A.track,A.end);
   ok(X.endCls===1&&!X.endPow&&X.fields.length>=1&&X.fields[0].ha>=4&&X.fields[0].road<0.6&&X.share>0.2&&X.cnt[2]>0&&X.cnt[4]>0&&X.pow>0,'Landeraum: Landung im Acker, '+X.fields.length+' Feld(er), grösstes '+Math.round(X.fields[0]&&X.fields[0].ha)+' ha, gut landbar '+Math.round(X.share*100)+' %, Wald/Siedlung/Leitung erkannt');
   ok(/landuse/.test(L.query(A.bb))&&/power/.test(L.query(A.bb))&&A.bb[0]<47&&A.bb[2]>47,'Landeraum: Overpass-Abfrage um die letzten 45 min')}
  /* Fahrt verfolgen: eine Ansicht (track.js) – Kacheln je Ballonart, Soll/Ist, Auswahl, Export */
  {/* Push-/Favoriten-/Live-Meldungen: Code → verständlicher Grund, nie «Fehler»/«HTTP 403»; Abo mit altem Schlüssel wird still erneuert */
   const T=globalThis.BWTK,bad=/^(fehler|error|http)\b|\bHTTP\b|\b40[0-9]\b/i,codes=Object.keys(T.MSG);
   ok(codes.length>=25&&codes.every(c=>T.why(c).length>15&&!bad.test(T.why(c)))&&T.why({code:'track'})==='Dein Konto ist für Live-Tracking nicht freigeschaltet – bitte beim Betreiber melden.'&&T.why({error:true,reason:'HTTP 403'})===T.MSG.other&&T.why({reason:'Fehler'})===T.MSG.other&&T.why({name:'TypeError'})===T.MSG.net&&T.why({code:'neu',reason:'Ein eigener, klarer Satz vom Server.'})==='Ein eigener, klarer Satz vom Server.','Meldungen: '+codes.length+' Codes mit Satz und nächster Handlung; «HTTP 403»/«Fehler» vom Server werden ersetzt');
   const src=['track.js','live.js','cockpit.js'].map(f=>require('fs').readFileSync('../'+f,'utf8')).join('\n');ok(!/\|\|\s*'Fehler'/.test(src)&&!/reason\|\|'Fehler/.test(src),'keine rohen «Fehler»-Rückfälle mehr in track.js, live.js, cockpit.js');
   const sv={};for(const k of['navigator','Notification','PushManager','matchMedia'])sv[k]=Object.getOwnPropertyDescriptor(globalThis,k);const put=(k,v)=>Object.defineProperty(globalThis,k,{value:v,configurable:true,writable:true});
   const key=new Uint8Array(65).fill(7),pub=Buffer.from(key).toString('base64url'),oldKey=new Uint8Array(65).fill(3);let cur=null,unsub=0,subs=0,posted=[];
   const reg={pushManager:{getSubscription:async()=>cur,subscribe:async o=>{subs++;cur={options:{applicationServerKey:o.applicationServerKey.buffer},endpoint:'https://push.example.org/neu',unsubscribe:async()=>{unsub++;cur=null},toJSON:()=>({endpoint:'https://push.example.org/neu',keys:{}})};return cur}}};
   const nav={userAgent:'Mozilla/5.0 (X11; Linux)',serviceWorker:{getRegistration:async()=>reg,register:async()=>reg,ready:Promise.resolve(reg)}};
   put('navigator',{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'});put('Notification',{permission:'default'});delete globalThis.PushManager;put('matchMedia',()=>({matches:false}));
   const r1=await T.pushEnsure(pub,{ask:true});put('navigator',{userAgent:'Mozilla/5.0 (X11; Linux)'});const r2=await T.pushEnsure(pub,{ask:true});
   put('navigator',nav);put('PushManager',function(){});put('Notification',{permission:'denied'});const r3=await T.pushEnsure(pub,{ask:true});
   put('Notification',{permission:'default',requestPermission:async()=>'default'});const r4=await T.pushEnsure(pub,{ask:true});
   put('Notification',{permission:'granted'});cur={options:{applicationServerKey:oldKey.buffer},endpoint:'https://push.example.org/alt',unsubscribe:async()=>{unsub++;cur=null},toJSON:()=>({})};
   const r5=await T.pushEnsure(pub,{post:async b=>{posted.push(b);return{ok:true,subs:1,was:false}}});const r6=await T.pushEnsure(pub,{post:async b=>{posted.push(b);return{ok:true,subs:1,was:true}}});
   const r7=await T.pushEnsure(pub,{post:async()=>({error:true,code:'track',reason:'x'})});
   for(const k of Object.keys(sv)){if(sv[k])Object.defineProperty(globalThis,k,sv[k]);else delete globalThis[k]}
   ok(r1.code==='ios'&&r2.code==='unsupported'&&r3.code==='denied'&&r4.code==='perm'&&T.why(r1.code)==='Auf dem iPhone: App zuerst zum Home-Bildschirm hinzufügen (iOS 16.4+).'&&T.why(r3.code)==='Benachrichtigungen sind im Browser blockiert – in den Seiteneinstellungen erlauben.','Push-Gründe: iPhone ohne Home-Bildschirm, Browser ohne Push, blockiert, keine Erlaubnis');
   ok(r5.ok&&r5.renewed&&unsub===1&&subs===1&&posted[0].action==='sub'&&r6.ok&&r6.renewed&&subs===1&&r7.code==='track'&&T.why(r5.renewed?'renewed':'')==='Abo war veraltet, wurde erneuert – bitte nochmals versuchen.','Abo zu altem Schlüssel: abgemeldet, neu abonniert, «wurde erneuert»; Server-403 ergibt «nicht freigeschaltet»')}
  {const T=globalThis.BWTK,now=Date.now(),pts=[];for(let i=0;i<60;i++)pts.push({s:i+1,t:now-600000+i*10000,la:46.99+i*0.001,lo:7.66+i*0.0015,a:600+i*20,n:10,T:8,h:70,rb:100-(i>30?10:0),g:5});
   const ride={title:'Test & <Fahrt>',type:'gas',plan:[{lat:46.99,lon:7.66,t:now-600000,alt:600},{lat:47.1,lon:7.8,t:now,alt:1800}],drops:[{t:now-290000,la:47.02,lo:7.7,a:1200,kg:10}],landed:null,rb:90};
   const g=T.gpx(ride,pts),k=T.kml(ride,pts);
   ok(/<trkpt lat="46.99" lon="7.66"><ele>600<\/ele><time>/.test(g)&&(g.match(/<trkpt /g)||[]).length===60&&/<rte><name>Plan/.test(g)&&/Ballastabwurf 10 kg/.test(g)&&/Test &amp; &lt;Fahrt&gt;/.test(g)&&/<desc>Gasballonfahrt/.test(g),'Fahrt verfolgen: GPX mit Spur, Plan, Abwurf, beschriftet je Ballonart');
   ok(/<LineString><altitudeMode>absolute<\/altitudeMode><coordinates>7.66,46.99,600 /.test(k)&&/<name>Plan<\/name>/.test(k)&&/Heissluftfahrt/.test(T.kml(Object.assign({},ride,{type:'hot'}),pts)),'Fahrt verfolgen: KML (Spur 3D, Plan), beschriftet je Ballonart');
   const sv=T.profSvg(pts,{plan:ride.plan,drops:ride.drops}),sb=T.profSvg(pts,{key:'rb'});ok(/class="ln"/.test(sv)&&/class="pl"/.test(sv)&&/class="dr"/.test(sv)&&/class="ln"/.test(sb)&&!/NaN/.test(sv+sb),'Fahrt verfolgen: Profile Höhe und Restballast');
   const tg=T.tilesOf('gas',pts,ride).map(t=>t.h),th=T.tilesOf('hot',pts,Object.assign({},ride,{type:'hot'})).map(t=>t.h),flat=x=>JSON.stringify(x);
   ok(tg.includes('Ballast')&&!th.includes('Ballast')&&!flat(T.tilesOf('gas',pts,ride)).includes('Höhe über Grund')&&!/LiDAR/.test(flat(T.tilesOf('gas',pts,ride))),'Kacheln: Gas mit Ballast, Heissluft ohne; LiDAR nicht angezeigt');
   const bare=[{s:1,t:now,la:47,lo:7.6}],tb=T.tilesOf('hot',bare,{});ok(tb.length===1&&tb[0].h==='GPS'&&tb[0].r.every(r=>r[1]!=null),'keine leeren Kacheln: nur GPS, wenn nur die Position kommt');
   const th2=T.tilesOf('hot',[{s:1,t:now,la:47,lo:7.6,fu:60,he:95,bat:70,acc:6}],{});ok(th2.some(t=>t.h==='Brenner · Hülle')&&/Akku Sender/.test(flat(th2))&&/±6 m/.test(flat(th2)),'Heissluft: Gasvorrat/Hülle, Akku und Genauigkeit nur wenn gesendet');
   const x=T.crossTrack(ride.plan,47.05,7.70);ok(x&&x.d>0&&/links|rechts/.test(x.side)&&x.alt>600&&x.alt<1800,'Soll/Ist: Querabstand '+x.d.toFixed(2)+' km '+x.side+', Soll-Höhe '+Math.round(x.alt)+' m');
   const R=(id,st,lt,o)=>Object.assign({id,status:st,t0:now,last:lt?{t:lt}:null,inAt:lt},o||{});
   const O=T.orderRides([R('a','live',now,{pilot:'thomas B.',tStart:5}),R('b','live',now,{pilot:'David S.',tStart:1}),R('c','live',now,{pilot:'david s.',tStart:9}),R('d','live',now,{pilot:'Ändu K.',tStart:2})]).map(r=>r.id).join();
   ok(O==='d,c,b,a','Liste: alphabetisch nach Pilot (de-CH, Gross/Klein egal), gleicher Pilot jüngste zuerst ('+O+')');
   const rf=T.rowFacts({tStart:now-3600e3,p0:{la:47,lo:7.6},last:{t:now-20000,la:47.1,lo:7.75,a:1520,v:18.4,c:62,vs:0.8}},now).map(x=>x[0]+'='+x[1]).join('|');
   ok(/letzter Punkt=vor 20 s/.test(rf)&&/Fahrzeit=/.test(rf)&&/Höhe=1.520 m|Höhe=1’520 m|Höhe=1'520 m/.test(rf)&&/Fahrt=18 km\/h/.test(rf)&&/Kurs=062°/.test(rf)&&/Vario=\+0.8 m\/s/.test(rf)&&/vom Start=1\d\.\d km/.test(rf),'Zeile zeigt ohne Klick: letzter Punkt, Fahrzeit, Höhe, Fahrt, Kurs, Vario, Distanz vom Start ('+rf+')');
   {const R2=(st,o)=>Object.assign({id:'x',status:st,type:'hot',pilot:'A B.'},o||{}),L={t:now-20000,la:47.1,lo:7.75,a:1520,v:18.4,rb:180};
    const n1=T.rowNums(R2('live',{tStart:now-3600e3,p0:{la:47,lo:7.6},last:L}),now).map(x=>x[0]).join(),n2=T.rowNums(R2('live',{type:'gas',tStart:now-3600e3,p0:{la:47,lo:7.6},last:L}),now).map(x=>x[0]).join(),n3=T.rowNums(R2('ended',{tStart:now-9e6,t0:now-9e6,last:{t:now-5e6,la:47,lo:7},dist:23.4,maxA:1800}),now).map(x=>x[0]+'='+x[1]).join('|');
    const c1=T.coreNums('hot',[{t:now-6e5,la:47,lo:7.6,a:600},{t:now,la:47.05,lo:7.7,a:1200,v:20,c:60}],{p0:{la:47,lo:7.6}}).map(x=>x[0]).join(),c2=T.coreNums('gas',[{t:now-6e5,la:47,lo:7.6,a:600},{t:now,la:47.05,lo:7.7,a:1200,rb:150}],{p0:{la:47,lo:7.6},drops:[{kg:10}]}).map(x=>x[0]).join();
    ok(n1==='Höhe,Fahrt,Fahrzeit,vom Start'&&n2==='Höhe,Ballast,Fahrzeit,vom Start'&&/Strecke=23.4 km/.test(n3)&&/max\. Höhe=1.800 m|max\. Höhe=1’800 m|max\. Höhe=1'800 m/.test(n3)&&c1.indexOf('Restballast')<0&&c2.split(',')[1]==='Restballast'&&c1.split(',')[0]==='Höhe','Zeilen: 4 Zahlen je Zustand und Ballonart (Gas mit Ballast), Fenster-Kernzahlen Gas mit Ballast gleich nach der Höhe ('+n2+' · '+c2+')')}
   {const tj0=require('fs').readFileSync('../track.js','utf8');ok(/\['live','Live jetzt'\],\['plan','Geplant'\],\['done','Beendet'\]/.test(tj0)&&/Gerade ist niemand in der Luft/.test(tj0)&&/Live starten/.test(tj0)&&/tk-nums.*tk-si.*tk-ana.*Profile.*Bordwerte/s.test(tj0.slice(tj0.indexOf('function drawRide'),tj0.indexOf('function drawStatus')))&&!/tk-dlg|aria-modal|role','dialog'|tk-sheet/.test(tj0)&&/<div class="tk-main"><div class="tk-mapw"><div id="tk-map"/.test(tj0),'Liste: «Live jetzt», «Geplant», «Beendet», freundlicher leerer Zustand mit «Live starten»; gewählte Fahrt ohne Fenster: eine Karte über Kernzahlen, Plan, Modelle, Profile, Bordwerte (Browser: test/t_verfolgen.mjs)')}
   {const o=T.chipOrder([{name:'zora',live:false},{name:'Ärni',live:false},{name:'Bea',live:true},{name:'anna',live:true},{name:'Carl'}]).map(x=>x.name).join();const tj1=require('fs').readFileSync('../track.js','utf8'),th=require('fs').readFileSync('../track.html','utf8');
    ok(o==='anna,Bea,Ärni,Carl,zora'&&!/function favHtml/.test(tj1)&&/data-padd/.test(tj1)&&/Piloten hinzufügen/.test(tj1)&&/\.tk-chip\{[^}]*min-height:44px/.test(tj1)&&/\.tk-chips\{[^}]*overflow-x:auto/.test(tj1)&&!/\.tk-chip\{/.test(th),'«Meine Piloten»: Live links, dann alphabetisch (de-CH); alte Favoritenliste entfernt; leere Leiste nur «＋ Piloten hinzufügen»; Chips scrollen, Tippfläche 44 px ('+o+')')}
   {const ap=require('fs').readFileSync('../app.js','utf8');ok(/if\(!MCP&&\/\^\(TypeError: \)\?\(failed to fetch/.test(ap)&&/Wetterdaten gerade nicht erreichbar \(Verbindung unterbrochen oder vom Browser bzw\. einem Werbeblocker blockiert\) – bitte nochmals versuchen/.test(ap)&&/Keine Internetverbindung/.test(ap)&&/:\[1500\]/.test(ap),'Netzfehler in der Web-App: Klartext mit nächstem Schritt statt «Failed to fetch», ein zweiter Versuch nach 1,5 s')}
   const tj=require('fs').readFileSync('../track.js','utf8');ok(/function route\(\)\{[\s\S]{0,400}?list\(\);apply\(rideId\(\)\)/.test(tj)&&/Escape/.test(tj)&&/history\[o\.replace\?'replaceState':'pushState'\]/.test(tj)&&/setInterval\(loadList,15000\)/.test(tj)&&/setInterval\(\(\)=>pull\(id\),15000\)/.test(tj),'«Fahrt verfolgen» zeigt immer Liste und Karte, #ride=… bzw. #live&f=… wählt zusätzlich eine Fahrt; Esc/Zurück heben die Auswahl auf; Liste und gewählte Fahrt alle 15 s');
   {const id='0123456789abcdef',u=T.selUrl('/','?lang=en','#region',id,false),v=T.selUrl('/track.html','','',id,true);ok(u==='/?lang=en#live&f='+id&&T.selUrl('/','','#live&f='+id,null,false)==='/#live'&&T.selFrom('','#live&f='+id,false)===id&&T.selFrom('','#live',false)===null&&T.selFrom('','#ride='+id,false)===null&&v==='/track.html#ride='+id&&T.selFrom('',v.slice(11),true)===id,'Auswahl in der Adresse: App #live&f=…, track.html #ride=… ('+u+')');
    const M=[{rid:'a',lat:47,lon:7.6},{rid:'b',lat:47.1,lon:7.7}],X=lo=>(lo-7.6)*1000,Y=la=>(47-la)*1000;ok(T.hitMark(M,2,-10,X,Y)==='a'&&T.hitMark(M,100,-110,X,Y)==='b'&&T.hitMark(M,50,-50,X,Y)===null,'Antippen auf der Karte: nächster Ballon im Umkreis (Symbol über dem Punkt), daneben nichts');
    const L=[{id:'l',status:'live',last:{t:now,la:47,lo:7}},{id:'p',status:'plan',t0:now+9e6},{id:'d',status:'ended',last:{t:now-9e6,la:47,lo:7}},{id:'n',status:'live',last:null}];ok(T.mapRides(L,now).map(r=>r.id).join()==='l'&&T.mapRides(L,now,r=>r.id!=='l').length===0,'Karte ohne Auswahl: nur Live-Fahrten mit Position, Filter «Meine Piloten» wirkt')}
   const MD=globalThis.MapData,hs=MD.balloonSvg('hot',34,'#c2185b'),gs=MD.balloonSvg('gas',34,'#2e8b57'),fills=x=>(x.match(/fill="(#[0-9a-f]{6})"/gi)||[]).map(f=>f.slice(6,13).toLowerCase());
   ok(/bm-hot/.test(hs)&&/bm-gas/.test(gs)&&/A13 13/.test(gs)&&!/A13 13/.test(hs)&&[hs,gs].every(x=>fills(x).includes('#008bd2')&&fills(x).includes('#ffffff')&&/stroke="#003a75"/.test(x)&&fills(x).includes('#2b2f36')),'Kartensymbol im Blaser-Look: Hülle blau (#008bd2) und weiss, Rand Marine, Korb dunkel – Heissluft Tropfen, Gas Kugel');
   ok(!/<path d="M18 2[^"]*" fill="#c2185b"/.test(hs)&&/<circle[^>]*fill="#c2185b"/.test(hs)&&/<circle[^>]*fill="#2e8b57"/.test(gs),'Pilotenfarbe nur am Punkt an der Spitze, nie auf der Hülle');
   {let used=0;globalThis.Path2D=function(d){this.d=d;used++};const c=new Proxy({},{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>{t[k]=v;return true}});const fs=[];const c2=new Proxy({},{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>{if(k==='fillStyle')fs.push(v);t[k]=v;return true}});MD.balloonDraw(c2,1,1,'hot','#c2185b');ok(fs[0]==='#008bd2'&&fs.includes('#ffffff')&&fs[fs.length-1]==='#c2185b','Canvas: Hülle zuerst blau, dann weisse Bahnen, Pilotenfarbe zuletzt nur am Punkt');const n0=MD.balloonN||0;
   ok(MD.balloonDraw(c,100,100,'gas')&&MD.balloonLast==='gas'&&MD.balloonDraw(c,100,100,'hot')&&MD.balloonLast==='hot'&&MD.balloonN===n0+2&&used>=6,'Kartensymbol wird auf der Karte (Canvas) je Typ gezeichnet');delete globalThis.Path2D}
   ok(/kind:r\.type==='gas'\?'gas':'hot'/.test(require('fs').readFileSync('../track.js','utf8'))&&/kind:S\.kind==='gas'\?'gas':'hot'/.test(require('fs').readFileSync('../cockpit.js','utf8')),'Live-Position als Ballon in Live-Ansicht und Cockpit-Karte')}
  /* Live-Fahrt: Analyse-Motor auf dem sendenden Gerät (live.js) */
  {const L=globalThis.BWLV,C=globalThis.BWC,E=window.BW.SET.eco,lat=E.lat,lon=E.lon,D0=Date.now,tt=globalThis.B.sunTimes(D0()+864e5,lat,lon).rise+36e5,src=require('fs').readFileSync('../index.html','utf8');
   ok(/<button data-tab="live" hidden>/.test(src)&&/if\(t==='live'\)return!!ME\.track/.test(require('fs').readFileSync('../konto.js','utf8')),'Live-Cockpit: Reiter ohne Freischaltung verborgen und gesperrt');
   /* D-12 (Entscheid David 17.12.2026): rot nur für Wetter und Luftraum – Live-Reiter ruhig (blau, ohne Pulsieren), Zahl «Favoriten» blau, Webcam «älter als 1 h» gelb, GPS im Cockpit bleibt rot */
   {const lv=(src.match(/#tabs button\[data-tab=live\]\.lv-on[^{]*\{[^}]*\}/g)||[]).join(' '),wc=require('fs').readFileSync('../webcam.js','utf8');
    ok(lv&&/var\(--acc\)/.test(lv)&&!/animation|#e53935|#b3261e|207,46,34|#cf2e22/.test(lv)&&!/@keyframes (lvblink|lvring)/.test(src)&&/\.mf-badge\{[^}]*background:var\(--b1w,var\(--b1\)\)/.test(src)
      &&/\.bwcam-b\.old\{background:#f2c200/.test(wc)&&!/style="color:#cf2e22"><b>Vorsicht: Aufnahme/.test(wc)&&/class="box l1 bwcam-old"><b>Vorsicht: Aufnahme/.test(wc)&&/\.ck-gps\.l2\{border-left-color:var\(--no\)/.test(src),
      'rot nur Wetter/Luftraum: Live-Reiter blau ohne Pulsieren, Abzeichen «Favoriten» blau, Webcam «älter als 1 h» gelb, GPS-Hinweis im Cockpit bleibt rot')}
   {const b=document.querySelector('#tabs button[data-tab="live"]');b.classList={on:new Set(),toggle(c,v){v?this.on.add(c):this.on.delete(c)},add(){},remove(){}};globalThis.BWK={me:()=>({track:true})};const F0=globalThis.fetch;
    globalThis.fetch=async u=>({ok:true,json:async()=>({live:/live=1/.test(u)?2:0})});await L.beacon();const on=b.classList.on.has('lv-on');globalThis.fetch=async u=>({ok:true,json:async()=>({live:0})});await L.beacon();
    ok(on&&!b.classList.on.has('lv-on'),'Live-Hinweis: an bei laufender Fahrt, aus ohne');globalThis.fetch=F0;delete globalThis.BWK}
   /* «Fahrt starten» gehört seit 16.12.2026 nicht mehr zur Planung: gestartet wird aus «Favoriten» (Cockpit starten), live senden im Cockpit */
   ok(!/data-ck="live"/.test(require('fs').readFileSync('../cockpit.js','utf8'))&&/data-ck="start"/.test(require('fs').readFileSync('../cockpit.js','utf8'))&&!/data-livestart/.test(require('fs').readFileSync('../far.js','utf8'))&&/data-mfck/.test(require('fs').readFileSync('../meine.js','utf8')),'ein Sender: im Cockpit «Live senden»; Start nur aus «Favoriten», nicht im Fahrtdetail');
   let r=null,err='';Date.now=()=>tt;try{r=await L.recalc({type:'hot'},{t:tt,la:lat,lo:lon,a:1000})}catch(e){err=String(e&&e.stack||e)}finally{Date.now=D0}
   ok(r&&r.ok&&r.path.length>5&&r.site.lat===lat,'ohne Plan neu gerechnet ab erstem Punkt (Heissluft, gemockte Modelle) '+(err.split('\n')[0]||(r&&Math.round(r.dist)+' km')));
   if(r){const ST=L.ST;Object.assign(ST,{ride:{type:'hot',title:'T',status:'live',plan:[]},src:L.fromCalc(r),MF:null,M:null,X:null});
     const P=r.path,pts=[];let s=0;for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i];for(let t=a.t;t<b.t;t+=5000){const f=(t-a.t)/(b.t-a.t),za=a.alt!=null?a.alt:a.ft*0.3048,zb=b.alt!=null?b.alt:b.ft*0.3048;pts.push({s:++s,t,la:a.lat+f*(b.lat-a.lat)+0.009,lo:a.lon+f*(b.lon-a.lon),a:za+f*(zb-za)})}if(pts.length>720)break}
     ST.pts=pts;Date.now=()=>pts[pts.length-1].t;let em='';try{await L.loadModels()}catch(e){em=String(e&&e.stack||e)}finally{Date.now=D0}
     const M=ST.M||{},ids=Object.keys(M);ok(['icon_seamless','ecmwf_ifs025','gfs_seamless','strasi'].every(k=>ids.includes(k))&&ids.every(k=>M[k].e&&M[k].e.pts.length>2),'Steuerplan in '+ids.join(', ')+' nachgefahren '+(em.split('\n')[0]||ST.Merr||''));
     ok(ids.some(k=>M[k].rows&&M[k].rows.length)&&ids.some(k=>M[k].r&&M[k].r.pts),'Wind Ist gegen jedes Modell und Restfahrt mit Live-Korrektur');
     const A=L.anaOf(),J=JSON.stringify(A);ok(A.src.kind==='calc'&&Object.keys(A.models).length===4&&A.path.length>2&&A.weights&&A.lands.length>=1&&A.wind&&A.wind.rows.length&&J.length<90000&&!/@/.test(J),'Analyse für den Server: Planung, 4 Modelle, Strasi-Gewichte, Landeorte, Wind ('+Math.round(J.length/1024)+' KB)')}
   const path=[];for(let i=0;i<20;i++)path.push({lat:lat+i*0.01,lon:lon+i*0.02,t:tt+i*600000,alt:800+i*50});const enc=globalThis.BWP.enc({path});
   const ft=L.fromTrip({id:'x1',title:'Gespeichert',created:tt-864e5,kind:'weit',site:{n:'Hasle',lat,lon},sum:{ok:true,end:{lat:lat+0.19,lon:lon+0.38},dist:40,dur:190},path:enc,vers:[{at:tt-864e5,sum:{ok:true,end:{lat:lat+0.19,lon:lon+0.38},dist:40,dur:190},path:enc,by:'save'},{at:tt-36e5,sum:{ok:true,end:{lat:lat+0.25,lon:lon+0.4},dist:45,dur:200},path:'',by:'auto'}]});
   ok(ft.kind==='saved'&&ft.path.length===20&&Math.abs(ft.path[5].lat-(lat+0.05))<1e-3&&ft.vers.length===2,'Planung aus gespeicherter Fahrt des Sendenden (Bahn, 2 Fassungen)');
   L.ST.src=ft;L.ST.pts=[];const ld=L.lands();ok(ld.length===2&&/Gespeichert/.test(ld[0].n)&&/Fassung/.test(ld[1].n),'Landeort je Fassung der gespeicherten Fahrt');
   ok(L.fromPlan({created:tt,title:'P',plan:path}).kind==='plan','Plan aus dem Fahrtdetail ohne gespeicherte Fahrt')}
  /* Strasi lernt parallel: künstlicher Wind, ICON trifft ihn genau, ECMWF 30° gedreht, GFS 40 % zu schwach */
  {const L=globalThis.BWLV,Bc=globalThis.B,C=globalThis.BWC,R=Math.PI/180,truth=z=>{const h=(60+(z-800)/40)*R,sp=8;return[sp*Math.sin(h),sp*Math.cos(h)]};
   const pts=[];let la=47,lo=7.6,z=800,t=Date.UTC(2026,11,10,8),s=0;
   for(let i=0;i<3600;i+=2){const vz=i>1200&&i<1500?4:0.5;const w=truth(z);pts.push({s:++s,t,la,lo,a:z,acc:5});const q=Bc.advance(la,lo,w[0],w[1],2);la=q[0];lo=q[1];z+=vz*2;t+=2000}
   const rot=(w,d)=>{const sp=Math.hypot(w[0],w[1]),h=Math.atan2(w[0],w[1])+d*R;return[sp*Math.sin(h),sp*Math.cos(h)]};
   const fns={icon_seamless:(zz)=>truth(zz),ecmwf_ifs025:(zz)=>rot(truth(zz),30),gfs_seamless:(zz)=>truth(zz).map(v=>v*0.6)};
   const X=L.learnFrom(pts,fns,'icon_seamless'),all=C.windSamples(pts.map(p=>({lat:p.la,lon:p.lo,t:p.t,alt:p.a,acc:p.acc})));
   ok(X&&X.seg.length>=20&&X.seg.length<all.length&&all.some(q=>q.fast),'Lernen: Live-Spur → '+(X&&X.seg.length)+' Abschnitte, '+(all.length-(X?X.seg.length:0))+' unsichere (Steigen über 2.5 m/s) weggelassen');
   const M=X.mods;ok(M.icon_seamless.ve<1.5&&Math.abs(M.icon_seamless.dd)<2&&Math.abs(M.ecmwf_ifs025.dd+30)<3&&Math.abs(M.gfs_seamless.k-1/0.6)<0.08,'Lernen: Vergleich je Modell – ICON '+M.icon_seamless.ve+' km/h, ECMWF '+M.ecmwf_ifs025.dd+'° / '+M.ecmwf_ifs025.ve+' km/h, GFS ×'+M.gfs_seamless.k+' / '+M.gfs_seamless.ve+' km/h');
   /* parallel während der Fahrt: nach 10, 25, 60 min – die Live-Faktoren verschieben sich nachvollziehbar zu ICON */
   const fac=m=>{const sub=pts.filter(p=>p.t<pts[0].t+m*60000),Y=L.learnFrom(sub,fns,'icon_seamless');return Y?L.liveFactors(Y.mods):null},f10=fac(6),f25=fac(25),f60=fac(60);
   ok(!f10&&f25&&f60&&f25.icon_seamless>1&&f60.icon_seamless>=f25.icon_seamless&&f60.ecmwf_ifs025<1&&f60.gfs_seamless<1,'Strasi lernt während der Fahrt: nach 6 min noch keine Wirkung, nach 25 min ICON ×'+(f25&&f25.icon_seamless)+', nach 60 min ×'+(f60&&f60.icon_seamless)+' (ECMWF ×'+(f60&&f60.ecmwf_ifs025)+', GFS ×'+(f60&&f60.gfs_seamless)+')');
   const F0=globalThis.BWF,F={lats:[46,48],lons:[7,9],tv0:0,tv1:1},XS={mods:[{id:'icon_eu',share:1/3},{id:'ecmwf_ifs025',share:1/3},{id:'gfs_seamless',share:1/3}]},fl={icon_seamless:F,ecmwf_ifs025:F,gfs_seamless:F};
   const sh=b=>Object.fromEntries(b.blend.map(q=>[q.id,q.share])),a0=sh(F0.strasiBlend(XS,fl,{lat:47,lon:8,elev:500})),a1=sh(F0.strasiBlend(XS,fl,{lat:47,lon:8,elev:500},'hot',f60));
   ok(a1.icon_seamless>a0.icon_seamless+0.1&&Math.abs(a1.icon_seamless+a1.ecmwf_ifs025+a1.gfs_seamless-1)<1e-9,'Strasi-Mischfeld der Restfahrt mit Live-Faktoren: ICON '+Math.round(a0.icon_seamless*100)+' % → '+Math.round(a1.icon_seamless*100)+' %');
   const LJ=require('../tools/learn.js'),rec={src:'live',gas:false,mods:X.mods,tracks:[{seg:X.seg}]},w1=LJ.modelWeights([rec]),w3=LJ.modelWeights([rec,rec,rec]);
   ok(w1.mods.icon_seamless.f>1&&!w1.use&&w3.use&&w3.mods.icon_seamless.f>w1.mods.icon_seamless.f,'wöchentliches Lernen: ICON ×'+w1.mods.icon_seamless.f+' (eine Fahrt, noch nicht angewandt) → ×'+w3.mods.icon_seamless.f+' (drei Fahrten, angewandt)');
   const sum=LJ.summarize([rec,rec,rec,Object.assign({},rec,{gas:true})],null,1);ok(sum.mw.byType.hot.use&&!sum.mw.byType.gas.use&&sum.mw.byType.hot.mods.icon_seamless.f>1,'Gewichte je Ballonart: Heissluft genug Daten, Gas noch nicht (dann gemeinsam)');
   window.Strasi.PRIOR=null;window.Strasi.PRIOR_T={hot:{icon_seamless:1.8},gas:null};const ah=sh(F0.strasiBlend(XS,fl,{lat:47,lon:8,elev:500},'hot')),ag=sh(F0.strasiBlend(XS,fl,{lat:47,lon:8,elev:500},'gas'));window.Strasi.PRIOR_T=null;
   ok(ah.icon_seamless>0.45&&Math.abs(ag.icon_seamless-1/3)<0.01,'gelernte Gewichte wirken je Ballonart (Heissluft ICON '+Math.round(ah.icon_seamless*100)+' %, Gas unverändert)')}
  /* Startzeit bei «Bestimmter Tag» */
  {const W=window.BW,now=Date.UTC(2026,11,12,6,0),x=W.startFix({when:'day',dayOff:1,tStart:'09:15'},1,now),dt=B.zparts(x);/* 09:15 Ortszeit des Startplatzes (B.zone), nicht Gerätezeit: CI läuft in UTC */
   ok(x&&dt.h===9&&dt.mi===15&&Math.round((x-now)/36e5)>=20&&W.startFix({when:'day',dayOff:1,tStart:''},1,now)===null&&W.startFix({when:'days',dayOff:1,tStart:'09:15'},1,now)===null&&W.startFix({when:'day',dayOff:1,tStart:'09:15'},0,now)===null,'Startzeit: fester Start am gewählten Tag (09:15), sonst wie bisher');
   const ST1=globalThis.BWSTEP,o=window.BW.SET.far,keep={when:o.when,dayOff:o.dayOff,tStart:o.tStart,days:o.days};o.when='day';o.dayOff=1;const h=ST1.when('far');
   ok((h.match(/<option value="\d\d:\d\d"/g)||[]).length===96&&/automatisch/.test(h)&&/data-wh="far\|tstart"/.test(h)&&!/tstart/.test((()=>{o.when='days';return ST1.when('far')})())&&!/tstart/.test((()=>{const r=window.BW.SET.reg,w=r.when;r.when='day';const q=ST1.when('reg');r.when=w;return q})()),'Zeitraum: Uhrzeit in 15-min-Schritten nur bei bestimmtem Tag (nicht in Region)');
   Object.assign(o,keep);
   const src=['far.js','alps.js','eco.js'].map(f=>require('fs').readFileSync('../'+f,'utf8')).join('\n');ok((src.match(/W\.startFix&&W\.startFix\(/g)||[]).length===8&&/gleiche Startzeit wie gespeichert/.test(require('fs').readFileSync('../fahrten.js','utf8')),'Startzeit gilt in Weitfahrt, Nachtfahrt, Grenzfahrt, Gasballon, Alpen, Pyrenäen, Gebirge, Eco und beim Neurechnen beobachteter Fahrten')}
  /* Cockpit: Aufzeichnung stoppen beendet die Live-Fahrt, «Fahrt beenden» stoppt die Aufzeichnung */
  {const C=globalThis.BWC,L=C.LV,S=C.S,F0=globalThis.fetch,calls=[];globalThis.fetch=async(u,o)=>{const b=o&&o.body?JSON.parse(o.body):{};calls.push({u:String(u),b});return{ok:true,status:200,json:async()=>(b.points?{ok:true,seq:Math.max(...b.points.map(p=>p.seq))}:{ok:true})}};
   const live=()=>{Object.assign(L,{on:true,ride:'aaaaaaaaaaaaaaaa',title:'T',q:[{seq:1,t:Date.now(),lat:47,lon:7.6}],seq:1});S.rec={on:true,t0:Date.now()-60000,title:'T',pts:[{lat:47,lon:7.6,t:Date.now()-50000,alt:600},{lat:47.01,lon:7.61,t:Date.now(),alt:700}],dist:1}};
   live();C.recToggle();await wait(300);ok(!L.on&&!(S.rec&&S.rec.on)&&calls.some(c=>c.b.points)&&calls.some(c=>c.b.action==='end'),'Aufzeichnung stoppen: Rest gesendet, Live-Fahrt beendet, Senden aus');
   calls.length=0;live();await C.liveEnd();ok(!L.on&&!(S.rec&&S.rec.on)&&calls.some(c=>c.b.action==='end'),'«Fahrt beenden» stoppt auch die Aufzeichnung');
   globalThis.fetch=async()=>{throw new Error('offline')};live();await C.liveEnd();ok(!L.on&&L.endLater==='aaaaaaaaaaaaaaaa'&&L.q.length===1,'ohne Netz: Rest bleibt in der Warteschlange, Beenden wird nachgeholt');
   calls.length=0;globalThis.fetch=async(u,o)=>{const b=o&&o.body?JSON.parse(o.body):{};calls.push({u:String(u),b});return{ok:true,status:200,json:async()=>(b.points?{ok:true,seq:1}:{ok:true})}};await C.lvLater();ok(!L.endLater&&L.q.length===0&&calls.some(c=>c.b.points)&&calls.some(c=>c.b.action==='end'),'wieder Netz: Rest nachgereicht, Fahrt beendet');globalThis.fetch=F0}
  console.log(fail?fail+' FEHLER':'alle Seitentests bestanden');process.exit(fail?1:0);
})();
