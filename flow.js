/* Geführter Ablauf in den Fahrreitern (Region, Alpen, Weit/Nacht/Regionen, Eco, Gasballon) und Reiter «Wetter» (Wunsch David 14.12.2026).
   Je Reiter zwei Stufen: «in» = Eingaben (Assistent aus step.js, Schritt für Schritt) und «res» = Ergebnis (Ampel, Rangliste, Karte mit Luftraum,
   Sicherheitswarnungen, Teilen, Fahrt anpassen). «Weiter → Wetter» öffnet den Reiter Wetter mit genau der gewählten Fahrt.
   Die Wetterdetails der gewählten Fahrt stehen nur dort (far.js renderGasDetail schreibt sie in #wxd-…, die Reiter-eigenen Wetterteile
   liegen in index.html schon im Reiter Wetter). Nichts wird zusätzlich abgerufen: die Daten der gewählten Fahrt sind geladen.
   Reine Darstellung – keine Rechnung, keine Bewertung, keine Grenzwerte. */
(function(){
'use strict';
const W=window.BW||{},$=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const BW=()=>window.BW||W;
const CFG={region:{sec:'#t-region',sel:null,map:()=>BW().mapR},alpen:{sec:'#t-alpen',sel:'#a-detail',map:()=>BW().mapA},weit:{sec:'#t-weit',sel:'#w-detail',map:()=>BW().mapW},
  eco:{sec:'#t-eco',sel:'#e-detail2',map:()=>BW().mapE},gas:{sec:'#t-gas',sel:'#g-detail',map:()=>BW().mapG}};
const NAMES={region:'Region',alpen:'Alpenüberquerung',weit:'Weitfahrt',eco:'Eco Flight',gas:'Gasballon'};
const FL={};for(const k in CFG)FL[k]={stage:'in',seen:null,has:false,info:null};
let CUR=null,WXR=null;
/* Uhrzeiten ohne gezeichnete Ansicht (Reiter Wetter, Schieber, nachgeladene Teile): Zone des Startorts der gewählten Fahrt */
if(window.B&&B.Z)B.Z.fb=()=>CUR&&CUR.tz;
const sec=t=>CFG[t]?$(CFG[t].sec):null;
const vis=t=>{const s=sec(t);return!!(s&&!s.hidden)};
const names=t=>(window.BWSTEP&&window.BWSTEP.WZN&&window.BWSTEP.WZN[t])||['Ballon','Startplatz','Eckdaten','Zeitraum'];
const lampH=lv=>'<span class="lamp l'+(lv==null?'x':lv)+'"></span>';
const LVT=['Go','mit Vorbehalt','No-Go'];
/* einmal je Ansicht: «Zeiten: Ortszeit Lissabon, WEZ» bzw. «Zeiten: UTC» – leer, wenn die Zone die des Geräts ist */
function zNote(i){const b=window.B;if(!b||!b.zoneTxt||!i)return'';const x=b.zoneTxt(String(i.label||'').split(',')[0],i.tz||null,Date.now());return x?'<div class="note tzn">'+esc(x)+'</div>':''}

/* ---------- Stufen ---------- */
function barHtml(t){const n=names(t),N=n.length+2;
  return'<div class="wzbar"><div class="wzfill" style="width:'+Math.round((n.length+1)/N*100)+'%"></div></div><div class="wzsteps">'+
    n.map((x,i)=>'<button type="button" class="wzst done" data-flgo="in" data-flstep="'+i+'"><span class="stn">'+(i+1)+'</span>'+esc(x)+'</button>').join('')+
    '<button type="button" class="wzst on" aria-current="step"><span class="stn">'+(n.length+1)+'</span>Ergebnis</button>'+
    '<button type="button" class="wzst" data-flgo="wx"><span class="stn">'+(n.length+2)+'</span>Wetter</button></div>'+zNote(FL[t].info)}
function navHtml(t){const n=names(t);return'<button type="button" data-flgo="in" data-flstep="'+(n.length-1)+'">← Zurück</button><button type="button" class="pri" data-flgo="wx">Weiter → Wetter</button>'}
function apply(t){const s=sec(t);if(!s)return;const f=FL[t];s.dataset.stage=f.stage;
  const bar=s.querySelector('[data-flbar]'),nav=s.querySelector('[data-flnav]');
  if(bar){const h=f.stage==='res'?barHtml(t):'';if(bar.innerHTML!==h)bar.innerHTML=h}
  if(nav){const h=f.stage==='res'?navHtml(t):'';if(nav.innerHTML!==h)nav.innerHTML=h}
  s.querySelectorAll('[data-wz] [data-flgo]').forEach(b=>{b.disabled=!f.has})}
/* Nach jedem Zeichnen eines Reiters: o.res = Ergebnisliste (neue Liste = neu gerechnet → Ergebnis zeigen), o.sel = {lv,label} der gewählten Fahrt */
/* o.hold (Region): Daten laden von selbst – nur beim ersten Laden zum Ergebnis springen, beim Nachladen die Stufe behalten */
function sync(t,o){const f=FL[t];if(!f)return;o=o||{};const has=!!(o.res&&(!Array.isArray(o.res)||o.res.length)),fresh=o.res!==f.seen,first=!f.ever;
  if(has)f.seen=o.res;else if(!o.hold)f.seen=o.res;f.has=has;f.info=has&&o.sel?Object.assign({tz:(window.B&&B.Z&&B.Z.site)||null},o.sel):null;
  if(o.hold){if(has&&first){f.ever=1;f.stage='res'}}
  else{if(fresh){if(has&&!o.busy&&!o.keep)f.stage='res';else if(!has)f.stage='in'}
    if(!has&&f.stage==='res')f.stage='in'}
  if(CUR&&CUR.tab===t){if(f.info)CUR=Object.assign({tab:t},f.info);else if(!has)CUR=null}
  if(f.info&&o.auto!==false&&((fresh&&!o.keep)||vis(t)&&(!CUR||CUR.tab!==t||CUR.key!==f.info.key)))CUR=Object.assign({tab:t},f.info);
  apply(t);paint()}
function go(t,st,step){const f=FL[t];if(!f)return;
  if(st==='wx'){if(f.info)CUR=Object.assign({tab:t},f.info);openWx();return}
  if(st==='res'&&!f.has)return;f.stage=st;apply(t);
  if(st==='in'&&step!=null){const b=sec(t).querySelector('[data-wz] .wzst[data-wzgo="'+step+'"]');if(b)b.click()}
  if(st==='res'){const m=CFG[t].map&&CFG[t].map();if(m&&m.resize)setTimeout(()=>{try{m.resize()}catch(e){}},30)}
  const s=sec(t);if(s)try{s.scrollIntoView({block:'start'})}catch(e){}}

/* ---------- Reiter Wetter ---------- */
const REG=[['fahrt','Unterwegs'],['hoehe','Höhenwind'],['modelle','Modelle'],['lage','Grosswetterlage'],['karte','Karte'],['stationen','Stationen']];
const src=()=>CUR?CUR.tab:'region';
function wxEl(sel){return sel?document.getElementById('wxd-'+String(sel).replace(/^#/,'')):null}
function hasP(p){const b=$('#wx-body');if(!b)return false;if(['karte','lage','stationen'].includes(p))return true;const s=src();
  return[...b.querySelectorAll('[data-wxp="'+p+'"]')].some(e=>{const w=e.closest('[data-wxsrc]');return(!w||w.dataset.wxsrc===s)&&e.textContent.trim().length>0})}
function renderWx(){const sx=$('#t-wetter'),hd=$('#wx-head'),rg=$('#wx-reg'),b=$('#wx-body');if(!sx||!hd||!rg||!b)return;const s=src();
  b.querySelectorAll('[data-wxsrc]').forEach(e=>{e.hidden=e.dataset.wxsrc!==s});
  const L=REG.filter(x=>hasP(x[0])).map(x=>x[0]==='fahrt'&&s==='region'?['fahrt','Start und Tag']:x);
  if(!WXR||!L.some(x=>x[0]===WXR))WXR=CUR?(L[0]||['karte'])[0]:'karte';
  hd.innerHTML=CUR?'<div class="wxhd l'+CUR.lv+'"><div class="wxhd-t">'+lampH(CUR.lv)+'<span><b>Wetter für:</b> '+esc(CUR.label||'')+' <span class="note">· '+esc(NAMES[CUR.tab]||'')+' · '+esc(LVT[CUR.lv]||'')+'</span></span></div><button type="button" data-flback="1">← zurück zur Rangliste</button></div>'+zNote(CUR):
    '<div class="note wxnone">Noch keine Fahrt gewählt. Rechne in einem Fahrreiter und tippe «Weiter → Wetter».</div>';
  rg.innerHTML=L.map(x=>'<button type="button" role="tab" data-wxr="'+x[0]+'" aria-selected="'+(x[0]===WXR)+'"'+(x[0]===WXR?' class="on"':'')+'>'+esc(x[1])+'</button>').join('');
  sx.dataset.wxr=WXR;wake(WXR);
  /* Register «Modelle»: Modellvergleich erst jetzt rechnen (lädt die Felder der anderen Modelle einmal, danach Zwischenspeicher) */
  if(WXR==='modelle'&&CUR&&CFG[CUR.tab]&&CFG[CUR.tab].sel&&window.BWF&&window.BWF.robust)try{window.BWF.robust(CFG[CUR.tab].sel)}catch(e){}
  if(WXR==='modelle'&&s==='region'&&sx.dataset.mvr!=='1'&&window.BW&&window.BW.renderTraj){sx.dataset.mvr='1';setTimeout(()=>{try{window.BW.renderTraj()}catch(e){}},0)}else if(WXR!=='modelle')sx.dataset.mvr=''}
/* sichtbar gewordene Karten/Grafiken neu ausmessen; Grosswetterlage erst beim Öffnen des Registers (kein Abruf beim Start) */
function wake(p){setTimeout(()=>{try{if(p==='karte'&&window.BWX)window.BWX.render();if(p==='lage'&&window.BWSYN){const Y=window.BWSYN;if(Y.S.F)Y.render();else Y.load().then(()=>Y.render()).catch(()=>{});if(Y.S.map&&Y.S.map.resize)Y.S.map.resize()}
    window.dispatchEvent(new Event('resize'))}catch(e){}},40)}
function openWx(){WXR=null;const c=CUR&&CFG[CUR.tab]&&CFG[CUR.tab].sel;if(c&&window.BWX&&window.BWX.show)try{window.BWX.show(c)}catch(e){}
  try{if(location.hash!=='#wetter')location.hash='wetter'}catch(e){}const b=$('#tabs button[data-tab="wetter"]');if(b&&!b.classList.contains('on'))b.click();renderWx();
  const s=$('#t-wetter');if(s)try{s.scrollIntoView({block:'start'})}catch(e){}}
/* Reiter-Knopf «Wetter» in der Ampelfarbe der gewählten Fahrt */
function paint(){const b=$('#tabs button[data-tab="wetter"]');if(b){b.classList.remove('wxl0','wxl1','wxl2');if(CUR&&CUR.lv!=null)b.classList.add('wxl'+CUR.lv);b.title=CUR?'Wetter für: '+(CUR.label||''):''}
  if(vis2('#t-wetter'))renderWx()}
const vis2=q=>{const e=$(q);return!!(e&&!e.hidden)};

document.addEventListener('click',e=>{const t=e.target&&e.target.closest?e.target:null;if(!t)return;
  const g=t.closest('[data-flgo]');if(g&&!g.disabled){const s=g.closest('section[id^="t-"]'),tab=s&&s.id.slice(2);if(tab&&FL[tab]){e.preventDefault();go(tab,g.dataset.flgo,g.dataset.flstep!=null?+g.dataset.flstep:null)}return}
  const r=t.closest('[data-wxr]');if(r&&r.closest('#wx-reg')){WXR=r.dataset.wxr;renderWx();return}
  if(t.closest('[data-flback]')&&CUR){const tab=CUR.tab;const b=$('#tabs button[data-tab="'+tab+'"]');try{location.hash=tab}catch(x){}if(b)b.click();go(tab,'res');return}});

/* ---------- Bausteine der Rangliste: Ampel mit kurzem Grund, Luftraum, Gas ---------- */
const KMH=/\s*\d+(?:[.,]\d+)?(?:\s*[|/]\s*\d+(?:[.,]\d+)?)?\s*km\/h/g;
function reason(r,lv){let s=!r.ok?(r.why||(r.notes||[])[0]||'keine zulässige Landung'):((r.notes||[]).find(x=>x&&!/^Fahrt gekürzt/.test(x))||(r.notes||[])[0]||(lv?'Vorbehalt':'keine Beanstandung'));
  s=String(s).replace(KMH,'').replace(/\(\s*\)/g,'').replace(/\s{2,}/g,' ').trim();return s.length>64?s.slice(0,62)+'…':s}
function ampel(r,lv){lv=lv==null?(r.lv!=null?r.lv:r.spWarn?1:0):lv;const n=(r.notes||[]).length;
  return lampH(lv)+' <span class="flwhy">'+esc(reason(r,lv))+(n>1?' <span class="note">+'+(n-1)+'</span>':'')+'</span>'}
function air(r){const w=r.warns||[];return w.length?'<span class="chip l1">'+w.length+'×</span> <span class="note">'+esc(String(w[0]).slice(0,40))+(w.length>1?' …':'')+'</span>':'<span class="note">frei</span>'}
const Z=q=>q.alt!=null?q.alt:(q.ft||0)*0.3048;
/* Gas für die Heissluft-Fahrt grob (Standardatmosphäre) – genau mit dem Wetter entlang der Fahrt im Detail («Zusammenfassung» im Reiter Wetter) */
function gasNeed(r,lk){try{const X=BW().liftFor&&BW().liftFor(lk),R=X&&X.R,E=window.BWE;if(!R||!E||!E.rateLh||!(R.fuelL>0))return null;const P=r.path||[];let tot=0;
  for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i],dt=(b.t-a.t)/36e5;if(!(dt>0))continue;const z=(Z(a)+Z(b))/2,q=E.rateLh(15-6.5*z/1000,z,R.total,R.b.vol);if(q&&q.lh>0)tot+=q.lh*dt}
  const S=BW().SET||{},res=R.fuelL*((S.hot&&S.hot.res)||20)/100;return{tot,left:R.fuelL-tot,ok:R.fuelL-tot>=res,res}}catch(e){return null}}
function gasCell(r,lk){const g=gasNeed(r,lk);if(!g)return'<span class="note">–</span>';return g.ok?'ja <span class="note">≈ '+Math.round(g.left)+' l übrig</span>':g.left>=0?'<b>knapp</b> <span class="note">Reserve unterschritten</span>':'<b>nein</b> <span class="note">≈ '+Math.round(-g.left)+' l fehlen</span>'}

window.BWFL={sync,go,FL,CFG,wxEl,renderWx,openWx,paint,reason,ampel,air,gasNeed,gasCell,cur:()=>CUR,setCur:c=>{CUR=c;paint()},reg:()=>WXR};
})();
