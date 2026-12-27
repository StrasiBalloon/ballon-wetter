/* Schritt 1 jeder Leistungsfahrt: Ballon und Ladung per Auswahllisten (Alpen, Weitfahrt, Eco Flight, Gasballon).
   Alpen und Weitfahrt teilen die Standard-Ladung (Tragkraft), Eco Flight hat eine eigene, der Gasballon seine Ballone. */
(function(){
'use strict';
const W=window.BW,SET=W.SET,esc=s=>W.esc(s);
const opt=(v,cur,txt)=>'<option value="'+esc(v)+'"'+(String(v)===String(cur)?' selected':'')+'>'+esc(txt==null?v:txt)+'</option>';
const sel=(k,label,opts)=>'<label>'+label+'<select data-ls="'+k+'">'+opts+'</select></label>';
const rng=(a,b,s)=>{const r=[];for(let x=a;x<=b;x+=s||1)r.push(x);return r};
const paxL=s=>String(s||'').split(/[;,\s]+/).map(Number).filter(x=>x>0);
function head(n,t){return'<div class="stephd"><span class="stn">'+n+'</span>'+t+'</div>'}
/* Ladung der Heissluft-Fahrt: kind 'std' (Alpen, Weitfahrt), 'eco' oder 'reg' (Region: Standard-Bestückung des Ballons, nur Ballon und Personen) */
const CYL=()=>(W.CYL0||window.CYL_TPL||{}),cylN=k=>(CYL()[k]||{}).n||k;
const lsKey=k=>k==='WK'?'wk':k==='VA70'?'va':'c:'+k;
function ecoMix(E,b){return Object.assign({WK:E.wk==null?(+b.cyl.WK||0):E.wk,VA70:E.v70==null?(+b.cyl.VA70||0):E.v70},E.xc||{})}
function hot(kind){
  const eco=kind==='eco',reg=kind==='reg',E=SET.eco,L=SET.lift,ball=eco?E.ball:L.ball,b=W.ballOf(ball),R0=W.liftCalc(Object.assign({},L,eco?{ball,mix:ecoMix(E,b),o2:!!E.o2,pax:E.pax,pilot:E.pilot}:reg?{mix:null,o2:null}:{}));
  const mix=R0.mix||{},n=1+paxL(eco?E.pax:L.pax).length,o2=eco?!!E.o2:!!L.o2;
  /* Flaschen: eine Zeile je Typ der Standard-Bestückung oder an Bord; «+ Flasche» fügt einen weiteren Typ hinzu */
  const keys=[...new Set(Object.keys(b.cyl||{}).filter(k=>+b.cyl[k]).concat(Object.keys(mix).filter(k=>+mix[k])))],rest=Object.keys(CYL()).filter(k=>!keys.includes(k));
  let h='<div class="grid2 stepgrid">'+
    sel('ball','Ballon',W.fleet().map(x=>opt(x.id,ball,(W.ballLbl?W.ballLbl(x):x.id)+' · '+x.vol+' m³')).join(''))+
    sel('n','Personen an Bord',rng(1,eco?4:10).map(x=>opt(x,n,x===1?'1 (nur Pilot)':x+' (Pilot + '+(x-1)+')')).join(''));
  if(reg)h+='</div><div class="note stepstd">'+esc(R0.parts.join(', ')||'–')+(R0.o2?' · O₂':'')+' · <a href="profil.html#ballone">Standard</a></div>';
  else h+=keys.map(k=>sel(lsKey(k),esc(cylN(k)),rng(0,Math.max(8,+mix[k]||0)).map(x=>opt(x,+mix[k]||0)).join(''))).join('')+
    sel('o2','Sauerstoff',opt(0,o2?1:0,'nein')+opt(1,o2?1:0,'ja ('+W.o2Kg(n)+' kg)'))+
    (rest.length?'<label class="stepadd">'+'<select data-ls="add" aria-label="Flasche hinzufügen"><option value="">+ Flasche</option>'+rest.map(k=>opt(k,'',cylN(k))).join('')+'</select></label>':'')+'</div>';
  try{const X=reg?W.liftFor('region',1):W.liftFor(eco?'eco':(W.liftKey&&['alpen','weit'].includes(W.liftKey())?W.liftKey():'weit')),R=X.R,c=R.surplus>=50&&R.mtowOk?0:R.surplus>=0&&R.mtowOk?1:2;
    h+='<div class="box l'+c+' stepsum">Startgewicht <b>'+Math.round(R.total)+'</b> / '+R.b.mtow+' kg · '+(R.surplus>=0?'Überschuss <b>'+Math.round(R.surplus)+' kg</b>':'es fehlen <b>'+Math.round(-R.surplus)+' kg</b>')+' auf '+X.o.hmax+' m · Gas '+Math.round(R.fuelL||0)+' l · <a href="#lift">Gewichte im Detail</a></div>'}catch(e){}
  return h}
/* Gasballon: part 'b' = Ballast und Landereserve (Schritt Eckdaten), sonst Ballon und Besatzung (Schritt Ballon); ohne part beides */
function gas(part){const G=SET.gas,F=window.FAR,mb=F&&F.maxBallast?F.maxBallast(G):800,cur=+G.ballastKg||0,steps=rng(0,Math.max(mb,cur),25);if(!steps.includes(cur))steps.push(cur);steps.sort((a,b)=>a-b);
  const A=sel('gball','Ballon',(G.balloons||[]).map(x=>opt(x.id,G.ball,(x.reg?x.reg+' · ':'')+x.id+' · '+x.volume+' m³')).join(''))+
    sel('crew','Personen an Bord',rng(1,4).map(x=>opt(x,G.crew)).join(''));
  if(part==='a')return'<div class="grid2 stepgrid">'+A+'</div>';
  let h='<div class="grid2 stepgrid">'+(part==='b'?'':A)+
    sel('ballast','Ballast beim Start (kg)',steps.map(x=>opt(x,cur,x+(x===mb?' (max.)':x>mb?' (zu viel)':''))).join(''))+
    sel('res','Landereserve (kg)',rng(10,80,5).map(x=>opt(x,G.reserveKg)).join(''))+'</div>';
  if(F&&F.mass0)h+='<div class="box l'+(cur>mb?2:0)+' stepsum">Startmasse <b>'+Math.round(F.mass0(G))+' kg</b> · Ballast max. '+mb+' kg · Verbrauch tief ≈ '+(F.mass0(G)*F.rateK(G)).toFixed(1)+' kg/h · <a href="#lift">Ballone verwalten</a></div>';
  return h}
function rerender(){for(const f of[()=>W.renderRegion&&W.ST.surf&&W.renderRegion(),()=>window.BWA&&window.BWA.render(),()=>window.BWF&&window.BWF.renderWeit&&window.BWF.renderWeit(),()=>window.BWE&&window.BWE.render&&window.BWE.render(),()=>window.BWF&&window.BWF.renderGas&&window.BWF.renderGas(),()=>window.BWS&&window.BWS.render()])try{f()}catch(e){}}
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset||!t.dataset.ls)return;const k=t.dataset.ls,v=t.value,box=t.closest('[data-lskind]'),kind=box?(box.dataset.lskind==='gasb'?'gas':box.dataset.lskind):'std';
  if(kind==='gas'){const G=SET.gas;if(k==='gball'){G.ball=v;window.BWF&&window.BWF.gasApply&&window.BWF.gasApply()}else if(k==='crew')G.crew=+v;else if(k==='ballast')G.ballastKg=+v;else if(k==='res')G.reserveKg=+v;
    if(window.BWF&&window.BWF.gasReset)window.BWF.gasReset()}
  else if(kind==='eco'){const E=SET.eco,P=paxL(E.pax);if(k==='ball'){E.ball=v;E.wk=null;E.v70=null;E.xc={}}else if(k==='n'){const n=+v-1;while(P.length<n)P.push(80);P.length=n;E.pax=P.join(',')}else if(k==='wk')E.wk=+v;else if(k==='va')E.v70=+v;else if(k==='o2')E.o2=v==='1';
    else if((k==='add'&&v)||k.startsWith('c:')){const c=k==='add'?v:k.slice(2);if(c==='WK')E.wk=k==='add'?1:+v;else if(c==='VA70')E.v70=k==='add'?1:+v;else{E.xc=Object.assign({},E.xc);if(k==='add'||+v)E.xc[c]=k==='add'?1:+v;else delete E.xc[c]}}}
  else{const L=SET.lift,P=paxL(L.pax);if(k==='ball'){L.ball=v;L.mix=null;L.o2=null;SET.hot.ball=v}else if(k==='n'){const n=+v-1;while(P.length<n)P.push(80);P.length=n;L.pax=P.join(',')}
    else if(k==='wk'||k==='va'||k.startsWith('c:')||(k==='add'&&v)){const m=Object.assign({},W.liftCalc(L).mix),c=k==='wk'?'WK':k==='va'?'VA70':k==='add'?v:k.slice(2);m[c]=k==='add'?(+m[c]||0)+1:+v;if(!m[c])delete m[c];L.mix=m}else if(k==='o2')L.o2=v==='1'}
  W.saveSet();rerender()});

