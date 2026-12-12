/* R-04: Alpenüberquerung prüft das Gelände ab dem Start (nicht erst nach 20 min); der Start am Boden über dem Startplatz ist kein Konflikt.
   Synthetisch (kein Netz): Westwind 40 km/h, Gelände-Raster 0.01°. Aufruf: node test/t_alpstart.js */
const path=require('path'),R=process.env.BMR||path.join(__dirname,'..');let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
require(R+'/core.js');const B=globalThis.B;
const nh=12,t0=Date.UTC(2026,11,13,6);const mkS=()=>{const h={};const c=v=>Array(nh).fill(v);
 for(const a of B.AGL){h['wind_speed_'+a+'m']=c(40);h['wind_direction_'+a+'m']=c(270)}
 for(const [p,g] of [[950,550],[900,1000],[850,1500],[800,2000],[700,3000],[600,4200],[500,5600],[400,7200]]){h['wind_speed_'+p+'hPa']=c(40);h['wind_direction_'+p+'hPa']=c(270);h['geopotential_height_'+p+'hPa']=c(g)}
 return{elev:500,h,t:Array.from({length:nh},(_,i)=>t0+i*36e5)}};
const F=B.buildField([[mkS(),mkS()],[mkS(),mkS()]],[46,47.5],[7,9],B.PL_ALP);
const plain={inside:()=>true,isFlat:(a,b)=>b>8.3,d:(a,b)=>b>8.3?-5:(8.3-b)*76};
const run=(zf,el)=>{const ny=200,nx=300,z=new Float32Array(ny*nx);for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)z[y*nx+x]=zf(6.5+x*0.01);
  B.DEM.grids=[{lat0:46,lon0:6.5,dlat:0.01,dlon:0.01,ny,nx,z}];
  return B.simulate({F,lat:46.8,lon:7.70,elev:el||500,t0,maxH:3,ceil:4000,clr:300,margin:1,desc:2,sunSet:t0+9*36e5,sunBuf:30,K:60,plain,idx:new Map(),wk:15})};
/* tiefster Abstand über Gelände entlang der Bahn (alle 100 m), ohne Abstieg/Landung */
const minClr=(r,from)=>{let m=1e9,at=null;const P=r.path.filter(p=>!p.desc);for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i];for(let s=0;s<=20;s++){const f=s/20,la=a.lat+(b.lat-a.lat)*f,lo=a.lon+(b.lon-a.lon)*f,al=a.alt+(b.alt-a.alt)*f,g=B.elev(la,lo,false);if(g>from&&al-g<m){m=al-g;at={lon:lo,al,g,t:a.t+(b.t-a.t)*f}}}}return{m,at}};
let r=run(lo=>lo>=7.74&&lo<=7.80?1500:500),c=minClr(r,550);
ok(!r.ok||c.m>=300,'Rücken 1500 m 4–8 km nach dem Start: keine zulässige Route durch oder knapp über den Rücken (ok='+r.ok+', tiefster Abstand über Hindernis '+(c.m===1e9?'–':Math.round(c.m)+' m')+')');
ok(!r.ok||r.path.every(p=>p.desc||p.alt>=B.elev(p.lat,p.lon,false)),'kein Bahnpunkt unter dem Gelände');
r=run(()=>500);ok(r.ok,'flaches Gelände: Start am Boden ist kein Geländekonflikt (ok='+r.ok+(r.ok?'':', '+r.why)+')');
r=run(lo=>500+Math.max(0,lo-7.70)*1500);ok(r.ok,'Talboden steigt sanft an (+100 m auf 5 km): Start und Steigflug weiter zulässig (ok='+r.ok+(r.ok?'':', '+r.why)+')');
r=run(()=>560);ok(r.ok,'Modellgelände am Startplatz 60 m höher als der Startplatz (geglättetes Raster): Start bleibt zulässig (ok='+r.ok+(r.ok?'':', '+r.why)+')');
console.log(bad?bad+' von '+n+' Startphasen-Tests fehlgeschlagen':'alle '+n+' Startphasen-Tests bestanden');process.exit(bad?1:0);
