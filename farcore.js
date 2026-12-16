/* Ballon-Wetter v2 – Rechenkern für Weitfahrt, Nachtfahrt und Gasballon (ohne DOM, in Node testbar).
   Gasballon-Modell nach dem Race-Control-Artefakt (70th Gordon Bennett): Flughandbuch NL-STU (Wörner), 1000 m³ Wasserstoff. */
(function(root){
'use strict';
const B=root.B,R=Math.PI/180,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

/* ---------- Mond (Näherung, ±5 % Beleuchtung, ±1° Höhe) ---------- */
function moonIllum(t){const d=t/864e5-10957.5,age=(((d-5.26)/29.530588853)%1+1)%1;return{f:(1-Math.cos(2*Math.PI*age))/2,age,waxing:age<0.5}}
function moonAlt(t,lat,lon){
  const d=t/864e5-10957.5,L=R*(218.316+13.176396*d),M=R*(134.963+13.064993*d),F=R*(93.272+13.229350*d);
  const l=L+R*6.289*Math.sin(M),b=R*5.128*Math.sin(F),e=R*23.4397;
  const ra=Math.atan2(Math.sin(l)*Math.cos(e)-Math.tan(b)*Math.sin(e),Math.cos(l)),dec=Math.asin(Math.sin(b)*Math.cos(e)+Math.cos(b)*Math.sin(e)*Math.sin(l));
  const H=R*(280.16+360.9856235*d)+lon*R-ra,ph=lat*R;
  return Math.asin(Math.sin(ph)*Math.sin(dec)+Math.cos(ph)*Math.cos(dec)*Math.cos(H))/R;
}
function sunElev(lat,lon,t){
  const d=t/864e5-10957.5,g=R*((357.529+0.98560028*d)%360),q=(280.459+0.98564736*d)%360,L=R*(q+1.915*Math.sin(g)+0.020*Math.sin(2*g)),e=R*(23.439-0.00000036*d);
  const ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L)),dec=Math.asin(Math.sin(e)*Math.sin(L)),gmst=(18.697374558+24.06570982441908*d)%24,ha=R*(gmst*15+lon)-ra;
  return Math.asin(Math.sin(lat*R)*Math.sin(dec)+Math.cos(lat*R)*Math.cos(dec)*Math.cos(ha))/R;
}
/* Mondlicht über eine Zeitspanne: Anteil der Nachtstunden mit Mond über 5°, mittlere Beleuchtung */
function moonNight(t0,t1,lat,lon){
  let n=0,up=0,f=0;for(let t=t0;t<=t1;t+=1800000){if(sunElev(lat,lon,t)>-6)continue;n++;if(moonAlt(t,lat,lon)>5){up++;f+=moonIllum(t).f}}
  return{nightH:n/2,upShare:n?up/n:0,illum:moonIllum((t0+t1)/2).f,lit:n?f/n:0};
}

/* ---------- Land/Meer (Natural Earth 1:50 m, Seen als Wasser), Raster 0.05° ---------- */
const LAND={j:null,rows:null};
function setLand(j){LAND.j=j;LAND.rows=j.rle.map(s=>{const r=new Uint8Array(j.nx);let c=0,v=0;for(const n of s.split(',').map(Number)){if(v)r.fill(1,c,c+n);c+=n;v^=1}return r})}
/* Land/Meer: Europa aus der eingebauten Maske; ausserhalb über das nachgeladene Gelände (Höhe 0 = Meer), sonst unbekannt (null) */
function isLand(lat,lon){const j=LAND.j;if(j){const r=Math.floor((lat-j.lat0)/j.d),c=Math.floor((lon-j.lon0)/j.d);if(r>=0&&c>=0&&r<j.ny&&c<j.nx)return LAND.rows[r][c]===1}if(LAND.fb)return LAND.fb(lat,lon);return null}

/* Meer (nicht See): Wasser in der Maske und Gelände auf Meereshöhe. Küstenabstand für Heissluft-Landungen: im Umkreis von 10 km darf kein Meer liegen. */
const COAST_KM=10;
function isSea(lat,lon){if(isLand(lat,lon)!==false)return false;const e=B.elev?B.elev(lat,lon,false):null;return e==null||e<=2}
function nearSea(lat,lon,km){km=km||COAST_KM;if(isSea(lat,lon))return true;const cl=Math.cos(lat*Math.PI/180)||1;
  for(const r of[km/2,km])for(let a=0;a<360;a+=30){if(isSea(lat+r/111.32*Math.cos(a*Math.PI/180),lon+r/(111.32*cl)*Math.sin(a*Math.PI/180)))return true}return false}

