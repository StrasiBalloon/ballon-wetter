const fs=require('fs'),vm=require('vm'),mock=require('./mock.js');globalThis.window=globalThis;
for(const f of['core.js','farcore.js'])vm.runInThisContext(fs.readFileSync('../'+f,'utf8'),{filename:f});
const B=globalThis.B,FAR=globalThis.FAR;let fails=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++};
FAR.setLand(JSON.parse(fs.readFileSync('../land.json','utf8')));const j=JSON.parse(fs.readFileSync('../dem.json','utf8'));B.DEM.grids=j.grids;
ok(FAR.isLand(47.02,7.66)===true&&FAR.isLand(54.5,4)===false&&FAR.isLand(47.6,9.4)===false,'Land/Meer: Hasle Land, Nordsee Wasser, Bodensee Wasser');
// Vollmond 24.12.2026 ~01:28 UTC, Neumond 9.12.2026 ~00:52 UTC
const fm=FAR.moonIllum(Date.UTC(2026,11,24,1)).f,nm=FAR.moonIllum(Date.UTC(2026,11,9,1)).f;ok(fm>0.97&&nm<0.03,'Mond: 24.12. '+(fm*100).toFixed(0)+' %, 9.12. '+(nm*100).toFixed(0)+' %');
let mx=-90;for(let h=0;h<24;h++)mx=Math.max(mx,FAR.moonAlt(Date.UTC(2026,11,24,h),47,7.6));ok(mx>55&&mx<72,'Mond-Kulmination Vollmond Dez. in Hasle '+mx.toFixed(0)+'°');
// Gasballon-Modell
const s=Object.assign({},FAR.GAS0);ok(FAR.maxBallast(s)===836&&Math.abs(FAR.mass0(s)-1004)<1,'Ballast max '+FAR.maxBallast(s)+' kg, Startmasse '+FAR.mass0(s).toFixed(0)+' kg');
const full=FAR.fixMass(s)+FAR.maxBallast(s),hrs=Math.log(full/(FAR.fixMass(s)+25))/FAR.rateK(s);ok(Math.abs(hrs-100)<0.01,'voller Ballast reicht 100 h tief');
// Europa-Feld
const lats=[38,41,44,47,50,53,56,59,62],lons=[];for(let x=-10;x<=32.1;x+=3.5)lons.push(+x.toFixed(1));const PL=[950,925,850,700,600,500];
function field(w){const om=mock.make(w,{}),rows=lats.map(la=>B.parseOM(om('https://x/v1/forecast?'+B.qs({latitude:lons.map(()=>la).join(','),longitude:lons.join(','),hourly:PL.map(p=>['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa','geopotential_height_'+p+'hPa']).flat().join(','),forecast_days:8,timezone:'GMT'}))));return B.buildField(rows,lats,lons,PL)}
const t0=Date.UTC(2026,10,30,17);let T=Date.now();
let F=field(()=>({sp:40,dir:260}));let r=FAR.gasSim(F,51.57,6.99,t0,{forbid:[]},{K:60});const rF=FAR.gasSim(F,51.57,6.99,t0,{},{K:60});
console.log('  West 40 km/h:',r.ok,r.why||'',Math.round(r.dist),'km',(r.dur/36e5).toFixed(1),'h, Meer',r.seaH,'h, Ende',r.land&&r.land.lat.toFixed(2),r.land&&r.land.lon.toFixed(2),'Ballast übrig',Math.round(r.ballastLeft),Date.now()-T,'ms');
ok(r.ok&&r.dist>1200&&r.dur>=24*36e5&&FAR.isLand(r.land.lat,r.land.lon)&&FAR.sunElev(r.land.lat,r.land.lon,r.land.t)>-6,'Gas Gladbeck bei Westwind (ohne Ländersperre): weit nach Osten, ≥24 h, Landung an Land vor Ende der bürgerlichen Dämmerung');
ok(rF.ok&&rF.path.every(q=>!FAR.forbidden(q.lat,q.lon,FAR.GAS0.forbid)),'Gas mit Ländersperre (BY/RU/UA): '+Math.round(rF.dist)+' km, keine Fahrt hinein');
ok(r.path.every((p,i)=>i===0||p.M<=r.path[i-1].M+1e-6)&&r.ballastLeft>=25-1e-6,'Ballast nimmt nur ab, Reserve bleibt');
F=field(()=>({sp:35,dir:110}));r=FAR.gasSim(F,51.57,6.99,t0,{},{K:60});
console.log('  OSO 35 km/h (Nordsee):',r.ok,r.why||'',Math.round(r.dist||0),'km',r.dur&&(r.dur/36e5).toFixed(1),'h, Meer',r.seaH,'h, Ballast übrig',r.leftH&&r.leftH.toFixed(1),'h, Ende',r.land&&r.land.lat.toFixed(2),r.land&&r.land.lon.toFixed(2));
ok(r.ok&&FAR.isLand(r.land.lat,r.land.lon)&&(r.seaH===0||r.leftH>=3),'über Meer: Landung an Land, nach Meer ≥3 h Ballast übrig');
// Weitfahrt Heissluft ab Hasle
const L2=[43.5,44.5,45.5,46.5,47.5,48.5,49.5,50.5,51.5],O2=[2,3.5,5,6.5,8,9.5,11,12.5,14],PL2=[950,925,900,850,800,700,600];
function field2(w){const om=mock.make(w,{}),rows=L2.map(la=>B.parseOM(om('https://x/v1/forecast?'+B.qs({latitude:O2.map(()=>la).join(','),longitude:O2.join(','),hourly:PL2.map(p=>['wind_speed_'+p+'hPa','wind_direction_'+p+'hPa','geopotential_height_'+p+'hPa']).flat().join(','),forecast_days:8,timezone:'GMT'}))));return B.buildField(rows,L2,O2,PL2)}
F=field2((la,lo,z)=>({sp:z<1500?15:z<2500?40:60,dir:250}));const t1=Date.UTC(2026,11,1,7,30);T=Date.now();
r=FAR.longSim(F,47.019,7.656,569,t1,{maxH:8,maxAlt:4000,clr:300,tLand:Date.UTC(2026,11,1,16,10),sunBuf:30});
console.log('  Weitfahrt WSW:',r.ok,Math.round(r.dist),'km in',(r.dur/36e5).toFixed(1),'h, 6h',Math.round(r.d6),'8h',Math.round(r.d8),'max',r.maxAlt,'m',Date.now()-T,'ms Ende',r.end.lat.toFixed(2),r.end.lon.toFixed(2));
ok(r.ok&&r.dist>300&&r.end.t<=B.sunTimes(r.end.t,r.end.lat,r.end.lon).set-30*60000&&r.maxAlt>=2500,'Weitfahrt: >300 km bei 60 km/h oben, vor Sonnenuntergang, nutzt die schnelle Höhe');
// Warten lohnt sich: oben zuerst Gegenwind (nach Westen), ab 10 UTC starker Wind nach ONO; unten schwacher Wind nach ONO.
// Beste Taktik: zuerst tief warten, dann hoch – die Vorausschau muss das finden.
{const wf=(la,lo,z,k)=>z<1600?{sp:12,dir:250}:(k<34?{sp:70,dir:90}:{sp:60,dir:250});F=field2(wf);const ts=Date.UTC(2026,11,1,7,30),o={maxH:8,maxAlt:4000,clr:300,tLand:Date.UTC(2026,11,1,16,10),sunBuf:30};
 T=Date.now();const P=FAR.hotPot(F,47.019,7.656,ts,o.tLand,o),tp=Date.now()-T;
 const r1=FAR.longSim(F,47.019,7.656,569,ts,Object.assign({},o,{pot:P})),r0=FAR.longSim(F,47.019,7.656,569,ts,o);
 const east=r=>r.ok&&r.end.lon>7.656,early=r=>{const q=r.path.filter(x=>x.t<Date.UTC(2026,11,1,10));return Math.max(...q.map(x=>x.alt))};
 console.log('  Warten/Wechsel: mit Vorausschau',r1.ok&&Math.round(r1.dist),'km, Ende',r1.end.lat.toFixed(2),r1.end.lon.toFixed(2),'vor 10 UTC max',early(r1),'m | ohne',r0.ok&&Math.round(r0.dist),'km Ende',r0.end.lon.toFixed(2),'| Vorausschau',tp,'ms');
 ok(east(r1)&&r1.dist>=250&&early(r1)<2200&&r1.dist>=(r0.ok?r0.dist:0)-5,'Vorausschau: wartet tief und wechselt dann in den starken Wind ('+Math.round(r1.dist)+' km statt '+(r0.ok?Math.round(r0.dist):0)+' km)')}
ok(FAR.hiMtn(46.55,7.98)===true&&FAR.hiMtn(47.02,7.66)===false&&FAR.hiMtn(48.14,11.58)===false,'Hochgebirge: Jungfraugebiet ja, Hasle nein, München nein');
console.log(fails?fails+' FEHLER':'alle Far-Tests bestanden');process.exit(fails?1:0);
