/* Balloon Manager – Auswahl nach dem Tippen aufs Widget (#widget). Das Widget auf dem Startbildschirm (lib/widget.js) öffnet /login.html?r=/#widget;
   ohne Anmeldung zuerst die Anmeldung, danach hierher. Gezeigt werden die Fenster aus den Widget-Daten (gleiche Ampeln wie im Widget) mit Art, Tag, Fenster
   und – wo bekannt – Startplatz und Grund. Ein Tipp öffnet den Reiter: Region mit Startplatz, Tag und Fenster (wie «Dieses Fenster anzeigen»);
   Alpen, Weit, Eco, Gas mit «Bestimmter Tag» und rechnet. Die Ampeln stammen aus der Vorberechnung (Stand siehe Kopf), nicht aus einer neuen Rechnung. */
(function(){
'use strict';
if(typeof document==='undefined')return;
const $=s=>document.querySelector(s),T=s=>window.BWT?window.BWT(s):s,W=()=>window.BW||{};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const NAME={region:'Region',alpen:'Alpenüberquerung',weit:'Weitfahrt',eco:'Eco Flight',gas:'Gasballon'},LV={g:0,y:1,r:2},CN={g:'Go',y:'mit Einschränkungen',r:'nicht fahrbar',n:'keine Daten'};
const lamp=c=>'<span class="lamp l'+(c==='n'?'nd':LV[c])+'" role="img" aria-label="'+esc(T(CN[c]||CN.n))+'" title="'+esc(T(CN[c]||CN.n))+'"></span>';
const zday=t=>new Date(t).toLocaleDateString('sv',{timeZone:'Europe/Zurich'});
const dayTxt=d=>{const w=W();try{return w.fDay?w.fDay(Date.parse(d+'T12:00:00Z')):d}catch(e){return d}};
const hm=t=>{const w=W();try{return w.fHM?w.fHM(t):new Date(t).toLocaleTimeString('de-CH',{hour:'2-digit',minute:'2-digit'})}catch(e){return''}};
let D=null;
function css(){if($('#wsel-css'))return;const s=document.createElement('style');s.id='wsel-css';s.textContent=
  '#wsel{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center}'+
  '#wsel .wsb{background:var(--card,#fff);color:var(--fg,#13263a);width:min(560px,100vw);max-height:86vh;overflow:auto;border-radius:16px 16px 0 0;padding:14px 14px calc(14px + env(safe-area-inset-bottom));box-shadow:0 -4px 24px rgba(0,0,0,.3)}'+
  '#wsel h2{margin:0 0 4px;font-size:18px;display:flex;justify-content:space-between;align-items:center}#wsel .wsx{background:none;border:0;font-size:22px;color:inherit;cursor:pointer;min-width:40px;min-height:40px}'+
  '#wsel .wsi{display:flex;gap:10px;align-items:center;width:100%;text-align:left;margin:6px 0;padding:9px 10px;border-radius:10px;border:1px solid rgba(127,150,175,.35);background:transparent;color:inherit;cursor:pointer;font:inherit}'+
  '#wsel .wsi small{display:block;color:var(--mut,#6b7785);font-size:12.5px}#wsel .wsi[disabled]{opacity:.6;cursor:default}#wsel .wsk{font-weight:600;margin:12px 0 2px}';
  document.head.appendChild(s)}
function close(){const e=$('#wsel');if(e)e.remove()}
function render(){css();close();const e=document.createElement('div');e.id='wsel';e.setAttribute('role','dialog');e.setAttribute('aria-modal','true');e.setAttribute('aria-label',T('Welche Fahrt ansehen?'));
  let h='<div class="wsb"><h2>'+esc(T('Welche Fahrt ansehen?'))+'<button type="button" class="wsx" data-wsx aria-label="'+esc(T('Schliessen'))+'">×</button></h2>';
  if(!D)h+='<p class="note">'+esc(T('Lade …'))+'</p>';
  else if(D.err)h+='<p class="note">'+esc(D.err)+'</p>';
  else{const L=D.list||[];
    h+='<p class="note" data-wsstand>'+(D.at?esc(T('Stand'))+' '+esc(hm(D.at))+' · ':'')+esc(T('vorberechnet, ohne Strasi-Bodenkorrektur – die Rechnung im Reiter kann leicht abweichen.'))+'</p>';
    if(!D.on)h+='<p class="note">'+esc(T('Widget noch nicht eingerichtet: «Mein Profil» → Widget.'))+' <a href="profil.html#widget">'+esc(T('Einrichten'))+'</a></p>';
    if(!L.length)h+='<p class="note">'+esc(T('Noch keine Ampeln – die erste Vorberechnung läuft alle 3 Stunden.'))+'</p>';
    let k0='';L.forEach((x,i)=>{const kk=x.k+'|'+(x.gid||'');if(kk!==k0){k0=kk;h+='<div class="wsk">'+esc(T(NAME[x.k]||x.k))+(x.gn?' · '+esc(x.gn):'')+'</div>'+(x.err?'<p class="note" data-wserr="'+esc(x.k)+'">'+esc(x.err)+'</p>':'')}
      h+='<button type="button" class="wsi" data-wsi="'+i+'">'+lamp(x.c)+'<span><b>'+esc(dayTxt(x.d))+' · '+esc(T(x.w==='am'?'Morgen':'Abend'))+'</b>'+(x.site?' <span class="note">'+esc(x.site)+(x.t0?' '+esc(hm(x.t0)):'')+'</span>':'')+(x.why?'<small>'+esc(x.why)+'</small>':'')+'</span></button>'})}
  e.innerHTML=h+'</div>';document.body.appendChild(e)}
async function load(){D=null;render();
  try{const r=await fetch('/api/widget',{cache:'no-store',credentials:'same-origin'});if(r.status===401){location.href='/login.html?r=%2F%23widget';return}
    const j=await r.json();D=j&&!j.error?j:{err:(j&&j.reason)||T('Widget-Daten nicht verfügbar.')}}catch(e){D={err:T('Server nicht erreichbar')}}
  render()}
const wait=async(f,ms)=>{for(let i=0;i<(ms||20000)/250;i++){const v=f();if(v)return v;await new Promise(z=>setTimeout(z,250))}return null};
async function jump(x){close();try{history.replaceState(history.state,'',location.pathname+location.search+'#'+x.k)}catch(e){}
  const b=$('#tabs button[data-tab="'+x.k+'"]');if(b)b.click();const w=W();
  /* Startplatz finden: Kennung, sonst Name («bei Affoltern i.E.» beim aktuellen Ort), sonst der im Reiter gewählte (Fehler 20.12.2026: «aktueller Ort» hat
     keine Kennung in der Liste – der Tipp blieb ohne Wirkung) */
  const nm=v=>String(v||'').replace(/^bei /,'').split(' (')[0].trim().toLowerCase();
  const pick=()=>{const L=(w.sites&&w.sites())||[];for(const id of [x.gid,x.sid])if(id&&id!=='here'&&id!=='cust'&&L.some(s=>s.id===id))return L.find(s=>s.id===id);
    for(const n of [x.gn,x.site])if(n){const f=L.find(s=>nm(s.n)===nm(n));if(f)return f}return null};
  /* Region noch nie geladen (Seite direkt mit #widget geöffnet, Startplätze schon da): jetzt laden, sonst wartet der Sprung vergeblich (24.12.2026) */
  if(x.k==='region'&&w.ST&&!w.ST.surf&&!w.ST.surfAt&&w.loadRegion)try{w.loadRegion()}catch(e){}
  if(x.k==='region'){const S=await wait(()=>{if(!(w.ST&&w.ST.surf))return null;const P=pick();return w.S1(P?P.id:(w.Q&&w.Q.site))||null});if(!S||!S.daily)return;const d=S.daily.time.indexOf(x.d);if(d<0)return;
    const el=$('#t-region'),g=document.createElement('button');g.hidden=true;g.dataset.go=S.id+'|'+d+'|'+x.w;el.appendChild(g);g.click();g.remove();return}
  const key={alpen:'A',weit:'far',eco:'eco',gas:'gas'}[x.k],o=w.SET&&w.SET[key];if(!o)return;const off=Math.max(0,Math.round((Date.parse(x.d)-Date.parse(zday(Date.now())))/864e5));
  Object.assign(o,{when:'day',dayOff:off,days:off+1,tStart:''});if(x.k==='weit')o.mode='weit';if(x.k==='eco')o.mode='days';
  /* fest gewählter Startplatz der Widget-Zeile übernehmen (wie die Vorberechnung) */
  if(x.gid){if(x.k==='alpen'||x.k==='gas')o.sites=[x.gid];
    else{const P=pick();if(P){const n=String(P.n||'').split(' (')[0];o.cust={n,lat:P.lat,lon:P.lon};if(x.k==='weit')o.nSites=['cust'];else Object.assign(o,{name:n,lat:P.lat,lon:P.lon})}}}try{w.saveSet()}catch(e){}
  const run=await wait(()=>$({alpen:'#a-run',weit:'#w-run',eco:'#e-run',gas:'#g-run'}[x.k]));if(run&&!run.disabled)run.click()}
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest||!$('#wsel'))return;
  if(t.closest('[data-wsx]')||t.id==='wsel'){close();try{history.replaceState(history.state,'',location.pathname+location.search+'#region')}catch(_){}return}
  const i=t.closest('[data-wsi]');if(i&&D&&D.list){const x=D.list[+i.dataset.wsi];if(x)jump(x)}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#wsel'))close()});
const check=()=>{if(/^#widget\b/.test(location.hash||''))load()};
window.addEventListener('hashchange',check);setTimeout(check,1500);
window.BWWSEL={load,jump,close,get data(){return D}};
})();
