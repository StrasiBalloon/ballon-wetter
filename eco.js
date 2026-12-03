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
const SITES_E=[{n:'Pontarlier (F)',lat:46.9035,lon:6.3547,elev:840},{n:'Montbéliard-Courcelles (LFSM)',lat:47.4870,lon:6.7906,elev:317}];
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
  const pax=String(E.pax||'').split(/[;,\s]+/).map(Number).filter(x=>x>0),fuelL=wk*cW.l+v70*cV.l,fuelKg=wk*cW.kg+v70*cV.kg;
  const o2=E.o2?W.o2Kg(1+pax.length):0,dry=b.env+b.bask+(+E.burner||b.burn)+b.misc+wk*cW.empty+v70*cV.empty+o2,people=(+E.pilot||0)+pax.reduce((a,x)=>a+x,0);
  return{b,wk,v70,pax,fuelL,fuelKg,o2,dry,people,m0:dry+people+fuelKg,resL:fuelL*(+E.reserve||0)/100};
}

/* ---------- Strahlsuche ---------- */
const POTE={};
function ecoSim(F,o){
  const dt=600,K=o.K||90,tEnd=Math.min(o.tLand,F.tv1+1800000,o.t0+18*3600000),alts=[];for(let a=Math.ceil((o.elev+o.clr)/150)*150;a<=o.maxAlt;a+=150)alts.push(a);
  const terr=(a,b)=>{const g=B.terr4?B.terr4(a,b):null;return g==null?(B.elev(a,b)!=null?B.elev(a,b):600):g};
  const root={lat:o.lat,lon:o.lon,alt:o.elev,t:o.t0,par:null,d:0,wn:null,fuel:o.fuelL,m:o.m0,T:null,lh:null};let beam=[root],best=null;
  const N=Math.floor((tEnd-o.t0)/1000/dt);let noT=false;
  for(let i=0;i<N;i++){const next=[];
    for(const n of beam){const opts=i%3===0?alts:[n.alt];
      for(const a of opts){const g0=terr(n.lat,n.lon);if(a<g0+o.clr&&!(i===0&&a<=o.elev+o.clr+150))continue;
        if(o.shear&&a!==n.alt){const sf=n.sf||(n.sf=B.shearFn(F,n.lat,n.lon,n.t,o.elev,o.maxAlt));if(sf(n.alt,a)>o.shear)continue}
        const t=n.t,w1=B.windF(F,n.lat,n.lon,a,t),mid=B.advance(n.lat,n.lon,w1[0],w1[1],dt/2),w2=B.windF(F,mid[0],mid[1],a,t+dt*500),p=B.advance(n.lat,n.lon,w2[0],w2[1],dt);
        if(B.fieldOutside(F,p[0],p[1]))continue;
        if(o.cloud&&(B.cloudBlock(F,n.lat,n.lon,i===0?o.elev:n.alt,a,t,o.cloud)||B.cloudF(F,p[0],p[1],a,t+dt*1000)>=o.cloud.cov))continue;
        const g=terr(p[0],p[1]);if(a<g+o.clr)continue;
        const Tc=B.tempF(F,mid[0],mid[1],a,t+dt*500);if(Tc==null){noT=true;continue}
        const r=rateLh(Tc,a,n.m,o.V);if(!r)continue;
        const burn=r.lh*dt/3600+Math.max(0,a-n.alt)/100*CLIMB_L*n.m/850,fuel=n.fuel-burn;if(fuel<o.resL)continue;
        let wn=n.wn;if(o.idx){const h=B.zoneHit(o.idx,p[0],p[1],a-100,a+100,B.elev(p[0],p[1])||400,2);if(h.hard)continue;if(h.warn.length)wn=(wn||[]).concat(h.warn.map(x=>x.n)).filter((x,k,A)=>A.indexOf(x)===k)}
        const d=B.dist(o.lat,o.lon,p[0],p[1]),hEl=(t+dt*1000-o.t0)/36e5;
        const kg=(o.fuelL-fuel)*LPK+(o.launchKg||0);
        const pv=o.pot?o.pot.at(p[0],p[1],t+dt*1000):NaN,dE=pv===pv?d+0.5*Math.max(0,pv-d):d;
        next.push({lat:p[0],lon:p[1],alt:a,t:t+dt*1000,par:n,d,wn,fuel,kg,m:n.m-burn*LPK,T:Tc,lh:r.lh,Te:r.Te,v:o.lam!=null?dE-o.lam*kg:dE+o.kmh*(hEl+(fuel-o.resL)/r.lh)})}}
    if(!next.length)break;
    const buck=new Map();for(const c of next){const key=Math.round(c.lat*12)+'|'+Math.round(c.lon*8)+'|'+c.alt+'|'+Math.round(c.fuel/15),q=buck.get(key);if(!q||c.v>q.v)buck.set(key,c)}
    beam=B.diversePick([...buck.values()],K,c=>c.v-(c.wn?c.wn.length:0)*3,c=>Math.round(c.alt/600)+'|'+Math.floor(B.bearing(o.lat,o.lon,c.lat,c.lon)/45));
    for(const c of beam){const dur=c.t-o.t0;if(dur<1800000)continue;const el=B.elev(c.lat,c.lon),sc=o.lam!=null?c.d-o.lam*c.kg:c.d+o.kmh*dur/36e5;
      if(FAR.isLand(c.lat,c.lon)!==false&&(el==null||el<1300)&&(!best||sc>best.sc)&&(o.night||o.sunBuf==null||c.t<=B.sunTimes(c.t,c.lat,c.lon).set-o.sunBuf*60000)){best=c;best.sc=sc}}
  }
  if(!best)return{ok:false,t0:o.t0,why:noT?'Temperaturfeld fehlt':'keine Fahrt mit Landung an Land gefunden'};
  const path=[];for(let n=best;n;n=n.par)path.push({lat:n.lat,lon:n.lon,alt:n.alt,t:n.t,T:n.T,lh:n.lh,Te:n.Te,fuel:n.fuel,wn:n.wn});path.reverse();
  const legs=path.slice(1),avg=k=>legs.length?legs.reduce((a,p)=>a+p[k],0)/legs.length:null;
  return{ok:true,t0:o.t0,path,end:path[path.length-1],dist:best.d,dur:best.t-o.t0,score:best.sc,kg:best.kg,kmkg:best.d/Math.max(1,best.kg),warns:best.wn||[],maxAlt:Math.max(...path.map(p=>p.alt)),
    fuelUsed:o.fuelL-best.fuel,fuelLeft:best.fuel,avgT:avg('T'),avgLh:avg('lh'),maxTe:Math.max(...legs.map(p=>p.Te)),byFuel:best.fuel-o.resL<(best.lh||60)*dt/3600*1.5};
}

