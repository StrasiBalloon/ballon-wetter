/* Balloon Manager – Crew: Liste im Profil (Name, Telefonnummer, freiwillig E-Mail) und Nachricht mit dem Link für die Crew.
   Die Crew ist persönlich: sie liegt nur im Konto (Einstellung «crew», abgeglichen über sync.js) und auf dem Gerät – nie in einer gespeicherten Fahrt,
   nie im Protokoll, nie in GitHub-Aktionen. Verschickt wird nichts automatisch: die Links öffnen WhatsApp, SMS oder Mail mit vorbereitetem Text,
   der Pilot tippt dort selbst auf Senden.
   Reine Funktionen (Test: test/t_cockpitablauf.mjs): norm, wa, sms, mail, msg. Oberfläche: editor(el) im Profil, pick(el, …) im Cockpit. */
(function(root){
'use strict';
const MAX=20;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* Telefonnummer für wa.me: nur Ziffern im internationalen Format ohne + und ohne 00. «+41 79 …» und «0041 79 …» → «4179…».
   Eine Nummer mit einer einzelnen 0 vorne (Landesformat, z. B. «079 …») gilt als Schweizer Nummer (+41) – so tippen sie die meisten hier ein. */
function norm(tel){let s=String(tel||'').trim();if(!s)return'';const plus=s[0]==='+';s=s.replace(/\D/g,'');if(!s)return'';
  if(plus)return s;if(s.startsWith('00'))return s.slice(2);if(s[0]==='0')return'41'+s.slice(1);return s}
const enc=t=>encodeURIComponent(String(t||''));
/* WhatsApp: mit Nummer direkt an die Person, ohne Nummer (Gruppe) wählt der Pilot in WhatsApp selbst den Empfänger oder die Gruppe */
function wa(tel,text){const n=norm(tel);return'https://wa.me/'+(n?n:'')+'?text='+enc(text)}
/* SMS: «sms:+41…?&body=» – die Form, die iPhone und Android beide verstehen */
function sms(tel,text){const n=norm(tel);return'sms:'+(n?'+'+n:'')+'?&body='+enc(text)}
function mail(addr,subj,text){return'mailto:'+enc(String(addr||'').trim()).replace(/%40/g,'@')+'?subject='+enc(subj)+'&body='+enc(text)}
/* Nachricht an die Crew. o = {name, title, site, hm (Startzeit HH:MM), link, live (true = Live-Link)} */
function msg(o){o=o||{};const hi=o.name?'Hallo '+String(o.name).trim().split(/\s+/)[0]+'! ':'Hallo! ';
  const what=(o.title?'«'+o.title+'»':'Ballonfahrt')+(o.hm?' – Start '+o.hm:'')+(o.site?' ab '+o.site:'')+'.';
  const link=o.link?(o.live?' Live verfolgen: ':' Geplante Fahrt: ')+o.link:'';
  return hi+'Wir starten jetzt: '+what+link}
const okMail=s=>!s||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
function clean(L){return(Array.isArray(L)?L:[]).filter(x=>x&&typeof x==='object'&&String(x.n||'').trim()).slice(0,MAX).map(x=>({n:String(x.n).trim().slice(0,60),tel:String(x.tel||'').trim().slice(0,30),mail:okMail(String(x.mail||'').trim())?String(x.mail||'').trim().slice(0,120):''}))}

/* ---------- Ablage: in der App über BW.SET (wird mit dem Konto abgeglichen), auf der Profilseite direkt in bw2set (sync.js gleicht ab) ---------- */
const ls={get(){try{return JSON.parse(localStorage.getItem('bw2set')||'{}')||{}}catch(e){return{}}},set(o){try{localStorage.setItem('bw2set',JSON.stringify(o))}catch(e){}}};
function list(){const W=root.BW;if(W&&W.SET)return clean(W.SET.crew);return clean(ls.get().crew)}
function store(L){L=clean(L);const W=root.BW;if(W&&W.SET){W.SET.crew=L;try{W.saveSet()}catch(e){}return L}const o=ls.get();o.crew=L;ls.set(o);return L}

/* ---------- Profil: Crew anlegen, ändern, löschen ---------- */
function editor(el){if(!el)return;const L=list();
  el.innerHTML='<div class="crew-ed">'+(L.length?L.map((c,i)=>'<div class="crew-row" data-crewi="'+i+'"><b>'+esc(c.n)+'</b><span>'+esc(c.tel||'–')+'</span><span>'+esc(c.mail||'')+'</span><button type="button" class="sec" data-crewdel="'+i+'">Löschen</button></div>').join(''):'<p class="note">Noch keine Crew.</p>')+
    '<div class="crew-add"><label>Name<input type="text" data-crewf="n" maxlength="60" autocomplete="off"></label><label>Telefon<input type="tel" data-crewf="tel" maxlength="30" placeholder="+41 79 000 00 00" autocomplete="off"></label><label>E-Mail (freiwillig)<input type="email" data-crewf="mail" maxlength="120" autocomplete="off"></label><button type="button" data-crewadd="1">Hinzufügen</button></div><p class="note" data-crewmsg></p></div>';
  el.onclick=e=>{const t=e.target;if(!t||!t.closest)return;const d=t.closest('[data-crewdel]'),a=t.closest('[data-crewadd]'),m=el.querySelector('[data-crewmsg]');
    if(d){const L2=list();L2.splice(+d.dataset.crewdel,1);store(L2);editor(el);return}
    if(a){const g=k=>(el.querySelector('[data-crewf="'+k+'"]')||{}).value||'',n=g('n').trim(),tel=g('tel').trim(),ml=g('mail').trim();
      if(!n){m.textContent='Bitte einen Namen eingeben.';return}if(!tel&&!ml){m.textContent='Bitte eine Telefonnummer oder E-Mail eingeben.';return}if(!okMail(ml)){m.textContent='Die E-Mail-Adresse sieht nicht richtig aus.';return}
      const L2=list();if(L2.length>=MAX){m.textContent='Höchstens '+MAX+' Personen.';return}L2.push({n,tel,mail:ml});store(L2);editor(el);const m2=el.querySelector('[data-crewmsg]');if(m2)m2.textContent='Gespeichert – gilt auf allen Geräten.'}}}

/* ---------- Cockpit: Empfänger wählen und senden ----------
   o = {text (Nachricht ohne Anrede-Namen), subj, mk(name) → Nachricht für diese Person}. Jeder Knopf ist ein Link; onSend meldet, dass gesendet wurde (Haken in der Startliste). */
function pick(el,o,onSend){if(!el)return;const L=list(),sel=el._crewSel||(el._crewSel=new Set(L.map((c,i)=>i)));
  const row=(c,i)=>{const t=o.mk(c.n),on=sel.has(i);return'<div class="crew-p'+(on?'':' off')+'"><label><input type="checkbox" data-crewsel="'+i+'"'+(on?' checked':'')+'> <b>'+esc(c.n)+'</b></label>'+(on?'<span class="crew-btns">'+(c.tel?'<a class="btn" target="_blank" rel="noopener" data-crewsend="wa" href="'+esc(wa(c.tel,t))+'">WhatsApp</a><a class="btn" data-crewsend="sms" href="'+esc(sms(c.tel,t))+'">SMS</a>':'')+(c.mail?'<a class="btn" data-crewsend="mail" href="'+esc(mail(c.mail,o.subj,t))+'">Mail</a>':'')+'</span>':'')+'</div>'};
  el.innerHTML=(L.length?L.map(row).join(''):'<p class="note">Noch keine Crew gespeichert. <a href="profil.html#crew" target="_blank" rel="noopener">Crew im Profil anlegen</a> – oder gleich an eine WhatsApp-Gruppe senden.</p>')+
    '<div class="crew-p"><span><b>WhatsApp-Gruppe</b> <span class="note">(Gruppe in WhatsApp wählen)</span></span><span class="crew-btns"><a class="btn" target="_blank" rel="noopener" data-crewsend="wa" href="'+esc(wa('',o.mk('')))+'">Per WhatsApp senden</a></span></div>'+
    '<details class="crew-txt"><summary class="note">Nachricht ansehen</summary><p class="note">'+esc(o.mk(''))+'</p></details>';
  el.onchange=e=>{const c=e.target.closest&&e.target.closest('[data-crewsel]');if(!c)return;const i=+c.dataset.crewsel;if(c.checked)sel.add(i);else sel.delete(i);pick(el,o,onSend)};
  el.onclick=e=>{const a=e.target.closest&&e.target.closest('[data-crewsend]');if(a&&onSend)onSend(a.dataset.crewsend)}}

root.BWCREW={norm,wa,sms,mail,msg,clean,list,store,editor,pick,MAX};
if(typeof document!=='undefined'&&document.addEventListener){const go=()=>{const el=document.getElementById('crew-ed');if(el)editor(el)};if(document.readyState!=='loading')setTimeout(go,0);else document.addEventListener('DOMContentLoaded',go)}
})(typeof window!=='undefined'?window:globalThis);
