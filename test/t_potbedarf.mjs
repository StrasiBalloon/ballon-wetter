/* Vorausschau nach Bedarf (31.12.2026, David: «es muss schneller gerechnet werden … aber nicht deswegen ungenauer»).
   B.potLazy rechnet dieselbe Vorausschau wie B.potential, aber nur die Zellen und Zeiten, die eine Fahrt braucht. Geprüft wird, dass dabei kein Wert anders ist:
   A) ganzes Feld: potLazy().fill() = potential() – jede Zelle, jeder Zeitschritt, bitgleich (auch mit zeitabhängigem o.term, gesperrten Zielen und Windkorrektur)
   B) nach Bedarf: Abfragen an zufälligen Orten und Zeiten = potential(); gerechnet wird dabei nur ein Teil des Rasters
   C) Gasballon (FAR.gasPot / gasPotA): alter Weg (globalThis.POTFULL) gegen neuen – Abfragen gleich, ganze Fahrt (FAR.gasSim) gleich; mit Red PZ, Umfahrungs-Wänden, kleinem Abstand
   D) Heissluft (FAR.hotPot): Weitfahrt/Nacht (FAR.longSim) mit Vorausschau gleich; auch mit Gebietsgrenze (inside) und ohne Sonnenregel (Nacht)
   E) Windkorrektur B.CORR und Gelände-Schalter gelten wie beim Anlegen, auch wenn später gerechnet wird
   F) Vorrechnen in Scheiben (warmA): Abbruch-Haken wird gerufen; danach rechnet die Fahrt fast nichts mehr nach (Bildschirm bleibt bedienbar)
   G) Sperrgebiet: schneller Ausschluss über den Umriss (inNoFly) = Zeilensuche wie vorher
   H) ganze App (tools/perf_fahrt.js: Weitfahrt, Nachtfahrt, Weitfahrt Schweiz, Eco Flight, Gasballon samt Umfahrungen der Red PZ): vollständige Ergebnislisten mit Vorausschau nach Bedarf = mit ganzer Vorausschau
   Aufruf: node test/t_potbedarf.mjs */
import fs from 'fs';import vm from 'vm';import path from 'path';import {execFileSync} from 'child_process';import {createRequire} from 'module';import {fileURLToPath} from 'url';
const require=createRequire(import.meta.url),R=path.join(path.dirname(fileURLToPath(import.meta.url)),'..'),mock=require('./mock.js');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const J=x=>JSON.stringify(x,(k,v)=>typeof v==='function'?undefined:typeof v==='number'&&!Number.isFinite(v)?String(v):Object.is(v,-0)?'-0':v);
const DEMJ=JSON.parse(fs.readFileSync(R+'/dem.json','utf8')).grids,LAND=JSON.parse(fs.readFileSync(R+'/land.json','utf8')),NOFLY=JSON.parse(fs.readFileSync(R+'/nofly.json','utf8'));
const c={console,Math,Date,JSON,Float32Array,Float64Array,Int16Array,Uint8Array,Uint8ClampedArray,Map,Set,WeakMap,WeakSet,Array,Object,Number,String,Boolean,RegExp,Error,isFinite,isNaN,parseInt,parseFloat,Infinity,NaN,Intl,Symbol,Promise,setTimeout};
c.window=c;c.globalThis=c;vm.createContext(c);for(const f of['core.js','farcore.js'])vm.runInContext(fs.readFileSync(R+'/'+f,'utf8'),c,{filename:f});
/* Alpen-Gelände (dem_alpen) wie far.js alpTiles – damit die Startphase der Eco-Fahrten beurteilbar ist (wie test/t_perfgleich.mjs) */
const alpGrid=()=>{const A={lat0:43.01,lon0:4.01,d:0.02,ny:300,nx:650},z=new Int16Array(A.ny*A.nx).fill(-999),zx=new Int16Array(A.ny*A.nx).fill(-999),I=JSON.parse(fs.readFileSync(R+'/dem_alpen/index.json','utf8'));
  const dec=b=>{const u=Buffer.from(b,'base64');return new Int16Array(u.buffer.slice(u.byteOffset,u.byteOffset+u.length))};
  for(const t of I.tiles){const la=+t.slice(1,3),lo=+t.slice(4,7);if(!(la+1>44.3&&la<47.9&&lo+1>5.8&&lo<13.9))continue;const j=JSON.parse(fs.readFileSync(R+'/dem_alpen/'+t+'.json','utf8')),a=dec(j.z),b=dec(j.zx),y0=Math.round((j.lat0-A.lat0)/A.d),x0=Math.round((j.lon0-A.lon0)/A.d);
    for(let y=0;y<j.ny;y++)for(let x=0;x<j.nx;x++){const Y=y0+y,X=x0+x;if(Y<0||X<0||Y>=A.ny||X>=A.nx)continue;z[Y*A.nx+X]=a[y*j.nx+x];zx[Y*A.nx+X]=b[y*j.nx+x]}}
  return{id:'alpen',alp:1,src:I.src,lat0:A.lat0,lon0:A.lon0,dlat:A.d,dlon:A.d,ny:A.ny,nx:A.nx,z,zx}};
