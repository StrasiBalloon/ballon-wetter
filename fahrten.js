/* Balloon Manager – gespeicherte Fahrten: Fahrt speichern und überwachen lassen, Nachrechnungen automatisch auf dem Server ablegen,
   Strasi-Lernmodell (Windkorrektur aus allen nachgerechneten Fahrten) laden und in jede Rechnung einbeziehen.
   Läuft nur mit eigener Anmeldung (BWK.me()). */
(function(){
'use strict';
if(typeof fetch!=='function'||typeof document==='undefined'||location.protocol==='file:')return;
const $=s=>document.querySelector(s),W=window.BW,B=window.B,me=()=>window.BWK&&window.BWK.me&&window.BWK.me();
const post=async(u,b)=>{const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});return r.json()};
const sumOf=r=>{const E=r.end||r.land;return{ok:!!r.ok,lv:r.lv==null?(r.ok?0:2):r.lv,end:E?{lat:+E.lat.toFixed(4),lon:+E.lon.toFixed(4)}:null,dist:Math.round(r.dflown||r.dist||0),dur:Math.round((r.dur||0)/60000),maxAlt:Math.round(r.maxAlt||(r.maxFt?r.maxFt*0.3048:0)),warns:(r.warns||[]).slice(0,12).map(x=>String(x).slice(0,160)),notes:(r.notes||[]).slice(0,8).map(x=>String(x).slice(0,160)),wx:B.tripWx?B.tripWx(r):null}};
/* Arten beobachteter Fahrten: Alpenüberquerung und Weitfahrt (ab Hasle oder eigenem Startplatz) */
const KIND={alpen:'Alpenüberquerung',weit:'Weitfahrt',eco:'Eco Flight',gas:'Gasballonfahrt',region:'Standardfahrt'},SELK={'#a-detail':'alpen','#w-detail':'weit','#e-detail2':'eco','#g-detail':'gas','#r-foot':'region'},SKEYS=['A','far','eco','gas','th','hot','std','cloud','lift'];
function pick(kind){if(kind==='region')return W.regionNow?W.regionNow():null;if(kind==='gas'){const st=window.BWF&&window.BWF.FG&&window.BWF.FG.gas;return st&&st.res&&st.sel!=null?st.res.find(x=>x.i===st.sel):null}if(kind==='eco'){const st=window.BWE&&window.BWE.ST;return st&&st.res&&st.sel!=null?st.res.find(x=>x.i===st.sel):null}if(kind==='weit'){const st=window.BWF&&window.BWF.weitSt&&window.BWF.weitSt();return st&&st.res&&st.sel!=null?st.res[st.sel]:null}const A=window.BWA&&window.BWA.A;return A&&A.res?A.res.find(x=>x.i===A.sel):null}
async function save(sel){const msg=$('#crew-'+sel.slice(1)),say=t=>{if(msg)msg.textContent=t};
  try{if(!me())return say('Bitte zuerst anmelden.');const kind=SELK[sel]||'';let r=kind?pick(kind):null;if(kind==='region'&&r&&!r.ok)return say('Nicht beobachtbar: '+(r.why||'keine Standardfahrt'));if(!r||!r.ok||!r.path||!r.site)return say('Keine Fahrt gewählt.');
    const d=kind==='region'?{}:window.BWF.DETget(sel)||{},adj=/\|ed\d/.test(d.key||'')&&d.path&&d.path.length>3&&d.site?d:null;/* angepasste Fahrt (Vertikalprofil, «Übernehmen») wird statt der berechneten gespeichert */
    r=adj?Object.assign({},r,adj):r;
    const S=W.SET,e=r.path[r.path.length-1],set={};SKEYS.forEach(k=>{if((k==='far'&&kind!=='weit')||(k==='eco'&&kind!=='eco')||(k==='gas'&&kind!=='gas'))return;set[k]=S[k]||null});if(kind==='region'){set.reg={win:r.o.win,dur:r.o.dur,model:r.o.model};/* Bergstartplatz: Sektor und Gelände mitspeichern, damit die Überwachung die Ampel wie die App bewertet */const SS=((W.ST&&W.ST.surf)||[]).find(x=>x&&x.id===r.site.id);if(SS&&SS.mtn&&SS.mtn.sec){set.reg.mtn={sec:SS.mtn.sec.slice(0,2),ok:String(SS.mtn.ok||'').slice(0,120),risk:String(SS.mtn.risk||'').slice(0,160)};if(Array.isArray(SS.hz))set.reg.hz=SS.hz.map(r0=>r0.map(v=>Math.round(+v||0)))}}
    const trip={kind,title:(adj&&adj.title)||(kind==='alpen'&&d.title)||(kind==='region'&&r.title)||(KIND[kind]+' ab '+r.site.n),t0:r.t0,t1:(r.end&&r.end.t)||(r.land&&r.land.t)||e.t,site:{id:r.site.id,n:r.site.n,lat:r.site.lat,lon:r.site.lon,elev0:r.site.elev0,g:r.site.g},
      set:JSON.parse(JSON.stringify(set)),sum:sumOf(r),path:window.BWP.enc(r)};
    {const D=S.flDec;if(D&&D.v==='go'&&D.warn&&D.at&&Date.now()-D.at<36e5*12)trip.dec={v:'go',lv:D.warn.lv,why:(D.warn.why||[]).slice(0,4),at:D.at}}/* Go gegen die Systemempfehlung mitspeichern */
    say('Speichere …');const j=await post('/api/trips',{action:'save',watch:true,trip});
    if(!j.ok)return say(j.reason||'Speichern nicht möglich');
    try{window.BWMF&&window.BWMF.mbSnap&&window.BWMF.mbSnap(j.id,trip)}catch(_){}/* meteoblue-Momentaufnahme (wxsnap.js), nur mit geladenen mbRows */
    if(msg)msg.innerHTML=(adj?'Deine angepasste Fahrt wird beobachtet:':'Die Fahrt wird beobachtet:')+' Sie wird alle 12 Stunden neu gerechnet; bei einer wesentlichen Änderung bekommst du eine E-Mail. Am Fahrtag startest du dort das Cockpit. <a href="#fahrten" data-mfgo="1">In Meine Fahrten ansehen</a>';try{window.BWMF&&window.BWMF.reload()}catch(_){}}
  catch(e){say('Server nicht erreichbar')}}
