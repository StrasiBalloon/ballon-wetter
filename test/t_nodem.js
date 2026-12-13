/* E4: Ohne Geländedaten wird nie gerechnet. Startphase, Alpenrechnung (simulate), Weitfahrt (longSim) und Eco melden «Geländedaten fehlen»
   statt mit einer Annahme (früher 600 m bzw. 1300 m) oder stillschweigend ohne Prüfung weiterzurechnen. Nachgestellte Felder. Aufruf: node test/t_nodem.js */
const fs=require('fs'),vm=require('vm'),path=require('path'),R=path.join(__dirname,'..');globalThis.window=globalThis;
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
for(const f of['core.js','farcore.js'])vm.runInThisContext(fs.readFileSync(R+'/'+f,'utf8'),{filename:f});const B=globalThis.B,FAR=globalThis.FAR;
FAR.setLand(JSON.parse(fs.readFileSync(R+'/land.json','utf8')));
globalThis.document={readyState:'loading',addEventListener(){},querySelector(){return null}};globalThis.BW={SET:{},esc:x=>x};vm.runInThisContext(fs.readFileSync(R+'/eco.js','utf8'),{filename:'eco.js'});
const DEM=JSON.parse(fs.readFileSync(R+'/dem.json','utf8')).grids,nh=12,t0=Date.UTC(2026,11,13,15);
const field=(sp,dir,la,lo)=>{const mkS=()=>{const h={};const c=v=>Array(nh).fill(v);for(const a of B.AGL){h['wind_speed_'+a+'m']=c(sp);h['wind_direction_'+a+'m']=c(dir)}
  for(const [p,g] of [[950,550],[900,1000],[850,1500],[800,2000],[700,3000],[600,4200],[500,5600],[400,7200]]){h['wind_speed_'+p+'hPa']=c(sp);h['wind_direction_'+p+'hPa']=c(dir);h['geopotential_height_'+p+'hPa']=c(g);h['temperature_'+p+'hPa']=c(15-6.5*g/1000)}
  return{elev:1600,h,t:Array.from({length:nh},(_,i)=>t0+i*36e5)}};const F=B.buildField([[mkS(),mkS()],[mkS(),mkS()]],la,lo,B.PL_ALP);F.tv0=F.t0;F.tv1=F.tEnd;return F};
/* Denver (39.74 N, 104.99 W): ausserhalb aller eingebauten Raster */
const lat=39.74,lon=-104.99,F=field(20,270,[38,42],[-108,-101]);
const simO=()=>({F,lat,lon,elev:1600,t0,maxH:1,ceil:6000,clr:300,margin:1,desc:2,sunSet:t0+9*36e5,sunBuf:30,K:60,climb:3,plain:{inside:()=>true,isFlat:()=>false,d:(a,b)=>-B.dist(lat,lon,a,b)},idx:new Map(),wk:15});
B.DEM.grids=DEM;B.DEM.ver++;
ok(B.elev(lat,lon,false)==null,'Denver liegt ausserhalb der eingebauten Raster');
{const S=B.startCfg({lat,lon,elev:1600,clr:300,t0},1610,3),nd={lat,lon,alt:1610,t:t0};const r=B.startPhase(S,nd,2500,lat,lon+0.05,600,'max');
 ok(r===false&&S.nodem>0&&!S.fail,'Startphase ohne Gelände: nicht fahrbar, als «Gelände fehlt» gemerkt (kein Steigflug-Fehler erfunden)')}
{const r=B.simulate(simO());ok(!r.ok&&/Geländedaten fehlen/.test(r.why),'Alpenrechnung ohne Gelände: «'+r.why+'»')}
{const r=FAR.longSim(F,lat,lon,1600,t0,{maxH:3,tLand:t0+5*36e5,maxAlt:3000,clr:150,climb:3,K:30});ok(!r.ok&&/Geländedaten fehlen/.test(r.why),'Weitfahrt ohne Gelände: «'+r.why+'»')}
/* Mit einem Raster rund um den Platz (wie vom Server geladen) wird wieder gerechnet */
{const g={id:'loc',lat0:39.2,lon0:-105.7,dlat:0.02,dlon:0.026,ny:55,nx:55};g.z=new Array(g.ny*g.nx).fill(1600);B.DEM.grids=DEM.concat([g]);B.DEM.ver++;
 const r=B.simulate(Object.assign(simO(),{maxH:0.5}));const P=r.path.filter(p=>!p.desc);ok(P.length>=2&&P.every(p=>B.elev(p.lat,p.lon,false)!=null),'mit Raster am Platz: Weg gerechnet, jeder Punkt mit Gelände ('+P.length+' Punkte)');
 /* Wind trägt aus dem Raster hinaus: kein Punkt ohne Gelände */
 const F2=field(80,270,[38,42],[-108,-101]),r2=B.simulate(Object.assign(simO(),{F:F2,maxH:2}));const P2=r2.path.filter(p=>!p.desc);
 ok(P2.every(p=>B.elev(p.lat,p.lon,false)!=null),'Weg endet am Rasterrand statt ohne Gelände weiterzulaufen ('+P2.length+' Punkte'+(r2.ok?'':', «'+r2.why.slice(0,60)+'…»')+')')}
