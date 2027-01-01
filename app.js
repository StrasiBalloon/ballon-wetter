/* Versionsnummer: bei jeder Veröffentlichung erhöhen (auch C in sw.js). */
window.BW_VER={v:'3.0.0',d:'2026-12-24'};
/* Ballon-Wetter – Daten laden, Oberfläche. Rechenkern: core.js (B), Karte: map.js (VMap, MapData). */
(function(){
'use strict';
const B=window.B,MD=window.MapData,clamp=B.clamp;
const $=s=>document.querySelector(s);
{const e=$('#ver');if(e){e.textContent='v'+window.BW_VER.v;e.title='Version '+window.BW_VER.v+' vom '+window.BW_VER.d.split('-').reverse().join('.')}}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* Formatierer je Zone und Form merken (neu anlegen ist teuer; gleiche Ausgabe) */
const FTC=new Map(),fT=(ms,o)=>{const tz=B.TZ,k=tz+'|'+JSON.stringify(o);let f=FTC.get(k);if(!f){f=new Intl.DateTimeFormat('de-CH',Object.assign({timeZone:tz},o));if(FTC.size>60)FTC.clear();FTC.set(k,f)}return f.format(ms)};
/* Uhrzeiten in der Ortszeit des Startorts (ST.ltz = B.Z.site, gesetzt beim Zeichnen der Ansicht), im Profil wahlweise UTC («14:55 Z») */
const fHM=ms=>fT(ms,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+(B.Z&&B.Z.utc?' Z':'');
const fDay=ms=>fT(ms,{weekday:'short',day:'2-digit',month:'2-digit'});
const fDH=ms=>fDay(ms)+' '+fHM(ms);
const hm=ms=>{const m=Math.round(ms/60000);return Math.floor(m/60)+':'+String(m%60).padStart(2,'0')+' h'};
const p2=x=>String(x).padStart(2,'0');
const LVN=['Go','mit Einschränkungen','nicht fahrbar'];
/* R-03: fehlen Ampelwerte (nd = Liste aus B.evalWin/evalHour) und ist die Stufe nicht Rot, zeigt die Ampel den eigenen Zustand «Daten fehlen» (grau mit ?), nie Grün */
const isNd=(lv,nd)=>!!(nd&&nd.length&&lv<2),lvT=(lv,nd)=>isNd(lv,nd)?'Daten fehlen':LVN[lv];
const sBadge=e=>window.BWSW?window.BWSW.badge(e):'',sNote=e=>window.BWSW?window.BWSW.note(e):'';
/* Startplatz-Karten der Region (David 30.12.2026, nach seiner zweiten App): kleine Karte mit drei Fahrhöhen, Richtung und Distanz, darunter die Bodenwerte des Fensters.
   Wind je Startplatz aus dem schon geladenen Feld seiner Gruppe (erstes Modell, das die Zeit deckt), sonst aus dem Höhenprofil – kein Abruf. */
/* Höhen in ft über Meer (David 31.12.2026: 2000–10000 ft); was unter 250 ft über dem Startplatz läge, entfällt */
const SCARD=[[2000,'#3fbf7f'],[4000,'#f2a33a'],[6000,'#4aa8f0'],[8000,'#b07cf0'],[10000,'#e8607a']];
function siteWindFn(x,t0,t1){try{const g=groupOf(x),fd=ST.fields[g.id];if(fd)for(const m of modelsAt(g)){const F=fd.m[m[0]];if(m[0]!=='mb'&&F&&!F.err&&B.fieldCovers(F,t0,t1))return(a,b,z,t)=>B.windF(F,a,b,z,t)}
  const P=ST.prof[x.id];if(P&&P.t&&t0<=P.t[P.t.length-1])return(a,b,z,t)=>B.windS(P,t,z)}catch(e){}return null}
/* Kartenausschnitt als SVG mit OpenStreetMap-Kacheln (höchstens rund ein Dutzend), Linien obenauf; ohne Netz bleibt der ruhige Grund mit den Linien */
function miniMap(start,lines){const W=320,H=180,all=[start];lines.forEach(l=>l.pts.forEach(p=>all.push(p)));
  const mx=(lon,z)=>(lon+180)/360*256*Math.pow(2,z),my=(lat,z)=>{const r=lat*Math.PI/180;return(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*256*Math.pow(2,z)};
  const la=all.map(p=>p.lat),lo=all.map(p=>p.lon),la0=Math.min.apply(null,la),la1=Math.max.apply(null,la),lo0=Math.min.apply(null,lo),lo1=Math.max.apply(null,lo);let z=13;
  for(;z>4;z--){if(mx(lo1,z)-mx(lo0,z)<=W*0.72&&my(la0,z)-my(la1,z)<=H*0.66)break}
  const cx=(mx(lo0,z)+mx(lo1,z))/2,cy=(my(la0,z)+my(la1,z))/2,x0=cx-W/2,y0=cy-H/2,n=Math.pow(2,z),X=(p)=>(mx(p.lon,z)-x0).toFixed(1),Y=(p)=>(my(p.lat,z)-y0).toFixed(1);let im='';
  for(let tx=Math.floor(x0/256);tx<=Math.floor((x0+W)/256);tx++)for(let ty=Math.floor(y0/256);ty<=Math.floor((y0+H)/256);ty++){if(ty<0||ty>=n)continue;
    im+='<image href="https://tile.openstreetmap.org/'+z+'/'+(((tx%n)+n)%n)+'/'+ty+'.png" x="'+(tx*256-x0).toFixed(1)+'" y="'+(ty*256-y0).toFixed(1)+'" width="256.5" height="256.5"/>'}
  const ln=lines.map((l,i)=>'<polyline points="'+l.pts.map(p=>X(p)+','+Y(p)).join(' ')+'" fill="none" stroke="'+l.c+'" stroke-width="'+(l.main?4:2.6)+'" stroke-linecap="round" stroke-linejoin="round"/>'+l.pts.filter(p=>p.min>0&&p.min%15===0).map(p=>'<circle cx="'+X(p)+'" cy="'+Y(p)+'" r="'+(l.main?4:3)+'" fill="'+l.c+'" stroke="#0b1524" stroke-width="1.2"/>').join('')).join('');
  return'<svg class="mmap" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="'+W+'" height="'+H+'" class="mmbg"/><g class="mmt">'+im+'</g>'+ln+'<circle cx="'+X(start)+'" cy="'+Y(start)+'" r="6.5" fill="#f2a33a" stroke="#fff" stroke-width="2.5"/><text x="'+(W-5)+'" y="'+(H-5)+'" text-anchor="end" class="mmat">© OpenStreetMap</text></svg>'}
function siteCard(x,th,best){const e=x.e,s=x.s,t0=e.start,dur=Math.max(60,Math.min(+Q.dur||60,120)),wf=siteWindFn(s,t0,t0+dur*60000),uw=v=>v==null||!isFinite(v)?'–':(window.U?window.U.fmt('wind',v/3.6):Math.round(v)+' km/h'),cl=(v,go,no)=>v==null?'':v>=no?' l2':v>go?' l1':' l0';
  let map='',dir='',w2=null;
  if(wf){try{const lines=SCARD.filter(h=>h[0]*0.3048>=s.elev+75).map((h,i)=>({pts:B.traj(wf,s.lat,s.lon,h[0]*0.3048,t0,dur,5),c:h[1],main:i===0})),m=lines[0].pts,E=m[m.length-1],d=B.dist(s.lat,s.lon,E.lat,E.lon);
      if(lines.every(l=>l.pts.length>1&&l.pts.every(p=>isFinite(p.lat)&&isFinite(p.lon)))){map=miniMap({lat:s.lat,lon:s.lon},lines);
        let pl='';try{pl=window.BWF&&window.BWF.placeTxt?window.BWF.placeTxt(E.lat,E.lon):''}catch(er){}
        dir='<div class="scdir">'+esc('Richtung')+' <b>'+B.rose(B.bearing(s.lat,s.lon,E.lat,E.lon))+'</b> · '+(window.U?window.U.fmt('dist',d):Math.round(d)+' km')+(pl&&!/°/.test(pl)?' · '+esc(pl):'')+'</div>'}
      const w=wf(s.lat,s.lon,s.elev+610,t0);if(w&&isFinite(w[0]))w2=Math.hypot(w[0],w[1])*3.6}catch(er){}}
  const T=s.h&&s.h.temperature_2m&&e.idx&&e.idx.length?s.h.temperature_2m[e.idx[0]]:null,tile=(k,v,c)=>'<span class="sct'+(c||'')+'"><small>'+esc(k)+'</small><b>'+v+'</b></span>';
  return'<button type="button" class="sitec sitex l'+e.lv+(s.id===Q.site?' sel':'')+(x===best?' best':'')+'" data-site="'+esc(s.id)+'"'+(s.id===Q.site?' aria-pressed="true"':'')+(e.why.length?' title="'+whyT(e.why)+'"':'')+'>'+
    '<span class="schd"><b>'+esc(s.n.split(' (')[0])+'</b>'+(s.g==='Berg'?' <span class="note">'+esc('Berg')+'</span>':'')+(x===best?' <span class="chip l0">'+esc('bester')+'</span>':'')+'<span class="scv">'+lamp(e.lv,e.past,e.nd)+sBadge(e)+'</span></span>'+
    '<small class="scwhy">'+esc(e.why.length?whyW(e.why):(e.lv?'Vorbehalt':'keine Beanstandung'))+(s.g==='Berg'&&e.drift?' · '+esc('Fahrt nach')+' '+B.rose(e.drift.hd):'')+'</small>'+map+dir+
    '<span class="scts">'+tile('Bodenwind',uw(e.wind),cl(e.wind,th.wGo,th.wNo))+tile('Böen',uw(e.gust),cl(e.gust,th.gGo,th.gNo))+tile('Wind in 2000 ft',uw(w2))+tile('Regen',e.precip==null?'–':(Math.round(e.precip*10)/10).toFixed(1)+' mm',e.precip==null?'':e.precip>=0.1?' l1':' l0')+tile('Temperatur',T==null?'–':(window.U?window.U.fmt('temp',T,{dec:0}):Math.round(T)+' °C'))+'</span></button>'}
/* Reiter «Favoriten» (David 31.12.2026): Übersicht der Favoriten-Startplätze – je Startplatz die nächsten Tage mit zwei Balken (Morgen, Abend) und das beste Fenster.
   Nur aus dem schon geladenen Bodenwetter (ST.surf), kein Abruf. Ohne Favoriten: die ersten vier Startplätze mit dem Hinweis auf den Stern. */
/* Favoriten direkt im Reiter verwalten (David 1.1.2027: «Die Favoriten-Verwaltung muss noch einfacher sein» – «Direkt im Reiter»): Stern an jeder Karte (ein Tipp
   entfernt den Favoriten), die übrigen Startplätze als Knöpfe mit Stern (ein Tipp macht sie zum Favoriten), ein neuer Ort über die Suche – ohne Umweg über «Mein Profil». */
function favManage(){const own=Array.isArray(SET.sites)?SET.sites.filter(s=>s&&!s.only&&isFinite(+s.lat)&&isFinite(+s.lon)):[],rest=own.filter(s=>!s.fav);
  return'<div class="favmg">'+(rest.length?'<div class="favmr"><span class="note">Weitere Startplätze</span>'+rest.slice(0,40).map(s=>'<button type="button" class="favadd" data-favtog="'+esc(String(s.id))+'" aria-pressed="false" title="Als Favorit speichern"><i aria-hidden="true">☆</i> <span data-noi18n>'+esc(String(s.n||'').split(' (')[0])+'</span></button>').join('')+'</div>':'')+
    '<div class="favmr"><button type="button" class="'+(ST.favAdd?'sec':'pri')+'" data-favnew="1" aria-expanded="'+!!ST.favAdd+'">'+(ST.favAdd?'Fertig':'+ Ort hinzufügen')+'</button>'+(own.length?'<a class="note" href="profil.html#startplaetze">umbenennen oder löschen im Profil</a>':'')+'</div>'+
    (ST.favAdd?'<div class="favnew">'+pickBox('fav')+'</div>':'')+'</div>'}
function favHtml(){const th=SET.th;if(ST.surfErr&&!ST.surf)return'<p class="note">'+esc(errText(ST.surfErr))+'</p>'+favManage();if(!ST.surf)return'<p class="note">Lade Wetter der Startplätze …</p>'+favManage();
  let L=ST.surf.filter(s=>s.fav&&s.daily&&s.daily.time);const none=!L.length;if(none)L=ST.surf.filter(s=>s.daily&&s.daily.time).slice(0,4);
  if(!L.length)return'<p class="note">Noch keine Startplätze. Füge hier deinen ersten Ort hinzu.</p>'+favManage();
  const uw=v=>v==null||!isFinite(v)?'–':(window.U?window.U.fmt('wind',v/3.6):Math.round(v)+' km/h');
  return'<div class="favg">'+L.map(S=>{const nd=Math.min(5,S.daily.time.length);let best=null;const D=[];
    for(let d=0;d<nd;d++){const E={am:B.evalWin(S,d,'am',th),pm:B.evalWin(S,d,'pm',th)},any=E.am||E.pm;if(!any||(!E.am||E.am.past)&&(!E.pm||E.pm.past))continue;
      for(const w of['am','pm']){const e=E[w];if(e&&!e.past&&(!best||e.lv<best.e.lv))best={e,d,w}}D.push({d,E,t:any.start})}
    if(!best)return'';const e=best.e,
      cell=(x,w)=>{const y=x.E[w];if(!y)return'<span></span>';return'<button type="button" class="tslot '+(y.past?'lx':'l'+y.lv)+'" data-favgo="'+esc(S.id)+'|'+x.d+'|'+w+'"'+(y.past?' disabled':'')+' title="'+esc(fDay(y.start)+' '+(w==='am'?'Morgen':'Abend')+' '+wHr(y)+(y.past?'':' · '+['Go','Vorbehalt','No-Go'][y.lv]))+'"><i class="'+(y.past?'lx':'l'+y.lv)+'"></i></button>'};
    /* Raster: Spalten = Tage, Zeilen = Morgen und Abend */
    const grid='<div class="favm" style="grid-template-columns:auto repeat('+D.length+',minmax(30px,1fr))"><span></span>'+D.map(x=>'<small title="'+esc(fDay(x.t))+'">'+esc(fDay(x.t).split(',')[0].replace('.',''))+'</small>').join('')+
      '<b>'+esc('Morgen')+'</b>'+D.map(x=>cell(x,'am')).join('')+'<b>'+esc('Abend')+'</b>'+D.map(x=>cell(x,'pm')).join('')+'</div>';
    return'<div class="favc l'+e.lv+'" data-favsite="'+esc(S.id)+'"><div class="favhd"><button type="button" class="favh" data-favgo="'+esc(S.id)+'|'+best.d+'|'+best.w+'"><span>'+esc(S.n.split(' (')[0])+'</span>'+lamp(e.lv,e.past,e.nd)+'</button>'+favStar(S.id)+'</div>'+
      '<div class="favb"><b>'+fDay(e.start)+' '+(best.w==='am'?'Morgen':'Abend')+' '+wHr(e)+'</b>'+(e.why.length?' · '+esc(whyW(e.why)):'')+'</div>'+
      '<div class="favv">'+esc('Bodenwind')+' '+uw(e.wind)+' · '+esc('Böen')+' '+uw(e.gust)+'</div>'+grid+'</div>'}).join('')+'</div>'+
    (none?'<p class="note">Markiere Startplätze mit dem Stern als Favorit – dann stehen nur sie hier.</p>':'')+favManage()}
document.addEventListener('click',ev=>{const b=ev.target&&ev.target.closest&&ev.target.closest('[data-favgo]');if(!b)return;const a=b.dataset.favgo.split('|');if(!S1(a[0]))return;
  Q.site=a[0];Q.day=+a[1];Q.win=a[2];Q.hour=null;ST.winPick=1;try{renderRegion();ensureSite()}catch(e){}try{if(window.BWFL)window.BWFL.go('region','res')}catch(e){}});
/* Höhe der Reiterleiste für die klebende Zeitleiste */
const navH=()=>{try{const n=document.querySelector('nav');if(n&&n.offsetHeight)document.documentElement.style.setProperty('--navh',n.offsetHeight+'px')}catch(e){}};try{addEventListener('resize',navH)}catch(e){}
/* Modelle einig? (strasiwx-calc agree) – ein Wort je Fenster; ohne Strasi-Daten (ausserhalb Europas, noch nicht geladen) nichts */
const agrOf=e=>e&&!e.past&&e.strasi&&e.strasi.agree||null,agrTxt=e=>{const a=agrOf(e);return a?(a.lv===2?'Modelle stark uneinig':a.lv===1?'Modelle uneinig':'Modelle einig'):''};
/* Steuerbereich als Keil (Norden oben) mit einem Satz */
function steerHtml(sr,upTo){const c=20,r=16,pt=d=>{const a=d*Math.PI/180;return(c+r*Math.sin(a)).toFixed(1)+' '+(c-r*Math.cos(a)).toFixed(1)},wide=Math.max(sr.span,6),a0=sr.span<6?sr.from-3:sr.from,a1=a0+wide;
  const svg='<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" stroke-opacity=".35"/><path d="M20 1v5" stroke="currentColor" stroke-width="1.5"/><path d="M20 20L'+pt(a0)+'A'+r+' '+r+' 0 '+(wide>180?1:0)+' 1 '+pt(a1)+'Z" fill="var(--acc)" fill-opacity=".55" stroke="var(--acc)"/></svg>';
  return'<div class="steer">'+svg+'<span><b>Steuerbereich</b> 250 ft – '+esc(upTo||'3000 ft')+': <b>'+sr.span+'°</b> · '+(sr.span<6?'alle Höhen nach '+B.rose(sr.from):'Fahrt nach '+B.rose(sr.from)+' bis '+B.rose(sr.to))+'</span></div>'}
const lamp=(lv,past,nd)=>'<span class="lamp l'+(past?'x':isNd(lv,nd)?'nd':lv)+'" title="'+(past?'vorbei':lvT(lv,nd))+'" role="img" aria-label="'+(past?'vorbei':lvT(lv,nd))+'"></span>';
const chip=(lv,past,nd)=>past?'<span class="chip lx">vorbei</span>':'<span class="chip l'+(isNd(lv,nd)?'nd':lv)+'"><i class="dot"></i>'+lvT(lv,nd)+'</span>';
/* Zahl gerundet oder «–», wenn der Wert fehlt (nie «0») */
const rN=(v,d)=>v==null||!isFinite(v)?'–':d?(+v).toFixed(d):String(Math.round(v));
const arrow=(u,v,col)=>'<span class="ar" style="transform:rotate('+Math.round(B.heading(u,v))+'deg);color:'+col+'">↑</span>';
const spCol=sp=>sp<10?'var(--go)':sp<20?'#6f9a12':sp<35?'var(--warn)':sp<55?'#d9641a':'var(--no)';

/* ---------- Stammdaten & Einstellungen ---------- */
const SITES0=window.SITES_TPL_BLASER||[],HASLE=SITES0[0];
const MODELS=[['icon_d2','ICON-D2','#18864b'],['icon_eu','ICON-EU','#235fb5'],['ecmwf_ifs025','ECMWF','#cf2e22'],['gfs_seamless','GFS','#b97a00'],['mb','meteoblue','#7b3fb5']];
/* E4: Modelle je Platz – Regionalmodelle nur, wo sie das Windfeld (±50 km) ganz abdecken (B.MODCOV); ohne ICON-D2/-EU dafür ICON global */
const MODG=['icon_global','ICON global','#18864b'];
function modelsAt(g){if(!g)return MODELS;const b=[g.lat-0.5,g.lat+0.5,g.lon-0.75,g.lon+0.75],L=MODELS.filter(m=>B.modelCovers(m[0],b));return L.some(m=>/^icon_/.test(m[0]))?L:[MODG].concat(L)}
const FANCOL=(window.BWKW&&window.BWKW.FANCOL)||['#444b55','#235fb5','#18864b','#b97a00','#d9641a','#cf2e22','#8e24aa','#5d2a86'];
const LS={get(k){try{return localStorage.getItem(k)}catch(e){return null}},del(k){try{localStorage.removeItem(k)}catch(e){}},
  keys(pre){const o=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith(pre))o.push(k)}}catch(e){}return o},
  set(k,v){for(const pre of[null,'bw2c|','bw2o|']){if(pre)LS.keys(pre).forEach(LS.del);try{localStorage.setItem(k,v);return true}catch(e){}}return false}};
const SET=Object.assign({th:Object.assign({},B.TH0),wald:[47.00582,7.70335],auto:true,A:{ceil:6000,maxH:6,sunBuf:30,fogBase:200,clr:300,margin:2,desc:2.5,flatMax:350,step:60,model:'best_match',cat:Object.fromEntries(B.CATS.map(c=>[c[0],c[2]]))}},(()=>{try{return JSON.parse(LS.get('bw2set'))||{}}catch(e){return{}}})());
SET.th=B.thFix(SET.th);
SET.reg=Object.assign({when:'days',days:7,daysN:7},SET.reg);
const inReg=d=>SET.reg.when==='day'?d===(+SET.reg.dayOff||0):d<(+SET.reg.days||7);
/* Wolkenregel für alle Rechnungen: Fahrhöhe wolkenfrei (Bedeckung unter cov %), Durchsteigen höchstens thru m */
SET.cloud=Object.assign({on:true,cov:60,thru:300},SET.cloud);
/* Heissluftballon: Hülle und Gasvorrat; Fahrzeit aus dem Vorrat begrenzt alle Heissluft-Rechnungen */
/* ---------- Heissluft-Flotte, Flaschen und Tragkraft – nach der Blaser-Tabelle „Tragkraft.xlsm“ ----------
   Ballone mit Kennzeichen: Volumen, max. Abfluggewicht, Korb, Brenner, Hülle, Kleinmaterial und Standard-Flaschen aus dem Blatt „Ballone“.
   Typen ohne Kennzeichen (B-55, M-130, M-145): Hüllen- und Korbgewicht nach Angabe Blaser, Volumen/MTOW Ultramagic-Handbuch,
   Brenner BMK-008 einfach 15 kg, MK-32 doppelt 24 kg. */
const CYL0=window.CYL_TPL||{};
/* Gasverbrauch (Liter/h) bei −10 … 25 °C (Temperatur auf 2000 m ü. M.) und Bezugsmasse; skaliert mit dem Startgewicht */
const GASV={M120:{ref:1365,lh:[87.2,94,100,107,118,119,128,134.8]},BWW:{ref:1365,lh:[50,55,60,65,70,75,80,85]},B70:{ref:686,lh:[46,52,58,64,70,76,82,88]}};
const FLEET0=(window.FLEET_TPL_BLASER||[]).map(b=>Object.assign({},b,{cyl:Object.assign({},b.cyl)}));
FLEET0.forEach(b=>b.typ=b.id);
const o2Kg=n=>Math.ceil(Math.max(1,n)/2)*8;/* Sauerstoff: 8 kg für bis 2 Personen, 16 kg für 3–4 Personen an Bord */
/* eigene Heissluftballone (Einstellungen → Tragkraft): gleiche Felder wie die Flotte; Gasverbrauch nach Grösse */
/* Flotte des Kontos: eigene Ballone (SET.hot.custom, verwaltet unter «Mein Profil») und – für Team/Admin und bestehende Geräte – die Vorlage Blaser */
const fleetTpl=()=>SET.fleetTpl==='blaser'||(SET.fleetTpl==null&&!(window.__bwPre&&window.__bwPre.s==null));
const fleet=()=>(fleetTpl()?FLEET0.map(b=>Object.assign({},b,{isTpl:1})):[]).concat(((SET.hot&&SET.hot.custom)||[]).map(b=>Object.assign({vol:3000,mtow:1200,bask:40,burn:24,env:90,misc:10,cyl:{WK:2},o2:false,src:'eigener Ballon'},b,{gas:(+b.vol||3000)>2500?'M120':'B70',typ:b.id,own:1})));
/* Anzeige in Auswahllisten: «Kennung · Typ», damit man den Ballon schnell findet (Kennung aus «Mein Profil», sonst nur der Name) */
const ballLbl=b=>b?((b.reg?b.reg+' · ':'')+(b.lbl||b.id)):'';
const fixBall=id=>{const F=fleet();if(F.some(b=>b.id===id))return id;if(!F.length)return id;if(fleetTpl())return/B-70/.test(id)?'B-70':/B-55/.test(id)?'B-55':/M-14/.test(id)?'M-145':'M-120';return F[0].id};
SET.hot=Object.assign({ball:'M-120',res:20,useFuel:false,fleet:{},cyl:{}},SET.hot);SET.hot.ball=fixBall(SET.hot.ball);if(SET.hot.fleet&&SET.hot.fleet['M-140']){SET.hot.fleet['M-145']=SET.hot.fleet['M-140'];delete SET.hot.fleet['M-140']}
SET.lift=Object.assign({ball:'M-120',mix:null,fill:100,pilot:100,pax:'',bag:7,qnh:1013,hLow:1000,tLow:8.5,hHigh:2000,tHigh:2,hmax:2000,tenv:80,dur:2,auto:true},SET.lift);SET.lift.ball=fixBall(SET.lift.ball);
/* ohne eigenen Ballon: Beispielwerte M-120 der Vorlage, deutlich als Beispiel gekennzeichnet (b.demo) */
const ballOf=id=>{const F=fleet(),b=F.find(x=>x.id===id)||F[0]||Object.assign({},FLEET0[2],{id:'Beispielballon (Vorlage M-120)',demo:1}),o=(SET.hot.fleet||{})[b.id]||{};const r=Object.assign({},b,o,{cyl:Object.assign({},o.cyl||b.cyl)});legacyOf(r,b,o);return r};
/* Migration der alten Teamvorlage (Höchstmasse 686/1365 kg ohne Korb-Kombination): nicht still überschreiben – Hinweis «übernehmen?»,
   aber die Ampel rechnet bis zur Bestätigung mit der tieferen Grenze laut Handbuch (r.tpl der neuen Vorlage) */
function legacyOf(r,b,o){const ALT=window.FLEET_TPL_BLASER_ALT||{},N=(window.FLEET_TPL_BLASER||[]);if(r.tpl&&!o.mtow)return;
  for(const id in ALT){const a=ALT[id],n=N.find(x=>x.id===id);if(!n||!n.tpl)continue;
    const fromTpl=b.id===id&&o.mtow!=null&&o.mtow>n.mtow,copy=!b.isTpl&&!b.tpl&&Math.abs((+r.vol||0)-a.vol)<1&&+r.mtow===a.mtow;
    if(fromTpl||copy){r.legacy={id,alt:+r.mtow,neu:n.mtow,korb:n.korb,src:n.tpl.src,own:copy};r.tpl=n.tpl;return}}}
/* Rot (Grenze): Höchstmasse = Minimum aus Hüllen-MTOM und Lmax der Kombination, Mindestlandemasse/Mindest-Abflugmasse, nicht zulässiger Brenner.
   Gelb (Hinweis, hint:1): Korb-Zuladung und Insassenzahl laut Handbuch – Entscheid David 12.12.2026, gilt für alle Ballone.
   Belegte Grenzen einer Ballon-Kombination: Höchstmasse (Minimum aus Hüllen-MTOM und Lmax Hülle/Korb), Korb-Zuladung und Insassen (Tekno 39.D),
   Mindestlandemasse/Mindest-Abflugmasse, zulässige Brenner. Jede Warnung mit Quelle. */
function occMax(occ,n){let any=0,ins=0;for(const [i,out,m] of occ){if(out.includes(0)&&n<=i)ins=Math.max(ins,m);if(out.some(o=>n-o>=0&&n-o<=i))any=Math.max(any,m)}return{any,ins}}
function tplChecks(b,total,nCyl,occN,burn){const T=b.tpl,W=[];if(!T)return W;const lim=Math.min(T.lim||Infinity,T.mtom||Infinity);
  if(isFinite(lim)&&total>lim)W.push({k:'over',kg:lim,src:T.lmaxSrc||T.src});const lo=T.mintom||T.mlm;if(lo&&total<lo)W.push({k:T.mintom?'mintom':'mlm',kg:lo,src:T.src});
  const K=T.korb;if(K){const load=total-(+b.env||0)-(+b.bask||0)-(+b.burn||0);if(K.maxLoad&&load>K.maxLoad)W.push({k:'korb',hint:1,korb:K.k,kg:K.maxLoad,ist:load,src:K.src});
    if(K.occ){const m=occMax(K.occ,nCyl);if(occN>m.any)W.push({k:'occ',hint:1,n:m.any,ist:occN,src:K.src});else if(occN>m.ins)W.push({k:'occAussen',hint:1,n:m.ins,ist:occN,src:K.src})}}
  if(b.burnOk&&burn&&!b.burnOk.includes(+burn))W.push({k:'burn',src:(b.hinw||{}).burn||''});return W}
const cylOf=k=>Object.assign({},CYL0[k]||CYL0.WK,(SET.hot.cyl||{})[k]||{});
const isaP=h=>101325*Math.pow(1-2.25577e-5*h,5.25588);
/* Rechenweg wie Blatt „Tragkraft“: Temperaturgradient aus zwei Höhen, Luftdruck aus QNH, Dichte 0,3485·p/T,
   Tragkraft je m³ = ρ·(T_Hülle − T_aussen)/(273,15 + T_Hülle); Startgewicht inkl. 7 kg Gepäck je Passagier. */
function liftCalc(o){
  const b=Object.assign(ballOf(o.ball),o.burn?{burn:+o.burn}:{}),mix=o.mix||b.cyl,fill=(o.fill==null?100:o.fill)/100;
  /* Temperaturprofil: Punkte [Höhe, °C] aus dem Wettermodell (o.prof) oder die zwei Handwerte; dazwischen linear, ausserhalb mit dem nächsten Abschnitt verlängert */
  const P=(o.prof&&o.prof.length>1?o.prof:[[o.hLow,o.tLow],[o.hHigh,o.tHigh]]).slice().sort((a,b)=>a[0]-b[0]);
  const tAt=h=>{let i=0;while(i<P.length-2&&h>P[i+1][0])i++;const a=P[i],b=P[i+1],d=Math.max(1,b[0]-a[0]);return a[1]+(b[1]-a[1])*(h-a[0])/d};
  const grad=(P[0][1]-P[P.length-1][1])/Math.max(1,P[P.length-1][0]-P[0][0]),T0=tAt(0);
  const pAt=h=>o.qnh*Math.pow(1-0.0065*h/(273.15+T0),5.255),rho=h=>0.3485*pAt(h)/(273.15+tAt(h));
  const lpm=h=>rho(h)*(o.tenv-tAt(h))/(273.15+o.tenv);
  let cylM=0,fuelKg=0,fuelL=0,nCyl=0;const parts=[];
  for(const k in mix){const n=+mix[k]||0;if(!n)continue;const c=cylOf(k);nCyl+=n;cylM+=n*(c.empty+fill*c.kg);fuelKg+=n*fill*c.kg;fuelL+=n*fill*c.l;parts.push(n+' × '+c.n)}
  const pax=String(o.pax||'').split(/[;,\s]+/).map(Number).filter(x=>x>0),paxKg=pax.reduce((a,x)=>a+x,0),bag=pax.length*(o.bag||0);
  const o2=(o.o2!=null?o.o2:b.o2)?o2Kg(1+pax.length):0,rmass=b.bask+b.burn+b.env+b.misc+cylM+o2,people=o.pilot+paxKg,total=rmass+people+bag;
  const need=total/b.vol,liftH=lpm(o.hmax)*b.vol;
  let hMaxOk=-1;for(let h=0;h<=10000;h+=100){if(lpm(h)>=need)hMaxOk=h;else break}
  const tGas=tAt(2000),G=GASV[b.gas]||GASV.M120,ti=Math.max(0,Math.min(7,Math.round((tGas+10)/5))),lh=G.lh[ti]*total/G.ref,use=lh*(o.dur||0);
  /* Grenzen laut Herstellervorlage (nur wo das Handbuch sie nennt): MTOM bzw. Lmax der Korb-Kombination, Mindestlandemasse / Mindest-Abflugmasse */
  const tplW=tplChecks(b,total,nCyl,1+pax.length,o.burn);
  return{tplW,o2,prof:P,b,mix,parts,nCyl,cylM,fuelKg,fuelL,pax,paxKg,bag,rmass,people,total,grad:grad*100,T0,tTop:tAt(o.hmax),liftH,lpmTop:lpm(o.hmax),need,
    surplus:liftH-total,tGas,tGasStep:ti*5-10,hMaxOk:hMaxOk<0?null:hMaxOk,mtowOk:total<=b.mtow,lh,use,resL:fuelL-use,resH:lh>0?(fuelL-use)/lh:null,endH:lh>0?fuelL*(1-SET.hot.res/100)/lh:null,landMass:total-fuelKg};
}
/* Temperaturen und QNH für die Tragkraft aus dem Wettermodell: gewählter Startplatz und Fenster im Reiter Region, erste Stunde des Fensters */
/* Wetter für die Tragkraft: jede gerechnete Fahrt (Alpen, Weitfahrt, Eco) meldet Start, Zeit, Temperaturprofil und QNH aus dem Modell ihrer Berechnung;
   „automatisch“ nimmt die zuletzt gerechnete bzw. angeklickte Fahrt, sonst Startplatz und Fenster im Reiter Region. */
const LIFT={src:{},last:null};
const LSRC=[['auto','automatisch – zuletzt gerechnete Fahrt'],['region','Region – Startplatz und Fenster'],['alpen','Alpenüberquerung – gewählte Route'],['weit','Weitfahrt – gewählte Fahrt'],['eco','Eco Flight – gewählte Fahrt']];
function liftSet(key,o){LIFT.src[key]=Object.assign({key},o);LIFT.last=key;clearTimeout(LIFT.tm);LIFT.tm=setTimeout(()=>{try{window.BWS&&window.BWS.render()}catch(e){}},60)}
const liftKey=()=>{const s=SET.lift.src||'auto';return s==='auto'?(LIFT.last||'region'):s};
/* Ladung je Fahrt: Eco Flight hat eine eigene Ladung (Reglement), alle anderen die Standard-Ladung */
function liftLoad(key,std){key=key||liftKey();if(key==='eco'&&SET.eco){const E=SET.eco,b=ballOf(E.ball);return{lp:'eco',ball:E.ball,burn:+E.burner||b.burn,mix:Object.assign({WK:E.wk==null?(+b.cyl.WK||0):E.wk,VA70:E.v70==null?(+b.cyl.VA70||0):E.v70},E.xc||{}),o2:!!E.o2,pilot:+E.pilot||0,pax:E.pax||'',bag:0,fill:100}}
  /* Reiter Region (std): immer die Standard-Bestückung des Ballons (Flaschen und Sauerstoff wie im Profil), volle Flaschen */
  if(key==='region'&&std)return{lp:'reg',ball:SET.lift.ball,mix:null,o2:null,pilot:SET.lift.pilot,pax:SET.lift.pax,bag:SET.lift.bag,fill:100};
  return{lp:'std',ball:SET.lift.ball,mix:SET.lift.mix,o2:SET.lift.o2,pilot:SET.lift.pilot,pax:SET.lift.pax,bag:SET.lift.bag,fill:SET.lift.fill}}
/* komplette Tragkraft für eine Fahrt: Ladung + Modellwetter + (optional) höchster Punkt und Dauer der Fahrt */
function liftFor(key,std){key=key||liftKey();const WX=liftWx(key),o=Object.assign({},SET.lift,liftLoad(key,std),WX||{});
  if(WX&&WX.route&&SET.lift.route!==false){if(WX.route.hmax)o.hmax=Math.round(WX.route.hmax/50)*50;if(WX.route.dur)o.dur=Math.round(WX.route.dur*4)/4}
  return{o,WX,R:liftCalc(o),key}}
function liftWx(key){if(SET.lift.auto===false)return null;key=key||liftKey();const so=LIFT.src[key];
  if(key!=='region'&&so&&so.prof&&so.prof.length>1)return{prof:so.prof,qnh:so.qnh||1013,key,route:{hmax:so.maxAlt,dur:so.dur},wx:{n:so.n,t:so.t,src:so.src||'Modell der Berechnung'}};
  return liftWxR()}
function liftWxR(){if(SET.lift.auto===false)return null;try{
  const S=S1(Q.site);if(!S||!S.h||!S.h.temperature_2m)return null;const ev=B.evalWin(S,Q.day||0,Q.win||'am',SET.th),i=ev&&ev.idx&&ev.idx.length?ev.idx[0]:0,h=S.h,v=k=>h[k]?h[k][i]:null;
  const T=v('temperature_2m');if(T==null)return null;const q=v('pressure_msl')||1013.25,el=S.elev||500,prof=[[el,T]],hp=p=>44330.8*(1-Math.pow(p/q,0.190263));
  for(const p of [850,700]){const t=v('temperature_'+p+'hPa'),hh=hp(p);if(t!=null&&hh>el+150)prof.push([Math.round(hh),t])}
  if(prof.length<2){const fz=v('freezing_level_height');if(fz!=null&&fz>el+300)prof.push([fz,0]);else prof.push([el+1000,T-6.5])}
  return{prof,qnh:Math.round(q),key:'region',wx:{n:S.n,t:S.t[i],src:prof.length>2?'850/700 hPa':'Nullgradgrenze/Standard'}}}catch(e){return null}}
const hotEnd=()=>{const r=liftCalc(Object.assign({},SET.lift,liftWxR()||{},{ball:SET.hot.ball,mix:SET.lift.ball===SET.hot.ball?SET.lift.mix:null}));return r.endH||99};
const hotMaxH=x=>SET.hot&&SET.hot.useFuel?Math.min(x,hotEnd()):x;
if(!SET.A.catV2){SET.A.cat=SET.A.cat||{};SET.A.cat.A='off';SET.A.catV2=1}
const shearLim=()=>{const v=+((SET.std||{}).shear);return v>0?v:null};
const cloudOpt=()=>SET.cloud&&SET.cloud.on?{cov:+SET.cloud.cov||60,thru:+SET.cloud.thru||0}:null;
SET.std=Object.assign({lowMin:22,lowAgl:120,top:2750,holdMin:8,climb:4.5,sink:5.5,shear:25},SET.std);
B.Z.utc=SET.zeit==='utc';
/* Profil «Zeiten anzeigen in» (Ortszeit des Startorts / UTC): wirkt sofort – auch wenn das Profil in einem anderen Fenster oder über den Kontoabgleich ändert */
function zeitApply(v){const u=v==='utc';if(u===!!B.Z.utc)return;if(u)SET.zeit='utc';else delete SET.zeit;B.Z.utc=u;
  for(const f of[()=>renderRegion(),()=>window.BWA&&BWA.render(),()=>window.BWF&&BWF.renderWeit(),()=>window.BWF&&BWF.renderGas(),()=>window.BWE&&BWE.render(),()=>window.BWX&&BWX.render(),()=>window.BWSYN&&BWSYN.render(),()=>window.BWSTEP&&BWSTEP.refresh(),()=>window.BWFL&&BWFL.paint()])try{f()}catch(e){}}
if(typeof window!=='undefined'&&window.addEventListener)window.addEventListener('storage',e=>{if(e.key!=='bw2set')return;try{zeitApply((JSON.parse(e.newValue||'{}')||{}).zeit)}catch(x){}});
const saveSet=()=>LS.set('bw2set',JSON.stringify(SET.mbKey==='@server'?Object.assign({},SET,{mbKey:undefined}):SET));
if(!SET.src||SET.srcV!==2){SET.src='parallel';SET.srcV=2}
/* ZIP-Version: Schlüssel aus schluessel.js (nur lokal, nie im Artefakt) */
if(window.BW_KEYS){const K=window.BW_KEYS;if(K.firecrawl&&String(K.firecrawl).trim())SET.fcKey=String(K.firecrawl).trim();if(K.meteoblue&&String(K.meteoblue).trim())SET.mbKey=String(K.meteoblue).trim();if(K.openmeteo&&String(K.openmeteo).trim())SET.omKey=String(K.openmeteo).trim()}
/* meteoblue nur noch für das Strasi-Modell (David 27.12.2026): die App selbst ruft meteoblue nicht mehr ab – kein fünftes Modell, keine Karte «Thermik & Gewitter», keine Ebene in der Wetterkarte */
delete SET.mbKey;
MD.auto=SET.auto!==false;
const mtnCfg=id=>B.MTN0[id]||SET.mtn&&SET.mtn[id]?Object.assign({},B.MTN0[id],SET.mtn&&SET.mtn[id]):null;
/* eigener Startplatz (Koordinaten oder Klick auf die Karte) – eigene Gruppe mit eigenem Windfeld */
const custOK=()=>SET.cust&&isFinite(+SET.cust.lat)&&isFinite(+SET.cust.lon)&&Math.abs(+SET.cust.lat)<=90&&Math.abs(+SET.cust.lon)<=180;
/* ---------- Startplätze je Nutzer (im Konto, verwaltet unter «Mein Profil») ----------
   SET.sites = [{ id, n, lat, lon, elev, berg, grp, fav, note }]; Bergstartplätze (berg) bekommen die Bergregeln (Sektor, Steigen).
   Vorlage «Blaser Ballooning Team» = die bisherigen Plätze (SITES0): Team- und Admin-Konten bekommen sie vorbelegt,
   bestehende Geräte übernehmen sie einmalig samt Favoriten und eigenem Startplatz (Migration, nichts geht verloren). Neue Konten starten leer. */
const SITE_TPL=()=>SITES0.map(s=>({id:s.id,n:s.n,lat:s.id==='waldhaus'?+SET.wald[0]:s.lat,lon:s.id==='waldhaus'?+SET.wald[1]:s.lon,elev:s.elev0!=null?s.elev0:null,berg:s.g==='Berg',fav:s.id==='hasle'}));
const legacySites=()=>(Array.isArray(SET.favs)?SET.favs:[]).map((f,i)=>({id:'fav'+i,n:f.n,lat:+f.lat,lon:+f.lon,elev:f.elev!=null?f.elev:null,fav:true})).concat(custOK()?[{id:'cust',n:SET.cust.n||'Eigener Startplatz',lat:+SET.cust.lat,lon:+SET.cust.lon,elev:null}]:[]);
function initSites(me){let fl=false;if(SET.fleetTpl==null){const pre0=window.__bwPre;if(!pre0||pre0.s!=null)SET.fleetTpl='blaser';else if(me)SET.fleetTpl=(me.team||me.admin)?'blaser':'none';if(SET.fleetTpl!=null){fl=true;saveSet()}}
  if(Array.isArray(SET.sites))return fl;const pre=window.__bwPre,had=!pre||pre.s!=null;
  if(!me&&!had)return false;/* neues Gerät: erst mit dem Konto entscheiden */
  SET.sites=had?SITE_TPL().concat(legacySites()):[];ownSites();saveSet();return true}
/* Eigene Liste statt Vorlage (David 24.12.2026): Einträge der früheren Vorlage «Blaser Ballooning Team» werden zu gewöhnlichen eigenen Startplätzen
   (Kennzeichen tpl und Gruppe weg, Bergstartplatz bleibt). Neue Konten – auch im Team – starten leer und sammeln ihre Plätze mit dem Stern. */
function ownSites(){if(!Array.isArray(SET.sites))return false;let ch=false;SET.sites.forEach(s=>{if(s&&s.tpl){delete s.tpl;if(/Vorlage|Berge \/ Voralpen/.test(s.grp||''))delete s.grp;ch=true}});if(!SET.sitesV17){SET.sitesV17=1;ch=true}return ch}
/* Startplätze der Blaser-Vorlage: von David bestätigte Lagen (15.12.2026). Einmalig: unveränderte alte Vorlage-Koordinaten ersetzen (selbst geänderte bleiben), neue Plätze Zollbrück und Räbloch bei der Blaser-Vorlage ergänzen. */
(function(){const OLD={waldhaus:[47.16161,7.76475],gruenenmatt:[47.00899,7.7234],affoltern:[47.06496,7.73395],weyer:[47.06242,7.75061],thun:[46.758,7.628]},
  T={};(window.SITES_TPL_BLASER||[]).forEach(s=>T[s.id]=s);const eq=(a,b)=>Math.abs(+a-b)<1e-4;let ch=false;
  if(Array.isArray(SET.wald)&&eq(SET.wald[0],OLD.waldhaus[0])&&eq(SET.wald[1],OLD.waldhaus[1])&&T.waldhaus){SET.wald=[T.waldhaus.lat,T.waldhaus.lon];ch=true}
  if(Array.isArray(SET.sites)){SET.sites.forEach(s=>{const o=s&&OLD[s.id],n=s&&T[s.id];if(o&&n&&eq(s.lat,o[0])&&eq(s.lon,o[1])){s.lat=n.lat;s.lon=n.lon;if(s.id==='thun'&&s.n==='Thun')s.n=n.n;if('elev' in s)s.elev=null;ch=true}});
    if(SET.fleetTpl==='blaser'&&!SET.sitesV15)['zollbrueck','raebloch'].forEach(id=>{const n=T[id];if(n&&!SET.sites.some(s=>s&&s.id===id)){SET.sites.push({id:n.id,n:n.n,lat:n.lat,lon:n.lon,elev:null,berg:n.g==='Berg'});ch=true}});
    if(!SET.sitesV15){SET.sitesV15=1;ch=true}}
  /* Schangnau = Räbloch (16.12.2026): unveränderten Vorlage-Eintrag entfernen, Verweise umbiegen (sites-tpl.js migRaebloch) */
  if(window.migRaebloch&&window.migRaebloch(SET))ch=true;
  if(ownSites())ch=true;
  if(ch)try{saveSet()}catch(e){}})();
initSites(null);
/* Eco-Flight-Startplätze (Pontarlier, Montbéliard-Courcelles) einmalig in die eigene Liste des Betreibers (David 24.12.2026; die festen Knöpfe im Reiter Eco sind weg) */
function ecoAdmin(me){if(!me.admin||SET.ecoSitesV1||!Array.isArray(SET.sites))return;const L=window.ECO_STARTS||[];
  L.forEach(x=>{if(!SET.sites.some(s=>s&&Math.abs(+s.lat-x.lat)<1e-3&&Math.abs(+s.lon-x.lon)<1e-3))SET.sites.push({id:x.id,n:x.n,lat:x.lat,lon:x.lon,elev:x.elev0,fav:true})});
  SET.ecoSitesV1=1;saveSet()}
/* Weitfahrt (David 27.12.2026): die früher für alle fest eingebauten Plätze (Toblach, Bern-Belp) gehören in die Liste des Betreibers, einmalig; was im Umkreis von 1 km schon da ist, bleibt */
function farAdmin(me){if(!me.admin||SET.farSitesV1||!Array.isArray(SET.sites))return;
  (window.FAR_STARTS||[]).forEach(x=>{if(!SET.sites.some(s=>s&&B.dist(+s.lat,+s.lon,x.lat,x.lon)<1))SET.sites.push({id:x.id,n:x.n,lat:x.lat,lon:x.lon,elev:x.elev0,fav:true})});
  SET.farSitesV1=1;saveSet();try{window.BWF&&window.BWF.renderWeit()}catch(e){}}
/* sobald das Konto bekannt ist: neues Gerät → Vorlage (Team/Admin) oder leer; danach Region neu */
(function waitMe(n){const K=window.BWK,me=K&&K.me&&K.me();if(me&&me.login){/* erst die Platzliste anlegen, dann die einmaligen Übernahmen: war der Abgleich schon fertig, liefen sie vor initSites ins Leere und wurden nie nachgeholt (Test wacklig, 28.12.2026) */const iS=initSites(me);(function adm(k){const Y=window.BWSYNC;if(!Y||!Y.settled||Y.settled()){ecoAdmin(me);farAdmin(me);return}if(k<240)setTimeout(()=>adm(k+1),500)})(0);if(iS&&ST){ST.surf=null;try{loadRegion()}catch(e){}/* A-01: Flotte steht erst jetzt fest – Ballonauswahl in Alpen, Weit, Eco neu zeichnen */try{window.BWSTEP&&window.BWSTEP.refresh()}catch(e){}}setTimeout(()=>setupOffer(me),2500);setTimeout(legacyHint,3000);return}if((n||0)<60)setTimeout(()=>waitMe((n||0)+1),250)})();
/* Einrichtung anbieten: neues Konto (noch kein Startplatz, kein Ballon) → kurzer Dialog, höchstens einmal am Tag; bestehendes Konto → einmal ein Hinweis. Nie Zwang. */
window.IB=h=>'<details class="ib"><summary aria-label="Info" title="Info">i</summary><div class="note">'+h+'</div></details>';
/* Hinweis beim Öffnen, solange ein Ballon noch die alte Höchstmasse der Teamvorlage trägt (bis «übernehmen» im Reiter Tragkraft) */
function legacyHint(){const L=fleet().map(b=>ballOf(b.id)).filter(b=>b.legacy);const old=document.getElementById('leg-hint');if(old)old.remove();if(!L.length)return;
  const d=document.createElement('div');d.id='leg-hint';d.className='box l2';d.style.cssText='margin:8px 12px';
  d.innerHTML='<b>Höchstmasse laut Handbuch für eure Korb-Kombination:</b> '+L.map(b=>esc(b.lbl||b.id)+' '+b.legacy.neu+' kg (gespeichert '+b.legacy.alt+')').join(', ')+'. <a href="#lift" data-tab-go="lift">Im Reiter Tragkraft übernehmen</a>';
  const m=document.querySelector('main');if(m)m.prepend(d);d.querySelector('a').onclick=e=>{e.preventDefault();const t=document.querySelector('#tabs button[data-tab="lift"]');if(t)t.click()}}
function setupOffer(me){if(!me||me.verify||SET.setup&&(SET.setup.done||SET.setup.skipped||SET.setup.hinted))return;if(document.querySelector('#ein-ask,#ein-hint'))return;if(document.querySelector('#upask,.tour-ov')){setupOffer.n=(setupOffer.n||0)+1;if(setupOffer.n<60)setTimeout(()=>setupOffer(me),5000);return}
  const neu=Array.isArray(SET.sites)&&!SET.sites.length&&!((SET.hot&&SET.hot.custom)||[]).length&&SET.fleetTpl==='none',today=new Date().toISOString().slice(0,10);
  if(neu){if(SET.setup&&SET.setup.later===today)return;const ov=document.createElement('div');ov.id='ein-ask';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.style.cssText='position:fixed;inset:0;z-index:9000;background:rgba(10,20,30,.45);display:flex;align-items:center;justify-content:center;padding:14px';
    ov.innerHTML='<div class="card" style="max-width:380px;width:100%;margin:0"><h2 style="margin-top:0">Einrichten</h2><p>Startplatz, Ballon, Einheiten – 2 Minuten.</p><div class="row" style="justify-content:flex-end;gap:8px;flex-wrap:wrap"><button type="button" class="sec" data-einx="later">Später</button><button type="button" class="sec" data-einx="never">Nicht mehr fragen</button><a class="btn pri" href="profil.html#einrichtung" style="padding:8px 14px;border-radius:8px;background:var(--b1w,var(--b1,#0072ad));color:#fff;text-decoration:none;font-weight:700">Jetzt einrichten</a></div></div>';
    document.body.appendChild(ov);const tof=document.querySelector('.tour-offer');if(tof)tof.hidden=true;ov.addEventListener('click',e=>{const x=e.target.closest&&e.target.closest('[data-einx]');if(!x&&e.target!==ov)return;if(tof)tof.hidden=false;SET.setup=Object.assign({},SET.setup,x&&x.dataset.einx==='never'?{skipped:Date.now()}:{later:today});saveSet();ov.remove()});return}
  /* bestehendes Konto: nur ein Hinweis */
  const m=document.querySelector('main')||document.body,b=document.createElement('div');b.id='ein-hint';b.className='box l0';b.style.cssText='margin:8px auto;max-width:1100px;display:flex;gap:10px;align-items:center;flex-wrap:wrap';
  b.innerHTML='<span style="flex:1">Neu in «Mein Profil»: Startplätze, Ballone, Einheiten.</span><a href="profil.html#einrichtung">Einrichtung</a><button type="button" class="sec" style="margin:0">OK</button>';m.insertBefore(b,m.firstChild);
  b.querySelector('button').onclick=()=>{SET.setup=Object.assign({},SET.setup,{hinted:Date.now()});saveSet();b.remove()}}
const MAXREG=24;/* 24 statt 16: die Liste des Betreibers hat 17 Plätze, sonst fiele einer aus der Region */
/* only:'weit' = Startplatz nur für die Weitfahrt (David 27.12.2026: Pyrenäen) – erscheint dort als eigene Gruppe (grp) und lädt in der Region kein Wetter */
const farSites=()=>sites().concat((Array.isArray(SET.sites)?SET.sites:[]).filter(s=>s&&s.only==='weit'&&isFinite(+s.lat)&&isFinite(+s.lon)).map(s=>{const o={id:String(s.id),n:s.n||'Startplatz',lat:+s.lat,lon:+s.lon,g:'Tal',grp:s.grp||(s.fav?'Favoriten':'Meine Startplätze'),fav:!!s.fav};if(s.elev!=null)o.elev0=+s.elev;return o}));
const sites=()=>{const pre=window.__bwPre,L=(Array.isArray(SET.sites)?SET.sites:(pre&&pre.s==null)?[]:SITE_TPL()).filter(s=>s&&!s.only);
  return L.filter(s=>s&&isFinite(+s.lat)&&isFinite(+s.lon)).slice().sort((a,b)=>(b.fav?1:0)-(a.fav?1:0)).slice(0,MAXREG).map(s=>{const o={id:String(s.id),n:s.n||'Startplatz',lat:+s.lat,lon:+s.lon,g:s.berg?'Berg':'Tal',grp:s.fav?'Favoriten':'Meine Startplätze',fav:!!s.fav};if(s.elev!=null)o.elev0=+s.elev;if(s.berg)o.mtn=mtnCfg(o.id);return o}).concat(custOK()&&!L.some(x=>Math.abs(+x.lat-+SET.cust.lat)<1e-4&&Math.abs(+x.lon-+SET.cust.lon)<1e-4)?[{id:'cust',n:SET.cust.n||'Gewählter Ort',lat:+SET.cust.lat,lon:+SET.cust.lon,g:'Tal',grp:'Gewählter Ort (nicht gespeichert)'}]:[])};

/* ---------- Zustand ---------- */
const ST={surf:null,surfErr:null,surfAt:0,prof:{},fields:{},air:null,base:null,calls:0,open:{}};
Object.defineProperty(ST,'ltz',{get:()=>B.Z.site,set:v=>{B.Z.site=v||null},enumerable:true});
const Q={site:'hasle',day:null,win:'am',hour:null,dur:90,view:'fan',model:'auto',cmpOff:500};
const A={res:null,sel:null,busy:false,msg:'',err:'',grid:{},land:null,plain:null};
let MCP=null,DL=null,mapR=null,mapA=null;

/* ---------- Connector-Zugriff ---------- */
const sem=n=>{let a=0;const q=[];const nx=()=>{if(a>=n||!q.length)return;a++;const j=q.shift();j[0]().then(j[1],j[2]).finally(()=>{a--;nx()})};return fn=>new Promise((res,rej)=>{q.push([fn,res,rej]);nx()})};
const qGen=sem(2),qOvp=sem(1),sleep=ms=>new Promise(r=>setTimeout(r,ms));
function stat(t){if(t!==undefined)ST.statTxt=t;const P=ST.proxy;$('#stat').textContent=(ST.statTxt||'')+(P?' · '+(P.user?P.user+(P.admin?' – lädt frische Daten':' – Daten aus dem gemeinsamen Speicher (bis 26 h)'):'Zwischenserver'):'')}
/* Ausserhalb von Claude: zuerst direkt bei der Quelle (Open-Meteo, meteoblue – gratis, keine Firecrawl-Credits).
   Blockiert eine Quelle den direkten Abruf aus dem Browser (z. B. ballonfrieden.ch), über die Firecrawl-API
   mit eigenem Schlüssel (nur in diesem Browser gespeichert). */
async function fcApi(url,maxAge){
  if(!SET.fcKey)throw{code:'nofc',message:'kein Firecrawl-Schlüssel eingetragen'};
  if(ST.fcOff)throw{code:'fcoff',message:ST.fcOff};
  ST.fcApiCalls=(ST.fcApiCalls||0)+1;
  let r,j;try{r=await fetch('https://api.firecrawl.dev/v2/scrape',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+SET.fcKey},body:JSON.stringify({url,formats:['rawHtml'],onlyMainContent:false,maxAge})});j=await r.json().catch(()=>null)}
  catch(e){throw{code:'fcapi',message:'Firecrawl-API nicht erreichbar ('+String(e&&e.message||e).slice(0,60)+')'}}
  if(r.ok&&j&&j.success!==false)return j.data||j;
  const m='Firecrawl-API: '+((j&&(j.error||j.message))||('HTTP '+r.status));
  if(r.status===402||r.status===401||r.status===403||/credit/i.test(m))ST.fcOff=m;
  throw{code:'fcapi',message:m};
}
/* Freie Wetter-APIs (Open-Meteo, meteoblue): bei Minutenlimit (HTTP 429, oft als „Failed to fetch“ ohne CORS-Kopf)
   warten und erneut versuchen; höchstens 3 Abrufe gleichzeitig, damit das Limit gar nicht erst greift. */
