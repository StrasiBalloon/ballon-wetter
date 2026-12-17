/* Gasballon, Reiter Wetter → «Unterwegs»: Was erwartet mich auf der Fahrt? (Wunsch David 14.12.2026)
   Zeitleiste entlang der Route, je Rechenpunkt des Wetters entlang der Fahrt (Gas: alle 3 h) ein Abschnitt; oben das «Wetterband» mit der
   Ampelfarbe je Abschnitt. Daten: nur das Wetter entlang der Fahrt, das die Fahrt schon geladen hat (far.js routeDetail, wx) – kein Abruf.
   Grenzwerte nur aus den Einstellungen (SET.th: CAPE, Niederschlag, Sicht; Wolkenregel SET.cloud.cov) und den Regeln der App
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
/* Bewertung eines Abschnitts: [Stufe, kurzer Grund] je Befund – nur Regeln/Grenzwerte der App */
function judge(x,o){const th=o.th||{},cov=o.cov||60,out=[];const lb=x.lb||{};
  if(n(lb.cc)&&lb.cc>=cov&&n(lb.T)&&lb.T<=0&&lb.T>=-20)out.push([2,T('Vereisungsgefahr')]);
  else if(n(lb.cc)&&lb.cc>=cov)out.push([1,T('in Wolken')]);
  if(n(x.cape)){const cg=+th.capeGo||300,cn=+th.capeNo||800;if(x.cape>=cn)out.push([2,T('Gewitterrisiko')]);else if(x.cape>=cg)out.push([1,T('Gewitterneigung')])}
  if(n(x.pr)&&x.pr>=(+th.pNo||0.3))out.push([1,T('Niederschlag')]);
  if(n(x.vis)&&x.vis/1000<(+th.visNo||1.5))out.push([1,T('Nebel/Sicht am Boden')]);
  return out}
