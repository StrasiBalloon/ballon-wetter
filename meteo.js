/* Meteogramm für den gewählten Startplatz und Tag: Wind/Böen mit Ampelbändern, Temperatur/Taupunkt, Wolken, Niederschlag */
(function(){
'use strict';
const W=window.BW,B=window.B,$=s=>document.querySelector(s),esc=W.esc,p2=n=>String(n).padStart(2,'0');
function gram(S,ev,th,selH){
  const hrs=[];for(let x=4;x<=21;x++){const i=S.hIdx[ev.date+'T'+p2(x)+':00'];if(i!=null)hrs.push({x,i})}if(hrs.length<3)return'';
  const h=S.h,n=hrs.length,Wd=Math.max(600,Math.min(980,(window.innerWidth||980)-40)),L=42,R=12,cw=(Wd-L-R)/n,X=k=>L+cw*(k+0.5);
  const yW0=30,hW=118,yT0=yW0+hW+30,hT=84,yC0=yT0+hT+26,hC=16,yP0=yC0+3*hC+8,hP=30,Hh=yP0+hP+24;
  const g=(k,v)=>h[v]?h[v][hrs[k].i]:null,srH=+ev.sr.slice(11,13)+(+ev.sr.slice(14,16))/60,ssH=+ev.ss.slice(11,13)+(+ev.ss.slice(14,16))/60,xh=x=>L+cw*(x-hrs[0].x+0.5);
  let s='<div class="chartx"><svg viewBox="0 0 '+Wd+' '+Hh+'" class="chart mgram" role="img" aria-label="Meteogramm">';
  /* Nacht, Fenster, gewählte Stunde */
  const x0=L,x1=Wd-R,nl=Math.max(x0,Math.min(x1,xh(srH))),nr=Math.max(x0,Math.min(x1,xh(ssH)));
  s+='<rect x="'+x0+'" y="'+(yW0-14)+'" width="'+(nl-x0)+'" height="'+(Hh-yW0-6)+'" fill="rgba(60,80,120,.13)"/><rect x="'+nr+'" y="'+(yW0-14)+'" width="'+(x1-nr)+'" height="'+(Hh-yW0-6)+'" fill="rgba(60,80,120,.13)"/>';
  s+='<text x="'+(nl+3)+'" y="'+(yW0-4)+'" font-size="10" fill="var(--mut)">☀ '+ev.sr.slice(11,16)+'</text><text x="'+(nr-3)+'" y="'+(yW0-4)+'" font-size="10" text-anchor="end" fill="var(--mut)">'+ev.ss.slice(11,16)+' ☾</text>';
  const wk=hrs.map((q,k)=>ev.hrs.includes(q.x)?k:-1).filter(k=>k>=0);
  if(wk.length)s+='<rect x="'+(L+cw*wk[0])+'" y="'+(yW0-14)+'" width="'+(cw*wk.length)+'" height="'+(Hh-yW0-8)+'" fill="none" stroke="var(--acc)" stroke-width="2" rx="5"/><text x="'+(L+cw*(wk[0]+wk.length/2))+'" y="'+(yW0-18)+'" font-size="11" font-weight="700" text-anchor="middle" fill="var(--acc)">Fahrtfenster</text>';
  /* Wind */
  const wmax=Math.max(th.wNo*1.6,...hrs.map((_,k)=>g(k,'wind_gusts_10m')||0),...hrs.map((_,k)=>g(k,'wind_speed_10m')||0))*1.08,YW=v=>yW0+hW*(1-Math.min(v,wmax)/wmax);
  const band=(a,b,c)=>b>a?'<rect x="'+L+'" y="'+YW(b)+'" width="'+(Wd-L-R)+'" height="'+(YW(a)-YW(b))+'" fill="'+c+'"/>':'';
  s+=band(0,th.wGo,'rgba(24,134,75,.13)')+band(th.wGo,th.wNo,'rgba(224,165,44,.16)')+band(th.wNo,wmax,'rgba(207,46,34,.13)');
  for(const v of[th.wGo,th.wNo])s+='<text x="'+(L-5)+'" y="'+(YW(v)+4)+'" font-size="10.5" text-anchor="end" fill="var(--mut)">'+v+'</text>';
  s+='<text x="4" y="'+(yW0+10)+'" font-size="10.5" fill="var(--mut)">km/h</text><text x="'+(L+5)+'" y="'+(yW0+12)+'" font-size="11" font-weight="700" fill="var(--fg)">Bodenwind · gestrichelt = Böen</text>';
  const pl=(v,Y)=>hrs.map((_,k)=>{const y=g(k,v);return y==null?null:X(k).toFixed(1)+','+Y(y).toFixed(1)}).filter(Boolean).join(' ');
  s+='<polyline fill="none" stroke="#d9641a" stroke-width="1.8" stroke-dasharray="5 4" points="'+pl('wind_gusts_10m',YW)+'"/><polyline fill="none" stroke="var(--fg)" stroke-width="2.6" stroke-linejoin="round" points="'+pl('wind_speed_10m',YW)+'"/>';
  hrs.forEach((q,k)=>{const w=g(k,'wind_speed_10m'),gu=g(k,'wind_gusts_10m'),d=g(k,'wind_direction_10m');if(w==null)return;
    const lv=(gu!=null&&gu>th.gNo)||w>th.wNo?2:(gu!=null&&gu>th.gGo)||w>th.wGo?1:0,col=['var(--go)','var(--warn)','var(--no)'][lv];
    s+='<circle cx="'+X(k)+'" cy="'+YW(w)+'" r="3.4" fill="'+col+'" stroke="var(--card)" stroke-width="1.2"/><text x="'+X(k)+'" y="'+(YW(Math.max(w,gu||0))-7)+'" font-size="10.5" text-anchor="middle" fill="var(--fg)">'+Math.round(w)+(gu!=null?'<tspan fill="#d9641a">|'+Math.round(gu)+'</tspan>':'')+'</text>';
    if(d!=null)s+='<g transform="translate('+X(k)+','+(yW0+hW+13)+') rotate('+Math.round(d+180)+')"><path d="M0 7V-7M-4 -2 0 -7 4 -2" fill="none" stroke="'+col+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>'});
  /* Temperatur / Taupunkt */
  const tv=hrs.map((_,k)=>g(k,'temperature_2m')).concat(hrs.map((_,k)=>g(k,'dew_point_2m'))).filter(v=>v!=null),tmn=Math.floor(Math.min(...tv)-1),tmx=Math.ceil(Math.max(...tv)+1),YT=v=>yT0+hT*(1-(v-tmn)/(tmx-tmn));
  s+='<text x="'+(L+5)+'" y="'+(yT0+2)+'" font-size="11" font-weight="700" fill="var(--fg)">Temperatur <tspan fill="#cf2e22">━</tspan> · Taupunkt <tspan fill="#1f77c9">━</tspan> · grau = Nebelgefahr</text>';
  for(const v of[tmn,Math.round((tmn+tmx)/2),tmx])s+='<line x1="'+L+'" x2="'+(Wd-R)+'" y1="'+YT(v)+'" y2="'+YT(v)+'" stroke="var(--line)" stroke-width=".6"/><text x="'+(L-5)+'" y="'+(YT(v)+4)+'" font-size="10.5" text-anchor="end" fill="var(--mut)">'+v+'°</text>';
  hrs.forEach((q,k)=>{const t=g(k,'temperature_2m'),d=g(k,'dew_point_2m');if(t!=null&&d!=null&&t-d<th.spread)s+='<rect x="'+(L+cw*k)+'" y="'+(yT0+6)+'" width="'+cw+'" height="'+(hT-6)+'" fill="rgba(120,130,145,.3)"/>'});
  s+='<polyline fill="none" stroke="#1f77c9" stroke-width="2" points="'+pl('dew_point_2m',YT)+'"/><polyline fill="none" stroke="#cf2e22" stroke-width="2.2" points="'+pl('temperature_2m',YT)+'"/>';
  /* Wolken */
  [['cloud_cover_high','hoch'],['cloud_cover_mid','mittel'],['cloud_cover_low','tief']].forEach((c,r)=>{const y=yC0+r*hC;s+='<text x="'+(L-5)+'" y="'+(y+hC-4)+'" font-size="10.5" text-anchor="end" fill="var(--mut)">'+c[1]+'</text>';
    hrs.forEach((q,k)=>{const v=g(k,c[0])||0;s+='<rect x="'+(L+cw*k+0.5)+'" y="'+(y+0.5)+'" width="'+(cw-1)+'" height="'+(hC-1)+'" fill="rgba(var(--cloud),'+(v/100*0.9).toFixed(2)+')" stroke="var(--line)" stroke-width=".4"><title>Wolken '+c[1]+' '+Math.round(v)+' %</title></rect>'})});
  s+='<text x="'+(L+5)+'" y="'+(yC0-5)+'" font-size="11" font-weight="700" fill="var(--fg)">Wolken</text>';
  /* Niederschlag */
  const pm=Math.max(1,...hrs.map((_,k)=>g(k,'precipitation')||0));s+='<text x="'+(L-5)+'" y="'+(yP0+hP-3)+'" font-size="10.5" text-anchor="end" fill="var(--mut)">mm</text>';
  hrs.forEach((q,k)=>{const v=g(k,'precipitation')||0;if(v>0.04){const hh=Math.max(3,hP*v/pm);s+='<rect x="'+(L+cw*k+cw*0.2)+'" y="'+(yP0+hP-hh)+'" width="'+(cw*0.6)+'" height="'+hh+'" fill="#1f77c9"/><text x="'+X(k)+'" y="'+(yP0+hP-hh-2)+'" font-size="10" text-anchor="middle" fill="#1f77c9">'+v.toFixed(1)+'</text>'}});
  s+='<line x1="'+L+'" x2="'+(Wd-R)+'" y1="'+(yP0+hP)+'" y2="'+(yP0+hP)+'" stroke="var(--line)"/>';
  /* Stunden */
  hrs.forEach((q,k)=>{const sel=q.x===selH;s+='<text x="'+X(k)+'" y="'+(Hh-6)+'" font-size="11.5" text-anchor="middle" font-weight="'+(sel?800:500)+'" fill="'+(sel?'var(--acc)':'var(--fg)')+'">'+p2(q.x)+'</text>'+(sel?'<line x1="'+X(k)+'" x2="'+X(k)+'" y1="'+yW0+'" y2="'+(yP0+hP)+'" stroke="var(--acc)" stroke-width="1.4" stroke-dasharray="3 3"/>':'')+
    '<rect data-mgh="'+q.x+'" x="'+(L+cw*k)+'" y="'+yW0+'" width="'+cw+'" height="'+(Hh-yW0)+'" fill="transparent" style="cursor:pointer"><title>'+p2(q.x)+':00 – als Startzeit wählen</title></rect>'});
  return s+'</svg></div>'}
function region(){const el=$('#r-meteo');if(!el)return;const ST=W.ST,Q=W.Q;if(!ST.surf){el.innerHTML='';return}
  const S=W.S1(Q.site);if(!S){el.innerHTML='';return}const ev=B.evalWin(S,Q.day||0,Q.win,W.SET.th);if(!ev){el.innerHTML='';return}
  const g=gram(S,ev,W.SET.th,Q.hour);el.innerHTML=g?'<div class="card"><h2>Tagesverlauf · '+esc(S.n)+' · '+esc(W.fDay(ev.start))+'</h2>'+g+'<div class="note">Grün/gelb/rot = deine Grenzwerte für den Bodenwind. Pfeil = wohin der Wind weht. Stunde antippen = Startzeit für die Trajektorien.</div></div>':''}
document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('[data-mgh]');if(!b)return;W.Q.hour=+b.dataset.mgh;W.renderRegion()});
window.BWM={gram,region};
})();
