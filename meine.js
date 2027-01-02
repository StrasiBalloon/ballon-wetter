/* Balloon Manager – Reiter «Favoriten» (Auftrag David 16.12.2026): der Fahrtag gehört hierher, nicht in die Planung.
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
const MF={del:null,trk:{},resent:{},trips:null,err:'',busy:false,shr:null,nach:null,msg:'',at:0,mail:false,maps:{},open:{}};
const post=async(u,b)=>{const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});return r.json()};
const C=()=>root.BWC,tracks=()=>{try{return C()&&C().tracks?C().tracks():[]}catch(e){return[]}},state=()=>{try{return C()&&C().state?C().state():{}}catch(e){return{}}};
async function load(){if(typeof fetch!=='function'||location.protocol==='file:')return;if(!me())return;if(MF.busy)return;MF.busy=true;
  try{const r=await fetch('/api/trips',{cache:'no-store'});const j=await r.json();if(j&&j.trips){MF.trips=j.trips;MF.mail=!!j.mail;MF.err=''}else MF.err=(j&&j.reason)||'Fahrten nicht geladen'}
  catch(e){MF.err='Server nicht erreichbar'}finally{MF.busy=false;MF.at=Date.now()}
  /* Spur einer gefahrenen Fahrt noch nicht im Konto (z. B. ohne Netz gelandet): jetzt nachreichen – nichts geht verloren */
  try{const c=C();if(MF.trips&&c&&c.flown)for(const tr of tracks()){if(!tr||!tr.trip||MF.resent[tr.id])continue;const t=MF.trips.find(x=>x.id===tr.trip);if(t&&!(t.flown&&t.flown.trk)){MF.resent[tr.id]=1;c.flown(tr)}}}catch(e){}
  render();paintBar()}
async function loadMore(){try{const j=await(await fetch('/api/share',{cache:'no-store'})).json();MF.shr=j&&j.list||[]}catch(e){MF.shr=null}
  try{const n=await(await fetch('/api/nach',{cache:'no-store'})).json();MF.nach=n&&n.list||[]}catch(e){MF.nach=null}render()}

