/* Gasballon nach Temperatur (farcore gasSimT, Vorschlag 16.12.2026). ATTRAPPEN-WETTER, kein echtes Wetter:
   Temperatur −6,5 K/km, Absinkinversion 1100–1500 m, nachts Bodeninversion bis 350 m über Grund, am Tag bodennah wärmer;
   Wind unten SW 18 km/h, 1000–1600 m W 35 km/h, darüber WNW 60–75 km/h. Aufruf: node test/t_gastemp.js */
const fs=require('fs'),vm=require('vm'),path=require('path'),R=path.join(__dirname,'..'),mock=require('./mock.js');globalThis.window=globalThis;
for(const f of['core.js','farcore.js'])vm.runInThisContext(fs.readFileSync(R+'/'+f,'utf8'),{filename:f});
const B=globalThis.B,FAR=globalThis.FAR;B.DEM.grids=JSON.parse(fs.readFileSync(R+'/dem.json','utf8')).grids;FAR.setLand(JSON.parse(fs.readFileSync(R+'/land.json','utf8')));
let n=0,bad=0;const ok=(c,t)=>{n++;if(!c){bad++;console.log('FAIL',t)}else console.log('ok  ',t)};
const T0=Date.UTC(2026,10,30,0),PL=[1000,975,950,925,900,850,800,700,600,500],FT=0.3048;
const ground=(la,lo)=>{const e=B.elev(la,lo,false);return e==null||e<0?0:e};
function nightF(la,lo,k){const t=T0+k*36e5;if(FAR.sunElev(la,lo,t)>0){let h=0;while(h<4&&FAR.sunElev(la,lo,t-h*36e5)>0)h++;return h>=2?0:1-h/2}
  let h=0;while(h<8&&FAR.sunElev(la,lo,t-h*36e5)<=0)h++;return Math.min(1,h/5)}
const Tstd=(la,lo,z,k,o)=>{const g=ground(la,lo),a=z-g,n=nightF(la,lo,k);let T=10-0.6*(la-50)-6.5*z/1000;
  /* nur Absinkinversion 2000–3000 m (netto rund +3 K), keine Bodeninversion. Eine dünne Inversion (z. B. 2600–3000 m) wäre zwischen 800 hPa (~1950 m)
     und 700 hPa (~3000 m) nicht messbar – die Druckflächen liegen dort rund 1000 m auseinander */
  if(o.fl100){if(z>2000)T+=9.5*Math.min(1,(z-2000)/1000);return T}
  if(!o.noSub&&z>1100)T+=(k<48?6:2)*Math.min(1,(z-1100)/400);
  if(o.lowInv)T+=a<100?4*a/100:4            /* nur flache Bodeninversion bis 100 m über Grund */
  else{if(a<350)T-=7*n*(1-a/350);if(a<1000&&n===0)T+=3*(1-a/1000)}return T};
const wind=(la,lo,z)=>z<1000?{sp:18,dir:225}:z<1600?{sp:35,dir:265}:{sp:60+z/300,dir:290};
const LATS=[],LONS=[];for(let a=44;a<=60.01;a+=1.5)LATS.push(+a.toFixed(2));for(let b=-4;b<=34.01;b+=2)LONS.push(b);
function field(o){o=o||{};const lats=o.lats||LATS,lons=o.lons||LONS,om=mock.make(o.wind||wind,{elev:(a,b)=>ground(a,b)});
  const vars=PL.map(p=>['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa','geopotential_height_'+p+'hPa'].concat(o.noT?[]:['temperature_'+p+'hPa'])).flat().concat(o.noT?[]:['temperature_2m','temperature_80m','temperature_120m','temperature_180m']);
  const rows=lats.map(la=>{const S=B.parseOM(om('https://x/v1/forecast?'+B.qs({latitude:lons.map(()=>la).join(','),longitude:lons.join(','),hourly:vars.join(','),forecast_days:4,timezone:'GMT'})));
    if(!o.noT)S.forEach((s,i)=>{const lo=lons[i],e=s.elev||0;for(let k=0;k<s.t.length;k++){for(const p of PL){const z=s.h['geopotential_height_'+p+'hPa'][k];s.h['temperature_'+p+'hPa'][k]=Tstd(la,lo,z,k,o)}
      for(const a of[2,80,120,180])s.h['temperature_'+a+'m'][k]=Tstd(la,lo,e+a,k,o)}});return S});
  return B.buildField(rows,lats,lons,PL)}
