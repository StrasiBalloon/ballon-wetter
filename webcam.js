/* Webcams (Windy Webcams API v3) zum Startplatz und zum Landegebiet – Register «Webcams» im Reiter Wetter, rechts neben «Stationen» (flow.js ruft BWCAM.show()).
   Daten nur über /api/webcams (Server mit Schlüssel WINDY_KEY, nur für Angemeldete). Ohne Schlüssel: Hinweis «Webcams noch nicht eingerichtet».
   Bedingungen Gratis-Plan: Bilder nur mit den Adressen der Schnittstelle, nie gestreckt (nur max-width), jedes Bild verlinkt auf windy.com, Zeitraffer als Windy-Player,
   Hinweis «Webcams provided by windy.com – add new webcam» sichtbar. Bild-Adressen laufen nach 10 Minuten ab: Abruf bei jedem Öffnen (Daten ab 4 Minuten Alter werden neu geholt), «Aktualisieren» holt neue.
   «Analyse» ohne Bilderkennung: Alter der Aufnahme (älter als 1 h = veraltet), Gelände der Kamera gegenüber dem Start (Windy-Höhe falls vorhanden, sonst Höhenmodell der App),
   Nebel-/Hochnebel-Hinweis nur, wenn die Wetterdaten der gewählten Fahrt einen nennen.
   Am Fahrtag stuft der Server die Bilder ein (fog=1): Nebel auf den Bildern verschärft die Ampel, klare Bilder heben die Nebelwarnung des Modells auf (pre). */
