/* Feines Gelände im Osten (Entscheid David 13.12.): Weitfahrten ab Toblach und Filzmoos rechnen mit dem eingebauten Osten-Raster (Copernicus 0,0625°, Hülle)
   statt mit dem groben Europa-Raster eu2 (Gipfel 300–800 m zu tief). Ohne feines Gelände im Gebirge: «nicht beurteilbar». Aufruf: node test/t_ost.js */
const fs=require('fs'),vm=require('vm'),path=require('path'),R=path.join(__dirname,'..');globalThis.window=globalThis;
for(const f of['core.js','farcore.js'])vm.runInThisContext(fs.readFileSync(R+'/'+f,'utf8'),{filename:f});const B=globalThis.B,FAR=globalThis.FAR;FAR.setLand(JSON.parse(fs.readFileSync(R+'/land.json','utf8')));
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const j=require(R+'/dem_eu.json'),s=Buffer.from(j.b64,'base64').toString('binary'),z=new Int16Array(s.length);for(let i=0;i<s.length;i++)z[i]=s.charCodeAt(i)*(j.unit||20);
const eu2={id:'eu2',coarse:1,mx:1,lat0:j.lat0,lon0:j.lon0,dlat:j.dlat,dlon:j.dlon,ny:j.ny,nx:j.nx,z},D=JSON.parse(fs.readFileSync(R+'/dem.json','utf8')).grids;
const alps=fs.readFileSync(R+'/alps.js','utf8'),far=fs.readFileSync(R+'/far.js','utf8'),eco=fs.readFileSync(R+'/eco.js','utf8');
const east={id:'east',lat0:44.8,lon0:12.0,dlat:0.0625,dlon:0.0625,ny:49,nx:31,z:alps.match(/const DEM_E='([^']*)'/)[1].split(',').map(Number)};
ok(/grids\.findIndex\(q=>q\.coarse\)/.test(alps.slice(alps.indexOf('async function ensureDemEast'),alps.indexOf('/* Startorte'))),'Osten-Raster steht vor den groben Rastern (sonst gewinnt eu2)');
ok(/window\.BWA=\{[^}]*ensureDemEast/.test(alps)&&(far.match(/await demEast\(\)/g)||[]).length>=3&&/demEast\(\)/.test(eco),'Weit, Nacht, Regionen und Eco laden das Osten-Raster');
ok(/async function runMode\(\)\{await runMode0\(\);[^]*?fineAlong\(st\.res/.test(far)&&/const FINE_MAX=6;/.test(far)&&/runFine\(\)/.test(eco),'grobe Wege: feines Gelände nachladen (höchstens 6 Kacheln) und einmal neu rechnen (Weit/Nacht/Regionen, Eco)');
const nh=14,t0=Date.UTC(2026,11,13,8);
const field=(sp,dir)=>{const mk=()=>{const h={};const c=v=>Array(nh).fill(v);for(const a of B.AGL){h['wind_speed_'+a+'m']=c(sp);h['wind_direction_'+a+'m']=c(dir)}
  for(const [p,g] of [[950,550],[900,1000],[850,1500],[800,2000],[700,3000],[600,4200],[500,5600],[400,7200]]){h['wind_speed_'+p+'hPa']=c(sp);h['wind_direction_'+p+'hPa']=c(dir);h['geopotential_height_'+p+'hPa']=c(g)}
  return{elev:500,h,t:Array.from({length:nh},(_,i)=>t0+i*36e5)}};const F=B.buildField([[mk(),mk()],[mk(),mk()]],[44,50],[9,17],B.PL_ALP);F.tv0=F.t0;F.tv1=F.tEnd;return F};
const run=(grids,lat,lon,el,dir)=>{B.DEM.grids=grids;B.DEM.ver++;return FAR.longSim(field(25,dir),lat,lon,4200,t0,{air:true,maxH:4,maxAlt:5100,clr:300,tLand:t0+9*36e5,sunBuf:null,K:40,climb:3})};/* in der Luft auf 4200 m: es geht um das Gelände unterwegs, nicht um die Startphase */
const lab=r=>r.ok?'geprüft, zulässig '+Math.round(r.dist)+' km, max '+Math.round(r.maxAlt)+' m':r.nb?'nicht beurteilbar ('+r.nb.cls+')':'nein: '+String(r.why).slice(0,60);
for(const [nm,lat,lon,el,dir] of [['Toblach → Hohe Tauern (Wind aus S)',46.733,12.22,1220,180],['Filzmoos → Süden (Wind aus N)',47.43,13.52,1060,0]]){
  const a=run(D.concat([eu2]),lat,lon,el,dir),b=run(D.concat([east,eu2]),lat,lon,el,dir);
  ok(!a.ok&&a.nb&&a.nb.cls==='g','nur grobes eu2: '+nm+' «nicht beurteilbar» ('+lab(a)+')');
  ok(!(b.nb&&b.nb.cls==='g'),'mit Osten-Raster: '+nm+' mit feinem Gelände geprüft ('+lab(b)+')');
  if(b.ok){let low=0;for(const p of b.path){const T=B.terrMax(p.lat,p.lon);if(T!=null&&p.alt<T+300-1)low++}ok(low===0,nm+': alle Punkte über Hülle + 300 m')}}
/* ganzer Alpenbogen (dem_alpen/): Kacheln bei Bedarf laden, Raster vorne, Hülle aus zx (höchster 90-m-Wert), Gasballon liest es nicht */
(async()=>{const i0=far.indexOf('const ALP={'),i1=far.indexOf('const alpAround');const mk=new Function('fetch','idbGet','idbSet','atob','B',far.slice(i0,i1)+';return{alpTiles,ALP}');
 const enc=a=>Buffer.from(new Int16Array(a).buffer).toString('base64'),z=new Array(2500).fill(1000),zx=new Array(2500).fill(1000);zx[25*50+25]=3000;
 const files={'dem_alpen/index.json':{stand:'t',src:'Test',tiles:['N46E007']},'dem_alpen/N46E007.json':{lat0:46.01,lon0:7.01,dlat:0.02,dlon:0.02,ny:50,nx:50,z:enc(z),zx:enc(zx)}};let got=[];
 const X=mk(async u=>{got.push(u);return files[u]?{ok:true,json:async()=>files[u]}:{ok:false}},async()=>null,async()=>{},b=>Buffer.from(b,'base64').toString('binary'),B);
 B.DEM.grids=D.concat([eu2]);B.DEM.ver++;const n0=await X.alpTiles(45,47,6,9),n1=await X.alpTiles(45,47,6,9);
 const g=B.DEM.grids[0],T=B.terrMax(46.51,7.51),e=B.elev(46.51,7.51,false);B.DEM.noAlp=1;const eg=B.elev(46.51,7.51,false);B.DEM.noAlp=0;
 ok(n0===1&&n1===0&&got.length===2&&g.id==='alpen'&&g.alp,'Alpen-Kachel nur bei Bedarf und einmal geladen, Raster vorne ('+got.join(', ')+')');
 ok(T>=3000&&T<3001&&Math.abs(e-1000)<1&&Math.abs(eg-1000)>1,'Hülle aus dem höchsten 90-m-Wert ('+Math.round(T)+' m bei Gipfel 3000 m), Gelände = Mittelwert ('+Math.round(e)+' m), Gasballon ohne Alpen-Raster ('+Math.round(eg)+' m)');
 ok(B.terrMax(45.5,7.5)!=null&&B.DEM.grids[0].z[0]===-999,'ausserhalb geladener Kacheln: übrige Raster');
 ok(fs.existsSync(R+'/tools/alpen-gelaende.js')&&/copernicus-dem-' \+ RES \+ 'm\.s3\.amazonaws\.com/.test(fs.readFileSync(R+'/tools/alpen-gelaende.js','utf8'))&&/alpen-gelaende\.txt/.test(fs.readFileSync(R+'/.github/workflows/alpen-gelaende.yml','utf8'))&&!/OM_KEY/.test(fs.readFileSync(R+'/.github/workflows/alpen-gelaende.yml','utf8')),'Werkzeug und Lauf «Alpen-Gelände» (Copernicus GLO-30, ohne Schlüssel)');
 /* echte Kacheln dem_alpen/: Gipfel in der Hülle, Hohgant-Fall bleibt ausgeschlossen */
 if(fs.existsSync(R+'/dem_alpen/index.json')){const I=JSON.parse(fs.readFileSync(R+'/dem_alpen/index.json','utf8'));const Y=mk(async u=>{const f=R+'/'+u;return fs.existsSync(f)?{ok:true,json:async()=>JSON.parse(fs.readFileSync(f,'utf8'))}:{ok:false}},async()=>null,async()=>{},b=>Buffer.from(b,'base64').toString('binary'),B);
  B.DEM.grids=D.concat([eu2]);B.DEM.ver++;await Y.alpTiles(43,49,4,17);const P=[['Hohgant',46.788,7.906,2197],['Grossglockner',47.074,12.694,3798],['Dachstein',47.475,13.606,2995],['Mont Blanc',45.833,6.865,4806]];
  ok(I.tiles.length>=70&&P.every(p=>B.terrMax(p[1],p[2])>=p[3]-15),'dem_alpen ('+I.tiles.length+' Kacheln): Hülle mindestens Gipfelhöhe ('+P.map(p=>p[0]+' '+Math.round(B.terrMax(p[1],p[2]))+'/'+p[3]).join(', ')+')');
  const nh2=12,mkF=(sp,dir)=>{const m2=()=>{const h={};const c=v=>Array(nh2).fill(v);for(const a of B.AGL){h['wind_speed_'+a+'m']=c(sp);h['wind_direction_'+a+'m']=c(dir)}for(const [p,g] of [[950,550],[900,1000],[850,1500],[800,2000],[700,3000],[600,4200],[500,5600],[400,7200]]){h['wind_speed_'+p+'hPa']=c(sp);h['wind_direction_'+p+'hPa']=c(dir);h['geopotential_height_'+p+'hPa']=c(g)}return{elev:500,h,t:Array.from({length:nh2},(_,i)=>t0+i*36e5)}};return B.buildField([[m2(),m2()],[m2(),m2()]],[45,48],[6,10],B.PL_ALP)};
  let worst=null;for(const [sp,dir] of [[10,320],[15,320],[20,320],[20,330],[30,320]]){const r=B.simulate({F:mkF(sp,dir),lat:46.827,lon:7.862,elev:930,t0,maxH:1,ceil:6000,clr:300,margin:1,desc:2,sunSet:t0+9*36e5,sunBuf:30,K:120,climb:3,plain:{inside:()=>true,isFlat:()=>false,d:(a,b)=>B.dist(a,b,46.0,8.9)},idx:new Map(),wk:15});
   if(r.nb)continue;const Q=r.path.filter(p=>!p.desc);for(let i=1;i<Q.length;i++){const a=Q[i-1],b=Q[i];for(let k=0;k<=60;k++){const f=k/60,la=a.lat+(b.lat-a.lat)*f,lo=a.lon+(b.lon-a.lon)*f,al=a.alt+(b.alt-a.alt)*f;if(B.dist(la,lo,46.788,7.906)<1.5){const x=al-2197;if(!worst||x<worst.x)worst={x,sp}}}}}
  ok(!worst||worst.x>=100,'Hohgant mit dem_alpen: in 1,5 km um den Gipfel mindestens 100 m darüber ('+(worst?Math.round(worst.x)+' m bei '+worst.sp+' km/h':'kein zulässiger Weg in der Nähe')+')')}
 console.log(bad?bad+' von '+n+' Osten-Tests fehlgeschlagen':'alle '+n+' Osten-Tests bestanden');process.exit(bad?1:0)})().catch(e=>{console.log('FAIL',e&&e.stack||e);process.exit(1)});