const F=field(),G0={forbid:[],maxH:60},GL=[51.57,6.985],AU=[48.385,10.86];
const sim=(ll,t0,o,G)=>FAR.gasSim(F,ll[0],ll[1],t0,Object.assign({},G0,G),Object.assign({K:40},o));

/* Helfer */
{const t=T0+22*36e5,col=B.tempCol(F,GL[0],GL[1],t);let d=0;for(let z=0;z<=4000;z+=37)d=Math.max(d,Math.abs(col(z)-B.tempF(F,GL[0],GL[1],z,t)));
 ok(d<1e-6,'tempCol = tempF (grösste Abweichung '+d.toExponential(1)+' K)')}
{let bad1=0;const s=0,col=B.tempCol(F,GL[0],GL[1],T0+37*36e5);for(let M=700;M<=1100;M+=13)for(const zs of[null,300,900,1700,2600,4000]){const a=FAR.zCeilT(F,GL[0],GL[1],T0+37*36e5,M,s,1000,3048);
   const g=ground(GL[0],GL[1]);let z=g+300;for(;z<=3048;z+=50)if(FAR.carryT(F,GL[0],GL[1],z,T0+37*36e5,s,1000)<M)break;if(a!==Math.max(g+300,Math.min(3048,z-50)))bad1++}
 ok(!bad1,'Prallhöhe: Suche ab der vorigen Höhe = Suche von unten')}
ok(Math.abs(FAR.wzahl(1000)-4)<1e-9&&Math.abs(FAR.wzahl(640)-2.8)<1e-9&&Math.abs(FAR.GAS_T.vSink**2*FAR.wzahl(1000)-9)<1e-9,'Bremsballast NL-STU 2.10: Widerstandszahl 1000 m³ = 4,0, bei 1,5 m/s 9 kg');
ok(Math.abs(FAR.invBal(1100,1.8,10)-1100*1.8/283.15)<1e-9,'Durchsteige-Ballast M·dT/T (FAA: 1,8 K beim 1100-kg-Ballon ≈ 7 kg): '+FAR.invBal(1100,1.8,10).toFixed(1)+' kg');

/* 1 Tag auf Prallhöhe ohne Sand (ohne Gasverlust kd, damit nur die Regel geprüft wird) */
{const r=sim(GL,T0+16*36e5,{gasT:{kd:0},goal:'dur'});const day=r.ok?r.path.filter((p,i)=>i&&p.tag==='Prall'&&FAR.sunElev(p.lat,p.lon,p.t)>=12&&FAR.sunElev(p.lat,p.lon,r.path[i-1].t)>=12):[];
 ok(r.ok&&r.thermo&&day.length>=4&&day.every(p=>p.sand<0.01),'Tag auf Prallhöhe ohne Sand: '+day.length+' Schritte bei Sonne ≥ 12°, Sand je Schritt max. '+(day.length?Math.max(...day.map(p=>p.sand)).toFixed(3):'–')+' kg');
 const up=r.path.filter((p,i)=>i&&p.tag==='Prall'&&p.alt>r.path[i-1].alt+40&&FAR.sunElev(p.lat,p.lon,p.t)>FAR.sunElev(p.lat,p.lon,r.path[i-1].t));ok(up.length>0&&up.every(p=>p.sand<0.01),'Sonnenaufgang/Erwärmung: Steigen auf die Prallhöhe ohne Sand ('+up.length+' Schritte)')}