document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('[data-tripsave]');if(b){save(b.dataset.tripsave)}});

/* ---------- Geplante Fahrt teilen: feste Momentaufnahme (Route, Profil, Ampel mit allen Hinweisen im Wortlaut, Kennzahlen) für Piloten ohne Konto ----------
   Nur die gezeigte Rechnung – keine Einstellungen, keine Grenzwerte, keine Ballondaten. Tragkraft-Zeilen werden ausgelassen. */
const SHK={'#a-detail':'alpen','#w-detail':'weit','#e-detail2':'eco','#g-detail':'gas'},PRIV=/Tragkraft|Startgewicht|MTOW|Überschuss|Lift calculator|Force ascensionnelle/i;
const boxes=el=>{const o=[];if(el)el.querySelectorAll('.box').forEach(b=>{if(b.classList.contains('liftline')||b.closest('.liftline'))return;const x=(b.textContent||'').replace(/\s+/g,' ').trim(),m=/\bl([012])\b/.exec(b.className);if(x&&!PRIV.test(x))o.push({l:m?+m[1]:1,x:x.slice(0,500)})});return o};
const thin=(P,n)=>{if(P.length<=n)return P;const o=[],k=(P.length-1)/(n-1);for(let i=0;i<n;i++)o.push(P[Math.round(i*k)]);return o};
function snapOf(sel){
  if(sel==='std'){const f=window.BWSHR&&window.BWSHR.std&&window.BWSHR.std();if(!f)return null;f.msgs=boxes($('#r-foot')).concat(f.msgs||[]);f.nd=f.msgs.some(m=>/Daten fehlen|Geländedaten fehlen/i.test(m.x));return f}
  const r=window.BWF&&window.BWF.DETget&&window.BWF.DETget(sel);if(!r||!r.path||r.path.length<2||!r.site)return null;
  const P=thin(r.path,1200),e=r.path[r.path.length-1],t1=(r.land&&r.land.t)||(r.end&&r.end.t)||e.t,alt=q=>q.alt!=null?q.alt:(q.ft||0)*0.3048,F=r.F||{};
  const msgs=boxes($(sel)).concat((r.warns||[]).map(x=>({l:1,x:String(x)})),(r.notes||[]).map(x=>({l:0,x:String(x)}))).filter(m=>!PRIV.test(m.x));
  /* in «Meine Fahrten» (#tv-detail) zählt die Art der gespeicherten Fahrt – sonst meldete der Server «Diese Art Fahrt lässt sich nicht teilen» (Bild David 29.12.2026) */
  return{kind:sel==='#tv-detail'?(window.BWTVK||''):SHK[sel],title:r.title||((r.site.n||'')+' '+fDT(r.t0,zO(r))),site:r.site.n||'',tz:B.zcalc?B.zcalc(zO(r)):(zO(r)||B.TZ||'Europe/Zurich'),t0:r.t0,t1,
    pts:P.map(q=>{const g=q.g!=null?q.g:B.elev?B.elev(q.lat,q.lon):null;return[q.lat,q.lon,Math.round(alt(q)),q.t].concat(g!=null&&isFinite(g)?[Math.round(g)]:[])}),
    lv:r.lv==null?(r.ok?0:2):r.lv,nd:msgs.some(m=>/Daten fehlen|Geländedaten fehlen/i.test(m.x)),msgs,
    kz:{dist:Math.round(r.dflown||r.dist||0),dur:Math.round((t1-r.t0)/60000),maxAlt:Math.round(Math.max(...r.path.map(alt))),land:window.BWF.placeTxt?String(window.BWF.placeTxt(e.lat,e.lon)||''):''},
    model:String(r.model||F.model||F.n||'').slice(0,80),run:String(r.run||F.run||'').slice(0,60),calc:r.calc||r.at||Date.now()}}
function shareUi(sel){const id='shr-'+sel.replace(/[^a-z0-9]/gi,''),b=document.querySelector('[data-share="'+sel+'"]');if(!b)return;let d=document.getElementById(id);
  if(d){d.remove();return}d=document.createElement('div');d.id=id;d.className='card shr-ui';
  /* aufgeräumt (David 28.12.2026): eine Zeile Erklärung, Felder untereinander, Link mit zwei klaren Knöpfen */
  d.innerHTML='<b>Fahrt teilen</b><p class="note">Link zur Momentaufnahme – ohne Konto sichtbar, bis 3 Tage nach der Landung.</p>'+
    '<label class="shr-f">Notiz (freiwillig)<textarea maxlength="280" rows="2" data-shrnote></textarea></label><label class="shr-c"><input type="checkbox" data-shrname checked> Meinen Anzeigenamen zeigen</label>'+
    '<button class="pri" data-shrmake="'+sel+'">Link erstellen</button><div class="shr-out" data-shrmsg></div>';
  (b.closest('.row')||b).after(d)}