c.B.DEM.grids=[alpGrid()].concat(JSON.parse(JSON.stringify(DEMJ)));c.B.DEM.ver++;c.FAR.setLand(LAND);
c.document={readyState:'loading',addEventListener(){},querySelector(){return null}};c.BW={SET:{},esc:x=>x};vm.runInContext(fs.readFileSync(R+'/eco.js','utf8'),c,{filename:'eco.js'});
const B=c.B,FAR=c.FAR,E=c.BWE;
const t0=Date.UTC(2026,11,16,7);
const field=(w,lats,lons,days)=>{const om=mock.make(w,{elev:(la,lo)=>Math.round(B.elev(la,lo,false)||300),rh:(la,lo,z,k)=>50+40*Math.sin(la*3+lo+k/4)}),PL=[1000,950,925,900,850,800,750,700,650,600,550,500,450,400];
  const vars=PL.map(p=>['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa','geopotential_height_'+p+'hPa','cloud_cover_'+p+'hPa','temperature_'+p+'hPa']).flat().concat(['temperature_2m','temperature_80m']);
  const rows=lats.map(la=>B.parseOM(om('https://x/v1/forecast?'+B.qs({latitude:lons.map(()=>la).join(','),longitude:lons.join(','),hourly:vars.join(','),forecast_days:days,timezone:'GMT'}))).map(S=>{const d=Math.floor((t0-Date.UTC(2026,10,30))/864e5)*864e5;S.t=S.t.map(x=>x+d);return S}));
  return B.buildField(rows,lats,lons,PL)};
const rng=(a,b,s)=>{const r=[];for(let x=a;x<=b+1e-9;x+=s)r.push(+x.toFixed(3));return r};
const WX={west:(la,lo,z,k)=>({sp:z<1200?12:z<3000?38:70,dir:((z<1200?240:z<3000?262:285)+14*Math.sin((k||0)/6)+(la-50)*4+360)%360}),
  wechsel:(la,lo,z,k)=>{const d=Math.floor((k||0)/24)%4,base=[270,220,350,180][d];return{sp:z<1200?8:z<3000?25+5*d:45+8*d,dir:(base+15*Math.sin((k||0)/7)+(la-46)*10+360)%360}}};
let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const sameV=(a,b)=>{let d=0,cells=0;for(let k=0;k<a.nT;k++){const x=a.Q.V[k],y=b.Q.V[k];for(let i=0;i<a.N;i++){cells++;if(!Object.is(x[i],y?y[i]:NaN))d++}}return{d,cells}};