const FREE=/(^|\.)open-meteo\.com$|(^|\.)meteoblue\.com$/;
let outAct=0;const outQ=[];
async function outSlot(fn){if(outAct>=3)await new Promise(r=>outQ.push(r));outAct++;try{return await fn()}finally{outAct--;const n=outQ.shift();if(n)n()}}
/* Eigener Zwischenserver (Cloudflare Pages Function /api/get): holt alles serverseitig, gemeinsamer Cache für alle Nutzer,
   Schlüssel bleiben auf dem Server. Fehlt er (z. B. GitHub Pages), lädt die Seite wie bisher direkt. */
async function proxyOK(){
  if(ST.proxyP)return ST.proxyP;
  return ST.proxyP=(async()=>{if(MCP||location.protocol==='file:')return null;
    try{const r=await fetch('/api/ping',{cache:'no-store'});if(r.status===403&&r.headers.get('x-bm-code')==='verify'){/* E-Mail noch nicht bestätigt: nach der Bestätigung neu prüfen */ST.proxyP=null;ST.verifyWait=true;return null}if(!r.ok)return null;const j=await r.json();ST.proxy=j&&j.ok?j:null}catch(e){ST.proxy=null}
    /* meteoblue läuft auf dem eigenen Server immer über den dort hinterlegten Schlüssel – kein Eingabefeld, immer abgefragt */
    return ST.proxy})();
}
/* Abrufbegrenzung (eigene Seite): jede Nutzeraktion (berechnen, Region laden) bekommt eine Kennung. Der Server zählt je Nutzer
   die Aktionen, die wirklich neue Daten holen müssen (nicht aus dem gemeinsamen Speicher): 5 in 10 min, danach Pause oder Spende. */
/* Rechnung abbrechen (Wunsch David 18.12.2026): jede lange Rechnung (Alpen, Gebirge, Weit, Nacht, Region, Gas, Eco, Nachrechnen) holt sich beim Start
   einen Auftrag (jobStart) und prüft ihn an jedem Zwischenschritt (jobLive, bei jeder Statusmeldung und Pause). «Abbrechen» (jobCancel) setzt den Reiter
   sofort auf den Anfang zurück; die alte Rechnung bricht am nächsten Zwischenschritt ab und schreibt nichts mehr in den Reiter.
   Eine neue Rechnung kann sofort starten – Ergebnisse der abgebrochenen werden nie angezeigt. */
const JOBS=new WeakMap();
function jobStart(st){const j={c:false};JOBS.set(st,j);return j}
function jobLive(j){if(j&&j.c){const e=new Error('abgebrochen');e.cancel=true;throw e}}
function jobOf(st){return JOBS.get(st)||null}
function jobCancel(st,key,reset){const j=JOBS.get(st);if(j)j.c=true;st.busy=false;st.msg='';st.err='';st.res=null;st.sel=null;if(reset)try{reset(st)}catch(e){}
  try{if(window.BWNET&&BWNET.flight)BWNET.flight('',key)}catch(e){}}
const stopBtn=id=>' <button type="button" class="stopbtn" id="'+id+'">'+((window.BWT||(x=>x))('Abbrechen'))+'</button>';
function newAct(n){ST.act=n+'-'+Date.now();try{if(window.BWNET&&BWNET.mark)BWNET.mark()}catch(e){}wxBox()}
/* Notfall-Hinweis: lieferte der Zwischenserver für diese Rechnung ältere Wetterdaten (Quelle nicht erreichbar oder Abrufgrenze), steht das deutlich unter der Statuszeile.
   Über der Obergrenze (Prognose 6 h, METAR/Stationen 60 min) liefert der Server gar nichts mehr; Antworten aus dem Browser- oder Service-Worker-Speicher
   (ohne Netz) gelten ebenfalls nur bis zu dieser Obergrenze (om/scrapeOutside, WXSOS) – darüber zeigt die Rechnung «Daten fehlen» bzw. den Fehler. */
const wxAgo=t=>{const m=Math.max(0,Math.round((Date.now()-t)/60000));return m<90?m+' min':(m/60).toFixed(1)+' h'};
function wxBox(){let el=$('#wxstale');const s=window.BWNET&&BWNET.wx&&BWNET.wx().stale;if(!s){if(el){el.hidden=true;el.innerHTML=''}return}
  if(!el){const h=$('#stat');if(!h||!h.parentNode)return;el=document.createElement('div');el.id='wxstale';h.parentNode.insertBefore(el,h.nextSibling)}
  const T=window.BWT||(x=>x);el.hidden=false;el.innerHTML='<div class="box l1"><b>'+T('Wetterdaten von')+' '+fHM(s.t)+' ('+wxAgo(s.t)+' '+T('alt')+') – '+T(s.why==='limit'?'Abrufgrenze erreicht':s.why==='busy'?'Wetterdienst weist Abrufe ab (überlastet oder Kontingent erreicht)':s.why==='offline'?'kein Internet':'Wetterdienst antwortet nicht oder ist gestört')+'.</b> '+T('Die Rechnung nutzt ältere Daten – bitte später neu rechnen.')+'</div>'}
const PAYPAL='david@strasmann.eu';
const ppUrl=(amt)=>'https://www.paypal.com/donate/?'+new URLSearchParams(Object.assign({business:PAYPAL,currency_code:'CHF',item_name:'Ballon-Wetter-Tool (privat finanziert) – Spende'+(ST.proxy&&ST.proxy.user?' von '+ST.proxy.user:''),no_recurring:'0'},amt?{amount:String(amt)}:{})).toString();
/* Spendenknopf in der Kopfzeile: die App ist komplett privat finanziert */
function donateBox(show){const el=$('#donatebox');if(!el)return;if(show===undefined)show=el.hidden;el.hidden=!show;if(!show){el.innerHTML='';return}
  el.innerHTML='<div class="box l0 limitbox"><b>Diese App ist aktuell komplett privat finanziert</b> – Server, Wetterdaten-Abos (Open-Meteo, meteoblue) und die Entwicklung bezahlt David Strasmann selbst. Wenn dir das Tool bei der Fahrtplanung hilft, freut er sich über einen Beitrag via PayPal an '+PAYPAL+'.'+
    '<div class="row" style="margin-top:8px">'+[5,10,20,50].map(a=>'<a class="btn pri" target="_blank" rel="noopener" href="'+esc(ppUrl(a))+'">'+a+' CHF</a>').join('')+'<a class="btn" target="_blank" rel="noopener" href="'+esc(ppUrl(0))+'">Betrag frei</a><button data-donclose="1">schliessen</button></div></div>'}
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;if(t.closest('#donate'))donateBox();else if(t.closest('[data-donclose]'))donateBox(false)});
function limitBox(){let el=$('#limitbox');if(!el){const h=$('#stat');if(!h||!h.parentNode)return;el=document.createElement('div');el.id='limitbox';h.parentNode.insertBefore(el,h.nextSibling)}
  const L=ST.limit;if(!L||Date.now()>L.until){el.hidden=true;el.innerHTML='';return}
  const min=Math.max(1,Math.ceil((L.until-Date.now())/60000));el.hidden=false;
  el.innerHTML='<div class="box l1 limitbox"><b>Pause nötig:</b> '+L.max+' Datenabrufe in 10 Minuten sind erreicht. Neue Wetterdaten wieder in etwa <b>'+min+' min</b> – bereits geladene Daten und alle Berechnungen darauf laufen weiter.'+
    '<div class="row" style="margin-top:8px"><span>Oder unterstütze das Tool privat mit einer Spende über PayPal an '+PAYPAL+':</span>'+[5,10,20,50].map(a=>'<a class="btn pri" target="_blank" rel="noopener" href="'+esc(ppUrl(a))+'">'+a+' CHF</a>').join('')+'<a class="btn" target="_blank" rel="noopener" href="'+esc(ppUrl(0))+'">Betrag frei</a></div>'+
    '<div class="note">Nach der Spende wird dein Login freigeschaltet.</div></div>';
  clearTimeout(ST.limitT);ST.limitT=setTimeout(limitBox,30000)}
/* Verbrauch je Nutzer: echte Abrufe beim Anbieter (nicht aus dem gemeinsamen Speicher) sammeln und gebündelt an /api/use melden – ein Eintrag je Klick statt je Abruf */
const USE={om:0,omw:0,mb:0,x:0,hit:0};let useT=0;
/* Wo wird abgefragt (Admin-Dashboard, Wunsch David 24.12.2026): erster Punkt der Abfrage auf 0,5° gerundet (rund 50 km) und der Reiter – nur als Zähler, ohne Konto gespeichert. */
const USEP={};
function usePlace(url){try{const la=/[?&]latitude=(-?\d+(?:\.\d+)?)/.exec(url),lo=/[?&]longitude=(-?\d+(?:\.\d+)?)/.exec(url);if(!la||!lo)return;const y=Math.round(+la[1]*2)/2,x=Math.round(+lo[1]*2)/2;if(!(Math.abs(y)<=90&&Math.abs(x)<=180))return;
  const s=typeof document!=='undefined'&&[...document.querySelectorAll('main section[id^="t-"]')].find(e=>!e.hidden),k=y+','+x+'|'+(s?s.id.slice(2):'');if(USEP[k]||Object.keys(USEP).length<40)USEP[k]=(USEP[k]||0)+1}catch(e){}}
function useAdd(url,hit){try{usePlace(url);let miss=0;if(hit)USE.hit++;else{miss=1;const h=new URL(url).hostname;if(/open-meteo\.com$/.test(h)){USE.om++;USE.omw+=omWeight(url)||1}else if(/meteoblue/.test(h))USE.mb++;else USE.x++}
  if(miss||!useT){clearTimeout(useT);useT=setTimeout(useSend,miss?90000:300000)}}catch(e){}}
function useSend(){useT=0;const b=Object.assign({},USE);if(!(b.om+b.mb+b.x+b.hit))return;USE.om=USE.omw=USE.mb=USE.x=USE.hit=0;b.omw=Math.round(b.omw*10)/10;if(Object.keys(USEP).length){b.p=Object.assign({},USEP);for(const k in USEP)delete USEP[k]}
  /* nie auf die Antwort warten: abschicken und vergessen (5 s Obergrenze) */
  try{const o={method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b),keepalive:true};if(typeof AbortSignal!=='undefined'&&AbortSignal.timeout)o.signal=AbortSignal.timeout(5000);fetch('/api/use',o).catch(()=>{})}catch(e){}}
