/* Mein Profil → Widget (Auftrag David 16.12.2026, «Ohne App Store»): Arten und Tage des Widgets, persönlicher Widget-Schlüssel (nur lesend, nur als Hash
   gespeichert, jederzeit neu erzeugbar oder widerrufbar), Anleitung für iPhone (Scriptable) und Android (KWGT). Server: functions/api/widget.js. */
(function(){
'use strict';
const $=s=>document.querySelector(s),T=s=>window.BWT?window.BWT(s):s,box=$('#wg-ed');if(!box)return;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const KN=[['region','Region (Standardfahrt)','R'],['alpen','Alpenüberquerung','A'],['weit','Weitfahrt','W'],['eco','Eco Flight','E'],['gas','Gasballon','G']];
const DEV=/^dev\./.test(location.hostname),LOC=()=>({en:'en-GB',fr:'fr-CH'})[window.BWI&&BWI.lang]||'de-CH';
let S={cfg:{kinds:['region'],days:3},on:false,kAt:0},KEY='';
const m=(t,c)=>{const e=$('#wg-m');e.className='note '+(c||'');e.textContent=t};
const param=()=>KEY?(DEV?'dev:':'')+KEY:'';
const pngUrl=()=>KEY?location.origin+'/api/widget?k='+KEY+'&fmt=png&l='+((window.BWI&&BWI.lang)||'de')+'&t=dark':'';
function draw(){const c=S.cfg;
  let h='<div class="pf">'+KN.map(k=>'<label class="sw"><input type="checkbox" data-wgk="'+k[0]+'"'+(c.kinds.includes(k[0])?' checked':'')+'><span><b>'+esc(k[2])+'</b> · '+esc(T(k[1]))+'</span></label>').join('')+'</div>'+
    '<div class="pf"><label>'+esc(T('Tage im Voraus'))+'<select id="wg-days">'+[1,2,3,4,5].map(d=>'<option value="'+d+'"'+(d===c.days?' selected':'')+'>'+d+'</option>').join('')+'</select></label></div>'+
    '<p><button type="button" id="wg-save">'+esc(T('Widget speichern'))+'</button></p>'+
    '<h3>'+esc(T('Widget-Schlüssel'))+'</h3><p class="note">'+esc(T('Der Schlüssel erlaubt nur das Lesen der Ampeln – keine Fahrten, keine Orte, kein Konto. Wir speichern ihn nur verschlüsselt (Hash) und zeigen ihn genau einmal.'))+'</p>'+
    '<div class="ro" id="wg-st">'+(S.on?esc(T('Aktiv seit'))+' '+esc(new Date(S.kAt).toLocaleDateString(LOC())):esc(T('Kein Schlüssel – Widget aus')))+'</div>'+
    (KEY?'<label>'+esc(T('Parameter für das Widget (iPhone)'))+'<input type="text" id="wg-key" readonly value="'+esc(param())+'"></label><p><button type="button" class="sec" data-wgcopy="key">'+esc(T('Kopieren'))+'</button></p>'+
      '<label>'+esc(T('Bild-Adresse für Android (KWGT)'))+'<input type="text" id="wg-png" readonly value="'+esc(pngUrl())+'"></label><p><button type="button" class="sec" data-wgcopy="png">'+esc(T('Kopieren'))+'</button></p>'+
      '<p class="note">'+esc(T('Jetzt kopieren: Nach dem Verlassen der Seite ist der Schlüssel nicht mehr sichtbar. Verloren? Einfach neu erzeugen.'))+'</p>':'')+
    '<p><button type="button" id="wg-new">'+esc(T(S.on?'Neuen Schlüssel erzeugen':'Schlüssel erzeugen'))+'</button> '+(S.on?'<button type="button" class="sec" id="wg-rev">'+esc(T('Widerrufen'))+'</button>':'')+'</p>'+
    '<details id="wg-ios"><summary>'+esc(T('Anleitung iPhone und iPad'))+'</summary><ol>'+
      ['App «Scriptable» aus dem App Store laden (gratis).','Hier «Skript kopieren» tippen, in Scriptable «+» tippen, einfügen und oben den Namen «Balloon Manager» geben.','Hier einen Schlüssel erzeugen und den Parameter kopieren.','Auf dem Startbildschirm lange drücken → «+» → Scriptable → Grösse wählen → «Widget hinzufügen».','Das neue Widget lange drücken → «Widget bearbeiten»: Script «Balloon Manager», Parameter: einfügen. Fertig.']
        .map(x=>'<li>'+esc(T(x))+'</li>').join('')+'</ol><p><button type="button" class="sec" id="wg-script">'+esc(T('Skript kopieren'))+'</button> <a class="note" href="widget/balloon-manager-widget.js" target="_blank" rel="noopener">'+esc(T('Skript ansehen'))+'</a></p></details>'+
    '<details id="wg-and"><summary>'+esc(T('Anleitung Android'))+'</summary><ol>'+
      ['App «KWGT Kustom Widget Maker» aus dem Play Store laden (gratis).','Hier einen Schlüssel erzeugen und die Bild-Adresse kopieren.','Auf dem Startbildschirm ein KWGT-Widget (z. B. 4×2) hinzufügen und antippen – der Editor öffnet sich.','«+» → «Image» (Bild) → Bitmap: «Formel» und die Bild-Adresse einfügen; Breite z. B. 300.','Reiter «Touch» → «Open Link» → diese Adresse eintragen, dann speichern (Diskette oben):']
        .map(x=>'<li>'+esc(T(x))+'</li>').join('')+'</ol><p><code>'+esc(location.origin+'/login.html?r=%2F%23widget')+'</code></p><p class="note">'+esc(T('KWGT lädt das Bild selbst neu (etwa alle 30 Minuten bis wenige Stunden, je nach Gerät). Helles Bild: in der Adresse «t=dark» durch «t=light» ersetzen.'))+'</p></details>'+
    '<p class="note">'+esc(T('Das Widget zeigt nur Ampeln: grün, gelb, rot, grau = keine Daten. Tippen öffnet die App mit der Auswahl der Fahrten. Die Ampeln rechnet der Server alle 3 Stunden vor, mit deinen Grenzwerten, ohne Strasi-Bodenkorrektur.'))+'</p>';
  box.innerHTML=h}
async function api(b){const r=await fetch('/api/widget',b?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}:{cache:'no-store'});const j=await r.json().catch(()=>({error:true}));if(j.error)throw new Error(j.reason||'Fehler');return j}
const cfgNow=()=>({kinds:[...box.querySelectorAll('[data-wgk]:checked')].map(x=>x.dataset.wgk),days:+$('#wg-days').value});
async function copy(t,el){try{await navigator.clipboard.writeText(t);m(T('Kopiert.'),'ok')}catch(e){if(el){el.focus();el.select()}m(T('Bitte markieren und von Hand kopieren.'))}}
box.addEventListener('click',async e=>{const t=e.target;if(!t||!t.closest)return;
  try{
    if(t.id==='wg-save'){const c=cfgNow();if(!c.kinds.length)return m(T('Mindestens eine Art wählen.'));const j=await api(Object.assign({act:'cfg'},c));Object.assign(S,j);draw();m(T('Gespeichert.'),'ok')}
    else if(t.id==='wg-new'){if(S.on&&!confirm(T('Neuen Schlüssel erzeugen? Der bisherige gilt sofort nicht mehr.')))return;const j=await api({act:'key'});KEY=j.key||'';Object.assign(S,j);draw();m(T('Schlüssel erzeugt.'),'ok')}
    else if(t.id==='wg-rev'){if(!confirm(T('Schlüssel widerrufen? Das Widget zeigt danach nichts mehr.')))return;const j=await api({act:'revoke'});KEY='';Object.assign(S,j);draw();m(T('Widerrufen.'),'ok')}
    else if(t.dataset.wgcopy==='key')copy(param(),$('#wg-key'));
    else if(t.dataset.wgcopy==='png')copy(pngUrl(),$('#wg-png'));
    else if(t.id==='wg-script'){const r=await fetch('widget/balloon-manager-widget.js',{cache:'no-store'});copy(await r.text())}
  }catch(err){m(err.message||T('Server nicht erreichbar'))}});
api().then(j=>{Object.assign(S,j);draw()}).catch(()=>{draw();m(T('Server nicht erreichbar'))});
draw();
})();
