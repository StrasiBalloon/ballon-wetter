/* Balloon Manager – Nutzer-Protokoll und Fehlerbericht.
   Protokoll: hält fest, was in der App angetippt und geändert wurde, welche Abrufe fehlschlugen und welche Fehler auftraten, und schickt es
   gebündelt an den Server (30 Tage aufbewahrt, nur der Admin sieht es). Nicht festgehalten: Passwörter, Schlüssel, frei eingetippter Text.
   Fehlerbericht: «Problem melden» schickt die Beschreibung zusammen mit den letzten Schritten, Version, Gerät und Einstellungen (ohne Schlüssel).
   Läuft nur mit eigener Anmeldung (BWK.me()). */
(function(){
'use strict';
if(typeof fetch!=='function'||typeof document==='undefined'||location.protocol==='file:')return;
const $=s=>document.querySelector(s),me=()=>window.BWK&&window.BWK.me&&window.BWK.me(),BUF=[],MAX=250;let sent=0,lastErr='';
const cut=(s,n)=>String(s==null?'':s).replace(/\s+/g,' ').trim().slice(0,n||160);
function add(k,d){BUF.push({t:Date.now(),k,d:cut(d,220)});if(BUF.length>MAX){BUF.shift();sent=Math.max(0,sent-1)}}
const tabNow=()=>{const b=$('#tabs button.on');return b?b.dataset.tab:''};
const dkey=el=>{const d=el.dataset||{};for(const k of Object.keys(d))if(k!=='noi18n'&&k!=='paired')return k+(d[k]&&d[k].length<40?'='+d[k]:'');return el.id||el.name||''};
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;const b=t.closest('button,a,summary,[data-tab],tr.clk,.win');if(!b)return;
  if(b.dataset&&b.dataset.tab&&b.closest('#tabs'))return add('Reiter',b.dataset.tab);
  add('Klick',(cut(b.textContent,50)||b.tagName)+(dkey(b)?' ['+dkey(b)+']':'')+' · '+tabNow())},true);
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.tagName)return;const ty=(t.type||'').toLowerCase();if(ty==='password'||ty==='file')return add('Eingabe',(dkey(t)||ty)+(ty==='file'?' ('+(t.files?t.files.length:0)+' Datei)':''));
  const v=t.tagName==='SELECT'?t.value:ty==='checkbox'||ty==='radio'?(t.checked?'ein':'aus'):ty==='number'||ty==='range'||ty==='date'||ty==='time'?t.value:'(Text)';add('Eingabe',(dkey(t)||t.tagName)+' → '+v+' · '+tabNow())},true);
/* «ResizeObserver loop …» ist ein harmloser Hinweis des Browsers (Grössenänderung erst im nächsten Bild verarbeitet), kein Programmfehler – wie in app.js nicht mitzählen */
window.addEventListener('error',e=>{if(e&&/^ResizeObserver loop/.test(e.message||''))return;lastErr=cut((e.message||'Fehler')+' @ '+String(e.filename||'').split('/').pop()+':'+(e.lineno||0),300);add('Fehler',lastErr)});
window.addEventListener('unhandledrejection',e=>{const r=e.reason;lastErr=cut((r&&(r.message||r.reason))||r,300);add('Fehler',lastErr)});
/* fehlgeschlagene Abrufe: nur Server und Pfad, nie die Abfrage (dort können Schlüssel stehen) */
/* Kein Fehler (Auswertung der Fehlerliste 25.12.2026): Abrufe, die der Browser beim Verlassen oder Neuladen der Seite abbricht (pagehide/beforeunload) oder die die App selbst abbricht (AbortError);
   401 auf eigenen Schnittstellen (Sitzung abgelaufen – die App schickt zur Anmeldung); aufgebrauchtes meteoblue-Guthaben (503 mb_credits bzw. 429) nur einmal je Sitzung als Hinweis. */
