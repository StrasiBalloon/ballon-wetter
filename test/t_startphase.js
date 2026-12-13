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
 ok(/^(Gelände in Windrichtung steigt schneller als der Ballon: Modellgelände \d+ m nach [\d.]+ km, Bahn dort höchstens \d+ m|Startphase mit den vorhandenen Geländedaten nicht beurteilbar \(Gelände nur grob bekannt\): .*\d+ m nach [\d.]+ km.*) – nötig [\d.]+ m\/s Steigen, eingestellt höchstens 3\.0 m\/s/.test(msg),'kein Start möglich: konkrete Meldung mit Klasse («'+msg+'»)')}
/* G2-01/03: Hohgant mit erreichbarem Ziel – Fahrt nur «nicht beurteilbar» (Klasse b: Bahn unter der Hülle), nie ok, Zahlen vorhanden */
{const lat=46.827,lon=7.862,tg=[lat+0.25*Math.cos(140*Math.PI/180),lon+0.25*Math.sin(140*Math.PI/180)/Math.cos(lat*Math.PI/180)];
 const r=B.simulate({F:field(15,320),lat,lon,elev:930,t0,maxH:2,ceil:6000,clr:300,margin:1,desc:2,sunSet:t0+9*36e5,sunBuf:30,K:120,climb:3,plain:{inside:()=>true,isFlat:(a,b)=>B.dist(a,b,tg[0],tg[1])<8,d:(a,b)=>B.dist(a,b,tg[0],tg[1])},idx:new Map(),wk:15});
 ok(!r.ok&&r.nb&&r.nb.cls==='b'&&r.nb.al<r.nb.T&&r.nb.al>=r.nb.M&&/Gelände-Hülle\) bis \d+ m/.test(r.why)&&!/steigt schneller/.test(r.why),'Hohgant 15 km/h aus 320°: nicht beurteilbar, Klasse b, nicht zulässig ('+(r.nb?'Hülle '+Math.round(r.nb.T)+' m, Bahn '+Math.round(r.nb.al)+' m, Modell '+Math.round(r.nb.M)+' m':r.why)+')')}
/* G2-01/03: Weitfahrt Hasle 30 km/h aus 90° – nicht still verworfen, sondern «nicht beurteilbar» (Klasse c), Meldung ohne erfundenen Geländeanstieg */
{const r=FAR.longSim(field(30,90),47.02,7.65,602,t0,{maxH:3,maxAlt:4000,clr:300,tLand:t0+8*36e5,sunBuf:null,K:40,climb:3});
 ok(!r.ok&&r.nb&&(r.nb.cls==='b'||r.nb.cls==='c')&&r.path&&r.path.length>2&&!/steigt schneller/.test(r.why)&&r.nb.climb===3,'Hasle 30 km/h aus 90°: nicht beurteilbar ('+(r.nb?r.nb.cls+', Hülle '+Math.round(r.nb.T)+' m, Bahn '+Math.round(r.nb.al)+' m, nötig '+r.nb.rate.toFixed(1)+' m/s':r.why)+')')}
/* G2-01: Block in der Rangliste – zugeklappt, Zahl, Werte, ohne Grün und nicht antippbar */
{const src=fs.readFileSync(R+'/far.js','utf8'),fn=src.slice(src.indexOf('function nbBlock('),src.indexOf('\nfunction top10('));const nb=new Function('esc','fDH',fn+';return nbBlock')(x=>String(x),t=>'T'+t);
 const h=nb([{ok:true},{ok:false,t0:1,dist:90,site:{n:'Hasle'},nb:{cls:'c',T:999,M:850,al:1142,h:1299,d:1.5,rate:3.9,climb:3}}]);
 ok(/^<details/.test(h)&&/nicht beurteilbar \(1\)/.test(h)&&/999 m/.test(h)&&/1142 m/.test(h)&&/143 m \/ 300 m/.test(h)&&/3\.9 \/ 3\.0 m\/s/.test(h)&&!/data-wi|data-i=|l0|clk/.test(h)&&nb([{ok:true}])==='','Rangliste: Block «nicht beurteilbar (n)» zugeklappt, mit Zahlen, ohne Grün/Auswahl')}
