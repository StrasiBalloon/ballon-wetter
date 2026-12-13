require('../core.js');require('../farcore.js');const B=globalThis.B,FAR=globalThis.FAR;let fail=0;const ok=(c,m)=>{console.log((c?'ok   ':'FEHL ')+m);if(!c)fail++};
FAR.setLand(JSON.parse(require('fs').readFileSync('../land.json','utf8')));
B.terrMax=()=>500;B.elev=()=>500;
/* E4: Startphase prüft gegen das echte Raster (ohne Gelände wird nicht gerechnet) – flaches Raster 500 m */
B.DEM.grids=[{id:'flat',lat0:44,lon0:4,dlat:0.05,dlon:0.05,ny:121,nx:161,z:new Array(121*161).fill(500)}];B.DEM.ver++;
const pl=[950,900,850,800,700,600],nh=24,t0=Date.UTC(2026,11,4,0);
const mk=(cloudAt)=>{const rows=[];const lats=[46,47,48],lons=[6,7.5,9];for(const la of lats){const row=[];for(const lo of lons){const h={};
  for(const a of B.AGL){h['wind_speed_'+a+'m']=Array(nh).fill(15);h['wind_direction_'+a+'m']=Array(nh).fill(270)}
  for(const p of pl){const z=44330*(1-Math.pow(p/1013.25,0.1903));h['wind_speed_'+p+'hPa']=Array(nh).fill(p===850||p===800?80:30);h['wind_direction_'+p+'hPa']=Array(nh).fill(270);h['geopotential_height_'+p+'hPa']=Array(nh).fill(z);h['cloud_cover_'+p+'hPa']=Array(nh).fill(cloudAt(p))}
  row.push({t:Array.from({length:nh},(_,i)=>t0+i*36e5),h,elev:500})}rows.push(row)}return B.buildField(rows,lats,lons,pl)};
const F=mk(p=>p===850||p===800?100:0);
ok(B.cloudF(F,47,7,1700,t0+5*36e5)>90&&B.cloudF(F,47,7,3500,t0+5*36e5)<10,'cloudF: Schicht 850–800 hPa bewölkt, darüber frei');
const o={cov:60,thru:300};
ok(B.cloudBlock(F,47,7,1000,3000,t0+5*36e5,o)===true,'Durchsteigen einer ~700 m dicken Wolke gesperrt');
ok(B.cloudBlock(F,47,7,1000,3000,t0+5*36e5,{cov:60,thru:1500})===false,'mit Durchsteigen bis 1500 m erlaubt');
ok(B.cloudBlock(F,47,7,600,900,t0+5*36e5,o)===false,'unter der Wolke frei');
const r=FAR.longSim(F,47,7.5,500,t0+8*36e5,{maxH:3,maxAlt:4000,clr:100,tLand:t0+12*36e5,sunBuf:null,K:40,cloud:o});
const bad=r.ok?r.path.filter(p=>B.cloudF(F,p.lat,p.lon,p.alt,p.t)>=60).length:-1;
ok(r.ok&&bad===0,'longSim meidet Wolkenschicht: '+(r.ok?Math.round(r.dist)+' km, max '+r.maxAlt+' m, in Wolken '+bad:'keine Fahrt '+r.why));
const r2=FAR.longSim(F,47,7.5,500,t0+8*36e5,{maxH:3,maxAlt:4000,clr:100,tLand:t0+12*36e5,sunBuf:null,K:40});
ok(r2.ok&&r2.path.some(p=>B.cloudF(F,p.lat,p.lon,p.alt,p.t)>=60),'ohne Wolkenregel fährt die Rechnung auch in Wolken (Kontrolle)');
process.exit(fail?1:0);