const FE=field(WX.west,rng(38,62,1.5),rng(-10,32,2),5),FA=field(WX.wechsel,rng(43.5,51.5,0.5),rng(2,14,0.75),3);
/* ---------- A) ganzes Feld ---------- */
{const o={t0,t1:t0+30*36e5,dtH:1,res:0.5,levels:[550,900,1500,2300,3000,4000,4900],ground:(a,b)=>(B.elev(a,b)||0)+300,
    block:(a,b)=>a>54&&a<56&&b>19&&b<23,term:(a,b,t)=>FAR.isLand(a,b)===false||FAR.sunElev(a,b,t)<=-6?NaN:B.dist(51.5,7,a,b)};
  const e=B.potential(FE,o),l=B.potLazy(FE,o).fill(),s=sameV(e,l);
  ok(e.nT===l.nT&&e.N===l.N&&!s.d&&l.stat.n===l.stat.all,'ganzes Feld (Europa, 30 h, 7 Stufen, gesperrtes Gebiet, zeitabhängige Landeregel): '+s.cells+' Werte bitgleich (Abweichungen '+s.d+')');
  const C0=Object.assign({},B.CORR);Object.assign(B.CORR,{on:true,k:1.12,dd:7});const e2=B.potential(FE,o),l2=B.potLazy(FE,o);Object.assign(B.CORR,C0);const s2=sameV(e2,l2.fill()),s3=sameV(e,e2);
  ok(!s2.d&&s3.d>100,'mit Windkorrektur beim Anlegen (später ausgeschaltet): bitgleich ('+s2.cells+' Werte, Abweichungen '+s2.d+'); ohne Korrektur wären '+s3.d+' Werte anders');
  ok(!B.CORR.on&&B.CORR.k===C0.k&&B.CORR.dd===C0.dd,'Windkorrektur steht nach der Rechnung wieder wie vorher')}
/* ---------- B) nach Bedarf ---------- */
{const o={t0,t1:t0+40*36e5,dtH:1,res:0.5,levels:[550,900,1500,2300,3000,4000,4900],ground:(a,b)=>(B.elev(a,b)||0)+300,term:(a,b,t)=>FAR.isLand(a,b)===false||FAR.sunElev(a,b,t)<=-6?NaN:B.dist(51.5,7,a,b)};
  const e=B.potential(FE,o),l=B.potLazy(FE,o);let d=0,q=0,fin=0;
  /* Abfragen wie eine Fahrt: vom Startort aus mit dem Wind, dazu gestreut */
  for(let i=0;i<1500;i++){const h=rnd()*38,la=51.5+(rnd()-0.5)*(1+h*0.25),lo=7+h*0.45*rnd()+(rnd()-0.5)*2,t=t0+h*36e5,a=e.at(la,lo,t),b=l.at(la,lo,t);q++;if(a===a)fin++;if(!Object.is(a,b))d++}
  ok(!d&&fin>300&&l.stat.n<l.stat.all*0.8,'nach Bedarf: '+q+' Abfragen ('+fin+' mit Wert) gleich; gerechnet '+l.stat.n+' von '+l.stat.all+' Zellen ('+Math.round(100*l.stat.n/l.stat.all)+' %)');
  /* Abfragen ausserhalb des Rasters und am Rand */
  let d2=0;for(const [la,lo] of [[30,7],[70,7],[50,-20],[50,40],[38,-10],[62,32],[61.999,31.999],[38.0001,-9.9999]])for(const h of[0,7,39.5,60]){if(!Object.is(e.at(la,lo,t0+h*36e5),l.at(la,lo,t0+h*36e5)))d2++}
  ok(!d2,'Abfragen am Rand, ausserhalb des Rasters und nach dem letzten Zeitschritt gleich');
  const s=sameV(e,l.fill());ok(!s.d,'danach den Rest gerechnet: ganzes Feld bitgleich (Reihenfolge der Rechnung ohne Einfluss)')}