/* ---------- Gasballon: Ballast und Grenzen (Race Control / Flughandbuch NL-STU) ---------- */
const SIZES=[280,380,510,640,840,1000],MINB={280:30,380:45,510:45,640:60,840:60,1000:75},MAXM={280:319,380:433,510:581,640:729,840:957,1000:1140},TOT={280:102,380:119,510:143,640:165,840:186,1000:140};
const FT=0.3048,GAS0={volume:1000,crew:2,ballastKg:700,reserveKg:25,lowH:100,maxFt:10000,minH:12,goodH:24,maxH:72,seaReserveH:3,moonMin:50,launchWind:22,launchGust:28,sunsetPct:2,forbid:['GB','BY','RU','UA']};
/* Gebiete, in die beim Gasballon nicht gefahren werden darf (Gordon-Bennett-Reglement der letzten Jahre). Grobe Umrisse (± 20 km) –
   massgebend sind Reglement und Briefing. [lat,lon]-Ringe. */
const FORBID={
  BY:[[51.5,23.6],[52.1,23.2],[52.7,23.9],[53.9,23.5],[54.3,25.5],[55.2,26.6],[55.7,28.2],[56.1,28.7],[55.6,30.9],[54.8,30.8],[54.2,31.8],[53.8,32.7],[53.2,32.5],[53.1,31.4],[52.1,31.8],[51.5,30.6],[51.3,30.2],[51.5,29.2],[51.4,27.8],[51.6,26.0],[51.9,25.0],[51.6,24.0]],
  RU:[[70,31],[72,60],[42,60],[43.4,39.9],[45.2,37.3],[46.1,38.2],[47.3,38.3],[49.0,40.1],[50.0,37.6],[50.4,35.6],[51.2,35.4],[51.6,34.2],[52.3,33.8],[52.3,31.8],[53.1,31.4],[53.2,32.5],[53.8,32.7],[54.2,31.8],[54.8,30.8],[55.6,30.9],[56.1,28.7],[56.4,28.2],[57.5,27.8],[58.0,27.5],[59.4,28.0],[60.5,27.8],[61.4,29.6],[62.9,31.5],[64.5,29.6],[66.0,29.9],[68.4,28.4],[69.7,30.0]],
  RUK:[[54.33,19.6],[54.36,22.79],[54.97,22.84],[55.08,22.0],[55.29,21.27],[55.2,20.5],[54.95,19.95],[54.6,19.6]],
  UA:[[51.5,23.6],[51.6,24.0],[51.9,25.0],[51.6,26.0],[51.4,27.8],[51.5,29.2],[51.3,30.2],[51.5,30.6],[52.1,31.8],[52.3,31.8],[52.3,33.8],[51.6,34.2],[51.2,35.4],[50.4,35.6],[50.0,37.6],[49.0,40.1],[47.3,38.3],[46.1,38.2],[45.2,36.6],[44.4,33.4],[45.4,29.7],[46.4,30.0],[47.2,29.1],[48.3,27.5],[48.0,26.6],[47.7,25.0],[47.95,23.2],[48.4,22.2],[49.0,22.6],[50.4,24.0]]};
function inPoly(R,lat,lon){let c=false;for(let i=0,j=R.length-1;i<R.length;j=i++){const a=R[i],b=R[j];if(((a[0]>lat)!==(b[0]>lat))&&lon<(b[1]-a[1])*(lat-a[0])/(b[0]-a[0])+a[1])c=!c}return c}
/* Offizielles Sperrgebiet Gordon Bennett 2026 (Ostgrenze entlang Strassen, Kaliningrad): Zeilenraster 0,05° mit rund 11 km Sicherheitsabstand, aus nofly.json */
let NOFLY=null;function setNoFly(j){NOFLY=j&&j.rows?j:null}
function inNoFly(lat,lon,buf){if(!NOFLY)return false;const d=NOFLY.d,b=buf!=null?buf:(NOFLY.bufKm||10),n=Math.ceil(b/111/d),ext=b/111/Math.max(0.2,Math.cos(lat*Math.PI/180)),r0=Math.round((lat-NOFLY.lat0)/d);
  for(let r=r0-n;r<=r0+n;r++){const row=NOFLY.rows[r];if(!row)continue;for(const iv of row)if(lon>=iv[0]-ext&&lon<=iv[1]+ext)return true}return false}