function html(r,wx,o){o=o||{};const L=(wx||[]).filter(x=>x&&x.p);if(!L.length)return'';const place=o.place||((a,b)=>a.toFixed(2)+'°N '+b.toFixed(2)+'°E'),FT=0.3048;
  const S=L.map((x,i)=>{const t0=x.p.t,t1=i<L.length-1?L[i+1].p.t:(r.land&&r.land.t)||t0,J=judge(x,o),lv=J.reduce((m,j)=>Math.max(m,j[0]),0);
    const sun=window.FAR&&window.FAR.sunElev?window.FAR.sunElev(x.p.lat,x.p.lon,t0):null;let st=null;try{st=B.sunTimes(t0,x.p.lat,x.p.lon)}catch(e){}
    return{x,t0,t1,J,lv,day:sun==null?null:sun>0,st,z:x.p.alt!=null?x.p.alt:(x.p.ft||0)*FT,pl:place(x.p.lat,x.p.lon)}});
  const tot=Math.max(1,S[S.length-1].t1-S[0].t0);
  /* Wetterband */
  let h='<div class="gwband" role="img" aria-label="'+esc(T('Wetterband'))+'">'+S.map(s=>'<span class="gwb l'+s.lv+(s.day===false?' gwn':'')+'" style="flex:'+Math.max(1,Math.round((s.t1-s.t0)/tot*1000))+'" title="'+esc(dh(s.t0)+(s.J.length?' · '+s.J.map(j=>j[1]).join(', '):''))+'"></span>').join('')+'</div>'+
    '<div class="gwax"><span>'+esc(dh(S[0].t0))+'</span><span>'+esc(dh(S[S.length-1].t1))+'</span></div>';
  /* kritische Abschnitte zusammengefasst: gleicher Grund, aufeinander folgend */
  const crit=[];for(const s of S)for(const j of s.J){const c=crit[crit.length-1];if(c&&c.why===j[1]&&c.t1===s.t0){c.t1=s.t1;c.lv=Math.max(c.lv,j[0]);c.pl2=s.pl}else crit.push({why:j[1],lv:j[0],t0:s.t0,t1:s.t1,pl:s.pl})}
  crit.sort((a,b)=>b.lv-a.lv||a.t0-b.t0);
  h+=crit.length?'<ul class="gwcrit">'+crit.slice(0,8).map(c=>'<li class="l'+c.lv+'"><span class="lamp l'+c.lv+'"></span> <b>'+esc(c.why)+'</b> '+esc(c.pl)+(c.pl2&&c.pl2!==c.pl?' – '+esc(c.pl2):'')+', '+esc(dh(c.t0))+'–'+esc(hh(c.t1))+'</li>').join('')+'</ul>':'<div class="box l0">'+T('Keine Beanstandung entlang der Fahrt (nach deinen Grenzwerten).')+'</div>';
  /* Abschnitte */
  h+='<div class="gwlist">'+S.map(s=>{const x=s.x,lb=x.lb||{},inC=n(lb.cc)?lb.cc>=(o.cov||60):null;
    const sunTxt=s.st&&s.st.polar?' · '+(s.st.polar==='day'?'☀ '+T('Mitternachtssonne'):'☾ '+T('Polarnacht')):s.st&&n(s.st.rise)&&n(s.st.set)?' · ☀ '+hh(s.st.rise)+' / ☾ '+hh(s.st.set):'';
    return'<div class="gwsec l'+s.lv+'"><div class="gwh"><span class="lamp l'+s.lv+'"></span><b>'+esc(dh(s.t0))+'–'+esc(hh(s.t1))+'</b> <span class="note">'+esc(s.pl)+'</span>'+
      '<span class="gwdn">'+(s.day==null?'':s.day?'☀ '+T('Tag'):'☾ '+T('Nacht'))+'</span></div>'+
      (s.J.length?'<div class="gwwhy">'+s.J.map(j=>esc(j[1])).join(' · ')+'</div>':'')+
      '<dl class="gwkv">'+
      '<dt>'+T('Fahrthöhe')+'</dt><dd>'+fA(s.z)+'</dd>'+
      '<dt>'+T('Wind')+'</dt><dd>'+(n(lb.ws)&&n(lb.wd)?T('aus')+' '+B.rose(lb.wd)+' '+fW(lb.ws):MISS)+'</dd>'+
      '<dt>'+T('Temperatur')+'</dt><dd>'+(n(lb.T)?fT(lb.T):MISS)+' · '+T('Nullgrad')+' '+(n(x.fz)?fA(x.fz):MISS)+'</dd>'+
      '<dt>'+T('Wolken')+'</dt><dd>'+T('tief')+' '+(n(x.cl)?Math.round(x.cl)+' %':MISS)+' · '+T('mittel')+' '+(n(x.cm)?Math.round(x.cm)+' %':MISS)+' · '+T('hoch')+' '+(n(x.chh)?Math.round(x.chh)+' %':MISS)+' · '+(inC==null?MISS:inC?'<b>'+T('in Wolken')+'</b>':T('nicht in Wolken'))+'</dd>'+
      '<dt>'+T('Niederschlag')+'</dt><dd>'+(n(x.pr)?(+x.pr).toFixed(1)+' mm/h':MISS)+' · CAPE '+(n(x.cape)?Math.round(x.cape)+' J/kg':MISS)+'</dd>'+
      '<dt>'+T('Boden')+'</dt><dd>'+T('Sicht')+' '+(n(x.vis)?fK(x.vis/1000):MISS)+'</dd>'+
      '<dt>'+T('Sonne')+'</dt><dd>'+(s.day==null?MISS:(s.day?T('Tag'):T('Nacht'))+sunTxt)+'</dd>'+
      '</dl></div>'}).join('')+'</div>'+
    '<div class="note">'+T('Wetter entlang der Fahrt (Bestes Modell), alle 3 h am Ort der Fahrt. Grenzwerte aus deinen Einstellungen; Vereisung = Fahrhöhe in Wolken bei 0 bis −20 °C.')+'</div>';
  return'<div class="gwx"><h3>'+T('Was erwartet mich auf der Fahrt?')+'</h3>'+h+'</div>'}
window.BWGW={html,judge};
})();
