/* Ballon-Wetter – Reiter „Eco Flight“ (Heissluft): möglichst lange in der Luft und dabei weit, Start Pontarlier.
   Physik: Für das Gleichgewicht braucht die Hülle T_Hülle = T_Luft / (1 − m/(V·ρ_Luft)). Der Brenner ersetzt die Wärme, die durch
   die Hülle verloren geht – proportional zu Hüllenfläche × (T_Hülle − T_Luft). Kalte, dichte Luft (tief, kalte Schicht, Inversion unten)
   braucht die kleinste Temperaturdifferenz und damit am wenigsten Gas. Geeicht am Gasverbrauch eurer Tabelle (M-120, 0 °C auf 2000 m).
   Die Strahlsuche wählt alle 30 min die Fahrhöhe und bewertet: Strecke (km) + Gewicht × Fahrzeit (h). */
(function(){
'use strict';
const W=window.BW,B=window.B,FAR=window.FAR,SET=W.SET,esc=W.esc,$=s=>document.querySelector(s);
const PONT={id:'pontarlier',n:'Pontarlier (F)',lat:46.9035,lon:6.3547,elev0:840};
SET.eco=Object.assign({ball:'M-130',burner:15,pilot:85,pax:'',wk:null,v70:null,o2:false,reserve:15,mode:'days',days:3,date:'',time:'08:00',from:0,to:3,step:60,maxAlt:3000,clr:150,kmh:15,sunBuf:30,lat:PONT.lat,lon:PONT.lon,elev:PONT.elev0,name:PONT.n},SET.eco||{});
if(!SET.eco.v2){Object.assign(SET.eco,{pilot:100,pax:'85',wk:0,v70:8,v2:1})}
/* Referenzfahrt 14.11.2020 (GPX „141120_m_Duration“): Start 06:58 bei Stuttgart, Landung 16:23 bei Pforzheim, 9 h 25 min, 8× V70 leer gefahren,
   Pilot 100 + Copilot 85 kg; Höhe Ø ≈ 345 m MSL (≈ 80–150 m über Grund), Steigen gesamt 4116 m; Luft 8–16,7 °C, Ø 12,7 °C (ERA5), QNH ≈ 1021 hPa. */
const REF0={l:480,h:9.42,T:12.7,z:345,m:734,V:3680,climb:4116,note:'Referenzfahrt 14.11.2020 (GPX): M-130, Single-Brenner, 8× V70, Pilot 100 kg + Copilot 85 kg, 9 h 25 min tief über Grund, 4116 m Steigen gesamt, Ø 12,7 °C – Gas leer'};
if(!SET.eco.ref||!SET.eco.ref.climb)SET.eco.ref=Object.assign({},REF0);SET.eco.ref=Object.assign({},REF0,SET.eco.ref);
/* Eco Race (Reglement 2025): gewertet wird die Luftlinie Start → Landung pro verbrauchtem kg Gas (Volumen/Isolation der Hülle fliessen
   bei der Organisation ein). Nachtfahrt ist Pflichtausrüstung, Höhe bis FL195, ganz Europa. */
if(!SET.eco.v3){Object.assign(SET.eco,{score:'ratio',night:true,maxAlt:5900,launchKg:6,reserve:10,v3:1})}
SET.eco=Object.assign({launchKg:6},SET.eco);SET.eco.score='ratio';SET.eco.night=false;/* nie in die Nacht: Landung vor Sonnenuntergang, dafür Start auch vor Sonnenaufgang */
if(!SET.eco.v5){if(!(SET.eco.from<=-2))SET.eco.from=-3;SET.eco.v5=1}/* einzige Wertung: Luftlinie pro kg Gas */
if(!SET.eco.v4){SET.eco.o2=true;SET.eco.v4=1}/* Reglement: Sauerstoff für alle an Bord */
const ST={};
const EPL=[950,925,900,850,800,700,600,500,400];
const EXTRA=['temperature_2m','temperature_80m','temperature_120m','temperature_180m'].concat(EPL.map(p=>'temperature_'+p+'hPa'));
/* Feld um den Startplatz: ±1,5° Breite, ±2,5° Länge (Eco-Fahrten sind langsam) – halbiert die Abfragelast gegenüber einem grossen Feld */
/* Feld um den Start: Eco Race (lange Strecken) 0,75° bis ±4,5° Breite/±6,75° Länge, sonst 0,5° bis ±1,5°/±2,5° */
const ecoGrid=()=>{const E=SET.eco,big=E.score==='ratio',fine=!(window.claude&&window.claude.use),s=fine?0.5:big?0.75:0.5,ny=fine?8:big?6:3,nx=fine?12:big?9:5,la0=Math.round(E.lat/s)*s,lo0=Math.round(E.lon/s)*s,L=[],O=[];for(let k=-ny;k<=ny;k++)L.push(+(la0+k*s).toFixed(3));for(let k=-nx;k<=nx;k++)O.push(+(lo0+k*s).toFixed(3));return{lats:L,lons:O}};
const LPK=0.51;/* kg Propan je Liter */
const pStd=z=>1013.25*Math.pow(1-2.25577e-5*Math.max(0,z),5.25588);
/* nötige Hüllentemperatur und Differenz (K) für Gleichgewicht */
function need(Tc,z,m,V){const T=Tc+273.15,rho=pStd(z)*100/(287.05*T),x=m/(V*rho);if(x>=0.95)return null;const Te=T/(1-x);return{Te:Te-273.15,dT:Te-T}}
/* Eichung an einer echten Fahrt (Referenzfahrt, in den Eingaben änderbar): mit welchem Faktor geht der Gasvorrat bei dieser Temperatur,
   Höhe und Startmasse genau in der gefahrenen Zeit leer? Ausgangswert: Tabelle Gasverbrauch (M-120, 850 kg, 0 °C auf 2000 m). */
const CLIMB_L=1.0;/* Liter Zusatzgas je 100 m Steigen (Schätzwert, skaliert mit Masse) */
const CAL0=(()=>{const n=need(0,2000,850,3400);return 100*850/1365/(n.dT*Math.pow(3400,2/3))})();
function refHours(C,r){let m=r.m,f=r.l,t=0;const dt=1/60,cph=(r.climb||0)/Math.max(1,r.h)/100*CLIMB_L;while(f>0&&t<48){const n=need(r.T,r.z,m,r.V);if(!n)return t;const lh=C*Math.pow(r.V,2/3)*n.dT+cph*m/850;f-=lh*dt;m-=lh*dt*LPK;t+=dt}return t}
let CAL=CAL0;function calib(){const r=SET.eco.ref;try{CAL=CAL0;if(r.h>0)for(let k=0;k<8;k++){const h=refHours(CAL,r);if(!(h>0))break;CAL*=h/r.h}}catch(e){CAL=CAL0}return CAL}calib();
const rateLh=(Tc,z,m,V)=>{const n=need(Tc,z,m,V);if(!n||n.Te>120)return null;return{lh:CAL*Math.pow(V,2/3)*n.dT,Te:n.Te}};

function setup(){
  const E=SET.eco,b=W.ballOf(E.ball),wk=E.wk==null?(+b.cyl.WK||0):E.wk,v70=E.v70==null?(+b.cyl.VA70||0):E.v70,cW=W.cylOf('WK'),cV=W.cylOf('VA70');
  /* weitere Flaschen («+ Flasche»): E.xc {Typ: Anzahl} */
  let xL=0,xKg=0,xE=0;for(const k in (E.xc||{})){const n=+E.xc[k]||0,c=W.cylOf(k);xL+=n*c.l;xKg+=n*c.kg;xE+=n*c.empty}
  const pax=String(E.pax||'').split(/[;,\s]+/).map(Number).filter(x=>x>0),fuelL=wk*cW.l+v70*cV.l+xL,fuelKg=wk*cW.kg+v70*cV.kg+xKg;
  const o2=E.o2?W.o2Kg(1+pax.length):0,dry=b.env+b.bask+(+E.burner||b.burn)+b.misc+wk*cW.empty+v70*cV.empty+xE+o2,people=(+E.pilot||0)+pax.reduce((a,x)=>a+x,0);
  return{b,wk,v70,pax,fuelL,fuelKg,o2,dry,people,m0:dry+people+fuelKg,resL:fuelL*(+E.reserve||0)/100};
}

/* ---------- Strahlsuche ---------- */
const POTE={};
/* G2-01/07: wie Alpen/Weit – zweiter Lauf mit Startphasen-Erleichterung (Klassen b/c), Ergebnis dann «nicht beurteilbar» (nb, ok=false) */
function ecoSim(F,o){const f0=B.DEM?B.DEM.fcR:null;try{return ecoSim1(F,o)}finally{if(B.DEM)B.DEM.fcR=f0}}
function ecoSim1(F,o){const r=ecoSim0(F,o,false);if(r.ok&&B.spFinish&&r.SP)return B.spFinish(r,r,r.SP);if(r.ok||!r.SP||!r.SP.fail||!B.nbMark){delete r._best;return r}const q=ecoSim0(F,o,true);if(!q.ok){delete q._best;return B.relaxNo(r,q)}return B.spFinish(q,r,q.SP)}
function ecoSim0(F,o,relax){
  const dt=600,K=o.K||90,tEnd=Math.min(o.tLand,F.tv1+1800000,o.t0+18*3600000),alts=[];for(let a=Math.ceil((o.elev+o.clr)/150)*150;a<=o.maxAlt;a+=150)alts.push(a);
  /* E4: ohne Gelände keine Annahme (früher 600 m) – der Punkt gilt als nicht fahrbar, Meldung «Geländedaten fehlen» */
  let noD=0;const terr=(a,b)=>{const g=B.terr4?B.terr4(a,b):null;const v=g==null?B.elev(a,b):g;if(v==null)noD++;return v};
  const root={lat:o.lat,lon:o.lon,alt:o.alt0||o.elev,t:o.t0,par:null,d:0,wn:null,fuel:o.fuelL,m:o.m0,T:null,lh:null};let beam=[root],best=null,d0=false;
  const N=Math.floor((tEnd-o.t0)/1000/dt);let noT=false;const SPe=B.startCfg?B.startCfg({lat:o.lat,lon:o.lon,elev:o.elev,clr:o.clr,t0:o.t0},root.alt,o.climb):null;if(SPe)SPe.relax=!!relax;
  for(let i=0;i<N;i++){const next=[];
    for(const n of beam){const opts=i%3===0?alts:[n.alt];
      for(const a of opts){if(B.DEM)B.DEM.fcR=n.r!=null?n.r:o.ens&&o.ens.length&&B.FCR?B.FCR.R0:null;/* Korridorbreite feines Gelände (core.js FCR) */const g0=terr(n.lat,n.lon);if(g0==null||i>0&&a<g0+o.clr)continue;
        if(o.shear&&a!==n.alt){const sf=n.sf||(n.sf=B.shearFn(F,n.lat,n.lon,n.t,o.elev,o.maxAlt));if(sf(n.alt,a)>o.shear)continue}
        const t=n.t,w1=B.windCol?(n.wc||(n.wc=B.windCol(F,n.lat,n.lon,t)))(a):B.windF(F,n.lat,n.lon,a,t),mid=B.advance(n.lat,n.lon,w1[0],w1[1],dt/2);let p,sx=null;
        /* G2-04: erster Schritt ab dem Boden in Teilschritten mit dem Wind der erreichten Höhe, Startphasen-Regel je Teilstück (B.startStep) */
        if(i===0&&B.startStep){const st=B.startStep(F,SPe,n,a,dt,'max');/* G2-07: Gelände-Hülle wie Alpen/Weit, nicht die vier Eckpunkte */if(!st||st.out)continue;p=[st.lat,st.lon];sx=st.sx}
        else{const w2=B.windF(F,mid[0],mid[1],a,t+dt*500);p=B.advance(n.lat,n.lon,w2[0],w2[1],dt)}
        if(B.fieldOutside(F,p[0],p[1]))continue;
        const es=B.ensStep&&B.DEM&&B.DEM.mt&&B.DEM.mt.size?B.ensStep(o,n,a,dt,p[0],p[1],i===0&&B.startStep&&SPe?{a,climb:SPe.climb}:null):null;if(es)B.DEM.fcR=Math.max(es.r,n.r||0);
        if(o.cloud&&((B.cloudCol?B.cloudBlockC(n.cc||(n.cc=B.cloudCol(F,n.lat,n.lon,t)),i===0?o.elev:n.alt,a,o.cloud):B.cloudBlock(F,n.lat,n.lon,i===0?o.elev:n.alt,a,t,o.cloud))||B.cloudF(F,p[0],p[1],a,t+dt*1000)>=o.cloud.cov))continue;
        const g=terr(p[0],p[1]);if(g==null||i>0&&a<g+o.clr)continue;
        /* G-R-06: erster Schritt ab dem Boden mit der Startphasen-Regel (B.startPhase, Gelände wie im Eco: höchster der vier Eckpunkte) */
        if(i===0&&B.startPhase&&!B.startStep&&!B.startPhase(SPe,n,a,p[0],p[1],dt,'4'))continue;
        const Tc=B.tempF(F,mid[0],mid[1],a,t+dt*500);if(Tc==null){noT=true;continue}
        const r=rateLh(Tc,a,n.m,o.V);if(!r)continue;
        const burn=r.lh*dt/3600+Math.max(0,a-n.alt)/100*CLIMB_L*n.m/850,fuel=n.fuel-burn;if(fuel<o.resL)continue;
        let wn=n.wn;if(o.idx){const h=B.zoneHit(o.idx,p[0],p[1],a-100,a+100,B.elev(p[0],p[1])||400,2,F,t+dt*1000);if(h.hard)continue;if(h.warn.length)wn=(wn||[]).concat(h.warn.map(x=>x.n)).filter((x,k,A)=>A.indexOf(x)===k)}
        const d=B.dist(o.lat,o.lon,p[0],p[1]),hEl=(t+dt*1000-o.t0)/36e5;
        const kg=(o.fuelL-fuel)*LPK+(o.launchKg||0);
        const pv=o.pot?o.pot.at(p[0],p[1],t+dt*1000):NaN,dE=pv===pv?d+0.5*Math.max(0,pv-d):d;
        next.push({lat:p[0],lon:p[1],alt:a,t:t+dt*1000,par:n,d,wn,fuel,kg,m:n.m-burn*LPK,T:Tc,lh:r.lh,Te:r.Te,v:o.lam!=null?dE-o.lam*kg:dE+o.kmh*(hEl+(fuel-o.resL)/r.lh),i,sx,en:es?es.en:null,r:es?es.r:n.r})}}
    if(!next.length){if(i===0)d0=true;break}
    /* R-05: Gelände auch zwischen den Rechenpunkten (Höhe beim Steigen linear von alt nach neu, beim Sinken die neue Höhe; beim Start gilt in 2 km um den
       Startplatz dieselbe Ausnahme wie am Startpunkt). Geprüft werden nur die Fahrten, die in den Strahl kommen (FAR.pickOk). */
    const segOk=c=>{if(B.DEM)B.DEM.fcR=c.r!=null||c.par.r!=null?Math.max(c.r||0,c.par.r||0):null;const n=c.par,a=c.alt,i0=c.i===0;if(!B.segSamples||(i0&&B.startPhase))return true;
      const bad=(h,f,la,lo)=>{const al=i0?a:Math.min(a,n.alt+(a-n.alt)*f);return al<h+o.clr&&!(i0&&a<=o.elev+o.clr+150&&B.dist(o.lat,o.lon,la,lo)<=2)};
      const r=B.segCells4?B.segCells4(n.lat,n.lon,c.lat,c.lon,(h,f,la,lo)=>!bad(h,f,la,lo)):null;if(r!=null)return r;
      return !B.segSamples(n.lat,n.lon,c.lat,c.lon).some(s=>{const h=terr(s[0],s[1]);return h==null||bad(h,s[2],s[0],s[1])})};
    const buck=new Map(),K2=next.map(c=>Math.round(c.lat*12)+'|'+Math.round(c.lon*8)+'|'+c.alt+'|'+Math.round(c.fuel/15));next.forEach((c,j)=>{const q=buck.get(K2[j]);if(!q||c.v>q.v)buck.set(K2[j],c)});
    beam=FAR.pickOk(buck,next,K2,segOk,(x,y)=>y.v-x.v,()=>{},()=>B.diversePick([...buck.values()],K,c=>c.v-(c.wn?c.wn.length:0)*3,c=>Math.round(c.alt/600)+'|'+Math.floor(B.bearing(o.lat,o.lon,c.lat,c.lon)/45)));
    if(!beam.length){if(i===0)d0=true;break}
    for(const c of beam){const dur=c.t-o.t0;if(dur<1800000)continue;const el=B.elev(c.lat,c.lon),sc=o.lam!=null?c.d-o.lam*c.kg:c.d+o.kmh*dur/36e5;
      if(FAR.isLand(c.lat,c.lon)!==false&&(el==null||el<1300)&&(!best||sc>best.sc)&&(o.night||o.sunBuf==null||c.t<=B.sunTimes(c.t,c.lat,c.lon).set-o.sunBuf*60000)){best=c;best.sc=sc}}
  }
  if(!best)return{ok:false,t0:o.t0,SP:SPe,why:noT?'Temperaturfeld fehlt':SPe&&SPe.fail&&d0?B.startWhy(SPe):(noD||SPe&&SPe.nodem)&&B.demWhy?B.demWhy(SPe&&SPe.nodem?SPe:null):'keine Fahrt mit Landung an Land gefunden'};
  const path=[];for(let n=best;n;n=n.par){path.push({lat:n.lat,lon:n.lon,alt:n.alt,t:n.t,T:n.T,lh:n.lh,Te:n.Te,fuel:n.fuel,wn:n.wn});if(n.r!=null)path[path.length-1].fr=n.r}path.reverse();
  const legs=path.slice(1),avg=k=>legs.length?legs.reduce((a,p)=>a+p[k],0)/legs.length:null;
  return{ok:true,t0:o.t0,path,end:path[path.length-1],dist:best.d,dur:best.t-o.t0,score:best.sc,kg:best.kg,kmkg:best.d/Math.max(1,best.kg),warns:best.wn||[],maxAlt:Math.max(...path.map(p=>p.alt)),
    fuelUsed:o.fuelL-best.fuel,fuelLeft:best.fuel,avgT:avg('T'),avgLh:avg('lh'),maxTe:Math.max(...legs.map(p=>p.Te)),byFuel:best.fuel-o.resL<(best.lh||60)*dt/3600*1.5,SP:SPe,nbx:B.nbWorst?B.nbWorst(best):null,_best:best};
}

/* ---------- Ablauf ---------- */
async function field(fd){
  const G=ecoGrid(),k='e'+fd+'|'+G.lats[0]+'|'+G.lons[0];if(ST.F&&ST.Fk===k&&Date.now()-ST.Fat<45*60000)return ST.F;
  ST.F=await window.BWF.grid(G,EPL,true,EXTRA,fd,undefined,'Eco Flight');ST.Fk=k;ST.Fat=Date.now();return ST.F;
}
function starts(){
  const E=SET.eco,now=Date.now(),out=[];
  if(E.mode==='date'&&E.when==null){if(!E.date)throw new Error('Bitte ein Datum eingeben.');const t=B.zinput(E.date,E.time||'08:00',B.zoneAt(E));if(!(t>0))throw new Error('Datum/Startzeit ungültig.');
    if(t<now-3600000)throw new Error('Das Datum liegt in der Vergangenheit – gerechnet wird mit der Prognose.');if(t>now+15.5*864e5)throw new Error('Die Prognose reicht nur rund 16 Tage voraus.');out.push(t);return out}
  for(let d=0;d<E.days;d++){if(W.dayIn&&!W.dayIn(E,d,B.zoneAt(E)))continue;const su=B.sunDay(now,d,E.lat,E.lon,B.zoneAt(E));const FX=W.startFix&&W.startFix(E,d,now,B.zoneAt(E));if(FX){if(FX>now)out.push(FX);continue}for(let t=Math.ceil((su.rise+E.from*36e5)/(15*60000))*15*60000;t<=su.rise+E.to*36e5;t+=E.step*60000)if(t>now)out.push(t)}
  return out;
}
/* feines Gelände entlang grob gerechneter Wege nachladen und einmal neu rechnen (BWF.fineAlong) */
async function runFine(){await run();const F=window.BWF;if(!(F&&F.fineAlong&&ST.res))return;
  /* feines Gelände entlang der Fahrten: Teil der Rechnung, Abbrechen möglich */
  const J=W.jobStart(ST);ST.busy=true;let n=0;try{n=await F.fineAlong(ST.res,t=>{if(J.c)return;ST.msg=t;render()})}catch(e){}
  if(J.c)return;ST.busy=false;if(n)await run();else render()}
/* Ampelstufe einer Eco-Fahrt: Wind/Böen (r.lv, falls gesetzt), sonst nur die Startphase */
const elv=r=>r.lv!=null?r.lv:(r.spWarn?1:0);
async function run(){W.newAct&&W.newAct('eco');
  if(ST.busy)return;ST.busy=true;const JB=W.jobStart(ST),ck=()=>W.jobLive(JB);ST.err='';ST.res=null;ST.sel=null;ST.rp=null;ST.msg='Lade Wind- und Temperaturfeld …';(ck(),render());
  try{
    const E=SET.eco,S=setup(),T=starts();if(!T.length)throw new Error('Keine Startzeit im gewählten Zeitraum.');
    try{if(window.BWF&&window.BWF.ensureDemAround)await window.BWF.ensureDemAround(E.lat,E.lon,t=>{if(!JB.c){ST.msg=t;render()}})}catch(e){}
    const fd=Math.min(16,Math.max(8,Math.ceil((Math.max(...T)-Date.now())/864e5)+2));const F=await field(fd);
    if(!F.tt)throw new Error('Temperaturfeld fehlt in der Antwort.');
    if(window.BWF&&window.BWF.demEast)await window.BWF.demEast();if(window.BWF&&window.BWF.alpAround)await window.BWF.alpAround(E.lat,E.lon);let idx=null;try{const BF=window.BWF;ST.msg='Lade Lufträume …';(ck(),render());await BF.loadAirEU();idx=BF.FG.gas.idx||null;if(BF.airIdxPlus)idx=await BF.airIdxPlus(E.lat,E.lon,idx)}catch(e){}ST.kwIdx=idx;
    const ens=window.BWF&&window.BWF.ensLoad?await window.BWF.ensLoad(window.BWF.WGRID,false,t=>{if(!JB.c){ST.msg=t;render()}}).catch(()=>null):null;/* Modellstreuung → Breite des Gelände-Korridors */
    if(!FAR.LAND.j)throw new Error('Land/Meer-Daten (land.json) nicht geladen – Seite neu öffnen.');
    const res=[];for(let i=0;i<T.length;i++){if(i%2===0){ST.msg='Berechne Start '+(i+1)+' von '+T.length+' …';(ck(),render());await new Promise(r=>setTimeout(r,0))}
      const t0=T[i],su=B.sunTimes(t0,E.lat,E.lon);if(t0<F.tv0||t0>=F.tv1){res.push({ok:false,t0,why:'ausserhalb der Prognose'});continue}
      const O={ens,climb:SET.th&&SET.th.mRateNo,lat:E.lat,lon:E.lon,elev:E.elev,t0,night:!!E.night,tLand:E.night?t0+18*36e5:su.set-(E.sunBuf||30)*60000+20*60000,sunBuf:E.sunBuf,maxAlt:E.maxAlt,clr:E.clr,kmh:E.kmh,V:S.b.vol,m0:S.m0,fuelL:S.fuelL,resL:S.resL,launchKg:+E.launchKg||0,idx,cloud:W.cloudOpt(),shear:W.shearLim(),K:90};
      try{/* Vorausschau gilt nur für dieses Windfeld und diese Einstellungen (31.12.2026: vorher blieb sie nach neuer Prognose oder anderer Höchsthöhe bis zum Neuladen der Seite stehen) */
        if(POTE.F!==F){for(const k of Object.keys(POTE))delete POTE[k];Object.defineProperty(POTE,'F',{value:F,enumerable:false,configurable:true,writable:true})}
        const pk=new Date(t0).toISOString().slice(0,10)+'|'+E.lat+'|'+E.lon+'|'+(E.night?1:0)+'|'+E.maxAlt+'|'+E.clr+'|'+(E.night?'':(E.sunBuf||30));POTE[pk]=POTE[pk]||FAR.hotPot(F,E.lat,E.lon,Math.floor(t0/864e5)*864e5,O.tLand+36e5,{maxAlt:E.maxAlt,clr:E.clr,sunBuf:E.night?null:(E.sunBuf||30)});O.pot=POTE[pk]}catch(_){}
      let r;if(E.score==='ratio'){/* Dinkelbach: maximiere Strecke − λ·kg, λ = bestes km/kg der Vorrunde */
        let lam=0.4;for(let it=0;it<4;it++){const q=ecoSim(F,Object.assign({},O,{lam,K:70}));if(!q.ok){if(!r)r=q;break}if(!r||!r.ok||q.kmkg>r.kmkg)r=q;if(Math.abs(q.kmkg-lam)<0.01)break;lam=q.kmkg}
        if(r&&r.ok)r.score=r.kmkg}
      else r=ecoSim(F,O);
      r.i=i;r.site={id:'eco',n:E.name,lat:E.lat,lon:E.lon,elev0:E.elev};res.push(r)}
    /* Wind und Böen am Start und bis zur Landung (Bodenprognose des Startplatzes; David 29.12.2026) – bisher wertete Eco gar kein Bodenwetter.
       Start: gelb/rot nach den eigenen Grenzwerten. Bis zur Landung: höchstens gelb, weil der Landeort weit weg liegt. */
    if(res.some(r=>r.ok)){ST.msg='Prüfe Wind am Start …';(ck(),render());let S0=null;try{S0=B.parseOM(await W.om(B.urlSurface([{lat:E.lat,lon:E.lon}])))[0]||null}catch(e){if(JB.c)throw e}ck();
      for(const r of res){if(!r.ok)continue;const nt=[],w0=B.windAt(S0,r.t0,SET.th),gs=B.gustSpan(S0,r.t0,(r.end&&r.end.t)||r.t0+r.dur,SET.th,1);let lv=r.spWarn?1:0;
        if(w0&&w0.lv){lv=Math.max(lv,w0.lv);nt.push('Start: '+w0.what+' '+w0.val+' km/h')}if(gs){lv=Math.max(lv,gs.lv);nt.push(gs.txt)}
        r.w0=w0;r.gs=gs;if(nt.length){r.lv=lv;r.notes=nt.concat(r.notes||[])}}}
    ck();ST.res=res;ST.S=S;ST.msg='';
    /* beste Fahrt gleich anzeigen: Karte, Fahrtverlauf, Vertikalprofil mit Wolken und Lufträumen, Wetter unterwegs */
    const okR=res.filter(r=>r.ok).sort((a,b)=>elv(a)-elv(b)||b.score-a.score);ST.sel=okR.length?okR[0].i:null;
  }catch(e){if(JB.c){if(W.jobOf(ST)===JB){ST.msg='';render()}return}ST.err=W.errText?W.errText(e):String(e.message||e)}
  if(JB.c)return;ST.busy=false;render();
  if(ST.sel!=null){const m=$('#e-maptitle');if(m&&m.scrollIntoView)m.scrollIntoView({behavior:'smooth',block:'start'})}
}

/* ---------- Anzeige ---------- */
const f0=x=>Math.round(x),hm=W.hm,fDH=W.fDH,fHM=W.fHM;
function render(){return B.zrun(B.zoneAt(SET.eco),render0)}
function render0(){
  const el=$('#e-head');if(!el)return;const E=SET.eco,S=setup(),fl=W.fleet().map(b=>b.id);
  const num=(k,l,st,u)=>'<label>'+l+'<input type="number" data-eco="'+k+'"'+(u?' data-u="'+u+'"':'')+' step="'+st+'" value="'+(E[k]==null?'':E[k])+'"></label>';
  const Z=window.BWSTEP;
  const s2='<div class="row" style="margin-bottom:6px"><span class="note">Wertung: km Luftlinie pro kg Gas.</span></div>'+W.pickBox('eco')+
    '<div class="row" style="margin:8px 0"><label>Ort<input type="text" data-eco="name" data-str="1" value="'+esc(E.name)+'" style="width:150px"></label>'+num('lat','Breite',0.001)+num('lon','Länge',0.001)+num('elev','Höhe Startplatz',10,'m')+'</div>';
  const s3='<div class="grid2 stepgrid">'+num('maxAlt','Max. Höhe (MSL)',100,'m')+num('reserve','Landereserve Gas (%)',5)+num('sunBuf','Landung vor Sonnenuntergang (min)',5)+'</div>'+
    '<div class="note">Startmasse '+f0(S.m0)+' kg, Gas bis Reserve '+f0(S.fuelL-S.resL)+' l.</div>'+
    '<details class="more"><summary>Weitere Einstellungen</summary><div class="grid2">'+num('from','Start ab Sonnenaufgang (h, − = vorher)',0.5)+num('to','bis Sonnenaufgang (h)',0.5)+num('step','Startzeiten alle (min)',15)+num('clr','Mindesthöhe über Gelände',25,'m')+num('launchKg','Gas für Aufrüsten/Start (kg)',1)+'</div></details>'+
    '<details class="more"><summary>Eichung Gasverbrauch – Faktor '+(CAL/CAL0).toFixed(2)+'</summary><div class="grid2" style="margin-top:6px">'+
      ['l|Gas verbraucht (l)|10','h|Fahrzeit (h)|0.25','T|Ø Lufttemperatur (°C)|0.5','z|Ø Höhe (m MSL)|50','climb|Steigen gesamt (m)|100','m|Startmasse (kg)|5','V|Hülle (m³)|10'].map(x=>{const a=x.split('|');return'<label>'+a[1]+'<input type="number" step="'+a[2]+'" data-ecor="'+a[0]+'" value="'+E.ref[a[0]]+'"></label>'}).join('')+
      '</div><div class="note">Geeicht: '+E.ref.h+' h bis leer.</div></details>';
  const run='<button id="e-run" class="pri"'+(ST.busy?' disabled':'')+'>Eco Flight berechnen</button>'+(ST.busy?W.stopBtn('e-stop'):'');
  let h='<div class="card fl-in">'+(Z?Z.wizard('eco',[['Ballon',Z.load('eco')],['Startplatz',s2],['Eckdaten',s3],['Zeitraum',Z.when('eco')]],run):s2+s3+run)+(window.BWNET&&window.BWNET.flight?window.BWNET.flight(ST.msg,'eco'):'')+(ST.err?W.errBox(ST.err,'#e-run'):'')+'</div>';
  if(ST.res){const ok=ST.res.filter(r=>r.ok&&!r.adjOf).sort((a,b)=>elv(a)-elv(b)||b.score-a.score),bst=ok[0];/* Startphase gelb hinter gleichwertigen */
    const R=E.score==='ratio';
    {const bB=bst,sl=ST.sel!=null?ST.res.find(x=>x.i===ST.sel):null,hs=sl&&sl.ok?sl:bB,isB=hs===bB;h+='<div class="card fl-res fl-hero"><h2>'+(isB?'Beste Fahrt':hs&&hs.adjOf?'Gewählte Fahrt (angepasst)':'Gewählte Fahrt')+' (Wertung: Luftlinie pro kg Gas)</h2>'+(hs?'<div class="hero l'+elv(hs)+' clk" data-ei="'+hs.i+'" tabindex="0" role="button"><div class="big">'+(isB?'':'Gewählte Fahrt: ')+'Start '+fDH(hs.t0)+' – '+(R?hs.kmkg.toFixed(2)+' km/kg · ':'')+f0(hs.dist)+' km in '+hm(hs.dur)+'</div><div class="note">Landung '+fDH(hs.end.t)+' '+esc(window.BWF.placeAt(hs.end.lat,hs.end.lon))+' · verbraucht '+f0(hs.kg)+' kg Gas ('+f0(hs.fuelUsed)+' l'+(R?' + '+E.launchKg+' kg Start':'')+'), Rest '+f0(hs.fuelLeft)+' l · Ø '+f0(hs.avgLh)+' l/h · '+(hs.byFuel?'Ende durch Gasvorrat':E.night?'Ende: beste Landung (Gas reicht weiter)':'Ende durch Tageslicht/Landung')+(hs.warns.length?'<br>Freigabezonen: '+esc(hs.warns.slice(0,3).join(', ')):'')+'</div></div>':'<div class="box l2">Keine mögliche Fahrt.</div>');}
    const okE=ST.res.filter(r=>window.BWF.goodR(r)).sort((a,b)=>b.score-a.score);
    const FLx=window.BWFL,lvE=r=>r.lv!=null?r.lv:(r.spWarn?1:0),SU=setup(),T0=x=>window.BWT?window.BWT(x):x;
    h+='</div><div class="fl-res fl-list">'+window.BWF.top10({all:ST.res,title:'Eco Flight (Luftlinie pro kg Gas)',rankTxt:'meiste km pro kg Gas',rows:okE,attr:r=>'data-ei="'+r.i+'"',
      tab:'eco',cols:window.BWF.rankCols({lk:'eco',t0:r=>r.t0,end:r=>r.end,dist:r=>r.dist,dur:r=>r.dur,go:r=>FLx?FLx.ampel(Object.assign({},r,{notes:(r.notes||[]).concat(r.spWarn?[B.spWarnTxt(r.spWarn)]:[])}),lvE(r)):'',
        site:r=>(r.site&&r.site.n)||E.name||'',gas:r=>{const lv=r.fuelLeft>=SU.resL?0:r.fuelLeft>=0?1:2;return FLx&&FLx.cpop?FLx.cpop(lv,T0('Gas reicht')+': '+T0(['ja','knapp','nein'][lv]),f0(r.fuelLeft)+' l '+T0('übrig')+', '+T0('Reserve')+' '+f0(SU.resL)+' l'+(r.byFuel?', '+T0('Ende durch Gas'):'')):W.lamp(lv)},kmkg:r=>'<b>'+r.kmkg.toFixed(2)+'</b>',
        extra:[{k:'gasused',h:'Gas verbraucht',f:r=>f0(r.kg)+' kg <span class="note">'+f0(r.fuelUsed)+' l</span>'},{k:'gasleft',h:'Gas übrig',f:r=>f0(r.fuelLeft)+' l'},{k:'avglh',h:'Ø Verbrauch',f:r=>r.avgLh>0?f0(r.avgLh)+' l/h':'–'},{k:'endby',h:'Ende durch',f:r=>T0(r.byFuel?'Gas':E.night?'Landung':'Tageslicht/Landung')}]}),
      note:'Landung bis '+E.sunBuf+' min vor Sonnenuntergang, nie in die Nacht. Verbrauch an eurer Referenzfahrt geeicht. Wetterwerte im Reiter «Wetter».'})+'</div>';
  }
  if(ST.err&&ST.res)h+='<div class="box l2 fl-res fl-hero">'+esc(ST.err)+'</div>';
  el.innerHTML=h;el.querySelectorAll('tr[data-ei]').forEach(x=>x.classList.toggle('sel',ST.sel!=null&&+x.dataset.ei===ST.sel));
  if(window.BWFL){const sl=ST.res&&(ST.sel!=null?ST.res.find(x=>x.i===ST.sel):null)||(ST.res||[]).filter(r=>r.ok&&!r.adjOf).sort((a,b)=>elv(a)-elv(b)||b.score-a.score)[0];
    window.BWFL.sync('eco',{res:ST.res,busy:ST.busy,sel:sl&&sl.ok?{lv:sl.lv!=null?sl.lv:(sl.spWarn?1:0),label:(sl.site&&sl.site.n||E.name||'')+', '+fDH(sl.t0),key:'e'+sl.i+'|'+sl.t0,why:window.BWFL.reason(sl,sl.lv!=null?sl.lv:(sl.spWarn?1:0))}:null})}
  if(ST.rp)detail(ST.rp,ST.rp.rpTitle);/* in der Luft neu geplant – bleibt, bis eine Fahrt gewählt oder neu gerechnet wird */
  else if(ST.sel!=null){const r=ST.res&&ST.res[ST.sel];if(r)detail(r)}
}
function detail(r,ttl){return B.zrun(B.zoneOf(r)||B.zoneAt(SET.eco),()=>detail0(r,ttl))}
function detail0(r,ttl){
  const E=SET.eco,BF=window.BWF;if(W.mapE)BF.showPath(W.mapE,r,f0(r.dist)+' km · '+hm(r.dur),r.site);
  const t=$('#e-maptitle');if(t)t.innerHTML='<span class="seltag">'+(ttl?'Neu geplant':'Ausgewählt')+'</span>Eco Flight · Start '+esc(fDH(r.t0))+' · '+hm(r.dur)+' · '+f0(r.dist)+' km';
  const rows=r.path.filter((p,i)=>i===0||i%3===0||i===r.path.length-1);
  const tb='<div class="card"><h2>Gas &amp; Verbrauch über die Fahrt</h2>'+gasSvg(r)+'<details class="more" data-open="ecoTab"'+(W.ST.open.ecoTab?' open':'')+'><summary>Fahrtverlauf (alle 30 min) – Tabelle</summary><div class="tw"><table><tr><th>Zeit</th><th>Ort</th><th>Höhe</th><th>Luft</th><th>Hülle</th><th>Gas l/h</th><th>Gas Rest</th></tr>'+
    rows.map(p=>'<tr><td>'+fDH(p.t)+'</td><td>'+esc(BF.placeTxt(p.lat,p.lon))+'</td><td>'+(window.U&&window.U.unit&&window.U.unit('alt')==='ft'?window.U.fmt('alt',p.alt):f0(p.alt)+' m / '+f0(p.alt/0.3048/100)*100+' ft')+'</td><td>'+(p.T!=null?p.T.toFixed(1)+' °C':'–')+'</td><td>'+(p.Te!=null?f0(p.Te)+' °C':'–')+'</td><td>'+(p.lh!=null?f0(p.lh):'–')+'</td><td>'+(p.fuel!=null?f0(p.fuel)+' l':'–')+'</td></tr>').join('')+'</table></div></details></div>';
  const d=$('#e-detail');if(d){d.innerHTML=tb+'<div id="e-detail2"></div>';BF.routeDetail(BF.asRoute(r,ttl||('Eco Flight · '+fDH(r.t0)+' · '+f0(r.dist)+' km'),'hot',r.site),'#e-detail2')}
}
/* Gasvorrat und Verbrauch als Grafik */
function gasSvg(r){const P=r.path.filter(p=>p.fuel!=null);if(P.length<2)return'';const Wd=Math.max(600,Math.min(940,(window.innerWidth||940)-40)),Hh=210,L=46,R=46,T=22,Bm=26,t0=P[0].t,t1=P[P.length-1].t,X=t=>L+(Wd-L-R)*(t-t0)/Math.max(1,t1-t0);
  const fm=Math.max(...P.map(p=>p.fuel)),lm=Math.max(40,Math.ceil(Math.max(...P.map(p=>p.lh||0))/20)*20),YF=v=>T+(Hh-T-Bm)*(1-v/fm),YL=v=>T+(Hh-T-Bm)*(1-v/lm),res=SET.eco.reserve!=null?+SET.eco.reserve:null;
  let s='<div class="chartx"><svg viewBox="0 0 '+Wd+' '+Hh+'" class="chart" role="img" aria-label="Gasvorrat und Verbrauch">';
  for(let k=0;k<=4;k++){const v=fm*k/4;s+='<line x1="'+L+'" x2="'+(Wd-R)+'" y1="'+YF(v)+'" y2="'+YF(v)+'" stroke="var(--line)" stroke-width=".6"/><text x="'+(L-5)+'" y="'+(YF(v)+4)+'" font-size="10.5" text-anchor="end" fill="#1f77c9">'+Math.round(v)+'</text><text x="'+(Wd-R+5)+'" y="'+(YL(lm*k/4)+4)+'" font-size="10.5" fill="#d9641a">'+Math.round(lm*k/4)+'</text>'}
  s+='<text x="'+L+'" y="13" font-size="11" font-weight="700" fill="#1f77c9">Gas Rest (l)</text><text x="'+(Wd-R)+'" y="13" font-size="11" font-weight="700" text-anchor="end" fill="#d9641a">Verbrauch (l/h)</text>';
  const bw=Math.max(2,(Wd-L-R)/P.length*0.6);P.forEach(p=>{if(p.lh!=null)s+='<rect x="'+(X(p.t)-bw/2)+'" y="'+YL(p.lh)+'" width="'+bw+'" height="'+(Hh-Bm-YL(p.lh))+'" fill="rgba(217,100,26,.35)"><title>'+fDH(p.t)+': '+Math.round(p.lh)+' l/h, Rest '+Math.round(p.fuel)+' l, '+Math.round(p.alt)+' m'+(p.T!=null?', Luft '+p.T.toFixed(1)+' °C':'')+'</title></rect>'});
  s+='<polygon fill="rgba(31,119,201,.12)" points="'+X(t0)+','+(Hh-Bm)+' '+P.map(p=>X(p.t).toFixed(1)+','+YF(p.fuel).toFixed(1)).join(' ')+' '+X(t1)+','+(Hh-Bm)+'"/><polyline fill="none" stroke="#1f77c9" stroke-width="2.6" points="'+P.map(p=>X(p.t).toFixed(1)+','+YF(p.fuel).toFixed(1)).join(' ')+'"/>';
  s+='<text x="'+(X(t1)-4)+'" y="'+(YF(P[P.length-1].fuel)-6)+'" font-size="11" font-weight="700" text-anchor="end" fill="#1f77c9">Landung: '+Math.round(P[P.length-1].fuel)+' l</text>';
  const dur=(t1-t0)/36e5,st=(dur>8?2:dur>4?1:0.5)*36e5;for(let t=Math.ceil(t0/st)*st;t<=t1;t+=st)s+='<text x="'+X(t)+'" y="'+(Hh-8)+'" font-size="10.5" text-anchor="middle" fill="var(--mut)">'+fHM(t)+'</text>';
  {const lg='Blau = Gasvorrat, orange = Verbrauch je Stunde. Balken antippen für Höhe und Temperatur.';return s+'</svg></div>'+(window.IB?IB(lg):'<div class="note">'+lg+'</div>')}}
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset)return;const E=SET.eco;
  if(t.dataset.eco){const k=t.dataset.eco,v=t.dataset.str?t.value:+t.value;if(!t.dataset.str&&v!==v)return;E[k]=v;if(k==='ball'){E.wk=null;E.v70=null;E.xc={}}W.saveSet();render()}
  else if(t.dataset.ecopn||t.dataset.ecopi){const P=String(E.pax||'').split(/[;,\s]+/).map(Number).filter(x=>x>0);
    if(t.dataset.ecopn){const n=Math.max(0,Math.min(8,Math.round(+t.value||0)));while(P.length<n)P.push(80);P.length=n}else{const v=Math.round(+t.value);if(v>0)P[+t.dataset.ecopi]=v}E.pax=P.join(',');W.saveSet();render()}
  else if(t.dataset.ecor){const v=+t.value;if(v!==v||v<=0)return;E.ref[t.dataset.ecor]=v;E.ref.note='eigene Referenzfahrt';calib();W.saveSet();render()}
  else if(t.dataset.ecob){E[t.dataset.ecob]=t.checked;W.saveSet();render()}
  else if(t.dataset.ecom){E.mode=t.dataset.ecom;W.saveSet();render()}});
