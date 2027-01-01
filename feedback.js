/* Rückmeldung an David (Wunsch 14.12.2026): einfacher Weg für angemeldete Piloten. Konto-Menü «Rückmeldung» und dezenter Link in der Fusszeile.
   Mitgeschickt werden nur: Reiter, Schritt, App-Version, Gerätetyp (grob), Sprache. Wetterdaten und Orte nie – die aktuelle Fahrt
   (Startplatz, Zeit, Ampel) nur mit dem Häkchen «aktuelle Fahrt mitsenden». Server: functions/api/feedback.js. */
(function(){
'use strict';
const $=s=>document.querySelector(s),MAX=2000;
const me=()=>window.BWK&&window.BWK.me&&window.BWK.me();
function ctx(){const tab=(location.hash||'#region').slice(1).replace(/[^a-z]/g,'').slice(0,20),F=window.BWFL,f=F&&F.FL[tab];let step='';
  if(f){step=f.stage==='res'?'Ergebnis':'Eingaben';const w=document.querySelector('#t-'+tab+' [data-wz] .wzst.on');if(f.stage==='in'&&w)step+=' '+w.textContent.replace(/\s+/g,' ').trim().slice(0,20)}
  if(tab==='wetter'&&F&&F.reg)step=String(F.reg()||'');
  const w=Math.min(screen.width||innerWidth,innerWidth),coarse=matchMedia&&matchMedia('(pointer:coarse)').matches,dev=!coarse?'Computer':w<700?'Handy':'Tablet';
  const v=($('#ver')&&$('#ver').textContent.trim())||((document.querySelector('meta[name=airv]')||{}).content)||'';
  const L=(window.BWI18N&&window.BWI18N.lang)||document.documentElement.lang||'de';
  return{tab,step,ver:v.slice(0,30),dev,lang:['de','en','fr'].includes(L)?L:'de'}}
function trip(){const c=window.BWFL&&window.BWFL.cur&&window.BWFL.cur();return c?{label:c.label||'',kind:c.tab||'',lv:c.lv}:null}
/* WhatsApp-Chat mit David (Wunsch 18.12.2026): Link kommt vom Server (/api/me → wa), die Nummer steht nicht im öffentlichen Code */
const WAICON='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z"/></svg>';
function waUrl(){const m=me(),u=m&&m.wa;if(!u||!/^https:\/\/wa\.me\/\d{8,15}$/.test(u))return '';const v=($('#ver')&&$('#ver').textContent.trim())||'';return u+'?text='+encodeURIComponent('Balloon Manager – Rückmeldung'+(v?' ('+v.slice(0,30)+')':'')+':\n')}
function waGrp(){const m=me(),g=m&&m.waGroup;return g&&/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,40}$/.test(g)?g:''}
function waSync(){const u=waUrl(),g=waGrp();const p=$('#fb-wa');if(p){p.hidden=!u;if(u)$('#fb-wal').href=u}const q=$('#fb-wg');if(q){q.hidden=!g;if(g)$('#fb-wgl').href=g}
  document.querySelectorAll('[data-wa]').forEach(a=>{a.hidden=!u;if(u)a.href=u});document.querySelectorAll('[data-wg]').forEach(a=>{a.hidden=!g;if(g)a.href=g})}
/* EIN Fenster für alles, was an David geht (David 1.1.2027: zusammenfassen): «Rückmeldung» (Lob, Wunsch, Frage → /api/feedback) und
   «Etwas funktioniert nicht» (Fehlerbericht mit den letzten Schritten → /api/bug, ulog.js) – dazu die WhatsApp-Wege. Vorher drei Menüpunkte und zwei Fenster. */
const MODE={fb:{h:'Rückmeldung an David',n:'Was gefällt dir, was fehlt, was ist unklar? Ein paar Sätze genügen.',ph:'Deine Rückmeldung …',a:'Automatisch dabei: Reiter, Schritt, App-Version, Gerätetyp und Sprache. Keine Wetterdaten, keine Orte.'},
  bug:{h:'Problem melden',n:'Beschreib kurz, was du tun wolltest und was stattdessen passiert ist.',ph:'Zum Beispiel: Alpenüberquerung ab Hasle gerechnet, beim Antippen von «Fahrtbriefing als PDF» passiert nichts.',a:'Mitgeschickt werden automatisch: deine letzten Schritte in der App, aufgetretene Fehler, Version, Gerät und Browser, Bildschirmgrösse und deine Einstellungen. Nicht mitgeschickt: Passwörter und Schlüssel.'}};
let mode='fb';
const canBug=()=>{const m=me();return !!(m&&m.feat&&window.BWU&&window.BWU.send)};
function setMode(m){mode=m==='bug'&&canBug()?'bug':'fb';const M=MODE[mode],T=trip(),sg=$('#fb-seg');if(!$('#fbbox'))return;
  $('#fb-h').textContent=M.h;$('#fb-n').textContent=M.n;$('#fb-txt').placeholder=M.ph;$('#fb-txt').setAttribute('aria-label',M.h);$('#fb-a').textContent=M.a;
  sg.hidden=!canBug();sg.querySelectorAll('[data-fbm]').forEach(b=>{const on=b.dataset.fbm===mode;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false')});
  $('#fb-tripl').hidden=mode==='bug'||!T;$('#fb-msg').textContent=''}
function open(m){let ov=$('#fbbox');const T=trip();
  if(!ov){ov=document.createElement('div');ov.id='fbbox';ov.className='fbov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-labelledby','fb-h');
    ov.innerHTML='<div class="card fbcard"><h2 id="fb-h">Rückmeldung an David</h2>'+
      '<div class="fbseg" id="fb-seg" hidden><button type="button" data-fbm="fb" class="on" aria-pressed="true">Rückmeldung</button><button type="button" data-fbm="bug" aria-pressed="false">Etwas funktioniert nicht</button></div>'+
      '<p class="note" id="fb-n">Was gefällt dir, was fehlt, was ist unklar? Ein paar Sätze genügen.</p>'+
      '<textarea id="fb-txt" maxlength="'+MAX+'" rows="6" aria-label="Rückmeldung" placeholder="Deine Rückmeldung …"></textarea><div class="note fbcnt" id="fb-cnt">0 / '+MAX+'</div>'+
      '<label class="fbtrip" id="fb-tripl"><input type="checkbox" id="fb-trip"> <span>aktuelle Fahrt mitsenden <span class="note" id="fb-tripn"></span></span></label>'+
      '<p class="note" id="fb-a">Automatisch dabei: Reiter, Schritt, App-Version, Gerätetyp und Sprache. Keine Wetterdaten, keine Orte.</p>'+
      '<div class="row" style="justify-content:flex-end;gap:8px"><button type="button" id="fb-x">Abbrechen</button><button type="button" class="pri" id="fb-send">Senden</button></div><div class="note" id="fb-msg" role="status"></div>'+
      '<div class="fbalt"><p class="fbwa" id="fb-wa" hidden><a class="wabtn" id="fb-wal" target="_blank" rel="noopener">'+WAICON+'<span>Per WhatsApp schreiben</span></a> <span class="note">direkt im Chat mit David</span></p>'+
      '<p class="fbwa" id="fb-wg" hidden><a class="wabtn" id="fb-wgl" target="_blank" rel="noopener">'+WAICON+'<span>Beta-Gruppe auf WhatsApp</span></a> <span class="note">mit allen Beta-Testern</span></p></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click',e=>{if(e.target===ov||e.target.id==='fb-x'){close();return}const b=e.target.closest&&e.target.closest('[data-fbm]');if(b)setMode(b.dataset.fbm)});
    ov.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
    $('#fb-txt').addEventListener('input',()=>{$('#fb-cnt').textContent=$('#fb-txt').value.length+' / '+MAX});
    $('#fb-send').onclick=send}
  $('#fb-trip').checked=false;$('#fb-tripn').textContent=T?'('+T.label+')':'';setMode(m);
  if(!me()){$('#fb-msg').textContent='Bitte zuerst anmelden.';$('#fb-send').disabled=true}else $('#fb-send').disabled=false;
  waSync();
  ov.hidden=false;setTimeout(()=>{try{$('#fb-txt').focus()}catch(e){}},30)}
function close(){const ov=$('#fbbox');if(ov)ov.hidden=true}
async function send(){const txt=$('#fb-txt').value.trim(),msg=$('#fb-msg'),b=$('#fb-send');
  if(txt.length<(mode==='bug'?5:3)){msg.textContent=mode==='bug'?'Bitte kurz beschreiben, was passiert ist.':'Bitte ein paar Worte schreiben.';return}if(txt.length>MAX){msg.textContent='Höchstens '+MAX+' Zeichen.';return}
  const wt=mode==='fb'&&$('#fb-trip').checked,T=wt?trip():null;b.disabled=true;msg.textContent='Sende …';
  try{let j;
    if(mode==='bug')j=await window.BWU.send(txt);
    else{const r=await fetch('/api/feedback',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.assign({text:txt,ctx:ctx()},T?{withTrip:true,trip:T}:{}))});j=await r.json().catch(()=>({}))}
    if(j&&j.ok){if(mode==='bug')msg.innerHTML='Danke – der Bericht ist angekommen. <span data-noi18n>Nr. '+String(j.id==null?'':j.id).replace(/[&<>"]/g,'')+'</span>';else msg.textContent='Danke – deine Rückmeldung ist bei David angekommen.';$('#fb-txt').value='';$('#fb-cnt').textContent='0 / '+MAX;setTimeout(close,2200)}
    else msg.textContent=(j&&j.reason)||'Senden fehlgeschlagen.'}
  catch(e){msg.textContent='Server nicht erreichbar – bitte später nochmals.'}
  b.disabled=false}
document.addEventListener('click',e=>{const t=e.target&&e.target.closest&&e.target.closest('[data-fb]');if(t){e.preventDefault();open(t.dataset.fb==='bug'?'bug':'fb')}});
document.addEventListener('bm:me',()=>{document.querySelectorAll('[data-fb-foot]').forEach(x=>{x.hidden=!me()});waSync()});
window.BWFB={open,close,ctx,send,waUrl,waGrp,waSync,WAICON};
})();

