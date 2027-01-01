/* nach dem Abmelden auf die Einstiegsseite in der Sprache der App, nicht aufs Login (David 24.12.2026) */
window.outTo=()=>{const l=String(document.documentElement.lang||'de').slice(0,2);return'/'+(['de','en','fr'].includes(l)?l:'de')+'/'};
/* Balloon Manager – Konto in der App: Name, Tarif und Abmelden in der Kopfzeile; Reiter, die der Tarif nicht enthält, sind gesperrt.
   Läuft nur, wenn der Server die eigene Anmeldung eingeschaltet hat (/api/me → auth:true). Sonst passiert hier nichts. */
(function(){
'use strict';
if(typeof fetch!=='function'||typeof document==='undefined'||!document.querySelector||location.protocol==='file:')return;
const $=s=>document.querySelector(s);
/* Paketnamen und Reiter kommen vom Server (lib/plans.js – eine Stelle); Rückfall nur, falls eine ältere Antwort sie nicht enthält */
const NAMES0={std:'Startwiese',pro:'Aufwind',full:'Höhenflug'},TABS0={std:['region','lift','setup','nach'],pro:['region','lift','setup','nach','wetter','weit'],full:null};
const NAMES=new Proxy({},{get:(o,k)=>(ME&&ME.plans&&ME.plans[k]&&ME.plans[k].name)||NAMES0[k]}),TABS=new Proxy({},{get:(o,k)=>ME&&ME.plans&&ME.plans[k]?ME.plans[k].tabs:TABS0[k]});
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let ME=null,view=null;
const plan=()=>ME.admin&&view?view:ME.plan,allowed=t=>{if(t==='live')return!!ME.track;if(t==='fahrten')return true;const a=TABS[plan()];return !a||a.includes(t)};
function need(t){return TABS.pro.includes(t)?'pro':'full'}
function gate(){const nav=$('#tabs');if(!nav)return;let on=null;
  nav.querySelectorAll('button[data-tab]').forEach(b=>{const ok=allowed(b.dataset.tab);b.classList.toggle('locked',!ok);b.setAttribute('aria-disabled',ok?'false':'true');if(b.classList.contains('on'))on=b});
  if(on&&!allowed(on.dataset.tab)){const r=nav.querySelector('button[data-tab="region"]');if(r)r.click()}}
function upsell(t,label){const u=$('#upsell');if(!u)return;const n=need(t);
  u.innerHTML='<b>'+esc(label)+'</b> ist in deinem Tarif «'+NAMES[plan()]+'» nicht enthalten. Enthalten ab «'+NAMES[n]+'» ('+esc((ME.cur||'CHF')+' '+ME.prices[n].y)+' pro Jahr). <a href="abo.html">Tarif wählen</a> <button type="button" data-upx="1">Schliessen</button>';u.hidden=false}
/* E-Mail noch nicht bestätigt: die App bleibt gesperrt, bis der Link aus der Mail geöffnet ist */
function verBox(){if($('#verbox'))return;const ov=document.createElement('div');ov.id='verbox';ov.style.cssText='position:fixed;inset:0;z-index:9998;background:rgba(8,20,36,.94);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto';
  ov.innerHTML='<div class="card" style="max-width:520px;width:100%;margin-top:10vh"><h2>Bitte E-Mail-Adresse bestätigen</h2><p>Wir haben einen Link an <b>'+String(ME.email).replace(/[&<>]/g,'')+'</b> geschickt. Öffne ihn, dann ist dein Konto freigeschaltet. Schau auch im Spam-Ordner nach.</p><div class="row"><button type="button" class="pri" id="ver-ok">Ich habe bestätigt – weiter</button><button type="button" id="ver-again">E-Mail nochmals schicken</button><button type="button" id="ver-out">Abmelden</button></div><p class="note" id="ver-msg"></p></div>';
  document.body.appendChild(ov);
  /* Bestätigung im Hintergrund prüfen (auch wenn der Link auf einem anderen Gerät geöffnet wurde) – danach ohne Neuladen weiter */
  const chk=async()=>{try{const m=await(await fetch('/api/me',{cache:'no-store'})).json();if(m&&m.login&&!m.verify){ME=m;ov.remove();clearInterval(t);document.removeEventListener('visibilitychange',vc);hdr();gate();window.dispatchEvent(new Event('bm-verified'));return true}}catch(e){}return false};
  const t=setInterval(chk,6000),vc=()=>{if(document.visibilityState==='visible')chk()};document.addEventListener('visibilitychange',vc);
  $('#ver-ok').onclick=async()=>{const m=$('#ver-msg');m.textContent='Prüfe …';if(!(await chk()))m.textContent='Noch nicht bestätigt – bitte den Link in der E-Mail öffnen (auch im Spam-Ordner nachsehen).'};
    $('#ver-out').onclick=async()=>{try{if(window.BWSYNC&&window.BWSYNC.logout)await window.BWSYNC.logout()}catch(e){}try{await fetch('/api/auth/logout',{method:'POST'})}catch(e){}location.href=outTo()};
  $('#ver-again').onclick=async()=>{const m=$('#ver-msg');m.textContent='Sende …';try{const j=await(await fetch('/api/auth/verify',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({resend:true})})).json();m.textContent=j.done?'Schon bestätigt – «weiter» antippen.':j.ok?'E-Mail ist unterwegs.':(j.reason||'Senden gerade nicht möglich – bitte in einer Minute nochmals.')}catch(e){m.textContent='Server nicht erreichbar'}}}
/* Verlängerung fällig: dezenter Hinweis mit Knopf, kein Sperren */
function renewBar(){const R=ME&&ME.renew;let b=$('#renewbar');if(!R){if(b)b.remove();return}try{if(sessionStorage.getItem('bmRenewX')===String(R.until)&&!R.grace)return}catch(e){}
  if(!b){b=document.createElement('div');b.id='renewbar';b.setAttribute('role','status');b.style.cssText='margin:8px auto;max-width:1100px;padding:8px 12px;border-radius:10px;background:rgba(0,139,210,.10);border:1px solid rgba(0,139,210,.35);display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:14px';const m=document.querySelector('main')||document.body;m.insertBefore(b,m.firstChild)}
  const d=new Date(R.until).toLocaleDateString('de-CH'),n=NAMES[ME.plan];
  b.innerHTML='<span style="flex:1;min-width:200px">'+(R.grace?'Dein Paket «'+esc(n)+'» ist am '+d+' abgelaufen – noch '+Math.max(1,3+R.left)+(3+R.left===1?' Tag':' Tage')+' alles wie bisher, danach «'+esc(NAMES.std)+'». Deine Daten bleiben.':'Dein Paket «'+esc(n)+'» läuft am '+d+' ab (noch '+R.left+(R.left===1?' Tag':' Tage')+'). Es verlängert sich nicht von selbst.')+'</span><a class="btn pri" href="abo.html" style="padding:6px 14px;border-radius:8px;background:var(--b1w,var(--b1,#0072ad));color:#fff;text-decoration:none;font-weight:700">Verlängern</a>'+(R.grace?'':'<button type="button" id="renewx" class="sec" style="margin:0">Später</button>');
  const x=$('#renewx');if(x)x.onclick=()=>{try{sessionStorage.setItem('bmRenewX',String(R.until))}catch(e){}b.remove()}}
/* Ende der Testphase: in den letzten Tagen ein kleiner Hinweis, danach (Startwiese, nie bezahlt) höchstens einmal am Tag eine ruhige Frage – wegklickbar, kein Zwang, Daten bleiben */
const today=()=>new Date().toISOString().slice(0,10),lsG=k=>{try{return localStorage.getItem(k)}catch(e){return null}},lsS=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const TRIAL_HINT=5;
function trialHint(){let b=$('#trialbar');const left=Math.ceil((ME.until-Date.now())/864e5);
  if(!(ME.trial&&!ME.admin&&!ME.team&&left>0&&left<=TRIAL_HINT)||lsG('bmTrialX')===today()){if(b)b.remove();return}
  if(!b){b=document.createElement('div');b.id='trialbar';b.setAttribute('role','status');b.style.cssText='margin:8px auto;max-width:1100px;padding:7px 12px;border-radius:10px;background:rgba(24,134,75,.09);border:1px solid rgba(24,134,75,.3);display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:14px';const m=document.querySelector('main')||document.body;m.insertBefore(b,m.firstChild)}
  b.innerHTML='<span style="flex:1;min-width:180px">Noch '+left+(left===1?' Tag':' Tage')+' alles frei. Danach bleibt «'+esc(NAMES.std)+'» kostenlos'+(ME.intro?' – oder du wählst ein Jahr mit '+ME.intro.pct+' % Willkommensrabatt.':'.')+'</span><a href="abo.html" style="font-weight:700">Pakete ansehen</a><button type="button" id="trialx" class="sec" style="margin:0">Später</button>';
  $('#trialx').onclick=()=>{lsS('bmTrialX',today());b.remove()}}
function lostTabs(){const L=[];document.querySelectorAll('#tabs button[data-tab]').forEach(b=>{const t=b.dataset.tab;if(t!=='fahrten'&&!TABS.std.includes(t))L.push((b.textContent||'').trim())});return L.filter(Boolean)}
function upAsk(force){if(!ME||ME.admin||ME.team||ME.verify||ME.plan!=='std'||ME.paid)return false;if(!force&&lsG('bmUpAsk')===today())return false;if($('#upask'))return true;
  lsS('bmUpAsk',today());const I=ME.intro,P=ME.prices||{pro:{m:9,y:79},full:{m:19,y:169}},lost=lostTabs();
  const ov=document.createElement('div');ov.id='upask';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-labelledby','upask-h');ov.style.cssText='position:fixed;inset:0;z-index:9000;background:rgba(10,20,30,.45);display:flex;align-items:center;justify-content:center;padding:14px';
  const f2=v=>Number.isInteger(+v)?String(v):(+v).toFixed(2),pr=(k)=>I?'<s>'+P[k].y+'</s> <b>'+f2(I[k])+'</b> im ersten Jahr':'<b>'+P[k].y+'</b> im Jahr';
  ov.innerHTML='<div class="card" style="max-width:440px;width:100%;margin:0;max-height:90vh;overflow:auto"><h2 id="upask-h" style="margin-top:0">'+(ME.trialUntil?'Deine Testphase ist vorbei':'Mehr aus dem Balloon Manager holen')+'</h2>'+
    '<p>Du fährst jetzt kostenlos mit «'+esc(NAMES.std)+'»: Region, Tragkraft, Nachrechnen. Deine Daten und Fahrten bleiben.</p>'+
    (lost.length?'<p class="note">Nicht mehr dabei: '+lost.map(esc).join(', ')+'.</p>':'')+
    '<div style="display:grid;gap:8px;margin:10px 0"><div style="border:2px solid #008bd2;border-radius:10px;padding:8px 10px"><b>'+esc(NAMES.pro)+'</b> <span class="note">beliebt</span><br>'+pr('pro')+' oder '+P.pro.m+' im Monat ('+esc(ME.cur||'CHF')+')</div><div style="border:1px solid #ccd5de;border-radius:10px;padding:8px 10px"><b>'+esc(NAMES.full)+'</b><br>'+pr('full')+' oder '+P.full.m+' im Monat ('+esc(ME.cur||'CHF')+')</div></div>'+
    (I?'<p class="note">'+I.pct+' % Willkommensrabatt auf das erste Jahr bei Jahresabschluss. Danach voller Preis.</p>':'')+
    '<div class="row" style="justify-content:flex-end;gap:8px;flex-wrap:wrap"><button type="button" class="sec" id="upask-stay">Bei Startwiese bleiben</button><a href="abo.html" class="btn pri" id="upask-go" style="padding:8px 14px;border-radius:8px;background:var(--b1w,var(--b1,#0072ad));color:#fff;text-decoration:none;font-weight:700">Aufwind / Höhenflug wählen</a></div></div>';
  document.body.appendChild(ov);const close=()=>{ov.remove();document.removeEventListener('keydown',esck)},esck=e=>{if(e.key==='Escape')close()};
  $('#upask-stay').onclick=close;ov.addEventListener('click',e=>{if(e.target===ov)close()});document.addEventListener('keydown',esck);try{$('#upask-stay').focus()}catch(e){}return true}
/* Menü immer ganz im Bild: am Icon ausrichten, auf schmalen Bildschirmen (iPhone) fest am rechten oder linken Rand, scrollbar */
function placeMenu(ic,mn){const r=ic.getBoundingClientRect(),vw=window.innerWidth,vh=window.innerHeight,w=Math.min(300,vw-16);mn.style.position='fixed';mn.style.width=w+'px';mn.style.top=Math.round(r.bottom+8)+'px';
  const left=Math.min(Math.max(8,r.right-w),vw-w-8);mn.style.left=Math.round(r.left+w<=vw-8?Math.max(8,r.left):left)+'px';mn.style.right='auto';mn.style.maxHeight=Math.max(200,vh-r.bottom-16)+'px';mn.style.overflowY='auto'}
function hdr(){const el=$('#acct');if(!el)return;const G=t=>'<div class="acct-g">'+t+'</div>',soon=!ME.admin&&!ME.team&&ME.plan!=='std'&&ME.until-Date.now()<30*864e5,left=Math.max(0,Math.ceil((ME.until-Date.now())/864e5));
  const nm=String(ME.vorname||ME.email||'?'),ini=esc(nm.trim().charAt(0).toUpperCase()||'?');
  /* Benutzer-Icon: ein Klick öffnet das Menü mit allen Konto-Punkten */
  /* Beta-Gruppe als WhatsApp-Zeichen neben dem Konto (Wunsch David 18.12.2026): nur sichtbar, wenn der Server einen Einladungslink liefert (feedback.js waSync) */
  el.innerHTML='<a class="acct-wg" data-wg="1" target="_blank" rel="noopener" hidden title="Beta-Gruppe beitreten – für dein Feedback" aria-label="Beta-Gruppe auf WhatsApp beitreten – für dein Feedback">'+((window.BWFB&&BWFB.WAICON)||'')+'</a>'+'<button type="button" class="acct-ic" id="acct-ic" aria-haspopup="true" aria-expanded="false" title="Konto"><span class="acct-av">'+ini+'</span><svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg></button><div class="acct-menu" id="acct-menu" hidden><div class="acct-hd"><span class="acct-av">'+ini+'</span><div><b data-noi18n>'+esc(nm)+'</b><span class="pl">'+(ME.admin?'Admin':ME.team?'Team':ME.trial?'Testphase: noch '+left+(left===1?' Tag':' Tage'):NAMES[ME.plan])+'</span></div></div>'+
    /* Menü in Gruppen (David 1.1.2027: «sortiere das alles komplett … kann zusammengefasst werden»): Fahrten · Konto · Hilfe · Admin. Je Thema EIN Eintrag –
       Hilfe, Touren und Anleitung stecken im Hilfe-Fenster; Rückmeldung, Problem und WhatsApp im Rückmelde-Fenster. «Nachrechnen» ist kein Reiter mehr, sondern hier. */
    G('Fahrten')+'<a href="/#fahrten" data-mfgo="1">Favoriten</a><button type="button" data-mfnach="1">Nachrechnen</button>'+
    G('Konto')+'<a href="profil.html">Mein Profil</a>'+(ME.admin||ME.team?'':(ME.teamWait?'<button type="button" id="acct-tc" title="Deine Adresse gehört zu einer Team-Domain. Öffne den Link aus der E-Mail – oder lass sie dir nochmals schicken.">Team: E-Mail bestätigen</button>':'')+'<a href="abo.html">'+(ME.trial?'Tarif wählen':soon?'Verlängern':ME.plan==='std'?'Upgrade: '+esc(NAMES.pro)+' / '+esc(NAMES.full):'Tarif')+'</a>')+
    G('Hilfe')+'<button type="button" data-help="1">Hilfe &amp; Tutorial</button><button type="button" data-fb="1">'+(ME.feat?'Rückmeldung &amp; Probleme':'Rückmeldung')+'</button>'+
    (ME.admin?G('Admin')+'<select id="acct-view" title="Ansicht testen"><option value="">Ansicht: alles</option><option value="pro">Ansicht: Pro</option><option value="std">Ansicht: Standard</option></select><a href="dashboard.html">Admin-Dashboard</a><a href="admin.html">Verwaltung</a>':'')+
    '<button type="button" id="acct-out">Abmelden</button></div>';el.hidden=false;try{window.BWFB&&BWFB.waSync()}catch(e){}
  const ic=$('#acct-ic'),mn=$('#acct-menu'),tg=o=>{mn.hidden=!o;ic.setAttribute('aria-expanded',o?'true':'false');if(o)placeMenu(ic,mn)};ic.onclick=e=>{e.stopPropagation();tg(mn.hidden)};
  mn.addEventListener('click',e=>{const t=e.target;if(t&&t.closest&&t.closest('a,button'))setTimeout(()=>tg(false),0)});
  if(!hdr.doc){hdr.doc=1;document.addEventListener('click',e=>{const m=$('#acct-menu');if(m&&!m.hidden&&!(e.target.closest&&e.target.closest('#acct')))m.hidden=true;const i=$('#acct-ic');if(i&&m&&m.hidden)i.setAttribute('aria-expanded','false')});document.addEventListener('keydown',e=>{if(e.key==='Escape'){const m=$('#acct-menu');if(m)m.hidden=true}});const shut=()=>{const m=$('#acct-menu');if(m&&!m.hidden){m.hidden=true;const i=$('#acct-ic');if(i)i.setAttribute('aria-expanded','false')}};window.addEventListener('resize',shut);window.addEventListener('scroll',shut,{passive:true})}
  const v=$('#acct-view');if(v){v.value=view||'';v.onchange=()=>{view=v.value||null;try{sessionStorage.setItem('bmView',view||'')}catch(e){}const u=$('#upsell');if(u)u.hidden=true;gate()}}
  const tc=$('#acct-tc');if(tc)tc.onclick=async()=>{tc.disabled=true;try{const j=await(await fetch('/api/auth/confirm',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({resend:true})})).json();tc.textContent=j.ok?'E-Mail ist unterwegs':(j.reason||'Fehler')}catch(e){tc.textContent='Server nicht erreichbar'}};
  $('#acct-out').onclick=async()=>{try{if(window.BWSYNC&&window.BWSYNC.logout)await window.BWSYNC.logout()}catch(e){}try{await fetch('/api/auth/logout',{method:'POST'})}catch(e){}location.href=outTo()}}
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;
  if(t.closest('[data-upx]')){$('#upsell').hidden=true;return}
  if(!ME)return;const b=t.closest('#tabs button[data-tab]');
  if(b&&!allowed(b.dataset.tab)){e.preventDefault();e.stopImmediatePropagation();upsell(b.dataset.tab,(b.textContent||'').trim())}
  else if(b){const u=$('#upsell');if(u)u.hidden=true}},true);