/* list: gesperrte Gebiete; buf: Abstand zum Sperrgebiet in km; walls: zusätzliche gesperrte Kästen [lat0,lat1,lon0,lon1] für Umfahrungs-Taktiken */
function forbidden(lat,lon,list,buf,walls){if(walls)for(const w of walls)if(lat>=w[0]&&lat<=w[1]&&lon>=w[2]&&lon<=w[3])return'W';if(!list||!list.length)return null;if(NOFLY&&list.includes('GB'))return inNoFly(lat,lon,buf)?'GB':null;for(const k of list){if(FORBID[k]&&inPoly(FORBID[k],lat,lon))return k;if(k==='RU'&&inPoly(FORBID.RUK,lat,lon))return k}return null}
function rho(ft){const h=Math.min(ft,36000)*FT,T=288.15-0.0065*h,p=101325*Math.pow(T/288.15,5.2559);return p/(287.05*T)}
function tier(v){for(const s of SIZES)if(v<=s*1.05)return s;return 1000}
/* tot = Leermasse (Hülle, Netz, Korb, Ausrüstung), mtow = max. Startmasse – aus dem gewählten Ballon, sonst aus der Grössentabelle */
function fixMass(s){const k=tier(s.volume);return(s.tot>0?+s.tot:TOT[k])+s.crew*77+10}
function maxBallast(s){const k=tier(s.volume);return Math.max(0,Math.round((s.mtow>0?+s.mtow:MAXM[k])-fixMass(s)))}
function mass0(s){return fixMass(s)+Math.min(s.ballastKg,maxBallast(s))}
function carry(ft,s){return 0.93*s.volume*rho(ft)}
function rateK(s){const fix=fixMass(s),full=fix+maxBallast(s),end=fix+Math.min(s.reserveKg,maxBallast(s));return end<full?Math.log(full/end)/Math.max(12,s.lowH):0}
function ceilFt(M,s){const r=M/(0.93*s.volume*1.225);if(r>=1)return 0;return Math.min(36000,(1-Math.pow(r,1/4.2559))*288.15/0.0065/FT)}
const GLEV=[1800,3000,5000,7500,10000,13000,16000];
/* Hochgebirge als Landeort meiden (statt fester Höhengrenze): hoch gelegen (ab 1800 m) oder schroff (höchster Punkt im Umkreis
   mind. 900 m über dem Landeort, ab 700 m Lage). Solche Landungen zählen nur halb – die Rechnung nimmt sie nur, wenn es nichts Besseres gibt. */
const MTN_F=0.5;
function hiMtn(a,b){const e=B.elev?B.elev(a,b):null;if(e==null)return false;if(e>=1800)return true;const m=B.terrMax?B.terrMax(a,b):null;return m!=null&&e>=700&&m-e>=900}
const landVal=(d,a,b)=>hiMtn(a,b)?d*MTN_F:d;

/* Gasfahrt: Strahlsuche über die Fahrhöhe (Entscheid alle 3 h, Steigen nur bei Tag oder direkt nach dem Start, höchstens 3000 ft je Entscheid).
   Ballast: Dauerverbrauch M·k je Stunde, Steigen kostet sofort M−carry(Höhe). Landung: bei Tag (Sonne > 3°), an Land, nicht im Hochgebirge,
   mit Reserve; nach einer Meeresstrecke mit mindestens seaReserveH Stunden Ballast übrig. Ergebnis = weiteste gültige Landung. */