if(typeof addEventListener==='function')addEventListener('pagehide',()=>{try{useSend()}catch(e){}});
async function scrapeOutside(url,maxAge){
  ST.calls++;stat();
  if(await proxyOK()){
    let lim=null;
    try{const r=await outSlot(()=>fetch('/api/get?url='+encodeURIComponent(url),{headers:{'x-bw-act':ST.act||('p'+Math.floor(Date.now()/600000))}}));const t=await r.text(),swr=r.headers.get('x-bw-sw');
      if(swr==='login'||((r.status===401||r.status===403)&&/cloudflareaccess|Access/i.test(t))){ST.proxyErr='Anmeldung abgelaufen';throw{code:'login',message:'Cloudflare-Anmeldung abgelaufen'}}
      /* G2-14: Antwort aus dem Service-Worker-Speicher (kein Netz): mit Abrufzeit und Vermerk «offline»; über der Obergrenze der Datenart (Prognose 6 h,
         Messwerte 60 min) oder ohne Abrufzeit gilt sie als fehlend – kein Ergebnis aus alten Daten */
      if(swr==='cache'&&navigator.onLine===false){const bt=+r.headers.get('x-bw-t')||0,kd=WXK(url);if(kd&&!(bt>0&&Date.now()-bt<=WXSOS[kd]))throw{code:'offline',message:'kein Netz – gespeicherte Daten zu alt'};return{rawHtml:t,bwT:bt,bwS:'offline'}}
      if(swr){ST.proxyErr='Zwischenserver nicht erreichbar ('+swr+')'}
      else if(r.status===429&&/"code":"limit"/.test(t)){let j={};try{j=JSON.parse(t)}catch(_){}ST.limit={until:Date.now()+(+j.wait||600)*1000,max:j.max||10};limitBox();lim={code:'limit',message:j.reason||'Abrufgrenze erreicht',wait:j.wait}}
      else{const rl=r.headers.get('x-bw-rl');if(rl)ST.rl=rl;
      ST.proxyCalls=(ST.proxyCalls||0)+1;{const hit=r.headers.get('x-bw-cache')==='HIT';if(hit)ST.proxyHits=(ST.proxyHits||0)+1;if(r.ok)useAdd(url,hit)}if(r.headers.get('x-bw-stale'))setTimeout(wxBox,0);
      if(r.ok||(/^\s*[{[]/.test(t)&&!/limit exceeded/i.test(t)&&r.status!==502))return{rawHtml:t,bwT:+r.headers.get('x-bw-t')||0,bwS:(r.headers.get('x-bw-stale')||'').replace(/^swr$/,'')||null};
      ST.proxyErr='Zwischenserver: HTTP '+r.status+' '+t.slice(0,80)}}
    catch(e){if(e&&e.code==='login'){relogin();throw e}ST.proxyErr='Zwischenserver nicht erreichbar ('+String(e&&e.message||e).slice(0,60)+')'}
    if(lim)throw lim;
    /* Zwischenserver scheitert (z. B. Open-Meteo-Limit für Cloudflare-Adressen): direkt versuchen */
  }
  const host=new URL(url).host,free=FREE.test(host);ST.noDirect=ST.noDirect||{};
  let dErr=null;
  if(!ST.noDirect[host]){
    const waits=free?[5000,20000,45000]:[1500];
    for(let k=0;;k++){
      try{const r=await outSlot(()=>fetch(url));const t=await r.text();
        if(r.status===429&&/Daily API request limit/i.test(t)){dErr='Daily API request limit exceeded – Open-Meteo-Tageslimit für diese Adresse'+(ST.proxyErr&&/limit exceeded/i.test(ST.proxyErr)?' und für den Cloudflare-Zwischenserver':'')+' erreicht';ST.omDaily=1;break}
        if(r.status===429||(r.status>=500&&free)){dErr='Abruf '+host+': HTTP '+r.status+(r.status===429?' (Minutenlimit)':'');if(k<waits.length){stat('Datenquelle '+host+' bremst (Minutenlimit) – neuer Versuch in '+Math.round(waits[k]/1000)+' s …');await sleep(waits[k]);stat('');continue}break}
        /* Fehlerantworten mit JSON (z. B. meteoblue „falscher Schlüssel“) trotzdem weitergeben, damit die Meldung lesbar ist */
        if(r.ok||/^\s*[{[]/.test(t))return{rawHtml:t};
        dErr='Abruf '+host+': HTTP '+r.status;break}
      catch(e){dErr='direkter Abruf '+host+' nicht möglich ('+String(e&&e.message||e).slice(0,60)+')';
        if(typeof navigator!=='undefined'&&navigator.onLine===false){stat('');throw{code:'offline',message:'kein Netz'}}
        if(k<waits.length){stat('Datenquelle '+host+' antwortet nicht – neuer Versuch in '+Math.round(waits[k]/1000)+' s …');await sleep(waits[k]);stat('');continue}
        if(!free)ST.noDirect[host]=1;break}
    }}
  else dErr='direkter Abruf '+host+' vom Server gesperrt';
  if(!SET.fcKey)throw{code:ST.omDaily&&free?'omlimit':'direct',message:dErr+(ST.noDirect[host]?' – für diese Quelle unter „Einstellungen“ einen Firecrawl-Schlüssel eintragen':free?' – Open-Meteo erlaubt pro Minute nur eine begrenzte Zahl Abfragen; kurz warten und neu laden':'')};
  try{return await fcApi(url,maxAge)}
  catch(e){throw{code:ST.omDaily&&free?'omlimit':'direct',message:dErr+' · Firecrawl: '+String(e&&e.message||e).slice(0,120)}}
}
/* Datenquelle in Claude: Firecrawl (Guthaben) oder Parallel Search (gratis, ohne Konto).
   SET.src: 'auto' = Firecrawl, bei leerem Guthaben automatisch Parallel · 'firecrawl' · 'parallel' */
const PAR='Parallel Search';
/* Erster Parallel-Abruf allein (Freigabe-Abfrage von Claude), erst danach die übrigen parallel */
let parGate=null;
/* Grosse Open-Meteo-Mehrpunkt-Abfragen für Parallel in Teile zerlegen (je Antwort höchstens ~40 000 Werte ≈ 250 KB)
   und die Teilantworten wieder zu einer Liste zusammensetzen – so bleibt jede Connector-Antwort klein. */
function splitOM(url){
  let u;try{u=new URL(url)}catch(_){return null}
  if(!/open-meteo\.com$/.test(u.hostname))return null;
  const la=(u.searchParams.get('latitude')||'').split(','),lo=(u.searchParams.get('longitude')||'').split(',');
  if(la.length<2||la.length!==lo.length)return null;
  const nv=(u.searchParams.get('hourly')||'').split(',').filter(Boolean).length+1,days=(+u.searchParams.get('forecast_days')||7)+(+u.searchParams.get('past_days')||0);
  const per=nv*days*24,maxLoc=Math.max(1,Math.floor(40000/per));
  if(la.length<=maxLoc)return null;
  const out=[];for(let i=0;i<la.length;i+=maxLoc){const v=new URL(url);v.searchParams.set('latitude',la.slice(i,i+maxLoc).join(','));v.searchParams.set('longitude',lo.slice(i,i+maxLoc).join(','));out.push(v.toString())}
  return out;
}
let parAct=0;const parQ=[];
async function parSlot(fn){if(parAct>=4)await new Promise(r=>parQ.push(r));parAct++;try{return await fn()}finally{parAct--;const n=parQ.shift();if(n)n()}}
async function scrapeParallel(url,objective){
  const parts=splitOM(url);
  if(parts){const rs=await Promise.all(parts.map(p=>scrapeParallel1(p,objective)));const all=[];
    for(const r of rs){let j;try{j=JSON.parse(r.rawHtml)}catch(_){j=B.extractJSON(r.rawHtml)}if(!j)throw{code:'parallel',message:'Parallel Search: Teilantwort nicht lesbar'};if(j&&j.error)throw{code:'parallel',message:'Open-Meteo: '+(j.reason||'Fehler')};all.push(...(Array.isArray(j)?j:[j]))}
    return{rawHtml:JSON.stringify(all)}}
  return scrapeParallel1(url,objective);
}
async function scrapeParallel1(url,objective){
  if(!parGate){let done;parGate=new Promise(r=>done=r);try{return await scrapeParallel0(url,objective)}finally{done()}}
  await parGate;return parSlot(()=>scrapeParallel0(url,objective));
}
async function scrapeParallel0(url,objective){
  ST.calls++;ST.parCalls=(ST.parCalls||0)+1;stat();
  /* Steht Firecrawl als Ersatzweg bereit, nur kurz warten und dann umschalten */
  const waits=(SET.src||'parallel')==='parallel'&&!ST.fcEmpty&&!ST.fcGone?[2500]:[3000,9000,20000];
  for(let k=0;;k++){
    try{const res=await MCP.callTool(PAR,'web_fetch',{urls:[url],full_content:true,allow_live_fetch:true,session_id:parSid(),objective:(objective||'Wetterdaten (JSON) für ein Ballonfahrt-Planungstool abrufen').slice(0,200)});
      return parUnwrap(res)}
    catch(e){const m=String((e&&(e.message||e.code))||e);
      if(/server_not_connected|not_granted|not connected/i.test(m+(e&&e.code)))throw{code:'no_parallel',message:'Parallel Search ist nicht verbunden – in claude.ai unter Einstellungen → Connectors „Parallel Search“ hinzufügen (gratis, ohne Konto).'};
      if(e&&e.code==='approval_required'||e&&e.code==='not_in_manifest')throw{code:e.code,message:'Parallel Search ist für diese Seite nicht freigegeben – Seite neu laden und die Anfrage von Claude erlauben.'};
      if(k<waits.length&&e&&e.retryable){stat('Warte auf Freigabe/Verbindung Parallel Search – neuer Versuch '+(k+1)+' …');await sleep(Math.max(e.retryAfterMs||0,waits[k])+Math.random()*800);continue}
      if(k>=waits.length||!/overload|busy|timeout|timed out|rate.?limit|too many requests|\b429\b|\b50[0234]\b|temporar|unavailable|ECONN|network|failed to fetch|load failed|fetch failed/i.test(m+' '+(e&&e.code||'')))throw e;
      stat('Parallel Search ausgelastet – neuer Versuch '+(k+1)+' von '+waits.length+' …');await sleep(waits[k]+Math.random()*800)}
  }
}
async function scrape(url,maxAge,objective){
  if(!MCP){if(!window.claude||!window.claude.use)return scrapeOutside(url,maxAge);throw{code:'no_mcp',message:'Kein Connector-Zugriff in dieser Ansicht.'}}
  const src=SET.src||'parallel';
  if(src==='parallel'){
    /* Parallel überlastet: für den Rest der Sitzung direkt Firecrawl nehmen (falls Guthaben da) */
    if(ST.parBusy&&!ST.fcEmpty&&!ST.fcGone)return scrapeFCalt(url,maxAge,objective,ST.parBusy);
    try{return await scrapeParallel(url,objective)}
    catch(e){if(!e||e.code==='approval_required'||e.code==='not_in_manifest'||ST.fcEmpty||ST.fcGone||!(isBusy(e)||e.code==='parallel'))throw e;
      ST.parBusy=e;parSwitchNote();return scrapeFCalt(url,maxAge,objective,e)}}
  if(src==='auto'&&ST.fcEmpty)return scrapeParallel(url,objective);
  try{return await scrapeFC(url,maxAge,objective)}
  catch(e){if(src==='auto'&&ST.fcEmpty){fcSwitchNote();return scrapeParallel(url,objective)}throw e}
}
/* Parallel liefert {extract_id, results:[{url, excerpts, full_content}], errors:[…]}; full_content ist die Rohantwort der Quelle */
function parSid(){let s=LS.get('bw2parsid');if(!s){s='bw'+Array.from({length:30},()=>Math.floor(Math.random()*16).toString(16)).join('');LS.set('bw2parsid',s)}return s}
function parUnwrap(res){
  let p=res&&res.payload!==undefined?res.payload:res;
  const find=v=>{if(v==null)return null;if(typeof v==='string'){const t=v.trim();if(t[0]==='{'&&/"results"/.test(t.slice(0,4000))){try{return find(JSON.parse(t))}catch(_){}}return null}
    if(Array.isArray(v)){for(const x of v){const r=find(x);if(r)return r}return null}
    if(typeof v==='object'){if(Array.isArray(v.results))return v;for(const k of['structuredContent','content','text','payload'])if(v[k]!=null){const r=find(v[k]);if(r)return r}}return null};
  const o=find(p);
  if(o){const r=o.results.find(x=>x&&typeof x.full_content==='string'&&x.full_content.length);
    if(r)return{rawHtml:r.full_content};
    const er=(o.errors||[]).map(e=>e&&(e.content||e.message||e.error_type||JSON.stringify(e))).join('; ');
    throw{code:'parallel',message:'Parallel Search: '+(er||'keine Daten zurück (Seite leer oder nicht abrufbar)')}}
  return unwrapPayload(p,res);
}
const isBusy=e=>/overload|busy|timeout|timed out|rate.?limit|too many requests|\b429\b|\b50[0234]\b|\b529\b|temporar|unavailable|ECONN|network|failed to fetch|load failed|fetch failed/i.test(String((e&&(e.message||e.code))||e)+' '+(e&&e.code||''));
function parSwitchNote(){const b=$('#stale');if(b&&!ST.parNoted){ST.parNoted=1;b.hidden=false;b.textContent='Parallel Search ist überlastet – lade die Wetterdaten jetzt über Firecrawl.'}}
/* Ersatzweg Firecrawl, wenn Parallel nicht liefert; scheitert auch Firecrawl, beide Gründe melden */
async function scrapeFCalt(url,maxAge,objective,pe){
  try{return await scrapeFC(url,maxAge,objective)}
  catch(e2){if(ST.fcEmpty||/server_not_connected|not_granted|capability_disabled|not_in_manifest/i.test(String(e2&&e2.code)))ST.fcGone=1;
    if(e2&&e2.code==='approval_required')throw e2;
    throw{code:'both',message:'Parallel Search: '+String((pe&&pe.message)||pe).slice(0,140)+' · Ersatzweg Firecrawl: '+String((e2&&e2.message)||e2).slice(0,160)}}
}
function fcSwitchNote(){const b=$('#stale');if(b&&!ST.fcNoted){ST.fcNoted=1;b.hidden=false;b.textContent='Firecrawl-Guthaben aufgebraucht – lade jetzt gratis über Parallel Search.'}}
async function scrapeFC(url,maxAge,objective){
  /* Überlastung / Zeitüberschreitung des Connectors: bis zu 3 Wiederholungen mit wachsender Pause */
  const waits=[3000,8000,15000,25000];
  /* Guthaben leer: nicht weiter anfragen (spart Wartezeit), bis die Seite neu geladen wird */
  if(ST.fcEmpty)throw ST.fcEmpty;
  for(let k=0;;k++){
    ST.calls++;stat();
    try{const res=await MCP.callTool('Firecrawl','firecrawl_scrape',{url,formats:['rawHtml'],onlyMainContent:false,maxAge,objective});
      return await unwrapPayload(res&&res.payload!==undefined?res.payload:res,res)}
    catch(e){const m=String((e&&(e.message||e.code))||e);
      if(/Insufficient credits|out of credits|credits ran out|402/i.test(m)){ST.fcEmpty=e;throw e}
      if(k>=waits.length||!/overload|busy|timeout|timed out|rate.?limit|too many requests|\b429\b|\b50[0234]\b|temporar|unavailable|ECONN|network|failed to fetch|load failed|fetch failed/i.test(m))throw e;
      stat('Connector überlastet – neuer Versuch '+(k+1)+' von '+waits.length+' …');await sleep(waits[k]+Math.random()*800)}
  }
}
/* Grosse Firecrawl-Antworten kommen als eingebettete Ressource (z. B. firecrawl://results/…json) statt als Text:
   Inhalt aus blob (Base64) oder text holen und an die Antwort hängen. Gibt [payload, …entpackte Texte] zurück. */
function b64text(s){try{const bin=atob(s.replace(/\s+/g,'')),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return new TextDecoder('utf-8').decode(u)}catch(e){return null}}
function shapeOf(v,d){d=d||0;if(v==null)return String(v);if(typeof v==='string')return'str('+v.length+')';if(d>2)return Array.isArray(v)?'[…]':'{…}';
  if(Array.isArray(v))return'['+v.slice(0,3).map(x=>shapeOf(x,d+1)).join(',')+(v.length>3?',…':'')+']';return'{'+Object.keys(v).slice(0,8).map(k=>k+':'+shapeOf(v[k],d+1)).join(',')+'}'}
async function unwrapPayload(p,res){
  const out=[p],uris=[],seen=new Set();
  (function walk(v,d){if(d>8||v==null||typeof v!=='object'||seen.has(v))return;seen.add(v);
    if(typeof v.blob==='string'&&v.blob.length>16){const t=b64text(v.blob);if(t)out.push(t)}
    if(typeof v.uri==='string'&&/^[a-z]+:\/\//.test(v.uri)&&!/^https?:/.test(v.uri)&&typeof v.text!=='string'&&typeof v.blob!=='string')uris.push(v.uri);
    for(const k of Object.keys(v))walk(v[k],d+1)})(res&&typeof res==='object'?res:p,0);
  if(out.length===1&&uris.length&&MCP&&typeof MCP.readResource==='function'){for(const u of uris){try{const r=await MCP.readResource('Firecrawl',u);out.push(r);const t=[];(function w(v,d){if(d>6||v==null||typeof v!=='object')return;if(typeof v.blob==='string'){const x=b64text(v.blob);if(x)t.push(x)}for(const k of Object.keys(v))w(v[k],d+1)})(r,0);t.forEach(x=>out.push(x))}catch(e){}}}
  out.shape=shapeOf(res&&typeof res==='object'?res:p);out.uris=uris;
  return out;
}
/* Open-Meteo: kostenlos sind 600 Abrufe/Minute, 5000/Stunde, 10 000/Tag je IP. Gezählt wird gewichtet:
   Orte × max(1, Variablen/10) × max(1, Tage/14). Wir halten ein eigenes Budget ein (Reserve für andere Abrufe)
   und nutzen mit eigenem API-Schlüssel den Kunden-Server (keine Minuten-/Stundenlimits). */
function omWeight(url){try{const u=new URL(url);if(!/open-meteo\.com$/.test(u.hostname))return 0;
  const nl=(u.searchParams.get('latitude')||'').split(',').length,nv=['hourly','daily','current','minutely_15'].reduce((a,k)=>a+((u.searchParams.get(k)||'').split(',').filter(Boolean).length),0)*Math.max(1,(u.searchParams.get('models')||'').split(',').filter(Boolean).length);
  const nd=(+u.searchParams.get('forecast_days')||7)+(+u.searchParams.get('past_days')||0);
  return nl*Math.max(1,nv/10)*Math.max(1,nd/14)}catch(e){return 1}}
const OMB=[];
async function omBudget(url){
  if(SET.omKey||MCP)return;if(await proxyOK())return;   /* im Artefakt läuft der Abruf über die Connector-Server (andere IP) */const w=omWeight(url);if(!w)return;
  for(;;){const now=Date.now();while(OMB.length&&now-OMB[0].t>3600000)OMB.shift();
    const m=OMB.filter(x=>now-x.t<60000).reduce((a,x)=>a+x.w,0),h=OMB.reduce((a,x)=>a+x.w,0);
    if(h+w>4500)throw{code:'omlimit',message:'Hourly API request limit exceeded (eigenes Budget: '+Math.round(h)+' von 5000 in der letzten Stunde)'};
    if(m+w<=480||m===0){OMB.push({t:now,w});return}
    stat('Open-Meteo-Minutenbudget ausgeschöpft ('+Math.round(m)+' von 600) – kurze Pause …');ST.omWaitN=(ST.omWaitN||0)+1;await sleep(5000)}
}
function omUrl(url){if(!SET.omKey)return url;try{const u=new URL(url);if(u.hostname!=='api.open-meteo.com')return url;u.hostname='customer-api.open-meteo.com';u.searchParams.set('apikey',SET.omKey);return u.toString()}catch(e){return url}}
const mem=new Map(),TTL=40*60000;
/* Browser-Speicher der Antworten (G2-13/G2-14, Datenmenge 4). Jede gespeicherte Antwort trägt den Abrufzeitpunkt beim Anbieter (x-bw-t des Servers,
   sonst den eigenen Abrufzeitpunkt) und einen Notfall-Vermerk (x-bw-stale bzw. «offline»). Frist je Datenart nie länger als auf dem Server:
   Prognose 45 min, Messwerte (Stationen, METAR) 5 min, gemessen ab dem Abrufzeitpunkt beim Anbieter; Gelände/Archiv wie bestellt.
   Notfall-Obergrenze (ohne Netz/Quelle): Prognose 6 h, Messwerte 60 min – darüber gilt die Antwort als fehlend («Daten fehlen»).
   Wiederverwendete Antworten melden ihr Alter an BWNET (ältester Abruf einer Rechnung zählt). ttl 0 = nicht speichern.
   Grosse Antworten (≥ 700 KB, Windfelder) liegen in IndexedDB «bwom» (localStorage fasst sie nicht), mit Konto-Kennung, Grössengrenze und Aufräumen. */
const WXK=u=>{try{const h=new URL(u).hostname;if(/(^|\.)ballonfrieden\.ch$|^aviationweather\.gov$/.test(h))return'obs';if(/open-meteo\.com$/.test(h)&&!/elevation|historical|archive|meta\.json/.test(u)&&!(/[?&]daily=temperature_2m_max(&|$)/.test(u)&&!/[?&]hourly=/.test(u)))return'wx'}catch(e){}return''};
const WXTTL={wx:45*60000,obs:5*60000},WXSOS={wx:6*3600000,obs:3600000};
const wxNoteC=(m,why)=>{try{if(m&&m.t>0&&window.BWNET&&BWNET.note)BWNET.note(m.t,why||m.s||null)}catch(e){}};
const acct=()=>{try{return localStorage.getItem('bwAcct')||''}catch(e){return''}};
const OMDB={max:60e6,keep:6*3600000};
function omDb(){return OMDB.db||(OMDB.db=new Promise((ok,no)=>{try{const r=indexedDB.open('bwom',1);r.onupgradeneeded=()=>r.result.createObjectStore('c');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);setTimeout(()=>no('timeout'),3000)}catch(e){no(e)}}).catch(e=>{OMDB.db=null;throw e}))}
async function omDbGet(url){try{const db=await omDb();const v=await new Promise(ok=>{const q=db.transaction('c').objectStore('c').get(url);q.onsuccess=()=>ok(q.result);q.onerror=()=>ok(null)});return v&&v.a===acct()?v:null}catch(e){return null}}
/* Aufräumen ohne die abgelegten Antworten wieder einzulesen (31.12.2026, Rechenzeit): vorher ging jedes Speichern mit einem Zeiger über ALLE abgelegten Antworten
   (je 1–4 MB) und las sie ein, nur um Alter, Grösse und Konto zu erfahren – im Chrome-Profil 0,3–1 s Hauptfaden je gespeichertem Windfeld, bei jedem Reiter.
   Jetzt führt ein kleiner Verzeichnis-Eintrag (Schlüssel OMDB.ix) Alter, Grösse und Konto je Antwort; er wird in derselben Transaktion mitgeschrieben.
   Regeln unverändert: fremdes Konto und älter als die Notfall-Obergrenze weg, danach die ältesten, bis die Summe unter der Grenze liegt.
   Fehlt das Verzeichnis (Bestand von früher), wird es einmal aus dem Bestand aufgebaut. */
OMDB.ix='\u0001verzeichnis';
async function omDbSet(url,v){try{const db=await omDb();const os=db.transaction('c','readwrite').objectStore('c');v.a=acct();
    let X=await new Promise(ok=>{const q=os.get(OMDB.ix);q.onsuccess=()=>ok(q.result);q.onerror=()=>ok(null)});
    if(!X||!X.i){X={i:{}};await new Promise(ok=>{const q=os.openCursor();q.onsuccess=()=>{const c=q.result;if(!c)return ok();if(c.key!==OMDB.ix){const x=c.value||{};X.i[c.key]={t:x.t,n:(x.txt||'').length,a:x.a}}c.continue()};q.onerror=()=>ok()})}
    os.put(v,url);X.i[url]={t:v.t,n:(v.txt||'').length,a:v.a};
    const now=Date.now(),L=[];for(const k of Object.keys(X.i)){const x=X.i[k];if(x.a!==v.a||now-x.t>OMDB.keep){os.delete(k);delete X.i[k]}else L.push({k,t:x.t,n:x.n})}
    let sum=L.reduce((a,x)=>a+x.n,0);for(const x of L.sort((a,b)=>a.t-b.t)){if(sum<=OMDB.max)break;os.delete(x.k);delete X.i[x.k];sum-=x.n}
    os.put(X,OMDB.ix)}catch(e){}}
/* gespeicherte Antwort: {t: Abruf beim Anbieter, s: Notfall-Vermerk, j} aus localStorage (bw2c|t|[!why|]json) oder IndexedDB */
async function omCacheGet(url){const s=LS.get('bw2c|'+url);if(s){const i=s.indexOf('|'),t=+s.slice(0,i);let r=s.slice(i+1),st=null;if(r[0]==='!'){const k=r.indexOf('|');st=r.slice(1,k);r=r.slice(k+1)}try{return{t,s:st,j:JSON.parse(r)}}catch(e){}}
  if(typeof indexedDB==='undefined')return null;const v=await omDbGet(url);if(!v)return null;try{return{t:v.t,s:v.s||null,j:JSON.parse(v.txt)}}catch(e){return null}}
/* Prognose veraltet? Eine Open-Meteo-Prognose beginnt heute 00 Uhr. Liegt der erste Zeitpunkt mehr als 36 h zurück, stammt sie aus einem alten Speicher. */
function omStale(j,url){if(/past_days|historical|start_date/.test(url))return 0;const a=Array.isArray(j)?j[0]:j,t=a&&((a.hourly&&a.hourly.time)||(a.daily&&a.daily.time));if(!t||!t.length)return 0;
  const f=Date.parse(String(t[0]).length<=10?t[0]+'T00:00:00Z':t[0]+'Z');return f&&Date.now()-f>36*3600000?f:0}
function om(url,ttl,label){
  if(label&&window.BWNET)window.BWNET.hint(url,label);const kind=WXK(url),noStore=ttl===0;ttl=ttl||TTL;if(WXTTL[kind])ttl=Math.min(ttl,WXTTL[kind]);
  const c=noStore?null:mem.get(url);if(c&&Date.now()-(c.m&&c.m.t||c.t)<ttl){if(kind)c.p.then(()=>wxNoteC(c.m),()=>{});return c.p}
  const meta={t:0,s:null};
  const p=(async()=>{
    const oc=noStore?null:await omCacheGet(url);let old=oc&&oc.j,oldT=oc?oc.t:0;if(old&&Date.now()-oldT<ttl&&!omStale(old,url)){meta.t=oldT;meta.s=oc.s;if(kind)wxNoteC(meta);return old}
    let raw;try{for(let k=0;;k++){const u=omUrl(url);/* A-22: ohne Netz nicht aufs Minutenbudget warten, sondern gleich «kein Netz» (gespeicherte Daten gelten weiter) */if(typeof navigator!=='undefined'&&navigator.onLine===false)throw{code:'offline',message:'kein Netz'};await omBudget(u);raw=await qGen(()=>scrape(u,k?0:600000,'Open-Meteo Wetterdaten für ein Ballonfahrt-Planungstool abrufen'));
        /* Open-Meteo-Limit: Minutenlimit → warten und neu versuchen; Stunden-/Tageslimit → klar melden */
        const jj=B.extractJSON(raw);
        if(jj&&jj.error&&/limit exceeded|too many/i.test(jj.reason||'')){
          if(/hourly|daily|monthly/i.test(jj.reason)||k>=2)throw{code:'omlimit',message:jj.reason};
          stat('Open-Meteo-Minutenlimit erreicht – neuer Versuch in 65 s …');await sleep(65000);stat('');continue}
        break}}
    catch(e){/* Connector nicht erreichbar: höchstens 12 h alte gespeicherte Daten weiterverwenden und das deutlich anzeigen */
      if(old&&Date.now()-oldT<(WXSOS[kind]||12*3600000)){meta.t=oldT;meta.s='offline';if(kind)wxNoteC(meta);ST.stale=Math.min(ST.stale||Infinity,oldT);const b=$('#stale');if(b){b.hidden=false;b.textContent='Achtung: Der Connector ist gerade nicht erreichbar ('+String((e&&e.message)||e).slice(0,80)+'). Angezeigt werden gespeicherte Daten von '+fDH(ST.stale)+'.'}return old}
      throw e}
    let j=B.extractJSON(raw),txt=raw&&typeof raw.rawHtml==='string'&&/^\s*[{[]/.test(raw.rawHtml)&&/[}\]]\s*$/.test(raw.rawHtml)?raw.rawHtml:null;
    meta.t=raw&&raw.bwT>0?raw.bwT:Date.now();meta.s=raw&&raw.bwS||null;if(kind&&raw&&raw.bwT>0)wxNoteC(meta);
    /* Notfall-Antwort (Service Worker ohne Netz) über der Obergrenze der Datenart: gilt als fehlend */
    if(kind&&meta.s==='offline'&&!(Date.now()-meta.t<=WXSOS[kind]))throw{code:'offline',message:'kein Netz – gespeicherte Wetterdaten zu alt'};
    if(j&&!j.error&&omStale(j,url)){txt=null;/* alte Antwort aus einem Zwischenspeicher: einmal ganz frisch holen */
      try{const r2=await scrape(omUrl(url),0,'Open-Meteo Wetterdaten frisch abrufen');const j2=B.extractJSON(r2);if(j2&&!j2.error)j=j2}catch(e){}
      const f=omStale(j,url);if(f)throw{code:'stale',message:'Wetterdaten veraltet (Stand '+fDay(f)+') – frische Daten gerade nicht abrufbar'}}
    if(j==null)throw{code:'parse',message:'Antwort enthielt keine Wetterdaten'+(raw&&raw.uris&&raw.uris.length?' (der Connector lieferte nur einen Verweis '+raw.uris[0]+' ohne Inhalt)':'')+'. Antwortform: '+String(raw&&raw.shape||shapeOf(raw)).slice(0,220)};
    if(j.error===true)throw{code:'om',message:j.reason||'Open-Meteo-Fehler'};
    /* Länge am Rohtext prüfen statt JSON.stringify auf 2–4-MB-Antworten (blockierte den Browser bis 2,3 s); Notfall-Antworten nicht speichern */
    if(!noStore&&!meta.s){if(txt==null)txt=JSON.stringify(j);const head=meta.t+'|';
      if(txt.length<700000)LS.set('bw2c|'+url,head+txt);else if(typeof indexedDB!=='undefined')omDbSet(url,{t:meta.t,s:null,txt})}
    return j;
  })();
  if(!noStore){mem.set(url,{t:Date.now(),m:meta,p});p.catch(()=>mem.delete(url))}return p;
}
/* Cloudflare-Anmeldung abgelaufen: Seite einmal neu laden – Cloudflare fragt dann nach dem Code. Höchstens alle 10 min. */
function relogin(){try{const k='bw_relogin',l=+sessionStorage.getItem(k)||0;if(Date.now()-l<600000||document.hidden)return;sessionStorage.setItem(k,String(Date.now()));setTimeout(()=>location.reload(),1500)}catch(_){}}
/* Rechnung fehlgeschlagen (Meldung eines Piloten 26.12.2026: «Wenn es einen Fehler hat, kann man nicht weiterfahren»): nie eine Sackgasse – nochmals rechnen oder ohne Plan ins Cockpit */
function errBox(t,run){return'<div class="box l2 errbx" role="alert"><div>'+esc(t)+'</div><div class="note">Das Cockpit läuft auch ohne Rechnung: Position, Höhe, Kurs, gemessener Wind und Aufzeichnung.</div><div class="row" style="margin-top:6px"><button type="button" class="pri" data-errre="'+esc(run)+'">Nochmals rechnen</button><button type="button" data-mfck="">Cockpit ohne Plan</button></div></div>'}
if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('[data-errre]');if(!b)return;const r=document.querySelector(b.dataset.errre);if(r&&!r.disabled)r.click()});
function errText(e){
  const c=e&&e.code,m=String((e&&(e.message||e.text))||e||'');
  if(c==='offline')return'Kein Netz – bereits geladene Wetterdaten bleiben sichtbar. Sobald das Netz wieder da ist, Seite neu laden bzw. nochmals rechnen.';
  /* A-22: unlesbare Antwort – für Piloten verständlich, die technische Form nur in der Konsole */
  if(c==='parse'){try{console.warn('Wetterdaten unlesbar:',m)}catch(_){}return'Die Wetterquelle hat eine leere oder unvollständige Antwort geschickt. Bitte in einer Minute neu laden – bereits geladene Daten bleiben sichtbar.'}
  if(c==='stale')return m+'. Netz und Anmeldung prüfen.';
  if(c==='login')return'Anmeldung abgelaufen – die Seite lädt neu, danach bei Cloudflare neu anmelden.';
  if(c==='om'&&/^offline$/.test(m))return'Keine Verbindung zum Server – Netz prüfen.';
  if(c==='limit')return'Pause nötig: '+((ST.proxy&&ST.proxy.limit)||10)+' Datenabrufe in 10 Minuten erreicht – neue Wetterdaten wieder in '+Math.max(1,Math.ceil((+e.wait||600)/60))+' min. Oder das Tool mit einer PayPal-Spende unterstützen (Hinweis oben).';
  if(/Insufficient credits|out of credits|credits ran out/i.test(m)){const r=/resets at (\d{4}-\d\d-\d\dT[\d:.]+Z)/.exec(m);return'Firecrawl-Guthaben für heute aufgebraucht – keine neuen Wetterdaten abrufbar'+(r?' bis '+fDH(Date.parse(r[1]))+' Uhr':'')+'. Bereits geladene Daten (bis 12 h alt) werden weiter angezeigt. Ohne Wartezeit: ZIP-Version im Browser öffnen (holt die Daten direkt bei Open-Meteo, ohne Firecrawl) oder Firecrawl-Guthaben aufstocken.'}
  if(c==='no_parallel')return m;
  if(c==='omlimit'||/API request limit exceeded/i.test(m))return'Open-Meteo-Abfragelimit erreicht ('+m.slice(0,120)+'). Gratis gelten 600 Abrufe pro Minute, 5000 pro Stunde und 10 000 pro Tag, gezählt nach Orten × Variablen'+(MCP?'; im Artefakt teilt sich der Connector-Server das Kontingent mit anderen Nutzern':'')+'. Abhilfe: unter „Einstellungen“ einen Open-Meteo-API-Schlüssel eintragen (kostenpflichtiges Abo, ohne Minuten-/Stundenlimit) oder später neu laden.';
  if(c==='both'){const cr=/Insufficient credits|out of credits|credits ran out/i.test(m);return'Beide Datenwege gerade nicht nutzbar: Parallel Search ist überlastet'+(cr?' und das Firecrawl-Guthaben für heute ist aufgebraucht':' und Firecrawl lieferte nicht')+'. In ein paar Minuten Seite neu laden – oder die Web-Version strasiballoon.github.io/ballon-wetter öffnen (holt die Daten direkt bei Open-Meteo, ohne Connector). Details: '+m.slice(0,200)}
  if((c==='server_not_connected'||c==='not_granted'||c==='capability_disabled')&&(SET.src||'parallel')==='parallel')return'Parallel-Search-Connector nicht verfügbar. In claude.ai unter Einstellungen → Connectors „Parallel Search“ hinzufügen (gratis, ohne Konto) und beim Laden den Zugriff erlauben.';
  if(c==='server_not_connected'||c==='no_mcp'||c==='not_granted'||c==='capability_disabled')return'Firecrawl-Connector nicht verfügbar. In claude.ai unter Einstellungen → Connectors „Firecrawl“ verbinden und die Seite dort öffnen.';
  if(c==='needs_reauth')return'Firecrawl-Anmeldung abgelaufen – in claude.ai unter Connectors neu verbinden.';
  if(c==='approval_required'||c==='consent_required')return'Freigabe nötig: Seite neu laden und die Connector-Anfrage bestätigen.';
  if(!MCP&&/^(TypeError: )?(failed to fetch|load failed|fetch failed|networkerror[^·]*)$/i.test(m.trim()))return navigator.onLine===false?'Keine Internetverbindung – sobald das Netz wieder da ist, nochmals versuchen.':'Wetterdaten gerade nicht erreichbar (Verbindung unterbrochen oder vom Browser bzw. einem Werbeblocker blockiert) – bitte nochmals versuchen.';
  if(/^(TypeError: )?(failed to fetch|load failed|fetch failed|networkerror[^·]*)$/i.test(m.trim()))return'Verbindung zum Connector kurz unterbrochen („'+m.trim()+'“, auch nach Wiederholungen). Netz/WLAN prüfen und „Neu rechnen“ bzw. Seite neu laden.';
  if(/overload|unavailable|\b(429|503|529)\b/i.test(String((e&&e.message)||e)))return'Der '+((SET.src||'parallel')==='parallel'?'Parallel-Search':'Firecrawl')+'-Connector ist überlastet (auch nach mehreren Wiederholungen). Das liegt nicht an der Seite und nicht an deinen Einstellungen – in ein paar Minuten Seite neu laden oder die Web-Version strasiballoon.github.io/ballon-wetter öffnen (ohne Connector).';
  return'Fehler beim Laden: '+(e&&e.message?e.message:String(e))+(c?' ['+c+(e.server?' · '+e.server:'')+']':'');
}
/* Kartendetails: feines Relief (Elevation-API, 100 Punkte je Abruf) und OSM-Kacheln; dauerhaft im Browser gespeichert */
const MONTH=30*864e5;
MD.loader={
  async dem(L,ty,tx){
    const k='bw2d|'+L+'/'+ty+'/'+tx,p=B.fineTilePts(L,ty,tx);
    const j=await om('https://api.open-meteo.com/v1/elevation?'+B.qs({latitude:p.la.join(','),longitude:p.lo.join(',')}),MONTH);
    if(!j.elevation||j.elevation.length!==100)throw{message:'Höhendaten unvollständig'};
    const a=j.elevation.map(x=>Math.round(x));B.DEM.fine.set(B.fineKey(L,ty,tx),a);B.DEM.ver++;LS.set(k,a.join(','));return null;
  },
  async osm(lv,ty,tx){
    const k='bw2o|'+lv+'/'+ty+'/'+tx,s=LS.get(k);
    if(s){const i=s.indexOf('|');if(Date.now()-(+s.slice(0,i))<MONTH){try{return JSON.parse(s.slice(i+1))}catch(e){}}}
    return qOvp(async()=>{
      let j=null;
      for(let a=0;a<2&&!(j&&j.elements);a++){if(a)await sleep(2500);j=B.extractJSON(await scrape(B.osmUrl(lv,ty,tx)+(a?'%0A':''),a?0:MONTH,'OpenStreetMap-Kartendetails für die Karte eines Ballonfahrt-Planungstools abrufen'))}
      if(!j||!j.elements)throw{message:'Overpass lieferte keine Daten'};
      const d=B.osmParse(lv,j),str=JSON.stringify(d);if(str.length<350000)LS.set(k,Date.now()+'|'+str);
      await sleep(400);return d;
    });
  },
  async osmIt(bb){
    return qOvp(async()=>{const j=B.extractJSON(await scrape('https://api.openstreetmap.org/api/0.6/map.json?bbox='+bb.join(','),MONTH,'OpenStreetMap-Kartendetails für die Karte eines Ballonfahrt-Planungstools abrufen'));
      if(!j||!j.elements)throw{message:'OSM-API lieferte keine Daten'};return B.osmParseApi(j)});
  }
};

/* ---------- Region: Daten ---------- */
const siteOf=id=>sites().find(s=>s.id===id);
const groupOf=s=>s.g==='Tal'?{id:'tal',lat:HASLE.lat,lon:HASLE.lon}:{id:s.id,lat:s.lat,lon:s.lon};
async function loadSurface(){
  /* Konto ohne eigene Startplätze: nichts abrufen – ein Abruf ohne Koordinaten endete mit «Provide latitude and longitude» (Meldung eines Nutzers, 25.12.2026) */
  if(!sites().length){ST.surf=[];ST.surfAt=Date.now();return}
  const ss=sites(),P=B.parseOM(await om(B.urlSurface(ss)));
  if(P.length!==ss.length)throw{code:'parse',message:'Antwort unvollständig'};
  ST.surf=ss.map((s,i)=>Object.assign(P[i],s,{elev:P[i].elev!=null?P[i].elev:(s.elev0||500)}));ST.surfAt=Date.now();applyStrasi();
  for(const S of ST.surf){const z=ST.hz[S.id+S.lat+S.lon];if(z)S.hz=z}
  loadHz();
}
/* Gelände um die Bergstartplätze: je 15°-Richtung Höhen in 1,5–14 km (Elevation-API, 2 Abrufe je Platz, 30 Tage gespeichert) */
ST.hz={};
async function loadHz(){
  for(const S of(ST.surf||[]).filter(x=>x.g==='Berg')){
    if(S.mtn&&S.mtn.hz){S.hz=S.mtn.hz;continue}
    const key=S.id+S.lat+S.lon;if(ST.hz[key]){S.hz=ST.hz[key];continue}
    const c=LS.get('bw2hz|'+key);
    if(c){const i=c.indexOf('|');if(Date.now()-(+c.slice(0,i))<MONTH){try{S.hz=ST.hz[key]=JSON.parse(c.slice(i+1));continue}catch(e){}}}
    const pts=[];for(let k=0;k<24;k++)for(const d of B.HZ_D){const q=B.advance(S.lat,S.lon,d*1000*Math.sin(k*15*B.R),d*1000*Math.cos(k*15*B.R),1);pts.push([+q[0].toFixed(5),+q[1].toFixed(5)])}
    try{const el=[];for(let i=0;i<pts.length;i+=100){const part=pts.slice(i,i+100);
        const j=await om('https://api.open-meteo.com/v1/elevation?'+B.qs({latitude:part.map(p=>p[0]).join(','),longitude:part.map(p=>p[1]).join(',')}),MONTH);
        if(!j||!j.elevation||j.elevation.length!==part.length)throw{message:'Höhendaten unvollständig'};el.push(...j.elevation)}
      const hz=[];for(let k=0;k<24;k++)hz.push(el.slice(k*B.HZ_D.length,(k+1)*B.HZ_D.length).map(x=>Math.round(x)));
      S.hz=ST.hz[key]=hz;LS.set('bw2hz|'+key,Date.now()+'|'+JSON.stringify(hz))}
    catch(e){S.hzErr=errText(e)}
  }
  if(ST.surf){renderHead();renderRest()}
}
async function loadProfile(s){
  const k=s.id+s.lat+s.lon;if(ST.prof[s.id]&&ST.prof[s.id].k===k)return;
  ST.prof[s.id]={k,busy:true};
  try{const P=B.parseOM(await om(B.urlProfile(s)))[0];ST.prof[s.id]=Object.assign(P,{k,lat:s.lat,lon:s.lon})}catch(e){ST.prof[s.id]={k,err:errText(e)}}
}
/* Raster des Region-Windfelds: auf der eigenen Seite (Zwischenserver/direkt) 13×13 Punkte im Abstand ~8 km (0,075° × 0,1125°, ±50 km) –
   so fein, dass die echte Auflösung von ICON-D2 (wirksam ≈ 4–5 Gitterweiten ≈ 10 km) erhalten bleibt; im Claude-Artefakt (Connector) 5×5 Punkte ~22 km. */
const inClaude=()=>!!(window.claude&&window.claude.use);
const regGrid=()=>{const f=!inClaude(),n=f?6:2,sy=f?0.075:0.2,sx=f?0.1125:0.3,dy=[],dx=[];for(let k=-n;k<=n;k++){dy.push(+(k*sy).toFixed(4));dx.push(+(k*sx).toFixed(4))}return{dy,dx,n:2*n+1,km:Math.round(sy*111),ext:Math.round(n*sy*111)}};
/* feines Windfeld: grosse Raster werden in Pakete zu höchstens 60 Punkten aufgeteilt und parallel geladen (max. 4 gleichzeitig) */
async function fetchField(lats,lons,model,pl,rowsOnly,fd,label){
  const pts=[];for(const a of lats)for(const b of lons)pts.push([a,b]);const nx=lons.length;
  let S;
  if(pts.length>60){const CH=[];for(let i=0;i<pts.length;i+=60)CH.push(pts.slice(i,i+60));const out=new Array(CH.length);let k=0;
    await Promise.all([0,1,2,3].map(async()=>{while(k<CH.length){const i=k++;const r=B.parseOM(await om(B.urlField(CH[i],model,pl,fd),undefined,label));if(r.length!==CH[i].length)throw{code:'parse',message:'Windfeld unvollständig'};out[i]=r}}));
    S=[].concat(...out);const rows=[];for(let y=0;y<lats.length;y++)rows.push(S.slice(y*nx,y*nx+nx));return B.buildField(rows,lats,lons,pl)}
  try{if(rowsOnly)throw{code:'parse'};S=B.parseOM(await om(B.urlField(pts,model,pl,fd),undefined,label));if(S.length!==pts.length)throw{code:'parse',message:'unvollständig'}}
  catch(e){if(e.code!=='parse')throw e;const rs=await Promise.all(lats.map((_,y)=>om(B.urlField(pts.slice(y*nx,y*nx+nx),model,pl,fd),undefined,label).then(B.parseOM)));S=[];for(const r of rs){if(r.length!==nx)throw{code:'parse',message:'Antwort unvollständig'};S=S.concat(r)}}
  const rows=[];for(let y=0;y<lats.length;y++)rows.push(S.slice(y*nx,y*nx+nx));
  return B.buildField(rows,lats,lons,pl);
}
async function loadFields(g){
  if(ST.fields[g.id])return;const fd=ST.fields[g.id]={busy:true,m:{}};
  const RG=regGrid(),lats=RG.dy.map(d=>+(g.lat+d).toFixed(4)),lons=RG.dx.map(d=>+(g.lon+d).toFixed(4));
  loadMB(g);
  /* E4: Gelände am Platz ausserhalb der eingebauten Raster über den Server nachladen (Standardfahrt, Höhe über Grund) */
  if(window.BWF&&BWF.ensureDemLocal)BWF.ensureDemLocal(g.lat,g.lon).then(()=>renderTraj()).catch(()=>{});
  await Promise.all(modelsAt(g).filter(m=>m[0]!=='mb').map(async m=>{
    try{const F=await fetchField(lats,lons,m[0],B.PL_REG,false,undefined,'Region');fd.m[m[0]]=F.tv0===Infinity?{err:'keine Höhenwinde verfügbar'}:F}catch(e){fd.m[m[0]]={err:errText(e)}}
    renderTraj();
  }));
  fd.busy=false;renderTraj();
}
/* meteoblue als fünftes Modell: Schlüssel bleibt nur im Browser (localStorage), wird nie mitveröffentlicht */
async function mbGet(lat,lon,domain){
  const url=B.mbUrl(lat,lon,SET.mbKey,domain),c=mem.get(url);if(c&&Date.now()-c.t<TTL)return c.p;
  const p=(async()=>{const j=B.mbFind(await qGen(()=>scrape(url,600000,'meteoblue Windprofil für ein Ballonfahrt-Planungstool abrufen')));
    if(!j)throw{code:'mb',message:'meteoblue: keine lesbare Antwort'};
    if(!j.data_1h)throw{code:'mb',message:'meteoblue: '+(j.error_message||j.message||'Fehler')};
    return B.mbParse(j,lat,lon)})();
  mem.set(url,{t:Date.now(),p});p.catch(()=>mem.delete(url));return p;
}
async function mbAirGet(lat,lon){const url=B.mbAirUrl(lat,lon,SET.mbKey),c=mem.get(url);if(c&&Date.now()-c.t<TTL)return c.p;
  const p=(async()=>{const j=B.mbFind(await qGen(()=>scrape(url,600000,'meteoblue Luftschichtung (Thermik, Gewitter) für ein Ballonfahrt-Planungstool abrufen')));if(!j)throw{code:'mb',message:'meteoblue: keine lesbare Antwort'};return B.mbAirParse(j)})();
  mem.set(url,{t:Date.now(),p});p.catch(()=>mem.delete(url));return p}
/* Karte «Thermik & Gewitter» am gewählten Startplatz (meteoblue air-1h); ohne Schlüssel oder ohne Paket bleibt sie still weg */
function renderAtm(){const el=$('#r-atm');if(!el)return;const S=siteOf(Q.site);if(!SET.mbKey||!S){el.innerHTML='';return}
  ST.atm=ST.atm||{};const k=S.lat.toFixed(3)+','+S.lon.toFixed(3),X=ST.atm[k];
  if(!X){ST.atm[k]={busy:true};mbAirGet(S.lat,S.lon).then(A=>{ST.atm[k]={A}}).catch(e=>{ST.atm[k]={err:errText(e)}}).then(()=>{try{renderAtm()}catch(e){}});el.innerHTML='';return}
  if(X.busy||X.err||!X.A){el.innerHTML='';return}
  const d=Q.day||0,base=new Date(new Date().toLocaleDateString('sv',{timeZone:'Europe/Zurich'})+'T00:00:00'),t0=base.getTime()+d*864e5,su=B.sunTimes(t0+12*36e5,S.lat,S.lon),D=B.airDay(X.A,t0,t0+864e5,su.rise,su.set);
  if(!D){el.innerHTML='';return}
  const SY=window.BWSYM||{},hm=t=>t==null?'–':fHM(t),f0=v=>v==null?'–':Math.round(v),tsl=D.ts==null?0:D.ts>=40?2:D.ts>=20?1:0;
  const tip=(sym,lab,val,txt)=>'<div class="atm-i" data-tip="'+esc('<b>'+lab+'</b><br>'+txt)+'">'+sym+'<span><b>'+val+'</b><small>'+lab+'</small></span></div>';
  const ico=p=>'<svg class="wsy" viewBox="0 0 24 24" aria-hidden="true">'+p+'</svg>';
  const thS=ico('<path d="M12 21V9m-4 4 4-4 4 4M7 20c0-3 2-3 2-6M17 20c0-3-2-3-2-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>');
  const cuS=ico('<path d="M6 17h12a4 4 0 0 0 0-8 5 5 0 0 0-9.500-1.500A4 4 0 0 0 6 17z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 20h18" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2 2"/>');
  const flS=ico('<text x="12" y="16" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">0°</text><path d="M2 19h20" stroke="currentColor" stroke-width="1.6"/>');
  const blS=ico('<path d="M3 8h18" stroke="currentColor" stroke-width="2"/><path d="M6 20c2-4 0-6 2-10M12 20c2-4 0-6 2-10M18 20c-2-4 0-6-2-10" fill="none" stroke="currentColor" stroke-width="1.5"/>');
  let h='<div class="card"><h2>Thermik &amp; Gewitter · '+esc(S.n.split(' (')[0])+' · '+fDay(t0+12*36e5)+'</h2><div class="atm">'+
    tip(thS,'Thermik',D.thOn?hm(D.thOn)+'–'+hm(D.thOff):'keine','Aufwind ab 1 m/s'+(D.up!=null?' (max. '+D.up.toFixed(1)+' m/s)':'')+'. Morgenfahrt vor Beginn beenden, Abendfahrt erst nach dem Ende starten.')+
    tip(lamp(tsl)+(SY.ts||''),'Gewitter (TS)',f0(D.ts)+' %',(D.tsT?'Höchste Wahrscheinlichkeit um '+hm(D.tsT)+'. ':'')+'CAPE '+f0(D.cape)+' J/kg · Lifted Index '+(D.li==null?'–':D.li.toFixed(1))+' (unter 0 = labil).')+
    tip(cuS,'Quellwolken (CU)',D.ccb?f0(D.ccb)+'–'+f0(D.cct)+' m':'keine','Basis und Obergrenze der Quellwolken zur Zeit der stärksten Thermik, Meter über Meer.')+
    tip(blS,'Grenzschicht',f0(D.blh)+' m','Höhe der durchmischten Schicht am Nachmittag. Darüber liegt meist eine Inversion.')+
    tip(flS,'Nullgradgrenze',f0(D.fl)+' m','Höhe der 0-°C-Grenze über Meer um Mittag.')+'</div>';
  const w=[];if(tsl===2)w.push('Gewitter wahrscheinlich – nicht fahren.');else if(tsl===1)w.push('Gewitter möglich – Entwicklung beobachten.');
  h+=(w.length?'<div class="box l'+tsl+'">'+esc(w.join(' '))+'</div>':'')+'<div class="note">meteoblue (Paket air) – Planungshilfe.</div></div>';el.innerHTML=h}
async function loadMB(g,force){
  const fd=ST.fields[g.id];if(!fd)return;
  if(!SET.mbKey){delete fd.m.mb;return}
  if(fd.m.mb&&!force)return;
  fd.m.mb={err:'lädt …'};fd.mbBusy=true;renderTraj();
  const dom=SET.mbDomain==null?'NEMS4':SET.mbDomain,n3=SET.mbGrid===3;
  const lats=n3?[-0.3,0,0.3].map(d=>+(g.lat+d).toFixed(3)):[g.lat],lons=n3?[-0.45,0,0.45].map(d=>+(g.lon+d).toFixed(3)):[g.lon];
  try{
    const rows=[];for(const la of lats)rows.push(await Promise.all(lons.map(lo=>mbGet(la,lo,dom))));
    const F=B.buildField(rows,lats,lons,B.PL_MB);F.single=!n3;F.run=rows[0][0].run;
    fd.m.mb=F.tv0===Infinity?{err:'keine Höhenwinde in der Antwort'}:F;fd.mbRows={lats,lons,rows};
  }catch(e){fd.m.mb={err:errText(e).replace('Fehler beim Laden: ','')}}
  fd.mbBusy=false;renderTraj();const o=$('#s-keys');if(o)o.innerHTML=outsideBox();
}
function mbPanel(c){
  const m=c.fd&&c.fd.m.mb,has=!!SET.mbKey;
  if(ST.proxy)return'';/* ohne Zugang erscheint meteoblue gar nicht (Entscheid David 19.12.2026) */
  return'<details '+(ST.open.mb?'open':'')+' data-open="mb" style="margin-top:8px"><summary>meteoblue'+(has?(m&&!m.err?' – aktiv':m?' – '+esc(m.err):''):' – Schlüssel eintragen')+'</summary>'+
    '<div class="row" style="margin:6px 0"><label>API-Schlüssel <input id="mbkey" type="password" autocomplete="off" style="width:170px" placeholder="'+(has?'gespeichert (••••)':'meteoblue API-Key')+'"></label>'+
    '<label>Modell <select id="mbdom">'+[['NEMS4','NEMS4 (wie Webseite)'],['','meteoblue-Standard'],['ICOND2','ICON-D2']].map(o=>'<option value="'+o[0]+'"'+((SET.mbDomain==null?'NEMS4':SET.mbDomain)===o[0]?' selected':'')+'>'+o[1]+'</option>').join('')+'</select></label>'+
    '<label>Windfeld <select id="mbgrid"><option value="1"'+(SET.mbGrid===3?'':' selected')+'>1 Punkt</option><option value="3"'+(SET.mbGrid===3?' selected':'')+'>3×3 Punkte</option></select></label>'+
    '<button id="mbsave" class="pri">Speichern &amp; laden</button>'+(has?'<button id="mbdel">Schlüssel löschen</button>':'')+'</div>'+
    '<div class="note">Schlüssel bleibt in diesem Browser. Jeder Abruf kostet meteoblue-Credits.'+(m&&m.run?' Modelllauf: '+esc(String(m.run))+'.':'')+'</div></details>';
}
function custBox(){const C=SET.cust||{},pick=mapR&&mapR.onPick;
  return'<details class="cust"'+(SET.custOpen||pick?' open':'')+'><summary><b>Eigener Startplatz</b> – Koordinaten eingeben oder auf der Karte wählen</summary><div class="row" style="margin:6px 0">'+
    '<label>Name<input type="text" id="c-n" value="'+esc(C.n||'')+'" placeholder="z. B. Napf" style="width:140px"></label>'+
    '<label>Google-Maps-Link oder Koordinaten<input type="text" id="c-ll" value="'+(custOK()?(+C.lat).toFixed(5)+', '+(+C.lon).toFixed(5):'')+'" placeholder="Link einfügen oder 47.0161, 7.6503" style="width:320px"></label>'+
    '<button data-cust="set">übernehmen</button><button data-cust="pick"'+(pick?' class="pri"':'')+'>'+(pick?'jetzt auf die Karte klicken …':'auf der Karte wählen')+'</button>'+(custOK()?'<button data-cust="del">entfernen</button>':'')+
    '</div>'+(ST.mark?'<div class="row" style="margin:4px 0"><button class="pri" data-cust="mark">Kartenpunkt '+ST.mark.lat.toFixed(4)+', '+ST.mark.lon.toFixed(4)+' als Startplatz übernehmen</button></div>':'')+'<div class="note">Google-Maps-Link, Koordinaten oder Klick in die Karte.</div></details>'}
/* Koordinaten lesen: Dezimalgrad oder Grad/Minuten/Sekunden */
function parseLL(s){s=String(s||'').trim();
  /* Google-Maps-Link: Ortsmarke (!3d…!4d…) vor Kartenmitte (@lat,lon), sonst q=/ll=/query= */
  if(/google\.|goo\.gl|maps\./i.test(s)){let u=s;try{u=decodeURIComponent(s)}catch(e){}
    let m=u.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);if(m)return[+m[1],+m[2]];
    m=u.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);if(m)return[+m[1],+m[2]];
    m=u.match(/[?&](?:q|ll|query|center|destination)=(-?\d+(?:\.\d+)?)[, ]+(-?\d+(?:\.\d+)?)/);if(m)return[+m[1],+m[2]];
    return null}const dms=[...s.matchAll(/(\d+(?:[.,]\d+)?)\s*°\s*(?:(\d+(?:[.,]\d+)?)\s*['′]\s*)?(?:(\d+(?:[.,]\d+)?)\s*["″]\s*)?([NSEWO])?/gi)];
  if(dms.length>=2)return dms.slice(0,2).map(m=>{let x=+m[1].replace(',','.')+(m[2]?+m[2].replace(',','.')/60:0)+(m[3]?+m[3].replace(',','.')/3600:0);if(/[SW]/i.test(m[4]||''))x=-x;return x});
  const parts=s.includes(';')||/\s/.test(s.replace(/,\s+/g,' '))?s.replace(/,\s+/g,' ').split(/[\s;]+/):s.split(',');
  const n=parts.map(x=>+x.replace(',','.')).filter(x=>x!==''&&isFinite(x));return n.length>=2?[n[0],n[1]]:null}
function setCust(lat,lon,n){SET.cust={n:(n!=null&&n!==''?n:(SET.cust&&SET.cust.n))||'Eigener Startplatz',lat:+lat.toFixed(5),lon:+lon.toFixed(5)};SET.custOpen=true;saveSet();Q.site='cust';Q.hour=null;
  if(mapR)mapR.onPick=null;ST.surf=null;delete ST.fields.cust;if(ST.prof)delete ST.prof.cust;if(ST.strasi)delete ST.strasi.cust;loadRegion()}
function custFromInput(){const raw=($('#c-ll')||{}).value||'',v=parseLL(raw);
  if(!v||Math.abs(v[0])>90||Math.abs(v[1])>180){stat(/goo\.gl|maps\.app/i.test(raw)?'Kurzlink kann nicht aufgelöst werden – bitte den langen Link aus der Adresszeile von Google Maps einfügen':'Koordinaten nicht lesbar – Google-Maps-Link oder z. B. 47.0161, 7.6503');return}
  let n=($('#c-n')||{}).value;if(!n){const m=raw.match(/\/place\/([^/@]+)/);if(m){try{n=decodeURIComponent(m[1].replace(/\+/g,' '))}catch(e){n=m[1]}}}
  setCust(v[0],v[1],n)}
/* Datei speichern: im Browser als Download, in Claude über „downloads“, sonst Text zum Kopieren */
async function saveFile(filename,text,mime,msgEl){
  const blob=new Blob([text],{type:mime||'application/gpx+xml'});
  /* Handy: Teilen-Dialog (Dateien, Mail, WhatsApp, AirDrop); klappt das nicht, normaler Download */
  if(!(window.claude&&window.claude.use)&&navigator.canShare&&window.matchMedia&&matchMedia('(pointer:coarse)').matches&&typeof File!=='undefined'){
    try{const f=new File([blob],filename,{type:mime||'application/octet-stream'});if(navigator.canShare({files:[f]})){await navigator.share({files:[f],title:filename});if(msgEl)msgEl.textContent='Geteilt: '+filename;return true}}
    catch(e){if(e&&e.name==='AbortError'){if(msgEl)msgEl.textContent='Abgebrochen.';return true}}}
  try{if(!window.claude||!window.claude.use){const u=URL.createObjectURL(blob),l=document.createElement('a');l.href=u;l.download=filename;document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);if(msgEl)msgEl.textContent='Gespeichert: '+filename;return true}
    if(!DL)DL=await window.claude.use('downloads');if(!DL)throw 0;await DL.save({filename,data:blob});if(msgEl)msgEl.textContent='Gespeichert: '+filename;return true}
  catch(e){if(msgEl)msgEl.innerHTML='Speichern hier nicht möglich – GPX-Text zum Kopieren:<textarea readonly style="width:100%;height:120px">'+esc(text)+'</textarea>';return false}
}
const gpxName=(s,t)=>(s+'-'+new Date(t||Date.now()).toISOString().slice(0,16).replace(/[-:T]/g,'')).toLowerCase().replace(/[^a-z0-9äöü._-]+/g,'-')+'.gpx';
/* ---------- Eigener Startplatz für Alpen, Weitfahrt, Eco Flight (gleiche Bedienung wie in der Region) ----------
   PK[key]={map:()=>VMap, cur:()=>{n,lat,lon}|null, set:(n,lat,lon)=>…, del:()=>…, render:()=>…} */
const PK={},PKM={};
/* Stern am gewählten Startplatz: Favorit speichern/entfernen (David 24.12.2026 – direkt dort, wo man plant) */
function favStar(id){const e=(Array.isArray(SET.sites)?SET.sites:[]).find(x=>x&&String(x.id)===String(id));if(!e)return'';const f=!!e.fav;
  return' <button type="button" class="favstar'+(f?' on':'')+'" data-favtog="'+esc(String(id))+'" aria-pressed="'+f+'" title="'+esc(f?'Favorit entfernen':'Als Favorit speichern')+'" aria-label="'+esc(f?'Favorit entfernen':'Als Favorit speichern')+'">'+(f?'★':'☆')+'</button>'}
document.addEventListener('click',ev=>{const b=ev.target&&ev.target.closest&&ev.target.closest('[data-favtog]');if(!b)return;ev.preventDefault();
  const e=(Array.isArray(SET.sites)?SET.sites:[]).find(x=>x&&String(x.id)===b.dataset.favtog);if(!e)return;e.fav=!e.fav;saveSet();
  if(ST.surf)ST.surf.forEach(x=>{if(x.id===String(e.id)){x.fav=e.fav;x.grp=e.fav?'Favoriten':'Meine Startplätze'}});try{render()}catch(_){}favDraw();
  if(window.BW&&window.BW.stat)window.BW.stat(e.fav?'«'+e.n+'» ist jetzt Favorit.':'«'+e.n+'» ist kein Favorit mehr.')});
function pickBox(key,open){const P=PK[key];if(!P)return'';if(window.BWSITE)return window.BWSITE.box(key);const C=P.cur(),m=PKM[key],map=P.map&&P.map(),pick=map&&map.onPick;
  return'<details class="cust"'+(open||pick||m?' open':'')+'><summary><b>Eigener Startplatz</b> – Google-Maps-Link, Koordinaten oder Klick auf die Karte</summary><div class="row" style="margin:6px 0">'+
    '<label>Name<input type="text" id="pk-n-'+key+'" value="'+esc(C&&C.n||'')+'" placeholder="z. B. Napf" style="width:140px"></label>'+
    '<label>Google-Maps-Link oder Koordinaten<input type="text" id="pk-ll-'+key+'" data-pkin="'+key+'" value="'+(C?(+C.lat).toFixed(5)+', '+(+C.lon).toFixed(5):'')+'" placeholder="Link einfügen oder 47.0161, 7.6503" style="width:300px"></label>'+
    '<button data-pk="set|'+key+'">übernehmen</button><button data-pk="pick|'+key+'"'+(pick?' class="pri"':'')+'>'+(pick?'jetzt auf die Karte klicken …':'auf der Karte wählen')+'</button>'+(C?'<button data-pk="del|'+key+'">entfernen</button>':'')+'</div>'+
    (m?'<div class="row" style="margin:4px 0"><button class="pri" data-pk="mark|'+key+'">Kartenpunkt '+m.lat.toFixed(4)+', '+m.lon.toFixed(4)+' als Startplatz übernehmen</button></div>':'')+
    '<div class="note">'+(C?'Aktiv: <b>'+esc(C.n)+'</b> '+(+C.lat).toFixed(4)+'°N '+(+C.lon).toFixed(4)+'°E'+(B.elev(+C.lat,+C.lon)!=null?' · Gelände ≈ '+Math.round(B.elev(+C.lat,+C.lon))+' m':'')+'. ':'')+'Google-Maps-Link, Koordinaten oder Klick in die Karte.</div></details>'}
function pkApply(key,lat,lon,n){const P=PK[key];if(!P)return;const map=P.map&&P.map();if(map)map.onPick=null;PKM[key]=null;
  if(!n){const raw=(document.querySelector('#pk-ll-'+key)||{}).value||'',m=raw.match(/\/place\/([^/@]+)/);if(m){try{n=decodeURIComponent(m[1].replace(/\+/g,' '))}catch(e){n=m[1]}}}
  P.set(n||'Eigener Startplatz',+lat.toFixed(5),+lon.toFixed(5));saveSet();P.render()}
function pkInput(key){const raw=(document.querySelector('#pk-ll-'+key)||{}).value||'',v=parseLL(raw);
  if(!v||Math.abs(v[0])>90||Math.abs(v[1])>180){stat(/goo\.gl|maps\.app/i.test(raw)?'Kurzlink kann nicht aufgelöst werden – bitte den langen Link aus der Adresszeile von Google Maps einfügen':'Koordinaten nicht lesbar – Google-Maps-Link oder z. B. 47.0161, 7.6503');return}
  pkApply(key,v[0],v[1],(document.querySelector('#pk-n-'+key)||{}).value)}
/* Reiter Favoriten, «+ Ort hinzufügen»: der gewählte Ort wird Startplatz und gleich Favorit; steht er schon in der Liste, wird er nur zum Favoriten.
   Danach schliesst die Suche, das Wetter der Startplätze lädt neu und die neue Karte erscheint (der Stern daran nimmt den Favoriten wieder weg). */
const favDraw=()=>{try{window.BWMF&&window.BWMF.render(true)}catch(e){}};
function favPlace(n,lat,lon){if(!Array.isArray(SET.sites))SET.sites=sites().filter(s=>s.id!=='cust').map(s=>({id:s.id,n:s.n,lat:s.lat,lon:s.lon,elev:s.elev0!=null?s.elev0:null,fav:!!s.fav}));
  const ex=SET.sites.find(s=>s&&Math.abs(+s.lat-lat)<1e-4&&Math.abs(+s.lon-lon)<1e-4);
  if(ex){ex.fav=true;ST.favLast=ex}
  else{if(SET.sites.length>=300){stat('Die Liste der Startplätze ist voll (300).');return}const nm=String(n||'').trim(),o={id:'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),n:(nm&&!/^(Eigener )?Startplatz$/.test(nm)?nm:'Startplatz '+lat.toFixed(3)+', '+lon.toFixed(3)).slice(0,80),lat,lon,elev:null,fav:true};SET.sites.push(o);ST.favLast=o}
  ST.favAdd=false;ST.surf=null;setTimeout(()=>{try{loadRegion()}catch(e){}},0)}
if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('[data-favnew]');if(!b)return;ST.favAdd=!ST.favAdd;ST.favLast=null;favDraw();
  if(ST.favAdd)setTimeout(()=>{const q=document.querySelector('#sb-q-fav');if(q)try{q.focus()}catch(x){}},60)});
function pkRegister(key,o){PK[key]=o;const map=o.map&&o.map();if(map&&!map._pkHook){map._pkHook=1;const prev=map.onMark;map.onMark=q=>{if(prev)try{prev(q)}catch(e){}PKM[key]=q;o.render()}}}
/* cur: der eben hinzugefügte Ort – so trägt die Ortssuche (site.js) Höhe und Zeitzone gleich in den neuen Startplatz ein */
pkRegister('fav',{map:()=>null,cur:()=>ST.favLast||null,set:favPlace,del:()=>{},render:favDraw});
if(typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('[data-pk]');if(!b)return;const a=b.dataset.pk.split('|'),key=a[1],P=PK[key];if(!P)return;
    if(a[0]==='set')pkInput(key);
    else if(a[0]==='mark'){const q=PKM[key];if(q)pkApply(key,q.lat,q.lon,(document.querySelector('#pk-n-'+key)||{}).value)}
    else if(a[0]==='pick'){const map=P.map&&P.map();if(!map)return;if(map.onPick){map.onPick=null;P.render();return}map.onPick=q=>pkApply(key,q.lat,q.lon,(document.querySelector('#pk-n-'+key)||{}).value);P.render();stat('Startplatz: auf die Karte klicken')}
    else if(a[0]==='del'){P.del();PKM[key]=null;saveSet();P.render()}});
  document.addEventListener('keydown',e=>{const t=e.target;if(e.key==='Enter'&&t&&t.id&&/^pk-(ll|n)-/.test(t.id)){e.preventDefault();pkInput(t.id.replace(/^pk-(ll|n)-/,''))}});
  document.addEventListener('paste',e=>{const t=e.target;if(t&&t.dataset&&t.dataset.pkin)setTimeout(()=>{if(parseLL(t.value))pkInput(t.dataset.pkin)},0)});
}
/* Seite wieder geöffnet (Handy holt sie oft aus dem Speicher): Wetter älter als 2 h → neu laden, vergangene Fenster ausblenden */
function wake(){if(document.hidden)return;const S0=ST.surf&&ST.surf[0],d0=S0&&S0.daily&&S0.daily.time&&S0.daily.time[0],today=new Date().toISOString().slice(0,10);
  if(ST.surfAt&&(Date.now()-ST.surfAt>2*3600000||(d0&&d0<today))&&!ST.busyWake){ST.busyWake=1;Promise.resolve(loadRegion()).finally(()=>{ST.busyWake=0})}else if(ST.surf)renderRegion()}
if(typeof document!=='undefined'&&document.addEventListener){document.addEventListener('visibilitychange',wake);window.addEventListener&&window.addEventListener('pageshow',e=>{if(e&&e.persisted)wake()});window.addEventListener&&window.addEventListener('focus',wake);setInterval(wake,10*60000)}
async function loadRegion(){newAct('region');
  /* noch kein Startplatz im Konto: Hinweis statt Rechnung */
  if(!sites().length){const h=$('#r-head');if(h)h.innerHTML='<div class="card"><h2>Noch kein Startplatz</h2><p>Lege unter «Mein Profil» deine Startplätze an – mit Suche, Koordinaten, GPS oder auf der Karte. Sie gelten in allen Reitern und auf jedem Gerät.</p><p><a class="btn pri" href="profil.html#startplaetze">Startplatz anlegen</a></p></div>';stat('');return}
  stat('Lade Wetterdaten …');ST.surfErr=null;renderRegion();
  try{await loadSurface();stat('Open-Meteo · geladen '+fHM(ST.surfAt))}catch(e){ST.surfErr=e;stat(errText(e));renderRegion();try{window.BWMF&&window.BWMF.render()}catch(x){}return}
  try{window.BWMF&&window.BWMF.render()}catch(x){}/* Favoriten-Übersicht */
  renderRegion();ensureSite();
}
/* ---------- Messstationen (ballonfrieden.ch: MeteoSchweiz, DWD, GeoSphere, Météo-France, Südtirol) ---------- */
const STN_URL='https://ballonfrieden.ch/wetterstationen/api.php?a=latest';
function stnFind(v,d){d=d||0;if(d>12||v==null)return null;
  if(typeof v==='string'){const i=v.indexOf('{');if(i<0)return null;const e=v.lastIndexOf('}');if(e<i)return null;try{return stnFind(JSON.parse(v.slice(i,e+1)),d+1)}catch(_){return null}}
  if(Array.isArray(v)){for(const x of v){const r=stnFind(x,d+1);if(r)return r}return null}
  if(typeof v==='object'){if(Array.isArray(v.stations))return v;for(const k of Object.keys(v)){const r=stnFind(v[k],d+1);if(r)return r}}
  return null}
function loadStations(force){
  if(ST.stnBusy)return ST.stnP;if(!force&&ST.stnTry&&Date.now()-ST.stnTry<10*60000)return Promise.resolve();
  return ST.stnP=loadStations0();
}
async function loadStations0(){
  ST.stnBusy=true;ST.stnTry=Date.now();ST.stnErr=null;renderStations();
  try{const j=stnFind(await qGen(()=>scrape(STN_URL,300000,'Aktuelle Messwerte von Wetterstationen für ein Ballonfahrt-Planungstool lesen')));
    if(!j)throw{message:'keine lesbare Antwort'};
    ST.stn=j.stations.filter(s=>s&&s.lat>43.5&&s.lat<48.6&&s.lon>5&&s.lon<11.6);ST.stnAt=Date.now();
    window.MapData.stations=ST.stn;window.MapData.stTh=SET.th;window.MapData.showSt=SET.showSt!==false;window.MapData.redraw&&window.MapData.redraw();
  }catch(e){ST.stnErr=errText(e);try{console.warn('Messstationen:',ST.stnErr)}catch(_){}}
  ST.stnBusy=false;renderStations();
}
function renderStations(){
  /* Register «Stationen» weltweit (stationen.js): Frieden + MeteoSchweiz + METAR; dort gezeichnet */
  if(window.BWSTN){window.BWSTN.render();return}
  const el=$('#r-stn');if(!el)return;const S=siteOf(Q.site);
  let h='<div class="card"><h2>Messwerte jetzt · Stationen um '+(S?esc(S.n.split(' (')[0]):'')+'</h2>';
  if(!ST.stn){h+=ST.stnErr?'<div class="note">'+esc(navigator.onLine===false?'Messstationen ohne Netz nicht abrufbar.':'Messstationen gerade nicht abrufbar – die Prognose gilt trotzdem. Neuer Versuch frühestens in 10 Minuten oder mit «Stationen laden».')+'</div>':'<div class="note">'+(ST.stnBusy?'Lade Messstationen …':'Noch nicht geladen.')+'</div>';el.innerHTML=h+'<div class="row" style="margin-top:6px"><button id="stnload">Stationen laden</button></div></div>';return}
  const th=SET.th,now=Date.now()/1000,near=S?ST.stn.map(s=>({s,d:B.dist(S.lat,S.lon,s.lat,s.lon)})).filter(x=>x.d<=45&&x.s.wind_mean!=null).sort((a,b)=>a.d-b.d).slice(0,10):[];
  const f=(v,n)=>v==null?'–':(+v).toFixed(n||0);
  const mS=S&&S1(S.id);let mod='';
  if(mS){const i=clamp(Math.round((Date.now()-mS.t[0])/3600000),0,mS.t.length-1);mod='Modell für '+esc(S.n.split(' (')[0])+' zur selben Stunde: '+B.rose(mS.h.wind_direction_10m[i])+' '+f(mS.h.wind_speed_10m[i])+' | '+f(mS.h.wind_gusts_10m[i])+' km/h, '+f(mS.h.temperature_2m[i],1)+' °C.'}
  h+=near.length?'<div class="tw"><table><tr><th></th><th>Station</th><th>Distanz</th><th>Höhe</th><th>Wind aus</th><th>Mittel | Böe km/h</th><th>Temp</th><th>Spread</th><th>Feuchte</th><th>QNH</th><th>gemessen</th></tr>'+
    near.map(x=>{const s=x.s,age=Math.round((now-(s.wind_ts||s.ts))/60),g=s.gust,w=s.wind_mean,lv=(g!=null&&g>th.gNo)||w>th.wNo?2:(g!=null&&g>th.gGo)||w>th.wGo?1:0,sp=s.temp!=null&&s.dewpoint!=null?s.temp-s.dewpoint:null;
      return'<tr><td>'+lamp(lv,age>60)+'</td><td><b>'+esc(s.name)+'</b></td><td>'+x.d.toFixed(0)+' km '+B.rose(B.bearing(S.lat,S.lon,s.lat,s.lon))+'</td><td>'+f(s.height)+' m</td><td>'+(w<2||s.wind_dir==null?'still':B.rose(s.wind_dir)+' '+f(s.wind_dir)+'°')+'</td><td>'+f(w)+' | '+f(g)+'</td><td>'+f(s.temp,1)+' °C</td><td'+(sp!=null&&sp<1.5?' style="color:var(--no);font-weight:700"':'')+'>'+f(sp,1)+(sp!=null?B.DC:'')+'</td><td>'+f(s.humidity)+' %</td><td>'+f(s.qnh)+'</td><td>vor '+age+' min</td></tr>'}).join('')+'</table></div>':'<div class="note">Keine Station mit Windmessung im Umkreis von 45 km.</div>';
  h+='<div class="row" style="margin-top:6px"><button id="stnload">Aktualisieren</button><label><input type="checkbox" id="stnshow"'+(SET.showSt!==false?' checked':'')+'> Stationen auf den Karten zeigen</label></div>'+
    '<div class="note">'+mod+' Farbe = deine Grenzwerte, grau = älter als 60 min, Spread < 1,5'+B.DC+' = Nebel. Quelle: <a href="https://ballonfrieden.ch/wetterstationen/" target="_blank" rel="noopener">Ballonteam Frieden</a>, Stand '+fHM(ST.stnAt)+'.</div></div>';
  el.innerHTML=h;
}
/* ---------- Strasi-Modell: Modelle mit den Messungen der letzten 3 Tage korrigieren und gewichten ---------- */
ST.strasi={};
function applyStrasi(){
  if(!ST.surf)return;
  ST.surf=ST.surf.map(strasiOne)}
/* Strasi-Bodenkorrektur eines Startplatzes (Messstationen + Ensemble), nur wenn sie für genau diesen Platz geladen ist */
function strasiOne(s){{const raw=s._raw||s,X=ST.strasi[raw.id];
    if(!X||X.err||!X.fc||SET.useStrasi===false||X.key!==raw.id+raw.lat+raw.lon)return raw;
    const h=Object.assign({},raw.h),ix=new Map(X.fc.t.map((t,i)=>[t,i]));
    for(const k of['wind_speed_10m','wind_gusts_10m','wind_direction_10m','temperature_2m','dew_point_2m'])h[k]=raw.h[k].slice();
    raw.t.forEach((t,i)=>{const j=ix.get(t);if(j==null||X.fc.w[j]==null)return;h.wind_speed_10m[i]=X.fc.w[j];if(X.fc.g[j]!=null)h.wind_gusts_10m[i]=X.fc.g[j];if(X.fc.d[j]!=null)h.wind_direction_10m[i]=X.fc.d[j];if(X.fc.T[j]!=null)h.temperature_2m[i]=X.fc.T[j];if(X.fc.Td[j]!=null)h.dew_point_2m[i]=X.fc.Td[j]});
    if(X.ens)raw.t.forEach((t,i)=>{const e=X.ens.byT.get(t);if(e){if(e.g75!=null&&e.g75>h.wind_gusts_10m[i])h.wind_gusts_10m[i]=e.g75;if(e.w75!=null&&e.w75>h.wind_speed_10m[i])h.wind_speed_10m[i]=e.w75}});
    return Object.assign({},raw,{h,_raw:raw,strasi:true,ens:X.ens})}}
/* Training an den Messstationen um einen Ort (Region und Startorte der Fahrten): liefert Modelle mit Gewicht (share) und Bodenkorrektur (corr) */
async function strasiFit(S0,elev,say){const SM=window.Strasi;say=say||(()=>{});
    if(!ST.stn)await loadStations(true);if(!ST.stn)throw{message:'Messstationen gerade nicht abrufbar'};
    const near=ST.stn.map(s=>({s,d:B.dist(S0.lat,S0.lon,s.lat,s.lon)})).filter(x=>x.d<=45&&x.s.wind_mean!=null&&Math.abs((x.s.height||elev)-elev)<=500).sort((a,b)=>a.d-b.d).slice(0,4);
    if(!near.length)throw{message:'keine passende Messstation im Umkreis von 45 km (Höhe ±500 m)'};
    const now=Date.now(),from=Math.floor(now/1000-3.3*86400);
    say('Lade Messreihen von '+near.length+' Stationen und die Modellwerte der letzten 3 Tage …');
    const pts=near.map(x=>[x.s.lat,x.s.lon]).concat([[S0.lat,S0.lon]]);
    const url='https://api.open-meteo.com/v1/forecast?'+B.qs({latitude:pts.map(p=>(+p[0]).toFixed(4)).join(','),longitude:pts.map(p=>(+p[1]).toFixed(4)).join(','),hourly:SM.VARS.join(','),models:SM.MODS.map(m=>m[0]).join(','),past_days:3,forecast_days:8,wind_speed_unit:'kmh',timezone:'GMT'});
    const [omj,series]=await Promise.all([om(url),Promise.all(near.map(x=>qGen(()=>scrape('https://ballonfrieden.ch/wetterstationen/api.php?a=series&s='+encodeURIComponent(x.s.abbr)+'&from='+from,600000,'Messreihe einer Wetterstation für ein Ballonfahrt-Planungstool lesen')).then(p=>{const j=(function f(v,d){d=d||0;if(d>12||v==null)return null;if(typeof v==='string'){const i=v.indexOf('{'),e=v.lastIndexOf('}');if(i<0||e<i)return null;try{return f(JSON.parse(v.slice(i,e+1)),d+1)}catch(_){return null}}if(Array.isArray(v)){for(const y of v){const r=f(y,d+1);if(r)return r}return null}if(typeof v==='object'){if(Array.isArray(v.rows)&&Array.isArray(v.columns))return v;for(const k of Object.keys(v)){const r=f(v[k],d+1);if(r)return r}}return null})(p);return j})))]);
    const locs=Array.isArray(omj)?omj:[omj];if(locs.length!==pts.length)throw{message:'Modellantwort unvollständig'};
    const stations=[];near.forEach((x,i)=>{if(series[i]&&series[i].rows.length>60)stations.push({st:x.s,obs:SM.hourlyObs(series[i]),ms:SM.modelSeries(locs[i])})});
    if(!stations.length)throw{message:'keine Messreihen erhalten'};
    const out=SM.build(stations,{lat:S0.lat,lon:S0.lon,elev},SM.modelSeries(locs[locs.length-1]),now,B.dist);
    if(!out.mods.length)throw{message:'zu wenige gemeinsame Daten von Messung und Modell'};
    out.at=now;out.nSt=stations.length;out.stn=stations.map(x=>x.st.name||x.st.abbr);return out}
/* Strasi für einen beliebigen Startort (Alpen, Weitfahrt, Eco Flight, Gasballon). Ohne Messstation in der Nähe: Modelle gleich gewichtet, ohne Bodenkorrektur. */
ST.strasiR={};
function strasiSite(P){const key=(+P.lat).toFixed(2)+','+(+P.lon).toFixed(2),c=ST.strasiR[key],now=Date.now();if(c&&now-c.at<3*3600000)return c.p;
  const p=(async()=>{const SM=window.Strasi;
    try{for(const id of Object.keys(ST.strasi)){const X=ST.strasi[id],s=siteOf(id);if(X&&X.mods&&X.mods.length&&s&&now-(X.at||0)<6*3600000&&B.dist(P.lat,P.lon,s.lat,s.lon)<3)return{mods:X.mods,nSt:X.nSt||0,at:X.at,from:s.n}}}catch(e){}
    try{const o=await strasiFit({lat:+P.lat,lon:+P.lon},P.elev!=null?P.elev:500);if(!o.mods.length)throw{message:'zu wenige gemeinsame Daten von Messung und Modell'};return{mods:o.mods,nSt:o.nSt,at:o.at,stn:o.stn}}
    catch(e){return{mods:SM.MODS.map(m=>({id:m[0],name:m[1],share:1/SM.MODS.length,corr:null})),nSt:0,at:now,why:String((e&&e.message)||e).replace('Fehler beim Laden: ','')}}})();
  ST.strasiR[key]={at:now,p};return p}
async function runStrasi(){
  const S0=siteOf(Q.site);if(!S0||ST.strasiBusy)return;const SM=window.Strasi;
  /* Strasi gibt es vorerst nur in Europa (David 25.12.2026) */
  if(window.BWSWX&&!window.BWSWX.inEU(S0.lat,S0.lon))return;
  ST.strasiBusy=true;ST.strasi[S0.id]={msg:'Lade Messstationen …'};renderStrasi();
  try{
    const Sr=(S1(S0.id)||{})._raw||S1(S0.id),elev=Sr?Sr.elev:(S0.elev0||500);
    const out=await strasiFit(S0,elev,m=>{ST.strasi[S0.id].msg=m;renderStrasi()});
    if(!out.mods.length)throw{message:'zu wenige gemeinsame Daten von Messung und Modell'};
    out.key=S0.id+S0.lat+S0.lon;
    /* Ensemble (ICON, 40 Läufe): Streuung und Risiko; mit der ICON-EU-Korrektur der Stationen korrigiert */
    try{ST.strasi[S0.id]={msg:'Lade Ensemble (40 Läufe) …'};renderStrasi();
      const ej=await om('https://ensemble-api.open-meteo.com/v1/ensemble?'+B.qs({latitude:S0.lat,longitude:S0.lon,hourly:'wind_speed_10m,wind_gusts_10m,wind_direction_10m,temperature_2m,dew_point_2m',models:'icon_seamless',forecast_days:8,wind_speed_unit:'kmh',timezone:'GMT'}));
      const cm=out.mods.find(m=>m.id==='icon_eu')||out.mods.find(m=>m.id==='icon_d2')||out.mods[0];out.ens=SM.ensemble(Array.isArray(ej)?ej[0]:ej,cm&&cm.corr,SET.th)}catch(e){out.ensErr=errText(e).replace('Fehler beim Laden: ','')}
    ST.strasi[S0.id]=out;
  }catch(e){ST.strasi[S0.id]={err:errText(e).replace('Fehler beim Laden: ','')}}
  ST.strasiBusy=false;applyStrasi();renderRegion();
}
function renderStrasi(){
  const el=$('#r-strasi');if(!el)return;const S0=siteOf(Q.site),X=S0&&ST.strasi[S0.id],f=(v,n)=>v==null||v!==v?'–':(+v).toFixed(n||0);
  let h='<details class="card" data-open="strasi"'+(ST.open.strasi?' open':'')+'><summary>Strasi-Modell · '+(S0?esc(S0.n.split(' (')[0]):'')+'</summary>';
  if(S0&&window.BWSWX&&!window.BWSWX.inEU(S0.lat,S0.lon)){el.innerHTML=h+'<div class="note">Das Strasi-Modell gibt es vorerst nur in Europa. Für diesen Startplatz gelten die Modelle ohne Strasi.</div></details>';return}
  if(!X||X.err||X.msg){h+=(X&&X.err?'<div class="box l1">'+(/Messstation/.test(X.err)?'Strasi neutral (keine Korrektur): ':'Nicht berechnet: ')+esc(X.err)+'</div>':'')+(X&&X.msg?(window.BWNET&&window.BWNET.flight?window.BWNET.flight(X.msg,'std'):''):'<div class="note">Bodenprognose aus 4 Modellen, korrigiert an den Stationen der letzten 3 Tage.</div><div class="row" style="margin-top:6px"><button id="strasirun">Jetzt rechnen</button></div>');el.innerHTML=h+'</details>';return}
  const on=SET.useStrasi!==false,Sc=S1(S0.id),Sr=Sc&&(Sc._raw||Sc),th=SET.th;
  h+='<div class="row" style="margin-bottom:6px"><label><input type="checkbox" id="strasiuse"'+(on?' checked':'')+'> In Ampel, Fenstern und Tabellen für diesen Startplatz verwenden</label><button id="strasirun">Neu rechnen</button><span class="note">gerechnet '+fHM(X.at)+' · '+X.nSt+' Stationen</span></div>';
  if(Sr&&Sr.daily){const rows=[];for(let d=0;d<Sr.daily.time.length;d++)for(const w of['am','pm']){const a=B.evalWin(Sr,d,w,th),X2=Object.assign({},Sr,{h:(function(){const c=applyOne(Sr,X);return c})()}),b=B.evalWin(X2,d,w,th);if(!a||!b||a.past)continue;
      const nm=X.fc.nm[X.fc.t.indexOf(a.start)]||0;
      rows.push('<tr><td>'+fDay(a.start)+' '+(w==='am'?'Morgen':'Abend')+'</td><td>'+lamp(a.lv)+'</td><td>'+B.rose(a.dir)+' '+f(a.wind)+' | '+f(a.gust)+'</td><td>'+f(a.spread,1)+(a.spread!=null?B.DC:'')+'</td><td>'+lamp(b.lv)+'</td><td><b>'+B.rose(b.dir)+' '+f(b.wind)+' | '+f(b.gust)+'</b></td><td><b>'+f(b.spread,1)+(b.spread!=null?B.DC:'')+'</b></td><td>'+nm+'</td><td>'+(X.ens?(function(){const r=window.Strasi.ensWin(X.ens,a.idx.map(i=>Sr.t[i]),th);return r?lamp(r.lv)+' '+r.txt:'–'})():'–')+'</td></tr>')}
    h+='<div class="tw"><table><tr><th>Fenster</th><th colspan="3">Modell roh (Wind aus, Mittel | Böe km/h, Spread)</th><th colspan="3">Strasi-Modell</th><th>Modelle</th><th>Ensemble-Sicherheit</th></tr>'+rows.join('')+'</table></div>'}
  if(X.ensErr)h+='<div class="note">Ensemble nicht geladen: '+esc(X.ensErr)+'</div>';
  h+='<details data-open="strasiv"'+(ST.open.strasiv?' open':'')+' style="margin-top:8px"><summary>Wie gut waren die Modelle? (Prüfung an den letzten 24 h)</summary><div class="tw"><table><tr><th>Modell</th><th>Gewicht</th><th>Windfehler roh</th><th>Windfehler korrigiert</th></tr>'+
    X.mods.map(m=>'<tr><td><b>'+m.name+'</b></td><td>'+Math.round(m.share*100)+' %</td><td>'+f(m.maeR,1)+' km/h</td><td>'+f(m.maeC,1)+' km/h</td></tr>').join('')+'</table></div>'+
    '<div class="tw"><table><tr><th>Station</th><th>Distanz</th><th>Höhe</th><th>Modell</th><th>Windfaktor</th><th>Richtung</th><th>Temp</th><th>Windfehler roh → korr.</th><th>Richtungsfehler roh → korr.</th><th>Stunden</th></tr>'+
    X.ver.map(v=>{const c=v.tr.corr.all;return'<tr><td>'+esc(v.st)+'</td><td>'+v.d.toFixed(0)+' km</td><td>'+f(v.h)+' m</td><td>'+v.name+'</td><td>× '+c.k.toFixed(2)+'</td><td>'+(c.dd>=0?'+':'')+f(c.dd)+'°</td><td>'+(c.dT>=0?'+':'')+f(c.dT,1)+B.DC+'</td><td>'+f(v.tr.raw.w,1)+' → '+(v.tr.cor?f(v.tr.cor.w,1):'–')+' km/h</td><td>'+f(v.tr.raw.d)+'° → '+(v.tr.cor?f(v.tr.cor.d):'–')+'°</td><td>'+v.tr.n+'</td></tr>'}).join('')+'</table></div></details>';
  h+='<div class="note">Korrektur an Stationen der letzten 3 Tage, nur Bodenwerte. „Sicherheit“ = Anteil der 40 ICON-Läufe über deinen Rot-Grenzen. Nach Wetterwechsel unzuverlässig.</div></details>';
  el.innerHTML=h;
}
function applyOne(raw,X){const h=Object.assign({},raw.h),ix=new Map(X.fc.t.map((t,i)=>[t,i]));
  for(const k of['wind_speed_10m','wind_gusts_10m','wind_direction_10m','temperature_2m','dew_point_2m'])h[k]=raw.h[k].slice();
  raw.t.forEach((t,i)=>{const j=ix.get(t);if(j==null||X.fc.w[j]==null)return;h.wind_speed_10m[i]=X.fc.w[j];if(X.fc.g[j]!=null)h.wind_gusts_10m[i]=X.fc.g[j];if(X.fc.d[j]!=null)h.wind_direction_10m[i]=X.fc.d[j];if(X.fc.T[j]!=null)h.temperature_2m[i]=X.fc.T[j];if(X.fc.Td[j]!=null)h.dew_point_2m[i]=X.fc.Td[j]});return h}
function ensureSite(){
  loadStations();
  const s=siteOf(Q.site);if(!s||!ST.surf)return;
  if(!ST.prof[s.id]||ST.prof[s.id].k!==s.id+s.lat+s.lon)loadProfile(s).then(()=>{renderAir();renderTraj()});
  loadFields(groupOf(s));
  if(!ST.strasi[s.id]&&!ST.strasiBusy)runStrasi();
}

/* ---------- Region: Darstellung ---------- */
const S1=id=>ST.surf&&ST.surf.find(s=>s.id===id);
function pickWindow(){
  const S=S1(Q.site);if(!S)return;if(Q.day!=null){const e=B.evalWin(S,Q.day,Q.win||'am',SET.th);if(e&&!e.past&&inReg(Q.day))return;Q.hour=null}
  for(let d=0;d<S.daily.time.length;d++)for(const w of['am','pm']){if(!inReg(d))continue;const e=B.evalWin(S,d,w,SET.th);if(e&&!e.past){Q.day=d;Q.win=w;return}}
  Q.day=0;
}
/* API-Schlüssel (Reiter Einstellungen): Klicks seitenweit abfangen */
function renderKeys(){const o=$('#s-keys');if(o)o.innerHTML=outsideBox();renderRegion()}
document.addEventListener('click',e=>{if(!e.target||!e.target.closest)return;
    if(e.target.closest('#fcsave')){const k=($('#fckey').value||'').trim();if(k){SET.fcKey=k;delete ST.fcOff;ST.noDirect={};saveSet();mem.clear();loadRegion();loadStations(true);renderKeys()}return}
    if(e.target.closest('#fcdel')){delete SET.fcKey;delete ST.fcOff;saveSet();renderKeys();return}
    if(e.target.closest('#omsave')){const k=($('#omkey').value||'').trim();if(k){SET.omKey=k;saveSet();mem.clear();ST.open.keys=true;loadRegion();renderKeys()}return}
    if(e.target.closest('#omdel')){delete SET.omKey;saveSet();ST.open.keys=true;renderKeys();return}
    if(e.target.closest('#mbsave2')||e.target.closest('#mbdel2')){
      const del=!!e.target.closest('#mbdel2'),k=($('#mbkey2').value||'').trim();
      if(del)delete SET.mbKey;else if(k)SET.mbKey=k;else return;
      saveSet();ST.open.mb=true;for(const id in ST.fields){if(ST.fields[id])delete ST.fields[id].m.mb}
      const s=siteOf(Q.site);if(s&&!del){const g=groupOf(s);if(ST.fields[g.id])loadMB(g,true)}renderKeys();return}
});
function renderRegion(){if(ST.surf&&ST.surf.length&&!ST.surf.some(x=>x.id===Q.site))Q.site=ST.surf.some(x=>x.id==='hasle')?'hasle':ST.surf[0].id;
  const lz=ST.ltz;ST.ltz=B.zoneAt(S1(Q.site))||null;
  for(const f of[renderHead,renderTraj,renderFog,function renderMeteo(){if(window.BWM)window.BWM.region()},renderAtm,renderAir,renderRest,renderStations,renderStrasi])try{f()}catch(e){console.error(e);stat('Anzeigefehler ('+f.name+'): '+(e.message||e))}
  flSync();ST.ltz=lz;const o=$('#s-keys');if(o)o.innerHTML=outsideBox()}
/* Geführter Ablauf (flow.js): Region meldet das gewählte Fenster; als «gewählte Fahrt» für den Reiter Wetter erst, wenn selbst gewählt (ST.winPick) */
function flSync(){const F=window.BWFL;if(!F)return;try{const S=ST.surf&&S1(Q.site),e=S&&B.evalWin(S,Q.day||0,Q.win,SET.th);
  F.sync('region',{res:ST.surf||null,hold:true,auto:!!ST.winPick,sel:e&&!e.past?{lv:e.lv,label:S.n.split(' (')[0]+', '+fDay(e.start)+' '+(Q.win==='am'?'Morgen':'Abend'),key:'r'+S.id+'|'+Q.day+'|'+Q.win,tz:B.zoneAt(S)||null,why:e.why.length?whyW(e.why):(e.lv?'Vorbehalt':'keine Beanstandung')}:null})}catch(x){}}
function outsideBox(){return''}
function renderFog(){const el=$('#r-fog');if(!el)return;if(!ST.surf||!window.BWFOG){el.innerHTML='';return}const S=S1(Q.site);
  /* Thermikzeit des gewählten Tages (Schätzung aus Erwärmung, Bewölkung und CAPE; core thermik) – steht im Wetter, nicht in der Fensterliste (Regel 15.12.2026) */
  const thk=()=>{try{const tk=B.thermik(S,Q.day||0);return!tk?'':'<p class="note" id="r-thermik">'+(tk.none?'keine Thermik erwartet':'Thermik '+fHM(tk.from)+'–'+fHM(tk.to)+' (Schätzung)')+'</p>'}catch(e){return''}};
  try{el.innerHTML=S?window.BWFOG.html(S,B.evalWin(S,Q.day||0,Q.win,SET.th))+thk():''}catch(e){el.innerHTML='<div class="card"><h2>Nebel</h2><div class="box l1">Nebelauswertung fehlgeschlagen: '+esc(e.message||String(e))+'</div></div>'}}
/* Gründe der Fenster in der Trajektorie: nur Worte, keine Wetterzahlen (Regel David 15.12.2026 – Zahlen im Reiter Wetter und im Tooltip).
   Eigene Kürzung NUR für Fenster-Gründe (e.why); Tragkraft- und andere Sicherheitszeilen laufen nie hier durch. */
const WHYW=[[/Nebel auf Webcams sichtbar/,'Nebel auf Webcams sichtbar'],[/Startplatz im Nebel/,'Startplatz im Nebel'],[/Nebel|Hochnebel|Taupunkt/,'Nebelgefahr'],[/Gewitter|CAPE/,'Gewitter'],[/Böen/,'Böen'],[/Bodenwind/,'Bodenwind'],[/Niederschlag|Regen|Schnee/,'Niederschlag'],[/Sicht/,'Sicht'],[/tiefe Wolken|Wolken/,'tiefe Wolken'],
  [/Steigen/,'Steigen am Berg'],[/Höhenwind/,'Höhenwind am Berg'],[/Sektor|Richtung/,'Fahrtrichtung'],[/Überhöhung/,'Überhöhung'],[/Daten/,'Daten fehlen']];
function whyW(a){const o=[];for(const x of a||[]){const t=String(x);const m=WHYW.find(w=>w[0].test(t));const w=m?m[1]:t.replace(/\s*\(?[-+]?\d+(?:[.,']\d+)*\s*(?:km\/h|mm|km|°C|°|%|m\/s|J\/kg|hPa|m)?\)?/g,'').replace(/\s{2,}/g,' ').trim();if(w&&!o.includes(w))o.push(w)}return o.join(', ')}
const whyT=a=>esc((a||[]).join(', '));
/* Fensterzeit «07–10» in der Anzeigezone (Ortszeit des Startorts bzw. UTC) */
const wHr=e=>p2(B.zparts(e.start).h)+'–'+p2(B.zparts(e.end).h);
function renderHead(){
  const el=$('#r-head');
  if(ST.surfErr){el.innerHTML='<div class="box l2">'+esc(errText(ST.surfErr))+'</div>';return}
  if(!ST.surf){el.innerHTML='<div class="card">'+(MCP?'Lade Wetterdaten (Open-Meteo über deinen Firecrawl-Connector) …':'Lade Wetterdaten (Open-Meteo) …')+'</div>';return}
  /* gewählter Startplatz nicht (mehr) in den Wetterdaten, z. B. nach Import/Wechsel der Startplätze: ersten vorhandenen nehmen statt Skriptfehler */
  if(!S1(Q.site)&&ST.surf.length){Q.site=ST.surf[0].id;Q.day=null;Q.hour=null}
  /* Strasi-Ampel: Stationen im Umkreis der Startplätze holen (nur Europa); sind sie da, wird einmal neu gezeichnet */
  try{if(window.BWSW)window.BWSW.need(ST.surf,()=>{try{renderRegion()}catch(e){}})}catch(e){}
  pickWindow();const S=S1(Q.site);if(!S||!S.daily||!S.daily.time){el.innerHTML='<div class="box l1">Für diesen Startplatz liegen noch keine Tagesdaten vor.</div>';return}const th=SET.th,nd=S.daily.time.length;
  /* wichtigste Aussage: bestes Fenster */
  const all=[];for(const s of ST.surf)for(let d=0;d<nd;d++)for(const w of['am','pm']){if(!inReg(d))continue;const e=B.evalWin(s,d,w,th);if(e&&!e.past)all.push({s,d,w,e})}
  const own=S.g==='Eig'||S.g==='Fav',rank=(a,b)=>a.e.lv-b.e.lv||a.e.start-b.e.start||a.e.wind-b.e.wind,tal=all.filter(x=>own?x.s.id===S.id:x.s.g==='Tal').sort(rank)[0],berg=own?null:all.filter(x=>x.s.g==='Berg').sort(rank)[0];
  const line=x=>fDay(x.e.start)+' '+(x.w==='am'?'Morgen':'Abend')+' '+wHr(x.e)+(B.Z.utc?' UTC':' Uhr')+' · '+esc(x.s.n);
  navH();
  let h='';
  /* Zeitleiste (David 30.12.2026, aus seiner zweiten App): alle Fenster nebeneinander, je Startplatz ein Farbbalken – ein Tipp wählt das Fenster */
  /* je Tag ein Feld mit zwei Balken – Morgen und Abend – für den gewählten Startplatz (David 31.12.2026) */
  {const ch=[];let nb=0;for(let d=0;d<nd;d++){if(!inReg(d))continue;const E=['am','pm'].map(w=>[w,B.evalWin(S,d,w,th)]).filter(x=>x[1]);if(!E.length||E.every(x=>x[1].past))continue;
      ch.push('<span class="tday'+(d===Q.day?' sel':'')+'"><small>'+fDay(E[0][1].start)+'</small><span class="tpair">'+E.map(x=>{const w=x[0],e=x[1],on=d===Q.day&&w===Q.win,ag=agrOf(e);if(!e.past)nb++;
        return'<button type="button" class="tslot '+(e.past?'lx':'l'+e.lv)+(on?' sel':'')+'" data-slot="'+d+'|'+w+'"'+(e.past?' disabled':'')+(on?' aria-pressed="true"':'')+' title="'+esc((w==='am'?'Morgen':'Abend')+' '+wHr(e)+(e.past?'':' · '+['Go','Vorbehalt','No-Go'][e.lv])+(ag&&ag.lv?' · '+agrTxt(e):''))+'"><i class="'+(e.past?'lx':'l'+e.lv)+'"></i><b>'+(w==='am'?'Morgen':'Abend')+'</b></button>'}).join('')+'</span></span>')}
    if(nb>1)h+='<div class="fl-res fl-slots" id="r-slots" role="group" aria-label="Fenster"><div class="tslots">'+ch.join('')+'</div></div>'}
  /* hat man unten ein anderes Fenster gewählt, zeigt die Kopfkarte dieses – das beste bleibt als Hinweis mit Knopf darunter */
  const sel=ST.winPick?all.find(x=>x.s.id===Q.site&&x.d===Q.day&&x.w===Q.win):null;
  if(sel&&tal&&!(sel.s.id===tal.s.id&&sel.d===tal.d&&sel.w===tal.w)){h+='<div class="hero l'+sel.e.lv+' fl-res fl-hero"><div class="big">Gewähltes Fenster: '+line(sel)+' '+lamp(sel.e.lv,0,sel.e.nd)+sBadge(sel.e)+'</div><div class="note">'+(sel.e.why.length?esc(whyW(sel.e.why)):'keine Beanstandung im Modell')+(agrOf(sel.e)?' · '+esc(agrTxt(sel.e)):'')+sNote(sel.e)+
      '<br>'+(tal.e.lv<2?'Bestes Fenster: ':'Am wenigsten schlecht: ')+line(tal)+' '+lamp(tal.e.lv)+'</div><div class="row" style="margin-top:6px"><button data-go="'+tal.s.id+'|'+tal.d+'|'+tal.w+'">Bestes Fenster anzeigen</button></div></div>'}
  else if(tal){h+='<div class="hero l'+tal.e.lv+' fl-res fl-hero"><div class="big">'+(tal.e.lv===0?'Bestes Fenster':tal.e.lv===1?'Bestes Fenster (mit Vorbehalt)':own?'Kein fahrbares Fenster':'Kein fahrbares Fenster im Tal')+': '+line(tal)+' '+lamp(tal.e.lv,0,tal.e.nd)+sBadge(tal.e)+'</div><div class="note">'+(tal.e.why.length?esc(whyW(tal.e.why)):'keine Beanstandung im Modell')+(agrOf(tal.e)?' · '+esc(agrTxt(tal.e)):'')+sNote(tal.e)+
      (berg&&berg.e.lv<tal.e.lv?'<br>Besser in den Bergen: '+line(berg)+' '+lamp(berg.e.lv):'')+'</div><div class="row" style="margin-top:6px"><button data-go="'+tal.s.id+'|'+tal.d+'|'+tal.w+'">Dieses Fenster anzeigen</button></div></div>'}
  /* Startplätze im Vergleich (Wunsch David 15.12.2026, aus dem Reiter Wetter hierher): alle Startplätze für das gewählte Fenster mit Ampel und kurzem Grund,
     der beste markiert; Antippen wählt den Startplatz. Nur die geladenen Bodendaten (ST.surf) – kein Abruf, keine Wetterwerte (die stehen im Reiter Wetter). */
  {const L=ST.surf.map(s=>({s,e:B.evalWin(s,Q.day||0,Q.win,th)})).filter(x=>x.e&&!x.e.past).sort((a,b)=>(a.s.g==='Tal'?0:1)-(b.s.g==='Tal'?0:1)||a.e.lv-b.e.lv||a.e.wind-b.e.wind);
    if(L.length>1){const lo=Math.min.apply(null,L.map(x=>x.e.lv)),best=L.find(x=>x.e.lv===lo),why=e=>{const w=e.why.length?whyW(e.why):(e.lv?'Vorbehalt':'keine Beanstandung');return w.length>48?w.slice(0,46)+'…':w};
      h+='<div class="card fl-res fl-sites" id="r-sites"><h2>'+esc('Startplätze')+' <span class="note">· '+fDay(L[0].e.start)+' '+(Q.win==='am'?'Morgen':'Abend')+'</span></h2><div class="sitesg">'+
        L.map(x=>siteCard(x,th,best)).join('')+'</div><div class="note scleg">'+SCARD.map(h=>'<i style="background:'+h[1]+'"></i>'+h[0]+' ft').join(' ')+' '+esc('über Meer')+' · '+esc('Marken alle 15 min')+'</div></div>'}}
  {const Z=window.BWSTEP,s2='<div class="row" style="margin-bottom:8px"><label>Startplatz <select data-q="site">'+[...new Set(ST.surf.map(s=>s.grp||'Meine Startplätze'))].map(g=>'<optgroup label="'+esc(g)+'">'+ST.surf.filter(s=>(s.grp||'Meine Startplätze')===g).map(s=>'<option value="'+s.id+'"'+(s.id===Q.site?' selected':'')+'>'+esc(s.n)+'</option>').join('')+'</optgroup>').join('')+'</select></label>'+favStar(Q.site)+' <a href="profil.html#startplaetze" class="note">im Profil bearbeiten</a><span class="note">'+Math.round(S.elev)+' m · '+S.lat.toFixed(4)+'°N '+S.lon.toFixed(4)+'°E</span></div>'+pickBox('reg')+'',s3='<div class="grid2 stepgrid"><label>Fahrtdauer der Trajektorien <select data-q="dur" data-num="1">'+[45,60,90,120,150,180].map(x=>'<option value="'+x+'"'+(x===Q.dur?' selected':'')+'>'+x+' min</option>').join('')+'</select></label><label>Ansicht <select data-q="view"><option value="fan"'+(Q.view==='fan'?' selected':'')+'>Höhenfächer (ein Modell)</option><option value="cmp"'+(Q.view==='cmp'?' selected':'')+'>Modellvergleich (eine Höhe)</option><option value="std"'+(Q.view==='std'?' selected':'')+'>Meine Standardfahrt (alle Modelle)</option></select></label></div><div class="note">Grenzwerte für Wind, Böen und Sicht unter Einstellungen.</div>';
    const wz=Z?Z.wizard('region',[['Ballon',Z.load('reg')],['Startplatz',s2],['Eckdaten',s3],['Zeitraum',Z.when('reg')]],'<button type="button" class="pri" data-flgo="res">Fenster ansehen →</button>'):s2;
    h='<div class="card fl-in">'+wz+'</div>'+h}
  h+='<div class="card fl-res fl-list" id="r-wins"><h2>Fenster – Go/No-Go</h2><div class="days">';
  for(let d=0;d<nd;d++){if(!inReg(d)||['am','pm'].every(w=>{const e=B.evalWin(S,d,w,th);return!e||e.past}))continue;
    h+='<div class="day"><b>'+fDay(Date.parse(S.daily.time[d]+'T12:00:00Z'))+'</b> <span class="note">Sonne '+fHM(B.zwall(S.daily.sunrise[d],S.tz))+'–'+fHM(B.zwall(S.daily.sunset[d],S.tz))+(d>=4?' · Trend, nur grobe Modelle':'')+'</span>';
    for(const w of['am','pm']){const e=B.evalWin(S,d,w,th);
      /* gewähltes Fenster: sagt das Nebelmodell «Startplatz im Nebel», ist das Fenster nie grün (Ampel und Nebelkarte widersprachen sich sonst) */
      if(e&&!e.past&&d===Q.day&&w===Q.win&&window.BWFOG&&window.BWFOG.siteNow){const fs=window.BWFOG.siteNow(S,e);if(fs&&fs.lv===2&&!fs.above&&!e.noFog){if(e.lv<1)e.lv=1;if(!e.why.some(x=>/im Nebel/.test(x)))e.why=e.why.concat(['Startplatz im Nebel laut Nebelmodell – siehe Nebel unten'])}}
      if(!e){h+='<div class="note" style="margin-top:6px">'+(w==='am'?'Morgen':'Abend')+': keine Daten</div>';continue}
      h+='<button class="win'+(d===Q.day&&w===Q.win?' sel':'')+'" data-d="'+d+'" data-w="'+w+'"'+(e.why.length?' title="'+whyT(e.why)+'"':'')+'><span><b>'+(w==='am'?'Morgen':'Abend')+' '+wHr(e)+'</b><small>'+(e.why.length?esc(whyW(e.why)):(e.lv?'Vorbehalt':'keine Beanstandung'))+(e.drift?' · Fahrt nach '+B.rose(e.drift.hd):'')+(agrOf(e)&&agrOf(e).lv?' · '+esc(agrTxt(e)):'')+'</small></span>'+lamp(e.lv,e.past,e.nd)+sBadge(e)+'</button>'}
    h+='</div>';
  }
  h+='</div>'+(S.mtn?'<div class="note" style="margin-top:6px">Bergstart: sicherer Sektor '+esc(S.mtn.ok||'')+(S.hzErr?' (Geländedaten fehlen)':'')+'</div>':'')+(S.mtn&&S.mtn.risk?'<div class="note"><b>Gefahrenrichtungen '+esc(S.n)+':</b> '+esc(S.mtn.risk)+(S.mtn.chk&&!(SET.mtn&&SET.mtn[S.id])?' · Sektor ist ein Vorschlag – bitte unter „Grenzwerte & Einstellungen“ prüfen.':'')+'</div>':'')+'</div>';
  try{const X=liftFor('region',1),R=X.R;if(X.WX){const c=R.surplus>=50&&R.mtowOk?0:R.surplus>=0&&R.mtowOk?1:2;
    h+='<div class="box l'+c+' liftline fl-res fl-safe"><b>Tragkraft</b> ('+esc(ballLbl(R.b))+', '+(1+R.pax.length)+' Pers., Wetter '+esc(X.WX.wx.n)+' '+fDH(X.WX.wx.t)+'): '+(R.surplus>=0?'Überschuss <b>'+Math.round(R.surplus)+' kg</b>':'es fehlen <b>'+Math.round(-R.surplus)+' kg</b>')+' auf '+X.o.hmax+' m · max. Fahrthöhe '+(R.hMaxOk==null?'–':R.hMaxOk+' m')+' · Startgewicht '+Math.round(R.total)+' / '+R.b.mtow+' kg · <a href="#lift">Tragkraft</a></div>'}}catch(e){}
  el.innerHTML=h;
}
/* Trajektorien + Modellvergleich */
function trajCtx(){
  const S=S1(Q.site);if(!S)return null;const ev=B.evalWin(S,Q.day||0,Q.win,SET.th);if(!ev)return null;
  const hours=[];for(let x=4;x<=21;x++)if(S.hIdx[ev.date+'T'+p2(x)+':00']!=null)hours.push(x);
  if(Q.hour==null||!hours.includes(Q.hour))Q.hour=ev.hrs[0];
  const t0=S.t[S.hIdx[ev.date+'T'+p2(Q.hour)+':00']],fd=ST.fields[groupOf(S).id],t1=t0+Q.dur*60000;
  const avail=fd?modelsAt(groupOf(S)).filter(m=>fd.m[m[0]]&&!fd.m[m[0]].err&&B.fieldCovers(fd.m[m[0]],t0,t1)).map(m=>({id:m[0],n:m[0]==='mb'?'meteoblue (Vergleich)':m[1],c:m[2],F:fd.m[m[0]],ref:m[0]==='mb'})):[];/* meteoblue: nur Vergleich (ref), zählt nicht für Urteil und Ergebnis (Entscheid David 19.12.2026) */
  /* Strasi als eigenes Modell: Modelle nach Trefferquote gemischt, Bodenkorrektur bis 600 m über Grund */
  const X=ST.strasi[S.id];
  if(X&&X.mods&&SET.useStrasi!==false&&X.key===S.id+S.lat+S.lon){const parts=X.mods.map(m=>({m,a:avail.find(a=>a.id===m.id)})).filter(x=>x.a).map(x=>({F:x.a.F,share:x.m.share,corr:x.m.corr}));
    if(parts.length){const F0=parts[0].F;avail.push({id:'strasi',n:'Strasi',c:'#c2185b',F:{blend:parts,elev:S.elev,bucket:window.Strasi.bucket,lats:F0.lats,lons:F0.lons,tv0:Math.min.apply(null,parts.map(p=>p.F.tv0)),tv1:Math.max.apply(null,parts.map(p=>p.F.tv1)),single:false}})}}
  return{S,ev,hours,t0,fd,avail,X:X&&X.mods?X:null};
}
function renderTraj(){const lz=ST.ltz;ST.ltz=B.zoneAt(S1(Q.site))||null;try{return renderTraj0()}finally{ST.ltz=lz}}
function renderTraj0(){
  const el=$('#r-traj'),ft=$('#r-foot');{const l0=$('#r-lay'),c0=$('#r-trajcard');if(l0)l0.hidden=true;if(c0)c0.classList.remove('lyon')}if(!ST.surf){el.innerHTML='';ft.innerHTML='';return}
  const c=trajCtx();if(!c){el.innerHTML='<h2>Trajektorien</h2><div class="note">Für dieses Fenster liegen keine Daten vor.</div>';ft.innerHTML='';return}
  const S=c.S,t0=c.t0,avail=c.avail,offs=[0,250,500,1000,1500,2000,2500,3000],alts=offs.map(o=>S.elev+10+o),cOffs=[0,500,1000,1500,2000,2500,3000];
  const calc=avail.filter(m=>!m.ref),prim=avail.find(m=>m.id===Q.model)||calc[0],P=ST.prof[S.id],hasP=P&&P.t&&t0<=P.t[P.t.length-1];
  const wind=prim?(a,b,z,t)=>B.windF(prim.F,a,b,z,t):hasP?(a,b,z,t)=>B.windS(P,t,z):null;
  const cmp=calc.length>=2?B.compare(avail,S.lat,S.lon,cOffs.map(o=>S.elev+10+o),t0,Q.dur,4):null,av0=avail.filter(m=>m.id!=='strasi'),cmpV=av0.filter(m=>!m.ref).length>=2?(av0.length===avail.length?cmp:B.compare(av0,S.lat,S.lon,cOffs.map(o=>S.elev+10+o),t0,Q.dur,4)):null;
  let h='<h2>Trajektorien ab '+esc(S.n)+' · '+fDay(t0)+' '+fHM(t0)+'</h2>',sbox='';
  if(wind){try{const fl=3048,up=S.elev+914>fl-150/* Bergstart: FL100 liegt zu tief */,sr=B.steerRange(z=>wind(S.lat,S.lon,z,t0),S.elev,up?undefined:fl);if(sr)h+=steerHtml(sr,up?'':'FL100')}catch(e){}}
  /* Standardfahrt: bestehende Konten (Einrichtung schon erledigt) sehen einmal ein dezentes Angebot – keine Sperre */
  if(!SET.stdMode&&SET.setup&&(SET.setup.done||SET.setup.skipped)&&(!SET.stdOffer||ST.stdOfferNow)){if(!SET.stdOffer){SET.stdOffer=Date.now();ST.stdOfferNow=true;saveSet()}
    h+='<div class="note stdoffer" id="r-stdoffer">'+esc('Neu: Deine Standardfahrt einrichten – selbst eintragen oder aus deinen nachgerechneten Fahrten lernen.')+' <a href="profil.html#stdfahrt">'+esc('Einrichten')+'</a> · <button type="button" class="lnk" data-stdoffx="1">'+esc('Nein danke')+'</button></div>'}
  /* Urteil zuerst */
  /* Urteil des Modellvergleichs steht im Knopf neben der Auswahl (Go / mit Einschränkungen) – kein eigener Hinweiskasten */
  if(cmpV){}
  else if(c.fd&&c.fd.busy)h+='<div class="box">Lade Windfelder …</div>';
  else if(calc.length===1)h+='<div class="box l1">Für diesen Zeitpunkt liefert nur '+calc[0].n+' Höhenwinde – kein Modellvergleich möglich.</div>';
  else h+='<div class="box l1">Kein räumliches Windfeld für diesen Zeitpunkt (ICON-D2 reicht 48 h, ICON-EU ca. 5 Tage, ECMWF und GFS 7 Tage)'+(wind?' – Trajektorie nur mit dem Punktwind am Startplatz gerechnet.':'.')+(c.fd?' '+esc(Object.values(c.fd.m).filter(x=>x&&x.err).map(x=>x.err)[0]||''):'')+'</div>';
  h+='<div class="row" style="margin-bottom:8px"><label>Startzeit <select data-q="hour" data-num="1">'+c.hours.map(x=>'<option value="'+x+'"'+(x===Q.hour?' selected':'')+'>'+(B.Z.utc?fHM(S.t[S.hIdx[c.ev.date+'T'+p2(x)+':00']]):p2(x)+':00')+'</option>').join('')+'</select></label>'+
    '<label>Dauer <select data-q="dur" data-num="1">'+[45,60,90,120,150,180].map(x=>'<option value="'+x+'"'+(x===Q.dur?' selected':'')+'>'+x+' min</option>').join('')+'</select></label>'+
    '<label>Ansicht <select data-q="view"><option value="fan"'+(Q.view==='fan'?' selected':'')+'>Höhenfächer (ein Modell)</option><option value="cmp"'+(Q.view==='cmp'?' selected':'')+'>Modellvergleich (eine Höhe)</option><option value="std"'+(Q.view==='std'?' selected':'')+'>Meine Standardfahrt (alle Modelle)</option></select></label>'+
    (Q.view==='std'?'':Q.view==='fan'?'<label>Modell <select data-q="model"><option value="auto">automatisch'+(prim?' ('+prim.n+')':'')+'</option>'+avail.map(m=>'<option value="'+m.id+'"'+(m.id===Q.model?' selected':'')+'>'+m.n+'</option>').join('')+'</select></label>':
     '<label>Höhe <select data-q="cmpOff" data-num="1">'+cOffs.map(o=>'<option value="'+o+'"'+(o===Q.cmpOff?' selected':'')+'>+'+o+' m ü. Grund ('+Math.round(S.elev+10+o)+' m MSL)</option>').join('')+'</select></label>')+
    chip(c.ev.lv,c.ev.past,c.ev.nd)+'</div>';
  if(c.X&&c.S.strasi){const i=clamp(Math.round((c.t0-c.S.t[0])/3600000),0,c.S.t.length-1),hh=c.S.h,rw=c.S._raw.h,sp=hh.temperature_2m[i]-hh.dew_point_2m[i];
    sbox='<div class="box l0" style="margin-bottom:8px;border-left-color:#c2185b"><b>Strasi-Prognose '+fDay(c.t0)+' '+fHM(c.t0)+':</b> Bodenwind aus '+B.rose(hh.wind_direction_10m[i])+' ('+Math.round(hh.wind_direction_10m[i])+'°), <b>'+Math.round(hh.wind_speed_10m[i])+' | '+Math.round(hh.wind_gusts_10m[i])+' km/h</b>, '+hh.temperature_2m[i].toFixed(1)+' °C, Spread '+sp.toFixed(1)+B.DC+' <span class="note">· Modell roh: '+B.rose(rw.wind_direction_10m[i])+' '+Math.round(rw.wind_speed_10m[i])+' | '+Math.round(rw.wind_gusts_10m[i])+' km/h, '+rw.temperature_2m[i].toFixed(1)+' °C</span></div>'}
  /* Standardfahrt: Werte nur im Profil bearbeiten (Wunsch David 15.12.2026) – hier eine Zeile mit Link */
  if(Q.view==='std'){const p=SET.std,n=x=>String(+(+x).toFixed(1));h+='<div class="note stdline" id="r-stdline">'+esc('Standardfahrt')+': '+n(p.lowMin)+' min '+esc('tief')+' ('+n(p.lowAgl)+' m ü. Grund) · '+n(p.top)+' m MSL · '+n(p.holdMin)+' min '+esc('oben')+' · ↑ '+n(p.climb)+' / ↓ '+n(p.sink)+' m/s – <a href="profil.html#stdfahrt">'+esc('ändern')+'</a></div>'}
  /* Schichten-Baustein: eigener Platz im Karten-Raster (Handy: über der Karte, breit: rechts neben der Karte in Kartenhöhe) */
  const LAY=Q.view==='fan'&&wind&&window.BWLAY,ly=$('#r-lay'),cd=$('#r-trajcard');if(ly){ly.hidden=!LAY;if(cd)cd.classList.toggle('lyon',!!LAY);if(LAY&&!ly.querySelector('.lybox'))ly.innerHTML='<div class="lycard"><h3>'+esc('Schieb den Ballon durch die Schichten')+'</h3><div class="lybox"></div></div>'}
  el.innerHTML=h;{const sb=$('#r-sbox');if(sb)sb.innerHTML=sbox;else if(sbox)el.innerHTML+=sbox}
  /* Register «Modelle» (Reiter Wetter): eine Vergleichstabelle wie in den anderen Fahrreitern (modelle.js) – aus den geladenen Feldern, kein Abruf */
  {const mv=$('#r-mvgl');if(mv){let x='';try{const MV=window.BWMV;if(MV&&avail.length){const z=Q.layZ!=null?Q.layZ:S.elev+510,TH=SET.th||{},tm=t0+Q.dur*30000,
      open=(()=>{const w=$('#t-wetter');return!!(w&&!w.hidden&&w.dataset.wxr==='karte')})(),gl=g=>!g?null:g.ms*3.6>(+TH.wNo||15)?2:g.ms*3.6>(+TH.wGo||8)?1:0,RID={icon_d2:'icon_d2',icon_eu:'icon_eu',ecmwf_ifs025:'ecmwf_ifs025',gfs_seamless:'gfs_seamless'};
      const rows=avail.map(m=>{const wf=(a,b,zz,t)=>B.windF(m.F,a,b,zz,t),pth=B.traj(wf,S.lat,S.lon,z,t0,Q.dur),e=pth[pth.length-1],d=B.dist(S.lat,S.lon,e.lat,e.lon),mid=pth[pth.length>>1]||e,
        g=MV.wind(m.F,S.lat,S.lon,S.elev+10,t0),w=MV.wind(m.F,mid.lat,mid.lon,z,tm),cl=MV.cloud(m.F,S.lat,S.lon,S.elev+500,t0);
        return{id:m.id,col:m.c,pts:pth,n:m.id==='strasi'?'Strasi (Bodenwind-Korrektur)':m.n,strasi:m.id==='strasi',sel:m===prim,lv:gl(g),g,w,cl,land:{txt:(d>=1?B.rose(B.bearing(S.lat,S.lon,e.lat,e.lon))+' ':'')+fHM(t0+Q.dur*60000),d},run:RID[m.id]&&(open||RUNS[RUNID[RID[m.id]]]!==undefined)?runTxt(RID[m.id]):null}});
      if(!avail.some(m=>m.id==='strasi')){const hh=c.S.strasi&&c.S.h,i=clamp(Math.round((t0-c.S.t[0])/3600000),0,c.S.t.length-1);
        rows.splice(1,0,hh&&hh.wind_speed_10m?{n:'Strasi (Bodenwind-Korrektur)',strasi:1,g:{ms:hh.wind_speed_10m[i]/3.6,from:hh.wind_direction_10m[i]},lv:gl({ms:hh.wind_speed_10m[i]/3.6}),w:undefined,land:undefined,cl:undefined}:{n:'Strasi (Bodenwind-Korrektur)',strasi:1,err:'Daten fehlen: Strasi für diesen Startplatz nicht gerechnet (unten «Neu rechnen»).'})}
      /* Karte der Modellbahnen (modelle.js), Tabelle darunter eingeklappt */
      const trk=rows.filter(r=>r.pts).map(r=>({id:r.id,n:r.n,col:r.col,strasi:r.strasi,sel:r.sel,pts:r.pts,d:r.land&&r.land.d,land:r.land&&r.land.txt,w:r.w}));
      x='<div class="card mvcard">'+(MV.card?MV.card('region',(window.BWT?BWT('Modelle im Vergleich'):'Modelle im Vergleich')+' · '+S.n.split(' (')[0]+' '+fHM(t0)+', '+Math.round(z)+' m, '+Q.dur+' min',trk,MV.html(rows,{region:true})):'<h3>'+esc('Modelle im Vergleich')+'</h3>'+MV.html(rows,{region:true}))+'</div>';
      MV._reg={start:{lat:S.lat,lon:S.lon,n:S.n.split(' (')[0]},t0,tracks:trk,key:S.id+'|'+t0+'|'+Math.round(z)+'|'+Q.dur}}}catch(e){x=''}if(mv.innerHTML!==x)mv.innerHTML=x;
    try{if(window.BWMV&&BWMV._reg&&BWMV.set)BWMV.set('region',BWMV._reg)}catch(e){}}}
  /* Karte */
  if(window.BWSHR)window.BWSHR.std=null;
  let lines=[],leg='',foot='',out=false;const all=[{lat:S.lat,lon:S.lon}];
  const ticks=p=>p.filter(q=>q.min>0&&q.min%30===0).map(q=>({lat:q.lat,lon:q.lon,label:q.min+'′'}));
  if(Q.view==='cmp'&&cmp){
    const r=cmp.rows[Math.max(0,cOffs.indexOf(Q.cmpOff))];
    lines=r.ends.map((e,i)=>{const m=avail.find(x=>x.id===e.id);return{pts:e.path,color:m.c,width:3.2,label:m.n,ticks:i===0?ticks(e.path):ticks(e.path).map(t=>({lat:t.lat,lon:t.lon}))}});
    leg=avail.map(m=>'<span><i class="sw" style="background:'+m.c+'"></i>'+m.n+'</span>').join('')+'<span>○ = 30-min-Marken</span>';
  }else if(Q.view==='std'&&(avail.length||wind)){
    const P=SET.std,gnd=(a,b)=>B.elev(a,b),srcs=avail.length?avail.map(m=>({n:m.n,c:m.c,w:(a,b,z,t)=>B.windF(m.F,a,b,z,t),F:m.F})):[{n:'Punktwind',c:'#444b55',w:wind}];
    const fl=srcs.map(s=>({s,p:B.flight(s.w,gnd,S.lat,S.lon,S.elev,t0,P)}));
    const tk=p=>{const o=[];let lp=0,nx=10;for(const q of p){if(q.ph!==lp){o.push({lat:q.lat,lon:q.lon,label:['','steigen','oben '+Math.round(q.alt)+' m','sinken'][q.ph]});lp=q.ph}else if(q.min>=nx){o.push({lat:q.lat,lon:q.lon,label:Math.round(q.min)+'′'});nx+=10}}return o};
    lines=fl.map((f,i)=>({pts:f.p,color:f.s.c,width:3.2,label:f.s.n,kw:i===0?1:0,ticks:i===0?tk(f.p):tk(f.p).map(t=>({lat:t.lat,lon:t.lon}))}));
    fl.forEach(f=>{const e=f.p[f.p.length-1];if(f.s.F&&!f.s.F.single&&B.fieldOutside(f.s.F,e.lat,e.lon))out=true});
    leg=srcs.map(s=>'<span><i class="sw" style="background:'+s.c+'"></i>'+s.n+'</span>').join('')+'<span>○ = Phasenwechsel / 10-min-Marken</span>';
    let sep=0;const E=fl.map(f=>f.p[f.p.length-1]);for(let i=0;i<E.length;i++)for(let k=i+1;k<E.length;k++)sep=Math.max(sep,B.dist(E[i].lat,E[i].lon,E[k].lat,E[k].lon));
    const mean=E.reduce((s,e)=>s+B.dist(S.lat,S.lon,e.lat,e.lon),0)/E.length,lv=E.length<2?1:sep<=Math.max(3,0.35*mean)?0:sep<=Math.max(6,0.7*mean)?1:2;
    foot='<div class="box l'+lv+'" style="margin-top:8px"><b>Standardfahrt: '+(E.length<2?'nur eine Windquelle – kein Vergleich.':['Landeorte der Modelle liegen eng beieinander.','Landeorte streuen mässig.','Landeorte streuen stark – Route unsicher.'][lv])+'</b>'+(E.length>1?' Grösster Abstand der Landeorte: '+sep.toFixed(1)+' km.':'')+'</div>'+
      '<div class="tw"><table><tr><th>Modell</th><th>Landung nach</th><th>Landeort</th><th>Fahrstrecke</th><th>tief (bis '+P.lowMin+' min)</th><th>max. Höhe</th><th>Gelände am Landeort</th></tr>'+
      fl.map(f=>{const p=f.p,e=p[p.length-1],d=B.dist(S.lat,S.lon,e.lat,e.lon),lo=p.filter(q=>q.ph===0).pop()||p[0],dl=B.dist(S.lat,S.lon,lo.lat,lo.lon);let len=0;for(let i=1;i<p.length;i++)len+=B.dist(p[i-1].lat,p[i-1].lon,p[i].lat,p[i].lon);
        return'<tr><td><i class="sw" style="background:'+f.s.c+'"></i>'+f.s.n+'</td><td>'+Math.round(e.min)+' min ('+fHM(t0+e.min*60000)+')</td><td>'+d.toFixed(1)+' km'+(d>=1?' nach '+B.rose(B.bearing(S.lat,S.lon,e.lat,e.lon)):'')+'</td><td>'+len.toFixed(1)+' km</td><td>'+dl.toFixed(1)+' km'+(dl>=0.5?' nach '+B.rose(B.bearing(S.lat,S.lon,lo.lat,lo.lon)):'')+'</td><td>'+Math.round(Math.max.apply(null,p.map(q=>q.alt)))+' m</td><td>'+Math.round(e.g)+' m</td></tr>'}).join('')+
      '</table></div><div class="note">'+P.lowMin+' min auf '+P.lowAgl+' m über Grund, Steigen auf '+P.top+' m, '+P.holdMin+' min oben, Sinken bis Boden.</div>';
    /* Teilen (fahrten.js): Momentaufnahme der Standardfahrt mit der ersten Windquelle */
    {const f0=fl[0],p0=f0.p,e0=p0[p0.length-1];let len=0;for(let i=1;i<p0.length;i++)len+=B.dist(p0[i-1].lat,p0[i-1].lon,p0[i].lat,p0[i].lon);
      (window.BWSHR=window.BWSHR||{}).std=()=>({kind:'std',title:'Standardfahrt '+S.n.split(' (')[0]+' · '+fDay(t0)+' '+fHM(t0),site:S.n,tz:B.zcalc(S.tz),t0,t1:t0+e0.min*60000,
        pts:p0.filter((q,i)=>i%Math.max(1,Math.ceil(p0.length/1200))===0||i===p0.length-1).map(q=>[q.lat,q.lon,Math.round(q.alt),Math.round(t0+q.min*60000)].concat(q.g!=null&&isFinite(q.g)?[Math.round(q.g)]:[])),
        lv,msgs:[],kz:{dist:Math.round(len*10)/10,dur:Math.round(e0.min),maxAlt:Math.round(Math.max.apply(null,p0.map(q=>q.alt))),land:String((window.BWF&&window.BWF.placeTxt&&window.BWF.placeTxt(e0.lat,e0.lon))||'')},model:f0.s.n,run:'',calc:Date.now()})}
    if(fl.some(f=>f.p.nodem))foot+='<div class="box l2">Geländedaten fehlen auf dem Weg. Höhe über Grund und Landeort sind nicht geprüft.</div>';
  }else if(wind){
    lines=alts.map((z,i)=>{const p=B.traj(wind,S.lat,S.lon,z,t0,Q.dur);return{pts:p,z,color:FANCOL[i],width:3,label:Math.round(z)+' m',ticks:i===0?ticks(p):ticks(p).map(t=>({lat:t.lat,lon:t.lon}))}});
    leg=alts.map((z,i)=>'<span><i class="sw" style="background:'+FANCOL[i]+'"></i>'+Math.round(z)+' m MSL (+'+offs[i]+' m)</span>').join('')+(LAY?'':'<span>○ = 30-min-Marken</span>');
    foot='<div class="note" style="margin-top:6px">Nach '+Q.dur+' min ('+(prim?prim.n+', räumliches Windfeld':'Punktwind am Startplatz')+'): '+lines.map((l,i)=>{const e=l.pts[l.pts.length-1],d=B.dist(S.lat,S.lon,e.lat,e.lon);return'+'+offs[i]+' m → '+d.toFixed(1)+' km'+(d>=1?' nach '+B.rose(B.bearing(S.lat,S.lon,e.lat,e.lon)):'')}).join(' · ')+'</div>';
  }
  lines.forEach(l=>{l.pts.forEach(p=>all.push(p));const e=l.pts[l.pts.length-1];if(prim&&!prim.F.single&&B.fieldOutside(prim.F,e.lat,e.lon))out=true});
  ST.gpxR={site:S.id,name:'Trajektorien '+S.n.split(' (')[0]+' '+fDay(t0)+' '+fHM(t0),t0,tracks:lines.map(l=>({name:l.label,path:l.pts.map(q=>({lat:q.lat,lon:q.lon,alt:q.alt!=null?q.alt:q.z!=null?q.z:l.z!=null?l.z:S.elev,t:t0+(q.min||0)*60000}))}))};
  lines.forEach(l=>{l.t0=t0});const FGo=window.BWFOG?window.BWFOG.cellsFor(S,B.evalWin(S,Q.day||0,Q.win,SET.th)):null;if(FGo){const dk=FGo.circle.km/111;all.push({lat:S.lat+dk,lon:S.lon},{lat:S.lat-dk,lon:S.lon})}
  const bnds=window.boundsOf(all,0.07,0.3),paint=(ls,xm)=>{/* auch die Karte neben den Schichten (Register «Höhenwind»), dort mit Landepunkt der gewählten Höhe */try{if(LAY&&window.BWLAY&&window.BWLAY.paintMap)window.BWLAY.paintMap($('#r-lay .lybox'),'region',{lines:ls,marks:[{lat:S.lat,lon:S.lon,label:'Start '+S.n.split(' (')[0],color:'#18864b'}].concat(xm||[]),start:S,key:S.id+'|'+t0+'|'+Q.dur})}catch(e){}/* beim Ziehen im Höhenprofil nur die Karte daneben; die Hauptkarte folgt beim Loslassen */if(mapR&&!(window.BWLAY&&window.BWLAY.live&&window.BWLAY.live('region')))mapR.setOverlay({lines:ls,marks:[{lat:S.lat,lon:S.lon,label:'Start '+S.n.split(' (')[0],color:'#18864b'}].concat(FGo&&FGo.marks||[]),cells:FGo?FGo.cells:null,circle:FGo?FGo.circle:null},bnds,S.id+'|'+S.lat+(FGo?'|fog':''))};
  /* Schichten-Baustein: gewählte Höhe kräftig mit Zeitmarken, die übrigen Höhen als blasser Fächer; dieselbe Rechnung (B.traj, gleicher Wind, gleiche Dauer) */
  if(LAY){const pale=lines.map(l=>({pts:l.pts,z:l.z,color:l.color+'80',width:2,dash:[3,5],t0}));
    const sel=(z,p)=>({pts:p,z,color:'#008bd2',width:4.6,label:Math.round(z)+' m',kw:1,t0,sel:1});
    const landMk=p=>{const e=p&&p[p.length-1];return e?[{lat:e.lat,lon:e.lon,label:'Landung '+fHM(t0+e.min*60000)+' · '+Math.round(B.dist(S.lat,S.lon,e.lat,e.lon))+' km',color:'#c62828'}]:[]};
    const zMin=S.elev+10,zMax=S.elev+10+offs[offs.length-1],cl=cloudOpt(),sh=shearLim(),air=ST.air&&ST.air.zones?B.buildIndex(B.prepZones(ST.air.zones,SET.A.cat||{},2,zMax+500)):null;
    /* Gelände wie in der Rechnung: feines Alpen-Gelände (dem_alpen/, nur bei Bedarf und nur Kacheln, kein Wetterabruf) einmal je Startplatz nachladen, dann neu zeichnen */
    /* feines Gelände (viewfinderpanoramas.org, demv.js) rund um den Startplatz: einmal je Startplatz nachladen, dann neu zeichnen – Standardfahrt folgt dem Talboden */
    if(window.BWDEM&&BWDEM.around&&ST.vfFor!==S.lat+','+S.lon){ST.vfFor=S.lat+','+S.lon;BWDEM.around(S.lat,S.lon,0.1).then(n=>{if(n&&ST.vfFor===S.lat+','+S.lon)renderTraj()}).catch(()=>{})}
    if(window.BWF&&window.BWF.alpAround&&ST.alpFor!==S.lat+','+S.lon){ST.alpFor=S.lat+','+S.lon;Promise.resolve(window.BWF.alpAround(S.lat,S.lon)).then(n=>{if(n&&ST.alpFor===S.lat+','+S.lon)renderTraj()}).catch(()=>{})}
    const r=window.BWLAY.render($('#r-lay .lybox'),{id:'region',lat:S.lat,lon:S.lon,elev:S.elev,ground:(a,b)=>B.elevV(a,b),t0,dur:Q.dur,wind,F:prim?prim.F:null,model:prim?{id:prim.id,n:prim.n}:null,run:prim?runTxt(prim.id):null,zMin,zMax,z:Q.layZ!=null?Q.layZ:zMin+500,
      th:{go:+SET.th.mHiGo||30,no:+SET.th.mHiNo||45},cloud:prim?cl:null,shear:prim?sh:null,idx:air,fHM,onPick:(z,p)=>{Q.layZ=z;paint(pale.concat([sel(z,p)]),landMk(p))},
      /* ganze Standardfahrt mit der gewählten Höhe: Start, Steigen mit der Steigrate der Einstellungen, dann konstant bis zum Ende der Fahrtdauer (layers.js) */
      full:{lat:S.lat,lon:S.lon,elev:S.elev,alt0:S.elev+5,t0,dur:Q.dur,climb:+SET.th.mRateNo||3,wind,ground:(a,b)=>B.elevV(a,b),idx:air,place:window.BWF&&window.BWF.placeTxt,fT:fHM}});
    if(r){Q.layZ=r.z;paint(pale.concat([sel(r.z,r.path)]),landMk(r.path))}else paint(lines)}
  else paint(lines);
  let f='<div class="row" style="margin:6px 0"><button class="pri" data-gpxr="1">⬇ GPX speichern ('+lines.length+' Spur'+(lines.length===1?'':'en')+')</button>'+(Q.view==='std'&&window.BWSHR&&window.BWSHR.std&&window.BWK&&window.BWK.me&&window.BWK.me()?'<button data-share="std">Teilen</button>':'')+(window.BWK&&window.BWK.me&&window.BWK.me()&&window.BWK.me().feat?'<button data-tripsave="#r-foot">'+esc('Fahrt beobachten')+'</button>':'')+'<span class="note" id="r-gpxm"></span><span class="note" id="crew-r-foot" role="status"></span></div><div class="legend">'+leg+'<span><i class="sw" style="background:#2a5bd7"></i>Kontrollzone (CTR)</span><span><i class="sw" style="background:#c2185b"></i>Hochspannungsleitung</span></div>'+foot;
  if(out)f+='<div class="box l1">Mindestens eine Trajektorie verlässt das geladene Windfeld (±'+regGrid().ext+' km um den Startplatz); dahinter ist der Wind des Rasterrands eingefroren.</div>';
  if(hasP){const sh=B.shear(P,clamp(Math.round((t0-P.t[0])/3600000),0,P.t.length-1));f+='<div class="note">Richtungsscherung Boden–1500 m: '+Math.round(sh)+'°'+(sh>=100?' – Boxfahrt/Rückkehr Richtung Startplatz denkbar.':'.')+'</div>'}
  if(cmp){f+='<details '+(ST.open.cmp?'open':'')+' data-open="cmp" style="margin-top:8px"><summary>Modellvergleich je Höhe (Endpunkte nach '+Q.dur+' min)</summary><div class="tw"><table><tr><th>Höhe</th>'+avail.map(m=>'<th>'+m.n+'</th>').join('')+'<th>Streuung</th><th>Richtungsspanne</th><th>Urteil</th><th>Wolken</th></tr>'+
    cmp.rows.map((r,i)=>'<tr><td>+'+cOffs[i]+' m ('+Math.round(r.z)+' m)</td>'+r.ends.map(e=>'<td>'+e.d.toFixed(1)+' km'+(e.d>=1?' nach '+B.rose(e.br):'')+'</td>').join('')+'<td>'+r.sep.toFixed(1)+' km</td><td>'+Math.round(r.dsp)+'°</td><td><span class="chip l'+r.lv+'">'+['einig','mässig','uneinig'][r.lv]+'</span></td><td>'+(r.cl==null?'–':'<span class="chip l'+(r.cl>=(SET.cloud.cov||60)?2:r.cl>=30?1:0)+'">'+(r.cl>=(SET.cloud.cov||60)?'in Wolken':r.cl>=30?'Wolkenfetzen':'frei')+' '+Math.round(r.cl)+' %</span>')+'</td></tr>').join('')+
    '</table></div><div class="note">Windfeld ~'+regGrid().km+' km. „einig“ = Endpunkte nah beieinander.'+(avail.some(m=>m.ref)?' meteoblue dient nur zum Vergleich und zählt nicht für Streuung und Urteil.':'')+
    (c.fd?' Nicht verfügbar: '+(modelsAt(c.S&&groupOf(c.S)).filter(m=>!avail.some(a=>a.id===m[0])&&(m[0]!=='mb'||c.fd.m.mb)).map(m=>m[1]+(c.fd.m[m[0]]&&c.fd.m[m[0]].err?' ('+esc(c.fd.m[m[0]].err)+')':' (Zeitraum)')).join(', ')||'–')+'.':'')+'</div></details>'}
  f+=mbPanel(c);
  f+='<div class="note" id="r-mbcmp" style="margin-top:6px">Vergleich mit meteoblue: <a href="'+B.mbWebUrl(S.lat,S.lon,(document.documentElement||{}).lang)+'" target="_blank" rel="noopener">Trajektorien für '+esc(String(S.n).split(' (')[0])+'</a>.</div>';
  ft.innerHTML=f;
}
/* Laufzeit des Modells für den Schichten-Baustein: Statusdatei von Open-Meteo (wie «Datenstatus»), einmal je Modell und Sitzung */
const RUNS={},RUNID={icon_global:'dwd_icon',icon_d2:'dwd_icon_d2',icon_eu:'dwd_icon_eu',ecmwf_ifs025:'ecmwf_ifs025',gfs_seamless:'ncep_gfs013'};
/* Lauf und Alter der verwendeten Daten: «abgerufen vor x min». Wurden die Daten abgerufen, bevor der gemeldete Lauf verfügbar war, steckt ein älterer Lauf drin –
   dann «älter als Lauf …», damit der angezeigte Lauf nie neuer wirkt als die tatsächlich verwendeten Daten. */
function runTxt(id){const k=RUNID[id];if(!k)return null;if(RUNS[k]===undefined){RUNS[k]=null;dsGet(k).then(j=>{if(j){const d=new Date(j.last_run_initialisation_time*1000);RUNS[k]={s:String(d.getUTCDate()).padStart(2,'0')+'.'+String(d.getUTCMonth()+1).padStart(2,'0')+'. '+String(d.getUTCHours()).padStart(2,'0')+'Z',av:(j.last_run_availability_time||0)*1000};try{renderTraj()}catch(e){}}})}
  const R=RUNS[k];if(!R)return null;const T=window.BWT||(x=>x),w=window.BWNET&&BWNET.wx?BWNET.wx():{},t=w.t||0;
  return (t&&R.av&&t<R.av?T('älter als')+' '+R.s:R.s)+(t?' · '+T('abgerufen vor')+' '+wxAgo(t):'')}
/* Wind & Wolken nach Höhe (Zeit horizontal, Höhe vertikal, hoch oben) */
/* Tabelle „Wind & Wolken nach Höhe“ – mit automatischem Mittelwind: je Spalte wird die dickste Schicht gesucht, in der der Wind
   gleichmässig weht (Richtung höchstens ±20° vom Schichtmittel, mind. 5 km/h, mind. 500 m dick). Nur dort ist ein Mittelwind
   (Vektormittel nach der Trapezregel, wie im Windy-Plugin „upper winds“) aussagekräftig – sonst bleibt das Feld leer. */
const AT={};let atN=0;
function meanWind(wind,lo,hi,t){if(hi<lo){const x=lo;lo=hi;hi=x}if(hi-lo<1)return wind(lo,t);const n=Math.max(2,Math.ceil((hi-lo)/25));let su=0,sv=0,pw=wind(lo,t);
  for(let k=1;k<=n;k++){const z=lo+(hi-lo)*k/n,w=wind(z,t);su+=(pw[0]+w[0])/2;sv+=(pw[1]+w[1])/2;pw=w}return[su/n,sv/n]}
function uniLayer(wind,zLo,zHi,t){const st=50,Z=[],U=[];for(let z=zLo;z<=zHi+1;z+=st){Z.push(z);U.push(wind(z,t))}
  /* T-02: Richtung und Tempo je Höhe einmal rechnen statt in der dreifachen Schleife immer wieder (gleiche Werte, gleiches Ergebnis) */
  const ang=(a,b)=>Math.abs(((a-b+540)%360)-180),HD=U.map(w=>B.heading(w[0],w[1])),SP=U.map(w=>Math.hypot(w[0],w[1])*3.6);let best=null;
  /* Rechenzeit (31.12.2026): «weicht keine Höhe der Schicht mehr als 20° vom Mittelwind ab?» prüfte für jede Unter- und Obergrenze wieder alle Höhen dazwischen
     (bei der Tabelle bis 6000 m rund 450 000 Vergleiche je Spalte, bei jedem Neuzeichnen). Jetzt genügen die beiden äussersten Richtungen der Schicht (am weitesten
     links und rechts von der untersten Höhe aus): liegen beide innerhalb, liegen es alle dazwischen; liegt eine ausserhalb, ist die Schicht zu Ende – wie vorher.
     Spannen die Richtungen mehr als 40° auf, kann kein Mittelwind allen auf 20° nahe sein. Nur im Grenzfall (eine der beiden auf ein Millionstel Grad an 20°)
     wird wie früher jede Höhe geprüft. Ergebnis gleich (test/t_schichtgleich.mjs gegen den alten Weg). */
  for(let i=0;i<Z.length;i++){if(SP[i]<5)continue;let su=0,sv=0,rmin=0,rmax=0,kmin=i,kmax=i;
    for(let j=i;j<Z.length;j++){if(SP[j]<5)break;su+=U[j][0];sv+=U[j][1];const mh=B.heading(su,sv);
      const r=((HD[j]-HD[i]+540)%360)-180;if(r<rmin){rmin=r;kmin=j}if(r>rmax){rmax=r;kmax=j}
      if(rmax-rmin>40.000001)break;
      const a1=ang(HD[kmin],mh),a2=ang(HD[kmax],mh);if(a1>20||a2>20)break;
      if(a1>19.999999||a2>19.999999){let okk=true;for(let k=i;k<=j;k++)if(ang(HD[k],mh)>20){okk=false;break}if(!okk)break}
      if(Z[j]-Z[i]>=500&&(!best||Z[j]-Z[i]>best.hi-best.lo))best={lo:Z[i],hi:Z[j]}}}
  if(!best)return null;const w=meanWind(wind,best.lo,best.hi,t);return Object.assign(best,{w})}
function mwCells(o){let any=false;const td=o.cols.map(c=>{const L=uniLayer(o.wind,o.rows[o.rows.length-1].z,o.rows[0].z,c.t),cl=c.sel?'selc ':'';if(!L)return'<td class="'+cl+'mw">–</td>';any=true;
    const w=L.w,sp=Math.hypot(w[0],w[1])*3.6,h=B.heading(w[0],w[1]);
    return'<td class="'+cl+'mw" title="Gleichmässiger Wind von '+Math.round(L.lo)+' bis '+Math.round(L.hi)+' m: Mittelwind '+Math.round(sp)+' km/h aus '+Math.round((h+180)%360)+'° ('+B.rose(h+180)+'), zieht nach '+B.rose(h)+'">'+arrow(w[0],w[1],spCol(sp))+' '+Math.round(sp)+'<div class="cc">'+Math.round(L.lo/100)*100+'–'+Math.round(L.hi/100)*100+' m</div></td>'}).join('');
  return any?'<tr class="mwrow"><th>Mittelwind (gleichmässige Schicht)</th>'+td+'</tr>':''}
function airTable(o){/* o: cols[{l,t,sel,night}], rows[{l,z}], wind(z,t)->[u,v], cloud(z,t), top[{l,fn,fmt}], frz(t) */
  let s='<div class="tw"><table class="air"><tr><th></th>'+o.cols.map(c=>'<th'+(c.sel?' class="selc"':'')+'>'+esc(c.l)+'</th>').join('')+'</tr>';
  for(const L of o.top||[])s+='<tr><th>'+esc(L.l)+'</th>'+o.cols.map(c=>{const v=L.fn(c.t),cl=c.sel?' class="selc"':'';if(v==null||v!==v)return'<td'+cl+'></td>';return L.fmt?'<td'+cl+'>'+esc(L.fmt(v))+'</td>':'<td'+cl+' style="background:rgba(var(--cloud),'+(clamp(v,0,100)/100*0.85).toFixed(2)+')">'+Math.round(v)+'%</td>'}).join('')+'</tr>';
  o.rows.forEach((r,ri)=>{const zUp=ri?o.rows[ri-1].z:1e9;
    s+='<tr><th>'+esc(r.l)+'</th>'+o.cols.map(c=>{const w=o.wind(r.z,c.t),sp=Math.hypot(w[0],w[1])*3.6,cc=clamp(o.cloud?o.cloud(r.z,c.t)||0:0,0,100),fz=o.frz?o.frz(c.t):null,h=B.heading(w[0],w[1]);
      return'<td class="'+(c.sel?'selc ':'')+(c.night?'night ':'')+(fz!=null&&fz>=r.z&&fz<zUp?'frz':'')+'" style="background:rgba(var(--cloud),'+(cc/100*0.85).toFixed(2)+')" title="'+Math.round(sp)+' km/h aus '+B.rose(h+180)+' (zieht nach '+B.rose(h)+'), Wolken '+Math.round(cc)+'%">'+arrow(w[0],w[1],spCol(sp))+' '+Math.round(sp)+(cc>=10?'<div class="cc">'+Math.round(cc)+'%</div>':'')+'</td>'}).join('')+'</tr>'});
  let mw='';try{mw=mwCells(o)}catch(e){}
  s+=mw;
  return s+'</table></div>'+IB('Pfeil = Fahrtrichtung, Zahl = km/h, grau = Wolken, blau = Nullgrad.'+(mw?' Mittelwind nur bei gleichmässigem Wind über 500 m.':''));
}
function renderAir(){
  const c=ST.surf&&trajCtx();let h='';
  if(c){const S=c.S,P=ST.prof[S.id];
    h='<div class="card"><h2>Wind &amp; Wolken nach Höhe · '+esc(S.n)+' · '+fDay(c.t0)+'</h2>';
    if(!P||P.busy)h+='<div class="note">Lade Höhenprofil …</div>';else if(P.err)h+='<div class="box l2">'+esc(P.err)+'</div>';
    else{const cols=[],sr=+c.ev.sr.slice(11,13),ss=+c.ev.ss.slice(11,13);for(let x=4;x<=21;x++){const i=P.hIdx[c.ev.date+'T'+p2(x)+':00'];if(i!=null)cols.push({l:p2(x),t:P.t[i],i,sel:x===Q.hour,night:x<sr||x>ss})}
      const ix=t=>clamp(Math.round((t-P.t[0])/3600000),0,P.t.length-1),g=k=>t=>P.h[k]?P.h[k][ix(t)]:null;
      const rows=[4000,3500,3000,2500,2000,1750,1500,1250,1000,750].filter(z=>z>S.elev+90).map(z=>({l:z+' m',z})).concat([{l:'+80 m',z:S.elev+80},{l:'Boden '+Math.round(S.elev)+' m',z:S.elev+10}]);
      h+=airTable({cols,rows,wind:(z,t)=>B.windS(P,t,z),cloud:(z,t)=>B.cloudS(P,t,z),frz:g('freezing_level_height'),top:[{l:'Nullgradgrenze',fn:g('freezing_level_height'),fmt:v=>Math.round(v/10)*10+' m'},{l:'Wolken hoch',fn:g('cloud_cover_high')},{l:'Wolken mittel',fn:g('cloud_cover_mid')},{l:'Wolken tief',fn:g('cloud_cover_low')}]})}
    h+='</div>';}
  $('#r-rest').querySelector('#r-air')?$('#r-air').innerHTML=h:null;
}
/* Grenzwerte der Wetter-Ampel: nur im Reiter «Einstellungen». Je Grösse eine Zeile mit Symbol, links «grün bis», rechts «rot ab». */
const THI={wind:'<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" transform="rotate(50 12 12)"><path d="M12 3v18M12 3l7-2.400M12 6.500l7-2.400"/></g>',gust:'<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" transform="rotate(50 12 12)"><path d="M12 3v18M12 10.500l7-2.400"/><path d="M12 2.500l7 2-7 2z" fill="currentColor"/></g>',rain:'<circle cx="7" cy="12" r="3" fill="currentColor"/><circle cx="17" cy="12" r="3" fill="currentColor"/>',vis:'<path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',cape:'<path d="M5 5h13M8 5v15M18 5l-6 7 5 7.500m0 0-4-.8m4 .8.500-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',fog:'<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',mtn:'<path d="m2 20 7-12 4 6 2.500-3.500L22 20z" fill="currentColor"/>',climb:'<path d="M4 19 12 5l8 14M12 5v15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',dir:'<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="m15.500 8.500-2 5-5 2 2-5z" fill="currentColor"/>'};
const THR=[['wind','Bodenwind','km/h','wGo','wNo'],['gust','Böen','km/h','gGo','gNo'],['rain','Niederschlag','mm in 3 h','pGo','pNo'],['vis','Sicht','km','visGo','visNo',1],['cape','Gewitterneigung (CAPE)','J/kg','capeGo','capeNo'],['fog','Nebel: Taupunktabstand','°C',null,'spread',1,'gelb unter'],
  ['climb','Berg: nötiges Steigen','m/s','mRateGo','mRateNo'],['wind','Berg: Höhenwind 3000 m','km/h','mHiGo','mHiNo'],['dir','Berg: Richtung ausserhalb des Sektors','°',null,'mOut'],['mtn','Berg: Überhöhung über Gelände','m',null,'mClr',0,'Abstand']];
function thBox(){const th=SET.th,ic=k=>'<svg class="thi" viewBox="0 0 24 24" aria-hidden="true">'+THI[k]+'</svg>',inp=(k,cls,lab)=>k?'<label class="thv '+cls+'"><span>'+lab+'</span><input type="number" step="any" inputmode="decimal" data-th="'+k+'" value="'+th[k]+'"></label>':'<span class="thv"></span>';
  let h='<div class="card" id="s-th"><h2>Wetter-Ampel – deine Grenzwerte</h2><div class="thl">'+
    THR.map(r=>'<div class="thr">'+ic(r[0])+'<div class="thn"><b>'+r[1]+'</b><small>'+r[2]+'</small></div>'+inp(r[3],'g',r[5]?'grün ab':'grün bis')+inp(r[4],r[6]?'y':'r',r[6]||(r[5]?'rot unter':'rot ab'))+'</div>').join('')+'</div>'+
    '<div class="row" style="margin-top:8px"><button data-reset="th">Auf Standard zurücksetzen</button></div>'+
    '<details class="more" data-open="thx"'+(ST.open.thx?' open':'')+'><summary>Weitere Einstellungen: Bergstartplätze, Waldhaus, Karte</summary>'+
    '<h3>Bergstartplätze – fahrbare Fahrtrichtung</h3><div class="note">Erlaubte Fahrtrichtung (wohin), von–bis in Grad.</div>'+(ST.surf?'<div class="tw"><table><tr><th>Startplatz</th><th>von °</th><th>bis °</th><th>fahrbar</th><th></th></tr>'+ST.surf.filter(x=>x.g==='Berg'&&x.mtn).map(x=>'<tr><td>'+esc(x.n)+'</td><td><input type="number" min="0" max="359" data-mtn="'+x.id+'|0" value="'+x.mtn.sec[0]+'" style="width:70px"></td><td><input type="number" min="0" max="359" data-mtn="'+x.id+'|1" value="'+x.mtn.sec[1]+'" style="width:70px"></td><td>'+B.rose(x.mtn.sec[0])+' – '+B.rose(x.mtn.sec[1])+' · '+esc(x.mtn.ok||'')+'</td><td>'+(SET.mtn&&SET.mtn[x.id]?'<button data-mtnreset="'+x.id+'">Vorschlag</button>':x.mtn.chk?'<span class="note">Vorschlag</span>':'')+'</td></tr>').join('')+'</table></div>':'<div class="note">Wird angezeigt, sobald die Wetterdaten geladen sind.</div>')+
    '<h3>Startplatz Waldhaus</h3><div class="row"><label>Breite °N <input type="number" step="0.0001" data-wald="0" value="'+SET.wald[0]+'" style="width:110px"></label><label>Länge °E <input type="number" step="0.0001" data-wald="1" value="'+SET.wald[1]+'" style="width:110px"></label></div>'+
    '<h3>Karte</h3><div class="row"><label><input type="checkbox" data-auto="1"'+(MD.auto?' checked':'')+'> Kartendetails (OSM, feines Relief) beim Hineinzoomen automatisch laden</label></div></details></div>';
  return h}
const thRe=()=>{try{window.BWS&&window.BWS.render()}catch(e){}};
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset||!t.closest||!t.closest('#s-th'))return;
  if(t.dataset.mtn){const a=t.dataset.mtn.split('|'),v=((+t.value%360)+360)%360;if(isNaN(v)||!ST.surf)return;SET.mtn=SET.mtn||{};const c=SET.mtn[a[0]]=SET.mtn[a[0]]||{};const cur=mtnCfg(a[0]);c.sec=[cur.sec[0],cur.sec[1]];c.sec[+a[1]]=v;saveSet();for(const S of ST.surf)if(S.id===a[0])S.mtn=mtnCfg(S.id);renderRegion();thRe()}
  else if(t.dataset.th){const v=parseFloat(t.value);if(v===v){SET.th[t.dataset.th]=v;saveSet();if(ST.surf)renderRegion()}}
  else if(t.dataset.wald){const v=parseFloat(t.value),i=+t.dataset.wald;if(v===v&&(i===0?(v>45.5&&v<48):(v>5.9&&v<10.6))){SET.wald[i]=v;saveSet();ST.fields={};loadRegion()}}
  else if(t.dataset.auto){MD.auto=SET.auto=t.checked;saveSet();if(mapR)mapR.details(false)}});
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest||!t.closest('#s-th'))return;
  const r=t.closest('[data-mtnreset]');if(r&&ST.surf){if(SET.mtn)delete SET.mtn[r.dataset.mtnreset];saveSet();for(const S of ST.surf)if(S.id===r.dataset.mtnreset)S.mtn=mtnCfg(S.id);renderRegion();thRe();return}
  if(t.closest('[data-reset]')){SET.th=Object.assign({},B.TH0);saveSet();if(ST.surf)renderRegion();thRe()}});
function renderRest(){
  const el=$('#r-rest');if(!ST.surf){el.innerHTML='';return}
  let h='<div id="r-air"></div>';
  /* «Alle Startplätze im Vergleich» steht seit 15.12.2026 in der Trajektorie (#r-sites, renderHead) */
  el.innerHTML=h;renderAir();
}
function bindRegion(){
  const el=$('#t-region');
  el.addEventListener('click',e=>{const g=e.target.closest&&e.target.closest('[data-gpxr]');if(g&&ST.gpxR&&ST.gpxR.tracks.length){saveFile(gpxName('trajektorien-'+(siteOf(Q.site)||{id:'start'}).id,ST.gpxR.t0),B.gpxMulti(ST.gpxR.name,ST.gpxR.tracks),'application/gpx+xml',$('#r-gpxm'));return}
    const b=e.target.closest&&e.target.closest('[data-cust]');if(!b)return;const a=b.dataset.cust;
    if(a==='set')custFromInput();
    else if(a==='mark'){if(ST.mark){const q=ST.mark;ST.mark=null;setCust(q.lat,q.lon,($('#c-n')||{}).value)}}
    else if(a==='pick'){if(!mapR)return;if(mapR.onPick){mapR.onPick=null;renderRegion();return}mapR.onPick=q=>setCust(q.lat,q.lon,($('#c-n')||{}).value);renderRegion();stat('Startplatz: auf die Karte klicken')}
    else if(a==='del'){SET.cust=null;saveSet();if(Q.site==='cust')Q.site='hasle';ST.surf=null;loadRegion()}});
  el.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&(e.target.id==='c-ll'||e.target.id==='c-n')){e.preventDefault();custFromInput()}});
  el.addEventListener('paste',e=>{if(e.target&&e.target.id==='c-ll')setTimeout(()=>{const v=parseLL(e.target.value);if(v)custFromInput()},0)});
  el.addEventListener('change',e=>{const t=e.target;
    if(t.dataset.mtn){const a=t.dataset.mtn.split('|'),v=((+t.value%360)+360)%360;if(isNaN(v))return;SET.mtn=SET.mtn||{};const c=SET.mtn[a[0]]=SET.mtn[a[0]]||{};const cur=mtnCfg(a[0]);c.sec=[cur.sec[0],cur.sec[1]];c.sec[+a[1]]=v;saveSet();for(const S of ST.surf)if(S.id===a[0])S.mtn=mtnCfg(S.id);ST.open.th=true;renderRegion();return}
    if(t.dataset.q){const k=t.dataset.q;Q[k]=t.dataset.num?+t.value:t.value;if(k==='site'){Q.hour=null;renderRegion();ensureSite()}else{renderTraj();renderAir()}}
    else if(t.id==='strasiuse'){SET.useStrasi=t.checked;saveSet();applyStrasi();renderRegion()}
    else if(t.id==='stnshow'){SET.showSt=t.checked;saveSet();window.MapData.showSt=t.checked;window.MapData.redraw()}
    else if(t.dataset.th){const v=parseFloat(t.value);if(v===v){SET.th[t.dataset.th]=v;saveSet();renderHead();renderTraj();renderRest()}}
    else if(t.dataset.wald){const v=parseFloat(t.value);const i=+t.dataset.wald;if(v===v&&(i===0?(v>45.5&&v<48):(v>5.9&&v<10.6))){SET.wald[+t.dataset.wald]=v;saveSet();ST.fields={};loadRegion()}}
    else if(t.dataset.auto){MD.auto=SET.auto=t.checked;saveSet();if(mapR)mapR.details(false)}});
  el.addEventListener('click',e=>{
    const sl=e.target.closest('[data-slot]');if(sl){const q=sl.dataset.slot.split('|');ST.winPick=1;Q.day=+q[0];Q.win=q[1];Q.hour=null;renderRegion();return}
    const w=e.target.closest('.win');if(w){ST.winPick=1;Q.day=+w.dataset.d;Q.win=w.dataset.w;Q.hour=null;renderRegion();return}
    const g=e.target.closest('[data-go]');if(g){const a=g.dataset.go.split('|');Q.site=a[0];Q.day=+a[1];Q.win=a[2];Q.hour=null;renderRegion();ensureSite();$('#r-traj').scrollIntoView({behavior:'smooth',block:'start'});return}
    const r=e.target.closest('tr[data-site],.sitec[data-site]');if(r){Q.site=r.dataset.site;Q.hour=null;renderRegion();ensureSite();return}
    if(e.target.closest('#mbsave')||e.target.closest('#mbdel')){
      const del=!!e.target.closest('#mbdel'),k=($('#mbkey').value||'').trim();
      if(del){delete SET.mbKey}else{if(k)SET.mbKey=k;SET.mbDomain=$('#mbdom').value;SET.mbGrid=+$('#mbgrid').value}
      saveSet();ST.open.mb=true;const s=siteOf(Q.site);if(s){const g=groupOf(s);if(ST.fields[g.id]){if(del){delete ST.fields[g.id].m.mb;renderTraj()}else loadMB(g,true)}}return}
    if(e.target.closest('#stnload')){loadStations(true);return}
    if(e.target.closest('#strasirun')){runStrasi();return}
    {const r=e.target.closest('[data-mtnreset]');if(r){if(SET.mtn)delete SET.mtn[r.dataset.mtnreset];saveSet();for(const S of ST.surf)if(S.id===r.dataset.mtnreset)S.mtn=mtnCfg(S.id);ST.open.th=true;renderRegion();return}}
    if(e.target.closest('[data-reset]')){SET.th=Object.assign({},B.TH0);saveSet();renderRegion()}});
  document.addEventListener('toggle',e=>{const d=e.target;if(d.dataset&&d.dataset.open)ST.open[d.dataset.open]=d.open},true);
}
/* ---------- Sortierbare Tabellen: Klick auf einen Spaltenkopf mit ⇅ ---------- */
SET.sort=SET.sort||{};const sortRender={};
function sortRows(key,rows,defs){const s=SET.sort[key],d=s&&defs[s.k];if(!d)return rows;
  return rows.slice().sort((a,b)=>{const x=d(a),y=d(b);if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;return(typeof x==='string'?x.localeCompare(y,'de'):x-y)*s.dir})}