let leaving=false,mbOnce=false;window.addEventListener('pagehide',()=>{leaving=true});window.addEventListener('beforeunload',()=>{leaving=true;setTimeout(()=>{leaving=false},4000)});window.addEventListener('pageshow',()=>{leaving=false});
const F0=window.fetch;window.fetch=function(u,o){const s=String(u&&u.url||u),m=(o&&o.method)||'GET';let nm=s;try{const x=new URL(s,location.href);nm=(x.origin===location.origin?'':x.hostname)+x.pathname;if(x.pathname==='/api/get'&&x.searchParams.get('url'))nm='/api/get → '+new URL(x.searchParams.get('url')).hostname}catch(_){}
  const t0=Date.now(),vis=document.visibilityState;return F0.apply(this,arguments).then(r=>{
    /* erwartet, kein Fehler: E-Mail noch nicht bestätigt (die App wartet still); Schreibbremse des Einstellungs-Abgleichs (sync.js schickt nach 2,5 s selbst nochmals);
       Live-Senden an eine schon beendete Fahrt (409 – cockpit.js schaltet das Senden aus und notiert «Senden aus») */
    const mb=/meteoblue/.test(nm)&&(r.status===503||r.status===429||r.status===402);if(mb&&!mbOnce){mbOnce=true;add('Hinweis','meteoblue-Guthaben aufgebraucht oder Dienst überlastet (HTTP '+r.status+') – die App rechnet ohne meteoblue weiter')}
    const exp=mb||(r.status===401&&nm.charAt(0)==='/')||(r.status===403&&r.headers&&r.headers.get('x-bm-code')==='verify')||(r.status===429&&nm==='/api/prefs')||(r.status===409&&nm==='/api/track/ingest');
    if(!r.ok&&!exp&&!/\/api\/(log|me|use|maptiler|webcams)$/.test(nm))add('Abruf fehlgeschlagen',m+' '+nm+' → HTTP '+r.status+(r.headers&&r.headers.get('x-bw-sw')?' ('+r.headers.get('x-bw-sw')+')':''));
    /* «langsam» nur, wenn die Seite die ganze Zeit sichtbar war (im Hintergrund hält der Browser Antworten an) und nicht für Hintergrund-Meldungen */
    else if(Date.now()-t0>15000&&vis==='visible'&&document.visibilityState==='visible'&&!/\/api\/(log|use)$/.test(nm))add('Abruf langsam',m+' '+nm+' '+Math.round((Date.now()-t0)/1000)+' s');return r},
  e=>{const net=e&&(e.name==='TypeError'||e.name==='AbortError');if(leaving||(e&&e.name==='AbortError')||document.visibilityState==='hidden')throw e;add(net?'Netzfehler':'Abruf fehlgeschlagen',m+' '+nm+' → '+(navigator.onLine===false?'offline':net?'keine Verbindung oder vom Browser blockiert':cut(e&&e.message,80)));throw e})};
/* Statuszeile der App (Meldungen an den Nutzer) mitschreiben */
setTimeout(()=>{const st=$('#stat');if(st&&typeof MutationObserver==='function'){let last='';new MutationObserver(()=>{const t=cut(st.textContent,200);if(t&&t!==last){last=t;if(/fehl|nicht|Fehler|überlast|limit|error/i.test(t))add('Meldung',t)}}).observe(st,{childList:true,characterData:true,subtree:true})}},1500);
/* Ohne Netz (Startplatz, in der Luft) gingen die Einträge bisher verloren – gerade dann, wenn etwas nicht klappte (26.12.2026). Nicht Gesendetes bleibt auf dem Gerät und geht beim nächsten Öffnen mit;
   nur für dasselbe Konto (Fingerabdruck der Adresse), höchstens 120 Einträge und 7 Tage. */
const QK='bwUlogQ',hq=s=>{let h=5381;for(const c of String(s||''))h=(h*33^c.charCodeAt(0))>>>0;return h.toString(36)},acctQ=()=>{let a='';try{a=(me()&&me().email)||localStorage.getItem('bwAcct')||''}catch(e){}return a?hq(a):''};
function keep(){try{const L=BUF.slice(sent).slice(-120);if(!L.length)return;localStorage.setItem(QK,JSON.stringify({a:acctQ(),ev:L}))}catch(e){}}
function kept(){try{const o=JSON.parse(localStorage.getItem(QK)||'null');if(!o)return;const a=acctQ();if(!a)return;localStorage.removeItem(QK);if(o.a!==a||!Array.isArray(o.ev))return;
    const have=new Set(BUF.map(e=>e.t+e.k+e.d)),L=o.ev.filter(e=>e&&e.t>Date.now()-7*864e5&&!have.has(e.t+e.k+e.d));if(L.length)BUF.splice(sent,0,...L)}catch(e){}}