async function shareMake(sel,d){const say=t=>{const m=d.querySelector('[data-shrmsg]');if(m)m.textContent=t};
  try{const snap=snapOf(sel);if(!snap)return say('Keine Fahrt gewählt.');snap.note=d.querySelector('[data-shrnote]').value.slice(0,280);say('Erstelle Link …');
    const j=await post('/api/share',{action:'make',snap,name:d.querySelector('[data-shrname]').checked});if(!j.ok)return say(j.reason||'Teilen nicht möglich');
    const url=location.origin+'/share.html#'+j.id;d.querySelector('[data-shrmsg]').innerHTML='<input readonly value="'+esc(url)+'"><div class="shr-b"><button class="pri" data-shrcopy="1">Link kopieren</button>'+(navigator.share?'<button data-shrsys="1">Senden …</button>':'')+'</div><a href="#fahrten" data-mfgo="1">Geteilte Fahrten verwalten</a>';
    d.dataset.url=url}catch(e){say('Server nicht erreichbar')}}
document.addEventListener('click',e=>{const t=e.target&&e.target.closest&&e.target.closest('[data-share],[data-shrmake],[data-shrcopy],[data-shrsys]');if(!t)return;const d=t.closest('.shr-ui');
  if(t.dataset.share)return shareUi(t.dataset.share);if(t.dataset.shrmake)return shareMake(t.dataset.shrmake,d);
  if(t.dataset.shrcopy){const i=d.querySelector('input[readonly]');i.select();(navigator.clipboard?navigator.clipboard.writeText(i.value):Promise.reject()).then(()=>{t.textContent='Kopiert'}).catch(()=>{try{document.execCommand('copy');t.textContent='Kopiert'}catch(_){}})}
  if(t.dataset.shrsys&&navigator.share)navigator.share({title:'Balloon Manager',url:d.dataset.url}).catch(()=>{})});

/* Nachrechnung eigener Spuren automatisch ablegen (nur Vergleichswerte je Abschnitt, nicht die Spur) */
async function nachSave(R,model){try{if(!me()||!me().feat||!R||!R.out||!R.out.length)return null;
    const j=await post('/api/nach',{name:R.set&&R.set.name,model,gas:!!R.gas,tot:R.tot,bands:R.bands,mods:R.mods||undefined,tracks:R.out.map(o=>({id:o.tr.id,t0:o.tr.t0,t1:o.tr.t1,dist:o.tr.dist,seg:o.seg.map(x=>[x.z,x.t,x.as,x.ms,x.ah,x.mh])}))});
    const el=$('#nach-saved');if(el)el.textContent=j.ok?'Auf dem Server gespeichert'+(j.mail?' – das Ergebnis ist per E-Mail unterwegs':'')+'. Es fliesst beim nächsten wöchentlichen Lauf in das Strasi-Modell ein.':(j.reason||'');return j}catch(e){return null}}

/* Strasi-Lernmodell: gilt für alle Rechnungen, solange keine eigene Korrektur aus dem Reiter «Nachrechnen» aktiv ist */
const L={learn:null,on:false};
function apply(){const x=L.learn,S=W&&W.SET;if(!x||!B||!B.CORR||!S)return;const own=S.corr&&S.corr.on;L.on=false;
  /* gelernte Modellgewichte (aus Live-Fahrten) für das Strasi-Mischfeld */
  if(window.Strasi){const mw=x.mw,fac=m=>m&&m.use&&S.learnOff!==true?Object.fromEntries(Object.entries(m.mods||{}).filter(e=>e[1].f!=null).map(e=>[e[0],e[1].f])):null;window.Strasi.PRIOR=fac(mw);window.Strasi.PRIOR_T=mw&&mw.byType?{hot:fac(mw.byType.hot),gas:fac(mw.byType.gas)}:null}
  if(!own&&S.learnOff!==true&&x.use&&isFinite(x.kEff)&&isFinite(x.ddEff)){B.CORR.k=x.kEff;B.CORR.dd=x.ddEff;B.CORR.on=true;L.on=true}
  const el=$('#learn-note');if(el){el.hidden=false;const pc=Math.round((x.kEff-1)*100);
    el.innerHTML='Strasi-Lernmodell: '+(x.flights||0)+' nachgerechnete Fahrten, '+(x.n||0)+' Abschnitte'+(x.use?' · Windkorrektur '+(pc>=0?'+':'')+pc+' %, '+(x.ddEff>=0?'+':'')+(+x.ddEff).toFixed(1)+'°'+(L.on?' (aktiv in allen Rechnungen)':own?' (nicht aktiv: eigene Korrektur aus «Nachrechnen» gilt)':' (ausgeschaltet)'):' · noch zu wenig Daten für eine Korrektur')+
      ' <button type="button" class="lnk" data-learntgl="1">'+(S.learnOff===true?'einschalten':'ausschalten')+'</button>'}}
document.addEventListener('click',e=>{if(e.target&&e.target.closest&&e.target.closest('[data-learntgl]')){const S=W.SET;S.learnOff=S.learnOff===true?false:true;if(S.learnOff&&L.on){B.CORR.on=false;B.CORR.k=1;B.CORR.dd=0}W.saveSet();apply()}});
function load(n){if(!me()){if((n||0)<8)setTimeout(()=>load((n||0)+1),2500);return}if(!me().feat)return;if(me().verify){window.addEventListener('bm-verified',()=>load(0),{once:true});return}fetch('/api/learn',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{if(j&&j.learn){L.learn=j.learn;apply()}}).catch(()=>{})}
setTimeout(()=>load(0),2500);