function sth(key,k,label,dir0){const s=SET.sort[key],on=s&&s.k===k;return'<th class="sk'+(on?' on':'')+'" data-sk="'+key+'|'+k+'|'+(dir0||1)+'" title="Nach dieser Spalte sortieren (nochmals tippen kehrt um)">'+label+' <span class="sa">'+(on?(s.dir>0?'▲':'▼'):'⇅')+'</span></th>'}
function sortNote(key,def){const s=SET.sort[key];return s?'<button class="lnk" data-skreset="'+key+'">Sortierung zurücksetzen ('+def+')</button>':''}
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-sk],[data-skreset]');if(!t)return;e.stopPropagation();
  if(t.dataset.skreset){delete SET.sort[t.dataset.skreset];saveSet();sortRender[t.dataset.skreset]&&sortRender[t.dataset.skreset]();return}
  const[key,k,d0]=t.dataset.sk.split('|'),s=SET.sort[key];SET.sort[key]=s&&s.k===k?{k,dir:-s.dir}:{k,dir:+d0};saveSet();sortRender[key]&&sortRender[key]()},true);
SET.filt=SET.filt||{};
function fpass(key,r,site,t){const f=SET.filt[key]||{};if(f.site&&site!==f.site)return false;if(f.day&&dayKeyF(t)!==f.day)return false;if(f.we&&!isWE(t))return false;return true}
const dayKeyF=t=>B.zfmtC(t,{year:'numeric',month:'2-digit',day:'2-digit'});
const isWE=t=>{const d=B.zfmtC(t,{weekday:'short'}),h=+String(B.zfmtC(t,{hour:'2-digit',hour12:false})).replace(/\D/g,'');return /^Sa/.test(d)||(/^So/.test(d)&&h<15)||(/^Fr/.test(d)&&h>=15)};
function fbar(key,o){const f=SET.filt[key]||{},sel=(k,opts)=>'<select data-flt="'+key+'|'+k+'">'+opts.map(x=>'<option value="'+esc(x[0])+'"'+((f[k]||'')===x[0]?' selected':'')+'>'+esc(x[1])+'</option>').join('')+'</select>';
  let h='<div class="row fbar"><b>Filter:</b>';
  if(o.sites&&o.sites.length>1)h+='<label>Startort '+sel('site',[['','alle']].concat(o.sites.map(s=>[s.id,s.n])))+'</label>';
  if(o.days&&o.days.length>1)h+='<label>Tag '+sel('day',[['','alle']].concat(o.days.map(t=>[dayKeyF(t),fDay(t)])))+'</label>';
  if(o.we)h+='<label><input type="checkbox" data-flt="'+key+'|we"'+(f.we?' checked':'')+'> nur Wochenende (Fr ab 15 Uhr bis So)</label>';
  if(f.site||f.day||f.we)h+='<button class="lnk" data-fltreset="'+key+'">Filter aufheben</button>';
  return h+'</div>'}
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!t.dataset.flt)return;e.stopPropagation();const[key,k]=t.dataset.flt.split('|'),f=SET.filt[key]=SET.filt[key]||{};
  f[k]=t.type==='checkbox'?t.checked:t.value;saveSet();sortRender[key]&&sortRender[key]()},true);
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-fltreset]');if(!t)return;e.stopPropagation();delete SET.filt[t.dataset.fltreset];saveSet();sortRender[t.dataset.fltreset]&&sortRender[t.dataset.fltreset]()},true);