function flush(bye){if(!me()||!me().feat){if(bye)keep();return}kept();if(sent>=BUF.length)return;if(navigator.onLine===false){keep();return}const ev=BUF.slice(sent,sent+120),body=JSON.stringify({ev});sent+=ev.length;
  try{if(bye&&navigator.sendBeacon)navigator.sendBeacon('/api/log',new Blob([body],{type:'application/json'}));else F0('/api/log',{method:'POST',headers:{'content-type':'application/json'},body,keepalive:true}).catch(()=>{sent=Math.max(0,sent-ev.length);keep()})}catch(e){}}
/* selten senden: jeder Versand ist ein Schreibvorgang im Speicher (Tagesgrenze im Gratis-Tarif) */
setInterval(()=>flush(false),300000);/* Liegengebliebenes vom letzten Mal bald nach dem Start nachreichen */setTimeout(()=>{try{if(localStorage.getItem(QK))flush(false)}catch(e){}},9000);window.addEventListener('pagehide',()=>flush(true));document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush(true)});
add('App geöffnet',(window.BW_VER?'v'+window.BW_VER.v:'')+' · '+location.pathname);

/* Nutzungsstatistik (nur angemeldet, nur Zählwerte und Dauern – keine Orte, kein Wetter, keine Fahrdaten):
   welche Funktion wie oft angetippt wurde (a) und wie viele Sekunden aktiv in welchem Reiter (s). «Aktiv» = Seite sichtbar und in den letzten 60 s bedient.
   Gebündelt: ein Versand alle 5 min (nur wenn sich etwas getan hat) und beim Verlassen per sendBeacon – nie je Klick. */
const SA={},SS={},SID=Math.random().toString(36).slice(2,6);let sTot=0,lastI=Date.now(),sDirty=false,sSent=0;
const fnOf=t=>{const q=s=>t.closest(s);
  if(q('#tabs')&&t.dataset&&t.dataset.tab)return'tab:'+t.dataset.tab;
  if(q('[data-tripsave]'))return'beobachten';
  if(q('[data-crewsend],[data-ck="link"],[data-ck="mklink"]'))return'crew';
  if(q('[data-gpxr],[data-mfvx],[data-mfgpx],[data-ckgpx],[data-brief],[data-ck="gpx"],[data-ck="gapx"],[data-ck="prex"]'))return'export';
  if(q('[data-ck]'))return'cockpit';
  if(q('[data-cam],[data-camopen],[data-camplay],[data-wxp="webcams"]'))return'webcams';
  if(q('[data-wgcopy],[data-wgk],[data-wsi]'))return'widget';
  if(q('[data-share]'))return'teilen';return''};
document.addEventListener('click',e=>{lastI=Date.now();try{const t=e.target;if(!t||!t.closest)return;const f=fnOf(t);if(f){SA[f]=(SA[f]||0)+1;sDirty=true}}catch(_){}},true);
['keydown','touchstart','scroll','pointerdown'].forEach(ev=>document.addEventListener(ev,()=>{lastI=Date.now()},{passive:true,capture:true}));
setInterval(()=>{if(document.visibilityState==='visible'&&Date.now()-lastI<60000&&me()){const k=tabNow()||'app';SS[k]=(SS[k]||0)+10;sTot+=10;sDirty=true}},10000);
function statFlush(bye){if(!sDirty||!me())return;const dv=innerWidth<600?'h':innerWidth<1000?'t':'d',body=JSON.stringify({a:SA,s:SS,ss:{id:SID,sec:sTot},dv});
  for(const k in SA)delete SA[k];for(const k in SS)delete SS[k];sDirty=false;sSent++;
  try{if(bye&&navigator.sendBeacon)navigator.sendBeacon('/api/use',new Blob([body],{type:'application/json'}));else F0('/api/use',{method:'POST',headers:{'content-type':'application/json'},body,keepalive:true}).catch(()=>{})}catch(e){}}