/* G2-02: nur grobes Punktraster (0,25°, ohne Zuschlag) – im Gebirge «Gelände nur grob bekannt – nicht beurteilbar» statt geprüft, im Flachland wie bisher */
{const mkG=hi=>{const ny=41,nx=41,z=new Array(ny*nx);for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)z[y*nx+x]=hi&&x>=18&&x<=30?(x%2?3200:1200):400;return{id:'w47_10',coarse:1,lat0:42,lon0:5,dlat:0.25,dlon:0.25,ny,nx,z}};
 const run=hi=>{B.DEM.grids=[mkG(hi)];B.DEM.ver++;return FAR.longSim(field(30,270,[44,50],[5,15]),47,9.0,400,t0,{maxH:4,maxAlt:4500,clr:300,tLand:t0+9*36e5,sunBuf:null,K:40,climb:3})};
 const a=run(false),b=run(true);
 ok(a.ok,'grobes Raster im Flachland: Fahrt wie bisher ('+(a.ok?Math.round(a.dist)+' km':a.why)+')');
 ok(!b.ok&&b.nb&&b.nb.cls==='g'&&/nur grob/.test(b.why),'grobes Raster im Gebirge: nicht beurteilbar («'+(b.why||'').slice(0,90)+'»)')}
/* G2-08: ensureDemAround (far.js) – fehlende Höhen im Abruf bleiben fehlend (−999), nicht 0 m (Meer) */
{const src=fs.readFileSync(R+'/far.js','utf8'),i0=src.indexOf('async function ensureDemAround('),i1=src.indexOf('return null}}',i0)+13;
 const mk=new Function('ensureDemLocal','B','W','idbGet','idbSet','FAR',src.slice(i0,i1)+';return ensureDemAround');let saved=null;
 const Bs={elev:()=>null,DEM:{grids:[],ver:0},qs:B.qs},f=mk(async()=>{},Bs,{om:async u=>{const k=new URL(u).searchParams.get('latitude').split(',').length;return{elevation:Array.from({length:k},(_,i)=>i%7===3?null:400+i)}}},async()=>null,async(k,v)=>{saved=v},{LAND:null});
 f(47,8).then(()=>{const g=Bs.DEM.grids[0],z=g?Array.from(g.z):[];ok(g&&!z.includes(0)&&z.filter(v=>v===-999).length>0&&saved==null,'Gelände rund um den Start: Lücken bleiben «fehlt» (−999), nicht 0 m; unvollständig nicht gespeichert ('+z.filter(v=>v===-999).length+' Lücken)');
  console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Gelände-fehlt-Tests bestanden');process.exit(bad?1:0)});return}
console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Gelände-fehlt-Tests bestanden');process.exit(bad?1:0);