/* ---------- C) Gasballon ---------- */
FAR.setNoFly(NOFLY);
{const SITES=[[51.57,6.98,'Gladbeck'],[48.37,10.9,'Augsburg'],[47.02,7.66,'Hasle']];let dq=0,nq=0,ds=0,ns=0,cells=0,all=0,okn=0;
  const SETS=[{forbid:['GB']},{forbid:['GB'],walls:[[53.4,56.25,17.2,26.6]]},{forbid:['GB'],nfBuf:4,walls:[[54.45,58.6,13.5,19.4]]},{forbid:['RU','BY','UA']},{forbid:[]}];
  for(const [la,lo] of SITES)for(const [si,s] of SETS.entries()){if(si>2&&la<50)continue;const t1=t0+60*36e5;
    c.POTFULL=1;const e=FAR.gasPot(FE,la,lo,t0+36e5,t1,s,16000);c.POTFULL=0;const l=FAR.gasPot(FE,la,lo,t0+36e5,t1,s,16000);
    if(e.lazy||!l.lazy){ok(false,'Schalter POTFULL wirkt nicht');break}
    const g=o=>FAR.gasSim(FE,la,lo,t0+36e5,s,Object.assign({K:40,cloud:{cov:70,thru:200}},o)),a=g({pot:e}),b=g({pot:l});ns++;if(J(a)!==J(b))ds++;if(b.ok)okn++;cells+=l.stat.n;all+=l.stat.all;
    for(let i=0;i<400;i++){const h=rnd()*58,x=la+(rnd()-0.5)*14,y=lo+(rnd()-0.3)*30,t=t0+36e5+h*36e5;nq++;if(!Object.is(e.at(x,y,t),l.at(x,y,t)))dq++}}
  ok(!ds&&okn>=ns-2,'Gasballon: '+ns+' Fahrten (3 Startorte; Red PZ, Umfahrung West und Ost, Ländersperren, ohne Sperre) mit Vorausschau nach Bedarf = mit ganzer Vorausschau ('+okn+' mit Landung, Abweichungen '+ds+')');
  ok(!dq,'Gasballon: '+nq+' gestreute Abfragen der Vorausschau gleich (Abweichungen '+dq+')');
  ok(cells<all*0.75,'Gasballon: für die Fahrten samt Stichproben gerechnet '+Math.round(100*cells/all)+' % der Zellen (vorher immer 100 %)')}
/* ---------- D) Heissluft ---------- */
{let dw=0,nw=0,okw=0,dq=0,nq=0,cells=0,all=0;const poly=[[45.8,5.9],[47.9,5.9],[47.9,10.6],[45.8,10.6]],inside=(a,b)=>a>=45.8&&a<=47.9&&b>=5.9&&b<=10.6;
  const CASES=[{maxAlt:4000,clr:300,sunBuf:20},{maxAlt:3000,clr:150,sunBuf:30,inside,res:0.2},{maxAlt:3600,clr:300,sunBuf:null}];
  for(const [la,lo,el] of [[47.0177,7.6636,570],[47.4,8.5,420],[46.2,6.15,400]])for(const o of CASES){const ts=t0+36e5,tL=o.sunBuf==null?ts+14*36e5:t0+9*36e5;
    c.POTFULL=1;const e=FAR.hotPot(FA,la,lo,ts,tL,o);c.POTFULL=0;const l=FAR.hotPot(FA,la,lo,ts,tL,o);
    const g=pot=>FAR.longSim(FA,la,lo,el,ts,{climb:3,maxH:o.sunBuf==null?12:6,maxAlt:o.maxAlt,clr:o.clr,tLand:tL,sunBuf:o.sunBuf,K:40,cloud:{cov:70,thru:200},shear:35,pot}),a=g(e),b=g(l);nw++;if(J(a)!==J(b))dw++;if(b.ok)okw++;cells+=l.stat.n;all+=l.stat.all;
    for(let i=0;i<300;i++){const h=rnd()*8,x=la+(rnd()-0.5)*3,y=lo+(rnd()-0.5)*5,t=ts+h*36e5;nq++;if(!Object.is(e.at(x,y,t),l.at(x,y,t)))dq++}}
  ok(!dw&&okw>=3,'Weitfahrt/Nacht: '+nw+' Fahrten (mit Sonnenregel, mit Gebietsgrenze, Nacht) mit Vorausschau nach Bedarf = mit ganzer Vorausschau ('+okw+' mit Landung, Abweichungen '+dw+')');
  ok(!dq,'Heissluft: '+nq+' gestreute Abfragen der Vorausschau gleich (Abweichungen '+dq+')');
  ok(cells<all*0.6,'Heissluft: gerechnet '+Math.round(100*cells/all)+' % der Zellen');}