/* Startzeit der gewählten Fahrt ändern: ganze Eco-Rechnung mit dieser Startzeit (BWF.retimeIn), Rangliste unverändert */
setTimeout(()=>{const F=window.BWF;if(F&&F.RT)F.RT['#e-detail2']={go:async(x,t)=>{await F.retimeIn(ST,x,t,()=>run(),i=>{ST.sel=i},()=>ST.sel);render()},reset:x=>{F.retimeReset(ST,x,i=>{ST.sel=i});render()}}},0);
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;if(t.closest('#e-run'))runFine();else if(t.closest('#e-stop')){W.jobCancel(ST,'eco');render();return}
  if(t.closest('[data-ecolift]')){W.SET.lift.src='eco';W.saveSet()}
  const r=t.closest('[data-ei]');if(r){ST.sel=+r.dataset.ei;ST.rp=null;render();const m=$('#e-maptitle');if(m&&m.scrollIntoView)m.scrollIntoView({behavior:'smooth',block:'start'})}});
function boot(){try{W.mapE=new window.VMap($('#e-map'),{eu:true});if(window.BWKW)window.BWKW.attach(W.mapE,()=>ST.F?{F:ST.F,idx:ST.kwIdx||null,cloud:W.cloudOpt(),shear:W.shearLim(),zMax:SET.eco.maxAlt,maxMin:10*60}:null);W.pkRegister('eco',{map:()=>W.mapE,cur:()=>SET.eco.cust||null,set:(n,lat,lon)=>{const el=B.elev(lat,lon);SET.eco.cust={n,lat,lon};Object.assign(SET.eco,{name:n,lat,lon,elev:el!=null?Math.round(el):SET.eco.elev});ST.res=null;ST.sel=null},del:()=>{SET.eco.cust=null;Object.assign(SET.eco,{name:PONT.n,lat:PONT.lat,lon:PONT.lon,elev:PONT.elev0})},render:()=>{render();try{W.mapE.setOverlay({lines:[],marks:[{lat:SET.eco.lat,lon:SET.eco.lon,label:'Start '+SET.eco.name,color:'#18864b'}]})}catch(e){}}});W.mapE.fit({minLat:SET.eco.lat-1.2,maxLat:SET.eco.lat+1.2,minLon:SET.eco.lon-1.9,maxLon:SET.eco.lon+1.9})}catch(e){}render()}
async function prefetch(){const T=starts();if(!T.length)return;const fd=Math.min(16,Math.max(8,Math.ceil((Math.max(...T)-Date.now())/864e5)+2));await field(fd)}
window.BWE={detail,field,prefetch,run,render,ecoSim,rateLh,need,get CAL(){return CAL},CAL0,refHours,calib,ST,setup,boot};
if(document.readyState!=='loading')setTimeout(boot,0);else document.addEventListener('DOMContentLoaded',boot);
})();
