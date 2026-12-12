/* Mina – KI-Co-Pilotin im Browser (erfundene Person, Bild KI-erzeugt). Server: /api/mina (lib/mina.js).
   Mina rechnet nie selbst: der Browser schickt die Fakten der App-Rechnung, führt geprüfte Werkzeugaufrufe aus (sichtbar, rückgängig)
   und zeigt die Warnungen der App unverändert neben jeder Antwort. Ton aus als Standard; Stimme: Gerätestimme (Stufe A),
   Stufe B (quelloffene Stimme auf dem Gerät) ist vorbereitet (window.MINA_TTS), aber noch nicht eingebaut. */
(function(){
'use strict';
const W=()=>window.BW,T=s=>window.BWT?window.BWT(s):s,esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const lang=()=>{const l=(window.BWI&&window.BWI.lang)||'de';return['de','en','fr'].includes(l)?l:'de'};
const M={on:false,open:false,busy:false,hist:[],undo:[],voice:false,el:null};
try{M.voice=localStorage.getItem('bwMinaVoice')==='1'}catch(e){}
const tab=()=>{const b=document.querySelector('#tabs button.on[data-tab]');return b?b.dataset.tab:(location.hash.slice(1)||'region')};
const U=()=>window.U;const fm=(k,v)=>v==null||!isFinite(+v)?null:(U()&&U().fmt?U().fmt(k,+v):Math.round(v)+'');
const p2=n=>String(n).padStart(2,'0');
/* ---------- Fakten aus der App-Rechnung (nur was die Antwort braucht; keine Namen/E-Mail/Kennung; Koordinaten gerundet) ---------- */
function facts(){const B=window.B,Wb=W(),t=tab(),f={tab:t,units:U()&&U().get?U().get():null};if(!Wb)return f;
  try{const Q=Wb.Q,SET=Wb.SET;
    f.balloons=Wb.fleet().map(b=>({id:b.id,typ:b.lbl||b.typ||b.id}));
    f.cylTypes=Object.keys(Wb.CYL0||{}).map(k=>({id:k,n:(Wb.CYL0[k]||{}).n}));
    if(t==='region'){const ss=(Wb.ST.surf||[]);f.sites=ss.map(s=>({id:s.id,n:s.n}));const S=Wb.S1(Q.site);
      if(S){f.site={id:S.id,n:S.n,elev:fm('alt',S.elev0),lat:S.lat,lon:S.lon};const ws=[];
        if(S.daily)for(let d=0;d<Math.min(7,S.daily.time.length);d++)for(const w of['am','pm']){const e=B.evalWin(S,d,w,SET.th);if(e&&!e.past)ws.push({day:d,win:w==='am'?'morgen':'abend',date:e.date,lamp:['grün','gelb','rot'][e.lv],why:e.why})}
        f.windows=ws.slice(0,14);const e=Q.day!=null?B.evalWin(S,Q.day,Q.win||'am',SET.th):null;
        if(e){f.window={day:Q.day,win:Q.win==='pm'?'abend':'morgen',date:e.date,from:p2(new Date(e.start).getHours())+':00',to:p2(new Date(e.end).getHours())+':00',hours:e.hrs,lamp:['grün','gelb','rot'][e.lv]};
          f.warn=e.why;f.wind={max:fm('wind',e.wind),gust:fm('wind',e.gust),dir:e.dir!=null?Math.round(e.dir)+'°':null,vis:fm('dist',e.vis!=null?e.vis/1000:null),precip:e.precip!=null?(Math.round(e.precip*10)/10)+' mm':null}}
        f.hour=Q.hour!=null?p2(Q.hour)+':00':null;f.model=Q.model}}
    if(t==='region'||t==='lift'){const X=Wb.liftFor(t==='lift'?Wb.liftKey():'region'),R=X&&X.R;
      if(R){f.lift={ballon:R.b.lbl||R.b.id,start:fm('mass',R.total),max:fm('mass',R.b.mtow),surplus:fm('mass',R.surplus),hMax:R.hMaxOk!=null?fm('alt',R.hMaxOk):null,cyl:R.parts,people:1+R.pax.length,
        limits:(R.tplW||[]).map(x=>({art:x.hint?'Hinweis':'Grenze',text:window.BWTPLT?window.BWTPLT(x):x.k,quelle:x.src}))};f.people=1+R.pax.length;f.maxAlt=X.o&&X.o.hmax!=null?fm('alt',X.o.hmax):null;
        if(!R.mtowOk)(f.warn=f.warn||[]).push('Startgewicht über dem max. Abfluggewicht')}}
  }catch(e){f.note='Rechnung noch nicht vollständig'}
  return f}
/* ---------- Werkzeuge ausführen (nur App-Funktionen, jede Änderung mit Rückgängig) ---------- */
function snap(){const Wb=W();return{Q:Object.assign({},Wb.Q),lift:JSON.parse(JSON.stringify(Wb.SET.lift||{})),hot:Wb.SET.hot&&Wb.SET.hot.ball}}
function restore(s){const Wb=W();Object.assign(Wb.Q,s.Q);Wb.SET.lift=Object.assign(Wb.SET.lift||{},s.lift);if(Wb.SET.hot)Wb.SET.hot.ball=s.hot;Wb.saveSet();redraw()}
function redraw(){const Wb=W();try{if(tab()==='region')Wb.renderRegion();if(window.BWS&&window.BWS.render)window.BWS.render()}catch(e){}}
function apply(c){const Wb=W(),Q=Wb.Q,L=Wb.SET.lift,a=c.args;let txt='';
  if(c.name==='set_window'){Q.day=a.day;Q.win=a.win==='abend'?'pm':'am';Q.hour=null;txt=T('Fenster')+': '+(a.win==='abend'?T('Abend'):T('Morgen'))+' +'+a.day}
  else if(c.name==='set_hour'){const S=Wb.S1(Q.site),e=S&&window.B.evalWin(S,Q.day||0,Q.win||'am',Wb.SET.th);if(!e||!e.hrs.includes(a.hour))return{ok:false,why:T('Diese Stunde liegt nicht im Fenster')};Q.hour=a.hour;txt=T('Startzeit')+' '+p2(a.hour)+':00'}
  else if(c.name==='set_site'){Q.site=a.site;Q.hour=null;txt=T('Startplatz')+': '+(((Wb.ST.surf||[]).find(s=>s.id===a.site)||{}).n||a.site)}
  else if(c.name==='set_balloon'){L.ball=a.ball;L.mix=null;if(Wb.SET.hot)Wb.SET.hot.ball=a.ball;txt=T('Ballon')+': '+a.ball}
  else if(c.name==='set_people'){const P=String(L.pax||'').split(/[;,\s]+/).map(Number).filter(x=>x>0),n=a.n-1;while(P.length<n)P.push(80);P.length=n;L.pax=P.join(',');txt=T('Personen an Bord')+': '+a.n}
  else if(c.name==='set_cylinders'){const m=Object.assign({},Wb.liftCalc(L).mix||{});if(a.n)m[a.type]=a.n;else delete m[a.type];L.mix=m;txt=a.n+'× '+(((Wb.CYL0||{})[a.type]||{}).n||a.type)}
  else if(c.name==='set_max_alt'){L.hmax=a.m;txt=T('Fahrhöhe')+': '+fm('alt',a.m)}
  else return{ok:false,why:'?'};
  Wb.saveSet();redraw();return{ok:true,txt}}
/* ---------- Oberfläche ---------- */
const IMG='mina/',RM=()=>window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function css(){if(document.getElementById('mina-css'))return;const s=document.createElement('style');s.id='mina-css';s.textContent=
  '#mina-btn{position:fixed;right:14px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:8500;width:56px;height:56px;border-radius:50%;border:2px solid #fff;box-shadow:0 2px 10px rgba(0,0,0,.3);padding:0;background:#003a75 center/cover no-repeat;cursor:pointer}'+
  '#mina{position:fixed;right:10px;bottom:10px;z-index:8600;width:min(380px,calc(100vw - 20px));max-height:min(640px,calc(100vh - 20px));display:flex;flex-direction:column;background:var(--card,#fff);color:var(--fg,#13263a);border-radius:16px;box-shadow:0 6px 30px rgba(0,0,0,.35);overflow:hidden}body:has(#mina:not([hidden])) .tour-offer{display:none}'+
  '#mina .mhead{position:relative;height:150px;overflow:hidden;flex:none;background:#8db6d8}#mina .mhead img{position:absolute;inset:-8px;width:calc(100% + 16px);height:calc(100% + 16px);object-fit:cover;object-position:50% 22%;transition:transform .3s ease-out}'+
  '#mina .mhead .mbt{position:absolute;top:8px;right:8px;display:flex;gap:6px}#mina .mhead button{background:rgba(0,0,0,.45);color:#fff;border:0;border-radius:16px;min-width:32px;height:32px;margin:0;padding:0 8px}'+
  '#mina .mtag{position:absolute;left:8px;bottom:6px;color:#fff;font-size:11px;text-shadow:0 1px 3px rgba(0,0,0,.8)}#mina .mtag b{font-size:16px;display:block}#mina .mki{font-size:11px;font-weight:600;background:rgba(0,0,0,.45);border-radius:8px;padding:1px 6px;margin-left:4px;vertical-align:middle}'+
  '#mina .mlog{flex:1;overflow:auto;padding:10px;display:flex;flex-direction:column;gap:6px;font-size:14px}#mina .mu{align-self:flex-end;background:rgba(0,139,210,.2);border-radius:12px 12px 2px 12px;padding:6px 10px;max-width:85%}'+
  '#mina .ma{align-self:flex-start;background:rgba(127,150,175,.18);border-radius:12px 12px 12px 2px;padding:6px 10px;max-width:90%;white-space:pre-wrap}#mina .mchg{align-self:flex-start;font-size:12px;background:rgba(230,180,60,.2);border:1px solid rgba(230,180,60,.7);border-radius:10px;padding:3px 8px}'+
  '#mina .mchg button{margin:0 0 0 6px;padding:1px 8px;min-height:0;font-size:12px}#mina .mwarn{font-size:12px}#mina .mfoot{flex:none;border-top:1px solid var(--line,#ddd);padding:8px;display:flex;gap:6px;align-items:center}'+
  '#mina .mfoot input{flex:1;min-width:0;margin:0}#mina .mfoot button{margin:0;min-width:40px}#mina .mnote{flex:none;font-size:11px;color:var(--mut,#667);padding:0 10px 6px}'+
  '#mina .mhead.talk img.mp{filter:drop-shadow(0 0 6px rgba(255,236,180,.9))}@keyframes mbreath{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-1px) scale(1.006)}}#mina .mhead img.mp{animation:mbreath 5s ease-in-out infinite}'+
  '@media (prefers-reduced-motion: reduce){#mina .mhead img{transition:none;animation:none!important}}';document.head.appendChild(s)}
function btn(){if(document.getElementById('mina-btn'))return;css();const b=document.createElement('button');b.id='mina-btn';b.type='button';b.title='Mina';b.setAttribute('aria-label',T('Mina, KI-Co-Pilotin'));
  b.style.backgroundImage="image-set(url('"+IMG+"avatar-128.webp') type('image/webp'), url('"+IMG+"avatar-128.png') type('image/png'))";b.onclick=open;document.body.appendChild(b)}
function open(){if(M.el){M.el.hidden=false;M.open=true;return}const d=document.createElement('section');d.id='mina';d.setAttribute('role','dialog');d.setAttribute('aria-label','Mina');
  d.innerHTML='<div class="mhead"><picture><source srcset="'+IMG+'bg-480.webp 480w, '+IMG+'bg-960.webp 960w" sizes="380px" type="image/webp"><img class="mb" src="'+IMG+'bg-960.jpg" alt=""></picture>'+
    '<picture><source srcset="'+IMG+'person-480.webp 480w, '+IMG+'person-960.webp 960w" sizes="380px" type="image/webp"><img class="mp" src="'+IMG+'person-480.png" alt="'+esc(T('Mina, KI-Co-Pilotin'))+'"></picture>'+
    '<div class="mtag"><b>Mina <span class="mki">'+esc(T('KI'))+'</span></b></div><div class="mbt"><button type="button" data-mv aria-pressed="'+M.voice+'" title="'+esc(T('Ton'))+'">'+(M.voice?'🔊':'🔇')+'</button><button type="button" data-mx aria-label="'+esc(T('Schliessen'))+'">×</button></div></div>'+
    '<div class="mlog" aria-live="polite"></div><div class="mnote">'+esc(T('Mina rechnet nicht selbst – alle Zahlen aus der App. Entscheid beim Piloten.'))+'</div>'+
    '<form class="mfoot"><input type="text" maxlength="500" placeholder="'+esc(T('Frag Mina …'))+'" aria-label="'+esc(T('Frage an Mina'))+'">'+(SR()?'<button type="button" class="sec" data-mm aria-label="'+esc(T('Sprechen'))+'">🎤</button>':'')+'<button type="submit">→</button></form>';
  document.body.appendChild(d);M.el=d;M.open=true;
  d.querySelector('[data-mx]').onclick=()=>{d.hidden=true;M.open=false;try{speechSynthesis.cancel()}catch(e){}};
  d.querySelector('[data-mv]').onclick=e=>{M.voice=!M.voice;try{localStorage.setItem('bwMinaVoice',M.voice?'1':'0')}catch(_){}e.currentTarget.textContent=M.voice?'🔊':'🔇';e.currentTarget.setAttribute('aria-pressed',M.voice);if(!M.voice)try{speechSynthesis.cancel()}catch(_){}};
  d.querySelector('form').onsubmit=e=>{e.preventDefault();const i=e.target.querySelector('input'),v=i.value.trim();if(v&&!M.busy){i.value='';ask(v)}};
  const mm=d.querySelector('[data-mm]');if(mm)mm.onclick=listen;
  /* Parallaxe: Hintergrund und Person gegeneinander um wenige Pixel (bei «Bewegung reduzieren» aus) */
  const hd=d.querySelector('.mhead'),mv=(x,y)=>{if(RM())return;hd.querySelector('img.mb').style.transform='translate('+(-x*4)+'px,'+(-y*3)+'px)';hd.querySelector('img.mp').style.transform='translate('+(x*6)+'px,'+(y*4)+'px)'};
  hd.addEventListener('pointermove',e=>{const r=hd.getBoundingClientRect();mv((e.clientX-r.left)/r.width-.5,(e.clientY-r.top)/r.height-.5)});hd.addEventListener('pointerleave',()=>mv(0,0));
  window.addEventListener('deviceorientation',e=>{if(M.open&&e.gamma!=null)mv(Math.max(-1,Math.min(1,e.gamma/30))/2,Math.max(-1,Math.min(1,(e.beta-45)/30))/2)});
  say('a',T('Hallo, ich bin Mina. Ich kenne die Rechnung dieses Reiters und kann Startzeit, Startplatz, Ballon, Personen oder Flaschen für dich ändern.'));
  d.querySelector('input').focus()}
function say(r,t){const L=M.el&&M.el.querySelector('.mlog');if(!L)return;const p=document.createElement('div');p.className=r==='u'?'mu':'ma';p.textContent=t;L.appendChild(p);L.scrollTop=L.scrollHeight;
  if(r==='a'){M.hist.push({r:'a',t});speak(t)}else M.hist.push({r:'u',t});M.hist=M.hist.slice(-8)}
function warnBox(f){const L=M.el&&M.el.querySelector('.mlog');if(!L)return;const red=(f.warn||[]).filter(Boolean),lim=((f.lift&&f.lift.limits)||[]);if(!red.length&&!lim.length)return;
  const p=document.createElement('div');p.className='mwarn box '+(red.length||lim.some(x=>x.art==='Grenze')?'l2':'l1');p.innerHTML=red.map(x=>'<div>'+esc(x)+'</div>').join('')+lim.map(x=>'<div>'+esc(T(x.art)+': '+x.text)+' <span class="note">'+esc(x.quelle||'')+'</span></div>').join('');L.appendChild(p);L.scrollTop=L.scrollHeight}
function chg(txt,s){const L=M.el.querySelector('.mlog'),p=document.createElement('div');p.className='mchg';p.innerHTML=esc(T('Mina hat geändert')+': '+txt)+'<button type="button" class="sec">'+esc(T('zurück'))+'</button>';
  p.querySelector('button').onclick=()=>{restore(s);p.querySelector('button').remove();p.append(' · '+T('zurückgenommen'))};L.appendChild(p);L.scrollTop=L.scrollHeight}
async function post(o){const r=await fetch('/api/mina',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(o)});let j={};try{j=await r.json()}catch(e){}if(!r.ok&&!j.reason)j.reason=T('Mina antwortet gerade nicht.');return j}
async function ask(q){M.busy=true;say('u',q);const hist=M.hist.slice(0,-1),base={lang:lang(),tab:tab(),msg:q,hist};
  try{let j=await post(Object.assign({},base,{facts:facts()}));
    if(j.calls&&j.calls.length){const done=[];for(const c of j.calls){const s=snap(),r=apply(c);if(r.ok){chg(r.txt,s);done.push({name:c.name,args:c.args,ok:true})}else done.push({name:c.name,ok:false,why:r.why})}
      await new Promise(r=>setTimeout(r,250));const f=facts();j=await post(Object.assign({},base,{facts:f,applied:done}));if(j.text)say('a',j.text);else if(j.reason)say('a',j.reason);warnBox(f)}
    else if(j.text){say('a',j.text);warnBox(facts())}else say('a',j.reason||T('Mina antwortet gerade nicht.'))}
  catch(e){say('a',T('Mina antwortet gerade nicht.'))}finally{M.busy=false}}
/* ---------- Stimme: Stufe A Gerätestimme (beste vorhandene je Sprache), Stufe B über window.MINA_TTS (vorbereitet) ---------- */
function bestVoice(){try{const L=speechSynthesis.getVoices().filter(v=>v.lang&&v.lang.toLowerCase().startsWith(lang()));const sc=v=>(/natural|neural|premium|enhanced|wavenet|online/i.test(v.name)?4:0)+(/female|frau|femme|anna|petra|helena|katja|amélie|amelie|marie|sara|samantha|serena/i.test(v.name)?2:0)+(v.localService?1:0);return L.sort((a,b)=>sc(b)-sc(a))[0]||null}catch(e){return null}}
function speak(t){if(!M.voice)return;const hd=M.el&&M.el.querySelector('.mhead');try{if(window.MINA_TTS&&window.MINA_TTS.speak){window.MINA_TTS.speak(t,lang());return}
  const u=new SpeechSynthesisUtterance(t),v=bestVoice();u.lang={de:'de-CH',en:'en-GB',fr:'fr-CH'}[lang()];if(v)u.voice=v;u.onstart=()=>hd&&hd.classList.add('talk');u.onend=u.onerror=()=>hd&&hd.classList.remove('talk');speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){}}
const SR=()=>window.SpeechRecognition||window.webkitSpeechRecognition;
function listen(){const C=SR();if(!C)return;try{const r=new C();r.lang={de:'de-CH',en:'en-GB',fr:'fr-CH'}[lang()];r.interimResults=false;r.maxAlternatives=1;r.onresult=e=>{const v=e.results[0][0].transcript;if(v&&!M.busy)ask(v)};r.start()}catch(e){}}
/* ---------- Start: nur wenn eingerichtet und im Paket ---------- */
async function boot(){try{const r=await fetch('/api/mina',{cache:'no-store'});if(!r.ok)return;const j=await r.json();M.on=!!j.on;if(M.on)btn()}catch(e){}}
document.addEventListener('bm:me',boot);
window.BWMINA={M,facts,apply,boot,open,ask};
})();