/* Gasballon unverändert: ohne das feine Alpen-Raster (B.DEM.noAlp) */
function gasSim(F,lat0,lon0,t0,s0,opt){const na=B.DEM&&B.DEM.noAlp;if(B.DEM)B.DEM.noAlp=1;try{return gasSim0(F,lat0,lon0,t0,s0,opt)}finally{if(B.DEM)B.DEM.noAlp=na}}
function gasSim0(F,lat0,lon0,t0,s0,opt){
  const s=Object.assign({},GAS0,s0),k=rateK(s),Mend=fixMass(s)+s.reserveKg,dt=1800,K=(opt&&opt.K)||70,maxFt=Math.min(s.maxFt,GLEV[GLEV.length-1]);
  const tEnd=Math.min(t0+s.maxH*3600000,F.tv1);const levels=GLEV.filter(f=>f<=maxFt);
  const elevAt=(a,b)=>{const e=B.elev?B.elev(a,b):null;return e==null?0:e};
  const sF=opt&&opt.startFt?levels.reduce((a,b)=>Math.abs(b-opt.startFt)<Math.abs(a-opt.startFt)?b:a,levels[0]):levels[0];
  const root0={lat:lat0,lon:lon0,ft:sF,M:mass0(s),t:t0,par:null,sea:0,seaSeen:false,best:null,d:0};
  let beam=[root0],bestAll=null,steps=0;const nStep=Math.floor((tEnd-t0)/1000/dt);
  for(let i=0;i<nStep;i++){
    const decide=i%6===0,next=[];
    for(const n of beam){
      const day=sunElev(n.lat,n.lon,n.t)>0,opts=decide?levels.filter(f=>f<=n.ft||((day||i===0)&&f<=n.ft+3000)):[n.ft];
      for(const ft of opts){
        let M=n.M;const z=ft*FT;
        if(ft>n.ft&&ft>1800){const c=carry(ft,s);if(M>c)M=c}
        M*=Math.exp(-k*dt/3600);
        /* Sonnenuntergang: das Gas kühlt ab, der Ballon verliert seine Überhitzung – Ballast in % der Masse */
        if(s.sunsetPct&&sunElev(n.lat,n.lon,n.t)>0&&sunElev(n.lat,n.lon,n.t+dt*1000)<=0)M-=M*s.sunsetPct/100;
        if(M<=Mend)continue;
        const t=n.t,w1=B.windCol?(n.wc||(n.wc=B.windCol(F,n.lat,n.lon,t)))(z):B.windF(F,n.lat,n.lon,z,t),m=B.advance(n.lat,n.lon,w1[0],w1[1],dt/2),w2=B.windF(F,m[0],m[1],z,t+dt*500),p=B.advance(n.lat,n.lon,w2[0],w2[1],dt);
        if(B.fieldOutside(F,p[0],p[1]))continue;
        if((s.forbid||s.walls)&&forbidden(p[0],p[1],s.forbid,s.nfBuf,s.walls))continue;
        if(opt&&opt.cloud&&((B.cloudCol?B.cloudBlockC(n.cc||(n.cc=B.cloudCol(F,n.lat,n.lon,t)),i===0?null:n.ft*FT,z,opt.cloud):B.cloudBlock(F,n.lat,n.lon,i===0?null:n.ft*FT,z,t,opt.cloud))||B.cloudF(F,p[0],p[1],z,t+dt*1000)>=opt.cloud.cov))continue;
        const g=elevAt(p[0],p[1]);if(z<g+300)continue;
        if(opt&&opt.idx){const h=B.zoneHit(opt.idx,p[0],p[1],z-60,z+60,g||200,1);if(h.hard)continue}
        const land=isLand(p[0],p[1]),c={lat:p[0],lon:p[1],ft,M,t:t+dt*1000,par:n,sea:n.sea+(land===false?0.5:0),seaSeen:n.seaSeen||land===false,best:n.best,d:B.dist(lat0,lon0,p[0],p[1])};
        /* Landemöglichkeit an diesem Punkt? */
        const hrs=c.t-t0,left=k>0?Math.log(c.M/Mend)/k:0;
        if(land===true&&hrs>=3*3600000&&sunElev(c.lat,c.lon,c.t)>-6&&(!c.seaSeen||left>=s.seaReserveH)){const v=landVal(c.d,c.lat,c.lon);if(!c.best||v>c.best.v)c.best={lat:c.lat,lon:c.lon,t:c.t,d:c.d,v,mtn:v<c.d,M:c.M,left,node:c}}
        next.push(c);
      }
    }
    if(!next.length)break;steps++;
    const buck=new Map();
    const pot=opt&&opt.pot;
    for(const c of next){const key=Math.round(c.lat*2)+'|'+Math.round(c.lon*2)+'|'+c.ft,o=buck.get(key);const pv=pot?pot.at(c.lat,c.lon,c.t):NaN;
      const bh=(k>0?Math.log(c.M/Mend)/k:0)*2,sc=(pv===pv?Math.max(pv,c.best?c.best.v:0):c.d+(c.best?c.best.v*0.3:0))+bh;c.sc=sc;c.sg=c.d+(c.best?c.best.v*0.3:0)+bh;if(!o||sc+c.sg>o.sc+o.sg)buck.set(key,c)}
    beam=B.diversePick([...buck.values()],K,c=>c.sc,c=>c.ft+'|'+Math.floor(B.bearing(lat0,lon0,c.lat,c.lon)/45),pot?c=>c.sg:null);
    for(const c of beam)if(c.best&&(!bestAll||c.best.v>bestAll.v))bestAll=c.best;
  }
  if(!bestAll)return{ok:false,why:'keine Landung an Land zwischen bürgerlicher Morgen- und Abenddämmerung gefunden',t0};
  const path=[];for(let n=bestAll.node;n;n=n.par)path.push({lat:n.lat,lon:n.lon,alt:n.ft*FT,ft:n.ft,t:n.t,sea:isLand(n.lat,n.lon)===false,M:n.M});path.reverse();
  let seaH=0,maxSea=0,cur=0;for(const p of path){if(p.sea){cur+=0.5;seaH+=0.5;maxSea=Math.max(maxSea,cur)}else cur=0}
  const used=mass0(s)-bestAll.M;
  return{ok:true,t0,land:{lat:bestAll.lat,lon:bestAll.lon,t:bestAll.t},mtn:!!bestAll.mtn,dist:B.distG?B.distG(lat0,lon0,bestAll.lat,bestAll.lon):bestAll.d,dur:bestAll.t-t0,leftH:bestAll.left,ballastUsed:used,ballastLeft:bestAll.M-fixMass(s),seaH,maxSea,path,maxFt:Math.max.apply(null,path.map(p=>p.ft))};
}

