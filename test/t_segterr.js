/* R-05: Gelände auch ZWISCHEN den Rechenpunkten prüfen (Alpen, Abstieg, Weitfahrt, Eco). Synthetisch (kein Netz): schmaler Grat
   zwischen zwei Rechenpunkten, starker Westwind. Gasballon bleibt unverändert (t_gasgleich.js). Aufruf: node test/t_segterr.js */
const fs=require('fs'),vm=require('vm'),path=require('path'),R=process.env.BMR||path.join(__dirname,'..');globalThis.window=globalThis;
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
for(const f of['core.js','farcore.js'])vm.runInThisContext(fs.readFileSync(R+'/'+f,'utf8'),{filename:f});const B=globalThis.B,FAR=globalThis.FAR;
FAR.setLand(JSON.parse(fs.readFileSync(R+'/land.json','utf8')));
globalThis.document={readyState:'loading',addEventListener(){},querySelector(){return null}};globalThis.BW={SET:{},esc:x=>x};vm.runInThisContext(fs.readFileSync(R+'/eco.js','utf8'),{filename:'eco.js'});const E=globalThis.BWE;
const nh=12,t0=Date.UTC(2026,11,13,6);
const field=sp=>{const mkS=()=>{const h={};const c=v=>Array(nh).fill(v);
  for(const a of B.AGL){h['wind_speed_'+a+'m']=c(sp);h['wind_direction_'+a+'m']=c(270)}
  for(const [p,g] of [[950,550],[900,1000],[850,1500],[800,2000],[700,3000],[600,4200],[500,5600],[400,7200]]){h['wind_speed_'+p+'hPa']=c(sp);h['wind_direction_'+p+'hPa']=c(270);h['geopotential_height_'+p+'hPa']=c(g);h['temperature_'+p+'hPa']=c(15-6.5*g/1000)}
  return{elev:500,h,t:Array.from({length:nh},(_,i)=>t0+i*36e5)}};const F=B.buildField([[mkS(),mkS()],[mkS(),mkS()]],[46,47.5],[7,9],B.PL_ALP);F.tv0=F.t0;F.tv1=F.tEnd;return F};
const dem=(lo0,lo1,h)=>{const ny=200,nx=300,z=new Float32Array(ny*nx);for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const lo=6.5+x*0.01;z[y*nx+x]=lo>=lo0&&lo<=lo1?h:500}B.DEM.grids=[{lat0:46,lon0:6.5,dlat:0.01,dlon:0.01,ny,nx,z}]};
/* tiefster Abstand über dem Gelände entlang der Bahn (alle ~100 m), ab tFrom */
const lowest=(pts,tFrom)=>{let m=1e9,at=null;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];if(b.t<=tFrom)continue;const k=Math.ceil(B.dist(a.lat,a.lon,b.lat,b.lon)/0.1);
  for(let s=0;s<=k;s++){const f=s/k,la=a.lat+(b.lat-a.lat)*f,lo=a.lon+(b.lon-a.lon)*f,al=a.alt+(b.alt-a.alt)*f,g=B.elev(la,lo,false);if(g!=null&&al-g<m){m=al-g;at=lo.toFixed(3)}}}return{m,at}};
/* 1 Alpen: Grat 2500 m bei lon 8.165–8.195 zwischen zwei Rechenpunkten */
{dem(8.165,8.195,2500);const plain={inside:()=>true,isFlat:(a,b)=>b>8.3,d:(a,b)=>b>8.3?-5:(8.3-b)*76};
 const r=B.simulate({F:field(40),lat:46.8,lon:7.70,elev:500,t0,maxH:3,ceil:4000,clr:300,margin:1,desc:2,sunSet:t0+9*36e5,sunBuf:30,K:60,plain,idx:new Map(),wk:15}),L=lowest(r.path.filter(p=>!p.desc),t0+30*60000);
 ok(!r.ok||L.m>=300,'Alpen: Grat 2500 m zwischen zwei Rechenpunkten wird erkannt (ok='+r.ok+', tiefster Abstand '+Math.round(L.m)+' m bei lon '+L.at+')');
 ok(r.ok||/^Weg endet nach \d+ min vor dem Gelände: .*Höchsthöhe 4000 m/.test(r.why),'G-R-07: Meldung nennt den Grund (Gelände vor dem Strahl, Höchsthöhe) statt «flaches Gelände nicht erreicht»: '+r.why)}
