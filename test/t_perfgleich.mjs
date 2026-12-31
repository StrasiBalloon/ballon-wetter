/* Rechenzeit Alpen (16.12.2026): die schnelleren Wege rechnen bitgleich wie vorher.
   1) Bausteine: windCol = windF, cloudCol/cloudBlockC = cloudF/cloudBlock, pipZ = pip (alle Lufträume, auch Punkte auf Kanten und Ecken),
      potMk(Q) = potential, buildPlain-Abstandsfeld = Rechnung über alle Zellen.
   2) Gegen den Stand vor der Arbeit (git REF, Standard af52e67, mit PERF_REF änderbar; ohne git übersprungen): core.js/farcore.js/eco.js alt und neu
      in getrennten Umgebungen, dieselben Eingaben – Alpen (B.simulate mit Vorausschau, Wolken, Scherung, Lufträumen, feinem Alpen-Gelände),
      Weit/Nacht (FAR.longSim), Gas (FAR.gasSim), Eco (ecoSim), Flachland-Maske und Vorausschau. Ändert sich die Rechnung später absichtlich,
      PERF_REF auf den neuen Stand setzen.
   3) Ganze Alpenrechnung in der App (9 Startplätze, 3 Tage, feines Windfeld): Seite allein gegen Rechen-Helfer (alpw.js über worker_threads) –
      vollständige Ergebnisliste (Ampel, Klassen, Landepunkt, Strecke, Warnungen, Weg, Alternative) und Rangfolge gleich.
   4) Laufzeit mit Grenze (Davids Konfiguration, ohne Rechen-Helfer).
   Aufruf: node test/t_perfgleich.mjs   (dauert etwa 3–4 Minuten; PERF_NUR12=1 nur Teile 1 und 2) */
import fs from 'fs';import vm from 'vm';import path from 'path';import {execFileSync} from 'child_process';import {createRequire} from 'module';import {fileURLToPath} from 'url';
const require=createRequire(import.meta.url),R=path.join(path.dirname(fileURLToPath(import.meta.url)),'..'),mock=require('./mock.js');
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
/* Begründungstext «Weg endet …» seit 27.12.2026 genauer (Wolken, Rand des Rechengebiets statt immer Gelände) – verglichen wird alles andere */
const J=x=>JSON.stringify(x,(k,v)=>k==='why'&&typeof v==='string'&&/(Weg endet nach|flaches Gelände in Italien nicht erreicht)/.test(v)?v.replace(/(Weg endet nach|flaches Gelände in Italien nicht erreicht).*$/,'Weg endet'):typeof v==='function'?undefined:typeof v==='number'&&!Number.isFinite(v)?String(v):Object.is(v,-0)?'-0':v);
const REF=process.env.PERF_REF||'af52e67';
let git=null;try{execFileSync('git',['cat-file','-e',REF+':core.js'],{cwd:R,stdio:'ignore'});git=f=>execFileSync('git',['show',REF+':'+f],{cwd:R,encoding:'utf8',maxBuffer:64e6})}catch(e){}
/* Alpen-Gelände (dem_alpen) wie far.js alpTiles, für das Rechengebiet */
const alpGrid=()=>{const A={lat0:43.01,lon0:4.01,d:0.02,ny:300,nx:650},z=new Int16Array(A.ny*A.nx).fill(-999),zx=new Int16Array(A.ny*A.nx).fill(-999),I=JSON.parse(fs.readFileSync(R+'/dem_alpen/index.json','utf8'));
  const dec=b=>{const u=Buffer.from(b,'base64');return new Int16Array(u.buffer.slice(u.byteOffset,u.byteOffset+u.length))};
  for(const t of I.tiles){const la=+t.slice(1,3),lo=+t.slice(4,7);if(!(la+1>44.3&&la<47.9&&lo+1>5.8&&lo<13.9))continue;const j=JSON.parse(fs.readFileSync(R+'/dem_alpen/'+t+'.json','utf8')),a=dec(j.z),b=dec(j.zx),y0=Math.round((j.lat0-A.lat0)/A.d),x0=Math.round((j.lon0-A.lon0)/A.d);
    for(let y=0;y<j.ny;y++)for(let x=0;x<j.nx;x++){const Y=y0+y,X=x0+x;if(Y<0||X<0||Y>=A.ny||X>=A.nx)continue;z[Y*A.nx+X]=a[y*j.nx+x];zx[Y*A.nx+X]=b[y*j.nx+x]}}
  return{id:'alpen',alp:1,src:I.src,lat0:A.lat0,lon0:A.lon0,dlat:A.d,dlon:A.d,ny:A.ny,nx:A.nx,z,zx}};
