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
/* Ladung der Heissluft-Fahrt: kind 'std' (Alpen, Weitfahrt) oder 'eco' */
function hot(kind){
  const eco=kind==='eco',E=SET.eco,L=SET.lift,ball=eco?E.ball:L.ball,b=W.ballOf(ball),R0=W.liftCalc(Object.assign({},L,eco?{ball,mix:{WK:E.wk==null?(+b.cyl.WK||0):E.wk,VA70:E.v70==null?(+b.cyl.VA70||0):E.v70},o2:!!E.o2,pax:E.pax,pilot:E.pilot}:{}));
  const mix=R0.mix||{},n=1+paxL(eco?E.pax:L.pax).length,o2=eco?!!E.o2:!!L.o2;
  let h='<div class="grid2 stepgrid">'+
    sel('ball','Ballon',W.fleet().map(x=>opt(x.id,ball,x.id+' · '+x.vol+' m³')).join(''))+
    sel('n','Personen an Bord',rng(1,eco?4:10).map(x=>opt(x,n,x===1?'1 (nur Pilot)':x+' (Pilot + '+(x-1)+')')).join(''))+
    sel('wk','Worthington-Flaschen',rng(0,8).map(x=>opt(x,+mix.WK||0)).join(''))+
    sel('va','V70-Flaschen',rng(0,8).map(x=>opt(x,+mix.VA70||0)).join(''))+
    sel('o2','Sauerstoff',opt(0,o2?1:0,'nein')+opt(1,o2?1:0,'ja ('+W.o2Kg(n)+' kg)'))+'</div>';
  try{const X=W.liftFor(eco?'eco':(W.liftKey&&['alpen','weit'].includes(W.liftKey())?W.liftKey():'weit')),R=X.R,c=R.surplus>=50&&R.mtowOk?0:R.surplus>=0&&R.mtowOk?1:2;
    h+='<div class="box l'+c+' stepsum">Startgewicht <b>'+Math.round(R.total)+'</b> / '+R.b.mtow+' kg · '+(R.surplus>=0?'Überschuss <b>'+Math.round(R.surplus)+' kg</b>':'es fehlen <b>'+Math.round(-R.surplus)+' kg</b>')+' auf '+X.o.hmax+' m · Gas '+Math.round(R.fuelL||0)+' l · <a href="#lift">Gewichte im Detail</a></div>'}catch(e){}
  return h}
function gas(){const G=SET.gas,F=window.FAR,mb=F&&F.maxBallast?F.maxBallast(G):800,cur=+G.ballastKg||0,steps=rng(0,Math.max(mb,cur),25);if(!steps.includes(cur))steps.push(cur);steps.sort((a,b)=>a-b);
  let h='<div class="grid2 stepgrid">'+
    sel('gball','Ballon',(G.balloons||[]).map(x=>opt(x.id,G.ball,x.id+' · '+x.volume+' m³')).join(''))+
    sel('crew','Personen an Bord',rng(1,4).map(x=>opt(x,G.crew)).join(''))+
    sel('ballast','Ballast beim Start (kg)',steps.map(x=>opt(x,cur,x+(x===mb?' (max.)':x>mb?' (zu viel)':''))).join(''))+
    sel('res','Landereserve (kg)',rng(10,80,5).map(x=>opt(x,G.reserveKg)).join(''))+'</div>';
  if(F&&F.mass0)h+='<div class="box l'+(cur>mb?2:0)+' stepsum">Startmasse <b>'+Math.round(F.mass0(G))+' kg</b> · Ballast max. '+mb+' kg · Verbrauch tief ≈ '+(F.mass0(G)*F.rateK(G)).toFixed(1)+' kg/h · <a href="#lift">Ballone verwalten</a></div>';
  return h}
function rerender(){for(const f of[()=>window.BWA&&window.BWA.render(),()=>window.BWF&&window.BWF.renderWeit&&window.BWF.renderWeit(),()=>window.BWE&&window.BWE.render&&window.BWE.render(),()=>window.BWF&&window.BWF.renderGas&&window.BWF.renderGas(),()=>window.BWS&&window.BWS.render()])try{f()}catch(e){}}
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset||!t.dataset.ls)return;const k=t.dataset.ls,v=t.value,box=t.closest('[data-lskind]'),kind=box?box.dataset.lskind:'std';
  if(kind==='gas'){const G=SET.gas;if(k==='gball'){G.ball=v;window.BWF&&window.BWF.gasApply&&window.BWF.gasApply()}else if(k==='crew')G.crew=+v;else if(k==='ballast')G.ballastKg=+v;else if(k==='res')G.reserveKg=+v;
    if(window.BWF&&window.BWF.gasReset)window.BWF.gasReset()}
  else if(kind==='eco'){const E=SET.eco,P=paxL(E.pax);if(k==='ball'){E.ball=v;E.wk=null;E.v70=null}else if(k==='n'){const n=+v-1;while(P.length<n)P.push(80);P.length=n;E.pax=P.join(',')}else if(k==='wk')E.wk=+v;else if(k==='va')E.v70=+v;else if(k==='o2')E.o2=v==='1'}
  else{const L=SET.lift,P=paxL(L.pax);if(k==='ball'){L.ball=v;L.mix=null;L.o2=null;SET.hot.ball=v}else if(k==='n'){const n=+v-1;while(P.length<n)P.push(80);P.length=n;L.pax=P.join(',')}
    else if(k==='wk'||k==='va'){const m=Object.assign({},W.liftCalc(L).mix);m[k==='wk'?'WK':'VA70']=+v;if(!m.WK)delete m.WK;if(!m.VA70)delete m.VA70;L.mix=m}else if(k==='o2')L.o2=v==='1'}
  W.saveSet();rerender()});
setTimeout(rerender,0);
window.BWSTEP={rerender,head,hot,gas,box:(kind,n)=>'<div data-lskind="'+kind+'">'+head(n||1,kind==='gas'?'Ballon, Besatzung und Ballast':'Ballon, Besatzung und Gas')+(kind==='gas'?gas():hot(kind))+'</div>'};
})();