/* 2 Sonnenuntergang kostet Sand */
{const r=sim(GL,T0+31*36e5,{});ok(r.ok&&r.phase&&r.phase.ss>5,'Sonnenuntergang > 0: '+(r.phase?r.phase.ss.toFixed(1):'–')+' kg (Annahme s_Tag 8 K → etwa D·Δs/T)')}
/* 3 Nachts oben auf der Inversion (Oberkante ≥ 150 m über Grund) billiger als ohne */
{const t=T0+22*36e5,inv=FAR.invTopsF(F,GL[0],GL[1],t,3048),g=ground(GL[0],GL[1]),M=1000,c0=FAR.GAS_T.c0;
 const top=inv.find(v=>v.top>=1300),hold=z=>c0*M/FAR.stabBelow(F,GL[0],GL[1],z,t);
 ok(inv.length&&inv.every(v=>v.top-g>=150&&v.dT>=1),'Inversionsoberkanten erkannt: '+inv.map(v=>v.top+' m (+'+v.dT.toFixed(1)+' K)').join(', '));
 ok(top&&hold(top.top+50)<hold(914)*0.6,'Halten oben auf der Inversion billiger: '+(top?hold(top.top+50).toFixed(2):'–')+' kg/h statt '+hold(914).toFixed(2)+' kg/h auf 914 m')}
/* 4 Inversion unter 150 m über Grund wird nicht gewählt */
{const F2=field({lowInv:1,noSub:1}),t=T0+22*36e5,all=FAR.invTopsF(F2,GL[0],GL[1],t,3048,0,1),ok150=FAR.invTopsF(F2,GL[0],GL[1],t,3048);
 const r=FAR.gasSim(F2,GL[0],GL[1],T0+16*36e5,Object.assign({},G0),{K:40});
 ok(all.some(v=>v.top-ground(GL[0],GL[1])<150)&&!ok150.some(v=>v.top-ground(GL[0],GL[1])<150),'flache Bodeninversion (Oberkante < 150 m über Grund) erkannt, aber nicht als Oberkante zugelassen');
 ok(r.ok&&!r.path.some(p=>p.tag==='Inv'),'… und in der Rechnung nie gewählt')}
/* 5 Abendentscheid nur nach unten */
{let ev=0,up=0;for(const[ll,t0]of[[GL,T0+31*36e5],[AU,T0+30*36e5],[GL,T0+8*36e5]]){const r=sim(ll,t0,{});if(!r.ok)continue;r.path.forEach((p,i)=>{if(i&&p.eve){ev++;if(p.alt>r.path[i-1].alt+10)up++}})}
 ok(ev>0&&!up,'Abendentscheid nur gleich hoch oder tiefer ('+ev+' Abendentscheide)')}
/* 6 Ziel Strecke wählt die schnelle Höhe, Ziel Dauer die Oberkante */
{const t0=T0+16*36e5,a=sim(GL,t0,{goal:'dist'}),b=sim(GL,t0,{goal:'dur'});
 const nightZ=r=>{const z=r.path.filter(p=>FAR.sunElev(p.lat,p.lon,p.t)<-6).map(p=>p.alt);return z.reduce((s,x)=>s+x,0)/Math.max(1,z.length)};
 const onInv=r=>r.path.filter(p=>FAR.sunElev(p.lat,p.lon,p.t)<=0&&(p.tag==='Inv'||FAR.invTopsF(F,p.lat,p.lon,p.t,3048).some(v=>p.alt>=v.top&&p.alt<=v.top+200))).length/2;
 console.log('     Strecke: '+Math.round(a.dist)+' km, '+(a.dur/36e5).toFixed(1)+' h, Sand '+Math.round(a.ballastUsed)+' kg, nachts im Mittel '+Math.round(nightZ(a))+' m, auf Oberkante '+onInv(a)+' h');
 console.log('     Dauer:   '+Math.round(b.dist)+' km, '+(b.dur/36e5).toFixed(1)+' h, Sand '+Math.round(b.ballastUsed)+' kg, nachts im Mittel '+Math.round(nightZ(b))+' m, auf Oberkante '+onInv(b)+' h');
 ok(a.ok&&b.ok&&a.goal==='dist'&&b.goal==='dur'&&a.dist>b.dist&&nightZ(a)>nightZ(b)+300,'Strecke wählt die schnelle (hohe) Höhe und fährt weiter');
 ok(b.dur>a.dur&&onInv(b)>onInv(a)&&onInv(b)>=4,'Dauer fährt länger und nachts auf Inversionsoberkanten');
 /* Ziel aus den Einstellungen (SET.gas.goal), wenn opt.goal fehlt – so rechnen auch «Neu planen in der Luft» und die Nachrechnung mit dem Ziel */
 const c=sim(GL,t0,{},{goal:'dur'});ok(c.goal==='dur'&&JSON.stringify(c.path)===JSON.stringify(b.path),'ohne opt.goal gilt SET.gas.goal')}