/* ---------- Eingabe-Assistent: ein Schritt nach dem anderen, Fortschrittsbalken oben ---------- */
const WZ={},WZT=['Ballon','Startplatz','Eckdaten','Zeitraum'];
/* Geführter Ablauf (flow.js): nach den Eingabeschritten folgen «Ergebnis» und «Wetter» – antippbar, sobald gerechnet ist */
const WZN={};
function wizard(id,parts,run){const n=parts.length,c=Math.min(WZ[id]||0,n-1),FLx=window.BWFL&&window.BWFL.FL[id],has=!!(FLx&&FLx.has);WZN[id]=parts.map(p=>p[0]);
  let h='<div class="wz" data-wz="'+id+'"><div class="wzbar"><div class="wzfill" style="width:'+Math.round((c+1)/(n+2)*100)+'%"></div></div><div class="wzsteps">'+
    parts.map((p,i)=>'<button type="button" class="wzst'+(i===c?' on':i<c?' done':'')+'" data-wzgo="'+i+'"><span class="stn">'+(i+1)+'</span>'+esc(p[0])+'</button>').join('')+
    '<button type="button" class="wzst flx" data-flgo="res"'+(has?'':' disabled')+'><span class="stn">'+(n+1)+'</span>Trajektorie</button><button type="button" class="wzst flx" data-flgo="wx"'+(has?'':' disabled')+'><span class="stn">'+(n+2)+'</span>Wetter</button></div>';
  parts.forEach((p,i)=>{h+='<div class="wzs" data-wzi="'+i+'"'+(i===c?'':' hidden')+'>'+p[1]+'<div class="row wznav">'+(i?'<button type="button" data-wzgo="'+(i-1)+'">← Zurück</button>':'')+(i<n-1?'<button type="button" class="pri" data-wzgo="'+(i+1)+'">Weiter →</button>':run+(has&&id!=='region'?'<button type="button" data-flgo="res">Trajektorie ansehen →</button>':''))+'</div>'+(i===n-1&&window.BWNET&&window.BWNET.dauer?window.BWNET.dauer(id):'')+'</div>'});
  return h+'</div>'}