const DEMJ=JSON.parse(fs.readFileSync(R+'/dem.json','utf8')).grids,ALPG=alpGrid(),AIR=JSON.parse(fs.readFileSync(R+'/airspace.json','utf8')).zones,LAND=JSON.parse(fs.readFileSync(R+'/land.json','utf8'));
const mk=get=>{const c={console,Math,Date,JSON,Float32Array,Float64Array,Int16Array,Uint8Array,Uint8ClampedArray,Map,Set,WeakMap,WeakSet,Array,Object,Number,String,Boolean,RegExp,Error,isFinite,isNaN,parseInt,parseFloat,Infinity,NaN,Intl,Symbol,Promise,setTimeout};
  c.window=c;c.globalThis=c;vm.createContext(c);for(const f of['core.js','farcore.js'])vm.runInContext(get(f),c,{filename:f});
  c.B.DEM.grids=[ALPG].concat(JSON.parse(JSON.stringify(DEMJ)));c.B.DEM.ver++;c.FAR.setLand(LAND);
  c.document={readyState:'loading',addEventListener(){},querySelector(){return null}};c.BW={SET:{},esc:x=>x};vm.runInContext(get('eco.js'),c,{filename:'eco.js'});return c};
const NEW=mk(f=>fs.readFileSync(R+'/'+f,'utf8')),B=NEW.B;
/* Windfeld aus der Mock-Antwort (Wolken und Temperatur je Druckfläche) */
const t0=Date.UTC(2026,11,16,7);
const field=(C,w,lats,lons,days)=>{const om=mock.make(w,{elev:(la,lo)=>Math.round(C.B.elev(la,lo,false)||500),rh:(la,lo,z,k)=>50+40*Math.sin(la*3+lo+k/4)}),PL=[950,925,900,850,800,750,700,650,600,550,500,450,400];
  const vars=PL.map(p=>['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa','geopotential_height_'+p+'hPa','cloud_cover_'+p+'hPa','temperature_'+p+'hPa']).flat().concat(['temperature_2m','temperature_80m']);
  const rows=lats.map(la=>C.B.parseOM(om('https://x/v1/forecast?'+C.B.qs({latitude:lons.map(()=>la).join(','),longitude:lons.join(','),hourly:vars.join(','),forecast_days:days,timezone:'GMT'}))).map(S=>{const d=Math.floor((t0-Date.UTC(2026,10,30))/864e5)*864e5;S.t=S.t.map(x=>x+d);return S}));
  return C.B.buildField(rows,lats,lons,PL)};
const rng=(a,b,s)=>{const r=[];for(let x=a;x<=b+1e-9;x+=s)r.push(+x.toFixed(3));return r};
const WX={nord:(la,lo,z,k)=>({sp:z<1200?9:z<3000?35:65,dir:((z<1200?300:z<3000?352:20)+12*Math.sin((k||0)/5)+(lo-8)*6+360)%360}),
  wechsel:(la,lo,z,k)=>{const d=Math.floor((k||0)/24)%4,base=[270,220,350,180][d];return{sp:z<1200?8:z<3000?25+5*d:45+8*d,dir:(base+15*Math.sin((k||0)/7)+(la-46)*10+360)%360}}};