/* Gewinnschwelle beim Aufstieg auf eine Inversion: Attrappe mit dem schnellsten Wind auf der Oberkante 1500 m (1400–1700 m); Start nachts auf 600 m mit 500 kg Ballast.
   (17.12.2026: das Band begann vorher bei 1535 m und lag damit ganz zwischen 850 hPa ≈ 1457 m und 800 hPa ≈ 1949 m – im Feld gab es den schnellen Wind gar nicht,
   der Aufstieg wurde nur gewählt, weil er fast nichts kostete. Mit dem Höhenwechsel-Posten kostet er rund 27 kg und lohnt nur mit echtem Windvorteil.) */
{const F5=field({wind:(la,lo,z)=>z>1400&&z<1700?{sp:45,dir:265}:{sp:15,dir:240}}),rs=[22,20].map(h=>FAR.gasSim(F5,GL[0],GL[1],T0+h*36e5,Object.assign({},G0,{ballastKg:500}),{K:40,startFt:Math.round(600/FT)})).filter(r=>r.ok);
 const u=rs.flatMap(r=>r.invUp),M=1000,t=T0+22*36e5,v=FAR.invTopsF(F,GL[0],GL[1],t,3048).find(x=>x.top>=1300),E=FAR.invBal(M,v.dT,v.Tlo),rLo=FAR.GAS_T.c0*M/FAR.stabBelow(F,GL[0],GL[1],600,t),rTop=FAR.GAS_T.c0*M/FAR.stabBelow(F,GL[0],GL[1],v.top+50,t);
 console.log('     Lohnt-sich-Fall (Vorschlag 6): 600 m → '+(v.top+50)+' m, einmalig '+E.toFixed(1)+' kg (nur Inversionsanteil, dazu Höhenwechsel thermisch und Anfahren), Halten '+rLo.toFixed(2)+' → '+rTop.toFixed(2)+' kg/h, lohnt nach '+(E/(rLo-rTop)).toFixed(1)+' h');
 ok(u.length>0&&u.every(x=>x.E>0&&x.h>0&&isFinite(x.h)),'Gewinnschwelle beim Inversionsaufstieg in der Rechnung: '+u.map(x=>Math.round(x.z)+' m, '+x.E.toFixed(1)+' kg → '+x.h.toFixed(1)+' h').slice(0,3).join('; '));
 const rs0=[[GL,T0+16*36e5],[AU,T0+21*36e5],[GL,T0+31*36e5]].flatMap(([ll,t0])=>['dist','dur'].map(g=>sim(ll,t0,{goal:g}))).filter(r=>r.ok);
 const r=rs0[0],P=r.phase,sum=P.tag+P.ss+P.nacht+P.wech;ok(Math.abs(sum-r.ballastUsed)<0.01,'Sand je Phase ergibt den Gesamtverbrauch ('+Math.round(sum)+' kg)');
 ok(r.path.every((p,i)=>i===0||Math.abs(r.path[i-1].M-p.sand-p.M)<1e-6),'Pfad: Sand je Schritt = Massenabnahme');
 const h=FAR.gasNote(r,t=>new Date(t).toISOString().slice(5,16));ok(/Sand je Phase: Tag \d+ kg · Sonnenuntergang \d+ kg · Nacht \d+ kg · Höhenwechsel \d+ kg/.test(h),'Anzeige «Sand je Phase» im Gas-Detail')}
/* Startwerte in der Luft (Neu planen / Cockpit): aktuelle Höhe und Ballast */
{const G={ballastKg:300+25},r=sim(GL,T0+40*36e5,{startFt:Math.round(1234/FT)},G);
 ok(r.ok&&Math.abs(r.path[0].alt-1234)<1&&Math.abs(r.path[0].M-FAR.mass0(Object.assign({},FAR.GAS0,G)))<1e-9,'in der Luft: Start auf der aktuellen Höhe (1234 m) und mit dem eingetragenen Ballast')}