/* ---------- Ablauf ---------- */
async function field(fd){
  const G=ecoGrid(),k='e'+fd+'|'+G.lats[0]+'|'+G.lons[0];if(ST.F&&ST.Fk===k&&Date.now()-ST.Fat<45*60000)return ST.F;
  ST.F=await window.BWF.grid(G,EPL,true,EXTRA,fd);ST.Fk=k;ST.Fat=Date.now();return ST.F;
}
function starts(){
  const E=SET.eco,now=Date.now(),out=[];
  if(E.mode==='date'){if(!E.date)throw new Error('Bitte ein Datum eingeben.');const t=new Date(E.date+'T'+(E.time||'08:00')+':00').getTime();if(!(t>0))throw new Error('Datum/Startzeit ungültig.');
    if(t<now-3600000)throw new Error('Das Datum liegt in der Vergangenheit – gerechnet wird mit der Prognose.');if(t>now+15.5*864e5)throw new Error('Die Prognose reicht nur rund 16 Tage voraus.');out.push(t);return out}
  for(let d=0;d<E.days;d++){const su=B.sunTimes(now+d*864e5,E.lat,E.lon);for(let t=Math.ceil((su.rise+E.from*36e5)/(15*60000))*15*60000;t<=su.rise+E.to*36e5;t+=E.step*60000)if(t>now)out.push(t)}
  return out;
}
async function run(){W.newAct&&W.newAct('eco');
  if(ST.busy)return;ST.busy=true;ST.err='';ST.res=null;ST.sel=null;ST.msg='Lade Wind- und Temperaturfeld …';render();
  try{
    const E=SET.eco,S=setup(),T=starts();if(!T.length)throw new Error('Keine Startzeit im gewählten Zeitraum.');
    const fd=Math.min(16,Math.max(8,Math.ceil((Math.max(...T)-Date.now())/864e5)+2));const F=await field(fd);
    if(!F.tt)throw new Error('Temperaturfeld fehlt in der Antwort.');
    let idx=null;try{const BF=window.BWF;ST.msg='Lade Lufträume …';render();await BF.loadAirEU();idx=BF.FG.gas.idx||null}catch(e){}
    if(!FAR.LAND.j)throw new Error('Land/Meer-Daten (land.json) nicht geladen – Seite neu öffnen.');
    const res=[];for(let i=0;i<T.length;i++){if(i%2===0){ST.msg='Berechne Start '+(i+1)+' von '+T.length+' …';render();await new Promise(r=>setTimeout(r,0))}
      const t0=T[i],su=B.sunTimes(t0,E.lat,E.lon);if(t0<F.tv0||t0>=F.tv1){res.push({ok:false,t0,why:'ausserhalb der Prognose'});continue}
      const O={lat:E.lat,lon:E.lon,elev:E.elev,t0,night:!!E.night,tLand:E.night?t0+18*36e5:su.set-(E.sunBuf||30)*60000+20*60000,sunBuf:E.sunBuf,maxAlt:E.maxAlt,clr:E.clr,kmh:E.kmh,V:S.b.vol,m0:S.m0,fuelL:S.fuelL,resL:S.resL,launchKg:+E.launchKg||0,idx,cloud:W.cloudOpt(),shear:W.shearLim(),K:90};
      try{const pk=new Date(t0).toISOString().slice(0,10)+'|'+E.lat+'|'+E.lon+'|'+(E.night?1:0);POTE[pk]=POTE[pk]||FAR.hotPot(F,E.lat,E.lon,Math.floor(t0/864e5)*864e5,O.tLand+36e5,{maxAlt:E.maxAlt,clr:E.clr,sunBuf:E.night?null:(E.sunBuf||30)});O.pot=POTE[pk]}catch(_){}
      let r;if(E.score==='ratio'){/* Dinkelbach: maximiere Strecke − λ·kg, λ = bestes km/kg der Vorrunde */
        let lam=0.4;for(let it=0;it<4;it++){const q=ecoSim(F,Object.assign({},O,{lam,K:70}));if(!q.ok){if(!r)r=q;break}if(!r||!r.ok||q.kmkg>r.kmkg)r=q;if(Math.abs(q.kmkg-lam)<0.01)break;lam=q.kmkg}
        if(r&&r.ok)r.score=r.kmkg}
      else r=ecoSim(F,O);
      r.i=i;r.site={id:'eco',n:E.name,lat:E.lat,lon:E.lon,elev0:E.elev};res.push(r)}
    ST.res=res;ST.S=S;ST.msg='';
    /* beste Fahrt gleich anzeigen: Karte, Fahrtverlauf, Vertikalprofil mit Wolken und Lufträumen, Wetter unterwegs */
    const okR=res.filter(r=>r.ok).sort((a,b)=>b.score-a.score);ST.sel=okR.length?okR[0].i:null;
  }catch(e){ST.err=W.errText?W.errText(e):String(e.message||e)}
  ST.busy=false;render();
  if(ST.sel!=null){const m=$('#e-maptitle');if(m&&m.scrollIntoView)m.scrollIntoView({behavior:'smooth',block:'start'})}
}