/* R-05: Strahl nur aus geländegeprüften Fahrten. pick() wählt aus den Fachbesten; wer gewählt ist, wird geprüft (ok einmal je Fahrt gemerkt);
   scheitert eine, ersetzt sie die nächstbeste ihres Fachs (ungeprüft, sie wird in der nächsten Runde geprüft), dann wird neu gewählt. */
function pickOk(buck,next,K2,ok,cmp,scr,pick){const keyOf=new Map();next.forEach((c,j)=>keyOf.set(c,K2[j]));
  for(let it=0;it<30;it++){const beam=pick();let bad=0;
    for(const c of beam){if(c._ok==null)c._ok=!!ok(c);if(c._ok)continue;bad++;const key=keyOf.get(c);
      const rest=next.filter((q,j)=>K2[j]===key&&q._ok!==false).sort(cmp);if(rest.length){scr(rest[0]);buck.set(key,rest[0])}else buck.delete(key)}
    if(!bad)return beam}
  return pick().filter(c=>(c._ok==null?(c._ok=!!ok(c)):c._ok))}

/* G-R-03: Abschnitt n → (lat,lon) auf Zielhöhe a gegen die Gelände-Hülle + clr, strenge Schranke über alle berührten Rasterzellen (B.segEnv).
   Höhe: beim Steigen linear von n.alt nach a, beim Sinken a. Ohne einzelnes Raster (Rasterrand, Lücke): dicht abtasten (halbe Rasterweite) mit terr. */
function segTerrOk(n,a,lat,lon,clr,terr){const lo=Math.min(a,n.alt),ub=B.envBound?B.envBound(n.lat,n.lon,lat,lon):null;if(ub!=null&&lo>=ub+clr)return true;
  const al=f=>Math.min(a,n.alt+(a-n.alt)*f);
  const r=B.segEnv?B.segEnv(n.lat,n.lon,lat,lon,(T,M,f0)=>al(f0)>=T+clr):null;if(r!=null)return r;
  return !B.segSamples(n.lat,n.lon,lat,lon).concat([[lat,lon,1]]).some(s=>{const h=terr(s[0],s[1]);return h==null||al(s[2])<h+clr})}