document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('[data-wzgo]');if(!b)return;if(b.dataset.rshow){const r=document.querySelector('#r-wins');if(r)try{r.scrollIntoView({behavior:'smooth',block:'start'})}catch(_){}return}const w=b.closest('[data-wz]');if(!w)return;const id=w.dataset.wz,i=+b.dataset.wzgo;WZ[id]=i;
  const S=w.querySelectorAll('[data-wzi]'),n=S.length;S.forEach(x=>{x.hidden=+x.dataset.wzi!==i});w.querySelectorAll('.wzst[data-wzgo]').forEach((x,k)=>{x.className='wzst'+(k===i?' on':k<i?' done':'')});
  const f=w.querySelector('.wzfill');if(f)f.style.width=Math.round((i+1)/(n+2)*100)+'%';try{w.scrollIntoView({block:'nearest'})}catch(_){}});
/* Zeitraum: bestimmter Tag (mit wählbarer Startzeit) oder die nächsten 3, 5 oder 7 Tage */
const WO=()=>({A:SET.A,far:SET.far,gas:SET.gas,eco:SET.eco,reg:SET.reg});
function when(k){const o=WO()[k]||{},day=o.when==='day',dn=+o.daysN||(day?3:([3,5,7].includes(+o.days)?+o.days:3)),now=Date.now(),wd=['So','Mo','Di','Mi','Do','Fr','Sa'];
  const B=window.B,tz=B.zoneAt(o)||null;/* Tage und Startzeit in der Ortszeit des Startorts bzw. UTC (Profil) */
  const days=[0,1,2,3,4,5,6].map(d=>{const t=B.zparts(now+d*864e5,tz);return[d,(d===0?'Heute ':d===1?'Morgen ':'')+wd[t.wd]+' '+String(t.d).padStart(2,'0')+'.'+String(t.mo).padStart(2,'0')+'.']});
  return'<div class="whbox"><label class="slot"><input type="radio" name="wh-'+k+'" data-wh="'+k+'|mode|days"'+(day?'':' checked')+'> Die nächsten</label><select data-wh="'+k+'|days">'+[3,5,7].map(x=>opt(x,dn,x+' Tage')).join('')+'</select>'+
    '<span class="note" style="margin:0 6px">oder</span><label class="slot"><input type="radio" name="wh-'+k+'" data-wh="'+k+'|mode|day"'+(day?' checked':'')+'> Bestimmter Tag</label><select data-wh="'+k+'|day">'+days.map(x=>opt(x[0],+o.dayOff||0,x[1])).join('')+'</select>'+
    (day&&k!=='reg'?'<label class="slot whst">Start <span class="note">('+(B.Z.utc?'UTC':'Ortszeit')+')</span> <select data-wh="'+k+'|tstart" aria-label="Startzeit"><option value="">automatisch</option>'+TIMES.map(x=>'<option value="'+x+'"'+(o.tStart===x?' selected':'')+'>'+x+'</option>').join('')+'</select></label>':'')+'</div>'}