/* Höhenfelder in Meter und Fuss: zu jedem Feld mit data-u entsteht ein zweites Feld in der anderen Einheit; beide sind eingebbar. */
const FTM=0.3048,uConv=(v,from)=>from==='m'?Math.round(v/FTM/10)*10:Math.round(v*FTM);
function altPairs(root){if(!root||!root.querySelectorAll)return;root.querySelectorAll('input[data-u]').forEach(inp=>{if(inp.dataset.paired)return;inp.dataset.paired='1';const u=inp.dataset.u,o=u==='m'?'ft':'m',v=+inp.value;
  const w=document.createElement('span');w.className='altp';inp.parentNode.insertBefore(w,inp);w.appendChild(inp);
  inp.insertAdjacentHTML('afterend','<span class="unit">'+u+'</span><input type="number" data-uc="'+o+'" step="'+(o==='ft'?100:50)+'" value="'+(inp.value===''?'':uConv(v,u))+'"><span class="unit">'+o+'</span>')})}
if(typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset)return;
    if(t.dataset.uc){const src=t.previousElementSibling&&t.previousElementSibling.previousElementSibling;if(!src||!src.dataset||!src.dataset.u)return;const v=+t.value;if(v!==v)return;
      src.value=uConv(v,t.dataset.uc);try{src.dispatchEvent(new Event('change',{bubbles:true}))}catch(_){}}
    else if(t.dataset.u){const c=t.nextElementSibling&&t.nextElementSibling.nextElementSibling;if(c&&c.dataset&&c.dataset.uc&&t.value!=='')c.value=uConv(+t.value,t.dataset.u)}},true);
  try{if(typeof MutationObserver!=='undefined')new MutationObserver(()=>altPairs(document)).observe(document.body,{childList:true,subtree:true})}catch(_){}
}
/* ---------- Datenstatus: Stand der genutzten Wettermodelle (Open-Meteo veröffentlicht je Modell eine kleine Statusdatei) ---------- */
const DSM=[['dwd_icon_d2','ICON-D2','DWD · 2 km · Mitteleuropa'],['dwd_icon_eu','ICON-EU','DWD · 7 km · Europa'],['dwd_icon','ICON global','DWD · 11 km · weltweit'],['ecmwf_ifs025','ECMWF IFS','ECMWF · 25 km · weltweit'],['ncep_gfs013','GFS','NOAA · 13 km · weltweit']];
async function dsGet(id){const u='https://api.open-meteo.com/data/'+id+'/static/meta.json';let j=null;try{const r=await fetch(u,{cache:'no-store'});if(r.ok)j=await r.json()}catch(e){}
  if(!j)try{const r=await fetch('/api/get?url='+encodeURIComponent(u));if(r.ok)j=await r.json()}catch(e){}return j&&j.last_run_initialisation_time?j:null}