/* ---------- Anzeige ---------- */
const z=t=>zoneOf(t),hm=(ts,tz)=>{const b=B();try{return b&&b.zhm?b.zhm(ts,tz):new Date(ts).toTimeString().slice(0,5)}catch(e){return''}};
const fDT=(ts,tz)=>{const b=B();try{return b&&b.zfmt?b.zfmt(ts,{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'},tz):new Date(ts).toLocaleString('de-CH')}catch(e){return new Date(ts).toLocaleString('de-CH')}};
const hmm=m=>{m=Math.round(m);return Math.floor(m/60)+':'+String(m%60).padStart(2,'0')+' h'};
const LC=['#18864b','#e0a800','#cf2e22'],lvOf=s=>!s||!s.ok?2:Math.min(2,s.lv||0),dot=l=>'<span class="mf-dot" style="background:'+LC[l]+'"></span>';
const word=s=>lvOf(s)===2?'nicht fahrbar':s&&s.nd&&s.nd.length?'Daten fehlen':lvOf(s)===1?'fahrbar mit Vorbehalt':'fahrbar';
const sumTxt=s=>dot(lvOf(s))+'<b>'+word(s)+'</b>'+(s&&s.ok?' · '+s.dist+' km · '+hmm(s.dur)+' · bis '+s.maxAlt+' m':'');
const KIND={alpen:'Alpenüberquerung',weit:'Weitfahrt',eco:'Eco Flight',gas:'Gasballon',region:'Standardfahrt'};
/* Ansehen (eigene Ansicht im Reiter, Adresse #fahrten&f=<id>) und Löschen mit Rückfrage auf der Seite (zweiter Tipp «Ja, löschen», kein Browser-Dialog) */
const vbtn=id=>'<a class="mf-vbtn" href="#fahrten&f='+esc(id)+'" data-mfview="'+esc(id)+'">Ansehen</a>';
const runHint='<span class="note mf-runhint">Läuft – zum Löschen zuerst im Cockpit «Fahrt beenden».</span>';
function dbtn(k,lab){if(MF.del===k)return'<span class="mf-delq" role="group"><b>Wirklich löschen?</b> <span class="note">Plan, Spur, Kurzwerte, Wetterstand und Teilen-Link dieser Fahrt sind dann weg.</span><button type="button" class="mf-delyes" data-mfdelok="'+esc(k)+'">Ja, löschen</button><button type="button" class="sec" data-mfdelno="1">Abbrechen</button></span>';
  return'<button type="button" class="sec mf-delb" data-mfdel="'+esc(k)+'">'+(lab||'Löschen')+'</button>'}
const act=(a,t,on,lab,cls)=>'<button type="button" class="'+(cls||'sec')+'" data-mfa="'+a+'" data-id="'+esc(t.id)+'"'+(on!=null?' data-on="'+(on?1:0)+'"':'')+'>'+lab+'</button>';
/* Abweichung zum Plan: gespeicherte Fassung gegen die neuste (gleiche Ampel wie in der Fahrtansicht) */
function devTxt(t){const T=root.BWTRIP,vs=t.vers&&t.vers.length?t.vers:null;if(!T||!T.compare||!vs||vs.length<2)return'<span class="note">Noch keine Neuberechnung.</span>';
  const c=T.compare(vs[0].sum,vs[vs.length-1].sum),bad=c.rows.filter(r=>r.l>0).map(r=>r.n+' '+r.d);
  return dot(c.all)+'<b>Abweichung zum Plan: '+(c.all===2?'deutlich':c.all===1?'spürbar':'gering')+'</b>'+(bad.length?' · '+esc(bad.slice(0,3).join(' · ')):'')}
/* Go gegen die Systemempfehlung (beim Beobachten gespeichert) */
const decTxt=t=>t&&t.dec&&t.dec.v==='go'?'<div class="box l'+(t.dec.lv===2?2:1)+' mf-dec"><b>'+(t.dec.lv===2?'Go gegen die Systemempfehlung «No-Go»':'Go trotz Vorbehalt')+'</b>'+(t.dec.why&&t.dec.why.length?' – '+esc(t.dec.why.join(' · ')):'')+'</div>':'';
function cardHeute(t){const tz=z(t);return'<div class="mf-card mf-today" data-mftrip="'+esc(t.id)+'" data-mfcard="'+esc(t.id)+'"><h3>Heute '+esc(hm(t.t0,tz))+' · '+esc(t.site&&t.site.n||'')+'</h3><div class="note">'+esc(t.title)+' · '+esc((t.kind==='alpen'&&t.set&&t.set.A&&t.set.A.geb==='pyrenaeen'?'Pyrenäenüberquerung':KIND[t.kind])||'')+'</div><div>'+sumTxt(t.sum)+'</div>'+decTxt(t)+
  '<div class="mf-btns"><button type="button" class="pri mf-go" data-mfck="'+esc(t.id)+'">Cockpit starten</button>'+vbtn(t.id)+'<a href="/#trip='+esc(t.id)+'">Briefing und Stand</a>'+act('cancel',t,1,'Absagen')+dbtn('trip:'+t.id)+'</div>'+
  '<div class="note">Das Cockpit zeichnet die Fahrt auf – die Aufzeichnung beginnt von selbst beim Abheben.</div></div>'}
function cardLauf(t){const st=state();return'<div class="mf-card mf-run"><h3>'+esc(t.title)+'</h3><div><b style="color:#cf2e22">'+(st.rec?'● Aufzeichnung läuft':'Cockpit bereit – Aufzeichnung beginnt beim Abheben')+'</b>'+(st.rec&&st.t0?' · seit '+esc(hm(st.t0,z(t))):'')+(st.live?' · live':'')+'</div><div class="mf-btns"><button type="button" class="pri" data-mfopen="1">Cockpit öffnen</button>'+vbtn(t.id)+runHint+'</div></div>'}
function cardBeob(t){const tz=z(t);return'<div class="mf-card" data-mfcard="'+esc(t.id)+'"><h3>'+esc(t.title)+'</h3><div>'+sumTxt(t.sum)+'</div><div>'+devTxt(t)+'</div>'+decTxt(t)+
  '<div class="note">Start '+esc(fDT(t.t0,tz))+' · gespeichert '+esc(fDT(t.created,tz))+(t.last?' · letzter Stand '+esc(fDT(t.last,tz)):' · noch nicht neu gerechnet')+(t.note?' · '+esc(t.note):'')+(t.watch?'':' · Überwachung aus')+'</div>'+
  (t.hist&&t.hist.length?'<ul class="mf-hist">'+t.hist.slice(-3).reverse().map(h=>'<li>'+esc(fDT(h.at,tz))+': '+h.ch.map(esc).join(' · ')+'</li>').join('')+'</ul>':'')+
  '<div class="mf-btns">'+vbtn(t.id)+'<a href="/#trip='+esc(t.id)+'">Jetzt neu rechnen</a>'+act('watch',t,!t.watch,t.watch?'Überwachung aus':'Überwachung ein')+act('cancel',t,1,'Absagen')+act('archive',t,1,'Ins Archiv')+dbtn('trip:'+t.id)+'</div></div>'}
function trackOf(id){return tracks().find(x=>x&&x.trip===id)||null}
function cardGef(x){const t=x.tr?null:x,tr=x.tr||trackOf(x.id),f=t&&t.flown,tz=t?z(t):null,s=t&&t.sum;const t0=f?f.t0:tr?tr.t0:x.t0,t1=f?f.t1:tr?tr.t1:null,dist=f?f.dist:tr?tr.dist:null,mx=f?f.maxAlt:tr?tr.maxAlt:null,dev=f&&f.dev!=null?f.dev:tr&&tr.dev!=null?tr.dev:null;
  const k='g'+esc(t?t.id:tr&&tr.id);
  let cmp='';if(s&&s.ok){const p=a=>a==null?'–':a;cmp='<div class="note">Plan: '+s.dist+' km · '+hmm(s.dur)+' · bis '+s.maxAlt+' m &nbsp;→&nbsp; gefahren: '+p(dist!=null?Math.round(dist*10)/10:null)+' km'+(t1?' · '+hmm((t1-t0)/60000):'')+(mx!=null?' · bis '+mx+' m':'')+'</div>'}
  const vid=t?t.id:'L'+(tr&&tr.id);return'<div class="mf-card" data-mfcard="'+esc(vid)+'"><h3>'+esc(t?t.title:x.title||'Fahrt ohne Plan')+'</h3><div><b>Gefahren</b> '+esc(fDT(t0,tz))+(t1?'–'+esc(hm(t1,tz)):'')+(dist!=null?' · '+(Math.round(dist*10)/10)+' km':'')+(mx!=null?' · bis '+mx+' m':'')+(t?'':' · ohne Plan')+'</div>'+
    (dev!=null?'<div>'+dot(dev>30?2:dev>10?1:0)+'Landung '+dev+' km vom geplanten Landeort</div>':'')+cmp+
    '<div class="mf-btns">'+vbtn(vid)+(tr?'<button type="button" data-mfmap="'+k+'">Spur und Plan zeigen</button><button type="button" data-mfgpx="'+esc(tr.id)+'">GPX</button>':'<span class="note">Spur liegt auf dem Gerät, das aufgezeichnet hat.</span>')+
    '<button type="button" data-mfnach="1">Nachrechnen</button>'+(t?dbtn('trip:'+t.id):tr?dbtn('trk:'+tr.id):'')+'</div><div class="mf-map" id="mfm-'+k+'" hidden></div></div>'}
function cardArch(t){const tz=z(t);return'<div class="mf-card" data-mfcard="'+esc(t.id)+'"><h3>'+esc(t.title)+'</h3><div class="note">'+(t.cancel?'<b>Abgesagt</b> · ':t.arch?'Archiv · ':'Fahrtag vorbei, nicht gefahren · ')+'Start '+esc(fDT(t.t0,tz))+'</div><div>'+sumTxt(t.sum)+'</div>'+
  '<div class="mf-btns">'+vbtn(t.id)+'<a href="/#trip='+esc(t.id)+'">Stand und Vergleich</a>'+(t.cancel?act('cancel',t,0,'Doch fahren'):'')+(t.arch?act('archive',t,0,'Aus dem Archiv'):act('archive',t,1,'Ins Archiv'))+dbtn('trip:'+t.id)+'</div></div>'}
function cardSpontan(x){if(x.run)return'<div class="mf-card mf-run"><h3>Spontanfahrt (ohne Plan)</h3><div><b style="color:#cf2e22">'+(x.rec?'● Aufzeichnung läuft':'Cockpit bereit – Aufzeichnung beginnt beim Abheben')+'</b></div><div class="mf-btns"><button type="button" class="pri" data-mfopen="1">Cockpit öffnen</button>'+runHint+'</div></div>';
  const tr=x.tr;return'<div class="mf-card" data-mfcard="L'+esc(tr.id)+'"><h3>Spontanfahrt '+esc(hm(tr.t0))+'–'+esc(hm(tr.t1))+'</h3><div>'+(Math.round(tr.dist*10)/10)+' km'+(tr.maxAlt!=null?' · bis '+tr.maxAlt+' m':'')+' · ohne Plan</div><div class="mf-btns">'+vbtn('L'+tr.id)+'<button type="button" data-mfmap="g'+esc(tr.id)+'">Spur zeigen</button><button type="button" data-mfgpx="'+esc(tr.id)+'">GPX</button><button type="button" data-mfnach="1">Nachrechnen</button>'+dbtn('trk:'+tr.id)+'</div><div class="mf-map" id="mfm-g'+esc(tr.id)+'" hidden></div></div>'}
const sec=(open,h,n,body,note)=>open+'<h2>'+h+(n!=null?' <span class="mf-n">'+n+'</span>':'')+'</h2>'+(note?'<p class="note">'+note+'</p>':'')+body+'</section>';
function html(){const m=me();if(!m)return'<div class="card"><p class="note">Bitte anmelden – dann stehen hier deine Fahrten.</p></div>';
  const G=groups(MF.trips||[],tracks(),state(),Date.now());let h='<div class="mf-top"><button type="button" class="pri" data-mfck="">Cockpit ohne Plan</button><button type="button" class="sec" data-mfre="1">Aktualisieren</button><span class="note" role="status">'+esc(MF.msg||MF.err||(MF.busy&&!MF.trips?'Lade …':''))+'</span></div>';
  /* Reihenfolge (David 31.12.2026, Reiter heisst jetzt «Favoriten»): was heute ansteht oder läuft zuoberst, dann die Favoriten-Startplätze, dann Beobachtet, Gefahren und der Rest.
     Steht heute nichts an, rückt «Heute» mit seinem Hinweis hinter die Startplätze. */
  const heute=sec('<section class="mf-sec" id="mf-heute">','Heute',G.heute.length+G.spontan.length,(G.heute.map(cardHeute).join('')||'<p class="note">Heute steht keine beobachtete Fahrt an.</p>')+G.spontan.map(cardSpontan).join('')),
    lauf=G.lauf.length?sec('<section class="mf-sec" id="mf-lauf">','Läuft',G.lauf.length,G.lauf.map(cardLauf).join('')):'',now=G.heute.length+G.spontan.length>0;
  let fav='';try{fav=root.BW&&root.BW.favHtml?root.BW.favHtml():''}catch(e){}
  const favS=fav?sec('<section class="mf-sec" id="mf-fav">','Startplätze',null,fav):'';
  h+=(now?heute:'')+lauf+favS+(now?'':heute);
  h+=sec('<section class="mf-sec" id="mf-beob">','Beobachtet',G.beob.length,G.beob.map(cardBeob).join('')||'<p class="note">Keine. In einem Fahrreiter eine Fahrt rechnen, im Schritt «Entscheidung» Go wählen und «Fahrt beobachten» antippen.</p>',
    'Beobachtete Fahrten werden alle 12 Stunden mit dem neusten Wetter neu gerechnet. '+(MF.mail?'Bei einer wesentlichen Änderung kommt eine E-Mail (nicht mehr fahrbar oder wieder fahrbar, Landeort über 30 km verschoben, neue Luftraumwarnung), am Vorabend eine Erinnerung.':'')+' Am Fahrtag steht die Fahrt oben unter «Heute».');
  h+=sec('<section class="mf-sec" id="mf-gef">','Gefahren',G.gef.length,G.gef.map(cardGef).join('')||'<p class="note">Noch keine. Nach der Landung steht die Fahrt hier – mit Spur, Vergleich mit dem Plan und «Nachrechnen».</p>');
  h+='<details class="mf-more" id="mf-arch"'+(MF.open.arch?' open':'')+'><summary>Abgesagt und Archiv ('+G.arch.length+')</summary><p class="note">Archivierte Fahrten bleiben, bis du sie löschst. Abgesagte und vergangene verschwinden nach dem Fahrtag von selbst.</p>'+(G.arch.map(cardArch).join('')||'<p class="note">Leer.</p>')+'</details>';
  h+='<details class="mf-more" id="shr"'+(MF.open.shr?' open':'')+'><summary>Geteilte Fahrten'+(MF.shr?' ('+MF.shr.length+')':'')+'</summary><p class="note">Feste Momentaufnahmen, die du per Link geteilt hast. Sie laufen 3 Tage nach der Landung von selbst ab; «Zurückziehen» macht den Link sofort ungültig.</p>'+
    (MF.shr==null?'<p class="note">Lade …</p>':MF.shr.length?MF.shr.map(x=>'<div class="mf-card" data-mfcard="S'+esc(x.id)+'"><h3>'+esc(x.title)+'</h3><div class="note">Start '+esc(fDT(x.t0))+' · geteilt '+esc(fDT(x.made))+' · gültig bis '+esc(fDT(x.exp))+'</div><div class="mf-btns">'+vbtn('S'+x.id)+'<a href="share.html#'+esc(x.id)+'" target="_blank" rel="noopener">Wie die Empfänger sie sehen</a>'+dbtn('shr:'+x.id,'Zurückziehen und löschen')+'</div></div>').join(''):'<p class="note">Keine. In der App eine Fahrt rechnen, in der Detailansicht «Teilen» antippen.</p>')+'</details>';
  const pc=k=>k==null?'–':(k>=1?'+':'')+Math.round((k-1)*100)+' %';
  h+='<details class="mf-more" id="mf-nach"'+(MF.open.nach?' open':'')+'><summary>Nachgerechnete Fahrten'+(MF.nach?' ('+MF.nach.length+')':'')+'</summary><p class="note">Wird automatisch gespeichert, sobald du im Reiter «Nachrechnen» eigene Spuren auswertest. Gespeichert sind nur die Vergleichswerte, nicht die Spur.</p>'+
    (MF.nach&&MF.nach.length?MF.nach.map(x=>'<div class="mf-card" data-mfcard="N'+esc(x.id)+'"><h3>'+esc(x.name||'Nachrechnung')+'</h3><div class="note">'+esc(fDT(x.at))+' · '+(x.tracks||[]).length+((x.tracks||[]).length===1?' Fahrt':' Fahrten')+' · Windstärke echt gegen Prognose '+pc(x.tot&&x.tot.k)+' · Richtung '+(x.tot&&x.tot.dd!=null?(x.tot.dd>0?'+':'')+x.tot.dd+'°':'–')+' · Windfehler '+(x.tot&&x.tot.ve!=null?x.tot.ve+' km/h':'–')+'</div><div class="mf-btns">'+vbtn('N'+x.id)+dbtn('nach:'+x.id)+'</div></div>').join(''):'<p class="note">Noch keine.</p>')+'</details>';
  h+='<details class="mf-more" id="mf-konto"'+(MF.open.konto?' open':'')+'><summary>Konto löschen</summary><p class="note">Löscht dein Konto mit allen gespeicherten Fahrten, Nachrechnungen, dem Protokoll und deinen Fehlerberichten. Das lässt sich nicht rückgängig machen. Ein laufender Tarif verfällt ohne Rückerstattung.</p><form id="mf-delf" class="row"><label style="margin:0">Passwort zur Bestätigung<input type="password" name="passwort" autocomplete="current-password" required></label><button type="submit" class="sec" style="margin:0;align-self:flex-end">Konto endgültig löschen</button></form></details>';
  return h}
function render(){paintTab();const el=document.getElementById('mf-main'),s=document.getElementById('t-fahrten');if(!el||!s||s.hidden)return;
  /* Formular «Startplatz hinzufügen/ändern» ist offen (Suche, Karte zum Wählen): nicht im Halbminutentakt neu zeichnen – nur, wenn die Verwaltung selbst es verlangt (force) */
  if(arguments[0]!==true&&el.querySelector('#ps-form:not([hidden])'))return;
  /* offene Klappteile und Karten merken – die Ansicht wird neu gezeichnet */
  el.querySelectorAll('details.mf-more').forEach(d=>{MF.open[d.id==='shr'?'shr':d.id.slice(3)]=d.open});const pw=el.querySelector('#mf-delf input');if(pw&&pw.value)return;
  const vid=viewId();if(vid){const k='v|'+vid+'|'+MF.del+'|'+(MF.trips?MF.trips.length:'-')+'|'+(MF.trk[vid]===undefined?'?':'!')+'|'+(MF.nach?1:0)+(MF.shr?1:0);if(el.dataset.k===k)return;el.dataset.k=k;el.innerHTML=viewHtml(vid);viewMap(vid);try{window.scrollTo(0,0)}catch(e){}return}
  el.dataset.k='';el.innerHTML=html();const f=el.querySelector('#mf-delf');if(f)f.onsubmit=delAcct;
  try{root.BWPS&&root.BWPS.draw()}catch(e){}/* Liste der Startplätze (profil-sites.js) */}
function paintTab(){const b=document.querySelector('#tabs button[data-tab="fahrten"]');if(!b)return;const n=MF.trips||tracks().length?count(groups(MF.trips||[],tracks(),state(),Date.now())):0,x=b.querySelector('.mf-badge');
  if(x){x.hidden=!n;x.textContent=n?String(n):''}b.title=n?(n===1?'Eine Fahrt heute oder laufend':n+' Fahrten heute oder laufend'):'Favoriten'}
/* Startseite: «Heute HH:MM <Startplatz> → Cockpit starten» */
function bar(){if(!MF.trips)return'';const G=groups(MF.trips,tracks(),state(),Date.now());const r=G.lauf[0];if(r)return'<div class="mf-todaybar"><b>Läuft: '+esc(r.title)+'</b><button type="button" class="pri" data-mfopen="1">Cockpit öffnen</button></div>';
  const t=G.heute[0];if(!t)return'';return'<div class="mf-todaybar"><b>Heute '+esc(hm(t.t0,z(t)))+' '+esc(t.site&&t.site.n||'')+'</b><span class="note">'+esc(t.title)+'</span><button type="button" class="pri" data-mfck="'+esc(t.id)+'">→ Cockpit starten</button></div>'}
function paintBar(){document.querySelectorAll('[data-fltoday]').forEach(el=>{const h=bar();if(el.innerHTML!==h)el.innerHTML=h})}

/* ---------- Ansicht einer Fahrt im Reiter (#fahrten&f=<id>): Karte mit Plan und gefahrener Spur, Eckdaten, Plan gegen Ist, Wetter- und Modellstand, GPX/KML, Nachrechnen.
   id: gespeicherte Fahrt (Hex), L<id> = Spur nur auf diesem Gerät, N<id> = Nachrechnung, S<id> = geteilte Fahrt ---------- */
const viewId=()=>{const m=/^#fahrten&f=([\w-]+)/.exec((typeof location!=='undefined'&&location.hash)||'');return m?m[1]:null};
const fNum=(v,n)=>v==null||!isFinite(v)?'–':(+v).toLocaleString('de-CH',{maximumFractionDigits:n||0});
const ll=p=>p?(+p.lat).toFixed(3)+'°N '+(+p.lon).toFixed(3)+'°E':'–';
const place=p=>{try{return p&&root.BWF&&root.BWF.placeTxt?String(root.BWF.placeTxt(p.lat,p.lon)||''):''}catch(e){return''}};
function ballOf(t){const S=t.set||{},id=t.kind==='gas'?S.gas&&S.gas.ball:t.kind==='eco'?S.eco&&S.eco.ball:S.lift&&S.lift.ball;if(!id)return'';try{const W=root.BW,b=W&&W.ballOf?W.ballOf(id):null;return b&&b.id===id&&W.ballLbl?W.ballLbl(b):String(id)}catch(e){return String(id)}}
/* Spur zur Fahrt: zuerst dieses Gerät, sonst aus dem Konto (einmal laden) */
function trkOf(id){const L=trackOf(id);if(L&&L.pts&&L.pts.length>1)return L.pts;const v=MF.trk[id];if(v===undefined){MF.trk[id]=null;fetch('/api/trips?trk='+encodeURIComponent(id),{cache:'no-store'}).then(r=>r.json()).then(j=>{MF.trk[id]=j&&j.trk&&C()&&C().decTrk?C().decTrk(j.trk):[];render()}).catch(()=>{MF.trk[id]=[];render()});return null}return v&&v.length>1?v:null}
const statsOf=p=>{if(!p||p.length<2)return null;let d=0,mx=null;for(let i=0;i<p.length;i++){if(i){const b=B();d+=b&&b.dist?b.dist(p[i-1].lat,p[i-1].lon,p[i].lat,p[i].lon):0}if(p[i].alt!=null)mx=mx==null?p[i].alt:Math.max(mx,p[i].alt)}return{t0:p[0].t,t1:p[p.length-1].t,dist:d,maxAlt:mx,end:p[p.length-1],start:p[0]}};
function vHead(back,title,sub){return'<div class="mf-vw"><div class="mf-top"><button type="button" class="sec" data-mfback="1">← Favoriten</button><span class="note">'+esc(back||'')+'</span></div><h2 class="mf-vt">'+esc(title)+'</h2>'+(sub?'<div class="note">'+sub+'</div>':'')}
const row=(n,a,b,c)=>'<tr><th>'+n+'</th><td>'+a+'</td>'+(b!==undefined?'<td>'+b+'</td>':'')+(c!==undefined?'<td>'+c+'</td>':'')+'</tr>';
const STN={heute:'Heute',lauf:'Läuft',beob:'Beobachtet',gef:'Gefahren',arch:'Abgesagt/Archiv'};
function viewHtml(id){
  if(id[0]==='N'){const x=(MF.nach||[]).find(q=>q.id===id.slice(1));if(!x)return vHead('','Nachrechnung',MF.nach?'Nicht gefunden – gelöscht?':'Lade …')+'</div>';const pc=k=>k==null?'–':(k>=1?'+':'')+Math.round((k-1)*100)+' %';
    return vHead('Nachgerechnet',x.name||'Nachrechnung',esc(fDT(x.at))+' · Modell '+esc(x.model||'–'))+'<h3>Ergebnis</h3><table class="mf-tab">'+row('Fahrten',String((x.tracks||[]).length))+row('Windstärke echt gegen Prognose',pc(x.tot&&x.tot.k))+row('Richtung',x.tot&&x.tot.dd!=null?(x.tot.dd>0?'+':'')+x.tot.dd+'°':'–')+row('Windfehler',x.tot&&x.tot.ve!=null?x.tot.ve+' km/h':'–')+'</table>'+
      ((x.tracks||[]).length?'<h3>Spuren</h3><table class="mf-tab"><tr><th>Start</th><th>Ende</th><th>Strecke</th><th>Abschnitte</th></tr>'+x.tracks.map(r=>'<tr><td>'+esc(fDT(r.t0))+'</td><td>'+esc(fDT(r.t1))+'</td><td>'+fNum(r.dist,1)+' km</td><td>'+(r.n||0)+'</td></tr>').join('')+'</table>':'')+
      '<p class="note">Gespeichert sind nur Vergleichswerte, nicht die Spur.</p><div class="mf-btns"><button type="button" data-mfnach="1">Nachrechnen öffnen</button>'+dbtn('nach:'+x.id)+'</div></div>'}
  if(id[0]==='S'){const x=(MF.shr||[]).find(q=>q.id===id.slice(1));if(!x)return vHead('','Geteilte Fahrt',MF.shr?'Nicht gefunden – zurückgezogen?':'Lade …')+'</div>';
    return vHead('Geteilt',x.title,'Start '+esc(fDT(x.t0))+' · geteilt '+esc(fDT(x.made))+' · gültig bis '+esc(fDT(x.exp)))+'<p class="note">Feste Momentaufnahme der Rechnung zum Zeitpunkt des Teilens.</p><div class="mf-btns"><a href="share.html#'+esc(x.id)+'" target="_blank" rel="noopener">Momentaufnahme öffnen</a>'+dbtn('shr:'+x.id,'Zurückziehen und löschen')+'</div></div>'}
  if(id[0]==='L'){const tr=tracks().find(q=>q.id===id.slice(1));if(!tr)return vHead('','Spur','Nicht mehr auf diesem Gerät.')+'</div>';const st=statsOf(tr.pts);
    return vHead('Gefahren · ohne Plan',tr.title||'Fahrt ohne Plan','Aufgezeichnet auf diesem Gerät')+'<div class="mf-vmap" id="mfv-map"></div><h3>Eckdaten</h3><table class="mf-tab">'+row('Start',esc(fDT(tr.t0))+' · '+esc(place(st&&st.start)||ll(st&&st.start)))+row('Landung',esc(fDT(tr.t1))+' · '+esc(place(st&&st.end)||ll(st&&st.end)))+row('Dauer',hmm((tr.t1-tr.t0)/60000))+row('Strecke',fNum(tr.dist,1)+' km')+row('Grösste Höhe',tr.maxAlt!=null?fNum(tr.maxAlt)+' m':'–')+'</table>'+
      '<div class="mf-btns"><button type="button" data-mfvx="gpx">GPX</button><button type="button" data-mfvx="kml">KML</button><button type="button" data-mfnach="1">Nachrechnen</button>'+dbtn('trk:'+tr.id)+'</div></div>'}
  const t=(MF.trips||[]).find(q=>q.id===id);if(!t)return vHead('','Fahrt',MF.trips?'Nicht gefunden – gelöscht?':'Lade …')+'</div>';
  const tz=z(t),stg=stageOf(t,Date.now(),{run:(state().rec||state().arm)?state().trip:null,flown:new Set(tracks().filter(x=>x.trip).map(x=>x.trip))}),plan=planOf(t)||[],pe=plan.length?plan[plan.length-1]:null,sm=t.sum||{},f=t.flown,tp=trkOf(t.id),ts=statsOf(tp);
  const run=stg==='lauf',flew=!!(f||ts);
  let h=vHead(STN[stg]||'',t.title,esc((t.kind==='alpen'&&t.set&&t.set.A&&t.set.A.geb==='pyrenaeen'?'Pyrenäenüberquerung':KIND[t.kind])||'')+(t.site&&t.site.n?' · ab '+esc(t.site.n):'')+(t.cancel?' · <b>abgesagt</b>':''))+'<div class="mf-vmap" id="mfv-map"></div><div class="note">Grau gestrichelt = Plan'+(flew?', rot = gefahrene Spur':'')+(flew&&!ts&&MF.trk[t.id]===null?' (Spur wird geladen …)':'')+(flew&&!ts&&MF.trk[t.id]&&!MF.trk[t.id].length?' (keine Spur gespeichert – nur Kurzwerte)':'')+'</div>';
  const g0=f?f.t0:ts&&ts.t0,g1=f?f.t1:ts&&ts.t1,gd=f?f.dist:ts&&ts.dist,gm=f?f.maxAlt:ts&&ts.maxAlt,ge=f&&f.end||ts&&ts.end,dev=f&&f.dev!=null?f.dev:null;
  h+='<h3>Eckdaten</h3><table class="mf-tab">'+row('Startplatz',esc(t.site&&t.site.n||'–'))+row('Ballon',esc(ballOf(t)||'–'))+row('Start',esc(flew&&g0?fDT(g0,tz)+' (gefahren)':fDT(t.t0,tz)+' (geplant)'))+
    row('Landung',esc(flew&&ge?(g1?fDT(g1,tz)+' · ':'')+(place(ge)||ll(ge))+' (gefahren)':(pe?fDT(pe.t||t.t1,tz)+' · '+(place(pe)||ll(pe)):'–')+' (geplant)'))+
    row('Dauer',flew&&g0&&g1?hmm((g1-g0)/60000):sm.ok?hmm(sm.dur):'–')+row('Strecke',flew&&gd!=null?fNum(gd,1)+' km':sm.ok?sm.dist+' km':'–')+row('Grösste Höhe',flew&&gm!=null?fNum(gm)+' m':sm.ok?sm.maxAlt+' m':'–')+row('Ampel (Plan)',sumTxt(sm))+'</table>'+decTxt(t);
  h+='<h3>Plan gegen Ist</h3>'+(flew?'<table class="mf-tab"><tr><th></th><th>Plan</th><th>Gefahren</th></tr>'+row('Start',esc(fDT(t.t0,tz)),g0?esc(fDT(g0,tz)):'–')+row('Dauer',sm.ok?hmm(sm.dur):'–',g0&&g1?hmm((g1-g0)/60000):'–')+row('Strecke',sm.ok?sm.dist+' km':'–',gd!=null?fNum(gd,1)+' km':'–')+row('Grösste Höhe',sm.ok?sm.maxAlt+' m':'–',gm!=null?fNum(gm)+' m':'–')+
      row('Landeort',pe?esc(place(pe)||ll(pe)):'–',ge?esc(place(ge)||ll(ge))+(dev!=null?' · '+dot(dev>30?2:dev>10?1:0)+fNum(dev,1)+' km vom Plan':''):'–')+'</table>':'<p class="note">Noch nicht gefahren.</p>');
  const T=root.BWTRIP,vs=t.vers&&t.vers.length?t.vers:[{at:t.created,sum:t.sum,by:'save'}],v1=vs[vs.length-1];
  h+='<h3>Wetter- und Modellstand</h3><div class="note">Geplant am '+esc(fDT(t.created,tz))+(t.last?' · zuletzt neu gerechnet '+esc(fDT(t.last,tz)):'')+' · '+vs.length+(vs.length===1?' Fassung':' Fassungen')+'</div>'+(T&&T.whyHtml?T.whyHtml(vs[0],v1,vs.length<2):'')+'<div>'+devTxt(t)+'</div>';
  h+='<div class="mf-btns">'+(stg==='heute'?'<button type="button" class="pri" data-mfck="'+esc(t.id)+'">Cockpit starten</button>':'')+'<button type="button" data-mfvx="gpx">GPX</button><button type="button" data-mfvx="kml">KML</button>'+(flew?'<button type="button" data-mfnach="1">Nachrechnen</button>':'<a href="/#trip='+esc(t.id)+'">Mit aktuellem Wetter neu rechnen</a>')+''+(run?runHint:dbtn('trip:'+t.id))+'</div></div>';
  return h}
function viewMap(id){const el=document.getElementById('mfv-map');if(!el||!root.VMap)return;let plan=null,tp=null;
  if(id[0]==='L'){const tr=tracks().find(q=>q.id===id.slice(1));tp=tr&&tr.pts;plan=tr&&tr.plan}else{const t=(MF.trips||[]).find(q=>q.id===id);if(!t)return;plan=planOf(t);tp=trkOf(id)}
  const lines=[],marks=[],all=[];if(plan&&plan.length>1){lines.push({pts:plan,color:'#5b6b82',width:2.6,dash:[8,6],label:'Plan'});all.push(...plan);const e=plan[plan.length-1];marks.push({lat:plan[0].lat,lon:plan[0].lon,label:'Start',color:'#18864b'},{lat:e.lat,lon:e.lon,label:'Plan: Landung',color:'#8fa3b5',kind:'land'})}
  if(tp&&tp.length>1){lines.push({pts:tp,color:'#cf2e22',width:3.6,label:'Gefahren'});all.push(...tp);const e=tp[tp.length-1];marks.push({lat:e.lat,lon:e.lon,label:'Landung',color:'#c0392b',kind:'land'})}
  if(!all.length){el.innerHTML='<p class="note">Kein Weg gespeichert.</p>';return}try{const M=new root.VMap(el,{eu:true});M.setOverlay({lines,marks},root.boundsOf(all,0.2,0.2),'mfv'+id)}catch(e){el.innerHTML='<p class="note">Karte nicht darstellbar.</p>'}}
/* GPX/KML der Ansicht: gefahrene Spur, sonst der Plan */
function kml(name,P){const e=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));return'<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>'+e(name)+'</name><Placemark><name>'+e(name)+'</name><LineString><altitudeMode>absolute</altitudeMode><coordinates>'+P.map(p=>(+p.lon).toFixed(6)+','+(+p.lat).toFixed(6)+','+Math.round(p.alt||0)).join(' ')+'</coordinates></LineString></Placemark></Document></kml>'}
function viewFile(kind){const id=viewId();if(!id)return;let P=null,name='Fahrt';if(id[0]==='L'){const tr=tracks().find(q=>q.id===id.slice(1));P=tr&&tr.pts;name=tr&&tr.title||name}else{const t=(MF.trips||[]).find(q=>q.id===id);if(!t)return;P=trkOf(id)||planOf(t);name=t.title}
  const Wc=root.BW,Bc=B();if(!P||P.length<2||!Wc||!Wc.saveFile){MF.msg='Kein Weg zum Speichern.';return}const fn=String(name).replace(/[^A-Za-z0-9äöüÄÖÜ]+/g,'-').slice(0,40)||'fahrt';
  if(kind==='kml')Wc.saveFile(fn+'.kml',kml(name,P),'application/vnd.google-earth.kml+xml',null);else Wc.saveFile(Wc.gpxName?Wc.gpxName(fn,P[0].t):fn+'.gpx',Bc.gpx(name,P.map(p=>({lat:p.lat,lon:p.lon,t:p.t,alt:p.alt!=null?p.alt:0}))),'application/gpx+xml',null)}
/* Löschen: gespeicherte Fahrt (Server räumt alles dazu weg), Spur nur auf diesem Gerät, Nachrechnung, geteilte Fahrt */
async function doDel(k){const i=k.indexOf(':'),typ=k.slice(0,i),id=k.slice(i+1);MF.del=null;let ok=false,msg='';
  try{if(typ==='trip'){const st=state();if(st.trip===id&&(st.rec||st.arm)){MF.msg='Die Fahrt läuft – zuerst im Cockpit «Fahrt beenden», dann löschen.';render();return}
      const j=await post('/api/trips',{action:'del',id});ok=!!j.ok;msg=j.ok?'Fahrt gelöscht.':(j.reason||'Löschen nicht möglich');if(ok){try{C()&&C().delTrack&&C().delTrack(id)}catch(e){}MF.trips=(MF.trips||[]).filter(t=>t.id!==id);delete MF.trk[id]}}
    else if(typ==='trk'){ok=!!(C()&&C().delTrack);if(ok)C().delTrack(id);msg='Spur gelöscht.'}
    else if(typ==='nach'){const j=await(await fetch('/api/nach?id='+encodeURIComponent(id),{method:'POST',headers:{'x-bm-action':'del'}})).json();ok=!!j.ok;msg=ok?'Nachrechnung gelöscht.':(j.reason||'Fehler');if(ok&&MF.nach)MF.nach=MF.nach.filter(x=>x.id!==id)}
    else if(typ==='shr'){const j=await post('/api/share',{action:'del',id});ok=!!j.ok;msg=ok?'Link zurückgezogen und gelöscht.':(j.reason||'Fehler');if(ok&&MF.shr)MF.shr=MF.shr.filter(x=>x.id!==id)}}
  catch(e){msg='Server nicht erreichbar'}
  MF.msg=msg;if(ok&&viewId()){const v=viewId();if(v===id||v==='L'+id||v==='N'+id||v==='S'+id||(typ==='trk'&&v==='L'+id)){history.replaceState(null,'','#fahrten');}}
  const el=document.getElementById('mf-main');if(el)el.dataset.k='';render();paintBar();if(typ==='trip'){load();loadMore()}}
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
async function action(b){const a=b.dataset.mfa,id=b.dataset.id;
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
    const dl=t.closest('[data-mfdel]');if(dl){MF.del=dl.dataset.mfdel;const el=document.getElementById('mf-main');if(el)el.dataset.k='';render();return}
    if(t.closest('[data-mfdelno]')){MF.del=null;const el=document.getElementById('mf-main');if(el)el.dataset.k='';render();return}
    const dk=t.closest('[data-mfdelok]');if(dk){doDel(dk.dataset.mfdelok);return}
    if(t.closest('[data-mfback]')){if(MF.fromList)history.back();else location.hash='#fahrten';return}
    const vx=t.closest('[data-mfvx]');if(vx){viewFile(vx.dataset.mfvx);return}
    if(t.closest('[data-mfview]')){MF.fromList=true;return}
    const cd=t.closest('[data-mfcard]');if(cd&&!t.closest('a,button,input,select,label,summary,.mf-map,.mf-delq')){MF.fromList=true;location.hash='#fahrten&f='+cd.dataset.mfcard;return}
    const ck=t.closest('[data-mfck]');if(ck){e.preventDefault();cockpit(ck.dataset.mfck);return}
    if(t.closest('[data-mfopen]')){e.preventDefault();const c=C();if(c&&c.open)c.open('');return}
    const a=t.closest('[data-mfa]');if(a){action(a);return}
    if(t.closest('[data-mfre]')){MF.msg='';load();loadMore();return}
    const mp=t.closest('[data-mfmap]');if(mp){showMap(mp.dataset.mfmap);return}
    const g=t.closest('[data-mfgpx]');if(g){gpx(g.dataset.mfgpx);return}
    if(t.closest('[data-mfnach]')){/* «Nachrechnen» ist kein Reiter in der Leiste mehr (Benutzer-Menü, David 1.1.2027): der unsichtbare Knopf öffnet die Ansicht auf demselben Weg wie bisher */const b=document.querySelector('#tabs button[data-tab="nach"]');if(b)b.click();return}
    const sd=t.closest('[data-mfshrdel]');if(sd){if(!confirm('Link zurückziehen? Wer ihn hat, sieht die Fahrt danach nicht mehr.'))return;post('/api/share',{action:'del',id:sd.dataset.mfshrdel}).then(j=>{MF.msg=j.ok?'Zurückgezogen.':(j.reason||'Fehler');loadMore()}).catch(()=>{MF.msg='Server nicht erreichbar';render()});return}
    if(t.closest('[data-mfgo]')){const b=document.querySelector('#tabs button[data-tab="fahrten"]');if(b&&location.pathname==='/'){e.preventDefault();b.click()}}});
  /* nach dem Anmelden laden, dann alle 5 min; Ansicht und Zahl am Reiter jede halbe Minute (Zeit «läuft seit», Wechsel auf «Heute» um Mitternacht) */
  let tries=0;const boot=()=>{if(me()){load();loadMore();return}if(++tries<20)setTimeout(boot,1000)};setTimeout(boot,1500);
  setInterval(()=>{if(me()&&Date.now()-MF.at>5*60000)load()},60000);setInterval(()=>{render();paintBar()},30000);
  window.addEventListener('hashchange',()=>{if(/^#fahrten/.test(location.hash||'')){MF.del=null;render()}});
  /* von aussen (alte Seite fahrten.html, E-Mail): #fahrten&… → Reiter öffnen, sobald die App steht */
  if(/^#fahrten/.test(location.hash||''))setTimeout(()=>{const b=document.querySelector('#tabs button[data-tab="fahrten"]');if(b)b.click()},1800)}
root.BWMF={viewId,viewHtml,doDel,kml,mbSnap,stageOf,groups,count,bar,load,reload:()=>{MF.at=0;return load()},render,show:()=>{render();if(MF.shr==null)loadMore()},cockpit,MF,planOf};
})();