/* 7 ohne Temperatur ehrlicher Rückfall mit Hinweis */
{const F3=field({noT:1}),r=FAR.gasSim(F3,GL[0],GL[1],T0+16*36e5,G0,{K:40});
 ok(!r.thermo&&r.tNote==='Temperaturprofil fehlt – Ballast pauschal geschätzt'&&/Temperaturprofil fehlt/.test(FAR.gasNote(r)),'ohne F.tt: Rückfall mit Hinweis «'+r.tNote+'»');
 const F4=field();F4.ttv[30]=0;const q=FAR.gasSim(F4,GL[0],GL[1],T0+16*36e5,G0,{K:40}),q2=FAR.gasSim(F4,GL[0],GL[1],T0+40*36e5,Object.assign({},G0,{maxH:24}),{K:40});
 ok(q.tNote&&!q.thermo&&q2.thermo&&!q2.tNote,'Datenlücke in der Fahrzeit: Rückfall mit Hinweis; Lücke ausserhalb: Temperaturmodell');
 const old=FAR.gasSim(F,GL[0],GL[1],T0+16*36e5,G0,{K:40,thermo:false});ok(!old.thermo&&!old.tNote&&!old.phase,'interne Rückfallebene (nur Tests) ohne Hinweis und ohne Phasen')}
/* 8 keine Benutzer-Option in der Oberfläche */
{const files=fs.readdirSync(R).filter(f=>/\.(js|html)$/.test(f)&&f!=='farcore.js');const hit=files.filter(f=>/\bthermo\b|GAS_T/.test(fs.readFileSync(path.join(R,f),'utf8')));
 const far=fs.readFileSync(path.join(R,'far.js'),'utf8');
 ok(!hit.length&&!/thermo/.test(JSON.stringify(FAR.GAS0)),'keine Benutzer-Option für das Temperaturmodell (kein «thermo»/GAS_T ausserhalb farcore.js'+(hit.length?': '+hit.join(', '):'')+')');
 ok(/GPL=\[1000,975,950,925,900,850,800,700,600,500\]/.test(far)&&/concat\(extra\|\|\(G===GGRID&&!model\?GTV:\[\]\)\)/.test(far),'Gas-Feld lädt 10 Druckflächen mit Temperatur und 2/80/120/180 m (nur das Feld der Rechnung)')}
/* Inselregel (Praxisregel David 16.12.): Landeort nur auf dem Festland oder auf einer Landfläche von mindestens etwa 50 × 50 km */
{const isl=(la,lo)=>FAR.isLand(la,lo)===true&&FAR.smallIsle(la,lo),big=(la,lo)=>FAR.isLand(la,lo)===true&&!FAR.smallIsle(la,lo);
 const G1=[['Mallorca',39.6,2.9],['Korsika',42.15,9.1],['Sardinien',40.1,9.0],['Kreta',35.25,24.9],['Gotland',57.5,18.55],['Seeland',55.5,11.8],['Fünen',55.3,10.4],['Saaremaa',58.4,22.5],['Irland',53.3,-8],['Hasle',47.02,7.66]],
   K1=[['Bornholm',55.12,14.92],['Menorca',39.95,4.1],['Ibiza',38.98,1.43],['Öland',56.7,16.6],['Rügen',54.43,13.4],['Malta',35.9,14.45],['Sylt',54.9,8.32],['Isle of Man',54.23,-4.55],['Rhodos',36.2,28.0]];
 ok(FAR.ISLAND_MIN_KM===50&&G1.every(q=>big(q[1],q[2])),'gültige Landflächen: '+G1.map(q=>q[0]).join(', '));
 ok(K1.every(q=>isl(q[1],q[2])),'zu kleine Inseln (kein Endpunkt): '+K1.map(q=>q[0]).join(', '));
 const t0=T0+31*36e5,Gi=Object.assign({},G0,{maxH:10});
 /* Rostock → Bornholm (Wind nach ONO): nach Bornholm keine Landung möglich – Bornholm zählt nicht */
 const FB=field({wind:()=>({sp:30,dir:243})}),rb=FAR.gasSim(FB,54.3,12.5,t0,Gi,{K:40}),ob=FAR.gasSim(FB,54.3,12.5,t0,Gi,{K:40,thermo:false});
 const passB=rb.ok?rb.path:[];ok(!(rb.ok&&isl(rb.land.lat,rb.land.lon))&&(rb.ok?rb.isle:/Insel zu klein/.test(rb.why)),'Bornholm: keine Landung auf der Insel ('+(rb.ok?'Landung '+rb.land.lat.toFixed(2)+'/'+rb.land.lon.toFixed(2):rb.why)+')');
 console.log('     (alte Rückfallrechnung ohne Inselregel: '+(ob.ok?'Landung '+ob.land.lat.toFixed(2)+'/'+ob.land.lon.toFixed(2)+(isl(ob.land.lat,ob.land.lon)?' auf kleiner Insel':''):ob.why)+')');
 if(rb.ok)ok(/Insel zu klein für die Landung/.test(FAR.gasNote(rb)),'Hinweis «Insel zu klein für die Landung» in der Fahrt');
 /* Barcelona → Mallorca (Wind nach SSO): Landung auf Mallorca gültig */
 const LA2=[],LO2=[];for(let a=36;a<=46.01;a+=1.5)LA2.push(+a.toFixed(2));for(let b=-4;b<=12.01;b+=2)LO2.push(b);
 const FM=field({wind:()=>({sp:30,dir:340}),lats:LA2,lons:LO2}),rm=FAR.gasSim(FM,41.35,2.1,t0,Object.assign({},Gi,{maxH:9}),{K:40});
 ok(rm.ok&&big(rm.land.lat,rm.land.lon)&&rm.land.lat<40.1&&rm.land.lon>2.2,'Mallorca: Landung auf der Insel gültig ('+(rm.ok?rm.land.lat.toFixed(2)+'/'+rm.land.lon.toFixed(2)+', '+Math.round(rm.dist)+' km':rm.why)+')')}