/* ---------- Anzeige ---------- */
const f0=x=>Math.round(x),hm=W.hm,fDH=W.fDH;
function render(){
  const el=$('#e-head');if(!el)return;const E=SET.eco,S=setup(),fl=W.FLEET0.map(b=>b.id);
  const num=(k,l,st,u)=>'<label>'+l+'<input type="number" data-eco="'+k+'"'+(u?' data-u="'+u+'"':'')+' step="'+st+'" value="'+(E[k]==null?'':E[k])+'"></label>';
  let h='<div class="card"><h2>Eco Flight – Eingaben</h2>'+
    '<div class="row" style="margin-bottom:6px"><span class="note">Wertung: Luftlinie Start → Landung pro kg verbrauchtes Gas (Eco-Race-Reglement). Start:</span>'+SITES_E.map((s,i)=>'<button data-ecosite="'+i+'">'+esc(s.n)+'</button>').join('')+'</div>'+
    W.pickBox('eco')+
    '<div class="row" style="margin:8px 0"><b>Start:</b> <label>Ort<input type="text" data-eco="name" data-str="1" value="'+esc(E.name)+'" style="width:150px"></label>'+num('lat','Breite',0.001)+num('lon','Länge',0.001)+num('elev','Höhe Startplatz',10,'m')+'</div>'+
    '<div class="box l0" style="margin:6px 0"><b>Ballon und Gewichte</b> (Reiter Tragkraft): '+esc(S.b.id)+', Brenner '+E.burner+' kg, '+S.wk+'× Worthington + '+S.v70+'× V70'+(S.o2?', Sauerstoff':'')+', Pilot '+f0(+E.pilot||0)+' kg'+(S.pax.length?' + '+S.pax.map(f0).join(' / ')+' kg':'')+' · <a href="#lift" data-ecolift="1">ändern im Reiter Tragkraft</a></div>'+
    '<div class="grid2">'+num('reserve','Landereserve Gas (%)',5)+
    num('maxAlt','Höhe max. (MSL)',100,'m')+num('clr','Mindesthöhe über Gelände',25,'m')+num('launchKg','Gas für Aufrüsten/Start (kg)',1)+num('sunBuf','Landung vor Sonnenuntergang (min)',5)+'</div>'+
    '<div class="row" style="margin-top:10px"><b>Wann:</b> <label class="slot"><input type="radio" name="ecomode" data-ecom="days"'+(E.mode!=='date'?' checked':'')+'> Tage voraus</label>'+
    '<label>Tage<select data-eco="days">'+[1,2,3,4,5,6,7].map(x=>'<option'+(x===E.days?' selected':'')+'>'+x+'</option>').join('')+'</select></label>'+num('from','Start ab Sonnenaufgang (h, − = vorher)',0.5)+num('to','bis Sonnenaufgang (h)',0.5)+num('step','alle (min)',15)+
    '<label class="slot"><input type="radio" name="ecomode" data-ecom="date"'+(E.mode==='date'?' checked':'')+'> Datum</label><label>Datum<input type="date" data-eco="date" data-str="1" value="'+esc(E.date||'')+'"></label><label>Startzeit<input type="time" data-eco="time" data-str="1" value="'+esc(E.time||'08:00')+'"></label></div>'+
    '<div class="note">Startmasse '+f0(S.m0)+' kg ('+esc(S.b.id)+', Hülle '+S.b.env+' kg, Korb '+S.b.bask+', Brenner '+E.burner+', Kleinmaterial '+S.b.misc+', '+S.wk+'× Worthington + '+S.v70+'× V70 = '+f0(S.fuelL)+' l Propan'+(S.o2?', Sauerstoff '+S.o2+' kg':'')+', Personen '+f0(S.people)+' kg). Gasvorrat bis zur Reserve '+f0(S.fuelL-S.resL)+' l.</div>'+
    '<details style="margin-top:8px"><summary><b>Eichung Gasverbrauch</b> – Referenzfahrt (Faktor '+(CAL/CAL0).toFixed(2)+' gegenüber Tabelle)</summary><div class="grid2" style="margin-top:6px">'+
      ['l|Gas verbraucht (l)|10','h|Fahrzeit (h)|0.25','T|Ø Lufttemperatur (°C)|0.5','z|Ø Höhe (m MSL)|50','climb|Steigen gesamt (m)|100','m|Startmasse (kg)|5','V|Hülle (m³)|10'].map(x=>{const a=x.split('|');return'<label>'+a[1]+'<input type="number" step="'+a[2]+'" data-ecor="'+a[0]+'" value="'+E.ref[a[0]]+'"></label>'}).join('')+
      '</div><div class="note">'+esc(E.ref.note||'')+'. Das Modell rechnet mit diesen Werten genau '+E.ref.h+' h bis leer; daraus folgt der Verbrauch je Luftschicht für alle Eco-Rechnungen.</div></details>'+
    '<div class="row" style="margin-top:8px"><button id="e-run" class="pri"'+(ST.busy?' disabled':'')+'>Eco Flight berechnen</button><span class="note">'+esc(ST.msg||'')+'</span></div>'+(ST.err?'<div class="box l2">'+esc(ST.err)+'</div>':'')+'</div>';
  if(ST.res){const ok=ST.res.filter(r=>r.ok).sort((a,b)=>b.score-a.score),bst=ok[0];
    const R=E.score==='ratio';
    h+='<div class="card"><h2>Beste Fahrt (Wertung: Luftlinie pro kg Gas)</h2>'+(bst?'<div class="hero l0 clk" data-ei="'+bst.i+'"><div class="big">Start '+fDH(bst.t0)+' – '+(R?bst.kmkg.toFixed(2)+' km/kg · ':'')+f0(bst.dist)+' km in '+hm(bst.dur)+'</div><div class="note">Landung '+fDH(bst.end.t)+' bei '+esc(window.BWF.placeTxt(bst.end.lat,bst.end.lon))+' · verbraucht '+f0(bst.kg)+' kg Gas ('+f0(bst.fuelUsed)+' l'+(R?' + '+E.launchKg+' kg Start':'')+'), Rest '+f0(bst.fuelLeft)+' l · Ø Luft '+bst.avgT.toFixed(1)+' °C, Ø '+f0(bst.avgLh)+' l/h · Hülle max. '+f0(bst.maxTe)+' °C · '+(bst.byFuel?'Ende durch Gasvorrat':E.night?'Ende: beste Landung (Gas reicht weiter)':'Ende durch Tageslicht/Landung')+(bst.warns.length?'<br>Freigabezonen: '+esc(bst.warns.slice(0,3).join(', ')):'')+'</div></div>':'<div class="box l2">Keine mögliche Fahrt.</div>');
    const okE=ST.res.filter(r=>window.BWF.goodR(r)).sort((a,b)=>b.score-a.score);
    h+='</div>'+window.BWF.top10({title:'Eco Flight (Luftlinie pro kg Gas)',rankTxt:'meiste km pro kg Gas',rows:okE,attr:r=>'data-ei="'+r.i+'"',
      cols:[['Start',r=>fDH(r.t0)],['km/kg',r=>'<b>'+r.kmkg.toFixed(2)+'</b>'],['Strecke',r=>'<b>'+f0(r.dist)+' km</b>'],['Gas',r=>f0(r.kg)+' kg'],['Dauer',r=>hm(r.dur)],['Ø Luft',r=>r.avgT.toFixed(1)+' °C'],['Ø Gas',r=>f0(r.avgLh)+' l/h'],['Gas Rest',r=>f0(r.fuelLeft)+' l'],['Landung',r=>fDH(r.end.t)+'<br><span class="note">'+esc(window.BWF.placeTxt(r.end.lat,r.end.lon))+'</span>'],['max. Höhe',r=>Math.round(r.maxAlt)+' m'],['Hinweis',r=>'<span class="note">'+(r.byFuel?'Gas leer':'Tageslicht')+(r.warns.length?' · '+r.warns.length+' Freigabezone(n)':'')+'</span>']],
      note:'Höhe alle 30 min frei gewählt ('+E.clr+' m über dem höchsten Geländepunkt der Umgebung (Raster ≈ 2–7 km) bis '+E.maxAlt+' m), wolkenfrei nach der Wolkenregel, harte Lufträume gemieden, Landung an Land spätestens '+E.sunBuf+' min vor Sonnenuntergang – nie in die Nacht; Start auch vor Sonnenaufgang (Nacht-VFR), wenn das mehr bringt.'+(R?' Eco-Race-Wertung: Luftlinie Start → Landung geteilt durch verbrauchtes Gas in kg (inkl. '+E.launchKg+' kg für Aufrüsten/Start); gesucht mit der Dinkelbach-Methode (Strecke − λ·kg, λ schrittweise = bestes km/kg). Die Korrektur für Volumen und Isolation der Hülle macht die Organisation.':'')+' Gasverbrauch je Schicht aus der Temperatur der Luft dort: kalte, dichte Luft braucht die kleinste Hüllentemperatur und damit am wenigsten Gas. Geeicht an eurer Referenzfahrt (siehe „Eichung Gasverbrauch“), Steigen kostet zusätzlich ≈ '+CLIMB_L+' l je 100 m. Single-Brenner: Leistung reicht für ruhiges Steigen; Steigraten über ≈ 2 m/s nicht einplanen. Windfeld '+(R?'0,75° (≈ 80 km) bis ≈ 500 km':'0,5° (≈ 50 km) bis ≈ 170 km')+' um den Start, Temperatur aus dem Modell (2 m, 80/120/180 m über Grund, Druckflächen 950–400 hPa).'});
  }
  el.innerHTML=h;
  if(ST.sel!=null){const r=ST.res&&ST.res[ST.sel];if(r)detail(r)}
}
function detail(r){
  const E=SET.eco,BF=window.BWF;if(!W.mapE)return;BF.showPath(W.mapE,r,f0(r.dist)+' km · '+hm(r.dur),r.site);
  const t=$('#e-maptitle');if(t)t.innerHTML='<span class="seltag">Ausgewählt</span>Eco Flight · Start '+esc(fDH(r.t0))+' · '+hm(r.dur)+' · '+f0(r.dist)+' km';
  const rows=r.path.filter((p,i)=>i===0||i%3===0||i===r.path.length-1);
  const tb='<div class="card"><h2>Fahrtverlauf (alle 30 min)</h2><div class="tw"><table><tr><th>Zeit</th><th>Ort</th><th>Höhe</th><th>Luft</th><th>Hülle</th><th>Gas l/h</th><th>Gas Rest</th></tr>'+
    rows.map(p=>'<tr><td>'+fDH(p.t)+'</td><td>'+esc(BF.placeTxt(p.lat,p.lon))+'</td><td>'+f0(p.alt)+' m / '+f0(p.alt/0.3048/100)*100+' ft</td><td>'+(p.T!=null?p.T.toFixed(1)+' °C':'–')+'</td><td>'+(p.Te!=null?f0(p.Te)+' °C':'–')+'</td><td>'+(p.lh!=null?f0(p.lh):'–')+'</td><td>'+(p.fuel!=null?f0(p.fuel)+' l':'–')+'</td></tr>').join('')+'</table></div></div>';
  const d=$('#e-detail');if(d){d.innerHTML=tb+'<div id="e-detail2"></div>';BF.routeDetail(BF.asRoute(r,'Eco Flight · '+fDH(r.t0)+' · '+f0(r.dist)+' km','hot',r.site),'#e-detail2')}
}
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset)return;const E=SET.eco;
  if(t.dataset.eco){const k=t.dataset.eco,v=t.dataset.str?t.value:+t.value;if(!t.dataset.str&&v!==v)return;E[k]=v;if(k==='ball'){E.wk=null;E.v70=null}W.saveSet();render()}
  else if(t.dataset.ecopn||t.dataset.ecopi){const P=String(E.pax||'').split(/[;,\s]+/).map(Number).filter(x=>x>0);
    if(t.dataset.ecopn){const n=Math.max(0,Math.min(8,Math.round(+t.value||0)));while(P.length<n)P.push(80);P.length=n}else{const v=Math.round(+t.value);if(v>0)P[+t.dataset.ecopi]=v}E.pax=P.join(',');W.saveSet();render()}
  else if(t.dataset.ecor){const v=+t.value;if(v!==v||v<=0)return;E.ref[t.dataset.ecor]=v;E.ref.note='eigene Referenzfahrt';calib();W.saveSet();render()}
  else if(t.dataset.ecob){E[t.dataset.ecob]=t.checked;W.saveSet();render()}
  else if(t.dataset.ecom){E.mode=t.dataset.ecom;W.saveSet();render()}});
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;if(t.closest('#e-run'))run();
  const es=t.closest('[data-ecosite]');if(es){const s=SITES_E[+es.dataset.ecosite];Object.assign(SET.eco,{name:s.n,lat:s.lat,lon:s.lon,elev:s.elev,cust:null});W.saveSet();render();try{W.mapE.fit({minLat:s.lat-1.2,maxLat:s.lat+1.2,minLon:s.lon-1.9,maxLon:s.lon+1.9})}catch(_){}return}
  if(t.closest('[data-ecolift]')){W.SET.lift.src='eco';W.saveSet()}
  const r=t.closest('[data-ei]');if(r){ST.sel=+r.dataset.ei;render();const m=$('#e-maptitle');if(m&&m.scrollIntoView)m.scrollIntoView({behavior:'smooth',block:'start'})}});