/* ---------- Beobachtete Fahrt ansehen, neu rechnen, vergleichen (#trip=<id>) ----------
   Karte: alle Fassungen der Fahrt – die neuste kräftig, ältere blasser. Tabelle: gespeicherte Fassung gegen die neuste, je Wert eine Ampel
   (grün = gleich geblieben oder besser, gelb = spürbar anders; rot nur, wenn Wetter oder Luftraum die Fahrt verschlechtern: schlechtere Bewertung oder neue Luftraumwarnung) und eine Gesamtbewertung. */
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LC=['#18864b','#e0a800','#cf2e22'],dot=l=>'<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:'+LC[l]+';margin-right:6px;vertical-align:-1px"></span>';
const good=s=>!!(s&&s.ok&&s.lv<2),lvOf=s=>!s||!s.ok?2:Math.min(2,s.lv||0),word=s=>lvOf(s)===2?'nicht fahrbar':s&&s.nd&&s.nd.length?'Daten fehlen ('+s.nd.join(', ')+')':lvOf(s)===1?'fahrbar mit Vorbehalt':'fahrbar';
const hm=m=>Math.floor(m/60)+':'+String(Math.round(m%60)).padStart(2,'0')+' h',zO=r=>B.zoneOf?B.zoneOf(r):(r&&r.site&&r.site.tz)||null,fDT=(t,tz)=>!B.zfmt?new Date(t).toLocaleString('de-CH',{timeZone:tz||'Europe/Zurich'}):B.zfmt(t,{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'},tz||(typeof TV!=='undefined'&&TV.t?B.zoneOf(TV.t):null))+(B.Z.utc?' Z':'');
/* Landeort als Ort («12 km NO von Ingolstadt»: nächster grösserer Ort im Umkreis, far.js placeTxt); ohne Ortsdaten Koordinaten */
const plc=p=>{let s='';try{s=window.BWF&&window.BWF.placeTxt?String(window.BWF.placeTxt(p.lat,p.lon)||''):''}catch(_){}return s||p.lat.toFixed(2)+'°N '+p.lon.toFixed(2)+'°E'};
const AIR=/Luftraum|CTR|TMA|CTA|Sperr|Gefahren|\bLS-?[RDP]|\bLI-?[RDP]|Zone/i;
/* Vergleich zweier Fassungen → Zeilen {n, a, b, d, l} und Gesamt-Ampel */
function compare(a,b){const rows=[],la=lvOf(a),lb=lvOf(b),pct=(x,y)=>x?Math.round((y-x)/x*100):0,sg=v=>(v>0?'+':'')+v;
  rows.push({n:'Bewertung',a:word(a),b:word(b),d:lb>la?'verschlechtert':lb<la?'verbessert':'gleich',l:lb>la?2:0});
  if(good(a)&&good(b)){let p=pct(a.dist,b.dist);rows.push({n:'Strecke',a:a.dist+' km',b:b.dist+' km',d:sg(p)+' %',l:Math.abs(p)>10?1:0});
    p=pct(a.dur,b.dur);rows.push({n:'Fahrzeit',a:hm(a.dur),b:hm(b.dur),d:sg(p)+' %',l:Math.abs(p)>10?1:0});
    const dz=b.maxAlt-a.maxAlt;rows.push({n:'Grösste Höhe',a:a.maxAlt+' m',b:b.maxAlt+' m',d:sg(dz)+' m',l:Math.abs(dz)>400?1:0});
    if(a.end&&b.end){const d=Math.round(B.dist(a.end.lat,a.end.lon,b.end.lat,b.end.lon));rows.push({n:'Landeort',a:plc(a.end),b:plc(b.end),d:d+' km verschoben',l:d>10?1:0})}}
  const wa=(a&&a.warns)||[],wb=(b&&b.warns)||[],nw=wb.filter(x=>!wa.includes(x)),gone=wa.filter(x=>!wb.includes(x));
  rows.push({n:'Warnungen',a:String(wa.length),b:String(wb.length),d:(nw.length?nw.length+' neu':'')+(nw.length&&gone.length?', ':'')+(gone.length?gone.length+' weggefallen':'')||'gleich',l:nw.some(x=>AIR.test(x))?2:nw.length?1:0,more:nw});
  const ch=Math.max(...rows.map(r=>r.l));return{rows,ch,all:Math.max(lb,ch),lb}}
const TV={t:null,busy:false,msg:''};
/* Wettersymbole nach ICAO/WMO: Bedeckung als Kreis in Achteln, Windfiederung (Fahne aus der Richtung, aus der der Wind kommt; halber Strich 5 kt, ganzer 10 kt, Dreieck 50 kt),
   Nebel = drei waagrechte Striche, Regen = Punkte, Gewitter = Blitzzeichen. */
const SYM={
  okta(pc){if(pc==null)return'';const o=Math.round(pc/12.5),c=o<=0?0:o<=2?1:o<=4?2:o<=7?3:4,lab=['SKC','FEW','SCT','BKN','OVC'][c];
    const f=c===1?'<path d="M12 12V4a8 8 0 0 1 8 8z" fill="currentColor"/>':c===2?'<path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>':c===3?'<path d="M12 12H4a8 8 0 1 0 8-8z" fill="currentColor"/>':c===4?'<circle cx="12" cy="12" r="8" fill="currentColor"/>':'';
    return'<svg class="wsy" viewBox="0 0 24 24" role="img" aria-label="'+lab+'"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/>'+f+'</svg><span class="wsl">'+lab+'</span>'},
  barb(dir,kmh){if(kmh==null)return'';let kt=Math.round(kmh/1.852/5)*5,s='',y=3;if(kt<3)return'<svg class="wsy" viewBox="0 0 24 24" role="img" aria-label="Windstille"><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>';
    while(kt>=50){s+='<path d="M12 '+y+'l7 1.800-7 1.800z" fill="currentColor"/>';y+=4.2;kt-=50}while(kt>=10){s+='<path d="M12 '+y+'l7-2.400" />';y+=2.8;kt-=10}if(kt>=5){if(y===3)y+=2.8;s+='<path d="M12 '+y+'l3.600-1.200"/>'}
    return'<svg class="wsy" viewBox="0 0 24 24" role="img" aria-label="Wind aus '+Math.round(dir||0)+'°"><g transform="rotate('+Math.round(dir||0)+' 12 12)" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3v17"/>'+s+'</g></svg>'},
  fog:'<svg class="wsy" viewBox="0 0 24 24" role="img" aria-label="Nebel"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg>',
  rain(mm){return mm>0?'<svg class="wsy" viewBox="0 0 24 24" role="img" aria-label="Regen">'+(mm>=1?'<circle cx="12" cy="6" r="2.600" fill="currentColor"/><circle cx="7" cy="15" r="2.600" fill="currentColor"/><circle cx="17" cy="15" r="2.600" fill="currentColor"/>':mm>=0.3?'<circle cx="7" cy="12" r="2.800" fill="currentColor"/><circle cx="17" cy="12" r="2.800" fill="currentColor"/>':'<circle cx="12" cy="12" r="3" fill="currentColor"/>')+'</svg>':''},
  ts:'<svg class="wsy" viewBox="0 0 24 24" role="img" aria-label="Gewitter"><path d="M5 5h13M8 5v15M18 5l-6 7 5 7.500m0 0-4-.8m4 .8.500-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'};
/* Warum hat sich die Bewertung geändert? Wetter, Wolken und Wind der gespeicherten und der neusten Fassung nebeneinander. */
function whyHtml(v0,v1,one){const a=one?null:(v0.sum||{}).wx,b=(v1.sum||{}).wx,na=one?[]:(v0.sum||{}).notes||[],nb=(v1.sum||{}).notes||[];if(!b&&!nb.length)return'';
  const g=(o,k,f)=>o&&o[k]&&o[k][f]!=null?o[k][f]:null,up=(x,y,ye,re)=>x==null||y==null?null:(y-x>re?2:y-x>ye?1:0),mx=(...l)=>{const v=l.filter(x=>x!=null);return v.length?Math.max(...v):null};
  const cell=(sy,tx)=>tx==null?'<span class="note">–</span>':(sy||'')+'<span>'+tx+'</span>',line=(n,ca,cb)=>'<div class="wyr"><span class="wyn">'+n+'</span><span class="wyc old">'+(a?ca:'<span class="note">–</span>')+'</span><span class="wya">→</span><span class="wyc">'+cb+'</span></div>';
  const mm=(o,k)=>{const v=g(o,k,'p');return cell(SYM.rain(v),v==null?null:v.toFixed(1)+' mm')},cl=(o,k)=>{const v=g(o,k,'c');return cell(SYM.okta(v),v==null?null:Math.round(v)+' %')},
    wd=(o,k)=>{const w=g(o,k,'w'),gu=g(o,k,'g');return cell(SYM.barb(g(o,k,'d'),w),w==null?null:w+' / '+gu+' km/h')},fg=o=>{const f=g(o,'l','f');return f==null?cell('',null):cell(f?SYM.fog:'',f?esc(g(o,'l','ft')||'Nebel'):'kein Nebel')},
    vi=o=>{const v=g(o,'l','v');return cell('',v==null?null:(v>=10?Math.round(v):v)+' km')},al=o=>{const x=o&&o.a;return x?cell(SYM.barb(x.d,x.sp),'Ø '+x.sp+' km/h, max. '+x.mx+' · '+x.alt+' m'):cell('',null)};
  const lW=a?mx(up(g(a,'s','p'),g(b,'s','p'),0.1,0.5),up(g(a,'l','p'),g(b,'l','p'),0.1,0.5),g(b,'l','f')>g(a,'l','f')?g(b,'l','f'):0,g(a,'l','v')!=null&&g(b,'l','v')!=null?(g(b,'l','v')<1.5&&g(a,'l','v')>=1.5?2:g(b,'l','v')<g(a,'l','v')*0.7?1:0):null):null,
    lC=a?mx(up(g(a,'s','c'),g(b,'s','c'),25,50),up(g(a,'l','c'),g(b,'l','c'),25,50)):null,
    lV=a?mx(up(g(a,'s','g'),g(b,'s','g'),5,10),up(g(a,'l','g'),g(b,'l','g'),5,10),a.a&&b&&b.a?(Math.abs(b.a.sp-a.a.sp)>a.a.sp*0.5?2:Math.abs(b.a.sp-a.a.sp)>a.a.sp*0.25?1:0):null):null;
  const hd=(t,l)=>'<div class="wyh">'+(l==null?'<span class="dotg"></span>':dot(l))+'<b>'+t+'</b><span class="note">'+(l==null?(one?'aktueller Stand':'Vergleich ab der nächsten Neuberechnung'):l===2?'deutlich schlechter':l===1?'etwas schlechter':'gleich oder besser')+'</span></div>';
  const key=s=>String(s).replace(/[\d.,]+/g,'#'),ka=na.map(key),kb=nb.map(key);
  let h='<h3>Warum? Wetter · Wolken · Wind</h3><div class="note">Links gespeichert, rechts neu. Symbole nach ICAO.</div>';
  if(b){h+='<div class="wy">'+hd('Wetter',lW)+line('Niederschlag Start',mm(a,'s'),mm(b,'s'))+(b.l?line('Niederschlag Landung',mm(a,'l'),mm(b,'l'))+line('Nebel Landung',fg(a),fg(b))+line('Sicht Landung',vi(a),vi(b)):'')+(b.fo!=null?line('Föhn Lugano–Zürich',cell('',a&&a.fo!=null?a.fo+' hPa':null),cell('',b.fo+' hPa')):'')+'</div>'+
    '<div class="wy">'+hd('Wolken',lC)+line('Tiefe Wolken Start',cl(a,'s'),cl(b,'s'))+(b.l?line('Tiefe Wolken Landung',cl(a,'l'),cl(b,'l')):'')+'</div>'+
    '<div class="wy">'+hd('Wind',lV)+line('Boden Start (Wind / Böen)',wd(a,'s'),wd(b,'s'))+(b.l?line('Boden Landung',wd(a,'l'),wd(b,'l')):'')+line('Unterwegs',al(a),al(b))+'</div>'}
  else h+='<div class="note">Wetterwerte werden ab der nächsten Neuberechnung gespeichert.</div>';
  if(nb.length||na.length)h+='<div class="wy"><div class="wyh"><b>Gründe der Bewertung</b></div>'+(nb.length?nb.map((x,i)=>'<div class="wyg">'+(!one&&na.length&&!ka.includes(kb[i])?'<span class="wynew">neu</span>':'')+esc(x)+'</div>').join(''):'<div class="wyg">keine Beanstandung</div>')+
    na.filter((x,i)=>!kb.includes(ka[i])).map(x=>'<div class="wyg gone"><span class="wyoff">weggefallen</span>'+esc(x)+'</div>').join('')+'</div>';
  return h+'<style>.wy{margin:8px 0;padding:8px 10px;border-radius:10px;background:rgba(127,142,163,.09)}.wyh{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:4px}.wyr{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr) 14px minmax(0,1fr);gap:6px;align-items:center;padding:4px 0;border-top:1px solid rgba(127,142,163,.18);font-size:13px}.wyn{font-weight:600}.wyc{display:flex;gap:4px;align-items:center;flex-wrap:wrap}.wyc.old{opacity:.65}.wsy{width:22px;height:22px;flex:none;color:#12365f}.wsl{font-size:10px;font-weight:700;opacity:.7}.wya{opacity:.5}.wyg{font-size:13px;padding:3px 0}.wyg.gone{opacity:.6;text-decoration:line-through}.wynew,.wyoff{display:inline-block;font-size:10px;font-weight:700;border-radius:99px;padding:1px 7px;margin-right:6px;text-decoration:none;background:#cf2e22;color:#fff}.wyoff{background:#18864b}.dotg{display:inline-block;width:12px;height:12px;border-radius:50%;background:#aab4c0;margin-right:2px}</style>'}
function tvDraw(){const t=TV.t,ov=$('#tripview');if(!t||!ov)return;const vs=(t.vers&&t.vers.length?t.vers:[{at:t.created,sum:t.sum,path:t.path,by:'save'}]),v0=vs[0],v1=vs[vs.length-1],C=compare(v0.sum,v1.sum),one=vs.length<2;
  const past=t.t0<Date.now(),who=b=>b==='auto'?'automatisch':b==='user'?'von dir':'gespeichert';
  ov.innerHTML='<div class="card"><div class="row" style="margin-bottom:8px"><a class="btnlink" href="#fahrten" id="tv-back">← Meine Fahrten</a><button id="tv-close">zur App</button></div><h2>'+esc(t.title)+'</h2><div class="note">Start '+fDT(t.t0)+' ab '+esc(t.site.n)+' · gespeichert '+fDT(t.created)+(t.last?' · zuletzt neu gerechnet '+fDT(t.last):'')+'</div>'+
    (t.locked?'<div class="box l1" style="margin:10px 0">Mit Höhenflug wieder bearbeitbar. <a href="abo.html">Pakete</a></div>':'')+'<div class="row" style="margin:10px 0"'+(t.locked?' hidden':'')+'><button class="pri" id="tv-run"'+(TV.busy||past||t.locked?' disabled':'')+'>Jetzt mit dem neusten Wetter neu rechnen</button><span class="note" id="tv-msg">'+esc(TV.msg||(past?'Die Startzeit ist vorbei – neu rechnen ist nicht mehr möglich.':''))+'</span></div>'+
    '<div class="box l'+C.all+'" style="margin:8px 0">'+dot(C.all)+'<b>Gesamtbewertung: '+(one?word(v1.sum):C.all===2?(good(v1.sum)?'fahrbar, aber deutlich verändert – Plan neu prüfen':'nicht fahrbar'):C.all===1?(C.ch===1?'fahrbar, spürbar verändert':'fahrbar mit Vorbehalt'):'fahrbar, Plan stabil')+'</b>'+
      (one?'<div class="note">Noch keine Neuberechnung. Nach dem ersten Lauf steht hier der Vergleich mit der gespeicherten Fassung.</div>':'<div class="note">Neuster Stand ('+fDT(v1.at)+', '+who(v1.by)+') gegenüber der gespeicherten Fassung ('+fDT(v0.at)+').</div>')+'</div>'+
    '<div id="trip-map" style="height:48vh;margin:0 14px 0 0"></div><div class="note">Kräftig blau = neuste Fassung · blasser = ältere Fassungen (je älter, desto blasser) · fehlt eine Linie, war die Fahrt in dieser Fassung nicht fahrbar.</div>'+
    (one?'':'<h3>Vergleich</h3><div class="tw"><table><tr><th></th><th>Gespeichert</th><th>Neu</th><th>Änderung</th></tr>'+C.rows.map(r=>'<tr><td>'+dot(r.l)+'<b>'+r.n+'</b></td><td>'+esc(r.a)+'</td><td>'+esc(r.b)+'</td><td>'+esc(r.d)+'</td></tr>').join('')+'</table></div>'+
      (C.rows[C.rows.length-1].more.length?'<div class="note">Neue Warnungen: '+C.rows[C.rows.length-1].more.map(esc).join(' · ')+'</div>':'')+
      '<div class="note">Ampel je Zeile: grün = gleich oder nur wenig anders (bis 10 %, Landeort bis 10 km, Höhe bis 400 m) · gelb = spürbar anders · rot nur bei Wetter oder Luftraum: schlechtere Bewertung oder neue Luftraumwarnung. Änderungen an Strecke, Zeit, Höhe und Landeort sind höchstens gelb.</div>')+
    whyHtml(v0,v1,one)+
    '<h3>Alle Fassungen</h3><div class="tw"><table><tr><th>Gerechnet</th><th></th><th>Bewertung</th><th>Strecke</th><th>Fahrzeit</th><th>Grösste Höhe</th><th>Landeort</th></tr>'+vs.slice().reverse().map(v=>{const s=v.sum||{};return'<tr><td>'+fDT(v.at)+'</td><td>'+who(v.by)+'</td><td>'+dot(lvOf(s))+word(s)+'</td><td>'+(good(s)?s.dist+' km':'–')+'</td><td>'+(good(s)?hm(s.dur):'–')+'</td><td>'+(good(s)?s.maxAlt+' m':'–')+'</td><td>'+(good(s)&&s.end?s.end.lat.toFixed(2)+'°N '+s.end.lon.toFixed(2)+'°E':'–')+'</td></tr>'}).join('')+'</table></div>'+
    '<h3>Details der neusten Fassung</h3><div class="note">Vertikalprofil, Steuerplan, Wetter und METAR/TAF entlang des Fahrwegs – gerechnet mit dem aktuellen Wetter.</div><div id="tv-detail"></div>'+
    '<div class="note">Planungshilfe aus der Wetterprognose – die Entscheidung über die Fahrt liegt beim Piloten.</div></div>';
  /* volle Details (Vertikalprofile usw.) der neusten Fassung – beim Öffnen und nach jedem Neu rechnen */
  setTimeout(()=>{try{const BF=window.BWF,P=window.BWP,src=v1.path||t.path;if(!BF||!BF.routeDetail||!P||!src)return;const pts=P.dec(src);if(!pts||pts.length<2)return;
    window.BWTVK=({alpen:'alpen',weit:'weit',eco:'eco',gas:'gas'})[t.kind]||'';const gas=t.kind==='gas',R=BF.asRoute({t0:pts[0].t,path:pts},t.title+' · Fassung '+fDT(v1.at),gas?'gas':'hot',t.site);R.key='tv|'+t.id+'|'+(v1.at||0);if(gas){R.kind='gas'}BF.routeDetail(R,'#tv-detail')}catch(e){const d=$('#tv-detail');if(d)d.innerHTML='<div class="note">Details konnten nicht geladen werden: '+esc(String(e&&e.message||e))+'</div>'}},400);
  {const up=document.createElement('button');up.textContent='↑ nach oben';up.setAttribute('aria-label','Nach oben');up.style.cssText='position:fixed;right:12px;bottom:14px;z-index:9001;border-radius:99px;padding:9px 14px;box-shadow:0 2px 10px rgba(0,0,0,.25)';up.onclick=()=>ov.scrollTo({top:0,behavior:'smooth'});ov.appendChild(up)}
  $('#tv-close').onclick=()=>{document.documentElement.style.overflow='';document.body.style.overflow='';ov.remove();history.replaceState(null,'',location.pathname)};$('#tv-back').onclick=()=>{$('#tv-close').click()};$('#tv-run').onclick=tvRun;
  setTimeout(()=>{try{const lines=[],all=[];const PAL=['#c9dcea','#a9cbe3','#86b8dc','#5fa3d4','#3a92cf'];
      vs.forEach((v,i)=>{let p=null;try{p=v.path?window.BWP.dec(v.path):null}catch(e){}if(!p||p.length<2)return;const last=i===vs.length-1;all.push(...p);
        lines.push({pts:p,color:last?'#008bd2':PAL[Math.max(0,PAL.length-(vs.length-1-i))]||PAL[0],width:last?3.8:1.8,label:last?'Neu '+fDT(v.at):(i===0?'Gespeichert':'')})});
      if(!all.length)return;const pn=lines[lines.length-1].pts,p0=lines[0].pts,e1=pn[pn.length-1],e0=p0[p0.length-1],marks=[{lat:pn[0].lat,lon:pn[0].lon,label:'Start',color:'#18864b'},{lat:e1.lat,lon:e1.lon,label:'Landung neu',color:'#c0392b',kind:'land'}];
      if(lines.length>1)marks.push({lat:e0.lat,lon:e0.lon,label:'Landung gespeichert',color:'#8fa3b5',kind:'land'});
      const M=new window.VMap($('#trip-map'),{eu:true});window.BWTVMAP=M;/* für das Fahrtbriefing-PDF aus «Meine Fahrten»: die Karte fehlte dort */M.setOverlay({lines,marks},window.boundsOf(all,0.3,0.2),'trip')}catch(err){}},300)}
async function tvRun(){const t=TV.t;if(!t||TV.busy||t.locked)return;const A=window.BWA,S=W.SET,P=S.A,tzT=B.zoneOf(t),zd=x=>B.zday(x,tzT),d=Math.round((Date.parse(zd(t.t0))-Date.parse(zd(Date.now())))/864e5);
  if(d<0||t.t0<Date.now()){TV.msg='Die Startzeit ist vorbei.';return tvDraw()}if(d>7){TV.msg='Der Start liegt noch ausserhalb der Prognose (über 7 Tage) – später nochmals.';return tvDraw()}
  /* mit den Einstellungen der gespeicherten Fahrt rechnen – deine aktuellen Einstellungen danach unverändert zurücklegen */
  const keep={};SKEYS.forEach(k=>{keep[k]=S[k]===undefined?undefined:JSON.stringify(S[k])});
  const inPlace=(k,v)=>{if(S[k]&&typeof S[k]==='object'&&v&&typeof v==='object'){for(const q of Object.keys(S[k]))delete S[k][q];Object.assign(S[k],v)}else S[k]=v};
  TV.busy=true;TV.msg='Lade neustes Wetter und rechne neu … das dauert bis zu einer Minute.';tvDraw();let err='';
  try{const ts=t.set||{},st=B.zparts(t.t0,tzT),day={when:'day',dayOff:d,days:d+1,tz:tzT||undefined,tStart:String(st.h).padStart(2,'0')+':'+String(Math.floor(st.mi/15)*15).padStart(2,'0')};let res,step;/* gleiche Startzeit wie gespeichert */
    ['th','hot','std','cloud','lift'].forEach(k=>{if(ts[k])S[k]=JSON.parse(JSON.stringify(ts[k]))});
    if(t.kind==='weit'){const F=S.far;if(ts.A&&ts.A.cat!=null)S.A.cat=ts.A.cat;Object.assign(F,JSON.parse(JSON.stringify(ts.far||{})),day,{mode:'weit'});
      if(t.site.id==='cust')F.cust={n:t.site.n,lat:t.site.lat,lon:t.site.lon};else delete F.cust;
      const st=window.BWF.weitSt();st.busy=false;await window.BWF.runWeit();if(st.err)throw new Error(st.err);res=st.res||[];step=(+F.step||60)*60000}
    else if(t.kind==='gas'){const G=S.gas,st=window.BWF.FG.gas;Object.assign(G,JSON.parse(JSON.stringify(ts.gas||{})),day,{sites:[t.site.id]});
      st.busy=false;await window.BWF.runGas();if(st.err)throw new Error(st.err);res=(st.res||[]).filter(x=>x.site&&x.site.id===t.site.id);step=6*3600000}
    else if(t.kind==='eco'){const E=S.eco,st=window.BWE.ST;Object.assign(E,JSON.parse(JSON.stringify(ts.eco||{})),day,{mode:'days',lat:t.site.lat,lon:t.site.lon,name:t.site.n});
      st.busy=false;await window.BWE.run();if(st.err)throw new Error(st.err);res=st.res||[];step=(+E.step||60)*60000}
    else if(t.kind==='region'){/* Standardfahrt im gespeicherten Fenster: Bodenwetter und Windfeld des Startplatzes neu, gleiche Werte (app.js regionTrip) */
      const rr=await W.regionTrip(Object.assign({},ts.reg||{},{site:t.site,t0:t.t0,std:ts.std}));res=[rr];step=36e5}
    else{Object.assign(P,JSON.parse(JSON.stringify(ts.A||{})),day,{sites:[t.site.id],psites:[t.site.id]});if(t.site.id==='cust')P.cust=P.pcust={n:t.site.n,lat:t.site.lat,lon:t.site.lon};
      A.A.busy=false;await A.run();if(A.A.err)throw new Error(A.A.err);res=(A.A.res||[]).filter(x=>x.site&&x.site.id===t.site.id);step=(+P.step||60)*60000}
    const r=res.filter(x=>Math.abs(x.t0-t.t0)<=step/2).sort((x,y)=>Math.abs(x.t0-t.t0)-Math.abs(y.t0-t.t0))[0];
    const sum=r?sumOf(r):{ok:false,lv:2,end:null,dist:0,dur:0,maxAlt:0,warns:['zu dieser Startzeit ist kein Start mehr möglich']},path=r&&r.ok&&r.path&&r.path.length>1?window.BWP.enc(r):'';
    if(r&&!r.ok&&r.why)sum.warns=[String(r.why).slice(0,160)];
    const j=await post('/api/trips',{action:'update',id:t.id,sum,path,t1:path?r.path[r.path.length-1].t:null});if(!j.ok)throw new Error(j.reason||'Speichern nicht möglich');TV.t=j.trip;TV.msg='Neu gerechnet '+fDT(Date.now())+'.'}
  catch(e){err=W.errText?W.errText(e):String(e&&e.message||e)}
  finally{SKEYS.forEach(k=>{if(keep[k]===undefined)delete S[k];else inPlace(k,JSON.parse(keep[k]))});try{W.saveSet()}catch(e){}TV.busy=false;if(err)TV.msg='Neu rechnen nicht möglich: '+err;tvDraw()}}
async function tripView(n){const m=/#trip=([a-f0-9]+)/.exec(location.hash);if(!m)return;if(!me()){if((n||0)<10)setTimeout(()=>tripView((n||0)+1),700);return}
  try{const j=await(await fetch('/api/trips',{cache:'no-store'})).json(),t=(j.trips||[]).find(x=>x.id===m[1]);let ov=$('#tripview');if(!ov){ov=document.createElement('div');ov.id='tripview';ov.style.cssText='position:fixed;inset:0;z-index:9000;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;background:var(--bg,#f2f6fa);padding:10px 10px 90px';document.body.appendChild(ov);
      /* die Seite dahinter darf nicht mitscrollen – sonst hängt die Ansicht auf dem iPhone am Ende fest */
      document.documentElement.style.overflow='hidden';document.body.style.overflow='hidden'}
    if(!t){ov.innerHTML='<div class="card"><h2>Fahrt nicht gefunden</h2><p class="note">Sie wurde gelöscht oder ist abgelaufen.</p><a class="btnlink" href="/#fahrten">← Meine Fahrten</a></div>';return}
    TV.t=t;TV.msg='';tvDraw();
    /* neuer Wetterlauf seit der letzten Fassung (älter als 3 Stunden): beim Öffnen von selbst neu rechnen und neu bewerten */
    {const vs=t.vers||[],at=Math.max(t.last||0,vs.length?vs[vs.length-1].at:t.created||0);TV.auto=TV.auto||{};
      if(!TV.auto[t.id]&&!t.locked&&KIND[t.kind]&&t.t0>Date.now()&&Date.now()-at>3*36e5&&window.BWA){TV.auto[t.id]=1;setTimeout(tvRun,400)}}}catch(e){}}
setTimeout(()=>tripView(0),1200);window.addEventListener('hashchange',()=>tripView(0));
window.BWSYM=SYM;window.BWTRIP={snapOf,whyHtml,save,nachSave,sumOf,L,apply,compare,tripView,TV};
})();