/* ---------- 1) Bausteine ---------- */
{const F=field(NEW,WX.wechsel,rng(44.35,47.8,0.45),rng(6.6,13.6,0.6),3);let s=0,b=0,c=0,cb=0;const C0=B.CORR.on;
  for(let i=0;i<4000;i++){const la=44+Math.random()*4.2,lo=6+Math.random()*8,t=t0+Math.random()*60*36e5;B.CORR.on=i%4===3;Object.assign(B.CORR,{k:1.1,dd:6});
    const col=B.windCol(F,la,lo,t),cc=B.cloudCol(F,la,lo,t);for(const z of[0,250,437.5,1200,1499.9,3100,6000,6950,8000]){s++;if(J(col(z))!==J(B.windF(F,la,lo,z,t)))b++;if(cc(z)!==B.cloudF(F,la,lo,z,t))c++}
    for(const [z0,z1] of [[600,1500],[1500,600],[2000,2030],[null,3000],[900,5400]]){const o={cov:[20,60,90][i%3],thru:[0,100,300][i%3]};if(B.cloudBlockC(cc,z0,z1,o)!==B.cloudBlock(F,la,lo,z0,z1,t,o))cb++}}
  B.CORR.on=C0;ok(!b&&!c&&!cb,'windCol/cloudCol/cloudBlockC = windF/cloudF/cloudBlock ('+s+' Höhen, auch mit Windkorrektur; Abweichungen '+b+'/'+c+'/'+cb+')');
  const Fb={blend:[{F,share:0.6,corr:{b:[{k:1.3,dd:12}]}},{F,share:0.4}],elev:500,near:{lat:47.02,lon:7.66},bucket:()=>0,lats:F.lats,lons:F.lons,tv0:F.tv0,tv1:F.tv1};let bb=0;
  for(let i=0;i<300;i++){const la=45+Math.random()*3,lo=6.5+Math.random()*6,t=t0+Math.random()*40*36e5,col=B.windCol(Fb,la,lo,t),cc=B.cloudCol(Fb,la,lo,t);for(const z of[300,900,2500])if(J(col(z))!==J(B.windF(Fb,la,lo,z,t))||cc(z)!==B.cloudF(Fb,la,lo,z,t))bb++}
  ok(!bb,'Mischfeld (Strasi): Säulen = windF/cloudF')}
{let k=0,d=0,ins=0;let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(const z of AIR){const p=z.pts;let y0=1e9,y1=-1e9,x0=1e9,x1=-1e9;for(const q of p){y0=Math.min(y0,q[1]);y1=Math.max(y1,q[1]);x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0])}
    const P=[];for(let i=0;i<150;i++)P.push([y0-0.02+(y1-y0+0.04)*rnd(),x0-0.02+(x1-x0+0.04)*rnd()]);
    for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];for(const f of[0,1e-9,0.5,1]){const la=a[1]+(b[1]-a[1])*f,lo=a[0]+(b[0]-a[0])*f;P.push([la,lo],[la+1e-12,lo],[la,lo-1e-12],[la-1e-7,lo+1e-7])}}
    for(const [la,lo] of P){k++;const x=B.pip(p,la,lo);if(x)ins++;if(x!==B.pipZ(p,la,lo))d++}}
  ok(!d,'pipZ = pip für alle '+AIR.length+' Lufträume ('+k+' Punkte, davon '+ins+' innen, viele auf Kanten und Ecken; Abweichungen '+d+')')}
{const F=field(NEW,WX.nord,rng(44.35,47.8,0.45),rng(6.6,13.6,0.6),2),pl=B.buildPlain({lat0:44.35,lon0:6.6,lat1:47.8,lon1:13.8,maxElev:600,lakes:[]});
  const N=[],Fl=[];for(let y=0;y<pl.ny;y++)for(let x=0;x<pl.nx;x++)(pl.flat[y*pl.nx+x]?Fl:N).push([pl.lat0+y*pl.dlat,pl.lon0+x*pl.dlon]);let dd=0;
  for(let y=0;y<pl.ny;y+=3)for(let x=0;x<pl.nx;x+=2){const la=pl.lat0+y*pl.dlat,lo=pl.lon0+x*pl.dlon,k=Math.cos(la*B.R),L=pl.flat[y*pl.nx+x]?N:Fl;let m=1e9;for(const p of L){const d=Math.hypot(p[0]-la,(p[1]-lo)*k);if(d<m)m=d}
    const v=Math.fround(pl.flat[y*pl.nx+x]?-Math.min(m*111.32,25):Math.min(m*111.32,999));if(!Object.is(v,pl.D[y*pl.nx+x]))dd++}
  ok(!dd&&pl.n>500,'Flachland-Abstandsfeld (nur nahe Zeilen) = Rechnung über alle Zellen ('+pl.n+' flache Zellen, Abweichungen '+dd+')');
  const po=B.potential(F,{t0,t1:t0+10*36e5,dtH:0.5,res:0.1,levels:[600,1200,1800,2400,3000,3600,4200,4800,5400,6000],ground:(la,lo)=>(B.terrMax(la,lo)||B.elev(la,lo,false)||500)+300,term:(la,lo)=>-pl.d(la,lo)}),
    pc=B.potMk(structuredClone(po.Q));let pd=0;for(let i=0;i<3000;i++){const la=44.3+Math.random()*3.6,lo=6.5+Math.random()*7.3,t=t0+Math.random()*11*36e5;if(!Object.is(po.at(la,lo,t),pc.at(la,lo,t)))pd++}
  ok(!pd,'Vorausschau über den Rechen-Helfer (potMk aus übertragenen Daten) = potential')}

