/* Strasi-Modell: statistische Korrektur der Wettermodelle mit den Messungen der letzten 3 Tage (Bodenwerte).
   Rein rechnerischer Teil, ohne DOM – in Node testbar. */
(function(root){
'use strict';
const MODS=[['icon_d2','ICON-D2'],['icon_eu','ICON-EU'],['ecmwf_ifs025','ECMWF'],['gfs_seamless','GFS']];
const VARS=['wind_speed_10m','wind_direction_10m','wind_gusts_10m','temperature_2m','dew_point_2m'];
const R=Math.PI/180,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const angd=(a,b)=>{let d=(a-b)%360;if(d>180)d-=360;if(d<-180)d+=360;return d};
/* Ortsstunde (Zürich) je Zeitpunkt. Audit C 17.12.2026: vorher wurde der Versatz einmal gemerkt – über die Sommer-/Winterzeit-Umstellung
   (Messreihe der letzten 3 Tage, lange offene Sitzung) lagen die Stunden dann um 1 h in der falschen Tageszeit-Klasse */
let _hf=null;function locHour(t){try{_hf=_hf||new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Europe/Zurich'});return(+_hf.format(new Date(t)))%24}catch(e){return(new Date(t).getUTCHours()+1)%24}}
/* Tageszeit-Klassen: 0 Nacht, 1 Morgen (5–10), 2 Tag (10–16), 3 Abend (16–21) */
const bucket=t=>{const h=locHour(t);return h>=5&&h<10?1:h>=10&&h<16?2:h>=16&&h<21?3:0};
/* 10-Minuten-Messreihe -> Stundenwerte (Mittel der Stunde ±30 min, Böe = Maximum, Richtung vektoriell) */
function hourlyObs(series){
  const c=series.columns,ix=n=>c.indexOf(n),iT=ix('ts'),iD=ix('wind_dir'),iW=ix('wind_mean'),iG=ix('gust'),iTe=ix('temp'),iTd=ix('dewpoint'),acc=new Map();
  for(const r of series.rows||[]){const H=Math.round(r[iT]/3600)*3600000;let a=acc.get(H);if(!a)acc.set(H,a={w:0,nw:0,g:null,u:0,v:0,T:0,nT:0,Td:0,nTd:0});
    const w=r[iW],d=r[iD];if(w!=null){a.w+=w;a.nw++;if(d!=null){a.u+=w*Math.sin(d*R);a.v+=w*Math.cos(d*R)}}
    if(r[iG]!=null)a.g=a.g==null?r[iG]:Math.max(a.g,r[iG]);if(r[iTe]!=null){a.T+=r[iTe];a.nT++}if(r[iTd]!=null){a.Td+=r[iTd];a.nTd++}}
  const out=new Map();acc.forEach((a,H)=>{if(a.nw<3)return;const w=a.w/a.nw;out.set(H,{w,g:a.g,d:Math.hypot(a.u,a.v)>0.5?(Math.atan2(a.u,a.v)/R+360)%360:null,T:a.nT?a.T/a.nT:null,Td:a.nTd?a.Td/a.nTd:null})});
  return out;
}
/* Open-Meteo-Antwort (models=…) eines Orts -> {t[], m:{modell:{w,g,d,T,Td}}} */
function modelSeries(loc){
  const t=loc.hourly.time.map(s=>Date.parse(s+':00Z')-(loc.utc_offset_seconds||0)*1000),m={};
  for(const[id]of MODS){const g=v=>loc.hourly[v+'_'+id]||null,w=g(VARS[0]);if(!w||!w.some(x=>x!=null))continue;m[id]={w,d:g(VARS[1]),g:g(VARS[2]),T:g(VARS[3]),Td:g(VARS[4])}}
  return{t,m};
}
function pairs(obs,ms,id,t0,t1){const M=ms.m[id],out=[];if(!M)return out;
  for(let i=0;i<ms.t.length;i++){const t=ms.t[i];if(t<t0||t>t1||M.w[i]==null)continue;const o=obs.get(t);if(!o)continue;
    out.push({t,o,m:{w:M.w[i],d:M.d?M.d[i]:null,g:M.g?M.g[i]:null,T:M.T?M.T[i]:null,Td:M.Td?M.Td[i]:null}})}
  return out}
function fit(ps){
  const mk=sel=>{let so=0,sm=0,n=0,go=0,gm=0,ng=0,su=0,sv=0,nd=0,dT=0,nT=0,dTd=0,nTd=0;
    for(const p of ps){if(!sel(p))continue;n++;so+=p.o.w;sm+=p.m.w;
      if(p.o.g!=null&&p.m.g!=null){go+=p.o.g;gm+=p.m.g;ng++}
      if(p.o.d!=null&&p.m.d!=null&&p.o.w>=3&&p.m.w>=2){const x=angd(p.o.d,p.m.d)*R;su+=p.o.w*Math.sin(x);sv+=p.o.w*Math.cos(x);nd++}
      if(p.o.T!=null&&p.m.T!=null){dT+=p.o.T-p.m.T;nT++}if(p.o.Td!=null&&p.m.Td!=null){dTd+=p.o.Td-p.m.Td;nTd++}}
    return{n,k:n>=6&&sm>3?clamp(so/sm,0.3,2.5):null,kg:ng>=6&&gm>3?clamp(go/gm,0.3,2.5):null,dd:nd>=6?Math.atan2(su,sv)/R:null,dT:nT>=6?dT/nT:null,dTd:nTd>=6?dTd/nTd:null}};
  const all=mk(()=>true),b=[0,1,2,3].map(i=>mk(p=>bucket(p.t)===i)),pick=(i,f,def)=>b[i][f]!=null?b[i][f]:all[f]!=null?all[f]:def;
  return{n:all.n,b:[0,1,2,3].map(i=>({k:pick(i,'k',1),kg:pick(i,'kg',1),dd:pick(i,'dd',0),dT:pick(i,'dT',0),dTd:pick(i,'dTd',0)})),all:{k:all.k==null?1:all.k,kg:all.kg==null?1:all.kg,dd:all.dd||0,dT:all.dT||0,dTd:all.dTd||0}};
}
function apply(c,t,m){const b=c.b[bucket(t)];return{w:m.w==null?null:m.w*b.k,g:m.g==null?null:Math.max(m.g*b.kg,m.w==null?0:m.w*b.k),d:m.d==null?null:(m.d+b.dd+360)%360,T:m.T==null?null:m.T+b.dT,Td:m.Td==null?null:Math.min(m.Td+b.dTd,m.T==null?99:m.T+b.dT)}}
function mae(ps,c){let ew=0,n=0,ed=0,nd=0,eT=0,nT=0;for(const p of ps){const f=c?apply(c,p.t,p.m):p.m;ew+=Math.abs(p.o.w-f.w);n++;
    if(p.o.d!=null&&f.d!=null&&p.o.w>=3){ed+=Math.abs(angd(p.o.d,f.d));nd++}if(p.o.T!=null&&f.T!=null){eT+=Math.abs(p.o.T-f.T);nT++}}
  return{n,w:n?ew/n:null,d:nd>=3?ed/nd:null,T:nT?eT/nT:null}}
/* Training: ältere Daten -> Korrektur, letzte 24 h -> ehrliche Prüfung; danach Korrektur aus allen Daten */
function train(ps,now){const cut=now-24*3600000,tr=ps.filter(p=>p.t<cut),te=ps.filter(p=>p.t>=cut);
  const c0=tr.length>=12?fit(tr):null;return{n:ps.length,nTest:te.length,raw:mae(te,null),cor:c0?mae(te,c0):null,corr:fit(ps)}}
/* stations: [{st:{name,lat,lon,height},obs:Map,ms}], site:{lat,lon,elev}, siteMs: modelSeries am Startplatz, dist(km)-Funktion */
function build(stations,site,siteMs,now,dist){
  const t0=now-3.1*86400000,ver=[],perModel={};
  for(const S of stations){const d=dist(site.lat,site.lon,S.st.lat,S.st.lon),ws=Math.exp(-d/15)*Math.exp(-Math.abs((S.st.height||site.elev)-site.elev)/300);
    for(const[id,name]of MODS){const ps=pairs(S.obs,S.ms,id,t0,now);if(ps.length<18)continue;const tr=train(ps,now);
      ver.push({st:S.st.name,d,h:S.st.height,id,name,ws,tr});(perModel[id]=perModel[id]||[]).push({ws,tr})}}
  const mods=[];
  for(const[id,name]of MODS){const L=perModel[id];if(!L||!siteMs.m[id])continue;const W=L.reduce((s,x)=>s+x.ws,0)||1;
    const avg=(i,f,log)=>{let s=0;for(const x of L){const v=x.tr.corr.b[i][f];s+=x.ws*(log?Math.log(v):v)}return log?Math.exp(s/W):s/W};
    const dd=i=>{let su=0,sv=0;for(const x of L){const a=x.tr.corr.b[i].dd*R;su+=x.ws*Math.sin(a);sv+=x.ws*Math.cos(a)}return Math.atan2(su,sv)/R};
    const corr={b:[0,1,2,3].map(i=>({k:avg(i,'k',1),kg:avg(i,'kg',1),dd:dd(i),dT:avg(i,'dT'),dTd:avg(i,'dTd')}))};
    let e=0,er=0,ne=0;for(const x of L){const c=x.tr.cor||x.tr.raw;if(c&&c.w!=null){e+=x.ws*c.w;ne+=x.ws}if(x.tr.raw.w!=null)er+=x.ws*x.tr.raw.w}
    const maeC=ne?e/ne:3,maeR=ne?er/ne:3;mods.push({id,name,corr,maeC,maeR,wt:1/Math.pow(maeC+0.5,2)})}
  const sw=mods.reduce((s,m)=>s+m.wt,0)||1;mods.forEach(m=>m.share=m.wt/sw);
  const n=siteMs.t.length,fc={t:siteMs.t,w:new Array(n).fill(null),g:new Array(n).fill(null),d:new Array(n).fill(null),T:new Array(n).fill(null),Td:new Array(n).fill(null),nm:new Array(n).fill(0)};
  for(let i=0;i<n;i++){let W=0,w=0,g=0,gW=0,u=0,v=0,T=0,TW=0,Td=0,TdW=0;
    for(const m of mods){const M=siteMs.m[m.id];if(M.w[i]==null)continue;const f=apply(m.corr,fc.t[i],{w:M.w[i],d:M.d?M.d[i]:null,g:M.g?M.g[i]:null,T:M.T?M.T[i]:null,Td:M.Td?M.Td[i]:null});
      W+=m.wt;w+=m.wt*f.w;if(f.g!=null){g+=m.wt*f.g;gW+=m.wt}if(f.d!=null){u+=m.wt*f.w*Math.sin(f.d*R);v+=m.wt*f.w*Math.cos(f.d*R)}if(f.T!=null){T+=m.wt*f.T;TW+=m.wt}if(f.Td!=null){Td+=m.wt*f.Td;TdW+=m.wt}fc.nm[i]++}
    if(!W)continue;fc.w[i]=w/W;fc.g[i]=gW?Math.max(g/gW,fc.w[i]):null;fc.d[i]=Math.hypot(u,v)>1e-6?(Math.atan2(u,v)/R+360)%360:null;fc.T[i]=TW?T/TW:null;fc.Td[i]=TdW?Td/TdW:null}
  return{ver,mods,fc,now};
}
/* Ensemble: je Stunde Quantile und Risiko (Anteil Läufe über Rot-Grenzwert), Läufe mit Korrektur c (Tageszeit) */
function ensemble(loc,c,th){
  const H=loc.hourly,off=(loc.utc_offset_seconds||0)*1000,t=H.time.map(s=>Date.parse(s+':00Z')-off),mem=[];
  for(const k of Object.keys(H)){const m=k.match(/^wind_speed_10m(_member\d+)?$/);if(m)mem.push(m[1]||'')}
  const q=(a,p)=>{if(!a.length)return null;a.sort((x,y)=>x-y);const i=(a.length-1)*p,lo=Math.floor(i);return a[lo]+(a[Math.min(a.length-1,lo+1)]-a[lo])*(i-lo)};
  const byT=new Map(),rows=[];
  t.forEach((tt,i)=>{const W=[],G=[],S=[];let nw=0,ng=0,nf=0,n=0;const b=c?c.b[bucket(tt)]:null;
    for(const m of mem){let w=(H['wind_speed_10m'+m]||[])[i],g=(H['wind_gusts_10m'+m]||[])[i],T=(H['temperature_2m'+m]||[])[i],Td=(H['dew_point_2m'+m]||[])[i];if(w==null)continue;
      if(b){w*=b.k;if(g!=null)g=Math.max(g*b.kg,w);if(T!=null)T+=b.dT;if(Td!=null)Td+=b.dTd}
      n++;W.push(w);if(g!=null)G.push(g);if(w>th.wNo)nw++;if(g!=null&&g>th.gNo)ng++;if(T!=null&&Td!=null){S.push(T-Td);if(T-Td<1.5)nf++}}
    if(!n)return;const r={t:tt,n,w50:q(W.slice(),.5),w75:q(W.slice(),.75),w90:q(W.slice(),.9),g75:q(G.slice(),.75),g90:q(G.slice(),.9),pW:nw/n,pG:ng/n,pFog:S.length?nf/n:null};byT.set(tt,r);rows.push(r)});
  return{n:mem.length,byT,rows};
}
function ensWin(E,ts,th){const rs=ts.map(t=>E.byT.get(t)).filter(Boolean);if(!rs.length)return null;
  const pW=Math.max.apply(null,rs.map(r=>Math.max(r.pW,r.pG))),pF=Math.max.apply(null,rs.map(r=>r.pFog||0));
  const lv=pW>=0.3?2:pW>=0.1||pF>=0.5?1:0;return{lv,pW,pF,txt:Math.round(pW*100)+' % Wind-/Böenrisiko'+(pF>=0.2?', '+Math.round(pF*100)+' % Nebelgefahr':'')}}
root.Strasi={ensemble,ensWin,MODS,VARS,bucket,hourlyObs,modelSeries,pairs,fit,apply,mae,train,build,angd};
})(typeof window!=='undefined'?window:globalThis);