/* G2-06: Meldung, wenn in der Luft schon der erste Schritt an Gelände-Hülle + Abstand scheitert */
function airWhy(T,h,clr){return'In der Luft: kein Weg mit Gelände-Hülle + Abstand ab der aktuellen Höhe '+Math.round(h)+' m'+(T!=null?' (Hülle hier '+Math.round(T)+' m + '+clr+' m)':'')+' – die Geländeprüfung gilt ab dem ersten Schritt; höher steigen oder Grenzen prüfen'}
/* ---------- Heissluft-Weitfahrt: Strahlsuche über Fahrhöhe (Entscheid alle 30 min), Landung bei Tag an Land ---------- */
/* G2-01: zweiter Lauf mit Startphasen-Erleichterung (Klassen b/c), Ergebnis dann «nicht beurteilbar» (nb, ok=false) – siehe B.simulate */
function longSim(F,lat0,lon0,elev0,t0,o){const r=longSim0(F,lat0,lon0,elev0,t0,o,false);if(r.ok&&B.spFinish&&r.SP)return B.spFinish(r,r,r.SP);if(r.ok||!r.SP||!r.SP.fail||!B.nbMark){delete r._best;return r}const q=longSim0(F,lat0,lon0,elev0,t0,o,true);
  if(!q.ok){delete q._best;return B.relaxNo(r,q)}return B.spFinish(q,r,q.SP)}