(function(){
'use strict';
const $=(s,r)=>(r||document).querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STALE=3600e3,REFRESH=4*60e3,R_KM=30,N=8,MIN_LAND_KM=2;
const MEM={};let CTX=null,OPEN={},BOUND=false;const HOOK={where:()=>where()};/* HOOK: Einhängepunkt für Tests */
/* ---------- Ort: Startplatz und Landegebiet der gewählten Fahrt ---------- */
const num=x=>typeof x==='number'&&isFinite(x)?x:null;
function elevOf(lat,lon){try{const e=window.B&&B.elev?B.elev(lat,lon):null;return num(e)}catch(e){return null}}
function where(){const F=window.BWFL,W=window.BW,c=F&&F.cur&&F.cur();if(!c)return null;let S=null,L=null;
  try{if(c.tab==='region'){S=W&&W.S1?W.S1(W.Q.site):null;
      if(S&&window.BWFOG&&window.B&&B.evalWin){try{const A=BWFOG.analyse(S,B.evalWin(S,W.Q.day||0,W.Q.win,W.SET.th)),Ld=A&&BWFOG.landing(S,A);if(Ld&&num(Ld.lat)!=null&&num(Ld.lon)!=null)L={lat:Ld.lat,lon:Ld.lon}}catch(e){}}}
    else{const cf=F.CFG[c.tab],r=cf&&cf.sel&&window.BWF&&BWF.DETget?BWF.DETget(cf.sel):null;if(r){S=r.site||(r.path&&r.path[0])||null;const e=r.end||r.land;if(e&&num(e.lat)!=null&&num(e.lon)!=null)L={lat:e.lat,lon:e.lon}}}}catch(e){}
  if(!S||num(S.lat)==null||num(S.lon)==null)return{c,S:null,L:null};
  const el=num(S.elev)!=null?S.elev:num(S.elev0)!=null?S.elev0:elevOf(S.lat,S.lon);
  return{c,S:{lat:S.lat,lon:S.lon,n:String(S.n||c.label||'Startplatz').split(' (')[0],elev:el},L:L?{lat:L.lat,lon:L.lon,elev:elevOf(L.lat,L.lon)}:null}}
function distKm(a,b,c,d){const t=x=>x*Math.PI/180,h=Math.sin(t(c-a)/2)**2+Math.cos(t(a))*Math.cos(t(c))*Math.sin(t(d-b)/2)**2;return 12742*Math.asin(Math.min(1,Math.sqrt(h)))}
/* ---------- Analyse (ehrlich, ohne Bilderkennung) ---------- */
function age(w,now){if(!w.upd)return null;const t=Date.parse(w.upd);return isNaN(t)?null:Math.max(0,now-t)}
function ageTxt(ms){if(ms==null)return'Zeitpunkt unbekannt';const m=Math.round(ms/60e3);if(m<2)return'gerade eben';if(m<90)return'vor '+m+' min';const h=ms/3600e3;if(h<48)return'vor '+(Math.round(h*10)/10).toString().replace('.',',')+' h';return'vor '+Math.round(h/24)+' Tagen'}
function stamp(w){const t=Date.parse(w.upd||'');if(isNaN(t))return'';try{return new Date(t).toLocaleString('de-CH',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}catch(e){return''}}
function relH(w,ref){if(ref==null)return null;let e=num(w.elev),src='Windy';if(e==null){e=elevOf(w.lat,w.lon);src='Höhenmodell'}if(e==null)return null;const d=Math.round((e-ref)/10)*10;
  return{e:Math.round(e),d,src,txt:Math.abs(d)<=50?'etwa auf Starthöhe':Math.abs(d)+' m '+(d>0?'über':'unter')+' dem Start'}}
function fogHints(){const o=[],seen={};const add=t=>{t=String(t||'').replace(/\s+/g,' ').trim();if(t&&/Nebel|Hochnebel|Inversion|Dunst|Sichtweite/i.test(t)&&!seen[t]){seen[t]=1;o.push(t)}};
  try{const F=window.BWFL;if(F){const c=F.cur&&F.cur();if(c)add(c.why);const k=F.chk&&F.chk();if(k&&k.items)k.items.forEach(x=>add(x.txt))}}catch(e){}return o}
/* ---------- Abruf ---------- */
async function load(lat,lon,force,fog){const k=lat.toFixed(2)+','+lon.toFixed(2)+(fog?'|f':''),m=MEM[k];if(!force&&m&&Date.now()-m.org<REFRESH)return m;
  let r;try{r=await fetch('/api/webcams?'+new URLSearchParams(Object.assign({lat:lat.toFixed(4),lon:lon.toFixed(4),r:R_KM,n:N},fog?{fog:1}:{})),{credentials:'same-origin',cache:'no-store'})}catch(e){return{err:'net'}}
  let j=null;try{j=await r.json()}catch(e){}
  if(r.status===401)return{err:'login'};if(!r.ok||!j)return{err:(j&&j.err)||'upstream'};
  const o={cams:Array.isArray(j.cams)?j.cams:[],ai:!!j.ai,at:Date.now(),org:Date.now()-(num(j.age)||0)*1000};MEM[k]=o;return o}
/* ---------- Nebel-Einstufung der Bilder am Fahrtag: Einfluss auf die Berechnung (nur verschärfen, nie entschärfen) ---------- */
const ZL={nebel:'Nebel',hochnebel_tief:'tiefer Hochnebel',dunst:'Dunst',klar:'klar',nebelmeer_unten:'Nebelmeer unter der Kamera',unbrauchbar:'Bild nicht auswertbar'};
const FOGST={},FOG_R=15,FOG_DH=150,FOG_VALID=30*60e3,FOG_EVERY=10*60e3,FOGPT='Nebel auf Webcams sichtbar';
/* klare Bilder heben die Nebelwarnung des Modells auf (David 29.12.2026): mindestens CLR_N Kameras auf Starthöhe sicher «klar», keine mit Nebel, und das Fenster läuft oder beginnt in höchstens CLR_LEAD */
const CLR_N=2,CLR_LEAD=90*60e3,CLRPT='Nebelwarnung des Modells aufgehoben';
const hm=t=>{try{return new Date(t).toLocaleTimeString('de-CH',{hour:'2-digit',minute:'2-digit'})}catch(e){return''}};
const skey=S=>S.lat.toFixed(2)+','+S.lon.toFixed(2);
/* Auswertung: Kameras im Umkreis FOG_R km, höchstens FOG_DH m Höhenunterschied zum Start, Aufnahme höchstens 1 h alt, Bild auswertbar */
function evalFog(S,cams,now){const o={lv:0,n:0,nFog:0,nClear:0,nSure:0,clear:false,sea:[],at:now,txt:'',pt:''};if(!S||!cams)return o;
  for(const w of cams){if(!w.fog||w.fog.z==='unbrauchbar'||w.km>FOG_R)continue;const a=age(w,now);if(a==null||a>STALE)continue;
    let e=num(w.elev);if(e==null)e=elevOf(w.lat,w.lon);if(e==null||S.elev==null)continue;
    if(w.fog.z==='nebelmeer_unten'){if(e>S.elev+FOG_DH)o.sea.push({e:Math.round(e/10)*10,t:w.title});continue}
    if(Math.abs(e-S.elev)>FOG_DH)continue;o.n++;if(w.fog.z==='nebel'||w.fog.z==='hochnebel_tief')o.nFog++;else if(w.fog.z==='klar'){o.nClear++;if(w.fog.s!=='unsicher')o.nSure++}}
  o.clear=o.nFog===0&&o.nSure>=CLR_N;
  o.lv=o.nFog>=3||(o.nFog>=2&&o.nFog===o.n)?2:o.nFog>=2?1:0;
  if(o.lv)o.pt=FOGPT;
  const x=[];if(o.lv)x.push(o.nFog+' von '+o.n+' Webcams im Umkreis von '+FOG_R+' km auf ähnlicher Höhe zeigen Nebel oder tiefen Hochnebel – '+FOGPT+' ('+(o.lv===2?'rot':'mindestens gelb')+')');
  else if(o.nFog===1)x.push('Webcams: 1 von '+o.n+' Kameras sieht Nebel (einzelne Kamera, nicht gewertet)');
  else if(o.clear)x.push('Webcams: kein Nebel sichtbar ('+o.nSure+' von '+o.n+' Kameras klar, Stand '+hm(now)+')');
  else if(o.nClear&&o.n)x.push('Webcams: kein Nebel sichtbar (Stand '+hm(now)+'), aber zu wenige sichere Bilder – Nebelwarnung des Modells bleibt');
  else if(!o.n)x.push('Webcams: keine auswertbaren aktuellen Bilder auf ähnlicher Höhe im Umkreis von '+FOG_R+' km');
  if(o.sea.length)x.push('Nebelmeer unter Kamera auf '+o.sea.map(s=>s.e+' m').join(', ')+' – sagt nichts über den Startplatz');
  o.txt=x.join(' · ');return o}
/* Fahrtag: gewähltes Region-Fenster liegt heute, jetzt ist es hell (Sonnenaufgang −30 min bis Sonnenuntergang) */
function winToday(S,m){try{const tz=window.B.zoneAt?B.zoneAt(S):null;return B.zday(m.start,tz)===B.zday(Date.now(),tz)}catch(e){return false}}
function daylight(S){try{const t=Date.now(),s=B.sunTimes(t,S.lat,S.lon);return t>=s.rise-30*60e3&&t<=s.set}catch(e){return false}}
function fogCond(){try{const W=window.BW;if(!W||!W.ST||!W.ST.surf||!W.Q||!window.B)return null;const S=W.S1(W.Q.site);if(!S||num(S.lat)==null)return null;
  const e=B.evalWin(S,W.Q.day||0,W.Q.win||'am',W.SET.th);if(!e||e.past||!winToday(S,e)||!daylight(S))return null;
  const el=num(S.elev)!=null?S.elev:num(S.elev0)!=null?S.elev0:elevOf(S.lat,S.lon);return{lat:S.lat,lon:S.lon,elev:el,n:String(S.n||'').split(' (')[0]}}catch(e){return null}}
let BUSY=false;
async function autoCheck(force){if(BUSY)return;const S=fogCond();if(!S)return;const st=FOGST[skey(S)];if(!force&&st&&Date.now()-st.at<FOG_EVERY)return;BUSY=true;
  try{const r=await load(S.lat,S.lon,true,true);if(r.err||!r.ai)return;const o=evalFog(S,r.cams,Date.now()),old=st&&st.lv+'|'+st.txt;FOGST[skey(S)]=Object.assign(o,{cams:r.cams});rec(S,o);
    if(!st||old!==o.lv+'|'+o.txt)redraw()}finally{BUSY=false}}
function redraw(){try{if(window.BW&&BW.renderRegion)BW.renderRegion()}catch(e){}try{if(window.BWFL&&BWFL.refresh)BWFL.refresh()}catch(e){}try{show(true)}catch(e){}}
/* Haken in core.js evalWin: nur das gewählte Fenster von heute, nur frische Einstufung */
function adj(S,m){const st=S&&FOGST[skey(S)];if(!st||Date.now()-st.at>FOG_VALID||!st.lv||!winToday(S,m))return;
  m.lv=Math.max(m.lv,st.lv);m.why=(m.why||[]).concat([FOGPT]);m.cam={lv:st.lv,n:st.n,nFog:st.nFog}}
/* Vor-Haken in core.js evalWin: sagt das Modell Nebel (m.fogM) und die Webcams zeigen jetzt klar, entfällt die Nebelwarnung für dieses Fenster */
function pre(S,m){const st=S&&FOGST[skey(S)],now=Date.now();if(!st||now-st.at>FOG_VALID||!st.clear||st.lv||!m.fogM||!winToday(S,m)||now<m.start-CLR_LEAD)return;
  m.noFog=true;m.cam={lv:0,n:st.n,nClear:st.nSure,clear:true}}
if(window.B&&B.evalHook){B.evalHook.win=adj;B.evalHook.pre=pre}
/* Lernen: Modell gegen Webcams, höchstens einmal je Platz und Stunde (Zählung je Gegend auf dem Server, /api/camfog) */
const SENT={};function rec(S,o){try{if(!S||!o||!(o.lv>0||o.clear))return;const k=skey(S)+'|'+Math.floor(Date.now()/3600e3);if(SENT[k])return;
  const W=window.BW,Sx=W.S1(W.Q.site),e=B.evalWin(Sx,W.Q.day||0,W.Q.win||'am',W.SET.th);if(!e||e.past||Date.now()<e.start-CLR_LEAD)return;const mf=e.fogM?1:0,of=o.lv>0?1:0;if(!mf&&!of)return;SENT[k]=1;
  fetch('/api/camfog',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({lat:+S.lat.toFixed(1),lon:+S.lon.toFixed(1),mf,of})}).catch(()=>{})}catch(e){}}
function lifted(){try{const W=window.BW,S=W.S1(W.Q.site),e=B.evalWin(S,W.Q.day||0,W.Q.win||'am',W.SET.th);return!!(e&&e.noFog)}catch(e){return false}}
function fogInfo(){const S=fogCond(),st=S&&FOGST[skey(S)];return st&&Date.now()-st.at<=FOG_VALID?st:null}
/* ---------- Anzeige ---------- */
function css(){if($('#bwcam-css'))return;const s=document.createElement('style');s.id='bwcam-css';s.textContent=
'.bwcam-hd{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:0 0 6px}.bwcam-hd h2{margin:0;font-size:17px}'+
'.bwcam-c{border:1px solid var(--line,#dfe4ea);background:var(--card,#fff);border-radius:10px;margin:8px 0;padding:8px}.bwcam-r{display:flex;gap:10px;align-items:flex-start}'+
'.bwcam-th{flex:0 0 auto;display:block;line-height:0}.bwcam-th img{max-width:132px;height:auto;border-radius:6px;background:#0002}'+
'.bwcam-tx{min-width:0;flex:1}.bwcam-tx b{display:block;overflow-wrap:anywhere}.bwcam-b{display:inline-block;font-size:11px;border-radius:9px;padding:1px 8px;margin:2px 4px 0 0;border:1px solid var(--line,#dfe4ea)}'+
'.bwcam-b.old{background:#f2c200;color:#1b2733;border-color:#b97a00;font-weight:700}.bwcam-b.ok{border-color:#18864b;color:#18864b}.bwcam-b.hi{border-color:var(--acc,#007fd1);color:var(--acc,#007fd1)}.bwcam-b.ki{border-style:dashed}.bwcam-b.kif{border-color:#b97a00;color:#b97a00;font-weight:600}'+
'.bwcam-d{margin-top:8px}.bwcam-d img{max-width:100%;height:auto;display:block;border-radius:6px}.bwcam-d iframe{width:100%;aspect-ratio:16/9;border:0;border-radius:6px;background:#000}'+
'.bwcam-pl{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}.bwcam-fog{border-left:4px solid #b97a00;padding:6px 10px;margin:8px 0;background:var(--card,#fff);border-radius:6px;font-size:13px}.bwcam-ft{margin-top:12px}'+
'.bwcam-fog.none{border-left-color:var(--line,#dfe4ea)}.bwcam-fog.red{border-left-color:#cf2e22}.bwcam-sec{margin:14px 0 4px;font-size:15px}';document.head.appendChild(s)}
function card(w,ref,now,i){const a=age(w,now),old=a==null||a>STALE,rh=relH(w,ref),o=OPEN[w.id],th=w.thumb||w.img,loc=[w.city,w.region].filter(Boolean).join(', ');
  const bs=(old?'<span class="bwcam-b old">'+(a==null?'Alter unbekannt':'veraltet')+'</span>':'<span class="bwcam-b ok">aktuell</span>')+
    (rh?'<span class="bwcam-b hi" title="Kamera-Gelände '+rh.e+' m ü. M. ('+esc(rh.src)+')">'+esc(rh.txt)+(rh.src==='Höhenmodell'?' (Gelände laut Modell)':'')+'</span>':ref==null?'':'<span class="bwcam-b">Höhe der Kamera unbekannt</span>')+
    (w.fog&&ZL[w.fog.z]?'<span class="bwcam-b ki'+(/^(nebel|hochnebel_tief)$/.test(w.fog.z)?' kif':'')+'" title="Automatische Schätzung einer Bild-KI – das Bild selbst zählt">KI-Einschätzung: '+esc(ZL[w.fog.z])+(w.fog.z==='unbrauchbar'?'':' ('+esc(w.fog.s==='unsicher'?'unsicher':'sicher')+')')+'</span>':'');
  let h='<div class="bwcam-c" data-cam="'+esc(w.id)+'"><div class="bwcam-r">'+(th?'<a class="bwcam-th" data-camopen="'+esc(w.id)+'" href="'+esc(w.link||'https://www.windy.com/webcams')+'" target="_blank" rel="noopener" aria-label="Webcam gross ansehen"><img src="'+esc(th.u)+'" alt="Vorschau '+esc(w.title)+'" loading="lazy"'+(th.w?' width="'+th.w+'"':'')+(th.h?' height="'+th.h+'"':'')+' data-camimg="1"></a>':'')+
    '<div class="bwcam-tx"><b>'+esc(w.title||'Webcam')+'</b><span class="note">'+(loc?esc(loc)+' · ':'')+'<b>'+String(w.km).replace('.',',')+' km</b> vom '+esc(i)+(num(w.elev)!=null?' · '+Math.round(w.elev)+' m':'')+'</span><br>'+
    '<span class="note">Aufnahme: '+esc(ageTxt(a))+(stamp(w)?' ('+esc(stamp(w))+')':'')+'</span><br>'+bs+'<br><button type="button" data-camopen="'+esc(w.id)+'">'+(o?'Schliessen':'Gross ansehen')+'</button></div></div>';
  if(o){const im=w.img||w.thumb,pl=w.player||{},sel=o.p;
    h+='<div class="bwcam-d">'+(old?'<div class="box l1 bwcam-old"><b>Vorsicht: Aufnahme '+(a==null?'ohne bekannten Zeitpunkt':'älter als 1 h')+' – zeigt nicht die Lage jetzt.</b></div>':'')+
      (sel&&pl[sel]?'<iframe src="'+esc(pl[sel])+'" title="Windy Zeitraffer" loading="lazy" allowfullscreen referrerpolicy="origin" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"></iframe>':
        im?'<a href="'+esc(w.link||'https://www.windy.com/webcams')+'" target="_blank" rel="noopener"><img src="'+esc(im.u)+'" alt="'+esc(w.title)+'"'+(im.w?' width="'+im.w+'"':'')+(im.h?' height="'+im.h+'"':'')+' data-camimg="1"></a>':'<div class="note">Kein Bild verfügbar.</div>')+
      (w.fog&&ZL[w.fog.z]?'<div class="note">KI-Einschätzung: automatische Schätzung, kann irren – das Bild selbst zählt.</div>':'')+
      '<div class="bwcam-pl">'+[['live','Live'],['day','Zeitraffer Tag'],['month','Monat'],['year','Jahr']].filter(x=>pl[x[0]]).map(x=>'<button type="button" data-camplay="'+esc(w.id)+'" data-p="'+x[0]+'"'+(sel===x[0]?' class="pri"':'')+'>'+x[1]+'</button>').join('')+
      (sel?'<button type="button" data-camplay="'+esc(w.id)+'" data-p="">Standbild</button>':'')+(w.link?'<a href="'+esc(w.link)+'" target="_blank" rel="noopener"><button type="button">Auf windy.com öffnen ↗</button></a>':'')+'</div></div>'}
  return h+'</div>'}
function section(title,P,res,now){let h='<h3 class="bwcam-sec">'+esc(title)+'</h3>';
  if(!res)return h+'<div class="note">Lade Webcams …</div>';
  if(res.err)return h+'<div class="note">'+(res.err==='net'?'Webcams nicht geladen (keine Verbindung).':'Webcams konnten nicht geladen werden <span data-noi18n>('+esc(res.err)+')</span>.')+'</div>';
  if(!res.cams.length)return h+'<div class="note">Keine Webcam im Umkreis von '+R_KM+' km bei Windy.</div>';
  return h+res.cams.map(w=>card(w,P.elev,now,P.n||'Landegebiet')).join('')}
function box(){return $('#wx-cams')}
function paint(){const el=box();if(!el||!CTX)return;const now=Date.now(),{S,L}=CTX;
  let h='<div class="card"><div class="bwcam-hd"><h2>📷 Webcams</h2><button type="button" data-camref="1">Aktualisieren</button></div>';
  if(CTX.err==='nokey'||CTX.rs&&CTX.rs.err==='nokey')h+='<div class="box l1">Webcams noch nicht eingerichtet.</div>';
  else if(CTX.err==='login'||CTX.rs&&CTX.rs.err==='login')h+='<div class="box l1">Bitte anmelden, um Webcams zu sehen.</div>';
  else if(!S)h+='<div class="note">Noch kein Startplatz gewählt – wähle eine Fahrt, dann zeigt dieses Register die Webcams dort.</div>';
  else{const fg=fogHints(),fi=fogInfo();
    if(fi&&fi.txt)h+='<div class="bwcam-fog'+(fi.lv===2?' red':fi.lv?'':' none')+'"><b>Nebel auf den Bildern (am Fahrtag, KI-Schätzung):</b> '+esc(fi.txt)+(lifted()?' – <b>'+CLRPT+'</b>':'')+'<div class="note">KI-Schätzung – das Bild selbst zählt.</div></div>';
    h+='<div class="bwcam-fog'+(fg.length?'':' none')+'"><b>Nebel am Startplatz (aus den Wetterdaten):</b> '+(fg.length?fg.map(esc).join(' · '):'kein Nebel- oder Hochnebel-Hinweis in den Wetterdaten dieser Fahrt. Modelle unterschätzen Hochnebel oft – das Webcam-Bild ist die Gegenprobe.')+'</div>'+
      '<div class="note">Einordnung ohne eigene Bilderkennung: Alter der Aufnahme und Höhe der Kamera gegenüber dem Start. '+(fi?'Die KI-Schätzung gibt es nur am Fahrtag.':'Das Bild beurteilst du selbst.')+'</div>'+
      section('Startplatz: '+S.n+(S.elev!=null?' ('+Math.round(S.elev)+' m)':''),S,CTX.rs,now);
    if(L)h+=section('Landegebiet',{elev:L.elev,n:'Landegebiet'},CTX.rl,now)}
  h+='<div class="note bwcam-ft">Webcams provided by <a href="https://www.windy.com/" target="_blank" rel="noopener">windy.com</a> – <a href="https://www.windy.com/webcams/add" target="_blank" rel="noopener">add new webcam</a></div></div>';
  el.innerHTML=h}
async function fetchAll(force){const w=HOOK.where(),fc=fogCond();CTX={S:w&&w.S,L:null,rs:null,rl:null,err:null,at:Date.now(),k:w&&w.S?skey(w.S):''};
  if(w&&w.S&&w.L&&distKm(w.S.lat,w.S.lon,w.L.lat,w.L.lon)>=MIN_LAND_KM)CTX.L=w.L;paint();if(!CTX.S)return;
  const wantFog=!!(fc&&skey(fc)===CTX.k),c=CTX,ps=[load(c.S.lat,c.S.lon,force,wantFog).then(r=>{c.rs=r;if(r.err==='nokey'||r.err==='login')c.err=r.err;if(c===CTX)paint();if(wantFog&&!r.err&&r.ai){const o=evalFog(fc,r.cams,Date.now()),old=FOGST[c.k];FOGST[c.k]=Object.assign(o,{cams:r.cams});rec(fc,o);if(!old||old.lv!==o.lv||old.txt!==o.txt)redraw()}})];
  if(c.L)ps.push(load(c.L.lat,c.L.lon,force).then(r=>{c.rl=r;if(c===CTX)paint()}));await Promise.all(ps)}
/* Register zeigen (flow.js ruft das bei jedem Zeichnen des Registers auf): neu laden nur bei anderem Startplatz oder nach 4 Minuten */
function show(repaintOnly){css();const el=box();if(!el)return;
  if(!BOUND){BOUND=true;el.addEventListener('click',e=>{const t=e.target;
    if(t.closest('[data-camref]')){fetchAll(true);return}
    const pl=t.closest('[data-camplay]');if(pl){const id=pl.dataset.camplay;OPEN[id]=OPEN[id]||{};OPEN[id].p=pl.dataset.p||'';paint();return}
    const op=t.closest('[data-camopen]');if(op){e.preventDefault();const id=op.dataset.camopen;OPEN[id]=OPEN[id]?null:{p:''};paint()}});
    el.addEventListener('error',e=>{const im=e.target;if(im&&im.tagName==='IMG'&&im.dataset.camimg&&!im.dataset.camerr){im.dataset.camerr='1';const n=document.createElement('div');n.className='note';n.textContent='Bild abgelaufen oder nicht ladbar – «Aktualisieren» holt neue Adressen.';im.insertAdjacentElement('afterend',n)}},true)}
  const w=HOOK.where(),k=w&&w.S?skey(w.S):'';
  if(repaintOnly&&CTX){paint();return}
  if(CTX&&CTX.k===k&&Date.now()-CTX.at<REFRESH){if(!el.innerHTML)paint();return}
  fetchAll(false)}
setTimeout(()=>{try{autoCheck()}catch(e){}},4000);setInterval(()=>{try{autoCheck()}catch(e){}},45000);
window.BWCAM={show,where,hook:HOOK,age,ageTxt,relH,fogHints,evalFog,fogInfo,autoCheck,adj,pre,lifted,FOGST,STALE};
})();
