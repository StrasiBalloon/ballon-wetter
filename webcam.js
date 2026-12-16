/* Webcams (Windy Webcams API v3) zum Startplatz und zum Landegebiet – Knopf «📷 Webcams» im Reiter Wetter (flow.js mountet ihn).
   Daten nur über /api/webcams (Server mit Schlüssel WINDY_KEY, nur für Angemeldete). Ohne Schlüssel: Hinweis «Webcams noch nicht eingerichtet».
   Bedingungen Gratis-Plan: Bilder nur mit den Adressen der Schnittstelle, nie gestreckt (nur max-width), jedes Bild verlinkt auf windy.com, Zeitraffer als Windy-Player,
   Hinweis «Webcams provided by windy.com – add new webcam» sichtbar. Bild-Adressen laufen nach 10 Minuten ab: Abruf bei jedem Öffnen (Daten ab 4 Minuten Alter werden neu geholt), «Aktualisieren» holt neue.
   «Analyse» ohne Bilderkennung: Alter der Aufnahme (älter als 1 h = veraltet), Gelände der Kamera gegenüber dem Start (Windy-Höhe falls vorhanden, sonst Höhenmodell der App),
   Nebel-/Hochnebel-Hinweis nur, wenn die Wetterdaten der gewählten Fahrt einen nennen. Das Bild selbst beurteilt die App nicht. */
