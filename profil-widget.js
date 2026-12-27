/* Mein Profil → Widget (Auftrag David 16.12.2026, «Ohne App Store»; «Skript mit Schlüssel kopieren» 16.12.2026 abends): Arten und Tage des Widgets, persönlicher Widget-Schlüssel (nur lesend, nur als Hash
   gespeichert, jederzeit neu erzeugbar oder widerrufbar), Anleitung für iPhone (Scriptable) und Android (KWGT). Server: functions/api/widget.js. */
(function(){
'use strict';
const $=s=>document.querySelector(s),T=s=>window.BWT?window.BWT(s):s,box=$('#wg-ed');if(!box)return;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const KN=[['region','Region (Standardfahrt)','R'],['alpen','Alpenüberquerung','A'],['weit','Weitfahrt','W'],['eco','Eco Flight','E'],['gas','Gasballon','G']];
const DEV=/^dev\./.test(location.hostname),LOC=()=>({en:'en-GB',fr:'fr-CH'})[window.BWI&&BWI.lang]||'de-CH';
let S={cfg:{kinds:['region'],days:3,site:'',sel:{}},on:false,kAt:0},KEY='',SCR=null,MAN='';
const m=(t,c)=>{const e=$('#wg-m');e.className='note '+(c||'');e.textContent=t};
const lang=()=>(window.BWI&&BWI.lang)||'de';
/* Widgets laufen immer gegen die Live-App (www) – kein Vorsatz «dev:» mehr, auch wenn der Schlüssel auf dev.… kopiert wird (David 25.12.2026) */
const param=()=>KEY||'';
/* Startplätze der Region (wie die Region-Ampel: eigene/Favoriten, sonst Tal-Plätze, sonst alle) für die Auswahl «Startplatz» (Wunsch David 19.12.2026) */
/* Startplätze wie in der App: eigene Liste aus «Mein Profil → Startplätze», sonst die Vorlage; Favoriten zuerst (profil.html lädt app.js nicht) */
const regList=()=>{let L=[];try{L=(window.BWPS&&BWPS.list&&BWPS.list())||[]}catch(e){}/* keine Vorlage mehr als Rückfall (seit 24.12.2026 hat jeder seine eigene Liste): ein leeres Konto bekam hier fremde Plätze zur Auswahl */
  return L.filter(x=>x&&x.id!=null).map(x=>({id:String(x.id),n:x.n||String(x.id),fav:!!x.fav})).sort((a,b)=>(b.fav?1:0)-(a.fav?1:0))};
/* Auswahl je Art: Region und Weit/Eco = eigene Startplätze (Region zusätzlich «aktueller Ort»), Alpen und Gas = Startorte der Reiter (sites-tpl.js) */
const custOf=k=>{try{return (JSON.parse(localStorage.getItem('bw2set')||'{}')[k]||{}).cust||null}catch(e){return null}};
const nm=x=>String(x.n||x.id).split(' (')[0];
const siteList=k=>k==='region'?[{id:'here',n:T('Aktueller Ort (Standort des Handys)')}].concat(regList().map(x=>({id:x.id,n:nm(x)}))):k==='weit'||k==='eco'?regList().map(x=>({id:x.id,n:nm(x)})):
  k==='alpen'?aList().map(x=>({id:x.id,n:nm(x)})):k==='gas'?(window.GAS_STARTS||[]).map(x=>({id:x.id,n:nm(x)})).concat(custOf('gas')&&isFinite(+custOf('gas').lat)?[{id:'cust',n:custOf('gas').n||T('Eigener Startplatz')}]:[]):[];
const aList=()=>{let c=null;try{c=(JSON.parse(localStorage.getItem('bw2set')||'{}').A||{}).cust}catch(e){}return (window.ALP_STARTS||[]).concat(c&&isFinite(+c.lat)?[{id:'cust',n:c.n||T('Eigener Startplatz')}]:[])};
const pngUrl=()=>KEY?location.origin+'/api/widget?k='+KEY+'&fmt=png&g=m&l='+lang()+'&t=dark'+((S.cfg.sel&&S.cfg.sel.region||[]).includes('here')||S.cfg.site==='here'?'&la=$li(lat)$&lo=$li(lon)$':''):'';
/* Skript aus dem Repository holen (dort ohne Schlüssel) und hier, nur in der Zwischenablage, Schlüssel und Sprache eintragen */
const getScr=()=>SCR||(SCR=fetch('widget/balloon-manager-widget.js',{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('Skript nicht erreichbar');return r.text()}).catch(e=>{SCR=null;throw e}));
function withKey(src){if(!KEY)throw new Error('Kein Schlüssel');const out=src.replace("const KEY = '';","const KEY = '"+param()+"';").replace("const SPRACHE = '';","const SPRACHE = '"+lang()+"';");
  if(out===src||out.indexOf(param())<0)throw new Error('Skript unbekannt');return out}
function draw(){const c=S.cfg;
  const ios=['App «Scriptable» aus dem App Store laden (gratis).','Hier «Skript mit Schlüssel kopieren» tippen.','In Scriptable «+» tippen, einfügen und oben den Namen «Balloon Manager» geben. Das ganze Skript einfügen, nicht nur den Schlüssel.','Startbildschirm lange drücken → «+» → Scriptable → Grösse wählen → «Widget hinzufügen». Dann das Widget lange drücken → «Widget bearbeiten» → Script «Balloon Manager». Fertig, ohne Parameter.'];
  let h='<div class="pf">'+KN.map(k=>'<label class="sw"><input type="checkbox" data-wgk="'+k[0]+'"'+(c.kinds.includes(k[0])?' checked':'')+'><span><b>'+esc(k[2])+'</b> · '+esc(T(k[1]))+'</span></label>').join('')+'</div>'+
    '<div class="pf"><label>'+esc(T('Tage im Voraus'))+'<select id="wg-days">'+[1,2,3,4,5].map(d=>'<option value="'+d+'"'+(d===c.days?' selected':'')+'>'+d+'</option>').join('')+'</select></label></div>'+
      /* Startplätze je Art fest im Widget (Wunsch David 20.12.2026): je Art einer bis drei, jeder bekommt eine eigene Zeile Ampeln; nichts angehakt = wie im Reiter */
      KN.map(k=>{const L=siteList(k[0]),on=(c.sel&&c.sel[k[0]])||[];if(!L.length)return'';
        return '<fieldset class="wgsites" data-wgf="'+k[0]+'"'+(c.kinds.includes(k[0])?'':' hidden')+'><legend>'+esc(T('Startplätze'))+' · '+esc(T(k[1]))+'</legend><p class="note">'+esc(T(k[0]==='region'?'Bis zu drei anhaken – jeder bekommt eine eigene Zeile Ampeln. Nichts angehakt: bester aus allen Startplätzen.':'Bis zu drei anhaken – jeder bekommt eine eigene Zeile Ampeln. Nichts angehakt: wie im Reiter eingestellt.'))+'</p><div class="wgsl">'+
          L.map(x=>'<label class="sw"><input type="checkbox" data-wgs="'+k[0]+'|'+esc(x.id)+'"'+(on.includes(x.id)?' checked':'')+'><span data-noi18n>'+esc(x.n)+'</span></label>').join('')+'</div></fieldset>'}).join('')+
    '<p class="note">'+esc(T('Karte der Möglichkeiten: als Parameter «A K» eintragen (Karte der Alpenüberquerung; ebenso «W K», «E K», «G K»). Sie zeigt je Fenster die beste Fahrt in der Farbe ihrer Ampel, die beste Chance dick. Android: Bild-Adresse mit «&map=A» statt «&fmt=png».'))+'</p>'+
    '<p class="note">'+esc(T('Mehrere Widgets, z. B. eines für die Alpen und eines für die Region: hier alle Arten anhaken, dann im Widget nur das Kürzel als Parameter eintragen – iPhone: Widget lange drücken → «Widget bearbeiten» → Parameter «A» (nur Alpen) oder «R» (nur Region); Android: an die Bild-Adresse «&a=A» anhängen.'))+'</p>'+
    ((c.sel&&c.sel.region||[]).includes('here')?'<p class="note">'+esc(T('Das Widget schickt dafür den ungefähren Standort des Handys mit (auf rund 2 km gerundet). Die Ampeln für einen neuen Ort folgen mit der nächsten Vorberechnung (alle 3 Stunden). iPhone: Scriptable fragt einmal nach dem Standort. Android: die Bild-Adresse unten enthält dafür den Standort von KWGT.'))+'</p>':'')+
    '<p><button type="button" id="wg-save">'+esc(T('Widget speichern'))+'</button></p>'+
    '<h3>'+esc(T('iPhone und iPad'))+'</h3>'+
    '<p><button type="button" id="wg-copyscript">'+esc(T('Skript mit Schlüssel kopieren'))+'</button></p>'+
    '<p class="note">'+esc(T('Kopiert das ganze Skript für Scriptable, mit deinem Schlüssel und deiner Sprache. Der Schlüssel steht nur in deiner Zwischenablage und auf deinem iPhone.'))+'</p>'+
    (MAN?'<label>'+esc(T('Von Hand kopieren'))+'<textarea id="wg-man" readonly rows="4" style="width:100%;font:12px monospace">'+esc(MAN)+'</textarea></label>':'')+
    '<ol id="wg-ios">'+ios.map(x=>'<li>'+esc(T(x))+'</li>').join('')+'</ol>'+
    '<h3>'+esc(T('Widget-Schlüssel'))+'</h3><p class="note">'+esc(T('Der Schlüssel erlaubt nur das Lesen der Ampeln und des Startplatz-Namens – keine Fahrten, kein Konto. Wir speichern ihn nur verschlüsselt (Hash) und zeigen ihn genau einmal.'))+'</p>'+
    '<div class="ro" id="wg-st">'+(S.on?esc(T('Aktiv seit'))+' '+esc(new Date(S.kAt).toLocaleDateString(LOC()))+(S.dev>1?' · '+esc(T('auf {} Geräten').replace('{}',S.dev)):''):esc(T('Kein Schlüssel – Widget aus')))+'</div>'+
    '<p><button type="button" class="sec" id="wg-new">'+esc(T(S.on?'Neuen Schlüssel erzeugen':'Schlüssel erzeugen'))+'</button> '+(S.on?'<button type="button" class="sec" id="wg-rev">'+esc(T('Widerrufen'))+'</button>':'')+'</p>'+
    (KEY?'<p class="note">'+esc(T('Jetzt kopieren: Nach dem Verlassen der Seite ist der Schlüssel nicht mehr sichtbar. Verloren? Einfach neu erzeugen.'))+'</p>':'')+
    '<details id="wg-adv"><summary>'+esc(T('Fortgeschritten: Skript ohne Schlüssel, Parameter'))+'</summary>'+
      '<p class="note">'+esc(T('Statt «Skript mit Schlüssel kopieren»: Skript ohne Schlüssel einfügen und den Schlüssel als Parameter des Widgets eintragen («Widget bearbeiten» → Parameter).'))+'</p>'+
      (KEY?'<label>'+esc(T('Parameter für das Widget (iPhone)'))+'<input type="text" id="wg-key" readonly value="'+esc(param())+'"></label><p><button type="button" class="sec" data-wgcopy="key">'+esc(T('Kopieren'))+'</button></p>':'')+
      '<p><button type="button" class="sec" id="wg-script">'+esc(T('Skript ohne Schlüssel kopieren'))+'</button> <a class="note" href="widget/balloon-manager-widget.js" target="_blank" rel="noopener">'+esc(T('Skript ansehen'))+'</a></p></details>'+
    '<details id="wg-and"><summary>'+esc(T('Anleitung Android'))+'</summary><ol>'+
      ['App «KWGT Kustom Widget Maker» aus dem Play Store laden (gratis).','Hier einen Schlüssel erzeugen und die Bild-Adresse kopieren.','Auf dem Startbildschirm ein KWGT-Widget (z. B. 4×2) hinzufügen und antippen – der Editor öffnet sich.','«+» → «Image» (Bild) → Bitmap: «Formel» und die Bild-Adresse einfügen; Breite z. B. 300.','Reiter «Touch» → «Open Link» → diese Adresse eintragen, dann speichern (Diskette oben):']
        .map(x=>'<li>'+esc(T(x))+'</li>').join('')+'</ol>'+
      (KEY?'<label>'+esc(T('Bild-Adresse für Android (KWGT)'))+'<input type="text" id="wg-png" readonly value="'+esc(pngUrl())+'"></label><p><button type="button" class="sec" data-wgcopy="png">'+esc(T('Kopieren'))+'</button></p>':'')+
      '<p><code>'+esc(location.origin+'/login.html?r=%2F%23widget')+'</code></p><p class="note">'+esc(T('KWGT lädt das Bild selbst neu (etwa alle 30 Minuten bis wenige Stunden, je nach Gerät). Helles Bild: in der Adresse «t=dark» durch «t=light» ersetzen. Grösse: «g=s» (klein), «g=m» (mittel) oder «g=l» (gross).'))+'</p></details>'+
    '<p class="note">'+esc(T('Das Widget zeigt nur Ampeln: grün, gelb, rot, grau = keine Daten. Tippen öffnet die App mit der Auswahl der Fahrten. Die Ampeln rechnet der Server alle 3 Stunden vor, mit deinen Grenzwerten, ohne Strasi-Bodenkorrektur.'))+'</p>';
  box.innerHTML=h}
async function api(b){const r=await fetch('/api/widget',b?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}:{cache:'no-store'});const j=await r.json().catch(()=>({error:true}));if(j.error)throw new Error(j.reason||'Fehler');return j}
const cfgNow=()=>{const sel={};box.querySelectorAll('[data-wgs]:checked').forEach(x=>{const [k,id]=x.dataset.wgs.split('|');(sel[k]=sel[k]||[]).push(id)});
  return {kinds:[...box.querySelectorAll('[data-wgk]:checked')].map(x=>x.dataset.wgk),days:+$('#wg-days').value,site:(sel.region||[]).includes('here')?'here':'',sel}};
async function copy(t,el){try{await navigator.clipboard.writeText(t);m(T('Kopiert.'),'ok');return true}catch(e){if(el){el.focus();el.select()}m(T('Bitte markieren und von Hand kopieren.'));return false}}
/* Skript mit Schlüssel: braucht es zuerst einen Schlüssel, hält ClipboardItem mit einem Versprechen die Erlaubnis des Tipps (Safari) */
async function copyScript(){
  const need=!KEY;if(need&&S.on&&!confirm(T('Dafür wird ein neuer Schlüssel erzeugt. Der bisherige gilt sofort nicht mehr – ein schon eingerichtetes Widget braucht dann das neue Skript.')))return;
  /* weiteres Gerät (iPad, zweites Handy): eigener Schlüssel dazu, die bisherigen Geräte laufen weiter (Wunsch David 20.12.2026) */
  const make=async()=>{if(!KEY){const j=await api({act:S.on?'add':'key'});KEY=j.key||'';Object.assign(S,j);try{draw()}catch(e){}}return withKey(await getScr())};
  const done=()=>{draw();m(T('Skript mit Schlüssel kopiert. Jetzt in Scriptable einfügen.'),'ok')};
  if(window.ClipboardItem&&navigator.clipboard&&navigator.clipboard.write){const p=make();
    try{await navigator.clipboard.write([new ClipboardItem({'text/plain':p.then(t=>new Blob([t],{type:'text/plain'}))})]);await p;MAN='';done();return}catch(e){}
    const t=await p;if(await copy(t)){MAN='';done()}else{MAN=t;draw();const el=$('#wg-man');if(el){el.focus();el.select()}m(T('Bitte markieren und von Hand kopieren.'))}return}
  const t=await make();if(await copy(t)){MAN='';done()}else{MAN=t;draw();const el=$('#wg-man');if(el){el.focus();el.select()}m(T('Bitte markieren und von Hand kopieren.'))}}
box.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset)return;
    if(t.dataset.wgk){const f=box.querySelector('[data-wgf="'+t.dataset.wgk+'"]');if(f)f.hidden=!t.checked}
    if(t.dataset.wgs){const k=t.dataset.wgs.split('|')[0],L=[...box.querySelectorAll('[data-wgs^="'+k+'|"]')],n=L.filter(x=>x.checked).length;L.forEach(x=>{if(!x.checked)x.disabled=n>=3})}});
  box.addEventListener('click',async e=>{const t=e.target;if(!t||!t.closest)return;
  try{
    if(t.id==='wg-save'){const c=cfgNow();if(!c.kinds.length)return m(T('Mindestens eine Art wählen.'));const j=await api(Object.assign({act:'cfg'},c));Object.assign(S,j);draw();m(T('Gespeichert.'),'ok')}
    else if(t.id==='wg-copyscript')await copyScript();
    else if(t.id==='wg-new'){if(S.on&&!confirm(T('Neuen Schlüssel erzeugen? Alle bisherigen Geräte (iPhone, iPad, Android) zeigen sofort nichts mehr, bis du dort das Skript bzw. die Adresse neu einträgst.')))return;const j=await api({act:'key'});KEY=j.key||'';MAN='';Object.assign(S,j);draw();m(T('Schlüssel erzeugt.'),'ok')}
    else if(t.id==='wg-rev'){if(!confirm(T('Schlüssel widerrufen? Das Widget zeigt danach nichts mehr.')))return;const j=await api({act:'revoke'});KEY='';MAN='';Object.assign(S,j);draw();m(T('Widerrufen.'),'ok')}
    else if(t.dataset.wgcopy==='key')copy(param(),$('#wg-key'));
    else if(t.dataset.wgcopy==='png')copy(pngUrl(),$('#wg-png'));
    else if(t.id==='wg-script')copy(await getScr());
  }catch(err){m(T(err.message||'Server nicht erreichbar'))}});
getScr().catch(()=>{});api().then(j=>{Object.assign(S,j);draw()}).catch(()=>{draw();m(T('Server nicht erreichbar'))});
draw();
})();
