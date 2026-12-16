/* Balloon Manager – Reiter «Meine Fahrten» (Auftrag David 16.12.2026): der Fahrtag gehört hierher, nicht in die Planung.
   Karten nach Stufe: Heute (oben, hervorgehoben, «Cockpit starten»; darunter Spontanfahrten von heute) · Läuft (Cockpit offen oder Aufzeichnung) ·
   Beobachtet (Ampel, letzter Stand, Abweichung zum gespeicherten Plan, «Jetzt neu rechnen») · Gefahren (Spur, Vergleich mit dem Plan, Nachrechnen) ·
   Abgesagt/Archiv (eingeklappt). Dazu «Cockpit ohne Plan», Geteilte Fahrten (zurückziehen), Nachgerechnete Fahrten und Konto löschen – alles,
   was vorher auf der Seite fahrten.html stand. Zahl am Reiter: Fahrten heute plus laufende. Startseite (Schritt «Art»): Leiste «Heute HH:MM …» (bar()).
   Reine Funktionen (Test: test/t_meinefahrten.mjs): stageOf, groups, count. */
(function(){
'use strict';
const root=typeof window!=='undefined'?window:globalThis;
const B=()=>root.B,me=()=>root.BWK&&root.BWK.me&&root.BWK.me();
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- reine Funktionen ---------- */
const zoneOf=t=>{const b=B();try{return b&&b.zoneOf?b.zoneOf(t):null}catch(e){return null}};
const dayOf=(ts,tz)=>{const b=B();try{if(b&&b.zday)return b.zday(ts,tz)}catch(e){}return new Date(ts).toISOString().slice(0,10)};
/* Stufe einer gespeicherten Fahrt. ctx = {run: id der Fahrt im Cockpit, flown: Set der ids mit Spur auf diesem Gerät} */
function stageOf(t,now,ctx){ctx=ctx||{};if(!t)return'arch';
  if(ctx.run&&ctx.run===t.id)return'lauf';
  if(t.flown||(ctx.flown&&ctx.flown.has&&ctx.flown.has(t.id)))return'gef';
  if(t.arch||t.cancel)return'arch';
  const tz=zoneOf(t);if(dayOf(now,tz)===dayOf(t.t0,tz))return'heute';
  if(t.t0<now)return'arch';/* Fahrtag vorbei, nicht gefahren */
  return'beob'}
/* Fahrten und Spuren dieses Geräts in Gruppen. tracks = bwTracks (Cockpit), st = BWC.state() */
function groups(trips,tracks,st,now){now=now||Date.now();st=st||{};tracks=Array.isArray(tracks)?tracks:[];const flown=new Set(tracks.filter(x=>x&&x.trip).map(x=>x.trip));
  const run=st.rec||st.arm||st.open?st.trip||null:null,G={heute:[],spontan:[],lauf:[],beob:[],gef:[],arch:[]};
  for(const t of trips||[])G[stageOf(t,now,{run,flown})].push(t);
  G.heute.sort((a,b)=>a.t0-b.t0);G.beob.sort((a,b)=>a.t0-b.t0);G.gef.sort((a,b)=>((b.flown&&b.flown.t0)||b.t0)-((a.flown&&a.flown.t0)||a.t0));G.arch.sort((a,b)=>b.t0-a.t0);
  /* Spontanfahrt: Cockpit ohne Plan läuft, oder Spur von heute ohne Plan */
  if((st.rec||st.arm)&&!st.trip)G.spontan.push({run:true,title:st.title||'Spontanfahrt',t0:st.t0,rec:st.rec,arm:st.arm});
  const today=dayOf(now,null);
  for(const x of tracks){if(!x||x.trip)continue;if(dayOf(x.t0,null)===today)G.spontan.push({tr:x,title:x.title,t0:x.t0});else G.gef.push({tr:x,title:x.title,t0:x.t0})}
  return G}
/* Zahl am Reiter: anstehende Fahrten heute plus laufende */
const count=G=>G.heute.length+G.lauf.length+G.spontan.filter(x=>x.run).length;

/* ---------- Daten ---------- */
const MF={trips:null,err:'',busy:false,shr:null,nach:null,msg:'',at:0,mail:false,maps:{},open:{}};
const post=async(u,b)=>{const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});return r.json()};
const C=()=>root.BWC,tracks=()=>{try{return C()&&C().tracks?C().tracks():[]}catch(e){return[]}},state=()=>{try{return C()&&C().state?C().state():{}}catch(e){return{}}};
async function load(){if(typeof fetch!=='function'||location.protocol==='file:')return;if(!me())return;if(MF.busy)return;MF.busy=true;
  try{const r=await fetch('/api/trips',{cache:'no-store'});const j=await r.json();if(j&&j.trips){MF.trips=j.trips;MF.mail=!!j.mail;MF.err=''}else MF.err=(j&&j.reason)||'Fahrten nicht geladen'}
  catch(e){MF.err='Server nicht erreichbar'}finally{MF.busy=false;MF.at=Date.now()}
  render();paintBar()}