/* Absinkinversion um FL100 (Hinweis David 16.12.: Inversion teils in FL100): Oberkante erkannt, nachts mit Ziel Dauer gewählt, wenn sie sich lohnt */
{const F6=field({fl100:1,wind:()=>({sp:12,dir:250})}),t=T0+22*36e5,v=FAR.invTopsF(F6,GL[0],GL[1],t,3048).find(x=>x.top>=2800);
 ok(v&&v.top===3000&&v.dT>=2,'Absinkinversion um FL100 erkannt: '+(v?'Oberkante '+v.top+' m, +'+v.dT.toFixed(1)+' K':'nicht erkannt'));
 const G6=Object.assign({},G0,{ballastKg:250,maxH:40}),r=FAR.gasSim(F6,GL[0],GL[1],T0+16*36e5,G6,{K:40,goal:'dur',startFt:Math.round(1500/FT)});
 const night=r.ok?r.path.filter(p=>FAR.sunElev(p.lat,p.lon,p.t)<-6):[],top=night.filter(p=>p.alt>=2990);
 const hold=z=>FAR.GAS_T.c0*500/FAR.stabBelow(F6,GL[0],GL[1],z,t);
 console.log('     FL100: Halten '+hold(1500).toFixed(2)+' kg/h auf 1500 m, '+hold(3048).toFixed(2)+' kg/h auf der Oberkante; Dauer '+(r.ok?(r.dur/36e5).toFixed(1)+' h, Sand '+Math.round(r.ballastUsed)+' kg, Aufstiege '+JSON.stringify(r.invUp.map(u=>Math.round(u.z)+' m '+u.E.toFixed(1)+' kg → '+u.h.toFixed(1)+' h')):r.why));
 /* Nacht 1 (Start 1500 m): 2286 m in der Inversion ist ebenso stabil und billiger zu erreichen; Nacht 2 (nach dem Tag auf Prallhöhe): oben auf der Oberkante */
 const inL=night.filter(p=>p.alt>=2000);
 ok(r.ok&&night.length&&inL.length>=night.length*0.9&&top.length>=8&&r.path.every(p=>p.alt<=3048+1e-6),'nachts mit Ziel Dauer in bzw. oben auf der Inversion um FL100 ('+inL.length/2+' von '+night.length/2+' Nachtstunden, davon '+top.length/2+' h auf der Oberkante), nie über maxFt')}
console.log(bad?bad+' von '+n+' Tests fehlgeschlagen':'alle '+n+' Tests bestanden');process.exit(bad?1:0);
