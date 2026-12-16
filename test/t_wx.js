/* Wetterkarte (wxmap.js): Höhen GND–FL200 aus Druckflächen, Tooltip-Werte, Modellwahl nach Abdeckung, meteoblue-Raster, Teilchenfarben.
   Ohne Browser: wxmap.js läuft mit kleinen Attrappen (Seite, Open-Meteo aus test/mock.js, meteoblue-Antworten). Aufruf: node test/t_wx.js */
const fs=require('fs'),path=require('path'),mock=require('./mock.js');
globalThis.window=globalThis;require('../core.js');const B=globalThis.B;
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m)}else console.log('ok  ',m)};const near=(a,b,e)=>a!=null&&Math.abs(a-b)<=e;
const els={};globalThis.document={querySelector:s=>els[s]||null,querySelectorAll:()=>[],addEventListener(){},createElement:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}),width:0,height:0}),visibilityState:'visible'};
try{Object.defineProperty(globalThis,'localStorage',{value:{getItem:()=>null,setItem(){}},configurable:true})}catch(e){}
/* Wind der Attrappe: aus West, Stärke wächst linear mit der Höhe (10 km/h + 1 km/h je 100 m) */
const prof=z=>10+z/100,wind=(la,lo,z)=>({sp:prof(z),dir:270});
const omCalls=[];const om=mock.make(wind,{elev:()=>500});
globalThis.BW={esc:s=>String(s),fDH:ms=>new Date(ms).toISOString().slice(5,16).replace('T',' '),fHM:ms=>new Date(ms).toISOString().slice(11,16),fDay:ms=>new Date(ms).toISOString().slice(5,10),
  om:async u=>{omCalls.push(u);if(/\/data\//.test(u))return{last_run_initialisation_time:Date.UTC(2026,11,11,12)/1000};return om(u)},SET:{},Q:{site:'hasle'},S1:()=>({lat:47.02,lon:7.66}),errText:e=>String(e&&e.message||e)};
require('../wxmap.js');const X=globalThis.BWX,M=X.M;
(async()=>{
M.key='site';
/* 1 Standardatmosphäre und Höhenliste */
ok(near(X.isaH(1013.25),0,0.01)&&near(X.isaH(850),1457,2)&&near(X.isaH(500),5574,3)&&near(X.isaP(X.isaH(700)),700,0.01),'Standardatmosphäre: 850 hPa ≈ 1457 m, 500 hPa ≈ 5574 m, isaP(isaH(p)) = p');
ok(X.HTS.length===21&&X.HTS[0]===0&&X.HTS[20]===20000&&X.hLab(0)==='GND (10 m über Grund)'&&X.hLab(3000)==='3000 ft · 914 m'&&X.hLab(10000)==='FL100 · ≈ 3048 m'&&X.hLab(20000)==='FL200 · ≈ 6096 m','Höhen GND bis FL200 in 1000-ft-Schritten, ft und m beschriftet, ab 7000 ft als Flugfläche');
/* Höhe in ft gewählt: Flugfläche exakt FL × 100 ft, nicht aus gerundeten Metern zurückgerechnet (Meldung David 16.12.2026: «FL090 · ≈ 8'999 ft») */
{const U0=globalThis.U;globalThis.U={unit:k=>k==='alt'?'ft':'m'};const a=X.hLab(9000),b=X.hLab(4000),c=X.hLab(0);globalThis.U=U0;
  ok(a==="FL090 · 9'000 ft"&&b==="4'000 ft"&&c==='GND (10 m über Grund)','Höhe in ft: '+a+' / '+b+' – exakt, keine zurückgerechneten Meter')}
{const L=X.levelsFor(3000,X.PL),L2=X.levelsFor(20000,X.PL);ok(L.includes(925)&&L.includes(900)&&L.every(p=>Math.abs(X.isaH(p)-914)<=1000||p===L[0]||p===L[L.length-1])&&L2.includes(500)&&L2.includes(400)&&L.length<=6,'nachzuladende Druckflächen: 3000 ft → '+L.join('/')+' hPa, FL200 → '+L2.join('/')+' hPa')}
/* 2 Säule */
ok(X.colAt(150,[100,200],[0,10],[0,20]).join()==='5,10'&&X.colAt(50,[100,200],[0,10],[0,0])===null&&X.colAt(250,[100,200],[0,10],[0,0])===null,'Säulenwert linear, ausserhalb der Stützen kein Wert');
/* 3 Feld laden (Auto) und Höhen rechnen */
await X.load();const Fd=X.F();ok(Fd&&Fd.nx===21&&Fd.v.wind_speed_10m&&Fd.v.wind_gusts_10m&&!M.err,'Feld um den Startplatz geladen ('+(Fd?Fd.nx+'×'+Fd.ny:'–')+', '+omCalls.filter(u=>/forecast/.test(u)).length+' Abrufe)'+(M.err?' '+M.err:''));
ok(Fd.run===Date.UTC(2026,11,11,12)||M.model==='auto','Modelllauf: bei Auto ohne festen Lauf');
const c0=omCalls.length;await X.needLev('h3000');const S=Fd.v.wind_speed_h3000,Dd=Fd.v.wind_direction_h3000,n=Fd.nx*Fd.ny;
ok(S&&near(S[5*n+220],prof(3000*0.3048),0.05)&&near(Dd[5*n+220],270,0.01)&&omCalls.length-c0===Math.ceil(Fd.ny/4),'3000 ft (914 m) zwischen 925 und 900 hPa (Geopotential): '+S[5*n+220].toFixed(2)+' km/h, erwartet '+prof(914.4).toFixed(2)+' · '+(omCalls.length-c0)+' Abrufe');
await X.needLev('h2000');ok(near(Fd.v.wind_speed_h2000[220],prof(609.6),0.05),'2000 ft (610 m, 110 m über Gelände 500 m): zwischen 10-m-Wind und erster Fläche über Grund: '+Fd.v.wind_speed_h2000[220].toFixed(2)+' km/h');
await X.needLev('h1000');ok(Number.isNaN(Fd.v.wind_speed_h1000[220]),'1000 ft (305 m) liegt unter dem Gelände (500 m): kein Wert');
await X.needLev('h10000');const fl=Fd.v.wind_speed_h10000[220],zp=X.isaH(X.isaP(3048));ok(near(fl,prof(3048),0.6),'FL100: im Logarithmus des Drucks zwischen 700 und 600 hPa: '+fl.toFixed(2)+' km/h (linear in der Höhe wären '+prof(3048).toFixed(2)+' – Fehler '+Math.abs(fl-prof(3048)).toFixed(2)+' km/h)');
await X.needLev('h20000');ok(near(Fd.v.wind_speed_h20000[220],prof(6096),1),'FL200 zwischen 500 und 400 hPa: '+Fd.v.wind_speed_h20000[220].toFixed(1)+' km/h');
/* Fehlerabschätzung gegen ein gekrümmtes Profil (Inversion): Höchstfehler der linearen Interpolation dokumentieren */
{const Fx={t:[0],nx:1,ny:1,lat0:47,lon0:7,d:1,dlon:1,el:Float32Array.from([500]),pl:new Set(X.PL),v:{wind_speed_10m:Float32Array.from([5]),wind_direction_10m:Float32Array.from([270])},pend:{}};
  const jet=z=>5+25*Math.exp(-(((z-1200)/250)**2));for(const p of X.PL){const z=X.isaH(p);Fx.v['wind_speed_'+p+'hPa']=Float32Array.from([jet(z)]);Fx.v['wind_direction_'+p+'hPa']=Float32Array.from([270]);Fx.v['geopotential_height_'+p+'hPa']=Float32Array.from([z])}
  let mx=0,mz=0;for(let ft=2000;ft<=6000;ft+=1000){X.derive(Fx,'h'+ft);const e=Math.abs(Fx.v['wind_speed_h'+ft][0]-jet(ft*0.3048));if(e>mx){mx=e;mz=ft}}
  ok(mx>2&&mx<25,'Fehler dokumentiert: schmales Starkwindband (30 km/h in 1200 m, 250 m dick) → grösster Interpolationsfehler '+mx.toFixed(1)+' km/h bei '+mz+' ft')}
/* 4 Tooltip */
M.hs=['10','h3000','h1000'];M.lev='h3000';const d=X.tipData(Fd,5,Fd.lat0+10*Fd.d,Fd.lon0+10*Fd.dlon),h3=d.hs.find(h=>h.lev==='h3000'),g=d.hs.find(h=>h.lev==='10'),h1=d.hs.find(h=>h.lev==='h1000');
ok(d.hs.map(h=>h.lab).join()==='GND,1000 ft,3000 ft'&&near(h3.sp,prof(914.4),0.1)&&near(h3.kt,prof(914.4)/1.852,0.1)&&near(h3.dir,270,0.01)&&h3.rose==='W'&&h3.on&&near(g.sp,prof(510),0.05)&&h1.sp==null&&h1.why==='unter Gelände'&&near(d.gust,prof(510)*1.5,0.05)&&near(d.gustKt,prof(510)*1.5/1.852,0.05),'Tooltip-Werte: GND '+g.sp.toFixed(1)+' km/h, 3000 ft '+h3.sp.toFixed(1)+' km/h = '+h3.kt.toFixed(1)+' kt aus '+h3.dir+'° '+h3.rose+', Böen '+d.gust.toFixed(1)+' km/h, 1000 ft «'+h1.why+'»');
{const html=X.tipHtml(d);ok(/km\/h · \d+ kt aus 270° W/.test(html)&&/Böen am Boden \d+ km\/h · \d+ kt/.test(html)&&/3000 ft <small>914 m<\/small>/.test(html)&&/Modell: Auto/.test(html)&&/unter Gelände/.test(html)&&!/NaN|undefined/.test(html),'Tooltip-Text: km/h und kt, Grad und Himmelsrichtung, Böen, Höhe in ft und m, Stunde, Modell')}
/* 5 Modelle nach Abdeckung */
{const G=X.gridOf(),ids=X.modelsFor(G).map(m=>m[0]),eu={k:'eu',lat0:34,lon0:-15,ny:20,nx:21,d:1.5,dlon:2.25},ide=X.modelsFor(eu).map(m=>m[0]),ny={lat0:40,lon0:-75,ny:21,nx:21,d:0.25,dlon:0.25},idn=X.modelsFor(ny).map(m=>m[0]);
  ok(ids.includes('icon_d2')&&ids.includes('meteofrance_arome_france')&&ids.includes('ecmwf_ifs025')&&!ids.includes('mb'),'Startplatz Hasle: ICON-D2, AROME, ECMWF … ('+ids.length+' Modelle), meteoblue ohne Zugang nicht gelistet');
  ok(!ide.includes('icon_d2')&&!ide.includes('meteofrance_arome_france')&&ide.includes('icon_eu')&&ide.includes('gfs_seamless'),'Europa-Übersicht: ICON-D2 und AROME decken sie nicht – nicht gelistet');
  ok(!idn.includes('icon_eu')&&idn.includes('gfs_seamless')&&idn.includes('gem_seamless'),'New York: nur weltweite Modelle')}
/* Modellwechsel: eigener Cache-Schlüssel, Zeit/Höhe/Ebenen bleiben; fällt das Modell heraus → still Auto */
{const ti=M.ti,lay=JSON.stringify(M.lay);M.model='icon_d2';const k1=X.fkey(X.gridOf());await X.load();const F2=X.F();
  ok(F2&&F2!==Fd&&/icon_d2/.test(k1)&&omCalls.some(u=>/models=icon_d2/.test(u))&&M.ti===ti&&M.lev==='h3000'&&JSON.stringify(M.lay)===lay&&F2.run===Date.UTC(2026,11,11,12)&&/Modell: ICON-D2, Lauf /.test(X.modelLabel(F2)),'ICON-D2 gewählt: eigener Cache, Abruf mit models=icon_d2, Zeit/Höhe/Ebenen bleiben, «'+X.modelLabel(F2)+'»');
  M.key='eu';await X.load();ok(M.model==='auto'&&X.F()&&!M.err,'Ausschnitt Europa: ICON-D2 deckt ihn nicht → still auf Auto');M.key='site'}
/* 6 meteoblue: 7×7-Raster, bilinear, 2 h Cache */
{let mbN=0;globalThis.BW.SET.mbKey='@server';globalThis.BW.scrape=async u=>{mbN++;const q=new URL(u).searchParams,la=+q.get('lat'),lo=+q.get('lon'),t0=Math.floor(Date.now()/864e5)*864e5,time=[],D={time};for(let k=0;k<168;k++)time.push((t0+k*36e5)/1000);
    for(const p of [950,900,850,800,750,700,650,600,550,500]){const z=X.isaH(p);D['windspeedprofile_'+p+'_mb']=time.map(()=>20+(la-47)*10+z/200);D['winddirectionprofile_'+p+'_mb']=time.map(()=>250);D['heightprofile_'+p+'_mb']=time.map(()=>z)}
    return JSON.stringify({metadata:{latitude:la,longitude:lo,height:500,modelrun_utc:'2026-12-11 06:00'},data_1h:D})};
  const G=X.gridOf();ok(X.modelsFor(G).some(m=>m[0]==='mb'),'mit Zugang (Server-Schlüssel): meteoblue gelistet');
  M.model='mb';await X.load();const F3=X.F();F3.t=F3.t.map((t,i)=>Math.floor(Date.now()/36e5)*36e5+i*36e5);await X.needLev('h5000');
  const n3=F3.nx*F3.ny,i0=10*F3.nx+10,la=F3.lat0+10*F3.d,v=F3.v.wind_speed_h5000[i0],exp=20+(la-47)*10+(5000*0.3048)/200;
  ok(mbN===49&&M.perf.mbCalls===49&&F3.pl.has(850)&&near(v,exp,0.3)&&near(F3.v.wind_direction_h5000[i0],250,0.5)&&F3.run===Date.UTC(2026,11,11,6),'meteoblue: 49 Abrufe (7×7) je Ausschnitt, bilinear verfeinert: 5000 ft '+v.toFixed(2)+' km/h (erwartet '+exp.toFixed(2)+'), Lauf aus der Antwort');
  M.F={};await X.load();await X.needLev('h5000');ok(mbN===49,'zweites Laden innert 2 h: 0 weitere meteoblue-Abrufe (Cache)');
  globalThis.BW.SET.mbKey='';M.model='mb';await X.load();ok(M.model==='auto','ohne Zugang: meteoblue fällt still auf Auto')}
/* 7 Ebenen: eine Farbfläche, Linien beliebig; Teilchenfarben */
M.lay={flow:true,iso:true,cloud:true};X.setLay('rain',true);ok(M.lay.rain&&!M.lay.cloud&&M.lay.flow&&M.lay.iso,'Regen ersetzt die Wolkenfläche, Teilchen und Isobaren bleiben');X.setLay('wind',true);ok(M.lay.wind&&M.lay.rain,'Windpfeile (Symbole) kommen dazu');
ok(X.spCol(5)!==X.spCol(45)&&X.spCol(45)!==X.spCol(90),'Teilchenfarbe nach Stärke');
ok(X.levFor(600)==='h2000'&&X.levFor(0)==='10'&&X.levFor(9000)==='h20000','Fahrhöhe → nächster 1000-ft-Schritt (600 m → 2000 ft)');
/* 8 Leistung: Rechenzeit einer Höhe */
{const F4=X.F()||Fd,t0=process.hrtime.bigint();X.derive(F4,'h4000');const ms=Number(process.hrtime.bigint()-t0)/1e6;ok(ms<400,'eine Höhe für '+F4.nx+'×'+F4.ny+' Punkte × '+F4.t.length+' h gerechnet in '+ms.toFixed(1)+' ms')}
console.log(fail?fail+' FEHLER':'alle Wetterkarten-Tests bestanden');process.exit(fail?1:0)})().catch(e=>{console.log('FAIL Absturz',e&&e.stack||e);process.exit(1)});
