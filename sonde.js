/* Seilsonde: Vergleich der Messung am Seil (Druck, Temperatur, Feuchte + GPS) mit den Wettermodellen.
   Rein rechnerischer Teil, ohne DOM – in Node testbar. Die Oberfläche steht in sondeui.js (nur für den Admin sichtbar).

   Ablauf:  CSV vom Core2  ->  Messprofil (T, RH, p über Höhe)  ->  Vergleich mit Modellprofil
            ->  Schichtverschiebung (liegt die Inversion/Feuchteschicht im Modell zu hoch oder zu tief?)
            ->  Windprofil aus GPS-Drift (der Ballon fährt mit dem Wind)  ->  korrigiertes Windprofil
            ->  Nachrechnung der geflogenen Höhen mit Modellwind und mit korrigiertem Wind, Vergleich mit dem echten Track.
   Einheiten: Höhen m MSL, Wind m/s (u = nach Osten, v = nach Norden), Druck hPa, Temperatur °C, Feuchte %. */
(function(root){
'use strict';
const R=Math.PI/180,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const PL=[1000,975,950,925,900,850,800,750,700,650,600,550,500,450,400];
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const vari=a=>{if(a.length<2)return 0;const m=mean(a);return a.reduce((s,x)=>s+(x-m)*(x-m),0)/a.length};
const med=a=>{if(!a.length)return null;const b=a.slice().sort((x,y)=>x-y),n=b.length;return n%2?b[(n-1)/2]:(b[n/2-1]+b[n/2])/2};
const uvOf=(kmh,d)=>{const m=kmh/3.6;return[-m*Math.sin(d*R),-m*Math.cos(d*R)]};
function advance(lat,lon,u,v,dt){const la=lat+v*dt/111320;return[la,lon+u*dt/(111320*Math.cos((lat+la)/2*R))]}
function distKm(a,b,c,d){const x=(d-b)*R*Math.cos((a+c)/2*R),y=(c-a)*R;return 6371*Math.hypot(x,y)}
function dewPoint(T,RH){const a=17.62,b=243.12,g=Math.log(Math.max(1,RH)/100)+a*T/(b+T);return b*g/(a-g)}

/* ---------- Einlesen ---------- */
/* Spalten (Core2-Firmware): ts (UTC-Sekunden), lat, lon, alt (GPS, m MSL), sat, p (hPa), t (°C), rh (%) */
function parseCsv(text){
  const lines=String(text||'').split(/\r?\n/).filter(l=>l.trim()&&!l.startsWith('#'));if(lines.length<2)return[];
  const h=lines[0].split(',').map(s=>s.trim().toLowerCase()),ix=n=>h.indexOf(n),out=[];
  const c={ts:ix('ts'),lat:ix('lat'),lon:ix('lon'),alt:ix('alt'),sat:ix('sat'),p:ix('p'),t:ix('t'),rh:ix('rh')};
  if(c.ts<0||c.p<0||c.t<0||c.rh<0)return[];
  for(let i=1;i<lines.length;i++){const f=lines[i].split(','),n=k=>c[k]>=0&&f[c[k]]!==''&&f[c[k]]!=null?+f[c[k]]:NaN;
    const r={t:n('ts')*1000,lat:n('lat'),lon:n('lon'),z:n('alt'),sat:n('sat'),p:n('p'),T:n('t'),RH:n('rh')};
    if(!(r.t>0)||!(r.p>300&&r.p<1100)||!(r.T>-60&&r.T<50)||!(r.RH>=0&&r.RH<=105))continue;
    r.gps=r.lat===r.lat&&r.lon===r.lon&&r.z===r.z&&(r.sat!==r.sat||r.sat>=4)&&Math.abs(r.lat)>0.001;out.push(r)}
  out.sort((a,b)=>a.t-b.t);return out;
}
function smooth(rows,key,n){const h=(n||5)>>1;return rows.map((r,i)=>{const a=[];for(let j=Math.max(0,i-h);j<=Math.min(rows.length-1,i+h);j++)if(rows[j][key]===rows[j][key])a.push(rows[j][key]);return mean(a)})}
/* Trägheit des Fühlers ausgleichen: x_wahr ≈ x + tau · dx/dt (tau: SHT30 in Hülse ca. 8–15 s, Temperatur ca. 5–8 s) */
function lagCorrect(x,t,tau){return x.map((v,i)=>{const a=Math.max(0,i-2),b=Math.min(x.length-1,i+2),dt=(t[b]-t[a])/1000;return dt>0?v+tau*(x[b]-x[a])/dt:v})}
function prepare(rows,o){o=o||{};
  const t=rows.map(r=>r.t),T=lagCorrect(smooth(rows,'T',5),t,o.tauT==null?6:o.tauT),H=lagCorrect(smooth(rows,'RH',5),t,o.tauH==null?10:o.tauH),P=smooth(rows,'p',5),Z=smooth(rows,'z',5);
  return rows.map((r,i)=>Object.assign({},r,{T:T[i],RH:clamp(H[i],0,100),p:P[i],z:r.gps?Z[i]:NaN}));
}

/* ---------- Messprofil ---------- */
function profile(rows,bin){bin=bin||50;const g=new Map();
  for(const r of rows){if(!(r.z===r.z))continue;const k=Math.round(r.z/bin)*bin;let a=g.get(k);if(!a)g.set(k,a={T:[],RH:[],p:[],z:[]});a.T.push(r.T);a.RH.push(r.RH);a.p.push(r.p);a.z.push(r.z)}
  const out=[];g.forEach((a,k)=>{if(a.T.length>=3)out.push({z:mean(a.z),T:med(a.T),RH:med(a.RH),p:med(a.p),n:a.T.length})});
  out.sort((a,b)=>a.z-b.z);for(const q of out)q.Td=dewPoint(q.T,q.RH);return out;
}
/* ---------- Wind aus GPS-Drift ---------- */
function windFromTrack(rows,win,step){win=(win||90)*1000;step=(step||30)*1000;const g=rows.filter(r=>r.gps),out=[];if(g.length<3)return out;
  let i=0;for(let t=g[0].t+win/2;t<=g[g.length-1].t-win/2;t+=step){
    while(i<g.length-1&&g[i].t<t-win/2)i++;let j=i;while(j<g.length-1&&g[j].t<t+win/2)j++;
    const a=g[i],b=g[j],dt=(b.t-a.t)/1000;if(dt<win/1000*0.6)continue;
    const la=(a.lat+b.lat)/2,u=(b.lon-a.lon)*111320*Math.cos(la*R)/dt,v=(b.lat-a.lat)*111320/dt;
    out.push({z:(a.z+b.z)/2,u,v,t:(a.t+b.t)/2})}
  return out;
}
/* ---------- Modellprofile aus Open-Meteo (hourly-Objekt h, Stundenindex i) ---------- */
function modelProfile(h,i,elev,levels){const pts=[],miss=[];
  const g=k=>h[k]&&h[k][i]!=null?h[k][i]:null;
  const T2=g('temperature_2m'),RH2=g('relative_humidity_2m'),Ps=g('surface_pressure');
  if(T2!=null&&RH2!=null&&Ps!=null)pts.push({z:elev,T:T2,RH:RH2,p:Ps});else miss.push('Boden');
  for(const p of levels||PL){const z=g('geopotential_height_'+p+'hPa'),T=g('temperature_'+p+'hPa'),RH=g('relative_humidity_'+p+'hPa');
    if(z==null||T==null||RH==null){miss.push(p+'hPa');continue}if(z>elev+40)pts.push({z,T,RH,p})}
  pts.sort((a,b)=>a.z-b.z);return{pts,miss};
}
function modelWind(h,i,elev,levels){const pts=[],g=k=>h[k]&&h[k][i]!=null?h[k][i]:null;
  for(const a of[10,80,120,180]){const s=g('wind_speed_'+a+'m'),d=g('wind_direction_'+a+'m');if(s!=null&&d!=null)pts.push([elev+a].concat(uvOf(s,d)))}
  const top=pts.length?pts[pts.length-1][0]:elev;
  for(const p of levels||PL){const z=g('geopotential_height_'+p+'hPa'),s=g('wind_speed_'+p+'hPa'),d=g('wind_direction_'+p+'hPa');if(z!=null&&s!=null&&d!=null&&z>top+50)pts.push([z].concat(uvOf(s,d)))}
  pts.sort((a,b)=>a[0]-b[0]);return pts;
}
/* lineare Interpolation, ausserhalb konstant */
function lin(pts,z,k){if(!pts.length)return null;const f=q=>k?q[k]:q;if(z<=pts[0].z)return pts[0][k];for(let i=1;i<pts.length;i++)if(z<=pts[i].z){const a=pts[i-1],b=pts[i],w=(z-a.z)/((b.z-a.z)||1);return a[k]+(b[k]-a[k])*w}return pts[pts.length-1][k]}
function inRange(pts,z){return pts.length>1&&z>=pts[0].z&&z<=pts[pts.length-1].z}
function profAt(p,z){if(!p.length)return[0,0];if(z<=p[0][0])return[p[0][1],p[0][2]];for(let i=1;i<p.length;i++)if(z<=p[i][0]){const a=p[i-1],b=p[i],w=(z-a[0])/((b[0]-a[0])||1);return[a[1]+(b[1]-a[1])*w,a[2]+(b[2]-a[2])*w]}const l=p[p.length-1];return[l[1],l[2]]}
function lnpInterp(pts,p){/* Modellhöhe, auf der der Druck p herrscht */const a=pts.filter(q=>q.p!=null).map(q=>({z:q.z,l:Math.log(q.p)})).sort((x,y)=>y.l-x.l),l=Math.log(p);
  if(a.length<2||l>a[0].l||l<a[a.length-1].l)return null;for(let i=1;i<a.length;i++)if(l>=a[i].l){const u=a[i-1],v=a[i],w=(l-u.l)/((v.l-u.l)||1);return u.z+(v.z-u.z)*w}return null}

/* ---------- Vergleich ---------- */
function compare(meas,model){const d={T:[],RH:[],p:[],zp:[]},rows=[];
  for(const m of meas){if(!inRange(model,m.z))continue;
    const dT=m.T-lin(model,m.z,'T'),dR=m.RH-lin(model,m.z,'RH'),mp=Math.exp(lin(model.map(q=>({z:q.z,lp:Math.log(q.p)})),m.z,'lp')),dP=m.p-mp;
    d.T.push(dT);d.RH.push(dR);d.p.push(dP);const zp=lnpInterp(model,m.p);if(zp!=null)d.zp.push(zp-m.z);
    rows.push({z:m.z,dT,dRH:dR,dP})}
  return{n:rows.length,rows,biasT:mean(d.T),biasRH:mean(d.RH),biasP:mean(d.p),rmsT:d.T.length?Math.sqrt(mean(d.T.map(x=>x*x))):null,rmsRH:d.RH.length?Math.sqrt(mean(d.RH.map(x=>x*x))):null,dzP:mean(d.zp)};
}
/* Vertikalverschiebung des Modells (m): Modell(z − dz) passt am besten zur Messung. dz > 0: die Schichten liegen in Wirklichkeit höher als im Modell.
   Verglichen wird nur die Struktur (Mittelwert je Kandidat abgezogen) – ein reiner Temperaturversatz verschiebt keine Schichten. */
function shiftFit(meas,model,o){o=o||{};const lim=o.lim||600,step=o.step||25,span=meas.length?meas[meas.length-1].z-meas[0].z:0;
  const res={dz:0,span,ok:false,gain:0,cost0:null,cost:null};if(span<(o.minSpan||250)||meas.length<6)return res;
  const cost=dz=>{const rT=[],rH=[];for(const m of meas){const zz=m.z-dz;if(!inRange(model,zz))continue;rT.push(m.T-lin(model,zz,'T'));rH.push(m.RH-lin(model,zz,'RH'))}
    if(rT.length<Math.max(5,meas.length*0.6))return null;return vari(rT)/4+vari(rH)/144+Math.pow(dz/900,2)};
  const c0=cost(0);let best=0,bc=c0;if(c0==null)return res;
  for(let dz=-lim;dz<=lim;dz+=step){const c=cost(dz);if(c!=null&&c<bc){bc=c;best=dz}}
  res.cost0=c0;res.cost=bc;res.gain=c0>0?1-bc/c0:0;res.dz=res.gain>=(o.minGain||0.25)?best:0;res.ok=res.dz!==0;res.dzRaw=best;return res;
}
/* Windvergleich: Mittel der Vektordifferenz (km/h) zwischen GPS-Drift und Modell (ggf. verschoben) */
function windDiff(mw,model,dz){const d=[];for(const w of mw){const m=profAt(model,w.z-(dz||0));d.push(Math.hypot(w.u-m[0],w.v-m[1])*3.6)}return d.length?{n:d.length,mean:mean(d),max:Math.max.apply(null,d)}:{n:0,mean:null,max:null}}
function windShiftFit(mw,model,o){o=o||{};const lim=o.lim||600,step=o.step||50;if(mw.length<4)return{dz:0,ok:false};
  let best=0,bc=windDiff(mw,model,0).mean;const c0=bc;
  for(let dz=-lim;dz<=lim;dz+=step){const c=windDiff(mw,model,dz).mean+Math.abs(dz)/400;if(c<bc){bc=c;best=dz}}
  return{dz:best,c0,c:bc,gain:c0>0?1-bc/c0:0}}
/* Korrigiertes Windprofil: im gemessenen Bereich die gemessene Drift, darüber das verschobene Modell mit abklingendem Versatz.
   Rückgabe: Funktion z -> [u,v] */
function correctWind(model,mw,dz,o){o=o||{};const L=o.decay||1500;
  const sh=z=>profAt(model,z-(dz||0));if(mw.length<3)return sh;
  const s=mw.slice().sort((a,b)=>a.z-b.z),lo=s[0].z,hi=s[s.length-1].z,top=s.slice(-3),bu=mean(top.map(w=>w.u-sh(w.z)[0])),bv=mean(top.map(w=>w.v-sh(w.z)[1])),
    bot=s.slice(0,3),b0u=mean(bot.map(w=>w.u-sh(w.z)[0])),b0v=mean(bot.map(w=>w.v-sh(w.z)[1]));
  return z=>{const m=sh(z);
    if(z>hi){const f=Math.exp(-(z-hi)/L);return[m[0]+bu*f,m[1]+bv*f]}
    if(z<lo){const f=Math.exp(-(lo-z)/400);return[m[0]+b0u*f,m[1]+b0v*f]}
    let a=s[0],b=s[s.length-1];for(let i=1;i<s.length;i++)if(z<=s[i].z){a=s[i-1];b=s[i];break}
    const w=(z-a.z)/((b.z-a.z)||1);return[a.u+(b.u-a.u)*w,a.v+(b.v-a.v)*w]};
}
/* ---------- Nachrechnung der geflogenen Höhenfolge ---------- */
function replay(wind,rows,o){o=o||{};const g=rows.filter(r=>r.gps);if(g.length<3)return[];const dtMax=o.dtMax||20;
  let lat=g[0].lat,lon=g[0].lon;const path=[{lat,lon,t:g[0].t,z:g[0].z}];
  for(let i=1;i<g.length;i++){let dt=(g[i].t-g[i-1].t)/1000;if(dt<=0)continue;if(dt>dtMax*3)dt=dtMax;
    const z1=g[i].z,w=wind((g[i-1].z+z1)/2),n=advance(lat,lon,w[0],w[1],dt);lat=n[0];lon=n[1];path.push({lat,lon,t:g[i].t,z:z1})}
  return path;
}
function endErr(path,rows){const g=rows.filter(r=>r.gps),e=g[g.length-1],p=path[path.length-1];return e&&p?distKm(e.lat,e.lon,p.lat,p.lon):null}
function meanErr(path,rows){const g=rows.filter(r=>r.gps);if(!path.length||g.length!==path.length)return null;let s=0;for(let i=0;i<g.length;i++)s+=distKm(g[i].lat,g[i].lon,path[i].lat,path[i].lon);return s/g.length}

/* ---------- Gesamtauswertung ---------- */
/* in: CSV-Text, mod: {prof:[{z,T,RH,p}], wind:[[z,u,v]], elev, t (Stundenzeit der Modelldaten, ms)} */
function analyze(csv,mod,o){o=o||{};
  const raw=parseCsv(csv);if(raw.length<30)return{err:'Zu wenige gültige Messzeilen ('+raw.length+'). Erwartet: Datei vom Core2 mit ts, lat, lon, alt, sat, p, t, rh.'};
  const rows=prepare(raw,o),prof=profile(rows,o.bin||50);if(prof.length<6)return{err:'Das Profil ist zu kurz (weniger als 6 Höhenstufen mit GPS-Höhe).'};
  const cmp=compare(prof,mod.prof),sh=shiftFit(prof,mod.prof,o),mw=windFromTrack(rows),wd0=windDiff(mw,mod.wind,0),wsh=windShiftFit(mw,mod.wind);
  const notes=[];
  /* Verschiebung: Struktur (T/RH) und Wind getrennt bestimmt; gilt nur, wenn Struktur eine Verschiebung stützt */
  let dz=sh.dz;if(!sh.ok&&wsh.gain>0.35&&Math.abs(wsh.dz)>=100){dz=wsh.dz;notes.push('Verschiebung nur aus dem Wind abgeleitet ('+dz+' m) – Temperatur und Feuchte zeigen keine Schicht.')}
  const wdS=windDiff(mw,mod.wind,dz);
  const cw=correctWind(mod.wind,mw,dz),mf=z=>profAt(mod.wind,z),
    real=rows.filter(r=>r.gps).map(r=>({lat:r.lat,lon:r.lon,t:r.t,z:r.z})),pM=replay(mf,rows),pC=replay(cw,rows),
    eM=endErr(pM,rows),eC=endErr(pC,rows),aM=meanErr(pM,rows),aC=meanErr(pC,rows);
  /* Urteil: Mass der Abweichung in Vielfachen der Toleranz */
  const sc=Math.max(Math.abs(cmp.biasT||0)/2,Math.abs(cmp.biasRH||0)/10,Math.abs(cmp.biasP||0)/2,(Math.abs(dz)||0)/200,(wd0.mean||0)/8);
  const level=sc<=1?0:sc<=2?1:2;
  if(cmp.n<6)notes.push('Nur '+cmp.n+' Stufen liegen im Höhenbereich des Modells – Vergleich unsicher.');
  if(mod.miss&&mod.miss.length)notes.push('Im Modell fehlen: '+mod.miss.join(', ')+'.');
  if(!sh.ok&&sh.span<250)notes.push('Vertikale Messstrecke unter 250 m – keine Schichtverschiebung bestimmt.');
  return{rows:rows.length,prof,cmp,shift:sh,dz,wind:{meas:mw,d0:wd0,dS:wdS,fit:wsh},level,score:sc,
    paths:{real,model:pM,corr:pC},err:null,errKm:{endModel:eM,endCorr:eC,avgModel:aM,avgCorr:aC},corr:cw,notes};
}
const API={PL,parseCsv,prepare,smooth,lagCorrect,profile,windFromTrack,modelProfile,modelWind,compare,shiftFit,windDiff,windShiftFit,correctWind,replay,endErr,meanErr,analyze,dewPoint,profAt,uvOf,advance,distKm};
if(typeof module!=='undefined'&&module.exports)module.exports=API;root.Sonde=API;
})(typeof globalThis!=='undefined'?globalThis:this);