function longSim0(F,lat0,lon0,elev0,t0,o,relax){
  const dt=600,K=o.K||90,tEnd=Math.min(t0+o.maxH*3600000,o.tLand,F.tv1+1800000),alts=[];for(let a=600;a<=o.maxAlt;a+=300)alts.push(a);
  /* E4: ohne Gelände keine Annahme (früher 1300 m) – der Punkt gilt als nicht fahrbar, Meldung «Geländedaten fehlen» */
  let noD=0;const terr=(a,b)=>{const g=B.terrMax?B.terrMax(a,b):null;const v=g==null?(B.DEM&&B.DEM.grids.length?B.elev(a,b):null):g;if(v==null)noD++;return v};
  const root0={lat:lat0,lon:lon0,alt:elev0,t:t0,par:null,d:0,wn:null,fuel:o.fuel?o.fuel.L:null};let beam=[root0],best=null,d0=false;
  const SPw=B.startCfg?B.startCfg({lat:lat0,lon:lon0,elev:elev0,clr:o.clr,t0},elev0,o.climb):null;if(SPw)SPw.relax=!!relax;
  const N=Math.floor((tEnd-t0)/1000/dt);
  for(let i=0;i<N;i++){const next=[];
    for(const n of beam){const opts=i%3===0?alts:[n.alt];
      for(const a0 of opts){const g0=terr(n.lat,n.lon),a=Math.max(a0,i===0?a0:0);if(g0==null||(i>0||o.air)&&a<g0+o.clr)continue;
        if(o.shear&&a!==n.alt){const sf=n.sf||(n.sf=B.shearFn(F,n.lat,n.lon,n.t,Math.min(elev0,600),o.maxAlt));if(sf(i===0?elev0+50:n.alt,i===0?Math.max(elev0+150,Math.min(a,elev0+900)):a)>o.shear)continue}
        const z=i===0?Math.max(elev0+150,Math.min(a,elev0+900)):a,t=n.t;let p,sx=null;
        /* G2-04: erster Schritt ab dem Boden in Teilschritten mit dem Wind der erreichten Höhe, Startphasen-Regel je Teilstück (B.startStep) */
        if(i===0&&!o.air&&B.startStep){const st=B.startStep(F,SPw,n,a,dt,'max');if(!st||st.out)continue;p=[st.lat,st.lon];sx=st.sx}
        else{const w1=B.windCol?(n.wc||(n.wc=B.windCol(F,n.lat,n.lon,t)))(z):B.windF(F,n.lat,n.lon,z,t),m=B.advance(n.lat,n.lon,w1[0],w1[1],dt/2),w2=B.windF(F,m[0],m[1],z,t+dt*500);p=B.advance(n.lat,n.lon,w2[0],w2[1],dt)}
        if(B.fieldOutside(F,p[0],p[1]))continue;
        if(o.inside&&!o.inside(p[0],p[1]))continue;
        if(o.cloud&&((B.cloudCol?B.cloudBlockC(n.cc||(n.cc=B.cloudCol(F,n.lat,n.lon,t)),i===0?elev0:n.alt,a,o.cloud):B.cloudBlock(F,n.lat,n.lon,i===0?elev0:n.alt,a,t,o.cloud))||B.cloudF(F,p[0],p[1],a,t+dt*1000)>=o.cloud.cov))continue;
        const g=terr(p[0],p[1]);if(g==null||(i>0||o.air)&&a<g+o.clr)continue;
        /* G-R-06: erster Schritt ab dem Boden mit der Startphasen-Regel (B.startPhase, wie in der Alpenrechnung); o.air = Start in der Luft (Fortsetzung) */
        if(i===0&&!o.air&&B.startPhase&&!B.startStep){if(!B.startPhase(SPw,n,a,p[0],p[1],dt,'max'))continue;sx=SPw.cur}
        let wn=n.wn;if(o.idx){const h=B.zoneHit(o.idx,p[0],p[1],a-100,a+100,B.elev(p[0],p[1])||400,2);if(h.hard)continue;if(h.warn.length)wn=(wn||[]).concat(h.warn.map(x=>x.n)).filter((x,i,A)=>A.indexOf(x)===i)}
        /* Höhe kostet Gas: Verbrauch je Schritt aus Lufttemperatur und Höhe (Eco-Physik, an eurer Referenzfahrt geeicht) plus 1 l je 100 m Steigen */
        let fuel=null;if(o.fuel){const T=o.fuel.T(z,p[0],p[1],t),lh=o.fuel.rate(T,z);if(lh==null)continue;fuel=n.fuel-lh*dt/3600-Math.max(0,z-(i===0?elev0:n.alt))/100;if(fuel<o.fuel.res)continue}
        next.push({lat:p[0],lon:p[1],alt:i===0?a:a,t:t+dt*1000,par:n,d:o.o0?B.dist(o.o0[0],o.o0[1],p[0],p[1]):B.dist(lat0,lon0,p[0],p[1]),wn,g,fuel,i,sx,cr:n.cr||(B.coarseRough&&B.coarseRough(p[0],p[1])?{d:B.dist(lat0,lon0,p[0],p[1])}:null)})}}
    if(!next.length){if(i===0)d0=true;break}
    /* R-05: Gelände zwischen den Rechenpunkten (Abstand eine Rasterweite, höchstens 2 km; grobe Vorprüfung mit Blockmaxima). Höhe dort: beim Steigen linear
       von der alten zur neuen Höhe (der Ballon braucht Zeit zum Steigen), beim Sinken die neue Höhe. Geprüft werden nur die Fahrten,
       die in den Strahl kommen (pickOk); scheitert eine, rückt die nächstbeste desselben Fachs nach – weniger Rechenzeit, jede Fahrt im Strahl ist geprüft. */
    /* G2-06: in der Luft (o.air) gilt die volle Prüfung schon im ersten Schritt; nur ab dem Boden die Startphasen-Regel */
    const segOk=c=>(c.i===0&&!o.air)||!B.segSamples||segTerrOk(c.par,c.alt,c.lat,c.lon,o.clr,terr);
    const buck=new Map(),K2=next.map(c=>Math.round(c.lat*10)+'|'+Math.round(c.lon*7)+'|'+c.alt);next.forEach((c,j)=>{const q=buck.get(K2[j]);if(!q||c.d>q.d)buck.set(K2[j],c)});
    const pot=o.pot,scr=c=>{const pv=pot?pot.at(c.lat,c.lon,c.t):NaN,w3=(c.wn?c.wn.length:0)*3;c.sc=(pv===pv?Math.max(pv,c.d):c.d)-w3;c.sg=c.d-w3};for(const c of buck.values())scr(c);
    beam=pickOk(buck,next,K2,segOk,(x,y)=>y.d-x.d,scr,()=>B.diversePick([...buck.values()],K,c=>c.sc,c=>Math.round(c.alt/600)+'|'+Math.floor(B.bearing(lat0,lon0,c.lat,c.lon)/45),pot?c=>c.sg:null));
    if(!beam.length){if(i===0)d0=true;break}
    for(const c of beam){const dur=c.t-t0;if(dur<1800000)continue;
      if(isLand(c.lat,c.lon)!==false&&(o.sunBuf==null||(!nearSea(c.lat,c.lon)&&c.t<=B.sunTimes(c.t,c.lat,c.lon).set-o.sunBuf*60000))){c.v=landVal(c.d,c.lat,c.lon);if(!best||(!!best.cr===!!c.cr?c.v>best.v:best.cr))best=c}}/* G2-02: Wege nur durch feines oder flaches Gelände gehen vor */
  }
  if(!best)return{ok:false,t0,SP:SPw,why:o.air&&d0?airWhy(terr(lat0,lon0),elev0,o.clr):SPw&&SPw.fail&&d0?B.startWhy(SPw):(noD||SPw&&SPw.nodem)&&B.demWhy?B.demWhy(SPw&&SPw.nodem?SPw:null):'keine Landung an Land gefunden'};
  const path=[];for(let n=best;n;n=n.par)path.push({lat:n.lat,lon:n.lon,alt:n.alt,t:n.t,wn:n.wn,fuel:n.fuel});path.reverse();
  const at=h=>{let q=null;for(const p of path)if(p.t-t0<=h*3600000)q=p;return q?B.dist(lat0,lon0,q.lat,q.lon):0};
  if(best.cr){/* G2-02: nur grobes Gelände im Gebirge – nicht beurteilbar */const q={ok:false,t0,path,end:path[path.length-1],dist:B.distG?B.distG(lat0,lon0,best.lat,best.lon):best.d,dur:best.t-t0,warns:best.wn||[],maxAlt:Math.max.apply(null,path.map(p=>p.alt)),nb:{cls:'g',d:best.cr.d,T:NaN,M:NaN,al:NaN,h:NaN,rate:NaN,climb:SPw?SPw.climb:3}};q.why=B.nbText(q.nb);return q}
  return{ok:true,t0,path,end:path[path.length-1],fuelLeft:best.fuel,mtn:best.v<best.d,dist:B.distG?B.distG(lat0,lon0,best.lat,best.lon):best.d,dur:best.t-t0,d6:at(6),d8:at(8),warns:best.wn||[],maxAlt:Math.max.apply(null,path.map(p=>p.alt)),SP:SPw,nbx:B.nbWorst?B.nbWorst(best):null,_best:best};
}