async function dataStatus(){let ov=$('#dstat');if(!ov){ov=document.createElement('div');ov.id='dstat';ov.style.cssText='position:fixed;inset:0;z-index:9500;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;background:var(--bg,#f2f6fa);padding:10px 10px 90px';document.body.appendChild(ov)}
  const head='<div class="card"><div class="row" style="margin-bottom:6px"><button id="ds-close">← zurück</button><button id="ds-re">Neu laden</button></div><h2>Datenstatus der Wettermodelle</h2><div class="note">Welcher Modelllauf gerade in den Rechnungen steckt und wann der nächste kommt. Zeiten in deiner Ortszeit, Modelllauf zusätzlich in UTC (Z).</div>';
  ov.innerHTML=head+'<div class="note" style="margin-top:8px">Lade Status …</div></div>';const bind=()=>{$('#ds-close').onclick=()=>ov.remove();$('#ds-re').onclick=dataStatus};bind();
  const R=await Promise.all(DSM.map(m=>dsGet(m[0]))),now=Date.now(),z=t=>{const d=new Date(t*1000);return d.toISOString().slice(0,10)+' '+String(d.getUTCHours()).padStart(2,'0')+'Z'},ago=t=>{const m=Math.round((now-t*1000)/60000);return m<90?m+' min':(m/60).toFixed(m<600?1:0)+' h'};
  let h=head+'<div class="dsl">';DSM.forEach((m,k)=>{const j=R[k];if(!j){h+='<div class="dsc"><div class="dsh"><span class="dotg"></span><b>'+m[1]+'</b><small>'+m[2]+'</small></div><div class="note">Status nicht abrufbar.</div></div>';return}
    const iv=j.update_interval_seconds||0,av=j.last_run_availability_time,nx=iv?av+iv:null,late=nx&&now/1000>nx+iv*0.5,pc=nx?Math.max(3,Math.min(100,Math.round((now/1000-av)/iv*100))):0;
    h+='<div class="dsc"><div class="dsh"><span class="dotg" style="background:'+(late?'#e0a100':'#18864b')+'"></span><b>'+m[1]+'</b><small>'+m[2]+'</small></div>'+
      '<div class="dsr"><span>Aktueller Lauf</span><b>'+z(j.last_run_initialisation_time)+'</b></div><div class="dsr"><span>Verfügbar seit</span><b>'+fDH(av*1000)+' (vor '+ago(av)+')</b></div>'+
      (iv?'<div class="dsr"><span>Neuer Lauf alle</span><b>'+(iv/3600)+' h</b></div><div class="dsr"><span>Nächster erwartet</span><b>'+(late?'überfällig seit '+fDH(nx*1000):'ca. '+fDH(nx*1000))+'</b></div><div class="dsb"><i style="width:'+pc+'%;background:'+(late?'#e0a100':'#008bd2')+'"></i></div>':'')+
      (j.temporal_resolution_seconds?'<div class="dsr"><span>Zeitschritt</span><b>'+(j.temporal_resolution_seconds/3600)+' h</b></div>':'')+'</div>'});
  const mbm=(()=>{for(const k in ST.fields){const m=ST.fields[k]&&ST.fields[k].m&&ST.fields[k].m.mb;if(m)return m}return null})();
  if(SET.mbKey)h+='<div class="dsc"><div class="dsh"><span class="dotg" style="background:'+(mbm&&!mbm.err?'#18864b':'#aab4c0')+'"></span><b>meteoblue</b><small>NEMS4 · nur Vergleich</small></div><div class="dsr"><span>Stand</span><b>'+(mbm&&!mbm.err?(mbm.run?'Modelllauf '+esc(String(mbm.run)):'geladen'):mbm&&mbm.err?esc(mbm.err):'in dieser Sitzung noch nicht geladen')+'</b></div><div class="note">meteoblue veröffentlicht keinen Laufstatus; angezeigt wird, was die App zuletzt erhalten hat.</div></div>';
  h+='</div><div class="note" style="margin-top:8px">Prognosen gelten im gemeinsamen Speicher 45 Minuten; bis 90 Minuten alte werden noch ausgeliefert, während neu geladen wird. Ein neuer Modelllauf ist darum spätestens 90 Minuten nach «verfügbar» in den Rechnungen. Ist die Quelle gestört, kommen höchstens 6 Stunden alte Daten – dann mit Hinweis. Quelle: Open-Meteo.</div></div>'+
    '<style>.dsl{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:8px;margin-top:8px}.dsc{padding:10px 12px;border-radius:12px;background:rgba(127,142,163,.10)}.dsh{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:6px}.dsh b{font-size:16px}.dsh small{opacity:.7}.dsr{display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:3px 0}.dsr span{opacity:.7}.dsr b{text-align:right}.dsb{height:6px;border-radius:9px;background:rgba(127,142,163,.25);overflow:hidden;margin:4px 0}.dsb i{display:block;height:100%}.dotg{display:inline-block;width:12px;height:12px;border-radius:50%;background:#aab4c0}</style>';
  if($('#dstat')){ov.innerHTML=h;bind()}}