/* ---------- 2) gegen den Stand vor der Arbeit ---------- */
if(!git)console.log('übersprungen: Vergleich mit '+REF+' (git-Stand nicht verfügbar)');
else{const OLD=mk(git);
  /* C-01 (17.12.2026): FL-Grenzen rechnen seit dem Entscheid David absichtlich anders (Modelldruck, Marge; test/t_flugflaeche.js). Der Vergleich mit dem Stand
     vor der Rechenzeit-Arbeit läuft darum mit denselben Zonen als «neue Daten ohne FL-Grenze» (fl:0) – so prüft er weiter nur die schnelleren Wege. Teil 3 (Seite
     gegen Rechen-Helfer) rechnet mit den echten Daten samt FL. */
  const AIR0=AIR.map(z=>Object.assign({},z,{fl:0}));
  for(const [wn,w] of Object.entries(WX)){
    const run=C=>{const B=C.B,FAR=C.FAR,o={},F=field(C,w,rng(44.35,47.8,0.3),rng(6.6,13.6,0.4),4);
      const pl=B.buildPlain({lat0:44.35,lon0:6.6,lat1:47.8,lon1:13.8,maxElev:600,lakes:[]});o.plain=J([pl.n,Array.from(pl.D),Array.from(pl.flat)]);
      const cat={P:'hard',MIL:'hard',CTR:'warn',TMA:'warn',R:'warn',MATZ:'warn',Q:'off',E:'off',A:'off'},zones=B.prepZones(AIR0,cat,1,6000),idx=B.buildIndex(zones);
      const pot=B.potential(F,{t0,t1:t0+11*36e5,dtH:0.5,res:0.1,levels:[600,1200,1800,2400,3000,3600,4200,4800,5400,6000],ground:(la,lo)=>(B.terrMax(la,lo)||B.elev(la,lo,false)||500)+300,term:(la,lo)=>-pl.d(la,lo)});
      o.pot=J(Array.from({length:200},(_,i)=>pot.at(45+(i%20)*0.15,7+Math.floor(i/20)*0.5,t0+(i%11)*36e5)));
      const sites=[[46.545,6.64,600],[46.758,7.628,560],[47.0177,7.6636,570],[46.974,8.42,450],[47.262,9.125,640],[46.7335,12.2205,1220],[47.4335,13.518,1057]];
      o.alp=J(sites.flatMap(([la,lo,el],k)=>[0,3].map(h=>{const r=B.simulate({climb:3,pot:k%2?pot:undefined,cloud:{cov:k%3?70:60,thru:200},shear:k%3?40:0,F,lat:la,lon:lo,elev:el,t0:t0+h*36e5,maxH:k%2?9:5,ceil:k%2?7000:6000,clr:k%2?150:300,wk:k%2?5:15,margin:1,desc:2.5,sunSet:t0+(k%2?14:10)*36e5,sunBuf:20,K:110,plain:pl,idx});delete r.SP;return r})));
      o.weit=J([[47.0177,7.6636,570],[47.4,8.5,420],[46.2,6.15,400]].map(([la,lo,el])=>FAR.longSim(F,la,lo,el,t0+36e5,{climb:3/* Vergleichsstand af52e67 rechnete mit der damaligen Vorgabe 3 m/s (seit 31.12.2026: 5) */,maxH:6,maxAlt:4000,clr:300,tLand:t0+9*36e5,sunBuf:20,K:40,idx,cloud:{cov:70,thru:200},shear:35})));
      o.gas=J([[47.02,7.66,60],[46.2,6.15,70],[47.4,8.5,101]].map(q=>FAR.gasSim(F,q[0],q[1],t0,{forbid:[]},{K:30,thermo:false,cloud:{cov:q[2],thru:200}})));
      const E=C.BWE;o.eco=E&&E.ecoSim?J([[46.904,6.355,840],[47.0177,7.6636,570]].map(([la,lo,el])=>{const r=E.ecoSim(F,{climb:3/* wie der Vergleichsstand: damalige Vorgabe 3 m/s */,lat:la,lon:lo,elev:el,t0:t0+36e5,tLand:t0+8*36e5,maxAlt:3000,clr:150,fuelL:400,resL:60,m0:1300,V:3400,K:30,cloud:{cov:70,thru:200},shear:35});if(r)delete r.SP;return r})):'–';
      return o};
    const a=run(OLD),b=run(NEW),okA=JSON.parse(b.alp).filter(r=>r.ok).length,okW=JSON.parse(b.weit).filter(r=>r.ok).length,okG=JSON.parse(b.gas).filter(r=>r.ok).length;
    ok(a.plain===b.plain&&a.pot===b.pot,'«'+wn+'»: Flachland-Maske, Abstandsfeld und Vorausschau bitgleich zu '+REF);
    ok(a.alp===b.alp,'«'+wn+'»: Alpen B.simulate (14 Starts, '+okA+' über die Alpen; Wolken, Scherung, Lufträume, Alpen-Gelände) bitgleich zu '+REF);
    ok(a.weit===b.weit,'«'+wn+'»: Weit/Nacht FAR.longSim ('+okW+' von 3 mit Landung) bitgleich zu '+REF);
    ok(a.gas===b.gas,'«'+wn+'»: Gas FAR.gasSim ('+okG+' von 3 mit Landung) bitgleich zu '+REF);
    ok(a.eco===b.eco&&a.eco!=='–','«'+wn+'»: Eco ecoSim bitgleich zu '+REF)}}

