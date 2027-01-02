/* Geführter Ablauf mit 9 Schritten in allen Fahrarten (Region, Alpen, Weit/Nacht/Regionen, Eco, Gasballon) – Wunsch David 14.12.2026:
   1 Art · 2 Ballon · 3 Startplatz · 4 Eckdaten · 5 Zeitraum · 6 Trajektorie · 7 Wetter · 8 Luftraum · 9 Entscheidung.
   Stufen je Reiter (section[data-stage]): art (Schritt 1), in (2–5, Assistent aus step.js), res (6 Trajektorie), air (8 Luftraum), dec (9 Entscheidung);
   Schritt 7 ist der Reiter «Wetter» mit genau der gewählten Fahrt (oben dieselbe Leiste, unten «← Trajektorie» / «Weiter → Luftraum»).
   Die Reiter oben bleiben Abkürzung: wer dort tippt, hat Schritt 1 beantwortet. Alle Schritte antippbar, erledigte mit Haken, Überspringen möglich.
   Die Luftraum-Teile der gewählten Fahrt (Tabelle, fehlende Länderdaten) stehen im Fahrtdetail mit class="fl-air" und werden erst in Schritt 8 gezeigt –
   nichts verschwindet, nur der Ort wechselt. Die Pilotenwahl Go/No-Go wird nur in den eigenen Einstellungen zur aktuellen Planung gemerkt (SET.flDec).
   Reine Darstellung – keine Rechnung, keine Bewertung, keine Grenzwerte, kein Abruf. */