setInterval(()=>statFlush(false),300000);window.addEventListener('pagehide',()=>statFlush(true));document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')statFlush(true)});

/* Einstellungen ohne Schlüssel */
function safeSet(){try{const S=window.BW&&window.BW.SET;if(!S)return null;const walk=o=>{if(!o||typeof o!=='object')return o;if(Array.isArray(o))return o.length>60?'['+o.length+' Einträge]':o.map(walk);const r={};for(const k of Object.keys(o)){if(/key|token|secret|pass/i.test(k))continue;r[k]=walk(o[k])}return r};const j=JSON.stringify(walk(Object.assign({},S,{crew:undefined})));/* Crew-Kontakte nie im Fehlerbericht */return j.length>30000?j.slice(0,30000)+'…':j}catch(e){return null}}
function info(){const W=window.BW||{},ST=W.ST||{},m=me()||{};return{ver:window.BW_VER?window.BW_VER.v:'',page:location.pathname+cut(location.hash,60),tab:tabNow(),ua:navigator.userAgent,lang:navigator.language,screen:screen.width+'×'+screen.height+' @'+(window.devicePixelRatio||1),view:innerWidth+'×'+innerHeight,dark:!!(window.matchMedia&&matchMedia('(prefers-color-scheme:dark)').matches),online:navigator.onLine,standalone:!!(navigator.standalone||(window.matchMedia&&matchMedia('(display-mode:standalone)').matches)),
  plan:m.plan||'',team:!!m.team,proxy:!!ST.proxy,act:ST.act||'',stat:cut(($('#stat')||{}).textContent,300),lastErr,set:safeSet(),time:new Date().toString()}}
function open(){let ov=$('#bugbox');if(ov){ov.style.display='flex';return}ov=document.createElement('div');ov.id='bugbox';ov.style.cssText='position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.55);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto';
  ov.innerHTML='<div class="card" style="max-width:560px;width:100%;margin-top:6vh"><h2>Problem melden</h2><p class="note">Beschreib kurz, was du tun wolltest und was stattdessen passiert ist.</p><textarea id="bug-txt" rows="6" style="width:100%;font:inherit;box-sizing:border-box" placeholder="Zum Beispiel: Alpenüberquerung ab Hasle gerechnet, beim Antippen von «Fahrtbriefing als PDF» passiert nichts."></textarea>'+
    '<p class="note">Mitgeschickt werden automatisch: deine letzten Schritte in der App, aufgetretene Fehler, Version, Gerät und Browser, Bildschirmgrösse und deine Einstellungen. Nicht mitgeschickt: Passwörter und Schlüssel.</p><div class="row"><button type="button" class="pri" id="bug-send">Senden</button><button type="button" id="bug-x">Abbrechen</button><span class="note" id="bug-msg"></span></div></div>';
  document.body.appendChild(ov);$('#bug-x').onclick=()=>{ov.style.display='none'};
  $('#bug-send').onclick=async()=>{const txt=$('#bug-txt').value.trim(),msg=$('#bug-msg');if(txt.length<5){msg.textContent='Bitte kurz beschreiben, was passiert ist.';return}$('#bug-send').disabled=true;msg.textContent='Sende …';add('Problem gemeldet','');
    try{const r=await F0('/api/bug',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text:txt,info:info(),ev:BUF.slice(-200)})}),j=await r.json();
      if(j.ok){msg.textContent='Danke – der Bericht ist angekommen (Nr. '+j.id+').';$('#bug-txt').value='';setTimeout(()=>{ov.style.display='none';msg.textContent=''},2500)}else msg.textContent=j.reason||'Senden nicht möglich'}catch(e){msg.textContent='Server nicht erreichbar'}$('#bug-send').disabled=false}}
document.addEventListener('click',e=>{if(e.target&&e.target.closest&&e.target.closest('[data-bug]'))open()});
window.BWU={add,flush,open,info,BUF,statFlush,SA,SS};
})();