(function(){
'use strict';
const $=(s,r)=>(r||document).querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STALE=3600e3,REFRESH=4*60e3,R_KM=30,N=8,MIN_LAND_KM=2;
const MEM={};let OV=null,CTX=null,OPEN={};const HOOK={where:()=>where()};/* HOOK: Einhängepunkt für Tests */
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
async function load(lat,lon,force){const k=lat.toFixed(2)+','+lon.toFixed(2),m=MEM[k];if(!force&&m&&Date.now()-m.org<REFRESH)return m;
  let r;try{r=await fetch('/api/webcams?'+new URLSearchParams({lat:lat.toFixed(4),lon:lon.toFixed(4),r:R_KM,n:N}),{credentials:'same-origin',cache:'no-store'})}catch(e){return{err:'net'}}
  let j=null;try{j=await r.json()}catch(e){}
  if(r.status===401)return{err:'login'};if(!r.ok||!j)return{err:(j&&j.err)||'upstream'};
  const o={cams:Array.isArray(j.cams)?j.cams:[],at:Date.now(),org:Date.now()-(num(j.age)||0)*1000};MEM[k]=o;return o}
/* ---------- Anzeige ---------- */
function css(){if($('#bwcam-css'))return;const s=document.createElement('style');s.id='bwcam-css';s.textContent=
'.bwcam-ov{position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center}'+
'.bwcam-sh{background:var(--bg,#f4f6f8);color:var(--fg,#18212d);width:min(760px,100%);max-height:92vh;overflow:auto;border-radius:14px 14px 0 0;padding:12px 12px 20px;box-sizing:border-box}'+
'@media(min-width:760px){.bwcam-ov{align-items:center}.bwcam-sh{border-radius:14px;max-height:88vh}}'+
'.bwcam-hd{display:flex;justify-content:space-between;align-items:center;gap:8px;position:sticky;top:-12px;background:var(--bg,#f4f6f8);padding:6px 0;z-index:1}.bwcam-hd h2{margin:0;font-size:17px}'+
'.bwcam-c{border:1px solid var(--line,#dfe4ea);background:var(--card,#fff);border-radius:10px;margin:8px 0;padding:8px}.bwcam-r{display:flex;gap:10px;align-items:flex-start}'+
'.bwcam-th{flex:0 0 auto;display:block;line-height:0}.bwcam-th img{max-width:132px;height:auto;border-radius:6px;background:#0002}'+
'.bwcam-tx{min-width:0;flex:1}.bwcam-tx b{display:block;overflow-wrap:anywhere}.bwcam-b{display:inline-block;font-size:11px;border-radius:9px;padding:1px 8px;margin:2px 4px 0 0;border:1px solid var(--line,#dfe4ea)}'+
'.bwcam-b.old{background:#cf2e22;color:#fff;border-color:#cf2e22;font-weight:700}.bwcam-b.ok{border-color:#18864b;color:#18864b}.bwcam-b.hi{border-color:var(--acc,#007fd1);color:var(--acc,#007fd1)}'+
'.bwcam-d{margin-top:8px}.bwcam-d img{max-width:100%;height:auto;display:block;border-radius:6px}.bwcam-d iframe{width:100%;aspect-ratio:16/9;border:0;border-radius:6px;background:#000}'+
'.bwcam-pl{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}.bwcam-fog{border-left:4px solid #b97a00;padding:6px 10px;margin:8px 0;background:var(--card,#fff);border-radius:6px;font-size:13px}.bwcam-ft{margin-top:12px}'+
'.bwcam-fog.none{border-left-color:var(--line,#dfe4ea)}.bwcam-sec{margin:14px 0 4px;font-size:15px}';document.head.appendChild(s)}
function card(w,ref,now,i){const a=age(w,now),old=a==null||a>STALE,rh=relH(w,ref),o=OPEN[w.id],th=w.thumb||w.img,loc=[w.city,w.region].filter(Boolean).join(', ');
  const bs=(old?'<span class="bwcam-b old">'+(a==null?'Alter unbekannt':'veraltet')+'</span>':'<span class="bwcam-b ok">aktuell</span>')+
    (rh?'<span class="bwcam-b hi" title="Kamera-Gelände '+rh.e+' m ü. M. ('+esc(rh.src)+')">'+esc(rh.txt)+(rh.src==='Höhenmodell'?' (Gelände laut Modell)':'')+'</span>':ref==null?'':'<span class="bwcam-b">Höhe der Kamera unbekannt</span>');
  let h='<div class="bwcam-c" data-cam="'+esc(w.id)+'"><div class="bwcam-r">'+(th?'<a class="bwcam-th" data-camopen="'+esc(w.id)+'" href="'+esc(w.link||'https://www.windy.com/webcams')+'" target="_blank" rel="noopener" aria-label="Webcam gross ansehen"><img src="'+esc(th.u)+'" alt="Vorschau '+esc(w.title)+'" loading="lazy"'+(th.w?' width="'+th.w+'"':'')+(th.h?' height="'+th.h+'"':'')+' data-camimg="1"></a>':'')+
    '<div class="bwcam-tx"><b>'+esc(w.title||'Webcam')+'</b><span class="note">'+(loc?esc(loc)+' · ':'')+'<b>'+String(w.km).replace('.',',')+' km</b> vom '+esc(i)+(num(w.elev)!=null?' · '+Math.round(w.elev)+' m':'')+'</span><br>'+
    '<span class="note">Aufnahme: '+esc(ageTxt(a))+(stamp(w)?' ('+esc(stamp(w))+')':'')+'</span><br>'+bs+'<br><button type="button" data-camopen="'+esc(w.id)+'">'+(o?'Schliessen':'Gross ansehen')+'</button></div></div>';
  if(o){const im=w.img||w.thumb,pl=w.player||{},sel=o.p;
    h+='<div class="bwcam-d">'+(old?'<div class="note" style="color:#cf2e22"><b>Vorsicht: Aufnahme '+(a==null?'ohne bekannten Zeitpunkt':'älter als 1 h')+' – zeigt nicht die Lage jetzt.</b></div>':'')+
      (sel&&pl[sel]?'<iframe src="'+esc(pl[sel])+'" title="Windy Zeitraffer" loading="lazy" allowfullscreen referrerpolicy="origin" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"></iframe>':
        im?'<a href="'+esc(w.link||'https://www.windy.com/webcams')+'" target="_blank" rel="noopener"><img src="'+esc(im.u)+'" alt="'+esc(w.title)+'"'+(im.w?' width="'+im.w+'"':'')+(im.h?' height="'+im.h+'"':'')+' data-camimg="1"></a>':'<div class="note">Kein Bild verfügbar.</div>')+
      '<div class="bwcam-pl">'+[['live','Live'],['day','Zeitraffer Tag'],['month','Monat'],['year','Jahr']].filter(x=>pl[x[0]]).map(x=>'<button type="button" data-camplay="'+esc(w.id)+'" data-p="'+x[0]+'"'+(sel===x[0]?' class="pri"':'')+'>'+x[1]+'</button>').join('')+
      (sel?'<button type="button" data-camplay="'+esc(w.id)+'" data-p="">Standbild</button>':'')+(w.link?'<a href="'+esc(w.link)+'" target="_blank" rel="noopener"><button type="button">Auf windy.com öffnen ↗</button></a>':'')+'</div></div>'}
  return h+'</div>'}
function section(title,P,res,fog,now){let h='<h3 class="bwcam-sec">'+esc(title)+'</h3>';
  if(!res)return h+'<div class="note">Lade Webcams …</div>';
  if(res.err)return h+'<div class="note">'+(res.err==='net'?'Webcams nicht geladen (keine Verbindung).':'Webcams konnten nicht geladen werden ('+esc(res.err)+').')+'</div>';
  if(!res.cams.length)return h+'<div class="note">Keine Webcam im Umkreis von '+R_KM+' km bei Windy.</div>';
  return h+res.cams.map(w=>card(w,P.elev,now,P.n||'Landegebiet')).join('')}
function paint(){if(!OV||!CTX)return;const now=Date.now(),{S,L}=CTX,sh=$('.bwcam-sh',OV);if(!sh)return;const keep=sh.scrollTop;
  let h='<div class="bwcam-hd"><h2>📷 Webcams</h2><span><button type="button" data-camref="1">Aktualisieren</button> <button type="button" data-camx="1" aria-label="Schliessen">✕</button></span></div>';
  if(CTX.err==='nokey'||CTX.rs&&CTX.rs.err==='nokey')h+='<div class="box l1">Webcams noch nicht eingerichtet.</div>';
  else if(CTX.err==='login'||CTX.rs&&CTX.rs.err==='login')h+='<div class="box l1">Bitte anmelden, um Webcams zu sehen.</div>';
  else if(!S)h+='<div class="note">Noch kein Startplatz gewählt – wähle eine Fahrt, dann zeigt dieser Knopf die Webcams dort.</div>';
  else{const fg=fogHints();
    h+='<div class="bwcam-fog'+(fg.length?'':' none')+'"><b>Nebel am Startplatz (aus den Wetterdaten):</b> '+(fg.length?fg.map(esc).join(' · '):'kein Nebel- oder Hochnebel-Hinweis in den Wetterdaten dieser Fahrt. Modelle unterschätzen Hochnebel oft – das Webcam-Bild ist die Gegenprobe.')+'</div>'+
      '<div class="note">Einordnung ohne Bilderkennung: Alter der Aufnahme und Höhe der Kamera gegenüber dem Start. Das Bild beurteilst du selbst.</div>'+
      section('Startplatz: '+S.n+(S.elev!=null?' ('+Math.round(S.elev)+' m)':''),S,CTX.rs,fg,now);
    if(L)h+=section('Landegebiet',{elev:L.elev,n:'Landegebiet'},CTX.rl,fg,now)}
  h+='<div class="note bwcam-ft">Webcams provided by <a href="https://www.windy.com/" target="_blank" rel="noopener">windy.com</a> – <a href="https://www.windy.com/webcams/add" target="_blank" rel="noopener">add new webcam</a></div>';
  sh.innerHTML=h;sh.scrollTop=keep}
async function fetchAll(force){const w=HOOK.where();CTX={S:w&&w.S,L:null,rs:null,rl:null,err:null};
  if(w&&w.S&&w.L&&distKm(w.S.lat,w.S.lon,w.L.lat,w.L.lon)>=MIN_LAND_KM)CTX.L=w.L;paint();if(!CTX.S)return;
  const ps=[load(CTX.S.lat,CTX.S.lon,force).then(r=>{CTX.rs=r;if(r.err==='nokey'||r.err==='login')CTX.err=r.err;paint()})];
  if(CTX.L)ps.push(load(CTX.L.lat,CTX.L.lon,force).then(r=>{CTX.rl=r;paint()}));await Promise.all(ps)}
function close(){if(OV){OV.remove();OV=null}document.removeEventListener('keydown',key);const b=$('[data-bwcam-btn]');if(b)try{b.focus()}catch(e){}}
function key(e){if(e.key==='Escape')close()}
function open(){css();close();OPEN={};OV=document.createElement('div');OV.className='bwcam-ov';OV.innerHTML='<div class="bwcam-sh" role="dialog" aria-modal="true" aria-label="Webcams"></div>';document.body.appendChild(OV);document.addEventListener('keydown',key);
  OV.addEventListener('click',e=>{const t=e.target;if(t===OV||t.closest('[data-camx]')){close();return}
    if(t.closest('[data-camref]')){fetchAll(true);return}
    const pl=t.closest('[data-camplay]');if(pl){const id=pl.dataset.camplay;OPEN[id]=OPEN[id]||{};OPEN[id].p=pl.dataset.p||'';paint();return}
    const op=t.closest('[data-camopen]');if(op){e.preventDefault();const id=op.dataset.camopen;OPEN[id]=OPEN[id]?null:{p:''};paint();return}
    const im=t.closest('img[data-camimg]');if(im&&!im.closest('a'))return});
  OV.addEventListener('error',e=>{const im=e.target;if(im&&im.tagName==='IMG'&&im.dataset.camimg&&!im.dataset.camerr){im.dataset.camerr='1';const n=document.createElement('div');n.className='note';n.textContent='Bild abgelaufen oder nicht ladbar – «Aktualisieren» holt neue Adressen.';im.insertAdjacentElement('afterend',n)}},true);
  fetchAll(false);const b=$('[data-camx]',OV);if(b)try{b.focus()}catch(e){}}
/* Knopf in den Reiter Wetter setzen (flow.js ruft das bei jedem Zeichnen auf) */
function mount(el){if(!el)return;const w=HOOK.where();if(!w){if(el.innerHTML)el.innerHTML='';return}
  if(el.querySelector('[data-bwcam-btn]'))return;el.innerHTML='<div class="row" style="margin:0 0 10px"><button type="button" data-bwcam-btn="1">📷 Webcams</button></div>';
  el.querySelector('[data-bwcam-btn]').addEventListener('click',open)}
window.BWCAM={mount,open,close,where,hook:HOOK,age,ageTxt,relH,fogHints,STALE};
})();