/* ---------- E) Umgebung wie beim Anlegen ---------- */
{const s={forbid:['GB']},la=51.57,lo=6.98,t1=t0+50*36e5,C0=Object.assign({},B.CORR);
  Object.assign(B.CORR,{on:true,k:0.9,dd:-8});c.POTFULL=1;const e=FAR.gasPot(FE,la,lo,t0,t1,s,16000);c.POTFULL=0;const l=FAR.gasPot(FE,la,lo,t0,t1,s,16000);Object.assign(B.CORR,C0);
  const na=B.DEM.noAlp;s.forbid.push('RU');/* Einstellung nach dem Anlegen geändert: darf die angelegte Vorausschau nicht verändern */
  let d=0;for(let i=0;i<600;i++){const h=rnd()*48,x=la+(rnd()-0.5)*10,y=lo+rnd()*22,t=t0+h*36e5;if(!Object.is(e.at(x,y,t),l.at(x,y,t)))d++}
  ok(!d,'Windkorrektur und Sperrliste gelten wie beim Anlegen, auch wenn erst später gerechnet wird (600 Abfragen, Abweichungen '+d+')');
  ok(B.DEM.noAlp===na&&!B.CORR.on,'Gelände-Schalter und Windkorrektur stehen danach wie vorher')}
/* ---------- F) Vorrechnen in Scheiben ---------- */
{const s={forbid:['GB']},la=51.57,lo=6.98,T=[t0+36e5,t0+5*36e5,t0+15*36e5];let stops=0;
  const l=await FAR.gasPotA(FE,la,lo,T[0],T[2]+60*36e5,s,16000,()=>{stops++},T.map(t=>({lat:la,lon:lo,t})));
  const w=l.stat.n;ok(l.lazy&&stops>=1&&w>1000&&l.stat.warm===w,'gasPotA rechnet den Bedarf ab den Startzeiten in Scheiben vor ('+w+' Zellen, Abbruch-Haken '+stops+'× gerufen)');
  for(const t of T)FAR.gasSim(FE,la,lo,t,s,{K:40,pot:l,cloud:{cov:70,thru:200}});
  ok(l.stat.n-w<=w*0.03,'danach rechnen 3 Fahrten nur noch '+(l.stat.n-w)+' Zellen nach ('+(100*(l.stat.n-w)/w).toFixed(1)+' % – der Bildschirm bleibt bedienbar)');
  let ab=false;try{await FAR.gasPotA(FE,la,lo,T[0],T[2]+60*36e5,s,16000,()=>{throw{stop:1}},[{lat:la,lon:lo,t:T[0]}])}catch(e){ab=!!(e&&e.stop)}
  ok(ab&&!B.CORR.on,'Abbruch während des Vorrechnens kommt durch und hinterlässt die Umgebung sauber');
  c.POTFULL=1;const e=await FAR.gasPotA(FE,la,lo,T[0],T[2]+60*36e5,s,16000,()=>{},null);c.POTFULL=0;ok(!e.lazy&&!sameV(e,l.fill()).d,'gasPotA alt (ganzes Feld in Scheiben) = neu, vollständig gerechnet')}