fetch('/api/me?l='+encodeURIComponent(String(document.documentElement.lang||'').slice(0,2)),{cache:'no-store'}).then(r=>r.ok?r.json():null).then(me=>{if(!me||me.auth!==true)return;
  if(!me.login){location.href='/login.html';return}
  ME=me;try{document.dispatchEvent(new CustomEvent('bm:me'))}catch(e){}if(ME.verify)verBox();renewBar();trialHint();setTimeout(()=>{if(!document.querySelector('.tour-ov,#tour,[data-tour-open]'))upAsk()},2500);try{view=sessionStorage.getItem('bmView')||null}catch(e){}hdr();gate();
  /* die App stellt nach dem Start evtl. den zuletzt offenen Reiter wieder her – danach nochmals prüfen */
  setTimeout(gate,800);setTimeout(gate,3000);
  /* auch wenn die App selbst den Reiter wechselt (Verweise zwischen den Reitern) */
  const nav=$('#tabs');if(nav&&typeof MutationObserver==='function'){let busy=false;new MutationObserver(()=>{if(busy)return;busy=true;try{gate()}finally{setTimeout(()=>{busy=false},0)}}).observe(nav,{subtree:true,attributes:true,attributeFilter:['class']})}}).catch(()=>{});
window.BWK={me:()=>ME,allowed:t=>!ME||allowed(t),upAsk,trialHint};
})();