/* Vorausschau-Felder je Startort: Gasballon (Landung an Land, Sonne höher als −6°: von der bürgerlichen Morgen- bis zur bürgerlichen Abenddämmerung) und Heissluft-Weitfahrt (Landung an Land vor Sonnenuntergang) */
function gasPot(F,lat0,lon0,t0,t1,s,maxFt){const na=B.DEM&&B.DEM.noAlp;if(B.DEM)B.DEM.noAlp=1;try{return gasPot0(F,lat0,lon0,t0,t1,s,maxFt)}finally{if(B.DEM)B.DEM.noAlp=na}}
function gasPot0(F,lat0,lon0,t0,t1,s,maxFt){const levels=GLEV.filter(f=>f<=(maxFt||16000)).map(f=>f*FT),fb=s&&s.forbid,wl=s&&s.walls,nb=s&&s.nfBuf;
  return B.potential(F,{t0,t1,dtH:1,res:0.5,levels,block:(fb&&fb.length)||wl?(a,b)=>!!forbidden(a,b,fb,nb,wl):null,ground:(a,b)=>(B.elev?B.elev(a,b)||0:0)+300,
    term:(a,b,t)=>{if(isLand(a,b)===false||sunElev(a,b,t)<=-6)return NaN;return landVal(B.dist(lat0,lon0,a,b),a,b)}})}
function hotPot(F,lat0,lon0,t0,t1,o){const levels=[];for(let a=600;a<=o.maxAlt;a+=600)levels.push(a);
  return B.potential(F,{t0,t1,dtH:0.5,res:o.res||0.2,levels,block:o.inside?(a,b)=>!o.inside(a,b):null,ground:(a,b)=>{const g=B.terrMax?B.terrMax(a,b):null;return(g==null?(B.elev(a,b)||400):g)+(o.clr||300)},
    term:(a,b,t)=>{if(isLand(a,b)===false||nearSea(a,b)||(o.inside&&!o.inside(a,b)))return NaN;if(o.sunBuf!=null&&t>B.sunTimes(t,a,b).set-o.sunBuf*60000)return NaN;return landVal(B.dist(lat0,lon0,a,b),a,b)}})}
root.FAR={tier,TOT,MAXM,moonIllum,moonAlt,sunElev,moonNight,setLand,isLand,isSea,nearSea,COAST_KM,LAND,GAS0,GLEV,rho,maxBallast,fixMass,mass0,carry,rateK,ceilFt,gasSim,longSim,pickOk,segTerrOk,gasPot,hotPot,hiMtn,forbidden,FORBID,setNoFly,inNoFly,get NOFLY(){return NOFLY}};
})(typeof window!=='undefined'?window:globalThis);