(function(){
'use strict';
const W=window.BW||{},$=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const BW=()=>window.BW||W;
const CFG={region:{sec:'#t-region',sel:null,map:()=>BW().mapR,set:'reg'},alpen:{sec:'#t-alpen',sel:'#a-detail',map:()=>BW().mapA,set:'A'},weit:{sec:'#t-weit',sel:'#w-detail',map:()=>BW().mapW,set:'far'},
  eco:{sec:'#t-eco',sel:'#e-detail2',map:()=>BW().mapE,set:'eco'},gas:{sec:'#t-gas',sel:'#g-detail',map:()=>BW().mapG,set:'gas'}};
const NAMES={region:'Region',alpen:'Bergüberquerung',weit:'Weitfahrt',eco:'Eco Flight',gas:'Gasballon'};
/* Letzte Planung (Präzisierung David 15.12.2026, 08:10): beim App-Start «Letzte Planung fortsetzen → Art · Startplatz · Tag/Zeit» über den Art-Karten.
   Antippen setzt dort fort (gleiche Art, gleicher Schritt, gewählte Fahrt; Ergebnis aus dem Speicher, sonst neu gerechnet mit denselben Eingaben).
   Direktwahl einer Art: Planung neu ab Schritt 2 – Zeitraum zurück auf Standard, gewählte Fahrt und Pilotenentscheid zurückgesetzt, Wetter-Reiter neutral;
   Grundeinstellungen (Ballon, Startplätze, Standardfahrt, Einheiten, Grenzwerte) bleiben. Die letzte Planung bleibt, bis eine neue gerechnet ist (SET.flLast). */
let START=!/[&=]|tour/.test(String((typeof location!=='undefined'&&location.hash)||''));
const lastOf=()=>{const S=BW().SET||{};return S.flLast&&S.flLast.tab&&FL[S.flLast.tab]?S.flLast:null};
function lastSet(t,st){const f=FL[t],S=BW().SET;if(!S||!f||!f.info)return;const L=S.flLast;
  if(!L||L.key!==f.info.key||L.tab!==t){S.flLast={tab:t,st:st||'res',key:f.info.key,label:(NAMES[t]||t)+' · '+(f.info.label||''),at:Date.now()}}else{L.st=st||L.st}try{BW().saveSet()}catch(e){}}
const RUNB={alpen:'#a-run',weit:'#w-run',eco:'#e-run',gas:'#g-run'};
/* Region: gewähltes Fenster (Schlüssel r<Startplatz>|<Tag>|<Morgen/Abend>) wiederherstellen */
function regWin(L){const m=/^r(.+)\|(-?\d+)\|(am|pm)$/.exec(L&&L.key||'');const W0=BW();if(!m||!W0.Q||!W0.ST)return;W0.Q.site=m[1];W0.Q.day=+m[2];W0.Q.win=m[3];W0.Q.hour=null;W0.ST.winPick=1;try{W0.renderRegion()}catch(e){}}
function resume(){const L=lastOf();START=false;if(!L)return;const t=L.tab,f=FL[t];f.art=true;f.user=1;if(t==='region'&&f.has)regWin(L);
  if(f.has){go(t,['res','air','dec'].includes(L.st)?L.st:'res');return}
  if(t==='region'){f.pend=L.st||'res';showTab('region');f.stage='in';apply('region');return}
  /* Ergebnis nicht mehr im Speicher (nach Neustart): mit denselben Eingaben neu rechnen und das kurz sagen */
  f.note=T0('Neu gerechnet mit denselben Eingaben.');go(t,'in',3);setTimeout(()=>{const b=sec(t)&&sec(t).querySelector(RUNB[t]);if(b&&!b.disabled)b.click()},60)}
function fresh(to){START=false;const S=BW().SET||{},c=CFG[to],P=c&&S[c.set];
  if(P){P.when='days';P.dayOff=0;if(to==='region')delete P.tStart}
  try{decSet(to,null)}catch(e){}const f=FL[to];f.v={};f.wzMax=0;f.np=1;/* neue Planung: keine Haken, bis der Nutzer die Schritte selbst durchgeht */if(to==='region'&&BW().ST)BW().ST.winPick=0;CUR=null;try{BW().saveSet()}catch(e){}paint()}
/* Schritt 1: Art – grosse Karten mit Symbol und einem Satz */
const ART=[['region','Standardfahrt Region','Deine übliche Fahrt ab deinen Startplätzen, mit Fenstern und Trajektorien.','M12 2a6 6 0 0 0-6 6c0 4 6 11 6 11s6-7 6-11a6 6 0 0 0-6-6zm0 8.2A2.2 2.2 0 1 1 12 5.8a2.2 2.2 0 0 1 0 4.4z'],
  /* «Ziel» (David 2.1.2027: «Es fehlt noch Ziel hier»): kein Ablauf in neun Schritten – die Karte öffnet den Reiter «Ziel» (Rückwärtsplanung vom Landeort aus) */
  ['ziel','Ziel','Vom Landeort aus: wo und wann starten, um dort anzukommen.','M12 3a9 9 0 1 1 0 18a9 9 0 0 1 0-18zM12 5a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM12 7.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 0 1 0-9zM12 9.3a2.7 2.7 0 1 0 0 5.4a2.7 2.7 0 0 0 0-5.4zM12 10.7a1.3 1.3 0 1 1 0 2.6a1.3 1.3 0 0 1 0-2.6z'],
  ['alpen','Bergüberquerung','Über die Alpen oder die Pyrenäen, mit Höhe, Sauerstoff und Lufträumen.','M2 20 9 7l4 7 3-4 6 10z'],
  ['weit','Weit/Nacht','Weite Fahrt oder Nachtfahrt, gerechnet bis zur Landung vor Sonnenuntergang bzw. bei Nacht.','M3 17c3-6 7-9 12-10l-1-3 7 4-6 5 0-3c-4 1-7 3-9 7z'],
  ['eco','Eco','Lange und weit mit wenig Gas – Dauer und Strecke.','M5 19c0-8 5-14 15-15-1 10-7 15-15 15z'],
  ['gas','Gasballon','Mehrtägige Fahrt mit Ballast, über Landesgrenzen.','M12 2a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zm-2.5 13h5l-1 3h-3zm0 4h5v3h-5z']];
const STEPS=['Art','Ballon','Startplatz','Eckdaten','Zeitraum','Trajektorie','Wetter','Luftraum','Entscheidung'];
const FL={};for(const k in CFG)FL[k]={stage:k==='region'?'art':'in',seen:null,has:false,info:null,v:{},wzMax:0,art:k!=='region'};
let CUR=null,WXR=null;
/* Uhrzeiten ohne gezeichnete Ansicht (Reiter Wetter, Schieber, nachgeladene Teile): Zone des Startorts der gewählten Fahrt */
if(window.B&&B.Z)B.Z.fb=()=>CUR&&CUR.tz;
const sec=t=>CFG[t]?$(CFG[t].sec):null;
const vis=t=>{const s=sec(t);return!!(s&&!s.hidden)};
const lampH=lv=>'<span class="lamp l'+(lv==null?'x':lv)+'"></span>';
const LVT=['Go','mit Vorbehalt','No-Go'],DECT=['Go','Go mit Vorbehalt','No-Go'];
const SETUP=()=>{const S=BW().SET||{};return!!(S.setup&&(S.setup.done||S.setup.skipped))};
/* einmal je Ansicht: «Zeiten: Ortszeit Lissabon, WEZ» bzw. «Zeiten: UTC» – leer, wenn die Zone die des Geräts ist */
function zNote(i){const b=window.B;if(!b||!b.zoneTxt||!i)return'';const x=b.zoneTxt(String(i.label||'').split(',')[0],i.tz||null,Date.now());return x?'<div class="note tzn">'+esc(x)+'</div>':''}
/* gewählte Fahrt des Reiters (Fahrtdetail) – Region hat keine */
const trip=t=>{try{const c=CFG[t];return c&&c.sel&&window.BWF&&window.BWF.DETget?window.BWF.DETget(c.sel):null}catch(e){return null}};
const wzIdx=t=>{const s=sec(t),e=s&&s.querySelector('[data-wz] [data-wzi]:not([hidden])');return e?+e.dataset.wzi:0};

/* ---------- Luftraum der gewählten Fahrt (aus dem Fahrtdetail: r._air, r._airCov) ---------- */
/* Region: Lufträume entlang der gezeichneten Trajektorien und im Umkreis des Startplatzes (app.js regionAir, ohne Abruf) */
function airOf(t){const r=trip(t);if(t==='region'){let x=null;try{x=BW().regionAir&&BW().regionAir()}catch(e){}return x?{n:x.n,inn:x.inn,hard:x.hard,lv:x.lv,why:x.why,r:null,html:x.html}:{n:null,inn:0,hard:[],lv:1,why:'Lufträume nicht geprüft',r:null}}
  if(!r||!r._air)return{n:null,inn:0,hard:[],lv:1,why:'Lufträume nicht geprüft',r};
  const A=r._air,inn=A.filter(a=>a.inside),hard=inn.filter(a=>a.sev==='hard'),warn=inn.filter(a=>a.sev==='warn'),cov=r._airCov||{},gap=!!(cov.miss&&cov.miss.length||cov.unknown);
  const lv=hard.length?2:(inn.length||gap)?1:0;
  const why=hard.length?hard.map(a=>a.z.n).slice(0,2).join(', ')+' in Fahrhöhe – Route so nicht zulässig':gap?(cov.miss&&cov.miss.length?'keine Luftraumdaten für '+cov.miss.join(', '):'Land nicht sicher bestimmbar'):
    inn.some(a=>a.dabs&&a.dabs.on)?inn.filter(a=>a.dabs&&a.dabs.on).map(a=>a.z.n).slice(0,2).join(', ')+' – aktiv laut DABS':warn.length?warn.length+' in Fahrhöhe: Aktivierung prüfen':inn.length?inn.length+' in Fahrhöhe: Freigabe/Funk':cov.info&&cov.info.length?'keine Luftraumdaten für '+cov.info.join(', '):'keiner in Fahrhöhe';
  return{n:A.length,inn:inn.length,hard,lv,why,r}}
/* Wetter-Teil: Sicherheit der gewählten Fahrt (Kasten «Sicherheit») bzw. Fenster der Region */
function wxOf(t){const f=FL[t];if(t==='region')return{lv:f.info?f.info.lv:null,why:f.info&&f.info.why||'–'};
  const s=sec(t),b=s&&[...s.querySelectorAll((CFG[t].sel||'')+' .box')].find(x=>/^\s*Sicherheit/.test(x.textContent));
  if(!b)return{lv:null,why:'Wetter entlang der Fahrt nicht geladen'};const m=/\bl([012])\b/.exec(b.className),li=[...b.querySelectorAll('li')].sort((x,y)=>(+y.dataset.lv||0)-(+x.dataset.lv||0))[0];/* wichtigster Grund = der schwerste Punkt, nicht der erste */
  return{lv:m?+m[1]:null,why:li?li.textContent.trim():'keine Hinweise'}}
function recWhy(t){const i=FL[t].info||{};return i.why||''}

/* ---------- Leiste mit 9 Schritten ---------- */
function done(t,k){const f=FL[t],st=f.stage;if(START&&k>0)return false;/* App-Start: noch keine Planung gewählt – keine Haken (David 15.12.) */if(k===0)return f.art||st!=='art';if(k<5)return(f.has&&!f.np)||f.wzMax>k-1;if(k<8)return!!f.v[k];return!!decOf(t)}
function cur(t){const st=FL[t].stage;return st==='art'?0:st==='in'?1+wzIdx(t):st==='res'?5:st==='air'?7:st==='dec'?8:5}
function barHtml(t,c){const N=STEPS.length;c=c==null?cur(t):c;
  return'<div class="wzbar"><div class="wzfill" style="width:'+Math.round((c+1)/N*100)+'%"></div></div><div class="wzsteps fl9">'+
    STEPS.map((x,k)=>{const d=done(t,k);return'<button type="button" class="wzst'+(k===c?' on':d?' done':'')+'" data-fl9="'+k+'" data-fltab="'+t+'"'+(k===c?' aria-current="step"':'')+'><span class="stn">'+(d&&k!==c?'✓':k+1)+'</span>'+esc(x)+'</button>'}).join('')+'</div>'+zNote(FL[t].info)}
function navHtml(t){const st=FL[t].stage;
  if(st==='res')return'<button type="button" data-fl9="4">← Zurück</button><button type="button" class="pri" data-flgo="wx">Weiter → Wetter</button>';
  if(st==='air')return'<button type="button" data-fl9="6">← Wetter</button><button type="button" class="pri" data-fl9="8">Weiter → Entscheidung</button>';
  if(st==='dec')return'<button type="button" data-fl9="7">← Luftraum</button>';return''}
/* Schritt 1 */
/* Fahrtag (Auftrag David 16.12.2026): steht heute eine beobachtete Fahrt an, oben die Leiste «Heute HH:MM <Startplatz> → Cockpit starten» (meine.js füllt sie) */
function artHtml(t){const L=START&&lastOf();return'<div data-fltoday="1">'+(window.BWMF&&window.BWMF.bar?window.BWMF.bar():'')+'</div><div class="card flart">'+(L?'<button type="button" class="pri flresume" data-flresume="1">'+esc(T0('Letzte Planung fortsetzen →'))+' <span>'+esc(L.label||NAMES[L.tab]||'')+'</span></button><div class="note">'+esc(T0('Oder eine Art wählen – dann beginnt die Planung neu.'))+'</div>':'')+'<h2>Welche Fahrt planst du?</h2><div class="flartg">'+ART.map(a=>'<button type="button" class="flartc'+(a[0]===t&&FL[t].art?' on':'')+'" data-flart="'+a[0]+'"><svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="'+a[3]+'"/></svg><b>'+esc(a[1])+'</b><span>'+esc(a[2])+'</span>'+'</button>').join('')+'</div></div>'}
const T0=x=>window.BWT?window.BWT(x):x;
/* Schritt 6: Systemempfehlung oben, Kurzhinweis Luftraum */
/* Eine Empfehlung für die ganze Fahrt (David 27.12.2026: «Sicherheit geben, nicht zusätzliche Unsicherheit»): Früher zählte hier nur die Bahn, in Schritt 9
   aber Bahn, Wetter und Luftraum – dieselbe Fahrt stand oben auf «Go» und am Ende auf «No-Go». Jetzt gilt überall das Schwerste der drei Teile (sysOf);
   darunter je Teil ein Punkt mit Grund, antippbar zum Schritt. Die Ampel der Rangliste bleibt die der Bahn (Wetter entlang der Fahrt gibt es erst für die gewählte Fahrt). */
/* Trajektorie-Teil: die Bewertung der Rangliste – ausser die gezeigte Fahrt ist angepasst (edit.js apply: Höhe neu gelegt, Abschnitte verstellt); dann gilt deren Prüfung */
const adjOf=t=>{if(t==='region')return null;const r=trip(t);return r&&r._ed&&/\|ed\d/.test(r.key||'')?r:null};
function trOf(t){const i=FL[t].info||{},r=adjOf(t);return r?{lv:r._ed.lv,why:r._ed.why,adj:1}:{lv:i.lv||0,why:recWhy(t)}}
function sysOf(t){const tr=trOf(t),wx=wxOf(t),a=airOf(t);return{tr,wx,a,sys:Math.max(tr.lv||0,wx.lv||0,a.lv||0)}}
function recHtml(t){const f=FL[t],i=f.info;if(!i)return'';const S=sysOf(t),a=S.a,sys=S.sys;
  const part=(n,k,x)=>'<button type="button" class="flrecp" data-fl9="'+k+'">'+lampH(x.lv==null?1:x.lv)+'<b>'+n+'</b><span>'+(k===7&&x.n!=null?'<i>'+(x.n?x.n+' Lufträume berührt':'Keine Lufträume berührt')+'</i> · ':'')+esc(x.lv==null&&!x.why?'noch nicht geprüft':(x.why||'keine Beanstandung'))+'</span></button>';
  return'<div class="hero l'+sys+' flrec"><div class="big">'+lampH(sys)+' Empfehlung: <b>'+esc(DECT[sys]||'')+'</b></div>'+
    '<div class="flrecl">'+part('Trajektorie',5,S.tr)+(t==='region'?'':part('Wetter',6,S.wx))+part('Luftraum',7,a)+'</div>'+
    (f.note?'<div class="note flnote">'+esc(f.note)+'</div>':'')+'<div class="note">Empfehlung – prüfe Wetter und Luftraum, dann entscheidest du.</div>'+
    '</div>'}
/* Schritt 8: alles zum Luftraum der gewählten Fahrt gesammelt */
function airHtml(t){const a=airOf(t),r=a.r,cov=r&&r._airCov||{},isGas=t==='gas';
  let h='<div class="card flairp"><h2>'+lampH(a.lv)+' Luftraum</h2><div class="box l'+a.lv+'">'+esc(a.why)+'</div>';
  if(t==='region'&&a.html)h+=a.html;
  if(t!=='region'){h+='<div class="note">'+(isGas?'Lufträume nur DE, FR, AT, NL, BE, PL, CZ, DK, CH, IT (Europa-Datei); Länder ohne Daten selbst prüfen.':
      cov.seen&&cov.seen.length?'Lufträume geprüft für: '+esc(cov.seen.join(', '))+((cov.miss||[]).concat(cov.info||[]).length?' · ohne Daten: '+esc((cov.miss||[]).concat(cov.info||[]).join(', ')):''):'Lufträume CH, IT, AT, DE, FR, NL, BE, PL, CZ, DK; andere Länder selbst prüfen.')+'</div>';
    const s=sec(t),D=s?[...s.querySelectorAll((CFG[t].sel||'')+' .box li')].map(x=>x.textContent.trim()).filter(x=>/^DABS /.test(x)):[];
    h+='<h3>DABS / Aktivierungen</h3>'+(D.length?'<ul class="fldabs">'+D.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<div class="note">'+(r?'Keine DABS-Meldung entlang der Fahrt (nur Schweiz). Aktivierungen anderer Länder: NOTAM/AUP prüfen.':'Erst eine Fahrt wählen.')+'</div>')}
  return h+'</div>'}
/* Schritt 9: Entscheidung */
const decKey=t=>{const r=adjOf(t);return t+'|'+((FL[t].info&&FL[t].info.key)||'')+(r?'|'+r.key:'')};/* eine Entscheidung gilt für die gezeigte Fahrt – nach dem Anpassen neu entscheiden */
function decOf(t){const S=BW().SET||{},d=S.flDec;return d&&d.k===decKey(t)?d.v:null}
/* Go gegen die Systemempfehlung (Auftrag David 16.12.2026): Warnung mit den Gründen – rot bei No-Go, leichter bei «mit Vorbehalt». Nicht blockierend;
   sie wird mit der Entscheidung abgelegt (SET.flDec.warn) und beim Beobachten mitgespeichert (fahrten.js). */
function decWarn(t){const f=FL[t],i=f&&f.info;if(!i)return null;const tr=trOf(t),wx=wxOf(t),a=airOf(t),sys=Math.max(tr.lv||0,wx.lv||0,a.lv||0);if(!sys)return null;
  const why=[['Trajektorie',tr],['Wetter',wx],['Luftraum',a]].filter(x=>(x[1].lv||0)>=sys&&x[1].why).map(x=>x[0]+': '+String(x[1].why).slice(0,160));return{lv:sys,why}}
function decWarnHtml(w){if(!w)return'';return'<div class="box l'+w.lv+' fldecw" role="alert"><b>'+(w.lv===2?'⚠ Go gegen die Systemempfehlung «No-Go»':'Go trotz Vorbehalt der Systemempfehlung')+'</b>'+
  (w.why.length?'<ul>'+w.why.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'')+'<div class="note">'+(w.lv===2?'Bitte die Gründe nochmals prüfen. ':'')+'Die Entscheidung liegt beim verantwortlichen Piloten; die Warnung wird beim Beobachten mit der Fahrt gespeichert.</div></div>'}
function decSet(t,v){const S=BW().SET;if(!S)return;S.flDec=v?{k:decKey(t),v,at:Date.now(),warn:v==='go'?decWarn(t):null}:null;if(!v)delete S.flDec;try{BW().saveSet()}catch(e){}}
function decHtml(t){const f=FL[t],i=f.info;if(!i)return'<div class="card"><div class="note">Erst eine Fahrt wählen (Schritt Trajektorie).</div></div>';
  const{tr,wx,a,sys}=sysOf(t),d=decOf(t);
  const row=(n,k,x)=>'<tr><td>'+lampH(x.lv)+'</td><td><button type="button" class="linkb" data-fl9="'+k+'">'+n+'</button></td><td>'+esc(x.why||'–')+'</td><td>'+(f.v[k]?'angesehen':'<b>nicht angesehen</b>')+'</td></tr>';
  let h='<div class="card fldec"><div class="hero l'+sys+'"><div class="big">'+lampH(sys)+' Systemempfehlung: <b>'+esc(DECT[sys])+'</b></div><div class="note">'+esc(i.label||'')+'</div></div>'+
    '<div class="tw"><table class="fldect"><tr><th></th><th>Teil</th><th>wichtigster Grund</th><th>angesehen</th></tr>'+row('Trajektorie',5,tr)+row('Wetter',6,Object.assign({},wx,{why:(wx.why||'–')+chkTxt(t)}))+row('Luftraum',7,a)+'</table></div>'+
    '<p class="fldecq">Die Entscheidung liegt beim verantwortlichen Piloten.</p><div class="row fldecb"><button type="button" class="flgo'+(d==='go'?' on':'')+'" data-fldec="go" aria-pressed="'+(d==='go')+'">Go</button><button type="button" class="flnogo'+(d==='nogo'?' on':'')+'" data-fldec="nogo" aria-pressed="'+(d==='nogo')+'">No-Go</button></div>';
  if(d==='go'){h+=decWarnHtml(decWarn(t));const s=sec(t),B0=s?[...s.querySelectorAll((CFG[t].sel||'#r-foot')+' button')].filter(b=>/Teilen|PDF|GPX|Crew|anpassen|beobachten/i.test(b.textContent)&&!b.disabled).sort((x,y)=>(y.hasAttribute('data-tripsave')?1:0)-(x.hasAttribute('data-tripsave')?1:0)):[];
    h+='<div class="row fldeca">'+B0.map((b,k)=>'<button type="button" data-flpx="'+k+'"'+(b.hasAttribute('data-tripsave')?' class="pri"':'')+'>'+esc(b.textContent.trim())+'</button>').join('')+'<span class="note fldecmsg" role="status"></span>'+(t!=='region'?'<button type="button" data-fledit="1">Fahrt anpassen</button>':'')+(B0.length?'':'<span class="note">Teilen, Briefing/PDF und GPX stehen bei der gewählten Fahrt (Schritt Trajektorie). Das Cockpit startest du am Fahrtag in «Favoriten».</span>')+'</div>';FL[t].px=B0}
  else if(d==='nogo')h+='<div class="row fldeca"><button type="button" class="pri" data-flother="1">Andere Fahrt wählen</button></div>';
  return h+'</div>'}

function chkTxt(t){if(!CUR||CUR.tab!==t)return'';try{const S=chkState();return S.n?' · '+(S.ok===S.n?'geprüft: '+S.ok+'/'+S.n:'nicht alle geprüft ('+S.ok+'/'+S.n+')'):''}catch(e){return''}}
/* ---------- Stufe anwenden ---------- */
function slot(s,attr,before){let e=s.querySelector('['+attr+']');if(!e){e=document.createElement('div');e.setAttribute(attr,'1');const ref=s.querySelector(before);if(ref&&ref.nextSibling)s.insertBefore(e,ref.nextSibling);else s.appendChild(e)}return e}
function apply(t){const s=sec(t);if(!s)return;const f=FL[t];s.dataset.stage=f.stage;s.dataset.wzi=String(wzIdx(t));if(f.stage==='in')f.wzMax=Math.max(f.wzMax,wzIdx(t));
  if(f.stage==='res'&&f.has)f.v[5]=1;if(f.stage==='air'&&f.has)f.v[7]=1;
  const put=(e,h)=>{if(e&&e.innerHTML!==h)e.innerHTML=h};
  put(s.querySelector('[data-flbar]'),barHtml(t));put(s.querySelector('[data-flnav]'),navHtml(t));
  put(slot(s,'data-flartbox','[data-flbar]'),f.stage==='art'?artHtml(t):'');
  put(slot(s,'data-flrec','[data-flartbox]'),f.stage==='res'?recHtml(t):'');
  put(slot(s,'data-flair','[data-flrec]'),f.stage==='air'?airHtml(t):'');
  put(slot(s,'data-fldecbox','[data-flair]'),f.stage==='dec'?decHtml(t):'');
  if(f.stage==='air'){const d=s.querySelector('details[data-open="rdZone"]');if(d)d.open=true}
  barScroll(s.querySelector('[data-flbar] .fl9'))}
/* aktuellen Schritt in der waagrecht scrollbaren Leiste sichtbar machen (ohne die Seite zu verschieben) */
function barScroll(b){if(!b)return;const o=b.querySelector('.wzst.on');if(!o)return;const x=o.offsetLeft-(b.clientWidth-o.offsetWidth)/2;b.scrollLeft=Math.max(0,x)}
/* nach dem Zeichnen eines Fahrtdetails (Luftraum, Sicherheit, Knöpfe sind dann da) die sichtbare Stufe nachführen */
function refresh(){for(const t in CFG)if(vis(t)&&FL[t].stage!=='in')try{apply(t)}catch(e){}try{paint0()}catch(e){}}
/* Nach jedem Zeichnen eines Reiters: o.res = Ergebnisliste (neue Liste = neu gerechnet → Trajektorie zeigen), o.sel = {lv,label,key,why} der gewählten Fahrt */
/* o.hold (Region): Daten laden von selbst – beim ersten Laden nur dann zur Trajektorie, wenn die Einrichtung erledigt ist, sonst durch die Schritte */
function sync(t,o){const f=FL[t];if(!f)return;o=o||{};const has=!!(o.res&&(!Array.isArray(o.res)||o.res.length)),fresh=o.res!==f.seen,first=!f.ever;
  /* neue Rechnung (eine neue Ergebnisliste nach einer früheren): Haken «Zu prüfen» dieses Reiters zurücksetzen */
  if(has&&fresh&&!o.hold){f.resN=(f.resN||0)+1;const S=BW().SET;if(f.resN>1&&S&&S.wxChk&&S.wxChk.t===t)S.wxChk.k=''}
  if(has)f.seen=o.res;else if(!o.hold)f.seen=o.res;f.has=has;f.info=has&&o.sel?Object.assign({tz:(window.B&&B.Z&&B.Z.site)||null},o.sel):null;
  /* Region lädt im Hintergrund; der Ablauf springt NIE von selbst weiter (Wunsch David 15.12.2026: Start der App immer bei «Art») – ausser «Letzte Planung fortsetzen» wartet darauf */
  if(o.hold){if(has&&first)f.ever=1;if(has&&f.pend){const p=f.pend;f.pend=0;setTimeout(()=>{if(t==='region')regWin(lastOf());go(t,['res','air','dec'].includes(p)?p:'res')},0)}}
  else{if(fresh){if(has&&!o.busy&&!o.keep)f.stage='res';else if(!has&&f.stage!=='art')f.stage='in'}
    if(!has&&['res','air','dec'].includes(f.stage))f.stage='in'}
  if(CUR&&CUR.tab===t){if(f.info)CUR=Object.assign({tab:t},f.info);else if(!has)CUR=null}
  if(f.info&&o.auto!==false&&((fresh&&!o.keep)||vis(t)&&(!CUR||CUR.tab!==t||CUR.key!==f.info.key)))CUR=Object.assign({tab:t},f.info);
  if(!o.hold&&has&&fresh&&!o.busy&&f.info)lastSet(t,'res');
  apply(t);paint()}
function showTab(t){if(vis(t))return;const b=$('#tabs button[data-tab="'+t+'"]');QUIET=1;try{location.hash=t}catch(e){}if(b){b.hidden=false;b.click()}QUIET=0}
let QUIET=0;
function go(t,st,step){const f=FL[t];if(!f)return;let need=false;if(st==='res'&&f.has)f.np=0;if(['res','air','dec'].includes(st)&&f.has&&f.info)lastSet(t,st);
  if(['res','wx','air','dec'].includes(st)&&!f.has){st='in';step=3;need=true}
  if(st==='wx'){if(f.info)CUR=Object.assign({tab:t},f.info);openWx();return}
  if(st!=='art')f.art=true;showTab(t);f.stage=st;apply(t);
  if(st==='in'&&step!=null){const b=sec(t).querySelector('[data-wz] .wzst[data-wzgo="'+step+'"]');if(b)b.click();apply(t)}
  if(st==='res'||st==='air'){const m=CFG[t].map&&CFG[t].map();if(m&&m.resize)setTimeout(()=>{try{m.resize()}catch(e){}},30)}
  const s=sec(t);if(s&&need&&needHint(s,t))return;if(s)try{s.scrollIntoView({block:'start'})}catch(e){}}
/* Trajektorie, Wetter, Luftraum oder Entscheidung angetippt, bevor gerechnet ist: bisher sprang der Ablauf stumm auf «Zeitraum» zurück (26.12.2026) */
function needHint(s,t){s.querySelectorAll('.flneed').forEach(x=>x.remove());const er=s.querySelector('.errbx'),b=RUNB[t]&&s.querySelector(RUNB[t]);if(!er&&!b)return false;
  if(!er){const d=document.createElement('div');d.className='box l1 flneed';d.setAttribute('role','status');d.textContent='Für diesen Schritt braucht es zuerst eine gerechnete Fahrt.';const r=b.closest('.wznav')||b;r.parentNode.insertBefore(d,r)}
  try{(er||s.querySelector('.flneed')).scrollIntoView({block:'center'})}catch(e){}return true}
/* Schritt k (0–8) im Reiter t */
/* f.user: der Nutzer hat selbst einen Schritt gewählt – dann springt der Ablauf beim Laden der Daten nicht mehr von selbst weiter */
function go9(t,k){START=false;if(FL[t])FL[t].user=1;if(k===0)return go(t,'art');if(k<5)return go(t,'in',k-1);if(k===5)return go(t,'res');if(k===6)return go(t,'wx');if(k===7)return go(t,'air');return go(t,'dec')}
/* Art wählen: Eingaben, die zur neuen Art passen, mitnehmen (Zeitraum; Ballon teilen sich die Heissluft-Arten ohnehin) */
const WHK=['when','dayOff','days','daysN','tStart'];
function artPick(from,to){if(!FL[to]){START=false;showTab(to);return}/* Reiter ohne Ablauf (Ziel): einfach öffnen */
  if(START){fresh(to);const f=FL[to];f.art=true;f.user=1;showTab(to);try{if(window.BWSTEP&&window.BWSTEP.rerender)window.BWSTEP.rerender()}catch(e){}go(to,'in',0);return}
  const S=BW().SET||{},a=S[(CFG[from]||{}).set],b=S[(CFG[to]||{}).set];
  if(a&&b&&a!==b&&from!==to)for(const k of WHK)if(a[k]!==undefined&&!(to==='region'&&k==='tStart'))b[k]=a[k];try{BW().saveSet()}catch(e){}
  const f=FL[to];f.art=true;if(f.stage==='art'||!f.has)f.stage=f.has?'res':'in';
  showTab(to);try{if(window.BWSTEP&&window.BWSTEP.rerender)window.BWSTEP.rerender()}catch(e){}go(to,f.stage,f.stage==='in'?Math.min(f.wzMax,0):null)}

/* ---------- Wetter geführt: «Zu prüfen» (Wunsch David 15.12.2026 14:21) ----------
   Jeder kritische Punkt der gewählten Fahrt aus Wetter/Sicherheit (Kasten «Sicherheit» des Fahrtdetails, je Punkt mit Ampel; Region: Gründe des Fensters)
   – dieselben Gründe, die die Ampel gelb/rot machen; erklärt keiner davon die Ampel der Fahrt, steht ihr Grund als eigener Punkt da. «ansehen» öffnet das
   passende Register und hebt es kurz hervor und hakt den Punkt ab (ein Tipp, David 27.12.2026). Reiter: alle gelben abgehakt und kein roter → grün «Wetter geprüft»;
   rote Punkte bleiben rot («No-Go-Grund bleibt – Entscheidung liegt beim Piloten»). Die Systemempfehlung ändert sich nie.
   Haken gelten für diese Fahrt und diesen Datenstand (Schlüssel: Reiter, Fahrt, Punkte; neue Rechnung setzt zurück), gespeichert in SET.wxChk. */
const CHKREG=[[/Webcam/i,'webcams'],[/Sauerstoff|Lee|Rotor|Kammwind|Höhe|Höhenwind|Scherung|Wolke|Vereisung|Inversion|Nullgrad|Turbulenz/i,'hoehe'],[/Gewitter|CAPE|Front|Lage|Niederschlag|Regen|Schnee|Föhn|Isobar|Druck/i,'karte'],
  [/METAR|TAF|Station|Messung/i,'stationen'],[/Modell|Streuung|Unsicher/i,'modelle']];
const hsh=x=>{let h=0;for(const c of String(x))h=(h*31+c.charCodeAt(0))|0;return(h>>>0).toString(36)};
let CHKNOTE='';
function chkItems(){if(!CUR)return[];const t=CUR.tab,f=FL[t]||{},out=[],add=(lv,txt,reg)=>{txt=String(txt||'').replace(/\s+/g,' ').trim();if(!txt||!(lv>=1)||out.some(x=>x.txt===txt))return;
    let r=reg,el=null;if(!r){const m=CHKREG.find(x=>x[0].test(txt));r=m?m[1]:'fahrt'}if(r==='modelle'){r='karte';el='modelle'}out.push({lv,txt,reg:r,el,id:hsh(txt)})};
  if(t==='region'){const i=f.info;if(i&&i.lv>=1)String(i.why||'').split(/,\s+|\s·\s/).forEach(x=>add(i.lv,x))}
  else{const s=sec(t),b=s&&[...s.querySelectorAll((CFG[t].sel||'')+' .box')].find(x=>/^\s*Sicherheit/.test(x.textContent));
    if(b)b.querySelectorAll('li[data-lv]').forEach(li=>{if(!/^\s*DABS\s/.test(li.textContent))add(+li.dataset.lv,li.textContent)})}
  const mx=out.reduce((m,x)=>Math.max(m,x.lv),0);if(CUR.lv>=1&&mx<CUR.lv)add(CUR.lv,CUR.why||(CUR.lv>1?'No-Go':'Vorbehalt'),'fahrt');
  return out}
function chkKey(L){return CUR?CUR.tab+'|'+(CUR.key||'')+'|'+L.map(x=>x.id).join('.'):''}
function chkGet(L){const S=BW().SET||{},k=chkKey(L);let c=S.wxChk;if(!c||c.k!==k){if(c&&L.length&&!CHKNOTE&&(Object.keys(c.seen||{}).length||Object.keys(c.ok||{}).length))CHKNOTE=String(c.k0||'').indexOf(CUR.tab+'|'+(CUR.key||'')+'|')===0?'Haken zurückgesetzt: neue Rechnung bzw. neue Wetterdaten.':'Haken zurückgesetzt: andere Fahrt.';
    c={k,k0:k,t:CUR&&CUR.tab,seen:{},ok:{}};if(L.length){S.wxChk=c;try{BW().saveSet()}catch(e){}}}return c}
/* Ein Tipp genügt (David 27.12.2026: «immer noch Kästchen, obwohl abgehakt»): angesehen = abgehakt; nur ein bewusst zurückgenommener Haken (ok = 0) zeigt das Kästchen wieder */
const isOk=(c,id)=>c.ok[id]!=null?!!c.ok[id]:!!c.seen[id];
function chkState(){const L=chkItems(),c=chkGet(L),red=L.some(x=>x.lv>=2),n=L.length,ok=L.filter(x=>isOk(c,x.id)).length;return{L,c,red,n,ok,done:n>0&&ok===n&&!red}}
function chkSave(){try{BW().saveSet()}catch(e){}}
function chkHtml(){if(!CUR)return'';const S=chkState();if(!S.n)return CUR.lv===0?'<div class="card wxchk"><div class="note">Zu prüfen: keine kritischen Punkte bei dieser Fahrt.</div></div>':'';
  const regN=Object.fromEntries(REG.map(x=>[x[0],x[1]]));
  return'<div class="card wxchk'+(S.done?' wxchk-ok':'')+'"><h3>Zu prüfen <span class="note wxchkn">'+S.ok+' von '+S.n+' geprüft</span></h3>'+(CHKNOTE?'<div class="note wxchkr">'+esc(CHKNOTE)+'</div>':'')+
    '<ul class="wxchkl">'+S.L.map(x=>{const se=!!S.c.seen[x.id],ok=isOk(S.c,x.id);return'<li class="l'+x.lv+(ok?' ok':'')+'" data-wxchk="'+x.id+'">'+lampH(x.lv)+/* Punkt antippen = ansehen (öffnet die Stelle im Register); kein eigener «ansehen»-Link mehr. Abgehakt: nur noch «✓ abgehakt» (antippen = zurücknehmen), kein Kästchen. */
      '<button type="button" class="wxct" data-wxsee="'+x.id+'" title="ansehen'+(regN[x.reg]?' ('+esc(x.reg==='fahrt'&&src()==='region'?'Start und Tag':regN[x.reg])+')':'')+'">'+esc(x.txt)+'</button>'+
      '<span class="wxca">'+(ok?'<button type="button" class="wxdone" data-wxundo="'+x.id+'" title="Haken zurücknehmen">✓ abgehakt</button>':'<label class="wxok'+(se?'':' wxneed')+'"><input type="checkbox" data-wxok="'+x.id+'"'+(se?'':' data-wxneed="1" aria-describedby="wxn-'+x.id+'"')+'> abhaken'+(se?'':'<span class="note" id="wxn-'+x.id+'"> (zeigt die Stelle)</span>')+'</label>')+'</span></li>'}).join('')+'</ul>'+
    (S.red?'<div class="box l2 wxchkred">No-Go-Grund bleibt – Entscheidung liegt beim Piloten.</div>':S.done?'<div class="note wxchkdone">✓ Wetter geprüft – die Systemempfehlung bleibt unverändert.</div>':'')+
    '<div class="note">Haken gelten für diese Fahrt und diesen Datenstand.</div></div>'}
function chkSee(id){const S=chkState(),x=S.L.find(q=>q.id===id);if(!x)return;S.c.seen[id]=1;S.c.ok[id]=1;chkSave();CHKNOTE='';WXR=x.reg;renderWx();paint0();
  /* Teil im Register hervorheben (x.el: Unterteil, z. B. die Modelle unter der Karte). Das Register wird beim ersten Öffnen oft neu gezeichnet
     (Modellvergleich rechnet erst dann, Karte lädt nach) – dabei ging die Hervorhebung verloren, oder der Teil war noch leer und es leuchtete nur
     das ganze Register. Darum beobachtet chkSee das Register einige Sekunden: verschwindet die Hervorhebung, kommt sie wieder; erscheint der
     gesuchte Teil erst später, wandert sie dorthin. */
  const b0=()=>$('#wx-body'),find=()=>{const b=b0(),s=src();return b&&[...b.querySelectorAll('[data-wxp="'+(x.el||x.reg)+'"]')].find(e=>{const w=e.closest('[data-wxsrc]');return(!w||w.dataset.wxsrc===s)&&e.getClientRects().length&&e.textContent.trim()})};
  if(CHKFL)CHKFL();let cur=null,t0=0,tm=null,mo=null,done=false;
  const on=(el,scr)=>{if(cur&&cur!==el)cur.classList.remove('wxflash');cur=el;t0=Date.now();el.classList.add('wxflash');clearTimeout(tm);tm=setTimeout(()=>el.classList.remove('wxflash'),1600);
    if(scr)try{el.scrollIntoView({block:'start',behavior:'smooth'})}catch(e){}};
  const chk=()=>{if(done)return;const b=b0();if(!b)return;const el=find();
    if(el&&el!==cur)on(el,true);/* Teil (wieder) da: dorthin */
    else if(!el&&(!cur||!cur.isConnected))on(b,!cur);/* Teil (noch) nicht da: ganzes Register */
    else if(cur&&!cur.classList.contains('wxflash')&&Date.now()-t0<1600)cur.classList.add('wxflash')};
  const stop=()=>{done=true;if(mo)mo.disconnect();mo=null;if(CHKFL===stop)CHKFL=null};CHKFL=stop;
  setTimeout(()=>{chk();const b=b0();if(b&&window.MutationObserver){mo=new MutationObserver(chk);mo.observe(b,{childList:true,subtree:true})}setTimeout(stop,5000)},60)}
let CHKFL=null;
function chkOk(id,v){const S=chkState();if(!S.c.seen[id])return;S.c.ok[id]=v?1:0;chkSave();CHKNOTE='';renderWx();paint0()}
/* Status für Schritt 9 und Tests */
function chkInfo(){const S=chkState();return{n:S.n,ok:S.ok,red:S.red,done:S.done,items:S.L.map(x=>({id:x.id,lv:x.lv,txt:x.txt,reg:x.reg,el:x.el,seen:!!S.c.seen[x.id],ok:isOk(S.c,x.id)}))}}

/* ---------- Reiter Wetter (Schritt 7) ---------- */
/* «Karte», «Grosswetterlage» und «Modelle» sind EIN Register «Karte, Lage & Modelle» mit einer Karte (Wunsch David 15.12.2026, 14:49).
   Schlüssel bleibt 'karte'; alte Verweise auf 'modelle'/'lage' führen dorthin. Die Teile mit data-wxp="modelle" (Tabelle, Strasi, Lernmodell) stehen unter der Karte. */
const REG=[['fahrt','Unterwegs'],['hoehe','Höhenwind'],['karte','Karte, Lage & Modelle'],['stationen','Stationen'],['webcams','Webcams']];
const regOf=r=>r==='modelle'||r==='lage'?'karte':r;
const src=()=>CUR?CUR.tab:'region';
function wxEl(sel){return sel?document.getElementById('wxd-'+String(sel).replace(/^#/,'')):null}
function hasP(p){const b=$('#wx-body');if(!b)return false;if(['karte','lage','stationen','webcams'].includes(p))return true;const s=src();
  return[...b.querySelectorAll('[data-wxp="'+p+'"]')].some(e=>{const w=e.closest('[data-wxsrc]');return(!w||w.dataset.wxsrc===s)&&e.textContent.trim().length>0})}
function wxSlot(id,before){let e=$('#'+id);const sx=$('#t-wetter');if(!e&&sx){e=document.createElement('div');e.id=id;const r=before?$(before):null;if(r)sx.insertBefore(e,r);else sx.appendChild(e)}return e}
/* Ort und Zeit für das Vertikalprofil: Startplatz und Startzeit der gewählten Fahrt (Region: gewähltes Fenster) */
function vpQ(){if(!CUR)return null;try{const r=trip(CUR.tab);if(r&&r.site&&isFinite(+r.site.lat)&&isFinite(+r.t0))return{lat:+r.site.lat,lon:+r.site.lon,t:+r.t0,name:String(r.site.n||'').split(' (')[0],elev:r.site.elev0,tz:window.B&&B.zoneOf?B.zoneOf(r):null};
  const c=CUR.tab==='region'&&window.BW&&window.BW.trajCtx?window.BW.trajCtx():null;if(c&&c.S&&isFinite(+c.t0))return{lat:+c.S.lat,lon:+c.S.lon,t:+c.t0,name:String(c.S.n||'').split(' (')[0],elev:c.S.elev,tz:c.S.tz||null}}catch(e){}return null}
function renderWx(){const sx=$('#t-wetter'),hd=$('#wx-head'),rg=$('#wx-reg'),b=$('#wx-body');if(!sx||!hd||!rg||!b)return;const s=src();
  b.querySelectorAll('[data-wxsrc]').forEach(e=>{e.hidden=e.dataset.wxsrc!==s});
  WXR=WXR?regOf(WXR):WXR;const L=REG.filter(x=>hasP(x[0])).map(x=>x[0]==='fahrt'&&s==='region'?['fahrt','Start und Tag']:x);
  if(!WXR||!L.some(x=>x[0]===WXR))WXR=CUR?(L[0]||['karte'])[0]:'karte';
  if(CUR&&FL[CUR.tab])FL[CUR.tab].v[6]=1;
  const fb=wxSlot('wx-flbar','#wx-head'),fn=wxSlot('wx-flnav',null);
  if(fb){fb.innerHTML=CUR&&FL[CUR.tab]?barHtml(CUR.tab,6):'';barScroll(fb.querySelector('.fl9'))}
  if(fn){fn.className='row flnav';fn.innerHTML=CUR?'<button type="button" data-flback="1">← Trajektorie</button><button type="button" class="pri" data-fl9="7" data-fltab="'+esc(CUR.tab)+'">Weiter → Luftraum</button>':''}
  hd.innerHTML=CUR?'<div class="wxhd l'+CUR.lv+'"><div class="wxhd-t">'+lampH(CUR.lv)+'<span><b>Wetter für:</b> '+esc(CUR.label||'')+' <span class="note">· '+esc(NAMES[CUR.tab]||'')+' · '+esc(LVT[CUR.lv]||'')+'</span></span></div><button type="button" data-flback="1">← zurück zur Rangliste</button></div>':
    '<div class="note wxnone">Noch keine Fahrt gewählt. Rechne in einem Fahrreiter und tippe «Weiter → Wetter».</div>';
  {const ck=wxSlot('wx-chk','#wx-reg');if(ck){const h=chkHtml();if(ck.innerHTML!==h)ck.innerHTML=h}}
  const SN=CUR?chkState():null,seenR=r=>SN&&SN.L.some(x=>x.reg===r&&SN.c.seen[x.id]);
  rg.innerHTML=L.map(x=>'<button type="button" role="tab" data-wxr="'+x[0]+'" aria-selected="'+(x[0]===WXR)+'"'+(x[0]===WXR?' class="on"':'')+'>'+esc(x[1])+(seenR(x[0])?' <span class="wxseenb">gesehen ✓</span>':'')+'</button>').join('');
  /* Vertikalprofil am Startplatz zur Startzeit (vprofil.js) im Register «Höhenwind» – geladen wird erst, wenn das Register offen ist */
  try{let vp=$('#wx-vp');if(!vp){vp=document.createElement('div');vp.id='wx-vp';vp.dataset.wxp='hoehe';b.appendChild(vp)}const q=vpQ();
    if(!q){vp.innerHTML='';vp.dataset.vpk=''}else{if(!vp.textContent.trim())vp.innerHTML='<div class="note">Vertikalprofil</div>';if(WXR==='hoehe'&&window.BWVP)window.BWVP.mount(vp,q)}
    /* darunter der Vertikalschnitt: Höhenwind jedes Modells, Strasi und die letzte Messung nebeneinander (strasihoehe.js, nur Europa) */
    let sh=$('#wx-sh');if(!sh){sh=document.createElement('div');sh.id='wx-sh';sh.dataset.wxp='hoehe';b.appendChild(sh)}if(!q){sh.innerHTML='';sh.dataset.shk=''}else if(WXR==='hoehe'&&window.BWSH)window.BWSH.mount(sh,q)}catch(e){}
  sx.dataset.wxr=WXR;wake(WXR);paint0();
  /* Register «Karte, Lage & Modelle»: Modellvergleich erst jetzt rechnen (lädt die Felder der anderen Modelle einmal, danach Zwischenspeicher) */
  if(WXR==='karte'&&CUR&&CFG[CUR.tab]&&CFG[CUR.tab].sel&&window.BWF&&window.BWF.robust)try{window.BWF.robust(CFG[CUR.tab].sel)}catch(e){}
  if(WXR==='karte'&&CUR&&s==='region'&&sx.dataset.mvr!=='1'&&window.BW&&window.BW.renderTraj){sx.dataset.mvr='1';setTimeout(()=>{try{window.BW.renderTraj()}catch(e){}},0)}else if(WXR!=='karte')sx.dataset.mvr=''}
/* sichtbar gewordene Karten/Grafiken neu ausmessen; Grosswetterlage erst beim Öffnen des Registers (kein Abruf beim Start) */
function wake(p){setTimeout(()=>{try{if(p==='hoehe'&&window.BWLAY&&window.BWLAY.repaint)window.BWLAY.repaint();if(p==='stationen'&&window.BWSTN)window.BWSTN.load();if(p==='webcams'&&window.BWCAM)window.BWCAM.show();if(p==='karte'&&window.BWMV&&window.BWMV.mountAll)window.BWMV.mountAll();if(p==='karte'&&window.BWX){const X=window.BWX;/* andere Fahrt = anderer Ausschnitt: Feld dazu laden, sonst nur zeichnen */if(X.F&&!X.F()&&!X.M.busy)X.load();else X.render()}if(p==='karte'&&window.BWSYN){const Y=window.BWSYN;if(Y.S.F)Y.render();else Y.load().then(()=>Y.render()).catch(()=>{});if(Y.S.map&&Y.S.map.resize)Y.S.map.resize()}
    window.dispatchEvent(new Event('resize'))}catch(e){}},40)}
function openWx(){WXR=null;const c=CUR&&(CUR.tab==='region'?'region':CFG[CUR.tab]&&CFG[CUR.tab].sel);if(c&&window.BWX&&window.BWX.show)try{window.BWX.show(c)}catch(e){}
  QUIET=1;try{if(location.hash!=='#wetter')location.hash='wetter'}catch(e){}const b=$('#tabs button[data-tab="wetter"]');if(b&&!b.classList.contains('on'))b.click();QUIET=0;renderWx();
  const s=$('#t-wetter');if(s)try{s.scrollIntoView({block:'start'})}catch(e){}}
/* Reiter-Knopf «Wetter» in der Ampelfarbe der gewählten Fahrt */
function paint0(){const b=$('#tabs button[data-tab="wetter"]');if(!b)return;b.classList.remove('wxl0','wxl1','wxl2','wxok');const sp=b.querySelector('span');if(sp&&!sp.dataset.t0)sp.dataset.t0=sp.textContent;
  let lv=CUR&&CUR.lv!=null?CUR.lv:null,ok=false;if(lv!=null&&lv>=1){try{const S=chkState();if(S.done){lv=0;ok=true}else if(S.red)lv=2}catch(e){}}
  if(lv!=null)b.classList.add('wxl'+lv);if(ok)b.classList.add('wxok');if(sp)sp.textContent=ok?T0('Wetter geprüft'):sp.dataset.t0;
  b.title=CUR?'Wetter für: '+(CUR.label||'')+(ok?' – alle Punkte geprüft':''):''}
function paint(){paint0();if(vis2('#t-wetter'))renderWx()}
const vis2=q=>{const e=$(q);return!!(e&&!e.hidden)};

document.addEventListener('click',e=>{const t=e.target&&e.target.closest?e.target:null;if(!t)return;
  const tb=t.closest('#tabs button[data-tab]');if(tb&&!QUIET){START=false;const k=tb.dataset.tab;if(FL[k]){const f=FL[k];f.art=true;if(f.stage==='art')setTimeout(()=>{f.stage=f.has?'res':'in';apply(k)},0)}return}
  const n9=t.closest('[data-fl9]');if(n9){const s=n9.closest('section[id^="t-"]'),tab=n9.dataset.fltab||(s&&s.id.slice(2));if(tab&&FL[tab]){e.preventDefault();go9(tab,+n9.dataset.fl9)}return}
  if(t.closest('[data-flresume]')){e.preventDefault();resume();return}
  const ar=t.closest('[data-flart]');if(ar){const s=ar.closest('section[id^="t-"]');e.preventDefault();artPick(s?s.id.slice(2):'region',ar.dataset.flart);return}
  const dc=t.closest('[data-fldec]');if(dc){const s=dc.closest('section[id^="t-"]'),tab=s&&s.id.slice(2);if(tab&&FL[tab]){decSet(tab,decOf(tab)===dc.dataset.fldec?null:dc.dataset.fldec);apply(tab)}return}
  const px=t.closest('[data-flpx]');if(px){const s=px.closest('section[id^="t-"]'),tab=s&&s.id.slice(2),b=tab&&FL[tab].px&&FL[tab].px[+px.dataset.flpx];if(b){if(b.hasAttribute('data-tripsave')){/* Fahrt beobachten: im Schritt Entscheidung bleiben, Rückmeldung hier zeigen */const m=document.getElementById('crew-'+(b.dataset.tripsave||'').slice(1)),o=px.closest('[data-fldecbox]')||s,out=o&&o.querySelector('.fldecmsg'),t0=m?m.innerHTML:'';b.click();let n=0;const tk=setInterval(()=>{n++;if(m&&out&&m.innerHTML!==t0){out.innerHTML=m.innerHTML}if(n>40||(m&&/beobachtet|nicht|anmelden|Keine/.test(m.textContent)&&m.innerHTML!==t0))clearInterval(tk)},150);return}go(tab,'res');setTimeout(()=>b.click(),60)}return}
  /* «Fahrt anpassen»: die Bearbeitung steht mit dem Vertikalprofil in Schritt 8 Luftraum */
  if(t.closest('[data-fledit]')){const s=t.closest('section[id^="t-"]'),tab=s&&s.id.slice(2);if(tab){go(tab,'air');setTimeout(()=>{const d=sec(tab).querySelector((CFG[tab].sel||'')+' .flprof');if(d)try{d.scrollIntoView({block:'start'})}catch(x){}},60)}return}
  if(t.closest('[data-flother]')){const s=t.closest('section[id^="t-"]'),tab=s&&s.id.slice(2);if(tab){go(tab,'res');setTimeout(()=>{const l=sec(tab).querySelector('.fl-list');if(l)try{l.scrollIntoView({block:'start'})}catch(x){}},60)}return}
  const g=t.closest('[data-flgo]');if(g&&!g.disabled){const s=g.closest('section[id^="t-"]'),tab=s&&s.id.slice(2);if(tab&&FL[tab]){e.preventDefault();FL[tab].user=1;go(tab,g.dataset.flgo,g.dataset.flstep!=null?+g.dataset.flstep:null)}return}
  const sw=t.closest('[data-wxsee]');if(sw){e.preventDefault();chkSee(sw.dataset.wxsee);return}
  const ud=t.closest('[data-wxundo]');if(ud){e.preventDefault();chkOk(ud.dataset.wxundo,false);return}
  /* Abhaken erst nach dem Ansehen (Wunsch David 15.12.). Früher war das Häkchen «disabled» – auf dem Handy reagierte es dann gar nicht
     (kein Tooltip, kein Klick-Ereignis; Meldung David 16.12. 15:20). Jetzt: ungesehen öffnet der Tipp das passende Register und hakt ab. */
  const ck=t.closest('[data-wxok]');if(ck){if(ck.dataset.wxneed){e.preventDefault();chkSee(ck.dataset.wxok);return}chkOk(ck.dataset.wxok,ck.checked);return}
  const r=t.closest('[data-wxr]');if(r&&r.closest('#wx-reg')){WXR=regOf(r.dataset.wxr);renderWx();return}
  if(t.closest('[data-flback]')&&CUR){go(CUR.tab,'res');return}
  /* Assistent: Schritt gewechselt → Leiste nachführen */
  const wz=t.closest('[data-wzgo]');if(wz){const s=wz.closest('section[id^="t-"]'),tab=s&&s.id.slice(2);if(tab&&FL[tab]){FL[tab].user=1;setTimeout(()=>apply(tab),0)}}});

/* ---------- Bausteine der Rangliste: Ampel mit kurzem Grund, Luftraum, Gas ---------- */
const KMH=/\s*\d+(?:[.,]\d+)?(?:\s*[|/]\s*\d+(?:[.,]\d+)?)?\s*km\/h/g;
function reason(r,lv){let s=!r.ok?(r.why||(r.notes||[])[0]||'keine zulässige Landung'):((r.notes||[]).find(x=>x&&!/^Fahrt gekürzt/.test(x))||(r.notes||[])[0]||(lv?'Vorbehalt':'keine Beanstandung'));
  s=String(s).replace(KMH,'').replace(/\(\s*\)/g,'').replace(/\s{2,}/g,' ').trim();return s.length>64?s.slice(0,62)+'…':s}
/* Rangliste: nur der Ampelpunkt (Wunsch David 16.12.2026, 07:12) – Kurzgrund beim Darüberfahren (title) und beim Antippen (kleines Fenster, cpop),
   vollständig im Fahrtdetail; aria-label = Ampel und Grund */
const LVW=['Go','mit Vorbehalt','No-Go'];
function cpop(lv,lab,tip){const tt=lab+(tip?(/:/.test(lab)?' ('+tip+')':': '+tip):'');return'<span class="cpop" tabindex="0" role="img" data-cpop="1" title="'+esc(tt)+'" aria-label="'+esc(tt)+'">'+lampH(lv)+'</span>'}
function ampel(r,lv){lv=lv==null?(r.lv!=null?r.lv:r.spWarn?1:0):lv;const n=(r.notes||[]).length;
  return cpop(lv,T0(LVW[lv]||LVW[2]),reason(r,lv)+(n>1?' (+'+(n-1)+')':''))}
/* k: knapp für die Rangliste (Spalten aufs Minimum, Wunsch David 15.12.2026, 14:52) – ganzer Text als Hinweis beim Darüberfahren */
function air(r,k){const w=r.warns||[];if(!w.length)return'<span class="note">frei</span>';const a=k?String(w[0]).split(/\s+/).slice(0,2).join(' '):String(w[0]),n=k?11:40;
  return'<span class="chip l1"'+(k?' title="'+esc(w.map(String).join(' · '))+'"':'')+'>'+w.length+'×</span> <span class="note">'+esc(a.length>n?a.slice(0,n-1)+'…':a)+(w.length>1&&!k?' …':'')+'</span>'}
const Z=q=>q.alt!=null?q.alt:(q.ft||0)*0.3048;
/* Gas für die Heissluft-Fahrt grob (Standardatmosphäre) – genau mit dem Wetter entlang der Fahrt im Detail («Zusammenfassung» im Reiter Wetter) */
function gasNeed(r,lk){try{const X=BW().liftFor&&BW().liftFor(lk),R=X&&X.R,E=window.BWE;if(!R||!E||!E.rateLh||!(R.fuelL>0))return null;const P=r.path||[];let tot=0;
  for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i],dt=(b.t-a.t)/36e5;if(!(dt>0))continue;const z=(Z(a)+Z(b))/2,q=E.rateLh(15-6.5*z/1000,z,R.total,R.b.vol);if(q&&q.lh>0)tot+=q.lh*dt}
  const S=BW().SET||{},res=R.fuelL*((S.hot&&S.hot.res)||20)/100;return{tot,left:R.fuelL-tot,ok:R.fuelL-tot>=res,res}}catch(e){return null}}
/* Gas reicht: k (Rangliste) = nur Ampel – grün reicht mit Reserve (SET.hot.res), gelb Reserve unterschritten, rot reicht nicht; Menge im Hinweis */
function gasCell(r,lk,k){const g=gasNeed(r,lk);if(!g)return'<span class="note">–</span>';
  if(k)return cpop(g.ok?0:g.left>=0?1:2,T0('Gas reicht')+': '+T0(g.ok?'ja':g.left>=0?'knapp':'nein'),g.left>=0?'≈ '+Math.round(g.left)+' l '+T0('übrig')+', '+T0('Reserve')+' '+Math.round(g.res)+' l':'≈ '+Math.round(-g.left)+' l '+T0('fehlen'));
  return g.ok?'ja <span class="note">≈ '+Math.round(g.left)+' l übrig</span>':g.left>=0?'<b>knapp</b> <span class="note">Reserve unterschritten</span>':'<b>nein</b> <span class="note">≈ '+Math.round(-g.left)+' l fehlen</span>'}
/* Antippen eines Ampelpunkts in der Rangliste: Grund in einem kleinen Fenster (Handy hat kein «Darüberfahren»); wählt die Zeile nicht aus (Rest der Zeile antippen);
   schliesst bei Klick daneben, nochmals Antippen, Esc, Fenstergrösse */
let POP=null;const popX=()=>{if(POP){POP.remove();POP=null}};
document.addEventListener('click',e=>{const c=e.target&&e.target.closest&&e.target.closest('[data-cpop]');if(!c){popX();return}
  e.stopPropagation();const same=POP&&POP._src===c;popX();if(same)return;const d=document.createElement('div');d.className='cpopw';d.setAttribute('role','tooltip');d.textContent=c.getAttribute('aria-label')||'';d._src=c;document.body.appendChild(d);POP=d;
  const b=c.getBoundingClientRect(),w=d.offsetWidth;d.style.left=Math.max(6,Math.min(innerWidth-w-6,b.left+b.width/2-w/2))+'px';d.style.top=(b.bottom+6+scrollY)+'px'},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')popX();else if((e.key==='Enter'||e.key===' ')&&e.target&&e.target.dataset&&e.target.dataset.cpop){e.preventDefault();e.target.click()}
  /* D-10: Ranglisten-Zeilen und die Karte «Bestes Fenster» mit Enter oder Leertaste wählen (nur wenn die Zeile selbst den Fokus hat, nicht ein Knopf darin) */
  else if((e.key==='Enter'||e.key===' ')&&e.target&&e.target.matches&&e.target.matches('tr.clk[tabindex],.hero.clk[tabindex]')){e.preventDefault();e.target.click()}});
window.addEventListener('resize',popX);

/* Startstufe der Region: ohne erledigte Einrichtung beginnt der Ablauf bei Schritt 1 */
/* mit erledigter Einrichtung: während des ersten Ladens die Eingaben, danach direkt die Trajektorie */
/* Start der App (Neuladen, installierte App, Rückkehr mit Neuladen): IMMER Schritt 1 «Art» – die Startseite (Wunsch David 15.12.2026, 07:47).
   Ausnahme nur ausdrückliche Links mit Ziel (z. B. …#region&tour aus der Anleitung, Ziel-Parameter aus Benachrichtigungen: Hash mit «&» oder «=»);
   ein nackter Hash wie #region oder #wetter vom letzten Besuch zählt nicht. Eingaben und gewählte Fahrt bleiben erhalten. */
function startArt(){if(!START)return;const f=FL.region;if(f.user)return;f.stage='art';
  const cur=[...document.querySelectorAll('main section[id^="t-"]')].find(x=>!x.hidden);if(!cur||cur.id!=='t-region')showTab('region');apply('region')}
setTimeout(()=>{try{startArt()}catch(e){}},0);
if(typeof window!=='undefined'&&window.addEventListener)window.addEventListener('load',()=>setTimeout(()=>{try{startArt()}catch(e){}},30),{once:true});
/* Erklärtexte auf eine Zeile (David 28.12.2026: «viel weniger Text … bei Bedarf kann man tiefer gehen»): Jeder längere Hinweistext (.note) zeigt nur seine erste Zeile,
   Antippen öffnet ihn. Ausgenommen: Statuszeilen, Legenden (Farbfelder, Ampelpunkte, Grafik), Texte mit Knöpfen, Links oder Feldern, Zeitangaben der Rechnung. Mit Zahlen: zwei Zeilen. */
(function(){if(typeof document==='undefined'||!window.MutationObserver)return;let t=0;
  const skip=n=>n.classList.contains('dauer')||n.hasAttribute('role')||n.hasAttribute('data-shrmsg')||n.id&&/^crew-/.test(n.id)||n.closest('.shr-ui,.vm-leg,.pdfbox,header,nav,dialog,.tour,.mleg')||n.querySelector('a,button,input,select,textarea,svg,img,.lamp,i[style],span[style*="background"],table,details');
  const run=()=>{t=0;for(const n of document.querySelectorAll('main .note:not(.nseen)')){n.classList.add('nseen');if(skip(n))continue;const x=(n.textContent||'').trim();if(x.length<95)continue;n.classList.add('nclamp');if(/\d/.test(x))n.classList.add('n2');n.title=''}};
  const go=()=>{if(!t)t=setTimeout(run,150)};new MutationObserver(go).observe(document.documentElement,{childList:true,subtree:true});go();
  document.addEventListener('click',e=>{const n=e.target&&e.target.closest&&e.target.closest('.note.nclamp');if(n)n.classList.toggle('nopen')})})();
window.BWFL={sysOf,decWarn,decWarnHtml,resume,lastOf,start:()=>START,sync,refresh,go,go9,FL,CFG,STEPS,wxEl,renderWx,openWx,paint,apply,reason,ampel,cpop,air,airOf,wxOf,decOf,gasNeed,gasCell,cur:()=>CUR,setCur:c=>{CUR=c;paint()},reg:()=>WXR,chk:chkInfo};
})();