document.addEventListener('click',e=>{const a=e.target&&e.target.closest&&e.target.closest('#ds-open');if(a){e.preventDefault();dataStatus()}});
/* feste Startzeit (Zeitraum «Bestimmter Tag» + Uhrzeit HH:MM, Ortszeit, 15-min-Schritte): ms oder null – ohne feste Zeit bleibt alles wie bisher */
/* Startzeit einer gewählten Fahrt ändern (Wunsch David 13.12.): die normale Rechnung des Reiters läuft vollständig mit genau dieser Startzeit (FIXT), alle Prüfungen neu */
/* Tag und Uhrzeit in der Anzeigezone (Ortszeit des Startorts oder UTC) – nicht in der Zeitzone des Geräts */
const pTz=P=>P&&(P.tz||B.zoneAt(P))||null;
let FIXT=null;const dayOfT=(t,now,tz)=>Math.round((Date.parse(B.zday(t,tz)+'T00:00:00Z')-Date.parse(B.zday(now||Date.now(),tz)+'T00:00:00Z'))/864e5);
async function withStart(t,run){FIXT=t;try{await run()}finally{FIXT=null}}
function startFix(P,d,now,tz0){if(FIXT!=null)return dayOfT(FIXT,now,tz0||pTz(P))===d?FIXT:null;if(!P||P.when!=='day'||!/^\d\d:\d\d$/.test(P.tStart||'')||d!==(+P.dayOff||0))return null;const tz=tz0||pTz(P);return B.zinput(B.zday((now||Date.now())+d*864e5,tz),P.tStart,tz)}
/* E-Mail bestätigt (Hinweis verschwindet ohne Neuladen): Zwischenserver neu prüfen und die Region nachladen */
if(typeof window!=='undefined'&&window.addEventListener)window.addEventListener('bm-verified',()=>{ST.proxyP=null;ST.proxy=null;ST.verifyWait=false;ST.stnTry=0;proxyOK().then(()=>{try{loadRegion()}catch(e){}try{loadStations(true)}catch(e){}})});
/* E4: Uhrzeiten in Weit/Alpen als «Ortszeit (Zürcher Zeit)» – tz nur während des Zeichnens */
function withTz(tz,f){const lz=ST.ltz;ST.ltz=tz||null;try{return f()}finally{ST.ltz=lz}}
if(window.BWSTD)window.BWSTD.onChange(()=>{try{renderTraj()}catch(e){}});
document.addEventListener('click',e=>{if(e.target&&e.target.closest&&e.target.closest('[data-stdoffx]')){ST.stdOfferNow=false;renderTraj()}});
/* Schritt 8 Luftraum der Region (Wunsch David 15.12.2026): Lufträume, die die gezeichneten Trajektorien berühren (Ansicht, Modell, Höhe wie in Schritt 6),
   dazu Lufträume und Hochspannungsleitungen im Umkreis des Startplatzes. Nur geladene Daten (Lufträume der Karte, Kartendetails) – kein Abruf. */