/* ---------- Hilfe (David 24.12.2026): Knopf «Hilfe» in der Kopfzeile öffnet Suche, häufige Fragen, alle Touren und den Draht zum Betreiber ---------- */
(function(){
'use strict';
const $=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const FAQ=[["Wie plane ich vom Landeort aus?", "Im Reiter «Ziel»: Landeort, Ankunftszeit und Fahrtdauer angeben. Die App zeigt das Startgebiet, den Startpunkt je Fahrhöhe und welche deiner Startplätze passen."], ["Wo finde ich «Nachrechnen»?", "Über dein Icon oben rechts, in der Gruppe «Fahrten» – oder bei einer gefahrenen Fahrt unter «Favoriten»."], ["Wie lege ich einen Startplatz an?", "Im Schritt «Startplatz» einen Ort suchen, Koordinaten eingeben oder auf der Karte wählen. Mit dem Stern ☆ speicherst du ihn als Favorit. Alle Startplätze verwaltest du unter «Mein Profil»."], ["Wie lege ich meinen Ballon an?", "Unter «Mein Profil» → Ballone: eine Vorlage des Herstellers wählen oder Volumen, Gewichte, Brenner und Flaschen selbst eintragen. Die Kennung hilft beim Wiederfinden."], ["Was bedeuten die Ampeln?", "Grün: innerhalb deiner Grenzwerte. Gelb: mit Vorbehalt. Rot: nicht fahren. Grau mit Fragezeichen: Daten fehlen. Deine Grenzwerte stellst du unter «Einstellungen» ein."], ["Was heisst «Fahrt beobachten»?", "Die App rechnet die gespeicherte Fahrt alle 12 Stunden neu und schickt dir eine Mail, wenn sich etwas Wesentliches ändert. Du findest sie unter «Favoriten»."], ["Wie starte ich das Cockpit?", "Am Fahrtag unter «Favoriten» auf «Cockpit starten». Die Aufzeichnung beginnt von selbst beim Abheben. «Cockpit ohne Plan» geht immer."], ["Wie ändere ich Sprache und Einheiten?", "Unter «Mein Profil»: Sprache, Einheiten (m oder ft, km/h oder kt, °C oder °F), Zeitanzeige und Währung."], ["Wie funktioniert das Abo und wie kündige ich?", "Im Konto-Menü die Pakete öffnen, Paket wählen und im Abo oder einmalig mit PayPal bezahlen. Kündigen geht jederzeit auf derselben Seite mit «Abo kündigen»; der Zugang bleibt bis zum Ende der bezahlten Zeit."], ["Wie bekomme ich das Widget aufs Handy?", "Unter «Mein Profil» → Widget: Arten und Startplätze wählen, speichern und der Anleitung für iPhone (Scriptable) oder Android (KWGT) folgen."], ["Warum ist ein Reiter gesperrt?", "Ein Schloss heisst: nicht in deinem Paket enthalten. Auf der Seite der Pakete siehst du, welches Paket was enthält."], ["Etwas klappt nicht – was tun?", "Bitte melde es uns: «Problem melden» schickt uns die nötigen Angaben gleich mit. Oder schreib uns über «Rückmeldung» oder WhatsApp. Wir entwickeln die App laufend weiter und sind froh um jeden Hinweis."], ["Kann ich mich auf die Berechnung verlassen?", "Balloon Manager ist eine Planungshilfe aus Modelldaten. Sie ersetzt weder Flugwetter, AIP und NOTAM noch deine eigene Beurteilung. Die Entscheidung über jede Fahrt liegt bei dir als Pilot."], ["Was bedeutet das «S» neben der Ampel (Strasi-Ampel)?", "Das ist die eigene Prognose des Strasi-Modells, bis 3 Tage voraus. Strasi vergleicht alle 3 Stunden jedes Wettermodell (ICON, ECMWF, GFS, AROME/ARPEGE) mit den Messungen der Wetterstationen in Europa – für Wind, Böen, Niederschlag, Sicht und Nebel. Jedes Modell wird um seinen gemessenen Fehler korrigiert und nach seiner Trefferquote in deiner Gegend gewichtet; liegt eines regelmässig daneben, zählt es kaum noch. Sieht Strasi ein Fenster anders als die Modelle, steht darunter in einem Satz, warum. Solange es zu wenige Vergleiche gibt, steht «Strasi lernt noch». Die Modell-Ampel bleibt unverändert, Gewitter und Gebirge korrigiert Strasi nie, und ausserhalb Europas gibt es Strasi vorerst nicht. Die Entscheidung liegt bei dir."]];
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function fab(){if($('#help-fab'))return;const a=$('#acct');if(!a||a.hidden)return;const b=document.createElement('button');b.type='button';b.id='help-fab';b.className='helpfab';b.setAttribute('data-help','1');b.setAttribute('aria-haspopup','dialog');b.title='Hilfe';b.innerHTML='<span class="helpq" aria-hidden="true">?</span><span class="helpt">Hilfe</span>';a.parentNode.insertBefore(b,a)}
function close(){const p=$('#help-pan');if(p)p.remove();document.removeEventListener('keydown',key)}
function key(e){if(e.key==='Escape')close()}
function list(q){const T=(window.BWTOUR&&BWTOUR.T)||{},N=(window.BWTOUR&&BWTOUR.NAME)||{},n=norm(q).trim();
  const fq=FAQ.map((f,i)=>({f,i})).filter(x=>!n||norm(x.f[0]+' '+x.f[1]).includes(n));
  let h=fq.length?'<h3>Häufige Fragen</h3>'+fq.map(x=>'<details class="helpf"'+(n&&fq.length<4?' open':'')+'><summary>'+esc(x.f[0])+'</summary><p>'+esc(x.f[1])+'</p></details>').join(''):'';
  if(n){const hit=[];for(const k in T)for(const s of T[k])if(norm(s.t+' '+s.x).includes(n))hit.push({k,s});
    if(hit.length)h+='<h3>Touren je Reiter</h3>'+hit.slice(0,12).map(x=>'<button type="button" class="helph" data-helptour="'+esc(x.k)+'"><b>'+esc(N[x.k]||x.k)+' · '+esc(String(x.s.t).replace(/^\d+b? · /,''))+'</b><span>'+esc(x.s.x.length>150?x.s.x.slice(0,148)+'…':x.s.x)+'</span></button>').join('');
    if(!fq.length&&!hit.length)h='<p class="note">Nichts gefunden – schreib uns über «Rückmeldung».</p>'}
  else h+='<h3>Touren je Reiter</h3><div class="helpch">'+Object.keys(T).filter(k=>k!=='start'&&k!=='app'&&$('#tabs button[data-tab="'+k+'"]')).map(k=>'<button type="button" class="chip" data-helptour="'+esc(k)+'">'+esc(N[k]||k)+'</button>').join('')+'</div>';
  return h}
function open(){close();const M=window.BWK&&BWK.me&&BWK.me(),feat=!!(M&&M.feat);const p=document.createElement('div');p.id='help-pan';p.className='helppan';p.setAttribute('role','dialog');p.setAttribute('aria-modal','true');p.setAttribute('aria-label','Hilfe');
  p.innerHTML='<div class="helpin"><div class="helphd"><h2>Hilfe</h2><button type="button" class="helpx" data-helpx="1" aria-label="Schliessen" title="Schliessen">×</button></div>'+
    '<input type="search" id="help-q" placeholder="Hilfe durchsuchen …" aria-label="Hilfe durchsuchen …" autocomplete="off">'+
    '<div id="help-top"><h3>Loslegen</h3><div class="helpgo"><button type="button" class="pri" data-helptour="app">Rundgang durch die App</button><button type="button" data-helptour="start">Erste Fahrt rechnen</button><button type="button" data-helptour="">Tour zu diesem Reiter</button></div></div>'+
    '<div id="help-res">'+list('')+'</div>'+
    '<h3>Wir helfen weiter</h3><p class="note">Wenn etwas nicht klappt oder dir etwas fehlt: bitte melden. Die App wird laufend weiterentwickelt.</p><div class="helpgo"><button type="button" data-fb="1" data-helpx="1">'+(feat?'Rückmeldung &amp; Probleme':'Rückmeldung')+'</button><a class="wabtn" data-wa="1" target="_blank" rel="noopener" hidden>Per WhatsApp schreiben</a><a href="hilfe.html" target="_blank" rel="noopener">Anleitung mit Bildern</a></div></div>';
  document.body.appendChild(p);document.addEventListener('keydown',key);try{window.BWFB&&BWFB.waSync()}catch(e){}
  const q=$('#help-q');q.oninput=()=>{$('#help-res').innerHTML=list(q.value);$('#help-top').hidden=!!q.value.trim()};if(innerWidth>700)q.focus()}
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;
  if(t.closest('[data-help]')){e.preventDefault();const m=$('#acct-menu');if(m)m.hidden=true;open();return}
  const tr=t.closest('[data-helptour]');if(tr){const k=tr.dataset.helptour;close();if(window.BWTOUR){if(k&&k!=='start'&&k!=='app'){const b=$('#tabs button[data-tab="'+k+'"]');if(b&&BWTOUR.cur()!==k){b.click();setTimeout(()=>BWTOUR.start(k),900);return}}BWTOUR.start(k||BWTOUR.cur())}return}
  if(t.closest('[data-helpx]')||t.id==='help-pan'){if(!t.closest('[data-fb]'))e.preventDefault();close()}});
document.addEventListener('bm:me',()=>setTimeout(fab,50));let n=0;const iv=setInterval(()=>{fab();if($('#help-fab')||++n>120)clearInterval(iv)},500);
window.BWHELP={open,close,FAQ,list};
})();
