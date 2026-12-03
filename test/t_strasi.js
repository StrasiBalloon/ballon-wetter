require('../strasi.js');const S=globalThis.Strasi;let fails=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++};
const now=Date.UTC(2026,11,2,12),H=3600000,R=Math.PI/180;
// "Wahrheit": Wind 8 km/h aus 200°, Temp 4. Modell A: 2x zu stark, 30° verdreht, 2° zu warm. Modell B: zufällig schlecht.
const rows=[];for(let t=now-4*86400000;t<=now;t+=600000){const k=(t/H)%24;rows.push([t/1000,200,8+2*Math.sin(k/4),12,4,80,1,0])}
const obs=S.hourlyObs({columns:['ts','wind_dir','wind_mean','gust','temp','humidity','dewpoint','precip'],rows});
const time=[],A={w:[],d:[],g:[],T:[],Td:[]},Bm={w:[],d:[],g:[],T:[],Td:[]};let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
for(let t=now-3*86400000;t<=now+5*86400000;t+=H){time.push(new Date(t).toISOString().slice(0,16));const k=(t/H)%24,tw=8+2*Math.sin(k/4);
  A.w.push(2*tw);A.d.push(170);A.g.push(24);A.T.push(6);A.Td.push(3);Bm.w.push(tw+(rnd()-0.5)*10);Bm.d.push(200+(rnd()-0.5)*120);Bm.g.push(12);Bm.T.push(4+(rnd()-0.5)*4);Bm.Td.push(1)}
const loc={utc_offset_seconds:0,hourly:{time}};const put=(id,M)=>{loc.hourly['wind_speed_10m_'+id]=M.w;loc.hourly['wind_direction_10m_'+id]=M.d;loc.hourly['wind_gusts_10m_'+id]=M.g;loc.hourly['temperature_2m_'+id]=M.T;loc.hourly['dew_point_2m_'+id]=M.Td};
put('icon_d2',A);put('gfs_seamless',Bm);const ms=S.modelSeries(loc);
ok(obs.size>90&&Math.abs(obs.get(now-5*H).d-200)<0.01,'Stundenwerte aus 10-min-Reihe ('+obs.size+')');
const ps=S.pairs(obs,ms,'icon_d2',now-3.1*86400000,now),tr=S.train(ps,now);
ok(ps.length>=70,'72 h Paare ('+ps.length+')');
ok(Math.abs(tr.corr.all.k-0.5)<0.01&&Math.abs(tr.corr.all.dd-30)<0.5&&Math.abs(tr.corr.all.dT+2)<0.01,'Korrektur erkannt: Faktor '+tr.corr.all.k.toFixed(2)+', Richtung +'+tr.corr.all.dd.toFixed(0)+'°, Temp '+tr.corr.all.dT.toFixed(1));
ok(tr.raw.w>7&&tr.cor.w<0.3&&tr.cor.d<1,'Prüfung am letzten Tag: MAE Wind '+tr.raw.w.toFixed(1)+' → '+tr.cor.w.toFixed(2)+' km/h');
const dist=()=>10;const out=S.build([{st:{name:'X',lat:47.1,lon:7.6,height:500},obs,ms}],{lat:47,lon:7.65,elev:569},ms,now,dist);
const mA=out.mods.find(m=>m.id==='icon_d2'),mB=out.mods.find(m=>m.id==='gfs_seamless');
ok(mA.share>0.8&&mB.share<0.2,'Gewichtung: gutes Modell '+(mA.share*100).toFixed(0)+' %, schlechtes '+(mB.share*100).toFixed(0)+' %');
const i=out.fc.t.indexOf(now+30*H),tw=8+2*Math.sin((((now+30*H)/H)%24)/4);
ok(Math.abs(out.fc.w[i]-tw)<1.2&&Math.abs(S.angd(out.fc.d[i],200))<12&&Math.abs(out.fc.T[i]-4)<0.6,'Vorhersage +30 h: '+out.fc.w[i].toFixed(1)+' km/h aus '+out.fc.d[i].toFixed(0)+'°, '+out.fc.T[i].toFixed(1)+' °C (wahr '+tw.toFixed(1)+' / 200° / 4,0)');
ok(out.fc.Td[i]<=out.fc.T[i]&&out.fc.g[i]>=out.fc.w[i],'Taupunkt ≤ Temperatur, Böe ≥ Mittelwind');
console.log(fails?fails+' FEHLER':'alle Strasi-Tests bestanden');process.exit(fails?1:0);