function regionAir(){const MD=window.MapData,G=ST.gpxR,S=S1(Q.site);if(!S||!MD)return null;const Z=MD.zonesAll||[],R0=5,FTm=0.3048,ftr=m=>Math.round(m/FTm/100)*100;
  const km=(a,b,c,d)=>{const x=(d-b)*Math.cos((a+c)/2*Math.PI/180)*111.32,y=(c-a)*110.57;return Math.hypot(x,y)};
  const at=(lat,lon)=>Z.filter(z=>lat>=z.b[0]&&lat<=z.b[1]&&lon>=z.b[2]&&lon<=z.b[3]&&B.pip(z.pts,lat,lon));
  const sevOf=k=>k==='A'||k==='P'?'hard':k==='R'||k==='MIL'?'warn':'atc',lvl=a=>a.inside?(a.sev==='hard'?2:1):0;
  const M=new Map(),tracks=G&&G.site===S.id?G.tracks:[],PF=B.siteP?B.siteP(S):null;/* FL-Grenzen über den Modelldruck am Startplatz (C-01) */
  for(const tr of tracks)for(const q of tr.path||[]){const g=B.elev(q.lat,q.lon)||S.elev,z=q.alt!=null?q.alt:S.elev;
    for(const a of at(q.lat,q.lon)){if(B.dabsOff(a,q.t))continue;const lo=B.zLim(a,false,g,PF,q.lat,q.lon,q.t),hi=B.zLim(a,true,g,PF,q.lat,q.lon,q.t),inside=z>=lo-30&&z<=hi+30;let e=M.get(a);
      if(!e)M.set(a,e={z:a,lo,hi,tIn:q.t,tOut:q.t,inside:false,tr:new Set(),sev:B.dabsState(a,q.t)===true?'warn':sevOf(a.k),px:{lat:q.lat,lon:q.lon,t:q.t}});e.tIn=Math.min(e.tIn,q.t);e.tOut=Math.max(e.tOut,q.t);e.lo=Math.min(e.lo,lo);e.hi=Math.max(e.hi,hi);if(inside){e.inside=true;e.tr.add(tr.name)}}}
  const along=[...M.values()].filter(e=>e.lo<7000).sort((a,b)=>a.tIn-b.tIn);
  /* Umkreis Startplatz: Startpunkt und zwei Ringe (2.5 und 5 km) */
  const ring=[[S.lat,S.lon]];for(const r of[2.5,R0])for(let k=0;k<16;k++){const w=k/16*2*Math.PI;ring.push([S.lat+r*Math.cos(w)/110.57,S.lon+r*Math.sin(w)/(111.32*Math.cos(S.lat*Math.PI/180))])}
  /* Umkreis: ein laut DABS während der ganzen Fahrt nicht aktives Gebiet fehlt */
  const tq=tracks.flatMap(x=>[x.path&&x.path[0]&&x.path[0].t,x.path&&x.path.length&&x.path[x.path.length-1].t]).filter(v=>v!=null),nA=tq.length?Math.min(...tq):Date.now(),nB=tq.length?Math.max(...tq):nA,nOff=a=>{const d=B.dabsNote(a,nA,nB);return B.dabsOff(a,nA)&&B.dabsOff(a,nB)&&!(d&&d.on)};
  const near=new Set();for(const p of ring)for(const a of at(p[0],p[1]))if(!M.has(a)&&!nOff(a))near.add(a);
  /* Hochspannungsleitungen aus den Kartendetails (nur was die Karte schon geladen hat) */
  const my=lat=>Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))*180/Math.PI,y0=my(S.lat);let pw=null,pn=0;
  for(const k of['pow','powmin'])for(const f of(MD.L&&MD.L[k])||[]){let best=1e9;for(let i=0;i<f.q.length;i+=2){const d=Math.hypot((f.q[i+1]-S.lon)*111.32*Math.cos(S.lat*Math.PI/180),(f.q[i]-y0)*111.32*Math.cos(S.lat*Math.PI/180));if(d<best)best=d}
    if(best<=R0){pn++;if(pw==null||best<pw)pw=best}}
  const hard=along.filter(a=>a.inside&&a.sev==='hard'),inn=along.filter(a=>a.inside),lv=hard.length?2:inn.length?1:0;
  const why=!tracks.length?'Trajektorien noch nicht gerechnet':hard.length?hard.map(a=>a.z.n).slice(0,2).join(', ')+' in Fahrhöhe – so nicht zulässig':inn.length?inn.length+' in Fahrhöhe: Freigabe/Funk'+(inn.some(a=>{const d=B.dabsNote(a.z,a.tIn,a.tOut);return d&&d.on})?', Sperrgebiet aktiv laut DABS':inn.some(a=>a.sev==='warn')?', Aktivierung prüfen':''):along.length?along.length+' berührt, keiner in Fahrhöhe':'keine Lufträume berührt';
  const dTag=(z,x,y)=>{const d=B.dabsNote(z,x,y);return d?'<br><span class="note dabs'+(d.on?' on':'')+'">'+esc(d.txt)+'</span>':''};
  const art=a=>esc((a.z.cl&&a.z.cl!=='UNC'?'Klasse '+a.z.cl+' ':'')+(a.z.ty||a.z.k||''));
  /* FL-Grenze als «FL95 (heute ≈ 2'780 m / 9'120 ft)» (C-01); np: Startplatz zur ersten Spurzeit bzw. jetzt */
  const flR=(z,hi,px)=>{const t=B.zLimFl&&B.zLimFl(z,hi,PF,px.lat,px.lon,px.t);return t?esc(t):null},np={lat:S.lat,lon:S.lon,t:(tracks[0]&&tracks[0].path&&tracks[0].path[0]&&tracks[0].path[0].t)||Date.now()};
  let h='<div class="note">'+esc('Lufträume entlang der gezeichneten Trajektorien')+' ('+tracks.length+' '+esc(tracks.length===1?'Spur':'Spuren')+', '+esc(Q.view==='std'?'Standardfahrt':Q.view==='fan'?'Höhenfächer':'Ansicht wie in Schritt 6')+')</div>';
  h+=along.length?'<div class="tw"><table class="rairt"><tr><th></th><th>Luftraum</th><th>Art</th><th>Untergrenze</th><th>Obergrenze</th><th>Zeit</th><th>in Fahrhöhe?</th><th>Funk</th></tr>'+along.map(a=>'<tr><td>'+lamp(lvl(a))+'</td><td>'+esc(a.z.n)+dTag(a.z,a.tIn,a.tOut)+'</td><td>'+art(a)+'</td><td>'+(flR(a.z,false,a.px)||(a.lo<=50?'Boden':ftr(a.lo)+' ft'))+'</td><td>'+(flR(a.z,true,a.px)||(a.hi>=90000?'unbegrenzt':ftr(a.hi)+' ft'))+'</td><td>'+fHM(a.tIn)+'–'+fHM(a.tOut)+'</td><td>'+(a.inside?'<b>ja</b>'+(a.tr.size<tracks.length?' <span class="note">('+esc([...a.tr].slice(0,3).join(', '))+')</span>':''):'nein')+'</td><td>'+(a.z.st||a.z.fq?esc((a.z.st||'')+' '+(a.z.fq||'')):'–')+'</td></tr>').join('')+'</table></div>':'<div class="note">'+esc(tracks.length?'Keine Lufträume entlang der Trajektorien.':'Erst Trajektorien rechnen (Schritt 6).')+'</div>';
  h+='<h3>'+esc('Im Umkreis des Startplatzes')+' ('+R0+' km)</h3><ul class="rairn">'+([...near].map(z=>'<li>'+esc(z.n)+dTag(z,nA,nB).replace('<br>',' · ')+' · '+esc((z.cl&&z.cl!=='UNC'?'Klasse '+z.cl+' ':'')+(z.ty||z.k||''))+' · '+(flR(z,false,np)||(z.f<=50&&z.fa?'ab Boden':(z.fa?ftr(z.f)+' ft ü. Grund':ftr(z.f)+' ft')))+'–'+(flR(z,true,np)||(z.c>=90000?'unbegrenzt':ftr(z.c)+' ft'))+'</li>').join('')||'<li>'+esc('keine weiteren Lufträume')+'</li>')+
    '<li>'+(pn?esc('Hochspannungsleitungen')+': '+pn+', '+esc('nächste')+' '+pw.toFixed(1)+' km':MD.L&&(MD.L.pow||MD.L.powmin)?esc('keine Hochspannungsleitung'):esc('Hochspannungsleitungen: Kartendetails nicht geladen – Karte vergrössern'))+'</li></ul><div class="note">openAIP, kein amtliches AIP.</div>';
  return{n:along.length,inn:inn.length,hard,lv,why,html:h,near:near.size,pow:pn}}
/* Region-Fahrt für die Wetterkarte (Register «Karte & Lage»): die Trajektorie des Modells der Ansicht (sonst die erste), mit Zeit und Höhe */
function regionRide(){const G=ST.gpxR,S=S1(Q.site);if(!G||!S||G.site!==S.id||!G.tracks.length)return null;const tr=G.tracks.find(x=>x.name&&Q.model&&x.name.indexOf(Q.model)>=0)||G.tracks[0];
  const path=(tr.path||[]).filter(q=>isFinite(q.lat)&&isFinite(q.lon)&&q.t!=null);if(path.length<2)return null;
  return{path,t0:path[0].t,title:S.n.split(' (')[0]+' '+fDay(path[0].t)+' '+fHM(path[0].t),site:{n:S.n,lat:S.lat,lon:S.lon},key:'r'+S.id+'|'+path[0].t,all:G.tracks}}
/* ---------- Region beobachten (Auftrag David 16.12.2026, 07:07) ----------
   Beobachtet wird eine Standardfahrt ab einem Startplatz in einem Fenster: Tag, Morgen/Abend, Startzeit, Dauer, Standardfahrt-Werte (SET.std).
   regSum: Ampel des Fensters (B.evalWin, wie die Fensterliste), Bahn der Standardfahrt (B.flight, wie die Ansicht «Meine Standardfahrt») mit dem gespeicherten
   Modell bzw. dem ersten verfügbaren, Lufträume in Fahrhöhe (eingebaute Lufträume, wie regionAir). Rechnet nur mit geladenen Daten.
   regionNow: dasselbe für das gewählte Fenster in der App (Speichern). regionTrip: lädt Bodenwetter und Windfeld des Startplatzes und rechnet (tools/watch.js, Neu rechnen). */
function regAirWarn(path,elev,PF){const MD=window.MapData,Z=(MD&&MD.zonesAll)||[],o=[];if(!Z.length)return o;
  for(const q of path){const g=q.g!=null?q.g:(B.elev(q.lat,q.lon)||elev);for(const a of Z){if(q.lat<a.b[0]||q.lat>a.b[1]||q.lon<a.b[2]||q.lon>a.b[3]||!B.pip(a.pts,q.lat,q.lon)||B.dabsOff(a,q.t))continue;
    const lo=B.zLim(a,false,g,PF,q.lat,q.lon,q.t),hi=B.zLim(a,true,g,PF,q.lat,q.lon,q.t);if(lo<7000&&q.alt>=lo-30&&q.alt<=hi+30){const n='Luftraum '+(a.n||a.k||'?')+' in Fahrhöhe';if(!o.includes(n))o.push(n)}}}
  return o.slice(0,12)}
function regSum(S,fd,o){const th=SET.th,dur=+o.dur||90;let e=null;
  if(S&&S.daily&&S.daily.time)for(let d=0;d<S.daily.time.length;d++){const x=B.evalWin(S,d,o.win,th);if(x&&o.t0>=x.start-36e5&&o.t0<=x.end+36e5){e=x;break}}
  const site={id:S.id,n:S.n,lat:S.lat,lon:S.lon,elev0:Math.round(S.elev),g:S.g||''};
  if(!e)return{ok:false,lv:2,t0:o.t0,site,why:'Fenster nicht mehr in den Wetterdaten',path:[],warns:[],notes:[]};
  const t1=o.t0+dur*60000,ms=fd&&fd.m?modelsAt(groupOf(S)).filter(m=>m[0]!=='mb'&&fd.m[m[0]]&&!fd.m[m[0]].err&&B.fieldCovers(fd.m[m[0]],o.t0,t1)):[],m=ms.find(x=>x[0]===o.model)||ms[0];
  if(!m)return{ok:false,lv:2,t0:o.t0,site,why:'kein Windfeld für diese Startzeit',path:[],warns:[],notes:e.why.slice(0,8),sv:{nd:e.nd||[]}};
  const F=fd.m[m[0]],P=Object.assign({},SET.std||{},o.std||{}),p=B.flight((a,b,z,t)=>B.windF(F,a,b,z,t),(a,b)=>B.elev(a,b),S.lat,S.lon,S.elev,o.t0,P).map(q=>Object.assign(q,{t:o.t0+q.min*60000}));
  const E=p[p.length-1];
  return{ok:p.length>1,lv:e.lv,t0:o.t0,site,path:p,end:{lat:E.lat,lon:E.lon,t:E.t},dist:B.dist(S.lat,S.lon,E.lat,E.lon),dur:E.min*60000,maxAlt:Math.max.apply(null,p.map(q=>q.alt)),
    warns:regAirWarn(p,S.elev,F),notes:(e.why||[]).slice(0,8),sv:{nd:e.nd||[]},model:m[0],win:o.win}}
const winTitle=(S,t0,w)=>'Standardfahrt ab '+String(S.n).split(' (')[0]+', '+String(fDay(t0)).replace(/^([^\d\s,.]+)\.?,?\s*/,'$1. ')+' '+(w==='am'?'Morgen':'Abend');
function regionNow(){const c=trajCtx();if(!c||!c.ev)return null;const am=c.avail.filter(m=>m.id!=='strasi'&&!m.ref),pm=am.find(m=>m.id===Q.model)||am[0];
  const o={t0:c.t0,win:Q.win,dur:Q.dur,model:pm?pm.id:null,std:Object.assign({},SET.std)},r=regSum(c.S,c.fd,o);r.o=o;r.title=winTitle(c.S,c.t0,Q.win);return r}
/* Standardfahrt im gespeicherten Fenster neu rechnen (Favoriten, Überwachung tools/watch.js). Bergstartplatz: Sektor und Gelände wie in der App –
   gespeichert beim Beobachten (o.mtn, o.hz), sonst die aktuelle Einstellung (mtnCfg). Strasi-Bodenkorrektur nur, wenn sie für diesen Platz geladen ist (in der App; headless nicht). */
/* Bergstartplatz der Standardfahrt: gespeicherter Sektor (o.mtn) vor der aktuellen Einstellung, gespeichertes Gelände (o.hz) vor dem eingebauten/geladenen */
function regMtn(S,o){if(S.g!=='Berg')return S;const m=o&&o.mtn&&o.mtn.sec?Object.assign({},mtnCfg(S.id)||{},o.mtn):mtnCfg(S.id);if(m){S.mtn=m;const hz=o&&Array.isArray(o.hz)&&o.hz.length?o.hz:m.hz||ST.hz[S.id+S.lat+S.lon];if(hz)S.hz=hz}return S}
async function regionTrip(o){const s=Object.assign({},o.site),P=B.parseOM(await om(B.urlSurface([s])))[0];if(!P)throw{message:'Bodenwetter nicht geladen'};
  let S=Object.assign(P,s,{elev:P.elev!=null?P.elev:(s.elev0||500)});const g=groupOf(S);
  regMtn(S,o);
  if(ST.strasi&&ST.strasi[S.id])S=strasiOne(S);
  for(let i=0;i<240&&ST.fields[g.id]&&ST.fields[g.id].busy;i++)await new Promise(r=>setTimeout(r,500));
  if(ST.fields[g.id]&&!Object.keys(ST.fields[g.id].m||{}).some(k=>ST.fields[g.id].m[k]&&!ST.fields[g.id].m[k].err&&B.fieldCovers(ST.fields[g.id].m[k],o.t0,o.t0+(+o.dur||90)*60000)))delete ST.fields[g.id];
  await loadFields(g);return regSum(S,ST.fields[g.id],o)}
window.BW={uniLayer,omStore:{OMDB,set:omDbSet,get:omDbGet},modelsAt,ensureSite,steerHtml,favHtml,errBox,favStar,farSites,jobStart,jobLive,jobOf,jobCancel,stopBtn,regMtn,loadStations,whyW,regionRide,regionAir,regionNow,regionTrip,regSum,zeitApply,withTz,runTxt,renderTraj:()=>renderTraj(),trajCtx,ballLbl,initSites,SITE_TPL,startFix,strasiSite,dataStatus,thBox,pkApply,PK,PKM,dayIn:(P,d,tz)=>FIXT!=null?dayOfT(FIXT,null,tz||pTz(P))===d:P.when!=='day'||d===(+P.dayOff||0),withStart,omStale,fleet,scrape,meanWind,uniLayer,mwCells,donateBox,newAct,limitBox,ppUrl,proxyOK,regGrid,inClaude,shearLim,LIFT,LSRC,liftSet,liftKey,liftLoad,liftFor,liftWxR,pickBox,pkRegister,pkApply,PK,saveFile,gpxName,parseLL,custFromInput,setCust,altPairs,uConv,o2Kg,liftWx,FLEET0,CYL0,GASV,ballOf,cylOf,liftCalc,tplChecks,occMax,legacyHint,isaP,hotEnd,hotMaxH,outsideBox,renderKeys,cloudOpt,omWeight,fbar,fpass,isWE,sortRows,sth,sortNote,sortRender,applyStrasi,runStrasi,lamp,ST,Q,A,SET,sites,om,errText,esc,fT,fHM,fDay,fDH,hm,p2,chip,LVN,rN,airTable,S1,HASLE,MODELS,fetchField,loadProfile,loadSurface,renderRegion,loadRegion,bindRegion,stat,LS,saveSet,
  set MCP(v){MCP=v},get MCP(){return MCP},set DL(v){DL=v},get DL(){return DL},set mapR(v){mapR=v},get mapR(){return mapR},set mapA(v){mapA=v},get mapA(){return mapA},mem};
/* Quellen-Auswahl im Kopf (nur in Claude sinnvoll) */
document.addEventListener('change',e=>{const s=e.target;if(!s||s.id!=='src2')return;SET.src=s.value;saveSet();ST.fcNoted=0;stat('Quelle: '+s.options[s.selectedIndex].text+' – Seite neu laden.')});
})();

/* Mouseover für Diagramme: jedes Element mit data-tip zeigt einen Hinweis (Maus: beim Überfahren, Touch: beim Antippen) */
(function(){if(typeof document==='undefined'||!document.body||!document.body.appendChild||!document.createElement)return;const tip=document.createElement('div');tip.id='svgtip';tip.hidden=true;document.body.appendChild(tip);
  /* eigener esc: dieser Block liegt ausserhalb der Hauptfunktion, deren esc ist hier nicht sichtbar */
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const show=(el,x,y)=>{tip.innerHTML=el.getAttribute('data-tip');tip.hidden=false;const r=tip.getBoundingClientRect?tip.getBoundingClientRect():{width:200,height:60};let L=x+14,T=y+14;if(L+r.width>innerWidth-8)L=Math.max(4,x-r.width-14);if(T+r.height>innerHeight-8)T=Math.max(4,y-r.height-14);tip.style.left=L+'px';tip.style.top=T+'px'};
  document.addEventListener('mousemove',e=>{const el=e.target&&e.target.closest&&e.target.closest('[data-tip]');if(el)show(el,e.clientX,e.clientY);else tip.hidden=true});
  document.addEventListener('click',e=>{const el=e.target&&e.target.closest&&e.target.closest('[data-tip]');if(el){show(el,e.clientX,e.clientY);return}
    /* Grafiken: Hinweistext (title) auch per Antippen */
    let tt=null;try{const g=e.target&&e.target.closest&&e.target.closest('svg.chart rect,svg.chart circle');tt=g&&g.querySelector&&g.querySelector('title')}catch(_){}
    if(tt&&tt.textContent){show({getAttribute:()=>esc(tt.textContent)},e.clientX,e.clientY)}else tip.hidden=true});
  document.addEventListener('scroll',()=>{tip.hidden=true},true)})();
if(typeof window!=='undefined'&&window.addEventListener){window.addEventListener('error',e=>{try{if(!e||!e.message||/ResizeObserver|Script error/i.test(e.message))return;stat('Fehler: '+String((e&&e.message)||'unbekannt').slice(0,140)+' – Seite neu laden hilft meist.')}catch(_){}});window.addEventListener('unhandledrejection',e=>{try{const r=e&&e.reason;if(r&&(r.code==='login'||r.code==='stale'))return;console.error(r)}catch(_){}})}
/* Reiterknöpfe mit Namen für Screenreader: auf dem Handy steht nur beim aktiven Reiter der Text (übrige Spannen display:none) – aria-labelledby
   liest den verborgenen Text trotzdem, in der gewählten Sprache (Prüfung 17.12.2026, Teil D) */
(function(){if(typeof document==='undefined')return;const go=()=>document.querySelectorAll('#tabs button[data-tab]').forEach(b=>{const s=b.querySelector('span');if(!s)return;if(!s.id)s.id='tabl-'+b.dataset.tab;b.setAttribute('aria-labelledby',s.id)});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go()})();