function boot(){try{W.mapE=new window.VMap($('#e-map'),{eu:true});W.pkRegister('eco',{map:()=>W.mapE,cur:()=>SET.eco.cust||null,set:(n,lat,lon)=>{const el=B.elev(lat,lon);SET.eco.cust={n,lat,lon};Object.assign(SET.eco,{name:n,lat,lon,elev:el!=null?Math.round(el):SET.eco.elev});ST.res=null;ST.sel=null},del:()=>{SET.eco.cust=null;Object.assign(SET.eco,{name:SITES_E[0].n,lat:SITES_E[0].lat,lon:SITES_E[0].lon,elev:SITES_E[0].elev})},render:()=>{render();try{W.mapE.setOverlay({lines:[],marks:[{lat:SET.eco.lat,lon:SET.eco.lon,label:'Start '+SET.eco.name,color:'#18864b'}]})}catch(e){}}});W.mapE.fit({minLat:SET.eco.lat-1.2,maxLat:SET.eco.lat+1.2,minLon:SET.eco.lon-1.9,maxLon:SET.eco.lon+1.9})}catch(e){}render()}
async function prefetch(){const T=starts();if(!T.length)return;const fd=Math.min(16,Math.max(8,Math.ceil((Math.max(...T)-Date.now())/864e5)+2));await field(fd)}
window.BWE={prefetch,run,render,ecoSim,rateLh,need,get CAL(){return CAL},CAL0,refHours,calib,ST,setup,boot};
if(document.readyState!=='loading')setTimeout(boot,0);else document.addEventListener('DOMContentLoaded',boot);
})();