B.DEM.grids=DEM;B.DEM.ver++;
/* 2 Talstart Hasle mit 10 km/h aus allen 8 Richtungen bleibt möglich (Startphase überstanden) */
{let k=0;for(const dir of [0,45,90,135,180,225,270,315]){const r=sim(47.0147,7.6503,570,10,dir,0.55,1);if(r.path.filter(p=>!p.desc).length>=4)k++}ok(k===8,'Hasle, 10 km/h: Start in allen 8 Richtungen möglich ('+k+'/8)')}
/* 3 Weitfahrt und Eco: erster 10-min-Schritt mit der Startregel (synthetischer Rücken 1500 m bei lon 7.74–7.80, Start 7.70 auf 500 m, Westwind 30 km/h) */
{const ny=200,nx=300,z=new Float32Array(ny*nx);for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const lo=6.5+x*0.01;z[y*nx+x]=lo>=7.74&&lo<=7.80?1500:500}B.DEM.grids=[{lat0:46,lon0:6.5,dlat:0.01,dlon:0.01,ny,nx,z}];B.DEM.ver++;
 const cross=(r,clr)=>{if(!r.ok)return null;const p=r.path;let t=null;for(let i=1;i<p.length&&t==null;i++){const a=p[i-1],b=p[i];for(let s=0;s<=50;s++){const f=s/50,lo=a.lon+(b.lon-a.lon)*f;if(lo>=7.72){t=(a.t+(b.t-a.t)*f-t0)/1000;break}}}return t};
 const r=FAR.longSim(field(30,270),46.8,7.70,500,t0,{maxH:3,maxAlt:2700,clr:300,tLand:t0+8*36e5,sunBuf:null,climb:3}),tc=cross(r);
 ok(!r.ok||(tc!=null&&500+3*tc>=1500+300),'Weitfahrt: Rücken 1500 m im ersten Schritt nur, wenn mit 3 m/s rechtzeitig 1800 m erreichbar ('+(r.ok?'erreicht nach '+Math.round(tc)+' s, möglich '+Math.round(500+3*tc)+' m':r.why)+')');
 const e=E.ecoSim(field(30,270),{lat:46.8,lon:7.70,elev:500,t0,tLand:t0+8*36e5,maxAlt:2100,clr:150,kmh:15,sunBuf:null,fuelL:640,resL:64,m0:750,V:3680,K:40,lam:0.4,launchKg:6,climb:3}),te=cross(e);
 ok(!e.ok||(te!=null&&500+3*te>=1500+150),'Eco: dasselbe mit Eco-Abstand 150 m ('+(e.ok?'erreicht nach '+Math.round(te)+' s':e.why)+')')}
/* G2-04: Wind in der Startphase – der Ballon fährt beim Steigen mit dem Wind der jeweils erreichten Höhe (Bodenwind bis 1000 m aus N, darüber aus W, je 30 km/h).
   Vergleich des ersten 10-min-Punkts mit einer feinen Referenz (60 Teilschritte, gleiches Steigprofil). Flaches Gelände 600 m. */
{const ny=200,nx=300,z=new Float32Array(ny*nx).fill(600);B.DEM.grids=[{lat0:46,lon0:6.5,dlat:0.01,dlon:0.01,ny,nx,z}];B.DEM.ver++;
 const mk=()=>{const h={};const c=v=>Array(nh).fill(v);for(const a of B.AGL){h['wind_speed_'+a+'m']=c(30);h['wind_direction_'+a+'m']=c(0)}
  for(const [p,g] of [[950,550],[900,1000],[850,1500],[800,2000],[700,3000],[600,4200],[500,5600],[400,7200]]){h['wind_speed_'+p+'hPa']=c(30);h['wind_direction_'+p+'hPa']=c(g<=1000?0:270);h['geopotential_height_'+p+'hPa']=c(g);h['temperature_'+p+'hPa']=c(15-6.5*g/1000)}
  return{elev:500,h,t:Array.from({length:nh},(_,i)=>t0+i*36e5)}};const FW=B.buildField([[mk(),mk()],[mk(),mk()]],[45,48],[6,10],B.PL_ALP);FW.tv0=FW.t0;FW.tv1=FW.tEnd;
 const ref=(la,lo,a0,a,climb)=>{const n=60,h=600/n;for(let j=0;j<n;j++){const zz=Math.min(a,a0+climb*h*(j+0.5)),w=B.windF(FW,la,lo,zz,t0+(j+0.5)*h*1000),p=B.advance(la,lo,w[0],w[1],h);la=p[0];lo=p[1]}return[la,lo]};
 let worst=0,info='';const T0=Date.now();
 for(const a of [900,1500,2100,2400]){const S=B.startCfg({lat:46.9,lon:7.6,elev:600,clr:300,t0},600,3),st=B.startStep(FW,S,{lat:46.9,lon:7.6,alt:600,t:t0},a,600,'max'),p=st&&!st.out?{lat:st.lat,lon:st.lon,alt:a}:null;if(!p){info+=' '+a+': verworfen';worst=1e9;continue}
  const q=ref(46.9,7.6,600,p.alt,3),d=B.dist(p.lat,p.lon,q[0],q[1]);if(d>worst)worst=d;info+=' '+p.alt+' m: '+d.toFixed(2)+' km'}
 ok(worst<0.25,'Startphase (B.startStep, von Weit-, Alpen- und Eco-Rechnung benutzt): Wind der erreichten Höhe, erster Punkt höchstens 250 m neben der feinen Referenz ('+info.trim()+', '+(Date.now()-T0)+' ms)')}
