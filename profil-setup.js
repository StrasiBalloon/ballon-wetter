/* Einrichtung (geführt, überspringbar, jederzeit wiederholbar): füllt genau die Abschnitte von «Mein Profil».
   Schritte: Land und Sprache → Einheiten → Startplatz → Ballon → Grenzen → Standardfahrt (überspringbar) → fertig. Fortschritt in den Einstellungen (SET.setup, im Konto).
   Start: profil.html#einrichtung. Grenzen (SET.th) bleiben intern km/h bzw. km; geschrieben wird nur, was geändert wurde. */
(function(){
'use strict';
const $=s=>document.querySelector(s),U=window.U,LSG=k=>{try{return localStorage.getItem(k)}catch(e){return null}},LSS=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const getS=()=>{try{return JSON.parse(LSG('bw2set')||'{}')||{}}catch(e){return{}}},putS=S=>LSS('bw2set',JSON.stringify(S));
const TH0={wGo:14,wNo:22,gGo:22,gNo:32,visGo:5,visNo:1.5};
const STEPS=[{id:'land',t:'Land und Sprache',cards:['pf-main','p-reg'],hide:['p-units','p-usug']},{id:'units',t:'Einheiten',cards:['p-reg']},{id:'site',t:'Startplatz',cards:['startplaetze']},{id:'ball',t:'Ballon',cards:['ballone']},{id:'limits',t:'Grenzen',cards:['grenzen']},{id:'std',t:'Deine Standardfahrt',cards:['stdfahrt']},{id:'done',t:'Fertig',cards:['ein-done']}];
/* ---------- Grenzen (auch ausserhalb der Einrichtung im Profil) ---------- */
const kmh2=v=>U?Math.round(U.to('wind',v/3.6)*10)/10:v,toKmh=t=>{const v=U?U.parse('wind',t):+t;return v==null||!isFinite(v)?null:U?v*3.6:v};
const km2=v=>U?Math.round(U.to('dist',v)*10)/10:v,toKm=t=>{const v=U?U.parse('dist',t):+t;return v==null||!isFinite(v)?null:v};
const F=[['wGo','Wind grün bis','wind'],['wNo','Wind rot ab','wind'],['gGo','Böen grün bis','wind'],['gNo','Böen rot ab','wind'],['visGo','Sicht grün ab','dist'],['visNo','Sicht rot unter','dist']];
function drawLimits(){const el=$('#gr-f');if(!el)return;const th=Object.assign({},TH0,getS().th||{});
  el.innerHTML=F.map(([k,l,u])=>'<label>'+l+' ('+(U?U.unit(u):u==='wind'?'km/h':'km')+')<input type="text" inputmode="decimal" data-th="'+k+'" data-orig="'+(u==='wind'?kmh2(th[k]):km2(th[k]))+'" value="'+(u==='wind'?kmh2(th[k]):km2(th[k]))+'"></label>').join('')}
function saveLimits(){const S=getS(),th=Object.assign({},S.th||{});let ch=0;const amb=[];
  document.querySelectorAll('[data-th]').forEach(i=>{if(i.value.trim()===i.dataset.orig)return;const k=i.dataset.th,u=F.find(x=>x[0]===k)[2],v=u==='wind'?toKmh(i.value):toKm(i.value);if(v!=null&&v>=0){th[k]=Math.round(v*10)/10;ch++}
    /* G-R-15: «1.250» km ist mehrdeutig (1,25 oder 1250) – nicht raten, nachfragen */
    else if(U&&U.ambig&&U.ambig(u==='wind'?'wind':'dist',i.value))amb.push(i.value.trim())});
  if(ch){S.th=th;putS(S);drawLimits()}const m=$('#gr-m');if(m)m.textContent=amb.length?'Nicht gespeichert: «'+amb.join('», «')+'» ist mehrdeutig. Bitte ohne Tausendertrennzeichen oder mit Komma für Dezimalstellen eingeben (z. B. 1250 oder 1,25).':ch?'Gespeichert.':'';return ch}
document.addEventListener('click',e=>{if(e.target&&e.target.closest&&e.target.closest('#gr-ok'))saveLimits()});
/* ---------- Standardfahrt (stdfahrt.js): zwei Wege, im Profil dazu die gelernten Fahrten ---------- */
function drawStd(){const SD=window.BWSTD,f=$('#std-form'),l=$('#std-learn');if(!SD||!f)return;f.innerHTML=SD.formHtml();if(l){l.innerHTML=SD.learnedHtml();l.hidden=document.body.classList.contains('ein')}}
function saveStd(){const SD=window.BWSTD;if(!SD)return 0;const c=$('#stdfahrt'),n=SD.saveForm(c);const m=$('#std-m');if(m)m.textContent=n?'Gespeichert.':'';drawStd();return n}
document.addEventListener('click',e=>{if(e.target&&e.target.closest&&e.target.closest('#std-ok'))saveStd()});
if(window.BWSTD)window.BWSTD.onChange(drawStd);
/* ---------- Ablauf ---------- */
let cur=-1;const allCards=()=>[...document.querySelectorAll('main .card, #pf > .card, #msg')];
function show(i){cur=Math.max(0,Math.min(STEPS.length-1,i));const st=STEPS[cur],S=getS();S.setup=Object.assign({},S.setup,{step:st.id});putS(S);document.body.classList.add('ein');
  allCards().forEach(c=>{c.hidden=!st.cards.includes(c.id)});['p-units','p-usug'].forEach(id=>{const x=$('#'+id);if(x)x.closest('.pf,p')&&(x.closest('.pf,p').hidden=!!(st.hide&&st.hide.includes(id)))});
  const sv=$('#pf button[type=submit]');if(sv)sv.hidden=true;
  if(st.id==='units'&&!S.units){const land=($('#pf [name=land]')||{}).value||'';const g=U.suggest(land);S.units=g;putS(S);U.set(g);if(window.BWPU)window.BWPU();const m=$('#p-uok');if(m)m.textContent='Vorschlag für dein Land – bitte prüfen.'}
  if(st.id==='limits')drawLimits();if(st.id==='std')drawStd();
  const b=$('#ein-bar');b.hidden=false;b.innerHTML='<div class="einp" aria-label="'+(cur+1)+'/'+STEPS.length+'">'+STEPS.map((x,k)=>'<i class="'+(k<cur?'d':k===cur?'c':'')+'"></i>').join('')+'</div><b>'+(cur+1)+'/'+STEPS.length+' · '+st.t+'</b>'+
    '<div class="einb">'+(cur>0&&st.id!=='done'?'<button type="button" class="sec" data-ein="back">Zurück</button>':'')+(st.id==='done'?'<a class="btn" href="/">Zur App</a>':'<button type="button" class="sec" data-ein="skip">Überspringen</button><button type="button" data-ein="next">Weiter</button>')+'</div>';
  window.scrollTo(0,0)}
function end(done){const S=getS();S.setup=Object.assign({},S.setup,done?{done:Date.now()}:{skipped:Date.now()});putS(S);document.body.classList.remove('ein');allCards().forEach(c=>{c.hidden=c.id==='ein-done'});document.querySelectorAll('#p-units,#p-usug').forEach(x=>{const c=x.closest('.pf,p');if(c)c.hidden=false});const sv=$('#pf button[type=submit]');if(sv)sv.hidden=false;$('#ein-bar').hidden=true;setTimeout(drawStd,0);const d=$('#ein-done');if(d)d.hidden=true;cur=-1}
document.addEventListener('click',async e=>{const b=e.target&&e.target.closest&&e.target.closest('[data-ein]');if(!b)return;const a=b.dataset.ein,st=STEPS[cur];
  if(a==='start'){show(0);return}
  if(a==='back'){show(cur-1);return}
  if(a==='skip'&&st&&st.id==='std'){end(true);show(STEPS.length-1);return}
  if(a==='skip'){if(cur===0||confirm(window.BWT?BWT('Einrichtung beenden?'):'Einrichtung beenden?')){end(false);return}}
  if(a==='next'){if(st.id==='land'){const f=$('#pf');if(f&&f.requestSubmit)f.requestSubmit()}if(st.id==='limits')saveLimits();if(st.id==='std')saveStd();if(STEPS[cur+1]&&STEPS[cur+1].id==='done')end(true),show(STEPS.length-1);else show(cur+1)}});
window.BWEIN={show,end,STEPS,drawLimits,saveLimits};
drawLimits();
setTimeout(drawStd,0);if(location.hash==='#stdfahrt')setTimeout(()=>{const c=$('#stdfahrt');if(c&&c.scrollIntoView)c.scrollIntoView({block:'start'})},400);
if(location.hash==='#einrichtung'){const S=getS(),i=S.setup&&S.setup.step&&!S.setup.done?STEPS.findIndex(x=>x.id===S.setup.step):0;setTimeout(()=>show(Math.max(0,i)),300)}
})();