async function loadMore(){try{const j=await(await fetch('/api/share',{cache:'no-store'})).json();MF.shr=j&&j.list||[]}catch(e){MF.shr=null}
  try{const n=await(await fetch('/api/nach',{cache:'no-store'})).json();MF.nach=n&&n.list||[]}catch(e){MF.nach=null}render()}

/* ---------- Anzeige ---------- */
const z=t=>zoneOf(t),hm=(ts,tz)=>{const b=B();try{return b&&b.zhm?b.zhm(ts,tz):new Date(ts).toTimeString().slice(0,5)}catch(e){return''}};
const fDT=(ts,tz)=>{const b=B();try{return b&&b.zfmt?b.zfmt(ts,{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'},tz):new Date(ts).toLocaleString('de-CH')}catch(e){return new Date(ts).toLocaleString('de-CH')}};
const hmm=m=>Math.floor(m/60)+':'+String(Math.round(m%60)).padStart(2,'0')+' h';
const LC=['#18864b','#e0a800','#cf2e22'],lvOf=s=>!s||!s.ok?2:Math.min(2,s.lv||0),dot=l=>'<span class="mf-dot" style="background:'+LC[l]+'"></span>';
const word=s=>lvOf(s)===2?'nicht fahrbar':s&&s.nd&&s.nd.length?'Daten fehlen':lvOf(s)===1?'fahrbar mit Vorbehalt':'fahrbar';
const sumTxt=s=>dot(lvOf(s))+'<b>'+word(s)+'</b>'+(s&&s.ok?' · '+s.dist+' km · '+hmm(s.dur)+' · bis '+s.maxAlt+' m':'');
const KIND={alpen:'Alpenüberquerung',weit:'Weitfahrt',eco:'Eco Flight',gas:'Gasballon',region:'Standardfahrt'};
const act=(a,t,on,lab,cls)=>'<button type="button" class="'+(cls||'sec')+'" data-mfa="'+a+'" data-id="'+esc(t.id)+'"'+(on!=null?' data-on="'+(on?1:0)+'"':'')+'>'+lab+'</button>';
/* Abweichung zum Plan: gespeicherte Fassung gegen die neuste (gleiche Ampel wie in der Fahrtansicht) */
function devTxt(t){const T=root.BWTRIP,vs=t.vers&&t.vers.length?t.vers:null;if(!T||!T.compare||!vs||vs.length<2)return'<span class="note">Noch keine Neuberechnung.</span>';
  const c=T.compare(vs[0].sum,vs[vs.length-1].sum),bad=c.rows.filter(r=>r.l>0).map(r=>r.n+' '+r.d);
  return dot(c.all)+'<b>Abweichung zum Plan: '+(c.all===2?'deutlich':c.all===1?'spürbar':'gering')+'</b>'+(bad.length?' · '+esc(bad.slice(0,3).join(' · ')):'')}
function cardHeute(t){const tz=z(t);return'<div class="mf-card mf-today" data-mftrip="'+esc(t.id)+'"><h3>Heute '+esc(hm(t.t0,tz))+' · '+esc(t.site&&t.site.n||'')+'</h3><div class="note">'+esc(t.title)+' · '+esc(KIND[t.kind]||'')+'</div><div>'+sumTxt(t.sum)+'</div>'+
  '<div class="mf-btns"><button type="button" class="pri mf-go" data-mfck="'+esc(t.id)+'">Cockpit starten</button><a href="/#trip='+esc(t.id)+'">Briefing und Stand</a>'+act('cancel',t,1,'Absagen')+'</div>'+
  '<div class="note">Das Cockpit zeichnet die Fahrt auf – die Aufzeichnung beginnt von selbst beim Abheben.</div></div>'}
function cardLauf(t){const st=state();return'<div class="mf-card mf-run"><h3>'+esc(t.title)+'</h3><div><b style="color:#cf2e22">'+(st.rec?'● Aufzeichnung läuft':'Cockpit bereit – Aufzeichnung beginnt beim Abheben')+'</b>'+(st.rec&&st.t0?' · seit '+esc(hm(st.t0,z(t))):'')+(st.live?' · live':'')+'</div><div class="mf-btns"><button type="button" class="pri" data-mfopen="1">Cockpit öffnen</button></div></div>'}
function cardBeob(t){const tz=z(t);return'<div class="mf-card"><h3>'+esc(t.title)+'</h3><div>'+sumTxt(t.sum)+'</div><div>'+devTxt(t)+'</div>'+
  '<div class="note">Start '+esc(fDT(t.t0,tz))+' · gespeichert '+esc(fDT(t.created,tz))+(t.last?' · letzter Stand '+esc(fDT(t.last,tz)):' · noch nicht neu gerechnet')+(t.note?' · '+esc(t.note):'')+(t.watch?'':' · Überwachung aus')+'</div>'+
  (t.hist&&t.hist.length?'<ul class="mf-hist">'+t.hist.slice(-3).reverse().map(h=>'<li>'+esc(fDT(h.at,tz))+': '+h.ch.map(esc).join(' · ')+'</li>').join('')+'</ul>':'')+
  '<div class="mf-btns"><a href="/#trip='+esc(t.id)+'">Jetzt neu rechnen</a>'+act('watch',t,!t.watch,t.watch?'Überwachung aus':'Überwachung ein')+act('cancel',t,1,'Absagen')+act('archive',t,1,'Ins Archiv')+act('del',t,null,'Löschen')+'</div></div>'}
function trackOf(id){return tracks().find(x=>x&&x.trip===id)||null}
function cardGef(x){const t=x.tr?null:x,tr=x.tr||trackOf(x.id),f=t&&t.flown,tz=t?z(t):null,s=t&&t.sum;const t0=f?f.t0:tr?tr.t0:x.t0,t1=f?f.t1:tr?tr.t1:null,dist=f?f.dist:tr?tr.dist:null,mx=f?f.maxAlt:tr?tr.maxAlt:null,dev=f&&f.dev!=null?f.dev:tr&&tr.dev!=null?tr.dev:null;
  const k='g'+esc(t?t.id:tr&&tr.id);
  let cmp='';if(s&&s.ok){const p=a=>a==null?'–':a;cmp='<div class="note">Plan: '+s.dist+' km · '+hmm(s.dur)+' · bis '+s.maxAlt+' m &nbsp;→&nbsp; gefahren: '+p(dist!=null?Math.round(dist*10)/10:null)+' km'+(t1?' · '+hmm((t1-t0)/60000):'')+(mx!=null?' · bis '+mx+' m':'')+'</div>'}
  return'<div class="mf-card"><h3>'+esc(t?t.title:x.title||'Fahrt ohne Plan')+'</h3><div><b>Gefahren</b> '+esc(fDT(t0,tz))+(t1?'–'+esc(hm(t1,tz)):'')+(dist!=null?' · '+(Math.round(dist*10)/10)+' km':'')+(mx!=null?' · bis '+mx+' m':'')+(t?'':' · ohne Plan')+'</div>'+
    (dev!=null?'<div>'+dot(dev>30?2:dev>10?1:0)+'Landung '+dev+' km vom geplanten Landeort</div>':'')+cmp+
    '<div class="mf-btns">'+(tr?'<button type="button" data-mfmap="'+k+'">Spur und Plan zeigen</button><button type="button" data-mfgpx="'+esc(tr.id)+'">GPX</button>':'<span class="note">Spur liegt auf dem Gerät, das aufgezeichnet hat.</span>')+
    '<button type="button" data-mfnach="1">Nachrechnen</button>'+(t?act('del',t,null,'Löschen'):'')+'</div><div class="mf-map" id="mfm-'+k+'" hidden></div></div>'}
function cardArch(t){const tz=z(t);return'<div class="mf-card"><h3>'+esc(t.title)+'</h3><div class="note">'+(t.cancel?'<b>Abgesagt</b> · ':t.arch?'Archiv · ':'Fahrtag vorbei, nicht gefahren · ')+'Start '+esc(fDT(t.t0,tz))+'</div><div>'+sumTxt(t.sum)+'</div>'+
  '<div class="mf-btns"><a href="/#trip='+esc(t.id)+'">Ansehen</a>'+(t.cancel?act('cancel',t,0,'Doch fahren'):'')+(t.arch?act('archive',t,0,'Aus dem Archiv'):act('archive',t,1,'Ins Archiv'))+act('del',t,null,'Löschen')+'</div></div>'}
function cardSpontan(x){if(x.run)return'<div class="mf-card mf-run"><h3>Spontanfahrt (ohne Plan)</h3><div><b style="color:#cf2e22">'+(x.rec?'● Aufzeichnung läuft':'Cockpit bereit – Aufzeichnung beginnt beim Abheben')+'</b></div><div class="mf-btns"><button type="button" class="pri" data-mfopen="1">Cockpit öffnen</button></div></div>';
  const tr=x.tr;return'<div class="mf-card"><h3>Spontanfahrt '+esc(hm(tr.t0))+'–'+esc(hm(tr.t1))+'</h3><div>'+(Math.round(tr.dist*10)/10)+' km'+(tr.maxAlt!=null?' · bis '+tr.maxAlt+' m':'')+' · ohne Plan</div><div class="mf-btns"><button type="button" data-mfmap="g'+esc(tr.id)+'">Spur zeigen</button><button type="button" data-mfgpx="'+esc(tr.id)+'">GPX</button><button type="button" data-mfnach="1">Nachrechnen</button></div><div class="mf-map" id="mfm-g'+esc(tr.id)+'" hidden></div></div>'}
const sec=(open,h,n,body,note)=>open+'<h2>'+h+(n!=null?' <span class="mf-n">'+n+'</span>':'')+'</h2>'+(note?'<p class="note">'+note+'</p>':'')+body+'</section>';
function html(){const m=me();if(!m)return'<div class="card"><p class="note">Bitte anmelden – dann stehen hier deine Fahrten.</p></div>';
  const G=groups(MF.trips||[],tracks(),state(),Date.now());let h='<div class="mf-top"><button type="button" class="pri" data-mfck="">Cockpit ohne Plan</button><button type="button" class="sec" data-mfre="1">Aktualisieren</button><span class="note" role="status">'+esc(MF.msg||MF.err||(MF.busy&&!MF.trips?'Lade …':''))+'</span></div>';
  h+=sec('<section class="mf-sec" id="mf-heute">','Heute',G.heute.length+G.spontan.length,(G.heute.map(cardHeute).join('')||'<p class="note">Heute steht keine beobachtete Fahrt an.</p>')+G.spontan.map(cardSpontan).join(''));
  if(G.lauf.length)h+=sec('<section class="mf-sec" id="mf-lauf">','Läuft',G.lauf.length,G.lauf.map(cardLauf).join(''));
  h+=sec('<section class="mf-sec" id="mf-beob">','Beobachtet',G.beob.length,G.beob.map(cardBeob).join('')||'<p class="note">Keine. In einem Fahrreiter eine Fahrt rechnen, im Schritt «Entscheidung» Go wählen und «Fahrt beobachten» antippen.</p>',
    'Beobachtete Fahrten werden alle 12 Stunden mit dem neusten Wetter neu gerechnet. '+(MF.mail?'Bei einer wesentlichen Änderung kommt eine E-Mail (nicht mehr fahrbar oder wieder fahrbar, Landeort über 30 km verschoben, neue Luftraumwarnung), am Vorabend eine Erinnerung.':'')+' Am Fahrtag steht die Fahrt oben unter «Heute».');
  h+=sec('<section class="mf-sec" id="mf-gef">','Gefahren',G.gef.length,G.gef.map(cardGef).join('')||'<p class="note">Noch keine. Nach der Landung steht die Fahrt hier – mit Spur, Vergleich mit dem Plan und «Nachrechnen».</p>');
  h+='<details class="mf-more" id="mf-arch"'+(MF.open.arch?' open':'')+'><summary>Abgesagt und Archiv ('+G.arch.length+')</summary><p class="note">Archivierte Fahrten bleiben, bis du sie löschst. Abgesagte und vergangene verschwinden nach dem Fahrtag von selbst.</p>'+(G.arch.map(cardArch).join('')||'<p class="note">Leer.</p>')+'</details>';
  h+='<details class="mf-more" id="shr"'+(MF.open.shr?' open':'')+'><summary>Geteilte Fahrten'+(MF.shr?' ('+MF.shr.length+')':'')+'</summary><p class="note">Feste Momentaufnahmen, die du per Link geteilt hast. Sie laufen 3 Tage nach der Landung von selbst ab; «Zurückziehen» macht den Link sofort ungültig.</p>'+
    (MF.shr==null?'<p class="note">Lade …</p>':MF.shr.length?MF.shr.map(x=>'<div class="mf-card"><h3>'+esc(x.title)+'</h3><div class="note">Start '+esc(fDT(x.t0))+' · geteilt '+esc(fDT(x.made))+' · gültig bis '+esc(fDT(x.exp))+'</div><div class="mf-btns"><a href="share.html#'+esc(x.id)+'" target="_blank" rel="noopener">Ansehen</a><button type="button" class="sec" data-mfshrdel="'+esc(x.id)+'">Zurückziehen</button></div></div>').join(''):'<p class="note">Keine. In der App eine Fahrt rechnen, in der Detailansicht «Teilen» antippen.</p>')+'</details>';
  const pc=k=>k==null?'–':(k>=1?'+':'')+Math.round((k-1)*100)+' %';
  h+='<details class="mf-more" id="mf-nach"'+(MF.open.nach?' open':'')+'><summary>Nachgerechnete Fahrten'+(MF.nach?' ('+MF.nach.length+')':'')+'</summary><p class="note">Wird automatisch gespeichert, sobald du im Reiter «Nachrechnen» eigene Spuren auswertest. Gespeichert sind nur die Vergleichswerte, nicht die Spur.</p>'+
    (MF.nach&&MF.nach.length?'<div class="tw"><table><tr><th>Datum</th><th>Name</th><th>Fahrten</th><th>Windstärke echt gegen Prognose</th><th>Richtung</th><th>Windfehler</th></tr>'+MF.nach.map(x=>'<tr><td>'+esc(fDT(x.at))+'</td><td>'+esc(x.name)+'</td><td>'+(x.tracks||[]).length+'</td><td>'+pc(x.tot&&x.tot.k)+'</td><td>'+(x.tot&&x.tot.dd!=null?(x.tot.dd>0?'+':'')+x.tot.dd+'°':'–')+'</td><td>'+(x.tot&&x.tot.ve!=null?x.tot.ve+' km/h':'–')+'</td></tr>').join('')+'</table></div>':'<p class="note">Noch keine.</p>')+'</details>';
  h+='<details class="mf-more" id="mf-konto"'+(MF.open.konto?' open':'')+'><summary>Konto löschen</summary><p class="note">Löscht dein Konto mit allen gespeicherten Fahrten, Nachrechnungen, dem Protokoll und deinen Fehlerberichten. Das lässt sich nicht rückgängig machen. Ein laufender Tarif verfällt ohne Rückerstattung.</p><form id="mf-delf" class="row"><label style="margin:0">Passwort zur Bestätigung<input type="password" name="passwort" autocomplete="current-password" required></label><button type="submit" class="sec" style="margin:0;align-self:flex-end">Konto endgültig löschen</button></form></details>';
  return h}
function render(){paintTab();const el=document.getElementById('mf-main'),s=document.getElementById('t-fahrten');if(!el||!s||s.hidden)return;
  /* offene Klappteile und Karten merken – die Ansicht wird neu gezeichnet */
  el.querySelectorAll('details.mf-more').forEach(d=>{MF.open[d.id==='shr'?'shr':d.id.slice(3)]=d.open});const pw=el.querySelector('#mf-delf input');if(pw&&pw.value)return;
  el.innerHTML=html();const f=el.querySelector('#mf-delf');if(f)f.onsubmit=delAcct}
function paintTab(){const b=document.querySelector('#tabs button[data-tab="fahrten"]');if(!b)return;const n=MF.trips||tracks().length?count(groups(MF.trips||[],tracks(),state(),Date.now())):0,x=b.querySelector('.mf-badge');
  if(x){x.hidden=!n;x.textContent=n?String(n):''}b.title=n?(n===1?'Eine Fahrt heute oder laufend':n+' Fahrten heute oder laufend'):'Meine Fahrten'}
/* Startseite: «Heute HH:MM <Startplatz> → Cockpit starten» */
function bar(){if(!MF.trips)return'';const G=groups(MF.trips,tracks(),state(),Date.now());const r=G.lauf[0];if(r)return'<div class="mf-todaybar"><b>Läuft: '+esc(r.title)+'</b><button type="button" class="pri" data-mfopen="1">Cockpit öffnen</button></div>';
  const t=G.heute[0];if(!t)return'';return'<div class="mf-todaybar"><b>Heute '+esc(hm(t.t0,z(t)))+' '+esc(t.site&&t.site.n||'')+'</b><span class="note">'+esc(t.title)+'</span><button type="button" class="pri" data-mfck="'+esc(t.id)+'">→ Cockpit starten</button></div>'}
function paintBar(){document.querySelectorAll('[data-fltoday]').forEach(el=>{const h=bar();if(el.innerHTML!==h)el.innerHTML=h})}

/* meteoblue-Momentaufnahme (wxsnap.js, Einhängepunkt laut docs/wetterarchiv.md): beim Beobachten und beim Cockpit-Start die meteoblue-Zeilen ablegen,
   die die App für die Fahrtgruppe ohnehin geladen hat (BW.ST.fields[…].mbRows) – die Gruppe, deren Gitter dem Startplatz am nächsten liegt (höchstens 1°).
   Kein zusätzlicher Abruf; ohne mbRows oder ohne Berechtigung passiert nichts (BWSNAP antwortet 403 und hört auf). */
function mbSnap(id,t){try{const S=root.BWSNAP,F=root.BW&&root.BW.ST&&root.BW.ST.fields;if(!S||!S.save||!F||!id||!t||!t.site||!(t.t0<t.t1))return false;let best=null,bd=1e9;
    for(const k in F){const m=F[k]&&F[k].mbRows;if(!m||!m.lats||!m.lats.length||!m.lons||!m.lons.length||!m.rows)continue;const d=Math.hypot(m.lats[m.lats.length>>1]-t.site.lat,m.lons[m.lons.length>>1]-t.site.lon);if(d<bd){bd=d;best=m}}
    if(!best||bd>1)return false;S.save(id,{t0:t.t0,t1:t.t1,lats:best.lats,lons:best.lons,rows:best.rows});return true}catch(e){return false}}
/* ---------- Bedienung ---------- */
function planOf(t){const P=root.BWP;if(!P||!P.dec)return null;try{const vs=t.vers&&t.vers.length?t.vers:[],src=(vs.length&&vs[vs.length-1].path)||t.path;return src?P.dec(src):null}catch(e){return null}}
function cockpit(id){const c=C();if(!c||!c.start)return;if(!id){c.start({});return}const t=(MF.trips||[]).find(x=>x.id===id);if(!t){MF.msg='Fahrt nicht gefunden – bitte aktualisieren.';render();return}
  mbSnap(t.id,t);c.start({trip:t.id,title:t.title,site:t.site&&t.site.n||'',t0:t.t0,kind:t.kind,plan:planOf(t)});render();paintBar()}
async function action(b){const a=b.dataset.mfa,id=b.dataset.id;if(a==='del'&&!confirm('Diese Fahrt endgültig löschen?'))return;if(a==='cancel'&&b.dataset.on==='1'&&!confirm('Fahrt absagen? Die Überwachung wird ausgeschaltet.'))return;
  try{const j=await post('/api/trips',{action:a,id,on:b.dataset.on==='1'});MF.msg=j.ok?(j.deleted?'Gelöscht (Fahrtag vorbei).':a==='cancel'&&b.dataset.on==='1'?'Abgesagt.':'Gespeichert.'):(j.reason||'Fehler')}catch(e){MF.msg='Server nicht erreichbar'}load()}
async function delAcct(e){e.preventDefault();if(!confirm('Konto wirklich endgültig löschen?'))return;try{const j=await post('/api/auth/delete',{passwort:e.target.passwort.value});if(j.ok){alert('Dein Konto ist gelöscht.');location.href='/login.html'}else{MF.msg=j.reason||'Fehler';e.target.passwort.value='';render()}}catch(_){MF.msg='Server nicht erreichbar';render()}}
function showMap(k){const el=document.getElementById('mfm-'+k);if(!el)return;if(!el.hidden){el.hidden=true;return}el.hidden=false;const id=k.slice(1);
  const tr=tracks().find(x=>x&&(x.id===id||x.trip===id)),t=(MF.trips||[]).find(x=>x.id===id),plan=(t&&planOf(t))||(tr&&tr.plan)||null;
  try{const lines=[],marks=[],all=[];if(plan&&plan.length>1){lines.push({pts:plan,color:'#5b6b82',width:2.6,dash:[8,6],label:'Plan'});all.push(...plan);const e=plan[plan.length-1];marks.push({lat:e.lat,lon:e.lon,label:'Plan: Landung',color:'#8fa3b5',kind:'land'})}
    if(tr&&tr.pts&&tr.pts.length>1){lines.push({pts:tr.pts,color:'#cf2e22',width:3.6,label:'Gefahren'});all.push(...tr.pts);const e=tr.pts[tr.pts.length-1];marks.push({lat:tr.pts[0].lat,lon:tr.pts[0].lon,label:'Start',color:'#18864b'},{lat:e.lat,lon:e.lon,label:'Landung',color:'#c0392b',kind:'land'})}
    if(!all.length||!root.VMap){el.innerHTML='<p class="note">Keine Spur auf diesem Gerät.</p>';return}const M=new root.VMap(el,{eu:true});M.setOverlay({lines,marks},root.boundsOf(all,0.2,0.2),'mf'+k)}catch(e){el.innerHTML='<p class="note">Karte nicht darstellbar.</p>'}}
function gpx(id){const tr=tracks().find(x=>x&&x.id===id),Bc=B(),Wc=root.BW;if(!tr||!Bc||!Wc||!Wc.saveFile)return;const pts=tr.pts.map(p=>({lat:p.lat,lon:p.lon,t:p.t,alt:p.alt!=null?p.alt:0}));Wc.saveFile(Wc.gpxName('spur-'+String(tr.title||'fahrt').slice(0,40),tr.t0),Bc.gpx(tr.title||'Fahrt',pts),'application/gpx+xml',null)}
if(typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;
    const ck=t.closest('[data-mfck]');if(ck){e.preventDefault();cockpit(ck.dataset.mfck);return}
    if(t.closest('[data-mfopen]')){e.preventDefault();const c=C();if(c&&c.open)c.open('');return}
    const a=t.closest('[data-mfa]');if(a){action(a);return}
    if(t.closest('[data-mfre]')){MF.msg='';load();loadMore();return}
    const mp=t.closest('[data-mfmap]');if(mp){showMap(mp.dataset.mfmap);return}
    const g=t.closest('[data-mfgpx]');if(g){gpx(g.dataset.mfgpx);return}
    if(t.closest('[data-mfnach]')){const b=document.querySelector('#tabs button[data-tab="nach"]');if(b){b.hidden=false;b.click()}return}
    const sd=t.closest('[data-mfshrdel]');if(sd){if(!confirm('Link zurückziehen? Wer ihn hat, sieht die Fahrt danach nicht mehr.'))return;post('/api/share',{action:'del',id:sd.dataset.mfshrdel}).then(j=>{MF.msg=j.ok?'Zurückgezogen.':(j.reason||'Fehler');loadMore()}).catch(()=>{MF.msg='Server nicht erreichbar';render()});return}
    if(t.closest('[data-mfgo]')){const b=document.querySelector('#tabs button[data-tab="fahrten"]');if(b&&location.pathname==='/'){e.preventDefault();b.click()}}});
  /* nach dem Anmelden laden, dann alle 5 min; Ansicht und Zahl am Reiter jede halbe Minute (Zeit «läuft seit», Wechsel auf «Heute» um Mitternacht) */
  let tries=0;const boot=()=>{if(me()){load();loadMore();return}if(++tries<20)setTimeout(boot,1000)};setTimeout(boot,1500);
  setInterval(()=>{if(me()&&Date.now()-MF.at>5*60000)load()},60000);setInterval(()=>{render();paintBar()},30000);
  /* von aussen (alte Seite fahrten.html, E-Mail): #fahrten&… → Reiter öffnen, sobald die App steht */
  if(/^#fahrten/.test(location.hash||''))setTimeout(()=>{const b=document.querySelector('#tabs button[data-tab="fahrten"]');if(b)b.click()},1800)}
root.BWMF={mbSnap,stageOf,groups,count,bar,load,reload:()=>{MF.at=0;return load()},render,show:()=>{render();if(MF.shr==null)loadMore()},cockpit,MF,planOf};
})();