/* ---------- G) Sperrgebiet ---------- */
{const NF=NOFLY,ref=(lat,lon,buf)=>{const d=NF.d,b=buf!=null?buf:(NF.bufKm||10),nn=Math.ceil(b/111/d),ext=b/111/Math.max(0.2,Math.cos(lat*Math.PI/180)),r0=Math.round((lat-NF.lat0)/d);
    for(let r=r0-nn;r<=r0+nn;r++){const row=NF.rows[r];if(!row)continue;for(const iv of row)if(lon>=iv[0]-ext&&lon<=iv[1]+ext)return true}return false};
  let d=0,k=0,ins=0;const chk=(la,lo,b)=>{k++;const x=ref(la,lo,b);if(x)ins++;if(x!==FAR.inNoFly(la,lo,b))d++};
  for(let i=0;i<120000;i++)chk(36+rnd()*40,-12+rnd()*82,[undefined,4,10,60,300][i%5]);
  /* an den Rändern: erste/letzte Zeile, kleinste/grösste Länge, jeweils knapp innen und aussen */
  let a=Infinity,b=-Infinity;for(const row of NF.rows)if(row)for(const iv of row){a=Math.min(a,iv[0]);b=Math.max(b,iv[1])}
  const laE=[NF.lat0,NF.lat0+(NF.rows.length-1)*NF.d];
  for(const buf of[undefined,4,10,60])for(let i=0;i<4000;i++){const e=(rnd()-0.5)*0.6;chk(laE[i%2]+e,a+rnd()*(b-a),buf);chk(NF.lat0+rnd()*NF.rows.length*NF.d,(i%2?a:b)+e,buf)}
  ok(!d&&ins>5000&&ins<k-5000,'Sperrgebiet: schneller Ausschluss über den Umriss = Zeilensuche wie vorher ('+k+' Punkte, '+ins+' im Sperrgebiet, auch an allen Rändern; Abweichungen '+d+')')}
/* ---------- H) ganze App ---------- */
{const tmp=path.join(R,'test','.potbedarf');fs.mkdirSync(tmp,{recursive:true});
  const go=(f,env)=>execFileSync(process.execPath,[path.join(R,'tools','perf_fahrt.js'),'--days','2','--einmal','--dump',f],{cwd:R,stdio:'ignore',timeout:400000,env:Object.assign({},process.env,env)});
  try{const fa=path.join(tmp,'a.json'),fb=path.join(tmp,'b.json');go(fa,{POTFULL:'1'});go(fb,{POTFULL:''});const a=JSON.parse(fs.readFileSync(fa,'utf8')),b=JSON.parse(fs.readFileSync(fb,'utf8'));
    for(const [k,nm] of [['weit','Weitfahrt'],['nacht','Nachtfahrt'],['ch','Weitfahrt Schweiz'],['eco','Eco Flight'],['gas','Gasballon']]){const x=a.out[k],y=b.out[k],nok=y?y.res.filter(r=>r.ok).length:0;
      ok(x&&y&&y.n>=2&&nok>=2&&J(x)===J(y),nm+' in der App: '+(y?y.n:0)+' Fahrten ('+nok+' zulässig) – vollständige Ergebnisliste mit Vorausschau nach Bedarf = mit ganzer Vorausschau')}
    ok(a.pot===0&&b.pot>=3,'Schalter: Vergleichslauf ohne ('+a.pot+'), neuer Lauf mit Vorausschau nach Bedarf ('+b.pot+' Felder)')}
  catch(e){ok(false,'App-Vergleich: '+(e.message||e))}finally{fs.rmSync(tmp,{recursive:true,force:true})}}
console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Tests bestanden (Vorausschau nach Bedarf, gleiche Ergebnisse)');process.exit(bad?1:0);
