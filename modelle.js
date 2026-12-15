/* Register «Modelle» im Reiter Wetter: EINE Vergleichstabelle für die gewählte Fahrt, gleich in allen Fahrreitern (Wunsch David 14.12.2026).
   Je Zeile ein Modell (die Modelle, die der Modellvergleich der App schon lädt), dazu Strasi (Bodenwind-Korrektur bzw. an Stationen
   gewichtetes Mischfeld) als eigene Zeile. Spalten: Ampel, Wind am Start, Wind auf Fahrthöhe, Landeort · Distanz, Wolken tief, Lauf.
   Die Zeile der Rechnung der Fahrt ist markiert, Abweichungen dazu (Richtung > 30°, Stärke > 10 km/h) dezent hervorgehoben.
   Reine Darstellung aus bereits geladenen Feldern – rechnet nichts Neues, ruft nichts ab. Einheiten über units.js. */
(function(){
'use strict';
const B=window.B,T=s=>window.BWT?window.BWT(s):s,U=()=>window.U,esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fW=ms=>U()?U().fmt('wind',ms):Math.round(ms*3.6)+' km/h',fD=km=>U()?U().fmt('dist',km,{dec:0}):Math.round(km)+' km';
const MISS='<span class="note">'+T('Daten fehlen')+'</span>';
/* Wind aus einem Feld: {ms, from} oder null */
function wind(F,lat,lon,z,t){try{const w=F&&B.windF(F,lat,lon,z,t);if(!w||!isFinite(w[0])||!isFinite(w[1]))return null;return{ms:Math.hypot(w[0],w[1]),from:(B.heading(w[0],w[1])+180)%360}}catch(e){return null}}
function cloud(F,lat,lon,z,t){try{if(!F||(!F.cl&&!F.blend))return null;const c=B.cloudF(F,lat,lon,z,t);return c!=null&&isFinite(c)?c:null}catch(e){return null}}
/* Kennwerte einer Fahrt aus einem Feld: Start (l0, g0 = Gelände), Fahrthöhe (pm = Punkt zur Fahrtmitte); gas: «Wind am Start» auf der ersten Fahrhöhe */
function fromField(F,o){const l0=o.l0,pm=o.pm,z0=o.gas?o.z0:o.g0+10;
  return{g:wind(F,l0.lat,l0.lon,z0,l0.t),w:wind(F,pm.lat,pm.lon,pm.alt,pm.t),cl:cloud(F,l0.lat,l0.lon,o.g0+500,l0.t)}}
const dDir=(a,b)=>Math.abs(((a-b)%360+540)%360-180);
function wCell(x,ref){if(!x)return MISS;const dev=ref&&(dDir(x.from,ref.from)>30&&x.ms>1.5&&ref.ms>1.5||Math.abs(x.ms-ref.ms)*3.6>10);
  return'<span'+(dev?' class="mvdev" title="'+esc(T('weicht ab'))+'"':'')+'>'+(x.ms<0.5?T('still'):B.rose(x.from)+' '+fW(x.ms))+'</span>'}
/* rows: [{n, sel, strasi, lv, g, w, land:{txt,d,off}, dir:{to,d}, cl, run, err, note}] ; o.gas: Gas-Fahrt (Wind am Start = auf Fahrthöhe) */
function html(rows,o){o=o||{};const ref=rows.find(r=>r.sel)||null,lamp=lv=>'<span class="lamp l'+(lv==null?'x':lv)+'"></span>';
  const head=['Modell','Ampel',o.gas?'Wind Start (Fahrthöhe)':'Bodenwind Start','Wind auf Fahrthöhe',o.region?'Richtung · Distanz':'Landeort · Distanz','Wolken tief','Lauf'];
  return'<div class="tw mvgl"><table><tr>'+head.map(h=>'<th>'+esc(T(h))+'</th>').join('')+'</tr>'+rows.map(r=>{
    if(r.err)return'<tr'+(r.strasi?' class="mvstr"':'')+'><th>'+esc(T(r.n))+'</th><td colspan="6" class="note">'+esc(r.err)+'</td></tr>';
    const ld=r.land?esc(r.land.txt)+' · <b>'+fD(r.land.d)+'</b>'+(r.land.off!=null&&!r.sel?' <span class="note">('+fD(r.land.off)+' '+T('vom Plan')+')</span>':''):MISS;
    const cl=r.cl==null?MISS:'<span'+(ref&&ref.cl!=null&&Math.abs(r.cl-ref.cl)>=30&&!r.sel?' class="mvdev"':'')+'>'+Math.round(r.cl)+' %</span>';
    return'<tr class="'+(r.sel?'mvsel':'')+(r.strasi?' mvstr':'')+'"><th>'+esc(T(r.n))+(r.sel?' <small class="mvtag">'+T('Fahrt')+'</small>':'')+(r.note?'<br><small class="note">'+esc(r.note)+'</small>':'')+'</th><td>'+lamp(r.lv)+'</td><td>'+(r.g===undefined?'–':wCell(r.g,r.sel?null:ref&&ref.g))+'</td><td>'+(r.w===undefined?'–':wCell(r.w,r.sel?null:ref&&ref.w))+'</td><td>'+(r.land===undefined?'–':ld)+'</td><td>'+(r.cl===undefined?'–':cl)+'</td><td class="note">'+(r.run?esc(r.run):'–')+'</td></tr>'}).join('')+
    '</table></div><div class="note mvleg">'+T('Markiert: Modell der gewählten Fahrt')+' · <span class="mvdev">'+T('hervorgehoben')+'</span> = '+T('Richtung über 30° oder Stärke über 10 km/h anders')+(o.gas?' · '+T('Gas: Wind am Start auf der ersten Fahrthöhe'):'')+'</div>'}
/* ---------- Karte im Register «Modelle» (Wunsch David 15.12.2026): je Modell die Bahn in den Modellfarben der Region-Karte, Start, Landepunkt
   mit Schild «GFS 12 km», Legende; die Bahn der gewählten Fahrt kräftig, die anderen dünner. Antippen einer Linie: Modell, Landeort, Distanz, Wind auf
   Fahrthöhe (map.js, l.info). Daten: was der Modellvergleich schon rechnet (Region: renderTraj, sonst far.js robust) – kein Abruf. ---------- */
const MC={icon_d2:'#18864b',icon_eu:'#235fb5',icon_seamless:'#18864b',ICON:'#18864b',ecmwf_ifs025:'#cf2e22',ECMWF:'#cf2e22',gfs_seamless:'#b97a00',GFS:'#b97a00',mb:'#7b3fb5',strasi:'#c2185b',Strasi:'#c2185b',plan:'#008bd2'};
const colOf=(id,n)=>MC[id]||MC[String(n||'').split(/[\s(-]/)[0]]||(/^ICON/.test(n)?MC.ICON:'#5b6573');
const short=n=>String(n||'').replace(/\s*\(.*$/,'');
const DATA={},MAPS={};
/* key: 'region' oder Fahrtdetail-Selektor; cfg {start:{lat,lon,n}, tracks:[{id,n,pts:[{lat,lon,t,alt}],sel,d,land,w}]} */
function set(key,cfg){DATA[key]=cfg;mount(key)}
/* Auswahl im Register (Wunsch David 15.12.2026, 07:41): Modelle einzeln ein/aus, «Alle», «Nur gewähltes», «Mittel aus allen» (Ensemble).
   NUR Ansicht: ändert weder Rechnung noch Ampel. Gemerkt in den Einstellungen (SET.mvOff, SET.mvEns), gilt für Karte und Tabelle, alle Fahrreiter. */
const SETs=()=>(window.BW&&window.BW.SET)||{};const offOf=()=>SETs().mvOff||{};const ensOn=()=>SETs().mvEns!==false;
const isOn=x=>!offOf()[short(x.n)];
function save(){try{window.BW.saveSet()}catch(e){}}
/* Mittel aus allen: gemittelte Position je Zeitschritt (Bahnen gleich getaktet; je Bahn 48 Stützstellen nach Anteil der Fahrt) –
   einfacher und robuster als ein gemitteltes Windfeld, das je Reiter anders vorliegt. Streuung = grösster Abstand eines Einzel-Landepunkts vom Mittel. */
function ensemble(tr,start){const L=tr.filter(x=>x.pts&&x.pts.length>1&&!x.ens);if(L.length<2)return null;const N=48,pts=[];
  for(let k=0;k<=N;k++){let la=0,lo=0;for(const x of L){const f=k/N*(x.pts.length-1),i=Math.min(x.pts.length-2,Math.floor(f)),w=f-i,a=x.pts[i],b=x.pts[i+1];la+=a.lat+(b.lat-a.lat)*w;lo+=a.lon+(b.lon-a.lon)*w}pts.push({lat:la/L.length,lon:lo/L.length})}
  const e=pts[pts.length-1],sp=Math.max(...L.map(x=>{const z=x.pts[x.pts.length-1];return B.dist(e.lat,e.lon,z.lat,z.lon)}));
  return{ens:1,n:'Mittel aus allen',id:'ens',pts,d:B.dist(start.lat,start.lon,e.lat,e.lon),spread:sp,k:L.length}}
function circle(c,r){const o=[],k=Math.cos(c.lat*Math.PI/180);for(let i=0;i<=48;i++){const a=i/48*2*Math.PI;o.push({lat:c.lat+r/110.57*Math.cos(a),lon:c.lon+r/(111.32*k)*Math.sin(a)})}return o}
/* EINE Karte (Wunsch David 15.12.2026, 14:49: «Modelle und Karte & Lage verschmelzen»): die Modellbahnen zeichnet die Wetterkarte (wxmap.js) über
   ihre Wetter-Ebenen. Hier nur: Bahnen, Schilder, Mittel/Streuung und der Marker zur gewählten Zeit (overlay), die Schalter der Gruppe «Modelle» (ctl)
   und die Tabelle darunter. MAPS[key] zeigt auf die Wetterkarte, solange sie diese Bahnen trägt. */
function trOf(key){const c=DATA[key];if(!c)return null;const all=c.tracks.filter(x=>x.pts&&x.pts.length>1),tr=all.filter(isOn);return{c,all,tr,E:ensOn()?ensemble(tr,c.start):null}}
/* Position einer Bahn zur Zeit t: mit Zeitstempeln genau, sonst nach Anteil der Fahrzeit der gewählten Bahn */
/* Zeit eines Bahnpunkts: t (ms) oder Minuten ab Start (min, Region) mit c.t0 */
const tOf=(q,t0)=>q.t!=null?q.t:q.min!=null&&t0!=null?t0+q.min*60000:null;
function posAt(pts,t,f,t0){const A=tOf(pts[0],t0),Z=tOf(pts[pts.length-1],t0);if(A!=null&&Z!=null){if(t<A||t>Z)return null;for(let i=1;i<pts.length;i++){const tb=tOf(pts[i],t0);if(tb>=t){const a=pts[i-1],b=pts[i],ta=tOf(a,t0),w=(t-ta)/Math.max(1,tb-ta);return{lat:a.lat+(b.lat-a.lat)*w,lon:a.lon+(b.lon-a.lon)*w}}}return null}
  if(f==null||f<0||f>1)return null;const x=f*(pts.length-1),i=Math.min(pts.length-2,Math.floor(x)),w=x-i,a=pts[i],b=pts[i+1];return{lat:a.lat+(b.lat-a.lat)*w,lon:a.lon+(b.lon-a.lon)*w}}
function overlay(key,t){const o=trOf(key);if(!o)return null;const{c,all,tr,E}=o;
  const lines=tr.map(x=>({mv:1,pts:x.pts,color:x.col||colOf(x.id,x.n),width:x.sel?4.6:2.2,dash:x.strasi?[8,4]:null,label:short(x.n)+(x.sel?' · '+T('Fahrt'):''),
      info:(x.land?esc(T('Landeort'))+': '+esc(x.land)+'<br>':'')+(x.d!=null?esc(T('Distanz'))+' '+fD(x.d)+'<br>':'')+(x.w?esc(T('Wind auf Fahrthöhe'))+' '+(x.w.ms<0.5?T('still'):B.rose(x.w.from)+' '+fW(x.w.ms)):'')}));
  lines.sort((a,b)=>a.width-b.width);
  const marks=[{mv:1,lat:c.start.lat,lon:c.start.lon,label:T('Start')+(c.start.n?' '+c.start.n:''),color:'#1b2733'}].concat(tr.map(x=>{const e=x.pts[x.pts.length-1];return{mv:1,rob:!x.sel,lat:e.lat,lon:e.lon,label:short(x.n)+(x.d!=null?' '+fD(x.d):''),color:x.col||colOf(x.id,x.n)}}));
  if(E){const e=E.pts[E.pts.length-1];lines.push({mv:1,pts:E.pts,color:'#111111',width:5,ens:1,label:T('Mittel aus allen'),info:esc(T('Distanz'))+' '+fD(E.d)+'<br>'+esc(T('Streuung'))+' '+fD(E.spread)},{mv:1,pts:E.pts,color:'#ffffff',width:2.6,dash:[9,6],ens:1,label:T('Mittel aus allen')});
    if(E.spread>0.05)lines.push({mv:1,pts:circle(e,E.spread),color:'#ffffff',width:1.6,dash:[4,4],ens:2,label:T('Streuung')+' '+fD(E.spread)});
    marks.push({mv:1,lat:e.lat,lon:e.lon,label:T('Mittel')+' '+fD(E.d),color:'#111111'})}
  /* Zeitschieber: je eingeschaltete Bahn ein Punkt zur gewählten Zeit (Anteil der Fahrzeit für Bahnen ohne Zeitstempel und das Mittel) */
  const t0=c.t0,has=x=>tOf(x.pts[0],t0)!=null&&tOf(x.pts[x.pts.length-1],t0)!=null,ref=all.find(x=>x.sel&&has(x))||all.find(has),
    f=ref&&t!=null?(t-tOf(ref.pts[0],t0))/Math.max(1,tOf(ref.pts[ref.pts.length-1],t0)-tOf(ref.pts[0],t0)):null;
  for(const x of tr.concat(E?[E]:[])){const q=posAt(x.pts,t,f,t0);if(q)marks.push({mv:1,mvt:1,kind:'dot',lat:q.lat,lon:q.lon,label:'',color:x.ens?'#111111':(x.col||colOf(x.id,x.n))})}
  const pts=[];for(const x of all)for(const q of x.pts)pts.push(q);
  return{lines,marks,E,pts,key:key+'|'+(c.key||'')}}
/* Schalter der Gruppe «Modelle» in der Bedienleiste der Karte */
function ctl(key){const o=trOf(key);if(!o)return'';const{all,E}=o;
  return'<div class="mvlegs" data-mvkey="'+esc(key)+'">'+all.map(x=>'<button type="button" class="mvlg'+(x.sel?' on':'')+(isOn(x)?'':' off')+'" data-mvt="'+esc(short(x.n))+'" aria-pressed="'+isOn(x)+'"><i style="background:'+(x.col||colOf(x.id,x.n))+'"></i>'+esc(short(T(x.n)))+(x.d!=null?' <span class="note">'+fD(x.d)+'</span>':'')+'</button>').join('')+
    '<button type="button" class="mvlg mvens'+(ensOn()?'':' off')+'" data-mvt="Mittel aus allen" aria-pressed="'+ensOn()+'"><i></i>'+esc(T('Mittel aus allen'))+'</button><span class="mvbtns"><button type="button" class="lnk" data-mvall="1">'+esc(T('Alle'))+'</button> · <button type="button" class="lnk" data-mvonly="1">'+esc(T('Nur gewähltes'))+'</button></span></div>'+
    '<div class="note mvspread">'+(E?esc(T('Mittel aus')+' '+E.k+' '+T('Modellen')+': '+fD(E.d)+' · '+T('Streuung')+': '+fD(E.spread)):(ensOn()?esc(T('Mittel: mindestens zwei Modelle einschalten.')):''))+'</div>'+
    '<div class="note">'+esc(T('Kräftig: Modell der gewählten Fahrt. Linie antippen: Landeort, Distanz, Wind. Auswahl nur Ansicht – Rechnung und Ampel bleiben.'))+'</div>'}
/* Tabelle nachführen (ausgeschaltete Modelle ausblenden) und die Karte neu zeichnen, wenn sie diese Bahnen trägt */
function mount(key){const c=DATA[key];if(!c)return;const all=c.tracks.filter(x=>x.pts&&x.pts.length>1);
  document.querySelectorAll('.mvwrap[data-mvkey="'+key+'"] .mvgl tr').forEach(r=>{const th=r.querySelector('th');if(!th||r.querySelector('th+th'))return;const nm=short(th.textContent.replace(/Fahrt$/,'').trim());const x=all.find(t=>short(T(t.n))===nm||short(t.n)===nm);r.hidden=!!(x&&!isOn(x))});
  try{const X=window.BWX;if(X&&X.mvKey&&X.mvKey()===key&&X.draw)X.draw()}catch(e){}}
document.addEventListener('click',e=>{const t=e.target&&e.target.closest?e.target:null;if(!t)return;const b=t.closest('[data-mvt],[data-mvall],[data-mvonly]');if(!b)return;
  const S=SETs(),w=b.closest('[data-mvkey]'),key=w&&w.dataset.mvkey,c=key&&DATA[key];
  if(b.dataset.mvt){const k=b.dataset.mvt;if(k==='Mittel aus allen')S.mvEns=!ensOn();else{const o=Object.assign({},offOf());if(o[k])delete o[k];else o[k]=1;S.mvOff=o}}
  else if(b.dataset.mvall!=null){S.mvOff={};S.mvEns=true}
  else if(c){const o={};for(const x of c.tracks)if(!x.sel)o[short(x.n)]=1;S.mvOff=o;S.mvEns=false}
  save();mountAll()});
function mountAll(){for(const k in DATA)try{mount(k)}catch(e){}}
/* Rahmen unter der Karte: Titel und die Tabelle als einklappbare Zusammenfassung (standardmässig zu); die Bahnen stehen auf der Karte darüber */
function card(key,title,tracks,tableHtml){
  return'<div class="mvwrap" data-mvkey="'+esc(key)+'"><h3>'+esc(title)+'</h3><div class="note">'+esc(T('Bahnen auf der Karte oben, Schalter unter «Modelle».'))+'</div>'+
    '<details class="mvtab"><summary>'+esc(T('Zusammenfassung als Tabelle'))+'</summary>'+tableHtml+'</details></div>'}
window.BWMV={fromField,html,wind,cloud,set,mount,mountAll,card,colOf,DATA,ensemble,MAPS,overlay,ctl,trOf};
})();

