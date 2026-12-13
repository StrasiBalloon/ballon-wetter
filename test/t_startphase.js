/* G-R-01/02/06: Startphase gegen die Gelände-Hülle (echtes Modellgelände dem.json) mit Steigen bis «Berg: nötiges Steigen» (mRateNo);
   Hohgant-Fall ab Schangnau, konkrete Meldung, Talstart Hasle möglich; Weitfahrt und Eco: erster Schritt mit derselben Regel. Aufruf: node test/t_startphase.js */
const fs=require('fs'),vm=require('vm'),path=require('path'),R=path.join(__dirname,'..');globalThis.window=globalThis;
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
for(const f of['core.js','farcore.js'])vm.runInThisContext(fs.readFileSync(R+'/'+f,'utf8'),{filename:f});const B=globalThis.B,FAR=globalThis.FAR;
FAR.setLand(JSON.parse(fs.readFileSync(R+'/land.json','utf8')));
globalThis.document={readyState:'loading',addEventListener(){},querySelector(){return null}};globalThis.BW={SET:{},esc:x=>x};vm.runInThisContext(fs.readFileSync(R+'/eco.js','utf8'),{filename:'eco.js'});const E=globalThis.BWE;
const DEM=JSON.parse(fs.readFileSync(R+'/dem.json','utf8')).grids,nh=12,t0=Date.UTC(2026,11,13,7);
const field=(sp,dir,la=[45,48],lo=[6,10])=>{const mkS=()=>{const h={};const c=v=>Array(nh).fill(v);for(const a of B.AGL){h['wind_speed_'+a+'m']=c(sp);h['wind_direction_'+a+'m']=c(dir)}
  for(const [p,g] of [[950,550],[900,1000],[850,1500],[800,2000],[700,3000],[600,4200],[500,5600],[400,7200]]){h['wind_speed_'+p+'hPa']=c(sp);h['wind_direction_'+p+'hPa']=c(dir);h['geopotential_height_'+p+'hPa']=c(g);h['temperature_'+p+'hPa']=c(15-6.5*g/1000)}
  return{elev:500,h,t:Array.from({length:nh},(_,i)=>t0+i*36e5)}};const F=B.buildField([[mkS(),mkS()],[mkS(),mkS()]],la,lo,B.PL_ALP);F.tv0=F.t0;F.tv1=F.tEnd;return F};
const sim=(lat,lon,el,sp,dir,maxH,away)=>B.simulate({F:field(sp,dir),lat,lon,elev:el,t0,maxH:maxH||1,ceil:6000,clr:300,margin:1,desc:2,sunSet:t0+9*36e5,sunBuf:30,K:120,climb:3,plain:{inside:()=>true,isFlat:()=>false,d:away?(a,b)=>-B.dist(lat,lon,a,b):(a,b)=>B.dist(a,b,46.0,8.9)},idx:new Map(),wk:15});
B.DEM.grids=DEM;B.DEM.ver++;
/* 1 Hohgant (2197 m) ab Schangnau: keine Bahn unter oder knapp neben dem Gipfel */
{const H=[46.788,7.906,2197];let worst=null,nOk=0,msg='';
 for(const [sp,dir] of [[10,320],[15,320],[20,320],[20,330],[30,320]]){const r=sim(46.827,7.862,930,sp,dir);const P=r.path.filter(p=>!p.desc);if(P.length<2){msg=r.why;continue}nOk++;
  for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i];for(let s=0;s<=60;s++){const f=s/60,la=a.lat+(b.lat-a.lat)*f,lo=a.lon+(b.lon-a.lon)*f,al=a.alt+(b.alt-a.alt)*f;if(B.dist(la,lo,H[0],H[1])<1.5){const x=al-H[2];if(!worst||x<worst.x)worst={x,sp,dir}}}}}
 ok(!worst||worst.x>=100,'Schangnau–Hohgant: in 1,5 km um den Gipfel mindestens 100 m darüber ('+(worst?Math.round(worst.x)+' m bei '+worst.sp+' km/h aus '+worst.dir+'°':'keine Bahn in der Nähe')+'; '+nOk+' von 5 Winden mit Weg)');
 ok(/^Gelände in Windrichtung steigt schneller als der Ballon: \d+ m nach [\d.]+ km – nötig [\d.]+ m\/s Steigen, eingestellt höchstens 3\.0 m\/s/.test(msg),'kein Start möglich: konkrete Meldung («'+msg+'»)')}
/* 2 Talstart Hasle mit 10 km/h aus allen 8 Richtungen bleibt möglich (Startphase überstanden) */
{let k=0;for(const dir of [0,45,90,135,180,225,270,315]){const r=sim(47.0147,7.6503,570,10,dir,0.55,1);if(r.path.filter(p=>!p.desc).length>=4)k++}ok(k===8,'Hasle, 10 km/h: Start in allen 8 Richtungen möglich ('+k+'/8)')}
/* 3 Weitfahrt und Eco: erster 10-min-Schritt mit der Startregel (synthetischer Rücken 1500 m bei lon 7.74–7.80, Start 7.70 auf 500 m, Westwind 30 km/h) */
{const ny=200,nx=300,z=new Float32Array(ny*nx);for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const lo=6.5+x*0.01;z[y*nx+x]=lo>=7.74&&lo<=7.80?1500:500}B.DEM.grids=[{lat0:46,lon0:6.5,dlat:0.01,dlon:0.01,ny,nx,z}];B.DEM.ver++;
 const cross=(r,clr)=>{if(!r.ok)return null;const p=r.path;let t=null;for(let i=1;i<p.length&&t==null;i++){const a=p[i-1],b=p[i];for(let s=0;s<=50;s++){const f=s/50,lo=a.lon+(b.lon-a.lon)*f;if(lo>=7.72){t=(a.t+(b.t-a.t)*f-t0)/1000;break}}}return t};
 const r=FAR.longSim(field(30,270),46.8,7.70,500,t0,{maxH:3,maxAlt:2700,clr:300,tLand:t0+8*36e5,sunBuf:null,climb:3}),tc=cross(r);
 ok(!r.ok||(tc!=null&&500+3*tc>=1500+300),'Weitfahrt: Rücken 1500 m im ersten Schritt nur, wenn mit 3 m/s rechtzeitig 1800 m erreichbar ('+(r.ok?'erreicht nach '+Math.round(tc)+' s, möglich '+Math.round(500+3*tc)+' m':r.why)+')');
 const e=E.ecoSim(field(30,270),{lat:46.8,lon:7.70,elev:500,t0,tLand:t0+8*36e5,maxAlt:2100,clr:150,kmh:15,sunBuf:null,fuelL:640,resL:64,m0:750,V:3680,K:40,lam:0.4,launchKg:6,climb:3}),te=cross(e);
 ok(!e.ok||(te!=null&&500+3*te>=1500+150),'Eco: dasselbe mit Eco-Abstand 150 m ('+(e.ok?'erreicht nach '+Math.round(te)+' s':e.why)+')')}
console.log(bad?bad+' von '+n+' Startphasen-Tests (echtes Gelände) fehlgeschlagen':'alle '+n+' Startphasen-Tests (echtes Gelände) bestanden');process.exit(bad?1:0);