if(process.env.PERF_NUR12)process.exit(bad?1:0);
/* ---------- 3) ganze Alpenrechnung: Seite allein gegen Rechen-Helfer ---------- */
{const out=f=>JSON.parse(fs.readFileSync(f,'utf8')),tmp=path.join(R,'test','.perfgleich');fs.mkdirSync(tmp,{recursive:true});
  const go=(args,f)=>{const t=Date.now();execFileSync(process.execPath,[path.join(R,'tools','perf_alpen.js'),'--days','3','--dump',f].concat(args),{cwd:R,stdio:'ignore',timeout:540000});return Date.now()-t};
  try{const t1=go(['--wx','wechsel'],path.join(tmp,'a.json')),t2=go(['--wx','wechsel','--worker','2'],path.join(tmp,'b.json')),a=out(path.join(tmp,'a.json')),b=out(path.join(tmp,'b.json'));
    ok(a.n>100&&J(a)===J(b),'Alpen in der App (9 Startplätze, 3 Tage, feines Windfeld): '+a.n+' Starts, '+a.res.filter(r=>r.ok).length+' über die Alpen, '+a.res.filter(r=>r.alt).length+' mit Alternative – Seite allein und 2 Rechen-Helfer gleich (Ergebnisliste und Rangfolge)')}
  catch(e){ok(false,'Alpen in der App: '+(e.message||e))}finally{fs.rmSync(tmp,{recursive:true,force:true})}}
/* ---------- 4) Laufzeit mit Grenze: Davids Konfiguration (9 Startplätze, 7 Tage), Seite allein, feines Windfeld ----------
   vorher (af52e67) auf derselben Maschine: 57 s CPU, längste Blockade 1,4 s; nachher etwa 25–30 s CPU, Blockade unter 0,5 s.
   Grenzen mit Reserve (CPU-Zeit statt Uhrzeit, damit parallel laufende Tests nicht stören). */
{const f=path.join(R,'test','.perfzeit.json');try{execFileSync(process.execPath,[path.join(R,'tools','perf_alpen.js'),'--wx','wechsel'],{cwd:R,stdio:'ignore',timeout:540000,env:Object.assign({},process.env,{PERF_OUT:f})});
    const m=JSON.parse(fs.readFileSync(f,'utf8'));ok(m.n===392&&m.cpuMs<=45000&&m.lag<=1200,'Laufzeit Alpen (9 Startplätze, 7 Tage, '+m.n+' Starts, ohne Rechen-Helfer): '+(m.cpuMs/1000).toFixed(1)+' s CPU (Grenze 45 s, vorher 57 s), '+(m.dt/1000).toFixed(1)+' s Uhrzeit, längste Blockade '+m.lag+' ms (Grenze 1200 ms)')}
  catch(e){ok(false,'Laufzeit Alpen: '+(e.message||e))}finally{fs.rmSync(f,{force:true})}}
console.log(bad?bad+' von '+n+' Gleichheitstests fehlgeschlagen':'alle '+n+' Gleichheitstests bestanden (schnellere Rechnung, gleiche Ergebnisse)');process.exit(bad?1:0);
