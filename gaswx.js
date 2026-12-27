/* Gasballon, Reiter Wetter → «Unterwegs»: Was erwartet mich auf der Fahrt? (Wunsch David 14.12.2026)
   Zeitleiste entlang der Route, je Rechenpunkt des Wetters entlang der Fahrt (Gas: alle 3 h) ein Abschnitt; oben das «Wetterband» mit der
   Ampelfarbe je Abschnitt. Daten: nur das Wetter entlang der Fahrt, das die Fahrt schon geladen hat (far.js routeDetail, wx) – kein Abruf.
   Grenzwerte aus den Einstellungen (SET.th: CAPE; Wolkenregel SET.cloud.cov), Regen und Sicht nach eigener Gas-Regel (GAS_RAIN, GAS_VIS, Entscheid David 17.12.2026) und den Regeln der App
   (Vereisung wie far.js safety: Fahrhöhe in Wolken bei 0 bis −20 °C). Fehlt ein Wert, steht «Daten fehlen». Reine Darstellung. */
(function(){
'use strict';
const B=window.B,T=s=>window.BWT?window.BWT(s):s,U=()=>window.U,esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fA=z=>U()?U().fmt('alt',z):Math.round(z)+' m',fW=kmh=>U()?U().fmt('wind',kmh/3.6):Math.round(kmh)+' km/h',fT=c=>U()?U().fmt('temp',c):Math.round(c)+' °C',fK=km=>U()?U().fmt('dist',km):km.toFixed(1)+' km';
const MISS='<span class="note gwmiss">'+T('Daten fehlen')+'</span>';
/* Ortszeit des Startorts bzw. UTC (core.js B.TZ) */
const tz=()=>(B&&B.TZ)||'Europe/Zurich';
const fD=(t,o)=>{try{return new Intl.DateTimeFormat('de-CH',Object.assign({timeZone:tz()},o)).format(new Date(t))}catch(e){return''}};
const zZ=()=>B&&B.Z&&B.Z.utc?' Z':'',dh=t=>fD(t,{weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+zZ(),hh=t=>fD(t,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+zZ();
const n=v=>v!=null&&isFinite(v);
/* Wolken auf dem GANZEN Abschnitt statt nur an seinem Anfang (Meldung David 27.12.2026: «nicht in Wolken» bei Start unter einer geschlossenen Decke, danach Steigen hindurch).
   Der Höhenverlauf der Fahrt wird in Schritten von höchstens 75 m bzw. 10 min abgetastet; Bedeckung und Temperatur aus den Druckflächen am Anfang und Ende des Abschnitts,
   zeitlich dazwischen gemittelt. Rückgabe je Abschnitt {z0,z1,cl:[{lo,hi,t0,t1,Tlo,Thi,ice}]}; ohne Druckflächen oder Weg null (dann gilt der Anfangswert wie bisher). */
const lvAt=(L,z,k)=>{if(!L||!L.length)return null;if(z<=L[0].z)return n(L[0][k])?+L[0][k]:null;for(let i=1;i<L.length;i++)if(z<=L[i].z){const a=L[i-1],b=L[i],w=(z-a.z)/((b.z-a.z)||1);return n(a[k])&&n(b[k])?a[k]+(b[k]-a[k])*w:n(a[k])?+a[k]:n(b[k])?+b[k]:null}return n(L[L.length-1][k])?+L[L.length-1][k]:null};
function leg(r,x,y,cov){const P=r&&r.path;if(!P||P.length<2||!x||!x.lev||!x.lev.length||!y||!y.p)return null;const FT=0.3048,za=q=>q.alt!=null?q.alt:(q.ft||0)*FT,t0=x.p.t,t1=y.p.t,ly=y.lev&&y.lev.length?y.lev:x.lev;if(!(t1>t0))return null;
  const at=t=>{if(t<=P[0].t)return za(P[0]);for(let i=1;i<P.length;i++)if(t<=P[i].t){const a=P[i-1],b=P[i];return za(a)+(za(b)-za(a))*(t-a.t)/((b.t-a.t)||1)}return za(P[P.length-1])};
  const T0=[t0].concat(P.filter(q=>q.t>t0&&q.t<t1).map(q=>q.t),[t1]),out=[];let cur=null,lo=1e9,hi=-1e9,any=false;
  for(let i=1;i<T0.length;i++){const a=T0[i-1],b=T0[i],m=Math.max(1,Math.ceil(Math.abs(at(b)-at(a))/75),Math.ceil((b-a)/6e5));
    for(let k=i===1?0:1;k<=m;k++){const t=a+(b-a)*k/m,z=at(t),w=(t-t0)/(t1-t0),mix=q=>{const u=lvAt(x.lev,z,q),v=lvAt(ly,z,q);return u==null?v:v==null?u:u+(v-u)*w},c=mix('cc'),Tz=mix('T');lo=Math.min(lo,z);hi=Math.max(hi,z);
      if(c==null){cur=null;continue}any=true;if(c<cov){cur=null;continue}
      if(!cur){cur={lo:z,hi:z,t0:t,t1:t,Tlo:Tz,Thi:Tz,ice:false};out.push(cur)}cur.lo=Math.min(cur.lo,z);cur.hi=Math.max(cur.hi,z);cur.t1=t;if(Tz!=null){cur.Tlo=cur.Tlo==null?Tz:Math.min(cur.Tlo,Tz);cur.Thi=cur.Thi==null?Tz:Math.max(cur.Thi,Tz);if(Tz<=0&&Tz>=-20)cur.ice=true}}}
  return any?{z0:at(t0),z1:at(t1),lo,hi,cl:out}:null}
/* alle Abschnitte der Fahrt mit Wolken (far.js safety) */
const legs=(r,wx,cov)=>{const L=(wx||[]).filter(x=>x&&x.p),O=[];for(let i=1;i<L.length;i++){const g=leg(r,L[i-1],L[i],cov);if(g)O.push(...g.cl)}return O};
/* dichte Schichten (ab cov %) am Ort und zur Zeit des Abschnittsbeginns, Grenzen auf halbem Weg zwischen den Druckflächen wie im Vertikalprofil */
function layers(x,cov){const L=x.lev||[],O=[];let c=null;L.forEach((l,i)=>{if(n(l.cc)&&l.cc>=cov){const a=i?(L[i-1].z+l.z)/2:l.z,b=i<L.length-1?(l.z+L[i+1].z)/2:l.z;if(c)c.hi=b;else{c={lo:a,hi:b};O.push(c)}}else c=null});return O}
/* Bewertung eines Abschnitts: [Stufe, kurzer Grund] je Befund – nur Regeln/Grenzwerte der App */
function judge(x,o){const th=o.th||{},cov=o.cov||60,out=[];const lb=x.lb||{};
  const C=x.leg?x.leg.cl:null;if(C?C.some(c=>c.ice):n(lb.cc)&&lb.cc>=cov&&n(lb.T)&&lb.T<=0&&lb.T>=-20)out.push([2,T('Vereisungsgefahr')]);
  else if(C?C.length:n(lb.cc)&&lb.cc>=cov)out.push([1,T('in Wolken')]);
  if(n(x.cape)){const cg=+th.capeGo||300,cn=+th.capeNo||800;if(x.cape>=cn)out.push([2,T('Gewitterrisiko')]);else if(x.cape>=cg)out.push([1,T('Gewitterneigung')])}
  /* Gasballon (Entscheid David 17.12.2026, C-13): durch Regen fahren ist erlaubt, es kommt auf die Stärke an. Unter 1 mm/h kein Hinweis, 1–4 mm/h Hinweis
     (Ampel unverändert), über 4 mm/h gelb. «Länger als 2 h über 1 mm/h» und die Sicht (unter 800 m bis 1 h am Stück ok, länger gelb) brauchen die Stundenwerte
     über mehrere Abschnitte – siehe runs() in html(); judge() allein sieht nur den Abschnitt. */
  const pm=maxOf(x.prH,x.pr);
  if(n(pm)&&pm>GAS_RAIN.hi)out.push([1,T('Starker Niederschlag (über 4 mm/h)')]);
  else if(n(pm)&&pm>=GAS_RAIN.lo&&!o.noHint)out.push([0,T('Niederschlag 1–4 mm/h (Hinweis)')]);
  return out}
/* Gas-Regeln Regen und Sicht (Entscheid David 17.12.2026) */
const GAS_RAIN={lo:1,hi:4,longH:2},GAS_VIS={m:800,longH:1};
const maxOf=(a,v)=>{const L=(Array.isArray(a)?a:[]).filter(n);return L.length?Math.max(...L):v};
/* Stundenreihe über alle Abschnitte: x.prH/x.visH = Werte der Stunden ab dem Abschnittsbeginn (far.js routeDetail); ohne Reihe gilt der Abschnittswert für seine Dauer */
function hours(S){const H=[];for(const s of S){const x=s.x,nh=Math.max(1,Math.round((s.t1-s.t0)/36e5));
  for(let k=0;k<nh;k++){const pr=Array.isArray(x.prH)&&k<x.prH.length?x.prH[k]:(Array.isArray(x.prH)?null:x.pr),vi=Array.isArray(x.visH)&&k<x.visH.length?x.visH[k]:(Array.isArray(x.visH)?null:x.vis);
    H.push({t:s.t0+k*36e5,s,pr:n(pr)?+pr:null,vis:n(vi)?+vi:null})}}return H}
/* zusammenhängende Stunden, für die f gilt; Dauer in h */
function runs(H,f){const R=[];let c=null;for(const h of H){if(f(h)){if(!c){c={a:h,b:h,S:new Set()};R.push(c)}c.b=h;c.S.add(h.s)}else c=null}
  for(const r of R)r.h=(r.b.t-r.a.t)/36e5+1;return R}
function html(r,wx,o){o=o||{};const L=(wx||[]).filter(x=>x&&x.p);if(!L.length)return'';const place=o.place||((a,b)=>a.toFixed(2)+'°N '+b.toFixed(2)+'°E'),FT=0.3048;
  const S=L.map((x0,i)=>{const x=Object.assign({},x0,{leg:i<L.length-1?leg(r,x0,L[i+1],o.cov||60):null}),t0=x.p.t,t1=i<L.length-1?L[i+1].p.t:(r.land&&r.land.t)||t0,J=judge(x,o),lv=J.reduce((m,j)=>Math.max(m,j[0]),0);
    const sun=window.FAR&&window.FAR.sunElev?window.FAR.sunElev(x.p.lat,x.p.lon,t0):null;let st=null;try{st=B.sunTimes(t0,x.p.lat,x.p.lon)}catch(e){}
    return{x,t0,t1,J,lv,day:sun==null?null:sun>0,st,z:x.p.alt!=null?x.p.alt:(x.p.ft||0)*FT,pl:place(x.p.lat,x.p.lon)}});
  /* Regen länger als 2 h über 1 mm/h → gelb; Sicht unter 800 m länger als 1 h am Stück → gelb, mit Zeitraum und Ort (Entscheid David 17.12.2026) */
  {const H=hours(S),add=(s,j)=>{if(!s.J.some(q=>q[1]===j[1]))s.J.push(j);s.lv=Math.max(s.lv,j[0])};
    for(const r of runs(H,h=>h.pr!=null&&h.pr>GAS_RAIN.lo))if(r.h>GAS_RAIN.longH)for(const s of r.S){s.J=s.J.filter(j=>j[0]>0||!/1–4 mm\/h/.test(j[1]));add(s,[1,T('Niederschlag über 1 mm/h länger als 2 h')+' ('+hh(r.a.t)+'–'+hh(r.b.t+36e5)+', '+Math.round(r.h)+' h)'])}
    for(const r of runs(H,h=>h.vis!=null&&h.vis<GAS_VIS.m))if(r.h>GAS_VIS.longH){const sa=r.a.s,sb=r.b.s;
      for(const s of r.S)add(s,[1,T('Sicht unter 800 m länger als 1 h')+' ('+dh(r.a.t)+'–'+hh(r.b.t+36e5)+', '+sa.pl+(sb!==sa?' – '+sb.pl:'')+')'])}}
  const tot=Math.max(1,S[S.length-1].t1-S[0].t0);
  /* Wetterband */
  let h='<div class="gwband" role="img" aria-label="'+esc(T('Wetterband'))+'">'+S.map(s=>'<span class="gwb l'+s.lv+(s.day===false?' gwn':'')+'" style="flex:'+Math.max(1,Math.round((s.t1-s.t0)/tot*1000))+'" title="'+esc(dh(s.t0)+(s.J.length?' · '+s.J.map(j=>j[1]).join(', '):''))+'"></span>').join('')+'</div>'+
    '<div class="gwax"><span>'+esc(dh(S[0].t0))+'</span><span>'+esc(dh(S[S.length-1].t1))+'</span></div>';
  /* kritische Abschnitte zusammengefasst: gleicher Grund, aufeinander folgend */
  const crit=[];for(const s of S)for(const j of s.J){const c=crit[crit.length-1];if(c&&c.why===j[1]&&c.t1===s.t0){c.t1=s.t1;c.lv=Math.max(c.lv,j[0]);c.pl2=s.pl}else crit.push({why:j[1],lv:j[0],t0:s.t0,t1:s.t1,pl:s.pl})}
  crit.sort((a,b)=>b.lv-a.lv||a.t0-b.t0);
  h+=crit.length?'<ul class="gwcrit">'+crit.slice(0,8).map(c=>'<li class="l'+c.lv+'"><span class="lamp l'+c.lv+'"></span> <b>'+esc(c.why)+'</b> '+esc(c.pl)+(c.pl2&&c.pl2!==c.pl?' – '+esc(c.pl2):'')+', '+esc(dh(c.t0))+'–'+esc(hh(c.t1))+'</li>').join('')+'</ul>':'<div class="box l0">'+T('Keine Beanstandung entlang der Fahrt (nach deinen Grenzwerten).')+'</div>';
  /* Abschnitte */
  h+='<div class="gwlist">'+S.map(s=>{const x=s.x,lb=x.lb||{},inC=n(lb.cc)?lb.cc>=(o.cov||60):null,G=x.leg,LY=layers(x,o.cov||60),rg=(a,b)=>fA(a)+'–'+fA(b);
    const clT=G?(G.cl.length?'<b>'+T('durch Wolken')+'</b> '+G.cl.map(c=>(c.hi-c.lo>=30?rg(c.lo,c.hi):fA(c.lo))+' ('+hh(c.t0)+(c.t1-c.t0>=6e4?'–'+hh(c.t1):'')+')').join(', '):T('nicht in Wolken')):inC==null?MISS:inC?'<b>'+T('in Wolken')+'</b>':T('nicht in Wolken');
    const sunTxt=s.st&&s.st.polar?' · '+(s.st.polar==='day'?'☀ '+T('Mitternachtssonne'):'☾ '+T('Polarnacht')):s.st&&n(s.st.rise)&&n(s.st.set)?' · ☀ '+hh(s.st.rise)+' / ☾ '+hh(s.st.set):'';
    return'<div class="gwsec l'+s.lv+'"><div class="gwh"><span class="lamp l'+s.lv+'"></span><b>'+esc(dh(s.t0))+'–'+esc(hh(s.t1))+'</b> <span class="note">'+esc(s.pl)+'</span>'+
      '<span class="gwdn">'+(s.day==null?'':s.day?'☀ '+T('Tag'):'☾ '+T('Nacht'))+'</span></div>'+
      (s.J.length?'<div class="gwwhy">'+s.J.map(j=>esc(j[1])).join(' · ')+'</div>':'')+
      '<dl class="gwkv">'+
      '<dt>'+T('Fahrthöhe')+'</dt><dd>'+fA(s.z)+(G&&Math.abs(G.z1-G.z0)>=60?' → '+fA(G.z1):'')+'</dd>'+
      '<dt>'+T('Wind')+'</dt><dd>'+(n(lb.ws)&&n(lb.wd)?T('aus')+' '+B.rose(lb.wd)+' '+fW(lb.ws):MISS)+'</dd>'+
      '<dt>'+T('Temperatur')+'</dt><dd>'+(n(lb.T)?fT(lb.T):MISS)+' · '+T('Nullgrad')+' '+(n(x.fz)?fA(x.fz):MISS)+'</dd>'+
      '<dt>'+T('Wolken')+'</dt><dd>'+T('tief')+' '+(n(x.cl)?Math.round(x.cl)+' %':MISS)+' · '+T('mittel')+' '+(n(x.cm)?Math.round(x.cm)+' %':MISS)+' · '+T('hoch')+' '+(n(x.chh)?Math.round(x.chh)+' %':MISS)+' · '+clT+(LY.length?'<br>'+T('dichte Schicht')+' '+LY.map(q=>rg(q.lo,q.hi)).join(', '):'')+'</dd>'+
      '<dt>'+T('Niederschlag')+'</dt><dd>'+(n(maxOf(x.prH,x.pr))?(+maxOf(x.prH,x.pr)).toFixed(1)+' mm/h':MISS)+' · CAPE '+(n(x.cape)?Math.round(x.cape)+' J/kg':MISS)+'</dd>'+
      '<dt>'+T('Boden')+'</dt><dd>'+T('Sicht')+' '+(n(x.vis)?fK((Array.isArray(x.visH)&&x.visH.filter(n).length?Math.min(...x.visH.filter(n)):x.vis)/1000):MISS)+'</dd>'+
      '<dt>'+T('Sonne')+'</dt><dd>'+(s.day==null?MISS:(s.day?T('Tag'):T('Nacht'))+sunTxt)+'</dd>'+
      '</dl></div>'}).join('')+'</div>'+
    '<div class="note">'+T('Wetter entlang der Fahrt (Bestes Modell), alle 3 h am Ort der Fahrt. Grenzwerte aus deinen Einstellungen; Vereisung = Fahrhöhe in Wolken bei 0 bis −20 °C.')+' '+T('Gasballon: Regen unter 1 mm/h ohne Hinweis, 1–4 mm/h Hinweis, gelb über 4 mm/h oder länger als 2 h über 1 mm/h; Sicht unter 800 m bis 1 h am Stück ok, länger gelb.')+'</div>';
  return'<div class="gwx"><h3>'+T('Was erwartet mich auf der Fahrt?')+'</h3>'+h+'</div>'}
window.BWGW={html,judge,leg,legs,GAS_RAIN,GAS_VIS};
})();