/* Startzeiten für einen bestimmten Tag: 24 h, Ortszeit, 15-min-Schritte; «automatisch» = wie bisher (alle sinnvollen Startzeiten) */
const TIMES=[];for(let m=0;m<1440;m+=15)TIMES.push(String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'));
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset||!t.dataset.wh)return;const a=t.dataset.wh.split('|'),o=WO()[a[0]];if(!o)return;
  if(a[1]==='mode')o.when=a[2];else if(a[1]==='days'){o.when='days';o.daysN=+t.value}else if(a[1]==='day'){o.when='day';o.dayOff=+t.value}else if(a[1]==='tstart'){o.tStart=/^\d\d:\d\d$/.test(t.value)?t.value:''}
  if(o.when==='day')o.days=(+o.dayOff||0)+1;else o.days=+o.daysN||3;if(a[0]==='eco')o.mode='days';
  W.saveSet();rerender()});
/* T-02: beim Start nicht alle Reiter in einem Block zeichnen – zuerst der offene, die übrigen je einzeln in Leerlaufzeiten (Häppchen) */
setTimeout(()=>{const cur=(location.hash||'#region').slice(1),F=[['region',()=>W.renderRegion&&W.ST.surf&&W.renderRegion()],['alpen',()=>window.BWA&&window.BWA.render()],['weit',()=>window.BWF&&window.BWF.renderWeit&&window.BWF.renderWeit()],['eco',()=>window.BWE&&window.BWE.render&&window.BWE.render()],['gas',()=>window.BWF&&window.BWF.renderGas&&window.BWF.renderGas()],['setup',()=>window.BWS&&window.BWS.render()]];
  F.sort((a,b)=>(b[0]===cur)-(a[0]===cur));const idle=window.requestIdleCallback?f=>requestIdleCallback(f,{timeout:1500}):f=>setTimeout(f,60);
  const next=()=>{const x=F.shift();if(!x)return;try{x[1]()}catch(e){}if(F.length)idle(next)};next()},0);
/* Schrittleisten im Kopf jedes Reiters: ein Tipp springt zum Abschnitt (data-go: Selektor oder text:Überschrift, Ausweichziele mit |).
   Ist ein Ziel (noch) nicht sichtbar, z. B. das Ergebnis vor dem Rechnen, gilt das nächste Ausweichziel; sonst der Kopf des Reiters. */
function stepTarget(sec,go){const vis=el=>el&&!el.hidden&&el.getClientRects&&el.getClientRects().length>0&&!(el.innerHTML!==undefined&&el.children&&el.children.length===0&&!el.textContent.trim()&&el.tagName!=='BUTTON');
  for(const g of String(go||'').split('|')){let el=null;if(g.startsWith('text:')){const q=g.slice(5).toLowerCase();el=[...sec.querySelectorAll('h2,h3,summary,legend')].find(h=>vis(h)&&h.textContent.toLowerCase().includes(q));if(el)el=el.closest('.card,details')||el}
    else try{el=sec.querySelector(g)||document.querySelector(g)}catch(e){el=null}if(vis(el))return el}
  return sec.querySelector('.phead')}
function stepGo(b){const sec=b.closest('section')||document;const el=stepTarget(sec,b.dataset.go);if(!el)return;try{el.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'})}catch(e){}
  const f=el.matches&&el.matches('button,a,input,select,summary')?el:el.querySelector&&el.querySelector('button,a,input,select,summary');if(!el.hasAttribute('tabindex')&&!f)el.setAttribute('tabindex','-1');setTimeout(()=>{try{(f||el).focus({preventScroll:true})}catch(e){}},350);
  const ol=b.closest('.psteps');if(ol)ol.querySelectorAll('li').forEach(li=>li.classList.toggle('on',li.contains(b)))}
document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('.pstep');if(b){e.preventDefault();stepGo(b)}});
/* A-01: nur die Ballon-/Ladungs-Kästen neu zeichnen (z. B. wenn die Flotte aus dem Konto erst nach dem ersten Zeichnen feststeht) – Ergebnisse und offene Ansichten bleiben unberührt */
function refresh(){document.querySelectorAll('[data-lskind]').forEach(el=>{const k=el.dataset.lskind;try{el.innerHTML=k==='gas'?gas('a'):k==='gasb'?gas('b'):hot(k)}catch(e){}})}
window.BWSTEP={WZN,refresh,stepTarget,stepGo,load:kind=>'<div data-lskind="'+kind+'">'+(kind==='gas'?gas('a'):kind==='gasb'?gas('b'):hot(kind))+'</div>',ecoMix,WZ,wizard,when,rerender,head,hot,gas,box:(kind,n)=>'<div data-lskind="'+kind+'">'+head(n||1,kind==='gas'?'Ballon, Besatzung und Ballast':'Ballon, Besatzung und Gas')+(kind==='gas'?gas():hot(kind))+'</div>'};
})();