/* G2-06: Neurechnung in der Luft (o.air) – Gelände-Hülle + Abstand gilt ab dem ersten Schritt (echtes dem.json, Ballon 2300 m südöstlich des Hohgant, Höchsthöhe 1500 m) */
{B.DEM.grids=DEM;B.DEM.ver++;let worst=1e9,info='';
 for(const [la,lo] of [[46.765,7.955],[46.77,7.95],[46.775,7.94]]){const r=FAR.longSim(field(40,135),la,lo,2300,t0,{air:true,maxH:2,maxAlt:1500,clr:300,tLand:t0+8*36e5,sunBuf:null,K:40});
  if(!r.ok){info+=' kein Weg';continue}const a=r.path[0],b=r.path[1];for(let s=0;s<=80;s++){const f=s/80,x=a.lat+(b.lat-a.lat)*f,y=a.lon+(b.lon-a.lon)*f,h=Math.min(b.alt,a.alt+(b.alt-a.alt)*f),T=B.terrMax(x,y);if(h-T<worst)worst=h-T}info+=' '+b.alt+' m'}
 {const ny=200,nx=300,z=new Float32Array(ny*nx);for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const lo=6.5+x*0.01;z[y*nx+x]=lo>=7.74&&lo<=7.75?1500:500}B.DEM.grids=[{lat0:46,lon0:6.5,dlat:0.01,dlon:0.01,ny,nx,z}];B.DEM.ver++;
  const r=FAR.longSim(field(60,270),46.8,7.66,2400,t0,{air:true,maxH:2,maxAlt:1500,clr:300,tLand:t0+8*36e5,sunBuf:null,K:40});
  if(r.ok){const a=r.path[0],b=r.path[1];for(let s=0;s<=80;s++){const f=s/80,x=a.lat+(b.lat-a.lat)*f,y=a.lon+(b.lon-a.lon)*f,h=Math.min(b.alt,a.alt+(b.alt-a.alt)*f),T=B.terrMax(x,y);if(h-T<worst)worst=h-T}info+=' | Rücken: '+b.alt+' m'}else info+=' | Rücken: '+r.why}
 ok(worst>=300-1,'In der Luft: erster Schritt mit Gelände-Hülle + 300 m ('+info.trim()+(worst<1e9?', knappste Stelle '+Math.round(worst)+' m über der Hülle':'')+')')}
/* G2-06: «am Boden» für die Live-Neurechnung wie die Abheben-Erkennung des Trackings (lib/track.js airborne: 60 m über der tiefsten Höhe der ersten 2 min oder > 20 km/h) */
{const src=fs.readFileSync(R+'/live.js','utf8'),i0=src.indexOf('function liveAir(');const fn=i0<0?null:new Function(src.slice(i0,src.indexOf('\n',i0))+';return liveAir')();
 const P=[{t:0,la:46.9,lo:8.0,a:1600,g:0},{t:60000,la:46.9,lo:8.0,a:1605,g:2},{t:600000,la:46.95,lo:8.1,a:2400,g:25}];
 ok(fn&&fn({tStart:0},P,P[0])===false&&fn({tStart:0},P,P[2])===true&&fn({tStart:0,air:true},P,{t:900000,la:46.96,lo:8.1,a:1610,g:3})===true&&fn({tStart:0},P,{t:0,la:46.9,lo:8.0,a:null})===true,'Live-Neurechnung: am Boden am Hang (1600 m) mit Startphase, in der Luft oder unbekannt volle Prüfung')}
/* G2-07: Eco-Startphase gegen die Gelände-Hülle wie Alpen/Weit (nicht gegen die vier Eckpunkte des Modellgeländes); Hohgant-Fall nur «nicht beurteilbar» */
{B.DEM.grids=DEM;B.DEM.ver++;let info='',bad7=0;for(const sp of [15,20,30]){const e=E.ecoSim(field(sp,320),{lat:46.827,lon:7.862,elev:930,t0,tLand:t0+8*36e5,maxAlt:3000,clr:150,kmh:15,sunBuf:null,fuelL:640,resL:64,m0:750,V:3680,K:40,lam:0.4,launchKg:6,climb:3});
  let lo=1e9;if(e.ok){const a=e.path[0],b=e.path[1];for(let s=0;s<=60;s++){const f=s/60,x=a.lat+(b.lat-a.lat)*f,y=a.lon+(b.lon-a.lon)*f;if(B.dist(x,y,46.788,7.906)<1.5)lo=Math.min(lo,Math.min(b.alt,a.alt+3*600*f)-2197)}if(lo<0)bad7++}
  info+=' '+sp+': '+(e.ok?'ok'+(lo<1e9?' ('+Math.round(lo)+' m zum Gipfel)':''):e.nb?'nb '+e.nb.cls:'nein')}
 ok(!bad7,'Eco Schangnau–Hohgant: keine zulässige Fahrt unter dem Gipfel ('+info.trim()+')')}
console.log(bad?bad+' von '+n+' Startphasen-Tests (echtes Gelände) fehlgeschlagen':'alle '+n+' Startphasen-Tests (echtes Gelände) bestanden');process.exit(bad?1:0);