/* 2 Abstieg: Grat 1300 m zwischen zwei 5-min-Punkten des Sinkflugs */
{dem(8.215,8.235,1300);const plain={inside:()=>true,isFlat:(a,b)=>b>8.0,d:()=>-5};
 const L=B.descend({F:field(40),idx:new Map(),margin:1,desc:2,plain},{lat:46.8,lon:8.20,alt:1400,t:t0+3600e3});
 ok(!L.ok&&/Gelände/.test(L.why),'Abstieg: Sinkflug durch einen Grat zwischen zwei Rechenpunkten ist keine zulässige Landung ('+(L.ok?'ok':L.why)+')')}
/* 3 Weitfahrt: Grat 2500 m, Westwind 90 km/h (15 km je Schritt) */
{dem(8.165,8.195,2500);const r=FAR.longSim(field(90),46.8,7.70,500,t0,{maxH:3,maxAlt:2700,clr:300,tLand:t0+8*36e5,sunBuf:null});
 const L=r.ok?lowest(r.path.slice(1),t0):{m:1e9};ok(!r.ok||L.m>=300,'Weitfahrt: Grat zwischen zwei Rechenpunkten wird erkannt (ok='+r.ok+', tiefster Abstand '+Math.round(L.m)+' m bei lon '+L.at+')')}
{const r=FAR.longSim(field(90),46.8,7.70,500,t0,{maxH:3,maxAlt:4200,clr:300,tLand:t0+8*36e5,sunBuf:null}),L=r.ok?lowest(r.path.slice(1),t0):{m:-1};
 ok(r.ok&&L.m>=300&&r.end.lon>8.2,'Weitfahrt: mit genug Höhe fährt sie weiter über den Grat ('+(r.ok?Math.round(r.dist)+' km, tiefster Abstand '+Math.round(L.m)+' m':r.why)+')')}
/* 4 Eco: Grat 1800 m, Westwind 60 km/h */
{dem(8.165,8.195,1800);const r=E.ecoSim(field(60),{lat:46.8,lon:7.70,elev:500,t0,tLand:t0+8*36e5,maxAlt:2100,clr:150,kmh:15,sunBuf:null,fuelL:640,resL:64,m0:750,V:3680,K:40,lam:0.4,launchKg:6});
 const L=r.ok?lowest(r.path.slice(1),t0):{m:1e9};ok(!r.ok||L.m>=150,'Eco: Grat zwischen zwei Rechenpunkten wird erkannt (ok='+r.ok+', tiefster Abstand '+Math.round(L.m)+' m bei lon '+L.at+')')}
/* G-R-03: strenge Schranke – 4000 zufällige Abschnitte im echten Modellgelände (dem.json), dicht alle 50 m gegen terrMax + clr nachgerechnet */
{B.DEM.grids=JSON.parse(fs.readFileSync(R+'/dem.json','utf8')).grids;B.DEM.ver++;let sd=7;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;let miss=0,missOld=0,tot=0;
 const terr=(a,b)=>B.terrMax(a,b);
 for(let i=0;i<4000;i++){const la=45.3+rnd()*2,lo=6.9+rnd()*2.8,L=1+rnd()*15,b=rnd()*6.283,la1=la+L/111*Math.cos(b),lo1=lo+L/111/Math.cos(la*Math.PI/180)*Math.sin(b),n0={lat:la,lon:lo,alt:1500+rnd()*3000},a=1500+rnd()*3000;
  const k=Math.ceil(L/0.05);let truth=true;for(let j=0;j<=k;j++){const f=j/k,T=terr(la+(la1-la)*f,lo+(lo1-lo)*f);if(T!=null&&Math.min(a,n0.alt+(a-n0.alt)*f)<T+300){truth=false;break}}
  const nw=FAR.segTerrOk?FAR.segTerrOk(n0,a,la1,lo1,300,terr):true,old=!B.segSamples(la,lo,la1,lo1,1).concat([[la1,lo1,1]]).some(s=>Math.min(a,n0.alt+(a-n0.alt)*s[2])<terr(s[0],s[1])+300);
  tot++;if(nw&&!truth)miss++;if(old&&!truth)missOld++}
 ok(typeof FAR.segTerrOk==='function'&&miss===0,'G-R-03 Weit/Nacht/Regionen: kein Abschnitt als frei gewertet, der die Hülle + Abstand schneidet ('+miss+' von '+tot+'; frühere Stichprobe je Rasterweite: '+missOld+')')}
console.log(bad?bad+' von '+n+' Zwischenpunkt-Tests fehlgeschlagen':'alle '+n+' Zwischenpunkt-Tests bestanden');process.exit(bad?1:0);
